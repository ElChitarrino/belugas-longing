'use strict';
// Shield, dodge roll, guard and threat warnings (feedback rows 36 and 37).
// * Roll: Shift in a fight is a 0.45 s directional barrel roll (about 4 units). The middle 70% of it is
//   invulnerable. `dodge` keeps its old meaning for older code and tests: seconds of invulnerability left,
//   so it is set to the end of the i-frames when the roll begins. A roll that meets an attack within
//   0.15 s of its i-frames opening is a perfect roll.
// * Shield: a regenerating energy bubble on top of health. Combat damage hits the shield first.
// * Guard: hold K (right mouse while the pointer is captured, tray button, LB in a fight) to raise the bubble
//   against frontal attacks. A guard raised in the last 0.2 s before a hit is a perfect block.
// * Warnings: threatList() ranks hostile enemies and incoming projectiles; the HUD blinks edge markers, a
//   DANGER strip, compass ticks and a '!' over enemies that are about to strike. registerThreat(fn) lets
//   other systems (poison clouds, jelly fields, harpoons) add entries.
// Everything here is transient: nothing is saved, the shield refills when a voyage loads.

const rollTuning={dur:.45,iStart:.0675,iEnd:.3825,distance:4,cost:14,cooldown:.7,perfect:.15,stamina:8,slow:.25};
const shieldTuning={base:4,delay:4,regen:3,offline:5,guardDrain:25,guardTime:1.5,parry:.2,stun:1.8,blockCost:.25,blockStamina:6,reach:7};
let rolling=false,rollAge=0,rollDir=[0,0,1],rollSpin=1,rollCool=0,rollSide=1,rollPerfect=false,rollRewarded=false;
let shieldValue=4,shieldMaxSeen=4,shieldFill=true,shieldOffline=0,shieldQuiet=0,shieldGlow=0,shieldSource=null;
let guardOn=false,guardAge=0,guardLeft=0,guardRest=0,guardMouse=false,guardTouch=false;
let shieldFx=[];
// R dash (swim surge): the same barrel spiral as the roll, but riding the surge `boost` timer instead of `rolling`.
let dashLen=0,dashSpin=1;
const shieldPaint={sig:''};
const rollEase=u=>u<.5?2*u*u:1-2*(1-u)*(1-u);

function shieldMax(){
 const hull=typeof ranks!=='undefined'&&ranks?ranks.hull|0:0;
 return shieldTuning.base+Math.ceil(Math.max(0,hull)/2);
}
// Brings the stored value in line with the current capacity (a pending refill, a new maximum).
function shieldSync(){
 const max=shieldMax();
 if(shieldFill){shieldValue=max;shieldFill=false;shieldMaxSeen=max}
 if(max>shieldMaxSeen)shieldValue+=max-shieldMaxSeen;
 shieldMaxSeen=max;shieldValue=Math.min(max,shieldValue);
 return max;
}
function shieldPoints(){shieldSync();return Math.floor(shieldValue+1e-9)}
function shieldState(){
 const max=shieldSync(),regen=!shieldOffline&&shieldQuiet<=0&&shieldValue<max;
 return {value:shieldValue,max,active:!shieldOffline&&shieldPoints()>=1,broken:shieldOffline>0,regen,offline:shieldOffline,guard:guardOn,fraction:max?Math.min(1,shieldValue/max):0};
}
function shieldReset(){
 shieldFill=true;shieldOffline=0;shieldQuiet=0;shieldGlow=0;shieldSource=null;shieldFx=[];
 rolling=false;rollAge=0;rollCool=0;rollPerfect=false;rollRewarded=false;dashLen=0;
 guardOn=false;guardAge=0;guardLeft=0;guardRest=0;guardMouse=guardTouch=false;
 if(typeof rig!=='undefined')rig.rollAngle=0;
 threatNow=[];threatSeen.clear();threatHold=0;shieldPaint.sig='';dangerState.sig='';
}
function noteHitSource(from){shieldSource=from&&Number.isFinite(from.x)?from:null}

