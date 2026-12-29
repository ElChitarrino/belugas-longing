'use strict';
let solaAssets=null;
function installSola(pair){
 for(const model of [pair.high,pair.low]){
  if(model.bones.map(b=>b.name).join('/')!=='Spine/Neck/Melon/Lumbar/Peduncle/Tail/Fluke.L/Fluke.R/Fin.L/Fin.R/Scarf/Fold/Hem/Armor')throw Error('Sola skeleton mismatch');
  for(const id of ['idle','cruise','sprint','turn','surface','rise','dive','breach','landing','attack','hit','recovery'])if(!model.clips[id]?.length)throw Error('Missing '+id);
 }
 solaAssets=pair;abyssModels.solaRig=pair.high;abyssModels.solaLite=pair.low;
}
const rig={palette:new Float32Array(14*16),world:new Float32Array(14*16),angles:new Float32Array(42),weights:{},fin:0,finV:0,cloth:0,clothV:0,turn:0,landing:0,recovery:0,air:false,speed:0};
function resetRig(){
 Object.assign(rig,{weights:{idle:1},fin:0,finV:0,cloth:0,clothV:0,turn:0,landing:0,recovery:0,air:false,speed:0});
}
function springRig(key,target,dt,k){
 const v=key+'V',x=rig[key]-target,b=rig[v]+k*x,e=Math.exp(-k*dt);
 rig[key]=target+(x+b*dt)*e;rig[v]=(rig[v]-k*b*dt)*e;
}
function advanceRig(dt,yawError){
 const sat=x=>Math.max(0,Math.min(1,x)),speed=Math.hypot(p.vx,p.vz),effort=sat(swimSpeed/11);
 if(rig.air&&!airborne)rig.landing=.46;
 rig.air=airborne;rig.landing=Math.max(0,rig.landing-dt);rig.recovery=Math.max(0,rig.recovery-dt);
 const turn=preferences.motion?0:Math.tanh(yawError*1.7);
 rig.turn=approach(rig.turn,turn,1-Math.exp(-dt*7));
 rig.speed=approach(rig.speed,speed,1-Math.exp(-dt*4));
 springRig('fin',preferences.motion?0:rig.turn*.38+.15*Math.sin(gait-.9)*effort,dt,10);
 springRig('cloth',preferences.motion?0:-rig.turn*.46+.16*Math.sin(gait*1.3)+.09*(effort-.5),dt,7);
 const fast=sat((swimSpeed-7)/8),surfaceWeight=sat((p.y-seaLevel+1.35)/.92);
 const target={idle:1-effort,cruise:effort*(1-fast),sprint:fast,turn:Math.abs(rig.turn)*.8,
  rise:sat(p.vy/9),dive:sat(-p.vy/9),surface:airborne?0:surfaceWeight*effort*2,breach:airborne?5:0,
  landing:rig.landing*9,attack:attack*13,hit:hurt>.78&&rig.recovery<=0?2:0,recovery:rig.recovery*5};
 const total=Object.values(target).reduce((a,b)=>a+b,0);
 for(const key in target)rig.weights[key]=approach(rig.weights[key]||0,target[key]/total,1-Math.exp(-dt*(key==='attack'?21:10)));
}
// Blend the authored clips into signed bone angles A (3 per bone). Shared by Sola and the other belugas.
function sampleClips(model,weights,phase,A){
 // The authored channels are single-axis, short-arc rotations. Blend their
 // signed angles, then compose the hierarchy once for both render passes.
 for(const [name,w] of Object.entries(weights)){
  if(w<.0005)continue;
  for(const {bone,times,keys} of model.clips[name]){
   const t=phase*times.at(-1);let j=1;while(j<times.length-1&&times[j]<t)j++;
   const f=(t-times[j-1])/(times[j]-times[j-1]),a=4*(j-1),b=4*j;
   for(let i=0;i<3;i++)if(keys[a+i]||keys[b+i])A[3*bone+i]+=w*2*Math.atan2(approach(keys[a+i],keys[b+i],f),approach(keys[a+3],keys[b+3],f));
  }
 }
}
// Compose the bone hierarchy from the angles A into world matrices W and the skin palette M.
function solveSkeleton(model,A,W,M){
 for(let i=0;i<model.bones.length;i++){
  const {parent,offset}=model.bones[i],o=i*16,k=parent*16;
  const x=A[3*i],y=A[3*i+1],z=A[3*i+2],a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
  const local=[e*c,f*c,-d,0,e*d*b-f*a,f*d*b+e*a,c*b,0,e*d*a+f*b,f*d*a-e*b,c*a,0,...offset,1];
  for(let col=0;col<16;col+=4)for(let row=0;row<4;row++){
   const j=o+col+row;
   W[j]=parent<0?local[col+row]:W[k+row]*local[col]+W[k+4+row]*local[col+1]+W[k+8+row]*local[col+2]+W[k+12+row]*local[col+3];
  }
  for(let col=0;col<16;col+=4)for(let row=0;row<4;row++){
   const j=o+col,I=model.inverse;M[j+row]=W[o+row]*I[j]+W[o+4+row]*I[j+1]+W[o+8+row]*I[j+2]+W[o+12+row]*I[j+3];
  }
 }
}
function rigPose(model,look){
 const {angles:A,world:W,palette:M}=rig;A.fill(0);
 const phase=(gait/TAU)%1;
 sampleClips(model,rig.weights,phase,A);
 // Secondary motion: the head leads and leans into turns, the flippers scull
 // and bank, and the scarf tails flutter harder the faster she swims.
 const live=preferences.motion?0:1,pace=Math.max(0,Math.min(1,rig.speed/12));
 A[4]=look*.65+rig.turn*.20;A[5]=-rig.turn*.07*live;A[7]=look*.35+rig.turn*.08;A[10]=-rig.turn*.24;A[13]=-rig.turn*.22;
 A[26]+=rig.fin+rig.turn*.12*live;A[29]+=rig.fin-rig.turn*.12*live;
 const scull=.06*live*(.3+.7*pace)*Math.sin(gait-1.2);A[24]+=scull;A[27]+=scull;
 if(typeof whipLash==='function')whipLash(A);
 if(typeof healPose==='function')healPose(A);
 if(typeof shotFx!=='undefined')shotFx.pose(A);
 if(typeof rollPose==='function')rollPose(A);
 const flutter=live*(.025+.06*pace);
 for(let i=10;i<13;i++){
  A[3*i+1]=rig.cloth*(1-.18*(i-10));A[3*i]+=.065+.03*Math.sin(gait-i)+flutter*Math.sin(gait*1.9-(i-10)*1.1);
  A[3*i+2]=flutter*.6*Math.sin(gait*1.6-(i-10)*1.3+.7);
 }
 solveSkeleton(model,A,W,M);
 return M;
}
function rigPoint(x,y,z,bone){
 const m=rig.palette,o=16*bone;
 return [0,1,2].map(j=>m[o+j]*x+m[o+j+4]*y+m[o+j+8]*z+m[o+j+12]);
}
// ---- Worn gear sits on the skin ----------------------------------------------------------------
// Gear is authored in Sola's bind pose. gearBones names the two bones that move the skin at a point (the same
// weights as `weights` in tools/sola.cjs), and gearPoint blends them, so a plate on the tail stock beats with the tail,
// a tusk follows the head and a gauntlet follows its flipper. Both glbs share the skeleton and the weights.
function gearBones(x,y,z){
 const t=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a))),ax=Math.abs(x);
 if(ax>.46&&y<-.05&&y>-.7&&z>-.35&&z<.35)return [0,x<0?8:9,t(ax,.35,.55)];       // pectoral flipper
 if(z>.65)return [1,2,t(z,.65,.9)];
 if(z>.22)return [0,1,t(z,.22,.65)];
 if(z>-.78)return [0,3,t(-z,.2,.78)];
 if(z>-1.32)return [3,4,t(-z,.78,1.32)];
 return [4,5,t(-z,1.32,1.57)];
}
function gearPoint(x,y,z){
 const [a,b,w]=gearBones(x,y,z),p=rigPoint(x,y,z,a);
 if(w<=0)return p;
 const q=rigPoint(x,y,z,b);
 return [p[0]+(q[0]-p[0])*w,p[1]+(q[1]-p[1])*w,p[2]+(q[2]-p[2])*w];
}
// The bind-pose body of both glbs as a function: side/up/forward of the skin at length z and angle a (0 = top, +PI/2 =
// right flank, PI = belly), pushed `off` metres outwards. It repeats the key profile of tools/sola.cjs (without the
// small bumps), so gear can be anchored on the surface instead of at a guessed height; tests/gear-fit.cjs compares it
// with the real vertices.
const SOLA_LINES=[
 [-1.80,.000,-.080,.030],[-1.62,.040,-.130,.055],[-1.40,.105,-.180,.090],[-1.10,.205,-.230,.170],
 [-.75,.330,-.310,.300],[-.35,.455,-.395,.430],[.05,.525,-.440,.520],[.30,.540,-.430,.545],
 [.50,.505,-.385,.500],[.66,.525,-.350,.478],[.84,.565,-.315,.470],[.98,.595,-.290,.462],
 [1.08,.600,-.268,.450],[1.17,.558,-.238,.405],[1.235,.475,-.200,.340],[1.29,.375,-.168,.270],
 [1.335,.275,-.138,.215],[1.39,.195,-.108,.160],[1.44,.125,-.080,.105],[1.485,.050,-.060,.060]];
