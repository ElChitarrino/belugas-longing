'use strict';
// Persistent companion training and transient swimming state are kept separate.
let training,loot,mote,claimed;
// Mote is found, not given: a fresh voyage starts with moteFound=false (see newVoyage in tutorial.js and
// moteNook below). reset() and every older save count as "already found", so nothing else changes for them.
let moteFound=true;
const moteHere=()=>moteFound||!!choir;
function setMoteFound(found){
 moteFound=!!found;
 if(document.body?.dataset)document.body.dataset.mote=moteFound?'present':'absent';
}
const moteDist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mt=(en,de)=>preferences.language==='de'?de:en;
const moteLevel=()=>1+training.lamp+training.fins+training.guard+training.pulse+training.mend+training.zap;
const moteRange=()=>14+3*gear(5)+training.lamp*6+3*perk('beacon')+(training.focus===1?6:0);
const moteSpeed=()=>9+training.fins*4;
const moteCost=k=>moteLevel()===1?0:[4,9,16][training[k]];
function restoreMote(save={}){
 const valid=(n,max=3)=>Number.isSafeInteger(n)&&n>=0?Math.min(n,max):0;
 training={focus:valid(save.finds,1e7)>=5?valid(save.focus,4):0,pulse:valid(save.pulse),recharge:Math.min(24,Math.max(0,Number(save.recharge)||0)),lamp:valid(save.lamp),fins:valid(save.fins),mend:valid(save.mend),zap:valid(save.zap),guard:valid(save.guard),finds:valid(save.finds,1e7),mode:valid(save.mode,2),cool:Math.min(60,Math.max(0,Number(save.cool)||0))};
 loot=Array.isArray(save.loot)?save.loot.filter(d=>d&&[d.x,d.y,d.z].every(Number.isFinite)&&valid(d.amount,50)===d.amount&&d.amount>0):[];
 claimed=new Set(Array.isArray(save.claimed)?save.claimed:[]);
 setMoteFound(save.found!==false);
 resetMote();
}
function moteSave(){return {...training,loot,claimed:[...claimed],found:moteFound}}
function resetMote(){
 mote={vx:0,vy:0,vz:0,regroup:0,legAge:0,side:1,steer:0,stuck:0,retry:0,shock:0,yaw:2.55,pitch:0,bank:0,speed:0,beat:0,scan:0,target:null,interest:null,phase:0,flash:0,receipt:'',shield:0,trail:0};
 Object.assign(buddy,moteHere()?{x:p.x+1.6,y:Math.min(99.4,p.y+.4),z:p.z+.4}:{x:moteNook.x,y:moteNook.y+.15,z:moteNook.z});
}
function dropBounty(e){
 const id=e.sentinel?[choir.song,choir.leg,choir.index,enemies.indexOf(e)].join('/'):null;
 if(id&&claimed.has(id))return;
 if(id)claimed.add(id);
 const amount=e.sentinel?(e.maxHp>=10?5:2):e.boss?10+e.sector*3:e.kind==='orca'?8:eliteLead(e)?5:2;
 loot.push({x:e.x,y:Math.min(99.35,Math.max(e.y+.32,bottomAt(e.x,e.z)+.7)),z:e.z,amount,ore:yieldOre(e)});
 mote.scan=0;
}
// Mending glow: while Sola is hurt and Mote is within 10 m, Mote restores one health every [30, 20, 12] s.
const moteMendEvery=()=>[0,30,20,12][training.mend]||0;
function moteMend(dt){
 if(!moteHere()||!training.mend||health<=0||health>=vitality||moteDist(buddy,p)>10){mote.mendT=0;return false}
 mote.mendT=(mote.mendT||0)+dt;
 if(mote.mendT<moteMendEvery())return false;
 mote.mendT=0;health=Math.min(vitality,health+1);
 mote.flash=1.7;mote.receipt=mt('Mending glow · +1 health','Heilender Schimmer · +1 Leben');
 sparks(p.x,p.y,p.z,'#ff947a',10);tone(620,1180,.3,.05);updateHud();
 return true;
}
// Shock: every [8, 6, 4] s Mote zaps the nearest fighting foe within 9 m of itself for rank 1 to 3 damage
// (Tide Force and the other damage modifiers apply, like for every hit). Calm creatures are left alone.
const moteZapEvery=()=>[0,8,6,4][training.zap]||0;
function moteZap(dt){
 if(!moteHere()||!training.zap)return false;
 mote.zapT=Math.max(0,(mote.zapT||0)-dt);
 if(mote.zapT>0)return false;
 let foe=null,best=9;
 for(const e of enemies){
  if(!e.hp||e.sentinel||!(e.wind>0||e.lunge>0||e.alert>0||e.provoked||e.boss))continue;
  const d=moteDist(buddy,e);
  if(d<best&&moteDist(p,e)<16&&clearWater(buddy,e,d)){best=d;foe=e}
 }
 if(!foe)return false;
 mote.zapT=moteZapEvery();
 const dx=foe.x-buddy.x,dz=foe.z-buddy.z,len=Math.hypot(dx,dz)||1;
 for(let i=1;i<4;i++){const u=i/4;sparks(buddy.x+(foe.x-buddy.x)*u,buddy.y+(foe.y-buddy.y)*u,buddy.z+(foe.z-buddy.z)*u,'#9ff4ff',2)}
 hit(foe,training.zap,dx/len,dz/len);
 mote.shock=.5;mote.flash=1.7;mote.receipt=mt('Shock · '+training.zap+' damage','Schock · '+training.zap+' Schaden');
 tone(1480,300,.2,.05);
 return true;
}
function moteShield(){
 if(!moteHere()||!training.guard||training.cool>0||breath<=0||health>2)return false;
 training.cool=[0,60,40,24][training.guard];hurt=1.35;mote.shield=1;
 sparks(p.x,p.y,p.z,'#a3faee',18);tone(470,940,.38);
 announce(mt('Mote shielded you','Mote hat dich geschützt'),2);saveCampaign();return true;
}
function moteCollect(d,byFish){
 if(d===lostPearls){lostPearls=null;if(route==='pearls')route=''}
 else if(d.amount){
  const i=loot.indexOf(d);if(i<0)return;loot.splice(i,1);
 }else{
  if(d.collected||health>=vitality)return;
  d.collected=true;const healed=Math.min(vitality-health,byFish&&training.guard>=2?3:2);health+=healed;
  mote.healed=healed;
 }
 if(d.amount)pearls+=d.amount;
 if(byFish){training.finds++;mote.regroup=.86;mote.side*=-1;}
 mote.receipt=(byFish?'Mote':'Sola')+'  ·  '+(d.amount?'+'+d.amount+mt(' pearls',' Perlen'):'+'+mote.healed+mt(' health',' Leben'));
 if(d.amount)mote.receipt+=addOre(d.ore);
 mote.flash=2.5;mote.scan=0;mote.target=null;
 sparks(d.x,d.y,d.z,d.amount?'#ffe5a2':'#ff947a',10);tone(byFish?730:490,1100,.22,.05);
 updateHud();saveCampaign();
}
function chooseMoteTarget(){
 let best=Infinity,goal=null,interest=null,closest=35;
 const check=(d,weight)=>{
  if(mote.retry>0&&d===mote.avoid)return;
  const distance=moteDist(p,d);
  if(distance>moteRange()+(d===mote.target?7:0))return;
  const score=weight+moteDist(buddy,d)-(d===mote.target?4:0);
  if(score<best){goal=d;best=score}
 };
 if(health<vitality)for(const d of healthDrops)if(!d.collected)check(d,health<=Math.ceil(vitality*.3)?-100:-12);
 if(lostPearls)check(lostPearls,-40);
 for(const d of loot)check(d,0);
 if(mote.regroup>0&&health>2&&moteDist(buddy,p)>3.4)goal=null;
 if(goal!==mote.target){mote.legAge=0;mote.steer=0}
 mote.target=goal;
 mote.threat=null;
 if(!goal)for(const e of enemies)if(e.hp&&e.wind>0&&near(e,10)&&(!mote.threat||e.wind<mote.threat.wind))mote.threat=e;
 function notice(d,label){
  const dist=moteDist(d,p);
  if(dist<closest){closest=dist;interest={...d,label}}
 }
 if(!choir&&!goal&&training.mode===0){
  const light=nextLight();if(light)notice(light,'Night watch');
  for(const d of oceanFinds)if(!d.taken)notice(d,d.label);
  for(const d of seeds)if(!d.taken)notice(d,'Glowstar');
  records.forEach((d,i)=>{if(!foundRecords.includes(i))notice(d,'Record')});
  annexes.forEach((a,i)=>{if(a.chapter<=unlockedSector()&&annexProgress[i].step<3)notice(a.entry,a.name)});
 }
 mote.interest=interest;
}
function swimMote(dt,inPlume){
 if(!moteHere()){moteAbsent(dt);return;}
 training.cool=Math.max(0,training.cool-dt*(1+(training.focus===2?.35:0)));training.recharge=Math.max(0,training.recharge-dt*(1+(training.focus===4?.4:0)));
 mote.legAge+=dt;
 for(const key of ['shock','retry','regroup'])mote[key]=Math.max(0,mote[key]-dt);
 mote.flash=Math.max(0,mote.flash-dt);mote.shield=Math.max(0,mote.shield-dt);
 moteMend(dt);moteZap(dt);
 if((mote.scan-=dt)<=0){mote.scan=.17;chooseMoteTarget()}
 const order=lampOrder();
 const target=mote.target,pace=Math.min(1,swimSpeed/8),close=training.mode===1;
 mote.phase+=dt*(close?.64:.93+pace*.32);
 const t=mote.phase;
 let aim=target;
 if(!aim){
  const side=close?1.45+Math.sin(t)*.25:Math.cos(t)*(3.1-pace*.9);
  aim={x:p.x+side,y:p.y+.85+Math.sin(t*1.82)*.56,z:p.z+(close?.35:1.65+Math.sin(t)*1.6)+pace*.5};
  if(training.mode===2&&objective&&!objective.freeSwim){
   const destination={x:objective.x,y:objective.y??p.y,z:objective.z};
   const factor=Math.min(.84,6/Math.max(.1,moteDist(destination,p)));
   for(const k of ['x','y','z'])aim[k]=p[k]+(destination[k]-p[k])*factor;
   aim.x+=.7*Math.sin(t);aim.y+=.42;
  }
 }
 if(!target){
  if(mote.regroup>0||mote.threat){
   const side=mote.threat&&mote.threat.x>p.x?-1:1;
   aim={x:p.x+side*1.28,y:p.y+1.08,z:p.z-.32};
  }else if(!close&&training.mode===0&&pace<.28&&mote.interest){
   const w=Math.min(.68,4.2/Math.max(1,moteDist(p,mote.interest)))*(.54+.46*Math.sin(t*.75));
   for(const k of ['x','y','z'])aim[k]=approach(aim[k],mote.interest[k],w);
  }
  aim.x+=p.vx*.21;aim.y+=p.vy*.14;aim.z+=p.vz*.21;
 }
 if(order&&(!target||health>2))aim=order;
 aim={...aim,y:Math.min(99.52,Math.max(bottomAt(aim.x,aim.z)+.21,aim.y))};
 const dx=aim.x-buddy.x,dy=Math.min(seaLevel-.48,aim.y)-buddy.y,dz=aim.z-buddy.z;
 const dist=Math.hypot(dx,dy,dz),speed=Math.min(dist*5.2,target?Math.max(moteSpeed(),(dist-moteRange())*3):Math.max(6,swimSpeed+5,dist*2.7));
 glideMote(aim,dt,Math.min(speed,32));
 const heading=Math.atan2(mote.vx,mote.vz),turn=Math.atan2(Math.sin(heading-mote.yaw),Math.cos(heading-mote.yaw));
 const blend=1-Math.exp(-7*dt);
 if(dist>.06)mote.yaw+=turn*blend;
 mote.pitch=approach(mote.pitch,Math.max(-.84,Math.min(.84,Math.atan2(dy,Math.hypot(dx,dz)))),blend);
 mote.bank=approach(mote.bank,Math.max(-.45,Math.min(.45,-turn*.4)),blend);
 mote.speed=approach(mote.speed,speed,blend);mote.beat+=dt*(4+Math.min(14,speed)*1.25);
 if(target&&mote.target===target&&moteDist(buddy,target)<.72&&clearWater(buddy,target,moteDist(buddy,target)))moteCollect(target,true);
 for(let i=loot.length-1;i>=0;i--)if(near(loot[i],1.05))moteCollect(loot[i],false);
 if(lostPearls&&near(lostPearls,1.25))moteCollect(lostPearls,false);
 if(health<vitality)for(const d of healthDrops)if(!d.collected&&near(d,1.35))moteCollect(d,false);
 if((mote.trail-=dt)<=0&&speed>4&&buddy.y<99){
  mote.trail=.17;airBubbles.push({position:[buddy.x,buddy.y,buddy.z],drift:[0,.42,0],age:0,life:.65,radius:.055,phase:t});
 }
 if(mote.scan>.15||mote.flash>2.47){
  const d=target||mote.interest;
  const action=mote.threat&&training.pulse&&!training.recharge?mt('P · Disrupt','P · Stören'):target?(target.amount?mt('Fetching pearls','Sammelt Perlen'):mt('Fetching a heart','Holt ein Herz')):d?.label||[mt('Exploring','Erkundet'),mt('Alongside','An deiner Seite'),mt('Guiding','Führt dich')][training.mode];
  const hint=mote.flash?mote.receipt:inPlume?mt('Thermal lift · Stamina recovering','Auftrieb · Ausdauer steigt'):action+(d?' · '+Math.round(moteDist(p,d)*5)+' m '+bearing(d.x-p.x,d.z-p.z):'');
  byId('moteBtn').dataset.state=target?'fetch':mote.threat?'guard':'idle';
  uiText(byId('buddyLine'),hint);
  uiText(byId('moteState'),'Mote  ·  Lv '+moteLevel()+(training.guard?'　◇ '+(training.cool?Math.ceil(training.cool)+'s':mt('Ready','Bereit')):''));
 }
}
function drawBounty(){
 for(const d of loot){
  if(!attends(d.x,d.y,d.z,1,90))continue;
  const y=d.y+.13*Math.sin(time*3+d.z);
  mesh(d.x,y,d.z,.24,.24,.24,[mineralColors[d.ore]||'#fffde0',d.ore===2?'#de6187':d.ore===1?'#4596d7':'#ffe598','#925747'],0,11,surface.light);
  for(let i=0;i<3;i++){
   const a=time*2+i*TAU/3;
   mesh(d.x+.4*Math.cos(a),y+.2*Math.sin(a*2),d.z+.4*Math.sin(a),.047,.047,.047,['#ffefb5'],0,5,surface.light);
  }
 }
 if(mote.shield>0)for(let j=0;j<3;j++)drawPressureRing(p.x,p.y+(j-1)*.48,p.z,1.45+(1-mote.shield)*2,false,waterColor('#76f0ec',mote.shield*.75));
}
function trainMote(key){
 if(!['lamp','fins','guard','pulse','mend','zap'].includes(key)||training[key]>=3)return false;
 const cost=moteCost(key);if(pearls<cost)return false;
 noteVoyage("upgrades");pearls-=cost;training[key]++;mote.flash=1.7;mote.receipt=mt('Upgrade learned','Aufwertung gelernt');
 if(key==='guard')training.cool=0;
 updateHud();saveCampaign();tone(510,1050,.4);return true;
}
function openMote(){
 if(mode!=='play')return;
 const rank=moteLevel(),de=preferences.language==='de';
 const modes=de?['Erkunden','Begleiten','Führen']:['Explore','Stay close','Lead'];
 const details=[
  mt('Circles Sola and looks for nearby finds.','Umkreist Sola und sucht nach Funden.'),
  mt('Swims at Sola’s side between pickups.','Bleibt zwischen Funden an Solas Seite.'),
  mt('Swims ahead toward the active objective.','Schwimmt in Richtung des aktiven Ziels.')
 ];
 const rows=[
  ['lamp',mt('Lantern','Laterne'),mt('Pickup range and light','Suchradius und Licht'),[70,100,130,160],' m'],
  ['fins',mt('Fins','Flossen'),mt('Retrieval speed','Sammeltempo'),[45,65,85,105],' m/s'],
  ['guard',mt('Light shield','Lichtschild'),mt('Guards you once you are down to 2 health. Rank II: hearts heal 2.','Schützt dich, sobald du nur noch 2 Leben hast. Rang II: Herzen heilen 2.'),[mt('Off','Aus'),60,40,24],' s'],
  ['pulse',mt('Resonance','Resonanz'),mt('P interrupts a nearby charging foe, except bosses.','P stoppt einen nahen Angriff, außer bei Bossen.'),[mt('Off','Aus'),24,16,10],' s'],
  ['mend',mt('Mending glow','Heilender Schimmer'),mt('Mote heals 1 health while you are hurt and it is near.','Mote heilt 1 Leben, solange du verletzt bist und es nah ist.'),[mt('Off','Aus'),30,20,12],mt(' s per heart',' s pro Herz')],
  ['zap',mt('Shock','Schock'),mt('Mote zaps a nearby fighting foe. Damage grows with each rank.','Mote schockt einen nahen Gegner im Kampf. Der Schaden steigt mit jedem Rang.'),[mt('Off','Aus'),mt('1 damage · 8 s','1 Schaden · 8 s'),mt('2 damage · 6 s','2 Schaden · 6 s'),mt('3 damage · 4 s','3 Schaden · 4 s')],'']
 ];
 const view=([k,name,desc,values,unit])=>{
  const n=training[k],cost=moteCost(k),value=i=>values[i]+(typeof values[i]==='number'?unit:'');
  const label=n===3?mt('Max level','Maximum'):cost?mt('Train · ','Trainieren · ')+cost+mt(' pearls',' Perlen'):mt('Train · free','Trainieren · gratis');
  const short=n<3&&cost>pearls?mt('Needs '+(cost-pearls)+' more pearls','Es fehlen '+(cost-pearls)+' Perlen'):'';
  return '<article class="mote-card" data-upgrade="'+k+'"><header><span class="mote-icon">'+svgGlyph(k)+'</span><strong>'+name+'</strong>'+pips(n,3)+'</header><p class="desc">'+desc+'</p>'+
   '<div class="now"><span>'+mt('Now','Jetzt')+' <b>'+value(n)+'</b></span><span>'+(n<3?mt('Next','Danach')+' <b>'+value(n+1)+'</b>':'')+'</span></div>'+
   '<button type="button" class="primary" data-train="'+k+'" aria-label="'+name+' · '+label+'" '+(n===3||cost>pearls?'disabled':'')+'>'+label+'</button><small class="short">'+short+'</small></article>';
 };
 const focusNames=['Pathfinder','Guardian','Stormlight','Resonator'];
 const specialties=['30 m more pickup range','Shield recharges 35% faster','Disrupt adds 1 damage','Pulse recharges 40% faster'];
 const focusUI=training.finds<5?'<p class="fine">Bond · '+training.finds+'/5 pickups to unlock a specialty.</p>':'<h3>Bond · Choose one specialty</h3><div class="orders" role="group">'+focusNames.map((name,i)=>'<button type="button" data-focus="'+(i+1)+'" aria-pressed="'+(training.focus===i+1)+'">'+name+'</button>').join('')+'</div><p class="orderInfo">'+(specialties[training.focus-1]??'Change freely between dives.')+'</p>';
 const body='<div class="moteCard"><img class="mote-art" src="'+byId('moteImage').src+'" alt="" width="96" height="96"><div class="mote-info"><div class="mote-stats"><span class="chip">'+mt('Level ','Stufe ')+rank+'</span><span class="chip">'+pearls+mt(' pearls',' Perlen')+'</span><span class="chip">'+training.finds+mt(' pickups',' Funde')+'</span></div><p>'+mt('Mote collects pearls and lost treasure in every mode. Hearts come first when health is low.','Mote sammelt in jedem Modus Perlen und verlorene Schätze. Bei wenig Leben haben Herzen Vorrang.')+'</p></div></div>'+
 '<h3>'+mt('Behaviour','Verhalten')+'</h3><div class="orders" role="group">'+modes.map((name,i)=>'<button type="button" data-mode="'+i+'" aria-pressed="'+(i===training.mode)+'">'+name+'</button>').join('')+'</div><p class="orderInfo">'+details[training.mode]+'</p>'+focusUI+'<h3>'+mt('Upgrades','Aufwertungen')+'</h3><div class="training">'+rows.map(view).join('')+'</div>';
 page(mt('COMPANION　 /　 LANTERNFISH','BEGLEITER　 /　 LATERNENFISCH').toUpperCase(),'Mote',body,[[mt('Resume','Weiter')],...(!choir&&nextLight()?[[mt('Track Night watch','Nachtwache verfolgen'),()=>{route='watch';echoFix=null;harbourRace=null;updateObjective();saveCampaign()}]]:[])]);
 book.dataset.view='mote';
 for(const b of book.querySelectorAll('[data-focus]'))b.onclick=()=>{
  training.focus=Number(b.dataset.focus);saveCampaign(true);openMote();book.querySelector('[data-focus="'+training.focus+'"]').focus()
 };
 for(const b of book.querySelectorAll('[data-train]'))b.onclick=()=>{
  if(trainMote(b.dataset.train)){openMote();book.querySelector('[data-train="'+b.dataset.train+'"]').focus()}
 };
 for(const b of book.querySelectorAll('[data-mode]'))b.onclick=()=>{
  training.mode=Number(b.dataset.mode);saveCampaign();openMote();book.querySelector('[data-mode="'+training.mode+'"]').focus();
 };
}
// Mote must be found first. The menu keeps its own function; this guard wraps it.
const openMoteMenu=openMote;
openMote=function(){
 if(!moteHere()){if(mode==='play')announce(mt('Find Mote first · Something is whistling near the wreck.','Finde zuerst Mote · Beim Wrack pfeift etwas.'),3);return;}
 openMoteMenu();
};
byId('moteBtn').onclick=openMote;

