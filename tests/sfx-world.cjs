'use strict';
// Environment sound (dist/src/sfx-world.js + sfx-world-tick.js):
//  A. every registered sound builds for every variant (finite, bounded, audible, sane length), loops are seamless and stereo,
//     variants differ, beds and emitters sit at a sane loudness;
//  B. the driver: bed weights by depth, biome, time of day, surface, tunnel, tutorial, current; emitter selection with caps and
//     culling by distance; whales; calderas (ducking); lighthouse; pressure creak; rate limiter; current-to-whoosh mapping;
//  C. the real engine plays the beds and emitters through the audio mock;
//  D. the hooks in the game (audio.js, index.html, sw.js, giants.js) are in place.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadSfx,createAudioMock}=require('./audio-mock.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');

// -------------------------------------------------------------------------------------------------------------------
// A. definitions
// -------------------------------------------------------------------------------------------------------------------
const lib=loadSfx({files:['src/sfx-world.js']});
// Offline synthesis runs in this realm (a vm context is ten times slower): the same two files, evaluated once.
(0,eval)(read('src/sfx-dsp.js')+'\n'+read('src/sfx-world.js')+';globalThis.__ws={dsp,defs:wsDefs};');
const {dsp:hostDsp,defs:hostDefs}=globalThis.__ws;
const specOf=new Map(hostDefs);
const defNames=hostDefs.map(d=>d[0]);
assert(defNames.length>=75,'a full set of world sounds is defined, saw '+defNames.length);
assert.equal(JSON.stringify(lib.run('wsDefs.map(d=>d[0])')),JSON.stringify(defNames),'both realms see the same definitions');
assert.equal(lib.run('wsRegistered'),defNames.length,'every definition registered');
for(const n of defNames)assert(lib.run(`sfxHas(${JSON.stringify(n)})`),n+' is registered');
const cache=new Map();
function render(name,variant){
 const key=name+'#'+variant;
 if(cache.has(key))return cache.get(key);
 const spec=specOf.get(name);
 hostDsp.rate=spec.rate||32000;hostDsp.seed(4242+variant);
 const out=spec.synth(hostDsp.rng(777+variant*7919+name.length),variant,hostDsp,spec);
 const r={rate:hostDsp.rate,channels:Array.isArray(out)?out:[out],spec};
 hostDsp.rate=32000;
 cache.set(key,r);return r;
}
const beds=defNames.filter(n=>n.startsWith('bed'));
assert.equal(beds.length,19,'19 beds');
const loops=defNames.filter(n=>specOf.get(n).loop);
const stats={built:0,loops:loops.length,loud:{}};
const sumDiff=(a,b)=>{let d=0;for(let i=0;i<Math.min(a.length,b.length);i+=11)d+=Math.abs(a[i]-b[i]);return d};
const t0=Date.now();
for(const name of defNames){
 const first=render(name,0),spec=first.spec,rate=first.rate;
 assert(['sfx','voice','amb','ui'].includes(spec.bus),name+' bus');
 assert(spec.variants>=1&&spec.variants<=3,name+' variants');
 assert(spec.priority<=6,name+' priority is world-level');
 const rendered=[];
 for(let v=0;v<spec.variants;v++){
  const r=v===0?first:render(name,v);
  stats.built++;
  rendered.push(r.channels[0]);
  for(const ch of r.channels){
   assert(ch.length>rate*.3,name+' is not empty');
   let peak=0,mean=0,e=0;
   for(let i=0;i<ch.length;i++){const x=ch[i];assert(Number.isFinite(x),name+' finite');const a=Math.abs(x);if(a>peak)peak=a;mean+=x;e+=x*x}
   mean/=ch.length;
   const rms=Math.sqrt(e/ch.length);
   assert(peak<=.999,name+'#'+v+' bounded, peak '+peak);
   assert(peak>.08,name+'#'+v+' audible, peak '+peak.toFixed(3));
   assert(Math.abs(mean)<.02+rms*.2,name+'#'+v+' has no DC offset, mean '+mean.toFixed(4));
   if(v===0)stats.loud[name]=+rms.toFixed(3);
   if(spec.loop){
    // the loop point: the jump from the last sample to the first is no bigger than a typical neighbour step
    let d2=0;for(let i=1;i<ch.length;i++){const d=ch[i]-ch[i-1];d2+=d*d}
    const step=Math.sqrt(d2/ch.length),jump=Math.abs(ch[0]-ch[ch.length-1]);
    assert(jump<=6*step+.012,name+' loops seamlessly (jump '+jump.toFixed(4)+' vs step '+step.toFixed(4)+')');
    assert(spec.loopFade===0,name+' is seamless by construction (no engine crossfade)');
    assert(ch.length/rate>=7.9,name+' is a long loop, '+(ch.length/rate).toFixed(1)+' s');
    assert(rms>.03&&rms<.16,name+' loop level '+rms.toFixed(3));
   }else{
    assert(Math.abs(ch[0])<.2&&Math.abs(ch[ch.length-1])<.05,name+' starts and ends without a click');
    assert(rms<.25,name+' level '+rms.toFixed(3));
   }
  }
  if(spec.loop)assert(spec.bus==='amb','loops live on the ambience bus');
 }
 const seconds=first.channels[0].length/rate;
 assert(seconds>spec.dur*.8&&seconds<spec.dur*1.9+3.5,name+' length '+seconds.toFixed(1)+' s vs dur '+spec.dur);
 // a different variant is a different sound
 for(let v=1;v<rendered.length;v++)assert(sumDiff(rendered[0],rendered[v])>1e-3*rendered[0].length/11,name+': variant '+v+' differs');
}
for(const b of beds){
 const r=render(b,0);
 assert.equal(r.channels.length,2,b+' is stereo');
 assert(sumDiff(r.channels[0],r.channels[1])>1,b+' has a real stereo image');
}
// Whales are very low, the humpback sings higher, the sperm whale clicks, gulls are bright.
const cen=n=>hostDsp.centroid(render(n,0).channels[0]);
assert(cen('whaleBlue')<160&&cen('whaleFin')<160,'blue and fin whales are infrasonic-low');
assert(cen('whaleHumpback')>cen('whaleBlue')*2,'the humpback sings higher than the blue whale');
assert(cen('whaleSperm')>900,'sperm whale clicks are bright');
assert(cen('gullCry')>1800,'gulls are bright');
assert(cen('bedAbyss')<cen('bedSunlit')/3&&cen('bedTrench')<cen('bedTwilight'),'deeper beds are darker');
assert(cen('foghorn')<cen('harborHorn'),'the foghorn is lower than the harbour horn');
const lengthMs=Date.now()-t0;

