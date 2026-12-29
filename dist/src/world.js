'use strict';
const annexes=[
 {name:'Foundry Station',short:'STATION',kind:'station',chapter:-1,foot:-5.2,x:-36,z:24,w:28,d:30,
  connector:{x:-22.5,z:24,w:9,d:8},entry:{x:-20,y:1.55,z:24},
  tasks:[{x:-34,y:-2.3,z:17,label:'Read the stranded train manifest'},
   {x:-44,y:-3.4,z:32,label:'Recover the workers’ emergency cache'}],
  brief:'The last train never reached the refuge. Its manifest may lead to the workers’ supply cache.',
  reward:'Current vane fitted · Your swim boost lasts longer.'},
 {name:'Intake Galleries',short:'INTAKE',kind:'intake',chapter:0,foot:-9.0,x:37,z:132,w:31,d:44,
  connector:{x:23,z:127,w:9,d:10},entry:{x:20,y:1.5,z:127},
  tasks:[{x:33,y:-5.4,z:119,label:'Read Intake 04 pressure controls'},
   {x:46,y:-6.6,z:146,label:'Clear the intake lock with Breaker',suit:'breaker'}],
  brief:'The cold intake is flooding the reserve lines. Read the control board, then break the jammed drain.',
  reward:'Pressure lining recovered · Maximum health increased.'},
 {name:'Dry Dock 8',short:'DRY DOCK 8',kind:'dock',chapter:3,foot:-6.8,x:-39,z:379,w:34,d:49,
  connector:{x:-24,z:372,w:10,d:10},entry:{x:-21,y:2.1,z:372},
  tasks:[{x:-36,y:-2.1,z:361,label:'Check the missing evacuation sub'},
   {x:-49,y:-3.9,z:393,label:'Restart the sub’s beacon with Arc',suit:'arc'}],
  brief:'An evacuation sub was written off with civilians aboard. If its beacon comes back, the refuge can find it.',
  reward:'Evacuation beacon online · Supplies recovered.'}
];
const parkedVehicles=[
 {x:-38.7,z:18,w:2.63,d:6.6,y:-4.76,h:2.98},
 {x:-38.7,z:25.3,w:2.63,d:6.6,y:-4.76,h:2.98},
 {x:-39.7,z:380,w:3.3,d:12,y:-5.72,h:2.65}
];
const annexWalls=[
 {x:-32.5,z:16,w:.55,d:9,y:-5.2,h:5.1},{x:-32.5,z:31.5,w:.55,d:6.7,y:-5.2,h:4.7},
 {x:42,z:129,w:5.2,d:6.7,y:-9,h:8.2},{x:33,z:138,w:4.4,d:6.4,y:-9,h:6.7},
 {x:-38,z:381,w:5,d:11.2,y:-6.8,h:4.3},{x:-47,z:377,w:4,d:7.7,y:-6.8,h:5.7}
];


const initialSeed=2605;
const seedFromUrl=Number(new URLSearchParams(location.search).get('seed'));
let worldSeed=Number.isInteger(seedFromUrl)&&seedFromUrl>0?seedFromUrl:initialSeed;
const blocks=[],debris=[],reefs=[],flora=[],pebbles=[],rocks=[];
function random(seed){
 const value=Math.sin((seed+initialSeed*1.173)*127.1+311.7)*43758.5453;
 return value-Math.floor(value);
}
function generateDistrict(){
 blocks.length=0;debris.length=0;reefs.length=0;flora.length=0;pebbles.length=0;rocks.length=0;
 for(let block=0;block<43;block++){
  const center=6+block*11.4;
  for(const side of [-1,1]){
   const n=block*130+(side>0?80:0);
   const width=4.2+random(n+1)*3,height=3.8+random(n+3)*3.5;
   const trenchSide=(side===1&&block>=2&&block<=3)||(side===-1&&block>=3&&block<=4);
   const x=side*((block<8?(trenchSide?14.1:12.4):15.5)+random(n+2)*1.2),z=center+side*(1.0+random(n+5)*2.0);
   const candidate={x,z,w:width,d:5.1+random(n+4)*3.3,h:height,type:Math.floor(random(n+6)*3)};
   if(Math.abs(seabed(x,z))<.45&&!chapters.some(c=>c.tasks.some(t=>within(t.x,t.z,candidate,1.3)))&&!chapters.some(c=>within(c.rescue.x,c.rescue.z,candidate,2.1))&&
      !annexes.some(a=>Math.abs(a.entry.x-x)<width/2+3.5&&Math.abs(a.entry.z-z)<candidate.d/2+4.4))blocks.push(candidate);
  }
 }
 for(let i=0;i<270;i++){
  const side=i%2?1:-1,z=-4+i*1.86,x=side*(4.5+random(i+32)*9);
  if(blocks.some(b=>within(x,z,b,.5)))continue;
  const scale=.43+random(i+96)*.67;
  reefs.push([x,bottomAt(x,z),z,scale,(i+Math.floor(i/11))%3]);
 }
 for(let i=0;i<1050;i++){
  const z=random(i*37+72)*503-4,x=(random(i*73+90)-.5)*100;
  if(Math.abs(x)<2.4||blocks.some(b=>within(x,z,b,.3)))continue;
  flora.push([x,bottomAt(x,z),z,.13+random(i+40)*.32,i%3]);
 }
 for(let i=0;i<1380;i++){
  const z=random(i*17+801)*503-4,x=(random(i*13+90)-.5)*41;
  pebbles.push([x,z,.035+random(i+50)*.18,i%5]);
 }
 // The quarry escarpments sit beyond navigation corridors and remain deterministic per sector.
 for(let section=0;section<29;section++){
  for(const side of [-1,1]){
   const seed=section*131+(side>0?61:0),z=section*18+random(seed+4)*5-4;
   const x=side*(33+random(seed+2)*5);
   if(annexes.some(a=>within(x,z,a,13)||within(x,z,a.connector,12)))continue;
   for(let lobe=0;lobe<3;lobe++){
    const xx=x+side*(lobe-1)*2.1,zz=z+(lobe-1)*4.0;
    const rx=3.0+random(seed+lobe+10)*1.8,rz=3.1+random(seed+lobe+20)*1.7;
    const ry=2.7+random(seed+lobe+30)*3.3,base=bottomAt(xx,zz);
    rocks.push({x:xx,y:base+ry*.68,z:zz,rx,ry,rz,seed:seed+lobe});
   }
  }
 }
 // Smaller outlying boulders fill the approaches without blocking the main street or annexes.
 for(let i=0;i<100;i++){
  const seed=9000+i*13,x=(i%2?1:-1)*(24+random(seed)*7),z=random(seed+1)*500;
  if(annexes.some(a=>within(x,z,a,5)||within(x,z,a.connector,5)))continue;
  const rx=.55+random(seed+2)*1.1,ry=.45+random(seed+3)*1.3,rz=.65+random(seed+4)*1.1;
  rocks.push({x,y:bottomAt(x,z)+ry*.62,z,rx,ry,rz,seed,small:true});
 }
 for(let i=0;i<165;i++){
  const x=(i%2?1:-1)*(3.1+random(i+120)*8),z=5+i*3;
  if(blocks.some(b=>within(x,z,b,.55)))continue;
  debris.push({x,z,y:bottomAt(x,z),size:.23+random(i+241)*.47,type:i%3});
 }
}
const enemiesAt=[[-1.4,22,1.35,'octopus'],[3.4,46,3.8,'shark'],[-3.1,53,-.42,'octopus'],[1.2,75,3.2,'orca']];
const records=[
 {x:4.7,y:2.1,z:12,title:'Shift report',text:'Pressure station, third shift. The nursery requested clean water again. Management classified the request as an operating loss.'},
 {x:-4.7,y:2.1,z:103,title:'Pump log',text:'The return valve is still leaking. We have spare seals, but stores will only issue them against a predator licence.'},
 {x:4.7,y:2.1,z:185,title:'Evacuation notice',text:'Residents under the protected size limit must remain in their rooms until the inspection ends. No inspection date has been assigned.'},
 {x:-4.7,y:2.1,z:261,title:'Cable crew note',text:'If the relay goes dark, follow the green line. We routed it outside the Directorate grid so they cannot cut it remotely.'},
 {x:4.7,y:2.1,z:344,title:'Freight manifest',text:'Cargo class: live. Destination: private auction. A handwritten note below reads, These are our neighbours.'},
 {x:-4.7,y:2.1,z:427,title:'Directorate memo',text:'Remove the word captive from all records. Use the approved term, reserve stock.'}
];
records.push({x:-29,y:harbourRelief(-29,6)+1.4,z:6,title:'Hydrophone log',text:'From the lip of the basin the pumps drown out every call. Down here, below the sill, I can hear the nursery again.'});
// Append only: record indices are persisted in existing saves.
const hydrophoneLog=records.length-1;
records.push({x:-6.66,y:2.15,z:17,title:'Bell keeper’s note',text:'I set the west clock back seven minutes. The inspector stamped the last ferry empty. Eleven nursery tags came back on the rope.'});
const npcSites=[
 {x:-2.7,y:1.55,z:6,name:'Nera',kind:'shrimp',line:'The wardens cut the refuge air line. Swim up the eastern ridge to Ollo. West of here, a hydrophone lies in the deep basin. Sill is by the east mooring. Mother Sedge keeps a shell charm west of the first pipe. Press M for your survey.'},
 {x:49,y:37,z:-6,name:'Ollo',kind:'crab',line:'This is a Breaker pressure rig. I’ve equipped it. Fire with F at the lockdown bulkhead. Q switches back to Tide.'}
];
const refuge={x:-3,y:1.55,z:35}, barricade={x:0,y:2.5,z:57}, exit={x:0,y:4.3,z:84};
// Comms, civilian signal, terminal. The central district is a hub, not a level boundary.
const anchor=(x,y,z)=>({x,y,z});
const outposts=[
 [[-96,42,48],[-145,17,96],[96,53,144]],
 [[144,24,192],[96,59,240],[-96,21,240]],
 [[-144,73,288],[-96,39,336],[96,64,336]],
 [[144,18,384],[192,54,336],[-144,48,384]],
 [[-96,82,528],[-144,36,480],[144,91,480]]
];
const chapters=[
 {name:'Pump Exchange',start:91,end:170,terminal:'Reopen the service air line',source:'Iona / Pump Works',brief:'Three pressure valves feed this wing. Restart all three before the Directorate bleeds the reserve. The pump foreman is guarding the cutoff.',boss:'Pump Foreman',species:'octopus',tasks:[
  [-96,-24,144,'Open intake valve','use'],[-192,76,48,'Restart the upper regulator','use'],[-144,19,0,'Break the jammed relief valve','breaker']]},
 {name:'Habitation Block',start:174,end:246,terminal:'Unlock the evacuation corridor',source:'Mara / Civilian Channel',brief:'They welded the residential pods shut. Break the seals and use the evacuation controls. The collection shark will try to cut you off.',boss:'Collection Shark',species:'shark',tasks:[
  [192,50,144,'Open the infirmary pod','breaker'],[240,83,192,'Release the dormitory hatch','breaker'],[144,-30,288,'Start the lift for the lower bunks','use']]},
 {name:'Cable Yard',start:250,end:329,terminal:'Transmit the override to Transit',source:'Tamsin / Cable Crew',brief:'Take this Arc rig. It energises blue relays. Find all three, then take down the security diver.',boss:'Security Diver',species:'diver',loan:'arc',tasks:[
  [-192,-35,240,'Energise the trench relay','arc'],[-240,88,288,'Energise the gantry relay','arc'],[-144,23,192,'Energise the switchboard relay','arc']]},
 {name:'Freight Transit',start:333,end:412,terminal:'Dispatch the refugee sub',source:'Mara / Freight Control',brief:'The Directorate uses these freight cages to move prey. Take this Frost rig: its ice shot freezes guards in place. Cut the clamps, power the departure gate, and take back the control station.',boss:'Freight Captain',species:'orca',loan:'frost',tasks:[
  [96,-27,432,'Release the cargo cage clamp','breaker'],[240,67,384,'Power the departure gantry','arc'],[192,25,528,'Set the refugee sub’s course','use']]},
 {name:'Directorate Vault',start:416,end:495,terminal:'Broadcast the ledger and open the city gates',source:'Nera / Open Channel',brief:'The ledger names the beast that killed your parents. Mourning Maw still feeds beneath the Vault. Silence the auction, face it, then broadcast the ledger.',boss:'Mourning Maw',species:'monsterfish',tasks:[
  [-192,-42,528,'Recover the sealed ledger','breaker'],[-240,63,480,'Cut the auction uplink','arc'],[-144,12,576,'Route the emergency broadcast','use']]}
].map((c,i)=>({...c,index:i, briefing:anchor(...outposts[i][0]),
 checkpoint:anchor(...outposts[i][0]),seal:anchor(...outposts[i][2]),bossZ:c.end-15,
 rescue:anchor(...outposts[i][1]),
 tasks:c.tasks.map(([x,y,z,label,power],id)=>({x,y,z,label,power,id}))}));
