'use strict';
// v108 whale song and whale travel (fast travel on a friendly whale).
//
// BEFRIEND. Swim up to a peaceful giant whale (giants.js) and press E: Sola sings. Hold E (or tap it in
// rhythm) for 3 seconds while the song ring fills. When the ring closes the whale answers and becomes a
// friend: 'giant/friend/<kind>/<gx>,<gz>' goes into oceanHistory (that is the only saved data, old saves
// load fine), the first friend pays XP, the Journal lists it and the sector chart shows a whale mark at
// its home waters. Whales rescued from whalers arrive through the optional `whaleFriends()` contract
// (an array of ids or {id,kind,name}); they are friends too.
//
// TRAVEL. From the sector chart (M, then J to choose a stop, Enter to call) or the Journal, pick a
// destination Sola has already found (refuge, starting waters, visited harbours and their moorings,
// briefed sector outposts, discovered tunnel mouths through the optional `tunnelEntrances()`), and a
// friend whale answers the call. It swims to Sola in 20-40 s, Sola grips its back and the whale carries
// her along a planned spline (around islands, over towers) at 22-30 units/s, 20-60 s for the longest
// trips. The mouse still looks around, the camera pulls back to a wide shot. Hold E, open the pause
// menu, take a hit or start a fight to let go. Each whale rests 5 minutes after a trip.
//
// Not allowed: tutorial, Choir, boss arenas, harbour runs, any fight (`inFight()`), whalers
// (optional `whalingActive()`), cinematics. Everything here uses the `tv` prefix; public entry points
// are tickTravel, drawTravel, whaleTarget, whalePrompt, whaleInteract, travelStart, travelDestinations,
// travelJournal and travelChart.
const tvSongSeconds=3,tvSongReach=10,tvRest=300,tvMinTrip=45,tvCallSpeed=12,tvLetGoSeconds=1;
const tvNames=['Aria','Boto','Calla','Dorn','Eddy','Fenna','Gale','Hollis','Ione','Juno','Kai','Lyra','Moro','Nerys','Orla','Pike'];
const tvKindNames={blue:['blue whale','Blauwal'],fin:['fin whale','Finnwal'],humpback:['humpback','Buckelwal'],sperm:['sperm whale','Pottwal']};
const tvTmpPose={};
let tvSeed=null,tvClock=0,tvSong=null,tvCall=null,tvRide=null,tvLeaving=null,tvSel='',tvBlend=0,tvLetGo=0,tvHooked=false,tvBadgeAt=0,tvFriendCache=null,tvFriendKey='',tvCand=null,tvCandAt='';
const tvCool=new Map();
let tvUi,tvUiKey='',tvDestCache=null,tvDestAt=-9;
const tvStats={rides:0,calls:0,planned:0,lastPlan:null};
const tvClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const tvWrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const tvHash=(s)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0)/4294967296};
const tvNote=(en,de,s=4)=>{if(typeof announce==='function')announce(mt(en,de),s)};

// ---------------------------------------------------------------------------------------------
// Friends
function tvSync(){
 if(tvSeed===worldSeed)return;
 tvSeed=worldSeed;tvResetState();
}
function tvResetState(){
 tvSong=null;tvCall=null;tvRide=null;tvLeaving=null;tvSel='';tvBlend=0;tvLetGo=0;tvCool.clear();tvFriendCache=null;tvFriendKey='';tvCand=null;tvDestCache=null;
 if(typeof clearQuestBadge==='function')clearQuestBadge('whale/travel');
}
function tvFriendId(c){return 'giant/friend/'+c.kind+'/'+c.gx+','+c.gz}
function tvKindOf(text){const m=/blue|fin|humpback|sperm/.exec(String(text).toLowerCase());return m?m[0]:'humpback'}
// Friend list: saved befriended whales plus rescued ones from the whaling contract.
function tvFriends(){
 tvSync();
 const extra=typeof whaleFriends==='function'?(whaleFriends()||[]):[];
 const key=oceanHistory.size+':'+extra.length+':'+worldSeed;
 if(tvFriendCache&&tvFriendKey===key)return tvFriendCache;
 const out=[];
 for(const id of oceanHistory){
  const m=/^giant\/friend\/(blue|fin|humpback|sperm)\/(-?\d+),(-?\d+)$/.exec(id);
  if(!m)continue;
  const gx=Number(m[2]),gz=Number(m[3]),c=typeof gnWhaleCell==='function'?gnWhaleCell(gx,gz):null;
  out.push({id,kind:m[1],gx,gz,name:tvNames[Math.floor(tvHash(id)*tvNames.length)],home:c?{x:c.cx,z:c.cz}:{x:gx*gnCell+gnCell/2,z:gz*gnCell+gnCell/2},rescued:false});
 }
 for(const e of extra){
  const raw=String(typeof e==='object'&&e?e.id??e.name??'':e),id='whale/friend/'+raw;
  if(!raw||out.some(f=>f.id===id))continue;
  // Saved whales carry their cell ('saved/<kind>/<gx>,<gz>'): that gives a home and avoids a duplicate of a song friend.
  const m=/(blue|fin|humpback|sperm)\/(-?\d+),(-?\d+)/.exec(raw),kind=m?m[1]:tvKindOf(typeof e==='object'&&e?e.kind??raw:raw);
  if(m&&out.some(f=>f.kind===m[1]&&f.gx===Number(m[2])&&f.gz===Number(m[3])))continue;
  const gx=m?Number(m[2]):0,gz=m?Number(m[3]):0,c=m&&typeof gnWhaleCell==='function'?gnWhaleCell(gx,gz):null;
  out.push({id,kind,gx,gz,name:typeof e==='object'&&e&&e.name?String(e.name):tvNames[Math.floor(tvHash(id)*tvNames.length)],home:c?{x:c.cx,z:c.cz}:null,rescued:true});
 }
 tvFriendKey=key;tvFriendCache=out;return out;
}
const tvKindName=k=>mt(...tvKindNames[k]);
function tvReady(f){return (tvCool.get(f.id)||0)<=tvClock}

// ---------------------------------------------------------------------------------------------
// Contexts where whale song and travel are off.
function tvBlockedReason(){
 if(typeof tutorialActive!=='undefined'&&tutorialActive)return ['Not during the tutorial','Nicht im Tutorial'];
 if(choir)return ['Not in the Lost Choir','Nicht im Verlorenen Chor'];
 if(mode!=='play')return ['Not now','Jetzt nicht'];
 if(typeof harbourRace!=='undefined'&&harbourRace)return ['Not during a harbour run','Nicht während eines Hafenrennens'];
 if(typeof arenaIntro!=='undefined'&&arenaIntro)return ['Not in a boss arena','Nicht in einer Bosskammer'];
 if(typeof enemies!=='undefined'&&enemies.some(e=>e.boss&&e.hp&&near(e,45)))return ['A boss is too close','Ein Boss ist zu nah'];
 if(typeof inFight==='function'&&inFight())return ['Not during a fight','Nicht im Kampf'];
 if(typeof whalingActive==='function'&&whalingActive())return ['The whalers are too close','Die Walfänger sind zu nah'];
 if(typeof cinema!=='undefined'&&cinema.on)return ['Not now','Jetzt nicht'];
 return null;
}
const tvBusy=()=>!!(tvCall||tvRide);
const tvRiding=()=>!!tvRide;
function tvNoticeBlocked(r){tvNote(...r,3)}

