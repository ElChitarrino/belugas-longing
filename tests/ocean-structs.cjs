// Open-sea structures, colliders, salvage, zones and ecology budget (dist/src/ocean.js and its hooks
// in world.js / engine.js / campaign.js / persistence.js / ui.js). Headless via vm, like open-sea.cjs.
// Hull-type structures (wreck, sub, bones) are seated at the centre floor height and need a flat-ish site so lockers are never buried.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const report=vm.runInContext(`(()=>{
const OS_SEEDS=[1,42,7241,2123456789,9001,553355];
const OS_CELLS=[];
for(let cx=-6;cx<=14;cx+=2)for(let cz=-4;cz<=30;cz+=3)OS_CELLS.push([cx,cz]);
const OS_KINDS=['spire','arch','wreck','sub','bones','vent','pipe','kelp','glow'];
// Primitive calls (mesh+tower+branch+box) per structure before the v108 accent pass, and the minimum emissive accents now.
// Round six rebuilt the shapes (eroded crag masses for spire/arch/vent, cylinder sub, curved ribs): those kinds were raised
// to cover the extra instanced primitives (each under 2x the round-five draw; the lofted wreck hull is plain polygons).
const OS_CALLS_NEAR={spire:10,arch:18,wreck:24,sub:13,bones:53,vent:13,pipe:18,kelp:179,glow:18},OS_CALLS_FAR={spire:3,arch:5,wreck:11,sub:7,bones:12,vent:3,pipe:9,kelp:24,glow:10};
const OS_LIGHT_NEAR={spire:2,arch:4,wreck:3,sub:2,bones:10,vent:8,pipe:5,kelp:3,glow:9},OS_LIGHT_FAR={spire:2,arch:2,wreck:2,sub:2,bones:2,vent:2,pipe:2,kelp:2,glow:5};
const OS_TALL={wreck:5.5,sub:3.5,bones:3,kelp:17,glow:2,pipe:2};
preferences.range=180;preferences.language='en';preferences.quality='balanced';preferences.motion=false;
const stat={chunks:0,structs:0,solids:0,kinds:{},cityHits:0,missionHits:0,colliderFar:0,buriedStructs:0,
 enemies:0,enemiesBlocked:0,salvage:0,salvageBlocked:0,salvageBuried:0,salvageReachable:0,
 spires:0,spireInside:0,spireOutside:0,spireOutsideFree:0,
 base:0,eco:0,zoneChunks:[0,0,0,0,0],zoneEco:[0,0,0,0,0],drawn:0,maxPrims:0,collected:0,zonesSeen:new Set()};
