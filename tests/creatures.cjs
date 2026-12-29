'use strict';
// Octopus and fish models: finite geometry, unit normals on lofted bodies, real
// fins, a cheaper distant version, bounded polygon budgets and valid poses.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
const polys=[],solids=[],tubes=[];
const fake={face(vertices,color,normals,material){polys.push({vertices,color,normals,material})},
 sphere(x,y,z,rx,ry,rz){solids.push({x,y,z,rx,ry,rz});return true},tube(x,y,z,dx,dy,dz,r1,r2){tubes.push({x,y,z,dx,dy,dz,r1,r2});return true},actor(){},sprat(){}};
function draw(kind,distance,extra={}){
 renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=false;
 Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:100-distance});
 const e={kind,hp:5,maxHp:5,x:0,y:20,z:100,angle:Math.PI,swimHeading:Math.PI,wind:0,lunge:0,flash:0,stroke:1.1,cadence:2,role:null,...extra};
 polys.length=0;solids.length=0;tubes.length=0;drawEnemy(e);return {polys:polys.slice(),solids:solids.slice(),tubes:tubes.slice()};
}
const finite=m=>m.polys.every(q=>q.vertices.every(v=>v.every(Number.isFinite)))&&m.solids.every(s=>Object.values(s).every(Number.isFinite))&&m.tubes.every(t=>Object.values(t).every(Number.isFinite));
const total=m=>m.polys.length+m.solids.length+m.tubes.length;
let report=[];
for(const kind of ['barracuda','piranha','monsterfish']){
 const near=draw(kind,kind==='monsterfish'?14:6),far=draw(kind,kind==='monsterfish'?40:35);
 assert(near.polys.length>200&&near.polys.length<1600,kind+' near polygon budget '+near.polys.length);
 if(kind==='monsterfish')assert(total(far)===total(near),'the huge anglerfish is always drawn in full detail');
 else assert(total(far)<total(near)*.7,kind+' distant fish is cheaper: '+total(far)+' vs '+total(near));
 assert(finite(near)&&finite(far),kind+' finite geometry');
 for(const q of near.polys)if(q.normals)for(const n of q.normals)assert(Math.abs(Math.hypot(...n)-1)<1e-6,kind+' unit normals');
 const lofted=near.polys.filter(q=>q.normals&&q.normals.length===4);
 assert(lofted.length>sideCount(kind)*8,kind+' body is a smooth loft of many quads');
 // fins are thin blades: some quads must sit well above the body centre line and be thin across
 const top=Math.max(...near.polys.flatMap(q=>q.vertices.map(v=>v[1])));
 const dorsal=near.polys.filter(q=>q.vertices.every(v=>v[1]>top-(kind==='monsterfish'?1.4:.3))&&q.vertices.length===4&&q.normals);
 assert(dorsal.length>=2,kind+' has a dorsal fin built from blade quads');
 for(const [name,extra] of [['wind',{wind:.4}],['lunge',{lunge:.2}],['flash',{flash:.2}],['dead',{hp:0,death:{age:1,roll:1}}]]){
  const r=draw(kind,kind==='monsterfish'?14:6,extra);assert(r.polys.length>200&&finite(r),kind+' '+name+' pose');
 }
 report.push(kind+' '+near.polys.length);
}
function sideCount(kind){return kind==='monsterfish'?30:26}
for(const kind of ['octopus']){
 const near=draw(kind,6),far=draw(kind,35);
 assert(near.tubes.length>=45&&near.tubes.length<=90,'octopus arms: '+near.tubes.length+' tubes');
 assert(far.tubes.length<near.tubes.length*.6,'distant octopus has fewer, shorter arms');
 assert(near.solids.length>=25,'octopus mantle, head, eyes, suckers: '+near.solids.length);
 assert(near.polys.length>=8,'octopus has webbing between its arms');
 assert(finite(near)&&finite(far),'octopus finite');
 const eyes=near.solids.filter(s=>s.rz>=.09&&s.rz<=.11&&s.ry>.09&&s.ry<.12);
 assert(eyes.length>=2,'octopus has two eyes');
 const spanX=Math.max(...near.tubes.map(t=>t.x+t.dx))-Math.min(...near.tubes.map(t=>t.x+t.dx)),spanZ=Math.max(...near.tubes.map(t=>t.z+t.dz))-Math.min(...near.tubes.map(t=>t.z+t.dz));
 assert(Math.max(spanX,spanZ)>1.4,'arms spread wide, '+Math.max(spanX,spanZ).toFixed(2));
 for(const [name,extra] of [['wind',{wind:.4}],['lunge',{lunge:.2}],['flash',{flash:.2}],['dead',{hp:0,death:{age:1,roll:1}}]]){
  const r=draw(kind,6,extra);assert(r.tubes.length>=45&&finite(r),'octopus '+name+' pose');
 }
 report.push('octopus '+near.tubes.length+' arms segments, '+near.solids.length+' solids');
}
console.log('Passed creatures: '+report.join(', ')+'; smooth normals, blade fins, LOD and all poses valid');
`,sandbox);
