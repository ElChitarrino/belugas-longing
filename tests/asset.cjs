const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const {decode,loadSola}=require('../dist/src/assets.mjs');
function read(id){const b=fs.readFileSync('dist/assets/'+id+'.glb');return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}
const raw=read('sola'),high=decode(raw),low=decode(read('sola-low'));
assert.ok(low.indices.length<high.indices.length/3);
assert.equal(high.bones.length,14);assert.equal(Object.keys(high.clips).length,12);
assert.throws(()=>decode(raw.slice(0,200)),/header/);
const end=20+new DataView(raw).getUint32(12,true);
assert.deepEqual(decode(raw.slice(20,end),raw.slice(end+8)).indices,high.indices);
vm.runInNewContext(fs.readFileSync('dist/src/rig.js','utf8')+`
installSola({high,low});resetRig();
for(let i=0;i<240;i++){
 gait+=.1;airborne=i>=100&&i<125;p.vy=i<100?8:-6;
 advanceRig(1/60,Math.sin(i*.05));rigPose(high,.12);
 assert(rig.palette.every(Number.isFinite));
 if(i===130)assert(rig.weights.landing>.1);
}
assert(rig.weights.dive>.1);
`,{high,low,assert,abyssModels:{},approach:(a,b,t)=>a+(b-a)*t,preferences:{motion:false},gait:0,TAU:Math.PI*2,p:{vx:9,vy:1,vz:3,y:99},airborne:false,swimSpeed:10,seaLevel:100,attack:0,hurt:0});
(async()=>{
 global.fetch=async path=>({ok:path.includes('-low'),arrayBuffer:()=>read('sola-low')});
 const pair=await loadSola();assert.equal(pair.high,pair.low);
 global.fetch=async()=>({ok:false});await assert.rejects(loadSola(),/Missing/);
 console.log('Sola GLB, glTF, blending, LOD and failure checks passed');
})().catch(err=>{console.error(err);process.exitCode=1});
