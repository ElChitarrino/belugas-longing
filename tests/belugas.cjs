'use strict';
// The other belugas (pod members, calves, convoy civilians) are drawn with Sola's skinned model: private
// palettes, scarf and armour collapsed, Sola's scars switched off, a bounded count of detailed models,
// a primitive fallback, and Sola's model files untouched.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {decode}=require('../dist/src/assets.mjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const glb=id=>{const b=fs.readFileSync(path.join(__dirname,'../dist/assets/'+id+'.glb'));return b};
const md5=b=>crypto.createHash('md5').update(b).digest('hex');
// Sola's files are generated once and shared by every beluga: they must not change when belugas are tuned.
// Re-pinned 2026-12-27 (twice): the cover-art melon was first made higher, then toned down to a modest forehead; same vertex counts, bones and clips
// (earlier md5s: 3414e84fae3916e410d63e082b6948e5 / 6a23b1edab5c40f199e6311628659b29, before that 68b47c81f969d430e737908d11739bbe / e6b5d388e5b60180cf45b3d7199f7694).
assert.equal(md5(glb('sola')),'c6f19eb0292578c1dc724671f11ef101','sola.glb is byte-identical');
assert.equal(md5(glb('sola-low')),'8698a1ef2f453b5517bbdb6a8c9f8f85','sola-low.glb is byte-identical');
const slice=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const high=decode(slice(glb('sola'))),low=decode(slice(glb('sola-low')));
assert.equal(high.bones.length,14);
assert.equal(high.bones.slice(10).map(b=>b.name).join('/'),'Scarf/Fold/Hem/Armor','bones 10-13 are the scarf and armour');

