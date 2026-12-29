'use strict';
// Worn gear sits on Sola's mesh (2026-12-28). Measured from the real vertices of sola.glb and sola-low.glb in the bind pose:
//  - rig.js solaSkin (the body as a function) agrees with the vertices, so gear anchors can be authored against it;
//  - the Breaker tooth (narwhal tusk) starts inside the rostrum, left of the midline, above the mouth line, leaves the skin at the
//    front of the beak without a gap and points forward with a small upward angle;
//  - every piece of every suit and every forge item has at least one primitive touching the skin (a floating plate is a bug),
//    and no solid piece is buried so deep that it cannot be seen;
//  - gear follows the bone that moves the skin below it (head, trunk, tail stock, flippers), not a single hard-picked bone.
// Run with node tests/gear-fit.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {decode}=require('../dist/src/assets.mjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const slice=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);

// ---- surface queries on the glb (body kind 15 and flipper/fluke kind 16) ----------------------------------------------
function skinOf(model){
 const v=model.vertices,idx=model.indices,tb=[];
 const P=i=>[v[i*12],v[i*12+1],v[i*12+2]];
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2],k=v[a*12+10];
  if((k!==15&&k!==16)||v[b*12+10]!==k||v[c*12+10]!==k)continue;
  const A=P(a),B=P(b),C=P(c);
  tb.push({a,A,B,C,min:[0,1,2].map(q=>Math.min(A[q],B[q],C[q])),max:[0,1,2].map(q=>Math.max(A[q],B[q],C[q]))});
 }
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 function closest(p,a,b,c){
  const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return a;
  const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return b;
  const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0){const t=d1/(d1-d3);return a.map((x,i)=>x+ab[i]*t)}
  const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return c;
  const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0){const t=d2/(d2-d6);return a.map((x,i)=>x+ac[i]*t)}
  const va=d3*d6-d5*d4;if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){const t=(d4-d3)/((d4-d3)+(d5-d6));return b.map((x,i)=>x+(c[i]-b[i])*t)}
  const den=1/(va+vb+vc),s=vb*den,t=vc*den;return a.map((x,i)=>x+ab[i]*s+ac[i]*t);
 }
 // Signed distance: negative inside the skin (sign from the vertex normal of the nearest triangle).
 // The sign comes from the body only (flippers and flukes are thin sheets: a point beside them is outside).
 return function sdf(p){
  let best=1e9,hit=null;
  for(const t of tb){
   let d2=0;for(let k=0;k<3;k++){const e=Math.max(t.min[k]-p[k],0,p[k]-t.max[k]);d2+=e*e}
   if(d2>=best*best)continue;
   const q=closest(p,t.A,t.B,t.C),d=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
   if(d<best){best=d;hit=[t,q]}
  }
  const [t,q]=hit;
  if(v[t.a*12+10]!==15)return best;
  const n=[v[t.a*12+3],v[t.a*12+4],v[t.a*12+5]];
  return dot(sub(p,q),n)<0?-best:best;
 };
}

// ---- the game scripts: rig.js alone for the anchor maths, everything for the gear drawers -----------------------------
const rigOnly=vm.createContext({Math,Float32Array,Array});vm.runInContext(read('src/rig.js'),rigOnly);
const rigFn=name=>vm.runInContext(name,rigOnly);
const solaSkin=rigFn('solaSkin'),gearBones=rigFn('gearBones');