// The night watch. A ring of coupled chimes is scrambled by legal presses,
// so every arrangement has a solution even when the ring matrix is singular.
const watch=[
 ['The ferry bell',-5,9,14,4,[0,2],'The ferry stopped years ago. Mote still swims here every dusk to check for passengers.'],
 ['The pump keeper',7,20,116,5,[1,2,4],'A work song kept the pumps in time. Mote knows the part the keeper used to whistle.'],
 ['Window lights',-6,15,201,6,[0,1,3],'The windows blink back, one by one. Someone is counting the children home.'],
 ['Copper strings',5,32,280,7,[1,2,4,5],'Mote brushes a cable with his tail. The entire yard sings a low D.'],
 ['Last dispatch',-7,19,366,8,[0,3,4,6],'The freight crew left a message in the rhythm of their shift bell. Everyone made it aboard.'],
 ['The night watch',3,44,450,9,[0,1,3,5,8],'Six lanterns answer Mote. The ferry comes back with no engine, carried by a school of little lights.']
].map(([name,x,y,z,size,moves,story],i)=>({name,x,y,z,size,moves,story,i,id:'night-watch/'+i,label:'Night watch · '+name}));
const lightCount=()=>watch.reduce((n,b)=>n+Number(oceanHistory.has(b.id)),0);
function nextLight(){return moteHere()?watch.find(b=>b.i<=unlockedSector()+1&&!oceanHistory.has(b.id)):undefined}
function localLight(){return moteHere()?watch.find(b=>b.i<=unlockedSector()+1&&near(b,3.6)):undefined}
function chimeToggle(lights,k){
 for(const d of [-1,0,1]){
  const j=(k+d+lights.length)%lights.length;lights[j]=!lights[j];
 }
}
function scramble(b){
 const lights=Array(b.size).fill(true);for(const k of b.moves)chimeToggle(lights,k);
 return lights;
}
function chimeHint(lights){
 let best=null;
 for(let bits=1;bits<1<<lights.length;bits++){
  const copy=lights.slice(),steps=[];
  for(let i=0;i<lights.length;i++)if(bits&(1<<i)){chimeToggle(copy,i);steps.push(i)}
  if(copy.every(Boolean)&&(!best||steps.length<best.length))best=steps;
 }
 return best?.[0];
}
const chimeNotes=[293.66,329.63,369.99,440,493.88,554.37,587.33,659.25,739.99];
function soundChime(i){
 const hz=chimeNotes[i];tone(hz,hz,.87,.095);tone(hz*2.002,hz*2,.38,.026);
}
function lightReward(b){
 if(oceanHistory.has(b.id))return;
 oceanHistory.add(b.id);pearls+=5;gainXP(12);mote.flash=2;mote.receipt='+5 '+mt('pearls','Perlen');
 if(route==='watch')route='';
 if(lightCount()===watch.length)inventory.salve+=3;
 updateHud();saveCampaign();
}
function playWatch(b){
 function finish(){
  const all=lightCount()===watch.length;
  page('NIGHT WATCH　 /　 '+lightCount()+' OF 6',b.name,'<p>'+b.story+'</p><p><b>'+ (all?'Six lights restored · Mote’s golden tail unlocked':'Beacon restored')+'</b></p>',
   [['Resume'],['Train Mote',openMote],['Listen again',finish]]);
  const start=audio?.currentTime;
  if(start!==undefined&&!muted)for(let k=0;k<=b.i;k++){
   const hz=chimeNotes[[0,4,2,1,3,6][k]],o=audio.createOscillator(),v=audio.createGain(),at=start+k*.31;
   o.frequency.value=hz;v.gain.setValueAtTime(.001,at);v.gain.exponentialRampToValueAtTime(.085,at+.03);v.gain.exponentialRampToValueAtTime(.001,at+1.4);
   o.connect(v);v.connect(bus());o.start(at);o.stop(at+1.42);
  }
 }
 if(oceanHistory.has(b.id)){finish();return}
 const state=scramble(b);
 page('NIGHT WATCH　 /　 '+(b.i+1)+' OF 6',b.name,'<p>'+mt('Light up the whole ring. Each chime toggles its own light and both of its neighbours. The first and last chime are neighbours too.','Bring den ganzen Ring zum Leuchten. Jede Glocke schaltet ihr eigenes Licht und das ihrer beiden Nachbarn um. Auch die erste und die letzte Glocke sind Nachbarn.')+'</p><div id="chimes"><img alt="" src="'+byId('moteImage').src+'"></div><p id="watchStatus" aria-live="polite"></p><p><b>'+mt('Reward · 5 pearls and 12 XP','Belohnung · 5 Perlen und 12 EP')+'</b></p>',[['Ask Mote'],['Reset'],['Leave']]);
 const ring=byId('chimes'),buttons=[];
 function paint(hint=-1){
  buttons.forEach((el,i)=>{el.setAttribute('aria-pressed',String(state[i]));el.classList.toggle('suggested',i===hint);el.textContent=String(i+1);el.setAttribute('aria-label',mt('Chime ','Glocke ')+(i+1)+(state[i]?mt(' on',' an'):mt(' off',' aus')))});
  byId('watchStatus').textContent=hint<0?state.filter(Boolean).length+' / '+state.length+mt(' lit',' an'):'Mote nudges chime '+(hint+1)+'.';
 }
 state.forEach((v,i)=>{
  const el=document.createElement('button'),a=TAU*i/state.length;
  el.style.left=50+41*Math.sin(a)+'%';el.style.top=50-41*Math.cos(a)+'%';
  el.onclick=()=>{
   chimeToggle(state,i);soundChime(i);paint();
   if(state.every(Boolean)){lightReward(b);finish()}
  };
  buttons.push(el);ring.append(el);
 });
 const [hint,reset]=book.querySelectorAll('section button');
 hint.onclick=()=>paint(chimeHint(state));reset.onclick=()=>{state.splice(0,state.length,...scramble(b));paint()};
 paint();
}
function drawWatch(){
 for(const b of watch){
  if(b.i>unlockedSector()+1||!attends(b.x,b.y,b.z,3,125))continue;
  const {x,y,z}=b,on=oceanHistory.has(b.id),color=on?'#92ffdd':'#ffcb6a';
  const bob=y+Math.sin(time*1.2+b.i)*.15;
  const metal=['#866544','#be9565','#414353'];
  tower(x,bob-.95,z,.57,.17,metal,9);
  tower(x,bob+.58,z,.71,.19,metal,9,.89);
  for(let i=0;i<6;i++){
   const a=i*TAU/6,u=x+.54*Math.cos(a),v=z+.54*Math.sin(a);
   branch([u,bob-.86,v],[u,bob+.72,v],.044,.044,metal[1],4);
   const t=a+time*.42;
   mesh(x+1.4*Math.cos(t),bob+.23*Math.sin(t*3),z+1.4*Math.sin(t),.085,.085,.085,[color],0,6,surface.light);
  }
  mesh(x,bob,z,.4,.61,.4,[color,'#fffbdc',color],0,12,surface.light);
  drawPressureRing(x,bob-1,z,1.25+Math.sin(time*2)*.15,false,on?'#8cf7cdaa':'#ffdf997d');
 }
}
