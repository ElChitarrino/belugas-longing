'use strict';
// v108 lighting: a small point-light pool plus the things that emit light.
//  - Pool: scene code calls lxAdd() for every light it owns during the frame; the renderer calls
//    lxResolve() once in draw(). The nearest few lights (6 Balanced, 7 High, 3 Performance) are
//    uploaded as shader uniforms (pointLight / pointTint). Lights fade in and out over about 0.3 s,
//    so swapping which light is in the budget never pops. Lights that fell out of the budget keep
//    their last pose until they are dark.
//  - Lighthouse: at night the landmark lamp throws a sweeping beam (sprite chain over the water,
//    a flare at the lamp, a lit pool on terrain and sea through the shader's beam term, and shafts
//    below the surface). Off in daylight.
//  - Lanterns: caged iron lanterns on posts and chains (a stateless hashed layer, plus ones tied to
//    wrecks, arches, subs, city blocks and docks) with a halo sprite and a real light.
//  - Lava rocks: basalt with glowing cracks that spit blobs which cool to pumice; also on every
//    existing 'vent' structure. Warm flickering light.
// Everything here uses its own `oh()` hash salts (9xx) and never rolls inside oceanChunk(), so seeded
// worlds and saved games are unchanged. Prefix `lx` keeps the global namespace clear.
const lxCell=36,lxRange=84,lxHaloRange=104,lxSlots=8,lxMaxItems=192;
const lxPos=new Float32Array(lxSlots*4),lxTint=new Float32Array(lxSlots*4);
const lxItems=[],lxOut=[],lxCand=[],lxCandPool=[];
let lxItemN=0,lxN=0,lxLive=new Map(),lxClock=null,lxFrame=0,lxSeed=null,lxCells=new Map(),lxStructLamps=new WeakMap();
let lxCityLamps=new Map(),lxSprites=0;
const lxEmber=['#ffb36a','#ff5a1e'];
function lxSmooth(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function lxSync(){
 if(lxSeed===worldSeed)return;
 lxSeed=worldSeed;lxCells=new Map();lxCityLamps=new Map();lxLive=new Map();
}
// How many lights the shader may use this frame.
function lxBudget(){return economy||preferences.quality==='fast'?3:preferences.quality==='sharp'?7:6}
// 0 in daylight, 1 at night; dusk and dawn ramp over a few percent of the day.
function lxNight(){return 1-lxSmooth(.1,.45,daylight())}
// Steady when motion is reduced; otherwise a soft two-frequency candle flicker around 1.
function lxFlick(seed,amount=.08){
 if(preferences.motion)return 1;
 return 1+amount*(.6*Math.sin(time*5.3+seed)+.4*Math.sin(time*11.7+seed*1.7));
}
// ---------- the pool ----------
function lxAdd(key,x,y,z,radius,r,g,b,strength=1,beam=0,reach=0){
 if(!renderer||lxItemN>=lxMaxItems||strength<=.002)return false;
 reach=reach||radius;
 const dx=x-cam.x,dy=y-cam.y,dz=z-cam.z,d=Math.sqrt(dx*dx+dy*dy+dz*dz);
 if(d>reach+18)return false;
 const it=lxItems[lxItemN]||(lxItems[lxItemN]={});
 it.key=key;it.x=x;it.y=y;it.z=z;it.r=radius;it.cr=r;it.cg=g;it.cb=b;it.k=strength;it.beam=beam;it.reach=reach;it.d=d;
 it.score=d-(beam?reach*.5:radius*.8);
 lxItemN++;return true;
}
// Pick the nearest lights, smooth them in and out and fill lxPos/lxTint. Returns the light count.
// `dt` is seconds since the last call (tests pass it; the renderer lets it measure).
function lxResolve(dt){
 if(dt===undefined){
  const now=performance.now();
  dt=lxClock===null?.05:Math.max(0,Math.min(.1,(now-lxClock)/1000));lxClock=now;
 }
 lxSync();
 const budget=lxBudget(),slots=Math.min(lxSlots,budget+(budget>=7?1:2));
 lxFrame++;
 const n=lxItemN;lxItemN=0;
 const order=lxItems.slice(0,n).sort((a,b)=>a.score-b.score);
 for(let i=0;i<Math.min(budget,order.length);i++){
  const it=order[i];let s=lxLive.get(it.key);
  if(!s){s={key:it.key,cur:0,want:1,seen:0};lxLive.set(it.key,s)}
  s.x=it.x;s.y=it.y;s.z=it.z;s.r=it.r;s.cr=it.cr;s.cg=it.cg;s.cb=it.cb;s.k=it.k;s.beam=it.beam;s.want=1;s.seen=lxFrame;
 }
 const step=dt*3.5;lxOut.length=0;
 for(const [key,s] of lxLive){
  if(s.seen!==lxFrame)s.want=0;
  s.cur+=Math.max(-step,Math.min(step,s.want-s.cur));
  if(s.cur<=.004&&!s.want){lxLive.delete(key);continue}
  lxOut.push(s);
 }
 lxOut.sort((a,b)=>b.want-a.want||b.cur-a.cur);
 lxPos.fill(0);lxTint.fill(0);
 const count=Math.min(slots,lxOut.length);
 for(let i=0;i<count;i++){
  const s=lxOut[i],f=s.k*s.cur;
  lxPos[i*4]=s.x;lxPos[i*4+1]=s.y;lxPos[i*4+2]=s.z;lxPos[i*4+3]=s.r;
  lxTint[i*4]=s.cr*f;lxTint[i*4+1]=s.cg*f;lxTint[i*4+2]=s.cb*f;lxTint[i*4+3]=s.beam*s.cur;
 }
 lxN=count;return count;
}
// ---------- sprites ----------
// Camera-facing glow disc (the plankton material is a soft emissive disc). `range` can exceed the
// usual 78-unit scene range because flares and beams must read from afar.
const lxQuad=[[-1,-1],[1,-1],[1,1],[-1,1]],lxQuadNormals=lxQuad.map(([u,v])=>[u,v,0]);   // constants: never mutated, shared by every sprite
function lxSprite(x,y,z,r,hex,opacity,range){
 if(!renderer||opacity<.02||!attends(x,y,z,r,range))return false;
 const quad=lxQuad;
 polygon(quad.map(([u,v])=>[x+yawCos*u*r+yawSin*pitchSin*v*r,y+pitchCos*v*r,z-yawSin*u*r+yawCos*pitchSin*v*r]),
  waterColor(hex,opacity),null,lxQuadNormals,surface.plankton);
 lxSprites++;return true;
}
// ---------- lighthouse ----------
function lxLighthouses(){
 const out=[];
 for(const isle of visibleIslands)if(isle.landmark&&isle.summit)out.push({id:'lh/'+Math.round(isle.x)+','+Math.round(isle.z),x:isle.summit[0],y:isle.summit[1]+22,z:isle.summit[2]});
 return out;
}
// Beam azimuth. Matches the lens in the fragment shader (cos/sin of clock*.62); fixed when motion is reduced.
function lxBeamAngle(){return (preferences.motion?0:time)*.62}
// Points of the visible beam: a chain from the lamp that settles onto the sea, then shafts below it.
function lxBeamPoints(lamp,angle,count,under){
 const dx=Math.cos(angle),dz=Math.sin(angle),L=72,out=[];
 const sea=seaLevel+.4;
 for(let i=1;i<=count;i++){
  const s=i/count;
  out.push({x:lamp.x+dx*L*s,y:lamp.y+(sea-lamp.y)*s,z:lamp.z+dz*L*s,r:.7+s*5.2,a:.075*(1-.45*s),under:false});
 }
 for(let j=1;j<=under;j++){
  const f=j/(under+1);
  out.push({x:lamp.x+dx*(L+j*1.6),y:seaLevel-j*3.2,z:lamp.z+dz*(L+j*1.6),r:5.4+j*.9,a:.06*(1-f),under:true});
 }
 return out;
}
function lxDrawLighthouses(){
 const night=lxNight();
 if(night<.02)return;
 const angle=lxBeamAngle(),fast=economy||preferences.quality==='fast';
 for(const lh of lxLighthouses()){
  const dx=lh.x-cam.x,dy=lh.y-cam.y,dz=lh.z-cam.z,d=Math.sqrt(dx*dx+dy*dy+dz*dz);
  if(d>drawDistance+80)continue;
  lxAdd(lh.id,lh.x,lh.y,lh.z,34,1,.9,.66,1.7*night,1,110);
  const submerged=cam.y<seaLevel-.5,haze=submerged?Math.exp(-d*.012)*.5:1;
  // How directly the beam points at the camera: the flare swells as it sweeps past.
  const toCam=Math.hypot(-dx,-dz)||1,aim=Math.max(0,(-dx*Math.cos(angle)-dz*Math.sin(angle))/toCam);
  const flare=night*(.5+.5*Math.pow(aim,4));
  const rad=Math.max(1.5,d*.026)*(1+aim*aim*aim*1.1);
  lxSprite(lh.x,lh.y,lh.z,rad,'#fff3cf',.78*flare*haze,drawDistance);
  lxSprite(lh.x,lh.y,lh.z,rad*2.8,'#ffc977',.22*flare*haze,drawDistance);
  if(d>drawDistance*.9&&!submerged)continue;
  for(const q of lxBeamPoints(lh,angle,fast?12:24,fast?3:7)){
   if(q.under&&!submerged&&cam.y<seaLevel+40)continue;
   lxSprite(q.x,q.y,q.z,q.r,q.under?'#9fe6f0':'#ffe9b0',q.a*night*haze*(q.under?1.5:1),drawDistance);
  }
 }
}
// ---------- lantern layer ----------
function lxCellInfo(gx,gz){
 lxSync();
 const key=(gx+8192)*16384+(gz+8192);
 let c=lxCells.get(key);
 if(c)return c;
 if(lxCells.size>900)lxCells.clear();
 c={lamps:[],lavas:[]};lxCells.set(key,c);
 const x0=gx*lxCell,z0=gz*lxCell,mx=x0+lxCell/2,mz=z0+lxCell/2;
 if(offshore(mx,mz)<12)return c;
 const zone=oceanZone(mx,mz);
 const lampRate=[.5,.35,.6,.95,.28][zone],lavaRate=zone===4?1.35:.05;
 const ok=(x,z,top)=>offshore(x,z)>8&&!cityLotAt(x,z,2)&&!missionSites.some(t=>Math.hypot(t.x-x,t.z-z)<6)&&top<seaLevel-9;
 const nLamp=Math.floor(lampRate)+(oh(gx,gz,901)<lampRate%1?1:0);
 for(let i=0;i<nLamp;i++){
  const x=x0+3+oh(gx,gz,910+i)*(lxCell-6),z=z0+3+oh(gx,gz,920+i)*(lxCell-6);
  // About one in three is a short string of lanterns marking a seabed path.
  const run=oh(gx,gz,930+i)<.32?2+Math.floor(oh(gx,gz,940+i)*3):1,bearing=oh(gx,gz,950+i)*TAU;
  for(let q=0;q<run;q++){
   const lx=x+Math.cos(bearing)*q*8,lz=z+Math.sin(bearing)*q*8,y=bottomAt(lx,lz);
   if(!ok(lx,lz,y+3.4))continue;
   c.lamps.push({id:'light/lamp/'+gx+','+gz+'/'+i+'/'+q,x:lx,y,z:lz,s:.9+oh(gx,gz,960+i*7+q)*.35,ang:oh(gx,gz,970+i*7+q)*TAU,mode:'post'});
  }
 }
 const nLava=Math.floor(lavaRate)+(oh(gx,gz,902)<lavaRate%1?1:0);
 for(let i=0;i<nLava;i++){
  const x=x0+4+oh(gx,gz,980+i)*(lxCell-8),z=z0+4+oh(gx,gz,990+i)*(lxCell-8),y=bottomAt(x,z);
  if(!ok(x,z,y+4))continue;
  const s=.8+oh(gx,gz,1000+i)*.8,h=(1.5+oh(gx,gz,1010+i)*1.2)*s,period=3.4+oh(gx,gz,1020+i)*3;
  c.lavas.push({id:'light/lava/'+gx+','+gz+'/'+i,x,y,z,s,h,top:y+h,seed:Math.floor(oh(gx,gz,1030+i)*65535),period,phase:oh(gx,gz,1040+i)*period});
 }
 return c;
}
// Lanterns tied to existing structures (read only: chunk data is never modified).
function lxStructLampList(st){
 let l=lxStructLamps.get(st);
 if(l)return l;
 l=[];lxStructLamps.set(st,l);
 const ca=Math.cos(st.ang),sa=Math.sin(st.ang);
 const post=(id,x,z,s=1)=>{const y=bottomAt(x,z);if(y<seaLevel-9)l.push({id:'light/'+st.k+'/'+Math.round(st.x)+','+Math.round(st.z)+'/'+id,x,y,z,s,ang:st.ang+id,mode:'post'})};
 if(st.k==='wreck'){const half=3.9*st.s;post(0,st.x+ca*half*1.15+sa*1.6,st.z+sa*half*1.15-ca*1.6);post(1,st.x-ca*half*1.15-sa*1.6,st.z-sa*half*1.15+ca*1.6)}
 else if(st.k==='sub'){post(0,st.x-ca*3.9*st.s,st.z-sa*3.9*st.s,.9)}
 else if(st.k==='arch'&&st.h){l.push({id:'light/arch/'+Math.round(st.x)+','+Math.round(st.z),x:st.x,y:st.y+st.h-1.1*st.s,z:st.z,s:1,ang:st.ang,mode:'hang',chain:1.1*st.s})}
 return l;
}
// City street lamps and dock lamps (cached per city; positions only depend on the city layout).
function lxCityLampList(city){
 let l=lxCityLamps.get(city.id);
 if(l)return l;
 if(lxCityLamps.size>60)lxCityLamps.clear();
 l=[];lxCityLamps.set(city.id,l);
 city.lots.forEach((lot,i)=>{
  if(i>11||oh(lot.x*8|0,lot.z*8|0,1050)>.5)return;
  const x=lot.x+lot.w*.5+.9,z=lot.z,y=bottomAt(x,z);
  l.push({id:city.id+'lamp/'+i,x,y,z,s:.95,ang:i,mode:'post'});
 });
 for(const site of city.sites)if(site.role!=='berth')l.push({id:site.id+'/lamp',x:site.x+1.1,y:site.y-.85,z:site.z,s:.8,ang:1,mode:'post'});
 return l;
}
function lxLanternCore(l,o){
 // Light and halo sit at the glowing core of the cage.
 const h=l.mode==='hang'?l.chain:2.6*l.s,arm=l.mode==='hang'?0:.7*l.s,drop=l.mode==='hang'?.18:.64*l.s;
 o.x=l.x+Math.cos(l.ang)*arm;o.z=l.z+Math.sin(l.ang)*arm;o.y=l.y+(l.mode==='hang'?-h-.2:h-drop+.1*l.s);
 return o;
}
const lxCore={x:0,y:0,z:0};
function lxDrawLantern(l,far,flick){
 const s=l.s,ca=Math.cos(l.ang),sa=Math.sin(l.ang),iron=['#3a403d','#262b29'],core=lxLanternCore(l,lxCore);
 const cx=core.x,cy=core.y,cz=core.z;
 let topY;
 if(l.mode==='hang'){
  topY=l.y;
  // Chain of three links from the arch down to the cage.
  for(let j=0;j<3;j++)mesh(l.x,l.y-.15-j*(l.chain-.35)/3,l.z,.03,.07,.03,['#4a4f4b'],j*.9,5,surface.metal);
 }else{
  const h=2.6*s;topY=l.y+h;
  branch([l.x,l.y-.1,l.z],[l.x,l.y+h,l.z],.09*s,.06*s,'#2f3433',far?5:7,surface.metal);
  mesh(l.x,l.y+.08,l.z,.24*s,.1*s,.24*s,iron,0,6,surface.metal);
  const bend=[l.x+ca*.3*s,l.y+h+.3*s,l.z+sa*.3*s];
  branch([l.x,l.y+h,l.z],bend,.05*s,.04*s,'#2f3433',5,surface.metal);
  branch(bend,[cx,l.y+h+.12*s,cz],.04*s,.035*s,'#2f3433',5,surface.metal);
  topY=l.y+h+.12*s;
  // Short chain from the arm to the cage.
  if(!far)for(let j=0;j<2;j++)mesh(cx,topY-.1*s-j*.17*s,cz,.025*s,.065*s,.025*s,['#4a4f4b'],j,5,surface.metal);
  else branch([cx,topY,cz],[cx,cy+.24*s,cz],.02*s,.02*s,'#3a403d',4,surface.metal);
 }
 // Iron cage: cap, base ring, four corner bars and a glowing core.
 mesh(cx,cy+.27*s,cz,.19*s,.07*s,.19*s,iron,0,far?6:8,surface.metal);
 mesh(cx,cy-.22*s,cz,.16*s,.045*s,.16*s,iron,0,far?6:8,surface.metal);
 if(!far)for(let q=0;q<4;q++){
  const a=q*TAU/4+Math.PI/4,bx=cx+Math.cos(a)*.145*s,bz=cz+Math.sin(a)*.145*s;
  branch([bx,cy-.2*s,bz],[bx,cy+.25*s,bz],.014*s,.014*s,'#2c302e',4,surface.metal);
 }
 mesh(cx,cy,cz,.095*s*flick,.15*s*flick,.095*s*flick,['#fff4cc','#ffb454'],0,far?6:8,surface.light);
}
// ---------- lava ----------
// One spat blob. Hot (emissive, orange to red) while it arcs, then dark pumice drifting upward.
// Returns null when the blob is not in flight. Pure function of (rock, tm, k) so tests can replay it.
function lxLavaBlob(rk,tm,k,o={}){
 const u=((tm+rk.phase)%rk.period+rk.period)%rk.period,a=u-k*.13;
 if(a<0||a>2.9)return null;
 const ang=oh(rk.seed,k,911)*TAU,sp=1.3+oh(rk.seed,k,912)*1.9;
 const fall=Math.min(a,1.5),rise=Math.max(0,a-1.5),horiz=(1-Math.exp(-a*1.3))/1.3*sp;
 o.x=rk.x+Math.cos(ang)*horiz;o.z=rk.z+Math.sin(ang)*horiz;
 o.y=rk.top+3.1*fall-1.2*fall*fall+rise*.55;
 o.heat=Math.max(0,1-a/1.9);o.r=(.17+.07*oh(rk.seed,k,913))*(1-.3*a/2.9);o.age=a;
 return o;
}
// Glow factor of a rock: a steady ember with a brighter pulse as it spits.
function lxLavaGlow(rk,tm){
 const u=((tm+rk.phase)%rk.period+rk.period)%rk.period;
 return .62+.5*Math.exp(-u*1.8)+.08*Math.sin(tm*6.1+rk.seed);
}
const lxBlob={};
function lxDrawBlobs(rk,tm,far){
 if(preferences.motion)return;
 for(let k=0;k<(far?2:4);k++){
  const b=lxLavaBlob(rk,tm,k,lxBlob);
  if(!b)continue;
  if(b.heat>.05){
   const hot=b.heat>.55?['#fff0b0','#ffa040']:b.heat>.25?['#ff6a22','#c8300e']:['#7a2a14','#401810'];
   mesh(b.x,b.y,b.z,b.r,b.r,b.r,hot,0,far?5:6,surface.light);
   if(!far&&b.heat>.3)lxSprite(b.x,b.y,b.z,b.r*4.2,'#ff9a3c',.3*b.heat,70);
  }else mesh(b.x,b.y,b.z,b.r,b.r*.9,b.r,['#4a3f3a','#2c2624'],0,far?5:6,surface.stone);
  if(!far&&b.age>.5&&(k&1))bubble(b.x,b.y+.2,b.z,.05+.04*b.age,.5,k+b.age*3);
 }
}
function lxDrawLava(rk,far,tm,glow){
 const {x,y,z,s,seed,h}=rk,live=preferences.motion?0:1;
 const crown=crag(x,y-.25,z,.95*s,h,['#2b2522','#3e332d','#1c1816'],seed,far,1.5,.62,4),cx=crown[0],cz=crown[2];
 mesh(cx,y+h+.02,cz,.46*s*glow,.16*s,.46*s*glow,['#fff0b0','#ff8f3a'],0,far?6:8,surface.light);
 mesh(x,y-.12,z,1.5*s*(.96+.04*Math.sin(tm*1.4+seed)),.09*s,1.5*s*(.96+.04*Math.sin(tm*1.4+seed)),lxEmber,0,far?6:8,surface.light);
 for(let q=0;q<(far?1:3);q++){
  const f=.18+q*.26,a=oh(seed,q,921)*TAU,rr=.95*s*(1.55-.5*f),fl=.85+.15*Math.sin(tm*3.3+q*2.1)*live;
  mesh(x+Math.cos(a)*rr,y-.2+h*f,z+Math.sin(a)*rr,.08*s,.38*s*fl,.08*s,lxEmber,a,5,surface.light);
 }
 lxDrawBlobs(rk,tm,far);
 if(!far&&!preferences.motion)for(let q=0;q<3;q++){
  const u=(tm*.45+q/3+seed*.001)%1;
  bubble(cx+Math.sin(u*8+q)*.25,y+h+.3+u*5,cz+Math.cos(u*6+q)*.25,.05+.12*u,Math.sin(u*Math.PI)*.6,seed+q);
 }
}
// ---------- per-frame driver ----------
function lxCandidate(kind,ref,d){
 const c=lxCand.length<lxCandPool.length?lxCandPool[lxCand.length]:(lxCandPool.push({}),lxCandPool[lxCandPool.length-1]);
 c.kind=kind;c.ref=ref;c.d=d;lxCand.push(c);
}
const lxStructRocks=new WeakMap();
function lxVentRock(st){
 // A vent structure doubles as a lava rock: spit from its chimney top (chunk data itself is untouched).
 let r=lxStructRocks.get(st);
 if(r)return r;
 const a=Math.round(st.x),b=Math.round(st.z);
 r={id:'light/vent/'+a+','+b,x:st.x,y:st.y,z:st.z,top:st.y+(st.h||3)+.25,seed:Math.floor(oh(a,b,1060)*65535),
  period:3.8+oh(a,b,1061)*2.6,phase:oh(a,b,1062)*5,s:st.s,h:st.h||3};
 lxStructRocks.set(st,r);return r;
}
function drawLightSources(){
 if(!renderer||choir)return;
 lxSync();lxSprites=0;
 lxDrawLighthouses();
 if(cam.y>seaLevel+3)return;
 const fast=economy||preferences.quality==='fast',tm=preferences.motion?0:time;
 lxCand.length=0;
 const cx=Math.floor(cam.x/lxCell),cz=Math.floor(cam.z/lxCell);
 for(let gx=cx-3;gx<=cx+3;gx++)for(let gz=cz-3;gz<=cz+3;gz++){
  const c=lxCellInfo(gx,gz);
  for(const l of c.lamps){const d=Math.hypot(l.x-cam.x,l.y+2-cam.y,l.z-cam.z);if(d<lxHaloRange)lxCandidate(0,l,d)}
  for(const r of c.lavas){const d=Math.hypot(r.x-cam.x,r.top-cam.y,r.z-cam.z);if(d<lxHaloRange)lxCandidate(1,r,d)}
 }
 for(const c of oceanChunks.values())for(const st of c.structs||[]){
  if(st.k==='vent'){const r=lxVentRock(st),d=Math.hypot(r.x-cam.x,r.top-cam.y,r.z-cam.z);if(d<lxHaloRange)lxCandidate(2,r,d)}
  else if(st.k==='wreck'||st.k==='sub'||st.k==='arch'){
   if(Math.hypot(st.x-cam.x,st.z-cam.z)>lxHaloRange)continue;
   for(const l of lxStructLampList(st)){const d=Math.hypot(l.x-cam.x,l.y+2-cam.y,l.z-cam.z);if(d<lxHaloRange)lxCandidate(0,l,d)}
  }
 }
 for(const city of nearbyCities){
  if(Math.hypot(city.x-cam.x,city.z-cam.z)>lxHaloRange+30)continue;
  for(const l of lxCityLampList(city)){const d=Math.hypot(l.x-cam.x,l.y+2-cam.y,l.z-cam.z);if(d<lxHaloRange)lxCandidate(0,l,d)}
 }
 lxCand.sort((a,b)=>a.d-b.d);
 const haloBudget=fast?10:26,seedOf=s=>s.length*7+s.charCodeAt(s.length-1);
 let halos=0;
 for(const c of lxCand){
  if(c.kind===0){
   const l=c.ref,core=lxLanternCore(l,lxCore),f=lxFlick(seedOf(l.id),.07);
   if(c.d<lxRange)lxAdd(l.id,core.x,core.y,core.z,8.5*l.s,1,.7,.36,1.9*f,0);
   if(c.d<64&&attends(l.x,l.y+1.8,l.z,2.4,70))lxDrawLantern(l,fast||c.d>34,f);
   if(halos<haloBudget&&c.d<lxHaloRange){
    const fade=1-lxSmooth(60,lxHaloRange,c.d);
    if(lxSprite(core.x,core.y,core.z,.6+c.d*.013,'#ffc878',.4*f*fade,lxHaloRange+6))halos++;
   }
  }else{
   const r=c.ref,glow=lxLavaGlow(r,tm),f=lxFlick(r.seed,.1);
   if(c.d<lxRange-30)lxAdd(r.id,r.x,r.top+.6,r.z,10*(r.s||1),1,.4,.11,1.9*glow*f,0);
   if(c.d<70&&attends(r.x,r.top,r.z,4,78)){
    if(c.kind===1)lxDrawLava(r,fast||c.d>38,tm,glow);
    else lxDrawBlobs(r,tm,fast||c.d>38);
   }
   if(halos<haloBudget&&c.d<lxHaloRange){
    if(lxSprite(r.x,r.top+.4,r.z,1.1+c.d*.012+r.s*.5,'#ff8a3a',.34*glow*(1-lxSmooth(60,lxHaloRange,c.d)),lxHaloRange+6))halos++;
   }
  }
 }
}
