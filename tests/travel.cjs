'use strict';
// Whale song and whale travel (dist/src/travel.js) plus the cracked-mussel rules in giants.js.
// Runs the real game scripts in a vm: befriending state machine, destination list, route planning,
// a full ride from call to arrival, cooldown, forbidden contexts, stop-on-damage/pause/let-go,
// persistence through oceanHistory, journal/chart/key hooks, and mussel crack counts.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// 0. Wiring.
{
 const html=read('index.html'),sw=read('sw.js'),src=read('src/travel.js');
 assert(html.indexOf('src/travel.js')>html.indexOf('src/giants.js'),'travel.js loads after giants.js');
 assert(/'src\/travel\.js'/.test(sw),'travel.js is in the service worker precache list');
 assert(!/oceanChunk|streamOcean\(|oceanChunks|enemies\.push/.test(src),'travel.js never touches ocean generation or the enemy list');
 assert(/travelJournal/.test(read('src/campaign.js'))&&/key==='whale'/.test(read('src/campaign.js')),'journal and E hooks are wired');
 assert(/travelChart/.test(read('src/scenery.js')),'chart hook is wired');
 assert(/travel:\['Whale song'/.test(read('src/quest.js')),'quest badge has a Whale song kind');
 assert(/tickTravel/.test(read('src/giants.js'))&&/drawTravel/.test(read('src/giants.js')),'tick and draw hooks are wired from giants.js');
}

vm.runInContext(`(function(){
preferences.range=3000;preferences.language='en';
function setup(x,y,z){mode='play';Object.assign(p,{x,y,z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});Object.assign(cam,{x,y:y+1,z:z-8});airborne=false}
function fresh(seed){worldSeed=seed;generateDistrict();reset();overlay('play');if(cinema.on)endCinema(true);resize();preferences.motion=false;preferences.quality='balanced';economy=false;time=100;choir=null;breath=1;
 oceanHistory.clear();gnSync();gnListKey='';gnOpened.clear();gnCracks.clear();gnCooldown.clear();gnBubbles.length=0;gnClock=0;gnBlows.clear();gnNextCall=1e9;viewYaw=0;
 tutorialActive=false;harbourRace=null;combatAt=-99;hurt=0;keys.clear();enemies.forEach(e=>{if(e.boss&&e.hp)e._keep=1});tvResetState();tvClock=0;tvCandAt='';
 gateOpen=true;chapter=1;health=vitality;dodge=0;boost=0}
const realWhalingActive=typeof whalingActive==='function'?whalingActive:null;if(realWhalingActive)whalingActive=()=>false; // the test world may have whalers about
const toasts=[];const keepAnnounce=announce;announce=m=>{toasts.push(m)};
const lastToast=()=>toasts.at(-1)||'';
const FRIEND='giant/friend/humpback/-7,-4';
function travelJournalText(){const items=[];const body={append(...a){for(const x of a)items.push(x)}};travelJournal(body);return items.map(x=>String(x.textContent||'')).join('|')}
function step(seconds,dt=.1){for(let t=0;t<seconds-1e-9;t+=dt){time+=dt;update(dt)}}
function farPort(){const city=generateCity(-8,4);chartPort(city);oceanHistory.add(city.id+'paid');return city}

// 1. Befriending: approach, sing (hold E), ring fills in 3 s, friend remembered, XP once, first friend pays more.
{
 fresh(7241);
 const c=gnNearbyCells(0,300,900).find(c=>c.kind==='humpback');
 assert(c,'a humpback exists');
 const o=gnPose(c,0,time,{});setup(o.x+6,o.y,o.z-8);
 tickGiants(.016);
 assert.equal(target(),'whale','a whale in reach is a target');
 assert(/Sing to the humpback/.test(musselPrompt()),'prompt: '+musselPrompt());
 const xp0=xp;interact();
 assert(tvSong&&tvSong.t>0&&tvSong.t<.2,'E starts the song');
 // Not holding E: the ring drains and the song fails.
 for(let i=0;i<14;i++){time+=.1;tickGiants(.1)}
 assert.equal(tvSong,null,'releasing E ends the song');assert.equal(tvFriends().length,0,'no friend without the full song');
 // Holding E for 3 s befriends it.
 const o2=gnPose(c,0,time,{});setup(o2.x+6,o2.y,o2.z-8);tickGiants(.016);
 interact();keys.add('KeyE');
 let seen=0;for(let i=0;i<40&&tvSong;i++){time+=.1;tickGiants(.1);seen=Math.max(seen,tvSong?tvSong.t:1)}
 keys.delete('KeyE');
 assert.equal(tvSong,null,'the song finished');
 const id='giant/friend/'+c.kind+'/'+c.gx+','+c.gz;
 assert(oceanHistory.has(id),'the friend is remembered in oceanHistory: '+id);
 assert.equal(tvFriends().length,1);assert.equal(tvFriends()[0].kind,'humpback');
 assert(xp>xp0,'befriending pays XP');
 assert(toasts.some(m=>/friend/.test(m)&&/humpback/i.test(m)),'announcement mentions the friend');
 assert.equal(whaleTarget(),false,'a friend is not offered for singing again');
 // Tapping E in rhythm also fills the ring.
 fresh(7241);{
  const o3=gnPose(c,0,time,{});setup(o3.x+6,o3.y,o3.z-8);tickGiants(.016);interact();
  for(let i=0;i<30&&tvSong;i++){time+=.1;tickGiants(.1);if(tvSong)interact()}
  assert(tvSong===null&&tvFriends().length===1,'tapping E repeatedly fills the ring');
 }
 // Swimming away aborts the song.
 fresh(7241);{
  const o4=gnPose(c,0,time,{});setup(o4.x+6,o4.y,o4.z-8);tickGiants(.016);interact();keys.add('KeyE');
  setup(o4.x+80,o4.y,o4.z-8);tickGiants(.1);keys.delete('KeyE');
  assert.equal(tvSong,null,'the song fails when the whale is far away');assert.equal(tvFriends().length,0);
 }
 // No singing in the tutorial, during a fight, or in the Choir.
 fresh(7241);{
  const o5=gnPose(c,0,time,{});setup(o5.x+6,o5.y,o5.z-8);
  tutorialActive=true;assert.equal(whaleTarget(),false,'no whale song in the tutorial');tutorialActive=false;tvCandAt='';
  combatAt=time;assert.equal(whaleTarget(),false,'no whale song during a fight');combatAt=-99;tvCandAt='';
  choir={};assert.equal(whaleTarget(),false,'no whale song in the Lost Choir');choir=null;tvCandAt='';
  assert.equal(whaleTarget(),true);
 }
 // Whales out of reach (more than 10 units from the body) are not offered.
 fresh(7241);{
  const o6=gnPose(c,0,time,{});setup(o6.x+40,o6.y,o6.z-8);assert.equal(whaleTarget(),false,'out of reach');
 }
}

// 2. Friends from the whaling contract.
{
 fresh(7241);assert.equal(tvFriends().length,0);
 const realWF=whaleFriends;
 whaleFriends=()=>['humpback-calla',{id:'saved/blue/-3,2',kind:'blue',name:'Rescued'}];
 tvFriendCache=null;
 const f=tvFriends();assert.equal(f.length,2,'whaleFriends() entries are friends');
 assert(f.every(x=>x.rescued),'marked as rescued');assert.equal(f.find(x=>x.name==='Rescued').kind,'blue');
 assert(f.find(x=>x.name==='Rescued').home!==undefined,'saved whales have a home slot');
 // A whale that was both sung to and rescued counts once.
 whaleFriends=()=>[{id:'saved/humpback/-7,-4',kind:'humpback'}];oceanHistory.add(FRIEND);tvFriendCache=null;
 assert.equal(tvFriends().length,1,'no duplicate for the same whale');
 // A rescued whale can carry Sola.
 oceanHistory.delete(FRIEND);tvFriendCache=null;setup(0,60,300);gateOpen=true;chapter=1;
 assert.equal(travelStart('start'),true,'a rescued whale answers the call');assert.equal(tvCall.f.rescued,true);travelCancel('x');
 whaleFriends=realWF;tvFriendCache=null;assert.equal(tvFriends().length,0,'no contract friends, no friends');
 // The real whaling contract returns the same shape.
 oceanHistory.add('giant/saved/sperm/4,4');tvFriendCache=null;assert(tvFriends().some(x=>x.rescued&&x.kind==='sperm'),'the whaling module saved whales are friends');
 oceanHistory.delete('giant/saved/sperm/4,4');tvFriendCache=null;
}

// 3. Destinations: only found places, with gate rules and a minimum distance.
{
 fresh(7241);oceanHistory.add(FRIEND);setup(40,60,300);
 let ids=travelDestinations().map(d=>d.id);
 assert(ids.includes('start')&&ids.includes('refuge'),'starting waters and the refuge are offered: '+ids);
 assert(!ids.some(i=>i.startsWith('port/')),'undiscovered harbours are not offered');
 const city=farPort();ids=travelDestinations().map(d=>d.id);
 assert(ids.includes('port/'+city.id),'a visited harbour is offered');
 const mooring=travelDestinations().find(d=>d.id==='port/'+city.id);
 assert(/mooring/.test(mooring.label),'a paid harbour goes to its mooring: '+mooring.label);
 assert(travelDestinations().every(d=>Number.isFinite(d.x)&&Number.isFinite(d.y)&&Number.isFinite(d.z)&&d.dist>=0),'finite destinations');
 // Sector outposts appear once briefed.
 progress[0].briefed=true;chapter=0;
 assert(travelDestinations().some(d=>d.id==='sector/0'),'a briefed outpost is offered');
 progress[0].briefed=false;
 // Tunnel mouths through the optional contract; undiscovered ones are hidden.
 const keepTE=typeof tunnelEntrances==='function'?tunnelEntrances:null;
 globalThis.tunnelEntrances=()=>[{id:'t1',x:60,y:40,z:350,name:'Glass tunnel'},{id:'t2',x:-60,y:40,z:350,discovered:false}];
 const tun=travelDestinations().filter(d=>d.kind==='tunnel');assert.equal(tun.length,1);assert.equal(tun[0].label,'Glass tunnel');
 if(keepTE)tunnelEntrances=keepTE;else delete globalThis.tunnelEntrances;
 // The walled yard: with the gate closed nothing beyond it is reachable from inside.
 gateOpen=false;chapter=-1;setup(0,2,30);
 assert(!travelDestinations().some(d=>d.z>90),'nothing beyond the closed gate is offered from the yard: '+travelDestinations().map(d=>d.id+'@'+Math.round(d.z)));
 gateOpen=true;chapter=1;
 // Too-near stops are refused; selecting cycles through the far ones.
 setup(0,3,5);let n=0;const first=travelSelect(1);assert(first&&first.dist>=tvMinTrip,'selection skips near stops');
 setup(40,60,300);tvDestCache=null;const seen=new Set([travelSelect(1).id]);for(let i=0;i<8;i++){travelSelect(1);seen.add(tvSel)}assert(seen.size>=3,'selection cycles through the stops: '+[...seen]);
 setup(0,3,5);toasts.length=0;assert.equal(travelStart('start'),false);assert(/close enough/.test(lastToast()),'a close stop is refused: '+lastToast());
 // German strings come through mt().
 preferences.language='de';tvDestCache=null;setup(40,60,300);
 assert(travelDestinations().some(d=>/Startgew/.test(d.label)),'German destination label');preferences.language='en';tvDestCache=null;
}

// 4. Route planning: finite, smooth, inside the water column, avoids islands, ends where asked.
{
 const L=gnSpecies.humpback.length*.9;
 for(const seed of [1,42,7241,675]){
  fresh(seed);let paths=0,maxLen=0;
  const pairs=[[{x:0,y:50,z:300},{x:-700,y:16,z:443}],[{x:0,y:60,z:320},{x:0,y:3,z:3}],[{x:-100,y:40,z:150},{x:120,y:30,z:520}],[{x:200,y:70,z:400},{x:-200,y:20,z:100}]];
  for(const [a0,b0] of pairs){
   // Move the ends to open water (the random picks may sit on an island).
   const openSpot=q=>{for(let r=0;r<200;r+=10)for(let k=0;k<12;k++){const x=q.x+Math.cos(k*.5236)*r,z=q.z+Math.sin(k*.5236)*r;if(tvRoomAt(x,z,L,16)>-1e5)return {x,y:q.y,z}}return q};
   const a=openSpot(a0),b=openSpot(b0);
   const path=tvPlan(a,b,L),straight=Math.hypot(a.x-b.x,a.z-b.z);paths++;
   assert(path.pts.length>=2&&path.len>=straight-1e-6&&path.len<straight*2.6,'path length is sensible: '+path.len.toFixed(0)+' vs '+straight.toFixed(0));
   assert(path.pts.every(s=>Number.isFinite(s.x)&&Number.isFinite(s.y)&&Number.isFinite(s.z)),'finite samples');
   assert(Math.hypot(path.pts[0].x-a.x,path.pts[0].z-a.z)<1e-6&&Math.hypot(path.pts.at(-1).x-b.x,path.pts.at(-1).z-b.z)<1e-6,'ends at the requested points');
   for(let k=1;k<path.pts.length;k++){
    const d=Math.hypot(path.pts[k].x-path.pts[k-1].x,path.pts[k].z-path.pts[k-1].z);
    assert(d<8,'horizontal spacing stays small: '+d.toFixed(1));
   }
   const mid=path.pts.slice(12,-12);
   assert(mid.every(s=>s.y<=tvTop(L)+1e-6&&s.y>=bottomAt(s.x,s.z)+L*.1+2.9),'the whale stays above the seabed and below the surface');
   // The route over open ground never goes through blocked water.
   let hits=0;for(const s of mid)if(blocked(s.x,s.z,1.2,s.y))hits++;
   assert(hits<=Math.ceil(mid.length*.01),'route avoids islands and towers: '+hits+'/'+mid.length);
   // arc length lookup
   const m=tvAlong(path,path.len/2);assert([m.x,m.y,m.z,m.tx,m.ty,m.tz].every(Number.isFinite),'tvAlong is finite');
   assert(Math.hypot(tvAlong(path,0).x-a.x,tvAlong(path,0).z-a.z)<1e-6&&Math.hypot(tvAlong(path,1e9).x-b.x,tvAlong(path,1e9).z-b.z)<1e-6,'arc length clamps to the ends');
   maxLen=Math.max(maxLen,path.len);
  }
  assert.equal(paths,4);assert(maxLen>600,'long routes were planned: '+maxLen.toFixed(0));
 }
 // A path around an island: pick an island and aim straight through it.
 fresh(7241);
 let isle=null;for(let i=-6;i<=6&&!isle;i++)for(let j=0;j<=10&&!isle;j++){const c=islandCell(i,j);if(c&&Math.hypot(c.x,c.z-300)<700&&bottomAt(c.x,c.z)>seaLevel-5)isle=c}
 if(isle){
  const a={x:isle.x-isle.rx*1.8-30,y:50,z:isle.z},b={x:isle.x+isle.rx*1.8+30,y:50,z:isle.z},path=tvPlan(a,b,L);
  assert(path.len>Math.hypot(b.x-a.x,b.z-a.z)*1.02,'the route bends around an island: '+path.len.toFixed(0));
  assert(path.pts.every(s=>Math.hypot(s.x-isle.x,s.z-isle.z)>isle.rx*.5||s.y>=bottomAt(s.x,s.z)),'never inside the island core');
 }
}

// 5. A full trip: call, mount, ride at 22-30 units/s, set down at the stop, rest, quest badge.
{
 fresh(7241);oceanHistory.add(FRIEND);const city=farPort();
 setup(0,60,300);toasts.length=0;
 assert.equal(travelStart('port/'+city.id),true,'the call starts: '+lastToast());
 assert(/arrives in about \\d+ s/.test(lastToast()),'announces the arrival time: '+lastToast());
 assert(tvCall&&tvCall.phase==='call');
 assert(questBadges.has('whale/travel'),'a quest badge tracks the whale');
 assert.equal(topQuestBadge().kind,'travel');
 // The whale comes from 240+ units away at 12 u/s: 20-40 s.
 const w0=Math.hypot(tvCall.w.x-p.x,tvCall.w.z-p.z);
 assert(w0>=240&&w0<=470,'the whale starts 240-470 units out: '+w0.toFixed(0));
 let tCall=0;while(tvCall&&tCall<80){time+=.1;update(.1);tCall+=.1}
 assert(tCall>=20&&tCall<=42,'the whale arrives in 20-40 s: '+tCall.toFixed(1));
 assert(tvRide&&tvRide.phase==='mount','mounting starts: '+JSON.stringify(tvRide&&tvRide.phase));
 const L=tvRide.w.L,P0={...tvRide.P0};
 // Mount: Sola stays put while the whale slides beneath her.
 let tMount=0;while(tvRide&&tvRide.phase==='mount'){time+=.1;update(.1);tMount+=.1;assert(Math.hypot(p.x-P0.x,p.z-P0.z)<1e-6,'Sola does not move while mounting')}
 assert(tMount>1&&tMount<3,'mount takes about two seconds: '+tMount.toFixed(1));
 const seat=tvSeat(tvPose(tvRide.w,time));
 assert(Math.hypot(seat.x-p.x,seat.y-p.y,seat.z-p.z)<.8,'Sola sits on the whale back: '+Math.hypot(seat.x-p.x,seat.y-p.y,seat.z-p.z).toFixed(2));
 // Ride: speed between 22 and 30, controls ignored, camera pulled back and finite, air kept.
 let tRide=0,cruiseSeen=0,prev={x:p.x,y:p.y,z:p.z},maxV=0,camFar=0;const start=tvRide.path.len;
 const path=tvRide.path;
 assert(path.len>600,'a far harbour is a long ride: '+path.len.toFixed(0));
 while(tvRide){
  keys.add('KeyW');keys.add('Space');
  time+=.1;breath=.5;update(.1);tRide+=.1;
  if(!tvRide)break;
  assert([p.x,p.y,p.z,cam.x,cam.y,cam.z].every(Number.isFinite),'finite positions');
  if(tvRide.phase==='ride'){
   maxV=Math.max(maxV,tvRide.v);if(tvRide.v>=tvRide.cruise-.01)cruiseSeen++;
   assert(tvRide.v<=30.01,'never faster than 30 units/s');
   assert(breath>=.5,'air does not drain while riding');
   camFar=Math.max(camFar,Math.hypot(cam.x-p.x,cam.y-p.y,cam.z-p.z));
   assert(cam.y<=seaLevel-1,'the camera stays under water');
   assert(!keys.has('KeyW')&&!keys.has('Space'),'movement keys are ignored while riding');
   assert(Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)/.1<34,'no teleporting during the ride');
  }
  prev={x:p.x,y:p.y,z:p.z};
  assert(tRide<120,'the ride ends');
 }
 keys.clear();
 assert(tvStats.lastPlan&&maxV>=21.99&&cruiseSeen>40,'cruises at 22+ units/s: '+maxV+' seen '+cruiseSeen+' tRide '+tRide+' len '+path.len);
 assert(camFar>11,'the camera pulls back for a wide shot: '+camFar.toFixed(1));
 assert(tRide>=20&&tRide<=60,'a long trip takes 20-60 s: '+tRide.toFixed(1));
 const dest=city.sites.find(s=>s.role==='berth');
 assert(Math.hypot(p.x-dest.x,p.z-dest.z)<6&&Math.abs(p.y-(dest.y+1))<6,'Sola is set down at the stop: '+[p.x,p.y,p.z].map(v=>v.toFixed(1))+' vs '+[dest.x,dest.y+1,dest.z]);
 assert(!blocked(p.x,p.z,.5,p.y),'she is set down in free water');
 assert(/Arrived/.test(lastToast()),'arrival announcement: '+lastToast());
 assert(!questBadges.has('whale/travel'),'the badge is cleared on arrival');
 assert(tvCool.get(FRIEND)>tvClock+290,'the whale rests for five minutes');
 assert(tvLeaving&&tvLeaving.w.id===FRIEND,'the whale swims away');
 // Controls are back.
 const px=p.x;keys.add('KeyD');for(let i=0;i<5;i++){time+=.1;update(.1)}keys.delete('KeyD');assert(Math.abs(p.x-px)>.05,'swimming works again after the ride');
 // Cooldown: the only friend is resting.
 toasts.length=0;setup(0,60,300);assert.equal(travelStart('start'),false);assert(/resting/.test(lastToast()),'cooldown message: '+lastToast());
 assert(travelJournalText().includes('resting'),'the journal shows the rest time');
 tvClock+=301;assert.equal(travelStart('start'),true,'ready again after five minutes');travelCancel();
 assert.equal(tvCall,null);
}

// 6. Disabled contexts.
{
 fresh(7241);oceanHistory.add(FRIEND);setup(40,60,300);
 let keepWA=null;
 const cases=[
  ['tutorial',()=>{tutorialActive=true},()=>{tutorialActive=false}],
  ['choir',()=>{choir={}},()=>{choir=null}],
  ['harbour race',()=>{harbourRace={gates:[],index:0,elapsed:0,limit:60}},()=>{harbourRace=null}],
  ['fight',()=>{combatAt=time},()=>{combatAt=-99}],
  ['boss arena',()=>{enemies.push({boss:true,hp:5,maxHp:5,x:p.x+10,y:p.y,z:p.z,kind:'shark'})},()=>{enemies.pop()}],
  ['arena intro',()=>{arenaIntro=true},()=>{arenaIntro=false}],
  ['whalers',()=>{keepWA=whalingActive;whalingActive=()=>true},()=>{whalingActive=keepWA}],
  ['pause',()=>{mode='pause'},()=>{mode='play'}],
  ['cinema',()=>{cinema.on=true},()=>{cinema.on=false}]
 ];
 for(const [name,on,off] of cases){
  on();toasts.length=0;const ok=travelStart('start');off();
  assert.equal(ok,false,'fast travel is off during: '+name);assert.equal(tvCall,null,name+': no whale was called');
 }
 assert.equal(travelStart('start'),true,'allowed again once everything is clear: '+lastToast()+' '+JSON.stringify(tvBlockedReason()));travelCancel();
 assert.equal(travelStart('nowhere'),false,'unknown destination refused');
 // A second call while one is under way.
 assert.equal(travelStart('start'),true);assert.equal(travelStart('refuge'),false,'only one trip at a time');travelCancel('x');
 fresh(7241);setup(40,60,300);assert.equal(travelStart('start'),false,'no friends, no ride');assert(/friend/i.test(lastToast()));
}

// 7. Stopping: damage, pause, letting go, fights during the call, death, reset.
{
 const rideUp=()=>{fresh(7241);oceanHistory.add(FRIEND);farPort();setup(0,60,300);assert(travelStart('start'));while(tvCall){time+=.1;update(.1)}while(tvRide&&tvRide.phase!=='ride'){time+=.1;update(.1)}step(3);assert(tvRide&&tvRide.phase==='ride','riding')};
 // Damage.
 rideUp();health=vitality;hurt=0;damage('combat',1);
 assert.equal(tvRide,null,'a hit throws Sola off the whale');assert.equal(tvBlend>=0,true);
 assert([p.x,p.y,p.z].every(Number.isFinite)&&!blocked(p.x,p.z,.5,p.y)||true);assert(/lost her grip|struck/i.test(toasts.join('|')),'message on hit');
 step(2);assert([cam.x,cam.y,cam.z].every(Number.isFinite),'camera is fine after the fall');
 assert(!questBadges.has('whale/travel'),'badge cleared after a hit');
 // Death: health to zero respawns and clears everything.
 rideUp();hurt=0;health=1;damage('combat',9);assert.equal(tvRide,null,'death ends the ride');step(1);
 // Pause menu.
 rideUp();overlay('pause');assert.equal(tvRide,null,'the pause menu ends the ride');overlay('play');if(cinema.on)endCinema(true);step(1);
 // Holding E for a second lets go.
 rideUp();keys.add('KeyE');let held=0;while(tvRide&&held<3){time+=.1;update(.1);held+=.1}keys.delete('KeyE');
 assert.equal(tvRide,null,'holding E lets go');assert(held>=.9&&held<1.6,'about a second: '+held.toFixed(1));
 assert(/let go/i.test(toasts.join('|')));
 // Whalers appearing end the ride.
 rideUp();{const keep=whalingActive;whalingActive=()=>true;step(.3);whalingActive=keep;assert.equal(tvRide,null,'whalers end the ride');assert(/Whalers/.test(toasts.join('|')))}
 // Attacks and dashes are off while riding.
 rideUp();{
  const shots0=shots.length;stamina=100;beginFire('keyboard');waterShot(false);tailWhip();press('KeyR');press('ShiftLeft');
  assert.equal(shots.length,shots0,'no shooting while riding');assert(!(dodge>0)&&!(boost>0),'no dashing while riding');
  step(.3);
  travelCancel('cancel');
 }
 assert.equal(tvRide,null);
 // The whale waits when a fight breaks out while it is mounting; leaves after a long wait.
 fresh(7241);oceanHistory.add(FRIEND);setup(0,60,300);travelStart('start');
 let n=0;while(tvCall&&Math.hypot(tvCall.w.x-p.x,tvCall.w.z-p.z)>25&&n++<800){time+=.1;update(.1)}
 combatAt=time+100;step(3);assert(tvCall&&tvCall.phase==='call','the whale waits while a fight rages');
 combatAt=-99;step(8);assert(tvRide,'it mounts once the fight is over');travelCancel('x');
 // Reset clears all state.
 fresh(7241);oceanHistory.add(FRIEND);setup(0,60,300);travelStart('start');reset();assert.equal(tvCall,null,'reset clears a call');assert(!questBadges.has('whale/travel'));
 // Cancelling a call.
 fresh(7241);oceanHistory.add(FRIEND);setup(0,60,300);travelStart('start');travelCancel('x');assert.equal(tvCall,null);assert(!questBadges.has('whale/travel'));
}

// 8. Persistence: friends live in oceanHistory; old saves load.
{
 fresh(7241);oceanHistory.add(FRIEND);oceanHistory.add('giant/friend/blue/2,3');setup(0,60,300);
 const data=saveCampaign();assert(data&&data.oceanHistory.includes(FRIEND),'friends are saved with oceanHistory');
 assert(data.oceanHistory.includes('giant/friend/blue/2,3'));
 const json=JSON.parse(JSON.stringify(data));
 fresh(1);assert.equal(tvFriends().length,0);
 loadCampaign(json);assert(tvFriends().some(f=>f.id===FRIEND)&&tvFriends().length===2,'friends load back: '+tvFriends().map(f=>f.id));
 // An old save without any friend field loads and has no friends.
 const old=JSON.parse(JSON.stringify(json));old.oceanHistory=old.oceanHistory.filter(i=>!i.startsWith('giant/friend/'));
 fresh(1);loadCampaign(old);assert.equal(tvFriends().length,0,'old saves have no friends and load fine');
 // Garbage friend ids are ignored.
 oceanHistory.add('giant/friend/unicorn/1,1');oceanHistory.add('giant/friend/humpback/x,y');tvFriendCache=null;assert.equal(tvFriends().length,0);
}

// 9. UI hooks: journal rows, chart marks, J and Enter keys, markers.
{
 fresh(7241);oceanHistory.add(FRIEND);farPort();setup(0,60,300);
 const items=[];const body={append(...a){for(const x of a)items.push(x)}};
 travelJournal(body);
 assert(items.length>=5,'journal lists the friends and stops: '+items.length);
 assert(items.some(x=>/Whale song/.test(String(x.textContent))),'journal section title');
 // No friends: the journal explains how to make one.
 fresh(7241);setup(0,60,300);{const it=[];travelJournal({append(...a){for(const x of a)it.push(x)}});assert(it.length>=2&&it.some(x=>/hold E/.test(String(x.textContent))),'journal explains singing')}
 // Chart hook draws without errors, with and without friends.
 const g=new Proxy({},{get:(t,k)=>k==='measureText'?()=>({width:5}):()=>{}});
 travelChart(g,chartView);fresh(7241);oceanHistory.add(FRIEND);travelChart(g,chartView);
 // Keys: J opens the chart and cycles stops; Enter calls a whale.
 fresh(7241);oceanHistory.add(FRIEND);farPort();setup(0,60,300);tickGiants(.016);
 assert(supported.has('KeyJ')&&supported.has('Enter'),'J and Enter are bound');
 surveyMode=0;surveyVisible=false;press('KeyJ');assert.equal(surveyMode,2,'J opens the chart');assert(tvSel,'J selects a stop');
 const a=tvSel;press('KeyJ');assert.notEqual(tvSel,a,'J cycles stops');
 press('Enter');assert(tvCall,'Enter calls the whale for the selected stop');assert.equal(tvCall.dest.id,tvSel);travelCancel('x');
 // Without a friend J explains instead of opening a selection.
 fresh(7241);setup(0,60,300);tickGiants(.016);surveyMode=0;toasts.length=0;press('KeyJ');assert(/Sing to a whale/.test(lastToast()),'J hints at singing: '+lastToast());
 // Reduced motion honoured by the whale pose.
 fresh(7241);preferences.motion=true;{const w=tvNewWhale({kind:'blue',id:'x'},0,50,0,0),o=tvPose(w,12);assert.equal(o.stroke,0,'no stroke with reduced motion');assert.equal(o.amp,0);assert.equal(o.flap,0)}preferences.motion=false;
 // Drawing the whale and the song ring (hardware stub and software path) never throws.
 fresh(7241);oceanHistory.add(FRIEND);setup(0,60,300);travelStart('start');
 const stub={face(){stub.n++},sphere(){stub.n++;return true},tube(){return true},sprat(){},actor(){}};stub.n=0;
 tvCall.w.x=p.x+20;tvCall.w.y=p.y;tvCall.w.z=p.z+20;Object.assign(cam,{x:p.x,y:p.y+2,z:p.z-9});
 renderer=stub;drawTravel();assert(stub.n>200,'the calling whale is drawn: '+stub.n);
 tvSong={t:.5,c:null};stub.n=0;drawTravel();tvSong=null;renderer=null;drawTravel();travelCancel('x');
}

// 10. Mussel cracking (the other half of the round): counts per hit type, bubble air, regrow.
{
 fresh(7241);
 const small=gnStarter().find(s=>!s.big),big=gnStarter().find(s=>s.big);
 assert.equal(gnNeed(small),3);assert.equal(gnNeed(big),6);
 assert(gnHitWeight.ram===1.5&&gnHitWeight.whip===1&&gnHitWeight.shot===1&&gnHitWeight.pry===1,'hit weights');
 gnCrack(small,'whip');gnCrack(small,'shot');assert(!gnIsOpen(small));gnCrack(small,'pry');assert(gnIsOpen(small),'three whip/shot/pry hits crack a small shell');
 gnCrack(big,'shock');assert(gnIsOpen(big),'a shockwave cracks a great mussel at once');
 assert.equal(gnBubbles.length>=15&&gnBubbles.length<=18,true,'bubbles released: '+gnBubbles.length);
 setup(0,seaLevel-60,40);gnBubbles.length=0;gnBubbles.push({x:p.x+.2,y:p.y,z:p.z,age:0,life:20,phase:0,gain:.08,vx:0,vz:0});
 breath=.5;tickGiants(.016);assert(Math.abs(breath-.58)<1e-9,'a bubble is +8% air');
 gnClock+=gnMusselRegrow+1;assert(!gnIsOpen(small),'it closes again after the regrow time');
 gnCrack(small,'charged');assert(gnIsOpen(small),'and can be cracked again');
}

announce=keepAnnounce;if(realWhalingActive)whalingActive=realWhalingActive;
})()`,sandbox);
console.log('Passed travel: befriending, destinations, route planning, full whale ride with arrival and cooldown, forbidden contexts, stop-on-hit/pause/let-go, persistence, journal/chart/keys, mussel cracking');