const channels=[
 {x:7,z:38,w:6,d:20,bottom:-3.3},{x:-7,z:51,w:6,d:14,bottom:-3.3},{x:0,z:68,w:8,d:12,bottom:-3.3}
];
const missionSites=chapters.flatMap(c=>[c.briefing,c.seal,c.rescue,...c.tasks]);
for(const site of missionSites)site.offstation=true;
const diveSites=missionSites.filter(t=>t.y<25);
function sectorBasin(x,z){
 // Ease into a flat, open excavation around each submerged repair.
 for(const t of diveSites){
  if(Math.abs(x-t.x)>34||Math.abs(z-t.z)>34)continue;
  const u=Math.max(0,Math.min(1,(34-Math.hypot(x-t.x,z-t.z))/23));
  if(u)return Math.min(-3,t.y-6)*u*u*(3-2*u);
 }
 return 0;
}
const structures=[
 {x:49,z:-6,w:4.4,d:2.4,y:35.8,h:.24,kind:'deck'},
 {x:0,z:19,w:17.2,d:1.1,y:3,h:.85,kind:'pipe'},
 {x:0,z:43,w:17.2,d:1.1,y:4.65,h:.92,kind:'pipe'},
 ...chapters.flatMap(c=>[
  {x:0,z:c.start+13,w:35,d:1.18,y:3.1,h:.94,kind:'pipe'},
  {x:0,z:c.start+41,w:35,d:1.28,y:5.75,h:1.0,kind:'pipe'},
  {x:0,z:c.bossZ-5,w:23,d:1.05,y:4.35,h:.82,kind:'pipe'}
 ])
];
const vents=chapters.flatMap(c=>[
 {x:c.index%2?7:-7,y:0,z:c.start+37,r:2.55,phase:c.index*1.6},
 {x:c.index%2?-6:6,y:0,z:c.start+58,r:2.72,phase:c.index*1.6+1.55}
]);
function ventPulse(vent){return ((time+vent.phase)%5.2)/5.2;}
const starSites=[[-4.8,14,1.60],[6.3,37,-1.62],[-4.0,63,5.65],...chapters.flatMap(c=>[
 [-9.1,c.start+9,4.35],[9.2,c.start+23,2.5],[-9.2,c.start+40,7.2],[8.5,c.bossZ+3,1.15]
])];
for(const c of chapters){
 const patterns=[['octopus',-4,2.2,15],['shark',5,4.65,23],['diver',-5,6.1,32],['octopus',4,1.55,45],['shark',-3,3.1,51]];
 for(const [kind,x,y,offset] of patterns)enemiesAt.push([x,c.start+offset,y,kind,c.index,false]);
 enemiesAt.push([0,c.bossZ,3.55,c.species,c.index,true]);
}
enemiesAt.push([-38,25,-2.5,'octopus'],[-44,30,-2.7,'shark'],[38,123,-4.3,'shark'],[43,142,-6.2,'diver'],[-42,369,-2.9,'diver'],[-48,391,-3.1,'orca']);
enemiesAt.push([4,29,4.1,'barracuda'],[6,31,4.5,'barracuda'],[-5,67,1.9,'piranha'],[-6,68,2.3,'piranha'],[-4,69,2.1,'piranha']);
let drawDistance=preferences.range/5+14;
const seaLevel=100;
const metersPerUnit=5;
const dayLength=720;
function dayPhase(){return tutorialActive?.6:((time/dayLength)+.14)%1;}
function daylight(){return Math.max(0,Math.sin((dayPhase()-.25)*TAU));}
const islandSpacing=96,islandCells=new Map();
let islandSeed=0,visibleIslands=[];
const driftRecordings=[
 ['First winter','A calf clicks twice. A lower voice answers twice, then waits for her to try again.'],
 ['Ice passage','Water knocks against the ice. Two adults trade calls across an opening until the little one swims through.'],
 ['Home bearing','Three whistles rise together. Sola remembers the last note before the recording plays it.']
];
function playDriftRecording(at,index){
 const phrases=[
  [[0,1760,900,.032],[.095,1690,860,.03],[.52,1100,580,.045],[.65,1030,550,.044]],
  [[0,740,1030,.33],[.48,640,890,.28],[.92,810,1100,.29],[1.3,1120,1370,.18]],
  [[0,620,930,.5],[.09,780,1160,.51],[.18,940,1400,.59]]
 ];
 for(const [delay,hz,end,seconds] of phrases[index])waterSound(at,hz,end,seconds,.12,true,delay);
}
function nearbyRecorder(){
 if(p.y<seaLevel-5)return;
 const isle=islandCell(Math.round(p.x/islandSpacing),Math.round(p.z/islandSpacing));
 const b=isle?.recorder;
 return b&&!oceanHistory.has(b.id)&&near(b,3)?b:null;
}
// Cheap first half of islandCell: centre, radii and whether the cell is empty, without building any geometry.
// `roll` continues the same sequence islandCell uses for the rest of the island.
function islandSlot(ix,iz){
 // A large island owns the cells under its flank: its anchor cell carries it, cells under the
 // flank report it as a proxy (so footprint checks see the large island), a margin stays empty.
 const big=bigIsleOver(ix*islandSpacing,iz*islandSpacing,52);
 if(big){
  const d=Math.hypot(ix*islandSpacing-big.x,iz*islandSpacing-big.z),anchor=big.ix===ix&&big.iz===iz,proxy=!anchor&&d<big.reach;
  return {roll:()=>.5,landmark:false,x:anchor||proxy?big.x:ix*islandSpacing,z:anchor||proxy?big.z:iz*islandSpacing,rx:big.rx,rz:big.rz,empty:!anchor&&!proxy,big,proxy};
 }
 let state=(worldSeed^Math.imul(ix,73856093)^Math.imul(iz,19349663)^0xa7934d)>>>0;
 const roll=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const landmark=ix===1&&iz===1;
 const x=ix*islandSpacing+(landmark?-21:(roll()-.5)*16),z=iz*islandSpacing+(landmark?-14:(roll()-.5)*16);
 const rx=landmark?14:15+roll()*8,rz=18+roll()*8;
 const empty=!landmark&&(offshore(x,z)<Math.max(rx*1.16,rz*1.16)+1||roll()>.62);
 return {roll,landmark,x,z,rx,rz,empty};
}
function islandCell(ix,iz){
 if(islandSeed!==worldSeed){islandCells.clear();islandSeed=worldSeed;}
 const key=ix+','+iz;
 if(islandCells.has(key))return islandCells.get(key);
 const slot=islandSlot(ix,iz),{roll,landmark,x,z,rx,rz,empty}=slot;
 if(slot.big){
  const isle=slot.proxy||slot.empty?null:bigIslandCell(ix,iz,slot.big);
  islandCells.set(key,isle);return isle;
 }
 if(empty){
  islandCells.set(key,null);return null;
 }
 const count=24,phase=roll()*TAU,peak=2.5+roll()*9;
 const coast=Array.from({length:count},(_,i)=>1+.11*Math.sin(i*TAU/count*3+phase)+.05*roll());
 // Shape: a sloped seamount (underwater rings with two ledges, spur-and-groove reef wall
 // near the top, widening to the seabed), wet sand below the waterline, a bright beach and
 // a gentle rounded dome (tall peaks end in a small rocky knoll under the fixed summit).
 // Geometry irregularity uses its own hash, never roll(), so seeded placement is stable.
 const seg=48,hashSeed=(worldSeed^Math.imul(ix,2654435761)^Math.imul(iz,40503)^0x5bd1e995)>>>0;
 const hash=(i,j)=>{let h=Math.imul(hashSeed^Math.imul(i+1,374761393)^Math.imul(j+7,668265263),1274126177);h^=h>>>15;h=Math.imul(h,-2048144777);h^=h>>>13;return (h>>>0)/4294967296;};
 const lobes=[0,1,2,3,4,5].map(k=>hash(-1-k,-1)*TAU);
 // [size, height, roughness]. Ring sizes .71 (coast), .54 and .31 (tree anchors) keep the
 // old x/z exactly; the summit vertex is unchanged.
 const under=[[1.32,-58,1],[1.20,-34,.95],[1.10,-12,.85],[1.05,2,.8],[1.00,18,.7],[.96,25,.6],[.92,33,.5],[.88,46,.4],[.85,58,.3],[.83,66,.25],[.81,73,.2],[.80,79,.17],[.79,84.5,.15],[.783,88.8,.1],[.775,92.3,0],[.768,95.4,0]];
 const dome=[.67,.62,.54,.47,.39,.31,.22,.12];
 const bands=[...under,[.76,98.2,0],[.71,100.6,0],...dome.map(s=>[s,0,0])];
 const U=under.length,coastRing=U+1,ringOf=s=>bands.findIndex(b=>b[0]===s),treeRings=[ringOf(.54),ringOf(.31)],capRing=bands.length-1,reefTop=.768;
 const radius=i=>{const h=i>>1;return i&1?(coast[h]+coast[(h+1)%count])/2:coast[h];};
 // Dome: gentle start at the beach, steepest mid-slope, rounded top. Its height is capped
 // by the narrowest radius (slopes stay under ~40 degrees); any remaining height to the
 // summit becomes a knoll on the inner rings.
 const rise=2+peak,domeHeight=Math.min(rise,.6*.67*Math.min(rx,rz)*.89),knoll=rise-domeHeight;
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 const rings=bands.map(([size,height,rough],j)=>Array.from({length:seg},(_,i)=>{
  const a=i/seg*TAU,spine=.50+.50*Math.cos(a-phase),r=radius(i);
  let s=size,elevation;
  if(j<U){
   // Irregular outline shared by all depths: broad lobes plus reef spurs and grooves.
   // The offset amplitude grows with distance below the reef top, which keeps every
   // ring outside the one above it (no overhangs, the floor query stays single-valued).
   const m=(.30*Math.sin(5*a+lobes[0])+.20*Math.sin(9*a+lobes[1])+.12*Math.sin(2*a+lobes[2])+.24*Math.sin(13*a+lobes[3])+.14*Math.sin(19*a+lobes[4]))/1.0;
   const reach=Math.min(.10,.8*(size-reefTop));
   s=size+reach*m+(hash(i,j)-.5)*.022*rough*Math.min(1,(size-reefTop)/.06);
   elevation=height+rough*(4*Math.sin(3*a+phase)+3.2*Math.sin(7*a+lobes[1])+(hash(i,j+50)-.5)*6);
  }else if(j<=coastRing)elevation=height+.28*Math.sin(3*a+phase);
  else{
   const t=1-size/.67,f=.5*t+.5*smooth(t),swell=1+.12*(spine-.5)+.05*Math.sin(2*a+lobes[5]);
   elevation=101+.2*Math.sin(3*a+phase)*(1-t)+domeHeight*f*swell+knoll*smooth((t-.5)/.5);
  }
  return [x+Math.cos(a)*rx*s*r+rx*(1-size)*.14,elevation,z+Math.sin(a)*rz*s*r];
 }));
 const summit=[x+rx*.14,103+peak,z];
 const trees=Array.from({length:7+Math.floor(roll()*7)},()=>({at:rings[treeRings[Math.floor(roll()*2)]][Math.floor(roll()*count)*2],h:1.1+roll()*2.3}));
 // Build only the meshes requested by the renderer or nearby collision queries.
 const meshes=[],hillTop=103+peak;
 const mix=(p,q,t)=>{t=t<0?0:t>1?1:t;return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];};
 const byte=v=>v<0?0:v>255?255:v|0;
 const hex=c=>'#'+((1<<24)|byte(c[0])<<16|byte(c[1])<<8|byte(c[2])).toString(16).slice(1);
 const tone={deep:[52,70,78],rock:[84,104,104],ledge:[112,118,100],wet:[150,136,98],beach:[232,214,160],grassLow:[78,128,62],grassTop:[150,192,92],cliff:[132,124,104]};
 function shade(y,ny,n,zone){
  // zone from the quad's lower ring: 0 reef/rock, 1 wet sand, 2 beach, 3 land;
  // n: smooth noise for subtle texture variation
  let c;
  if(zone===0){
   const depth=Math.max(0,Math.min(1,(96-y)/120));
   c=y>93?mix(tone.wet,tone.rock,(94.5-y)/1.5+.1):mix(tone.rock,tone.deep,depth);
   if(ny>.55&&y<=93)c=mix(c,tone.ledge,(ny-.55)*1.6);
  }else if(zone===1)c=tone.wet;
  else if(zone===2)c=tone.beach;
  else{
   const t=(y-101.45)/Math.max(1,hillTop-101.45);
   c=mix(tone.grassLow,tone.grassTop,t);
   if(ny<.8)c=mix(c,tone.cliff,(.8-ny)*3);
  }
  const jitter=1+(n-.5)*.08;
  return hex([c[0]*jitter,c[1]*jitter,c[2]*jitter]);
 }
 function meshFor(level){
  if(meshes[level])return meshes[level];
  const all=bands.map((_,j)=>j),pick=list=>list.map(ringOf);
  const layers=level===0?all:level===1?pick([1.32,1.10,.96,.85,.80,.775,.76,.71,.62,.54,.39,.31,.12]):pick([1.32,.96,.80,.71,.54,.31,.12]);
  const stride=level===0?1:level===1?3:6,faces=[],ups=[],sums=new Map(),quads=[];
  function face(a,b,c){
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
   let n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
   const cx=(a[0]+b[0]+c[0])/3-x,cz=(a[2]+b[2]+c[2])/3-z;
   if(n[0]*cx+n[2]*cz+n[1]*4<0)n=n.map(v=>-v);
   // Fixed object shape: colour, material and normals are filled in below.
   faces.push({a,b,c,color:'',kind:0,normals:null,den:(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])});ups.push(n);
   for(const v of [a,b,c]){const s=sums.get(v);if(s){s[0]+=n[0];s[1]+=n[1];s[2]+=n[2];}else sums.set(v,n.slice());}
  }
  // Colour is chosen per quad (both triangles share it) from the quad's mean height and
  // slope; the brightness variation is value noise that runs smoothly along the ring.
  const along=(i,j)=>{const u=i/4,k=Math.floor(u),w=smooth(u-k);return hash(k%(seg/4),j)*(1-w)+hash((k+1)%(seg/4),j)*w;};
  for(let j=1;j<layers.length;j++)for(let i=0;i<seg;i+=stride){
   const lower=rings[layers[j-1]],upper=rings[layers[j]],k=(i+stride)%seg;
   const lowSize=bands[layers[j-1]][0],zone=lowSize>.76?0:lowSize===.76?1:lowSize>=.67?2:3;
   quads.push([faces.length,2,(lower[i][1]+lower[k][1]+upper[k][1]+upper[i][1])/4,along(i,layers[j-1]+900),zone]);
   face(lower[i],lower[k],upper[k]);face(lower[i],upper[k],upper[i]);
  }
  for(let i=0;i<seg;i+=stride){
   const p=rings[capRing][i],q=rings[capRing][(i+stride)%seg];
   quads.push([faces.length,1,(p[1]+q[1]+summit[1])/3,along(i,capRing+900),3]);
   face(p,q,summit);
  }
  const normal=new Map();
  for(const [v,s] of sums){const l=Math.hypot(s[0],s[1],s[2])||1;normal.set(v,[s[0]/l,s[1]/l,s[2]/l]);}
  for(const [q0,n,y,noise,zone] of quads){
   let nx=0,ny=0,nz=0;for(let q=q0;q<q0+n;q++){nx+=ups[q][0];ny+=ups[q][1];nz+=ups[q][2];}
   const up=ny/(Math.hypot(nx,ny,nz)||1),color=shade(y,up,noise,zone);
   const kind=zone===1||zone===2||zone===0&&y>93?surface.sand:zone===3&&up>=.8?surface.plant:surface.stone;
   for(let q=q0;q<q0+n;q++){const f=faces[q];f.color=color;f.kind=kind;f.normals=[normal.get(f.a),normal.get(f.b),normal.get(f.c)];}
  }
  return meshes[level]=faces;
 }
 const outer=rings[0],bounds=[Math.min(...outer.map(v=>v[0])),Math.max(...outer.map(v=>v[0])),Math.min(...outer.map(v=>v[2])),Math.max(...outer.map(v=>v[2]))];
 const island={x,z,rx,rz,landmark,summit,get faces(){return meshFor(0);},meshFor,trees,coast:rings[coastRing].filter((_,i)=>!(i&1)),highest:summit[1]+6,bounds};
 if(landmark||roll()<.28){
  const archive=landmark?0:Math.floor(roll()*driftRecordings.length),angle=roll()*TAU;
  island.recorder={x:x+Math.cos(angle)*(rx*1.17+2),y:seaLevel-.3,z:z+Math.sin(angle)*(rz*1.17+2),archive,id:'drift-record/'+archive};
 }
 islandCells.set(key,island);return island;
}
function islandFloor(x,z){
 // The seamount flank can reach past its own cell border, so near a border the
 // neighbouring island is asked too and the higher surface wins.
 const gx=x/islandSpacing,gz=z/islandSpacing,ix=Math.round(gx),iz=Math.round(gz),fx=gx-ix,fz=gz-iz;
 const sx=fx>.33?1:fx<-.33?-1:0,sz=fz>.33?1:fz<-.33?-1:0;
 let best=islandFloorAt(islandCell(ix,iz),x,z);
 const big=bigIsleAt(x,z);
 if(big&&(big.ix!==ix||big.iz!==iz))best=Math.max(best,islandFloorAt(islandCell(big.ix,big.iz),x,z));
 if(sx)best=Math.max(best,islandFloorAt(islandCell(ix+sx,iz),x,z));
 if(sz)best=Math.max(best,islandFloorAt(islandCell(ix,iz+sz),x,z));
 if(sx&&sz)best=Math.max(best,islandFloorAt(islandCell(ix+sx,iz+sz),x,z));
 return best;
}
function islandFloorAt(island,x,z){
 if(!island)return -Infinity;
 const [x0,x1,z0,z1]=island.bounds;
 if(x<x0||x>x1||z<z0||z>z1)return -Infinity;
 // Faces are bucketed on a 12x12 grid over the footprint so a query scans a few faces.
 const grids=islandFloor.grids||(islandFloor.grids=new WeakMap()),n=island.big?40:12;
 let grid=grids.get(island);
 if(!grid){
  grid=Array.from({length:n*n},()=>[]);
  const cx=v=>Math.max(0,Math.min(n-1,Math.floor((v-x0)/(x1-x0)*n))),cz=v=>Math.max(0,Math.min(n-1,Math.floor((v-z0)/(z1-z0)*n)));
  for(const f of island.faces){
   const i0=cx(Math.min(f.a[0],f.b[0],f.c[0])),i1=cx(Math.max(f.a[0],f.b[0],f.c[0])),k0=cz(Math.min(f.a[2],f.b[2],f.c[2])),k1=cz(Math.max(f.a[2],f.b[2],f.c[2]));
   for(let i=i0;i<=i1;i++)for(let k=k0;k<=k1;k++)grid[k*n+i].push(f);
  }
  grids.set(island,grid);
 }
 const cell=grid[Math.min(n-1,Math.floor((z-z0)/(z1-z0)*n))*n+Math.min(n-1,Math.floor((x-x0)/(x1-x0)*n))];
 for(const {a,b,c,den} of cell){
  const dx=x-c[0],dz=z-c[2],u=((b[2]-c[2])*dx+(c[0]-b[0])*dz)/den;
  if(u<-.00001||u>1.00001)continue;
  const v=((c[2]-a[2])*dx+(a[0]-c[0])*dz)/den;
  if(v>=-.00001&&u+v<=1.00001)return c[1]+u*(a[1]-c[1])+v*(b[1]-c[1]);
 }
 return -Infinity;
}
// ---- Large islands ------------------------------------------------------------------
// Each region of 5x5 island cells may hold one large island (radius 68-100 units, three to
// five times a small island) with a multi-lobed coast, a ridged interior and a wide shallow
// shelf. Plans come from their own hash, never from the small islands' roll streams, so the
// story corridor, spawn and tutorial waters, chapter arenas and set-piece sites (all inside
// bigIsleStoryClear's box) keep their seeded layout. A plan always lies inside its own region
// (centre .34-.66 of the span, reach at most 162 of 240), so one lookup answers a point query.
const bigIsleSpan=5*islandSpacing,bigIslePlans=new Map();
let bigIsleSeed=null;
function bigIsleHash(gx,gz,salt){
 let h=(worldSeed^0x6b43a9b5^Math.imul(gx,374761393)^Math.imul(gz,668265263)^Math.imul(salt+11,-1640531535))>>>0;
 h=Math.imul(h^h>>>15,-2048144777);h=Math.imul(h^h>>>13,-1028477379);h^=h>>>16;return (h>>>0)/4294967296;
}
function bigIsleStoryClear(x,z,reach){return !(x>-340-reach&&x<500+reach&&z>-240-reach&&z<1000+reach);}
// Cities whose centre lies within `reach` of (x,z); replays only generateCity's first rolls
// (generateCity itself asks the islands, so calling it here would recurse).
function bigIsleCities(x,z,reach){
 let n=0;
 for(let gx=Math.floor((x-reach-60)/citySpan);gx<=Math.floor((x+reach+60)/citySpan);gx++)
  for(let gz=Math.floor((z-reach-60)/citySpan);gz<=Math.floor((z+reach+60)/citySpan);gz++){
   let state=(worldSeed^Math.imul(gx,15731)^Math.imul(gz,789221)^0x516f4d)>>>0;
   const roll=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
   const cx=(gx+.40+roll()*.20)*citySpan,cz=(gz+(gx===0&&gz===-1?.32:.40)+roll()*.10)*citySpan;
   if(offshore(cx,cz)<32||roll()>.66&&!(gx===0&&gz===-1))continue;
   if(Math.hypot(cx-x,cz-z)<reach+34)n++;
  }
 return n;
}
function bigIslePlan(gx,gz){
 if(bigIsleSeed!==worldSeed){bigIsleSeed=worldSeed;bigIslePlans.clear();}
 const key=gx*131071+gz;
 let plan=bigIslePlans.get(key);
 if(plan!==undefined)return plan;
 if(bigIslePlans.size>600)bigIslePlans.clear();
 plan=null;
 if(bigIsleHash(gx,gz,0)<.84){
  let best=null;
  for(let t=0;t<16;t++){
   const h=s=>bigIsleHash(gx,gz,1+t*8+s);
   const rmax=68+h(0)*32,x=(gx+.34+h(1)*.32)*bigIsleSpan,z=(gz+.34+h(2)*.32)*bigIsleSpan,reach=rmax*1.62;
   // The margin cells (reach+52) clear their small islands, so they too stay out of the story box.
   if(offshore(x,z)<reach+24||!bigIsleStoryClear(x,z,reach+52+islandSpacing))continue;
   if(missionSites.some(s=>Number.isFinite(s.x)&&Number.isFinite(s.z)&&Math.hypot(s.x-x,s.z-z)<reach+40))continue;
   // Prefer a spot without cities; failing that the island takes the spot and the few
   // cities under it are not founded (generateCity asks bigIsleBlocksCity).
   const cities=bigIsleCities(x,z,reach);
   if(!best||cities<best.cities)best={t,x,z,rmax,reach,cities,h};
   if(!cities)break;
  }
  if(best){
   const {x,z,rmax,reach,h}=best,squash=.74+h(3)*.22,wide=h(4)<.5;
   plan={gx,gz,x,z,rmax,reach,rx:wide?rmax:rmax*squash,rz:wide?rmax*squash:rmax,peak:16+h(5)*14,
    ix:Math.round(x/islandSpacing),iz:Math.round(z/islandSpacing),angle:h(6)*Math.PI,cross:rmax>86,id:'isle/'+gx+','+gz};
  }
 }
 bigIslePlans.set(key,plan);return plan;
}
// The plan whose footprint (reach plus `margin`) covers (x,z), if any.
function bigIsleOver(x,z,margin=0){
 const gx=Math.floor(x/bigIsleSpan),gz=Math.floor(z/bigIsleSpan),fx=x/bigIsleSpan-gx,fz=z/bigIsleSpan-gz;
 for(let i=fx<.5?-1:0;i<=(fx<.5?0:1);i++)for(let j=fz<.5?-1:0;j<=(fz<.5?0:1);j++){
  const b=bigIslePlan(gx+i,gz+j);
  if(b&&Math.abs(x-b.x)<b.reach+margin&&Math.abs(z-b.z)<b.reach+margin&&Math.hypot(x-b.x,z-b.z)<b.reach+margin)return b;
 }
 return null;
}
// Fast point query: only the point's own region can hold an island reaching it.
function bigIsleAt(x,z){
 const b=bigIslePlan(Math.floor(x/bigIsleSpan),Math.floor(z/bigIsleSpan));
 return b&&Math.abs(x-b.x)<b.reach&&Math.abs(z-b.z)<b.reach?b:null;
}
function bigIsleBlocksCity(x,z){const b=bigIsleOver(x,z,34);return !!b&&Math.hypot(x-b.x,z-b.z)<b.reach+34;}
// Large islands in the regions around (x,z), nearest first.
function bigIslesNear(x,z,range){
 const out=[],gx=Math.floor(x/bigIsleSpan),gz=Math.floor(z/bigIsleSpan),n=Math.ceil(range/bigIsleSpan);
 for(let i=gx-n;i<=gx+n;i++)for(let j=gz-n;j<=gz+n;j++){
  const b=bigIslePlan(i,j);if(b&&Math.hypot(b.x-x,b.z-z)<range+b.reach)out.push(b);
 }
 return out.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
}
// Sea tunnels: a water-filled bore through the island's flank below the reef, from one coast to
// the opposite one. The centreline undulates gently, the bore swells into a grotto mid-island.
function isleTunY(T,t){return T.y0+2.2*Math.sin(t*.035+T.ph);}
function isleTunR(T,t){return 6+1.1*Math.sin(t*.09+T.ph2)+4.5*Math.exp(-(t*t)/420);}
function isleTunPoint(T,t){return [T.ox+T.dx*t,isleTunY(T,t),T.oz+T.dz*t];}
function isleTunHit(T,x,z,y){
 const ux=x-T.ox,uz=z-T.oz,t=ux*T.dx+uz*T.dz;
 if(t<T.a0||t>T.a1)return null;
 const side=uz*T.dx-ux*T.dz,cy=isleTunY(T,t),R=isleTunR(T,t);
 return {t,side,cy,R,dist:Math.hypot(side,y-cy)};
}
// True when a sphere of radius r at (x,y,z) fits inside a sea tunnel (collision lets it through the rock).
function isleTunnelOpen(x,z,r,y){
 if(y>seaLevel-8)return false;
 const b=bigIsleAt(x,z);if(!b)return false;
 const isle=islandCell(b.ix,b.iz);if(!isle||!isle.tunnels)return false;
 for(const T of isle.tunnels){const h=isleTunHit(T,x,z,y);if(h&&h.dist<h.R-r)return true;}
 return false;
}
// The tunnel around (x,y,z) and how far inside the rock it is (arc from the nearer mouth).
function isleTunnelHere(x,y,z){
 const b=bigIsleAt(x,z);if(!b)return null;
 const isle=islandCell(b.ix,b.iz);if(!isle||!isle.tunnels)return null;
 for(const T of isle.tunnels){const h=isleTunHit(T,x,z,y);if(h&&h.dist<h.R+.5)return {T,isle,t:h.t,arc:Math.min(h.t-T.m0,T.m1-h.t),hit:h};}
 return null;
}
function bigIslandCell(ix,iz,b){
 const {x,z,rx,rz,peak}=b;
 const hashSeed=(worldSeed^Math.imul(ix,2654435761)^Math.imul(iz,40503)^0x3c6ef372)>>>0;
 const hash=(i,j)=>{let h=Math.imul(hashSeed^Math.imul(i+1,374761393)^Math.imul(j+7,668265263),1274126177);h^=h>>>15;h=Math.imul(h,-2048144777);h^=h>>>13;return (h>>>0)/4294967296;};
 const count=72,seg=144,phase=hash(-9,-9)*TAU,lobes=[0,1,2,3,4,5,6,7].map(k=>hash(-1-k,-3)*TAU);
 // Multi-lobed outline: two or three broad lobes, bays between them, smaller headlands.
 const coast=Array.from({length:count},(_,i)=>{const a=i/count*TAU;return Math.max(.72,Math.min(1.2,1+.15*Math.sin(2*a+lobes[0])+.11*Math.sin(3*a+lobes[1])+.06*Math.sin(5*a+lobes[2])+.03*Math.sin(9*a+lobes[3])));});
 const under=[[1.26,-58,1],[1.17,-30,.95],[1.10,-6,.85],[1.05,14,.8],[1.01,34,.7],[.98,50,.6],[.955,62,.5],[.935,71,.4],[.915,78,.3],[.895,83.5,.2],[.875,87.5,.12],[.855,91,.05],[.835,93.8,0],[.81,96,0],[.785,97.6,0]];
 const dome=[.67,.63,.59,.55,.51,.47,.43,.39,.35,.31,.27,.23,.19,.15,.11,.07];
 const bands=[...under,[.76,98.6,0],[.71,100.6,0],...dome.map(s=>[s,0,0])];
 const U=under.length,coastRing=U+1,ringOf=s=>bands.findIndex(q=>q[0]===s),capRing=bands.length-1,reefTop=.785;
 const radius=i=>{const h=i>>1;return i&1?(coast[h]+coast[(h+1)%count])/2:coast[h];};
 const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 const domeHeight=Math.min(peak,.34*Math.min(rx,rz));
 const rings=bands.map(([size,height,rough],j)=>Array.from({length:seg},(_,i)=>{
  const a=i/seg*TAU,spine=.5+.5*Math.cos(a-phase),r=radius(i);
  let s=size,elevation;
  if(j<U){
   const m=.30*Math.sin(5*a+lobes[0])+.20*Math.sin(9*a+lobes[1])+.12*Math.sin(2*a+lobes[2])+.24*Math.sin(13*a+lobes[3])+.14*Math.sin(19*a+lobes[4]);
   s=size+Math.min(.06,.8*(size-reefTop))*m+(hash(i,j)-.5)*.022*rough*Math.min(1,(size-reefTop)/.06);
   elevation=height+rough*(4*Math.sin(3*a+phase)+3.2*Math.sin(7*a+lobes[1])+(hash(i,j+50)-.5)*6);
  }else if(j<=coastRing)elevation=height+.3*Math.sin(3*a+phase);
  else{
   // Ridged interior: a main spine, secondary ridges and valleys running down to the bays.
   // Angular relief fades towards the summit so the narrow inner rings stay walkable slopes.
   const t=1-size/.67,f=.5*t+.5*smooth(t),fade=Math.min(1,size/.4);
   const swell=1+fade*(.3*(spine-.5)+.14*Math.sin(2*a+lobes[5])+.09*Math.sin(3*a+lobes[6])+.08*t*Math.sin(5*a+lobes[7])+(hash(i>>2,j+80)-.5)*.03);
   elevation=101+.25*Math.sin(3*a+phase)*(1-t)+domeHeight*f*swell;
  }
  return [x+Math.cos(a)*rx*s*r,elevation,z+Math.sin(a)*rz*s*r];
 }));
 const capY=rings[capRing].reduce((m,v)=>Math.max(m,v[1]),0)+1.2,summit=[x,capY,z];
 const trees=Array.from({length:24},(_,k)=>({at:rings[ringOf([.55,.39,.27][k%3])][Math.floor(hash(k,300)*seg)],h:1.4+hash(k,301)*2.4}));
 const meshes=[],hillTop=capY;
 const mix=(p,q,t)=>{t=t<0?0:t>1?1:t;return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t];};
 const byte=v=>v<0?0:v>255?255:v|0;
 const hex=c=>'#'+((1<<24)|byte(c[0])<<16|byte(c[1])<<8|byte(c[2])).toString(16).slice(1);
 const tone={deep:[50,68,76],rock:[82,100,100],ledge:[110,116,98],wet:[150,136,98],beach:[230,212,158],grassLow:[72,122,58],grassTop:[128,168,84],cliff:[128,120,102],bare:[146,138,116]};
 function shade(y,ny,n,zone){
  let c;
  if(zone===0){
   const depth=Math.max(0,Math.min(1,(96-y)/120));
   c=y>93?mix(tone.wet,tone.rock,(94.5-y)/1.5+.1):mix(tone.rock,tone.deep,depth);
   if(ny>.55&&y<=93)c=mix(c,tone.ledge,(ny-.55)*1.6);
  }else if(zone===1)c=tone.wet;
  else if(zone===2)c=tone.beach;
  else{
   const t=(y-101.45)/Math.max(1,hillTop-101.45);
   c=mix(tone.grassLow,tone.grassTop,t*1.4);
   if(t>.78)c=mix(c,tone.bare,(t-.78)*3);
   if(ny<.8)c=mix(c,tone.cliff,(.8-ny)*3);
  }
  const jitter=1+(n-.5)*.1;
  return hex([c[0]*jitter,c[1]*jitter,c[2]*jitter]);
 }
 function meshFor(level){
  if(meshes[level])return meshes[level];
  const all=bands.map((_,j)=>j);
  const layers=level===0?all:all.filter(j=>j===0||j>=U&&j<=coastRing||j===capRing||(level===1?j%2===0:j%4===0||j===U-1));
  const stride=level===0?1:level===1?2:4,faces=[],ups=[],sums=new Map(),quads=[];
  function face(a,b,c){
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
   let n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
   const cx=(a[0]+b[0]+c[0])/3-x,cz=(a[2]+b[2]+c[2])/3-z;
   if(n[0]*cx+n[2]*cz+n[1]*4<0)n=n.map(v=>-v);
   faces.push({a,b,c,color:'',kind:0,normals:null,den:(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2])});ups.push(n);
   for(const v of [a,b,c]){const s=sums.get(v);if(s){s[0]+=n[0];s[1]+=n[1];s[2]+=n[2];}else sums.set(v,n.slice());}
  }
  const along=(i,j)=>{const u=i/4,k=Math.floor(u),w=smooth(u-k);return hash(k%(seg/4),j)*(1-w)+hash((k+1)%(seg/4),j)*w;};
  for(let j=1;j<layers.length;j++)for(let i=0;i<seg;i+=stride){
   const lower=rings[layers[j-1]],upper=rings[layers[j]],k=(i+stride)%seg;
   const lowSize=bands[layers[j-1]][0],zone=lowSize>.76?0:lowSize===.76?1:lowSize>=.67?2:3;
   quads.push([faces.length,2,(lower[i][1]+lower[k][1]+upper[k][1]+upper[i][1])/4,along(i,layers[j-1]+900),zone]);
   face(lower[i],lower[k],upper[k]);face(lower[i],upper[k],upper[i]);
  }
  for(let i=0;i<seg;i+=stride){
   const p=rings[capRing][i],q=rings[capRing][(i+stride)%seg];
   quads.push([faces.length,1,(p[1]+q[1]+summit[1])/3,along(i,capRing+900),3]);
   face(p,q,summit);
  }
  const normal=new Map();
  for(const [v,s] of sums){const l=Math.hypot(s[0],s[1],s[2])||1;normal.set(v,[s[0]/l,s[1]/l,s[2]/l]);}
  for(const [q0,n,y,noise,zone] of quads){
   let nx=0,ny=0,nz=0;for(let q=q0;q<q0+n;q++){nx+=ups[q][0];ny+=ups[q][1];nz+=ups[q][2];}
   const up=ny/(Math.hypot(nx,ny,nz)||1),color=shade(y,up,noise,zone);
   const kind=zone===1||zone===2||zone===0&&y>93?surface.sand:zone===3&&up>=.8?surface.plant:surface.stone;
   for(let q=q0;q<q0+n;q++){const f=faces[q];f.color=color;f.kind=kind;f.normals=[normal.get(f.a),normal.get(f.b),normal.get(f.c)];}
  }
  return meshes[level]=faces;
 }
 const outer=rings[0],bounds=[Math.min(...outer.map(v=>v[0])),Math.max(...outer.map(v=>v[0])),Math.min(...outer.map(v=>v[2])),Math.max(...outer.map(v=>v[2]))];
 const coastPts=rings[coastRing].filter((_,i)=>!(i&1));
 const island={x,z,rx,rz,landmark:false,big:true,id:b.id,plan:b,reach:b.reach,summit,get faces(){return meshFor(0);},meshFor,trees,coast:coastPts,
  highest:capY+6,bounds,tunnels:[],shoreR:Math.max(...coastPts.map(v=>Math.hypot(v[0]-x,v[2]-z)))};
 // Tunnels: one along the plan's axis, a second crossing it on the largest islands.
 const axes=b.cross?[b.angle,b.angle+Math.PI/2+(hash(7,7)-.5)*.5]:[b.angle];
 axes.forEach((ang,k)=>{
  const dx=Math.cos(ang),dz=Math.sin(ang),off=(hash(20+k,1)-.5)*.16*Math.min(rx,rz);
  const T={id:b.id+'/tunnel'+k,dx,dz,ox:x-dz*off,oz:z+dx*off,y0:74+hash(21+k,1)*4,ph:hash(22+k,1)*TAU,ph2:hash(23+k,1)*TAU,a0:-b.reach,a1:b.reach,m0:0,m1:0};
  // Mouths: the outermost points where the flank still covers the bore; the bore ends
  // where the flank has dropped below it into open water.
  const floorAt=t=>{const q=isleTunPoint(T,t);return islandFloorAt(island,q[0],q[2]);};
  const scan=sign=>{
   let mouth=0,end=0;
   for(let t=0;t<b.reach;t+=1){
    const q=t*sign,f=floorAt(q),y=isleTunY(T,q),R=isleTunR(T,q);
    if(f>=y+R*.75)mouth=q;
    if(f<y-R-1){end=q;break;}
    end=q;
   }
   return [mouth,end];
  };
  const [mA,eA]=scan(-1),[mB,eB]=scan(1);
  T.m0=mA;T.m1=mB;T.a0=eA-1;T.a1=eB+1;
  island.tunnels.push(T);
 });
 islandFloor.grids?.delete(island);
 return island;
}
// The island mesh with the faces over the tunnel bores taken out (drawing only; collision
// keeps the full mesh and lets the bore through with isleTunnelOpen).
function bigIsleDrawMesh(isle,level){
 const cut=isle.cut||(isle.cut=[]);
 if(cut[level])return cut[level];
 return cut[level]=isle.meshFor(level).filter(f=>{
  const cx=(f.a[0]+f.b[0]+f.c[0])/3,cy=(f.a[1]+f.b[1]+f.c[1])/3,cz=(f.a[2]+f.b[2]+f.c[2])/3;
  for(const T of isle.tunnels){
   const h=isleTunHit(T,cx,cz,cy);
   if(h&&h.dist<h.R+(level?4.5:2.5))return false;
  }
  return true;
 });
}
// Bore geometry, built once per tunnel: rings of wall vertices; only wall quads that lie inside
// rock are drawn (where the flank has dropped away the bore is open water).
function isleTunGeom(T,isle){
 if(T.geo)return T.geo;
 const n=12,rings=[];
 for(let t=T.a0;t<=T.a1+.01;t+=3){
  const c=isleTunPoint(T,t),R=isleTunR(T,t),ring=[],solid=[];
  for(let k=0;k<n;k++){
   const ph=k/n*TAU,w=1+.1*Math.sin(ph*3+t*.21+T.ph)+.06*Math.sin(ph*7-t*.5);
   const v=[c[0]-T.dz*Math.cos(ph)*R*w,c[1]+Math.sin(ph)*R*.9*w,c[2]+T.dx*Math.cos(ph)*R*w];
   ring.push(v);solid.push(islandFloorAt(isle,v[0],v[2])>v[1]+.4);
  }
  rings.push({t,c,R,ring,solid});
 }
 const glow=[];
 for(let i=2;i<rings.length-2;i+=4){
  const g=rings[i],k=Math.floor(floraHash({x:g.c[0],z:g.c[2]},5)*5)+(i%8?7:1);
  if(g.t>T.m0&&g.t<T.m1&&g.solid[k%n])glow.push({at:g.ring[k%n],c:g.c,t:g.t});
 }
 return T.geo={n,rings,glow};
}
const isleTunRock=['#4d5853','#435049','#58625b'],isleTunRib=['#39443f','#343d39','#414b45'];
function drawIsleTunnels(isle){
 const fast=economy||preferences.quality==='fast';
 for(const T of isle.tunnels){
  const g=isleTunGeom(T,isle),cin=isleTunHit(T,cam.x,cam.z,cam.y),inside=!!cin&&cin.dist<cin.R&&cin.t>T.m0-3&&cin.t<T.m1+3;
  const near=t=>{const q=isleTunPoint(T,t);return Math.hypot(q[0]-cam.x,q[1]-cam.y,q[2]-cam.z);};
  const dm0=near(T.m0),dm1=near(T.m1);
  if(!inside&&Math.min(dm0,dm1)>(fast?110:170))continue;
  const range=inside?(fast?42:72):(fast?26:40);
  for(let r=0;r<g.rings.length-1;r++){
   const A=g.rings[r],B=g.rings[r+1];
   if(inside?Math.abs(A.t-cin.t)>range:Math.min(Math.abs(A.t-T.m0),Math.abs(A.t-T.m1))>range||!attends(A.c[0],A.c[1],A.c[2],A.R+3))continue;
   const pal=r%3===1?isleTunRib:isleTunRock;
   for(let k=0;k<g.n;k++){
    const j=(k+1)%g.n;
    if(!(A.solid[k]||A.solid[j]||B.solid[k]||B.solid[j]))continue;
    polygon([A.ring[k],A.ring[j],B.ring[j],B.ring[k]],pal[(k+r)%3],null,null,surface.stone);
   }
  }
  // Bioluminescent lichen along the walls marks the way through the dark.
  let lights=0;
  for(const s of g.glow){
   const d=Math.hypot(s.at[0]-cam.x,s.at[1]-cam.y,s.at[2]-cam.z);
   if(d>(fast?40:65)||!attends(s.at[0],s.at[1],s.at[2],1))continue;
   const pulse=preferences.motion?1:.75+.25*Math.sin(time*1.3+s.t*.4);
   mesh(s.at[0]+(s.c[0]-s.at[0])*.06,s.at[1]+(s.c[1]-s.at[1])*.06,s.at[2]+(s.c[2]-s.at[2])*.06,.32,.22,.32,[pulse>.85?'#a8fff0':'#7fe8d8'],s.t,6,surface.light);
   if(!fast&&lights<3&&d<30&&typeof lxAdd==='function'){lxAdd('isle/glow/'+T.id+'/'+s.t,s.at[0],s.at[1],s.at[2],9,.45,1,.9,.9*pulse);lights++;}
  }
  // Mouths: a rough rock rim and two glowing marker stones on either side.
  for(const m of [T.m0,T.m1]){
   const c=isleTunPoint(T,m),R=isleTunR(T,m),d=Math.hypot(c[0]-cam.x,c[2]-cam.z);
   if(d>(fast?110:170)||!attends(c[0],c[1],c[2],R*1.6))continue;
   const out=m<0?-1:1,ring=[],rim=[];
   for(let k=0;k<12;k++){
    const ph=k/12*TAU,w=1+.12*Math.sin(ph*3+m);
    ring.push([c[0]-T.dz*Math.cos(ph)*R*w,c[1]+Math.sin(ph)*R*.9*w,c[2]+T.dx*Math.cos(ph)*R*w]);
    rim.push([c[0]-T.dz*Math.cos(ph)*R*1.5*w+T.dx*out*1.5,c[1]+Math.sin(ph)*R*1.3*w,c[2]+T.dx*Math.cos(ph)*R*1.5*w+T.dz*out*1.5]);
   }
   for(let k=0;k<12;k++){const j=(k+1)%12;polygon([ring[k],ring[j],rim[j],rim[k]],isleTunRock[k%3],null,null,surface.stone);}
   for(const side of [-1,1]){
    const sx=c[0]-T.dz*side*(R*1.35)+T.dx*out*2,sz=c[2]+T.dx*side*(R*1.35)+T.dz*out*2,sy=c[1]-R*.9;
    branch([sx,sy,sz],[sx,sy+R*1.5,sz],1.6,.75,isleTunRock[side+1],7,surface.stone);
    mesh(sx,sy+R*1.5+.35,sz,.55,.75,.55,['#9ff7ff','#5fd8e8'],0,8,surface.light);
   }
   if(d<120&&typeof lxAdd==='function')lxAdd('isle/mouth/'+T.id+'/'+out,c[0]+T.dx*out*3,c[1]+R*.6,c[2]+T.dz*out*3,16,.55,.95,1,1.3);
  }
 }
}
function refreshIslands(){
 const ix=Math.round(p.x/islandSpacing),iz=Math.round(p.z/islandSpacing);
 const radius=Math.ceil((preferences.range/metersPerUnit+50)/islandSpacing);
 visibleIslands=[];
 // Large islands are seen (and kept cached) as long as any part of them is in range.
 const bigs=bigIslesNear(p.x,p.z,radius*islandSpacing+60);
 for(const [key,isle] of islandCells){
  const [cx,cz]=key.split(',').map(Number);
  if(isle?.big&&bigs.includes(isle.plan))continue;
  if(Math.abs(ix-cx)>radius+2||Math.abs(iz-cz)>radius+2)islandCells.delete(key);
 }
 for(let x=ix-radius;x<=ix+radius;x++)for(let z=iz-radius;z<=iz+radius;z++){
  const island=islandCell(x,z);if(island)visibleIslands.push(island);
 }
 for(const b of bigs){const isle=islandCell(b.ix,b.iz);if(isle&&!visibleIslands.includes(isle))visibleIslands.push(isle);}
}