// ---------------------------------------------------------------------------------------------
// Befriending: nearest unfriended whale within 10 units of its body.
function tvCandidate(){
 const ck=time+':'+p.x+':'+p.z+':'+oceanHistory.size;
 if(tvCandAt===ck)return tvCand;
 tvCandAt=ck;tvCand=null;
 if(tvBusy()||tvBlockedReason()||typeof gnPlayerList!=='function')return null;
 let best=null;
 for(const c of gnPlayerList()){
  if(oceanHistory.has(tvFriendId(c)))continue;
  for(let mi=0;mi<c.members.length;mi++){
   if(c.members[mi].calf)continue;
   const o=gnPose(c,mi,time,tvTmpPose),d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z),reach=d-o.L*.32;
   if(reach<=tvSongReach&&(!best||reach<best.reach))best={c,mi,reach,d,L:o.L,x:o.x,y:o.y,z:o.z,kind:c.kind};
  }
 }
 return tvCand=best;
}
function whaleTarget(){return tvRiding()||!!tvSong||!!tvCandidate()}
function whalePrompt(){
 if(tvRide)return mt('Riding · Hold E to let go · M opens the map','Auf dem Wal · E halten zum Loslassen · M öffnet die Karte');
 if(tvSong)return '♪ '+mt('Singing','Singen')+' · '+Math.round(tvSong.t*100)+'% · '+mt('keep holding E','E weiter halten');
 const c=tvCandidate();
 if(!c)return '';
 return 'E · '+mt('Sing to the '+tvKindName(c.kind)+' · Hold E for 3 s','Dem '+tvKindName(c.kind)+' vorsingen · 3 s E halten');
}
function whaleInteract(){
 if(tvRide){tvNote('Hold E to let go of the whale','E halten, um den Wal loszulassen',2.5);return}
 if(tvSong){tvSong.t=Math.min(1.0001,tvSong.t+.12);tvSong.tap=tvClock;return} // tapping in rhythm also fills the ring
 const c=tvCandidate();if(!c)return;
 tvSong={c:c.c,mi:c.mi,t:.06,age:0,kind:c.kind,id:tvFriendId(c.c),pulse:0};
 if(typeof playFoley==='function')playFoley('pod',p,.5,40);
 tvNote('Sola sings · keep holding E','Sola singt · E weiter halten',3);
}
function tvSingTick(dt){
 const s=tvSong;if(!s)return;
 const held=typeof keys!=='undefined'&&keys.has('KeyE'),o=gnPose(s.c,s.mi,time,tvTmpPose),d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z)-o.L*.32;
 s.age+=dt;
 if(s.t>=1){tvBefriend(s,o);return} // a tap closed the ring since the last frame
 const fail=reason=>{tvSong=null;tvNote(...reason,3)};
 if(tvBlockedReason())return fail(['The song fades','Das Lied verklingt']);
 if(d>tvSongReach+6)return fail(['The whale drifts away · Stay close','Der Wal zieht davon · Bleib nah']);
 s.t=tvClamp(s.t+(held?dt/tvSongSeconds:-dt*.35),0,1.0001);
 s.pulse+=dt;
 if(held&&s.pulse>=.9){s.pulse=0;if(typeof playFoley==='function')playFoley('pod',p,.35,40)}
 if(s.t<=0&&s.age>.6)return fail(['Hold E to keep singing','E gedrückt halten, um weiterzusingen']);
 if(s.t>=1)tvBefriend(s,o);
}
function tvBefriend(s,o){
 tvSong=null;
 if(oceanHistory.has(s.id))return;
 oceanHistory.add(s.id);tvFriendCache=null;
 const first=tvFriends().length===1,name=tvNames[Math.floor(tvHash(s.id)*tvNames.length)];
 if(typeof gainXP==='function')gainXP(first?35:20);
 if(typeof playFoley==='function')playFoley(gnSpecies[s.kind].calls,{x:o.x,y:o.y,z:o.z},3.2,260,false,gnSpecies[s.kind].callRate);
 if(typeof sparks==='function')sparks(p.x,p.y+.5,p.z,'#bff6ff',16);
 const mote=typeof moteHere==='function'&&moteHere();
 if(typeof announce==='function')announce(mt('The '+tvKindName(s.kind)+' answers · '+name+' is your friend now'+(mote?' · Mote hums along':'')+' · Open the map (M) and press J to call a ride','Der '+tvKindName(s.kind)+' antwortet · '+name+' ist jetzt dein Freund'+(mote?' · Mote summt mit':'')+' · Karte (M) öffnen und mit J eine Reise rufen')+' · +'+(first?35:20)+' '+mt('XP','EP'),9);
 if(typeof saveCampaign==='function')saveCampaign();
}

// ---------------------------------------------------------------------------------------------
// Destinations: only places Sola has already found.
function tvGateOk(a,b){
 // The first yard and the Lowmarket are walled off until the story opens them.
 const lo=Math.min(a.z,b.z),hi=Math.max(a.z,b.z);
 if(typeof gateOpen!=='undefined'&&!gateOpen&&typeof barricade!=='undefined'&&lo<barricade.z-1&&hi>barricade.z-1&&(Math.abs(a.x)<30||Math.abs(b.x)<30))return false;
 if(typeof chapter!=='undefined'&&chapter<0&&lo<88&&hi>88&&(Math.abs(a.x)<30||Math.abs(b.x)<30))return false;
 return true;
}
function travelDestinations(){
 tvSync();
 const out=[],add=(id,label,pt,kind)=>{if(pt&&Number.isFinite(pt.x)&&Number.isFinite(pt.z))out.push({id,label,x:pt.x,y:Number.isFinite(pt.y)?pt.y:p.y,z:pt.z,kind})};
 const spawnPt=typeof spawn!=='undefined'?spawn:{x:0,y:1.55,z:1};
 add('start',mt('Starting waters','Startgewässer'),{x:spawnPt.x,y:spawnPt.y+1,z:spawnPt.z+2},'start');
 if(typeof refuge!=='undefined'&&(typeof checkpoint==='undefined'||checkpoint||chapter>=0))add('refuge',mt('The refuge','Die Zuflucht'),{x:refuge.x,y:refuge.y+1.4,z:refuge.z-3},'refuge');
 if(typeof ports!=='undefined')for(const port of ports.values()){
  const berth=port.sites.find(s=>s.role==='berth'),paid=oceanHistory.has(port.id+'paid'),site=berth&&paid?berth:port.sites[0];
  add('port/'+port.id,(homeHarbour===port.id?'★ ':'')+port.name+(paid?' · '+mt('mooring','Anlegeboje'):' · '+mt('harbour','Hafen')),{x:site.x,y:site.y+1,z:site.z},'port');
 }
 if(typeof chapters!=='undefined'&&typeof progress!=='undefined'&&typeof unlockedSector==='function'){
  const open=unlockedSector();
  for(const c of chapters){
   if(c.index>open||!progress[c.index]?.briefed)continue;
   add('sector/'+c.index,typeof localize==='function'?localize(c.name):c.name,{x:c.briefing.x,y:c.briefing.y,z:c.briefing.z},'sector');
  }
 }
 if(typeof tunnelEntrances==='function'){
  try{
   for(const t of tunnelEntrances()||[]){
    if(!t||t.discovered===false||t.found===false)continue;
    add('tunnel/'+(t.id??Math.round(t.x)+','+Math.round(t.z)),(t.label??t.name??mt('Tunnel mouth','Tunneleingang')),t,'tunnel');
   }
  }catch(e){}
 }
 return out.filter(d=>tvGateOk(p,d)).map(d=>({...d,dist:Math.hypot(d.x-p.x,d.z-p.z)}));
}
function tvDests(){
 if(tvDestCache&&time-tvDestAt<1.5&&tvDestCache.lang===preferences.language)return tvDestCache.list;
 tvDestAt=time;tvDestCache={lang:preferences.language,list:travelDestinations()};return tvDestCache.list;
}
function travelSelect(step=1){
 const list=tvDests().filter(d=>d.dist>=tvMinTrip);
 if(!list.length){tvSel='';return null}
 const i=list.findIndex(d=>d.id===tvSel);
 tvSel=list[(i+step+list.length)%list.length].id;tvUiKey='';return list.find(d=>d.id===tvSel);
}

