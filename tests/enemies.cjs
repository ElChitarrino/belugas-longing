'use strict';
// Enemy system (v109): difficulty levels, level-scaled damage and toughness, elite hunters, the new attack
// kinds (ranged volleys and melee variants with their wind-up tells) and blood. Medium must reproduce the
// previous balance for early foes.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,html:read('index.html'),uiSource:read('src/ui.js')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`(()=>{
shieldTuning.base=0; // these suites count hearts: the shield has its own suite (shield.cjs)
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const fresh=()=>{hurt=0;dodge=0;health=vitality;stamina=100;staminaDelay=0;turtleWard=false;Object.assign(p,{x:0,y:40,z:0,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1})};
const mk=(id,rank,extra={})=>assignRole({x:0,y:40,z:-6,homeX:0,homeY:40,homeZ:-6,angle:0,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:1,sector:-1,oceanId:'watch/test',...extra},id,rank);
const foe=(rank,extra={})=>({rank,maxHp:5,...extra});
// Sola at the level cap with her full bar: no foe in sections 1-3 is above her level (tests/level-gap.cjs covers the gap).
xp=levelThresholds.at(-1);vitality=health=6+level()-1;

// ---------- 1. difficulty ----------
assert.equal(preferences.difficulty,'medium','default difficulty is Medium');
assert.deepEqual(difficultyOrder,['easy','medium','hard']);
for(const k of ['damage','hp','pace','wind','drain'])assert.equal(difficultyTable.medium[k],1,'Medium multiplier '+k);
assert(difficultyTable.easy.damage<1&&difficultyTable.easy.hp<1&&difficultyTable.easy.pace<1&&difficultyTable.easy.wind>1&&difficultyTable.easy.drain<1);
assert(difficultyTable.hard.damage>1&&difficultyTable.hard.hp>1&&difficultyTable.hard.pace>1&&difficultyTable.hard.wind<1&&difficultyTable.hard.drain>1);
preferences.difficulty='nonsense';assert.equal(difficulty().id,'medium','unknown values fall back to Medium');preferences.difficulty='medium';
setDifficulty('hard');assert.equal(preferences.difficulty,'hard');assert.equal(difficulty().id,'hard');
setDifficulty('bogus');assert.equal(preferences.difficulty,'medium');
assert(/id="difficulty"/.test(html)&&!/id="difficultyPick"/.test(html)&&/id="blood"/.test(html),'difficulty is chosen in the settings dialog only');
assert(/\\['easy','medium','hard'\\]\\.includes\\(saved\\.difficulty\\)/.test(uiSource),'saved difficulty is validated on load');

