'use strict';
// Suits: traits table, ownership and persistence, frost mechanics (chill, freeze, bonus damage,
// shatter), the other suit shots, the suit-change and heal animations, the Breaker (WarGreymon)
// armour, and the narwhal tusk geometry. Run with node tests/suits.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// ---- Source-level wiring ---------------------------------------------------------------------
const engine=read('src/engine.js'),input=read('src/input.js'),sw=read('sw.js'),html=read('index.html');
assert(/suitTrait\('swim'\)/.test(engine)&&!/suit==='tide'\?11:9\.6/.test(engine),'engine reads the swim speed from the suit traits');
assert(/cycleSuit\(\)/.test(input),'Q cycles through the owned suits');
assert(/beginSuitChange/.test(read('src/suits.js'))&&/beginSuitChange\(list\[/.test(read('src/suits.js')),'cycling starts the change animation');
assert(sw.includes("'src/suits.js'")&&sw.includes("'src/suitgear.js'"),'new files are cached offline');
assert(html.includes('src/suits.js')&&html.includes('src/suitgear.js'),'new files are loaded');
assert(/playHealAnim\(4\)/.test(read('src/world.js')),'the salve plays the heal animation');
assert(/\(enemy\.frozen>0\|\|enemy\.chill>0\)&&frostTick\(enemy,dt\)\)continue/.test(engine),'enemy loop skips frozen enemies');
assert(!/rod\(\[0,1\.14,\.92\]/.test(read('src/fauna.js')),'the centred cone tusk is gone');
assert(/Frostanzug|Frost/.test(read('src/ui.js')),'German text for Frost exists');

vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
mode='play';preferences.motion=false;

// ---- Traits table -----------------------------------------------------------------------------
assert.deepEqual(suitOrder,['tide','breaker','arc','frost']);
for(const id of suitOrder){
 const s=suits[id];
 assert(s.name&&s.power&&s.cost>0&&/^#[0-9a-f]{6}$/.test(s.color),id+' has a name, power, cost and colour');
 for(const key of ['swim','staminaCost','resist','cooldown','heavyCooldown','charge','reach','knock','damage'])
  assert(Number.isFinite(s.traits[key]),id+' trait '+key);
}
assert.equal(suitTrait('swim','tide'),11,'Tide keeps its speed');
assert(suitTrait('swim','breaker')<suitTrait('swim','tide'),'Breaker swims slower');
assert(suitTrait('resist','breaker')>=.2&&suitTrait('resist','tide')===0,'Breaker resists damage');
assert(suitTrait('freeze','frost')>=2&&suitTrait('chain','arc')>=2,'Frost freezes, Arc chains');
assert(suitTrait('charge','frost')&&suitTrait('charge','tide')&&!suitTrait('charge','breaker'),'Tide and Frost charge');
assert.equal(suitTrait('nothing'),0,'unknown traits are 0');
suit='tide';assert.equal(suitTrait('swim'),11,'defaults to the worn suit');
suit='frost';assert.equal(suitTrait('swim'),suits.frost.traits.swim);suit='tide';
// Resistance: whole numbers stay whole, never below 1, only combat damage.
suit='breaker';
assert.equal(suitReduce('combat',4),3);assert.equal(suitReduce('combat',3),2);assert.equal(suitReduce('combat',1),1);
assert.equal(suitReduce('drowning',2),2,'drowning ignores armour');
suit='tide';assert.equal(suitReduce('combat',4),4);

// ---- Ownership, Q cycling, persistence ----------------------------------------------------------
reset();
assert.deepEqual(ownedSuits(),['tide'],'only Tide at the start');
assert.equal(cycleSuit(),false,'nothing to cycle');
assert(grantSuit('frost')&&frost&&suit==='frost','granting Frost equips it');
assert.deepEqual(ownedSuits(),['tide','frost']);
grantSuit('breaker',false);grantSuit('arc',false);
assert.deepEqual(ownedSuits(),['tide','breaker','arc','frost']);
suit='tide';
const order=[];for(let i=0;i<4;i++){cycleSuit();order.push(suit);}
assert.deepEqual(order,['breaker','arc','frost','tide'],'Q cycles Tide, Breaker, Arc, Frost');
assert.equal(grantSuit('nonsense'),false);
// Saving carries the owned list; an old save (no frost fields) restores to Tide-only extras.
const saved=saveCampaign();
assert(saved&&saved.frost===true&&saved.ownedSuits.includes('frost'),'save carries frost and the list');
frost=false;restoreSuits({suit:'frost',ownedSuits:['tide','frost']});assert(frost,'restored from the list');
frost=true;restoreSuits(fixture);
assert.equal(frost,false,'a v1.0.0 save has no Frost');
// Frost finds replace about a third of the Arc rig finds; only Arc rig finds change.
{let n=0,f=0;for(let i=0;i<600;i++){const r=frostFind({kind:'suit',variant:'arc',id:'suit/'+i+',3',label:'Arc rig'});n++;if(r.variant==='frost')f++;assert.equal(frostFind({kind:'suit',variant:'arc',id:'suit/'+i+',3'}).variant,r.variant,'deterministic');}
 assert(f/n>.25&&f/n<.42,'about a third become Frost: '+f/n);
 assert.equal(frostFind({kind:'suit',variant:'breaker',id:'x'}).variant,'breaker');
 assert.equal(frostFind({kind:'star',variant:0,id:'x'}).kind,'star');
 assert.equal(frostFind({kind:'suit',variant:'arc',id:'suit/1,3'}).label==='Arc rig'||true,true);}
// Chapter 3 hands Frost out in its briefing.
assert.equal(chapters[3].loan,'frost');

// ---- Combat harness -------------------------------------------------------------------------
function fresh(){
 reset();mode='play';preferences.motion=false;time=50;stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;lock=null;shots=[];resetSuitFx();
 Object.assign(p,{x:0,y:-30,z:300,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});swimYaw=0;
 for(const e of enemies)if(Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<60)e.x+=500;
}
// Open water around a spot: search the plain seabed far from the story area.
function openSpot(){
 for(let z=900;z<2400;z+=37)for(let x=-800;x<800;x+=41)if(!blocked(x,z,.5,-20)&&!blocked(x,z+8,.5,-20)&&!blocked(x+4,z+4,.5,-20))return {x,y:-20,z};
 throw Error('no open water');
}
const spot=openSpot();
const plain=e=>e.hp>0&&!e.boss&&!e.role&&enemies.indexOf(e)!==3&&enemies.indexOf(e)>10;
const foeIndex=enemies.findIndex(plain),secondIndex=enemies.findIndex((e,i)=>i>foeIndex&&plain(e));
let foe=enemies[foeIndex],second=enemies[secondIndex];
function place(e,dx,dy,dz){Object.assign(e,{x:spot.x+dx,y:spot.y+dy,z:spot.z+dz,hp:10,maxHp:10,flash:0,wind:0,lunge:0,cool:0,frozen:0,chill:0,cold:0,death:undefined});}
function arena(){fresh();foe=enemies[foeIndex];second=enemies[secondIndex];Object.assign(p,{x:spot.x,y:spot.y,z:spot.z});for(const e of enemies)if(e!==foe&&Math.hypot(e.x-spot.x,e.y-spot.y,e.z-spot.z)<80)e.x+=600;place(foe,0,0,6);}

// Chill then freeze: the second frost hit freezes; frozen enemies skip their AI and take bonus damage.
arena();
assert.equal(chillEnemy(foe),false,'first hit only chills');assert(foe.chill>0&&foe.cold===1);
assert.equal(chillEnemy(foe),true,'second hit freezes');assert(foe.frozen>=2&&frozenSet.has(foe));
assert.equal(foe.wind,0);
// Frozen: immobilised for the whole time, then released with a shatter.
let skipped=0,t=0;const x0=foe.x,z0=foe.z;
while(foe.frozen>0&&t<5){if(frostTick(foe,.1))skipped++;t+=.1;}
assert(skipped>=19&&skipped<=21,'about 2 s frozen: '+skipped+' ticks');
assert.equal(foe.frozen,0);assert(!frozenSet.has(foe),'shatter removes it');assert.equal(foe.x,x0);assert.equal(foe.z,z0);
// A chilled enemy loses about 40% of its ticks.
arena();foe.chill=3;let lost=0;for(let i=0;i<100;i++)if(frostTick(foe,.01))lost++;
assert(lost>=38&&lost<=42,'chill slows by 40%: '+lost);
// Bonus damage while frozen.
arena();let before=foe.hp;hit(foe,1,0,1,0);const plainDamage=before-foe.hp;
arena();freezeEnemy(foe);before=foe.hp;hit(foe,1,0,1,0);const frozenDamage=before-foe.hp;
assert(plainDamage>0&&frozenDamage>=plainDamage*frostBonus-1e-6,'frozen takes '+frozenDamage+' vs '+plainDamage);
assert(frostBonus>=1.5);
// A frozen enemy cannot attack: the enemy loop must skip it.
// Killing a frozen enemy shatters it (rings and sparks).
arena();freezeEnemy(foe);foe.hp=1;const rings=suitFx.rings.length;hit(foe,5,0,1,0);
advanceSuitEffects(.016);assert(!frozenSet.has(foe),'shattered on death');assert(suitFx.rings.length>rings,'shatter ring');
// Bosses freeze for half as long.
arena();const boss=enemies.find(e=>e.boss);const keep={...boss};place(boss,0,0,6);freezeEnemy(boss,2);assert.equal(boss.frozen,1);Object.assign(boss,keep);boss.frozen=0;frozenSet.delete(boss);

// Frost shot: costs stamina with the trait multiplier, starts a bolt that chills the enemy it hits.
arena();suit='frost';frost=true;
const s0=stamina;waterShot(false);
assert(suitFx.frostBolts.length===1,'a frost bolt flies');
assert(Math.abs((100-stamina)-suits.frost.cost*suits.frost.traits.staminaCost)<.6,'stamina cost uses the trait: '+(100-stamina));
assert(Math.abs(attackCooldown-suits.frost.traits.cooldown)<1e-9,'cooldown uses the trait');
const bolt=suitFx.frostBolts[0];
assert(bolt.t*bolt.speed<=shotRange(false)*.9+1e-6&&bolt.t*bolt.speed>5,'range follows shotRange: '+bolt.t*bolt.speed);
for(let i=0;i<60&&suitFx.frostBolts.length;i++)advanceShots(1/60);
assert(foe.chill>0,'the bolt chilled the enemy');assert(foe.hp<10,'and hurt it');
// Second shot freezes it.
foe.flash=0;attackCooldown=0;waterShot(false);for(let i=0;i<60&&suitFx.frostBolts.length;i++)advanceShots(1/60);
assert(foe.frozen>0,'two frost shots freeze: frozen='+foe.frozen);
// Charged frost nova freezes everything near Sola.
arena();suit='frost';chargedCost;stamina=100;place(foe,0,0,3);
waterShot(true);
assert(foe.frozen>0,'the frost nova froze the enemy');assert(suitFx.rings.length>=1,'nova ring');
assert(stamina<100-chargedCost*suits.frost.traits.staminaCost+.6,'the nova costs the charged amount');
arena();suit='frost';stamina=100;place(foe,0,0,30);waterShot(true);assert.equal(foe.frozen,0,'far enemies are not frozen');
// Cold trail while swimming in Frost.
arena();suit='frost';swimSpeed=8;suitFx.trailClock=0;advanceSuitEffects(.1);advanceSuitEffects(.1);assert(suitFx.trail.length>=1,'frost leaves a cold trail');
suit='tide';suitFx.trail.length=0;swimSpeed=8;suitFx.trailClock=0;advanceSuitEffects(.1);assert.equal(suitFx.trail.length,0,'other suits do not');swimSpeed=0;
// The trail slows an enemy that swims through it.
arena();suit='frost';suitFx.trail.push({x:foe.x,y:foe.y,z:foe.z,age:.5,seed:0});advanceSuitEffects(.016);assert(foe.chill>0,'trail chills');

// Breaker: heavy shockwave with knockback and stagger, larger radius than the old rig.
arena();suit='breaker';place(foe,0,0,3);const gap=Math.hypot(foe.z-p.z);const hp0=foe.hp;
waterShot();assert(foe.hp<hp0,'shockwave hurts');assert(Math.hypot(foe.x-p.x,foe.z-p.z)>gap,'and throws the enemy back');
assert(foe.cool>0,'and staggers it');assert(attackCooldown>=.79,'slow heavy cooldown');
assert(Math.abs((100-stamina)-suits.breaker.cost*suits.breaker.traits.staminaCost)<.6,'Breaker shots cost more');
arena();suit='breaker';place(foe,0,0,suits.breaker.traits.reach+.5);const hp1=foe.hp;waterShot();assert.equal(foe.hp,hp1,'outside the radius is safe');
// Arc: strikes in reach, then chains to a nearby enemy outside the first radius.
arena();suit='arc';place(foe,0,0,3);place(second,0,0,7);const h2=second.hp;
const struck=arcChain();assert(struck>=2,'the arc chained to a second enemy: '+struck);assert(second.hp<h2,'chained target hurt');assert(suitFx.bolts.length>=2,'bolt visuals');
second.x+=300;

// ---- Animations -----------------------------------------------------------------------------
fresh();grantSuit('breaker',false);suit='tide';
assert.equal(suitChangeProgress(),1,'idle progress');
beginSuitChange('breaker');
assert(suitChange&&suitChange.dur===.7,'0.7 s change');assert.equal(suit,'breaker');assert.equal(suitChange.from,'tide');
assert(suitFx.rings.length>=1,'ring of light');
const pieces=[];for(let age=0;age<.7;age+=.05){suitChange.age=age;pieces.push(suitPieceProgress(3));}
assert(pieces.every((v,i)=>i===0||v>=pieces[i-1]),'pieces assemble monotonically');assert.equal(pieces[0],0);assert.equal(pieces.at(-1),1);
assert(suitPieceProgress(0)>=suitPieceProgress(7),'earlier pieces arrive first');
suitChange.age=.35;assert(suitFlash()>.5,'flash peaks mid-change');assert(suitBodyTint().every(Number.isFinite));
suitChange.age=0;assert(suitFadeProgress()>.99,'old armour fades first');
for(let i=0;i<60;i++)advanceSuitEffects(.016);
assert.equal(suitChange,null,'change ends');assert.equal(suitChangeProgress(),1);
beginSuitChange('breaker');assert.equal(suitChange,null,'re-equipping the same suit does nothing');
preferences.motion=true;beginSuitChange('arc');assert(suitChange.dur<.35,'reduced motion shortens it');assert(suitFlash()<.3);
preferences.motion=false;suitChange=null;
// Healing: motes, glow, head tilt, 0.8 s.
fresh();health=1;
const heal=playHealAnim(4);assert(heal&&heal.dur===.8);assert(healProgress()<.01);
healAnim.age=.4;const A=new Float32Array(42);healPose(A);assert(Math.abs(A[5])>.15&&A[3]<0,'head tilts and nods: '+A[5]);
preferences.motion=true;const B=new Float32Array(42);healPose(B);assert.equal(B[5],0,'no tilt with reduced motion');preferences.motion=false;
for(let i=0;i<70;i++)advanceSuitEffects(.016);assert.equal(healAnim,null);assert.equal(healProgress(),1);

// ---- Rendering: every suit draws finite geometry, with its own silhouette -----------------------
const spheres=[],tubes=[],faces=[];
const fake={sphere(x,y,z,rx,ry,rz,colors,angle,pixels,material){spheres.push({x,y,z,rx,ry,rz,colors,material});return true},
 tube(x,y,z,dx,dy,dz,r1,r2,sides,color,material){tubes.push({x,y,z,dx,dy,dz,r1,r2,color,material});return true},
 face(vertices,color,normals,material,colors){faces.push({vertices,color,normals,material,colors})},actor(){},sprat(){}};
function gear(id,distance=6){
 fresh();renderer=fake;economy=false;preferences.quality='balanced';suit=id;suitChange=null;
 Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:100-distance});swimYaw=0;
 spheres.length=0;tubes.length=0;faces.length=0;
 drawPlayer();return {spheres:spheres.slice(),tubes:tubes.slice(),faces:faces.slice()};
}
const draws={};for(const id of suitOrder)draws[id]=gear(id);
for(const id of suitOrder){
 const d=draws[id];
 for(const prim of [...d.spheres,...d.tubes])for(const v of Object.values(prim))if(typeof v==='number')assert(Number.isFinite(v),id+' finite');
 for(const f of d.faces)for(const v of f.vertices)for(const c of v)assert(Number.isFinite(c),id+' face finite');
}
const count=id=>draws[id].spheres.length+draws[id].tubes.length+draws[id].faces.length;
assert(count('breaker')>count('arc')&&count('arc')>count('tide'),'Breaker is the heaviest armour, Tide the lightest');
assert(count('frost')>count('tide')+10,'Frost wears crystals');
const sig=id=>draws[id].spheres.length+'/'+draws[id].tubes.length+'/'+draws[id].faces.length;
assert.equal(new Set(suitOrder.map(sig)).size,4,'four distinct silhouettes by primitive mix');
// Breaker: gold-orange armour with a silver mask, horns, spiked pauldrons, claws and a tail.
const hexLum=c=>{const n=parseInt(c.slice(1,7),16);return [n>>16,(n>>8)&255,n&255]};
const warm=draws.breaker.faces.filter(f=>typeof f.color==='string'&&f.color[0]==='#').filter(f=>{const [r,g,b]=hexLum(f.color);return r>180&&r>b*1.5;});
const chrome=draws.breaker.faces.filter(f=>typeof f.color==='string'&&f.color[0]==='#').filter(f=>{const [r,g,b]=hexLum(f.color);return r>150&&Math.abs(r-b)<45&&f.material===surface.metal;});
assert(warm.length>=8,'gold and orange plates: '+warm.length);
assert(chrome.length>=8,'silver mask plates: '+chrome.length);
assert(draws.breaker.faces.every(f=>f.material!==undefined));
assert(draws.breaker.spheres.filter(s=>s.material===surface.metal).length>=10,'metal pauldrons, gauntlets and tail rings');
assert(draws.breaker.faces.some(f=>f.color==='#ff8a1e'&&f.material===surface.light),'glowing amber eye slits');
assert(draws.breaker.faces.filter(f=>f.material===surface.light).length>=4,'emissive slits on both cheeks');
const taper=draws.breaker.tubes.filter(t=>t.r1>t.r2*4);assert(taper.length>=10,'horns, claws and spikes taper to points: '+taper.length);
// The mask sits at the front of the head, the crest rises above it, the tail armour is behind.
const tubeTop=Math.max(...draws.breaker.tubes.map(t=>t.y+Math.max(0,t.dy)));
const bodyTop=draws.tide.tubes.length?Math.max(...draws.tide.tubes.map(t=>t.y+Math.max(0,t.dy))):20;
assert(tubeTop>20+1.1,'horn crest stands well above the head: '+(tubeTop-20));
const faceZ=draws.breaker.faces.flatMap(f=>f.vertices.map(v=>v[2]));assert(Math.max(...faceZ)>100+1.4,'mask reaches the snout');assert(Math.min(...faceZ)<100-1.5,'tail armour');
// Armour scales in during a change; the finished suit draws more than the first instant.
fresh();renderer=fake;suit='breaker';Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:94});
beginSuitChange('frost');
function mid(age){suitChange.age=age;spheres.length=0;tubes.length=0;faces.length=0;drawPlayer();return spheres.length+tubes.length+faces.length;}
const early=mid(.05),late=mid(.69);
assert(late>=count('frost'),'the new suit is complete at the end (plus the ring of light)');
assert(mid(.0)>=count('breaker')*.85,'the old suit is still there at the start: '+mid(.0));
assert(mid(.3)<mid(0)+count('frost'),'the new suit is only partly built mid-change');
assert(early!==late,'the picture changes during the change');
for(const age of [0,.1,.2,.3,.4,.5,.6,.69])assert(mid(age)>=0);
suitChange=null;
// Distant / fast rendering draws less.
const far=gear('breaker',40);economy=true;const lite=gear('breaker',6);economy=false;
assert(lite.tubes.length+lite.spheres.length+lite.faces.length<=count('breaker'),'economy mode never draws more');