// ---------------------------------------------------------------------------------------------
// Route planning: A* on a coarse grid around the line, then string pulling and a Catmull-Rom spline.
const tvNoRoom=-1e6;
function tvTop(L){return seaLevel-(L*.12+5)}
function tvRoomAt(x,z,L,reach=5){
 // The y a whale of length L can cruise at here, or tvNoRoom when the water is too shallow or full. The seabed is
 // sampled across `reach` units around the point so a shoal beside the point closes it too.
 const top=tvTop(L);
 let bed=bottomAt(x,z);
 for(const [dx,dz] of tvRing)bed=Math.max(bed,bottomAt(x+dx*reach,z+dz*reach));
 const floor=bed+L*.1+4;
 if(floor>top)return tvNoRoom;
 for(let y=floor;y<=top;y+=3)if(!blocked(x,z,2.2+L*.06,y))return y;
 return tvNoRoom;
}
const tvRing=[[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]];
function tvPlan(a,b,L){
 const margin=110,minx=Math.min(a.x,b.x)-margin,maxx=Math.max(a.x,b.x)+margin,minz=Math.min(a.z,b.z)-margin,maxz=Math.max(a.z,b.z)+margin;
 let cell=14;
 while((maxx-minx)/cell>72||(maxz-minz)/cell>96)cell+=4;
 const W=Math.ceil((maxx-minx)/cell)+1,H=Math.ceil((maxz-minz)/cell)+1,room=new Float32Array(W*H).fill(NaN);
 const cx=i=>minx+i*cell,cz=j=>minz+j*cell;
 const roomAt=(i,j)=>{if(i<0||j<0||i>=W||j>=H)return tvNoRoom;const k=j*W+i;if(Number.isNaN(room[k]))room[k]=tvRoomAt(cx(i),cz(j),L,cell*.5);return room[k]};
 const shut=v=>v<=tvNoRoom/2;
 const si=tvClamp(Math.round((a.x-minx)/cell),0,W-1),sj=tvClamp(Math.round((a.z-minz)/cell),0,H-1);
 const gi=tvClamp(Math.round((b.x-minx)/cell),0,W-1),gj=tvClamp(Math.round((b.z-minz)/cell),0,H-1);
 const open=[[0,si,sj]],came=new Map(),cost=new Map([[sj*W+si,0]]),closed=new Set();
 const h=(i,j)=>{const dx=Math.abs(i-gi),dz=Math.abs(j-gj);return (dx+dz+(Math.SQRT2-2)*Math.min(dx,dz))*cell};
 const near2=(i,j,ti,tj)=>Math.abs(i-ti)<=1&&Math.abs(j-tj)<=1;
 let found=false,steps=0;
 while(open.length&&steps++<9000){
  let bi=0;for(let n=1;n<open.length;n++)if(open[n][0]<open[bi][0])bi=n;
  const [,i,j]=open.splice(bi,1)[0],k=j*W+i;
  if(closed.has(k))continue;closed.add(k);
  if(i===gi&&j===gj){found=true;break}
  for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
   if(!di&&!dj)continue;
   const ni=i+di,nj=j+dj,nk=nj*W+ni;
   if(ni<0||nj<0||ni>=W||nj>=H||closed.has(nk))continue;
   if(shut(roomAt(ni,nj))&&!near2(ni,nj,si,sj)&&!near2(ni,nj,gi,gj))continue;
   const c=cost.get(k)+(di&&dj?Math.SQRT2:1)*cell;
   if(c<(cost.get(nk)??Infinity)){cost.set(nk,c);came.set(nk,k);open.push([c+h(ni,nj),ni,nj])}
  }
 }
 let way=[{x:a.x,z:a.z}];
 if(found){
  const cells=[];let k=gj*W+gi;
  while(k!==undefined){cells.push(k);k=came.get(k)}
  cells.reverse();
  for(const k2 of cells.slice(1,-1))way.push({x:cx(k2%W),z:cz(Math.floor(k2/W))});
  way.push({x:b.x,z:b.z});
 }else way.push({x:b.x,z:b.z});
 // String pulling: drop waypoints whose neighbours can see each other across open water.
 const seen=(p0,p1)=>{
  const d=Math.hypot(p1.x-p0.x,p1.z-p0.z),n=Math.max(1,Math.ceil(d/8));
  for(let t=1;t<n;t++){if(shut(roomAt(Math.round((p0.x+(p1.x-p0.x)*t/n-minx)/cell),Math.round((p0.z+(p1.z-p0.z)*t/n-minz)/cell))))return false}
  return true;
 };
 const pulled=[way[0]];
 for(let i=0;i<way.length-1;){
  let j=way.length-1;
  while(j>i+1&&!seen(way[i],way[j]))j--;
  pulled.push(way[j]);i=j;
 }
 // Hermite spline through the waypoints (tangents scaled to each segment, so uneven spacing never loops) at about 3 units.
 const spline=list=>{
  const pts=list.length<2?[way[0],way[way.length-1]]:list,out=[];
  const at=i=>pts[tvClamp(i,0,pts.length-1)];
  const dir=(u,v,len)=>{const dx=v.x-u.x,dz=v.z-u.z,l=Math.hypot(dx,dz)||1;return {x:dx/l*len,z:dz/l*len}};
  for(let s=0;s<pts.length-1;s++){
   const p0=at(s-1),p1=at(s),p2=at(s+1),p3=at(s+2),d=Math.hypot(p2.x-p1.x,p2.z-p1.z),n=Math.max(1,Math.ceil(d/3));
   const m1=dir(p0===p1?p1:p0,p2,d),m2=dir(p1,p3===p2?p2:p3,d);
   for(let j=0;j<n;j++){
    const t=j/n,t2=t*t,t3=t2*t,h00=2*t3-3*t2+1,h10=t3-2*t2+t,h01=-2*t3+3*t2,h11=t3-t2;
    out.push({x:h00*p1.x+h10*m1.x+h01*p2.x+h11*m2.x,z:h00*p1.z+h10*m1.z+h01*p2.z+h11*m2.z});
   }
  }
  out.push({x:b.x,z:b.z});return out;
 };
 const wet=sm=>sm.every((s,i)=>i<8||i>=sm.length-8||!shut(roomAt(Math.round((s.x-minx)/cell),Math.round((s.z-minz)/cell))));
 let samples=spline(pulled);
 // A shortcut that clips an island corner falls back to the grid route, which stays inside open cells.
 if(found&&!wet(samples))samples=spline(way);
 // Heights: blend the start and end heights, then keep above the seabed and over towers. The clearance is looked
 // at ahead (running maximum, then blurred) so the whale climbs a seamount or a skyline early and eases back down.
 const top=tvTop(L),total=samples.length,K=Math.min(40,Math.floor(total/3));
 const y0=Math.min(a.y,top),y1=Math.min(b.y,top);
 const need=samples.map(s=>{
  const r=roomAt(Math.round((s.x-minx)/cell),Math.round((s.z-minz)/cell)),f=bottomAt(s.x,s.z)+L*.1+3;
  return shut(r)?f:Math.max(f,r);
 });
 const win=14;
 let sm=need.map((v,i)=>{let m=v;for(let k=Math.max(0,i-win);k<=Math.min(total-1,i+win);k++)m=Math.max(m,need[k]);return m});
 for(let pass=0;pass<5;pass++)sm=sm.map((v,i)=>i&&i<total-1?(sm[i-1]+2*v+sm[i+1])/4:v);
 const yy=samples.map((s,i)=>{
  const u=i/Math.max(1,total-1);let y=y0+(y1-y0)*u;
  if(i<K){const e=(i/K)**2*(3-2*(i/K));y=y0+(y-y0)*e}
  if(total-1-i<K){const q=(total-1-i)/K,e=q*q*(3-2*q);y=y1+(y-y1)*e}
  return y;
 });
 // The ends sit at the real start and end heights; between them the clearance wins.
 for(let i=0;i<total;i++)samples[i].y=Math.min(Math.max(yy[i],sm[i]*.999,need[i]*(i===0?0:1)),top);
 for(let pass=0;pass<3;pass++)for(let i=1;i<total-1;i++)samples[i].y=Math.min(top,Math.max((samples[i-1].y+samples[i].y*2+samples[i+1].y)/4,need[i]));
 samples[0].y=Math.min(y0,top);
 const cum=[0];
 for(let i=1;i<total;i++)cum.push(cum[i-1]+Math.hypot(samples[i].x-samples[i-1].x,samples[i].y-samples[i-1].y,samples[i].z-samples[i-1].z));
 tvStats.planned++;
 const path={pts:samples,cum,len:cum[total-1],found,cells:W*H,waypoints:pulled.length};
 tvStats.lastPlan=path;return path;
}
// Position and tangent at arc length s.
function tvAlong(path,s,out={}){
 const cum=path.cum,pts=path.pts;s=tvClamp(s,0,path.len);
 let lo=0,hi=cum.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(cum[mid]<=s)lo=mid;else hi=mid}
 const a=pts[lo],b=pts[hi],span=cum[hi]-cum[lo]||1,u=(s-cum[lo])/span;
 out.x=a.x+(b.x-a.x)*u;out.y=a.y+(b.y-a.y)*u;out.z=a.z+(b.z-a.z)*u;
 // Tangent over a short window for a steady heading.
 const s0=Math.max(0,s-4),s1=Math.min(path.len,s+4);
 const q0=s0===s?a:tvAt2(path,s0),q1=s1===s?b:tvAt2(path,s1);
 out.tx=q1.x-q0.x;out.ty=q1.y-q0.y;out.tz=q1.z-q0.z;
 return out;
}
function tvAt2(path,s){
 const cum=path.cum,pts=path.pts;let lo=0,hi=cum.length-1;
 while(hi-lo>1){const mid=(lo+hi)>>1;if(cum[mid]<=s)lo=mid;else hi=mid}
 const a=pts[lo],b=pts[hi],u=(s-cum[lo])/((cum[hi]-cum[lo])||1);
 return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u};
}

