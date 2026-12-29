'use strict';
// =============================================================================
//  SFX WORLD DRIVER: turns the state of the game world into a layered, dynamic soundscape.
//  (Sound definitions live in sfx-world.js; the engine in sfx.js.)  Entry point: updateWorldSound(dt), called from
//  oceanVoices() every frame; it does its work about ten times a second.
//
//   1. SENSE      depth bands, biome, ecology zone, habitat, time of day, city, tunnel, tutorial, coast, current, cover.
//                 Every quantity is eased (so the soundscape never jumps) in the state object `ws.s`.
//   2. BEDS       wsBedTargets(s) -> target volume of each of the 19 stereo loops. Targets are eased with a time constant
//                 of 1.4 s (0.3 s for the above/below water swap, so a splash crossfades in about 0.6 s) and the sum is
//                 capped so the beds never pile up into mud.
//   3. EMITTERS   every ~0.2 s the world is scanned for sound sources (vents, lava, calderas, lanterns, lighthouse, kelp,
//                 hulls, arches, cities, pumps, docks, buoys, tide pools, shores, whales, schools, jellies, mussels, ships ...).
//                 At most 4 of a kind and 12 in all are kept (nearest first, by distance relative to range); each is kept alive
//                 with sfxEmit() and faded in and out by an envelope so a cap change never pops.
//   4. EVENTS     rare one-shots (far whale, ship horn, gull, distant boom, ice crack, hull groan, school pass, fish jump,
//                 sonar, plankton, shrimp, tunnel drips ...) on a Poisson clock, weighted by region and time of day, with a
//                 per-sound cooldown and a global limiter (min gap, max per window).
//   5. SPECIAL    whale song scheduler, lighthouse bell / foghorn, caldera quake + ducking, pressure creak on fast descents,
//                 shell ticks, reverb zone hints.
//  Never throws: a fault is counted in ws.errors and the soundscape just skips that tick.
// =============================================================================
const wsC=(v,a,b)=>v<a?a:v>b?b:v;
const wsS=(a,b,x)=>{const t=wsC((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const WS_STEP=.1,WS_SCAN=.2,WS_MAX_EMIT=12,WS_BED_CAP=2.2;
const wsBedNames=['bedSunlit','bedTwilight','bedAbyss','bedTrench','bedTurtle','bedKelp','bedShark','bedPlankton','bedHunting','bedWreck','bedGlass','bedEmber',
 'bedAirSea','bedHarbour','bedCity','bedTunnel','bedTutorial','bedCurrent','bedRustle'];
// Time constant (s) of each bed's volume easing, and a trim.
const wsBedTau={bedAirSea:.3,bedHarbour:.5,bedTunnel:.8,bedCurrent:.7,bedRustle:.4,bedSunlit:.9};
const wsBedTrim={bedSunlit:.95,bedTwilight:.95,bedAbyss:1,bedTrench:1,bedTurtle:.9,bedKelp:.9,bedShark:.9,bedPlankton:.75,bedHunting:.9,bedWreck:.9,bedGlass:.65,bedEmber:1,
 bedAirSea:1,bedHarbour:.9,bedCity:1,bedTunnel:1,bedTutorial:.95,bedCurrent:1,bedRustle:.9};
const wsCaps={vent:4,lava:3,caldera:2,lamp:3,lighthouse:1,glow:2,kelp:3,hull:3,tone:3,city:2,pump:3,dock:2,buoy:2,flot:2,pool:2,surf:2,whale:3,school:3,jelly:3,zap:2,mussel:4,ship:2,turtle:1,lumen:1,veg:3};
// Which structure kind makes which sound.
const wsStructSound={
 vent:{type:'vent',name:'ventPlume',range:70,vol:1,at:1},
 glow:{type:'glow',name:'glowShimmer',range:42,vol:.9,at:.4},
 kelp:{type:'kelp',name:'kelpSway',range:48,vol:1,at:.4},
 wreck:{type:'hull',name:'hullDrone',range:55,vol:1,at:.5},
 sub:{type:'hull',name:'hullDrone',range:50,vol:.9,at:.5},
 pipe:{type:'hull',name:'hullDrone',range:34,vol:.6,at:0,rate:.8},
 spire:{type:'tone',name:'windTone',range:46,vol:.75,at:.5,flow:1},
 arch:{type:'tone',name:'windTone',range:50,vol:1,at:.9,flow:1,rate:1.1},
 bones:{type:'tone',name:'windTone',range:34,vol:.45,at:.5,flow:1,rate:.6}
};
const ws={
 last:-1,acc:0,scanAcc:0,errors:0,
 s:{under:1,depth:0,sun:0,twi:0,deepW:0,trenchW:0,near:0,bw:{turtle:0,kelp:0,shark:0,trench:0},zw:[0,0,0,0,0],hab1:0,hab2:0,night:0,city:0,tunnel:0,tut:0,coast:0,dock:0,
  above:0,cur:0,curSpeed:0,cover:0,swim:0,open:0,biome:'mixed',zone:0,lumen:0},
 vol:{},on:new Set(),cand:[],pick:[],ev:new Map(),
 evNext:0,evLast:new Map(),evTimes:[],whaleNext:0,tickNext:0,calderaN:new Map(),calderaQ:new Map(),
 prevY:null,creakAt:0,lhBell:new Map(),lhHorn:0,zoneHint:undefined,stopped:true,
 stats:{beds:0,emitters:0,events:0,scans:0,dropped:0},
 pose:{},cv:{x:0,y:0,z:0,speed:0},tmp:{x:0,y:0,z:0}
};
// ---- helpers ------------------------------------------------------------------------------------------------
function wsHas(name){return typeof sfxHas==='function'&&sfxHas(name)}
// Current speed (0..~3 units/s) -> whoosh volume: silent in still water, full in a channel.
function wsCurrentGain(speed){return wsC((speed-.25)/2.1,0,1)**1.35*.95}
function wsNow(){return typeof time==='number'?time:0}
function wsSea(){return typeof seaLevel==='number'?seaLevel:100}
// ---- 1. sense ----------------------------------------------------------------------------------------------------
function wsSense(dt){
 const s=ws.s,k=t=>1-Math.exp(-dt/t),sea=wsSea();
 const camY=typeof cam!=='undefined'&&cam?cam.y:p.y;
 const under=camY<sea?1:0;
 s.under+=(under-s.under)*k(.2);if(Math.abs(s.under-under)<.01)s.under=under;
 s.above=1-s.under;
 s.depth=Math.max(0,sea-p.y);
 s.sun=1-wsS(9,22,s.depth);
 s.twi=wsS(7,20,s.depth)*(1-wsS(44,62,s.depth));
 s.deepW=wsS(44,64,s.depth);
 s.near=1-wsS(2,16,s.depth);
 const open=typeof offshore==='function'&&offshore(p.x,p.z)>0;
 s.open=open?1:0;
 const biome=open&&typeof biomeAt==='function'?biomeAt(p.x,p.z):'mixed';
 s.biome=biome;
 for(const id of ['turtle','kelp','shark','trench'])s.bw[id]+=((biome===id?1:0)-s.bw[id])*k(2.4);
 s.trenchW=wsC(s.bw.trench*wsS(34,66,s.depth),0,1);
 const zone=open&&typeof offshore==='function'&&offshore(p.x,p.z)>10&&typeof oceanZone==='function'?oceanZone(p.x,p.z):0;
 s.zone=zone;
 for(let z=1;z<=4;z++)s.zw[z]+=((zone===z?1:0)-s.zw[z])*k(2.6);
 const hab=open&&typeof habitatAt==='function'?habitatAt(p.x,p.z):-1;
 s.hab1+=((hab===1?1:0)-s.hab1)*k(3);s.hab2+=((hab===2?1:0)-s.hab2)*k(3);
 let night=0;
 if(typeof lxNight==='function')night=lxNight();else if(typeof daylight==='function')night=1-wsS(.1,.45,daylight());
 s.night+=(night-s.night)*k(4);
 // the city: nearest pump or city centre, as the old soundscape did, plus a floor for the Lowmarket district itself
 let cd=1e9;
 if(typeof nearbyCities!=='undefined')for(const c of nearbyCities){const d=Math.hypot(p.x-c.x,p.z-c.z,(p.y-c.y)*.5);if(d<cd)cd=d}
 if(!open&&typeof p!=='undefined'&&Math.abs(p.x)<28&&p.z>=-7&&p.z<=500){
  const dz=Math.round(p.z/18)*18;cd=Math.min(cd,Math.hypot(p.x-(p.x<0?-14:14),p.y-3,p.z-dz));
 }
 let cityW=wsC(1-cd/56,0,1);
 if(!open)cityW=Math.max(cityW,.4);
 s.city+=(cityW-s.city)*k(.9);
 const inside=typeof tnState!=='undefined'&&tnState&&tnState.inside&&!(typeof tutorialActive!=='undefined'&&tutorialActive)?1:0;
 s.tunnel+=(inside-s.tunnel)*k(.7);
 const tut=typeof tutorialActive!=='undefined'&&tutorialActive?1:0;
 s.tut+=(tut-s.tut)*k(.8);
 // shore: distance to the nearest island's edge
 let coastD=1e9;
 if(typeof visibleIslands!=='undefined')for(const isle of visibleIslands){
  const d=Math.hypot(p.x-isle.x,p.z-isle.z)-Math.max(isle.rx||12,isle.rz||12);if(d<coastD)coastD=d;
 }
 s.coast+=((1-wsS(8,150,Math.max(0,coastD)))-s.coast)*k(1.2);
 let dockD=1e9;
 if(typeof nearbyCities!=='undefined')for(const c of nearbyCities){const d=Math.hypot(p.x-c.x,p.z-c.z);if(d<dockD)dockD=d}
 s.dock+=((1-wsS(25,85,dockD))-s.dock)*k(1.2);
 // the current at Sola
 let speed=0;
 if(under&&typeof currentAt==='function'&&!tut){const c=currentAt(p.x,p.y,p.z,ws.cv);speed=c.speed||0}
 s.curSpeed+=(speed-s.curSpeed)*k(.5);
 s.cover+=((typeof cvState!=='undefined'&&cvState?cvState.now:0)-s.cover)*k(.4);
 s.swim=typeof swimSpeed==='number'?swimSpeed:0;
 s.lumen=typeof suit!=='undefined'&&suit==='lumen'?1:0;
 return s;
}
// ---- 2. beds -------------------------------------------------------------------------------------------------------
function wsBedTargets(s,out){
 out=out||{};
 const u=s.under,a=1-u,tut=s.tut,nt=1-tut,tn=s.tunnel,wet=u*(1-tn),d=s.depth,city=s.city;
 const trenchW=s.trenchW,deepW=s.deepW;
 out.bedSunlit=u*s.sun*(1-tn)*nt*(1-.5*city);
 out.bedTwilight=wet*s.twi*nt;
 out.bedAbyss=wet*deepW*(1-trenchW)*(1-.65*city)*nt;
 out.bedTrench=wet*trenchW*nt;
 out.bedTurtle=wet*s.bw.turtle*(1-wsS(46,70,d))*nt;
 out.bedKelp=wet*Math.max(s.bw.kelp*.8,s.zw[2])*nt;
 out.bedShark=wet*s.bw.shark*nt;
 out.bedPlankton=wet*s.night*(1-wsS(26,50,d))*nt*.9;
 out.bedHunting=wet*s.zw[1]*nt;
 out.bedWreck=wet*s.zw[3]*nt;
 out.bedGlass=wet*s.hab1*.6*wsS(8,22,d)*(1-s.zw[4])*nt;
 out.bedEmber=wet*Math.max(s.zw[4],s.hab2*.75)*nt;
 out.bedAirSea=a*(1-.3*s.dock)*(.7+.3*s.coast);
 out.bedHarbour=a*s.dock;
 out.bedCity=u*city*(1-tn)*nt;
 out.bedTunnel=u*tn;
 out.bedTutorial=tut*(.3+.7*u);
 out.bedCurrent=wet*wsCurrentGain(s.curSpeed)*nt;
 out.bedRustle=wet*s.cover*(.3+.7*wsC(s.swim/8,0,1))*nt;
 let sum=0;
 for(const n of wsBedNames){out[n]=Math.max(0,out[n]||0);sum+=out[n]}
 if(sum>WS_BED_CAP){const k=WS_BED_CAP/sum;for(const n of wsBedNames)out[n]*=k}
 return out;
}
function wsStepBeds(dt){
 const target=wsBedTargets(ws.s,ws.tmpBeds||(ws.tmpBeds={}));
 let live=0;
 for(const name of wsBedNames){
  const tau=wsBedTau[name]||1.4,v0=ws.vol[name]||0,t=target[name]*(wsBedTrim[name]||1);
  const v=v0+(t-v0)*(1-Math.exp(-dt/tau));
  ws.vol[name]=v<.002&&t<.002?0:v;
  const id='wsb:'+name;
  if(ws.vol[name]>.004){
   if(typeof sfxEmit==='function')sfxEmit(id,name,null,{vol:ws.vol[name],fade:1.2});
   ws.on.add(name);live++;
  }else if(ws.on.has(name)){
   ws.on.delete(name);
   if(typeof sfxStop==='function')sfxStop(id,1.2);
  }
 }
 ws.stats.beds=live;
}
// ---- 3. emitters --------------------------------------------------------------------------------------------------
function wsCand(type,id,name,x,y,z,vol,range,rate){
 ws.cand.push({type,id,name,x,y,z,vol,range,rate:rate||1,d:Math.hypot(x-p.x,y-p.y,z-p.z)});
}
function wsScan(){
 const c=ws.cand;c.length=0;ws.stats.scans++;
 const px=p.x,py=p.y,pz=p.z,sea=wsSea(),s=ws.s,open=s.open>0;
 const flow=.5+.5*wsC(s.curSpeed/1.2,0,1);
 // seabed structures of the streamed chunks
 if(typeof oceanChunks!=='undefined'&&oceanChunks&&oceanChunks.size){
  const cs=typeof chunkSize==='number'?chunkSize:32,cx=Math.floor(px/cs),cz=Math.floor(pz/cs);
  for(let i=cx-3;i<=cx+3;i++)for(let j=cz-3;j<=cz+3;j++){
   const ch=oceanChunks.get(i+','+j);
   if(!ch||!ch.structs)continue;
   for(const st of ch.structs){
    const def=wsStructSound[st.k];
    if(!def)continue;
    const dx=st.x-px,dz=st.z-pz;
    if(dx*dx+dz*dz>def.range*def.range)continue;
    const h=st.h||(st.k==='wreck'?3:2);
    wsCand(def.type,'st/'+Math.round(st.x)+','+Math.round(st.z),def.name,st.x,st.y+h*def.at,st.z,def.vol*(def.flow?flow:1),def.range,def.rate);
    if((st.k==='wreck'||st.k==='sub'||st.k==='arch')&&typeof lxStructLampList==='function')
     for(const l of lxStructLampList(st))wsCand('lamp','lamp/'+l.id,'lanternBuzz',l.x,l.y+2.2*(l.s||1),l.z,.8,22);
   }
  }
 }
 // lanterns and lava rocks of the hashed light layer
 if(typeof lxCellInfo==='function'&&typeof lxCell==='number'){
  const gx0=Math.floor(px/lxCell),gz0=Math.floor(pz/lxCell);
  for(let gx=gx0-1;gx<=gx0+1;gx++)for(let gz=gz0-1;gz<=gz0+1;gz++){
   const info=lxCellInfo(gx,gz);
   for(const l of info.lamps)wsCand('lamp','lamp/'+l.id,'lanternBuzz',l.x,l.y+2.2*(l.s||1),l.z,.8,22);
   for(const r of info.lavas)wsCand('lava','lava/'+r.id,'lavaSizzle',r.x,r.top,r.z,1,55);
  }
 }
 // calderas
 if(typeof calderasNear==='function'&&open){
  for(const cal of calderasNear(px,pz,175)){
   let v=.85;
   if(typeof calderaTelegraph==='function')v+=.7*calderaTelegraph(cal);
   if(typeof calderaErupting==='function'&&calderaErupting(cal))v+=.9;
   wsCand('caldera','cal/'+cal.id,'calderaRumble',cal.x,cal.top,cal.z,v,175);
  }
 }
 // cities: machinery hum, moored buoys, harbourmaster's dock, street lamps
 if(typeof nearbyCities!=='undefined')for(const city of nearbyCities){
  if(Math.hypot(px-city.x,pz-city.z)>140)continue;
  wsCand('city','city/'+city.id,'cityHum',city.x,city.y+4,city.z,1,75);
  for(const site of city.sites||[]){
   if(site.role==='berth')wsCand('buoy','berth/'+site.id,'buoyBell',site.x,site.y,site.z,.7,70);
   else if(site.role==='keeper')wsCand('dock','dock/'+site.id,'dockCreak',site.x,site.y,site.z,.9,36);
  }
  if(typeof lxCityLampList==='function'&&Math.hypot(px-city.x,pz-city.z)<60)for(const l of lxCityLampList(city))wsCand('lamp','lamp/'+l.id,'lanternBuzz',l.x,l.y+2.2*(l.s||1),l.z,.7,20);
 }
 // the Lowmarket district: pumps along the spine, the story vents
 if(!open){
  if(Math.abs(px)<60&&pz>=-30&&pz<=520){
   const z0=Math.round(pz/18)*18;
   for(const side of [-1,1])for(let q=-1;q<=1;q++)wsCand('pump','pump/'+side+'/'+(z0+q*18),'pumpThrum',side*14,3.5,z0+q*18,.8,60);
  }
  if(typeof vents!=='undefined')for(const v of vents)if(Math.abs(v.z-pz)<80)wsCand('vent','dv/'+v.x+','+v.z,'ventPlume',v.x,(v.y||0)+.8,v.z,.8,60);
 }
 // whales: the swimming body of each nearby adult
 if(typeof gnPlayerList==='function'&&typeof gnPose==='function'&&open){
  const t=wsNow();
  for(const wc of gnPlayerList())for(let mi=0;mi<wc.members.length;mi++){
   const o=gnPose(wc,mi,t,ws.pose);
   const reach=Math.min(150,55+(o.L||10)*4);
   if(Math.abs(o.x-px)>reach||Math.abs(o.z-pz)>reach)continue;
   wsCand('whale','wh/'+wc.id+'/'+mi,'whaleSwim',o.x,o.y,o.z,wsC(.4+(o.L||10)/28,.4,1),reach);
  }
 }
 // fish schools
 if(typeof shoalList==='function')for(const sc of shoalList())
  wsCand('school','sh/'+sc.id,sc.kind==='tuna'?'schoolSwish':'swordSwish',sc.x,sc.y,sc.z,wsC(.4+(sc.n||20)/90,.4,1),sc.kind==='tuna'?50:44);
 // jellyfish (electric when close)
 if(typeof jellyCell==='function'&&typeof jellyPose==='function'&&open&&s.depth>10){
  const cell=34,gx0=Math.floor(px/cell),gz0=Math.floor(pz/cell);
  for(let gx=gx0-1;gx<=gx0+1;gx++)for(let gz=gz0-1;gz<=gz0+1;gz++){
   const jc=jellyCell(gx,gz,cell);
   if(!jc)continue;
   const count=jc.count;
   for(let j=0;j<count;j++){
    if(typeof jellyId==='function'&&typeof oceanHistory!=='undefined'&&oceanHistory.has(jellyId(gx,gz,j)))continue;
    const o=jellyPose(jc,j,wsNow(),ws.pose);
    const d=Math.hypot(o.x-px,o.y-py,o.z-pz);
    if(d>32)continue;
    wsCand('jelly','jf/'+gx+'/'+gz+'/'+j,'jellyPulse',o.x,o.y,o.z,wsC(.5+o.size*.3,.5,1),32);
    if(d<10)wsCand('zap','jz/'+gx+'/'+gz+'/'+j,'jellyCrackle',o.x,o.y,o.z,wsC(1-d/10,.15,1),14);
   }
  }
 }
 // mussels: open shells release a stream of oxygen bubbles
 if(typeof gnShellsNear==='function'&&typeof gnIsOpen==='function'&&open){
  const shells=gnShellsNear(px,pz,45,[]);
  for(const sh of shells)if(gnIsOpen(sh))wsCand('mussel','mu/'+sh.id,'bubbleStream',sh.x,sh.bed+sh.size*.5,sh.z,sh.big?1:.8,28);
 }
 // vegetation: meadows and coral gardens
 if(typeof cvPatchAt==='function'&&typeof cvCell==='number'&&open){
  const gx0=Math.floor(px/cvCell),gz0=Math.floor(pz/cvCell);
  for(let gx=gx0-1;gx<=gx0+1;gx++)for(let gz=gz0-1;gz<=gz0+1;gz++){
   const pt=cvPatchAt(gx,gz);
   if(!pt)continue;
   wsCand('veg','veg/'+gx+','+gz,pt.coral?'glowShimmer':'kelpSway',pt.x,pt.y+pt.h*.5,pt.z,pt.coral?.45:.7,pt.r+28,pt.coral?.8:1);
  }
 }
 // surface things (only when within reach of the surface)
 if(py>sea-70){
  if(typeof sfBuoyAt==='function'){
   const gx0=Math.floor(px/130),gz0=Math.floor(pz/130);
   for(let gx=gx0-1;gx<=gx0+1;gx++)for(let gz=gz0-1;gz<=gz0+1;gz++){const b=sfBuoyAt(gx,gz);if(b)wsCand('buoy','sb/'+b.id,'buoyBell',b.bx,sea+.6,b.bz,.9,95)}
  }
  if(typeof sfFlotAt==='function'&&typeof sfFlotPose==='function'&&py>sea-40){
   const gx0=Math.floor(px/40),gz0=Math.floor(pz/40);
   for(let gx=gx0-1;gx<=gx0+1;gx++)for(let gz=gz0-1;gz<=gz0+1;gz++){
    const f=sfFlotAt(gx,gz);
    if(!f||(f.id&&typeof oceanHistory!=='undefined'&&oceanHistory.has(f.id)))continue;
    const o=sfFlotPose(f,wsNow(),ws.pose);
    wsCand('flot','fl/'+gx+','+gz,'flotsamSlosh',o.x,o.y,o.z,.8,32);
   }
  }
  if(typeof sfPools==='function'&&py>sea-40)for(const pool of sfPools())wsCand('pool','pl/'+pool.id,'tidePool',pool.x,sea+.1,pool.z,.9,26);
  if(typeof visibleIslands!=='undefined')for(const isle of visibleIslands){
   const r=Math.max(isle.rx||12,isle.rz||12),dx=px-isle.x,dz=pz-isle.z,dist=Math.hypot(dx,dz);
   if(dist>r+130)continue;
   const k=dist>r?r/dist:1;
   wsCand('surf','is/'+Math.round(isle.x)+','+Math.round(isle.z),'surfBreak',isle.x+dx*k,sea,isle.z+dz*k,1,130);
  }
  if(typeof lxLighthouses==='function')for(const lh of lxLighthouses())wsCand('lighthouse','lh/'+lh.id,'lighthouseHum',lh.x,lh.y,lh.z,.5+.5*s.night,240);
 }
 // moving ships (their engines belong to the enemy sounds; this is the rigging, wood and canvas)
 if(typeof wvRun!=='undefined'&&wvRun&&wvRun.size)for(const sh of wvRun.values())
  if(sh&&Number.isFinite(sh.x))wsCand('ship','ship/'+sh.id,'shipRigging',sh.x,sea+1.5,sh.z,.8,100);
 // turtles and the light suit's lamp
 if(typeof tideWitches!=='undefined')for(const t of tideWitches)if(t&&t.x!==undefined)wsCand('turtle','tw/'+Math.round(t.x)+','+Math.round(t.z),'turtleGlide',t.x,t.y,t.z,.7,22);
 if(s.lumen&&s.under>.5)wsCand('lumen','lumen','lumenHum',px,py+1.2,pz,.8,30);
}
function wsPick(){
 const list=ws.cand.slice().sort((a,b)=>a.d/a.range-b.d/b.range),per={},pick=[],seen=new Set();
 for(const c of list){
  if(c.d>=c.range||seen.has(c.id))continue;
  seen.add(c.id);
  const n=per[c.type]||0;
  if(n>=(wsCaps[c.type]||4))continue;
  if(pick.length>=WS_MAX_EMIT)break;
  per[c.type]=n+1;pick.push(c);
 }
 ws.pick=pick;
 return pick;
}
function wsStepEmitters(dt,rescan){
 if(rescan){
  wsScan();
  const pick=wsPick();
  const sel=new Set();
  for(const c of pick){
   const id='wse:'+c.id;sel.add(id);
   let e=ws.ev.get(id);
   if(!e){e={id,g:0,sel:true,pos:{x:c.x,y:c.y,z:c.z}};ws.ev.set(id,e)}
   e.sel=true;e.name=c.name;e.pos.x=c.x;e.pos.y=c.y;e.pos.z=c.z;e.vol=c.vol;e.range=c.range;e.rate=c.rate;e.type=c.type;
  }
  for(const [id,e] of ws.ev)if(!sel.has(id))e.sel=false;
 }
 const k=1-Math.exp(-dt/.6);
 let live=0;
 for(const [id,e] of ws.ev){
  e.g+=((e.sel?1:0)-e.g)*k;
  if(!e.sel&&e.g<.03){
   if(typeof sfxStop==='function')sfxStop(id,.3);
   ws.ev.delete(id);continue;
  }
  let vol=e.vol*e.g;
  if(e.type==='lighthouse')vol*=wsBeamSwell(e);
  if(typeof sfxEmit==='function')sfxEmit(id,e.name,e.pos,{vol,range:e.range,rate:e.rate,fade:.6});
  live++;
 }
 ws.stats.emitters=live;
}
// The lighthouse hum swells as the beam sweeps past the listener (once per revolution).
function wsBeamSwell(e){
 if(typeof lxBeamAngle!=='function')return 1;
 const bearing=Math.atan2(e.pos.z-p.z,e.pos.x-p.x),ph=Math.cos(lxBeamAngle()-bearing);
 return .55+.45*wsC((ph-.2)/.8,0,1);
}
// ---- 4. events -------------------------------------------------------------------------------------------------------
const wsEvents=[
 {name:'whaleFar',cd:22,w:s=>s.open*s.under*(1-s.tunnel)*(1-s.tut)*(.25+.45*s.sun+.35*s.deepW),sound:s=>wsWhaleVoice(s),d:[170,340],y:'mid',vol:d=>1+d/70},
 {name:'shipHornFar',cd:50,w:s=>s.open*(s.above*.8+s.under*s.near*.5)*(1-s.tut),sound:()=>'shipHornFar',d:[230,400],y:'sea',vol:d=>1.4+d/60},
 {name:'harborHorn',cd:45,w:s=>s.dock*(s.above*.9+s.under*s.near*.5),sound:()=>'harborHorn',d:[50,120],y:'sea',vol:d=>1+d/50},
 {name:'distantBoom',cd:45,w:s=>s.under*(1-s.tunnel)*(1-s.tut)*(.1+.5*s.zw[4]),sound:()=>'distantBoom',d:[130,320],y:'mid',vol:d=>1.2+d/70},
 {name:'iceCrack',cd:60,w:s=>s.under*s.sun*.1*(1-s.tut),sound:()=>'iceCrack',d:[80,220],y:'near',vol:d=>1.2+d/60},
 {name:'hullGroan',cd:14,w:s=>s.under*(1-s.tunnel)*(1-s.tut)*(.1+1.4*s.zw[3]+.25*s.deepW),sound:()=>'hullGroan',d:[26,90],y:'mid',vol:d=>1+d/40},
 {name:'schoolPass',cd:12,w:s=>s.under*(1-s.tunnel)*(s.sun+s.twi)*.45,sound:()=>'schoolPass',d:[14,46],y:'mid',vol:d=>1+d/20},
 {name:'fishJump',cd:9,w:s=>s.open*(s.under*s.near*.8+s.above*.6)*(1-s.tut*.5),sound:()=>'fishJump',d:[22,80],y:'sea',vol:d=>1+d/40},
 {name:'gullCry',cd:11,w:s=>(s.above*(1+1.2*s.coast)+s.under*s.near*.45+s.tut*1.3)*(1-.6*s.night),sound:()=>'gullCry',d:[55,170],y:'sky',vol:d=>1.2+d/40},
 {name:'sonarPing',cd:16,w:s=>s.under*(1-s.tunnel)*s.bw.shark*1.1,sound:()=>'sonarPing',d:[90,220],y:'mid',vol:d=>1+d/50},
 {name:'planktonTinkle',cd:4,w:s=>s.under*(1-s.tunnel)*s.night*(1-wsS(26,50,s.depth))*1.6,sound:()=>'planktonTinkle',d:[5,22],y:'mid',vol:()=>1},
 {name:'shrimpClicks',cd:3,w:s=>s.under*(1-s.tunnel)*s.bw.turtle*(1-wsS(46,70,s.depth))*1.6,sound:()=>'shrimpClicks',d:[4,16],y:'floor',vol:()=>1},
 {name:'woodGroan',cd:9,w:s=>s.under*(1-s.tunnel)*s.bw.kelp*1.2+s.above*s.dock,sound:()=>'woodGroan',d:[12,44],y:'mid',vol:d=>1+d/30},
 {name:'deepRumble',cd:14,w:s=>s.under*(1-s.tunnel)*(1.2*s.zw[4]+.2*s.deepW),sound:()=>'deepRumble',d:[22,80],y:'floor',vol:d=>1+d/40},
 {name:'tunnelDrip',cd:2.2,w:s=>s.tunnel*3.2,sound:()=>'tunnelDrip',d:[4,26],y:'mid',vol:()=>1.1},
 {name:'rockCreak',cd:8,w:s=>s.tunnel*.7,sound:()=>'rockCreak',d:[10,40],y:'mid',vol:()=>1.1},
 {name:'tunnelEcho',cd:10,w:s=>s.tunnel*.7,sound:()=>'tunnelEcho',d:[16,50],y:'mid',vol:()=>1.2},
 {name:'cityBell',cd:35,w:s=>s.city*s.under*(1-s.tunnel)*.5,sound:()=>'cityBell',d:[45,120],y:'mid',vol:d=>1+d/40},
 {name:'hammerClang',cd:12,w:s=>s.city*s.under*(1-s.tunnel)*.9,sound:()=>'hammerClang',d:[24,70],y:'floor',vol:d=>1+d/25},
 {name:'motherCall',cd:26,w:s=>s.tut*.9,sound:()=>'motherCall',d:[60,130],y:'mid',vol:d=>1.5+d/50},
 {name:'dolphinChitter',cd:18,w:s=>s.open*s.under*s.sun*.35*(1-s.tut),sound:()=>'dolphinChitter',d:[16,50],y:'mid',vol:d=>1+d/25},
 {name:'bubbleBurst',cd:5,w:s=>s.under*(1-s.tunnel)*.45,sound:()=>'bubbleBurst',d:[3,14],y:'floor',vol:()=>1}
];
// Which whale: shallow water humpbacks, open water fin and blue whales, the trench the deep-diving sperm whale.
function wsWhaleVoice(s){
 const r=Math.random();
 if(s.trenchW>.4||s.deepW>.7)return r<.55?'whaleSperm':r<.8?'whaleBlue':'whaleFin';
 if(s.sun>.3)return r<.6?'whaleHumpback':r<.8?'whaleFin':'whaleBlue';
 return r<.4?'whaleBlue':r<.7?'whaleFin':r<.9?'whaleHumpback':'whaleSperm';
}
// Rate limiter for one-shot events: a per-sound cooldown, a minimum gap between any two events and a cap per window.
function wsAllow(name,cd,now){
 const t=now==null?wsNow():now;
 const last=ws.evLast.get(name);
 if(last!==undefined&&t-last<cd&&t>=last)return false;
 ws.evTimes=ws.evTimes.filter(x=>t-x<8&&x<=t);
 if(ws.evTimes.length&&t-ws.evTimes[ws.evTimes.length-1]<1.6)return false;
 if(ws.evTimes.length>=3)return false;
 ws.evLast.set(name,t);ws.evTimes.push(t);
 return true;
}
function wsAround(minD,maxD,mode){
 const a=Math.random()*Math.PI*2,r=minD+Math.random()*(maxD-minD),sea=wsSea();
 const out={x:p.x+Math.cos(a)*r,y:p.y,z:p.z+Math.sin(a)*r};
 const floor=typeof bottomAt==='function'?bottomAt(out.x,out.z):p.y-20;
 if(mode==='sea')out.y=sea;
 else if(mode==='sky')out.y=sea+14+Math.random()*16;
 else if(mode==='floor')out.y=Math.min(sea-2,floor+1+Math.random()*3);
 else if(mode==='near')out.y=sea-3-Math.random()*8;
 else out.y=wsC(p.y+(Math.random()-.5)*20,floor+1.5,sea-2);
 return out;
}
function wsStepEvents(){
 const t=wsNow();
 if(t<ws.evNext)return;
 const s=ws.s,weights=wsEvents.map(e=>{const w=e.w(s);return w>0?w:0}),total=weights.reduce((a,b)=>a+b,0);
 if(total<.02){ws.evNext=t+3;return}
 let r=Math.random()*total,pick=0;
 for(let i=0;i<weights.length;i++){r-=weights[i];if(r<=0){pick=i;break}}
 const ev=wsEvents[pick],gap=wsC(15/(.6+total),4.5,24);
 ws.evNext=t+gap*(.6+Math.random()*.8);
 if(!wsAllow(ev.name,ev.cd,t)){ws.evNext=t+1.5;return}
 const sound=ev.sound(s);
 if(!wsHas(sound))return;
 const at=wsAround(ev.d[0],ev.d[1],ev.y),d=Math.hypot(at.x-p.x,at.y-p.y,at.z-p.z);
 if(typeof sfx==='function')sfx(sound,at,{vol:ev.vol(d)});
 ws.stats.events++;
}
// ---- 5. special cases -------------------------------------------------------------------------------------------------
function wsStepSpecial(dt){
 const s=ws.s,t=wsNow(),sea=wsSea();
 // whale voices: the loudest bit of the sea, scheduled per the nearest whales
 if(typeof gnPlayerList==='function'&&typeof gnPose==='function'&&t>=ws.whaleNext&&s.open>0&&!s.tut){
  ws.whaleNext=t+14+Math.random()*26;
  const list=gnPlayerList();
  if(list.length){
   const wc=list[Math.floor(Math.random()*list.length)],mi=Math.floor(Math.random()*wc.members.length),o=gnPose(wc,mi,t,ws.pose);
   const d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z),sound={blue:'whaleBlue',fin:'whaleFin',humpback:'whaleHumpback',sperm:'whaleSperm'}[wc.kind];
   if(sound&&!o.calf&&d>45&&d<480&&s.under>.5&&wsHas(sound)&&wsAllow('wc:'+sound,16,t)){
    if(typeof sfx==='function')sfx(sound,{x:o.x,y:o.y,z:o.z},{vol:1+d/60,follow:false});
    ws.stats.events++;
   }
  }
 }
 // shell ticks near closed mussels
 if(t>=ws.tickNext&&typeof gnShellsNear==='function'&&typeof gnIsOpen==='function'&&s.open>0&&s.under>.5){
  ws.tickNext=t+3+Math.random()*5;
  let best=null,bd=14;
  for(const sh of gnShellsNear(p.x,p.z,14,[])){if(gnIsOpen(sh))continue;const d=Math.hypot(sh.x-p.x,sh.bed-p.y,sh.z-p.z);if(d<bd){bd=d;best=sh}}
  if(best&&wsHas('musselTick')&&typeof sfx==='function')sfx('musselTick',{x:best.x,y:best.bed+best.size*.5,z:best.z},{vol:1.2});
 }
 // calderas: a quake rumble as an eruption builds, and the whole mix ducks under the blast
 if(typeof calderasNear==='function'&&typeof calderaClock==='function'&&s.open>0){
  for(const cal of calderasNear(p.x,p.z,260)){
   const k=calderaClock(cal),prev=ws.calderaN.get(cal.id);
   if(prev!==undefined&&prev!==k.n){
    const d=Math.hypot(cal.x-p.x,cal.z-p.z);
    if(d<240&&typeof sfxDuck==='function'){sfxDuck('amb',.5,2.6);sfxDuck('music',.25,3)}
   }
   ws.calderaN.set(cal.id,k.n);
   if(typeof calderaTelegraph==='function'&&calderaTelegraph(cal)>.35&&ws.calderaQ.get(cal.id)!==k.n){
    ws.calderaQ.set(cal.id,k.n);
    const d=Math.hypot(cal.x-p.x,cal.z-p.z);
    if(d<190&&wsHas('quakeRumble')&&typeof sfx==='function')sfx('quakeRumble',{x:cal.x,y:cal.top,z:cal.z},{vol:1+d/80});
   }
  }
  if(ws.calderaN.size>40){ws.calderaN.clear();ws.calderaQ.clear()}
 }
 // lighthouse: a bell as the beam sweeps past at night, a foghorn now and then
 if(typeof lxLighthouses==='function'&&s.night>.3&&p.y>sea-70){
  for(const lh of lxLighthouses()){
   const d=Math.hypot(lh.x-p.x,lh.z-p.z);
   if(d>270)continue;
   if(typeof lxBeamAngle==='function'){
    const ph=Math.cos(lxBeamAngle()-Math.atan2(lh.z-p.z,lh.x-p.x)),was=ws.lhBell.get(lh.id)||-1;
    if(was<.97&&ph>=.97&&wsHas('lighthouseBell')&&typeof sfx==='function')sfx('lighthouseBell',{x:lh.x,y:lh.y,z:lh.z},{vol:1.4+d/60});
    ws.lhBell.set(lh.id,ph);
   }
   if(t>=ws.lhHorn){
    ws.lhHorn=t+45+Math.random()*50;
    if(d<300&&wsHas('foghorn')&&wsAllow('foghorn',30,t)&&typeof sfx==='function')sfx('foghorn',{x:lh.x,y:lh.y-8,z:lh.z},{vol:1.2+d/70});
   }
  }
 }
 // pressure: a subtle creak on a fast descent
 if(ws.prevY!==null&&dt>0){
  const vy=(p.y-ws.prevY)/dt;
  if(vy<-4.5&&s.depth>8&&s.under>.9&&t>=ws.creakAt&&wsHas('pressureCreak')){ws.creakAt=t+7;if(typeof sfx==='function')sfx('pressureCreak',null,{vol:.6+wsC(-vy/12,0,.6)})}
 }
 ws.prevY=p.y;
 // reverb hint: the engine decides tunnels, caves, wrecks, cities and the surface itself; the trench is a vast cave
 const hint=s.trenchW>.6&&s.tunnel<.2?'cave':null;
 if(hint!==ws.zoneHint&&typeof sfxReverbZone==='function'){ws.zoneHint=hint;sfxReverbZone(hint)}
}
// ---- main tick -----------------------------------------------------------------------------------------------------------
function wsSilence(){
 if(ws.stopped)return;
 ws.stopped=true;
 if(typeof sfxStop==='function'){
  for(const name of ws.on)sfxStop('wsb:'+name,.6);
  for(const id of ws.ev.keys())sfxStop(id,.4);
 }
 ws.on.clear();ws.ev.clear();ws.vol={};ws.pick=[];
}
function updateWorldSound(dtIn){
 if(typeof p==='undefined'||typeof mode==='undefined'||typeof sfxEmit!=='function')return;
 if(mode!=='play'||(typeof muted!=='undefined'&&muted)||(typeof choir!=='undefined'&&choir)){wsSilence();return}
 const t=wsNow();
 let dt=dtIn;
 if(dt===undefined){dt=ws.last<0?WS_STEP:t-ws.last;if(!(dt>=0))dt=WS_STEP}
 ws.acc+=Math.min(dt,.5);ws.last=t;
 if(ws.acc<WS_STEP)return;
 const step=ws.acc;ws.acc=0;ws.scanAcc+=step;
 ws.stopped=false;
 try{
  wsSense(step);
  wsStepBeds(step);
  const rescan=ws.scanAcc>=WS_SCAN;
  if(rescan)ws.scanAcc=0;
  wsStepEmitters(step,rescan||!ws.ev.size&&!ws.pick.length);
  wsStepEvents();
  wsStepSpecial(step);
 }catch(error){
  ws.errors++;
  if(ws.errors<=3&&typeof console!=='undefined')console.warn('sfx-world tick',error);
 }
}
