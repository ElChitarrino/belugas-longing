// Offline model source. +Z is the nose. All joint origins below are in bind space.
// Run `node tools/sola.cjs` from the project root: writes dist/assets/sola.glb and sola-low.glb.
const fs=require('node:fs'),tau=Math.PI*2;
const bones=[['Spine',-1,0,0,0],['Neck',0,0,.1,.33],['Melon',1,0,.14,.72],
 ['Lumbar',0,0,0,-.27],['Peduncle',3,0,-.02,-.88],['Tail',4,0,-.04,-1.45],
 ['Fluke.L',5,-.13,-.04,-1.63],['Fluke.R',5,.13,-.04,-1.63],
 ['Fin.L',0,-.39,-.17,.07],['Fin.R',0,.39,-.17,.07],
 ['Scarf',0,-.22,.55,-.10],['Fold',10,-.27,.53,-.57],['Hem',11,-.26,.5,-1.02],
 ['Armor',0,0,.42,.13]];
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const mix=(c,d,t)=>c.map((x,i)=>x+(d[i]-x)*t);
const add3=(a,b,s=1)=>a.map((x,i)=>x+b[i]*s),sub3=(a,b)=>a.map((x,i)=>x-b[i]);
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm3=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)},dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function weights(x,y,z,r){
 if(r===1)return [0,x<0?8:9,clamp((Math.abs(x)-.35)/.2)];
 if(r===4)return [5,x<0?6:7,clamp((Math.abs(x)-.06)/.55)];
 if(r===2)return z>-.54?[10,11,clamp((-z-.14)/.4)]:[11,12,clamp((-z-.54)/.54)];
 if(r===3)return [0,13,1];
 if(z>.65)return [1,2,clamp((z-.65)/.25)];
 if(z>.22)return [0,1,clamp((z-.22)/.43)];
 if(z>-.78)return [0,3,clamp((-z-.2)/.58)];
 if(z>-1.32)return [3,4,clamp((-z-.78)/.54)];
 return [4,5,clamp((-z-1.32)/.25)];
}

// ---- Body: side-view dorsal and ventral lines plus half width, in metres.
// Peduncle keel, full shoulders, a soft neck, the domed melon and a short rostrum. The melon follows the cover art: a smooth,
// modest forehead that rises only a little above the back and slopes into a short, gentle beak (soft knee at z=1.33).
const Z0=-1.80,Z1=1.485;
const lines=[
 [-1.80,.000,-.080,.030],[-1.62,.040,-.130,.055],[-1.40,.105,-.180,.090],[-1.10,.205,-.230,.170],
 [-.75,.330,-.310,.300],[-.35,.455,-.395,.430],[.05,.525,-.440,.520],[.30,.540,-.430,.545],
 [.50,.505,-.385,.500],[.66,.525,-.350,.478],[.84,.565,-.315,.470],[.98,.595,-.290,.462],
 [1.08,.600,-.268,.450],[1.17,.558,-.238,.405],[1.235,.475,-.200,.340],[1.29,.375,-.168,.270],
 [1.335,.275,-.138,.215],[1.39,.195,-.108,.160],[1.44,.125,-.080,.105],[1.485,.050,-.060,.060]];
