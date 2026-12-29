'use strict';
// v108 giants and mussels: two stateless layers of new ocean life (like surface.js).
//
// GIANT WHALES. Blue, fin, humpback and sperm whales drift along long deterministic loops in the
// open sea. They are peaceful scenery: no damage, no collider, not lockable, never in `enemies`.
// Placement is a hash per 160-unit cell (independent `oh()` rolls, worldSeed mixed in), so
// the ocean generator's sequential random stream and its baseline are untouched. Position is a pure
// function of (cell, time): nothing is stored. A humpback cell may hold a pod (2-3 adults and a
// calf). The first sighting of each species is remembered as 'giant/<kind>' in oceanHistory.
//
// SCALE. The world is 5 m per unit for ranges and depth read-outs, but Sola's mesh is 3.56 units
// long for a real beluga of about 4.5 m. Whales are built to the same ratio as Sola, so a 27 m blue
// whale is 6 times Sola's length (21.4 units) and dwarfs the orca enemy (2.6 units).
//
// GIANT MUSSELS. Seabed clams in hashed clusters are hard shells. Touching one only bounces you off;
// it has to be CRACKED: ram it while sprinting or dashing (1.5 hits), lash it with the tail whip (T)
// or hit it with a Tide shot (1 hit each), pry at it with E (1 hit), or break it with a charged shot
// or a Breaker shockwave (instant). A small shell takes 3 hit points, a great one 6; every hit adds
// a visible crack line. A cracked shell pops open and releases 3-6 oxygen BUBBLES (12 from a great
// mussel), glowing pickups worth +8% air each that rise slowly for 20 s and drift toward the diver
// when close. A pearl chance stays. The empty shell stays open for a few minutes, then closes again.
// Open and crack state live in runtime maps keyed by 'mussel/...' ids (not saved, a reload re-closes
// every shell). The first mussel ever opened is remembered as 'mussel/found'.
// Everything here uses the `gn` prefix; the public entry points are tickGiants, drawGiants,
// musselTarget, musselPrompt, musselInteract and musselStrike.
const gnCell=160,gnRange=560,gnMCell=48,gnSolaLength=3.56,gnUnit=gnSolaLength/4.5;
const gnMusselAir=.08,gnMusselRegrow=240,gnBigRegrow=420,gnMusselHintAir=.4,gnBubbleLife=20,gnBubbleMagnet=4.5,gnBubbleMax=72;
const gnCrackNeed={small:3,big:6},gnHitWeight={ram:1.5,whip:1,shot:1,pry:1,charged:99,shock:99};
let gnSeed=null,gnCells=new Map(),gnMClusters=new Map(),gnStarterList=null,gnClock=0,gnNextCall=14,gnNextHint=0;
let gnListKey='',gnList=[],gnHit=null,gnPals=new Map(),gnProfiles=new Map();
const gnOpened=new Map(),gnCracks=new Map(),gnBubbles=[],gnBlows=new Map(),gnStats={whales:0,faces:0,shells:0},gnPose0={};
const gnPow=(s,e)=>Math.sign(s)*Math.abs(s)**e;
const gnClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const gnHash=(a,b,c)=>{const v=Math.sin(a*12.9898+b*78.233+c*37.719)*43758.5453;return v-Math.floor(v)};
const gnSmooth=x=>{x=gnClamp(x,0,1);return x*x*(3-2*x)};

// ---------------------------------------------------------------------------------------------
// Species. Body keys: [z, half-width, half-height, centre height, cross-section exponent, pleats],
// z from -0.5 (tail) to +0.5 (snout), sizes as fractions of the body length. Exponent 2 is an
// ellipse; larger values give the blocky sperm whale head and the flat blue whale rostrum.
const gnBlueKeys=[
 [-.50,.005,.014,0,2,0],[-.45,.010,.026,.002,2,0],[-.38,.022,.045,.004,2,0],[-.28,.046,.066,.006,2,0],
 [-.15,.066,.077,.004,2,0],[-.02,.074,.080,0,2,1],[.10,.073,.076,-.004,2.2,1],[.22,.066,.066,-.010,2.4,1],
 [.32,.054,.050,-.014,2.7,1],[.41,.038,.032,-.016,3,0],[.47,.018,.014,-.016,3,0],[.50,0,0,-.016,2,0]
];
const gnSpecies={
 blue:{name:['Blue whale','Blauwal'],metres:27,keys:gnBlueKeys,
  skin:['#d4dfe2','#94abba','#627f95','#45627c'],mottle:.10,pleatTone:.12,
  fluke:{span:.135,edge:[[0,.030],[.3,.016],[.62,-.012],[.92,-.050],[1,-.060],[.86,-.062],[.64,-.050],[.36,-.040],[.12,-.036],[0,-.030]],top:'#4a667f',under:'#b8c9cf'},
  flipper:{len:.11,chord:.04,z:.17,droop:.7,flap:.12,top:'#56738b',under:'#c4d3d8',bumps:0},
  dorsal:{z:-.30,h:.014,len:.05,sweep:.03,color:'#4f6c85'},
  blow:{z:.27,height:7,spread:1.6},eye:.30,
  surface:1.2,dive:16,period:150,speed:1.9,cruise:3,beat:7,calls:'whaleBlue',callRate:1,weight:.30,column:55},
 fin:{name:['Fin whale','Finnwal'],metres:21,
  keys:gnBlueKeys.map(([z,w,h,cy,sq,pl])=>[z,w*.86,h*.9,cy,sq,pl]),
  skin:['#e8eef0','#98a8b0','#5b6a73','#3a464f'],mottle:.07,pleatTone:.1,
  fluke:{span:.125,edge:[[0,.028],[.3,.014],[.62,-.012],[.92,-.048],[1,-.058],[.86,-.060],[.64,-.048],[.36,-.038],[.12,-.034],[0,-.028]],top:'#44525b',under:'#c9d3d6'},
  flipper:{len:.10,chord:.034,z:.18,droop:.65,flap:.12,top:'#4b5961',under:'#d3dbdd',bumps:0},
  dorsal:{z:-.29,h:.034,len:.06,sweep:.05,color:'#44525b'},
  blow:{z:.26,height:5.5,spread:1.3},eye:.29,
  surface:1.0,dive:20,period:120,speed:2.2,cruise:3,beat:6,calls:'whaleFin',callRate:1,weight:.20,column:50},
 humpback:{name:['Humpback whale','Buckelwal'],metres:15,
  keys:[
   [-.50,.005,.016,0,2,0],[-.44,.011,.032,.002,2,0],[-.35,.034,.060,.004,2,0],[-.22,.074,.092,.002,2,0],
   [-.08,.104,.112,0,2,0],[.06,.112,.116,-.006,2,1],[.18,.106,.106,-.012,2.2,1],[.30,.090,.084,-.016,2.5,1],
   [.40,.066,.055,-.018,2.9,0],[.47,.036,.026,-.02,3,0],[.50,0,0,-.02,2,0]
  ],
  skin:['#f1f4f3','#b4bec3','#4d5a65','#242e37'],mottle:.06,pleatTone:.16,belly:.55,
  fluke:{span:.17,edge:[[0,.032],[.3,.016],[.62,-.016],[.92,-.054],[1,-.066],[.86,-.058],[.80,-.074],[.70,-.058],[.60,-.074],[.50,-.057],[.38,-.068],[.24,-.050],[.10,-.046],[0,-.040]],top:'#27323c',under:'#e8ecec'},
  flipper:{len:.31,chord:.075,z:.12,droop:.9,flap:.24,top:'#cdd6da',under:'#f2f5f5',bumps:5},
  dorsal:{z:-.25,h:.026,len:.05,sweep:.015,color:'#2a343e',hump:true},
  blow:{z:.26,height:3.4,spread:1.1},eye:.33,tubercles:true,
  surface:.9,dive:44,period:80,speed:2.0,cruise:5,beat:5,calls:'whaleHumpback',callRate:1,weight:.30,column:38,fluke_up:true},
 sperm:{name:['Sperm whale','Pottwal'],metres:16,
  keys:[
   [-.50,.005,.014,0,2,0],[-.44,.011,.030,0,2,0],[-.34,.040,.066,.002,2,0],[-.20,.082,.102,.004,2,0],
   [-.04,.100,.122,.006,2.2,0],[.12,.106,.135,.012,2.8,0],[.26,.108,.148,.022,3.6,0],[.38,.106,.150,.030,4,0],
   [.46,.094,.136,.030,4,0],[.495,.060,.100,.026,3.2,0],[.50,0,0,.024,2,0]
  ],
  skin:['#9a948d','#77726d','#5a5653','#413e3c'],mottle:.12,pleatTone:0,wrinkle:true,
  fluke:{span:.14,edge:[[0,.030],[.3,.014],[.62,-.014],[.92,-.046],[1,-.052],[.86,-.052],[.64,-.046],[.36,-.038],[.12,-.034],[0,-.030]],top:'#4e4a47',under:'#8a857f'},
  flipper:{len:.06,chord:.04,z:.20,droop:.6,flap:.1,top:'#58544f',under:'#8a857f',bumps:0},
  dorsal:{z:-.22,h:.03,len:.07,sweep:.0,color:'#57534f',hump:true},
  blow:{z:.43,height:2.4,spread:1.0,slant:.8},eye:.31,jaw:true,
  surface:1.0,dive:55,period:110,speed:1.7,cruise:4,beat:6.5,calls:'whaleSperm',callRate:1,weight:.20,column:85,fluke_up:true}
};
const gnKinds=['blue','fin','humpback','sperm'];
for(const kind of gnKinds){const sp=gnSpecies[kind];sp.kind=kind;sp.length=sp.metres*gnUnit}

