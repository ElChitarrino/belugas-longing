'use strict';
// Suit armour for Sola (Tide, Breaker, Arc, Frost), suit effects (rings, bolts, ice, healing motes)
// and the narwhal tusk. All armour is built from the mesh/branch/polygon primitives through a small
// "kit", which also drives the 0.7 s assemble animation: each piece scales in around its own anchor
// while flying in from outside the body (and the old suit's pieces fly out the other way).
const gearMetal=surface.metal;
const gearPalette={
 gold:['#ffd65e','#e9982a','#a15f17'],orange:['#f08a2c','#c4571a','#7d3314'],
 silver:['#fbfdff','#c3ccd8','#6c7786'],dark:'#1b2232',glow:'#8cecff',
 navy:['#4a6f94','#2f4968','#1a2a43'],brass:['#e3c27a','#a98743','#6b5530'],spark:'#fff3a8',
 ice:['#f7fdff','#c4ecff','#86c6ec'],deep:['#5a98d4','#2f5b97','#1f3c70'],teal:['#6fd6e0','#3a9fb0','#236677']
};
// A point on Sola's skin (bind pose): z along the body, deg round the body from the top (positive = right flank, 90 = widest
// point, 180 = belly), pushed `off` metres out. Gear anchors use it so that plates touch the mesh (rig.js solaSkin).
function skinPt(sd,z,deg,off=0){return solaSkin(z,sd*deg*Math.PI/180,off);}
// A collar that wraps the body at z: centre (bandAt) and radii (bandSize: width, height and thickness) from the real section.
function bandAt(z,pad=0){return [0,solaSection(z)[0],z];}
function bandSize(z,pad,thick){const [,h,w]=solaSection(z);return [w+pad,h+pad,thick];}
// A port for the Breaker tooth (tusk) in a front plate: `n` points round the tusk axis at length z, radius r. Plates that
// reach past the tip of the beak (Breaker mask, Arc visor) end on this ring when the tooth is worn, so the tusk leaves
// through an opening with a brass gasket instead of piercing a plate.
function tuskPort(r,z,n=8){
 const c=solaTuskAxis(z);
 return Array.from({length:n},(_,j)=>{const a=j/n*TAU;return [c[0]+r*Math.sin(a),c[1]+r*Math.cos(a),z];});
}
function portGasket(k,ring,colors){
 for(let j=0;j<ring.length;j++){
  const a=ring[j],b=ring[(j+1)%ring.length];
  k.branch(a,b,.017,.017,colors[j%colors.length],5);
 }
}
// A plate whose edge is `perimeter` (ordered clockwise seen from the front, as angle about the port rises) closes on the port ring.
function portFan(k,perimeter,ring,colors){
 const n=ring.length,c=[ring.reduce((s,q)=>s+q[0],0)/n,ring.reduce((s,q)=>s+q[1],0)/n];
 const at=q=>{const a=Math.atan2(q[0]-c[0],q[1]-c[1]);return (a+TAU)%TAU;};
 const idx=perimeter.map(q=>Math.round(at(q)/TAU*n)%n);
 for(let i=0;i<perimeter.length;i++){
  const j=(i+1)%perimeter.length,a=idx[i],b=idx[j],pts=[perimeter[i],perimeter[j]];
  for(let m=b,guard=0;guard<=n;guard=guard+1){pts.push(ring[m]);if(m===a)break;m=(m+n-1)%n;}
  k.poly(pts,colors[i%colors.length]);
 }
}
function gearKit(at,angle,progress){
 let s=1,ax=0,ay=0,az=0,ox=0,oy=0,oz=0;
 const kit={
  // Start a piece: i is its place in the assembly order, (x,y,z) its anchor. False when not visible yet.
  piece(i,x=0,y=.3,z=.3){
   const u=progress?progress(i):1;
   if(u>=1){s=1;ox=oy=oz=0;return true;}
   if(u<=.02){s=0;return false;}
   const e=1-(1-u)**3,dx=x,dy=y-.15,dz=z-.3,l=Math.hypot(dx,dy,dz)||1,fly=(1-e)*1.6;
   s=e;ax=x;ay=y;az=z;ox=dx/l*fly;oy=dy/l*fly;oz=dz/l*fly;
   return true;
  },
  scale:()=>s,
  at:(x,y,z)=>s>=1?at(x,y,z):at(ax+(x-ax)*s+ox,ay+(y-ay)*s+oy,az+(z-az)*s+oz),
  mesh(x,y,z,rx,ry,rz,colors,detail=10,mat=gearMetal){
   if(s<=.02)return;
   const q=kit.at(x,y,z);mesh(q[0],q[1],q[2],rx*s,ry*s,rz*s,colors,angle,detail,mat);
  },
  branch(a,b,r1,r2,color,sides=7,mat=gearMetal){
   if(s<=.02)return;
   branch(kit.at(...a),kit.at(...b),r1*s,r2*s,color,sides,mat);
  },
  fan(ring,apex,colors,mat=gearMetal){
   if(s<=.02)return;
   const v=ring.map(point=>kit.at(...point)),c=kit.at(...apex);
   for(let i=0;i<v.length;i++)polygon([v[i],v[(i+1)%v.length],c],colors[i%colors.length],null,null,mat);
  },
  poly(points,color,mat=gearMetal){
   if(s<=.02)return;
   polygon(points.map(point=>kit.at(...point)),color,null,null,mat);
  },
  // A faceted crystal: hexagonal shaft and a sharp tip.
  crystal(base,tip,w,colors=gearPalette.ice){
   const mid=base.map((v,i)=>v+(tip[i]-v)*.6);
   kit.branch(base,mid,w,w*.8,colors[1],6,gearMetal);
   kit.branch(mid,tip,w*.8,w*.03,colors[0],6,surface.light);
  }
 };
 return kit;
}
// ---- Breaker: WarGreymon-style golden war armour ----------------------------------------------
function breakerArmor(k,c){
 const {gold,orange,silver,dark}=gearPalette,flare=c.flare,lite=c.lite;
 // 0 helmet: a faceted gold dome that wraps the whole melon (rows of quads over the head, 7 columns,
 // closed at the front by a swept brow visor), with a swept centre blade and a dark liner under its rim
 const helm=(()=>{
  // (front row tops sit about .1 above Sola's melon, see tools/sola.cjs; lowered again when the melon was toned down to match the cover art)
  const stations=lite?[[.32,.60,.60],[.72,.55,.66],[1.04,.52,.76],[1.32,.32,.53]]
   :[[.32,.60,.60],[.58,.56,.65],[.84,.54,.68],[1.04,.52,.76],[1.20,.46,.68],[1.32,.32,.53]];
  const angles=lite?[-82,-41,0,41,82]:[-82,-58,-30,0,30,58,82];
  return {angles,rows:stations.map(([z,a,top])=>angles.map(d=>{const t=d*Math.PI/180;return [a*Math.sin(t),.1+(top-.1)*Math.cos(t),z];}))};
 })();
 if(k.piece(0,0,.7,.8)){
  const {angles,rows}=helm;
  for(let r=0;r<rows.length-1;r++)for(let i=0;i<angles.length-1;i++){
   const mid=Math.abs(angles[i]+angles[i+1])/2,rim=mid>50;
   k.poly([rows[r][i],rows[r][i+1],rows[r+1][i+1],rows[r+1][i]],mid<20?orange[0]:rim?orange[1]:(r%2?gold[0]:gold[1]));
  }
  k.fan(rows.at(-1),[0,.27,1.50],[orange[1],gold[0],gold[1]]);                // swept brow visor
  for(const sd of [-1,1]){                                                      // dark gap line under the rim
   const col=sd<0?0:angles.length-1,low=q=>[q[0]*.95,q[1]-.05,q[2]];
   for(let r=1;r<rows.length-1;r++){
    const a=rows[r][col],b=rows[r+1][col];
    k.poly([a,b,low(b),low(a)],dark);
   }
  }
  k.fan([[-.05,.90,1.10],[.05,.90,1.10],[.06,.64,.40],[-.06,.64,.40]],[0,1.5,.10],[gold[0],gold[1]]);
  k.branch([0,.78,.55],[0,1.52,.06],.05,.008,silver[0],6);
 }
 for(const sd of [-1,1]){
  if(k.piece(1,sd*.3,.7,.9)){
   k.branch([sd*.36,.60,.92],[sd*.64,.98,.56],.075,.05,gold[1],7);
   k.branch([sd*.64,.98,.56],[sd*.86,1.40,.12],.05,.008,silver[0],6);
   k.branch([sd*.31,.17,1.32],[sd*.55,.19,.62],.045,.04,orange[2],6);          // brow ridge on the helm rim
   k.branch([sd*.50,.20,.88],[sd*.80,.34,.50],.055,.01,silver[0],6);            // brow spike
  }
 }
 // 2 metal mask: pointed nasal ridge, angled cheek plates with glowing eye slits and vents, chin guard.
 // With the Breaker tooth worn the pointed muzzle opens into a gasketed port (ring of 8 at z 1.52) and the tusk leaves through it.
 const nose={top:[0,.64,1.22],tip:[0,.10,1.58]},tooth=typeof solaWearsTusk==='function'&&solaWearsTusk(),port=tooth?tuskPort(.088,1.52,8):null;
 const pn=port?port.length:0,pAt=deg=>port[((Math.round(deg/360*pn)%pn)+pn)%pn];     // port point at an angle (0 = top, + = right)
 if(k.piece(2,0,.15,1.3)){
  for(const sd of [-1,1])k.poly(port?[nose.top,[sd*.17,.26,1.38],pAt(sd*90),pAt(sd*45),pAt(0)]:[nose.top,[sd*.17,.26,1.38],nose.tip],sd<0?silver[0]:silver[1]);
  k.branch(nose.top,port?pAt(0):nose.tip,.028,.016,gold[0],5);                  // gold ridge line
  if(port){
   for(const sd of [-1,1])k.poly([pAt(sd*135),[sd*.12,-.10,1.52],[0,-.26,1.46],pAt(180)],sd<0?silver[0]:silver[1]);
   portGasket(k,port,[gold[0],gold[1]]);
  }else{k.poly([nose.tip,[.12,-.10,1.52],[0,-.26,1.46]],silver[1]);k.poly([nose.tip,[0,-.26,1.46],[-.12,-.10,1.52]],silver[0]);}   // muzzle cap
  k.fan([[-.26,-.30,.98],[.26,-.30,.98],[.17,-.26,1.40],[-.17,-.26,1.40]],[0,-.40,1.22],[silver[1],silver[2],silver[0]]);
  k.branch([0,-.33,1.36],[0,-.52,1.70],.06,.01,silver[0],6);                    // chin spike
 }
 for(const sd of [-1,1]){
  if(!k.piece(2,sd*.4,.1,1)){continue;}
  const T1=[sd*.17,.26,1.38],T2=[sd*.49,.15,1.06],T3=[sd*.55,.14,.84],M3=[sd*.47,-.10,.92],B3=[sd*.34,-.31,.98],B2=[sd*.20,-.24,1.30],F=[sd*.12,-.10,1.52],C=[sd*.50,.02,1.12];
  k.fan([T1,T2,T3,M3,B3,B2,F],C,[silver[0],silver[1],silver[0],silver[1],silver[0],silver[0],silver[1]]);
  k.branch(T1,T2,.02,.02,gold[0],5);k.branch(T2,T3,.02,.02,gold[0],5);          // gold trim on the brow edge
  k.poly(port?[pAt(sd*90),T1,F,pAt(sd*135)]:[nose.tip,T1,F],silver[1]);          // closes the gap to the nasal ridge
  // eye slit: a slanted emissive amber strip on the front-facing cheek, lifted just off the plate
  const lift=sd*.02,at3=(w,dy)=>[T2[0]*w[0]+C[0]*w[1]+T1[0]*w[2]+lift,T2[1]*w[0]+C[1]*w[1]+T1[1]*w[2]+dy,T2[2]*w[0]+C[2]*w[1]+T1[2]*w[2]+.012];
  const out=[.6,.4,0],inn=[0,.6,.4];
  k.poly([at3(out,.02),at3(inn,-.05),at3(inn,-.095),at3(out,-.025)],'#ff8a1e',surface.light);
  k.poly([at3(out,.008),at3(inn,-.058),at3(inn,-.078),at3(out,-.012)],'#fff0b0',surface.light);
  if(!lite)for(let i=0;i<3;i++)k.branch([sd*(.50-.01*i),-.03,.97+.075*i],[sd*(.455-.01*i),-.19,.97+.075*i],.013,.013,dark,5);   // vents
 }
 // 3 pauldrons with three spikes each
 for(const sd of [-1,1]){
  if(!k.piece(3,sd*.6,.4,.2))continue;
  const out=sd*.12*flare;
  k.mesh(sd*.60+out,.30,.18,.30,.22,.40,gold,12);
  k.mesh(sd*.66+out,.42,.22,.24,.15,.30,orange,10);
  for(let i=0;i<(lite?2:3);i++)k.branch([sd*(.64+.05*i)+out,.52,.40-.2*i],[sd*(.80+.14*i)+out,1.02-.14*i,.34-.26*i],.065,.008,silver[0],6);
 }
 // 4 back plate with sun emblem and dorsal spikes
 if(k.piece(4,0,.55,-.1)){
  k.mesh(0,.50,-.12,.40,.12,.56,orange,12);
  k.mesh(0,.60,-.12,.22,.05,.22,silver,14);
  k.mesh(0,.64,-.12,.13,.04,.13,[orange[0],gold[0]],10,surface.light);
  if(!lite)for(let i=0;i<8;i++){
   const a=i*Math.PI/4;
   k.branch([Math.sin(a)*.22,.64,-.12+Math.cos(a)*.22],[Math.sin(a)*.38,.65,-.12+Math.cos(a)*.38],.034,.008,gold[0],5);
  }
  for(let i=0;i<3;i++)k.branch([0,.52-.07*i,.34-.34*i],[0,.86-.12*i,.10-.40*i],.05,.008,gold[1],6);
 }
 // 5 wing blades
 for(const sd of [-1,1]){
  if(!k.piece(5,sd*.6,.7,-.6))continue;
  for(let i=0;i<3;i++){
   const z=-.22*i,tipx=sd*(1.15+.3*i),tipy=.98+.2*i,tipz=-.95-.5*i;
   k.poly([[sd*.26,.52,z],[sd*(.78+.12*i),.74+.08*i,-.30+z],[tipx,tipy,tipz],[sd*.34,.52,-.30+z]],i===1?silver[0]:i?orange[0]:gold[0]);
   k.poly([[sd*(.78+.12*i),.74+.08*i,-.30+z],[tipx,tipy,tipz],[sd*(.9+.1*i),.8+.06*i,-.55+z]],silver[1]);
  }
 }
 // 6 gauntlets: heavy fists with three claws
 for(const sd of [-1,1]){
  if(!k.piece(6,sd*.6,-.25,.1))continue;
  k.mesh(sd*.54,-.22,.04,.20,.13,.30,gold,10);
  k.mesh(sd*.68,-.26,.00,.16,.11,.24,orange,10);
  for(let i=-1;i<=1;i++)k.branch([sd*(.64+.07*i),-.26,.18],[sd*(.70+.19*i),-.37-.02*i,.82-.04*Math.abs(i)],.052,.008,silver[0],6);
 }
 // 7 segmented tail armour with a blade at the end
 if(k.piece(7,0,.05,-1.0)){
  const rings=[[-.55,.38,.40,-.35],[-.8,.28,.31,-.29],[-1.05,.19,.23,-.24],[-1.3,.11,.14,-.19]];
  for(const [z,w,top,bottom] of rings)k.mesh(0,(top+bottom)/2,z,w+.05,(top-bottom)/2+.05,.07,[gold[0],gold[2]],12);
  k.fan([[-.12,0,-1.5],[.12,0,-1.5],[.10,.05,-1.78],[-.10,.05,-1.78]],[0,.12,-2.15],[silver[0],silver[1]]);
 }
}
// ---- Frost: crystalline ice armour -------------------------------------------------------------
function frostArmor(k,c){
 const {ice,deep,glow,silver}=gearPalette,lite=c.lite,flare=c.flare;
 if(k.piece(0,0,.7,.8)){
  k.fan([[-.50,.50,.28],[.50,.50,.28],[.56,.36,.80],[.43,.12,1.2],[-.43,.12,1.2],[-.56,.36,.80]],[0,.76,.96],[ice[1],ice[2],ice[0]]);
  k.crystal([0,.62,.88],[0,1.40,.52],.075,ice);
  k.crystal([.14,.62,.92],[.30,1.14,.62],.055,ice);
  k.crystal([-.14,.62,.92],[-.30,1.14,.62],.055,ice);
  if(!lite){k.crystal([.26,.58,1.0],[.50,.96,.88],.04,deep);k.crystal([-.26,.58,1.0],[-.50,.96,.88],.04,deep);}
 }
 for(const sd of [-1,1]){
  if(k.piece(1,sd*.6,.4,.1)){
   k.mesh(sd*.52,.36,.14,.22,.16,.28,[ice[0],ice[1],deep[0]],10);
   k.crystal([sd*.50,.42,.20],[sd*(.98+.1*flare),.92,.06],.085,ice);
   k.crystal([sd*.56,.36,.10],[sd*1.08,.52,-.16],.065,deep);
   if(!lite)k.crystal([sd*.44,.46,.34],[sd*.72,1.06,.42],.055,ice);
   k.crystal([sd*.46,.14,1.02],[sd*.72,.18,1.34],.05,ice);                  // cheek shard
   k.mesh(sd*.50,.095,.94,.03,.03,.1,[glow],8,surface.light);                // cold eye glow
  }
  if(k.piece(3,sd*.6,-.25,.0)){
   for(let i=0;i<(lite?2:4);i++)k.branch([sd*(.56+.06*i),-.26,.12-.12*i],[sd*(.56+.07*i),-.62-.05*(i%2),.1-.12*i],.035,.004,ice[0],5,surface.light);  // icicles
  }
 }
 if(k.piece(2,0,.55,-.1)){
  for(let i=0;i<6;i++)k.crystal([0,.52-.06*i,.36-.28*i],[0,.92-.08*i-(i>3?.08:0),.14-.34*i],.06-.004*i,i%2?deep:ice);
  if(!lite)for(let i=0;i<6;i++){                                       // snowflake emblem
   const a=i*Math.PI/3,x=Math.sin(a),z=Math.cos(a);
   k.branch([x*.04,.66,-.12+z*.04],[x*.26,.67,-.12+z*.26],.028,.012,ice[0],5,surface.light);
   k.branch([x*.16,.665,-.12+z*.16],[x*.16+z*.07,.67,-.12+z*.16-x*.07],.014,.006,ice[1],4,surface.light);
   k.branch([x*.16,.665,-.12+z*.16],[x*.16-z*.07,.67,-.12+z*.16+x*.07],.014,.006,ice[1],4,surface.light);
  }
 }
 if(k.piece(4,0,.05,-1.1)){
  for(let i=0;i<3;i++)k.crystal([0,.2-.03*i,-.7-.28*i],[0,.5-.07*i,-1.0-.36*i],.05,ice);
  k.fan([[-.1,0,-1.45],[.1,0,-1.45],[.1,.04,-1.7],[-.1,.04,-1.7]],[0,.14,-2.05],[ice[0],ice[2]],surface.light);
 }
}
// ---- Arc: insulated plating, antennae and coils ------------------------------------------------
function arcArmor(k,c){
 const {navy,brass,glow,spark,silver}=gearPalette,lite=c.lite,flare=c.flare;
 if(k.piece(0,0,.7,.8)){
  // hood over the head, and a face plate that closes just ahead of the beak (it used to run .3 m past the beak tip, into thin water).
  // With the Breaker tooth worn the face plate ends on a gasketed port and the tusk leaves through it.
  k.fan([[-.48,.55,.36],[.48,.55,.36],[.53,.39,1.05],[.22,.17,1.50],[-.22,.17,1.50],[-.53,.39,1.05]],[0,.76,.96],[navy[0],navy[1],navy[2]]);
  const plate=[[.22,.17,1.50],[.31,-.17,1.19],[.14,-.22,1.46],[-.14,-.22,1.46],[-.31,-.17,1.19],[-.22,.17,1.50]];
  if(typeof solaWearsTusk==='function'&&solaWearsTusk()){
   const port=tuskPort(.1,1.54,8);
   portFan(k,plate,port,[navy[1],navy[2],navy[1],navy[2],navy[1],navy[2]]);
   portGasket(k,port,[brass[0],brass[1]]);
  }else k.fan(plate,[0,-.02,1.66],[navy[1],navy[2]]);
 }
 for(const sd of [-1,1]){
  if(k.piece(1,sd*.3,.9,.6)){
   k.branch([sd*.24,.54,.72],[sd*.42,1.34,.34],.04,.014,silver[1],6);                // antenna
   k.mesh(sd*.42,1.37,.33,.06,.06,.06,[glow],8,surface.light);
   k.branch([sd*.30,.96,.58],[sd*.5,1.0,.52],.018,.014,brass[1],5);
   k.branch(skinPt(sd,.80,70,.045),skinPt(sd,1.25,72,.03),.044,.026,glow,9,surface.light);     // glowing seam
   k.branch(skinPt(sd,.73,52,.05),skinPt(sd,1.30,52,.03),.043,.027,silver[1],7);
  }
  if(k.piece(2,sd*.6,.3,-.4)){
   const travel=.14*Math.sin(Math.PI*attack/.34);
   // conductor pods lie along the flanks, half sunk into the skin (the offset is measured from the real mesh)
   k.branch(skinPt(sd,-.28-travel,58,.10),skinPt(sd,-.98-travel,58,.09),.12,.095,'#798d91',12);
   k.branch(skinPt(sd,-.30-travel,44,.17),skinPt(sd,-.90-travel,44,.15),.044,.035,'#67d3e2',8,surface.light);   // a glowing line lying on the pod (it floated .03 m above it)
   k.mesh(...skinPt(sd,-.99,58,.09),.132,.132,.179,['#a5eff1','#7aaeba','#345a66'],12);
   k.poly([skinPt(sd,.36,40,.02),skinPt(sd,.5,60,.03),skinPt(sd,-.54,64,.11+.10*flare)],navy[0]);
  }
  if(!lite&&k.piece(3,sd*.5,-.2,.1)){
   k.mesh(sd*.52,-.22,.04,.12,.10,.20,[brass[0],brass[2]],9);
   k.mesh(sd*.52,-.22,.04,.14,.02,.22,[glow],9,surface.light);
  }
 }
 if(k.piece(4,0,.5,-.2)){
  for(let i=0;i<4;i++){
   const z=.28-.3*i;
   k.branch([0,.50-.03*i,z],[0,.74-.06*i,z-.06],.045,.03,brass[1],6);             // insulators
   k.mesh(0,.77-.06*i,z-.07,.05,.05,.05,[glow],7,surface.light);
  }
  for(const z of [.46,.16]){                                                      // conductor rings
   k.mesh(0,.1,z,.58,.50,.045,[brass[0],brass[2]],14);
   k.mesh(0,.1,z-.03,.60,.52,.012,[glow],14,surface.light);
  }
 }
 if(!lite&&k.piece(5,0,.05,-1.1)){
  for(const sd of [-1,1]){
   k.branch([sd*.06,.06,-.9],[sd*.34,.1,-1.7],.026,.012,silver[1],5);
   k.mesh(sd*.34,.1,-1.72,.05,.05,.05,[glow],7,surface.light);
  }
 }
}
// ---- Tide: light hydrodynamic gear -------------------------------------------------------------
function tideArmor(k,c){
 const {teal}=gearPalette;
 // (the side attachments that used to flank the body were removed on request; only the brow plate stays in slot 0)
 for(const sd of [-1,1]){
  if(k.piece(0,sd*.5,0,-.1)){
   k.poly([[sd*.44,.18,.40],[sd*.50,.24,.62],[sd*.48,.12,.84]],teal[1]);        // brow plate
  }
 }
 if(k.piece(1,0,.5,-.3)){
  k.poly([[0,.52,.0],[0,.56,-.40],[0,.82,-.62],[0,.58,-.08]],teal[0]);           // dorsal stabiliser
  k.poly([[0,.52,.0],[0,.58,-.08],[0,.82,-.62],[0,.56,-.40]],teal[2]);
 }
}
// ---- Thermal: obsidian-and-copper plating, heat-shimmer fins, vent glow ---------------------------
const heatPalette={
 obsidian:['#3b3238','#241d24','#15101a'],copper:['#e8935a','#b8582c','#6e2f17'],
 ember:'#ff7a2a',hot:'#ffd27a',shimmer:'#ff9a4a'
};
function thermalArmor(k,c){
 const {obsidian,copper,ember,hot,shimmer}=heatPalette,lite=c.lite,flare=c.flare,still=preferences.motion;
 const sway=(i,a=.05)=>still?0:a*Math.sin(time*3.2+i*1.3);
 const glowK=.75+(still?0:.25*Math.sin(time*4.1));
 // 0 helmet: faceted obsidian dome with a copper brow band and glowing vent slits
 if(k.piece(0,0,.7,.8)){
  k.fan([[-.50,.50,.28],[.50,.50,.28],[.56,.36,.80],[.43,.12,1.2],[-.43,.12,1.2],[-.56,.36,.80]],[0,.78,.96],[obsidian[0],obsidian[1],obsidian[2]]);
  k.branch([-.50,.34,.74],[-.42,.26,1.02],.05,.045,copper[1],6);
  k.branch([-.42,.26,1.02],[0,.30,1.20],.05,.045,copper[0],6);
  k.branch([0,.30,1.20],[.42,.26,1.02],.05,.045,copper[0],6);
  k.branch([.42,.26,1.02],[.50,.34,.74],.05,.045,copper[1],6);
  k.branch([0,.60,.56],[0,.70,.98],.075,.03,copper[1],6);                      // crest ridge, lying on the dome (the dome falls from y .78 at z .96 to .12 at z 1.2)
  for(const sd of [-1,1]){
   k.mesh(sd*.38,.15,1.04,.035,.03,.13,[hot,ember],8,surface.light);            // vent slit
   k.mesh(sd*.30,.46,.50,.05,.05,.05,[ember],6,surface.light);
  }
 }
 // 1 shoulder plates: layered obsidian with copper rims and a glowing vent
 for(const sd of [-1,1]){
  if(k.piece(1,sd*.6,.4,.1)){
   k.mesh(sd*.52,.34,.14,.22,.16,.30,obsidian,10);
   k.mesh(sd*.56,.44,.12,.20,.07,.27,copper,10);
   k.mesh(sd*.60,.50,.10,.07*glowK,.04,.12*glowK,[hot,ember],7,surface.light);
   for(let i=0;i<(lite?1:2);i++)k.branch([sd*(.50+.05*i),.50,.30-.16*i],[sd*(.62+.14*i),.82-.1*i,.22-.2*i],.055,.01,obsidian[1],6);
  }
 }
 // 2 back plates: four overlapping rows with glowing seams
 if(k.piece(2,0,.55,-.1)){
  for(let i=0;i<4;i++){
   const z=.34-.3*i,w=.40-.04*i;
   k.mesh(0,.50-.04*i,z,w,.07,.18,i%2?obsidian:[obsidian[0],obsidian[2]],12);
   k.mesh(0,.45-.04*i,z-.06,w*.9,.014,.1,[ember],10,surface.light);
   k.branch([-w*.9,.50-.04*i,z],[w*.9,.50-.04*i,z],.02,.02,copper[0],5);
  }
 }
 // 3 gauntlets: obsidian bracers with ember palms
 for(const sd of [-1,1]){
  if(k.piece(3,sd*.6,-.25,.1)){
   k.mesh(sd*.54,-.22,.04,.17,.12,.26,obsidian,10);
   k.mesh(sd*.54,-.20,-.02,.18,.03,.19,copper,10);
   k.mesh(sd*.54,-.31,.18,.07,.03,.09,[hot,ember],6,surface.light);
  }
 }
 // 4 tail plates
 if(k.piece(4,0,.05,-1.0)){
  for(let i=0;i<3;i++)k.mesh(...bandAt(-.6-.3*i),...bandSize(-.6-.3*i,.025,.10),i%2?obsidian:copper,10);   // collars round the tail stock
  k.mesh(0,.04,-1.55,.05,.05,.1*glowK,[ember],6,surface.light);
 }
 // 5 heat-shimmer fins: translucent, wavering blades behind the shoulders and along the back
 if(k.piece(5,0,.6,-.3)){
  for(const sd of [-1,1])for(let i=0;i<(lite?2:3);i++){
   const z=-.1-.32*i,w=sway(i+sd*2,.07),h=.72+.12*i+flare*.12;
   k.poly([skinPt(sd,z,52,.01),[sd*(.62+.1*i)+w,.46+h*.55,z-.2],[sd*(.5+.08*i)+w*1.6,.46+h,z-.42],skinPt(sd,z-.3,50,.01)],hexAlpha(shimmer,.42),surface.light);
  }
  for(let i=0;i<(lite?2:4);i++){
   const z=.26-.34*i,w=sway(i,.06);
   const r0=solaSkin(z,0,.01)[1],r1=solaSkin(z-.28,0,.01)[1];
   k.poly([[0,r0,z],[w,r0+.55+.1*Math.sin(i),z-.16],[w*1.4,r0+.82,z-.34],[0,r1,z-.28]],hexAlpha(hot,.3),surface.light);
  }
 }
}
// ---- Lumen: translucent deep-sea shell, anglerfish lure lamp on a flexible stalk -----------------
const lumenPalette={shell:['#bfeeff','#7fc4e6','#3f84b0'],deep:['#27456b','#1a3050'],glow:'#9ff4ff',core:'#f4ffff'};
// World position of the lure bulb (also used by the light and the small fish).
function lumenLureAt(at){
 const sway=preferences.motion?0:.12*Math.sin(time*2.1)+.05*Math.sin(time*5.3),drag=preferences.motion?0:-Math.max(-.3,Math.min(.3,swimSpeed*.025));
 return at(sway,1.72+(preferences.motion?0:.05*Math.sin(time*3.3)),1.34+drag);
}
function lumenArmor(k,c,at){
 const {shell,deep,glow,core}=lumenPalette,lite=c.lite,flare=c.flare,still=preferences.motion;
 const twinkle=i=>still?.8:.55+.45*Math.sin(time*2.6+i*1.9);
 // 0 translucent shell over the head and back
 if(k.piece(0,0,.7,.8)){
  k.fan([[-.50,.52,.30],[.50,.52,.30],[.55,.38,.86],[.40,.14,1.2],[-.40,.14,1.2],[-.55,.38,.86]],[0,.76,.94],[hexAlpha(shell[0],.46),hexAlpha(shell[1],.4),hexAlpha(shell[2],.36)],surface.light);
  k.branch([-.52,.40,.40],[-.40,.18,1.12],.04,.03,deep[0],6);
  k.branch([.52,.40,.40],[.40,.18,1.12],.04,.03,deep[0],6);
 }
 // 1 the lure: a flexible stalk of five links curling up and forward, ending in a glowing esca
 if(k.piece(1,0,.8,.5)){
  const pts=[[0,.50,.40],[0,.95,.50],[0,1.28,.78],[0,1.5,1.06],[0,1.64,1.28]];   // the root is sunk into the melon crest (skin y .52 at z .4)
  const bend=i=>still?0:.07*Math.sin(time*2.1-i*.7)*(i/4);
  for(let i=0;i<4;i++)k.branch([pts[i][0]+bend(i),pts[i][1],pts[i][2]],[pts[i+1][0]+bend(i+1),pts[i+1][1],pts[i+1][2]],.05-.008*i,.044-.008*i,deep[1],6);
  k.mesh(0,.53,.40,.085,.05,.085,deep,8);                                      // collar where the stalk leaves the skin
  const top=[bend(4),1.72+(still?0:.04*Math.sin(time*3.3)),1.34];
  const pulse=.8+(still?0:.2*Math.sin(time*4.4));
  k.mesh(top[0],top[1],top[2],.14*pulse,.14*pulse,.14*pulse,[core,glow],10,surface.light);
  if(k.scale()>=1&&c.lamp!==false){
   const w=at(...top);
   lxSprite(w[0],w[1],w[2],.7*pulse+.25*flare,'#c8fbff',.6,160);
   lxSprite(w[0],w[1],w[2],1.9+.7*pulse,'#4fd8ff',.2,160);
  }
 }
 // 2 bioluminescent freckles along both flanks, twinkling out of phase
 if(k.piece(2,0,.3,.2)){
  const n=lite?5:9;
  for(let i=0;i<n;i++)for(const sd of [-1,1]){
   const z=.9-i*.2,[x,y]=skinPt(sd,z,80+25*Math.sin(i*2.3+sd)+(i%2?12:0),.012);
   k.mesh(x,y,z,.026,.026,.026,[core],5,surface.light);
   k.mesh(x,y,z,.045*twinkle(i+sd*3),.045*twinkle(i+sd*3),.045*twinkle(i+sd*3),[hexAlpha(glow,.5)],5,surface.light);
  }
 }
 // 3 glassy pectoral frills
 for(const sd of [-1,1]){
  if(k.piece(3,sd*.6,.1,.1)){
   // the frill lies over the flipper (upper face about y -.23 at x .8), not above it
   k.poly([[sd*.42,-.05,.30],[sd*.80,-.20,.0],[sd*(1.04+.05*flare),-.23,-.32],[sd*.52,-.10,-.16]],hexAlpha(shell[0],.5),surface.light);
   k.branch([sd*.42,-.06,.26],[sd*1.02,-.24,-.30],.014,.01,glow,5,surface.light);
   k.branch([sd*.46,-.08,.10],[sd*.96,-.23,-.18],.012,.01,glow,5,surface.light);
  }
 }
 // 4 dorsal and tail frill
 if(k.piece(4,0,.5,-.5)){
  k.poly([[0,.52,.1],[0,.84,-.34],[0,.43,-.62],[0,.5,-.2]],hexAlpha(shell[1],.46),surface.light);
  k.poly([[0,.12,-1.05],[.0,.34,-1.65],[0,.04,-1.8],[0,-.1,-1.5]],hexAlpha(shell[0],.42),surface.light);
  for(let i=0;i<(lite?2:4);i++)k.mesh(0,solaSkin(-.1-.16*i,0,.012)[1],-.1-.16*i,.02,.02,.02,[core],5,surface.light);
 }
}
// ---- Volt: electric-eel plating, blue and yellow flashing plates, arcs ----------------------------
const voltPalette={blue:['#5aa0ff','#2f62b8','#1a3a78'],yellow:['#fff08a','#e6b422','#8a6a10'],arc:'#fff3a8',cyan:'#7ad6ff'};
function voltArmor(k,c,at){
 const {blue,yellow,arc,cyan}=voltPalette,lite=c.lite,flare=c.flare,still=preferences.motion;
 const charge=typeof voltCharge==='function'?voltCharge():.5;
 const flash=i=>still?(i%2):((Math.floor(time*7+i*1.7))%2);
 const pt=(x,y,z)=>{const w=at(x,y,z);return {x:w[0],y:w[1],z:w[2]};};
 // 0 head: sleek eel cowl with a yellow chin guard
 if(k.piece(0,0,.7,.8)){
  k.fan([[-.50,.50,.28],[.50,.50,.28],[.55,.37,.82],[.42,.13,1.2],[-.42,.13,1.2],[-.55,.37,.82]],[0,.76,.96],[blue[1],blue[2],blue[0]]);
  k.fan([[-.28,-.1,1.28],[.28,-.1,1.28],[.2,-.3,1.0],[-.2,-.3,1.0]],[0,-.18,1.2],[yellow[1],yellow[2]]);
  for(const sd of [-1,1])k.mesh(sd*.42,.16,.98,.04,.03,.12,[yellow[0]],8,surface.light);
 }
 // 1 flank plates: alternating blue and yellow, four per side, flashing along the body
 for(const sd of [-1,1]){
  if(k.piece(1,sd*.5,.2,.1)){
   for(let i=0;i<(lite?3:5);i++){
    const z=.74-.34*i,on=flash(i+(sd>0?0:1));
    k.mesh(sd*(.52-.012*i),.18+.04*Math.sin(i),z,.1,.17,.17,i%2?blue:yellow,10);
    k.mesh(sd*(.57-.012*i),.18+.04*Math.sin(i),z,.02,.12,.12,[on?yellow[0]:cyan],8,surface.light);
   }
  }
 }
 // 2 dorsal ridge of electrodes with glowing tips
 if(k.piece(2,0,.55,-.1)){
  for(let i=0;i<5;i++){
   const z=.4-.28*i,h=.28+.06*Math.sin(i*1.4);
   k.branch([0,.52-.03*i,z],[0,.52-.03*i+h,z-.08],.035,.012,i%2?blue[0]:yellow[1],6);
   k.mesh(0,.52-.03*i+h,z-.08,.034,.034,.034,[flash(i)?arc:cyan],6,surface.light);
  }
 }
 // 3 gauntlet coils
 for(const sd of [-1,1]){
  if(k.piece(3,sd*.55,-.2,.1)){
   k.mesh(sd*.54,-.22,.04,.14,.1,.22,[yellow[1],yellow[2]],10);
   for(let i=0;i<3;i++)k.mesh(sd*.54,-.2,-.04+.08*i,.16,.035,.04,[blue[0],blue[2]],8);
   k.mesh(sd*.54,-.28,.2,.05,.04,.05,[arc],6,surface.light);
  }
 }
 // 4 tail: segmented fin plates ending in an electrode fork
 if(k.piece(4,0,.05,-1.0)){
  for(let i=0;i<3;i++)k.mesh(...bandAt(-.6-.28*i,.03),...bandSize(-.6-.28*i,.03,.07),i%2?yellow:blue,10);   // collars round the tail stock
  for(const sd of [-1,1])k.branch([sd*.05,.05,-1.4],[sd*.26,.1,-1.9],.03,.012,blue[0],5);
  k.mesh(0,.06,-1.55,.04,.04,.04,[arc],6,surface.light);
 }
 // 5 chest cell: its glow tracks the stored charge
 if(k.piece(5,0,.3,.6)){
  k.mesh(0,.555,.30,.15,.05,.10,[blue[2],'#0c1830'],10);          // seated on the back just behind the cowl (skin y .54 at z .3)
  const g=.06+.10*charge;
  k.mesh(0,.605,.30,g,.02,g*.8,[charge>.2?arc:'#ff7060',cyan],8,surface.light);
 }
 // arcs: short flickering lightning between the dorsal electrodes (frozen under reduced motion)
 if(!still&&k.scale()>=1&&(Math.floor(time*14)%3)!==0){
  const i=Math.floor(time*5)%4;
  zigzag(pt(0,.52-.03*i+.28,.4-.28*i-.08),pt(0,.52-.03*(i+1)+.28,.4-.28*(i+1)-.08),time*40+i,.018,hexAlpha(arc,.9),4,.12);
  if(charge>.4&&!lite)zigzag(pt(.5,.18,.5),pt(.8+.1*Math.sin(time*9),.3,.1),time*33,.02,hexAlpha(cyan,.8),4,.15);
 }
}
const suitArmorDrawers={tide:tideArmor,breaker:breakerArmor,arc:arcArmor,frost:frostArmor,thermal:thermalArmor,lumen:lumenArmor,volt:voltArmor};
// Draw the worn rig. During a change the old suit comes apart and the new one assembles piece by piece.
function drawSuitArmor(at,angle){
 const lite=!!(economy||preferences.quality==='fast'),flare=Math.sin(Math.PI*Math.min(1,attack/.34));
 const ctx={lite,flare};
 if(suitChange){
  const fade=suitFadeProgress();
  if(fade>.02&&suitArmorDrawers[suitChange.from])suitArmorDrawers[suitChange.from](gearKit(at,angle,()=>fade),{...ctx,lamp:false},at);
  suitArmorDrawers[suit]?.(gearKit(at,angle,i=>suitPieceProgress(i,8)),ctx,at);
  return;
 }
 suitArmorDrawers[suit]?.(gearKit(at,angle,null),ctx,at);
}