// ---- Dodge roll ---------------------------------------------------------------------------------------
function rollInput(){
 let dx=(padState.x||0)+(helmX||0)+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 let dz=(padState.z||0)+(helmZ||0)+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
 const dy=(padState.y||0)+Number(keys.has('Space'))-Number(keys.has('KeyC'));
 if(dx||dz){const co=Math.cos(viewYaw),si=Math.sin(viewYaw);[dx,dz]=[dx*co+dz*si,dz*co-dx*si]}
 return [dx,dy,dz];
}
function startRoll(){
 if(rolling||rollCool>0||boost>0||airborne||mode!=='play')return false;
 if(!spend(rollTuning.cost))return false;
 cancelFire();guardLower(true);
 let [dx,dy,dz]=rollInput();
 const moving=Math.hypot(dx,dy,dz)>.05;
 if(moving){
  const l=Math.hypot(dx,dy,dz);dx/=l;dy/=l;dz/=l;
 }else{
  // Standing still: slip sideways across the camera, alternating sides.
  dx=Math.cos(viewYaw)*rollSide;dz=-Math.sin(viewYaw)*rollSide;dy=0;
 }
 // Which way the barrel turns: toward the side she moves to, relative to where she faces.
 const fx=Math.sin(swimYaw),fz=Math.cos(swimYaw),side=dx*fz-dz*fx;
 rollSpin=Math.abs(side)>.15?Math.sign(side):rollSide;
 rollSide=-rollSide;
 rollDir=[dx,dy,dz];
 p.dx=dx;p.dy=dy;p.dz=dz;
 rolling=true;rollAge=0;rollPerfect=false;rollRewarded=false;dodgeReward=false;
 rollCool=rollTuning.dur+rollTuning.cooldown;
 dodge=rollTuning.iEnd;
 playFoley('roll',p,.9*solaMovementGain,40);
 if(typeof suitFx!=='undefined'){
  suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.35,r1:2.1,age:0,life:.45,color:'#bfeeff'});
  if(!preferences.motion)suitFx.rings.push({x:p.x-dx*.8,y:p.y-dy*.8,z:p.z-dz*.8,r0:.2,r1:1.3,age:-.08,life:.4,color:'#ffffff'});
 }
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#bfeeff',preferences.motion?4:10);
 return true;
}
// Called by the R key right after `boost` is set: a full turn of the barrel over the surge, plus a ring burst.
function startDashSpiral(len){
 dashLen=Math.max(.01,len||boost||.44);dashSpin=-dashSpin;
 if(typeof suitFx!=='undefined'){
  suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.35,r1:2.1,age:0,life:.45,color:'#bfeeff'});
  if(!preferences.motion)suitFx.rings.push({x:p.x-p.dx*.8,y:p.y-p.dy*.8,z:p.z-p.dz*.8,r0:.2,r1:1.3,age:-.08,life:.4,color:'#ffffff'});
 }
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#bfeeff',preferences.motion?4:10);
}
// Progress 0..1 of whichever spiral is running (roll or R dash), or -1 when neither is.
function spiralU(){
 if(rolling)return Math.min(1,rollAge/rollTuning.dur);
 if(boost>0&&dashLen>0)return Math.min(1,Math.max(0,1-boost/dashLen));
 return -1;
}
// The first part of a roll is wind-up: the body is still hittable until the i-frames open.
function rollVulnerable(){return rolling&&rollAge<rollTuning.iStart}
function rollOpen(){return rolling&&rollAge>=rollTuning.iStart&&rollAge<=rollTuning.iEnd}
// Called for every hit while the roll is active (see combatImpact). Returns undefined when no roll is
// running so the older dodge logic keeps working, otherwise whether the hit was avoided or accepted.
function rollImpact(amount){
 if(!rolling)return undefined;
 if(!rollOpen())return damage('combat',amount);
 const perfect=rollAge<=rollTuning.iStart+rollTuning.perfect;
 if(!rollRewarded){
  rollRewarded=true;
  if(perfect)perfectRoll();
  else if(!dodgeReward){
   dodgeReward=true;if(perk('counter'))riposte=4;stamina=Math.min(100,stamina+24);attackCooldown=0;
   sparks(p.x,p.y,p.z,'#afedd8',12);tone(450,880,.20);announce('Clean dodge · Stamina recovered',1.5);
  }
 }
 return true;
}
function perfectRoll(){
 rollPerfect=true;dodgeReward=true;
 if(perk('counter'))riposte=4;
 stamina=Math.min(100,stamina+rollTuning.stamina);attackCooldown=0;
 shieldValue=Math.min(shieldMax(),shieldValue+1);
 if(shieldOffline>0)shieldOffline=Math.max(0,shieldOffline-2);
 shieldQuiet=Math.min(shieldQuiet,1);shieldGlow=1;
 if(!preferences.motion&&typeof feel!=='undefined')feel.stop=Math.max(feel.stop,rollTuning.slow);
 if(typeof suitFx!=='undefined')suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.5,r1:3.2,age:0,life:.5,color:'#fff4b8'});
 sparks(p.x,p.y,p.z,'#fff4b8',preferences.motion?6:16);
 tone(520,1040,.22,.05);
 announce('Perfect roll · Shield charged',1.6);
}
// Ground speed of the roll: an ease-out burst whose integral over the roll is `distance`.
function rollPace(){
 if(!rolling)return 17;
 const u=Math.min(1,rollAge/rollTuning.dur);
 return rollTuning.distance/rollTuning.dur*1.68*Math.pow(Math.max(0,1-u),.68);
}
// Extra bank (roll about the body axis) for the pose, in radians.
function rollBank(){
 const u=spiralU(),spin=rolling?rollSpin:dashSpin;
 if(u<0)return 0;
 return preferences.motion?Math.sin(Math.PI*u)*.55*spin:TAU*rollEase(u)*spin;
}
// A short tuck while the barrel turns: the tail curls up and the flippers spread.
function rollPose(A){
 const u=spiralU();
 if(u<0||preferences.motion)return;
 const tuck=Math.sin(Math.PI*u);
 for(const bone of [3,4,5])A[3*bone]+=.2*tuck;
 A[26]+=.45*tuck;A[29]-=.45*tuck;
}
function advanceRoll(dt){
 rollCool=Math.max(0,rollCool-dt);
 if(!rolling){
  if(typeof rig!=='undefined'&&(rig.rollAngle||boost>0))rig.rollAngle=rollBank();
  if(boost<=0)dashLen=0;
  else if(!preferences.motion&&Math.floor(boost*40)!==Math.floor((boost+dt)*40)&&typeof sparks==='function')sparks(p.x-p.dx*.6,p.y-p.dy*.6,p.z-p.dz*.6,'#e4fbff',1);
  return;
 }
 // Something else cleared `dodge` mid-roll (respawn, scene reset): the roll is over.
 if(dodge<=0&&rollTuning.iEnd-rollAge>dt*2.5){rolling=false;rollAge=0;if(typeof rig!=='undefined')rig.rollAngle=0;return}
 rollAge+=dt;
 if(rollAge>=rollTuning.dur){
  rolling=false;rollAge=0;dodge=0;
  if(typeof rig!=='undefined')rig.rollAngle=0;
  if(typeof suitFx!=='undefined'&&!preferences.motion)suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.3,r1:1.5,age:0,life:.3,color:'#d9f6ff'});
  return;
 }
 dodge=Math.max(0,rollTuning.iEnd-rollAge);
 p.dx=rollDir[0];p.dy=rollDir[1];p.dz=rollDir[2];
 if(typeof rig!=='undefined')rig.rollAngle=rollBank();
 if(!preferences.motion&&Math.floor(rollAge*40)!==Math.floor((rollAge-dt)*40)&&typeof airBubbles!=='undefined'){
  sparks(p.x-rollDir[0]*.6,p.y-rollDir[1]*.6,p.z-rollDir[2]*.6,'#e4fbff',1);
 }
}

