'use strict';
// Round-2 suits: Thermal (heat hazard), Lumen (anglerfish light rig) and Volt (electric eel rig), the heat meter,
// calderas, the two guardian creatures and their lairs. Run with node tests/suits2.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// ---- Source-level wiring ---------------------------------------------------------------------
const html=read('index.html'),sw=read('sw.js');
for(const f of ['src/heat.js','src/guardians.js']){assert(html.includes(f),f+' is loaded');assert(sw.includes("'"+f+"'"),f+' is cached offline');}
assert(/guardianFell/.test(read('src/combat.js')),'defeat() hands over the rig');
assert(/guardianBrain/.test(read('src/volley.js'))&&/drawGuardian/.test(read('src/actors.js')),'brain and drawing are hooked');
assert(/seedGuardians/.test(read('src/ocean.js'))&&/calderaSolids/.test(read('src/ocean.js')),'lairs and calderas are seeded from seedEcology');
assert(/power==='volt'/.test(read('src/campaign.js')),'the Volt rig powers arc hardware');
assert(/incomingHit=from/.test(read('src/tactics.js'))&&/water:true/.test(read('src/volley.js')),'strikePlayer records the hit and volleys are water-based');
assert(/data-thermal/.test(read('src/heat.js'))&&/thermalForgeHTML/.test(read('src/foundry.js')),'forge shows the Thermal recipe');

vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
mode='play';preferences.motion=false;preferences.difficulty='medium';

