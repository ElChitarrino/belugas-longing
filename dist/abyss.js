'use strict';
// Indexed meshes for the two principal characters. Coordinates are local to
// each actor. The fourth vertex attribute selects a deformation region.
const abyssModels=(()=>{
 const tau=2*Math.PI;
 function build(make,ratio=1){
  const vertices=[],indices=[];
  function patch(rows,cols,fn,paint,kind,deform=0,wrap=false){
   rows=Math.max(1,Math.round(rows*ratio));cols=Math.max(1,Math.round(cols*ratio));
   const first=vertices.length/12;
   for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=j/rows,v=i/cols,pos=fn(u,v),eps=.0004;
    const a=fn(Math.max(0,u-eps),v),b=fn(Math.min(1,u+eps),v);
    const c=fn(u,wrap?v-eps:Math.max(0,v-eps)),d=fn(u,wrap?v+eps:Math.min(1,v+eps));
    const du=b.map((x,k)=>x-a[k]),dv=d.map((x,k)=>x-c[k]);
    const n=[du[1]*dv[2]-du[2]*dv[1],du[2]*dv[0]-du[0]*dv[2],du[0]*dv[1]-du[1]*dv[0]];
    const len=Math.hypot(...n)||1;
    vertices.push(...pos,...n.map(x=>x/len),...(typeof paint==='function'?paint(u,v):paint),kind,deform);
   }
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=first+j*(cols+1)+i,b=a+cols+1;
    indices.push(a,b,a+1,a+1,b,b+1);
   }
  }
  function ellipsoid(x,y,z,rx,ry,rz,paint,kind,rows=12,cols=18,deform=0){
   patch(rows,cols,(u,v)=>{
    const a=(.001+.998*u)*Math.PI,b=tau*v,r=Math.sin(a);
    return [x+rx*r*Math.cos(b),y+ry*Math.cos(a),z+rz*r*Math.sin(b)];
   },paint,kind,deform,true);
  }
  function sweep(profile,steps,ring,paint,kind){
   function fn(u,v){
    const t=u*(profile.length-1),i=Math.min(profile.length-2,Math.floor(t)),f=t-i;
    const b=profile[i],c=profile[i+1],a=profile[Math.max(0,i-1)],d=profile[Math.min(profile.length-1,i+2)];
    const p=b.map((x,k)=>.5*(2*x+(-a[k]+c[k])*f+(2*a[k]-5*x+4*c[k]-d[k])*f*f+(-a[k]+3*x-3*c[k]+d[k])*f*f*f));
    const angle=v*tau;
    return [Math.sin(angle)*Math.max(.001,p[1]),p[3]+Math.cos(angle)*Math.max(.001,p[2]),p[0]];
   }
   patch(steps,ring,fn,paint,kind,0,true);
  }
  function fin(side,root,length,width,thickness,sweep,drop,paint,deform){
   patch(18,18,(t,v)=>{
    const a=v*tau,tip=Math.max(.006,1-t),chord=width*tip**.69*(1+.56*Math.sin(t*Math.PI));
    return [root[0]+side*length*t,root[1]-drop*t*t+Math.cos(a)*thickness*tip,root[2]-sweep*t*t+Math.sin(a)*chord];
   },paint,16,deform,true);
  }
  make({ellipsoid,sweep,fin,patch});
  return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
 }
 const solaDesign=({sweep,fin,ellipsoid,patch})=>{
  const skin=(u,v)=>{
   const belly=.5-.5*Math.cos(v*tau),back=.5+.5*Math.cos(v*tau);
   const variation=.026*Math.sin(22*u+9*v)+.012*Math.cos(53*u-14*v);
   return [.75+.17*belly+variation,.81+.13*belly+variation,.81+.12*belly+.035*back,1];
  };
  sweep([
   [-1.76,.045,.045,-.06],[-1.42,.115,.106,-.052],[-1.06,.22,.21,.01],[-.65,.37,.31,.035],
   [-.24,.49,.40,.048],[.19,.535,.435,.048],[.51,.505,.435,.09],[.79,.477,.414,.14],
   [.99,.415,.369,.126],[1.16,.306,.268,.095],[1.28,.197,.155,.026],[1.34,.011,.014,-.025]
  ],58,48,skin,15);
  for(const s of [-1,1]){
   fin(s,[s*.354,-.222,-.08],.69,.195,.055,.34,.21,skin,1);
   // Broad cetacean flukes: rounded leading edge, central trailing
   // notch and swept, thinner tips. The lobes share the peduncle pose.
   patch(24,22,(t,v)=>{
    const a=v*tau,tip=Math.max(.004,1-t);
    const chord=(.17+.19*Math.sin(Math.PI*t))*tip**.62;
    const center=-1.60-.23*t-.11*t*t;
    const z=center+chord*Math.sin(a)-.11*Math.sin(Math.PI*t)*Math.max(0,-Math.sin(a));
    const thickness=(.059-.036*t)*tip**.54;
    return [s*(.015+.94*t),-.068+.042*t-.054*t*t+Math.cos(a)*thickness,z];
   },(u,v)=>{
    const p=skin(u,v),edge=1-.12*u*u;
    return [p[0]*edge,p[1]*edge,p[2]*edge,1];
   },15,4,true);
   ellipsoid(s*.408,.132,1.008,.043,.050,.073,[.46,.57,.60,1],15);
   ellipsoid(s*.438,.134,1.013,.026,.029,.043,[.021,.034,.046,1],17);
   ellipsoid(s*.454,.144,1.025,.008,.009,.011,[.68,.88,.92,1],17);
   patch(18,8,(u,v)=>{
    const a=v*tau,z=.955+.32*u,x=s*(.405-.275*u-.115*u*u),y=-.087-.046*Math.sin(Math.PI*u);
    return [x+s*.0035*Math.cos(a),y+.008*Math.sin(a),z];
   },[.22,.31,.34,1],15);
  }
  // Crease where the melon meets the snout and a recessed blowhole.
  ellipsoid(0,.512,.57,.057,.009,.034,[.15,.22,.26,1],15);
  for(const s of [-1,1]){
   patch(18,6,(t,v)=>{
    const a=v*tau;
    return [s*(.405-.155*t)+.006*Math.sin(a),.024+.043*Math.sin(Math.PI*t)+.006*Math.cos(a),1.018+.213*t];
   },[.59,.67,.68,1],15,0,true);
  }
  // Trailing scarf ribbon and overlapping neck band.
  patch(28,18,(u,v)=>{
   const a=v*tau,z=.215-.29*u;
   return [Math.sin(a)*(.566+.008*Math.cos(u*13)),.052+Math.cos(a)*(.49+.009*Math.sin(a*7)),z+.033*Math.sin(a*2)];
  },(u)=>u<.07||u>.93?[.56,.31,.15,1]:[.48+.12*Math.sin(u*3.1),.065,.10,1],18,0,true);
  for(const side of [-1,1])patch(24,10,(t,w)=>{
   return [-.27+side*.135*(.35+t)+(.12*Math.sin(t*7)+w*.215*(1-.45*t)),
    .525-.11*t+.045*Math.cos(w*Math.PI*2+t*9),-.11-t*(side<0?1.16:1.04)+.09*(w-.5)*t];
  },(u,v)=>v<.10||v>.9?[.67,.43,.18,1]:[.61,.083,.117,1],18,2);
  // Three bands of woven gold thread cross the narrow end of each ribbon.
  for(const side of [-1,1])for(const offset of [.79,.83,.914])patch(2,14,(u,w)=>{
   const t=offset+u*.013;
   return [-.27+side*.135*(.35+t)+(.12*Math.sin(t*7)+w*.215*(1-.45*t)),
    .531-.11*t+.045*Math.cos(w*Math.PI*2+t*9),-.11-t*(side<0?1.16:1.04)+.09*(w-.5)*t];
  },[.94,.58,.21,1],23,2);
  ellipsoid(-.29,.49,-.082,.118,.074,.094,[.62,.079,.12,1],18);
 };
 const moteDesign=({sweep,fin,ellipsoid,patch})=>{
  const skin=(u,v)=>{const a=.5-.5*Math.cos(v*tau);return [.075+.19*a,.25+.21*a,.29+.22*a,1]};
  sweep([[-.59,.022,.03,0],[-.44,.10,.118,0],[-.19,.218,.204,.014],[.07,.282,.261,.033],[.229,.271,.242,.043],[.37,.19,.158,.018],[.46,.025,.018,-.029]],40,32,skin,16);
  for(const s of [-1,1]){
   fin(s,[s*.16,-.02,-.16],.23,.085,.023,.12,.099,[.09,.39,.45,1],1);
   ellipsoid(s*.239,.105,.269,.053,.069,.069,[.085,.18,.22,1],17);
   ellipsoid(s*.274,.119,.292,.034,.050,.047,[.69,.74,.39,1],17);
   ellipsoid(s*.296,.12,.302,.017,.031,.023,[.014,.024,.031,1],17);
   ellipsoid(s*.309,.133,.309,.007,.009,.008,[.84,1.,.98,1],19);
   // Scalloped pectoral fan with a luminous leading edge.
   patch(14,14,(u,v)=>{
    const span=.325*u*(.87+.13*Math.cos(v*tau*4));
    return [s*(.19+span),.005-.13*u+.024*Math.cos(4*v*tau)*u,.068-.34*v-.14*u*u];
   },(u,v)=>[.08,.32+.33*u,.36+.30*u,1],16,1);
   for(let j=0;j<3;j++)patch(9,4,(t,v)=>{
    const a=tau*v;
    return [s*(.266-.036*t*t+.004*Math.sin(a)),.067-.115*t,-.018+j*.038+.024*Math.sin(t*Math.PI)+.004*Math.cos(a)];
   },[.025,.14,.18,1],16,0,true);
  }
  patch(18,18,(t,v)=>{
   const a=v*tau,th=Math.max(.004,.034*(1-t));
   return [Math.sin(a)*th,.14+.41*Math.sin(t*1.94)+Math.cos(a)*th,.15+t*.31];
  },[.14,.4,.32,1],16,5,true);
  ellipsoid(0,.52,.46,.076,.085,.071,[.9,1,.71,1],19,12,18,5);
  for(let i=0;i<7;i++)for(const side of [-1,1]){
   const z=-.34+i*.09,x=(.15+i*.02)*side;
   ellipsoid(x,-.06,z,.019,.016,.026,[.38,.83,.68,1],19);
  }
  patch(20,16,(t,v)=>{
   const a=v*tau,r=Math.max(.003,1-t);
   return [.04*Math.sin(a)*r,.25*t+.15*Math.cos(a)*(1-t*.58),-.45-.31*t];
  },[.09,.37,.44,1],16,3,true);
 };
 const archDesign=({patch})=>{
  const limestone=[.32,.46,.43,1],enamel=[.10,.33,.36,1],brass=[.64,.49,.28,1];
  function block(x,y,z,w,h,d,paint,kind=20){
   if(paint===brass)kind=23;
   for(const axis of [0,1,2])for(const side of [-1,1]){
    patch(1,1,(u,v)=>{
     const p=[x,y,z],ext=[w/2,h/2,d/2];
     p[axis]+=side*ext[axis];p[(axis+1)%3]+=(2*u-1)*ext[(axis+1)%3];
     p[(axis+2)%3]+=(2*v-1)*ext[(axis+2)%3];return p;
    },paint,kind);
   }
  }
  for(const s of [-1,1]){
   block(s*4.27,1.22,0,1.74,2.44,2.1,limestone);
   block(s*4.27,2.43,0,1.96,.28,2.27,enamel);
   block(s*4.27,2.62,0,1.9,.12,2.34,brass);
   block(s*4.27,3.98,0,1.32,2.64,1.57,limestone);
   block(s*4.27,5.25,0,1.75,.28,1.92,enamel);
   for(const k of [-1,0,1]){
    block(s*4.27+k*.38,3.98,-.84,.12,2.5,.15,brass);
    block(s*4.27+k*.38,3.98,.84,.12,2.5,.15,brass);
   }
   for(const face of [-1,1]){
    block(s*4.27,2.9,face*.98,.54,.24,.14,[.27,.62,.48,1],19);
    block(s*4.27,5.44,face*.98,1.37,.12,.17,brass);
   }
  }
  function ring(radius,sweep,z,d,paint,kind){
   patch(34,20,(u,v)=>{
    const a=u*Math.PI,b=v*tau,r=radius+sweep*Math.cos(b);
    return [r*Math.cos(a),5.36+r*.88*Math.sin(a),z+d*Math.sin(b)];
   },paint,kind,0,true);
  }
  ring(4.23,.56,0,.91,limestone,20);
  for(const q of [-1,1]){
   ring(4.49,.19,q*.73,.20,enamel,20);
   ring(4.69,.062,q*.84,.081,brass,23);
   ring(3.77,.057,q*.85,.081,brass,23);
   // A stepped sunrise crown with a central opal, visible from both approaches.
   for(let k=-8;k<=8;k++){
    const a=k*.128,len=.46+.64*Math.pow(Math.cos(a*1.48),2)+(k%2===0?.34:0);
    patch(4,5,(u,v)=>{
     const r=4.62+u*len,edge=.105*(1.-.91*u)*Math.cos(v*tau);
     return [Math.sin(a)*r+edge*Math.cos(a),5.36+.88*r*Math.cos(a)-edge*Math.sin(a),q*(.48+.071*Math.sin(v*tau))];
    },brass,23,0,true);
   }
   for(let k=0;k<2;k++)patch(12,20,(u,v)=>{
    const a=v*tau,r=.39-.12*k;
    return [Math.cos(a)*r*Math.sin(Math.PI*u),9.03+.56*Math.cos(Math.PI*u)*(1.-.32*k),q*(.97+.16*k+.13*Math.sin(a)*Math.sin(Math.PI*u))];
   },k?[.98,.67,.26,1]:brass,k?21:23,0,true);
   // Segmented fanlight and paired fluke-shaped brass ribs.
   for(let j=0;j<21;j++){
    patch(4,1,(u,v)=>{
     const a=(j+.06+.88*u)*Math.PI/21,r=3.92+.40*v;
     return [r*Math.cos(a),5.36+r*.88*Math.sin(a),q*.936];
    },j%4===2?[.89,.63,.24,1]:enamel,j%4===2?21:20);
   }
   for(const side of [-1,1]){
    patch(22,8,(u,v)=>{
     const t=tau*v;
     return [side*(3.74*u+.055*Math.cos(t)),5.38+2.86*Math.pow(1-u,.62)+.48*Math.sin(u*3.14)+.055*Math.cos(t),q*(.96+.064*Math.sin(t))];
    },brass,23,0,true);
    for(let i=0;i<5;i++){
     block(side*(4.27+(i-2)*.24),1.49,q*1.07,.194,1.27,.12,i===2?brass:enamel);
     block(side*4.27,3+i*.46,q*.93,1.14,.043,.09,brass);
    }
    block(side*4.27,3.98,q*.86,1.06,2.13,.09,[1,.6,.25,1],21);
   }
  }
  block(0,9.96,0,.48,1.17,.77,brass);
  block(0,10.48,0,.76,.17,.81,enamel);
  for(const k of [-2,-1,1,2])block(k*.39,9.75-Math.abs(k)*.17,0,.31,.52,.67,enamel);
 };
 // Lowmarket tide exchange. One retained mesh per detail level, mirrored
 // bays are baked together. Local Z=0 follows the ferry seal's seeded pose.
 function exchange(fine){return build(({patch,ellipsoid})=>{
  const gold=[.93,.63,.24,1],jade=[.045,.29,.30,1],slate=[.095,.185,.21,1],milk=[.92,.68,.38,1],glass=[.03,.15,.22,1],aqua=[.21,.86,.81,1];
  function block(x,y,z,w,h,d,paint,tilt=0){
   const cs=Math.cos(tilt),sn=Math.sin(tilt);
   for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
    patch(1,1,(u,v)=>{
     const p=[0,0,0];p[axis]=side*.5;p[(axis+1)%3]=u-.5;p[(axis+2)%3]=v-.5;
     const a=p[0]*w,b=p[1]*h;
     return [x+a*cs-b*sn,y+a*sn+b*cs,z+p[2]*d];
    },paint,paint===gold?23:paint===glass?17:paint===milk?21:paint===aqua?19:20);
   }
  }
  function ring(x,y,z,r,w,paint){
   patch(fine?48:24,1,(u,v)=>[x+(r+w*v)*Math.cos(tau*u),y+(r+w*v)*Math.sin(tau*u),z],paint,paint===gold?23:21);
  }
  for(const s of [-1,1]){
   const x=s*6.66;
   block(x,3.98,0,3.18,8.26,3.12,slate);
   block(x,1.14,0,3.44,2.4,3.44,jade);
   for(const y of [2.41,6.12,8.12])block(x,y,0,3.49,.14,3.52,gold);
   for(let j=0;j<3;j++){
    const dx=x+(j-1)*.84;
    for(const f of [-1,1]){
     block(dx,4.27,1.59*f,.68,3.22,.09,j===1||s===1&&j===0?milk:glass);
     block(dx,4.27,1.67*f,.057,3.27,.09,gold);
     if(fine)for(const y of [3.19,5.25,5.54])block(dx,y,1.68*f,.69,.056,.06,jade);
    }
    block(x-s*1.61,4.3,(j-1)*.86,.11,3.16,.65,j===1?milk:glass);
   }
   for(const side of [-1,1]){
    block(x+side*1.43,5.47,-1.62,.21,6.4,.34,jade);
    block(x+side*1.43,5.48,-1.81,.06,6.38,.05,gold);
    if(fine)for(let k=0;k<4;k++)block(x+side*(1.15-k*.14),1.18,-1.74,.063,1.94-.22*k,.16,gold);
   }
   for(let k=0;k<3;k++){
    const w=2.88-k*.58;
    block(x,8.45+k*.54,0,w,.54,w,jade);
    block(x,8.64+k*.54,0,w+.12,.08,w+.12,gold);
   }
   block(x,10.43,0,1.12,1.35,1.12,milk);
   for(const f of [-1,1])for(const g of [-1,1])block(x+f*.55,10.46,g*.55,.14,1.49,.14,gold);
   block(x,11.19,0,1.5,.19,1.5,jade);
   ellipsoid(x,11.27,0,.68,.56,.68,gold,6,12);
   block(x,12.07,0,.07,1.47,.07,gold);
   // Stopped tide dials: unequal hands and notches are actual geometry.
   ellipsoid(x,7.14,-1.65,.91,.91,.14,glass,6,18);
   ring(x,7.14,-1.81,.79,.092,gold);
   ring(x,7.14,-1.82,.685,.036,milk);
   if(fine)for(let k=0;k<12;k++){
    const a=k*tau/12;
    block(x-.59*Math.sin(a),7.14+.59*Math.cos(a),-1.83,.036,k%3?.082:.15,.04,gold,a);
   }
   for(const [a,r] of [[s*.83,.59],[-s*1.97,.41]])block(x-r*.5*Math.sin(a),7.14+r*.5*Math.cos(a),-1.86,.063,r,.04,milk,a);
   // Mooring lamp and bell-pull beside each dial.
   if(fine)for(let j=0;j<3;j++){
    const px=x+s*(1.74+.23*j);
    block(px,2.26,0,.17,4.8-j*.76,.28,gold);
    block(px,4.63-j*.38,0,.25,.16,.34,jade);
   }
  }
  // An illuminated inner reveal, leaving the full centre navigable.
  for(const face of [-1,1]){
   patch(fine?68:32,1,(u,v)=>[(3.63+.065*v)*Math.cos(u*Math.PI),5.24+(3.63+.065*v)*Math.sin(u*Math.PI),face*1.14],milk,21);
   for(const s of [-1,1])block(s*3.67,4.09,face*1.13,.08,2.36,.09,milk);
  }
  if(fine)for(let i=-6;i<=6;i++){
   const a=i*.094,r=4.94;
   block(-r*Math.sin(a),5.24+r*Math.cos(a),-.17,.078,1.45-Math.abs(i)*.143,.21,gold,a);
  }
 })}
 const exchangeHigh=exchange(true),exchangeLow=exchange(false);
 const arch=build(archDesign);
 // Six ferry seals. Distinct silhouettes, enamel and brass spokes identify each stop.
 const seals=Array.from({length:6},(_,district)=>build(({patch})=>{
  const n=[5,3,7,4,6,8][district],alloy=[.76,.49,.21,1],ink=[.025,.115,.15,1];
  patch(8,48,(u,v)=>{
   const a=tau*v,r=.94+.085*Math.cos(u*tau);
   return [r*Math.cos(a),r*Math.sin(a),.105*Math.sin(u*tau)];
  },alloy,23,0,true);
  patch(1,48,(u,v)=>[u*.92*Math.cos(v*tau),u*.92*Math.sin(v*tau),0],ink,20,0,true);
  for(let i=0;i<n;i++)patch(14,4,(u,v)=>{
   const a=tau*i/n+.25*district+.46*Math.sin(u*Math.PI)*(v-.5)+.28*u,r=.08+.77*u;
   return [r*Math.sin(a),r*Math.cos(a),.10+.07*Math.sin(v*Math.PI)];
  },(u,v)=>v===.5?[.92,.93,.8,1]:alloy,19);
  for(let k=-1;k<=1;k++)patch(1,6,(u,v)=>[k*.34+.029*Math.cos(v*tau),-.89-u*(.39+.24*(1-Math.abs(k))),.03*Math.sin(v*tau)],alloy,23,0,true);
 }));
 const badges=Object.fromEntries(seals.map((m,i)=>['seal'+i,m]));
 // The ferrydistrict uses reusable full silhouettes with metal ribs and
 // inset luminous glass. Unit dimensions match the existing collision blocks.
 const facadeDesign=({patch},low=false)=>{
  const ceramic=[.29,.40,.42,1],pale=[.43,.57,.53,1],brass=[.64,.52,.33,1];
  function panel(x,y,z,w,h,d,paint,kind=20){
   if(paint===brass)kind=23;
   for(const axis of [0,1,2])for(const side of [-1,1]){
    patch(1,1,(u,v)=>{
     const p=[x,y,z],ext=[w/2,h/2,d/2];
     p[axis]+=side*ext[axis];p[(axis+1)%3]+=(2*u-1)*ext[(axis+1)%3];
     p[(axis+2)%3]+=(2*v-1)*ext[(axis+2)%3];return p;
    // Emissive panes ignore albedo. Store signed pane coordinates and a
    // negative blue tag only on the outward face, leaving other lamps alone.
    },kind===21&&axis===2&&side*z>0?(u,v)=>[2*u-1,2*v-1,-1,1]:paint,kind);
   }
  }
  // Chamfer the masonry silhouette instead of shading a hard-edged cube.
  // Eight faces and two end caps keep every level of detail watertight.
  const extent=.4885,cut=.029;
  const rim=[[-extent+cut,-extent],[extent-cut,-extent],[extent,-extent+cut],[extent,extent-cut],[extent-cut,extent],[-extent+cut,extent],[-extent,extent-cut],[-extent,-extent+cut]];
  for(let i=0;i<8;i++){
   const a=rim[i],b=rim[(i+1)%8];
   patch(1,1,(u,v)=>[a[0]+(b[0]-a[0])*u,v,a[1]+(b[1]-a[1])*u],i%2===1?pale:ceramic,20);
   for(const y of [0,1])patch(1,1,(u,v)=>[(a[0]+(b[0]-a[0])*u)*v,y,(a[1]+(b[1]-a[1])*u)*v],ceramic,20);
  }
  for(const z of [-1,1]){
   const f=z*.494;
   for(const u of [-.42,-.22,0,.22,.42]){
    panel(u,.53,f,.024,.91,.023,brass);
    panel(u,.978,f,.056,.041,.032,pale);
   }
   for(let floor=0;floor<4;floor++)for(const u of [-.319,-.11,.11,.319]){
    const y=.18+.196*floor,lit=u*z===[-.11,.319,-.319,.11][floor];
    panel(u,y,f,.154,.123,.014,lit?[.27,.23,.095,1]:[.044,.13,.18,1],lit?21:17);
    if(low)continue;
    panel(u,y-.065,z*.502,.174,.017,.024,brass);
    panel(u,y+.065,z*.501,.174,.012,.021,pale);
    if(!lit&&((floor+Math.round(10*u))%3===0)){
     // Broken glazing with an irregular saw-edge and a surviving top rail.
     for(let k=0;k<5;k++)patch(1,1,(t,v)=>{
      const xx=u-.077+.0308*(k+v),height=.016+.061*Math.abs(Math.sin(k*57+u*50+floor));
      return [xx,y+.059-t*height*(1.-v*.86),z*.506];
     },[.14,.42,.46,1],17);
    }else panel(u,y,z*.503,.010,.115,.013,brass);
   }
  }
  // The street looks into the long sides of the buildings, not just
  // the ends. Model inset glass and layered Art Deco spandrel panels there.
  function sidePlate(x,y,z,h,w,paint,kind=23){
   patch(1,1,(u,v)=>[x,y+(v-.5)*h,z+(u-.5)*w],paint,kind);
  }
  for(const x of [-1,1]){
   for(const z of [-.43,-.22,0,.22,.43])panel(x*.495,.53,z,.019,.88,.022,pale);
   for(let floor=0;floor<4;floor++)for(const z of [-.326,-.11,.11,.326]){
    const y=.18+.196*floor,lit=((floor+Math.round(z*10)+x+7)%4===0);
    // Signed window-space coordinates with a distinct side-facing pane tag.
    patch(1,1,(u,v)=>[x*.504,y+(v-.5)*.117,z+(u-.5)*.153],
     lit?(u,v)=>[(2*u-1)*(-x),2*v-1,-2,1]:[.042,.105,.15,1],lit?21:17);
    if(low)continue;
    sidePlate(x*.517,y-.068,z,.016,.176,brass);
    sidePlate(x*.511,y+.065,z,.013,.175,pale,20);
    sidePlate(x*.512,y,z,.11,.008,brass);
    // Graduated fluted panels below the glazing, with a dark baked recess.
    patch(1,1,(u,v)=>[x*.493,y-.087+(v-.5)*.025,z+(u-.5)*.14],[.13,.22,.23,1],20);
    for(const n of [-1,0,1])sidePlate(x*.506,y-.085,z+n*.033,.026,.013,brass);
   }
   for(const y of [.085,.275,.471,.667,.863])sidePlate(x*.518,y,0,.012,.94,brass);
  }
  panel(0,.955,0,1.04,.035,1.04,brass);
  panel(0,.997,0,1.09,.025,1.09,pale);
  panel(0,.035,0,1.03,.065,1.03,pale);
 };
 const facade=build(facadeDesign),facadeLow=build(api=>facadeDesign(api,true));
 const kelpDesign=({patch})=>{
  for(let leaf=0;leaf<9;leaf++){
   const yaw=leaf*2.39996,reach=.38+leaf%4*.17,h=1.6+leaf%5*.39;
   const green=[.088+leaf*.008,.34+leaf*.008,.26+leaf*.007,1];
   patch(20,8,(u,v)=>{
    const tip=Math.sin(u*Math.PI)**.72,spread=u*reach+.18*Math.sin(u*4+leaf)*u;
    const edge=(v-.5)*(.19+.067*Math.sin(u*34))*tip;
    return [Math.sin(yaw)*spread+Math.cos(yaw)*edge,
     h*u-.22*u**5+.075*Math.sin(v*Math.PI*2+u*13)*tip,
     Math.cos(yaw)*spread-Math.sin(yaw)*edge];
   },(u,v)=>green.map((x,k)=>k===3?x:x*(.76+.31*u+.2*Math.exp(-Math.abs(v-.5)*44))),22);
  }
 };
 const kelp=build(kelpDesign),kelpLow=build(kelpDesign,.4);
 // One retained radial grid. Dense close rings carry the passing swell;
 // increasingly wide rings extend to the horizon without tile cracks.
 function buildSea(ratio){
  const rows=Math.round(100*ratio),cols=Math.round(160*ratio);
  const mesh=build(({patch})=>patch(rows,cols,(u,v)=>{
   const r=.001+1600*u**3.8,a=v*tau;
   return [r*Math.cos(a),0,r*Math.sin(a)];
  },[.12,.46,.58,.98],7,0,true));
  // Each contiguous strip ends at the next ring's positive X vertex.
  mesh.stripIndices=6*cols;
  mesh.outerRadii=Float32Array.from({length:rows},(_,i)=>mesh.vertices[(i+1)*(cols+1)*12]);
  return mesh;
 }
 // Lantern at landfall. Copper galleries around a ribbed optical chamber.
 const lighthouse=build(({patch,ellipsoid})=>{
  const brass=[.81,.55,.24,1],pale=[.75,.78,.70,1],iron=[.12,.24,.25,1];
  function drum(y,h,r,t,colour,kind=20,n=28){
   patch(1,n,(u,v)=>[(r+(t-r)*u)*Math.cos(v*tau),y+h*u,(r+(t-r)*u)*Math.sin(v*tau)],colour,kind,0,true);
  }
  drum(-4,6,3.8,2.4,iron);
  drum(2,17,2.4,1.35,pale);
  for(let j=0;j<4;j++){
   const h=3+j*4,r=2.4-(h-2)*1.05/17;
   drum(h,1.24,r+.055,r-.02,j%2?iron:[.63,.19,.12,1]);
   drum(h+.05,.11,r+.08,r+.07,brass,23);
  }
  drum(18.9,1,1.4,2.48,iron);
  drum(19.9,.26,2.5,2.5,brass,23);
  drum(20.16,.03,2.5,.002,pale);
  drum(20.19,.67,1.58,1.49,iron);
  drum(20.86,2.24,1.34,1.34,[1,.89,.54,1],24);
  for(let j=0;j<16;j++){
   const a=j*tau/16,c=Math.cos(a),q=Math.sin(a);
   patch(1,6,(u,v)=>[2.26*c+.043*Math.cos(v*tau),20.07+u*1.12,2.26*q+.043*Math.sin(v*tau)],brass,23,0,true);
   if(j%2===0)patch(1,6,(u,v)=>[1.4*c+.095*Math.cos(v*tau),20.63+u*2.7,1.4*q+.095*Math.sin(v*tau)],iron,20,0,true);
  }
  drum(21.14,.074,2.31,2.31,brass,23);
  drum(23.05,.35,1.48,1.94,iron);
  drum(23.4,1.93,1.94,.09,[.19,.43,.38,1]);
  drum(25.32,1.2,.11,.06,brass,23,12);
  ellipsoid(0,26.52,0,.155,.155,.155,brass,23);
 });
 const sprat=build(({patch,sweep,ellipsoid})=>{
  sweep([[-.274,.019,.019,0],[-.18,.042,.054,.003],[-.056,.072,.097,.012],[.057,.082,.11,.008],[.173,.063,.078,.003],[.268,.012,.017,-.008]],12,12,(u,v)=>{
   const y=Math.cos(v*tau),band=Math.exp(-Math.abs(y-.15)*36);
   return [.44-.24*y+.24*band,.64-.17*y+.22*band,.69-.13*y+.18*band,1];
  },25);
  for(const side of [-1,1]){
   patch(5,3,(u,v)=>[.009*Math.sin(v*3.14159),side*(.014+u*.098)*v,-.245-u*(.054+.102*v)],[.65,.53,.27,1],25);
   patch(4,3,(u,v)=>[side*(.063+u*.076),-.012-u*.068+.031*v,.062-.155*u-.059*v],[.28,.47,.42,1],25);
   // Six latitude bands and eight sectors after mesh scaling. Even counts
   // keep the equator and all four cardinal points on these tiny eyes.
   ellipsoid(side*.064,.032,.152,.014,.021,.022,[.031,.057,.063,1],17,8,10);
  }
  patch(5,4,(u,v)=>[.005*v,.082+.085*Math.sin(Math.PI*u)*v,.062-.23*u-.046*v],[.28,.44,.49,1],25);
 },.8);
 // A single indexed mesh per sea fan. Tapering forks share their parents' tips.
 function fanDesign({patch},lite=false){
  const variation=n=>.5+.5*Math.sin(n*17.84);
  function fork(x,y,z,angle,len,radius,level,seed){
   const dx=Math.sin(angle)*len,dy=Math.cos(angle)*len,dz=.17*len*Math.sin(seed);
   const tip=level===0;
   patch(lite?1:3,lite?3:5,(u,v)=>{
    const a=tau*v,r=radius*(1.-u*(tip?.94:.38)),bend=.09*len*Math.sin(u*Math.PI)*Math.sin(seed*3);
    return [x+dx*u+(r*Math.cos(a)+bend)*Math.cos(angle),y+dy*u-(r*Math.cos(a)+bend)*Math.sin(angle),z+dz*u+r*Math.sin(a)];
   },(u,v)=>[.66+.27*u,.135+.16*u+.08*level,.116+.095*u,1],27,0,true);
   const X=x+dx,Y=y+dy,Z=z+dz;
   if(tip){
    patch(lite?2:4,lite?3:5,(u,v)=>[X+.025*Math.cos(v*tau)*Math.sin(Math.PI*u),Y-.029*Math.cos(Math.PI*u),Z+.025*Math.sin(v*tau)*Math.sin(Math.PI*u)],[.97,.71,.36,1],28,0,true);
   }else for(const s of [-1,1])fork(X,Y,Z,angle*.76+s*(.23+.25*variation(seed+s)),len*(.72+.12*variation(seed+7*s)),radius*.68,level-1,seed*3+s);
  }
  for(const s of [-1,0,1])fork(0,-.045,0,s*.82,lite?.522:.46,.057,lite?3:4,43+s*12);
 }
 // A single draw combines tidal rubble, sponge chimneys and ribbon grass.
 const reef=build(({patch})=>{
  for(let i=0;i<9;i++){
   const a=i*2.39996,x=.81*Math.sin(a),z=.64*Math.cos(a),r=.22+.13*Math.cos(i*4);
   patch(6,10,(u,v)=>{
    const t=tau*v,h=Math.PI*(.002+.996*u),w=Math.sin(h)*r*(1+.13*Math.sin(t*3+i)+.09*Math.cos(t*5+h));
    return [x+w*Math.cos(t),.042+r*.77*Math.cos(h),z+w*.77*Math.sin(t)];
   },(u,v)=>[.16+.19*u,.26+.15*u,.28+.10*u,1],20,0,true);
  }
  for(let i=0;i<7;i++){
   const x=.28*Math.cos(2.4*i),z=.25*Math.sin(2.4*i),h=.46+.23*Math.cos(i*9);
   patch(8,10,(u,v)=>{
    const b=tau*v,r=.065+.025*Math.sin(u*2.6)-(u>.75?(u-.75)*.26:0);
    return [x*(1+u*.44)+Math.sin(b)*r,h*Math.min(u*1.29,1)-Math.max(0,u-.8)*.72,z+Math.cos(b)*r];
   },u=>u>.88?[.14,.043,.08,1]:[.86,.28+u*.27,.17,1],27,0,true);
  }
  for(let i=0;i<46;i++){
   const a=i*2.39996,s=Math.sin(a),c=Math.cos(a),h=.42+.41*Math.sin(i*2.78)**2,r=.54+.53*(i%9)/9;
   patch(6,1,(u,v)=>{
    const w=(v-.5)*.084*(1-.98*u),d=r+.25*u*u;
    return [c*d-s*w+.09*Math.sin(u*5+a),h*u-.07,s*d+c*w];
   },u=>[.034+.18*u,.15+.48*u,.16+.28*u,1],22);
  }
 });
 const fan=build(fanDesign),fanLow=build(api=>fanDesign(api,true));
 const medusa=build(({patch})=>{
  patch(15,48,(u,v)=>{
   const a=tau*v,r=.62*Math.sin(.002+u*1.74)*(1.+.034*Math.cos(12*a));
   return [r*Math.cos(a),.52*Math.cos(1.74*u)+.05*u*u*Math.cos(12*a),r*Math.sin(a)];
  },[.39,.75,.9,1],29,0,true);
  for(let j=0;j<12;j++){
   const a=tau*j/12;
   patch(16,5,(u,v)=>{
    const b=tau*v,r=(j%3===0?.049:.018)*(1.-.94*u),reach=(j%3===0?.15:.46)+.11*Math.sin(6*u+a);
    return [Math.cos(a)*reach+r*Math.cos(b),.10-u*(1.14+.7*Math.sin(a*7)**2),Math.sin(a)*reach+r*Math.sin(b)];
   },[.37,.82,1.,1],30,0,true);
  }
 });
 // Original modular ferry lantern, retained and instanced. The octagonal
 // leaded glass, brass flutes and stepped crown echo the terminal arch.
 const ferryLampDesign=({patch})=>{
  const brass=[.66,.47,.25,1],bronze=[.32,.37,.31,1],enamel=[.05,.14,.17,1];
  function drum(y,h,r,t,paint,kind=23,n=12){
   patch(1,n,(u,v)=>{const a=tau*v,rad=r+(t-r)*u;
    return [rad*Math.cos(a),y+h*u,rad*Math.sin(a)];
   },paint,kind,0,true);
  }
  function ring(y,r,w,paint){
   patch(6,16,(u,v)=>{const a=tau*v,b=tau*u,rad=r+w*Math.cos(b);
    return [rad*Math.cos(a),y+w*Math.sin(b),rad*Math.sin(a)];
   },paint,23,0,true);
  }
  drum(0,.045,.30,.30,bronze,20,8);drum(.045,.065,.30,.19,brass,23,8);
  drum(.11,.10,.19,.12,enamel,20,8);drum(.20,1.08,.092,.063,bronze,20,12);
  for(const y of [.22,.29,.88,1.18,1.26])ring(y,.09,.017,brass);
  for(let i=0;i<8;i++){
   const a=tau*i/8;
   patch(1,5,(u,v)=>{const r=.085-.024*u,b=tau*v;
    return [(r+.012*Math.cos(b))*Math.cos(a)-.012*Math.sin(b)*Math.sin(a),.30+.83*u,(r+.012*Math.cos(b))*Math.sin(a)+.012*Math.sin(b)*Math.cos(a)];
   },brass,23,0,true);
  }
  drum(1.25,.12,.08,.23,brass,23,8);drum(1.37,.04,.25,.25,enamel,20,8);
  // Separate glowing, bevel-edged facets with a solid metal cage.
  for(let i=0;i<8;i++){
   const a=tau*i/8,b=tau*(i+1)/8;
   patch(1,1,(u,v)=>{const r=.217-.069*v,q=.055+.89*u;
    return [r*((1-q)*Math.cos(a)+q*Math.cos(b)),1.42+.32*v,r*((1-q)*Math.sin(a)+q*Math.sin(b))];
   },[1,.74,.36,1],21);
   patch(1,6,(u,v)=>{const r=.225-.064*u,b=tau*v;
    return [(r+.014*Math.cos(b))*Math.cos(a)-.014*Math.sin(b)*Math.sin(a),1.40+.37*u,(r+.014*Math.cos(b))*Math.sin(a)+.014*Math.sin(b)*Math.cos(a)];
   },brass,23,0,true);
  }
  ring(1.41,.226,.018,brass);ring(1.77,.165,.016,brass);
  drum(1.78,.075,.22,.115,enamel,20,8);drum(1.855,.09,.115,.045,brass,23,8);
  drum(1.945,.035,.045,.012,brass,23,8);
 };
 const ferryLamp=build(ferryLampDesign),ferryLampLow=build(ferryLampDesign,.48);
 const water=buildSea(1);
 return {exchangeHigh,exchangeLow,fanLow,...badges,reef,medusa,fan,lighthouse,sprat,ferryLamp,ferryLampLow,sola:build(solaDesign),mote:build(moteDesign),arch,facade,facadeLow,kelp,kelpLow,water,waterFast:buildSea(.48),
  fallback:{sola:build(solaDesign,.42),mote:build(moteDesign,.29),arch:build(archDesign,.32)}};
})();