// ---- Island vegetation and salvage ------------------------------------------------
// Generated lazily per island from its own seeded stream, so island layout, recorders
// and the landmark never move. Heights come from the island mesh itself.
const floraGreens=[['#3f7a45','#2f6338','#5b9a55'],['#4c8a3f','#37702f','#77ae56'],['#2f6b4f','#255640','#4f8f6c'],['#6a8f3c','#52782c','#8fb04d']];
const floraBlossoms=['#ff5d73','#ffd24a','#fff3d6','#b58cff','#ff9a3c','#6fc3ff'];
const barrelPaints=[['#b2442f','#8e3425','#d0644c'],['#2f65a3','#244f82','#4a82c0'],['#d6a42f','#b0841f','#efc65a'],['#4e7d54','#3a6141','#6b9c71'],['#585e63','#41464b','#7b8288']];
function islandFlora(isle){
 if(isle.flora)return isle.flora;
 if(isle.big)return isle.flora=bigIsleFlora(isle);
 let st=(worldSeed^Math.imul(Math.round(isle.x*8),2654435761)^Math.imul(Math.round(isle.z*8),40503)^0x51f0a)>>>0;
 const roll=()=>{st=(Math.imul(st,1664525)+1013904223)>>>0;return st/4294967296;};
 const out=[],keep=[];
 const free=(x,z,r)=>keep.every(q=>(q[0]-x)**2+(q[1]-z)**2>(r+q[2])**2);
 const spot=(lo,hi,tries=40,r=.6)=>{
  for(let t=0;t<tries;t++){
   const a=roll()*TAU,d=Math.sqrt(roll())*1.02,x=isle.x+Math.cos(a)*isle.rx*d,z=isle.z+Math.sin(a)*isle.rz*d;
   const y=islandFloor(x,z);if(!(y>-Infinity))continue;
   const e=y-seaLevel;if(e<lo||e>hi)continue;
   const slope=Math.max(Math.abs(islandFloor(x+1,z)-y),Math.abs(islandFloor(x,z+1)-y));
   if(!(slope<1.3)||!free(x,z,r))continue;
   keep.push([x,z,r]);return [x,y,z,e];
  }
  return null;
 };
 const add=(k,at,h,extra={})=>{if(at)out.push({k,x:at[0],y:at[1],z:at[2],h,a:roll()*TAU,v:Math.floor(roll()*4),...extra});};
 const big=isle.rx*isle.rz;
 // palms on the beach and the first rise
 for(let i=0,n=4+Math.floor(roll()*4);i<n;i++)add('palm',spot(.15,1.5,80,.9),2.2+roll()*1.6);
 // broadleaf trees on the grass
 for(let i=0,n=8+Math.floor(roll()*6);i<n;i++)add('oak',spot(1,3.8,40,1.2),1.8+roll()*2.2);
 // conifers on the higher ground, plus the originally seeded positions
 for(let i=0,n=6+Math.floor(roll()*6);i<n;i++)add('pine',spot(2,9,40,1),2.4+roll()*2.6);
 for(const t of isle.trees)if(free(t.at[0],t.at[2],.8)){keep.push([t.at[0],t.at[2],.8]);out.push({k:'pine',x:t.at[0],y:t.at[1],z:t.at[2],h:t.h*1.3+1,a:roll()*TAU,v:Math.floor(roll()*4)});}
 // bushes
 for(let i=0,n=Math.round(big/18)+8;i<n;i++)add('bush',spot(.5,5,25,.5),.55+roll()*.6);
 // flower patches: three to five blooms of one colour
 for(let i=0,n=16+Math.floor(roll()*10);i<n;i++){
  const c=spot(.4,3.4,80,.45);if(!c)continue;
  const col=floraBlossoms[Math.floor(roll()*floraBlossoms.length)];
  add('flower',c,.3,{col,n:4+Math.floor(roll()*4)});
 }
 // an oil-drum camp washed up on the shore of some islands
 if(isle.landmark||roll()<.45){
  const c=spot(.12,1.4,160,.5);
  if(c){
   const count=3+Math.floor(roll()*4),paint=Math.floor(roll()*barrelPaints.length);
   for(let i=0;i<count;i++){
    let x=0,z=0,y=-Infinity;
    for(let t=0;t<14&&!(y>seaLevel+.2);t++){const a=roll()*TAU,d=.3+roll()*(1.1+t*.12);x=c[0]+Math.cos(a)*d;z=c[2]+Math.sin(a)*d;y=islandFloor(x,z);}
    if(!(y>seaLevel+.2))continue;
    out.push({k:'barrel',x,y,z,h:.6,a:roll()*TAU,v:Math.floor(roll()*4),paint:roll()<.6?paint:Math.floor(roll()*barrelPaints.length),down:roll()<.35});
   }
   for(let i=0,n=1+Math.floor(roll()*2);i<n;i++){let x=0,z=0,y=-Infinity;for(let t=0;t<14&&!(y>seaLevel+.2);t++){const a=roll()*TAU,d=.8+roll()*(.9+t*.1);x=c[0]+Math.cos(a)*d;z=c[2]+Math.sin(a)*d;y=islandFloor(x,z);}if(y>seaLevel+.2)out.push({k:'crate',x,y,z,h:.55,a:roll()*TAU,v:i});}
   const lx=c[0]+(roll()-.5)*3,lz=c[2]+(roll()-.5)*3,ly=islandFloor(lx,lz);if(ly>seaLevel+.2)out.push({k:'log',x:lx,y:ly,z:lz,h:1.6+roll(),a:roll()*TAU,v:0});
  }
 }
 // a few bleached logs on any beach
 for(let i=0,n=1+Math.floor(roll()*3);i<n;i++)add('log',spot(.25,.8,25,.8),1.2+roll()*1.4);
 // Grass tufts and island fauna, appended last so every seeded position above stays put.
 islandFauna(out,roll,spot,add,{grass:5+Math.floor(roll()*4),crabs:1+Math.floor(roll()*3),gulls:Math.floor(roll()*3),flying:0,seals:0},isle);
 return isle.flora=out;
}
function islandFauna(out,roll,spot,add,n,isle){
 for(let i=0;i<n.grass;i++)add('grass',spot(.3,6,20,.35),.38+roll()*.32,{n:6+Math.floor(roll()*5)});
 const shell=['#c8553a','#d97a2b','#a8432f','#b8613f'];
 for(let i=0;i<n.crabs;i++)add('crab',spot(.05,.7,30,.3),.22+roll()*.1,{col:shell[Math.floor(roll()*shell.length)]});
 for(let i=0;i<n.gulls;i++)add('gull',spot(.1,4,30,.4),.34+roll()*.08);
 for(let i=0;i<n.flying;i++){
  const a=roll()*TAU,d=roll()*.5,cx=isle.x+Math.cos(a)*isle.rx*d,cz=isle.z+Math.sin(a)*isle.rz*d;
  out.push({k:'gull',x:cx,y:seaLevel+14+roll()*16,z:cz,h:.4,a:roll()*TAU,v:Math.floor(roll()*4),fly:true,R:10+roll()*Math.min(isle.rx,isle.rz)*.45,speed:(.18+roll()*.14)*(roll()<.5?-1:1)});
 }
 // Seals haul out in small groups on the wide beaches.
 for(let i=0;i<n.seals;i++){
  const c=spot(.1,.9,120,1.4);if(!c)continue;
  add('seal',c,1+roll()*.3);
  for(let j=0,m=1+Math.floor(roll()*3);j<m;j++){
   const a=roll()*TAU,d=1.8+roll()*1.6,x=c[0]+Math.cos(a)*d,z=c[2]+Math.sin(a)*d,y=islandFloor(x,z);
   if(y>seaLevel+.1&&y<seaLevel+1.4)out.push({k:'seal',x,y,z,h:.8+roll()*.35,a:roll()*TAU,v:Math.floor(roll()*4)});
  }
 }
}
// Vegetation and fauna of a large island: the same kinds as the small islands in larger
// numbers (zoned by height: palms on the beach, broadleaf on the lowland, conifers up the
// ridges), plus seals, gull colonies and gulls circling over the ridge.
function bigIsleFlora(isle){
 let st=(worldSeed^Math.imul(Math.round(isle.x*8),2654435761)^Math.imul(Math.round(isle.z*8),40503)^0x2b1f0d)>>>0;
 const roll=()=>{st=(Math.imul(st,1664525)+1013904223)>>>0;return st/4294967296;};
 const out=[],keep=[],grid=new Map(),G=4;
 const free=(x,z,r)=>{
  const gx=Math.floor(x/G),gz=Math.floor(z/G);
  for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++)for(const q of grid.get(i*65536+j)||[])if((q[0]-x)**2+(q[1]-z)**2<=(r+q[2])**2)return false;
  return true;
 };
 const hold=(x,z,r)=>{const k=Math.floor(x/G)*65536+Math.floor(z/G);let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push([x,z,r]);keep.push([x,z,r]);};
 const spot=(lo,hi,tries=40,r=.6)=>{
  for(let t=0;t<tries;t++){
   const a=roll()*TAU,d=Math.sqrt(roll())*1.15,x=isle.x+Math.cos(a)*isle.rx*d,z=isle.z+Math.sin(a)*isle.rz*d;
   const y=islandFloor(x,z);if(!(y>-Infinity))continue;
   const e=y-seaLevel;if(e<lo||e>hi)continue;
   const slope=Math.max(Math.abs(islandFloor(x+1,z)-y),Math.abs(islandFloor(x,z+1)-y));
   if(!(slope<1.3)||!free(x,z,r))continue;
   hold(x,z,r);return [x,y,z,e];
  }
  return null;
 };
 const add=(k,at,h,extra={})=>{if(at)out.push({k,x:at[0],y:at[1],z:at[2],h,a:roll()*TAU,v:Math.floor(roll()*4),...extra});};
 const top=isle.highest-6-seaLevel;
 for(let i=0,n=22+Math.floor(roll()*10);i<n;i++)add('palm',spot(.15,1.8,60,.9),2.4+roll()*2);
 for(let i=0,n=46+Math.floor(roll()*16);i<n;i++)add('oak',spot(1,top*.45,40,1.3),2+roll()*2.6);
 for(let i=0,n=40+Math.floor(roll()*16);i<n;i++)add('pine',spot(top*.3,top,40,1.1),2.8+roll()*3);
 for(const t of isle.trees)if(free(t.at[0],t.at[2],.9)){hold(t.at[0],t.at[2],.9);out.push({k:'pine',x:t.at[0],y:t.at[1],z:t.at[2],h:t.h*1.3+1.4,a:roll()*TAU,v:Math.floor(roll()*4)});}
 for(let i=0;i<90;i++)add('bush',spot(.5,top*.8,25,.5),.6+roll()*.7);
 for(let i=0;i<40;i++){
  const c=spot(.4,top*.5,60,.45);if(!c)continue;
  add('flower',c,.3,{col:floraBlossoms[Math.floor(roll()*floraBlossoms.length)],n:4+Math.floor(roll()*4)});
 }
 for(let i=0,n=4+Math.floor(roll()*5);i<n;i++)add('log',spot(.25,.9,25,.8),1.3+roll()*1.6);
 islandFauna(out,roll,spot,add,{grass:70,crabs:10+Math.floor(roll()*6),gulls:8+Math.floor(roll()*6),flying:4+Math.floor(roll()*3),seals:2+Math.floor(roll()*3)},isle);
 return out;
}
// Per-plant variety comes from a hash of the plant's position, never from the
// generator's roll() stream, so layouts stay identical across versions.
function floraHash(f,salt){const s=Math.sin(f.x*12.9898+f.z*78.233+salt*37.719)*43758.5453;return s-Math.floor(s);}
const floraToneCache=new Map();
function floraTone(hex,k){
 k=Math.round(k*32)/32;const key=hex+k;let c=floraToneCache.get(key);
 if(!c){const n=parseInt(hex.slice(1),16);c='#'+[16,8,0].map(s=>Math.max(0,Math.min(255,Math.round((n>>s&255)*k))).toString(16).padStart(2,'0')).join('');floraToneCache.set(key,c);}
 return c;
}
// Wind: a slow gust along one prevailing direction; frozen under reduced motion.
const floraWind=[.8,.6];
function floraSway(f,rate,salt){return preferences.motion?0:Math.sin(time*rate+floraHash(f,salt)*TAU);}
const palmLeaves=[['#2d5a2a','#3f7d36','#7a9c44'],['#2a5630','#3b7a3c','#86a64c'],['#325c27','#4a8a38','#9aa852'],['#2b5a35','#3e8045','#7fa456']];
const palmOld=['#5e5f2c','#857b3c','#a8915a'];
const pinePaint=[['#163529','#24503f','#4b7a55'],['#173627','#2a5540','#56825a'],['#143437','#21504f','#467a6c'],['#1b3a28','#2d5a3c','#5f8a52']];
const floraUp=[0,1,0];
// Coconut palm: a curved, tapering, ringed trunk and a crown of arching fronds.
// Each frond is a folded ribbon (rib along the middle, edges hanging down)
// drawn as one fan polygon per segment, darker at the heart, sun-bleached at the tip.
// HD flora (serrated fronds, more boughs, rounder clumps, fauna detail) unless the quality
// preference is 'fast' or the economy mode is on.
function floraHD(){return !(economy||preferences.quality==='fast');}
function drawPalm(f,full,mid){
 const hd=floraHD(), {x,y,z,h,a}=f,lx=Math.cos(a),lz=Math.sin(a),bend=.36+.16*floraHash(f,3);
 const sw=floraSway(f,1.1,1)*h*.035,swx=floraWind[0]*sw,swz=floraWind[1]*sw;
 const B=[x,y-.12,z],P=[x+lx*h*bend*.85,y+h*.4,z+lz*h*bend*.85],C=[x+lx*h*bend+swx,y+h*.9,z+lz*h*bend+swz];
 const at=t=>{const u=1-t,A=u*u,M=2*u*t,E=t*t;return [A*B[0]+M*P[0]+E*C[0],A*B[1]+M*P[1]+E*C[1],A*B[2]+M*P[2]+E*C[2]];};
 const segs=full?6:mid?2:1,r0=.1+h*.012,r1=.058,rad=t=>r0+(r1-r0)*t;
 let prev=B;
 for(let i=1;i<=segs;i++){
  const t=i/segs,q=at(t);
  branch(prev,q,rad((i-1)/segs)*(i===1?1.3:1),rad(t),i%2?'#8b6a45':'#7c5d3e',6,surface.plant);
  if(full&&i<segs)branch(q,at(t+.03),rad(t)+.02,rad(t)+.014,'#5b4430',6,surface.plant);
  prev=q;
 }
 if(full){
  mesh(C[0],C[1]-.04,C[2],.13,.17,.13,['#7d6c3d','#56452a'],a,8,surface.plant);
  const nuts=[['#6f7f2c','#4b581d'],['#7a5a2e','#4c3519'],['#66772a','#445217']];
  for(let k=0;k<3;k++){const t=a+k*2.1;mesh(C[0]+Math.cos(t)*.11,C[1]-.15-.03*k,C[2]+Math.sin(t)*.11,.085,.09,.085,nuts[k],t,8,surface.plant);}
 }
 const n=full?8+Math.floor(floraHash(f,4)*5):mid?6:4,steps=full?3:mid?2:1,pal=palmLeaves[f.v%palmLeaves.length];
 for(let i=0;i<n;i++){
  const hv=floraHash(f,10+i),t=a+i*TAU/n+(hv-.5)*.5,dx=Math.cos(t),dz=Math.sin(t),sx=-dz,sz=dx;
  const old=full&&hv<.16,L=h*(.5+.14*floraHash(f,30+i))*(old?.88:1);
  const lift=old?-.05:(i%2?.22:.32)-.08*hv,drop=old?1.1:.42+.25*hv,tone=.92+.16*hv;
  const flutter=preferences.motion?0:Math.sin(time*1.7+i*1.3+hv*6)*.035*L;
  const rib=u=>{const yv=L*(lift*Math.sin(u*2.83)*1.4-drop*u*u*u),w=u*u;
   return [C[0]+dx*L*u+swx*u+sx*flutter*w,C[1]+yv-Math.abs(flutter)*w*.4,C[2]+dz*L*u+swz*u+sz*flutter*w];};
  const width=u=>L*(.03+.15*Math.sin(Math.min(1,u*1.1)*Math.PI));
  const edge=(u,side)=>{const r=rib(u),w=width(u);return [r[0]+sx*w*side,r[1]-w*.55,r[2]+sz*w*side];};
  const nl=[sx*.5,.86,sz*.5],nr=[-sx*.5,.86,-sz*.5];
  for(let s=0;s<steps;s++){
   const u0=s/steps,u1=(s+1)/steps,r0=rib(u0),r1=rib(u1),col=floraTone((old?palmOld:pal)[steps===1?1:Math.round(s*2/(steps-1))],tone);
   if(hd&&full){
    // HD frond: the edge is cut into leaflets (alternating tips and notches), same single polygon.
    const right=[],left=[],q=4;
    for(let m=1;m<q*2;m++){
     const u=u0+(u1-u0)*m/(q*2),r=rib(u),w=width(u)*(m%2?1.32:.5),fw=m%2?(u1-u0)*.18*L:0;
     right.push([r[0]+sx*w+dx*fw,r[1]-w*.62,r[2]+sz*w+dz*fw]);left.push([r[0]-sx*w+dx*fw,r[1]-w*.62,r[2]-sz*w+dz*fw]);
    }
    polygon([r0,...right,r1,...left.reverse()],col,null,[floraUp,...right.map(()=>nl),floraUp,...left.map(()=>nr)],surface.plant);
    continue;
   }
   if(u1>=1)polygon([r0,edge(u0,1),r1,edge(u0,-1)],col,null,[floraUp,nl,floraUp,nr],surface.plant);
   else polygon([r0,edge(u0,1),edge(u1,1),r1,edge(u1,-1),edge(u0,-1)],col,null,[floraUp,nl,nl,floraUp,nr,nr],surface.plant);
  }
 }
}
// Broadleaf: a trunk that forks into tapering limbs, each carrying a leaf clump;
// a dark core fakes the shade inside the canopy, the crown clump catches the sun.
function drawOak(f,full,mid){
 const {x,y,z,h,a,v}=f,k=.9+.2*floraHash(f,1),g=floraGreens[v%floraGreens.length],hq=full&&floraHD()?3:0;
 const sw=floraSway(f,.9,2)*h*.018,wx=floraWind[0]*sw,wz=floraWind[1]*sw;
 const lean=floraHash(f,3)*TAU,fork=[x+Math.cos(lean)*h*.05,y+h*.36,z+Math.sin(lean)*h*.05];
 const bark='#6b4a31',limb='#5c4230',CY=y+h*.66,R=h*.42;
 const sunny=[floraTone(g[2],k*1.06),floraTone(g[0],k),floraTone(g[1],k*.7)];
 branch([x,y-.15,z],fork,h*.075+.05,h*.055+.03,bark,full?8:6,surface.plant);
 if(!mid){mesh(x+wx,CY,z+wz,R*1.05,R*.82,R*1.05,sunny,a,9,surface.plant);return;}
 if(full)for(let j=0;j<2;j++){const t=lean+2+j*2.3;branch([x+Math.cos(t)*h*.13,y-.1,z+Math.sin(t)*h*.13],[x,y+h*.13,z],h*.025,h*.05,limb,5,surface.plant);}
 mesh(x+wx*.5,CY-R*.08,z+wz*.5,R*.8,R*.6,R*.8,[floraTone(g[0],k*.8),floraTone(g[1],k*.62),floraTone(g[1],k*.48)],a,full?10:8,surface.plant);
 const arms=full?2+Math.floor(floraHash(f,4)*3):2;
 for(let j=0;j<arms;j++){
  const hv=floraHash(f,10+j),t=a+j*TAU/arms+(hv-.5)*.8,reach=R*(.5+.2*hv),lift=(hv-.3)*R*.35;
  const end=[x+Math.cos(t)*reach+wx,CY+lift,z+Math.sin(t)*reach+wz];
  branch(fork,[fork[0]+(end[0]-fork[0])*.75,fork[1]+(end[1]-fork[1])*.75,fork[2]+(end[2]-fork[2])*.75],h*.045,h*.016,limb,5,surface.plant);
  const r=R*(.52+.16*floraHash(f,20+j));
  mesh(end[0],end[1],end[2],r,r*.78,r,lift<0?[sunny[1],sunny[2],floraTone(g[1],k*.55)]:sunny,t,full?11+hq:9,surface.plant);
 }
 mesh(x+wx*1.3,CY+R*.42,z+wz*1.3,R*.58,R*.46,R*.58,[floraTone(g[2],k*1.14),floraTone(g[2],k*.98),floraTone(g[0],k*.8)],a+1,full?11+hq:9,surface.plant);
 if(full)for(let j=0;j<2;j++){const t=a+(j+.5)*TAU/arms+.4;mesh(x+Math.cos(t)*R*.62+wx,CY-R*.2,z+Math.sin(t)*R*.62+wz,R*.42,R*.32,R*.42,[sunny[1],sunny[2],floraTone(g[1],k*.5)],t,9,surface.plant);}
}
// Conifer: a straight tapering trunk and tiers of drooping boughs. Each tier is
// a star-shaped skirt (one fan polygon): a dark underside, the bough layer, and
// lighter tips offset half a bough so the silhouette stays ragged.
function drawPine(f,full,mid){
 const {x,y,z,h,v}=f,k=.88+.2*floraHash(f,1),pal=pinePaint[v%pinePaint.length];
 const T=full?Math.min(7,Math.max(4,Math.round(3.2+h*.62+floraHash(f,2)))):mid?4:3,spokes=full?(floraHD()?11:8):6;
 const sw=floraSway(f,.8,3)*h*.022;
 branch([x,y-.1,z],[x+floraWind[0]*sw,y+h*.92,z+floraWind[1]*sw],h*.05+.05,.025,'#5a402b',6,surface.plant);
 const skirt=(cx,cy,cz,top,r,rot,col,droop,salt)=>{
  const verts=[[cx,top,cz]],norms=[floraUp];
  for(let i=0;i<=spokes;i++){
   const b=rot+(i%spokes)*TAU/spokes,c=b+Math.PI/spokes,ro=r*(.86+.28*floraHash(f,salt+i%spokes));
   verts.push([cx+Math.cos(b)*ro,cy-ro*droop,cz+Math.sin(b)*ro]);norms.push([Math.cos(b)*.62,.78,Math.sin(b)*.62]);
   if(i<spokes){verts.push([cx+Math.cos(c)*r*.55,cy+r*.1,cz+Math.sin(c)*r*.55]);norms.push([Math.cos(c)*.5,.86,Math.sin(c)*.5]);}
  }
  polygon(verts,col,null,norms,surface.plant);
 };
 let top=y+h;
 for(let j=0;j<T;j++){
  const q=j/(T-1),r=h*(.38-.27*q)*(.92+.16*floraHash(f,10+j)),yb=y+h*(.2+.62*q),ox=x+floraWind[0]*sw*q,oz=z+floraWind[1]*sw*q;
  const apex=yb+h*(.24-.07*q),rot=f.a+j*.9,shade=k*(.86+.18*q);
  if(full)skirt(ox,yb-h*.03,oz,apex-h*.06,r*.92,rot+.2,floraTone(pal[0],k*.8),.42,40+j*9);
  skirt(ox,yb,oz,apex,r,rot,floraTone(pal[1],shade),.3,60+j*9);
  if(mid)skirt(ox,yb-h*.025,oz,apex-h*.04,r*1.04,rot+Math.PI/spokes,floraTone(pal[2],shade),.36,80+j*9);
  top=apex;
 }
 if(mid)branch([x+floraWind[0]*sw,top-h*.02,z+floraWind[1]*sw],[x+floraWind[0]*sw*1.2,top+h*.1,z+floraWind[1]*sw*1.2],h*.035,.004,floraTone(pal[2],k),5,surface.plant);
}
// Shrub: a few overlapping clumps over a shaded base, some in blossom.
function drawBush(f,full,mid,greens){
 const {x,y,z,h,a,v}=f,k=.9+.2*floraHash(f,1);
 const lit=[floraTone(greens[2],k),floraTone(greens[0],k),floraTone(greens[1],k*.68)];
 if(!mid){mesh(x,y+h*.28,z,h*.55,h*.4,h*.55,lit,a,8,surface.plant);return;}
 const n=full?4+Math.floor(floraHash(f,2)*2):2;
 if(full)mesh(x,y+h*.1,z,h*.62,h*.2,h*.62,[floraTone(greens[1],k*.6),floraTone(greens[1],k*.42)],a,8,surface.plant);
 for(let i=0;i<n;i++){const t=a+i*2.4,d=h*.34*(i>0)*(.8+.4*floraHash(f,10+i)),r=h*(.5-.05*i);
  mesh(x+Math.cos(t)*d,y+h*(.3+.08*(i%2)),z+Math.sin(t)*d,r,r*.76,r,lit,t,full?(floraHD()?13:10):8,surface.plant);}
 if(full&&(v===0||(v===2&&floraHash(f,3)<.5))){
  const bloom=floraBlossoms[Math.floor(floraHash(f,4)*floraBlossoms.length)];
  for(let i=0;i<6;i++){const t=a+i*1.13,d=h*(.3+.12*(i%3));mesh(x+Math.cos(t)*d,y+h*(.5+.06*(i%2)),z+Math.sin(t)*d,.05,.04,.05,[floraTone(bloom,1.1),bloom],t,6,surface.plant);}
 }
}
const gullPaint=['#f4f4ee','#e9ebe6','#9aa3a8','#3b3f44'],sealPaint=[['#6d655c','#4f4943','#8c8276'],['#5d6164','#44484b','#7d8285'],['#7a6a58','#5a4d40','#958470'],['#585450','#3f3c39','#77726c']];
// Grass tufts, shore crabs, gulls (perched or circling) and hauled-out seals.
function drawIslandFauna(f,near){
 const {x,y,z,h,a,v}=f,hd=floraHD(),still=preferences.motion;
 if(f.k==='grass'){
  if(near>(hd?48:26))return;
  const n=hd?f.n:Math.min(4,f.n),verts=[[x,y-.02,z]],norms=[floraUp],sw=still?0:Math.sin(time*1.6+floraHash(f,3)*TAU)*.08*h;
  for(let i=0;i<n;i++){
   const t=a+i*TAU/n+(floraHash(f,10+i)-.5)*.6,r=.05+.04*floraHash(f,20+i),tall=h*(.7+.5*floraHash(f,30+i)),lean=.18+.2*floraHash(f,40+i);
   const c=Math.cos(t),s=Math.sin(t);
   verts.push([x+Math.cos(t-.35)*r,y,z+Math.sin(t-.35)*r],[x+c*tall*lean+floraWind[0]*sw,y+tall,z+s*tall*lean+floraWind[1]*sw],[x+Math.cos(t+.35)*r,y,z+Math.sin(t+.35)*r]);
   norms.push([c*.4,.9,s*.4],[c*.3,.95,s*.3],[c*.4,.9,s*.4]);
  }
  polygon(verts,floraTone(['#6f9a3e','#7fa848','#5f8c3a','#94a65a'][v%4],.92+.16*floraHash(f,2)),null,norms,surface.plant);
  return;
 }
 if(f.k==='crab'){
  if(near>(hd?40:22))return;
  const walk=still?0:Math.sin(time*.55+floraHash(f,2)*TAU)*.5,sx=-Math.sin(a),sz=Math.cos(a);
  const cx=x+sx*walk,cz=z+sz*walk,cy=y+h*.35,dark=floraTone(f.col,.62);
  mesh(cx,cy,cz,h*.62,h*.3,h*.48,[f.col,dark],a,hd?10:7,surface.skin);
  for(const side of [-1,1])mesh(cx+Math.cos(a)*h*.62+sx*side*h*.36,cy+h*.06,cz+Math.sin(a)*h*.62+sz*side*h*.36,h*.2,h*.14,h*.15,[f.col,dark],a,6,surface.skin);
  if(hd&&near<18){
   const step=still?0:Math.sin(time*7+floraHash(f,4)*TAU)*.25;
   for(const side of [-1,1])for(let l=0;l<3;l++){
    const along=(l-1)*h*.32,bx=cx+Math.cos(a)*along+sx*side*h*.4,bz=cz+Math.sin(a)*along+sz*side*h*.4;
    branch([bx,cy,bz],[bx+sx*side*h*.45+Math.cos(a)*step*h*(l%2?1:-1)*.3,y+.01,bz+sz*side*h*.45+Math.sin(a)*step*h*(l%2?1:-1)*.3],h*.05,h*.03,dark,4,surface.skin);
   }
   for(const side of [-.3,.3])mesh(cx+Math.cos(a+side)*h*.5,cy+h*.28,cz+Math.sin(a+side)*h*.5,h*.06,h*.08,h*.06,['#1a1714'],0,5,surface.skin);
  }
  return;
 }
 if(f.k==='seal'){
  if(near>(hd?90:55))return;
  const p0=sealPaint[v%sealPaint.length],ca=Math.cos(a),sa=Math.sin(a),L=h*.95;
  const lift=still?0:Math.max(0,Math.sin(time*.35+floraHash(f,2)*TAU)-.55)*1.8;
  const breath=still?1:1+.03*Math.sin(time*1.4+floraHash(f,3)*9);
  mesh(x,y+h*.28*breath,z,h*.36,h*.27*breath,L*.92,p0,a+Math.PI/2,hd?14:9,surface.skin);
  mesh(x-ca*L*.95,y+h*.22,z-sa*L*.95,h*.24,h*.18,L*.4,[p0[1],p0[2]],a+Math.PI/2,hd?10:7,surface.skin);
  const hx=x+ca*L*.92,hz=z+sa*L*.92,hy=y+h*(.42+.28*lift);
  mesh(hx,hy,hz,h*.22,h*.2,h*.26,[p0[2],p0[0]],a+Math.PI/2,hd?12:8,surface.skin);
  if(near<45){
   mesh(hx+ca*h*.22,hy-h*.04,hz+sa*h*.22,h*.1,h*.08,h*.1,[p0[1]],a,6,surface.skin);
   const tail=[x-ca*L*1.35,y+h*.12,z-sa*L*1.35];
   polygon([[tail[0]+sa*h*.05,tail[1],tail[2]-ca*h*.05],[x-ca*L*1.75+sa*h*.32,y+.05,z-sa*L*1.75-ca*h*.32],[x-ca*L*1.62,y+.08,z-sa*L*1.62],[x-ca*L*1.75-sa*h*.32,y+.05,z-sa*L*1.75+ca*h*.32],[tail[0]-sa*h*.05,tail[1],tail[2]+ca*h*.05]],p0[1],null,null,surface.skin);
   for(const side of [-1,1])branch([x+ca*L*.4+sa*side*h*.3,y+h*.2,z+sa*L*.4-ca*side*h*.3],[x+ca*L*.15+sa*side*h*.62,y+.04,z+sa*L*.15-ca*side*h*.62],h*.09,h*.05,p0[1],5,surface.skin);
   if(hd&&near<25)for(const side of [-1,1])mesh(hx+ca*h*.14-sa*side*h*.09,hy+h*.07,hz+sa*h*.14+ca*side*h*.09,h*.035,h*.035,h*.035,['#0d0c0b'],0,5,surface.skin);
  }
  return;
 }
 // Gulls: perched birds face the wind; flying ones circle and glide with a slow wingbeat.
 let gx=x,gy=y+h*.55,gz=z,yaw=a,flap=0,wing=h*1.6;
 if(f.fly){
  const t=(still?0:time)*f.speed+a;
  gx=x+Math.cos(t)*f.R;gz=z+Math.sin(t)*f.R;gy=y+(still?0:Math.sin(time*.4+a)*1.5);
  yaw=t+(f.speed>0?Math.PI/2:-Math.PI/2);flap=still?.2:Math.sin(time*(5+v)+a*3)*(Math.sin(time*.7+a)>0?.9:.12);wing=h*3.4;
  if(Math.hypot(gx-cam.x,gz-cam.z)>(hd?130:80)||!attends(gx,gy,gz,wing))return;
 }else if(near>(hd?55:30))return;
 const ca=Math.cos(yaw),sa=Math.sin(yaw),sx=-sa,sz=ca;
 mesh(gx,gy,gz,h*.3,h*.28,h*.62,[gullPaint[0],gullPaint[1]],yaw+Math.PI/2,hd?10:7,surface.skin);
 mesh(gx+ca*h*.62,gy+h*(f.fly?.08:.28),gz+sa*h*.62,h*.2,h*.19,h*.22,[gullPaint[0]],yaw,hd?8:6,surface.skin);
 if(hd)branch([gx+ca*h*.8,gy+h*(f.fly?.06:.26),gz+sa*h*.8],[gx+ca*h*1.08,gy+h*(f.fly?.03:.22),gz+sa*h*1.08],h*.05,h*.015,'#e8b23a',4,surface.skin);
 if(f.fly){
  for(const side of [-1,1]){
   const root=[gx+sx*side*h*.2,gy+h*.1,gz+sz*side*h*.2],elbow=[gx+sx*side*wing*.5-ca*h*.1,gy+h*.1+flap*wing*.35,gz+sz*side*wing*.5-sa*h*.1];
   const tip=[gx+sx*side*wing-ca*h*.45,gy+h*.1+flap*wing*.55,gz+sz*side*wing-sa*h*.45];
   polygon([[root[0]+ca*h*.3,root[1],root[2]+sa*h*.3],[elbow[0]+ca*h*.25,elbow[1],elbow[2]+sa*h*.25],elbow,[root[0]-ca*h*.3,root[1],root[2]-sa*h*.3]],gullPaint[2],null,null,surface.skin);
   polygon([[elbow[0]+ca*h*.25,elbow[1],elbow[2]+sa*h*.25],tip,elbow],hd?gullPaint[3]:gullPaint[2],null,null,surface.skin);
  }
 }else{
  for(const side of [-1,1])mesh(gx+sx*side*h*.22-ca*h*.08,gy+h*.12,gz+sz*side*h*.22-sa*h*.08,h*.12,h*.16,h*.55,[gullPaint[2],gullPaint[3]],yaw+Math.PI/2,6,surface.skin);
  if(hd&&near<25)for(const side of [-1,1])branch([gx+sx*side*h*.1,gy-h*.15,gz+sz*side*h*.1],[gx+sx*side*h*.1,y,gz+sz*side*h*.1],h*.03,h*.025,'#d99a3a',4,surface.skin);
 }
}
function drawIslandFlora(isle,level,distance){
 const list=islandFlora(isle);
 for(const f of list){
  const {x,y,z,h,a,v}=f,near=Math.hypot(x-cam.x,z-cam.z);
  if(!f.fly&&!attends(x,y+h*.5,z,h*.9+.5,level===0?150:175))continue;
  const greens=floraGreens[(v+(f.k==='bush'?1:0))%floraGreens.length],full=near<50,mid=near<95;
  if(f.k==='oak')drawOak(f,full,mid);
  else if(f.k==='pine')drawPine(f,full,mid);
  else if(f.k==='palm')drawPalm(f,full,mid);
  else if(f.k==='bush')drawBush(f,full,mid,greens);
  else if(f.k==='flower'){
   if(near>85)continue;
   for(let i=0;i<f.n;i++){
    const t=a+i*TAU/f.n,d=.12+.1*((v+i)%3),ox=x+Math.cos(t)*d,oz=z+Math.sin(t)*d,oy=islandFloor(ox,oz),by=oy>-Infinity?oy:y,top=.26+.07*((i+v)%3);
    if(near<42)branch([ox,by-.02,oz],[ox,by+top,oz],.014,.01,'#3f7d3c',4,surface.plant);
    mesh(ox,by+top+.03,oz,.1,.06,.1,[f.col,'#fff3b0'],t,6,surface.plant);
    if(near<30)mesh(ox,by+top+.08,oz,.035,.028,.035,['#ffd24a'],0,5,surface.light);
   }
  }else if(f.k==='barrel'){
   if(near>130)continue;
   const paint=barrelPaints[f.paint];
   if(!f.down){
    tower(x,y-.02,z,.27,.62,paint,12,1.0,a);
    tower(x,y+.1,z,.28,.045,['#25282b'],12,1.0,a);tower(x,y+.46,z,.28,.045,['#25282b'],12,1.0,a);
    if(near<45)mesh(x+.1,y+.63,z+.05,.05,.025,.05,['#d9d9d0'],0,6,surface.metal);
   }else{
    const dx=Math.cos(a)*.31,dz=Math.sin(a)*.31,cy=y+.27;
    branch([x-dx,cy,z-dz],[x+dx,cy,z+dz],.27,.27,paint[v%3],12,surface.metal);
    for(const t of [-.8,-.1,.8]){const ex=x+dx*t,ez=z+dz*t;branch([ex-dx*.08,cy,ez-dz*.08],[ex+dx*.08,cy,ez+dz*.08],.285,.285,'#25282b',12,surface.metal);}
    if(near<50)disk(x+Math.cos(a+1.2)*.7,y+.02,z+Math.sin(a+1.2)*.7,.5,.36,'#14120faa',10);
   }
  }else if(f.k==='crate'){
   if(near>110)continue;
   box(x,y-.02,z,.72,.55,.72,['#8b6a43','#6c5232','#a98558']);
   if(f.v===0&&near<60)box(x+.1,y+.53,z-.05,.5,.4,.5,['#7f6039','#624a2c','#9c7a4e']);
  }else if(f.k==='grass'||f.k==='crab'||f.k==='gull'||f.k==='seal'){
   drawIslandFauna(f,near);
  }else if(f.k==='log'){
   if(near>100)continue;
   const dx=Math.cos(a)*h*.5,dz=Math.sin(a)*h*.5;
   branch([x-dx,y+.08,z-dz],[x+dx,y+.1,z+dz],.1,.075,'#9a8566',6,surface.plant);
  }
 }
}

