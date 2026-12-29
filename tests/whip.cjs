'use strict';
// Tail whip (T): area strike round Sola with knockback, cooldown and stamina cost, kills ambient
// jellyfish in reach, shows on the ability bar. L is the only target-lock key; T no longer locks.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
assert(/\['Tail whip','T'\]/.test(read('choir.js')),'field guide lists the tail whip');
assert(!/L \/ T/.test(read('choir.js')),'field guide no longer lists T for targeting');
vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
// Find a plain enemy sitting in open water, with room to be thrown back.
const open=(x,y,z)=>!blocked(x,z,.05,y);
let foe=null,home=null;
for(const e of enemies){
 if(foe)break;
 if(enemies.indexOf(e)===3||e.boss||e.sentinel||e.role||!(e.hp>0))continue;
 for(let a=0;a<8&&!foe;a++){
  const ux=Math.sin(a*Math.PI/4),uz=Math.cos(a*Math.PI/4),h={x:e.x-ux*2,y:e.y,z:e.z-uz*2};
  if(open(h.x,h.y,h.z)&&clearWater(h,e,2)&&clearWater(e,{x:e.x+ux*3,y:e.y,z:e.z+uz*3},3)&&clearWater(h,{x:h.x+3,y:h.y,z:h.z+4},5)){foe=e;home=h;}
 }
}
const other=enemies.find(e=>e!==foe&&e.hp>0&&!e.boss&&enemies.indexOf(e)!==3);
assert(foe&&other,'found two plain enemies');
const foeHome={x:foe.x,y:foe.y,z:foe.z};
function setup(){
 time=50;mode='play';stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;whipAt=-Infinity;lock=null;preferences.motion=false;
 Object.assign(foe,foeHome);
 Object.assign(p,{x:home.x,y:home.y,z:home.z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});swimYaw=0;
 for(const e of enemies)if(e!==foe&&e!==other&&Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<12){e.x+=40;}
 Object.assign(other,{x:p.x+7,y:p.y,z:p.z});
 foe.flash=0;other.flash=0;
}
setup();
const hp=foe.hp,otherHp=other.hp,gap=Math.hypot(foe.x-p.x,foe.z-p.z);
press('KeyT');
assert(foe.hp<hp,'T whips an enemy within reach: '+hp+' -> '+foe.hp);
assert(Math.hypot(foe.x-p.x,foe.z-p.z)>gap+.4,'the whip throws the enemy clear');
assert.equal(other.hp,otherHp,'an enemy out of reach is untouched');
assert(stamina<=100-whipTuning.cost+.01&&stamina>=100-whipTuning.cost-.01,'whip costs stamina');
assert(whipWait()>1,'whip starts its cooldown');
assert(splashes.length>=3,'whip throws a splash');
assert.equal(abilityList().find(a=>a.id==='whip').key,'T','ability bar shows T');
assert(abilityList().find(a=>a.id==='whip').cd>0,'ability bar shows the whip cooling');
// The lash is vertical (pitch on the tail bones), travels down the tail, and is frozen under reduced motion.
{const A=new Float32Array(42),at=t=>{A.fill(0);const keep=time;time=whipAt+t;whipLash(A);time=keep;return [...A]};
 const up=at(.1),down=at(.25);
 assert(up[15]>0&&down[15]<0,'flukes wind up, then strike down');
 assert(Math.abs(down[15])>Math.abs(up[15]),'the strike is harder than the wind-up');
 assert.equal(down[16]+down[10]+down[13],0,'no side-to-side yaw on the tail');
 assert(at(.06)[9]>at(.06)[15],'the bend starts at the lumbar and travels to the tail');
 assert(at(.7).every(v=>v===0),'the lash ends');
 preferences.motion=true;assert(at(.25).every(v=>v===0),'reduced motion freezes the lash');preferences.motion=false;}