// ---- Traits table -----------------------------------------------------------------------------
for(const id of suitExtra){
 const s=suits[id];
 assert(s.name&&s.power&&s.cost>0&&/^#[0-9a-f]{6}$/.test(s.color),id+' has a name, power, cost and colour');
 for(const key of ['swim','staminaCost','resist','cooldown','heavyCooldown','charge','reach','knock','damage'])assert(Number.isFinite(s.traits[key]),id+' trait '+key);
 assert(suitGlyph(id).length>20&&suitGlyph(id)!==suitGlyph('tide'),id+' has its own glyph');
 assert(suitBlurb(id).length>10,id+' has an inspector blurb');
}
assert.deepEqual(suitOrder,['tide','breaker','arc','frost'],'the original order is untouched');
assert.deepEqual(suitAll,['tide','breaker','arc','frost','thermal','lumen','volt']);
assert.equal(suitTrait('swim','thermal'),9.6,'Thermal swims at 9.6');
assert(suitTrait('heat','thermal')>=.85&&suitTrait('heat','tide')===0,'Thermal resists heat');
assert(suitTrait('lumen','lumen')>=14&&suitTrait('lumen','lumen')<=22,'Lumen light radius 14-22');
assert(Math.abs(suitTrait('sight','lumen')-.3)<1e-9&&Math.abs(suitTrait('damage','lumen')-1)<1e-9,'Lumen: +30% detection, light dart damage 1 (was .7; rebalanced to about 5 damage per 100 stamina)');
assert(suitTrait('chain','volt')===5&&suitTrait('shock','volt')===12&&Math.abs(suitTrait('wet','volt')-.25)<1e-9,'Volt: chain 5, discharge 12, +25% from water shots');

// ---- Contract: lumenRadius / heatResist / voltCharge / suitUsesLight / voltImmune ---------------------
reset();
for(const fn of ['lumenRadius','heatResist','voltCharge','suitUsesLight','voltImmune','lumenReveals'])assert.equal(typeof globalThis[fn],'function',fn);
assert.equal(lumenRadius(),0);assert.equal(heatResist(),0);assert.equal(suitUsesLight(),false);assert.equal(voltImmune(),false);
suit='thermal';assert(heatResist()>=.85);assert.equal(lumenRadius(),0);
suit='lumen';assert(suitUsesLight()&&lumenRadius()>=14&&lumenRadius()<=22.1,'lumen '+lumenRadius());
assert(lumenReveals(p.x+5,p.y,p.z)&&!lumenReveals(p.x+50,p.y,p.z),'lamp reveals nearby things only');
darkPulses.push({x:p.x,y:p.y,z:p.z,age:1.5,life:3,radius:16});assert(lumenRadius()<12,'a darkness pulse dims the lamp: '+lumenRadius());darkPulses.length=0;
suit='volt';assert(voltImmune()&&voltCharge()>=0&&voltCharge()<=1);
voltAdd(5);assert.equal(voltCharge(),1);voltAdd(-5);assert.equal(voltCharge(),0);voltAdd(.5);
suit='tide';

// ---- Ownership, Q cycling, persistence ---------------------------------------------------------
reset();
assert.deepEqual(ownedSuits(),['tide']);
assert(grantSuit('thermal')&&suit==='thermal'&&suitChange&&suitChange.to==='thermal','granting equips with the change animation');
grantSuit('lumen',false);grantSuit('volt',false);
assert.deepEqual(ownedSuits(),['tide','thermal','lumen','volt']);
const order=[];for(let i=0;i<4;i++){cycleSuit();order.push(suit);}
assert.deepEqual(order,['lumen','volt','tide','thermal'],'Q cycles through the owned suits');
grantSuit('breaker',false);grantSuit('arc',false);grantSuit('frost',false);
suit='tide';const all=[];for(let i=0;i<7;i++){cycleSuit();all.push(suit);}
assert.deepEqual(all,['breaker','arc','frost','thermal','lumen','volt','tide'],'seven suits cycle in table order');
const saved=saveCampaign();
assert(saved&&['thermal','lumen','volt'].every(id=>saved.ownedSuits.includes(id)),'the save carries the new rigs');
resetSuitFx();frost=false;arc=false;breaker=false;restoreSuits(saved);
assert(suitOwned('thermal')&&suitOwned('lumen')&&suitOwned('volt')&&frost,'restored from the list');
restoreSuits(fixture);assert.deepEqual(ownedSuits().filter(id=>suitExtra.includes(id)),[],'a v1.0.0 save has none of them');
restoreSuits({suit:'volt',ownedSuits:['tide','volt']});assert(suitOwned('volt')&&!suitOwned('lumen'));
reset();assert.deepEqual(ownedSuits(),['tide'],'a new game resets them');

// ---- Combat harness (same open-water arena as tests/suits.cjs) ----------------------------------------
function fresh(){
 reset();mode='play';preferences.motion=false;time=50;stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;lock=null;shots=[];resetSuitFx();
 health=vitality=30;hurt=0;tutorialActive=false;
 if(typeof shieldOffline!=='undefined')shieldOffline=99999;   // the shield system would soak the hits these checks count
 Object.assign(p,{x:0,y:-30,z:300,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});swimYaw=0;
 for(const e of enemies)if(Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<60)e.x+=500;
}
function openSpot(){
 for(let z=900;z<2400;z+=37)for(let x=-800;x<800;x+=41)if(!blocked(x,z,.5,-20)&&!blocked(x,z+12,.5,-20)&&!blocked(x+12,z+4,.5,-20)&&!blocked(x-12,z,.5,-20)&&!blocked(x,z-14,.5,-20))return {x,y:-20,z};
 throw Error('no open water');
}
const spot=openSpot();
const plain=e=>e.hp>0&&!e.boss&&!e.role&&enemies.indexOf(e)!==3&&enemies.indexOf(e)>10;
const pool=enemies.map((e,i)=>i).filter(i=>plain(enemies[i])).slice(0,9);
assert(pool.length>=9,'enough plain enemies for the arena');
function foe(i){return enemies[pool[i]];}
function place(e,dx,dy,dz,hp=10){Object.assign(e,{x:spot.x+dx,y:spot.y+dy,z:spot.z+dz,hp,maxHp:hp,flash:0,wind:0,lunge:0,cool:0,frozen:0,chill:0,cold:0,stun:0,blind:0,burn:0,alert:0,death:undefined,homeX:spot.x+dx,homeZ:spot.z+dz,homeY:spot.y+dy});}
function arena(){
 fresh();Object.assign(p,{x:spot.x,y:spot.y,z:spot.z});
 for(const e of enemies)if(Math.hypot(e.x-spot.x,e.y-spot.y,e.z-spot.z)<90&&!pool.includes(enemies.indexOf(e)))e.x+=700;
 pool.forEach((i,k)=>place(enemies[i],200+k*3,0,200));
}
const clock=(seconds,dt=1/30)=>{for(let t=0;t<seconds;t+=dt){time+=dt;advanceSuitEffects(dt);}};

// ---- Heat: lava rocks, meter, damage, immunity ------------------------------------------------------
function findLava(){
 for(let gx=-12;gx<=24;gx++)for(let gz=-4;gz<=40;gz++){const c=lxCellInfo(gx,gz);if(c.lavas.length)return c.lavas[0];}
 throw Error('no lava rock');
}
const rock=findLava();
fresh();
assert.equal(heatAt(0,10,100),0,'no heat on the main route');
Object.assign(p,{x:rock.x,y:rock.top+1,z:rock.z});
assert(heatAt(p.x,p.y,p.z)>.8,'hot at a lava rock: '+heatAt(p.x,p.y,p.z));
assert(heatAt(rock.x+14,rock.top+1,rock.z)<=.13,'cooler 14 units away');
assert(heatAt(rock.x,rock.top+40,rock.z)<=.13,'cool high above');
function burn(seconds,id){
 fresh();Object.assign(p,{x:rock.x,y:rock.top+1,z:rock.z});if(id)grantSuit(id);suitChange=null;
 let hits=0,last=health;preferences.motion=true;   // reduced motion draws no lava blobs, so only the heat itself is counted
 for(let t=0;t<seconds;t+=.1){time+=.1;tickHeat(.1);hurt=0;if(health<last){hits++;last=health;}}
 preferences.motion=false;
 return {hits,meter:heatMeter};
}
const noSuit=burn(14);
assert(noSuit.meter>=1&&noSuit.hits>=2&&noSuit.hits<=4,'unprotected: meter full and about a heart per 6 s: '+JSON.stringify(noSuit));
assert(heatSeen,'first contact shows the Too hot toast');
const thermal=burn(14,'thermal');
assert(thermal.meter<.1&&thermal.hits===0,'the Thermal rig negates it: '+JSON.stringify(thermal));
preferences.difficulty='easy';const easy=burn(30).hits;preferences.difficulty='hard';const hard=burn(30).hits;preferences.difficulty='medium';
assert(hard>easy,'heat damage scales with difficulty: easy '+easy+' hard '+hard);
// The meter fills over ~4 s and cools quickly outside the heat.
fresh();Object.assign(p,{x:rock.x,y:rock.top+1,z:rock.z});
for(let i=0;i<20;i++)tickHeat(.1);assert(heatMeter>.3&&heatMeter<.7,'fills gradually: '+heatMeter);
Object.assign(p,{x:0,y:-30,z:300});for(let i=0;i<30;i++)tickHeat(.1);assert(heatMeter<.05,'cools in water: '+heatMeter);
// Lava blobs hurt, the Thermal rig ignores them.
function blobAt(rk){
 for(let t=0;t<rk.period*2;t+=.05)for(let k=0;k<4;k++){const b=lxLavaBlob(rk,t,k,{});if(b&&b.heat>.5)return {t,b:{...b}};}
 throw Error('no blob');
}
const blob=blobAt(rock);
fresh();time=blob.t;Object.assign(p,{x:blob.b.x,y:blob.b.y,z:blob.b.z});lavaHitAt=-99;
let before=health;lavaDanger(.016);assert(health<before,'a lava blob hurts');
fresh();grantSuit('thermal');suitChange=null;time=blob.t;Object.assign(p,{x:blob.b.x,y:blob.b.y,z:blob.b.z});lavaHitAt=-99;
before=health;tickHeat(.016);assert.equal(health,before,'the Thermal rig is immune to lava blobs');
// ---- Calderas ---------------------------------------------------------------------------------------
function findCaldera(){
 for(let gx=-8;gx<=12;gx++)for(let gz=-8;gz<=12;gz++){const c=calderaCellSite(gx,gz);if(c)return c;}
 return null;
}
let cald=null;
for(const seed of [7241,1,42,9001,2123456789]){
 worldSeed=seed;generateDistrict();calderaCells.clear();
 const a=calderaCellSite(1,1),b=(calderaCells.clear(),calderaCellSite(1,1));
 assert.equal(JSON.stringify(a),JSON.stringify(b),'caldera sites are deterministic ('+seed+')');
 if(!cald){const c=findCaldera();if(c){cald=c;calderaSeedUsed=seed;}}
}
var calderaSeedUsed;
assert(cald,'a caldera exists in the vent zones of some seed');
worldSeed=calderaSeedUsed;generateDistrict();calderaCells.clear();cald=findCaldera();
assert(oceanZone(cald.x,cald.z)===4&&offshore(cald.x,cald.z)>=55,'calderas sit in Ember vent fields off the route');
assert(cald.r>=20&&cald.r<=30&&cald.h>=13&&cald.h<=20.01);
assert(heatAt(cald.x+cald.r*.3,cald.top+1,cald.z)>.9,'a caldera crown is the hottest place');
assert(heatAt(cald.x+cald.r*1.6,cald.top,cald.z)<.2&&heatAt(cald.x,cald.top+60,cald.z)<.15,'and heat fades with distance and height');
{let chunk={solids:[],pack:[]};const cx=Math.floor(cald.x/chunkSize),cz=Math.floor(cald.z/chunkSize);calderaSolids(chunk,cx,cz);assert.equal(chunk.solids.length,3,'the chunk holding the crater carries the solids');calderaSolids(chunk={solids:[]},cx+3,cz);assert.equal(chunk.solids.length,0,'other chunks do not');}
// Bombs: thrown to 10-40 units, deterministic, hurt unless Thermal.
for(let n=0;n<4;n++)for(let k=0;k<calderaBombCount(cald,n);k++){
 const b=calderaBomb(cald,n,k,k*.22+1,{});assert(b&&b.dist>=10&&b.dist<=40.01,'bomb range '+(b&&b.dist));
 const again=calderaBomb(cald,n,k,k*.22+1,{});assert.equal(again.lx,b.lx);
}
function bombTest(id){
 fresh();if(id){grantSuit(id);suitChange=null;}
 const n=3,k=0,T=calderaBomb(cald,n,k,k*.22+1,{}).T,landing=calderaBomb(cald,n,k,k*.22+T+.05,{});
 time=n*cald.period+(k*.22+T+.05)-cald.phase;
 Object.assign(p,{x:landing.lx,y:landing.ly,z:landing.lz});bombHit.clear();cald.n=-1;
 const hp=health;calderaTick();return hp-health;
}
assert(bombTest()>0,'a lava bomb hurts');assert.equal(bombTest('thermal'),0,'Thermal is immune to bombs');
worldSeed=7241;generateDistrict();
// ---- Thermal forge recipe ----------------------------------------------------------------------------
fresh();restoreForge();forge.stock=[1,0,0];
assert(/disabled/.test(thermalForgeHTML())&&/data-thermal/.test(thermalForgeHTML()),'recipe shows, disabled when poor');
assert.equal(craftThermal(),false);assert(!suitOwned('thermal'));
forge.stock=[5,0,2];assert(!/disabled/.test(thermalForgeHTML()));
assert.equal(craftThermal(),true);assert(suitOwned('thermal')&&suit==='thermal');assert.deepEqual(forge.stock,[1,0,1],'costs 4 brass and 1 sunstone');
assert(/Owned|Im Besitz/.test(thermalForgeHTML())&&!/data-thermal/.test(thermalForgeHTML()),'owned recipe has no button');
assert.equal(craftThermal(),false,'cannot craft twice');
// Quest badge on first heat contact (when the API exists).
fresh();restoreForge();forge.stock=[2,0,0];heatSeen=false;Object.assign(p,{x:rock.x,y:rock.top+1,z:rock.z});
for(let i=0;i<5;i++){time+=.1;tickHeat(.1);}
assert(questBadges.has('forge-thermal'),'Forge Brass badge');assert(/Brass 2\\/4/.test(questBadges.get('forge-thermal').detail));
fresh();assert(!questBadges.has('forge-thermal'),'cleared on reset');

// ---- Lumen -----------------------------------------------------------------------------------------
arena();grantSuit('lumen');suitChange=null;
let target=foe(0),behind=foe(1),near2=foe(2);
place(target,0,0,6);place(behind,0,0,-6);target.wind=.8;
stamina=100;const s0=stamina;waterShot(true);
assert(target.blind>=2.5&&target.blind<=3.01&&target.wind===0,'the flash blinds the foe in the cone and cancels its attack');
assert.equal(behind.blind,0,'foes behind are not blinded');
assert(s0-stamina>=chargedCost*suitTrait('staminaCost')-.6,'the charged flash costs the charged amount');
assert(suitFx.flashes.length===1&&lumenBoost>0,'flash cone and brighter lamp');
// A blinded foe cannot attack for the duration and acts again afterwards.
for(let i=0;i<60;i++){time+=1/30;target.cool=0;advanceSuitEffects(1/30);assert.equal(target.wind,0);}
assert(target.blind>0&&target.blind<1.3,'blindness runs down: '+target.blind);
for(let i=0;i<90;i++){time+=1/30;advanceSuitEffects(1/30);}
assert.equal(target.blind,0);
// Enemies see Lumen from farther away (11 -> 14.3 units); other suits do not trigger it.
arena();grantSuit('lumen');suitChange=null;place(foe(0),0,0,13);advanceSuitEffects(.016);assert(foe(0).alert>0,'seen from 13 units in Lumen');
arena();place(foe(0),0,0,13);advanceSuitEffects(.016);assert(!(foe(0).alert>0),'not seen from 13 units in Tide');
// Light dart: 1 damage for 20 stamina (5.0 per 100, the weakest rig per stamina; it was .7 for 22).
arena();grantSuit('lumen');suitChange=null;place(foe(0),0,0,5);
// The arena sits at 600 m, so Lumen's deep-water edge (suitEdge, x1.32 here) applies on top of the light base damage.
const lumenEdge=suitEdge(foe(0),'lumen');assert(lumenEdge>1.2&&lumenEdge<1.4,'deep edge at 600 m: '+lumenEdge);
waterShot(false);assert.equal(suitFx.frostBolts.at(-1).kind,'lumen');
for(let i=0;i<60&&suitFx.frostBolts.length;i++)advanceShots(1/60);
const lost=10-foe(0).hp;assert(lost>.9*lumenEdge&&lost<=1.01*lumenEdge,'Lumen shots are light: '+lost);
// Rendering: the lamp adds a light and a glowing esca.
const spheres=[],tubes=[],faces=[];
const fake={sphere(x,y,z,rx,ry,rz,colors,angle,pixels,material){spheres.push({x,y,z,rx,ry,rz,colors,material});return true},
 tube(x,y,z,dx,dy,dz,r1,r2,sides,color,material){tubes.push({x,y,z,dx,dy,dz,r1,r2,color,material});return true},
 face(vertices,color,normals,material,colors){faces.push({vertices,color,normals,material,colors})},actor(){},sprat(){}};
function gear(id,distance=6){
 fresh();renderer=fake;economy=false;preferences.quality='balanced';suit=id;suitChange=null;
 Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:100-distance});swimYaw=0;lxItemN=0;
 spheres.length=0;tubes.length=0;faces.length=0;
 drawPlayer();return {spheres:spheres.slice(),tubes:tubes.slice(),faces:faces.slice(),lights:lxItemN};
}
const draws={};for(const id of suitAll)draws[id]=gear(id);
for(const id of suitAll){
 const d=draws[id];
 for(const prim of [...d.spheres,...d.tubes])for(const v of Object.values(prim))if(typeof v==='number')assert(Number.isFinite(v),id+' finite');
 for(const f of d.faces)for(const v of f.vertices)for(const c of v)assert(Number.isFinite(c),id+' face finite');
}
const count=id=>draws[id].spheres.length+draws[id].tubes.length+draws[id].faces.length;
for(const id of suitExtra)assert(count(id)>count('tide')+12,id+' wears real armour: '+count(id));
const sig=id=>draws[id].spheres.length+'/'+draws[id].tubes.length+'/'+draws[id].faces.length;
assert.equal(new Set(suitAll.map(sig)).size,7,'seven distinct silhouettes by primitive mix');
assert(draws.lumen.lights>=1,'Lumen adds a real light to the pool');
assert.equal(draws.tide.lights,0);
assert(draws.lumen.spheres.some(s=>s.material===surface.light&&s.colors.includes('#f4ffff')),'glowing esca');
assert(draws.thermal.faces.some(f=>typeof f.color==='string'&&/^#ff9a4a/.test(f.color)),'translucent heat-shimmer fins');
assert(draws.thermal.spheres.some(s=>s.material===surface.light),'orange vent glow');
assert(draws.volt.spheres.filter(s=>s.material===surface.light).length>=6,'glowing electrodes and plates');
preferences.motion=true;for(const id of suitExtra){const d=gear(id);assert(d.spheres.length+d.tubes.length+d.faces.length>0,id+' still draws with reduced motion');}preferences.motion=false;
// The assembly animation works for every new suit.
for(const id of suitExtra){fresh();renderer=fake;suit='tide';Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:94});beginSuitChange(id);
 const counts=[];for(const age of [.05,.35,.69]){suitChange.age=age;spheres.length=tubes.length=faces.length=0;drawPlayer();counts.push(spheres.length+tubes.length+faces.length);}
 assert(counts[2]>counts[0],id+' assembles piece by piece: '+counts);}