// Source shape: one shared builder, no per-beluga primitives left in the draw paths.
const actors=read('src/actors.js'),world=read('src/world.js'),pres=read('src/presentation.js'),rend=read('src/renderer.js'),abyss=read('abyss.js'),rig=read('src/rig.js');
assert(!/function drawBelugaPod\(/.test(world),'world.js no longer builds pods from ellipsoids');
assert(/drawBelugaPods\(\)/.test(world),'drawFriends draws pods through the shared builder');
assert(/drawConvoy\(\)/.test(pres)&&!/mesh\(x,y,z,\.17,\.13,\.33/.test(pres),'the convoy uses the shared builder');
const builder=actors.slice(actors.indexOf('function drawBeluga('),actors.indexOf('function belugaPodMember('));
assert(builder.includes('belugaPose(')&&builder.includes("'solaRig'")&&builder.includes("'solaLite'")&&!/\bmesh\(/.test(builder),'drawBeluga draws the skinned model, not primitives');
assert(/renderer\.actor\(solaAssets\?\(economy\|\|preferences\.quality==='fast'\?'solaLite':'solaRig'\):'sola',at\(0,0,0\),basis,pose\.motion,tint\)/.test(actors),'Sola keeps the default accent colour');
assert(/lureTint\.x>\.3/.test(rend)&&/defaultAccent=\[\.64,1,\.87\]/.test(rend),'scars need the accent that only Sola has');
assert(/a\.palette\|\|rig\.palette/.test(rend)&&/a\.palette\|\|rig\.palette/.test(abyss),'both passes use the actor palette when given');
assert(/BELUGA_HIGH_RANGE=30,BELUGA_HIGH_CAP=6/.test(actors),'LOD policy: detailed models within 30 m, at most 6 per frame');
assert(/rigPose\(model,look\)/.test(rig)&&/function sampleClips/.test(rig)&&/function solveSkeleton/.test(rig),'rig.js shares the clip sampler and the bone solver');

const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,high,low});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const out=vm.runInContext(`(function(){
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
installSola({high,low});
const actors=[],solids=[];
const fake={face(){},sphere(x,y,z,rx,ry,rz){solids.push({x,y,z,rx,ry,rz});return true},tube(){return true},sprat(){},
 actor(kind,origin,basis,motion,tint,accent,palette){actors.push({kind,origin,basis,motion,tint,accent,palette})}};
function setup(){renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=false;time=500;
 Object.assign(p,{x:0,y:seaLevel-4,z:0});Object.assign(cam,{x:0,y:seaLevel-3,z:0});viewYaw=0;yawSin=0;yawCos=1;actors.length=0;solids.length=0}
// A pod whose first member is near the given distance straight ahead of the camera.
function podAt(distance,key){const probe={x:0,z:0,phase:0,key};const a=podPosition(probe,0);probe.x=-a.x;probe.z=distance-a.z;probe.key=key;return probe}
const finite=a=>Array.from(a).every(Number.isFinite);
const report=[];

// 1) A close pod: three belugas, all detailed, each with its own finite palette.
setup();
const close=podAt(14,'pod/near');drawBelugaPod(close,{high:0});
assert.equal(actors.length,3,'three pod members');
assert(actors.every(a=>a.kind==='solaRig'),'close members use the 50k-triangle model');
assert.equal(new Set(actors.map(a=>a.palette)).size,3,'every member owns its palette');
for(const a of actors){
 assert(a.palette.length===224&&finite(a.palette)&&finite(a.basis)&&finite(a.origin),'finite pose');
 assert.deepEqual(Array.from(a.accent),[0,0,0],'no Sola scars');
 for(let b=10;b<14;b++)assert(a.palette.slice(b*16,b*16+16).every(v=>v===0),'bone '+b+' collapsed (no scarf)');
 for(let b=0;b<10;b++)assert(a.palette.slice(b*16,b*16+16).some(v=>v!==0),'bone '+b+' alive');
}
const [mother,bull,calf]=actors;
const size=a=>Math.hypot(a.basis[6],a.basis[7],a.basis[8]);
assert(size(calf)<size(mother)*.7&&size(bull)>=size(mother),'a calf is smaller, the second adult is larger');
assert(calf.tint[0]<mother.tint[0]-.2,'the calf is greyer');
report.push('pod near '+actors.map(a=>a.kind).join('/'));

// 2) LOD: far pods use the 9k-triangle model, the economy and fast settings never use the big one.
setup();drawBelugaPod(podAt(48,'pod/far'),{high:0});
assert(actors.length===3&&actors.every(a=>a.kind==='solaLite'),'far members use the low model');
setup();economy=true;drawBelugaPod(close,{high:0});assert(actors.every(a=>a.kind==='solaLite'),'economy mode: low model');
setup();preferences.quality='fast';drawBelugaPod(close,{high:0});assert(actors.every(a=>a.kind==='solaLite'),'fast quality: low model');
setup();const budget={high:0};for(let i=0;i<4;i++)drawBelugaPod(podAt(10+i*3,'pod/'+i),budget);
const detailed=actors.filter(a=>a.kind==='solaRig').length;
assert.equal(actors.length,12);assert.equal(detailed,6,'at most six detailed models per frame, got '+detailed);
report.push('LOD 6 detailed of 12');

// 3) Animation: the pose moves, stays finite for a long swim, and a pod answers when called.
setup();drawBelugaPod(close,{high:0});const first=Array.from(actors[0].palette);
let moved=0;
for(let i=0;i<900;i++){time+=1/30;actors.length=0;drawBelugaPod(close,{high:0});
 assert(actors.length===3&&actors.every(a=>finite(a.palette)&&finite(a.basis)&&finite(a.origin)),'finite at frame '+i);
 if(i===400)moved=actors[0].palette.some((v,j)=>Math.abs(v-first[j])>.01)?1:0}
assert(moved,'the swim cycle moves the bones');
podReply={key:close.key,start:time,answered:true};time+=2;actors.length=0;drawBelugaPod(close,{high:0});assert(actors.length===3&&finite(actors[0].basis),'answering pod');
podReply=null;
// Two sets of belugas drawn in one frame never share a palette buffer.
setup();drawBelugaPod(podAt(14,'pod/a'),{high:0});drawBelugaPod(podAt(20,'pod/b'),{high:0});
assert.equal(new Set(actors.map(a=>a.palette)).size,6,'six distinct palettes in one frame');
for(let i=0;i<60;i++){const probe=podAt(14,'pod/churn'+i);drawBelugaPod(probe,{high:0})}
assert(belugaScratch.size<=BELUGA_SLOTS,'scratch buffers are recycled');

// 4) Convoy civilians: four small low-model belugas.
setup();escort=newEscort({x:0,y:seaLevel-4,z:10});drawConvoy();
assert.equal(actors.length,4,'four civilians');
assert(actors.every(a=>a.kind==='solaLite'&&size(a)<.4&&finite(a.palette)&&finite(a.basis)),'civilians are small low-model calves');
escort=null;actors.length=0;drawConvoy();assert.equal(actors.length,0,'no convoy, no civilians');

// 5) Fallbacks: without the model (or without the WebGL renderer) pods use the primitive builder.
setup();const saved=solaAssets;solaAssets=null;drawBelugaPod(close,{high:0});
assert.equal(actors.length,0);assert(solids.length>20&&solids.every(s=>Object.values(s).every(Number.isFinite)),'primitive pod when the model is missing: '+solids.length);
solaAssets=saved;
setup();escort=newEscort({x:0,y:seaLevel-4,z:10});solaAssets=null;drawConvoy();assert(actors.length===0&&solids.length>=8,'primitive civilians');solaAssets=saved;escort=null;
report.push('fallbacks ok');
return report.join('; ');
})()
`,sandbox);
console.log('Passed belugas: '+out);