// ---------------------------------------------------------------------------------------------
// A whale model pose (same fields gnWhale draws) and Sola's seat on its back.
function tvPose(w,t){
 const sp=gnSpecies[w.kind],still=!!preferences.motion;
 const speed=w.speed||0;
 return {x:w.x,y:w.y,z:w.z,yaw:w.yaw,pitch:w.pitch,roll:w.roll,L:w.L,kind:w.kind,calf:false,period:100,phi:.5,
  stroke:still?0:t*TAU/sp.beat*(1+Math.min(1,speed/20)*.6)+w.seed,amp:still?0:(.03+.006*Math.min(3,speed/6))*(.6+Math.min(1,speed/10)*.5),flap:still?0:Math.sin(t*.9+w.seed)*.8};
}
function tvSeat(o){
 const at=gnFrame(o),sh=gnShape(o.kind,.12),top=(sh.cy+sh.h)*o.L,P=at(0,top+.42,.12*o.L);
 return {x:P[0],y:P[1],z:P[2],fx:at.fwd[0],fy:at.fwd[1],fz:at.fwd[2]};
}
function tvNewWhale(f,x,y,z,yaw){
 const sp=gnSpecies[f.kind],L=sp.length*(f.kind==='humpback'?.9:.82); // friends are young adults: a bit under the full body
 return {kind:f.kind,id:f.id,name:f.name,L,x,y,z,yaw,pitch:0,roll:0,speed:0,seed:tvHash(f.id)*10};
}

// ---------------------------------------------------------------------------------------------
// Starting a trip.
function tvPickFriend(){
 const ready=tvFriends().filter(tvReady);
 if(!ready.length)return null;
 ready.sort((a,b)=>(a.home?Math.hypot(a.home.x-p.x,a.home.z-p.z):500)-(b.home?Math.hypot(b.home.x-p.x,b.home.z-p.z):500));
 return ready[0];
}
function travelStart(destId){
 tvSync();
 if(tvBusy()){tvNote('A whale is already on its way','Ein Wal ist schon unterwegs',3);return false}
 const r=tvBlockedReason();if(r){tvNoticeBlocked(r);return false}
 const dest=tvDests().find(d=>d.id===destId)||travelDestinations().find(d=>d.id===destId);
 if(!dest){tvNote('Unknown destination','Unbekanntes Ziel',3);return false}
 if(Math.hypot(dest.x-p.x,dest.z-p.z)<tvMinTrip){tvNote('That is close enough to swim','Das ist nah genug zum Schwimmen',3);return false}
 const friends=tvFriends();
 if(!friends.length){tvNote('No whale friend yet · Sing to a whale: swim close, hold E','Noch kein Walfreund · Sing einem Wal vor: nah heranschwimmen, E halten',5);return false}
 const f=tvPickFriend();
 if(!f){
  const wait=Math.ceil(Math.min(...friends.map(x=>(tvCool.get(x.id)||0)-tvClock)));
  tvNote('Your whale friends are resting · ready in '+Math.floor(wait/60)+':'+String(wait%60).padStart(2,'0'),'Deine Walfreunde ruhen sich aus · bereit in '+Math.floor(wait/60)+':'+String(wait%60).padStart(2,'0'),4);return false;
 }
 // The whale comes from the direction of its home waters (or a hashed bearing), 240-440 units out.
 const homeAngle=f.home?Math.atan2(f.home.x-p.x,f.home.z-p.z):tvHash(f.id)*TAU,dist=f.home?tvClamp(Math.hypot(f.home.x-p.x,f.home.z-p.z),240,440):300;
 let sx=p.x,sz=p.z;
 for(let k=0;k<12;k++){
  const a=homeAngle+k*.5*(k%2?1:-1),x=p.x+Math.sin(a)*dist,z=p.z+Math.cos(a)*dist;
  sx=x;sz=z;if(typeof sfClear!=='function'||sfClear(x,z,12))break;
 }
 const w=tvNewWhale(f,sx,tvClamp(p.y,bottomAt(sx,sz)+12,seaLevel-12),sz,Math.atan2(p.x-sx,p.z-sz));
 tvCall={dest,f,w,t:0,phase:'call',wait:0,eta:dist/tvCallSpeed};
 tvSel=dest.id;tvStats.calls++;
 if(typeof playFoley==='function')playFoley('whaleCall',p,2.4,300,false,1.5);
 if(typeof lock!=='undefined')lock=null;
 tvBadge(true);
 tvNote(f.name+' hears your song · '+tvKindName(f.kind)+' arrives in about '+Math.round(dist/tvCallSpeed)+' s','Der Gesang erreicht '+f.name+' · '+tvKindName(f.kind)+' kommt in etwa '+Math.round(dist/tvCallSpeed)+' s',6);
 return true;
}
function travelCancel(reason){
 if(tvCall&&!tvRide){
  tvLeaving={w:tvCall.w,age:0,speed:tvCall.w.speed};tvCall=null;
  clearQuestBadge('whale/travel');
  if(reason)tvNote(reason==='fight'?'The whale turns back':'The whale swims off','Der Wal dreht ab',3);
  return true;
 }
 if(tvRide)return tvEndRide(reason||'cancel');
 return false;
}
function tvBadge(force){
 if(typeof setQuestBadge!=='function')return;
 const c=tvCall,r=tvRide;
 if(!c&&!r){clearQuestBadge('whale/travel');return}
 const dest=(c||r).dest,name=(c||r).f.name;
 let detail;
 if(r&&r.phase==='ride')detail=mt('Riding with '+name+' · '+Math.max(0,Math.round((r.path.len-r.s)*metersPerUnit))+' m to go · hold E to let go','Mit '+name+' unterwegs · noch '+Math.max(0,Math.round((r.path.len-r.s)*metersPerUnit))+' m · E halten zum Loslassen');
 else if(r)detail=mt('Climbing onto '+name,'Aufsteigen auf '+name);
 else detail=mt(name+' is swimming to you · about '+Math.max(1,Math.round(Math.hypot(c.w.x-p.x,c.w.z-p.z)/tvCallSpeed))+' s','Auf dem Weg zu dir: '+name+' · etwa '+Math.max(1,Math.round(Math.hypot(c.w.x-p.x,c.w.z-p.z)/tvCallSpeed))+' s');
 if(!force&&time-tvBadgeAt<.5)return;
 tvBadgeAt=time;
 setQuestBadge({id:'whale/travel',kind:'travel',priority:6,title:mt('Whale song · '+dest.label,'Walgesang · '+dest.label),detail,target:{x:dest.x,y:dest.y,z:dest.z},marker:true});
}

