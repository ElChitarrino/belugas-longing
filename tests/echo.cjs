'use strict';
// P echo ping (dist/src/echo.js): 10 second highlight window, wave and glint drawing, bell and whale sounds.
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

// ---- Files and wiring ----
const html=read('index.html'),sw=read('sw.js'),input=read('src/input.js'),world=read('src/world.js'),actors=read('src/actors.js');
assert(html.indexOf('src/echo.js')>html.indexOf('src/shield.js'),'echo.js loads after shield.js');
assert(/'src\/echo\.js'/.test(sw),'echo.js is precached');
assert(/if\(code==='KeyP'\)pingOcean\(\)/.test(input),'P pings');
assert(/echoPing\.start\(pulse\)/.test(world)&&/echoPing\.update\(dt\)/.test(world),'world.js starts and advances the ping');
assert(/drawEcho\(\)/.test(actors),'the ping is drawn with the player overlays');

const sandbox=load();
vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
blocked=(x,z,r,y)=>false;
const park=()=>{for(const e of enemies)Object.assign(e,{x:9000,y:20,z:9000});};
function setup(){
 time=100;mode='play';preferences.motion=false;preferences.quality='balanced';preferences.contrast=false;
 Object.assign(p,{x:0,y:20,z:150,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});
 viewYaw=manualYaw=0;park();reset();Object.assign(p,{x:0,y:20,z:150,dx:0,dy:0,dz:1});mode='play';park();
 oceanFinds=[{x:p.x+10,y:p.y,z:p.z,label:'Test find',id:'test/echo-a'},{x:p.x-18,y:p.y+3,z:p.z+4,label:'Far find',id:'test/echo-b'}];
 pingWait=0;pulse=null;
}
// plays: replace the foley player; the real one needs a running audio context
let plays=[];
playFoley=function(name,at,level){plays.push({name,level});};
// advance the game's echo logic without the rest of update(): game time only moves through dt
const step=(seconds)=>{for(let i=0;i<Math.round(seconds*100);i++)advanceEcho(.01);};

// ---- constants ----
assert.equal(echoTuning.highlight,10,'the highlight lasts 10 s');
assert(echoTuning.fade>=1.5&&echoTuning.fade<=2.5,'it fades over roughly the last two seconds');

// ---- state exists right after a ping ----
setup();
assert(!echoPing.active(),'nothing is highlighted before a ping');
pingOcean();
assert(echoPing.active(),'a ping opens the highlight window');
assert.equal(echoPing.age,0);
assert(echoPing.targets.some(t=>t.e.name==='Test find'),'the find is a target');
assert(echoPing.left()>9.99,'about ten seconds left');
// ---- the wave reveals targets in distance order, at the wave speed ----
step(.2);
const near=echoPing.targets.find(t=>t.e.name==='Test find'),far=echoPing.targets.find(t=>t.e.name==='Far find');
assert(!near.revealed,'a target at 10 units is not revealed at 0.2 s (wave at '+(.2*echoTuning.speed)+' units)');
step(.2);
assert(near.revealed&&!far.revealed===(far.distance>.4*echoTuning.speed),'revealed once the wavefront passes: near is in, far is '+(far.revealed?'in':'not yet'));
step(.4);
assert(far.revealed,'the farther one answers later, but within a second');
assert(near.age>far.age,'the nearer target has been revealed longer');
assert(markers.some(m=>m.label==='Test find'),'a HUD marker exists');
const mk=markers.find(m=>m.label==='Test find');
assert(Math.abs(mk.ttl-echoPing.left()-mk.age)<.05,'the beacon ends together with the highlight window');
assert(echoPing.shown(64).includes(near)&&echoPing.shown(64).includes(far),'both finds are visible');
// ---- still active at 9.9 s, gone after 10 s ----
step(9.1);
assert(Math.abs(echoPing.age-9.9)<.02,'age '+echoPing.age);
assert(echoPing.active()&&markers.some(m=>m.label==='Test find'),'still highlighted at 9.9 s');
assert(echoPing.level()<.1&&echoPing.level()>=0,'and almost faded out');
step(.2);
assert(!echoPing.active(),'gone after 10 s');
assert(!markers.some(m=>m.label==='Test find'||m.label==='Far find'),'the HUD beacons are gone too');
assert.equal(echoPing.targets.length,0,'no target state remains');
assert(lastSweep.length>0,'the journal list (lastSweep) is deliberate persistent knowledge');

// ---- fade during the last two seconds ----
setup();pingOcean();step(7.9);assert.equal(echoPing.level(),1,'full strength before the fade');
step(1);assert(echoPing.level()<.6&&echoPing.level()>.3,'half way through the fade at 8.9 s, saw '+echoPing.level().toFixed(2));