// ---------- 2. damage by level ----------
// Medium reproduces the old ladder for levels 1-12 (old: <=2 -> 1, <=6 -> 2, else 3).
const oldDamage=r=>r<=2?1:r<=6?2:3;
for(let r=1;r<=12;r++)assert.equal(strikeDamage(foe(r)),oldDamage(r),'Medium level '+r);
assert.equal(strikeDamage({boss:true,maxHp:30}),4);assert.equal(strikeDamage({elite:true,maxHp:12}),3,'Brassfin keeps 3');
assert.equal(strikeDamage({maxHp:3}),1);assert.equal(strikeDamage({maxHp:7}),2);assert.equal(strikeDamage({maxHp:20}),3);assert.equal(strikeDamage({}),1);
// Higher levels hit harder, strictly climbing at the tier edges.
const ladder=[1,3,7,13,25].map(r=>enemyDamage(foe(r)));
assert.deepEqual(ladder,[1,2,3,4,6]);
// Past level 17 the hit follows Sola's growing bar: about a fifth of the health she has at that level.
assert.deepEqual([17,18,24,30,40].map(r=>enemyDamage(foe(r))),[4,5,6,7,9]);
for(let r=2;r<=60;r++)assert(enemyDamage(foe(r))>=enemyDamage(foe(r-1)),'monotone '+r);
assert(enemyDamage(foe(40))>enemyDamage(foe(10))&&enemyDamage(foe(10))>enemyDamage(foe(3))&&enemyDamage(foe(3))>=enemyDamage(foe(1)));
assert.equal(enemyDamage(foe(10,{elite2:true})),enemyDamage(foe(10))+1,'elites hit one heart harder');
for(const id of ['easy','medium','hard']){
 setDifficulty(id);
 const cap=Math.ceil(vitality*difficulty().cap);
 for(let r=1;r<=60;r++)for(const extra of [{},{elite2:true},{boss:true}]){
  const d=strikeDamage(foe(r,extra));
  assert(d>=1&&d<=cap,id+' damage within the mercy cap');
 }
 if(id!=='hard')assert(strikeDamage(foe(60,{elite2:true}))<vitality,id+': no hit empties a full bar');
}
setDifficulty('easy');const easyHit=strikeDamage(foe(30));setDifficulty('medium');const mediumHit=strikeDamage(foe(30));setDifficulty('hard');const hardHit=strikeDamage(foe(30));
assert(easyHit<mediumHit&&mediumHit<hardHit,'Easy < Medium < Hard at level 30: '+easyHit+' '+mediumHit+' '+hardHit);
setDifficulty('medium');
// A level 20 foe really takes more hearts than a level 2 foe.
fresh();let h0=health;strikePlayer({x:0,y:40,z:-1,rank:2,maxHp:5},1);const lowTaken=h0-health;
fresh();h0=health;strikePlayer({x:0,y:40,z:-1,rank:20,maxHp:5},1);const highTaken=h0-health;
assert(highTaken>lowTaken&&lowTaken===1&&highTaken===5,'hearts taken '+lowTaken+' vs '+highTaken);
// Projectiles carry their shooter's level.
fresh();h0=health;strikePlayer({x:0,y:40,z:-1,rank:20},.5);assert.equal(h0-health,5);
// Stamina drain follows the difficulty.
setDifficulty('hard');stamina=100;spend(10);const hardSpent=100-stamina;setDifficulty('easy');stamina=100;spend(10);const easySpent=100-stamina;setDifficulty('medium');stamina=100;spend(10);const mediumSpent=100-stamina;
assert(easySpent<mediumSpent&&mediumSpent<hardSpent,'stamina drain scales');

// ---------- 3. toughness by level ----------
setDifficulty('medium');
const base6=mk(12,6),b6=base6.maxHp;tuneEnemy(base6);assert.equal(base6.maxHp,b6,'level 6 and below are untouched on Medium');
const low=mk(12,3);tuneEnemy(low);assert.equal(low.maxHp,fauna[12].hp+0);
const hps=[6,12,24,40].map(r=>{const e=mk(12,r);tuneEnemy(e);return e.maxHp});
for(let i=1;i<hps.length;i++)assert(hps[i]>hps[i-1],'maxHp climbs with level '+hps);
assert(hps[3]>=hps[0]*2,'a level 40 foe is at least twice as tough as level 6: '+hps);
// Difficulty and idempotence.
const tough=mk(12,30);tuneEnemy(tough);const mediumMax=tough.maxHp;tuneEnemy(tough);assert.equal(tough.maxHp,mediumMax,'tuning is idempotent');
setDifficulty('hard');tuneEnemy(tough);const hardMax=tough.maxHp;
setDifficulty('easy');tuneEnemy(tough);const easyMax=tough.maxHp;
assert(easyMax<mediumMax&&mediumMax<hardMax,'hp by difficulty '+easyMax+' '+mediumMax+' '+hardMax);
setDifficulty('medium');tuneEnemy(tough);assert.equal(tough.maxHp,mediumMax,'Medium restores the reference hp');
tough.hp=tough.maxHp/2;setDifficulty('hard');tuneEnemy(tough);assert(Math.abs(tough.hp/tough.maxHp-.5)<.02,'wounds keep their fraction when the difficulty changes');setDifficulty('medium');tuneEnemy(tough);
// Campaign enemies still have their authored numbers at the start of a voyage on Medium.
reset();assert.equal(enemies[0].hp,2);assert.equal(enemies.find(eliteLead).maxHp,4,'Brassfin keeps 4 hp');
setDifficulty('hard');reset();assert(enemies.find(eliteLead).maxHp>4,'Hard toughens campaign foes');setDifficulty('medium');reset();
// Telegraphs are shorter on Hard, longer on Easy.
const w=mk(12,3);const wm=windDuration(w);setDifficulty('hard');const wh=windDuration(w);setDifficulty('easy');const we=windDuration(w);setDifficulty('medium');
assert(wh<wm&&wm<we&&wm===fauna[12].wind,'wind '+wh+' '+wm+' '+we);

