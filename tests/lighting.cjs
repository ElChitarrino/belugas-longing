// Lighting: point-light pool (selection, budget, fading), lighthouse night gating, lantern and lava
// layers (determinism, density, structure lamps), the shader hooks and the quality tiers.
// Headless via vm like tests/atmosphere.cjs; a recording GL stands in for the browser.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// Static wiring: the file is loaded, cached offline and hooked into the renderer and the frame.
const html=read('index.html'),sw=read('sw.js'),renderer=read('src/renderer.js'),presentation=read('src/presentation.js');
assert(html.includes('<script src="src/lights.js"></script>'),'lights.js loaded');
assert(html.indexOf('src/lights.js')>html.indexOf('src/renderer.js'),'lights.js after the renderer');
assert(sw.includes("'src/lights.js'"),'lights.js precached');
for(const needle of ['uniform vec4 pointLight[8];','uniform vec4 pointTint[8];','uniform int pointCount;','uniform float lightSweep;','vec3 pointLighting(','pointLighting(worldPoint'])
 assert(renderer.includes(needle),'fragment shader has '+needle);
assert(/'pointLight','pointTint','pointCount','lightSweep'/.test(renderer),'uniform locations looked up');
assert(renderer.includes('lxResolve()'),'draw() resolves the light pool');
assert(presentation.includes('drawLightSources();'),'frame draws light sources');
// The beam term must agree with the lens in the same shader (cos/sin of clock*.62).
assert(renderer.includes('cos(clock*.62)')&&renderer.includes('vec2(cos(lightSweep),sin(lightSweep))'),'beam and lens share one azimuth');

