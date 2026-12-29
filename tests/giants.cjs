'use strict';
// Giant whales and seabed mussels (dist/src/giants.js). Both are stateless hashed layers: whales are
// peaceful scenery at Sola-relative real size on deterministic loops; mussels are hard seabed clams that
// must be cracked (ram, whip, shot, pry) and then release oxygen bubbles, staying open for a few minutes.
// Neither touches ocean generation.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// 0. Wiring: loaded after surface.js, precached for offline play, never part of ocean generation.
const source=read('src/giants.js'),html=read('index.html');
assert(html.indexOf('src/giants.js')>html.indexOf('src/surface.js'),'giants.js loads after surface.js');
assert(/'src\/giants\.js'/.test(read('sw.js')),'giants.js is in the service worker precache list');
assert(!/oceanChunk|streamOcean|oceanChunks|oceanFinds|oceanRocks/.test(source),'giants.js never touches ocean chunk generation');
assert(!/enemies\.push|enemies=/.test(source),'whales are scenery: they never join the enemy list');
assert(/drawGiants/.test(read('src/presentation.js'))&&/tickGiants/.test(read('src/crossing.js')),'draw and tick hooks are wired');
assert(/musselTarget/.test(read('src/campaign.js'))&&/musselInteract/.test(read('src/campaign.js'))&&/musselPrompt/.test(read('src/crossing.js')),'E interaction is wired');

