'use strict';
// Shark and orca models: smooth lofted bodies with valid unit normals, real
// fins (no cone), bounded polygon budgets and a cheaper distant version.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
const polys=[],solids=[];
const fake={face(vertices,color,normals,material,colors){polys.push({vertices,color,normals,material,colors})},
 sphere(x,y,z,rx,ry,rz,pal,angle,pixels,materialId){solids.push({x,y,z,rx,ry,rz,pal,materialId});return true},tube(){return true},actor(){},sprat(){}};
function draw(kind,distance,extra={}){
 renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=false;
 Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:100-distance});
 const e={kind,hp:5,maxHp:5,x:0,y:20,z:100,angle:Math.PI,swimHeading:Math.PI,wind:0,lunge:0,flash:0,stroke:1.1,cadence:2,role:null,...extra};
 polys.length=0;solids.length=0;drawEnemy(e);return {polys:polys.slice(),solids:solids.slice()};
}
for(const kind of ['shark','orca']){
 const near=draw(kind,6),far=draw(kind,35);
 // Budget raised from 900 to 1300 on 2026-12-28 (second roundness pass): per-vertex shaded bodies with 24 sides, lens-section fins,
 // soft gill grooves and a mouth strip cost about 1050 polygons close up. Far LODs stay at well under 60% of this (checked below).
 assert(near.polys.length>250&&near.polys.length<1300,kind+' near polygon budget '+near.polys.length);
 assert(far.polys.length<near.polys.length*.6,kind+' distant version is cheaper: '+far.polys.length+' vs '+near.polys.length);
 for(const poly of near.polys){
  assert(poly.vertices.every(v=>v.every(Number.isFinite)),kind+' finite vertices');
  if(poly.normals)for(const n of poly.normals){assert(Math.abs(Math.hypot(...n)-1)<1e-6,kind+' unit normals')}
 }
 // The dorsal fin is a flat blade: a vertical run of quads, thin across the body.
 const top=Math.max(...near.polys.flatMap(q=>q.vertices.map(v=>v[1])));
 const fin=near.polys.filter(q=>q.vertices.some(v=>v[1]>top-.25));
 assert(fin.length>=2,kind+' dorsal fin is built from blade quads');
 const widths=fin.flatMap(q=>q.vertices.map(v=>v[0]));assert(Math.max(...widths)-Math.min(...widths)<.2,kind+' fin is thin across the body');
 // Overall proportions: long, low and a sensible size.
 const xs=near.polys.flatMap(q=>q.vertices.map(v=>v[0])),zs=near.polys.flatMap(q=>q.vertices.map(v=>v[2]));
 const length=Math.max(...zs)-Math.min(...zs),width=Math.max(...xs)-Math.min(...xs);
 assert(length>2.2&&length<5.5,kind+' length '+length.toFixed(2));assert(top-20>.9,kind+' stands tall enough for its fin');
 for(const [name,extra] of [['wind',{wind:.4}],['lunge',{lunge:.2}],['flash',{flash:.2}],['dead',{hp:0,death:{age:1,roll:1}}]]){
  const r=draw(kind,6,extra);assert(r.polys.length>250,kind+' '+name+' draws');
  assert(r.polys.every(q=>q.vertices.every(v=>v.every(Number.isFinite))),kind+' '+name+' finite');
 }
}
// Second roundness pass: everything smooth-shaded and softly coloured, eyes with a highlight, a rounded hammerhead wing.
for(const kind of ['shark','orca']){
 const m=draw(kind,6);
 assert(m.polys.filter(q=>q.color!=='#17212b52').every(q=>q.normals&&q.normals.length===q.vertices.length),kind+': every polygon (body, fins, mouth, gills) carries smooth normals');
 assert(m.polys.filter(q=>q.colors&&q.colors.length===4).length>350,kind+': body is shaded per vertex (soft countershading)');
 assert(m.solids.filter(s=>s.pal[0]==='#ffffff'&&s.rx<.02).length===2,kind+': each eye has a small highlight');
 assert(m.solids.filter(s=>s.rx===s.ry&&s.ry===s.rz&&s.rx>.04&&s.rx<.05&&s.pal.length===2&&s.pal[1]==='#05080a').length===2,kind+': two round dark eyes');
 const top=Math.max(...m.polys.flatMap(q=>q.vertices.map(v=>v[1])));
 const chord=(lo,hi)=>{const zs=m.polys.flatMap(q=>q.vertices).filter(v=>v[1]>=lo&&v[1]<=hi&&Math.abs(v[0])<.12).map(v=>v[2]);return Math.max(...zs)-Math.min(...zs)};
 assert(chord(top-.15,top)<chord(top-.65,top-.5)*.6,kind+': dorsal fin tapers to a rounded tip');
}
{
 const gape=draw('shark',6,{wind:.4});
 assert(gape.polys.some(q=>q.color==='#f3eedb'),'teeth show only when the jaw opens');
 assert(!draw('shark',6).polys.some(q=>q.color==='#f3eedb'),'a closed mouth shows no teeth');
 assert(draw('shark',6).polys.filter(q=>q.color==='#1b2630').length>=20,'five soft gill grooves on each flank');
}
for(const id of [12,13,14,15,16,17]){
 const m=draw('shark',6,{role:fauna[id]});
 assert(m.polys.every(q=>q.vertices.every(v=>v.every(Number.isFinite))),'shark role '+id+' finite');
 assert(m.polys.filter(q=>q.normals).length>=m.polys.length-60,'shark role '+id+' is smooth-shaded');
 assert(m.polys.length<1400,'shark role '+id+' budget '+m.polys.length);
 if(id===14){
  const xs=m.polys.flatMap(q=>q.vertices.map(v=>v[0]));
  assert(Math.max(...xs)-Math.min(...xs)>1.9,'hammerhead cephalofoil spans the head: '+(Math.max(...xs)-Math.min(...xs)).toFixed(2));
  const wing=m.polys.filter(q=>q.vertices.every(v=>v[2]>98.75&&v[2]<99.5&&Math.abs(v[0])>.3));
  assert(wing.length>=60&&wing.every(q=>q.normals),'the wing is a smooth lofted surface with normals, not a flat slab: '+wing.length);
  const thick=Math.max(...wing.flatMap(q=>q.vertices.map(v=>v[1])))-Math.min(...wing.flatMap(q=>q.vertices.map(v=>v[1])));
  assert(thick>.1&&thick<.4,'wing has real thickness '+thick.toFixed(2));
 }
}

