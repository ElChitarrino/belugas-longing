'use strict';
// v108 whaling ships: hostile steel whalers on the sea surface that hunt the great whales of giants.js.
//
// PLACEMENT. A stateless hash per 480-unit cell (independent `oh()` salts 2400+, worldSeed mixed in):
// the cell may hold one whaler, bound to a whale group whose loop centre lies in the cell, in deep open
// sea away from islands and cities. Nothing is rolled inside the ocean generator, so seeds and saves are
// unchanged. One hunt is always held ready beside the start route (`wvEarlyCell`). A whaler is a small
// trawler-whaler (6.4 units, about 1.8 Sola) or a factory ship (9.6 units).
//
// PATROL. A ship trails its whale along the whale's own closed loop, 5 lengths behind (a pure function of
// time, so nothing is stored while the player is away). Within 420 units it wakes up: it steers after that
// trailing point, takes the lure when Sola shows herself at the surface, and fires harpoons at the whale
// from about 44 units. A hit ropes the whale, wounds it and keeps bleeding it; the whale dives while a ship
// is within 60 units (`whalerPressure`, a tiny hook at the end of gnPose in giants.js). A minute of hunting
// kills it; its carcass is remembered ('whaler/dead/<id>').
//
// PLAYER. Sink the ship (tail whip T, shots, charged shots, a dash from below: hull bar over the ship),
// cut the line (E near the rope), or lure it away (surface in its sight, then dive below 40 units). A
// saved whale becomes a friend ('giant/saved/<kind>/<gx>,<gz>' in oceanHistory; whaleFriends() lists them
// for the whale-travel module). Ships fight back: harpoons at Sola within 25 units or when she surfaces
// (telegraphed, scaleHit damage), depth charges (barrels that sink to Sola's depth: red ring, blast, stun)
// and, at night, a searchlight that spots her. Deeper than 40 units below the surface she is safe.
//
// Everything here uses the `wv` prefix. Public entry points: tickVessels, drawVessels, whalerTarget,
// whalerPrompt, whalerInteract, whalerPressure, whalerThreat, whalerThreats, whalingActive, whaleFriends,
// whaleFriend, resetVessels.
const wvCell=480,wvNear=420,wvDrop=560,wvDrawRange=480,wvHarpoonSpeed=62,wvShotSpeed=34,wvSafeDepth=40,wvUnderReach=25;
const wvEngage=230,wvMusicRange=200,wvSinkSeconds=14,wvWreckSeconds=80,wvRopeReach=3.4;
let wvSeed=null,wvCells=new Map(),wvEarlyId=null,wvEarlyDone=false,wvHist=null;
const wvRun=new Map(),wvPress=new Map(),wvDeadAt=new Map(),wvDeadCache=new Map();
let wvShots=[],wvBarrels=[],wvFx=[];
let wvClock=0,wvNoHook=false,wvListKey='',wvList=[],wvStun=0,wvWhipSeen=-1e9,wvRegistered=false,wvBadgeAt=0,wvBadgeOn=false,wvNextMark=0;
const wvStats={shots:0,hits:0,charges:0,sunk:0,saved:0,lost:0};
const wvTmp={},wvTmp2={},wvTmp3={};
const wvClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wvSmooth=x=>{x=wvClamp(x,0,1);return x*x*(3-2*x)};
const wvAngle=a=>{a%=TAU;return a>Math.PI?a-TAU:a<-Math.PI?a+TAU:a};
const wvT=(en,de)=>typeof mt==='function'?mt(en,de):en;

// ---- Foley: added to the table in audio.js (makeFoley reads it by name) ----
if(typeof foley!=='undefined'){
 Object.assign(foley,{
  // a diesel chug, played every half second near a ship
  engineRumble:{resonance:[[0,.2,56,44,.8],[.02,.12,88,66,.34]],wash:[[0,.17,320,110,.24]]},
  harpoonShot:{wash:[[0,.14,3200,800,.85]],resonance:[[0,.16,170,66,.75],[.01,.08,520,260,.3]],bubbles:[[.1,.04,1400,2100,.2]]},
  harpoonHit:{resonance:[[0,.2,125,46,.95],[.01,.12,420,190,.4]],wash:[[0,.18,2400,420,.7]],voice:[[.05,.3,300,120,.3]]},
  ropeTaut:{voice:[[0,.5,95,150,.3]],wash:[[0,.34,1700,700,.22]]},
  chargeTick:{resonance:[[0,.08,980,960,.45],[.01,.06,1960,1900,.2]]},
  depthCharge:{resonance:[[0,.9,72,28,1],[.01,.5,170,62,.5]],wash:[[0,.7,1900,150,.9]],jet:[[.02,.4,900,200,.5]],bubbles:[[.2,.06,500,1000,.3],[.3,.05,700,1300,.25]]},
  hullCrack:{resonance:[[0,.2,330,120,.65],[.03,.14,640,260,.4]],wash:[[0,.14,2600,600,.5]]},
  shipHorn:{voice:[[0,1.3,98,92,.5],[0,1.3,147,138,.28]],resonance:[[.02,1.1,196,190,.12]]},
  sinkGroan:{voice:[[0,2.6,92,38,.5]],wash:[[0,2.2,420,70,.4]],bubbles:[[.4,.07,420,820,.3],[.9,.06,560,1100,.26],[1.5,.05,780,1500,.2]]}
 });
}