renderer=null;

// ---- Volt --------------------------------------------------------------------------------------------
arena();grantSuit('volt');suitChange=null;voltReserve=1;
for(let i=0;i<7;i++)place(foe(i),0,0,3+i*2.6);
attackCooldown=0;waterShot(false);
// Volt is ranged: a lightning bolt flies out and nothing is struck on the trigger frame.
const voltShot=suitFx.frostBolts.at(-1);
assert(voltShot&&voltShot.kind==='volt'&&voltShot.target===foe(0),'a Volt tap launches a lightning bolt at the foe in front');
assert.deepEqual([0,1,2,3,4,5,6].filter(i=>foe(i).hp<10),[],'no instant hit: the bolt is still in flight');
assert(Math.abs(voltReserve-.92)<1e-6,'a bolt costs 8% of the reserve: '+voltReserve);
let flightSteps=0;while(suitFx.frostBolts.length&&flightSteps<60){advanceShots(1/60);flightSteps++;}
assert(flightSteps>=2&&flightSteps<20,'the bolt flies for a few frames before it strikes: '+flightSteps);
const hurtList=[0,1,2,3,4,5,6].filter(i=>foe(i).hp<10);
assert.deepEqual(hurtList,[0,1,2,3,4],'on impact the lightning chains through exactly 5 enemies');
assert(foe(0).stun>.5&&foe(4).stun>.5&&foe(5).stun===0,'each link is stunned');
assert(suitFx.bolts.filter(b=>b.kind==='volt').length>=4,'one arc per hop');
// A stunned foe loses its tick; its stun runs out.
const stunned=foe(0);let skippedTicks=0;for(let i=0;i<60;i++){if(frostTick(stunned,1/30))skippedTicks++;}
assert(skippedTicks>=25,'stunned for most of a second: '+skippedTicks);assert.equal(stunned.stun,0);
// Out of range: a bolt with nothing in front flies its 22 units and fizzles without a hit.
arena();grantSuit('volt');suitChange=null;voltReserve=1;place(foe(0),0,0,30);attackCooldown=0;waterShot(false);
for(let i=0;i<60&&suitFx.frostBolts.length;i++)advanceShots(1/60);
assert(foe(0).hp===10&&!suitFx.frostBolts.length,'a Volt bolt reaches 22 units, not 30');
// Charged discharge: everything within 12 units, nothing outside; stamina heavy; uses half the reserve.
arena();grantSuit('volt');suitChange=null;voltReserve=1;stamina=100;
place(foe(0),0,0,5);place(foe(1),0,0,11.4);place(foe(2),0,0,15);place(foe(3),-7,0,-7);
waterShot(true);
assert(foe(0).hp<10&&foe(1).hp<10&&foe(3).hp<10,'the shockwave hits all in 12 units');
assert.equal(foe(2).hp,10,'and none beyond');assert(foe(0).stun>1&&foe(1).stun>1);
assert(Math.abs(voltReserve-.5)<1e-6,'the discharge uses half the reserve');
assert(100-stamina>=chargedCost*suitTrait('staminaCost')-.6,'and is stamina heavy');
arena();grantSuit('volt');suitChange=null;voltReserve=.1;place(foe(0),0,0,11);stamina=100;attackCooldown=0;waterShot(true);
assert.equal(foe(0).hp,10,'a drained reserve shrinks the shockwave');assert(voltReserve<.01);
// Static field: tiny enemies touching Sola are shocked and stunned, others are not.
arena();grantSuit('volt');suitChange=null;place(foe(0),0,0,1.5,2);place(foe(1),0,0,-1.5,10);
voltPassive(.016);assert(foe(0).hp<2&&foe(0).stun>0,'tiny enemies are shocked');assert.equal(foe(1).hp,10,'big ones are not');
// Recharging: electric jellyfish and hardware relays.
function findJelly(){
 for(let gx=-30;gx<=30;gx++)for(let gz=-30;gz<=30;gz++){const c=jellyCell(gx,gz,34);if(c){const o={...jellyPose(c,0,time)};return {gx,gz,o};}}
 throw Error('no jelly');
}
fresh();grantSuit('volt');suitChange=null;voltReserve=.2;time=0;
const jelly=findJelly();Object.assign(p,{x:jelly.o.x,y:jelly.o.y,z:jelly.o.z});
const touching=voltJellyTouch(1);assert(touching&&voltReserve>.55,'touching a jellyfish recharges: '+voltReserve);
Object.assign(p,{x:0,y:-30,z:300});voltReserve=.2;assert.equal(voltJellyTouch(1),false);assert.equal(voltReserve,.2);
const before2=voltReserve;voltPassive(10);assert(voltReserve>before2,'a slow trickle');
// Hardware: the Volt rig completes arc tasks.
fresh();grantSuit('volt');suitChange=null;
{let ci=-1,ti=-1;chapters.forEach((c,i)=>c.tasks.forEach((t,j)=>{if(ci<0&&t.power==='arc'){ci=i;ti=j;}}));
 assert(ci>=0,'there is arc hardware');chapter=ci;progress[ci].briefed=true;const task=chapters[ci].tasks[ti];
 Object.assign(p,{x:task.x,y:task.y,z:task.z});activateHardware('volt');
 assert(progress[ci].done.includes(task.id),'Volt activates arc hardware');}
