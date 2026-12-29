'use strict';
// Transient encounter state only. Campaign save IDs and enemy order never change.
const battleText=(en,de)=>preferences.language==='de'?de:en;
function eliteLead(e){return e.kind==='barracuda'&&e.elite===true}
// Elite hunters (v109): any wild role promoted by the ocean ecology. Brassfin keeps its own rules.
function isElite(e){return e.elite2===true||eliteLead(e)}
// Difficulty. Medium is the reference balance: every multiplier is exactly 1. `damage` scales the hearts a
// hit costs, `hp` enemy toughness, `pace` how fast attack cooldowns recover, `wind` the length of the
// telegraph (shorter is harder), `drain` the stamina price of Sola's actions, `cap` the share of the heart
// bar one hit may take (never more than 60 %, so no single blow empties a full bar on any difficulty).
// Level gap (foe level above Sola's): `gapHp` and `gapDmg` are [per level for gaps 1-4, extra step at gap 5,
// per level from gap 6] (see gapCurve); `gapPace` shortens the recovery after each attack from gap 5.
const difficultyTable={
 easy:{id:'easy',damage:.65,hp:.8,pace:.85,wind:1.15,drain:.85,cap:.4,gapHp:[.05,.3,.1],gapDmg:[.02,.12,.04],gapPace:.9},
 medium:{id:'medium',damage:1,hp:1,pace:1,wind:1,drain:1,cap:.5,gapHp:[.07,.5,.17],gapDmg:[.03,.2,.06],gapPace:.8},
 hard:{id:'hard',damage:1.3,hp:1.3,pace:1.25,wind:.9,drain:1.15,cap:.6,gapHp:[.08,.65,.22],gapDmg:[.04,.3,.08],gapPace:.7}
};
const difficultyOrder=['easy','medium','hard'];
function difficulty(){return difficultyTable[preferences.difficulty]||difficultyTable.medium}
function setDifficulty(id){
 preferences.difficulty=difficultyTable[id]?id:'medium';
 for(const e of enemies)tuneEnemy(e);
 const box=byId('difficulty');if(box&&box.value!==preferences.difficulty)box.value=preferences.difficulty;
 try{localStorage.setItem('beluga-settings',JSON.stringify(preferences));}catch{}
}
// One hit after difficulty (and the level-gap multiplier): at least a heart, never more than `cap` of the bar.
function scaleHit(base,gap=1){
 const d=difficulty();
 return Math.max(1,Math.min(Math.round(base*d.damage*gap),Math.max(1,Math.ceil((vitality||baseVitality)*d.cap))));
}
// Level gap: how far a foe's level lies above Sola's (0 for unranked foes and anything at or below her level).
// Gentle up to four levels, then a step: on Medium a foe five levels up has ~1.8x health and hits ~1.3x harder,
// eight levels up ~2.3x and 1.5x. Only skill (dodge, shield, timing) beats it; lower-level foes are untouched.
function playerLevel(){try{return typeof level==='function'?level():1}catch{return 1}}
// Chapter bosses carry no rank: they count as two levels above their sector's crew (3+5*sector), so an
// under-levelled Sola meets a boss that is as much harder as its minions are.
function foeLevel(e){
 if(Number.isFinite(e.rank))return e.rank;
 return e.boss&&Number.isInteger(e.sector)&&e.sector>=0?5+5*e.sector:NaN;
}
function levelGap(e){
 const lv=e?foeLevel(e):NaN;
 if(!Number.isFinite(lv))return 0;
 return Math.max(0,Math.min(16,Math.round(lv)-playerLevel()));
}
function gapCurve(g,[near,step,far]){return 1+near*Math.min(g,4)+(g>=5?step+far*(g-5):0)}
function gapHp(e){return gapCurve(levelGap(e),difficulty().gapHp)}
function gapDamage(from){return gapCurve(levelGap(from),difficulty().gapDmg)}
function gapPace(e){return levelGap(e)>=5?difficulty().gapPace:1}
// Toughness by level: nothing changes up to level 6, then +3.5% per level, elites nearly double.
function levelHp(e){return 1+Math.max(0,(Number.isFinite(e.rank)?e.rank:0)-6)*.035}
function enemyHpFactor(e){return levelHp(e)*gapHp(e)*(e.elite2?1.85:1)*difficulty().hp}
// Idempotent: remembers the authored maxHp and rescales current health when the factor changes (difficulty,
// elite promotion or Sola's level, through the gap).
function tuneEnemy(e){
 if(!e||!e.maxHp||e.sentinel)return;
 const key=difficulty().id+(e.elite2?'*':'')+'/'+levelGap(e);
 if(e.tuneKey===key)return;
 const base=e.tuneBase??=e.maxHp,was=e.maxHp;
 e.maxHp=Math.max(1,Math.round(base*enemyHpFactor(e)));
 if(e.hp>0)e.hp=Math.max(1,Math.min(e.maxHp,e.hp*e.maxHp/was));
 e.tuneKey=key;
}
// Re-tune every live foe once when Sola's level changes (level up, load, unlock). Cheap enough to ask every frame.
let gapTunedLevel=0;
function retuneGap(force){
 const lv=playerLevel();
 if(!force&&lv===gapTunedLevel)return;
 gapTunedLevel=lv;
 if(Array.isArray(typeof enemies==='undefined'?null:enemies))for(const e of enemies)tuneEnemy(e);
}
// Chapter bosses (v112). Authored health per sector (before difficulty and level scaling), and per-boss attack traits:
// dmg [phase 1, phase 2] hearts before difficulty, wind [phase 1, phase 2] telegraph multipliers (never below the plain
// foe's own telegraph), reach: wider sweep in phase 2 (octopus), fan: three cutter rounds in phase 2 (diver),
// chain: a second quick lunge in phase 2 (shark, orca). Phase 2 starts at half health. Sector 4 keeps the Maw volley.
const bossHpTable=[26,36,44,56,72];
const bossProfiles=[
 {dmg:[3,4],wind:[1,.86],reach:1.34},
 {dmg:[3,4],wind:[1.2,1],chain:true},
 {dmg:[4,4],wind:[1.2,1],fan:true},
 {dmg:[4,5],wind:[1.28,1.02],chain:true},
 {dmg:[4,5],wind:[1,.86]}
];
const bossStaggerGap=3;
function bossProfile(e){return e&&e.boss?bossProfiles[e.sector]:undefined}
function bossPhase2(e){return !!(e&&e.boss&&e.maxHp>0&&e.hp<=e.maxHp*.5)}
function bossDamage(from){
 if(from.bd>0)return from.bd;
 const b=bossProfile(from);
 return b?b.dmg[bossPhase2(from)?1:0]:4;
}
// Stagger limit: true when an interruption of e goes through. A boss with an attack under way can be interrupted
// once per bossStaggerGap seconds of game time; every instant cancel (heavy hit, shockwave, stun, parry) asks here.
function bossStagger(e){
 if(!e.boss||!(e.wind>0||e.lunge>0||e.spinT>0||e.comboLeft>0))return true;
 if(time<(e.staggerUntil||0))return false;
 e.staggerUntil=time+bossStaggerGap;return true;
}
function bossReach(e){const b=bossProfile(e);return b&&b.reach&&bossPhase2(e)?b.reach:1}
function bossFan(e){const b=bossProfile(e);return !!(b&&b.fan&&bossPhase2(e))}
function bossChain(e){const b=bossProfile(e);return !!(b&&b.chain&&bossPhase2(e))}
function windDuration(e){
 let base=e.role?(e.atk?e.atk.wind:e.role.wind):e.pattern==='pulse'?1.16:eliteLead(e)&&e.followUp?.65:bossChain(e)&&e.followUp?.62:predatorTactics[e.kind].wind;
 const b=!e.role&&e.pattern!=='pulse'?bossProfile(e):undefined;
 if(b&&!(bossChain(e)&&e.followUp))base*=b.wind[bossPhase2(e)?1:0];
 return base*difficulty().wind;
}
function underGuard(e){
 const source=e.guardSource;
 return !!(source?.hp&&source.guardTime>0&&e.hp&&Math.hypot(source.x-e.x,source.y-e.y,source.z-e.z)<7);
}
function dropGuard(e){
 const diver=e.guardSource;
 if(!diver)return;
 diver.guardTime=0;diver.guardRest=5.8;
 e.guardSource=null;
}
function pingGuard(e){
 if(!underGuard(e))return;
 dropGuard(e);e.openTime=2.2;
 sparks(e.x,e.y,e.z,'#8ce9e7',8);
 announce(battleText('Echo ruptured the shield','Echo hat den Schild gebrochen'),1.4);
}
function advanceGuard(e,dt,d){
 e.openTime=Math.max(0,(e.openTime||0)-dt);
 if(e.kind!=='diver'||choir||e.role&&e.role.id!==3)return;
 e.guardTime=Math.max(0,(e.guardTime||0)-dt);
 e.guardRest=Math.max(0,(e.guardRest||0)-dt);
 if(e.guardTime>0){
  const ally=e.protecting;
  if(!ally||!underGuard(ally)||ally.guardSource!==e||!clearWater(e,ally,Math.hypot(e.x-ally.x,e.y-ally.y,e.z-ally.z)))e.guardTime=0;
  return;
 }
 if(e.guardRest||d>10||e.flash>0||e.wind>0||e.lunge>0)return;
 let ally=e,best=6.6;
 if(!e.boss)for(const other of enemies){
  if(other===e||e.role&&other.role?.house!==0||!other.hp||other.boss||other.kind==='diver'||underGuard(other)||Math.abs(other.z-e.z)>best)continue;
  const r=Math.hypot(e.x-other.x,e.y-other.y,e.z-other.z);
  if(r<best&&clearWater(e,other,r)){ally=other;best=r}
 }
 if(e.protecting&&e.protecting.guardSource===e)e.protecting.guardSource=null;
 e.protecting=ally;ally.guardSource=e;e.guardTime=2.8;e.guardRest=8;
 if(!e.guardSeen){
  e.guardSeen=true;
  announce(battleText('Shield · Send an echo (P) or use a charged shot','Schild · Sende ein Echo (P) oder nutze einen aufgeladenen Schuss'),3);
 }
}
// At most two simultaneous commitments. School mates alternate instead of
// stacking hits; a scout can alert a distant hunter, not pull another sector.
function reserveStrike(e){
 if(e.boss||e===enemies[3]||choir)return true;
 let busy=0;
 for(const a of enemies){
  if(a===e||!a.hp||(!a.wind&&!a.lunge)||!near(a,12))continue;
  if(a.kind===e.kind&&(e.kind==='piranha'||e.kind==='barracuda'))return false;
  if(++busy>=2)return false;
 }
 return true;
}
function warnPack(e,d,dt){
 e.alert=Math.max(0,(e.alert||0)-dt);
 e.callRest=Math.max(0,(e.callRest||0)-dt);
 if(choir||e.kind!=='piranha'||d>6.6||e.callRest||!clearWater(e,p,d))return;
 e.callRest=7;
 for(const a of enemies){
  if(!a.hp||a===e||a.boss||a===enemies[3]||Math.abs(e.z-a.z)>9)continue;
  const r=Math.hypot(a.x-e.x,a.y-e.y,a.z-e.z);
  if(r<9&&clearWater(e,a,r)){a.alert=3.6;a.cool=Math.max(a.cool,.55)}
 }
}
// What one hit costs before difficulty. Early foes take 1-2, the damage climbs with the level ladder
// (levels 1-2: 1, to 6: 2, to 12: 3, to 17: 4, beyond that about a fifth of the health a Sola of that level has,
// (5+level)/5, so same-level fights keep their length as her bar grows one point per level); elite hunters add
// one; bosses hit hardest.
function enemyDamage(from){
 if(from.boss)return bossDamage(from);
 let d=1;
 if(Number.isFinite(from.rank))d=Math.max(from.rank<=2?1:from.rank<=6?2:from.rank<=12?3:4,Math.round((5+from.rank)/5));
 else if(Number.isFinite(from.maxHp))d=from.maxHp<=4?1:from.maxHp<=8?2:3;
 // The older elite pack leader hits one heart harder than its level, never fewer than two.
 if(from.elite&&!from.elite2)return Math.min(3,Math.max(2,d+1));
 return d+(from.elite2?1:0);
}
function strikeDamage(from){return scaleHit(enemyDamage(from),from?gapDamage(from):1)}
function strikePlayer(from,force){
 const hp=health;incomingHit=from;
 const accepted=combatImpact(strikeDamage(from));incomingHit=null;
 if(accepted&&health<hp&&health>0){
  const dx=p.x-from.x,dy=p.y-from.y,dz=p.z-from.z;
  const scale=force/Math.max(.25,Math.hypot(dx,dy,dz));
  // Integrate with collision checks. Never push through thin shelters.
  for(let i=0;i<6;i++)move(p,dx*scale/6,dz*scale/6,.52,dy*scale/6);
 }
 return accepted;
}
function mawVolley(e){return e.kind==='monsterfish'&&e.hp<=e.maxHp*.5&&e.volley!==false}
function shotDirections(e){
 const spread=e.role?.action==="fan"?[-.31,0,.31]:mawVolley(e)?[-.34,0,.34]:bossFan(e)?[-.3,0,.3]:[0];
 return spread.map(a=>[e.ax*Math.cos(a)+e.az*Math.sin(a),e.ay,e.az*Math.cos(a)-e.ax*Math.sin(a)]);
}
function drawIntent(e){
 if(!e.hp||concealed(e)||e.guardian)return;
 if(e.elite2&&near(e,48))drawEliteMarks(e);
 if(!near(e,16))return;
 if(underGuard(e)){
  const a=e.guardSource;
  if(a!==e)branch([a.x,a.y,a.z],[e.x,e.y,e.z],.024,.024,'#79e5dd',5,surface.light);
  drawPressureRing(e.x,e.y,e.z,.89,false,'#66efe6ab');
 }
 if(eliteLead(e)){
  // Three dorsal copper bands, readable from the chase view.
  const a=e.swimHeading??e.angle;
  for(let i=0;i<3;i++){
   const t=.16-i*.19;
   mesh(e.x+Math.sin(a)*t,e.y+.19,e.z+Math.cos(a)*t,.158,.095,.042,['#ffc166','#8a5827'],a,6,surface.metal);
  }
 }
 if(e.wind>0&&e.atk&&e.role){drawAttackTell(e);return}
 if(!e.wind||e.pattern==='pulse')return;
 if(e.role&&wildField(e))return;
 if(!e.role&&e.kind==='octopus'){drawPressureRing(e.x,e.y,e.z,3.05*bossReach(e),true);return}
 const progress=Math.max(0,1-e.wind/windDuration(e));
 const color=progress>.74?'#ff7852':'#ffce87';
 const range=e.role?(isRush(e.role.action)?e.role.range:12):e.kind==='diver'||mawVolley(e)?12:e.kind==='monsterfish'?8:e.kind==='piranha'?3.2:predatorTactics[e.kind].range;
 for(const [a,b,c] of shotDirections(e)){
  const point=t=>[e.x+a*t,e.y+b*t,e.z+c*t];
  // An intersecting guide stops before Sola; it must not run through
  // her back to the chase camera. Misses still show their full trajectory.
  const along=(p.x-e.x)*a+(p.y-e.y)*b+(p.z-e.z)*c;
  const [qx,qy,qz]=point(along);
  const reach=along>0&&Math.hypot(qx-p.x,qy-p.y,qz-p.z)<1.32?Math.min(range,Math.max(0,along-1.42)):range;
  if(reach<.6)continue;
  for(let i=1;i<=8;i++){
   const t=i*reach/8,[x,y,z]=point(t);
   if(blocked(x,z,.04,y))break;
   if(Math.hypot(x-p.x,y-p.y,z-p.z)<1.22)continue;
   const r=.014+.022*progress;
   branch(point(t-reach*.078),[x,y,z],r,r*.69,color,4,surface.light);
  }
 }
}
// A leaking pipe sends a pressure surge through a marked column, not the
// whole arena. Warnings lock to world space, never follow the player.
let surge=null,surgeWait=2.6;
function resetSurge(){surge=null;surgeWait=2.6}
function advanceSurge(dt){
 const c=chapters[chapter],boss=!choir&&c&&bossFor(c);
 if(!boss?.hp||boss.hp>boss.maxHp*.5||Math.abs(p.z-c.bossZ)>13||Math.abs(p.x)>15||p.y>14||!near(boss,16)){
  resetSurge();return;
 }
 if(!surge&&boss.hp<=boss.maxHp*.30){
  surgeWait-=dt;if(surgeWait>0||boss.wind>0||boss.lunge>0)return;
  surge={x:p.x,y:p.y,z:p.z,age:0,hit:false,zones:finalPattern(c.index,p.x,p.y,p.z)};
  boss.cool=Math.max(boss.cool,2.9);
  announce(battleText(...finalCalls[c.index]),2.4);
  waterSound(surge,80,540,1.8,.12,true);
 }
 if(surge?.zones){
  const s=surge;s.age+=dt;
  if(s.age>=1.9&&s.age<2.55&&!s.hit&&s.zones.some(v=>insideFinal(v,p))){
   s.hit=true;strikePlayer(s,.95);
  }
  if(s.age>=2.55){
   if(!s.hit){boss.openTime=Math.max(boss.openTime||0,2.2);announce(battleText('Exposed · Strike now','Ungeschützt · Jetzt angreifen'),1.7)}
   surge=null;surgeWait=3.7;
  }
  return;
 }
 if(!surge){
  if(p.y>5.5)return;
  surgeWait-=dt;if(surgeWait>0||boss.wind>0||boss.lunge>0)return;
  const x=Math.max(-9,Math.min(9,p.x)),z=Math.max(c.bossZ-6,Math.min(c.bossZ+6,p.z));
  const y=bottomAt(x,z);
  if(y< -2||blocked(x,z,.28,y+1)){surgeWait=.6;return}
  surge={x,y,z,r:boss.kind==='monsterfish'?2.65:2.08,age:0,hit:false,pipeZ:c.bossZ-5};
  boss.cool=Math.max(boss.cool,1.9);
  waterSound(surge,95,415,1.26,.12,true);
  announce(battleText('Pressure vent · Leave the ring or rise','Druckventil · Ring verlassen oder aufsteigen'),1.55);
 }
 const s=surge;s.age+=dt;
 if(s.age>=1.55&&s.age<2.18&&!s.hit&&Math.hypot(p.x-s.x,p.z-s.z)<s.r&&p.y>=s.y&&p.y<s.y+5.25){
  s.hit=true;strikePlayer(s,.82);
 }
 if(s.age>=2.18){surge=null;surgeWait=boss.hp<boss.maxHp*.25?3.5:5.2}
}
function drawSurge(){
 if(!surge)return;
 if(surge.zones){drawFinal(surge);return}
 const {x,y,z,r,age,pipeZ}=surge,live=age>=1.55;
 const color=live?'#72f6ffad':'#ffb35fae';
 drawPressureRing(x,y+.13,z,r,!live,color);
 drawPressureRing(x,y+5.25,z,r,!live,color);
 if(!live){
  drawPressureRing(x,y+.21,z,r*age/1.55,true);
  const source=x<0?-1:1;
  branch([x+source*r,4.35,pipeZ],[x+source*r,y+.2,z],.038,.017,'#ffc177',5,surface.light);
 }
 for(let i=0;i<8;i++){
  const t=(i+.5)*TAU/8,dx=x+r*Math.cos(t),dz=z+r*Math.sin(t);
  // Short markers keep the escape route visible; only the discharge
  // fills the column, with twisted translucent ribbons of aerated water.
  if(!live){
   branch([dx,y+.13,dz],[dx,y+.56+age*.34,dz],.038,.009,'#ffb765',5,surface.light);
   branch([dx,y+4.9,dz],[dx,y+5.25,dz],.01,.04,'#ffb765',5,surface.light);
  }else{
   const point=(h,u)=>{
    const a=t+u+.17*h-(preferences.motion?0:age*1.8);
    const radius=r*(.81+.11*Math.cos(3*t+h));
    return [x+radius*Math.cos(a),y+.13+h,z+radius*Math.sin(a)];
   };
   for(let j=0;j<5;j++)polygon([point(j,0),point(j,.23),point(j+1,.23),point(j+1,0)],'#80ecff66');
  }
 }
}

