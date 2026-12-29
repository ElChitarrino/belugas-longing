'use strict';
function drawXP(){
 if(!xpNotices.length)return;
 const size=Math.round(Math.max(14,Math.min(32,height*.026)));
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='800 '+size+'px "Cormorant Garamond",Georgia,serif';ctx.lineJoin='round';
 ctx.lineWidth=size*.23;ctx.strokeStyle='#041922';ctx.fillStyle='#ffe085';
 xpNotices.forEach(({amount,age},i)=>{
  const fade=Math.min(1,(2-age)/.65);
  ctx.globalAlpha=fade*fade*(3-2*fade);
  const rise=preferences.motion?0:1.25*(1-Math.exp(-age*2));
  const label='+'+amount+(preferences.language==='de'?' EP':' XP');
  const y=height*.36-size*(i*1.25+rise);
  reserveHud(width*.5-size*2.2,y-size*.67,size*4.4,size*1.34);
  ctx.strokeText(label,width*.5,y);ctx.fillText(label,width*.5,y);
 });
 ctx.restore();
}
function drawTargetFeedback(){
 if(mode!=='play'||(!lock&&!hitFeedback))return;
 const mark=lock?onScreen(lock.x,lock.y,lock.z):[width*.5,height*.46];
 const inside=mark&&mark[0]>=22&&mark[0]<=width-22&&mark[1]>=26&&mark[1]<=height-40;
 if(!inside){
  if(!lock)return;
  // A rear contact maps to the lower edge when it is directly behind the camera.
  const [vx,vy,depth]=toView(lock.x,lock.y,lock.z);
  const dx=vx,dy=depth<=0?Math.max(.4,Math.abs(vy)):-vy;
  const scale=Math.min((width*.5-22)/Math.max(.001,Math.abs(dx)),(height*.5-28)/Math.max(.001,Math.abs(dy)));
  const x=width*.5+dx*scale,y=height*.5+dy*scale;
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
  ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(-5,-6);ctx.lineTo(-2,0);ctx.lineTo(-5,6);ctx.closePath();
  ctx.fillStyle=lock.wind>0?'#ffc18d':'#b8efde';ctx.fill();ctx.strokeStyle='#20353a';ctx.stroke();ctx.restore();return;
 }
 const [x,y]=mark;
 const size=hitFeedback?13:17;
 ctx.save();ctx.translate(x,y);ctx.strokeStyle=hitFeedback?'#ffcd91':'#d9f9ee';ctx.lineWidth=2;
 for(const sx of [-1,1])for(const sy of [-1,1]){
  ctx.beginPath();ctx.moveTo(sx*size,sy*(size-6));ctx.lineTo(sx*size,sy*size);ctx.lineTo(sx*(size-6),sy*size);ctx.stroke();
 }
 ctx.restore();
}
let moteGlow=null;
function oceanSurface(){
 if(!renderer){paintSea();return;}
 // Single retained surface with analytic swell shared with swimming and wake.
 renderer.actor('water',[cam.x,seaLevel,cam.z],[1,0,0,0,1,0,0,0,1],[0,0,0,0]);
}

function drawDistantStorm(){
 if(offshore(p.x,p.z)<12)return;
 const phase=time+worldSeed%133,period=140,cycle=Math.floor(phase/period),age=phase%period;
 if(age>36)return;
 const strength=Math.min(1,age/7,(36-age)/7);
 const side=.17+.66*random(cycle+worldSeed%733),x=width*(side-viewYaw*.18),y=height*.24,r=height*.31;
 const cloud=ctx.createRadialGradient(x,y,0,x,y,r);
 cloud.addColorStop(0,'#1c344b');cloud.addColorStop(.52,'#3045599a');cloud.addColorStop(1,'#33455900');
 ctx.save();ctx.globalAlpha=strength*.82;ctx.fillStyle=cloud;ctx.fillRect(x-r,y-r,r*2,r*2);
 const since=age-15;
 if(!preferences.motion&&since>=0&&since<.85){
  ctx.globalAlpha=Math.sin(Math.PI*since/.85)*.72;
  ctx.lineWidth=Math.max(1,height/570);ctx.strokeStyle='#e2e8fa';ctx.beginPath();
  const point=i=>[x+(random(worldSeed%153+cycle*19+i)-.5)*height*.035+i*height*.002,y+i*height*.019];
  ctx.moveTo(...point(0));
  for(let i=1;i<=7;i++){const [xx,yy]=point(i);ctx.lineTo(xx,yy);if(i===3){ctx.lineTo(xx-height*.022,yy+height*.034);ctx.moveTo(xx,yy);}}
  ctx.stroke();
 }
 ctx.restore();
}
// Fallback for machines without WebGL. Scan-convert faces in painter order,
// sampling pixel centres with half-open edges so adjoining triangles meet.
const packedColours=new Map();
const littleEndian=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
function packPaint(c){
 let ink=packedColours.get(c);
 if(ink!==undefined)return ink;
 let r,g,b,a=255;
 if(c[0]==='#'){
  const value=parseInt(c.slice(1,7),16);
  r=value>>16;g=value>>8&255;b=value&255;
  if(c.length===9)a=parseInt(c.slice(7),16);
 }else{
  const parts=c.slice(c.indexOf('(')+1,-1).split(',');
  r=+parts[0];g=+parts[1];b=+parts[2];if(parts.length===4)a=Math.round(255*Number(parts[3]));
 }
 ink=(a<<24)|(b<<16)|(g<<8)|r;
 if(packedColours.size>32768)packedColours.clear();
 packedColours.set(c,ink);return ink;
}
const leftEdge=new Float64Array(8192),rightEdge=new Float64Array(8192);
let depthField=new Float32Array(0);
const leftZ=new Float64Array(8192),rightZ=new Float64Array(8192);
function scanFaces(image,list,w,h,layers=null){
 if(depthField.length!==w*h)depthField=new Float32Array(w*h);
 else depthField.fill(0);
 const pixels=new Uint32Array(image.data.buffer);
 for(let i=0,count=list.length+(layers?layers.length:0);i<count;i++){
  const f=i<list.length?list[i]:layers[i-list.length],pts=f.points;
  if(layers&&i<list.length&&!f.oval&&!f.bubble&&((f.ink??packPaint(f.color))>>>24)!==255)continue;
  if(f.oval||f.bubble)continue;
  let low=h,high=0;
  for(let k=0;k<pts.length;k++){
   const y=pts[k][1];if(y<low)low=y;if(y>high)high=y;
  }
  low=Math.max(0,Math.ceil(low-.5));high=Math.min(h,Math.ceil(high-.5));
  if(low>=high)continue;
  leftEdge.fill(w,low,high);rightEdge.fill(0,low,high);
  for(let k=0,j=pts.length-1;k<pts.length;j=k++){
   let a=pts[j],b=pts[k];
   if(a[1]>b[1]){const swap=a;a=b;b=swap}
   const start=Math.max(low,Math.ceil(a[1]-.5)),end=Math.min(high,Math.ceil(b[1]-.5));
   if(start>=end)continue;
   const slope=(b[0]-a[0])/(b[1]-a[1]);
   const dz=((b[2]||1)-(a[2]||1))/(b[1]-a[1]);
   let z=(a[2]||1)+(start+.5-a[1])*dz;
   let x=a[0]+(start+.5-a[1])*slope;
   for(let y=start;y<end;y++,x+=slope,z+=dz){
    if(x<leftEdge[y]){leftEdge[y]=x;leftZ[y]=z}
    if(x>rightEdge[y]){rightEdge[y]=x;rightZ[y]=z}
   }
  }
  const ink=f.ink??packPaint(f.color),alpha=ink>>>24,inv=256-alpha;
  for(let y=low;y<high;y++){
   const start=y*w+Math.max(0,Math.ceil(leftEdge[y]-.5)),end=y*w+Math.min(w,Math.ceil(rightEdge[y]-.5));
   if(start>=end)continue;
   const step=(rightZ[y]-leftZ[y])/(rightEdge[y]-leftEdge[y]);
   let z=leftZ[y]+(start-y*w+.5-leftEdge[y])*step;
   for(let j=start;j<end;j++,z+=step){
    if(depthField[j]>z+0.000002)continue;
    if(alpha===255){pixels[j]=ink;depthField[j]=z;continue}
    const old=pixels[j];
    pixels[j]=0xff000000|((((old&0xff00ff)*inv+(ink&0xff00ff)*alpha)>>>8)&0xff00ff)|((((old&0xff00)*inv+(ink&0xff00)*alpha)>>>8)&0xff00);
   }
  }
 }
}