// Large islands: LOD by distance to the shore (not the centre), the tunnel bores, a wider
// surf line and the island's flora and fauna.
function drawBigIsland(isle){
 const centre=Math.hypot(isle.x-p.x,isle.z-p.z),distance=Math.max(0,centre-isle.shoreR);
 if(distance>preferences.range/metersPerUnit+30)return;
 const bore=isle.tunnels.some(T=>{const h=isleTunHit(T,cam.x,cam.z,cam.y);return h&&h.dist<h.R+24;});
 if(!bore&&!attends(isle.x,60,isle.z,isle.reach))return;
 const radiusPixels=focal*Math.max(isle.rx,isle.rz)/Math.max(1,centre);
 const level=!renderer?2:distance<70||bore||(cam.y<seaLevel&&distance<140)?0:radiusPixels>70||distance<220?1:2;
 const faces=bigIsleDrawMesh(isle,level);
 if(renderer)renderer.island(faces);
 else for(const {a,b,c,color} of faces)polygon([a,b,c],color,null,null,surface.stone);
 drawIsleTunnels(isle);
 if(level===2)return;
 if(distance<90&&attends(isle.x,seaLevel+8,isle.z,isle.shoreR*1.1)){
  const n=isle.coast.length;
  for(let i=0;i<n;i++){
   const j=(i+1)%n,swash=.5+.5*Math.sin(time*1.5+i*.53);
   if(swash<.22)continue;
   const v=isle.coast[i];if(Math.hypot(v[0]-p.x,v[2]-p.z)>110)continue;
   const rim=(k,spread)=>{const q=isle.coast[k];return [isle.x+(q[0]-isle.x)*spread,seaLevel+.32+.2*Math.sin(time+i*.4),isle.z+(q[2]-isle.z)*spread];};
   polygon([rim(i,1.03),rim(j,1.03),rim(j,1.045+.01*swash),rim(i,1.045+.01*swash)],'#d2e5daaf');
  }
 }
 drawIslandFlora(isle,level,distance);
}
function drawIslands(){
 for(const isle of visibleIslands){
  if(isle.big){drawBigIsland(isle);continue;}
  const distance=Math.hypot(isle.x-p.x,isle.z-p.z);
  if(distance>preferences.range/metersPerUnit+30||!attends(isle.x,40,isle.z,92))continue;
  const radiusPixels=focal*Math.max(isle.rx,isle.rz)/Math.max(1,distance);
  // Underwater the flank fills the view at long range, so keep the reef-wall
  // mesh (spurs and grooves) out to 120 units; above water the coarse LODs suffice.
  const level=distance<48||radiusPixels>115||(cam.y<seaLevel&&distance<120)?0:radiusPixels>38?1:2;
  if(distance>175&&!renderer){
   const {x,z,rx,highest}=isle,peak=highest-6;
   const ridge=[[x-rx*.78,99.8,z],[x-rx*.41,101,z],[x-rx*.17,peak-1.2,z],[x+rx*.16,peak,z],[x+rx*.72,99.8,z]];
   if(cam.y<seaLevel)ridge.push([x+rx,-45,z],[x-rx,-45,z]);
   polygon(ridge,cam.y>=seaLevel?'#354e56':'#155074');continue;
  }
  if(renderer)renderer.island(isle.meshFor(level));else for(const {a,b,c,color} of isle.meshFor(level))polygon([a,b,c],color,null,null,surface.stone);
  if(isle.landmark&&renderer&&attends(isle.summit[0],isle.summit[1]+11,isle.z,17,drawDistance)){
   renderer.actor('lighthouse',isle.summit,[1,0,0,0,1,0,0,0,1],[0,0,0,0]);
  }
  const b=isle.recorder;
  if(b&&attends(b.x,b.y,b.z,2,85)){
   const bob=.18*Math.sin(time*1.35+b.x),y=b.y+bob;
   const paint=['#b77344','#925d42','#bf9465'];
   tower(b.x,y-.32,b.z,.49,.59,paint,8);
   tower(b.x,y+.27,b.z,.095,1.15,['#586964'],6);
   const lamp=oceanHistory.has(b.id)?'#657a70':Math.sin(time*2.7+b.archive)>.1?'#fff2b0':'#b59d65';
   mesh(b.x,y+1.48,b.z,.13,.20,.13,[lamp],0,8,surface.light);
   if(distance<30)branch([b.x,y-.32,b.z],[b.x+.25,y-3,b.z],.035,.022,'#506162',6);
  }
  if(level===2||!attends(isle.x,seaLevel+8,isle.z,32))continue;
  for(let i=0;i<isle.coast.length;i++){
   const j=(i+1)%isle.coast.length,swash=.5+.5*Math.sin(time*1.5+i*.53);
   if(swash<.22)continue;
   const rim=(k,spread)=>{const v=isle.coast[k];return [isle.x+(v[0]-isle.x)*spread,seaLevel+.32+.2*Math.sin(time+i*.4),isle.z+(v[2]-isle.z)*spread];};
   polygon([rim(i,1.04),rim(j,1.04),rim(j,1.06+.015*swash),rim(i,1.06+.015*swash)],'#d2e5daaf');
  }
  drawIslandFlora(isle,level,distance);
 }
}

// Two cross-valleys cut through the harbour shelf. The west fork descends
// to the hydrophone basin; the east fork skirts the raised pump outcrop.
function harbourRelief(x,z){
 if(Math.abs(x)>62||z < -25||z>52)return 0;
 const west=x<0,dist=Math.abs(x);
 const entrance=Math.min(1,Math.max(0,(dist-3)/12));
 const coast=Math.min(1,(62-dist)/10,(52-z)/10,(z+25)/9);
 const axis=west?4+5*Math.sin(dist*.095):9+dist*.28+3*Math.sin(dist*.11);
 const valley=Math.exp(-((z-axis)**2)/(west?45:33));
 const basin=west?6*Math.exp(-((dist-29)**2)/110):0;
 const knoll=west?0:10*Math.exp(-((x-25)**2)/80-((z-30)**2)/50);
 return coast*(knoll-entrance*(west?12+basin:9)*valley);
}
function seabed(x,z){
 if(annexes.some(a=>within(x,z,a,1)||within(x,z,a.connector,1)))return 0;
 const harbour=harbourRelief(x,z)+sectorBasin(x,z);
 if(within(x,z,district,7))return harbour;
 const edge=Math.max(0,Math.abs(x)-30);
 const blend=Math.min(1,offshore(x,z)/24),phase=(worldSeed%4096)*.17;
 const cs=Math.cos(phase),sn=Math.sin(phase),u=x*cs+z*sn,v=z*cs-x*sn;
 const ridges=-4+5*Math.sin(u*.043+phase)*Math.cos(v*.059-phase)+3.2*Math.sin(v*.105+u*.024+phase)+2.4*Math.sin(u*.014-v*.032+phase*.77);
 // A meandering fault exposes a rock shelf, with a deeper trench along its foot.
 const fault=v+12*Math.sin(u*.043+phase)+5*Math.sin(u*.11-phase);
 const ledge=Math.tanh(4*Math.sin(fault*.084));
 const trench=Math.exp(-((Math.sin(fault*.084)+.24)**2)/.045);
 const relief=12*ledge-8*trench+4.2*Math.cos(u*.067+phase);
 const canyonAxis=v-34*Math.sin(u*.019+phase)-14*Math.sin(u*.047);
 const canyon=28*Math.exp(-((Math.sin(canyonAxis*.018)/.24)**2));
 const bed=Math.max(-76,blend*(ridges+relief-canyon)-Math.min(15,edge*.14)*(.58+.25*Math.sin(x*.021)*Math.cos(z*.017)));
 return harbour<0?Math.min(bed,harbour):harbour+bed;
}
const chargeSeconds=.78, chargedCost=39;
let chargeAge=null, fireSource=null;
const suits={
 // traits (read through suitTrait in suits.js): swim = cruise speed, staminaCost = multiplier on the
 // shot cost, resist = share of incoming combat damage absorbed, cooldown/heavyCooldown = seconds
 // between shots, charge = 1 when a held F charges a heavier shot, reach = effect radius or range in
 // units. top = helmet height for worn gear (foundry.js). color = suit accent (effects, HUD).
 tide:{name:'Tide',power:'Water jet',cost:18,color:'#6fd8e8',top:.64,
  traits:{swim:11,staminaCost:1,resist:0,cooldown:.36,heavyCooldown:.58,charge:1,reach:10,knock:1,damage:1}},
 breaker:{name:'Breaker',power:'Shockwave',cost:35,color:'#ffb03a',top:.92,
  traits:{swim:9,staminaCost:1.15,resist:.25,cooldown:.8,heavyCooldown:.8,charge:0,reach:3.9,knock:2.4,damage:3,quake:6.5}},
 arc:{name:'Arc',power:'Conduction burst',cost:28,color:'#7ad6ff',top:.88,
  traits:{swim:10,staminaCost:1,resist:0,cooldown:.62,heavyCooldown:.62,charge:0,reach:5.1,knock:1,damage:2,chain:3}},
 frost:{name:'Frost',power:'Ice shot',cost:24,color:'#bfeaff',top:.9,
  traits:{swim:10.4,staminaCost:.85,resist:.1,cooldown:.5,heavyCooldown:.9,charge:1,reach:9,knock:.6,damage:1,freeze:2}},
 // Round-2 rigs (suits.js / heat.js / guardians.js). heat = share of volcanic heat absorbed; lumen = light radius in
 // units; sight = extra enemy detection range; blind = seconds a flash blinds; wet = extra damage from water projectiles.
 // quake = Breaker seabed tremor radius; range = how far the Volt lightning bolt flies.
 thermal:{name:'Thermal',power:'Ember shot',cost:31,color:'#ff8a3a',top:.9,
  traits:{swim:9.6,staminaCost:1.05,resist:.15,cooldown:.7,heavyCooldown:.95,charge:1,reach:5.2,knock:1.2,damage:2,heat:.85}},
 lumen:{name:'Lumen',power:'Light flash',cost:20,color:'#7af0ff',top:1.0,
  traits:{swim:10.2,staminaCost:1,resist:0,cooldown:.5,heavyCooldown:.9,charge:1,reach:12,knock:.5,damage:1,lumen:18,sight:.3,blind:3}},
 volt:{name:'Volt',power:'Chain lightning',cost:22,color:'#ffe36a',top:.9,
  traits:{swim:10.6,staminaCost:1,resist:0,cooldown:.4,heavyCooldown:.95,charge:1,reach:12,knock:.8,damage:1.3,chain:5,wet:.25,shock:12,range:22}}
};
const spawn={x:0,y:1.55,z:1,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1};
const p={...spawn};
const buddy={x:1.6,y:1.7,z:0};
const cam={x:0,y:5.7,z:-9};
let enemies,seeds,healthDrops,regularDefeats,health,checkpoint,mode='menu',time=0,attack=0,attackCooldown=0,hurt=0,toastTimer=0,particles=[],shots=[],last=0,audio;
let width,height,focal;
let breath=1,breathWarning=0,breathDamage=0,nextAmbient=0,foundRecords=[],annexProgress,surveyVisible=false,surveyMode=0,muted=false,ambience,escort,optionalHint,cutterRounds,chapter,progress,arc,spawnPoint,stamina,vitality,suit,breaker,gateOpen,metNera,metOllo,dodge,boost,staminaDelay,pearls,lostPearls,dialog,trail,ward,swimYaw=0,swimSpeed=0,gait=0;
// Cell caches used to be emptied whole at their cap, which rebuilt the entire working set in one frame (a visible
// hitch every few hundred cells walked). Drop only the oldest entries (Map keeps insertion order) instead.
function trimCache(map,max,drop){
 if(map.size<=max)return;
 let n=drop;
 for(const key of map.keys()){if(n--<=0)break;map.delete(key)}
}
const chunkSize=32, oceanChunks=new Map();
let oceanCenter='', oceanFinds=[], oceanRocks=[], oceanHistory=new Set();
const relics=[
 ['Last Orders','The bell rings twice. From the empty water, someone rings back.'],
 ['The Listening Post','Mote whistles into the receiver. A calf answers in his own voice.'],
 ['A Light for Home','Inside the lantern, a tiny paper boat circles a flame that never goes out.']
];
function offshore(x,z){
 // The chart includes the outlying quarries and all three side stations.
 return Math.max(0,Math.abs(x)-58,-14-z,z-518);
}
const habitats=[
 {name:'Ribbon gardens',floor:['#344944','#394d45','#3b4d48','#374941'],rock:['#506355','#465a52','#384e47']},
 {name:'Glass sponge beds',floor:['#5a4f48','#60554e','#5d514c','#5b524a'],rock:['#74685e','#5e5e56','#575047']},
 {name:'Ember vents',floor:['#3f3842','#423c42','#433a41','#403a40'],rock:['#564751','#51464e','#483d47']}
];
function habitatWarmth(x,z){
 const phase=(worldSeed%991)*.21;
 const a=phase*.37,u=x*Math.cos(a)+z*Math.sin(a),v=z*Math.cos(a)-x*Math.sin(a);
 return Math.sin(u*.038+Math.sin(v*.021)+phase)+Math.cos(v*.045-u*.013-phase);
}
function habitatAt(x,z){
 const warmth=habitatWarmth(x,z);
 return warmth<-.56?0:warmth>.58?2:1;
}
const sandTints=habitats[0].floor.map((_,k)=>habitats.map(h=>h.floor[k]));
// Seabed and rock take a per-sector multiplier (sand, rust, slate), blended by
// the same weights as the water grade and cached per 16-unit cell.
const seabedMul=[[1,1,1],[.86,1.1,.94],[1.2,1.06,.88],[.88,.95,1.22],[1.22,1,.8],[.82,.84,1]];
const seabedCells=new Map(),seabedOut=[1,1,1];
function seabedCell(i,j){
 const key=(i+4096)*8192+(j+4096);
 let m=seabedCells.get(key);
 if(!m){
  if(seabedCells.size>3000)seabedCells.clear();
  const w=sectorWeights((i+.5)*16,(j+.5)*16);m=[0,0,0];
  for(let k=0;k<w.length;k++)for(let c=0;c<3;c++)m[c]+=seabedMul[k][c]*w[k];
  seabedCells.set(key,m);
 }
 return m;
}
// Bilinear between the four nearest 16-unit cell centres: the sector multiplier never steps at a cell edge.
// Returns a shared array; read it before the next call.
function seabedMix(x,z){
 const fx=x/16-.5,fz=z/16-.5,i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j;
 const a=seabedCell(i,j),b=seabedCell(i+1,j),c=seabedCell(i,j+1),d=seabedCell(i+1,j+1);
 for(let k=0;k<3;k++)seabedOut[k]=(a[k]*(1-u)+b[k]*u)*(1-v)+(c[k]*(1-u)+d[k]*u)*v;
 return seabedOut;
}
function sectorTint(hex,x,z){
 if(hex[0]!=='#'||hex.length!==7)return hex;
 const m=seabedMix(x,z),v=parseInt(hex.slice(1),16);
 return '#'+[16,8,0].map((sh,j)=>Math.max(0,Math.min(255,Math.round((v>>sh&255)*m[j]))).toString(16).padStart(2,'0')).join('');
}
// Seabed styles (biomes.js `seabedStyleMix`, docs/tools/seabed-styles.md). One palette per style in the order
// watery, volcanic, sandy; watery is the old Ribbon gardens floor and rock. Everywhere, the start included, the seabed
// blends the palettes by the style weights (biomes.js: wide, noise-bent region borders).
const seabedFloors=[habitats[0].floor,
 ['#2c2527','#302829','#322a2b','#2d2628'],
 ['#d9b56a','#dfbb70','#d2ae63','#dcb86d']];
const seabedRocks=[habitats[0].rock,
 ['#44302f','#372b2b','#282122'],
 ['#c3a161','#a58546','#826739']];