// Conductive weakness: +25% from water-based projectiles, nothing else changes.
fresh();grantSuit('volt');suitChange=null;
incomingHit={water:true};assert.equal(suitReduce('combat',2),3);assert.equal(suitReduce('combat',1),1);assert.equal(suitReduce('drowning',2),2);
incomingHit={};assert.equal(suitReduce('combat',2),2);incomingHit=null;
suit='tide';incomingHit={water:true};assert.equal(suitReduce('combat',2),2);incomingHit=null;

// ---- Guardians ---------------------------------------------------------------------------------------
assert(!fauna.includes(guardianRoles.lumen)&&!fauna.includes(guardianRoles.volt),'guardians live outside the 30-role atlas table');
const rows=[];
for(const seed of [1,42,7241,2123456789,9001]){
 worldSeed=seed;generateDistrict();reset();overlay('play');guardianCache.clear();
 for(const kind of guardianKinds){
  const s=guardianPrimary(kind),d=Math.hypot(s.x-spawn.x,s.z-spawn.z);
  assert(d<=600,seed+' '+kind+' lair '+Math.round(d)+' units from spawn');
  assert(offshore(s.x,s.z)>=70&&s.y<=seaLevel-45,'deep, open water');
  guardianCache.clear();const again=guardianPrimary(kind);assert.deepEqual(again,s,'lair is deterministic');
  const cx=Math.floor(s.x/chunkSize),cz=Math.floor(s.z/chunkSize);
  const c=oceanChunk(cx,cz),found=c.pack.filter(e=>e.guardian===kind);
  assert.equal(found.length,1,seed+' '+kind+' exactly one guardian in its chunk');
  assert(found[0].oceanId.startsWith('eco/guardian/'+kind)&&found[0].hp>=10&&found[0].role===guardianRoles[kind]&&found[0].elite2);
  assert.equal(JSON.stringify(c),JSON.stringify(oceanChunk(cx,cz)),'chunk is deterministic with the lair');
  rows.push(seed+':'+kind+':'+Math.round(d));
 }
 assert.notDeepEqual(guardianPrimary('lumen'),guardianPrimary('volt'),'two different lairs');
}
console.log('lair distances '+rows.join(' '));
worldSeed=7241;generateDistrict();reset();overlay('play');guardianCache.clear();mode='play';
// Extras are hashed per 500-unit region.
{let extra=0;for(let gx=-8;gx<=8;gx++)for(let gz=-8;gz<=8;gz++)if(guardianExtra('lumen',gx,gz))extra++;assert(extra>=2&&extra<150,'hashed extras exist: '+extra);}
// Once the rig is owned, the lair is empty.
{const s=guardianPrimary('lumen'),cx=Math.floor(s.x/chunkSize),cz=Math.floor(s.z/chunkSize);
 grantSuit('lumen',false);assert.equal(oceanChunk(cx,cz).pack.filter(e=>e.guardian).length,0,'no guardian once the rig is owned');
 reset();}