// A pair of independently moving harbour skylines.
function harbourSky(ctx,w,h,pan){
 if(choir||Math.abs(p.x)>125||p.z< -100||p.z>620)return;
 const near=Math.max(0,1-Math.max(0,offshore(p.x,p.z)-25)/90)*Math.max(0,1-p.y/72);
 if(near<.01)return;
 for(let layer=0;layer<2;layer++){
  const span=h*(2.9+layer*.75);
  const xStart=pan*.16*span+p.x*(layer?1.8:.62);
  const yBase=h*(.66+.08*layer+pitchSin*.38+Math.min(.4,cam.y*.004));
  ctx.save();ctx.globalAlpha=(.28+.18*layer)*near;
  ctx.fillStyle=layer?'#032538':'#073751';
  for(let i=0;i<36;i++){
   const k=i*91+layer*503+worldSeed;
   const x=((i*span/36-xStart)%span+span)%span-.14*h;
   const bw=h*(.039+.069*random(k)),bh=h*(.20+.40*random(k+11));
   ctx.fillRect(x,yBase-bh,bw,bh);
   ctx.fillRect(x+bw*.14,yBase-bh-h*.027,bw*.72,h*.034);
   ctx.fillRect(x+bw*.27,yBase-bh-h*.051,bw*.46,h*.025);
   if(i%4===0){
    ctx.fillRect(x+bw*.49,yBase-bh-h*.124,bw*.034,h*.105);
    ctx.beginPath();ctx.arc(x+bw*.5,yBase-bh-h*.033,bw*.26,Math.PI,2*Math.PI);ctx.fill();
   }
   if(i%5===1)ctx.fillRect(x,yBase-bh*.46,bw+h*.14,.009*h);
  }
  ctx.restore();
 }
}
// Cache textured banks once. Reuse the silhouettes at distinct parallax speeds.
const cloudBanks=[];
function cloudBank(index){
 if(cloudBanks[index])return cloudBanks[index];
 const bank=document.createElement('canvas');bank.width=512;bank.height=162;
 const pen=bank.getContext('2d');
 for(let i=0;i<220;i++){
  const k=index*5500+i*11;
  const x=58+random(k+3)*396,crest=Math.sin((x-58)/396*Math.PI);
  const y=114-(23+49*crest)*random(k+5)+Math.cos(x*.054)*10;
  const r=(8+random(k+7)*34)*(.52+.48*crest);
  const puff=pen.createRadialGradient(x,y-r*.21,r*.12,x,y,r);
  const light=1-y/162;
  puff.addColorStop(0,'rgba(255,244,218,'+(.10+.18*light)+')');
  puff.addColorStop(.69,'rgba(216,222,230,.16)');
  puff.addColorStop(1,'rgba(142,167,196,0)');
  pen.fillStyle=puff;pen.fillRect(x-r,y-r,2*r,2*r);
 }
 return cloudBanks[index]=bank;
}
// Overlay design space. `width`, `height` and `focal` describe the render buffer, which is up to 2x the CSS size on
// dense displays (loop.js resize) and below 1x when the quality governor lowers renderScale. Labels, markers, bars,
// fonts and edge margins in the overlay are sized in CSS pixels, so with a 2x buffer they came out half size and
// markers hid behind the HUD boxes at the screen edge. Inside the UI space the three globals are CSS-sized and the
// overlay context carries the buffer/CSS transform.
function enterUiSpace(){
 if(!renderer||ctx!==overlay2d)return null;
 const css=canvas.clientWidth;
 if(!(css>0)||!(width>0))return null;
 const k=Math.max(.5,Math.min(3,width/css));
 if(Math.abs(k-1)<.01)return null;
 const saved={width,height,focal,k};
 ctx.setTransform(k,0,0,k,0,0);
 width/=k;height/=k;focal/=k;
 hudRects.length=0;
 return saved;
}
function leaveUiSpace(saved){
 if(!saved)return;
 width=saved.width;height=saved.height;focal=saved.focal;
 overlay2d.setTransform(1,0,0,1,0,0);
}
function render(){
 hudRects.length=0;
 ctx=background;moteGlow=null;poolCursor.fill(0);
 yawSin=Math.sin(viewYaw);yawCos=Math.cos(viewYaw);
 const pitch=Math.atan2(cam.y-p.y,Math.hypot(p.x-cam.x,p.z-cam.z))-.075;
 pitchSin=Math.sin(pitch);pitchCos=Math.cos(pitch);
 if(renderer)updateTerrainFrustum();
 const sky=ctx.createLinearGradient(0,0,0,height);
 const deep=Math.max(0,Math.min(1,(50-p.y)/78));
 const above=cam.y>=seaLevel,day=daylight(),nearSurface=Math.max(0,Math.min(1,(p.y-50)/50));
 if(above){
  if(day>.03){sky.addColorStop(0,'#1c496d');sky.addColorStop(.58,'#5b8396');sky.addColorStop(1,'#b3b0a1');}
  else{sky.addColorStop(0,'#070d1d');sky.addColorStop(.68,'#232a36');sky.addColorStop(1,'#6a5a51');}
 }else{
  const waterTone=(r,g,b)=>'rgb('+(([r,g,b]=sectorTone(r,g,b)),[r*(1-.82*deep),g*(1-.76*deep),b*(1-.65*deep)]).map(Math.round).join(',')+')';
  const light=Math.max(0,Math.min(1,(p.y-44)/45));
  sky.addColorStop(0,waterTone(26+light*36*day,104+light*(64*day-14),141+light*(55*day-8)));
  sky.addColorStop(.46,waterTone(16,82,119));
  sky.addColorStop(1,waterTone(8,50,79));
 }
 ctx.fillStyle=sky;ctx.fillRect(0,0,width,height);
 // Atmospheric panorama sits behind world geometry and gently follows view rotation.
 if(!above)harbourSky(ctx,width,height,viewYaw);
 const celestialAngle=(dayPhase()-.25)*TAU;
 const sourceX=width*(.5+.34*Math.cos(celestialAngle)-.10*Math.sin(viewYaw));
 const sourceY=height*(.35-.23*Math.abs(Math.sin(celestialAngle)));
 if(above){
  if(day<=.03){
   for(let i=0;i<90;i++){
    const sx=random(i+410)*width,sy=random(i+770)*height*.52;
    ctx.fillStyle=i%6?'#d8cbb37c':'#eee0c2c9';ctx.fillRect(sx,sy,i%6?1:2,i%6?1:2);
   }
  }
  const glow=ctx.createRadialGradient(sourceX,sourceY,3,sourceX,sourceY,height*.30);
  glow.addColorStop(0,day>.03?'#f9d69f9c':'#dfdccb70');glow.addColorStop(1,'#d9b78c00');
  ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
  const radius=Math.max(14,height*.031);
  const disc=ctx.createRadialGradient(sourceX-radius*.23,sourceY-radius*.25,radius*.03,sourceX,sourceY,radius);
  disc.addColorStop(0,day>.03?'#fff9e6':'#f1efe3');disc.addColorStop(.72,day>.03?'#ffe9bd':'#d9d9cf');disc.addColorStop(1,day>.03?'#e7b67c':'#a9adb0');
  ctx.fillStyle=disc;ctx.beginPath();ctx.arc(sourceX,sourceY,radius,0,TAU);ctx.fill();
  // Layered translucent cloud banks drift across the sky without extra 3D geometry.
  for(let bank=0;bank<7;bank++){
   const cx=((random(bank+601)*width+(preferences.motion?0:time)*(1.2+bank*.12))%(width*1.35))-width*.18;
   const cy=height*(.10+random(bank+720)*.34),scale=width*(.045+random(bank+807)*.045);
   ctx.save();ctx.globalAlpha=.12+.62*day;
   ctx.drawImage(cloudBank(bank%3),cx-scale*2.5,cy-scale*.58,scale*5,scale*1.16);
   ctx.restore();
  }
 }
 if(above)drawDistantStorm();
 const haze=ctx.createRadialGradient(sourceX,0,10,sourceX,0,height*.85);
 haze.addColorStop(0,above?'#bd9b7040':'rgba(120,220,255,'+(.45*(1-deep))+')');haze.addColorStop(1,'#1b6e9800');
 ctx.fillStyle=haze;ctx.fillRect(0,0,width,height);
 if(!above&&!renderer){
  ctx.save();
  for(let i=0;i<5;i++){
   const sweep=Math.sin((preferences.motion?0:time)*.19+i*1.7)*width*.045;
   const top=sourceX+(i-2)*width*.085, bottom=width*(.05+i*.22)+sweep;
   const beam=ctx.createLinearGradient(bottom-width*.09,0,bottom+width*.09,0);
   ctx.globalAlpha=(1-deep)*(.18+day*(.2+.62*nearSurface));
   beam.addColorStop(0,'#9fe9ff00');beam.addColorStop(.48,'#9fe9ff12');beam.addColorStop(.55,'#9fe9ff20');beam.addColorStop(1,'#9fe9ff00');
   ctx.beginPath();ctx.moveTo(top-width*.015,0);ctx.lineTo(top+width*.015,0);
   ctx.lineTo(bottom+width*.11,height*.82);ctx.lineTo(bottom-width*.11,height*.82);ctx.closePath();
   ctx.fillStyle=beam;ctx.fill();
  }
  ctx.restore();
 }
 if(!above&&nearSurface>.2)for(let i=0;i<5;i++){
  const sweep=Math.sin(time*.28+i)*width*.067,end=width*(.05+i*.22)+sweep;
  ctx.beginPath();ctx.moveTo(sourceX+(i-2)*18,0);ctx.lineTo(end-35,height*.79);ctx.lineTo(end+55,height*.76);
  ctx.closePath();ctx.fillStyle=day>.15?'#76cce813':'#76cce804';ctx.fill();
 }
 if(!above&&!renderer)for(let i=0;i<(preferences.quality==='fast'?80:150);i++){
  const x=(random(i+207)*width+Math.sin(time*.28+i)*12+width)%width;
  const y=((random(i+770)+(preferences.motion?0:time)*(.003+i%4*.001))%1+1)%1*height;
  ctx.fillStyle=i%8?'#aadbf03a':'#c9eeff78';
  ctx.beginPath();ctx.arc(x,y,i%8?.7:1.55,0,TAU);ctx.fill();
 }
 oceanSurface();if(choir){drawChoir();}else{
 if(!tutorialActive)drawIslands();
 if(!above||renderer){
 floor();
 blocks.forEach(building);
 drawAbyssLandmarks();
 drawDebris();
 if(!tutorialActive)drawEscarpments();
 drawWorldDetails();
 streetFixtures();
 npcSites.forEach(drawNpc);
 foodChain();
 if(!tutorialActive){drawHorizon();drawCities();}
 drawOpenOcean();drawLightSources();
 }
 if(pulse&&typeof echoPing==='undefined'&&pulse.age<pulse.range/32&&!preferences.motion)drawPressureRing(pulse.x,pulse.y,pulse.z,pulse.age*32,false,'#96efd36b');
 for(const args of reefs)reefPlant(...args);
 for(const grove of groves)kelpTree(grove.x,grove.z,grove.z);
 drawCampaign();
 drawSupplyCaches();
 for(let i=0;i<records.length;i++){
  const item=records[i];
  if(attends(item.x,item.y,item.z,1,30)){
   campaignPanel(item,foundRecords.includes(i),'use','CIVIL RECORD');
  }
 }
 drawAnnexes();
 for(const vent of vents){
  if(!attends(vent.x,2.4,vent.z,3,44))continue;
  const phase=ventPulse(vent),active=phase>.58;
  tower(vent.x,.02,vent.z,.69,.28,['#534e48','#343938','#64574b'],10);
  disk(vent.x,.308,vent.z,.51,.51,active?'#885044':'#1c2526',11);
  if(active)for(let i=0;i<14;i++){
   const h=((phase*2.9+i/14)%1)*4.7,a=i*2.31+time;
   bubble(vent.x+Math.cos(a)*(.16+h*.10),h+.35,vent.z+Math.sin(a)*(.16+h*.10),.064+h*.019,.75*(1-h/5),a);
  }
 }
 for(const [x,y,z,s,i] of flora){
  if(!attends(x,y+s,z,s,26))continue;
  if(i===1){
   for(const side of [-1,1]){
    const mx=x+side*s*.44,mz=z+side*s*.3,scale=s*(side>0?1:.64);
    branch([mx,y,mz],[mx-.05,y+scale*.85,mz],scale*.09,scale*.075,'#b39a93',6);
    mesh(mx-.05,y+scale*.91,mz,scale*.52,scale*.26,scale*.49,['#9c6576','#79536e','#c09191'],0,10);
   }
  }else if(i===0){
   for(let j=0;j<5;j++){
    const a=j*2.4+z;
    mesh(x+Math.sin(a)*s*.4,y+s*(.25+j*.12),z+Math.cos(a)*s*.4,s*.16,s*.51,s*.34,['#5c8b80','#35695f'],a,8);
   }
  }else{
   mesh(x,y+s*.19,z,s*.9,s*.36,s*.66,['#61758b','#485874','#394762'],z,9);
   mesh(x+s*.56,y+s*.12,z-s*.38,s*.43,s*.25,s*.4,['#566b7a','#3e516b'],0,8);
  }
 }
 }
 if(!renderer){
  const gap=p.y-bottomAt(p.x,p.z),alpha=.32*Math.max(0,1-gap/12);
  if(alpha>.005){
   const outline=[],heading=Math.sin(swimYaw),forward=Math.cos(swimYaw);
   for(let i=0;i<24;i++){
    const a=TAU*i/24,u=.52*Math.sin(a),v=1.36*Math.cos(a);
    const x=p.x+u*forward+v*heading,z=p.z-u*heading+v*forward;
    outline.push([x,bottomAt(x,z)+.035,z]);
   }
   polygon(outline,waterColor('#101c25',alpha));
  }
 }
 if(!choir){drawWatch();drawCrossing()}
 if(tutorialActive)drawTutorial();
 drawBounty();drawExpedition();
 if(lostPearls){
  const bob=lostPearls.y+Math.sin(time*4)*.14;
  mesh(lostPearls.x,bob,lostPearls.z,.25,.25,.25,['#dde4be','#a6c596','#709684'],0,13);
 }
 for(const seed of seeds)if(!seed.taken)drawStarfish(seed);
 for(const drop of healthDrops)if(!drop.collected&&attends(drop.x,drop.y,drop.z,1,drawDistance)){
  const bob=drop.y+Math.sin(time*3+drop.x)*.12;
  mesh(drop.x-.105,bob+.08,drop.z,.16,.16,.13,['#ffc0a6','#ec6158','#a72f3c'],0,12);
  mesh(drop.x+.105,bob+.08,drop.z,.16,.16,.13,['#ffc0a6','#ec6158','#a72f3c'],0,12);
  mesh(drop.x,bob-.07,drop.z,.19,.19,.12,['#f7957d','#d84948','#8e2938'],0,12);
 }
 for(const enemy of enemies){drawEnemy(enemy);drawIntent(enemy)}
 drawSurge();if(!choir)wildWarnings();
 drawInk();drawFoeShots();drawGore();
 if(typeof vfx!=='undefined')vfx.drawFx();
 for(const round of cutterRounds){
  const a=Math.atan2(round.dx,round.dz);
  if(round.maw){mesh(round.x,round.y,round.z,.24,.24,.32,['#afedb2'],a,9,surface.light);continue;}
  mesh(round.x,round.y,round.z,.10,.10,.34,['#ffe0a2','#f18b52','#a9443c'],a,9);
 }
 if(!above){drawAmbientBubbles();drawBioluminescence();drawOpenWaterJellies();drawSectorLife();}
 drawWaterMotion();
 drawSurfaceFinds();
 if(typeof drawCurrents==='function')drawCurrents();
 if(typeof drawGiants==='function')drawGiants();
 if(typeof drawTunnels==='function')drawTunnels();if(typeof drawHazards==='function')drawHazards();
 if(typeof drawVessels==='function')drawVessels();
 if(typeof drawHeatWorld==='function')drawHeatWorld();
 if(!choir&&attends(0,3,55,55)){
 box(refuge.x-1.6,0,refuge.z+.5,.25,2.75,2.9,['#515060','#3f465d','#6d6777']);
 box(refuge.x+1.6,0,refuge.z+.5,.25,2.75,2.9,['#515060','#3f465d','#6d6777']);
 box(refuge.x,2.55,refuge.z+.5,3.48,.28,2.9,['#55566b','#47475c','#69667a']);
 lantern(refuge.x,0,refuge.z,1.22,checkpoint);
 if(gateOpen&&chapter<0&&attends(arena.x,arena.y,arena.z,arena.r,43)){
  const steel=['#534a46','#37363a','#74645b'];
  for(const side of [-1,1]){
   const x=side*7.45;
   for(const z of [69.0,78.2]){
    tower(x,0,z,1.05,4.7,['#62514b','#443f42','#564844'],13,1.07);
    for(const y of [.35,1.95,4.45])tower(x,y,z,1.13,.13,steel,13,1.03);
    lantern(x,4.63,z,.79,ward);
    const tint=ward?'#8fdfb8':'#f2835e';
    mesh(x,3.8,z-1.08,.41,.13,.09,[tint,'#844938'],0,12);
   }
   branch([x,3.35,69],[x,3.35,78.2],.24,.24,'#686056',11);
   box(x,0,73.3,.24,.1,10.8,steel);
  }
  marker(0,6.42,79.8,5.25,.42,ward?'SLUICE ACCESS OPEN':'PRESSURE TEST CHAMBER',ward?'#acdcb6':'#f9a479');
  for(let i=0;i<20;i++){
   const a=i/20*TAU,x=arena.x+Math.cos(a)*arena.r,z=arena.z+Math.sin(a)*arena.r;
   disk(x,bottomAt(x,z)+.025,z,.18,.18,ward?'#8aab8559':'#aa605480',8);
  }
  const boss=enemies[3];
  if(boss.pattern==='pulse'&&boss.wind>0)drawPressureRing(boss.x,boss.y,boss.z,1.3+(1.16-boss.wind)*1.8,true);
  for(const wave of waves)drawPressureRing(wave.x,wave.y,wave.z,wave.radius,false);
 }
 const gateY=2.7,gateZ=exit.z,open=ward;
 const frameSteel=['#5f554d','#403b37','#8d6653'], warning=['#b0784e','#75513d','#ce8e60'];
 for(const x of [-2.32,2.32]){
  box(x,gateY-.46,gateZ,.56,3.83,.77,frameSteel);
  for(let j=0;j<4;j++)box(x,gateY+j*.75,gateZ-.42,.55,.084,.085,warning);
  lantern(x,gateY+3.22,gateZ-.34,.59,open);
 }
 box(0,gateY+3.16,gateZ,5.25,.62,.94,frameSteel);
 marker(0,gateY+3.49,gateZ-.49,3.9,.38,open?'PRESSURE EQUALIZED':'EVACUATION SLUICE',open?'#a2e3bf':'#f18d68');
 box(0,gateY-.33,gateZ,4.35,.24,.68,frameSteel);
 if(open){
  polygon([[-1.95,gateY-.07,gateZ],[1.95,gateY-.07,gateZ],[1.95,gateY+3.13,gateZ],[-1.95,gateY+3.13,gateZ]],'#477c6959');
  for(let i=0;i<10;i++){
   const phase=(time*.7+i/10)%1;
   solid(Math.sin(i*13+time)*1.7,gateY+.22+phase*2.7,gateZ-.07,.055,.055,.078,['#bee4c7'],4);
  }
 }else{
  box(0,gateY-.07,gateZ,3.99,3.21,.35,['#30302f','#3e3634','#765645']);
  for(let j=-4;j<=4;j++)box(j*.419,gateY+.13,gateZ-.21,.06,2.8,.11,frameSteel);
 }
 }
 if(!choir)drawConvoy();
 drawingHero=true;drawPlayer();
 if(tutorialActive){}else if(moteHere())drawMote();else drawMoteNook();drawFriends();drawingHero=false;
 for(const dot of particles)solid(dot.x,dot.y,dot.z,.09,.09,.09,[dot.color],4);
 if(renderer){
  renderer.draw();ctx=overlay2d;ctx.clearRect(0,0,width,height);
 }

 const raster=!renderer&&littleEndian&&height<=leftEdge.length&&typeof ImageData!=='undefined';
 if(!raster)faces.sort((a,b)=>b.z-a.z);
 if(raster){
  const image=ctx.getImageData(0,0,width,height);
  const layers=[];
  for(const f of faces)if(!f.oval&&!f.bubble&&((f.ink??packPaint(f.color))>>>24)!==255)layers.push(f);
  layers.sort((a,b)=>b.z-a.z);
  scanFaces(image,faces,width,height,layers);
  lightSeabed(image,depthField,width,height,above);
  ctx.putImageData(image,0,0);
 }
 for(const {points,color,caption,bubble,radius,oval,u,v,hero} of faces){
  if(oval){
   if(raster&&depthField[(points[1]|0)*width+(points[0]|0)]>1/(points[2]-.25))continue;
   ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(points[0],points[1],u,v,0,0,TAU);ctx.fill();continue}
  if(bubble){
   ctx.strokeStyle=color;ctx.lineWidth=.85;ctx.beginPath();ctx.arc(points[0],points[1],radius,0,TAU);ctx.stroke();
   ctx.fillStyle=color;ctx.fillRect(points[0]-radius*.45,points[1]-radius*.62,1.6,1.4);continue;
  }
  if(!renderer&&!raster){
   ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
   ctx.closePath();ctx.fillStyle=color;ctx.fill();
   if(hero&&(color.length===7||color.startsWith("rgb("))){ctx.strokeStyle=color;ctx.lineWidth=.8;ctx.stroke()}
  }
  if(caption&&points.length===4){
   const [a,b,,d]=points, w=Math.hypot(b[0]-a[0],b[1]-a[1]), h=Math.hypot(d[0]-a[0],d[1]-a[1]);
   if(w>41&&h>6){
    ctx.save();ctx.transform((b[0]-a[0])/w,(b[1]-a[1])/w,(d[0]-a[0])/h,(d[1]-a[1])/h,a[0],a[1]);
    ctx.font='900 '+h*.68+'px "Cormorant Garamond",Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle=caption.color;ctx.fillText(caption.text,w*.5,h*.52,w*.91);ctx.restore();
   }
  }
 }
 faces.length=0;
 for(const [x,y,z] of lampHalos){
  if(raster&&depthField[(y|0)*width+(x|0)]>1/(z-.42))continue;
  const r=focal*1.55/z,g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fff6bcec');g.addColorStop(.14,'#ffb35e98');g.addColorStop(.42,'#ff922f38');g.addColorStop(1,'#ff862400');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
 }
 lampHalos.length=0;
 if(moteGlow&&(!renderer||!renderer.postActive)){
  const {sx,sy,size}=moteGlow;
  const glow=ctx.createRadialGradient(sx,sy,0,sx,sy,size);
  glow.addColorStop(0,moteGlow.accent+'99');glow.addColorStop(.36,moteGlow.accent+'33');glow.addColorStop(1,'#98ffee00');
  ctx.fillStyle=glow;ctx.fillRect(sx-size,sy-size,size*2,size*2);
 }
 drawWaterline();

 const inAnnex=annexes.find(a=>within(p.x,p.z,a));
 if(inAnnex&&!above){
  const water=ctx.createLinearGradient(0,0,0,height);
  water.addColorStop(0,inAnnex.kind==='intake'?'#34545b3a':'#324f4a32');
  water.addColorStop(.63,'#243f4400');water.addColorStop(1,'#0e24243c');
  ctx.fillStyle=water;ctx.fillRect(0,0,width,height);
 }
 if(!above&&!renderer){
  drawShafts();
  const veil=ctx.createLinearGradient(0,0,0,height);
  veil.addColorStop(0,'#31a6e338');
  veil.addColorStop(.52,'#0d81b012');
  veil.addColorStop(1,'#06416c24');
  ctx.fillStyle=veil;ctx.fillRect(0,0,width,height);
 }
 if(!renderer){const vignette=ctx.createRadialGradient(width*.5,height*.55,Math.min(width,height)*.23,width*.5,height*.52,Math.hypot(width,height)*.53);
 vignette.addColorStop(0,'#080a0c00');vignette.addColorStop(1,'#041a354d');
 ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height)}
 // The overlay canvas is as dense as the WebGL buffer (2x on Retina). Its text, bars and margins are laid out in
 // CSS pixels, so draw them in that space (enterUiSpace scales the context and the projection to match).
 const uiSpace=enterUiSpace();
 try{
 if(mode==='play'){
  reserveHud(0,0,width,height*.102);
  drawEnemyBars();drawTargetFeedback();drawXP();if(typeof drawFeelOverlay==='function')drawFeelOverlay();
  if(typeof echoPing!=='undefined')echoPing.labels();
  else if(pulse){
   for(const e of pulse.echoes.filter(activeEcho).slice(0,5)){
    if(pulse.age*32>=e.distance)label(e.item.x,e.item.y+.85,e.item.z,e.name.toUpperCase());
   }
  }
  if(!dolphinJoined&&near(dolphin,preferences.quiet?4:8))label(dolphin.x,dolphin.y+.66,dolphin.z,'Sill · Dolphin');
  for(const city of nearbyCities)if(near(city,46))label(city.x,city.y+8,city.z,city.name);
  localCitySites((city,a)=>{if(near(a,14))label(a.x,a.y+1.2,a.z,a.label);});
  for(const t of tideWitches)if(near(t,13))label(t.x,t.y+.9,t.z,t.name+' · Tide witch');
  for(const npc of npcSites)if(near(npc,preferences.quiet?3:8))label(npc.x,npc.y+(objective?.name===npc.name?.83:1.12),npc.z,npc.name);
  if(escort&&near(escort,20))label(escort.x,escort.y+.8,escort.z,escort.waiting?'Holding position':'Civilians');
  if(chapter>=0&&!escort&&progress[chapter].briefed&&!progress[chapter].rescued){
   const b=chapters[chapter].rescue;
   if(attends(b.x,b.y,b.z,.9,34))label(b.x,b.y+1.4,b.z,'SOS');
  }
  for(let i=0;i<annexes.length;i++){
   const a=annexes[i],step=annexProgress[i].step;
   if(a.chapter>unlockedSector()||step>=3)continue;
   const item=step===0?a.entry:a.tasks[step-1];
   if(attends(item.x,item.y,item.z,1,25))label(item.x,item.y+1.1,item.z,step===0?a.short:'◆ '+a.short);
  }
  if(!choir)for(const b of watch)if(b.i<=unlockedSector()+1&&near(b,preferences.quiet?5:21)&&!(route==='watch'&&b===nextLight()))label(b.x,b.y+1.5,b.z,(route==='watch'&&b===nextLight()?'◆ ':'')+b.name);
  if(!choir&&objective&&!objective.freeSwim&&route!=='watch'&&attends(objective.x,objective.y,objective.z,.25,47))label(objective.x,objective.y+1.18,objective.z,'◆');
  drawCompass();drawMarkers();if(typeof drawThreats==='function')drawThreats();
  const boss=choir?null:chapter<0?enemies[3]:bossFor(chapters[chapter]);
  if(boss?.hp&&near(boss,18)){
   const barW=Math.min(315,width*.5);
   ctx.fillStyle='#160d12d9';ctx.fillRect((width-barW)/2,height*.13,barW,9);
   const bx=(width-barW)/2,by=height*.13;
   ctx.fillStyle=underGuard(boss)?'#75d8df':boss.hp<=boss.maxHp*.5?'#eb874e':'#c85248';
   ctx.fillRect(bx,by,barW*boss.hp/boss.maxHp,9);
   ctx.fillStyle='#191920';ctx.fillRect(bx+barW*(chapter<0?.65:.5)-1,by,2,9);
   if(boss.wind>0){
    ctx.fillStyle='#ffe0a6';ctx.fillRect(bx,by+10,barW*(1-boss.wind/windDuration(boss)),2);
   }
   ctx.font='700 13px "Cormorant Garamond",Georgia,serif';ctx.fillStyle='#f0c2ae';ctx.textAlign='center';
   ctx.fillText(localize(chapter<0?'Floodway Warden':chapters[chapter].boss),width/2,height*.13-9);
  }
 }
 }finally{leaveUiSpace(uiSpace)}

}