// How much of the sector multiplier each style keeps: the style's own hue dominates (sand stays yellow, lava dark).
const seabedKeep=[.65,.3,.3];
function seabedTone(list,w){
 let r=0,g=0,b=0;
 for(let s=0;s<3;s++){
  if(!w[s])continue;
  const v=parseInt(list[s].slice(1),16);
  r+=(v>>16&255)*w[s];g+=(v>>8&255)*w[s];b+=(v&255)*w[s];
 }
 return '#'+[r,g,b].map(c=>Math.max(0,Math.min(255,Math.round(c))).toString(16).padStart(2,'0')).join('');
}
function seabedSectorTint(hex,x,z,w){
 const keep=w[0]*seabedKeep[0]+w[1]*seabedKeep[1]+w[2]*seabedKeep[2];
 if(keep>=.999)return sectorTint(hex,x,z);
 const m=seabedMix(x,z),v=parseInt(hex.slice(1),16);
 return '#'+[16,8,0].map((sh,j)=>Math.max(0,Math.min(255,Math.round((v>>sh&255)*(1+(m[j]-1)*keep)))).toString(16).padStart(2,'0')).join('');
}
const seabedFloorLists=seabedFloors[0].map((_,k)=>seabedFloors.map(f=>f[k]));
function oceanSand(x,z,k){
 const w=seabedStyleMix(x,z);
 return seabedSectorTint(seabedTone(seabedFloorLists[k],w),x,z,w);
}
// Rock colour i (0 light .. 2 dark) of the seabed style at a point; boulders, escarpments and cliff faces take it.
function seabedRock(x,z,i){
 const w=seabedStyleMix(x,z);
 return seabedSectorTint(seabedTone(seabedRocks.map(r=>r[i]),w),x,z,w);
}
// Whole rock palette (already sector tinted) for rocks that cache their colours.
function seabedRockSet(x,z,count=3){
 const out=[];for(let i=0;i<count;i++)out.push(seabedRock(x,z,Math.min(i,2)));
 return out;
}
// Sector identity (v108). Position-only and seed-free, so grades and props are
// reproducible. `tint` re-colours the far water and backdrop (hue shift at
// constant luminance, strength `amt`); `light` multiplies lit surfaces.
const sectorKits=[
 {name:'Lowmarket',tint:[1,1,1],amt:0,light:[1,1,1],prop:'',extras:[],density:0},
 {name:'Pump Exchange',tint:[.55,1.3,.7],amt:.78,light:[.92,1.08,.90],prop:'tank',extras:['kelp','valve'],density:.78},
 {name:'Habitation Block',tint:[1.5,1.0,.72],amt:.52,light:[1.08,1.0,.88],prop:'pods',extras:['lantern','walk'],density:.72},
 {name:'Cable Yard',tint:[.7,.8,1.9],amt:.8,light:[.90,.97,1.14],prop:'pylon',extras:['dish','mast'],density:.72},
 {name:'Freight Transit',tint:[1.0,1.06,1.0],amt:.86,light:[1.04,1.0,.92],prop:'cage',extras:['stack','gantry'],density:.78},
 {name:'Directorate Vault',tint:[.74,.66,.84],amt:.84,light:[.78,.76,.88],prop:'vault',extras:['column','chain','gate'],density:.8}
];
const sectorAnchors=chapters.map(c=>[c.briefing,c.rescue,c.seal,...c.tasks]);
function sectorWeights(x,z){
 // Lowmarket owns the harbour end of the spine; each chapter owns its z band
 // and the offshore sites that belong to it, with soft hand-offs between them.
 const s=[Math.max(0,Math.min(1,(100-z)/50))*Math.max(0,Math.min(1,(125-Math.hypot(x,z-30))/70))+.03];
 for(const c of chapters){
  const mid=(c.start+c.end)/2,band=Math.max(0,1-Math.max(0,Math.abs(z-mid)-(c.end-c.start)*.5)/46);
  let near=1e9;for(const a of sectorAnchors[c.index])near=Math.min(near,Math.hypot(a.x-x,a.z-z));
  const site=Math.max(0,Math.min(1,(130-near)/70));
  s.push(Math.max(band*band*(Math.abs(x)<70?1:.45),site*site));
 }
 const sum=s.reduce((a,b)=>a+b,0);
 return s.map(v=>v/sum);
}
function sectorAt(x,z){
 const w=sectorWeights(x,z);let best=0;
 for(let i=1;i<w.length;i++)if(w[i]>w[best])best=i;
 return best;
}
function sectorTarget(x,z){
 // The nursery-reef flashback is a warm, sunlit memory: a golden-turquoise grade replaces the sector's own.
 if(tutorialActive)return {tint:[1.32,1.14,.74],light:[1.12,1.05,.9],amt:.5};
 const w=sectorWeights(x,z),out={tint:[0,0,0],light:[0,0,0],amt:0};
 for(let i=0;i<w.length;i++){
  const k=sectorKits[i];
  for(let j=0;j<3;j++){out.tint[j]+=k.tint[j]*w[i];out.light[j]+=k.light[j]*w[i];}
  out.amt+=k.amt*w[i];
 }
 return out;
}
const sectorGrade={tint:[1,1,1],light:[1,1,1],amt:0,at:-1};
function updateSectorGrade(x=p.x,z=p.z){
 const t=sectorTarget(x,z),dt=sectorGrade.at<0?9:Math.max(0,Math.min(.5,time-sectorGrade.at)),f=1-Math.exp(-dt*1.4);
 sectorGrade.at=time;
 for(let j=0;j<3;j++){sectorGrade.tint[j]=approach(sectorGrade.tint[j],t.tint[j],f);sectorGrade.light[j]=approach(sectorGrade.light[j],t.light[j],f);}
 sectorGrade.amt=approach(sectorGrade.amt,t.amt,f);
 return sectorGrade;
}
// Same hue shift as the shader, for the 2D backdrop gradient.
function sectorTone(r,g,b){
 updateSectorGrade();
 const l=(r*.2126+g*.7152+b*.0722)*1.35,a=sectorGrade.amt,t=sectorGrade.tint;
 return [r+(l*t[0]-r)*a,g+(l*t[1]-g)*a,b+(l*t[2]-b)*a];
}
// Signature props: one hash stream per chunk, independent of the main chunk
// roll sequence so existing landmarks and finds never move.
function sectorProps(cx,cz,chunk){
 const centre={x:(cx+.5)*chunkSize,z:(cz+.5)*chunkSize},sector=sectorAt(centre.x,centre.z),kit=sectorKits[sector];
 const props=[];
 if(!kit.prop)return props;
 let state=(worldSeed^Math.imul(cx,2246822519)^Math.imul(cz,3266489917)^0x5ec7)>>>0;
 const roll=()=>{state=(state+0x6d2b79f5)>>>0;let n=Math.imul(state^(state>>>15),state|1);n^=n+Math.imul(n^(n>>>7),n|61);return((n^(n>>>14))>>>0)/4294967296;};
 const count=roll()<kit.density?(roll()<.3?2:1):0;
 const place=(x,z,seed,variant,scale,kind=kit.prop)=>{
  if(offshore(x,z)<8)return false;
  const y=bottomAt(x,z);
  if(y+8>seaLevel-3)return false;
  if(kind!==kit.prop&&props.some(q=>Math.hypot(q.x-x,q.z-z)<5))return false;
  if(missionSites.some(t=>Math.hypot(t.x-x,t.z-z)<14)||npcSites.some(t=>Math.hypot(t.x-x,t.z-z)<10))return false;
  if(chunk.finds.some(f=>Math.hypot(f.x-x,f.z-z)<7)||chunk.rocks.some(r=>Math.hypot(r.x-x,r.z-z)<r.rx+4))return false;
  props.push({x,y,z,seed,variant,kind,sector,scale});
  return true;
 };
 for(let i=0;i<count;i++){
  const x=cx*chunkSize+5+roll()*(chunkSize-10),z=cz*chunkSize+5+roll()*(chunkSize-10),seed=Math.floor(roll()*65535),variant=Math.floor(roll()*3);
  const scale=.85+roll()*.4;
  // Districts, not lone objects: smaller satellites cluster around the main piece.
  const sats=roll()<.7?1+(roll()<.45?1:0):0;
  if(!place(x,z,seed,variant,scale))continue;
  for(let k=0;k<sats;k++){
   const a=roll()*TAU,d=9+roll()*7;
   place(Math.max(cx*chunkSize+3,Math.min((cx+1)*chunkSize-3,x+Math.cos(a)*d)),Math.max(cz*chunkSize+3,Math.min((cz+1)*chunkSize-3,z+Math.sin(a)*d)),Math.floor(roll()*65535),Math.floor(roll()*3),.55+roll()*.25);
  }
 }
 // Accessories: a second hash stream (so the main props above never move) scatters
 // 1-3 smaller pieces per chunk of the sector's extra kinds, clustered on a district
 // centre when the chunk has a main prop. Total per chunk stays at or under 9.
 let s2=(worldSeed^Math.imul(cx,374761393)^Math.imul(cz,668265263)^0xacc3)>>>0;
 const r2=()=>{s2=(s2+0x6d2b79f5)>>>0;let n=Math.imul(s2^(s2>>>15),s2|1);n^=n+Math.imul(n^(n>>>7),n|61);return((n^(n>>>14))>>>0)/4294967296;};
 const extra=r2()<kit.density+.12?1+Math.floor(r2()*3):0,hub=props[0]||{x:cx*chunkSize+16,z:cz*chunkSize+16};
 for(let i=0;i<extra&&props.length<9;i++){
  const kind=kit.extras[Math.floor(r2()*kit.extras.length)],a=r2()*TAU,d=props.length?7+r2()*10:r2()*10;
  const x=Math.max(cx*chunkSize+3,Math.min((cx+1)*chunkSize-3,hub.x+Math.cos(a)*d)),z=Math.max(cz*chunkSize+3,Math.min((cz+1)*chunkSize-3,hub.z+Math.sin(a)*d));
  place(x,z,Math.floor(r2()*65535),Math.floor(r2()*3),.8+r2()*.55,kind);
 }
 return props;
}
function drawColony(c){
 const rock=c.colony;if(!rock)return;
 const {x,z,rx,ry,rz,seed}=rock,y=rock.y+ry*.84;
 if(!attends(x,y+1.4,z,5,52))return;
 const close=near({x,y,z},23)&&preferences.quality!=='fast';
 const phase=random(seed)*TAU;
 for(let i=0;i<(close?7:4);i++){
  const a=i*2.4+phase,r=.49*Math.sqrt(i/7),xx=x+Math.cos(a)*rx*r,zz=z+Math.sin(a)*rz*r;
  const h=.82+random(seed+i)*1.4;
  if(c.habitat===0){
   let left=[xx-.09,y,zz],right=[xx+.09,y,zz];
   for(let j=1;j<=6;j++){
    const t=j/6, sway=Math.sin(time*.78+phase+i+t*3)*t*.38;
    const bx=xx+Math.cos(a)*t*.45+sway,bz=zz+Math.sin(a)*t*.45,by=y+t*h*1.65;
    const w=.035+.24*Math.sin(Math.PI*t),twist=a+t*2.4;
    const l=[bx-w*Math.cos(twist),by,bz-w*Math.sin(twist)],v=[2*bx-l[0],by,2*bz-l[2]];
    polygon([left,right,v,l],j%2?'#609577':'#78a582',null,null,surface.plant);
    left=l;right=v;
   }
  }else{
   const sponge=c.habitat===1,rim=sponge?.25:.14;
   const top=[xx+.17*Math.cos(a),y+h,zz+.17*Math.sin(a)];
   branch([xx,y-.24,zz],top,.13,rim,sponge?'#baa994':'#544049',9,sponge?surface.skin:surface.stone);
   disk(top[0],top[1]+.012,top[2],rim*.80,rim*.80,sponge?'#544c52':'#d78660',9);
   if(close&&sponge){
    for(let j=1;j<=3;j++)mesh(xx+.12*Math.cos(a)+.09,y+h*j/4,zz+.13*Math.sin(a)-.10,.04,.06,.035,['#756860'],a,6);
   }else if(!sponge){
    const rise=(time*.42+i*.37)%1;
    mesh(top[0]+Math.sin(time+i)*rise*.18,top[1]+rise*(i%2?3:10),top[2],.055,.075,.055,['#b99d87'],a,6);
   }
  }
 }
}
const fieldGuide=[
 ['Ribbon ray','It banks over the kelp with its wing tips raised.'],
 ['Glass shoal','The shoal changes direction together when a swimmer approaches.'],
 ['Ember jelly','Its bell pulses above warm vents while the tentacles trail below.']
];
function specimenPosition(c){
 const s=c.school;
 if(c.habitat===1){
  const fish=swimmingShoals.get('sea/'+c.cx+'/'+c.cz)?.fish;
  if(fish?.length){
   const sum=fish.reduce((a,f)=>({x:a.x+f.x,y:a.y+f.y,z:a.z+f.z}),{x:0,y:0,z:0});
   return {x:sum.x/fish.length,y:sum.y/fish.length,z:sum.z/fish.length};
  }
  const t=time*.38+s.phase;
  return {x:s.x+Math.sin(t)*3,y:s.y,z:s.z+Math.cos(t)*3};
 }
 const t=time*.28+s.phase;
 return {x:s.x+Math.sin(t)*4,y:s.y+2+Math.sin(t*1.7)*.45,z:s.z+Math.cos(t)*4};
}
function surveyCount(){return fieldGuide.reduce((n,_,i)=>n+Number(oceanHistory.has('species/'+i)),0);}
function echoRange(){return (surveyCount()===fieldGuide.length?64:48)+4*gear(4)+6*perk('reach');}
function drawWildlife(c){
 const s=c.school;if(!s||c.habitat===1)return;
 const t=time*.28+s.phase,{x,y,z}=specimenPosition(c);
 if(!attends(x,y,z,3,38))return;
 if(c.habitat===2){
  const pulse=Math.sin(time*2+s.phase),r=.54+pulse*.06;
  mesh(x,y,z,r,.24-pulse*.04,r,['#b88aac','#916e9d','#715b85'],0,11);
  for(let i=0;i<6;i++){
   const a=i*TAU/6,xx=x+Math.cos(a)*r*.67,zz=z+Math.sin(a)*r*.67;
   const bend=[xx+.10*Math.sin(time*2+a),y-.54,zz];
   branch([xx,y-.09,zz],bend,.035,.023,'#b89eac',5,surface.skin);
   branch(bend,[xx+.19*Math.sin(time*2+a-.8),y-.95-.12*Math.sin(a),zz+.1],.023,.006,'#987f9b',5,surface.skin);
  }
 }else{
  const heading=t+Math.PI/2,cs=Math.cos(heading),sn=Math.sin(heading);
  const at=(u,v,w)=>[x+u*cs+w*sn,y+v,z-u*sn+w*cs];
  mesh(x,y,z,.36,.14,.65,['#748f91','#47616c'],heading,10);
  for(const side of [-1,1]){
   let nose=at(0,.04,.52),back=at(0,.03,-.50);
   for(let i=1;i<=4;i++){
    const u=i/4,flap=Math.sin(time*2.1+s.phase-u*1.5)*u*.32;
    const f=at(side*u*1.48,flap,.52-u*.64),b=at(side*u*1.48,flap-.025,-.50+u*.36);
    polygon([nose,f,b,back],i===4?'#99b3ac':'#597981',null,null,surface.skin);nose=f;back=b;
   }
  }
  branch(at(0,0,-.41),at(.13*Math.sin(t*4),-.08,-1.66),.08,.014,'#506973',6,surface.skin);
 }
}

// Profiles are rings along each animal's local spine: longitudinal position, girth, depth.
const factionNames={diver:'Human diver',shark:'Shark',octopus:'Octopus',barracuda:'Barracuda',piranha:'Piranha',monsterfish:'Mourning Maw',orca:'Orca'};
const fishForms={
 barracuda:[[-1.38,.025,.035],[-.95,.12,.15],[-.35,.19,.20],[.42,.19,.22],[.84,.14,.15],[1.36,.045,.06]],
 piranha:[[-.69,.026,.045],[-.43,.15,.24],[-.13,.23,.42],[.20,.24,.36],[.46,.16,.20],[.60,.065,.09]],
 monsterfish:[[-4.8,.08,.11],[-3.3,.44,.58],[-1.5,1.10,1.15],[.55,1.47,1.44],[1.9,1.32,1.25],[2.9,.91,.67],[3.18,.57,.37]]
};
const fishPigment={
 barracuda:['#c8dcca','#85b6bd','#375969'],piranha:['#ea905e','#c5aea0','#4d596b'],
 monsterfish:['#927c79','#566379','#29394c']
};
// Dorsal/anal fins as strips of [y, z of the leading edge, z of the trailing edge].
const FISH_FINS={
 barracuda:{dorsal:[[[.20,.12,-.42],[.34,.00,-.40],[.45,-.14,-.38]],[[.12,-.82,-1.02],[.22,-.92,-1.06]]],anal:[[[-.19,-.78,-1.0],[-.30,-.86,-1.04]]]},
 piranha:{dorsal:[[[.30,.18,-.34],[.46,.07,-.30],[.60,-.04,-.26]],[[.12,-.44,-.52],[.20,-.48,-.54]]],anal:[[[-.34,-.02,-.30],[-.46,-.10,-.30]]]},
 monsterfish:{dorsal:[[[1.22,.74,-1.82],[2.14,.10,-1.62],[2.74,-.36,-1.56],[3.06,-.58,-1.64]]],anal:[[[-1.0,-1.0,-2.2],[-1.6,-1.4,-2.3]]]}
};
function fishModel(kind,at,beat,close,warning=false){
 if(kind==='dolphin')return dolphinModel(at,beat,close);
 const profile=fishForms[kind],colors=fishPigment[kind],sides=close?(kind==='monsterfish'?30:26):(kind==='monsterfish'?8:14);
 // Smooth lofted body (Catmull-Rom between the authored rings) with analytic normals,
 // so there are no flat facets.
 const keys=kind==='monsterfish'?smoothProfile(profile,close?4:1):smoothProfile(capTip(profile,close?5:3),close?4:2);
 const direction=(z,x,y,nz)=>{const e=.05,p=at(x*e,y*e,z+nz*e),q=at(0,0,z);const dx=p[0]-q[0],dy=p[1]-q[1],dz=p[2]-q[2],l=Math.hypot(dx,dy,dz)||1;return [dx/l,dy/l,dz/l]};
 const rows=keys.map(([z,w,h])=>Array.from({length:sides},(_,i)=>{const a=TAU*i/sides;return at(Math.sin(a)*w,Math.cos(a)*h,z)}));
 const slopes=keys.map((r,i)=>{const a=keys[Math.max(0,i-1)],b=keys[Math.min(keys.length-1,i+1)],dz=(b[0]-a[0])||1;return [(b[1]-a[1])/dz,(b[2]-a[2])/dz]});
 const normals=keys.map(([z,w,h],r)=>Array.from({length:sides},(_,i)=>{
  const a=TAU*i/sides,sn=Math.sin(a),cs=Math.cos(a);
  let nx=h*sn,ny=w*cs,nz=-(w*slopes[r][1]*cs*cs+h*slopes[r][0]*sn*sn),l=Math.hypot(nx,ny,nz);
  if(l<1e-6){nx=0;ny=0;nz=1;l=1}
  return direction(z,nx/l,ny/l,nz/l);
 }));
 // Dolphins and barracuda get a crisp countershading line along the flank (pale belly, dark cape); the
 // barracuda also carries dark chevron bars on its back.
 const crisp=kind==='barracuda'||kind==='piranha';
 for(let j=1;j<rows.length;j++)for(let i=0;i<sides;i++){
  const k=(i+1)%sides;let t=(1+Math.cos(TAU*(i+.5)/sides))*.5;
  if(crisp){const e=Math.max(0,Math.min(1,(t-.34)/.3));t=t*.4+e*e*(3-2*e)*.6}
  let color=material(colors,t);
  if(kind==='barracuda'&&t>.7&&Math.floor(((keys[j][0]+keys[j-1][0])*.5+1.6)*5)%2===0)color=material(['#58727f','#243c4b'],t);
  polygon([rows[j-1][i],rows[j-1][k],rows[j][k],rows[j][i]],color,null,[normals[j-1][i],normals[j-1][k],normals[j][k],normals[j][i]],surface.skin);
 }
 polygon(rows.at(-1),colors[1],null,null,surface.skin);
 const size=kind==='monsterfish'?3.5:kind==='piranha'?.57:1,tail=profile[0][0];
 function fin(a,b,c,color){
  const ridge=a.map((v,i)=>(v+b[i]+c[i])/3);ridge[0]+=.05*size;
  for(const [u,v] of [[a,b],[b,c],[c,a]])polygon([at(...u),at(...v),at(...ridge)],color,null,null,surface.skin);
 }
 const h=profile[3][2];
 {
  // Real fins: thin blades from quad strips instead of pyramids.
  const sail=FISH_FINS[kind];
  for(const levels of sail.dorsal)finBlade(at,levels,.018*size+.01,colors[2]);
  for(const levels of sail.anal||[])finBlade(at,levels,.014*size+.006,colors[2]);
  // forked tail, tips swaying with the stroke
  const sway=beat*.1*size,tailAt=(x,y,z)=>at(x+sway*Math.min(1,Math.abs(z-tail)/.6),y,z);
  for(const sign of [-1,1]){
   finBlade(tailAt,[[0,tail+.14*size,tail-.10*size],[sign*.26*size,tail-.04*size,tail-.34*size],[sign*.52*size,tail-.28*size,tail-.50*size]],.012*size+.005,colors[2]);
  }
  for(const side of [-1,1]){
   // swept pectoral fin
   const wing=at(0,1,0),base=at(0,0,0),up=[wing[0]-base[0],wing[1]-base[1],wing[2]-base[2]],ul=Math.hypot(...up)||1;
   const n=up.map(v=>v/ul),r=profile[3][1]*.8;
   const f1=at(side*r,-h*.1,.26*size),f2=at(side*r,-h*.12,.02*size),m=at(side*(r+.32*size),-h*.28-.05*size,-.08*size),t2=at(side*(r+.58*size),-h*.34-.12*size,-.30*size),b2=at(side*(r+.30*size),-h*.3-.08*size,-.26*size);
   polygon([f1,m,t2,b2,f2],colors[1],null,[n,n,n,n,n],surface.skin);
   polygon([f1,m,t2,b2,f2],colors[1],null,[n.map(v=>-v),n.map(v=>-v),n.map(v=>-v),n.map(v=>-v),n.map(v=>-v)],surface.skin);
  }
 }
 if(!close)return;
 const [z,w,eh]=profile[4],eye=kind==='monsterfish'?.17:kind==='piranha'?.054:.064;
 for(const side of [-1,1]){
  const e=at(side*w*.94,eh*.34,z);
  mesh(...e,eye,eye,eye,[kind==='monsterfish'?'#ffb56b':'#e1dbae'],0,9);
  mesh(...at(side*(w*.94+eye*.68),eh*.34,z+.01),eye*.55,eye*.65,eye*.61,['#172534'],0,8);
  const [snout,sw,sh]=profile.at(-1);
  branch(at(side*w*.96,-eh*.22,z),at(side*sw*.87,-sh*.2,snout),eye*.24,eye*.11,'#293641',6,surface.skin);
  for(let j=0;j<5;j++){
   const t=(j+.5)/5,zz=z+(snout-z)*t,ww=w+(sw-w)*t;
   const tooth=kind==='monsterfish'?.24:.045;
   fin([side*ww,-sh*.15,zz],[side*ww,-sh*.15-tooth,zz+.02],[side*ww,-sh*.15,zz+tooth*.5],'#ddcfaa');
  }
  for(let j=0;j<5;j++){
   const zz=(-.65+.20*j)*size;
   const girth=profile[2][1]+(profile[3][1]-profile[2][1])*j/5;
   branch(at(side*girth*.84,h*.54,zz),at(side*girth,.04,zz-.06*size),.024*size,.009*size,
    kind==='monsterfish'?'#b9d8b2':colors[2],6,surface.skin);
  }
 }
 if(kind==='monsterfish'){
  mawJaws(at,close,warning?.72:.39);
  const a=at(0,h*.9,1.3),b=at(0,h+1.05,1.95),c=at(0,h+.72,2.65);
  branch(a,b,.105,.076,'#667777',9);branch(b,c,.076,.04,'#7c958c',8);
  mesh(...c,.24,.28,.24,[warning?'#ff764d':'#b4efc5'],0,12,surface.light);
 }
}
const dolphinCove={x:5,y:2.3,z:10},turtleShrine={x:-6,y:2,z:16,name:'Mother Sedge'};
let dolphinJoined=false,turtleWard=false,dolphinReady=0;
const dolphin={...dolphinCove,angle:0,pitch:0,beat:0};
const dolphinTrail=[];
let tideWitches=[turtleShrine];
let turtleLead=null;
function leadRecovered(lead){
 return lead.record!==undefined?foundRecords.includes(lead.record):oceanHistory.has(lead.id);
}
function turtleDiscovery(witch){
 const options=[];
 if(witch===turtleShrine){
  const record=hydrophoneLog,item=records[record];
  options.push({...item,record,name:item.title});
 }else{
  for(const item of oceanFinds)if(item.kind!=='star')options.push({...item,name:item.label});
  for(const i of visibleIslands)if(i.recorder)options.push({...i.recorder,name:'Drifting recorder'});
 }
 let closest=null,range=Infinity;
 for(const item of options){
  if(leadRecovered(item))continue;
  const d=Math.hypot(witch.x-item.x,witch.y-item.y,witch.z-item.z);
  if(d<4||d>=range)continue;
  closest=item;range=d;
 }
 if(!closest)return null;
 const {x,y,z,id,record,name}=closest;
 return {x,y,z,id,record,name,guide:witch.name};
}
function nearbyWitch(){return tideWitches.find(t=>near(t,2.65));}
function friendlyFrame(n,angle){
 const cs=Math.cos(angle),sn=Math.sin(angle);
 return (u,v,w)=>[n.x+u*cs+w*sn,n.y+v,n.z-u*sn+w*cs];
}
let audiblePod=null,podReply=null;
function podPosition(pod,i=0,when=time){
 const t=when*.12+pod.phase,angle=t+i*.38;
 const depth=(1-Math.cos(t*.56))*.5;
 return {x:pod.x+Math.sin(angle)*(i===2?3.7:5),z:pod.z+Math.cos(angle)*4,
  y:seaLevel-.9-depth*8-(i===2?.35:0),angle:Math.atan2(Math.cos(angle)*5,-Math.sin(angle)*4)};
}
function nearbyPod(radius){
 let best=null,range=radius;
 for(const c of oceanChunks.values()){
  if(!c.pod)continue;
  const at=podPosition(c.pod),d=Math.hypot(at.x-p.x,at.y-p.y,at.z-p.z);
  if(d<range){best=c.pod;range=d;}
 }
 return best;
}
function greetPod(pod){
 if(!pod)return;
 if(podReply?.key===pod.key&&time-podReply.start<3)return;
 podReply={key:pod.key,start:time,answered:false};
 tone(700,1100,.34,.044);
 const first=!oceanHistory.has('pod/contact');
 oceanHistory.add('pod/contact');
 if(first){gainXP(10);updateHud();saveCampaign();}
 announce(first?'Family voices · First contact recorded':'The pod answers your whistle.',5);
}
function listenForPod(){
 if(podReply&&!podReply.answered&&time-podReply.start>.55){
  podReply.answered=true;tone(1080,780,.42,.045);
 }
 const pod=p.y>seaLevel-28?nearbyPod(24):null;
 if(pod&&audiblePod!==pod.key){
  audiblePod=pod.key;playFoley('pod',podPosition(pod),.20);
  const a=podPosition(pod);
  announce('Beluga contact call · '+bearing(a.x-p.x,a.z-p.z),3);
 }else if(!pod)audiblePod=null;
}
function drawFriends(){
 drawBelugaPods();
 if(attends(dolphin.x,dolphin.y,dolphin.z,2,42)){
  const frame=friendlyFrame(dolphin,dolphin.angle),phase=dolphinJoined?dolphin.beat:time*2.7;
  const cp=Math.cos(dolphin.pitch),sp=Math.sin(dolphin.pitch);
  fishModel('dolphin',(u,v,w)=>{
   const aft=Math.max(0,-w);
   v+=aft*aft*.13*Math.sin(phase-aft);
   return frame(u,v*cp+w*sp,w*cp-v*sp);
  },Math.sin(phase),near(dolphin,20));
 }
 for(const t of tideWitches)if(attends(t.x,t.y,t.z,2,45))drawTideWitch(t);
}
function drawTideWitch(t){
 const at=friendlyFrame(t,.32),sage=['#8aac91','#638676','#405f5b'];
 mesh(...at(0,0,0),.63,.37,.82,['#8e7a67','#5f5268','#384455'],.32,16);
 mesh(...at(0,.03,.83),.24,.24,.32,sage,.32,13);
 for(const side of [-1,1]){
  for(const z of [-.47,.37])mesh(...at(side*.59,-.11,z),.34,.068,.16,sage,.32+side*Math.sin(time*2+z)*.3,10);
  mesh(...at(side*.19,.11,1.0),.043,.046,.041,['#edc992'],0,8);
 }
 for(let i=0;i<7;i++){
  const a=i*TAU/6,r=i===6?0:1;
  mesh(...at(Math.cos(a)*.37*r,.27+(1-r)*.095,Math.sin(a)*.46*r),.17,.046,.22,['#8a846f','#696277'],a,8);
 }
 const stone=at(-.8,.65,.42);
 branch(at(-.69,-.5,.36),stone,.045,.035,'#81694c',7);
 mesh(...stone,.11,.19,.11,['#bbdfad'],0,8,surface.light);
}
function swimWithDolphin(dt){
 if(!dolphinJoined)return;
 dolphinReady=Math.max(0,dolphinReady-dt);
 const cs=Math.cos(swimYaw),sn=Math.sin(swimYaw);
 const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const lineOpen=(a,b)=>{
  const steps=Math.ceil(gap(a,b)/.45);
  for(let i=1;i<=steps;i++){
   const t=i/steps;
   if(blocked(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,.3,a.y+(b.y-a.y)*t))return false;
  }
  return true;
 };
 const last=dolphinTrail.at(-1),jump=last&&gap(p,last)>10;
 if(jump)dolphinTrail.length=0;
 if(!last||jump||gap(p,last)>.8){
  dolphinTrail.push({x:p.x,y:p.y,z:p.z});
  if(dolphinTrail.length>64)dolphinTrail.shift();
 }
 let goal={x:p.x-1.65*cs-.85*sn,y:Math.min(seaLevel-.35,p.y+.42+.16*Math.sin(time*2)),z:p.z+1.65*sn-.85*cs};
 if(blocked(goal.x,goal.z,.3,goal.y))goal=dolphinTrail.at(-1);
 const oldest=dolphinTrail[0];
 // If Sola outruns the retained trail, rejoin at its oldest clear point.
 if(!jump&&gap(dolphin,p)>32&&gap(dolphin,oldest)>11&&!blocked(oldest.x,oldest.z,.3,oldest.y)){
  Object.assign(dolphin,oldest);
 }
 if(jump||(!last&&gap(dolphin,p)>23)){
  Object.assign(dolphin,goal);dolphin.angle=swimYaw;dolphin.pitch=0;
 }else{
  const from={x:dolphin.x,y:dolphin.y,z:dolphin.z};
  if(gap(dolphin,goal)>8||!lineOpen(dolphin,goal)){
   // Follow recent clear water around corners where a straight approach crosses rock.
   goal=dolphin;
   for(let i=dolphinTrail.length-1;i>=0;i--){
    const point=dolphinTrail[i];
    if(gap(dolphin,point)<=11&&lineOpen(dolphin,point)){goal=point;break;}
   }
  }
  const dx=goal.x-dolphin.x,dy=goal.y-dolphin.y,dz=goal.z-dolphin.z;
  const step=Math.min(1-Math.exp(-dt*3.6),dt*Math.max(12,swimSpeed+5)/Math.max(.001,Math.hypot(dx,dy,dz)));
  move(dolphin,dx*step,dz*step,.3,dy*step);
  const x=dolphin.x-from.x,y=dolphin.y-from.y,z=dolphin.z-from.z,speed=Math.hypot(x,y,z)/Math.max(.001,dt);
  const turn=1-Math.exp(-dt*7);
  if(Math.hypot(x,z)>.1*dt){
   const delta=Math.atan2(x,z)-dolphin.angle;
   dolphin.angle+=Math.atan2(Math.sin(delta),Math.cos(delta))*turn;
  }
  const pitch=speed>.3?Math.max(-.72,Math.min(.72,Math.atan2(y,Math.hypot(x,z)))):0;
  dolphin.pitch+=(pitch-dolphin.pitch)*turn;dolphin.beat+=dt*(2.3+Math.min(speed,18)*.48);
 }
 const threat=enemies.find(e=>e.hp&&!e.boss&&e!==enemies[3]&&e.wind>0&&Math.hypot(e.x-dolphin.x,e.y-dolphin.y,e.z-dolphin.z)<5);
 if(threat&&!dolphinReady&&clearWater(dolphin,threat,gap(dolphin,threat))){
  threat.wind=0;threat.cool=1.4;dolphinReady=8;
  sparks(threat.x,threat.y,threat.z,'#a7e7e5',9);waterSound(dolphin,1190,650,.24,.21,true);announce('Sill’s whistle broke the attack',1.6);
 }
}