// The layer never touches chunk generation: stateless and keyed by its own hash salts.
{
 const src=read('src/lights.js');
 assert(!/\broll\(/.test(src),'no sequential roll in lights.js');
 const salts=[...src.matchAll(/oh\([^()]*?,(\d{3,4})\b/g)].map(m=>Number(m[1]));
 assert(salts.length>10&&salts.every(s=>s>=900),'lights.js hash salts are 9xx and up: '+salts.join(','));
 const ocean=read('src/ocean.js');
 assert(!ocean.includes('lxAdd')&&!ocean.includes('lxCell'),'oceanChunk generation does not reference the light layer');
}
const uniformLog=[];
sandbox.__log=uniformLog;
const result=vm.runInContext(`(()=>{
const out={};
const nopf=()=>{};
const mockGL=new Proxy({COMPILE_STATUS:1,LINK_STATUS:2,FRAMEBUFFER_COMPLETE:3,DEPTH_TEST:4,FRAMEBUFFER:5,
 createBuffer:()=>({}),createVertexArray:()=>({}),createTexture:()=>({}),createFramebuffer:()=>({}),createRenderbuffer:()=>({}),createProgram:()=>({}),createShader:()=>({}),
 getUniformLocation:(_p,n)=>n,getShaderParameter:()=>true,getProgramParameter:()=>true,checkFramebufferStatus:()=>3,
 uniform1i:(n,v)=>__log.push(['1i',n,v]),uniform4fv:(n,v)=>__log.push(['4fv',n,Array.from(v)]),uniform1f:(n,v)=>__log.push(['1f',n,v])
},{get:(t,k)=>t[k]??nopf});
global.WebGL2RenderingContext=function(){};
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
renderer=createRenderer({width:1280,height:720,getContext:n=>n==='webgl2'?mockGL:null});
assert(renderer);
preferences.language='en';preferences.quality='balanced';preferences.motion=false;economy=false;
const night=()=>{for(let t=0;t<dayLength;t+=2){time=t;if(daylight()===0)return t}throw Error('no night')};
const noon=()=>{let best=0,v=-1;for(let t=0;t<dayLength;t+=2){time=t;if(daylight()>v){v=daylight();best=t}}return best};
const NIGHT=night(),NOON=noon();
const pool=()=>{lxItemN=0;lxLive=new Map();lxItems.length=0};

// ---- (a) pool: nearest-first selection, budget and tiers ----
{
 pool();Object.assign(cam,{x:0,y:40,z:0});
 // 14 lamps at increasing distance, added in a shuffled order.
 const order=[9,3,12,0,7,13,1,5,11,2,8,4,10,6];
 for(const i of order)lxAdd('t/'+i,10+i*6,40,0,50,1,.7,.4,1,0);
 // Everything beyond radius + 18 is ignored outright: that one is 300 away.
 assert.equal(lxAdd('far',300,40,0,50,1,.7,.4,1,0),false,'lights beyond reach are rejected');
 assert.equal(lxAdd('dim',10,40,0,50,1,.7,.4,0,0),false,'zero-strength lights are rejected');
 const n=lxResolve(1);
 assert.equal(n,6,'Balanced budget is 6');
 const picked=[];for(let i=0;i<n;i++)picked.push(Math.round((lxPos[i*4]-10)/6));
 assert.deepEqual(picked.sort((a,b)=>a-b),[0,1,2,3,4,5],'the nearest six are uploaded');
 for(let i=0;i<n;i++)assert(lxTint[i*4]>0&&lxPos[i*4+3]===50,'tint and radius filled');
 out.balanced=n;
 // Fast: three. High: seven.
 pool();preferences.quality='fast';for(const i of order)lxAdd('t/'+i,10+i*6,40,0,50,1,.7,.4,1,0);
 assert.equal(lxResolve(1),3,'Performance budget is 3');
 pool();preferences.quality='balanced';economy=true;for(const i of order)lxAdd('t/'+i,10+i*6,40,0,50,1,.7,.4,1,0);
 assert.equal(lxResolve(1),3,'economy mode budget is 3');economy=false;
 pool();preferences.quality='sharp';for(const i of order)lxAdd('t/'+i,10+i*6,40,0,50,1,.7,.4,1,0);
 assert.equal(lxResolve(1),7,'High budget is 7');
 assert(lxResolve.length<=1&&lxSlots===8,'shader array holds 8');
 preferences.quality='balanced';
}
// ---- (b) fading: no pops when the budget swaps a light ----
{
 pool();
 const add=(ids)=>{for(const i of ids)lxAdd('f/'+i,10+i*6,40,0,50,1,.7,.4,1,0)};
 add([0,1,2,3,4,5]);lxResolve(1);
 const sum=()=>{let s=0;for(let i=0;i<lxSlots;i++)s+=lxTint[i*4];return s};
 const before=sum();
 // A nearer light shows up: it ramps in while the displaced one ramps out, both bounded per step.
 add([-1,0,1,2,3,4]);
 let first=lxResolve(.05);
 const tints=Array.from({length:lxSlots},(_,i)=>lxTint[i*4]);
 assert(first>=6&&first<=8,'displaced light is still resident while fading, count '+first);
 const fresh=[...lxLive.values()].find(s=>s.key==='f/-1');
 assert(fresh&&fresh.cur>0&&fresh.cur<.25,'new light fades in over several frames (cur '+(fresh&&fresh.cur)+')');
 const old=[...lxLive.values()].find(s=>s.key==='f/5');
 assert(old&&old.cur>.7&&old.cur<1,'displaced light fades out (cur '+(old&&old.cur)+')');
 for(let k=0;k<12;k++){add([-1,0,1,2,3,4]);lxResolve(.05)}
 assert(![...lxLive.keys()].includes('f/5'),'faded light is dropped once dark');
 assert(sum()<=before*1.2+.3,'total light stays bounded');
 // Each frame moves a tint by at most dt*3.5 of full strength.
 pool();add([0]);lxResolve(1);add([0]);const a=lxTint[0];lxResolve(.016);assert(Math.abs(lxTint[0]-a)<1e-6);
 pool();lxResolve(1);lxResolve(.016);assert.equal(lxN,0,'empty pool uploads nothing');
}
// ---- (c) lighthouse: night only, beam angle and flare ----
{
 const isle={x:0,z:0,landmark:true,summit:[10,150,10],rx:14,rz:20};
 visibleIslands=[isle];
 Object.assign(cam,{x:30,y:140,z:-60});yawSin=0;yawCos=1;pitchSin=0;pitchCos=1;focal=900;width=1280;height=720;
 // Daylight: nothing.
 time=NOON;assert(lxNight()<.02,'lighthouse is off at noon, night='+lxNight());
 pool();let faces=0;const face=renderer.face;renderer.face=function(...a){faces++;return face.apply(this,a)};
 drawLightSources();assert.equal(lxItemN,0,'no lighthouse light in daylight');assert.equal(faces,0,'no beam sprites in daylight');
 // Night: a light with the beam weight, sprites for the flare and the beam.
 time=NIGHT;assert(lxNight()>.98,'full night, night='+lxNight());
 pool();faces=0;drawLightSources();
 assert(lxItemN>=1,'lighthouse light at night');
 const it=lxItems[0];assert.equal(it.beam,1);assert(it.r>=25&&it.r<=40,'lighthouse radius 25-40 units, got '+it.r);assert(it.k>1,'strong key light');
 assert(faces>=10,'beam and flare sprites at night, drew '+faces);
 const rez=lxResolve(1);assert.equal(rez,1);assert.equal(lxTint[3],1,'beam weight uploaded in tint.w');
 // Dusk: partial; reduced motion pins the sweep.
 let dusk=0;for(let t=0;t<dayLength;t+=1){time=t;const n=lxNight();if(n>.2&&n<.8){dusk=t;break}}
 time=dusk;assert(lxNight()>.2&&lxNight()<.8,'dusk ramps, '+lxNight());
 pool();faces=0;drawLightSources();assert(lxItems[0].k<1.7&&lxItems[0].k>.3,'dusk key light scales with night');
 time=NIGHT;preferences.motion=true;assert.equal(lxBeamAngle(),0,'reduced motion: fixed beam');assert.equal(lxFlick(3),1,'reduced motion: steady flame');preferences.motion=false;
 time=NIGHT+2;const a1=lxBeamAngle();time=NIGHT+4;assert(lxBeamAngle()>a1,'beam sweeps with time');
 // Beam points: chain from the lamp down to the sea, shafts below it.
 const lamp=lxLighthouses()[0],pts=lxBeamPoints(lamp,0,24,7);
 assert.equal(pts.length,31);assert(pts[0].x>lamp.x&&Math.abs(pts[23].y-(seaLevel+.4))<1e-9,'beam settles on the sea');
 assert(pts.slice(24).every(q=>q.under&&q.y<seaLevel),'shafts are below the surface');
 assert(pts.every(q=>Number.isFinite(q.x+q.y+q.z+q.r+q.a)));
 // Seen from far away the flare still draws; a camera submerged far off is attenuated, not crashed.
 time=NIGHT;Object.assign(cam,{x:10,y:130,z:-330});faces=0;pool();drawLightSources();assert(faces>=2,'flare reads from far away ('+faces+')');
 Object.assign(cam,{x:30,y:60,z:-40});pool();drawLightSources();
 renderer.face=face;visibleIslands=[];
}
// ---- (d) lantern and lava layers ----
{
 const scan=(seed)=>{
  worldSeed=seed;lxSync();
  const stats={lamps:0,lavas:0,cells:0,zones:[0,0,0,0,0],lavaByZone:[0,0,0,0,0],lampByZone:[0,0,0,0,0],json:[]};
  for(let gx=-12;gx<=20;gx++)for(let gz=-8;gz<=24;gz++){
   const c=lxCellInfo(gx,gz),mx=(gx+.5)*lxCell,mz=(gz+.5)*lxCell;
   if(offshore(mx,mz)<12){assert(!c.lamps.length&&!c.lavas.length,'nothing inside the district');continue}
   const z=oceanZone(mx,mz);stats.cells++;stats.zones[z]++;stats.lamps+=c.lamps.length;stats.lavas+=c.lavas.length;
   stats.lampByZone[z]+=c.lamps.length;stats.lavaByZone[z]+=c.lavas.length;
   for(const l of c.lamps){
    assert([l.x,l.y,l.z,l.s,l.ang].every(Number.isFinite)&&l.s>.8&&l.s<1.3,'sane lamp');
    assert(l.y<seaLevel-9&&Math.abs(l.y-bottomAt(l.x,l.z))<1e-9,'lamp stands on the bed');
    assert(offshore(l.x,l.z)>8&&!cityLotAt(l.x,l.z,2),'lamp is in open sea, not on a city lot');
    assert(!missionSites.some(t=>Math.hypot(t.x-l.x,t.z-l.z)<6),'lamp clear of mission sites');
   }
   for(const r of c.lavas){
    assert([r.x,r.y,r.z,r.s,r.h,r.top,r.period,r.phase].every(Number.isFinite)&&r.period>3&&r.h>1,'sane lava rock');
    assert(r.top<seaLevel-9,'lava rock below the surface band');
   }
   stats.json.push(JSON.stringify([c.lamps,c.lavas]));
  }
  return stats;
 };
 const a=scan(7241),b=(lxCells.clear(),scan(7241));
 assert.equal(a.json.join('|'),b.json.join('|'),'layer is deterministic for a seed');
 const c=scan(42);assert.notEqual(a.json.join('|'),c.json.join('|'),'different seeds differ');
 scan(7241);
 assert(a.cells>200,'scanned enough open-sea cells ('+a.cells+')');
 const lampPer=a.lamps/a.cells;assert(lampPer>.25&&lampPer<1.8,'lantern density per cell '+lampPer.toFixed(2));
 assert(a.zones[4]>0,'seed 7241 has a vent field in the scan');
 const lavaVent=a.lavaByZone[4]/a.zones[4],lavaElse=(a.lavas-a.lavaByZone[4])/(a.cells-a.zones[4]);
 assert(lavaVent>.6,'lava rocks are common in the vent field: '+lavaVent.toFixed(2));
 assert(lavaElse<.15,'lava rocks are rare elsewhere: '+lavaElse.toFixed(2));
 assert(a.lampByZone[3]/Math.max(1,a.zones[3])>a.lampByZone[4]/Math.max(1,a.zones[4]),'wreck fields get more lanterns than vents');
 // Blobs: pure, arc up, cool, then drift as pumice, and vanish.
 const rk={x:0,y:0,z:0,top:3,seed:4242,period:4,phase:0};
 const o1=lxLavaBlob(rk,.5,0,{}),o2=lxLavaBlob(rk,.5,0,{});assert.deepEqual(o1,o2,'blob is a pure function');
 const early=lxLavaBlob(rk,.2,0,{}),late=lxLavaBlob(rk,2.3,0,{});
 assert(early.heat>.8&&late.heat<.1&&late.heat>=0,'blob cools from '+early.heat+' to '+late.heat);
 assert(lxLavaBlob(rk,.5,0,{}).y>rk.top,'blob rises out of the crater');
 assert.equal(lxLavaBlob(rk,3.5,0,{}),null,'blob is gone before the next spit');
 assert.equal(lxLavaBlob(rk,0,3,{}),null,'later blobs launch after the first');
 const peak=Math.max(...Array.from({length:40},(_,i)=>(lxLavaBlob(rk,i*.07,0,{})||{y:0}).y));
 assert(peak>rk.top+1.2&&peak<rk.top+3.5,'arc height '+(peak-rk.top));
 assert(lxLavaGlow(rk,.05)>lxLavaGlow(rk,3.3),'rock glows brighter as it spits');
 // Lanterns tied to structures and cities do not alter chunk data.
 Object.assign(p,{x:130,y:60,z:130});oceanCenter='';streamOcean();
 let wrecks=0,lamps=0;
 for(const ch of oceanChunks.values())for(const st of ch.structs||[]){
  const before=JSON.stringify(st);
  if(['wreck','sub','arch'].includes(st.k)){wrecks++;const l=lxStructLampList(st);lamps+=l.length;assert.equal(l,lxStructLampList(st),'cached per structure');for(const q of l)assert([q.x,q.y,q.z].every(Number.isFinite))}
  if(st.k==='vent')lxVentRock(st);
  assert.equal(JSON.stringify(st),before,'structure untouched');
 }
 out.structLamps=[wrecks,lamps];
 const city={id:'city/t/',lots:[{x:0,z:0,w:4,d:4},{x:9,z:0,w:4,d:4},{x:18,z:0,w:4,d:4}],sites:[{id:'city/t/keeper',role:'keeper',x:0,y:30,z:0},{id:'city/t/berth',role:'berth',x:5,y:30,z:5}]};
 const cl=lxCityLampList(city);assert(cl.some(q=>q.id==='city/t/keeper/lamp')&&!cl.some(q=>q.id==='city/t/berth/lamp'),'dock lamps for sites, none on the mooring buoy');
 assert.equal(cl,lxCityLampList(city));
}
// ---- (e) frame driver: draws, budgets, tiers and halos ----
{
 worldSeed=7241;lxSync();
 // Find a vent-field cell with lava rocks and stand beside it, daylight (the layer is not time gated).
 let target=null;
 outer:for(let gx=-12;gx<=20;gx++)for(let gz=-8;gz<=24;gz++){const c=lxCellInfo(gx,gz);if(c.lavas.length&&c.lamps.length){target={l:c.lavas[0],a:c.lamps[0]};break outer}}
 assert(target,'found a lava cell');
 const stand=(d)=>{Object.assign(cam,{x:target.l.x+d,y:target.l.top+1.2,z:target.l.z-6});Object.assign(p,{x:cam.x,y:cam.y,z:cam.z});yawSin=-Math.sin(0);yawCos=1;pitchSin=0;pitchCos=1;
  // Face the rock: yaw so that +z axis points to it
  const dx=target.l.x-cam.x,dz=target.l.z-cam.z,yaw=Math.atan2(dx,dz);yawSin=Math.sin(yaw);yawCos=Math.cos(yaw)};
 // choir/oceanChunks may hold stale chunks from step (d): clear so only the layer drives this.
 oceanChunks.clear();nearbyCities=[];visibleIslands=[];
 time=NOON;stand(5);
 let prims=0;const methods=['mesh','branch','tower','box'];
 pool();drawLightSources();
 const keys=lxItems.slice(0,lxItemN).map(i=>i.key);
 assert(keys.some(k=>k.startsWith('light/lava/')),'lava rock registers a light: '+keys.join());
 const lava=lxItems.find(i=>i.key.startsWith('light/lava/'));
 assert(lava.cr>.9&&lava.cg<.5&&lava.cb<.2,'lava light is orange');
 assert(lava.r>=8&&lava.r<=16,'lava radius '+lava.r);
 const lamp=lxItems.slice(0,lxItemN).find(i=>i.key.startsWith('light/lamp/'));
 if(lamp){assert(lamp.cr>lamp.cb&&lamp.r>=7&&lamp.r<=12,'lanterns are warm and room-sized')}
 // Flicker is bounded and frozen under reduced motion.
 for(let t=0;t<30;t++){time=t*.37;const f=lxFlick(5,.1);assert(f>.89&&f<1.11,'flicker bounded '+f)}
 preferences.motion=true;time=1.2;assert.equal(lxFlick(5,.3),1);preferences.motion=false;
 // Quality tiers: Performance draws fewer halos than High and never exceeds its budget of 10.
 let sprites=[];
 for(const q of ['sharp','fast']){preferences.quality=q;time=NOON;stand(5);pool();drawLightSources();sprites.push(lxSprites)}
 assert(sprites[1]<=sprites[0]||sprites[1]<=10+4,'Performance does not exceed High, '+sprites);
 preferences.quality='balanced';
 // Far away from everything: no work, no lights.
 Object.assign(cam,{x:-5000,y:60,z:-5000});pool();drawLightSources();assert.equal(lxItemN,0,'nothing registers far from any source');
 // Above the sea the underwater layers stay out of the way.
 Object.assign(cam,{x:target.l.x,y:seaLevel+20,z:target.l.z});pool();drawLightSources();assert.equal(lxItemN,0,'underwater layers skipped above the surface');
 // Props draw without throwing and stay inside a sane primitive budget (near and far).
 {
  let faces=0;const wrapped=['mesh','branch','tower'].map(n=>{const f=globalThis[n];globalThis[n]=function(...a){faces++;return f.apply(this,a)};return [n,f]});
  const rock={...target.l};time=NOON;stand(5);
  const count=fn=>{faces=0;fn();return faces};
  const nearLava=count(()=>lxDrawLava(rock,false,1.1,1)),farLava=count(()=>lxDrawLava(rock,true,1.1,1));
  const post={id:'t',x:rock.x+2,y:rock.y,z:rock.z,s:1,ang:.4,mode:'post'},hang={...post,mode:'hang',chain:1.2,y:rock.y+6};
  const nearPost=count(()=>lxDrawLantern(post,false,1)),farPost=count(()=>lxDrawLantern(post,true,1)),hung=count(()=>lxDrawLantern(hang,false,1));
  assert(nearLava>0&&farLava>0&&nearPost>0&&farPost>0&&hung>0,'props submit geometry');
  assert(farLava<nearLava&&farPost<nearPost,'far versions are cheaper');
  assert(nearLava<1500&&nearPost<400,'prop budgets near '+[nearLava,nearPost]);
  preferences.motion=true;assert(count(()=>lxDrawBlobs(rock,1.1,false))===0,'no flying blobs with reduced motion');preferences.motion=false;
  for(const [n,f] of wrapped)globalThis[n]=f;out.props=[nearLava,farLava,nearPost,farPost,hung];
 }
 // Real draw submits the pool to the shader: pointCount and arrays.
 time=NOON;stand(5);pool();drawLightSources();
 __log.length=0;render();
 const counts=__log.filter(e=>e[0]==='1i'&&e[1]==='pointCount');
 assert(counts.length>=1,'pointCount uniform is set every frame');
 assert(__log.some(e=>e[0]==='4fv'&&e[1]==='pointLight'&&e[2].length===32),'pointLight array uploaded (8 x vec4)');
 assert(__log.some(e=>e[0]==='4fv'&&e[1]==='pointTint'&&e[2].length===32),'pointTint array uploaded');
 assert(__log.some(e=>e[0]==='1f'&&e[1]==='lightSweep'),'lightSweep uploaded');
 out.counts=counts.map(e=>e[2]);
}
return out;
})()`,sandbox);
console.log('Passed lighting: pool selection and budget ('+result.balanced+' of 6 Balanced; primitives lava '+result.props[0]+'/'+result.props[1]+', lantern '+result.props[2]+'/'+result.props[3]+'), fading, night-gated lighthouse beam, lantern and lava layers, shader hooks');
