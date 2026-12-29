'use strict';
// v110 neutral fish schools (feedback 42): tuna and swordfish.
// Placement is stateless: one optional school of each kind per 128-unit cell from independent oh() hashes (salts
// 1400-1439), so oceanChunk() and its baseline are untouched. A school only exists in memory while Sola is within
// shActive units; it is rebuilt from the hash at its home when she returns.
//  - Tuna: large, fast, silver schools of 30-80 (instanced sprat mesh). Swordfish: groups of 4-12 with a bill.
//  - They cruise along the local current (currentAt), drift back toward their home, avoid terrain, and are neutral:
//    nothing here attacks, damages or can be damaged. They mill in a ring when Sola comes near, scatter when she
//    rushes in, and flee sharks, orcas, barracudas, the Maw and blood.
//  - One echo ping (P) near a school scans it once for XP: 'scan/tuna' and 'scan/swordfish' in oceanHistory. They are not
//    part of the 30-role enemy atlas, so the atlas count is untouched.
const shCellSize=128,shActive=95,shDrop=135,shCells=new Map(),shSchools=new Map();
const shStats={schools:0,fish:0,drawn:0,primitives:0,bumps:0,scattered:0};
const shFlow={x:0,y:0,z:0,speed:0};
let shSeed=null;
function shSync(){if(shSeed!==worldSeed){shSeed=worldSeed;shCells.clear();shSchools.clear()}}
function shReset(){shCells.clear();shSchools.clear();shSeed=null}
// ---- placement ------------------------------------------------------------------------------------
function shSpot(gx,gz,salt,kind,count,ch){
 const x=(gx+.12+.76*oh(gx,gz,salt+1))*shCellSize,z=(gz+.12+.76*oh(gx,gz,salt+2))*shCellSize;
 if(offshore(x,z)<=8)return null;
 const floor=bottomAt(x,z),top=seaLevel-12,low=floor+6;
 if(top-low<2||floor>seaLevel-22)return null;
 const y=low+(top-low)*(.15+.75*oh(gx,gz,salt+3));
 if(cuLand(x,z,4))return null;
 return {id:'shoal/'+kind+'/'+gx+','+gz,kind,gx,gz,x,y,z,n:count,seed:Math.floor(oh(gx,gz,salt+5)*65535),floor,ch};
}
// The schools placed in a cell (tuna first). Deterministic for a world seed.
function shCellList(gx,gz){
 shSync();
 const key=(gx+4096)*8192+gz+4096;
 let v=shCells.get(key);
 if(v)return v;
 trimCache(shCells,600,250);
 v=[];
 const zone=offshore((gx+.5)*shCellSize,(gz+.5)*shCellSize)>8?oceanZone((gx+.5)*shCellSize,(gz+.5)*shCellSize):-1;
 if(zone>=0){
  if(oh(gx,gz,1400)<[.62,.3,.5,.35,.2][zone]){
   const s=shSpot(gx,gz,1400,'tuna',30+Math.floor(oh(gx,gz,1404)*51),0);
   if(s)v.push(s);
  }
  if(oh(gx,gz,1410)<[.4,.2,.28,.3,.16][zone]){
   const s=shSpot(gx,gz,1410,'sword',4+Math.floor(oh(gx,gz,1414)*9),1);
   if(s)v.push(s);
  }
 }
 shCells.set(key,v);
 return v;
}
// ---- live schools ---------------------------------------------------------------------------------------
function shRadius(s){return s.kind==='tuna'?1.8+Math.pow(s.n,.4)*.55:1.4+Math.pow(s.n,.4)*.45}
function shSpawn(def){
 const s={id:def.id,kind:def.kind,def,home:{x:def.x,y:def.y,z:def.z},x:def.x,y:def.y,z:def.z,hdg:oh(def.seed,1,1420)*TAU,spd:0,alarm:0,
  n:def.n,seed:def.seed,floor:def.floor,fish:[],threat:null,mill:0,scat:0,scanned:false};
 const R=shRadius(s);
 for(let i=0;i<s.n;i++){
  const side=(oh(def.seed,i,1421)-.5)*2*R,up=(oh(def.seed,i,1422)-.5)*R,fwd=(oh(def.seed,i,1423)-.5)*2*R*1.8;
  const c=Math.cos(s.hdg),sn=Math.sin(s.hdg);
  s.fish.push({x:s.x+c*side+sn*fwd,y:Math.max(s.floor+1,s.y+up),z:s.z-sn*side+c*fwd,vx:0,vy:0,vz:0,yaw:s.hdg,pitch:0,bank:0,beat:i*1.7,
   size:def.kind==='tuna'?1.7+oh(def.seed,i,1424)*.5:2.3+oh(def.seed,i,1424)*.4,side,up,fwd,ring:oh(def.seed,i,1425)*TAU,rr:.55+.45*oh(def.seed,i,1426),k:oh(def.seed,i,1427)});
 }
 return s;
}
function shAngle(from,to){return Math.atan2(Math.sin(to-from),Math.cos(to-from))}
const shHunters=['shark','orca','monsterfish','barracuda'];
// The nearest source of fear and how strongly it is felt (0..1).
function shFear(s,R,out){
 const reach=s.kind==='tuna'?17:14;
 let a=0,from=p;
 const dp=Math.hypot(p.x-s.x,p.y-s.y,p.z-s.z);
 a=1-(dp-R)/reach;
 // A swimmer who rushes in is scarier than one who drifts.
 if(a>0)a+=Math.min(.3,swimSpeed*.022)+(typeof sprinting!=='undefined'&&sprinting?.12:0);
 for(const e of enemies){
  if(!e.hp||!shHunters.includes(e.kind)||Math.abs(e.x-s.x)>24||Math.abs(e.z-s.z)>24)continue;
  const d=Math.hypot(e.x-s.x,e.y-s.y,e.z-s.z),b=1-(d-R)/(e.kind==='monsterfish'?26:20);
  if(b>a){a=b;from=e}
 }
 if(typeof bloodPuffs!=='undefined')for(const q of bloodPuffs){
  if(Math.abs(q.x-s.x)>10||Math.abs(q.z-s.z)>10)continue;
  if(Math.hypot(q.x-s.x,q.y-s.y,q.z-s.z)<9){a=1;from=q;break}
 }
 out.from=from;
 return Math.max(0,Math.min(1,a));
}
const shFear1={from:null};
function shStep(s,dt){
 const calm=preferences.motion?.6:1,t=time,R=shRadius(s);
 // --- fear
 const target=shFear(s,R,shFear1),from=shFear1.from;
 s.alarm+=(target-s.alarm)*(1-Math.exp(-dt*(target>s.alarm?7:1.4)));
 const mill=preferences.motion?0:cuSmooth((s.alarm-.22)/.2)*(1-cuSmooth((s.alarm-.58)/.2)),scat=cuSmooth((s.alarm-.58)/.2);
 if(scat>.5&&s.scat<=.5)shStats.scattered++;
 s.mill=mill;s.scat=scat;s.threat=scat>.02?from:null;
 // --- heading: along the current, wandering, pulled home, away from fear
 const flow=currentAt(s.x,s.y,s.z,shFlow);
 let want=flow.speed>.45?Math.atan2(flow.x,flow.z):s.hdg;
 want+=Math.sin(t*.05+s.seed)*.7+Math.sin(t*.13+s.seed*2)*.35;
 const hd=Math.hypot(s.x-s.home.x,s.z-s.home.z),pull=cuSmooth((hd-45)/25);
 if(pull>0)want=want+shAngle(want,Math.atan2(s.home.x-s.x,s.home.z-s.z))*pull;
 if(scat>0&&from)want=want+shAngle(want,Math.atan2(s.x-from.x,s.z-from.z))*scat;
 s.hdg+=shAngle(s.hdg,want)*Math.min(1,dt*(.6+scat*1.8));
 // --- speed
 const cruise=(s.kind==='tuna'?3.1:2.4)*calm,flee=s.kind==='tuna'?6.8:7.4;
 const sp=cruise*(1-.65*mill)*(1-scat)+flee*scat*calm;
 s.spd+=(sp-s.spd)*(1-Math.exp(-dt*2));
 let vx=Math.sin(s.hdg)*s.spd+flow.x*.7,vz=Math.cos(s.hdg)*s.spd+flow.z*.7;
 // --- terrain ahead: climb over rising floor, turn from solid obstacles
 const ax=s.x+Math.sin(s.hdg)*8,az=s.z+Math.cos(s.hdg)*8,floorAhead=bottomAt(ax,az);
 let ty=s.home.y+Math.sin(t*.08+s.seed)*4;
 if(floorAhead>ty-4)ty=floorAhead+6;
 ty=Math.min(ty,seaLevel-8);
 if(blocked(ax,az,3,s.y)||blocked(s.x+vx*dt*4,s.z+vz*dt*4,3,s.y)){s.hdg+=1.6*dt*(s.seed%2?1:-1);vx*=.2;vz*=.2}
 const vy=Math.max(-2.2,Math.min(2.2,(ty-s.y)*.5))+flow.y*.5;
 s.x+=vx*dt;s.z+=vz*dt;s.y+=vy*dt;
 s.floor=bottomAt(s.x,s.z);
 s.y=Math.max(s.floor+3,Math.min(seaLevel-5,s.y));
 // --- fish
 const c=Math.cos(s.hdg),sn=Math.sin(s.hdg);
 for(let i=0;i<s.n;i++){
  const f=s.fish[i];
  let tx,ty2,tz;
  // formation: loose ellipsoid elongated along the heading; mill: a slowly turning ring
  const fx=s.x+c*f.side+sn*f.fwd,fz=s.z-sn*f.side+c*f.fwd,fy=s.y+f.up;
  if(mill>0){
   const ang=f.ring+t*(.9+f.k*.5),r=R*f.rr*.9+1;
   tx=fx+(s.x+Math.cos(ang)*r-fx)*mill;tz=fz+(s.z+Math.sin(ang)*r-fz)*mill;ty2=fy+(s.y+f.up*.6-fy)*mill;
  }else{tx=fx;tz=fz;ty2=fy}
  let wx=(tx-f.x)*2.1+vx,wz=(tz-f.z)*2.1+vz,wy=(ty2-f.y)*2.1+vy;
  // flight from the threat, fanned out per fish so the school bursts apart
  if(scat>0&&from){
   const ex=f.x-from.x,ez=f.z-from.z,el=Math.hypot(ex,ez)||1,fan=(f.k-.5)*1.3,cf=Math.cos(fan),sf=Math.sin(fan);
   const ux=(ex*cf-ez*sf)/el,uz=(ex*sf+ez*cf)/el,speed=(5+f.k*4)*calm;
   wx+=(ux*speed-wx)*scat;wz+=(uz*speed-wz)*scat;wy+=((f.y-from.y>0?1:-1)*1.4*f.k-wy)*scat*.5;
  }
  // personal space around Sola: fish veer off, a close pass is a harmless bump
  const px=f.x-p.x,py=f.y-p.y,pz=f.z-p.z,pd=Math.hypot(px,py,pz);
  if(pd<8){
   const push=(1-pd/8)**2*9/(pd||1);
   wx+=px*push;wy+=py*push*.6;wz+=pz*push;
   if(pd<.8&&!f.bumped){f.bumped=true;shStats.bumps++}else if(pd>1.6)f.bumped=false;
  }
  const limit=(s.kind==='tuna'?7.5:8)*calm+scat*3,sl=Math.hypot(wx,wy,wz);
  if(sl>limit){const k=limit/sl;wx*=k;wy*=k;wz*=k}
  const resp=1-Math.exp(-dt*(4+scat*6));
  f.vx+=(wx-f.vx)*resp;f.vy+=(wy-f.vy)*resp;f.vz+=(wz-f.vz)*resp;
  f.x+=f.vx*dt;f.y+=f.vy*dt;f.z+=f.vz*dt;
  if(f.y<s.floor+.8)f.y=s.floor+.8;
  if(f.y>seaLevel-1.5)f.y=seaLevel-1.5;
  const speed=Math.hypot(f.vx,f.vy,f.vz);
  if(speed>.3){
   const yaw=Math.atan2(f.vx,f.vz),dy=shAngle(f.yaw,yaw);
   f.yaw+=dy*resp;
   f.bank+=(Math.max(-.5,Math.min(.5,-dy*.8))-f.bank)*resp;
   f.pitch+=(Math.max(-.5,Math.min(.5,Math.asin(Math.max(-1,Math.min(1,f.vy/speed)))))-f.pitch)*resp;
  }
  f.beat+=preferences.motion?0:dt*(5+speed*2.2);
 }
}
function tickShoals(dt){
 shStats.schools=0;shStats.fish=0;
 if(choir||tutorialActive||mode!=='play'||!(dt>0)){if(shSchools.size&&(choir||tutorialActive))shSchools.clear();return}
 shSync();
 const gx0=Math.floor(p.x/shCellSize),gz0=Math.floor(p.z/shCellSize);
 // New cells are worked out two per tick so walking into fresh water never hitches a frame.
 let fresh=2;
 for(let i=gx0-1;i<=gx0+1;i++)for(let j=gz0-1;j<=gz0+1;j++){
  if(!shCells.has((i+4096)*8192+j+4096)){if(fresh<=0)continue;fresh--}
  for(const def of shCellList(i,j))
   if(!shSchools.has(def.id)&&Math.hypot(def.x-p.x,def.z-p.z)<shActive)shSchools.set(def.id,shSpawn(def));
 }
 for(const [id,s] of shSchools){
  if(Math.hypot(s.x-p.x,s.z-p.z)>shDrop){shSchools.delete(id);continue}
  shStep(s,Math.min(dt,.1));
  shStats.schools++;shStats.fish+=s.n;
 }
}
// ---- scanning -------------------------------------------------------------------------------------------
const shNames={tuna:['Tuna school','Thunfischschwarm','Fast, silver and harmless. They scatter if you rush them.','Schnell, silbern und harmlos. Sie zerstieben, wenn du sie jagst.'],
 sword:['Swordfish','Schwertfische','A neutral hunter of the open sea. It rarely quarrels with anything its own size.','Ein neutraler Jäger des offenen Meeres. Er streitet selten mit Dingen seiner Größe.']};