function hermite(z,col){
 const k=lines,n=k.length;let i=0;while(i<n-2&&z>k[i+1][0])i++;
 const z0=k[i][0],z1=k[i+1][0],h=z1-z0,t=Math.max(0,Math.min(1,(z-z0)/h));
 const slope=j=>j<=0?(k[1][col]-k[0][col])/(k[1][0]-k[0][0]):j>=n-1?(k[n-1][col]-k[n-2][col])/(k[n-1][0]-k[n-2][0]):(k[j+1][col]-k[j-1][col])/(k[j+1][0]-k[j-1][0]);
 const t2=t*t,t3=t2*t;
 return (2*t3-3*t2+1)*k[i][col]+(t3-2*t2+t)*h*slope(i)+(-2*t3+3*t2)*k[i+1][col]+(t3-t2)*h*slope(i+1);
}
function section(z){
 const top=hermite(z,1),bot=hermite(z,2),w=hermite(z,3),c=(top+bot)/2;
 // Round the snout and the tail stock with elliptical caps.
 const nose=z>Z1-.075?Math.sqrt(Math.max(.0004,1-((z-(Z1-.075))/.0765)**2)):1;
 const stock=z<Z0+.04?Math.sqrt(Math.max(.04,1-((Z0+.04-z)/.045)**2)):1;
 const cap=nose*stock;
 return [c,(top-c)*cap,w*cap];
}
// Eye placement is shared by the skin (orbit bulge), the eyeball, lids and the shader.
const EYE={z:.935,y:.075};
function rawBody(z,a,inflate=0){
 const [c,h,w]=section(z),s=Math.sin(a),co=Math.cos(a);
 const x=w*s*(1+.045*s*s)/1.045,y=c+h*co;
 const ns=norm3([s/w,co/h,0]);
 let d=inflate;
 // Low dorsal ridge instead of a fin: a broad rise with a narrow crest line.
 const ridge=Math.exp(-(((z+.62)/.42)**2));
 d+=.030*ridge*Math.max(0,co)**10+.011*ridge*Math.exp(-((s/.075)**2))*(co>0?co:0);
 // Flexible neck: three soft folds, strongest across the nape and sides.
 let folds=0;for(const k of [.435,.50,.565])folds+=Math.exp(-(((z-k-.025*s*s)/.019)**2));
 d-=.0075*folds*(.3+.7*Math.max(0,co*.6+.4));
 // A gentle orbit bulge round each eye.
 const eyeA=((y-EYE.y)/.08)**2+((z-EYE.z)/.1)**2;d+=.010*Math.exp(-eyeA)*Math.abs(s)**4;
 // Lower jaw: a faint fullness under the mouth line.
 d+=.008*smooth(1.0,1.2,z)*(1-smooth(1.38,1.48,z))*Math.exp(-(((co+.62)/.25)**2));
 return [x+ns[0]*d,y+ns[1]*d,z];
}
// Warp the length so the neck, melon, rostrum and tail stock get more rows.
const warp=(()=>{
 const N=4000,zs=[],cdf=[0];let sum=0;
 const dens=z=>1+2.2*Math.exp(-(((z-.5)/.12)**2))+1.6*Math.exp(-(((z-1.18)/.2)**2))+1.1*Math.exp(-(((z+1.72)/.1)**2))+2.0*Math.exp(-(((z-1.46)/.04)**2));
 for(let i=0;i<=N;i++)zs.push(Z0+(Z1-Z0)*i/N);
 for(let i=1;i<=N;i++){sum+=.5*(dens(zs[i])+dens(zs[i-1]))*(zs[i]-zs[i-1]);cdf.push(sum)}
 return u=>{const t=u*sum;let lo=0,hi=N;while(hi-lo>1){const m=(lo+hi)>>1;if(cdf[m]<t)lo=m;else hi=m}const f=(t-cdf[lo])/((cdf[hi]-cdf[lo])||1);return zs[lo]+(zs[hi]-zs[lo])*f};
})();
const ZA=Z0+.0015,ZB=Z1-.0015;
const bodyZ=u=>Math.max(ZA,Math.min(ZB,warp(u)));
// Angle on the given flank (+1 right, -1 left) where the surface reaches height y.
function angleAt(z,y,side){
 const [c,h]=section(z),co=Math.max(-.96,Math.min(.96,(y-c)/h)),a=Math.acos(co);
 return side>0?a:tau-a;
}
function surfaceNormal(z,a){
 const e=.0006,p=rawBody(z,a);
 const dz=sub3(rawBody(z+e,a),rawBody(z-e,a)),da=sub3(rawBody(z,a+e),rawBody(z,a-e));
 let n=norm3(cross3(da,dz));const ns=[Math.sin(a),Math.cos(a),0];
 if(dot3(n,ns)<0)n=n.map(v=>-v);return [p,n];
}

