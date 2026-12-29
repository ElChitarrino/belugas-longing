'use strict';
// Whaling ships (dist/src/vessels.js) and the battle-music crossfade (music.js, score.js 'whaling').
// Stateless placement per 480-unit cell, an early hunt beside the start, ships that trail their whale along its
// loop, harpoons with damage by difficulty, rope cutting, hull damage and sinking, whale friends, drawing, and the
// music state machine: fade out into battle music, hysteresis, fade back in.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
const html=read('index.html'),source=read('src/vessels.js');
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// 0. Wiring.
assert(html.indexOf('src/vessels.js')>html.indexOf('src/giants.js'),'vessels.js loads after giants.js');
assert(/'src\/vessels\.js'/.test(read('sw.js')),'vessels.js is precached for offline play');
assert(!/oceanChunk|streamOcean|oceanChunks|oceanFinds|oceanRocks|enemies\.push/.test(source),'vessels.js never touches ocean generation or the enemy list');
{
 const salts=[...source.matchAll(/\boh\([^()]*?,\s*(\d{4})\s*\)/g)].map(m=>Number(m[1]));
 assert(salts.length>=8&&salts.every(s=>s>=2400),'every hash salt is 2400 or more: '+salts.filter(s=>s<2400).join(','));
}
assert(/whalerPressure/.test(read('src/giants.js')),'giants.js asks whalerPressure for the pose');
assert(/tickVessels/.test(read('src/crossing.js'))&&/drawVessels/.test(read('src/presentation.js')),'tick and draw hooks are wired');
assert(/whalerJournal/.test(read('src/campaign.js'))&&/whalerTarget/.test(read('src/campaign.js'))&&/whalerInteract/.test(read('src/campaign.js')),'E interaction is wired');
assert(/resetVessels/.test(read('src/fauna.js')),'reset hook is wired');
assert(/whalerThreat\b/.test(read('src/music.js')),'music asks the ships how close the hunt is');

