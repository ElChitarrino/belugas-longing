'use strict';
function reefPlant(x,y,z,s,type){
 if(!attends(x,y+1.6*s,z,2.4*s,drawDistance))return;
 if(z-cam.z>48||(!renderer&&renderScale<.81&&Math.hypot(x-cam.x,z-cam.z)>17)){
  polygon([[x-.10*s,y,z],[x+.10*s,y,z],[x+.22*s,y+2.2*s,z],[x-.07*s,y+1.9*s,z]],'#426658',null,null,surface.plant);
  return;
 }
 const far=z-cam.z>24;
 const at=(a,b,c)=>[x+a*s,y+b*s,z+c*s];
 if(type===0){
  for(let stem=0;stem<(far?2:4);stem++){
   const angle=stem*2.39+z, reach=.42+stem*.08, h=2+stem*.47;
   const bend=Math.sin(time*1.6+z+stem)*.26;
   const mid=at(Math.cos(angle)*reach*.5,h*.47,Math.sin(angle)*reach*.5);
   const tip=at(Math.cos(angle)*reach+bend,h,Math.sin(angle)*reach);
   branch(at(0,.01,0),mid,.061*s,.034*s,'#295a5d',7);
   branch(mid,tip,.037*s,.009*s,'#386f68',7);
   for(let leaf=1;leaf<=(far?3:5);leaf++){
    const t=leaf/6, side=leaf%2?1:-1;
    const px=x+(tip[0]-x)*t+side*.22*s;
    const pz=z+(tip[2]-z)*t+Math.sin(angle)*.14*s;
    mesh(px,y+h*s*t,pz,.39*s*(1-t*.53),.074*s,.14*s,['#418875','#2f6d69','#234b53'],angle+side*.65,10,surface.plant);
   }
  }
  return;
 }
 if(type===1){
  for(let tube=0;tube<(far?3:5);tube++){
   const a=tube*2.4, tx=x+Math.cos(a)*tube*.15*s,tz=z+Math.sin(a)*tube*.15*s,h=(1.03+tube*.27)*s;
   const rx=(.2+tube*.013)*s;
   tower(tx,y,tz,rx,h,['#416781','#50778b','#32546d','#416379'],12,1.14);
   disk(tx,y+h+.017,tz,rx*.74,rx*.74,'#202e4a',14);
   if(far)continue;
   for(let j=0;j<7;j++){
    const r=j*TAU/7;
    mesh(tx+Math.cos(r)*rx,y+h+.025,tz+Math.sin(r)*rx,.066*s,.042*s,.056*s,['#7b9bad','#517b8e'],0,8);
   }
  }
  return;
 }
 const trunk='#775371', coral=['#ab6a7c','#885266','#5b3e62'];
 for(let stem=0;stem<(far?3:6);stem++){
  const a=stem*2.39+z, reach=.49+stem*.095,h=1.3+stem*.27;
  const mid=at(Math.cos(a)*reach,h*.61,Math.sin(a)*reach);
  const tip=at(Math.cos(a)*(reach+.18),h,Math.sin(a)*(reach+.18));
  branch(at(0,.04,0),mid,.14*s,.09*s,trunk,9);
  branch(mid,tip,.09*s,.038*s,trunk,8);
  mesh(...tip,.10*s,.17*s,.10*s,coral,a,10);
  const fork=at(Math.cos(a+.48)*(reach+.47),h*.87,Math.sin(a+.48)*(reach+.47));
  branch(mid,fork,.065*s,.029*s,'#98637b',7);
  mesh(...fork,.081*s,.118*s,.081*s,coral,0,9);
 }
}
const groves=[{x:-9.2,z:53},{x:8.8,z:49},{x:9.5,z:64}];
function kelpTree(x,z,seed){
 const y=bottomAt(x,z);
 if(!attends(x,y+2,z,2.4,49))return;
 const sway=preferences.motion?0:Math.sin(time*1.12+seed)*.198;
 // A curved, tapering stalk (quadratic curve, sway grows with height) and
 // layered fronds: each frond is a short chain of narrowing blades.
 const p0=[x,y,z],p1=[x-.42,y+1.7,z+.25],p2=[x+.45+sway,y+3.39,z+.38];
 const at=t=>{const u=1-t,s=sway*t*t*.6;return [u*u*p0[0]+2*u*t*p1[0]+t*t*p2[0]+s,u*u*p0[1]+2*u*t*p1[1]+t*t*p2[1],u*u*p0[2]+2*u*t*p1[2]+t*t*p2[2]];};
 const seg=5;let prev=at(0);
 for(let k=1;k<=seg;k++){const next=at(k/seg);branch(prev,next,.28-.21*(k-1)/seg,.28-.21*k/seg,k<3?'#394d51':'#405852',10);prev=next;}
 const near=Math.hypot(x-cam.x,z-cam.z)<28;
 for(let i=0;i<7;i++){
  const t=.35+i*.1,a=i*2.4+seed,base=at(Math.min(1,t)),len=.55+.08*i,flutter=preferences.motion?0:Math.sin(time*1.7+seed+i)*.12;
  let q=base;
  for(let b=0;b<(near?3:2);b++){
   const droop=-.12*b+flutter*b,end=[q[0]+Math.cos(a+b*.25)*len*.62,q[1]+.18-.1*b+droop,q[2]+Math.sin(a+b*.25)*len*.62];
   if(b===0)branch(q,end,.05,.022,'#4e625c',6);
   mesh((q[0]+end[0])/2,(q[1]+end[1])/2,(q[2]+end[2])/2,.34*(1-b*.22),.05,.15*(1-b*.2),b%2?['#5d7f70','#3b6566','#2e4a5c']:['#6a8b78','#41706a','#314c60'],-(a+b*.25),10,surface.plant);
   q=end;
  }
 }
}
function marker(x,y,z,w,h,text,color='#cead91'){
 text=localize(text);
 polygon([[x-w/2,y+h/2,z],[x+w/2,y+h/2,z],[x+w/2,y-h/2,z],[x-w/2,y-h/2,z]],'#281d1b',{text,color});
}
function plating(x,z,w,d,h){
 const near=z-d/2-.022,side=x>0?-1:1,ex=x+side*(w/2+.022);
 const front=cam.z<near, inner=side>0?cam.x>ex:cam.x<ex;
 const key=Math.round(z*12+x*9);
 if(z-cam.z>31||(!front&&!inner))return;
 for(let i=0;i<(z-cam.z<22?46:22);i++){
  const r=key*50+i*5,u=random(r),v=random(r+1),len=.06+random(r+2)*.56,th=.018+random(r+3)*.10;
  const rust=['#91634870','#382422a8','#ae796057','#b1816542'][i%4];
  if(front){
   const xx=x+w*(u-.5)*.96,yy=.27+v*(h-.52);
   polygon([[xx,yy,near],[xx+th,yy-len*.38,near],[xx+th*.68,yy-len,near],[xx-.052,yy-len*.54,near]],rust);
  }
  if(inner){
   const zz=z+d*(u-.5)*.96,yy=.27+v*(h-.52);
   polygon([[ex,yy,zz],[ex,yy-len*.38,zz+th],[ex,yy-len,zz+th*.68],[ex,yy-len*.54,zz-.052]],rust);
  }
 }
 if(front){
  for(const frac of [-.42,-.19,.19,.42]){
   const xx=x+w*frac;
   polygon([[xx-.016,.22,near],[xx+.016,.22,near],[xx+.016,h-.11,near],[xx-.016,h-.11,near]],'#171b2199');
   for(let y=.41;y<h-.2;y+=.62){
    polygon([[xx-.039,y,near-.006],[xx,y+.038,near-.006],[xx+.039,y,near-.006],[xx,y-.036,near-.006]],'#91867b');
   }
  }
 }
}
function drawHabitat(x,z,seed){
 const y=bottomAt(x,z), side=x<0?-1:1;
 if(!attends(x,y+2,z,7,44))return;
 const frame=['#504e48','#343c3c','#71665a'],panel=['#433f3a','#303838','#59554e'];
 // A weathered shelter with a narrow interior and a doorway.
 const w=4.8,d=4.4,h=3.0;
 box(x+side*2.35,y,z,.22,h,d,frame);
 box(x,y,z+d*.5,w,h,.20,panel);
 box(x,y+h,z,w+.32,.20,d+.18,frame);
 for(const offset of [-1,1]){
  const xx=x+offset*2.1;
  box(xx,y,z-d*.5,.22,h,.22,frame);
  box(xx,y+.14,z-d*.5,1.0,1.03,.12,panel);
 }
 for(let i=0;i<5;i++){
  const xx=x+(i-2)*.82;
  box(xx,y+h+.21,z,.07,.07,d+.2,frame);
 }
 // Bench, lockers, scattered personal equipment.
 box(x+side*1.35,y+.65,z+.9,1.0,.12,2.1,frame);
 for(const off of [-.8,.8])box(x+side*1.35,y,z+.9+off,.11,.66,.11,frame);
 for(let i=0;i<3;i++){
  const xx=x+(i-1)*.84;
  box(xx,y+.08,z+1.85,.69,1.65,.24,panel);
  box(xx+.23,y+.87,z+1.69,.035,.15,.035,frame);
 }
 // Drifted silt banks against the walls and a fringe of growth on the roof edge.
 if(renderer){
  for(const s of [-1,1])mesh(x+s*2.5,y,z+(s>0?.6:-.4),.75,.32,d*.42,['#4e6262','#3c5052','#2e4042'],0,12,surface.sand);
  mesh(x,y,z+d*.55,w*.42,.3,.6,['#4e6262','#3c5052','#2e4042'],0,12,surface.sand);
  for(let i=0;i<4;i++)mesh(x+(i-1.5)*1.2,y+h+.22,z+d*.5,.42,.07,.16,['#5d7a58','#46603f'],0,8,surface.plant);
 }
 mesh(x-side*.62,y+.17,z-.12,.36,.15,.48,['#6d6c5a','#454d48','#313938'],.2,15);
 mesh(x-side*.62,y+.3,z-.12,.17,.12,.19,['#8b7b63','#625b50'],.2,12);
 branch([x+side*1.75,y+2.6,z-1.6],[x+side*1.75,y+2.98,z-1.6],.035,.035,'#5d655b',8);
 mesh(x+side*1.75,y+2.55,z-1.6,.16,.09,.13,['#edb08b','#a55f4f'],0,12,surface.light);
}
function drawRuin(x,z,seed){
 const y=bottomAt(x,z), sign=x<0?-1:1;
 if(!attends(x,y+1,z,5,44))return;
 const rust=['#57483f','#393b39','#736051'];
 const a=[x-2,y+.2,z-.7],b=[x+1.7,y+.36,z+.6];
 branch(a,b,.38,.32,'#675346',14);
 for(let j=0;j<3;j++){
  const t=(j+.5)/3,xx=approach(a[0],b[0],t),zz=approach(a[2],b[2],t);
  mesh(xx,y+.31,zz,.42,.42,.42,['#76665a','#4c4942','#343a39'],0,14,surface.metal);
 }
 // Weathered, half-buried rubble with algae on the upper faces.
 for(let i=0;i<4;i++){
  const xx=x+sign*(.7+i*.42),zz=z-1.35+i*.27,w=.45+random(seed+i)*.5,hh=.15+random(seed+i+50)*.3;
  mesh(xx,y+hh*.35,zz,w*.55,hh*.75,.3,rust,random(seed+i+9)*TAU,10,surface.stone);
  if(renderer&&i%2===0)mesh(xx,y+hh*.95,zz,w*.36,.05,.2,['#59724f','#435a40'],random(seed+i+9)*TAU,8,surface.plant);
 }
 if(renderer)for(let j=0;j<3;j++){
  const t=(j+.5)/3;mesh(approach(a[0],b[0],t),y+.62,approach(a[2],b[2],t),.36,.07,.34,['#5b7656','#46603f'],0,8,surface.plant);
 }
 for(let j=0;j<5;j++){
  const a=j*2.4+seed,xx=x+Math.sin(a)*1.5,zz=z+Math.cos(a)*1.0;
  branch([xx,y+.12,zz],[xx+.1,y+.68+random(seed+j)*.5,zz],.025,.008,'#43605a',7,surface.plant);
 }
}
// Signature landmark per sector (v108). Composed from the shared primitives and
// culled like other open-sea scenery; `far` drops the fine detail.
function drawSectorProp(prop){
 const {x,y,z,seed,variant,kind}=prop,scale=prop.scale||1;
 if(!attends(x,y+5,z,12*scale,78))return;
 const far=Math.hypot(x-cam.x,z-cam.z)>(scale<.8?26:40),u=(1+random(seed)*.35)*scale,ang=random(seed+7)*TAU,ca=Math.cos(ang),sa=Math.sin(ang);
 const at=(a,b,c)=>[x+ca*a-sa*c,y+b,z+sa*a+ca*c];
 if(kind==='tank'){
  const paint=['#5fa07f','#477f64','#80b58e'],rust=['#7a5a3a','#5c4430','#8c6a45'];
  const n=variant===1?2:3;
  for(let i=0;i<n;i++){
   const [tx,,tz]=at((i-(n-1)/2)*3.1*u,0,(i%2)*1.1),h=(4.4+i*1.3+variant*.8)*u,r=1.15*u;
   tower(tx,y,tz,r,h,paint,12,1.05);
   mesh(tx,y+h,tz,r,r*.55,r,['#7a9378','#4f7360'],0,12,surface.metal);
   for(const f of far?[.5]:[.2,.52,.84])tower(tx,y+h*f,tz,r*1.07,.22,rust,12,1);
   mesh(tx+r*.9,y+h*.62,tz,.2,.2,.16,['#d4ffd8','#74e898'],0,8,surface.light);if(!far)mesh(tx,y+h+r*.5,tz,.16,.16,.16,['#d4ffd8','#74e898'],0,8,surface.light);
   if(i)branch(at((i-1-(n-1)/2)*3.1*u,(4.4+(i-1)*1.3+variant*.8)*u+.3,((i-1)%2)*1.1),[tx,y+h+.3,tz],.17,.17,'#6b5f46',8,surface.pipe);
  }
  const a=at(-4.4*u,.35,2.2),b=at(4.4*u,.35,2.2);
  branch(a,b,.3,.3,'#5f6a52',10,surface.pipe);
  if(!far)for(let i=0;i<3;i++){const v=at((i-1)*2.6*u,.78,2.2);disk(v[0],v[1],v[2],.34,.34,i%2?'#a85b3f':'#8a6a45',12);branch([v[0],v[1]-.45,v[2]],v,.07,.07,'#4a4a42',6);}
  if(variant===2){const s=at(-6,0,-1.6);tower(s[0],y,s[2],.7,9*u,['#58584f','#403f3a','#6e6b5d'],8,1.3);}
  return;
 }
 if(kind==='pods'){
  const shell=['#ffe2b0','#f0bd7c','#fff1cf'],hull=['#5d5547','#443f36'];
  const n=variant===0?3:2;
  for(let i=0;i<n;i++){
   const c=at((i-(n-1)/2)*4.1*u,1.2,(i%2)*1.4);
   mesh(c[0],c[1],c[2],2.0*u,1.15*u,1.2*u,shell,ang,12,surface.metal);
   for(const s of [-1,1])branch([c[0]+ca*s*1.2,y,c[2]+sa*s*1.2],[c[0]+ca*s*1.0,c[1]-.5,c[2]+sa*s*1.0],.12,.1,'#3f3b33',6);
   // Equator band and a lit hatch so a pod reads as a dwelling from any angle.
   const seg=far?8:14,ring=t=>{const lx=2.05*u*Math.cos(t),lz=1.23*u*Math.sin(t);return [c[0]+ca*lx-sa*lz,c[1]+.05,c[2]+sa*lx+ca*lz];};
   for(let k=0;k<seg;k++)branch(ring(k*TAU/seg),ring((k+1)*TAU/seg),.17*u,.17*u,k%2?'#ff7a4a':'#ee5a30',6,surface.light);
   mesh(c[0],c[1]+1.12*u,c[2],.42*u,.16*u,.42*u,(i+variant)%2?['#ffd596','#d9954e']:['#ffe9b8','#e0a85a'],0,10,surface.light);
   // Lit windows stay on at distance so pods read as dwellings, not boulders.
   for(let w=-1;w<=1;w++){
    const lit=(w+i+variant)%3!==0,wp=[c[0]+ca*w*.9-sa*1.13,c[1]+.15,c[2]+sa*w*.9+ca*1.13];
    if(far&&!lit)continue;
    mesh(wp[0],wp[1],wp[2],.3,.34,.1,lit?['#ffd596','#d9954e']:['#2f2a24','#1c1a17'],ang,8,lit?surface.light:surface.metal);
   }
   if(!far){
    box(c[0]-sa*1.16-.28,c[1]-.5,c[2]+ca*1.16-.28,.56,.9,.18,['#3a3732','#2c2a27','#5a544a']);
    branch([c[0]-sa*1.2-.3,c[1]-.1,c[2]+ca*1.2],[c[0]-sa*1.2+.3,c[1]-.1,c[2]+ca*1.2],.05,.05,'#b6542f',6);
   }
   if(i)branch(at((i-1-(n-1)/2)*4.1*u+1.6,1.2,((i-1)%2)*1.4),at((i-(n-1)/2)*4.1*u-1.6,1.2,(i%2)*1.4),.28,.28,'#6f6455',9,surface.pipe);
  }
  if(variant===2){const t=at(0,2.9,.4);mesh(t[0],t[1],t[2],1.5*u,.9*u,1.0*u,shell,ang,12,surface.metal);}
  return;
 }
 if(kind==='pylon'){
  const h=(10+variant*1.8)*u,leg=[[1.3,1.3],[-1.3,1.3],[-1.3,-1.3],[1.3,-1.3]];
  const steel=['#7088aa','#566a8a','#8da4c8'];
  const base=leg.map(([a,c])=>at(a*u,0,c*u)),top=leg.map(([a,c])=>at(a*.3,h,c*.3));
  for(let i=0;i<4;i++)branch(base[i],top[i],.13,.08,'#7f97bd',7);
  for(const f of far?[.5]:[.25,.5,.75]){
   const ring=leg.map(([a,c])=>at(a*(1-f*.7)*u,h*f,c*(1-f*.7)*u));
   for(let i=0;i<4;i++){branch(ring[i],ring[(i+1)%4],.06,.06,'#6a82a6',6);if(!far)branch(ring[i],ring[(i+2)%4],.03,.03,'#3c4a60',5);}
  }
  branch(at(-3.4,h,0),at(3.4,h,0),.09,.09,'#6c7f9d',7);
  for(const s of [-3.2,0,3.2]){
   const t=at(s,h,0);
   if(!far)mesh(t[0],t[1]-.25,t[2],.12,.26,.12,['#d7e3ee','#8ea3b7'],0,8,surface.metal);
   const next=at(s+(variant-1)*.8,h*.1+.4,s*.5+8);
   branch([t[0],t[1]-.5,t[2]],[(t[0]+next[0])/2,Math.max(y+.4,t[1]-h*.45),(t[2]+next[2])/2],.035,.03,'#26292f',5);
   branch([(t[0]+next[0])/2,Math.max(y+.4,t[1]-h*.45),(t[2]+next[2])/2],next,.03,.03,'#26292f',5);
  }
  const lamp=at(0,h+.65,0),pulse=.65+.35*Math.sin(time*2.4+seed);
  mesh(lamp[0],lamp[1],lamp[2],.42,.46,.42,pulse>.8?['#e0f6ff','#8cd4ff']:['#8cd6ff','#3c86c4'],0,10,surface.light);
  return;
 }
 if(kind==='cage'){
  const colors=[['#c8643c','#9a4a2c','#e07a50'],['#3e7a8a','#2c5a66','#5498aa'],['#d0a43a','#a07c26','#e8c05a']];
  const levels=variant===0?3:2;
  for(let l=0;l<levels;l++)for(let k=0;k<(l?2:3);k++){
   const c=at((k-(l?.5:1))*4.2+l*.7,l*2.0,(k+l)%2?.35:-.2),col=colors[(k+l+variant)%3];
   box(c[0],c[1],c[2],4.0*u,1.9,1.8,col);
   if(!far){
    for(let r=-1;r<=1;r++)box(c[0]+ca*r*1.2,c[1]+.1,c[2]+sa*r*1.2-.0,.11,1.7,1.84,['#2d2f2f','#242727','#363938']);
    box(c[0],c[1]+1.9,c[2],4.05*u,.1,1.85,['#c6962a','#222','#d9aa3a']);
   }
  }
  if(variant!==1){
   const bar=at(-6.2,0,-1.8);
   for(let i=0;i<7;i++){const bx=[bar[0]+ca*i*.55,y,bar[2]+sa*i*.55];branch(bx,[bx[0],y+3.2,bx[2]],.05,.05,'#58585a',6);}
   branch(at(-6.2,3.2,-1.8),at(-2.5,3.2,-1.8),.05,.05,'#58585a',6);
  }
  const crane=at(7,0,-1);
  tower(crane[0],y,crane[2],.35,8*u,['#6b6f6a','#4b4f4c','#85888a'],6,1.5);
  branch([crane[0],y+8*u,crane[2]],at(2.2,12.5*u,-1),.14,.1,'#7d6a40',7);
  if(!far)branch(at(2.2,12.5*u,-1),at(2.2,7.5*u,-1),.025,.025,'#2c2c2c',5);
  mesh(crane[0],y+8*u+.5,crane[2],.2,.2,.2,Math.sin(time*2.2+seed)>.2?['#ffc070','#ff8a28']:['#ff9a40','#d2601c'],0,8,surface.light);
  return;
 }

 // ---- Accessories (v108 sector pass): smaller district pieces per sector. ----
 const lamp=(c,r,hot,cold,pulse=0)=>mesh(c[0],c[1],c[2],r,r,r,(pulse&&Math.sin(time*pulse+seed)>.35)?hot:cold,0,8,surface.light);
 if(kind==='kelp'){
  // Pipe forest: bundles of bent riser pipes with glowing green gauge lamps.
  const n=far?4:7;
  for(let i=0;i<n;i++){
   const a=i*2.4+seed,r=.6+(i%3)*.7,h=(2.6+((i*7+seed)%5)*.8)*u,b=at(Math.cos(a)*r*1.4,0,Math.sin(a)*r*1.4);
   const sway=Math.sin(time*.9+i+seed)*.12,top=[b[0]+Math.cos(a)*.5+sway,y+h,b[2]+Math.sin(a)*.5],mid=[b[0]+sway*.4,y+h*.55,b[2]];
   branch(b,mid,.2,.17,i%2?'#4d7a5b':'#6a8f62',8,surface.pipe);
   branch(mid,top,.17,.15,i%2?'#4d7a5b':'#6a8f62',8,surface.pipe);
   const bend=[top[0]+Math.cos(a)*.5,top[1]+.35,top[2]+Math.sin(a)*.5];
   branch(top,bend,.15,.15,'#7f6a44',7,surface.pipe);
   if(!far&&i%2===0)lamp([mid[0]+.2,mid[1],mid[2]],.13,['#c8ffd0','#68e090'],['#7ff0a0','#2f9c58']);
  }
  return;
 }
 if(kind==='valve'){
  // Standpipe with a big valve wheel and a cross-pipe.
  const h=(2.8+variant*.5)*u,top=at(0,h,0);
  branch(at(0,0,0),top,.28,.24,'#5f7a5a',9,surface.pipe);
  branch(at(-2.2*u,h*.4,0),at(2.2*u,h*.4,0),.2,.2,'#73805a',8,surface.pipe);
  const wheel=at(0,h+.3,0),seg=far?8:14;
  for(let i=0;i<seg;i++){const t0=i*TAU/seg+time*.0,t1=(i+1)*TAU/seg;branch([wheel[0]+Math.cos(t0)*.9*u*ca,wheel[1]+Math.sin(t0)*.9*u,wheel[2]+Math.cos(t0)*.9*u*sa],[wheel[0]+Math.cos(t1)*.9*u*ca,wheel[1]+Math.sin(t1)*.9*u,wheel[2]+Math.cos(t1)*.9*u*sa],.09,.09,i%4===0?'#d8643c':'#b24a2e',6,surface.metal);}
  if(!far)for(let i=0;i<3;i++){const t=i*TAU/3+.5;branch(wheel,[wheel[0]+Math.cos(t)*.9*u*ca,wheel[1]+Math.sin(t)*.9*u,wheel[2]+Math.cos(t)*.9*u*sa],.06,.06,'#a04830',5);}
  lamp(at(.7,h*.4+.4,0),.16,['#d4ffd8','#74e898'],['#9af5b4','#38a864']);
  return;
 }
 if(kind==='lantern'){
  // Post with an arm and a hanging warm lantern; light pool disk on the sand.
  // Human-scale (about 3.4 m) curved lamp post: a tapering post, a swan-neck
  // arm, a small caged lantern with a cap and a soft pool of light.
  const h=(3.2+variant*.3)*u,top=at(0,h,0),knee=at(.45*u,h+.32*u,0),arm=at(.95*u,h+.22*u,0),hang=at(.95*u,h-.42*u,0);
  branch(at(0,0,0),at(0,h*.5,0),.12,.085,'#54483a',8);branch(at(0,h*.5,0),top,.085,.06,'#5c4f40',8);
  mesh(x,y+.1,z,.2*u,.12,.2*u,['#4a3f33','#3a3128'],0,8,surface.metal);
  branch(top,knee,.05,.045,'#54483a',6);branch(knee,arm,.045,.04,'#54483a',6);
  branch(arm,hang,.015,.015,'#2c2a26',4);
  if(renderer)lxAdd('prop/'+Math.round(hang[0]*4)+','+Math.round(hang[1]*4)+','+Math.round(hang[2]*4),hang[0],hang[1],hang[2],7*u,1,.7,.36,1.7*lxFlick(hang[0]+hang[2],.06));
  mesh(hang[0],hang[1],hang[2],.15*u,.2*u,.15*u,['#ffe2a0','#ffb454'],0,10,surface.light);
  mesh(hang[0],hang[1]+.2*u,hang[2],.18*u,.05*u,.18*u,['#4a4034','#2a241d'],0,10,surface.metal);
  if(!far){disk(hang[0],y+.03,hang[2],1.5*u,1.5*u,'#8a6a3a',14);for(let k=0;k<4;k++){const t=k*TAU/4+.4;branch([hang[0]+Math.cos(t)*.15*u,hang[1]-.17*u,hang[2]+Math.sin(t)*.15*u],[hang[0]+Math.cos(t)*.15*u,hang[1]+.17*u,hang[2]+Math.sin(t)*.15*u],.012,.012,'#3a3128',4);}}
  return;
 }
 if(kind==='walk'){
  // Raised walkway strip on legs with lit rail posts.
  const len=(3+variant)*2.4*u,deck=1.3*u;
  for(let k=0;k<=3+variant;k++){
   const c=at(-len/2+k*2.4*u,0,0);
   if(k%2===0)branch(c,[c[0],y+deck,c[2]],.1,.1,'#5a5144',6);
  }
  const a=at(-len/2,deck,0),b=at(len/2,deck,0);
  branch(a,b,.2,.2,'#8a7650',8,surface.pipe);
  branch(a,b,.5,.5,'#6e6250',4);
  for(let k=0;k<=3+variant;k+=1){
   const c=at(-len/2+k*2.4*u,deck,.5*u);
   branch(c,[c[0],c[1]+.9,c[2]],.04,.04,'#3d362c',5);
   if(!far)lamp([c[0],c[1]+.95,c[2]],.1,['#ffe0a0','#ffb040'],['#ffd48a','#e89a36']);
  }
  return;
 }
 if(kind==='dish'){
  // Relay dish on a mast; pointing at the pylons, with a blinking beacon.
  const h=(5+variant*.7)*u,top=at(0,h,0);
  branch(at(0,0,0),top,.2,.12,'#5a6e8c',7);
  for(const s of [-1,1])branch(at(s*1.2,0,0),at(0,h*.6,0),.09,.07,'#4b5b74',6);
  mesh(top[0],top[1]+.5,top[2],1.7*u,.6*u,1.7*u,['#c5d3e6','#8da1bc','#e8f0f8'],ang,16,surface.metal);
  branch(top,[top[0]+ca*.4,top[1]+1.6*u,top[2]+sa*.4],.05,.05,'#26292f',5);
  lamp([top[0]+ca*.4,top[1]+1.7*u,top[2]+sa*.4],.16,['#ff9a7a','#e8472f'],['#7a2820','#3c1410'],3.2);
  if(!far)for(let k=0;k<3;k++)lamp([top[0]+Math.cos(k*2.1)*1.2*u,top[1]-.3,top[2]+Math.sin(k*2.1)*1.2*u],.07,['#c5ecff','#68c4ff'],['#8cd6ff','#3c86c4']);
  return;
 }
 if(kind==='mast'){
  // Short cable mast with a sagging cable to a stub and a blue strip light.
  const h=(4+variant*.8)*u,top=at(0,h,0),far2=at(6*u,h*.55,2),mid=[(top[0]+far2[0])/2,Math.max(y+.5,(top[1]+far2[1])/2-1.3),(top[2]+far2[2])/2];
  branch(at(0,0,0),top,.16,.1,'#566a8a',7);
  branch(at(6*u,0,2),far2,.12,.1,'#4b5b74',6);
  branch(top,mid,.04,.04,'#1f2328',5);branch(mid,far2,.04,.04,'#1f2328',5);
  box(top[0]-.25,top[1]-.1,top[2]-.25,.5,.2,.5,['#7088aa','#4b5b74','#95add0']);
  lamp([top[0],top[1]+.35,top[2]],.14,['#c5ecff','#68c4ff'],['#9bdcff','#4ca4e0']);
  if(!far)for(let k=1;k<4;k++)lamp(at(0,h*k/4,0.2),.06,['#9bdcff','#4ca4e0'],['#9bdcff','#4ca4e0']);
  return;
 }
 if(kind==='stack'){
  // Stacked containers with hazard stripes, leaning slightly.
  const cols=[['#c8643c','#9a4a2c','#e07a50'],['#3e7a8a','#2c5a66','#5498aa'],['#d0a43a','#a07c26','#e8c05a']];
  const layers=1+variant%2+(far?0:1);
  for(let l=0;l<layers;l++)for(let k=0;k<(l?1:2);k++){
   const c=at((k-.5)*4.4*u+l*.9,l*1.65,l*.3),col=cols[(k+l+variant)%3];
   box(c[0]-2*u,c[1],c[2]-.8,4*u,1.6,1.6,col);
   if(!far){
    for(let r=-1;r<=1;r+=2)box(c[0]+r*1.2*u*.8-.1,c[1]+.1,c[2]-.82,.5,1.4,.05,['#e8d44a','#1c1c1c','#e8d44a']);
    box(c[0]-2*u,c[1]+1.6,c[2]-.8,4*u,.08,1.6,['#2d2f2f','#242727','#363938']);
   }
  }
  const t=at(0,layers*1.65+.3,-.3);lamp([t[0],t[1]+.2,t[2]],.14,['#ffc070','#ff8a28'],['#ff9a40','#d2601c'],2.2);
  return;
 }
 if(kind==='gantry'){
  // Gantry frame: two legs, a cross-beam, a trolley and a hanging hook with a red beacon.
  const h=(7+variant)*u,w=3.4*u;
  for(const s of [-1,1]){branch(at(s*w,0,0),at(s*w,h,0),.22,.18,'#8a8d86',7);branch(at(s*w,0,1.2),at(s*w,h,0),.1,.1,'#6b6f6a',6);}
  branch(at(-w-1,h,0),at(w+1,h,0),.26,.26,'#d0a43a',8);
  if(!far)for(let k=-2;k<=2;k++)branch(at(k*w*.4,h,0),at(k*w*.4+w*.2,h-.8,0),.05,.05,'#6b6f6a',5);
  const tr=at((variant-1)*1.3,h-.3,0);
  box(tr[0]-.4,tr[1]-.25,tr[2]-.4,.8,.5,.8,['#4b4f4c','#2d2f2f','#85888a']);
  branch(tr,[tr[0],tr[1]-h*.45,tr[2]],.025,.025,'#2c2c2c',4);
  lamp(at(w,h+.3,0),.17,['#ff8a70','#e8402c'],['#6a2018','#3a1410'],2.6);
  return;
 }
 if(kind==='column'){
  // Broken column and fallen drum.
  const h=(3.2+variant*1.2)*u;
  tower(x,y,z,.85*u,h,['#4a4658','#38354a','#625d74'],10,1.12);
  mesh(x,y+h,z,.8*u,.14,.8*u,['#2c2a34','#3a3745'],0,10,surface.stone);
  const d=at(2.2*u,.55*u,.6*u);mesh(d[0],d[1],d[2],1.0*u,.55*u,.55*u,['#413d50','#2f2c3a','#57526a'],ang+1.1,10,surface.stone);
  if(!far){for(const f of [.3,.65])tower(x,y+h*f,z,.9*u,.1,['#6a6580','#4a4658'],10,1);lamp(at(0,h+.5,0),.1,['#ff8a6a','#c23d3a'],['#8a2a2a','#4a1418'],1.4);}
  return;
 }
 if(kind==='chain'){
  // Chain hanging from a stub arm, links alternate orientation; a dull red lamp at the end.
  const h=(6+variant)*u,top=at(0,h,0);
  branch(at(0,0,0),top,.24,.2,'#34323e',7,surface.stone);
  const arm=at(1.8*u,h,0);branch(top,arm,.16,.14,'#3a3745',6);
  const links=far?6:12;
  for(let i=0;i<links;i++){
   const sw=Math.sin(time*.7+seed+i*.25)*.1*(i/links),a0=[arm[0]+sw,arm[1]-i*.5,arm[2]],b0=[arm[0]+sw,arm[1]-i*.5-.42,arm[2]];
   branch(a0,b0,.1,.1,i%2?'#5d596c':'#47445a',6,surface.metal);
  }
  const end=[arm[0],arm[1]-links*.5,arm[2]];
  mesh(end[0],end[1]-.2,end[2],.5*u,.4*u,.5*u,['#3a3745','#26242d'],0,8,surface.metal);
  lamp([end[0],end[1]-.6,end[2]],.12,['#ff7a5a','#c23d3a'],['#9a2e2e','#5a1a1c'],1.7);
  return;
 }
 if(kind==='gate'){
  // Sealed gate: two posts, a lintel and a slab with a red seal glyph.
  const w=2.6*u,h=(5+variant*.6)*u;
  for(const s of [-1,1])box(at(s*w,0,0)[0]-.5,y,at(s*w,0,0)[2]-.5,1,h,1,['#2c2a34','#211f28','#3a3745']);
  const lt=at(0,h,0);box(lt[0]-w-.6,lt[1]-.1,lt[2]-.6,2*w+1.2,.7,1.2,['#34313f','#26242d','#47445a']);
  const slab=at(0,h*.46,0);mesh(slab[0],slab[1],slab[2],w*.92,h*.46,.3,['#3d3a49','#2f2d38','#4e4a5c'],ang+Math.PI/2,12,surface.metal);
  const seal=at(0,h*.5,.35),glow=.6+.4*Math.sin(time*1.3+seed);
  for(let k=0;k<(far?3:6);k++){const t=k*TAU/(far?3:6);lamp([seal[0]+Math.cos(t)*.6*ca*u,seal[1]+Math.sin(t)*.6*u,seal[2]+Math.cos(t)*.6*sa*u],.09,glow>.75?['#ff8a6a','#d84a3a']:['#c23d3a','#7e2428'],['#c23d3a','#7e2428']);}
  return;
 }
 // Vault: a half-buried round vault door between black ledger slabs.
 const rim=3.4*u,cy=y+rim*.78,rimCol=['#4e4a58','#3a3745','#69657a'];
 const pt=(a,r,off=0)=>[x+ca*Math.cos(a)*r-sa*off,cy+Math.sin(a)*r,z+sa*Math.cos(a)*r+ca*off];
 const segs=far?12:20;
 for(let i=0;i<segs;i++)branch(pt(i*TAU/segs,rim),pt((i+1)*TAU/segs,rim),.3,.3,rimCol[i%3],8);
 mesh(x,cy,z,rim*.92,rim*.92,.38,['#2f2d38','#3d3a49','#26242d'],ang+Math.PI/2,14,surface.metal);
 if(!far)for(let i=0;i<4;i++)branch(pt(i*TAU/4+.4,rim*.1,.4),pt(i*TAU/4+.4,rim*.86,.4),.12,.1,'#6d6a7c',7);
 mesh(...pt(.4,0,.5),.5,.5,.3,['#6d6a7c','#3b3946'],0,10,surface.metal);
 const glow=.6+.4*Math.sin(time*1.1+seed);
 for(const s of [-1,1]){
  const c=at(s*(rim+2.6),0,-.4),h=(7+variant*1.3)*u;
  box(c[0],y,c[2],1.3,h,1.3,['#2c2a34','#211f28','#3a3745']);
  if(!far)mesh(c[0]-sa*.2,y+h*.62,c[2]+ca*.2+.1,.08,h*.18,.07,glow>.7?['#ff6a5a','#c23d3a']:['#c23d3a','#7e2428'],0,8,surface.light);
 }
}
function drawWorldDetails(){
 if(Math.abs(cam.x)>65||cam.y>60)return;
 const start=Math.max(0,Math.floor((cam.z-55)/16));
 const finish=Math.min(31,Math.ceil((cam.z+55)/16));
 for(let k=start;k<=finish;k++){
  const z=k*16+8,side=k%2?1:-1,x=side*(8.4+random(k+403)*2.2);
  const habitatX=-side*9.3, habitatZ=z+5.0;
  if(!blocks.some(b=>within(habitatX,habitatZ,b,3.8))&&!annexes.some(a=>within(habitatX,habitatZ,a.connector,3)))drawHabitat(habitatX,habitatZ,k);
  const ruinX=side*6.2,ruinZ=z-3.1;
  if(!blocks.some(b=>within(ruinX,ruinZ,b,2.1)))drawRuin(ruinX,ruinZ,k);
  if(!attends(x,2,z,7,48))continue;
  const floor=bottomAt(x,z),steel=['#4a4b46','#313737','#625c52'];
  // Human-scale work station with a hooded light and a bench.
  box(x,floor,z,3.8,.12,2.1,['#44413b','#2d3333','#605a4e']);
  for(const dx of [-1.6,1.6]){
   branch([x+dx,floor,z-.7],[x+dx,floor+3.4,z-.7],.07,.06,'#5d615b',9);
   box(x+dx,floor+.02,z+.63,.13,.66,.13,steel);
  }
  branch([x-1.6,floor+3.4,z-.7],[x+1.6,floor+3.4,z-.7],.085,.085,'#695e51',9);
  box(x,floor+.67,z+.63,3.36,.13,.86,['#595046','#343837','#746859']);
  for(let j=0;j<3;j++){
   const xx=x+(j-1)*.86;
   box(xx,floor+.82,z+.58,.46,.39,.39,['#615b50','#414541','#7b6c58']);
   mesh(xx,floor+1.25,z+.58,.08,.05,.08,['#bd8d66','#755a4f'],0,10,surface.metal);
  }
  mesh(x,floor+3.22,z-.67,.18,.09,.16,['#ffb986','#cc7053','#834c45'],0,14,surface.light);
  // A discarded work cart and leaning life ring suggest who used the station.
  const cartX=x-side*2.35, cartZ=z+.36;
  box(cartX,floor+.37,cartZ,1.15,.10,1.24,steel);
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const xx=cartX+sx*.48,zz=cartZ+sz*.45;
   branch([xx-.08,floor+.16,zz],[xx+.08,floor+.16,zz],.17,.17,'#41494a',12);
  }
  branch([cartX+side*.49,floor+.4,cartZ+.53],[cartX+side*.49,floor+1.25,cartZ+.78],.045,.045,'#6d6d5f',9);
  const ringX=x+side*1.6,ringY=floor+2.25,ringZ=z-.77;
  for(let i=0;i<20;i++){
   const a=i*TAU/20,b=(i+1)*TAU/20;
   branch([ringX+Math.cos(a)*.28,ringY+Math.sin(a)*.28,ringZ],
          [ringX+Math.cos(b)*.28,ringY+Math.sin(b)*.28,ringZ],.057,.057,i%5<2?'#b95d4c':'#b2ac93',8);
  }
  // Hanging cable segments add depth against the long street.
  for(let j=0;j<3;j++){
   const xx=x+(j-1)*.8;
   branch([xx,floor+3.31,z-.68],[xx+.1,floor+2.86,z-.55],.018,.015,'#302e2c',7);
  }
 }
}
// Escarpment mass (visual only; collision keeps the rock's rx/ry/rz box).
// A seeded sum of sines over the unit direction is seam-free around the
// ring; tanh height bands carve ledges, integer-period grooves cut vertical
// cracks and the crown is flattened into a mesa that collects algae.
function escarpmentFaces(rock,colors,sides,levels){
 const {x,y,z,rx,ry,rz,seed}=rock,waves=[];
 for(let k=0;k<5;k++){
  const u=random(seed*31+k*7)*TAU,v=Math.acos(2*random(seed*31+k*7+3)-1),f=1.6+k*1.35;
  waves.push([Math.sin(v)*Math.cos(u)*f,Math.cos(v)*f,Math.sin(v)*Math.sin(u)*f,random(seed*31+k*7+5)*TAU,.11/(1+k*.75)]);
 }
 const crackK=3+Math.floor(random(seed+77)*3),crackP=random(seed+78)*TAU,ledgeP=random(seed+79)*TAU;
 const rows=[],disp=[];
 for(let j=0;j<=levels;j++){
  const phi=j*Math.PI/levels,cp=Math.cos(phi),sp=Math.sin(phi),row=[],dr=[];
  for(let i=0;i<sides;i++){
   const a=i*TAU/sides,dx=sp*Math.cos(a),dz=sp*Math.sin(a);
   let n=0;for(const [wx,wy,wz,ph,amp] of waves)n+=amp*Math.sin(dx*wx+cp*wy+dz*wz+ph);
   const wall=sp*sp;
   const ledge=.055*Math.tanh(3.5*Math.sin(cp*ry*1.7+ledgeP))*wall;
   const crack=Math.exp(-(Math.sin(a*crackK+crackP+n*2)**2)/.018)*wall*.08;
   const radial=(1-.16*cp)*(1+n+ledge-crack);
   let yy=cp*ry*(1+n*.5);
   if(yy>ry*.55)yy=ry*.55+(yy-ry*.55)*.42;
   row.push([x+dx*rx*radial,y+yy,z+dz*rz*radial]);dr.push(n+ledge-crack);
  }
  rows.push(row);disp.push(dr);
 }
 const normal=(j,i)=>{
  if(j===0)return [0,1,0];
  if(j===levels)return [0,-1,0];
  const p=rows[j][i],l=rows[j][(i+sides-1)%sides],r=rows[j][(i+1)%sides],u=rows[j-1][i],d=rows[j+1][i];
  const ax=r[0]-l[0],ay=r[1]-l[1],az=r[2]-l[2],bx=d[0]-u[0],by=d[1]-u[1],bz=d[2]-u[2];
  let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
  if(nx*(p[0]-x)+ny*(p[1]-y)+nz*(p[2]-z)<0){nx=-nx;ny=-ny;nz=-nz}
  const len=Math.hypot(nx,ny,nz)||1;return [nx/len,ny/len,nz/len];
 };
 const normals=rows.map((row,j)=>row.map((_,i)=>normal(j,i)));
 const base=rgbOf(colors[1]),light=rgbOf(colors[0]),dark=rgbOf(colors.at(-1)),rockKind=offshore(x,z)>0?seabedKind(surface.stone,x,z):surface.stone,algae=seabedAlgae(x,z),silt=rgbOf(oceanSand(x,z,1).slice(0,7));
 const faces=[];
 for(let j=0;j<levels;j++)for(let i=0;i<sides;i++){
  const k=(i+1)%sides,vertices=[rows[j][i],rows[j][k],rows[j+1][k],rows[j+1][i]];
  const cx=(vertices[0][0]+vertices[2][0])/2,cy=(vertices[0][1]+vertices[1][1]+vertices[2][1]+vertices[3][1])/4,cz=(vertices[0][2]+vertices[2][2])/2;
  const ground=bottomAt(cx,cz);
  if(Math.max(vertices[0][1],vertices[1][1],vertices[2][1],vertices[3][1])<ground-.35)continue;
  const fn=[normals[j][i],normals[j][k],normals[j+1][k],normals[j+1][i]],ny=(fn[0][1]+fn[1][1]+fn[2][1]+fn[3][1])/4;
  const d=(disp[j][i]+disp[j][k]+disp[j+1][k]+disp[j+1][i])/4,band=Math.sin(cy*1.9+seed)*.5+.5,grain=bedNoise(cx*.9+seed,cz*.9+cy*.7,13);
  let r=base[0],g=base[1],b=base[2];
  const mix=(c,t)=>{r+=(c[0]-r)*t;g+=(c[1]-g)*t;b+=(c[2]-b)*t;};
  mix(band>.5?light:dark,Math.abs(band-.5)*.7*(1-ny*ny));
  mix(dark,Math.max(0,Math.min(.6,-d*4)));
  mix(algae,smooth01(.5,.92,ny)*(.35+.4*grain));
  mix(silt,smooth01(.9,0,cy-ground)*.55);
  const m=.88+.2*grain+Math.max(0,d)*.6;
  faces.push({vertices,normals:fn,color:toneHex(r*m,g*m,b*m),kind:rockKind});
 }
 return faces;
}
// Algae crust on upward rock faces and the boulder cap follow the seabed style: green weed in watery water, a pale dry
// crust on sandy ground, almost nothing on volcanic rock.
const seabedAlgaeTones=[[74,102,72],[52,40,40],[150,134,88]];
function seabedAlgae(x,z){
 const w=seabedStyleMix(x,z);
 if(!w)return seabedAlgaeTones[0];
 return [0,1,2].map(i=>seabedAlgaeTones[0][i]*w[0]+seabedAlgaeTones[1][i]*w[1]+seabedAlgaeTones[2][i]*w[2]);
}
const seabedCaps=[['#5f7a58','#4b6248','#3c4f3d'],['#3a2f30','#2e2627','#231e1f'],['#b3a470','#9a8b5b','#7a6d46']];
// Small boulders: a main mass with two partly buried satellites and, up
// close, an algae cap, so they read as a weathered cluster.
function boulder(rock,colors,dist){
 const {x,y,z,rx,ry,rz,seed}=rock,ang=random(seed)*TAU,rk=rock.styleKind??(rock.styleKind=seabedKind(surface.stone,x,z));
 if(!renderer&&dist>=42){solid(x,y,z,rx,rz,ry,colors,8,ang);return}
 mesh(x,y,z,rx,ry,rz,colors,ang,12,rk);
 if(dist>(renderer?70:24))return;
 for(let k=0;k<2;k++){
  const a=ang+(k?2.3:-1.9)+random(seed+k*3)*.6,s=.42+random(seed+k*3+1)*.22,ox=Math.cos(a)*rx*.85,oz=Math.sin(a)*rz*.85;
  mesh(x+ox,y-ry*.38,z+oz,rx*s,ry*s*.8,rz*s*1.1,colors,a,10,rk);
 }
 if(dist<30&&renderer){const st=offshore(x,z)>0?Math.max(0,seabedStyle(x,z)):0;mesh(x,y+ry*.62,z,rx*.62,ry*.22,rz*.58,seabedCaps[st],ang,10,st?surface.stone:surface.plant)}
}
function drawEscarpments(group=rocks){
 for(const rock of group){
  const {x,y,z,rx,ry,rz,seed}=rock;
  if(!attends(x,y,z,Math.max(rx,ry,rz),drawDistance))continue;
  const colors=rock.sectorColors||(rock.sectorColors=offshore(x,z)>0?seabedRockSet(x,z):(habitats[rock.habitat]?.rock??['#5a5146','#504b42','#3b3e39','#313637']).map(c=>sectorTint(c,x,z)));
  const dist=Math.hypot(x-cam.x,z-cam.z);
  if(rock.small){boulder(rock,colors,dist);continue}
  if(dist>55){
   if(renderer){
    // Smooth instanced masses replace the faceted far solid.
    const rk=rock.styleKind??(rock.styleKind=seabedKind(surface.stone,x,z));
    mesh(x,y,z,rx,ry*.92,rz,colors,random(seed)*TAU,16,rk);
    mesh(x+rx*.35,y+ry*.35,z-rz*.2,rx*.7,ry*.55,rz*.72,colors,random(seed+1)*TAU,12,rk);
   }else solid(x,y,z,rx,rz,ry,colors,9,random(seed)*TAU);
   continue;
  }
  if(!rock.faces||(renderer&&!rock.gpuDetail)){
   rock.gpuDetail=!!renderer;
   rock.faces=escarpmentFaces(rock,colors,renderer?26:10,renderer?14:6);rock.bounds=null;
  }
  if(renderer){
   rock.bounds??=terrainBounds(rock.faces);
   renderer.island(rock.faces,rock.bounds,true);
  }else for(const face of rock.faces)polygon(face.vertices,face.color,null,face.normals,surface.stone);
  if(z-cam.z<28){
   for(let j=0;j<4;j++){
    const xx=x+(random(seed+j*5)-.5)*rx*1.3,zz=z-rz*.7;
    const base=bottomAt(xx,zz);
    branch([xx,base,zz],[xx+.1,base+.6+random(seed+j)*.5,zz],.025,.008,'#43594f',7,surface.plant);
   }
  }
 }
}
function drawDebris(){
 for(const {x,z,y,size,type} of debris){
  if(type!==0||random(x*9+z*13)>.26||!attends(x,y+.3,z,.9,24))continue;
  // Half-sunk slabs of weathered stone instead of a box.
  const a=random(x*5+z*7)*TAU;
  mesh(x,y+size*.08,z,size*.82,size*.26,size*.52,['#4a6a6c','#35525a','#2a434b'],a,10,surface.stone);
  mesh(x+Math.cos(a+1.2)*size*.62,y,z+Math.sin(a+1.2)*size*.62,size*.38,size*.2,size*.3,['#52767a','#3d6268','#2f4d57'],a+.7,8,surface.stone);
  if(renderer)mesh(x,y+size*.26,z,size*.5,size*.07,size*.32,['#5b7656','#46603f'],a,8,surface.plant);
 }
}
// ---------- organic seabed shading (visual only; heights never change) ----------
// Vertex normals come from central differences of the analytic seabed, so tiles
// shade as one continuous surface across tile and cell borders. The Laplacian
// of the same samples marks gullies (darker) and crests (lighter).
const bedSamples=new Map();
function bedSample(x,z,e){
 const key=worldSeed+'/'+e+'/'+x+'/'+z;
 let s=bedSamples.get(key);
 if(!s){
  const c=seabed(x,z),l=seabed(x-e,z),r=seabed(x+e,z),d=seabed(x,z-e),u=seabed(x,z+e);
  const gx=(r-l)/(2*e),gz=(u-d)/(2*e),len=Math.sqrt(gx*gx+1+gz*gz);
  s=[-gx/len,1/len,-gz/len,(l+r+d+u-4*c)/(e*e)];
  if(bedSamples.size>90000)bedSamples.clear();
  bedSamples.set(key,s);
 }
 return s;
}
function bedNoise(x,z,salt=7){
 const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
 const a=oh(ix,iz,salt),b=oh(ix+1,iz,salt),c=oh(ix,iz+1,salt),d=oh(ix+1,iz+1,salt);
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
const toneRgb=new Map();
function rgbOf(hex){
 let v=toneRgb.get(hex);
 if(!v){const n=parseInt(hex.slice(1,7),16);v=[n>>16&255,n>>8&255,n&255];if(toneRgb.size>4096)toneRgb.clear();toneRgb.set(hex,v);}
 return v;
}
function toneHex(r,g,b){
 const c=t=>Math.max(0,Math.min(255,Math.round(t)));
 return '#'+((1<<24)|(c(r)<<16)|(c(g)<<8)|c(b)).toString(16).slice(1);
}
function smooth01(a,b,t){const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k);}
// Seabed style code for the shader (renderer.js): kind + 100 * rest, rest = 1 + terrain + 2 * (qa + 17 * qb), where qa and qb
// are the watery and volcanic weights in sixteenths (the sandy weight is what is left). The vertex shader unpacks it into
// one weight per style. Terrain faces (flag 1) blend sand and rock by their slope in the shader, so a material code never
// steps at a tile edge. Plain kinds (Canvas fallback, the Lowmarket road) keep the old look.
function seabedKind(kind,x,z,terrain=0){
 if(!renderer)return kind;
 const w=seabedStyleMix(x,z);
 let qa=Math.round(16*w[0]),qb=Math.round(16*w[1]);
 if(qa+qb>16)qb=16-qa;
 return kind+100*(1+(terrain?1:0)+2*(qa+17*qb));
}
// Sediment settles on flats, rock shows on slopes with warm/cold strata bands,
// gullies collect shadow and fine silt, crests catch a little light.
function bedTone(sand,rock,x,y,z,ny,curv){
 if(typeof sand!=='string'||sand[0]!=='#'||sand.length!==7||typeof rock!=='string'||rock[0]!=='#'||rock.length!==7)return sand;
 const s=rgbOf(sand),k=rgbOf(rock),w=smooth01(.9,.6,ny);
 const n=bedNoise(x/7,z/7),fine=bedNoise(x/2.3,z/2.3,11);
 let r=s[0]+(k[0]-s[0])*w,g=s[1]+(k[1]-s[1])*w,b=s[2]+(k[2]-s[2])*w;
 // Broad strata (about 14 m period) so a few-metre face never jumps a band.
 const band=Math.sin(y*.45+bedNoise(x/22,z/22,5)*6.2+n*1.6);
 let m=(1-w)*(.9+.16*n+.05*Math.sin(x*.35+z*.5+n*3)+.04*fine)+w*(.86+.14*(band*.5+.5)+.05*fine);
 r*=1+.07*band*w;b*=1-.06*band*w;
 m*=1-Math.max(0,Math.min(.24,curv*.9))+Math.max(0,Math.min(.08,-curv*.5));
 return toneHex(r*m,g*m,b*m);
}
// Splits one steep terrain quad into n x n sub-quads (WebGL only, visual only).
// Corners and border vertices stay on the straight edges the neighbour tile
// also uses, so no cracks open whatever the neighbour's subdivision; interior
// vertices ease from that edge onto the true seabed. Each sub-face takes its
// own normals and slope/height tone, so cliffs shade as one curved surface.
// Per-vertex tone from position only, so a vertex shared by faces, tiles or
// cells always gets the same colour (renderer blends f.colors across faces).
const vertexTones=new Map();
function vertexTone(v,s){
 const x=v[0],z=v[2],key=worldSeed+'/'+x+'/'+v[1]+'/'+z+'/'+s[3];
 let tone=vertexTones.get(key);
 if(tone)return tone;
 if(vertexTones.size>90000)vertexTones.clear();
 tone=bedTone(oceanSand(x,z,1),seabedRock(x,z,1),x,v[1],z,s[1],s[3]);
 vertexTones.set(key,tone);return tone;
}
function terrainPatch(x0,z0,size,n,offset,eCorner,sand,rock,kind,out){
 const c00=seabed(x0,z0),c10=seabed(x0+size,z0),c11=seabed(x0+size,z0+size),c01=seabed(x0,z0+size),pts=[];
 const e=Math.max(.5,size/n);
 const corner=(x,z,y)=>{const v=[x,y+offset,z],s=bedSample(x,z,eCorner);return {v,s,c:vertexTone(v,s)}};
 const k00=corner(x0,z0,c00),k10=corner(x0+size,z0,c10),k11=corner(x0+size,z0+size,c11),k01=corner(x0,z0+size,c01);
 const blend=(a,b,c,d,u,w)=>a*(1-u)*(1-w)+b*u*(1-w)+d*(1-u)*w+c*u*w;
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  const u=i/n,w=j/n,x=x0+size*u,z=z0+size*w;
  if(i===0&&j===0){pts.push(k00);continue}if(i===n&&j===0){pts.push(k10);continue}
  if(i===n&&j===n){pts.push(k11);continue}if(i===0&&j===n){pts.push(k01);continue}
  const lin=blend(c00,c10,c11,c01,u,w),b=Math.min(1,3*Math.min(u,1-u,w,1-w));
  const v=[x,(b>0?lin+(seabed(x,z)-lin)*b:lin)+offset,z];
  if(b>0){const sm=bedSample(x,z,e);pts.push({v,s:sm,c:vertexTone(v,sm)});continue}
  // Border points sit on the neighbour's straight edge: interpolate its corner
  // normals and colours too, so shading and tone match across the seam.
  const nn=[0,1,2,3].map(t=>blend(k00.s[t],k10.s[t],k11.s[t],k01.s[t],u,w)),len=Math.hypot(nn[0],nn[1],nn[2])||1;
  const r=[0,1,2].map(t=>blend(rgbOf(k00.c)[t],rgbOf(k10.c)[t],rgbOf(k11.c)[t],rgbOf(k01.c)[t],u,w));
  pts.push({v,s:[nn[0]/len,nn[1]/len,nn[2]/len,nn[3]],c:toneHex(r[0],r[1],r[2])});
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const q=[pts[j*(n+1)+i],pts[j*(n+1)+i+1],pts[(j+1)*(n+1)+i+1],pts[(j+1)*(n+1)+i]],vertices=q.map(c=>c.v);
  const ny=(q[0].s[1]+q[1].s[1]+q[2].s[1]+q[3].s[1])/4,curv=(q[0].s[3]+q[1].s[3]+q[2].s[3]+q[3].s[3])/4;
  const cy=(vertices[0][1]+vertices[1][1]+vertices[2][1]+vertices[3][1])/4;
  out.push({vertices,normals:q.map(c=>c.s),colors:q.map(c=>c.c),color:bedTone(sand,rock,x0+size*(i+.5)/n,cy,z0+size*(j+.5)/n,ny,curv),kind});
 }
}
// Coarse terrain is divided into stable GPU-resident spatial cells. Camera
// moves or turns reuse nearby cells, never rebuild the entire horizon.
const coarseCells=new Map(),fineTerrainRegion=[0,0,0,0];
function coarseCell(step,gx,gz){
 // WebGL cells are subdivided 16x16 with smooth seabed normals; the
 // Canvas fallback keeps the cheaper 12x12 flat-shaded grid.
 const n=renderer?16:12,key=worldSeed+'/'+step+'/'+gx+'/'+gz+'/'+n;
 let cell=coarseCells.get(key);
 if(!cell){
  const span=step*12,x0=gx*span,z0=gz*span,sub=span/n;
  cell={tiles:[],faces:[],bounds:emptyTerrainBounds()};
  // The actual island mesh supplies land above the water; sampling its
  // collision height here would create enormous triangular terrain spikes.
  const at=(i,j)=>{
   const x=x0+i*span/n,z=z0+j*span/n;
   return {v:[x,seabed(x,z)-.22,z],s:renderer?bedSample(x,z,sub):null};
  };
  const grid=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)grid.push(at(i,j));
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const q=[grid[j*(n+1)+i],grid[j*(n+1)+i+1],grid[(j+1)*(n+1)+i+1],grid[(j+1)*(n+1)+i]];
   const vertices=q.map(c=>c.v),x=vertices[0][0],z=vertices[0][2];
   const centerX=x+sub*.5,centerZ=z+sub*.5;
   // Open sea: cliff faces take the habitat's rock and banded strata, flats get sediment mottling.
   let color;
   if(renderer||offshore(centerX,centerZ)>0){
    const hs=vertices.map(v=>v[1]),slope=(Math.max(...hs)-Math.min(...hs))/sub;
    const rock=seabedRock(centerX,centerZ,1),sand=oceanSand(centerX,centerZ,0);
    if(renderer){
     const ny=(q[0].s[1]+q[1].s[1]+q[2].s[1]+q[3].s[1])/4,curv=(q[0].s[3]+q[1].s[3]+q[2].s[3]+q[3].s[3])/4;
     color=bedTone(sand,rock,centerX,(hs[0]+hs[2])/2,centerZ,Math.min(ny,1/Math.sqrt(1+slope*slope)),curv);
    }else color=strata(slope>.55?rock:sand,centerX,(hs[0]+hs[2])/2,centerZ,slope);
   }else color=['#244755','#254b58','#274a58','#254955'][Math.floor(random(x*3+z*9)*4)];
   cell.tiles.push({centerX,centerZ,color,vertices});
   if(!renderer)cell.faces.push({kind:26,color,vertices});
   else cell.faces.push({kind:seabedKind(26,centerX,centerZ,1),color,vertices,normals:q.map(c=>c.s),colors:q.map(c=>c.c||(c.c=vertexTone(c.v,c.s)))});
   extendTerrainBounds(cell.bounds,vertices);
  }
 }
 coarseCells.delete(key);coarseCells.set(key,cell);
 return cell;
}
function farSeabed(){
 const far=renderer?drawDistance:Math.min(drawDistance,renderScale<.81?84:120),step=Math.max(8,Math.ceil(far/(!renderer&&renderScale<.81?15:24))),span=step*12;
 const minX=Math.floor((cam.x-far)/span),maxX=Math.floor((cam.x+far)/span);
 const minZ=Math.floor((cam.z-far)/span),maxZ=Math.floor((cam.z+far)/span);
 const centerX=cam.x+yawSin*12,centerZ=cam.z+yawCos*12;
 for(let gz=minZ;gz<=maxZ;gz++)for(let gx=minX;gx<=maxX;gx++){
  const x=gx*span,z=gz*span;
  // Conservative seabed envelope; only construct cells that can enter view.
  if(renderer?!terrainVisible([x,-115,z,x+span,50,z+span]):
      !attends(x+span*.5,-25,z+span*.5,span+82,far))continue;
  const cell=coarseCell(step,gx,gz);
  if(renderer){renderer.island(cell.faces,cell.bounds);continue}
  for(const tile of cell.tiles){
   if(cam.y<32&&Math.abs(tile.centerX-centerX)+step*.5<44&&Math.abs(tile.centerZ-centerZ)+step*.5<28)continue;
   if(!attends(tile.centerX,tile.vertices[0][1],tile.centerZ,step*2,far))continue;
   const base=faces.length;polygon(tile.vertices,tile.color,null,null,surface.stone);
   if(faces.length>base)faces.at(-1).z+=drawDistance;
  }
 }
 while(coarseCells.size>48)coarseCells.delete(coarseCells.keys().next().value);
}
// A fixed window reuses tile geometry across camera movement. Signed coordinates
// and seed are checked on each slot so wrapping or changing charts is safe.
const floorWindow=new Array(64*32);
 const pavers=['#304d58','#355460','#324f59','#375562'],sand=['#2b5260','#2c5361','#2c5361','#2b5260'];