// ---------------------------------------------------------------------------------------------
// Per-frame logic. tickTravel runs from tickGiants (inside update); the ride itself is driven by the
// update wrapper below so the player is placed before and after the normal tick.
function tickTravel(dt){
 tvSync();tvInstall();
 tvClock+=dt;
 if(tvSong)tvSingTick(dt);
 if(tvCall)tvCallTick(dt);
 if(tvLeaving){const l=tvLeaving;l.age+=dt;l.speed*=Math.exp(-dt*.3);const w=l.w;w.pitch+=(-.32-w.pitch)*(1-Math.exp(-dt*1.2));w.x+=Math.sin(w.yaw)*Math.cos(w.pitch)*Math.max(4,l.speed)*dt;w.z+=Math.cos(w.yaw)*Math.cos(w.pitch)*Math.max(4,l.speed)*dt;w.y+=Math.sin(w.pitch)*Math.max(4,l.speed)*dt;if(l.age>9||w.y<bottomAt(w.x,w.z)+2)tvLeaving=null}
 if(tvBusy())tvBadge(false);
 tvSurveyUi();
}
function tvCallTick(dt){
 const c=tvCall;if(!c||c.phase!=='call')return;
 const w=c.w;c.t+=dt;
 const blocked2=tvBlockedReason();
 const tx=p.x,tz=p.z,ty=tvClamp(p.y-1,bottomAt(w.x,w.z)+w.L*.15+3,seaLevel-(w.L*.12+5));
 const dx=tx-w.x,dy=ty-w.y,dz=tz-w.z,d=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dz);
 const stop=w.L*.55+4;
 // Hold off when a fight breaks out; give up after a while.
 if(blocked2&&d<stop+30){c.wait+=dt;w.speed*=Math.exp(-dt*1.5);if(c.wait>90){travelCancel('fight');return}}
 else c.wait=Math.max(0,c.wait-dt);
 const want=blocked2&&d<stop+30?0:d>60?tvCallSpeed:Math.max(2.5,tvCallSpeed*d/60);
 w.speed+=(want-w.speed)*(1-Math.exp(-dt*1.3));
 const yawT=Math.atan2(dx,dz),pitchT=tvClamp(Math.atan2(dy,Math.max(1,flat)),-.45,.45);
 const dyaw=tvWrap(yawT-w.yaw);
 w.yaw=tvWrap(w.yaw+dyaw*(1-Math.exp(-dt*1.6)));
 w.pitch+=(pitchT-w.pitch)*(1-Math.exp(-dt*1.2));
 w.roll+=(tvClamp(-dyaw*.6,-.25,.25)-w.roll)*(1-Math.exp(-dt*2));
 const step=w.speed*dt;
 w.x+=Math.sin(w.yaw)*Math.cos(w.pitch)*step;w.z+=Math.cos(w.yaw)*Math.cos(w.pitch)*step;w.y+=Math.sin(w.pitch)*step;
 // Rising call as it nears.
 if(d<110&&!c.called){c.called=true;if(typeof playFoley==='function')playFoley(gnSpecies[w.kind].calls,w,3.2,300,false,gnSpecies[w.kind].callRate)}
 if(d<stop&&!blocked2&&c.t>.5)tvMount();
}
// ---- Mounting, riding, releasing ---------------------------------------------------------------
function tvMount(){
 const c=tvCall;if(!c)return;
 const w=c.w,L=w.L;
 // Plan from the seat position at the start heading; the whale is positioned under Sola in the mount phase.
 const seat0=tvSeat(tvPose({...w,yaw:w.yaw,pitch:0,roll:0},time));
 const A={x:seat0.x-w.x,y:seat0.y-w.y,z:seat0.z-w.z};
 // Lift Sola a little when she floats near the seabed so the whale does not start inside it.
 const lift=Math.max(0,bottomAt(p.x-A.x,p.z-A.z)+L*.1+3-(p.y-A.y));
 const from={x:p.x-A.x,y:p.y-A.y+lift,z:p.z-A.z},to={x:c.dest.x,y:c.dest.y,z:c.dest.z};
 from.y=Math.min(from.y,tvTop(L));
 const path=tvPlan(from,to,L);
 const cruise=tvClamp(path.len/38,22,30);
 tvCall=null;
 tvRide={f:c.f,dest:c.dest,w,path,s:0,v:0,cruise,lift,phase:'mount',t:0,P0:{x:p.x,y:p.y,z:p.z},W0:{x:w.x,y:w.y,z:w.z},yaw0:w.yaw,
  breath0:breath,seed:tvHash(c.f.id)*TAU,letgo:0,yawStart:path.len>1?Math.atan2(path.pts[Math.min(path.pts.length-1,3)].x-path.pts[0].x,path.pts[Math.min(path.pts.length-1,3)].z-path.pts[0].z):w.yaw};
 tvStats.rides++;
 cancelFire&&cancelFire();if(typeof lock!=='undefined')lock=null;
 if(typeof dodge!=='undefined')dodge=0;if(typeof boost!=='undefined')boost=0;
 if(typeof releaseFire==='function')try{releaseFire('keyboard')}catch(e){}
 // Camera: three-quarter view from behind and above; the mouse can swing it.
 manualYaw=tvWrap(tvRide.yawStart+.75);manualPitch=.12;
 tvNote('Sola grips '+c.f.name+'’s back · look around with the mouse','Sola hält sich an '+c.f.name+' fest · Maus bewegt die Kamera',4);
 if(typeof playFoley==='function')playFoley('whaleBlow',{x:p.x,y:seaLevel,z:p.z},1.4,150);
}
function tvEndRide(reason){
 const r=tvRide;if(!r)return false;
 const hurt=reason==='hurt'||reason==='death';
 tvRide=null;
 const w=r.w;
 if(reason==='arrive'){
  tvCool.set(r.f.id,tvClock+tvRest);
 }else{
  // Let go anywhere: Sola drops from the whale where she sits.
  if(!hurt&&typeof blocked==='function'&&reason!=='reset'){const spot=tvSafeSpot(p.x,p.y,p.z);p.x=spot.x;p.y=spot.y;p.z=spot.z}
  tvCool.set(r.f.id,tvClock+tvRest*.4);
 }
 p.vx=p.vy=p.vz=0;
 tvLeaving={w,age:0,speed:Math.max(4,w.speed)};
 clearQuestBadge('whale/travel');
 if(typeof removeMarker==='function')removeMarker('quest/whale/travel');
 tvBlend=Math.min(tvBlend,1);
 if(reason==='arrive'){
  tvNote('Arrived · '+r.dest.label+' · '+r.f.name+' dives away and rests for a while','Angekommen · '+r.dest.label+' · '+r.f.name+' taucht ab und ruht sich aus',6);
  if(typeof playFoley==='function')playFoley(gnSpecies[w.kind].calls,w,3.2,300,false,gnSpecies[w.kind].callRate);
  if(typeof saveCampaign==='function')saveCampaign(true);
 }else if(reason==='cancel'||reason==='letgo')tvNote('You let go of the whale','Du lässt den Wal los',3);
 else if(hurt)tvNote('Something struck Sola · she lost her grip','Etwas hat Sola getroffen · sie verliert den Halt',4);
 else if(reason==='pause'){/* silent */}
 return true;
}
function tvSafeSpot(x,y,z){
 if(!blocked(x,z,.6,y))return {x,y,z};
 for(let r=1.5;r<=9;r+=1.5)for(let k=0;k<8;k++){
  const a=k*TAU/8,nx=x+Math.cos(a)*r,nz=z+Math.sin(a)*r;
  for(const dy of [0,2,-2,4]){if(!blocked(nx,nz,.6,y+dy))return {x:nx,y:y+dy,z:nz}}
 }
 return {x,y:Math.min(seaLevel-1,y+8),z};
}
// Before the normal update: advance the whale and place Sola on it.
function tvRideStep(dt){
 const r=tvRide,w=r.w;
 r.t+=dt;
 const held=typeof keys!=='undefined'&&keys.has('KeyE');
 r.letgo=held?r.letgo+dt:Math.max(0,r.letgo-dt*2);
 if(r.letgo>=tvLetGoSeconds){tvEndRide('letgo');return false}
 // Whalers hunting nearby end the trip: the whale will not swim into harpoons.
 if(r.phase!=='release'&&typeof whalingActive==='function'&&whalingActive()){tvNote('Whalers ahead · the whale sets Sola down','Walfänger voraus · der Wal setzt Sola ab',5);tvEndRide('whalers');return false}
 if(typeof keys!=='undefined')for(const k of [...keys])if(k!=='KeyE')keys.delete(k);
 if(typeof lock!=='undefined')lock=null;
 if(r.phase==='mount'){
  const u=tvClamp(r.t/1.8,0,1),e=u*u*(3-2*u);
  const yaw=tvWrap(r.yaw0+tvWrap(r.yawStart-r.yaw0)*e);
  w.yaw=yaw;w.pitch=0;w.roll=0;w.speed=0;
  const seat=tvSeat(tvPose({...w,yaw,pitch:0,roll:0},time)),A={x:seat.x-w.x,y:seat.y-w.y,z:seat.z-w.z};
  w.x=r.W0.x+(r.P0.x-A.x-r.W0.x)*e;w.y=r.W0.y+(r.P0.y+r.lift-A.y-r.W0.y)*e;w.z=r.W0.z+(r.P0.z-A.z-r.W0.z)*e;
  tvBlend=e;
  // Sola stays where she is (a little lifted off the seabed); the whale glides up beneath her.
  p.x=r.P0.x;p.y=r.P0.y+r.lift*e;p.z=r.P0.z;p.vx=p.vy=p.vz=0;p.dx=Math.sin(yaw);p.dy=0;p.dz=Math.cos(yaw);
  if(typeof swimYaw!=='undefined')swimYaw=yaw;
  breath=Math.max(breath,r.breath0);
  if(u>=1){r.phase='ride';r.t=0;r.W0=null}
  return true;
 }
 const remain=r.path.len-r.s;
 if(r.phase==='ride'){
  const accel=Math.min(1,r.t/3.5),brake=Math.sqrt(Math.max(0,2*9*remain))+2.5;
  r.v=Math.min(r.cruise*accel+(1-accel)*4,brake);
  r.s+=r.v*dt;
  if(r.s>=r.path.len-.2){r.s=r.path.len;r.phase='release';r.t=0;r.from={x:p.x,y:p.y,z:p.z}}
 }else{ // release: the whale glides the last stretch, Sola slips off toward the exit
  r.v=Math.max(1.5,r.v*Math.exp(-dt*1.6));
 }
 const o=tvAlong(r.path,r.s,tvRideTmp),tl=Math.hypot(o.tx,o.tz)||1;
 const yawT=Math.atan2(o.tx,o.tz),pitchT=tvClamp(Math.atan2(o.ty,tl),-.6,.6),dyaw=tvWrap(yawT-w.yaw);
 w.yaw=tvWrap(w.yaw+dyaw*(1-Math.exp(-dt*5)));
 w.pitch+=(pitchT-w.pitch)*(1-Math.exp(-dt*3));
 w.roll+=(tvClamp(-dyaw*2.2,-.28,.28)+(preferences.motion?0:.05*Math.sin(r.t*.7+r.seed))-w.roll)*(1-Math.exp(-dt*2.5));
 w.x=o.x;w.y=o.y;w.z=o.z;w.speed=r.v;
 if(r.phase==='release'){
  const u=tvClamp(r.t/2,0,1),e=u*u*(3-2*u),seat=tvSeat(tvPose(w,time)),spot=tvSafeSpot(r.dest.x,Math.min(r.dest.y,seaLevel-1.5),r.dest.z);
  p.x=seat.x+(spot.x-seat.x)*e;p.y=seat.y+(spot.y-seat.y)*e;p.z=seat.z+(spot.z-seat.z)*e;
  tvBlend=1-e;
  if(u>=1){tvEndRide('arrive');p.x=spot.x;p.y=spot.y;p.z=spot.z;return false}
  return true;
 }
 tvBlend=1;
 tvPlaceSola(w,r);
 return true;
}
const tvRideTmp={};
function tvPlaceSola(w,r){
 const seat=tvSeat(tvPose(w,time));
 p.x=seat.x;p.y=seat.y;p.z=seat.z;p.vx=p.vy=p.vz=0;p.dx=seat.fx;p.dy=seat.fy;p.dz=seat.fz;
 if(typeof swimYaw!=='undefined')swimYaw=w.yaw;
 if(typeof airborne!=='undefined')airborne=false;
 if(r)breath=Math.max(breath,r.breath0);
}
// After the normal update: re-apply the seat and pull the camera back for the wide shot.
function tvRidePost(dt){
 const r=tvRide;if(!r)return;
 const w=r.w;
 if(r.phase==='ride')tvPlaceSola(w,r);else{p.vx=p.vy=p.vz=0;if(r.phase==='mount'){p.x=r.P0.x;p.z=r.P0.z;p.y=r.P0.y+r.lift*tvBlend}}
 breath=Math.max(breath,r.breath0);breathDamage=0;
 if(typeof hurt!=='undefined')hurt=Math.max(hurt,0);
 if(typeof swimSpeed!=='undefined')swimSpeed*=.2;
 tvCamera(w,tvBlend);
}
function tvCamera(w,blend){
 if(blend<=0)return;
 const R=Math.max(9,w.L*.95+7),arm=9+(R-9)*blend;
 if(typeof cameraArm!=='undefined')cameraArm=arm;
 const lift=arm*Math.sin(viewPitch),reach=Math.sqrt(Math.max(1,arm*arm-lift*lift));
 let cx=p.x-reach*Math.sin(viewYaw),cy=p.y+lift,cz=p.z-reach*Math.cos(viewYaw);
 cy=Math.min(cy,seaLevel-1.1);
 const floor=bottomAt(cx,cz)+.9;if(cy<floor)cy=Math.min(floor,seaLevel-1.1);
 // Blend from the ordinary chase camera set by the normal update.
 cam.x=cam.x+(cx-cam.x)*blend;cam.y=cam.y+(cy-cam.y)*blend;cam.z=cam.z+(cz-cam.z)*blend;
}
// ---- Hooks (installed once, lazily, when every script has loaded) ------------------------------
function tvInstall(){
 if(tvHooked)return;
 tvHooked=true;
 const wrap=(name,make)=>{if(typeof globalThis[name]==='function'){const base=globalThis[name];globalThis[name]=make(base)}};
 wrap('update',base=>function(dt){
  tvSync();
  if(!tvRide)return base.apply(this,arguments);
  if(mode!=='play'){tvEndRide('pause');return base.apply(this,arguments)}
  if(!tvRideStep(dt))return base.apply(this,arguments);
  const r=base.apply(this,arguments);
  if(tvRide)tvRidePost(dt);
  else if(tvBlend>0){tvBlend=Math.max(0,tvBlend-dt*1.2);if(tvLeaving)tvCamera(tvLeaving.w,tvBlend)}
  return r;
 });
 wrap('damage',base=>function(){
  const r=base.apply(this,arguments);
  if(r&&tvRide)tvEndRide('hurt');
  return r;
 });
 wrap('overlay',base=>function(next){
  if(next!=='play'){if(tvRide)tvEndRide('pause');if(tvCall)travelCancel('pause');tvSong=null}
  return base.apply(this,arguments);
 });
 wrap('reset',base=>function(){tvResetState();return base.apply(this,arguments)});
 // Attacks and dashes are off while riding.
 for(const name of ['beginFire','tailWhip','waterShot','changeLock','cycleSuit'])wrap(name,base=>function(){if(tvRide)return false;return base.apply(this,arguments)});
 wrap('press',base=>function(code){
  if(tvRide&&!['KeyM','KeyB','KeyZ','KeyX','KeyV','KeyN','KeyI','KeyE','KeyJ','Enter'].includes(code))return;
  if(code==='KeyJ'||code==='Enter'){if(tvKey(code))return}
  return base.apply(this,arguments);
 });
 if(typeof supported!=='undefined'&&supported.add){supported.add('KeyJ');supported.add('Enter')}
}
// J: open the chart on the whale stops and cycle them. Enter: call the whale for the selected stop.
function tvKey(code){
 if(typeof surveyMode==='undefined')return false;
 if(code==='KeyJ'){
  if(tvRide||choir)return true;
  if(!tvFriends().length){tvNote('Sing to a whale first: swim close and hold E','Sing zuerst einem Wal vor: nah heranschwimmen und E halten',4);return true}
  if(surveyMode!==2){surveyMode=2;surveyVisible=true;byId('survey').hidden=false;byId('survey').classList.add('chart')}
  const d=travelSelect(1);
  if(d)tvNote('Whale stop · '+d.label+' · '+Math.round(d.dist*metersPerUnit)+' m · Enter to call a whale','Walziel · '+d.label+' · '+Math.round(d.dist*metersPerUnit)+' m · Enter ruft einen Wal',4);
  else tvNote('No whale stops to visit yet','Noch keine Walziele',3);
  return true;
 }
 if(code==='Enter'){
  if(surveyMode===2&&tvSel&&!tvBusy()){travelStart(tvSel);return true}
  return false;
 }
 return false;
}