// Called on every echo ping. The first ping within 45 units of each kind of school records it once.
function scanShoals(){
 if(choir||tutorialActive)return false;
 let found=false;
 for(const s of shSchools.values()){
  const key='scan/'+(s.kind==='tuna'?'tuna':'swordfish');
  if(oceanHistory.has(key))continue;
  let near=1e9;
  for(const f of s.fish)near=Math.min(near,Math.hypot(f.x-p.x,f.y-p.y,f.z-p.z));
  if(near>45)continue;
  oceanHistory.add(key);gainXP(8);found=true;
  const n=shNames[s.kind];
  announce(mt(n[0],n[1])+' · '+mt(n[2],n[3])+' · +8 '+mt('XP','EP'),4);
  if(typeof saveCampaign==='function')saveCampaign(true);
 }
 return found;
}
function shoalList(){return [...shSchools.values()]}
// ---- drawing --------------------------------------------------------------------------------------------
function shDrawSword(f,dist){
 const sn=Math.sin(f.yaw),cs=Math.cos(f.yaw),cp=Math.cos(f.pitch),sp=Math.sin(f.pitch),k=f.size*.62;
 const fx=sn*cp,fy=sp,fz=cs*cp;
 const at=(d,u)=>[f.x+fx*d*k,f.y+fy*d*k+u*k,f.z+fz*d*k];
 const wag=preferences.motion?0:Math.sin(f.beat)*.12*k;
 mesh(f.x,f.y,f.z,.2*k,.22*k,.78*k,['#a9bccb','#4f6f8f','#2b405a'],f.yaw,9);
 branch(at(.7,0),at(1.9,.04),.045*k,.008*k,'#b6c0c6',5,surface.metal);
 shStats.primitives+=2;
 if(dist>34)return;
 mesh(...at(-.15,.34),.025*k,.3*k,.3*k,['#34506e'],f.yaw,6);
 mesh(f.x-fx*.88*k+cs*wag,f.y-fy*.88*k,f.z-fz*.88*k-sn*wag,.03*k,.34*k,.16*k,['#3c5b7a','#2b405a'],f.yaw,6);
 shStats.primitives+=2;
}
function drawShoals(){
 shStats.drawn=0;shStats.primitives=0;
 if(economy||choir||tutorialActive||cam.y>seaLevel+1||!shSchools.size)return;
 const fast=preferences.quality==='fast',instanceCap=fast?70:preferences.quality==='sharp'?340:240,primCap=fast?36:72,range=fast?40:64;
 let instances=0;
 for(const s of shSchools.values()){
  if(!attends(s.x,s.y,s.z,shRadius(s)+8,range+14))continue;
  for(const f of s.fish){
   const dx=f.x-cam.x,dy=f.y-cam.y,dz=f.z-cam.z,d2=dx*dx+dy*dy+dz*dz;
   if(d2>range*range)continue;
   if(s.kind==='tuna'){
    if(renderer){
     if(instances>=instanceCap)continue;
     renderer.sprat(f,Math.sin(f.yaw),Math.cos(f.yaw));instances++;shStats.drawn++;
    }else if(shStats.primitives<36&&d2<576){
     const sn=Math.sin(f.yaw),cs=Math.cos(f.yaw);
     mesh(f.x,f.y,f.z,.16,.2,.52,['#b9c9d2','#5f7f98','#2f4a63'],f.yaw,8);
     mesh(f.x-sn*.5,f.y,f.z-cs*.5,.03,.2,.14,['#4a6a84'],f.yaw,6);
     shStats.primitives+=2;shStats.drawn++;
    }
   }else if(shStats.primitives<primCap){
    shDrawSword(f,Math.sqrt(d2));shStats.drawn++;
   }
  }
 }
}