const notes=[];
const drawSample={};
function visit(cx,cz){
 Object.assign(p,{x:(cx+.5)*chunkSize,y:60,z:(cz+.5)*chunkSize});
 oceanCenter='';streamOcean();
 return oceanChunks.get(cx+','+cz);
}
// ---- (g) strata ----
(()=>{
 for(const hex of ['#000000','#ffffff','#344944','#fe00a1'])
  for(const slope of [0,.3,.56,.9,2])for(const [x,y,z] of [[0,0,0],[12.3,40,-77],[-501,9,320],[1e4,100,1e4]]){
   const a=strata(hex,x,y,z,slope),b=strata(hex,x,y,z,slope);
   assert.equal(a,b,'strata deterministic');
   assert(/^#[0-9a-f]{6}$/.test(a),'strata valid hex: '+hex+' -> '+a);
  }
 for(const bad of ['rgb(1,2,3)','#abc','#1234567','red',undefined,null,42,{}])assert.equal(strata(bad,3,4,5,.7),bad,'strata passes through '+String(bad));
 assert.notEqual(strata('#344944',0,10,0,.9),strata('#344944',0,13,0,.9),'cliff bands vary with height');
})();
for(const seed of OS_SEEDS){
 worldSeed=seed;generateDistrict();reset();overlay('play');resize();
 let firstSalvage=null;
 for(const [cx,cz] of OS_CELLS){
  const c=visit(cx,cz);
  assert(c,'chunk streamed '+seed+' '+cx+','+cz);
  stat.chunks++;stat.zonesSeen.add(c.zone);
  assert.equal(c.zone,oceanZone((cx+.5)*chunkSize,(cz+.5)*chunkSize));
  const eco=c.pack.filter(e=>String(e.oceanId).startsWith('eco/'));
  stat.base+=c.pack.length-eco.length;stat.eco+=eco.length;stat.zoneChunks[c.zone]++;stat.zoneEco[c.zone]+=eco.length;
  assert(Array.isArray(c.structs)&&Array.isArray(c.solids)&&Array.isArray(c.salvage));
  for(const e of c.solids)assert(oceanSolids.includes(e),'chunk solid is in oceanSolids');
  // (b) placement
  for(const st of c.structs){
   if(bottomAt(st.x,st.z)-st.y>3)stat.buriedStructs++;
   stat.structs++;stat.kinds[st.k]=(stat.kinds[st.k]||0)+1;
   assert(OS_KINDS.includes(st.k),'known kind '+st.k);
   assert([st.x,st.y,st.z,st.s,st.ang].every(Number.isFinite),'finite struct '+JSON.stringify(st));
   assert(offshore(st.x,st.z)>8,'structure offshore');
   if(cityLotAt(st.x,st.z,0)){stat.cityHits++;notes.push('city lot '+seed+' '+JSON.stringify([st.k,st.x,st.z]))}
   for(const t of missionSites)if(Math.hypot(t.x-st.x,t.z-st.z)<8){stat.missionHits++;notes.push('mission site '+seed+' '+JSON.stringify([st.k,st.x,st.z]))}
   const top=st.k in OS_TALL?st.y+OS_TALL[st.k]*(st.k==='kelp'||st.k==='glow'||st.k==='pipe'?1:st.s):st.y+st.h+(st.k==='arch'?2:0);
   assert(top<=seaLevel-7,'tall structure too shallow '+seed+' '+JSON.stringify([st.k,st.x,st.y,st.z,st.h,st.s,'top',top.toFixed(1)]));
   if(st.k==='spire'||st.k==='arch')assert(st.y+st.h+(st.k==='arch'?2:0)<=seaLevel-9+1e-9,'spire/arch below surface '+JSON.stringify(st));
  }
  // colliders stay close to a structure of a solid kind
  for(const so of c.solids){
   stat.solids++;
   assert([so.x,so.y,so.z,so.rx,so.ry,so.rz].every(Number.isFinite)&&so.rx>0&&so.ry>0&&so.rz>0,'sane collider');
   const own=c.structs.filter(st=>['spire','arch','wreck','sub','vent'].includes(st.k)&&Math.hypot(st.x-so.x,st.z-so.z)<=7*st.s&&so.y-so.ry>=st.y-2*st.s-.6&&so.y+so.ry<=st.y+st.h+3*st.s);
   if(!own.length){stat.colliderFar++;notes.push('stray collider '+seed+' '+JSON.stringify(so))}
  }
  // (c) spawn and salvage points are free
  for(const e of eco){stat.enemies++;if(blocked(e.x,e.z,.3,e.y)){stat.enemiesBlocked++;notes.push('enemy in collider/terrain '+seed+' '+e.oceanId)}}
  for(const f of c.salvage){
   stat.salvage++;
   assert.equal(f.kind,'salvage');assert.equal(f.label,'Sunken locker');assert([0,1,2].includes(f.variant));
   if(blocked(f.x,f.z,0,f.y)){stat.salvageBlocked++;notes.push('salvage inside collider '+seed+' '+f.id)}
   // Reachable means a diver can hover within interaction range (near(f,2.5)) of the locker.
   let reach=false;
   for(let a=0;a<12&&!reach;a++)for(const [rr,dy] of [[2,0],[1.4,1.4],[0,2.2]])if(!blocked(f.x+Math.cos(a*.5236)*rr,f.z+Math.sin(a*.5236)*rr,.52,f.y+dy))reach=true;
   if(reach)stat.salvageReachable++;else notes.push('salvage unreachable '+seed+' '+f.id);
   if(f.y<bottomAt(f.x,f.z)+.2){stat.salvageBuried++;notes.push('salvage below seabed '+seed+' '+f.id+' y '+f.y.toFixed(1)+' floor '+bottomAt(f.x,f.z).toFixed(1))}
   if(!firstSalvage)firstSalvage={cx,cz,id:f.id};
  }
  // (f) spire collider
  for(const st of c.structs)if(st.k==='spire'){
   stat.spires++;
   const mid=st.y+st.h*.5;
   if(blocked(st.x,st.z,0,mid))stat.spireInside++;
   const keep=oceanSolids;
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const ox=st.x+dx*(2.2*st.s+3),oz=st.z+dz*(2.2*st.s+3),withSolids=blocked(ox,oz,.3,mid);
    oceanSolids=[];const without=blocked(ox,oz,.3,mid);oceanSolids=keep;
    assert.equal(withSolids,without,'spire collider does not reach 3 units outside '+seed+' '+JSON.stringify(st));
    if(!withSolids)stat.spireOutsideFree++;
    stat.spireOutside++;
   }
  }
  for(const st of c.structs)if((drawSample[st.k]??=[]).length<4)drawSample[st.k].push(st);
 }
 // (d) salvage collection: one locker per seed
 if(firstSalvage){
  const {cx,cz,id}=firstSalvage;
  visit(cx,cz);
  const live=oceanFinds.find(o=>o.id===id);
  assert(live,'salvage is listed in oceanFinds');
  Object.assign(p,{x:live.x+1.2,y:live.y,z:live.z});
  assert(near(live,2.5));
  const v=live.variant%3,pearls0=pearls,stock0=[...forge.stock],xp0=xp,rep0=legacy.rep[1];
  assert(!oceanHistory.has(live.id));
  assert.equal(target(),live.id,'target() offers the locker');
  interact();
  assert.equal(pearls,pearls0+1+v,'pearls paid');
  assert.equal(forge.stock[0],stock0[0]+2+v,'brass paid');
  assert.equal(forge.stock[1],stock0[1]+(v>=1?1:0),'opal paid');
  assert.equal(forge.stock[2],stock0[2]+(v===2?1:0),'sunstone paid');
  assert.equal(xp,Math.min(levelThresholds.at(-1),xp0+16+v*6),'xp paid');
  assert.equal(legacy.rep[1],rep0+1,'reputation paid');
  assert(oceanHistory.has(live.id),'recorded in oceanHistory');
  assert(!oceanFinds.some(o=>o.id===live.id),'removed from oceanFinds');
  assert.notEqual(target(),live.id);
  interact();recoverOceanFind(live);
  assert.equal(pearls,pearls0+1+v,'a locker pays only once');
  assert.equal(forge.stock[0],stock0[0]+2+v);
  // survives a save round trip and a re-stream
  const data=JSON.parse(JSON.stringify(saveCampaign()));
  assert(data.oceanHistory.includes(live.id),'saved');
  oceanHistory.clear();oceanFinds=[];oceanChunks.clear();
  loadCampaign(data);
  assert(oceanHistory.has(live.id),'loaded');
  visit(cx,cz);
  assert(!oceanFinds.some(o=>o.id===live.id),'stays collected after reload');
  assert(oceanChunks.get(cx+','+cz).salvage.some(o=>o.id===live.id),'still generated, just filtered');
  stat.collected++;
 }
}
// (a) draw every kind: near/far camera, balanced+still and fast+motion
{
 const counts={polygon:0,mesh:0,tower:0,branch:0,box:0};
 // Emissive accents: mesh passes its material as arg 10, branch as arg 7.
 const lightArg={mesh:9,branch:6};let lights=0;
 const wrap=name=>{const orig=globalThis[name];globalThis[name]=function(...a){counts[name]++;if(name in lightArg&&a[lightArg[name]]===surface.light)lights++;return orig.apply(this,a)};return ()=>{globalThis[name]=orig}};
 const undo=Object.keys(counts).map(wrap);
 const savedCam={...cam},savedView=[yawSin,yawCos,pitchSin,pitchCos,width,height,focal];
 const savedEconomy=economy;economy=false;
 yawSin=0;yawCos=1;pitchSin=0;pitchCos=1;width=1280;height=720;focal=700;
 const prims={};
 for(const k of OS_KINDS){
  assert((drawSample[k]||[]).length>0,'structure kind never generated: '+k);
  for(const st of drawSample[k])for(const dist of [10,55])for(const [quality,motion] of [['balanced',false],['fast',true]]){
   preferences.quality=quality;preferences.motion=motion;
   Object.assign(cam,{x:st.x,y:st.y+4,z:st.z-dist});
   for(const key in counts)counts[key]=0;lights=0;
   drawStruct(st);
   const total=counts.polygon+counts.mesh+counts.tower+counts.branch+counts.box,calls=counts.mesh+counts.tower+counts.branch+counts.box;
   // Every kind reads by its own lights in the dark: a set of accents near, a couple of cheap points far.
   const isFar=dist>38||quality==='fast';
   assert(lights>=(isFar?OS_LIGHT_FAR[k]:OS_LIGHT_NEAR[k]),'emissive accents '+k+(isFar?' far ':' near ')+lights);
   assert(calls<=(isFar?OS_CALLS_FAR[k]+2:Math.floor(OS_CALLS_NEAR[k]*1.4)),'accent budget '+k+(isFar?' far ':' near ')+calls);
   assert(total<1500,'primitive cap '+k+' '+total);
   stat.maxPrims=Math.max(stat.maxPrims,total);stat.drawn++;
   prims[k]=Math.max(prims[k]||0,counts.polygon);
  }
 }
 for(const k of OS_KINDS)assert(prims[k]>0,'drawStruct draws something for '+k);
 // Reduced motion freezes every accent (no blinking or pulsing); with motion on, the lit kinds show some life.
 {
  const rec=[],undoRec=['mesh','branch','tower'].map(name=>{const orig=globalThis[name];globalThis[name]=function(...a){rec.push(name+JSON.stringify(a.slice(0,7)));return orig.apply(this,a)};return ()=>{globalThis[name]=orig}});
  const frame=(st,tm)=>{rec.length=0;time=tm;drawStruct(st);return rec.join('|')};
  const time0=time;preferences.quality='balanced';
  for(const k of OS_KINDS)for(const st of drawSample[k]){
   Object.assign(cam,{x:st.x,y:st.y+4,z:st.z-10});
   preferences.motion=true;assert.equal(frame(st,3),frame(st,17.3),'reduced motion draws '+k+' identically over time');
   preferences.motion=false;if(['spire','arch','wreck','sub','bones','vent','pipe'].includes(k))assert(new Set([3,3.3,3.6,3.9,4.2,4.5,17.3].map(tm=>frame(st,tm))).size>1,k+' accents animate with motion on');
  }
  time=time0;undoRec.forEach(f=>f());
 }
 undo.forEach(f=>f());Object.assign(cam,savedCam);[yawSin,yawCos,pitchSin,pitchCos,width,height,focal]=savedView;economy=savedEconomy;
 preferences.quality='balanced';preferences.motion=false;
 stat.prims=prims;
}
{
 const f={x:10,y:40,z:10,kind:'salvage',variant:0,id:'x'};
 Object.assign(cam,{x:10,y:44,z:-2});
 // The locker carries a beacon lamp above its lid; steady under reduced motion, never more than 8 primitives.
 const got=[],orig=mesh;mesh=function(...a){got.push(a);return orig.apply(this,a)};
 for(const motion of [false,true]){preferences.motion=motion;got.length=0;drawSalvage(f);
  assert(got.some(a=>a[9]===surface.light&&a[1]>=f.y+1),'salvage beacon above the lid');assert(got.length<=7,'salvage mesh budget '+got.length);}
 preferences.motion=true;got.length=0;time=2;drawSalvage(f);const a0=JSON.stringify(got);got.length=0;time=9.7;drawSalvage(f);assert.equal(JSON.stringify(got),a0,'salvage beacon steady under reduced motion');
 mesh=orig;preferences.motion=false;
 drawSalvage(f);drawSalvage({...f,y:1e5});
}
// (e) zone labels and German
{
 const found={};
 for(let x=-300;x<=700&&Object.keys(found).length<5;x+=24)for(let z=-100;z<=700;z+=24){const k=oceanZone(x,z);assert([0,1,2,3,4].includes(k));if(!(k in found))found[k]=[x,z]}
 for(let k=0;k<5;k++){
  assert(found[k],'zone '+k+' reachable on the chart');
  const [x,z]=found[k];
  assert.equal(zoneLabel(x,z),(k?' · '+zoneNames[k]:'')+(typeof biomeLabel==='function'?biomeLabel(x,z):''));
 }
 assert.equal(zoneNames.length,5);
 preferences.language='de';
 for(let k=1;k<5;k++){
  const de=localize(zoneNames[k]);assert(de&&de!==zoneNames[k],'German zone name for '+zoneNames[k]+' -> '+de);
  assert(!localize(' · '+zoneNames[k]).includes(zoneNames[k]),'label localizes: '+localize(' · '+zoneNames[k]));
 }
 assert.equal(localize('Sunken locker'),'Versunkener Spind');
 assert(localize('Offshore · Ribbon gardens'+zoneLabel(...found[3])).includes('Wrackfeld'));
 preferences.language='en';
 assert.equal(localize('Sunken locker'),'Sunken locker');
}
return {stat:{...stat,zonesSeen:[...stat.zonesSeen].sort()},notes};
})()`,sandbox);
const s=report.stat;
console.log('chunks',s.chunks,'structs',s.structs,'colliders',s.solids,'kinds',JSON.stringify(s.kinds));
console.log('enemies base',s.base,'eco',s.eco,'('+(100*s.eco/s.base).toFixed(1)+'%) eco blocked',s.enemiesBlocked+'/'+s.enemies,'zones',s.zonesSeen.join(','));
console.log('salvage',s.salvage,'reachable',s.salvageReachable,'inside collider',s.salvageBlocked,'below seabed',s.salvageBuried,'| structs >3 units under local floor',s.buriedStructs+'/'+s.structs,'| collected',s.collected);
console.log('spires',s.spires,'inside blocked',s.spireInside,'outside probes',s.spireOutside,'free',s.spireOutsideFree,'| draw calls',s.drawn,'max prims',s.maxPrims);
console.log('polygons per kind',JSON.stringify(s.prims),'zone chunks',s.zoneChunks.join('/'),'zone eco',s.zoneEco.join('/'));
// (a)
for(const k of ['spire','arch','wreck','sub','bones','vent','pipe','kelp','glow'])assert(s.kinds[k]>0,'kind generated '+k);
// (b)
assert.equal(s.cityHits,0,'no structure inside a city lot');
assert.equal(s.missionHits,0,'no structure within 8 units of a mission site');
assert.equal(s.colliderFar,0,'every collider sits at its structure: '+report.notes.filter(n=>n.startsWith('stray')).slice(0,3).join(' | '));
// (c)
assert(s.enemies>50,'enough eco enemies sampled');
assert(s.enemiesBlocked<=s.enemies*.03,'eco enemies not spawned inside colliders: '+s.enemiesBlocked+'/'+s.enemies);
assert(s.salvage>=6,'enough lockers sampled');
assert(s.salvageReachable>=s.salvage*.75,'most lockers can be approached: '+s.salvageReachable+'/'+s.salvage);
assert.equal(s.salvageReachable,s.salvage,'every locker can be approached: '+report.notes.filter(n=>n.startsWith('salvage unreach')||n.startsWith('salvage below')).slice(0,4).join(' | '));
assert.equal(s.salvageBuried,0,'no locker below the seabed');
// (d)
assert(s.collected>=4,'salvage collected in several seeds');
// (f)
assert(s.spires>20&&s.spireInside===s.spires,'blocked() true inside every spire collider');
assert(s.spireOutsideFree>s.spireOutside*.5,'blocked() false outside spires');
// (e)
assert.equal(s.zonesSeen.join(','),'0,1,2,3,4','all zones seen in the grid');
// (h)
const ratio=s.eco/s.base;
assert(ratio>=.10&&ratio<=.55,'eco enemies +10%..+55% of base, got '+(ratio*100).toFixed(1)+'%');
assert(s.zoneChunks[1]>=10&&s.zoneChunks[0]>=10,'enough zone 0 and zone 1 chunks');
assert(s.zoneEco[1]/s.zoneChunks[1]>s.zoneEco[0]/s.zoneChunks[0],'hunting grounds hold more eco enemies than open water');
console.log('Passed ocean structures: kinds, placement, colliders, salvage, zones, strata and enemy budget over 6 seeds');
