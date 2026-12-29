'use strict';
// Open-sea ecology (v108 round five). Zones, extra mixed packs, seabed structures,
// wreck salvage and terrain strata. Everything here draws from its OWN hash stream:
// oceanChunk() keeps one sequential roll() stream, so a single extra roll there would
// move every seeded find, rock and enemy after it. tests/ocean-gen.cjs guards that.
let oceanSolids=[];
// [name, German name]. The HUD zone label appends the name; ui.js localizes it.
const zoneNames=['Open water','Hunting ground','Kelp forest','Wreck field','Vent field'];
// Expected structures per 32-unit chunk and the kinds each zone draws from.
const zoneStructs=[
 {rate:.5,kinds:['spire','arch','pipe','glow','spire','bones']},
 {rate:.55,kinds:['spire','bones','wreck','arch','spire']},
 {rate:1.25,kinds:['kelp','kelp','kelp','glow','spire','kelp']},
 {rate:1.1,kinds:['wreck','sub','wreck','pipe','bones','wreck','spire']},
 {rate:1.15,kinds:['vent','vent','bones','glow','vent','spire']}
];
function oh(a,b,c=0,d=0){
 let h=(worldSeed^Math.imul(a|0,0x27d4eb2d)^Math.imul(b|0,0x165667b1)^Math.imul(c|0,0x9e3779b1)^Math.imul(d|0,0x85ebca6b))>>>0;
 h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39);h^=h>>>15;
 return (h>>>0)/4294967296;
}
function zoneNoise(x,z,salt,span){
 const gx=Math.floor(x/span),gz=Math.floor(z/span),fx=x/span-gx,fz=z/span-gz;
 const sx=fx*fx*(3-2*fx),sz=fz*fz*(3-2*fz);
 const a=oh(gx,gz,salt),b=oh(gx+1,gz,salt),c=oh(gx,gz+1,salt),d=oh(gx+1,gz+1,salt);
 const top=a+(b-a)*sx,bottom=c+(d-c)*sx;
 return top+(bottom-top)*sz;
}
function oceanZone(x,z){
 const a=zoneNoise(x,z,11,224),b=zoneNoise(x,z,29,288);
 if(a>.67)return 1;
 if(b>.75)return 3;
 if(b<.22)return 4;
 if(a<.19)return 2;
 return 0;
}
function zoneLabel(x,z){const k=oceanZone(x,z);return (k?' · '+zoneNames[k]:'')+(typeof biomeLabel==='function'?biomeLabel(x,z):'')}
// Same habitat-to-family table as seedPatrols (fauna.js) so ecology matches the reef.
const ecoFamilies=[[4,2,4,1,2],[3,0,3,2,4],[1,0,1,3,0]];
function ecoEnemy(role,rank,x,y,z,id,angle,i){
 return assignRole({x,y,z,homeX:x,homeY:y,homeZ:z,kind:'shark',sector:-1,boss:false,angle,flash:0,wind:0,lunge:0,cool:i*.24,ax:0,ay:0,az:0,oceanId:id},role,rank);
}
function seedEcology(chunk,cx,cz){
 const x0=cx*chunkSize,z0=cz*chunkSize,mx=x0+chunkSize/2,mz=z0+chunkSize/2;
 chunk.zone=oceanZone(mx,mz);chunk.structs=[];chunk.solids=[];chunk.salvage=[];
 if(offshore(mx,mz)<10)return;
 const key=cx+','+cz,tier=Math.min(5,Math.floor(Math.hypot(cx,cz)/4)),hab=chunk.habitat,zone=chunk.zone;
 const spot=(salt,margin=6)=>({x:x0+margin+oh(cx,cz,salt)*(chunkSize-2*margin),z:z0+margin+oh(cx,cz,salt+1)*(chunkSize-2*margin)});
 const rockY=(x,z,y)=>Math.max(y,...chunk.rocks.filter(r=>Math.abs(r.x-x)<r.rx+1&&Math.abs(r.z-z)<r.rz+1).map(r=>r.y+r.ry+1));
 const free=(x,z,r)=>offshore(x,z)>8&&!cityLotAt(x,z,r)&&!missionSites.some(t=>Math.hypot(t.x-x,t.z-z)<r+8)&&
  !chunk.rocks.some(k=>Math.hypot(k.x-x,k.z-z)<k.rx+r*.35)&&!(chunk.pod&&Math.hypot(chunk.pod.x-x,chunk.pod.z-z)<r+14)&&
  !(chunk.dive&&chunk.dive.points.some(q=>Math.hypot(q.x-x,q.z-z)<r*.5+5))&&
  ![...chunk.pack,...chunk.finds,chunk.witch,chunk.school].some(o=>o&&Math.hypot((o.homeX??o.x)-x,(o.homeZ??o.z)-z)<Math.min(r,4)+2.5);
 // Extra hunters: a hunting ground holds a mixed pack (leader plus escorts of another
 // family); elsewhere an occasional lone roamer. Base packs are never touched.
 const packs=zone===1?(oh(cx,cz,40)<.9?1:0)+(oh(cx,cz,41)<.3?1:0):oh(cx,cz,42)<.15?1:0;
 // Hunting-ground packs: 2-4 hunters, a second pack in the same chunk is a pair.
 for(let n=0;n<packs;n++){
  const at=spot(50+n*4,7);
  if(!free(at.x,at.z,3))continue;
  const row=ecoFamilies[hab],lead=row[Math.floor(oh(cx,cz,60+n)*5)],escort=row[Math.floor(oh(cx,cz,61+n)*5)];
  const count=zone===1?(n?2:3+Math.floor(oh(cx,cz,62+n)*3)):1;
  const elite=oh(cx,cz,63+n)<(zone===1?.28:.07);
  for(let i=0;i<count;i++){
   const angle=i*2.4,spread=2.2*Math.sqrt(i),x=at.x+Math.sin(angle)*spread,z=at.z+Math.cos(angle)*spread;
   const y=rockY(x,z,bottomAt(x,z)+2)+.3*(i%3);
   if(y>seaLevel-6)continue;
   const fam=i?escort:lead,variant=Math.min(5,i?Math.floor(oh(cx,cz,70+i+n)*(2+tier)):1+Math.min(tier,3)+(elite?1:0));
   const rank=1+tier*6+Math.floor(oh(cx,cz,80+i+n)*5)+(i?0:elite?6:2);
   const e=ecoEnemy(6*fam+variant,rank,x,y,z,'eco/'+key+'/'+n+'/'+i,oh(cx,cz,90+i)*TAU,i);
   if(!i&&elite){e.maxHp=e.hp=e.hp+2;e.eco='elite';e.elite2=true}
   chunk.pack.push(e);
  }
 }
 // Structures.
 const profile=zoneStructs[zone],want=Math.floor(profile.rate)+(oh(cx,cz,100)<profile.rate%1?1:0);
 for(let i=0;i<want;i++){
  const k=profile.kinds[Math.floor(oh(cx,cz,110+i)*profile.kinds.length)];
  const s=.8+oh(cx,cz,130+i)*.7,seed=Math.floor(oh(cx,cz,140+i)*65535),ang=oh(cx,cz,150+i)*TAU;
  const reach={wreck:6*s,sub:5*s,arch:6*s,pipe:11*s,kelp:4*s,bones:6*s,vent:2*s,glow:3*s,spire:2.4*s}[k];
  const tall={wreck:5.5*s,sub:3.5*s,bones:3*s,kelp:17,glow:2,pipe:2}[k]||0,hull=k==='wreck'||k==='sub'||k==='bones',tol=k==='spire'||k==='arch'||k==='vent'?12:k==='kelp'||k==='glow'||k==='pipe'?30:4.5;
  // Up to four candidate spots per structure; take the first flat-enough, free, deep-enough one.
  let at=null,y=0;
  for(let attempt=0;attempt<8&&!at;attempt++){
   const c=spot(200+i*5+attempt*19,8);
   if(!free(c.x,c.z,reach))continue;
   const c0=bottomAt(c.x,c.z);let lo=c0,hi=c0;const probe=Math.min(reach,6);
   for(let q=0;q<4;q++){const h=bottomAt(c.x+Math.cos(q*1.57)*probe,c.z+Math.sin(q*1.57)*probe);lo=Math.min(lo,h);hi=Math.max(hi,h)}
   if(hi-lo>tol||lo+tall>seaLevel-7&&tall)continue;
   at=c;y=hull?c0-.4:lo;
  }
  if(!at)continue;
  const st={k,x:at.x,y,z:at.z,s,seed,ang,h:0};
  if(k==='spire'){st.h=(7+oh(cx,cz,160+i)*11)*s;if(y+st.h>seaLevel-9)st.h=seaLevel-9-y;if(st.h<5)continue;chunk.solids.push({x:st.x,y:y+st.h*.5,z:st.z,rx:1.5*s,ry:st.h*.5,rz:1.5*s},{x:st.x,y:y+.6*s,z:st.z,rx:2.2*s,ry:1.2*s,rz:2.2*s})}
  else if(k==='arch'){
   st.h=(6+oh(cx,cz,160+i)*4)*s;st.gap=3.2*s;if(y+st.h+2>seaLevel-9)continue;
   for(const side of [-1,1])chunk.solids.push({x:st.x+Math.cos(ang)*st.gap*side,y:y+st.h*.5,z:st.z+Math.sin(ang)*st.gap*side,rx:1.5*s,ry:st.h*.5,rz:1.5*s});
   for(const f of [-.7,0,.7])chunk.solids.push({x:st.x+Math.cos(ang)*st.gap*f*1.2,y:y+st.h+.4*s,z:st.z+Math.sin(ang)*st.gap*f*1.2,rx:1.5*s,ry:1.1*s,rz:1.5*s});
  }else if(k==='wreck'||k==='sub'){
   const half=k==='wreck'?3.9*s:3.4*s,ry=k==='wreck'?1.5*s:1.0*s;
   st.h=ry*2;
   for(const f of [-.62,0,.62])chunk.solids.push({x:st.x+Math.cos(ang)*half*f,y:y+ry+.2,z:st.z+Math.sin(ang)*half*f,rx:half*.5,ry:ry*.8+.2,rz:half*.5});
   const deck=k==='wreck'?2.1*s:1.95*s;
   if(!chunk.salvage.length&&y+deck<seaLevel-8)chunk.salvage.push({x:st.x,y:y+deck+.4,z:st.z,id:'wreck/'+key+'/'+i,kind:'salvage',variant:Math.floor(oh(cx,cz,170+i)*3),label:'Sunken locker'});
  }else if(k==='vent'){st.h=(3+oh(cx,cz,160+i)*3)*s;if(y+st.h+6>seaLevel-9)continue;chunk.solids.push({x:st.x,y:y+st.h*.5,z:st.z,rx:1.0*s,ry:st.h*.5,rz:1.0*s},{x:st.x,y:y+.5*s,z:st.z,rx:1.7*s,ry:1.0*s,rz:1.7*s})}
  else if(k==='kelp')st.h=(10+oh(cx,cz,160+i)*7);
  else if(k==='pipe'){
   st.pts=[];for(let q=0;q<5;q++){const px=st.x+Math.cos(ang)*(q-2)*4.6*s,pz=st.z+Math.sin(ang)*(q-2)*4.6*s;st.pts.push([px,bottomAt(px,pz)+.55,pz])}
  }
  chunk.structs.push(st);
 }
 chunk.salvage=chunk.salvage.filter(f=>f.y<seaLevel-6);
 // Round 2: caldera seamounts (solids) and guardian lairs; both are stateless hashes (heat.js, guardians.js).
 if(typeof calderaSolids==='function')calderaSolids(chunk,cx,cz);
 if(typeof seedGuardians==='function')seedGuardians(chunk,cx,cz);
}
// ---------- drawing ----------
function structColors(st){
 if(st.cols)return st.cols;
 const rock=offshore(st.x,st.z)>0?seabedRockSet(st.x,st.z):(habitats[habitatAt(st.x,st.z)]?.rock??['#5a5146','#504b42','#3b3e39']).map(c=>sectorTint(c,st.x,st.z));
 return st.cols={rock,
  hull:['#6a5546','#54453a','#3d332d'].map(c=>sectorTint(c,st.x,st.z)),
  steel:['#5c6e6a','#44564f','#2f3d3b'].map(c=>sectorTint(c,st.x,st.z)),
  bone:['#d8d2c0','#b9b29c','#8f8977'],
  weed:['#3f7a4d','#2f6a41','#58935a'].map(c=>sectorTint(c,st.x,st.z))};
}
const structRadius={spire:3,arch:8,wreck:6,sub:5,bones:7,vent:3,pipe:12,kelp:5,glow:4};
// Emissive accent palettes: each kind gets its own colour so it reads by its lights at 420 m+.
const accent={worm:['#ff9fd8','#d8569e'],crystal:['#d9fbff','#7fd6f2'],lantern:['#e4ff9e','#9fd35a'],amber:['#ffd596','#d9954e'],
 window:['#dcfff4','#86d8c4'],mat:['#a8ffd8','#4fd8a4'],ember:['#ffb36a','#ff5a1e'],valve:['#ff7a5a','#b8322a'],valveOn:['#ffe08a','#ff9a3a'],
 float:['#f0ffb4','#b8e070']};
