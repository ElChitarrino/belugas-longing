'use strict';
// Level gap: foes above Sola's level are tougher, hit harder and recover faster; five levels or more is a step that
// only skill (dodge, shield, timing) beats on Medium and Hard. Same-level and lower foes keep the old balance.
// Sola's bar is 6 + 1 per level, so the damage ladder past level 17 follows it.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const summary=vm.runInContext(`(()=>{
shieldTuning.base=0; // hearts are counted here: the shield has its own suite
worldSeed=7241;generateDistrict();reset();overlay('play');resize();setDifficulty('medium');
const mk=(id,rank)=>assignRole({x:0,y:40,z:-6,homeX:0,homeY:40,homeZ:-6,angle:0,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:1,sector:-1,oceanId:'watch/gap'},id,rank);
const tuned=(id,rank)=>{const e=mk(id,rank);tuneEnemy(e);return e};
// Sola at level n with the bar that level pays (no hull ranks).
const asLevel=n=>{xp=levelThresholds[n-1];vitality=health=baseVitality+n-1;assert.equal(level(),n)};
// The balance before the level gap: toughness by rank only, the 1-5 ladder, a fixed ten-point bar.
const oldTier=r=>r<=2?1:r<=6?2:r<=12?3:4;
const oldHp=e=>Math.max(1,Math.round(e.tuneBase*levelHp(e)*difficulty().hp));
const oldHit=r=>Math.max(1,Math.min(Math.round(oldTier(r)*difficulty().damage),Math.ceil(10*difficulty().cap)));
// Sola's real shot: hit() on a dummy measures what one Tide shot takes (power factor, Tidal Force ranks, gear).
function shotDamage(heavy){
 const d=mk(12,1);d.maxHp=d.hp=1e4;d.tuneKey='probe';d.flash=0;
 hit(d,heavy?3:1,0,1);return 1e4-d.hp;
}
// Ten foes, fought one after another with Tide shots at the suit's fire rate, while (reserveStrike) at most two of the
// others are winding up or lunging at any moment. Returns time to kill against the hits it takes to go down.
function fight(lv,rank,roles,oldModel){
 asLevel(lv);ranks.force=2;
 const per=shotDamage(false),rate=suitTrait('cooldown'),d=difficulty();
 const foes=roles.map(id=>tuned(id,rank));
 const shots=foes.reduce((n,e)=>n+Math.ceil((oldModel?oldHp(e):e.maxHp)/per),0),seconds=shots*rate;
 const hit=oldModel?oldHit(rank):strikeDamage(foes[0]),bar=oldModel?10:vitality;
 const cycle=foes.reduce((t,e)=>t+e.role.wind*d.wind+e.role.recovery*(oldModel?1:gapPace(e))/d.pace,0)/foes.length;
 const taken=2*seconds/cycle,toDie=Math.ceil(bar/hit);
 return {shots,seconds,hit,bar,toDie,taken,lethal:taken/toDie,perFoe:shots/foes.length};
}
const ten=[12,13,15,16,21,29,31,35,36,39];

// ---------- 1. the curve ----------
const curve=id=>{const d=difficultyTable[id];return [0,1,4,5,8,12].map(g=>[gapCurve(g,d.gapHp),gapCurve(g,d.gapDmg)])};
for(const id of difficultyOrder){
 const c=curve(id);
 assert.deepEqual(c[0],[1,1],id+': no gap, no change');
 for(let g=1;g<=16;g++){
  const d=difficultyTable[id];
  assert(gapCurve(g,d.gapHp)>gapCurve(g-1,d.gapHp)&&gapCurve(g,d.gapDmg)>gapCurve(g-1,d.gapDmg),id+' climbs at gap '+g);
 }
 assert(c[2][0]<=1.33&&c[2][1]<=1.17,id+': four levels up is only mildly harder '+c[2]);
 assert(c[3][0]-c[2][0]>=.25,id+': five levels up is a step '+c[2][0]+' -> '+c[3][0]);
}
const [easy,medium,hard]=difficultyOrder.map(curve);
assert(Math.abs(medium[4][0]-2.29)<.05&&Math.abs(medium[4][1]-1.5)<.02,'Medium, eight levels up: ~2.3x health and 1.5x damage '+medium[4]);
assert(medium[3][0]>=1.75&&medium[3][1]>=1.3,'Medium, five levels up: ~1.8x health, 1.3x damage');
assert(hard[4][0]>medium[4][0]&&medium[4][0]>easy[4][0]&&hard[4][1]>medium[4][1]&&medium[4][1]>easy[4][1],'Hard is steeper, Easy gentler');
assert(easy[4][0]>=1.5,'Easy still makes a foe eight levels up noticeably tougher '+easy[4][0]);
assert(difficultyTable.hard.gapPace<difficultyTable.medium.gapPace&&difficultyTable.medium.gapPace<difficultyTable.easy.gapPace&&difficultyTable.easy.gapPace<1);
// The gap counts levels above Sola only, never unranked strikes; a chapter boss counts as two levels above its crew.
asLevel(8);
assert.deepEqual([1,8,9,12,13,16,40].map(r=>levelGap({rank:r})),[0,0,1,4,5,8,16]);
assert.equal(levelGap({rank:30,boss:true}),16);assert.equal(levelGap({boss:true,sector:2}),7);assert.equal(levelGap({boss:true,sector:0}),0);assert.equal(levelGap({boss:true,maxHp:9}),0);assert.equal(levelGap({maxHp:9}),0);assert.equal(levelGap(null),0);