// ---------------------------------------------------------------------------------------------
// Sync, ids and persistence.
function wvResetRuntime(){
 wvRun.clear();wvPress.clear();wvDeadAt.clear();wvDeadCache.clear();wvShots=[];wvBarrels=[];wvFx=[];wvStun=0;wvBadgeOn=false;wvBadgeAt=0;wvNextMark=0;wvClock=0;
 if(typeof clearQuestBadge==='function')clearQuestBadge('whaler');
 if(typeof removeMarker==='function')for(const id of [...wvMarkIds])removeMarker(id);
 wvMarkIds.clear();wvGhosts.clear();
}
const wvMarkIds=new Set();
function wvSync(){
 if(wvSeed===worldSeed)return;
 wvSeed=worldSeed;wvCells=new Map();wvEarlyId=null;wvEarlyDone=false;wvListKey='';wvList=[];
 wvResetRuntime();
}
function resetVessels(){wvResetRuntime();wvListKey='';wvSeed=null}
function wvHistory(){
 if(wvHist!==oceanHistory){wvHist=oceanHistory;wvDeadCache.clear()}
 return oceanHistory;
}
function wvDead(whaleId){
 wvHistory();
 let v=wvDeadCache.get(whaleId);
 if(v===undefined){v=oceanHistory.has('whaler/dead/'+whaleId);wvDeadCache.set(whaleId,v)}
 return v;
}
function wvGone(def){const h=wvHistory();return h.has('whaler/sunk/'+def.id)||h.has('whaler/left/'+def.id)}
function wvSavedKey(def){return 'giant/saved/'+def.c.kind+'/'+def.c.gx+','+def.c.gz}
function wvSaved(def){return wvHistory().has(wvSavedKey(def))}
// Whales rescued from the whalers, as the whale-travel module expects them: {id, kind}.
function whaleFriends(){
 const out=[];
 for(const id of wvHistory()){
  const m=/^giant\/saved\/(blue|fin|humpback|sperm)\/(-?\d+),(-?\d+)$/.exec(id);
  if(m)out.push({id:'saved/'+m[1]+'/'+m[2]+','+m[3],kind:m[1]});
 }
 return out;
}
function whaleFriend(id){
 const s=String(id).replace(/^giant\//,'').replace(/^(saved|friend)\//,'');
 return wvHistory().has('giant/saved/'+s);
}

// ---------------------------------------------------------------------------------------------
// Placement.
function wvWhaleOk(c){return !!c&&!choir&&typeof gnOpenSea==='function'&&gnOpenSea(c.cx,c.cz)>=50}
// The whale group whose hunt is always ready beside the start route: the loop centre closest to the district
// (but not within 50 units of it), searched outwards so a lucky seed finds one quickly.
function wvEarlyCell(){
 wvSync();
 if(wvEarlyDone)return wvEarlyId;
 wvEarlyDone=true;
 const g=gnCell;
 for(const reach of [520,760,1000,1300]){
  let best=null,bs=1e9;
  for(let i=Math.floor(-reach/g);i<=Math.ceil(reach/g);i++)for(let j=Math.floor(-reach/g);j<=Math.ceil((518+reach)/g);j++){
   // a whale cell holds its loop centre inside its own 160-unit square: skip squares that cannot qualify
   if(offshore((i+.5)*g,(j+.5)*g)<50-g)continue;
   const c=gnWhaleCell(i,j);
   if(!wvWhaleOk(c))continue;
   const score=offshore(c.cx,c.cz)+oh(c.gx,c.gz,2404)*20;
   if(score<bs){bs=score;best=c}
  }
  if(best){wvEarlyId=best.id;break}
 }
 return wvEarlyId;
}
function wvCellVessel(gx,gz){
 wvSync();
 const key=(gx+512)*1024+gz+512;
 if(wvCells.has(key))return wvCells.get(key);
 if(wvCells.size>300)wvCells.clear();
 let def=null;
 const x0=gx*wvCell,z0=gz*wvCell,mx=x0+wvCell/2,mz=z0+wvCell/2;
 if(!choir&&typeof gnWhaleCell==='function'){
  const early=Math.hypot(mx,mz-250)<1700?wvEarlyCell():null;
  let pick=null,rank=2,forced=false;
  // a whale loop's centre lies inside its own 160-unit cell, so a 480-unit cell owns exactly 3x3 of them
  const k=wvCell/gnCell;
  for(let a=0;a<k;a++)for(let b=0;b<k;b++){
   const c=gnWhaleCell(gx*k+a,gz*k+b);
   if(!c||c.cx<x0||c.cx>=x0+wvCell||c.cz<z0||c.cz>=z0+wvCell||!wvWhaleOk(c))continue;
   const isEarly=c.id===early,r=isEarly?-1:oh(c.gx,c.gz,2403);
   if(r<rank){rank=r;pick=c;forced=isEarly}
  }
  if(pick&&(forced||oh(gx,gz,2400)<.45)){
   const big=!forced&&oh(gx,gz,2402)<.3,L=big?9.6:6.4;
   def={id:'whaler/'+gx+','+gz,gx,gz,c:pick,whaleId:pick.id,early:forced,big,L,B:big?2.9:2.0,H:big?1.05:.82,draft:big?1.25:.9,
    hullMax:big?42:26,harpoons:big?8:6,trail:L*5.2,reach:big?54:44,salt:oh(gx,gz,2401)*TAU,ropeLen:70};
  }
 }
 wvCells.set(key,def);return def;
}
function wvNearby(x,z,reach){
 const out=[],r=Math.ceil(reach/wvCell),gx0=Math.floor(x/wvCell),gz0=Math.floor(z/wvCell);
 for(let i=gx0-r;i<=gx0+r;i++)for(let j=gz0-r;j<=gz0+r;j++){
  const d=wvCellVessel(i,j);
  if(d&&Math.hypot(d.c.cx-x,d.c.cz-z)<=reach+80)out.push(d);
 }
 return out;
}
// The ship's stateless pose: the whale's own loop, played `trail` units behind it. Positions, yaw and speed
// are pure functions of time.
function wvTrail(def,t,o){
 const c=def.c;
 wvNoHook=true;gnPose(c,0,t-def.trail/c.speed,o);wvNoHook=false;
 const w=Math.sin(t*.21+def.salt)*2.2;
 o.x+=Math.cos(o.yaw)*w;o.z-=Math.sin(o.yaw)*w;
 return o;
}

// ---------------------------------------------------------------------------------------------
// Runtime state of a ship that is awake (the player is within wvNear).
function wvMake(def){
 const o=wvTrail(def,time,{}),dead=wvDead(def.whaleId);
 const s={def,id:def.id,x:o.x,z:o.z,yaw:o.yaw,spd:def.c.speed,vx:0,vz:0,phase:'live',mode:dead?'idle':'trail',hull:def.hullMax,whaleHp:1,tether:null,
  harpoons:def.harpoons,reload:wvClock+3+oh(def.gx,def.gz,2405)*3,aim:null,pend:null,fireNext:wvClock+2,chargeNext:wvClock+4,
  aware:false,awareUntil:0,sinkT:0,flash:0,shownUntil:0,ramAt:-9,rumble:0,hornAt:-9,shotNo:0,cuts:0,bow:0,heading:o.yaw,
  roll:0,pitch:0,dip:0,sinkSide:oh(def.gx,def.gz,2406)<.5?-1:1,search:0,wreckT:0,cry:0,tick:0,leave:0,lureSeen:false,smokeK:oh(def.gx,def.gz,2407)*9};
 s.y=seaLevel;
 return s;
}
function wvState(def){return wvRun.get(def.id)}
function wvWhalePose(def,t,o=wvTmp){return gnPose(def.c,0,t,o)}
function wvBasis(s){
 const b=s.b||(s.b={s:[0,0,0],u:[0,0,0],f:[0,0,0],o:[0,0,0]});
 const sy=Math.sin(s.yaw),cy=Math.cos(s.yaw),sp=Math.sin(s.pitch),cp=Math.cos(s.pitch),sr=Math.sin(s.roll),cr=Math.cos(s.roll);
 const s0=[cy,0,-sy],u0=[-sy*sp,cp,-cy*sp];
 b.f[0]=sy*cp;b.f[1]=sp;b.f[2]=cy*cp;
 for(let k=0;k<3;k++){b.s[k]=s0[k]*cr+u0[k]*sr;b.u[k]=u0[k]*cr-s0[k]*sr}
 b.o[0]=s.x;b.o[1]=wvLevel(s);b.o[2]=s.z;
 return b;
}
// Height of the waterline under the ship: the swell, less the sinking dip.
function wvLevel(s){return seaLevel+swell(s.x,s.z)*.92-s.dip}
function wvPt(b,side,up,fwd){
 return [b.o[0]+b.s[0]*side+b.u[0]*up+b.f[0]*fwd,b.o[1]+b.s[1]*side+b.u[1]*up+b.f[1]*fwd,b.o[2]+b.s[2]*side+b.u[2]*up+b.f[2]*fwd];
}
// Where the harpoon gun's muzzle is, and the deck point of a depth-charge rack.
function wvMuzzle(s){const d=s.def;return wvPt(wvBasis(s),0,d.H*1.4+.55,d.L*.4)}
function wvStern(s){const d=s.def;return wvPt(wvBasis(s),0,d.H*.8,-d.L*.5)}

// ---------------------------------------------------------------------------------------------
// Whale pressure (called from the end of gnPose). A hunted whale dives shallow-fast while a ship is close;
// a dead one floats belly up where it died, then sinks to the seabed.
function whalerPressure(c,mi,t,o){
 if(wvNoHook||!c)return o;
 if(wvDead(c.id)){
  const at=wvDeadAt.get(c.id);
  wvNoHook=true;gnPose(c,mi,at===undefined?0:at,o);wvNoHook=false;
  const k=at===undefined?1:wvClamp((time-at)/110,0,1),y0=o.y;
  let bed=-1e9;
  if(typeof bottomAt==='function')bed=bottomAt(o.x,o.z)+o.L*.14;
  const floatY=Math.min(y0,seaLevel-o.L*.06);
  o.y=floatY+(Math.max(bed,Math.min(floatY,bed))-floatY)*wvSmooth(k);
  if(at===undefined&&o.y>seaLevel-o.L*.06)o.y=Math.max(bed,y0);
  o.roll=Math.PI*wvSmooth((at===undefined?1:(time-at)/14));o.pitch=0;o.amp=0;o.flap=0;o.phi=.1;
  return o;
 }
 const lv=wvPress.get(c.id);
 if(!lv)return o;
 const target=c.ySurf-13;
 if(o.y>target)o.y+=(target-o.y)*lv;
 o.pitch=wvClamp(o.pitch-.55*lv,-1.15,1.15);
 return o;
}

// ---------------------------------------------------------------------------------------------
// Tick.
function wvWaterOk(x,z){
 if(typeof gnOpenSea==='function'&&gnOpenSea(x,z)<8)return false;
 return typeof sfClear!=='function'||sfClear(x,z,3);
}
function wvNight(){return typeof lxNight==='function'?lxNight():0}
function wvPace(){return Math.max(.6,difficulty().pace)}
// The damage of a harpoon or a depth charge after the difficulty setting (at least one heart).
function wvHarpoonDamage(def){return scaleHit(def&&def.big?3:2)}
function wvChargeDamage(def){return scaleHit(def&&def.big?4:3)}
function wvHitChance(){return preferences.difficulty==='easy'?.55:preferences.difficulty==='hard'?.78:.66}
function tickVessels(dt){
 if(choir||typeof p==='undefined'||!(dt>0)||(typeof tutorialActive!=='undefined'&&tutorialActive))return;
 wvSync();wvHistory();
 wvClock+=dt;wvRegister();
 for(const def of wvNearby(p.x,p.z,wvNear)){
  if(wvRun.has(def.id)||wvGone(def))continue;
  wvRun.set(def.id,wvMake(def));
 }
 for(const [id,s] of wvRun){
  const d=Math.hypot(s.x-p.x,s.z-p.z);
  if(s.phase==='done'||(s.phase==='live'&&d>wvDrop)||(s.phase==='wreck'&&s.wreckT>wvWreckSeconds)){wvRun.delete(id);wvPress.delete(s.def.c.id);continue}
  wvStep(s,dt);
 }
 wvPlayerHits();
 wvTickShots(dt);wvTickBarrels(dt);
 for(const f of wvFx)f.age+=dt;
 wvFx=wvFx.filter(f=>f.age<f.life);
 if(wvStun>0){
  wvStun=Math.max(0,wvStun-dt);
  if(typeof attackCooldown==='number')attackCooldown=Math.max(attackCooldown,.2);
  if(typeof staminaDelay==='number')staminaDelay=Math.max(staminaDelay,.4);
 }
 wvEasePressure(dt);
 wvAnnounce(dt);
}
function wvEasePressure(dt){
 for(const [id,lv] of wvPress){
  let want=0;
  for(const s of wvRun.values())if(s.def.c.id===id&&s.phase==='live'&&s.mode==='trail'&&!wvDead(id)){
   const w=wvWhalePose(s.def,time,wvTmp3),d=Math.hypot(w.x-s.x,w.z-s.z);
   want=Math.max(want,s.tether?.9:wvClamp((62-d)/26,0,1));
  }
  const next=lv+(want-lv)*Math.min(1,dt*(want>lv?1.1:.45));
  if(next<.01&&!want)wvPress.delete(id);else wvPress.set(id,next);
 }
 for(const s of wvRun.values()){
  if(s.phase!=='live'||s.mode!=='trail'||wvDead(s.def.c.id)||wvPress.has(s.def.c.id))continue;
  const w=wvWhalePose(s.def,time,wvTmp3);
  if(Math.hypot(w.x-s.x,w.z-s.z)<62)wvPress.set(s.def.c.id,.02);
 }
}
// SHIELD contract: the shield module may call registerThreat(fn) to learn about incoming projectiles.
function wvRegister(){
 if(wvRegistered||typeof registerThreat!=='function')return;
 wvRegistered=true;registerThreat(whalerThreats);
}
// What the shield module's threat strip reads: entries {x,y,z,tier,eta,label,kind,src}. An aiming gun, a harpoon
// in flight and a falling depth charge are attacks (with a time to impact); an alert ship nearby is a warning.
// `block()` removes a projectile (a parry).
function whalerThreats(){
 const out=[];
 for(const s of wvRun.values()){
  if(s.phase!=='live')continue;
  const d=Math.hypot(s.x-p.x,s.z-p.z);
  if(s.pend2)out.push({x:s.x,y:seaLevel+2,z:s.z,tier:'attack',eta:Math.max(0,s.pend2.t-wvClock)+.35,label:wvT('Harpoon','Harpune'),kind:'harpoon',src:s});
  else if(s.aware&&d<70)out.push({x:s.x,y:seaLevel+2,z:s.z,tier:'alert',label:wvT('Whaler','Walfänger'),kind:'ship',src:s});
 }
 for(const sh of wvShots)if(sh.k==='player'&&!sh.dead){
  const d=Math.hypot(sh.x-p.x,sh.y-p.y,sh.z-p.z);
  out.push({kind:'harpoon',src:sh,x:sh.x,y:sh.y,z:sh.z,dx:sh.dx,dy:sh.dy,dz:sh.dz,r:1.05,speed:wvShotSpeed,damage:sh.damage,tier:'attack',eta:d/wvShotSpeed,label:wvT('Harpoon','Harpune'),
   block:()=>{sh.dead=true;wvSplash(sh.x,sh.y,sh.z)}});
 }
 for(const b of wvBarrels){
  out.push({kind:'charge',src:b,x:b.x,y:b.ty,z:b.z,r:b.R,speed:7,damage:b.damage,tier:'attack',eta:Math.max(0,(b.y-b.ty)/7),label:wvT('Depth charge','Wasserbombe'),block:()=>{b.defused=true}});
 }
 return out;
}
function whalerThreat(){
 let best=Infinity;
 for(const s of wvRun.values()){
  if(s.phase!=='live')continue;
  const hunting=s.mode==='trail'||s.mode==='player'||s.aware;
  if(!hunting)continue;
  // True distance: a diver far below the keel is out of reach, so the battle music stays out.
  let d=Math.hypot(s.x-p.x,Math.max(0,seaLevel-p.y),s.z-p.z);
  if(s.aware&&d<=wvMusicRange)d=Math.min(d,100);
  if(d<best)best=d;
 }
 return best;
}
function whalingActive(){return whalerThreat()<=wvMusicRange}

function wvStep(s,dt){
 const def=s.def,c=def.c;
 s.flash=Math.max(0,s.flash-dt);s.search+=dt;s.heading=s.yaw;if(s.aimDir&&wvClock>s.aimT)s.aimDir=null;
 if(s.phase==='sinking'||s.phase==='wreck'){wvSinkStep(s,dt);return}
 const whaleDead=wvDead(def.whaleId),night=wvNight()>.3;
 // ---- what the crew sees ----
 const dx=p.x-s.x,dz=p.z-s.z,hd=Math.hypot(dx,dz),depth=seaLevel-p.y,surfaced=depth<5;
 let seen=false;
 if(surfaced&&hd<(night?36:75))seen=true;
 if(hd<wvUnderReach&&depth<wvSafeDepth)seen=true; // hydrophones hear her under the keel
 if(night&&surfaced&&hd<64){
  const ang=wvSearchAngle(s),want=Math.atan2(dx,dz);
  if(Math.abs(wvAngle(want-ang))<.2)seen=true; // the searchlight found her
 }
 if(seen){
  s.awareUntil=wvClock+9;
  if(!s.aware){s.aware=true;if(wvClock-s.hornAt>20){s.hornAt=wvClock;wvFoley('shipHorn',s.x,seaLevel+3,s.z,.7,160)}}
 }else if(s.aware&&wvClock>s.awareUntil)s.aware=false;
 // ---- what it does ----
 if(s.mode!=='leave'){
  if(whaleDead||s.whaleHp<=0)s.mode='idle';
  else if(s.aware&&!s.tether)s.mode='player';
  else s.mode='trail';
 }
 let tx=s.x,tz=s.z,speed=0;
 const T=wvTrail(def,time,wvTmp2);
 if(s.mode==='trail'){
  tx=T.x;tz=T.z;
  const d=Math.hypot(tx-s.x,tz-s.z);
  speed=d<2?c.speed:wvClamp(d*.9,c.speed*.6,Math.max(4.4,c.speed*2.4));
 }else if(s.mode==='player'){
  const d=Math.max(1,hd);
  tx=p.x-dx/d*13;tz=p.z-dz/d*13;
  speed=hd<14?0:wvClamp((hd-13)*.7,0,Math.max(4.4,c.speed*2.4));
  if(wvClock>s.awareUntil+3)s.mode='trail';
 }else if(s.mode==='leave'){
  const w=wvWhalePose(def,time,wvTmp3),d=Math.hypot(s.x-w.x,s.z-w.z)||1;
  tx=s.x+(s.x-w.x)/d*40;tz=s.z+(s.z-w.z)/d*40;speed=Math.max(4.4,c.speed*2.6);s.leave+=dt;
  if(s.leave>26||d>150)wvFinishLeave(s);
 }
 if(speed>0){
  const want=hdist(tx-s.x,tz-s.z)>5||s.mode==='player'?Math.atan2(tx-s.x,tz-s.z):T.yaw,turn=(def.big?.55:.8)*dt;
  s.yaw+=wvClamp(wvAngle(want-s.yaw),-turn,turn);
  const nx=s.x+Math.sin(s.yaw)*speed*dt,nz=s.z+Math.cos(s.yaw)*speed*dt;
  if(wvWaterOk(nx,nz)){s.x=nx;s.z=nz;s.spd=speed}
  else{s.spd=0;if(s.mode==='player')s.awareUntil=0}
 }else s.spd=0;
 const f=def.L*.5;
 const lead=swell(s.x+Math.sin(s.yaw)*f,s.z+Math.cos(s.yaw)*f),tail=swell(s.x-Math.sin(s.yaw)*f,s.z-Math.cos(s.yaw)*f);
 s.pitch=wvClamp((lead-tail)*.9/def.L,-.25,.25);s.roll=Math.sin(wvClock*.7+def.salt)*.045;
 // ---- harpoons at the whale ----
 // the hunt only starts once the player is close enough to see it, so she is never too late
 if(s.mode==='trail'&&!s.tether&&s.harpoons>0&&wvClock>=s.reload&&hd<wvEngage){
  const w=wvWhalePose(def,time,wvTmp3),d=Math.hypot(w.x-s.x,w.y-seaLevel,w.z-s.z);
  if(d<=def.reach&&w.y>seaLevel-28)wvFireAtWhale(s);
 }
 if(s.mode==='trail'&&!s.tether&&s.harpoons<=0&&!s.pend&&!wvDead(def.whaleId)){s.mode='leave';s.leave=0;wvNote('The whalers are out of harpoons and turn for home','Den Walfängern gehen die Harpunen aus · sie drehen ab',6)}
 // ---- the rope ----
 if(s.tether)wvTetherStep(s,dt);
 // ---- fighting back ----
 if(s.aware){
  const reachSurf=surfaced&&hd<=45,reachUnder=hd<=wvUnderReach&&depth<wvSafeDepth;
  if(!s.pend2&&wvClock>=s.fireNext&&(reachSurf||reachUnder)){
   s.pend2={t:wvClock+1.2,x:p.x,y:p.y,z:p.z};
   wvFoley('chargeTick',s.x,seaLevel+2,s.z,.4,80);
  }
  if(s.pend2){
   if(wvClock<s.pend2.t-.35){s.pend2.x=p.x;s.pend2.y=p.y;s.pend2.z=p.z}
   if(wvClock>=s.pend2.t){wvFireAtPlayer(s);s.pend2=null;s.fireNext=wvClock+5.5/wvPace()}
  }
  if(wvClock>=s.chargeNext&&p.y<seaLevel-3&&depth<wvSafeDepth&&hd<16)wvDropCharge(s);
 }else if(s.pend2&&wvClock>s.pend2.t+1)s.pend2=null;
 // ---- sound and light ----
 s.rumble-=dt;
 if(s.rumble<=0&&s.mode!=='idle'){s.rumble=.5;wvFoley('engineRumble',s.x,seaLevel+.5,s.z,.38,110,(def.big?.82:1)*(.92+Math.min(.3,(s.spd||0)*.025)))}
 if(night)wvLights(s);
 s.y=wvLevel(s);
}
const hdist=(a,b)=>Math.hypot(a,b);
function wvSearchAngle(s){return s.heading+Math.sin(s.search*.55+s.def.salt)*1.5}
function wvLights(s){
 if(typeof lxAdd!=='function')return;
 const b=wvBasis(s),d=s.def,deck=wvPt(b,0,d.H+2.3,-d.L*.1);
 lxAdd('wv/'+d.id+'/deck',deck[0],deck[1],deck[2],12,1,.82,.5,1.0);
 if(s.phase==='live'){
  const a=wvSearchAngle(s);s.heading=s.yaw;
  lxAdd('wv/'+d.id+'/search',s.x+Math.sin(a)*34,seaLevel+.3,s.z+Math.cos(a)*34,15,1,.96,.78,1.3,0,90);
 }
}
function wvFoley(name,x,y,z,level,range,rate=1){if(typeof playFoley==='function')playFoley(name,{x,y,z},level,range,false,rate)}
function wvNote(en,de,secs=5){if(typeof announce==='function')announce(wvT(en,de),secs)}
function wvSplash(x,y,z){if(typeof sprayBurst==='function')sprayBurst(x,Math.min(y,seaLevel),z,0,1,0,1.1,'impact',false)}

// ---- shots at the whale ----
function wvFireAtWhale(s){
 const def=s.def,m=wvMuzzle(s),w0=wvWhalePose(def,time,wvTmp3),d=Math.hypot(w0.x-m[0],w0.y-m[1],w0.z-m[2]);
 const T=d/wvHarpoonSpeed,w=wvWhalePose(def,time+T,wvTmp3);
 s.shotNo++;wvStats.shots++;
 const roll=oh(def.gx*31+s.shotNo,def.gz,2420),hit=roll<wvHitChance();
 let tx=w.x,ty=w.y+w.L*.05,tz=w.z;
 if(!hit){const off=w.L*.5+3,a=w.yaw+Math.PI/2;tx+=Math.sin(a)*off;tz+=Math.cos(a)*off}
 s.harpoons--;s.reload=wvClock+10/wvPace();
 s.aimDir=[(tx-m[0])/d,(ty-m[1])/d,(tz-m[2])/d];s.aimT=wvClock+1.2;
 wvShots.push({k:'whale',id:def.id+'/'+s.shotNo,s,x:m[0],y:m[1],z:m[2],sx:m[0],sy:m[1],sz:m[2],tx,ty,tz,T,age:0,dx:(tx-m[0])/d,dy:(ty-m[1])/d,dz:(tz-m[2])/d,hit});
 wvFoley('harpoonShot',m[0],m[1],m[2],.7,140);
}
function wvFireAtPlayer(s){
 const def=s.def,m=wvMuzzle(s),tx=s.pend2.x,ty=s.pend2.y+.1,tz=s.pend2.z,d=Math.max(2,Math.hypot(tx-m[0],ty-m[1],tz-m[2]));
 s.shotNo++;
 wvShots.push({k:'player',id:def.id+'/'+s.shotNo,s,x:m[0],y:m[1],z:m[2],sx:m[0],sy:m[1],sz:m[2],tx:m[0]+(tx-m[0])/d*(d+14),ty:m[1]+(ty-m[1])/d*(d+14),tz:m[2]+(tz-m[2])/d*(d+14),
  T:(d+14)/wvShotSpeed,age:0,dx:(tx-m[0])/d,dy:(ty-m[1])/d,dz:(tz-m[2])/d,damage:wvHarpoonDamage(def)});
 wvFoley('harpoonShot',m[0],m[1],m[2],.8,160);
}
function wvTickShots(dt){
 for(const sh of wvShots){
  sh.age+=dt;
  const k=wvClamp(sh.age/sh.T,0,1),arc=sh.k==='whale'?Math.min(2.4,Math.hypot(sh.tx-sh.sx,sh.tz-sh.sz)*.05):0;
  sh.x=sh.sx+(sh.tx-sh.sx)*k;sh.z=sh.sz+(sh.tz-sh.sz)*k;
  sh.y=sh.sy+(sh.ty-sh.sy)*k+4*arc*k*(1-k);
  if(sh.crossed===undefined)sh.crossed=sh.sy>=seaLevel&&sh.y<seaLevel;
  if(!sh.crossed&&sh.y<seaLevel){sh.crossed=true;wvSplash(sh.x,seaLevel,sh.z)}
  if(sh.dead){continue}
  if(sh.k==='player'){
   if(Math.hypot(p.x-sh.x,p.y-sh.y,p.z-sh.z)<1.05){
    sh.dead=true;wvHurtPlayer(sh.damage,sh.x,sh.y,sh.z,.8);
   }
   if(blocked(sh.x,sh.z,0,sh.y))sh.dead=true;
  }
  if(k>=1&&!sh.dead){sh.dead=true;if(sh.k==='whale')wvHarpoonLands(sh);else wvSplash(sh.x,sh.y,sh.z)}
 }
 wvShots=wvShots.filter(sh=>!sh.dead);
}
function wvHurtPlayer(base,x,y,z,force){
 const hp=health,ok=typeof combatImpact==='function'?combatImpact(base):false;
 if(ok&&health<hp&&health>0&&typeof move==='function'){
  const dx=p.x-x,dy=p.y-y,dz=p.z-z,k=force/Math.max(.25,Math.hypot(dx,dy,dz));
  for(let i=0;i<6;i++)move(p,dx*k/6,dz*k/6,.52,dy*k/6);
 }
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#ffb257',8);
 if(typeof bleedSelf==='function')bleedSelf(base);
 return ok;
}
function wvHarpoonLands(sh){
 const s=sh.s,def=s.def;
 if(s.phase!=='live')return;
 const w=wvWhalePose(def,time,wvTmp3),d=Math.hypot(w.x-sh.tx,w.y-sh.ty,w.z-sh.tz);
 if(d>w.L*.36){wvSplash(sh.tx,sh.ty,sh.tz);return}
 wvStats.hits++;
 // attach point in the whale's frame: a little forward of the middle, on the back
 const fx=Math.sin(w.yaw),fz=Math.cos(w.yaw);
 s.tether={f:w.L*.12,up:w.L*.05,born:wvClock,cried:0,tug:0};
 s.whaleHp-=.16;
 const a=wvAttach(s);
 if(typeof bleed==='function')bleed(a[0],a[1],a[2],26,fx,0,fz,{big:true,life:2.2});
 wvFoley('harpoonHit',a[0],a[1],a[2],.8,160);
 wvFoley('whaleCall',a[0],a[1],a[2],2.4,300,1.35);
 wvNote('Harpoon hit · the whale is roped','Harpune getroffen · der Wal hängt an der Leine',4);
 if(s.whaleHp<=0)wvKillWhale(s);
}
// The rope's far end: a point on the whale's back, following its current pose.
function wvAttach(s){
 const w=wvWhalePose(s.def,time,wvTmp3),t=s.tether||{f:w.L*.12,up:w.L*.05},fx=Math.sin(w.yaw),fz=Math.cos(w.yaw);
 return [w.x+fx*t.f,w.y+t.up,w.z+fz*t.f];
}
function wvTetherStep(s,dt){
 const t=s.tether,a=wvAttach(s);
 s.whaleHp-=dt*.011*(preferences.difficulty==='hard'?1.25:preferences.difficulty==='easy'?.75:1);
 t.tug-=dt;t.cried-=dt;
 if(t.tug<=0){t.tug=.7;if(typeof bleed==='function')bleed(a[0],a[1],a[2],2,0,0,0,{r:.2,life:2.4})}
 if(t.cried<=0){t.cried=5;wvFoley('whaleCall',a[0],a[1],a[2],2.2,300,1.3);wvFoley('ropeTaut',a[0],a[1],a[2],.5,120)}
 if(s.whaleHp<=0)wvKillWhale(s);
}
function wvKillWhale(s){
 const def=s.def;
 if(wvDead(def.whaleId))return;
 wvHistory().add('whaler/dead/'+def.whaleId);wvDeadCache.set(def.whaleId,true);wvDeadAt.set(def.whaleId,time);
 wvPress.delete(def.c.id);s.tether=null;s.mode='idle';s.whaleHp=0;wvStats.lost++;
 const a=wvAttach(s);
 if(typeof bleed==='function')bleed(a[0],a[1],a[2],50,0,0,0,{big:true,life:3});
 wvFoley('whaleCall',a[0],a[1],a[2],2.6,320,.7);
 wvNote('The whale is dead · the whalers won this hunt','Der Wal ist tot · die Walfänger haben diese Jagd gewonnen',7);
 if(typeof saveCampaign==='function')saveCampaign();
}
function wvSave(def,why){
 const key=wvSavedKey(def);
 if(wvHistory().has(key)||wvDead(def.whaleId))return false;
 oceanHistory.add(key);wvStats.saved++;
 const bonus=def.big?60:40;
 if(typeof gainXP==='function')gainXP(bonus);
 wvNote('Whale saved · the '+wvKindName(def.c.kind,0)+' will remember you · +'+bonus+' XP','Wal gerettet · der '+wvKindName(def.c.kind,1)+' wird sich erinnern · +'+bonus+' EP',9);
 wvFoley('whaleCall',def.c.cx,seaLevel-8,def.c.cz,2.2,320,.85);
 if(typeof saveCampaign==='function')saveCampaign();
 return true;
}
function wvKindName(kind,de){
 const sp=typeof gnSpecies!=='undefined'?gnSpecies[kind]:null;
 return sp?sp.name[de]:kind;
}
function wvFinishLeave(s){
 s.phase='done';
 wvHistory().add('whaler/left/'+s.def.id);
 wvSave(s.def,'left');
}

// ---- depth charges ----
function wvDropCharge(s){
 const def=s.def,st=wvStern(s),ty=wvClamp(p.y-1.2,seaLevel-wvSafeDepth+2,seaLevel-5);
 s.chargeNext=wvClock+7.5/wvPace();wvStats.charges++;
 wvBarrels.push({id:def.id+'/c'+(++s.shotNo),s,x:st[0],y:st[1],z:st[2],vx:Math.sin(s.yaw)*s.spd*.6,vz:Math.cos(s.yaw)*s.spd*.6,ty,R:def.big?9:7.5,age:0,born:wvClock,damage:wvChargeDamage(def),blink:0});
 wvFoley('chargeTick',st[0],st[1],st[2],.5,90);if(typeof enemySfxEv==='function')enemySfxEv('depthChargeDrop',{x:st[0],y:st[1],z:st[2]},{vol:.6,range:90});
}
function wvTickBarrels(dt){
 for(const b of wvBarrels){
  b.age+=dt;b.blink+=dt;
  const drag=Math.exp(-dt*1.6);b.vx*=drag;b.vz*=drag;
  b.x+=b.vx*dt;b.z+=b.vz*dt;
  if(b.y>seaLevel-.3)b.y-=dt*3;else b.y-=dt*7;
  if(b.defused){b.done=true;continue}
  if(b.y<=b.ty){wvDetonate(b);b.done=true}
 }
 wvBarrels=wvBarrels.filter(b=>!b.done);
}
function wvDetonate(b){
 const R=b.R,d=Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z);
 wvFx.push({kind:'ring',x:b.x,y:b.y,z:b.z,r:R,age:0,life:.7},{kind:'ring',x:b.x,y:b.y,z:b.z,r:R*.62,age:0,life:.5},{kind:'flash',x:b.x,y:b.y,z:b.z,r:R*.35,age:0,life:.35});
 if(typeof sparks==='function')sparks(b.x,b.y,b.z,'#ffe2a0',18);
 if(typeof bubble==='function')for(let i=0;i<10;i++)bubble(b.x+(Math.random()-.5)*R,b.y+(Math.random()-.3)*R*.6,b.z+(Math.random()-.5)*R,.3+Math.random()*.5,.6,i);
 wvFoley('depthCharge',b.x,b.y,b.z,1.3,260);
 if(typeof sprayBurst==='function'&&b.y>seaLevel-16)sprayBurst(b.x,seaLevel,b.z,0,1,0,2,'breach',false);
 if(d<R){
  const ok=wvHurtPlayer(b.damage,b.x,b.y,b.z,3.2);
  if(ok||typeof dodge==='number'&&dodge>.2)wvStun=Math.max(wvStun,ok?1.4:.4);
  if(typeof feelImpact==='function')feelImpact(1);
 }
 if(typeof enemies!=='undefined'&&typeof hit==='function')for(const e of enemies){
  if(!e.hp||Math.hypot(e.x-b.x,e.y-b.y,e.z-b.z)>R)continue;
  const ex=e.x-b.x,ez=e.z-b.z,l=Math.hypot(ex,ez)||1;hit(e,2,ex/l*1.5,ez/l*1.5,.2);
 }
}