const citySpan=96,cityCache=new Map(),horizonChunks=new Map();
let nearbyCities=[];
function generateCity(gx,gz){
 let state=(worldSeed^Math.imul(gx,15731)^Math.imul(gz,789221)^0x516f4d)>>>0;
 const roll=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const x=(gx+.40+roll()*.20)*citySpan,z=(gz+(gx===0&&gz===-1?.32:.40)+roll()*.10)*citySpan;
 if(offshore(x,z)<32||roll()>.66&&!(gx===0&&gz===-1))return null;
 if(bigIsleBlocksCity(x,z))return null;
 const style=Math.floor(roll()*3),rows=3+Math.floor(roll()*3),cols=3+Math.floor(roll()*3);
 const name=['Coral','Bell','Ember','Glass','Lantern','Ivory','Tide','Pearl'][Math.floor(roll()*8)]+
  ['haven',' Reach',' Anchorage','wick',' Quay',' Hollow','watch',' Spire'][Math.floor(roll()*8)];
 const lots=[],pitch=8+roll()*2.2;
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  if(roll()<.18||row===Math.floor(rows/2)&&col===Math.floor(cols/2))continue;
  const xx=x+(col-(cols-1)/2)*pitch+(roll()-.5)*1.8,zz=z+(row-(rows-1)/2)*pitch+(roll()-.5)*1.8;
  const w=3+roll()*3,d=3+roll()*3,h=4+roll()*(style===2?19:11);
  const base=Math.min(...[-1,1].flatMap(i=>[-1,1].map(j=>seabed(xx+i*w/2,zz+j*d/2))))-.3;
  const island=islandCell(Math.round(xx/islandSpacing),Math.round(zz/islandSpacing));
  if(island&&xx+w/2>island.bounds[0]&&xx-w/2<island.bounds[1]&&zz+d/2>island.bounds[2]&&zz-d/2<island.bounds[3])continue;
  lots.push({x:xx,z:zz,y:base,w,d,h,roof:Math.floor(roll()*3)});
 }
 if(!lots.length)return null;
 const city={gx,gz,x,z,name,style,lots,y:seabed(x,z)+2,id:'city/'+gx+','+gz+'/',sites:[]};
 const docks=lots.slice().sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
 const job=Math.floor(roll()*3);
 const skipper=['Vela','Cress','Pipkin','Brine','Una','Tarn'][Math.floor(roll()*6)];
 const sites=[['keeper',skipper+' · Harbourmaster','crab'],['event',['Courier capsule','Silent relay','Netted pearl diver'][job],job===2?'shrimp':''],
  ['cache','Pearl locker',''],['medic','Reef medic','shrimp']];
 for(let i=0;i<sites.length;i++){
  const b=docks[Math.floor(i*docks.length/sites.length)],height=Math.max(b.y+b.h+[1.3,1.2,2.1][b.roof],bottomAt(b.x,b.z));
  const stacked=city.sites.filter(a=>a.x===b.x&&a.z===b.z).length;
  const [role,label,kind]=sites[i];
  city.sites.push({x:b.x,y:height+.92+stacked*4,z:b.z,role,label,kind,id:city.id+role});
 }
 const medic=city.sites[3];
 city.sites.push({x:medic.x,y:medic.y+3.8,z:medic.z,role:'berth',label:'Mooring buoy',id:city.id+'berth'});
 city.job=job;city.salvage=1+Math.floor(roll()*3);
 return city;
}
// Keep a compact chart of visited ports even after their terrain streams out.
const ports=new Map();
let route='',homeHarbour='';
function returnPoint(){
 const berth=ports.get(homeHarbour)?.sites.find(site=>site.role==='berth');
 if(berth)return {x:berth.x,y:berth.y+1,z:berth.z};
 return spawnPoint??(checkpoint?refuge:spawn);
}
function chartPort(city){
 if(!ports.has(city.id))ports.set(city.id,{id:city.id,name:city.name,job:city.job,
  sites:city.sites.map(({x,y,z,role,label})=>({x,y,z,role,label}))});
}
function mooringDestination(id){
 if(typeof id!=='string'||!id.startsWith('mooring/'))return null;
 const port=ports.get(id.slice(8));
 if(!port||!oceanHistory.has(port.id+'paid'))return null;
 const buoy=port.sites.find(s=>s.role==='berth');
 return buoy?{...buoy,label:port.name+' · Mooring buoy'}:null;
}
function chartDistance(point){
 const delta=point.y-p.y;
 return Math.round(Math.hypot(point.x-p.x,delta,point.z-p.z)*metersPerUnit)+' m '+bearing(point.x-p.x,point.z-p.z)+echoHeight(delta);
}
function harbourGoal(port){
 const paid=oceanHistory.has(port.id+'paid'),accepted=oceanHistory.has(port.id+'started'),ready=oceanHistory.has(port.id+'event');
 const index=paid?3:accepted&&!ready?1:0;
 const action=paid?'Visit reef medic':ready?'Collect harbour reward':accepted?['Recover courier capsule','Ping the relay (P)','Free pearl diver'][port.job]:'Meet harbourmaster';
 return {...port.sites[index],label:port.name+' · '+action};
}
function localCitySites(visit){
 for(const city of nearbyCities){
  if(Math.abs(p.x-city.x)>65||Math.abs(p.z-city.z)>65)continue;
  for(const site of city.sites){
   if(site.role==='berth'&&!oceanHistory.has(city.id+'paid'))continue;
   if(site.role==='event'&&(!oceanHistory.has(city.id+'started')||oceanHistory.has(site.id)))continue;
   if(site.role==='cache'&&oceanHistory.has(site.id))continue;
   visit(city,site);
  }
 }
}
function cityContact(){
 let best=null,range=2.5;
 localCitySites((city,site)=>{
  const distance=Math.hypot(site.x-p.x,site.y-p.y,site.z-p.z);
  if(distance<range){range=distance;best={city,site};}
 });
 return best;
}
let harbourRace=null;
const raceBests=new Map();
function makeCourse(city){
 const start=city.sites[0],available=city.lots.filter(b=>Math.hypot(b.x-start.x,b.z-start.z)>5);
 // Lay the racing line above the skyline so the straight between two hoops is swimmable.
 const skyline=Math.max(...city.lots.map(b=>Math.max(b.y+b.h+[1.3,1.2,2.1][b.roof],bottomAt(b.x,b.z))));
 const gates=[];
 let last=start;
 while(gates.length<3&&available.length){
  available.sort((a,b)=>Math.hypot(b.x-last.x,b.z-last.z)-Math.hypot(a.x-last.x,a.z-last.z));
  const b=available.shift(),y=skyline+3+[0,3,1][gates.length];
  if(y>seaLevel-2)continue;
  gates.push({x:b.x,y,z:b.z});last=b;
 }
 if(!gates.length)return [];
 gates.push({x:start.x,y:skyline+3,z:start.z});
 let previous=start;
 for(const gate of gates){
  const dx=gate.x-previous.x,dz=gate.z-previous.z,len=Math.hypot(dx,dz);
  gate.nx=dx/len;gate.nz=dz/len;previous=gate;
 }
 return gates;
}
function startRace(city){
 const gates=makeCourse(city);
 if(!gates.length){announce('The harbour course is closed in these waters.',4);return;}
 const start=city.sites[0];
 let previous=start,length=0;
 for(const gate of gates){length+=Math.hypot(gate.x-previous.x,gate.y-previous.y,gate.z-previous.z);previous=gate;}
 echoFix=null;harbourRace={id:city.id,name:city.name,gates,index:0,elapsed:0,limit:Math.ceil(length/5)+10};
 updateObjective();announce('Harbour run · Swim through the lit hoops in order. Boost on the straights.',5);
}
function advanceRace(dt,ax,ay,az){
 if(!harbourRace)return;
 const race=harbourRace,g=race.gates[race.index];race.elapsed+=dt;
 if(race.elapsed>race.limit){
  harbourRace=null;updateObjective();announce('Time’s up · Talk to the harbourmaster to try again.',4);return;
 }
 const side=(x,z)=>(x-g.x)*g.nx+(z-g.z)*g.nz;
 const before=side(ax,az),after=side(p.x,p.z);
 if(before===after||before*after>0)return;
 const t=before/(before-after),x=ax+(p.x-ax)*t,z=az+(p.z-az)*t,y=ay+(p.y-ay)*t;
 if(Math.hypot(x-g.x,y-g.y,z-g.z)>2.25)return;
 race.index++;tone(520+race.index*90,880,.13,.04);sparks(g.x,g.y,g.z,'#8fead7',9);
 if(race.index<race.gates.length)return;
 const result=Math.max(1,Math.round(race.elapsed*100)),best=raceBests.get(race.id);
 if(!best||result<best)raceBests.set(race.id,result);
 if(!best){pearls+=3;gainXP(10);}
 harbourRace=null;updateHud();saveCampaign();
 announce(race.name+' · '+(result/100).toFixed(2)+' s'+(!best?' · First finish · +3 pearls':result<best?' · Personal best':' · Best '+(best/100).toFixed(2)+' s'),6);
}
function drawCourse(){
 if(!harbourRace)return;
 const {gates,index}=harbourRace;
 for(let j=index;j<Math.min(index+2,gates.length);j++){
  const g=gates[j];if(!attends(g.x,g.y,g.z,3,65))continue;
  const point=(angle,r)=>[g.x+Math.cos(angle)*r*g.nz,g.y+Math.sin(angle)*r,g.z-Math.cos(angle)*r*g.nx];
  for(let i=0;i<24;i++){
   const a=i*TAU/24,b=(i+.94)*TAU/24;
   polygon([point(a,2.25),point(b,2.25),point(b,2.42),point(a,2.42)],j===index?(i%4?'#aaf4d8':'#ffe0a2'):'#739e9866',null,null,surface.light);
  }
 }
}
function cityAction(city,site){
 chartPort(city);oceanHistory.add(city.id+'visited');
 const done=oceanHistory.has(city.id+'paid'),recovered=oceanHistory.has(city.id+'event');
 const destination=city.sites[1],direction=bearing(destination.x-site.x,destination.z-site.z);
 if(site.role==='keeper'){
  if(done){if(!harbourRace)startRace(city);return;}
  if(recovered){
   pearls+=4;oceanHistory.add(city.id+'paid');if(route===city.id)route='';gainXP(12);announce(city.name+' pays you 4 pearls, and the medic now treats you for free. Talk to the harbourmaster to race.',6);
  }else{
   oceanHistory.add(city.id+'started');echoFix=null;route=city.id;
   const request=preferences.language==='de'
    ?['Unsere Kurierkapsel ist am '+direction+'-Anleger verloren gegangen. Bitte bring sie zurück.','Unser Relais am '+direction+'-Anleger ist verstummt. Schwimm daneben und weck es mit P.','Am '+direction+'-Anleger hängt ein Perlentaucher im Netz fest. Schneid ihn frei.'][city.job]
    :['Our courier capsule went missing off the '+direction+' dock. Please bring it back.','Our relay on the '+direction+' dock has gone silent. Swim beside it and press P to wake it.','A pearl diver is tangled in a net by the '+direction+' dock. Please cut them free.'][city.job];
   announce(city.name+' · “'+request+(preferences.language==='de'?' Komm für 4 Perlen zurück.”':' Come back for 4 pearls.”'),8);
  }
 }else if(site.role==='berth'){
  if(!done)return;
  homeHarbour=city.id;breath=1;stamina=100;
  announce('New return point · '+city.name,4);playFoley('buoy',site,.21);
 }else if(site.role==='medic'){
  if(health>=vitality&&breath>=.99){announce(done?'Rest at the buoy above the medic to set your return point.':'The medic checks your breathing. “Clear water ahead.”',4);return;}
  if(!done&&pearls<1){announce('“One pearl for treatment, or help the harbourmaster and I’ll cover you.”',5);return;}
  if(!done)pearls--;health=vitality;breath=1;announce('The medic restores your health and air.'+(done?' Rest at the buoy above the medic to set your return point.':''),5);
 }else if(site.role==='cache'){
  const provision=['air','salve','current'][city.style];
  inventory[provision]++;pearls+=city.salvage;oceanHistory.add(site.id);playFoley('crate',site,.23);
  announce('Locker opened · '+supplies[provision].name+' added to your pack · +'+city.salvage+(city.salvage===1?' pearl':' pearls'),5);
 }else{
  if(city.job===1){announce('Swim beside the relay and press P to bring it back online.',4);return;}
  finishCityEvent(city,site);return;
 }
 updateHud();saveCampaign();
}
function finishCityEvent(city,site){
 if(oceanHistory.has(site.id))return;
 oceanHistory.add(site.id);addRep(0,1);
 playFoley(city.job===1?'relay':'crate',site,.22);
 announce(['Capsule recovered','Relay transmitting','Diver freed'][city.job]+' · Return to the harbourmaster in '+city.name+'.',6);
 sparks(site.x,site.y,site.z,'#a2efcf',14);updateHud();saveCampaign();
}
let cityPending=false;
function refreshCities(){
 const gx=Math.floor(p.x/citySpan),gz=Math.floor(p.z/citySpan);
 const radius=Math.ceil((preferences.range/metersPerUnit+36)/citySpan);
 for(const [key,c] of cityCache)if(Math.abs(c.gx-gx)>radius||Math.abs(c.gz-gz)>radius)cityCache.delete(key);
 // Crossing a border uncovers a row of cells and a real city costs about 0.6 ms: the cells within two of Sola are built
 // at once (collisions need them), farther ones nearest-first, four per frame.
 const far=[];
 for(let i=gx-radius;i<=gx+radius;i++)for(let j=gz-radius;j<=gz+radius;j++){
  const key=i+','+j;
  if(cityCache.has(key))continue;
  const d=Math.max(Math.abs(i-gx),Math.abs(j-gz));
  if(d<=2)cityCache.set(key,{gx:i,gz:j,city:generateCity(i,j)});else far.push([i,j,d]);
 }
 far.sort((a,b)=>a[2]-b[2]);
 const budget=cityCache.size>9?4:Infinity;
 for(let m=0;m<far.length&&m<budget;m++){const [i,j]=far[m];cityCache.set(i+','+j,{gx:i,gz:j,city:generateCity(i,j)})}
 cityPending=far.length>budget;
 nearbyCities=[...cityCache.values()].map(c=>c.city).filter(Boolean);
}
// Distant chunks contribute silhouettes only. Their mobs never enter the simulation.
let horizonPending=false;
function refreshHorizon(cx,cz){
 const radius=Math.ceil(Math.min(180,preferences.range/metersPerUnit)/chunkSize);
 for(const [key,c] of horizonChunks){
  if(Math.abs(cx-c.cx)>radius||Math.abs(cz-c.cz)>radius||oceanChunks.has(key))horizonChunks.delete(key);
 }
 // Crossing a chunk border uncovers a whole row of silhouettes (about 13 chunks, 20 ms and more in one frame).
 // Nearest ones first, a few per frame; the first fill after a reset or a teleport is not throttled when nothing is there yet.
 const missing=[];
 for(let i=cx-radius;i<=cx+radius;i++)for(let j=cz-radius;j<=cz+radius;j++){
  const key=i+','+j;
  if(!oceanChunks.has(key)&&!horizonChunks.has(key))missing.push([i,j,Math.max(Math.abs(i-cx),Math.abs(j-cz))]);
 }
 if(missing.length>6&&horizonChunks.size)missing.sort((a,b)=>a[2]-b[2]);
 const budget=horizonChunks.size?6:Infinity;
 for(let m=0;m<missing.length&&m<budget;m++){
  const [i,j]=missing[m],c=oceanChunk(i,j,true);
  horizonChunks.set(i+','+j,{cx:i,cz:j,rocks:c.rocks.filter(r=>!missionSites.some(t=>Math.abs(t.x-r.x)<6&&Math.abs(t.z-r.z)<6)),plants:c.plants});
 }
 horizonPending=missing.length>budget;
}
function drawHorizon(){
 const range=preferences.range/metersPerUnit;
 for(const c of horizonChunks.values()){
  if(!attends((c.cx+.5)*chunkSize,-4,(c.cz+.5)*chunkSize,26,drawDistance))continue;
  for(const r of c.rocks){
   if(Math.hypot(p.x-r.x,p.z-r.z)>range||!attends(r.x,r.y,r.z,r.ry+2))continue;
   solid(r.x,r.y,r.z,r.rx,r.rz,r.ry,habitats[r.habitat].rock,4,random(r.seed)*TAU);
  }
  for(const plant of c.plants)if(attends(plant[0],plant[1]+1,plant[2],4,92))reefPlant(...plant);
 }
}
// cityLotAt runs for every collision probe (dozens per frame), and a long view range keeps over a hundred cities in
// nearbyCities: bucket them by 96-unit cell, rebuilt whenever refreshCities (or a test) swaps the array.
let cityBuckets=null,cityBucketSrc=null,cityBucketLen=-1;
function cityLotAt(x,z,r=0){
 if(cityBucketSrc!==nearbyCities||cityBucketLen!==nearbyCities.length){
  cityBucketSrc=nearbyCities;cityBucketLen=nearbyCities.length;cityBuckets=new Map();
  nearbyCities.forEach((city,index)=>{
   const key=Math.floor(city.x/citySpan)+','+Math.floor(city.z/citySpan);
   const list=cityBuckets.get(key);
   if(list)list.push({city,index});else cityBuckets.set(key,[{city,index}]);
  });
 }
 const reach=30+r,i0=Math.floor((x-reach)/citySpan),i1=Math.floor((x+reach)/citySpan),j0=Math.floor((z-reach)/citySpan),j1=Math.floor((z+reach)/citySpan);
 let best=null,bestIndex=Infinity;
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
  const list=cityBuckets.get(i+','+j);
  if(!list)continue;
  for(const {city,index} of list){
   if(index>=bestIndex||Math.abs(x-city.x)>reach||Math.abs(z-city.z)>reach)continue;
   const lot=city.lots.find(b=>within(x,z,b,r));
   if(lot){best=lot;bestIndex=index}
  }
 }
 return best||undefined;
}
const cityPaint=[
 ['#637c79','#3b5457','#8b9a87'],['#866e5b','#625347','#a08d74'],['#615e77','#45495b','#8b869a']
];
// Offshore city architecture. Every lot picks a style, window rhythm, lamp
// pattern and weathering from stable hashes of its position: decoration
// only, never generation, sites or colliders (those keep the plain lot box
// and roof platform). Styles: 0 stepped art-deco setback with spire,
// 1 chamfered tower with ribbon windows and stepped crown, 2 rotunda with
// portholes and verdigris dome, 3 gabled maritime hall with arched windows,
// 4 ruin with broken walls and exposed girders.
function lotHash(b,k){return craggy(b.x*.731+k*17.31,b.z*.517+k*3.97)}
const cityToneCache=new Map();
// Scale a hex colour by k and optionally blend it toward another hex by t.
function cityTone(hex,k,to=null,t=0){
 k=Math.round(k*50)/50;
 const key=hex+k+(to||'')+t;
 let value=cityToneCache.get(key);
 if(value)return value;
 const a=parseInt(hex.slice(1),16),b=to?parseInt(to.slice(1),16):0;
 value='#'+[16,8,0].map(s=>{
  let c=(a>>s&255)*(1-t)+(b>>s&255)*t;
  return Math.max(0,Math.min(255,Math.round(c*k))).toString(16).padStart(2,'0');
 }).join('');
 cityToneCache.set(key,value);
 return value;
}
const cityKits=new Map();
function cityKit(style){
 if(cityKits.has(style))return cityKits.get(style);
 const [front,side,top]=cityPaint[style],T=cityTone;
 const kit={
  wall:[front,side,top,T(front,.9,side,.5)],
  upper:[T(front,1.06),T(side,1.04),T(top,1.02),T(front,.98,side,.5)],
  trim:[T(top,.92),T(top,.8),T(top,1.05)],
  plinth:[T(side,.78),T(side,.66),T(side,.86)],
  roof:[T(top,.82,'#4f8a78',.62),T(side,.9,'#3d6d62',.6),T(top,.9,'#5e9886',.55)],
  frame:T(side,.62),glass:T(side,.55,'#0a161c',.72),hole:'#060b0e',
  rust:['#6e4a39','#553a2f'],stone:[T(side,.75),T(front,.7)],
  lamp:['#95efcf','#ffcf90','#bdbdff'][style],alt:['#ffb873','#a9d6ff','#ffc58a'][style]
 };
 cityKits.set(style,kit);
 return kit;
}
// Lamp colour for one window or room, or null for dark glass. A few rooms
// flicker slowly; reduced motion freezes them.
function cityGlow(kit,b,key,share){
 if(lotHash(b,key)>=share)return null;
 const hue=lotHash(b,key+.5)<.7?kit.lamp:kit.alt;
 let k=.34+.28*lotHash(b,key+.25);
 if(!preferences.motion&&lotHash(b,key+.75)>.9)k*=.7+.3*Math.sin(time*(.5+lotHash(b,key+.6))+key);
 return cityTone(hue,k);
}
// Camera-facing wall planes of an axis-aligned block. t=(-nz,nx) runs the
// same way as box() winds its faces.
function cityFaces(x,z,hw,hd){
 const out=[];
 if(cam.z<z-hd)out.push({x,z:z-hd,nx:0,nz:-1,tx:1,tz:0,half:hw});
 if(cam.z>z+hd)out.push({x,z:z+hd,nx:0,nz:1,tx:-1,tz:0,half:hw});
 if(cam.x<x-hw)out.push({x:x-hw,z,nx:-1,nz:0,tx:0,tz:-1,half:hd});
 if(cam.x>x+hw)out.push({x:x+hw,z,nx:1,nz:0,tx:0,tz:1,half:hd});
 return out;
}
function facePoint(f,u,y,off){return [f.x+f.tx*u+f.nx*off,y,f.z+f.tz*u+f.nz*off]}
// Window outline on a face: 0 rectangle, 1 round-headed arch, 2 porthole.
function windowShape(f,shape,u,y,ww,hh,off,grow){
 const l=u-ww/2-grow,r=u+ww/2+grow,y0=y-grow,y1=y+hh+grow;
 if(shape===2){
  const rad=(r-l)/2,cy=(y0+y1)/2;
  return Array.from({length:8},(_,i)=>facePoint(f,u+Math.cos(i*TAU/8)*rad,cy+Math.sin(i*TAU/8)*rad,off));
 }
 if(shape===1){
  const rad=(r-l)/2,ys=y1-rad,pts=[facePoint(f,l,y0,off),facePoint(f,r,y0,off)];
  for(let i=0;i<=4;i++)pts.push(facePoint(f,u+Math.cos(i*Math.PI/4)*rad,ys+Math.sin(i*Math.PI/4)*rad,off));
  return pts;
 }
 return [facePoint(f,l,y0,off),facePoint(f,r,y0,off),facePoint(f,r,y1,off),facePoint(f,l,y1,off)];
}
// Framed window: a frame slightly proud of the wall, the pane proud of the
// frame and smaller, and a mullion on tall panes up close.
function cityWindow(f,shape,u,y,ww,hh,glow,kit,detail,pane=null){
 if(detail)polygon(windowShape(f,shape,u,y,ww,hh,.03,.075),kit.frame,null,null,surface.metal);
 polygon(windowShape(f,shape,u,y,ww,hh,.05,0),glow||pane||kit.glass,null,null,glow?surface.light:surface.metal);
 if(detail>1&&shape!==2&&hh>.75)polygon([facePoint(f,u-.035,y,.065),facePoint(f,u+.035,y,.065),facePoint(f,u+.035,y+hh,.065),facePoint(f,u-.035,y+hh,.065)],kit.frame,null,null,surface.metal);
}
// Window rows over one face between y0 and y1. kind: 0 tall deco, 1 arched,
// 2 ribbon, 3 ruined. Tall facades merge storeys into grand windows so no
// face carries more than about a dozen.
function cityWindowRows(f,y0,y1,kind,kit,b,detail,salt,share){
 const step=2.15,rows=Math.floor((y1-y0-.5)/step);
 if(rows<1||f.half<.7)return;
 const span=f.half*2-.7,spacing=[1.25,1.6,1.7,1.3][kind];
 const cols=Math.max(1,Math.floor(span/spacing)+(kind===2?1:0));
 let skip=1;
 while(Math.ceil(rows/skip)*cols>(detail?12:5))skip++;
 for(let r=0;r<rows;r+=skip){
  const yy=y0+.55+r*step,hh=Math.min(y1-yy-.35,[.95,1.05,.6,.62][kind]+(skip-1)*step*.82);
  if(hh<.3)continue;
  if(kind===2){
   const w=span/cols;
   if(detail)polygon([facePoint(f,-span/2-.06,yy-.09,.03),facePoint(f,span/2+.06,yy-.09,.03),facePoint(f,span/2+.06,yy+hh+.09,.03),facePoint(f,-span/2-.06,yy+hh+.09,.03)],kit.frame,null,null,surface.metal);
   for(let c=0;c<cols;c++)cityWindow(f,0,-span/2+w*(c+.5),yy,w-.12,hh,cityGlow(kit,b,salt+r*13+(c>>1)*5,share),kit,0);
   continue;
  }
  for(let c=0;c<cols;c++){
   const u=-span/2+span*(c+.5)/cols,key=salt+r*13+(c>>1)*5;
   const glow=cityGlow(kit,b,key,share);
   const broken=kind===3&&!glow&&lotHash(b,key+.4)<.45;
   cityWindow(f,kind===1?1:0,u,yy,kind===1?.62:.5,hh,glow,kit,detail,broken?kit.hole:null);
   if(detail&&kind<2){
    const [sx,,sz]=facePoint(f,u,0,.07),along=kind?.92:.8;
    box(sx,yy-.17,sz,f.nx?.16:along,.1,f.nx?along:.16,kit.trim);
   }
  }
 }
}
// Chamfered (octagonal) block; only camera-facing sides and the cap.
function cityPrism(x,y,z,hw,hd,ch,h,colors){
 const a=x-hw,b=x+hw,c=z-hd,e=z+hd,t=y+h;
 const ring=[[a+ch,c],[b-ch,c],[b,c+ch],[b,e-ch],[b-ch,e],[a+ch,e],[a,e-ch],[a,c+ch]];
 for(let i=0;i<8;i++){
  const [x0,z0]=ring[i],[x1,z1]=ring[(i+1)%8],nx=z1-z0,nz=x0-x1;
  if(nx*(cam.x-x0)+nz*(cam.z-z0)<=0)continue;
  polygon([[x0,y,z0],[x1,y,z1],[x1,t,z1],[x0,t,z0]],i&1?colors[3]||colors[0]:colors[i%4?1:0],null,null,surface.metal);
 }
 if(cam.y>=t)polygon(ring.map(([u,v])=>[u,t,v]),colors[2],null,null,surface.metal);
}
// Pitched roof with overhang, ridge along the long side.
function cityGable(x,y,z,w,d,rise,colors){
 const alongX=w>=d,hw=w/2+.22,hd=d/2+.22,P=(u,v,yy)=>alongX?[x+u,yy,z+v]:[x+v,yy,z+u];
 const L=alongX?hw:hd,S=alongX?hd:hw,top=y+rise,flip=alongX?1:-1;
 // Two slopes (vertex order mirrored when the ridge runs along z).
 const s1=[P(-L,-S,y),P(L,-S,y),P(L,0,top),P(-L,0,top)],s2=[P(L,S,y),P(-L,S,y),P(-L,0,top),P(L,0,top)];
 polygon(flip>0?s1:s1.reverse(),colors[0],null,null,surface.metal);
 polygon(flip>0?s2:s2.reverse(),colors[2],null,null,surface.metal);
 const camU=alongX?cam.x-x:cam.z-z,inset=.22;
 for(const end of [-1,1]){
  if(camU*end<=L-inset)continue;
  const u=end*(L-inset),tri=[P(u,S-.22,y),P(u,-S+.22,y),P(u,0,top-.12)];
  polygon(end*flip>0?tri.reverse():tri,colors[1],null,null,surface.metal);
 }
}
// Swaying strand (kelp from the silt, moss hanging from a ledge).
function cityStrand(x,y,z,len,dir,seed,color,parts){
 const sway=preferences.motion?0:Math.sin(time*.7+seed*6.3);
 let ax=x,ay=y,az=z;
 for(let i=1;i<=parts;i++){
  const t=i/parts,bx=x+Math.sin(seed*9+t*2.4)*.28*t+sway*.32*t*t,bz=z+Math.cos(seed*7+t*2)*.24*t+sway*.18*t*t,by=y+dir*len*t;
  branch([ax,ay,az],[bx,by,bz],.07*(1.1-t*.6),.07*(1.1-t),color,5,surface.plant);
  ax=bx;ay=by;az=bz;
 }
}
// Growth and silt for one lot at full detail.
function cityGrowth(b,top,kit){
 const {x,y,z,w,d}=b;
 mesh(x,y+.25,z,w*.62,.55,d*.62,['#625f50','#4e5047'],lotHash(b,20)*TAU,10,surface.sand);
 for(let i=0;i<3;i++){
  const cx=x+(lotHash(b,21+i)-.5)*w*.9,cz=z+(lotHash(b,24+i)<.5?-1:1)*d*.46;
  mesh(cx,top+.06,cz,.35+lotHash(b,27+i)*.55,.16,.3+lotHash(b,30+i)*.3,i===2?['#b56a5a','#d4906c']:['#3f6b45','#5d8c4b'],i,9,i===2?surface.stone:surface.plant);
 }
 const kelp=1+Math.floor(lotHash(b,33)*2);
 for(let i=0;i<kelp;i++){
  const side=lotHash(b,34+i)<.5?-1:1;
  cityStrand(x+side*(w/2+.35),y+.4,z+(lotHash(b,36+i)-.5)*d,2.6+lotHash(b,38+i)*3.4,1,lotHash(b,40+i),'#4f6d33',3);
 }
 if(lotHash(b,42)<.7)cityStrand(x+(lotHash(b,43)-.5)*w*.8,top-.1,z-d/2-.08,1.1+lotHash(b,44)*1.6,-1,lotHash(b,45),'#567a3c',2);
}
// Pipe, cable or footbridge to the next lot in the grid.
function cityLink(b,n,kit){
 const dx=n.x-b.x,dz=n.z-b.z,gap=Math.hypot(dx,dz);
 if(gap>12.5||gap<1)return;
 const pick=lotHash(b,50);
 if(pick>.62)return;
 const ux=dx/gap,uz=dz/gap,yy=Math.max(b.y,n.y)+Math.min(b.h,n.h)*(.4+lotHash(b,51)*.35);
 const reach=(lot,s)=>Math.min(lot.w/2/Math.max(.01,Math.abs(ux)),lot.d/2/Math.max(.01,Math.abs(uz)))*s;
 const a=[b.x+ux*reach(b,1),yy,b.z+uz*reach(b,1)],e=[n.x-ux*reach(n,1),yy,n.z-uz*reach(n,1)];
 if(pick<.22&&(Math.abs(ux)>.96||Math.abs(uz)>.96)){
  const len=Math.hypot(e[0]-a[0],e[2]-a[2]),mx=(a[0]+e[0])/2,mz=(a[2]+e[2])/2,alongX=Math.abs(ux)>Math.abs(uz);
  box(mx,yy-.18,mz,alongX?len:1.3,.18,alongX?1.3:len,kit.trim);
  for(const s of [-.6,.6])branch([a[0]+(alongX?0:s),yy+.55,a[2]+(alongX?s:0)],[e[0]+(alongX?0:s),yy+.55,e[2]+(alongX?s:0)],.035,.035,kit.frame,5);
  return;
 }
 if(pick<.45){
  branch(a,e,.13,.13,kit.rust[0],8,surface.pipe);
  mesh(a[0]+ux*.3,yy,a[2]+uz*.3,.2,.2,.2,kit.rust,0,8,surface.metal);
  return;
 }
 const sag=[(a[0]+e[0])/2,yy-.8-gap*.06,(a[2]+e[2])/2];
 branch(a,sag,.03,.03,'#2c3538',4);branch(sag,e,.03,.03,'#2c3538',4);
}
// Window clusters for the middle distance: a few warm rooms, no frames.
function cityMidWindows(b,kit,hw,hd,y0,y1){
 const faces=cityFaces(b.x,b.z,hw,hd);
 for(let i=0;i<faces.length;i++){
  const f=faces[i];
  for(let k=0;k<2;k++){
   const glow=cityGlow(kit,b,60+i*3+k,.65);
   if(!glow)continue;
   const u=(lotHash(b,64+i*3+k)-.5)*f.half*1.2,yy=y0+.6+(y1-y0-1.8)*lotHash(b,68+i*3+k);
   polygon(windowShape(f,0,u,yy,.9,.7,.05,0),glow,null,null,surface.light);
  }
 }
}
function cityStyle(b){
 const r=lotHash(b,1);
 if(b.h>15)return r<.4?0:r<.72?1:2;
 if(b.h<7.5)return r<.45?3:r<.75?4:r<.88?1:2;
 return Math.min(4,Math.floor(r*5));
}
function drawCityLot(city,b,range,kit){
 const {x,y,z,w,d,h}=b,roof=y+h,roofH=[1.3,1.2,2.1][b.roof],style=cityStyle(b);
 const site=city.sites.some(s=>s.x===x&&s.z===z),mid=range>42,detail=mid?0:range<20?2:1;
 const share=style===4?.14:.32+lotHash(b,2)*.18,spire=!site&&lotHash(b,3)<.7;
 let faceTop=roof,hw=w/2,hd=d/2;
 if(style===0){
  const split=y+Math.max(2.6,Math.round(h*.6/2.15)*2.15),uw=w*.86,ud=d*.86;
  box(x,y,z,w,split-y,d,kit.wall);
  box(x,split,z,w+.3,.3,d+.3,kit.trim);
  box(x,split+.3,z,uw,roof-split-.3,ud,kit.upper);
  if(!mid){
   box(x,roof-.05,z,uw+.26,.26,ud+.26,kit.trim);
   for(const sx of [-1,1])for(const sz of [-1,1])box(x+sx*(w/2-.12),y,z+sz*(d/2-.12),.42,split-y,.42,kit.trim);
   for(const f of cityFaces(x,z,w/2,d/2))cityWindowRows(f,y,split,0,kit,b,detail,100+f.nx*7+f.nz*3,share);
   for(const f of cityFaces(x,z,uw/2,ud/2))cityWindowRows(f,split+.3,roof,0,kit,b,detail,200+f.nx*7+f.nz*3,share);
  }else cityMidWindows(b,kit,w/2,d/2,y,split);
  box(x,roof,z,w*.5,roofH*.68,d*.5,kit.upper);
  if(!mid)box(x,roof+roofH*.68,z,w*.36,roofH*.32,d*.36,kit.trim);
  if(spire){
   tower(x,roof+roofH,z,.07,2.6+lotHash(b,4)*3.2,[kit.trim[0]],6,4.5);
   if(!mid)mesh(x,roof+roofH+2.7+lotHash(b,4)*3.2,z,.13,.13,.13,[kit.alt],0,8,surface.light);
  }
  return split+.3;
 }
 if(style===1){
  const ch=Math.min(w,d)*.17;
  if(mid)box(x,y,z,w-ch*.6,h,d-ch*.6,kit.wall);
  else{
   cityPrism(x,y,z,w/2,d/2,ch,h,kit.wall);
   cityPrism(x,y,z,w/2+.14,d/2+.14,ch,.9,kit.plinth);
   cityPrism(x,roof-.32,z,w/2+.16,d/2+.16,ch,.34,kit.trim);
   for(const f of cityFaces(x,z,w/2,d/2)){f.half-=ch;cityWindowRows(f,y+.9,roof-.3,2,kit,b,detail,300+f.nx*7+f.nz*3,share)}
  }
  if(mid)cityMidWindows(b,kit,w/2,d/2,y,roof);
  cityPrism(x,roof,z,w*.36,d*.36,ch*.7,roofH*.6,kit.upper);
  if(!mid)cityPrism(x,roof+roofH*.6,z,w*.24,d*.24,ch*.5,roofH*.4,kit.trim);
  if(spire){
   tower(x,roof+roofH,z,.05,1.8+lotHash(b,4)*2.4,[kit.frame],6,3);
   if(!mid&&lotHash(b,5)<.6)mesh(x,roof+roofH+1.9+lotHash(b,4)*2.4,z,.11,.11,.11,[kit.lamp],0,8,surface.light);
  }
  return roof;
 }
 if(style===2){
  const plinth=y+Math.min(h*.4,Math.max(2.6,Math.round(h*.3/2.15)*2.15)),R=Math.min(w,d)*.47;
  box(x,y,z,w,plinth-y,d,kit.plinth);
  box(x,plinth,z,w+.24,.26,d+.24,kit.trim);
  tower(x,plinth+.26,z,R,roof-plinth-.26,kit.wall,10,1.05);
  if(!mid){
   tower(x,roof-.35,z,R*1.07,.32,kit.trim,10,1);
   for(const f of cityFaces(x,z,w/2,d/2))cityWindowRows(f,y,plinth,1,kit,b,detail,400+f.nx*7+f.nz*3,share);
   const n=Math.max(6,Math.min(12,Math.round(R*4))),rows=Math.floor((roof-plinth-1.2)/2.15),turn=lotHash(b,6)*TAU,skip=rows>5?2:1;
   for(let k=0;k<n;k++){
    const a=turn+k*TAU/n,nx=Math.cos(a),nz=Math.sin(a),px=x+nx*R*1.045,pz=z+nz*R*1.045;
    if(nx*(cam.x-px)+nz*(cam.z-pz)<=0)continue;
    const f={x:px,z:pz,nx,nz,tx:-nz,tz:nx,half:.5};
    for(let r=0;r<rows;r+=skip)cityWindow(f,2,0,plinth+1+r*2.15,.5,.5,cityGlow(kit,b,500+r*17+(k>>1)*3,share),kit,detail);
   }
  }else cityMidWindows(b,kit,R*.8,R*.8,plinth,roof);
  const dome=site?roofH:Math.max(roofH,R*.62);
  mesh(x,roof,z,R*.98,dome,R*.98,kit.roof,0,16,surface.metal);
  if(spire&&!mid){
   tower(x,roof+dome-.1,z,.24,.7,[kit.trim[0]],8,1.1);
   mesh(x,roof+dome+.75,z,.2,.26,.2,[kit.alt],0,8,surface.light);
  }
  return plinth+.26;
 }
 if(style===3){
  box(x,y,z,w,h,d,kit.wall);
  if(!mid){
   box(x,y,z,w+.22,1,d+.22,kit.plinth);
   box(x,roof-.28,z,w+.3,.28,d+.3,kit.trim);
   for(const f of cityFaces(x,z,w/2,d/2))cityWindowRows(f,y+.6,roof-.3,1,kit,b,detail,600+f.nx*7+f.nz*3,share);
   if(lotHash(b,7)<.65)box(x+(lotHash(b,8)-.5)*w*.5,roof,z+(w>=d?d*.24:0),.5,roofH+.9,.5,kit.plinth);
  }else cityMidWindows(b,kit,w/2,d/2,y,roof);
  cityGable(x,roof,z,w,d,roofH,kit.roof);
  return roof;
 }
 // Ruin: broken crown, girders, rubble filling the roof platform.
 const broken=Math.min(1.4,h*.15);
 box(x,y,z,w,h-broken,d,kit.wall);
 const stubs=mid?2:4;
 for(let k=0;k<stubs;k++){
  const sx=k&1?1:-1,alongX=k<2,sh=broken*(.5+lotHash(b,10+k)*1.3);
  if(alongX)box(x+(lotHash(b,14+k)-.5)*w*.4,roof-broken,z+sx*(d/2-.15),w*(.35+lotHash(b,18+k)*.4),sh,.3,kit.wall);
  else box(x+sx*(w/2-.15),roof-broken,z+(lotHash(b,14+k)-.5)*d*.4,.3,sh,d*(.35+lotHash(b,18+k)*.4),kit.wall);
 }
 if(mid){cityMidWindows(b,kit,w/2,d/2,y,roof-broken);return}
 for(const f of cityFaces(x,z,w/2,d/2))cityWindowRows(f,y,roof-broken,3,kit,b,detail,700+f.nx*7+f.nz*3,share);
 mesh(x,roof-broken,z,w*.36,roofH+broken*.8,d*.36,kit.stone,lotHash(b,9)*TAU,10,surface.stone);
 for(let k=0;k<3;k++){
  const a=lotHash(b,22+k)*TAU,bx=x+Math.cos(a)*w*.3,bz=z+Math.sin(a)*d*.3,lean=.5+lotHash(b,25+k);
  branch([bx,roof-broken,bz],[bx+Math.cos(a)*lean,roof+.6+lotHash(b,28+k)*1.6,bz+Math.sin(a)*lean],.08,.06,kit.rust[k&1],4);
 }
 return roof-broken;
}
function drawCities(){
 drawCourse();
 localCitySites((city,a)=>{
  const {x,y,z}=a;
  if(!attends(x,y,z,1.6,42))return;
  if(a.role==='berth'){
   const buoyY=y+Math.sin(time*1.6+z)*.09;
   branch([x,y-2.8,z],[x,buoyY-.35,z],.025,.025,'#82a99e',6);
   mesh(x,buoyY,z,.42,.49,.42,['#557d79','#6c9390'],0,12,surface.metal);
   tower(x,buoyY+.40,z,.19,.28,[homeHarbour===city.id?'#ffd88f':'#a2efda'],8);
   return;
  }
  if(a.kind)drawNpc(a);
  if(a.role==='event'&&city.job===2){
   for(const v of [-.6,0,.6])branch([x+v,y-.56,z-.52],[x-v,y+.7,z-.52],.026,.026,'#a1ab86',5);
  }else if(!a.kind){
   const relay=a.role==='event'&&city.job===1;
   const metal=['#5a6a6d','#354c50','#768884'],trim=['#e7bb6e','#ae7d49','#f6d694'];
   box(x,y-.6,z,1.2,relay?1.35:.72,.86,metal);
   for(const d of [-.4,.4])box(x+d,y-.62,z,.09,relay?1.4:.78,.89,trim);
   if(relay)tower(x,y+.75,z,.27,.55,['#8bf0d3','#479f98','#a3fff1'],8);
  }
 });
 for(const city of nearbyCities){
  const paint=cityPaint[city.style],kit=cityKit(city.style);
  for(let i=0;i<city.lots.length;i++){
   const b=city.lots[i],{x,y,z,w,d,h}=b,range=Math.hypot(x-p.x,z-p.z);
   if(range>preferences.range/metersPerUnit+Math.max(w,d)/2||!attends(x,y+h/2,z,h*.65+2,drawDistance))continue;
   if(range>90){box(x,y,z,w,h,d,paint);continue}
   const ledge=drawCityLot(city,b,range,kit);
   if(range>42)continue;
   cityGrowth(b,ledge,kit);
   if(city.lots[i+1])cityLink(b,city.lots[i+1],kit);
  }
 }
}
function previewOcean(){
 const city=generateCity(0,-1);
 if(!city)return;
 Object.assign(p,{x:city.x,y:city.y+12,z:city.z-22});
 Object.assign(cam,{x:p.x,y:p.y+6,z:p.z-12});
 streamOcean();
 uiText(byId('tag'),city.name+' · Ocean seed '+worldSeed);
 uiText(byId('subtitle'),'Swim southeast from the Lowmarket entrance to reach '+city.name+'.');
}