// ---- Shield and guard -------------------------------------------------------------------------------------
function guardWanted(){
 if(mode!=='play')return false;
 return keys.has('KeyK')||guardMouse||guardTouch||(padState.guard&&padState.id!==null);
}
function guardLower(forced){
 if(!guardOn)return;
 guardOn=false;guardRest=forced===true?.2:.45;
}
function guardSlow(){return guardOn?.62:1}
function guardFacing(){return [Math.sin(swimYaw),Math.cos(swimYaw)]}
// Is the source (or, when unknown, any hit) in the frontal arc of the raised bubble?
function guardCovers(from){
 if(!from||!Number.isFinite(from.x)||!Number.isFinite(from.z))return true;
 const dx=from.x-p.x,dz=from.z-p.z,d=Math.hypot(dx,dz);
 if(d<.2)return true;
 const [fx,fz]=guardFacing();
 return (dx*fx+dz*fz)/d>=.2;
}
function advanceShieldGuard(dt){
 guardRest=Math.max(0,guardRest-dt);
 const want=guardWanted();
 if(guardOn){
  guardAge+=dt;guardLeft-=dt;
  const d=difficulty();
  stamina=Math.max(0,stamina-shieldTuning.guardDrain*d.drain*dt);staminaDelay=Math.max(staminaDelay,.6);
  attackCooldown=Math.max(attackCooldown,.12);
  if(!want||guardLeft<=0||stamina<=0||shieldOffline>0||rolling){
   const spent=guardLeft<=0||stamina<=0;
   guardLower();if(spent)guardRest=1;
  }
 }else if(want&&!guardOn&&guardRest<=0&&!rolling&&shieldOffline<=0&&stamina>=8&&!airborne){
  guardOn=true;guardAge=0;guardLeft=shieldTuning.guardTime;cancelFire();
  playFoley('shieldUp',p,.4,40);
  shieldFx.push({type:'wave',age:0,life:.35});
 }
}
function shieldRipple(from,strength){
 let dx=0,dy=0,dz=1;
 if(from&&Number.isFinite(from.x)){dx=from.x-p.x;dy=(from.y??p.y)-p.y;dz=from.z-p.z;}
 else{dx=Math.sin(swimYaw);dz=Math.cos(swimYaw)}
 const l=Math.hypot(dx,dy,dz)||1;
 if(shieldFx.length<14)shieldFx.push({type:'ripple',dx:dx/l,dy:dy/l,dz:dz/l,age:0,life:.5,power:strength||1});
 shieldGlow=1;
}
function shieldBreak(from){
 shieldValue=0;shieldOffline=shieldTuning.offline;shieldQuiet=shieldTuning.delay;
 const n=preferences.motion?5:preferences.quality==='fast'?9:15;
 for(let i=0;i<n;i++){
  const a=Math.random()*TAU,b=(Math.random()-.5)*2,s=1.5+Math.random()*2.4,r=Math.sqrt(Math.max(0,1-b*b));
  if(shieldFx.length<48)shieldFx.push({type:'shard',x:p.x,y:p.y,z:p.z,vx:Math.cos(a)*r*s,vy:b*s,vz:Math.sin(a)*r*s,age:0,life:.6});
 }
 shieldFx.push({type:'ripple',dx:0,dy:1,dz:0,age:0,life:.45,power:2});
 if(typeof suitFx!=='undefined')suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.6,r1:3,age:0,life:.45,color:'#d4f7ff'});
 sparks(p.x,p.y,p.z,'#d4f7ff',preferences.motion?5:14);
 playFoley('shieldBreak',p,.8,60);
 announce('Shield broken',1.8);
}
// Called from damage() for combat hits that reached Sola. Returns true when the hit is fully dealt with,
// otherwise the amount that still goes to health.
function shieldIntercept(amount){
 const from=(typeof incomingHit!=='undefined'?incomingHit:null)||shieldSource;
 if(guardOn&&guardCovers(from)){
  const parry=guardAge<=shieldTuning.parry*difficulty().wind;
  guardLeft-=shieldTuning.blockCost;
  stamina=Math.max(0,stamina-shieldTuning.blockStamina*difficulty().drain);staminaDelay=Math.max(staminaDelay,.8);
  hurt=Math.max(hurt,.4);shieldRipple(from,1.4);
  if(parry)perfectBlock(from);
  else{playFoley('shieldHit',p,.55,50);sparks(p.x+Math.sin(swimYaw)*.9,p.y,p.z+Math.cos(swimYaw)*.9,'#bfeeff',5);}
  return true;
 }
 if(shieldOffline>0||shieldPoints()<1)return amount;
 const take=Math.min(shieldPoints(),amount);
 shieldValue-=take;shieldQuiet=shieldTuning.delay;shieldRipple(from,Math.min(2,take/2+.5));
 const left=amount-take;
 if(shieldPoints()<1){shieldBreak(from);}
 else playFoley('shieldHit',p,.55,50);
 if(left<=0){hurt=Math.max(hurt,.55);if(typeof feelImpact==='function')feelImpact(.2);return true}
 return left;
}
// A guard raised in the last 0.2 s: stun small enemies in front, throw projectiles back, regain stamina.
function perfectBlock(from){
 const [fx,fz]=guardFacing(),reach=shieldTuning.reach;
 let stunned=0;
 for(const e of enemies){
  if(!(e.hp>0)||e.sentinel)continue;
  const dx=e.x-p.x,dy=e.y-p.y,dz=e.z-p.z,d=Math.hypot(dx,dy,dz);
  if(d>reach&&e!==from)continue;
  if(d>.2&&e!==from&&(dx*fx+dz*fz)/Math.hypot(dx,dz||1e-6)<.1)continue;
  const big=e.boss||e===enemies[3]||e.elite2||(e.maxHp||0)>14;
  if(bossStagger(e)){e.wind=0;e.lunge=0;e.spinT=0;e.comboLeft=0;}
  e.cool=Math.max(e.cool||0,big?.9:shieldTuning.stun);
  if(!big){e.stunned=shieldTuning.stun;stunned++}
 }
 let thrown=0;
 if(typeof foeShots!=='undefined')for(const s of foeShots){
  if(s.refl||Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z)>reach)continue;
  reflectShot(s);thrown++;
 }
 stamina=Math.min(100,stamina+shieldTuning.blockStamina*2);attackCooldown=0;
 if(perk('counter'))riposte=Math.max(riposte,3);
 guardLeft=Math.min(shieldTuning.guardTime,guardLeft+.5);
 shieldGlow=1;
 if(typeof suitFx!=='undefined')suitFx.rings.push({x:p.x+fx*1.1,y:p.y,z:p.z+fz*1.1,r0:.3,r1:2.6,age:0,life:.4,color:'#fff4b8'});
 sparks(p.x+fx,p.y,p.z+fz,'#fff4b8',preferences.motion?5:14);
 playFoley('parry',p,.75,60);
 if(typeof feelImpact==='function')feelImpact(.7);
 announce('Perfect block'+(thrown?' · Shot returned':stunned?' · Stunned':''),1.5);
}
function reflectShot(s){
 s.dx=-s.dx;s.dy=-s.dy;s.dz=-s.dz;s.refl=true;s.t=Math.max(s.t,1.4);s.speed=(s.speed||12)*1.4;
 s.x+=s.dx*.8;s.y+=s.dy*.8;s.z+=s.dz*.8;
}
// Volley hook: a shot touching the bubble inside the parry window flies back. True when it was returned.
function guardShot(s){
 if(!guardOn||s.refl||guardAge>shieldTuning.parry*difficulty().wind||!guardCovers(s))return false;
 guardLeft-=shieldTuning.blockCost;shieldRipple(s,1.4);
 reflectShot(s);
 stamina=Math.min(100,stamina+shieldTuning.blockStamina);
 sparks(s.x,s.y,s.z,'#fff4b8',6);playFoley('parry',p,.6,60);
 announce('Perfect block · Shot returned',1.4);
 return true;
}
// Volley hook: a returned shot hunts the foes. Wild enemies near it take a hit.
function reflectedShot(s){
 for(const e of enemies){
  if(!(e.hp>0)||e.sentinel)continue;
  if(Math.abs(e.x-s.x)>2||Math.abs(e.z-s.z)>2)continue;
  if(Math.hypot(e.x-s.x,e.y-s.y,e.z-s.z)<1.1){
   hit(e,2,s.dx,s.dz,s.dy);s.t=0;return true;
  }
 }
 return false;
}
function advanceShield(dt){
 const max=shieldSync();
 shieldGlow=Math.max(0,shieldGlow-dt*2.2);
 if(shieldOffline>0){
  shieldOffline=Math.max(0,shieldOffline-dt);
  if(!shieldOffline){
   shieldValue=Math.max(shieldValue,1);shieldQuiet=0;shieldGlow=.8;
   playFoley('shieldUp',p,.45,40);announce('Shield online',1.4);
  }
  return;
 }
 shieldQuiet=Math.max(0,shieldQuiet-dt);
 if(shieldQuiet<=0&&shieldValue<max){
  // One point per `regen` seconds on Medium; Easy recovers faster, Hard slower.
  shieldValue=Math.min(max,shieldValue+dt/(shieldTuning.regen*difficulty().damage));
 }
}
function advanceShieldFx(dt){
 for(const f of shieldFx){
  f.age+=dt;
  if(f.type==='shard'){f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;f.vx*=1-dt*2;f.vy*=1-dt*2;f.vz*=1-dt*2}
 }
 shieldFx=shieldFx.filter(f=>f.age<f.life);
}
function shieldTick(dt){
 advanceRoll(dt);advanceShieldGuard(dt);advanceShield(dt);advanceShieldFx(dt);
 paintShield();tickThreats(dt);
}

