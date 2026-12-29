'use strict';
// Permanent blueprints, not random stats. Equipped items point at recipe IDs.
const ores=['Brass','Opal','Sunstone'],grades=['Common','Rare','Relic'];
const mineralColors=['#ffc278','#86faff','#ff98cb'];
const mounts=['Crest','Fins','Lens'];
const patterns=[
 ['Breaker tooth','Strike damage',10,'%'],
 ['Diving bell','Air capacity',15,'%'],
 ['Ribbon blades','Stamina recovery',14,'%'],
 ['Slip vanes','Stamina cost',-7,'%'],
 ['Listening glass','Sonar range',20,' m'],
 ['Beacon prism','Mote pickup range',15,' m']
];
let forge,fieldRun=null;
function restoreForge(data){
 const bounded=(n,m)=>Number.isInteger(n)&&n>=0&&n<=m?n:0;
 const levels=patterns.map((_,i)=>bounded(data?.levels?.[i],3));
 const worn=mounts.map((_,j)=>{
  const id=data?.worn?.[j];
  return Number.isInteger(id)&&id>=0&&Math.floor(id/2)===j&&levels[id]?id:-1;
 });
 forge={levels,worn,stock:ores.map((_,i)=>data?bounded(data.stock?.[i],9999):i?0:2)};
 fieldRun=null;
}
function gear(id){return !choir&&forge?.worn[id>>1]===id?forge.levels[id]:0}
function yieldOre(e){
 if(choir||e.sentinel)return null;
 if(e.boss||e===enemies[3])return 2;
 return eliteLead(e)||e.rank>=10||e.oceanId?.startsWith('watch/')?1:0;
}
function addOre(i,n=1){
 if(!Number.isInteger(i)||i<0||i>2||choir)return '';
 forge.stock[i]=Math.min(9999,forge.stock[i]+n);
 return ' · +'+n+' '+ores[i];
}
const costs=[[2,0,0],[3,1,0],[4,2,1]];
function recipeCost(rank){
 const cost=costs[rank];if(!cost)return null;
 return cost.map((n,i)=>i===0&&accord(0)?Math.max(0,n-1):n);
}
function affordable(cost){return !!cost&&cost.every((n,i)=>forge.stock[i]>=n)}
function fitItem(id,craft){
 if(choir||!Number.isInteger(id)||id<0||id>=patterns.length)return false;
 const j=id>>1,rank=forge.levels[id];
 if(craft){
  const cost=recipeCost(rank);if(!affordable(cost))return false;
  cost.forEach((n,i)=>forge.stock[i]-=n);
  forge.levels[id]++;
 }else if(!rank)return false;
 forge.worn[j]=!craft&&forge.worn[j]===id?-1:id;
 saveCampaign(true);tone(330,craft?990:660,.24);return true;
}
function openForge(j=0){
 if(choir)return;
 const tabs=mounts.map((n,k)=>'<button data-mount="'+k+'" aria-pressed="'+(k===j)+'">'+n+'</button>').join('');
 const rows=[j*2,j*2+1].map(id=>{
  const [name,stat,step,unit]=patterns[id],r=forge.levels[id],cost=recipeCost(r),on=forge.worn[j]===id;
  const amount=n=>(step>0?'+':'')+n*step+unit;
  const price=cost?.map((n,i)=>n?n+' '+ores[i]:'').filter(Boolean).join(' · ');
  return '<article><strong>'+name+'</strong> <small style="color:'+(mineralColors[r-1]||'#bcd1d2')+'">'+(r?grades[r-1]:'Blueprint')+(on?' · Equipped':'')+'</small><p>'+stat+'　'+(r?amount(r):'')+(cost?(r?' → ':'')+amount(r+1):'')+'</p>'+
   (price?'<p>'+grades[r]+' · '+price+'</p>':'')+'<div>'+
   (r?'<button data-fit="'+id+'">'+(on?'Remove':'Equip')+'</button>':'')+
   (cost?'<button data-make="'+id+'" '+(affordable(cost)?'':'disabled')+'>'+(r?'Upgrade':'Craft')+' & equip</button>':'')+'</div></article>';
 }).join('');
 const stock=ores.map((n,i)=>'<b style="color:'+mineralColors[i]+'">'+forge.stock[i]+' '+n+'</b>').join('　');
 page('SALVAGE　 /　 '+forge.worn.filter(i=>i>=0).length+' OF 3 FITTED','Tide forge',
  '<div class="currents smith" style="--path:#ffd895">'+stock+'<nav>'+tabs+'</nav>'+rows+(typeof thermalForgeHTML==='function'?thermalForgeHTML():'')+
  '<p>One per slot. Swap freely. Sola and Mote gather brass from ordinary foes, opal from sentries and sunstone from bosses. Supply crates hold brass.</p></div>',
  [['Pack',openPack],['Field dives',showDives]]);
 for(const b of book.querySelectorAll('[data-mount]'))b.onclick=()=>openForge(+b.dataset.mount);
 for(const b of book.querySelectorAll('[data-thermal]'))b.onclick=()=>{if(typeof craftThermal==='function'&&craftThermal())openForge(j);};
 for(const b of book.querySelectorAll('[data-fit],[data-make]'))b.onclick=()=>{
  if(fitItem(Number(b.dataset.make??b.dataset.fit),b.dataset.make!==undefined))openForge(j);
 };
 book.querySelector('[data-mount="'+j+'"]')?.focus();
}
byId('forgeBtn').onclick=()=>{byId('pack').close();openForge()};