// ---------- 4. attack kinds ----------
const kinds=Object.keys(attackKinds);
assert.deepEqual(kinds.sort(),['ambush','combo','ink','mine','sonic','spin','spines','spit','tail']);
for(const k of kinds){const a=attackKinds[k];assert.equal(a.id,k);assert(a.wind>.4&&a.wind<1.3,k+' wind');assert(a.range>2&&a.range<=12.5);assert(a.recovery>1.5);assert(['ranged','melee'].includes(a.type));assert(a.tell&&a.color&&a.name&&a.hint);}
for(const [id,k] of Object.entries(roleAlt)){assert(fauna[id],'role '+id);assert(attackKinds[k],'attack '+k)}
const shootsNow=fauna.filter(r=>['bolt','fan','mine'].includes(r.action)||(roleAlt[r.id]&&attackKinds[roleAlt[r.id]].type==='ranged'));
assert(shootsNow.length>=18,shootsNow.length+' roles can fire at range (was 5)');
assert(Object.values(roleAlt).filter(k=>attackKinds[k].type==='melee').length>=9,'melee variety across families');
assert(new Set(fauna.filter(r=>roleAlt[r.id]).map(r=>r.kind)).size>=6,'new moves are spread over the families');
// Every move and role name has a German string.
for(const k of kinds)for(const s of [attackKinds[k].name,attackKinds[k].hint])assert(uiSource.includes('"'+s+'"'),'German string for '+s);
// First strike stays the authored one; the second move comes later or from beyond reach.
fresh();let a=mk(8,5);Object.assign(a,{x:0,y:40,z:-5});
assert(wildTurn(a,.016,5,0,0,5));assert.equal(a.atk,null,'first strike is the role move');assert.equal(a.wind,fauna[8].wind);
a=mk(8,5);Object.assign(a,{x:0,y:40,z:-10.5});
assert(wildTurn(a,.016,10.5,0,0,10.5));assert.equal(a.atk.id,'spines','a lancer beyond reach fires spines');assert.equal(a.wind,attackKinds.spines.wind);assert.equal(windDuration(a),attackKinds.spines.wind);
a=mk(12,5);a.nth=2;Object.assign(a,{x:0,y:40,z:-2.8});wildTurn(a,.016,2.8,0,0,2.8);assert.equal(a.atk?.id,'tail','every third strike is the tail sweep');
// Each move after its wind-up.
function fire(id,roleId,setup={}){
 fresh();foeShots=[];foeGlobs=[];foeClouds=[];foeMines=[];foeFx=[];
 const e=mk(roleId,12,setup.enemy);Object.assign(p,setup.player||{});
 const ox=p.x-e.x,oy=p.y-e.y,oz=p.z-e.z,d=Math.hypot(ox,oy,oz);
 e.ax=ox/d;e.ay=oy/d;e.az=oz/d;e.mark={x:p.x,y:p.y,z:p.z};e.atk=attackKinds[id];
 enemies.splice(enemiesAt.length);enemies.push(e);
 fireWild(e,d);return e;
}
{
 let e=fire('spines',8,{enemy:{x:0,y:40,z:-6}});
 assert.equal(foeShots.length,5,'five spines');assert.equal(e.atk,null);assert.equal(e.cool,attackKinds.spines.recovery*gapPace(e),"recovery (shorter for a foe far above Sola)");
 const dirs=foeShots.map(s=>Math.atan2(s.dx,s.dz));assert(Math.max(...dirs)-Math.min(...dirs)>.6,'a fan of spines');
 let n=0;while(foeShots.length&&n++<200&&health===vitality)advanceVolleys(1/60);
 assert.equal(health,vitality-strikeDamage(e),'a spine from a level 12 foe costs '+strikeDamage(e));
 e=fire('spines',8,{enemy:{x:0,y:40,z:-6,elite2:true}});assert.equal(foeShots.length,7,'elites loose seven');
 e=fire('spines',8,{enemy:{x:0,y:40,z:-6}});Object.assign(p,{x:6});for(let i=0;i<200;i++)advanceVolleys(1/60);assert.equal(health,vitality,'spines are dodgeable: stepping aside avoids the volley');
}
for(const id of ['spit','ink']){
 const e=fire(id,id==='spit'?17:18,{enemy:{x:0,y:40,z:-7}});
 assert.equal(foeGlobs.length,1);const g=foeGlobs[0];assert(Math.abs(g.tz-p.z)<.01);
 // Dodging: leave the marked spot before it lands and only the cloud's edge remains.
 let n=0;while(foeGlobs.length&&n++<400){if(g.age>g.T*.5)Object.assign(p,{x:8});advanceVolleys(1/60)}
 assert.equal(foeClouds.length,1,id+' leaves a cloud');assert.equal(health,vitality,'a dodged '+id+' misses');
 // Standing in the cloud hurts, once per tick; leaving it stops the damage.
 Object.assign(p,{x:foeClouds[0].x,y:foeClouds[0].y,z:foeClouds[0].z});hurt=0;
 for(let i=0;i<120;i++){hurt=0;advanceVolleys(1/60)}
 assert(health<vitality,id+' cloud damages');
 const cloud=foeClouds.length;Object.assign(p,{x:30});const was=health;for(let i=0;i<300;i++){hurt=0;advanceVolleys(1/60)}assert.equal(health,was);assert.equal(foeClouds.length,0,'cloud dissipates');
}
{
 const e=fire('mine',5,{enemy:{x:0,y:40,z:-8}});assert.equal(foeMines.length,1);const d0=Math.hypot(foeMines[0].x-p.x,foeMines[0].z-p.z);
 for(let i=0;i<60;i++)advanceVolleys(1/60);assert(Math.hypot(foeMines[0].x-p.x,foeMines[0].z-p.z)<d0,'the mine homes in');
 // A shot pops it harmlessly.
 shots=[{x:foeMines[0].x,y:foeMines[0].y,z:foeMines[0].z,dx:0,dy:0,dz:1,t:.4,speed:20}];advanceVolleys(1/60);assert.equal(foeMines.length,0,'a shot pops the mine');assert.equal(health,vitality);shots=[];
 fire('mine',5,{enemy:{x:0,y:40,z:-3}});for(let i=0;i<300&&foeMines.length;i++){hurt=0;advanceVolleys(1/60)}
 assert(health<vitality,'an unpopped mine bursts on Sola');
}
{
 const e=fire('sonic',7,{enemy:{x:0,y:40,z:-4}});assert.equal(health,vitality-strikeDamage(e));assert(stamina<100,'sonic drains stamina');assert.equal(foeFx.length,1);
 fire('sonic',7,{enemy:{x:0,y:40,z:-4}});Object.assign(p,{x:4,y:40,z:-4});const keep=health;
 const f=foeFx[0];foeFx=[];const e2=mk(7,12,{x:0,y:40,z:-4});e2.ax=0;e2.ay=0;e2.az=1;e2.atk=attackKinds.sonic;fireWild(e2,4);assert.equal(health,keep,'outside the cone nothing happens');
 const e3=fire('sonic',7,{enemy:{x:0,y:40,z:-12}});assert.equal(health,vitality,'out of range');
}
{
 let e=fire('tail',12,{enemy:{x:0,y:40,z:-2}});assert.equal(health,vitality-strikeDamage(e));
 e=fire('tail',12,{enemy:{x:0,y:40,z:-6}});assert.equal(health,vitality,'out of the sweep');
 e=fire('spin',13,{enemy:{x:0,y:40,z:-6}});assert(e.spinT>0);let n=0;while(e.spinT>0&&n++<200){hurt=0;advanceFoe(e,1/60,Math.hypot(p.x-e.x,p.y-e.y,p.z-e.z),p.x-e.x,p.y-e.y,p.z-e.z)}
 assert(e.spinHit&&health<vitality,'the spin charge reaches Sola');
 assert(e.spinAng>3,'the body barrel-rolls');
 e=fire('spin',13,{enemy:{x:0,y:40,z:-6}});Object.assign(p,{x:8});n=0;while(e.spinT>0&&n++<200)advanceFoe(e,1/60,9,8,0,6);assert.equal(health,vitality,'sidestepping the spin');
 e=fire('combo',25,{enemy:{x:0,y:40,z:-3}});assert(e.lunge>0&&e.comboLeft===2);
 let lunges=0,was=0;streamOcean();enemies.splice(enemiesAt.length);enemies.push(e);
 for(let i=0;i<130;i++){hurt=1;Object.assign(p,{x:0,y:40,z:0});update(1/60);if(e.lunge>0&&!was)lunges++;was=e.lunge>0?1:0}
 assert.equal(lunges,3,'a bite combo is three lunges, saw '+lunges);
 e=fire('ambush',15,{enemy:{x:0,y:40,z:-5}});assert(e.lunge>0&&e.ay>0,'ambush rises at Sola');
}
// Interrupting an attack clears the multi-step states.
{const e=mk(13,12);e.spinT=.5;e.comboLeft=2;e.flash=0;e.hp=e.maxHp;hit(e,2,0,1);assert.equal(e.spinT,0);assert.equal(e.comboLeft,0);}

