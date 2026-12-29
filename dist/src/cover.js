'use strict';
// v110 cover (feedback 35): seagrass meadows, coral gardens and kelp forests hide Sola.
// coverAt(x,y,z) -> 0..1 is stateless: kelp structure footprints (read from streamed chunks), reef plants, and a new
// hashed layer of meadow/coral patches (cell 26, salts 1200-1209) that is only ever read and drawn, never generated
// into oceanChunk(). Effects, all through small typeof-guarded hooks:
//   detection  coverSight(e)   multiplier on an enemy's sight range, 1-.7*cover (engine.js, fauna.js)
//   tracking   tickCover(dt)   aware enemies lose Sola after 2 s while she stays hidden
//   locking    coverHides(e)   an enemy sitting in dense cover far from Sola cannot be locked (controls.js lockable)
//   ranged     coverStops(s)   an enemy projectile that enters dense vegetation on its way is stopped (volley.js)
//   HUD        a soft green 'Hidden' badge in the left rail and a leaf-green screen-edge veil when cover > .5
const cvCell=26,cvCache=new Map();
const cvState={raw:0,now:0,lost:0,told:false,badge:false};
const cvStats={patches:0,primitives:0,drawn:0};
function cvReset(){cvCache.clear();cvState.raw=0;cvState.now=0;cvState.told=false}
// A meadow or coral garden in 26-unit cell (gx,gz), or null. Cached; the placement never moves.
function cvPatchAt(gx,gz){
 const key=(gx+4096)*8192+gz+4096;
 let v=cvCache.get(key);
 if(v!==undefined)return v;
 if(cvCache.size>2500)cvCache.clear();
 v=null;
 const x=(gx+.2+.6*oh(gx,gz,1201))*cvCell,z=(gz+.2+.6*oh(gx,gz,1202))*cvCell;
 const zone=offshore(x,z)>10?oceanZone(x,z):-1;
 const chance=zone<0?0:[.34,.16,.6,.2,.06][zone];
 if(chance&&oh(gx,gz,1200)<chance){
  const r=4.8+oh(gx,gz,1203)*4.6,y=bottomAt(x,z);
  if(y<seaLevel-12&&!cuLand(x,z,r)){
   let lo=y,hi=y;
   for(let q=0;q<4;q++){const h=bottomAt(x+Math.cos(q*1.571)*r*.7,z+Math.sin(q*1.571)*r*.7);lo=Math.min(lo,h);hi=Math.max(hi,h)}
   if(hi-lo<=5.5){
    const coral=oh(gx,gz,1204)<(zone===2?.18:zone===4?.7:.42);
    v={gx,gz,x,z,y,r,coral,seed:Math.floor(oh(gx,gz,1205)*65535),h:coral?4.2:3.1,cover:coral?.82:.76,fl:[],pal:null};
   }
  }
 }
 cvCache.set(key,v);
 return v;
}
function cvPatchCover(x,y,z){
 const gx0=Math.floor(x/cvCell),gz0=Math.floor(z/cvCell);
 let keep=1;
 for(let i=gx0-1;i<=gx0+1;i++)for(let j=gz0-1;j<=gz0+1;j++){
  const pt=cvPatchAt(i,j);
  if(!pt)continue;
  const d=Math.hypot(x-pt.x,z-pt.z);
  if(d>=pt.r)continue;
  const rel=y-bottomAt(x,z),top=pt.h;
  const vert=rel<-1.2?0:rel<top*.8?1:rel<top*1.2?1-(rel-top*.8)/(top*.4):0;
  if(vert<=0)continue;
  keep*=1-pt.cover*Math.min(1,(1-d/pt.r)*2.4)*vert;
 }
 return 1-keep;
}
function cvKelpList(c){return c.cvKelp||(c.cvKelp=(c.structs||[]).filter(s=>s.k==='kelp'))}
// Kelp forests and reef plants of the streamed chunks around (x,z).
function cvChunkCover(x,y,z){
 const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
 let keep=1;
 for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
  const c=oceanChunks.get(i+','+j);
  if(!c)continue;
  for(const st of cvKelpList(c)){
   const R=4.4*st.s,d=Math.hypot(x-st.x,z-st.z);
   if(d>=R)continue;
   const top=st.y+st.h;
   if(y<st.y-1||y>top+1.5)continue;
   const topFade=y>top-3?1-cuSmooth((y-(top-3))/4.5):1;
   keep*=1-.9*Math.min(1,(1-d/R)*2.2)*topFade;
  }
  if(i===cx&&j===cz&&c.plants)for(const pl of c.plants){
   const R=1.1*pl[3]+.5,dx=x-pl[0],dz=z-pl[2];
   if(Math.abs(dx)>=R||Math.abs(dz)>=R)continue;
   const d=Math.hypot(dx,dz);
   if(d>=R||y<pl[1]-.5||y>pl[1]+2.4*pl[3])continue;
   keep*=1-.34*(1-d/R);
  }
 }
 return 1-keep;
}
// 0..1: how well water at (x,y,z) is screened by vegetation. Zero above the sea, in the prologue and inside the district.
function coverAt(x,y,z){
 if(choir||tutorialActive||!(y<seaLevel-1.2)||!Number.isFinite(x+y+z))return 0;
 if(offshore(x,z)<=2)return 0;
 const a=cvChunkCover(x,y,z),b=cvPatchCover(x,y,z);
 return 1-(1-a)*(1-b);
}
// ---- effects ------------------------------------------------------------------------------------------
function coverSight(e){
 if(!e||e.boss||e===enemies[3])return 1;
 let c=cvState.now;
 // A screen of vegetation between a seeker and Sola counts too (she is not inside it).
 const mx=(e.x+p.x)/2,my=(e.y+p.y)/2,mz=(e.z+p.z)/2;
 if(c<.8)c=Math.max(c,.8*coverAt(mx,my,mz));
 return 1-.7*c;
}
// An enemy resting deep in vegetation, well away from Sola, is invisible to the lock-on.
function coverHides(e){
 if(!e||!e.hp||e.boss||e.wind>0||e.lunge>0)return false;
 const d=Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z);
 return d>7&&coverAt(e.x,e.y,e.z)>=.85;
}
// True when the projectile `s` flies into dense vegetation near Sola. A shot born inside vegetation is not stopped.
function coverStops(s){
 if(Math.abs(s.x-p.x)>14||Math.abs(s.z-p.z)>14)return false;
 const c=coverAt(s.x,s.y,s.z);
 if(s.cvBorn===undefined){s.cvBorn=c>=.8;return false}
 if(s.cvBorn)return false;
 if(c<.8)return false;
 sparks(s.x,s.y,s.z,'#6fae6a',3);
 return true;
}
function tickCover(dt){
 cvState.raw=mode==='play'?coverAt(p.x,p.y,p.z):0;
 cvState.now+=(cvState.raw-cvState.now)*(1-Math.exp(-dt*(cvState.raw>cvState.now?5:2.5)));
 if(cvState.now<.001)cvState.now=0;
 if(cvState.now>.6&&!cvState.told){
  cvState.told=true;
  if(!oceanHistory.has('cover/told')){
   oceanHistory.add('cover/told');
   announce(mt('Hidden in the vegetation · enemies see less and lose track of you','Im Bewuchs verborgen · Gegner sehen weniger und verlieren dich'),5);
  }
 }else if(cvState.now<.2)cvState.told=false;
 const hidden=cvState.now>=.5;
 for(const e of enemies){
  if(!e.hp||e.boss||e===enemies[3]){continue}
  const dx=e.x-p.x,dz=e.z-p.z;
  if(Math.abs(dx)>20||Math.abs(dz)>20){e.cvLost=0;continue}
  if(hidden&&(e.alert>0||e.provoked)&&!(e.wind>0||e.lunge>0)&&Math.hypot(dx,e.y-p.y,dz)>3.5){
   e.cvLost=(e.cvLost||0)+dt;
   if(e.cvLost>=2){e.cvLost=0;e.alert=0;e.provoked=false;e.cool=Math.max(e.cool||0,.8)}
  }else e.cvLost=0;
 }
}
// ---- HUD ------------------------------------------------------------------------------------------------
function cvBadge(){
 return cuElement('coverBadge',el=>{
  el.hidden=true;el.setAttribute('role','status');
  const rail=byId('leftRail');
  if(rail&&typeof rail.append==='function')rail.append(el);
 },'div');
}
function cvVeil(){
 return cuElement('coverVeil',el=>{
  el.setAttribute('aria-hidden','true');
  const hud=byId('hud');
  if(hud&&typeof hud.append==='function')hud.append(el);
 },'div');
}
function cvHud(){
 const badge=cvBadge(),veil=cvVeil(),c=cvState.now;
 if(badge){
  const on=mode==='play'&&!choir&&(cvState.badge?c>=.42:c>=.5);
  cvState.badge=on;
  if(badge.hidden===on)badge.hidden=!on;
  if(on){
   const text='❦ '+mt('Hidden','Verborgen');
   if(badge.textContent!==text)badge.textContent=text;
  }
 }
 if(veil){
  const o=mode==='play'&&!choir&&c>.5?Math.min(.85,(c-.4)*1.4):0,s=o.toFixed(2);
  if(veil.dataset.o!==s){veil.dataset.o=s;veil.style.opacity=s;veil.style.transition=preferences.motion?'none':''}
 }
}
// ---- drawing ------------------------------------------------------------------------------------------
const cvGrass=['#4c8f58','#3f7d4c','#6aa862','#2f6a45'];
const cvCoral=[['#e0707a','#b84a66'],['#f2a36a','#cf7448'],['#b883d6','#8456ae'],['#e8d17a','#bd9b44'],['#79d6c2','#3f9c90']];
function cvFloor(pt,i,bx,bz){return pt.fl[i]??(pt.fl[i]=bottomAt(bx,bz))}
function cvDrawPatch(pt,near,room){
 const live=preferences.motion?0:1,t=time*live;
 let n=0;
 const spend=k=>{cvStats.primitives+=k;n+=k};
 if(!pt.coral){
  const tufts=Math.min(near?14:8,Math.max(5,Math.round(pt.r*1.5)));
  for(let i=0;i<tufts&&n+(near?3:1)<=room;i++){
   const a=oh(pt.seed,i,1206)*TAU,d=Math.sqrt(oh(pt.seed,i,1207))*pt.r*.9;
   const bx=pt.x+Math.cos(a)*d,bz=pt.z+Math.sin(a)*d,by=cvFloor(pt,i,bx,bz);
   const h=pt.h*(.55+.45*oh(pt.seed,i,1208)),blades=near?3:1;
   for(let q=0;q<blades;q++){
    const dir=oh(pt.seed,i*3+q,1209)*TAU,lean=.35+.25*q,sway=live*Math.sin(t*.9+i*1.3+q)*.28;
    branch([bx+Math.cos(dir)*.12*q,by,bz+Math.sin(dir)*.12*q],[bx+Math.cos(dir)*lean+sway,by+h*(1-.12*q),bz+Math.sin(dir)*lean],.06,.008,cvGrass[(i+q)%4],4,surface.plant);
    spend(1);
   }
  }
 }else{
  const heads=Math.min(near?8:5,Math.max(3,Math.round(pt.r*.85)));
  for(let i=0;i<heads&&n+(near?4:1)<=room;i++){
   const a=oh(pt.seed,i,1206)*TAU,d=Math.sqrt(oh(pt.seed,i,1207))*pt.r*.85;
   const bx=pt.x+Math.cos(a)*d,bz=pt.z+Math.sin(a)*d,by=cvFloor(pt,i,bx,bz);
   const s=.9+oh(pt.seed,i,1208)*1.2,pal=cvCoral[(pt.seed+i)%5];
   mesh(bx,by+.45*s,bz,.8*s,.55*s,.8*s,pal,a,8,surface.plant);spend(1);
   if(near)for(let q=0;q<3;q++){
    const f=a+q*2.1,fx=bx+Math.cos(f)*.45*s,fz=bz+Math.sin(f)*.45*s;
    branch([fx,by+.5*s,fz],[fx+Math.cos(f)*.25*s,by+(1.5+.25*q)*s,fz+Math.sin(f)*.25*s],.11*s,.03*s,pal[q%2],5,surface.plant);spend(1);
   }
  }
 }
 return n;
}
function drawMeadows(){
 cvStats.patches=0;cvStats.primitives=0;cvStats.drawn=0;
 if(!renderer||economy||tutorialActive||choir||cam.y>seaLevel-3)return;
 const budget=preferences.quality==='fast'?48:170,range=64;
 const list=[];
 for(let gx=Math.floor((cam.x-range)/cvCell);gx<=Math.floor((cam.x+range)/cvCell);gx++)
  for(let gz=Math.floor((cam.z-range)/cvCell);gz<=Math.floor((cam.z+range)/cvCell);gz++){
   const pt=cvPatchAt(gx,gz);
   if(!pt)continue;
   const d=Math.hypot(pt.x-cam.x,pt.z-cam.z);
   if(d<range+pt.r)list.push([d,pt]);
  }
 list.sort((a,b)=>a[0]-b[0]);
 for(const [d,pt] of list){
  if(cvStats.primitives>=budget)break;
  if(!attends(pt.x,pt.y+pt.h*.5,pt.z,pt.r+1,range))continue;
  cvDrawPatch(pt,d<30&&preferences.quality!=='fast',budget-cvStats.primitives);
  cvStats.patches++;
 }
 cvStats.drawn=cvStats.patches;
}