// ---------------------------------------------------------------------------------------------
// Drawing: the whale itself (while calling, riding or leaving) and the song ring.
function drawTravel(){
 if(choir)return;
 const list=[];
 if(tvCall)list.push(tvCall.w);
 if(tvRide)list.push(tvRide.w);
 if(tvLeaving)list.push(tvLeaving.w);
 for(const w of list){
  const d=Math.hypot(w.x-cam.x,w.y-cam.y,w.z-cam.z),limit=Math.min(drawDistance,gnRange);
  if(d>limit+w.L||!attends(w.x,w.y,w.z,w.L*.62,limit))continue;
  const o=tvPose(w,time),q=d/w.L,lod=economy||preferences.quality==='fast'?Math.max(1,q<5?1:2):q<2.6?0:q<6.5?1:2;
  gnWhale(o,lod,w.seed);
  if(lod<2&&w.y>seaLevel-w.L*.35)gnSpout(Object.assign(o,{phi:.03,period:100}),gnSpecies[w.kind]);
 }
 if(tvSong){
  // The song ring: a camera-facing hoop around Sola that closes as the song fills.
  const s=tvSong,n=36,fill=Math.round(n*tvClamp(s.t,0,1)),r=1.9+.12*Math.sin(time*6);
  for(let i=0;i<n;i++){
   const a=i/n*TAU-TAU/4,b=a+TAU/n*.82,on=i<fill,d=on?.2:.07;
   const pt=(ang,dd)=>[p.x+Math.cos(ang)*dd*yawCos,p.y+.4+Math.sin(ang)*dd,p.z-Math.cos(ang)*dd*yawSin];
   polygon([pt(a,r),pt(b,r),pt(b,r+d),pt(a,r+d)],on?'#bff6ff':'#6fb8c9a0',null,null,surface.light);
  }
 }
}

