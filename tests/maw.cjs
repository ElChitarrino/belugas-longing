'use strict';
// Mourning Maw jaws and the pilot / sperm whale heads: smooth lofts with unit normals,
// finite geometry, a hinged lower jaw that opens on the opened-up, and polygon budgets.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();preferences.range=300;
const polys=[],solids=[],tubes=[];
const fake={face(vertices,color,normals,material){polys.push({vertices,color,normals,material})},
 sphere(x,y,z,rx,ry,rz){solids.push({x,y,z,rx,ry,rz});return true},tube(x,y,z,dx,dy,dz,r1,r2){tubes.push({x,y,z,dx,dy,dz,r1,r2});return true},actor(){},sprat(){}};
const grab=()=>({polys:polys.slice(),solids:solids.slice(),tubes:tubes.slice()});
const reset_=()=>{renderer=fake;polys.length=0;solids.length=0;tubes.length=0};
function drawMaw(near_,warning){reset_();fishModel('monsterfish',(u,v,w)=>[u,10+v,w],0,near_,warning);return grab()}
function drawWhale(id,away){reset_();
 const e={hp:5,homeX:0,wind:0,role:{id,color:'#a4deff',house:Math.floor(id/6)}};
 wildShape(e,(u,v,w)=>[u,10+v,w],0,away);return grab()}
const finite=m=>m.polys.every(q=>q.vertices.every(v=>v.every(Number.isFinite)))&&m.solids.every(s=>Object.values(s).every(Number.isFinite))&&m.tubes.every(t=>Object.values(t).every(Number.isFinite));
const total=m=>m.polys.length+m.solids.length+m.tubes.length;
const near_=drawMaw(true,false),away=drawMaw(false,false),opened=drawMaw(true,true);
assert(finite(near_)&&finite(away)&&finite(opened),'finite maw geometry');
assert(total(near_)>400&&total(near_)<1400,'maw polygon budget '+total(near_));
assert(total(away)<total(near_)*.6,'distant maw is cheaper: '+total(away)+' vs '+total(near_));
for(const m of [near_,opened])for(const q of m.polys)if(q.normals)for(const n of q.normals)assert(Math.abs(Math.hypot(...n)-1)<1e-6,'unit normals');
// The jaws are smooth lofts: many quads carrying four analytic normals beyond the body.
const lofted=m=>m.polys.filter(q=>q.normals&&q.normals.length===4&&q.vertices.every(v=>v[2]>1.8)).length;
assert(lofted(near_)>=100,'jaw loft quads: '+lofted(near_));
// The lower jaw drops on the opened-up.
const lowest=m=>Math.min(...m.polys.flatMap(q=>q.vertices).filter(v=>v[2]>3.3).map(v=>v[1]));
assert(lowest(opened)<lowest(near_)-.2,'lower jaw opens: '+lowest(opened).toFixed(2)+' vs '+lowest(near_).toFixed(2));
// The lower jaw protrudes past the upper.
assert(Math.max(...near_.polys.flatMap(q=>q.vertices.map(v=>v[2])))>3.8,'lower jaw reaches forward');
// Whales: pilot (9) and sperm (11) heads are smooth lofts and stay within budget.
const budgets={};
for(const id of [9,11]){
 const n=drawWhale(id,false),f=drawWhale(id,true);
 assert(finite(n)&&finite(f),'finite whale '+id);
 // Budget raised 400 -> 460 on 2026-12-28 (v109 follow-up): the heads are superellipse lofts with 18-20 sides (sperm head 17 rows, lower jaw 10 rows).
 assert(n.polys.length>=60&&n.polys.length<460,'whale '+id+' polygons '+n.polys.length);
 assert(total(f)<total(n),'whale '+id+' LOD');
 for(const q of n.polys)if(q.normals)for(const v of q.normals)assert(Math.abs(Math.hypot(...v)-1)<1e-6,'whale unit normals');
 assert(n.polys.filter(q=>q.normals&&q.normals.length===4).length>=60,'whale '+id+' head is smooth');
 budgets[id]=n.polys.length;
}
const sperm=drawWhale(11,false).polys.flatMap(q=>q.vertices),pilot=drawWhale(9,false).polys.flatMap(q=>q.vertices);
assert(Math.max(...sperm.map(v=>v[2]))>Math.max(...pilot.map(v=>v[2])),'sperm head is longer than the pilot melon');
console.log('Passed maw: '+total(near_)+' near_ / '+total(away)+' distant primitives, jaw '+lofted(near_)+' lofted quads, whale heads '+JSON.stringify(budgets));
`,sandbox);
