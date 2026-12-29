'use strict';
// Surface life (v108): flotsam, weather buoys and island tide pools. Placement is a stateless hash
// per cell (no world-generation roll is touched), collection persists through oceanHistory and the
// save round trip, buoys reveal the chart, pools only work at sea level, and drawing is safe.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
// The module must be wired in: loaded by the page, never touching ocean generation.
const source=read('src/surface.js');
assert(/<script src="src\/surface\.js"><\/script>/.test(read('index.html')),'surface.js is loaded by index.html');
assert(!/oceanChunk|streamOcean|oceanChunks|oceanFinds|oceanRocks/.test(source),'surface.js never touches ocean chunk generation');
vm.runInContext(`(function(){
preferences.range=300;preferences.language='en';
function setup(x,y,z){mode='play';Object.assign(p,{x,y,z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});Object.assign(cam,{x,y:y+2,z});airborne=false}
function fresh(seed){worldSeed=seed;generateDistrict();reset();overlay('play');resize();preferences.motion=true;preferences.quality='balanced';economy=false;time=100;choir=null}
// Scan a square of cells and return every surface item placed there.
function scan(span=12){
 const out={flot:[],buoy:[],pool:[]};
 for(let gx=-span;gx<span;gx++)for(let gz=-span;gz<span;gz++){
  const f=sfFlotAt(gx,gz);if(f)out.flot.push(f);
  const b=sfBuoyAt(Math.floor(gx/3),Math.floor(gz/3));if(b&&gx%3===0&&gz%3===0)out.buoy.push(b);
 }
 for(let ix=-5;ix<=6;ix++)for(let iz=-3;iz<=8;iz++)sfIslandPools(ix,iz,out.pool);
 return out;
}
const sig=o=>JSON.stringify([o.flot.map(c=>[c.id,c.bx.toFixed(4),c.bz.toFixed(4),c.kind,c.variant]),o.buoy.map(c=>[c.id,c.bx.toFixed(4),c.bz.toFixed(4)]),o.pool.map(c=>[c.id,c.x.toFixed(4),c.z.toFixed(4)])]);
const seeds=[1,42,7241,2123456789,1234,675,9001,553355];

// 1. Determinism: the same seed gives the same items after caches are dropped; seeds differ.
const sigs=[];
for(const seed of seeds){
 fresh(seed);const a=sig(scan());
 sfSeed=null;fresh(seed);const b=sig(scan());
 assert.equal(a,b,'deterministic for seed '+seed);
 const n=JSON.parse(a);assert(n[0].length>20,'flotsam exists for seed '+seed+': '+n[0].length);assert(n[1].length>=1,'buoys exist for seed '+seed);
 sigs.push(a);
}
assert.equal(new Set(sigs).size,seeds.length,'different seeds give different items');

// 2. Nothing sits inside an island coast or a city lot, at any point of its drift.
let lotsSeen=0,isles=0,pools=0;
for(const seed of seeds){
 fresh(seed);const o=scan(16);
 const pts=[];
 for(const c of o.flot)for(const t of [0,37,111,400,977])pts.push(sfFlotPose(c,t,{}));
 for(const b of o.buoy)pts.push({x:b.bx,z:b.bz});
 for(const pt of pts){
  for(let i=Math.round(pt.x/islandSpacing)-1;i<=Math.round(pt.x/islandSpacing)+1;i++)for(let j=Math.round(pt.z/islandSpacing)-1;j<=Math.round(pt.z/islandSpacing)+1;j++){
   const isle=islandCell(i,j);if(!isle)continue;isles++;
   const u=(pt.x-isle.x)/(isle.rx*1.17),v=(pt.z-isle.z)/(isle.rz*1.17);
   assert(u*u+v*v>1,'item inside island '+seed+' '+JSON.stringify(pt));
  }
  const gx=Math.floor(pt.x/citySpan),gz=Math.floor(pt.z/citySpan);
  for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
   const city=generateCity(i,j);if(!city)continue;
   for(const lot of city.lots){lotsSeen++;assert(!(Math.abs(pt.x-lot.x)<lot.w/2&&Math.abs(pt.z-lot.z)<lot.d/2),'item inside city lot '+seed+' '+JSON.stringify(pt))}
  }
 }
 // Pools sit just outside their own island's beach ring (waterline), never deep inland.
 for(const pool of o.pool){
  pools++;
  const ix=Number(pool.id.split('/')[2].split(',')[0]),iz=Number(pool.id.split('/')[2].split(',')[1]),isle=islandCell(ix,iz);
  assert(isle,'pool belongs to a real island');
  const u=(pool.x-isle.x)/(isle.rx*1.3),v=(pool.z-isle.z)/(isle.rz*1.3);
  assert(u*u+v*v<1.4&&u*u+v*v>.2,'pool at the coast');
 }
}
assert(isles>100&&lotsSeen>0&&pools>5,'checks exercised islands ('+isles+'), lots ('+lotsSeen+') and pools ('+pools+')');

// 3. Collect once, saved in oceanHistory, survives the save and load round trip, rewards applied.
fresh(7241);
function findFlot(kind){for(let gx=-14;gx<14;gx++)for(let gz=-14;gz<14;gz++){const c=sfFlotAt(gx,gz);if(c&&c.kind===kind&&!oceanHistory.has(c.id))return c}}
const reward=()=>JSON.stringify([pearls,forge.stock.slice(),inventory.air,inventory.salve,xp]);
const crate=findFlot(0),bottle=findFlot(1),buoyRing=findFlot(2);
assert(crate&&bottle&&buoyRing,'one of each flotsam kind exists');
for(const [kind,c] of [['crate',crate],['bottle',bottle],['lifebuoy',buoyRing]]){
 const pose=sfFlotPose(c,0,{});
 setup(pose.x+1.2,seaLevel-.3,pose.z);
 assert.equal(target(),'surfaceFlot',kind+' targeted at the surface');
 assert(/^E · /.test(surfacePrompt()),'prompt for '+kind+': '+surfacePrompt());
 const before=reward();
 interact();
 assert(oceanHistory.has(c.id),kind+' recorded');
 assert.notEqual(reward(),before,kind+' pays something');
 assert(pearls>JSON.parse(before)[0],kind+' pays pearls');
 assert.notEqual(target(),'surfaceFlot',kind+' is gone after collecting');
 const after=reward();interact();assert.equal(reward(),after,'a second E pays nothing');
}
assert(forge.stock[0]>=1,'the crate paid brass');
// Round trip.
const ids=['surface/flot/'+crate.gx+'/'+crate.gz,'surface/flot/'+bottle.gx+'/'+bottle.gz];
assert.deepEqual([crate.id,bottle.id],ids);
const data=JSON.parse(JSON.stringify(saveCampaign()));
assert(data.oceanHistory.includes(crate.id)&&data.oceanHistory.includes(bottle.id),'ids are saved');
const paid=reward();
oceanHistory=new Set();loadCampaign(data);
assert(oceanHistory.has(crate.id)&&oceanHistory.has(bottle.id)&&oceanHistory.has(buoyRing.id),'ids loaded');
assert.equal(reward(),paid,'rewards restored, not doubled');
{const pose=sfFlotPose(crate,0,{});setup(pose.x,seaLevel-.3,pose.z);assert.notEqual(target(),'surfaceFlot','collected flotsam stays gone after loading');}
// An old save without these ids simply shows the item again.
{const old=JSON.parse(JSON.stringify(data));old.oceanHistory=old.oceanHistory.filter(id=>!id.startsWith('surface/'));loadCampaign(old);
 const pose=sfFlotPose(crate,0,{});setup(pose.x,seaLevel-.3,pose.z);assert.equal(target(),'surfaceFlot','old saves show the flotsam again');}
// Air Pearls are occasional, not guaranteed, over many items.
fresh(7241);{let air=0,n=0;const a0=inventory.air;
 for(let gx=-30;gx<30;gx++)for(let gz=-30;gz<30;gz++){const c=sfFlotAt(gx,gz);if(!c)continue;const b=inventory.air;sfCollectFlot(c);n++;if(inventory.air>b)air++}
 assert(n>200&&air>=n*.04&&air<=n*.30,'Air Pearl chance is occasional: '+air+' of '+n);
}

// 4. Touch: nudging into flotsam collects it with no key, only at the surface.
fresh(1234);{const c=findFlot(0)||findFlot(1),pose=sfFlotPose(c,0,{});
 setup(pose.x,seaLevel-12,pose.z);tickSurface(.016);assert(!oceanHistory.has(c.id),'deep swimmers do not collect');
 assert.notEqual(target(),'surfaceFlot','not targeted from 12 units down');
 setup(pose.x+.4,seaLevel-.4,pose.z);tickSurface(.016);assert(oceanHistory.has(c.id),'touching it hauls it in');
 // Far away nothing is offered.
 const d=findFlot(0)||findFlot(1)||findFlot(2),q=sfFlotPose(d,0,{});setup(q.x+9,seaLevel-.2,q.z);assert.notEqual(target(),'surfaceFlot','out of reach');tickSurface(.016);assert(!oceanHistory.has(d.id),'out of reach, untouched');
 // Moving drift is deterministic in time and bounded.
 preferences.motion=false;const a=sfFlotPose(d,5,{}),b=sfFlotPose(d,5,{}),c2=sfFlotPose(d,500,{});
 assert.deepEqual(a,b);assert(Math.hypot(c2.x-d.bx,c2.z-d.bz)<4.5,'drift stays within a few units of the anchor');preferences.motion=true;
}

// 5. Weather buoy: reveals chart cells in a radius, lists sea logs, pays once, persists.
fresh(7241);
{
 let buoy=null;for(let gx=0;gx<3&&!buoy;gx++)for(let gz=0;gz<4&&!buoy;gz++){const b=sfBuoyAt(gx,gz);if(b&&chartIndex(b.bx,b.bz)>=0)buoy=b}
 assert(buoy,'a buoy inside the chart');
 chartReset();
 const count=()=>chartFog.reduce((a,b)=>a+b,0),before=count(),v0=chartVersion,pearls0=pearls;
 setup(buoy.bx+1,seaLevel-.2,buoy.bz);
 assert.equal(target(),'surfaceBuoy');assert(/sync the sector chart/.test(surfacePrompt()),surfacePrompt());
 const log=[];const realAnnounce=announce;announce=m=>{log.push(m)};
 interact();announce=realAnnounce;
 assert(count()>before+20,'buoy revealed chart cells: '+before+' to '+count());
 assert(chartVersion>v0,'chart redrawn after reveal');
 assert.equal(chartFog[chartIndex(buoy.bx,buoy.bz)],1,'the cell under the buoy is charted');
 assert(oceanHistory.has(buoy.id)&&pearls===pearls0+1,'buoy paid once');
 assert(/Weather buoy/.test(log[0]),log[0]);
 // Cells outside the radius are untouched.
 assert.equal(chartFog[chartIndex(buoy.bx+16*(sfChartRadius+3),buoy.bz)]||0,0,'outside the radius is still fogged');
 // Second use lists logs but does not reveal or pay again.
 const c1=count(),p1=pearls;interact();assert.equal(count(),c1);assert.equal(pearls,p1);assert(/read nearby logs/.test(surfacePrompt()));
 // Persistence through the save, including the chart.
 const saved=JSON.parse(JSON.stringify(saveCampaign()));const chartText=chartSave();
 assert.equal(saved.chart,chartText);chartReset();oceanHistory=new Set();loadCampaign(saved);
 assert.equal(count(),c1,'chart cells restored after loading');assert(oceanHistory.has(buoy.id));
 // Echo caches near a buoy are marked as after a ping.
 const echo=seaLogs().find(s=>s.kind==='echo');
 assert(echo,'an echo cache exists');
 const fakeBuoy={id:'surface/buoy/test',bx:echo.x+10,bz:echo.z,k:1};
 setup(fakeBuoy.bx,seaLevel-.2,fakeBuoy.bz);
 if(seaLogOpen(echo.sector)){seaLogRevealed.delete(echo.id);sfUseBuoy(fakeBuoy);assert(seaLogRevealed.has(echo.id),'echo cache revealed by the buoy')}
}

// 6. Tide pools: only usable at sea level, pay salve or pearls, persist.
fresh(7241);
{
 let pool=null,isle=null;
 for(let ix=-3;ix<=5&&!pool;ix++)for(let iz=-1;iz<=7&&!pool;iz++){const list=sfIslandPools(ix,iz,[]);if(list.length){pool=list[0];isle=islandCell(ix,iz)}}
 assert(pool,'found a tide pool');
 setup(pool.x,seaLevel-.4,pool.z);sfPoolKey='';
 assert(sfPools().some(q=>q.id===pool.id),'pool listed near the player');
 assert.equal(target(),'surfacePool','pool usable at sea level');
 for(const depth of [4,10,40]){setup(pool.x,seaLevel-depth,pool.z);assert.notEqual(target(),'surfacePool','not usable '+depth+' units down');}
 setup(pool.x,seaLevel+8,pool.z);assert.notEqual(target(),'surfacePool','not usable high in the air');
 setup(pool.x+30,seaLevel-.4,pool.z);assert.notEqual(target(),'surfacePool','not usable from afar');
 setup(pool.x,seaLevel-.4,pool.z);
 const s0=inventory.salve,p0=pearls;interact();
 assert(oceanHistory.has(pool.id),'pool recorded');
 assert(inventory.salve>s0||pearls>p0,'pool paid salve or pearls');
 assert.notEqual(target(),'surfacePool');
 const data=JSON.parse(JSON.stringify(saveCampaign()));oceanHistory=new Set();loadCampaign(data);
 sfPoolKey='';setup(pool.x,seaLevel-.4,pool.z);assert(oceanHistory.has(pool.id));assert.notEqual(target(),'surfacePool','harvested pool stays empty after loading');
 // Over every pool of the world, the three outcomes occur.
 fresh(9001);let salve=0,shell=0;
 for(let ix=-5;ix<=6;ix++)for(let iz=-3;iz<=8;iz++)for(const q of sfIslandPools(ix,iz,[])){const s=inventory.salve,pr=pearls;sfCollectPool(q);if(inventory.salve>s)salve++;if(pearls>pr)shell++}
 assert(salve>0&&shell>0,'both kelp and shells occur: '+salve+'/'+shell);
}

// 7. Drawing: stub renderer, above and below water, off in Performance and economy modes, no throw.
fresh(7241);
{
 let meshes=0,tubes=0;
 renderer={sphere(){meshes++;return true},tube(){tubes++;return true},sprat(){},face(){},actor(){}};
 const c=findFlot(0),pose=sfFlotPose(c,0,{});
 const frame=()=>{meshes=0;tubes=0;drawSurfaceFinds()};
 setup(pose.x,seaLevel-.3,pose.z);Object.assign(cam,{x:pose.x,y:seaLevel-3,z:pose.z-8});viewYaw=0;
 frame();const below=meshes+tubes;
 Object.assign(cam,{x:pose.x,y:seaLevel+5,z:pose.z-8});frame();const above=meshes+tubes;
 for(const [name,off] of [['fast quality',()=>{preferences.quality='fast'}],['economy',()=>{economy=true}],['choir',()=>{choir={}}]]){
  fresh(7241);renderer=renderer;setup(pose.x,seaLevel-.3,pose.z);Object.assign(cam,{x:pose.x,y:seaLevel+5,z:pose.z-8});off();frame();
  assert.equal(meshes+tubes,0,name+' draws nothing');
  if(name!=='choir'){assert.equal(target(),'surfaceFlot',name+' stays collectible')}
 }
 choir=null;
 assert(above>0,'something was drawn near the player ('+below+' below, '+above+' above)');
 // Smoke: many positions, both motion modes, every item type, no software renderer and with it.
 let drawn=0;
 for(const seed of seeds){fresh(seed);
  for(const fake of [{sphere(){drawn++;return true},tube(){drawn++;return true},sprat(){},face(){},actor(){}},null]){
   renderer=fake;
   for(let i=0;i<60;i++){
    preferences.motion=i%2===0;time=i*13.7;const x=-300+i*11,z=i*9-40;
    setup(x,seaLevel-.3,z);Object.assign(cam,{x:x,y:i%3?seaLevel+4:seaLevel-4,z:z-6});drawSurfaceFinds();
   }
  }
 }
 assert(drawn>50,'smoke draws many items: '+drawn);
 // Pools and buoys are drawn when in view.
 fresh(7241);preferences.motion=true;time=100;
 const buoy=sfBuoyAt(0,0)||sfBuoyAt(1,0)||sfBuoyAt(0,1)||sfBuoyAt(1,1);
 let n=0;renderer={sphere(){n++;return true},tube(){n++;return true},sprat(){},face(){},actor(){}};
 setup(buoy.bx,seaLevel-.3,buoy.bz-4);Object.assign(cam,{x:buoy.bx,y:seaLevel+3,z:buoy.bz-12});viewYaw=0;drawSurfaceFinds();
 assert(n>0,'the buoy is drawn from above');
 renderer=null;
}

// 8. Ocean generation is untouched: chunks are byte-identical before and after every surface call.
for(const seed of [1,42,7241,675]){
 fresh(seed);
 const chunks=[[0,0],[3,2],[-4,7],[8,-1],[2,15]];
 const snap=()=>JSON.stringify(chunks.map(([cx,cz])=>{const c=oceanChunk(cx,cz);return {finds:c.finds,rocks:c.rocks,keys:Object.keys(c).sort(),packs:c.packs??c.pack??null}}));
 const before=snap(),history=oceanHistory.size;
 scan(20);for(const c of scan(6).flot)sfFlotPose(c,12,{});
 setup(p.x,seaLevel-.3,p.z);surfaceTarget();drawSurfaceFinds();tickSurface(.016);
 assert.equal(snap(),before,'oceanChunk output unchanged for seed '+seed);
 assert.equal(oceanHistory.size,history,'scanning and drawing never write to oceanHistory');
}
console.log('Passed surface life: deterministic per seed, clear of islands and city lots, flotsam/buoy/pool collected once and saved, buoy chart reveal, sea-level tide pools, draw smoke, ocean chunks untouched');
})();
`,sandbox);