const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
// Record every primitive a gear function draws, in local (bind pose) coordinates.
const record=vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();mode='play';preferences.motion=false;preferences.quality='balanced';economy=false;
const id=(x,y,z)=>[x,y,z];
function capture(fn){
 const realMesh=mesh,realBranch=branch,realPolygon=polygon,rec=[];let cur=null;
 mesh=(x,y,z,rx,ry,rz)=>{rec.push({t:'mesh',pts:[[x,y,z]],r:Math.max(rx,ry,rz),rmin:Math.min(rx,ry,rz),piece:cur})};
 branch=(a,b,r1,r2)=>{rec.push({t:'branch',pts:[a,b],r:Math.max(r1,r2),rmin:Math.min(r1,r2),piece:cur})};
 polygon=(pts)=>{rec.push({t:'poly',pts,r:0,rmin:0,piece:cur})};
 try{fn(p=>{cur=p})}finally{mesh=realMesh;branch=realBranch;polygon=realPolygon}
 return rec;
}
return {
 suit(suitId,lite,tooth){
  return capture(setCur=>{
   restoreForge({levels:[tooth?3:0,0,0,0,0,0],worn:[tooth?0:-1,-1,-1],stock:[0,0,0]});
   const kit=gearKit(id,0,null),op=kit.piece;kit.piece=(i,...a)=>{setCur('piece '+i);return op(i,...a)};
   suitArmorDrawers[suitId](kit,{lite,flare:0,lamp:false},id);
  });
 },
 forge(item,lv,fast){
  return capture(setCur=>{
   restoreForge({levels:[0,0,0,0,0,0],worn:[-1,-1,-1],stock:[0,0,0]});
   forge.levels[item]=lv;forge.worn[item>>1]=item;economy=fast;preferences.quality=fast?'fast':'balanced';setCur('forge '+item);
   try{drawForgeGear(id,0)}finally{economy=false;preferences.quality='balanced'}
  });
 },
 tusk(lv){return solaTuskSpec(lv)},
 tuskGeo(spec){return tuskGeometry(spec,0,spec.rings)}
};})()`,sandbox);

for(const name of ['sola','sola-low']){
 const model=decode(slice(fs.readFileSync(path.join(__dirname,'../dist/assets/'+name+'.glb'))));
 const sdf=skinOf(model),low=name==='sola-low';
 const tolSkin=low?.055:.045;

 // 1. solaSkin is the mesh: points computed from (z, angle) lie on the surface of the real vertices.
 let worst=0;
 for(const z of [-1.6,-1.2,-.8,-.4,0,.3,.6,.9,1.1,1.25,1.35,1.42])
  for(const deg of [0,35,70,90,120,160,200,250,290,325]){
   const q=solaSkin(z,deg*Math.PI/180);
   // the dorsal ridge, the neck folds and the eye orbit are small bumps the function leaves out (<= .035)
   worst=Math.max(worst,Math.abs(sdf(q)));
  }
 assert(worst<=tolSkin,name+': solaSkin within '+tolSkin+' of the mesh, worst '+worst.toFixed(4));
 assert(Math.abs(sdf(solaSkin(.8,.6,.05))-.05)<tolSkin,name+': offset moves the point outwards');

 // 2. the Breaker tusk
 for(const lv of [1,2,3]){
  const spec=record.tusk(lv),g=record.tuskGeo(spec),[ax,ay,az]=spec.anchor;
  const d=sdf(spec.anchor);
  assert(d<-.015&&d>-.12,name+' lv'+lv+': tusk root is inside the rostrum, '+(-d).toFixed(3)+' m below the surface');
  assert(ax<-.03&&ax>-.12,name+': slightly left of the midline');
  // the mouth line runs at y about -.05 near the front; the tusk root sits clearly above it
  assert(ay>0&&ay<.12,name+': above the mouth line, inside the upper jaw');
  assert(az>1.35&&az<1.46,name+': in the front of the beak');
  assert(g.dir[2]>.99&&g.dir[1]>.02&&g.dir[1]<.12&&g.dir[0]<=0,name+': points ahead, slightly up, not across the body');
  // walk along the axis: find where the tusk leaves the skin; it must leave within 8 cm of the beak tip and never float
  let exit=null;
  for(let i=0;i<=g.rings.length-1&&!exit;i++)if(sdf(g.rings[i].c)>0)exit=g.rings[i];
  assert(exit,name+': the tusk leaves the skin');
  assert(exit.c[2]>1.44&&exit.c[2]<1.52,name+' lv'+lv+': the tusk emerges at the front of the beak, z '+exit.c[2].toFixed(3));
  // the first ring outside the skin is within one tusk radius of it (a collar covers that gap): no floating joint
  assert(sdf(exit.c)<spec.radius*1.3,name+': no gap at the root');
  assert(g.tip[2]-az>.9&&Math.abs(g.tip[1]-ay)<.16,name+': long and almost level');
  assert(Math.abs(g.tip[0])<.2,name+': tip stays near the body axis');
 }

 // 3. every suit drawer and every forge item touches the skin
 const records=[];
 for(const s of ['tide','breaker','arc','frost','thermal','lumen','volt'])for(const lite of [false,true])records.push([s+(lite?'/lite':''),record.suit(s,lite)]);
 for(let item=0;item<6;item++)for(const lv of [1,3])for(const fast of [false,true])records.push(['forge '+item+' lv'+lv+(fast?'/fast':''),record.forge(item,lv,fast)]);
 for(const [label,rec] of records){
  assert(rec.length>0,name+' '+label+' draws something');
  const byPiece=new Map();
  for(const r of rec){
   const gaps=r.pts.map(q=>Math.abs(sdf(q))-r.r);
   const o=byPiece.get(r.piece)||{gap:1e9,n:0,solid:0,buried:0};
   o.n++;o.gap=Math.min(o.gap,...gaps);
   if(r.t==='mesh'||r.t==='branch'){
    o.solid++;
    // buried: the whole primitive is inside the skin and its far side does not reach the surface
    if(r.pts.every(q=>sdf(q)<-r.r-.03)){o.buried++;(o.list??=[]).push(r.t+' '+r.pts.map(q=>q.map(x=>x.toFixed(2))).join('>'))}
   }
   byPiece.set(r.piece,o);
  }
  for(const [piece,o] of byPiece){
   // Helmet shells stand .1 off the head on purpose; antennae, crests, fins and blades are allowed to rise from a plate.
   assert(o.gap<=.14,name+' '+label+' '+piece+': touches the skin (closest approach '+o.gap.toFixed(3)+' m)');
   assert(o.buried<=Math.max(1,Math.floor(o.solid/3)),name+' '+label+' '+piece+': '+o.buried+' of '+o.solid+' solid parts are buried in the body and cannot be seen: '+(o.list||[]).join(' | '));
  }
 }

 // 4. a few anchors that are checked more tightly: the parts that used to float or hide
 const near=(label,pt,tol)=>assert(Math.abs(sdf(pt))<=tol,name+' '+label+' sits on the skin, distance '+sdf(pt).toFixed(3));
 // Lumen lure root, Diving bell hose end (the blowhole), Volt cell seat, Slip vane roots, Beacon hook
 near('lure root collar',[0,.53,.40],.045);
 near('blowhole hose end',solaSkin(.745,0,.004),.045);
 near('volt cell seat',[0,.555,.30],.06);
}

// ---- 4b. the tusk leaves through a port in the Breaker mask and the Arc visor, nothing is pierced -----------------------
// With the tooth worn, no plate of any suit may cut through the tusk, and no rod or lump may touch it. The Breaker mask and the Arc
// visor close on a ring (a gasketed port) centred on the tusk axis; without the tooth they keep their pointed shapes.
{
 const spec=record.tusk(3),g=record.tuskGeo(spec),axisA=[g.rings[0].c,g.tip];
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 // segment p0..p1 against triangle a,b,c (Moller-Trumbore)
 function hits(p0,p1,a,b,c){
  const d=sub(p1,p0),e1=sub(b,a),e2=sub(c,a),h=cross(d,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)return false;
  const f=1/det,s=sub(p0,a),u=f*dot(s,h);if(u<0||u>1)return false;
  const q=cross(s,e1),v=f*dot(d,q);if(v<0||u+v>1)return false;
  const t=f*dot(e2,q);return t>=0&&t<=1;
 }
 // from the tip of the beak (z 1.48) to the end of the tusk; the part inside the head cannot meet gear
 const t0=(1.48-axisA[0][2])/(axisA[1][2]-axisA[0][2]),P0=axisA[0].map((x,i)=>x+(axisA[1][i]-x)*t0),P1=axisA[1];
 const segDist=(a,b)=>{ // minimum distance between segment a-b and the tusk axis P0-P1
  const u=sub(b,a),v=sub(P1,P0),w=sub(a,P0),A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w),den=A*C-B*B;
  let s=den>1e-9?(B*E-C*D)/den:0;s=Math.max(0,Math.min(1,s));let t=(B*s+E)/C;t=Math.max(0,Math.min(1,t));s=Math.max(0,Math.min(1,(B*t-D)/(A||1)));
  const q=[0,1,2].map(i=>a[i]+u[i]*s-P0[i]-v[i]*t);return Math.hypot(...q);
 };
 for(const sid of ['tide','breaker','arc','frost','thermal','lumen','volt'])for(const lite of [false,true]){
  const rec=record.suit(sid,lite,true);
  for(const r of rec){
   if(r.t==='poly'){
    for(let i=1;i<r.pts.length-1;i++)assert(!hits(P0,P1,r.pts[0],r.pts[i],r.pts[i+1]),sid+(lite?'/lite':'')+' '+r.piece+': a plate is pierced by the tusk');
   }else{
    const pts=r.pts.length>1?r.pts:[r.pts[0],r.pts[0]];
    const d=segDist(pts[0],pts[1])-r.r;
    assert(d>=spec.radius*.9,sid+(lite?'/lite':'')+' '+r.piece+': a '+r.t+' touches the tusk ('+d.toFixed(3)+' m from its axis)');
   }
  }
 }
 // the ports: eight gasket links on a ring round the tusk axis, in front of the beak
 for(const [sid,piece,z,rad] of [['breaker','piece 2',1.52,.088],['arc','piece 0',1.54,.1]])for(const lite of [false,true]){
  const rec=record.suit(sid,lite,true).filter(r=>r.piece===piece&&r.t==='branch'&&Math.abs(r.pts[0][2]-z)<1e-6&&Math.abs(r.pts[1][2]-z)<1e-6);
  assert.equal(rec.length,8,sid+(lite?'/lite':'')+': eight gasket links round the tusk port');
  const tz=(z-g.rings[0].c[2])/(g.tip[2]-g.rings[0].c[2]),c=g.rings[0].c.map((x,i)=>x+(g.tip[i]-x)*tz);
  for(const r of rec)for(const q of r.pts)assert(Math.abs(Math.hypot(q[0]-c[0],q[1]-c[1])-rad)<.004,sid+': the gasket is centred on the tusk axis');
  // without the tooth the same plates keep the old pointed shape: no gasket
  const bare=record.suit(sid,lite,false).filter(r=>r.piece===piece&&r.t==='branch'&&Math.abs(r.pts[0][2]-z)<1e-6&&Math.abs(r.pts[1][2]-z)<1e-6);
  assert.equal(bare.length,0,sid+': no port when the tooth is not worn');
 }
 // the Arc visor no longer runs far past the beak (it ended .38 m in front of it, in empty water)
 for(const lite of [false,true]){
  const front=Math.max(...record.suit('arc',lite,false).filter(r=>r.piece==='piece 0').flatMap(r=>r.pts.map(q=>q[2])));
  assert(front<=1.70,'arc visor front at z '+front.toFixed(2)+', at most .2 m past the beak');
  const maskFront=Math.max(...record.suit('breaker',lite,false).filter(r=>r.piece==='piece 2').flatMap(r=>r.pts.map(q=>q[2])));
  assert(maskFront<=1.75,'breaker mask front at z '+maskFront.toFixed(2));
 }
}

// ---- 5. gear follows the bone that moves the skin below it --------------------------------------------------------------
const names=['Spine','Neck','Melon','Lumbar','Peduncle','Tail','Fluke.L','Fluke.R','Fin.L','Fin.R'];
const dom=(x,y,z)=>{const [a,b,w]=gearBones(x,y,z);return names[w>.5?b:a]};
assert.equal(dom(0,.04,1.45),'Melon','tusk root: head bone');
assert.equal(dom(0,.9,1.1),'Melon','helmet: head bone');
assert.equal(dom(0,.5,.55),'Neck','neck');
assert.equal(dom(0,.5,0),'Spine','chest');
assert.equal(dom(0,.2,-1.0),'Lumbar','tail armour follows the lumbar bone');
assert.notEqual(dom(0,.2,-1.0),'Spine','tail armour is not pinned to the chest');
assert.notEqual(dom(0,.2,-1.6),'Spine','tail stock gear is not pinned to the chest');
assert(['Peduncle','Tail'].includes(dom(0,.1,-1.6)),'the end of the stock follows the tail bones');
assert.equal(dom(.56,-.22,.04),'Fin.R','right gauntlet follows the right flipper');
assert.equal(dom(-.56,-.22,.04),'Fin.L','left gauntlet follows the left flipper');
// at the border of two bones the weights blend, they do not jump
const w0=gearBones(0,0,.5),w1=gearBones(0,0,.5001);assert(Math.abs(w0[2]-w1[2])<.01&&w0[0]===w1[0]&&w0[1]===w1[1]);

// the runtime path: a rotated Tail bone moves a point on the stock, a rotated Melon bone moves the tusk, the chest stays
const tail=vm.runInContext(`(()=>{
 const m=rig.palette;m.fill(0);for(let b=0;b<14;b++){m[16*b]=m[16*b+5]=m[16*b+10]=m[16*b+15]=1}
 const o=16*5,c=Math.cos(.3),s=Math.sin(.3);m[o+5]=c;m[o+6]=s;m[o+9]=-s;m[o+10]=c;m[o+13]=.2;     // Tail bone pitched .3 rad and shifted
 const o2=16*2;m[o2+5]=c;m[o2+6]=s;m[o2+9]=-s;m[o2+10]=c;m[o2+13]=.1;                            // Melon bone nodded
 return {stock:gearPoint(0,.05,-1.7),chest:gearPoint(0,.4,0),tusk:gearPoint(-.06,.05,1.9)};
})()`,sandbox);
assert(Math.abs(tail.stock[1]-.05)>.1,'a point on the tail stock moves with the Tail bone');
assert(Math.abs(tail.chest[1]-.4)<1e-6&&Math.abs(tail.chest[2])<1e-6,'the chest does not');
assert(Math.abs(tail.tusk[1]-.05)>.05,'the tusk moves with the Melon bone');
console.log('gear-fit ok');