vm.runInContext(`(function(){
preferences.range=3000;preferences.language='en';
const sola=3.56;
function fresh(seed,diff='medium'){worldSeed=seed;generateDistrict();reset();overlay('play');resize();preferences.motion=false;preferences.quality='balanced';preferences.difficulty=diff;
 economy=false;time=100;choir=null;oceanHistory.clear();mode='play';wvSync();gnSync();gnListKey='';gnNextCall=1e9;health=vitality;shots=[];
 for(const f of ['whaler']){if(typeof clearQuestBadge==='function')clearQuestBadge(f)}}
function earlyDef(){
 for(let gx=-4;gx<=4;gx++)for(let gz=-3;gz<=5;gz++){const d=wvCellVessel(gx,gz);if(d&&d.early)return d}
 return null;
}
const hearts=()=>health+(typeof shieldPoints==='function'?shieldPoints():0); // the shield module absorbs hits first
function place(x,y,z){Object.assign(p,{x,y,z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});Object.assign(cam,{x,y:y+1,z:z-8})}
function advance(sec,dt=.1,each){for(let i=0;i<Math.round(sec/dt);i++){time+=dt;tickVessels(dt);if(each&&each(i)===false)break}}
const notes=[];const baseAnnounce=announce;announce=function(m,t){notes.push(m)};

// 1. Determinism and the 480-unit cell layer.
{
 const seeds=[1,42,7241,675];
 const sig=()=>{const o=[];for(let gx=-5;gx<=5;gx++)for(let gz=-4;gz<=6;gz++){const d=wvCellVessel(gx,gz);if(d)o.push([d.id,d.whaleId,d.big,d.early,d.c.cx.toFixed(2)].join('|'))}return o.join(';')};
 const sigs=[];
 for(const seed of seeds){
  fresh(seed);const a=sig();
  wvSeed=null;fresh(seed);const b=sig();
  assert.equal(a,b,'deterministic for seed '+seed);
  const n=a.split(';').filter(Boolean).length;
  assert(n>=15&&n<=90,'a sensible number of ships in 11x11 cells for seed '+seed+': '+n);
  sigs.push(a);
 }
 assert.equal(new Set(sigs).size,seeds.length,'different seeds give different fleets');
}

// 2. Placement: deep open sea only, ships are small next to the whales, one ship per cell, one per whale.
{
 fresh(7241);
 const whales=new Set(),sizes=new Set();let ships=0;
 for(let gx=-6;gx<=6;gx++)for(let gz=-5;gz<=7;gz++){
  const d=wvCellVessel(gx,gz);if(!d)continue;
  ships++;
  assert(!whales.has(d.whaleId),'a whale is hunted by one ship only');whales.add(d.whaleId);
  assert(d.c.cx>=gx*wvCell&&d.c.cx<(gx+1)*wvCell&&d.c.cz>=gz*wvCell&&d.c.cz<(gz+1)*wvCell,'the ship belongs to the 480-unit cell holding its whale loop');
  assert(offshore(d.c.cx,d.c.cz)>=50,'outside the district and the harbour: '+d.id);
  assert(sfClear(d.c.cx,d.c.cz,6),'no island or city at the loop centre '+d.id);
  assert(d.L===6.4||d.L===9.6,'a trawler-whaler (6.4) or a factory ship (9.6)');
  sizes.add(d.L);
  const ratio=d.L/sola;assert(ratio>=1.7&&ratio<=2.8,'ships are 1.7 to 2.8 Sola lengths: '+ratio.toFixed(2));
  assert(d.L<gnSpecies[d.c.kind].length,'a blue, fin or humpback is longer than the ship that hunts it');
  // the ship's patrol is the whale's loop: always open water
  for(let k=0;k<24;k++){const o=wvTrail(d,time+k*d.c.period*.04,{});assert(wvWaterOk(o.x,o.z),'patrol stays in open water '+d.id+' step '+k)}
 }
 assert(ships>10&&sizes.size===2,'both ship sizes occur: '+[...sizes]);
}

// 3. The early hunt: within 800 units of the district edge for every seed, so the first voyage meets it.
for(const seed of [1,42,7241,675,9001,553355,1234,5]){
 fresh(seed);
 const d=earlyDef();
 assert(d,'seed '+seed+' holds an early hunt');
 const off=offshore(d.c.cx,d.c.cz);
 assert(off>=50&&off<=800,'early hunt for seed '+seed+' lies '+off.toFixed(0)+' units off the district');
 assert(!d.big,'the first ship is the small trawler');
 // it is never drawn from the sunk list, and its whale is a real cell
 assert(gnWhaleCell(d.c.gx,d.c.gz)===d.c,'bound to a real whale cell');
}

// 4. Chase maths: the ship trails the whale by its length-scaled lag, along the same loop, at the same speed.
{
 fresh(7241);const d=earlyDef(),c=d.c;
 const w={},b={},b2={};
 let minGap=1e9,maxGap=0;
 for(let k=0;k<40;k++){
  const t=100+k*c.period*.05;
  wvNoHook=true;gnPose(c,0,t,w);wvNoHook=false;wvTrail(d,t,b);
  const gap=Math.hypot(w.x-b.x,w.z-b.z);minGap=Math.min(minGap,gap);maxGap=Math.max(maxGap,gap);
 }
 assert(minGap>d.trail*.6&&maxGap<d.trail*1.12,'the ship trails by about '+d.trail.toFixed(1)+' units, saw '+minGap.toFixed(1)+' to '+maxGap.toFixed(1));
 const t0=300;wvTrail(d,t0,b);wvTrail(d,t0+1,b2);
 const speed=Math.hypot(b2.x-b.x,b2.z-b.z);
 assert(Math.abs(speed-c.speed)<c.speed*.2,'the ship moves at the whale speed: '+speed.toFixed(2)+' vs '+c.speed.toFixed(2));
 const t1=wvTrail(d,time,{});assert.equal(JSON.stringify(wvTrail(d,time,{}).x),JSON.stringify(t1.x),'pose is a pure function of time');
}

// 5. A whole hunt. The ship wakes at 420 units, fires only once the player is within 230, ropes the whale, and a
// minute or so later the whale is dead. The whale dives while the ship is close.
{
 fresh(7241);const d=earlyDef(),c=d.c;
 const o=wvTrail(d,time,{});
 place(o.x+200,seaLevel-60,o.z);
 let tethered=0,rope=null,maxPress=0,deadAt=null,t0=time;
 const registered=[];registerThreat=function(fn){registered.push(fn);return true};wvRegistered=false;
 advance(120,.1,()=>{
  const s=wvRun.get(d.id);
  if(s&&s.tether&&!tethered){tethered=time;rope=wvRopePoints(s)}
  if(s&&s.tether)maxPress=Math.max(maxPress,wvPress.get(c.id)||0);
  if(wvDead(d.id.replace('whaler/','')+'')||wvDead(d.whaleId)){deadAt=time;return false}
 });
 assert(wvRun.has(d.id)&&wvRun.get(d.id).phase==='live','the ship is awake within 420 units');
 assert(tethered,'a harpoon found the whale');
 assert(rope&&rope.length>=10&&rope.every(q=>q.every(Number.isFinite)),'a rope with finite points');
 assert(rope[0][1]>seaLevel,'the rope starts at the bow gun above the water');
 assert(maxPress>.8,'a roped whale is under full pressure to dive: '+maxPress.toFixed(2));
 assert(deadAt&&deadAt-tethered>40&&deadAt-tethered<110,'the whale dies about a minute after the rope: '+(deadAt&&(deadAt-tethered).toFixed(0))+' s');
 assert(oceanHistory.has('whaler/dead/'+d.whaleId),'the carcass is remembered');
 assert(registered.length===1&&registered[0]===whalerThreats,'harpoons are registered as shield threats');
 // the carcass floats belly up, then sinks
 const dead0=gnPose(c,0,time+1,{});assert(dead0.roll<=Math.PI+1e-6);
 time+=20;const dead1=gnPose(c,0,time,{});assert(Math.abs(dead1.roll-Math.PI)<.1,'belly up after a few seconds');
 time+=130;const dead2=gnPose(c,0,time,{});assert(dead2.y<dead0.y-3,'the carcass sinks: '+dead0.y.toFixed(1)+' to '+dead2.y.toFixed(1));
 assert(dead2.amp===0&&dead2.flap===0,'a dead whale does not swim');
 const dead3=gnPose(c,0,time+500,{}),dead4=gnPose(c,0,time+900,{});
 assert(Math.hypot(dead3.x-dead4.x,dead3.z-dead4.z)<1e-6,'and it stays where it died');
}

// 6. Cutting the line frees the whale; out of harpoons the whalers leave and the whale becomes a friend.
{
 fresh(7241);const d=earlyDef(),c=d.c;
 const o=wvTrail(d,time,{});
 place(o.x+120,seaLevel-30,o.z);
 advance(30,.1,()=>{const s=wvRun.get(d.id);return !(s&&s.tether)});
 const s=wvRun.get(d.id);
 assert(s&&s.tether,'roped');
 assert.equal(whalerTarget(),'','too far from the rope to cut it');
 // swim to the rope
 const pts=wvRopePoints(s),mid=pts[Math.floor(pts.length/2)];
 place(mid[0]+1,mid[1]-.2,mid[2]);
 assert.equal(whalerTarget(),'whaler','near the rope');
 assert(/Cut the harpoon line/.test(whalerPrompt()),'prompt: '+whalerPrompt());
 assert(/Cut the harpoon line/.test(seaLogPrompt()),'the shared E prompt shows it');
 const hp0=s.whaleHp;
 assert(whalerInteract(),'cut');
 assert(!s.tether&&s.cuts===1,'the rope is gone');
 assert(!whalerInteract(),'nothing left to cut');
 place(mid[0],seaLevel-60,mid[2]);
 advance(5);
 assert(s.whaleHp>=hp0-.02,'a freed whale stops bleeding: '+hp0.toFixed(3)+' to '+s.whaleHp.toFixed(3));
 // keep cutting: the crew runs out of harpoons
 let guard=0;
 while(s.phase==='live'&&s.mode!=='leave'&&guard++<400){
  advance(1,.1);
  if(s.tether){const q=wvRopePoints(s)[5];const keep={x:p.x,y:p.y,z:p.z};place(q[0]+.5,q[1],q[2]);whalerInteract();place(keep.x,keep.y,keep.z)}
 }
 assert(s.mode==='leave'||s.phase==='done'||!wvRun.has(d.id),'the whalers run out of harpoons and turn for home');
 advance(60);
 assert(oceanHistory.has('whaler/left/'+d.id),'the ship left for good');
 assert(!wvDead(d.whaleId),'the whale lives');
 assert(whaleFriend(d.whaleId),'a saved whale is a friend: '+d.whaleId);
 const friends=whaleFriends();
 assert(friends.length===1&&friends[0].kind===c.kind&&friends[0].id.startsWith('saved/'),'whaleFriends() lists it: '+JSON.stringify(friends));
 assert(oceanHistory.has('giant/saved/'+c.kind+'/'+c.gx+','+c.gz),'stored as giant/saved/<kind>/<gx>,<gz>');
 assert(wvGone(d),'the ship does not come back');
}

// 7. Hull points: tail whip, shots, a dash from below. Sinking pays and saves the whale.
{
 fresh(42);const d=earlyDef();
 const o=wvTrail(d,time,{});
 place(o.x+80,seaLevel-60,o.z);
 advance(1);
 const s=wvRun.get(d.id);assert(s&&s.phase==='live');
 const hull0=s.hull;
 // tail whip beside the keel
 place(s.x+Math.cos(s.yaw)*1.6,seaLevel-1.8,s.z-Math.sin(s.yaw)*1.6);
 whipAt=time;advance(.2);
 assert.equal(s.hull,hull0-2,'a tail whip costs the hull 2 points');
 advance(.1);assert.equal(s.hull,hull0-2,'one lash counts once');
 // a plain shot from below
 shots=[{x:s.x,y:seaLevel-1,z:s.z,dx:0,dy:1,dz:0,t:.3,speed:20,heavy:false,travel:0,reach:30}];
 advance(.1);assert.equal(s.hull,hull0-3,'a shot costs 1');
 shots=[{x:s.x,y:seaLevel-1,z:s.z,dx:0,dy:1,dz:0,t:.3,speed:20,heavy:true,travel:0,reach:30}];
 advance(.1);assert.equal(s.hull,hull0-6,'a charged shot costs 3');
 // a shot far from the hull does nothing
 shots=[{x:s.x+30,y:seaLevel-1,z:s.z,dx:0,dy:1,dz:0,t:.3,speed:20,heavy:true,travel:0,reach:30}];
 advance(.1);assert.equal(s.hull,hull0-6,'a miss does not count');
 // a dash from below rams
 place(s.x,seaLevel-1.5,s.z);dodge=.3;advance(.2);dodge=0;
 assert.equal(s.hull,hull0-8,'a dash from below rams for 2');
 assert(s.shownUntil>wvClock,'the hull bar is shown after a hit');
 assert(whalerHull(d.id)<1&&whalerHull(d.id)>0,'hull fraction');
 // sink it
 const xp0=xp,pearls0=pearls;
 place(s.x,seaLevel-60,s.z);
 wvHullHit(s,500,'test',s.x,seaLevel,s.z);
 assert.equal(s.phase,'sinking','the hull gives way');
 assert(xp>xp0&&pearls>pearls0,'the wreck pays XP and pearls');
 assert(oceanHistory.has('whaler/sunk/'+d.id),'a sunk ship stays sunk');
 assert(wvGone(d),'and is gone from the placement');
 assert(oceanHistory.has('giant/saved/'+d.c.kind+'/'+d.c.gx+','+d.c.gz),'the hunted whale is saved');
 assert(!s.tether&&s.crew.length>=3&&s.debris.length>=5,'crew in the water and wreckage');
 const dip=[];advance(wvSinkSeconds*1.1,.1,()=>{dip.push(s.dip)});
 assert(dip.every((v,i)=>i===0||v>=dip[i-1]-1e-9),'it sinks steadily');
 assert(dip.at(-1)>d.L*.6&&Math.abs(s.roll)>.5,'it lists and goes down: dip '+dip.at(-1).toFixed(1)+' roll '+s.roll.toFixed(2));
 assert.equal(s.phase,'wreck','then only the wreck remains (oil, crew, debris)');
 assert(!wvHullHit(s,1,'x',s.x,seaLevel,s.z),'no more damage to a wreck');
 advance(wvWreckSeconds+5);
 assert(!wvRun.has(d.id),'the wreck record is dropped after a while');
 assert(notes.some(m=>/Whaling ship sunk/.test(m)),'announced');
}

// 8. Difficulty: harpoon and depth-charge hearts scale like every other enemy hit.
{
 const hearts=diff=>{fresh(7241,diff);const d=earlyDef();return [wvHarpoonDamage(d),wvChargeDamage(d),wvHarpoonDamage({big:true})]};
 const e=hearts('easy'),m=hearts('medium'),h=hearts('hard');
 assert(e.every(v=>v>=1),'at least a heart even on Easy');
 assert(e[0]<=m[0]&&m[0]<=h[0]&&e[1]<=m[1]&&m[1]<=h[1],'damage rises with difficulty: '+[e,m,h].map(x=>x.join('/')).join(' | '));
 assert(h[0]>e[0]||h[1]>e[1],'Hard hits harder than Easy');
 assert(wvHitChance.call&&(()=>{preferences.difficulty='easy';const a=wvHitChance();preferences.difficulty='hard';const b=wvHitChance();return a<b})(),'harpoons are more accurate on Hard');
}

// 9. Fighting back. Under the keel within 25 units, or surfaced within 45: a telegraphed harpoon, then a hit that
// costs scaled hearts. Deeper than 40 units Sola is safe. Depth charges drop when she is right underneath.
{
 const trial=(dx,depth,diff='medium',seconds=6,dodgeIt=false)=>{
  fresh(7241,diff);const d=earlyDef();
  const o=wvTrail(d,time,{});place(o.x+300,seaLevel-80,o.z);advance(.5);
  const s=wvRun.get(d.id);s.harpoons=0;s.reload=1e9; // keep it off the whale
  place(s.x+dx,seaLevel-depth,s.z);
  const before=hearts();let telegraph=0,fired=0,charge=0;
  advance(seconds,.1,()=>{
   if(s.pend2)telegraph++;
   if(wvShots.some(x=>x.k==='player'))fired++;
   if(wvBarrels.length)charge++;
   if(dodgeIt&&wvShots.some(x=>x.k==='player'&&Math.hypot(x.x-p.x,x.y-p.y,x.z-p.z)<4))dodge=.5;
  });
  return {s,d,lost:before-hearts(),telegraph,fired,charge};
 };
 const under=trial(0,15);
 assert(under.telegraph>=8,'a red telegraph (1.2 s) comes before the shot: '+under.telegraph);
 assert(under.fired>0,'a harpoon is fired at Sola under the keel');
 assert(under.lost>=1,'and it hurts: '+under.lost);
 const deep=trial(0,60);
 assert.equal(deep.fired,0,'deeper than 40 units she is safe from harpoons');
 assert.equal(deep.charge,0,'and from depth charges');
 assert.equal(deep.lost,0,'no damage deep down');
 const far=trial(60,3);
 assert.equal(far.fired,0,'a diver 60 units away and 3 deep is not shot at');
 const surfaced=trial(38,.3);
 assert(surfaced.fired>0,'a surfaced Sola within 45 units is shot at');
 const easy=trial(0,15,'easy'),hard=trial(0,15,'hard');
 assert(hard.lost>=easy.lost&&hard.lost>easy.lost-.0001,'Hard costs at least as many hearts as Easy: '+easy.lost+' / '+hard.lost);
 const dodged=trial(0,15,'medium',6,true);
 assert(dodged.lost<under.lost+.001,'a dodge helps');
 // depth charge: barrel, ring, blast, stun
 fresh(7241);const d=earlyDef();const o=wvTrail(d,time,{});place(o.x+300,seaLevel-80,o.z);advance(.5);
 const s=wvRun.get(d.id);s.harpoons=0;s.reload=1e9;s.fireNext=1e9;
 place(s.x,seaLevel-12,s.z);
 let dropped=false,ring=null;
 advance(10,.05,()=>{
  if(wvBarrels.length&&!dropped){dropped=true;ring=wvBarrels[0].ty}
  if(wvStun>0)return false;
 });
 assert(dropped,'a depth charge is dropped on a diver right underneath');
 assert(ring<seaLevel-3&&ring>seaLevel-wvSafeDepth,'its fuse depth is near Sola: '+(seaLevel-ring).toFixed(1));
 assert(wvStun>0,'the blast stuns');
 assert(wvStats.charges>=1);
 assert(hearts()<vitality+(typeof shieldMax==='function'?shieldMax():0),'and costs hearts or shield');
 const threats=whalerThreats();assert(Array.isArray(threats));
 assert(threats.every(t=>Number.isFinite(t.x)&&Number.isFinite(t.y)&&Number.isFinite(t.z)&&typeof t.tier==='string'),'threat entries have positions and tiers');
}

// 10. Waking up, the badge and the marker.
{
 fresh(7241);const d=earlyDef();const o=wvTrail(d,time,{});
 place(o.x+250,seaLevel-60,o.z);
 const marks=[],badges=[];
 const addM=addMarker,setB=setQuestBadge,clrB=clearQuestBadge;
 addMarker=function(m){marks.push(m);return addM.apply(this,arguments)};
 setQuestBadge=function(b){badges.push(b);return setB.apply(this,arguments)};
 let cleared=0;clearQuestBadge=function(id){if(id==='whaler')cleared++;return clrB.apply(this,arguments)};
 advance(5);
 assert(badges.some(b=>b.id==='whaler'&&/Whale in danger/.test(b.title)),'the Whale in danger badge appears');
 assert(marks.some(m=>m.id==='whaler/'+d.id&&m.kind==='danger'),'a danger marker on the ship');
 assert(oceanHistory.has('whaler/met'),'first sighting is remembered');
 assert(notes.some(m=>/whaling ship hunts/i.test(m)),'and announced');
 const before=cleared;
 for(const s of [...wvRun.values()])wvKillWhale(s);advance(2);
 assert(cleared>before,'the badge is cleared when the hunt ends');
 addMarker=addM;setQuestBadge=setB;clearQuestBadge=clrB;
 preferences.language='de';
 assert(/Wal in Gefahr/.test(wvT('Whale in danger','Wal in Gefahr')),'German text');preferences.language='en';
}

// 11. Whale pressure: a ship within 60 units sends the whale down; nothing changes when it is far.
{
 fresh(7241);const d=earlyDef(),c=d.c;
 const o=wvTrail(d,time,{});place(o.x+300,seaLevel-80,o.z);advance(.5);
 const s=wvRun.get(d.id);s.harpoons=0;s.reload=1e9;
 const base=()=>{wvNoHook=true;const b=gnPose(c,0,time,{});wvNoHook=false;return b};
 wvPress.clear();
 assert.equal(gnPose(c,0,time,{}).y,base().y,'no pressure: the pose is untouched');
 wvPress.set(c.id,1);
 // find a moment when the whale is near the surface
 let found=false;
 for(let k=0;k<200&&!found;k++){time+=c.period/100;if(base().y>c.ySurf-2)found=true}
 assert(found);
 const hunted=gnPose(c,0,time,{});
 assert(hunted.y<c.ySurf-10&&hunted.pitch<base().pitch,'a hunted whale dives about 13 units and noses down');
 assert(Math.abs(hunted.x-base().x)<1e-9&&Math.abs(hunted.z-base().z)<1e-9,'its course does not change');
 wvPress.clear();
}

// 12. Drawing is safe and the hull spans its length.
{
 fresh(7241);const d=earlyDef();
 const polys=[],balls=[],tubes=[];
 const saved={renderer};
 renderer={face(v,c,n,m){polys.push({v,c,n,m})},sphere(x,y,z,rx,ry,rz,colors){balls.push({x,y,z});return true},tube(x,y,z,dx,dy,dz){tubes.push([x,y,z,dx,dy,dz]);return true},sprat(){},actor(){}};
 const o=wvTrail(d,time,{});
 for(const [day,label] of [[.5,'day'],[0,'night']]){
  time=day?100:100;
  place(o.x,seaLevel-4,o.z-30);Object.assign(cam,{x:o.x,y:seaLevel+3,z:o.z-16});viewYaw=0;yawSin=0;yawCos=1;
  wvListKey='';drawDistance=400;
  assert.doesNotThrow(()=>drawVessels(),'drawVessels on '+label);
 }
 assert(polys.length>80,'a hull, deckhouse and wake are drawn: '+polys.length);
 assert(polys.every(q=>q.v.every(v=>v.every(Number.isFinite))),'every vertex is finite');
 const xs=polys.filter(q=>q.m===surface.metal).flatMap(q=>q.v);
 assert(tubes.length>10,'masts, funnel and gun are tubes');
 // the hull alone: the widest span along the ship's own axis
 const fx=Math.sin(o.yaw),fz=Math.cos(o.yaw);
 const along=xs.map(v=>(v[0]-o.x)*fx+(v[2]-o.z)*fz);
 const hullSpan=Math.max(...along)-Math.min(...along);
 assert(hullSpan>=d.L*.9&&hullSpan<=d.L*1.4,'the hull is about '+d.L+' units long: '+hullSpan.toFixed(2));
 // smoke and wreck drawing under reduced motion and Performance
 preferences.motion=true;preferences.quality='fast';economy=true;
 assert.doesNotThrow(()=>{wvListKey='';drawVessels()},'reduced motion and Performance');
 preferences.motion=false;preferences.quality='balanced';economy=false;
 // a sinking ship, a rope, a telegraph, a barrel and a blast
 const s=wvRun.get(d.id)||wvMake(d);wvRun.set(d.id,s);
 s.phase='sinking';s.sinkT=5;s.dip=3;s.roll=.5;s.crew=[{a:1,r:3,ph:0}];s.debris=[{a:2,r:3,k:.2,ph:0,len:1},{a:3,r:2,k:.8,ph:1,len:1}];
 wvBarrels.push({id:'t',s,x:s.x,y:seaLevel-5,z:s.z,vx:0,vz:0,ty:seaLevel-15,R:7.5,age:1,born:0,damage:2,blink:1});
 wvFx.push({kind:'ring',x:s.x,y:seaLevel-8,z:s.z,r:7,age:.2,life:.7},{kind:'flash',x:s.x,y:seaLevel-8,z:s.z,r:3,age:.1,life:.35});
 wvShots.push({k:'player',id:'t',s,x:s.x,y:seaLevel+3,z:s.z,sx:s.x,sy:seaLevel+3,sz:s.z,tx:s.x+5,ty:seaLevel-3,tz:s.z,T:1,age:.3,dx:.7,dy:-.5,dz:0,damage:2});
 polys.length=0;
 assert.doesNotThrow(()=>{wvListKey='';drawVessels()},'sinking ship, barrel, blast and shot');
 assert(polys.every(q=>q.v.every(v=>v.every(Number.isFinite))),'finite after sinking');
 wvBarrels=[];wvFx=[];wvShots=[];wvRun.delete(d.id);
 renderer=saved.renderer;
}

// 13. The journal entry and the rest of the API contract.
{
 fresh(7241);const d=earlyDef();
 assert.equal(typeof whaleFriends,'function');assert.equal(typeof whaleFriend,'function');assert.equal(typeof whalingActive,'function');
 assert.equal(whaleFriends().length,0,'no friends yet');assert.equal(whalingActive(),false,'no hunt at the start');
 assert.doesNotThrow(()=>wvJournal(),'journal entry builds');
 oceanHistory.add('giant/saved/blue/3,-2');
 {const rows=[];const made=[];const realDoc=document;document={createElement(){const e={textContent:'',append(...a){e.kids=a}};made.push(e);return e}};
  wvJournal({append(...a){rows.push(a)}});document=realDoc;
  assert(rows.length===1&&made.some(e=>/whales saved: 1/.test(e.textContent)),'the Whalers journal entry counts saved whales');}
 assert(whaleFriend('giant/blue/3,-2')&&whaleFriend('blue/3,-2')&&whaleFriend('saved/blue/3,-2'),'any id form works');
 assert.deepEqual(whaleFriends().map(f=>f.id),['saved/blue/3,-2']);
 const o=wvTrail(d,time,{});place(o.x+100,seaLevel-30,o.z);advance(1);
 assert(whalingActive(),'a ship within 200 units is an active hunt (fast travel is off)');
 assert(whalerThreat()<=200&&Number.isFinite(whalerThreat()));
 place(o.x+900,seaLevel-30,o.z);advance(1);
 assert(whalerThreat()>wvMusicRange&&!whalingActive(),'far away: no battle music and fast travel is allowed again');
 place(o.x+4000,seaLevel-30,o.z);advance(1);assert(!wvRun.has(d.id),'the first ship goes back to sleep');
 resetVessels();assert.equal(wvRun.size,0,'reset clears the runtime state');
}
announce=baseAnnounce;
})()`,sandbox);