// ---------------------------------------------------------------------------------------------
// Chart: whale marks, selectable stops, and the Travel bar under the map.
function travelChart(g,v){
 const friends=tvFriends();
 if(!friends.length&&!tvBusy())return;
 const now=performance.now()/1000;
 for(const f of friends){
  if(!f.home)continue;
  tvWhaleGlyph(g,v.x(f.home.x),v.z(f.home.z),.9);
 }
 const sel=tvDests().find(d=>d.id===tvSel);
 for(const d of tvDests()){
  const x=v.x(d.x),y=v.z(d.z),on=d.id===tvSel;
  g.strokeStyle=on?'#bff6ff':'rgba(159,232,255,.55)';g.lineWidth=on?1.8:1;
  g.beginPath();g.arc(x,y,on?6.5+Math.sin(now*4):5,0,TAU);g.stroke();
 }
 if(sel){
  g.strokeStyle='#bff6ff';g.lineWidth=1.3;g.setLineDash([2,4]);g.beginPath();g.moveTo(v.x(p.x),v.z(p.z));g.lineTo(v.x(sel.x),v.z(sel.z));g.stroke();g.setLineDash([]);
 }
 if(tvCall||tvRide){const w=(tvCall||tvRide).w;tvWhaleGlyph(g,v.x(w.x),v.z(w.z),1.3,'#ffffff')}
}
function tvWhaleGlyph(g,x,y,k,color='#bfe9ff'){
 g.save();g.translate(x,y);g.scale(k,k);
 g.fillStyle=color;g.strokeStyle='#07161c';g.lineWidth=.8;
 g.beginPath();g.ellipse(0,0,4.6,2.1,0,0,TAU);g.fill();g.stroke();
 g.beginPath();g.moveTo(4,0);g.lineTo(7,-2.4);g.lineTo(7,2.4);g.closePath();g.fill();
 g.restore();
}
function tvEnsureUi(){
 if(tvUi!==undefined)return tvUi;
 tvUi=null;
 try{
  const survey=byId('survey'),legend=byId('surveyLegend'),canvas=byId('surveyCanvas');
  if(!survey||!legend||typeof document.createElement!=='function'||typeof survey.insertBefore!=='function')return tvUi;
  const bar=document.createElement('div');bar.id='travelBar';bar.hidden=true;
  const info=document.createElement('span');info.id='travelInfo';
  const next=document.createElement('button');next.type='button';next.id='travelNext';
  const go=document.createElement('button');go.type='button';go.id='travelGo';
  bar.append(info,next,go);
  survey.insertBefore(bar,legend);
  const style=document.createElement('style');
  style.textContent='#travelBar{display:flex;gap:8px;align-items:center;margin:6px 0 2px;font-size:.78rem;color:#cfe6dc;pointer-events:auto}#travelBar[hidden]{display:none}#travelInfo{flex:1;min-width:0;line-height:1.3}#travelBar button{min-height:32px;padding:4px 12px;font-size:.8rem}#survey.chart #surveyCanvas{pointer-events:auto;cursor:crosshair}';
  (document.head||document.body).append(style);
  next.onclick=()=>{travelSelect(1);tvSurveyUi(true)};
  go.onclick=()=>{if(tvSel)travelStart(tvSel);tvSurveyUi(true)};
  if(canvas&&canvas.addEventListener)canvas.addEventListener('click',e=>{
   if(surveyMode!==2||!tvFriends().length)return;
   const rect=canvas.getBoundingClientRect(),k=640/Math.max(1,rect.width),mx=(e.clientX-rect.left)*k,my=(e.clientY-rect.top)*k;
   let best=null,bd=18;
   for(const d of tvDests()){const dd=Math.hypot(chartView.x(d.x)-mx,chartView.z(d.z)-my);if(dd<bd){bd=dd;best=d}}
   if(best){tvSel=best.id;tvSurveyUi(true)}
  });
  tvUi={bar,info,next,go};
 }catch(e){tvUi=null}
 return tvUi;
}
function tvSurveyUi(force){
 const ui=tvEnsureUi();if(!ui)return;
 const show=typeof surveyVisible!=='undefined'&&surveyVisible&&surveyMode===2&&!tutorialActive&&!choir;
 const friends=show?tvFriends():[];
 const sel=show?tvDests().find(d=>d.id===tvSel):null;
 const key=[show,friends.length,tvSel,!!tvCall,!!tvRide,preferences.language,Math.floor(tvClock/2),sel?Math.round(sel.dist/10):0].join('|');
 if(!force&&key===tvUiKey)return;
 tvUiKey=key;
 ui.bar.hidden=!show;
 if(!show)return;
 const ready=friends.filter(tvReady).length;
 let text;
 if(!friends.length)text=mt('Whale song · swim close to a whale and hold E to make a friend. Friends carry you between places you have found.','Walgesang · schwimm nah an einen Wal heran und halte E, um Freundschaft zu schließen. Freunde tragen dich zu bekannten Orten.');
 else if(tvRide)text=mt('Riding · Hold E to let go','Auf dem Wal · E halten zum Loslassen');
 else if(tvCall)text=mt('A whale is on its way','Ein Wal ist unterwegs');
 else if(!ready)text=mt('Your whale friends are resting','Deine Walfreunde ruhen sich aus');
 else if(sel)text=mt('Whale ride to ','Walreise nach ')+sel.label+' · '+Math.round(sel.dist*metersPerUnit)+' m · '+ready+' '+mt(ready>1?'friends ready':'friend ready',ready>1?'Freunde bereit':'Freund bereit');
 else text=mt('Whale song · choose a stop: J or click a ring on the map','Walgesang · Ziel wählen: J oder Ring auf der Karte anklicken');
 ui.info.textContent=text;
 ui.next.textContent=mt('Next stop (J)','Nächstes Ziel (J)');
 ui.go.textContent=mt('Call a whale (Enter)','Wal rufen (Enter)');
 ui.go.disabled=!sel||!ready||tvBusy();ui.next.disabled=!friends.length||tvBusy();
}