// Structures (stacks, arches, wrecks) take the seabed style of the ground they stand on: no weed on sand or lava.
function drawStruct(st){
 stoneStyle=st.styleOffset??(st.styleOffset=renderer&&offshore(st.x,st.z)>0?seabedKind(0,st.x,st.z):0);
 try{drawStructBody(st)}finally{stoneStyle=0}
}
function drawStructBody(st){
 const {k,x,y,z,s,seed,ang}=st;
 if(!attends(x,y+(st.h||2)*.5,z,(structRadius[k]||6)*s+(st.h||0)*.5,78))return;
 const far=economy||preferences.quality==='fast'||Math.hypot(x-cam.x,z-cam.z)>38,ca=Math.cos(ang),sa=Math.sin(ang);
 const at=(a,b,c)=>[x+ca*a-sa*c,y+b,z+sa*a+ca*c],col=structColors(st);
 const live=preferences.motion?0:1,t=time*live,floorAt=(q,bx,bz)=>(st.fl||(st.fl=[]))[q]??(st.fl[q]=bottomAt(bx,bz));
 // Small emissive point; `pulse` is 1 when motion is reduced (t frozen at 0 keeps it deterministic).
 const dot=(p,r,cols,det=5)=>mesh(p[0],p[1],p[2],r,r,r,cols,0,det,surface.light);
 // Side of the local z axis (structure's beam) that faces the camera: lit details go there when only one fits the budget.
 const face=(-sa*(cam.x-x)+ca*(cam.z-z))<0?-1:1;
 if(k==='spire'){
  const h=st.h,r=1.5*s;
  // Eroded sea stack: knobbly masses tapering to a leaning crown, a skirt of fallen blocks.
  const crown=crag(x,y-.4,z,r,h+.4,col.rock,seed,far,1.3,.42);
  if(!far)for(let q=0;q<3;q++){const a=at((q-1)*r*.85,0,r*(.95+.2*oh(seed,q,81))),bs=r*(.32+.18*oh(seed,q,82));mesh(a[0],a[1]+bs*.25,a[2],bs*1.2,bs*.8,bs,col.rock,seed+q*1.9,10,surface.stone)}
  // Tube-worm collar on the first ledge (a glowing rim just outside the column) and a crystal beacon at the tip.
  const lw=.94+.06*Math.sin(t*.9+seed);
  mesh(x,y+h*.49,z,r*1.1*lw,.15*s,r*1.1*lw,accent.worm,ang,far?6:8,surface.light);
  const cr=.9+.1*Math.sin(t*1.3+seed*.7);
  mesh(crown[0],y+h+.45*s,crown[2],.26*s*cr,.75*s,.26*s*cr,accent.crystal,ang,far?5:6,surface.light);
  return;
 }
 if(k==='arch'){
  const h=st.h,g=st.gap,r=1.5*s;
  for(const side of [-1,1]){
   const b=at(g*side,-.4,0);
   crag(b[0],b[1],b[2],r,h*.92,col.rock,seed+side*13,far,1.35,.8,5);
   // Lantern points on the inner face of each pillar outline the opening.
   dot(at(g*side-side*1.2*r,h*.42,0),.16*s,accent.lantern);
  }
  // Lintel: a sagging span of three knobbly blocks keyed into the pillar crowns.
  const top=at(0,h+.2*s,0);
  mesh(top[0],top[1],top[2],g*(far?1.28:.8),1.05*s,r*.9,col.rock,-ang,far?8:12,surface.stone);
  if(!far)for(const side of [-1,1]){const e=at(g*side*.78,h-.1*s,side*.12*s);mesh(e[0],e[1],e[2],g*.58,1.25*s,r*.95,col.rock,-ang+side*.25,12,surface.stone)}
  if(!far)for(let q=0;q<5;q++){
   const a=at((q-2)*g*.55,h-.3,r*.5),end=[a[0],a[1]-1.4-oh(seed,q)*1.6,a[2]];
   branch(a,end,.07,.03,'#3f6b4c',5,surface.plant);
   // Bulbs hang off two of the strands and swing slowly.
   if(q===1||q===3)dot([end[0]+Math.sin(t*.7+q)*.08,end[1]-.12,end[2]],.17*(.92+.08*Math.sin(t*1.1+q*2)),accent.lantern);
  }
  return;
 }
 if(k==='wreck'){
  const hull=col.hull;
  if(far){
   mesh(...at(0,1.05*s,0),4.2*s,1.25*s,1.55*s,hull,-ang,10,surface.metal);
   mesh(...at(0,1.95*s,0),3.7*s,.14*s,1.25*s,['#7a6a55','#5d4f40'],-ang,10,surface.metal);
  }else{
   // Lofted wooden hull lying with a list: planked from the bow back to a
   // ragged break, then bare ribs on a keel towards the stern.
   const L=3.9*s,B=1.55*s,D=2.2*s,roll=.16*(oh(seed,1,91)<.5?-1:1),cr=Math.cos(roll),sr=Math.sin(roll);
   const hp=(u,v,side)=>{
    const w=B*Math.sqrt(Math.max(0,1-u**4))*(u>0?1-.55*u*u:1),keel=u>.55?(u-.55)*1.4*s:0;
    const lat=side*w*Math.pow(Math.sin(v*1.5708),.55),up=-.25*s+keel+(D+.25*s*u*u-keel)*(1-Math.cos(v*1.5708));
    return at(u*L,up*cr-lat*sr+.15*s,up*sr+lat*cr);
   };
   const U=[-.5,-.3,-.1,.1,.3,.5,.7,.86,1],V=[0,.25,.5,.72,.88,1],nu=U.length,nv=V.length;
   for(const side of [-1,1]){
    const grid=U.map(u=>V.map(v=>hp(u,v,side)));
    // Smooth normals from central differences on the loft grid, turned away from the hull's centre line.
    const normal=U.map((u,i)=>V.map((v,j)=>{
     const A=grid[Math.min(nu-1,i+1)][j],P=grid[Math.max(0,i-1)][j],C=grid[i][Math.min(nv-1,j+1)],E=grid[i][Math.max(0,j-1)],q=grid[i][j],m=at(u*L,1.1*s,0);
     const du=[A[0]-P[0],A[1]-P[1],A[2]-P[2]],dv=[C[0]-E[0],C[1]-E[1],C[2]-E[2]];
     const n=[du[1]*dv[2]-du[2]*dv[1],du[2]*dv[0]-du[0]*dv[2],du[0]*dv[1]-du[1]*dv[0]];
     const l=(Math.hypot(n[0],n[1],n[2])||1)*(n[0]*(q[0]-m[0])+n[1]*(q[1]-m[1])+n[2]*(q[2]-m[2])<0?-1:1);
     return [n[0]/l,n[1]/l,n[2]/l];
    }));
    for(let i=0;i<nu-1;i++){
     // Broken top strakes along the ragged aft edge.
     const cut=i<2?nv-1-Math.floor(oh(seed,i+side*5,92)*3):nv-1;
     for(let j=0;j<cut;j++)polygon([grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]],hull[(i+j)%2],null,[normal[i][j],normal[i+1][j],normal[i+1][j+1],normal[i][j+1]],surface.metal);
    }
   }
   // Keel and bare ribs aft of the break; some ribs snapped short.
   branch(hp(-1,0,1),hp(-.45,0,1),.13*s,.13*s,'#4a3d33',6,surface.metal);
   for(const u of [-.92,-.74,-.56]){
    const snap=oh(seed,u*50,93)<.35;
    for(const side of [-1,1]){
     const p0=hp(u,0,side),p1=hp(u,.5,side),p2=hp(u,snap&&side>0?.78:1,side);
     branch(p0,p1,.1*s,.09*s,'#4a3d33',6,surface.metal);branch(p1,p2,.09*s,.07*s,'#4a3d33',6,surface.metal);
    }
   }
   // Deck beams over the bow half; a few are missing.
   for(let q=0;q<5;q++){
    if(oh(seed,q,94)<.3)continue;
    const u=-.4+q*.26,dk=at(u*L,2.05*s,0);
    mesh(dk[0],dk[1]+(q%2?.03:-.02)*s,dk[2],.17*s,.05*s,B*(.8-.5*u*u)*(.85+.2*oh(seed,q,95)),['#7a6a55','#5d4f40'],-ang+(oh(seed,q,96)-.5)*.3,8,surface.metal);
   }
   // Portholes set into the planking. The original lit/unlit pattern is kept.
   for(const side of [-1,1])for(let q=-2;q<=2;q++){
    const xs=q*1.3,lit=side>0&&Math.abs(q)<=1?((Math.round(xs/1.5)+seed)%2===0):(side<0&&q===0)||oh(seed,q*3+side,51)<.55;
    const ph=hp(.05+q*.2,.6,side*1.04);
    mesh(ph[0],ph[1],ph[2],.2*s,.2*s,.1*s,lit?accent.amber:['#2f2a24','#1c1a17'],-ang,lit?7:5,lit?surface.light:surface.metal);
   }
  }
  if(far)for(let q=-2;q<=2;q+=2)for(const side of [-1,1]){
   const a=at(q*1.1*s,2.15*s+oh(seed,q+9)*.5*s,side*1.18*s),b=at(q*1.1*s,.15*s,side*.45*s);
   branch(a,b,.09*s,.07*s,'#4a3d33',5,surface.metal);
  }
  branch(at(-.6*s,2*s,0),at(1.5*s,5.2*s,.5*s),.13*s,.07*s,'#5a4a3a',6,surface.metal);
  branch(at(.2*s,4.1*s,.1*s),at(.9*s,4.3*s,-1.8*s),.07*s,.05*s,'#5a4a3a',5,surface.metal);
  // Dim mast lantern with a slow flicker.
  dot(at(1.5*s,5.2*s,.5*s),.17*s*(.88+.12*Math.sin(t*3.1+seed)*Math.sin(t*1.7)),accent.amber);
  // The camera-side porthole stands in for the row when far.
  if(far)mesh(...at(0,1.35*s,face*1.57*s),.2*s,.2*s,.1*s,accent.amber,-ang,6,surface.light);
  for(let q=0;q<(far?1:3);q++)mesh(...at((q-1)*2.2*s,.3*s,(q%2?1:-1)*1.2*s),.7*s,.38*s,.7*s,['#4f7a58','#3a5f47'],0,8,surface.plant);
  return;
 }
 if(k==='sub'){
  // Cylindrical pressure hull with a round bow, a tapering tail cone and a streamlined sail.
  const hy=1.0*s,R=.95*s,steel=col.steel;
  branch(at(-2.3*s,hy,0),at(2.35*s,hy,0),R,R,steel[1],16,surface.metal);
  mesh(...at(2.35*s,hy,0),1.25*s,R,R,steel,-ang,16,surface.metal);
  branch(at(-2.3*s,hy,0),at(-3.55*s,hy+.05*s,0),R,.22*s,steel[1],16,surface.metal);
  mesh(...at(.7*s,hy+R+.32*s,0),.85*s,.62*s,.3*s,steel,-ang,12,surface.metal);
  tower(...at(.62*s,hy+R+.6*s,0),.26*s,.32*s,steel,8,1.05,ang);
  branch(at(.7*s,2.5*s,0),at(.9*s,3.3*s,0),.05*s,.04*s,'#3a4545',5,surface.metal);
  mesh(...at(3.4*s,1.1*s,0),.28*s,.28*s,.28*s,['#e3fff1','#8ad9b8'],0,8,surface.light);
  // Lit observation-window band along the beam (both sides near, the camera side far).
  for(const side of far?[face]:[-1,1])mesh(...at(-.3*s,1.18*s,side*.9*s),1.7*s,.075*s,.07*s,accent.window,-ang,far?6:8,surface.light);
  // Red running light on the antenna: blinks with motion, steady when motion is reduced.
  if(!live||(t*.7+seed*.137)%1<.22)dot(at(.9*s,3.38*s,0),.13*s,['#ff8a7a','#e0302a']);
  if(!far){
   // Weld seams, sail planes and a cross-shaped tail.
   for(const u of [-1.4,1.1])branch(at((u-.04)*s,hy,0),at((u+.04)*s,hy,0),R*1.02,R*1.02,steel[2],16,surface.metal);
   mesh(...at(.75*s,hy+R+.4*s,0),.3*s,.04*s,.95*s,steel,-ang,8,surface.metal);
   for(let q=0;q<3;q++){const a=q*TAU/3+seed;branch(at(-3.6*s,1.0*s,0),at(-3.75*s,1.0*s+Math.sin(a)*.8*s,Math.cos(a)*.8*s),.07*s,.05*s,'#4a4f4a',5,surface.metal)}
   mesh(...at(-3.0*s,1.55*s,0),.42*s,.62*s,.05*s,steel,-ang,6,surface.metal);
   mesh(...at(-3.0*s,hy,0),.42*s,.05*s,.75*s,steel,-ang,6,surface.metal);
  }
  return;
 }
 if(k==='bones'){
  const n=far?5:8;
  for(let q=0;q<n;q++){
   const a=at((q-(n-1)/2)*.78*s,.45*s,0);
   mesh(a[0],a[1],a[2],.3*s,.28*s,.3*s,col.bone,ang,7,surface.stone);
   // Bacterial mats on every other vertebra; a slow glow wave runs along the spine.
   if(far?q===1||q===3:q%2===1){const w=.86+.14*Math.sin(t*1.2-q*.8);mesh(a[0],a[1]+.24*s,a[2],.27*s*w,.07*s,.23*s*w,accent.mat,ang,5,surface.light)}
   if(q>0&&q<n-1){
    for(const side of [-1,1]){
     // Each rib is a tapering elliptic arc: out from the spine, up and curling back over the cage.
     const w=1-Math.abs(q-(n-1)/2)/((n-1)/2+.5),len=(2.5+w*2.3)*s,u=(q-(n-1)/2)*.78*s,segs=far?1:4;
     let prev=at(u,.5*s,side*.25*s);
     for(let j=1;j<=segs;j++){
      const f=j/segs,ph=-1.5708+f*(far?1.9:2.67);
      const next=at(u+f*f*.25*s,.5*s+len*.45*(1+Math.sin(ph)),side*(.25*s+len*.5*Math.cos(ph)));
      branch(prev,next,(.1-.07*(f-1/segs))*s,(.1-.07*f)*s,j%2?'#cfc8b3':'#c4bda8',far?5:6,surface.stone);
      prev=next;
     }
     if(!far&&q%2===0)dot(prev,.085*s,accent.mat,4);
    }
   }
  }
  const sk=at(-(n+1)/2*.78*s-.9*s,.8*s,0);
  mesh(sk[0],sk[1],sk[2],1.2*s,.7*s,.65*s,col.bone,-ang,10,surface.stone);
  if(!far){
   mesh(...at(-(n+1)/2*.78*s-1.7*s,.55*s,0),.9*s,.18*s,.5*s,['#c6bfa9','#9c9581'],-ang,8,surface.stone);
   // Bone worms wriggling on the crown of the skull.
   for(const side of [-1,1]){const wq=Math.sin(t*2.3+side)*.06*s;dot(at(-(n+1)/2*.78*s-.7*s+wq,1.48*s,side*.22*s),.07*s,accent.mat,4)}
   for(let q=0;q<3;q++){const a=at((q-1)*1.6*s,.2*s,1.4*s*(q%2?-1:1));mesh(a[0],a[1],a[2],.16,.1,.16,['#b9ffe2','#6fe8bc'],0,6,surface.light)}
  }
  return;
 }
 if(k==='vent'){
  const h=st.h;
  // Knobbly sulphide chimney with a side spout, both built up from mineral lumps.
  const crown=crag(x,y-.3,z,.95*s,h,['#3b3430','#5a463a','#2c2624'],seed,far,1.6,.85,5),vx=crown[0],vz=crown[2];
  if(!far)crag(x+.35*s,y+h*.8,z-.2*s,.45*s,h*.45,['#463a33','#6a5242','#463a33'],seed+5,true,1.2,.85);
  else tower(x+.35*s,y+h*.8,z-.2*s,.45*s,h*.45,['#463a33','#6a5242'],6,1.3,ang+.7);
  const glow=.8+.2*Math.sin(t*2.1+seed);
  mesh(vx,y+h+.05,vz,.5*s*glow,.22*s,.5*s*glow,['#ffe0b0','#ff8f4a'],0,8,surface.light);
  // Ember ring where the chimney meets the seabed, and glowing cracks up the chimney.
  const em=.95+.05*Math.sin(t*1.4+seed*.3);
  mesh(x,y-.15,z,1.72*s*em,.12*s,1.72*s*em,accent.ember,ang,far?6:8,surface.light);
  if(!far)for(let q=0;q<2;q++){
   const f=.22+q*.33,a=oh(seed,q,71)*TAU,rr=.95*s*(1.7-.7*f)*.98,fl=.85+.15*Math.sin(t*3.3+q*2);
   mesh(x+Math.cos(a)*rr,y-.3+h*f,z+Math.sin(a)*rr,.09*s,.4*s*fl,.09*s,accent.ember,a,5,surface.light);
  }
  if(!far)for(let q=0;q<6;q++){
   const u=(t*.32+q/6+seed*.001)%1;
   mesh(vx+Math.sin(u*9+q)*.35,y+h+.5+u*9,vz+Math.cos(u*7+q)*.35,.1+.18*u,.1+.18*u,.1+.18*u,['#f0d8b8','#a58f78'],0,6,surface.light);
  }
  return;
 }
 if(k==='pipe'){
  const pts=st.pts,w=.42*s;
  for(let q=0;q<pts.length-1;q++){
   branch(pts[q],pts[q+1],w,w,'#7a6a52',far?6:8,surface.pipe);
   const mid=[(pts[q][0]+pts[q+1][0])/2,pts[q][1]-.35*s,(pts[q][2]+pts[q+1][2])/2];
   if(!far)branch([mid[0],mid[1]-.4,mid[2]],[mid[0],Math.min(pts[q][1],pts[q+1][1])-.55,mid[2]],.1,.14,'#4a4036',5,surface.metal);
  }
  for(const q of pts){tower(q[0],q[1]-.12*s,q[2],w*1.4,.28*s,['#5c5043','#3d342c'],8,1,ang);}
  // Valve markers on the joints; a chase light runs along the line (static on joint 0 when motion is reduced).
  const on=Math.floor(t*1.6+seed)%pts.length;
  pts.forEach((q,i)=>{if(far&&i%4)return;const hot=!far&&i===on;dot([q[0],q[1]+w+.1*s,q[2]],(hot?.14:.09)*s,hot?accent.valveOn:accent.valve)});
  if(seed%3===0&&!far){const m=pts[2];for(let q=0;q<5;q++){const u=(t*.5+q/5)%1;mesh(m[0]+Math.sin(q*3+u*5)*.2,m[1]+.4+u*4.5,m[2]+Math.cos(q*2+u*4)*.2,.08+.1*u,.08+.1*u,.08+.1*u,['#e6f6ff','#a8d4ee'],0,6,surface.light)}}
  return;
 }
 if(k==='kelp'){
  const n=far?8:17;
  for(let q=0;q<n;q++){
   const a=oh(seed,q)*TAU,d=oh(seed,q+30)*3.8*s,bx=x+Math.cos(a)*d,bz=z+Math.sin(a)*d,by=floorAt(q,bx,bz);
   const h=st.h*(.6+.4*oh(seed,q+60)),segs=far?2:5;
   let prev=[bx,by,bz];
   for(let j=1;j<=segs;j++){
    const f=j/segs,sw=live*Math.sin(t*.55+q+f*2.2)*.55*f*f*h*.12;
    const next=[bx+sw+Math.cos(a)*f*.5,by+f*h,bz+Math.cos(t*.4+q)*live*.3*f*f];
    branch(prev,next,.2*(1.1-f*.6),.2*(1-f*.6),col.weed[(q+j)%3],5,surface.plant);
    // Ribbon fronds hang off each joint, longer low down, swaying with the stalk.
    if(!far||j===segs-1){
     const fl=(1.3-f*.5)*(.8+.4*oh(seed,q*7+j)),dir=a+j*1.9,fa=live*Math.sin(t*.9+q*1.3+j)*.25;
     branch(next,[next[0]+Math.cos(dir+fa)*fl,next[1]+fl*.45,next[2]+Math.sin(dir+fa)*fl],.14,.02,col.weed[(q+j+1)%3],4,surface.plant);
    }
    prev=next;
   }
   if(!far&&q%2===0)mesh(prev[0],prev[1]+.1,prev[2],.55,.12,.34,col.weed,a,6,surface.plant);
   // Faint float bulbs on a few stalk tips (2 far, 4 near).
   else if(q%4===1)dot([prev[0],prev[1]+.22,prev[2]],.13*(.9+.1*Math.sin(t*1.5+q)),accent.float,4);
  }
  return;
 }
 if(k==='glow'){
  const n=far?5:9,pals=[['#9bfff0','#4fd6c0'],['#c9a8ff','#8f6be8'],['#ffb8dc','#e86aa8']],main=seed%3;
  for(let q=0;q<n;q++){
   const a=oh(seed,q)*TAU,d=oh(seed,q+20)*2.6*s,bx=x+Math.cos(a)*d,bz=z+Math.sin(a)*d,by=floorAt(q,bx,bz),h=.5+oh(seed,q+40)**1.5*2.6;
   // Mostly the bed's own colour, about one stalk in four borrows the next palette.
   const pal=pals[(main+(oh(seed,q,52)<.26?1:0))%3],tip=[bx+Math.cos(a)*.25*h,by+h,bz+Math.sin(a)*.12*h];
   branch([bx,by,bz],tip,.05,.03,'#2b4a46',5,surface.plant);
   const pulse=.8+.2*Math.sin(t*1.7+q*1.3);
   mesh(tip[0],tip[1],tip[2],.17*pulse,.17*pulse,.17*pulse,pal,0,7,surface.light);
   // Tall stalks carry a second, smaller bud partway up.
   if(!far&&q%3===0)dot([bx+(tip[0]-bx)*.55,by+h*.55,bz+(tip[2]-bz)*.55],.09*(.8+.2*Math.sin(t*1.7+q*1.3+1.6)),pal,5);
  }
  return;
 }
}
function drawSalvage(f){
 const {x,y,z}=f;
 if(!attends(x,y,z,2,60))return;
 box(x,y-.34,z,.84,.46,.6,['#7a5a3a','#5c4430','#8c6a45']);
 mesh(x,y+.17,z,.46,.17,.32,['#8c6a45','#5c4430'],0,8,surface.metal);
 mesh(x,y+.1,z-.32,.15,.12,.07,['#ffe9b8','#e0a85a'],0,6,surface.light);
 // Beacon on a short whip antenna: a slow double pulse so a locker reads from about 20 units. Steady when motion is reduced.
 branch([x+.3,y+.3,z+.18],[x+.32,y+1.05,z+.18],.03,.018,'#5c4430',4,surface.metal);
 const ph=preferences.motion?0:(time*.55+x*.01)%1,beat=preferences.motion?1:1+.45*Math.exp(-ph*ph*90)+.3*Math.exp(-((ph-.18)**2)*90);
 mesh(x+.32,y+1.12,z+.18,.13*beat,.13*beat,.13*beat,['#fff2c8','#ffc65a'],0,6,surface.light);
 if(near(f,18)&&!preferences.motion)for(let q=0;q<3;q++){const u=(time*.4+q/3)%1;mesh(x+Math.sin(q*2+u*4)*.25,y+.3+u*1.4,z+Math.cos(q)*.2,.05,.05,.05,['#fff2c8','#ffd27a'],0,5,surface.light)}
}
// ---------- terrain strata (visual only; never changes seabed heights) ----------
function strata(hex,x,y,z,slope){
 if(typeof hex!=='string'||hex[0]!=='#'||hex.length!==7)return hex;
 const v=parseInt(hex.slice(1),16);let r=v>>16&255,g=v>>8&255,b=v&255;
 const n=oh(Math.floor(x/6),Math.floor(z/6),3);
 let m=1;
 if(slope>.55){
  // Cliff faces: banded sediment, iron-warm and cold layers alternate with height.
  const band=Math.sin(y*.82+oh(Math.floor(x/22),Math.floor(z/22),5)*6.2+n*.8);
  m=.84+.2*(band*.5+.5);r*=1+.07*band;b*=1-.06*band;
 }else{
  m=.93+.14*n;
  // Gentle sand ripples on flat ground.
  m*=.97+.05*Math.sin((x*.35+z*.5)+n*3);
 }
 const c=t=>Math.max(0,Math.min(255,Math.round(t*m)));
 return '#'+[r,g,b].map(t=>c(t).toString(16).padStart(2,'0')).join('');
}