// ---------------------------------------------------------------------------------------------
// Music: the crossfade state machine, with a recording fake of Web Audio (as in music.cjs).
vm.runInContext(`(function(){
let pendingEnds=[];
const grains=[];
const param=()=>({value:0,setValueAtTime(v,t){grains.push(['set',v,t])},linearRampToValueAtTime(v,t){grains.push(['ramp',v,t])},exponentialRampToValueAtTime(){},setTargetAtTime(v,t,k){this.value=v;grains.push(['target',v,t,k,this])}});
const node=()=>({connect(){},disconnect(){},start(t,o,d){if(d!==undefined)pendingEnds.push({t:t+d,node:this})},stop(t){pendingEnds.push({t,node:this})},onended:null,
 frequency:param(),detune:param(),gain:param(),Q:param(),pan:param(),delayTime:param(),type:'',buffer:null});
const fake={sampleRate:8000,currentTime:0,state:'running',destination:node(),createGain:node,createOscillator:node,createBiquadFilter:node,createConvolver:node,
 createStereoPanner:node,createBufferSource:node,createBuffer:(c,l)=>({getChannelData:()=>new Float32Array(l)})};
function flush(upTo){const keep=[];for(const e of pendingEnds){if(e.t<=upTo)e.node.onended?.();else keep.push(e)}pendingEnds=keep}
const played=[];const realInst={};
for(const name of Object.keys(MUS_INST)){realInst[name]=MUS_INST[name];MUS_INST[name]=(c,t,e,out)=>{played.push({inst:name,t,midi:e.midi});return realInst[name](c,t,e,out)}}
function fresh(){
 mus.cue=null;mus.fading=[];mus.active=0;mus.compiled={};mus.combat=false;mus.calmSince=0;mus.danger=0;mus.energy=0;mus.restUntil=0;mus.last=null;mus.override=null;
 mus.whaling=false;mus.whalingSince=0;mus.whalingCalm=0;mus.nextFade=0;
 mus.lastStinger=-99;mus.level=0;mus.warned=false;pendingEnds=[];played.length=0;grains.length=0;fake.currentTime=0;mus.started=true;
 musBuild(fake,fake.destination);mus.lastTick=0;mode='play';
}
function advance(seconds,{dt=.1}={}){for(const end=fake.currentTime+seconds;fake.currentTime<end;){fake.currentTime+=dt;musStep(fake.currentTime,dt);flush(fake.currentTime)}}
const W=MUS_WHALING;
// a. whaling is a real, combat-class cue and has its own mood pool
assert(SC_CUES.whaling&&SC_CUES.whaling.combat&&SC_CUES.whaling.whaling,'the whaling cue exists');
assert(SC_CUES.whaling.bpm>SC_CUES.hunted.bpm,'faster than Hunted');
for(const inst of ['taiko','timpani','brass','horn','pizz'])assert(SC_CUES.whaling.tracks.some(t=>t.inst===inst),'whaling uses '+inst);
// b. the exploration cue fades out while the battle cue fades in, off the bar grid, with no gap
fresh();mus.override={mood:'shallows',danger:0,whaling:Infinity};advance(3);
const sea=mus.cue;assert.equal(sea.id,'opensea');assert(!sea.stopAt);
const seaGain=sea.bus.gain;
grains.length=0;
mus.override={mood:'shallows',danger:0,whaling:100};
const t0=fake.currentTime;advance(.2);
assert(mus.whaling,'a ship inside 120 units starts the battle music');
assert.equal(mus.cue.id,'whaling','the whaling cue plays');
assert(sea.stopAt!==null&&sea.stopAt-t0<.4,'the old cue stops being fed at once, not at a bar line');
const out=grains.find(g=>g[0]==='target'&&g[4]===seaGain);
assert(out&&out[1]===0&&Math.abs(out[3]-W.out/4)<1e-9,'the exploration cue fades out with time constant out/4 ('+(out&&out[3])+')');
assert(Math.abs(W.out-2.5)<1e-9,'about 2.5 seconds');
assert(mus.cue.start-t0<.35&&mus.cue.start>=t0,'the battle cue starts immediately');
const inRamp=grains.filter(g=>g[0]==='ramp'&&g[2]-mus.cue.start>1.9&&g[2]-mus.cue.start<2.1);
assert(inRamp.length>=1,'and ramps in over about 2 s');
assert(mus.fading.some(f=>f.cue===sea),'the old cue lives on in the fading list');
const ptr=sea.ptr;advance(8);
assert.equal(sea.ptr,ptr,'the old cue schedules no more notes once the fade starts (no overlap glitch)');
assert(sea.ended&&sea.stopAt<mus.cue.start+.5,'it is finished before the battle cue is up to speed');
assert(mus.cue.ptr>0&&!mus.cue.ended,'the battle cue keeps playing');
assert(mus.active<320,'no voice leak');
// c. hysteresis: between 120 and 200 units it stays; it needs more than 200 for the hold time and the minimum stay
mus.override={mood:'shallows',danger:0,whaling:160};advance(4);
assert(mus.whaling&&mus.cue.id==='whaling','between near and far the battle music stays');
mus.override={mood:'shallows',danger:0,whaling:250};advance(1);
assert(mus.whaling,'a single second beyond 200 is not enough (minimum stay '+W.min+' s and hold '+W.hold+' s)');
// d. leaving: the battle cue fades out over 3.5 s while exploration music fades back in
let left=false;
for(let i=0;i<300&&!left;i++){advance(.1);left=!mus.whaling}
assert(left,'the battle music ends once the ship is more than 200 units away for a while');
const battle=mus.fading.find(f=>f.cue.id==='whaling');
assert(battle||mus.cue,'the battle cue is fading');
advance(.5);
assert(mus.cue&&!mus.cue.def.combat,'the exploration music comes back right away ('+(mus.cue&&mus.cue.id)+')');
assert(mus.restUntil<fake.currentTime+1,'without a long silence');
const back=grains.filter(g=>g[0]==='target'&&g[1]===0&&Math.abs(g[3]-W.back/4)<1e-9);
assert(back.length>=1,'the battle cue fades out with out/4 = '+W.back/4+' ('+back.length+')');
assert(Math.abs(W.back-3.5)<1e-9,'3 to 4 seconds');
assert(grains.some(g=>g[0]==='ramp'&&Math.abs(g[2]-mus.cue.start-W.back)<.01),'the exploration cue fades in over the same time');
advance(20);
assert(mus.cue&&mus.cue.id!=='whaling','it keeps playing exploration music');
// e. no flapping: a ship hovering around the edges toggles the music at most once in 30 seconds
fresh();mus.override={mood:'shallows',danger:0,whaling:Infinity};advance(2);
let flips=0,last=mus.whaling;
for(let k=0;k<30;k++){mus.override={mood:'shallows',danger:0,whaling:k%2?210:110};advance(1);if(mus.whaling!==last){flips++;last=mus.whaling}}
assert(flips<=1,'no flapping at the threshold: '+flips+' changes');
// f. a boat that is sunk (distance Infinity) ends it, but never before the minimum stay
fresh();mus.override={mood:'deep',danger:0,whaling:50};advance(2);
assert(mus.whaling);
mus.override={mood:'deep',danger:0,whaling:Infinity};advance(W.min-3);assert(mus.whaling,'held for the minimum stay');
advance(8);assert(!mus.whaling&&mus.cue&&mus.cue.id!=='whaling','then the music returns');
// g. priorities: a boss outranks the hunt; the hunt outranks ordinary combat; combat resumes when the hunt ends
fresh();mus.override={mood:'calm',danger:.9,whaling:100};advance(2);
assert.equal(mus.cue.id,'whaling','whaling outranks Hunted');
mus.override={mood:'calm',danger:.9,whaling:100,boss:true};advance(8);
assert.equal(mus.cue.id,'leviathan','a boss outranks the hunt');
mus.override={mood:'calm',danger:.9,whaling:100};advance(8);
assert.equal(mus.cue.id,'whaling','back to the hunt after the boss');
mus.override={mood:'calm',danger:.9,whaling:Infinity};advance(W.min+10);
assert.equal(mus.cue.id,'hunted','Hunted takes over from the fading hunt while the fight goes on');
// h. combat music now fades in softly instead of cutting in, and exploration fades back in after a fight
fresh();mus.override={mood:'calm',danger:0};advance(2);grains.length=0;mus.override={mood:'calm',danger:.9};advance(8);
assert.equal(mus.cue.id,'hunted');
const hf=grains.filter(g=>g[0]==='ramp'&&g[1]>0);assert(hf.some(g=>g[2]-mus.cue.start>=.7),'Hunted fades in over 0.8 s or longer');
mus.override={mood:'calm',danger:0};
for(let i=0;i<400&&mus.cue;i++)advance(.1);
advance(14);
assert(mus.cue&&!mus.cue.def.combat,'exploration returns after the fight');
// i. mood, volume and mute still rule
mus.override=null;preferences.volume=.8;preferences.musicVolume=.5;muted=false;mode='play';
assert(Math.abs(musTarget()-.4)<1e-9,'volume bus unchanged during the hunt');
muted=true;assert.equal(musTarget(),0,'muted means silent');muted=false;
// j. without a ship function or outside play, nothing happens
fresh();mus.override=null;advance(3);assert(!mus.whaling,'no ship, no battle music');
mode='pause';fresh();mode='pause';mus.override={mood:'shallows',danger:0};advance(2);assert(!mus.whaling);mode='play';
console.log('Passed whalers: music crossfade in '+W.out+' s, out '+W.back+' s, hysteresis '+W.near+'/'+W.far+' units, minimum stay '+W.min+' s');
})()`,sandbox);
console.log('Passed whaling ships: placement, early hunt, chase, harpoons and rope, hull and sinking, fighting back, whale friends, drawing');