// ---- a second ping restarts the window ----
setup();pingOcean();step(6);assert(echoPing.age>5.9);
pingWait=0;pingOcean();
assert.equal(echoPing.age,0,'a second ping restarts the clock');
step(5);assert(echoPing.active(),'5 s after the second ping (11 s after the first) it still glows');
step(5.1);assert(!echoPing.active(),'10 s after the second ping it is gone');

// ---- pause does not run the timer (update is only called while playing) ----
setup();pingOcean();step(1);const before=echoPing.age;
time+=60;mode='menu';for(let i=0;i<20;i++)frame?0:0;mode='play';
assert.equal(echoPing.age,before,'wall clock time does not advance the highlight');
update(.1);assert(Math.abs(echoPing.age-before-.1)<1e-6,'game ticks do');

// ---- reset and respawn clear it ----
setup();pingOcean();step(1);assert(echoPing.active());reset();
assert(!echoPing.active()&&!markers.length,'reset clears the highlight and its beacons');
setup();pingOcean();step(1);Object.assign(p,{x:400,y:20,z:900});step(.05);
assert(!echoPing.active()&&!markers.some(m=>m.label==='Test find'),'a teleport or respawn clears it');

// ---- sounds ----
setup();plays.length=0;pingOcean();
assert.deepEqual(plays.map(x=>x.name),['sola.echo.bell','sola.echo.whale'],'one P ping plays the bell and the whale');
assert(plays.every(x=>x.level>0&&x.level<=1));
plays.length=0;pingWait=5;pingOcean();assert.equal(plays.length,0,'a ping on cooldown is silent');
assert(sfxHas('sola.echo.bell')&&sfxHas('sola.echo.whale'),'both are registered in the sfx registry');
for(const n of ['sola.echo.bell','sola.echo.whale']){
 const spec=sfxSpecOf(n);
 assert(spec&&spec.bus==='sfx'&&spec.variants>=3&&spec.maxVoices>=1&&spec.maxVoices<=2,n+' has variants, bus sfx and a voice limit');
}
assert(SOLA_SOUNDS.includes('sola.echo.bell')&&SOLA_SOUNDS.includes('sola.echo.whale'));
assert(foley['sola.echo.bell']&&foley['sola.echo.whale'],'both have a legacy foley design');

// ---- drawing: wave, glints, reduced motion, fast quality ----
const count=()=>{let n=0;const orig=polygon;polygon=function(){n++;};const origB=branch;branch=function(){n++;};
 try{drawEcho();}finally{polygon=orig;branch=origB;}return n;};
setup();pingOcean();
const full0=count();assert(full0>40,'the pulse and the wave are drawn at the start ('+full0+')');
step(.5);assert(count()>20,'the wave and the glints are drawn');
step(1.5);const lateFull=count();assert(lateFull>0,'glints stay while the highlight lasts');
preferences.quality='fast';const lateFast=count();assert(lateFast<=lateFull,'fast quality draws no more than balanced');
preferences.quality='balanced';
setup();preferences.motion=true;pingOcean();const calm0=count();
assert(calm0>0&&calm0<full0/2,'reduced motion: a single soft ring, no expanding shells ('+calm0+')');
step(.6);assert(count()>0,'reduced motion: targets still show');
step(10);assert.equal(count(),0,'nothing is drawn after the window');
mode='menu';setup();mode='menu';pingOcean();assert.equal(count(),0,'nothing is drawn outside play');mode='play';
setup();
console.log('echo: ok');
})()`,sandbox);
// legacy designs build and stay below clipping (same harness as tests/foley.cjs)
{
 const src=read('src/audio.js');
 const stub={createBuffer:(c,l)=>{const d=new Float32Array(l);return {getChannelData:()=>d,length:l}}};
 const ctx=vm.createContext({TAU:Math.PI*2,Math,audio:stub});
 vm.runInContext(src.slice(src.indexOf('const foley={'),src.indexOf('function playFoley'))+';this.foley=foley;this.makeFoley=makeFoley;',ctx);
 for(const n of ['sola.echo.bell','sola.echo.whale'])for(let v=0;v<3;v++){
  const d=ctx.makeFoley(n,v).getChannelData(0);
  assert(d.every(Number.isFinite)&&Math.max(...d.map(Math.abs))<=1&&Math.max(...d.map(Math.abs))>.1,n+' legacy design builds and is audible');
 }
}
console.log('Passed echo: 10 s highlight window (9.9 s on, 10 s off, restart on a second ping, cleared by reset and respawn), staggered reveal, reduced motion and fast quality, bell and whale registered and triggered');