// ---------- 5. telegraphs and poses ----------
const polys=[];
let calls=0;
renderer={face(vertices,color,normals,material){calls++;polys.push(vertices)},sphere(){calls++;return true},tube(){calls++;return true},actor(){},sprat(){}};
preferences.motion=false;economy=false;preferences.quality='balanced';
Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:94});
for(const k of kinds){
 const roleId=Number(Object.keys(roleAlt).find(i=>roleAlt[i]===k));
 const e=mk(roleId,12,{x:0,y:20,z:106,homeX:0,homeY:20,homeZ:106});
 Object.assign(e,{angle:Math.PI,swimHeading:Math.PI,ax:0,ay:0,az:-1,atk:attackKinds[k],wind:attackKinds[k].wind*.4,stroke:1,cadence:2,mark:{x:0,y:20,z:100}});
 polys.length=0;calls=0;drawIntent(e);
 assert(calls>0,k+' draws a wind-up tell');assert(polys.every(v=>v.every(q=>q.every(Number.isFinite))),k+' finite tell');
 const pose=attackPose(e);for(const f of ['prep','thrust','flinch','spin','tail','coil','rise'])assert(Number.isFinite(pose[f]),k+' pose '+f);
 polys.length=0;calls=0;drawEnemy(e);assert(calls>5,k+' still draws the body ('+calls+')');assert(polys.every(v=>v.every(q=>q.every(Number.isFinite))),k+' body finite');
 e.wind=0;e.spinT=.4;e.spinAng=1;assert(Number.isFinite(attackPose(e).spin));
}
assert.equal(attackPose({kind:'shark',wind:0,lunge:0,flash:0}).spin,0,'plain enemies have no extra pose');
// Projectiles and clouds render.
foeShots=[{x:0,y:20,z:100,dx:0,dy:0,dz:1,t:1,speed:12,from:{}}];foeGlobs=[{type:'spit',sx:0,sy:20,sz:96,tx:0,ty:20,tz:100,age:.3,T:.9,arc:1,from:{}}];
foeClouds=[{x:0,y:20,z:101,r:1.75,age:1,life:3.4,tick:1,type:'ink',from:{}}];foeMines=[{x:1,y:20,z:101,vx:0,vy:0,vz:0,age:1,life:6,from:{}}];
foeFx=[{kind:'cone',x:0,y:20,z:98,ax:0,ay:0,az:1,age:.2,life:.5,range:7,color:'#b9f1ff'},{kind:'ring',x:0,y:20,z:100,r:2,age:.1,life:.4,color:'#9fe7ff'}];
polys.length=0;calls=0;drawFoeShots();assert(calls>20&&polys.every(v=>v.every(q=>q.every(Number.isFinite))),'foe projectiles render');
resetVolleys();assert.equal(foeShots.length+foeGlobs.length+foeClouds.length+foeMines.length+foeFx.length,0);
resetWild();

