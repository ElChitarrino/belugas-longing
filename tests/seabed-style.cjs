'use strict';
// Seabed styles (dist/src/biomes.js seabedStyleMix, world.js palettes, scenery.js seabedKind, renderer.js unpack):
// one watery, volcanic or sandy look per region, tied to the underwater biomes, wide noise-bent borders, one calm look
// around the start, deterministic, and no effect on the seeded open-sea generator. Notes: docs/tools/seabed-styles.md.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g)){
 if(!fs.existsSync(path.join(__dirname,'../dist',file)))continue;
 vm.runInContext(read(file),sandbox,{filename:file});
}

// ---------- source rules ----------
{
 const biomes=read('src/biomes.js'),i=biomes.indexOf('// ---------- seabed styles'),code=biomes.slice(i).replace(/^\s*\/\/.*$/gm,'');
 assert(i>0,'seabed style section exists');
 assert(!/\broll\(/.test(code)&&!/oceanChunk\(/.test(code),'the style layer never touches the chunk generator stream');
 const renderer=read('src/renderer.js');
 assert(/vec4 unpackStyle\(float rest\)/.test(renderer)&&/flat in vec4 seaStyle/.test(renderer),'shader unpacks the style code into flat weights');
}

vm.runInContext(`(function(){
const hexRgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const lum=h=>{const c=hexRgb(h);return .3*c[0]+.59*c[1]+.11*c[2]};
const fresh=seed=>{worldSeed=seed;biomeSeed=null;seabedCells.clear()};
const dom=w=>w[0]>=w[1]&&w[0]>=w[2]?0:w[1]>=w[2]?1:2;
const seeds=[1,42,7241,675];

// ---------- 1. determinism and coverage ----------
for(const seed of seeds){
 fresh(seed);
 const pts=[];for(let i=0;i<300;i++)pts.push([i*53-3900+(i%7)*11,i*71-2600+(i%5)*13]);
 const first=pts.map(([x,z])=>seabedStyleMix(x,z).map(v=>v.toFixed(5)).join());
 biomeCache=new Map();biomeCells=new Map();
 const again=pts.map(([x,z])=>seabedStyleMix(x,z).map(v=>v.toFixed(5)).join());
 assert.deepEqual(again,first,'seed '+seed+': caches never change an answer');
 for(const [x,z] of pts){const w=seabedStyleMix(x,z);assert(Math.abs(w[0]+w[1]+w[2]-1)<1e-9&&w.every(v=>v>=0),'weights sum to 1');}
 const counts=[0,0,0];
 for(let x=-3000;x<=3000;x+=64)for(let z=-1500;z<=4500;z+=64)counts[seabedStyle(x,z)]++;
 const n=counts[0]+counts[1]+counts[2];
 for(let s=0;s<3;s++)assert(counts[s]/n>.08,'seed '+seed+': style '+seabedStyleNames[s]+' appears, share '+(counts[s]/n).toFixed(3));
}
fresh(7241);const a=[],b=[];for(let i=0;i<120;i++){a.push(seabedStyle(i*97-2000,i*61+400))}
fresh(42);for(let i=0;i<120;i++){b.push(seabedStyle(i*97-2000,i*61+400))}
assert.notDeepEqual(a,b,'different seeds lay the styles out differently');

// ---------- 2. regions, not patches ----------
for(const seed of seeds){
 fresh(seed);
 let changes=0,short=0,lines=0;
 for(const [x0,z0,dx,dz] of [[300,900,1,0],[-2300,400,1,0],[900,-300,0,1],[-1200,-900,.7,.7],[100,1500,1,.2],[1500,-1500,-.3,1]]){
  let prev=null,runStart=0,runs=[];
  for(let d=0;d<2000;d+=4){
   const s=seabedStyle(x0+dx*d,z0+dz*d);
   if(prev!==null&&s!==prev){changes++;runs.push(d-runStart);runStart=d}
   prev=s;
  }
  short+=runs.filter(r=>r<40).length;lines++;
 }
 assert(changes/lines<=14,'seed '+seed+': style changes per 2000 units '+(changes/lines).toFixed(1));
 assert(short<=lines,'seed '+seed+': no speckle, runs under 40 units '+short);
}

// ---------- 3. borders are wide and noise-bent ----------
{
 fresh(7241);
 let measured=0,widths=[];
 // Border width: distance over which the weight of the leading style falls from .9 to .1, along z = 900..1500.
 for(let z=900;z<=1500&&measured<14;z+=50){
  let prev=null;
  const ws=[];for(let x=-3000;x<3000;x+=2)ws.push(seabedStyleMix(x,z).slice());
  for(let i=1;i<ws.length-1;i++){
   const s0=dom(ws[i-1]),s1=dom(ws[i]);
   if(s0===s1)continue;
   let lo=i,hi=i;
   while(lo>0&&ws[lo][s0]<.9)lo--;
   while(hi<ws.length-1&&ws[hi][s1]<.9)hi++;
   widths.push((hi-lo)*2);measured++;
  }
 }
 assert(widths.length>=6,'enough borders measured: '+widths.length);
 widths.sort((p,q)=>p-q);
 const med=widths[widths.length>>1];
 assert(med>=24&&med<=160,'median border width '+med+' units (wide and gradual)');
 // Not straight: the same border at two z values is not at the same x.
 fresh(42);
 const edge=z=>{for(let x=-1500;x<1500;x+=2){if(seabedStyle(x,z)!==seabedStyle(x+2,z))return x}return null};
 const e=[1000,1040,1080,1120,1160,1200].map(edge).filter(v=>v!==null);
 assert(new Set(e).size>=2,'borders are not straight vertical lines');
}

// ---------- 4. biome and habitat mapping ----------
for(const seed of seeds){
 fresh(seed);
 const hit={turtle:[0,0],kelp:[0,0],shark:[0,0],trench:[0,0],mixed:[0,0]},want={turtle:0,kelp:0,shark:2,trench:1};
 for(let x=-3000;x<=3000;x+=48)for(let z=-1200;z<=4200;z+=48){
  if(seabedHome(x,z)>0)continue;
  const w=seabedStyleMix(x,z);if(Math.max(...w)<.999)continue;
  const id=biomeAt(x,z);hit[id][1]++;
  if(id==='mixed'){const c=biomeVoronoi(x,z);if(dom(w)===seabedHeartStyle[habitatAt(c.fx,c.fz)])hit[id][0]++}
  else if(dom(w)===want[id])hit[id][0]++;
 }
 for(const id of Object.keys(hit))if(hit[id][1]>30)assert(hit[id][0]/hit[id][1]>.85,'seed '+seed+': '+id+' follows its style '+(hit[id][0]/hit[id][1]).toFixed(2)+' of '+hit[id][1]);
}

// ---------- 5. palettes ----------
{
 for(const c of seabedFloors[2]){const [r,g,bl]=hexRgb(c);assert(r>g&&g>bl&&r-bl>60,'sandy floor is yellow '+c)}
 for(const c of seabedRocks[2]){const [r,g,bl]=hexRgb(c);assert(r>g&&g>bl,'sandy rock is warm '+c)}
 for(const c of [...seabedFloors[1],...seabedRocks[1]])assert(lum(c)<70,'volcanic is dark '+c);
 assert.deepEqual(seabedFloors[0],habitats[0].floor,'watery floor is the old Ribbon gardens floor');
 assert.deepEqual(seabedRocks[0],habitats[0].rock,'watery rock is the old Ribbon gardens rock');
 // Painted colour at a pure point of each style.
 fresh(7241);
 const found=[null,null,null];
 for(let x=-3000;x<=3000&&found.some(f=>!f);x+=40)for(let z=800;z<=3200&&found.some(f=>!f);z+=40){const w=seabedStyleMix(x,z);if(Math.max(...w)>.999&&seabedHome(x,z)===0){const s=dom(w);if(!found[s])found[s]=[x,z]}}
 assert(found.every(Boolean),'a pure point exists for every style');
 const sand=oceanSand(...found[2],1),lava=oceanSand(...found[1],1),wet=oceanSand(...found[0],1);
 const [sr,sg,sb]=hexRgb(sand);assert(sr>sg&&sg>sb&&sr>110,'painted sandy seabed is yellow '+sand);
 assert(lum(lava)<75,'painted volcanic seabed is dark '+lava);
 const [wr,wg,wb]=hexRgb(wet);assert(wg>=wr&&wg>=wb-12,'painted watery seabed is green-teal '+wet);
 // Sector tints cannot turn sand blue or lava grey: the hue order survives every sector.
 for(const ch of chapters)for(const t of [ch.briefing,ch.rescue,ch.seal]){
  // evaluate the damped tint directly at a pure sandy point shifted into each sector's multiplier
  const m=seabedMix(t.x,t.z),keep=seabedKeep[2];
  const c=hexRgb(seabedFloors[2][1]).map((v,i)=>v*(1+(m[i]-1)*keep));
  assert(c[0]>c[1]&&c[1]>c[2],'sandy hue order holds at sector anchor '+t.x+','+t.z);
 }
}

// ---------- 6. kind code round trip (same arithmetic as the vertex shader) ----------
{
 fresh(7241);
 const real=renderer;renderer={};
 const unpack=rest=>{if(rest<.5)return [0,0,0,0];const u=rest-1,terr=u%2,r=Math.floor(u*.5+.001),qa=r%17,qb=Math.floor(r/17+.001);return [qa*.0625,qb*.0625,Math.max(0,1-(qa+qb)*.0625),terr]};
 const decode=k=>{const code=Math.floor(k*.01+.001),base=k-code*100;return {base,w:unpack(code)}};
 for(let i=0;i<400;i++){
  const x=i*37-3000,z=i*29-900,kind=i%2?surface.stone:surface.sand,k=seabedKind(kind,x,z,i%3?1:0),d=decode(k),w=seabedStyleMix(x,z);
  assert.equal(d.base,kind,'material code survives');
  assert.equal(d.w[3],i%3?1:0,'terrain flag survives');
  const sum=d.w[0]+d.w[1]+d.w[2];assert(Math.abs(sum-1)<1e-9,'decoded weights sum to 1 '+sum);
  const ok=[0,1,2].every(s=>Math.abs(d.w[s]-w[s])<=.07);
  assert(ok,'decoded weights follow the mix at '+x+','+z+': '+d.w.slice(0,3)+' vs '+w);
 }
 renderer=real;
}

// ---------- 7. the start is one calm look ----------
{
 for(const seed of seeds){
  fresh(seed);
  // Watery all around the story district.
  for(const [x,z] of [[0,0],[0,100],[40,300],[-50,500],[0,700],[200,60],[-200,200],[120,-100]])assert.equal(seabedStyleMix(x,z)[0],1,'seed '+seed+': start is watery at '+x+','+z);
  // Walk lines through the start and across the first 800 units; neighbouring samples every 2 units may not jump.
  const real=renderer;renderer={};
  const unpack=rest=>{if(rest<.5)return [0,0,0];const u=rest-1,r=Math.floor(u*.5+.001),qa=r%17,qb=Math.floor(r/17+.001);return [qa*.0625,qb*.0625,Math.max(0,1-(qa+qb)*.0625)]};
  let worstColour=0,worstWeight=0,worstRock=0;
  const lines=[[-800,60,1,0],[-800,300,1,0],[-800,-100,1,0],[0,-300,0,1],[-200,-300,0,1],[300,-300,0,1],[-700,-300,.8,.6],[700,-300,-.8,.6]];
  for(const [x0,z0,dx,dz] of lines){
   let prev=null;
   for(let d=0;d<1600;d+=2){
    const x=x0+dx*d,z=z0+dz*d;
    const c=hexRgb(oceanSand(x,z,1)),r=hexRgb(seabedRock(x,z,1)),k=seabedKind(surface.sand,x,z,1),w=unpack(Math.floor(k*.01+.001));
    if(prev){
     worstColour=Math.max(worstColour,...c.map((v,i)=>Math.abs(v-prev.c[i])));
     worstRock=Math.max(worstRock,...r.map((v,i)=>Math.abs(v-prev.r[i])));
     worstWeight=Math.max(worstWeight,...w.map((v,i)=>Math.abs(v-prev.w[i])));
    }
    prev={c,r,w};
   }
  }
  renderer=real;
  assert(worstColour<=14,'seed '+seed+': seabed colour step per 2 units '+worstColour+' of 255');
  assert(worstRock<=14,'seed '+seed+': rock colour step per 2 units '+worstRock+' of 255');
  assert(worstWeight<=.16,'seed '+seed+': style weight step per 2 units '+worstWeight.toFixed(2));
 }
}

// ---------- 8. the sector multiplier is continuous ----------
{
 let worst=0,prev=null;
 for(let d=-200;d<2400;d+=1){const m=seabedMix(0,d).slice();if(prev)worst=Math.max(worst,...m.map((v,i)=>Math.abs(v-prev[i])));prev=m}
 assert(worst<.02,'sector multiplier step per unit '+worst.toFixed(4));
}

// ---------- 9. drawing smoke test: a styled seabed builds and draws with a WebGL stand-in ----------
{
 fresh(7241);
 const real=renderer;renderer={island(){},stats:{}};
 coarseCells.clear();bedSamples.clear();
 const cell=coarseCell(9,3,4),kinds=new Set(cell.faces.map(f=>f.kind));
 assert(cell.faces.every(f=>f.colors&&f.colors.length===4&&f.kind>=100),'coarse faces carry vertex colours and a style code');
 const t=buildFloorTile({x:200,z:300,height:seabed(201,301)});
 assert(t.faces[0][4]>=100,'fine tops carry the style code');
 const road=buildFloorTile({x:0,z:100,height:0});
 assert(road.faces[0][4]<100,'the Lowmarket road keeps its plain material code');
 renderer=real;
}
console.log('seabed styles ok');
})()`,sandbox);
console.log('Passed seabed styles: determinism, coverage, regions not patches, wide noise-bent borders, biome mapping, palettes, kind code, calm start, continuous sector tint');