// ---------- 2. same level and below: unchanged ----------
for(const id of difficultyOrder){
 setDifficulty(id);
 for(const lv of [1,5,8,16,24,40])for(const role of [12,16,33]){
  asLevel(lv);
  for(const rank of [Math.max(1,lv-6),lv]){
   const e=tuned(role,rank);
   assert.equal(e.maxHp,oldHp(e),id+': a level '+rank+' foe against level '+lv+' keeps its old toughness');
   const now=strikeDamage({rank,maxHp:5});
   if(rank<=17)assert.equal(now,Math.min(Math.round(oldTier(rank)*difficulty().damage),Math.ceil(vitality*difficulty().cap)),id+': old ladder at level '+rank);
   else assert(now>=Math.min(Math.round(oldTier(rank)*difficulty().damage),Math.ceil(vitality*difficulty().cap)),'never softer than the old ladder');
  }
 }
}
setDifficulty('medium');
// Bosses without a sector or rank keep their own damage and health at any level.
for(const lv of [1,20,40]){asLevel(lv);assert.equal(strikeDamage({boss:true,maxHp:30}),Math.min(4,Math.ceil(vitality*.5)));const b={boss:true,maxHp:30,hp:30};tuneEnemy(b);assert.equal(b.maxHp,30)}
// Same-level fights keep their length as the bar grows: three to seven hits on Medium at every level.
for(let lv=1;lv<=40;lv++){asLevel(lv);const toDie=Math.ceil(vitality/strikeDamage({rank:lv,maxHp:5}));assert(toDie>=3&&toDie<=7,'level '+lv+': '+toDie+' same-level hits to go down')}
// The start on a six-point bar stays fair: the first foes cost one or two.
asLevel(1);for(const r of [1,2,3])assert(strikeDamage({rank:r,maxHp:5})<=2,'level '+r+' foe at level 1');
assert.equal(strikeDamage({rank:1,maxHp:5}),1);assert(Math.ceil(vitality/strikeDamage({rank:3,maxHp:5}))>=3);

// ---------- 3. below five levels: mildly harder ----------
for(const g of [1,2,3,4]){
 asLevel(12);const up=tuned(16,12+g);asLevel(12+g);const even=tuned(16,12+g);
 const ratio=up.maxHp/even.maxHp;
 assert(ratio>=1&&ratio<=1.4,'gap '+g+' toughness x'+ratio.toFixed(2));
 asLevel(12);const hitUp=strikeDamage({rank:12+g,maxHp:5});asLevel(12+g);const hitEven=strikeDamage({rank:12+g,maxHp:5});
 assert(hitUp-hitEven<=1,'gap '+g+' adds at most one heart');
}

