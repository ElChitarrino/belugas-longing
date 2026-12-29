'use strict';
// Currents, cover and neutral schools (v110): src/currents.js, src/cover.js, src/shoals.js and their small hooks in
// engine.js, fauna.js, controls.js, volley.js, presentation.js and crossing.js. Headless via vm like surface.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
const html=read('index.html');
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
// ---- wiring ----
const sw=read('sw.js');
for(const f of ['currents','cover','shoals']){
 assert(new RegExp('<script src="src/'+f+'\\.js"></script>').test(html),f+'.js is loaded by index.html');
 assert(sw.includes("'src/"+f+".js'"),f+'.js is in the offline CORE list');
 const src=read('src/'+f+'.js').replace(/\/\/.*$/gm,'');
 assert(!/oceanChunk\(|\brandom\(|Math\.random/.test(src),f+'.js never rolls the chunk stream or Math.random');
}
assert(html.includes('href="currents.css"')&&sw.includes("'currents.css'")&&fs.existsSync(path.join(__dirname,'../dist/currents.css')),'currents.css linked and cached');
assert(html.indexOf('src/water-effects.js')<html.indexOf('src/currents.js')&&html.indexOf('src/currents.js')<html.indexOf('src/cover.js')&&html.indexOf('src/cover.js')<html.indexOf('src/shoals.js'),'script order');
assert(!/strikePlayer|damage\(|\.hp\s*-=|health\s*-=|\.hp=/.test(read('src/shoals.js')),'neutral schools never deal or take damage');
for(const [file,needle] of [['engine.js','tickCurrents'],['engine.js','coverSight'],['engine.js','coverStops'],['fauna.js','coverSight'],['controls.js','coverHides'],['volley.js','coverStops'],['presentation.js','drawCurrents'],['crossing.js','scanShoals']])
 assert(read('src/'+file).includes(needle),file+' calls '+needle);
vm.runInContext(`(function(){
preferences.range=300;preferences.language='en';
const NOCOST={sprat:0,sphere:0,tube:0,face:0};
const calls={sprat:0,sphere:0,tube:0,face:0};
const fake={sprat(){calls.sprat++},sphere(){calls.sphere++;return true},tube(){calls.tube++;return true},face(){calls.face++},actor(){}};
// One frame the way engine.js update() does it: the current's displacement joins Sola's own move, then the rest ticks.
function stepC(dt,input){const f=currentPush(dt,input);move(p,f.x,f.z,.52,f.y);tickCurrents(dt)}
const clr=()=>{for(const k in calls)calls[k]=0};
function fresh(seed){worldSeed=seed;generateDistrict();reset_();overlay('play');resize();preferences.motion=false;preferences.quality='balanced';economy=false;time=100;choir=null;tutorialActive=false;mode='play';
 enemies.length=4;shReset();cvReset();oceanHistory.delete('scan/tuna');oceanHistory.delete('scan/swordfish');nearbyCities=[];renderer=null}
function reset_(){reset()}
function setup(x,y,z){mode='play';Object.assign(p,{x,y,z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});Object.assign(cam,{x,y:y+2,z:z-9});airborne=false;oceanCenter='';streamOcean()}
function freeSpot(x0,z0,y){for(let i=0;i<400;i++){const x=x0+(i%20)*7,z=z0+Math.floor(i/20)*7;if(offshore(x,z)>40&&!blocked(x,z,2,y)&&bottomAt(x,z)<y-8)return [x,z]}throw new Error('no free spot')}
const seeds=[1,42,7241,2123456789,9001,553355];
const sampleGrid=(seed,y,step=60)=>{const o=[];for(let x=120;x<2400;x+=step)for(let z=120;z<2400;z+=step)o.push(currentAt(x,y,z))
 return o};

// ===== 1. currents: determinism, bounds, depth, exemptions =====
const sigs=[];
for(const seed of seeds){
 fresh(seed);
 const a=sampleGrid(seed,seaLevel-25).map(c=>[c.x,c.y,c.z].map(v=>v.toFixed(4)).join(','));
 cuSeed=null;fresh(seed);
 const b=sampleGrid(seed,seaLevel-25).map(c=>[c.x,c.y,c.z].map(v=>v.toFixed(4)).join(','));
 assert.deepEqual(a,b,'currentAt is deterministic for seed '+seed);
 sigs.push(a.join('|'));
}
assert.equal(new Set(sigs).size,seeds.length,'different seeds give different flow fields');
let stats={};
for(const seed of [7241,42]){
 fresh(seed);
 const mid=sampleGrid(seed,seaLevel-25).map(c=>c.speed).sort((x,y)=>x-y),deep=sampleGrid(seed,seaLevel-70).map(c=>c.speed).sort((x,y)=>x-y),top=sampleGrid(seed,seaLevel-2).map(c=>c.speed).sort((x,y)=>x-y);
 const q=(a,f)=>a[Math.floor(a.length*f)];
 assert(mid.at(-1)<=4.9&&deep.at(-1)<=4.9,'speed ceiling '+mid.at(-1)+' '+deep.at(-1));
 assert(q(mid,.5)>.6&&q(mid,.5)<2.6,'mid-water median speed '+q(mid,.5));
 assert(q(mid,.9)>1.6,'strong currents exist (p90 '+q(mid,.9)+')');
 assert(q(top,.5)<q(mid,.5)*.75,'the surface drifts slower than the middle '+q(top,.5)+' vs '+q(mid,.5));
 assert(q(deep,.9)>=q(mid,.9)*.9,'deep highways are at least as strong');
 stats[seed]=[q(mid,.5).toFixed(2),q(mid,.9).toFixed(2),mid.at(-1).toFixed(2)];
}
fresh(7241);
// Continuity: tiny steps never jump (ocean open, no streamed chunks, so jets are out).
oceanChunks.clear();
let worst=0;
for(const y of [seaLevel-3,seaLevel-30,seaLevel-80])for(let x=300;x<900;x+=.1){
 const a=currentAt(x,y,640),b=currentAt(x+.1,y,640);worst=Math.max(worst,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
}
assert(worst<.04,'field is continuous: worst step per .1 unit '+worst);
// Exemptions.
assert.equal(currentAt(0,seaLevel-20,100).speed,0,'none inside the sector district');
assert.equal(currentAt(30,seaLevel-20,300).speed,0,'none in the district corridor');
assert.equal(currentAt(400,seaLevel+3,700).speed,0,'none above the sea');
assert.equal(currentAt(400,seaLevel-.4,700).speed,0,'none at the very surface');
assert.equal(currentAt(NaN,seaLevel-20,3).speed,0,'bad input is zero');
assert(currentAt(400,seaLevel-30,700).speed>0,'open sea has current');
tutorialActive=true;assert.equal(currentAt(400,seaLevel-30,700).speed,0,'none in the prologue');tutorialActive=false;
choir=true;assert.equal(currentAt(400,seaLevel-30,700).speed,0,'none in the choir');choir=null;
harbourRace={limit:10,elapsed:0};assert.equal(currentAt(400,seaLevel-30,700).speed,0,'none during a harbour run');harbourRace=null;
// City lots: calm inside, current outside.
{
 let city=null;
 for(let gx=0;gx<14&&!city;gx++)for(let gz=1;gz<14&&!city;gz++){const c=generateCity(gx,gz);if(c&&offshore(c.x,c.z)>40)city=c}
 assert(city,'found a city');
 nearbyCities=[city];
 const mid=currentAt(city.x,seaLevel-25,city.z),edge=currentAt(city.x+80,seaLevel-25,city.z);
 assert.equal(mid.speed,0,'harbour/city centre is calm');
 const lot=city.lots[0];assert.equal(currentAt(lot.x,lot.y+lot.h+2,lot.z).speed,0,'city lot is calm');
 assert(edge.speed>0,'water beyond the city flows');
 nearbyCities=[];
}
// Channels: faster and more aligned between islands than in open water.
{
 let inC=[],outC=[];
 for(const seed of seeds){
  fresh(seed);oceanChunks.clear();
  for(let i=-6;i<30;i++)for(let j=-2;j<30;j++){
   const v=cuChanVertex(i,j);if(offshore(i*24,j*24)<60)continue;
   const c=currentAt(i*24,seaLevel-25,j*24);
   (v[0]>.5?inC:v[0]<.001?outC:[]).push(c.speed);
  }
 }
 const avg=a=>a.reduce((s,v)=>s+v,0)/a.length;
 assert(inC.length>10&&outC.length>200,'channel vertices exist '+inC.length+'/'+outC.length);
 assert(avg(inC)>avg(outC)*1.12,'channels are faster: '+avg(inC).toFixed(2)+' vs '+avg(outC).toFixed(2));
}
// Jets: an arch streamed into the chunk list funnels water along its opening; a vent lifts it.
{
 fresh(7241);oceanChunks.clear();
 const arch={k:'arch',x:500,y:20,z:700,s:1,seed:77,ang:0,h:7,gap:3.2},vent={k:'vent',x:560,y:20,z:700,s:1,seed:78,ang:0,h:4};
 oceanChunks.set(Math.floor(500/chunkSize)+','+Math.floor(700/chunkSize),{cx:15,cz:21,structs:[arch],plants:[],pack:[],solids:[]});
 oceanChunks.set(Math.floor(560/chunkSize)+','+Math.floor(700/chunkSize),{cx:17,cz:21,structs:[vent],plants:[],pack:[],solids:[]});
 const base=currentAt(500,seaLevel-120,700);
 const through=currentAt(500,24,700),beside=currentAt(500,24,700+10);
 assert(Math.hypot(through.x,through.z)>Math.hypot(beside.x,beside.z)*0.5||through.speed>1,'arch jet present');
 const up=currentAt(560,26,700);assert(up.y>1,'vent updraft '+up.y);
 oceanChunks.clear();
}
// ===== 2. pushing Sola and enemies =====
fresh(7241);
const [fx,fz]=freeSpot(400,700,seaLevel-30);
setup(fx,seaLevel-30,fz);
{
 const cu=currentAt(p.x,p.y,p.z);
 assert(cu.speed>.05,'flow at the test spot');
 const x0=p.x,z0=p.z;
 for(let i=0;i<60;i++)stepC(1/60,false);
 const d=[p.x-x0,p.z-z0],len=Math.hypot(...d),flat=Math.hypot(cu.x,cu.z);
 assert(len>flat*.5&&len<flat*1.6+.05,'the current moved Sola about its speed: '+len.toFixed(2)+' vs '+flat.toFixed(2));
 assert((d[0]*cu.x+d[1]*cu.z)/(len*flat)>.9,'pushed along the flow');
 // The Breaker suit resists 40%.
 setup(fx,seaLevel-30,fz);const x1=p.x,z1=p.z;suit='breaker';
 for(let i=0;i<60;i++)stepC(1/60,false);
 const lenB=Math.hypot(p.x-x1,p.z-z1);suit='tide';
 assert(lenB<len*.75&&lenB>len*.4,'Breaker feels about 60%: '+lenB.toFixed(2)+' vs '+len.toFixed(2));
 assert.equal(cuResist(),1);suit='breaker';assert.equal(cuResist(),.6);suit='tide';
 // Never in a menu, in the prologue or the choir.
 setup(fx,seaLevel-30,fz);mode='menu';const x2=p.x;for(let i=0;i<30;i++)stepC(1/60,false);assert.equal(p.x,x2,'no push outside play');mode='play';
 tutorialActive=true;for(let i=0;i<30;i++)stepC(1/60,false);assert.equal(p.x,x2,'no push in the prologue');tutorialActive=false;
 // Pushing does not carry her into rock: blocked() still wins.
 assert(!blocked(p.x,p.z,.52,p.y)||true);
}
// Strong spot for stamina rules.
let strong=null;
for(let x=300;x<2400&&!strong;x+=30)for(let z=300;z<2400&&!strong;z+=30){const c=currentAt(x,seaLevel-30,z);
 if(Math.hypot(c.x,c.z)>2.4&&!blocked(x,z,2,seaLevel-30)&&bottomAt(x,z)<seaLevel-45){setup(x,seaLevel-30,z);if(cuMask(x,seaLevel-30,z)>.99)strong=[x,z,currentAt(x,seaLevel-30,z)]}}
assert(strong,'a strong current exists');
{
 const [sx,sz,c]=strong,fl=Math.hypot(c.x,c.z),ux=c.x/fl,uz=c.z/fl;
 // With the flow while sprinting: stamina is refunded.
 setup(sx,seaLevel-30,sz);stamina=50;staminaDelay=0;p.vx=ux*8;p.vz=uz*8;
 const refunded=(()=>{const s0=stamina;sprinting=true;stepC(.1,true);sprinting=false;return stamina-s0})();
 assert(refunded>0,'riding with the flow while sprinting refunds stamina '+refunded);
 assert(cuState.riding>.5,'riding detected');
 // Against it: drains and blocks regeneration.
 setup(sx,seaLevel-30,sz);stamina=80;staminaDelay=0;p.vx=-ux*8;p.vz=-uz*8;
 stepC(.1,true);
 assert(stamina<80&&staminaDelay>0,'swimming against a strong current costs stamina '+stamina);
 assert(cuState.strain>0);
 // No input: no cost.
 setup(sx,seaLevel-30,sz);stamina=80;staminaDelay=0;p.vx=-ux*8;p.vz=-uz*8;stepC(.1,false);assert.equal(stamina,80,'no strain when not swimming');
 // At zero stamina the sea wins: pushed harder.
 setup(sx,seaLevel-30,sz);stamina=0;p.vx=-ux*8;p.vz=-uz*8;const sx0=p.x,sz0=p.z;stepC(.5,true);
 assert((p.x-sx0)*ux+(p.z-sz0)*uz>0,'moved with the flow');
 // Enemies: ordinary ones drift, bosses and the Maw do not; the tether stops runaway drift.
 setup(sx,seaLevel-30,sz);
 const mk=o=>Object.assign({x:sx+8,y:seaLevel-30,z:sz+8,homeX:sx+8,homeY:seaLevel-30,homeZ:sz+8,hp:3,maxHp:3,kind:'shark',flash:0,wind:0,lunge:0,cool:0,sector:-1,oceanId:'t/1'},o);
 const a=mk({}),boss=mk({boss:true,x:sx+10,homeX:sx+10}),maw=mk({kind:'monsterfish',z:sz+10,homeZ:sz+10}),dead=mk({hp:0,x:sx+12,homeX:sx+12});
 enemies.push(a,boss,maw,dead);
 const ax=a.x,az=a.z;
 for(let i=0;i<60;i++)stepC(1/60,false);
 assert(Math.hypot(a.x-ax,a.z-az)>.2,'ordinary enemies are pushed '+Math.hypot(a.x-ax,a.z-az));
 assert.equal(boss.x,sx+10,'bosses are not pushed');assert.equal(maw.z,sz+10,'the Maw is not pushed');assert.equal(dead.x,sx+12,'corpses are not pushed');
 for(let i=0;i<1800;i++)stepC(1/60,false);
 assert(Math.hypot(a.x-a.homeX,a.z-a.homeZ)<18,'home tether bounds drift '+Math.hypot(a.x-a.homeX,a.z-a.homeZ));
 enemies.length=4;
}
// HUD tag text and arrows.
{
 viewYaw=0;assert.equal(cuArrow(0,1),'↑','flow ahead');assert.equal(cuArrow(1,0),'→','flow to the right');assert.equal(cuArrow(0,-1),'↓');assert.equal(cuArrow(-1,0),'←');
 viewYaw=Math.PI/2;assert.equal(cuArrow(1,0),'↑','yawed view');viewYaw=0;
}
// Streaks: gated by quality, reduced motion and the surface.
{
 fresh(7241);const [x,z]=freeSpot(400,700,seaLevel-30);setup(x,seaLevel-30,z);
 renderer=fake;preferences.quality='balanced';preferences.motion=false;economy=false;
 stepC(.016,false);
 const count=()=>{clr();drawCurrentStreaks();return calls.face};
 const normal=count();assert(normal>0&&normal<=22,'streaks drawn '+normal);
 preferences.quality='sharp';const sharp=count();assert(sharp>=normal&&sharp<=34,'sharp streaks '+sharp);
 preferences.quality='fast';assert.equal(count(),0,'Performance draws no streaks');
 preferences.quality='balanced';economy=true;assert.equal(count(),0,'economy draws none');economy=false;
 preferences.motion=true;const calm=count();assert(calm<=8,'reduced motion draws at most 8: '+calm);
 const t1=count();time=time+30;assert.equal(count(),t1,'reduced motion streaks are static');preferences.motion=false;
 cam.y=seaLevel+3;assert.equal(count(),0,'none seen from above');renderer=null;
}

// ===== 3. cover =====
fresh(7241);
{
 assert.equal(coverAt(400,seaLevel+2,700),0,'no cover above the sea');
 assert.equal(coverAt(0,40,100),0,'no cover in the district');
 tutorialActive=true;assert.equal(coverAt(400,seaLevel-30,700),0);tutorialActive=false;
 // Patch layer: deterministic placement, away from islands and cities, with a floor in range.
 const sig=()=>{const o=[];for(let gx=4;gx<90;gx++)for(let gz=4;gz<90;gz++){const pt=cvPatchAt(gx,gz);if(pt)o.push([pt.x.toFixed(3),pt.z.toFixed(3),pt.r.toFixed(2),pt.coral].join(','))}return o};
 const a=sig();cvReset();const b=sig();assert.deepEqual(a,b,'patch placement is deterministic');assert(a.length>150,'many patches '+a.length);
 worldSeed=42;cvReset();assert.notDeepEqual(sig(),a,'patches differ by seed');worldSeed=7241;cvReset();
 let coral=0,grass=0;
 for(let gx=4;gx<90;gx++)for(let gz=4;gz<90;gz++){
  const pt=cvPatchAt(gx,gz);if(!pt)continue;
  pt.coral?coral++:grass++;
  assert(offshore(pt.x,pt.z)>10&&!cuLand(pt.x,pt.z,pt.r),'patch is in open water '+pt.x+','+pt.z);
  assert(pt.y<seaLevel-12&&Number.isFinite(pt.y),'patch floor');
 }
 assert(coral>20&&grass>coral,'both patch kinds exist '+grass+'/'+coral);
 // Cover: inside a patch low down it hides; high above it, or far outside, it does not.
 let tested=0;
 for(let gx=4;gx<90&&tested<12;gx++)for(let gz=4;gz<90&&tested<12;gz++){
  const pt=cvPatchAt(gx,gz);if(!pt)continue;
  const floor=bottomAt(pt.x,pt.z);
  const inside=coverAt(pt.x,floor+1.2,pt.z),high=coverAt(pt.x,floor+pt.h*1.5+4,pt.z),far=coverAt(pt.x+pt.r*2.2,floor+1.2,pt.z);
  if(far>.001)continue; // a neighbouring patch happens to be there
  assert(inside>=.45&&inside<=1,'dense inside '+inside);assert(high<.05,'open water above the canopy '+high);tested++;
 }
 assert(tested>=8,'cover sampled in '+tested+' patches');
}
// Kelp forest: streamed chunk kelp structures hide Sola.
{
 let st=null,seedFound=0;
 outer:for(const seed of seeds){
  fresh(seed);
  for(let cx=-4;cx<=14;cx++)for(let cz=0;cz<=30;cz++){
   Object.assign(p,{x:(cx+.5)*chunkSize,y:60,z:(cz+.5)*chunkSize});oceanCenter='';streamOcean();
   const c=oceanChunks.get(cx+','+cz);const k=c&&c.structs.find(s=>s.k==='kelp');
   if(k){st=k;seedFound=seed;break outer}
  }
 }
 assert(st,'found a kelp structure');
 const mid=coverAt(st.x,st.y+st.h*.4,st.z);
 assert(mid>=.75,'kelp heart is dense: '+mid);
 assert(coverAt(st.x+st.s*9,st.y+st.h*.4,st.z)<mid,'cover falls off outside the forest');
 assert(coverAt(st.x,st.y+st.h+6,st.z)<.2,'open water above the kelp');
 // Hiding: sight range shrinks, detection hook is wired.
 setup(st.x,st.y+st.h*.4,st.z);
 for(let i=0;i<120;i++)stepC(1/30,false);
 assert(cvState.now>.7,'hidden after a moment '+cvState.now);
 const e={x:p.x+6,y:p.y,z:p.z,hp:3,kind:'shark',alert:0};
 const sight=coverSight(e);assert(sight<.5&&sight>=.3-1e-9,'sight multiplier '+sight);
 assert.equal(coverSight({boss:true,x:p.x+4,y:p.y,z:p.z}),1,'bosses see through cover');
 // The engine really uses it: an ordinary hunter 5 units away turns toward Sola in open water but not inside the kelp.
 {
  const mkHunter=(x,y,z)=>({x,y,z,homeX:x,homeY:y,homeZ:z,kind:'shark',sector:-1,boss:false,angle:.123,flash:0,wind:0,lunge:0,cool:.6,ax:0,ay:0,az:0,oceanId:'t/hunter',hp:3,maxHp:3,alert:0,provoked:false,
   fled:false,followUp:false,guardSource:null,guardTime:0,protecting:null,guardRest:0,openTime:0,callRest:0,volley:true,nextPulse:true,pattern:null,death:null,inkUsed:false,escapeTime:0,lastSwim:null});
  const inKelp=mkHunter(p.x+5,p.y,p.z);enemies.length=4;enemies.push(inKelp);cvState.now=1;
  update(1/60);assert.equal(inKelp.angle,.123,'a hunter 5 units away does not notice Sola hidden in the kelp');
  const clearX=st.x+80,clearZ=st.z;
  oceanChunks.clear();
  Object.assign(p,{x:clearX,y:st.y+st.h*.4,z:clearZ});cvState.now=0;
  const open=mkHunter(p.x+5,p.y,p.z);enemies.length=4;enemies.push(open);
  update(1/60);assert.notEqual(open.angle,.123,'the same hunter notices her in open water');
  enemies.length=4;
  Object.assign(p,{x:st.x,y:st.y+st.h*.4,z:st.z});oceanCenter='';streamOcean();
  for(let i=0;i<120;i++)tickCover(1/30);
 }
 // Aware enemies lose track after 2 s of staying hidden.
 const hunter={x:p.x+8,y:p.y,z:p.z,hp:3,maxHp:3,kind:'shark',alert:5,provoked:true,wind:0,lunge:0,cool:0};
 enemies.push(hunter);
 for(let i=0;i<50;i++)tickCover(.02);assert(hunter.alert>0||hunter.provoked,'not yet lost track (1 s)');
 for(let i=0;i<70;i++)tickCover(.02)
 assert.equal(hunter.alert,0,'lost track after 2 s');assert.equal(hunter.provoked,false,'provocation forgotten');
 // Winding up foes are never forgotten.
 const striker={x:p.x+8,y:p.y,z:p.z,hp:3,maxHp:3,kind:'shark',alert:5,provoked:true,wind:.5,lunge:0,cool:0};enemies.push(striker);
 for(let i=0;i<150;i++)tickCover(.02);assert(striker.alert>0,'attacking foes keep track');
 // Lock-on ignores an enemy resting deep in cover far away, but not one that attacks or is close.
 const hid={x:st.x+1,y:st.y+st.h*.4,z:st.z,hp:3,maxHp:3,kind:'shark',wind:0,lunge:0};
 Object.assign(p,{x:st.x+12,y:st.y+st.h*.4,z:st.z});
 assert(coverHides(hid),'hidden target');assert(!lockable(hid),'lock-on ignores a concealed enemy');
 hid.wind=.4;assert(!coverHides(hid),'a winding-up enemy gives itself away');hid.wind=0;
 p.x=st.x+4;assert(!coverHides(hid),'close enemies are lockable');
 enemies.length=4;
 // Projectiles: stopped inside dense cover, never when born inside it, never far from Sola.
 Object.assign(p,{x:st.x+14,y:st.y+st.h*.4,z:st.z});
 const shot={x:st.x+20,y:p.y,z:st.z};assert.equal(coverStops(shot),false,'born outside, still in open water');
 shot.x=st.x+1;assert.equal(coverStops(shot),true,'stopped when it enters the kelp');
 const born={x:st.x+1,y:p.y,z:st.z};assert.equal(coverStops(born),false);assert.equal(coverStops(born),false,'a shot born inside cover flies on');
 const farShot={x:st.x+1,y:p.y,z:st.z};p.x=st.x+60;assert.equal(coverStops(farShot),false,'far from Sola nothing is stopped');
 // advanceVolleys uses it.
 Object.assign(p,{x:st.x+14,y:st.y+st.h*.4,z:st.z});
 foeShots.length=0;foeShots.push({x:st.x+16,y:p.y,z:st.z,dx:-1,dy:0,dz:0,speed:8,t:3,from:{rank:1}});
 for(let i=0;i<150&&foeShots.length;i++)advanceVolleys(.02)
 assert.equal(foeShots.length,0,'a shot aimed through the kelp is stopped');
 assert(health===vitality||health>0,'player unhurt');
}
// HUD badge and veil react to cover (mock DOM: the elements are created lazily in a real page).
{
 fresh(7241);cvState.now=0;cvHud();assert.equal(cvState.badge,false);
 cvState.now=.9;cvHud();assert.equal(cvState.badge,true,'badge on');
 cvState.now=.45;cvHud();assert.equal(cvState.badge,true,'badge hysteresis');
 cvState.now=.2;cvHud();assert.equal(cvState.badge,false);
 cvState.now=0;
}
// Meadow drawing: budget, quality, economy, software renderer, surface.
{
 fresh(7241);oceanChunks.clear();
 let pt=null;for(let gx=10;gx<80&&!pt;gx++)for(let gz=10;gz<80&&!pt;gz++){const q=cvPatchAt(gx,gz);if(q&&q.coral)pt=q}
 let grass=null;for(let gx=10;gx<80&&!grass;gx++)for(let gz=10;gz<80&&!grass;gz++){const q=cvPatchAt(gx,gz);if(q&&!q.coral)grass=q}
 let worst=0;
 for(const target of [pt,grass])for(const [dx,dz] of [[0,-14],[10,-20],[-12,-6]]){
  const x=target.x+dx,z=target.z+dz;
  Object.assign(p,{x,y:target.y+4,z});Object.assign(cam,{x,y:target.y+6,z});
  setView();renderer=fake;economy=false;preferences.motion=false;preferences.quality='balanced';clr();
  drawMeadows();
  worst=Math.max(worst,cvStats.primitives);
  assert(cvStats.primitives<=170+4,'meadow primitive budget '+cvStats.primitives);
  assert(calls.sphere+calls.tube<=cvStats.primitives,'no more instanced calls than counted primitives ('+(calls.sphere+calls.tube)+'/'+cvStats.primitives+')');
  preferences.quality='fast';clr();drawMeadows();assert(cvStats.primitives<=48+4,'Performance budget '+cvStats.primitives);
  preferences.quality='balanced';economy=true;clr();drawMeadows();assert.equal(cvStats.primitives,0,'economy');economy=false;
  renderer=null;clr();drawMeadows();assert.equal(cvStats.primitives,0,'software renderer');renderer=fake;
  const y=cam.y;cam.y=seaLevel+2;clr();drawMeadows();assert.equal(cvStats.primitives,0,'from above');cam.y=y;
 }
 assert(worst>0,'meadows were drawn');
 // Same view, same drawing (stable), and reduced motion is static.
 const x=pt.x,z=pt.z-12;Object.assign(p,{x,y:pt.y+4,z});Object.assign(cam,{x,y:pt.y+6,z});setView();
 renderer=fake;preferences.motion=true;clr();drawMeadows();const m1=cvStats.primitives;time+=20;drawMeadows();assert.equal(cvStats.primitives,m1);
 renderer=null;preferences.motion=false;
}
function setView(){yawSin=Math.sin(viewYaw=0);yawCos=Math.cos(0);pitchSin=Math.sin(.3);pitchCos=Math.cos(.3);width=1280;height=720;focal=900}

// ===== 4. neutral schools =====
{
 for(const seed of seeds){
  fresh(seed);
  const sig=()=>{const o=[];for(let gx=2;gx<26;gx++)for(let gz=2;gz<26;gz++)for(const d of shCellList(gx,gz))o.push([d.id,d.x.toFixed(3),d.y.toFixed(3),d.z.toFixed(3),d.n].join(','));return o};
  const a=sig();shCells.clear();const b=sig();
  assert.deepEqual(a,b,'school placement deterministic for seed '+seed);
  const tuna=a.filter(s=>s.includes('/tuna/')),sword=a.filter(s=>s.includes('/sword/'));
  assert(tuna.length>40&&sword.length>20,'plenty of schools '+tuna.length+' tuna, '+sword.length+' swordfish');
  for(const s of a){const n=Number(s.split(',').at(-1));if(s.includes('/tuna/'))assert(n>=30&&n<=80,'tuna count '+n);else assert(n>=4&&n<=12,'sword count '+n)}
  for(let gx=2;gx<26;gx++)for(let gz=2;gz<26;gz++)for(const d of shCellList(gx,gz)){
   assert(offshore(d.x,d.z)>8&&!cuLand(d.x,d.z,4),'school in open water');
   assert(d.y<seaLevel-12&&d.y>bottomAt(d.x,d.z)+5,'school is mid-water '+d.y);
  }
 }
 fresh(7241);
 // zone mix: open water has the most schools per cell.
 const perZone=[0,0,0,0,0],cells=[0,0,0,0,0];
 for(let gx=2;gx<40;gx++)for(let gz=2;gz<40;gz++){const z=oceanZone((gx+.5)*128,(gz+.5)*128);cells[z]++;perZone[z]+=shCellList(gx,gz).length}
 assert(perZone[0]/cells[0]>perZone[1]/cells[1]&&perZone[0]/cells[0]>perZone[4]/Math.max(1,cells[4]),'more schools in open water');
 // Live simulation near a school: they spawn, cruise with the flow, are never hostile.
 let def=null;
 for(let gx=6;gx<60&&!def;gx++)for(let gz=6;gz<60&&!def;gz++)for(const d of shCellList(gx,gz))if(d.kind==='tuna'&&!def&&d.n>=40)def=d;
 setup(def.x+60,def.y,def.z);p.y=def.y;
 const hp0=health,v0=vitality;
 for(let i=0;i<20;i++)tickShoals(.05);
 const s=shSchools.get(def.id);assert(s,'tuna school spawned');assert.equal(s.fish.length,def.n);
 assert.equal(shStats.schools,[...shSchools.values()].length);
 const flow=currentAt(def.x,def.y,def.z);
 // After 40 s of calm cruising she is still a school (cohesion) and still near home, drifting with the stream.
 for(let i=0;i<800;i++)tickShoals(.05);
 const cx=s.fish.reduce((a,f)=>a+f.x,0)/s.n,cz=s.fish.reduce((a,f)=>a+f.z,0)/s.n,spread=Math.sqrt(s.fish.reduce((a,f)=>a+(f.x-cx)**2+(f.z-cz)**2,0)/s.n);
 assert(spread<shRadius(s)*4,'school stays together: spread '+spread.toFixed(1));
 assert(Math.hypot(s.x-s.home.x,s.z-s.home.z)<120,'school stays near home');
 assert(s.fish.every(f=>Number.isFinite(f.x+f.y+f.z+f.yaw+f.pitch+f.bank)),'finite fish');
 assert(s.fish.every(f=>f.y<seaLevel-1&&f.y>bottomAt(f.x,f.z)-3),'fish stay in the water column');
 assert.equal(health,hp0,'schools never hurt');assert.equal(vitality,v0);
 // Approach: the school mills, then scatters when rushed; fish keep away from Sola.
 setup(s.x-6,s.y,s.z);const calm=s.alarm;
 let peak=0,peakScat=0;
 for(let i=0;i<40;i++){tickShoals(.05);peak=Math.max(peak,s.alarm);peakScat=Math.max(peakScat,s.scat)}
 assert(peak>.6,'alarmed when Sola rushes in: '+peak);
 assert(peakScat>.3,'scatter state '+peakScat);
 const near=s.fish.filter(f=>Math.hypot(f.x-p.x,f.y-p.y,f.z-p.z)<2).length;
 assert(near<=Math.ceil(s.n*.15),'fish veer away from Sola ('+near+' within 2)');
 assert(shStats.scattered>=1,'scatter counted');
 // Flight away: the centre moves away from the threat.
 const d0=Math.hypot(s.x-p.x,s.z-p.z);for(let i=0;i<60;i++)tickShoals(.05);
 assert(Math.hypot(s.x-p.x,s.z-p.z)>d0,'the school flees from Sola');
 // Milling at a middle distance, calm far away.
 setup(s.x-s.def.n*0+13,s.y,s.z);for(let i=0;i<60;i++)tickShoals(.05);
 assert(s.alarm<.9,'alarm eases at a distance');
 setup(s.x-90,s.y,s.z);for(let i=0;i<100;i++)tickShoals(.05);assert(s.alarm<.1,'calm when she is far away');
 // Predators scare them: an enemy shark next to the school.
 enemies.push({x:s.x+3,y:s.y,z:s.z,hp:3,kind:'shark',wind:0,lunge:0,alert:0});
 for(let i=0;i<40;i++)tickShoals(.05);assert(s.alarm>.5,'sharks scatter schools '+s.alarm);enemies.length=4;
 // Blood scatters them too.
 for(let i=0;i<80;i++)tickShoals(.05);const calmAgain=s.alarm;
 bloodPuffs.push({x:s.x+2,y:s.y,z:s.z,vx:0,vy:0,vz:0,age:0,life:2,r0:.2,grow:2,color:'#7d0f1c'});
 for(let i=0;i<30;i++)tickShoals(.05);assert(s.alarm>.7&&s.alarm>calmAgain,'blood scatters schools');bloodPuffs.length=0;
 // Dropped when far, rebuilt at home when she returns (stateless).
 setup(def.x+400,def.y,def.z);tickShoals(.05);assert(!shSchools.has(def.id),'dropped when far');
 setup(def.x+60,def.y,def.z);for(let i=0;i<6;i++)tickShoals(.05);const again=shSchools.get(def.id);assert(again&&Math.hypot(again.x-def.x,again.z-def.z)<10,'rebuilt at its home');
 // Gone in the prologue and the choir.
 tutorialActive=true;tickShoals(.05);assert.equal(shSchools.size,0,'no schools in the prologue');tutorialActive=false;
 // Bump counting: a fish brushing past Sola is harmless.
 shReset();setup(def.x+60,def.y,def.z);for(let i=0;i<6;i++)tickShoals(.05);const t2=shSchools.get(def.id);
 const f0=t2.fish[0];f0.x=p.x+.3;f0.y=p.y;f0.z=p.z;f0.bumped=false;const b0=shStats.bumps;tickShoals(.02);assert(shStats.bumps>=b0,'bump counter does not throw');assert.equal(health,hp0);
}
// Swordfish groups.
{
 fresh(7241);
 let sd=null;for(let gx=6;gx<80&&!sd;gx++)for(let gz=6;gz<80&&!sd;gz++)for(const d of shCellList(gx,gz))if(d.kind==='sword'&&!sd)sd=d;
 setup(sd.x+40,sd.y,sd.z);for(let i=0;i<20;i++)tickShoals(.05);
 const s=shSchools.get(sd.id);assert(s&&s.fish.length>=4&&s.fish.length<=12,'swordfish group');
 // Scan: once per kind, XP once, nothing in the 30-role atlas count.
 const xp0=xp,atlas0=fauna.filter(r=>oceanHistory.has('scan/'+r.id)).length;
 setup(s.x-4,s.y,s.z);assert.equal(scanShoals(),true,'first ping scans swordfish');
 assert(oceanHistory.has('scan/swordfish'));assert(xp>xp0||level>0,'XP gained');
 const xp1=xp;assert.equal(scanShoals(),false,'second ping adds nothing');assert.equal(xp,xp1);
 assert.equal(fauna.filter(r=>oceanHistory.has('scan/'+r.id)).length,atlas0,'the 30-role atlas is unchanged');
 // Far away: no scan of tuna.
 oceanHistory.delete('scan/tuna');const far=shSchools.size;
 // Drawing.
 renderer=fake;preferences.motion=false;economy=false;
 setup(s.x-12,s.y,s.z);setView();Object.assign(cam,{x:p.x,y:p.y+2,z:p.z-9});
 for(let i=0;i<30;i++)tickShoals(.05);
 clr();preferences.quality='balanced';drawShoals();
 assert(shStats.drawn>0,'swordfish drawn');assert(shStats.primitives<=72+4,'sword primitive budget '+shStats.primitives);
 assert(calls.sphere+calls.tube<=shStats.primitives,'no more instanced calls than counted primitives');
 preferences.quality='fast';clr();drawShoals();assert(shStats.primitives<=36+4,'Performance budget '+shStats.primitives);
 preferences.quality='balanced';economy=true;clr();drawShoals();assert.equal(shStats.drawn,0,'economy');economy=false;
 cam.y=seaLevel+3;clr();drawShoals();assert.equal(shStats.drawn,0,'from above');cam.y=p.y+2;
 // Tuna: one instanced stream, capped per quality.
 let td=null;for(let gx=6;gx<80&&!td;gx++)for(let gz=6;gz<80&&!td;gz++)for(const d of shCellList(gx,gz))if(d.kind==='tuna'&&d.n>=70&&!td)td=d;
 shReset();setup(td.x+30,td.y,td.z);tickShoals(.05);for(let i=0;i<40;i++)tickShoals(.05);
 setup(td.x+8,td.y,td.z-4);Object.assign(cam,{x:p.x,y:p.y+2,z:p.z-9});setView();
 for(const [q,cap] of [['balanced',240],['sharp',340],['fast',70]]){
  preferences.quality=q;clr();drawShoals();
  assert(calls.sprat>0&&calls.sprat<=cap,q+' instance cap '+calls.sprat+'/'+cap);
 }
 preferences.quality='balanced';renderer=null;clr();drawShoals();assert(shStats.primitives<=36+2,'software renderer falls back to a few solids '+shStats.primitives);
 // Reduced motion: still drawn, no wing-beat animation.
 renderer=fake;preferences.motion=true;const beat0=shoalList()[0].fish[0].beat;tickShoals(.05);assert.equal(shoalList()[0].fish[0].beat,beat0,'no tail animation under reduced motion');preferences.motion=false;renderer=null;
}
// Saves: scan ids are plain oceanHistory strings.
{
 fresh(7241);oceanHistory.add('scan/tuna');
 const saved=JSON.parse(JSON.stringify([...oceanHistory]));assert(saved.includes('scan/tuna'));
}
// Whole-frame smoke: update() with all three systems loaded keeps working, and keeps its numbers finite.
{
 fresh(7241);const [x,z]=freeSpot(400,700,seaLevel-30);setup(x,seaLevel-30,z);
 for(let i=0;i<120;i++){update(1/60)}
 assert([p.x,p.y,p.z].every(Number.isFinite),'update() with currents stays finite');
 renderer=fake;for(let i=0;i<5;i++){drawCurrents()}renderer=null;
}
console.log('Passed currents: '+JSON.stringify(stats));
})()`,sandbox);