// Final movement: cache the strike volumes at the cue, never at impact.
// Heights are relative to the swimmer, not the camera or the seabed.
const finalCalls=[
 ['Pipe organ · Rise above the three vents','Orgel · Über die drei Düsen steigen'],
 ['Hunting lane · Dodge sideways','Jagdspur · Seitlich ausweichen'],
 ['Cable cage · Dive or rise','Kabelkäfig · Tauchen oder steigen'],
 ['Freight bell · Stay in the quiet centre','Frachtglocke · Im ruhigen Zentrum bleiben'],
 ['Last breath · Leave the cross','Letzter Atem · Das Kreuz verlassen']
];
function finalPattern(i,x,y,z){
 const volumes=[];
 function zone(dx,dz,r,low,high,inner=0){
  volumes.push({x:x+dx,z:z+dz,y:Math.max(bottomAt(x+dx,z+dz),y+low),top:y+high,r,inner});
 }
 if(i===0){for(const k of [-1,0,1])zone(3.3*k,0,1.9,-6,2.4)}
 if(i===1){for(const k of [-2,-1,0,1,2])zone(0,2.7*k,1.65,-6,6)}
 if(i===2)zone(0,0,5,-1.3,1.3);
 if(i===3)zone(0,0,6,-5,5,2.3);
 if(i===4){zone(0,0,2,-4,4);for(const k of [-1,1]){zone(3.6*k,0,2,-4,4);zone(0,3.6*k,2,-4,4)}}
 return volumes.filter(v=>v.y<v.top);
}
function insideFinal(v,q){
 const d=Math.hypot(q.x-v.x,q.z-v.z);
 return d>=v.inner&&d<v.r&&q.y>=v.y&&q.y<v.top;
}
function drawFinal(s){
 const live=s.age>=1.9,shade=live?'#ef6a62bc':'#ffc46faa';
 for(const v of s.zones){
  const {x,y,z,r,top,inner}=v;
  for(const height of [y+.06,top]){
   drawPressureRing(x,height,z,r,!live,shade);
   if(inner)drawPressureRing(x,height,z,inner,false,'#81ffdbcf');
  }
  const f=Math.min(1,s.age/1.9);
  for(let n=0;n<4;n++){
   const a=(n+.5)*TAU/4,dx=x+r*Math.sin(a),dz=z+r*Math.cos(a);
   const length=Math.min((top-y)*.38,.35+f*.85);
   for(const [base,dir] of [[y,1],[top,-1]]){
    branch([dx,base,dz],[dx,base+dir*length,dz],live?.09:.05,.009,live?'#ff8b67':'#ffce87',4,surface.light);
   }
  }
  if(!preferences.motion||live)drawPressureRing(x,y+(top-y)*f,z,r,!live,live?shade:'#ffd07666');
 }
}