// ---- Effects -----------------------------------------------------------------------------------
function hexAlpha(color,alpha){
 return color+Math.max(0,Math.min(255,Math.round(alpha*255))).toString(16).padStart(2,'0');
}
function fxRing(x,y,z,r,width,color,segments=26){
 const inner=Math.max(0,r-width);
 for(let i=0;i<segments;i++){
  const a=i*TAU/segments,b=(i+1)*TAU/segments;
  polygon([[x+Math.cos(a)*inner,y,z+Math.sin(a)*inner],[x+Math.cos(a)*r,y,z+Math.sin(a)*r],
   [x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(b)*inner,y,z+Math.sin(b)*inner]],color,null,null,surface.light);
 }
}
function zigzag(a,b,seed,radius,color,segments=5,jitter=.2){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz)||1;
 let nx=-dz/l,nz=dx/l,prev=[a.x,a.y,a.z];
 for(let i=1;i<=segments;i++){
  const t=i/segments,j=i<segments?jitter*Math.sin(seed*7.1+i*12.9)*(1-Math.abs(t-.5)):0,k=i<segments?jitter*.6*Math.sin(seed*3.7+i*9.3):0;
  const next=[a.x+dx*t+nx*j,a.y+dy*t+k,a.z+dz*t+nz*j];
  branch(prev,next,radius,radius*.8,color,4,surface.light);prev=next;
 }
}
let iceFaces=null;
function icosphereFaces(){
 if(iceFaces)return iceFaces;
 const t=(1+Math.sqrt(5))/2,raw=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
 const v=raw.map(q=>{const l=Math.hypot(...q);return q.map(x=>x/l);});
 const f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
 return iceFaces=f.map(tri=>tri.map(i=>v[i]));
}
const iceSize={diver:.95,octopus:.95,shark:1.35,orca:1.55,barracuda:1.15,piranha:.62,monsterfish:3.3};
function drawFrozenEnemy(enemy){
 if(!attends(enemy.x,enemy.y,enemy.z,3,70))return;
 const r=iceSize[enemy.kind]??1,left=enemy.frozen/(enemy.frozenFor||2),crack=left<.25;
 const ax=Math.sin(enemy.swimHeading??enemy.angle),az=Math.cos(enemy.swimHeading??enemy.angle);
 const lx=az,lz=-ax;                                                // local lateral axis
 const alpha=.38+.1*Math.sin(time*6+enemy.homeX);
 for(const tri of icosphereFaces()){
  const pts=tri.map(([u,v,w])=>{
   const f=w*r*1.15,s=u*r*.78,y=v*r*(enemy.kind==='diver'?1.15:.8);
   return [enemy.x+ax*f+lx*s,enemy.y+(enemy.kind==='diver'?.45:0)+y,enemy.z+az*f+lz*s];
  });
  polygon(pts,hexAlpha('#bfeaff',alpha),null,null,surface.light);
 }
 const spikes=preferences.quality==='fast'?4:8;
 for(let i=0;i<spikes;i++){
  const a=i*2.399+enemy.homeX,up=Math.sin(i*1.7)*.5+.5;
  const bx=enemy.x+Math.cos(a)*r*.7,bz=enemy.z+Math.sin(a)*r*.7,by=enemy.y-.1+up*r*.5;
  branch([bx,by,bz],[bx+Math.cos(a)*r*.38,by+r*(.35+.35*up),bz+Math.sin(a)*r*.38],r*.1,r*.012,'#e9f9ff',6,surface.light);
 }
 if(crack&&!preferences.motion){
  const flick=Math.sin(time*40)>0?1:.4;
  for(let i=0;i<3;i++){
   const a=i*2.1+time;
   branch([enemy.x,enemy.y,enemy.z],[enemy.x+Math.cos(a)*r*1.1,enemy.y+Math.sin(a*1.3)*r*.5,enemy.z+Math.sin(a)*r*1.1],.03*flick,.01,'#ffffff',4,surface.light);
  }
 }
}
function drawSuitFx(){
 if(suit==='lumen')drawLumenLamp();
 for(const f of suitFx.rings){
  if(f.age<0)continue;
  const t=Math.min(1,f.age/f.life),r=f.r0+(f.r1-f.r0)*(1-(1-t)**2);
  if(!attends(f.x,f.y,f.z,r+.4,70))continue;
  fxRing(f.x,f.y,f.z,r,.12+.2*(1-t),hexAlpha(f.color,.8*(1-t)),preferences.quality==='fast'?16:26);
 }
 if(typeof shotFx!=='undefined')shotFx.drawSelf();
 const procArcs=typeof vfx!=='undefined'&&vfx.proceduralOn();
 for(const b of suitFx.bolts){
  if(b.age<0||!attends(b.b.x,b.b.y,b.b.z,3,70))continue;
  if(b.ribbon&&typeof shotFx!=='undefined'){shotFx.drawRibbon(b);continue;}
  if(b.kind==='volt'&&procArcs)continue;   // Volt arcs are drawn by the volt effect, with forks and an afterimage
  const life=1-b.age/(b.life||.24);
  zigzag(b.a,b.b,b.seed+Math.floor(b.age*60),.05*life+.012,hexAlpha(b.color||'#a9ecff',.9),6,.5);
 }
 let boltIdx=0;
 for(const bolt of suitFx.frostBolts){
  if(typeof shotFx!=='undefined'){shotFx.drawBolt(bolt.kind||'frost',bolt,boltIdx++);continue;}
  // Round bolt: a glowing orb in the suit colour (frost, ember or lumen) with a few trailing motes.
  const tone=orbTone(bolt.kind||'frost');
  drawOrb(bolt.x,bolt.y,bolt.z,.27,tone,bolt.age*3,1);
  if(!preferences.motion)for(let i=0;i<(preferences.quality==='fast'?2:4);i++){
   const back=.6+i*.5,o=Math.sin(bolt.age*30+i*2)*.1;
   mesh(bolt.x-bolt.dx*back+o,bolt.y-bolt.dy*back+o*.5,bolt.z-bolt.dz*back-o,.06*(1-i*.15),.06*(1-i*.15),.06*(1-i*.15),['#ffffff'],0,5,surface.light);
  }
 }
 for(const c of suitFx.trail){
  const t=c.age/1.7,size=.12*(1-t);
  const x=c.x+Math.sin(c.seed)*.25*t,y=c.y+t*.35,z=c.z+Math.cos(c.seed)*.25*t;
  if(!attends(x,y,z,.4,40))continue;
  branch([x,y-size,z],[x,y+size*1.4,z],size*.5,size*.05,hexAlpha('#d9f4ff',1-t*.6),4,surface.light);
 }
 for(const enemy of frozenSet)if(enemy.hp&&enemy.frozen>0)drawFrozenEnemy(enemy);
 drawSuitStatus();
 if(healAnim){
  const u=healProgress(),count=preferences.quality==='fast'?8:14,fade=1-u**3;
  for(let i=0;i<count;i++){
   const phase=i/count,a=u*6.5+i*TAU/count+phase*2,radius=.95-.35*u+.1*Math.sin(i*3),rise=-.35+(u*.9+phase*.7)%1.15;
   const x=p.x+Math.cos(a)*radius,y=p.y+rise,z=p.z+Math.sin(a)*radius;
   mesh(x,y,z,.06*fade+.02,.06*fade+.02,.06*fade+.02,[i%3?'#a8ffb6':'#e7ffd9'],0,5,surface.light);
  }
  if(!preferences.motion){
   const pulse=Math.sin(Math.PI*u);
   fxRing(p.x,p.y-.1,p.z,.6+.5*pulse,.14,hexAlpha('#8dffa8',.5*(1-u)),20);
   fxRing(p.x,p.y+.3,p.z,.5+.35*pulse,.1,hexAlpha('#d7ffd0',.4*(1-u)),20);
  }
 }
}