// ---- hull damage from the player ----
function wvHullBox(s,x,y,z,pad){
 const d=s.def,fx=Math.sin(s.yaw),fz=Math.cos(s.yaw),rx=fz,rz=-fx,dx=x-s.x,dz=z-s.z,f=dx*fx+dz*fz,r=dx*rx+dz*rz,lv=wvLevel(s);
 return Math.abs(f)<d.L/2+pad&&Math.abs(r)<d.B/2+pad&&y>lv-d.draft-pad*.6&&y<lv+d.H+2.2;
}
function wvPlayerHits(){
 let any=false;
 for(const s of wvRun.values())if(s.phase==='live'&&Math.hypot(s.x-p.x,s.z-p.z)<40){any=true;break}
 if(!any)return;
 const whipped=typeof whipAt==='number'&&whipAt!==wvWhipSeen&&time-whipAt<.3&&time-whipAt>=0;
 if(whipped)wvWhipSeen=whipAt;
 for(const s of wvRun.values()){
  if(s.phase!=='live')continue;
  const d=s.def;
  // the tail whip lashes the rudder and hull: reach 3.6 from Sola
  if(whipped){
   const fx=Math.sin(s.yaw),fz=Math.cos(s.yaw),dx=p.x-s.x,dz=p.z-s.z,f=wvClamp(dx*fx+dz*fz,-d.L/2,d.L/2),px=s.x+fx*f,pz=s.z+fz*f;
   if(Math.hypot(p.x-px,p.z-pz)<3.6+d.B*.3&&p.y>wvLevel(s)-5.5&&p.y<wvLevel(s)+2)wvHullHit(s,2,'tail',p.x,p.y,p.z);
  }
  // charged or plain shots from the water
  if(typeof shots!=='undefined')for(const sh of shots){
   if(!(sh.t>0))continue;
   if(wvHullBox(s,sh.x,sh.y,sh.z,.9)){sh.t=0;wvHullHit(s,sh.heavy?3:1,'shot',sh.x,sh.y,sh.z)}
  }
  // a dash from below rams the hull
  if(((typeof dodge==='number'&&dodge>0)||(typeof boost==='number'&&boost>0))&&wvClock-s.ramAt>.9&&wvHullBox(s,p.x,p.y,p.z,1.1)&&p.y<wvLevel(s)-.2){
   s.ramAt=wvClock;wvHullHit(s,2,'ram',p.x,p.y,p.z);
  }
 }
}
function wvHullHit(s,dmg,kind,x,y,z){
 if(s.phase!=='live'||!(dmg>0))return false;
 s.hull=Math.max(0,s.hull-dmg);s.flash=.3;s.shownUntil=wvClock+7;wvStats.hits++;
 s.awareUntil=wvClock+9;s.aware=true;
 if(typeof sparks==='function')sparks(x,Math.max(y,seaLevel-1),z,'#ffd9a0',10);
 wvFoley('hullCrack',x,y,z,.7,100);
 if(typeof sprayBurst==='function')sprayBurst(x,seaLevel,z,0,1,0,1.2,'impact',false);
 if(s.hull<=0)wvSink(s);
 return true;
}

