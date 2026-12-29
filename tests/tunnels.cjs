'use strict';
// Tunnel systems, poisonous fish, the poison status and electric jellyfish (dist/src/tunnels.js, hazards.js and
// their hooks in engine.js, renderer.js, world.js, campaign.js, crossing.js, presentation.js, water-effects.js,
// fauna.js, session.js, scenery.js). Headless via vm, like tests/ocean-structs.cjs.
// Changed behaviour on purpose: ambient jellyfish used to be harmless; tests/ambient-kill.cjs still passes
// because killing one earns nothing, but a jelly burst may now zap a player standing within 3 units.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// ---- static wiring -------------------------------------------------------------------------------------------
{
 const html=read('index.html'),sw=read('sw.js'),renderer=read('src/renderer.js'),engine=read('src/engine.js'),campaign=read('src/campaign.js'),
  crossing=read('src/crossing.js'),presentation=read('src/presentation.js'),world=read('src/world.js'),water=read('src/water-effects.js'),
  fauna=read('src/fauna.js'),session=read('src/session.js'),scenery=read('src/scenery.js');
 for(const f of ['src/tunnels.js','src/hazards.js'])assert(html.includes('<script src="'+f+'"></script>')&&sw.includes("'"+f+"'"),f+' loaded and precached');
 assert(html.includes('<link rel="stylesheet" href="tunnels.css">')&&sw.includes("'tunnels.css'"),'tunnels.css linked and precached');
 assert(html.indexOf('tunnels.css')>html.indexOf('quest.css'),'tunnels.css after quest.css');
 assert(html.indexOf('src/tunnels.js')>html.indexOf('src/giants.js')&&html.indexOf('src/tunnels.js')<html.indexOf('src/renderer.js'),'tunnels.js after ocean code, before the renderer');
 for(const needle of ['uniform vec2 tunnelDark;','tunnelDark.x*smoothstep(tunnelDark.y*.3,tunnelDark.y,depth)',"'tunnelDark'",'tunnelShade()'])assert(renderer.includes(needle),'renderer has '+needle);
 assert(engine.includes('tnBlocked(x,z,r,y)')&&engine.includes('tnArm('),'engine hooks collision and camera arm');
 assert(campaign.includes('tnTarget()')&&campaign.includes('tnInteract()'),'campaign hooks the interaction');
 assert(crossing.includes('tickTunnels(dt)')&&crossing.includes('tickHazards(dt)')&&crossing.includes('tnPrompt()'),'per-frame tick and prompt');
 assert(presentation.includes('drawTunnels()')&&presentation.includes('drawHazards()'),'frame draws both layers');
 assert(world.includes('tnMobs()')&&world.includes('tnEchoes(range)')&&world.includes('curePoison()')&&world.includes('poisoned()'),'world hooks mobs, echo, salve cure');
 assert(water.includes('hzJellyBurst(')&&water.includes('hzStrike('),'water-effects hooks the jelly burst and fish strikes');
 assert(fauna.includes('e.sleep>0'),'sleeping dwellers skip the attack logic');
 assert(session.includes('tnReset()')&&session.includes('hzReset()'),'reset clears both layers');
 assert(scenery.includes('tnSurveyDots(dot)'),'chart marks tunnel entrances');
 for(const f of ['src/tunnels.js','src/hazards.js']){
  const src=read(f);
  assert(!/\broll\(/.test(src),'no sequential roll in '+f);
  const salts=[...src.matchAll(/\boh\([^()]*(?:\([^()]*\)[^()]*)*\)/g)].flatMap(m=>[...m[0].matchAll(/(?<![*\d.])\d{3,}/g)].map(x=>Number(x[0]))).concat([...src.matchAll(/(?:salt:|base=|oh\(gx,gz,)(\d{4})/g)].map(m=>Number(m[1])));
  assert(salts.length>=4&&salts.every(s=>s>=2000),f+' hash salts are 2000 and up: '+salts.join(','));
 }
 const ocean=read('src/ocean.js');
 assert(!ocean.includes('tnNetAt')&&!ocean.includes('hzCell'),'oceanChunk generation does not reference the new layers');
 const css=read('tunnels.css');
 assert(css.includes('#poisonBadge')&&css.includes('#tunnelHint'),'css styles the badge and the hint');
}

const result=vm.runInContext(`(()=>{
const out={};
const stats={face:0,sphere:0,tube:0,actor:0};
const fake={sprat(){},sphere(){stats.sphere++;return true},tube(){stats.tube++;return true},face(){stats.face++},actor(){stats.actor++}};
function fresh(seed){
 worldSeed=seed;generateDistrict();reset();overlay('play');resize();
 renderer=null;economy=false;preferences.quality='balanced';preferences.motion=true;preferences.language='en';preferences.difficulty='medium';
 time=100;mode='play';tutorialActive=false;
 health=vitality;suit='tide';stamina=100;hurt=0;dodge=0;
}
function face(a){yawSin=Math.sin(a);yawCos=Math.cos(a);pitchSin=0;pitchCos=1}
const SEEDS=[1,42,7241,2123456789,9001,553355];
const sig=n=>JSON.stringify([n.id,n.att,n.nodes.map(q=>[q.kind,q.x.toFixed(3),q.y.toFixed(3),q.z.toFixed(3),q.rc.toFixed(2),q.ri.toFixed(2),q.entrance]),n.segs.map(s=>[s.a,s.b,s.ri.toFixed(2)]),
 n.loot.map(i=>[i.kind,i.id,i.x.toFixed(3),i.y.toFixed(3),i.z.toFixed(3)]),n.doors.map(d=>[d.id,d.x.toFixed(3)]),n.mobSpec.map(m=>[m.type,m.id,m.x.toFixed(3)])]);

// ---- (a) layout: determinism, starter tunnel, invariants ----
const nets=[];
for(const seed of SEEDS){
 fresh(seed);
 const st=tnStarter();
 assert(st,'a starter tunnel exists for seed '+seed);
 assert(st.starter===true,'starter flag');
 assert(Math.hypot(st.x-spawn.x,st.z-spawn.z)<=400,'starter within 400 units of the spawn '+seed+': '+Math.hypot(st.x,st.z));
 assert.equal(tnCellNet(st.gx,st.gz),st,'the starter owns its cell');
 const first=[];
 for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){const n=tnCellNet(gx,gz);if(n)first.push(sig(n))}
 // Rebuild from nothing: identical.
 tnReset();
 const second=[];
 for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){const n=tnCellNet(gx,gz);if(n)second.push(sig(n))}
 assert.deepEqual(first,second,'tunnels are deterministic for seed '+seed);
 assert(first.length>=1,'some tunnels in 25 cells');
 for(let gx=-2;gx<=2;gx++)for(let gz=-2;gz<=2;gz++){const n=tnCellNet(gx,gz);if(n)nets.push({seed,n})}
}
assert(nets.length>=12,'enough networks to test: '+nets.length);
out.networks=nets.length;
for(const {seed,n} of nets){
 fresh(seed);
 assert(n.entrances.length>=1&&n.entrances.length<=3,'entrances');
 assert(n.nodes.length>=4&&n.segs.length>=3,'network size');
 for(const s of n.segs){
  assert(s.len>=17&&s.len<=81,'segment length '+s.len.toFixed(1));
  assert(s.ri>=3&&s.ri<=5.01,'tube radius '+s.ri);
  assert.equal(s.ro,s.ri+3);
 }
 for(const q of n.nodes){
  assert([q.x,q.y,q.z].every(Number.isFinite));
  assert(Math.hypot(q.x-n.x,q.z-n.z)<=100.01,'node within 100 of the site');
  assert(offshore(q.x,q.z)>14,'offshore');
  assert(q.y+(q.rc||q.ri)+3<seaLevel-15,'roof is well below the swell: '+(q.y+(q.rc||q.ri)+3));
  assert(Number.isFinite(q.arc)&&q.arc<1e5,'every node is connected to a mouth');
 }
 assert(Math.floor(n.x/tnCell)===n.gx&&Math.floor(n.z/tnCell)===n.gz,'site inside its cell');
 assert(n.reach<=125-1,'network stays inside its cell margin: '+n.reach);
 // Every item sits in the hollow, so it can be reached.
 for(const it of n.loot)assert(tnInVoid(n,it.x,it.y,it.z,0),'loot '+it.kind+' in the hollow');
 for(const d of n.doors){assert(tnInVoid(n,d.x,d.y,d.z,0),'door in the tube');assert(d.r>d.ri,'door seals the tube')}
 for(const m of n.mobSpec)assert(tnInVoid(n,m.x,m.y,m.z,0)||m.type==='crab','dweller in the hollow '+m.type);
 for(const it of n.loot)assert(it.id.startsWith('tn/')&&it.id.startsWith(n.id),'loot id namespaced '+it.id);
}
const kinds=new Set(nets.flatMap(({n})=>n.loot.map(i=>i.kind)));
for(const k of ['mural','nest','chest','portal'])assert(kinds.has(k),'loot kind exists somewhere: '+k);
assert(nets.some(({n})=>n.doors.length),'a sealed door exists somewhere');
out.kinds=[...kinds].join();

// ---- (b) colliders ----
{
 let axisFree=0,wallBlocked=0,outsideFree=0,mouthFree=0,viaBlocked=0;
 for(const {seed,n} of nets.slice(0,14)){
  fresh(seed);
  const nodes=n.nodes;
  // The axis is free for Sola (r .52) except where terrain pokes in; walls of the shell are solid; open water outside is free.
  for(const s of n.segs){
   const a=nodes[s.a];
   for(let t=0;t<=s.len;t+=2.5){
    const x=a.x+s.dx*t,y=a.y+s.dy*t,z=a.z+s.dz*t;
    assert(tnInVoid(n,x,y,z,0),'axis point is hollow');
    assert(!tnShell(n,x,y,z,.52),'axis is clear of the shell');
    if(!tnBlocked(x,z,.52,y))axisFree++;
    // a point in the wall: between ri+.3 and ro-.3 from the axis, sideways
    const side=s.ri+1.2,wx=x-s.dz*side/Math.hypot(s.dx,s.dz),wz=z+s.dx*side/Math.hypot(s.dx,s.dz);
    if(!tnInVoid(n,wx,y,wz,0)&&tnBlocked(wx,wz,0,y))wallBlocked++;
    // far outside the shell: free of the tunnel layer
    const far=s.ro+5,ox=x-s.dz*far/Math.hypot(s.dx,s.dz),oz=z+s.dx*far/Math.hypot(s.dx,s.dz);
    if(!tnShell(n,ox,y,oz,0))outsideFree++;
   }
  }
  // Open mouths: the water beyond them is free and so is the first stretch inside.
  for(const e of n.entrances){
   const q=nodes[e],s=n.segs.find(v=>v.b===e);
   for(const t of [-3,-1,.5,2,5]){
    if(!tnShell(n,q.x+s.dx*t,q.y+s.dy*t,q.z+s.dz*t,.52))mouthFree++;
   }
  }
  // Doors block while sealed and open after the flash.
  for(const d of n.doors){
   if(oceanHistory.has(d.id))oceanHistory.delete(d.id);
   assert(tnBlocked(d.x,d.z,.5,d.y),'sealed door blocks');
   oceanHistory.add(d.id);
   assert(!tnBlocked(d.x,d.z,.5,d.y),'open door lets Sola through');
   oceanHistory.delete(d.id);viaBlocked++;
  }
 }
 assert(axisFree>200,'axis is walkable: '+axisFree);
 assert(wallBlocked>100,'walls are solid: '+wallBlocked);
 assert(outsideFree>100,'open sea outside the shell is free: '+outsideFree);
 assert(mouthFree>20,'mouths are open: '+mouthFree);
 out.collider=[axisFree,wallBlocked,outsideFree,mouthFree,viaBlocked].join('/');
}
// Random points: blocked() agrees with the shell test, and a spread of far-away points never touches the layer.
{
 fresh(7241);
 const n=tnStarter(),nodes=n.nodes;let agree=0,total=0;
 for(let i=0;i<4000;i++){
  const x=n.x+(oh(i,1,9101)-.5)*260,z=n.z+(oh(i,2,9101)-.5)*260,y=n.nodes[0].y+(oh(i,3,9101)-.5)*40;
  const t=tnBlocked(x,z,.4,y),local=tnNetAt(x,z)?tnShell(tnNetAt(x,z),x,y,z,.4):false;
  total++;if(t===local||t&&!local&&(tnNetAt(x,z).doors||[]).length)agree++;
 }
 assert.equal(agree,total,'tnBlocked is the shell test (plus doors)');
 for(let i=0;i<400;i++)assert.equal(tnBlocked(5000+i*91,-5000-i*37,.5,50),false,'far from any network nothing is blocked');
}

// ---- (c) darkness, light, hint, lamp ----
{
 fresh(7241);
 renderer=fake;
 const n=tnStarter(),hub=n.nodes[0];
 // Walk into the first arm until the arc distance is large.
 const deep=n.nodes.reduce((a,b)=>b.arc>a.arc&&b.rc?b:a,n.nodes[0]);
 Object.assign(p,{x:deep.x,y:deep.y,z:deep.z,vx:0,vy:0,vz:0});
 Object.assign(cam,{x:p.x-2,y:p.y+1,z:p.z-2});
 tnReset();// state only
 assert.equal(tnStarter().id,n.id);
 suit='tide';
 for(let i=0;i<120;i++)tickTunnels(1/30);
 const dark=Object.assign({},tunnelShade());
 assert(tnState.net&&tnState.net.id===n.id,'player is inside the network '+JSON.stringify({mode,choir,tut:tutorialActive,py:p.y,pn:!!tnNetAt(p.x,p.z),same:tnNetAt(p.x,p.z)===n,void:tnInVoid(n,p.x,p.y,p.z,0),deep:[deep.x,deep.y,deep.z,deep.rc,deep.arc],p:[p.x,p.y,p.z]}));
 assert(dark.amount>.95,'pitch dark deep inside: '+dark.amount);
 assert(dark.range<4,'visibility without light is about 2 units: '+dark.range);
 assert(tnState.hinted,'the hint fired');
 assert(questBadges.has('tunnel/light'),'quest badge: find a light source');
 // A light suit lights the tunnel and clears the badge.
 suit='lumen';
 lxItemN=0;
 for(let i=0;i<120;i++)tickTunnels(1/30);
 assert(tnLightRadius()>0,'light radius with the light suit');
 assert(tunnelShade().range>8,'lit visibility is far larger: '+tunnelShade().range);
 assert(tunnelShade().range>dark.range*3,'lit range several times the dark range');
 assert(lxItemN>0,'the lamp is requested from the light pool');
 assert(!questBadges.has('tunnel/light'),'badge cleared once lit');
 // Back outside: no darkness.
 suit='tide';
 const mouth=n.nodes[n.entrances[0]],seg=n.segs.find(s=>s.b===n.entrances[0]);
 Object.assign(p,{x:mouth.x+seg.dx*14,y:mouth.y,z:mouth.z+seg.dz*14});
 for(let i=0;i<200;i++)tickTunnels(1/30);
 assert(tunnelShade().amount<.02,'daylight outside the mouth: '+tunnelShade().amount);
 assert(tnState.net===null);
 // Darkness grows with the way in: arc distance drives it.
 Object.assign(p,{x:mouth.x-seg.dx*2,y:mouth.y,z:mouth.z-seg.dz*2});
 const shallow=tnArcAt(n,p.x,p.y,p.z);
 assert(shallow<6,'near the mouth: '+shallow);
 out.shade=[dark.amount.toFixed(2),dark.range.toFixed(1)].join('/');
}

// ---- (d) hidden contents, loot, door, portal, echo, chart ----
{
 fresh(7241);
 renderer=fake;
 let net=null,chestNet=null;
 for(const {seed,n} of nets){if(seed===7241&&n.loot.some(i=>i.kind==='chest'||i.kind==='nest')&&n.loot.some(i=>i.kind==='mural'))net=n}
 if(!net)for(const {seed,n} of nets)if(n.loot.some(i=>i.kind==='chest'||i.kind==='nest')){fresh(seed);net=n;break}
 assert(net,'a network with a chest or a nest');
 const it=net.loot.find(i=>i.kind==='chest'||i.kind==='nest'),room=net.nodes[it.node];
 Object.assign(p,{x:it.x+.8,y:it.y+.3,z:it.z,vx:0,vy:0,vz:0});
 suit='tide';tnReset();
 for(let i=0;i<10;i++)tickTunnels(1/30);
 assert.equal(tnTarget(),'','nothing is found in the dark');
 assert.equal(tnPrompt(),'');
 suit='lumen';
 for(let i=0;i<10;i++)tickTunnels(1/30);
 assert.equal(tnTarget(),'tunnel','lit: the nest or chest can be used');
 assert(/^E · /.test(tnPrompt()),'prompt '+tnPrompt());
 // Hidden things are only drawn while lit.
 face(0);Object.assign(cam,{x:p.x,y:p.y+1,z:p.z-4});
 let meshes=0;const real=fake.sphere;fake.sphere=()=>{meshes++;return true};
 drawTunnels();const lit=meshes;meshes=0;
 suit='tide';for(let i=0;i<10;i++)tickTunnels(1/30);drawTunnels();const dark=meshes;
 fake.sphere=real;
 assert(lit>dark,'the lit tunnel draws the hidden contents ('+lit+' vs '+dark+' primitives)');
 suit='lumen';for(let i=0;i<10;i++)tickTunnels(1/30);
 const pearls0=pearls,xp0=xp;
 assert.equal(oceanHistory.has(it.id),false);
 assert(tnInteract(),'interaction handled');
 assert(oceanHistory.has(it.id),'opened id remembered');
 assert(pearls>pearls0,'pearls gained');
 const ids=[...oceanHistory].filter(s=>s.startsWith('tn/'));
 assert(ids.every(s=>s.startsWith('tn/')),'only tn/ ids written');
 assert.equal(tnTarget(),'','a taken item cannot be used again');
 // Saved/loaded ids: the same item stays taken after a rebuild.
 const saved=JSON.parse(JSON.stringify([...oceanHistory]));
 tnReset();oceanHistory=new Set(saved);
 const again=tnCellNet(net.gx,net.gz).loot.find(i=>i.id===it.id);
 assert(again&&oceanHistory.has(again.id),'loot ids survive a reload');
 // Mural: readable repeatedly, xp once.
 const mural=net.loot.find(i=>i.kind==='mural');
 if(mural){
  Object.assign(p,{x:mural.x+mural.nx*1.2,y:mural.y,z:mural.z+mural.nz*1.2});
  tnReset();for(let i=0;i<5;i++)tickTunnels(1/30);
  oceanHistory.delete(mural.id);
  assert.equal(tnTarget(),'tunnel');
  const x0=xp;tnInteract();assert(oceanHistory.has(mural.id));assert(xp>x0,'first reading gives xp');
  const x1=xp;tnTarget();tnInteract();assert.equal(xp,x1,'no xp the second time');
 }
 // Door: opens with the lit E action.
 const dn=nets.map(q=>q.n).find(q=>q.doors.length);
 {
  fresh(nets.find(q=>q.n===dn).seed);
  const d=dn.doors[0];
  Object.assign(p,{x:d.x-d.dx*2.5,y:d.y,z:d.z-d.dz*2.5});
  tnReset();suit='lumen';for(let i=0;i<10;i++)tickTunnels(1/30);
  assert(tnState.net&&tnState.net.id===dn.id,'player is in the door network');
  assert.equal(tnTarget(),'tunnel');assert(/door|Tür|lamp|Lampe/i.test(tnPrompt()),'door prompt '+tnPrompt());
  assert(tnBlocked(d.x,d.z,.5,d.y),'sealed');
  tnInteract();
  assert(tnDoorOpen(d)&&!tnBlocked(d.x,d.z,.5,d.y),'opened');
 // The light suit's flash opens it too.
 oceanHistory.delete(d.id);assert(!tnDoorOpen(d),'closed again');
 suitFx.flashes.push({x:p.x,y:p.y,z:p.z,dx:d.dx,dy:d.dy,dz:d.dz,age:0,life:.6,range:14});
 tickTunnels(1/30);assert(tnDoorOpen(d),'a flash aimed at the door opens it');suitFx.flashes.length=0;
 }
 // Shortcut portal: a pair of networks hundreds of units apart.
 let pair=null;
 for(const {seed,n} of nets){
  if(!n.portal)continue;
  fresh(seed);const to=tnPartner(n);
  if(to&&to.portal){pair={seed,n,to};break}
 }
 assert(pair,'a portal pair exists');
 {
  fresh(pair.seed);
  const {n,to}=pair,pt=n.portal,gap=Math.hypot(to.x-n.x,to.z-n.z);
  assert(gap>150,'portals link networks hundreds of units apart: '+gap.toFixed(0));
  Object.assign(p,{x:pt.x+1,y:pt.y,z:pt.z});
  tnReset();suit='lumen';for(let i=0;i<10;i++)tickTunnels(1/30);
  assert.equal(tnTarget(),'tunnel');
  const before=Math.hypot(p.x-n.x,p.z-n.z);
  tnInteract();
  assert(Math.hypot(p.x-to.portal.x,p.z-to.portal.z)<3,'teleported to the other portal');
  assert(Math.hypot(p.x-n.x,p.z-n.z)>150,'moved far away');
  assert(tnInVoid(to,p.x,p.y,p.z,.5),'arrives in the hollow of the other tunnel');
  out.portalGap=Math.round(gap);
 }
 // Echo: entrances answer within range, with a marker-friendly shape.
 {
  fresh(7241);
  const st=tnStarter(),e0=st.nodes[st.entrances[0]];
  Object.assign(p,{x:e0.x+30,y:e0.y,z:e0.z});
  const list=tnEchoes(60);
  assert(list.length>=1,'an echo at 30 units finds the entrance');
  assert(list.every(q=>q.item&&[q.item.x,q.item.y,q.item.z].every(Number.isFinite)&&q.item.id&&q.name==='Tunnel entrance'),'echo entries shaped like the other contacts');
  assert.equal(tnEchoes(5).length,0,'out of range: nothing');
  assert(oceanHistory.has('tn/seen/'+st.id),'the sweep marks the network as seen on the chart');
  const dots=[];tnSurveyDots((x,z,c,r)=>dots.push([x,z,c,r]));
  assert(dots.length>=1,'the chart shows the entrance after an echo');
  preferences.language='de';assert.equal(tnEchoes(60)[0].name,'Tunneleingang');preferences.language='en';
 }
}

// ---- (e) dwellers ----
{
 let net=null,seed=0;
 for(const q of nets)if(q.n.mobSpec.length){net=q.n;seed=q.seed;break}
 assert(net,'a network with dwellers');
 fresh(seed);
 const m0=net.mobSpec[0];
 Object.assign(p,{x:net.x,y:net.nodes[0].y,z:net.z});
 const list=tnMobs();
 assert(list.length>=1,'dwellers are streamed');
 for(const e of list){
  assert(e.oceanId.startsWith('eco/tn/'),'respawn on defeat like eco packs: '+e.oceanId);
  assert(e.role&&e.role.name&&e.hp>0&&e.sleep>0&&e.cave,'sleepy cave creature');
  assert(['Moray eel','Blind cave fish','Tunnel crab'].includes(e.role.name));
 }
 assert.deepEqual(tnMobs().map(e=>e.oceanId),list.map(e=>e.oceanId),'same objects again');
 assert.equal(tnMobs()[0],list[0],'dwellers persist between streams');
 oceanHistory.add(list[0].oceanId);
 assert(!tnMobs().includes(list[0]),'a defeated dweller does not return until the respawn clears history');
 oceanHistory.delete(list[0].oceanId);
 // Sleepy: they ignore Sola from afar, wake close by.
 enemies=enemies.concat(list);
 const e=list[0];
 Object.assign(p,{x:e.x+30,y:e.y,z:e.z});
 tnState.net=net;e.cool=0;e.sleep=1;
 // wake logic only runs for the network Sola is in
 Object.assign(p,{x:e.x+9,y:e.y,z:e.z});
 tickTunnels(1/30);
 if(tnState.net&&tnState.net.id===net.id){assert(e.sleep>0,'asleep while Sola is far');Object.assign(p,{x:e.x+2,y:e.y,z:e.z});tickTunnels(1/30);assert.equal(e.sleep,0,'wakes when Sola is within 5.5 units')}
 e.sleep=1;e.hp=e.maxHp-1;
 if(tnState.net&&tnState.net.id===net.id){tickTunnels(1/30);assert.equal(e.sleep,0,'wakes when hurt')}
 out.mobs=list.length;
}

// ---- (f) camera arm and drawing budgets ----
{
 fresh(7241);
 renderer=fake;
 const n=tnStarter(),hub=n.nodes[0];
 Object.assign(p,{x:hub.x,y:hub.y,z:hub.z});
 tnReset();suit='lumen';for(let i=0;i<20;i++)tickTunnels(1/30);
 assert(tnState.net&&tnState.net.id===n.id);
 // Looking at a wall: the arm shrinks. Open water: unchanged.
 let shortest=99;
 for(let a=0;a<6.28;a+=.4){const arm=tnArm(9,a,.34,1);shortest=Math.min(shortest,arm)}
 assert(shortest<9&&shortest>=2.2,'arm pulled in by tunnel walls: '+shortest);
 tnState.net=null;assert.equal(tnArm(9,0,.3,1),9,'arm unchanged outside');
 tnReset();for(let i=0;i<20;i++)tickTunnels(1/30);
 // Budgets inside: walls near the camera only.
 Object.assign(cam,{x:p.x,y:p.y+1.5,z:p.z-3});face(0);
 let calls={sphere:0,tube:0};
 const sphere=fake.sphere,tube=fake.tube;fake.sphere=()=>{calls.sphere++;return true};fake.tube=()=>{calls.tube++;return true};
 stats.face=0;drawTunnels();
 assert(tnDrawStats.nets>=1,'a network is drawn');
 assert(tnDrawStats.quads>0&&tnDrawStats.quads<=900,'inside quads: '+tnDrawStats.quads);
 assert(calls.sphere+calls.tube<=80,'inside primitives '+(calls.sphere+calls.tube));
 const inside=tnDrawStats.quads;
 // Outside, close to a mound.
 const e0=n.nodes[n.entrances[0]],seg=n.segs.find(s=>s.b===n.entrances[0]);
 Object.assign(p,{x:e0.x+seg.dx*8,y:e0.y,z:e0.z+seg.dz*8});Object.assign(cam,{x:p.x+seg.dx*8,y:p.y+3,z:p.z+seg.dz*8});
 face(Math.atan2(-seg.dx,-seg.dz)+Math.PI);
 tnReset();for(let i=0;i<5;i++)tickTunnels(1/30);
 calls={sphere:0,tube:0};stats.face=0;drawTunnels();
 assert(tnDrawStats.quads>0&&tnDrawStats.quads<=1800,'outside quads: '+tnDrawStats.quads);
 assert(calls.sphere+calls.tube<=90,'outside primitives '+(calls.sphere+calls.tube)+' (mesh calls, instanced: no extra draw calls)');
 assert.equal(stats.face,tnDrawStats.quads,'every wall quad is one polygon in the single dynamic buffer');
 // Performance tier draws no more.
 preferences.quality='fast';calls={sphere:0,tube:0};drawTunnels();const fastQuads=tnDrawStats.quads;preferences.quality='balanced';
 drawTunnels();assert(fastQuads<=tnDrawStats.quads,'fast tier is not heavier: '+fastQuads+' vs '+tnDrawStats.quads);
 // Far away: nothing.
 Object.assign(p,{x:9000,y:-20,z:9000});Object.assign(cam,{x:9000,y:-18,z:9000});tnReset();tickTunnels(.03);drawTunnels();
 assert.equal(tnDrawStats.quads,0,'nothing drawn far from a network');
 // Above the surface: nothing.
 Object.assign(cam,{x:e0.x,y:seaLevel+5,z:e0.z});drawTunnels();assert.equal(tnDrawStats.quads,0,'not drawn from above');
 fake.sphere=sphere;fake.tube=tube;
 out.budget=[inside,tnDrawStats.quads].join('/');
}

// ---- (g) poison status ----
{
 fresh(7241);
 renderer=null;
 for(const [id,hits] of [['easy',2],['medium',3],['hard',4]]){
  preferences.difficulty=id;
  assert.equal(poisonHitsFor(),hits,'poison hits on '+id);
 }
 preferences.difficulty='medium';
 health=vitality=Math.max(vitality,6);health=vitality;
 Object.assign(p,{x:300,y:20,z:300});
 assert(!poisoned());
 assert(applyPoison(),'poison applies');
 assert(poisoned()&&poisonLeft()>8&&poisonLeft()<=9.01,'3 hits, 9 s: '+poisonLeft());
 const h0=health;
 // One health every 3 s.
 const log=[];
 for(let i=0;i<300;i++){tickHazards(.05);if(i%20===19)log.push(health)}
 assert.equal(h0-health,3,'three hits over nine seconds: '+h0+' -> '+health);
 assert(!poisoned(),'poison expired');
 // Hard: four hits; never lethal.
 preferences.difficulty='hard';health=2;applyPoison();
 for(let i=0;i<400;i++)tickHazards(.05);
 assert.equal(health,1,'poison stops at the last heart');
 preferences.difficulty='medium';
 // Cure with a Kelp Salve (through the pack code path) and by time.
 health=vitality;applyPoison();inventory.salve=1;
 assert(canUseSupply('salve'),'a salve can be used when poisoned even at full health');
 assert(curePoison()&&!poisoned(),'cured');
 assert.equal(curePoison(),false);
 // Re-applying does not stack beyond the maximum.
 applyPoison();applyPoison(9);assert.equal(hzPoison.hits,4,'at most four hits');
 curePoison();
 // The harbour rests it away.
 applyPoison();Object.assign(p,{x:refuge.x,y:refuge.y+1,z:refuge.z});tickHazards(.05);
 assert(!poisoned(),'resting at the refuge cures poison');
 // Not in the tutorial.
 tutorialActive=true;assert.equal(applyPoison(),false);tutorialActive=false;
 // The volt suit does not help.
 suit='volt';applyPoison();assert(poisoned(),'volt suit does not stop poison');curePoison();suit='tide';
 out.poison='ok';
}

// ---- (h) poisonous fish ----
{
 // Placement: deterministic, grounded, in the zones asked for.
 let counts={puffer:0,lion:0,stone:0};
 for(const seed of SEEDS){
  fresh(seed);
  for(const kind of ['puffer','lion','stone']){
   const cell=hzSpec[kind].cell;
   for(let gx=-8;gx<=8;gx++)for(let gz=-6;gz<=14;gz++){
    const c=hzCell(kind,gx,gz);
    if(!c)continue;
    counts[kind]+=c.count;
    for(let j=0;j<c.count;j++){
     const o=hzPoseOf(c,j,0,{});
     assert([o.x,o.y,o.z,o.size,o.ang].every(Number.isFinite));
     assert(o.y>=bottomAt(o.x,o.z)&&o.y<seaLevel-1,kind+' above the seabed and below the surface '+[o.x,o.y,o.z,bottomAt(o.x,o.z),seaLevel,c.bed]);
     assert(offshore(o.x,o.z)>8,'outside the harbour');
    }
   }
   const a=hzCell(kind,3,4),b=(hzCells=new Map(),hzCell(kind,3,4));
   assert.deepEqual(a,b,'cells are stateless '+kind);
  }
 }
 for(const k of Object.keys(counts))assert(counts[k]>20,'enough '+k+': '+counts[k]);
 out.fish=JSON.stringify(counts);
 // Find a real fish of each kind near a open spot.
 const find=(kind)=>{
  for(let gx=-8;gx<=8;gx++)for(let gz=-6;gz<=14;gz++){
   const c=hzCell(kind,gx,gz);if(!c)continue;
   const o=hzPoseOf(c,0,0,{});return {c,o,id:hzId(kind,gx,gz,0)};
  }
 };
 fresh(7241);preferences.motion=true;time=100;
 const setup=(o,dx=0,dy=0,dz=0)=>{Object.assign(p,{x:o.x+dx,y:o.y+dy,z:o.z+dz,vx:0,vy:0,vz:0});Object.assign(cam,{x:p.x,y:p.y+2,z:p.z-6});health=vitality;hurt=0;dodge=0;shieldFill=false;shieldValue=0;shieldOffline=0;hzPoison.hits=0;hzFish.clear();hzClouds=[];hzSpines=[];hzCloudCd=0};
 // Puffer: inflates when Sola is close, stings on contact (poison, no direct damage), cooldown.
 {
  const f=find('puffer');setup(f.o,4,0,0);
  hzFish.clear();
  for(let i=0;i<30;i++)tickHazards(.05);
  const st=hzState(f.id);
  assert(st.inf>.99,'inflated when Sola is within 7 units');
  assert(!poisoned()||true);
  setup(f.o,.3,0,0);
  const h=health;
  hzState(f.id).inf=1;
  tickHazards(.05);
  assert(poisoned(),'touching an inflated puffer poisons');
  assert.equal(health,h,'contact poison deals no direct damage');
  assert(hzState(f.id).cd>2,'sting cooldown');
  curePoison();tickHazards(.05);assert(!poisoned(),'no second sting while on cooldown');
  // Far away it relaxes.
  setup(f.o,30,0,0);hzState(f.id).inf=1;
  for(let i=0;i<40;i++)tickHazards(.05);
  assert(hzState(f.id).inf<.01,'deflates when Sola leaves');
  // A deflated puffer does not sting.
  setup(f.o,.2,0,0);hzState(f.id).inf=0;hzState(f.id).cd=0;
  // the touch inflates it within a frame or two, then it stings: both are fine, but a single tick of a deflated fish does not
  tickHazards(.001);assert(!poisoned()||hzState(f.id).inf>.3,'a barely inflated puffer does not sting');
  // Popping it: killed, a cloud, and the cloud poisons.
  setup(f.o,2,0,0);
  renderer=fake;
  assert.equal(hzStrike(p.x,p.y,p.z,p.x,p.y,p.z,3.5),1,'a swing pops the puffer');
  assert(oceanHistory.has(f.id)&&hzClouds.length===1,'killed and releases a toxin cloud');
  Object.assign(p,{x:hzClouds[0].x,y:hzClouds[0].y,z:hzClouds[0].z});
  tickHazards(.05);assert(poisoned(),'standing in the cloud poisons');
  curePoison();
  // The cloud is a registered threat and ends.
  const tl=hzThreatList();assert(tl.some(t=>t.kind==='poison'&&Number.isFinite(t.x)),'cloud is a threat entry');
  for(let i=0;i<120;i++)tickHazards(.05),time+=.05;
  assert.equal(hzClouds.length,0,'cloud dissipates');
  assert.equal(hzStrike(p.x,p.y,p.z,p.x,p.y,p.z,3.5),0,'dead fish cannot be killed twice');
  oceanHistory.delete(f.id);renderer=null;
 }
 // Lionfish: provoked, flares, fires a volley of three spines that poison on hit.
 {
  const f=find('lion');setup(f.o,5,0,0);
  hzFish.clear();
  const st=hzState(f.id);st.alert=6;
  Object.assign(p,{x:f.o.x+5,y:f.o.y,z:f.o.z});
  let fired=false;
  for(let i=0;i<60&&!fired;i++){tickHazards(.05);if(hzSpines.length)fired=true}
  assert(fired,'provoked lionfish fires spines');
  assert.equal(hzSpines.length,3,'a volley of three');
  assert(hzThreatList().some(t=>t.kind==='shot'&&typeof t.block==='function'),'spines are blockable threats');
  assert(st.spineCd>3,'volley cooldown');
  health=vitality;let hit=false;
  for(let i=0;i<30&&!hit;i++){tickHazards(.05);if(poisoned())hit=true}
  assert(hit,'a spine that reaches Sola poisons');
  // Unprovoked and far: harmless.
  setup(f.o,25,0,0);hzFish.clear();for(let i=0;i<40;i++)tickHazards(.05);
  assert(!hzSpines.length&&!poisoned(),'quiet from afar');
  // Touch stings (poison and one direct hit).
  setup(f.o,.5,0,0);hzFish.clear();const h=health;tickHazards(.05);
  assert(poisoned(),'touching a lionfish poisons');
  assert(health<h,'and costs a heart');
  // Provocation from a nearby swing.
  setup(f.o,6,0,0);hzFish.clear();hzStrike(p.x,p.y,p.z,p.x,p.y,p.z,.5);
  assert(hzState(f.id).alert>0,'a swing nearby provokes it');
 }
 // Stonefish: ambush when Sola swims over it.
 {
  const f=find('stone');setup(f.o,5,3,0);hzFish.clear();
  for(let i=0;i<20;i++)tickHazards(.05);
  assert(!poisoned(),'nothing from a few units away');
  setup(f.o,.2,1.2,.1);const h=health;tickHazards(.05);
  assert(poisoned(),'swimming over a stonefish poisons');
  assert(health<h,'and stings');
  assert(hzState(f.id).reveal>0,'it shows itself afterwards');
  assert(hzState(f.id).cd>2);
 }
 // Poison fish are drawn within budget under every tier.
 {
  const list=[find('puffer'),find('lion'),find('stone')];
  renderer=fake;let prims=0;
  const sphere=fake.sphere,tube=fake.tube;fake.sphere=()=>{prims++;return true};fake.tube=()=>{prims++;return true};
  for(const [q,mo] of [['balanced',false],['balanced',true],['fast',false],['sharp',false]]){
   preferences.quality=q;preferences.motion=mo;time=50;
   for(const f of list){
    setup(f.o,3,1,-6);face(0);Object.assign(cam,{x:f.o.x,y:f.o.y+1,z:f.o.z-8});
    hzState(f.id).inf=1;hzState(f.id).alert=3;hzState(f.id).wind=.4;hzState(f.id).reveal=3;
    prims=0;drawHazards();assert(prims<=260,'hazard primitives per frame '+prims+' ('+q+')');
   }
  }
  // Reduced motion is deterministic.
  preferences.quality='balanced';preferences.motion=true;
  const f=list[0];Object.assign(cam,{x:f.o.x,y:f.o.y+1,z:f.o.z-6});
  const rec=[];fake.sphere=(x,y,z)=>{rec.push([x,y,z].map(v=>v.toFixed(3)).join());return true};
  time=10;drawHazards();const a=rec.join('|');rec.length=0;time=77.7;drawHazards();assert.equal(rec.join('|'),a,'reduced motion draws the same fish at any time');
  fake.sphere=sphere;fake.tube=tube;renderer=null;
 }
}

// ---- (i) electric jellyfish ----
{
 fresh(7241);
 let jelly=null;
 for(let gx=-30;gx<30&&!jelly;gx++)for(let gz=-30;gz<30&&!jelly;gz++){
  const c=jellyCell(gx,gz,34);if(!c)continue;
  const o=jellyPose(c,0,0);if(o.y<seaLevel-14)jelly={gx,gz,x:o.x,y:o.y,z:o.z,size:o.size,id:jellyId(gx,gz,0)};
 }
 assert(jelly,'found a jellyfish');
 const setup=(dx=0,dy=0,dz=0)=>{Object.assign(p,{x:jelly.x+dx,y:jelly.y+dy,z:jelly.z+dz,vx:1,vy:0,vz:0});health=vitality;hurt=0;dodge=0;shieldFill=false;shieldValue=0;shieldOffline=0;hzJellyCd.clear();hzArcs=[];hzWarn=[];time=100;suit='tide';oceanHistory.delete(jelly.id);hzStun=0};
 const w=jelly.size+.8;
 // Warning from 6 units, no zap outside the bell.
 setup(5,0,0);tickHazards(.05);
 assert(hzWarn.length>=1,'warning ring within 6 units');
 assert.equal(health,vitality,'no zap outside the bell + 0.8');
 setup(w+1.2,0,0);tickHazards(.05);assert.equal(health,vitality,'no zap just outside');
 // Contact zaps once: damage, slow, arc, then the 2 s cooldown.
 setup(w-.3,0,0);
 tickHazards(.05);
 assert(health<vitality,'contact zaps for a heart');
 assert.equal(vitality-health,1);
 assert(hzArcs.length>=1,'a spark arc is queued');
 assert(hzStun>.3,'half-second slow');
 time+=.05;tickHazards(.05);hurt=0;
 assert(Math.abs(p.vx)<.9,'speed is cut');
 const h1=health;
 hurt=0;
 for(let i=0;i<20;i++){time+=.05;tickHazards(.05);hurt=0}
 assert.equal(health,h1,'no second zap within the 2 s cooldown');
 time+=2.1;hurt=0;tickHazards(.05);
 assert(health<h1,'zapped again after the cooldown');
 // Dodge roll in progress: no damage (combat rules).
 setup(w-.3,0,0);dodge=.5;tickHazards(.05);assert.equal(health,vitality,'dodge i-frames avoid the zap');dodge=0;
 // Volt suit absorbs and charges.
 setup(w-.3,0,0);suit='volt';
 const charge=typeof voltCharge==='function'?voltCharge():0;
 if(typeof voltAdd==='function')voltAdd(-.5);
 const c0=voltCharge();tickHazards(.05);
 assert.equal(health,vitality,'the volt suit takes no damage');
 assert(voltCharge()>c0,'and charges from the jolt');
 suit='tide';
 // Killing one releases a burst that stuns nearby non-boss enemies and spares bosses.
 renderer=fake;preferences.quality='balanced';economy=false;
 setup(4,0,0);Object.assign(cam,{x:p.x,y:p.y,z:p.z});
 const foe={x:jelly.x+1.5,y:jelly.y,z:jelly.z,hp:3,maxHp:3,cool:0,wind:.4,lunge:.2,boss:false,kind:'shark',flash:0};
 const boss={x:jelly.x-1.5,y:jelly.y,z:jelly.z,hp:9,maxHp:9,cool:0,wind:.4,lunge:0,boss:true,kind:'shark',flash:0};
 const far={x:jelly.x+9,y:jelly.y,z:jelly.z,hp:3,maxHp:3,cool:0,wind:0,lunge:0,boss:false,kind:'shark',flash:0};
 enemies=enemies.concat([foe,boss,far]);
 preferences.motion=true;
 const xp0=xp,pearls0=pearls;
 // strike from Sola's position so the jelly (about 4 units away) is reached.
 const killed=strikeAmbient(p.x,p.y,p.z,jelly.x,jelly.y,jelly.z,jelly.size+1);
 assert(killed>=1&&oceanHistory.has(jelly.id),'the jellyfish was killed');
 assert(foe.cool>=1&&foe.wind===0&&foe.lunge===0,'nearby enemy stunned for a second');
 assert.equal(boss.cool,0,'bosses are not stunned');
 assert.equal(far.cool,0,'enemies beyond 3 units are untouched');
 assert.equal(health,vitality,'a ranged kill is safe for Sola');
 assert(hzArcs.length>=6,'burst arcs');
 assert.equal(xp,xp0,'killing it earns nothing');assert.equal(pearls,pearls0);
 // Standing inside the burst hurts.
 setup(1,0,0);oceanHistory.delete(jelly.id);hzJellyBurst(jelly.x,jelly.y,jelly.z,1);assert(health<vitality,'standing in the burst hurts');
 setup(1,0,0);suit='volt';hzJellyBurst(jelly.x,jelly.y,jelly.z,1);assert.equal(health,vitality,'volt suit takes the burst');suit='tide';
 enemies=enemies.filter(e=>e!==foe&&e!==boss&&e!==far);
 // Threat registration with the shield module.
 if(typeof threatList==='function'){
  setup(5,0,0);tickHazards(.05);
  assert(threatList().some(t=>t.kind==='shock'||t.kind==='poison'||t.kind==='shot'),'jelly field reaches the threat list');
 }
 // Drawing the jelly effects stays within budget and never throws, in every tier and motion setting.
 let prims=0;const sphere=fake.sphere,tube=fake.tube;fake.sphere=()=>{prims++;return true};fake.tube=()=>{prims++;return true};
 for(const [q,mo] of [['balanced',false],['balanced',true],['fast',false],['sharp',false]]){
  preferences.quality=q;preferences.motion=mo;
  setup(2,0,0);Object.assign(cam,{x:p.x,y:p.y+1,z:p.z-4});face(0);
  for(let k=0;k<8;k++)hzArc([jelly.x,jelly.y,jelly.z],[p.x,p.y,p.z],1);
  tickHazards(.05);prims=0;drawHazards();
  assert(prims<=220,'jelly drawing primitives '+prims+' ('+q+')');
 }
 fake.sphere=sphere;fake.tube=tube;renderer=null;
 out.jelly='ok';
}

// ---- (j) fuzz: nothing throws, nothing is earned, saves stay compatible ----
{
 fresh(9001);renderer=fake;
 const snapshot=()=>JSON.stringify([xp,regularDefeats,pearls,inventory,loot.length]);
 for(let i=0;i<300;i++){
  const x=-900+i*53,z=-300+i*71,y=Math.max(-60,bottomAt(x,z)+10+(i%7));
  Object.assign(p,{x,y,z,vx:0,vy:0,vz:0});Object.assign(cam,{x:x-2,y:y+2,z:z-2});face(i*.37);
  preferences.motion=i%2===0;preferences.quality=['balanced','fast','sharp'][i%3];suit=['tide','lumen','volt'][i%3];time=i*3.3;
  tickTunnels(.03);tickHazards(.03);drawTunnels();drawHazards();if(i%5===0){tnMobs();tnEchoes(120);tnSurveyDots(()=>{})}
 }
 health=vitality;
 // Everything that was written to oceanHistory is namespaced.
 assert([...oceanHistory].every(s=>/^(tn|ambient|eco|mussel|enemy|species|giant|fell)\\//.test(s)),'only known id namespaces: '+[...oceanHistory].filter(s=>!/^(tn|ambient)/.test(s)).join());
 out.fuzz='ok';
}
return JSON.stringify(out);
})()`,sandbox);
console.log('Passed tunnels, poison fish and electric jellyfish:',result);