// -------------------------------------------------------------------------------------------------------------------
// B. the driver with recorded engine calls
// -------------------------------------------------------------------------------------------------------------------
function world(extra={}){
 const P={x:0,y:90,z:300,vx:0,vz:0},CAM={x:0,y:92,z:290};
 const globals={p:P,cam:CAM,time:1000,swimSpeed:0,suit:'tide',tutorialActive:false,choir:false,
  offshore:()=>50,
  biomeAt:()=>'mixed',oceanZone:()=>0,habitatAt:()=>0,lxNight:()=>0,
  tnState:{inside:false},cvState:{now:0},currentAt:(x,y,z,out)=>{out.speed=0;return out},
  bottomAt:()=>10,chunkSize:32,...extra};
 const w=loadSfx({files:['src/sfx-world.js','src/sfx-world-tick.js'],globals});
 w.P=P;w.CAM=CAM;
 w.run(`
  var rec={emit:[],stop:[],sfx:[],duck:[],zone:[]};
  sfxEmit=function(id,name,pos,o){rec.emit.push({id,name,pos:pos?{x:pos.x,y:pos.y,z:pos.z}:null,o});return {}};
  sfxStop=function(id,fade){rec.stop.push(id)};
  sfx=function(name,pos,o){rec.sfx.push({name,pos:pos?{x:pos.x,y:pos.y,z:pos.z}:null,o});return {}};
  sfxDuck=function(bus,amount,sec){rec.duck.push([bus,amount,sec])};
  sfxReverbZone=function(n){rec.zone.push(n)};
 `);
 w.step=(seconds=1,hook)=>{for(let t=0;t<seconds-1e-9;t+=.1){w.sandbox.time+=.1;w.CAM.y=w.P.y+2;if(hook)hook();w.run('updateWorldSound()')}};
 w.vol=n=>w.run(`ws.vol[${JSON.stringify(n)}]||0`);
 w.reset=()=>w.run('rec.emit.length=rec.stop.length=rec.sfx.length=rec.duck.length=rec.zone.length=0');
 return w;
}
// ---- beds by depth ---------------------------------------------------------------------------------------------------
{
 const w=world();
 w.P.y=96;w.step(12);                 // 4 units deep: sunlit
 assert(w.vol('bedSunlit')>.6,'shallows: sunlit bed, '+w.vol('bedSunlit'));
 assert(w.vol('bedAbyss')<.01&&w.vol('bedAirSea')<.01,'shallows: no abyss, no air');
 w.P.y=70;w.step(15);                 // 30 units: twilight
 assert(w.vol('bedTwilight')>.5&&w.vol('bedSunlit')<.1,'twilight bed, sunlit gone: '+w.vol('bedTwilight')+' '+w.vol('bedSunlit'));
 w.P.y=20;w.step(15);                 // 80 units: abyss
 assert(w.vol('bedAbyss')>.6&&w.vol('bedTwilight')<.1,'abyss bed: '+w.vol('bedAbyss'));
 // crossfades are slow (>= 1 s): one step does not jump
 w.P.y=96;w.step(.1);
 assert(w.vol('bedAbyss')>.5,'beds do not jump (still '+w.vol('bedAbyss').toFixed(2)+' after 0.1 s)');
 w.step(10);
 assert(w.vol('bedAbyss')<.01&&w.vol('bedSunlit')>.5,'and settle');
}
// ---- biome, zone, habitat, night --------------------------------------------------------------------------------------
{
 let biome='mixed',zone=0,hab=0,night=0;
 const w=world({biomeAt:()=>biome,oceanZone:()=>zone,habitatAt:()=>hab,lxNight:()=>night});
 w.P.y=75;                            // 25 units deep
 biome='turtle';w.step(14);assert(w.vol('bedTurtle')>.5,'turtle reef bed '+w.vol('bedTurtle'));
 biome='kelp';w.step(14);assert(w.vol('bedKelp')>.4&&w.vol('bedTurtle')<.05,'kelp bed replaces turtle');
 biome='shark';w.step(14);assert(w.vol('bedShark')>.5&&w.vol('bedKelp')<.05,'shark bed');
 biome='trench';w.P.y=25;w.step(16);assert(w.vol('bedTrench')>w.vol('bedAbyss')&&w.vol('bedTrench')>.5,'trench bed in the trench: '+w.vol('bedTrench')+' vs '+w.vol('bedAbyss'));
 biome='mixed';w.P.y=75;zone=1;w.step(15);assert(w.vol('bedHunting')>.5,'hunting ground bed');
 zone=3;w.step(15);assert(w.vol('bedWreck')>.5&&w.vol('bedHunting')<.05,'wreck field bed');
 zone=4;w.step(15);assert(w.vol('bedEmber')>.5&&w.vol('bedWreck')<.05,'ember vents bed');
 zone=0;hab=1;w.step(15);assert(w.vol('bedGlass')>.15,'glass sponge beds tinkle '+w.vol('bedGlass'));
 hab=0;w.step(15);
 assert(w.vol('bedPlankton')<.01,'no plankton by day');
 night=1;w.P.y=92;w.step(20);assert(w.vol('bedPlankton')>.4,'night: plankton sparkle in the shallows '+w.vol('bedPlankton'));
 w.P.y=30;w.step(20);assert(w.vol('bedPlankton')<.02,'but not in the deep');
}
// ---- surface, tunnel, tutorial, city, current, cover ------------------------------------------------------------------
{
 let inside=false,speed=0,cover=0,city=null;
 const w=world({tnState:{get inside(){return inside}},currentAt:(x,y,z,o)=>{o.speed=speed;return o},cvState:{get now(){return cover}}});
 w.P.y=90;w.step(10);
 // go above the surface: the swap takes well under a second
 w.P.y=104;w.step(.3);
 const mid=w.vol('bedAirSea');
 w.step(3);
 assert(w.vol('bedAirSea')>.6&&w.vol('bedSunlit')<.1,'above the surface: sea air bed, sunlit gone');
 w.P.y=90;w.step(.3);
 assert(w.vol('bedAirSea')<.5,'diving in fades the air bed within a second '+w.vol('bedAirSea').toFixed(2));
 w.step(6);
 assert(w.vol('bedSunlit')>.5,'underwater again');
 // tunnel
 w.P.y=50;inside=true;w.step(12);
 assert(w.vol('bedTunnel')>.6&&w.vol('bedTwilight')<.15&&w.vol('bedSunlit')<.1,'tunnel bed takes over: '+w.vol('bedTunnel'));
 inside=false;w.step(12);assert(w.vol('bedTunnel')<.02,'tunnel bed leaves');
 // current
 w.P.y=70;speed=0;w.step(8);assert(w.vol('bedCurrent')<.01,'still water: no whoosh');
 speed=2.4;w.step(8);assert(w.vol('bedCurrent')>.5,'channel: whoosh '+w.vol('bedCurrent'));
 speed=0;
 // vegetation
 cover=.9;w.P.y=80;w.swimSpeed=0;w.sandbox.swimSpeed=8;w.step(6);assert(w.vol('bedRustle')>.4,'moving through cover rustles '+w.vol('bedRustle'));
 w.sandbox.swimSpeed=0;w.step(8);assert(w.vol('bedRustle')<.4,'standing still in cover rustles less');
 cover=0;w.step(6);assert(w.vol('bedRustle')<.02);
 // the cap: no stack of beds exceeds the cap
 const t=w.run('(()=>{const s=JSON.parse(JSON.stringify(ws.s));for(const k of ["sun","twi","deepW","trenchW","city","tunnel","tut","dock"])s[k]=1;s.under=1;s.bw={turtle:1,kelp:1,shark:1,trench:1};s.zw=[0,1,1,1,1];s.hab1=1;s.hab2=1;s.night=1;s.cover=1;s.swim=9;s.curSpeed=3;return wsBedTargets(s)})()');
 let sum=0;for(const n of Object.keys(t))sum+=t[n];
 assert(sum<=2.2+1e-6,'bed sum is capped, '+sum.toFixed(2));
}
// tutorial reef
{
 const w=world();
 w.P.y=70;w.sandbox.tutorialActive=true;w.step(16);
 assert(w.vol('bedTutorial')>.5&&w.vol('bedTwilight')<.05&&w.vol('bedSunlit')<.05,'the nursery reef has its own warm bed '+w.vol('bedTutorial'));
}
// city
{
 const w=world({nearbyCities:[],offshore:()=>0});
 w.P.x=0;w.P.z=40;w.P.y=12;w.step(15);   // Lowmarket district
 assert(w.vol('bedCity')>.3,'Lowmarket has city machinery '+w.vol('bedCity'));
 assert(w.vol('bedAbyss')<w.vol('bedCity')+.8,'and the abyss is held back');
}
// ---- emitters ----------------------------------------------------------------------------------------------------------------
{
 const structs=[];
 // eight vents in a ring at increasing distance, a kelp forest, a wreck, an arch
 for(let i=0;i<8;i++)structs.push({k:'vent',x:20+i*6,z:300,y:30,s:1,h:3});
 structs.push({k:'kelp',x:-20,z:300,y:30,h:12},{k:'wreck',x:0,z:325,y:30,s:1,h:3},{k:'arch',x:0,z:270,y:30,s:1,h:8},{k:'vent',x:900,z:900,y:30,s:1,h:3});
 const chunks=new Map();
 for(const st of structs){const key=Math.floor(st.x/32)+','+Math.floor(st.z/32);if(!chunks.has(key))chunks.set(key,{structs:[]});chunks.get(key).structs.push(st)}
 const w=world({oceanChunks:chunks,biomeAt:()=>'mixed'});
 w.P.x=0;w.P.z=300;w.P.y=40;
 w.step(3);
 const emits=w.run('rec.emit.filter(e=>e.id.startsWith("wse:"))');
 const byId=new Map(emits.map(e=>[e.id,e]));
 const ids=[...byId.keys()];
 const vents=ids.filter(i=>byId.get(i).name==='ventPlume');
 assert.equal(vents.length,4,'at most four vents sound at once, saw '+vents.length);
 assert(ids.length<=12,'at most twelve emitters, saw '+ids.length);
 assert(ids.some(i=>byId.get(i).name==='kelpSway'),'the kelp forest sways');
 assert(ids.some(i=>byId.get(i).name==='hullDrone'),'the wreck groans');
 assert(ids.some(i=>byId.get(i).name==='windTone'),'the arch sings');
 assert(!ids.some(i=>byId.get(i).pos.x>800),'a vent 900 units away does not sound');
 // the four nearest vents win
 const ventX=vents.map(i=>byId.get(i).pos.x).sort((a,b)=>a-b);
 assert.deepEqual(ventX,[20,26,32,38],'the nearest vents are chosen');
 // each emitter owns its position object (the engine keeps a reference to it)
 const poss=w.run('[...ws.ev.values()].map(e=>e.pos)');
 assert(new Set(poss).size===poss.length,'one position object per emitter');
 // an emitter fades in rather than starting at full volume
 const first=w.run('rec.emit.find(e=>e.id.startsWith("wse:")).o.vol');
 assert(first<.5,'emitters fade in, first volume '+first.toFixed(2));
 // walk away: they are culled and stopped
 w.reset();w.P.x=600;w.P.z=-100;w.step(4);
 assert(w.run('rec.stop.filter(i=>i.startsWith("wse:")).length')>=5,'emitters are stopped when Sola leaves');
 assert.equal(w.run('ws.ev.size'),0,'and none are left');
}
// whales, lava, calderas, lanterns, jellies, mussels, schools, buoys
{
 const whale={id:'w1',kind:'blue',members:[{calf:false}]};
 const lights={lamps:[{id:'l1',x:5,y:52,z:300,s:1},{id:'l2',x:6,y:52,z:301,s:1},{id:'l3',x:7,y:52,z:302,s:1},{id:'l4',x:8,y:52,z:303,s:1},{id:'l5',x:9,y:52,z:304,s:1}],lavas:[{id:'r1',x:-10,z:300,top:32}]};
 const cal={id:'c1',x:80,z:300,top:40,r:30,period:60,phase:0,seed:1};
 let calN=3;
 const w=world({
  gnPlayerList:()=>[whale],gnPose:(c,mi,t,o)=>Object.assign(o,{x:40,y:60,z:300,L:21,calf:false,kind:'blue'}),
  lxCell:36,lxCellInfo:()=>lights,
  calderasNear:()=>[cal],calderaClock:()=>({n:calN,u:1}),calderaTelegraph:()=>0,calderaErupting:()=>false,
  shoalList:()=>[{id:'s1',kind:'tuna',x:-15,y:60,z:300,n:60},{id:'s2',kind:'sword',x:15,y:55,z:305,n:6}],
  jellyCell:(gx,gz)=>gx===0&&gz===8?{seed:1,bx:2,by:55,bz:302,count:1}:null,jellyPose:(c,j,t,o)=>Object.assign(o,{x:3,y:55,z:301,size:1}),
  gnShellsNear:()=>[{id:'m1',x:2,z:298,bed:48,size:1,big:false},{id:'m2',x:3,z:298,bed:48,size:2,big:true},{id:'m3',x:60,z:298,bed:48,size:1,big:false}],
  gnIsOpen:s=>s.id!=='m3',
  biomeAt:()=>'mixed'});
 w.P.x=0;w.P.z=300;w.P.y=55;
 w.step(3);
 const names=new Set(w.run('rec.emit.map(e=>e.name)'));
 for(const n of ['whaleSwim','lanternBuzz','lavaSizzle','calderaRumble','schoolSwish','swordSwish','jellyPulse','jellyCrackle','bubbleStream'])assert(names.has(n),n+' emitter is created');
 const lampIds=new Set(w.run('rec.emit.filter(e=>e.name==="lanternBuzz").map(e=>e.id)'));
 assert(lampIds.size<=3,'at most three lanterns, saw '+lampIds.size);
 const mus=new Set(w.run('rec.emit.filter(e=>e.name==="bubbleStream").map(e=>e.id)'));
 assert.equal(mus.size,2,'only open mussels release bubbles');
 const wh=w.run('rec.emit.find(e=>e.name==="whaleSwim").pos');
 assert.deepEqual([wh.x,wh.y,wh.z],[40,60,300],'the whale emitter follows the whale');
 // whale song: scheduler picks the species voice for the nearest whales
 w.reset();w.run('ws.whaleNext=0');
 w.sandbox.gnPose=(c,mi,t,o)=>Object.assign(o,{x:200,y:60,z:300,L:21,calf:false});
 w.step(.2);
 assert(w.run('rec.sfx.some(e=>e.name==="whaleBlue")'),'a distant blue whale calls with its own voice');
 // a changed eruption number ducks the ambience and music
 w.reset();calN=4;w.sandbox.calderasNear=()=>[cal];
 w.run('0');w.sandbox.calderaClock=()=>({n:4,u:.1});w.step(.3);
 assert(w.run('rec.duck.some(d=>d[0]==="amb")')&&w.run('rec.duck.some(d=>d[0]==="music")'),'an eruption ducks ambience and music');
 // erupting: the rumble swells
 w.sandbox.calderaErupting=()=>true;w.step(1);
 const rum=w.run('rec.emit.filter(e=>e.name==="calderaRumble").pop().o.vol');
 assert(rum>.5,'the caldera rumble is loud while erupting '+rum.toFixed(2));
}
// lighthouse bell at night
{
 let night=1,angle=0;
 const w=world({lxNight:()=>night,lxLighthouses:()=>[{id:'lh1',x:100,y:130,z:300}],lxBeamAngle:()=>angle,biomeAt:()=>'mixed'});
 w.P.x=0;w.P.y=101;w.P.z=300;w.step(1);
 w.reset();
 // the beam points at Sola (bearing from lighthouse to Sola is atan2(dz,dx) = pi from Sola towards the lighthouse = 0)
 angle=Math.atan2(0,100);w.step(.5);
 assert(w.run('rec.sfx.some(e=>e.name==="lighthouseBell")'),'the bell rings when the beam sweeps past');
 assert(w.run('rec.emit.some(e=>e.name==="lighthouseHum")'),'the lighthouse mechanism hums');
 const humAt=w.run('rec.emit.filter(e=>e.name==="lighthouseHum").map(e=>e.o.vol)');
 angle=Math.PI;w.reset();w.step(1.2);
 const humAway=w.run('rec.emit.filter(e=>e.name==="lighthouseHum").map(e=>e.o.vol)');
 assert(Math.max(...humAt)>Math.max(...humAway),'the hum swells as the beam passes');
}
// mussels tick, pressure creak, reverb hint, rate limiter, mapping
{
 const w=world();
 w.P.y=80;w.step(2);
 w.reset();
 // a fast descent
 w.P.y=80;
 w.step(1,()=>{w.P.y-=.6});
 assert(w.run('rec.sfx.some(e=>e.name==="pressureCreak")'),'a fast dive makes the pressure creak');
 const n=w.run('rec.sfx.filter(e=>e.name==="pressureCreak").length');
 w.step(1,()=>{w.P.y-=.6});
 assert.equal(w.run('rec.sfx.filter(e=>e.name==="pressureCreak").length'),n,'the creak is rate limited');
 // limiter
 w.run('ws.evLast.clear();ws.evTimes=[]');
 assert.equal(w.run('wsAllow("a",10,100)'),true);
 assert.equal(w.run('wsAllow("a",10,105)'),false,'a sound is held to its cooldown');
 assert.equal(w.run('wsAllow("b",10,100.5)'),false,'any two events are at least 1.6 s apart');
 assert.equal(w.run('wsAllow("b",10,102)'),true);
 assert.equal(w.run('wsAllow("c",10,104)'),true);
 assert.equal(w.run('wsAllow("d",10,106)'),false,'at most three events per eight seconds');
 assert.equal(w.run('wsAllow("a",10,111)'),true,'and the window moves on');
 // whoosh mapping
 const g=x=>w.run(`wsCurrentGain(${x})`);
 assert.equal(g(0),0);assert.equal(g(.2),0,'a faint drift is silent');
 assert(g(1)>0&&g(1)<g(2)&&g(2)<g(3),'whoosh grows with current speed');
 assert(g(3)<=1&&g(3)>.8,'and tops out near one: '+g(3));
 // events are drawn from the table without throwing, under every kind of state
 for(let i=0;i<40;i++){w.run('ws.evNext=0;ws.evTimes=[];ws.evLast.clear()');w.step(.1)}
 assert.equal(w.run('ws.errors'),0,'no faults in the tick');
}
// robustness: missing game globals do not throw
{
 const w=loadSfx({files:['src/sfx-world.js','src/sfx-world-tick.js'],globals:{p:{x:0,y:50,z:0},cam:{x:0,y:52,z:0}}});
 w.run('sfxEmit=function(){};sfxStop=function(){};sfx=function(){}');
 for(let i=0;i<30;i++){w.sandbox.time+=.1;w.run('updateWorldSound()')}
 assert.equal(w.run('ws.errors'),0,'bare sandbox: no faults');
 w.sandbox.mode='menu';w.run('updateWorldSound()');
 assert.equal(w.run('ws.on.size'),0,'silent on the menu');
}