// ---- Shield, roll and guard drawing -----------------------------------------------------------------------
// A ring of `segments` quads around `c`, spanned by the unit vectors u and v.
function orientedRing(c,u,v,r,width,color,segments){
 const inner=Math.max(0,r-width);
 for(let i=0;i<segments;i++){
  const a=i*TAU/segments,b=(i+1)*TAU/segments,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const pt=(co,si,rad)=>[c[0]+(u[0]*co+v[0]*si)*rad,c[1]+(u[1]*co+v[1]*si)*rad,c[2]+(u[2]*co+v[2]*si)*rad];
  polygon([pt(ca,sa,inner),pt(ca,sa,r),pt(cb,sb,r),pt(cb,sb,inner)],color,null,null,surface.light);
 }
}
function perpendicular(dx,dy,dz){
 const ax=Math.abs(dy)>.9?[1,0,0]:[0,1,0];
 let ux=ax[1]*dz-ax[2]*dy,uy=ax[2]*dx-ax[0]*dz,uz=ax[0]*dy-ax[1]*dx;
 const l=Math.hypot(ux,uy,uz)||1;ux/=l;uy/=l;uz/=l;
 return [[ux,uy,uz],[dy*uz-dz*uy,dz*ux-dx*uz,dx*uy-dy*ux]];
}
function drawShield(){
 if(mode!=='play'||typeof polygon!=='function')return;
 const s=shieldState(),segs=preferences.quality==='fast'?14:22,c=[p.x,p.y,p.z];
 // Roll: speed streaks behind Sola and a bubble ring.
 const spiral=spiralU();
 if(spiral>=0&&!preferences.motion){
  const u=spiral,fade=1-u,sd=rolling?rollDir:[p.dx,p.dy,p.dz];
  const [ru,rv]=perpendicular(sd[0],sd[1],sd[2]);
  for(let i=0;i<7;i++){
   const a=i*TAU/7+time*3,o=.42+.12*Math.sin(i*2.3),sx=Math.cos(a)*o,sy=Math.sin(a)*o;
   const bx=p.x+ru[0]*sx+rv[0]*sy,by=p.y+ru[1]*sx+rv[1]*sy,bz=p.z+ru[2]*sx+rv[2]*sy;
   const len=1.1+u*1.8;
   branch([bx,by,bz],[bx-sd[0]*len,by-sd[1]*len,bz-sd[2]*len],.018,.002,hexAlpha('#e6fbff',.55*fade+.15),4,surface.light);
  }
 }
 const fight=typeof fighting!=='undefined'&&fighting;
 // The bubble is invisible at rest (it used to hang around Sola as two or three rings, 15% calm and 42% in fights);
 // it only shows while it reacts: a hit, a perfect roll, the shield coming back, or guard held.
 let vis=Math.max(shieldGlow,guardOn?.9:0);
 if(rolling)vis=Math.min(vis,.12);
 if(s.active&&vis>.02){
  const base=(.07+.2*s.fraction)*vis,t=time*.7;
  const rings=[
   [[Math.cos(t),0,-Math.sin(t)],[Math.sin(t),0,Math.cos(t)]],
   [[Math.cos(t),0,-Math.sin(t)],[0,1,0]],
   [[Math.sin(t*1.3),0,Math.cos(t*1.3)],[0,1,0]]
  ];
  const R=1.28;
  rings.forEach(([u,v],i)=>orientedRing(c,u,v,R,.05+.025*i,hexAlpha('#a8f2ff',base*(1-.14*i)),segs));
 }else if(s.broken&&!preferences.motion&&fight){
  // Offline: a dim flicker so the missing bubble is noticeable.
  if(Math.sin(time*18)>.3)orientedRing(c,[1,0,0],[0,0,1],1.1,.03,hexAlpha('#7a8f96',.18),12);
 }
 // Guard: a frontal disc of nested rings.
 if(guardOn){
  const [fx,fz]=guardFacing(),pulse=preferences.motion?.7:.75+.25*Math.sin(time*14);
  const centre=[p.x+fx*1.3,p.y,p.z+fz*1.3],u=[fz,0,-fx],v=[0,1,0];
  const fresh=guardAge<=shieldTuning.parry;
  const tint=fresh?'#fff4b8':'#9eeeff';
  for(let i=0;i<4;i++)orientedRing(centre,u,v,1.5-i*.33,.07,hexAlpha(tint,(.18+.13*i)*pulse*(fresh?1.6:1)),segs);
 }
 for(const f of shieldFx){
  const k=f.age/f.life;
  if(f.type==='ripple'){
   const [ru,rv]=perpendicular(f.dx,f.dy,f.dz),d=1.18;
   orientedRing([p.x+f.dx*d,p.y+f.dy*d,p.z+f.dz*d],ru,rv,.15+.75*k*f.power*.6,.06,hexAlpha('#e2fbff',.7*(1-k)),14);
  }else if(f.type==='shard'){
   const l=Math.hypot(f.vx,f.vy,f.vz)||1;
   branch([f.x,f.y,f.z],[f.x+f.vx/l*.28,f.y+f.vy/l*.28,f.z+f.vz/l*.28],.03,.004,hexAlpha('#eaffff',1-k),4,surface.light);
  }else if(f.type==='wave'&&typeof guardFacing==='function'){
   const [fx,fz]=guardFacing();
   orientedRing([p.x+fx*(.6+k*.9),p.y,p.z+fz*(.6+k*.9)],[fz,0,-fx],[0,1,0],.5+k*1.1,.05,hexAlpha('#bff4ff',.55*(1-k)),14);
  }
 }
}