function sculpt(scale){
 const data={P:[],N:[],C:[],J:[],W:[],S:[],R:[],I:[]};
 function patch(n,m,fn,color,kind=15,region=0){
  n=Math.max(2,Math.round(n*scale));m=Math.max(5,Math.round(m*scale));const start=data.P.length/3;
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const u=i/n,v=j/m,a=fn(u,v),d=.0002;
   const diff=(p,q)=>p.map((x,k)=>x-q[k]);
   const [x,y,z]=diff(fn(clamp(u+d),v),fn(clamp(u-d),v)),[l,h,k]=diff(fn(u,clamp(v+d)),fn(u,clamp(v-d)));
   let normal=[y*k-z*h,z*l-x*k,x*h-y*l],len=Math.hypot(...normal);
   if(len<1e-12){normal=[0,1,0];len=1}
   const [b,c,w]=weights(...a,region);
   data.P.push(...a);data.N.push(...normal.map(q=>q/len));data.C.push(...(typeof color==='function'?color(u,v):color),1);
   data.J.push(b,c,0,0);data.W.push(1-w,w,0,0);data.S.push(kind);data.R.push(region);
   if(i<n&&j<m){const t=start+i*(m+1)+j;data.I.push(t,t+m+1,t+1,t+1,t+m+1,t+m+2)}
  }
 }
 // Tube along a surface curve: rings built in the local normal/binormal frame.
 function tube(n,m,curve,radius,color,kind=15,region=0,inset=0){
  const frame=t=>{const [p,nn]=curve(t),e=.002,q=sub3(curve(Math.min(1,t+e))[0],curve(Math.max(0,t-e))[0]);const T=norm3(q),B=norm3(cross3(T,nn)),Nn=cross3(B,T);return [p,Nn,B]};
  patch(n,m,(u,v)=>{const [p,Nn,B]=frame(u),r=radius(u),a=tau*v;return add3(add3(p,Nn,r*Math.cos(a)-inset),B,r*Math.sin(a))},color,kind,region);
 }
 // Oriented ellipsoid: radii along the axes n, t1, t2.
 function ellipsoid(c,n,t1,r,col,kind,region=0,res=[14,20],bump=null){
  const t2=cross3(n,t1);
  patch(res[0],res[1],(u,v)=>{const a=.002+u*(Math.PI-.004),b=v*tau,k=bump?bump(a,b):1;
   return [0,1,2].map(i=>c[i]+k*(r[0]*Math.cos(a)*n[i]+r[1]*Math.sin(a)*Math.cos(b)*t1[i]+r[2]*Math.sin(a)*Math.sin(b)*t2[i]))},col,kind,region);
 }

 // Colouring: clean white belly, ivory melon, soft blue-grey saddle and tail stock.
 const bodyColor=(z,a)=>{
  const s=Math.sin(a),co=Math.cos(a),b=.5-.5*co;
  const wash=.018*Math.sin(9*z+Math.sin(3*a))+.012*Math.cos(23*z+5*a);
  let c=mix([.80+wash,.865+wash,.915+wash],[.975,.98,.985],smooth(.30,.75,b));
  c=mix(c,[.68,.76,.84],.40*smooth(-1.5,-1.0,z)*(1-smooth(.15,.6,z))*(1-smooth(.15,.45,b)));
  c=mix(c,[.965,.952,.928],.55*smooth(.72,1.0,z)*(1-smooth(.45,.75,b))*(1-smooth(1.28,1.36,z)));
  c=mix(c,[.80,.84,.88],.30*smooth(1.36,1.47,z));
  c=mix(c,[.62,.70,.78],.38*smooth(-1.25,-1.72,z));
  // a dark freckle patch on the right of the melon
  if(s>0){const d2=((z-1.14)/.07)**2+((co+.1)/.2)**2;c=mix(c,[.40,.46,.53],.55*Math.exp(-d2));
   // a nick of dark pigment above the right flipper root
   const d3=((z-.07)/.05)**2+((co+.25)/.1)**2;c=mix(c,[.45,.50,.57],.7*Math.exp(-d3));}
  return c;
 };
 patch(176,84,(u,v)=>rawBody(bodyZ(u),v*tau),(u,v)=>bodyColor(bodyZ(u),v*tau));

 // Pectoral fins: broad paddles, swept back with a slight upturn at the tip.
 for(const side of [-1,1]){
  patch(30,24,(t,v)=>{
   const a=tau*v,s=Math.sin(a),co=Math.cos(a),g=Math.sqrt(1-.996*t**3);
   const chord=(.165+.065*Math.sin(Math.PI*t*.85))*g,thick=.042*(1-.6*t)*Math.sqrt(g);
   const x=side*(.36+.70*t),y=-.15-.24*t+.11*t**3,z=.10-.24*t**1.4;
   return [x,y+thick*co*(.72+.28*s)+.12*chord*s,z+chord*s+.03*t*t*co];
  },(t,v)=>mix([.88,.91,.94],[.76,.82,.87],smooth(.2,1,t)),16,1);
 }
 // Flukes: swept leading edge, S-curved trailing edge, central notch.
 for(const side of [-1,1]){
  patch(40,24,(t,v)=>{
   const a=tau*v,s=Math.sin(a),co=Math.cos(a),g=Math.sqrt(1-.996*t**2.4);
   const zc=-1.665-.31*t**1.3,hc=(.125+.105*Math.sin(Math.PI*t))*g;
   const trail=Math.max(0,-s),thick=.048*(1-.72*t)*(.55+.45*Math.max(0,s)+.25*(1-trail))*Math.sqrt(g);
   return [side*(.012+.92*t),-.045+.035*t*t+thick*co,zc+hc*s-.085*Math.sin(Math.PI*t)*trail*g+.04*Math.exp(-((t/.07)**2))*trail];
  },(t,v)=>{const s=Math.sin(tau*v),top=Math.cos(tau*v);return mix(mix([.70,.78,.86],[.88,.91,.94],smooth(.3,-.6,top)),[.56,.64,.73],.6*smooth(-.55,-.95,s)*smooth(.1,.4,t))},16,4);
 }

 // Eyes: a dark glossy eyeball set into the skin, a lid ring and a fold above it.
 const eyeInfo=[];
 for(const side of [-1,1]){
  const a=angleAt(EYE.z,EYE.y,side),[S,n]=surfaceNormal(EYE.z,a);
  const t1=norm3(sub3([0,0,1],n.map(q=>q*n[2]))),up=norm3(cross3(t1,n).map(q=>q*side));
  const view=norm3(add3(n,[0,0,.18]));
  ellipsoid(sub3(S,n.map(q=>q*.011)),view,t1,[.031,.037,.028],[.028,.026,.032],17,0,[14,20]);
  eyeInfo.push({side,S,n});
  // Lid ring: heavier upper lid, sits a touch proud of the skin.
  const ring=(u,v,R,r0,lift)=>{const b=u*tau,a=v*tau,dir=add3(t1.map(q=>q*Math.cos(b)),up.map(q=>q*Math.sin(b)));
   const heavy=1+.7*Math.max(0,Math.sin(b)),r=r0*heavy,c=add3(add3(S,dir,R*(1+.12*Math.max(0,Math.sin(b)))),n,lift);
   return add3(add3(c,n,r*Math.cos(a)),dir,r*Math.sin(a)*.8)};
  patch(26,10,(u,v)=>ring(u,v,.039,.0088,-.0055),(u,v)=>mix([.74,.80,.85],[.84,.88,.92],.5+.5*Math.sin(u*tau)),15,0);
  // Eyelid fold arc above the upper lid.
  tube(14,6,t=>{const b=.6+t*(Math.PI-1.2),dir=add3(t1.map(q=>q*Math.cos(b)),up.map(q=>q*Math.sin(b)));const p=add3(S,dir,.064);return [add3(p,n,-.004),n]},t=>.0045*Math.sin(Math.PI*t)**.6+.0004,[.62,.68,.74],15,0,.0015);
  // Mouth line with an upturned corner that reads as a smile.
  tube(40,6,t=>{const z=1.022+t*.448,ym=-.05+.088*(1-smooth(1.03,1.25,z)),aa=angleAt(z,ym,side);const [p,nn]=surfaceNormal(z,aa);return [p,nn]},
   t=>.0058*Math.sin(Math.PI*Math.min(1,t*1.15))**.45*(1-.4*t)+.0004,[.24,.29,.33],15,0,.0032);
 }
 // Blowhole: a shallow crescent on top of the head.
 tube(14,6,t=>{const s=2*t-1,z=.745+.02*s*s-.008,[,,w]=section(z),aa=Math.asin(Math.max(-1,Math.min(1,.055*s/w)));const [p,nn]=surfaceNormal(z,(aa+tau)%tau);return [p,nn]},
  t=>.0075*Math.sin(Math.PI*t)**.5+.0005,[.36,.43,.49],15,0,.004);

 // ---- Scarf: wrapped band with rolled hems, a soft knot, two long tails.
 const red=[.61,.045,.072],wine=[.36,.02,.05],gold=[.86,.60,.24],brass=[.92,.59,.22];
 patch(30,84,(u,v)=>{
  const a=v*tau,s=Math.sin(a),co=Math.cos(a);
  const zc=.07+.035*Math.sin(2*a)-.02*co,hw=.14+.02*Math.cos(a+.6),z=zc+hw*(1-2*u);
  const fold=.009*Math.cos(u*Math.PI*3+2.5*Math.sin(3*a+1))+.006*Math.sin(7*a+u*4);
  const hem=.010*(Math.exp(-(((u-.07)/.06)**2))+Math.exp(-(((u-.93)/.06)**2)));
  const off=.004+(.024+fold+hem)*Math.sin(Math.PI*u)**.35;
  return rawBody(z,a,off);
 },(u,v)=>{const a=v*tau,f=Math.cos(u*Math.PI*3+2.5*Math.sin(3*a+1));const c=red.map(x=>x*(.84+.16*f));return Math.abs(u-.16)<.035||Math.abs(u-.84)<.035?mix(c,wine,.7):c},18,3);
 // Knot: lumpy gathered cloth on the left shoulder.
 ellipsoid([-.22,.536,-.089],[0,1,0],[1,0,0],[.10,.15,.115],red,18,3,[16,24],(a,b)=>1+.10*Math.sin(2*b+3*a)+.06*Math.cos(5*b-2*a)+.05*Math.sin(9*b+a)*Math.sin(a));
 ellipsoid([-.22,.57,-.19],[0,0,-1],[1,0,0],[.036,.087,.078],brass,23,3,[10,18]);
 ellipsoid([-.22,.57,-.219],[0,0,-1],[1,0,0],[.021,.053,.047],[.035,.52,.52],17,3,[8,14]);
 for(const side of [-1,1]){
  const L=side<0?1.38:1.04;
  const center=t=>[-.245+side*(.075+.27*t)+.095*Math.sin(6*t),.546+.105*Math.sin(Math.PI*t)+.044*Math.sin(t*8)+side*.037*t,-.13-t*L];
  patch(64,14,(t,v)=>{
   const a=tau*v,f=Math.cos(a),sn=Math.sin(a),g=Math.sign(sn)*Math.abs(sn)**.5;
   const W=.07+.07*smooth(0,.25,t)+.022*Math.sin(Math.PI*t*2.2+side)+.02*smooth(.85,1,t);
   const tw=side*.35*Math.sin(Math.PI*t*1.3)+.25*Math.sin(5*t+side);
   const wd=[Math.cos(tw),Math.sin(tw),0],td=[-Math.sin(tw),Math.cos(tw),0];
   const ripple=.018*smooth(0,.4,t)*Math.sin(f*Math.PI*1.5+t*7+side)+.008*Math.sin(f*Math.PI*3.4-t*11);
   const bead=1+.7*Math.exp(-(((Math.abs(f)-.93)/.09)**2))+.9*Math.exp(-(((t-.955)/.022)**2));
   const th=.0085*bead*Math.sqrt(Math.max(.02,1-smooth(.968,1,t)));
   const C=center(t);
   return [C[0]+W*f*wd[0]+(ripple+th*g)*td[0],C[1]+W*f*wd[1]+(ripple+th*g)*td[1],C[2]+.02*f*f*t];
  },(t,v)=>{
   const f=Math.cos(tau*v),shade=.84+.16*Math.sin(f*Math.PI*1.5+t*7+side);
   if(Math.abs(t-.84)<.016||Math.abs(t-.90)<.012)return gold;
   const c=red.map(x=>x*shade);return Math.abs(f)>.9?mix(c,wine,.45):c;
  },18,2);
 }
 data.eyes=eyeInfo;
 return data;
}
function build(scale,name){
 const d=sculpt(scale),chunks=[],doc={asset:{version:'2.0',generator:'Beluga Studio'},scene:0,scenes:[{nodes:[0,bones.length]}],nodes:[],meshes:[],skins:[],accessors:[],bufferViews:[],animations:[],materials:[{name:'Polar ivory and woven silk',doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.4}}]};
 let offset=0;
 function add(arr,type,T=Float32Array,bounds=false){
  const n={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type],buf=Buffer.from(new T(arr).buffer),id=doc.accessors.length;
  const entry={bufferView:id,componentType:T===Float32Array?5126:5123,count:arr.length/n,type};
  if(bounds){entry.min=Array(n).fill(Infinity);entry.max=Array(n).fill(-Infinity);arr.forEach((v,i)=>{const f=Math.fround(v);entry.min[i%n]=Math.min(entry.min[i%n],f);entry.max[i%n]=Math.max(entry.max[i%n],f)})}
  doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:buf.length});doc.accessors.push(entry);
  const pad=Buffer.alloc((4-buf.length%4)%4);chunks.push(buf,pad);offset+=buf.length+pad.length;return id;
 }
 if(d.P.length/3>65535)throw Error('Too many vertices for 16-bit indices');
 const inv=[];
 bones.forEach(([name,parent,x,y,z],i)=>{
  const translation=[x,y,z].map((v,k)=>v-(parent<0?0:bones[parent][k+2]));
  doc.nodes.push({name,translation});if(parent>=0)(doc.nodes[parent].children??=[]).push(i);
  inv.push(1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1)
 });
 doc.nodes.push({name:'Sola',mesh:0,skin:0});doc.skins.push({joints:bones.map((_,i)=>i),skeleton:0,inverseBindMatrices:add(inv,'MAT4')});
 doc.meshes.push({primitives:[{attributes:{POSITION:add(d.P,'VEC3',Float32Array,true),NORMAL:add(d.N,'VEC3'),COLOR_0:add(d.C,'VEC4'),JOINTS_0:add(d.J,'VEC4',Uint16Array),WEIGHTS_0:add(d.W,'VEC4'),_SURFACE:add(d.S,'SCALAR'),_REGION:add(d.R,'SCALAR')},indices:add(d.I,'SCALAR',Uint16Array),material:0}]});
 const times=Array.from({length:17},(_,i)=>i/16),input=add(times,'SCALAR',Float32Array,true);
 for(const [name,amp,tilt,fin] of [['idle',.043,0,.12],['cruise',.17,0,.23],['sprint',.29,0,.08],['surface',.105,.045,.17],['rise',.18,.16,.27],['dive',.21,-.19,.16],['breach',.24,.29,.04],['landing',.25,-.28,.32],['turn',.17,.02,.36],['attack',.22,.26,.4],['hit',.12,-.23,.38],['recovery',.08,-.32,.42]]){
  const clip={name,channels:[],samplers:[]};
  for(let i=1;i<=12;i++){
   const keys=[];
   for(const f of times){
    const t=tau*f,axis=i>=6&&i<=9?2:0,angle=i<3?-.46*tilt+.026*Math.sin(t+.5*i):i<6?amp*Math.sin(t-(i-3)*.72)+tilt*.23:i<8?(i===6?-1:1)*amp*.61*Math.sin(t-2.1):i<10?(i===8?-1:1)*fin*Math.sin(t-1.5):.095*Math.sin(t*2-(i-10)*1.25);
    const q=[0,0,0,Math.cos(angle/2)];q[axis]=Math.sin(angle/2);keys.push(...q);
   }
   clip.channels.push({sampler:clip.samplers.length,target:{node:i,path:'rotation'}});clip.samplers.push({input,output:add(keys,'VEC4')});
  }
  doc.animations.push(clip);
 }
 doc.buffers=[{byteLength:offset}];let json=JSON.stringify(doc);json+=' '.repeat((4-json.length%4)%4);
 const header=(...n)=>Buffer.from(new Uint32Array(n).buffer);
 const out=Buffer.concat([header(0x46546c67,2,28+json.length+offset,json.length,0x4e4f534a),Buffer.from(json),header(offset,0x004e4942),...chunks]);
 fs.writeFileSync('dist/assets/'+name+'.glb',out);
 console.log(name,d.P.length/3,'vertices',d.I.length/3,'triangles',(out.length/1e6).toFixed(2),'MB');
 if(scale===1)for(const e of d.eyes)console.log(' eye',e.side,'surface',e.S.map(v=>v.toFixed(3)).join(','),'normal',e.n.map(v=>v.toFixed(3)).join(','));
}
build(1,'sola');build(.42,'sola-low');
