'use strict';
// v110 underwater currents (feedback 29).
// A deterministic, stateless flow field: sums of smooth, hashed vector noise (200, 83 and 640 unit cells),
// bent into rivers and deep highways along contour lines of a wide noise, sped up and straightened in the
// channels between islands, with jets through arches and updrafts over vents. Nothing here touches
// oceanChunk()'s roll stream; every hash goes through oh() with salts 1100-1199 (field) and 1300-1399 (streaks).
// Units: velocity in units per second (5 m per unit). Public API:
//   currentAt(x,y,z[,out]) -> {x,y,z,speed}   zero above the sea, in the prologue, inside the sector district,
//                                              in harbours/city lots and near dive sites
//   currentVector(out)     -> current at Sola
//   currentPush(dt,input)  -> displacement for Sola this frame (engine update() adds it to her own move) + stamina rules
//   tickCurrents(dt)       -> after the move: pushes ordinary enemies, HUD tag, ticks cover (cover.js), schools (shoals.js)
//   drawCurrents()         -> flow streaks, then meadows (cover.js) and schools (shoals.js)
// Heavy bosses and the Maw are never pushed. The Breaker suit resists 40% (cuResist).
const cuA=200,cuB=83,cuC=640,cuD=900,cuGrid=24,cuMaxSpeed=4;
const cuVerts=[new Map(),new Map(),new Map(),new Map()],cuChan=new Map();
let cuSeed=null;
const cuNow={x:0,y:0,z:0,speed:0,mask:0},cuTmp={x:0,y:0,z:0,speed:0},cuNv=[0,0],cuCh=[0,0,0];
const cuState={riding:0,strain:0,pushed:0,tagAt:-9,sector:-1};
const cuEls={},cuJetV=[0,0,0];
function cuSync(){
 if(cuSeed===worldSeed)return;
 cuSeed=worldSeed;for(const m of cuVerts)m.clear();cuChan.clear();
 if(typeof cvReset==='function')cvReset();
}
function cuSmooth(t){t=t<0?0:t>1?1:t;return t*t*(3-2*t)}
// Hashed unit-ish vector at a grid vertex of octave `o`.
function cuVert(o,i,j){
 const m=cuVerts[o],key=(i+2048)*4096+(j+2048);
 let v=m.get(key);
 if(!v){
  const a=oh(i,j,1100+o*7)*TAU,s=.45+.55*oh(i,j,1101+o*7);
  v=[Math.cos(a)*s,Math.sin(a)*s];
  if(m.size>5000)m.clear();
  m.set(key,v);
 }
 return v;
}
// Bilinear (smoothstep) blend of the four surrounding vertex vectors: continuous in x and z.
function cuNoiseVec(o,span,x,z,out){
 const gx=Math.floor(x/span),gz=Math.floor(z/span),fx=cuSmooth(x/span-gx),fz=cuSmooth(z/span-gz);
 const a=cuVert(o,gx,gz),b=cuVert(o,gx+1,gz),c=cuVert(o,gx,gz+1),d=cuVert(o,gx+1,gz+1);
 for(let k=0;k<2;k++){
  const top=a[k]+(b[k]-a[k])*fx,bottom=c[k]+(d[k]-c[k])*fx;
  out[k]=top+(bottom-top)*fz;
 }
 return out;
}
// Soft ceiling so the sum never exceeds cuMaxSpeed while staying monotone and smooth.
function cuSoft(s){return s<2.8?s:2.8+1.2*(1-Math.exp(-(s-2.8)/1.2))}
// ---- island channels ----------------------------------------------------------------------------
// Per 24-unit vertex: how deep inside a channel (narrow water between two islands) it lies and the channel's
// axis. Blended bilinearly so the boost is continuous.
function cuChanVertex(i,j){
 const key=(i+1024)*2048+(j+1024);
 let v=cuChan.get(key);
 if(v)return v;
 if(cuChan.size>8000)cuChan.clear();
 const x=i*cuGrid,z=j*cuGrid;
 v=[0,0,0];
 if(typeof islandSlot==='function'&&offshore(x,z)>10){
  const ix=Math.round(x/islandSpacing),iz=Math.round(z/islandSpacing);
  let a=null,b=null;
  for(let u=ix-2;u<=ix+2;u++)for(let w=iz-2;w<=iz+2;w++){
   const s=islandSlot(u,w);
   if(s.empty)continue;
   const e=Math.max(0,Math.hypot(x-s.x,z-s.z)-1.25*(s.rx+s.rz)/2),it={e,x:s.x,z:s.z};
   if(!a||e<a.e){b=a;a=it}else if(!b||e<b.e)b=it;
  }
  if(a&&b&&a.e<36&&b.e<64){
   const ux=a.x-x,uz=a.z-z,wx=b.x-x,wz=b.z-z,lu=Math.hypot(ux,uz)||1,lw=Math.hypot(wx,wz)||1;
   const cosang=(ux*wx+uz*wz)/(lu*lw);
   const k=cuSmooth(1-a.e/36)*cuSmooth(1-b.e/64)*cuSmooth((-cosang-.15)/.55);
   if(k>.001){
    // The axis has no sign: store it as a doubled angle so neighbouring vertices blend without cancelling.
    const ang=2*Math.atan2(b.x-a.x,-(b.z-a.z));
    v=[k,Math.cos(ang)*k,Math.sin(ang)*k];
   }
  }
 }
 cuChan.set(key,v);
 return v;
}
function cuChannel(x,z,out){
 const gx=Math.floor(x/cuGrid),gz=Math.floor(z/cuGrid),fx=cuSmooth(x/cuGrid-gx),fz=cuSmooth(z/cuGrid-gz);
 const a=cuChanVertex(gx,gz),b=cuChanVertex(gx+1,gz),c=cuChanVertex(gx,gz+1),d=cuChanVertex(gx+1,gz+1);
 for(let k=0;k<3;k++){
  const top=a[k]+(b[k]-a[k])*fx,bottom=c[k]+(d[k]-c[k])*fx;
  out[k]=top+(bottom-top)*fz;
 }
 return out;
}
// ---- jets ---------------------------------------------------------------------------------------
// Arches funnel a jet through their opening; vents push a column of water upward. Read from streamed chunks.
function cuJetList(c){
 if(c.cuJets)return c.cuJets;
 const list=[];
 for(const st of c.structs||[])if(st.k==='arch'||st.k==='vent')list.push(st);
 return c.cuJets=list;
}
function cuJets(x,y,z,v){
 const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
 for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
  const c=oceanChunks.get(i+','+j);
  if(!c)continue;
  for(const st of cuJetList(c)){
   const dx=x-st.x,dz=z-st.z;
   if(Math.abs(dx)>16*st.s||Math.abs(dz)>16*st.s)continue;
   if(st.k==='arch'){
    if(y<st.y-1||y>st.y+st.h+2.5)continue;
    const ca=Math.cos(st.ang),sa=Math.sin(st.ang),along=-dx*sa+dz*ca,lat=dx*ca+dz*sa,gap=st.gap*1.15;
    if(Math.abs(lat)>=gap||Math.abs(along)>=13*st.s)continue;
    const str=3.1*(1-cuSmooth(Math.abs(lat)/gap))*(1-cuSmooth(Math.abs(along)/(13*st.s)))*(oh(st.seed,1,1120)<.5?-1:1);
    v[0]+=-sa*str;v[2]+=ca*str;
   }else{
    const r=Math.hypot(dx,dz),reach=4.6*st.s;
    if(r>=reach||y<st.y||y>st.y+st.h+16)continue;
    const str=2.3*(1-cuSmooth(r/reach));
    v[1]+=str;
    if(r>.1){v[0]+=dx/r*str*.25;v[2]+=dz/r*str*.25}
   }
  }
 }
}
// ---- the field ------------------------------------------------------------------------------------
// 0..1 availability: no current in the prologue, the fixed district, interiors, harbours and city lots, near dives.
function cuMask(x,y,z){
 if(choir||tutorialActive||y>seaLevel-.8)return 0;
 const off=offshore(x,z);
 if(off<=6)return 0;
 let m=cuSmooth((off-6)/30);
 if(typeof harbourRace!=='undefined'&&harbourRace)return 0;
 if(annexes&&annexes.some(a=>within(x,z,a,1)))return 0;
 for(const city of nearbyCities||[]){
  const d=Math.max(Math.abs(x-city.x),Math.abs(z-city.z));
  if(d<68)m*=cuSmooth((d-36)/32);
 }
 // A dive ring sits inside its own chunk, so only the chunks within 44 units of the point can hold one that matters.
 const i0=Math.floor((x-44)/chunkSize),i1=Math.floor((x+44)/chunkSize),j0=Math.floor((z-44)/chunkSize),j1=Math.floor((z+44)/chunkSize);
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
  const dv=oceanChunks.get(i+','+j)?.dive;
  if(!dv)continue;
  const d=Math.hypot(x-dv.x,z-dv.z);
  if(d<44)m*=cuSmooth((d-14)/30);
 }
 return m;
}
function cuLand(x,z,r){
 // True when open water at (x,z) is an island seamount or a city: used for placement of cover and schools.
 const ix=Math.round(x/islandSpacing),iz=Math.round(z/islandSpacing);
 for(let u=ix-1;u<=ix+1;u++)for(let w=iz-1;w<=iz+1;w++){
  const s=islandSlot(u,w);
  if(!s.empty&&Math.hypot(x-s.x,z-s.z)<1.3*Math.max(s.rx,s.rz)+r)return true;
 }
 const gx=Math.floor(x/citySpan),gz=Math.floor(z/citySpan);
 for(let u=gx-1;u<=gx+1;u++)for(let w=gz-1;w<=gz+1;w++){
  const city=cuCity(u,w);
  if(city&&Math.hypot(x-city.x,z-city.z)<38+r)return true;
 }
 return false;
}
const cuCities=new Map();
function cuCity(gx,gz){
 // The world already keeps the cities around Sola (refreshCities); only fall back to our own cache beyond them.
 if(typeof cityCache!=='undefined'){const hit=cityCache.get(gx+','+gz);if(hit)return hit.city}
 const key=(gx+4096)*8192+gz+4096;
 if(cuCities.has(key)&&cuCities.get(key).seed===worldSeed)return cuCities.get(key).city;
 if(cuCities.size>1200)cuCities.clear();
 const city=generateCity(gx,gz);
 cuCities.set(key,{seed:worldSeed,city});
 return city;
}
function currentAt(x,y,z,out){
 out=out||{x:0,y:0,z:0,speed:0};
 out.x=0;out.y=0;out.z=0;out.speed=0;
 if(!(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z)))return out;
 const mask=cuMask(x,y,z);
 if(mask<=0)return out;
 cuSync();
 const depth=seaLevel-y;
 // Base: three octaves of hashed vector noise plus a slow trade drift.
 const a=cuNoiseVec(0,cuA,x,z,cuNv);let vx=a[0]*1.75,vz=a[1]*1.75;
 const b=cuNoiseVec(1,cuB,x,z,cuNv);vx+=b[0]*.75;vz+=b[1]*.75;
 const c=cuNoiseVec(3,cuD,x,z,cuNv);vx+=c[0]*.7;vz+=c[1]*.7;
 const d=cuNoiseVec(2,cuC,x,z,cuNv);let vy=d[1]*.3;
 // Layers: the surface drifts slower and rotated (wind), the middle runs freely.
 const surfaceMix=1-cuSmooth(depth/14);
 let f=.3+.7*cuSmooth(depth/10);
 if(surfaceMix>0){
  const rot=.6*surfaceMix,cr=Math.cos(rot),sr=Math.sin(rot),nx=vx*cr-vz*sr;
  vz=vx*sr+vz*cr;vx=nx;
 }
 vx*=f;vz*=f;vy*=f;
 // Rivers (mid water) and highways (deep): fast ribbons along contours of a wide noise.
 for(let r=0;r<2;r++){
  const band=r?cuSmooth((depth-36)/20):cuSmooth((depth-6)/10)*(1-cuSmooth((depth-44)/14));
  if(band<=0)continue;
  const salt=r?1213:1211,span=r?460:380,eps=9;
  const n=zoneNoise(x,z,salt,span);
  const width=r?.07:.06,h=Math.exp(-(((n-.5)/width)**2));
  if(h<=.02)continue;
  const gx=zoneNoise(x+eps,z,salt,span)-zoneNoise(x-eps,z,salt,span),gz=zoneNoise(x,z+eps,salt,span)-zoneNoise(x,z-eps,salt,span),gl=Math.hypot(gx,gz);
  if(gl<1e-5)continue;
  // Flat spots of the noise (peaks and saddles) have no meaningful contour direction: the ribbon fades there.
  const s=(r?3.1:2.6)*(h-.02)/.98*band*cuSmooth(gl/.014);
  vx+=-gz/gl*s;vz+=gx/gl*s;
 }
 // Channels between islands: the flow speeds up and straightens along the channel axis.
 if(offshore(x,z)>10){
  const ch=cuChannel(x,z,cuCh),k=Math.hypot(ch[1],ch[2]);
  if(k>1e-6){
   const th=.5*Math.atan2(ch[2],ch[1]),tx=Math.cos(th),tz=Math.sin(th),al=vx*tx+vz*tz;
   const px=vx-al*tx,pz=vz-al*tz;
   // Axis component amplified, plus a modest stream along it that follows the sign of the base flow (zero when still).
   const along=al*(1+1.8*k)+Math.tanh(al*3)*1.1*k;
   vx=tx*along+px*(1-.7*k);vz=tz*along+pz*(1-.7*k);
   vx*=1+.35*k;vz*=1+.35*k;
  }
 }
 const v=cuJetV;v[0]=vx;v[1]=vy;v[2]=vz;
 if(oceanChunks.size)cuJets(x,y,z,v);
 vx=v[0];vy=v[1];vz=v[2];
 const flat=Math.hypot(vx,vz);
 if(flat>1e-6){const s=cuSoft(flat)/flat;vx*=s;vz*=s}
 vy=Math.max(-2.6,Math.min(2.6,vy));
 out.x=vx*mask;out.y=vy*mask;out.z=vz*mask;
 out.speed=Math.hypot(out.x,out.y,out.z);
 return out;
}
function currentVector(out){return currentAt(p.x,p.y,p.z,out)}
// Suits scale how much of the current is felt: the heavy Breaker resists 40%, the heat suit a fifth.
function cuResist(){
 const s=typeof suit==='string'?suit:'';
 return s==='breaker'?.6:s==='thermal'?.8:1;
}
// ---- applying it ----------------------------------------------------------------------------------
function cuHeavy(e){
 if(e.boss||e.sentinel||e===enemies[3]||e.kind==='monsterfish')return 0;
 if(String(e.oceanId).startsWith('watch/'))return 0;
 return e.role&&e.role.hp>9?.4:.85;
}
function cuPushEnemies(dt){
 for(const e of enemies){
  if(!e.hp||Math.abs(e.x-p.x)>46||Math.abs(e.z-p.z)>46)continue;
  const mass=cuHeavy(e);
  if(!mass)continue;
  const cu=currentAt(e.x,e.y,e.z,cuTmp);
  if(cu.speed<.05)continue;
  // Home tether: idle enemies are held near their post, so the push is not allowed to carry them off.
  const hx=e.x-(e.homeX??e.x),hz=e.z-(e.homeZ??e.z);
  if(hx*hx+hz*hz>196&&hx*cu.x+hz*cu.z>0)continue;
  const m=mass*(e.escapeTime>0||e.lunge>0||e.wind>0?.4:1),s=Math.min(cu.speed,2.4)/cu.speed*m;
  move(e,cu.x*s*dt,cu.z*s*dt,.36,cu.y*s*dt*.5);
 }
}
function cuCanPush(){
 if(mode!=='play'||choir||tutorialActive)return false;
 if(typeof whaleRide!=='undefined'&&whaleRide&&(whaleRide.active||whaleRide.riding))return false;
 return true;
}
// Displacement of the current on Sola this frame (also applies the stamina rules). engine.js adds it to her own move.
const cuDisp={x:0,y:0,z:0};
function currentPush(dt,input){
 cuDisp.x=0;cuDisp.y=0;cuDisp.z=0;
 if(!cuCanPush()){cuNow.x=0;cuNow.y=0;cuNow.z=0;cuNow.speed=0;cuNow.mask=0;cuState.riding=0;cuState.strain=0;cuState.pushed=0;return cuDisp}
 cuPushPlayer(dt,input);
 return cuDisp;
}
function cuPushPlayer(dt,input){
 const cu=currentAt(p.x,p.y,p.z,cuNow);
 cuNow.mask=cuMask(p.x,p.y,p.z);
 cuState.riding=0;cuState.strain=0;cuState.pushed=0;
 if(cu.speed<.02||airborne)return 0;
 const resist=cuResist(),flat=Math.hypot(cu.x,cu.z),vel=Math.hypot(p.vx,p.vz);
 let cosang=0;
 if(flat>.3&&vel>1)cosang=(p.vx*cu.x+p.vz*cu.z)/(flat*vel);
 const burst=!!(typeof sprinting!=='undefined'&&sprinting||dodge>0||boost>0);
 let push=resist;
 if(input&&cosang>.5){
  // Riding with the flow: a draft bonus, and sprinting or dashing in the stream costs less stamina.
  push*=1+.15*cosang;cuState.riding=cosang;
  if(burst)stamina=Math.min(100,stamina+Math.min(flat,cuMaxSpeed)*1.3*cosang*resist*dt);
 }else if(input&&cosang<-.5&&flat>1.8){
  // Swimming against a strong current drains stamina and blocks its regeneration; empty, the sea wins.
  const strain=(flat-1.8)*1.5*-cosang*resist;
  cuState.strain=strain;
  if(stamina>0){stamina=Math.max(0,stamina-strain*dt);staminaDelay=Math.max(staminaDelay,.25)}
  else push*=1.3;
 }
 cuDisp.x=cu.x*push*dt;cuDisp.y=cu.y*push*dt;cuDisp.z=cu.z*push*dt;
 cuState.pushed=flat*push;
 return cuState.pushed;
}
// ---- HUD ------------------------------------------------------------------------------------------
const cuArrows=['↑','↗','→','↘','↓','↙','←','↖'];
function cuArrow(vx,vz){
 const sy=Math.sin(viewYaw),cy=Math.cos(viewYaw),fwd=vx*sy+vz*cy,right=vx*cy-vz*sy;
 const ang=Math.atan2(right,fwd);
 return cuArrows[((Math.round(ang/(Math.PI/4))%8)+8)%8];
}
function cuElement(id,build,tag='span'){
 if(cuEls[id]!==undefined&&cuEls[id])return cuEls[id];
 if(typeof document==='undefined')return null;
 let el=document.getElementById(id);
 if(!el&&typeof document.createElement==='function'){el=document.createElement(tag);el.id=id;build(el)}
 return cuEls[id]=el;
}
function cuTag(){
 return cuElement('currentTag',el=>{
  el.hidden=true;el.setAttribute('role','status');
  const anchor=byId('depthLine'),row=anchor&&anchor.parentNode;
  if(row&&typeof row.append==='function')row.append(el);
 });
}
function cuHud(){
 const tag=cuTag();
 if(!tag)return;
 const s=cuNow.mask>0?Math.hypot(cuNow.x,cuNow.z):0,show=mode==='play'&&!choir&&s>=.55;
 if(tag.hidden===show)tag.hidden=!show;
 if(!show)return;
 const meters=Math.round(s*metersPerUnit),rise=Math.abs(cuNow.y)>.6?(cuNow.y>0?'↥':'↧'):'';
 const mark=cuState.strain>0?' !':cuState.riding>.5?' +':'';
 const text=cuArrow(cuNow.x,cuNow.z)+rise+' '+mt('Current ','Strömung ')+meters+' m/s'+mark;
 if(tag.textContent!==text)tag.textContent=text;
 const level=s>=3?'strong':s>=1.8?'steady':'weak';
 if(tag.dataset.level!==level)tag.dataset.level=level;
}
function cuStreakCount(){
 if(!renderer||economy||preferences.quality==='fast')return 0;
 if(preferences.motion)return 8;
 return preferences.quality==='sharp'?34:22;
}
const cuStreakStats={drawn:0};
// Flow streaks: short soft dashes anchored to a 10-unit world grid that slide along the local flow.
function drawCurrentStreaks(){
 cuStreakStats.drawn=0;
 const budget=cuStreakCount();
 if(!budget||cam.y>seaLevel-1.5||cuNow.mask<=0)return;
 const t=preferences.motion?0:time,cell=10,cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell),cz=Math.floor(p.z/cell);
 const right=[yawCos,0,-yawSin];
 for(let gx=cx-2;gx<=cx+2&&cuStreakStats.drawn<budget;gx++)for(let gy=cy-1;gy<=cy+1;gy++)for(let gz=cz-2;gz<=cz+2;gz++){
  if(cuStreakStats.drawn>=budget)break;
  if(oh(gx,gz,1300,gy)>.34)continue;
  const bx=(gx+oh(gx,gz,1301,gy))*cell,by=(gy+oh(gx,gz,1302,gy))*cell,bz=(gz+oh(gx,gz,1303,gy))*cell;
  if(by>seaLevel-2.5||by<bottomAt(bx,bz)+.3)continue;
  const cu=currentAt(bx,by,bz,cuTmp),s=Math.hypot(cu.x,cu.y,cu.z);
  if(s<.5)continue;
  const dx=cu.x/s,dy=cu.y/s,dz=cu.z/s,phase=(t*s*.07+oh(gx,gz,1304,gy))%1;
  const x=bx+dx*(phase-.5)*12,y=by+dy*(phase-.5)*12,z=bz+dz*(phase-.5)*12;
  if(!attends(x,y,z,1.5,48))continue;
  const fade=Math.sin(phase*Math.PI),alpha=Math.min(.5,.1+.09*s)*fade*(preferences.motion?.7:1);
  if(alpha<.02)continue;
  const len=.9+s*.5,w=.05+.012*s;
  // Width runs across the view: cross of the flow with the sight line.
  let sx=dy*(z-cam.z)-dz*(y-cam.y),sy=dz*(x-cam.x)-dx*(z-cam.z),sz=dx*(y-cam.y)-dy*(x-cam.x),sl=Math.hypot(sx,sy,sz);
  if(sl<1e-4){sx=right[0];sy=right[1];sz=right[2];sl=1}
  sx=sx/sl*w;sy=sy/sl*w;sz=sz/sl*w;
  const hx=dx*len,hy=dy*len,hz=dz*len,c=waterColor(cuTint(s),alpha);
  polygon([[x-sx-hx,y-sy-hy,z-sz-hz],[x+sx-hx,y+sy-hy,z+sz-hz],[x+sx+hx,y+sy+hy,z+sz+hz],[x-sx+hx,y-sy+hy,z-sz+hz]],c,null,
   [[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]],surface.plankton);
  cuStreakStats.drawn++;
 }
}
function cuTint(s){return s>2.8?'#bff4ff':s>1.6?'#a6e6f2':'#8fd6e0'}
// ---- per-frame entry points -------------------------------------------------------------------------
function tickCurrents(dt){
 if(!(dt>0)||dt>1)return;
 if(cuCanPush())cuPushEnemies(dt);
 if(typeof tickCover==='function')tickCover(dt);
 if(typeof tickShoals==='function')tickShoals(dt);
 if(time-cuState.tagAt>=.1){cuState.tagAt=time;cuHud();if(typeof cvHud==='function')cvHud()}
}
function drawCurrents(){
 if(choir||tutorialActive)return;
 if(cam.y>seaLevel+1)return;
 drawCurrentStreaks();
 if(typeof drawMeadows==='function')drawMeadows();
 if(typeof drawShoals==='function')drawShoals();
}