// Defeating the Anglerfish for the first time hands over the Lumen rig, once, and it persists.
function defeatGuardian(kind){
 fresh();const s=guardianPrimary(kind),g=newGuardian(kind,s);
 enemies=[g];Object.assign(p,{x:g.x+9,y:g.y,z:g.z});tuneEnemy(g);
 g.flash=0;hit(g,9999,0,1,0);
 return g;
}
for(const [kind,suitId] of [['lumen','lumen'],['volt','volt']]){
 const g=defeatGuardian(kind);
 assert.equal(g.hp,0);assert(suitOwned(suitId)&&suit===suitId,kind+' rig granted and worn');
 assert(suitChange&&suitChange.to===suitId,'pickup animation plays');
 assert(oceanHistory.has('guardian/'+kind+'/fell'));
 const data=saveCampaign();assert(data.ownedSuits.includes(suitId),'persisted');
 const xp0=xp;suit='tide';grantSuit(suitId,false);suit='tide';
 // Second kill gives no second rig announcement (already owned) but still no crash.
 const g2=defeatGuardian(kind);assert(suitOwned(suitId));
}
{const s=guardianPrimary('volt'),cx=Math.floor(s.x/chunkSize),cz=Math.floor(s.z/chunkSize);assert.equal(oceanChunk(cx,cz).pack.filter(e=>e.guardian).length,0,'defeated lair stays empty');}
reset();
// Tough: HP scales with difficulty and level (tuneEnemy) and bites hurt more than a plain foe.
fresh();{const s=guardianPrimary('lumen'),g=newGuardian('lumen',s);preferences.difficulty='easy';tuneEnemy(g);const e=g.maxHp;preferences.difficulty='hard';g.tuneKey=undefined;tuneEnemy(g);const h=g.maxHp;preferences.difficulty='medium';
 assert(h>e&&e>=14,'guardian hp scales: easy '+e+' hard '+h);assert(g.maxHp>=18,'a mini-boss, not a minnow');assert(enemyDamage(g)>=3,'bites take 3+ hearts: '+enemyDamage(g));}
