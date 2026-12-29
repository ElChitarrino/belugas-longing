const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
const kinds=new Set();let islands=0,items=0,camps=0;
for(let ix=-3;ix<=4;ix++)for(let iz=-3;iz<=4;iz++){
 const isle=islandCell(ix,iz);if(!isle)continue;islands++;
 const flora=islandFlora(isle);items+=flora.length;
 assert(flora.length<=140,'flora budget per island: '+flora.length);
 for(const f of flora){
  kinds.add(f.k);
  assert([f.x,f.y,f.z,f.h].every(Number.isFinite),'finite '+f.k);
  assert(f.y>seaLevel-.2,f.k+' stands on dry land, y '+f.y);
  assert(Math.abs(f.x-isle.x)<=isle.rx*1.2&&Math.abs(f.z-isle.z)<=isle.rz*1.2,f.k+' is on its island');
 }
 if(flora.some(f=>f.k==='barrel'))camps++;
 // same island, same seed, same flora; repeated calls reuse the cache
 assert.equal(islandFlora(isle),flora);
}
assert(islands>=3,'islands exist near the origin');
for(const k of ['palm','oak','pine','bush','flower'])assert(kinds.has(k),'island flora includes '+k);
assert(camps>=1,'at least one island has an oil drum camp');
// the layout does not depend on how often it is asked for
const a=islandFlora(islandCell(1,1)).map(f=>f.k+f.x.toFixed(3)).join();
islandCells.clear();islandSeed=0;
const b=islandFlora(islandCell(1,1)).map(f=>f.k+f.x.toFixed(3)).join();
assert.equal(a,b,'flora is deterministic from the world seed');
// the landmark island keeps its recorder and summit
assert(islandCell(1,1).landmark&&islandCell(1,1).recorder);
// drawing near an island, both close and far, throws nothing
const isle=islandCell(1,1);
for(const d of [12,40,90,150]){Object.assign(p,{x:isle.x,y:seaLevel-.4,z:isle.z-isle.rz-d});refreshIslands();drawIslands();}
// every tree kind stays within a primitive budget near, mid and far, emits only
// finite geometry, and holds perfectly still under reduced motion
{
 const saved={mesh,branch,tower,polygon,attends,box,disk},log=[];let calls=0;
 const finite=v=>v.every(Number.isFinite);
 mesh=(x,y,z,rx,ry,rz,c)=>{calls++;assert(finite([x,y,z,rx,ry,rz])&&rx>0&&ry>0&&rz>0,'finite clump');assert(c.every(s=>/^#[0-9a-f]{6}$/.test(s)),'colour '+c);log.push(x,y,z);};
 branch=(a,b,r1,r2)=>{calls++;assert(finite([...a,...b,r1,r2])&&r1>0&&r2>0,'finite limb');log.push(...a,...b);};
 tower=(x,y,z,r,h,c,n=6)=>{calls+=n+1;log.push(x,y,z);};
 polygon=(vs,col,cap,ns)=>{calls++;assert(vs.length>=3&&vs.every(finite),'finite leaf');assert(!ns||ns.length===vs.length,'one normal per vertex');assert(/^#[0-9a-f]{6}$/.test(col),'colour '+col);for(const v of vs)log.push(...v);};
 attends=()=>true;box=()=>calls+=6;disk=()=>calls++;
 const budget={palm:[60,16,6],oak:[18,9,3],pine:[26,12,5],bush:[12,2,1]};
 const pool={};
 for(let ix=-3;ix<=4;ix++)for(let iz=-3;iz<=4;iz++){const c=islandCell(ix,iz);if(c)for(const f of islandFlora(c))(pool[f.k]??=[]).push(f);}
 const draw=(f,d)=>{calls=0;log.length=0;Object.assign(cam,{x:f.x,y:seaLevel+1,z:f.z-d});drawIslandFlora({flora:[f]},0,d);return calls;};
 for(const k in budget)for(const f of pool[k].slice(0,60))[20,70,130].forEach((d,i)=>{
  const n=draw(f,d);assert(n>=1&&n<=budget[k][i],k+' at '+d+' draws '+n+' primitives, budget '+budget[k][i]);
 });
 const motion=preferences.motion,clock=time;
 for(const k in budget){
  const f=pool[k][0];
  preferences.motion=true;time=10;draw(f,20);const still=log.join();time=37.3;draw(f,20);
  assert.equal(log.join(),still,k+' is frozen under reduced motion');
  preferences.motion=false;time=10;draw(f,20);const a=log.join();time=11.7;draw(f,20);
  if(k!=='bush')assert.notEqual(log.join(),a,k+' sways in the wind');
 }
 preferences.motion=motion;time=clock;
 mesh=saved.mesh;branch=saved.branch;tower=saved.tower;polygon=saved.polygon;attends=saved.attends;box=saved.box;disk=saved.disk;
}
`,sandbox);
// Island terrain: seeded fields never move, the underwater flank is a slope (no tall
// walls between rings), normals are unit length, LODs get cheaper, the floor query works.
vm.runInContext(`
worldSeed=7241;islandCells.clear();islandSeed=0;
// [ix,iz,x,z,rx,rz,summit x,y,z,recorder archive] recorded from the previous island code
const fixed=[[-3,-1,-288.96,-103.7825,16.9142,18.3086,-286.5921,108.8521,-103.7825,2],[-3,0,-282.6628,3.4004,21.1697,22.6716,-279.699,110.7422,3.4004,-1],[-3,1,-295.4982,93.7942,15.243,19.785,-293.3642,109.5763,93.7942,-1],[-3,2,-289.2104,197.5712,22.5191,18.9846,-286.0577,107.6724,197.5712,-1]];
for(const [ix,iz,...want] of fixed){
 const s=islandCell(ix,iz),got=[s.x,s.z,s.rx,s.rz,...s.summit].map(v=>+v.toFixed(4));
 assert.deepEqual(got,want.slice(0,7),'island '+ix+','+iz+' keeps its seeded position, size and summit');
 assert.equal(s.recorder?s.recorder.archive:-1,want[7],'island '+ix+','+iz+' keeps its recorder');
}
let checked=0;
for(let ix=-3;ix<=4;ix++)for(let iz=-3;iz<=4;iz++){
 const s=islandCell(ix,iz);if(!s)continue;checked++;
 const sizes=[0,1,2].map(l=>s.meshFor(l).length);
 assert(sizes[0]<=2500&&sizes[1]<sizes[0]/4&&sizes[2]<sizes[1]/2,'island LOD face counts '+sizes);
 assert.equal(s.coast.length,24,'coast ring keeps 24 points');
 for(const c of s.coast)assert(Math.abs(c[1]-seaLevel)<1.2,'coast sits at sea level');
 for(const t of s.trees)assert(t.at[1]>seaLevel+1,'tree anchor on the grass');
 for(const l of [0,1,2])for(const f of s.meshFor(l)){
  assert(/^#[0-9a-f]{6}$/.test(f.color)&&Number.isFinite(f.kind),'face colour and material');
  assert.equal(f.normals.length,3);
  for(const n of f.normals)assert(Math.abs(Math.hypot(...n)-1)<1e-6,'unit vertex normal');
  if(l===0){
   const ys=[f.a[1],f.b[1],f.c[1]];
   if(Math.max(...ys)<seaLevel)assert(Math.max(...ys)-Math.min(...ys)<=36,'underwater wall step '+(Math.max(...ys)-Math.min(...ys)).toFixed(1));
  }
 }
 // both triangles of a ring quad share one colour (no sawtooth); the land is a gentle
 // dome (a small rocky knoll is allowed right under the summit)
 const f0=s.meshFor(0),quads=f0.length-48;
 for(let q=0;q<quads;q+=2)assert.equal(f0[q].color,f0[q+1].color,'quad shares one colour');
 for(const f of f0){
  const v=[f.a,f.b,f.c];if(Math.min(...v.map(p=>p[1]))<=seaLevel+.5)continue;
  if(Math.min(...v.map(p=>Math.hypot((p[0]-s.summit[0])/s.rx,(p[2]-s.summit[2])/s.rz)))<=.3)continue;
  const ux=f.b[0]-f.a[0],uy=f.b[1]-f.a[1],uz=f.b[2]-f.a[2],vx=f.c[0]-f.a[0],vy=f.c[1]-f.a[1],vz=f.c[2]-f.a[2];
  const n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx],deg=Math.acos(Math.abs(n[1])/Math.hypot(...n))*180/Math.PI;
  assert(deg<=46,'land slope '+deg.toFixed(1)+' degrees');
 }
 // floor queries: on the beach, on the flank, and clear water beyond the footprint
 const c=s.coast[0];assert(Math.abs(islandFloor(c[0],c[2])-c[1])<.6,'floor at the coast');
 assert(islandFloor(s.x,s.z)>seaLevel+1,'floor at the centre is dry land');
 const [x0,x1]=s.bounds,flank=islandFloor(x1-1.5,s.z);
 assert(flank<seaLevel-20,'outer flank lies deep underwater: '+flank);
}
assert(checked>=3,'islands checked');
`,sandbox);
console.log('Passed flora: palms, broadleaf, pines, bushes, flowers and drum camps are deterministic, dry, budgeted and drawable; island terrain slopes, smooth normals and seeded fields hold');