function oceanChunk(cx,cz,horizon=false){
 const key=cx+','+cz;
 let state=(worldSeed^Math.imul(cx,73856093)^Math.imul(cz,19349663))>>>0;
 function roll(){
  state=(state+0x6d2b79f5)>>>0;
  let n=Math.imul(state^(state>>>15),state|1);
  n^=n+Math.imul(n^(n>>>7),n|61);
  return ((n^(n>>>14))>>>0)/4294967296;
 }
 const point=(margin=4)=>({x:cx*chunkSize+margin+roll()*(chunkSize-2*margin),z:cz*chunkSize+margin+roll()*(chunkSize-2*margin)});
 const chunk={cx,cz,rocks:[],plants:[],finds:[],enemy:null,school:null};
 const anchor=point(9), biome=Math.floor(roll()*3);
 if(offshore(anchor.x,anchor.z)>4){
  const chance=roll(),kind=chance<.055?'suit':chance<.16?'relic':chance<.39?'star':'';
  if(kind){
   const variant=kind==='suit'?(roll()<.5?'breaker':'arc'):Math.floor(roll()*relics.length);
   const label=kind==='star'?'Glowstar':kind==='suit'?suits[variant].name+' rig':'Lost signal';
   chunk.finds.push({...anchor,y:bottomAt(anchor.x,anchor.z)+1.05,id:kind+'/'+key,kind,variant,label});
  }
  if(roll()<.60)chunk.school={...anchor,y:bottomAt(anchor.x,anchor.z)+3+roll()*4,phase:roll()*TAU,count:5+Math.floor(roll()*5)};
 }
 for(let i=0;i<5+biome;i++){
  const {x,z}=point(),r=.6+roll()*2.5;
  if(offshore(x,z)<4||Math.hypot(x-anchor.x,z-anchor.z)<r+3)continue;
  const ry=r*(biome===2?1.7:.7);
  chunk.rocks.push({x,z,y:bottomAt(x,z)+ry*.42,rx:r,ry,rz:r*(.65+roll()*.55),seed:Math.floor(roll()*65535),small:true});
 }
 for(let i=0;i<6+biome*4;i++){
  const {x,z}=point();
  if(offshore(x,z)>2)chunk.plants.push([x,bottomAt(x,z),z,.4+roll()*1.5,biome]);
 }
 const at=point(5);
 chunk.pack=[];
 if(roll()<.75&&offshore(at.x,at.z)>8){
  const kind=['diver','shark','octopus','barracuda','piranha'][Math.floor(roll()*5)];
  const count=kind==='piranha'?4+Math.floor(roll()*3):2+Math.floor(roll()*2);
  for(let i=0;i<count;i++){
   const angle=i*2.4,spread=2.25*Math.sqrt(i);
   const x=at.x+Math.sin(angle)*spread,z=at.z+Math.cos(angle)*spread;
   const hp={diver:3,shark:3,octopus:2,barracuda:2,piranha:1}[kind];
   const y=Math.max(bottomAt(x,z)+2,...chunk.rocks.filter(r=>Math.abs(r.x-x)<r.rx+1&&Math.abs(r.z-z)<r.rz+1).map(r=>r.y+r.ry+1))+.28*(i%3);
   chunk.pack.push({x,y,z,homeX:x,homeZ:z,homeY:y,hp,maxHp:hp,kind,sector:-1,boss:false,angle:roll()*TAU,flash:0,wind:0,lunge:0,cool:i*.24,ax:0,ay:0,az:0,oceanId:'enemy/'+key+(i?'/'+i:'')});
  }
 }
 chunk.habitat=habitatAt(cx*chunkSize+16,cz*chunkSize+16);
 if(!chunk.pack.length&&!chunk.finds.length&&offshore(anchor.x,anchor.z)>6&&roll()<.25){
  chunk.witch={...anchor,y:bottomAt(anchor.x,anchor.z)+1.25,name:['Reed Sister','Glass Sister','Ember Sister'][chunk.habitat],habitat:chunk.habitat};
 }
 chunk.colony=chunk.rocks.find(r=>r.rx>1.55);
 chunk.props=[];
 for(const rock of chunk.rocks)rock.habitat=chunk.habitat;
 // Keep marine encounters below the wave line, including on steep island flanks.
 chunk.rocks=chunk.rocks.filter(r=>r.y+r.ry<seaLevel-2);
 chunk.plants=chunk.plants.filter(v=>v[1]+4<seaLevel);
 chunk.pack=chunk.pack.filter(e=>e.y<seaLevel-2);
 seedPatrols(chunk,cx,cz);
 chunk.finds=chunk.finds.filter(f=>f.y<seaLevel-1);
 if(chunk.school?.y>seaLevel-6)chunk.school=null;
 if(chunk.witch?.y>seaLevel-2)chunk.witch=null;
 if(chunk.colony&&!chunk.rocks.includes(chunk.colony))chunk.colony=null;
 // Reserve open surface water around the family’s entire swimming circuit.
 if(offshore(anchor.x,anchor.z)>26&&(cx===2&&cz===-2||roll()<.035)){
  const isle=islandCell(Math.round(anchor.x/islandSpacing),Math.round(anchor.z/islandSpacing));
  if(!isle||Math.abs(anchor.x-isle.x)>isle.rx*1.2+8||Math.abs(anchor.z-isle.z)>isle.rz*1.2+8)
   chunk.pod={...anchor,key:'pod/'+key,phase:roll()*TAU};
 }
 seedDive(chunk,anchor,(worldSeed^Math.imul(cx,83117)^Math.imul(cz,17389))>>>0);
 chunk.props=sectorProps(cx,cz,chunk);
 if(!horizon)seedEcology(chunk,cx,cz);
 return chunk;
}
// Base packs and ecology hunters are seeded from rocks of their own chunk only, so a few (about 0.5%) start inside a
// neighbour chunk's boulder, a spire, a tunnel wall or a caldera and could never swim free. oceanChunk() output stays
// as it is; the entity is lifted (then shifted) out once, when its chunk streams in. Count and kinds are unchanged.
function freeSpawn(e){
 const r=.4;
 if(!blocked(e.x,e.z,r,e.y))return;
 const hx=e.x,hy=e.y,hz=e.z,top=seaLevel-3;
 const place=(x,y,z)=>{const dy=y-e.y,dx=x-e.x,dz=z-e.z;e.x=x;e.y=y;e.z=z;if(e.homeX!==undefined){e.homeX+=dx;e.homeY+=dy;e.homeZ+=dz}};
 for(let lift=.8;lift<=18;lift+=.8){
  if(hy+lift<top&&!blocked(hx,hz,r,hy+lift))return place(hx,hy+lift,hz);
 }
 for(let ring=2;ring<=12;ring+=2)for(let k=0;k<8;k++){
  const a=k*.7854+ring*.3,x=hx+Math.cos(a)*ring,z=hz+Math.sin(a)*ring;
  for(const up of [0,1.5,3]){
   const y=Math.max(hy,bottomAt(x,z)+1.2)+up;
   if(y<top&&!blocked(x,z,r,y))return place(x,y,z);
  }
 }
}
function streamOcean(){
 const cx=Math.floor(p.x/chunkSize),cz=Math.floor(p.z/chunkSize),center=cx+','+cz;
 if(center===oceanCenter){
  if(horizonPending)refreshHorizon(cx,cz);
  if(cityPending)refreshCities();
  return;
 }
 oceanCenter=center;refreshIslands();refreshCities();
 for(const [key,c] of oceanChunks)if(Math.abs(cx-c.cx)>2||Math.abs(cz-c.cz)>2)oceanChunks.delete(key);
 for(let x=cx-2;x<=cx+2;x++)for(let z=cz-2;z<=cz+2;z++){
  const key=x+','+z;
  if(!oceanChunks.has(key))oceanChunks.set(key,oceanChunk(x,z));
 }
 for(const c of oceanChunks.values())promoteElites(c);
 if(typeof biomeStream==='function')biomeStream(oceanChunks);
 refreshHorizon(cx,cz);
 const active=[...oceanChunks.values()];
 tideWitches=[turtleShrine,...active.map(c=>c.witch).filter(Boolean)];
 oceanRocks=active.flatMap(c=>c.rocks).filter(r=>!cityLotAt(r.x,r.z,Math.max(r.rx,r.rz))&&!missionSites.some(t=>Math.abs(t.x-r.x)<6&&Math.abs(t.z-r.z)<6));
 oceanSolids=active.flatMap(c=>c.solids||[]);
 oceanFinds=active.flatMap(c=>[...c.finds,...(c.salvage||[])]).filter(f=>!oceanHistory.has(f.id)).map(frostFind);
 // Roof finds and spawns stay reachable in settlements laid over older chart seeds.
 for(const f of [...oceanFinds,...tideWitches,...active.flatMap(c=>c.pack)]){
  const lot=cityLotAt(f.homeX??f.x,f.homeZ??f.z,.65);
  if(lot){const top=lot.y+lot.h+3.2;f.y=Math.max(f.y,top);if(f.homeY!==undefined)f.homeY=Math.max(f.homeY,top);}
 }
 if(!choir&&!tutorialActive)for(const c of active)for(const e of c.pack)if(!e.spawnChecked){e.spawnChecked=true;freeSpawn(e)}
 enemies=enemies.slice(0,enemiesAt.length).concat(active.flatMap(c=>c.pack).filter(e=>(!oceanHistory.has(e.oceanId)||e.death)),typeof tnMobs==='function'?tnMobs():[]);
 for(const e of enemies)tuneEnemy(e);
 if(lock&&!enemies.includes(lock))lock=null;
}
let pulse=null,pingWait=0,dodgeReward=false;
let lastSweep=[],echoFix=null;
function contactFix(contact){
 const {x,y,z}=contact.item;
 return {x,y,z,name:contact.name};
}
function writeEchoLog(body){
 const contacts=lastSweep.filter(e=>activeEcho(e.source));
 if(!contacts.length&&!echoFix)return;
 const section=document.createElement('details'),heading=document.createElement('summary');
 uiText(heading,'Last sonar sweep');section.append(heading);
 const key=document.createElement('p');uiText(key,'The pitch rises for echoes above you and falls for echoes below.');section.append(key);
 for(const contact of contacts){
  const fix=contact.fix,row=document.createElement('article'),title=document.createElement('h3');
  const info=document.createElement('p'),button=document.createElement('button');
  const height=fix.y-p.y,range=Math.round(Math.hypot(fix.x-p.x,height,fix.z-p.z)*metersPerUnit);
  uiText(title,fix.name);uiText(info,range+' m '+bearing(fix.x-p.x,fix.z-p.z)+echoHeight(height));
  const listen=document.createElement('button');listen.type='button';uiText(listen,'Listen to echo');uiLabel(listen,'Listen to echo · '+fix.name);
  listen.onclick=()=>soundEcho(contact.source);
  uiText(button,'Follow echo');uiLabel(button,'Follow echo · '+fix.name);
  button.onclick=()=>{
   harbourRace=null;echoFix=fix;updateObjective();saveCampaign();byId('journal').close();
  };
  const actions=document.createElement('div');actions.className='echo-actions';actions.append(listen,button);
  row.append(title,info,actions);section.append(row);
 }
 if(contacts.length)body.append(section);
}
const relicLog=new Set();
function bearing(dx,dz){
 return (preferences.language==='de'?['N','NO','O','SO','S','SW','W','NW']:['N','NE','E','SE','S','SW','W','NW'])[(Math.round(Math.atan2(dx,dz)*4/Math.PI)+8)%8];
}
function belugaClicks(){
 if(!audio||audio.state!=='running'||muted)return;
 const t=audio.currentTime;
 for(const offset of [0,.054,.099,.136,.167]){
  const osc=audio.createOscillator(),gain=audio.createGain(),start=t+offset;
  osc.frequency.setValueAtTime(1900,start);osc.frequency.exponentialRampToValueAtTime(780,start+.013);
  gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.045,start+.002);
  gain.gain.exponentialRampToValueAtTime(.0001,start+.016);osc.connect(gain);gain.connect(bus());
  osc.start(start);osc.stop(start+.018);
 }
}
function pingOcean(){
 if(pingWait>0){announce('Echo ready in '+Math.ceil(pingWait)+' s',1);return;}
 const docks=[];let relay;
 localCitySites((city,site)=>{docks.push({item:site,name:site.label});if(city.job===1&&site.role==='event'&&near(site,5))relay={city,site};});
 const wildlife=[];
 for(const c of oceanChunks.values())if(openDive(c))wildlife.push({item:c.dive,name:c.dive.name});
 for(const c of oceanChunks.values())if(c.pod)wildlife.push({item:podPosition(c.pod),name:'Beluga contact call'});
 for(const c of oceanChunks.values()){
  if(!c.school)continue;
  const item=specimenPosition(c);
  wildlife.push({item,name:fieldGuide[c.habitat][0],species:c.habitat});
 }
 const range=echoRange();
 const distress=chapter>=0&&progress[chapter].briefed&&!progress[chapter].rescued?
  [{item:escort??chapters[chapter].rescue,name:escort?'Civilian convoy':'Civilian distress signal'}]:[];
 const recorders=p.y>seaLevel-range?visibleIslands.filter(i=>i.recorder&&!oceanHistory.has(i.recorder.id))
  .map(i=>({item:i.recorder,name:'Drifting recorder'})):[];
 const candidates=[...distress,...docks,...wildlife,...recorders,
  ...records.map((item,record)=>({item,name:item.title,record})).filter(e=>!foundRecords.includes(e.record)),
  ...supplyCaches.filter(c=>c.sector<=unlockedSector()+1&&!openedCaches.has(c.id)).map(item=>({item,name:'Supply crate'})),
  ...oceanFinds.map(item=>({item,name:item.label})),
  ...(typeof tnEchoes==='function'?tnEchoes(range):[]),
  ...tideWitches.map(item=>({item,name:item.name})),
  ...nearbyCities.map(item=>({item,name:item.name})),
  ...(dolphinJoined?[]:[{item:dolphin,name:'Sill'}]),
  ...seeds.filter(s=>!s.taken).map(item=>({item,name:'Glowstar'})),
  ...enemies.filter(e=>e.hp).map(item=>({item,name:targetName(item)})),
  ...(lostPearls?[{item:lostPearls,name:'Lost pearls'}]:[])
 ];
 const echoes=candidates.map(e=>({...e,distance:Math.hypot(e.item.x-p.x,e.item.y-p.y,e.item.z-p.z)}))
  .filter(e=>e.distance<range).sort((a,b)=>a.distance-b.distance);
 for(const e of echoes)e.fix=contactFix(e);
 lastSweep=[];
 pulse={x:p.x,y:p.y,z:p.z,age:0,range,echoes,replied:false};pingWait=5;
 belugaClicks();if(relay){pulse.relay=true;pulse.replied=true;finishCityEvent(relay.city,relay.site);}else announce('Listening…',.9);
 crossingPing();expeditionPing();
 if(typeof echoPing!=='undefined')echoPing.start(pulse);
}
function echoHeight(delta){
 return Math.abs(delta)<2?'':' · '+(delta>0?'↑ ':'↓ ')+Math.round(Math.abs(delta)*metersPerUnit)+' m';
}
function soundEcho(e){
 const fix=e.fix,dx=fix.x-p.x,dy=fix.y-p.y,dz=fix.z-p.z;
 const distance=Math.hypot(dx,dy,dz),tilt=Math.abs(dy)<2?0:dy/Math.max(1,distance);
 const pitch=e.item.hp!==undefined?550:e.species!==undefined?1070:820;
 const end=pitch*2**(Math.sign(tilt)*Math.sqrt(Math.abs(tilt))*.9);
 waterSound(fix,pitch,end,.19,.15,true);
}
function activeEcho(e){
 const item=e.item;
 return (e.record===undefined||!foundRecords.includes(e.record))&&!item.taken&&item.hp!==0&&(!item.id||!oceanHistory.has(item.id)&&!openedCaches.has(item.id))&&(e.name!=='Lost pearls'||lostPearls===item);
}
function advanceEcho(dt){
 advanceMarkers(dt);
 if(echoFix&&near(echoFix,2.1)){
  echoFix=null;updateObjective();saveCampaign();announce('Echo position reached',2);
 }
 pingWait=Math.max(0,pingWait-dt);
 if(typeof echoPing!=='undefined')echoPing.update(dt);
 if(!pulse)return;
 pulse.age+=dt;
 // Record each distinct return once, when the expanding pulse actually reaches it.
 while((pulse.logged??0)<pulse.echoes.length){
  const e=pulse.echoes[pulse.logged??0];if(e.distance>pulse.age*32)break;
  pulse.logged=(pulse.logged??0)+1;
  if(fieldRun?.t===e.item&&e.item.h===1&&near(e.item,2))finishDive(e.item);
  if(e.item.hp){onWildEcho(e.item);pingGuard(e.item);moteDisrupt(e.item)}
  const ink=inkAround(e.item);
  if(ink&&e.item.hp){ink.revealedUntil=ink.age+2.6;pulse.replied=true;announce('Octopus located',2);}
  if(lastSweep.length<8&&activeEcho(e)&&!lastSweep.some(row=>row.fix.name===e.name)){
   lastSweep.push({fix:e.fix,source:e});
  }
  if(activeEcho(e))markEcho(e);
 }
 // Space out the first three distinct returns so close contacts stay separable.
 const cue=lastSweep[pulse.played??0];
 if(cue&&(pulse.played??0)<3&&pulse.age>=(pulse.nextCue??.20)){
  pulse.played=(pulse.played??0)+1;
  if(activeEcho(cue.source)){soundEcho(cue.source);pulse.nextCue=pulse.age+.25;}
 }
 const sample=pulse.echoes.find(e=>e.species!==undefined&&e.distance<=8&&
  !oceanHistory.has('species/'+e.species)&&pulse.age>=Math.max(.20,e.distance/32));
 if(sample&&!pulse.sampled&&!pulse.relay){
  oceanHistory.add('species/'+sample.species);pulse.sampled=true;pulse.replied=true;
  const completed=surveyCount()===fieldGuide.length;
  gainXP(8);announce(sample.name+' recorded · '+(completed?'Survey complete · Sonar reaches 320 m':surveyCount()+' / 3 field notes'),6);
  updateHud();saveCampaign();
 }
 const first=pulse.echoes.find(activeEcho);
 if(!pulse.replied&&pulse.age>=Math.max(.20,(first?.distance??pulse.range)/32)){
  pulse.replied=true;
  if(first){
   announce(first.name+' · '+Math.round(first.distance*metersPerUnit)+' m '+bearing(first.fix.x-pulse.x,first.fix.z-pulse.z)+echoHeight(first.fix.y-pulse.y)+' · Track it in your journal',3);
  }else announce('Nothing answers within '+Math.round(pulse.range*metersPerUnit)+' m',2);
 }
 if(pulse.age>4)pulse=null;
}
const predatorTactics={
 shark:{range:5.8,wind:.56,action:'Shark rising strike',hint:'Move sideways',recovery:1.55},
 octopus:{range:3.2,wind:.80,action:'Octopus arm sweep',hint:'Back away',recovery:1.6},
 diver:{range:8,wind:.58,action:'Cutter shot',hint:'Break sight or dodge'},
 orca:{range:5.9,wind:.63,action:'Orca ram',hint:'Dodge across its path'},
 monsterfish:{range:8,wind:.95,action:'Maw charge',hint:'Dodge'},
 barracuda:{range:7.6,wind:.76,action:'Barracuda lunge',hint:'Dodge across its path'},
 piranha:{range:3.4,wind:.48,action:'Piranha bite',hint:'Leave the circle'}
};
function stalkPrey(enemy,ox,oy,oz,dist,dt){
 const horizontal=Math.hypot(ox,oz)||1;
 const range=enemy.kind==='diver'?6:enemy.kind==='orca'?5:enemy.kind==='octopus'?2.25:3.4;
 const retreat=Math.max(-1,Math.min(1,(horizontal-range)*.66));
 const side=Math.sin(enemy.homeZ+enemy.homeX*2.7)>0?1:-1;
 const sweep=enemy.kind==='octopus'?.28:enemy.kind==='orca'?1:.64;
 const dx=(ox*retreat+oz*side*sweep)/horizontal;
 const dz=(oz*retreat-ox*side*sweep)/horizontal;
 const offset=enemy.kind==='shark'?2.8:enemy.kind==='octopus'?1.1:0;
 const depth=Math.max(bottomAt(enemy.x,enemy.z)+.52,p.y-offset)-enemy.y;
 const speed=enemy.kind==='octopus'?2.35:3.9;
 const vertical=Math.max(-1,Math.min(1,depth));
 move(enemy,dx*speed*dt,dz*speed*dt,.36,vertical*speed*dt);
}
function circlePrey(enemy,ox,oy,oz,dist,dt){
 const horizontal=Math.hypot(ox,oz);
 const phase=enemy.homeX*2.39+enemy.homeZ*.73;
 const nx=horizontal>.01?ox/horizontal:Math.sin(phase),nz=horizontal>.01?oz/horizontal:Math.cos(phase);
 const radius=enemy.kind==='piranha'?2.9:5.1;
 const inward=Math.max(-1,Math.min(1,(dist-radius)*.65));
 const side=enemy.kind==='piranha'?1:Math.sin(phase)<0?-1:1;
 const dx=nx*inward+nz*side,dz=nz*inward-nx*side;
 const stride=dt*(enemy.kind==='piranha'?3.4:3.0)/Math.hypot(dx,dz);
 enemy.angle=Math.atan2(dx,dz);
 move(enemy,dx*stride,dz*stride,.36,Math.max(-1.6,Math.min(1.6,oy+.55*Math.sin(phase)))*dt);
}
function combatImpact(amount=1){
 if(typeof rollImpact==='function'){const rolled=rollImpact(amount);if(rolled!==undefined)return rolled;}
 if(dodge>.20){
  if(!dodgeReward){
   dodgeReward=true;if(perk('counter'))riposte=4;stamina=Math.min(100,stamina+24);attackCooldown=0;
   sparks(p.x,p.y,p.z,'#afedd8',12);tone(450,880,.20);announce('Clean dodge · Stamina recovered',1.5);
  }
  return true;
 }
 return damage('combat',amount);
}
function ridePlume(dt){
 const c=oceanChunks.get(Math.floor(p.x/chunkSize)+','+Math.floor(p.z/chunkSize)),r=c?.colony;
 if(!r||c.habitat!==2)return false;
 const height=p.y-(r.y+r.ry),rad=Math.hypot(p.x-r.x,p.z-r.z);
 if(height<0||height>13||rad>2.5)return false;
 if(!keys.has('KeyC'))move(p,0,0,.52,4.2*(1-rad/2.5)*dt);
 stamina=Math.min(100,stamina+15*dt);
 return true;
}
function recoverOceanFind(f){
 if(oceanHistory.has(f.id))return;
 oceanHistory.add(f.id);oceanFinds=oceanFinds.filter(other=>other!==f);
 if(f.kind==='star'){
  health=Math.min(vitality,health+1);pearls++;playHealAnim(1);announce('Glowstar eaten · +1 health · +1 pearl');
 }else if(f.kind==='salvage'){
  const v=f.variant%3,pearlGain=1+v,xpGain=16+v*6;
  const loot=addOre(0,2+v)+(v>=1?addOre(1):'')+(v===2?addOre(2):'');
  pearls+=pearlGain;gainXP(xpGain);addRep(1,1);
  announce(battleText('Sunken locker','Versunkener Spind')+loot+' · +'+pearlGain+' '+battleText('pearls','Perlen')+' · +'+xpGain+' XP');
 }else if(f.kind==='suit'){
  grantSuit(f.variant);stamina=100;announce(suits[suit].name+' salvage rig equipped · Stamina restored');
 }else{
  const fresh=!relicLog.has(f.variant);relicLog.add(f.variant);
  const [title,line]=relics[f.variant];
  if(fresh&&relicLog.size===relics.length){vitality++;health=vitality;}
  const reward=fresh&&relicLog.size===relics.length?' · Collection complete · +1 max health':'';
  announce(title+' · '+line+reward,9);
  if(typeof musicStinger==='function')musicStinger('discovery');
 }
 sparks(f.x,f.y,f.z,'#f5cc8e',14);tone(390,820,.3);updateHud();saveCampaign();
}
function drawOpenOcean(){
 if(!tutorialActive)drawEscarpments(oceanRocks);
 for(const c of oceanChunks.values()){
  // The prologue keeps only fish and reef plants: no seabed ruins, props or rock masses hang in its calm water.
  if(tutorialActive){drawWildlife(c);continue;}
  drawColony(c);drawWildlife(c);drawDive(c);
  for(const prop of c.props)drawSectorProp(prop);
  for(const st of c.structs||[])drawStruct(st);
  for(const plant of c.plants)if(attends(plant[0],plant[1]+1,plant[2],4,50))reefPlant(...plant);

 }
 for(const f of tutorialActive?[]:oceanFinds){
  const {x,y,z}=f;if(!attends(x,y,z,2,60))continue;
  if(f.kind==='star'){drawStarfish(f);continue;}
  if(f.kind==='salvage'){drawSalvage(f);continue;}
  const iron=['#806858','#475055','#303e40'];
  tower(x,y-1.04,z,.76,.33,iron,8);
  if(near(f,18)){
   for(let k=0;k<6;k++){
    const a=k*TAU/6;
    mesh(x+Math.cos(a)*.62,y-.70,z+Math.sin(a)*.62,.047,.027,.047,['#af9d80'],a,6,surface.metal);
   }
  }
  if(f.kind==='suit'){
   const shell=f.variant==='frost'?['#e8f8ff','#9fd6ee','#5d8fc4']:f.variant==='arc'?['#96c9d8','#557696','#344569']:['#d7a378','#9b6b50','#544642'];
   mesh(x,y,z,.54,.48,.69,shell,0,12,surface.metal);
   for(const side of [-1,1])tower(x+side*.48,y-.46,z,.16,.72,iron,8);
   for(const side of [-1,1]){
    branch([x+side*.25,y+.37,z+.09],[x+side*.42,y+.18,z-.32],.052,.048,'#6e6758',8);
    for(let k=0;k<3;k++)branch([x+side*.45,y+.09,z+.25-k*.15],[x+side*.50,y-.08,z+.20-k*.15],.031,.024,'#414d51',6);
   }
   mesh(x,y+.19,z-.53,.34,.13,.14,['#9eeedb'],0,10,surface.light);
   if(f.variant==='frost')for(let k=0;k<5;k++){const a=k*1.26;branch([x+Math.cos(a)*.3,y+.4,z+Math.sin(a)*.3],[x+Math.cos(a)*.44,y+.95+.1*(k%2),z+Math.sin(a)*.44],.07,.012,'#d9f4ff',6,surface.light);}
  }else if(f.variant===0){
   branch([x-.62,y-.8,z],[x-.62,y+1,z],.09,.08,'#785f49',8);
   branch([x-.62,y+1,z],[x+.1,y+1,z],.08,.07,'#785f49',8);
   tower(x,y+.12,z,.49,.52,['#b89a68','#715c42'],10);
   mesh(x,y+.69,z,.31,.25,.31,iron);mesh(x,y+.05,z,.13,.16,.13,['#c99965']);
  }else if(f.variant===1){
   tower(x,y-.75,z,.15,1.4,iron,8);
   for(const side of [-1,1])mesh(x+side*.4,y+.65,z,.42,.46,.15,['#77a99f','#42665e'],side*.4,10);
  }else lantern(x,y-.38,z,.9,true);
 }
}