// -------------------------------------------------------------------------------------------------------------------
// C. the real engine through the audio mock
// -------------------------------------------------------------------------------------------------------------------
{
 const chunks=new Map([['2,9',{structs:[{k:'vent',x:80,z:300,y:30,s:1,h:3}]}]]);
 const mock=createAudioMock();
 const w=loadSfx({audio:mock,files:['src/sfx-world.js','src/sfx-world-tick.js'],globals:{
  oceanChunks:chunks,offshore:(x,z)=>Math.max(0,Math.abs(x)-58,-14-z,z-518),biomeAt:()=>'turtle',oceanZone:()=>0,habitatAt:()=>0,lxNight:()=>0,
  tnState:{inside:false},cvState:{now:0},bottomAt:()=>10,chunkSize:32,swimSpeed:0}});
 w.sandbox.p.x=70;w.sandbox.p.y=75;w.sandbox.p.z=300;w.sandbox.cam.y=77;
 for(let i=0;i<60;i++){w.tick(.1);w.run('updateWorldSound()')}
 const emitters=w.run('[...sfxState.emitters.keys()]');
 assert(emitters.includes('wsb:bedTurtle'),'the turtle bed plays through the engine');
 assert(emitters.includes('wsb:bedTwilight')||emitters.includes('wsb:bedSunlit'),'a depth bed plays');
 assert(emitters.some(i=>i.startsWith('wse:st/')),'the vent emitter plays');
 const st=w.run('sfxStats()');
 assert(st.voices>=3&&st.voices<=22,'a sane voice count, '+st.voices);
 assert.equal(st.unknown,0,'no unknown sound names');
 // above water the beds swap
 w.sandbox.p.y=104;w.sandbox.cam.y=106;
 // beds crossfade with a 1.4 s time constant: 12 s is enough for the reef bed to fall under its 0.004 cut-off
 for(let i=0;i<120;i++){w.tick(.1);w.run('updateWorldSound()')}
 const above=w.run('[...sfxState.emitters.keys()]');
 assert(above.includes('wsb:bedAirSea')&&!above.includes('wsb:bedTurtle'),'above the surface the sea-air bed plays and the reef bed is gone');
}

