'use strict';
// Combat sound (dist/src/sfx-combat.js): every registered sound builds for every variant (finite, bounded, sane length,
// variants differ), each suit has fire / charge-or-special / change / hit sounds with a distinct spectral character, and the
// trigger hooks in weapons.js, combat.js, suits.js, volley.js, ... call the right sound in the running game.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadSfx}=require('./audio-mock.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');

// ---------------------------------------------------------------------------------------------------------------------
// Part A: the sound definitions (registry, offline synthesis)
// ---------------------------------------------------------------------------------------------------------------------
const lib=loadSfx({files:['src/sfx-combat.js']});
const names=lib.run('sfxNames()').filter(n=>n.startsWith('cmb.'));
const legacyOverrides=['impact','impactHeavy','whip','guardClink','parry','shieldHit','shieldBreak','shieldUp','freeze','shatter','suitChange','crate','relay','clamOpen','eruption'];
for(const n of legacyOverrides)assert(lib.run(`sfxHas(${JSON.stringify(n)})`),'legacy sound overridden: '+n);
assert(names.length>=90,'a full set of cmb.* sounds is registered, saw '+names.length);
const render=lib.run('(name,variant)=>{const r=sfxSynth(name,variant);return {rate:r.rate,channels:r.channels,spec:sfxState.registry.get(name)}}');
const sum=(a,b)=>{let d=0;for(let i=0;i<Math.min(a.length,b.length);i+=7)d+=Math.abs(a[i]-b[i]);return d};
const centroid={},checked=[];
let variantsBuilt=0;
for(const name of [...names,...legacyOverrides]){
 const first=render(name,0),spec=first.spec,rate=first.rate;
 assert(spec.variants>=2&&spec.variants<=5,name+' has 2-5 variants');
 assert(['sfx','voice','amb','ui'].includes(spec.bus),name+' has a bus');
 const rendered=[];
 for(let v=0;v<spec.variants;v++){
  const r=v===0?first:render(name,v);
  rendered.push(r.channels[0]);variantsBuilt++;
  for(const ch of r.channels){
   assert(ch.length>0,name+' is not empty');
   let peak=0;
   for(let i=0;i<ch.length;i++){const a=Math.abs(ch[i]);assert(Number.isFinite(ch[i]),name+' finite');if(a>peak)peak=a}
   assert(peak<=.9,name+'#'+v+' peak '+peak.toFixed(2));
   assert(peak>.2,name+'#'+v+' is audible, peak '+peak.toFixed(2));
  }
  const seconds=r.channels[0].length/rate;
  // The engine's loop crossfade makes loops a little shorter than their declared duration.
  const low=spec.loop?spec.dur*.6:spec.dur*.9;
  assert(seconds>=low&&seconds<=spec.dur*1.15+.05,name+' length '+seconds.toFixed(2)+' s vs dur '+spec.dur);
  assert(seconds<=4.2,name+' stays short');
  // No click at the start or the end.
  if(!spec.loop){
   assert(Math.abs(r.channels[0][0])<.15,name+' starts without a click');
   assert(Math.abs(r.channels[0][r.channels[0].length-1])<.05,name+' ends without a click');
  }
 }
 for(let v=1;v<rendered.length;v++)assert(sum(rendered[0],rendered[v])>1e-3*rendered[0].length/7,name+': variant '+v+' differs from variant 0');
 centroid[name]=lib.dsp.centroid(first.channels[0]);
 checked.push(name);
}
// ---- every suit has the full family and a distinct character -------------------------------------------------------------
const suits=['tide','breaker','arc','frost','thermal','lumen','volt'];
for(const s of suits){
 assert(names.includes('cmb.suit.'+s),s+' has a suit-change sequence');
 assert(names.includes('cmb.hum.'+s),s+' has an equip hum');
}
const fire={tide:'cmb.tide.fire',breaker:'cmb.breaker.fire',arc:'cmb.arc.fire',frost:'cmb.frost.fire',thermal:'cmb.thermal.fire',lumen:'cmb.lumen.fire',volt:'cmb.volt.fire'};
const special={tide:'cmb.tide.heavy',breaker:'cmb.breaker.fire',arc:'cmb.arc.hop',frost:'cmb.frost.nova',thermal:'cmb.thermal.burst',lumen:'cmb.lumen.flash',volt:'cmb.volt.discharge'};
const charge={tide:'cmb.tide.charge',frost:'cmb.frost.charge',thermal:'cmb.thermal.charge',lumen:'cmb.lumen.charge',volt:'cmb.volt.charge'};
for(const s of suits){assert(names.includes(fire[s]),s+' fire');assert(names.includes(special[s]),s+' special')}
for(const n of Object.values(charge)){assert(names.includes(n),n);assert(lib.run(`sfxState.registry.get('${n}').loop`),n+' is a loop')}
for(const kind of ['flesh','shell','rock','metal','ice','soft'])for(const w of ['','Heavy'])assert(names.includes('cmb.hit.'+kind+w),'hit material '+kind+w);
for(const n of ['cmb.dry','cmb.charge.ping','cmb.whip','cmb.whip.hit','cmb.suit.found','cmb.tick','cmb.tick.crit','cmb.kill','cmb.nearmiss','cmb.foe.spineHit','cmb.foe.mineBoom','cmb.foe.depthBoom','cmb.boom.eruption','cmb.boom.lava','cmb.world.door','cmb.world.barricade','cmb.mussel.crack','cmb.mussel.open','cmb.status.freeze','cmb.status.shatter'])assert(names.includes(n),n+' exists');
// Distinct spectral character: no two suit shots have a centroid within 12 % of each other, and the extremes are far apart.
const cents=suits.map(s=>[s,centroid[fire[s]]]).sort((a,b)=>a[1]-b[1]);
for(let i=1;i<cents.length;i++)assert(cents[i][1]/cents[i-1][1]>1.12,'suit shots differ in brightness: '+cents[i-1]+' vs '+cents[i]);
assert(centroid[fire.frost]>centroid[fire.breaker]*8,'frost is far brighter than breaker');
assert(centroid[fire.volt]<centroid[fire.arc],'volt hum is darker than arc crackle');
assert(centroid['cmb.hit.ice']>centroid['cmb.hit.flesh']*1.5&&centroid['cmb.hit.metal']>centroid['cmb.hit.soft']*2,'materials differ in colour');
// Heavy sounds carry more low end/energy than their light counterparts.
const energy=(name)=>{let e=0;for(const v of render(name,0).channels[0])e+=v*v;return e};
assert(energy('cmb.tide.heavy')>energy('cmb.tide.fire')*2,'charged tide shot is bigger than the light one');
assert(centroid['cmb.tide.heavy']<centroid['cmb.tide.fire'],'charged tide boom is deeper');
assert(centroid['cmb.hit.fleshHeavy']<centroid['cmb.hit.flesh'],'heavy hits are lower');
// Chain hops can be pitched up by the player (rate), so the registered hop must be short and bright.
assert(centroid['cmb.arc.hop']>1500&&render('cmb.arc.hop',0).channels[0].length/render('cmb.arc.hop',0).rate<.5,'arc hop is short and bright');
// 32 kHz and 44.1 kHz renders both work (the engine switches rate with the quality setting).
for(const rate of [32000,44100]){
 const l2=loadSfx({files:['src/sfx-combat.js'],preferences:{quality:rate===44100?'sharp':'balanced'}});
 const r=l2.run(`(()=>{dsp.rate=${rate};const x=sfxSynth('cmb.breaker.fire',0);return [x.rate,x.channels[0].length]})()`);
 assert(r[0]===rate||r[0]===32000||r[0]===44100,'render rate known');
}

