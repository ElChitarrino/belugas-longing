'use strict';
// Dolphin (Sill) rebuild: lofted body with a melon and beak, blade dorsal, paddle
// pectorals, notched two-sided fluke, bounded budgets. Also checks the Sola GLB
// polygon budgets and that the tail fluke is notched and the eye is a layered build.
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
const fake={face(vertices,color,normals,material,colors){polys.push({vertices,color,normals,material,colors})},
 sphere(x,y,z,rx,ry,rz,pal){solids.push({x,y,z,rx,ry,rz,pal});return true},tube(x,y,z,dx,dy,dz,r1,r2){tubes.push({x,y,z,dx,dy,dz,r1,r2});return true},actor(){},sprat(){}};
function drawSill(close,beat){
 renderer=fake;Object.assign(cam,{x:0,y:10.5,z:-4});focal=800;width=1100;height=750;yawSin=0;yawCos=1;pitchSin=0;pitchCos=1;polys.length=0;solids.length=0;tubes.length=0;
 fishModel('dolphin',(u,v,w)=>[u,10+v,w],beat,close);
 return {polys:polys.slice(),solids:solids.slice(),tubes:tubes.slice()};
}
const finite=m=>m.polys.every(q=>q.vertices.every(v=>v.every(Number.isFinite)))&&m.solids.every(s=>['x','y','z','rx','ry','rz'].every(k=>Number.isFinite(s[k])))&&m.tubes.every(t=>Object.values(t).every(Number.isFinite));
const close=drawSill(true,.6),distant=drawSill(false,.6);
const total=m=>m.polys.length+m.solids.length+m.tubes.length;
// Budget raised 900 -> 1250 earlier on 2026-12-28 and 1250 -> 1700 in the second roundness pass: Sill is the one close-up animal, so her
// body is 28 sides x 32 rows with a per-vertex gradient, plus lens-section dorsal, flippers and fluke (about 1500 polygons).
{
assert(close.polys.length>600&&close.polys.length<1700,'dolphin polygon budget '+close.polys.length);
assert(total(distant)<total(close)*.5,'distant dolphin is cheaper: '+total(distant)+' vs '+total(close));
assert(finite(close)&&finite(distant),'finite geometry');
// Smooth shading everywhere: every polygon (body, fins, flippers, fluke, mouth line) carries unit normals, none is flat-faceted.
assert(close.polys.every(q=>q.normals&&q.normals.length===q.vertices.length),'every dolphin polygon has per-vertex normals');
for(const q of close.polys)for(const n of q.normals)assert(Math.abs(Math.hypot(...n)-1)<1e-6,'unit normals');
assert(close.polys.filter(q=>q.normals.length===4).length>600,'body and fins are smooth lofts');
// Countershading is a real per-vertex gradient (not the 17 palette bands of material()).
const shades=new Set(close.polys.flatMap(q=>q.colors||[]));
assert(shades.size>100,'soft gradient colouring: '+shades.size+' distinct vertex colours');
// Sill is bottlenose grey, not blue: the underwater tint adds the blue, so almost no body vertex colour may lean to blue.
{
 const lean=c=>{const n=parseInt(c.slice(1),16);return (n&255)-(n>>16&255)};
 const cols=close.polys.flatMap(q=>q.colors||[]);
 assert(cols.filter(c=>lean(c)>28).length<cols.length*.03,'dolphin palette leans blue: '+cols.filter(c=>lean(c)>28).length+' of '+cols.length);
 const mean=cols.reduce((a,c)=>a+(parseInt(c.slice(1,3),16)+parseInt(c.slice(3,5),16)+parseInt(c.slice(5,7),16))/3,0)/cols.length;
 assert(mean>110&&mean<190,'dolphin tone is mid grey: '+mean.toFixed(0));
}
const z=close.polys.flatMap(q=>q.vertices).map(v=>v[2]);
assert(Math.max(...z)-Math.min(...z)>2.6&&Math.max(...z)-Math.min(...z)<3.3,'body length');
// Beak: the body keeps narrowing to a rounded tip, melon taller than the beak.
const top=Math.max(...close.polys.flatMap(q=>q.vertices.map(v=>v[1])));
const heightAt=(zz,w=.08)=>{const ys=close.polys.flatMap(q=>q.vertices).filter(v=>Math.abs(v[2]-zz)<w&&Math.abs(v[0])<.05).map(v=>v[1]);return Math.max(...ys)-Math.min(...ys)};
assert(heightAt(.85)>heightAt(1.25)*2,'melon is much taller than the beak: '+heightAt(.85).toFixed(2)+' vs '+heightAt(1.25).toFixed(2));
// Mouth line: a dark strip along both sides of the beak, curling up into a smile.
const mouth=close.polys.filter(q=>q.color==='#3a4048');
assert(mouth.length>=24,'mouth line strips '+mouth.length);
// Eyes: socket rim, dark glossy eye and a small highlight per side, just behind and above the mouth corner.
const dark=c=>{const n=parseInt(c.slice(1),16);return (n>>16&255)+(n>>8&255)+(n&255)<200};
const eyes=close.solids.filter(s=>s.pal.length===2&&dark(s.pal[0])&&s.rx>.04&&s.rx<.06);
assert.equal(eyes.length,2,'two dark glossy eyes');
const highlights=close.solids.filter(s=>s.pal[0]==='#ffffff'&&s.rx<.02);
assert.equal(highlights.length,2,'one highlight per eye');
const sockets=close.solids.filter(s=>s.pal[0]==='#6d767d');
assert.equal(sockets.length,2,'a soft socket rim per eye');
for(const e of eyes){
 assert(Math.abs(e.x)>.2&&e.z>.45&&e.z<.85,'eye sits behind the mouth corner: x '+e.x.toFixed(2)+' z '+e.z.toFixed(2));
 const cornerY=Math.min(...mouth.filter(q=>Math.sign(q.vertices[0][0])===Math.sign(e.x)).flatMap(q=>q.vertices.filter(v=>v[2]<.9&&v[2]>.7).map(v=>v[1])));
 assert(e.y>cornerY,'eye is above the mouth corner');
}
assert(eyes.every(e=>e.rx===e.ry&&e.ry===e.rz),'eyes are true spheres (they stay round whichever way Sill turns)');
// Fluke: a crescent spanning the tail with a notch at the midline and tips swept back.
const tail=close.polys.filter(q=>q.vertices.every(v=>v[2]<-1.15)&&Math.max(...q.vertices.map(v=>Math.abs(v[0])))>.05);
const reach=(lo,hi)=>Math.min(...tail.flatMap(q=>q.vertices).filter(v=>Math.abs(v[0])>=lo&&Math.abs(v[0])<hi).map(v=>v[2]));
assert(tail.length>40,'fluke is a lofted surface: '+tail.length);
assert(Math.max(...tail.flatMap(q=>q.vertices.map(v=>Math.abs(v[0]))))>.7,'fluke spans the tail');
assert(reach(0,.08)>reach(.55,.7)+.15,'fluke trailing edge is notched at the midline');
// Dorsal: a falcate lens-section blade rising from the back with a rounded tip.
const dorsal=close.polys.filter(q=>q.vertices.length===4&&q.vertices.every(v=>v[1]>top-.5)&&Math.max(...q.vertices.map(v=>Math.abs(v[0])))<.05);
assert(dorsal.length>=40,'dorsal blade: '+dorsal.length);
// Flippers: broad paddles low on each side.
const flipper=close.polys.filter(q=>q.vertices.every(v=>Math.abs(v[0])>.3&&v[1]<10-.1&&v[2]>-.3&&v[2]<.9));
assert(flipper.length>=40,'pectoral flippers '+flipper.length);
}
for(const beat of [-1,0,1])assert(finite(drawSill(true,beat)),'tail beat '+beat);
console.log('Passed cetaceans: dolphin '+close.polys.length+' polygons close, '+(total(distant))+' distant; melon, beak, eyes, lens-section fins, notched fluke');
`,sandbox);
// Sola GLB budgets and shape.
const {decode}=require('../dist/src/assets.mjs');
const rd=id=>{const b=fs.readFileSync(path.join(__dirname,'../dist/assets/'+id+'.glb'));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const high=decode(rd('sola')),low=decode(rd('sola-low'));
const hv=high.vertices.length/12,lv=low.vertices.length/12;
assert(hv>12000&&hv<30000,'Sola high vertex budget '+hv);
assert(lv>2000&&lv<6000,'Sola low vertex budget '+lv);
assert(low.indices.length<high.indices.length/4,'Sola low LOD is under a quarter of the high one');
let unit=0;for(let i=0;i<hv;i++){const l=Math.hypot(high.vertices[12*i+3],high.vertices[12*i+4],high.vertices[12*i+5]);if(Math.abs(l-1)<1e-3)unit++}
assert(unit/hv>.999,'Sola normals are unit length');
// Fluke notch: at the midline the trailing edge must not reach as distant back as at the lobes.
const tail=[];for(let i=0;i<hv;i++)if(high.vertices[12*i+2]<-1.5)tail.push([Math.abs(high.vertices[12*i]),high.vertices[12*i+2]]);
const back=lo=>Math.min(...tail.filter(t=>t[0]>=lo&&t[0]<lo+.08).map(t=>t[1]));
assert(back(0)>back(.45)+.15,'fluke trailing edge is notched at the midline');
console.log('Passed Sola mesh: '+hv+' high / '+lv+' low vertices, unit normals, notched fluke');