function floorUsesCorners(cx,cz,y,centerHeight){
 return offshore(cx,cz)>0||(Math.abs(y)>.005&&y===centerHeight);
}
// Flat channels and sampled banks share exact endpoints. Assign each join
// to the lower tile; handle crossed slopes with a stable positional tie.
function floorWall(add,owner,otherX,otherZ,a,b,color){
 const y=bottomAt(otherX,otherZ),sloped=floorUsesCorners(otherX,otherZ,y,seabed(otherX,otherZ));
 if(owner.sloped&&sloped)return;
 const ay=sloped?seabed(a[0],a[2]):y,by=sloped?seabed(b[0],b[2]):y;
 if(Math.abs(ay-a[1])+Math.abs(by-b[1])<.00001)return;
 const delta=ay+by-a[1]-b[1];
 if(delta<-.00001||Math.abs(delta)<=.00001&&(otherX<owner.x+1||otherZ<owner.z+1))return;
 add([a,[a[0],ay,a[2]],[b[0],by,b[2]],b],color,null,null,seabedKind(surface.stone,(a[0]+b[0])/2,(a[2]+b[2])/2,1));
}
function buildFloorTile(tile){
 const {x,z}=tile;
 tile.faces=[];tile.details=[];
 const add=(...args)=>tile.faces.push(args),detail=(...args)=>tile.details.push(args);
 const road=z>=-6&&z<506&&x>=-2&&x<2, colors=road?pavers:sand,k=Math.floor(random(x*30+z*189)*4);
 const y=bottomAt(x+1,z+1);
 tile.sloped=floorUsesCorners(x+1,z+1,y,tile.height);
 const h=(xx,zz)=>tile.sloped?seabed(xx,zz):y;
 const corners=[[x,h(x,z),z],[x+2,h(x+2,z),z],[x+2,h(x+2,z+2),z+2],[x,h(x,z+2),z+2]];
 const steep=corners.some(v=>Math.abs(v[1]-corners[0][1])>1.9);
 const rockTint=()=>seabedRock(x,z,1);
 const tint=tile.sloped?(steep?rockTint():oceanSand(x+1,z+1,k)):
  renderer&&!road?oceanSand(x+1,z+1,1):y<0?['#24505c','#28515e','#27505d','#254e5e'][k]:colors[k];
 // Sloped WebGL tiles shade smoothly from seabed normals and blend sediment
 // into rock by slope; flat channels, roads and walls keep their flat look.
 const samples=tile.sloped&&renderer?corners.map(v=>bedSample(v[0],v[2],1)):null;
 let color=tile.sloped&&offshore(x,z)>0?strata(tint,x+1,y,z+1,steep?1:0):tint;
 if(samples){
  // One sand index and the mean vertex slope keep neighbouring tiles' tones continuous.
  const ny=(samples[0][1]+samples[1][1]+samples[2][1]+samples[3][1])/4,curv=(samples[0][3]+samples[1][3]+samples[2][3]+samples[3][3])/4;
  color=bedTone(oceanSand(x+1,z+1,1),rockTint(),x+1,(corners[0][1]+corners[1][1]+corners[2][1]+corners[3][1])/4,z+1,ny,curv);
 }
 if(samples)tile.topColors=corners.map((v,i)=>vertexTone(v,samples[i]));
 const topKind=steep||(!tile.sloped&&Math.abs(y)<.005&&road)?surface.stone:surface.sand;
 add(corners,color,null,samples,road&&!tile.sloped?topKind:seabedKind(topKind,x+1,z+1,1));
 // Steep WebGL tiles (a cliff can rise 20 m over one 2 m tile) get a
 // subdivided, smooth replacement for the top face; tests and the Canvas
 // path keep using faces[0].
 const rise=Math.max(...corners.map(v=>v[1]))-Math.min(...corners.map(v=>v[1]));
 // Budget: about a quarter of offshore tiles split, 2x2 up to 12 m, 3x3 above.
 if(samples&&rise>4){
  tile.smooth=[];
  terrainPatch(x,z,2,rise<12?2:3,0,1,oceanSand(x+1,z+1,1),rockTint(),seabedKind(steep?surface.stone:surface.sand,x+1,z+1,1),tile.smooth);
 }
 // Walls between a flat channel and the slope take the seabed's own dark rock, not a fixed brown.
 const wallBase=renderer?rgbOf(seabedRock(x+1,z+1,2)):null,wall=(old,m)=>wallBase?toneHex(wallBase[0]*m,wallBase[1]*m,wallBase[2]*m):old;
 floorWall(add,tile,x-1,z+1,corners[0],corners[3],wall('#463834',1));
 floorWall(add,tile,x+3,z+1,corners[2],corners[1],wall('#342c2b',.84));
 floorWall(add,tile,x+1,z-1,corners[1],corners[0],wall('#52413b',1.12));
 floorWall(add,tile,x+1,z+3,corners[3],corners[2],wall('#383033',.9));
 if(y===0&&road&&!renderer){
  const seam=.35+random(z*3+x*11)*.9;
  detail([[x+.08,.011,z+seam],[x+.54,.011,z+seam+.22],[x+.32,.011,z+seam+.07],[x+.92,.011,z+seam-.20],[x+.96,.011,z+seam-.17],[x+.58,.011,z+seam+.26]],'#16171aa8');
  if(z%10===0)for(let k=0;k<4;k++){
   const x1=x+k*.46+.10;
   detail([[x1,.015,z+.43],[x1+.13,.015,z+.43],[x1+.43,.015,z+.80],[x1+.30,.015,z+.80]],'#bc78475e');
  }
  detail([[x+.08,.009,z+.06],[x+1.92,.009,z+.06],[x+1.92,.009,z+.095],[x+.08,.009,z+.095]],'#1b2538');
  detail([[x+.08,.012,z+.09],[x+.12,.012,z+.09],[x+.12,.012,z+1.92],[x+.08,.012,z+1.92]],'#566066');
 }
 return tile;
}
const bedCells=new Map();
function districtFloor(){
 const centreX=Math.floor((cam.x+yawSin*16)/16),centreZ=Math.floor((cam.z+yawCos*16)/16);
 fineTerrainRegion[0]=(centreX-4)*16;fineTerrainRegion[1]=(centreZ-3)*16;
 fineTerrainRegion[2]=(centreX+5)*16;fineTerrainRegion[3]=(centreZ+4)*16;
 for(let gz=centreZ-3;gz<=centreZ+3;gz++)for(let gx=centreX-4;gx<=centreX+4;gx++){
  const x0=gx*16,z0=gz*16;
  const key=worldSeed+'/'+gx+'/'+gz;
  let cell=bedCells.get(key);
  if(!cell){
   cell={faces:[],bounds:emptyTerrainBounds()};
   for(let z=z0;z<z0+16;z+=2)for(let x=x0;x<x0+16;x+=2){
    if(!waterFootprint(x+1,z+1))continue;
    const tile=buildFloorTile({x,z,height:seabed(x+1,z+1)});
    if(tile.smooth)for(const f of tile.smooth){cell.faces.push(f);extendTerrainBounds(cell.bounds,f.vertices);}
    tile.faces.forEach(([vertices,color,caption,normals,kind],i)=>{
     if(i===0&&tile.smooth)return;
     const face=normals?{vertices,color,normals,kind:kind??surface.flat}:{vertices,color,kind:kind??surface.flat};
     if(i===0&&tile.topColors)face.colors=tile.topColors;
     cell.faces.push(face);
     extendTerrainBounds(cell.bounds,vertices);
    });
   }
  }
  bedCells.delete(key);bedCells.set(key,cell);
  const min=cell.bounds[1],max=cell.bounds[4];
  if(cell.faces.length&&attends(x0+8,(min+max)*.5,z0+8,12+(max-min)*.5,145))renderer.island(cell.faces,cell.bounds);
 }
 while(bedCells.size>95)bedCells.delete(bedCells.keys().next().value);
}
function floor(){
 farSeabed();
 if(renderer)districtFloor();
 else if(cam.y<42)for(let z=Math.floor((cam.z+yawCos*12-30)/2)*2;z<cam.z+yawCos*12+30;z+=2){
  for(let x=Math.floor((cam.x+yawSin*12-46)/2)*2;x<cam.x+yawSin*12+46;x+=2){
   if(!waterFootprint(x+1,z+1))continue;
   const slot=((z/2&31)*64)+(x/2&63);
   let tile=floorWindow[slot];
   if(!tile||tile.x!==x||tile.z!==z||tile.seed!==worldSeed){
    tile={x,z,seed:worldSeed,height:seabed(x+1,z+1)};
    floorWindow[slot]=tile;
   }
   if(!attends(x+1,tile.height,z+1,5.5,105))continue;
   if(!tile.faces)buildFloorTile(tile);
   for(const face of tile.faces)polygon(...face);
   if(cam.y<36&&Math.hypot(x-cam.x,z-cam.z)<(renderScale<.81?12:21))for(const face of tile.details)polygon(...face);
  }
 }
 for(const [x,z,r,i] of pebbles){
  if(!attends(x,0,z,2,35))continue;
  disk(x,bottomAt(x,z)+.018,z,r,r*.44,['#606274','#747789','#172536','#40536c','#504968'][i],6);
 }
}
function box(x,y,z,w,h,d,colors){
 const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,t=y+h;
 if(cam.z<c)polygon([[a,y,c],[b,y,c],[b,t,c],[a,t,c]],colors[0],null,null,surface.metal);
 if(cam.z>e)polygon([[b,y,e],[a,y,e],[a,t,e],[b,t,e]],colors[0],null,null,surface.metal);
 if(cam.x<a)polygon([[a,y,e],[a,y,c],[a,t,c],[a,t,e]],colors[1],null,null,surface.metal);
 if(cam.x>b)polygon([[b,y,c],[b,y,e],[b,t,e],[b,t,c]],colors[1],null,null,surface.metal);
 if(cam.y>=t)polygon([[a,t,c],[b,t,c],[b,t,e],[a,t,e]],colors[2],null,null,surface.metal);
}
function building({x,z,w,d,h,type}){
 if(!attends(x,h*.6,z,Math.max(d,w)*.65,drawDistance))return;
 if(renderer&&Math.hypot(x-p.x,z-p.z)<74){
  const tone=[[1.03,.94,.79],[.89,.95,1.0],[.85,1.13,.97]][type];
  const districtID=Math.max(0,Math.min(5,Math.round((z-21)/89)));
  const ceramic=[[.97,1.,1.],[1.32,.90,.70],[.72,1.11,.84],[.86,.79,1.19],[1.2,.74,.72],[1.34,1.13,.77]][districtID];
  renderer.facade(x,z,w,h,d,tone,ceramic);
  if(z-cam.z<29){
   const marks=['PRESSURE WORKS','WARDEN STATION','FILTER BANK'];
   marker(x,Math.min(h-.42,2.95),z-d*.524,w*.67,.38,marks[type]);
  }
  return;
 }
 if(Math.hypot(x-cam.x,z-cam.z)>(renderer?56:renderScale<.81?19:36)){
  const distant=[['#4b453f','#383b3c','#615549'],['#494344','#343536','#605450'],['#3e4644','#323a39','#5c6055']][type];
  box(x,0,z,w,h,d,distant);
  box(x,h,z,w+.2,.22,d+.2,[distant[2],distant[1],distant[2]]);
  return;
 }
 const pal=[
  ['#4b453f','#383b3c','#615549'],
  ['#494344','#343536','#605450'],
  ['#3e4644','#323a39','#5c6055']
 ][type];
 box(x,0,z,w+.36,.33,d+.36,['#414956','#323c4b','#57626f']);
 // Continuous art-deco facades reduce horizontal striping and draw calls.
 box(x,.33,z,w,h-.33,d,pal);
 const front=z-d/2-.025;
 if(cam.z<z-d/2&&z-cam.z<42){
  const brass=['#9c8b68','#665d4c','#d0b782'];
  const windows=Math.max(2,Math.min(5,Math.floor(w/1.05)));
  const levels=Math.max(1,Math.min(5,Math.floor((h-.7)/1.5)));
  for(let j=0;j<windows;j++){
   const xx=x+(j-(windows-1)/2)*(w*.78/Math.max(1,windows-1));
   box(xx-.08,.38,front,.12,h-.8,.12,brass);
   box(xx+.40,.38,front,.10,h-.8,.12,brass);
   for(let k=0;k<levels;k++){
    const yy=.65+k*(h-1.1)/levels;
    const wh=Math.min(1.0,(h-1.1)/levels*.72);
    polygon([[xx-.04,yy,front-.07],[xx+.36,yy,front-.07],[xx+.36,yy+wh,front-.07],[xx-.04,yy+wh,front-.07]],(j+k+type)%5===0?'#d8b67a':'#285263',null,null,surface.metal);
    box(xx-.06,yy+wh,front-.08,.44,.07,.07,brass);
   }
  }
  for(const sign of [-1,1]){
   const edge=x+sign*(w*.5-.16);
   box(edge-.1,.28,front-.08,.2,h-.45,.22,brass);
  }
  box(x-w*.5,h-.36,front-.1,w,.17,.22,brass);
 }
 plating(x,z,w,d,h);
 if(z-cam.z<29){
  const detailFront=z-d/2-.04;
  for(let i=0;i<11;i++){
   const xx=x+(random(i*43+z)-.5)*w*.88, yy=.27+random(i*17+x)*h*.77;
   const r=.025+random(i*31+z)*.055;
   mesh(xx,yy,detailFront,r,r*.72,r*.37,['#7e8773','#52695e','#384c49'],0,9,surface.plant);
  }
 }
 box(x,h,z,w+.25,.22,d+.25,[pal[2],pal[1],pal[2]]);
 if(cam.z<z-d/2&&z-cam.z<34){
  const marks=['PRESSURE WORKS','WARDEN STATION','FILTER BANK'];
  marker(x,Math.min(h-.42,2.95),z-d/2-.034,w*.67,.38,marks[type]);
 }
 if(type===1){
  for(let i=0;i<4;i++)tower(x+(i-1.5)*.91,h+.22,z,.23,.7+i*.16,['#59667a','#353e52'],9);
 }else if(type===0){
  box(x,h+.22,z,w*.66,.93,d*.72,[pal[1],pal[0],pal[2]]);
  branch([x,h+.75,z],[x,h+2,z],.085,.042,'#425c72',8);
 }else{
  for(const side of [-1,1])box(x+side*w*.33,h+.22,z,.49,.8,d*.86,[pal[2],pal[1],pal[0]]);
 }
 const sign=x>0?-1:1,ex=x+sign*(w/2+.011);
 const hardware=['#5f625e','#55544c','#777263'], inset=['#253336','#292f31','#575b51'];
 box(ex+sign*.026,.28,z,.092,1.72,1.42,inset);
 for(const side of [-1,1]){
  box(ex+sign*.10,.27,z+side*.77,.23,1.94,.16,hardware);
  box(ex+sign*.09,.29,z+side*.46,.105,1.67,.042,['#413d38','#737365','#938572']);
 }
 box(ex+sign*.12,2.18,z,.26,.18,1.79,hardware);
 box(ex+sign*.15,.22,z,.28,.13,1.64,hardware);
 if(z-cam.z<32){
  mesh(ex+sign*.22,1.12,z+.19,.045,.068,.07,['#ae8557','#d6ae6e'],0,11,surface.metal);
  for(let i=0;i<3;i++){
   const zz=z+(i-1)*d*.3;
   box(ex+sign*.046,2.38,zz,.11,.43,.70,['#76615e','#ad815f','#796b70']);
   box(ex+sign*.08,2.37,zz,.09,.08,.77,hardware);
  }
  const front=z-d/2-.022, pipeX=x+w*.43;
  if(cam.z<front){
   branch([pipeX,.34,front-.079],[pipeX,h*.87,front-.079],.073,.073,'#61554c',10);
   for(let y=.8;y<h*.86;y+=.9)box(pipeX,y,front-.079,.21,.076,.19,hardware);
   for(const offset of [-.30,.3])box(x+offset*w,Math.min(1.38,h*.3),front-.014,.54,.29,.06,inset);
  }
 }

}
// Reserve combat indicators before laying out nearby names.
const hudRects=[];
function reserveHud(x,y,w,h){
 hudRects.push(x,y,w,h);
}
function label(x,y,z,caption){
 caption=localize(caption);
 const [xx,yy,depth]=toView(x,y,z);
 if(depth<.4||depth>32)return;
 const px=width/2+xx*focal/depth;let py=height*.49-yy*focal/depth;
 if(px<12||px>width-12||py<12||py>height-12)return;
 ctx.font='700 '+Math.max(9,Math.min(17,200/depth,height*.023))+'px "Cormorant Garamond",Georgia,serif';
 ctx.textAlign='center';ctx.textBaseline='middle';
 const w=ctx.measureText(caption).width;
 const original=py;
 for(let attempt=0;attempt<4;attempt++){
  let ceiling=py;
  for(let i=0;i<hudRects.length;i+=4){
   const left=hudRects[i],top=hudRects[i+1];
   if(px+w/2+9>left&&px-w/2-9<left+hudRects[i+2]&&py+13>top&&py-12<top+hudRects[i+3])
    ceiling=Math.min(ceiling,top-13);
  }
  if(ceiling===py)break;
  if(ceiling<14||original-ceiling>64)return;
  py=ceiling;
 }
 reserveHud(px-w/2-7,py-10,w+14,21);
 ctx.fillStyle='#0c1928db';ctx.fillRect(px-w/2-7,py-10,w+14,21);
 ctx.fillStyle='#fbdfaa';ctx.fillText(caption,px,py);
}
function drawNpc(npc){
 if(!attends(npc.x,npc.y,npc.z,1.3,objective?.name===npc.name&&!choir?90:36))return;
 const {x,z,kind}=npc, base=npc.y-.68,bob=Math.sin(time*2.7+z)*.055;
 const pose=kind==='shrimp'?.26:-.44,sa=Math.sin(pose),ca=Math.cos(pose);
 const at=(side,up,fwd)=>[x+side*ca+fwd*sa,base+up+bob,z-side*sa+fwd*ca];
 const skin=kind==='shrimp'?['#c98e83','#a46175','#88526e']:['#c39774','#a16e58','#875759'];
 if(kind==='shrimp'){
  for(let i=0;i<6;i++){
   const t=i/5,up=.35+Math.sin(t*1.35)*.59,fwd=.25-t*.58;
   mesh(...at(0,up,fwd),.16+t*.105,.126+t*.08,.14+t*.08,skin,pose,18);
   if(i>1)for(const side of [-1,1]){
    branch(at(side*.12,up-.07,fwd),at(side*(.21+t*.12),up-.26,fwd-.07),.022,.006,'#986b79',7,surface.skin);
   }
  }
  for(const side of [-1,1]){
   flipper(at,[0,.36,.25],t=>[side*.19*t,-t*.04,t*.16],1,.076,.022,'#b67e80');
   const elbow=at(side*.27,1.12,-.63),tip=at(side*.41,1.1+Math.sin(time*2+side)*.10,-.91);
   branch(at(side*.09,.99,-.48),elbow,.019,.011,'#c28690',8,surface.skin);
   branch(elbow,tip,.011,.003,'#c28690',8,surface.skin);
  }
  mesh(...at(-.09,.82,-.24),.11,.079,.13,['#575b5e','#303637'],pose,13,surface.metal);
 }else{
  mesh(...at(0,.64,0),.55,.29,.39,skin,pose,22);
  mesh(...at(0,.74,-.08),.47,.24,.31,['#b68c76','#8d665a','#754f50'],pose,20);
  for(const side of [-1,1]){
   const w=Math.sin(time*3+side)*.05;
   for(let i=0;i<4;i++){
    const zz=(i-1.6)*.18,outer=at(side*.60,.46+w,zz*1.25);
    branch(at(side*.36,.59,zz),outer,.076,.046,skin[1],9,surface.skin);
    branch(outer,at(side*(.75+i*.034),.095,zz*1.45),.048,.013,skin[2],8,surface.skin);
   }
   branch(at(side*.34,.57,-.19),at(side*.60,.65,-.45),.077,.106,skin[1],11,surface.skin);
   mesh(...at(side*.68,.66,-.48),.191,.125,.211,skin,pose,18);
   for(const tip of [-1,1])branch(at(side*.69+tip*.068,.66,-.56),at(side*.73+tip*.12,.69,-.74),.063,.014,skin[0],9,surface.skin);
  }
  mesh(...at(0,.89,.06),.255,.13,.29,['#787668','#524b49','#423c39'],pose,17,surface.metal);
 }
 for(const side of [-1,1]){
  const y=kind==='shrimp'?1.0:.87, z0=kind==='shrimp'?-.51:-.24;
  branch(at(side*.08,y,z0),at(side*.18,y+.19,z0-.07),.036,.025,skin[0],8,surface.skin);
  mesh(...at(side*.18,y+.196,z0-.075),.051,.055,.05,['#f6e1ba','#a96962'],pose,13);
  mesh(...at(side*.19,y+.196,z0-.115),.022,.026,.023,['#222935'],pose,10);
 }
 // The person you are sent to find carries a small warm lantern, so they stand out against dark water.
 if(objective?.name===npc.name&&!choir){
  const pulse=preferences.motion?1:.85+.15*Math.sin(time*2.4);
  // The lantern grows with distance (to about a metre across) so it stays visible from far off.
  const far=Math.min(8,Math.max(1,Math.hypot(x-cam.x,npc.y-cam.y,z-cam.z)/10));
  branch(at(0,1.05,0),at(0,1.42,0),.012*far,.012*far,'#8d744d',5,surface.metal);
  mesh(...at(0,1.52+.05*far,0),.09*far*pulse,.11*far*pulse,.09*far*pulse,['#ffffff','#ffe08a','#ffb24d'],pose,10,surface.light);
 }
}
function streetFixtures(){
 for(const {x,z,w,d,y,h,kind} of structures){
  if(!attends(x,y+h/2,z,Math.max(w,d,h)+2))continue;
  if(Math.hypot(x-cam.x,z-cam.z)>60){
   if(attends(x,y+h/2,z,w*.55,drawDistance)){
    box(x,y,z,w,h,d,['#594c43','#443e39','#77665a']);
   }
   continue;
  }
  if(kind==='pipe'){
   branch([x-w/2,y+h/2,z],[x+w/2,y+h/2,z],h*.52,h*.52,'#674b42',16,surface.pipe);
   for(let j=0;j<7;j++){
    const xx=x+w*(j/7-.43);
    branch([xx-.07,y+h/2,z],[xx+.07,y+h/2,z],h*.58,h*.58,'#443933',16,surface.pipe);
   }
  }else{
   for(const side of [-1,1]){
    const xx=x+side*w*.38,ground=bottomAt(xx,z);
    box(xx,ground,z,.25,Math.max(.15,y-ground),.25,['#526568','#34454a','#7f8980']);
   }
   box(x,y,z,w,h,d,['#695248','#4e4541','#876b55']);
   for(let j=0;j<9;j++)box(x+(j-4)*.43,y+h,z,.035,.01,d,['#2d292a','#2d292a','#362b27']);
  }
 }
 for(let z=Math.max(6,Math.floor((cam.z-53)/7)*7+6);z<Math.min(503,cam.z+52);z+=7){
  if(!attends(0,.6,z,3.3,45))continue;
  for(const side of [-1,1])lantern(side*2.38,0,z,.76,true);
 }
 for(let z=Math.max(10,Math.floor((cam.z-65)/8)*8+2);z<Math.min(502,cam.z+65);z+=8){
  if(z>=64&&z<=81||!attends(0,2,z,7,56))continue;
  if(!renderer)branch([-5.8,4.05,z],[5.8,4.05,z],.15,.15,'#596677',9);
  else if(attends(0,4,z,6,56)){
   for(const side of [-1,1]){
    branch([side*5.8,3.55,z],[side*4.86,4.51,z],.115,.077,'#926d40',7);
    branch([side*6.02,4.51,z],[side*4.12,4.51,z],.13,.098,'#476369',8);
    branch([side*4.2,4.51,z],[side*4.2,4.14,z],.033,.042,'#ad8452',6);
    mesh(side*4.2,4.06,z,.098,.165,.098,['#faeabb','#efa74c'],0,12,surface.light);
   }
  }
  for(const sign of [-1,1]){
   box(sign*5.8,0,z,.31,4.08,.31,['#4a5266','#303c52','#536478']);
   box(sign*5.8,0,z,.68,.26,.68,['#4a5266','#35445a','#727582']);
  }
 }
 if(attends(0,1,58,16,43))for(let z=48;z<69;z+=1.3){
  for(const side of [-1,1]){
   box(side*9.2,0,z,.17,1.1,.19,['#4d6574','#3a4e62','#687c89']);
   box(side*9.2,.89,z+.63,.142,.112,1.3,['#506674','#455a70','#71828c']);
  }
 }
 if(!gateOpen&&attends(0,4,barricade.z,21,drawDistance)){
  for(let x=-21;x<=21;x+=1.5){
   box(x,-3.3,barricade.z,1.46,14.4,.66,['#575363','#383e52','#78696f']);
   box(x,2.42,barricade.z-.35,1.37,.24,.1,['#ae805e','#815f59','#b39b6c']);
  }
  marker(0,3.8,barricade.z-.37,4.7,.66,'LOCKDOWN / PRESSURE BULKHEAD','#f18968');
  lantern(0,3.1,barricade.z-.52,.81,false);
 }
}
function campaignPanel(item,done,style,labelText){
 const {x,y,z}=item,tint=style==='arc'?'#75c2cf':style==='breaker'?'#d97556':'#d5a56d';
 if(!attends(x,y,z,1.8,53))return;
 const steel=['#484b49','#272a2a','#61635b'];
 const foot=bottomAt(x,z);
 if(y-foot>1&&!item.offstation)box(x,foot,z,.24,Math.max(.15,y-foot),.29,steel);
 box(x,y-.59,z,1.43,1.03,.82,steel);
 box(x,y-.38,z-.43,1.23,.59,.049,['#161d1d','#272b29','#39413d']);
 for(const sx of [-1,1]){
  box(x+sx*.65,y-.57,z-.46,.073,.96,.045,steel);
  mesh(x+sx*.47,y+.09,z-.46,.071,.071,.066,[done?'#a1f2c1':tint],0,9);
 }
 if(style==='breaker'){
  for(let j=0;j<5;j++)box(x+(j-2)*.19,y-.49,z-.478,.075,.68,.054,[tint,'#322623','#ab5e42']);
 }else if(style==='arc'){
  for(let j=0;j<4;j++)mesh(x+(j-1.5)*.24,y-.13,z-.49,.092,.146,.043,[done?'#7fe3bc':'#76bccc','#446e74'],0,10);
 }else{
  box(x,y-.18,z-.49,.64,.22,.036,[done?'#387c65':'#405755','#243c3b','#536a5a']);
  for(let j=0;j<5;j++)box(x+(j-2)*.16,y-.34,z-.488,.066,.048,.036,[tint,'#705240','#80604c']);
 }
 marker(x,y+.51,z-.48,1.85,.29,labelText,done?'#9aeac1':tint);
}
function serviceRoom(c,offset,sign,name){
 const z=c.start+offset,x=sign*9;
 if(!attends(x,2.4,z,6,56))return;
 const metal=['#454440','#333635','#5b554a'],edge=['#665c4d','#403a38','#8e7560'];
 box(x,.02,z,5.25,.13,7.8,edge);
 box(x,4.0,z,5.4,.28,7.7,metal);
 for(const side of [-1,1]){
  const xx=x+side*2.59;
  for(let i=0;i<4;i++)box(xx,0,z+(i-1.5)*2.5,.20,4.07,.23,metal);
  box(xx,1.06,z,.13,.12,7.7,edge);
  box(xx,3.55,z,.15,.13,7.7,edge);
 }
 for(let i=0;i<5;i++){
  const xx=x+(i-2)*.93;
  box(xx,.43,z+3.69,.67,2.7,.16,['#393938','#2e3533','#58554b']);
  box(xx,.92,z+3.57,.54,.076,.09,edge);
  box(xx,2.0,z+3.57,.54,.053,.09,edge);
 }
 marker(x,2.94,z-3.85,3.5,.39,name);
 for(let i=0;i<3;i++){
  const xx=x+1.4,z1=z+(i-1)*1.62;
  box(xx,.44,z1,1.46,.11,.73,['#54493f','#393638','#695849']);
  for(const foot of [-1,1])box(xx+foot*.61,.02,z1,.09,.43,.65,metal);
 }
 const tankX=x-1.42;
 for(let i=0;i<2;i++){
  const zz=z+(i-.5)*1.49;
  tower(tankX,0,zz,.42,2.25,['#52594f','#3d4942','#343a36'],10,1.01);
  mesh(tankX,2.22,zz,.43,.24,.43,['#6d7565','#4e5950'],0,13);
  for(const y of [.34,1.82])tower(tankX,y,zz,.44,.075,['#857167','#524b44'],10,1.00);
 }
 lantern(x,3.81,z,.59,c.index%2===0);
}
function sectorMachinery(c){
 const z=c.start+32,x=c.index%2?-8:8;
 if(!attends(x,2.6,z,6.6,41))return;
 const steel=['#4b4a43','#323739','#64564a'], seam=['#756352','#574a42','#8d755c'];
 if(c.index===0){
  for(const off of [-2,2]){
   tower(x+off,0,z,1.08,4.35,['#525651','#3c4240','#383e3c'],14,1.02);
   mesh(x+off,4.36,z,1.1,.38,1.1,['#677167','#4d5b54'],0,15);
   for(const y of [.35,1.7,3.8])tower(x+off,y,z,1.15,.11,['#796656','#55514a'],12);
   branch([x+off,4.46,z],[x+off,5.75,z],.35,.35,'#594e41',12);
  }
  branch([x-2,5.74,z],[x+2,5.74,z],.35,.35,'#655347',12);
 }else if(c.index===1){
  for(let i=0;i<5;i++){
   const off=i-2;
   box(x+off*1.12,0,z,1.03,3.9,1.5,steel);
   box(x+off*1.12,1.8,z-.76,.77,.71,.043,['#51635a','#303c39','#596b5f']);
   mesh(x+off*1.12,3.58,z-.79,.045,.045,.036,['#d18858'],0,8);
  }
 }else if(c.index===2){
  for(const side of [-1,1]){
   const xx=x+side*2;
   box(xx,0,z,.26,7.35,.29,steel);
   box(xx,6.72,z,.46,.24,1.12,seam);
   for(let i=0;i<5;i++)tower(xx,4.7+i*.32,z,.29,.12,['#52747a','#6e7d79'],9);
  }
  for(let i=0;i<4;i++){
   const h=7.15-i*.17;
   branch([x-2.7,h,z-i*.32],[x+2.7,h-.41,z+i*.32],.042,.042,'#947d63',8);
  }
 }else if(c.index===3){
  for(let i=0;i<5;i++){
   const zz=z+(i-2)*1.61;
   box(x,0,zz,3.3,1.48,1.52,steel);
   box(x,1.48,zz,3.35,.18,1.55,seam);
   for(const side of [-1,1])mesh(x+side*1.13,.14,zz-.69,.23,.22,.11,['#403c38','#2b2c2d'],0,10);
  }
  for(const side of [-1,1])box(x+side*1.1,.047,z, .11,.11,10,seam);
  marker(x,2.23,z-4.1,3.1,.39,'FREIGHT 07 / EVAC');
 }else{
  for(let i=0;i<5;i++){
   const xx=x+(i-2)*.75;
   box(xx,0,z,.63,4.4,1.90,steel);
   for(let y=.4;y<4.2;y+=.38){
    box(xx,y,z-.98,.53,.067,.036,seam);
    mesh(xx-.18,y+.12,z-1.0,.045,.034,.027,[Math.sin(time+i+y)>.35?'#dea76d':'#52756a'],0,7);
   }
  }
  marker(x,4.71,z-1.08,3.8,.47,'DIRECTORATE RECORDS');
 }
}
// Three-dimensional silhouettes remain legible on a reverse or vertical approach.
function buoyStation(item,kind,done,index){
 const {x,y,z}=item;
 if(!attends(x,y,z,8,105))return;
 const dist=Math.hypot(x-cam.x,y-cam.y,z-cam.z),full=dist<38;
 const enamel=['#2a555e','#18313f','#507781'],brass=['#bb864b','#654b37','#efc17d'];
 const glow=done?'#62a89f':['#ffbc63','#a0f6da','#b1caff','#ffa18d','#c1efff'][index];
 const n=kind==='comms'?8:kind==='seal'?6:4,rad=kind==='comms'?4.3:kind==='seal'?3.8:2.9;
 const foot=bottomAt(x,z);
 tower(x,y-1.42,z,rad,.32,enamel,full?16:8);
 tower(x,y-1.14,z,rad*.96,.09,brass,full?16:8);
 tower(x,y-2.28,z,rad*.63,.86,enamel,8);
 for(let j=0;j<n;j++){
  const a=TAU*(j+.5)/n+index*.17,dx=Math.sin(a),dz=Math.cos(a);
  const u=x+rad*.87*dx,v=z+rad*.87*dz;
  const h=kind==='seal'?3.8:kind==='comms'?2.9:1.55;
  if(j%2===0&&foot<y-2.4)branch([u,Math.min(foot,bottomAt(u,v))-.3,v],[u,y-1.23,v],.082,.054,'#4e7476',5);
  tower(u,y-1.1,v,.15,h,enamel,6);
  if(full)tower(u,y+h-1.28,v,.21,.23,brass,6);
  mesh(u,y+h-.9,v,.13,.28,.13,[glow,glow],0,6,surface.light);
  if(full&&kind==='comms')branch([u,y+h-1,v],[x+dx*2.7,y+3.45,z+dz*2.7],.115,.06,'#bf965f',5);
 }
 // Give each worksite a different outline even when viewed end-on.
 if(full&&renderer){
  const pipe='#93754e',a=index*1.17+.54,s=Math.sin(a),c=Math.cos(a);
  const at=(u,h,v)=>[x+c*u+s*v,y+h,z-s*u+c*v];
  if(kind==='use'){
   for(const side of [-1,1]){
    const [u,h,v]=at(side*2.35,-2.35,0);
    tower(u,h,v,.69,3.8,enamel,12);
    for(const dy of [.2,2.1,3.55])tower(u,h+dy,v,.74,.12,brass,12);
    mesh(u,h+3.8,v,.69,.38,.69,enamel,0,10,surface.metal);
    branch(at(side*2.35,-1.7,0),at(side*4,-3.3,0),.32,.24,pipe,8);
    branch(at(side*4,-3.3,0),at(side*4.3,Math.max(-12,foot-y),0),.25,.25,pipe,8);
   }
  }else if(kind==='arc'||kind==='comms'){
   for(const side of [-1,1]){
    const h=kind==='arc'?6:4.7;
    branch(at(side*2.6,-1,0),at(side*3.1,h,0),.19,.06,pipe,7);
    for(let i=0;i<4;i++)tower(...at(side*(3.08-.04*i),h-.6*i,0),.52-.07*i,.14,i%2?brass:enamel,10);
    mesh(...at(side*3.1,h+.25,0),.14,.36,.14,[glow],0,8,surface.light);
   }
  }else if(kind==='breaker'||kind==='seal'){
   for(const side of [-1,1])for(let i=0;i<10;i++){
    const rib=t=>at(3.55*Math.cos(t),3.55*Math.sin(t)-1,side*1.32);
    branch(rib(i*Math.PI/10),rib((i+1)*Math.PI/10),.16,.16,i%2?pipe:'#38606b',6);
    if(i%2===0)branch(rib(i*Math.PI/10),at(3.55*Math.cos(i*Math.PI/10),3.55*Math.sin(i*Math.PI/10)-1,0),.064,.064,pipe,5);
   }
  }
 }
 if(kind==='comms'||kind==='seal'){
  const r=kind==='comms'?2.75:rad*.89,level=y+(kind==='comms'?3.45:2.75);
  const pt=(a,d)=>[x+d*Math.cos(a),level,z+d*Math.sin(a)];
  for(let k=0;k<24;k++){
   const a=TAU*k/24,b=a+.24;
   polygon([pt(a,r),pt(b,r),pt(b,r+.25),pt(a,r+.25)],k%3?'#ac8351':glow,null,null,k%3?surface.metal:surface.light);
  }
 }
 if(!done){
  const phase=preferences.motion?.45:.5+.5*Math.sin(time*2.5+x);
  mesh(x,y+3.75,z,.23,.4+phase*.18,.23,[glow,glow],0,8,surface.light);
 }
}
function drawCampaign(){
 const zones=['SHIFT LOCKERS','MEDICAL / BUNKS','CABLE CREW','FREIGHT OFFICE','RECORDS'];
 for(const c of chapters){
  if(Math.abs(cam.x)<drawDistance+24&&c.end>cam.z-drawDistance&&c.start<cam.z+drawDistance){
  sectorMachinery(c);
  serviceRoom(c,20,c.index%2?1:-1,zones[c.index]);
  serviceRoom(c,48,c.index%2?-1:1,c.index===1?'RESIDENTIAL BLOCK':'SERVICE ANNEX');
  }
  const state=progress[c.index];
  buoyStation(c.briefing,'comms',state.briefed,c.index);
  buoyStation(c.seal,'seal',state.over,c.index);
  campaignPanel(c.briefing,state.briefed,'use','SECTOR COMMS');
  campaignPanel(c.seal,state.over,'use','AIRLOCK CONTROL');
  if(state.briefed&&!state.rescued&&!escort){
   buoyStation(c.rescue,'rescue',false,c.index);
   campaignPanel(c.rescue,false,'use','CIVILIAN HOLD');
   if(attends(c.rescue.x,c.rescue.y,c.rescue.z,2.2,38)){
    const pos=c.rescue;
    for(const side of [-1,1])box(pos.x+side*.88,pos.y-.75,pos.z, .19,1.66,1.38,['#6d5947','#453e39','#766250']);
    for(let i=0;i<6;i++)box(pos.x+(i-2.5)*.24,pos.y-.57,pos.z-.53,.043,1.35,.052,['#7b695a','#4c4540','#82715f']);
    const blink=.20+.05*Math.sin(time*5);
    mesh(pos.x,pos.y+1.04,pos.z,blink,blink,.13,['#ffc294','#ed7555','#6a3b43'],0,10);
   }
  }
  for(const task of c.tasks){
   buoyStation(task,task.power,state.done.includes(task.id),c.index);
   campaignPanel(task,state.done.includes(task.id),task.power,task.power==='arc'?'LIVE RELAY':task.power==='breaker'?'PRESSURE LOCK':'SERVICE PANEL');
  }

 }
}
function drawAnnexes(){
 const steel=['#383e40','#292e31','#56544d'],worn=['#5f554b','#423e3d','#757060'];
 for(const a of annexes){
  if(!attends(a.x,-1,a.z,Math.max(a.w,a.d)*.57,drawDistance))continue;
  if(a.z-cam.z>55){
   const face=['#383e40','#292e31','#56544d'];
   const outer=a.x+(a.x>0?1:-1)*a.w*.5;
   box(outer,a.foot,a.z,.34,2.88-a.foot,a.d,face);
   box(a.x,a.foot,a.z+a.d*.5,a.w,2.8-a.foot,.29,face);
   continue;
  }
  const step=annexProgress[annexes.indexOf(a)].step;
  const edge=a.x+(a.x>0?-1:1)*a.w*.5, entryZ=a.connector.z;
  for(const z of [a.z-a.d*.5,a.z+a.d*.5]){
   if(within(p.x,p.z,a)&&cam.z<z&&z<p.z)continue;
   box(a.x,a.foot,z,a.w,2.8-a.foot,.29,steel);
   box(a.x,2.58,z,a.w,.19,.53,worn);
  }
  const outer=a.x+(a.x>0?1:-1)*a.w*.5;
  box(outer,a.foot,a.z,.34,2.88-a.foot,a.d,steel);
  for(let z=a.z-a.d*.5+3;z<a.z+a.d*.5-1;z+=5){
   box(outer+(a.x>0?-.3:.3),a.foot,z,.76,3.8-a.foot,.48,worn);
   if(attends(a.x,2.55,z,a.w*.5,36))branch([edge,2.55,z],[outer,2.55,z],.085,.085,'#655d55',8);
  }
  for(const side of [-1,1]){
   box(edge,a.foot,entryZ+side*4.05,.42,4.1-a.foot,.55,worn);
   lantern(edge,2.84,entryZ+side*3.92,.76,true);
  }
  marker(edge,3.65,entryZ-1.6,3.6,.41,a.short);
  if(a.kind==='station'){
   for(const side of [-1,1]){
    const x=a.x+side*.88;
    box(x,a.foot+.17,a.z,.12,.17,a.d-2,worn);
   }
   for(let z=a.z-a.d*.5+1.6;z<a.z+a.d*.5;z+=1.35)box(a.x,a.foot+.04,z,2.8,.12,.23,steel);
   for(const offset of [-6.0,1.3]){
    const z=a.z+offset,x=a.x-2.7;
    box(x,a.foot+.44,z,2.63,2.66,6.6,['#494743','#3a403f','#686156']);
    box(x,a.foot+3.1,z,2.87,.36,6.82,worn);
    for(let j=0;j<7;j++){
     const zz=z+(j-3)*.89;
     box(x,a.foot+3.46,zz,2.58,.045,.066,['#524b43','#554943','#8d7964']);
     if(j%2===0)box(x+.28,a.foot+3.46,zz,.92,.16,.42,['#504b46','#453f3a','#69665b']);
    }
    for(const side of [-1,1]){
     box(x+side*.87,a.foot+.76,z-3.32,.56,.18,.13,worn);
     mesh(x+side*.89,a.foot+1.23,z-3.33,.121,.078,.073,[side<0?'#874b45':'#b48164','#4d3e37'],0,9);
    }
    for(let i=0;i<4;i++){
     const zz=z+(i-1.5)*1.44;
     box(x+1.32,a.foot+2.01,zz,.07,.61,.90,['#526866','#324546','#61736d']);
     box(x+1.36,a.foot+1.14,zz,.043,.071,1.1,['#ae7757','#6b4c42','#a28268']);
    }
   }
   marker(a.x-2.7,a.foot+2.9,a.z-9.35,2.2,.35,'LINE 04');
   for(let i=0;i<3;i++){
    const x=a.x-6+i*2.1,z=a.z+10;
    box(x,a.foot+.62,z,1.65,.18,.55,worn);
    for(const side of [-1,1])box(x+side*.59,a.foot,z,.10,.62,.44,steel);
   }
  }else if(a.kind==='intake'){
   for(const x of [a.x-8,a.x+5]){
    const z=a.z+x%8,r=1.48;
    branch([x,a.foot,z],[x,1.5,z],r,r,'#514f45',16);
    for(const y of [a.foot+.5,a.foot+3.5,-1.7])tower(x,y,z,r+.12,.18,['#776952','#56584f'],14);
    branch([x,-1.7,z],[x,-1.7,z+5.2],.54,.48,'#6e5948',13);
   }
   for(let i=0;i<4;i++)box(a.x-5,a.foot+.12,a.z+(i-1.5)*6.8,19,.17,.12,worn);
  }else{
   const z=a.z+1,x=a.x-.7,y=a.foot+2.35;
   mesh(x,y,z,1.79,1.48,6.8,['#77746b','#4a5656','#333c40'],0,24);
   for(const side of [-1,1]){
    branch([x+side*1.93,y,z-4.3],[x+side*1.95,y,z+3.5],.43,.34,'#5d655e',14);
    mesh(x+side*1.96,y,z-4.4,.43,.43,.65,['#586e71','#343f43'],0,15);
   }
   mesh(x,y+1.39,z-1.7,.69,.31,.89,['#789590','#486e6d','#2d4d52'],0,16);
   marker(x,y+.22,z-6.57,2.15,.42,'EVAC / H-08',step===3?'#a2efca':'#d28461');
  }
  campaignPanel(a.entry,step>0,'use','SURVEY BEACON');
  for(let i=0;i<a.tasks.length;i++){
   const t=a.tasks[i];
   campaignPanel(t,step>i+1,t.suit??'use',i===0?'STATION RECORD':'SERVICE LOCK');
   if(step===i+1&&attends(t.x,t.y,t.z,.9,34)){
    const radius=.12+.035*Math.sin(time*4);
    mesh(t.x,t.y+.81,t.z,radius,radius,.1,['#ffc697','#d17f52'],0,9);
   }
  }
  for(const z of [a.z-6,a.z+9])for(const x of [a.x-8,a.x+8])lantern(x,a.foot,z,1.12,true);
 }
 for(const wall of annexWalls)if(attends(wall.x,wall.y+wall.h*.5,wall.z,Math.max(wall.w,wall.d),39)){
  if(Math.abs(wall.x-p.x)<wall.w*.5+.42&&wall.z-wall.d*.5<p.z&&wall.z+wall.d*.5>cam.z&&p.y>wall.y+wall.h-.10)continue;
  box(wall.x,wall.y,wall.z,wall.w,wall.h,wall.d,steel);
  box(wall.x,wall.y+wall.h-.26,wall.z,wall.w+.08,.18,wall.d+.08,worn);
 }
}
// Keep a padded relief chart as Sola swims. Only markers move every frame.
let reliefChart;
function drawReliefChart(ink,scale){
 const stride=2,spanX=80,spanZ=58;
 const cx=Math.floor(p.x/16)*16+8,cz=Math.floor(p.z/16)*16+8;
 if(!reliefChart||reliefChart.seed!==worldSeed||reliefChart.cx!==cx||reliefChart.cz!==cz){
  const sheet=reliefChart?.sheet??document.createElement('canvas');
  sheet.width=Math.ceil(2*spanX*scale);sheet.height=Math.ceil(2*spanZ*scale);
  const pen=sheet.getContext('2d'),columns=2*spanX/stride+1,rows=2*spanZ/stride+1;
  const heights=new Float32Array(columns*rows),cell=stride*scale;
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)
   heights[j*columns+i]=bottomAt(cx-spanX+i*stride,cz+spanZ-j*stride);
  const contours=new Path2D();
  for(let j=0;j<rows-1;j++)for(let i=0;i<columns-1;i++){
   const k=j*columns+i,h=[heights[k],heights[k+1],heights[k+1+columns],heights[k+columns]];
   const average=(h[0]+h[1]+h[2]+h[3])/4,light=Math.max(0,Math.min(1,(average+50)/75));
   const shade=Math.max(-10,Math.min(10,h[1]-h[3]));
   pen.fillStyle='rgb('+[14+32*light+shade,32+57*light+shade,43+40*light+shade].map(Math.round).join(',')+')';
   pen.fillRect(i*cell,j*cell,cell+1,cell+1);
   const lo=Math.min(...h),hi=Math.max(...h);
   // Five world units between contours represent 25 metres of vertical relief.
   for(let level=Math.floor(lo/5)*5+5;level<=hi;level+=5){
    const hits=[];
    for(let edge=0;edge<4;edge++){
     const next=(edge+1)%4;
     if((h[edge]<level)===(h[next]<level))continue;
     const t=(level-h[edge])/(h[next]-h[edge]);
     const x=edge===0?t:edge===1?1:edge===2?1-t:0;
     const y=edge===0?0:edge===1?t:edge===2?1:1-t;
     hits.push([(i+x)*cell,(j+y)*cell]);
    }
    if(hits.length===4&&(average<level)===(h[0]<level))hits.push(hits.shift());
    for(let n=0;n+1<hits.length;n+=2){contours.moveTo(...hits[n]);contours.lineTo(...hits[n+1]);}
   }
  }
  pen.strokeStyle='#95ccc185';pen.lineWidth=.85;pen.stroke(contours);
  reliefChart={sheet,cx,cz,seed:worldSeed};
 }
 ink.drawImage(reliefChart.sheet,150+(cx-spanX-p.x)*scale,101-(cz+spanZ-p.z)*scale);
}
function surveyObjective(ink,dx,dy,heightDelta){
 const factor=Math.min(1,138/(Math.abs(dx)||1),86/(Math.abs(dy)||1));
 const x=150+dx*factor,y=101+dy*factor;
 ink.save();ink.translate(x,y);ink.fillStyle='#a3e6dc';ink.strokeStyle='#10282b';ink.lineWidth=2;
 ink.beginPath();
 if(factor<1){
  ink.rotate(Math.atan2(dy,dx));ink.moveTo(6,0);ink.lineTo(-4,-4);ink.lineTo(-2,0);ink.lineTo(-4,4);
 }else{ink.moveTo(0,-5);ink.lineTo(5,0);ink.lineTo(0,5);ink.lineTo(-5,0);}
 ink.closePath();ink.stroke();ink.fill();ink.restore();
 if(Math.abs(heightDelta)<2)return;
 const label=(heightDelta>0?'↑ ':'↓ ')+Math.round(Math.abs(heightDelta)*metersPerUnit)+' m';
 ink.font='bold 11px "Cormorant Garamond",Georgia,serif';
 const w=ink.measureText(label).width+8,left=Math.max(2,Math.min(298-w,x+8)),top=y>176?y-20:y+7;
 ink.fillStyle='#0c191fe6';ink.fillRect(left,top,w,15);
 ink.fillStyle='#baf7e6';ink.fillText(label,left+4,top+11);
}
// ---- v108 Sector chart: a vellum survey of the whole voyage with fog of war ----
// Visited ground is stored as one bit per 16-unit cell (80 m). `chartFog` is saved as hex
// in `data.chart`; saves without it load with a blank chart seeded from story progress.
const chartGrid={x0:-304,z0:-32,cell:16,w:38,h:43,reveal:3};
let chartFog=new Uint8Array(chartGrid.w*chartGrid.h),chartVersion=0,chartLast=-1,chartLayer=null,chartTone=null,chartCells=null,chartGrain=null,chartDives=new Map();
function chartIndex(x,z){
 const i=Math.floor((x-chartGrid.x0)/chartGrid.cell),j=Math.floor((z-chartGrid.z0)/chartGrid.cell);
 return i<0||j<0||i>=chartGrid.w||j>=chartGrid.h?-1:j*chartGrid.w+i;
}
function chartReveal(x,z,r=chartGrid.reveal){
 const i0=Math.floor((x-chartGrid.x0)/chartGrid.cell),j0=Math.floor((z-chartGrid.z0)/chartGrid.cell);let fresh=0;
 for(let j=j0-r;j<=j0+r;j++)for(let i=i0-r;i<=i0+r;i++){
  if(i<0||j<0||i>=chartGrid.w||j>=chartGrid.h||(i-i0)*(i-i0)+(j-j0)*(j-j0)>r*r+.5)continue;
  const k=j*chartGrid.w+i;if(!chartFog[k]){chartFog[k]=1;fresh++;}
 }
 if(fresh)chartVersion++;return fresh;
}
function chartVisit(){
 if(mode!=='play'||!p)return;
 const k=chartIndex(p.x,p.z);
 if(k<0||k===chartLast)return;
 chartLast=k;chartReveal(p.x,p.z);
}
function chartReset(){chartFog=new Uint8Array(chartGrid.w*chartGrid.h);chartVersion++;chartLast=-1;chartLayer=null;chartDives=new Map();}
function chartSave(){
 let out='';
 for(let i=0;i<chartFog.length;i+=4)out+=(chartFog[i]|chartFog[i+1]<<1|chartFog[i+2]<<2|chartFog[i+3]<<3).toString(16);
 return out;
}
function chartLoad(text){
 chartReset();
 const n=chartGrid.w*chartGrid.h;
 if(typeof text==='string'&&text.length===Math.ceil(n/4)&&/^[0-9a-f]+$/.test(text)){
  for(let i=0;i<text.length;i++){const v=parseInt(text[i],16);for(let b=0;b<4&&i*4+b<n;b++)chartFog[i*4+b]=v>>b&1;}
 }else if(typeof chapter==='number'&&chapter>=0){
  // Old save: reconstruct the ground the story has already crossed.
  chartReveal(0,20,5);
  for(let i=0;i<=Math.min(chapter,chapters.length-1);i++){
   const c=chapters[i],state=progress?.[i];if(!state)continue;
   if(i<chapter||state.over){for(const a of [c.briefing,c.rescue,c.seal,...c.tasks,{x:0,z:c.bossZ}])chartReveal(a.x,a.z,2);}
   else if(state.briefed)chartReveal(c.briefing.x,c.briefing.z,2);
  }
 }
 chartVersion++;
}
function chartColour(i){
 if(chartTone)return chartTone[i];
 const neutral=['#d9b36a','#7fd39a','#f09a52','#6f8cf0','#cfd6d8','#e0566f'];
 chartTone=sectorKits.map((k,n)=>{
  const m=Math.max(...k.tint),v=k.tint.map(t=>t/m),sat=1-Math.min(...v);
  return sat<.2?neutral[n]:'rgb('+v.map(t=>Math.round(70+185*t*t)).join(',')+')';
 });
 return chartTone[i];
}
function chartAlpha(colour,a){
 const m=/\d+/g,v=colour.startsWith('#')?[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16)):colour.match(m).map(Number);
 return 'rgba('+v[0]+','+v[1]+','+v[2]+','+a+')';
}
function chartSectorCells(){
 if(chartCells)return chartCells;
 const g=chartGrid,cells=new Int8Array(g.w*g.h),sum=sectorKits.map(()=>[0,0,0]);
 for(let j=0;j<g.h;j++)for(let i=0;i<g.w;i++){
  const x=g.x0+(i+.5)*g.cell,z=g.z0+(j+.5)*g.cell,s=sectorAt(x,z);cells[j*g.w+i]=s;
  sum[s][0]+=x;sum[s][1]+=z;sum[s][2]++;
 }
 const labels=sum.map((v,s)=>{
  // Label at the cell of that sector nearest its centroid, so odd shapes still carry the name.
  const cx=v[0]/Math.max(1,v[2]),cz=v[1]/Math.max(1,v[2]);let best=null,d=1e9;
  for(let j=0;j<g.h;j++)for(let i=0;i<g.w;i++)if(cells[j*g.w+i]===s){
   const x=g.x0+(i+.5)*g.cell,z=g.z0+(j+.5)*g.cell,e=Math.hypot(x-cx,z-cz);if(e<d){d=e;best={x,z};}
  }
  const at=best??{x:cx,z:cz};
  // Name sits mid-band of its chapter (harbour near the spawn) so labels never stack.
  return s?{x:at.x,z:(chapters[s-1].start+chapters[s-1].end)/2}:{x:0,z:8};
 });
 return chartCells={cells,labels};
}
// Map frame: world -> canvas, north up. Width 640x460, map area on the left, panel on the right.
const chartView=(()=>{
 const left=14,top=36,w=416,h=410,k=Math.min(w/(chartGrid.w*chartGrid.cell),h/(chartGrid.h*chartGrid.cell));
 const ox=left+(w-chartGrid.w*chartGrid.cell*k)/2,oz=top+(h-chartGrid.h*chartGrid.cell*k)/2;
 return {left,top,w,h,k,ox,oz,x:x=>ox+(x-chartGrid.x0)*k,z:z=>oz+(chartGrid.h*chartGrid.cell-(z-chartGrid.z0))*k};
})();
const chartSerif='"Cormorant Garamond",Georgia,serif';
function chartCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function chartGrainSheet(){
 if(chartGrain)return chartGrain;
 const c=chartCanvas(128,128),g=c.getContext('2d');let seed=7;
 const rnd=()=>(seed=(seed*1664525+1013904223)>>>0)/4294967296;
 for(let i=0;i<900;i++){g.fillStyle=rnd()<.5?'rgba(255,240,200,.07)':'rgba(0,0,0,.12)';g.fillRect(rnd()*128,rnd()*128,1+(rnd()<.2),1);}
 g.strokeStyle='rgba(255,235,190,.035)';
 for(let i=0;i<22;i++){g.beginPath();const x=rnd()*128,y=rnd()*128;g.moveTo(x,y);g.lineTo(x+rnd()*14-7,y+rnd()*14-7);g.stroke();}
 return chartGrain=c;
}
function chartBase(){
 const key=worldSeed+':'+chartVersion+':'+unlockedSector()+':'+preferences.language;
 if(chartLayer?.key===key)return chartLayer.sheet;
 const sheet=chartLayer?.sheet??chartCanvas(640,460),g=sheet.getContext('2d'),v=chartView,gr=chartGrid;
 const {cells,labels}=chartSectorCells(),cs=gr.cell*v.k;
 g.clearRect(0,0,640,460);
 // Panel plate: oxidized enamel with a brass double rule.
 const plate=g.createLinearGradient(0,0,640,460);plate.addColorStop(0,'#0d2229');plate.addColorStop(1,'#061116');
 g.fillStyle=plate;g.fillRect(0,0,640,460);
 // Vellum: dim, blank, faintly tinted by sector so regions stay legible under fog.
 g.save();g.beginPath();g.rect(v.left,v.top,v.w,v.h);g.clip();
 g.fillStyle='#3a3b31';g.fillRect(v.left,v.top,v.w,v.h);
 const tint=chartCanvas(640,460),tg=tint.getContext('2d');
 for(let j=0;j<gr.h;j++)for(let i=0;i<gr.w;i++){
  tg.fillStyle=chartColour(cells[j*gr.w+i]);
  tg.fillRect(Math.floor(v.ox+i*cs),Math.floor(v.oz+(gr.h-1-j)*cs),Math.ceil(cs)+1,Math.ceil(cs)+1);
 }
 g.globalAlpha=.14;g.drawImage(tint,0,0);g.globalAlpha=1;
 // Surveyed water: sector colour over deep sea, masked by soft discs around visited cells.
 const sea=chartCanvas(640,460),sg=sea.getContext('2d'),mask=chartCanvas(640,460),mg=mask.getContext('2d');
 const depthWash=sg.createLinearGradient(0,v.top,0,v.top+v.h);depthWash.addColorStop(0,'#0f4553');depthWash.addColorStop(1,'#0a2c3a');
 sg.fillStyle=depthWash;sg.fillRect(v.left,v.top,v.w,v.h);
 sg.globalAlpha=.4;sg.drawImage(tint,0,0);sg.globalAlpha=1;
 if('filter' in mg)mg.filter='blur('+Math.max(2,cs*.45).toFixed(1)+'px)';
 mg.fillStyle='#fff';
 for(let j=0;j<gr.h;j++)for(let i=0;i<gr.w;i++)if(chartFog[j*gr.w+i]){
  mg.beginPath();mg.arc(v.ox+(i+.5)*cs,v.oz+(gr.h-.5-j)*cs,cs*.78,0,TAU);mg.fill();
 }
 sg.globalCompositeOperation='destination-in';sg.drawImage(mask,0,0);
 g.drawImage(sea,0,0);
 g.restore();
 // Sector borders in their own colour.
 g.save();g.beginPath();g.rect(v.left,v.top,v.w,v.h);g.clip();g.lineWidth=1;
 for(let j=0;j<gr.h;j++)for(let i=0;i<gr.w;i++){
  const s=cells[j*gr.w+i],x=v.ox+i*cs,y=v.oz+(gr.h-1-j)*cs;
  g.strokeStyle=chartAlpha(chartColour(s),.5);g.beginPath();
  if(i+1<gr.w&&cells[j*gr.w+i+1]!==s){g.moveTo(x+cs,y);g.lineTo(x+cs,y+cs);}
  if(j+1<gr.h&&cells[(j+1)*gr.w+i]!==s){g.moveTo(x,y);g.lineTo(x+cs,y);}
  g.stroke();
 }
 // Graticule every 100 units (500 m).
 g.strokeStyle='rgba(233,201,136,.13)';g.lineWidth=.6;g.beginPath();
 for(let x=-300;x<=300;x+=100){g.moveTo(v.x(x),v.top);g.lineTo(v.x(x),v.top+v.h);}
 for(let z=0;z<=600;z+=100){g.moveTo(v.left,v.z(z));g.lineTo(v.left+v.w,v.z(z));}
 g.stroke();
 // City spine: the lit corridor of the Directorate, |x| < 58.
 g.setLineDash([2,4]);g.strokeStyle='rgba(233,201,136,.34)';g.beginPath();
 g.moveTo(v.x(-58),v.z(90));g.lineTo(v.x(-58),v.z(600));g.moveTo(v.x(58),v.z(90));g.lineTo(v.x(58),v.z(600));g.stroke();g.setLineDash([]);
 g.restore();
 // Grain over the vellum.
 g.save();g.globalAlpha=.9;g.fillStyle=g.createPattern(chartGrainSheet(),'repeat');g.fillRect(v.left,v.top,v.w,v.h);g.restore();
 // Sector names, brighter once their heart has been surveyed.
 g.textAlign='center';g.textBaseline='middle';
 for(let s=0;s<sectorKits.length;s++){
  const at=labels[s],seen=chartFog[chartIndex(at.x,at.z)]>0,x=v.x(at.x),y=v.z(at.z);
  g.font=(seen?'600 ':'italic ')+'11px '+chartSerif;
  const name=localize(sectorKits[s].name).toUpperCase(),w=g.measureText(name).width;
  g.fillStyle=seen?'rgba(7,17,22,.55)':'rgba(7,17,22,.25)';g.fillRect(x-w/2-4,y-8,w+8,16);
  g.fillStyle=seen?chartColour(s):chartAlpha(chartColour(s),.6);g.fillText(name,x,y-.5);
  g.font='9px '+chartSerif;g.fillStyle=seen?'rgba(233,201,136,.8)':'rgba(233,201,136,.4)';
  g.fillText(s?['I','II','III','IV','V'][s-1]:mt('Harbour','Hafen'),x,y+12);
 }
 // Brass frame, corner studs, tick labels.
 g.textAlign='left';g.textBaseline='alphabetic';
 g.strokeStyle='#b99a5b';g.lineWidth=1.5;g.strokeRect(v.left-.5,v.top-.5,v.w+1,v.h+1);
 g.strokeStyle='rgba(185,154,91,.5)';g.lineWidth=1;g.strokeRect(v.left-4.5,v.top-4.5,v.w+9,v.h+9);
 g.fillStyle='#d6b977';
 for(const [x,y] of [[v.left,v.top],[v.left+v.w,v.top],[v.left,v.top+v.h],[v.left+v.w,v.top+v.h]]){g.beginPath();g.arc(x,y,3,0,TAU);g.fill();}
 g.font='8px "Cormorant Garamond",Georgia,serif';g.fillStyle='rgba(233,201,136,.65)';g.textAlign='center';
 for(let z=0;z<=600;z+=100)g.fillText(String(z*metersPerUnit/1000)+' km',v.left+v.w-18,v.z(z)-2);
 g.textAlign='left';
 // Title cartouche.
 g.font='600 12px '+chartSerif;g.fillStyle='#e9c988';g.fillText(mt('THE LOWMARKET VOYAGE','DIE REISE VON LOWMARKET'),v.left,24);
 g.font='italic 10px '+chartSerif;g.fillStyle='rgba(233,201,136,.7)';g.fillText(mt('Survey of the six sectors, north up','Vermessung der sechs Sektoren, Norden oben'),v.left+192,24);
 chartLayer={key,sheet};return sheet;
}
function chartMark(g,shape,x,y,r,fill,stroke){
 g.beginPath();
 if(shape==='sq')g.rect(x-r,y-r,r*2,r*2);
 else if(shape==='dia'){g.moveTo(x,y-r*1.3);g.lineTo(x+r*1.1,y);g.lineTo(x,y+r*1.3);g.lineTo(x-r*1.1,y);g.closePath();}
 else if(shape==='hex'){for(let i=0;i<6;i++){const a=i*Math.PI/3;g[i?'lineTo':'moveTo'](x+Math.cos(a)*r*1.2,y+Math.sin(a)*r*1.2);}g.closePath();}
 else if(shape==='tri'){g.moveTo(x,y-r*1.2);g.lineTo(x+r*1.1,y+r*.9);g.lineTo(x-r*1.1,y+r*.9);g.closePath();}
 else g.arc(x,y,r,0,TAU);
 if(fill){g.fillStyle=fill;g.fill();}
 if(stroke){g.strokeStyle=stroke;g.lineWidth=1.4;g.stroke();}
}
function chartDepthCue(y){return y>p.y+2?'#9fb5ff':y<p.y-2?'#e2ab6c':'#b9ccc6';}
function chartBossDown(i){
 const c=chartBossRef(i);return !!progress?.[i]?.over||(!!progress?.[i]?.briefed&&c!==null&&!c.hp);
}
function chartBossRef(i){try{return bossFor(chapters[i])??null;}catch(e){return null;}}
function drawChart(map,g){
 if(map.width!==640){map.width=640;map.height=460;}
 byId('survey').classList.add('chart');
 const v=chartView,unlocked=unlockedSector(),now=performance.now()/1000;
 g.clearRect(0,0,640,460);g.drawImage(chartBase(),0,0);
 g.save();g.beginPath();g.rect(v.left,v.top,v.w,v.h);g.clip();
 // Lowmarket landmarks and offshore terminals.
 g.fillStyle='#d9b36a';
 for(const a of [refuge,barricade,exit,...npcSites])chartMark(g,'circle',v.x(a.x),v.z(a.z),1.8,'#d9b36a');
 for(const port of ports.values()){
  const a=port.sites[0],paid=oceanHistory.has(port.id+'paid');
  chartMark(g,'sq',v.x(a.x),v.z(a.z),2.4,paid?'#8fe8cf':'#0a2c3a','#8fe8cf');
 }
 // Sea logs: collected are solid, uncollected show a faint ring only in surveyed water of an open sector.
 for(const s of seaLogs()){
  const x=v.x(s.x),y=v.z(s.z);
  if(seaLogDone(s)){chartMark(g,'circle',x,y,2.6,seaLogColor[s.kind]);g.strokeStyle='#07161c';g.lineWidth=1;g.beginPath();g.moveTo(x-1.2,y);g.lineTo(x+1.2,y);g.stroke();}
  else if(seaLogOpen(s.sector)&&(seaLogRevealed.has(s.id)||near(s,60)||chartFog[chartIndex(s.x,s.z)])){
   const lit=seaLogRevealed.has(s.id)||near(s,40);
   g.strokeStyle=lit?seaLogColor[s.kind]:chartAlpha(seaLogColor[s.kind],.4);g.lineWidth=1;g.setLineDash(lit?[]:[1.5,2]);g.beginPath();g.arc(x,y,2.8,0,TAU);g.stroke();g.setLineDash([]);
  }
 }
 // Field dives seen so far this session.
 for(const c of oceanChunks.values())if(c.dive&&!chartDives.has(c.dive.id))chartDives.set(c.dive.id,{x:c.dive.x,y:c.dive.y,z:c.dive.z});
 for(const [id,d] of chartDives){
  const done=oceanHistory.has(id);chartMark(g,'tri',v.x(d.x),v.z(d.z),2.4,done?'#9bdcff':null,done?null:'#9bdcff');
 }
 // Sector sites: outposts, repairs, rescue, seal and boss arena.
 for(const c of chapters){
  const state=progress?.[c.index],shown=c.index<=unlocked,hinted=c.index===unlocked+1;
  if(!shown&&!hinted){continue;}
  const done=id=>state?.done?.includes(id);
  const sites=[['sq',c.briefing,state?.briefed,0],['hex',c.seal,state?.over,0],['circle',c.rescue,state?.rescued,0],...c.tasks.map(t=>['dia',t,done(t.id),0])];
  for(const [shape,a,ok] of sites){
   const x=v.x(a.x),y=v.z(a.z);
   if(!shown){chartMark(g,shape,x,y,2.6,null,'rgba(233,201,136,.35)');continue;}
   if(ok){chartMark(g,shape,x,y,3.2,chartColour(c.index),'#07161c');g.strokeStyle='#07161c';g.lineWidth=1.2;g.beginPath();g.moveTo(x-1.6,y);g.lineTo(x-.4,y+1.4);g.lineTo(x+1.8,y-1.5);g.stroke();}
   else chartMark(g,shape,x,y,3.2,'#081a21',chartDepthCue(a.y));
  }
  if(shown){
   const x=v.x(0),y=v.z(c.bossZ),down=chartBossDown(c.index);
   g.strokeStyle=down?'rgba(180,170,150,.55)':'#e5654f';g.lineWidth=1.4;g.beginPath();g.arc(x,y,6,0,TAU);g.moveTo(x-9,y);g.lineTo(x-3,y);g.moveTo(x+3,y);g.lineTo(x+9,y);g.moveTo(x,y-9);g.lineTo(x,y-3);g.moveTo(x,y+3);g.lineTo(x,y+9);g.stroke();
   if(down){g.beginPath();g.moveTo(x-3,y-3);g.lineTo(x+3,y+3);g.moveTo(x+3,y-3);g.lineTo(x-3,y+3);g.stroke();}
  }
 }
 // Route to the active objective.
 const tx=v.x(p.x),tz=v.z(p.z);
 if(objective&&!objective.freeSwim){
  const x=v.x(objective.x),z=v.z(objective.z);
  g.strokeStyle='#8cf5d8';g.lineWidth=1.6;g.setLineDash([5,4]);g.lineDashOffset=-now*10;g.beginPath();g.moveTo(tx,tz);g.lineTo(x,z);g.stroke();g.setLineDash([]);g.lineDashOffset=0;
  const pulse=(now*.8)%1;
  g.strokeStyle='rgba(140,245,216,'+(.9-pulse*.8)+')';g.beginPath();g.arc(x,z,5+pulse*10,0,TAU);g.stroke();
  chartMark(g,'dia',x,z,3.6,'#8cf5d8','#07161c');
 }
 if(typeof travelChart==='function')travelChart(g,v);
 // Mote and Sola.
 if(buddy){g.fillStyle='#89fff2';g.beginPath();g.arc(v.x(buddy.x),v.z(buddy.z),2,0,TAU);g.fill();}
 g.save();g.translate(tx,tz);g.rotate(viewYaw);
 g.beginPath();g.moveTo(0,-8);g.lineTo(5,6);g.lineTo(0,3);g.lineTo(-5,6);g.closePath();g.fillStyle='#f4fff9';g.fill();g.strokeStyle='#07161c';g.lineWidth=1.2;g.stroke();g.restore();
 g.strokeStyle='rgba(244,255,249,'+(.5-((now*.7)%1)*.45)+')';g.lineWidth=1;g.beginPath();g.arc(tx,tz,5+((now*.7)%1)*9,0,TAU);g.stroke();
 g.restore();
 drawChartPanel(g,now,unlocked);
 surveyKey('chart',[['◆','#8cf5d8','objective','Ziel'],['■','#d6c9a0','outpost','Posten'],['◆','#9fb5ff','repair','Reparatur'],['⬢','#d6c9a0','seal','Siegel'],['◎','#e5654f','boss','Boss'],['●','#f8cb76','sea log','Seelog'],['▲','#9bdcff','dive','Tauchgang'],['●','#89fff2','Mote','Mote'],['▲','#f4fff9','Sola','Sola']],'blue above · gold below · 500 m scale · M: close','blau höher · gold tiefer · Maßstab 500 m · M: schließen');
}
function drawChartPanel(g,now,unlocked){
 const x0=446,w=182,cx=x0+w/2;
 // Compass rose with Sola's heading tick.
 const ry=66,R=29;
 g.save();g.translate(cx,ry);
 g.strokeStyle='rgba(185,154,91,.8)';g.lineWidth=1;g.beginPath();g.arc(0,0,R,0,TAU);g.stroke();g.beginPath();g.arc(0,0,R-5,0,TAU);g.strokeStyle='rgba(185,154,91,.35)';g.stroke();
 for(let i=0;i<16;i++){const a=i*Math.PI/8,r0=R-(i%4?3:6);g.strokeStyle='rgba(185,154,91,.6)';g.beginPath();g.moveTo(Math.sin(a)*r0,-Math.cos(a)*r0);g.lineTo(Math.sin(a)*R,-Math.cos(a)*R);g.stroke();}
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,long=i%2===0?R-8:R-17;
  g.fillStyle=i===0?'#e5654f':'#d6b977';
  g.beginPath();g.moveTo(Math.sin(a)*long,-Math.cos(a)*long);g.lineTo(Math.sin(a+.28)*8,-Math.cos(a+.28)*8);g.lineTo(0,0);g.lineTo(Math.sin(a-.28)*8,-Math.cos(a-.28)*8);g.closePath();g.fill();
  g.fillStyle='rgba(7,17,22,.55)';g.beginPath();g.moveTo(0,0);g.lineTo(Math.sin(a+.28)*8,-Math.cos(a+.28)*8);g.lineTo(Math.sin(a)*long,-Math.cos(a)*long);g.closePath();g.fill();
 }
 g.fillStyle='#f3dca4';g.font='700 11px '+chartSerif;g.textAlign='center';g.textBaseline='middle';
 g.fillText(localize('N'),0,-R-9);g.fillText(localize('S'),0,R+9);g.fillText(localize('E'),R+9,0);g.fillText(localize(preferences.language==='de'?'W':'W'),-R-9,0);
 g.fillStyle='#8cf5d8';g.beginPath();g.arc(Math.sin(viewYaw)*(R+1),-Math.cos(viewYaw)*(R+1),2.4,0,TAU);g.fill();
 g.restore();
 g.textAlign='left';g.textBaseline='alphabetic';
 // Survey coverage.
 let seen=0,total=0;
 for(let j=0;j<chartGrid.h;j++)for(let i=0;i<chartGrid.w;i++){
  const x=chartGrid.x0+(i+.5)*chartGrid.cell,z=chartGrid.z0+(j+.5)*chartGrid.cell;
  if(Math.abs(x)>260||z<-16||z>610)continue;total++;if(chartFog[j*chartGrid.w+i])seen++;
 }
 g.font='10px '+chartSerif;g.fillStyle='#c9bd9a';g.textAlign='center';
 g.fillText(mt('Surveyed ','Vermessen ')+Math.round(seen/Math.max(1,total)*100)+' %',cx,121);
 g.textAlign='left';
 // Sector ledger.
 g.font='600 9px '+chartSerif;g.fillStyle='#b99a5b';g.fillText(mt('SECTOR LEDGER','SEKTORENBUCH'),x0,140);
 g.strokeStyle='rgba(185,154,91,.45)';g.beginPath();g.moveTo(x0,143.5);g.lineTo(x0+w,143.5);g.stroke();
 for(let s=0;s<sectorKits.length;s++){
  const y=148+s*24,here2=sectorAt(p.x,p.z)===s,open=!s||s-1<=unlocked;
  if(here2){g.fillStyle='rgba(233,201,136,.12)';g.fillRect(x0-2,y-2,w+4,20);g.strokeStyle='rgba(233,201,136,.6)';g.strokeRect(x0-2.5,y-2.5,w+5,21);}
  g.fillStyle=chartColour(s);g.fillRect(x0+2,y+2,5,12);
  g.font='600 10px '+chartSerif;g.fillStyle=open?'#eadfc0':'rgba(234,223,192,.5)';
  g.fillText(localize(sectorKits[s].name),x0+13,y+9);
  g.font='8px "Cormorant Garamond",Georgia,serif';g.fillStyle='rgba(233,201,136,.65)';
  if(s){
   const c=chapters[s-1],state=progress?.[s-1],pips=[...c.tasks.map(t=>state?.done?.includes(t.id)),state?.rescued,chartBossDown(s-1)];
   if(open)for(let i=0;i<pips.length;i++){
    const px=x0+13+i*9;g.strokeStyle=chartColour(s);g.lineWidth=1;
    g.beginPath();g.arc(px+3,y+16.5,2.4,0,TAU);if(pips[i]){g.fillStyle=chartColour(s);g.fill();}else g.stroke();
   }
   else g.fillText(mt('sealed','verschlossen'),x0+13,y+19);
   if(state?.over){g.fillStyle='#8cf5d8';g.fillText('✓',x0+w-10,y+10);}
  }else g.fillText(mt('city spine · harbour','Stadtachse · Hafen'),x0+13,y+19);
 }
 // Depth profile: distance north on the horizontal, depth below the surface down the page.
 const bx=x0+4,by=312,bw=w-8,bh=108,maxDepth=150;
 g.font='600 9px '+chartSerif;g.fillStyle='#b99a5b';g.fillText(mt('DEPTH PROFILE','TIEFENPROFIL'),x0,by-8);
 const water=g.createLinearGradient(0,by,0,by+bh);water.addColorStop(0,'#1c6a78');water.addColorStop(1,'#071a22');
 g.fillStyle=water;g.fillRect(bx,by,bw,bh);
 const zx=z=>bx+(z-chartGrid.z0)/(chartGrid.h*chartGrid.cell)*bw,dy=y=>by+Math.max(0,Math.min(maxDepth,seaLevel-y))/maxDepth*bh;
 for(let s=1;s<sectorKits.length;s++){const c=chapters[s-1];g.fillStyle=chartAlpha(chartColour(s),s-1<=unlocked?.18:.07);g.fillRect(zx(c.start),by,zx(c.end)-zx(c.start),bh);}
 g.strokeStyle='rgba(233,201,136,.22)';g.lineWidth=.6;g.fillStyle='rgba(233,201,136,.6)';g.font='7px "Cormorant Garamond",Georgia,serif';
 for(const m of [0,250,500,750]){const y=by+m/5/maxDepth*bh;g.beginPath();g.moveTo(bx,y);g.lineTo(bx+bw,y);g.stroke();g.fillText(m+' m',bx+2,y+(m?-1.5:8));}
 g.strokeStyle='#e6fff5';g.lineWidth=1;g.beginPath();g.moveTo(bx,by+.5);g.lineTo(bx+bw,by+.5);g.stroke();
 for(const c of chapters){
  if(c.index>unlocked+1)continue;
  const pts=[c.briefing,c.rescue,c.seal,...c.tasks];
  for(const a of pts){chartMark(g,'circle',zx(a.z),dy(a.y),1.8,c.index<=unlocked?chartColour(c.index+1):null,c.index<=unlocked?null:'rgba(233,201,136,.4)');}
 }
 for(const s of seaLogs())if(seaLogDone(s))chartMark(g,'circle',zx(s.z),dy(s.y),1.2,seaLogColor[s.kind]);
 if(objective&&!objective.freeSwim)chartMark(g,'dia',zx(objective.z),dy(objective.y),3.2,'#8cf5d8','#07161c');
 const sx=zx(p.z),sy=dy(p.y);
 g.strokeStyle='rgba(244,255,249,.5)';g.setLineDash([2,2]);g.beginPath();g.moveTo(sx,by);g.lineTo(sx,sy);g.stroke();g.setLineDash([]);
 chartMark(g,'circle',sx,sy,3,'#f4fff9','#07161c');
 g.strokeStyle='rgba(185,154,91,.8)';g.lineWidth=1;g.strokeRect(bx-.5,by-.5,bw+1,bh+1);
 g.font='9px "Cormorant Garamond",Georgia,serif';g.fillStyle='#f4fff9';g.textAlign='right';
 g.fillText(mt('Sola ','Sola ')+Math.max(0,Math.round((seaLevel-p.y)*metersPerUnit))+' m',x0+w,by+bh+14);
 if(objective&&!objective.freeSwim){const dz=Math.round((seaLevel-objective.y)*metersPerUnit);g.fillStyle='#8cf5d8';g.textAlign='left';g.fillText(mt('Target ','Ziel ')+dz+' m',x0,by+bh+14);}
 g.textAlign='left';
 // Scale bar: 500 m = 100 units.
 const sbx=chartView.left+8,sby=chartView.top+chartView.h-12,len=100*chartView.k;
 g.fillStyle='rgba(7,17,22,.7)';g.fillRect(sbx-4,sby-12,len+36,22);
 g.strokeStyle='#e9c988';g.lineWidth=1.4;g.beginPath();g.moveTo(sbx,sby);g.lineTo(sbx+len,sby);g.moveTo(sbx,sby-3);g.lineTo(sbx,sby+3);g.moveTo(sbx+len/2,sby-2);g.lineTo(sbx+len/2,sby+2);g.moveTo(sbx+len,sby-3);g.lineTo(sbx+len,sby+3);g.stroke();
 g.fillStyle='#e9c988';g.font='9px "Cormorant Garamond",Georgia,serif';g.fillText('0',sbx-2,sby-5);g.fillText('500 m',sbx+len+4,sby+3);
}
// Compact icon key under the map: [glyph, colour, en, de]. Built once per key and language.
function surveyKey(id,items,noteEn,noteDe){
 const legend=byId('surveyLegend'),tag=id+':'+preferences.language;
 if(legend.dataset.key===tag)return;
 legend.dataset.key=tag;originalUi.delete(legend);
 legend.innerHTML=items.map(([glyph,colour,en,de])=>'<span class="k"><b style="color:'+colour+'">'+glyph+'</b> '+mt(en,de)+'</span>').join('')+
  '<span class="note">'+mt(noteEn,noteDe)+'</span>';
}
function drawSurvey(){
 if(!surveyVisible||mode!=='play')return;
 const map=byId('surveyCanvas'),ink=map.getContext('2d'),scale=2.42;
 uiText(byId('surveyTitle'),mt('Map','Karte'));
 uiText(byId('surveyKind'),surveyMode===2?mt('Sector chart','Gebietskarte'):mt('Local','Umgebung'));
 if(surveyMode===2){drawChart(map,ink);return;}
 if(map.width!==300){map.width=300;map.height=202;}
 const px=x=>150+(x-p.x)*scale,py=z=>101-(z-p.z)*scale;
 function room(area,fill,outline){
  const x=px(area.x-area.w/2),y=py(area.z+area.d/2);
  ink.fillStyle=fill;ink.fillRect(x,y,area.w*scale,area.d*scale);
  if(outline){ink.strokeStyle=outline;ink.strokeRect(x,y,area.w*scale,area.d*scale);}
 }
 function dot(x,z,fill,r){
  ink.beginPath();ink.arc(px(x),py(z),r,0,TAU);ink.fillStyle=fill;ink.fill();
 }
 ink.fillStyle='#0c161b';ink.fillRect(0,0,300,202);
 drawReliefChart(ink,scale);
 ink.strokeStyle='#688384';ink.strokeRect(px(district.x-district.w/2),py(district.z+district.d/2),district.w*scale,district.d*scale);
 for(const a of annexes){
  room(a.connector,'#374444');room(a,'#374444','#6b7770');
  if(a.chapter<=unlockedSector()&&annexProgress[annexes.indexOf(a)].step<3){
   dot(a.entry.x,a.entry.z,'#f1a86f',4);
   const item=a.tasks[annexProgress[annexes.indexOf(a)].step-1];
   if(item)dot(item.x,item.z,'#f1a86f',4);
  }
 }
 if(pulse)for(const e of pulse.echoes)if(activeEcho(e)&&e.distance<=pulse.age*32)dot(e.item.x,e.item.z,'#97edcf',3.5);
 for(const isle of visibleIslands){
  ink.fillStyle='#829574';ink.beginPath();ink.ellipse(px(isle.x),py(isle.z),isle.rx*.48*scale,isle.rz*.48*scale,0,0,TAU);ink.fill();
 }
 for(const city of nearbyCities){for(const lot of city.lots)room(lot,'#48646a');dot(city.x,city.z,'#a6dccc',3);}
 localCitySites((city,a)=>dot(a.x,a.z,a.role==='event'?'#ffbb65':a.kind?'#98dfcf':'#edda86',2.5));
 for(const rock of oceanRocks)dot(rock.x,rock.z,'#465550',rock.rx*scale);
 for(const f of oceanFinds)dot(f.x,f.z,'#e6bb7c',2.5);
 if(typeof tnSurveyDots==='function')tnSurveyDots(dot);
 for(const s of seaLogs())if(!seaLogDone(s)&&seaLogOpen(s.sector)&&near(s,70)){ink.strokeStyle=seaLogColor[s.kind];ink.lineWidth=1.2;ink.beginPath();ink.arc(px(s.x),py(s.z),3.4,0,TAU);ink.stroke();}
 for(const b of blocks)if(Math.abs(b.z-p.z)<45)room(b,'#101f24');
 for(const seed of seeds)if(!seed.taken&&Math.abs(seed.z-p.z)<45)dot(seed.x,seed.z,'#e6bb7c',2);
 for(const cache of supplyCaches)if(cache.sector<=unlockedSector()+1&&!openedCaches.has(cache.id)&&near(cache,12))dot(cache.x,cache.z,'#7cdae7',3);
 for(const d of loot)if(near(d,60))dot(d.x,d.z,"#ffeab8",3);
 dot(buddy.x,buddy.z,"#89fff2",3);
 for(const drop of healthDrops)if(!drop.collected&&Math.abs(drop.z-p.z)<45)dot(drop.x,drop.z,'#e97670',3);
 if(escort)dot(escort.x,escort.z,'#ffb987',3.5);

 dot(p.x,p.z,'#e1fff6',4);
 ink.strokeStyle='#e1fff6';ink.beginPath();ink.moveTo(150,101);ink.lineTo(150+p.dx*10,101-p.dz*10);ink.stroke();
 if(objective&&!objective.freeSwim)surveyObjective(ink,(objective.x-p.x)*scale,(p.z-objective.z)*scale,objective.y-p.y);
 ink.fillStyle='#c7d7d1';ink.font='bold 11px "Cormorant Garamond",Georgia,serif';ink.fillText(localize('N'),283,15);
 const area=annexes.find(a=>within(p.x,p.z,a)),index=area?annexes.indexOf(area):-1;
 const message=index>=0&&annexProgress[index].step>0&&annexProgress[index].step<3?area.name+' · '+area.tasks[annexProgress[index].step-1].label:'';
 if(message){const legend=byId('surveyLegend');legend.dataset.key='';if(originalUi.get(legend)!==message)uiText(legend,message);}
 else surveyKey('local',[['◆','#a3e6dc','objective','Ziel'],['●','#e6bb7c','discovery','Fund'],['●','#e97670','health','Leben'],['○','#f8cb76','sea log','Seelog'],['●','#89fff2','Mote','Mote']],'25 m contours · M: sector chart','25-m-Höhenlinien · M: Gebietskarte');
}
const lampHalos=[];
function lantern(x,y,z,s,lit){
 // Registered before the frustum test so the light does not blink when the lamp leaves the view.
 if(lit&&renderer&&cam.y<seaLevel+3)lxAdd('lamp/'+Math.round(x*4)+','+Math.round(y*4)+','+Math.round(z*4),x,y+s*1.56,z,7.5*s,1,.7,.36,1.8*lxFlick(x+z,.06));
 if(!attends(x,y+s,z,2,60))return;
 if(lit&&cam.y<seaLevel){
  const q=onScreen(x,y+s*1.56,z);
  if(q&&q[2]>1&&q[2]<34)lampHalos.push(q);
 }
 if(renderer){renderer.lamp(x,y,z,s,lit);return}
 if(!renderer)disk(x,y+.028,z,.78*s,.7*s,lit?'#e7aa504e':'#54617d72');
 if(!renderer)disk(x,y+.032,z,.46*s,.39*s,lit?'#f7b85c5c':'#64577150');
 branch([x,y,z],[x,y+1.32*s,z],.085*s,.07*s,'#685c6e',8);
 tower(x,y+1.29*s,z,.26*s,.11*s,['#8d7583','#52485f'],8);
 const glow=lit?['#ffc1a0','#ec7654','#b43730']:['#9b6157','#65403d'];
 mesh(x,y+1.56*s,z,.23*s,.24*s,.23*s,glow,0,20,lit?surface.light:surface.metal);
 for(let j=0;j<6;j++){
  const a=j*TAU/6,dx=Math.cos(a)*.219*s,dz=Math.sin(a)*.219*s;
  branch([x+dx,y+1.33*s,z+dz],[x+dx*.84,y+1.79*s,z+dz*.84],.023*s,.02*s,'#6e5362',5);
 }
 tower(x,y+1.78*s,z,.17*s,.12*s,['#928090','#5e5263'],8,1.6);
}
// A single shaped skin surface joins the melon, torso and peduncle.
// Shared sea displacement keeps the hull, foam and water on the same swell.
