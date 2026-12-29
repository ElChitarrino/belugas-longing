'use strict';
// Health is counted in tenths of the original four-point bar. Early foes take 1-2.
const baseVitality=6;
function reset(){
 tutorialReset();clearQuestBadges();
 trialRun=null;resetWild();resetGrowth();restoreForge();restoreLegacy();resetRig();resetSurge();resetLog();
 xpNotices.length=0;endCinema(false);feelReset();coachReset();
 clearSurf();
 inkClouds=[];
 audiblePod=null;podReply=null;swimmingShoals.clear();
 surfaceBreathArmed=false;breachArmed=false;airborne=false;
 tideWitches=[turtleShrine];turtleLead=null;dolphinJoined=turtleWard=false;dolphinReady=0;Object.assign(dolphin,dolphinCove,{angle:0,pitch:0,beat:0});dolphinTrail.length=0;
 pulse=null;lastSweep=[];echoFix=null;clearMarkers();pingWait=0;dodgeReward=false;relicLog.clear();if(typeof tnReset==='function')tnReset();if(typeof hzReset==='function')hzReset();if(typeof shieldReset==='function')shieldReset();if(typeof echoReset==='function')echoReset();
 ports.clear();homeHarbour='';raceBests.clear();harbourRace=null;route='';visibleIslands=[];horizonChunks.clear();cityCache.clear();nearbyCities=[];splashes=[];swimWake=[];airBubbles=[];wakeActive=false;oceanChunks.clear();oceanCenter='';oceanHistory.clear();oceanFinds=[];oceanRocks=[];oceanSolids=[];
 breath=1;breathWarning=0;breathDamage=0;nextAmbient=0;dashSoundUntil=nextVentSound=0;nextSolaCall=time+12+Math.random()*12;if(ambience){ambience.nextVoice=ambience.nextMix=ambience.nextThreat=ambience.nextZone=0;ambience.heard=new WeakMap();}
 lock=null;waves=[];hitFeedback=0;impact=0;viewYaw=0;viewPitch=.34;cameraArm=9.0;manualYaw=0;manualPitch=0;dragLook=null;arenaIntro=false;
 cancelFire();
 Object.assign(p,spawn); Object.assign(cam,{x:0,y:5.7,z:-9});
 enemies=enemiesAt.map(([x,z,y,kind,sector=-1,boss=false],i)=>{
  const elite=kind==='barracuda'&&x===6&&z===31;
  const hp=elite?4:boss||kind==='monsterfish'?(bossHpTable[sector]??24):i===3?9:kind==='orca'?5:kind==='shark'||kind==='diver'?3:2;
  return {x,y,z,homeX:x,homeY:y,homeZ:z,kind,sector,boss,elite,maxHp:hp,hp,angle:i,flash:0,wind:0,lunge:0,cool:0,ax:0,ay:0,az:0};
 });
 // Keep teaching health, bosses and Brassfin unchanged.
 for(const e of enemies)if(e.sector>=0&&!e.boss){
  const index=Math.max(0,[15,23,32,45,51].indexOf(e.z-chapters[e.sector].start));
  assignRole(e,[0,12,1,18,24,7,13,3,19,25,20,14,2,21,26,10,15,4,22,27,11,16,5,23,28][e.sector*5+index],3+e.sector*5);
 }
 assignRole(enemies[0],18,1);enemies[0].hp=enemies[0].maxHp=2;
 assignRole(enemies[1],12,2);assignRole(enemies[2],19,3);
 for(const e of enemies)tuneEnemy(e);
 foundRecords=[];annexProgress=annexes.map(()=>({step:0}));surveyVisible=false;surveyMode=0;byId('survey').hidden=true;byId('survey').classList.remove('chart');chartReset();Object.assign(buddy,{x:p.x+1.6,y:p.y+.4,z:p.z});chapter=-1;progress=chapters.map(()=>({briefed:false,done:[],over:false,rescued:false}));arc=false;spawnPoint=null;escort=null;optionalHint='';
 seeds=starSites.map(([x,z,y])=>({x,z,y,taken:false}));
 healthDrops=[];regularDefeats=0;restoreMote();
 xp=0;ranks={hull:0,force:0,current:0};inventory={salve:0,air:0,force:0,current:0};
 openedCaches=new Set();powerUps={force:0,current:0};updatePowers(0);
 health=baseVitality;vitality=baseVitality;checkpoint=false; attack=0; attackCooldown=0; hurt=0;
 particles=[]; shots=[];cutterRounds=[]; toastTimer=0; stamina=100; staminaDelay=0; suit='tide'; breaker=false; frost=false; resetSuitFx(); gateOpen=false;
 metNera=false; metOllo=false; dodge=0; pearls=0; lostPearls=null; dialog=null;boost=0; trail=0; ward=false;
 swimYaw=0;swimSpeed=0;gait=0;byId('toast').style.opacity=0; updateHud();
}
byId('rigDial').onclick=()=>{if(mode==='play'){press('KeyQ');keys.delete('KeyQ')}};
function updateInstruments(){
 const rig=byId('rigDial'),signature=suit+preferences.language;
 const swap=ownedSuits().length>1;if(rig.hidden===swap)rig.hidden=!swap;
 if(rig.dataset.id!==signature){
  rig.dataset.id=signature;
  uiText(byId('rigName'),suits[suit].name);
  byId('rigShape').setAttribute('d',suitGlyph(suit));
 }
 hudTick();
}
function updateZone(){
 if(choir){uiText(byId("zone"),songs[choir.song][0]+" · "+(choir.leg+1)+" / "+choir.order.length);return;}
 if(tutorialActive){uiText(byId("zone"),mt('Before the flood · Nursery reef','Vor der Flut · Kinderriff'));return;}
 const port=nearbyCities.find(c=>Math.abs(p.x-c.x)<26&&Math.abs(p.z-c.z)<26&&Math.abs(p.y-c.y)<45);
 const station=chapters.find(c=>near(c.briefing,18)||near(c.seal,18)||near(c.rescue,18)||c.tasks.some(t=>near(t,18)));
 const name=station?station.name:port?port.name:offshore(p.x,p.z)>0?'Offshore · '+habitats[habitatAt(p.x,p.z)].name+zoneLabel(p.x,p.z):chapter<0?'01 / 06 · Lowmarket':String(chapter+2).padStart(2,'0')+' / 06 · '+chapters[chapter].name;
 if(originalUi.get(byId('zone'))!==name)uiText(byId('zone'),name);
}
function updateHud(){
 updateRank();
 const collected=seeds.filter(s=>s.taken).length;
 const healthBar=byId('healthBar');
 byId('healthArc').setAttribute('stroke-dasharray',(75*Math.max(0,health)/vitality)+' 100');
 byId('healthArc').setAttribute('stroke',health<=Math.max(1,Math.round(vitality*.25))?'#ff785f':'#ffe0a2');
 const ticks=byId('healthTicks');
 if(ticks.dataset.max!==String(vitality)){
  ticks.dataset.max=String(vitality);
  ticks.innerHTML=Array.from({length:Math.max(0,vitality-1)},(_,i)=>'<path d="M92 55h10" transform="rotate('+(135+270*(i+1)/vitality)+' 55 55)"/>').join('');
 }
 healthBar.firstElementChild.style.width=(health/vitality*100)+'%';
 healthBar.setAttribute('aria-valuenow',health);healthBar.setAttribute('aria-valuemax',vitality);
 {
  const low=vitality>1&&health<=Math.max(1,Math.round(vitality*.25));
  healthBar.dataset.low=String(low);healthBar.dataset.pulse=String(low&&!preferences.motion);
 }
 uiText(byId('healthValue'),health+' / '+vitality);
 uiText(byId('count'),tutorialActive?mt('Lesson '+(tut.step+1)+' / '+tutorialPlan.length,'Lektion '+(tut.step+1)+' / '+tutorialPlan.length):choir?pearls+' pearls · '+choir.song+' / 12 voices':pearls+' pearls · '+collected+' / '+seeds.length+' glowstars');
 updateZone();
 const rescued=progress.filter(c=>c.rescued).length;
 uiText(byId('rescues'),chapter<0||tutorialActive?'':rescued+' / 5 civilian groups rescued');
 updateObjective();

}
function announce(message,seconds=2.7){
 const toast=byId('toast'),fresh=!(toastTimer>0)||announce.last!==message;
 uiText(toast,message); toast.style.opacity=1; toastTimer=seconds; announce.last=message;
 // A new message replays the rise-in (ocean-ui.css); repeats of the showing message do not restart it.
 if(fresh&&toast.classList&&typeof toast.classList.remove==='function'){toast.classList.remove('rise');void toast.offsetWidth;toast.classList.add('rise');}
}
function overlay(next){
 const previous=mode;
 mode=next;
 byId('airDanger').hidden=next!=='play'||breath>0||p.y>=seaLevel-.9;
 document.body.dataset.screen=next;
 if(next!=='play'&&typeof loadGate!=='undefined'&&loadGate)loadGate.cancel();
 byId('pauseGoal').hidden=next!=='pause';
 const summary=byId('voyageSummary');
 summary.hidden=next!=='win';
 if(next==='win')uiText(summary,progress.filter(state=>state.rescued).length+' / '+chapters.length+' civilian groups rescued · '+foundRecords.length+' / '+records.length+' records recovered · '+ports.size+' ports visited');
 if(next==='pause'){
  uiText(byId('pauseGoalText'),objective?.label??'Explore the Lowmarket');
  uiText(byId('pauseGoalContext'),[originalUi.get(byId('zone')),originalUi.get(byId('direction'))].filter(Boolean).join('  ·  '));
 }
 document.body.classList.toggle('playing',next==='play');
 byId('screen').hidden=next==='play'; byId('hud').hidden=next!=='play';
 byId('hud').style.display=next==='play'?'':'none';
 keys.clear();releaseHelm();setHelmTools(false);cancelFire();sprintLatch=false;sprintFovReset();
 if(next!=='play')releaseMouse();
 byId('toast').style.opacity=next==='play'&&toastTimer>0?1:0;
 if(next!=='play'){endCinema(false);feelReset();}
 if(next==='play'){
  byId('play').blur();
  // Hold the first entry from the menu until the baked materials are final (renderer.js loadGate, simulation frozen in loop.js).
  if(previous==='menu'&&typeof loadGate!=='undefined'&&loadGate)loadGate.begin();
  // A fresh voyage opens with a short, skippable camera move and title card.
  if(previous==='menu'&&tutorialPending&&tutorialBegin())return;
  if(previous==='menu'&&!choir&&!cinema.on&&xp===0&&chapter<0&&!progress.some(c=>c.briefed)&&Math.hypot(p.x-spawn.x,p.z-spawn.z)<3)beginVoyageCinema();
  return;
 }
 const copy={
  menu:['The Lowmarket','Beluga’s Longing','The Lowmarket is under lockdown. The wardens control the air lines and decide who counts as prey. Follow the air lines through six sectors, free the captives, and bring down the Directorate.','Enter the Lowmarket'],
  pause:[choir?'The Lost Choir':'The Lowmarket','Paused',moteHere()?'Mote will be here when you’re ready.':mt('The water will wait for you.','Das Wasser wartet auf dich.'),'Resume'],
  win:['Signal received','The city heard you','The ledger is public and the gates are open. The refuge sings for Sola’s parents. Beyond the gates, the water is quiet at last.','Keep exploring']
 }[next];
 ['tag','title','subtitle','play'].forEach((id,i)=>uiText(byId(id),copy[i]));
 byId('controls').hidden=true;
 // Journal and Help live in the pause menu (Esc); the HUD has no pause button.
 byId('logBtn').hidden=byId('guideBtn').hidden=next!=='pause'||!!choir;
 if(next==='menu'){
  uiText(byId('play'),preferences.language==='de'?'Neue Reise':'New voyage');
  uiText(byId('regen'),preferences.language==='de'?'Welt neu generieren':'Regenerate world');
 }
 if(next==='menu'||next==='pause')byId('title').innerHTML='Beluga’s <em>Longing</em>';
 byId('regen').hidden=next!=='menu'&&next!=='win';
 byId('options').hidden=next==='win';
 byId('survey').hidden=next!=='play'||!surveyVisible;
 if(ambience)ambience.gate.gain.setTargetAtTime(next==='play'&&!muted?1:0,audio.currentTime,.12);
 const save=next==='menu'?latestGameSave():null;
 byId('continue').hidden=!save;
 byId('snapshots').hidden=next!=='menu'&&next!=='pause';
 uiText(byId('continue'),save?.campaign==='choir'?'Continue The Lost Choir':save?.data.progress?.[chapters.length-1]?.over?'Continue this voyage':'Continue campaign');
 (save?byId('continue'):byId('play')).focus({preventScroll:true});
}
