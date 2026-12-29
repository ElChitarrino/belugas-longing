'use strict';
// Suit and attack economy: Frost cannot freeze for ever (thaw immunity, no re-extension, bosses 1 s then 8 s immune), Thermal
// burn ticks do not cancel wind-ups, suit resist works at 2-5 damage (carry) but a hit never drops below 1, and every attack's
// damage per 100 stamina sits in a band (tail whip is no longer 2x everything else). Nominal numbers exclude Thermal burn and Frost brittle bonus. Run with node tests/suit-economy.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();mode='play';preferences.motion=false;
const fresh=()=>{reset();mode='play';preferences.motion=false;time=50;stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;lock=null;shots=[];resetSuitFx();
 Object.assign(p,{x:0,y:-30,z:300,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});swimYaw=0;for(const e of enemies)if(Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<60)e.x+=500;};
function openSpot(){for(let z=900;z<2400;z+=37)for(let x=-800;x<800;x+=41)if(!blocked(x,z,.5,-20)&&!blocked(x,z+8,.5,-20)&&!blocked(x+4,z+4,.5,-20))return {x,y:-20,z};throw Error('no open water')}
const spot=openSpot(),idx=enemies.findIndex(e=>e.hp>0&&!e.boss&&!e.role&&enemies.indexOf(e)!==3&&enemies.indexOf(e)>10);
let foe=enemies[idx];
const arena=()=>{fresh();foe=enemies[idx];Object.assign(p,{x:spot.x,y:spot.y,z:spot.z});for(const e of enemies)if(e!==foe&&Math.hypot(e.x-spot.x,e.y-spot.y,e.z-spot.z)<80)e.x+=600;
 Object.assign(foe,{x:spot.x,y:spot.y,z:spot.z+6,hp:1000,maxHp:1000,flash:0,wind:0,lunge:0,spinT:0,comboLeft:0,cool:0,frozen:0,chill:0,cold:0,thaw:0,burn:0,burnT:.75,death:undefined,boss:false,elite2:false,biome:undefined});};

// ---- Frost: thaw immunity ---------------------------------------------------------------------
arena();
assert(chillEnemy(foe)===false&&chillEnemy(foe)===true,'two shots still freeze a fresh foe');
const len=foe.frozen;assert(len>=2);
assert.equal(freezeEnemy(foe),false,'a frozen foe is not re-frozen');assert.equal(foe.frozen,len,'and its ice is not extended');
let t=0;while(foe.frozen>0&&t<9){frostTick(foe,.1);t+=.1}
assert(foe.thaw>=3,'ice breaking starts the thaw immunity: '+foe.thaw);
assert.equal(chillEnemy(foe),false);assert.equal(chillEnemy(foe),false,'inside the immunity window the second shot only chills');
assert(!(foe.frozen>0)&&foe.chill>0,'chilled, not frozen');
assert.equal(freezeEnemy(foe),false,'frost nova is refused too');
advanceSuitEffects(3.1);assert.equal(foe.thaw,0,'immunity runs out');
assert.equal(freezeEnemy(foe),true,'and the foe can be frozen again');
// Boss: 1 s frozen, then 8 s immune.
arena();foe.boss=true;freezeEnemy(foe,2);assert.equal(foe.frozen,1);
t=0;while(foe.frozen>0&&t<9){frostTick(foe,.1);t+=.1}assert(foe.thaw>=8,'bosses stay immune for 8 s: '+foe.thaw);
// Uptime: two Frost shots per second for 40 s keep a plain foe frozen well under half the time, a boss about a tenth.
function uptime(boss){arena();foe.boss=boss;let up=0,hits=0;const dt=1/30;
 for(let i=0;i<40*30;i++){time+=dt;if(i%15===0){chillEnemy(foe);}if(foe.frozen>0)up+=dt;frostTick(foe,dt);advanceSuitEffects(dt);foe.hp=1000;}
 return up/40}
const plainUp=uptime(false),bossUp=uptime(true);
assert(plainUp<.45&&plainUp>.15,'plain foe frozen '+Math.round(plainUp*100)+'% (was 83%)');
assert(bossUp<.15,'boss frozen '+Math.round(bossUp*100)+'% (was 48%)');
foe.boss=false;

// ---- Thermal burn does not cancel wind-ups ----------------------------------------------------
arena();igniteEnemy(foe);foe.wind=.5;foe.lunge=.2;foe.spinT=.3;foe.comboLeft=2;foe.burnT=.01;
const hp0=foe.hp;advanceSuitEffects(.05);
assert(foe.hp<hp0,'the burn ticked');assert.equal(foe.wind,.5,'burn keeps the wind-up');assert.equal(foe.lunge,.2);assert.equal(foe.spinT,.3);assert.equal(foe.comboLeft,2);
assert.equal(foe.flash,0,'burn starts no hit flash, so the next shot lands');

// ---- Resist works on small hits, never below 1 ------------------------------------------------
function avg(id,amount,n=1000){suit=id;suitChange=null;resistBank=0;let sum=0,min=99;for(let i=0;i<n;i++){const r=suitReduce('combat',amount);sum+=r;min=Math.min(min,r)}suit='tide';return {mean:sum/n,min}}
for(const [id,r] of [['frost',.1],['thermal',.15],['breaker',.25]])for(const a of [2,3,4,5]){
 const o=avg(id,a);assert(Math.abs(o.mean-a*(1-r))<.02,id+' '+a+': mean '+o.mean+' vs '+a*(1-r));assert(o.min>=1);}
assert.equal(avg('frost',1).mean,1,'a 1-damage hit is always 1');assert.equal(avg('breaker',1).min,1);
resistBank=0;suit='tide';assert.equal(suitReduce('combat',3),3,'no resist, no change');
assert.equal(suitReduce('drowning',3),3);

// ---- Damage per 100 stamina -------------------------------------------------------------------
const per=id=>{const s=suits[id];return s.traits.damage*100/(s.cost*s.traits.staminaCost)};
const single={tide:1*100/suits.tide.cost,tide_charged:3*100/chargedCost,breaker:per('breaker'),arc:per('arc'),frost:per('frost'),thermal:per('thermal'),lumen:per('lumen'),volt:per('volt')};
const lo=Math.min(...Object.values(single)),hi=Math.max(...Object.values(single));
assert(hi/lo<=1.6,'single-target spread '+(hi/lo).toFixed(2)+': '+JSON.stringify(single));
const whip=whipTuning.damage*100/whipTuning.cost;
assert(whip<=hi*1.05&&whip>=lo,'one target costs the whip about what the best shot costs: '+whip.toFixed(1)+' per 100');
assert(whipTuning.reach>=3.5&&whipTuning.damage>=2,'it still clears a crowd and still breaks guards (2 damage)');
console.log('suit economy per 100 stamina',JSON.stringify(single),'whip',whip.toFixed(1),'frost uptime',Math.round(plainUp*100)+'%/'+Math.round(bossUp*100)+'%');
})()`,sandbox);
console.log('Passed suit-economy: frost thaw immunity, burn keeps wind-ups, resist carry, per-stamina spread');