// ---------- 6. elites ----------
fresh();
let elite=mk(11,20);elite.elite2=true;tuneEnemy(elite);
const plain=mk(11,20);tuneEnemy(plain);
assert(elite.maxHp>=plain.maxHp*1.7,'an elite is much tougher: '+elite.maxHp+' vs '+plain.maxHp);
assert.equal(wildName(elite),'Elite Sperm whale · Lv 20');assert.equal(wildName(plain),'Sperm whale · Lv 20');
assert(isElite(elite)&&!isElite(plain)&&isElite({kind:'barracuda',elite:true}));
// Placement: independent hashes, deterministic, a meaningful share, no change to the seeded content.
let total=0,elites=0;const ids=[],baselineSafe=[];
for(const seed of [1,42,7241]){
 worldSeed=seed;generateDistrict();reset();
 for(let cx=-6;cx<=14;cx+=2)for(let cz=-4;cz<=30;cz+=3){
  const c=oceanChunk(cx,cz),before=JSON.stringify(c.pack.filter(e=>!String(e.oceanId).startsWith('eco/')).map(e=>({...e,role:e.role&&e.role.id})));
  const eliteBefore=c.pack.filter(e=>e.elite2).length;
  promoteElites(c);promoteElites(c);
  for(const e of c.pack){total++;if(e.elite2){elites++;ids.push(seed+':'+e.oceanId);assert(e.role&&e.rank>=4,'elites are real roles of level 4+')}}
  const again=oceanChunk(cx,cz);promoteElites(again);
  assert.equal(JSON.stringify(c.pack.filter(e=>e.elite2).map(e=>e.oceanId)),JSON.stringify(again.pack.filter(e=>e.elite2).map(e=>e.oceanId)),'elite placement is deterministic');
 }
}
worldSeed=7241;generateDistrict();reset();overlay('play');
assert(elites>=60,'meaningful number of elites: '+elites+' of '+total);assert(elites/total<.22,'but not most enemies: '+(elites/total).toFixed(3));
// Behaviour.
fresh();Object.assign(p,{x:0,y:40,z:0});
elite=mk(11,20,{x:0,y:40,z:-6});elite.elite2=true;tuneEnemy(elite);enemies.splice(enemiesAt.length);enemies.push(elite);
const ally=mk(12,10,{x:2,y:40,z:-6});enemies.push(ally);
// poise: a light hit does not break an elite's wind-up, a heavy one does.
elite.wind=.5;elite.flash=0;hit(elite,1,0,1);assert(elite.wind>0,'light hits do not interrupt an elite');
elite.flash=0;hit(elite,3,0,1);assert.equal(elite.wind,0,'heavy hits stagger it');
// feint: the strike is held back and a second, short wind-up follows aimed at Sola's new position.
elite.hp=elite.maxHp;elite.flash=0;elite.feint=true;elite.wind=.001;elite.atk=null;elite.cool=0;Object.assign(p,{x:3});
fireWild(elite,6);assert(elite.wind>0&&elite.wind<.5&&!elite.feint&&elite.lunge===0,'feint re-winds');assert(elite.ax>0,'the second wind-up re-aims');
Object.assign(p,{x:0});
// dodging a charged shot.
elite.wind=0;elite.lunge=0;elite.sidestep=0;elite.dodgeRest=0;elite.hp=elite.maxHp;
shots=[{x:0,y:40,z:-12,dx:0,dy:0,dz:1,heavy:true,phase:.5,t:.5,speed:28}];
const startX=elite.x;assert(advanceFoe(elite,1/60,6,0,0,6),'sidesteps a charged shot');assert(elite.sidestep>0);
for(let i=0;i<20;i++)advanceFoe(elite,1/60,6,0,0,6);assert(Math.abs(elite.x-startX)>1,'it left the line of fire');
shots=[{x:0,y:40,z:-12,dx:0,dy:0,dz:1,heavy:false,phase:.5,t:.5,speed:23}];elite.x=startX;elite.sidestep=0;elite.dodgeRest=0;assert(!advanceFoe(elite,1/60,6,0,0,6),'ordinary shots are not dodged');shots=[];
// retreat to heal, calling the pack, once.
elite.hp=elite.maxHp*.3;elite.flash=0;elite.wind=0;elite.lunge=0;elite.cool=3;ally.alert=0;ally.cool=3;
assert(advanceFoe(elite,1/60,6,0,0,6)&&elite.retreated&&elite.healT>0,'retreats below 42%');assert(ally.alert>0&&ally.cool<1,'the pack is called');
const lowHp=elite.hp;let guard=0;while(elite.healT>0&&guard++<400)advanceFoe(elite,1/60,6,0,0,6);
assert(elite.hp>lowHp+elite.maxHp*.25,'it heals about a third while away');
elite.hp=elite.maxHp*.2;elite.flash=0;assert(!advanceFoe(elite,1/60,6,0,0,6)||!(elite.healT>0),'only one retreat');
// rewards
fresh();enemies.splice(enemiesAt.length);const loot=mk(11,20);loot.elite2=true;loot.hp=0;enemies.push(loot);
const pe=pearls,xe=xp;eliteReward(loot);assert(pearls>pe&&xp>xe,'elites pay pearls and xp');assert(healthDrops.some(h=>Math.hypot(h.x-loot.x,h.z-loot.z)<2),'and drop a heart');
resetWild();

