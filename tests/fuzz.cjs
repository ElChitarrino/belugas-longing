'use strict';
// Seeded random play: keys, combat, damage, teleports, pauses and save/load round trips for several
// minutes of game time. Fails on any exception or non-finite state. Same seeds, same run, every time.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const SEEDS=[7241,18,90210],FRAMES=Number(process.env.FUZZ_FRAMES)||9000;
vm.runInContext(`
const SEEDS=${JSON.stringify(SEEDS)},FRAMES=${FRAMES};
const KEYS=['KeyW','KeyA','KeyS','KeyD','Space','KeyC','ShiftLeft','KeyR','KeyF','KeyP','KeyE','KeyQ','KeyL','KeyH','KeyZ','KeyX'];
const finite=(o,names,where)=>{for(const n of names)assert(Number.isFinite(o[n]),where+': '+n+' is '+o[n])};
let ran=0,actions={};
for(const seed of SEEDS){
 let s=seed>>>0;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
 worldSeed=seed;generateDistrict();reset();overlay('play');resize();
 const note=name=>actions[name]=(actions[name]||0)+1;
 for(let f=0;f<FRAMES;f++){
  const r=rand();
  try{
   if(r<.10){const k=KEYS[Math.floor(rand()*KEYS.length)];if(rand()<.6){press(k);note('press')}else{keys.delete(k);note('release')}}
   else if(r<.12&&enemies.length){const e=enemies[Math.floor(rand()*enemies.length)];if(e.hp){Object.assign(p,{x:e.x-2,y:e.y,z:e.z});hit(e,1+Math.floor(rand()*3),1,0);note('hit')}}
   else if(r<.125){damage('combat');note('damage')}
   else if(r<.13){const o=activeObjective?.();if(o&&Number.isFinite(o.x)){Object.assign(p,{x:o.x+(rand()-.5)*3,y:o.y,z:o.z+(rand()-.5)*3});note('teleport')}}
   else if(r<.1305){Object.assign(p,{x:(rand()-.5)*900,y:5+rand()*90,z:(rand()-.5)*900});note('wander')}
   else if(r<.1312){const data=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(data);note('reload')}
   else if(r<.1318){overlay('pause');overlay('play');note('pause')}
   else if(r<.1322){keys.clear();note('clear')}
   else if(r<.1328){forge.levels=forge.levels.map(()=>Math.floor(rand()*4));forge.worn=[0,1,2].map(j=>{const id=j*2+Math.floor(rand()*2);return forge.levels[id]?id:-1});note('regear')}
   time+=1/60;update(1/60);ran++;
   if(f%75===0){render();note('render')}
  }catch(error){error.message='seed '+seed+' frame '+f+': '+error.message;throw error}
  if(f%30===0){
   finite(p,['x','y','z','vx','vy','vz'],'seed '+seed+' frame '+f);
   finite(cam,['x','y','z'],'camera seed '+seed+' frame '+f);
   assert(Number.isFinite(health)&&health>=0&&health<=vitality,'health '+health+' of '+vitality);
   assert(Number.isFinite(stamina)&&stamina>=0&&stamina<=100.001,'stamina '+stamina);
   assert(Number.isFinite(breath),'breath '+breath);
   for(const e of enemies)if(e.hp){finite(e,['x','y','z','hp'],'enemy '+e.kind+' seed '+seed+' frame '+f)}
   finite(buddy,['x','y','z'],'mote seed '+seed+' frame '+f);
  }
 }
}
console.log('Passed fuzz: '+ran+' frames over '+SEEDS.length+' seeds, '+JSON.stringify(actions));
`,sandbox);