function solaSection(z){
 const k=SOLA_LINES,n=k.length,zz=Math.max(-1.8,Math.min(1.485,z));let i=0;
 while(i<n-2&&zz>k[i+1][0])i++;
 const h=k[i+1][0]-k[i][0],t=Math.max(0,Math.min(1,(zz-k[i][0])/h)),t2=t*t,t3=t2*t;
 const col=c=>{
  const slope=j=>j<=0?(k[1][c]-k[0][c])/(k[1][0]-k[0][0]):j>=n-1?(k[n-1][c]-k[n-2][c])/(k[n-1][0]-k[n-2][0]):(k[j+1][c]-k[j-1][c])/(k[j+1][0]-k[j-1][0]);
  return (2*t3-3*t2+1)*k[i][c]+(t3-2*t2+t)*h*slope(i)+(-2*t3+3*t2)*k[i+1][c]+(t3-t2)*h*slope(i+1);
 };
 const top=col(1),bottom=col(2),w=col(3),c=(top+bottom)/2;
 const nose=zz>1.41?Math.sqrt(Math.max(.0004,1-((zz-1.41)/.0765)**2)):1,stock=zz<-1.76?Math.sqrt(Math.max(.04,1-((-1.76-zz)/.045)**2)):1,cap=nose*stock;
 return [c,(top-c)*cap,w*cap];
}
function solaSkin(z,a,off=0){
 const [c,h,w]=solaSection(z),s=Math.sin(a),co=Math.cos(a),nl=Math.hypot(s/w,co/h)||1;
 return [w*s*(1+.045*s*s)/1.045+s/w/nl*off,c+h*co+co/h/nl*off,z];
}
// ---- Other belugas (pod members, calves, convoy civilians) ----
// They share Sola's skinned model and clips but own their scratch buffers, so one frame can hold many
// poses (the renderer keeps a reference to the palette until it draws). Sola's scarf and armour bones
// are collapsed into the body, which hides the red scarf, its knot and the brass pin.
const BELUGA_SLOTS=24,BELUGA_HIDDEN=[10,14];
const belugaScratch=new Map();
// One scratch pose per beluga key (pod id plus member). The oldest key is recycled when more than
// BELUGA_SLOTS belugas have been seen, which only matters if that many are on screen at once.
function belugaScratchFor(key){
 let s=belugaScratch.get(key);
 if(s)return s;
 if(belugaScratch.size>=BELUGA_SLOTS){const old=belugaScratch.keys().next().value;s=belugaScratch.get(old);belugaScratch.delete(old);return belugaScratch.set(key,s).get(key)}
 return belugaScratch.set(key,{angles:new Float32Array(42),world:new Float32Array(224),palette:new Float32Array(224),weights:{idle:0,cruise:0,turn:0}}).get(key);
}
function belugaPose(model,key,pose){
 const s=belugaScratchFor(key);
 const A=s.angles,sat=x=>Math.max(0,Math.min(1,x));A.fill(0);
 const effort=sat(pose.effort??.3),turn=Math.max(-1,Math.min(1,pose.turn||0)),look=pose.look||0;
 const w=s.weights;w.idle=1-effort;w.cruise=effort;w.turn=Math.abs(turn)*.5;
 const total=w.idle+w.cruise+w.turn;w.idle/=total;w.cruise/=total;w.turn/=total;
 const gait=pose.gait||0;
 sampleClips(model,w,((gait/TAU)%1+1)%1,A);
 const live=preferences.motion?0:1,pace=sat(effort*1.2);
 A[4]=look*.65+turn*.20;A[5]=-turn*.07*live;A[7]=look*.35+turn*.08;
 const fin=live*turn*.38;
 A[26]+=fin+turn*.12*live;A[29]+=fin-turn*.12*live;
 const scull=.06*live*(.3+.7*pace)*Math.sin(gait-1.2+(pose.seed||0));A[24]+=scull;A[27]+=scull;
 solveSkeleton(model,A,s.world,s.palette);
 s.palette.fill(0,BELUGA_HIDDEN[0]*16,BELUGA_HIDDEN[1]*16);
 return s.palette;
}