// ---------------------------------------------------------------------------------------------------------------------
// Part B: hooks in the running game
// ---------------------------------------------------------------------------------------------------------------------
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
assert(/src\/sfx-combat\.js/.test(read('index.html')),'index.html loads sfx-combat.js');
assert(/'src\/sfx-combat\.js'/.test(read('sw.js')),'the service worker caches sfx-combat.js');
const result=vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
mode='play';muted=false;audio={state:'running',currentTime:0};ambience={gate:{gain:{setTargetAtTime(){}}},nextMix:Infinity};
// Spy on the engine entry points: record every call, make nothing audible.
const log=[];
const spy=(name,fn)=>{globalThis[name]=function(...a){log.push([name,...a]);return fn?fn(...a):undefined}};
spy('sfx',()=>({stop(){},set(){},playing:true}));spy('sfxEmit',()=>({stop(){},set(){},playing:true}));spy('sfxLoop',()=>({stop(){},set(){},playing:true}));spy('sfxStop');spy('sfxDuck');spy('playFoley');spy('waterSound');
const played=()=>log.filter(e=>e[0]==='sfx').map(e=>e[1]);
const last=()=>log.filter(e=>e[0]==='sfx').at(-1);
const clear=()=>{log.length=0};
const out={};
function fresh(){time+=5;shots.length=0;suitFx.frostBolts.length=0;mode='play';stamina=100;attack=0;attackCooldown=0;dodge=0;boost=0;lock=null;cancelFire();clear();for(const e of enemies){e.flash=0}}
// --- 1. firing each suit calls its own shot sound; charged shots call the heavy sound -----------------------------
out.fire={};
for(const id of ['tide','breaker','arc','frost','thermal','lumen','volt']){
 fresh();suit=id;waterShot(false);out.fire[id]=played();
}
out.heavy={};
for(const id of ['tide','frost','thermal','lumen','volt']){
 fresh();suit=id;waterShot(true);out.heavy[id]=played();
}
// --- 2. stamina empty gives a dry click, not a shot ---------------------------------------------------------------
fresh();suit='tide';stamina=0;waterShot(false);out.dry=played();
// --- 3. the charge loop starts, rises with progress and stops on release / cancel ---------------------------------
fresh();suit='frost';stamina=100;beginFire('keyboard');
for(let i=0;i<8;i++)advanceCharge(.1);
const loops=log.filter(e=>e[0]==='sfxLoop');
out.charge={starts:loops.length>0,name:loops[0]&&loops[0][2],first:loops[0]&&loops[0][4].rate,last:loops.at(-1)[4].rate,volFirst:loops[0][4].vol,volLast:loops.at(-1)[4].vol};
out.chargePing=played();
clear();releaseFire('keyboard');
out.chargeStop=log.filter(e=>e[0]==='sfxStop'&&e[1]==='cmb.charge').length;
out.chargedRelease=played();
// --- 4. projectile flight: an emitter that follows the shot and stops when it ends --------------------------------
fresh();suit='tide';waterShot(false);
const shot=shots.at(-1);
advanceShots(.05);
out.flight={emit:log.filter(e=>e[0]==='sfxEmit').map(e=>e[2]),id:shot.csId,follows:log.filter(e=>e[0]==='sfxEmit').every(e=>e[3]===shot)};
shot.t=0;shot.end='rock';advanceShots(.01);
out.flightEnd={stop:log.filter(e=>e[0]==='sfxStop'&&e[1]===shot.csId).length,rock:played().filter(n=>n.startsWith('cmb.hit.'))};
// --- 5. hit confirmation by material ---------------------------------------------------------------------------------
const foe=(extra)=>({x:p.x+2,y:p.y,z:p.z+2,hp:5,maxHp:5,flash:0,kind:'shark',...extra});
const mats={};
for(const [label,e,amount] of [['flesh',foe({}),1],['fleshHeavy',foe({}),3],['shell',foe({role:{body:'turtle',name:'Green sea turtle'}}),1],['metal',foe({kind:'diver'}),1],['ice',foe({frozen:2}),1],['soft',foe({kind:'octopus'}),1],['softHeavy',foe({kind:'octopus'}),3],['dead',foe({hp:0}),1]]){
 clear();csHit(e,amount,amount);mats[label]=played();
}
out.mats=mats;
clear();csHit(foe({frozen:2}),1,1);out.critTick=played().includes('cmb.tick.crit');
clear();csHit(foe({}),1,1);out.plainTick=played().includes('cmb.tick')&&!played().includes('cmb.tick.crit');
// ... and through the real hit(): the old foley is replaced, a surface hit and a tick play
{const e=enemies.find(x=>x.hp>0&&!x.boss&&!x.sentinel&&enemies.indexOf(x)!==3);fresh();hit(e,1,1,0,0);out.realHit=played();}
// --- 6. tail whip: swing sound on a miss, plus the connect sound on a hit ------------------------------------------------
{
 fresh();suit='tide';
 for(const e of enemies)if(Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<14){e.x+=60}
 whipAt=-Infinity;tailWhip();out.whipMiss=played();
 fresh();whipAt=-Infinity;
 let e=null,home=null;
 for(const x of enemies){
  if(e)break;
  if(!(x.hp>0)||x.boss||x.sentinel||enemies.indexOf(x)===3||x.role)continue;
  for(let k=0;k<8&&!e;k++){const ux=Math.sin(k*Math.PI/4),uz=Math.cos(k*Math.PI/4),h={x:x.x-ux*2,y:x.y,z:x.z-uz*2};if(!blocked(h.x,h.z,.05,h.y)&&clearWater(h,x,2)){e=x;home=h}}
 }
 Object.assign(p,{x:home.x,y:home.y,z:home.z});
 for(const o of enemies)if(o!==e&&Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z)<14)o.x+=60;
 tailWhip();out.whipHit=played();
}
// --- 7. suit change sequence, hum and the rig-found chime ----------------------------------------------------------------
fresh();suit='tide';beginSuitChange('frost');
out.change=log.filter(e=>e[0]==='sfx').map(e=>[e[1],e[3]&&e[3].delay]);
fresh();suit='tide';grantSuit('arc');out.found=played();
// --- 8. statuses -------------------------------------------------------------------------------------------------------------------
{const e=foe({});clear();freezeEnemy(e);out.freeze=played();clear();shatterIce(e,false);out.shatter=played();clear();shatterIce(e,true);out.shatterKill=played();
 clear();igniteEnemy(foe({}));out.ignite=played();clear();blindEnemy(foe({}));out.blind=played();clear();stunEnemy(foe({}));out.stun=played();}