// ---------------------------------------------------------------------------------------------
// Journal: a "Whale song" section with the friends and a Travel button per stop.
function travelJournal(body){
 if(choir||typeof document.createElement!=='function')return;
 try{
  const friends=tvFriends(),title=document.createElement('h3');
  title.textContent=mt('Whale song · fast travel','Walgesang · Schnellreise')+' · '+friends.length;
  body.append(title);
  const intro=document.createElement('p');
  intro.textContent=friends.length?
   mt('Your whale friends carry Sola to any place she has found. Calling takes about half a minute; each friend rests five minutes after a trip. Not available in fights or boss arenas.','Deine Walfreunde tragen Sola zu jedem bekannten Ort. Der Ruf dauert etwa eine halbe Minute; jeder Freund ruht danach fünf Minuten. Nicht im Kampf oder in Bosskammern.'):
   mt('Swim close to a great whale (blue, fin, humpback or sperm whale) and hold E for three seconds to sing to it. A whale that answers becomes a friend and will carry you between harbours.','Schwimm nah an einen großen Wal (Blau-, Finn-, Buckel- oder Pottwal) und halte E drei Sekunden gedrückt, um ihm vorzusingen. Antwortet er, wird er dein Freund und trägt dich zwischen Häfen.');
  body.append(intro);
  for(const f of friends){
   const line=document.createElement('p'),wait=Math.ceil((tvCool.get(f.id)||0)-tvClock);
   line.textContent='♪ '+f.name+' · '+tvKindName(f.kind)+(f.rescued?' · '+mt('rescued from the whalers','von den Walfängern gerettet'):'')+' · '+(wait>0?mt('resting','ruht')+' '+Math.floor(wait/60)+':'+String(wait%60).padStart(2,'0'):mt('ready','bereit'));
   body.append(line);
  }
  if(!friends.length)return;
  const reason=tvBlockedReason();
  for(const d of tvDests()){
   const row=document.createElement('article'),h=document.createElement('h3'),detail=document.createElement('p'),button=document.createElement('button');
   h.textContent=d.label;detail.textContent=Math.round(d.dist*metersPerUnit)+' m '+(typeof bearing==='function'?bearing(d.x-p.x,d.z-p.z):'');
   button.type='button';button.textContent=d.dist<tvMinTrip?mt('Close by','Ganz nah'):mt('Call a whale','Wal rufen');
   button.disabled=d.dist<tvMinTrip||!!reason||tvBusy();
   button.onclick=()=>{byId('journal').close();travelStart(d.id)};
   row.append(h,detail,button);body.append(row);
  }
 }catch(e){}
}