// Anglerfish: lure dims and brightens, wind-up then a bite lunge, darkness pulses.
function stageAngler(distance){
 fresh();const g=newGuardian('lumen',{x:spot.x,z:spot.z,y:spot.y-4});g.x=spot.x;g.z=spot.z;g.y=spot.y;g.homeX=spot.x;g.homeY=spot.y;g.homeZ=spot.z;
 enemies=[g];Object.assign(p,{x:spot.x,y:spot.y,z:spot.z+distance});darkPulses.length=0;
 return g;
}
function runBrain(g,seconds,fn){
 for(let t=0;t<seconds;t+=1/30){
  time+=1/30;g.cool=Math.max(0,g.cool-1/30);
  const ox=p.x-g.x,oy=p.y-g.y,oz=p.z-g.z,d=Math.hypot(ox,oy,oz);
  guardianBrain(g,1/30,d,ox,oy,oz);guardianTick(1/30);advanceSuitEffects(1/30);if(fn&&fn(g))return true;
 }
 return false;
}
{
 let g=stageAngler(40);g.cool=0;const dim=[];runBrain(g,8,()=>{dim.push(g.lure);return false;});
 assert(Math.max(...dim)-Math.min(...dim)>.25,'the lure dims and brightens while idle');
 assert.equal(g.wind,0,'it does not strike from far away');
 g=stageAngler(5);g.cool=0;let winding=false,bitten=false;const hp=health;
 runBrain(g,6,()=>{if(g.wind>0)winding=true;if(health<hp)bitten=true;return bitten;});
 assert(winding,'a wind-up telegraph precedes the bite');assert(bitten,'the lunge bites: '+(hp-health));
 assert(hp-health>=2,'a heavy bite: '+(hp-health));
 g=stageAngler(6);g.cool=3;darkPulses.length=0;let pulses=0;runBrain(g,16,()=>{pulses=Math.max(pulses,darkPulses.length);return false;});
 assert(pulses>=1,'darkness pulses');
 // Blinded: no attack at all.
 g=stageAngler(5);g.cool=0;blindEnemy(g,3);const hp2=health;runBrain(g,2.5);assert.equal(health,hp2,'a blinded anglerfish cannot bite');
}
// Electric Eel: stalks, charges, discharges in a radius; Volt is immune to the arc but not to the bite.
function stageEel(distance){
 fresh();const g=newGuardian('volt',{x:spot.x,z:spot.z,y:spot.y-1.3});g.x=spot.x;g.z=spot.z;g.y=spot.y;g.homeX=spot.x;g.homeY=spot.y;g.homeZ=spot.z;
 g.body.forEach((b,i)=>{b.x=spot.x;b.y=spot.y;b.z=spot.z-i*.5;});
 enemies=[g];Object.assign(p,{x:spot.x,y:spot.y,z:spot.z+distance});
 return g;
}
{
 let g=stageEel(25);runBrain(g,2);assert.equal(g.mode,'hide','it stays coiled while the diver is far');
 g=stageEel(10);const hp=health;let charged=false,zapped=false;const rings=suitFx.rings.length;
 runBrain(g,8,()=>{if(g.wind>0&&g.charge>.5)charged=true;if(health<hp)zapped=true;return zapped;});
 assert.equal(g.mode,'stalk','it uncoils when the diver comes close');assert(charged,'it charges up first');assert(zapped,'then discharges: '+(hp-health));
 assert(suitFx.rings.length>rings,'discharge ring');
 // Volt: the arc does nothing to Sola (it recharges her instead); the bite still lands.
 g=stageEel(8);grantSuit('volt');suitChange=null;voltReserve=.2;g.mode='stalk';g.cool=0;g.nth=0;
 const hp3=health;let discharged=false;
 runBrain(g,7,()=>{if(g.cool>2)discharged=true;return discharged;});
 assert(discharged,'it discharged');assert.equal(health,hp3,'a Volt rig is immune to the eel arc');assert(voltReserve>.4,'and absorbs it: '+voltReserve);
 g=stageEel(3);grantSuit('volt');suitChange=null;g.mode='stalk';g.cool=0;g.nth=1;g.nextBite=false;
 const hp4=health;runBrain(g,8,()=>health<hp4);
 assert(health<hp4,'the bite is not blocked by Volt: '+(hp4-health));
 // Body follows the head at fixed spacing.
 g=stageEel(8);g.mode='stalk';runBrain(g,3);
 for(let i=1;i<g.body.length;i++)assert(Math.hypot(g.body[i].x-g.body[i-1].x,g.body[i].y-g.body[i-1].y,g.body[i].z-g.body[i-1].z)<=.57+1e-6,'segment spacing '+i);
}
// Both guardians draw finite geometry, alive and dead, near and far.
for(const kind of guardianKinds){
 for(const dead of [false,true])for(const distance of [8,40,90]){
  fresh();renderer=fake;preferences.quality='balanced';economy=false;
  const g=kind==='lumen'?stageAngler(8):stageEel(8);renderer=fake;
  if(dead){g.hp=0;g.death={age:3,startY:g.y,roll:1};}
  Object.assign(cam,{x:g.x,y:g.y+2,z:g.z-distance});lxItemN=0;spheres.length=tubes.length=faces.length=0;
  drawEnemy(g);
  for(const prim of [...spheres,...tubes])for(const v of Object.values(prim))if(typeof v==='number')assert(Number.isFinite(v),kind+' finite');
  for(const f of faces)for(const v of f.vertices)for(const c of v)assert(Number.isFinite(c),kind+' face finite');
  if(distance===8&&!dead)assert(spheres.length+tubes.length+faces.length>25,kind+' is a real model: '+(spheres.length+tubes.length+faces.length));
 }
}
renderer=null;
// The anglerfish lure is visible from afar while the body hides.
{fresh();renderer=fake;const g=stageAngler(8);renderer=fake;Object.assign(cam,{x:g.x,y:g.y+2,z:g.z-60});spheres.length=tubes.length=faces.length=0;drawEnemy(g);
 const far=spheres.length+tubes.length+faces.length;Object.assign(cam,{x:g.x,y:g.y+2,z:g.z-12});spheres.length=tubes.length=faces.length=0;drawEnemy(g);
 assert(far<8&&spheres.length+tubes.length+faces.length>far*5,'far away only the lure shows: '+far);renderer=null;}