// ---- sinking ----
function wvSink(s){
 const def=s.def;
 if(s.phase!=='live')return;
 s.phase='sinking';s.sinkT=0;s.tether=null;s.pend=null;s.pend2=null;s.aware=false;s.mode='idle';
 wvStats.sunk++;
 wvHistory().add('whaler/sunk/'+def.id);
 wvPress.delete(def.c.id);
 const xp=def.big?90:60,pearlsGain=def.big?7:4;
 if(typeof gainXP==='function')gainXP(xp);
 pearls+=pearlsGain;
 let loot='';
 if(typeof addOre==='function'){loot+=addOre(0,def.big?5:3);if(def.big)loot+=addOre(1)}
 wvNote('Whaling ship sunk · +'+xp+' XP · +'+pearlsGain+' pearls'+loot,'Walfangschiff versenkt · +'+xp+' EP · +'+pearlsGain+' Perlen'+loot,9);
 wvFoley('sinkGroan',s.x,seaLevel,s.z,1.2,260);
 if(typeof musicStinger==='function')musicStinger('discovery');
 // crew, debris and oil: a cosmetic wreck record
 s.crew=[];s.debris=[];
 const n=def.big?6:4;
 for(let i=0;i<n;i++){const a=oh(def.gx+i,def.gz,2440)*TAU,r=2+oh(def.gx,def.gz+i,2441)*(def.L*.9);s.crew.push({a,r,ph:i*1.7});}
 for(let i=0;i<(def.big?10:7);i++){const a=oh(def.gx+i,def.gz,2442)*TAU,r=1+oh(def.gx,def.gz+i,2443)*def.L;s.debris.push({a,r,k:oh(def.gx+i,def.gz+i,2444),ph:i*2.3,len:.5+oh(i,def.gx,2445)*1.1});}
 wvSave(def,'sunk');
 if(!wvDead(def.whaleId)&&typeof saveCampaign==='function')saveCampaign();
 if(typeof clearQuestBadge==='function')clearQuestBadge('whaler');wvBadgeOn=false;
}
function wvSinkStep(s,dt){
 const d=s.def,dur=d.big?wvSinkSeconds*1.4:wvSinkSeconds;
 s.sinkT+=dt;s.spd=Math.max(0,s.spd-dt*2);
 if(s.phase==='sinking'){
  const k=wvClamp(s.sinkT/dur,0,1);
  s.dip=Math.pow(k,1.7)*(d.L*.7+d.draft+3);
  s.roll=s.sinkSide*k*.85;s.pitch=.5*wvSmooth(k)*(d.big?.8:1);
  s.x+=Math.sin(s.yaw)*s.spd*dt;s.z+=Math.cos(s.yaw)*s.spd*dt;
  if(typeof bubble==='function'&&!preferences.motion)for(let i=0;i<3;i++){
   const a=Math.random()*TAU,r=Math.random()*d.L*.5;
   bubble(s.x+Math.cos(a)*r,seaLevel-.3-Math.random()*2.5,s.z+Math.sin(a)*r,.2+Math.random()*.4,.55,i+s.sinkT);
  }
  if(Math.random()<dt*2.4&&typeof sparks==='function')sparks(s.x,seaLevel+1,s.z,'#ffb85f',5);
  if(k>=1){s.phase='wreck';s.wreckT=0}
 }else s.wreckT+=dt;
 s.y=seaLevel+swell(s.x,s.z)*.92-s.dip;
}