// Lumen's lure lamp: the real light, a few lured fish and the flash cone.
function drawLumenLamp(){
 const r=typeof lumenRadius==='function'?lumenRadius():0;
 if(r<=0||typeof lxAdd!=='function')return;
 const lx=p.x+Math.sin(swimYaw)*1.3,ly=p.y+.9,lz=p.z+Math.cos(swimYaw)*1.3;
 lxAdd('lumen/self',lx,ly,lz,r,.55,.95,1,1.7*(preferences.motion?1:.92+.08*Math.sin(time*3)),0,r+10);
 if(preferences.quality==='fast'||economy)return;
 // Small fish gather round the lamp (cosmetic): tiny ellipsoids on slow loops.
 for(let i=0;i<4;i++){
  const a=time*(.9+i*.17)+i*1.7,rr=1.1+.5*Math.sin(time*.6+i*2.1)+i*.3,sy=Math.sin(swimYaw),cy=Math.cos(swimYaw);
  const x=lx+Math.cos(a)*rr*cy+Math.sin(a)*rr*.4*sy,z=lz-Math.cos(a)*rr*sy+Math.sin(a)*rr*.4*cy,y=ly+Math.sin(a*1.3)*.4;
  if(!attends(x,y,z,.3,60))continue;
  mesh(x,y,z,.05,.035,.1,['#bfeaff','#5a8fb0'],a,5,surface.skin);
 }
}
// Burning enemies glow orange, blinded ones carry a white starburst, stunned ones crackle.
function drawSuitStatus(){
 if(preferences.motion)return;
 for(const enemy of enemies){
  if(!enemy.hp||!attends(enemy.x,enemy.y,enemy.z,2,70))continue;
  const big=enemy.guardian?1.6:1;
  if(enemy.burn>0)lxSprite(enemy.x,enemy.y+.3*big,enemy.z,.9*big,'#ff8a3a',.4,70);
  if(enemy.blind>0){
   for(let i=0;i<4;i++){const a=time*3+i*TAU/4;branch([enemy.x+Math.cos(a)*.35*big,enemy.y+.9*big,enemy.z+Math.sin(a)*.35*big],[enemy.x+Math.cos(a)*.65*big,enemy.y+1.2*big,enemy.z+Math.sin(a)*.65*big],.03,.01,'#f4ffff',4,surface.light);}
  }
  if(enemy.stun>0&&(Math.floor(time*16)%2)){
   zigzag({x:enemy.x,y:enemy.y-.3,z:enemy.z},{x:enemy.x+Math.sin(time*13)*.8*big,y:enemy.y+.6*big,z:enemy.z+Math.cos(time*11)*.8*big},time*30,.03,hexAlpha('#fff3a8',.9),4,.25);
  }
 }
 for(const f of suitFx.flashes){
  const u=f.age/f.life,fade=1-u;
  for(let i=1;i<=6;i++){
   const t=f.range*i/6*Math.min(1,u*3+.25);
   lxSprite(f.x+f.dx*t,f.y+f.dy*t,f.z+f.dz*t,.6+t*.38,'#f4ffff',.34*fade,90);
  }
 }
}