// ---- First five minutes: opening cinematic, impact feel, coach hints ------------------------------------
// Settings → "Reduce camera motion and hit flashes" (preferences.motion) removes the camera sweep, hit-stop,
// screen punch and pulses; the title card then only fades.
const cinema={cue:false,on:false,age:0,dur:6.6,skip:false,still:false,dir:1,yaw:0,pitch:0,arm:0,applied:false};
const feel={stop:0,punch:0,hurt:0,gain:0,sync:false,health:0,pearls:0,level:1,dashing:false,pulse:0,applied:''};
const coach={done:new Set(),until:0,gap:0,shown:'',moved:0};
function beginVoyageCinema(){
 const reduced=!!preferences.motion||!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
 Object.assign(cinema,{on:true,age:0,dur:reduced?3.6:6.6,skip:false,still:reduced,dir:worldSeed&1?1:-1,yaw:0,pitch:0,arm:0,applied:false});
 uiText(byId('cinemaKicker'),'The Lowmarket · Under lockdown');
 uiText(byId('cinemaTitle'),'Lowmarket');
 uiText(byId('cinemaLine'),'The ferries have stopped. The air lines still hum. Follow them.');
 uiText(byId('cinemaSkip'),'Press any key to begin');
 document.body.dataset.cinema=reduced?'still':'on';
 coach.gap=Infinity;
 cinema.cue=true;
}
function endCinema(quick){
 if(!cinema.on&&!document.body.dataset.cinema)return;
 if(cinema.applied){viewYaw-=cinema.yaw;viewPitch-=cinema.pitch;cinema.applied=false;}
 cinema.on=false;cinema.yaw=cinema.pitch=cinema.arm=0;
 if(quick&&document.body.dataset.cinema){
  document.body.dataset.cinema='out';
 }else delete document.body.dataset.cinema;
 coach.gap=time+(quick?.8:1.6);
}
// Weight of the sweep (1 at the start, 0 when control is handed over). Called once per update.
function advanceCinema(dt,wantsControl){
 if(!cinema.on)return 0;
 if(wantsControl)cinema.skip=true;
 if(cinema.cue&&cinema.age>.35&&!cinema.skip){
  cinema.cue=false;playFoley('titleSwell',p,.8,80);
  if(typeof musicStinger==='function')musicStinger('discovery');
 }
 cinema.age+=dt*(cinema.skip?4.5:1);
 if(cinema.age>=cinema.dur){endCinema(cinema.skip);return 0;}
 if(cinema.still)return 0;
 const s=Math.min(1,cinema.age/cinema.dur);
 return 1-s*s*(3-2*s);
}
['keydown','pointerdown'].forEach(type=>window.addEventListener(type,event=>{
 if(cinema.on&&mode==='play'&&!(event.type==='keydown'&&(event.code==='Escape'||event.metaKey||event.ctrlKey)))cinema.skip=true;
},true));
function feelImpact(weight){
 if(preferences.motion)return;
 feel.stop=Math.max(feel.stop,.035+.05*weight);
 feel.punch=Math.max(feel.punch,.35+.65*weight);
}
function feelTick(elapsed){
 const calm=!!preferences.motion;
 if(feel.stop>0)feel.stop=Math.max(0,feel.stop-elapsed);
 feel.punch=Math.max(0,feel.punch-elapsed*5.5);
 feel.hurt=Math.max(0,feel.hurt-elapsed*1.6);
 feel.gain=Math.max(0,feel.gain-elapsed*2.4);
 if(typeof advanceFeelOverlay==='function')advanceFeelOverlay(elapsed);
 const lv=level();
 if(!feel.sync){feel.sync=true;feel.health=health;feel.pearls=pearls;feel.level=lv;feel.dashing=false;}
 else{
  if(health<feel.health){
   feel.hurt=1;feelImpact(.8);
   sprayBurst(p.x,p.y+.3,p.z,-p.dx,0,-p.dz,.9,'impact',false);
   bleedSelf(feel.health-health);
  }else if(health>feel.health||pearls>feel.pearls){feel.gain=Math.max(feel.gain,health>feel.health?1:.6);}
  if(lv>feel.level){
   feel.gain=1;playFoley('levelRing',p,.7,80);
   if(typeof showLevelBanner==='function')showLevelBanner(lv,lv-feel.level);
   const ring=byId('feelRing');ring.classList.remove('go');void ring.offsetWidth;ring.classList.add('go');
  }
  feel.health=health;feel.pearls=pearls;feel.level=lv;
 }
 const dashing=boost>0||dodge>0;
 if(dashing&&!feel.dashing){
  if(!calm)feel.punch=Math.max(feel.punch,boost>0?.5:.35);
  sprayBurst(p.x-p.dx*.9,p.y-p.dy*.9,p.z-p.dz*.9,-p.dx,-p.dy,-p.dz,boost>0?1.1:.8,'impact',false);
 }
 feel.dashing=dashing;
 // Low health keeps a quiet pulse at the edge of the screen.
 const low=vitality>1&&health<=Math.max(1,Math.round(vitality*.25))?(calm?.28:.2+.14*Math.sin(time*6.6)):0;
 const edge=Math.max(feel.hurt*(calm?.5:1),low);
 const sig=edge.toFixed(2)+'/'+(feel.gain*(calm?.5:1)).toFixed(2)+'/'+feel.punch.toFixed(3);
 if(sig!==feel.applied){
  feel.applied=sig;
  feelPaint(edge,feel.gain*(calm?.5:1),feel.punch>.01&&!calm?'scale('+(1+.018*feel.punch*feel.punch).toFixed(4)+')':'');
 }
}
function feelPaint(edge,gain,transform){
 const box=byId('feel')?.style;
 box?.setProperty?.('--hurt',Number(edge).toFixed(3));box?.setProperty?.('--gain',Number(gain).toFixed(3));
 if(canvas?.style)canvas.style.transform=transform;
}
function feelReset(){
 feel.sync=false;feel.stop=feel.punch=feel.hurt=feel.gain=0;feel.applied='';
 if(typeof feelOverlayReset==='function')feelOverlayReset();
 feelPaint(0,0,'');
}
// Gentle, one-shot hints. They appear only in the opening stretch of a voyage and never over a toast or dialog.
function coachReset(){coach.done.clear();coach.until=0;coach.shown='';coach.moved=0;coach.gap=0;const el=byId('coach');if(el?.classList){el.classList.remove('show');el.hidden=true;}}
function coachSay(id,title,text,seconds=7){
 if(coach.done.has(id))return false;
 coach.done.add(id);coach.until=time+seconds;coach.gap=time+seconds+3;
 const el=byId('coach');el.hidden=false;
 el.replaceChildren();const head=document.createElement('b'),body=document.createElement('span');
 head.textContent=localize(title);body.textContent=[].concat(text).map(localize).join(' · ');el.append(head,body);
 requestAnimationFrame(()=>el.classList.add('show'));
 return true;
}
function coachTick(){
 const el=byId('coach');
 if(coach.until&&time>=coach.until){coach.until=0;el.classList.remove('show');}
 if(cinema.on||choir||time<coach.gap||coach.until||mode!=='play'||document.querySelector('dialog[open]')||dialog)return;
 if(xp>=30||chapter>=0)return;
 const touch=window.matchMedia&&matchMedia('(pointer:coarse)').matches;
 const foe=enemies.find(e=>e.hp&&e.sector<0&&(e.wind>0||e.alert>0||near(e,12)));
 if(!coach.done.has('goal')){
  const label=objective&&!objective.freeSwim?objective.label:'Explore the Lowmarket';
  coachSay('goal','First goal',[label,touch?'Drag the helm to swim':'W A S D swim','Space rises','C dives'].filter(t=>!(touch&&/^(Space|C) /.test(t))),9);
  return;
 }
 if(!coach.done.has('course')&&Math.hypot(p.x-spawn.x,p.z-spawn.z)>5)
  coachSay('course','Find your way',touch?['The gold marker at the top points to your goal']:['The gold marker at the top points to your goal','H turns you toward it'],7);
 else if(!coach.done.has('dash')&&Math.hypot(p.x-spawn.x,p.z-spawn.z)>12)
  coachSay('dash','Sprint and dodge',touch?['Use the dash buttons to sprint and dodge']:['Hold Shift to sprint while nothing is near','Shift dodges in a fight','Sprinting costs stamina'],7);
 else if(!coach.done.has('fight')&&foe)
  coachSay('fight','Something is hunting',touch?['Tap the tide button to strike']:['F fires a Tide shot, hold to charge','L locks onto a target','Shift dodges in a fight'],8);
}


