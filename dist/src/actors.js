'use strict';
function bodyPose(){
 const angle=swimYaw, sn=Math.sin(angle), cs=Math.cos(angle);
 const fire=attack>0?1-attack/.34:1;
 const recoil=Math.sin(Math.PI*Math.min(1,fire/.57))*(1-fire);
 const dash=Math.sin(Math.PI*Math.min(1,dodge/.36));
 const drive=dash*.88+Math.min(1,boost*2.6)*.50;
 // Draw the fins back as the shot loads, then open them during recovery.
 const loading=preferences.motion?0:(chargeAge??0)/chargeSeconds;
 const snap=preferences.motion?0:Math.sin(fire*Math.PI*2)*(1-fire);
 const sweep=preferences.motion?0:dash;
 const riding=ridePose(sn,cs);
 const pitch=riding.pitch+Math.max(-.63,Math.min(.63,p.vy*.08))+recoil*(suit==='breaker'?-.37:suit==='tide'?.28:-.18)-drive*.095-.095*loading+.07*snap;
 const bank=riding.bank-.21*rig.turn+Math.sin(Math.atan2(p.dx,p.dz)-angle)*.18+(suit==='arc'?recoil*.23:0)+sweep*.32+(rig.rollAngle||0);
 const cp=Math.cos(pitch),sp=Math.sin(pitch),cb=Math.cos(bank),sb=Math.sin(bank);
 const bob=riding.lift+.065*snap+Math.sin(gait)*(.022+swimSpeed*.003);
 const stroke=Math.sin(gait-.8)*(.045+Math.min(swimSpeed,14)*.020)+Math.sin(gait-1.6)*drive*.20-recoil*.15-.36*loading-.37*sweep+.34*snap;
 const rotation=(x,y,z)=>{
  const sx=x*cb-y*sb, sy=x*sb+y*cb;
  const py=sy*cp+z*sp,pz=z*cp-sy*sp;
  return [cs*sx+sn*pz,py,cs*pz-sn*sx];
 };
 const lookTarget=lock??(pulse?.age<1?pulse.echoes[0]?.item:null);
 const relative=lookTarget?Math.atan2(lookTarget.x-p.x,lookTarget.z-p.z)-angle:0;
 const neckTurn=Math.max(-.27,Math.min(.27,Math.atan2(Math.sin(relative),Math.cos(relative))));
 const motion=[gait,.035+Math.min(swimSpeed,12)*.025+drive*.12,stroke*.65,neckTurn];
 const skinned=solaAssets;
 if(skinned)rigPose(solaAssets.high,neckTurn);
 const at=(x,y,z,region=0)=>{
  const local=region===-1?[x,y,z]:skinned?gearPoint(x,y,z):solaLocalPose(x,y,z,region,motion);
  const [dx,dy,dz]=rotation(...local);
  return [p.x+dx-sn*recoil*.24,p.y+dy+bob,p.z+dz-cs*recoil*.24];
 };
 return {at,rotation,stroke,angle,drive,neckTurn,motion};
}
function flipper(at,root,curve,span,width,thickness,color){
 const slices=renderer?9:6,sides=renderer?10:6;
 const rows=Array.from({length:slices+1},(_,i)=>{
  const t=i/slices, envelope=Math.sin(Math.PI*(.17+.83*t))**.81;
  const [x,y,z]=curve(t);
  return Array.from({length:sides},(_,j)=>{
   const a=j*TAU/sides;
   return at(root[0]+x*span,root[1]+y+Math.cos(a)*thickness*envelope,root[2]+z+Math.sin(a)*width*envelope);
  });
 });
 const normals=renderer?rows.map(row=>{
  const center=[0,1,2].map(axis=>row.reduce((sum,point)=>sum+point[axis],0)/row.length);
  return row.map(point=>{
   const vector=point.map((coordinate,axis)=>coordinate-center[axis]);
   const length=Math.hypot(...vector)||1;
   return vector.map(coordinate=>coordinate/length);
  });
 }):null;
 for(let i=0;i<slices;i++)for(let j=0;j<sides;j++){
  const next=(j+1)%sides;
  const light=.63+.42*Math.max(0,Math.cos((j+.5)*TAU/sides));
  const vertices=[rows[i][j],rows[i][next],rows[i+1][next],rows[i+1][j]];
  if(normals)polygon(vertices,color,null,[normals[i][j],normals[i][next],normals[i+1][next],normals[i+1][j]],surface.skin);
  else polygon(vertices,shade(color,light));
 }
}
let surfaceBreathArmed=false,breachArmed=false,airborne=false;
let surfaceMend=0;
// Suit armour lives in suitgear.js (one drawer per suit, with the change animation).
function drawRigArmor(at,angle){drawSuitArmor(at,angle);}
function drawPlayer(){
 const pose=bodyPose(),{at,stroke,angle}=pose;
 if(renderer){
  const basis=[...pose.rotation(1,0,0),...pose.rotation(0,1,0),...pose.rotation(0,0,1)];
  const tint=hurt>0&&!preferences.motion?[1.15,.84,.83]:suitBodyTint();
  renderer.actor(solaAssets?(economy||preferences.quality==='fast'?'solaLite':'solaRig'):'sola',at(0,0,0),basis,pose.motion,tint);
 }else drawAbyssFallback('sola',at);
 drawRigArmor(at,angle);
 // A brass depth gauge is stitched into the collar, facing the trailing camera.
 const gauge=at(-.25,.37,.02);
 mesh(...gauge,.115,.102,.049,['#c1a174','#877457','#5b584f'],angle,14,surface.metal);
 mesh(...at(-.25,.37,-.021),.092,.081,.026,['#ded0a1','#b5ad8a'],angle,12);
 for(let i=0;i<5;i++){
  const a=-1.9+i*.95,dx=Math.sin(a),dy=Math.cos(a);
  branch(at(-.25+dx*.070,.37+dy*.061,-.041),at(-.25+dx*.082,.37+dy*.072,-.041),.005,.004,'#474f49',5);
 }
 const dial=-1.9+Math.min(1,Math.max(0,(seaLevel-p.y)/120))*3.8;
 branch(at(-.25,.37,-.052),at(-.25+.064*Math.sin(dial),.37+.060*Math.cos(dial),-.052),.009,.004,'#a94435',6);
 drawForgeGear(at,angle);

 if(chargeAge!==null&&chargeAge>.08&&suitTrait('charge')){
  // Round orb growing in front of the muzzle; it brightens and pulses faster once the shot is ready.
  const prog=Math.min(1,chargeAge/chargeSeconds),radius=.08+prog*.25,ready=prog>=1;
  const centre=at(0,-.03,1.50+radius*.9);
  if(typeof shotFx!=='undefined'&&shotFx.drawCharge(suit,centre,prog,ready,[p.dx,p.dy,p.dz])){/* each rig charges its own shape */}
  else{
  drawOrb(centre[0],centre[1],centre[2],radius,orbTone(suit),0,ready?1.35:.7+.4*prog,ready?26:15);
  if(ready&&!preferences.motion&&typeof orientedRing==='function'&&typeof perpendicular==='function'){
   const [u,v]=perpendicular(p.dx,p.dy,p.dz);
   orientedRing(centre,u,v,radius*(1.45+.12*Math.sin(time*14)),.04,waterColor(orbTone(suit).halo,.55),preferences.quality==='fast'?12:20);
  }
  }
 }
 drawSuitFx();
 if(typeof drawShield==='function')drawShield();
 if(typeof drawEcho==='function')drawEcho();
}
// Sleek lofted body: the key profile is subdivided with a Catmull-Rom spline and
// shaded with analytic ellipse normals, so there are no visible facets.
function smoothProfile(profile,subdivisions){
 const out=[];
 const at=(i)=>profile[Math.max(0,Math.min(profile.length-1,i))];
 for(let seg=0;seg<profile.length-1;seg++){
  for(let s=0;s<subdivisions;s++){
   const t=s/subdivisions,t2=t*t,t3=t2*t,p0=at(seg-1),p1=at(seg),p2=at(seg+1),p3=at(seg+2);
   const cr=(a,b,c,d)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
   out.push([cr(p0[0],p1[0],p2[0],p3[0]),Math.max(0,cr(p0[1],p1[1],p2[1],p3[1])),Math.max(0,cr(p0[2],p1[2],p2[2],p3[2]))]);
  }
 }
 out.push(profile[profile.length-1]);
 return out;
}
// Round the nose: replace the last ring (a thin point) by an elliptical cap that starts at the ring before it, so a snout or beak
// ends in a rounded dome instead of a spike. Rings stay [z, half width, half height].
function capTip(keys,steps=4){
 if(keys.length<2)return keys;
 const [z0,w0,h0]=keys.at(-2),[z1]=keys.at(-1),out=keys.slice(0,-1);
 for(let k=1;k<=steps;k++){
  const u=k/steps,round=Math.sqrt(Math.max(0,1-u*u));
  out.push([z0+(z1-z0)*u,w0*round,h0*round]);
 }
 return out;
}
// Chaikin corner cutting for a closed outline: every pass turns each corner into two, so paddles and flukes get round edges.
function roundOutline(points,passes=1){
 let pts=points;
 for(let n=0;n<passes;n++){
  const next=[];
  for(let i=0;i<pts.length;i++){
   const a=pts[i],b=pts[(i+1)%pts.length];
   next.push(a.map((v,c)=>v*.75+b[c]*.25),a.map((v,c)=>v*.25+b[c]*.75));
  }
  pts=next;
 }
 return pts;
}
// Body rings [z, half width, half height] along the spine, nose at +z. The shark is a round torpedo with a
// pointed snout and a slim tail stalk; the orca is a deeper, blunter body.
const SHARK_KEYS=[[-1.43,.05,.075],[-1.16,.095,.125],[-.87,.19,.23],[-.45,.31,.36],[0,.37,.41],[.47,.34,.35],[.85,.22,.22],[1.12,.12,.115],[1.36,.025,.03]];
const ORCA_KEYS=[[-1.42,.09,.09],[-1.20,.19,.18],[-.90,.32,.28],[-.45,.46,.39],[0,.49,.43],[.50,.42,.37],[.86,.31,.29],[1.15,.11,.14],[1.20,0,.02]];
// Linear [half width, half height] of a ring list at z.
function ringAt(keys,z){
 for(let i=1;i<keys.length;i++){
  if(z<=keys[i][0]){
   const a=keys[i-1],b=keys[i],t=Math.max(0,(z-a[0])/((b[0]-a[0])||1));
   return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  }
 }
 return [keys.at(-1)[1],keys.at(-1)[2]];
}
// Species looks. skin runs belly to back; fin is the fin blade colour; tip an optional pale fin tip.
// Sharks: roles 12..17 (reef, blue, hammerhead, tiger, great white, goblin). Orca body: roles 7..11.
const SHARK_LOOKS={
 base:{skin:['#e8eeee','#b3c3c9','#6f8799','#456279'],fin:'#4a6479'},
 12:{skin:['#f2f4ef','#c8d1cc','#8696a0','#4f6070'],fin:'#4d5d68',tip:'#ffffff'},
 13:{skin:['#f2f7f9','#a4c9e2','#3d78bd','#203f86'],fin:'#2c4f93',girth:.9,pect:1.32},
 14:{skin:['#ece9d8','#c4bb99','#8f8460','#5d5238'],fin:'#5a5039'},
 15:{skin:['#eee9d3','#cdc79f','#94946f','#586a56'],fin:'#5b6b58',stripes:1},
 16:{skin:['#fcfdfc','#e1e8ea','#7f93a3','#43566a'],fin:'#3e4f60',tip:'#232d37',girth:1.2},
 17:{skin:['#f3dcd6','#e3bdb8','#c79aa4','#a97c8c'],fin:'#b8899a'}
};
const ORCA_LOOKS={
 base:{skin:['#f4f7f6','#aebfc6','#1c2733','#0d141c'],fin:'#1d2a3b',mode:'orca',dorsal:1},
 8:{skin:['#f1f2ee','#d1d5d1','#a3abac','#78828a'],fin:'#8a949a',mode:'plain',dorsal:.2},
 9:{skin:['#5d636c','#3c424b','#282e37','#191e26'],fin:'#232832',mode:'plain',dorsal:.62,fspan:1.2,fchord:.34,fsweep:.62},
 10:{skin:['#e8edef','#7f90a0','#36455a','#242f3d'],fin:'#2e3b4d',mode:'belly',dorsal:.4},
 11:{skin:['#7e898e','#606d75','#49565f','#35424c'],fin:'#3b4852',mode:'plain',dorsal:.3,fspan:.55,fchord:.5,fsweep:.24}
};
const scaledKeys=(keys,g)=>g?keys.map(([z,w,h])=>[z,w*g,h*(1+(g-1)*.6)]):keys;
const sharkLook=id=>SHARK_LOOKS[id]||SHARK_LOOKS.base;
const orcaLook=id=>ORCA_LOOKS[id]||ORCA_LOOKS.base;
const HAMMER_KEYS=[...SHARK_KEYS.slice(0,6),[.78,.235,.23],[.95,.17,.16],[1.08,.08,.08]];
const rfRGBCache=new Map();
const rfRGBc=h=>{let c=rfRGBCache.get(h);if(!c){c=rfRGB(h);rfRGBCache.set(h,c)}return c};
const predatorPaint=new Map();
// Per-vertex colours for a predator body: a continuous belly-to-back gradient with a soft lateral-line transition, plus the
// species marks (orca patches, tiger stripes) as flat or darkened faces on top.
function predatorColors(profile,sides,orca,flashing,look){
 const key=[orca,flashing,look.skin.join(),look.mode,profile.length,profile.at(-2)[0],sides].join('|');
 let grid=predatorPaint.get(key);if(grid)return grid;
 const skin=flashing?['#c1d6d3','#a9c7c7','#a9c7c7','#a9c7c7']:look.skin,mode=flashing?'plain':look.mode,stops=skin.map(rfRGBc);
 const grad=t=>{const x=Math.max(0,Math.min(1,t))*(stops.length-1),i=Math.min(stops.length-2,Math.floor(x));return rfMix(stops[i],stops[i+1],x-i)};
 const base=up=>{const raw=(up+1)*.5,e=Math.max(0,Math.min(1,(raw-.36)/.30));return grad(orca&&mode==='plain'?raw:raw*.35+e*e*(3-2*e)*.65)};
 // Orca and belly-white marks are soft-edged masks evaluated per vertex (a z window times an "up" threshold), so the patches have
 // smooth curved borders instead of the stair-stepped edge of flat painted faces.
 const low=(edge,w,up)=>1-rfStep(edge-w,edge+w,up),win=(z0,z1,w,z)=>rfStep(z0-w,z0+w,z)*(1-rfStep(z1-w,z1+w,z));
 const white=rfRGBc('#f4f8f7'),belly=rfRGBc('#e8eef0'),saddle=rfRGBc('#7d8995');
 const paint=(z,up)=>{
  if(!orca||flashing||mode==='plain')return base(up);
  if(mode==='belly')return rfMix(base(up),belly,low(-.35,.08,up)*rfStep(-1.2,-1.02,z));
  const lobe=.36-Math.abs(z+.6)*.55,m=Math.max(low(-.22,.09,up)*rfStep(-1.35,-1.15,z),low(lobe,.09,up)*win(-1.1,-.12,.07,z),low(.05,.09,up)*rfStep(.47,.63,z));
  const black=grad(.84+.16*Math.max(0,up)),sd=rfStep(.34,.48,up)*win(-.62,-.12,.08,z)*(1-m);
  return rfMix(rfMix(black,white,m),saddle,sd);
 };
 const cols=profile.map(([z])=>Array.from({length:sides},(_,i)=>paint(z,Math.cos(i*TAU/sides))));
 grid=[];
 for(let r=0;r<profile.length-1;r++){
  const row=[];
  for(let i=0;i<sides;i++){
   const k=(i+1)%sides;
   row.push([cols[r][i],cols[r][k],cols[r+1][k],cols[r+1][i]].map(rfHex));
  }
  grid.push(row);
 }
 predatorPaint.set(key,grid);return grid;
}
function predatorBody(at,angle,orca,flashing,far,look,keys){
 look=look||(orca?ORCA_LOOKS.base:SHARK_LOOKS.base);
 keys=keys||scaledKeys(orca?ORCA_KEYS:SHARK_KEYS,look.girth);
 const profile=smoothProfile(capTip(keys,far?3:4),far?1:2),sides=far?14:24;
 const ca=Math.cos(angle),sa=Math.sin(angle);
 const rows=profile.map(([z,w,h])=>Array.from({length:sides},(_,i)=>{
  const a=i*TAU/sides;return at(Math.sin(a)*w,1+Math.cos(a)*h,z);
 }));
 // Per-row slopes of the half-width and half-height along the body.
 const slope=profile.map((row,r)=>{
  const a=profile[Math.max(0,r-1)],b=profile[Math.min(profile.length-1,r+1)],dz=(b[0]-a[0])||1;
  return [(b[1]-a[1])/dz,(b[2]-a[2])/dz];
 });
 const normals=profile.map(([z,w,h],r)=>Array.from({length:sides},(_,i)=>{
  const a=i*TAU/sides,sn=Math.sin(a),cs=Math.cos(a);
  let nx=h*sn,ny=w*cs,nz=-(w*slope[r][1]*cs*cs+h*slope[r][0]*sn*sn);
  // At a zero-width tip the cross-section normal vanishes: point it along the body.
  let length=Math.hypot(nx,ny,nz);
  if(length<1e-6){nx=0;ny=0;nz=1;length=1}
  nx/=length;ny/=length;nz/=length;
  return [nx*ca+nz*sa,ny,-nx*sa+nz*ca];
 }));
 const paint=predatorColors(profile,sides,orca,flashing,look);
 for(let r=0;r<rows.length-1;r++){
  for(let i=0;i<sides;i++){
   const k=(i+1)%sides,c=paint[r][i];
   polygon([rows[r][i],rows[r][k],rows[r+1][k],rows[r+1][i]],c[0],null,[normals[r][i],normals[r][k],normals[r+1][k],normals[r+1][i]],surface.skin,c);
  }
 }
 return profile.map(([z,w,h])=>[z,w,h,-h]);
}
// Catmull-Rom through the fin levels (y, leading z, trailing z) so the edges curve instead of running in straight segments.
function smoothLevels(levels){
 if(levels.length<3)return levels;
 const out=[],at=i=>levels[Math.max(0,Math.min(levels.length-1,i))];
 for(let i=0;i<levels.length-1;i++){
  const p0=at(i-1),p1=at(i),p2=at(i+1),p3=at(i+2);
  for(const t of [0,.5]){
   const t2=t*t,t3=t2*t;
   out.push(p1.map((_,c)=>.5*((2*p1[c])+(-p0[c]+p2[c])*t+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t2+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*t3)));
  }
 }
 out.push(levels.at(-1));
 return out;
}
// A thin swept fin: levels are [y, z of the leading edge, z of the trailing edge],
// drawn as two quad strips (one per side) so it reads as a blade, not a cone.
function finBlade(at,levels,halfThickness,color){
 levels=smoothLevels(levels);
 const left=at(-1,1,0),centre=at(0,1,0),n=[left[0]-centre[0],left[1]-centre[1],left[2]-centre[2]];
 const length=Math.hypot(...n)||1;n[0]/=length;n[1]/=length;n[2]/=length;
 for(const side of [-1,1]){
  const normal=n.map(v=>-v*side),count=levels.length;
  for(let l=0;l<count-1;l++){
   const t0=l/(count-1),t1=(l+1)/(count-1);
   const x0=side*halfThickness*(1-t0*.85),x1=side*halfThickness*(1-t1*.85);
   const a=levels[l],b=levels[l+1];
   polygon([at(x0,a[0],a[1]),at(x0,a[0],a[2]),at(x1,b[0],b[2]),at(x1,b[0],b[1])],color,null,[normal,normal,normal,normal],surface.skin);
  }
 }
}
// ---- Rounded organic forms (2026-12-28, second roundness pass) ----
// Bodies, fins, flippers and flukes are lofts of closed rings. Normals come from the grid itself (central
// differences, flipped to point away from the ring centre), so every surface is smooth, and colours are
// per vertex so the countershading is a true gradient instead of 17 palette bands.
const rfRGB=h=>{const n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255]};
const rfHex=c=>'#'+c.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
const rfMix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const rfStep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
// Catmull-Rom through N-tuple keys, `sub` rows per segment.
function rfSpline(keys,sub){
 const out=[],pick=i=>keys[Math.max(0,Math.min(keys.length-1,i))];
 for(let s=0;s<keys.length-1;s++)for(let k=0;k<sub;k++){
  const t=k/sub,t2=t*t,t3=t2*t,a=pick(s-1),b=pick(s),c=pick(s+1),d=pick(s+2);
  out.push(b.map((_,q)=>.5*(2*b[q]+(-a[q]+c[q])*t+(2*a[q]-5*b[q]+4*c[q]-d[q])*t2+(-a[q]+3*b[q]-3*c[q]+d[q])*t3)));
 }
 out.push(keys.at(-1).slice());
 return out;
}
// Dome cap for [z,w,top,bottom] rings: rows follow a quarter circle from the last ring to a point at tipZ.
function rfCap(rows,tipZ,steps){
 const [z0,w,top,bot]=rows.at(-1),mid=(top+bot)/2,hh=(top-bot)/2,out=rows.slice();
 for(let k=1;k<=steps;k++){
  const th=k/steps*Math.PI/2,r=Math.cos(th);
  out.push([z0+(tipZ-z0)*Math.sin(th),w*r,mid+hh*r,mid-hh*r]);
 }
 return out;
}
function rfNormals(rows){
 const J=rows.length,out=[];
 const cen=rows.map(r=>{const c=[0,0,0];for(const p of r){c[0]+=p[0];c[1]+=p[1];c[2]+=p[2]}return c.map(v=>v/r.length)});
 for(let j=0;j<J;j++){
  const n=rows[j].length,a=rows[Math.max(0,j-1)],b=rows[Math.min(J-1,j+1)],row=[];
  for(let i=0;i<n;i++){
   const p=rows[j][i],l=rows[j][(i+n-1)%n],r=rows[j][(i+1)%n],u=a[i],v=b[i];
   const du=[r[0]-l[0],r[1]-l[1],r[2]-l[2]],dv=[v[0]-u[0],v[1]-u[1],v[2]-u[2]];
   let x=du[1]*dv[2]-du[2]*dv[1],y=du[2]*dv[0]-du[0]*dv[2],z=du[0]*dv[1]-du[1]*dv[0],len=Math.hypot(x,y,z);
   if(len<1e-12){
    // A collapsed ring (the tip of a nose or fin): point along the loft.
    const k=j>J/2?[cen[J-1][0]-cen[Math.max(0,J-2)][0],cen[J-1][1]-cen[Math.max(0,J-2)][1],cen[J-1][2]-cen[Math.max(0,J-2)][2]]:[cen[0][0]-cen[Math.min(J-1,1)][0],cen[0][1]-cen[Math.min(J-1,1)][1],cen[0][2]-cen[Math.min(J-1,1)][2]];
    x=k[0];y=k[1];z=k[2];len=Math.hypot(x,y,z)||1;
   }else if(x*(p[0]-cen[j][0])+y*(p[1]-cen[j][1])+z*(p[2]-cen[j][2])<0){x=-x;y=-y;z=-z}
   row.push([x/len,y/len,z/len]);
  }
  out.push(row);
 }
 return out;
}
function rfDraw(rows,colors,material=surface.skin){
 const nrm=rfNormals(rows),n=rows[0].length;
 for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
  const k=(i+1)%n;
  polygon([rows[j-1][i],rows[j-1][k],rows[j][k],rows[j][i]],colors[j][i],null,[nrm[j-1][i],nrm[j-1][k],nrm[j][k],nrm[j][i]],material,[colors[j-1][i],colors[j-1][k],colors[j][k],colors[j][i]]);
 }
}
// Lens-shaped blade rings. Each row {x,y,z0,z1,t}: centre x/y, leading and trailing z, half thickness; `nrm` is the thickness
// axis. The section has a rounded leading edge (thickness grows with sqrt(c)) and a fine trailing edge.
// Returns {rings, side, chord}: the ring points plus, per point, the side (+1/-1/0) and chord fraction for colouring.
function rfBlade(rows,nrm,cuts=[0,.04,.14,.32,.56,.8,1]){
 const lens=c=>2.6*Math.sqrt(c)*(1-c),seq=[[0,0]];
 for(const c of cuts.slice(1))seq.push([c,1]);
 for(const c of cuts.slice(1,-1).reverse())seq.push([c,-1]);
 const rings=rows.map(r=>seq.map(([c,s])=>{
  const o=s*r.t*lens(c);
  return [r.x+nrm[0]*o,r.y+nrm[1]*o,r.z0+(r.z1-r.z0)*c+nrm[2]*o];
 }));
 return {rings,side:seq.map(q=>q[1]),chord:seq.map(q=>q[0])};
}
// A lens-section fin from row({s}) callbacks, mapped through `at`; paint(s,side,chord) returns an RGB array or hex.
function rfFin(at,n,nrm,row,paint,cuts){
 const bl=rfBlade(Array.from({length:n+1},(_,j)=>row(j/n)),nrm,cuts);
 const rings=bl.rings.map(r=>r.map(p=>at(...p)));
 const cols=bl.rings.map((_,j)=>bl.side.map((sd,i)=>{const c=paint(j/n,sd,bl.chord[i]);return typeof c==='string'?c:rfHex(c)}));
 rfDraw(rings,cols);
}
// A thin dark strip lying on a lofted body (mouth line, gill slit): path is a list of [z, ring angle], half the strip width,
// base is added to the local y (the predators sit one unit above the origin).
function rfStrip(at,rows,path,half,color,lift=.004,base=0){
 const hw=typeof half==='function'?half:()=>half;
 const pts=path.map(([z,a])=>rfSurface(rows,z,a));
 let prev=null;
 pts.forEach((s,k)=>{
  const a=pts[Math.max(0,k-1)].p,b=pts[Math.min(pts.length-1,k+1)].p,t=[b[0]-a[0],b[1]-a[1],b[2]-a[2]];
  let sx=s.n[1]*t[2]-s.n[2]*t[1],sy=s.n[2]*t[0]-s.n[0]*t[2],sz=s.n[0]*t[1]-s.n[1]*t[0];
  const l=Math.hypot(sx,sy,sz)||1;sx/=l;sy/=l;sz/=l;
  const mk=d=>at(s.p[0]+s.n[0]*lift+sx*d,s.p[1]+base+s.n[1]*lift+sy*d,s.p[2]+s.n[2]*lift+sz*d),half=hw(k/Math.max(1,pts.length-1));
  const o=at(s.p[0],s.p[1]+base,s.p[2]),q=at(s.p[0]+s.n[0]*.05,s.p[1]+base+s.n[1]*.05,s.p[2]+s.n[2]*.05);
  const nn=[q[0]-o[0],q[1]-o[1],q[2]-o[2]],nl=Math.hypot(...nn)||1,nw=nn.map(v=>v/nl);
  const cur=[mk(-half),mk(half),nw];
  if(prev)polygon([prev[0],prev[1],cur[1],cur[0]],color,null,[prev[2],prev[2],cur[2],cur[2]],surface.skin);
  prev=cur;
 });
}
// ---- Sill, the dolphin ----
// Rings are [z, half width, top y, bottom y] along the spine (nose at +z): a streamlined peduncle, a deep chest, a rounded melon
// that dips in a soft forehead crease into a short, wide beak with a slightly shorter lower jaw.
const DOLPHIN_KEYS=[[-1.46,.024,.036,-.03],[-1.30,.05,.078,-.056],[-1.10,.098,.13,-.1],[-.85,.18,.21,-.19],[-.55,.27,.285,-.275],[-.2,.335,.335,-.325],
 [.15,.365,.35,-.335],[.42,.36,.355,-.31],[.62,.325,.37,-.26],[.80,.27,.385,-.19],[.93,.205,.31,-.13],[1.02,.155,.2,-.105],[1.12,.12,.135,-.092],[1.22,.09,.1,-.075]];