// ---------- 7. blood ----------
preferences.blood=true;preferences.motion=false;resetGore();
const target=mk(12,10,{x:0,y:20,z:106});target.hp=target.maxHp;
bleedHit(target,2,1,0,0);const hitPuffs=bloodPuffs.length;assert(hitPuffs>=4,'a hit bleeds: '+hitPuffs);
resetGore();target.hp=0;bleedHit(target,2,1,0,0);const killPuffs=bloodPuffs.length;assert(killPuffs>hitPuffs*2,'a kill is a bigger plume: '+killPuffs+' vs '+hitPuffs);
assert(bloodPuffs.every(b=>['#7d0f1c','#a8192b','#5c0a16'].includes(b.color)),'dark red');
resetGore();preferences.motion=true;bleedHit(target,2,1,0,0);const calmPuffs=bloodPuffs.length;assert(calmPuffs<killPuffs&&calmPuffs>0,'reduced motion softens it: '+calmPuffs);
resetGore();preferences.blood=false;bleedHit(target,2,1,0,0);bleedSelf(2);assert.equal(bloodPuffs.length,0,'blood can be switched off');
preferences.blood=true;preferences.motion=false;
// octopuses bleed blue
resetGore();const squid=mk(21,10,{x:0,y:20,z:106});squid.hp=squid.maxHp;bleedHit(squid,1,1,0,0);assert(bloodPuffs.every(b=>b.color[1]!=='7'),'ichor is not red');
// wounded foes trail a wisp, healthy ones do not.
resetGore();enemies.splice(enemiesAt.length);const wounded=mk(12,10,{x:0,y:20,z:104}),healthy=mk(12,10,{x:3,y:20,z:104});wounded.hp=wounded.maxHp*.3;enemies.push(wounded,healthy);Object.assign(p,{x:0,y:20,z:100});
for(let i=0;i<90;i++)advanceGore(1/30);assert(bloodPuffs.length>0,'a wounded foe leaves a trail');
assert(bloodPuffs.every(b=>Math.abs(b.x-wounded.x)<4),'only the wounded one bleeds');
resetGore();healthy.hp=healthy.maxHp;wounded.hp=wounded.maxHp;for(let i=0;i<60;i++)advanceGore(1/30);assert.equal(bloodPuffs.length,0);
// puffs dissipate and the pool is capped.
resetGore();for(let i=0;i<40;i++)bleed(0,20,100,10);assert(bloodPuffs.length<=bloodCap,'capped');
for(let i=0;i<400;i++)advanceGore(1/30);assert.equal(bloodPuffs.length,0,'blood dissipates in the water');
// Rendering.
bleedHit(target,3,1,0,0);polys.length=0;drawGore();assert(polys.length>0&&polys.every(v=>v.every(q=>q.every(Number.isFinite))),'blood renders');
// Sola: only combat damage bleeds.
resetGore();fresh();combatHurtAt=-9;damage('drowning',1);bleedSelf(1);assert.equal(bloodPuffs.length,0,'drowning is not bloody');
fresh();hurt=0;damage('combat',2);bleedSelf(2);assert(bloodPuffs.length>=6,'a wound sprays');
// hit() wires it.
resetGore();enemies.splice(enemiesAt.length);const victim=mk(12,5,{x:1,y:40,z:2});victim.hp=victim.maxHp=40;enemies.push(victim);hit(victim,1,1,0);assert(bloodPuffs.length>0,'hit() bleeds');

