'use strict';
// HUD instruments: heading tape (compass directions) and in-world beacon markers.
// Heading convention matches the game: yaw 0 faces +z ("north"), +x is east, yaw grows clockwise.
// Everything here is read at call time, so the file may load anywhere after session.js.

// ---- Heading tape -----------------------------------------------------------------------------------
const tapeScale=2.4,tapeSpan=[-180,540];           // pixels per degree, degrees the track covers
const compassNames={en:['N','NE','E','SE','S','SW','W','NW'],de:['N','NO','O','SO','S','SW','W','NW']};
function headingDeg(yaw){return ((yaw*180/Math.PI)%360+360)%360;}
function compassIndex(deg){return Math.round((((deg%360)+360)%360)/45)%8;}
function compassLabel(deg,lang){
 return compassNames[(lang||(typeof preferences!=='undefined'?preferences.language:'en'))==='de'?'de':'en'][compassIndex(deg)];
}
// Signed shortest angle from `from` to `to` in degrees, in (-180, 180].
function headingDelta(from,to){
 let d=((to-from)%360+360)%360;
 return d>180?d-360:d;
}
// translateX of the scrolling track so that `heading` sits under the centre of a tape `width` px wide.
function tapeOffset(heading,width,scale=tapeScale){
 return Math.round((width/2-(heading-tapeSpan[0])*scale)*100)/100;
}
// Pixel position (relative to the tape centre) of a bearing, clamped to the tape edges.
function tapeMarkX(bearing,heading,width,scale=tapeScale,inset=9){
 const half=width/2-inset,x=headingDelta(heading,bearing)*scale;
 return Math.max(-half,Math.min(half,x));
}
function tapeMarkEdge(bearing,heading,width,scale=tapeScale,inset=9){
 const x=headingDelta(heading,bearing)*scale,half=width/2-inset;
 return x>half?1:x<-half?-1:0;
}
function tapeHtml(lang){
 const names=compassNames[lang==='de'?'de':'en'];let out='';
 for(let d=tapeSpan[0];d<=tapeSpan[1];d+=5){
  const n=((d%360)+360)%360,left=((d-tapeSpan[0])*tapeScale).toFixed(1);
  if(n%45===0)out+='<i class="t card'+(n%90===0?' major':'')+'" style="left:'+left+'px"><b>'+names[n/45]+'</b></i>';
  else if(n%30===0)out+='<i class="t num" style="left:'+left+'px"><b>'+n+'</b></i>';
  else out+='<i class="t'+(n%15===0?' mid':'')+'" style="left:'+left+'px"></i>';
 }
 return out;
}
const tapeState={lang:'',width:0};
function updateHeadingTape(){
 const strip=byId('courseRibbon');if(!strip||strip.hidden)return;
 const lang=preferences.language==='de'?'de':'en',track=byId('tapeTrack'),tape=byId('headingTape');
 if(!track||!tape)return;
 if(tapeState.lang!==lang){tapeState.lang=lang;track.innerHTML=tapeHtml(lang);}
 const width=tape.clientWidth||320,heading=headingDeg(viewYaw);
 const shown=Math.round(heading)%360,text=String(shown).padStart(3,'0')+'°';
 const off=tapeOffset(heading,width);
 if(tapeState.off!==off){tapeState.off=off;track.style.transform='translateX('+off+'px)';}
 const head=byId('headingValue'),name=byId('headingName');
 if(head&&head.textContent!==text)head.textContent=text;
 const label=compassLabel(heading,lang);
 if(name&&name.textContent!==label)name.textContent=label;
 const diamond=byId('courseDiamond'),dist=byId('courseDistance');
 if(!objective||objective.freeSwim){
  if(!diamond.hidden)diamond.hidden=true;
  if(dist&&!dist.hidden)dist.hidden=true;
  return;
 }
 if(diamond.hidden)diamond.hidden=false;
 if(dist&&dist.hidden)dist.hidden=false;
 const dx=objective.x-p.x,dz=objective.z-p.z,dy=(objective.y??p.y)-p.y;
 const bearing=headingDeg(Math.atan2(dx,dz)),x=tapeMarkX(bearing,heading,width),edge=tapeMarkEdge(bearing,heading,width);
 const glyph=edge>0?'▶':edge<0?'◀':'◆';
 if(diamond.dataset.x!==String(x)){diamond.dataset.x=String(x);diamond.style.transform='translateX('+x+'px)';}
 if(diamond.textContent!==glyph)diamond.textContent=glyph;
 const range=Math.hypot(dx,dy,dz),msg=(range>28&&!choir?'H · ':'')+(dy>2?'↑ ':dy< -2?'↓ ':'')+Math.round(range*metersPerUnit)+' m';
 if(dist&&dist.textContent!==msg)dist.textContent=msg;
}
// Canvas text does not trigger webfont loads: ask for the Cormorant faces the overlay uses up front.
if(typeof document!=='undefined'&&document.fonts&&typeof document.fonts.load==='function'){
 for(const face of ['400 12px','600 12px','700 12px','italic 400 12px'])document.fonts.load(face+' "Cormorant Garamond"').catch(()=>{});
}
// Keep the survey panel clear of the left-hand cluster (vitals, abilities, rig, power-ups).
function layoutLeftRail(){
 const rail=byId('leftRail'),hud=byId('hud');
 if(!rail||!hud?.style||!rail.getBoundingClientRect)return;
 if(typeof time==='number'&&time-(tapeState.railAt??-1)<.3)return;
 tapeState.railAt=typeof time==='number'?time:0;
 const box=rail.getBoundingClientRect();
 if(!box||!(box.bottom>0))return;
 const end=Math.round(box.bottom+8)+'px';
 if(tapeState.rail!==end){tapeState.rail=end;hud.style.setProperty('--railEnd',end);}
}
function updateSprintTag(){
 const tag=byId('sprintTag');if(!tag)return;
 const on=typeof sprinting!=='undefined'&&!!sprinting&&mode==='play';
 if(tag.hidden===on)tag.hidden=!on;
}
function hudTick(){
 updateHeadingTape();updateSprintTag();layoutLeftRail();
}

