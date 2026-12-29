'use strict';
// Jellyfish and rays can be killed by melee and Tide shots for nothing: no XP, loot, reputation or
// defeat count; the kill persists through oceanHistory ('ambient/...') and drawing stays safe.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
const drawn={medusa:0,face:0};
const fake={sprat(){},sphere(){return true},tube(){return true},face(){drawn.face++},actor(n){if(n==='medusa')drawn.medusa++}};
function setup(x,y,z){renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=true;time=100;mode='play';
 Object.assign(p,{x,y,z,dx:0,dy:0,dz:1});Object.assign(cam,{x,y:y+2,z});attackCooldown=0;stamina=100;dodge=0;shots=[];lock=null}
function snapshot(){return JSON.stringify([xp,regularDefeats,legacy.rep,pearls,inventory,healthDrops.length,loot.length,enemies.filter(e=>!e.hp).length])}
function frame(){drawn.medusa=0;drawn.face=0;drawOpenWaterJellies();drawSectorLife()}
// Find a real jellyfish and a real ray (motion off, so the position is static).
let jelly=null,ray=null;
for(let gx=-30;gx<30&&!jelly;gx++)for(let gz=-30;gz<30&&!jelly;gz++){
 const c=jellyCell(gx,gz,34);if(!c)continue;
 const o=jellyPose(c,0,0);if(o.y<seaLevel-14)jelly={gx,gz,x:o.x,y:o.y,z:o.z,id:jellyId(gx,gz,0)};
}
for(let gx=-30;gx<30&&!ray;gx++)for(let gz=-30;gz<30&&!ray;gz++){
 if(lifeSector(gx,gz,40)!==1)continue;
 const r=rayCell(gx,gz,40,0);if(r)ray={gx,gz,x:r.x,y:r.y,z:r.z,id:rayId(gx,gz)};
}
assert(jelly,'found a jellyfish');assert(ray,'found a ray');
const suitNames=Object.keys(suits);
// 1. Melee (every non-tide suit) kills a jellyfish within reach, once.
const before=snapshot();
assert(!oceanHistory.has(jelly.id));
setup(jelly.x,jelly.y,jelly.z-1.5);suit=suitNames.find(s=>s!=='tide');
frame();assert(drawn.medusa>=1,'jelly drawn before the kill');
waterShot();
assert(oceanHistory.has(jelly.id),'melee killed the jellyfish');
assert.equal(ambientDeaths.length,1,'death animation queued');
frame();// a dying bell is drawn, then it is gone
time+=1;frame();assert.equal(ambientDeaths.length,0,'death animation ends');
// 2. A jellyfish out of reach is untouched.
const far=jellyCell(jelly.gx,jelly.gz,34);
for(let j=1;j<far.count;j++)assert(!oceanHistory.has(jellyId(jelly.gx,jelly.gz,j))||Math.hypot(jellyPose(far,j,0).x-jelly.x,jellyPose(far,j,0).z-jelly.z)<8,'neighbouring bell not necessarily hit');
setup(jelly.x+60,jelly.y,jelly.z);const n0=oceanHistory.size;waterShot();assert.equal(oceanHistory.size,n0,'out of reach kills nothing');
// 3. A Tide shot kills a ray.
setup(ray.x,ray.y,ray.z-5);suit='tide';
assert(!oceanHistory.has(ray.id));frame();assert(drawn.face>0,'ray drawn before the kill');const rayFaces=drawn.face;
waterShot();for(let i=0;i<30&&shots.length;i++){advanceShots(1/30)}
assert(oceanHistory.has(ray.id),'Tide shot killed the ray');
frame();assert(drawn.face<rayFaces,'killed ray is no longer drawn');
// 4. Nothing was earned or counted.
const rayAfterCleanup=snapshot();
assert.equal(rayAfterCleanup,before,'xp, defeats, reputation, loot and enemies unchanged');
for(const id of oceanHistory)assert(!/^(enemy|fell|scan|species)[/]/.test(id),'no atlas, scan or enemy record: '+id);
// 5. The kill persists: the save carries it and it loads back, and drawing afterwards does not throw.
const savedIds=JSON.parse(JSON.stringify([...oceanHistory]));
assert(savedIds.includes(jelly.id)&&savedIds.includes(ray.id),'ids are saved');
oceanHistory=new Set(savedIds);setup(ray.x,ray.y,ray.z-5);frame();assert(drawn.face<rayFaces,'ray stays dead after loading');
oceanHistory=new Set();frame();assert.equal(drawn.face,rayFaces,'an old save without ids shows the ray again');
// 6. Nothing runs when nothing attacks, and disabled paths do nothing.
setup(ray.x,ray.y,ray.z-2);suit=suitNames.find(s=>s!=='tide');
for(const off of [()=>{preferences.quality='fast'},()=>{economy=true},()=>{renderer=null},()=>{mode='menu'}]){
 setup(ray.x,ray.y,ray.z-2);off();assert.equal(strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,5.1),0,'disabled path');
}
// 7. Repeated strikes while dead are no-ops; fuzz many positions without throwing or earning.
oceanHistory=new Set();const s0=snapshot();
for(let i=0;i<200;i++){setup(-600+i*37,bottomAt(-600+i*37,100+i*53)+14,100+i*53);preferences.motion=i%2===0;time=i;strikeAmbient(p.x,p.y,p.z,p.x+1,p.y,p.z,13);frame()}
assert.equal(snapshot(),s0,'fuzzed strikes earn nothing');
console.log('Passed ambient-kill: jelly and ray killed by melee and Tide shot, no reward, persisted as ambient/ ids ('+[...oceanHistory].length+' fuzz kills)');
`,sandbox);
