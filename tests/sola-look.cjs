'use strict';
// Sola's look (2026-12-27): no engine attachments on the suits, a round F shot (orb, muzzle charge, burst ring), a higher
// F shot / charge sound, and the cover-art melon (glb pins). Run with node tests/sola-look.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {decode}=require('../dist/src/assets.mjs');
const {loadSfx}=require('./audio-mock.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');

// ---- 1. engines: no jet pods, nozzles or exhaust glow on Sola ---------------------------------------------------------
for(const f of ['src/suitgear.js','src/foundry.js'])
 assert(!/jet|thruster|nozzle|exhaust|turbine|propell|engine/i.test(read(f).split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n').replace(/\/\/.*$/gm,'')),f+' has no engine-like attachments');
// The Tide drawer must not build any mesh or branch any more (the pods were an ellipsoid, a nozzle branch and a glow sphere per side).
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
mode='play';preferences.motion=false;preferences.quality='balanced';economy=false;
const realMesh=mesh,realBranch=branch,realPolygon=polygon;
const calls={mesh:[],branch:[],polygon:0};
mesh=(...a)=>{calls.mesh.push(a);};branch=(...a)=>{calls.branch.push(a);};polygon=(...a)=>{calls.polygon++;};
const id=(x,y,z)=>[x,y,z];
for(const lite of [false,true])for(const flare of [0,1]){
 calls.mesh.length=calls.branch.length=0;calls.polygon=0;
 suitArmorDrawers.tide(gearKit(id,0,null),{lite,flare});
 assert.equal(calls.mesh.length+calls.branch.length,0,'Tide wears no pod, nozzle or glow sphere (lite='+lite+', flare='+flare+')');
 assert(calls.polygon>=4,'the brow plates and the dorsal stabiliser are still drawn');
}
// The change animation still works through the (now thinner) slot 0 and slot 1.
for(const u of [0,.01,.3,.7,1]){calls.polygon=0;suitArmorDrawers.tide(gearKit(id,0,()=>u),{lite:false,flare:0});assert(calls.polygon>=(u<=.02?0:4),'tide piece progress '+u);}
// No suit places a glowing sphere or tube behind the flanks where the pods' exhaust used to be (|x|=.5, z=-.6, any suit).
for(const suitId of Object.keys(suitArmorDrawers)){
 calls.mesh.length=calls.branch.length=0;
 suitArmorDrawers[suitId](gearKit(id,0,null),{lite:false,flare:1,lamp:false},(x,y,z)=>[x,y,z]);
 const pod=calls.mesh.filter(m=>Math.abs(Math.abs(m[0])-.50)<.02&&Math.abs(m[1]+.05)<.02&&m[2]<-.5&&m[2]>-.7);
 assert.equal(pod.length,0,suitId+' has nothing where the exhaust glow was');
}
mesh=realMesh;branch=realBranch;polygon=realPolygon;
})()`,sandbox);

// ---- 2. F shot is round: orb, muzzle charge, burst ring --------------------------------------------------------------
vm.runInContext(`(()=>{
const spheres=[],tubes=[],faces=[];
const fake={sphere(x,y,z,rx,ry,rz,colors,angle,pixels,material){spheres.push({x,y,z,rx,ry,rz,colors,material});return true},
 tube(x,y,z,dx,dy,dz,r1,r2,sides,color,material){tubes.push({x,y,z,dx,dy,dz,r1,r2,color,material});return true},
 face(vertices,color,normals,material,colors){faces.push({vertices,color,normals,material,colors})},actor(){},sprat(){}};
const clear=()=>{spheres.length=tubes.length=faces.length=0};
function setup(id='tide'){
 reset();mode='play';preferences.motion=false;preferences.quality='balanced';economy=false;renderer=fake;suit=id;suitChange=null;
 time=50;stamina=100;attack=0;attackCooldown=0;dodge=0;shots=[];resetSuitFx();splashes=[];swimWake=[];
 Object.assign(p,{x:0,y:20,z:100,dx:0,dy:0,dz:1});Object.assign(cam,{x:0,y:22,z:94});swimYaw=0;cancelFire();clear();
}
let sheets=0;const realSheet=waterSheet;waterSheet=(...a)=>{sheets++;return realSheet(...a)};
const round=s=>Math.abs(s.rx-s.ry)<1e-9&&Math.abs(s.ry-s.rz)<1e-9;
const radii={};
// (a) flying orb: round light spheres plus a sprite halo, no streak sheet and no tube
for(const heavy of [false,true]){
 setup();sheets=0;shots.push({x:0,y:20,z:104,dx:0,dy:0,dz:1,phase:0,t:1,speed:60,heavy,travel:0,reach:30});
 drawWaterMotion();
 const orb=spheres.filter(s=>s.material===surface.light);
 assert(orb.length>=2&&orb.every(round),'the '+(heavy?'charged ':'')+'shot is a round orb: '+orb.length);
 assert.equal(sheets,0,'no elongated water sheet around the shot');
 assert(tubes.length>=3,'the jet is a tapered pressure spindle (tail, nose, core streak): '+tubes.length);
 assert(tubes.every(t=>Math.max(t.r1,t.r2)<=(heavy?.52:.30)),'the spindle is never wider than the old orb');
 assert(faces.some(f=>f.material===surface.plankton),'a soft halo sprite');
 radii[heavy?'heavy':'light']=Math.max(...orb.map(s=>s.rx));
}
assert(radii.heavy>radii.light*1.4,'the charged orb is clearly bigger');
// still under reduced motion: same radius two frames apart
setup();preferences.motion=true;shots.push({x:0,y:20,z:104,dx:0,dy:0,dz:1,phase:0,t:1,speed:60,heavy:false,travel:0,reach:30});
drawWaterMotion();const r1=Math.max(...spheres.map(s=>s.rx));clear();time+=.05;drawWaterMotion();assert.equal(Math.max(...spheres.map(s=>s.rx)),r1,'no pulse with reduced motion');
setup();preferences.motion=false;shots.push({x:0,y:20,z:104,dx:0,dy:0,dz:1,phase:0,t:1,speed:60,heavy:false,travel:0,reach:30});
drawWaterMotion();const r2=Math.max(...spheres.map(s=>s.rx));clear();time+=.05;drawWaterMotion();assert.notEqual(Math.max(...spheres.map(s=>s.rx)),r2,'the orb pulses slightly');
// fast quality: fewer parts, still round
setup();preferences.quality='fast';shots.push({x:0,y:20,z:104,dx:0,dy:0,dz:1,phase:0,t:1,speed:60,heavy:false,travel:0,reach:30});
drawWaterMotion();const fastSprites=faces.filter(f=>f.material===surface.plankton).length;
setup();shots.push({x:0,y:20,z:104,dx:0,dy:0,dz:1,phase:0,t:1,speed:60,heavy:false,travel:0,reach:30});drawWaterMotion();
assert(fastSprites<faces.filter(f=>f.material===surface.plankton).length,'fast quality drops the outer halo');
// (b) charging: a round orb in front of the muzzle that grows with the charge, brighter when ready
const orbAt=age=>{setup();chargeAge=age;clear();sheets=0;drawPlayer();const o=spheres.filter(s=>s.material===surface.light&&round(s)&&s.rx>.05&&s.rx<.6).sort((a,b)=>b.rx-a.rx)[0];return o};
const early=orbAt(.2),late=orbAt(chargeSeconds);
assert(early&&late&&late.rx>early.rx*1.8,'the muzzle orb grows while charging: '+(early&&early.rx)+' -> '+(late&&late.rx));
assert(late.z>p.z+1.45,'the orb sits in front of the rostrum: '+late.z);
assert.equal(sheets,0,'the charge is no longer a flat water sheet');
setup();chargeAge=chargeSeconds;clear();drawPlayer();assert(faces.filter(f=>f.material===surface.light).length>=12,'a ready shot adds a halo ring');
for(const id of ['frost','thermal','lumen','volt']){setup(id);chargeAge=.5;clear();drawPlayer();assert(spheres.some(s=>s.material===surface.light&&round(s)),id+' charges a round orb');}
setup();preferences.quality='fast';chargeAge=.5;clear();drawPlayer();assert(spheres.some(s=>round(s)&&s.material===surface.light),'fast quality charges too');
// (c) release and impact: a thin round ring across the flight direction
setup();sprayBurst(0,20,102,0,0,1,1,'impact',false);clear();splashes.at(-1).age=.15;drawWaterMotion();
const ring=faces.filter(f=>f.material===surface.light);assert(ring.length>=14,'an impact ring of quads: '+ring.length);
const zs=ring.flatMap(f=>f.vertices.map(v=>v[2]));assert(Math.max(...zs)-Math.min(...zs)<.05,'the ring lies across the travel direction (flat in z)');
// (d) the frost / ember / lumen bolts each have their own shape (2026-12-28): ice lance, molten blob, needle of light
const shape={};
for(const kind of ['frost','ember','lumen']){
 setup(kind==='ember'?'thermal':kind);suitFx.frostBolts.push({x:0,y:20,z:104,dx:0,dy:0,dz:1,t:1,speed:40,age:.2,kind});clear();drawSuitFx();
 shape[kind]={spheres:spheres.filter(s=>s.material===surface.light).length,tubes:tubes.length,star:faces.filter(f=>f.material===surface.light).length};
}
assert(shape.frost.spheres===0&&shape.frost.tubes>=8,'frost is a crystal lance of cones, no orb: '+JSON.stringify(shape.frost));
assert(shape.ember.spheres>=4,'thermal is a lump of merged round lobes: '+JSON.stringify(shape.ember));
assert(shape.lumen.spheres===0&&shape.lumen.tubes>=2&&shape.lumen.star>=2,'lumen is a needle with a flare cross: '+JSON.stringify(shape.lumen));
renderer=null;waterSheet=realSheet;
})()`,sandbox);

// ---- 3. F sounds are higher ------------------------------------------------------------------------------------------
// Baselines measured on the old designs (dsp.centroid of variant 0, channel 0, 32 kHz) before the 2026-12-27 change:
const baseline={'cmb.tide.fire':1106,'cmb.tide.heavy':271,'cmb.tide.charge':785},baseRms={'cmb.tide.fire':-19.9,'cmb.tide.heavy':-14.8,'cmb.tide.charge':-13.3};
const lib=loadSfx({files:['src/sfx-combat.js']});
const render=lib.run('(name,variant)=>{const r=sfxSynth(name,variant);return {rate:r.rate,channels:r.channels}}');
const cent={};
for(const [name,was] of Object.entries(baseline)){
 const b=render(name,0).channels[0],c=lib.dsp.centroid(b),rms=20*Math.log10(lib.dsp.rms(b)),peak=lib.dsp.peak(b);
 cent[name]=Math.round(c);
 assert(c>=was*1.3,name+' centroid '+Math.round(c)+' Hz is at least 1.3x the old '+was+' Hz (about +5 semitones)');
 assert(rms<=baseRms[name]+3,name+' is at most 3 dB louder: '+rms.toFixed(1)+' dB vs '+baseRms[name]);
 assert(peak<=.9,name+' does not clip, peak '+peak.toFixed(2));
}
assert(cent['cmb.tide.heavy']<cent['cmb.tide.fire'],'the charged shot is still deeper than the quick one');
// the charge sweep starts and ends higher for Tide than for the other suits, and the full-charge ping is pitched up
lib.run("var __calls=[];sfxHas=()=>true;sfxLoop=(...a)=>{__calls.push(a);return {}};var suit='tide';");
lib.run("csChargeUpdate(0);csChargeUpdate(1);");
const tide=lib.run('__calls.map(c=>c[3].rate)');
lib.run("__calls.length=0;suit='frost';csChargeUpdate(0);csChargeUpdate(1);");
const frost=lib.run('__calls.map(c=>c[3].rate)');
assert(tide[0]>frost[0]*1.08&&tide[1]>frost[1]*1.15,'the Tide charge sweep ends higher than before: '+tide+' vs '+frost);
assert(lib.run('csChargePing.tide')>=1.2&&lib.run('csChargePing.tide')<=1.5,'the ready ping is pitched up for Tide');
// legacy fallback foley (used without the new engine) is lifted too
const audioJs=read('src/audio.js');
assert(/tide:\{jet:\[\[0,\.23,3335,1095/.test(audioJs)&&/tideHeavy:\{jet:\[\[0,\.41,4375,965/.test(audioJs),'legacy tide foley is pitched up');

// ---- 4. the cover-art melon -------------------------------------------------------------------------------------------
const buf=id=>{const b=fs.readFileSync(path.join(__dirname,'../dist/assets/'+id+'.glb'));return b};
const md5=b=>crypto.createHash('md5').update(b).digest('hex');
const slice=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
assert.equal(md5(buf('sola')),'c6f19eb0292578c1dc724671f11ef101','sola.glb pinned (regenerate with node tools/sola.cjs, then update here and in belugas.cjs)');
assert.equal(md5(buf('sola-low')),'8698a1ef2f453b5517bbdb6a8c9f8f85','sola-low.glb pinned');
// sizes stay within 15 % of the old files (2,250,600 and 490,956 bytes)
assert(Math.abs(buf('sola').length/2250600-1)<.15&&Math.abs(buf('sola-low').length/490956-1)<.15,'file sizes about the same');
const high=decode(slice(buf('sola'))),low=decode(slice(buf('sola-low')));
assert.equal(high.vertices.length/12,26112,'high vertex count unchanged');assert.equal(low.vertices.length/12,5073,'low vertex count unchanged');
assert.equal(high.indices.length/3,49888);assert.equal(low.indices.length/3,9110);
assert.equal(high.bones.map(b=>b.name).join('/'),'Spine/Neck/Melon/Lumbar/Peduncle/Tail/Fluke.L/Fluke.R/Fin.L/Fin.R/Scarf/Fold/Hem/Armor','skeleton unchanged');
assert.equal(Object.keys(high.clips).join('/'),'idle/cruise/sprint/surface/rise/dive/breach/landing/turn/attack/hit/recovery','clips unchanged');
// (vertex layout: 12 floats per vertex, position first)
// Dome height: the first model peaked at y=.645, a later pass overshot at .755 (the cover art shows a modest forehead that
// rises only a little above the back at y=.54): the head now peaks between the two.
let top=-9,topZ=0;for(let i=0;i<high.vertices.length;i+=12){const z=high.vertices[i+2],y=high.vertices[i+1];if(z>.8&&z<1.3&&y>top){top=y;topZ=z}}
assert(top>.57&&top<.65,'melon is a modest forehead, not a hump: '+top.toFixed(3));
assert(topZ>.95&&topZ<1.2,'the forehead sits over the beak: z='+topZ.toFixed(2));
// the rostrum is gentle: at z=1.38 the head is no taller than 0.4 m
let h=-9,l=9;for(let i=0;i<high.vertices.length;i+=12)if(Math.abs(high.vertices[i+2]-1.38)<.01){h=Math.max(h,high.vertices[i+1]);l=Math.min(l,high.vertices[i+1]);}
assert(h-l<.4,'short, gentle rostrum: '+(h-l).toFixed(3));
assert(read('sw.js').includes("'assets/sola.glb'")&&read('sw.js').includes("'assets/sola-low.glb'"),'both models stay in the offline cache');
console.log('Passed sola-look: no engines, round shot orb/charge/ring, F sound centroids '+JSON.stringify(cent)+' Hz, cover-art melon top '+top.toFixed(3));
