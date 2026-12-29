// Organic seabed and rock look (visual only): smooth normals, continuous
// borders, deterministic tones, rock mesh budget and unchanged heights.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
generateDistrict();reset();
const hex=/^#[0-9a-f]{6}$/;
const unit=n=>Math.abs(Math.hypot(n[0],n[1],n[2])-1)<1e-6;
const heights=[];for(let i=0;i<200;i++){const x=-400+i*4.3,z=-300+i*5.1;heights.push(bottomAt(x,z),seabed(x,z));}
// WebGL path: a truthy renderer stand-in selects the smooth branch.
const real=renderer;renderer={island(){},stats:{}};
{
 coarseCells.clear();bedSamples.clear();
 const a=coarseCell(9,3,4),b=coarseCell(9,4,4);
 assert.equal(a.faces.length,256,'16x16 coarse grid');
 for(const f of a.faces){
  assert(f.normals&&f.normals.length===4);
  for(const n of f.normals){assert(unit(n)&&n[1]>0,'upward unit normal')}
  assert(hex.test(f.color),'tone '+f.color);
  for(const v of f.vertices)assert.equal(v[1],seabed(v[0],v[2])-.22,'coarse heights unchanged');
 }
 // Shared border: same vertex positions and identical normals on both sides.
 const edge=c=>{const m=new Map();for(const f of c.faces)f.vertices.forEach((v,i)=>{if(v[0]===4*108)m.set(v.join(','),f.normals[i].slice(0,3).join(','))});return m};
 const ea=edge(a),eb=edge(b);
 assert.equal(ea.size,17);
 for(const [k,n] of ea)assert.equal(eb.get(k),n,'seamless normals at '+k);
 // Deterministic regardless of cache state.
 const colors=a.faces.map(f=>f.color).join();
 coarseCells.clear();bedSamples.clear();
 assert.equal(coarseCell(9,3,4).faces.map(f=>f.color).join(),colors);
 const tones=new Set(a.faces.map(f=>f.color));
 assert(tones.size>40,'tones blend per face, not per block: '+tones.size);
}
{
 // Fine tiles: sloped tops carry seabed normals; flat channel tiles stay flat.
 let sloped=0,flat=0;
 for(let z=-40;z<40;z+=2)for(let x=60;x<120;x+=2){
  const t=buildFloorTile({x,z,height:seabed(x+1,z+1)}),top=t.faces[0];
  if(t.sloped){sloped++;assert(top[3]&&top[3].every(unit));top[0].forEach(v=>assert.equal(v[1],seabed(v[0],v[2])))}
  else{flat++;assert.equal(top[3],null)}
  assert(hex.test(top[1])||top[1].startsWith('rgb'));
 }
 assert(sloped>100,'offshore tiles shade smoothly');
 // Steep tiles get a subdivided smooth top whose border stays on the straight
 // tile edges (crack-free against any neighbour) and within the face budget.
 let split=0,tiles=0,faces=0;
 for(let z=-100;z<-40;z+=2)for(let x=-20;x<40;x+=2){
  const t=buildFloorTile({x,z,height:seabed(x+1,z+1)});tiles++;faces+=t.smooth?t.smooth.length+t.faces.length-1:t.faces.length;
  if(!t.smooth)continue;split++;
  const c=t.faces[0][0];
  assert(t.smooth.length===4||t.smooth.length===9);
  for(const f of t.smooth){
   assert(f.normals.every(unit)&&hex.test(f.color));
   for(const v of f.vertices){
    const u=(v[0]-x)/2,w=(v[2]-z)/2;
    if(u===0||u===1||w===0||w===1){
     const lin=(c[0][1]*(1-u)+c[1][1]*u)*(1-w)+(c[3][1]*(1-u)+c[2][1]*u)*w;
     assert(Math.abs(v[1]-lin)<1e-9,'patch border on the shared edge');
    }
   }
  }
 }
 assert(split>20,'cliff tiles split: '+split);
 assert(faces<tiles*2.6,'fine face budget '+faces+'/'+tiles);
}
{
 // Escarpments: rounded, budgeted, outward normals, valid tones, deterministic.
 const big=rocks.filter(r=>!r.small).slice(0,12);
 assert(big.length>=6);
 for(const rock of big){
  const colors=['#5a5146','#504b42','#3b3e39','#313637'].map(c=>sectorTint(c,rock.x,rock.z));
  const faces=escarpmentFaces(rock,colors,26,14);
  assert(faces.length>150&&faces.length<=26*14,'rock face budget '+faces.length);
  for(const f of faces){
   assert(hex.test(f.color));
   f.vertices.forEach((v,i)=>{
    assert(v.every(Number.isFinite));
    const n=f.normals[i];assert(unit(n));
    const d=[v[0]-rock.x,v[1]-rock.y,v[2]-rock.z];
    if(Math.hypot(d[0],d[2])>.3)assert(n[0]*d[0]+n[1]*d[1]+n[2]*d[2]>0,'outward normal');
    assert(Math.abs(v[0]-rock.x)<rock.rx*1.45&&Math.abs(v[2]-rock.z)<rock.rz*1.45&&v[1]<rock.y+rock.ry*1.1,'stays near its collider');
   });
  }
  assert.deepEqual(escarpmentFaces(rock,colors,26,14).map(f=>f.color),faces.map(f=>f.color));
 }
}
{
 // Per-vertex tones: one colour per vertex, valid strings, and every shared
 // vertex has the same colour in all faces, tiles and cells that use it.
 const seen=new Map();let shared=0;
 const visit=f=>{
  assert(f.colors&&f.colors.length===f.vertices.length,'colors match vertices');
  f.vertices.forEach((v,i)=>{
   assert(hex.test(f.colors[i]),'vertex tone '+f.colors[i]);
   const k=v.join(',');
   if(seen.has(k)){shared++;assert.equal(seen.get(k),f.colors[i],'shared vertex tone at '+k)}else seen.set(k,f.colors[i]);
  });
 };
 coarseCells.clear();
 for(const f of [...coarseCell(9,3,4).faces,...coarseCell(9,4,4).faces])visit(f);
 assert(shared>500,'coarse shared vertices '+shared);
 seen.clear();shared=0;let patched=0;
 for(let z=-100;z<-40;z+=2)for(let x=-20;x<40;x+=2){
  const t=buildFloorTile({x,z,height:seabed(x+1,z+1)});
  if(!t.sloped)continue;
  if(t.smooth){patched++;t.smooth.forEach(visit)}
  else visit({vertices:t.faces[0][0],colors:t.topColors});
 }
 assert(patched>20&&shared>1000,'fine shared vertices '+shared);
}
renderer=real;
const after=[];for(let i=0;i<200;i++){const x=-400+i*4.3,z=-300+i*5.1;after.push(bottomAt(x,z),seabed(x,z));}
assert.deepEqual(after,heights,'gameplay heights unchanged by visual caches');
// Canvas fallback keeps the cheap 12x12 grid without normals.
coarseCells.clear();
const cheap=coarseCell(9,3,4);
assert.equal(cheap.faces.length,144);assert(cheap.faces.every(f=>!f.normals));
console.log('Passed seabed normals, seamless coarse borders, tones, escarpment rock budget and unchanged heights');
`,sandbox);