// ---- v109 follow-ups: faction lamp, tiger bars, goblin rostrum and jaw, reef tips, orca marks, whale heads ----
{
 const lamp=m=>m.solids.filter(s=>s.materialId===surface.light&&s.pal.length===1&&s.pal[0]===rfHex(rfRGB(fauna[m.id].color).map(v=>v*.6)));
 for(const id of [12,13,14,15,16,17]){
  const m=draw('shark',6,{role:fauna[id]});m.id=id;
  const l=lamp(m);
  assert.equal(l.length,1,'shark role '+id+' has one faction lamp');
  const [bar]=l;
  assert(bar.rx<.04&&bar.ry<.03&&bar.rz<.2,'the lamp is a slim bar, not a ball: '+[bar.rx,bar.ry,bar.rz].join('/'));
  const back=Math.max(...m.polys.filter(q=>q.color!=='#17212b52'&&q.normals).flatMap(q=>q.vertices).filter(v=>Math.abs(v[2]-bar.z)<.1&&Math.abs(v[0])<.03).map(v=>v[1]));
  assert(bar.y-bar.ry<back&&bar.y+bar.ry-back<.03,'the lamp is sunk into the back, standing out at most 3 cm: back '+back.toFixed(3)+' bar '+bar.y.toFixed(3));
 }
 // Tiger shark: eight vertical bars on each flank (tapered strips, not blocky painted faces).
 const tiger=draw('shark',6,{role:fauna[15]});
 assert(tiger.polys.filter(q=>q.color==='#4b4a38').length>=90,'tiger bars: '+tiger.polys.filter(q=>q.color==='#4b4a38').length);
 assert(!draw('shark',6,{role:fauna[12]}).polys.some(q=>q.color==='#4b4a38'),'only the tiger shark is barred');
 // Goblin shark: a long, flat, slightly upturned rostrum blade; the lower jaw shoots out only on the strike.
 const gob=draw('shark',6,{role:fauna[17]}),forward=m=>100-Math.min(...m.polys.flatMap(q=>q.vertices.map(v=>v[2])));
 assert(forward(gob)>2.25&&forward(gob)<2.6,'goblin rostrum reaches '+forward(gob).toFixed(2));
 const slab=gob.polys.flatMap(q=>q.vertices).filter(v=>v[2]<100-1.4&&v[2]>100-1.6),sx=slab.map(v=>v[0]),sy=slab.map(v=>v[1]);
 assert((Math.max(...sx)-Math.min(...sx))>3*(Math.max(...sy)-Math.min(...sy)),'rostrum is flat: '+(Math.max(...sx)-Math.min(...sx)).toFixed(2)+' wide, '+(Math.max(...sy)-Math.min(...sy)).toFixed(2)+' thick');
 const gape=draw('shark',6,{role:fauna[17],wind:.5});
 assert(gape.polys.length>gob.polys.length+25,'goblin jaw appears on the wind-up: '+gape.polys.length+' vs '+gob.polys.length);
 assert(gape.polys.every(q=>q.vertices.every(v=>v.every(Number.isFinite))&&(!q.normals||q.normals.every(n=>Math.abs(Math.hypot(...n)-1)<1e-6))),'goblin jaw geometry valid');
 // Reef shark: white fin tips (dorsal, tail, pectoral); the blue shark has none.
 const tipped=m=>m.polys.filter(q=>q.colors&&q.colors.includes('#ffffff'));
 const reef=tipped(draw('shark',6,{role:fauna[12]}));
 assert(reef.length>=10,'reef shark white-tipped fins: '+reef.length);
 assert(reef.some(q=>q.vertices.every(v=>v[1]>20.9)),'white dorsal tip');
 assert(reef.some(q=>q.vertices.every(v=>v[2]>101.3)),'white tail tip');
 assert(!tipped(draw('shark',6,{role:fauna[13]})).length,'blue shark has no white tips');
 // Orca: soft-edged black and white (no flat painted faces), real black, no eye patch on pilot or sperm whales.
 const orca7=draw('orca',6,{role:fauna[7]}),lum=c=>{const n=parseInt(c.slice(1),16);return (n>>16&255)+(n>>8&255)+(n&255)};
 const cols=orca7.polys.flatMap(q=>q.colors||[]);
 assert(Math.min(...cols.map(lum))<110,'orca black is black: '+Math.min(...cols.map(lum)));
 assert(Math.max(...cols.map(lum))>700,'orca white is white');
 assert(!orca7.polys.some(q=>q.color==='#f2f6f5'),'orca patches are per-vertex gradients, not flat faces');
 const patch=m=>m.solids.filter(s=>s.pal[0]==='#f7faf9').length;
 assert.equal(patch(orca7),2,'orca hunter keeps its white eye patch');
 for(const id of [9,11]){
  const w=draw('orca',6,{role:fauna[id]});
  assert.equal(patch(w),0,'whale role '+id+' has no orca eye patch');
  // The eye sits on the lofted head (wider than the body there), not buried inside it.
  const eyes=w.solids.filter(s=>s.pal.length===2&&s.pal[1]==='#05080a');
  assert.equal(eyes.length,2,'whale '+id+' eyes');
  const need=id===11?.55:.4;
  assert(eyes.every(e=>Math.abs(e.x)>need),'whale '+id+' eyes sit on the head surface: '+eyes.map(e=>e.x.toFixed(2)));
  assert(w.polys.length<1700,'whale '+id+' budget '+w.polys.length);
  assert(w.polys.every(q=>!q.normals||q.normals.every(n=>Math.abs(Math.hypot(...n)-1)<1e-6)),'whale '+id+' unit normals');
 }
}
// An orca is bigger than a shark, and carries its white eye patch.
const shark=draw('shark',6),orca=draw('orca',6);
const span=m=>{const z=m.polys.flatMap(q=>q.vertices.map(v=>v[2]));return Math.max(...z)-Math.min(...z)};
assert(span(orca)>span(shark)*.95,'orca at least shark-sized');
console.log('Passed predators: shark '+shark.polys.length+' and orca '+orca.polys.length+' polygons near, smooth normals, blade fins, all poses valid');
`,sandbox);