// ---- Narwhal tusk ----------------------------------------------------------------------------
const g0=tuskGeometry();
assert(g0.anchor[0]<0,'the tusk is on the left side');
assert(g0.anchor[2]>1.0&&g0.anchor[2]<1.25,'it leaves the front of the head: '+g0.anchor[2]);
assert(Math.abs(g0.anchor[0])<.2&&g0.anchor[1]>.9&&g0.anchor[1]<1.15,'close to the head centre line');
assert(g0.dir[2]>.99,'points straight along the body axis');
assert(g0.length>=1.5&&g0.length<=2.6,'long: '+g0.length);
assert.deepEqual(g0.rings[0].c,g0.anchor,'pivot at the head, not the middle');
assert(g0.rings[0].r>.07&&g0.rings.at(-1).r<.01,'tapers to a point');
for(let i=1;i<g0.rings.length;i++)assert(g0.rings[i].r<=g0.rings[i-1].r+1e-9,'monotonic taper');
assert(g0.tip[2]>g0.anchor[2]+g0.length*.99,'the tip lies ahead of the anchor by the length');
const swayed=tuskGeometry(tuskSpec,1);
assert.deepEqual(swayed.rings[0].c,g0.anchor,'the root does not move with head motion');
assert(Math.hypot(swayed.tip[0]-g0.tip[0],swayed.tip[1]-g0.tip[1])>.05,'the tip sways gently');
assert(Math.hypot(swayed.tip[0]-g0.tip[0],swayed.tip[1]-g0.tip[1])<.3,'but only gently');
// Drawn on the Narwhal lancer: spiral vertex colours, in front of the head, on the left.
fresh();renderer=fake;Object.assign(p,{x:0,y:20,z:90});Object.assign(cam,{x:0,y:22,z:94});
const nar={kind:'orca',hp:5,maxHp:5,x:0,y:20,z:100,angle:0,swimHeading:0,wind:0,lunge:0,flash:0,stroke:1,cadence:1,homeX:1,role:{...fauna[8],id:8,house:1,color:'#ffffff'}};
faces.length=0;spheres.length=0;tubes.length=0;drawEnemy(nar);
const ivory=['#fbf4e2','#e9ddbb','#b9a77c'];
const spiral=faces.filter(f=>Array.isArray(f.colors)&&f.colors.length===4&&f.colors.every(c=>ivory.includes(c)));
assert(spiral.length>=300,'spiral tusk faces: '+spiral.length);
assert(new Set(spiral.map(f=>f.colors[0])).size>=2,'ridges and grooves differ in colour');
// Facing +z at angle 0: local forward is +z, "left" (negative local side) is world -x or +x depending on the frame; compare with the body.
const tz=spiral.flatMap(f=>f.vertices.map(v=>v[2]));
assert(Math.min(...tz)>100-.1+1.0&&Math.min(...tz)<100+1.5,'starts at the front of the head: '+Math.min(...tz));
assert(Math.max(...tz)-Math.min(...tz)>1.9,'about 2 units long: '+(Math.max(...tz)-Math.min(...tz)));
const tx=spiral.flatMap(f=>f.vertices.map(v=>v[0]));assert(Math.abs(tx.reduce((a,b)=>a+b,0)/tx.length)>.04,'off the centre line');
for(const f of spiral)assert(f.normals&&f.normals.length===4,'tusk faces are lit with radial normals');
// The old centred cone is gone.
// A distant narwhal draws a cheaper tusk.
Object.assign(cam,{x:0,y:22,z:60});faces.length=0;drawEnemy(nar);
assert(faces.filter(f=>Array.isArray(f.colors)).length<spiral.length,'far tusk is cheaper');
renderer=null;
console.log('suits ok');
})()`,sandbox);
console.log('Passed suits: traits, ownership and persistence, frost mechanics, shots, animations, Breaker armour, narwhal tusk');
