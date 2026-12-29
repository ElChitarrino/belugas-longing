'use strict';
// Offshore city architecture (drawCities): per-lot primitive budget near/mid/far,
// finite geometry, a mix of lit and dark windows, deterministic under reduced
// motion, and the real Canvas-fallback primitives run without throwing.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`(()=>{
worldSeed=7241;
const cities=[];
for(let gx=-3;gx<=3;gx++)for(let gz=-3;gz<=3;gz++){const c=generateCity(gx,gz);if(c)cities.push(c)}
assert(cities.length>5,'enough cities to sample');
const real={box,tower,mesh,branch,polygon,attends,drawCourse,localCitySites};
const place=(b,dist)=>{p.x=b.x+dist;p.z=b.z;p.y=b.y+5;cam.x=p.x+3;cam.z=p.z-6;cam.y=p.y+4};
// Canvas fallback: real primitives, a real near view of a whole city.
drawCourse=()=>{};localCitySites=()=>{};
{
 const city=cities[0];nearbyCities=[city];
 assert(!renderer,'sandbox has no WebGL');resize();
 let most=0;
 for(const dist of [8,30,60,120]){
  const b=city.lots[0];place(b,dist);
  const dx=b.x-cam.x,dz=b.z-cam.z,len=Math.hypot(dx,dz);
  yawSin=dx/len;yawCos=dz/len;pitchSin=0;pitchCos=1;
  faces.length=0;poolCursor.fill(0);drawCities();most=Math.max(most,faces.length);
 }
 assert(most>0,'Canvas path produced faces');
}
attends=()=>true;
let log=null,counts=null,bad=0;
const note=(kind,args)=>{counts[kind]++;if(log)log.push(kind+JSON.stringify(args))};
const finite=list=>list.flat(2).every(v=>typeof v!=='number'||Number.isFinite(v));
box=(...a)=>{note('box',a);if(!finite(a.slice(0,6))||a[6].length<3||!a[6].every(c=>/^#[0-9a-f]{6}$/.test(c)))bad++};
tower=(...a)=>{note('tower',a);if(!finite(a.slice(0,5)))bad++};
mesh=(...a)=>{note('mesh',a);if(!finite(a.slice(0,6)))bad++};
branch=(...a)=>{note('branch',a);if(!finite(a.slice(0,4)))bad++};
polygon=(v,c,cap,n,m)=>{note('polygon',[v,c,m]);if(!finite(v)||v.length<3||typeof c!=='string'||!/^#[0-9a-f]{6}$/.test(c))bad++;if(m===surface.light)counts.lit++;else if(m===surface.metal&&cityKits.get(nearbyCities[0].style)?.glass===c)counts.dark++};
const zero=()=>({box:0,tower:0,mesh:0,branch:0,polygon:0,lit:0,dark:0});
const total=c=>c.box+c.tower+c.mesh+c.branch+c.polygon;
const stats={};
for(const [label,dist,limit,avgLimit] of [['near',12,190,110],['mid',60,14,9],['far',120,1,1]]){
 let sum=0,max=0,lit=0,dark=0,n=0;
 for(const city of cities)for(const b of city.lots){
  counts=zero();nearbyCities=[{...city,lots:[b]}];place(b,dist);drawCities();
  const t=total(counts);sum+=t;max=Math.max(max,t);lit+=counts.lit;dark+=counts.dark;n++;
 }
 stats[label]={avg:sum/n,max,lit,dark};
 assert(max<=limit,label+' max primitives per lot '+max);
 assert(sum/n<=avgLimit,label+' average primitives per lot '+(sum/n).toFixed(1));
}
assert(stats.near.lit>0&&stats.near.dark>stats.near.lit*.5,'near windows mix lit and dark glass: '+stats.near.lit+'/'+stats.near.dark);
assert(stats.mid.lit>0,'mid distance keeps lit window clusters');
assert.equal(bad,0,'all primitives finite');
// Every style shows up across the sample.
const styles=new Set(cities.flatMap(c=>c.lots.map(cityStyle)));
assert.equal(styles.size,5,'all five lot styles used');
// Reduced motion: drawing is frozen in time.
preferences.motion=true;
const city=cities[0];nearbyCities=[city];place(city.lots[0],10);
const frame=t=>{time=t;log=[];counts=zero();drawCities();const out=log;log=null;return out.join('\\n')};
const a=frame(10),b=frame(37.3);
assert(a.length>0);
assert.equal(a,b,'reduced motion: identical drawing at different times');
preferences.motion=false;
assert.notEqual(frame(10),frame(37.3),'full motion: kelp sways');
assert.equal(frame(12),frame(12),'deterministic for a given time');
Object.assign(globalThis,real);
console.log('cities ok: near avg '+stats.near.avg.toFixed(1)+' max '+stats.near.max+', mid avg '+stats.mid.avg.toFixed(1)+', far '+stats.far.avg+'; lit '+stats.near.lit+' dark '+stats.near.dark);
})()`,sandbox);