// ---- HUD: shield bar and guard tag ------------------------------------------------------------------------
function paintShield(){
 const bar=byId('shieldBar');if(!bar)return;
 const s=shieldState(),pct=Math.round(s.fraction*100);
 const sig=[pct,s.max,s.broken?1:0,s.active?1:0,guardOn?1:0,shieldGlow>.3?1:0,rolling?1:0].join('/');
 if(sig===shieldPaint.sig)return;
 shieldPaint.sig=sig;
 if(bar.firstElementChild)bar.firstElementChild.style.width=pct+'%';
 if(bar.style&&bar.style.setProperty)bar.style.setProperty('--seg',(100/s.max)+'%');
 bar.setAttribute('aria-valuenow',String(Math.floor(s.value)));bar.setAttribute('aria-valuemax',String(s.max));
 if(bar.dataset){bar.dataset.state=s.broken?'broken':s.active?'up':'low';bar.dataset.guard=String(guardOn);bar.dataset.hit=String(shieldGlow>.3);}
 const tag=byId('guardTag');
 if(tag&&tag.hidden===guardOn)tag.hidden=!guardOn;
}

// ---- Threat warnings --------------------------------------------------------------------------------------
// Tiers, weakest to strongest: approach (yellow), alert (orange), elite (purple), boss (bold red),
// attack (red, fast blink). `hot` marks an attack that lands within 0.6 s.
const threatTiers={
 approach:{rank:1,color:'#ffd35c',hz:1.5},
 alert:{rank:2,color:'#ff9a3c',hz:2.5},
 elite:{rank:3,color:'#b98cff',hz:2},
 boss:{rank:4,color:'#ff3b30',hz:3},
 attack:{rank:5,color:'#ff2a22',hz:4}
};
const threatSources=[],threatSeen=new Map();
let threatNow=[],threatClock=0,threatPing=-99,threatHold=0;
const threatLimit=8,threatNear=34,threatFar=60,threatAlertRange=45;
function registerThreat(fn){
 if(typeof fn!=='function'||threatSources.includes(fn))return false;
 threatSources.push(fn);return true;
}
function unregisterThreat(fn){
 const i=threatSources.indexOf(fn);
 if(i<0)return false;threatSources.splice(i,1);return true;
}
// Blink frequency in Hz. Reduced motion slows every blink to 1 Hz.
function threatBlinkHz(tier){
 return preferences.motion?1:(threatTiers[tier]||threatTiers.alert).hz;
}
// Whether a blinking marker is lit at `t` seconds. Calm mode fades softly instead of flashing.
function threatLit(tier,t){
 const hz=threatBlinkHz(tier);
 return preferences.motion?.62+.38*Math.sin(t*TAU*hz):Math.sin(t*TAU*hz)>0?1:.28;
}
function threatBearing(dx,dz){
 const yaw=Math.atan2(dx,dz);
 return typeof headingDeg==='function'?headingDeg(yaw):((yaw*180/Math.PI)%360+360)%360;
}
function threatEntry(src,x,y,z,tier,eta,label,kind){
 const dx=x-p.x,dy=y-p.y,dz=z-p.z,dist=Math.hypot(dx,dy,dz);
 return {src,x,y,z,tier,rank:threatTiers[tier].rank,dist,eta:Number.isFinite(eta)?eta:null,hot:tier==='attack'&&Number.isFinite(eta)&&eta<.6,bearing:threatBearing(dx,dz),label:label||'',kind:kind||'foe'};
}
function foeStriking(e){return e.wind>0||e.lunge>0||e.spinT>0||e.comboLeft>0}
function foeEta(e){
 if(e.wind>0)return e.wind;
 if(e.spinT>0||e.comboLeft>0)return .2;
 if(e.lunge>0)return Math.min(.3,e.lunge*.5);
 return null;
}
function scanFoes(out){
 if(typeof enemies==='undefined')return;
 const peaceful=typeof accord==='function';
 for(const e of enemies){
  if(!(e.hp>0)||e.sentinel||e.friendly||e.neutral||e.passive||e.role?.neutral)continue;
  const dx=e.x-p.x,dy=e.y-p.y,dz=e.z-p.z,d2=dx*dx+dy*dy+dz*dz;
  if(d2>threatFar*threatFar)continue;
  const d=Math.sqrt(d2),striking=foeStriking(e);
  if(!striking&&e.role?.house===1&&peaceful&&accord(2)&&!e.provoked)continue;
  const boss=!!e.boss||e===enemies[3],elite=typeof isElite==='function'&&isElite(e);
  const engaged=e.alert>0||e.provoked||e.noticed||(e.cool>0&&d<22);
  let tier=null;
  if(striking&&d<=40)tier='attack';
  else if(boss&&d<=threatFar)tier='boss';
  else if(elite&&d<=threatFar)tier='elite';
  else if(engaged&&d<=threatAlertRange)tier='alert';
  else if(d<=threatNear)tier='approach';
  if(!tier)continue;
  out.push(threatEntry(e,e.x,e.y,e.z,tier,tier==='attack'?foeEta(e):null,'','foe'));
 }
}
// Incoming projectiles: anything whose line passes within reach of Sola soon.
function scanProjectiles(out){
 const reach=1.5;
 if(typeof foeShots!=='undefined')for(const s of foeShots){
  if(s.refl||!(s.t>0))continue;
  const rx=p.x-s.x,ry=p.y-s.y,rz=p.z-s.z,along=rx*s.dx+ry*s.dy+rz*s.dz;
  if(along<0||along>40)continue;
  const px=rx-s.dx*along,py=ry-s.dy*along,pz=rz-s.dz*along;
  if(Math.hypot(px,py,pz)>reach)continue;
  const eta=along/Math.max(1,s.speed||12);
  if(eta>s.t+.2)continue;
  out.push(threatEntry(s,s.x,s.y,s.z,'attack',eta,'','shot'));
 }
 if(typeof foeGlobs!=='undefined')for(const g of foeGlobs){
  if(Math.hypot(g.tx-p.x,g.ty-p.y,g.tz-p.z)>3)continue;
  out.push(threatEntry(g,g.tx,g.ty,g.tz,'attack',Math.max(0,g.T-g.age),'','glob'));
 }
 if(typeof foeMines!=='undefined')for(const m of foeMines){
  const d=Math.hypot(m.x-p.x,m.y-p.y,m.z-p.z);
  if(d>9)continue;
  out.push(threatEntry(m,m.x,m.y,m.z,'attack',Math.max(.2,d/2.5),'','mine'));
 }
 if(typeof cutterRounds!=='undefined')for(const r of cutterRounds){
  const rx=p.x-r.x,ry=p.y-r.y,rz=p.z-r.z,along=rx*r.dx+ry*r.dy+rz*r.dz;
  if(!(r.t>0)||along<0||along>30)continue;
  if(Math.hypot(rx-r.dx*along,ry-r.dy*along,rz-r.dz*along)>reach)continue;
  out.push(threatEntry(r,r.x,r.y,r.z,'attack',along/14,'','shot'));
 }
}
function scanRegistered(out){
 for(const fn of threatSources){
  let list;
  try{list=fn()}catch{continue}
  if(!list)continue;
  for(const t of Array.isArray(list)?list:[list]){
   if(!t||![t.x,t.y,t.z].every(Number.isFinite))continue;
   const tier=threatTiers[t.tier]?t.tier:'alert';
   out.push(threatEntry(t.src||t,t.x,t.y,t.z,tier,t.eta,t.label,t.kind||'hazard'));
  }
 }
}
// Hostile threats around Sola, strongest first: attacks (soonest first), boss, elite, alerted, approaching.
function threatList(){
 if(typeof p==='undefined'||typeof tutorialActive!=='undefined'&&tutorialActive||typeof choir!=='undefined'&&choir)return [];
 const out=[];
 scanFoes(out);scanProjectiles(out);scanRegistered(out);
 out.sort((a,b)=>b.rank-a.rank||(a.eta??9)-(b.eta??9)||a.dist-b.dist);
 return out.slice(0,threatLimit);
}
const dangerState={on:false,beat:-1,sig:''};
function threatsOn(){return preferences.threats!==false}
function tickThreats(dt){
 threatClock+=dt;
 const list=threatList();threatNow=list;
 const on=threatsOn()&&mode==='play';
 // Sound: one soft ping for each new alerted or worse threat, rate limited to one every 1.4 s.
 const stamp=time;
 for(const t of list){
  const seen=threatSeen.get(t.src);
  const fresh=!seen||t.rank>seen.rank&&stamp-seen.ping>2.5;
  if(fresh&&on&&t.rank>=(preferences.quiet?3:2)&&stamp-threatPing>1.4){
   threatPing=stamp;playFoley(t.rank>=5?'warnHot':'warn',p,t.rank>=5?.3:.2,200);
  }
  if(!seen)threatSeen.set(t.src,{at:stamp,rank:t.rank,ping:fresh&&on?stamp:-99});
  else{seen.at=stamp;if(fresh&&on&&stamp-threatPing<.01)seen.ping=stamp;seen.rank=t.rank}
 }
 if(threatSeen.size>40)for(const [k,v] of threatSeen)if(stamp-v.at>12)threatSeen.delete(k);
 // DANGER strip: an attack is under 0.6 s from landing on something within reach.
 const hot=on&&list.some(t=>t.hot&&t.dist<=26);
 threatHold=hot?.35:Math.max(0,threatHold-dt);
 paintDanger(on&&threatHold>0);
 paintTape(on?list:[]);
}
function paintDanger(show){
 const el=byId('dangerStrip');if(!el)return;
 const beat=show?Math.floor(threatClock*threatBlinkHz('attack')*2)%2:0;
 const sig=(show?1:0)+'/'+beat+'/'+(preferences.motion?1:0)+(preferences.quiet?1:0);
 if(sig===dangerState.sig)return;
 dangerState.sig=sig;
 if(el.hidden===show)el.hidden=!show;
 if(el.dataset){el.dataset.beat=String(beat);el.dataset.calm=String(!!preferences.motion);}
 if(show){const label=byId('dangerText');if(label)uiText(label,'Danger · attack incoming');}
}
function paintTape(list){
 const tape=byId('tapeThreats');if(!tape)return;
 const width=(byId('headingTape')?.clientWidth)||320,heading=typeof headingDeg==='function'?headingDeg(viewYaw):0;
 const ticks=[];
 if(typeof tapeMarkX==='function')for(const t of list.slice(0,6)){
  if(t.kind==='shot'&&t.dist>30)continue;
  ticks.push([t.tier,Math.round(tapeMarkX(t.bearing,heading,width)),typeof tapeMarkEdge==='function'?tapeMarkEdge(t.bearing,heading,width):0]);
 }
 const sig=ticks.map(t=>t.join(':')).join('|')+(preferences.motion?'c':'');
 if(tape.dataset&&tape.dataset.sig===sig)return;
 if(tape.dataset){tape.dataset.sig=sig;tape.dataset.calm=String(!!preferences.motion);}
 tape.innerHTML=ticks.map(([tier,x,edge])=>'<i class="tk '+tier+(edge?' edge':'')+'" style="transform:translateX('+x+'px)"></i>').join('');
}
function threatScreen(t,lift=0){
 if(typeof markerScreen==='function')return markerScreen({x:t.x,y:t.y+lift,z:t.z});
 return {x:width/2,y:height/2,on:true,angle:0,depth:1,dist:t.dist};
}
function drawBang(x,y,size,color,alpha,bold){
 ctx.save();ctx.globalAlpha=alpha;
 ctx.shadowColor='#00131c';ctx.shadowBlur=4;
 ctx.fillStyle=color;ctx.strokeStyle=preferences.contrast?'#ffffff':'#2a0805';ctx.lineWidth=bold?3:2;
 ctx.beginPath();ctx.moveTo(x,y-size);ctx.lineTo(x+size*.95,y+size*.72);ctx.lineTo(x-size*.95,y+size*.72);ctx.closePath();
 ctx.stroke();ctx.fill();
 ctx.shadowBlur=0;ctx.fillStyle=preferences.contrast?'#000':'#1a0604';
 ctx.font='800 '+Math.round(size*1.15)+'px "Cormorant Garamond",Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText('!',x,y+size*.14);
 ctx.restore();
}
function drawThreats(){
 if(!threatsOn()||mode!=='play'||typeof ctx==='undefined'||!threatNow.length||(typeof cinema!=='undefined'&&cinema.on))return;
 const t=typeof time==='number'?time:0,high=!!preferences.contrast,quiet=!!preferences.quiet;
 let edge=0;
 for(const th of threatNow){
  const info=threatTiers[th.tier],lit=threatLit(th.tier,t);
  const s=threatScreen(th,th.kind==='foe'?.9:0);
  const bold=th.tier==='boss'||th.tier==='attack';
  if(s.on){
   // On screen: a blinking '!' above anything that is about to strike, and a faint ring on hidden threats.
   if(th.tier==='attack'&&th.kind==='foe'){
    const size=Math.max(9,Math.min(19,230/Math.max(4,s.depth)));
    drawBang(s.x,s.y-size*1.1,size,info.color,lit,bold);
   }else if(th.kind==='foe'&&th.src&&th.rank>=2&&th.dist<=threatAlertRange){
    const src=th.src;
    if(src.__losAt===undefined||t-src.__losAt>.5){
     src.__losAt=t;src.__los=th.dist>40||typeof clearWater!=='function'||clearWater(p,th,Math.max(.4,th.dist));
    }
    if(!src.__los){
     ctx.save();ctx.globalAlpha=.55*lit;ctx.strokeStyle=info.color;ctx.lineWidth=2;
     if(ctx.setLineDash)ctx.setLineDash([5,4]);
     ctx.beginPath();ctx.arc(s.x,s.y,11,0,TAU);ctx.stroke();ctx.restore();
    }
   }
   continue;
  }
  // Off screen: a chevron on the border pointing at it.
  if(edge>=5)continue;
  edge++;
  ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);
  const k=bold?1.25:1;
  ctx.globalAlpha=lit;ctx.shadowColor='#00131c';ctx.shadowBlur=6;
  ctx.fillStyle=info.color;ctx.strokeStyle=high?'#ffffff':'#2a0805';ctx.lineWidth=bold?3:2;
  ctx.beginPath();ctx.moveTo(15*k,0);ctx.lineTo(-8*k,-11*k);ctx.lineTo(-3*k,0);ctx.lineTo(-8*k,11*k);ctx.closePath();
  ctx.stroke();ctx.fill();
  ctx.rotate(-s.angle);ctx.shadowBlur=0;
  const left=s.x<width/2,ox=left?-4:4;
  drawBang(ox+(left?26:-26),0,8*k,info.color,lit,bold);
  if(!quiet||th.tier==='attack'||th.tier==='boss'){
   const text=Math.round(th.dist*metersPerUnit)+' m';
   ctx.font='700 12px "Cormorant Garamond",Georgia,serif';ctx.textBaseline='middle';ctx.textAlign=left?'left':'right';
   const w=ctx.measureText(text).width,tx=left?40:-40;
   ctx.globalAlpha=Math.max(.6,lit);
   ctx.fillStyle='#071b28d9';ctx.fillRect(left?tx-4:tx-w-4,-9,w+8,18);
   ctx.fillStyle=info.color;ctx.fillText(text,tx,0);
  }
  ctx.restore();
 }
}
// Right mouse raises the guard while the pointer is captured (it is the look-drag fallback otherwise).
if(typeof canvas!=='undefined'&&canvas&&canvas.addEventListener){
 canvas.addEventListener('pointerdown',e=>{if(e.button===2&&mode==='play'&&typeof pointerLocked==='function'&&pointerLocked())guardMouse=true});
 window.addEventListener('pointerup',e=>{if(e.button===2)guardMouse=false});
 window.addEventListener('blur',()=>{guardMouse=false;guardTouch=false});
}
{
 const button=typeof byId==='function'?byId('guardBtn'):null;
 if(button){
  button.onpointerdown=e=>{e.preventDefault();capturePointer(button,e.pointerId);guardTouch=true};
  button.onlostpointercapture=button.onpointerup=button.onpointercancel=()=>{guardTouch=false};
 }
}