// Catmull-Rom the key rows into a smooth profile (sub rows per key interval).
function gnProfile(kind,sub){
 const id=kind+sub;
 if(gnProfiles.has(id))return gnProfiles.get(id);
 const keys=gnSpecies[kind].keys,at=i=>keys[Math.max(0,Math.min(keys.length-1,i))],out=[];
 for(let s=0;s<keys.length-1;s++)for(let j=0;j<sub;j++){
  const t=j/sub,t2=t*t,t3=t2*t,a=at(s-1),b=at(s),c=at(s+1),d=at(s+2),row=[];
  for(let k=0;k<6;k++)row.push(.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3));
  row[1]=Math.max(0,row[1]);row[2]=Math.max(0,row[2]);row[4]=Math.max(2,row[4]);row[5]=row[5]>.5?1:0;
  out.push(row);
 }
 out.push(keys[keys.length-1].slice());
 gnProfiles.set(id,out);return out;
}
// Width, height and centre height at fraction z (linear in the dense profile).
function gnShape(kind,z){
 const rows=gnProfile(kind,3);
 for(let i=0;i<rows.length-1;i++){
  if(z<=rows[i+1][0]||i===rows.length-2){
   const a=rows[i],b=rows[i+1],t=gnClamp((z-a[0])/((b[0]-a[0])||1),0,1);
   return {w:a[1]+(b[1]-a[1])*t,h:a[2]+(b[2]-a[2])*t,cy:a[3]+(b[3]-a[3])*t};
  }
 }
 return {w:0,h:0,cy:0};
}
function gnPalette(sp){
 if(gnPals.has(sp.kind))return gnPals.get(sp.kind);
 const pal=[];for(let i=0;i<=16;i++)pal.push(material(sp.skin,i/16));
 gnPals.set(sp.kind,pal);return pal;
}

// ---------------------------------------------------------------------------------------------
// Placement: one candidate per 160-unit cell, a loop path, optional pod.
function gnSync(){
 if(gnSeed===worldSeed)return;
 gnSeed=worldSeed;gnCells=new Map();gnMClusters=new Map();gnStarterList=null;gnList=[];gnListKey='';gnOpened.clear();gnCracks.clear();gnCooldown.clear();gnBubbles.length=0;gnBlows.clear();gnHit=null;
}
function gnOpenSea(x,z){return typeof offshore==='function'?offshore(x,z):0}
function gnClearOfLand(x,z,m){
 if(typeof sfClear==='function'){if(typeof sfSync==='function')sfSync();return sfClear(x,z,m)}
 return true;
}
function gnNearIsland(x,z,range){
 if(typeof bigIsleOver==='function'){const b=bigIsleOver(x,z,range);if(b&&Math.hypot(b.x-x,b.z-z)<range+b.rmax)return true;}
 const ix=Math.round(x/islandSpacing),iz=Math.round(z/islandSpacing),r=Math.ceil(range/islandSpacing);
 for(let i=ix-r;i<=ix+r;i++)for(let j=iz-r;j<=iz+r;j++){
  const isle=islandCell(i,j);if(isle&&Math.hypot(isle.x-x,isle.z-z)<range)return true;
 }
 return false;
}
// Is the whole loop (centre, radii, rotation) open water: outside the district, clear of island
// coasts and city lots? Samples 40 points; `margin` is the clearance beside the track.
function gnLoopClear(cx,cz,rx,rz,rot,margin){
 const cr=Math.cos(rot),sr=Math.sin(rot);
 for(let k=0;k<40;k++){
  const a=k*TAU/40,ex=Math.cos(a)*rx,ez=Math.sin(a)*rz,x=cx+ex*cr-ez*sr,z=cz+ex*sr+ez*cr;
  if(gnOpenSea(x,z)<margin+6||!gnClearOfLand(x,z,margin))return false;
 }
 return gnClearOfLand(cx,cz,margin);
}
function gnWhaleCell(gx,gz){
 gnSync();
 const key=(gx+4096)*8192+gz+4096;
 if(gnCells.has(key))return gnCells.get(key);
 trimCache(gnCells,600,250);
 let c=null;
 const px=(gx+oh(gx,gz,9111))*gnCell,pz=(gz+oh(gx,gz,9112))*gnCell,open=gnOpenSea(px,pz);
 // The sea is dotted with islands, so each cell tries several centres and loop sizes until one fits.
 // One designated cell per 2x2 block always tries to hold a whale, so a long cruise never passes empty
 // water; the rest of the cells roll for extra whales.
 const sx=Math.floor(gx/2),sz=Math.floor(gz/2),forced=gx-sx*2===Math.floor(oh(sx,sz,9400)*2)&&gz-sz*2===Math.floor(oh(sx,sz,9401)*2);
 if(!choir&&open>10&&(forced||oh(gx,gz,9110)<(open>60?.07:.04))){
  const bed=bottomAt(px,pz),column=seaLevel-bed,island=gnNearIsland(px,pz,150);
  const weights=gnKinds.map(k=>{const sp=gnSpecies[k];return column>=sp.column?sp.weight*(k==='humpback'&&island?1.8:k==='sperm'&&island?.4:1):0});
  const total=weights.reduce((a,b)=>a+b,0);
  if(total>0){
   let roll=oh(gx,gz,9113)*total,kind=gnKinds[0];
   for(let i=0;i<gnKinds.length;i++){if(roll<weights[i]){kind=gnKinds[i];break}roll-=weights[i]}
   const sp=gnSpecies[kind],L=sp.length,dir=oh(gx,gz,9117)<.5?1:-1,phase=oh(gx,gz,9118)*TAU;
   let fit=null;
   for(let a=0;a<24&&!fit;a++){
    const ax=a?(gx+oh(gx,gz,9200+a*3))*gnCell:px,az=a?(gz+oh(gx,gz,9201+a*3))*gnCell:pz,rot=oh(gx,gz,9202+a*3)*TAU,squash=.62+.38*oh(gx,gz,9116+a*5);
    for(const f of [2.7,2.2,1.8,1.5,1.25]){
     const rx=Math.min(62,f*L)*(.9+.2*oh(gx,gz,9114)),rz=rx*squash;
     if(rz<L*.95)continue;
     if(gnLoopClear(ax,az,rx,rz,rot,5+L*.12)){fit={cx:ax,cz:az,rx,rz,rot};break}
    }
   }
   if(fit){
    let bedMax=bed;
    for(let k=0;k<12;k++){
     const a=k*TAU/12,ex=Math.cos(a)*fit.rx,ez=Math.sin(a)*fit.rz,cr=Math.cos(fit.rot),sr=Math.sin(fit.rot);
     bedMax=Math.max(bedMax,bottomAt(fit.cx+ex*cr-ez*sr,fit.cz+ex*sr+ez*cr));
    }
    bedMax=Math.max(bedMax,bottomAt(fit.cx,fit.cz));
    const ySurf=seaLevel-sp.surface,yDeep=Math.max(bedMax+L*.1+6,ySurf-sp.dive);
    if(ySurf-yDeep>=Math.min(8,sp.dive*.4)){
     const members=[{ox:0,oz:0,oy:0,scale:1,phi:0,calf:false}];
     if(kind==='humpback'){
      const pod=oh(gx,gz,9119);
      if(pod<.28)members.push({ox:.11,oz:-.04,oy:-.07,scale:.46,phi:.004,calf:true}); // mother and calf
      else if(pod<.55){ // a pod of two or three adults with a calf
       members.push({ox:.5,oz:-.22,oy:.01,scale:.94,phi:.012,calf:false});
       if(pod>=.45)members.push({ox:-.46,oz:-.34,oy:-.01,scale:.9,phi:.02,calf:false});
       members.push({ox:.13,oz:-.04,oy:-.07,scale:.45,phi:.004,calf:true});
      }
     }
     c={id:'giant/'+kind+'/'+gx+','+gz,kind,gx,gz,cx:fit.cx,cz:fit.cz,rx:fit.rx,rz:fit.rz,rot:fit.rot,dir,phase,L,yDeep,ySurf,members,
      seed:gx*17.31+gz*9.73+worldSeed*.011,speed:sp.speed*(.85+.3*oh(gx,gz,9120)),period:sp.period*(.85+.3*oh(gx,gz,9121)),offset:oh(gx,gz,9122)};
    }
   }
  }
 }
 gnCells.set(key,c);return c;
}
// Cells within `reach` units of (x,z) that hold a whale group.
function gnNearbyCells(x,z,reach=gnRange){
 const gx0=Math.floor(x/gnCell),gz0=Math.floor(z/gnCell),n=Math.ceil(reach/gnCell)+1,out=[];
 for(let i=gx0-n;i<=gx0+n;i++)for(let j=gz0-n;j<=gz0+n;j++){const c=gnWhaleCell(i,j);if(c)out.push(c)}
 return out;
}