// ---- Suit damage identity: each rig hits far harder in its own niche (suitEdge, applied inside hit) -------------
{arena();const e=foe(0);place(e,0,0,3,50);
 // hit() scales by the edge: same shot, edge 2 -> twice the damage.
 hit(e,1,0,0,0,1);const one=50-e.hp;e.flash=0;e.hp=50;hit(e,1,0,0,0,2);assert(Math.abs((50-e.hp)-2*one)<1e-9,'hit() multiplies by the edge');
 place(e,0,0,3,50);
 assert.equal(suitEdge(e,'tide'),1,'Tide is the plain all-rounder');
 const bPlain=suitEdge(e,'breaker',{dist:3.5}),bNear=suitEdge(e,'breaker',{dist:1});
 e.sentinel=true;const bMetal=suitEdge(e,'breaker',{dist:3.5});const vMetal=suitEdge(e,'volt');delete e.sentinel;
 assert(bNear>=bPlain*1.4&&bMetal>=bPlain*1.5&&vMetal>=1.5,'Breaker point blank and vs plating, Volt vs metal: '+[bPlain,bNear,bMetal,vMetal]);
 assert(suitEdge(e,'arc',{struck:4})>=1.6&&suitEdge(e,'arc',{struck:1})===1,'Arc grows with the circuit');
 e.frozen=1;assert(suitEdge(e,'frost')>=1.5,'Frost shatters the frozen');e.frozen=0;
 e.burn=1;assert(suitEdge(e,'thermal')>=1.25,'Thermal sears the burning');e.burn=0;
 e.stun=1;assert(suitEdge(e,'volt')>=1.3,'Volt hits the stunned harder');e.stun=0;
 e.y=seaLevel-300/metersPerUnit;const lShallow=suitEdge(e,'lumen');e.y=seaLevel-800/metersPerUnit;const lDeep=suitEdge(e,'lumen');e.blind=2;const lDeepBlind=suitEdge(e,'lumen');e.blind=0;
 assert(lShallow===1&&lDeep>=1.75&&lDeepBlind<=2.6+1e-9&&lDeepBlind>lDeep,'Lumen is strongest in the deep and vs blinded foes: '+[lShallow,lDeep,lDeepBlind]);
}
// ---- Breaker quake: the slam shakes the seabed, staggering foes on the floor in a wider ring ---------------------
{arena();grantSuit('breaker');suitChange=null;
 const fl=(x,z)=>bottomAt(spot.x+x,spot.z+z);
 Object.assign(p,{x:spot.x,y:fl(0,0)+2.2,z:spot.z});
 const played=[],realPlay=vfx.play;vfx.play=(n,...a)=>(played.push(n),realPlay(n,...a));
 place(foe(0),5.2,fl(5.2,0)+.8-spot.y,0);         // on the floor, beyond the 3.9 shock but inside the 6.5 quake
 place(foe(1),-5.2,fl(-5.2,0)+7-spot.y,0);        // same distance, but swimming high above the floor
 place(foe(2),0,fl(0,9)+.8-spot.y,9);              // on the floor, outside the quake
 waterShot(false);vfx.play=realPlay;
 assert(played.includes('quake')&&suitFx.quake&&suitFx.quake.grounded,'the slam plays the seabed quake: '+played);
 assert(foe(0).hp<10&&foe(0).cool>=.6,'a foe on the seabed is shaken: '+foe(0).hp);
 assert(foe(1).hp===10&&foe(2).hp===10,'foes off the floor or outside the ring are not');
 assert(suitFx.rings.some(r=>Math.abs(r.y-(fl(0,0)+.15))<.2),'dust rings run along the floor');
 // Far above the floor only a weak water tremor shows and nothing is shaken.
 arena();grantSuit('breaker');suitChange=null;Object.assign(p,{x:spot.x,y:fl(0,0)+30,z:spot.z});const pl2=[];vfx.play=(n,...a)=>(pl2.push([n,a[3]&&a[3].kind]),realPlay(n,...a));
 waterShot(false);vfx.play=realPlay;assert(pl2.some(([n,k])=>n==='quake'&&k==='water')&&!suitFx.quake.grounded&&suitFx.quake.shaken===0,'mid-water: a tremor only');
}
// ---- The abyss: below 750 m only the Lumen rig sees -------------------------------------------------------------
{fresh();suit='tide';const deep=()=>{for(let i=0;i<90;i++)tickAbyss(1/30);return abyssShade();};
 p.y=seaLevel-300/metersPerUnit;let a=deep();assert(a.amount<.01&&a.range>90&&!abyssBlind(),'no abyss at 300 m');
 p.y=seaLevel-740/metersPerUnit;a=deep();assert(a.amount>.1&&a.amount<.9,'it closes in around 740 m: '+a.amount);
 p.y=seaLevel-800/metersPerUnit;a=deep();assert(a.amount>.9&&a.range<10&&abyssBlind(),'Tide is blind at 800 m: '+[a.amount,a.range]);
 grantSuit('lumen');suitChange=null;a=deep();assert(a.range>=lumenRadius()&&a.range>20&&!abyssBlind(),'Lumen sees with its lamp at 800 m: '+a.range);
 suit='tide';p.y=seaLevel-300/metersPerUnit;a=deep();assert(a.amount<.02&&a.range>90,'the abyss lifts again');
}