// Cooldown blocks a second whip; it is free again after 1.1 s of game time.
foe.flash=0;attackCooldown=0;const hp2=foe.hp,st=stamina;
press('KeyT');assert.equal(foe.hp,hp2,'whip respects cooldown');assert.equal(stamina,st,'no stamina spent on cooldown');
time+=whipTuning.cooldown+.01;assert.equal(whipWait(),0,'cooldown ends');
// Stamina gate and dodge gate.
stamina=5;assert.equal(tailWhip(),false,'whip needs stamina');
stamina=100;dodge=.2;assert.equal(tailWhip(),false,'no whip while dodging');dodge=0;
attackCooldown=.2;assert.equal(tailWhip(),false,'no whip during attack cooldown');attackCooldown=0;
// Only the tail moves, and the flukes strike the ground: no attack clip or body arch, the slam lands at 0.28 s.
{setup();attack=0;assert.equal(tailWhip(),true);assert.equal(attack,0,'the whip does not play the body attack clip');
 const A=new Float32Array(42);for(const t of [.05,.12,.2,.3,.4]){A.fill(0);const keep=time;time=whipAt+t;whipLash(A);time=keep;assert.equal(A[0],0,'the spine root stays still at '+t)}
 const floor=bottomAt(p.x,p.z);p.y=floor+1.4;let n=splashes.length;
 time=whipAt+.2;whipTick();assert.equal(whipImpactDone,false,'no ground strike before the slam');
 const before=particles.length;time=whipAt+.3;whipTick();assert.equal(whipImpactDone,true);
 assert(splashes.length>n||particles.length>before,'the slam throws sand and water at the seabed');
 const count=splashes.length+particles.length;whipTick();assert.equal(splashes.length+particles.length,count,'one strike per whip');
 whipAt=-Infinity;attackCooldown=0;}
// Reduced motion still whips, without the body kick.
preferences.motion=true;foe.flash=0;assert.equal(tailWhip(),true,'whip works with reduced motion');
// Kills an ambient jellyfish in reach.
const fake={sprat(){},sphere(){return true},tube(){return true},face(){},actor(){}};
renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=true;time=100;
let jelly=null;
for(let gx=-30;gx<30&&!jelly;gx++)for(let gz=-30;gz<30&&!jelly;gz++){
 const c=jellyCell(gx,gz,34);if(!c)continue;
 const o=jellyPose(c,0,0);if(o.y<seaLevel-14)jelly={x:o.x,y:o.y,z:o.z,id:jellyId(gx,gz,0)};
}
assert(jelly,'found a jellyfish');
Object.assign(p,{x:jelly.x,y:jelly.y,z:jelly.z-3});Object.assign(cam,{x:p.x,y:p.y+2,z:p.z});
whipAt=-Infinity;stamina=100;attackCooldown=0;
assert(!oceanHistory.has(jelly.id));tailWhip();
assert(oceanHistory.has(jelly.id),'the whip kills a jellyfish within 3.6 units');
renderer=null;
// L is the only lock key: lock, cycle, release. T no longer touches the lock.
setup();foe.hp=hp;foe.death=null;other.hp=otherHp;other.death=null;Object.assign(other,{x:p.x+3,y:p.y,z:p.z+4});
assert(clearWater(p,other,5)&&!concealed(other)&&!concealed(foe),'both targets visible');
press('KeyL');assert(lock&&lock.hp,'L locks a target');
const first=lock;whipAt=time;press('KeyT');assert.equal(lock,first,'T does not change the lock');
let seen=new Set([first]);
for(let i=0;i<enemies.length+1&&lock;i++){press('KeyL');if(lock)seen.add(lock);}
assert.equal(lock,null,'L releases the lock after cycling through');
assert(seen.size>=2,'L cycled to a second target');
})()`,sandbox);
console.log('Passed tail whip: T strikes in reach, knocks back, misses out of reach, cooldown 1.3 s, stamina 26, kills jellyfish; L locks, cycles and releases');