const dives=[
 ['Ribbon nursery','Follow the green shoal through three rings in 22 seconds.','#93ffc2'],
 ['Singing glass','Hold inside the blue ring and send an echo with P.','#85eaff'],
 ['Ember chimney','Ride the updraft to the amber ring before the vent closes.','#ffab68']
];
function seedDive(c,anchor,seed){
 if(((seed>>>11)%4)!==0||offshore(anchor.x,anchor.z)<12||c.pod||c.witch||cityLotAt(anchor.x,anchor.z,7))return;
 const h=c.habitat,points=[];
 for(let i=0;i<3;i++){
  const a=i*TAU/3+(seed%17);
  const x=anchor.x+(h?0:4*Math.cos(a)),z=anchor.z+(h?0:4*Math.sin(a));
  if(missionSites.some(t=>Math.hypot(x-t.x,z-t.z)<9))return;
  const floor=Math.max(bottomAt(x,z),...c.rocks.filter(r=>Math.abs(x-r.x)<r.rx+2&&Math.abs(z-r.z)<r.rz+2).map(r=>r.y+r.ry));
  const y=floor+3+(h===2?i*5:h===0?i*1.6:0);
  if(y>seaLevel-4)return;
  points.push({x,y,z});
 }
 c.dive={...points[0],id:'dive/'+c.cx+','+c.cz,h,points,name:dives[h][0]};
}
function openDive(c){return c.dive&&!oceanHistory.has(c.dive.id)}
function showDives(){
 const local=[...oceanChunks.values()].filter(openDive).map(c=>c.dive);
 const distance=t=>Math.hypot(t.x-p.x,t.y-p.y,t.z-p.z);
 local.sort((a,b)=>distance(a)-distance(b));
 const cards=dives.map(([name,hint,color],i)=>{
  const t=local.find(t=>t.h===i);
  return '<article><strong style="color:'+color+'">'+name+'</strong> · '+habitats[i].name+'<p>'+hint+'</p>'+
   (t?'<div><button data-dive="'+i+'">Track · '+Math.round(distance(t)*5)+' m '+bearing(t.x-p.x,t.z-p.z)+'</button></div>':'<p>No open site nearby. Swim farther offshore.</p>')+'</article>';
 }).join('');
 page('TIDE FORGE　 /　 '+[...oceanHistory].filter(k=>String(k).startsWith('dive/')).length+' COMPLETE','Field dives','<div class="smith">'+cards+'<p>Enter a ring to start. Each site pays once: 25 XP, 3 brass, 1 opal and 1 sunstone. Tracking replaces the current sonar target and ends a harbour race.</p></div>',[['Forge',()=>openForge()],['Pack',openPack]]);
 for(const b of book.querySelectorAll('[data-dive]'))b.onclick=()=>{
  const {x,y,z,name}=local.find(t=>t.h===+b.dataset.dive);
  harbourRace=null;echoFix={x,y,z,name};book.close();updateObjective();saveCampaign(true);
 };
}
function finishDive(t){
 if(oceanHistory.has(t.id)||choir)return;
 oceanHistory.add(t.id);fieldRun=null;
 if(echoFix?.name===t.name&&echoFix.x===t.x&&echoFix.z===t.z)echoFix=null;
 const rewardXP=25+(accord(1)?10:0);addOre(0,3);addOre(1);addOre(2);gainXP(rewardXP);addRep(1,2);updateRank();
 sparks(p.x,p.y,p.z,dives[t.h][2],22);tone(415,1245,.55);
 announce(t.name+' · +'+rewardXP+' XP · +3 brass · +1 opal · +1 sunstone',5);saveCampaign(true);
}
function tickDive(dt){
 if(!fieldRun){
  for(const c of oceanChunks.values()){
   if(!openDive(c)||!near(c.dive,2))continue;
   const t=c.dive;
   fieldRun={t,index:t.h===1?0:1,left:(t.h===0?22:14)+(accord(1)?4:0)+(repRank(1)<0?-2:0)};
   announce(dives[t.h][1],4);tone(440,680,.3);break;
  }
  return;
 }
 const run=fieldRun,{t,index}=run;
 run.left-=dt;
 if(run.left<=0||!near(t,22)){fieldRun=null;announce('Field dive reset · Return to the first ring',2);return}
 if(t.h===1)return;
 if(t.h===2&&Math.hypot(p.x-t.x,p.z-t.z)<2.1&&!keys.has('KeyC'))move(p,0,0,.52,3*dt);
 if(near(t.points[index],2)){
  if(index===2){finishDive(t);return}
  run.index++;tone(540,860,.24);
 }
}
function drawDive(c){
 if(!openDive(c)||choir)return;
 const t=c.dive,run=fieldRun?.t===t?fieldRun:null;
 const at=t.points[run?.index||0];
 if(!attends(at.x,at.y,at.z,3,44))return;
 const {x,y,z}=at,color=dives[t.h][2];
 drawPressureRing(x,y,z,1.9,false,color+'af');
 const a=preferences.motion?0:time;
 for(let i=0;i<5;i++){
  const b=a+i*TAU/5;
  mesh(x+1.9*Math.cos(b),y+.21*Math.sin(2*b),z+1.9*Math.sin(b),.08,.24,.08,[color],b,5,surface.light);
 }
 if(run&&t.h!==1){
  const prev=t.points[run.index-1];
  for(let i=1;i<=5;i++){
   const k=(i+(a%1))/6;
   mesh(prev.x+(x-prev.x)*k,prev.y+(y-prev.y)*k,prev.z+(z-prev.z)*k,.075,.075,.18,[color],Math.atan2(x-prev.x,z-prev.z),5,surface.light);
  }
 }
}
function divePrompt(){
 if(!fieldRun&&!choir)return seaLogPrompt();
 if(!fieldRun||choir)return '';
 const {t,index,left}=fieldRun,at=t.points[index];
 return t.name+' · '+(t.h===1?'P · Echo inside the ring':(index+1)+'/3 · '+bearing(at.x-p.x,at.z-p.z)+echoHeight(at.y-p.y))+' · '+Math.ceil(left)+' s';
}
// Sola's tusk, in her bind-pose frame (side, up, forward). The root sits inside the rostrum, 5 cm behind the skin, slightly left of
// the midline and above the mouth line (tests/gear-fit.cjs checks it against both glbs); it points along the body axis with a small
// upward angle and drifts a little outwards to the left. It hangs on the Melon bone (z > .9 in gearBones), so it moves with the head.
const SOLA_TUSK_ROOT=[-.062,.045,1.41],SOLA_TUSK_LENGTH=[0,.95,1.25,1.55];
function solaTuskSpec(lv){
 return {anchor:SOLA_TUSK_ROOT,dir:[-.02,.07,1],length:SOLA_TUSK_LENGTH[Math.max(1,Math.min(3,lv))],radius:.048,tip:.005,turns:2.5,rings:28,sides:8,bands:lv};
}
// The tusk axis in bind-pose space at body length z (for the suits that open a port for it) and whether the tooth is worn.
function solaTuskAxis(z){
 const s=solaTuskSpec(1),t=(z-s.anchor[2])/s.dir[2];
 return [s.anchor[0]+s.dir[0]*t,s.anchor[1]+s.dir[1]*t,z];
}
function solaWearsTusk(){return gear(0)>0}
// Height of the back under the Diving bell for each suit (the plates and crystals the dome sits on).
const BELL_RIDE={tide:.60,breaker:.72,arc:.72,frost:.78,thermal:.60,lumen:.60,volt:.60};
// Trailing edge of the pectoral flipper at fraction t of its span: x, y and z in the bind pose (same curves as tools/sola.cjs).
function finEdge(t){
 const g=Math.sqrt(1-.996*t**3),chord=(.165+.065*Math.sin(Math.PI*t*.85))*g;
 return [.36+.7*t,-.15-.24*t+.11*t**3-.12*chord,.10-.24*t**1.4-chord];
}
// Equipped gear is drawn on the body. Metal is always brass; the glowing inlay takes the grade colour
// (brass, opal, sunstone), and the number of inlays or blades equals the item level. `at` maps local
// (side, up, forward) to world space, as in drawPlayer and drawMote.
function drawForgeGear(at,angle){
 if(choir||!forge)return;
 const brass='#c1a174',brassDark='#7f6a4c',still=preferences.motion;
 const glow=lv=>mineralColors[Math.max(0,lv-1)];
 let lv=gear(0);
 if(lv){ // Breaker tooth: a narwhal tusk, the left upper tooth, leaving the front of the rostrum and pointing ahead
  drawTusk(at,angle,economy||preferences.quality==='fast',0,solaTuskSpec(lv),glow(lv),1.3);
 }
 lv=gear(1);
 if(lv){ // Diving bell: a brass dome on the back with a lamp and a hose to the blowhole
  // `ridge` is the height of the back under the dome: bare skin is .52 at z -.05; plates and crystals raise it per suit
  const ridge=BELL_RIDE[suit]??.60,vent=solaSkin(.745,0,.004)[1];       // the hose ends on the blowhole
  mesh(...at(0,ridge+.04,-.05),.17,.12,.22,[brass,brassDark,'#4d4a4b'],angle,14,surface.metal);
  mesh(...at(0,ridge+.07,.12),.07,.06,.04,['#d9faff',glow(lv)],angle,10,surface.light);
  branch(at(0,ridge,.14),at(0,ridge+.05,.44),.017,.017,brassDark,6,surface.metal);
  branch(at(0,ridge+.05,.44),at(0,vent,.745),.017,.015,brassDark,6,surface.metal);
  for(let i=0;i<lv;i++)mesh(...at(0,ridge+.15,-.18+i*.07),.028,.02,.028,[glow(lv)],angle,5,surface.light);
 }
 lv=gear(2);
 if(lv){ // Ribbon blades: pennants trailing from each pectoral fin, longer with level
  for(const side of [-1,1])for(let r=0;r<lv;r++){
   // Flat pennant strips lying in the fin plane: each segment is a quad whose width tapers toward the tip.
   // each pennant starts on the trailing edge of the flipper (finEdge), one further out per level
   const [ex,ey,ez]=finEdge(.25+.22*r);
   let x=side*ex,y=ey+.006,z=ez,width=.06;
   for(let k=1;k<=5;k++){
    const wave=still?0:.06*Math.sin(time*5.5+k*1.1+r+side);
    const nx=side*(ex+.03*k)+wave,ny=y+.015*Math.sin(k+r),nz=z-.2,nw=width*(1-k/6.5);
    polygon([at(x-width,y,z),at(nx-nw,ny,nz),at(nx+nw,ny,nz),at(x+width,y,z)],k%2?glow(lv):brass,null,null,k%2?surface.light:surface.metal);
    x=nx;y=ny;z=nz;width=nw;
   }
  }
 }
 lv=gear(3);
 if(lv){ // Slip vanes: swept blades along the peduncle, trading drag for control
  for(const side of [-1,1])for(let i=0;i<lv;i++){
   const z=-.78-i*.2,root=skinPt(side,z,72,-.012),tip=[root[0]+side*(.26+.04*i),root[1]+.10,z-.17];   // roots sunk into the stock
   branch(at(...root),at(...tip),.034,.008,brass,6,surface.metal);
   branch(at(...skinPt(side,z-.07,66,-.005)),at(...tip),.012,.006,glow(lv),5,surface.light);
  }
 }
 lv=gear(4);
 if(lv){ // Listening glass: a flared horn and a lens on each side of the melon
  for(const side of [-1,1]){
   branch(at(side*.40,.26,.72),at(side*.60,.28,.88),.025,.085,brass,10,surface.metal);
   mesh(...at(side*.615,.285,.89),.018+.004*lv,.082,.082,['#d9faff',glow(lv)],angle,10,surface.light);
  }
 }
 lv=gear(5);
 if(lv){ // Beacon prism: a cut gem on a short chain from the collar
  const swing=still?0:.025*Math.sin(time*2.3);
  // (the chain hangs from the front edge of the scarf on the right flank; the gem rests against the skin below it)
  const hook=skinPt(1,.23,60,.02),gem=skinPt(1,.24,88,.075);
  branch(at(...hook),at(gem[0]+swing,gem[1]+.05,gem[2]),.006,.006,brassDark,4,surface.metal);
  mesh(...at(gem[0]+swing,gem[1],gem[2]),.045,.075,.045,[glow(lv),'#ffffff'],angle,6,surface.light);
 }
}
// Mote carries the same lens: a small ring of glass, or the prism, above its head.
function drawMoteLens(at,angle){
 const lv=gear(4)||gear(5);
 if(!lv||choir||!forge||moteDist(buddy,cam)>23)return;
 const colour=mineralColors[lv-1];
 if(!gear(4)){
  const bob=preferences.motion?0:.02*Math.sin(time*2.6);
  mesh(...at(0,.2+bob,.12),.032,.055,.032,[colour,'#ffffff'],angle,6,surface.light);
 }else{
  for(let k=0;k<12;k++){
   const a=k*TAU/12,b=(k+1)*TAU/12,r=.07;
   branch(at(Math.sin(a)*r,.17,.12+Math.cos(a)*r),at(Math.sin(b)*r,.17,.12+Math.cos(b)*r),.008,.008,k%3?'#d3a665':colour,4,k%3?surface.metal:surface.light);
  }
 }
}
