'use strict';
// Tunnel systems (round 8, feedback row 33). Stateless, hashed cave networks that sit on the seabed as hollow
// rock mounds: a hub chamber, two or three winding arms of 20-80 unit tubes, dead-end rooms and one or two
// open mouths. Everything is derived from the world seed with its OWN hash salts (5000 and up); oceanChunk()
// is never touched, so seeded worlds, saves and tests/ocean-gen.baseline.json are unchanged.
//  - Layout: one cell of 320 units may hold one network. The site sits in the middle band of the cell and the
//    network never reaches further than 100 units from it, so every network stays inside its own cell and a
//    collision query only ever needs the cell under the point.
//  - Collision (tnBlocked, called from blocked() in engine.js): the shell is the union of capsules (radius
//    ro = tube radius + 3) minus the union of capsules (radius ri) and chamber spheres. Open mouths have a flat cap.
//  - Darkness: inside, the renderer fades everything beyond tunnelShade().range to near black. Without the
//    light suit that is about 2.4 units; with it the lamp reaches about 1.3x lumenRadius() and the hidden things
//    (murals, pearl nests, treasure chests, a shortcut portal, a sealed door) are revealed.
// Prefix `tn` keeps the global namespace clear (tests/game.cjs evals every script as one program).
const tnCell=320,tnBand=[125,70],tnReach=100,tnWall=3,tnRegularTries=8,tnForcedTries=20,tnStarterRange=400;
const tnLitMin=2.4;                      // visibility without a light, in units
let tnSeed=null,tnNets=new Map(),tnRegs=new Map(),tnStarterNet=undefined,tnCities=new Map();
let tnLookKey='',tnLookNet=null,tnDrawStats={quads:0,meshes:0,nets:0};
const tnState={net:null,isle:null,inside:false,dark:0,range:99,lit:0,hinted:false,armK:99,flash:0,wait:0,badge:false,reveal:new Set(),near:null,hit:null,revealAt:0};
function tnReset(){
 tnSeed=null;tnNets=new Map();tnRegs=new Map();tnStarterNet=undefined;tnCities=new Map();tnLookKey='';tnLookNet=null;
 Object.assign(tnState,{net:null,inside:false,dark:0,range:99,lit:0,hinted:false,armK:99,flash:0,wait:0,badge:false,near:null,hit:null,revealAt:0});
 tnState.reveal=new Set();
 if(typeof clearQuestBadge==='function')clearQuestBadge('tunnel/light');
}
function tnSync(){
 if(tnSeed===worldSeed)return;
 tnSeed=worldSeed;tnNets=new Map();tnRegs=new Map();tnStarterNet=undefined;tnCities=new Map();tnLookKey='';tnLookNet=null;
}
const tnWrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function tnCityNear(x,z,r){
 const gx=Math.floor(x/96),gz=Math.floor(z/96);
 for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
  const key=i+','+j;let c=tnCities.get(key);
  if(c===undefined){
   if(tnCities.size>600)tnCities.clear();
   // Reuse the city world.js already built for this cell (same seed, same cell); generating one costs about 0.6 ms.
   const known=typeof cityCache!=='undefined'?cityCache.get(key):null;
   const city=known?known.city:typeof generateCity==='function'?generateCity(i,j):null;c=city?{x:city.x,z:city.z,lots:city.lots.map(l=>[l.x,l.z,l.w*.5,l.d*.5])}:null;tnCities.set(key,c)}
  if(!c||Math.abs(c.x-x)>42+r||Math.abs(c.z-z)>42+r)continue;
  for(const l of c.lots)if(Math.abs(l[0]-x)<l[2]+r+2&&Math.abs(l[1]-z)<l[3]+r+2)return true;
 }
 return false;
}
function tnFloor(x,z,r){
 let f=bottomAt(x,z);
 for(let k=0;k<6;k++){const a=k*1.0472;f=Math.max(f,bottomAt(x+Math.cos(a)*r,z+Math.sin(a)*r))}
 return f;
}
// A spot is fine when it is in open sea, away from cities and mission sites, and deep enough that the roof
// (about 13 units over the floor) stays well under the swell.
function tnOkSpot(x,z,r,sx,sz){
 if(Math.hypot(x-sx,z-sz)>tnReach)return false;
 if(offshore(x,z)<14+r)return false;
 for(const t of missionSites)if(Math.hypot(t.x-x,t.z-z)<r+14)return false;
 if(tnCityNear(x,z,r))return false;
 // Caldera seamounts (heat.js) are solid; a node inside one would be sealed.
 if(typeof calderasNear==='function'&&calderasNear(x,z,r+2).length)return false;
 return tnFloor(x,z,r)<seaLevel-34;
}
// Boulders and spires that oceanChunk()/seedEcology() put on the seabed. A tunnel mouth must not end inside one
// (it would be sealed, and a waypoint there is unreachable). Same seed gives the same chunk, so this stays stateless.
const tnRockChunks=new Map();let tnRockSeed=null;
function tnMouthClear(x,y,z,r){
 if(tnRockSeed!==worldSeed){tnRockSeed=worldSeed;tnRockChunks.clear()}
 const a0=Math.floor((x-r-30)/chunkSize),a1=Math.floor((x+r+30)/chunkSize),b0=Math.floor((z-r-30)/chunkSize),b1=Math.floor((z+r+30)/chunkSize);
 for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++){
  const key=a+','+b;let ch=tnRockChunks.get(key);
  if(!ch){
   if(tnRockChunks.size>400)tnRockChunks.clear();
   const c=oceanChunk(a,b);ch=[...c.rocks,...(c.solids||[])];tnRockChunks.set(key,ch);
  }
  for(const c of ch){
   if(Math.abs(c.z-z)>=c.rz+r||Math.abs(c.x-x)>=c.rx+r)continue;
   if(((x-c.x)/(c.rx+r))**2+((y-c.y)/(c.ry+r))**2+((z-c.z)/(c.rz+r))**2<1)return false;
  }
 }
 return true;
}
// Builds the network of cell (gx,gz) for layout attempt `att`, or null when the terrain does not allow it.
function tnBuild(gx,gz,att){
 const base=5100+att*100,R=k=>oh(gx,gz,base+k);
 const sx=gx*tnCell+tnBand[0]+R(0)*tnBand[1],sz=gz*tnCell+tnBand[0]+R(1)*tnBand[1];
 const rcHub=7.6+R(2)*2.4;
 if(!tnOkSpot(sx,sz,rcHub+tnWall,sx,sz))return null;
 const hf=tnFloor(sx,sz,rcHub*.7);
 const nodes=[{x:sx,z:sz,f:hf,y:hf+rcHub*.45,rc:rcHub,ri:0,kind:'hub',entrance:false}],segs=[];
 const nArms=2+(R(3)<.6?1:0);
 const kinds=['entrance','dead',nArms>2?(R(4)<.65?'entrance':'dead'):null].filter(Boolean);
 const h0=R(5)*TAU;
 let entrances=0;
 for(let i=0;i<nArms;i++){
  const kind=kinds[i],ri=3+R(6+i)*2,nSeg=kind==='entrance'?2+(R(10+i)<.45?1:0):1+(R(10+i)<.4?1:0);
  let heading=h0+i*TAU/nArms+(R(14+i)-.5)*.5,prev=0,prevHd=null,made=0;
  for(let j=0;j<nSeg;j++){
   const A=nodes[prev],lastWanted=j===nSeg-1;
   const deadEnd=kind==='dead'&&lastWanted,rEnd=deadEnd?6.2+R(30+i)*2.4:ri;
   let ok=null;
   for(let t=0;t<5&&!ok;t++){
    const hd=heading+(t?(t%2?1:-1)*Math.ceil(t/2)*.45:0);
    for(let len=20+R(20+i*6+j)*60,shrink=0;shrink<4&&!ok;shrink++,len*=.78){
     if(len<18)break;
     const ex=A.x+Math.cos(hd)*len,ez=A.z+Math.sin(hd)*len;
     if(!tnOkSpot(ex,ez,rEnd+tnWall,sx,sz))continue;
     const f1=tnFloor(ex,ez,rEnd*.8);
     if(Math.abs(f1-A.f)>len*.6)continue;
     // Ends (mouths, rooms) need clear room; a bend that may later become a mouth only needs its centre free.
     if(!tnMouthClear(ex,f1+(deadEnd?rEnd*.45:ri*.55),ez,lastWanted?(deadEnd?rEnd*.6:ri+1.2):ri*.5))continue;
     let good=true;
     for(let s=1;s<=7&&good;s++){
      const u=s/8,fl=A.f+(f1-A.f)*u,bed=bottomAt(A.x+(ex-A.x)*u,A.z+(ez-A.z)*u);
      if(bed>fl+1.5||bed<fl-8)good=false;
     }
     if(good)ok={x:ex,z:ez,f:f1,hd};
    }
   }
   if(!ok)break;
   const turn=prevHd===null?0:Math.abs(tnWrap(ok.hd-prevHd));
   // The end of a finished arm: a room for dead ends, an open mouth for entrances. A sharp bend gets a small chamber.
   const end=lastWanted,bend=!end&&turn>.62;
   const node=end?(deadEnd?{kind:'room',rc:rEnd}:{kind:'mouth',rc:0,entrance:true}):bend?{kind:'bend',rc:ri+2.6}:{kind:'bend',rc:0};
   const rc=node.rc||0;
   nodes.push({x:ok.x,z:ok.z,f:ok.f,y:ok.f+(rc?rc*.45:ri*.55),rc,ri,kind:node.kind,entrance:!!node.entrance,arm:i});
   const b=nodes.length-1;
   segs.push({a:prev,b,ri,ro:ri+tnWall});
   prev=b;prevHd=ok.hd;heading=ok.hd+(R(40+i*4+j)-.5)*1;made++;
  }
  // An entrance arm that ran short still ends in a mouth at its last node; a dead arm without a room is dropped.
  if(made&&kind==='entrance'&&!nodes[prev].entrance){const n=nodes[prev];n.entrance=true;n.kind='mouth';n.rc=0;n.y=n.f+n.ri*.55}
  else if(made&&kind==='dead'&&!nodes[prev].rc){const n=nodes[prev],rr=6.2+R(30+i)*2.4;n.rc=rr;n.kind='room';n.y=n.f+rr*.45}
  if(made&&nodes[prev].entrance)entrances++;
  if(!made&&i===0)return null;
 }
 if(!entrances||nodes.length<4)return null;
 // Segment geometry (centres at the nodes' y), arc distance from the nearest mouth, collider bounds.
 for(const s of segs){
  const a=nodes[s.a],b=nodes[s.b],dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz);
  Object.assign(s,{len,dx:dx/len,dy:dy/len,dz:dz/len,open0:!!a.entrance,open1:!!b.entrance});
 }
 const arc=nodes.map(n=>n.entrance?0:Infinity);
 for(let pass=0;pass<nodes.length;pass++)for(const s of segs){
  if(arc[s.a]+s.len<arc[s.b])arc[s.b]=arc[s.a]+s.len;
  if(arc[s.b]+s.len<arc[s.a])arc[s.a]=arc[s.b]+s.len;
 }
 nodes.forEach((n,i)=>n.arc=arc[i]);
 let reach=0,minY=Infinity,maxY=-Infinity;
 for(const n of nodes){
  const rr=Math.max(n.rc||0,n.ri||0)+tnWall+2;
  reach=Math.max(reach,Math.hypot(n.x-sx,n.z-sz)+rr);minY=Math.min(minY,n.y-rr);maxY=Math.max(maxY,n.y+rr);
 }
 const net={id:'tn/'+gx+','+gz,gx,gz,x:sx,z:sz,att,nodes,segs,reach,minY,maxY,entrances:nodes.map((n,i)=>n.entrance?i:-1).filter(i=>i>=0),starter:false};
 tnLoot(net);
 return net;
}
// ---------- cell lookup ----------
function tnRegular(gx,gz){
 tnSync();
 const key=gx+','+gz;
 if(tnRegs.has(key))return tnRegs.get(key);
 // Networks are pure functions of the seed and the cell: keep only those near the player so a long swim cannot grow the cache.
 if(tnRegs.size>160){
  const pgx=Math.floor(p.x/tnCell),pgz=Math.floor(p.z/tnCell);
  for(const [k,n] of tnRegs){
   const [a,b]=k.split(',');
   if(Math.abs(a-pgx)>6||Math.abs(b-pgz)>6)tnRegs.delete(k);
  }
  for(const [k,n] of tnNets)if(n&&tnRegs.get(k)!==n&&!n.starter)tnNets.delete(k);
 }
 let net=null;
 if(oh(gx,gz,5000)<.5)for(let att=0;att<tnRegularTries&&!net;att++)net=tnBuild(gx,gz,att);
 tnRegs.set(key,net);return net;
}
// A network is guaranteed within 400 units of the spawn so one is discoverable early: the first regular network
// near the spawn, otherwise the first cell (nearest first) that builds with one of the extra layout attempts.
function tnStarter(){
 tnSync();
 if(tnStarterNet!==undefined)return tnStarterNet;
 const cells=[];
 for(let gx=-2;gx<=1;gx++)for(let gz=-2;gz<=1;gz++)cells.push([gx,gz,Math.hypot((gx+.5)*tnCell-spawn.x,(gz+.5)*tnCell-spawn.z)]);
 cells.sort((a,b)=>a[2]-b[2]);
 let found=null;
 for(const [gx,gz] of cells){const n=tnRegular(gx,gz);if(n&&Math.hypot(n.x-spawn.x,n.z-spawn.z)<=tnStarterRange){found=n;break}}
 for(const [gx,gz] of cells){
  if(found)break;
  for(let att=tnRegularTries;att<tnForcedTries&&!found;att++){const n=tnBuild(gx,gz,att);if(n&&Math.hypot(n.x-spawn.x,n.z-spawn.z)<=tnStarterRange)found=n}
 }
 if(found)found.starter=true;
 tnStarterNet=found;
 return found;
}
function tnCellNet(gx,gz){
 tnSync();
 const key=gx+','+gz;
 if(tnNets.has(key))return tnNets.get(key);
 const st=tnStarter();
 const net=st&&st.gx===gx&&st.gz===gz?st:tnRegular(gx,gz);
 if(tnNets.size>200)tnNets.clear();
 tnNets.set(key,net);return net;
}
// The network whose cell contains (x,z), when the point is inside its bounding circle.
function tnNetAt(x,z){
 const gx=Math.floor(x/tnCell),gz=Math.floor(z/tnCell),key=gx*65536+gz;
 let net;
 if(key===tnLookKey&&tnSeed===worldSeed)net=tnLookNet;
 else{net=tnCellNet(gx,gz);tnLookKey=key;tnLookNet=net}
 if(!net)return null;
 const dx=x-net.x,dz=z-net.z;
 return dx*dx+dz*dz<net.reach*net.reach?net:null;
}
// ---------- collision ----------
// Distance from a point to the axis of a segment. `open` ends are flat caps: beyond them there is no shell.
function tnSegDist(s,a,x,y,z){
 const px=x-a.x,py=y-a.y,pz=z-a.z;
 let t=px*s.dx+py*s.dy+pz*s.dz;
 if(t<0){if(s.open0)return Infinity;t=0}
 else if(t>s.len){if(s.open1)return Infinity;t=s.len}
 return Math.hypot(px-s.dx*t,py-s.dy*t,pz-s.dz*t);
}
// True when (x,y,z) with body radius r lies inside the rock shell of the network (not in the hollow).
function tnShell(net,x,y,z,r){
 let solid=false;
 const nodes=net.nodes;
 for(const s of net.segs){
  if(tnSegDist(s,nodes[s.a],x,y,z)<s.ro+r){solid=true;break}
 }
 if(!solid)for(const n of nodes){
  if(n.rc&&Math.hypot(n.x-x,n.y-y,n.z-z)<n.rc+tnWall+r){solid=true;break}
 }
 if(!solid)return false;
 for(const s of net.segs){
  if(tnSegDist(s,nodes[s.a],x,y,z)<s.ri-r)return false;
 }
 for(const n of nodes){
  if(n.rc&&Math.hypot(n.x-x,n.y-y,n.z-z)<n.rc-r)return false;
 }
 return true;
}
function tnBlocked(x,z,r=0,y=0){
 const net=tnNetAt(x,z);
 if(!net)return false;
 if(y<net.minY-r||y>net.maxY+r)return false;
 if(tnShell(net,x,y,z,r))return true;
 if(net.doors)for(const d of net.doors){
  if(!tnDoorOpen(d)&&Math.hypot(d.x-x,d.y-y,d.z-z)<d.r+r)return true;
 }
 return false;
}
// True when the point is in the hollow of the network.
function tnInVoid(net,x,y,z,r=0){
 const nodes=net.nodes;
 for(const s of net.segs)if(tnSegDist(s,nodes[s.a],x,y,z)<s.ri-r)return true;
 for(const n of nodes)if(n.rc&&Math.hypot(n.x-x,n.y-y,n.z-z)<n.rc-r)return true;
 return false;
}
// Arc distance from the nearest mouth to the hollow point (0 at a mouth). Infinity outside the network.
function tnArcAt(net,x,y,z){
 const nodes=net.nodes;let best=Infinity;
 for(const s of net.segs){
  const a=nodes[s.a],b=nodes[s.b];
  if(tnSegDist(s,a,x,y,z)>=s.ri+1)continue;
  const t=Math.max(0,Math.min(s.len,(x-a.x)*s.dx+(y-a.y)*s.dy+(z-a.z)*s.dz)),u=t/s.len;
  best=Math.min(best,a.arc+(b.arc-a.arc)*u);
 }
 for(const n of nodes)if(n.rc&&Math.hypot(n.x-x,n.y-y,n.z-z)<n.rc+.5)best=Math.min(best,n.arc);
 return best;
}
// ---------- contents ----------
// Hidden contents are only drawn and usable while the light suit's lamp is on: murals in the chambers, a pearl
// nest or a treasure chest in each dead-end room, sometimes a shortcut portal in the hub and a sealed door in
// front of the first room. Ids are 'tn/...' entries in oceanHistory (saved like every other find).
function tnLoot(net){
 const R=k=>oh(net.gx,net.gz,5170+net.att*100+k);
 const items=[],doors=[],rooms=net.nodes.map((n,i)=>({n,i})).filter(o=>o.n.kind==='room');
 // A wall angle in chamber `idx` that is not blocked by a tube mouth.
 const wallAngle=(idx,want)=>{
  const n=net.nodes[idx],dirs=[];
  for(const s of net.segs){
   if(s.a===idx)dirs.push(Math.atan2(s.dz,s.dx));
   if(s.b===idx)dirs.push(Math.atan2(-s.dz,-s.dx));
  }
  for(let k=0;k<12;k++){
   const a=want+k*.52;
   if(dirs.every(d=>Math.abs(tnWrap(a-d))>.75))return a;
  }
  return want;
 };
 const wall=(idx,a,up)=>{const n=net.nodes[idx];return {x:n.x+Math.cos(a)*(n.rc-.3),y:n.y+n.rc*up,z:n.z+Math.sin(a)*(n.rc-.3),nx:-Math.cos(a),nz:-Math.sin(a)}};
 const hub=net.nodes[0];
 for(let m=0;m<2;m++){
  const a=wallAngle(0,R(m)*TAU),w=wall(0,a,.12);
  items.push({kind:'mural',id:net.id+'/mural/0/'+m,seed:Math.floor(R(5+m)*65535),node:0,...w});
 }
 if(R(2)<.75){
  const a=wallAngle(0,R(3)*TAU+1.9),r=hub.rc*.5;
  items.push({kind:'portal',id:net.id+'/portal',node:0,x:hub.x+Math.cos(a)*r,y:hub.f+2.3,z:hub.z+Math.sin(a)*r,ang:a,seed:Math.floor(R(4)*65535)});
 }
 rooms.forEach(({n,i},k)=>{
  const a=R(10+k)*TAU,r=n.rc*.38,x=n.x+Math.cos(a)*r,z=n.z+Math.sin(a)*r,nest=k===0&&R(12)<.6;
  if(nest)items.push({kind:'nest',id:net.id+'/nest/'+i,node:i,x,y:n.f+.25,z,seed:Math.floor(R(13+k)*65535),pearls:2+Math.floor(R(14)*3)});
  else items.push({kind:'chest',id:net.id+'/chest/'+i,node:i,x,y:n.f+.5,z,seed:Math.floor(R(13+k)*65535),pearls:3+Math.floor(R(15+k)*4),supply:['salve','air','salve'][Math.floor(R(16+k)*3)],xp:10});
  if(R(17+k)<.6){const w=wallAngle(i,R(18+k)*TAU),mw=wall(i,w,.15);items.push({kind:'mural',id:net.id+'/mural/'+i+'/0',seed:Math.floor(R(19+k)*65535),node:i,...mw})}
 });
 // A sealed door a little way along the tube that leads to the first room.
 const first=rooms[0];
 if(first&&R(24)<.6){
  const s=net.segs.find(q=>q.b===first.i);
  if(s&&s.len>16){
   const a=net.nodes[s.a],u=.5;
   doors.push({id:net.id+'/door',x:a.x+(first.n.x-a.x)*u,y:a.y+(first.n.y-a.y)*u,z:a.z+(first.n.z-a.z)*u,r:s.ri+.9,ang:Math.atan2(-s.dz,s.dx),dx:s.dx,dy:s.dy,dz:s.dz,ri:s.ri,node:first.i});
  }
 }
 net.loot=items;net.doors=doors;net.portal=items.find(i=>i.kind==='portal')||null;
 for(const i of items)i.net=net;
 // Dwellers: asleep until Sola comes close or hurts them. Moray in the rooms, blind fish in the hub, a crab in a tube.
 const mobs=[];
 const tier=Math.min(5,Math.floor(Math.hypot(net.x/chunkSize,net.z/chunkSize)/4));
 rooms.forEach(({n,i},k)=>{if(R(30+k)<.65)mobs.push({type:'moray',node:i,x:n.x+Math.cos(R(31+k)*TAU)*n.rc*.55,y:n.f+1.4,z:n.z+Math.sin(R(31+k)*TAU)*n.rc*.55,rank:1+tier*6+Math.floor(R(32+k)*5)})});
 if(R(34)<.55)for(let q=0;q<2;q++){const a=R(35+q)*TAU;mobs.push({type:'cave',node:0,x:hub.x+Math.cos(a)*hub.rc*.4,y:hub.y+1.2,z:hub.z+Math.sin(a)*hub.rc*.4,rank:1+tier*6+Math.floor(R(37+q)*4)})}
 if(R(39)<.5&&net.segs.length>2){
  const s=net.segs[Math.floor(R(40)*net.segs.length)],a=net.nodes[s.a],u=.45;
  mobs.push({type:'crab',node:-1,x:a.x+s.dx*s.len*u,y:a.y+s.dy*s.len*u-s.ri*.35,z:a.z+s.dz*s.len*u,rank:1+tier*6+Math.floor(R(41)*4)});
 }
 mobs.forEach((m,i)=>m.id='eco/tn/'+net.gx+','+net.gz+'/'+i);
 net.mobSpec=mobs;
}
function tnDoorOpen(d){return oceanHistory.has(d.id)}
const tnMuralLines=[
 ['A pod of whales, drawn in pearl-dust, swimming toward a bright mouth.','Eine Walfamilie, in Perlstaub gemalt, schwimmt auf eine helle Öffnung zu.'],
 ['Tally marks, hundreds of them, and one word: “Wait.”','Strichlisten, hunderte, und ein Wort: „Warte.“'],
 ['A lamp, a diver, a long hand reaching for the surface.','Eine Lampe, ein Taucher, eine lange Hand, die zur Oberfläche greift.'],
 ['The map of a drowned street, with a door drawn where the tunnel ends.','Der Plan einer versunkenen Gasse, mit einer Tür dort, wo der Tunnel endet.']
];
// ---------- light ----------
// Light radius of the worn suit in units, 0 when the suit gives no light. Uses the light suit's own functions when
// they exist ('lumen'); otherwise falls back to suit==='lumen' so the layer works on its own.
function tnLightRadius(){
 if(typeof suitUsesLight==='function'){if(!suitUsesLight())return 0}
 else if(typeof suit==='undefined'||suit!=='lumen')return 0;
 const r=typeof lumenRadius==='function'?lumenRadius():12;
 return r>0?r:0;
}
// ---------- colours ----------
function tnTone(hex,k){
 const v=parseInt(hex.slice(1),16);
 return '#'+[v>>16&255,v>>8&255,v&255].map(c=>Math.max(0,Math.min(255,Math.round(c*k))).toString(16).padStart(2,'0')).join('');
}
function tnColors(net){
 if(net.cols)return net.cols;
 const rock=(habitats[habitatAt(net.x,net.z)]?.rock??['#5a5146','#504b42','#3b3e39']).map(c=>sectorTint(c,net.x,net.z));
 const rib=rock.map(c=>tnTone(c,.58)),inner=rock.map(c=>tnTone(c,.78));inner.rib=rib;
 return net.cols={outer:rock,inner,rib,wet:['#2f4a4a','#27403f','#355553']};
}
// ---------- geometry (computed once per network) ----------
function tnFrame(dx,dy,dz){
 let ux=-dz,uz=dx;const l=Math.hypot(ux,uz);
 if(l<1e-4){ux=1;uz=0}else{ux/=l;uz/=l}
 return [ux,0,uz,dy*uz,dz*ux-dx*uz,-dy*ux];
}
function tnRing(net,c,f,r,k,outer,sides,seed){
 const ring=[];
 for(let i=0;i<sides;i++){
  const th=i*TAU/sides+k*.31,n=1+(outer?.07:.09)*(craggy(seed+k,i)-.5)*2;
  const cu=Math.cos(th)*r*n,sv=Math.sin(th)*r*n;
  let x=c[0]+f[0]*cu+f[3]*sv,y=c[1]+f[1]*cu+f[4]*sv,z=c[2]+f[2]*cu+f[5]*sv;
  // Skirt: where the seabed is lower than the underside of the mound, the shell reaches down to it.
  if(outer&&y<c[1]-r*.3){const bed=bottomAt(x,z);if(bed<y-.3&&bed>y-14)y=bed-.3}
  ring.push([x,y,z]);
 }
 return ring;
}
function tnGeom(net){
 if(net.geo)return net.geo;
 const sides=10,seed=Math.abs(Math.floor(net.x*3.1+net.z*5.7))%977,geo={sides,segs:[],rooms:[],lumps:[]};
 net.segs.forEach((s,si)=>{
  const a=net.nodes[s.a],b=net.nodes[s.b],ro=s.ro,ri=s.ri,f=tnFrame(s.dx,s.dy,s.dz);
  const cut=(n,r)=>n.rc?Math.sqrt(Math.max(0,n.rc*n.rc-r*r)):0,cutO=(n,r)=>n.rc?Math.sqrt(Math.max(0,(n.rc+tnWall)**2-r*r)):0;
  const build=(outer)=>{
   const r=outer?ro:ri,t0=outer?cutO(a,r):cut(a,r),t1=s.len-(b.entrance?0:outer?cutO(b,r):cut(b,r));
   if(t1-t0<1)return [];
   const n=Math.max(2,Math.ceil((t1-t0)/4)+1),rings=[];
   for(let k=0;k<n;k++){
    const t=t0+(t1-t0)*k/(n-1),c=[a.x+s.dx*t,a.y+s.dy*t,a.z+s.dz*t];
    const rr=outer?r:r*(k%3===1?.88:1.04);
    rings.push({c,ring:tnRing(net,c,f,rr,k+si*5,outer,sides,seed+si*31),t});
   }
   return rings;
  };
  geo.segs.push({inner:build(false),outer:build(true),mouth:b.entrance?{c:[b.x,b.y,b.z],f}:null,s});
 });
 net.nodes.forEach((n,ni)=>{
  if(!n.rc)return;
  const dirs=[];
  for(const s of net.segs){
   if(s.a===ni)dirs.push([s.dx,s.dy,s.dz,s.ri,s.ro]);
   if(s.b===ni)dirs.push([-s.dx,-s.dy,-s.dz,s.ri,s.ro]);
  }
  const build=(R,pick,outer)=>{
   const lat=7,lon=12,grid=[],faces=[];
   for(let j=0;j<=lat;j++){
    const row=[],ph=j*Math.PI/lat;
    for(let i=0;i<lon;i++){
     const la=i*TAU/lon+(j%2)*.26,w=1+.07*(craggy(seed+ni,j*13+i)-.5)*2;
     let x=n.x+R*w*Math.sin(ph)*Math.cos(la),y=n.y+R*w*Math.cos(ph),z=n.z+R*w*Math.sin(ph)*Math.sin(la);
     if(outer&&y<n.y-R*.3){const bed=bottomAt(x,z);if(bed<y-.3&&bed>y-14)y=bed-.3}
     row.push([x,y,z]);
    }
    grid.push(row);
   }
   for(let j=0;j<lat;j++)for(let i=0;i<lon;i++){
    const i1=(i+1)%lon,v=j===0?[grid[0][i],grid[1][i1],grid[1][i]]:j===lat-1?[grid[j][i],grid[j][i1],grid[lat][i]]:[grid[j][i],grid[j][i1],grid[j+1][i1],grid[j+1][i]];
    let cx=0,cy=0,cz=0;for(const q of v){cx+=q[0];cy+=q[1];cz+=q[2]}cx/=v.length;cy/=v.length;cz/=v.length;
    let open=false;
    for(const d of dirs){
     const wx=cx-n.x,wy=cy-n.y,wz=cz-n.z,along=wx*d[0]+wy*d[1]+wz*d[2];
     if(along>0&&Math.hypot(wx-d[0]*along,wy-d[1]*along,wz-d[2]*along)<d[pick]*1.04+.3){open=true;break}
    }
    if(!open)faces.push({v,k:i+j});
   }
   return faces;
  };
  geo.rooms.push({n,inner:build(n.rc,3,false),outer:build(n.rc+tnWall,4,true)});
 });
 // Boulders on the crown of the mound (silhouette): one per ~12 units of tube.
 net.segs.forEach((s,si)=>{
  const a=net.nodes[s.a];
  for(let t=8;t<s.len-6;t+=12){
   const q=oh(net.gx,net.gz,5900+si*40+Math.floor(t)),c=[a.x+s.dx*t,a.y+s.dy*t,a.z+s.dz*t],side=(q-.5)*s.ro*.9;
   geo.lumps.push({x:c[0]-s.dz*side,y:c[1]+s.ro*.78,z:c[2]+s.dx*side,r:s.ro*(.38+q*.25),a:q*TAU});
  }
 });
 net.geo=geo;return geo;
}
// ---------- drawing ----------
// All walls are polygons (one dynamic buffer, no extra draw calls). Inner walls are drawn only when the camera is
// inside the hollow, the outer shell only when it is outside; both within a distance window with a coarser
// ring stride further out. tnDrawStats is read by tests/tunnels.cjs.
function tnQuad(a,b,c,d,col){polygon([a,b,c,d],col,null,null,surface.stone);tnDrawStats.quads++}
function tnDrawRings(rings,cols,stride,range,cx,cy,cz,inside){
 for(let k=0;k<rings.length-1;k+=stride){
  const A=rings[k],B=rings[Math.min(rings.length-1,k+stride)];
  if(Math.hypot(A.c[0]-cx,A.c[1]-cy,A.c[2]-cz)>range)continue;
  const n=A.ring.length,palette=inside&&k%3===1?cols.rib:cols;
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   tnQuad(A.ring[i],A.ring[j],B.ring[j],B.ring[i],palette[(i+k)%3]);
  }
 }
}
function tnDrawNet(net,camInside){
 const geo=tnGeom(net),cols=tnColors(net),fast=economy||preferences.quality==='fast';
 const cx=cam.x,cy=cam.y,cz=cam.z;
 const inRange=fast?30:46,outRange=fast?85:130;
 for(const g of geo.segs){
  if(camInside){
   tnDrawRings(g.inner,cols.inner,1,inRange,cx,cy,cz,true);
  }else{
   const mid=g.outer[g.outer.length>>1],stride=mid&&Math.hypot(mid.c[0]-cx,mid.c[2]-cz)>70?2:1;
   tnDrawRings(g.outer,cols.outer,stride,outRange,cx,cy,cz,false);
   // The mouth: a flat ring of rock between the hollow and the shell.
   if(g.mouth&&g.inner.length&&g.outer.length){
    const A=g.inner.at(-1),B=g.outer.at(-1);
    if(Math.hypot(A.c[0]-cx,A.c[2]-cz)<outRange)for(let i=0;i<A.ring.length;i++){const j=(i+1)%A.ring.length;tnQuad(A.ring[i],A.ring[j],B.ring[j],B.ring[i],cols.rib[i%3])}
   }
   // Looking through a mouth: the first stretch of the inner wall.
   if(g.mouth&&Math.hypot(g.mouth.c[0]-cx,g.mouth.c[2]-cz)<36)tnDrawRings(g.inner.slice(-6),cols.inner,1,60,cx,cy,cz,true);
  }
 }
 for(const room of geo.rooms){
  const n=room.n;
  if(Math.hypot(n.x-cx,n.z-cz)>(camInside?inRange:outRange)+n.rc)continue;
  if(camInside){if(Math.hypot(n.x-cx,n.y-cy,n.z-cz)<n.rc+inRange)for(const f of room.inner)tnPoly(f.v,cols.inner[f.k%3])}
  else for(const f of room.outer)tnPoly(f.v,cols.outer[f.k%3]);
 }
 if(!camInside){
  let drawn=0;
  for(const l of geo.lumps){
   if(drawn>=26||Math.hypot(l.x-cx,l.z-cz)>74)continue;
   mesh(l.x,l.y,l.z,l.r*1.25,l.r*.9,l.r*1.1,cols.outer,l.a,9,surface.stone);drawn++;tnDrawStats.meshes++;
  }
 }
}
function tnPoly(v,col){polygon(v,col,null,null,surface.stone);tnDrawStats.quads++}
// Entrance: a pair of rock pillars and a glowing marker so a mouth reads from a distance.
function tnDrawMouth(net,idx){
 const n=net.nodes[idx],seg=net.segs.find(s=>s.b===idx);
 if(!seg)return;
 const cols=tnColors(net),far=economy||preferences.quality==='fast'||Math.hypot(n.x-cam.x,n.z-cam.z)>40;
 const px=-seg.dz,pz=seg.dx,pl=Math.hypot(px,pz)||1,ox=px/pl*(seg.ro+.6),oz=pz/pl*(seg.ro+.6);
 const live=preferences.motion?0:1,t=time*live,sd=Math.floor(net.x+net.z)+idx;
 for(const side of [-1,1]){
  const x=n.x+ox*side+seg.dx*1.2,z=n.z+oz*side+seg.dz*1.2,y=bottomAt(x,z);
  crag(x,y-.4,z,1.5,seg.ro*1.5+2,cols.outer,sd+side,far,1.35,.55,4);tnDrawStats.meshes+=far?2:4;
  const pulse=.85+.15*Math.sin(t*1.4+side*2+idx);
  mesh(x-ox*side*.28,y+seg.ro*1.5+2.2,z-oz*side*.28,.28*pulse,.52,.28*pulse,['#d9fbff','#7fd6f2'],0,6,surface.light);tnDrawStats.meshes++;
 }
 if(!far){
  mesh(n.x+seg.dx*1.4,n.y+seg.ro+1.1,n.z+seg.dz*1.4,seg.ro*.95,.8,1.7,cols.outer,Math.atan2(-seg.dz,seg.dx)+1.5708,10,surface.stone);tnDrawStats.meshes++;
 }
 if(typeof lxAdd==='function')lxAdd('tn/mouth/'+net.id+'/'+idx,n.x-seg.dx*1.5,n.y+1,n.z-seg.dz*1.5,8,.45,.85,.95,.9,0);
}
function tnDrawLit(net,lit){
 const reachSq=(lit*1.25+3)**2;
 const sees=(x,y,z)=>(x-p.x)**2+(y-p.y)**2+(z-p.z)**2<reachSq;
 const glow=.8+.2*Math.sin((preferences.motion?0:time)*1.9);
 for(const it of net.loot){
  if(!sees(it.x,it.y,it.z))continue;
  if(it.kind==='mural'){
   const done=oceanHistory.has(it.id),tx=-it.nz,tz=it.nx,hue=done?['#8fb8c4','#5f8a98']:['#ffe9a8','#e0a85a'];
   for(let q=0;q<5;q++){
    const u=(q-2)*.34,v=Math.sin(it.seed+q*1.7)*.5,w=(oh(it.seed,q,5910)-.5)*.7;
    const a=[it.x+tx*u+it.nx*.04,it.y+v,it.z+tz*u+it.nz*.04],b=[a[0]+tx*.3,a[1]+w,a[2]+tz*.3];
    branch(a,b,.05,.04,hue[q%2],5,surface.light);tnDrawStats.meshes++;
   }
   mesh(it.x+it.nx*.05,it.y,it.z+it.nz*.05,.12*glow,.12*glow,.12*glow,hue,0,6,surface.light);tnDrawStats.meshes++;
  }else if(it.kind==='nest'&&!oceanHistory.has(it.id)){
   for(let q=0;q<7;q++){const a=q*TAU/7;mesh(it.x+Math.cos(a)*.55,it.y+.12,it.z+Math.sin(a)*.55,.24,.14,.24,['#5a5146','#3b3e39'],a,6,surface.stone);tnDrawStats.meshes++}
   for(let q=0;q<it.pearls;q++){const a=q*2.1+it.seed;mesh(it.x+Math.cos(a)*.22,it.y+.2,it.z+Math.sin(a)*.22,.13*glow,.13*glow,.13*glow,['#fff6e0','#cfe6ff'],0,6,surface.light);tnDrawStats.meshes++}
  }else if(it.kind==='chest'&&!oceanHistory.has(it.id)){
   if(typeof drawSalvage==='function'){drawSalvage({x:it.x,y:it.y+.35,z:it.z});tnDrawStats.meshes+=6}
  }else if(it.kind==='portal'){
   const open=true,r=1.55,N=16,spin=(preferences.motion?0:time)*.6;
   for(let q=0;q<N;q++){
    const a=q*TAU/N+spin,b=(q+1)*TAU/N+spin;
    const A=[it.x+Math.cos(it.ang+1.5708)*Math.cos(a)*r,it.y+Math.sin(a)*r,it.z+Math.sin(it.ang+1.5708)*Math.cos(a)*r];
    const B=[it.x+Math.cos(it.ang+1.5708)*Math.cos(b)*r,it.y+Math.sin(b)*r,it.z+Math.sin(it.ang+1.5708)*Math.cos(b)*r];
    branch(A,B,.09,.09,q%2?'#9fe9ff':'#d9fbff',5,surface.light);tnDrawStats.meshes++;
   }
   if(open&&typeof waterColor==='function'){
    const k=it.ang+1.5708,disc=[];
    for(let q=0;q<10;q++){const a=q*TAU/10;disc.push([it.x+Math.cos(k)*Math.cos(a)*r*.92,it.y+Math.sin(a)*r*.92,it.z+Math.sin(k)*Math.cos(a)*r*.92])}
    polygon(disc,waterColor('#7fe6ff',.22+.1*glow),null,null,surface.light);tnDrawStats.quads++;
   }
   if(typeof lxAdd==='function')lxAdd('tn/portal/'+it.id,it.x,it.y,it.z,9,.4,.9,1,1.2*glow,0);
  }
 }
 for(const d of net.doors||[]){
  if(tnDoorOpen(d)||!sees(d.x,d.y,d.z))continue;
  const cols=tnColors(net);
  mesh(d.x,d.y,d.z,.55,d.r*1.02,d.r*1.02,cols.rib,d.ang,10,surface.stone);tnDrawStats.meshes++;
  for(let q=0;q<6;q++){const a=q*TAU/6,rr=d.r*.55;mesh(d.x-d.dx*.5,d.y+Math.sin(a)*rr,d.z-d.dz*.5+Math.cos(a)*rr*0,.12*glow,.12*glow,.12*glow,['#fff6c8','#ffb454'],0,5,surface.light);tnDrawStats.meshes++}
 }
}
function drawTunnels(){
 tnDrawStats.quads=0;tnDrawStats.meshes=0;tnDrawStats.nets=0;
 if(!renderer||choir||tutorialActive||cam.y>seaLevel-6)return;
 tnSync();
 const gx=Math.floor(p.x/tnCell),gz=Math.floor(p.z/tnCell),lit=tnLightRadius();
 for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
  const cx=(i+.5)*tnCell,cz=(j+.5)*tnCell;
  if(Math.hypot(cx-p.x,cz-p.z)>tnCell*.5+tnReach+160)continue;
  const net=tnCellNet(i,j);
  if(!net||Math.hypot(net.x-cam.x,net.z-cam.z)>net.reach+140)continue;
  const camInside=tnInVoid(net,cam.x,cam.y,cam.z,0);
  tnDrawStats.nets++;
  tnDrawNet(net,camInside);
  for(const e of net.entrances)if(Math.hypot(net.nodes[e].x-cam.x,net.nodes[e].z-cam.z)<90)tnDrawMouth(net,e);
  if(lit>0&&tnState.net===net)tnDrawLit(net,lit);
 }
}
// ---------- darkness, lamp and hints (per frame) ----------
const tnShadeState={amount:0,range:99};
// Read by the renderer: fraction of the view that fades to black and the distance where it is fully black.
function tunnelShade(){tnShadeState.amount=tnState.dark;tnShadeState.range=tnState.range;return tnShadeState}
let tnHintEl=null;
function tnHint(on){
 if(typeof document==='undefined'||typeof document.createElement!=='function')return;
 if(!tnHintEl){
  if(!on)return;
  const root=document.getElementById('hud');
  if(!root||typeof root.append!=='function')return;
  tnHintEl=document.createElement('div');tnHintEl.id='tunnelHint';tnHintEl.setAttribute&&tnHintEl.setAttribute('role','status');
  tnHintEl.hidden=true;root.append(tnHintEl);
 }
 const text=mt('Too dark to see','Zu dunkel zum Sehen');
 if(on&&tnHintEl.textContent!==text)tnHintEl.textContent=text;
 if(tnHintEl.hidden===on)tnHintEl.hidden=!on;
}
const tnIsleSeen=new Set();
function tickTunnels(dt){
 if(choir||tutorialActive||mode!=='play'){tnState.net=null;tnState.isle=null;tnState.dark=0;tnState.range=99;return}
 tnSync();
 const net=p.y<seaLevel-4?tnNetAt(p.x,p.z):null,lit=tnLightRadius();
 const inside=!!net&&tnInVoid(net,p.x,p.y,p.z,0);
 tnState.net=inside?net:null;tnState.inside=inside;tnState.lit=lit;
 if(inside)tnNoteSeen();
 // Sea tunnels through the large islands (world.js): darker the deeper into the rock, but
 // lichen glow keeps a short view even without a lamp.
 const isle=!inside&&p.y<seaLevel-4&&typeof isleTunnelHere==='function'?isleTunnelHere(p.x,p.y,p.z):null;
 tnState.isle=isle&&isle.arc>-2?isle:null;
 if(tnState.isle&&!tnIsleSeen.has(isle.T.id)){
  tnIsleSeen.add(isle.T.id);
  if(typeof announce==='function')announce(mt('Sea tunnel · the passage runs right through the island','Meerestunnel · der Durchgang führt quer durch die Insel'),4);
 }
 const dim=inside||!!tnState.isle;
 let want=0,range=99;
 if(tnState.isle){
  const u=Math.max(0,Math.min(1,(isle.arc-3)/14));
  want=.88*u*u*(3-2*u);
  range=lit>0?Math.max(14,lit*1.3+4):12;
  if(lit>0&&typeof lxAdd==='function')lxAdd('tn/lamp',p.x,p.y+.5,p.z,lit,.78,.95,1,2.1,0);
 }
 if(inside){
  const arc=tnArcAt(net,p.x,p.y,p.z),u=Math.max(0,Math.min(1,(arc-2)/12));
  want=u*u*(3-2*u);
  range=lit>0?Math.max(8,lit*1.3+2):tnLitMin;
  if(lit>0&&typeof lxAdd==='function')lxAdd('tn/lamp',p.x,p.y+.5,p.z,lit,.78,.95,1,2.1,0);
 }
 // Ease so walking into the dark is a fade, not a cut; the range follows the light being switched on or off.
 const k=1-Math.exp(-dt*5);
 tnState.dark+=(want-tnState.dark)*k;
 tnState.range+=((dim?range:99)-tnState.range)*(1-Math.exp(-dt*(dim?6:3)));
 if(!dim&&tnState.dark<.02){tnState.dark=0;tnState.range=99}
 const tooDark=inside&&want>.4&&lit<=0;
 tnHint(tooDark||(typeof abyssBlind==='function'&&abyssBlind()));   // the abyss below 750 m blinds every rig but Lumen
 if(tooDark&&!tnState.hinted){
  tnState.hinted=true;
  if(typeof announce==='function')announce(mt('Too dark to see · A light suit would show the way','Zu dunkel zum Sehen · Ein Lichtanzug würde den Weg zeigen'),5);
  if(typeof setQuestBadge==='function'){setQuestBadge({id:'tunnel/light',title:mt('Find a light source','Eine Lichtquelle finden'),detail:mt('The tunnel is pitch dark. Only the light suit shows what is hidden here.','Der Tunnel ist stockdunkel. Nur der Lichtanzug zeigt, was hier verborgen ist.'),kind:'quest',priority:2,marker:false});tnState.badge=true}
 }
 if(tnState.badge&&(lit>0||!inside)){
  if(typeof clearQuestBadge==='function')clearQuestBadge('tunnel/light');
  tnState.badge=false;
 }
 if(!inside&&tnState.hinted&&tnState.dark<.05)tnState.hinted=false;
 // A flash of the light suit that sweeps over a sealed door opens it (the E action does too).
 if(inside&&lit>0&&net.doors&&typeof suitFx!=='undefined'&&suitFx.flashes.length){
  for(const d of net.doors){
   if(tnDoorOpen(d))continue;
   for(const f of suitFx.flashes){
    const x=d.x-f.x,y=d.y-f.y,z=d.z-f.z,dist=Math.hypot(x,y,z);
    if(dist<.1||dist>(f.range||12)+2||(x*f.dx+y*f.dy+z*f.dz)/dist<.45)continue;
    oceanHistory.add(d.id);tnState.flash=1;
    if(typeof sparks==='function')sparks(d.x,d.y,d.z,'#fff6c8',16);
    if(typeof csWorld==='function'&&csWorld('door',d))void 0;else if(typeof playFoley==='function')playFoley('buoy',d,.5,30);
    if(typeof sfxHas==='function'&&sfxHas('doorGrind'))sfx('doorGrind',d,{vol:1.3});   // stone grinding on its hinge (sfx-world.js)
    if(typeof announce==='function')announce(mt('The sigil flares and the stone door grinds open','Das Siegel flammt auf, die Steintür schwingt knirschend auf'),4);
    break;
   }
  }
 }
 // Sleeping dwellers wake when Sola comes close or one of them is hurt.
 if(net&&net.mobs)for(const e of net.mobs){
  if(!e.hp||!(e.sleep>0))continue;
  if(Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<5.5||e.hp<e.maxHp){e.sleep=0;if(typeof playFoley==='function')playFoley('hurt',e,.12,14)}
  else e.cool=Math.max(e.cool||0,.6);
 }
}
// Third-person camera inside a tube: pull the arm in so the camera never ends up in the rock.
function tnArm(arm,yaw,pitch,dt=.016){
 const net=tnState.net;
 if(!net&&tnState.isle&&typeof isleTunnelOpen==='function'){
  // In an island sea tunnel: stop the arm where the ray leaves the bore.
  const cp=Math.cos(pitch),dx=-cp*Math.sin(yaw),dy=Math.sin(pitch),dz=-cp*Math.cos(yaw);
  let best=arm;
  for(let t=.8;t<=arm;t+=.5){
   const x=p.x+dx*t,y=p.y+dy*t,z=p.z+dz*t;
   if(y<bottomAt(x,z)+.45&&!isleTunnelOpen(x,z,.45,y)){best=Math.max(2.2,t-.9);break}
  }
  if(best<tnState.armK)tnState.armK+=(best-tnState.armK)*Math.min(1,dt*18);else tnState.armK+=(best-tnState.armK)*Math.min(1,dt*2.2);
  return Math.min(arm,tnState.armK);
 }
 if(!net){tnState.armK=99;return arm}
 const cp=Math.cos(pitch),dx=-cp*Math.sin(yaw),dy=Math.sin(pitch),dz=-cp*Math.cos(yaw);
 let best=arm;
 for(let t=.8;t<=arm;t+=.5){
  const x=p.x+dx*t,y=p.y+dy*t,z=p.z+dz*t;
  if(tnShell(net,x,y,z,.45)){best=Math.max(2.2,t-.9);break}
 }
 // Snap in quickly, ease out slowly.
 if(best<tnState.armK)tnState.armK+=(best-tnState.armK)*Math.min(1,dt*18);else tnState.armK+=(best-tnState.armK)*Math.min(1,dt*2.2);
 if(tnState.armK>arm||tnState.armK>=98)tnState.armK=Math.min(arm,tnState.armK);
 return Math.min(arm,tnState.armK);
}
// ---------- interaction ----------
function tnNearest(){
 const net=tnState.net;
 if(!net||tnLightRadius()<=0)return null;
 let best=null,bd=1e9;
 for(const it of net.loot){
  const reach=it.kind==='portal'?2.6:2.4;
  if(it.kind!=='portal'&&it.kind!=='mural'&&oceanHistory.has(it.id))continue;
  const d=Math.hypot(it.x-p.x,it.y-p.y,it.z-p.z);
  if(d<reach&&d<bd){bd=d;best={kind:it.kind,item:it}}
 }
 for(const d of net.doors||[]){
  if(tnDoorOpen(d))continue;
  const dist=Math.hypot(d.x-p.x,d.y-p.y,d.z-p.z);
  if(dist<d.r+2.4&&dist<bd){bd=dist;best={kind:'door',item:d}}
 }
 return best;
}
function tnTarget(){
 tnState.hit=null;
 if(choir||!tnState.net)return '';
 const h=tnNearest();
 if(!h)return '';
 tnState.hit=h;return 'tunnel';
}
function tnPrompt(){
 if(!tnState.hit&&tnTarget()!=='tunnel')return '';
 const h=tnState.hit;
 const text={
  mural:oceanHistory.has(h.item.id)?mt('Read the mural again','Das Wandbild noch einmal lesen'):mt('Read the mural','Das Wandbild lesen'),
  nest:mt('Take the pearls from the nest','Perlen aus dem Nest nehmen'),
  chest:mt('Open the sunken chest','Die versunkene Truhe öffnen'),
  portal:mt('Step through the shortcut','Durch die Abkürzung schwimmen'),
  door:mt('Flash the sealed door with the lamp','Die versiegelte Tür mit der Lampe anleuchten')
 }[h.kind];
 return 'E · '+text;
}
function tnPartner(net){
 if(net.partner!==undefined)return net.partner;
 let best=null,bd=1e9;
 for(let i=net.gx-2;i<=net.gx+2;i++)for(let j=net.gz-2;j<=net.gz+2;j++){
  if(i===net.gx&&j===net.gz)continue;
  const o=tnCellNet(i,j);
  if(!o||!o.portal)continue;
  const d=Math.hypot(o.x-net.x,o.z-net.z);
  if(d<bd||d===bd&&best&&o.id<best.id){bd=d;best=o}
 }
 return net.partner=best;
}
function tnInteract(){
 if(!tnState.hit)tnTarget();
 const h=tnState.hit;tnState.hit=null;
 if(!h)return false;
 const it=h.item,net=tnState.net;
 if(h.kind==='mural'){
  const line=tnMuralLines[it.seed%tnMuralLines.length],first=!oceanHistory.has(it.id);
  oceanHistory.add(it.id);
  if(first&&typeof gainXP==='function')gainXP(3);
  announce(mt(...line),6);
  if(typeof playFoley==='function')playFoley('relay',it,.2,20);
  if(first&&typeof saveCampaign==='function')saveCampaign();
  return true;
 }
 if(h.kind==='nest'){
  oceanHistory.add(it.id);pearls+=it.pearls;
  if(typeof gainXP==='function')gainXP(4);
  sparks(it.x,it.y+.3,it.z,'#fff6e0',10);
  if(typeof playFoley==='function')playFoley('clamOpen',it,.5,24);
  announce(mt('Pearl nest','Perlennest')+' · +'+it.pearls+' '+mt('pearls','Perlen'),4);
  if(typeof updateHud==='function')updateHud();if(typeof saveCampaign==='function')saveCampaign();
  return true;
 }
 if(h.kind==='chest'){
  oceanHistory.add(it.id);pearls+=it.pearls;inventory[it.supply]=(inventory[it.supply]||0)+1;
  const leveled=typeof gainXP==='function'&&gainXP(it.xp);
  sparks(it.x,it.y+.4,it.z,'#ffd27a',12);
  if(typeof playFoley==='function')playFoley('crate',it,.3,24);
  announce(mt('Sunken chest','Versunkene Truhe')+' · +1 '+(supplies[it.supply]?.name??it.supply)+' · +'+it.pearls+' '+mt('pearls','Perlen')+(leveled?' · '+mt('Level up','Stufe erreicht'):''),5);
  if(typeof updateHud==='function')updateHud();if(typeof saveCampaign==='function')saveCampaign();
  return true;
 }
 if(h.kind==='door'){
  oceanHistory.add(it.id);tnState.flash=1;
  sparks(it.x,it.y,it.z,'#fff6c8',16);
  if(typeof csWorld==='function'&&csWorld('door',it))void 0;else if(typeof playFoley==='function')playFoley('buoy',it,.5,30);
  if(typeof sfxHas==='function'&&sfxHas('doorGrind'))sfx('doorGrind',it,{vol:1.3});
  announce(mt('The sigil flares and the stone door grinds open','Das Siegel flammt auf, die Steintür schwingt knirschend auf'),4);
  if(typeof saveCampaign==='function')saveCampaign();
  return true;
 }
 if(h.kind==='portal'){
  const to=tnPartner(net);
  if(!to||!to.portal){announce(mt('The shortcut is silent · Nothing answers from the other side','Die Abkürzung schweigt · Von drüben antwortet nichts'),3);return true}
  const a=to.portal.ang+3.1416,x=to.portal.x+Math.cos(a)*2.2,z=to.portal.z+Math.sin(a)*2.2;
  Object.assign(p,{x,y:to.portal.y,z,vx:0,vy:0,vz:0});
  Object.assign(buddy,{x:x+1.2,y:p.y+.3,z});
  lock=null;oceanCenter='';if(typeof streamOcean==='function')streamOcean();
  tnState.wait=1;
  sparks(p.x,p.y,p.z,'#9fe9ff',18);
  if(typeof playFoley==='function')playFoley('suitChange',p,.5,40);
  announce(mt('Shortcut · '+Math.round(Math.hypot(to.x-net.x,to.z-net.z)*metersPerUnit)+' m in a heartbeat','Abkürzung · '+Math.round(Math.hypot(to.x-net.x,to.z-net.z)*metersPerUnit)+' m in einem Herzschlag'),5);
  return true;
 }
 return false;
}
// ---------- dwellers (called from streamOcean) ----------
function tnMobs(){
 const out=[];
 if(choir)return out;
 tnSync();
 const gx=Math.floor(p.x/tnCell),gz=Math.floor(p.z/tnCell);
 for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
  if(Math.hypot((i+.5)*tnCell-p.x,(j+.5)*tnCell-p.z)>tnCell*.5+tnReach+60)continue;
  const net=tnCellNet(i,j);
  if(!net||Math.hypot(net.x-p.x,net.z-p.z)>net.reach+70)continue;
  if(!net.mobs){
   net.mobs=net.mobSpec.map(m=>{
    const role=m.type==='moray'?26:m.type==='cave'?25:18;
    const e=assignRole({x:m.x,y:m.y,z:m.z,homeX:m.x,homeY:m.y,homeZ:m.z,kind:'shark',sector:-1,boss:false,angle:0,flash:0,wind:0,lunge:0,cool:1,ax:0,ay:0,az:0,oceanId:m.id},role,m.rank);
    e.role=Object.assign({},e.role,{name:m.type==='moray'?'Moray eel':m.type==='cave'?'Blind cave fish':'Tunnel crab'});
    e.cave=m.type;e.sleep=1;
    return e;
   });
  }
  for(const e of net.mobs)if(!oceanHistory.has(e.oceanId)||e.death)out.push(e);
 }
 return out;
}
// ---------- echo, chart ----------
function tnEchoes(range){
 const out=[];
 if(choir||tutorialActive)return out;
 tnSync();
 const g0=Math.floor((p.x-range)/tnCell),g1=Math.floor((p.x+range)/tnCell),h0=Math.floor((p.z-range)/tnCell),h1=Math.floor((p.z+range)/tnCell);
 for(let i=g0;i<=g1;i++)for(let j=h0;j<=h1;j++){
  const net=tnCellNet(i,j);
  if(!net)continue;
  for(const e of net.entrances){
   const n=net.nodes[e];
   if(Math.hypot(n.x-p.x,n.y-p.y,n.z-p.z)>range)continue;
   out.push({item:{x:n.x,y:n.y+1,z:n.z,id:'tn/in/'+net.id+'/'+e},name:mt('Tunnel entrance','Tunneleingang')});
   oceanHistory.add('tn/seen/'+net.id);
  }
 }
 return out;
}
function tnSurveyDots(dot){
 if(choir||tutorialActive)return;
 const gx=Math.floor(p.x/tnCell),gz=Math.floor(p.z/tnCell);
 for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
  const net=tnCellNet(i,j);
  if(!net||!oceanHistory.has('tn/seen/'+net.id)&&Math.hypot(net.x-p.x,net.z-p.z)>net.reach)continue;
  for(const e of net.entrances){const n=net.nodes[e];if(Math.hypot(n.x-p.x,n.z-p.z)<150)dot(n.x,n.z,'#9fe9ff',3.2)}
 }
 // Sea tunnel mouths on the large islands nearby.
 if(typeof bigIslesNear==='function')for(const b of bigIslesNear(p.x,p.z,260)){
  const isle=islandCell(b.ix,b.iz);
  for(const T of isle?.tunnels||[])for(const m of [T.m0,T.m1]){const q=isleTunPoint(T,m);if(Math.hypot(q[0]-p.x,q[2]-p.z)<260)dot(q[0],q[2],'#7fe8d8',3.2)}
 }
}
// Marks a network as known the first time Sola is inside its bounding circle.
function tnNoteSeen(){
 const net=tnState.net;
 if(net&&!oceanHistory.has('tn/seen/'+net.id))oceanHistory.add('tn/seen/'+net.id);
}
if(typeof german==='object'&&german){
 Object.assign(german,{'Moray eel':'Muräne','Blind cave fish':'Blinder Höhlenfisch','Tunnel crab':'Tunnelkrabbe','Tunnel entrance':'Tunneleingang'});
}