// ---- interaction: cut the harpoon line ----
function wvRopePoints(s,n=12){
 const m=wvMuzzle(s),a=wvAttach(s),out=[],len=Math.hypot(a[0]-m[0],a[1]-m[1],a[2]-m[2]),sag=Math.min(3.5,len*.06);
 for(let i=0;i<=n;i++){
  const u=i/n,y=m[1]+(a[1]-m[1])*u,above=Math.max(0,Math.min(y,seaLevel+3)-seaLevel+3)/6;
  out.push([m[0]+(a[0]-m[0])*u,y-Math.sin(u*Math.PI)*sag*(.4+.6*(y>seaLevel?1:.3)),m[2]+(a[2]-m[2])*u]);
 }
 return out;
}
function wvRopeNear(){
 let best=null,bd=wvRopeReach;
 for(const s of wvRun.values()){
  if(s.phase!=='live'||!s.tether)continue;
  for(const q of wvRopePoints(s)){
   const d=Math.hypot(q[0]-p.x,q[1]-p.y,q[2]-p.z);
   if(d<bd){bd=d;best=s}
  }
 }
 return best;
}
function whalerTarget(){return !choir&&mode==='play'&&wvRopeNear()?'whaler':''}
function whalerPrompt(){
 if(choir||mode!=='play'||!wvRopeNear())return '';
 return 'E · '+wvT('Cut the harpoon line','Harpunenleine kappen');
}
function whalerInteract(){
 const s=wvRopeNear();
 if(!s)return false;
 const a=wvAttach(s);
 s.tether=null;s.cuts++;s.reload=wvClock+7;
 wvPress.set(s.def.c.id,Math.max(wvPress.get(s.def.c.id)||0,.9));
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#e8d9a8',10);
 if(typeof bubble==='function')for(let i=0;i<8;i++)bubble(p.x+(Math.random()-.5)*1.4,p.y+Math.random()*1.4,p.z+(Math.random()-.5)*1.4,.15+Math.random()*.2,.6,i);
 wvFoley('ropeTaut',p.x,p.y,p.z,.5,60);
 wvFoley('whaleCall',a[0],a[1],a[2],2.2,300,.9);
 if(typeof gainXP==='function')gainXP(6);
 wvNote('Line cut · the whale is free'+(s.harpoons>0?' · the whalers reload':''),'Leine gekappt · der Wal ist frei'+(s.harpoons>0?' · die Walfänger laden nach':''),5);
 return true;
}

