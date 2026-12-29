'use strict';
// Amplitudes of the three sea swells (long, cross, chop). The vertex shader,
// the water fragment shader and the terrain culling bound all read this table.
const swellAmp=[.78,.62,.12];
function swell(x,z){
 const t=preferences.motion?0:time;
 return Math.sin(x*.055+z*.035+t*.65)*swellAmp[0]+Math.cos(z*.066-x*.021-t*.48)*swellAmp[1]+Math.sin(x*.22+z*.16+t)*swellAmp[2];
}
// Underwater atmosphere (post-process, Balanced and High only). One table feeds
// the shader source and the tests. Marine snow is a set of world-locked shells
// around the eye (radius, grid cell as a fraction of the radius, presence
// chance), so the layers slide past each other when the camera moves.
const atmosphere={
 snow:[{r:2.8,cell:.05,chance:.22},{r:5.6,cell:.045,chance:.26},{r:11,cell:.045,chance:.3},{r:21,cell:.045,chance:.34}],
 drift:[.11,-.075,.06],   // world units per second: current, sinking, cross-current
 absorb:[.0135,.0048,.0012], // per unit of depth below `shallow` for red, green, blue (red goes first)
 shallow:14,              // depth the base grade already covers
 darken:.0034,            // overall loss of ambient light per unit of depth
 shaftFall:.021,          // god-ray strength e-folding with depth
 level(){return economy||preferences.quality==='fast'?0:preferences.quality==='sharp'?1:.68}
};
const surf={track:[],packets:[],beat:-1,run:0,next:0,active:false,wet:0,ring:null,turn:0,dx:0,dz:1,power:0};
const surfLife=1.85,surfLimit=64;
function clearSurf(){
 surf.track.length=0;surf.packets.length=0;surf.beat=-1;surf.active=false;surf.next=surf.wet=surf.turn=surf.power=0;surf.ring=null;
 surf.dx=0;surf.dz=1;
}
function updateSurf(dt,prevY,prevX=p.x,prevZ=p.z){
 const line=seaLevel-p.y,pace=Math.hypot(p.vx,p.vz);
 if(line>12){if(surf.track.length||surf.packets.length||surf.ring||surf.active||surf.wet)clearSurf();return}
 for(const sample of surf.track)sample.t+=dt;
 while(surf.track.length&&surf.track[0].t>surfLife)surf.track.shift();
 for(const packet of surf.packets)packet.t+=dt;
 while(surf.packets.length&&surf.packets[0].t>surfLife)surf.packets.shift();
 if(surf.ring&&(surf.ring.t+=dt)>surf.ring.life)surf.ring=null;
 surf.wet=Math.max(0,surf.wet-dt);
 const moving=line<.88&&line>-.9&&!airborne&&pace>.65;
 const dx=pace>.05?p.vx/pace:surf.dx,dz=pace>.05?p.vz/pace:surf.dz;
 const turn=Math.atan2(surf.dz*dx-surf.dx*dz,surf.dx*dx+surf.dz*dz);
 const power=Math.min(1.35,pace/10);
 surf.power=approach(surf.power,moving?power:0,1-Math.exp(-dt*7));
 surf.turn=approach(surf.turn,Math.max(-1,Math.min(1,turn/Math.max(.03,dt)*.24)),1-Math.exp(-dt*8));
 if(moving){
  // Record world-space movement, not a pattern attached to the camera. The
  // trajectory is sampled across a frame, so low FPS does not make dotted gaps.
  const discontinuity=!surf.active||Math.abs(turn)>2.35||Math.hypot(p.x-prevX,p.z-prevZ)>Math.max(3,pace*dt*2);
  if(discontinuity){surf.run++;surf.next=dt;surf.turn=0;surf.dx=dx;surf.dz=dz;}
  const interval=Math.max(.032,Math.min(.075,.35/Math.max(1,pace)));
  for(let offset=surf.next,steps=0;offset<=dt&&steps<12;offset+=interval,steps++){
   const f=discontinuity?1:Math.min(1,offset/Math.max(dt,.0001));
   const x=approach(prevX,p.x,f),z=approach(prevZ,p.z,f);
   const vx=approach(surf.dx,dx,f),vz=approach(surf.dz,dz,f),v=Math.hypot(vx,vz)||1;
   surf.track.push({x:x+dx*.32,z:z+dz*.32,dx:vx/v,dz:vz/v,t:Math.max(0,dt-offset),run:surf.run,
    power,phase:gait-(dt-offset)*(1.6+Math.min(11,swimSpeed)*.63),turn:surf.turn});
  }
  surf.next=discontinuity?interval:((surf.next-dt)%interval+interval)%interval;
  if(surf.track.length>surfLimit)surf.track.splice(0,surf.track.length-surfLimit);
  const beat=Math.floor(gait/(TAU/4));
  if(beat!==surf.beat){
   surf.beat=beat;
   if(surf.power>.16)surf.packets.push({x:p.x-dx*1.1,z:p.z-dz*1.1,dx,dz,t:0,power:surf.power*(.78+.22*Math.sin(gait-.6)**2),phase:gait,turn:surf.turn});
  }
  if(surf.packets.length>10)surf.packets.shift();
 }else surf.next=0;
 surf.dx=dx;surf.dz=dz;surf.active=moving;
 if(p.vy<-1&&prevY>=seaLevel-.62&&line>.62){
  // One physical displacement event on diving, not a looping circle.
  surf.ring={x:p.x,z:p.z,t:0,life:1.04+Math.min(.35,Math.abs(p.vy)*.023),power:Math.min(1.4,.48+Math.abs(p.vy)*.045),dx,dz,phase:gait};
  waterSound(p,420,85,.17,.31*solaMovementGain);
 }
}
function ridePose(sn,cs){
 const weight=Math.max(0,Math.min(1,1-Math.abs(p.y-seaLevel+.22)/1.2));
 if(!weight||preferences.motion)return {lift:0,pitch:0,bank:0};
 const speed=Math.min(1,Math.hypot(p.vx,p.vz)/10);
 const front=swell(p.x+sn,p.z+cs),back=swell(p.x-sn,p.z-cs);
 const side=swell(p.x+cs,p.z-sn)-swell(p.x-cs,p.z+sn);
 return {lift:weight*(swell(p.x,p.z)+.07*speed+.048*Math.sin(time*3.6)),
  pitch:weight*((front-back)*.5+.083*speed+.035*Math.sin(time*3.6+.8)),
  bank:weight*(side*.5+.055*Math.sin(time*2.7))};
}
// A smooth profile shared by the bow, trail and expanding displacement
// wave. Ribbon faces remain continuous; no point foam or droplet primitives.
function surfProfile(s,side){
 const age=s.t,fade=Math.max(0,1-age/surfLife),energy=s.power*fade**1.65;
 const phase=s.phase,location=s.x*.29+s.z*.21;
 const rhythm=.63+.37*Math.sin(phase-.85+side*.38);
 const variation=.64*Math.sin(location+phase*.87)+.36*Math.sin(location*3.1-phase*1.74);
 const swellPush=.57+Math.min(1.35,s.power)*.45;
 const spread=.43+age*swellPush+age*age*.12+.23*variation*Math.min(1,age+.25)+side*s.turn*age*.24;
 const height=(.055+.16*rhythm)*energy*(1+.22*variation)*(1-side*s.turn*.20);
 const width=.075+.055*s.power+.10*age;
 return {spread:Math.max(.28,spread),height,width,energy,opacity:Math.max(0,energy*(.12+.66*rhythm**3+.18*variation))};
}
function drawSurf(){
 if(p.y<seaLevel-12)return;
 const at=(x,z,h)=>[x,seaLevel+swell(x,z)+h,z];
 // The GPU receives an interpolated transverse coordinate and amplitude
 // per vertex (stored in the otherwise unused normal attribute). Edges
 // reach zero alpha, so wake bands blend instead of looking like tape.
 const drawBand=(a,b,aa,ba=aa)=>{
  if(Math.max(aa,ba)<.013)return;
  const u=[-1,-.28,.14,1];
  for(let j=0;j<3;j++){
   const color=waterColor(j===0?'#377f97':j===1?'#c2e6e8':'#d7f0f0',renderer? .85:Math.max(0,(aa+ba)/2)*[.18,.54,.27][j]);
   polygon([a[j],b[j],b[j+1],a[j+1]],color,null,renderer?[[u[j],aa,0],[u[j],ba,0],[u[j+1],ba,0],[u[j+1],aa,0]]:null,surface.wake);
  }
 };
 for(const side of [-1,1]){
  let prev=null;
  for(const sample of surf.track){
   const q=surfProfile(sample,side);
   const bend=.045*Math.sin(sample.x*.37+sample.z*.24+sample.t*2)*sample.t;
   const edge=(u,h)=>at(sample.x+sample.dz*side*u+sample.dx*bend,sample.z-sample.dx*side*u+sample.dz*bend,.025+h);
   const row=[edge(q.spread-q.width*1.8,0),edge(q.spread-q.width*.35,q.height*.66),edge(q.spread,q.height),edge(q.spread+q.width,0)];
   if(prev&&prev.run===sample.run)drawBand(prev.row,row,prev.opacity*.33,q.opacity*.33);
   prev={row,run:sample.run,opacity:q.opacity};
  }
 }
 // Each actual half-stroke releases an irregular fan of waves. Older
 // fronts widen into the surrounding swell instead of following the whale.
 for(const packet of surf.packets){
  const t=packet.t,life=surfLife,fade=Math.max(0,1-t/life)**1.55;
  if(fade<.02)continue;
  for(const side of [-1,1]){
   const phase=packet.phase+side*.95+Math.sin(packet.x*.52+packet.z*.33)*.78,turn=(1-side*packet.turn*.3)*(.89+.16*Math.sin(phase*1.7));
   const spread=.45+t*(.58+.32*packet.power),length=(.68+t*(.62+.23*packet.power))*(1+.18*Math.sin(phase));
   let last=null,lastAlpha=0;
   const segments=preferences.quality==='fast'?8:12;
   for(let j=0;j<=segments;j++){
    const f=j/segments,envelope=Math.sin(f*Math.PI)**.72;
    const u=side*(spread+length*f+.14*Math.sin(f*5+phase)+.12*Math.sin(phase)*t);
    const v=-t*(.33+.13*packet.power)-(.26+.52*t)*f*f-.15*Math.sin(f*3.2+phase)+side*.12*Math.sin(phase+.8);
    const width=.085+.10*t,amplitude=(.035+.16*envelope)*packet.power*fade*turn;
    const point=(k,h)=>at(packet.x+packet.dz*u+packet.dx*(v+k),packet.z-packet.dx*u+packet.dz*(v+k),.028+h);
    const row=[point(-width*1.9,0),point(-width*.35,amplitude*.60),point(0,amplitude),point(width,0)];
    const alpha=packet.power*fade*envelope*(.65+.30*Math.sin(f*5.7+phase))*turn;
    if(last)drawBand(last,row,lastAlpha,alpha);last=row;lastAlpha=alpha;
   }
  }
 }
 // Bow crest follows body heading and paddling cadence, with a sharper
 // outside crest in turns and nearly imperceptible displacement at rest.
 if(!airborne&&Math.abs(seaLevel-p.y)<.8&&surf.power>.035){
  const sn=Math.sin(swimYaw),cs=Math.cos(swimYaw),pace=surf.power;
  const beat=preferences.motion?0:gait;
  const point=(u,v,h)=>at(p.x+cs*u+sn*v,p.z-sn*u+cs*v,h+.028);
  for(const side of [-1,1]){
   const turn=1-side*surf.turn*.23;
   let last=null,lastAlpha=0;
   for(let j=0;j<=24;j++){
    const f=j/24,phase=f*7.9-beat+side*.48;
    const pulse=.68+.32*Math.sin(phase),r=.56*Math.sin(f*Math.PI*.92)**.62+pace*.49*f*f+.055*Math.sin(phase)*f;
    const z=1.31-2.46*f,crest=(.05+pace*.14)*pulse*turn*Math.sin(Math.PI*f)**.52;
    const span=.065+pace*.09*(.3+.7*f),alpha=pace*turn*(.52+.22*Math.sin(phase+.5))*Math.sin(Math.PI*f)**.7;
    const row=[point(side*(r-span*1.35),z,0),point(side*(r-span*.25),z,crest*.72),point(side*r,z,crest),point(side*(r+span),z,0)];
    if(last)drawBand(last,row,lastAlpha,alpha);
    last=row;lastAlpha=alpha;
   }
  }
 }
 const r=surf.ring;
 if(r){
  const t=r.t/r.life,fade=(1-t)**1.7,rad=.46+(2.2+r.power*.55)*t,segments=40;
  let last=null,lastAlpha=0;
  for(let i=0;i<=segments;i++){
   const a=TAU*i/segments,angle=a+Math.atan2(r.dx,r.dz),dist=rad*(1+.14*Math.cos(a))+.09*Math.sin(a*3+r.phase)+.045*Math.sin(a*7-r.phase);
   const wave=(.075+.13*Math.cos(a-r.phase)**2)*fade*r.power,w=.07+.14*t;
   const edge=(offset,h)=>at(r.x+(dist+offset)*Math.sin(angle),r.z+(dist+offset)*Math.cos(angle),.025+h);
   const row=[edge(-w*1.3,0),edge(-w*.26,wave*.7),edge(0,wave),edge(w,0)];
   const alpha=fade*r.power*(.40+.20*Math.sin(a*2+r.phase));
   if(last)drawBand(last,row,lastAlpha,alpha);last=row;lastAlpha=alpha;
  }
 }
}
function drawWaterline(){
 if(preferences.motion||!surf.wet)return;
 const t=1-surf.wet/.62,up=cam.y>=seaLevel;
 const line=height*(up?t*1.35-.14:1.14-t*1.35);
 ctx.save();ctx.globalAlpha=(1-t)*.83;
 ctx.beginPath();
 for(let j=0;j<=84;j++){
  const x=width*j/84,y=line+height*(Math.sin(j*.19+t*6)*.028+Math.cos(j*.56-t*5)*.009);
  ctx.lineTo(x,y);
 }
 ctx.strokeStyle='#4bbcc767';ctx.lineWidth=height*.015;ctx.stroke();
 ctx.strokeStyle='#d5ffff';ctx.lineWidth=Math.max(1,height*.0025);ctx.stroke();
 ctx.lineTo(width,height);ctx.lineTo(0,height);ctx.closePath();
 const wash=ctx.createLinearGradient(0,line-height*.06,0,line+height*.43);
 wash.addColorStop(0,'#befaffb0');wash.addColorStop(.16,'#24a5cb77');wash.addColorStop(1,'#02476628');
 ctx.fillStyle=wash;ctx.fill();
 ctx.restore();
}