// ---- World markers ----------------------------------------------------------------------------------
// addMarker({id,x,y,z,kind,label,ttl,item,priority}) -> marker. kinds: loot (gold), danger (red),
// objective (cyan), structure (white). Markers fade after `ttl` seconds (Infinity keeps them), vanish
// once the player is within `reach` units or the source `item` is collected. At most markerLimit at once.
const markers=[],markerLimit=6,markerLife=60,markerReach=3;
const markerKinds={
 loot:{color:'#ffd35c',priority:3,glyph:'◆'},
 objective:{color:'#6fe8ff',priority:4,glyph:'◆'},
 danger:{color:'#ff5a4c',priority:2,glyph:'▲'},
 structure:{color:'#f1f5f2',priority:1,glyph:'◇'}
};
function markerScore(m){
 const d=typeof p!=='undefined'?Math.hypot(m.x-p.x,(m.y??p.y)-p.y,m.z-p.z):0;
 return m.priority*1000-d;
}
function addMarker(spec){
 if(!spec||![spec.x,spec.y,spec.z].every(Number.isFinite))return null;
 const kind=markerKinds[spec.kind]?spec.kind:'structure';
 const stamp=typeof time==='number'?time:0;
 const found=spec.id!==undefined?markers.find(m=>m.id===spec.id):null;
 const data={id:spec.id??('m'+(++markerSerial)),x:spec.x,y:spec.y,z:spec.z,kind,label:String(spec.label??''),
  ttl:spec.ttl??markerLife,item:spec.item??null,record:spec.record,reach:spec.reach??markerReach,
  priority:spec.priority??markerKinds[kind].priority,born:stamp,age:0,seen:0,fade:spec.fade};
 if(found){Object.assign(found,data,{born:found.born,age:0});return found;}
 if(markers.length>=markerLimit){
  let worst=0;for(let i=1;i<markers.length;i++)if(markerScore(markers[i])<markerScore(markers[worst]))worst=i;
  if(markerScore(markers[worst])>markerScore(data))return null;
  markers.splice(worst,1);
 }
 markers.push(data);
 return data;
}
let markerSerial=0;
function removeMarker(id){
 const i=markers.findIndex(m=>m.id===id);
 if(i<0)return false;
 markers.splice(i,1);return true;
}
function clearMarkers(){markers.length=0;}
function markerDone(m){
 if(m.item&&typeof activeEcho==='function'&&!activeEcho({item:m.item,name:m.label,record:m.record}))return true;
 if(m.reach>0&&typeof p!=='undefined'&&Math.hypot(m.x-p.x,(m.y??p.y)-p.y,m.z-p.z)<m.reach)return true;
 return false;
}
function advanceMarkers(dt){
 // The echo waypoint set from the journal stays pinned until reached.
 if(typeof echoFix!=='undefined'&&echoFix&&Number.isFinite(echoFix.x)){
  const old=markers.find(m=>m.id==='echoFix');
  if(!old||old.label!==echoFix.name||old.x!==echoFix.x||old.z!==echoFix.z)addMarker({id:'echoFix',x:echoFix.x,y:echoFix.y??p.y,z:echoFix.z,kind:'objective',label:echoFix.name,ttl:Infinity,priority:5});
 }else if(markers.some(m=>m.id==='echoFix'))removeMarker('echoFix');
 for(let i=markers.length-1;i>=0;i--){
  const m=markers[i];m.age+=dt;
  if(m.item&&(m.item.hp!==undefined||(typeof escort!=='undefined'&&m.item===escort))&&Number.isFinite(m.item.x)){m.x=m.item.x;m.y=m.item.y;m.z=m.item.z;}
  if(m.age>=m.ttl||markerDone(m))markers.splice(i,1);
 }
}
// Which marker kind a sonar return deserves, or '' for none.
function echoMarkerKind(e){
 const item=e.item;
 if(!item)return '';
 if(item.hp!==undefined)return item.boss||item.elite||item.role?.elite?'danger':'';
 if(e.record!==undefined)return 'loot';
 if(e.name==='Supply crate'||e.name==='Glowstar'||e.name==='Lost pearls'||e.name==='Drifting recorder')return 'loot';
 if(typeof oceanFinds!=='undefined'&&oceanFinds.includes(item))return 'loot';
 if(e.name==='Civilian convoy'||e.name==='Civilian distress signal')return 'objective';
 return 'structure';
}
function markEcho(e){
 const kind=echoMarkerKind(e);
 if(!kind)return null;
 const at=e.fix??e.item;
 // A ping highlights only for echoTuning.highlight seconds (echo.js); the beacon dies with the rest of the highlight.
 const live=typeof echoPing!=='undefined',ttl=live?echoPing.left():undefined;
 const marker=addMarker({id:e.item.hp!==undefined?'foe/'+enemies.indexOf(e.item):e.item.id??(e.name+'@'+Math.round(at.x)+','+Math.round(at.z)),x:at.x,y:at.y,z:at.z,kind,label:e.name,item:e.item,record:e.record,
  ttl,fade:live?echoTuning.fade:undefined});
 if(marker&&live)echoPing.track(marker.id);
 return marker;
}
// DOM panels that sit on top of the overlay canvas (vitals, objective, quest badge, touch controls, Mote button, pack button).
// An edge arrow parked behind one of them cannot be seen, so markerScreen slides it along the border to free space.
// Rectangles are in CSS pixels, refreshed about three times a second, and padded by 6 px.
const hudBlock={at:-1e9,rects:[]};
const hudBlockSelector='#hud .leftcol,#hud .top .right,#hud .bottom>*,#hud #moteBtn,#hud #rigDial,#questBadge,.touch #helm,.touch .swim-actions';
function hudBlockers(){
 if(typeof document==='undefined'||typeof document.querySelectorAll!=='function')return hudBlock.rects;
 const now=typeof performance!=='undefined'?performance.now():0;
 if(now-hudBlock.at<300)return hudBlock.rects;
 hudBlock.at=now;hudBlock.rects=[];
 try{
  for(const el of document.querySelectorAll(hudBlockSelector)){
   if(typeof el.getBoundingClientRect!=='function')continue;
   const r=el.getBoundingClientRect();
   if(!(r.width>8&&r.height>8))continue;
   const st=getComputedStyle(el);
   if(st.display==='none'||st.visibility==='hidden'||+st.opacity<.2)continue;
   hudBlock.rects.push([r.left-6,r.top-6,r.right+6,r.bottom+6]);
  }
 }catch{hudBlock.rects=[]}
 return hudBlock.rects;
}
function hudHides(x,y,rects){
 for(const r of rects)if(x>r[0]&&x<r[2]&&y>r[1]&&y<r[3])return true;
 return false;
}
// The arrow (about 24 px) and its label (about 'reach' px) grow inward from the border point.
function hudFootprint(x,y,cx,reach){
 return x<cx?[x-14,y-12,x+16+reach,y+12]:[x-16-reach,y-12,x+14,y+12];
}
function hudClash(f,rects){
 for(const r of rects)if(f[0]<r[2]&&f[2]>r[0]&&f[1]<r[3]&&f[3]>r[1])return r;
 return null;
}
function avoidHud(pt,cx,cy,reach){
 const rects=hudBlockers();
 if(!rects.length)return pt;
 const mx=34,top=116,bottom=64,minY=top,maxY=height-bottom,minX=mx,maxX=width-mx;
 if(!hudClash(hudFootprint(pt.x,pt.y,cx,reach),rects))return pt;
 let best=null,bestD=1e9;
 const tryAt=(x,y)=>{
  x=Math.max(minX,Math.min(maxX,x));y=Math.max(minY,Math.min(maxY,y));
  if(hudClash(hudFootprint(x,y,cx,reach),rects))return;
  const d=Math.hypot(x-pt.x,y-pt.y);
  if(d<bestD){bestD=d;best={...pt,x,y}}
 };
 for(const r of rects){
  tryAt(pt.x,r[3]+12);tryAt(pt.x,r[1]-12);
  tryAt(pt.x<cx?r[2]+16:r[0]-16,pt.y);
 }
 // Slide along the border as a last resort.
 for(let y=minY;y<=maxY;y+=24){tryAt(pt.x,y)}
 for(let x=minX;x<=maxX;x+=24){tryAt(x,pt.y)}
 return best||pt;
}
function markerScreen(m,hideBehind){
 // Returns {x,y,on,angle,depth,dist}: screen position (clamped to the border when off screen).
 const [vx,vy,depth]=toView(m.x,m.y,m.z);
 const cx=width/2,cy=height*.49,dist=Math.hypot(m.x-p.x,m.y-p.y,m.z-p.z);
 if(depth>.3){
  const sx=cx+vx*focal/depth,sy=cy-vy*focal/depth;
  if(sx>=28&&sx<=width-28&&sy>=62&&sy<=height-48&&!(hideBehind&&hudHides(sx,sy,hudBlockers())))return {x:sx,y:sy,on:true,angle:0,depth,dist};
  const edge=clampToBorder(sx-cx,sy-cy,cx,cy);
  return {...avoidHud(edge,cx,cy,170),on:false,depth,dist};
 }
 // Behind the camera: the view-space offset flipped on the vertical axis points the right way.
 const u=vx||0.001,v=-vy;
 return {...avoidHud(clampToBorder(u*1e4,v*1e4,cx,cy),cx,cy,170),on:false,depth,dist};
}
function clampToBorder(dx,dy,cx,cy){
 const mx=34,top=116,bottom=64,hx=cx-mx,hy=Math.min(cy-top,height-cy-bottom);
 const k=Math.max(Math.abs(dx)/hx,Math.abs(dy)/hy,1e-6);
 return {x:cx+dx/k,y:cy+dy/k,angle:Math.atan2(dy,dx)};
}
function markerText(m,dist){
 return localize(m.label)+' · '+Math.round(dist*metersPerUnit)+' m';
}
function drawMarkers(){
 if(!markers.length||typeof ctx==='undefined'||cinema.on)return;
 const still=!!preferences.motion,high=!!preferences.contrast,t=typeof time==='number'?time:0;
 for(const m of markers){
  const info=markerKinds[m.kind],s=markerScreen(m,true);
  const fadeIn=Math.min(1,m.age/.5),fadeOut=Number.isFinite(m.ttl)?Math.min(1,Math.max(0,(m.ttl-m.age)/(m.fade||6))):1;
  // Faint when the line of sight is blocked: the beacon is still drawn through terrain.
  if(m.losAt===undefined||t-m.losAt>.4){m.losAt=t;m.los=!(typeof clearWater==='function')||s.dist>40||clearWater(p,m,Math.max(.4,s.dist));}
  let alpha=fadeIn*fadeOut*(m.los?1:.58);
  if(alpha<=.01)continue;
  const pulse=still?.5:.5+.5*Math.sin(t*3.2+m.x);
  ctx.save();ctx.globalAlpha=alpha;
  const color=info.color;
  if(s.on){
   // Light shaft: a soft vertical pillar rising from the thing.
   const top=toView(m.x,m.y+34,m.z);
   if(top[2]>.3){
    const ty=height*.49-top[1]*focal/top[2],w=Math.max(3,Math.min(26,1.1*focal/s.depth)),y0=Math.max(-40,ty);
    const g=ctx.createLinearGradient(0,s.y,0,y0);
    g.addColorStop(0,color+(high?'cc':'88'));g.addColorStop(.6,color+'33');g.addColorStop(1,color+'00');
    ctx.globalCompositeOperation='lighter';ctx.fillStyle=g;
    ctx.fillRect(s.x-w/2,Math.min(y0,s.y),w,Math.abs(s.y-y0));
    ctx.globalCompositeOperation='source-over';
   }
   // Pulsing ring and diamond.
   const r=Math.max(8,Math.min(15,9+120/s.depth)),ring=r+4+7*pulse;
   ctx.strokeStyle=color;ctx.lineWidth=2;ctx.globalAlpha=alpha*(.75-.45*pulse);
   ctx.beginPath();ctx.arc(s.x,s.y,ring,0,TAU);ctx.stroke();
   ctx.globalAlpha=alpha;ctx.shadowColor='#00131c';ctx.shadowBlur=5;
   ctx.translate(s.x,s.y);ctx.rotate(Math.PI/4);ctx.fillStyle='#04141dd8';ctx.fillRect(-r*.62,-r*.62,r*1.24,r*1.24);
   ctx.strokeRect(-r*.62,-r*.62,r*1.24,r*1.24);ctx.rotate(-Math.PI/4);
   ctx.shadowBlur=0;ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,r*.2,0,TAU);ctx.fill();
   const text=markerText(m,s.dist);
   ctx.font='700 '+Math.max(11,Math.min(14,height*.019))+'px "Cormorant Garamond",Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';
   const w=ctx.measureText(text).width;
   ctx.fillStyle='#071b28d9';ctx.fillRect(-w/2-7,r+8,w+14,19);
   ctx.fillStyle=color;ctx.fillText(text,0,r+18);
  }else{
   ctx.translate(s.x,s.y);ctx.rotate(s.angle);
   ctx.shadowColor='#00131c';ctx.shadowBlur=5;ctx.fillStyle=color;ctx.globalAlpha=alpha*(.7+.3*pulse);
   ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-7,-9);ctx.lineTo(-3,0);ctx.lineTo(-7,9);ctx.closePath();ctx.fill();
   ctx.rotate(-s.angle);ctx.shadowBlur=0;
   const text=markerText(m,s.dist);
   ctx.font='700 12px "Cormorant Garamond",Georgia,serif';ctx.textBaseline='middle';
   const w=ctx.measureText(text).width,left=s.x<width/2,ox=left?16:-16;
   ctx.globalAlpha=alpha;ctx.textAlign=left?'left':'right';
   ctx.fillStyle='#071b28d9';ctx.fillRect(left?ox-5:ox-w-5,-10,w+10,20);
   ctx.fillStyle=color;ctx.fillText(text,ox,0);
  }
  ctx.restore();
 }
}
