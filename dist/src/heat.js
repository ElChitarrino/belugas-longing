'use strict';
// Heat hazard (round 2): lava rocks, volcanic vents and stateless "caldera" seamounts burn a swimmer who is
// not wearing the Thermal rig. A heat meter (HUD, under stamina) fills in heat and cools quickly in clear
// water; when full it costs a heart every ~6 s (scaled by difficulty). The Thermal rig absorbs 85% of it and
// ignores lava blobs and bombs. This file also owns the Thermal forge recipe, its quest badge and the two
// small HUD meters (heat, Volt charge). Everything here is a pure function of (worldSeed, position, time):
// calderas use their own oh() salts (1850+), never the oceanChunk RNG stream, so seeded content is unchanged.
const calderaCell=192,calderaCells=new Map();
let heatMeter=0,heatNow=0,heatBurn=1.2,heatWarnAt=-99,heatSeen=false,lavaHitAt=-99,calderaSeed=null,heatUi=null,heatHudSig='';
const bombHit=new Set(),bombTmp={},blobTmp={};
const thermalCost=[4,0,1];            // brass, opal, sunstone
const rockTones=['#352826','#4a352e','#201816'],rockTonesHigh=['#2b2522','#3e332d','#1c1816'];
function resetHeat(){
 heatMeter=0;heatNow=0;heatBurn=1.2;heatWarnAt=-99;heatSeen=false;lavaHitAt=-99;bombHit.clear();
 if(typeof clearQuestBadge==='function')clearQuestBadge('forge-thermal');
}
function heatSmooth(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function lavaImmune(){return suit==='thermal'}
// ---------- calderas ----------
function calderaCellSite(gx,gz){
 if(calderaSeed!==worldSeed){calderaSeed=worldSeed;calderaCells.clear();}
 const key=gx+','+gz;
 let c=calderaCells.get(key);
 if(c!==undefined)return c;
 if(calderaCells.size>700)calderaCells.clear();
 c=null;
 if(oh(gx,gz,1850)<.55){
  for(let a=0;a<8&&!c;a++){
   const x=(gx+.12+oh(gx,gz,1851+a*2)*.76)*calderaCell,z=(gz+.12+oh(gx,gz,1852+a*2)*.76)*calderaCell;
   if(offshore(x,z)<55||oceanZone(x,z)!==4)continue;
   if(typeof cityLotAt==='function'&&cityLotAt(x,z,38))continue;
   const y=bottomAt(x,z);
   if(y>seaLevel-45)continue;
   const r=20+oh(gx,gz,1870)*10,h=13+oh(gx,gz,1871)*7;
   c={id:'caldera/'+gx+','+gz,x,z,y,r,h,top:y+h,period:11+oh(gx,gz,1872)*6,phase:oh(gx,gz,1873)*20,seed:Math.floor(oh(gx,gz,1874)*65535),n:-1};
  }
 }
 calderaCells.set(key,c);return c;
}
const calderaList=[];
function calderasNear(x,z,range){
 calderaList.length=0;
 const gx0=Math.floor((x-range)/calderaCell),gx1=Math.floor((x+range)/calderaCell),gz0=Math.floor((z-range)/calderaCell),gz1=Math.floor((z+range)/calderaCell);
 for(let gx=gx0;gx<=gx1;gx++)for(let gz=gz0;gz<=gz1;gz++){
  const c=calderaCellSite(gx,gz);
  if(c&&Math.hypot(c.x-x,c.z-z)<range+c.r)calderaList.push(c);
 }
 return calderaList;
}
// Position in the eruption cycle: u seconds since the last eruption began.
function calderaClock(c,tm=time){const t=tm+c.phase,n=Math.floor(t/c.period);return {n,u:t-n*c.period};}
function calderaErupting(c,tm=time){return calderaClock(c,tm).u<3.5;}
function calderaTelegraph(c,tm=time){const k=calderaClock(c,tm);return Math.max(0,1-(c.period-k.u)/2.4);}
// One lava bomb of eruption n (k = 0..count-1) at u seconds into the cycle. Pure; returns null when not in flight.
function calderaBombCount(c,n){return 3+Math.floor(oh(c.seed,n,1863)*3)}
function calderaBomb(c,n,k,u,o={}){
 const id=n*8+k,T=2.3+oh(c.seed,id,1862)*.9,a=u-k*.22;
 if(a<0||a>T+.6)return null;
 const ang=oh(c.seed,id,1860)*TAU,dist=10+oh(c.seed,id,1861)*30;
 const lx=c.x+Math.cos(ang)*dist,lz=c.z+Math.sin(ang)*dist,ly=bottomAt(lx,lz)+.4;
 const s=Math.min(1,a/T),H=9+dist*.22;
 o.x=c.x+(lx-c.x)*s;o.z=c.z+(lz-c.z)*s;o.y=c.top+(ly-c.top)*s+4*H*s*(1-s);
 o.s=s;o.landed=a>=T;o.age=a;o.T=T;o.lx=lx;o.ly=ly;o.lz=lz;o.key=c.id+'/'+id;o.dist=dist;
 return o;
}
// Solids so the seamount blocks swimmers and foes (called from seedEcology; the caldera belongs to the chunk that holds its centre).
function calderaSolids(chunk,cx,cz){
 const x0=cx*chunkSize,z0=cz*chunkSize;
 for(const c of calderasNear(x0+chunkSize/2,z0+chunkSize/2,chunkSize)){
  if(c.x<x0||c.x>=x0+chunkSize||c.z<z0||c.z>=z0+chunkSize)continue;
  chunk.solids.push({x:c.x,y:c.y+c.h*.3,z:c.z,rx:c.r*.98,ry:c.h*.42,rz:c.r*.98},
   {x:c.x,y:c.y+c.h*.62,z:c.z,rx:c.r*.62,ry:c.h*.38,rz:c.r*.62},
   {x:c.x,y:c.y+c.h*.92,z:c.z,rx:c.r*.3,ry:c.h*.2,rz:c.r*.3});
 }
}
// ---------- heat field ----------
// 0..1 at a point. Sources: calderas (broad), lava rocks, vent chimneys, plus a faint warmth over the Ember vents floor.
function heatAt(x,y,z){
 if(choir||offshore(x,z)<8)return 0;
 let h=0;
 for(const c of calderasNear(x,z,60)){
  const d=Math.hypot(x-c.x,z-c.z);
  const side=1-heatSmooth(c.r*.55,c.r*1.45,d),up=1-heatSmooth(c.top-2,c.top+26,y);
  h=Math.max(h,side*up);
  if(d<10&&y>c.top-2)h=Math.max(h,(1-d/10)*(1-heatSmooth(c.top+20,c.top+46,y))*(calderaErupting(c)?1:.7));
 }
 if(typeof lxCellInfo==='function'){
  const cx=Math.floor(x/lxCell),cz=Math.floor(z/lxCell);
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gz=cz-1;gz<=cz+1;gz++){
   for(const rk of lxCellInfo(gx,gz).lavas){
    const d=Math.hypot(x-rk.x,y-rk.top,z-rk.z);
    if(d<9)h=Math.max(h,(1-heatSmooth(2.2,9,d))*.95);
   }
  }
 }
 for(const c of oceanChunks.values())for(const st of c.structs||[]){
  if(st.k!=='vent'||Math.abs(st.x-x)>8||Math.abs(st.z-z)>8)continue;
  const d=Math.hypot(x-st.x,y-(st.y+(st.h||3)),z-st.z);
  if(d<7.5)h=Math.max(h,(1-heatSmooth(2,7.5,d))*.8);
 }
 if(h<.12&&oceanZone(x,z)===4&&y<bottomAt(x,z)+7)h=.12;
 return h;
}
// ---------- per frame ----------
function heatUiBuild(){
 if(heatUi||typeof document==='undefined')return heatUi;
 const make=(tag,id,text)=>{const el=document.createElement(tag);el.id=id;if(text!==undefined)el.textContent=text;return el;};
 const anchor=document.getElementById('vigor'),rail=document.getElementById('rigDial');
 const label=make('div','heatLabel'),name=make('span','heatName','Heat'),value=make('span','heatValue'),bar=make('div','heatBar'),fill=document.createElement('i');
 label.className='health-label';label.hidden=true;bar.hidden=true;
 bar.setAttribute?.('role','progressbar');bar.setAttribute?.('aria-label','Heat');
 label.append?.(name,value);bar.append?.(fill);
 if(anchor&&typeof anchor.after==='function')anchor.after(label,bar);
 const meter=make('div','voltMeter'),vname=make('span','voltName','Static charge'),vbar=make('div','voltBar'),vfill=document.createElement('i');
 meter.hidden=true;vbar.append?.(vfill);meter.append?.(vname,vbar);
 if(rail&&typeof rail.after==='function')rail.after(meter);
 return heatUi={label,name,value,bar,fill,meter,vname,vbar,vfill};
}
function heatHudSync(){
 const ui=heatUiBuild();if(!ui)return;
 const play=mode==='play'&&!choir;
 const showHeat=play&&(heatMeter>.01||heatNow>.2&&heatResist()<1);
 const pct=Math.round(heatMeter*100),volt=play&&suit==='volt',vpct=Math.round(voltReserve*100);
 const sig=(showHeat?'h'+pct:'-')+(volt?'v'+vpct:'-')+preferences.language;
 if(sig===heatHudSig)return;
 heatHudSig=sig;
 ui.label.hidden=!showHeat;ui.bar.hidden=!showHeat;
 if(showHeat){
  uiText(ui.name,'Heat');ui.value.textContent=pct+'%';
  if(ui.fill.style)ui.fill.style.width=pct+'%';
  ui.bar.setAttribute?.('aria-valuenow',String(pct));
  if(ui.bar.dataset)ui.bar.dataset.hot=String(heatMeter>.7);
 }
 ui.meter.hidden=!volt;
 if(volt){
  uiText(ui.vname,'Static charge');
  if(ui.vfill.style)ui.vfill.style.width=vpct+'%';
  if(ui.meter.dataset)ui.meter.dataset.low=String(voltReserve<.2);
 }
}
function thermalBadge(){
 if(typeof setQuestBadge!=='function'||typeof forge==='undefined'||!forge)return;
 if(suitOwned('thermal')){if(typeof clearQuestBadge==='function')clearQuestBadge('forge-thermal');return;}
 const have=forge.stock;
 setQuestBadge({id:'forge-thermal',title:battleText('Forge Brass','Messing schmieden'),kind:'quest',priority:2,marker:false,
  detail:battleText('Craft the Thermal rig at the Tide forge · Brass '+Math.min(have[0],thermalCost[0])+'/'+thermalCost[0]+' · Sunstone '+Math.min(have[2],thermalCost[2])+'/'+thermalCost[2],
   'Fertige den Thermoanzug an der Gezeitenschmiede · Messing '+Math.min(have[0],thermalCost[0])+'/'+thermalCost[0]+' · Sonnenstein '+Math.min(have[2],thermalCost[2])+'/'+thermalCost[2])});
}
function tickHeat(dt){
 if(tutorialActive||choir){heatMeter=0;heatNow=0;heatHudSync();return;}
 const raw=heatAt(p.x,p.y,p.z),eff=raw*(1-heatResist());
 heatNow=raw;
 if(eff>.2)heatMeter=Math.min(1,heatMeter+(eff-.2)/.8*dt/4);
 else heatMeter=Math.max(0,heatMeter-dt*.4);
 if(heatMeter>=1){
  heatBurn-=dt;
  if(heatBurn<=0){
   heatBurn=6/Math.max(.5,difficulty().damage);
   damage('heat',1);sparks(p.x,p.y,p.z,'#ff8a3a',6);
  }
 }else heatBurn=Math.min(heatBurn+dt,1.2);
 if(raw>.35&&eff>.2&&time-heatWarnAt>14){
  heatWarnAt=time;
  if(!heatSeen){
   heatSeen=true;
   announce(battleText('Too hot · Molten rock burns. A heat-resistant Thermal rig would protect you: craft one at the Tide forge.','Zu heiß · Geschmolzenes Gestein verbrennt. Ein Thermoanzug schützt dich: Stelle ihn an der Gezeitenschmiede her.'),6);
   thermalBadge();
  }else announce(battleText('Too hot · Swim away from the lava','Zu heiß · Schwimm weg von der Lava'),2.4);
 }
 if(heatSeen&&(heatBadgeClock-=dt)<=0){heatBadgeClock=.8;thermalBadge();}
 if(raw>.2&&!lavaImmune())lavaDanger(dt);
 calderaTick();
 heatHudSync();
}
let heatBadgeClock=0;
// Lava blobs (rocks and vents) and caldera bombs hurt unless the Thermal rig is worn.
function lavaDanger(dt){
 if(!preferences.motion&&typeof lxCellInfo==='function'&&typeof lxLavaBlob==='function'&&time-lavaHitAt>1.2){
  const cx=Math.floor(p.x/lxCell),cz=Math.floor(p.z/lxCell);
  const test=rk=>{
   if(Math.hypot(p.x-rk.x,p.y-rk.top,p.z-rk.z)>10)return false;
   for(let k=0;k<4;k++){
    const b=lxLavaBlob(rk,time,k,blobTmp);
    if(b&&b.heat>.12&&Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z)<b.r+.6){lavaHitAt=time;return true;}
   }
   return false;
  };
  let hitNow=false;
  for(let gx=cx-1;gx<=cx+1&&!hitNow;gx++)for(let gz=cz-1;gz<=cz+1&&!hitNow;gz++)for(const rk of lxCellInfo(gx,gz).lavas)if(test(rk)){hitNow=true;break;}
  if(!hitNow)for(const c of oceanChunks.values()){
   for(const st of c.structs||[])if(st.k==='vent'&&Math.abs(st.x-p.x)<10&&Math.abs(st.z-p.z)<10&&test(lxVentRock(st))){hitNow=true;break;}
   if(hitNow)break;
  }
  if(hitNow){combatImpact(scaleHit(1));sparks(p.x,p.y,p.z,'#ff7a2a',8);}
 }
}
function calderaTick(){
 for(const c of calderasNear(p.x,p.z,90)){
  const k=calderaClock(c);
  if(c.n!==k.n){
   c.n=k.n;if(typeof vfx!=='undefined'&&k.u<2)vfx.play('eruption',c.x,c.top,c.z);
   if(typeof csBoom==='function'&&csBoom('eruption',{x:c.x,y:c.top,z:c.z}))void 0;else if(typeof playFoley==='function')playFoley('eruption',{x:c.x,y:c.top,z:c.z},.8,110);
  }
  if(k.u>4.5)continue;
  for(let b=0;b<calderaBombCount(c,k.n);b++){
   const bomb=calderaBomb(c,k.n,b,k.u,bombTmp);
   if(!bomb||bombHit.has(bomb.key))continue;
   const flight=Math.hypot(p.x-bomb.x,p.y-bomb.y,p.z-bomb.z)<1.25&&!bomb.landed;
   const splash=bomb.landed&&bomb.age<bomb.T+.45&&Math.hypot(p.x-bomb.lx,p.y-bomb.ly,p.z-bomb.lz)<2.7;
   if(!flight&&!splash)continue;
   if(bombHit.size>64)bombHit.clear();
   bombHit.add(bomb.key);
   sparks(bomb.x,bomb.y,bomb.z,'#ff8a3a',10);if(typeof csBoom==='function')csBoom('lava',bomb);
   if(!lavaImmune()&&!tutorialActive){
    if(combatImpact(scaleHit(2)))heatMeter=Math.min(1,heatMeter+.35);
    announce(battleText('Lava bomb','Lavabombe'),1.4);
   }
  }
 }
}
// ---------- drawing ----------
function drawCaldera(c,tm,fast){
 const d=Math.hypot(c.x-cam.x,c.z-cam.z);
 if(d>c.r+170||!attends(c.x,c.top,c.z,c.r+14,c.r+180))return;
 const clock=calderaClock(c,time),tele=calderaTelegraph(c,time),erupt=clock.u<3.5;
 const flick=preferences.motion?1:1+.08*Math.sin(time*5.3+c.seed)+.05*Math.sin(time*11.7+c.seed*1.7);
 const glow=(.75+.7*tele+(erupt?1.2*Math.exp(-clock.u*.7):0))*flick;
 const n=fast?8:14,seed=c.seed;
 // Body: a broad basalt foot, a steep shoulder and a ragged crown.
 mesh(c.x,c.y+c.h*.3,c.z,c.r*.98,c.h*.42,c.r*.98,rockTones,seed*.01,n,surface.stone);
 mesh(c.x,c.y+c.h*.62,c.z,c.r*.62,c.h*.38,c.r*.62,rockTonesHigh,seed*.02,n,surface.stone);
 const crown=crag(c.x,c.y+c.h*.74,c.z,c.r*.2,c.h*.3,rockTonesHigh,seed,fast,1.5,.7,3);
 // Crater: a molten lip and glowing pool.
 mesh(c.x,c.top-.3,c.z,c.r*.36,.55,c.r*.36,lxEmber,0,fast?8:12,surface.light);
 mesh(c.x,c.top+.05,c.z,c.r*.27*glow,.28,c.r*.27*glow,['#fff0b0','#ff8f3a'],0,fast?8:12,surface.light);
 // Lava veins running down the flanks.
 const veins=fast?4:8;
 for(let i=0;i<veins;i++){
  const a=i*TAU/veins+seed*.37,w=.7+.3*Math.sin(tm*3.1+i*1.9),mid=a+.22*Math.sin(i*2.7+seed);
  const p0=[c.x+Math.cos(a)*c.r*.26,c.top-.6,c.z+Math.sin(a)*c.r*.26];
  const p1=[c.x+Math.cos(mid)*c.r*.6,c.y+c.h*.52,c.z+Math.sin(mid)*c.r*.6];
  const p2=[c.x+Math.cos(a+.1)*c.r*.9,c.y+c.h*.14,c.z+Math.sin(a+.1)*c.r*.9];
  branch(p0,p1,.3*w*glow,.24*w,lxEmber[i%2],5,surface.light);
  branch(p1,p2,.24*w,.16*w,lxEmber[(i+1)%2],5,surface.light);
 }
 // Plume: sprites rising from the crater during an eruption, a thin smoke of bubbles otherwise.
 if(erupt&&!fast||erupt&&clock.u<2){
  const rise=Math.min(1,clock.u/1.6),count=fast?6:14;
  for(let i=0;i<count;i++){
   const f=(i+.5)/count,yy=c.top+f*34*rise,sway=Math.sin(i*2.1+tm*2)*c.r*.05*f;
   lxSprite(c.x+sway,yy,c.z-sway,2.6+f*3.5,'#ff9a3c',.28*(1-f*.7)*(1-clock.u/3.5),230);
  }
 }else if(!fast&&!preferences.motion){
  for(let q=0;q<3;q++){const u=(tm*.4+q/3+seed*.001)%1;bubble(c.x+Math.sin(u*7+q)*c.r*.1,c.top+u*8,c.z+Math.cos(u*5+q)*c.r*.1,.1+.2*u,Math.sin(u*Math.PI)*.5,seed+q);}
 }
 lxSprite(c.x,c.top+1,c.z,c.r*.55,'#ff7a2a',.2*glow,260);
 lxAdd('caldera/'+c.id,c.x,c.top+3,c.z,46,1,.42,.1,2.1*glow,0,150);
 // Bombs: hot spheres on a parabola, a warning ring where each lands, a splash afterwards.
 if(clock.u<5){
  for(let b=0;b<calderaBombCount(c,clock.n);b++){
   const bomb=calderaBomb(c,clock.n,b,clock.u,bombTmp);
   if(!bomb)continue;
   if(!bomb.landed){
    mesh(bomb.x,bomb.y,bomb.z,.6,.6,.6,['#fff0b0','#ff8a2a','#c8300e'],0,fast?6:9,surface.light);
    lxSprite(bomb.x,bomb.y,bomb.z,2.1,'#ff9a3c',.34,150);
    drawPressureRing(bomb.lx,bomb.ly,bomb.lz,2.6,true);
   }else{
    const f=Math.min(1,(bomb.age-bomb.T)/.6);
    fxRing(bomb.lx,bomb.ly+.1,bomb.lz,.6+2.4*f,.3,hexAlpha('#ff8a3a',.8*(1-f)),fast?12:20);
   }
  }
 }
}
function drawHeatWorld(){
 if(!renderer||choir||tutorialActive||cam.y>seaLevel+3)return;
 const tm=preferences.motion?0:time,fast=!!(economy||preferences.quality==='fast');
 for(const c of calderasNear(cam.x,cam.z,175))drawCaldera(c,tm,fast);
 if(typeof drawGuardianWorld==='function')drawGuardianWorld();
}
// ---------- Thermal rig: forge recipe ----------
function thermalForgeHTML(){
 if(typeof forge==='undefined'||!forge||choir)return '';
 const owned=suitOwned('thermal'),ok=typeof affordable==='function'&&affordable(thermalCost);
 const price=thermalCost.map((n,i)=>n?n+' '+ores[i]:'').filter(Boolean).join(' · ');
 return '<article class="thermal-recipe"><strong>'+battleText('Thermal rig','Thermoanzug')+'</strong> <small style="color:#ff9a5c">'+
  (owned?battleText('Owned','Im Besitz'):battleText('Heat-resistant suit','Hitzebeständiger Anzug'))+'</small><p>'+
  battleText('Obsidian-and-copper plates that shrug off vents and lava. Slower swimmer, weaker kick.','Obsidian- und Kupferplatten, die Schlote und Lava abwehren. Langsamer, schwächerer Schlag.')+'</p>'+
  (owned?'':'<p>'+battleText('Cost','Kosten')+' · '+price+'</p><div><button data-thermal '+(ok?'':'disabled')+'>'+battleText('Craft & wear','Herstellen & anlegen')+'</button></div>')+'</article>';
}
function craftThermal(){
 if(choir||suitOwned('thermal')||typeof affordable!=='function'||!affordable(thermalCost))return false;
 thermalCost.forEach((n,i)=>forge.stock[i]-=n);
 grantSuit('thermal');
 if(typeof clearQuestBadge==='function')clearQuestBadge('forge-thermal');
 announce(battleText('Thermal rig forged · Heat resistant, slower swimmer','Thermoanzug geschmiedet · Hitzebeständig, aber langsamer'),4);
 saveCampaign(true);tone(330,990,.24);
 return true;
}