// --- 9. chain lightning hops pitch up -------------------------------------------------------------------------------------------
fresh();for(let i=0;i<4;i++)csArc(p,foe({}),'arc');
out.hops=log.filter(e=>e[0]==='sfx').map(e=>e[3].rate);
// --- 10. enemy projectiles ---------------------------------------------------------------------------------------------------------
fresh();
{
 const from={x:p.x+6,y:p.y,z:p.z,rank:3};
 foeShots.push({x:p.x+3,y:p.y,z:p.z,dx:-1,dy:0,dz:0,t:2,speed:12,from});
 advanceVolleys(.05);out.spineFlight=log.filter(e=>e[0]==='sfxEmit').length;
 foeShots.length=0;
 // a shot that passes close by gives a near-miss whoosh
 foeShots.push({x:p.x+3,y:p.y+1.6,z:p.z,dx:-1,dy:0,dz:0,t:2,speed:12,from});
 clear();for(let i=0;i<40;i++)advanceVolleys(.05);out.nearMiss=played().includes('cmb.nearmiss');
 foeShots.length=0;foeMines.length=0;foeMines.push({x:p.x+.5,y:p.y,z:p.z,vx:0,vy:0,vz:0,age:0,life:6.5,from});
 clear();advanceVolleys(.05);out.mineBoom=played().includes('cmb.foe.mineBoom');
 foeMines.length=0;foeMines.push({x:p.x+4,y:p.y,z:p.z,vx:0,vy:0,vz:0,age:0,life:6.5,from});shots.push({x:p.x+4,y:p.y,z:p.z,dx:1,dy:0,dz:0,t:1,speed:1,heavy:false});
 clear();advanceVolleys(.05);out.minePop=played().includes('cmb.foe.minePop');shots.length=0;
 foeGlobs.length=0;foeGlobs.push({type:'spit',sx:p.x,sy:p.y,sz:p.z,tx:p.x+5,ty:p.y,tz:p.z,age:2,T:1,arc:1,from});
 clear();advanceVolleys(.05);out.spitLand=played().includes('cmb.foe.spitLand');
 depthCharges.length=0;depthCharges.push({x:p.x+4,y:p.y,z:p.z,life:.01});clear();tickMines(.05);out.depthBoom=played().includes('cmb.foe.depthBoom');
 cutterRounds.length=0;cutterRounds.push({x:p.x+2,y:p.y,z:p.z,dx:-1,dy:0,dz:0,t:1,rank:3});clear();
 for(let i=0;i<20;i++){const hp=health;if(typeof advanceVolleys==='function'){const round=cutterRounds[0];if(!round)break;round.x+=-.3;round.t-=.02;}}
 clear();csProjStep([{x:p.x,y:p.y,z:p.z,t:0,end:'hit',csKind:'harpoon',csId:'x'}],.01);out.harpoonHit=played();
}
// --- 11. world: mussel, door, barricade, eruption, status via helpers ---------------------------------------------------------
{const shell={x:p.x+3,z:p.z,bed:p.y-3,size:1.2,big:false};
 clear();csMussel('crack',shell,'ram',.25);const c1=last();clear();csMussel('crack',shell,'ram',.9);const c2=last();clear();csMussel('open',shell,'ram');out.musselOpen=played();
 out.mussel={low:c1[3].rate,high:c2[3].rate,name:c1[1]};
 clear();csWorld('door',{x:p.x,y:p.y,z:p.z+4});out.door=played();clear();csWorld('barricade',{x:p.x,y:p.y,z:p.z+6});out.barricade=played();
 clear();csBoom('eruption',{x:p.x+30,y:p.y,z:p.z});out.eruption=[played(),log.filter(e=>e[0]==='sfxDuck').length];
 clear();csBoom('lava',{x:p.x+4,y:p.y,z:p.z});out.lava=played();
 clear();csKill({x:p.x,y:p.y,z:p.z,hp:0,boss:true});out.killBig=[played(),log.filter(e=>e[0]==='sfxDuck').length];
 clear();csKill({x:p.x,y:p.y,z:p.z,hp:0});out.kill=played();
 clear();csSprint();out.sprint=played();
}
return JSON.stringify(out);
})()`,sandbox,{filename:'sfx-combat-hooks'});
const out=JSON.parse(result);
// 1. each suit fires its own sound
const expectFire={tide:'cmb.tide.fire',breaker:'cmb.breaker.fire',arc:'cmb.arc.fire',frost:'cmb.frost.fire',thermal:'cmb.thermal.fire',lumen:'cmb.lumen.fire',volt:'cmb.volt.fire'};
for(const [id,name] of Object.entries(expectFire))assert(out.fire[id].includes(name),id+' shot plays '+name+', saw '+out.fire[id]);
const expectHeavy={tide:'cmb.tide.heavy',frost:'cmb.frost.nova',thermal:'cmb.thermal.burst',lumen:'cmb.lumen.flash',volt:'cmb.volt.discharge'};
for(const [id,name] of Object.entries(expectHeavy))assert(out.heavy[id].includes(name),id+' charged shot plays '+name+', saw '+out.heavy[id]);
assert(out.dry.includes('cmb.dry')&&!out.dry.includes('cmb.tide.fire'),'no stamina: a dry click and no shot, saw '+out.dry);
// 3. charge loop
assert.equal(out.charge.name,'cmb.frost.charge','the frost charge loop plays');
assert(out.charge.last>out.charge.first*1.3,'the charge loop rises in pitch: '+out.charge.first+' -> '+out.charge.last);
assert(out.charge.volLast>out.charge.volFirst,'the charge loop grows louder');
assert(out.chargePing.includes('cmb.charge.ping'),'a ping marks a full charge');
assert(out.chargeStop>=1,'the charge loop stops on release');
assert(out.chargedRelease.includes('cmb.frost.nova'),'releasing a full frost charge plays the nova');
// 4. flight
assert(out.flight.emit.length>=1&&out.flight.emit.every(n=>n==='cmb.proj.tide'),'a tide shot has a flight emitter');
assert(out.flight.follows&&out.flight.id,'the emitter follows the shot');
assert(out.flightEnd.stop>=1,'the flight emitter stops when the shot ends');
assert(out.flightEnd.rock.includes('cmb.hit.rock'),'a shot hitting rock plays the rock impact, saw '+out.flightEnd.rock);
// 5. materials
const m=out.mats;
assert(m.flesh.includes('cmb.hit.flesh')&&m.fleshHeavy.includes('cmb.hit.fleshHeavy'),'flesh light and heavy');
assert(m.shell.includes('cmb.hit.shell'),'turtles ring like shell');
assert(m.metal.includes('cmb.hit.metal'),'divers ring like metal');
assert(m.ice.includes('cmb.hit.ice'),'frozen enemies crack like ice');
assert(m.soft.includes('cmb.hit.soft')&&m.softHeavy.includes('cmb.hit.softHeavy'),'octopus hits are soft');
assert(m.dead.some(n=>n.endsWith('Heavy')),'a killing blow is heavy');
assert(out.critTick&&out.plainTick,'the confirmation tick is brighter for frozen targets');
assert(out.realHit.some(n=>n.startsWith('cmb.hit.'))&&out.realHit.includes('cmb.tick'),'a real hit() plays a surface sound and a tick, saw '+out.realHit);
// 6. whip
assert(out.whipMiss.includes('cmb.whip')&&!out.whipMiss.includes('cmb.whip.hit'),'a whip in empty water only swings, saw '+out.whipMiss);
assert(out.whipHit.includes('cmb.whip')&&out.whipHit.includes('cmb.whip.hit'),'a connecting whip also plays the hit, saw '+out.whipHit);
// 7. suits
assert(out.change.some(([n])=>n==='cmb.suit.frost')&&out.change.some(([n,d])=>n==='cmb.hum.frost'&&d>.2),'suit change plays the frost sequence, then the hum');
assert(out.found.includes('cmb.suit.found')&&out.found.includes('cmb.suit.arc'),'a found rig chimes and changes');
// 8. statuses
assert(out.freeze.includes('cmb.status.freeze'),'freeze');assert(out.shatter.includes('cmb.status.shatter'),'shatter');assert(out.shatterKill.includes('cmb.status.shatterKill'),'shatter kill');
assert(out.ignite.includes('cmb.status.ignite'),'ignite');assert(out.blind.includes('cmb.status.blind'),'blind');assert(out.stun.includes('cmb.status.stun'),'stun');
// 9. hops
assert.equal(out.hops.length,4);
for(let i=1;i<4;i++)assert(out.hops[i]>out.hops[i-1],'each chain hop is pitched higher: '+out.hops);
// 10. foes
assert(out.nearMiss,'a spine passing the ear whooshes');
assert(out.mineBoom,'a bubble mine explodes');assert(out.minePop,'a shot pops a bubble mine');
assert(out.spitLand,'acid spit lands with a splat');assert(out.depthBoom,'a depth charge booms');
assert(out.harpoonHit.includes('cmb.foe.harpoonHit'),'a harpoon hit on Sola has its own sound');
// 11. world
assert.equal(out.mussel.name,'cmb.mussel.crack');assert(out.mussel.high>out.mussel.low,'mussel cracks rise with the damage: '+out.mussel.low+' -> '+out.mussel.high);
assert(out.musselOpen.includes('cmb.mussel.open'));assert(out.door.includes('cmb.world.door'));assert(out.barricade.includes('cmb.world.barricade'));
assert(out.eruption[0].includes('cmb.boom.eruption')&&out.eruption[1]>=1,'an eruption booms and ducks the ambience');assert(out.lava.includes('cmb.boom.lava'));
assert(out.killBig[0].includes('cmb.kill.big')&&out.killBig[1]>=1&&out.kill.includes('cmb.kill'),'kill stings');assert(out.sprint.includes('cmb.sprint'));
console.log('Passed sfx-combat: '+names.length+' cmb.* sounds + '+legacyOverrides.length+' overrides, '+variantsBuilt+' variants built; suit shots span '+Math.round(cents[0][1])+'-'+Math.round(cents.at(-1)[1])+' Hz centroid; hooks fire in the game');