// ---------------------------------------------------------------------------------------------
// Pose: a pure function of cell, member and time. Loops are ellipses; the dive cycle raises the
// whale to the surface (blow), then drops it to depth with the flukes up for deep divers.
function gnVertical(c,phi){
 phi-=Math.floor(phi);
 let s;
 if(phi<.2)s=1;else if(phi<.32)s=1-gnSmooth((phi-.2)/.12);else if(phi<.76)s=0;else s=gnSmooth((phi-.76)/.24);
 const wave=Math.sin(phi*TAU*2+c.seed)*Math.min(3,(c.ySurf-c.yDeep)*.08);
 return c.yDeep+(c.ySurf-c.yDeep)*s+(1-s)*wave;
}
function gnPose(c,mi,t,o={}){
 const m=c.members[mi],sp=gnSpecies[c.kind],L=c.L*m.scale;
 const mean=(c.rx+c.rz)/2,theta=(c.phase+c.dir*t*c.speed/mean);
 const ex=Math.cos(theta)*c.rx,ez=Math.sin(theta)*c.rz,cr=Math.cos(c.rot),sr=Math.sin(c.rot);
 const lx=c.rx*-Math.sin(theta)*c.dir,lz=c.rz*Math.cos(theta)*c.dir;
 const vx=lx*cr-lz*sr,vz=lx*sr+lz*cr,yaw=Math.atan2(vx,vz);
 // Formation offsets sit in the leader's frame (right, forward); calves hug the mother's flank.
 const side=m.ox*c.L,back=m.oz*c.L,fx=Math.sin(yaw),fz=Math.cos(yaw);
 o.x=c.cx+ex*cr-ez*sr+Math.cos(yaw)*side+fx*back;
 o.z=c.cz+ex*sr+ez*cr-Math.sin(yaw)*side+fz*back;
 const phi=t/c.period+c.offset+m.phi,dt=.5;
 o.y=gnVertical(c,phi)+m.oy*c.L;
 const dy=(gnVertical(c,phi+dt/c.period)-gnVertical(c,phi-dt/c.period))/(2*dt);
 o.pitch=gnClamp(Math.atan2(dy,c.speed*1.0),-1.15,1.15);
 const turn=c.dir*c.speed/mean;
 o.yaw=yaw;o.roll=gnClamp(-turn*(c.kind==='humpback'?5:3),-.2,.2)+(c.kind==='humpback'?.1*Math.sin(t*.13+c.seed):0);
 o.L=L;o.phi=phi-Math.floor(phi);o.kind=c.kind;o.calf=m.calf;o.period=c.period;
 const still=typeof preferences!=='undefined'&&preferences.motion;
 o.stroke=still?0:t*TAU/sp.beat*(m.calf?1.8:1)+c.seed+mi;
 o.amp=still?0:(.032+.006*c.speed)*(1+Math.min(1,Math.abs(dy)/3)*.5);
 o.flap=still?0:Math.sin(o.stroke*.5+1)*1;
 if(typeof whalerPressure==='function')whalerPressure(c,mi,t,o); // whaling ships (vessels.js): hunted whales dive, dead ones sink
 return o;
}
// Spout schedule: four blows spread over the surface window, each about two seconds long.
function gnBlowAge(o){
 const T=o.period;
 for(let k=0;k<4;k++){const age=(o.phi-(.02+k*.045))*T;if(age>=0&&age<2.2)return {k,age}}
 return null;
}