// ---- first sighting, quest badge and map marker ----
function wvAnnounce(dt){
 wvBadgeAt-=dt;
 let hunt=null,near=Infinity;
 for(const s of wvRun.values()){
  if(s.phase!=='live')continue;
  const d=Math.hypot(s.x-p.x,s.z-p.z);
  if(!wvHistory().has('whaler/met')&&d<260){
   wvHist.add('whaler/met');
   wvNote('A whaling ship hunts a great whale · sink it, cut the harpoon line or lure it away','Ein Walfangschiff jagt einen Riesenwal · versenke es, kappe die Leine oder locke es fort',9);
   if(typeof gainXP==='function')gainXP(4);
  }
  if(s.mode!=='idle'&&!wvDead(s.def.whaleId)&&d<near){near=d;hunt=s}
 }
 if(wvBadgeAt>0)return;
 wvBadgeAt=1;
 if(hunt&&Math.hypot(near,Math.max(0,seaLevel-p.y))<260){
  const w=wvWhalePose(hunt.def,time,wvTmp3);
  if(typeof setQuestBadge==='function'){
   setQuestBadge({id:'whaler',title:wvT('Whale in danger','Wal in Gefahr'),detail:hunt.tether?wvT('Cut the line or sink the ship','Leine kappen oder Schiff versenken'):wvT('A whaling ship is hunting a '+wvKindName(hunt.def.c.kind,0).toLowerCase(),'Ein Walfangschiff jagt einen '+wvKindName(hunt.def.c.kind,1)),
    target:{x:hunt.x,y:seaLevel,z:hunt.z},kind:'quest',priority:3});
   wvBadgeOn=true;
  }
  if(typeof addMarker==='function'&&time>=wvNextMark){
   wvNextMark=time+1.5;
   const id='whaler/'+hunt.def.id;
   if(addMarker({id,x:hunt.x,y:seaLevel+2,z:hunt.z,kind:'danger',label:wvT('Whaling ship','Walfangschiff'),ttl:4,reach:0}))wvMarkIds.add(id);
   void w;
  }
 }else if(wvBadgeOn){
  if(typeof clearQuestBadge==='function')clearQuestBadge('whaler');
  wvBadgeOn=false;
 }
}

// ---- journal (openJournal in campaign.js calls whalerJournal(body)) ----
function whalerJournal(body){try{wvJournal(body)}catch(error){}}
function wvJournal(body=typeof byId==='function'?byId('journalBody'):null){
 if(!body||typeof document==='undefined')return;
 const h=wvHistory();
 let sunk=0,left=0,lost=0,saved=0;
 for(const id of h){
  if(id.startsWith('whaler/sunk/'))sunk++;else if(id.startsWith('whaler/left/'))left++;else if(id.startsWith('whaler/dead/'))lost++;else if(id.startsWith('giant/saved/'))saved++;
 }
 if(!sunk&&!left&&!lost&&!saved&&!h.has('whaler/met'))return;
 const row=document.createElement('article'),heading=document.createElement('h3'),text=document.createElement('p');
 heading.textContent=wvT('Whalers','Walfänger');
 text.textContent=wvT('Whaling ships sunk: '+sunk+' · driven off: '+left+' · whales saved: '+saved+' · whales lost: '+lost+'. Saved whales answer your call and carry you between places you know.',
  'Walfangschiffe versenkt: '+sunk+' · vertrieben: '+left+' · Wale gerettet: '+saved+' · Wale verloren: '+lost+'. Gerettete Wale hören deinen Ruf und tragen dich zwischen bekannten Orten.');
 row.append(heading,text);body.append(row);
}