// Seamless 32^3 lattice sampled at texel centres. RGBA = height + signed slope.
// Use wrap-safe central differences; the hardware makes the mip chain once.
// 64 voxels span the same 32 world units as before: twice the detail density.
const mineralWidth=64;
let mineralData;
function mineralVolumeData(){
 if(mineralData)return mineralData;
 const width=mineralWidth,n=width**3,mask=width-1,heights=new Uint8Array(n),data=new Uint8Array(n*4);
 const index=(x,y,z)=>(x&mask)+width*((y&mask)+width*(z&mask));
 let seed=0x9e3779b9;
 for(let i=0;i<n;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  heights[i]=seed>>>24;
 }
 for(let z=0;z<width;z++)for(let y=0;y<width;y++)for(let x=0;x<width;x++){
  const i=index(x,y,z),k=4*i;
  data[k]=heights[i];
  data[k+1]=128+Math.round((heights[index(x+1,y,z)]-heights[index(x-1,y,z)])*.49);
  data[k+2]=128+Math.round((heights[index(x,y+1,z)]-heights[index(x,y-1,z)])*.49);
  data[k+3]=128+Math.round((heights[index(x,y,z+1)]-heights[index(x,y,z-1)])*.49);
 }
 return mineralData=data;
}
// Tileable packed relief. RG: tangent slopes, B: microsurface roughness,
// A: cavity visibility. Baked once at context creation, never per frame.
// The map is reliefSide texels wide but keeps the world-space look of the
// original 128 texel tile: octave sizes, slopes and cavity radius are defined
// relative to that tile, and the extra resolution adds finer, weaker octaves.
const reliefSide=512;
function reliefData(){
 const n=reliefSide,mask=n-1,scale=n/128,h=new Float32Array(n*n),out=new Uint8ClampedArray(n*n*4);
 const idx=(x,y)=>(x&mask)+((y&mask)*n);
 let seed=414727;
 const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
 const lerp=(a,b,t)=>a+(b-a)*t*t*(3-2*t);
 for(let step=32*scale;step;step>>=1){
  const count=n/step,grid=Float32Array.from({length:count*count},noise);
  const equivalent=step/scale;
  const amplitude=equivalent>=1?Math.pow(equivalent,.55)*.12:.12*Math.pow(equivalent,1.2);
  const g=(i,j)=>grid[(i%count)+(j%count)*count];
  for(let y=0;y<n;y++){
   const j=y/step|0,v=y/step-j;
   for(let x=0;x<n;x++){
    const i=x/step|0,u=x/step-i;
    h[idx(x,y)]+=amplitude*lerp(lerp(g(i,j),g(i+1,j),u),lerp(g(i,j+1),g(i+1,j+1),u),v);
   }
  }
 }
 // Central differences span the same world distance as the original 128 map.
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=idx(x,y),a=h[idx(x-scale,y)],b=h[idx(x+scale,y)],c=h[idx(x,y-scale)],d=h[idx(x,y+scale)];
  out[4*i]=128+486*(a-b);out[4*i+1]=128+486*(c-d);
  out[4*i+2]=128+192*h[i];out[4*i+3]=255-470*Math.max(0,(a+b+c+d)*.25-h[i]);
 }
 return new Uint8Array(out.buffer);
}
// Anisotropic filtering keeps ground and wall textures sharp at grazing angles.
function sharpenTexture(gl,target){
 const ext=gl.getExtension('EXT_texture_filter_anisotropic');
 if(ext)gl.texParameterf(target,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1));
}
function uploadRelief(gl){
 const t=gl.createTexture();
 gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,reliefSide,reliefSide,0,gl.RGBA,gl.UNSIGNED_BYTE,reliefData());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 sharpenTexture(gl,gl.TEXTURE_2D);
 gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE0);return t;
}

