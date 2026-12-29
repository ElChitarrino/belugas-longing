'use strict';
function clearWater(a,b,distance){
 // Combat calls this only for candidates within weapon range.
 const steps=Math.ceil(distance/.35);
 for(let i=1;i<steps;i++){
  const t=i/steps;
  if(blocked(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,.05,a.y+(b.y-a.y)*t))return false;
 }
 return true;
}
function targetName(enemy){
 if(enemy.role)return wildName(enemy);
 return eliteLead(enemy)?battleText('Brassfin','Messingflosse'):enemy===enemies[3]?'Floodway Warden':enemy.boss?chapters[enemy.sector].boss:factionNames[enemy.kind];
}
// L is the only lock key: it locks the best target, then cycles through the other visible
// targets in stable order, and releases the lock after the last one.
const lockVisited=new Set();
function changeLock(cycle=true){
 if(lock&&!cycle){lock=null;return;}
 // Only enemies on screen, within 200 m and in clear water can be locked (see lockable() in controls.js).
 const visible=lockCandidates();
 if(!visible.length){
  if(lock){lock=null;lockVisited.clear();}
  else announce('No visible target within 200 m',1.2);
  return;
 }
 // Use stable encounter order while cycling. Turning Sola toward a target changes its aim score.
 const index=visible.findIndex(entry=>entry.enemy===lock);
 if(cycle&&index>=0){
  // Visit each visible target once, starting after the current one, then release.
  let next=null;
  for(let k=1;k<visible.length&&!next;k++){const e=visible[(index+k)%visible.length].enemy;if(!lockVisited.has(e))next=e;}
  if(!next){lock=null;lockVisited.clear();tone(820,560,.11,.028);announce('Lock released',1.1);return;}
  lock=next;lockVisited.add(next);
 }else if(lock&&cycle){lock=null;lockVisited.clear();tone(820,560,.11,.028);announce('Lock released',1.1);return;}
 else{lock=visible.reduce((best,next)=>next.rank>best.rank?next:best).enemy;lockVisited.clear();lockVisited.add(lock);}
 tone(680,820,.13,.033);announce('Locked · '+targetName(lock),1.25);
}