// ---------- 4. level 8 against ten level 16 foes (the report) ----------
const now=fight(8,16,ten),before=fight(8,16,ten,true),even=fight(8,8,ten),peer=fight(16,16,ten);
assert(now.toDie<=3,'three hits from level 16 foes put a level 8 Sola down: '+now.hit+' of '+now.bar);
assert(now.hit/now.bar>=.4,'each hit takes at least 40% of the bar');
assert(now.perFoe>=3*even.perFoe,'each foe needs far more shots than a same-level one: '+now.perFoe+' vs '+even.perFoe);
assert(now.perFoe>=2*peer.perFoe,'and twice what the same foe needs once Sola is level 16: '+now.perFoe+' vs '+peer.perFoe);
assert(now.perFoe>=2*before.perFoe,'and twice the shots it took before: '+now.perFoe+' vs '+before.perFoe);
assert(now.lethal>=2.5*before.lethal,'standing still is far deadlier than before: '+now.lethal.toFixed(1)+' vs '+before.lethal.toFixed(1));
assert(now.taken>=8*now.toDie,'face-tanking ten of them is hopeless: '+now.taken.toFixed(0)+' hits for '+now.toDie+' to go down');
// Even the heaviest shot needs several to drop one.
assert(Math.ceil(tuned(16,16).maxHp/shotDamage(true))>=3,'charged shots do not one-shot a foe eight levels up');
// Easy stays forgiving but harder than before; Hard is worse than Medium.
setDifficulty('easy');const easyNow=fight(8,16,ten),easyBefore=fight(8,16,ten,true);
setDifficulty('hard');const hardNow=fight(8,16,ten);setDifficulty('medium');
assert(easyNow.lethal>=1.5*easyBefore.lethal&&easyNow.lethal<now.lethal&&now.lethal<hardNow.lethal,'Easy '+easyNow.lethal.toFixed(1)+' < Medium '+now.lethal.toFixed(1)+' < Hard '+hardNow.lethal.toFixed(1));
assert(easyNow.toDie>=4,'Easy leaves room for mistakes: '+easyNow.toDie+' hits');
// The telegraph does not shrink with the gap: the strike stays readable and dodgeable.
asLevel(8);const far=tuned(16,16);asLevel(16);const near=tuned(16,16);assert.equal(windDuration(far),windDuration(near));

// ---------- 5. faster recovery five levels up ----------
const recover=(lv,rank)=>{asLevel(lv);const e=tuned(12,rank);e.mark={x:p.x,y:p.y,z:p.z};e.atk=null;fireWild(e,3);return e.cool};
assert.equal(recover(8,8),fauna[12].recovery);assert.equal(recover(8,12),fauna[12].recovery,'four up: same cadence');
assert.equal(recover(8,13),fauna[12].recovery*difficultyTable.medium.gapPace,'five up: shorter recovery');

// ---------- 6. re-tuning when Sola's level changes ----------
asLevel(8);const foe=tuned(16,16);enemies.push(foe);
const at8=foe.maxHp;foe.hp=at8/2;
const said=[];const was=announce;announce=m=>said.push(m);
assert(gainXP(levelThresholds[15]-xp));announce=was;
assert.equal(level(),16);assert.equal(vitality,13+8,'eight levels pay eight health');
asLevel(16);const peerHp=tuned(16,16).maxHp;
assert.equal(foe.maxHp,peerHp,'a level up re-tunes live foes to the new gap');assert(foe.maxHp<at8);
assert(Math.abs(foe.hp/foe.maxHp-.5)<.05,'wounds keep their share');
assert(/^Level 16 · \\+8 max health · \\d+ skill points to spend · Press I$/.test(said[0]),said[0]);
// XP set any other way (unlock, load) is picked up by the per-frame check.
xp=levelThresholds[7];retuneGap();assert.equal(foe.maxHp,at8,'back to level 8: tough again');
xp=levelThresholds[15];wardenEncounter(1/60);assert.equal(foe.maxHp,peerHp,'the frame hook re-tunes');
enemies.splice(enemies.indexOf(foe),1);
// Difficulty and gap share one tuning key, both directions idempotent.
asLevel(8);const k=tuned(16,16),m8=k.maxHp;tuneEnemy(k);assert.equal(k.maxHp,m8);
setDifficulty('hard');assert(k.maxHp===m8,'enemies outside the list are untouched');tuneEnemy(k);assert(k.maxHp>m8);setDifficulty('medium');tuneEnemy(k);assert.equal(k.maxHp,m8);
return 'level 8 vs ten level 16 (Medium): '+now.perFoe+' shots/foe (same level '+even.perFoe+', before '+before.perFoe+'), '+now.hit+' of '+now.bar+' health per hit, down in '+now.toDie+' hits';
})()`,sandbox,{filename:'level-gap'});
console.log(summary);
console.log('Passed level gap: gentle to four levels, a step at five (Medium ~1.8x hp / 1.3x damage, eight up ~2.3x / 1.5x), same-level unchanged, ten level 16 foes deadly at level 8, re-tuned on level up');