function uploadMineralVolume(gl){
 const texture=gl.createTexture();
 gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_3D,texture);
 gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,mineralWidth,mineralWidth,mineralWidth,0,gl.RGBA,gl.UNSIGNED_BYTE,mineralVolumeData());
 gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,axis,gl.REPEAT);
 gl.generateMipmap(gl.TEXTURE_3D);gl.activeTexture(gl.TEXTURE0);
 return texture;
}

function harbourShadows(gl,vertex,compile){
 const size=1024,depth=gl.createTexture(),fbo=gl.createFramebuffer();
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,depth);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
 for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
 for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 const ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
 const program=gl.createProgram();
 const vs=vertex.slice(0,vertex.indexOf('  vec3 delta=P-camera;')).replace('uniform vec3 camera;', 'uniform vec3 sunAnchor;')+
  'vec3 q=P-sunAnchor;gl_Position=vec4((q.xz+q.y*vec2(.51,.32))/18.,-q.y/32.,1.);}';
 gl.attachShader(program,compile(gl.VERTEX_SHADER,vs));
 gl.attachShader(program,compile(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float;void main(){}'));
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const u=Object.fromEntries(['palette','actor','actorOrigin','actorBasis','waveClock','swimMotion','sunAnchor'].map(k=>[k,gl.getUniformLocation(program,k)]));
 return {
  ready,
  draw(scene,uniforms,count,vao,actors,models,batches,enabled,drawInstanceShadows){
   const step=36/size;
   const cx=Math.round((p.x+yawSin*6)/step)*step,cz=Math.round((p.z+yawCos*6)/step)*step,cy=Math.floor(p.y/8)*8;
   const active=ready&&enabled&&cam.y<seaLevel-3;
   gl.uniform1i(uniforms.sunMap,2);
   gl.uniform3f(uniforms.sunAnchor,cx,cy,cz);
   gl.uniform1f(uniforms.shadowStep,active?1/size:0);
   if(!active)return;
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,size,size);
   gl.useProgram(program);gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.35,2);
   gl.uniform3f(u.sunAnchor,cx,cy,cz);gl.uniform1i(u.actor,0);
   gl.uniform1f(u.waveClock,preferences.motion?0:time);
   gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,count);
   for(const batch of batches){gl.uniform1i(u.actor,batch.code);batch.flush(true)}
   for(const a of actors){
    if(a.kind==='reef'||a.kind==='medusa'||a.kind==='fan'||a.kind==='water'||a.kind==='sprat'||Math.abs(a.origin[0]-cx)>28||Math.abs(a.origin[2]-cz)>28)continue;
    if(actorCode(a.kind)===15)gl.uniformMatrix4fv(u.palette,false,a.palette||rig.palette);
    const mesh=models[actorCode(a.kind)===15?'solaLite':a.kind==='sola'?'solaShadow':a.kind==='mote'?'moteShadow':a.kind];
    gl.bindVertexArray(mesh.vao);
    gl.uniform1i(u.actor,actorCode(a.kind));gl.uniform3fv(u.actorOrigin,a.origin);
    gl.uniformMatrix3fv(u.actorBasis,false,a.basis);gl.uniform4fv(u.swimMotion,a.motion);
    gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
   }
   drawInstanceShadows(u.actor,cx,cz);
   gl.disable(gl.POLYGON_OFFSET_FILL);
   gl.useProgram(scene);gl.bindVertexArray(vao);
  }
 };
}
function actorCode(kind){
 return kind==='solaRig'||kind==='solaLite'?15:kind==='sola'?1:kind==='mote'?2:kind==='arch'?3:kind==='water'?4:kind==='facade'?5:kind==='medusa'?12:kind==='fan'?11:kind==='reef'?6:kind==='sprat'?10:8;
}
function abyssPass(gl,compile){
 function link(v,f){
  const p=gl.createProgram();
  gl.attachShader(p,compile(gl.VERTEX_SHADER,v));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  return p;
 }
 const pp=link(`#version 300 es
 out vec2 uv;
 void main(){vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=q;gl_Position=vec4(q*2.0-1.0,0.,1.);}`,
 `#version 300 es
 precision highp float;
 in vec2 uv;
 uniform sampler2D scene;
 uniform highp sampler2D depthMap;
 uniform vec4 waterLight;
 uniform vec4 rayAxes;
 uniform vec3 rayOrigin;
 uniform vec2 rayScale;
 // Integrate a squared cosine curtain along the visible path in solar
 // coordinates. The sinc terms average out distant bands without ray steps.
 float curtainMean(vec2 start,vec2 span,vec2 frequency,float offset){
  float phase=dot(start,frequency)+offset;
  float halfSpan=.5*dot(span,frequency);
  float mid=cos(phase+halfSpan);
  float sinc=abs(halfSpan)<.001?1.:sin(halfSpan)/halfSpan;
  return clamp(.375+sinc*(.5*mid+.125*(2.*mid*mid-1.)*cos(halfSpan)),0.,1.);
 }
 float broadShafts(vec2 start,vec2 span,float t){
  return curtainMean(start,span,vec2(.91,-.36),t*.19);
 }
 float crossingLight(vec2 start,vec2 span,float t){
  return curtainMean(start,span,vec2(.72,1.17),-t*.23);
 }
 float distanceAt(vec2 st){return .24/max(.0001,1.-texture(depthMap,st).r);}
 float contact(vec2 delta,float z){
  float gap=z-distanceAt(uv+delta);
  return smoothstep(.015,.16,gap)*(1.-smoothstep(.23,1.5,gap));
 }
 uniform vec2 texel;
 uniform float submerged;
 uniform float glow;
 uniform vec4 lampUV;
 uniform vec3 lampTint;
 float luma(vec3 x){return dot(x,vec3(.27,.64,.09));}
 vec4 resolveEdge(vec2 q){
  vec4 c=texture(scene,q);
  if(glow<.1)return c;
  float nw=luma(texture(scene,q+texel*vec2(-1.,1.)).rgb);
  float ne=luma(texture(scene,q+texel*vec2(1.,1.)).rgb);
  float sw=luma(texture(scene,q+texel*vec2(-1.,-1.)).rgb);
  float se=luma(texture(scene,q+texel*vec2(1.,-1.)).rgb);
  float mid=luma(c.rgb);
  float lo=min(mid,min(min(nw,ne),min(sw,se)));
  float hi=max(mid,max(max(nw,ne),max(sw,se)));
  if(hi-lo<max(.037,.12*hi))return c;
  vec2 dir=vec2(-nw-ne+sw+se,nw+sw-ne-se);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+.03125*(nw+ne+sw+se)+.008),vec2(-5.),vec2(5.))*texel;
  vec4 a=.5*(textureLod(scene,q-dir/6.,0.)+textureLod(scene,q+dir/6.,0.));
  vec4 b=.5*a+.25*(textureLod(scene,q-dir*.5,0.)+textureLod(scene,q+dir*.5,0.));
  float v=luma(b.rgb);
  return mix(c,v<lo||v>hi?a:b,.83);
 }
 // Marine snow: world-locked shells around the eye. Each shell samples one
 // jittered particle per grid cell at its own radius, so near layers slide
 // past far ones when the camera moves (parallax) and nothing is tied to the
 // screen. Particles fade in and out as the shell crosses them (soft sphere).
 vec3 snowHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
 float snowShell(vec3 o,vec3 d,float r,float cell,float chance,float angle,float t,float euclid,vec3 flow,float seed){
  float c=cell*r;
  vec3 q=(o+d*r-flow)/c;
  vec3 id=floor(q);
  vec3 h=snowHash(id+seed);
  if(h.z>chance)return 0.;
  vec3 centre=id+.32+.36*h.yzx+.11*sin(t*vec3(.53,.41,.47)+h*17.);
  float size=max(.0065*r,angle*r*1.25);
  float blob=1.-smoothstep(0.,size,length(q-centre)*c);
  float seen=1.-smoothstep(euclid-.35,euclid,r);
  return blob*blob*seen*(.55+.45*h.x)*(.72+.28*sin(t*1.3+h.y*60.));
 }
 out vec4 pixel;
 vec3 peak(vec3 p){return p*max(0.,max(p.r,max(p.g,p.b))-.53);}
 void main(){
  // Match the optical meniscus to the camera's crossing, without warping the HUD.
  vec2 sampleUV=uv;
  if(waterLight.w>0.&&glow>.1){
   float t=1.-waterLight.w;
   float x=uv.x*84.;
   float line=rayOrigin.y>=100.?1.14-1.35*t:1.35*t-.14;
   line-=sin(x*.19+t*6.)*.028+cos(x*.56-t*5.)*.009;
   float dist=uv.y-line;
   float strength=exp(-abs(dist)*28.)*waterLight.w;
   sampleUV+=vec2(.004*sin(x*.57+t*5.),.025*sin(dist*67.))*strength;
  }
  vec4 c=resolveEdge(clamp(sampleUV,texel,1.-texel));
  // Depth-of-field style distance softening: far geometry melts into the
  // water instead of showing facets and LOD edges; the playfield stays sharp.
  float focusBlur=0.;
  if(glow>.1){
   float zf=distanceAt(sampleUV);
   focusBlur=mix(smoothstep(120.,420.,zf),smoothstep(34.,92.,zf),submerged)*.72*glow;
   if(focusBlur>.01)c=mix(c,.5*(textureLod(scene,sampleUV,1.4)+textureLod(scene,sampleUV,2.3)),focusBlur);
  }
  if(glow>.1){
   // Lens fringing grows with distance from the centre; the middle of the
   // frame (and the HUD-critical area) stays untouched.
   vec2 fromCentre=uv-.5;
   float edge=dot(fromCentre,fromCentre);
   if(edge>.06){
    vec2 shift=fromCentre*texel*(edge-.06)*9.*glow;
    c.r=texture(scene,clamp(sampleUV+shift,texel,1.-texel)).r;
    c.b=texture(scene,clamp(sampleUV-shift,texel,1.-texel)).b;
   }
  }
  if(glow>.1){
   // Contrast-limited sharpening: restores texture detail lost to filtering and
   // edge smoothing. The clamp prevents halos around high-contrast edges.
   vec3 around=.25*(texture(scene,sampleUV+vec2(texel.x,0.)).rgb+texture(scene,sampleUV-vec2(texel.x,0.)).rgb
    +texture(scene,sampleUV+vec2(0.,texel.y)).rgb+texture(scene,sampleUV-vec2(0.,texel.y)).rgb);
   c.rgb=max(vec3(0.),c.rgb+clamp(c.rgb-around,vec3(-.07),vec3(.07))*(.6*glow*(1.-focusBlur)));
  }
  vec3 b=vec3(0.),farGlow=vec3(0.);float farAlpha=1.;
  if(glow>.1){
   // Two filtered mip levels instead of six full-resolution taps. Mip 1
   // retains the glint; mip 4 spreads the bloom over atmospheric haze.
   vec3 nearGlow=textureLod(scene,uv,1.5).rgb;
   vec4 farTap=textureLod(scene,uv,4.);farGlow=farTap.rgb;farAlpha=farTap.a;
   // A third, very wide lobe gives lamps and emissive accents a soft halo
   // that carries through the water, like a lens with real scatter.
   vec3 wideGlow=textureLod(scene,uv,6.).rgb;
   b=glow*(peak(nearGlow)*.70+max(farGlow-vec3(.30,.31,.39),vec3(0.))*.28+max(wideGlow-vec3(.20,.22,.28),vec3(0.))*.42);
  }
  // Keep the layer premultiplied for the panorama and native HUD.
  float a=clamp(c.a+max(b.r,max(b.g,b.b))*.52,0.,1.);
  vec3 rgb=c.rgb/max(.001,c.a);
  rgb=rgb*(1.065+.09*submerged)/(1.0+.11*rgb);
  float z=distanceAt(uv);
  if(glow>.1){
   // Mid-frequency clarity against the mip-4 haze: shapes separate from the
   // water around them without the halo of a full-resolution unsharp mask.
   vec3 haze=farGlow/max(.001,farAlpha);
   float lift=luma(rgb)-luma(haze);
   rgb*=1.+clamp(lift,-.09,.09)*1.25*glow*smoothstep(1.5,8.,z);
  }
  if(glow>.1&&z<54.){
   vec2 r=texel*clamp(97./z,2.,12.);
   float ao=contact(r,z)+contact(-r,z)+contact(vec2(r.x,-r.y),z)+contact(vec2(-r.x,r.y),z);
   // A second radius picks up broad contacts at the base of walls and around the fins.
   vec2 axis=r*vec2(2.76,.79);
   vec2 perp=vec2(-axis.y,axis.x);
   float broad=glow>.85?contact(axis,z)+contact(-axis,z)+contact(perp,z)+contact(-perp,z):0.;
   float shade=min(.43,(glow>.85?.087:.103)*ao+.049*broad);
   rgb*=1.-shade*vec3(1.,.86,.68);
  }
  if(submerged>.0){
   vec3 unfiltered=rgb;
   float t=waterLight.x;
   vec2 screen=(uv-vec2(.5,.51))*rayScale;
   float ahead=rayAxes.w+screen.y*rayAxes.z;
   vec3 ray=vec3(screen.x*rayAxes.y+ahead*rayAxes.x,screen.y*rayAxes.w-rayAxes.z,ahead*rayAxes.y-screen.x*rayAxes.x);
   vec2 solar=vec2(.51,.32);
   vec2 start=rayOrigin.xz+solar*rayOrigin.y,stepUV=ray.xz+solar*ray.y;
   float rayLength=sqrt(1.+dot(screen,screen));
   float distanceLit=min(z*rayLength,39.);
   float shafts=broadShafts(start,stepUV*(distanceLit/rayLength),t);
   float scatter=(.012+.20*shafts)*smoothstep(1.,39.,distanceLit)*(.18+.82*uv.y*uv.y);
   if(glow>.1){
    vec2 span=stepUV*(distanceLit/rayLength);
    float crossBeam=crossingLight(start,span,t);
    // A thin layer of suspended sediment catches the fine crests.
    // Fade it in only once the visible ray reaches that layer.
    vec2 q=start+stepUV*(19./rayLength);
    vec2 f=.5+.5*cos(vec2(dot(q,vec2(.91,-.36))+.19*t,dot(q,vec2(.72,1.17))-.23*t));
    vec2 crest=f*f;crest*=crest;
    float ribbons=dot(crest,vec2(.24,.16))*smoothstep(13.,24.,distanceLit);
    float veil=.014+.13*shafts+.11*crossBeam+.15*shafts*crossBeam+ribbons;
    float aperture=pow(max(0.,.5+.5*cos(dot(q,vec2(.33,-.18))+t*.11)),4.);
    veil+=aperture*(.19+.44*crossBeam)*smoothstep(6.,29.,distanceLit);
    float midDepth=max(0.,100.-(rayOrigin.y+ray.y*(.5*distanceLit/rayLength)));
    // Shafts are strongest in the lit shallows and thin out with depth.
    float shaftFade=mix(.07,1.,exp(-midDepth*${atmosphere.shaftFall}));
    float volume=veil*(1.-exp(-distanceLit*.054))*(.12+.88*waterLight.z)*shaftFade*(1.+.3*waterLight.z);
    scatter*=.4+.6*shaftFade;
    rgb+=vec3(.25,.68,.78)*volume*(.28+.86*uv.y*uv.y);
    scatter*=.52;
   }
   // Suspended plankton, softened against opaque geometry.
   vec2 g=uv*vec2(23.,14.)+vec2(.28*sin(t*.18+uv.y*6.)+waterLight.y*4.,-t*.17);
   vec2 id=floor(g);
   float seed=fract(sin(dot(id,vec2(21.33,78.51)))*4375.13);
   vec2 delta=fract(g)-(.14+.72*fract(vec2(seed,seed*33.1)));
   float mote=(1.-smoothstep(.003,.012+.023*seed,length(delta)))*smoothstep(.43,1.,seed);
   rgb+=vec3(.48,.84,1.)*mote*.56*smoothstep(2.,11.,z);
   rgb+=vec3(.26,.86,1.)*scatter*(.54+.46*waterLight.z);
   if(glow>.1){
    // Marine snow with parallax, then the depth colour-absorption curve.
    vec3 dn=ray/rayLength;
    float distanceEye=z*rayLength;
    float angle=max(texel.x*rayScale.x,texel.y*rayScale.y);
    vec3 flow=vec3(${atmosphere.drift.map(v=>v.toFixed(3)).join(',')})*t+vec3(1.3*sin(t*.11),0.,1.1*cos(t*.09));
    float snow=0.;
${atmosphere.snow.map((l,i)=>`    snow+=snowShell(rayOrigin,dn,${l.r.toFixed(2)},${l.cell.toFixed(3)},${l.chance.toFixed(2)},angle,t,distanceEye,flow,${i*17+3}.)*exp(-${l.r.toFixed(2)}*.045);`).join('\n')}
    float camDepth=max(0.,100.-rayOrigin.y);
    float lit=.2+.8*waterLight.z*exp(-camDepth*.016);
    rgb+=vec3(.74,.9,1.)*snow*lit*.82*glow;
    float seen=clamp(100.-(rayOrigin.y+ray.y*min(z,60.)),0.,400.);
    float column=max(0.,.5*(camDepth+seen)-${atmosphere.shallow.toFixed(1)});
    vec3 absorbed=exp(-column*vec3(${atmosphere.absorb.map(v=>v.toFixed(4)).join(',')}))*exp(-column*${atmosphere.darken.toFixed(4)});
    absorbed=mix(vec3(1.),absorbed,.9);
    // Near-field colour: what Sola's fill and the local lamps reach (about two
    // body lengths past the camera) keeps more of its own red and gold, so
    // depth reads as warm-near, blue-far instead of one navy wash.
    float nearField=1.-smoothstep(10.,32.,z);
    absorbed=mix(absorbed,mix(vec3(1.),absorbed,.42),nearField*smoothstep(20.,70.,camDepth));
    // Emissive and bloomed pixels keep their colour; only lit surfaces lose red first.
    rgb*=mix(absorbed,vec3(1.),smoothstep(.55,1.,luma(rgb)));
   }
   rgb*=mix(vec3(.64,.74,.87),vec3(1.08,1.06,1.),smoothstep(0.,.74,uv.y));
   float deep=1.-smoothstep(-21.,35.,rayOrigin.y);
   float pathLength=smoothstep(3.,39.,z);
   rgb*=mix(vec3(1.),vec3(.69,.85,1.03),deep*pathLength);
   rgb+=vec3(.01,.08,.105)*deep*mote*pathLength;
   rgb=mix(unfiltered,rgb,submerged);
  }
  if(lampUV.z>.0){
   vec2 delta=(uv-lampUV.xy)/texel*lampUV.w;
   float halo=dot(delta,delta);
   if(halo<5.){
    float trans=smoothstep(-.3,.24,z-lampUV.z+.18)*smoothstep(-.25,.25,distanceAt(lampUV.xy)-lampUV.z+.23);
    vec3 radiance=lampTint*(.57*exp(-halo*7.)+.18*exp(-halo*1.83))*trans;
    rgb+=radiance;
    a=max(a,max(radiance.g,radiance.r));
   }
  }
  // A soft shoulder preserves colour in luminous corals and amber lamps.
  vec3 light=rgb+b*.43/max(.1,a);
  // Adapt to the broad scene luminance, not individual bright pixels.
  if(glow>.1){
   vec4 meter=textureLod(scene,vec2(.5),9.);
   float key=luma(meter.rgb)/max(.18,meter.a);
   light*=clamp(1.30-.85*key,.86,1.24);
   light=mix(light,light*light*(3.-2.*clamp(light,0.,1.)),.24);
  }
  vec3 knee=max(light-.71,vec3(0.));
  light=min(light,vec3(.71))+knee/(1.+knee*3.35);
  float luminance=luma(light);
  vec3 split=mix(vec3(.91,.995,1.065),vec3(1.075,1.022,.95),smoothstep(.15,.80,luminance));
  light=mix(vec3(luminance),light,1.065)*mix(vec3(1.),split,submerged*.82);
  // Vibrance: lift muted colours more than saturated ones, so coral, scarf and
  // lamps pop without pushing the blue water into neon.
  float chroma=max(light.r,max(light.g,light.b))-min(light.r,min(light.g,light.b));
  light=max(vec3(0.),mix(vec3(luma(light)),light,1.+.22*glow*(1.-smoothstep(.05,.35,chroma))));
  float vignette=1.-.23*smoothstep(.15,.64,length((uv-.5)*vec2(1.,.72)));
  vec3 graded=light*a*vignette;
  // Triangular-distributed dither (about +-1 level) breaks up banding in the
  // dark blue gradients of an 8-bit target without visible grain.
  vec2 px=uv/texel;
  float n1=fract(52.9829189*fract(dot(px,vec2(.06711056,.00583715))));
  float n2=fract(52.9829189*fract(dot(px+vec2(17.,31.),vec2(.06711056,.00583715))));
  graded+=(n1+n2-1.)*(1./255.)*a;
  pixel=vec4(clamp(graded,0.,a),a);
 }`);
 const loc=Object.fromEntries(['scene','texel','submerged','glow','depthMap','waterLight','rayAxes','rayOrigin','rayScale','lampUV','lampTint'].map(k=>[k,gl.getUniformLocation(pp,k)]));
 const buffer=gl.createFramebuffer(),color=gl.createTexture(),depth=gl.createTexture();
 let width=0,height=0,valid=false;
 // The copied textures are never attached to the active colour buffer.
 // Allocate lazily only for High near the surface and release on exit.
 let refBuffer=null,refColor=null,refDepth=null,refWidth=0,refHeight=0,refReady=false;
 const blank=gl.createTexture();
 gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,blank);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,blank);gl.activeTexture(gl.TEXTURE0);
 function releaseRefraction(){
  if(refBuffer)gl.deleteFramebuffer(refBuffer);
  if(refColor)gl.deleteTexture(refColor);
  if(refDepth)gl.deleteTexture(refDepth);
  refBuffer=refColor=refDepth=null;refWidth=refHeight=0;refReady=false;
 }
 return {
  get refractionBytes(){return refBuffer?refWidth*refHeight*8:0},
  copyOpaque(enabled){
   if(!enabled||!valid){if(refBuffer)releaseRefraction();
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,blank);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,blank);gl.activeTexture(gl.TEXTURE0);
    return false;
   }
   if(!refBuffer||refWidth!==width||refHeight!==height){
    releaseRefraction();
    refWidth=width;refHeight=height;refBuffer=gl.createFramebuffer();
    refColor=gl.createTexture();refDepth=gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER,refBuffer);
    for(const [unit,texture,format,kind,type,attachment,filter] of [
     [gl.TEXTURE4,refColor,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0,gl.LINEAR],
     [gl.TEXTURE5,refDepth,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.DEPTH_ATTACHMENT,gl.NEAREST]]){
     gl.activeTexture(unit);gl.bindTexture(gl.TEXTURE_2D,texture);
     gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,kind,type,null);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
     gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
     gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,texture,0);
    }
    refReady=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);gl.activeTexture(gl.TEXTURE0);
   }
   if(!refReady){gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);return false}
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,buffer);
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,refBuffer);
   gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
   gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,refColor);
   gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,refDepth);gl.activeTexture(gl.TEXTURE0);
   return true;
  },
  begin(w,h){
   if(width!==w||height!==h){
    width=w;height=h;
    gl.bindTexture(gl.TEXTURE_2D,color);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,Math.min(9,Math.floor(Math.log2(Math.max(w,h)))));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D,depth);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
    valid=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,valid?buffer:null);
   return valid;
  },
  end(under,detail){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(pp);
   gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color);
   if(detail>.1){
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_NEAREST);
   }else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   if(moteGlow){
    const {sx,sy,size,accent,depth:z}=moteGlow;
    gl.uniform4f(loc.lampUV,sx/width,1-sy/height,z,1/Math.max(1,size));
    gl.uniform3f(loc.lampTint,parseInt(accent.slice(1,3),16)/255,parseInt(accent.slice(3,5),16)/255,parseInt(accent.slice(5,7),16)/255);
   }else gl.uniform4f(loc.lampUV,0,0,0,0);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);gl.uniform1i(loc.depthMap,1);
   gl.activeTexture(gl.TEXTURE0);gl.uniform4f(loc.waterLight,preferences.motion?0:time,viewYaw,daylight(),preferences.motion?0:surf.wet/.62);
   gl.uniform4f(loc.rayAxes,yawSin,yawCos,pitchSin,pitchCos);
   gl.uniform3f(loc.rayOrigin,cam.x,cam.y,cam.z);
   gl.uniform2f(loc.rayScale,width/focal,height/focal);
   gl.uniform1i(loc.scene,0);gl.uniform2f(loc.texel,1/width,1/height);
   gl.uniform1f(loc.submerged,under);gl.uniform1f(loc.glow,detail);
   gl.drawArrays(gl.TRIANGLES,0,3);
  }
 };
}