document.querySelectorAll('[data-key]').forEach(button=>{
 const code=button.dataset.key;
 if(code==='KeyF'){firePointer(button);return;}
 if(code==='ShiftLeft'){
  // Touch has no held key: outside fights the button toggles sprint, in fights it dodges.
  button.onclick=()=>{
   if(mode!=='play')return;
   if(inFight()){press(code);keys.delete(code);}else sprintLatch=!sprintLatch;
  };
  return;
 }
 if(code!=='Space'&&code!=='KeyC'){
  button.onclick=()=>{
   if(button.closest('#toolTray'))setHelmTools(false);
   press(code);keys.delete(code);
  };
  return;
 }
 button.onpointerdown=e=>{e.preventDefault();capturePointer(button,e.pointerId);press(code);};
 button.onlostpointercapture=button.onpointerup=button.onpointercancel=()=>keys.delete(code);
});
let chargeVoice=null;
function stopChargeSound(){
 if(typeof csChargeEnd==='function')csChargeEnd();
 if(!chargeVoice)return;
 const {osc,gain}=chargeVoice,t=audio.currentTime;
 chargeVoice=null;
 gain.gain.cancelScheduledValues(t);
 gain.gain.setTargetAtTime(0,t,.018);
 osc.stop(t+.09);
}
function updateChargeSound(progress){
 if(!ambience||audio.state!=='running'||muted){stopChargeSound();return;}
 if(typeof csChargeUpdate==='function'&&csChargeUpdate(progress))return;
 const t=audio.currentTime;
 if(!chargeVoice){
  const osc=audio.createOscillator(),gain=audio.createGain();
  osc.type='triangle';osc.frequency.value=270;
  gain.gain.value=0;
  osc.connect(gain);gain.connect(ambience.gate);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
  osc.start();chargeVoice={osc,gain};
 }
 chargeVoice.osc.frequency.setTargetAtTime(270+640*progress**1.45,t,.035);
 chargeVoice.gain.gain.setTargetAtTime(progress<1?.019+.021*progress:.013,t,.031);
}
function cancelFire(){
 stopChargeSound();chargeAge=null;fireSource=null;byId('chargeMeter').hidden=true;
}
function beginFire(source){
 if(mode!=='play'||dodge||fireSource!==null)return;
 if(!suitTrait('charge')){waterShot();return;}
 fireSource=source;chargeAge=0;
}
function releaseFire(source){
 if(source!==fireSource)return;
 const charged=chargeAge>=chargeSeconds;
 cancelFire();
 if(mode==='play')waterShot(charged);
}
function advanceCharge(dt){
 if(chargeAge===null)return;
 const previous=chargeAge;
 chargeAge=Math.min(chargeSeconds,chargeAge+dt*(1+.15*perk('quick')));
 if(chargeAge<.12)return;
 updateChargeSound(chargeAge/chargeSeconds);
 const meter=byId('chargeMeter'),ready=chargeAge>=chargeSeconds,low=stamina<chargedCost;
 meter.hidden=false;meter.classList.toggle('ready',ready&&!low);meter.classList.toggle('low',ready&&low);
 const status=byId('chargeStatus'),text=ready?(low?'Low stamina · Quick shot':'Charged · Release'):'Charging';
 if(originalUi.get(status)!==text)uiText(status,text);
 byId('chargeFill').value=chargeAge/chargeSeconds;
 if(ready&&previous<chargeSeconds&&!low){if(typeof csChargeFull==='function'&&csChargeFull())void 0;else waterSound(p,1250,1540,.12,.050,true);}
}
function within(x,z,area,pad=0){
 return Math.abs(x-area.x)<=area.w/2+pad&&Math.abs(z-area.z)<=area.d/2+pad;
}
function sparks(x,y,z,color,n){
 for(let i=0;i<n;i++){
  const a=Math.random()*TAU,r=1+Math.random()*4;
  particles.push({x,y,z,dx:Math.cos(a)*r,dz:Math.sin(a)*r,dy:1+Math.random()*5,t:.35+Math.random()*.35,color});
 }
}
function spend(cost){
 cost*=(1-.07*gear(3))*difficulty().drain;
 if(stamina<cost)return false;
 stamina-=cost;staminaDelay=.6;return true;
}
function defeat(enemy){
 if(enemy.boss)resetSurge();
 dropBounty(enemy);
 if(typeof enemyDeathSfx==='function')enemyDeathSfx(enemy);
 if(enemy.sentinel){if(lock===enemy)lock=null;enemy.death={age:0,startY:enemy.y,roll:1};tone(660,990,.4);saveChoir();return;}
 if(enemy.oceanId)oceanHistory.add(enemy.oceanId);
 playFoley('defeat',enemy,enemy.boss?.7:.4,40);
 if((enemy.boss||enemy.guardian)&&typeof vfx!=='undefined')vfx.play('guardianDeath',enemy.x,enemy.y,enemy.z,{scale:enemy.boss?1.3:1});
 if(typeof csKill==='function')csKill(enemy);
 if(lock===enemy)lock=null;
 const isBoss=enemy.boss||enemy===enemies[3];
 enemy.death={age:0,startY:enemy.y,roll:(Math.random()<.5?-1:1)};
 if(!isBoss)regularDefeats++;
 if(isBoss||regularDefeats%3===0){
  healthDrops.push({x:enemy.x,y:Math.max(bottomAt(enemy.x,enemy.z)+.75,enemy.y),z:enemy.z,collected:false});
 }
 if(enemy===enemies[3])waves=[];

 if(enemy===enemies[3]){ward=true;announce('Warden defeated · Open the refuge sluice');}
 if(enemy.boss)announce(enemy.kind==='monsterfish'?'Mourning Maw falls silent. For the first time, Sola can hear both parents in the old song.':chapters[enemy.sector].boss+' defeated',6);
 if(enemy.guardian&&typeof guardianFell==='function')guardianFell(enemy);
 if(enemy.role){
  oceanHistory.add('fell/'+enemy.role.id);
  if(enemy.role.house===0)addRep(0,1);
  else if(enemy.role.house===1)addRep(2,-2);
  else if(enemy.role.house<5)addRep(1,-1);
 }
 gainXP(isBoss?54:eliteLead(enemy)?18:enemy.role?8+enemy.rank:enemy.oceanId?5:7);
 if(enemy.elite2)eliteReward(enemy);
 if(enemy.biome&&typeof biomeReward==='function')biomeReward(enemy);
 updateHud();saveCampaign();
}
let inkClouds=[];
function inkRadius(cloud){return 1.15+1.8*Math.min(1,cloud.age/.8);}
function inkAround(enemy){
 if(!enemy.inkUsed)return null;
 return inkClouds.find(c=>c.owner===enemy&&Math.hypot(enemy.x-c.x,enemy.y-c.y,enemy.z-c.z)<inkRadius(c));
}
function concealed(enemy){
 if(enemy.camo&&time>=(enemy.camoSeen||0))return true;
 const cloud=inkAround(enemy);
 return !!cloud&&cloud.age>=cloud.revealedUntil;
}
function releaseInk(enemy){
 if((!enemy.oceanId&&!(enemy.sector>=0))||enemy.kind!=='octopus'||enemy.inkUsed||!enemy.hp)return;
 enemy.inkUsed=true;enemy.escapeTime=1.15;enemy.cool=2.2;
 const dx=enemy.x-p.x,dz=enemy.z-p.z,length=Math.hypot(dx,dz);
 enemy.escapeX=length>.05?dx/length:Math.sin(enemy.angle);
 enemy.escapeZ=length>.05?dz/length:Math.cos(enemy.angle);
 inkClouds.push({x:enemy.x,y:enemy.y,z:enemy.z,owner:enemy,age:0,revealedUntil:0});
 if(lock===enemy)lock=null;
 announce('Ink cloud · Send an echo to locate the octopus',3);
}
function advanceInk(dt){
 for(const c of inkClouds)c.age+=dt;
 inkClouds=inkClouds.filter(c=>c.age<3.8&&near(c,42));
}
function drawInk(){
 for(const c of inkClouds){
  const r=inkRadius(c);
  if(!attends(c.x,c.y,c.z,r+1,44))continue;
  const opacity=Math.min(1,(3.8-c.age)/1.2);
  for(let i=0;i<7;i++){
   const a=i*2.399+c.age*.19;
   const spread=i===0?0:r*.46,sz=r*(i===0?.73:.51);
   const tint=waterColor(i%2?'#312640':'#1b2435',opacity*(i===0?.48:.31));
   const cx=c.x+Math.cos(a)*spread,cy=c.y+Math.sin(i*1.7)*spread*.65+c.age*.10,cz=c.z+Math.sin(a)*spread;
   // Soft layers face the camera and retain alpha in both renderers.
   for(let layer=0;layer<2;layer++){
    const points=[],radius=sz*(layer?.67:1);
    for(let k=0;k<12;k++){
     const v=k*TAU/12,w=radius*(.94+.08*Math.sin(3*v+a));
     const side=Math.cos(v)*w,up=Math.sin(v)*w*.85;
     points.push([cx+side*yawCos+up*yawSin*pitchSin,cy+up*pitchCos,cz-side*yawSin+up*yawCos*pitchSin]);
    }
    polygon(points,tint);
   }
  }
  if(c.owner.hp&&c.revealedUntil>c.age){
   const foe=c.owner;
   drawPressureRing(foe.x,foe.y-.35,foe.z,.84,false,'#97f5e1b5');
  }
 }
}
// Tail whip (T): Sola spins and lashes her flukes round. Every enemy within reach is struck and
// thrown clear, hardest behind her where the flukes land. The cooldown runs on game time.
// Panic button and crowd clearer: 2 damage for 26 stamina is about 7.7 per 100 on one target (it was 14.3 at cost 14), so a
// lone target is better served by a shot, but every extra foe in reach adds the same 2 for free.
const whipTuning={reach:3.6,damage:2,cost:26,cooldown:1.3};
let whipAt=-Infinity;
function whipWait(){
 const age=time-whipAt;
 return age>=0&&age<whipTuning.cooldown?whipTuning.cooldown-age:0;
}
function tailWhip(){
 if(mode!=='play'||dodge||attackCooldown>0||whipWait()>0||!spend(whipTuning.cost))return false;
 cancelFire();markCombat();
 // Only the tail moves: no `attack` clip and no body recoil, just the lash in whipLash() and the strike in whipTick().
 whipAt=time;whipImpactDone=false;attackCooldown=Math.max(attackCooldown,.3);
 const reach=whipTuning.reach,bx=-Math.sin(swimYaw),bz=-Math.cos(swimYaw);
 let struck=0;
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>reach+(enemy.hitR||0)*.6||!clearWater(p,enemy,dist))continue;
  const d=Math.max(.15,dist),behind=(x*bx+z*bz)/d;
  // Knockback is 1.25x in front and up to 2.1x behind Sola, along the line from her to the enemy.
  const throwScale=1.25+.85*Math.max(0,behind);
  hit(enemy,whipTuning.damage,x/d*throwScale,z/d*throwScale,(y/d+.25)*throwScale);
  struck++;
 }
 strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,reach);
 // A wide bubble ring round Sola, a heavy slap where the flukes land, and spray at the surface.
 sprayBurst(p.x,p.y,p.z,0,1,0,reach*.95,'tide',false);
 sprayBurst(p.x+bx*1.3,p.y,p.z+bz*1.3,bx,0,bz,1.6,'impact',false);
 for(const side of [-1,1]){
  const cs=Math.cos(swimYaw),sn=Math.sin(swimYaw);
  sprayBurst(p.x+side*1.1*cs+bx*.6,p.y+.15,p.z-side*1.1*sn+bz*.6,side*cs,0,-side*sn,1.1,'impact',false);
 }
 if(p.y>seaLevel-1.8)sprayBurst(p.x+bx*1.2,seaLevel,p.z+bz*1.2,0,1,0,1.9,'breach',false);
 if(typeof csWhip==='function'&&csWhip(struck))void 0;else playFoley('whip',p,.62,30);
 if(!struck)feelImpact(.25);
 return true;
}
// Vertical lash, like a real beluga's flukes: wind-up up, hard strike down, small recoil, 0.42 s.
// Positive is fluke-up. Each segment from the lumbar back to the flukes lags the one before it, so
// the bend travels down the tail as a wave. rigPose adds these pitch angles; frozen under reduced motion.
// A long rise (the tail curls high), a very fast slam, a springy rebound and a short settle: 0.5 s, only the tail moves.
const whipKeys=[[0,0],[.12,.85],[.2,-1.2],[.27,.28],[.38,-.1],[.5,0]],whipBones=[[3,.32,0],[4,.48,.035],[5,.62,.07],[6,.55,.1],[7,.55,.1]];
// The slam lands about 0.28 s after the press (the flukes lag the lumbar by up to 0.1 s). When the seabed is within reach the
// flukes hit the ground: sand bursts up, a ring of water rolls out and the screen shudders. In open water it is a heavy slap.
const whipImpactDelay=.28;let whipImpactDone=true;
function whipTick(){
 if(whipImpactDone||time-whipAt<whipImpactDelay)return;
 whipImpactDone=true;
 const bx=-Math.sin(swimYaw),bz=-Math.cos(swimYaw),tx=p.x+bx*1.45,tz=p.z+bz*1.45,floor=bottomAt(tx,tz);
 if(p.y-floor<2.6){
  const y=Math.max(floor+.06,p.y-1.1);
  sprayBurst(tx,y,tz,0,1,0,2.3,'impact',false);
  sprayBurst(tx,y,tz,0,1,0,1.5,'impact',false);
  sparks(tx,y+.1,tz,'#e2cf9f',22);sparks(tx,y+.25,tz,'#b9a577',14);
  playFoley('impactHeavy',{x:tx,y,z:tz},.8,36);
  feelImpact(preferences.motion?.1:.7);
 }else{
  sprayBurst(tx,p.y-.6,tz,0,-1,0,1.7,'impact',false);
  feelImpact(preferences.motion?.05:.35);
 }
}
function whipCurve(t){
 if(t<=0||t>=whipKeys.at(-1)[0])return 0;
 let i=1;while(whipKeys[i][0]<t)i++;
 const [t0,v0]=whipKeys[i-1],[t1,v1]=whipKeys[i],u=(t-t0)/(t1-t0),e=u*u*(3-2*u);
 return v0+(v1-v0)*e;
}
function whipLash(A){
 if(preferences.motion)return;
 const age=time-whipAt;if(!(age>=0&&age<.6))return;
 for(const [bone,gain,lag] of whipBones)A[3*bone]+=gain*whipCurve(age-lag);
}
// A foe that is hit notices Sola at any distance and swims straight at her at full speed (huntSola in engine.js,
// run each frame while `hunt` lasts); every further hit renews the hunt.
const huntSeconds=14;
function provokeHunt(enemy){
 if(!enemy||enemy.peaceful||enemy.sentinel||enemy.fled)return;
 enemy.hunt=huntSeconds;enemy.alert=Math.max(enemy.alert||0,6);enemy.camo=false;
}
// Full-speed chase: faster than the cruising stalk, slower than a lunge.
const huntSpeeds={octopus:5,shark:9.5,orca:8.5,diver:6.5,barracuda:10,piranha:8,monsterfish:7.5};
function huntSpeed(e){
 const base=e.role?(e.role.speed??(e.role.hp>6?2.55:3.85))*2.2:huntSpeeds[e.kind]??7;
 return Math.min(11,Math.max(5,base*(e.elite2?1.1:1)));
}
// Returns true while the foe is still closing in; once in striking range the regular attack logic takes over.
function huntSola(e,dt,dist,ox,oy,oz){
 e.hunt=Math.max(0,e.hunt-dt);
 if(e.escapeTime>0||e.fled||e.peaceful||e.wind>0||e.lunge>0||e.frozen>0||!(dist>.1)){if(e.fled||e.peaceful)e.hunt=0;return false}
 const reach=e.role?Math.max(4,e.role.range+1.5):e.boss?9:7.5;
 if(dist<=reach){e.alert=Math.max(e.alert||0,2);return false}
 const v=huntSpeed(e)*dt/dist;
 e.angle=Math.atan2(ox,oz);
 move(e,ox*v,oz*v,.36,oy*v);
 return true;
}
// edge: the worn rig's niche multiplier (suitEdge in suits.js); it scales the damage, never the guard or stagger thresholds.
function hit(enemy,amount,dx,dz,dy=0,edge=1){
 if(enemy.flash>0||!enemy.hp)return;
 if(enemy.biome&&typeof biomeHit==='function'){amount=biomeHit(enemy,amount,dx,dz,dy);if(!(amount>0))return}
 if(enemy.role?.house===1&&!enemy.provoked)addRep(2,-1);
 enemy.provoked=true;markCombat();provokeHunt(enemy);
 if(underGuard(enemy)){
  if(amount<2){
   sparks(enemy.x,enemy.y,enemy.z,'#79eceb',6);playFoley('guardClink',enemy,.3);
   enemy.guardSource.guardTime=Math.max(0,enemy.guardSource.guardTime-.82);
   return;
  }
  dropGuard(enemy);enemy.openTime=1.4;
 }
 const shielded=enemy===enemies[3]&&enemy.pattern==='pulse'&&enemy.wind>0;
 if(shielded&&amount<2){
  sparks(enemy.x,enemy.y,enemy.z,'#e89b74',8);playFoley('guardClink',enemy,.3);return;
 }
 if(shielded){enemy.pattern=null;announce('Pressure attack interrupted',1.45);}
 hitFeedback=.20;impact=Math.max(impact,amount>=3?.25:.12);feelImpact(amount>=3||amount>=enemy.hp?1:.4);
 const damage=amount*powerFactor()*(enemy.frozen>0?frostBonus:1)*(enemy.openTime>0?1.2:1)*(choir?.gift===2?1.35:1)*(1+ranks.force*.20)*(powerUps.force>0?1.5:1)*(edge>0?edge:1);
 if(eliteLead(enemy)&&enemy.followUp){enemy.followUp=false;enemy.cool=1.48}
 enemy.preHitHp=enemy.hp;
 enemy.hp=Math.max(0,enemy.hp-damage);enemy.flash=.31;
 if(typeof popDamage==='function')popDamage(enemy,damage,edge);
 // Elite hunters and bosses shrug off light hits mid-attack; heavy hits still stagger them. (Without this a steady stream
 // of 1-damage Tide shots cancelled every boss wind-up: a stationary player killed Mourning Maw without taking a hit.)
 // Foes five or more levels above Sola shrug them off too, so they cannot be stun-locked from range.
 let stagger=!((enemy.elite2||enemy.boss||levelGap(enemy)>=5)&&amount<2&&(enemy.wind>0||enemy.lunge>0||enemy.spinT>0));
 // Stagger limit (v112): a boss is interrupted by a heavy hit at most once per bossStaggerGap seconds of game time.
 if(stagger&&enemy.boss&&(enemy.wind>0||enemy.lunge>0||enemy.spinT>0||enemy.comboLeft>0)){
  if(!bossStagger(enemy)){stagger=false;sparks(enemy.x,enemy.y,enemy.z,'#e89b74',5);}
 }
 if(stagger){enemy.wind=0;enemy.lunge=0;enemy.spinT=0;enemy.comboLeft=0;if(enemy.boss)enemy.followUp=false;}
 const push=(1+.25*perk('impact'))*((enemy.boss||enemy===enemies[3])?.31:enemy.kind==='piranha'?.83:.64)/5;
 for(let i=0;i<5;i++)move(enemy,dx*push,dz*push,.36,dy*push);
 sparks(enemy.x,enemy.y,enemy.z,enemy.hp?'#a0dce1':'#eec18f',enemy.hp?9:18);
 bleedHit(enemy,damage,dx,dz,dy);
 if(typeof csHit==='function'&&csHit(enemy,amount,damage,dx,dz,dy))void 0;else{
 waterSound(enemy,enemy.kind==='diver'?1110:600,170,.15,.13);
 playFoley(amount>=3||!enemy.hp?'impactHeavy':'impact',enemy,amount>=3||!enemy.hp?.55:.42,36);}
 if(typeof enemyHurtSfx==='function')enemyHurtSfx(enemy,damage,amount);
 if(!enemy.hp)defeat(enemy);else releaseInk(enemy);
}