// ---- HUD, ability list, pack, language -----------------------------------------------------------------
fresh();grantSuit('volt');suitChange=null;heatHudSig='';heatHudSync();advanceSuitEffects(.016);
for(const id of suitExtra){suit=id;grantSuit(id,false);const list=abilityList();assert(list.some(a=>a.id==='fire'&&a.name===suits[id].name),id+' fire slot');}
suit='thermal';assert.equal(typeof updateInstruments,'function');
{const entries=packEntries('suits').map(e=>e.key);for(const id of suitExtra)assert(entries.includes(id),id+' in the Gear tab');
 assert(packEntries('suits').find(e=>e.key==='volt').item.description.includes('Chain lightning'));}
preferences.language='de';
assert.equal(localize('Ember shot'),'Glutschuss');assert.equal(localize('Chain lightning'),'Kettenblitz');assert.equal(localize('Light flash'),'Lichtblitz');
assert.equal(localize('Electric Eel'),'Zitteraal');assert.equal(localize('Abyssal Anglerfish'),'Tiefsee-Anglerfisch');
assert(/Hitze/.test(suitBlurb('thermal'))&&/Zitter|Strom|Statisch/.test(suitBlurb('volt')),'German blurbs');
assert(/Thermoanzug/.test(thermalForgeHTML())||suitOwned('thermal')===false,'German forge text');
preferences.language='en';
// Foley recipes exist and are well formed.
for(const name of ['thermal','emberBurst','lumen','flash','volt','discharge','eruption','anglerWind','anglerStrike','darkPulse','eelWind','eelStrike','eelZap']){
 const design=foley[name];assert(design,'foley '+name);
 for(const layers of Object.values(design))for(const row of layers){assert.equal(row.length,5,name);assert(row.every(Number.isFinite),name);}
}
console.log('suits2 ok');
})()`,sandbox);
{const renderSrc=read('src/renderer.js');assert(/abyssShade\(\)/.test(renderSrc)&&/tunnelShade\(\)/.test(renderSrc),'the renderer folds the abyss into the darkness uniform');}
console.log('Passed suits2: traits, contract, ownership, heat, calderas, forge, Lumen, Volt, guardians, drawing');
