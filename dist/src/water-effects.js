'use strict';
let splashes=[], swimWake=[], airBubbles=[];
function waterColor(rgb,opacity){
 return rgb+Math.round(Math.max(0,Math.min(.98,opacity))*255).toString(16).padStart(2,'0');
}
// Unit billboard corners and their (u,v,0) "normals": constants shared by every sprite (nothing mutates them).
const fxQuad=[[-1,-1],[1,-1],[1,1],[-1,1]],fxQuadNormals=fxQuad.map(([u,v])=>[u,v,0]);
function bubble(x,y,z,r,opacity,phase){
 if(opacity<.02||y>=seaLevel-.08||!attends(x,y,z,r,94))return;
 const tall=r*(.92+.10*Math.sin(phase));
 const at=(u,v)=>[x+yawCos*u*r+yawSin*pitchSin*v*tall,
  y+pitchCos*v*tall,z-yawSin*u*r+yawCos*pitchSin*v*tall];
 if(renderer){
  polygon(fxQuad.map(([u,v])=>at(u,v)),waterColor('#a7edff',opacity),null,fxQuadNormals,surface.bubble);
  return;
 }
 const q=onScreen(x,y,z);
 if(q&&q[2]>.5)faces.push({bubble:true,points:q,z:q[2],radius:Math.min(60,r*focal/q[2]),color:waterColor('#b0f4ff',opacity*.64)});
}
function drawAmbientBubbles(){
 const spacing=12,cx=Math.floor(p.x/spacing),cz=Math.floor(p.z/spacing);
 for(let gx=cx-3;gx<=cx+3;gx++)for(let gz=cz-3;gz<=cz+3;gz++){
  const seed=gx*193.1+gz*337.7;
  if(random(seed)>.41)continue;
  const x=(gx+random(seed+41))*spacing,z=(gz+random(seed+65))*spacing;
  const bed=bottomAt(x,z),base=Math.max(bed+.35,Math.floor(p.y/12)*12-3);
  if(!attends(x,base+5,z,6,75))continue;
  for(let i=0;i<5;i++){
   const k=seed+i*17.9,span=7+random(k+53)*5;
   const t=(time*(.095+random(k+3)*.07)+random(k+9))%1,y=base+t*span;
   if(y>=seaLevel-1.6)continue;
   bubble(x+Math.sin(k+y*.74)*.68,y,z+Math.cos(k+y*.49)*.63,
    (.052+random(k+12)*.13)*(1+t*.28),Math.sin(t*Math.PI)*.79,k+time*3);
  }
 }
}
// Bioluminescent plankton. Drifting motes fill dark water (night or depth),
// flare as Sola swims through them and leave a short glowing trail. WebGL only,
// skipped in Performance mode.
let glowTrail=[],glowLast=null;
function glowMote(x,y,z,r,opacity,color){
 if(opacity<.02||y>=seaLevel-.5||!attends(x,y,z,r,70))return;
 polygon(fxQuad.map(([u,v])=>[x+yawCos*u*r+yawSin*pitchSin*v*r,y+pitchCos*v*r,z-yawSin*u*r+yawCos*pitchSin*v*r]),
  waterColor(color,opacity),null,fxQuadNormals,surface.plankton);
}
function drawBioluminescence(){
 if(!renderer||economy||preferences.quality==='fast'||cam.y>seaLevel-6){glowLast=null;if(glowTrail.length)glowTrail=[];return}
 const depthDark=Math.max(0,Math.min(1,(seaLevel-cam.y-8)/50));
 const dark=Math.max(depthDark,Math.max(0,1-daylight()*1.1));
 if(dark<.12)return;
 let dt=0,speed=0;
 if(glowLast){
  dt=time-glowLast.t;
  if(dt>0&&dt<.25)speed=Math.hypot(p.x-glowLast.x,p.y-glowLast.y,p.z-glowLast.z)/dt;
  else dt=0;
  if(Math.hypot(p.x-glowLast.x,p.y-glowLast.y,p.z-glowLast.z)>30)glowTrail=[];
 }
 glowLast={x:p.x,y:p.y,z:p.z,t:time};
 const agitation=Math.min(1,speed/7);
 const spacing=7,cx=Math.floor(p.x/spacing),cy=Math.floor(p.y/spacing),cz=Math.floor(p.z/spacing);
 for(let gx=cx-3;gx<=cx+3;gx++)for(let gy=cy-2;gy<=cy+2;gy++)for(let gz=cz-3;gz<=cz+3;gz++){
  const seed=gx*131.7+gy*57.3+gz*271.3;
  if(random(seed)>.26)continue;
  for(let i=0;i<2;i++){
   const k=seed+i*19.3;
   const x=(gx+random(k+1))*spacing+Math.sin(time*.13+k)*.9;
   const z=(gz+random(k+2))*spacing+Math.cos(time*.11+k*1.3)*.9;
   const y=(gy+random(k+3))*spacing+Math.sin(time*.09+k*.7)*.7;
   if(y<bottomAt(x,z)+.3||y>seaLevel-6)continue;
   const d=Math.hypot(x-p.x,y-p.y,z-p.z);
   const excite=agitation*Math.max(0,1-d/8)**1.5;
   const twinkle=.5+.5*Math.sin(time*(.5+random(k+4)*1.1)+k);
   const reach=Math.max(0,1-d/24);
   const opacity=dark*reach*(.12+.30*twinkle+.65*excite);
   glowMote(x,y,z,.10+random(k+5)*.075+.13*excite,opacity,random(k+6)<.72?'#62f2dc':'#7ab8ff');
  }
 }
 // Disturbed plankton: a short trail around Sola while moving quickly.
 if(dt>0&&agitation>.25){
  const spawn=Math.min(4,Math.round(agitation*dt*60*.35)+(Math.random()<agitation*.5?1:0));
  for(let i=0;i<spawn;i++)glowTrail.push({x:p.x+(Math.random()-.5)*1.5,y:p.y+(Math.random()-.5)*.9,z:p.z+(Math.random()-.5)*1.5,
   vx:(Math.random()-.5)*.25,vy:.08+Math.random()*.22,vz:(Math.random()-.5)*.25,age:0,life:1+Math.random()*.9,r:.08+Math.random()*.09});
  if(glowTrail.length>140)glowTrail.splice(0,glowTrail.length-140);
 }
 for(const m of glowTrail){
  m.age+=dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.z+=m.vz*dt;
  const t=m.age/m.life;
  if(t<1)glowMote(m.x,m.y,m.z,m.r*(1+.5*t),dark*(1-t)**1.6*.95,'#8dfff0');
 }
 if(glowTrail.length)glowTrail=glowTrail.filter(m=>m.age<m.life);
}
// Open-water jellyfish. Small drifting smacks are placed on a hashed grid
// (independent of world generation, so seeds and saves are unaffected). Bells
// pulse and drift slowly, and shrink to nothing at the edge of view.
const jellyTints=[[1,1,1],[1.28,.74,1.08],[.82,1.1,1.28],[1.2,1.05,.7]];
// Cell and pose helpers are shared by the draw code and the (cheap) attack test so both
// agree on where each creature is. They fill reused scratch objects: no per-frame garbage.
const jellyCellInfo={seed:0,bx:0,by:0,bz:0,count:0},jellyPoseInfo={x:0,y:0,z:0,size:1,beat:0,tint:0,k:0};
function jellyCell(gx,gz,cell,c=jellyCellInfo){
 const seed=gx*83.7+gz*149.3+worldSeed*.37;
 if(random(seed)>.55)return null;
 const bx=(gx+.2+random(seed+2)*.6)*cell,bz=(gz+.2+random(seed+3)*.6)*cell;
 const bed=bottomAt(bx,bz),top=seaLevel-10;
 if(top-bed<9)return null;
 c.seed=seed;c.bx=bx;c.bz=bz;c.by=bed+5+random(seed+4)*Math.min(32,top-bed-6);c.count=1+Math.floor(random(seed+1)*3);
 return c;
}
function jellyPose(c,j,t,o=jellyPoseInfo){
 const k=c.seed+j*7.3,beat=t*(1.35+random(k+8)*.5)+k;
 o.x=c.bx+j*2.3+Math.sin(t*.05+k)*5+Math.sin(t*.19+k*2)*.8;
 o.y=c.by+Math.sin(t*.07+k)*2.4+.5*Math.sin(beat)+j*.7;
 o.z=c.bz+j*1.6+Math.cos(t*.04+k*1.1)*5+Math.cos(t*.17+k)*.8;
 o.size=.75+random(k+9)*.95;o.beat=beat;o.tint=Math.floor(random(k+11)*jellyTints.length);o.k=k;
 return o;
}
// Killed creatures (v108): jellyfish and rays can be killed for nothing (no XP, loot, reputation
// or defeat count). Kills are remembered as 'ambient/...' ids in oceanHistory, which every save
// already carries, so they persist and old saves simply have none. `ambientDeaths` is the
// short-lived death animation list (session only).
let ambientDeaths=[];
const rayPoseInfo={x:0,y:0,z:0};
function jellyId(gx,gz,j){return 'ambient/jelly/'+gx+'/'+gz+'/'+j}
function rayId(gx,gz){return 'ambient/ray/'+gx+'/'+gz}
function ambientBurst(kind,x,y,z,size,tint){
 if(ambientDeaths.length>=8)ambientDeaths.shift();
 if(kind==='jelly')ambientDeaths.push({x,y,z,size,tint,t0:time});
 sparks(x,y,z,kind==='ray'?'#9fb8c4':'#d9b8ff',kind==='ray'?10:7);
 sprayBurst(x,y,z,0,1,0,kind==='ray'?1.1:.7,'impact',false);
 playFoley('impact',{x,y,z},.3,30);
}
// Tests the segment a->b (a===b for a melee swing) against creatures near it. Cheap: at most nine
// jelly cells and nine ray cells, with early outs, and callers only invoke it while attacking.
function strikeAmbient(ax,ay,az,bx,by,bz,reach){
 if(!renderer||economy||preferences.quality==='fast'||mode!=='play')return 0;
 const t=preferences.motion?0:time,mx=(ax+bx)/2,mz=(az+bz)/2;
 const sx=bx-ax,sy=by-ay,sz=bz-az,len2=sx*sx+sy*sy+sz*sz;
 const reached=(x,y,z,radius)=>{
  let u=len2>1e-6?((x-ax)*sx+(y-ay)*sy+(z-az)*sz)/len2:0;u=u<0?0:u>1?1:u;
  return Math.hypot(x-ax-sx*u,y-ay-sy*u,z-az-sz*u)<reach+radius;
 };
 let killed=0;
 if(cam.y<=seaLevel-8){
  const cell=34,cx=Math.floor(mx/cell),cz=Math.floor(mz/cell);
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
   const c=jellyCell(gx,gz,cell);if(!c)continue;
   if(Math.hypot(c.bx-mx,c.bz-mz)>40+reach)continue;
   for(let j=0;j<c.count;j++){
    const id=jellyId(gx,gz,j);if(oceanHistory.has(id))continue;
    const o=jellyPose(c,j,t);
    if(!reached(o.x,o.y,o.z,o.size*.7))continue;
    oceanHistory.add(id);killed++;ambientBurst('jelly',o.x,o.y,o.z,o.size,o.tint);
    if(typeof hzJellyBurst==='function')hzJellyBurst(o.x,o.y,o.z,o.size);
   }
  }
 }
 if(cam.y<=seaLevel-6){
  const cell=40,cx=Math.floor(mx/cell),cz=Math.floor(mz/cell);
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
   if(lifeSector(gx,gz,cell)!==1)continue;
   const id=rayId(gx,gz);if(oceanHistory.has(id))continue;
   const r=rayCell(gx,gz,cell,t);if(!r)continue;
   if(!reached(r.x,r.y,r.z,1.6))continue;
   oceanHistory.add(id);killed++;ambientBurst('ray',r.x,r.y,r.z,1,0);
  }
 }
 if(typeof hzStrike==='function')killed+=hzStrike(ax,ay,az,bx,by,bz,reach);
 return killed;
}
function drawAmbientDeaths(){
 if(!ambientDeaths.length)return;
 ambientDeaths=ambientDeaths.filter(d=>time-d.t0<.8&&time>=d.t0);
 for(const d of ambientDeaths){
  const age=(time-d.t0)/.8,s=d.size*(1-age)*(1+.3*age);
  if(renderer&&s>.03)renderer.actor('medusa',[d.x,d.y+age*1.2,d.z],[s,0,0,0,s,0,0,0,s],[age*9,0,0,0],jellyTints[d.tint]);
 }
}
function drawOpenWaterJellies(){
 if(!renderer||economy||preferences.quality==='fast'||cam.y>seaLevel-8)return;
 drawAmbientDeaths();
 const t=preferences.motion?0:time,cell=34,cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell);
 for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
  const c=jellyCell(gx,gz,cell);
  if(!c)continue;
  for(let j=0;j<c.count;j++){
   if(oceanHistory.has(jellyId(gx,gz,j)))continue;
   const o=jellyPose(c,j,t),px=o.x,py=o.y,pz=o.z,size=o.size;
   const d=Math.hypot(px-cam.x,py-cam.y,pz-cam.z);
   if(d>50||d<2||!attends(px,py,pz,2*size,52))continue;
   const s=size*Math.min(1,(50-d)/10,(d-2)/2.5);
   if(s>.03)renderer.actor('medusa',[px,py,pz],[s,0,0,0,s,0,0,0,s],[o.beat,0,0,0],jellyTints[o.tint]);
  }
 }
}
// Sector life (v108). Each sector is inhabited differently: rays glide over the Pump
// Exchange, lantern fish shoal by the Habitation Block, eels coil on the Cable Yard
// seabed, salvage crabs and scavenger schools work Freight Transit, and pale blind
// fish and tube worms haunt the Vault. Everything is stateless (placed from a hash of
// the cell, never from world generation), WebGL only, off in Performance and under a
// hard primitive budget per frame. `lifeStats` is read by tests/ambient.cjs.
const lifeStats={items:0,primitives:0,cells:0},lifeBudget=150,lifeCells=new Map();
const lifeFish={x:0,y:0,z:0,beat:0,bank:0,pitch:0,size:1};
function lifeSector(gx,gz,cell){
 const key=gx+'/'+gz;let v=lifeCells.get(key);
 if(v===undefined){v=sectorAt((gx+.5)*cell,(gz+.5)*cell);if(lifeCells.size>400)lifeCells.clear();lifeCells.set(key,v)}
 return v;
}
// A loose circling shoal of instanced sprats. `glow` adds a few lantern lights.
function lifeShoal(x,y,z,seed,count,radius,rate,glow,t){
 const turn=t*rate+seed;let n=0;
 for(let i=0;i<count;i++){
  const a=turn+i*.55+random(seed+i)*.4,r=radius*(.7+random(seed+i*3)*.6);
  const f=lifeFish;
  f.x=x+Math.sin(a)*r;f.z=z+Math.cos(a)*r;f.y=Math.max(bottomAt(f.x,f.z)+.8,y+Math.sin(a*1.7+i)*1.1);
  if(!attends(f.x,f.y,f.z,.5,46))continue;
  const yaw=a+Math.PI/2;f.beat=t*5+i;f.bank=.15*Math.cos(a);f.pitch=.1*Math.cos(a*1.7+i);f.size=.7+random(seed+i*7)*.4;
  renderer.sprat(f,Math.sin(yaw),Math.cos(yaw));n++;
  if(glow&&i%2===0)glowMote(f.x,f.y-.1,f.z,.16,.55+.3*Math.sin(t*2+i),'#ffc46a');
 }
 return n;
}
// The sector-1 ray of a life cell, or null: same placement as drawSectorLife, used by the attack test.
function rayCell(gx,gz,cell,t){
 const seed=gx*61.9+gz*127.1+worldSeed*.23+11;
 const x=(gx+.15+random(seed+1)*.7)*cell,z=(gz+.15+random(seed+2)*.7)*cell,bed=bottomAt(x,z),top=seaLevel-8;
 if(top-bed<6||random(seed+3)>=.65)return null;
 const mid=bed+Math.min(top-bed-3,6+random(seed+4)*14),a=t*.09+seed,o=rayPoseInfo;
 o.x=x+Math.sin(a)*13;o.z=z+Math.cos(a)*13;o.y=mid+4+Math.sin(t*.13+seed)*1.4;
 return o;
}
function lifeRay(x,y,z,seed,t){
 const a=t*.09+seed,rx=x+Math.sin(a)*13,rz=z+Math.cos(a)*13,ry=y+Math.sin(t*.13+seed)*1.4;
 const yaw=a+Math.PI/2,sn=Math.sin(yaw),cs=Math.cos(yaw),flap=preferences.motion?0:Math.sin(t*1.5+seed)*.5;
 if(!attends(rx,ry,rz,3.5,70))return 0;
 const at=(u,v,w)=>[rx+u*cs+w*sn,ry+v,rz-u*sn+w*cs];
 mesh(rx,ry,rz,.85,.2,1.2,['#8fa3a8','#566a76','#34485a'],yaw,12);
 mesh(...at(0,-.12,.1),.7,.1,1,['#d9e3e0'],yaw,10);
 for(const side of [-1,1]){
  const tip=at(side*3.1,flap*side*.9-.25,-.45),mid=at(side*1.7,flap*side*.5,.35);
  polygon([at(side*.4,.05,.95),mid,tip,at(side*1.5,flap*side*.3,-.95),at(side*.35,.03,-.8)],'#4c6372',null,null,surface.skin);
 }
 branch(at(0,0,-1),at(.25*Math.sin(t*.8+seed),-.05,-3.4),.07,.014,'#34485a',5,surface.skin);
 return 5;
}
function lifeEel(x,z,seed,t){
 const bed=bottomAt(x,z);let n=0,prev=null;
 for(let i=0;i<=12;i++){
  const u=i/12,a=u*5.2+seed,r=1.1-.55*u;
  const lift=Math.max(0,(u-.55)*3.2)*(1+.25*Math.sin(t*.5+seed))+.12;
  const q=[x+Math.cos(a)*r+(preferences.motion?0:Math.sin(t*.7+u*5+seed)*.12*u),bed+.22+u*.5+lift,z+Math.sin(a)*r];
  if(prev&&attends(q[0],q[1],q[2],.5,55)){branch(prev,q,.13-.07*u,.13-.07*(u-1/12),i%2?'#53624a':'#6a7655',5,surface.skin);n++}
  prev=q;
 }
 if(prev)mesh(...prev,.12,.1,.2,['#7d8a5e','#3b4535'],0,8);
 return n+1;
}
function lifeCrab(x,z,seed,t){
 const k=t*.025+seed,cx=x+Math.sin(k)*3.5,cz=z+Math.cos(k*.8)*3.5;
 const y=bottomAt(cx,cz)+.27,yaw=Math.atan2(Math.cos(k),-Math.sin(k*.8)*.8)+Math.PI/2;
 if(!attends(cx,y,cz,.9,40))return 0;
 const sn=Math.sin(yaw),cs=Math.cos(yaw),at=(u,v,w)=>[cx+u*cs+w*sn,y+v,cz-u*sn+w*cs],walk=preferences.motion?0:Math.sin(t*3+seed);
 mesh(cx,y,cz,.52,.17,.4,['#a8704c','#6f4636','#3e2d2b'],yaw,10);
 for(const side of [-1,1]){
  for(let j=0;j<3;j++){
   const w=-.22+j*.22,sw=walk*side*(j%2?1:-1)*.07;
   const knee=at(side*.75,.3,w+sw),foot=at(side*1.05,-.22,w*1.4+sw);
   branch(at(side*.4,.05,w),knee,.032,.026,'#6f4636',4,surface.skin);branch(knee,foot,.026,.01,'#4d3631',4,surface.skin);
  }
  mesh(...at(side*.62,.1,.62),.16,.1,.22,['#c0825a','#7b4b3a'],yaw,8);
 }
 return 12;
}
function lifeWorms(x,z,seed,t){
 let n=0;
 for(let i=0;i<6;i++){
  const wx=x+(random(seed+i)-.5)*3.4,wz=z+(random(seed+i*5)-.5)*3.4,bed=bottomAt(wx,wz),h=.55+random(seed+i*9)*.75;
  if(!attends(wx,bed+h,wz,.8,32))continue;
  const sway=preferences.motion?0:Math.sin(t*.9+i*1.7+seed)*.08;
  const tip=[wx+sway,bed+h,wz+sway*.6];
  branch([wx,bed-.05,wz],tip,.055,.045,'#e6d9cc',5,surface.skin);
  mesh(...tip,.11,.14,.11,['#d8504c','#8e2a38'],0,8,surface.light);n+=2;
 }
 return n;
}
function lifeBlindFish(x,y,z,seed,t){
 const a=t*.05+seed,fx=x+Math.sin(a)*6,fz=z+Math.cos(a*.9)*6,fy=Math.max(bottomAt(fx,fz)+1.4,y+Math.sin(t*.2+seed)*1.2);
 const yaw=a+Math.PI/2;if(!attends(fx,fy,fz,.9,38))return 0;
 const sn=Math.sin(yaw),cs=Math.cos(yaw),wag=preferences.motion?0:Math.sin(t*2.2+seed)*.12;
 mesh(fx,fy,fz,.17,.2,.46,['#ece9e0','#bdc4c6'],yaw,9);
 mesh(fx-sn*.52+cs*wag,fy,fz-cs*.52-sn*wag,.05,.17,.17,['#cfd5d4'],yaw,7);
 return 2;
}
function drawSectorLife(){
 lifeStats.items=0;lifeStats.primitives=0;lifeStats.cells=0;
 if(!renderer||economy||preferences.quality==='fast'||cam.y>seaLevel-6)return;
 const t=preferences.motion?0:time,cell=40,cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell);
 for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
  const sector=lifeSector(gx,gz,cell);
  if(!sector)continue;
  lifeStats.cells++;
  const seed=gx*61.9+gz*127.1+worldSeed*.23+sector*11;
  const x=(gx+.15+random(seed+1)*.7)*cell,z=(gz+.15+random(seed+2)*.7)*cell,bed=bottomAt(x,z),top=seaLevel-8;
  if(top-bed<6||lifeStats.primitives>=lifeBudget)continue;
  const roll=random(seed+3),mid=bed+Math.min(top-bed-3,6+random(seed+4)*14);let n=0;
  if(sector===1){if(roll<.65&&!oceanHistory.has(rayId(gx,gz)))n=lifeRay(x,mid+4,z,seed,t)}
  else if(sector===2){if(roll<.75)n=lifeShoal(x,mid,z,seed,preferences.quality==='sharp'?14:9,3.2,.35,true,t)}
  else if(sector===3){if(roll<.7)n=lifeEel(x,z,seed,t);if(random(seed+5)<.3)n+=lifeEel(x+7,z+5,seed+3,t)}
  else if(sector===4){if(roll<.75)n=lifeCrab(x,z,seed,t);if(random(seed+5)<.5)n+=lifeCrab(x+9,z-6,seed+2,t);
   if(random(seed+6)<.45)n+=lifeShoal(x-8,mid,z+8,seed,7,4.2,.2,false,t)}
  else if(sector===5){if(roll<.7)n=lifeWorms(x,z,seed,t);if(random(seed+5)<.5)for(let j=0;j<3;j++)n+=lifeBlindFish(x,mid,z,seed+j*2.1,t)}
  lifeStats.primitives+=n;if(n)lifeStats.items++;
 }
}
function shedBubbles(at,phase,power,count){
 for(let i=0;i<count;i++){
  const k=phase+i*2.399,spread=.44+random(k+93)*.78;
  const position=at(Math.cos(k)*spread,Math.sin(k)*spread,-random(k+81)*.74);
  const end=at(Math.cos(k)*power*spread,Math.sin(k)*power*spread,-power*(.35+random(k+11)));
  airBubbles.push({position,drift:end.map((v,j)=>v-position[j]),phase:k,age:0,
   life:.48+random(k+72)*.67,radius:.042+random(k+2)*.107});
 }
 if(airBubbles.length>250)airBubbles.splice(0,airBubbles.length-250);
}
function drawSwimWake(){
 for(let i=1;i<swimWake.length;i++){
  const a=swimWake[i-1],b=swimWake[i];
  if(a.chain!==b.chain||Math.max(a.y,b.y)>seaLevel-1.8||!attends(b.x,b.y,b.z,3,56))continue;
  for(const side of [-1,1]){
   const edge=(sample,band)=>{
    const t=sample.age/.56,w=side*(.43+t*.78);
    const spread=w+band*(.025+Math.sin(t*Math.PI)*.15);
    const horizontal=Math.hypot(sample.dx,sample.dz);
    const ux=horizontal?sample.dz/horizontal:1,uz=horizontal?-sample.dx/horizontal:0;
    return [sample.x+ux*spread,sample.y+.37*t+band*.10+t*Math.sin(sample.phase+side)*.18,
     sample.z+uz*spread];
   };
   const opacity=(1-b.age/.56)**2;
   polygon([edge(a,-1),edge(b,-1),edge(b,1),edge(a,1)],waterColor('#52b8e4',opacity*.32),null,null,surface.splash);
   polygon([edge(a,.68),edge(b,.68),edge(b,1),edge(a,1)],waterColor('#b6edff',opacity*.62),null,null,surface.splash);
  }
 }
 for(const drop of airBubbles){
  const t=drop.age/drop.life,ease=1-(1-t)**3;
  const [x,y,z]=drop.position.map((v,i)=>v+drop.drift[i]*ease);
  const height=y+drop.age*.86+Math.sin(drop.phase+t*7)*t*.16;
  const opacity=(1-t)*Math.min(1,.48+t*5);
  if(height<seaLevel-1.2)bubble(x,height,z,drop.radius*(1+t*.5),opacity*Math.min(1,seaLevel-height-1.2),drop.phase+t*5);
 }
}
let wakeChain=0, wakeActive=false;
function waterFrame(x,y,z,dx,dy,dz){
 const horizontal=Math.hypot(dx,dz),ux=horizontal?dz/horizontal:1,uz=horizontal?-dx/horizontal:0;
 return (u,v,w)=>[x+ux*u+dy*uz*v+dx*w,y+horizontal*v+dy*w,z+uz*u-dy*ux*v+dz*w];
}
// Each section is a radius, axial offset and edge distortion. Shared edges form a continuous film.
function waterSheet(at,sections,phase,tint,crest,segments=24){
 const rings=sections.map(([r,w,rough],j)=>Array.from({length:segments},(_,i)=>{
  const a=i*TAU/segments,ripple=Math.sin(3*a+phase)*.45+Math.cos(7*a-phase*.8)*.32+Math.sin(11*a+phase)*.23;
  const radius=r*(1+rough*.22*ripple);
  return at(Math.cos(a)*radius,Math.sin(a)*radius,w+rough*ripple*r*.34);
 }));
 for(let j=1;j<rings.length;j++)for(let i=0;i<segments;i++){
  const k=(i+1)%segments,color=j===rings.length-1?crest:tint;
  polygon([rings[j-1][i],rings[j-1][k],rings[j][k],rings[j][i]],color,null,null,surface.splash);
 }
}
function sprayBurst(x,y,z,dx,dy,dz,power,type,audible=true){
 if(audible)waterSound({x,y,z},type==='breach'?1550:830,180,.18+Math.min(power,2)*.12,(.28+power*.09)*(type==='breach'?solaMovementGain:1));
 if(splashes.length>=24)splashes.shift();
 splashes.push({x,y,z,dx,dy,dz,power,type,age:0,phase:Math.random()*TAU,life:type==='impact'?.54:type==='breach'?.84:.68});
 const frame=waterFrame(x,y,z,dx,dy,dz);
 if(type!=='breach'&&y<seaLevel-1.6)shedBubbles(frame,splashes.at(-1).phase,Math.min(power*1.35,2.5),type==='impact'?10:22);
}
// ---- Round shot visuals -------------------------------------------------------------------------------------
// One glowing orb: an emissive body sphere, a brighter core sphere and two soft halo discs, with a slight
// pulse (still when preferences.motion asks for reduced motion). Used by the Tide shot, the muzzle charge
// and the frost / ember / lumen bolts. `strength` scales the halo opacity.
const orbTones={
 tide:{core:'#f4ffff',body:['#a9f0fb','#4cc8e6'],halo:'#49bfe6'},
 frost:{core:'#ffffff',body:['#e9fbff','#9fdcff'],halo:'#8fd0ff'},
 ember:{core:'#fff0c8',body:['#ffd08a','#ff7a2a'],halo:'#ff7a2a'},
 lumen:{core:'#ffffff',body:['#e8ffff','#7af0ff'],halo:'#6ae6ff'},
 volt:{core:'#fffbd0',body:['#fff0a0','#59b8ff'],halo:'#8fd8ff'}
};
function orbTone(id){return orbTones[id==='thermal'?'ember':id]||orbTones.tide;}
function drawOrb(x,y,z,r,tone,phase=0,strength=1,pulseRate=15){
 if(!tone)tone=orbTones.tide;
 const fast=preferences.quality==='fast'||economy,R=r*(1+(preferences.motion?0:.07*Math.sin(time*pulseRate+phase)));
 if(!attends(x,y,z,R*2.2,110))return;
 mesh(x,y,z,R*.86,R*.86,R*.86,tone.body,0,fast?8:14,surface.light);
 mesh(x,y,z,R*.5,R*.5,R*.5,[tone.core],0,fast?6:10,surface.light);
 if(!renderer){softBlob(x,y,z,R*1.5,waterColor(tone.halo,.4*strength));return;}
 lxSprite(x,y,z,R*1.45,tone.halo,.5*strength,120);
 if(!fast)lxSprite(x,y,z,R*2.3,tone.halo,.24*strength,120);
}
// Expanding round burst for shot impacts and the muzzle release: a thin ring across the travel direction
// and a fading round flash. `f` is a splash record, t its age fraction, ease the eased growth.
function drawRoundBurst(f,t,ease){
 if(typeof orientedRing!=='function'||typeof perpendicular!=='function')return;
 if(!attends(f.x,f.y,f.z,2+f.power,90))return;
 const fast=preferences.quality==='fast'||economy,tone=f.type==='frost'?orbTones.frost:orbTones.tide,[u,v]=perpendicular(f.dx,f.dy,f.dz);
 const rr=.18+(.45+f.power*.6)*ease,fade=1-t;
 orientedRing([f.x,f.y,f.z],u,v,rr,.04+.07*fade,waterColor(tone.halo==='#8fd0ff'?'#d9f6ff':'#bff4ff',.8*fade),fast?14:22);
 if(!fast&&t<.6)orientedRing([f.x,f.y,f.z],u,v,rr*.62,.035,waterColor('#ffffff',.6*fade),16);
 lxSprite(f.x,f.y,f.z,.35+f.power*.5*(1-t*.6),tone.core,.55*fade*fade,90);
}
function drawWaterMotion(){
 drawSwimWake();drawSurf();
 for(const shot of shots){
  // The Tide shot is a round glowing orb (soft core, body and halo) with a short bubble trail. Visual only:
  // hit detection, speed and range live in weapons.js.
  if(typeof shotFx!=='undefined'){shotFx.drawBolt('tide',shot,shots.indexOf(shot));continue;}
  const r=shot.heavy?.52:.30,phase=shot.phase;
  drawOrb(shot.x,shot.y,shot.z,r,orbTones.tide,phase,1);
  const fast=preferences.quality==='fast'||economy;
  for(let i=0;i<(fast?2:4);i++){
   const u=(i+1)/5,a=time*5+phase+i*2.399,off=Math.sin(a)*r*.35*u;
   bubble(shot.x-shot.dx*r*(1.4+u*3.2)+off,shot.y-shot.dy*r*(1.4+u*3.2)+off*.6,shot.z-shot.dz*r*(1.4+u*3.2)-off,.05+(1-u)*r*.14,.62-u*.4,a);
  }
 }
 for(const f of splashes){
  const t=f.age/f.life,ease=1-(1-t)**2,at=waterFrame(f.x,f.y,f.z,f.dx,f.dy,f.dz);
  const radial=f.type!=='impact',r=.15+f.power*ease;
  const thickness=Math.max(.02,Math.sin(t*Math.PI)*(f.type==='breach'?.54:.27)),phase=f.phase+t*7;
  if(f.type==='impact'||f.type==='frost')drawRoundBurst(f,t,ease);
  const alpha=Math.max(0,Math.round((1-t)*170)).toString(16).padStart(2,'0');
  const tint=(f.type==='arc'?'#579bef':f.type==='frost'?'#a8e0ff':f.type==='breaker'?'#e6a85a':'#56badf')+alpha,foam='#d6f5ff'+alpha;
  waterSheet(at,[[r*.57,0,.25],[r*.84,thickness,.52],[r,thickness*(radial?.85:2.4),.76],[r*.99,thickness*(radial?1.05:2.6),.8]],phase,tint,foam,48);
  if(radial)waterSheet(at,[[r*.52,-.21,.2],[r*.74,-.16,.5],[r*.78,-.11,.55]],-phase,tint,foam);
  if(t>.8)continue;
  for(let i=0;i<(preferences.quality==='fast'?8:15);i++){
   const a=i*2.399+f.phase,span=.08+.10*Math.sin(i+.7)**2,tip=r*(1+.17*Math.sin(i*9)**2);
   const lift=(.26+.48*Math.sin(i*4)**2)*Math.sin(t*Math.PI)*f.power*.45;
   const point=(angle,rad,height)=>at(Math.cos(angle)*rad,Math.sin(angle)*rad,height);
   let left=point(a-span,r*.91,thickness),right=point(a+span,r*.91,thickness);
   for(let j=1;j<=5;j++){
    const u=j/5,bend=a+.16*u*u*Math.sin(i+phase*.2),width=span*(1-u*.92);
    const rad=r*.91+(tip-r*.91)*u,height=thickness+lift*Math.sin(u*1.85);
    const l=point(bend-width,rad,height),h=point(bend+width,rad,height);
    polygon([left,right,h,l],j===5?foam:tint,null,null,surface.splash);left=l;right=h;
   }
   const spray=point(a+.08,tip+.13*t,lift+thickness+.10*t);
   if(f.type!=='breach')bubble(...spray,.035+f.power*.065,(1-t)*.85,a+t*8);
  }
 }
}