const talents={
 hull:{name:'Pressure Hull',description:'+1 maximum health per rank.'},
 force:{name:'Tidal Force',description:'+20% attack damage per rank.'},
 current:{name:'Current Rider',description:'+6% swim speed and +12% stamina recovery per rank.'}
};
const supplies={
 salve:{name:'Kelp Salve',description:'Restore 2 health.',color:'#74dca6'},
 air:{name:'Air Pearl',description:'Restore up to half your air supply.',color:'#87e4ff'},
 force:{name:'Surge Cell',description:'+50% damage for 30 seconds.',color:'#ffc47c',seconds:30},
 current:{name:'Current Capsule',description:'+25% swim speed and +50% stamina recovery for 30 seconds.',color:'#89b6ff',seconds:30}
};
const levelThresholds=[0,24,58,102,156,218,288,366,452,546,...Array.from({length:30},(_,i)=>546+(i+1)*78+Math.round(i*(i+1)*.8))];
let xp=0,ranks,inventory,openedCaches,powerUps;
const cacheLayouts=[
 [[3.2,1.55,3.8],[-5,1.55,13],[5,4.2,27],[-7,1.6,48],[5,2.2,70]],
 ...chapters.map(c=>[[-4,2,c.start+9],[5,1.4,c.start+18],
  ...c.tasks.map((t,i)=>[-Math.sign(t.x)*(5+i),Math.max(1.7,t.y+1.6),t.z+5])])
];
const supplyCaches=cacheLayouts.flatMap((sites,sector)=>sites.map(([x,y,z],i)=>({
 id:'supply/'+sector+'/'+i,x,y,z,sector,kind:Object.keys(supplies)[(sector+i)%4],
 pearls:2+Math.floor(sector/2)+(i===4?2:0),xp:i===4?12:8
})));
function level(){
 let n=1;while(n<levelThresholds.length&&xp>=levelThresholds[n])n++;
 return n;
}
// Points paid by a level: one per level gained, plus one extra at levels 20 and 30, so level 40 pays the 41
// the whole tree costs (9 core + 32 path). Derived from the level only, so every old save gains at most two points.
const bonusPointLevels=[20,30];
function levelPoints(lv){return Math.max(0,lv-1)+bonusPointLevels.filter(n=>lv>=n).length;}
function skillPoints(){return levelPoints(level())+(typeof unlockBonus==='function'?unlockBonus():0)-pathSpent()-Object.values(ranks).reduce((sum,rank)=>sum+rank,0);}
const xpNotices=[];
function gainXP(amount){
 noteVoyage();
 const before=level(),previous=xp;
 xp=Math.min(levelThresholds.at(-1),xp+amount);
 if(xp>previous){
  xpNotices.unshift({amount:xp-previous,age:0});
  if(xpNotices.length>4)xpNotices.pop();
 }
 if(level()>before){
  const lifted=level()-before;vitality+=lifted;health=Math.min(vitality,health+lifted);
  if(typeof retuneGap==='function')retuneGap();
  tone(480,970,.42);
  announce('Level '+level()+' · +'+(level()-before)+' max health · '+skillPoints()+' skill point'+(skillPoints()===1?'':'s')+' to spend · Press I',5);
  if(typeof musicStinger==='function')musicStinger('levelup');
  return true;
 }
 return false;
}
function updateRank(){
 const next=levelThresholds[level()],start=levelThresholds[level()-1];
 byId('xpTrack').firstElementChild.style.width=(next?100*(xp-start)/(next-start):100)+'%';
 uiText(byId('rankLine'),'Lv '+level()+' · '+(next?xp+' / '+next+' XP':'Max level'));
 uiText(byId('packLabel'),'Pack');byId('packToggle').classList.toggle('points',skillPoints()>0)
}
let selectedSlot={container:'supplies',key:'salve'},packTab='supplies';
const packTabs=['supplies','gear','skills'];
const talentGlyphs={hull:'hull',force:'tidalForce',current:'waves'};
function packSuits(){
 const owned=typeof ownedSuits==='function'?ownedSuits():['tide'];
 return Object.keys(suits).filter(key=>owned.includes(key));
}
// What each slot grid shows. Everything is derived here so the markup and the
// inspector always agree.
function packEntries(container){
 if(container==='supplies')return Object.entries(supplies).map(([key,item])=>({key,item,glyph:key,count:'×'+inventory[key],empty:!inventory[key],color:item.color}));
 if(container==='talents')return Object.entries(talents).map(([key,item])=>({key,item,glyph:talentGlyphs[key],count:ranks[key]+'/3',empty:false,color:'#ebce98'}));
 return packSuits().map(key=>({key,item:{name:suits[key].name,description:(suits[key].power||'')+(typeof suitBlurb==='function'?suitBlurb(key):'')+(suit===key?' · Equipped':'')},glyph:key,count:suit===key?'●':'',empty:false,color:suits[key].color||'#ebce98'}));
}
function packSlotsHTML(container){
 return packEntries(container).map(e=>{
  const pressed=selectedSlot.container===container&&selectedSlot.key===e.key;
  return '<button type="button" class="item-slot'+(e.empty?' empty-slot':'')+'" data-container="'+container+'" data-item="'+e.key+'" aria-pressed="'+pressed+'" title="'+localize(e.item.name)+' · '+localize(e.item.description).replace(/"/g,'')+'" style="--tint:'+e.color+'">'+
   '<span class="slot-glyph">'+svgGlyph(e.glyph)+'</span><span class="stack-count">'+e.count+'</span><span class="slot-name">'+localize(e.item.name)+'</span></button>';
 }).join('');
}
function setPackTab(tab){
 if(!packTabs.includes(tab))tab='supplies';
 packTab=tab;
 packTabs.forEach(name=>{
  const button=byId('tab'+name[0].toUpperCase()+name.slice(1)),panel=byId('panel'+name[0].toUpperCase()+name.slice(1));
  button.setAttribute('aria-selected',String(name===tab));button.tabIndex=name===tab?0:-1;panel.hidden=name!==tab;
 });
 if(tab==='skills'&&typeof renderSkills==='function'){skillRebuildAsk=false;renderSkills();}
 byId('packBody').dataset.tab=tab;
 const inTab=tab==='supplies'?['supplies']:tab==='gear'?['suits']:[];
 if(inTab.length&&!inTab.includes(selectedSlot.container)){
  const first=packEntries(inTab[0])[0];
  if(first)selectedSlot={container:inTab[0],key:first.key};
 }
 markSlots();inspectItem();
}
function markSlots(){
 for(const slot of byId('pack').querySelectorAll('.item-slot'))slot.setAttribute('aria-pressed',String(slot.dataset.container===selectedSlot.container&&slot.dataset.item===selectedSlot.key));
}
function packRows(){
 byId('gearLinks').hidden=!!choir;
 uiText(byId('tabSkills'),'Skills'+(skillPoints()?' · '+skillPoints():''));
 const next=levelThresholds[level()],start=levelThresholds[level()-1],points=skillPoints();
 uiText(byId('packSummary'),'Level '+level()+' · '+(next?xp+' / '+next+' XP':'Max level')+' · '+points+' skill point'+(points===1?'':'s'));
 byId('packXpFill').style.width=(next?100*(xp-start)/(next-start):100)+'%';
 uiText(byId('packPearls'),pearls+' pearls');
 byId('packOre').innerHTML=(typeof ores!=='undefined'&&forge?.stock?ores:[]).map((name,i)=>'<span class="chip" style="color:'+mineralColors[i]+'"><i></i>'+localize(name)+' '+forge.stock[i]+'</span>').join('');
 for(const container of ['supplies','suits','talents'])byId(container==='suits'?'suitSlots':container).innerHTML=packSlotsHTML(container);
 setPackTab(packTab);
}
const packEntryOf=(container,key)=>packEntries(container).find(e=>e.key===key);
function inspectItem(){
 if(!packEntryOf(selectedSlot.container,selectedSlot.key))selectedSlot={container:'supplies',key:'salve'};
 const {container,key}=selectedSlot,talent=container==='talents',suitSlot=container==='suits',entry=packEntryOf(container,key),item=entry.item;
 uiText(byId('itemName'),item.name);uiText(byId('itemDescription'),item.description);
 byId('itemGlyph').innerHTML=svgGlyph(entry.glyph);byId('itemGlyph').style.color=entry.color;
 const verb=suitSlot?(suit===key?'Worn':'Put on'):talent?'Upgrade':'Use';
 const action=byId('itemAction');uiText(action,verb);uiLabel(action,verb+' '+item.name);
 action.disabled=suitSlot?suit===key:talent?skillPoints()<=0||ranks[key]>=3:!canUseSupply(key);
 action.onclick=()=>{
  if(suitSlot){
   if(suit===key||typeof cycleSuit!=='function')return;
   for(let i=0;i<8&&suit!==key;i++)cycleSuit();
  }else if(talent){
   if(!upgradeTalent(key))return;
   noteVoyage("upgrades");
  }else{
   if(!canUseSupply(key))return;
   inventory[key]--;
   if(key==='salve'){health=Math.min(vitality,health+4);playHealAnim(4);if(typeof curePoison==='function')curePoison();}
   if(key==='air'){breath=Math.min(1,breath+.5);breathDamage=0;breathWarning=showAirReserve();}
   if(item.seconds)powerUps[key]=item.seconds;
  }
  updateHud();updatePowers(0);saveCampaign();packRows();
  byId(container==='suits'?'suitSlots':container).querySelector('[data-item="'+key+'"]')?.focus();
 };
}
// Permanent core upgrade: one point per rank, three ranks.
function upgradeTalent(key){
 if(!talents[key]||skillPoints()<=0||ranks[key]>=3)return false;
 ranks[key]++;if(key==='hull'){vitality++;health++;}
 return true;
}
// Arrow keys move focus across a set of controls laid out on screen.
function nearestInDirection(points,from,[dx,dy]){
 let best=-1,score=Infinity;
 points.forEach((q,i)=>{
  if(i===from)return;
  const vx=q.x-points[from].x,vy=q.y-points[from].y,along=vx*dx+vy*dy,across=Math.abs(vx*dy-vy*dx);
  if(along<=2)return;
  const s=along+2*across;
  if(s<score){score=s;best=i}
 });
 return best;
}
function arrowNavigate(event,nodes){
 const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
 if(!dir)return false;
 const list=[...nodes],from=list.indexOf(document.activeElement);
 if(from<0)return false;
 const points=list.map(node=>{const r=node.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}});
 const to=nearestInDirection(points,from,dir);
 if(to<0)return false;
 event.preventDefault();list[to].focus();return true;
}
function canUseSupply(key){
 return inventory[key]>0&&(key==='salve'?health<vitality||(typeof poisoned==='function'&&poisoned()):key==='air'?breath<.99:!powerUps[key]);
}
function openPack(){
 if(mode!=='play'||byId('pack').open)return;
 keys.clear();releaseHelm();setHelmTools(false);cancelFire();packRows();byId('pack').showModal();
 const pack=byId('pack');(pack.querySelector('.pack-panels>section:not([hidden]) .item-slot[aria-pressed="true"]')||pack.querySelector('[role="tab"][aria-selected="true"]'))?.focus();
}
byId('packToggle').onclick=openPack;
byId('reserveAir').onclick=()=>{
 if(!canUseSupply('air'))return;
 selectedSlot={container:'supplies',key:'air'};packTab='supplies';openPack();
};
function showAirReserve(){
 const surfaced=p.y>=seaLevel-.9,low=!surfaced&&breath<.25;
 const air=byId('airLine'),button=byId('reserveAir');
 byId('airDanger').hidden=mode!=='play'||surfaced||breath>0;
 const seconds=Math.ceil(breath*airCapacitySeconds()),percent=Math.round(breath*100)+'%';
 const rate=(1+ranks.current*.06)*(powerUps.current>0?1.25:1);
 const climb=Math.max(0,12-p.y)/(suitTrait('swim')*rate)+Math.max(0,seaLevel-.9-Math.max(12,p.y))/(25*rate);
 const urgent=low&&seconds<Math.max(15,climb+8);
 const clock=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 uiText(air,surfaced&&breath<.995?'Refilling air · '+percent:urgent?'Surface now · '+clock:low?'Air '+percent+' · '+clock:'Air '+percent);
 air.style.color=urgent?'#ffac95':low?'#ead094':'#d7c7ae';
 const dial=byId('airDial'),reading=Math.round(breath*100);
 const instrument=byId('instrument'),status=urgent?'red':low?'amber':'normal';
 if(instrument.dataset.warning!==status)instrument.dataset.warning=status;
 if(dial.dataset.reading!==String(reading)){
  dial.dataset.reading=String(reading);
  byId('airNumber').textContent=reading+'%';
  byId('airArc').setAttribute('stroke-dasharray',(.75*reading)+' 100');
  dial.style.cssText='--needle:'+(-127+reading*2.54)+'deg;--arc:'+(reading*2.54)+'deg';
 }
 dial.dataset.warning=urgent?'red':low?'amber':'normal';
 button.hidden=!low||!canUseSupply('air');
 if(!button.hidden){uiText(button,'Air Pearl ×'+inventory.air);uiLabel(button,'Inspect Air Pearl');}
 return urgent?2:low?1:0;
}
byId('pack').addEventListener('keydown',event=>{
 if(event.code==='KeyI'){event.preventDefault();byId('pack').close();return}
 const pack=byId('pack');
 if(event.target?.dataset?.tab!==undefined){
  if(event.key==='ArrowDown'){const first=pack.querySelector(packTab==='skills'?'[data-skill][aria-pressed="true"]':'.pack-panels>section:not([hidden]) button');if(first){event.preventDefault();first.focus()}}
  else if(arrowNavigate(event,pack.querySelectorAll('[role=tab]')))setPackTab(document.activeElement.dataset.tab);
 }
 else if(event.target?.closest?.('#skillTree'))arrowNavigate(event,pack.querySelectorAll('#skillTree [data-skill]'));
 else arrowNavigate(event,pack.querySelectorAll('.pack-panels>section:not([hidden]) .item-slot'));
});
byId('pack').addEventListener('click',event=>{
 // Only the tab buttons switch tabs: #packBody also carries data-tab (for CSS), and matching it re-rendered the panel under every click inside it.
 const tab=event.target.closest?.('[role=tab]');
 if(tab){setPackTab(tab.dataset.tab);return}
 const slot=event.target.closest?.('.item-slot');
 if(slot){selectedSlot={container:slot.dataset.container,key:slot.dataset.item};markSlots();inspectItem()}
});
byId('packJournal').onclick=()=>{byId('pack').close();openJournal()};
function updatePowers(dt){
 for(const key of Object.keys(powerUps))powerUps[key]=Math.max(0,powerUps[key]-dt);
 const status=Object.keys(powerUps).filter(key=>powerUps[key]>0)
  .map(key=>supplies[key].name+' '+Math.ceil(powerUps[key])+'s').join(' · ');
 const line=byId('powerLine');
 line.hidden=!status;
 if(originalUi.get(line)!==status)uiText(line,status);
}
function nearbyCache(){
 return supplyCaches.find(c=>c.sector<=unlockedSector()+1&&!openedCaches.has(c.id)&&near(c,2.05));
}
function openCache(){
 const cache=nearbyCache();
 if(!cache)return;
 openedCaches.add(cache.id);playFoley('crate',cache,.23);
 inventory[cache.kind]++;
 pearls+=cache.pearls;
 sparks(cache.x,cache.y,cache.z,supplies[cache.kind].color,9);
 const reward=supplies[cache.kind].name+' recovered · +'+cache.pearls+' pearls'+addOre(0,2);
 const leveledUp=gainXP(cache.xp);
 announce(reward+(leveledUp?' · Level '+level()+' · Skill point ready':''),leveledUp?6:3);
 updateHud();saveCampaign();
}
function drawSupplyCaches(){
 for(const cache of supplyCaches){
  const {x,y,z,kind,sector}=cache;
  if(sector>unlockedSector()+1||!attends(x,y,z,1.25,43))continue;
  const opened=openedCaches.has(cache.id),color=supplies[kind].color;
  const paint=['#315b68','#204753','#467782'];
  box(x,y-.51,z,1.24,.52,.86,paint);
  box(x,y+(opened?.19:0),z+(opened?.32:0),1.31,.15,opened?.18:.91,paint);
  for(const side of [-1,1]){
   box(x+side*.49,y-.51,z,.13,.67,.91,['#567e86','#355663','#6c959c']);
  }
  if(opened)continue;
  mesh(x,y+.045,z-.47,.12,.08,.046,[color],0,10,surface.light);
  mesh(x,y-.08,z+.47,.12,.08,.046,[color],0,10,surface.light);
  if(near(cache,8))label(x,y+.52,z,'Supply crate');
 }
}