vm.runInContext(`(function(){
preferences.range=3000;preferences.language='en';
function setup(x,y,z){mode='play';Object.assign(p,{x,y,z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});Object.assign(cam,{x,y:y+1,z:z-8});airborne=false}
function fresh(seed){worldSeed=seed;generateDistrict();reset();overlay('play');resize();preferences.motion=false;preferences.quality='balanced';economy=false;time=100;choir=null;breath=1;
 oceanHistory.clear();gnSync();gnListKey='';gnOpened.clear();gnCracks.clear();gnCooldown.clear();gnBubbles.length=0;gnClock=0;gnBlows.clear();gnNextCall=1e9;viewYaw=0}
const seeds=[1,42,7241,675];
const sola=3.56;

fresh(7241);
// 1. Real size. Sola's mesh is 3.56 units for a beluga of about 4.5 m: whales keep that ratio.
{
 const metres=k=>gnSpecies[k].length/gnUnit,ratio=k=>gnSpecies[k].length/sola;
 assert(metres('blue')>=25&&metres('blue')<=30,'blue whale is 25-30 m: '+metres('blue'));
 assert(metres('fin')>=18&&metres('fin')<=24,'fin whale is about 20 m: '+metres('fin'));
 assert(metres('humpback')>=14&&metres('humpback')<=16,'humpback is 14-16 m: '+metres('humpback'));
 assert(metres('sperm')>=15&&metres('sperm')<=18,'sperm whale is about 16 m: '+metres('sperm'));
 assert(ratio('blue')>=5.5,'a blue whale is at least 5.5 Sola lengths: '+ratio('blue').toFixed(2));
 assert(ratio('blue')>ratio('fin')&&ratio('fin')>ratio('sperm')&&ratio('sperm')>ratio('humpback'),'size order blue > fin > sperm > humpback');
 assert(ratio('humpback')>3,'even a humpback is more than three Sola lengths');
 // The orca enemy body spans about 2.6 units (predatorBody keys): the blue whale dwarfs it.
 assert(gnSpecies.blue.length>8*2.62,'the blue whale is more than eight orcas long');
 // Meshes honour the length: body, snout and flukes together span between L and 1.15 L.
 const polys=[];
 renderer={face(v,c,n,m){polys.push({v,c,n,m})},sphere(){return true},tube(){return true},sprat(){},actor(){}};
 for(const kind of gnKinds){
  const sp=gnSpecies[kind];polys.length=0;
  gnWhale({x:0,y:50,z:0,yaw:0,pitch:0,roll:0,L:sp.length,stroke:0,amp:0,flap:0,kind,calf:false,period:100,phi:.5},0,1);
  const zs=polys.flatMap(q=>q.v).map(v=>v[2]),span=Math.max(...zs)-Math.min(...zs);
  assert(span>=sp.length&&span<=sp.length*1.15,kind+' mesh spans its length: '+span.toFixed(2)+' vs '+sp.length.toFixed(2));
  assert(Math.max(...zs)<=sp.length*.5+.01,kind+' snout is the front end');
 }
 renderer=null;
}

// 2. Mesh quality: finite, unit normals, mostly outward, a LOD ladder, species traits.
{
 const polys=[],balls=[],tubes=[];
 renderer={face(v,c,n,m){polys.push({v,c,n,m})},sphere(x,y,z,rx,ry,rz,colors){balls.push({x,y,z,rx,colors});return true},tube(){tubes.push(1);return true},sprat(){},actor(){}};
 const counts={};
 for(const kind of gnKinds){
  const sp=gnSpecies[kind],L=sp.length;counts[kind]=[];
  for(const lod of [0,1,2]){
   polys.length=0;
   const o={x:0,y:50,z:0,yaw:.7,pitch:.3,roll:.2,L,stroke:1,amp:.04,flap:.3,kind,calf:false,period:100,phi:.5};
   gnWhale(o,lod,1);counts[kind].push(polys.length);
   for(const q of polys){
    assert(q.v.every(v=>v.every(Number.isFinite)),kind+' finite vertices');
    if(q.n)for(const n of q.n)assert(Math.abs(Math.hypot(...n)-1)<1e-6,kind+' unit normals');
   }
   if(lod===0){
    const f=[Math.sin(.7)*Math.cos(.3),Math.sin(.3),Math.cos(.7)*Math.cos(.3)];
    let out=0,n4=0;
    for(const q of polys){
     if(q.v.length!==4||!q.n)continue;n4++;
     const c=q.v.reduce((a,v)=>[a[0]+v[0]/4,a[1]+v[1]/4,a[2]+v[2]/4],[0,0,0]),rel=[c[0],c[1]-50,c[2]],t=rel[0]*f[0]+rel[1]*f[1]+rel[2]*f[2];
     const rad=[rel[0]-f[0]*t,rel[1]-f[1]*t,rel[2]-f[2]*t],n=q.n[0];
     if(n[0]*rad[0]+n[1]*rad[1]+n[2]*rad[2]>0)out++;
    }
    assert(out/n4>.9,kind+' body normals point outward: '+(out/n4).toFixed(2));
    assert(n4>450,kind+' body is a smooth loft: '+n4);
   }
  }
  const [a,b,c]=counts[kind];
  assert(a>b&&b>c&&c>60,kind+' LOD ladder '+counts[kind].join('/'));
  assert(a<1400,kind+' stays inside the polygon budget: '+a);
 }
 // Humpback: pectoral flippers are about 30% of the body, wider than the body is thick; scalloped leading edge.
 {
  const sp=gnSpecies.humpback,L=sp.length;polys.length=0;
  gnWhale({x:0,y:50,z:0,yaw:0,pitch:0,roll:0,L,stroke:0,amp:0,flap:0,kind:'humpback',calf:false,period:100,phi:.5},0,1);
  const wide=polys.flatMap(q=>q.v).filter(v=>v[2]>.0*L&&v[2]<.3*L).map(v=>Math.abs(v[0]));
  assert(Math.max(...wide)>.25*L,'humpback flippers reach out more than a quarter of the body length: '+Math.max(...wide).toFixed(2)+' of '+L.toFixed(2));
  const flipperPolys=polys.filter(q=>q.v.length>=10);
  assert(flipperPolys.length>=2,'humpback flippers are scalloped sheets with many edge points');
  // Ventral pleats: belly quads of the throat alternate between two tones.
  const tones=new Set(polys.filter(q=>q.v.length===4&&q.n&&q.v.every(v=>v[1]<50-.3*gnShape('humpback',0).h*L)).map(q=>q.c));
  assert(tones.size>=4,'throat and belly carry several tones (pleats and mottling): '+tones.size);
  // Knobby head: tubercle spheres only at the highest detail, with a camera close by.
  balls.length=0;
  Object.assign(cam,{x:0,y:51,z:-16});viewYaw=0;
  gnWhale({x:0,y:50,z:0,yaw:0,pitch:0,roll:0,L,stroke:0,amp:0,flap:0,kind:'humpback',calf:false,period:100,phi:.5},0,1);
  const knobs=balls.filter(b=>b.colors.length===2).length;
  balls.length=0;gnWhale({x:0,y:50,z:0,yaw:0,pitch:0,roll:0,L,stroke:0,amp:0,flap:0,kind:'humpback',calf:false,period:100,phi:.5},2,1);
  assert(knobs>=10,'the humpback head carries tubercles at close range: '+knobs);
  assert.equal(balls.length,0,'no tubercles at distance');
 }
 // Sperm whale: a huge blocky head. The head (front third) is as tall as the body is long is not required, but
 // it must be much taller and squarer than the tail third.
 {
  const sp=gnSpecies.sperm,L=sp.length,head=gnShape('sperm',.38),tail=gnShape('sperm',-.3);
  assert(head.h>1.8*tail.h&&head.w>1.6*tail.w,'sperm whale head is much bigger than the rear body');
  assert(gnProfile('sperm',1).some(r=>r[0]>.3&&r[4]>=3.5),'sperm whale head has a blocky cross-section');
  assert(gnProfile('blue',1).some(r=>r[5]===1),'blue whale carries ventral pleat rows');
 }
 renderer=null;
}

// 3. Pose: pure function of time, loops closed, slow and majestic, fluke up on deep dives.
{
 fresh(7241);
 let tested=0;
 for(const c of gnNearbyCells(0,300,900).slice(0,16)){
  const a=gnPose(c,0,123.4,{}),b=gnPose(c,0,123.4,{});
  assert.deepEqual(a,b,'pose is a pure function of time');
  const sp=gnSpecies[c.kind];
  let maxStep=0,maxPitch=0;
  for(let t=0;t<400;t+=1){
   const u=gnPose(c,0,t,{}),v=gnPose(c,0,t+1,{});
   maxStep=Math.max(maxStep,Math.hypot(v.x-u.x,v.y-u.y,v.z-u.z)/1);maxPitch=Math.max(maxPitch,Math.abs(u.pitch));
   assert([u.x,u.y,u.z,u.yaw,u.pitch,u.roll].every(Number.isFinite),'finite pose');
   assert(u.y<=seaLevel-.5&&u.y>=bottomAt(u.x,u.z)+.05*c.L,'whale stays inside the water column');
  }
  assert(maxStep<9,'whales move gently (max '+maxStep.toFixed(1)+' units/s), Sola sprints at 11');
  assert(c.speed<3.2&&c.speed>1,'cruise speed is slow: '+c.speed.toFixed(2));
  // A full loop later the horizontal position repeats (closed loop).
  const mean=(c.rx+c.rz)/2,loop=TAU*mean/c.speed,e=gnPose(c,0,50,{}),f=gnPose(c,0,50+loop,{});
  assert(Math.hypot(e.x-f.x,e.z-f.z)<1e-6,'the track is a closed loop');
  if(c.kind==='humpback'||c.kind==='sperm'){
   assert(maxPitch>.8,c.kind+' dives steeply, tail first up: pitch '+maxPitch.toFixed(2));
   // At the steepest dive moment the flukes are higher than the head.
   let steepest=null;for(let t=0;t<c.period;t+=.25){const u=gnPose(c,0,t,{});if(!steepest||u.pitch<steepest.pitch)steepest=u}
   const at=gnFrame(Object.assign({stroke:0,amp:0},steepest));
   assert(at(0,0,-steepest.L*.5)[1]>at(0,0,steepest.L*.5)[1]+steepest.L*.3,c.kind+' raises its flukes while diving');
  }
  // Blows only happen at the surface.
  for(let t=0;t<c.period*2;t+=.5){const u=gnPose(c,0,t,{});if(gnBlowAge(u))assert(u.y>c.ySurf-1.5,'blows happen at the surface')}
  tested++;
 }
 assert(tested>8,'sampled whales '+tested);
}

// 4. Placement: deterministic per seed, clear of land, open sea only, sensible species mix, pods.
{
 const sig=()=>{const out=[];for(let gx=-8;gx<8;gx++)for(let gz=-3;gz<6;gz++){const c=gnWhaleCell(gx,gz);if(c)out.push([c.id,c.cx.toFixed(3),c.cz.toFixed(3),c.rx.toFixed(2),c.members.length])}return JSON.stringify(out)};
 const sigs=[],kinds={};let pods=0,calves=0,loops=0;
 for(const seed of seeds){
  fresh(seed);const a=sig();
  gnSeed=null;gnSync();const b=sig();
  assert.equal(a,b,'whales are deterministic for seed '+seed);sigs.push(a);
  const n=JSON.parse(a);assert(n.length>=15,'whales exist for seed '+seed+': '+n.length);
  for(let gx=-8;gx<8;gx++)for(let gz=-3;gz<6;gz++){
   const c=gnWhaleCell(gx,gz);if(!c)continue;
   kinds[c.kind]=(kinds[c.kind]||0)+1;
   if(c.members.length>=3)pods++;if(c.members.some(m=>m.calf)){calves++;assert.equal(c.kind,'humpback','only humpbacks travel with calves')}
   // Every sampled point of the loop is open sea clear of islands and cities.
   const cr=Math.cos(c.rot),sr=Math.sin(c.rot);
   for(let k=0;k<24;k++){
    const a2=k*TAU/24,ex=Math.cos(a2)*c.rx,ez=Math.sin(a2)*c.rz,x=c.cx+ex*cr-ez*sr,z=c.cz+ex*sr+ez*cr;
    assert(offshore(x,z)>10,'whale loop outside the district');
    assert(sfClear(x,z,3),'whale loop clear of islands and cities: seed '+seed+' '+c.id);loops++;
   }
  }
 }
 assert.equal(new Set(sigs).size,seeds.length,'different seeds give different whales');
 for(const k of gnKinds)assert(kinds[k]>0,'species present: '+k);
 assert(pods>0&&calves>0,'humpback pods with calves exist: '+pods+' pods '+calves+' calves');
 assert(loops>1000,'checked '+loops+' loop points');
 // Density: on a cruise along the district route, several whales are in sight at nearly every stop.
 for(const seed of seeds){
  fresh(seed);let stops=0,withOne=0,total=0;
  for(let z=0;z<=520;z+=26){
   stops++;p.x=0;p.z=z;
   const near=gnNearbyCells(0,z,320).filter(c=>Math.hypot(c.cx,c.cz-z)<320);
   if(near.length)withOne++;total+=near.length;
  }
  assert(withOne/stops>.85,'a whale is within sight at most stops of a cruise (seed '+seed+'): '+withOne+'/'+stops);
  assert(total/stops>=1.2,'about two whales in sight on average: '+(total/stops).toFixed(2));
 }
}

// 5. First sighting: +XP once and a remembered 'giant/<kind>' id; never an enemy, never lockable.
{
 fresh(7241);
 const c=gnNearbyCells(0,300,900).find(c=>c.kind==='blue')||gnNearbyCells(0,300,1800).find(c=>c.kind==='blue');
 assert(c,'a blue whale exists');
 const o=gnPose(c,0,time,{});
 setup(o.x+6,o.y,o.z-30);
 const enemies0=enemies.length,xp0=xp;lock=null;
 tickGiants(.016);
 assert(oceanHistory.has('giant/blue'),'blue whale remembered after the sighting');
 assert(xp>xp0,'first sighting pays XP');const xp1=xp;
 tickGiants(.016);tickGiants(.016);
 assert.equal(xp,xp1,'the sighting pays only once');
 assert.equal(enemies.length,enemies0,'tickGiants never adds enemies');
 assert(enemies.every(e=>!e.kind||!/whale/i.test(e.kind+'')||e.role),'no whale enemy entries from giants');
 assert.equal(lock,null,'giants are never locked on');
 // German text goes through mt().
 fresh(7241);preferences.language='de';
 const toast=[];const keepAnnounce=announce;announce=m=>{toast.push(m)};
 const o2=gnPose(c,0,time,{});setup(o2.x+6,o2.y,o2.z-30);tickGiants(.016);announce=keepAnnounce;
 assert(toast.some(m=>/Blauwal/.test(m)),'German sighting text: '+toast.join('|'));preferences.language='en';
}

// 6. Mussels: deterministic hashed clusters, seabed only, not inside buildings, a welcome cluster near the start.
{
 const sig=()=>{const out=[];for(let gx=-14;gx<14;gx++)for(let gz=-4;gz<14;gz++){const cl=gnMusselCluster(gx,gz);if(cl)for(const s of cl.shells)out.push([s.id,s.x.toFixed(3),s.z.toFixed(3),s.size.toFixed(3)])}return JSON.stringify(out)};
 const sigs=[];
 for(const seed of seeds){
  fresh(seed);const a=sig();gnSeed=null;gnSync();const b=sig();
  assert.equal(a,b,'mussels are deterministic for seed '+seed);sigs.push(a);
  const list=JSON.parse(a);assert(list.length>150,'plenty of mussels: '+list.length);
  assert.equal(new Set(list.map(s=>s[0])).size,list.length,'mussel ids are unique');
  assert(list.every(s=>s[0].startsWith('mussel/')),'ids are mussel/...');
  for(let gx=-14;gx<14;gx++)for(let gz=-4;gz<14;gz++){const cl=gnMusselCluster(gx,gz);if(!cl)continue;
   for(const s of cl.shells){
    assert(Math.abs(s.bed-bottomAt(s.x,s.z))<1e-9,'shells sit on the seabed');
    assert(!blocked(s.x,s.z,.8,s.bed+.95),'no shell inside a building or rock: '+s.id);
    assert(s.size>=.6&&s.size<=2.5,'plausible size '+s.size);
   }}
  // Distance to the nearest shell from random seabed points: air stops are never far.
  let sum=0,n=0,far=0;
  for(let i=0;i<120;i++){
   const x=-900+i*17.3,z=-100+(i*73)%900,all=gnShellsNear(x,z,90,[]);
   let best=1e9;for(const s of all)best=Math.min(best,Math.hypot(s.x-x,s.z-z));
   sum+=best;n++;if(best>70)far++;
  }
  assert(sum/n<45,'mean distance to the nearest mussel is short: '+(sum/n).toFixed(1));
 }
 assert.equal(new Set(sigs).size,seeds.length,'different seeds give different mussels');
 // The welcome cluster: within 50 units of the spawn, inside the yard, with a great mussel.
 for(const seed of seeds){
  fresh(seed);const st=gnStarter();
  assert(st.length>=3,'the start has a cluster (seed '+seed+')');
  assert(st.some(s=>s.big),'the start cluster holds a great mussel');
  assert(st.every(s=>Math.hypot(s.x-spawn.x,s.z-spawn.z)<50&&Math.abs(s.x)<20&&s.z<barricade.z-2.5),'welcome cluster sits in the first yard');
  assert(st.every(s=>!blocked(s.x,s.z,.8,s.bed+.95)),'welcome shells are free of buildings');
 }
}

// 7. Cracking (v108 round 2): a hard shell is only bounced off; hits crack it, then it releases oxygen
// bubbles worth +8% air each, stays empty for the regrow time and closes again.
{
 fresh(7241);
 const shell=gnStarter().find(s=>!s.big);
 const big=gnStarter().find(s=>s.big);
 const near=(s,dy=0)=>setup(s.x+.2,s.bed+s.size*.5+dy,s.z+.2);
 // Contact never opens a shell, even for a diver with empty lungs: it bounces her off.
 breath=.3;near(shell,.9);tickGiants(.016);
 assert(!gnIsOpen(shell),'touching a hard shell does not open it');
 assert.equal(breath,.3,'no air from touching');
 const d0=Math.hypot(p.x-shell.x,p.z-shell.z);for(let i=0;i<10;i++)tickGiants(.016);
 assert(Math.hypot(p.x-shell.x,p.z-shell.z)>d0+.2,'contact bounces the diver off the shell');
 assert.equal(gnNeed(shell),3,'a small shell needs 3 hit points');assert.equal(gnNeed(big),6,'a great mussel needs 6');
 assert(gnHitWeight.charged>=6&&gnHitWeight.shock>=6,'charged shots and shockwaves crack instantly');
 // Tail whip, Tide shot and pry: one point each, three crack a small shell, with visible progress.
 for(const how of ['whip','shot','pry']){
  fresh(7241);const sh=gnStarter().find(s=>!s.big);
  assert.equal(gnCrack(sh,how),1,how+' is one hit');assert(!gnIsOpen(sh));
  assert(gnCrackFrac(sh)>.3&&gnCrackFrac(sh)<.4,'a third of the way after one '+how);
  gnCrack(sh,how);assert(!gnIsOpen(sh),how+' x2 still holds');
  gnCrack(sh,how);assert(gnIsOpen(sh),how+' x3 cracks a small shell');assert.equal(gnCrackFrac(sh),0,'cracks clear once open');
 }
 // A ram (dash, surge or sprint) counts 1.5: two rams crack a small shell, four a great one.
 fresh(7241);{
  const sh=gnStarter().find(s=>!s.big);gnCrack(sh,'ram');assert(!gnIsOpen(sh));gnCrack(sh,'ram');assert(gnIsOpen(sh),'two rams crack a small shell');
  const bg=gnStarter().find(s=>s.big);for(let i=0;i<3;i++)gnCrack(bg,'ram');assert(!gnIsOpen(bg),'three rams do not break a great mussel');
  gnCrack(bg,'ram');assert(gnIsOpen(bg),'four rams crack a great mussel');
 }
 fresh(7241);{
  const bg=gnStarter().find(s=>s.big);for(let i=0;i<5;i++)gnCrack(bg,'shot');assert(!gnIsOpen(bg),'five shots do not break a great mussel');
  gnCrack(bg,'shot');assert(gnIsOpen(bg),'six hits crack a great mussel');
 }
 for(const how of ['charged','shock']){fresh(7241);const sh=gnStarter().find(s=>s.big);gnCrack(sh,how);assert(gnIsOpen(sh),how+' cracks even a great mussel at once')}
 // Dash contact through tickGiants: a ram per dash (cooldown), no air from the shell itself.
 fresh(7241);{
  const sh=gnStarter().find(s=>!s.big);breath=.4;dodge=.3;setup(sh.x+1.6,sh.bed+sh.size*.5,sh.z);tickGiants(.016);
  assert.equal(gnCracks.get(sh.id).hits,1.5,'a dash into a shell is one ram');
  tickGiants(.016);assert.equal(gnCracks.get(sh.id).hits,1.5,'the ram cooldown stops double counting');
  gnClock+=.6;setup(sh.x+1.6,sh.bed+sh.size*.5,sh.z);tickGiants(.016);dodge=0;
  assert(gnIsOpen(sh),'the second dash cracks it');assert.equal(gnBubbles.length+Math.round((breath-.4)/.08),gnBubbleCount(sh),'the air comes only from the bubbles: '+breath+' + '+gnBubbles.length+' left');
 }
 // Oxygen bubbles: 3-6 per small shell, 12 for a great one, each +8%.
 fresh(7241);{
  const sh=gnStarter().find(s=>!s.big);gnBubbles.length=0;gnOpenShell(sh,'shock');
  assert(gnBubbles.length>=3&&gnBubbles.length<=6,'a small shell releases 3-6 bubbles: '+gnBubbles.length);
  assert(gnBubbles.every(b=>b.gain===.08&&b.life===20),'each bubble is +8% air and lasts 20 s');
  assert(oceanHistory.has('mussel/found'),'the first cracked mussel is remembered');
  fresh(7241);const bg=gnStarter().find(s=>s.big);gnOpenShell(bg,'shock');assert.equal(gnBubbles.length,12,'a great mussel releases 12 bubbles');
  const counts=new Set();for(const s of gnShellsNear(0,300,400,[]).filter(s=>!s.big)){counts.add(gnBubbleCount(s))}
  assert(counts.size>=3&&[...counts].every(n=>n>=3&&n<=6),'bubble counts vary between 3 and 6: '+[...counts]);
 }
 // Picking one up: +8%, not when the lungs are full, magnet when close, expiry after 20 s, rise with a wobble.
 fresh(7241);{
  setup(0,seaLevel-60,40);gnBubbles.length=0;
  gnBubbles.push({x:p.x+.3,y:p.y,z:p.z,age:0,life:20,phase:0,gain:.08,vx:0,vz:0});
  breath=.5;tickGiants(.016);assert(Math.abs(breath-.58)<1e-9&&gnBubbles.length===0,'a touched bubble adds 8% air: '+breath);
  gnBubbles.push({x:p.x+.3,y:p.y,z:p.z,age:0,life:20,phase:0,gain:.08,vx:0,vz:0});
  breath=1;tickGiants(.016);assert.equal(gnBubbles.length,1,'a bubble stays when the lungs are full');assert.equal(breath,1);
  gnBubbles.length=0;gnBubbles.push({x:p.x+3.5,y:p.y,z:p.z,age:0,life:20,phase:0,gain:.08,vx:0,vz:0});
  breath=.5;const d1=Math.abs(gnBubbles[0].x-p.x);for(let i=0;i<4;i++)tickGiants(.05);
  assert(!gnBubbles.length||Math.abs(gnBubbles[0].x-p.x)<d1,'bubbles drift toward the diver when close');for(let i=0;i<30;i++)tickGiants(.05);assert(breath>.5,'the magnet brings them in');
  gnBubbles.length=0;gnBubbles.push({x:p.x+30,y:p.y,z:p.z,age:0,life:20,phase:1,gain:.08,vx:0,vz:0});const y0=gnBubbles[0].y;
  tickGiants(1);assert(gnBubbles[0].y>y0,'bubbles rise');
  for(let i=0;i<41;i++)tickGiants(.5);assert.equal(gnBubbles.length,0,'bubbles pop after 20 s');
  // Surface cap: they never leave the water.
  gnBubbles.push({x:p.x+30,y:seaLevel-.3,z:p.z,age:0,life:20,phase:0,gain:.08,vx:0,vz:0});tickGiants(.1);assert.equal(gnBubbles.length,0,'a bubble that reaches the surface is gone');
 }
 // A pearl chance stays and a great mussel always holds pearls.
 fresh(7241);{
  const p1=pearls;gnOpenShell(gnStarter().find(s=>s.big),'shock');assert(pearls>=p1+2,'great mussels hold pearls');
  let got=0,total=0;
  for(const s of gnShellsNear(0,300,400,[]).filter(s=>!s.big).slice(0,120)){gnOpened.clear();const before=pearls;gnOpenShell(s,'whip');if(pearls>before)got++;total++}
  assert(total>=60,'sampled '+total);assert(got>total*.1&&got<total*.5,'pearl chance is a few in ten: '+got+'/'+total);
 }
 // Open and empty until the regrow time, then closed again and crackable again.
 fresh(7241);{
  const sh=gnStarter().find(s=>!s.big);gnOpenShell(sh,'whip');gnBubbles.length=0;
  assert(gnOpenAmount(sh)>=0&&gnIsOpen(sh));gnClock+=.5;assert(gnOpenAmount(sh)>.9,'open amount is full after half a second');
  assert.equal(gnCrack(sh,'shot'),-1,'an open shell cannot be cracked again');
  gnClock+=gnMusselRegrow-1.5;assert(gnOpenAmount(sh)<.5,'closing in the last seconds');
  gnClock+=2;assert(!gnIsOpen(sh),'the shell closes again after '+gnMusselRegrow+' s');
  gnCrack(sh,'charged');assert(gnIsOpen(sh)&&gnBubbles.length>=3,'a regrown shell cracks and releases bubbles again');
  assert(gnBigRegrow>gnMusselRegrow,'great mussels regrow more slowly');
 }
 // Weapon hooks: tail whip and Tide/charged shots and the Breaker shockwave crack shells through strikeAmbient.
 fresh(7241);tickGiants(.016);{
  const sh=gnStarter().find(s=>!s.big);setup(sh.x+1.5,sh.bed+sh.size*.4,sh.z);mode='play';
  stamina=100;whipAt=-99;attackCooldown=0;dodge=0;
  assert(tailWhip(),'tail whip fires');assert(gnCracks.get(sh.id)?.hits===1,'the tail whip cracks a shell in reach: '+JSON.stringify(gnCracks.get(sh.id)));
  // A Tide bolt segment through the shell (normal 0.5 radius): one hit, absorbed.
  const r=strikeAmbient(sh.x-3,sh.bed+sh.size*.4,sh.z,sh.x+3,sh.bed+sh.size*.4,sh.z,.5);
  assert(r,'a shot that hits a shell is absorbed');assert.equal(gnCracks.get(sh.id).hits,2);
  // Charged bolt (radius 0.9): instant.
  strikeAmbient(sh.x-3,sh.bed+sh.size*.4,sh.z,sh.x+3,sh.bed+sh.size*.4,sh.z,.9);assert(gnIsOpen(sh),'a charged shot cracks it at once');
  // A shot that misses leaves a shell alone; Breaker shockwave (ball with its own reach) cracks instantly.
  fresh(7241);tickGiants(.016);const s2=gnStarter().find(s=>s.big);setup(s2.x+2,s2.bed+s2.size*.4,s2.z);mode='play';
  strikeAmbient(s2.x-3,s2.bed+s2.size*.4,s2.z+8,s2.x+3,s2.bed+s2.size*.4,s2.z+8,.5);assert(!gnCracks.get(s2.id),'a shot that misses does nothing');
  strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,5.4);assert(gnIsOpen(s2),'a Breaker shockwave cracks a great mussel');
 }
 // E interaction: a closed shell in reach is the target, with a pry prompt; E is one hit.
 fresh(7241);const s2=gnStarter().find(s=>!s.big);
 setup(s2.x+2.4,s2.bed+s2.size*.5,s2.z);breath=.8;
 assert.equal(target(),'mussel','target() offers the mussel');
 assert(/E · /.test(musselPrompt())&&/3/.test(musselPrompt()),'prompt text: '+musselPrompt());
 assert(/^E · /.test(seaLogPrompt()),'prompt reaches the HUD chain: '+seaLogPrompt());
 interact();assert(!gnIsOpen(s2)&&gnCracks.get(s2.id).hits===1,'E is a single hit');
 assert(/2/.test(musselPrompt()),'the prompt counts down: '+musselPrompt());
 interact();interact();assert(gnIsOpen(s2),'three pries crack it');
 target();assert.notEqual(gnHit,s2,'an open shell is not a target');
 // Marker for the nearest mussel when air is low (HUD API).
 fresh(7241);if(typeof clearMarkers==='function')clearMarkers();
 setup(0,seaLevel-60,40);breath=.15;gnNextHint=0;tickGiants(.016);
 assert(markers.some(m=>m.id==='mussel/air'),'a low-air marker points to the nearest mussel');
 // German text goes through mt().
 fresh(7241);preferences.language='de';
 {const toast=[];const keep=announce;announce=m=>{toast.push(m)};const sd=gnStarter()[1];gnOpenShell(sd,'whip');announce=keep;
  assert(toast.some(m=>/Muschel/.test(m)&&/Sauerstoff/.test(m)),'German mussel text: '+toast.join('|'));
  assert(/aufbrechen/.test((setup(sd.x+2.4,sd.bed+sd.size*.5,sd.z),gnOpened.clear(),musselPrompt())),'German prompt');}
 preferences.language='en';
 // Not in Choir mode.
 fresh(7241);choir={};const sc=gnStarter()[0];setup(sc.x,sc.bed+sc.size*.5,sc.z);breath=.2;dodge=.3;tickGiants(.016);dodge=0;choir=null;
 assert(!gnIsOpen(sc)&&!gnCracks.size&&breath===.2,'giants do nothing in the Choir expedition');
 // Not a collider: swimming through a shell position is never blocked by it.
 for(const s of gnStarter())assert(!blocked(s.x,s.z,.3,s.bed+.6),'no collider on the shell: '+s.id);
 // Crack lines are drawn on a damaged closed shell (more quads/lines than a pristine one).
 fresh(7241);{
  const sh=gnStarter()[0];let lines=0;
  renderer={face(){},sphere(){return true},tube(){lines++;return true},sprat(){},actor(){}};
  setup(sh.x-2,sh.bed+1.5,sh.z-2);Object.assign(cam,{x:sh.x-2,y:sh.bed+2.5,z:sh.z-6});
  const base=()=>{lines=0;gnDrawShell(sh,6,10);return lines};
  const pristine=base();gnCrack(sh,'shot');const one=base();gnCrack(sh,'shot');const two=base();
  assert(one>pristine&&two>one,'crack lines accumulate on the shell: '+pristine+' < '+one+' < '+two);
  renderer=null;
 }
}

// 8. Air integration: rising to the surface and the normal drain still behave; an opened mussel resets drowning.
{
 fresh(7241);Object.assign(p,{y:seaLevel-30});breath=.5;
 const before=breath;update(.05);assert(breath<before,'air still drains under water');
 breath=0;breathDamage=3;const s=gnStarter()[0];setup(s.x,s.bed+s.size*.5,s.z);gnOpenShell(s,'shock');tickGiants(.016);tickGiants(.5);
 assert(breath>0&&breathDamage===0,'the bubbles of a cracked mussel rescue a drowning diver: '+breath);
}

// 9. Drawing: below and above water, every quality, both motion modes, choir off; budgets hold.
{
 const stats={faces:0,balls:0,tubes:0};
 const stub={face(){stats.faces++},sphere(){stats.balls++;return true},tube(){stats.tubes++;return true},sprat(){},actor(){}};
 fresh(7241);
 // Put the camera 40 units off a whale, looking at it.
 const c=gnNearbyCells(0,300,900).find(c=>c.kind==='humpback');
 const o=gnPose(c,0,time,{});
 const look=()=>{setup(o.x+8,o.y+1,o.z-40);Object.assign(cam,{x:o.x+8,y:o.y+3,z:o.z-52});viewYaw=0};
 renderer=stub;look();stats.faces=stats.balls=stats.tubes=0;drawGiants();
 assert(gnStats.whales>=1,'the whale is drawn: '+JSON.stringify(gnStats));
 assert(stats.faces>200,'whale draws a smooth mesh: '+stats.faces);
 assert(stats.faces<6000,'draw budget holds with several whales: '+stats.faces);
 const base=stats.faces;
 // Compare at close range, where the full-detail mesh applies (independent of how many other whales are in view).
 setup(o.x+6,o.y+1,o.z-22);Object.assign(cam,{x:o.x+6,y:o.y+3,z:o.z-26});stats.faces=0;drawGiants();const close=stats.faces;
 economy=true;stats.faces=0;drawGiants();assert(stats.faces<close,'economy mode is cheaper');economy=false;
 preferences.quality='fast';stats.faces=0;drawGiants();assert(stats.faces<close,'Performance quality is cheaper');preferences.quality='balanced';
 look();
 for(const motion of [true,false]){preferences.motion=motion;stats.faces=0;drawGiants();assert(stats.faces>200,'drawn with motion '+motion)}
 preferences.motion=true;
 const polys=[];renderer={face(v,col,n,m){polys.push(v)},sphere(){return true},tube(){return true},sprat(){},actor(){}};
 const dryA=JSON.stringify(gnPose(c,0,time,{}));
 time+=.0;polys.length=0;drawGiants();const a=JSON.stringify(polys.slice(0,40));
 polys.length=0;drawGiants();assert.equal(JSON.stringify(polys.slice(0,40)),a,'reduced motion keeps the whale still between frames');
 assert.equal(dryA,JSON.stringify(gnPose(c,0,time,{})),'drawing does not mutate state');
 preferences.motion=false;
 // From above the surface, from far away, and in choir mode.
 look();Object.assign(cam,{y:seaLevel+6});stats.faces=0;renderer=stub;drawGiants();
 choir={};stats.faces=0;drawGiants();assert.equal(stats.faces,0,'choir mode draws nothing');choir=null;
 // Smoke: many seeds and positions, hardware stub and the software path, no exceptions, finite.
 let drawn=0;
 for(const seed of seeds){fresh(seed);
  for(const fake of [stub,null]){
   renderer=fake;
   for(let i=0;i<40;i++){
    preferences.motion=i%2===0;time=i*17.3;const x=-600+i*30,z=i*21-60;
    setup(x,seaLevel-30,z);Object.assign(cam,{x,y:seaLevel-26+(i%4)*6,z:z-8});viewYaw=(i%8)*.8;
    stats.faces=0;drawGiants();drawn+=stats.faces;
   }
  }
 }
 assert(drawn>5000,'smoke test draws plenty: '+drawn);
 renderer=null;
 // Mussels: drawn when near, open and closed, with a hint ring at low air.
 fresh(7241);preferences.motion=false;
 const s=gnStarter()[0];
 let quads=0,rings=0;renderer={face(v,col,n,m){quads++;if(typeof col==='string'&&col.length===9&&col.startsWith('#9ff6ff'))rings++},sphere(){quads++;return true},tube(){return true},sprat(){},actor(){}};
 setup(s.x-3,s.bed+2,s.z-3);Object.assign(cam,{x:s.x-3,y:s.bed+3,z:s.z-10});viewYaw=0;
 breath=1;quads=0;drawGiants();const closedCount=quads;assert(closedCount>150&&gnStats.shells>=1,'closed shells are drawn: '+closedCount+' ('+gnStats.shells+')');
 for(const sh of gnStarter())gnOpened.set(sh.id,{t0:gnClock-5,until:gnClock+100});
 quads=0;drawGiants();assert(quads>closedCount,'open shells show their pearly interior: '+quads+' vs '+closedCount);
 gnOpened.clear();breath=.2;rings=0;drawGiants();assert(rings>0,'a hint ring glows when air is low');
 breath=1;rings=0;drawGiants();assert.equal(rings,0,'no ring when air is fine');
 renderer=null;
}

// 10. Generation is untouched: oceanChunk output and oceanHistory are the same before and after everything above.
for(const seed of [1,42,7241,675]){
 fresh(seed);
 const chunks=[[0,0],[3,2],[-4,7],[8,-1],[2,15]];
 const snap=()=>JSON.stringify(chunks.map(([cx,cz])=>{const c=oceanChunk(cx,cz);return {finds:c.finds,rocks:c.rocks,keys:Object.keys(c).sort(),packs:c.packs??c.pack??null}}));
 const before=snap(),history=oceanHistory.size,n=enemies.length;
 gnNearbyCells(0,300,900);for(let gx=-5;gx<5;gx++)for(let gz=-5;gz<5;gz++)gnMusselCluster(gx,gz);
 renderer={face(){},sphere(){return true},tube(){return true},sprat(){},actor(){}};
 setup(p.x,seaLevel-30,p.z);drawGiants();renderer=null;
 assert.equal(snap(),before,'oceanChunk output unchanged for seed '+seed);
 assert.equal(oceanHistory.size,history,'scanning and drawing never write to oceanHistory');
 assert.equal(enemies.length,n,'no enemies were added');
}
})()`,sandbox);
// Foley: the three new sounds exist and build.
{
 const audioSrc=read('src/audio.js');
 for(const name of ['whaleCall','whaleBlow','clamOpen'])assert(new RegExp('\\b'+name+':\\{').test(audioSrc),name+' foley exists');
}
console.log('Passed giants: whales at Sola-relative real size on closed loops, pods, sightings, mesh and LOD, mussels must be cracked and release oxygen bubbles and regrow, hooks and generation untouched');
