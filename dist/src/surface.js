'use strict';
// v108 surface life: things that float on, or sit at, the sea surface.
//  - Flotsam (crates, message bottles, lifebuoys) drifts on a hashed grid. Haul it in with E or
//    nudge into it. Pays brass, opal, pearls, sometimes an Air Pearl, plus a drift note.
//  - Weather buoys are moored on a sparser grid. E reveals the sector chart in a radius and
//    lists nearby sea logs (echo caches are marked, as after a ping).
//  - Island tide pools sit on island coasts at the waterline. Kelp for a Kelp Salve, shells for
//    pearls. Only usable at sea level.
// Everything is a stateless per-cell hash with worldSeed mixed in (like jellyCell in
// water-effects.js): no world generation roll is touched, so seeds and saves are unaffected.
// Collected items are remembered as 'surface/...' ids in oceanHistory, which every save carries.
// Names are prefixed `sf` or `surface...`; the global `surface` is the renderer material table.
const sfFlotCell=40,sfBuoyCell=130,sfRange=50,sfReach=3.1,sfPoolReach=3.6,sfTouch=1.15,sfLogRange=100,sfChartRadius=6;
let sfSeed=null,sfFlot=new Map(),sfBuoys=new Map(),sfCities=new Map(),sfPoolKey='',sfPoolList=[],sfHit=null;
const sfPose={x:0,y:0,z:0,a:0},sfFlotKinds=['crate','bottle','lifebuoy'];
const sfNames=[
 [['Sealed crate','Versiegelte Kiste'],['Ration crate','Proviantkiste'],['Tool crate','Werkzeugkiste']],
 [['Message bottle','Flaschenpost'],['Message bottle','Flaschenpost'],['Message bottle','Flaschenpost']],
 [['Lifebuoy','Rettungsring'],['Lifebuoy','Rettungsring'],['Lifebuoy','Rettungsring']]
];
const sfNotes=[
 ['If you can read this, the current still runs north. Follow the cold.','Wenn du das liest, läuft die Strömung noch nach Norden. Folge der Kälte.'],
 ['Three of us on the pump deck. We kept the lamp lit. We kept it lit for you.','Drei von uns auf dem Pumpendeck. Wir ließen die Lampe brennen. Für dich.'],
 ['The small ones hide where the kelp is thickest. Be gentle with them.','Die Kleinen verstecken sich im dichtesten Kelp. Sei sanft zu ihnen.'],
 ['Day 41. The tide still comes twice. Some things do not stop for a drowned city.','Tag 41. Die Flut kommt noch zweimal. Manches hält auch für eine versunkene Stadt nicht an.'],
 ['Whoever finds this: the buoys on the surface hold charts. Press the button.','Wer dies findet: Die Bojen an der Oberfläche halten Karten bereit. Drück den Knopf.'],
 ['I counted whales until I fell asleep. Forty. Then a different song.','Ich zählte Wale, bis ich einschlief. Vierzig. Dann ein anderes Lied.'],
 ['Tell Sola the ice passage is open this year. Tell her to come home.','Sag Sola, die Eispassage ist dieses Jahr offen. Sag ihr, sie soll heimkommen.'],
 ['Brass is salvage. Salvage is strength. Pass it on.','Messing ist Bergegut. Bergegut ist Stärke. Gib es weiter.']
];
function sfTime(){return preferences.motion?0:time}
function sfSync(){
 if(sfSeed===worldSeed)return;
 sfSeed=worldSeed;sfFlot=new Map();sfBuoys=new Map();sfCities=new Map();sfPoolKey='';sfPoolList=[];sfHit=null;
}
function sfCity(gx,gz){
 const key=(gx+4096)*8192+gz+4096;
 if(sfCities.has(key))return sfCities.get(key);
 if(sfCities.size>400)sfCities.clear();
 // Reuse the city refreshCities already built for this cell (generating one costs about 0.6 ms).
 // Far probes (giants.js) share currents.js's cache, which also checks cityCache first and is keyed by seed.
 const city=typeof cuCity==='function'?cuCity(gx,gz):generateCity(gx,gz);sfCities.set(key,city);return city;
}
// True when open water is free at (x,z) with `m` units of margin: no island coast and no city
// lot or harbour site. Surface items never spawn on land or inside a city.
function sfClear(x,z,m){
 const ix=Math.round(x/islandSpacing),iz=Math.round(z/islandSpacing);
 // Large islands span several cells; their shore lies within about one radius of the centre.
 const big=typeof bigIsleOver==='function'?bigIsleOver(x,z,m+3):null;
 if(big){const u=(x-big.x)/(big.rx*1.08+m+3),v=(z-big.z)/(big.rz*1.08+m+3);if(u*u+v*v<1)return false;}
 for(let i=ix-1;i<=ix+1;i++)for(let j=iz-1;j<=iz+1;j++){
  const isle=islandCell(i,j);if(!isle)continue;
  const u=(x-isle.x)/(isle.rx*1.17+m+3),v=(z-isle.z)/(isle.rz*1.17+m+3);
  if(u*u+v*v<1)return false;
 }
 const gx=Math.floor(x/citySpan),gz=Math.floor(z/citySpan);
 for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
  const city=sfCity(i,j);if(!city)continue;
  if(Math.abs(x-city.x)>40+m||Math.abs(z-city.z)>40+m)continue;
  for(const lot of city.lots)if(Math.abs(x-lot.x)<lot.w/2+m&&Math.abs(z-lot.z)<lot.d/2+m)return false;
  for(const site of city.sites)if(Math.hypot(x-site.x,z-site.z)<m+3)return false;
 }
 return true;
}
// ---- Flotsam ----
function sfFlotAt(gx,gz){
 sfSync();
 const key=(gx+4096)*8192+gz+4096;
 if(sfFlot.has(key))return sfFlot.get(key);
 if(sfFlot.size>600)sfFlot.clear();
 const seed=gx*91.7+gz*173.3+worldSeed*.53+5101;
 let c=null;
 if(random(seed)<.30){
  const bx=(gx+.18+random(seed+2)*.64)*sfFlotCell,bz=(gz+.18+random(seed+3)*.64)*sfFlotCell;
  if(sfClear(bx,bz,4)){
   const kind=Math.min(2,Math.floor(random(seed+4)*3));
   c={id:'surface/flot/'+gx+'/'+gz,gx,gz,bx,bz,kind,k:seed,variant:Math.floor(random(seed+5)*3),roll:random(seed+6),roll2:random(seed+7),roll3:random(seed+8)};
  }
 }
 sfFlot.set(key,c);return c;
}
// Drift: a slow wander of a few units around the cell anchor. Still (t=0) under reduced motion,
// so the item can always be reached. The swell lifts it with the water.
function sfFlotPose(c,t,o=sfPose){
 const k=c.k;
 o.x=c.bx+Math.sin(t*.043+k)*2.6+Math.sin(t*.17+k*2)*.5;
 o.z=c.bz+Math.cos(t*.037+k*1.3)*2.6+Math.cos(t*.15+k)*.5;
 o.y=seaLevel+swell(o.x,o.z)*.9+(t?Math.sin(t*1.4+k)*.05:0);
 o.a=k*7+Math.sin(t*.2+k)*.5;
 return o;
}
function sfBuoyAt(gx,gz){
 sfSync();
 const key=(gx+4096)*8192+gz+4096;
 if(sfBuoys.has(key))return sfBuoys.get(key);
 if(sfBuoys.size>200)sfBuoys.clear();
 const seed=gx*127.3+gz*211.9+worldSeed*.41+9203;
 let c=null;
 if(random(seed)<.55){
  const bx=(gx+.15+random(seed+2)*.7)*sfBuoyCell,bz=(gz+.15+random(seed+3)*.7)*sfBuoyCell;
  if(sfClear(bx,bz,6))c={id:'surface/buoy/'+gx+'/'+gz,gx,gz,bx,bz,k:seed};
 }
 sfBuoys.set(key,c);return c;
}
// ---- Tide pools ----
// Up to two per island, on a coast point of the beach ring pushed to the waterline.
function sfPools(){
 sfSync();
 const ix0=Math.round(p.x/islandSpacing),iz0=Math.round(p.z/islandSpacing),key=ix0+','+iz0;
 if(key===sfPoolKey)return sfPoolList;
 sfPoolKey=key;sfPoolList=[];
 for(let ix=ix0-1;ix<=ix0+1;ix++)for(let iz=iz0-1;iz<=iz0+1;iz++)sfIslandPools(ix,iz,sfPoolList);
 return sfPoolList;
}
function sfIslandPools(ix,iz,out=[]){
 const isle=islandCell(ix,iz);
 if(!isle)return out;
 const seed=ix*57.3+iz*131.1+worldSeed*.29+777,n=random(seed+1)>.5?2:1,count=isle.coast.length;
 for(let j=0;j<n;j++){
  const idx=(Math.floor(random(seed+10+j*5)*count)+j*Math.floor(count/2))%count,pt=isle.coast[idx];
  const dx=pt[0]-isle.x,dz=pt[2]-isle.z,len=Math.hypot(dx,dz)||1;
  const x=pt[0]+dx/len*.9,z=pt[2]+dz/len*.9;
  if(isle.recorder&&Math.hypot(x-isle.recorder.x,z-isle.recorder.z)<6)continue;
  out.push({id:'surface/pool/'+ix+','+iz+(j?'/'+j:''),x,z,k:seed+j*3.7,roll:random(seed+20+j),roll2:random(seed+30+j),variant:Math.floor(random(seed+40+j)*3)});
 }
 return out;
}
function sfPoolPose(pool,o=sfPose){
 o.x=pool.x;o.z=pool.z;o.y=seaLevel+.06+swell(pool.x,pool.z)*.6;o.a=pool.k;return o;
}
// ---- Finding what is in reach ----
// Surface items are only usable from the surface: y within about two units of the waterline.
function sfAtSurface(reach=2.4){return p.y>=seaLevel-reach&&p.y<=seaLevel+3.6}
function sfNearest(maxFlat){
 sfSync();
 let best=null,bestD=maxFlat*maxFlat;
 const t=sfTime(),gx0=Math.floor(p.x/sfFlotCell),gz0=Math.floor(p.z/sfFlotCell);
 for(let i=gx0-1;i<=gx0+1;i++)for(let j=gz0-1;j<=gz0+1;j++){
  const c=sfFlotAt(i,j);if(!c||oceanHistory.has(c.id))continue;
  const o=sfFlotPose(c,t),d=(o.x-p.x)**2+(o.z-p.z)**2;
  if(d<bestD){bestD=d;best={type:'flot',item:c,x:o.x,y:o.y,z:o.z}}
 }
 return best;
}
function sfNearBuoy(reach){
 sfSync();
 const gx0=Math.floor(p.x/sfBuoyCell),gz0=Math.floor(p.z/sfBuoyCell);
 for(let i=gx0-1;i<=gx0+1;i++)for(let j=gz0-1;j<=gz0+1;j++){
  const b=sfBuoyAt(i,j);if(b&&Math.hypot(b.bx-p.x,b.bz-p.z)<reach)return b;
 }
 return null;
}
function sfNearPool(reach){
 for(const pool of sfPools())if(!oceanHistory.has(pool.id)&&Math.hypot(pool.x-p.x,pool.z-p.z)<reach)return pool;
 return null;
}
// target() key: '' | 'surfaceFlot' | 'surfaceBuoy' | 'surfacePool'. Fills sfHit for interact().
function surfaceTarget(){
 sfHit=null;
 if(choir||!sfAtSurface())return '';
 const f=sfNearest(sfReach);
 if(f){sfHit=f;return 'surfaceFlot'}
 const b=sfNearBuoy(sfReach+.6);
 if(b){sfHit={type:'buoy',item:b};return 'surfaceBuoy'}
 const pool=sfNearPool(sfPoolReach);
 if(pool){sfHit={type:'pool',item:pool};return 'surfacePool'}
 return '';
}
function surfacePrompt(){
 const key=surfaceTarget();
 if(!key)return '';
 if(key==='surfaceFlot')return 'E · '+mt('Haul in','Einholen')+' · '+mt(...sfNames[sfHit.item.kind][sfHit.item.variant]);
 if(key==='surfaceBuoy')return oceanHistory.has(sfHit.item.id)?'E · '+mt('Weather buoy · read nearby logs','Wetterboje · Logs in der Nähe lesen'):'E · '+mt('Weather buoy · sync the sector chart','Wetterboje · Seekarte abgleichen');
 return 'E · '+mt('Search the tide pool','Gezeitentümpel durchsuchen');
}
// ---- Collecting ----
function sfFinish(color,x,y,z,sound){
 sparks(x,y,z,color,14);
 if(typeof playFoley==='function')playFoley(sound,{x,y,z},.2);
 if(typeof tone==='function')tone(520,980,.28,.06);
 updateHud();saveCampaign();
}
function sfCollectFlot(c){
 if(!c||oceanHistory.has(c.id)||choir)return false;
 const o=sfFlotPose(c,sfTime()),x=o.x,y=o.y,z=o.z;
 oceanHistory.add(c.id);
 const notes=[],name=sfNames[c.kind][c.variant];
 const brass=c.kind===0?1+(c.roll>.5?1:0):c.kind===2&&c.roll>.4?1:0;
 if(brass){addOre(0,brass);notes.push('+'+brass+' '+mt('brass','Messing'))}
 if(c.kind===0&&c.roll2<.18){addOre(1);notes.push('+1 '+mt('opal','Opal'))}
 const gain=c.kind===2?2:1;
 pearls+=gain;notes.push('+'+gain+' '+mt(gain>1?'pearls':'pearl',gain>1?'Perlen':'Perle'));
 if(c.roll3<[.04,.12,.08][c.kind]){inventory.air++;notes.push('+1 '+mt('Air Pearl','Luftperle'))}
 let text='';
 if(c.kind===1){const note=sfNotes[Math.floor(c.roll*sfNotes.length)%sfNotes.length];text=' · “'+mt(...note)+'”'}
 gainXP(3);noteVoyage('voices');
 if(mote){mote.flash=1;mote.receipt=mt(...name)}
 announce(mt(...name)+text+' · '+notes.join(' · '),c.kind===1?9:5);
 sfFinish(c.kind===2?'#ff8a70':c.kind===1?'#bff0d4':'#e8c987',x,y,z,c.kind===1?'relay':'crate');
 return true;
}
function sfUseBuoy(b){
 if(!b||choir)return false;
 const first=!oceanHistory.has(b.id);
 let fresh=0;
 if(first){
  oceanHistory.add(b.id);
  fresh=chartReveal(b.bx,b.bz,sfChartRadius);
  gainXP(6);pearls+=1;
 }
 // Nearby sea logs: echo caches answer as after a ping, the rest are listed with distance and bearing.
 const logs=seaLogs().filter(s=>!seaLogDone(s)&&seaLogOpen(s.sector)&&Math.hypot(s.x-b.bx,s.z-b.bz)<=sfLogRange*(1+(first?0:.3)));
 for(const s of logs)if(s.kind==='echo')seaLogRevealed.add(s.id);
 logs.sort((a,c)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(c.x-p.x,c.z-p.z));
 const lead=logs[0];
 const head=first?mt('Weather buoy · Chart synced · ','Wetterboje · Karte abgeglichen · ')+(fresh?fresh+' '+mt('new cells','neue Felder'):mt('nothing new','nichts Neues')):mt('Weather buoy','Wetterboje');
 const list=logs.length?' · '+logs.length+' '+mt(logs.length>1?'sea logs':'sea log',logs.length>1?'Seelogs':'Seelog')+mt(' nearby',' in der Nähe')+' · '+mt(...seaLogKinds[lead.kind])+' '+Math.round(Math.hypot(lead.x-p.x,lead.z-p.z)*metersPerUnit)+' m '+bearing(lead.x-p.x,lead.z-p.z):' · '+mt('no sea logs in range','keine Seelogs in Reichweite');
 announce(head+list+(first?' · +1 '+mt('pearl','Perle')+' · +6 '+mt('XP','EP'):''),first?8:6);
 sfFinish('#86faff',b.bx,seaLevel+1,b.bz,'relay');
 return true;
}
function sfCollectPool(pool){
 if(!pool||oceanHistory.has(pool.id)||choir)return false;
 oceanHistory.add(pool.id);
 const notes=[],r=pool.roll;
 let title;
 if(r<.4){inventory.salve++;title=mt('Kelp fronds · Salve brewed','Tangwedel · Salbe angerührt');notes.push('+1 '+mt('Kelp Salve','Tangsalbe'))}
 else if(r<.75){const n=2+(pool.roll2>.6?1:0);pearls+=n;title=mt('Shells in the rock pool','Muscheln im Felsenbecken');notes.push('+'+n+' '+mt('pearls','Perlen'))}
 else{inventory.salve++;pearls++;title=mt('Kelp and a pearl shell','Tang und eine Perlmuschel');notes.push('+1 '+mt('Kelp Salve','Tangsalbe'),'+1 '+mt('pearl','Perle'))}
 gainXP(3);
 announce(title+' · '+notes.join(' · '),5);
 sfFinish('#9fe8c0',pool.x,seaLevel+.4,pool.z,'crate');
 return true;
}
function surfaceInteract(key){
 if(!sfHit||key!==({flot:'surfaceFlot',buoy:'surfaceBuoy',pool:'surfacePool'})[sfHit.type])surfaceTarget();
 if(!sfHit)return false;
 if(sfHit.type==='flot')return sfCollectFlot(sfHit.item);
 if(sfHit.type==='buoy')return sfUseBuoy(sfHit.item);
 return sfCollectPool(sfHit.item);
}
// Nudging into drifting flotsam hauls it in without a key press (called every frame).
function tickSurface(dt){
 if(choir||!sfAtSurface(1.3))return;
 const f=sfNearest(sfTouch);
 if(f)sfCollectFlot(f.item);
}
// ---- Drawing ----
// Called every frame outside the `!above` gate so items are seen from above and below the
// waterline. Off in Performance and economy modes (items stay collectible).
function drawSurfaceFinds(){
 if(choir||economy||preferences.quality==='fast')return;
 sfSync();
 const t=sfTime(),still=!t,gx0=Math.floor((p.x-sfRange)/sfFlotCell),gx1=Math.floor((p.x+sfRange)/sfFlotCell);
 const gz0=Math.floor((p.z-sfRange)/sfFlotCell),gz1=Math.floor((p.z+sfRange)/sfFlotCell);
 for(let i=gx0;i<=gx1;i++)for(let j=gz0;j<=gz1;j++){
  const c=sfFlotAt(i,j);if(!c||oceanHistory.has(c.id))continue;
  const o=sfFlotPose(c,t);
  if(!attends(o.x,o.y,o.z,1.1,sfRange))continue;
  sfDrawFlot(c,o.x,o.y,o.z,o.a,t);
 }
 const bx0=Math.floor((p.x-sfRange)/sfBuoyCell),bx1=Math.floor((p.x+sfRange)/sfBuoyCell);
 const bz0=Math.floor((p.z-sfRange)/sfBuoyCell),bz1=Math.floor((p.z+sfRange)/sfBuoyCell);
 for(let i=bx0;i<=bx1;i++)for(let j=bz0;j<=bz1;j++){
  const b=sfBuoyAt(i,j);if(!b)continue;
  const y=seaLevel+swell(b.bx,b.bz)*.8;
  if(attends(b.bx,y+1.3,b.bz,1.8,sfRange))sfDrawBuoy(b,y,t,still);
 }
 for(const pool of sfPools()){
  const o=sfPoolPose(pool);
  if(attends(o.x,o.y,o.z,1.2,sfRange))sfDrawPool(pool,o.x,o.y,o.z,t);
 }
}
function sfGlint(x,y,z,t,k){
 mesh(x,y+.62+(t?Math.sin(t*2.1+k)*.07:0),z,.065,.065,.065,['#fff3c4'],0,5,surface.light);
}
function sfDrawFlot(c,x,y,z,a,t){
 const ca=Math.cos(a),sa=Math.sin(a);
 if(c.kind===0){
  box(x,y-.24,z,.78,.42,.66,['#8d6c46','#6c4f35','#a8845a']);
  for(const s of [-.18,.18])branch([x-ca*.42-sa*s,y+.2,z-sa*.42+ca*s],[x+ca*.42-sa*s,y+.2,z+sa*.42+ca*s],.045,.045,'#4f3a29',5,surface.flat);
 }else if(c.kind===1){
  const tilt=.55,hx=ca*.5,hz=sa*.5;
  branch([x,y-.1,z],[x+hx*tilt,y+.28,z+hz*tilt],.1,.085,'#7fcaa4',6,surface.light);
  branch([x+hx*tilt,y+.28,z+hz*tilt],[x+hx*.78,y+.46,z+hz*.78],.05,.04,'#9ee2c2',5,surface.light);
  mesh(x+hx*.84,y+.5,z+hz*.84,.045,.045,.05,['#c89a62'],0,6);
  mesh(x+hx*.2,y+.02,z+hz*.2,.06,.06,.1,['#f6edd2'],a,5);
 }else{
  const n=8;
  for(let i=0;i<n;i++){
   const u=a+i*TAU/n,v=a+(i+1)*TAU/n;
   branch([x+Math.cos(u)*.55,y+.02,z+Math.sin(u)*.55],[x+Math.cos(v)*.55,y+.02,z+Math.sin(v)*.55],.115,.115,i%2?'#f1ece0':'#d9473c',5,surface.flat);
  }
 }
 sfGlint(x,y,z,t,c.k);
}
function sfDrawBuoy(b,y,t,still){
 const used=oceanHistory.has(b.id),x=b.bx,z=b.bz,bob=still?0:Math.sin(t*1.1+b.k)*.05;
 tower(x,y-.28+bob,z,.5,.62,['#e9eceb','#d8573f','#f0e3d8'],10,1.12);
 branch([x,y+.3+bob,z],[x,y+2.5+bob,z],.06,.035,'#cfd6d6',6);
 // Anemometer cups turn with time; they stand still under reduced motion.
 const spin=still?0:t*3;
 for(let i=0;i<3;i++){
  const a=spin+i*TAU/3;
  branch([x,y+2.35+bob,z],[x+Math.cos(a)*.34,y+2.35+bob,z+Math.sin(a)*.34],.025,.025,'#aeb7b8',4);
 }
 const lit=!used&&(still||Math.sin(t*3.2+b.k)>-.35);
 mesh(x,y+2.62+bob,z,.1,.1,.1,[lit?'#86f2d8':used?'#6c7b7b':'#2c4a4a'],0,6,lit?surface.light:surface.metal);
}
function sfDrawPool(pool,x,y,z,t){
 const done=oceanHistory.has(pool.id);
 disk(x,y,z,done?.8:1,done?.6:.75,done?'#2f7a7a':'#38b0aa',10);
 if(done)return;
 const a=pool.k;
 mesh(x+.28,y+.07,z-.15,.15,.1,.13,['#f6dccb','#d98f8a'],a,8);
 mesh(x-.22,y+.06,z+.2,.12,.08,.1,['#efe6cf','#c9b58e'],a*1.7,8);
 branch([x-.45,y,z+.1],[x-.6+(t?Math.sin(t*1.3+a)*.06:0),y+.55,z+.22],.045,.02,'#4d9c55',5,surface.plant);
 branch([x-.35,y,z-.12],[x-.28+(t?Math.sin(t*1.1+a)*.06:0),y+.48,z-.28],.04,.02,'#5eb064',5,surface.plant);
 sfGlint(x,y,z,t,a);
}
