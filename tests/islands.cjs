const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
const plansFor=seed=>{worldSeed=seed;islandCells.clear();bigIslePlans.clear();const out=[];for(let gx=-3;gx<=3;gx++)for(let gz=-3;gz<=4;gz++){const b=bigIslePlan(gx,gz);if(b)out.push(b)}return out;};
// Median radius of the small islands for scale.
const smallMedian=(()=>{const r=[];for(let ix=-8;ix<=8;ix++)for(let iz=-4;iz<=10;iz++){const s=islandCell(ix,iz);if(s&&!s.big)r.push(Math.max(s.rx,s.rz))}r.sort((a,b)=>a-b);return r[r.length>>1];})();
assert(smallMedian>15&&smallMedian<30,'small island median radius '+smallMedian);
for(const seed of [1,42,7241,9001]){
 const plans=plansFor(seed);
 // Several large islands per seed, three to five times the small radius.
 assert(plans.length>=12,'seed '+seed+' has large islands: '+plans.length);
 const again=JSON.stringify(plansFor(seed));
 assert.equal(JSON.stringify(plans),again,'large island plans are deterministic for seed '+seed);
 for(const b of plans){
  const ratio=b.rmax/smallMedian;
  assert(ratio>=2.8&&ratio<=5.5,b.id+' is 3-5x a small island: '+ratio.toFixed(2));
  // Exclusions: story corridor, spawn and tutorial waters, chapter arenas and set-piece sites, missions, cities.
  assert(bigIsleStoryClear(b.x,b.z,b.reach),b.id+' stays out of the story box');
  assert(Math.hypot(b.x-spawn.x,b.z-spawn.z)>600,b.id+' is far from the spawn');
  assert(offshore(b.x,b.z)>=b.reach+24,b.id+' is offshore');
  for(const s of missionSites)if(Number.isFinite(s.x))assert(Math.hypot(s.x-b.x,s.z-b.z)>b.reach+40,b.id+' clear of mission site');
  for(let gx=Math.floor((b.x-b.reach-60)/citySpan);gx<=Math.floor((b.x+b.reach+60)/citySpan);gx++)
   for(let gz=Math.floor((b.z-b.reach-60)/citySpan);gz<=Math.floor((b.z+b.reach+60)/citySpan);gz++){
    const c=generateCity(gx,gz);if(!c)continue;
    for(const l of c.lots)assert(Math.hypot(l.x-b.x,l.z-b.z)>b.reach-2,b.id+' does not cover city lot of '+c.name);
   }
  for(const o of plans)if(o!==b)assert(Math.hypot(o.x-b.x,o.z-b.z)>o.reach+b.reach,'large islands do not overlap');
 }
 // Small islands never sit on a large island's flank; covered cells carry no island of their own.
 for(const b of plans.slice(0,3))for(let ix=b.ix-3;ix<=b.ix+3;ix++)for(let iz=b.iz-3;iz<=b.iz+3;iz++){
  const s=islandCell(ix,iz);if(!s||s.big)continue;
  assert(Math.hypot(s.x-b.x,s.z-b.z)>b.reach+20,'small island clear of '+b.id);
 }
}
// Every tunnel of the nearer large islands opens into water at both ends and lets Sola through.
for(const seed of [1,42,9001]){worldSeed=seed;islandCells.clear();
 for(const b of bigIslesNear(0,0,1100))for(const T of islandCell(b.ix,b.iz).tunnels){
  const s=isleTunPoint(T,T.a0-4),tOf=()=>(p.x-T.ox)*T.dx+(p.z-T.oz)*T.dz;
  Object.assign(p,{x:s[0],y:s[1],z:s[2]});
  assert(!blocked(p.x,p.z,.52,p.y),T.id+' starts in open water');
  for(let i=0;i<1200&&tOf()<T.a1+3;i++)move(p,T.dx*.6,T.dz*.6,.52,(isleTunY(T,Math.min(T.a1,Math.max(T.a0,tOf()+.6)))-p.y)*.5);
  assert(tOf()>=T.a1+3,T.id+' is traversable');
 }
}
// Story waters keep their small seeded islands (flora.cjs pins their exact layout).
worldSeed=7241;islandCells.clear();
for(let ix=-3;ix<=3;ix++)for(let iz=-2;iz<=6;iz++)assert(!islandCell(ix,iz)?.big,'no large island near the story corridor');
// Geometry, tunnel traversal and solid rock.
const b=bigIslesNear(0,0,1400)[0],isle=islandCell(b.ix,b.iz);
assert(isle&&isle.big&&isle.coast.length===72,'large island has a detailed coast');
const radii=isle.coast.map(v=>Math.hypot(v[0]-isle.x,v[2]-isle.z));
assert(Math.max(...radii)/Math.min(...radii)>1.25,'coast is lobed, not an ellipse');
assert(isle.highest-6>seaLevel+15,'interior rises well above the small islands');
const lod=[0,1,2].map(l=>isle.meshFor(l).length);
assert(lod[0]>lod[1]&&lod[1]>lod[2]&&lod[0]<12000,'large island LODs get cheaper: '+lod);
assert(islandFloor(isle.x,isle.z)>seaLevel+10,'island centre is high ground');
assert(isle.tunnels.length>=1,'large island has a sea tunnel');
for(const T of isle.tunnels){
 const m0=isleTunPoint(T,T.m0),m1=isleTunPoint(T,T.m1);
 assert(T.m0<-.5*isle.shoreR&&T.m1>.5*isle.shoreR,'mouths on opposite coasts');
 assert(islandFloor(m0[0],m0[2])<seaLevel-5&&islandFloor(m1[0],m1[2])<seaLevel-5,'mouths open below the shelf');
 assert(T.m1-T.m0<Math.PI*isle.shoreR,'the tunnel is a shortcut');
 // The island is solid above and beside the bore.
 const mid=isleTunPoint(T,0);
 assert(blocked(mid[0],mid[2],.52,mid[1]+isleTunR(T,0)+2),'rock above the grotto');
 let solid=0,n=0;
 for(let t=T.m0+14;t<T.m1-14;t+=2){const q=isleTunPoint(T,t),off=isleTunR(T,t)+5;n++;
  if(blocked(q[0]-T.dz*off,q[2]+T.dx*off,.52,q[1])&&blocked(q[0]+T.dz*off,q[2]-T.dx*off,.52,q[1]))solid++;}
 assert.equal(solid,n,"rock on both sides of the bore away from the oblique mouths");
 // Swim straight through with the game's own collision.
 const s=isleTunPoint(T,T.a0-4);
 Object.assign(p,{x:s[0],y:s[1],z:s[2],vx:0,vy:0,vz:0});
 assert(!blocked(p.x,p.z,.52,p.y),'start in open water before the mouth');
 const tOf=()=>(p.x-T.ox)*T.dx+(p.z-T.oz)*T.dz;
 let last=tOf(),stuck=0;
 for(let i=0;i<3000&&tOf()<T.a1+3;i++){
  const ty=isleTunY(T,Math.min(T.a1,Math.max(T.a0,tOf()+.5)));
  move(p,T.dx*.5,T.dz*.5,.52,(ty-p.y)*.5);
  const now=tOf();if(now-last<.01)stuck++;last=now;
 }
 assert(tOf()>=T.a1+3,'Sola swims through tunnel '+T.id+' (reached '+tOf().toFixed(1)+' of '+T.a1.toFixed(1)+')');
 assert(stuck<5,'no snags in the bore');
 // Straight above the bore the rock is solid: the only way through at depth is the tunnel.
 for(let t=T.m0+14;t<T.m1-14;t+=2){const q=isleTunPoint(T,t);
  assert(blocked(q[0],q[2],.52,Math.min(seaLevel-2,q[1]+isleTunR(T,t)+3)),'rock over the bore at '+t.toFixed(0));}
 // Darkness inside, light again outside.
 const c=isleTunPoint(T,(T.m0+T.m1)/2+3);
 Object.assign(p,{x:c[0],y:c[1],z:c[2]});
 for(let i=0;i<40;i++)tickTunnels(.05);
 assert(tnState.isle&&tunnelShade().amount>.3,'the tunnel is dark inside');
 let arm=14;for(let i=0;i<20;i++)arm=tnArm(14,Math.atan2(T.dz,-T.dx),0,.1);
 assert(arm<14,'camera arm stays inside the bore');
 Object.assign(p,{x:s[0],y:s[1],z:s[2]});
 for(let i=0;i<80;i++)tickTunnels(.05);
 assert(!tnState.isle&&tunnelShade().amount<.05,'daylight returns outside');
}
// Survey dots mark the mouths.
{const q=isleTunPoint(isle.tunnels[0],isle.tunnels[0].m0);Object.assign(p,{x:q[0]-20,y:80,z:q[2]});const dots=[];tnSurveyDots((x,z,c)=>dots.push(c));assert(dots.includes('#7fe8d8'),'chart shows the tunnel mouths');}
// Drawing: the bore walls render from inside, faces over the bore are cut from the drawn mesh.
{
 const T=isle.tunnels[0],c=isleTunPoint(T,T.m0+12);
 Object.assign(p,{x:c[0],y:c[1],z:c[2]});Object.assign(cam,{x:c[0]-T.dx*3,y:c[1],z:c[2]-T.dz*3});
 refreshIslands();assert(visibleIslands.includes(isle),'large island is listed when Sola is inside it');
 const saved={polygon,attends};let stone=0;
 polygon=(vs,col,cap,ns,mat)=>{if(mat===surface.stone)stone++;};attends=()=>true;
 drawIslands();
 polygon=saved.polygon;attends=saved.attends;
 assert(stone>100,'tunnel walls drawn: '+stone);
 assert(bigIsleDrawMesh(isle,0).length<isle.meshFor(0).length,'mouth faces cut for drawing');
}
// Flora and fauna: more of everything on large islands, new fauna kinds, HD detail by quality.
{
 const flora=islandFlora(isle),kinds={};for(const f of flora)kinds[f.k]=(kinds[f.k]||0)+1;
 for(const k of ['palm','oak','pine','bush','grass','crab','gull','seal'])assert(kinds[k]>0,'large island has '+k);
 assert(flora.some(f=>f.k==='gull'&&f.fly),'gulls circle over the island');
 assert(flora.length>=200&&flora.length<=520,'large island flora budget '+flora.length);
 assert.equal(JSON.stringify(flora),JSON.stringify((isle.flora=null,islandFlora(isle))),'large island flora is deterministic');
 for(const f of flora)if(!f.fly)assert(f.y>seaLevel-.2&&[f.x,f.y,f.z,f.h].every(Number.isFinite),f.k+' on dry land');
 const smallKinds=new Set();for(let ix=-3;ix<=4;ix++)for(let iz=-3;iz<=4;iz++){const s=islandCell(ix,iz);if(s)for(const f of islandFlora(s))smallKinds.add(f.k);}
 for(const k of ['grass','crab'])assert(smallKinds.has(k),'small islands get '+k);
 const saved={mesh,branch,polygon,attends};let verts=0,calls=0;
 mesh=(...a)=>{calls++;assert(a[6].every(c=>/^#[0-9a-f]{6}$/.test(c)),'colour')};branch=()=>calls++;attends=()=>true;
 polygon=(vs,col,cap,ns)=>{calls++;verts+=vs.length;assert(/^#[0-9a-f]{6}$/.test(col),'colour '+col);assert(!ns||ns.length===vs.length,'normals')};
 const palm=flora.find(f=>f.k==='palm'),count=(q,f,kinds)=>{preferences.quality=q;verts=0;calls=0;Object.assign(cam,{x:f.x,y:seaLevel+1,z:f.z-15});drawIslandFlora({flora:[f]},0,15);return [verts,calls];};
 const [hdVerts,hdCalls]=count('balanced',palm),[fastVerts,fastCalls]=count('fast',palm);
 assert(hdVerts>fastVerts*1.6,'HD palm fronds are serrated: '+hdVerts+' vs '+fastVerts);
 assert.equal(hdCalls,fastCalls,'HD detail costs no extra draw calls');
 for(const k of ['seal','gull','crab','grass']){const f=flora.find(q=>q.k===k&&!q.fly);const [v,c]=count('balanced',f);assert(c>0,k+' draws');const [fv,fc]=count('fast',f);assert(fc<=c,k+' is cheaper on fast');}
 preferences.quality='balanced';
 mesh=saved.mesh;branch=saved.branch;polygon=saved.polygon;attends=saved.attends;
}
// Footprint helpers used by other systems see the large island.
assert(!sfClear(isle.x,isle.z,2),'surface items avoid the large island');
assert(gnNearIsland(isle.x+isle.rx,isle.z,20),'giants keep away from the large island');
console.log('Passed islands: large islands per seed are deterministic, 3-5x the small radius, clear of story waters, missions and cities; sea tunnels are traversable, dark and charted; the rock is solid elsewhere; HD flora and island fauna follow the quality setting');
`,sandbox);