// ---------- 8. a long encounter with an elite pack on every difficulty ----------
worldSeed=7241;generateDistrict();reset();overlay('play');
let target2=null;
for(let cx=-6;cx<=14&&!target2;cx++)for(let cz=-4;cz<=30&&!target2;cz++){
 const c=oceanChunk(cx,cz);promoteElites(c);
 const e=c.pack.find(q=>q.elite2&&q.y<seaLevel-8);if(e)target2={id:e.oceanId,x:e.x,y:e.y,z:e.z};
}
assert(target2,'an elite exists in the sample area');
const maxByLevel={};
for(const id of ['easy','medium','hard']){
 setDifficulty(id);reset();overlay('play');hurt=0;
 Object.assign(p,{x:target2.x,y:target2.y,z:target2.z-9,vx:0,vy:0,vz:0});oceanCenter='';streamOcean();
 const found=enemies.find(q=>q.oceanId===target2.id);assert(found&&found.elite2,'elite streams in on '+id);maxByLevel[id]=found.maxHp;
 let hits=0;
 for(let f=0;f<1200;f++){
  if(f%90===0){health=vitality;found.hp=Math.max(found.hp,found.maxHp*.5)}
  update(1/30);
  if(!(f%7)){hit(found,1,0,1);hits++}
  for(const q of enemies)if(q.hp)assert([q.x,q.y,q.z,q.hp].every(Number.isFinite),'finite enemy on '+id);
  assert(Number.isFinite(health)&&health>=0&&health<=vitality);
 }
 assert(hits>100);
}
assert(maxByLevel.easy<=maxByLevel.medium&&maxByLevel.medium<=maxByLevel.hard&&maxByLevel.easy<maxByLevel.hard,'elite hp by difficulty '+JSON.stringify(maxByLevel));
setDifficulty('medium');reset();

