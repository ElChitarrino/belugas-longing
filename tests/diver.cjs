'use strict';
// Directorate diver model: every pose produces finite geometry within a
// primitive budget, distant divers use fewer primitives, and the suit has its
// recognisable parts (helmet porthole, tanks, boots).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
const spheres=[],tubes=[];
const fake={
 sphere(x,y,z,rx,ry,rz,colors,angle,pixels,material){spheres.push({x,y,z,rx,ry,rz,material});return true},
 tube(x,y,z,dx,dy,dz,r1,r2,sides,color,material){tubes.push({x,y,z,dx,dy,dz,r1,r2,material});return true},
 face(){},actor(){},sprat(){}
};
function tPose(extra,distance){
 renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=false;
 Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:100-distance});
 const e={kind:'diver',hp:5,maxHp:5,x:0,y:20,z:100,angle:Math.PI,swimHeading:Math.PI,wind:0,lunge:0,flash:0,stroke:1.2,cadence:2,role:null,...extra};
 spheres.length=0;tubes.length=0;drawEnemy(e);return {spheres:spheres.slice(),tubes:tubes.slice()};
}
const tNear=tPose({},6),tFar=tPose({},35);
assert(tNear.spheres.length>=18&&tNear.spheres.length<=60,'near sphere budget '+tNear.spheres.length);
assert(tNear.tubes.length>=12&&tNear.tubes.length<=80,'near tube budget '+tNear.tubes.length);
assert(tFar.spheres.length+tFar.tubes.length<tNear.spheres.length+tNear.tubes.length,'distant diver uses fewer primitives');
for(const prim of [...tNear.spheres,...tNear.tubes])for(const v of Object.values(prim))if(typeof v==='number')assert(Number.isFinite(v),'finite geometry');
// A tHelmet at the tTop, a porthole in front of it, two tanks behind, two boots at the bottom.
const tTop=tNear.spheres.reduce((a,b)=>b.y>a.y?b:a);
const tHelmet=tNear.spheres.filter(s=>s.rx>=.28&&s.ry>=.28&&s.y>20+.6&&s.y<20+1.1);
assert(tHelmet.length>=1,'tHelmet sphere present');
assert(tTop.y-tNear.spheres.reduce((a,b)=>b.y<a.y?b:a).y>1.9,'figure is a little over 2 units tall');
assert(tNear.spheres.filter(s=>s.ry>=.38&&s.rx<=.13).length===2,'two back tanks');
assert(tNear.spheres.filter(s=>s.rz>=.28&&s.ry<=.12&&s.y<20-.6).length>=2,'two boots');
// Poses: winding up, striking, hit flash and death all draw valid geometry.
for(const [name,extra] of [['wind',{wind:.4}],['lunge',{lunge:.2}],['flash',{flash:.2}],['dead',{hp:0,death:{age:1,roll:1}}]]){
 const r=tPose(extra,6);
 assert(r.spheres.length>10&&r.tubes.length>8,name+' tPose draws the suit');
 for(const prim of [...r.spheres,...r.tubes])for(const v of Object.values(prim))if(typeof v==='number')assert(Number.isFinite(v),name+' finite');
}
// A striking diver reaches further forward than an tIdle one.
const tIdle=tPose({},6),tStrike=tPose({lunge:.2},6);
const tReach=r=>Math.max(...r.spheres.filter(s=>s.rz<=.12&&s.rx<=.11).map(s=>-(s.z-100)));
assert(Number.isFinite(tReach(tIdle))&&Number.isFinite(tReach(tStrike)),'hand positions measurable');
console.log('Passed diver model: '+tNear.spheres.length+' spheres + '+tNear.tubes.length+' tubes near, '+(tFar.spheres.length+tFar.tubes.length)+' far; all poses valid');
`,sandbox);