// ---------------------------------------------------------------------------------------------
// Drawing: smooth lofted body with analytic-by-difference normals, shared by whales and shells.
function gnFrame(o){
 const L=o.L,sy=Math.sin(o.yaw),cy=Math.cos(o.yaw),sp=Math.sin(o.pitch),cp=Math.cos(o.pitch),sr=Math.sin(o.roll),cr=Math.cos(o.roll);
 const s0=[cy,0,-sy],u0=[-sy*sp,cp,-cy*sp],f=[sy*cp,sp,cy*cp];
 const s=[0,1,2].map(k=>s0[k]*cr+u0[k]*sr),u=[0,1,2].map(k=>u0[k]*cr-s0[k]*sr);
 const amp=o.amp*L,stroke=o.stroke,x=o.x,y=o.y,z=o.z;
 const at=(side,up,fwd)=>{
  const aft=gnClamp((.1*L-fwd)/(.6*L),0,1);
  if(amp)up+=aft*aft*amp*Math.sin(stroke-aft*2.4);
  return [x+s[0]*side+u[0]*up+f[0]*fwd,y+s[1]*side+u[1]*up+f[1]*fwd,z+s[2]*side+u[2]*up+f[2]*fwd];
 };
 at.up=u;at.fwd=f;return at;
}
function gnNormals(rows,ref,flip,tail,head){
 const R=rows.length,N=rows[0].length,out=new Array(R);
 for(let r=0;r<R;r++){
  const row=rows[r],a=rows[r>0?r-1:0],b=rows[r<R-1?r+1:R-1],o=new Array(N);
  for(let i=0;i<N;i++){
   const P=row[i],l=row[(i+N-1)%N],n=row[(i+1)%N];
   const ax=b[i][0]-a[i][0],ay=b[i][1]-a[i][1],az=b[i][2]-a[i][2],sx=n[0]-l[0],sy=n[1]-l[1],sz=n[2]-l[2];
   let nx=ay*sz-az*sy,ny=az*sx-ax*sz,nz=ax*sy-ay*sx,len=Math.hypot(nx,ny,nz);
   if(len<1e-9){
    const d=r<R/2?tail:head;nx=d[0];ny=d[1];nz=d[2];len=1;
   }else{
    const C=ref[r];
    if(nx*(P[0]-C[0])+ny*(P[1]-C[1])+nz*(P[2]-C[2])<0){nx=-nx;ny=-ny;nz=-nz}
   }
   o[i]=flip?[-nx/len,-ny/len,-nz/len]:[nx/len,ny/len,nz/len];
  }
  out[r]=o;
 }
 return out;
}
function gnQuads(rows,nrm,color,material){
 const R=rows.length,N=rows[0].length;
 for(let r=0;r<R-1;r++)for(let i=0;i<N;i++){
  const k=(i+1)%N;
  polygon([rows[r][i],rows[r][k],rows[r+1][k],rows[r+1][i]],color(r,i),null,[nrm[r][i],nrm[r][k],nrm[r+1][k],nrm[r+1][i]],material);
  gnStats.faces++;
 }
}
// A two-sided sheet (fin, fluke): pts in world space, top colour on the side facing `up`.
function gnSheet(pts,up,top,under){
 const a=pts[0],b=pts[pts.length>>1],c=pts[pts.length-1];
 let nx=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),nz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const len=Math.hypot(nx,ny,nz)||1;nx/=len;ny/=len;nz/=len;
 if(nx*up[0]+ny*up[1]+nz*up[2]<0){nx=-nx;ny=-ny;nz=-nz}
 polygon(pts,top,null,pts.map(()=>[nx,ny,nz]),surface.skin);
 polygon(pts.slice().reverse(),under,null,pts.map(()=>[-nx,-ny,-nz]),surface.skin);
 gnStats.faces+=2;
}
function gnWhale(o,lod,seed){
 const sp=gnSpecies[o.kind],L=o.L,at=gnFrame(o),pal=gnPalette(sp);
 const sub=lod===0?3:lod===1?2:1,sides=lod===0?22:lod===1?14:10,prof=gnProfile(o.kind,sub),R=prof.length;
 const rows=new Array(R),ref=new Array(R);
 for(let r=0;r<R;r++){
  const [zf,w,h,cy,sq,pl]=prof[r],row=new Array(sides);
  for(let i=0;i<sides;i++){
   const a=i*TAU/sides,s=Math.sin(a),c=Math.cos(a);
   const g=pl&&c<-.2&&i%2?.985:1;
   row[i]=at(w*L*gnPow(s,2/sq)*g,(cy+h*gnPow(c,2/sq)*g)*L,zf*L);
  }
  rows[r]=row;ref[r]=at(0,cy*L,zf*L);
 }
 const dir=(a,b)=>{const d=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],l=Math.hypot(...d)||1;return [d[0]/l,d[1]/l,d[2]/l]};
 const nrm=gnNormals(rows,ref,false,dir(ref[0],ref[1]),dir(ref[R-1],ref[R-2]));
 const belly=sp.belly??.5,dark='#1d2831',noise=sp.mottle;
 gnQuads(rows,nrm,(r,i)=>{
  const m=(i+.5)*TAU/sides,cm=Math.cos(m),zf=prof[r][0];
  let t=(cm+1)*.5;
  if(belly>.5)t=gnSmooth(t/belly)*.9+t*.1; // larger pale belly
  t+=(gnHash(seed,r,i)-.5)*noise*(sp.wrinkle&&zf<.15?2:1);
  if(prof[r][5]&&cm<-.2&&sp.pleatTone)t+=(i%2?-1:1)*sp.pleatTone*.5;
  if(sp.wrinkle&&zf<.2)t+=Math.sin(zf*140+i*.9)*.035;
  // Mouth line: a dark seam below the eye line along the head.
  if(lod<2&&zf>(o.kind==='sperm'?.34:.2)&&Math.abs(Math.sin(m))>.88&&cm<-.1&&cm>-.55)return dark;
  return pal[gnClamp(Math.round(t*16),0,16)];
 },surface.skin);
 const top=(z)=>{const s=gnShape(o.kind,z);return (s.cy+s.h)*L};
 const up=at.up;
 // Dorsal fin or hump.
 const d=sp.dorsal;
 if(lod<2){
  const y0=top(d.z)-.004*L,len=d.len*L,h=d.h*L,zc=d.z*L;
  const levels=[[y0,zc+len*.5,zc-len*.5],[y0+h*.5,zc+len*.34-d.sweep*L*.4,zc-len*.46],[y0+h*.85,zc+len*.12-d.sweep*L*.8,zc-len*.38],[y0+h,zc-d.sweep*L,zc-len*.3]];
  if(typeof finBlade==='function')finBlade(at,levels,.012*L,d.color);
 }
 // Flukes: a notched, two-sided sheet; humpback trailing edges are scalloped.
 const fl=sp.fluke,span=fl.span*L*2,z0=-.5*L;
 for(const side of [-1,1]){
  const pts=fl.edge.map(([x,dz])=>at(side*x*span*.5,0,z0+dz*L));
  gnSheet(pts,up,fl.top,fl.under);
 }
 // Pectoral flippers: long and scalloped on a humpback.
 const fp=sp.flipper,shape=gnShape(o.kind,fp.z);
 for(const side of [-1,1]){
  const theta=fp.droop+o.flap*fp.flap,len=fp.len*L,chord=fp.chord*L;
  const bx=shape.w*L*.92,by=(shape.cy-shape.h*.45)*L,bz=fp.z*L;
  const centre=l=>[side*(bx+Math.cos(theta)*len*l),by-Math.sin(theta)*len*l,bz-len*.42*l];
  const lead=[],trail=[],steps=lod===2?3:fp.bumps?9:4;
  for(let j=0;j<=steps;j++){
   const l=j/steps,c=centre(l),wd=chord*(1-.72*l*l)*(l===0?.8:1);
   let bump=0;if(fp.bumps&&j>0&&j<steps)bump=(j%2?1:-.3)*chord*.16;
   lead.push(at(c[0],c[1],c[2]+wd*.35+bump));trail.push(at(c[0],c[1],c[2]-wd*.65));
  }
  gnSheet(lead.concat(trail.reverse()),up,fp.top,fp.under);
 }
 if(lod===0){
  // Eye, blowhole, humpback head knobs, sperm whale lower jaw.
  const hs=gnShape(o.kind,sp.eye);
  for(const side of [-1,1])mesh(...at(side*(hs.w*.97)*L,(hs.cy+hs.h*.05)*L,sp.eye*L),.0045*L,.0045*L,.0045*L,['#10171c'],o.yaw,6);
  if(sp.tubercles)for(let k=0;k<10;k++){
   const z=.31+.18*k/9,s=gnShape(o.kind,z);
   mesh(...at((k%3-1)*s.w*.28*L,(s.cy+s.h)*L*.99,z*L),.0085*L,.0085*L,.0085*L,['#b6bfc4','#4d5a65'],o.yaw,6,surface.skin);
   if(k%2)for(const side of [-1,1])mesh(...at(side*s.w*.82*L,(s.cy+s.h*.3)*L,z*L),.0065*L,.0065*L,.0065*L,['#a9b3b8','#4d5a65'],o.yaw,6,surface.skin);
  }
  if(sp.jaw)branch(at(0,(gnShape(o.kind,.2).cy-gnShape(o.kind,.2).h*.8)*L,.17*L),at(0,(gnShape(o.kind,.4).cy-gnShape(o.kind,.4).h*.82)*L,.46*L),.026*L,.014*L,'#d8d1c3',8,surface.skin);
 }
}
function gnPuff(x,y,z,r,op,tint='#eefcff'){
 if(op<.02||!attends(x,y,z,r,300))return;
 const quad=[[-1,-1],[1,-1],[1,1],[-1,1]];
 if(renderer){
  polygon(quad.map(([u,v])=>[x+yawCos*u*r+yawSin*pitchSin*v*r,y+pitchCos*v*r,z-yawSin*u*r+yawCos*pitchSin*v*r]),
   waterColor(tint,Math.min(.9,op)),null,quad.map(([u,v])=>[u,v,0]),surface.bubble);
  gnStats.faces++;return;
 }
 const q=onScreen(x,y,z);
 if(q&&q[2]>.5)faces.push({bubble:true,points:q,z:q[2],radius:Math.min(90,r*focal/q[2]),color:waterColor(tint,op*.6)});
}
function gnSpout(o,sp){
 const b=gnBlowAge(o);if(!b)return;
 const L=o.L,at=gnFrame(o),shape=gnShape(o.kind,sp.blow.z),base=at(0,(shape.cy+shape.h)*L,sp.blow.z*L);
 const age=b.age,h=sp.blow.height*(o.L/sp.length),spread=sp.blow.spread*(o.L/sp.length);
 const slant=sp.blow.slant||0,fwd=at.fwd;
 for(let i=0;i<12;i++){
  const t=i/11,rise=gnSmooth(Math.min(1,age/.7))*(1-t*.2)*h*(.15+.85*t),drift=age*.25*t;
  const fade=(1-age/2.2)**1.4*(1-t*.35);
  gnPuff(base[0]+fwd[0]*slant*t*2*(o.L/sp.length)+Math.sin(i*2.4)*spread*.12*t,Math.min(seaLevel+h*1.2,base[1]+rise),base[2]+fwd[2]*slant*t*2*(o.L/sp.length)+Math.cos(i*2.4)*spread*.12*t+drift*.2,.18*spread+t*.55*spread,fade*.5);
 }
}
// Live whale list near the player (rebuilt when the player changes cell).
function gnPlayerList(){
 gnSync();
 const key=Math.floor(p.x/gnCell*2)+','+Math.floor(p.z/gnCell*2);
 if(key!==gnListKey){gnListKey=key;gnList=gnNearbyCells(p.x,p.z,gnRange)}
 return gnList;
}
const gnPick=[];
function drawGiants(){
 if(choir)return;
 gnSync();
 gnStats.whales=0;gnStats.faces=0;gnStats.shells=0;
 const t=time,limit=Math.min(drawDistance,gnRange);
 gnPick.length=0;
 for(const c of gnPlayerList()){
  for(let mi=0;mi<c.members.length;mi++){
   const o=gnPose(c,mi,t,{});
   const dx=o.x-cam.x,dy=o.y-cam.y,dz=o.z-cam.z,d=Math.hypot(dx,dy,dz);
   if(d>limit+o.L)continue;
   if(!attends(o.x,o.y,o.z,o.L*.62,limit))continue;
   gnPick.push({o,d,c,mi});
  }
 }
 gnPick.sort((a,b)=>a.d-b.d);
 const cap=economy||preferences.quality==='fast'?3:6;
 for(let n=0;n<Math.min(cap,gnPick.length);n++){
  const {o,d,c,mi}=gnPick[n],q=d/o.L,lod=economy||preferences.quality==='fast'?Math.max(1,q<5?1:2):q<2.6?0:q<6.5?1:2;
  gnWhale(o,lod,c.seed+mi*3.7);gnStats.whales++;
  if(lod<2)gnSpout(o,gnSpecies[c.kind]);
  if(lod===0&&!preferences.motion&&o.phi>.2&&!o.calf){ // exhaled bubbles trail from the blowhole while diving
   const sp=gnSpecies[c.kind],at=gnFrame(o),sh=gnShape(c.kind,sp.blow.z),bh=at(0,(sh.cy+sh.h)*o.L,sp.blow.z*o.L);
   for(let k=0;k<4;k++){const u=(time*.4+k*.25)%1;bubble(bh[0]+Math.sin(k*5+time)*.3,bh[1]+u*5,bh[2]+Math.cos(k*3)*.3,.09+u*.1,Math.sin(u*Math.PI)*.5,k+u*4)}
  }
 }
 drawMussels();
 if(typeof drawTravel==='function')drawTravel();
}