// ---------- hunt on hit: a foe struck from afar notices Sola and swims straight at her at full speed ----------
{
 overlay('play');xp=levelThresholds.at(-1);vitality=health=6+level()-1;fresh();
 const free=(x,y,z)=>!blocked(x,z,.52,y);
 let spot=null;for(let z=0;z>-400&&!spot;z-=8)for(let x=-200;x<=200&&!spot;x+=8){const y=bottomAt(x,z)+14;if(y<seaLevel-6&&[0,-10,-20,-30,-40].every(dz=>free(x,y,z+dz)))spot={x,y,z}}
 assert(spot,'open water for the hunt test');
 for(const q of enemies)if(q.hp)q.x+=5000;
 Object.assign(p,{x:spot.x,y:spot.y,z:spot.z});streamOcean();
 const h=mk(12,12,{x:spot.x,y:spot.y,z:spot.z-40,homeX:spot.x,homeY:spot.y,homeZ:spot.z-40});
 h.hp=h.maxHp=40;h.spawnChecked=true;const home=[...oceanChunks.values()][0];home.pack.push(h);enemies.push(h);
 const gap=()=>Math.hypot(h.x-p.x,h.y-p.y,h.z-p.z);
 for(let i=0;i<60;i++)update(1/30);
 assert(gap()>38,'an unhurt foe 40 units away ignores Sola: '+gap());
 hit(h,1,0,-1);assert(h.hunt>0,'a hit starts the hunt');
 const before=gap();for(let i=0;i<30;i++){p.vx=p.vy=p.vz=0;Object.assign(p,{x:spot.x,y:spot.y,z:spot.z});update(1/30)}
 assert(before-gap()>4,'it closes in at full speed: '+before.toFixed(1)+' -> '+gap().toFixed(1));
 for(let i=0;i<240&&gap()>h.role.range+2;i++){Object.assign(p,{x:spot.x,y:spot.y,z:spot.z});update(1/30)}
 assert(gap()<h.role.range+2.5,'it reaches striking range: '+gap().toFixed(1));
 const calm=mk(12,1,{x:spot.x,y:spot.y,z:spot.z-30,peaceful:true});provokeHunt(calm);assert(!(calm.hunt>0),'peaceful creatures never hunt');
 // Damage numbers pop over the struck foe and are optional (Settings › Damage numbers).
 assert.notEqual(preferences.damageNumbers,true,'damage numbers are off by default');
 damagePops.length=0;h.flash=0;assert.equal((hit(h,1,0,-1),damagePops.length),0,'no numbers by default');
 preferences.damageNumbers=true;h.flash=0;h.hp=h.maxHp;hit(h,1,0,-1);
 assert(damagePops.length===1&&Number(damagePops[0].text)>0,'a hit pops a damage number');
 preferences.damageNumbers=false;h.flash=0;hit(h,1,0,-1);assert.equal(damagePops.length,1,'no damage numbers when switched off');
 damagePops.length=0;
 assert(/id="damageNumbers"/.test(html),'damage numbers toggle in settings');
 assert.equal(foeLevelInk(5),'#ff5a4a');assert.equal(foeLevelInk(0),'#e6f4ef');
 home.pack.splice(home.pack.indexOf(h),1);if(enemies.includes(h))enemies.splice(enemies.indexOf(h),1);
}
})()`,sandbox);
console.log('Passed enemies: difficulty tables, level-scaled damage and hp, elite placement and brain, nine new attack kinds with tells, blood');