// ---- Ability bar (v108) -------------------------------------------------------------------
// Under Sola's vitals: one slot per ability with its key, and whether it can be used right now.
// States: ready, cooling (sweep and seconds left), low (not enough stamina), active (in use).
const abilityUi={built:false,sig:'',slots:new Map()};
function abilityCost(cost){return Math.ceil(cost*(1-.07*gear(3)));}
function abilityList(){
 const tide=suit==='tide',list=[];
 const fireCost=abilityCost(suits[suit].cost*suitTrait('staminaCost'));
 list.push({id:'ping',key:'P',name:'Echo',cd:pingWait,max:5,cost:0});
 list.push({id:'fire',key:'F',name:suits[suit].name,cd:attackCooldown,max:suitTrait('cooldown'),cost:fireCost,
  tip:suitTrait('charge')&&stamina>=abilityCost(chargedCost)?'Hold for a charged shot':''});
 // Dodge (Shift) and surge (R) keep their mechanics but are not shown on the HUD.
 if(typeof whipWait==='function')list.push({id:'whip',key:'T',name:'Whip',cd:whipWait(),max:whipTuning.cooldown,cost:abilityCost(whipTuning.cost)});
 if(ownedSuits().length>1)list.push({id:'suit',key:'Q',name:'Suit',cd:0,max:1,cost:0,sub:suits[suit].name});
 return list;
}
function abilityTick(){
 const bar=byId('abilityBar');if(!bar)return;
 const show=mode==='play'&&!choir&&!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
 if(bar.hidden===show)bar.hidden=!show;
 if(!show)return;
 const list=abilityList();
 const shape=list.map(a=>a.id).join();
 if(abilityUi.sig!==shape){
  abilityUi.sig=shape;abilityUi.slots.clear();bar.replaceChildren();
  for(const a of list){
   const slot=document.createElement('span');slot.className='ab';slot.dataset.id=a.id;
   const key=document.createElement('kbd'),name=document.createElement('b'),note=document.createElement('em');
   key.textContent=a.key;slot.append(key,name,note);bar.append(slot);
   abilityUi.slots.set(a.id,{slot,name,note,state:'',text:'',label:''});
  }
 }
 for(const a of list){
  const s=abilityUi.slots.get(a.id);if(!s)continue;
  let state='ready';
  if(a.active)state='active';
  else if(a.cd>0)state='cooling';
  else if(a.cost&&stamina<a.cost)state='low';
  const label=localize(a.name),note=state==='cooling'&&a.cd>0?(a.cd>=1?Math.ceil(a.cd)+' s':'·'):state==='low'?'':'';
  if(s.label!==label||s.name.textContent!==label){s.label=label;s.name.textContent=label;}
  if(s.note.textContent!==note)s.note.textContent=note;
  if(s.state!==state){
   s.state=state;s.slot.dataset.state=state;
   s.slot.title=a.name+(a.cost?' · '+a.cost+' stamina':'')+(state==='low'?' · '+localize('Not enough stamina'):state==='ready'?' · '+localize('Ready'):'')+(a.tip&&state==='ready'?' · '+localize(a.tip):'');
  }
  s.slot.style.setProperty('--p',state==='cooling'&&a.max>0?Math.min(1,a.cd/a.max).toFixed(3):'0');
 }
}
