'use strict';
// Guardian creatures (round 2): the Abyssal Anglerfish (drops the Lumen rig) and the Electric Eel (drops the Volt rig).
// They are mini-bosses with lairs placed by a stateless hash (independent oh() salts 1800-1819, never the oceanChunk RNG
// stream). Each kind has one guaranteed "primary" lair 140-340 units off the main route within ~500 units of the spawn
// plus hashed extras per 500-unit region. They live outside the `fauna` table (so the 30-role atlas is unchanged) as
// role records with ids 100/101 and are flagged `guardian`. Their brains run through advanceFoe (volley.js), they are
// drawn by drawEnemy (actors.js) and defeat() calls guardianFell() (combat.js), which hands over the suit.
const guardianRoles={
 lumen:{id:100,name:'Abyssal Anglerfish',kind:'angler',action:'guardian',hp:14,range:7,wind:.95,recovery:2.5,hint:'Watch the lure, then the jaws',house:5,color:'#7af0ff',suit:'lumen'},
 volt:{id:101,name:'Electric Eel',kind:'eel',action:'guardian',hp:12,range:9,wind:1.15,recovery:2.7,hint:'Swim out of the arc',house:5,color:'#ffe36a',suit:'volt'}
};
const guardianKinds=['lumen','volt'];
const guardianCell=500,guardianCache=new Map();
let darkPulses=[],guardianNote=null,guardianClock=0;
// ---------- lairs ----------
function guardianPrimary(kind){
 const key=worldSeed+':'+kind;
 let s=guardianCache.get(key);
 if(s)return s;
 if(guardianCache.size>40)guardianCache.clear();
 const base=kind==='lumen'?1800:1810,side=kind==='lumen'?-1:1;
 for(let a=0;a<40&&!s;a++){
  const x=side*(140+oh(a,1,base)*200),z=60+oh(a,2,base)*300;
  if(offshore(x,z)<70||typeof cityLotAt==='function'&&cityLotAt(x,z,12))continue;
  const y=bottomAt(x,z);
  if(y>seaLevel-45)continue;
  s={kind,x,z,y,primary:true};
 }
 if(!s){const x=side*260,z=240;s={kind,x,z,y:bottomAt(x,z),primary:true};}
 guardianCache.set(key,s);
 return s;
}
// Hashed extra lairs: one candidate per 500-unit region, kept only on deep, open sea.
function guardianExtra(kind,gx,gz){
 const base=kind==='lumen'?1802:1812;
 if(oh(gx,gz,base)>.3)return null;
 const x=(gx+.15+oh(gx,gz,base+1)*.7)*guardianCell,z=(gz+.15+oh(gx,gz,base+2)*.7)*guardianCell;
 if(offshore(x,z)<70||typeof cityLotAt==='function'&&cityLotAt(x,z,12))return null;
 const y=bottomAt(x,z);
 return y>seaLevel-45?null:{kind,x,z,y,primary:false};
}
function guardianSitesNear(kind,x,z,range){
 const out=[],pr=guardianPrimary(kind);
 if(Math.hypot(pr.x-x,pr.z-z)<range)out.push(pr);
 for(let gx=Math.floor((x-range)/guardianCell);gx<=Math.floor((x+range)/guardianCell);gx++)
  for(let gz=Math.floor((z-range)/guardianCell);gz<=Math.floor((z+range)/guardianCell);gz++){
   const s=guardianExtra(kind,gx,gz);
   if(s&&Math.hypot(s.x-x,s.z-z)<range)out.push(s);
  }
 return out;
}
function newGuardian(kind,site){
 const role=guardianRoles[kind],rx=Math.round(site.x),rz=Math.round(site.z);
 const y=kind==='lumen'?site.y+4.2:site.y+1.3;
 const e={x:site.x,y,z:site.z,homeX:site.x,homeY:y,homeZ:site.z,sector:-1,boss:false,angle:oh(rx,rz,1820)*TAU,flash:0,wind:0,lunge:0,cool:1.5,ax:0,ay:0,az:1,
  oceanId:'eco/guardian/'+kind+'/'+rx+','+rz,guardian:kind,elite2:true,role,kind:role.kind,rank:10};
 e.maxHp=e.hp=role.hp;
 if(kind==='volt'){
  e.mode='hide';e.body=[];
  for(let i=0;i<15;i++){const a=i*.62+e.angle,rr=1.7-i*.09;e.body.push({x:e.x+Math.cos(a)*rr,y:y-.2+i*.012,z:e.z+Math.sin(a)*rr});}
 }
 return e;
}
// Called at the end of seedEcology (ocean.js) for every chunk; adds the guardian whose lair lies in the chunk.
function seedGuardians(chunk,cx,cz){
 const x0=cx*chunkSize,z0=cz*chunkSize;
 for(const kind of guardianKinds){
  if(suitOwned(kind)||oceanHistory.has('guardian/'+kind+'/fell'))continue;
  for(const s of guardianSitesNear(kind,x0+chunkSize/2,z0+chunkSize/2,chunkSize)){
   if(s.x<x0||s.x>=x0+chunkSize||s.z<z0||s.z>=z0+chunkSize)continue;
   chunk.pack.push(newGuardian(kind,s));
  }
 }
}
// ---------- darkness pulses ----------
function darkPulseLevel(){
 let level=0;
 for(const pulse of darkPulses){
  const r=pulse.radius*Math.min(1,pulse.age/1.2);
  if(Math.hypot(p.x-pulse.x,p.y-pulse.y,p.z-pulse.z)<r+1.5)level=Math.max(level,1-Math.max(0,pulse.age-1.2)/(pulse.life-1.2));
 }
 return level;
}
function darkPulseFactor(){return 1-.65*darkPulseLevel();}
function emitDarkPulse(e){
 if(darkPulses.length>=4)darkPulses.shift();
 darkPulses.push({x:e.x,y:e.y,z:e.z,age:0,life:3,radius:e.enraged?20:16});
 if(typeof playFoley==='function')playFoley('darkPulse',e,.7,60);
}
// ---------- brains ----------
function guardianBrain(e,dt,d,ox,oy,oz){
 const g=Math.min(.2,Math.max(0,time-(e.gT??time)));e.gT=time;
 if(!e.hp)return true;
 if(!e.enraged&&e.hp<=e.maxHp*.4){
  e.enraged=true;
  announce(e.guardian==='lumen'?battleText('The Anglerfish thrashes in a frenzy','Der Anglerfisch gerät in Raserei'):battleText('The Eel crackles with charge','Der Zitteraal knistert vor Ladung'),2.4);
 }
 return e.guardian==='lumen'?anglerBrain(e,g,d,ox,oy,oz):eelBrain(e,g,d,ox,oy,oz);
}
function leash(e,x,y,z,speed,g,r=.9){
 const dx=x-e.x,dy=y-e.y,dz=z-e.z,l=Math.hypot(dx,dy,dz)||1,step=Math.min(1,speed*g/l);
 move(e,dx*step,dz*step,r,dy*step);
}
function anglerBrain(e,g,d,ox,oy,oz){
 const r=e.role,blind=e.blind>0;
 const aware=!blind&&d<(e.enraged?34:26)&&clearWater(e,p,Math.max(.2,d));
 const idle=.42+.36*Math.sin(time*1.6+e.homeX);
 const want=e.wind>0||e.lunge>0?2:aware?1:idle;
 e.lure=(e.lure??.5)+(want-(e.lure??.5))*Math.min(1,g*4);
 if(e.lunge>0){
  e.lunge=Math.max(0,e.lunge-g);
  move(e,e.ax*15*g,e.az*15*g,.9,e.ay*15*g);
  if(!e.struck&&near(e,2.7)&&clearWater(e,p,d)&&strikePlayer(e,1.1))e.struck=true;
  if(e.lunge<=0){e.cool=r.recovery*(e.enraged?.7:1);e.struck=false;e.combo=(e.combo||0)+1;}
  return true;
 }
 if(e.wind>0){
  e.wind=Math.max(0,e.wind-g);e.angle=Math.atan2(ox,oz);
  if(!e.wind){
   const l=d||1;e.ax=ox/l;e.ay=oy/l*.6;e.az=oz/l;e.lunge=.5;
   if(typeof playFoley==='function')playFoley('anglerStrike',e,.6,48);
  }
  return true;
 }
 if(blind){leash(e,e.homeX+Math.sin(time*.8)*2,e.homeY,e.homeZ+Math.cos(time*.7)*2,1.2,g);return true;}
 if(aware){
  e.angle=Math.atan2(ox,oz);
  if(!e.cool&&d<r.range+2.5){
   e.wind=r.wind*difficulty().wind*(e.enraged?.85:1);
   if(typeof playFoley==='function')playFoley('anglerWind',e,.6,48);
   return true;
  }
  if((e.pulseClock=(e.pulseClock??3)-g)<=0&&d<26){e.pulseClock=(e.enraged?6:9)+oh(Math.round(e.homeX),Math.round(e.homeZ)+Math.floor(time),1821)*3;emitDarkPulse(e);}
  // The bait: it lets the diver drift in, creeping closer while the lure shines, never leaving its pocket.
  const home=Math.hypot(e.x-e.homeX,e.z-e.homeZ);
  if(d>6.2&&home<14)leash(e,e.x+ox/d*3,e.y+oy/d*1.5,e.z+oz/d*3,1.7,g);
  else if(home>=14)leash(e,e.homeX,e.homeY,e.homeZ,2,g);
  return true;
 }
 e.angle+=Math.sin(time*.4+e.homeZ)*g*.3;
 leash(e,e.homeX+Math.sin(time*.3+e.homeZ)*2.5,e.homeY+Math.sin(time*.5)*.6,e.homeZ+Math.cos(time*.27)*2.5,1,g);
 return true;
}
function eelFollow(e){
 const b=e.body;if(!b)return;
 b[0].x=e.x;b[0].y=e.y;b[0].z=e.z;
 const gap=.56;
 for(let i=1;i<b.length;i++){
  const dx=b[i-1].x-b[i].x,dy=b[i-1].y-b[i].y,dz=b[i-1].z-b[i].z,l=Math.hypot(dx,dy,dz);
  if(l>gap){const k=(l-gap)/l;b[i].x+=dx*k;b[i].y+=dy*k;b[i].z+=dz*k;}
 }
}
function eelBrain(e,g,d,ox,oy,oz){
 const r=e.role,blind=e.blind>0;
 const seen=!blind&&d<30&&clearWater(e,p,Math.max(.2,d));
 if(e.mode==='hide'){
  if(seen&&(d<15||e.hp<e.maxHp)){e.mode='stalk';announce(battleText('Something uncoils in the coral','Etwas entrollt sich im Korallenriff'),2.2);}
  else{e.angle+=Math.sin(time*.5)*g*.1;return true;}
 }
 if(e.lunge>0){
  e.lunge=Math.max(0,e.lunge-g);
  move(e,e.ax*14*g,e.az*14*g,.6,e.ay*14*g);eelFollow(e);
  if(!e.struck&&near(e,2.5)&&clearWater(e,p,d)&&strikePlayer(e,1))e.struck=true;
  if(e.lunge<=0){e.cool=r.recovery*(e.enraged?.7:1);e.struck=false;}
  return true;
 }
 if(e.wind>0){
  e.wind=Math.max(0,e.wind-g);e.angle=Math.atan2(ox,oz);e.charge=1-e.wind/(r.wind*difficulty().wind);
  eelFollow(e);
  if(!e.wind){
   e.charge=0;
   if(e.nextBite){
    const l=d||1;e.ax=ox/l;e.ay=oy/l*.5;e.az=oz/l;e.lunge=.45;e.nextBite=false;
    if(typeof playFoley==='function')playFoley('eelStrike',e,.6,48);
   }else{
    eelDischarge(e,d);e.cool=r.recovery*(e.enraged?.7:1);
   }
  }
  return true;
 }
 if(blind){leash(e,e.x+Math.sin(time)*3,e.y,e.z+Math.cos(time*.9)*3,3,g,.6);eelFollow(e);return true;}
 if(d>38){leash(e,e.homeX,e.homeY,e.homeZ,6,g,.6);eelFollow(e);if(Math.hypot(e.x-e.homeX,e.z-e.homeZ)<2)e.mode='hide';return true;}
 // Stalk: circle the diver at about seven units, then charge up.
 e.orbit=(e.orbit??oh(Math.round(e.homeX),Math.round(e.homeZ),1822)*TAU)+g*.9;
 const tx=p.x+Math.cos(e.orbit)*7.2,tz=p.z+Math.sin(e.orbit)*7.2,ty=Math.max(bottomAt(tx,tz)+1,p.y+Math.sin(e.orbit*.7)*1.5);
 leash(e,tx,ty,tz,6.2,g,.6);e.angle=Math.atan2(tx-e.x,tz-e.z);eelFollow(e);
 if(!e.cool&&d<12&&seen){
  e.nth=(e.nth||0)+1;e.nextBite=d<7.8&&e.nth%2===0;
  e.wind=(e.nextBite?.7:r.wind)*difficulty().wind;e.charge=0;
  if(typeof playFoley==='function')playFoley('eelWind',e,.55,48);
 }
 return true;
}
function eelDischarge(e,d){
 const reach=9.2;
 if(typeof playFoley==='function')playFoley('eelZap',e,.7,55);
 if(typeof vfx!=='undefined')vfx.play('zap',e.x,e.y,e.z);
 suitFx.rings.push({x:e.x,y:e.y,z:e.z,r0:.6,r1:reach,age:0,life:.6,color:'#ffe36a'});
 suitFx.rings.push({x:e.x,y:e.y,z:e.z,r0:.4,r1:reach*.8,age:-.08,life:.5,color:'#7ad6ff'});
 for(let i=0;i<7;i++){
  const a=i*TAU/7+time,l=reach*(.55+.3*((i*7)%5)/4);
  voltArc({x:e.x,y:e.y,z:e.z},{x:e.x+Math.cos(a)*l,y:e.y+Math.sin(a*1.7)*2,z:e.z+Math.sin(a)*l},.4);
 }
 sparks(e.x,e.y,e.z,'#fff3a8',14);
 if(d<reach&&clearWater(e,p,Math.max(.2,d))){
  if(typeof voltImmune==='function'&&voltImmune()){sparks(p.x,p.y,p.z,'#7ad6ff',8);voltAdd(.25);return;}
  if(strikePlayer({x:e.x,y:e.y,z:e.z,rank:6},.6)){stamina=Math.max(0,stamina-26);staminaDelay=Math.max(staminaDelay,1.4);}
 }
}
// ---------- defeat ----------
function guardianFell(e){
 const kind=e.guardian;
 oceanHistory.add('guardian/'+kind+'/fell');
 if(typeof clearQuestBadge==='function')clearQuestBadge('guardian/'+kind);
 const first=!suitOwned(kind);
 gainXP(first?40:15);pearls+=first?5:2;
 if(first){
  grantSuit(kind);
  const s=suits[kind];
  suitFx.rings.push({x:e.x,y:e.y,z:e.z,r0:.5,r1:5,age:0,life:.9,color:s.color});
  sparks(e.x,e.y,e.z,s.color,24);
  guardianNote={text:battleText(guardianRoles[kind].name+' falls · '+s.name+' rig taken · '+s.power,
   (kind==='lumen'?'Tiefsee-Anglerfisch besiegt':'Zitteraal besiegt')+' · '+s.name+'-Anzug erhalten'),at:time+2.4};
  announce(guardianNote.text,5);
 }
}
// ---------- per frame (called from advanceSuitEffects) ----------
function guardianTick(dt){
 for(const pulse of darkPulses)pulse.age+=dt;
 darkPulses=darkPulses.filter(q=>q.age<q.life);
 if(guardianNote&&time>=guardianNote.at){announce(guardianNote.text,6);guardianNote=null;}
 if((guardianClock-=dt)>0)return;
 guardianClock=1;
 for(const kind of guardianKinds){
  if(suitOwned(kind)||oceanHistory.has('guardian/'+kind+'/fell')){if(typeof clearQuestBadge==='function')clearQuestBadge('guardian/'+kind);continue;}
  const s=guardianPrimary(kind),d=Math.hypot(s.x-p.x,s.z-p.z);
  if(d>360){if(typeof clearQuestBadge==='function')clearQuestBadge('guardian/'+kind);continue;}
  if(d<260&&typeof setQuestBadge==='function'){
   const lumen=kind==='lumen';
   setQuestBadge({id:'guardian/'+kind,kind:'quest',priority:2,target:{x:s.x,y:s.y+3,z:s.z},
    title:battleText(lumen?'Hunt the Anglerfish':'Hunt the Electric Eel',lumen?'Jage den Anglerfisch':'Jage den Zitteraal'),
    detail:battleText(lumen?'A lure glows in the deep. Defeat it to take its light rig.':'Something crackles in the coral. Defeat it to take its shock rig.',
     lumen?'Ein Köder leuchtet in der Tiefe. Besiege ihn und nimm seinen Lichtanzug.':'Im Korallenriff knistert es. Besiege ihn und nimm seinen Stromanzug.')});
   const hint='hint/guardian/'+kind;
   if(!oceanHistory.has(hint)&&d<200){
    oceanHistory.add(hint);
    announce(battleText(lumen?'A faint light drifts in the deep dark to the west':'Blue sparks flicker in a coral cave to the east',lumen?'Im tiefen Dunkel im Westen treibt ein schwaches Licht':'In einer Korallenhöhle im Osten flackern blaue Funken'),5);
   }
  }
 }
}
// ---------- drawing ----------
function darkDisc(x,y,z,r,opacity){
 const points=[];
 for(let k=0;k<12;k++){
  const a=k*TAU/12,side=Math.cos(a)*r,up=Math.sin(a)*r*.85;
  points.push([x+side*yawCos+up*yawSin*pitchSin,y+up*pitchCos,z-side*yawSin+up*yawCos*pitchSin]);
 }
 polygon(points,waterColor('#02060c',opacity));
}
function drawDarkPulses(){
 for(const q of darkPulses){
  const r=q.radius*Math.min(1,q.age/1.2),fade=Math.min(1,(q.life-q.age)/1.2);
  if(!attends(q.x,q.y,q.z,r+2,120))continue;
  const n=preferences.quality==='fast'||economy?5:9;
  for(let i=0;i<n;i++){
   const a=i*2.399+q.age*.4,rr=i?r*(.55+.4*((i*5)%3)/2):0;
   darkDisc(q.x+Math.cos(a)*rr,q.y+Math.sin(a*1.3)*rr*.5,q.z+Math.sin(a)*rr,r*(i?.5:.7),.34*fade);
  }
 }
}
function drawLairCoral(e){
 const hx=e.homeX,hz=e.homeZ,far=Math.hypot(hx-cam.x,hz-cam.z)>34;
 if(!attends(hx,e.homeY,hz,9,drawDistance))return;
 const cols=[['#ff9a6a','#d9552f'],['#ff7aa8','#b83a68'],['#ffc060','#c47f20']];
 const count=far?5:9,seed=Math.round(hx)*7+Math.round(hz);
 for(let i=0;i<count;i++){
  const a=i*TAU/count+oh(seed,i,1823)*.6,rr=3.2+oh(seed,i,1824)*3.2,x=hx+Math.cos(a)*rr,z=hz+Math.sin(a)*rr,y=bottomAt(x,z);
  const h=1.2+oh(seed,i,1825)*2.4,col=cols[i%3];
  for(let k=0;k<(far?2:4);k++){
   const b=a+k*1.1,tip=[x+Math.cos(b)*h*.45,y+h*(.8+.2*(k%2)),z+Math.sin(b)*h*.45];
   branch([x,y-.1,z],[x+Math.cos(b)*h*.2,y+h*.45,z+Math.sin(b)*h*.2],.16,.1,col[1],5,surface.plant);
   branch([x+Math.cos(b)*h*.2,y+h*.45,z+Math.sin(b)*h*.2],tip,.1,.03,col[0],5,surface.plant);
  }
 }
}
function guardianFrame(e){
 // Local frame (side, up, forward) with the same roll/pitch conventions as drawEnemy.
 const dead=!e.hp,age=e.death?.age??3,settle=dead?Math.min(1,age/1.5):0,angle=e.swimHeading??e.angle;
 const sa=Math.sin(angle),ca=Math.cos(angle),roll=dead?(e.death?.roll??1)*settle*1.35:0;
 const cr=Math.cos(roll),sr=Math.sin(roll),y=e.y-1,x=e.x,z=e.z;
 return {dead,angle,at:(side,up,fwd)=>{
  const u=up-1,sideways=side*cr-u*sr,vertical=side*sr+u*cr;
  return [x+ca*sideways+sa*fwd,y+1+vertical,z-sa*sideways+ca*fwd];
 }};
}
function drawGuardian(e){
 if(e.guardian==='volt')drawLairCoral(e);
 if(e.guardian==='lumen')drawAnglerfish(e);else drawEel(e);
}
const anglerSkin=['#3a4256','#272d3d','#141824'];
function drawAnglerfish(e){
 const {dead,angle,at}=guardianFrame(e),dist=Math.hypot(e.x-cam.x,e.y-cam.y,e.z-cam.z);
 if(!attends(e.x,e.y,e.z,7,drawDistance))return;
 const glow=dead?0:e.lure??.5,lit=typeof lumenReveals==='function'&&lumenReveals(e.x,e.y,e.z);
 const prep=!dead&&e.wind>0?Math.sin(Math.PI*Math.min(1,e.wind/windDuration(e))):0,thrust=e.lunge>0?1:0;
 const esca=at(0,3.0+.12*Math.sin(time*1.9),3.6-.9*prep);
 // The lure shines from afar; the body hides in the dark unless the diver is close or lit.
 if(!dead){
  lxAdd('angler/'+e.oceanId,esca[0],esca[1],esca[2],16,.45,.9,1,1.7*glow,0,70);
  lxSprite(esca[0],esca[1],esca[2],.9+glow*1.6,'#bff8ff',.55*Math.min(1,glow),180);
  lxSprite(esca[0],esca[1],esca[2],2.4+glow*3,'#4fd8ff',.18*Math.min(1,glow),180);
 }
 mesh(esca[0],esca[1],esca[2],.3,.3,.3,['#f4ffff','#7af0ff'],angle,10,surface.light);
 if(dist>(lit?60:28)&&!dead)return;
 const far=dist>24,sub=far?1:2,sides=far?8:14;
 const flash=!preferences.motion&&e.flash>0,body=flash?['#8c93a8','#6b7389','#4a5166']:anglerSkin;
 loftPart(at,smoothProfile([[-2.9,.05,.05],[-2.3,.45,.5],[-1.3,1.1,1.25],[-.1,1.55,1.7],[1.0,1.45,1.55],[1.8,1.05,1.05],[2.3,.5,.55]],sub),sides,0,TAU,1.05,1,body);
 // Jaws open wide as the strike winds up and during the lunge.
 const gap=.25+prep*1.1+thrust*.9;
 mawJaws((s,u,f)=>at(s*.85,1+u*.85-.05,f*.85-.78),!far,gap);
 // Eyes, stalk and lure.
 for(const s of [-1,1]){
  mesh(...at(s*.95,2.05,1.55),.14,.14,.14,['#fff4cc'],angle,8,surface.light);
 }
 const stalk=[at(0,2.55,1.0),at(0,3.45+.1*Math.sin(time*1.3),1.7),at(0,3.65,2.7-.6*prep),esca];
 for(let i=0;i<3;i++)branch(stalk[i],stalk[i+1],.1-.025*i,.07-.015*i,'#232938',6,surface.skin);
 // Fins and tail.
 for(const s of [-1,1]){
  polygon([at(s*1.4,.7,.6),at(s*2.5,.45,-.2),at(s*2.2,.7,-1.1),at(s*1.3,.85,-.4)],'#2b3243',null,null,surface.skin);
  polygon([at(s*1.3,.85,-.4),at(s*2.2,.7,-1.1),at(s*2.5,.45,-.2),at(s*1.4,.7,.6)],'#1a1f2c',null,null,surface.skin);
 }
 finBlade(at,[[.9,-2.4,-3.2],[1.0,-2.7,-4.2],[1.8,-2.4,-3.9],[2.6,-2.1,-3.1]],.05,'#202636');
 finBlade(at,[[1.7,-.4,-1.6],[2.5,-.8,-2.1],[2.9,-1.5,-2.1]],.04,'#2a3142');
 // Bioluminescent spots along the flank.
 if(!far)for(let i=0;i<9;i++)for(const s of [-1,1])mesh(...at(s*(1.4-i*.12),1.2+.25*Math.sin(i*1.9),1.5-i*.5),.06,.06,.06,['#9ff4ff'],angle,5,surface.light);
 if(!dead&&prep>0){
  // Strike warning: a line to where it will bite.
  drawPressureRing(e.x,e.y-.5,e.z,e.role.range,true);
 }
}
const eelSkin=['#566348','#39442f','#1f261c'],eelBelly=['#e0b34a','#a67a22'];
function drawEel(e){
 const b=e.body;if(!b||!attends(e.x,e.y,e.z,6,drawDistance))return;
 const dead=!e.hp,dist=Math.hypot(e.x-cam.x,e.z-cam.z),far=dist>28;
 const lift=dead?(e.y-b[0].y):0,flash=!preferences.motion&&e.flash>0;
 const moving=e.mode!=='hide'&&!dead,charge=!dead?(e.wind>0&&!e.nextBite?e.charge||0:0):0;
 const n=b.length,col=flash?['#c9d3b8','#9fae8d','#7a8a6a']:eelSkin;
 for(let i=n-1;i>=0;i--){
  const cur=b[i],prev=b[Math.max(0,i-1)],next=b[Math.min(n-1,i+1)];
  const dx=prev.x-next.x,dz=prev.z-next.z,l=Math.hypot(dx,dz)||1,ang=Math.atan2(dx,dz);
  const w=moving?Math.sin(time*7-i*.55)*(.1+.02*i):0,px=-dz/l*w,pz=dx/l*w;
  const f=i/(n-1),r=.5*Math.pow(1-f,.6)+.1,seg=far?7:10;
  const x=cur.x+px,y=cur.y+lift+(dead?-.05*i:0),z=cur.z+pz;
  mesh(x,y,z,r,r*.92,.34,col,ang,seg,surface.skin);
  if(!far)mesh(x,y-r*.5,z,r*.62,r*.5,.3,eelBelly,ang,6,surface.skin);
  // Electric flicker: yellow-blue plates along the back, brighter while it charges.
  const live=!dead&&(charge>0||e.mode==='stalk'&&((i+Math.floor(time*6))%5===0));
  if(live)mesh(x,y+r*.72,z,r*.45,r*.18,.22,[(i+Math.floor(time*9))%2?'#ffe36a':'#7ad6ff'],ang,5,surface.light);
 }
 // Head: blunt skull, small eyes, glowing chin.
 const head=b[0],h2=b[1],ha=Math.atan2(head.x-h2.x,head.z-h2.z);
 mesh(head.x,head.y+lift,head.z,.62,.5,.8,col,ha,far?7:12,surface.skin);
 if(!far)for(const s of [-1,1])mesh(head.x+Math.cos(ha)*s*.34+Math.sin(ha)*.45,head.y+lift+.22,head.z-Math.sin(ha)*s*.34+Math.cos(ha)*.45,.07,.07,.07,['#fff4b0'],ha,5,surface.light);
 if(charge>0&&!dead){
  const k=.5+charge*2.4+.3*Math.sin(time*30);
  lxAdd('eel/'+e.oceanId,e.x,e.y,e.z,14,.6,.8,1,1.9*charge,0,60);
  for(let i=0;i<5;i++){const a=i*1.26+time*8;zigzag({x:head.x,y:head.y,z:head.z},{x:head.x+Math.cos(a)*k*2,y:head.y+Math.sin(a*1.4)*k,z:head.z+Math.sin(a)*k*2},time*30+i,.045,'#fff3a8',5,.4);}
  drawPressureRing(e.x,e.y-.3,e.z,9.2,true,'#ffe36a99');
 }
 if(!dead&&e.mode==='stalk'&&!preferences.motion&&!far&&(time*20%1)<.08){
  zigzag({x:head.x,y:head.y,z:head.z},{x:head.x+Math.sin(time*9)*1.5,y:head.y+.6,z:head.z+Math.cos(time*7)*1.5},time*30,.035,'#7ad6ff',4,.3);
 }
}
// Dark pulses draw with the world (hooked in drawHeatWorld).
function drawGuardianWorld(){drawDarkPulses();}