// -------------------------------------------------------------------------------------------------------------------
// D. hooks in the game
// -------------------------------------------------------------------------------------------------------------------
{
 const html=read('index.html'),sw=read('sw.js'),audioSrc=read('src/audio.js'),giants=read('src/giants.js');
 assert(html.includes('src/sfx-world.js')&&html.includes('src/sfx-world-tick.js'),'index.html loads the world sound files');
 assert(sw.includes("'src/sfx-world.js'")&&sw.includes("'src/sfx-world-tick.js'"),'the service worker caches them');
 assert(/updateWorldSound/.test(audioSrc),'oceanVoices calls the world tick');
 assert(html.indexOf('src/sfx.js')<html.indexOf('src/sfx-world.js'),'loaded after the engine');
 for(const [kind,name] of [['blue','whaleBlue'],['fin','whaleFin'],['humpback','whaleHumpback'],['sperm','whaleSperm']])
  assert(new RegExp("calls:'"+name+"'").test(giants),kind+' whales call with '+name);
 for(const n of ['whaleBlue','whaleFin','whaleHumpback','whaleSperm','whaleCall','whaleBlow','eruption','clamOpen','surfaceWash','cityPump','deepRumble'])assert(lib.run(`sfxHas(${JSON.stringify(n)})`),n+' sound exists');
 const tun=read('src/tunnels.js');
 assert(/doorGrind/.test(tun),'tunnel doors grind');
}
console.log('Passed sfx-world: '+defNames.length+' sounds ('+beds.length+' beds, '+(stats.loops-beds.length)+' emitters), '+stats.built+' variants built in '+lengthMs+' ms, driver, engine and hooks verified');