// ---- Narwhal tusk ------------------------------------------------------------------------------
// Local frame of wildShape (side, up, forward; the body axis is up=1). The tusk is the narwhal's
// left upper tooth: it leaves the front of the rostrum on the left side, points straight ahead
// along the body axis, and tapers to a point with a spiral of ridges.
const tuskSpec={anchor:[-.085,1.0,1.08],dir:[-.012,.018,1],length:2.05,radius:.088,tip:.006,turns:3,rings:36,sides:10};
// Pure geometry: ring centres and radii. `sway` swings the free end about the anchor (head motion);
// the anchor itself never moves.
function tuskGeometry(spec=tuskSpec,sway=0,rings=spec.rings){
 const [ax,ay,az]=spec.anchor,l=Math.hypot(...spec.dir),swing=sway*.05;
 const dir=[spec.dir[0]/l+swing,spec.dir[1]/l+swing*.35,spec.dir[2]/l];
 const n=Math.hypot(...dir);dir[0]/=n;dir[1]/=n;dir[2]/=n;
 const out=[];
 for(let i=0;i<=rings;i++){
  const t=i/rings,r=spec.radius*(1-t)**.9+spec.tip*t;
  out.push({t,r,c:[ax+dir[0]*spec.length*t,ay+dir[1]*spec.length*t,az+dir[2]*spec.length*t]});
 }
 return {anchor:spec.anchor,dir,length:spec.length,rings:out,tip:out.at(-1).c};
}
const tuskIvory=['#fbf4e2','#e9ddbb','#b9a77c'];
// `spec` defaults to the Narwhal lancer's tusk; Sola's Breaker tooth passes its own (see solaTuskSpec in foundry.js).
// `inlay` (optional) is a glowing colour for the grooves, `collar` the radius of the root collar relative to the tusk radius.
function drawTusk(at,angle,far,sway=0,spec=tuskSpec,inlay=null,collar=1.32){
 const rings=far?Math.min(12,spec.rings):spec.rings,sides=far?6:spec.sides,g=tuskGeometry(spec,sway,rings);
 const frame=g.dir,side=[frame[2],0,-frame[0]],sl=Math.hypot(...side)||1,s1=side.map(v=>v/sl);
 const s2=[frame[1]*s1[2]-frame[2]*s1[1],frame[2]*s1[0]-frame[0]*s1[2],frame[0]*s1[1]-frame[1]*s1[0]];
 const turns=spec.turns;
 const groove=(t,j)=>{const phase=j/sides*TAU-t*turns*TAU;return .5+.5*Math.sin(phase);};
 const ring=(t,c,r,j)=>{
  const a=j/sides*TAU,d=1-.16*groove(t,j),rr=r*d;
  return [c[0]+(s1[0]*Math.cos(a)+s2[0]*Math.sin(a))*rr,c[1]+(s1[1]*Math.cos(a)+s2[1]*Math.sin(a))*rr,c[2]+(s1[2]*Math.cos(a)+s2[2]*Math.sin(a))*rr];
 };
 const normal=(j)=>{const a=j/sides*TAU;return [0,1,2].map(i=>s1[i]*Math.cos(a)+s2[i]*Math.sin(a));};
 const colour=(t,j)=>{const gr=groove(t,j),tone=t<.06?2:gr>.55?1:0;return t>.93?tuskIvory[1]:tuskIvory[tone];};
 const pts=g.rings.map(rg=>Array.from({length:sides},(_,j)=>at(...ring(rg.t,rg.c,rg.r,j))));
 for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
  const k=(j+1)%sides,a=g.rings[i],b=g.rings[i+1];
  const vc=[colour(a.t,j),colour(a.t,k),colour(b.t,k),colour(b.t,j)];
  const nj=normal(j),nk=normal(k);
  polygon([pts[i][j],pts[i][k],pts[i+1][k],pts[i+1][j]],vc[0],null,[nj,nk,nk,nj],surface.skin,vc);
 }
 // The root collar blends the tusk into the lip.
 const c=g.rings[0].c;
 mesh(...at(c[0]+g.dir[0]*.05,c[1]+g.dir[1]*.05,c[2]+g.dir[2]*.05),spec.radius*collar,spec.radius*collar,.09,[tuskIvory[2],tuskIvory[1]],angle,far?6:10,surface.skin);
 if(inlay)for(const t of [.14,.3,.46].slice(0,spec.bands||0)){          // glowing bands, one per grade level
  const rg=g.rings[Math.round(t*rings)],r=rg.r*1.05;
  mesh(...at(...rg.c),r,r,.016,[inlay],angle,far?5:8,surface.light);
 }
 return g;
}
