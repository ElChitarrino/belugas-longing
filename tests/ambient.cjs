'use strict';
// Sector life: every sector (except Lowmarket) is inhabited differently, placement is
// deterministic and stateless, the primitive budget holds, and the Performance profile,
// economy mode, the software renderer and the surface all draw nothing.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
const calls={sprat:0,sphere:0,tube:0,face:0};
const fake={sprat(){calls.sprat++},sphere(){calls.sphere++;return true},tube(){calls.tube++;return true},face(){calls.face++},actor(){}};
// Sector centres from the anchors the sector system itself uses.
const centres=[];for(let s=1;s<6;s++){const a=sectorAnchors[s-1],m=a[a.length>>1];centres.push([s,m.x,m.z])}
function stand(x,z,depth=14){renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=false;time=100;
 Object.assign(p,{x,z});p.y=bottomAt(x,z)+depth;Object.assign(cam,{x,y:p.y+2,z});
 for(const k in calls)calls[k]=0;lifeCells.clear()}
function life(){for(const k in calls)calls[k]=0;drawSectorLife();return {...calls,items:lifeStats.items,primitives:lifeStats.primitives,cells:lifeStats.cells}}
const seen=new Map();let worst=0;
for(let step=0;step<60;step++){
 for(const [s,cx,cz] of centres){
  const x=cx+((step*37)%90)-45,z=cz+((step*53)%90)-45;stand(x,z);
  const r=life();if(r.cells===0)continue;
  const here=sectorAt(x,z);if(here<1)continue;
  const e=seen.get(here)||{items:0,sprat:0,sphere:0,tube:0,face:0};
  for(const k in e)e[k]+=r[k]??0;seen.set(here,e);
  worst=Math.max(worst,r.primitives);
  assert(r.primitives<=150+60,'primitive budget, saw '+r.primitives);
 }
}
assert(seen.size>=4,'at least four sectors had life, saw '+[...seen.keys()]);
for(const [s,e] of seen)assert(e.items>0,'sector '+s+' is inhabited');
// Each signature behaviour is reachable: shoals use instanced sprats, eels/crabs/worms use solids and tubes, rays use faces.
const total=[...seen.values()].reduce((a,e)=>({sprat:a.sprat+e.sprat,sphere:a.sphere+e.sphere,tube:a.tube+e.tube,face:a.face+e.face}),{sprat:0,sphere:0,tube:0,face:0});
assert(total.sprat>0&&total.sphere>0&&total.tube>0&&total.face>0,'all primitive kinds used '+JSON.stringify(total));
// Deterministic: the same place and time draw the same thing.
const [s0,x0,z0]=centres[1];stand(x0+3,z0+4);const a=life();stand(x0+3,z0+4);const b=life();assert.deepEqual(a,b,'stable placement');
// Lowmarket and the open city spine have no sector life.
stand(0,20);assert.equal(life().items,0,'Lowmarket is left to its own fauna');
// Disabled paths.
for(const [s,x,z] of centres){
 stand(x,z);preferences.quality='fast';assert.equal(life().primitives,0,'Performance profile');
 stand(x,z);economy=true;assert.equal(life().primitives,0,'economy mode');
 stand(x,z);renderer=null;assert.equal(life().primitives,0,'software renderer');
 stand(x,z);cam.y=seaLevel-2;assert.equal(life().primitives,0,'near the surface');
}
// Reduced motion keeps placement but freezes it.
stand(x0,z0);preferences.motion=true;const m1=life();time=140;const m2=life();assert.deepEqual(m1,m2,'reduced motion is static');
console.log('Passed ambient: '+[...seen.keys()].map(s=>sectorKits[s].name+' '+seen.get(s).items).join(', ')+'; worst frame '+worst+' primitives');
`,sandbox);