// ---------------------------------------------------------------------------------------------
// Drawing.
const wvHullPalette={under:'#6c2a24',top:['#2b3239','#3a3a3b','#52372b','#262c33'],rust:['#7a4630','#6b4331','#8a5236'],white:['#d6d3c4','#c1bfb0','#b4b1a1'],glass:'#17222b',lit:'#ffd68a'};
// A polygon wound so its normal points away from `ref` (the renderer shades by winding).
function wvFace(verts,color,material,ref){
 if(ref&&verts.length>=3){
  const a=verts[0],b=verts[1],c=verts[2],ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  if(nx*(a[0]-ref[0])+ny*(a[1]-ref[1])+nz*(a[2]-ref[2])<0)verts=verts.slice().reverse();
 }
 polygon(verts,color,null,null,material);
}
function wvBox(b,cx,cy,cz,w,h,d,color,material=surface.metal,ref=null){
 const P=(sx,sy,sz)=>wvPt(b,cx+sx*w/2,cy+sy*h/2,cz+sz*d/2),c=ref||wvPt(b,cx,cy,cz);
 const q=[[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]],[[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]],
  [[1,-1,-1],[1,-1,1],[1,1,1],[1,1,-1]],[[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]]];
 for(const face of q)wvFace(face.map(v=>P(...v)),color,material,c);
}
function wvDrawList(){
 wvSync();
 const key=Math.floor(cam.x/60)+','+Math.floor(cam.z/60);
 if(key!==wvListKey){wvListKey=key;wvList=wvNearby(cam.x,cam.z,Math.min(drawDistance,wvDrawRange))}
 return wvList;
}
function drawVessels(){
 if(choir||typeof renderer==='undefined'||(typeof tutorialActive!=='undefined'&&tutorialActive))return;
 const night=wvNight(),range=Math.min(drawDistance,wvDrawRange);
 for(const def of wvDrawList()){
  if(wvGone(def)&&!wvRun.has(def.id))continue;
  let s=wvRun.get(def.id);
  if(!s){
   const o=wvTrail(def,time,wvTmp);
   s=wvGhost(def,o);
  }
  if(!attends(s.x,seaLevel+def.H,s.z,def.L*.8,range))continue;
  wvDrawShip(s,night);
 }
 wvDrawProjectiles();
}
// A stand-in state for a ship that is not awake: same drawing code, stateless pose.
const wvGhosts=new Map();
function wvGhost(def,o){
 let s=wvGhosts.get(def.id);
 if(!s){s={def,phase:'live',mode:'trail',hull:def.hullMax,flash:0,tether:null,dip:0,roll:0,pitch:0,sinkSide:1,smokeK:oh(def.gx,def.gz,2407)*9,shownUntil:0,pend2:null,aim:null,spd:def.c.speed,search:0};wvGhosts.set(def.id,s)}
 if(wvGhosts.size>60){wvGhosts.clear()}
 s.x=o.x;s.z=o.z;s.yaw=o.yaw;s.heading=o.yaw;s.spd=def.c.speed;
 const f=def.L*.5,lead=swell(s.x+Math.sin(s.yaw)*f,s.z+Math.cos(s.yaw)*f),tail=swell(s.x-Math.sin(s.yaw)*f,s.z-Math.cos(s.yaw)*f);
 s.pitch=wvClamp((lead-tail)*.9/def.L,-.25,.25);s.roll=preferences.motion?0:Math.sin(time*.7+def.salt)*.045;
 s.y=wvLevel(s);s.search=time;
 if(wvNight()>.3)wvLights(s);
 return s;
}
const wvStations=[[0,.58,.55,.95,.5],[.14,.9,1,.8,.55],[.3,1,1,.72,.55],[.5,1,1,.72,.55],[.7,.92,.95,.8,.55],[.86,.64,.7,1.05,.55],[1,.12,.25,1.55,.55]];
function wvDrawShip(s,night){
 const d=s.def,b=wvBasis(s),dist=Math.hypot(b.o[0]-cam.x,b.o[1]-cam.y,b.o[2]-cam.z),near=dist<110,still=preferences.motion;
 const L=d.L,B=d.B,H=d.H,rustAt=(i,j,side)=>oh(d.gx*17+i,d.gz*13+j,2430+side);
 const hullColor=(i,j,side)=>{
  if(s.flash>0)return '#c9a27a';
  if(j<2)return wvHullPalette.under;
  const r=rustAt(i,j,side);return r<.3?wvHullPalette.rust[Math.floor(r*10)%3]:wvHullPalette.top[Math.floor(r*40)%4];
 };
 // sections of every station: keel, bilge, waterline, upper side, gunwale (right side; the left mirrors)
 const rings=wvStations.map(([u,wb,dk,sh])=>{
  const z=(u-.5)*L,hw=B/2*wb,dr=d.draft*dk,h=H*sh,bow=u>.85?(u-.85)*1.8:0;
  const sec=[[0,-dr],[hw*.72,-dr*.62],[hw,-.04],[hw*.99,h*.55+bow*.4],[hw*.94,h+bow]];
  return {z,sec};
 });
 const centre=wvPt(b,0,0,0);
 for(let i=0;i<rings.length-1;i++){
  const A=rings[i],C=rings[i+1];
  for(let j=0;j<4;j++){
   for(const sd of [1,-1]){
    const v=[wvPt(b,sd*A.sec[j][0],A.sec[j][1],A.z),wvPt(b,sd*A.sec[j+1][0],A.sec[j+1][1],A.z),wvPt(b,sd*C.sec[j+1][0],C.sec[j+1][1],C.z),wvPt(b,sd*C.sec[j][0],C.sec[j][1],C.z)];
    wvFace(v,hullColor(i,j,sd>0?0:1),surface.metal,centre);
   }
  }
  // deck: a planked strip between the gunwales
  const gR=A.sec[4],gL=C.sec[4];
  wvFace([wvPt(b,gR[0],gR[1],A.z),wvPt(b,-gR[0],gR[1],A.z),wvPt(b,-gL[0],gL[1],C.z),wvPt(b,gL[0],gL[1],C.z)],i%2?'#6c5a44':'#5e4e3b',surface.wood,wvPt(b,0,-1,0));
 }
 // the stern plate closes the hull
 {const A=rings[0];wvFace([wvPt(b,A.sec[0][0],A.sec[0][1],A.z),wvPt(b,A.sec[2][0],A.sec[2][1],A.z),wvPt(b,A.sec[4][0],A.sec[4][1],A.z),wvPt(b,-A.sec[4][0],A.sec[4][1],A.z),wvPt(b,-A.sec[2][0],A.sec[2][1],A.z)],'#2f353b',surface.metal,centre)}
 const white=wvHullPalette.white,deckY=H*.72+.02;
 // bridge, deckhouse and wheelhouse
 wvBox(b,0,deckY+H*.6,-L*.04,B*.62,H*1.2,L*.22,white[0],surface.metal);
 wvBox(b,0,deckY+H*1.2+.35,-L*.02,B*.56,.7,L*.16,white[1],surface.metal);
 const glass=night>.3||s.phase!=='live'?wvHullPalette.lit:wvHullPalette.glass;
 wvBox(b,0,deckY+H*1.2+.36,L*.062,B*.5,.34,.04,night>.3?wvHullPalette.lit:wvHullPalette.glass,night>.3?surface.light:surface.metal);
 if(near){
  for(const sd of [-1,1])wvBox(b,sd*B*.32,deckY+H*1.2+.36,-L*.02,.03,.3,L*.12,night>.3?wvHullPalette.lit:wvHullPalette.glass,night>.3?surface.light:surface.metal);
  wvBox(b,0,deckY+H*.6,-L*.15,B*.4,H*1.1,L*.1,white[2],surface.metal); // engine casing
 }
 void glass;
 // funnel with bands, and a roof rail
 const fb=wvPt(b,0,deckY+H*1.2+.7,-L*.19),ft=wvPt(b,0,deckY+H*1.2+2.0+H*.6,-L*.21);
 branch(fb,ft,.3,.24,'#8c2f27',near?10:6,surface.metal);
 const fm=wvPt(b,0,deckY+H*1.2+1.55+H*.4,-L*.205);
 branch(fm,wvPt(b,0,deckY+H*1.2+1.8+H*.5,-L*.208),.31,.28,'#d9d6c8',near?10:6,surface.metal);
 branch(wvPt(b,0,deckY+H*1.2+1.95+H*.6,-L*.21),wvPt(b,0,deckY+H*1.2+2.12+H*.6,-L*.21),.25,.23,'#17191b',near?10:6,surface.metal);
 // foremast, crow's nest and aft mast
 const mastB=wvPt(b,0,deckY+H*1.2+.7,L*.1),mastT=wvPt(b,0,deckY+H*1.2+3.1+H,L*.1);
 branch(mastB,mastT,.045,.03,'#7a746a',6,surface.metal);
 const nest=wvPt(b,0,deckY+H*1.2+2.55+H*.8,L*.1);
 if(near){
  tower(nest[0],nest[1]-.16,nest[2],.27,.34,['#8a7a62'],10,1.08);
  branch(wvPt(b,-.3,deckY+H*1.2+2.7+H*.8,L*.1),wvPt(b,.3,deckY+H*1.2+2.7+H*.8,L*.1),.018,.018,'#8a8176',4,surface.metal);
  mesh(mastT[0],mastT[1]+.05,mastT[2],.06,.06,.06,[night>.3?'#ffe9a8':'#c9c4b0'],0,6,night>.3?surface.light:surface.metal);
 }else{
  mesh(nest[0],nest[1],nest[2],.26,.2,.26,['#8a7a62'],0,6,surface.metal);
 }
 // searchlight on the roof
 const lampP=wvPt(b,0,deckY+H*1.2+.8,L*.04);
 mesh(lampP[0],lampP[1],lampP[2],.14,.1,.16,[night>.3?'#fff3c4':'#9a9a92'],s.heading||0,6,night>.3?surface.light:surface.metal);
 // the bow harpoon gun: pedestal, swivel barrel, loaded spear, rope coil
 const gp=wvPt(b,0,H*1.15+.1,L*.4);
 tower(gp[0],gp[1],gp[2],.2,.36,['#3a3f44'],8,1.3);
 const pivot=wvPt(b,0,H*1.15+.55,L*.4);
 let dir=[b.f[0],.18,b.f[2]];
 if(s.aimDir)dir=s.aimDir;
 else if(s.pend2){const m=pivot,d2=Math.hypot(s.pend2.x-m[0],s.pend2.y-m[1],s.pend2.z-m[2])||1;dir=[(s.pend2.x-m[0])/d2,(s.pend2.y-m[1])/d2,(s.pend2.z-m[2])/d2]}
 branch(pivot,[pivot[0]+dir[0]*.95,pivot[1]+dir[1]*.95,pivot[2]+dir[2]*.95],.075,.06,'#2c3035',6,surface.metal);
 const armed=s.phase==='live'&&(s.harpoons===undefined||s.harpoons>0)&&!s.tether;
 if(armed&&near)branch([pivot[0]+dir[0]*.5,pivot[1]+dir[1]*.5,pivot[2]+dir[2]*.5],[pivot[0]+dir[0]*1.5,pivot[1]+dir[1]*1.5,pivot[2]+dir[2]*1.5],.026,.012,'#d6d2c2',4,surface.metal);
 if(near){
  const coil=wvPt(b,.28,H*.72+.12,L*.3);tower(coil[0],coil[1],coil[2],.2,.12,['#a89466'],8,1.05);
  // railings along the gunwales
  for(const sd of [-1,1]){
   const r0=wvPt(b,sd*B*.46,H*.95+.4,-L*.4),r1=wvPt(b,sd*B*.4,H*1.05+.42,L*.36);
   branch(r0,r1,.018,.018,'#8a8579',4,surface.metal);
  }
  // deck lights and navigation lights
  for(const [sd,f] of [[-1,.34],[1,.34],[0,-.42]]){
   const lp=wvPt(b,sd*B*.3,H*.72+.82,L*f);
   branch(wvPt(b,sd*B*.3,H*.72,L*f),lp,.02,.02,'#6a6a64',4,surface.metal);
   mesh(lp[0],lp[1],lp[2],.07,.07,.07,[night>.3?'#fff0c0':'#d9d6c0'],0,6,night>.3?surface.light:surface.metal);
  }
  const red=wvPt(b,-B*.5,H*.95+.3,L*.2),green=wvPt(b,B*.5,H*.95+.3,L*.2);
  mesh(red[0],red[1],red[2],.045,.045,.045,['#ff4a3a'],0,5,surface.light);mesh(green[0],green[1],green[2],.045,.045,.045,['#3aff7a'],0,5,surface.light);
  // rust streaks down the topsides
  for(let k=0;k<6;k++){
   const f=(oh(d.gx,d.gz+k,2431)-.5)*L*.8,sd=k%2?1:-1,top=wvPt(b,sd*B*.5,H*.7,f),bot=wvPt(b,sd*B*.5,-.02,f);
   branch(top,bot,.035,.02,'#6b3a28',4,surface.flat);
  }
 }
 // foam, wake and smoke
 if(s.phase==='live'||s.phase==='sinking')wvDrawWake(s,b,night);
 if(s.phase==='live'||(s.phase==='sinking'&&s.sinkT<d.L))wvDrawSmoke(s,ft,still);
 if(s.phase==='live'&&night>.3)wvDrawSearchlight(s,lampP,night);
 if(s.phase==='live')wvDrawHullBar(s,b);
 if(s.phase==='sinking'||s.phase==='wreck')wvDrawWreck(s);
}
function wvDrawWake(s,b,night){
 if(!(s.spd>.4))return;
 const d=s.def,fwd=b.f,n=near2(s)?9:5,y=seaLevel+swell(s.x,s.z)*.92+.06;
 for(let k=0;k<n;k++){
  const back=d.L*.5+k*d.L*.28,spread=(.2+k*.2)*d.B*.5,a=Math.max(0,1-k/n);
  for(const sd of [-1,1]){
   const x=s.x-fwd[0]*back+fwd[2]*sd*spread*(1+k*.25),z=s.z-fwd[2]*back-fwd[0]*sd*spread*(1+k*.25);
   disk(x,y,z,.42+k*.2,.34+k*.16,waterColor('#eefbfc',.4*a*(night>.3?.6:1)),7);
  }
  disk(s.x-fwd[0]*back,y,s.z-fwd[2]*back,.5+k*.28,.5+k*.28,waterColor('#e4f6f8',.34*a),8);
 }
 // bow wave
 for(const sd of [-1,1]){
  const x=s.x+fwd[0]*d.L*.46+fwd[2]*sd*d.B*.28,z=s.z+fwd[2]*d.L*.46-fwd[0]*sd*d.B*.28;
  disk(x,y+.03,z,.5,.34,waterColor('#f4feff',.5),6);
 }
}
const near2=s=>Math.hypot(s.x-cam.x,s.z-cam.z)<90;
function wvDrawSmoke(s,ft,still){
 const n=still?4:7,t=still?0:time;
 for(let k=0;k<n;k++){
  const u=((t*.3+k/n+s.smokeK)%1),dx=Math.sin(s.smokeK)*.5,r=.3+u*1.7;
  const x=ft[0]+(dx-(s.spd||0)*.12)*u*5,y=ft[1]+.25+u*5.2,z=ft[2]+Math.cos(s.smokeK)*u*3;
  if(attends(x,y,z,r,160))softBlob(x,y,z,r,waterColor('#2a2d30',.52*(1-u)),8);
 }
}
function wvDrawSearchlight(s,lamp,night){
 if(typeof lxSprite!=='function')return;
 const a=wvSearchAngle(s),dx=Math.sin(a),dz=Math.cos(a),L=62,count=economy||preferences.quality==='fast'?8:14;
 lxSprite(lamp[0],lamp[1],lamp[2],.5,'#fff3cf',.6*night,drawDistance);
 for(let i=1;i<=count;i++){
  const u=i/count;
  lxSprite(lamp[0]+dx*L*u,lamp[1]+(seaLevel+.4-lamp[1])*u,lamp[2]+dz*L*u,.5+u*4.2,'#ffe9b0',.075*(1-.4*u)*night,drawDistance);
 }
}
function wvDrawHullBar(s,b){
 const d=s.def,hurt=s.hull<d.hullMax;
 // shown after a hit, while the ship is damaged and near, or while the player looks straight at it
 const dx=s.x-cam.x,dz=s.z-cam.z,dist=Math.hypot(dx,dz)||1,looking=dist<90&&(yawSin*dx+yawCos*dz)/dist>.97;
 if(!(wvClock<s.shownUntil)&&!(hurt&&Math.hypot(s.x-p.x,s.z-p.z)<46)&&!looking)return;
 const top=wvPt(b,0,d.H+4.3,0),w=1.3+(d.big?.5:0),h=.14,frac=wvClamp(s.hull/d.hullMax,0,1);
 if(!attends(top[0],top[1],top[2],w,110))return;
 const ax=[yawCos,0,-yawSin],at=(u,v)=>[top[0]+ax[0]*u,top[1]+v,top[2]+ax[2]*u];
 const quad=(u0,u1,v0,v1,color)=>polygon([at(u0,v0),at(u1,v0),at(u1,v1),at(u0,v1)],color,null,null,surface.light);
 quad(-w-.05,w+.05,-h-.05,h+.05,'#0b1218e6');
 quad(-w,-w+2*w*frac,-h,h,frac>.5?'#d9473c':'#ff7a52');
}
function wvDrawWreck(s){
 const d=s.def,k=s.phase==='wreck'?1:wvClamp(s.sinkT/(d.big?wvSinkSeconds*1.4:wvSinkSeconds),0,1),y=seaLevel+.05;
 const fade=s.phase==='wreck'?wvClamp(1-s.wreckT/wvWreckSeconds,0,1):1,still=preferences.motion;
 // oil sheen: a dark slick with a rainbow rim, growing as the ship goes down
 const r=2+k*d.L*1.4+(s.phase==='wreck'?Math.min(5,s.wreckT*.12):0);
 disk(s.x,y,s.z,r,r*.8,waterColor('#1b1630',.42*fade),14);
 disk(s.x+r*.08,y+.01,s.z-r*.05,r*.72,r*.58,waterColor('#3d7a6a',.22*fade),12);
 disk(s.x-r*.1,y+.015,s.z+r*.06,r*.45,r*.38,waterColor('#8a5ab0',.2*fade),10);
 // floating wreckage
 const t=still?0:time;
 for(const q of s.debris||[]){
  const x=s.x+Math.cos(q.a)*q.r*(.3+k),z=s.z+Math.sin(q.a)*q.r*(.3+k),yy=seaLevel+swell(x,z)*.92+.03;
  if(!attends(x,yy,z,1,120))continue;
  if(q.k<.5)branch([x-Math.cos(q.a+t*.05)*q.len*.5,yy,z-Math.sin(q.a+t*.05)*q.len*.5],[x+Math.cos(q.a+t*.05)*q.len*.5,yy+.03,z+Math.sin(q.a+t*.05)*q.len*.5],.07,.07,'#6b5640',5,surface.flat);
  else tower(x,yy-.1,z,.22,.3,['#a48a58','#75603c'],8,1.05);
 }
 // the crew, bobbing in orange vests
 for(const q of s.crew||[]){
  const x=s.x+Math.cos(q.a)*q.r*(.4+k*.6),z=s.z+Math.sin(q.a)*q.r*(.4+k*.6),yy=seaLevel+swell(x,z)*.92+(still?0:Math.sin(t*1.7+q.ph)*.06);
  if(!attends(x,yy,z,.6,100))continue;
  mesh(x,yy,z,.17,.1,.14,['#e8742e','#c25b20'],q.a,8,surface.cloth);
  mesh(x,yy+.14,z,.075,.075,.075,['#e8c9a4','#c49a74'],0,6);
 }
}
function wvDrawProjectiles(){
 for(const sh of wvShots){
  if(!attends(sh.x,sh.y,sh.z,2,drawDistance))continue;
  const L=1.9,tail=[sh.x-sh.dx*L,sh.y-sh.dy*L,sh.z-sh.dz*L],hot=sh.k==='player';
  branch(tail,[sh.x,sh.y,sh.z],.04,.05,'#cfcab8',5,surface.metal);
  mesh(sh.x+sh.dx*.15,sh.y+sh.dy*.15,sh.z+sh.dz*.15,.07,.07,.2,[hot?'#ff9a6a':'#e8ebe8','#7d838a'],Math.atan2(sh.dx,sh.dz),6,hot?surface.light:surface.metal);
  if(sh.k==='whale'&&sh.s){const m=wvMuzzle(sh.s);branch(m,tail,.018,.018,'#cdb98a',4,surface.flat)}
 }
 // telegraphs: a red line and ring where a harpoon will fly
 for(const s of wvRun.values()){
  if(s.phase!=='live'||!s.pend2)continue;
  const m=wvMuzzle(s),q=s.pend2,k=wvClamp(1-(s.pend2.t-wvClock)/1.2,0,1);
  if(!attends(q.x,q.y,q.z,3,drawDistance)&&!attends(m[0],m[1],m[2],3,drawDistance))continue;
  branch(m,[q.x,q.y,q.z],.016,.016,waterColor('#ff4a3a',.3+.5*k),4,surface.light);
  drawPressureRing(q.x,q.y,q.z,1.5-.5*k,true,waterColor('#ff3a2a',.35+.4*k));
 }
 // ropes
 for(const s of wvRun.values()){
  if(s.phase!=='live'||!s.tether)continue;
  const pts=wvRopePoints(s);
  for(let i=0;i<pts.length-1;i++)branch(pts[i],pts[i+1],.032,.032,'#cdb98a',4,surface.flat);
  const a=pts[pts.length-1];mesh(a[0],a[1],a[2],.1,.1,.26,['#d8d3c2','#6c7279'],0,6,surface.metal);
 }
 // depth charges and their warning rings
 for(const b of wvBarrels){
  const ph=Math.sin(b.blink*(6+b.age*3))>0;
  if(attends(b.x,b.y,b.z,1.5,drawDistance)){
   tower(b.x,b.y-.35,b.z,.3,.7,['#6f6a52','#4a4838'],8,1.04);
   mesh(b.x,b.y+.38,b.z,.1,.1,.1,[ph?'#ff3a2a':'#5a1a14'],0,6,surface.light);
  }
  const k=wvClamp((b.y-b.ty)/Math.max(1,seaLevel-b.ty),0,1);
  if(attends(b.x,b.ty,b.z,b.R,drawDistance*.9))drawPressureRing(b.x,b.ty,b.z,b.R*(.45+.55*(1-k)),true,waterColor('#ff3a2a',.28+.4*(1-k)*(ph?1:.7)));
 }
 for(const f of wvFx){
  const k=f.age/f.life;
  if(f.kind==='ring'){drawPressureRing(f.x,f.y,f.z,f.r*(.3+.7*k),false,waterColor('#cdf2ff',.7*(1-k)));continue}
  if(typeof softBlob==='function')softBlob(f.x,f.y,f.z,f.r*(.6+k),waterColor('#fff0c8',.55*(1-k)),9);
  if(typeof lxAdd==='function')lxAdd('wv/fx',f.x,f.y,f.z,18,1,.9,.7,1.6*(1-k));
 }
}
// Hull bar helper for tests and the lock reticle: fraction of hull left, 0..1.
function whalerHull(id){const s=wvRun.get(id);return s?s.hull/s.def.hullMax:1}
// The E prompt: the cut-the-line hint comes first, everything else keeps its usual order.
if(typeof seaLogPrompt==='function'){
 const wvBasePrompt=seaLogPrompt;
 seaLogPrompt=function(){return whalerPrompt()||wvBasePrompt.apply(this,arguments)};
}
