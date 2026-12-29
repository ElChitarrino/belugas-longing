'use strict';
// Poisonous fish, the poison status and electric jellyfish (round 8, feedback rows 38 and 39).
//  - Pufferfish drift in the shallows and reefs. They swell into a spiked ball when Sola comes within 7 units;
//    touching a swollen one poisons her. Popping one (melee or a shot) releases a toxin cloud.
//  - Lionfish ("Tigerfisch") hover over reefs. Touch them or come too close and they flare their fan and fire a
//    volley of three venomous spines.
//  - Stonefish lie camouflaged on the seabed and sting whoever swims over them.
//  - Poison: 1 health every 3 s for 2 / 3 / 4 hits (Easy / Medium / Hard), never lethal. A Kelp Salve cures it, so
//    does a harbour; a small green droplet badge in the left column shows the time left.
//  - The ambient jellyfish (water-effects.js) are electric: touch zaps for 1 heart with a 2 s cooldown per jelly
//    and a half-second slow; a pulsing ring warns from 6 units; killing one releases a burst that stuns enemies
//    within 3 units. The volt suit absorbs the jolt and charges.
// All placement is stateless: hashed cells with their own salts (2100 and up). oceanChunk() is never touched.
const hzSpec={puffer:{cell:40,salt:2100,rate:.3},lion:{cell:56,salt:2140,rate:.26},stone:{cell:36,salt:2180,rate:.28}};
const hzPoison={hits:0,tick:0,cure:0},hzFish=new Map(),hzJellyCd=new Map();
let hzSeed=null,hzCells=new Map(),hzClouds=[],hzSpines=[],hzArcs=[],hzStun=0,hzCloudCd=0,hzRegistered=false,hzBadgeEl=null,hzBadgeSig='',hzWarn=[];
const hzDrawStats={prims:0,fish:0,arcs:0},hzTmp={x:0,y:0,z:0,size:1,beat:0,tint:0,k:0},hzPose={x:0,y:0,z:0,size:1,ang:0};
function hzSync(){
 if(hzSeed===worldSeed)return;
 hzSeed=worldSeed;hzCells=new Map();hzFish.clear();hzJellyCd.clear();
}
function hzReset(){
 hzSeed=null;hzCells=new Map();hzFish.clear();hzJellyCd.clear();hzClouds=[];hzSpines=[];hzArcs=[];hzStun=0;hzCloudCd=0;hzWarn=[];
 hzPoison.hits=0;hzPoison.tick=0;hzPoison.cure=0;hzBadgeSig='';
 hzPaintBadge();
}
const hzId=(kind,gx,gz,j)=>'ambient/'+kind+'/'+gx+'/'+gz+'/'+j;
// ---------- poison status ----------
function poisoned(){return hzPoison.hits>0}
function poisonHitsFor(){return ({easy:2,medium:3,hard:4})[difficulty().id]||3}
// Seconds until the poison runs out.
function poisonLeft(){return hzPoison.hits>0?hzPoison.tick+(hzPoison.hits-1)*3:0}
function applyPoison(hits=poisonHitsFor()){
 if(tutorialActive||choir)return false;
 const was=hzPoison.hits>0;
 hzPoison.hits=Math.max(hzPoison.hits,Math.min(4,hits));
 if(!was){
  hzPoison.tick=3;
  if(typeof announce==='function')announce(mt('Poisoned · A Kelp Salve or a harbour will cure it','Vergiftet · Tangsalbe oder ein Hafen heilt dich'),4);
 }else hzPoison.tick=Math.max(hzPoison.tick,2);
 hzPaintBadge();
 return true;
}
function curePoison(){
 if(!hzPoison.hits)return false;
 hzPoison.hits=0;hzPoison.tick=0;hzPoison.cure=1;
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#9dffb0',8);
 hzPaintBadge();
 return true;
}
function tickPoison(dt){
 if(!hzPoison.hits)return;
 if(typeof near==='function'&&typeof refuge!=='undefined'&&near(refuge,4)||typeof cityContact==='function'&&cityContact()){curePoison();if(typeof announce==='function')announce(mt('The harbour air clears the poison','Die Hafenluft treibt das Gift aus'),3);return}
 hzPoison.tick-=dt;
 if(hzPoison.tick>0){hzPaintBadge();return}
 hzPoison.tick+=3;hzPoison.hits--;
 // Poison hurts but never kills: it stops at the last heart.
 if(health>1&&typeof damage==='function')damage('poison',1);
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#8fe06a',5);
 if(!hzPoison.hits){hzPoison.tick=0;if(typeof announce==='function')announce(mt('The poison wears off','Das Gift lässt nach'),2.5)}
 hzPaintBadge();
}
// The badge sits in the left column under the vitals (tunnels.css).
function hzPaintBadge(){
 if(typeof document==='undefined'||typeof document.createElement!=='function')return;
 const on=hzPoison.hits>0,left=Math.ceil(poisonLeft()),sig=on?String(left)+':'+hzPoison.hits:'';
 if(sig===hzBadgeSig&&hzBadgeEl)return;
 if(!hzBadgeEl){
  if(!on)return;
  const col=typeof document.querySelector==='function'?document.querySelector('.leftcol'):null;
  if(!col||typeof col.append!=='function')return;
  hzBadgeEl=document.createElement('div');hzBadgeEl.id='poisonBadge';
  if(typeof hzBadgeEl.setAttribute==='function'){hzBadgeEl.setAttribute('role','status');hzBadgeEl.setAttribute('aria-live','off')}
  hzBadgeEl.innerHTML='<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 1C8 1 2 8.4 2 12.6A6 6 0 0 0 14 12.6C14 8.4 8 1 8 1Z"/></svg><b></b><i></i>';
  hzBadgeEl.hidden=true;col.append(hzBadgeEl);
 }
 hzBadgeSig=sig;
 if(hzBadgeEl.hidden===on)hzBadgeEl.hidden=!on;
 if(!on)return;
 const label=mt('Poisoned','Vergiftet')+' · '+left+' s';
 if(typeof hzBadgeEl.setAttribute==='function')hzBadgeEl.setAttribute('aria-label',label);
 hzBadgeEl.title=label;
 const b=hzBadgeEl.querySelector?hzBadgeEl.querySelector('b'):null,bar=hzBadgeEl.querySelector?hzBadgeEl.querySelector('i'):null;
 if(b)b.textContent=left+' s';
 if(bar&&bar.style&&bar.style.setProperty)bar.style.setProperty('--poison',Math.round(100*Math.min(1,poisonLeft()/(poisonHitsFor()*3)))+'%');
 if(hzBadgeEl.classList&&hzBadgeEl.classList.toggle)hzBadgeEl.classList.toggle('pulse',!preferences.motion);
}
// ---------- poisonous fish: cells and poses ----------
function hzCell(kind,gx,gz){
 hzSync();
 const key=kind+':'+gx+','+gz;
 if(hzCells.has(key))return hzCells.get(key);
 trimCache(hzCells,2400,900);
 const sp=hzSpec[kind],R=k=>oh(gx,gz,sp.salt+k);
 const bx=(gx+.2+R(1)*.6)*sp.cell,bz=(gz+.2+R(2)*.6)*sp.cell;
 let c=null;
 if(offshore(bx,bz)>12&&!(typeof tnCityNear==='function'&&tnCityNear(bx,bz,3))){
  const bed=bottomAt(bx,bz);
  if(bed<seaLevel-9&&bed>seaLevel-170){
   // Shallows and reefs are favoured, kelp forests most of all; stonefish like the vent fields too.
   const zone=typeof oceanZone==='function'?oceanZone(bx,bz):0,shallow=Math.max(0,Math.min(1,(bed+60)/130));
   const rate=sp.rate+shallow*.25+(zone===2?.28:zone===3?.08:0)+(kind==='stone'&&zone===4?.2:0);
   if(R(0)<rate)c={kind,gx,gz,bx,bz,bed,count:kind==='puffer'?1+(R(3)<.45?1:0):1,seed:Math.floor(R(4)*65535)};
  }
 }
 hzCells.set(key,c);return c;
}
// Position of fish j of a cell at time t (t is 0 under reduced motion, so poses stay still).
function hzPoseOf(c,j,t,o=hzPose){
 const sp=hzSpec[c.kind],k=c.gx*17.3+c.gz*31.1+j*7.7,R=q=>oh(c.gx,c.gz,sp.salt+10+j*8+q);
 if(c.kind==='stone'){
  o.x=c.bx+(R(0)-.5)*8;o.z=c.bz+(R(1)-.5)*8;
  let bd=bottomAt(o.x,o.z);if(bd>seaLevel-10){o.x=c.bx;o.z=c.bz;bd=c.bed}
  o.y=bd+.15;o.size=.6+R(2)*.28;o.ang=R(3)*TAU;
  return o;
 }
 const r=c.kind==='puffer'?5:3,dx=Math.sin(t*.09+k)*r+Math.sin(t*.23+k*2)*.8,dz=Math.cos(t*.07+k*1.3)*r+Math.cos(t*.19+k)*.8;
 o.x=c.bx+j*3+dx;o.z=c.bz+j*2+dz;
 const lift=c.kind==='puffer'?2.5+R(0)*7:1.8+R(0)*2.4;
 let bed=bottomAt(o.x,o.z);
 if(bed>seaLevel-10){o.x=c.bx;o.z=c.bz;bed=c.bed}// never over an island
 o.y=Math.max(bed+.8,Math.min(seaLevel-8,bed+lift+Math.sin(t*.13+k)*1.1));
 o.size=c.kind==='puffer'?.5+R(1)*.25:.8+R(1)*.3;
 // Heading follows the drift.
 const vx=Math.cos(t*.09+k)*.09*r,vz=-Math.sin(t*.07+k*1.3)*.07*r;
 o.ang=Math.hypot(vx,vz)>1e-4?Math.atan2(-vz,vx):R(3)*TAU;
 return o;
}
const hzNow=()=>preferences.motion?0:time;
function hzState(id){
 let s=hzFish.get(id);
 if(!s){if(hzFish.size>400)hzFish.clear();s={inf:0,cd:0,alert:0,wind:0,spineCd:2,reveal:0};hzFish.set(id,s)}
 return s;
}
// Visits every living fish of `kind` in the cells around (x,z) within `range` units.
function hzEach(kind,x,z,range,fn){
 const cell=hzSpec[kind].cell,g0=Math.floor((x-range)/cell),g1=Math.floor((x+range)/cell),h0=Math.floor((z-range)/cell),h1=Math.floor((z+range)/cell);
 for(let gx=g0;gx<=g1;gx++)for(let gz=h0;gz<=h1;gz++){
  const c=hzCell(kind,gx,gz);if(!c)continue;
  for(let j=0;j<c.count;j++){
   const id=hzId(kind,gx,gz,j);if(oceanHistory.has(id))continue;
   fn(c,j,id,hzPoseOf(c,j,hzNow(),hzPose));
  }
 }
}
// ---------- effects ----------
function hzArc(a,b,life=.35){
 if(hzArcs.length>40)hzArcs.shift();
 hzArcs.push({a:[a[0],a[1],a[2]],b:[b[0],b[1],b[2]],t0:time,life,seed:hzArcs.length*7+time});
}
function hzSting(x,y,z,direct){
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#8fe06a',8);
 if(typeof playFoley==='function')playFoley('sting',{x,y,z},.5,30);
 applyPoison();
 if(direct&&typeof combatImpact==='function'&&typeof scaleHit==='function')combatImpact(scaleHit(1));
}
function hzCloud(x,y,z,r){
 if(hzClouds.length>=6)hzClouds.shift();
 hzClouds.push({x,y,z,r,t0:time,life:4.5});
 if(typeof playFoley==='function')playFoley('puff',{x,y,z},.5,30);
}
function hzKill(kind,c,j,id,o,st){
 oceanHistory.add(id);hzFish.delete(id);
 if(typeof sparks==='function')sparks(o.x,o.y,o.z,kind==='puffer'?'#e8d89a':kind==='lion'?'#e8703a':'#9a8f78',8);
 if(typeof sprayBurst==='function')sprayBurst(o.x,o.y,o.z,0,1,0,.7,'impact',false);
 if(typeof playFoley==='function')playFoley('impact',o,.3,30);
 if(kind==='puffer')hzCloud(o.x,o.y,o.z,2.1+(st?st.inf:0)*1.7);
}
// Melee swings and shots (called from strikeAmbient in water-effects.js). Returns how many were killed.
function hzStrike(ax,ay,az,bx,by,bz,reach){
 hzSync();
 const mx=(ax+bx)/2,mz=(az+bz)/2,sx=bx-ax,sy=by-ay,sz=bz-az,len2=sx*sx+sy*sy+sz*sz;
 const reached=(x,y,z,radius)=>{
  let u=len2>1e-6?((x-ax)*sx+(y-ay)*sy+(z-az)*sz)/len2:0;u=u<0?0:u>1?1:u;
  return Math.hypot(x-ax-sx*u,y-ay-sy*u,z-az-sz*u)<reach+radius;
 };
 let killed=0;
 for(const kind of ['puffer','lion','stone'])hzEach(kind,mx,mz,24+reach,(c,j,id,o)=>{
  const st=hzState(id);
  if(reached(o.x,o.y,o.z,o.size*(kind==='puffer'?1+st.inf*.8:1)*.8)){hzKill(kind,c,j,id,o,st);killed++}
  else if(kind==='lion'&&Math.hypot(o.x-mx,o.y-(ay+by)/2,o.z-mz)<8+reach)st.alert=6;
 });
 return killed;
}
// ---------- electric jellyfish ----------
function hzJellyEach(range,fn){
 if(typeof jellyCell!=='function')return;
 const cell=34,cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell),t=hzNow(),n=Math.ceil(range/cell);
 for(let gx=cx-n;gx<=cx+n;gx++)for(let gz=cz-n;gz<=cz+n;gz++){
  const c=jellyCell(gx,gz,cell);if(!c)continue;
  for(let j=0;j<c.count;j++){
   const id=jellyId(gx,gz,j);if(oceanHistory.has(id))continue;
   fn(jellyPose(c,j,t,hzTmp),id,c,j);
  }
 }
}
function hzAbsorb(at){
 if(typeof voltAdd==='function')voltAdd(.25);
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#7ad6ff',8);
 if(at)hzArc([at.x,at.y,at.z],[p.x,p.y,p.z],.3);
}
function hzZapPlayer(from,hitsEnemies){
 if(typeof voltImmune==='function'&&voltImmune()){hzAbsorb(from);return false}
 const took=typeof combatImpact==='function'&&typeof scaleHit==='function'?combatImpact(scaleHit(1)):false;
 hzStun=.5;
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#cfe9ff',10);
 return took;
}
function hzZap(o,id){
 hzJellyCd.set(id,time+2);
 if(hzJellyCd.size>200)for(const [k,v] of hzJellyCd)if(v<time)hzJellyCd.delete(k);
 hzArc([o.x,o.y-o.size*.4,o.z],[p.x,p.y,p.z],.4);
 if(typeof playFoley==='function')playFoley('zap',o,.55,34);
 if(typeof vfx!=='undefined')vfx.play('zap',o.x,o.y,o.z,{scale:.25*Math.max(1,o.size)});
 hzZapPlayer(o,false);
 // Big ones chain: arcs to neighbouring jellyfish and a shock for enemies near them.
 if(o.size>1.3){
  const here={x:o.x,y:o.y,z:o.z};
  hzJellyEach(12,(q,qid)=>{if(qid!==id&&Math.hypot(q.x-here.x,q.y-here.y,q.z-here.z)<6)hzArc([here.x,here.y,here.z],[q.x,q.y,q.z],.3)});
  if(typeof enemies!=='undefined')for(const e of enemies)if(e.hp&&!e.boss&&Math.hypot(e.x-here.x,e.y-here.y,e.z-here.z)<5)e.cool=Math.max(e.cool||0,.7);
 }
}
// Called when a jellyfish is killed (water-effects.js strikeAmbient).
function hzJellyBurst(x,y,z,size=1){
 for(let i=0;i<6;i++){const a=i*TAU/6+x;hzArc([x,y,z],[x+Math.cos(a)*2.6,y+Math.sin(a*1.7)*1.1,z+Math.sin(a)*2.6],.35)}
 if(typeof playFoley==='function')playFoley('zap',{x,y,z},.6,36);
 if(typeof vfx!=='undefined')vfx.play('zap',x,y,z,{scale:.3*Math.max(1,size)});
 let stunned=0;
 if(typeof enemies!=='undefined')for(const e of enemies){
  if(!e.hp||e.boss||e===enemies[3]||Math.hypot(e.x-x,e.y-y,e.z-z)>3)continue;
  e.cool=Math.max(e.cool||0,1);e.wind=0;e.lunge=0;e.zapped=time+1;stunned++;
  if(typeof sparks==='function')sparks(e.x,e.y,e.z,'#cfe9ff',5);
 }
 if(Math.hypot(p.x-x,p.y-y,p.z-z)<3)hzZapPlayer({x,y,z},false);
 return stunned;
}
// ---------- per-frame ----------
function hzThreatList(){
 const out=[];
 for(const c of hzClouds){
  const d=Math.hypot(c.x-p.x,c.y-p.y,c.z-p.z);
  if(d<c.r+7&&time-c.t0<c.life)out.push({x:c.x,y:c.y,z:c.z,tier:d<c.r+2?'attack':'alert',eta:d<c.r+2?.5:undefined,label:mt('Toxin cloud','Giftwolke'),kind:'poison',src:c,r:c.r});
 }
 for(const s of hzSpines)if(s.t>0)out.push({x:s.x,y:s.y,z:s.z,dx:s.dx,dy:s.dy,dz:s.dz,r:.8,speed:12,tier:'attack',eta:Math.min(1,Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z)/12),label:mt('Venom spine','Giftstachel'),kind:'shot',src:s,block:()=>{s.t=0}});
 for(const w of hzWarn)out.push({x:w.x,y:w.y,z:w.z,tier:'approach',label:mt('Electric jellyfish','Elektrische Qualle'),kind:'shock',src:w,r:w.r});
 return out;
}
function tickHazards(dt){
 if(choir||tutorialActive||mode!=='play'){hzWarn.length=0;return}
 hzSync();
 if(!hzRegistered&&typeof registerThreat==='function'){hzRegistered=true;registerThreat(hzThreatList)}
 tickPoison(dt);
 hzCloudCd=Math.max(0,hzCloudCd-dt);
 if(hzStun>0){
  hzStun=Math.max(0,hzStun-dt);
  const f=Math.pow(.04,dt/.5);p.vx*=f;p.vy*=f;p.vz*=f;
 }
 hzClouds=hzClouds.filter(c=>time-c.t0<c.life);
 for(const c of hzClouds){
  if(hzCloudCd<=0&&Math.hypot(c.x-p.x,c.y-p.y,c.z-p.z)<c.r*(1-.25*(time-c.t0)/c.life)){hzCloudCd=1.2;applyPoison()}
 }
 hzArcs=hzArcs.filter(a=>time-a.t0<a.life);
 if(p.y>seaLevel-3)return;
 // Jellyfish: warning field and contact zaps.
 hzWarn.length=0;
 hzJellyEach(12,(o,id)=>{
  const d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z),bell=o.size+.8;
  if(d<6+o.size&&hzWarn.length<4)hzWarn.push({x:o.x,y:o.y,z:o.z,r:o.size+1.2,d});
  if(d<bell&&(hzJellyCd.get(id)||0)<=time)hzZap(o,id);
 });
 // Fish.
 hzEach('puffer',p.x,p.z,30,(c,j,id,o)=>{
  const st=hzState(id),d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z);
  st.inf=Math.max(0,Math.min(1,st.inf+(d<7.5?3:-1)*dt));
  st.cd=Math.max(0,st.cd-dt);
  if(st.inf>.3&&st.cd<=0&&d<o.size*(1+st.inf*.9)+.65){
   st.cd=2.5;hzSting(o.x,o.y,o.z,false);
   const l=d||1;for(let i=0;i<4;i++)move(p,(p.x-o.x)/l*.25,(p.z-o.z)/l*.25,.52,(p.y-o.y)/l*.25);
  }
 });
 hzEach('lion',p.x,p.z,30,(c,j,id,o)=>{
  const st=hzState(id),d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z);
  st.cd=Math.max(0,st.cd-dt);st.spineCd=Math.max(0,st.spineCd-dt);st.alert=Math.max(0,st.alert-dt);
  if(d<3.2)st.alert=Math.max(st.alert,6);
  if(st.cd<=0&&d<o.size+.75){st.cd=3;hzSting(o.x,o.y,o.z,true)}
  if(st.wind>0){
   st.wind-=dt;
   if(st.wind<=0){
    st.spineCd=4.6;
    const dx=p.x-o.x,dy=p.y-o.y,dz=p.z-o.z,l=Math.hypot(dx,dy,dz)||1;
    for(const a of [-.24,0,.24]){
     const ca=Math.cos(a),sa=Math.sin(a),ux=dx/l,uz=dz/l;
     if(hzSpines.length<12)hzSpines.push({x:o.x,y:o.y+.2,z:o.z,dx:ux*ca-uz*sa,dy:dy/l,dz:ux*sa+uz*ca,t:.9});
    }
    if(typeof playFoley==='function')playFoley('sting',o,.35,26);
   }
  }else if(st.alert>0&&st.spineCd<=0&&d<9.5&&d>1.4&&clearWater(o,p,d))st.wind=.85;
 });
 hzEach('stone',p.x,p.z,12,(c,j,id,o)=>{
  const st=hzState(id);
  st.cd=Math.max(0,st.cd-dt);st.reveal=Math.max(0,st.reveal-dt);
  if(st.cd<=0&&Math.hypot(o.x-p.x,o.z-p.z)<o.size*1.3+1.1&&p.y<o.y+3.2&&p.y>o.y-1){
   st.cd=4;st.reveal=6;hzSting(o.x,o.y,o.z,true);
   const l=Math.hypot(p.x-o.x,p.z-o.z)||1;for(let i=0;i<4;i++)move(p,(p.x-o.x)/l*.3,(p.z-o.z)/l*.3,.52,.3);
  }
 });
 // Spines in flight.
 for(const s of hzSpines){
  s.t-=dt;
  if(s.t<=0)continue;
  s.x+=s.dx*12*dt;s.y+=s.dy*12*dt;s.z+=s.dz*12*dt;
  if(blocked(s.x,s.z,0,s.y)){s.t=0;continue}
  if(Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z)<.8){s.t=0;hzSting(s.x,s.y,s.z,true)}
 }
 if(hzSpines.length&&hzSpines.some(s=>s.t<=0))hzSpines=hzSpines.filter(s=>s.t>0);
}
// ---------- drawing ----------
function hzM(x,y,z,rx,ry,rz,cols,ang,det,mat){hzDrawStats.prims++;mesh(x,y,z,rx,ry,rz,cols,ang,det,mat)}
function hzB(a,b,r1,r2,col,sides,mat){hzDrawStats.prims++;branch(a,b,r1,r2,col,sides,mat)}
function hzDrawPuffer(o,st,far){
 const s=o.size,inf=st.inf,R=s*(1+.8*inf),f=[Math.cos(o.ang),-Math.sin(o.ang)],sd=[Math.sin(o.ang),Math.cos(o.ang)];
 const live=preferences.motion?0:1,bob=Math.sin(time*5+o.x)*.03*live;
 hzM(o.x,o.y+bob,o.z,R*(1.18-.18*inf),R,R,['#e2cf8f','#b89a52','#f1e6bd'],o.ang,far?7:10,surface.skin);
 if(far)return;
 for(const q of [-1,1])hzM(o.x+f[0]*R*.82+sd[0]*q*R*.42,o.y+R*.28,o.z+f[1]*R*.82+sd[1]*q*R*.42,R*.15,R*.15,R*.15,['#1b2326','#050809'],0,6,surface.skin);
 hzB([o.x-f[0]*R*1.1,o.y,o.z-f[1]*R*1.1],[o.x-f[0]*R*1.7,o.y+Math.sin(time*6+o.z)*.12*live,o.z-f[1]*R*1.7],R*.28,R*.05,'#b89a52',5,surface.skin);
 if(inf>.3){
  const n=10,len=R*(.2+.32*inf);
  for(let k=0;k<n;k++){
   const ph=Math.acos(1-2*(k+.5)/n),th=k*2.4,d=[Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th)];
   hzB([o.x+d[0]*R*.92,o.y+d[1]*R*.92,o.z+d[2]*R*.92],[o.x+d[0]*(R*.92+len),o.y+d[1]*(R*.92+len),o.z+d[2]*(R*.92+len)],R*.05,R*.006,'#f4ecc8',4,surface.metal);
  }
 }
}
function hzDrawLion(o,st,far){
 const s=o.size,f=[Math.cos(o.ang),-Math.sin(o.ang)],sd=[Math.sin(o.ang),Math.cos(o.ang)],flare=st.wind>0?1.7:st.alert>0?1.3:1;
 hzM(o.x,o.y,o.z,s*1.5,s*.55,s*.42,['#c4552a','#7a2a18','#e8c9a0'],o.ang,far?7:10,surface.skin);
 if(far)return;
 for(const u of [-.6,0,.6])hzM(o.x+f[0]*u*s,o.y+.04*s,o.z+f[1]*u*s,s*.1,s*.57,s*.44,['#f5ead0','#d9c9a8'],o.ang,6,surface.skin);
 hzM(o.x+f[0]*s*1.35,o.y+s*.1,o.z+f[1]*s*1.35,s*.14,s*.14,s*.14,['#10181a','#000'],0,5,surface.skin);
 const base=[o.x-f[0]*s*.2,o.y+s*.5,o.z-f[1]*s*.2];
 for(let q=0;q<7;q++){
  const a=(q-3)*.36*flare,tip=[base[0]-f[0]*.3*s+sd[0]*Math.sin(a)*s*1.2,base[1]+Math.cos(a)*s*1.15,base[2]-f[1]*.3*s+sd[1]*Math.sin(a)*s*1.2];
  hzB(base,tip,s*.035,s*.008,q%2?'#f1d9b0':'#a8431f',4,surface.metal);
 }
 for(const side of [-1,1])for(let q=0;q<3;q++){
  const a=.5+q*.4*flare,tip=[o.x+f[0]*s*.5+sd[0]*side*Math.cos(a)*s*1.1,o.y-s*.1+Math.sin(a)*s*.5-q*.05*s,o.z+f[1]*s*.5+sd[1]*side*Math.cos(a)*s*1.1];
  hzB([o.x+f[0]*s*.4,o.y,o.z+f[1]*s*.4],tip,s*.03,s*.008,'#e8703a',4,surface.metal);
 }
 hzB([o.x-f[0]*s*1.4,o.y,o.z-f[1]*s*1.4],[o.x-f[0]*s*2.1,o.y+Math.sin(time*5+o.x)*.1*(preferences.motion?0:1),o.z-f[1]*s*2.1],s*.22,s*.05,'#a8431f',5,surface.skin);
}
function hzDrawStone(o,st,far){
 const s=o.size,lit=st.reveal>0;
 hzM(o.x,o.y+s*.25,o.z,s*1.2,s*.5,s*.9,['#6a6252','#4a4538','#7a7060'],o.ang,far?6:9,surface.stone);
 if(far)return;
 hzM(o.x+s*.4,o.y+s*.45,o.z-s*.2,s*.5,s*.25,s*.4,['#5c5547','#7a7060'],o.ang+1,7,surface.stone);
 for(const side of [-1,1])hzM(o.x+Math.cos(o.ang)*s*.9,o.y+s*.62,o.z-Math.sin(o.ang)*s*.9+side*s*.18,s*.08,s*.08,s*.08,['#2a2a22','#080806'],0,5,surface.skin);
 for(let q=0;q<5;q++){
  const a=o.ang+q*1.26,b=[o.x+Math.cos(a)*s*.55,o.y+s*.55,o.z+Math.sin(a)*s*.5];
  hzB(b,[b[0]+Math.cos(a)*.08*s,b[1]+s*(lit?.6:.32),b[2]+Math.sin(a)*.08*s],s*.04,s*.008,lit?'#ff7a4a':'#6a5a40',4,lit?surface.light:surface.metal);
 }
}
function hzDrawArc(a,b,k,hue){
 // A jagged bolt: three segments with a hashed sideways kick.
 const n=3;let prev=a;
 for(let i=1;i<=n;i++){
  const u=i/n,kick=i<n?.28:0,q=oh(Math.floor(k*10)+i,i*3,2230);
  const pt=[a[0]+(b[0]-a[0])*u+(q-.5)*kick*2,a[1]+(b[1]-a[1])*u+(oh(i,Math.floor(k*10),2231)-.5)*kick*2,a[2]+(b[2]-a[2])*u+(oh(i,Math.floor(k*10)+1,2232)-.5)*kick*2];
  hzB(prev,pt,.05,.03,hue,4,surface.light);prev=pt;
 }
 hzDrawStats.arcs++;
}
function drawHazards(){
 hzDrawStats.prims=0;hzDrawStats.fish=0;hzDrawStats.arcs=0;
 if(!renderer||choir||tutorialActive||cam.y>seaLevel-5)return;
 hzSync();
 const fast=economy||preferences.quality==='fast',caps={puffer:fast?2:4,lion:fast?1:2,stone:fast?2:3},range=fast?34:46;
 for(const kind of ['puffer','lion','stone']){
  const list=[];
  hzEach(kind,cam.x,cam.z,range,(c,j,id,o)=>{
   const d=Math.hypot(o.x-cam.x,o.y-cam.y,o.z-cam.z);
   if(d>range||!attends(o.x,o.y,o.z,o.size*2.5,range+6))return;
   list.push({d,o:{x:o.x,y:o.y,z:o.z,size:o.size,ang:o.ang},st:hzState(id)});
  });
  list.sort((a,b)=>a.d-b.d);
  for(const e of list.slice(0,caps[kind])){
   const far=fast||e.d>20;hzDrawStats.fish++;
   if(kind==='puffer')hzDrawPuffer(e.o,e.st,far);else if(kind==='lion')hzDrawLion(e.o,e.st,far);else hzDrawStone(e.o,e.st,far);
  }
 }
 // Toxin clouds: soft green discs.
 if(typeof lxSprite==='function')for(const c of hzClouds){
  const age=(time-c.t0)/c.life,fade=Math.min(1,age*8)*(1-age);
  for(let q=0;q<5;q++){
   const a=q*1.3+c.x,rr=c.r*.5*(q?1:.1);
   lxSprite(c.x+Math.cos(a)*rr,c.y+Math.sin(a*1.7)*rr*.5+age*.8,c.z+Math.sin(a)*rr,c.r*(.55+.1*q)*(1+.3*age),'#8fe06a',.2*fade,70);
  }
 }
 for(const s of hzSpines)if(s.t>0)hzB([s.x,s.y,s.z],[s.x-s.dx*.7,s.y-s.dy*.7,s.z-s.dz*.7],.035,.012,'#f1d9b0',4,surface.light);
 for(const a of hzArcs)hzDrawArc(a.a,a.b,preferences.motion?0:time*18+a.seed,'#d8f1ff');
 // Jellyfish: pulsing warning ring from 6 units, flickering arcs on the tentacles within 18.
 const t=preferences.motion?0:time;
 hzJellyEach(18,(o,id)=>{
  const d=Math.hypot(o.x-cam.x,o.y-cam.y,o.z-cam.z);
  if(d>18||!attends(o.x,o.y,o.z,o.size*2,22))return;
  const k=o.k,live=!preferences.motion;
  const dp=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z);
  for(let q=0;q<(fast?1:3);q++){
   const on=live?oh(Math.floor(t*14)+q,Math.floor(k*3),2240)>.42:q===0;
   if(!on)continue;
   const a=k+q*2.1,ox=Math.cos(a)*o.size*.45,oz=Math.sin(a)*o.size*.45;
   hzDrawArc([o.x+ox,o.y-o.size*.55,o.z+oz],[o.x+ox*1.5+Math.sin(t*9+q)*.15*(live?1:0),o.y-o.size*(1.35+q*.25),o.z+oz*1.5],t*14+q,'#e6f6ff');
  }
  if(dp<6+o.size&&typeof drawPressureRing==='function'){
   const pulse=live?.5+.5*Math.sin(t*6):1;
   drawPressureRing(o.x,o.y-o.size*.3,o.z,o.size+.9+.5*pulse,false,waterColor('#9fd8ff',.28+.25*pulse));
  }
 });
}
// ---------- sounds ----------
if(typeof foley==='object'&&foley){
 // A dry electric crackle, a sharp sting and a soft pufferfish pop of bubbles.
 foley.zap={wash:[[0,.07,3800,1900,.7],[.06,.05,3300,1500,.55],[.12,.06,4200,2200,.5]],resonance:[[0,.16,640,330,.3]],bubbles:[[.1,.04,1400,2200,.2]]};
 foley.sting={wash:[[0,.12,2400,700,.55]],resonance:[[0,.1,420,210,.35]],bubbles:[[.06,.05,900,1500,.25]]};
 foley.puff={bubbles:[[0,.09,500,1100,.5],[.08,.07,700,1400,.4]],wash:[[0,.18,900,1800,.3]]};
}
if(typeof german==='object'&&german){
 Object.assign(german,{'Poisoned':'Vergiftet'});
}