const DOLPHIN_TIP=1.32,DOLPHIN_EYE=[.62,Math.PI/2-.30];
// Bottlenose grey with a warm bias: the water tint adds blue everywhere, so the palette itself stays neutral grey-brown.
const DOLPHIN_SHADES={belly:rfRGB('#fbf3e9'),flank:rfRGB('#adaca9'),cape:rfRGB('#605f5f'),line:rfRGB('#484646'),patch:rfRGB('#4a4949'),lip:rfRGB('#ecf0f0'),fin:rfRGB('#585859'),finPale:rfRGB('#bdbcba')};
function dolphinTone(z,a){
 const S=DOLPHIN_SHADES,up=Math.cos(a);
 // The cape dips low over the beak and the back, and a pale blaze climbs the flank under the dorsal fin.
 const blaze=Math.exp(-(((z-.25)/.42)**2)),edge=.34+.36*blaze-.78*rfStep(.9,1.3,z);
 let c=rfMix(S.belly,S.flank,rfStep(-.62,.12,up));
 c=rfMix(c,S.cape,rfStep(edge-.22,edge+.3,up));
 c=rfMix(c,S.line,rfStep(.72,1,up)*.85);
 const aa=a>Math.PI?2*Math.PI-a:a,d=Math.hypot(z-DOLPHIN_EYE[0],(aa-DOLPHIN_EYE[1])*.3);
 return rfMix(c,S.patch,.55*(1-rfStep(0,.19,d)));
}
const dolphinSkin=new Map();
function dolphinGrid(sides,sub,steps){
 const key=sides+'/'+sub+'/'+steps;
 let g=dolphinSkin.get(key);
 if(g)return g;
 const rows=rfCap(rfSpline(DOLPHIN_KEYS,sub),DOLPHIN_TIP,steps);
 const hex=rows.map(([z])=>Array.from({length:sides},(_,i)=>rfHex(dolphinTone(z,TAU*i/sides))));
 g={rows,hex};dolphinSkin.set(key,g);return g;
}
function rfKeyAt(rows,z){
 let j=1;while(j<rows.length-1&&rows[j][0]<z)j++;
 const a=rows[j-1],b=rows[j],t=Math.max(0,Math.min(1,(z-a[0])/((b[0]-a[0])||1)));
 return a.map((v,i)=>v+(b[i]-v)*t);
}
// Surface point and outward normal (local space) at spine position z and ring angle a (0 = top, PI/2 = right side).
function rfSurface(rows,z,a){
 const k=rfKeyAt(rows,z),q=rfKeyAt(rows,z+.02),r=rfKeyAt(rows,z-.02);
 const w=k[1],mid=(k[2]+k[3])/2,hh=(k[2]-k[3])/2,dw=(q[1]-r[1])/.04,dm=((q[2]+q[3])-(r[2]+r[3]))/.08,dh=((q[2]-q[3])-(r[2]-r[3]))/.08;
 const s=Math.sin(a),c=Math.cos(a);
 let nx=hh*s,ny=w*c,nz=-(w*c*(dm+dh*c)+hh*s*s*dw);const l=Math.hypot(nx,ny,nz)||1;
 return {p:[w*s,mid+hh*c,z],n:[nx/l,ny/l,nz/l]};
}
function dolphinModel(at,beat,close){
 const sides=close?28:12,sub=close?2:1,S=DOLPHIN_SHADES,{rows,hex}=dolphinGrid(sides,sub,close?5:3);
 const world=rows.map(([z,w,top,bot])=>Array.from({length:sides},(_,i)=>{
  const a=TAU*i/sides,mid=(top+bot)/2,hh=(top-bot)/2;return at(Math.sin(a)*w,mid+Math.cos(a)*hh,z);
 }));
 rfDraw(world,hex);
 // A thin dark mouth line from the beak almost to the eye, curling up into a smile at the corner.
 const out=(p,n,d)=>[p[0]+n[0]*d,p[1]+n[1]*d,p[2]+n[2]*d];
 const wn=(p,n)=>{const o=at(...p),q=at(p[0]+n[0]*.05,p[1]+n[1]*.05,p[2]+n[2]*.05),d=[q[0]-o[0],q[1]-o[1],q[2]-o[2]],l=Math.hypot(...d)||1;return d.map(v=>v/l)};
 if(close)for(const side of [-1,1]){
  let prev=null;
  for(let j=0;j<=14;j++){
   const u=j/14,z=.74+u*.56,off=-.05-.2*((1-u)**3)+.44*(u**1.4),pair=[];
   for(const w of [-.045,.045]){
    const a=side>0?Math.PI/2+off+w:Math.PI*1.5-off+w*-1,sf=rfSurface(rows,z,a);
    pair.push({p:at(...out(sf.p,sf.n,.004)),n:wn(sf.p,sf.n)});
   }
   if(prev)polygon([prev[0].p,prev[1].p,pair[1].p,pair[0].p],'#3a4048',null,[prev[0].n,prev[1].n,pair[1].n,pair[0].n],surface.skin);
   prev=pair;
  }
 }
 // Dorsal fin: a falcate blade with a thick, blended base, a convex front edge and a concave trailing edge and a rounded tip.
 const topAt=z=>rfKeyAt(rows,z)[2],n=close?10:6;
 {
  const rowsD=Array.from({length:n+1},(_,j)=>{
   const s=j/n,c=.62*(1-.7*s)*Math.sqrt(Math.max(0,1-s**5)),zc=-.08-.32*s**1.3;
   return {x:0,y:topAt(zc)-.06+s*(.44+.06*(1-s)),z0:zc+c/2,z1:zc-c/2,t:.044*(1-.6*s)+.004};
  });
  const bl=rfBlade(rowsD,[1,0,0],close?undefined:[0,.2,.6,1]);
  const rings=bl.rings.map(r=>r.map(p=>at(...p)));
  const cols=bl.rings.map((_,j)=>bl.chord.map((c,i)=>rfHex(rfMix(rfMix(DOLPHIN_SHADES.cape,S.fin,rfStep(0,.7,j/n)),S.finPale,.28*rfStep(.55,1,c)*(j/n)))));
  rfDraw(rings,cols);
 }
 // Pectoral flippers: broad rounded paddles that sweep back and down, pale underneath.
 for(const side of [-1,1]){
  const phi=.62,dir=[side*Math.cos(phi),-Math.sin(phi)],tn=[side*Math.sin(phi),Math.cos(phi),0],L=.62,lift=.07*beat*side;
  const rowsF=Array.from({length:n+1},(_,j)=>{
   const s=j/n,c=.36*(1-.6*s)*Math.sqrt(Math.max(0,1-s**3.4))+.012,zc=.46-.40*s**1.35;
   return {x:side*.27+dir[0]*L*s,y:-.14+dir[1]*L*s+lift*s,z0:zc+c*.42,z1:zc-c*.58,t:.026*(1-.55*s)+.004};
  });
  const bl=rfBlade(rowsF,tn,close?undefined:[0,.2,.6,1]);
  const rings=bl.rings.map(r=>r.map(p=>at(...p)));
  const cols=bl.rings.map((_,j)=>bl.side.map(sd=>rfHex(rfMix(sd<0?S.finPale:S.fin,S.flank,.25*(1-j/n)))));
  rfDraw(rings,cols);
 }
 // Tail flukes: a crescent with a median notch, thick at the root, rounded at the tips, flexing with the beat.
 {
  const m=close?10:6,rowsT=Array.from({length:2*m+1},(_,j)=>{
   const s=(j-m)/m,a=Math.abs(s),c=(.15+.30*a**.7*(1-a**1.3))*Math.sqrt(Math.max(0,1-a**6)),zc=-1.40-.23*a**1.5;
   return {x:s*.80,y:.05*beat*a**1.6+.03*beat*a,z0:zc+c*.46,z1:zc-c*.54,t:.034*(1-.72*a)+.005};
  });
  const bl=rfBlade(rowsT,[0,1,0],close?undefined:[0,.2,.6,1]);
  const rings=bl.rings.map(r=>r.map(p=>at(...p)));
  const cols=bl.rings.map(()=>bl.side.map(sd=>rfHex(sd<0?S.finPale:S.fin)));
  rfDraw(rings,cols);
 }
 // Blowhole: a small dark crescent behind the melon.
 mesh(...at(0,topAt(.40)+.004,.40),.034,.011,.017,['#2b3137'],0,7);
 // Eyes: a soft socket, a glossy dark eye and a small highlight; calm, friendly, a little behind the mouth corner.
 for(const side of [-1,1]){
  const a=side>0?DOLPHIN_EYE[1]:Math.PI*2-DOLPHIN_EYE[1],sf=rfSurface(rows,DOLPHIN_EYE[0],a),at3=(d,up=0,fwd=0)=>at(sf.p[0]+sf.n[0]*d,sf.p[1]+sf.n[1]*d+up,sf.p[2]+sf.n[2]*d+fwd);
  if(!close){mesh(...at3(0),.05,.05,.05,['#1a2733'],0,6);continue}
  mesh(...at3(-.022),.066,.066,.066,['#6d767d','#4d555c'],0,12);
  mesh(...at3(-.002,.002,.004),.046,.046,.046,['#162330','#05080c'],0,14,surface.skin);
  mesh(...at3(.036,.024,.018),.011,.011,.011,['#ffffff'],0,6,surface.light);
 }
}
function attackPose(enemy){
 const wind=windDuration(enemy);
 const duration=enemy.kind==='monsterfish'?.50:enemy.kind==='barracuda'?.44:.32;
 const prep=enemy.wind>0?Math.sin(Math.PI*Math.min(1,enemy.wind/wind)):0;
 const thrust=enemy.lunge>0?Math.sin(Math.PI*Math.min(1,enemy.lunge/duration)):0;
 const flinch=enemy.flash>0?Math.sin(Math.PI*enemy.flash/.31)*enemy.flash/.31:0;
 // Second-move poses (v109): barrel roll for the spin, raised tail for the sweep, an S-bend for sonic,
 // head up for spit and bubbles, nose down for the seabed ambush, a quiver before the bite combo.
 const tell=enemy.atk?.tell;
 let spin=0,tail=0,coil=0,rise=0;
 if(enemy.spinT>0)spin=enemy.spinAng||0;
 else if(tell==='spin')spin=.7*prep;
 if(tell==='tail')tail=prep;
 if(tell==='cone')coil=prep*1.1;
 if(tell==='spin')coil=prep*.8;
 if(tell==='mouth'||tell==='spines')rise=.3*prep;
 if(tell==='bubble')rise=.16*prep;
 if(tell==='ambush')rise=-.42*prep;
 if(tell==='combo'){coil=prep*.5;spin=Math.sin(time*46)*.09*prep}
 return {prep,thrust,flinch,spin,tail,coil,rise};
}
function drawEnemy(enemy){
 if(enemy.guardian&&typeof drawGuardian==='function')return drawGuardian(enemy);
 if(enemy.role?.body&&typeof drawBiomeBody==='function'&&drawBiomeBody(enemy))return;
 const dead=!enemy.hp, age=enemy.death?.age??3;
 const y=enemy.y-.94,{x,z,kind}=enemy,angle=enemy.swimHeading??enemy.angle;
 if(!attends(x,enemy.y,z,kind==='monsterfish'?5:2.1,drawDistance))return;
 if(Math.hypot(x-cam.x,z-cam.z)>48&&kind!=='monsterfish'){
  const color=enemy.kind==='diver'?'#77756d':enemy.kind==='octopus'?'#795a71':'#6a7c7c';
  solid(x,enemy.y,z,enemy.kind==='octopus'?.65:.47,enemy.kind==='octopus'?.56:1.1,.42,[color],8);
  return;
 }
 const far=Math.hypot(x-cam.x,z-cam.z)>25;
 const sa=Math.sin(angle),ca=Math.cos(angle);
 const settle=dead?Math.min(1,age/1.5):0;
 const animated=!dead&&!preferences.motion;
 const {prep,thrust,flinch,spin=0,tail=0,coil=0,rise=0}=animated?attackPose(enemy):{prep:0,thrust:0,flinch:0};
 const lean=animated?(enemy.lean??0):0;
 const bank=kind==='orca'&&enemy.wind<=0&&enemy.lunge<=0?.24*Math.sin(enemy.stroke*.55||0):0;
 const roll=dead?(enemy.death?.roll??1)*settle*1.35:bank-.35*lean+.32*flinch+spin;
 const cr=Math.cos(roll),sr=Math.sin(roll);
 const recoil=-.23*prep+.18*thrust-.19*flinch;
 const pitch=dead?0:(enemy.swimPitch??0)+(kind==='shark'?.38*Math.max(0,enemy.ay||0):.10)*prep-.08*thrust+.18*flinch+rise;
 const cp=Math.cos(pitch),sp=Math.sin(pitch);
 const at=(side,up,fwd)=>{
  const length=kind==='monsterfish'?3.5:kind==='piranha'?.57:1;
  const aft=Math.max(0,-fwd/length);
  const wave=dead?0:Math.sin((enemy.stroke??0)-aft*1.65)*Math.min(2,aft*aft)*length*(.065+.017*(enemy.cadence??0)+.10*thrust);
  if(tail)up+=aft*aft*tail*.9*length;
  if(coil&&kind!=='octopus'&&kind!=='diver')side+=Math.sin(aft*3.4-time*10)*coil*.2*Math.min(1,aft*aft+.3);
  if(kind==='orca')up+=wave;
  else if(kind!=='octopus'&&kind!=='diver')side+=wave+Math.min(1,aft*aft)*(.23*prep-.16*lean);
  const u=up-1, sideways=side*cr-u*sr, vertical=side*sr+u*cr;
  const reach=fwd*cp-vertical*sp+recoil;
  return [x+ca*sideways+sa*reach,y+1+vertical*cp+fwd*sp,z-sa*sideways+ca*reach];
 };
 disk(x,bottomAt(x,z)+.025,z,.79,.53,'#17212b52');
 if(enemy.role&&wildShape(enemy,at,angle,far))return;
 if(['barracuda','piranha','monsterfish'].includes(kind)){
  const beat=dead?0:Math.sin(enemy.stroke??0);
  if(!dead&&enemy.wind>0&&kind!=='monsterfish'){
   const fraction=Math.min(1,enemy.wind/windDuration(enemy));
   const span=.38+.54*(1-fraction),color=kind==='barracuda'?'#d9f3ed':'#ffd89c';
   for(const side of [-1,1])branch(at(side*.09,1,.4),at(side*span,1.05,-.28),.045,.012,color,6,surface.light);
  }
  if(kind==='monsterfish'&&!dead&&enemy.wind>0){
   const charged=1-enemy.wind/.95;
   for(const side of [-1,1])mesh(...at(side*.40,1.52,2.4),.09+.18*charged,.09+.18*charged,.12,['#ffd594'],angle,9,surface.light);
  }
  fishModel(kind,(u,v,w)=>at(u,1+v,w),beat,!far||kind==='monsterfish',enemy.wind>0);
  return;
 }
 const flash=!preferences.motion&&enemy.flash>0;
 if(!dead&&enemy.wind>0){
  disk(x,bottomAt(x,z)+.03,z,1.34,.92,'#ee563d83',20);
  mesh(...at(0,1.22,.6),.15,.095,.15,['#ff8065','#b73634'],angle,10);
 }
 if(kind==='diver'){
  // Directorate atmospheric diving suit: riveted brass helmet and collar over a
  // corrugated olive canvas suit, twin back tanks, gauntlets and weighted boots.
  const cloth=flash?['#d6aa90','#a47e6b','#7a5a4c']:['#83917a','#5f6e63','#3f4c46'];
  const brass=flash?['#f0c8a8','#b58a6e']:['#d0a35f','#8a5a33','#fbe3a6'];
  const rubber=flash?['#9a6f60']:['#2b3236','#1c2225'];
  const steel=flash?['#c9a08a']:['#8c9b95','#56635e'];
  const glass=['#8fe0ee','#1d4d66','#0c2232'];
  const band='#2f3a35';
  const act=dead?0:enemy.wind>0?Math.min(1,enemy.wind*2):enemy.lunge>0?1:0;
  const stroke=dead?0:Math.sin(enemy.stroke??0);
  const kickAmp=dead?0:(.09+Math.min(.25,(enemy.cadence??0)*.04))*(enemy.wind>0?.28:1);
  // Backpack: two tanks with brass valves and hoses running to the helmet.
  for(const side of [-1,1]){
   mesh(...at(side*.15,1.17,-.31),.115,.42,.115,steel,angle,far?8:12,surface.metal);
   mesh(...at(side*.15,1.60,-.31),.075,.06,.075,brass,angle,far?6:9,surface.metal);
   if(!far){
    branch(at(side*.15,1.64,-.31),at(side*.30,1.82,-.25),.032,.03,'#20272a',6);
    branch(at(side*.30,1.82,-.25),at(side*.25,1.86,-.06),.03,.03,'#20272a',6);
    branch(at(side*.15,.80,-.30),at(side*.15,.76,-.30),.125,.125,brass[1],8,surface.metal);
   }
  }
  mesh(...at(0,1.30,-.28),.18,.30,.07,brass,angle,far?8:11,surface.metal);
  // Legs: tapered suit segments, brass knee pads, corrugation bands, boots.
  for(const side of [-1,1]){
   const kick=side*stroke*kickAmp;
   const hip=at(side*.17,.80,0),knee=at(side*.22,.44,-.08+kick*.35),ankle=at(side*.26,.17+Math.abs(kick)*.38,-.20+kick);
   branch(hip,knee,.155,.125,cloth[0],far?7:10,surface.cloth);
   branch(knee,ankle,.125,.10,cloth[1],far?7:9,surface.cloth);
   mesh(...at(side*.22,.45,-.01+kick*.3),.115,.095,.085,brass,angle,far?6:9,surface.metal);
   if(!far){
    for(const t of [.35,.7]){
     const a=[hip[0]+(knee[0]-hip[0])*t,hip[1]+(knee[1]-hip[1])*t,hip[2]+(knee[2]-hip[2])*t];
     branch(a,[a[0],a[1]-.035,a[2]],.158-.03*t,.158-.03*t,band,9,surface.cloth);
     const b=[knee[0]+(ankle[0]-knee[0])*t,knee[1]+(ankle[1]-knee[1])*t,knee[2]+(ankle[2]-knee[2])*t];
     branch(b,[b[0],b[1]-.03,b[2]],.127-.02*t,.127-.02*t,band,9,surface.cloth);
    }
   }
   const foot=at(side*.28,.10+Math.abs(kick)*.38,-.30+kick);
   mesh(foot[0],foot[1],foot[2],.14,.105,.30,rubber,angle,far?7:11,surface.metal);
   mesh(...at(side*.28,.045+Math.abs(kick)*.38,-.30+kick),.15,.035,.31,brass,angle,far?6:9,surface.metal);
  }
  // Belt with weight pouches, then torso and breastplate.
  mesh(...at(0,.82,0),.37,.075,.27,brass,angle,far?9:14,surface.metal);
  if(!far)for(const side of [-1,1])mesh(...at(side*.33,.78,.05),.085,.10,.075,rubber,angle,8,surface.cloth);
  mesh(...at(0,1.14,0),.40,.43,.285,cloth,angle,far?10:16,surface.cloth);
  if(!far)for(const t of [1.0,1.2]){
   branch(at(-.37,t,.02),at(.37,t,.02),.30,.30,band,12,surface.cloth);
  }
  mesh(...at(0,1.34,.20),.28,.20,.085,brass,angle,far?8:13,surface.metal);
  if(!far)for(const side of [-1,1])mesh(...at(side*.17,1.40,.27),.032,.032,.028,brass[2]?[brass[2]]:brass,angle,6,surface.metal);
  // Collar ring and helmet.
  mesh(...at(0,1.56,.02),.28,.075,.24,brass,angle,far?9:14,surface.metal);
  mesh(...at(0,1.82,.04),.30,.30,.31,brass,angle,far?10:18,surface.metal);
  mesh(...at(0,1.83,.27),.19,.165,.07,brass,angle,far?8:13,surface.metal);
  mesh(...at(0,1.83,.315),.145,.12,.05,glass,angle,far?8:13,surface.skin);
  if(!far){
   for(const side of [-1,1]){
    mesh(...at(side*.275,1.83,.11),.06,.075,.06,brass,angle,9,surface.metal);
    mesh(...at(side*.30,1.83,.11),.035,.052,.04,glass,angle,8,surface.skin);
   }
   branch(at(0,2.10,.04),at(0,2.18,.07),.035,.03,brass[1],6,surface.metal);
  }
  mesh(...at(0,2.20,.08),.062,.05,.062,['#fff0bd','#f0a24f'],angle,far?6:9,surface.light);
  // Arms with elbow bend, brass cuffs and rubber gloves; reach forward to strike.
  for(const side of [-1,1]){
   const shoulder=[side*.42,1.42,0],hand=[side*(.60-.12*act),.88+.18*act,.40+.28*act];
   const elbow=[(shoulder[0]+hand[0])/2+side*.08,(shoulder[1]+hand[1])/2-.05,(shoulder[2]+hand[2])/2-.07];
   const wrist=[hand[0]+(elbow[0]-hand[0])*.22,hand[1]+(elbow[1]-hand[1])*.22,hand[2]+(elbow[2]-hand[2])*.22];
   mesh(...at(...shoulder),.15,.13,.15,cloth,angle,far?7:10,surface.cloth);
   branch(at(...shoulder),at(...elbow),.125,.108,cloth[0],far?7:10,surface.cloth);
   branch(at(...elbow),at(...wrist),.108,.088,cloth[1],far?7:9,surface.cloth);
   if(!far)branch(at(...elbow),at(elbow[0],elbow[1]-.03,elbow[2]),.115,.115,band,9,surface.cloth);
   mesh(...at(...wrist),.105,.085,.105,brass,angle,far?6:9,surface.metal);
   mesh(...at(hand[0],hand[1],hand[2]+.02),.095,.085,.115,rubber,angle,far?6:9,surface.cloth);
  }
  // Salvage tool in the right hand; it flares just before striking.
  branch(at(.58,.88,.44),at(.60,.84,.90),.07,.055,'#3b4443',8,surface.metal);
  mesh(...at(.60,.84,.92),.095,.09,.07,brass,angle,far?6:9,surface.metal);
  if(enemy.wind)mesh(...at(.60,.84,.98),.13,.10,.12,['#fff0bd','#ef754c'],angle,10,surface.light);
  return;
 }
 if(kind==='octopus'){
  const skin=flash?['#e3b2b7','#d285a1','#b86d88']:['#b374a2','#8c5589','#6a3f6f'];
  const pale=flash?['#f2d0d4']:['#d9a9c4','#b27aa0'],ink='#14101a';
  const reach=enemy.wind>0?Math.sin(Math.PI*(1-enemy.wind/.80))*.62:0;
  const count=far?4:8,segments=far?3:7,arms=[];
  // Eight long arms: they taper to a curled tip, ripple with the stroke, and stretch as the octopus strikes.
  for(let arm=0;arm<count;arm++){
   const index=far?arm*2:arm,a=index*TAU/8+.2,sx=Math.sin(a),sz=Math.cos(a),points=[at(sx*.27,.58,sz*.26)];
   for(let j=1;j<=segments;j++){
    const t=j/segments,wave=dead?Math.sin(index+t*4)*.12:Math.sin((enemy.stroke??0)-t*4+index*.71)*(enemy.lunge>0?1.4:1);
    const spread=.26+t*(.78+reach),curl=(index%2?1:-.6)*.34*t*t*t;
    points.push(at(sx*spread+sz*(wave*.13+curl),.09+.44*(1-t)**2+.16*t*t*Math.abs(wave)+reach*t*.4+.10*t*t*t,sz*spread-sx*(wave*.13+curl)*.4));
   }
   arms.push(points);
  }
  for(let i=0;i<arms.length;i++){
   const points=arms[i];
   for(let j=1;j<points.length;j++){
    const t=j/(points.length-1),r1=.14*(1-(j-1)/(points.length-1))+.016,r2=.14*(1-t)+.012;
    branch(points[j-1],points[j],r1,r2,skin[1],far?5:8,surface.skin);
    if(!far&&j>1&&j<points.length-1){
     // suckers line the underside of each arm
     const q=points[j];
     mesh(q[0],q[1]-r2*.5,q[2],r2*.62,r2*.22,r2*.62,pale,0,8,surface.skin);
    }
   }
  }
  // webbing between neighbouring arms, a skirt around the base
  if(!far)for(let i=0;i<arms.length;i++){
   const A=arms[i],B=arms[(i+1)%arms.length];
   polygon([A[0],A[1],A[2],B[2],B[1],B[0]],skin[2],null,null,surface.skin);
  }
  const squeeze=dead?0:Math.sin(enemy.stroke??0)*.04;
  // body: a swept-back mantle that flows into a broad head (two large overlapping forms, no seams)
  mesh(...at(0,.84,.16),.56-squeeze,.46+squeeze,.50,skin,angle,far?10:18,surface.skin);
  mesh(...at(0,1.06,-.24),.48-squeeze*.6,.60+squeeze,.78,skin,angle,far?10:18,surface.skin);
  if(!far){
   // chromatophore patches across the mantle
   for(let i=0;i<12;i++){
    const ang=i*2.4,lat=.15+(i%4)*.2,r=Math.cos(lat);
    const pigment=enemy.wind>0?'#e0a58d':i%3?'#9a6a99':'#c892b2';
    mesh(...at(.47*r*Math.sin(ang),1.06+.6*Math.sin(lat),-.24+.76*r*Math.cos(ang)),.04+.012*(i%3),.032,.04+.01*(i%2),[pigment],angle,7,surface.skin);
   }
   // siphon
   branch(at(.22,.72,.30),at(.30,.60,.52),.07,.045,skin[1],7,surface.skin);
  }
  // eyes: a bulge under a heavy brow, with the octopus's horizontal slit pupil
  for(const side of [-1,1]){
   mesh(...at(side*.44,.98,.30),.14,.15,.14,skin,angle,far?7:11,surface.skin);
   mesh(...at(side*.5,.97,.31),.095,.105,.1,flash?['#fff0d0']:['#f3cf8f','#bf8636','#6e4a24'],angle,far?7:11,surface.skin);
   if(!far){
    mesh(...at(side*.585,.97,.31),.022,.032,.1,[ink],angle,9,surface.skin);
    mesh(...at(side*.45,1.1,.29),.13,.05,.15,[skin[2]],angle,9,surface.skin);
   }
  }
  return;
 }
 
 const orca=kind==='orca', k=orca?1.19:1;
 const hammer=!orca&&enemy.role?.id===14;
 const look=orca?orcaLook(enemy.role?.id):sharkLook(enemy.role?.id),keys=scaledKeys(orca?ORCA_KEYS:hammer?HAMMER_KEYS:SHARK_KEYS,look.girth);
 const fin=flash?'#91b3c7':look.fin;
 const beat=dead?0:Math.sin(enemy.stroke??0)*(enemy.lunge>0?.34:.20);
 const body=predatorBody(at,angle,orca,flash,far,look,keys);
 const fr=rfRGB(fin),pale=rfMix(fr,[205,218,226],.34),tipc=flash?fr:rfRGB(look.tip||fin),close=!far;
 const fn=close?7:4,cuts=close?[0,.05,.2,.5,.82,1]:[0,.25,.65,1];
 // Dorsal fin: swept back and tall for sharks (pale or dark tipped by species), upright for orcas; the other
 // whales carry a lower hump or ridge instead (look.dorsal). Lens-section blades with rounded tips and a concave trailing edge.
 if(orca){
  const h=look.dorsal;
  rfFin(at,fn,[1,0,0],s=>{
   const c=.64*(1-.78*s**1.1)*Math.sqrt(Math.max(0,1-s**7)),zc=-.31-.16*s**1.2;
   return {x:0,y:1.33+.98*h*s,z0:zc+c*.46,z1:zc-c*.54,t:.05*k*(1-.55*s)+.005};
  },(s,sd)=>rfMix(fr,tipc,rfStep(.8,1,s)*.35),cuts);
 }else{
  rfFin(at,fn,[1,0,0],s=>{
   const z0=.12-.62*s**1.15,z1=-.62+.20*Math.sin(Math.PI*s),c=(z0-z1)*Math.sqrt(Math.max(0,1-s**6)),zc=(z0+z1)/2;
   return {x:0,y:1.30+.80*s,z0:zc+c/2,z1:zc-c/2,t:.04*(1-.55*s)+.004};
  },(s,sd)=>rfMix(fr,tipc,rfStep(.36,.56,s)),cuts);
 }
 if(!orca){
  // Heterocercal tail: long upper lobe, shorter lower lobe, swaying with the stroke.
  const sway=beat*.55,tailAt=(x,y,z)=>at(x+sway*Math.min(1,Math.abs(z+1.36)/.7),y,z);
  const lobe=(sy,len,drop,flat)=>s=>{
   const z0=-1.26-len*.66*s**1.3,z1=-1.55-len*.58*s**1.2+.10*Math.sin(Math.PI*s),c=(z0-z1)*Math.sqrt(Math.max(0,1-s**5)),zc=(z0+z1)/2;
   return {x:0,y:1+sy*drop*s**flat,z0:zc+c/2,z1:zc-c/2,t:.032*(1-.6*s)+.004};
  };
  rfFin(tailAt,close?7:4,[1,0,0],lobe(1,1,.74,1.05),s=>rfMix(fr,tipc,rfStep(.42,.62,s)),cuts);
  rfFin(tailAt,close?5:3,[1,0,0],lobe(-1,.5,.52,1.1),s=>rfMix(fr,tipc,rfStep(.4,.62,s)),cuts);
  if(close){
   rfFin(at,5,[1,0,0],s=>({x:0,y:.82-.30*s,z0:-.60-.16*s,z1:-.90+.0*s,t:.02*(1-.5*s)+.004}),()=>fr);
   rfFin(at,4,[1,0,0],s=>({x:0,y:1.16+.26*s,z0:-.95-.1*s,z1:-1.12-.06*s,t:.014*(1-.4*s)+.004}),()=>fr);
  }
 }
 // Underslung shark mouth: a soft crescent under the snout. It gapes with the wind-up and shows a few teeth only then.
 const gape=Math.max(prep||0,thrust||0);
 if(!orca&&!far){
  const zf=hammer?.74:.97,zc=hammer?.50:.60,wid=hammer?1.25:1.12;
  const arc=lift=>{const out=[];for(let q=-8;q<=8;q++){const v=Math.abs(q)/8,a=Math.PI-Math.sign(q)*v*wid;out.push([zf-(zf-zc)*v**1.7-lift*.4*(1-v),a])}return out};
  rfStrip(at,body,arc(0),.0075,'#18232b',.004,1);
  if(gape>.05){
   // Open mouth: a dark gape between the lips, small teeth along both lips.
   const upper=[],lower=[];
   for(let q=-8;q<=8;q++){
    const v=Math.abs(q)/8,a=Math.PI-Math.sign(q)*v*wid,z=zf-(zf-zc)*v**1.7,s0=rfSurface(body,z,a);
    upper.push([...s0.p.slice(0,1),s0.p[1]+1,s0.p[2]]);
    lower.push([s0.p[0],s0.p[1]+1-.1*gape*(1-v*.6),s0.p[2]-.05*gape*(1-v)]);
   }
   for(let q=0;q<16;q++){
    polygon([at(...upper[q]),at(...upper[q+1]),at(...lower[q+1]),at(...lower[q])],'#3a1a20',null,null,surface.skin);
    if(q%2===0&&gape>.2){
     const a=upper[q],b=upper[q+1],l=.03+.05*gape;
     polygon([at(...a),at(...b),at((a[0]+b[0])/2,(a[1]+b[1])/2-l,(a[2]+b[2])/2)],'#f3eedb',null,null,surface.skin);
     const c=lower[q],d=lower[q+1];
     polygon([at(...c),at(...d),at((c[0]+d[0])/2,(c[1]+d[1])/2+l*.8,(c[2]+d[2])/2)],'#f3eedb',null,null,surface.skin);
    }
   }
  }
 }
 // (The hammerhead cephalofoil is drawn by wildShape in fauna.js.) Pilot and sperm whales carry their eyes on their own lofted heads.
 const hd=orca&&typeof whaleHead==='function'?whaleHead(enemy.role?.id,far):null;
 for(const side of [-1,1]){
  if(!far&&!orca){
   // Five gill slits just behind the head: soft dark grooves that curve back along the flank.
   for(let j=0;j<5;j++){
    const zz=.30-j*.085,path=[];
    for(let q=0;q<=5;q++){const a=side>0?.85+q*.19:TAU-(.85+q*.19);path.push([zz-.032*Math.sin(q/5*Math.PI)-.012*q/5,a])}
    rfStrip(at,body,path,.0065,'#1b2630',.003,1);
   }
   // Tiger shark: soft vertical bars down the flank from the back, wider at the top, fading out near the lateral line.
   if(look.stripes){
    for(let j=0;j<8;j++){
     const zb=-1.0+j*.15,path=[];
     for(let q=0;q<=6;q++){const u=q/6,a=.10+u*1.28;path.push([zb-.07*u+.03*Math.sin(j*2.1+u*3),side>0?a:TAU-a])}
     rfStrip(at,body,path,u=>.036*(1-u)**.8*(1-.25*(j%2))+.004,'#4b4a38',.003,1);
    }
   }
  }
  if(orca&&look.mode==='orca')mesh(...at(side*.415,1.19,.40),.036,.075,.17,['#f7faf9','#cfdcdf'],angle,11);
  // Eyes: round, dark and glossy; a soft rim of skin around each and a tiny highlight. Hammerheads carry them at the wing tips.
  const ez=orca?.82:hammer?.95:.62;
  let eye;
  if(hammer)eye=[side*1.0,1.005,.95,side];
  else{
   const ang=hd?hd.eyeA:Math.PI/2-(orca?.28:.42),sf=rfSurface(hd?hd.rows:body,hd?hd.eyeZ:ez,side>0?ang:TAU-ang),out=hd?hd.eyeOut:0;
   eye=[sf.p[0]+sf.n[0]*out,sf.p[1]+1+sf.n[1]*out,sf.p[2]+sf.n[2]*out,sf.n];
  }
  const eo=(d)=>hammer?at(eye[0]+side*d,eye[1],eye[2]):at(eye[0]+eye[3][0]*d,eye[1]+eye[3][1]*d,eye[2]+eye[3][2]*d);
  if(far)mesh(...eo(.006),.042,.042,.042,['#1b1f24','#0e1316'],angle,7);
  else{
   const rim=orca?['#5c6b78','#2f3d4c']:[look.skin[2],look.skin[3]];
   mesh(...eo(-.018),.06,.06,.06,rim,angle,10,surface.skin);
   mesh(...eo(-.004),.043,.043,.043,['#2b353d','#05080a'],angle,12,surface.skin);
   mesh(...eo(.034)  ,.009,.009,.009,['#ffffff'],angle,6,surface.light);
  }
  if(!far){
   if(!orca&&!hammer){
    // Nostril pits on the snout.
    const [nw,nh]=ringAt(keys,1.02);
    mesh(...at(side*nw*.45,1+nh*.8,1.02),.012,.012,.02,['#1c242b'],angle,5);
   }
   if(orca){
    // Directorate tracking harness: a webbing strap round the chest, a sensor pod on each flank with a
    // small amber lamp, and a whip antenna swept back from the pod.
    const [bw,bh]=ringAt(keys,-.34);
    mesh(...at(side*(bw+.05),1+bh*.30,-.34),.075,.085,.20,['#6e7a82','#46525b','#2b343b'],angle,13,surface.metal);
    mesh(...at(side*(bw+.10),1+bh*.30,-.20),.03,.032,.03,['#ffd08a','#e08a3c'],angle,8,surface.light);
    branch(at(side*(bw+.05),1+bh*.38,-.52),at(side*(bw+.02),1+bh*.62,-.98),.014,.006,'#8a949a',6);
   }
  }
  const finBeat=animated?.075*Math.sin((enemy.stroke??0)-.7)+.13*prep-.14*thrust:0;
  {
   // Pectoral fin: a sickle blade for sharks, a broad rounded paddle for orcas; lens section, pale underneath.
   const flap=finBeat*2.2+side*lean*.12,sweep=.12*thrust,under=rfMix(fr,[205,218,226],.5);
   if(orca){
    const phi=.3-flap*.5,tn=[side*Math.sin(phi),Math.cos(phi),0];
    rfFin(at,fn,tn,s=>{
     const c=((look.fchord||.62)*(1-.5*s)*Math.sqrt(Math.max(0,1-s**3))+.03)*k,zc=(.13-(look.fsweep||.34)*s**1.2)*k-sweep*s;
     return {x:side*(.28+(look.fspan||.74)*s)*k,y:.86-.14*s*Math.cos(phi)+flap*s*.7,z0:zc+c*.42,z1:zc-c*.58,t:.034*(1-.5*s)+.005};
    },(s,sd)=>sd<0?rfMix(rfRGB('#2f3f55'),[190,205,215],.35):rfRGB('#2f3f55'),cuts);
   }else{
    const phi=.34-flap*.5,tn=[side*Math.sin(phi),Math.cos(phi),0];
    const reach=look.pect||1;
    rfFin(at,fn,tn,s=>{
     const c=.42*(1-.8*s)*Math.sqrt(Math.max(0,1-s**4.5))+.012,zc=.04-.55*s**1.2*reach-sweep*s;
     return {x:side*(.28+.78*s*reach*(1-.1*thrust)),y:.84-.24*s*Math.cos(phi)+flap*s*.6,z0:zc+c*.42,z1:zc-c*.58,t:.032*(1-.6*s)+.004};
    },(s,sd)=>rfMix(sd<0?under:fr,tipc,rfStep(.5,.72,s)),cuts);
   }
  }
 }
 if(orca){
  // Orca tail flukes: one crescent with a median notch that follows the body wave.
  const flex=beat*.3,under=[154,168,180],top=rfRGB('#2a3a50');
  rfFin(at,close?14:6,[0,1,0],s=>{
   const a=Math.abs(s-0),mm=s*2-1,m=Math.abs(mm),z0=-1.20-1.0*m**1.6,z1=-1.74-.60*m**1.1,c=(z0-z1)*Math.sqrt(Math.max(0,1-m**6)),zc=(z0+z1)/2;
   return {x:mm*1.10,y:1+flex*1.3*m**1.5,z0:zc+c*.46,z1:zc-c*.54,t:.045*(1-.7*m)+.006};
  },(s,sd)=>sd<0?under:top,cuts);
 }
 if(orca&&!far){
  const [bw,bh]=ringAt(keys,-.34),ring=[];
  for(let j=0;j<=14;j++){const a=j*TAU/14;ring.push(at(Math.sin(a)*(bw+.012),1+Math.cos(a)*(bh+.012),-.34))}
  for(let j=0;j<14;j++)branch(ring[j],ring[j+1],.026,.026,'#3b4046',5,surface.cloth);
 }
}
const swimmingShoals=new Map();
function swimShoals(dt){
 const active=new Set(),zone=Math.floor((p.z+12)/35);
 function school(key,x,y,z,phase,count,radius,rate,passage=false){
  if(Math.abs(x-p.x)>48||Math.abs(z-p.z)>48||Math.abs(y-p.y)>42)return;
  active.add(key);
  let group=swimmingShoals.get(key);
  if(!group){group={fish:[],alarm:0};swimmingShoals.set(key,group);}
  const turn=time*rate+phase,cx=x+Math.sin(turn)*radius,cz=z+Math.cos(turn)*radius*(passage?.48:1);
  // A common reference velocity keeps the shoal cohesive as it turns.
  const flowX=Math.cos(turn)*radius*rate,flowZ=-Math.sin(turn)*radius*rate*(passage?.48:1);
  let threat=p,reach=3.8+Math.min(5,swimSpeed*.45);
  let proximity=Math.hypot(p.x-cx,p.y-y,p.z-cz)/reach;
  for(const enemy of enemies){
   if(!enemy.hp||Math.abs(enemy.x-cx)>13||Math.abs(enemy.z-cz)>13||!['shark','orca','monsterfish','barracuda'].includes(enemy.kind))continue;
   const limit=enemy.kind==='monsterfish'?13:7,ratio=Math.hypot(enemy.x-cx,enemy.y-y,enemy.z-cz)/limit;
   if(ratio<proximity){proximity=ratio;threat=enemy;reach=limit;}
  }
  const alert=Math.max(0,1-proximity);
  if(alert>.22&&group.alarm<.12)waterSound({x:cx,y,z:cz},760,290,.24,.28);
  group.alarm=approach(group.alarm,alert,1-Math.exp(-dt*(alert>group.alarm?9:1.6)));
  for(let i=0;i<count;i++){
   const a=turn+i*.16,side=i%2?1:-1;
   let tx=x+Math.sin(a)*radius+(i%3)*.42, tz=z+Math.cos(a)*radius+Math.floor(i/3)*.43;
   let ty=y+Math.sin(a*2+i)*.37;
   if(passage){
    const row=Math.floor(i/4),lag=row*.28;
    tx=x+Math.sin(turn-lag)*radius+side*.21;
    tz=z+Math.cos(turn-lag)*radius*.48+(i%4-1.5)*.49;
    ty+=.38*Math.sin(turn*1.6)+.14*row;
   }
   let fish=group.fish[i];
   if(!fish){fish={x:tx,y:Math.max(ty,bottomAt(tx,tz)+.5),z:tz,yaw:a+Math.PI/2,beat:i,bank:0,pitch:0,vx:flowX,vz:flowZ,size:.76+.34*random(i+phase)};group.fish.push(fish);}
   if(alert>0){
    const dx=fish.x-threat.x,dz=fish.z-threat.z,away=Math.atan2(dx,dz)+side*.6;
    tx+=Math.sin(away)*reach*alert;tz+=Math.cos(away)*reach*alert;
    ty+=alert*(side*.85+Math.max(-1,Math.min(1,fish.y-threat.y)));
   }
   let dx=tx-fish.x,dz=tz-fish.z;
   // Small groups use a bounded neighbourhood to avoid overlapping bodies.
   for(let j=Math.max(0,i-5);j<Math.min(group.fish.length,i+6);j++){
    if(i===j)continue;
    const other=group.fish[j],sx=fish.x-other.x,sz=fish.z-other.z;
    const sq=sx*sx+sz*sz+(fish.y-other.y)**2;
    if(sq<.25){const force=(.25-sq)*7;dx+=sx*force;dz+=sz*force}
   }
   const dy=Math.min(seaLevel-1,Math.max(bottomAt(tx,tz)+.5,ty))-fish.y;
   const response=1-Math.exp(-dt*(5+group.alarm*11));
   const limit=1.9+group.alarm*8;
   const vx=flowX+dx*2.15,vz=flowZ+dz*2.15;
   const factor=Math.min(1,limit/Math.max(.001,Math.hypot(vx,vz)));
   fish.vx+=(vx*factor-fish.vx)*response;fish.vz+=(vz*factor-fish.vz)*response;
   fish.x+=fish.vx*dt;fish.z+=fish.vz*dt;
   fish.y=Math.min(seaLevel-.35,Math.max(bottomAt(fish.x,fish.z)+.38,fish.y+Math.max(-limit,Math.min(limit,dy*3))*dt));
   const angle=Math.atan2(fish.vx,fish.vz)-fish.yaw;
   const delta=Math.atan2(Math.sin(angle),Math.cos(angle));
   fish.yaw+=delta*response;
   fish.bank+=(Math.max(-.61,Math.min(.61,-delta*.87))-fish.bank)*response;
   fish.pitch+=(Math.max(-.49,Math.min(.49,dy*.75))-fish.pitch)*response;
   fish.beat+=dt*(4+Math.hypot(fish.vx,fish.vz)*2+group.alarm*8);
  }
 }
 for(let band=Math.max(0,zone-1);band<=Math.min(14,zone+1);band++){
  const seed=band*73+19;
  for(let i=0;i<2;i++)school('dock/'+band+'/'+i,(band%2?1:-1)*(8+random(seed+i)*9),3.7+i*.8,band*35+12+i*10,random(seed+i+6)*TAU,7,2.1,.16);
 }
 for(const c of oceanChunks.values()){
  const s=c.school;
  if(!s)continue;
  // A deterministic third of the open-water schools are large shoals. The extra
  // fish come from a separate hash, so world generation is untouched.
  const grand=random(c.cx*131.3+c.cz*71.9+worldSeed*.19)<.34;
  school('sea/'+c.cx+'/'+c.cz,s.x,s.y,s.z,s.phase,grand?Math.min(24,s.count*3+4):s.count,grand?4.6:3,grand?.3:.38);
 }
 if(!choir&&Math.abs(p.x)<36&&p.y<30){
  const gate=Math.max(0,Math.min(5,Math.round((p.z-14)/89)));
  const stop=abyssLandmarkPose(worldSeed,gate);
  school('passage/'+gate,0,3.54,stop.z-6,gate*1.77,16,3.6,.47,true);
 }
 for(const key of swimmingShoals.keys())if(!active.has(key))swimmingShoals.delete(key);
}
function foodChain(){
 for(const {fish} of swimmingShoals.values())for(const f of fish){
  if(!attends(f.x,f.y,f.z,.5,46))continue;
  const sn=Math.sin(f.yaw),cs=Math.cos(f.yaw),kick=.09*Math.sin(f.beat);
  if(renderer&&!economy&&preferences.quality!=='fast'&&Math.hypot(f.x-cam.x,f.y-cam.y,f.z-cam.z)<22){
   renderer.sprat(f,sn,cs);
   continue;
  }
  mesh(f.x,f.y,f.z,.095,.105,.30,['#a6bdb4','#648887','#344f59'],f.yaw,9);
  mesh(f.x-sn*.27+cs*kick,f.y,f.z-cs*.27-sn*kick,.045,.12,.10,['#87aaa5','#476a70'],f.yaw-kick*5,8);
 }
}
function drawMote(){
 const {x,y,z}=buddy,angle=mote.yaw,sa=Math.sin(angle),ca=Math.cos(angle);
 const cp=Math.cos(mote.pitch),sp=Math.sin(mote.pitch),cb=Math.cos(mote.bank),sb=Math.sin(mote.bank);
 const at=(side,up,fwd)=>{
  const u=side*cb-up*sb,v=up*cb+side*sb,w=fwd*cp-v*sp;
  return [x+u*ca+w*sa,y+v*cp+fwd*sp,z-u*sa+w*ca];
 };
 const gold=!choir&&lightCount()===6;
 const accent=gold?'#ffdb82':mote.shield?'#adffed':mote.flash?'#ffcc74':['#8defef','#7affe1','#b5baff','#ffe184'][training.lamp];
 const end=at(...moteLocalPose(0,.52,.46,5,mote.beat));
 if(renderer){
  const basis=[at(1,0,0),at(0,1,0),at(0,0,1)].flatMap(a=>[a[0]-x,a[1]-y,a[2]-z]);
  const rgb=[1,3,5].map(i=>parseInt(accent.slice(i,i+2),16)/255);
  renderer.actor('mote',[x,y,z],basis,[mote.beat,3.8,0,0],[1,1,1],rgb);
 }else drawAbyssFallback('mote',at);
 drawMoteGear(at,accent);
 drawMoteLens(at,mote.yaw);
 if(renderer)renderer.lure=end;
 const screen=onScreen(...end);
 if(screen&&screen[2]<30){
  const [sx,sy,depth]=screen,size=Math.max(2,Math.min(72,(350+100*training.lamp+120*mote.flash)/depth));
  moteGlow={sx,sy,size,accent,depth};
 }
}
function drawStarfish(seed){
 const y=seed.y+.18*Math.sin(time*3+seed.z), angle=time*.82+seed.z;
 const skin=['#ffc084','#e78763','#b85a67'];
 mesh(seed.x,y,seed.z,.21,.17,.21,skin,angle,14);
 for(let i=0;i<5;i++){
  const a=i*TAU/5+angle, dx=Math.sin(a), dz=Math.cos(a);
  mesh(seed.x+dx*.27,y+.025,seed.z+dz*.27,.101,.097,.30,skin,a,13);
  mesh(seed.x+dx*.33,y+.122,seed.z+dz*.33,.039,.037,.039,['#ffe2a6','#f3ab72'],a,8);
 }
}
function drawPressureRing(x,y,z,r,warning,color){
 const n=28,fill=color??(warning?'#e79b586d':'#f67b536e');
 for(let i=0;i<n;i++){
  const a=i/n*TAU,b=(i+1)/n*TAU;
  const point=(angle,d)=>[x+Math.cos(angle)*d,y,z+Math.sin(angle)*d];
  polygon([point(a,r),point(b,r),point(b,r+.25),point(a,r+.25)],fill);
 }
}
// Cache short sight tests independently from combat and aim selection.
const barSight=new WeakMap();
// Level tag left of a foe's bar, tinted by the gap to Sola: grey (trivial), pale (even), amber (+3/+4) and red with a
// danger crest at +5 and above, where only skill wins (tactics.js gap curves).
function foeLevelInk(diff){return diff>=5?'#ff5a4a':diff>=3?'#ffb85c':diff<=-3?'#93a7ad':'#e6f4ef';}
function foeLevelTag(e,x,y,h,scale,selected){
 const lv=typeof foeLevel==='function'?foeLevel(e):NaN;
 if(!Number.isFinite(lv))return;
 const diff=Math.round(lv)-level(),size=Math.round(10.5*scale*(selected?1.12:1));
 ctx.save();
 ctx.font='700 '+size+'px "Cormorant Garamond",Georgia,serif';ctx.textAlign='right';ctx.textBaseline='middle';
 const tx=x-4*scale,ty=y+h/2,label=String(Math.round(lv));
 if(diff>=5){
  // Danger crest: a small downward fin, pulsing unless motion is reduced.
  const pulse=preferences.motion?1:.75+.25*Math.sin(time*6);
  const cx=tx-ctx.measureText(label).width-6*scale,r=4.2*scale;
  ctx.globalAlpha*=pulse;ctx.fillStyle='#ff5a4a';ctx.strokeStyle='#061820';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(cx-r,ty-r*.8);ctx.lineTo(cx+r,ty-r*.8);ctx.lineTo(cx,ty+r);ctx.closePath();ctx.stroke();ctx.fill();
  ctx.globalAlpha/=pulse;
 }
 ctx.lineWidth=3;ctx.strokeStyle='#061820';ctx.strokeText(label,tx,ty);
 ctx.fillStyle=foeLevelInk(diff);ctx.fillText(label,tx,ty);
 reserveHud(tx-34*scale,ty-8*scale,36*scale,16*scale);
 ctx.restore();
}
function drawEnemyBars(){
 const scale=Math.max(.78,Math.min(1.7,height/680));
 const boss=choir?null:chapter<0?enemies[3]:bossFor(chapters[chapter]);
 ctx.save();
 for(const e of enemies){
  if(!e.hp||!e.maxHp||e.peaceful||Math.abs(e.z-p.z)>27||concealed(e))continue;
  const selected=e===lock,dist=Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z);
  if(!selected&&dist>=18)continue;
  if(e===boss&&dist<18)continue;
  const lift=e.barLift??(e.kind==='monsterfish'?2.15:e.kind==='orca'?1.56:e.kind==='piranha'?.45:e.kind==='octopus'?.78:1.15);
  const mark=onScreen(e.x,e.y+lift,e.z);
  if(!mark||mark[0]<0||mark[0]>width||mark[1]<8||mark[1]>height)continue;
  let sight=barSight.get(e);
  if(!sight||time<sight.at||time-sight.at>.15){
   sight={at:time,visible:clearWater(p,e,dist)};
   barSight.set(e,sight);
  }
  if(!sight.visible)continue;
  const w=Math.round((selected?54:40)*(e.elite2?1.3:1)*scale),h=Math.max(3,Math.round((e.elite2?5:4)*scale));
  const x=Math.round(mark[0]-w/2),y=Math.round(mark[1]-7*scale);
  reserveHud(x-2,y-2,w+4,h+5);
  if(e.role&&(selected||dist<8&&!preferences.quiet||e.elite2)){
   ctx.font='600 '+Math.round(11*scale)+'px "Cormorant Garamond",Georgia,serif';ctx.textAlign='center';
   ctx.fillStyle='#061820';ctx.fillText(wildName(e),mark[0]+1,y-4);
   ctx.fillStyle=e.role.color;ctx.fillText(wildName(e),mark[0],y-5);
   reserveHud(mark[0]-75,y-20,150,18);
  }
  const fraction=Math.min(1,e.hp/e.maxHp);
  ctx.globalAlpha=selected?1:Math.min(1,(18-dist)/4)*.92;
  foeLevelTag(e,x,y,h,scale,selected);
  ctx.fillStyle='#061820';ctx.fillRect(x-1,y-1,w+2,h+2);
  if(e.flash>0&&e.preHitHp>e.hp&&!preferences.motion){
   const trail=Math.min(1,e.flash/.23);
   ctx.fillStyle='#ffe2ab';ctx.fillRect(x,y,w*(e.hp+(e.preHitHp-e.hp)*trail)/e.maxHp,h);
  }
  ctx.fillStyle=e.wind>0?'#ffc06c':isElite(e)?'#dfae52':fraction<=.3?'#ff604d':'#f18a7c';
  ctx.fillRect(x,y,Math.max(1,w*fraction),h);
  if(e.boss){
   ctx.fillStyle='#ffe2ab';
   for(const stage of [.3,.5])ctx.fillRect(x+stage*w,y-1,1,h+2);
  }
  if(e.wind>0||underGuard(e)||e.openTime>0){
   const wind=e.wind>0,ratio=wind?1-e.wind/windDuration(e):underGuard(e)?e.guardSource.guardTime/2.8:e.openTime/2.2;
   ctx.fillStyle=wind?'#ffcd81':underGuard(e)?'#69edf3':'#fcf2d6';
   ctx.fillRect(x,y+h+1,w*Math.max(0,Math.min(1,ratio)),Math.max(2,h*.55));
  }
 }
 ctx.restore();
}
function drawBelugaPodPrimitive(pod){
 if(!attends(pod.x,seaLevel-5,pod.z,11,64))return;
 for(let i=0;i<3;i++){
  const a=podPosition(pod,i),calf=i===2,scale=calf?.60:1;
  let angle=a.angle;
  if(podReply?.key===pod.key){
   const age=time-podReply.start,turn=Math.max(0,Math.min(1,age,5-age));
   const target=Math.atan2(p.x-a.x,p.z-a.z)-angle;
   angle+=Math.atan2(Math.sin(target),Math.cos(target))*turn;
  }
  const sin=Math.sin(angle),cos=Math.cos(angle),beat=Math.sin(time*2.7+i)*.15;
  const at=(u,v,w)=>[a.x+(u*cos+w*sin)*scale,a.y+(v+Math.max(0,-w-.3)*beat)*scale,a.z+(w*cos-u*sin)*scale];
  const colors=calf?['#84939b','#697f8a','#536b79']:['#e1e4dc','#bcceca','#97afb2'];
  mesh(...at(0,0,-.12),.52*scale,.45*scale,1.24*scale,colors,angle,13);
  mesh(...at(0,.15,.83),.42*scale,.45*scale,.49*scale,colors,angle,13);
  mesh(...at(0,-.065,1.12),.31*scale,.19*scale,.33*scale,colors,angle,10);
  mesh(...at(0,-.04,-1.15),.19*scale,.17*scale,.54*scale,colors,angle,10);
  for(const side of [-1,1]){
   mesh(...at(side*.32,-.05,-1.54),.42*scale,.066*scale,.22*scale,colors,angle+side*.24,9);
   mesh(...at(side*.46,-.20,-.26),.17*scale,.085*scale,.39*scale,colors,angle-side*.63,9);
   if(near(a,24))mesh(...at(side*.392,.105,.94),.038*scale,.042*scale,.049*scale,['#273d47'],angle,7);
  }
 }
}
// ---- Other belugas ----
// Pod members, calves and the convoy civilians use Sola's skinned model (rig.js belugaPose draws the same
// clips into a private palette): the same wrap-lit skin, eyes, melon, mouth line and flukes at every range.
// Sola's red scarf and brass pin are collapsed away, and the flank scars are Sola's alone (the accent
// colour is the switch the fragment shader reads). The primitive builder below is the fallback when the
// model failed to load or the canvas renderer is in use.
const belugaKinds=[
 {scale:1.03,girth:1.03,stretch:1.00,tint:[1,.99,.97],seed:0},
 {scale:1.10,girth:1.07,stretch:1.04,tint:[.96,.985,1],seed:1.9},
 {scale:.60,girth:.98,stretch:.97,tint:[.66,.74,.81],seed:3.7}
];
const BELUGA_ACCENT=[0,0,0],BELUGA_HIGH_RANGE=30,BELUGA_HIGH_CAP=6;
function belugaBasis(yaw,pitch,bank,sx,sy,sz){
 const sn=Math.sin(yaw),cs=Math.cos(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cb=Math.cos(bank),sb=Math.sin(bank);
 const rot=(x,y,z)=>{const a=x*cb-y*sb,b=x*sb+y*cb,py=b*cp+z*sp,pz=z*cp-b*sp;return [cs*a+sn*pz,py,cs*pz-sn*a]};
 return [...rot(sx,0,0),...rot(0,sy,0),...rot(0,0,sz)];
}
// One beluga. `b`: x y z yaw pitch bank scale girth stretch tint gait effort turn look seed key. `high` asks
// for the 50k-triangle model; the caller owns the budget. Returns false when the primitive fallback must draw.
function drawBeluga(b,high=false,accent=BELUGA_ACCENT){
 if(!renderer||!solaAssets)return false;
 const scale=b.scale??1;
 if(!attends(b.x,b.y,b.z,2.4*scale,110))return true;
 const model=high?solaAssets.high:solaAssets.low;
 const palette=belugaPose(model,b.key,b);
 renderer.actor(high?'solaRig':'solaLite',[b.x,b.y,b.z],belugaBasis(b.yaw,b.pitch||0,b.bank||0,scale*(b.girth??1),scale*(b.girth??1),scale*(b.stretch??1)),[0,0,0,0],b.tint??[1,1,1],accent,palette);
 return true;
}
// A pod swims a slow ellipse: heading, pitch and bank are read off the path a moment ahead, so the body
// leans into the turn and noses up or down with the depth cycle.
function belugaPodMember(pod,i){
 const a=podPosition(pod,i),n=podPosition(pod,i,time+.4),kind=belugaKinds[i];
 let yaw=a.angle;
 const turnRate=Math.atan2(Math.sin(n.angle-a.angle),Math.cos(n.angle-a.angle))/.4;
 let look=0;
 const toPlayer=Math.atan2(p.x-a.x,p.z-a.z);
 if(podReply?.key===pod.key){
  const age=time-podReply.start,turn=Math.max(0,Math.min(1,age,5-age));
  yaw+=Math.atan2(Math.sin(toPlayer-yaw),Math.cos(toPlayer-yaw))*turn;
 }
 if(Math.hypot(p.x-a.x,p.z-a.z)<18){
  const rel=Math.atan2(Math.sin(toPlayer-yaw),Math.cos(toPlayer-yaw));
  look=Math.max(-.27,Math.min(.27,rel));
 }
 const pitch=Math.atan2(n.y-a.y,Math.hypot(n.x-a.x,n.z-a.z)||1);
 const turn=Math.tanh(turnRate*3.2);
 const v=belugaVariety(pod,i,kind);
 return {x:a.x,y:a.y,z:a.z,yaw,pitch:Math.max(-.5,Math.min(.5,pitch)),bank:-.21*turn,scale:v.scale,girth:v.girth,stretch:v.stretch,tint:v.tint,
  gait:time*(i===2?2.7:2.0)+kind.seed+pod.phase,effort:i===2?.42:.3,turn,look,seed:kind.seed,key:pod.key+'/'+i};
}
// Every pod member gets its own build and colour from the pod's phase (a hash, so nothing is rolled): the
// second animal is either a heavy adult or a slimmer, greyer subadult (belugas whiten with age), adults vary
// in size and in warm or cool cast, calves are always the small grey ones. Cached per pod/member.
const belugaLooks=new Map();
function belugaVariety(pod,i,kind){
 const key=pod.key+'/'+i;
 let v=belugaLooks.get(key);
 if(v)return v;
 const h=n=>{const x=Math.sin((pod.phase+1.7)*(12.9898+n*3.1)+i*78.233+n*37.7)*43758.5453;return x-Math.floor(x)};
 const young=i===2||i===1&&h(1)>.55;
 const warm=h(2)-.5,size=.94+.13*h(3);
 const grey=i===2?0:young?.22+.1*h(4):0;
 v={scale:kind.scale*(i===2?.94+.12*h(3):young?size*.9:size),
  girth:kind.girth*(young?.96:.98+.08*h(5)),stretch:kind.stretch*(young?1.0:.99+.05*h(6)),
  tint:[kind.tint[0]*(1+.06*warm)*(1-grey*.55),kind.tint[1]*(1-grey*.45),kind.tint[2]*(1-.07*warm)*(1-grey*.32)]};
 if(belugaLooks.size>400)belugaLooks.clear();
 belugaLooks.set(key,v);
 return v;
}
function drawBelugaPod(pod,budget){
 if(!attends(pod.x,seaLevel-5,pod.z,11,64))return;
 if(!renderer||!solaAssets)return drawBelugaPodPrimitive(pod);
 const detailed=!economy&&preferences.quality!=='fast';
 for(let i=0;i<3;i++){
  const b=belugaPodMember(pod,i);
  const d=Math.hypot(b.x-cam.x,b.y-cam.y,b.z-cam.z);
  const high=detailed&&budget.high<BELUGA_HIGH_CAP&&d<BELUGA_HIGH_RANGE*Math.max(.7,b.scale);
  if(high)budget.high++;
  drawBeluga(b,high);
 }
}
// Pods nearest the camera claim the detailed models first; the rest use the 9k-triangle model.
function drawBelugaPods(){
 const pods=[];
 for(const c of oceanChunks.values())if(c.pod)pods.push(c.pod);
 if(pods.length>1)pods.sort((a,b)=>Math.hypot(a.x-cam.x,a.z-cam.z)-Math.hypot(b.x-cam.x,b.z-cam.z));
 const budget={high:0};
 for(const pod of pods)drawBelugaPod(pod,budget);
}
// The freed civilians swim around the convoy marker as small calves.
function drawConvoy(){
 if(!escort)return;
 for(let i=0;i<4;i++){
  const phi=i*1.25+time*.8,x=escort.x+Math.cos(phi)*.6,y=escort.y+Math.sin(phi)*.34,z=escort.z-(i*.42);
  const yaw=escort.waiting?phi+Math.PI/2:swimYaw+Math.sin(time*.6+i)*.2;
  const tone=.9+.05*i;
  const b={x,y,z,yaw,pitch:Math.cos(phi)*.12,bank:Math.sin(phi)*.08,scale:.30+.02*(i%2),girth:1,stretch:1,tint:[.74*tone,.84*tone,.9*tone],
   gait:time*3.1+i*1.7,effort:.55,turn:0,look:0,seed:i,key:'convoy/'+i};
  if(drawBeluga(b,false))continue;
  mesh(x,y,z,.17,.13,.33,['#a0c1bb','#577e82','#3a5a66'],0,10);
  mesh(x,y,z-.32,.18,.11,.08,['#749b94','#446976'],0,8);
 }
}
