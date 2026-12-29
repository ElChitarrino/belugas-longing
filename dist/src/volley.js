'use strict';
// Foe attacks and elite hunters (v109). Wild roles keep their authored first attack (fauna.js); from the
// second strike on many mix in a ranged volley or a melee variant (see attackKinds / roleAlt there). This
// file runs the projectiles those attacks create, the stateful melee moves, the wind-up telegraphs and the
// elite brain (flank, feint, dodge charged shots, retreat to heal and call the pack, cover, ink).
// All of it is transient encounter state: nothing here is saved and nothing draws from the ocean RNG.
let foeShots=[],foeGlobs=[],foeClouds=[],foeMines=[],foeFx=[];
function resetVolleys(){foeShots=[];foeGlobs=[];foeClouds=[];foeMines=[];foeFx=[];resetGore()}
// A frozen copy of the shooter: damage reads its level, and it stays valid after the shooter is gone.
const shooter=e=>({x:e.x,y:e.y,z:e.z,rank:e.rank,elite2:e.elite2,maxHp:e.maxHp,water:true});
const shotDir=(e,yaw)=>{
 const c=Math.cos(yaw),s=Math.sin(yaw),x=e.ax*c+e.az*s,z=e.az*c-e.ax*s,y=e.ay,l=Math.hypot(x,y,z)||1;
 return [x/l,y/l,z/l];
};
function spineYaws(e){
 const n=e.elite2?7:5,out=[];
 for(let i=0;i<n;i++)out.push((i-(n-1)/2)*.2);
 return out;
}
// Fires the second move of a role once its wind-up ends. Rush-style variants reuse the engine lunge.
function launchAttack(e,a,d){
 const from=shooter(e);
 if(a.biome&&typeof launchBiomeAttack==='function'&&launchBiomeAttack(e,a,d,from))return;
 if(a.id==='spines'){
  for(const yaw of spineYaws(e)){
   const [dx,dy,dz]=shotDir(e,yaw);
   if(foeShots.length<40)foeShots.push({x:e.x+dx*.9,y:e.y+dy*.9,z:e.z+dz*.9,dx,dy,dz,t:.95,speed:12,from});
  }
  waterSound(e,900,2200,.18,.08);if(typeof csFoe==='function')csFoe('spines','launch',e);return;
 }
 if(a.id==='spit'||a.id==='ink'){
  const m=e.mark??{x:p.x,y:p.y,z:p.z},dist=Math.hypot(m.x-e.x,m.y-e.y,m.z-e.z);
  if(foeGlobs.length<10)foeGlobs.push({type:a.id,sx:e.x,sy:e.y,sz:e.z,tx:m.x,ty:Math.max(bottomAt(m.x,m.z)+.5,m.y),tz:m.z,age:0,T:Math.max(.8,dist/8),arc:Math.min(2.2,dist*.18),from});
  waterSound(e,300,160,.3,.1);if(typeof csFoe==='function')csFoe(a.id,'launch',e);return;
 }
 if(a.id==='mine'){
  if(foeMines.length<5)foeMines.push({x:e.x+e.ax*1.1,y:e.y+e.ay*1.1,z:e.z+e.az*1.1,vx:e.ax*1.4,vy:e.ay*1.4,vz:e.az*1.4,age:0,life:6.5,from});
  waterSound(e,500,1100,.3,.07);if(typeof csFoe==='function')csFoe('mine','launch',e);return;
 }
 if(a.id==='sonic'){
  foeFx.push({kind:'cone',x:e.x,y:e.y,z:e.z,ax:e.ax,ay:e.ay,az:e.az,age:0,life:.5,range:a.range,color:a.color});
  waterSound(e,150,60,.7,.16,true);if(typeof csFoe==='function')csFoe('sonic','launch',e);
  const ox=p.x-e.x,oy=p.y-e.y,oz=p.z-e.z,dist=Math.hypot(ox,oy,oz)||1;
  if(dist<a.range&&(ox*e.ax+oy*e.ay+oz*e.az)/dist>Math.cos(.5)&&clearWater(e,p,dist)&&strikePlayer(e,1.2)){
   stamina=Math.max(0,stamina-18);staminaDelay=Math.max(staminaDelay,1);
  }
  return;
 }
 if(a.id==='tail'){
  foeFx.push({kind:'ring',x:e.x,y:e.y-.3,z:e.z,r:a.range,age:0,life:.45,color:a.color});
  sprayBurst(e.x,e.y,e.z,0,1,0,1.2,'impact',false);if(typeof csFoe==='function')csFoe('tail','launch',e);
  if(d<a.range&&clearWater(e,p,d))strikePlayer(e,1.1);
  return;
 }
 if(a.id==='spin'){e.spinT=.62;e.spinAng=0;e.spinHit=false;return}
 if(a.id==='combo'){e.lunge=.28;e.comboLeft=2;e.comboGap=-1;return}
 if(a.id==='ambush'){
  const ox=p.x-e.x,oy=p.y-e.y+.4,oz=p.z-e.z,l=Math.hypot(ox,oy,oz)||1;
  e.ax=ox/l;e.ay=oy/l;e.az=oz/l;e.lunge=.46;
  sparks(e.x,e.y-.4,e.z,'#c8b48a',10);
 }
}
// Per-enemy tick, called before the normal brain. Returns true when it owned the tick.
function advanceFoe(e,dt,d,ox,oy,oz){
 if(!e.role)return false;
 if(e.guardian&&typeof guardianBrain==='function')return guardianBrain(e,dt,d,ox,oy,oz);
 if(e.role.bio&&typeof advanceBiomeFoe==='function'&&advanceBiomeFoe(e,dt,d,ox,oy,oz))return true;
 if(e.elite2&&eliteBrain(e,dt,d,ox,oy,oz))return true;
 if(e.spinT>0){
  e.spinT=Math.max(0,e.spinT-dt);e.spinAng=(e.spinAng||0)+dt*TAU*3.4;
  move(e,e.ax*8.5*dt,e.az*8.5*dt,.36,e.ay*5*dt);
  if(!e.spinHit&&near(e,2.1)&&clearWater(e,p,d)&&strikePlayer(e,1))e.spinHit=true;
  return true;
 }
 if(e.comboLeft>0&&e.lunge<=0&&e.wind<=0&&e.flash<=0){
  if(e.comboGap<0)e.comboGap=.2;
  e.comboGap-=dt;
  e.angle=Math.atan2(ox,oz);
  if(e.comboGap<=0){
   const l=d||1;e.ax=ox/l;e.ay=oy/l;e.az=oz/l;e.lunge=.28;e.comboLeft--;e.comboGap=-1;
   enemySound(e,true);
  }
  return true;
 }
 if(e.wind>0&&e.atk?.id==='ambush'){
  // Creep along the seabed beneath Sola before the strike rises.
  const h=Math.hypot(ox,oz)||1,ty=bottomAt(e.x,e.z)+.5;
  move(e,ox/h*2.4*dt,oz/h*2.4*dt,.36,(ty-e.y)*Math.min(1,dt*4));
 }
 return false;
}
// ---------- elites ----------
function eliteBrain(e,dt,d,ox,oy,oz){
 if(!e.noticed&&d<17&&time>(eliteBrain.gap||0)){
  e.noticed=true;eliteBrain.gap=time+6;
  announce(wildName(e)+' · '+battleText('Tougher and smarter','Zäher und klüger'),2.6);
 }
 if(e.healT>0){
  e.healT-=dt;
  const c=e.cover,tx=c?c.x-e.x:-ox,tz=c?c.z-e.z:-oz,l=Math.hypot(tx,tz)||1;
  e.angle=Math.atan2(tx,tz);
  if(!c||l>.8)move(e,tx/l*3.6*dt,tz/l*3.6*dt,.36,(c?(c.y-e.y)*Math.min(1,dt*2):.2*dt));
  e.hp=Math.min(e.maxHp,e.hp+e.maxHp*.34/2.6*dt);
  if((e.healBeat=(e.healBeat||0)-dt)<=0){e.healBeat=.3;sparks(e.x,e.y,e.z,'#8beabb',2)}
  if(e.healT<=0){e.cool=Math.min(e.cool,.4);e.cover=null}
  return true;
 }
 if(!e.retreated&&e.hp>0&&e.hp<=e.maxHp*.42&&e.flash<=0&&!e.wind&&!(e.lunge>0)&&!(e.spinT>0)&&d<20){
  startRetreat(e,ox,oz);return true;
 }
 if(e.sidestep>0){
  e.sidestep-=dt;move(e,e.sideX*6.5*dt,e.sideZ*6.5*dt,.36,0);return true;
 }
 e.dodgeRest=Math.max(0,(e.dodgeRest||0)-dt);
 if(!e.wind&&!(e.lunge>0)&&!e.dodgeRest&&shots.length){
  for(const s of shots){
   if(!s.heavy)continue;
   const rx=e.x-s.x,ry=e.y-s.y,rz=e.z-s.z,along=rx*s.dx+ry*s.dy+rz*s.dz;
   if(along<0||along>9)continue;
   const px=rx-s.dx*along,py=ry-s.dy*along,pz=rz-s.dz*along,off=Math.hypot(px,py,pz);
   if(off>1.6||(s.phase*977)%1>.6)continue;
   // Step sideways, out of the line of the charged shot.
   const hx=Math.hypot(px,pz),straight=hx<.05;
   e.sideX=straight?-s.dz:px/hx;e.sideZ=straight?s.dx:pz/hx;e.sidestep=.3;e.dodgeRest=1.7;
   sparks(e.x,e.y,e.z,'#bfe9ff',4);
   return true;
  }
 }
 return false;
}
function startRetreat(e,ox,oz){
 e.retreated=true;e.healT=2.6;e.healBeat=0;e.cover=null;
 // Cover: the nearest rock or pillar, taking its far side from Sola.
 let best=18;
 for(const group of [oceanRocks,oceanSolids])for(const r of group){
  const d=Math.hypot(r.x-e.x,r.z-e.z);
  if(d>=best)continue;
  const ax=r.x-p.x,az=r.z-p.z,al=Math.hypot(ax,az)||1,reach=Math.max(r.rx,r.rz)+1.4;
  const cx=r.x+ax/al*reach,cz=r.z+az/al*reach,cy=Math.max(r.y,bottomAt(cx,cz)+1);
  if(blocked(cx,cz,.3,cy))continue;
  best=d;e.cover={x:cx,y:cy,z:cz};
 }
 for(const other of enemies){
  if(other===e||!other.hp||!other.role||other.boss||Math.hypot(other.x-e.x,other.y-e.y,other.z-e.z)>14)continue;
  other.alert=6;other.cool=Math.min(other.cool,.5);
 }
 releaseInk(e);
 announce(wildName(e)+' '+battleText('retreats to recover','zieht sich zurück, um sich zu erholen'),2.2);
 sparks(e.x,e.y,e.z,'#8beabb',8);
}
// Spoils of an elite: pearls, ore, a heart and a little extra XP on top of the normal award.
function eliteReward(e){
 const pearlsGain=2+Math.floor((e.rank||1)/10);
 pearls+=pearlsGain;gainXP(10+(e.rank||1));
 const ore=addOre(1,1+Math.floor((e.rank||1)/12));
 if(!healthDrops.some(h=>!h.collected&&Math.hypot(h.x-e.x,h.z-e.z)<1.5))healthDrops.push({x:e.x,y:Math.max(bottomAt(e.x,e.z)+.75,e.y),z:e.z,collected:false});
 announce(battleText('Elite fallen · Reward','Elite besiegt · Belohnung')+' · +'+pearlsGain+' '+battleText('pearls','Perlen')+(ore||''),3);
}
// Elite promotion at stream time. Independent hashes only; never touches the chunk's own RNG stream, and
// runs after oceanChunk() returned, so seeded content and the generation baseline are unchanged.
function promoteElites(chunk){
 if(chunk.elitesDone||!chunk.pack)return;
 chunk.elitesDone=true;
 chunk.pack.forEach((e,j)=>{
  if(!e.role||e.boss||e.guardian||e.elite2||String(e.oceanId).startsWith('watch/'))return;
  const rate=String(e.oceanId).startsWith('eco/')?.08:.09;
  if((e.rank||1)>=4&&oh(chunk.cx,chunk.cz,520+j)<rate){e.elite2=true;e.rank+=3;e.tuneKey=undefined;e.eco='elite'}
 });
}
// ---------- projectiles ----------
function advanceVolleys(dt){
 advanceGore(dt);
 if(!foeShots.length&&!foeGlobs.length&&!foeClouds.length&&!foeMines.length&&!foeFx.length)return;
 for(const s of foeShots){
  const step=Math.min(s.t,dt)*s.speed;
  s.x+=s.dx*step;s.y+=s.dy*step;s.z+=s.dz*step;s.t-=dt;
  if(blocked(s.x,s.z,0,s.y)||typeof coverStops==='function'&&coverStops(s)){s.t=0;s.end='rock';continue}
  if(s.refl){if(typeof reflectedShot==='function')reflectedShot(s);continue}
  if(near(s,.62)){
   if(typeof guardShot==='function'&&guardShot(s))continue;
   if(strikePlayer({...s.from,x:p.x-s.dx,y:p.y-s.dy,z:p.z-s.dz},.5)){s.t=0;s.end='hit';}
  }
 }
 if(typeof csProjStep==='function')csProjStep(foeShots,dt,'spine');
 foeShots=foeShots.filter(s=>s.t>0);
 for(const g of foeGlobs){
  g.age+=dt;
  if(g.age<g.T)continue;
  const land={x:g.tx,y:g.ty,z:g.tz};
  if(typeof csFoe==='function')csFoe(g.type,'land',land);
  foeFx.push({kind:'ring',x:g.tx,y:g.ty,z:g.tz,r:1.5,age:0,life:.4,color:g.type==='ink'?'#9a78d8':'#a4f06a'});
  sparks(g.tx,g.ty,g.tz,g.type==='ink'?'#6e5aa8':'#a4f06a',8);
  if(foeClouds.length<8)foeClouds.push({...land,r:1.75,age:0,life:3.4,tick:.25,type:g.type,from:g.from});
  if(near(land,1.3)&&clearWater(land,p,Math.hypot(g.tx-p.x,g.ty-p.y,g.tz-p.z)))strikePlayer({...g.from,x:g.tx,y:g.ty,z:g.tz},.6);
  g.done=true;
 }
 foeGlobs=foeGlobs.filter(g=>!g.done);
 for(const c of foeClouds){
  c.age+=dt;c.tick-=dt;
  if(c.tick<=0){
   c.tick=.9;
   if(Math.hypot(p.x-c.x,(p.y-c.y)*.7,p.z-c.z)<c.r&&combatImpact(scaleHit(Math.max(1,Math.ceil(enemyDamage(c.from)/2))))){sparks(p.x,p.y,p.z,'#a4f06a',3);if(typeof csFoe==='function')csFoe('cloud','hit',c);}
  }
 }
 foeClouds=foeClouds.filter(c=>c.age<c.life);
 for(const m of foeMines){
  m.age+=dt;
  const ox=p.x-m.x,oy=p.y-m.y,oz=p.z-m.z,d=Math.hypot(ox,oy,oz)||1,turn=Math.min(1,dt*1.7);
  m.vx+=(ox/d*2.5-m.vx)*turn;m.vy+=(oy/d*2.5-m.vy)*turn;m.vz+=(oz/d*2.5-m.vz)*turn;
  const nx=m.x+m.vx*dt,ny=m.y+m.vy*dt,nz=m.z+m.vz*dt;
  if(!blocked(nx,nz,.1,ny)){m.x=nx;m.y=ny;m.z=nz}
  let popped=false;
  for(const s of shots)if(Math.hypot(s.x-m.x,s.y-m.y,s.z-m.z)<.95){s.t=0;popped=true}
  if(popped){sparks(m.x,m.y,m.z,'#bfeeff',8);if(typeof csFoe==='function')csFoe('mine','pop',m);m.age=m.life+1;continue}
  if(d<1.15||m.age>=m.life){
   if(d<2)strikePlayer({...m.from,x:m.x,y:m.y,z:m.z},1.4);
   foeFx.push({kind:'ring',x:m.x,y:m.y,z:m.z,r:2.2,age:0,life:.4,color:'#9fe7ff'});
   sparks(m.x,m.y,m.z,'#9fe7ff',14);if(typeof csFoe==='function')csFoe('mine','boom',m);m.age=m.life+1;
  }
 }
 if(typeof csProjStep==='function')csProjStep(foeMines,dt,'mine');
 foeMines=foeMines.filter(m=>m.age<=m.life);
 for(const f of foeFx)f.age+=dt;
 foeFx=foeFx.filter(f=>f.age<f.life);
}
// ---------- drawing ----------
function globAt(g){
 const s=Math.min(1,g.age/g.T);
 return [g.sx+(g.tx-g.sx)*s,g.sy+(g.ty-g.sy)*s+4*g.arc*s*(1-s),g.sz+(g.tz-g.sz)*s];
}
function drawFoeShots(){
 for(const s of foeShots){
  if(!attends(s.x,s.y,s.z,1,drawDistance))continue;
  const a=[s.x-s.dx*.9,s.y-s.dy*.9,s.z-s.dz*.9];
  branch(a,[s.x,s.y,s.z],.02,.05,'#fff0c4',5,surface.light);
  branch([s.x,s.y,s.z],[s.x+s.dx*.35,s.y+s.dy*.35,s.z+s.dz*.35],.05,.004,'#ffb257',5,surface.light);
 }
 for(const g of foeGlobs){
  const [x,y,z]=globAt(g),ink=g.type==='ink';
  if(!attends(x,y,z,1,drawDistance))continue;
  mesh(x,y,z,.3,.3,.3,ink?['#b7a1ee','#5a447f','#2a2142']:['#d6ff9b','#8bd34b','#4b7d2a'],0,10,surface.light);
  // Landing mark: readable from the start, so the player can swim clear.
  drawPressureRing(g.tx,g.ty,g.tz,1.75,true,ink?'#9a78d88c':'#a4f06a8c');
 }
 for(const c of foeClouds){
  if(!attends(c.x,c.y,c.z,c.r+1,drawDistance))continue;
  const fade=Math.min(1,(c.life-c.age)/.8,c.age/.25+.2),ink=c.type==='ink';
  for(let i=0;i<5;i++){
   const a=i*2.4+c.age*.4,sp=i?c.r*.5:0;
   softBlob(c.x+Math.cos(a)*sp,c.y+Math.sin(i*1.7)*sp*.5+c.age*.05,c.z+Math.sin(a)*sp,c.r*(i?.55:.8),waterColor(ink?'#4a3a78':'#7fcf3c',fade*(i?.3:.4)));
  }
  drawPressureRing(c.x,c.y-c.r*.5,c.z,c.r,false,waterColor(ink?'#b59cf0':'#c5ff7a',fade*.5));
 }
 for(const m of foeMines){
  if(!attends(m.x,m.y,m.z,1,drawDistance))continue;
  const pulse=1+.12*Math.sin(time*9+m.age*5);
  mesh(m.x,m.y,m.z,.42*pulse,.42*pulse,.42*pulse,['#d6f6ff','#8fd3ec','#4b8fb0'],0,12,surface.light);
  mesh(m.x,m.y,m.z,.15,.15,.15,['#ff9a73','#d5493d'],0,8,surface.light);
 }
 for(const f of foeFx){
  const k=f.age/f.life;
  if(f.kind==='ring'){drawPressureRing(f.x,f.y,f.z,f.r*(.35+.65*k),false,waterColor(f.color,.6*(1-k)));continue}
  // Sonic cone: expanding arc bands along the aim.
  for(let band=1;band<=3;band++){
   const t=Math.min(1,k*1.6+band*.1)*f.range*band/3;
   const pts=[];
   for(let i=-3;i<=3;i++)pts.push(coneRim(f,t,i/3*.5));
   for(let i=0;i<6;i++)branch(pts[i],pts[i+1],.035,.035,waterColor(f.color,.65*(1-k)),4,surface.light);
  }
 }
}
function coneRim(f,t,yaw){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return [f.x+(f.ax*c+f.az*s)*t,f.y+f.ay*t,f.z+(f.az*c-f.ax*s)*t];
}
// Wind-up tells. Every second move shows what it is, where it lands and how long is left.
function drawAttackTell(e){
 const a=e.atk,progress=Math.max(0,Math.min(1,1-e.wind/windDuration(e)));
 const hot=progress>.74,color=hot?'#ff7852':a.color,size=({monsterfish:2.6,orca:1.6,shark:1.3,diver:.8,octopus:.9,piranha:.45})[e.kind]??1;
 const fx=e.ax||Math.sin(e.angle),fy=e.ay||0,fz=e.az||Math.cos(e.angle),head=[e.x+fx*size*.95,e.y+fy*size*.95+.1,e.z+fz*size*.95];
 const bottom=bottomAt(e.x,e.z);
 if(a.tell==='spines'){
  for(const yaw of spineYaws(e)){
   const [dx,dy,dz]=shotDir(e,yaw);
   for(let i=1;i<=6;i++){
    const t=i*1.7;
    if(blocked(e.x+dx*t,e.z+dz*t,.04,e.y+dy*t))break;
    branch([e.x+dx*(t-.9),e.y+dy*(t-.9),e.z+dz*(t-.9)],[e.x+dx*t,e.y+dy*t,e.z+dz*t],.012+.02*progress,.01,color,4,surface.light);
   }
  }
  // Erecting spines along the back.
  for(let i=0;i<7;i++){
   const u=(i-3)*.33*size,ex=e.x-fx*u,ez=e.z-fz*u;
   branch([ex,e.y+.32*size,ez],[ex,e.y+(.32+.5*progress)*size,ez],.025,.006,color,4,surface.light);
  }
 }else if(a.tell==='mouth'){
  const r=.1+.3*progress;
  mesh(...head,r,r,r,[a.color,'#ffffff'],0,10,surface.light);
  const m=e.mark;
  if(m){
   drawPressureRing(m.x,Math.max(bottomAt(m.x,m.z)+.5,m.y),m.z,1.75,true,waterColor(a.color,.55));
   branch([m.x,Math.max(bottomAt(m.x,m.z)+.5,m.y)+1.6,m.z],[m.x,Math.max(bottomAt(m.x,m.z)+.5,m.y)-.3,m.z],.02,.02,waterColor(color,.7),4,surface.light);
  }
 }else if(a.tell==='bubble'){
  const r=.12+.34*progress;
  mesh(...head,r,r,r,['#e8fbff','#9fe7ff','#4b8fb0'],0,12,surface.light);
  if(hot)mesh(...head,.12,.12,.12,['#ff9a73'],0,8,surface.light);
 }else if(a.tell==='cone'){
  for(const yaw of [-.5,-.25,0,.25,.5]){
   const t=a.range;
   branch([e.x,e.y,e.z],coneRim(e,t,yaw),.015+.02*progress,.01,color,4,surface.light);
  }
  for(let i=-3;i<3;i++)branch(coneRim(e,a.range,i/3*.5),coneRim(e,a.range,(i+1)/3*.5),.03,.03,color,4,surface.light);
  const r=.1+.2*progress;mesh(...head,r,r,r,[a.color],0,8,surface.light);
 }else if(a.tell==='spin'){
  drawPressureRing(e.x,bottom+.2,e.z,2.2+.5*progress,true,waterColor(color,.5));
  for(let i=0;i<4;i++){
   const t=i*TAU/4+time*(3+progress*6),r=1.8;
   branch([e.x+Math.cos(t)*r,e.y,e.z+Math.sin(t)*r],[e.x+Math.cos(t+.5)*r,e.y,e.z+Math.sin(t+.5)*r],.03,.012,color,4,surface.light);
  }
 }else if(a.tell==='tail'){
  drawPressureRing(e.x,e.y-.3,e.z,a.range,true,waterColor(color,.45));
  branch([e.x-fx*size,e.y,e.z-fz*size],[e.x-fx*size*1.8,e.y+.9*progress,e.z-fz*size*1.8],.05,.02,color,5,surface.light);
 }else if(a.tell==='combo'){
  for(let i=1;i<=3;i++){
   const t=i*1.3;
   branch([e.x+fx*(t-.5),e.y+fy*(t-.5)+.1,e.z+fz*(t-.5)],[e.x+fx*t,e.y+fy*t+.1,e.z+fz*t],.03,.012,color,4,surface.light);
  }
 }else if(a.tell==='ambush'){
  const m=e.mark;
  if(m)drawPressureRing(m.x,bottomAt(m.x,m.z)+.2,m.z,1.7,true,waterColor(color,.5));
  disk(e.x,bottom+.04,e.z,1.3+.4*progress,1,waterColor('#7a6b4c',.5),14);
 }else if(a.biome&&typeof drawBiomeTell==='function')drawBiomeTell(e,a,progress,color);
}
// Elite look: orbiting lights, a gilded dorsal crest in the family colour, scar slashes and a halo ring.
function drawEliteMarks(e){
 if(!attends(e.x,e.y,e.z,3,drawDistance))return;
 const size=({monsterfish:2.6,orca:1.6,shark:1.3,diver:.8,octopus:.9,piranha:.45})[e.kind]??1;
 const a=e.swimHeading??e.angle,sn=Math.sin(a),cs=Math.cos(a),color=e.role?.color??'#ffd36a';
 const pulse=preferences.motion?.7:.6+.4*Math.sin(time*3+e.homeX);
 for(let i=0;i<3;i++){
  const t=.16*size-i*.2*size;
  mesh(e.x+sn*t,e.y+.2*size+.1,e.z+cs*t,.13*size+.03,.1*size,.05*size+.03,['#fff0b8',color,'#6b4a1c'],a,6,surface.metal);
 }
 for(const side of [-1,1]){
  const bx=e.x+sn*.2*size+cs*side*.3*size,bz=e.z+cs*.2*size-sn*side*.3*size;
  branch([bx,e.y+.1,bz],[bx-sn*.5*size,e.y+.18,bz-cs*.5*size],.012,.006,'#ffe9b0',4,surface.light);
 }
 if(!preferences.motion)for(let i=0;i<3;i++){
  const t=time*1.7+i*TAU/3,r=.95*size+.3;
  mesh(e.x+Math.cos(t)*r,e.y+.1+Math.sin(t*1.3)*.25*size,e.z+Math.sin(t)*r,.07,.07,.07,['#fff6d0'],0,6,surface.light);
 }
 drawPressureRing(e.x,e.y-.25,e.z,.8*size+.4,false,waterColor(color,.26+.24*pulse));
}