// Match the production vertex deformation in CPU attachment and fallback
// poses. Calculations use model space, so camera direction cannot alter a pose.
function smoothUnit(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
function solaLocalPose(x,y,z,region,motion){
 const [beat,amp,stroke,neck]=motion,t=Math.max(0,-z-.12),phase=beat-1.25*t;
 const px=x,pz=z,roll=.095*Math.sin(phase-.7)*smoothUnit(t/1.35);
 const cr=Math.cos(roll),sr=Math.sin(roll);
 [x,y]=[cr*x-sr*y,sr*x+cr*y];
 const turn=neck*smoothUnit((pz-.15)/.65),ct=Math.cos(turn),st=Math.sin(turn);
 [x,z]=[ct*x+st*(z-.15),.15-st*x+ct*(z-.15)];
 const bend=t*t*amp*Math.sin(phase);
 y+=bend;z+=.06*Math.abs(bend);
 if(region===1){
  const reach=Math.max(0,Math.abs(px)-.35);
  y+=(stroke+.14*Math.sin(phase-2.8*reach))*reach;
  z+=reach*reach*.17*Math.cos(phase-.85);
 }
 if(region===2){
  const drive=Math.max(0,Math.min(1,amp*3));
  x+=(.16+(.073-.16)*drive)*t*Math.sin(beat*1.14-5*t);
  y+=(.15+(.077-.15)*drive)*t*Math.sin(beat-4*t)+.085*drive*t;
  z-=.105*drive*t*t;
 }
 if(region===4)y+=.145*Math.min(1,Math.abs(px)*1.13)*Math.sin(phase-.85);
 return [x,y,z];
}
function moteLocalPose(x,y,z,region,beat){
 const t=Math.max(0,-z-.12),pulse=beat-4*t,px=x;
 x+=3.8*t*t/(1+4*t*t)*Math.sin(pulse);
 if(region===1){const reach=Math.max(0,Math.abs(px)-.13);y+=.37*Math.sin(beat-3.1*reach+z*2)*reach}
 if(region===3)x+=.057*Math.sin(pulse-.6)*smoothUnit((-z-.42)/.33);
 if(region===5){const bend=smoothUnit((y-.14)/.29);x+=.066*Math.sin(beat*.58)*bend;z+=.036*Math.cos(beat*.58)*bend}
 return [x,y,z];
}
function drawAbyssFallback(name,at){
 const skin=name==='sola'&&typeof solaAssets!=='undefined'&&solaAssets;
 const model=skin?skin.low:abyssModels.fallback[name],v=model.vertices,ids=model.indices;
 const points=[],lights=[];
 for(let p=0;p<v.length;p+=12){
  let x=v[p],y=v[p+1],z=v[p+2];
  if(name==='mote')[x,y,z]=moteLocalPose(x,y,z,v[p+11],mote.beat);
  if(skin){
   const B=model.bindings,M=rig.palette,base=p/12*8;
   let dx=0,dy=0,dz=0;
   for(let j=base;j<base+4;j++){
    const weight=B[j+4];if(!weight)continue;
    const o=B[j]*16;
    dx+=weight*(M[o]*x+M[o+4]*y+M[o+8]*z+M[o+12]);
    dy+=weight*(M[o+1]*x+M[o+5]*y+M[o+9]*z+M[o+13]);
    dz+=weight*(M[o+2]*x+M[o+6]*y+M[o+10]*z+M[o+14]);
   }
   points.push(at(dx,dy,dz,-1));
  }else points.push(at(x,y,z,v[p+11]));
  const l=.57+.56*Math.max(0,v[p+4]*.86-v[p+3]*.41-v[p+5]*.28)+.18*(1-Math.abs(v[p+5]));
  lights.push(l);
 }
 const shadeColor=(r,g,b,l)=>'rgb('+[r,g,b].map(x=>Math.max(0,Math.min(255,Math.round(x*l*255)))).join(',')+')';
 // In software, project each indexed vertex once. Keep clipping and the
 // surface tint on their existing paths. No change to GPU submissions.
 if(cam.y<seaLevel&&typeof ImageData!=='undefined'&&littleEndian&&height<=leftEdge.length){
  const projected=new Array(points.length);
  for(let i=0;i<points.length;i++){
   const q=points[i],x=q[0]-cam.x,y=q[1]-cam.y,z=q[2]-cam.z;
   const f=x*yawSin+z*yawCos,w=f*pitchCos-y*pitchSin;
   if(w<.24)continue;
   projected[i]=[width*.5+(x*yawCos-z*yawSin)*focal/w,height*.49-(y*pitchCos+f*pitchSin)*focal/w,1/w];
  }
  for(let i=0;i<ids.length;i+=3){
   const ia=ids[i],ib=ids[i+1],ic=ids[i+2],a=projected[ia],b=projected[ib],c=projected[ic],k=ia*12;
   if(!a||!b||!c){
    if(a||b||c)polygon([points[ia],points[ib],points[ic]],shadeColor(v[k+6],v[k+7],v[k+8],lights[ia]),null,null,surface.skin);
    continue;
   }
   if((a[1]>.5&&Math.ceil(a[1]-.5)===Math.ceil(b[1]-.5)&&Math.ceil(a[1]-.5)===Math.ceil(c[1]-.5))||
     Math.max(a[0],b[0],c[0])<0||Math.min(a[0],b[0],c[0])>width||Math.max(a[1],b[1],c[1])<0||Math.min(a[1],b[1],c[1])>height)continue;
   const z=(1/a[2]+1/b[2]+1/c[2])/3;
   const light=v[k+10]===19?1.12:(lights[ia]+lights[ib]+lights[ic])*.316;
   const r=Math.min(255,Math.round(v[k+6]*light*255)),g=Math.min(255,Math.round(v[k+7]*light*255)),blue=Math.min(255,Math.round(v[k+8]*light*255));
   faces.push({points:[a,b,c],z,hero:drawingHero,ink:0xff000000|(blue<<16)|(g<<8)|r});
  }
  return;
 }
 for(let i=0;i<ids.length;i+=3){
  const a=ids[i],b=ids[i+1],c=ids[i+2],k=a*12;
  const normal=points[b].map((x,j)=>x-points[a][j]),v2=points[c].map((x,j)=>x-points[a][j]);
  const unit=[normal[1]*v2[2]-normal[2]*v2[1],normal[2]*v2[0]-normal[0]*v2[2],normal[0]*v2[1]-normal[1]*v2[0]];
  if(Math.hypot(...unit)<.00001)continue;
  const angle=Math.abs((unit[0]*.5+unit[1]*.83-unit[2]*.24)/Math.hypot(...unit));
  const color=shadeColor(v[k+6],v[k+7],v[k+8], v[k+10]===19?1.12:(lights[a]+lights[b]+lights[c])/3*(.82+.21*angle));
  polygon([points[a],points[b],points[c]],color,null,null,name==='arch'?surface.stone:surface.skin);
 }
}
// Decoration is independent of quest IDs and collision layout. Coordinates and
// orientation are pure functions of the stored seed, never frame timing.
function abyssLandmarkPose(seed,index){
 let bits=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
 bits=Math.imul(bits^(bits>>>16),0x7feb352d)>>>0;
 const plan=[[0,21],[0,113],[0,201],[0,288],[0,371],[0,462]][index];
 return {x:plan[0],z:plan[1]+(bits%7-3)*.26,turn:(bits%13-6)*.012};
}
function drawAbyssLandmarks(){
 if(choir||cam.y>seaLevel)return;
 if(renderer&&!economy&&preferences.quality!=='fast'&&cam.y<32){
  const gx=Math.floor(cam.x/6),gz=Math.floor(cam.z/6);
  for(let i=gx-5;i<=gx+5;i++)for(let j=gz-5;j<=gz+5;j++){
   const hash=worldSeed^Math.imul(i,7919)^Math.imul(j,719);
   const x=(i+.15+.7*random(hash))*6,z=(j+.08+.84*random(hash+3))*6;
   if(Math.abs(x)<2.9||Math.hypot(x-cam.x,z-cam.z)>28)continue;
   const y=bottomAt(x,z),d=Math.hypot(x-cam.x,y-cam.y,z-cam.z);
   if(d>28||!attends(x,y+.4,z,2,30)||blocked(x,z,.1,y+.5))continue;
   const a=Math.min(1,(28-d)/5)*(.53+.81*random(hash+9)),r=random(hash+6)*TAU;
   if(a<.03)continue;
   const c=Math.cos(r)*a,s=Math.sin(r)*a;
   renderer.reef(x,y-.035,z,r,c,s,a);
  }
 }
 // Seeded beds flank the ferry path, leaving its central lane clear.
 if(renderer&&cam.y<28&&Math.abs(cam.x)<40&&cam.z<65){
  for(let i=0;i<64;i++){
   const k=i*17+worldSeed,side=i%2?1:-1;
   const x=side*(3.28+random(k+2)*3.2),z=-5+random(k+4)*48;
   const y=bottomAt(x,z),d=Math.hypot(cam.x-x,cam.z-z);
   if(d>35||!attends(x,y+1,z,2,36))continue;
   const a=(.13+.48*random(k+6))*Math.min(1,(35-d)/6),r=random(k+11)*TAU;
   const c=Math.cos(r)*a,s=Math.sin(r)*a;
   renderer.kelp(x,y-.035,z,r,c,s,a);
  }
 }
 if(renderer&&cam.y<19&&cam.z<46&&cam.z>-30&&Math.abs(cam.x)<36){
  // Colonies grow along cracked kerbs, never in the main route.
  for(let i=0;i<(economy||preferences.quality==='fast'?12:38);i++){
   const k=worldSeed+i*73,side=i%2?1:-1,z=1+random(k+6)*24;
   const x=side*(4.14+random(k)*3.76),y=bottomAt(x,z);
   const d=Math.hypot(cam.x-x,cam.y-y,cam.z-z);
   if(d>33||!attends(x,y+1,z,2,34)||blocked(x,z,.12,y+.32))continue;
   const a=Math.min(1,(33-d)*.19)*(.52+.92*random(k+1)),r=random(k+2)*TAU;
   if(i%3===0)renderer.fan(x,y,z,r,a*Math.cos(r),a*Math.sin(r),a);
   else renderer.kelp(x,y,z,r,a*Math.cos(r),a*Math.sin(r),a);
  }
 }
 for(let i=0;i<6;i++){
  const {x,z,turn}=abyssLandmarkPose(worldSeed,i),y=.16,sn=Math.sin(turn),cs=Math.cos(turn);
  if(i===0&&attends(x,y+5,z,12,94)){
   const distance=Math.hypot(x-cam.x,y+5-cam.y,z-cam.z);
   if(renderer){
    const high=distance<39&&!economy&&preferences.quality!=='fast';
    renderer.actor(high?'exchangeHigh':'exchangeLow',[x,y,z],[cs,0,-sn,0,1,0,sn,0,cs],[0,0,0,0],[1,1,1],[.22,.8,.86]);
   }else if(distance<51)for(const side of [-1,1]){
    const tx=x+6.66*side*cs,tz=z-6.66*side*sn;
    box(tx,y,tz,3.16,8.19,3.16,['#204958','#163945','#35646a']);
    box(tx,y+8.19,tz,2.2,1.52,2.2,['#477777','#173f4c','#345965']);
    lantern(tx,y+10.2,tz,1,true);
   }
  }
  if(!attends(x,y+5,z,8,90)||(!renderer&&Math.hypot(x-p.x,z-p.z)>39))continue;
  const at=(a,b,c)=>[x+a*cs+c*sn,y+b,z-a*sn+c*cs];
  if(renderer)renderer.actor('arch',[x,y,z],[cs,0,-sn,0,1,0,sn,0,cs],[0,0,0,0],[1,1,1],[.32,.71,.56]);
  else drawAbyssFallback('arch',at);
  if(renderer&&Math.hypot(x-cam.x,z-cam.z)<58){
   const palette=[[.18,1.12,1.25],[1.24,.53,.19],[.59,.98,.46],[.82,.52,1.23],[1.21,.33,.41],[1.15,.88,.42]];
   for(const side of [-1,1])renderer.actor('seal'+i,at(0,7.23,1.12*side),[side*.85,0,0,0,.85,0,0,0,side*.85],[0,0,0,0],[1,1,1],palette[i]);
  }
  if(renderer&&!economy&&preferences.quality!=='fast'){
   // Three drifting bells in the open water above the ferry landing.
   for(let j=0;j<3;j++){
    const t=preferences.motion?0:time,k=i*29+j*5.2,beat=t*1.8+k;
    const px=x+(j===0?-1:1)*(3.1+1.24*Math.sin(t*.19+k));
    const py=5.7+j*.74+.48*Math.sin(t*.41+k)+.12*Math.sin(beat);
    const pz=z-6.4+j*2+.88*Math.cos(t*.23+k);
    const d=Math.hypot(px-cam.x,py-cam.y,pz-cam.z);
    if(d>45||d<1.6||!attends(px,py,pz,2,46))continue;
    const a=(j===0?.96:j===1?.59:.41)*Math.min(1,(45-d)/6,(d-1.6)/2);
    if(a>.02)renderer.actor('medusa',[px,py,pz],[a,0,0,0,a,0,0,0,a],[beat,0,0,0]);
   }
   for(let j=0;j<14;j++){
    const side=j%2?1:-1,k=worldSeed+i*121+j*21;
    const px=x+side*(3.28+random(k)*.84),pz=z-15+j*1.78+random(k+2);
    const py=bottomAt(px,pz),d=Math.hypot(px-cam.x,py-cam.y,pz-cam.z);
    if(d>32||!attends(px,py+.7,pz,2,35))continue;
    const a=(.45+.73*random(k+5))*Math.min(1,(32-d)/5);
    if(a<.03)continue;
    const r=(random(k+7)-.5)*1.7,c=Math.cos(r)*a,s=Math.sin(r)*a;
    renderer.fan(px,py,pz,r,c,s,a);
   }
  }
  if(renderer)for(const j of [-3,-2,-1,1,2,3]){
   const seed=(worldSeed^Math.imul(i+1,99371)^Math.imul(j,899177))>>>0;
   const side=Math.sign(j),px=x+side*(4.9+(seed%90)*.019),pz=z+j*.65+((seed>>>9)%200)*.014;
   if(!attends(px,y+1,pz,2.4,52)||Math.hypot(px-p.x,pz-p.z)>43)continue;
   const a=.87+((seed>>>20)%60)*.015;
   renderer.kelp(px,bottomAt(px,pz),pz,seed%32,a,0,a,true);
  }
 }
}

// Reconstruct world positions from the reciprocal-depth buffer, so mineral
// grain and animated caustics stick to floors, roofs and vertical walls.
function lightSeabed(image,depth,w,h,above){
 const pixels=image.data,t=preferences.motion?0:time,inv=1/focal;
 const cheap=preferences.quality==='fast'||renderScale<.81;
 for(let y=0;y<h;y++){
  const vertical=(h*.49-y)*inv,forward=pitchCos+vertical*pitchSin,up=vertical*pitchCos-pitchSin;
  for(let x=0,j=y*w;x<w;x++,j++){
   const iz=depth[j];if(iz<.012)continue;
   const d=1/iz,i=j*4,lateral=(x-w*.5)*inv;
   const wx=cam.x+(forward*yawSin+lateral*yawCos)*d,wz=cam.z+(forward*yawCos-lateral*yawSin)*d,wy=cam.y+up*d;
   const u=wx+wy*.61,v=wz+wy*.31;
   const grain=cheap?0:wind[((u*132&511)+((v*132&511)<<9))];
   const rock=wind[(u*27&511)+((v*27&511)<<9)];
   const ripple=above?0:windAt(u*14+t*7,v*14+t*5)+(cheap?0:.46*windAt(v*16-t*6,u*16));
   const light=above?0:.62/(1+135*ripple*ripple);
   let occlusion=0;
   if(x>4&&x<w-5&&y>4&&y<h-5){
    const limit=iz*1.14;
    if(depth[j-4]>iz*1.006&&depth[j-4]<limit)occlusion++;
    if(depth[j+4]>iz*1.006&&depth[j+4]<limit)occlusion++;
    if(depth[j-w*4]>iz*1.006&&depth[j-w*4]<limit)occlusion++;
    if(depth[j+w*4]>iz*1.006&&depth[j+w*4]<limit)occlusion++;
   }
   const k=1/(1+d*d*.0008),bright=pixels[i]>150;
   const strength=bright?.33:1;
   const shade=1+k*(strength*(.26*rock+.15*grain-.107*occlusion-.08)+light*.29);
   const lamp=bright&&pixels[i]>pixels[i+2]+12;
   const glow=light*k*strength;
   pixels[i]=pixels[i]*shade*(lamp?1.32:bright?1:.79)+glow*9;
   pixels[i+1]=pixels[i+1]*shade+glow*31;
   pixels[i+2]=pixels[i+2]*shade*(lamp?.72:1.04)+glow*33;
  }
 }
}

// Retain one latitude grid per LOD. Only the transforms and pigments change.
function primitiveBatch(gl,n,tube=false){
 const points=[],indices=[],rows=n/2,vao=gl.createVertexArray();
 if(tube){
  for(let j=0;j<4;j++)for(let i=0;i<n;i++){
   const a=2*Math.PI*i/n;
   points.push(Math.cos(a),j,Math.sin(a));
  }
  for(let i=0;i<n;i++){
   const l=(i+1)%n;
   indices.push(i,l,n+i,l,n+l,n+i);
   if(i>0&&i<n-1)indices.push(2*n,2*n+i,2*n+l,3*n,3*n+l,3*n+i);
  }
 }else for(let j=0;j<=rows;j++)for(let i=0;i<n;i++){
  const phi=Math.PI*j/rows,a=2*Math.PI*i/n,r=Math.sin(phi);
  points.push(r*Math.cos(a),Math.cos(phi),r*Math.sin(a));
  const k=j*n+i,l=j*n+(i+1)%n;
  if(j<rows)indices.push(k,l,k+n,l,l+n,k+n);
 }
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,12,0);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 for(const [i,size,offset] of [[5,4,0],[6,4,4],[7,3,8],[8,3,11],[9,3,14]]){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,68,offset*4);gl.vertexAttribDivisor(i,1);
 }
 let data=new Float32Array(17*256),used=0,capacity=0,uploaded=false;
 return {
  code:tube?9:7,
  add(x,y,z,k,a,b,c,r,top,mid,low){
   if(used===data.length){const next=new Float32Array(used*2);next.set(data);data=next}
   data.set([x,y,z,k,a,b,c,r,top[0],top[1],top[2],mid[0],mid[1],mid[2],low[0],low[1],low[2]],used);used+=17;
  },
  flush(keep=false){
   if(!used)return;
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
   if(capacity<data.byteLength){capacity=data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,capacity,gl.DYNAMIC_DRAW)}
   if(!uploaded){gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,used);uploaded=true;}
   gl.drawElementsInstanced(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0,used/17);if(!keep){used=0;uploaded=false}
  }
 };
}
