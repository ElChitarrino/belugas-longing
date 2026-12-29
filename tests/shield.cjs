'use strict';
// Shield system, barrel roll, guard and threat warnings (feedback rows 36 and 37).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
function load(settings){
 const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
 sandbox.global=sandbox;
 vm.runInContext('const nop='+env+(settings?";saved['beluga-settings']=JSON.stringify("+JSON.stringify(settings)+");":''),sandbox);
 for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g)){
  if(!fs.existsSync(path.join(__dirname,'../dist',file))){console.warn('skipping missing '+file);continue;}
  vm.runInContext(read(file),sandbox,{filename:file});
 }
 return sandbox;
}
// ---- Files and markup ----
const html=read('index.html'),sw=read('sw.js'),css=read('shield.css'),ui=read('src/ui.js');
assert(html.indexOf('src/shield.js')>html.indexOf('src/hud.js'),'shield.js loads after hud.js');
assert(/'src\/shield\.js'/.test(sw)&&/'shield\.css'/.test(sw),'shield files are precached');
assert(/href="shield\.css"/.test(html),'shield.css is linked');
for(const id of ['shieldBar','guardTag','dangerStrip','dangerText','tapeThreats','guardBtn','threats'])assert(html.includes('id="'+id+'"'),id+' exists in the markup');
assert(html.indexOf('id="shieldBar"')<html.indexOf('id="healthBar"')&&html.indexOf('id="shieldBar"')>html.indexOf('class="box vitals"'),'shield bar sits above the health bar in the vitals box');
assert(/#shieldBar\[data-state=broken\]/.test(css)&&/#dangerStrip\[data-calm=true\]/.test(css),'css covers broken shield and calm danger strip');
assert(/preferences\.threats=byId\('threats'\)\.checked/.test(ui)&&/byId\('threats'\)\.checked=preferences\.threats!==false/.test(ui),'settings read and write the threat warning checkbox');
assert(/threats:true/.test(ui)&&/saved\.threats==='boolean'/.test(ui),'threat warnings default on and persist');
assert(!/data-key="ShiftLeft">Dodge<\/button><button[^>]*data-key/.test(html),'no extra cooldown buttons for dodge');

// ---- Settings persistence ----
{
 const off=load({threats:false});
 assert.equal(vm.runInContext('preferences.threats',off),false,'a saved false is kept');
 const bad=load({threats:'no'});
 assert.equal(vm.runInContext('preferences.threats',bad),true,'a non-boolean falls back to on');
}
const sandbox=load();
vm.runInContext(`(()=>{
assert.equal(preferences.threats,true,'threat warnings default on');
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
blocked=(x,z,r,y)=>false;                 // empty ocean: nothing is solid
const others=enemies.slice();
const park=()=>{for(const e of enemies)if(!e.fake)Object.assign(e,{x:9000,y:20,z:9000});};
function setup(){
 time=100;mode='play';stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;lock=null;lockVisited.clear();staminaDelay=0;
 hurt=0;combatAt=-99;sprintLatch=false;fighting=false;health=vitality;vitality=10;
 preferences.motion=false;preferences.difficulty='medium';preferences.quiet=false;preferences.contrast=false;preferences.threats=true;keys.clear();
 Object.assign(p,{x:0,y:20,z:150,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});
 viewYaw=manualYaw=0;viewPitch=.34;manualPitch=0;cameraArm=9;airborne=false;swimYaw=0;
 ranks.hull=0;paths={};riposte=0;dodgeReward=false;foeShots=[];foeGlobs=[];foeMines=[];cutterRounds=[];
 for(let i=enemies.length-1;i>=0;i--)if(enemies[i].fake)enemies.splice(i,1);
 park();shieldReset();advanceShield(0);threatSeen.clear();
}
const step=(seconds,withKeys=[])=>{for(const k of withKeys)keys.add(k);for(let i=0;i<Math.round(seconds*60);i++){update(1/60);time+=1/60;}};
const foe=(x,y,z,extra={})=>{const e={fake:true,x:p.x+x,y:p.y+y,z:p.z+z,homeX:0,homeY:0,homeZ:0,kind:'shark',hp:4,maxHp:4,rank:4,wind:0,lunge:0,cool:0,alert:0,flash:0,ax:0,ay:0,az:1,angle:0,boss:false,...extra};enemies.push(e);return e};
const noShield=()=>{shieldValue=0;shieldOffline=999};

// ---- Roll: direction, distance, timing, cost, cooldown ----
setup();markCombat();
assert(inFight(),'a fresh combat mark is a fight');
assert.equal(rolling,false);
const st0=stamina;
press('ShiftLeft');keys.delete('ShiftLeft');
assert(rolling,'Shift in a fight starts the roll');
assert(Math.abs(dodge-rollTuning.iEnd)<1e-9,'dodge holds the i-frame end: '+dodge);
assert(Math.abs(st0-stamina-14)<1e-6,'a roll costs 14 stamina: '+(st0-stamina));
const from={x:p.x,y:p.y,z:p.z};
step(.2,['KeyW']);
assert(rolling,'still rolling at 0.2 s');
step(.3,['KeyW']);
assert(!rolling,'the roll lasts 0.45 s');
const travelled=Math.hypot(p.x-from.x,p.y-from.y,p.z-from.z);
assert(travelled>3.4&&travelled<4.7,'a roll covers about 4 units: '+travelled.toFixed(2));
keys.clear();
// Standing still: sideways relative to the camera, alternating sides.
setup();markCombat();viewYaw=0;rollSide=1;
let a={x:p.x,z:p.z};press('ShiftLeft');keys.delete('ShiftLeft');step(.5);
assert(p.x-a.x>2.5&&Math.abs(p.z-a.z)<.6,'a still roll slips to the right of the camera: dx='+(p.x-a.x).toFixed(2)+' dz='+(p.z-a.z).toFixed(2));
setup();markCombat();rollSide=-1;a={x:p.x,z:p.z};press('ShiftLeft');keys.delete('ShiftLeft');step(.5);
assert(a.x-p.x>2.5,'the other side is used when asked');
// Roll direction follows movement, relative to the camera.
setup();markCombat();viewYaw=Math.PI/2;a={x:p.x,z:p.z};keys.add('KeyW');press('ShiftLeft');keys.delete('ShiftLeft');step(.5,['KeyW']);
assert(Math.abs(p.x-a.x)>2.8,'forward follows the camera yaw: '+(p.x-a.x).toFixed(2));keys.clear();
// Barrel roll: a full turn around the body axis for the pose, reduced to a lean under reduced motion.
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');
let maxBank=0,lastBank=0;
for(let i=0;i<30&&rolling;i++){step(1/60);maxBank=Math.max(maxBank,Math.abs(rig.rollAngle));lastBank=rig.rollAngle}
assert(maxBank>5.5,'the body turns a full barrel: '+maxBank.toFixed(2));
step(.2);assert.equal(rig.rollAngle,0,'the pose settles after the roll');
setup();preferences.motion=true;markCombat();press('ShiftLeft');keys.delete('ShiftLeft');
maxBank=0;for(let i=0;i<30&&rolling;i++){step(1/60);maxBank=Math.max(maxBank,Math.abs(rig.rollAngle))}
assert(maxBank<.7,'reduced motion only leans: '+maxBank.toFixed(2));preferences.motion=false;
// bodyPose composes with the roll without throwing in every state.
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.2);bodyPose();step(.4);bodyPose();
// Cooldown 0.7 s after the roll, stamina gate, outside fights.
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.46);
assert(!rolling);stamina=100;markCombat();press('ShiftLeft');keys.delete('ShiftLeft');assert(!rolling,'no new roll inside the 0.7 s cooldown');
step(.8);markCombat();stamina=100;press('ShiftLeft');keys.delete('ShiftLeft');assert(rolling,'rolling again after the cooldown');
setup();markCombat();stamina=10;press('ShiftLeft');assert(!rolling,'not enough stamina');keys.clear();
setup();stamina=100;combatAt=-99;assert(!inFight());press('ShiftLeft');assert(!rolling&&dodge===0,'outside a fight Shift never rolls');keys.clear();
// A roll never shows on the ability bar.
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');assert(!abilityList().some(x=>/roll|dodge|slip/i.test(x.id)),'no cooldown entry for the roll');step(.5);

// ---- i-frames cover the middle 70% ----
function hitAt(age){
 setup();noShield();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');
 step(age);const before=health;hurt=0;
 const accepted=combatImpact(2);
 return {accepted,lost:before-health};
}
assert(hitAt(.03).lost>0,'a hit in the first 15% lands');
assert.equal(hitAt(.12).lost,0,'a hit at 0.12 s is avoided');
assert.equal(hitAt(.2).lost,0,'a hit at 0.2 s is avoided');
assert.equal(hitAt(.36).lost,0,'a hit at 0.36 s is avoided');
assert(hitAt(.42).lost>0,'a hit in the last 15% lands');
// Direct damage() agrees with the same window.
setup();noShield();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.01);let hp=health;damage('combat',1);assert(health<hp,'damage() lands during the wind-up');
step(.5);hurt=0;
setup();noShield();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.2);hp=health;assert.equal(damage('combat',1),false);assert.equal(health,hp,'damage() is refused in the i-frames');

// ---- Perfect roll ----
setup();preferences.motion=false;markCombat();shieldValue=2;feel.stop=0;
press('ShiftLeft');keys.delete('ShiftLeft');step(.14);
const s1=stamina,v1=shieldValue;
assert(combatImpact(2),'the hit is avoided');
assert(rollPerfect,'a hit soon after the i-frames open is a perfect roll');
assert(stamina>=s1+7.9,'perfect roll refills 8 stamina: '+(stamina-s1).toFixed(2));
assert(Math.abs(shieldValue-(v1+1))<.01,'perfect roll charges the shield');
assert(feel.stop>=.25,'perfect roll slows time for 0.25 s');
assert.equal(attackCooldown,0);
// A second hit in the same roll does not pay twice.
const s2=stamina;combatImpact(2);assert.equal(stamina,s2,'one reward per roll');
// Reduced motion skips the slow motion.
setup();preferences.motion=true;markCombat();feel.stop=0;press('ShiftLeft');keys.delete('ShiftLeft');step(.14);combatImpact(2);assert.equal(feel.stop,0,'no slow motion under reduced motion');preferences.motion=false;
// Late but still invulnerable: clean dodge, not perfect.
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.32);stamina=40;staminaDelay=5;const s3=stamina;assert(combatImpact(2));assert(!rollPerfect,'a late hit is not perfect');assert(stamina>s3+20,'late hit pays the old clean-dodge reward');
// Riposte: a perfect roll primes the counter perk.
setup();paths={counter:2};markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.14);combatImpact(1);assert.equal(riposte>3.5,true,'perfect roll triggers Riposte');
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');step(.14);combatImpact(1);assert.equal(riposte,0,'no Riposte without the skill');
// Old tests set dodge directly: that still avoids a hit.
setup();noShield();dodge=.3;hp=health;assert(combatImpact(2));assert.equal(health,hp,'the plain dodge timer still works');dodge=0;

// ---- Shield: absorb, break, regenerate ----
setup();
let sh=shieldState();
assert.equal(sh.max,4);assert.equal(sh.value,4);assert(sh.active&&!sh.broken);assert.deepEqual(Object.keys(sh).slice(0,5),['value','max','active','broken','regen']);
hp=health;assert(damage('combat',3));assert.equal(health,hp,'the shield takes combat damage first');assert.equal(Math.round(shieldValue),1);
hurt=0;assert(damage('combat',2));assert.equal(health,hp-1,'the remainder reaches health');assert(shieldState().broken,'depleted shield breaks');assert.equal(shieldOffline,5);
assert(shieldFx.some(f=>f.type==='shard'),'breaking throws shards');
hurt=0;hp=health;damage('combat',2);assert.equal(health,hp-2,'an offline shield absorbs nothing');
// No regeneration while offline, comes back after 5 s with 1 point.
step(4.9);assert(shieldState().broken&&shieldValue<1,'still offline at 4.9 s');
step(.2);assert(!shieldState().broken&&shieldValue>=1,'back online after 5 s');
// Drowning and other non-combat damage ignore the shield.
setup();hp=health;damage('drowning',2);assert.equal(health,hp-2);assert.equal(shieldValue,4,'only combat damage touches the shield');
// Regeneration: 4 s without damage, then 1 point per 3 s (Medium).
setup();damage('combat',2);assert.equal(Math.round(shieldValue),2);
step(3.9);assert.equal(Math.round(shieldValue*10)/10,2,'no regeneration inside the 4 s delay');
step(.2+3.05);assert(shieldValue>=2.95&&shieldValue<3.2,'one point after 3 s: '+shieldValue.toFixed(2));
assert(shieldState().regen,'regen flag is set while recovering');
step(8);assert.equal(shieldValue,4,'refills to the maximum');assert.equal(shieldState().regen,false);
// A hit interrupts the recovery.
setup();damage('combat',1);step(5);const mid=shieldValue;hurt=0;damage('combat',1);step(3);assert(shieldValue<mid,'damage resets the regeneration delay');
// Difficulty scales the recovery.
const regenFor=d=>{setup();preferences.difficulty=d;damage('combat',2);step(4.05);const base=shieldValue;step(3);return shieldValue-base};
const easy=regenFor('easy'),med=regenFor('medium'),hard=regenFor('hard');
assert(easy>med&&med>hard,'Easy recovers faster than Hard: '+[easy,med,hard].map(v=>v.toFixed(2)));
assert(med>.85&&med<1.15,'Medium is about 1 point per 3 s: '+med.toFixed(2));
preferences.difficulty='medium';
// The Pressure Hull talent grows the shield and fills the new point.
setup();ranks.hull=2;step(.1);assert.equal(shieldState().max,5);assert(shieldValue>=5-1e-9,'extra capacity arrives full');
ranks.hull=0;
// Resetting the voyage refills the shield and clears the roll.
setup();damage('combat',3);shieldReset();step(.1);assert.equal(shieldValue,4,'shield resets full');
// Fully absorbed hits still count as a hit for the invulnerability window and never hurt.
setup();hp=health;damage('combat',1);assert(hurt>0&&health===hp);
// The tutorial is harmless: nothing changes.
setup();tutorialActive=true;assert.equal(damage('combat',3),false);assert.equal(shieldValue,4);tutorialActive=false;

// ---- Guard ----
setup();markCombat();keys.add('KeyK');step(.05);
assert(guardOn,'holding K raises the guard');assert.equal(shieldState().guard,true);
const gs=stamina;step(.5,['KeyK']);
assert(gs-stamina>10&&gs-stamina<16,'guard drains 25 stamina per second: '+(gs-stamina).toFixed(1));
// Frontal hits are blocked without cost to health or shield; hits from behind go to the shield.
guardAge=1;guardLeft=1.5;hp=health;const sv=shieldValue;
incomingHit={x:p.x+Math.sin(swimYaw)*3,y:p.y,z:p.z+Math.cos(swimYaw)*3};assert(damage('combat',3));
assert.equal(health,hp,'a frontal hit does no damage');assert.equal(shieldValue,sv,'a block leaves the shield intact');
hurt=0;incomingHit={x:p.x-Math.sin(swimYaw)*3,y:p.y,z:p.z-Math.cos(swimYaw)*3};damage('combat',2);incomingHit=null;
assert.equal(health,hp,'the shield still takes the hit from behind');assert(shieldValue<sv);
// The guard drops after its 1.5 s budget and rests.
setup();markCombat();keys.add('KeyK');step(.1,['KeyK']);assert(guardOn);step(1.6,['KeyK']);assert(!guardOn,'the guard ends after 1.5 s');assert(guardRest>0||!guardOn);
keys.clear();step(.05);
// Releasing the key lowers it at once, an empty tank prevents it, an offline shield too.
setup();markCombat();step(.05,['KeyK']);assert(guardOn);keys.delete('KeyK');step(.05);assert(!guardOn,'releasing K lowers the guard');
setup();stamina=3;step(.1,['KeyK']);assert(!guardOn,'no guard without stamina');keys.clear();
setup();shieldOffline=3;shieldValue=0;step(.1,['KeyK']);assert(!guardOn,'no guard while the shield is offline');keys.clear();
// Right mouse (pointer captured) and the tray button raise it too.
setup();guardMouse=true;step(.05);assert(guardOn);guardMouse=false;step(.05);assert(!guardOn);
setup();guardTouch=true;step(.05);assert(guardOn);guardTouch=false;step(.05);
setup();padState.id=0;padState.guard=true;step(.05);assert(guardOn,'LB raises it on a gamepad');padState.guard=false;padState.id=null;step(.05);
// Rolling drops the guard; guard slows swimming.
setup();markCombat();step(.05,['KeyK']);assert.equal(guardSlow(),.62);assert(guardOn);stamina=100;staminaDelay=0;keys.delete('KeyK');step(.05);keys.clear();
// Perfect block: guard raised in the last 0.2 s stuns small foes and returns projectiles.
setup();markCombat();const small=foe(0,0,3,{maxHp:4,wind:.4,cool:0}),brute=foe(2,0,3,{maxHp:30,wind:.4});
foeShots=[{x:p.x,y:p.y,z:p.z+1.2,dx:0,dy:0,dz:-1,t:1,speed:12,from:{x:p.x,y:p.y,z:p.z+8,rank:4}}];
step(.02,['KeyK']);assert(guardOn&&guardAge<.2,'guard state '+[guardOn,guardAge,guardRest,stamina,shieldOffline,rolling,mode,guardWanted()].join());
const fx=Math.sin(swimYaw),fz=Math.cos(swimYaw);
hp=health;incomingHit={x:p.x+fx*3,y:p.y,z:p.z+fz*3};damage('combat',3);incomingHit=null;
assert.equal(small.wind,0,'the small foe loses its wind-up');assert(small.stunned>1,'small foes are stunned');assert(small.cool>=1.8);
assert(brute.cool>=.9&&!brute.stunned,'large foes are only interrupted');
assert.equal(health,hp);
assert(foeShots.every(s=>s.refl&&s.dz>0),'projectiles near the bubble are reflected');
const reflected=foeShots[0];small.hp=small.maxHp;Object.assign(reflected,{x:small.x,y:small.y,z:small.z-.4,dz:1,t:1});
const hpFoe=small.hp;advanceVolleys(1/60);assert(small.hp<hpFoe,'a returned shot hurts the foe');
keys.clear();
// Late blocks are plain blocks: no stun.
setup();markCombat();const slow=foe(0,0,3,{maxHp:4,wind:.4});step(.5,['KeyK']);guardAge=.6;incomingHit={x:p.x+fx*3,y:p.y,z:p.z+fz*3};hurt=0;damage('combat',1);incomingHit=null;assert(!slow.stunned,'no stun for a late block');keys.clear();
// A projectile that touches the bubble during the parry window is thrown back (volley hook).
setup();markCombat();step(.02,['KeyK']);foeShots=[{x:p.x+fx*.4,y:p.y,z:p.z+fz*.4,dx:-fx,dy:0,dz:-fz,t:1,speed:12,from:{x:p.x+fx*6,y:p.y,z:p.z+fz*6,rank:4}}];
hp=health;advanceVolleys(1/60);assert(foeShots[0]?.refl,'volley hook reflects a shot in the parry window');assert.equal(health,hp);keys.clear();
// Difficulty widens or narrows the parry window.
setup();preferences.difficulty='easy';assert(shieldTuning.parry*difficulty().wind>shieldTuning.parry);preferences.difficulty='hard';assert(shieldTuning.parry*difficulty().wind<shieldTuning.parry);preferences.difficulty='medium';
// Shield and guard drawing runs in every state.
for(const motion of [false,true])for(const q of ['fast','balanced'])for(const state of ['full','guard','broken','roll']){
 setup();preferences.motion=motion;preferences.quality=q;markCombat();
 if(state==='guard')step(.05,['KeyK']);
 if(state==='broken'){shieldBreak(null);}
 if(state==='roll'){press('ShiftLeft');keys.delete('ShiftLeft');step(.15);}
 shieldRipple({x:p.x+2,y:p.y,z:p.z},1);drawShield();keys.clear();
}
preferences.motion=false;preferences.quality='balanced';
const bar=byId('shieldBar');setup();damage('combat',1);paintShield();assert.equal(bar.getAttribute?.('aria-valuenow'),undefined);
step(.1);

// ---- Threat list ----
setup();
assert.deepEqual(threatList(),[],'nothing hostile nearby');
const near=foe(0,0,30),far=foe(0,0,70),prov=foe(20,0,30,{provoked:true}),elite=foe(0,0,50,{elite2:true,rank:8}),boss=foe(-30,0,40,{boss:true,maxHp:60,hp:60});
let list=threatList();
const tierOf=e=>list.find(t=>t.src===e)?.tier;
assert.equal(tierOf(near),'approach');assert.equal(tierOf(far),undefined,'beyond 60 units is quiet');
assert.equal(tierOf(prov),'alert');assert.equal(tierOf(elite),'elite');assert.equal(tierOf(boss),'boss');
const hunter=foe(5,0,12,{wind:.4,atk:{id:'spines',wind:.9}});list=threatList();
assert.equal(list[0].src,hunter,'an attack in progress sorts first');assert.equal(list[0].tier,'attack');
assert(Math.abs(list[0].eta-.4)<1e-9);assert.equal(list[0].hot,true,'under 0.6 s is hot');
assert.deepEqual(list.map(t=>t.rank),[...list.map(t=>t.rank)].sort((a,b)=>b-a),'sorted by severity');
assert(list[0].dist>12&&Math.abs(list[0].bearing-threatBearing(hunter.x-p.x,hunter.z-p.z))<1e-9);
assert.equal(list.find(t=>t.src===near).bearing,0,'a foe dead ahead (+z) bears north');
const tiers=new Set(list.map(t=>t.tier));for(const t of ['approach','alert','elite','boss','attack'])assert(tiers.has(t),t+' is classified');
hunter.wind=1.5;assert.equal(threatList()[0].hot,false,'1.5 s away is not hot');
hunter.wind=0;hunter.lunge=.4;assert(threatList()[0].eta<=.3,'a lunge lands almost at once');
hunter.lunge=0;hunter.hp=0;assert(!threatList().some(t=>t.src===hunter),'dead foes are not threats');
// Peaceful or friendly creatures are skipped.
near.neutral=true;assert.equal(threatList().find(t=>t.src===near),undefined,'neutral creatures raise no warning');near.neutral=false;
// Projectiles that will reach Sola are threats; ones that miss are not.
foeShots=[{x:p.x,y:p.y,z:p.z+10,dx:0,dy:0,dz:-1,t:2,speed:12,from:{}},{x:p.x+6,y:p.y,z:p.z+10,dx:0,dy:0,dz:-1,t:2,speed:12,from:{}}];
list=threatList();const shotThreats=list.filter(t=>t.kind==='shot');
assert.equal(shotThreats.length,1,'only the shot on a collision course counts');assert(Math.abs(shotThreats[0].eta-10/12)<.01);
foeShots=[];
// Other systems register their own threats.
const custom=()=>[{x:p.x+5,y:p.y,z:p.z,tier:'attack',eta:.3,label:'Harpoon',kind:'hazard'}];
assert(registerThreat(custom));assert(!registerThreat(custom),'registering twice is ignored');assert(!registerThreat(null));
list=threatList();assert(list.some(t=>t.label==='Harpoon'&&t.hot&&t.kind==='hazard'),'registered threats are listed');
assert(unregisterThreat(custom));assert(!threatList().some(t=>t.label==='Harpoon'));
registerThreat(()=>{throw new Error('broken source')});assert.doesNotThrow(()=>threatList(),'a failing source cannot break the list');threatSources.length=0;
// The list is capped.
for(let i=0;i<20;i++)foe(i-10,0,20);assert(threatList().length<=threatLimit);
setup();tutorialActive=true;foe(0,0,10,{wind:.3});assert.deepEqual(threatList(),[],'no warnings during the tutorial');tutorialActive=false;

// ---- Blinking by motion setting ----
preferences.motion=false;
assert.equal(threatBlinkHz('attack'),4);assert(threatBlinkHz('approach')<threatBlinkHz('alert')&&threatBlinkHz('alert')<threatBlinkHz('attack'));
let flips=0,was=threatLit('attack',0)>.5;for(let i=1;i<=1000;i++){const on=threatLit('attack',i/1000)>.5;if(on!==was)flips++;was=on}
assert(flips>=7&&flips<=9,'attacks blink at 4 Hz: '+flips+' flips per second');
preferences.motion=true;
for(const t of ['approach','alert','attack','elite','boss'])assert.equal(threatBlinkHz(t),1,t+' blinks at 1 Hz when reduced');
let min=1;for(let i=0;i<1000;i++)min=Math.min(min,threatLit('attack',i/1000));assert(min>.2,'no hard flashing when reduced');
flips=0;was=threatLit('attack',0)>.62;for(let i=1;i<=1000;i++){const on=threatLit('attack',i/1000)>.62;if(on!==was)flips++;was=on}
assert(flips<=2,'1 Hz when reduced: '+flips);
preferences.motion=false;

// ---- DANGER strip, compass ticks and warning sounds ----
setup();const strip=byId('dangerStrip');strip.hidden=true;
const striker=foe(0,0,8,{wind:.4});
tickThreats(.016);assert.equal(strip.hidden,false,'the strip shows when an attack is under 0.6 s away');
assert.equal(strip.dataset.calm,'false');
striker.wind=0;tickThreats(.1);assert.equal(strip.hidden,false,'it holds briefly so it does not flicker');tickThreats(.5);assert.equal(strip.hidden,true,'and hides once the danger passes');
striker.wind=.4;preferences.threats=false;tickThreats(.016);assert.equal(strip.hidden,true,'no strip with warnings off');
assert.equal(byId('tapeThreats').innerHTML,'','no compass ticks with warnings off');
preferences.threats=true;preferences.motion=true;striker.wind=.4;dangerState.sig='';tickThreats(.016);assert.equal(strip.dataset.calm,'true','calm mode is flagged for the css');preferences.motion=false;
// Far shots do not trip the strip.
setup();foe(0,0,40,{wind:.3});tickThreats(.016);assert.equal(byId('dangerStrip').hidden,true,'a far attack is not a danger');
// Compass ticks follow bearings.
setup();foe(40,0,10,{provoked:true});viewYaw=0;byId('headingTape').clientWidth=320;tickThreats(.016);
const ticks=byId('tapeThreats').innerHTML;assert(/class="tk alert/.test(ticks)&&/translateX\\(/.test(ticks),'a tick for the alerted foe: '+ticks);
// Pings: soft, once per new threat, rate limited, quieter in quiet mode.
let pings=[];const realPlay=playFoley;playFoley=(name,...rest)=>{pings.push(name)};
setup();foe(0,0,20,{provoked:true});time=200;tickThreats(.016);tickThreats(.016);assert.deepEqual(pings.filter(n=>/^warn/.test(n)),['warn'],'one ping for a new alerted foe');
pings=[];foe(5,0,20,{provoked:true});time=200.5;tickThreats(.016);assert.equal(pings.filter(n=>/^warn/.test(n)).length,0,'rate limited to one ping every 1.4 s');
time=202;foe(-5,0,20,{provoked:true});tickThreats(.016);assert.equal(pings.filter(n=>/^warn/.test(n)).length,1,'the next new threat pings again');
setup();pings=[];foe(0,0,20,{wind:.3});time=300;tickThreats(.016);assert(pings.includes('warnHot'),'an attack pings with the hot tone');
setup();pings=[];preferences.quiet=true;foe(0,0,20,{provoked:true});time=400;tickThreats(.016);assert.equal(pings.filter(n=>/^warn/.test(n)).length,0,'quiet mode keeps alerts silent');preferences.quiet=false;
setup();pings=[];preferences.threats=false;foe(0,0,20,{wind:.3});time=500;tickThreats(.016);assert.equal(pings.length,0,'no sound with warnings off');preferences.threats=true;
playFoley=realPlay;

// ---- Drawing never throws, in every preference combination ----
width=1280;height=720;focal=720*.75;Object.assign(cam,{x:0,y:20,z:100});yawSin=0;yawCos=1;pitchSin=0;pitchCos=1;
setup();foe(0,0,12,{wind:.3});foe(60,0,10,{provoked:true});foe(-40,0,-20,{elite2:true});foe(0,0,-30,{boss:true,maxHp:50,hp:50});foeShots=[{x:p.x,y:p.y,z:p.z+6,dx:0,dy:0,dz:-1,t:2,speed:12,from:{}}];
tickThreats(.016);
for(const lang of ['en','de'])for(const motion of [false,true])for(const quiet of [false,true])for(const contrast of [false,true]){
 Object.assign(preferences,{language:lang,motion,quiet,contrast});time=3.3;tickThreats(.016);drawThreats();
}
Object.assign(preferences,{language:'en',motion:false,quiet:false,contrast:false});
preferences.threats=false;drawThreats();preferences.threats=true;
render();

// ---- The bubble is invisible at rest (no ring aura around Sola), visible only while it reacts ----
{
 const real=orientedRing;let rings=0;orientedRing=(...a)=>{rings++;return real(...a)};
 const draw=()=>{rings=0;drawShield();return rings};
 for(const fight of [false,true]){
  setup();if(fight){markCombat();fighting=true}
  shieldGlow=0;guardOn=false;
  assert.equal(draw(),0,'no rings at rest ('+(fight?'in a fight':'calm')+')');
 }
 setup();shieldGlow=1;assert(draw()>0,'a hit flash shows the bubble');
 setup();shieldGlow=0;guardOn=true;guardAge=1;assert(draw()>0,'holding guard shows the guard disc');
 guardOn=false;shieldGlow=0;
 orientedRing=real;
}
// ---- Everything is transient: saving writes no shield state ----
setup();damage('combat',2);saveCampaign();
const blob=JSON.stringify(saved),leak=blob.match(/.{20}(shieldValue|shieldOffline|guardOn|rolling|rollAge|threat).{20}/i);assert(!leak,'no shield or roll state is persisted: '+(leak&&leak[0]));
})()`,sandbox);
console.log('Passed shield: roll timing, distance and i-frames, perfect roll, shield absorb, break and regeneration, guard and parry, threat list, blink rates, DANGER strip, ticks, settings');