// ---------------------------------------------------------------------------------------------
// Giant mussels.
function gnFreeSpot(x,z,bed){
 if(typeof barricade!=='undefined'&&Math.abs(x)<28&&Math.abs(z-barricade.z)<3.4)return false;
 if(bed>seaLevel-14)return false;
 if(typeof blocked==='function'&&blocked(x,z,.8,bed+.95))return false;
 return true;
}
const gnShellPalettes=[['#8e8a72','#6c7b66','#4b6761'],['#9a8c77','#7a6e5e','#554d46'],['#7f8f86','#5b7a76','#3f625f']];
function gnMakeShell(id,x,z,roll,big,i){
 const bed=bottomAt(x,z),size=big?1.9+roll[0]*.5:.7+roll[0]*.65;
 return {id,x,z,bed,size,big,a:roll[1]*TAU,ribs:6+Math.floor(roll[2]*3),variant:Math.floor(roll[3]*3)%3,pearl:roll[4],i,k:roll[1]*40+i};
}
// A cluster in cell (gx,gz) of 48 units. More often in shallows, kelp and the deep dark.
function gnMusselCluster(gx,gz){
 gnSync();
 const key=(gx+4096)*8192+gz+4096;
 if(gnMClusters.has(key))return gnMClusters.get(key);
 trimCache(gnMClusters,1200,500);
 let cl=null;
 const cx=(gx+.15+oh(gx,gz,9301)*.7)*gnMCell,cz=(gz+.15+oh(gx,gz,9302)*.7)*gnMCell;
 if(!choir){
  const bed=bottomAt(cx,cz),zone=gnOpenSea(cx,cz)>10&&typeof oceanZone==='function'?oceanZone(cx,cz):0;
  const pr=.32+(bed>-8?.14:0)+(bed<-30?.16:0)+(zone===2?.18:zone===3?.08:0)+(zone===4?-.08:0);
  if(oh(gx,gz,9300)<pr&&bed<seaLevel-14){
   const n=2+Math.floor(oh(gx,gz,9303)*3.4),shells=[];
   for(let i=0;i<n;i++){
    const ang=oh(gx,gz,9310+i*3)*TAU,rad=i?1.4+oh(gx,gz,9311+i*3)*4.8:0,x=cx+Math.cos(ang)*rad,z=cz+Math.sin(ang)*rad;
    if(!gnFreeSpot(x,z,bottomAt(x,z)))continue;
    if(shells.some(s=>Math.hypot(s.x-x,s.z-z)<1.9))continue;
    const roll=[oh(gx,gz,9330+i),oh(gx,gz,9340+i),oh(gx,gz,9350+i),oh(gx,gz,9360+i),oh(gx,gz,9370+i)];
    shells.push(gnMakeShell('mussel/'+gx+','+gz+'/'+i,x,z,roll,i===0&&oh(gx,gz,9304)<.16,i));
   }
   if(shells.length)cl={gx,gz,x:cx,z:cz,shells};
  }
 }
 gnMClusters.set(key,cl);return cl;
}
// The welcome cluster near the start: always a big shell first, in the yard before the bulkhead.
function gnStarter(){
 gnSync();
 if(gnStarterList)return gnStarterList;
 gnStarterList=[];
 const anchors=[[-12,34],[12,34],[-13,14],[13,14],[-9,44],[9,44],[0,26]];
 for(const [ax,az] of anchors){
  const shells=[];
  for(let k=0;k<70&&shells.length<4;k++){
   const ang=k*2.4+ax,rad=k?1.5+k*.12:0,x=ax+Math.cos(ang)*rad,z=az+Math.sin(ang)*rad,bed=bottomAt(x,z);
   if(Math.abs(x)>19||!gnFreeSpot(x,z,bed)||shells.some(s=>Math.hypot(s.x-x,s.z-z)<2.2))continue;
   const i=shells.length;
   shells.push(gnMakeShell('mussel/start/'+i,x,z,[i===0?.5:oh(i,7,9380),oh(ax,i,9381),oh(az,i,9382),oh(i,ax,9383),oh(i,az,9384)],i===0,i));
  }
  if(shells.length>=3){gnStarterList=shells;break}
 }
 return gnStarterList;
}
function gnShellsNear(x,z,range,out=[]){
 const gx0=Math.floor((x-range)/gnMCell),gx1=Math.floor((x+range)/gnMCell),gz0=Math.floor((z-range)/gnMCell),gz1=Math.floor((z+range)/gnMCell);
 for(let i=gx0;i<=gx1;i++)for(let j=gz0;j<=gz1;j++){const cl=gnMusselCluster(i,j);if(cl)for(const s of cl.shells)out.push(s)}
 for(const s of gnStarter())out.push(s);
 return out;
}
// Open amount 0..1: swings open in under half a second, closes slowly in the last seconds.
function gnOpenAmount(s){
 const rec=gnOpened.get(s.id);if(!rec)return 0;
 if(gnClock>=rec.until){gnOpened.delete(s.id);return 0}
 return gnClamp((gnClock-rec.t0)/.45,0,1)*gnClamp((rec.until-gnClock)/3,0,1);
}
const gnIsOpen=s=>gnOpened.has(s.id)&&gnClock<gnOpened.get(s.id).until;
function gnBurst(x,y,z,n,radius){
 for(let i=0;i<n;i++){
  const a=i*2.399,k=a+Math.random()*3;
  airBubbles.push({position:[x+Math.cos(k)*radius*Math.random(),y+.15,z+Math.sin(k)*radius*Math.random()],drift:[Math.cos(k)*.5,.4+Math.random()*.8,Math.sin(k)*.5],
   phase:k,age:0,life:.9+Math.random()*1.1,radius:.05+Math.random()*.12});
 }
 if(airBubbles.length>250)airBubbles.splice(0,airBubbles.length-250);
}
const gnIsBig=s=>!!s.big;
const gnNeed=s=>s.big?gnCrackNeed.big:gnCrackNeed.small;
// Oxygen bubbles a cracked shell releases (3-6, a great mussel 12). Each is a pickup worth +8% air.
function gnBubbleCount(s){return s.big?12:3+Math.floor((s.pearl*7.3+s.k)%4)}
function gnReleaseBubbles(s){
 const n=gnBubbleCount(s);
 for(let i=0;i<n;i++){
  const a=i*2.399+s.k,r=.25+(i%3)*.28*s.size;
  gnBubbles.push({x:s.x+Math.cos(a)*r,y:s.bed+s.size*.55+(i%2)*.2,z:s.z+Math.sin(a)*r,age:0,life:gnBubbleLife,phase:a*3.1+i,gain:gnMusselAir,
   vx:Math.cos(a)*.22,vz:Math.sin(a)*.22,from:s.id});
 }
 if(gnBubbles.length>gnBubbleMax)gnBubbles.splice(0,gnBubbles.length-gnBubbleMax);
 return n;
}
// Pop the shell open: oxygen bubbles, pearl chance, sparks, sound. Returns true when it was closed.
function gnOpenShell(s,how){
 if(!s||choir||gnIsOpen(s))return false;
 const regrow=s.big?gnBigRegrow:gnMusselRegrow;
 gnOpened.set(s.id,{t0:gnClock,until:gnClock+regrow});gnCracks.delete(s.id);
 const n=gnReleaseBubbles(s),notes=[];
 const strong=how==='ram'||how==='charged'||how==='shock';
 const pearl=s.big||s.pearl<(strong?.38:.28);
 if(pearl){const k=s.big?2:1;pearls+=k;notes.push('+'+k+' '+mt(k>1?'pearls':'pearl',k>1?'Perlen':'Perle'))}
 const first=!oceanHistory.has('mussel/found');
 if(first){oceanHistory.add('mussel/found');if(typeof gainXP==='function')gainXP(8)}
 const name=s.big?mt('Great mussel','Riesenmuschel'):mt('Giant mussel','Muschel');
 if(typeof announce==='function')announce(name+' · '+mt('cracked open','aufgebrochen')+' · '+n+' '+mt('oxygen bubbles · Swim through them','Sauerstoffblasen · Schwimm hindurch')+(notes.length?' · '+notes.join(' · '):'')+(first?' · '+mt('It closes again in a few minutes','Sie schließt sich in einigen Minuten wieder'):''),first?7:4);
 gnBurst(s.x,s.bed+s.size*.5,s.z,s.big?26:16,s.size*.7);
 if(typeof csMussel==='function'&&csMussel('open',s,how))void 0;else if(typeof playFoley==='function')playFoley('clamOpen',{x:s.x,y:s.bed+s.size*.4,z:s.z},.9,40);
 if(typeof sparks==='function')sparks(s.x,s.bed+s.size*.5,s.z,'#bff6ff',s.big?18:10);
 if(typeof updateHud==='function')updateHud();
 if(typeof saveCampaign==='function')saveCampaign();
 return true;
}
// One blow on a closed shell. `how` is ram, whip, shot, pry, charged or shock; returns the new hit
// total, or -1 when the shell is already open (or choir mode).
const gnCooldown=new Map();
const gnRamReady=s=>{const at=gnCooldown.get(s.id);return at===undefined||gnClock<at||gnClock-at>=.45}; // the map holds the clock time of the last blow; a restarted clock never blocks
function gnCrack(s,how){
 if(!s||choir||gnIsOpen(s))return -1;
 const w=gnHitWeight[how]||1,need=gnNeed(s),rec=gnCracks.get(s.id)||{hits:0,shake:0};
 rec.hits=Math.min(need,rec.hits+w);rec.shake=gnClock;gnCracks.set(s.id,rec);
 gnCooldown.set(s.id,gnClock);
 if(rec.hits>=need-1e-9){gnOpenShell(s,how);return need}
 if(typeof sparks==='function')sparks(s.x,s.bed+s.size*.55,s.z,'#e8f6ff',4+Math.round(rec.hits));
 if(typeof csMussel==='function'&&csMussel('crack',s,how,rec.hits/need))void 0;else if(typeof playFoley==='function')playFoley(how==='whip'?'impact':'impactHeavy',{x:s.x,y:s.bed+s.size*.4,z:s.z},.5,30);
 if(typeof announce==='function'&&!oceanHistory.has('mussel/hint')){oceanHistory.add('mussel/hint');announce(mt('The shell holds · keep ramming, whipping or shooting it ('+Math.ceil(need-rec.hits)+' more)','Die Schale hält · weiter rammen, peitschen oder schießen ('+Math.ceil(need-rec.hits)+' noch)'),4)}
 return rec.hits;
}
// 0..1 how cracked a closed shell looks.
const gnCrackFrac=s=>{const r=gnCracks.get(s.id);return r?Math.min(1,r.hits/gnNeed(s)):0};
// A shell the player can reach: horizontal reach grows with the shell, a dash reaches a little further.
function gnNearestShell(maxFlat,maxVert,onlyClosed){
 let best=null,bd=maxFlat*maxFlat;
 for(const s of gnShellsNear(p.x,p.z,maxFlat+3,[])){
  const dx=s.x-p.x,dz=s.z-p.z,d=dx*dx+dz*dz;
  if(d>=bd||Math.abs(p.y-(s.bed+s.size*.5))>maxVert+s.size*.5)continue;
  if(onlyClosed&&gnIsOpen(s))continue;
  bd=d;best=s;
 }
 return best;
}
// Public: strike at world point (x,y,z) with a blow of kind `how` within `reach`; cracks every closed
// shell in range. Returns the number of shells struck. Used by the weapon hooks and by the tests.
function musselStrike(x,y,z,reach,how){
 if(choir)return 0;
 let n=0;
 for(const s of gnShellsNear(x,z,reach+4,[])){
  if(gnIsOpen(s))continue;
  const d=Math.hypot(s.x-x,s.bed+s.size*.4-y,s.z-z);
  if(d>reach+s.size*.8)continue;
  if(gnCrack(s,how)>=0)n++;
 }
 return n;
}
// A Tide shot or charged bolt along segment a->b with radius `r`: cracks the first shell it passes through.
function gnSegmentStrike(ax,ay,az,bx,by,bz,r,how){
 if(choir)return 0;
 const sx=bx-ax,sy=by-ay,sz=bz-az,len2=sx*sx+sy*sy+sz*sz;let n=0;
 for(const s of gnShellsNear((ax+bx)/2,(az+bz)/2,Math.sqrt(len2)/2+r+4,[])){
  if(gnIsOpen(s))continue;
  const cx=s.x,cy=s.bed+s.size*.4,cz=s.z;
  let u=len2>1e-6?((cx-ax)*sx+(cy-ay)*sy+(cz-az)*sz)/len2:0;u=u<0?0:u>1?1:u;
  if(Math.hypot(cx-ax-sx*u,cy-ay-sy*u,cz-az-sz*u)<s.size*.8+r&&gnCrack(s,how)>=0)n++;
 }
 return n;
}
let gnHooked=false;
function gnInstallHooks(){
 if(gnHooked||typeof strikeAmbient!=='function')return;
 gnHooked=true;
 const base=strikeAmbient;
 // strikeAmbient is called by Tide shots (a segment), the tail whip (a ball of radius whipTuning.reach)
 // and the Breaker shockwave (a ball of its own reach): all of them also reach the shells.
 strikeAmbient=function(ax,ay,az,bx,by,bz,reach){
  let hits=0;
  if(mode==='play'&&!choir){
   const seg=(bx-ax)**2+(by-ay)**2+(bz-az)**2>1e-6;
   if(seg)hits=gnSegmentStrike(ax,ay,az,bx,by,bz,reach,reach>.8?'charged':'shot');
   else hits=musselStrike(ax,ay,az,reach,typeof whipTuning!=='undefined'&&reach===whipTuning.reach?'whip':'shock');
  }
  const r=base.apply(this,arguments);
  return r||(hits?1:0);
 };
}
function musselTarget(){
 gnHit=null;
 if(choir)return '';
 gnInstallHooks();
 const s=gnNearestShell(3.2,2.6,true);
 if(s){gnHit=s;return 'mussel'}
 if(typeof whaleTarget==='function'&&whaleTarget())return 'whale';
 return '';
}
function musselPrompt(){
 if(!gnHit&&musselTarget()==='')return '';
 if(!gnHit)return typeof whalePrompt==='function'?whalePrompt():'';
 const left=Math.ceil(gnNeed(gnHit)-(gnCracks.get(gnHit.id)?.hits||0));
 return 'E · '+mt(gnHit.big?'Pry at the great mussel · '+left+' to crack':'Pry open the mussel · '+left+' to crack','Muschel aufbrechen · noch '+left);
}
function musselInteract(){
 if(!gnHit)musselTarget();
 const s=gnHit;gnHit=null;
 if(s)gnCrack(s,'pry');
}
// Soft push-out so a hard shell is felt as solid without becoming a collider.
function gnBounce(s,reach,k){
 const dx=p.x-s.x,dz=p.z-s.z,d=Math.hypot(dx,dz)||.01,over=reach-d;
 if(over<=0)return;
 const step=Math.min(over,.5)*k;
 if(typeof move==='function')move(p,dx/d*step,dz/d*step,.52);else{p.x+=dx/d*step;p.z+=dz/d*step}
}
// Oxygen bubbles: rise slowly with a wobble, drift toward the diver when near, +8% air on touch.
function gnTickBubbles(dt){
 if(!gnBubbles.length)return;
 for(let i=gnBubbles.length-1;i>=0;i--){
  const b=gnBubbles[i];
  b.age+=dt;
  if(b.age>=b.life||b.y>=seaLevel-.4){gnBubbles.splice(i,1);continue}
  b.vx*=Math.exp(-dt*.8);b.vz*=Math.exp(-dt*.8);
  b.y+=dt*(.45+.12*Math.sin(b.age*1.3+b.phase));
  b.x+=(b.vx+Math.sin(b.age*1.7+b.phase)*.18)*dt;b.z+=(b.vz+Math.cos(b.age*1.5+b.phase)*.18)*dt;
  const dx=p.x-b.x,dy=p.y-b.y,dz=p.z-b.z,d=Math.hypot(dx,dy,dz);
  if(breath<.995&&d<gnBubbleMagnet&&p.y<seaLevel-.5){
   const pull=dt*(2+(gnBubbleMagnet-d)*2.6)/Math.max(.4,d);
   b.x+=dx*pull;b.y+=dy*pull;b.z+=dz*pull;
  }
  if(breath<.995&&d<1.35){
   const before=breath;breath=Math.min(1,breath+b.gain);breathDamage=0;
   if(typeof showAirReserve==='function')breathWarning=showAirReserve();
   gnBubbles.splice(i,1);
   gnStats.pickups=(gnStats.pickups||0)+1;
   if(typeof sparks==='function')sparks(b.x,b.y,b.z,'#dffaff',3);
   if(typeof playFoley==='function'&&time-(gnStats.popAt||0)>.08){gnStats.popAt=time;playFoley('tide',{x:b.x,y:b.y,z:b.z},.18,12)}
   if(typeof updateHud==='function'&&breath>before&&(gnStats.pickups&3)===0)updateHud();
  }
 }
}
function drawBubblePickups(){
 if(!gnBubbles.length)return;
 const t=preferences.motion?0:time;
 for(const b of gnBubbles){
  if(!attends(b.x,b.y,b.z,.6,80))continue;
  const fade=Math.min(1,(b.life-b.age)/2)*Math.min(1,b.age/.3+.2),r=.2+.03*Math.sin(t*3+b.phase);
  mesh(b.x,b.y,b.z,r*.7,r*.7,r*.7,['#f2feff'],0,8,surface.light);
  bubble(b.x,b.y,b.z,r*1.55,.5*fade,b.phase);
  if(!preferences.motion)bubble(b.x+Math.sin(t*2+b.phase)*.12,b.y-.45-.1*Math.sin(t*5+b.phase),b.z,.07,.35*fade,b.phase*2);
 }
}
// ---------------------------------------------------------------------------------------------
// Per-frame logic, called from advanceVoyage(dt).
function tickGiants(dt){
 if(choir)return;
 gnSync();
 gnClock+=dt;
 if(typeof tickTravel==='function')tickTravel(dt);
 // Contact never opens a shell: swimming into it bounces off the hard valves. Ramming it at speed
 // (dash, surge or sprint) is a blow that chips it (a cooldown keeps one dash from counting twice).
 gnInstallHooks();
 const dashing=(typeof dodge!=='undefined'&&dodge>0)||(typeof boost!=='undefined'&&boost>0)||(typeof sprinting!=='undefined'&&sprinting&&Math.hypot(p.vx,p.vz)>6);
 const hit=gnNearestShell(3.6,1.8,true);
 if(hit){
  const reach=hit.size*.75+.8,dx=hit.x-p.x,dz=hit.z-p.z,d2=dx*dx+dz*dz,far=reach+(dashing?1:0);
  if(dashing&&d2<far*far&&gnRamReady(hit)){
   gnCrack(hit,'ram');
   if(!gnIsOpen(hit))gnBounce(hit,reach,1.6);
  }else if(d2<reach*reach)gnBounce(hit,reach,.9);
 }
 gnTickBubbles(dt);
 // Low air: nearest closed shells within 120 units get a map marker (HUD agent API) every few seconds.
 if(breath<gnMusselHintAir-.1&&gnClock>=gnNextHint&&typeof addMarker==='function'){
  gnNextHint=gnClock+4;
  let best=null,bd=120*120;
  for(const s of gnShellsNear(p.x,p.z,120,[])){
   if(gnIsOpen(s))continue;
   const d=(s.x-p.x)**2+(s.z-p.z)**2+(s.bed-p.y)**2;
   if(d<bd){bd=d;best=s}
  }
  if(best)addMarker({id:'mussel/air',x:best.x,y:best.bed+best.size*.6,z:best.z,kind:'objective',label:mt('Mussel · air','Muschel · Luft'),ttl:6,reach:2.2});
 }
 // Whales: first sighting, blows, and the occasional call.
 const near=gnPlayerList();
 let nearest=null,nd=1e9;
 for(const c of near){
  for(let mi=0;mi<c.members.length;mi++){
   const o=gnPose(c,mi,time,gnPose0),d=Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z);
   if(d<nd&&!o.calf){nd=d;nearest={c,o:Object.assign({},o),d}}
   if(!oceanHistory.has('giant/'+c.kind)&&d<80+o.L*2&&p.y<seaLevel+4)gnSighted(c);
   const b=d<150?gnBlowAge(o):null,key=c.id+'/'+mi,last=gnBlows.get(key);
   if(b){
    if(last!==b.k&&b.age<.4){
     gnBlows.set(key,b.k);
     if(typeof playFoley==='function')playFoley('whaleBlow',{x:o.x,y:seaLevel,z:o.z},1.6,150);
    }
   }else if(last!==undefined)gnBlows.delete(key);
  }
 }
 if(nearest&&nearest.d<230&&time>=gnNextCall){
  gnNextCall=time+26+Math.random()*34;
  const sp=gnSpecies[nearest.c.kind];
  if(typeof playFoley==='function')playFoley(sp.calls,nearest.o,3.2,260,false,sp.callRate);
 }
}
function gnSighted(c){
 const id='giant/'+c.kind;
 if(oceanHistory.has(id))return;
 oceanHistory.add(id);
 const sp=gnSpecies[c.kind];
 const facts={
  blue:['the largest animal that has ever lived','das größte Tier, das je gelebt hat'],
  fin:['the second largest animal, fast and slim','das zweitgrößte Tier, schnell und schlank'],
  humpback:['it sings, and it knows your name for sound','es singt, und es kennt dich am Klang'],
  sperm:['it dives for an hour into the dark','es taucht eine Stunde lang ins Dunkle']
 }[c.kind];
 if(typeof gainXP==='function')gainXP(c.kind==='blue'?30:20);
 if(typeof announce==='function')announce(mt(...sp.name)+' · ~'+sp.metres+' m · '+mt(...facts)+' · +'+(c.kind==='blue'?30:20)+' '+mt('XP','EP'),7);
 if(typeof saveCampaign==='function')saveCampaign();
}

// ---------------------------------------------------------------------------------------------
// Mussel drawing. A shell is two scalloped, ribbed valves hinged at the back; the upper valve
// swings up by `o`, the lower valve shows its pearly, mantle-edged interior.
function gnValve(s,o,sign,sides,uList,lod,dark){
 const R=s.size,rz=R*.78,H=R*(.52+.1*s.big),ribs=s.ribs,ca=Math.cos(s.a),sa=Math.sin(s.a);
 const sy=s.bed+R*.32,theta=sign>0?o*.95:0,ct=Math.cos(theta),st=Math.sin(theta);
 const world=(lx,ly,lz)=>{
  let y=ly,z=lz;
  if(theta){const dz=lz+rz;y=ly*ct+dz*st;z=-rz+dz*ct-ly*st}
  return [s.x+lx*ca+z*sa,sy+y,s.z-lx*sa+z*ca];
 };
 const rows=[],ref=[];
 for(const u of uList){
  const row=[];
  for(let i=0;i<sides;i++){
   const a=i*TAU/sides,rib=Math.cos(ribs*a),rad=u*(1+.075*rib*u*u);
   const ly=sign*H*(1-Math.pow(u,2.3))*(1+.07*rib*(1-.4*u));
   row.push(world(Math.cos(a)*R*rad,ly,Math.sin(a)*rz*rad));
  }
  rows.push(row);ref.push(world(0,-sign*H*.8,0));
 }
 return {rows,ref,world,H};
}
// Crack lines on the closed upper valve: more and longer ones the closer the shell is to breaking.
function gnDrawCracks(s,upper,frac,lod){
 const R=s.size,rz=R*.78,H=upper.H,n=Math.max(1,Math.ceil(frac*5)),reach=.3+.62*Math.min(1,frac+.15);
 for(let k=0;k<n;k++){
  const base=gnHash(s.k,k,3)*TAU,fresh=k===n-1;
  let prev=null;
  for(let j=0;j<=4;j++){
   const u=.1+reach*j/4,a=base+(gnHash(s.k,k,j+7)-.5)*.55,uu=Math.min(.98,u);
   const P=upper.world(Math.cos(a)*R*uu,H*(1-Math.pow(uu,2.3))+.025*s.size,Math.sin(a)*rz*uu);
   if(prev)branch(prev,P,s.size*.022,s.size*.016,fresh&&frac>.5?'#e9fbff':'#102220',5,surface.skin);
   prev=P;
  }
 }
}
function gnDrawShell(s,dist,t){
 const o=gnOpenAmount(s),open=o>.02,lod=dist>46?2:dist>22?1:0,sides=s.ribs*(lod===0?3:lod===1?2:1);
 const uList=lod===0?[.16,.42,.68,.88,1]:lod===1?[.3,.7,1]:[.5,1];
 const used=gnOpened.has(s.id),pal=gnShellPalettes[s.variant];
 const rec=gnCracks.get(s.id),age=rec?gnClock-rec.shake:9,shudder=age<.5&&!preferences.motion?.07*Math.sin(age*50)*(1-age/.5):0;
 const upper=gnValve(s,Math.max(o,shudder),1,sides,uList,lod);
 const tail=[0,-1,0],head=[0,1,0];
 const nrmU=gnNormals(upper.rows,upper.ref,false,head,head);
 const shade=(r,i)=>{
  const rib=Math.cos(s.ribs*(i+.5)*TAU/sides),k=r/(uList.length-1);
  let v=.36+rib*.2+k*.18+(gnHash(s.k,r,i)-.5)*.1;
  if(used&&!open)v-=.04;
  const idx=gnClamp(Math.round(v*2*8)/8,0,2);
  const lo=Math.floor(idx),hi=Math.min(2,lo+1);
  return material([pal[lo],pal[hi]],idx-lo);
 };
 gnQuads(upper.rows,nrmU,shade,surface.stone);
 // Apex cap of the upper valve.
 polygon(upper.rows[0].slice(),pal[2],null,upper.rows[0].map(()=>[0,1,0]),surface.stone);
 if(!open&&!used&&lod<2){const frac=gnCrackFrac(s);if(frac>0)gnDrawCracks(s,upper,frac,lod)}
 if(open||o>0){
  // Interior of the upper valve (faces down) and the lower valve (faces up): pearl with a mantle rim.
  const nrmI=gnNormals(upper.rows,upper.ref,true,head,head);
  const ur=upper.rows.map(row=>row.map(P=>[P[0],P[1]-.04*s.size,P[2]]));
  const pearl=used?['#d4c8cf','#b9a9b6','#8f7f97']:['#fff4f6','#e6d8f2','#b6e6ef'];
  const inner=(r,i)=>r===uList.length-2?(i%2?'#2a8fa6':'#5b3f9a'):material(pearl,r/(uList.length-1));
  gnQuads(ur,nrmI,inner,surface.skin);
  const low=gnValve(s,0,-1,sides,uList,lod),lowRows=low.rows.map(row=>row.map(P=>[P[0],P[1]+.05*s.size,P[2]]));
  const lowRef=low.ref.map(P=>[P[0],P[1]-s.size*.3,P[2]]);
  const nrmL=gnNormals(lowRows,lowRef,true,head,head);
  gnQuads(lowRows,nrmL,inner,surface.skin);
  // The mantle lip, a flesh-coloured band around the opening.
  const last=lowRows.length-1;
  for(let i=0;i<sides;i++){
   const k=(i+1)%sides;
   polygon([lowRows[last-1][i],lowRows[last-1][k],lowRows[last][k],lowRows[last][i]],i%2?'#4aa7a0':'#7e4fa8',null,null,surface.skin);
  }
 }else if(!used){
  // Closed and full: a pearly seam glow around the rim, pulsing a little.
  const glow=preferences.motion?.85:.7+.3*Math.sin(t*2.2+s.k);
  mesh(s.x,s.bed+s.size*.32,s.z,s.size*1.04,s.size*.035,s.size*.82,[glow>.8?'#e6fdff':'#b7f3ff'],s.a,10,surface.light);
 }
}
function drawMussels(){
 if(choir||cam.y>seaLevel+3)return;
 gnSync();
 drawBubblePickups();
 const t=time,range=economy||preferences.quality==='fast'?44:64;
 const low=breath<gnMusselHintAir;
 const list=gnShellsNear(cam.x,cam.z,range,[]);
 for(const s of list){
  const dx=s.x-cam.x,dz=s.z-cam.z,dist=Math.hypot(dx,dz,s.bed-cam.y);
  if(dist>range||!attends(s.x,s.bed+s.size*.4,s.z,s.size*1.2,range))continue;
  gnDrawShell(s,dist,t);gnStats.shells++;
  // Hint ring when the diver is short of air: a soft pulsing halo on the sand.
  if(low&&!gnIsOpen(s)&&Math.hypot(s.x-p.x,s.z-p.z)<110){
   const pulse=preferences.motion?.7:.55+.35*Math.sin(t*3+s.k);
   disk(s.x,s.bed+.06,s.z,s.size*(1.5+.25*pulse),s.size*(1.5+.25*pulse),'#9ff6ff'+Math.round(pulse*70).toString(16).padStart(2,'0'),16);
  }
 }
}
