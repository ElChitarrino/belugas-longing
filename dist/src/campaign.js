'use strict';
function bossFor(c){return enemies.find(e=>e.sector===c.index&&e.boss);}
function newEscort(point,regroup=false){
 return {x:point.x,y:point.y,z:point.z,path:[],regroup,waiting:false,pinned:false,saveClock:0,savedAt:{x:point.x,y:point.y,z:point.z}};
}
function rescueGoal(){
 const c=chapters[chapter];
 if(!escort)return {...c.rescue,label:'Trace the civilian distress signal'};
 if(escort.waiting)return {...escort,label:'Rejoin the civilians and signal Follow'};
 if(escort.pinned)return {...escort,label:'Clear the patrol near the civilians'};
 if(escort.regroup)return {...escort,label:'Regroup with the civilians'};
 return {...c.briefing,label:'Escort the civilians to sector comms'};
}
function followRescue(dt){
 const e=escort,dist=Math.hypot(p.x-e.x,p.y-e.y,p.z-e.z);
 e.pinned=enemies.some(foe=>foe.hp&&Math.hypot(foe.x-e.x,foe.y-e.y,foe.z-e.z)<4);
 if(dist>18||e.path.length>=64){e.regroup=true;e.path.length=0;}
 if(dist<3.2)e.regroup=false;
 if(!e.regroup&&!e.waiting){
  const tail=e.path.at(-1)??e;
  if(Math.hypot(p.x-tail.x,p.y-tail.y,p.z-tail.z)>.65)e.path.push({x:p.x,y:p.y,z:p.z});
  // Follow the swimmer's turns around walls and through vertical openings.
  if(!e.pinned&&e.path.length&&dist>1.8){
   const next=e.path[0],x=next.x-e.x,y=next.y-e.y,z=next.z-e.z,d=Math.hypot(x,y,z);
   if(d<.13)e.path.shift();
   else{const step=Math.min(d,dt*(dist>8?10:8))/d;move(e,x*step,z*step,.33,y*step);}
  }else if(!e.pinned&&dist<1)e.path.length=0;
 }
 const hint=e.waiting?'Civilians holding here':e.pinned?'Civilians pinned down · Clear the patrol':e.regroup?'Regroup · Follow the civilian beacon':'Civilians following';
 if(hint!==optionalHint){optionalHint=hint;announce(hint,3);}
 e.saveClock+=dt;
 if(e.saveClock>=8){
  e.saveClock=0;
  if(Math.hypot(e.x-e.savedAt.x,e.y-e.savedAt.y,e.z-e.savedAt.z)>2){
   e.savedAt={x:e.x,y:e.y,z:e.z};saveCampaign();
  }
 }
}
function repairCourse(id){
 if(chapter<0||!progress[chapter].briefed||typeof id!=='string'||!/^repair\/[0-2]$/.test(id))return null;
 const t=chapters[chapter].tasks[Number(id.at(-1))];
 return progress[chapter].done.includes(t.id)?null:t;
}
function activeObjective(){
 if(chapter<0){
  if(!moteHere())return {...moteNook,label:'Find the whistling in the wreck'};
  if(!metNera)return {...npcSites[0],label:'Talk to Nera'};
  if(!metOllo)return {...npcSites[1],label:'Get Breaker from Ollo'};
  if(!gateOpen)return {...barricade,label:'Break the Lowmarket bulkhead'};
  if(!ward)return {...enemies[3],label:'Defeat the floodway warden'};
  return {...exit,label:'Open the refuge sluice'};
 }
 const c=chapters[chapter],state=progress[chapter];
 if(!state.briefed)return {...c.briefing,label:'Receive the sector briefing'};
 if(escort)return rescueGoal();
 if(storyFinished())return {x:p.x,y:p.y,z:p.z,label:'Open ocean',freeSwim:true};
 // A critical set piece (setpieces.js) takes over once the repairs are done, or at once when it was already started.
 const critical=typeof spCriticalGoal==='function'?spCriticalGoal(c):null;
 if(critical)return critical;
 const todo=c.tasks.filter(t=>!state.done.includes(t.id)).sort((a,b)=>
  Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z)-Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z))[0];
 if(todo)return todo;
 const boss=bossFor(c);
 return boss?.hp?{...boss,label:'Defeat '+c.boss}:{...c.seal,label:c.terminal};
}
function storyFinished(){return !!progress?.[chapters.length-1]?.over;}
function unlockedSector(){return storyFinished()?chapters.length-1:chapter;}
let objective;
function updateObjective(){
 if(choir){objective=choirGoal();uiText(byId("goal"),objective.label);updateQuestBadge();return;}
 if(tutorialActive){objective=tutorialGoal();uiText(byId("goal"),objective.label);syncObjectiveBadge();updateQuestBadge();return;}
 if(turtleLead&&leadRecovered(turtleLead)){turtleLead=null;if(route==='turtle')route='';}
 const signal=route.startsWith('crossing/')?crossingGoal():null;
 if(harbourRace){
  const r=harbourRace;
  objective={...r.gates[r.index],label:'Harbour run · Hoop '+(r.index+1)+' / '+r.gates.length};
 }else if(signal)objective=signal;
 else if(route.startsWith('repair/')&&!escort)objective=repairCourse(route)??activeObjective();
 else if(route.startsWith('setpiece/')&&typeof spGoalForRoute==='function'&&spGoalForRoute(route))objective=spGoalForRoute(route);
 else if(echoFix)objective={...echoFix,label:echoFix.name+' · Last known position'};
 else if(route==='watch'&&nextLight())objective=nextLight();
 else if(route==='turtle'&&turtleLead)objective={...turtleLead,label:turtleLead.guide+' · '+turtleLead.name};
 else if(route==='return'){
  objective={...returnPoint(),label:'Return point · '+(ports.get(homeHarbour)?.name??(chapter>=0?chapters[chapter].name:checkpoint?'Story checkpoint':'Starting waters'))};
 }else if(route.startsWith('mooring/')&&mooringDestination(route))objective=mooringDestination(route);
 else if(storyFinished()&&route.startsWith('beacon/')){
  const sector=chapters[Number(route.slice(7))];
  objective={...sector.rescue,label:sector.name+' · Rescue beacon'};
 }else objective=route==='rescue'&&chapter>=0&&!progress[chapter].rescued?rescueGoal():route==='pearls'&&lostPearls?{...lostPearls,label:mt('Recover '+lostPearls.amount+' lost pearls','Birg die '+lostPearls.amount+' verlorenen Perlen')}:ports.has(route)?harbourGoal(ports.get(route)):activeObjective();
 const goal=byId('goal');
 if(originalUi.get(goal)!==objective.label)uiText(goal,objective.label);
 syncObjectiveBadge();updateQuestBadge();
}
function openJournal(){
 if(choir){showScore();return;}
 if(mode!=='play')return;
 keys.clear();releaseHelm();setHelmTools(false);cancelFire();
 const body=byId('journalBody');
 body.replaceChildren();
 function journalRoute(id,title,description){
  const row=document.createElement('article'),heading=document.createElement('h3'),detail=document.createElement('p'),button=document.createElement('button');
  uiText(heading,title);uiText(detail,description);uiText(button,route===id&&!harbourRace&&!echoFix?'Following':'Set course');
  button.disabled=route===id&&!harbourRace&&!echoFix;uiLabel(button,'Follow '+title);
  button.onclick=()=>{echoFix=null;harbourRace=null;route=id;updateObjective();saveCampaign();byId('journal').close();};
  row.append(heading,detail,button);body.append(row);return row;
 }
 const hint=document.createElement('p');
 hint.textContent=mt('H turns you toward your objective. Swim with W, rise with Space, dive with C, and look around with the mouse (or right-drag).','H dreht dich zum Ziel. W schwimmt, Leertaste steigt auf, C taucht ab. Mit der Maus (oder mit gehaltener rechter Maustaste) siehst du dich um.');
 body.append(hint);
 if(typeof journalAlmanac==='function')journalAlmanac(body);
 journalRoute('',storyFinished()?'The ledger is public':'Main story',activeObjective().label);
 if(chapter>=0&&progress[chapter].briefed&&!escort){
  for(const t of chapters[chapter].tasks){
   const id='repair/'+t.id;
   if(!repairCourse(id))continue;
   const distance=Math.round(moteDist(t,p)*metersPerUnit);
   journalRoute(id,t.label,distance+' m '+bearing(t.x-p.x,t.z-p.z)+echoHeight(t.y-p.y));
  }
 }
 crossingJournal(body,journalRoute);
 if(typeof spJournal==='function')spJournal(body,journalRoute);
 if(typeof travelJournal==='function')travelJournal(body);
 if(typeof whalerJournal==='function')whalerJournal(body);
 const lamp=nextLight();
 if(lamp)journalRoute('watch','Night watch · '+lightCount()+' / 6',lamp.name+' · Restore the musical beacon with Mote. Earn 5 pearls and 12 XP.');
 else{
  const note=document.createElement('p');note.textContent='Night watch · '+lightCount()+' / 6 · '+(lightCount()===6?'Golden tail unlocked':'Reach the next sector to find another beacon.');body.append(note);
 }
 if(storyFinished()&&!escort){
  for(const sector of chapters){
   if(!progress[sector.index].rescued)journalRoute('beacon/'+sector.index,sector.name,'Rescue beacon');
  }
 }
 if(turtleLead)journalRoute('turtle',turtleLead.guide+' · '+turtleLead.name,chartDistance(turtleLead));
 writeEchoLog(body);
 const returnRow=journalRoute('return','Return point · '+(ports.get(homeHarbour)?.name??(chapter>=0?chapters[chapter].name:checkpoint?'Story checkpoint':'Starting waters')),chartDistance(returnPoint()));
 if(homeHarbour){
  const button=document.createElement('button');uiText(button,'Use story checkpoint');
  button.onclick=()=>{homeHarbour='';updateObjective();saveCampaign();byId('journal').close();};
  returnRow.append(button);
 }
 if(!storyFinished()&&chapter>=0&&progress[chapter].briefed&&!progress[chapter].rescued)journalRoute('rescue','Civilian rescue',rescueGoal().label);
 if(lostPearls)journalRoute('pearls','Lost pearls','Recover '+lostPearls.amount+' pearls where you fell.');
 for(const port of ports.values()){
  const portRow=journalRoute(port.id,port.name,harbourGoal(port).label.slice(port.name.length+3)+(raceBests.has(port.id)?' · Course best '+(raceBests.get(port.id)/100).toFixed(2)+' s':oceanHistory.has(port.id+'paid')?' · Harbour run open':''));
  const id='mooring/'+port.id,dest=mooringDestination(id);
  if(dest&&port.id!==homeHarbour){
   const button=document.createElement('button');uiText(button,'Course to mooring');uiLabel(button,'Course to mooring · '+port.name);
   button.disabled=route===id&&!harbourRace&&!echoFix;
   button.onclick=()=>{harbourRace=null;echoFix=null;route=id;updateObjective();saveCampaign();byId('journal').close();};
   portRow.append(button);
  }
 }

 if(!foundRecords.length&&!relicLog.size&&!ports.size){
  const text=document.createElement('p');uiText(text,'No records recovered yet. Look for civil record terminals throughout the city.');body.append(text);
 }else for(const index of foundRecords){
  const record=records[index];if(!record)continue;
  const article=document.createElement('article'),title=document.createElement('h3'),text=document.createElement('p');
  uiText(title,record.title);uiText(text,record.text);article.append(title,text);body.append(article);
 }
 if(relicLog.size){
  const heading=document.createElement('h3');uiText(heading,'Ocean relics · '+relicLog.size+' / '+relics.length);body.append(heading);
  for(const index of relicLog){
   const [name,line]=relics[index],article=document.createElement('article'),title=document.createElement('h3'),text=document.createElement('p');
   uiText(title,name);uiText(text,line);article.append(title,text);body.append(article);
  }
 }
 const belugaTitle=document.createElement('h3'),belugaNote=document.createElement('p');
 uiText(belugaTitle,'Sola · Beluga whale');
 uiText(belugaNote,'Sola breathes through a single blowhole, so she has to surface for air. Her melon focuses her echolocation clicks. Send an echo and she turns her supple neck toward the nearest reply.');
 body.append(belugaTitle,belugaNote);
 const voices=document.createElement('p');
 uiText(voices,oceanHistory.has('pod/contact')?'The grey calf stayed beside the pale adults. When Sola whistled, the family answered.':'Out at sea, listen near the surface for a beluga call. Swim close and answer it with Use.');
 body.append(voices);
 const summary=document.createElement('h3'),instructions=document.createElement('p');
 uiText(summary,'Wildlife field notes · '+surveyCount()+' / 3');
 uiText(instructions,surveyCount()===3?'Survey complete · Sonar reaches 320 m':'Send an echo within 40 m of wildlife in each offshore habitat. Finish all three to extend your sonar range.');
 body.append(summary,instructions);
 for(const [index,[name,note]] of fieldGuide.entries()){
  const entry=document.createElement('p');
  uiText(entry,habitats[index].name+' · '+(oceanHistory.has('species/'+index)?name+' — '+note:'Unrecorded'));
  body.append(entry);
 }
 const archives=driftRecordings.filter((_,i)=>oceanHistory.has('drift-record/'+i));
 const archiveTitle=document.createElement('h3');uiText(archiveTitle,'Island recordings · '+archives.length+' / '+driftRecordings.length);body.append(archiveTitle);
 if(!archives.length){
  const tip=document.createElement('p');uiText(tip,'Listen for a drifting recorder near island shores.');body.append(tip);
 }
 for(const [title,note] of archives){
  const entry=document.createElement('article'),heading=document.createElement('h3'),description=document.createElement('p'),listen=document.createElement('button');
  uiText(heading,title);uiText(description,note);uiText(listen,'Play recording');uiLabel(listen,'Play recording · '+title);
  listen.onclick=()=>playDriftRecording(p,driftRecordings.findIndex(record=>record[0]===title));
  entry.append(heading,description,listen);body.append(entry);
 }
 if(typeof journalTools==='function')journalTools(body);
 byId('journal').showModal();
}
byId('closeJournal').onclick=()=>byId('journal').close();
function annexTarget(){
 for(let i=0;i<annexes.length;i++){
  const area=annexes[i],state=annexProgress[i];
  if(area.chapter>unlockedSector()||state.step>=3)continue;
  const item=state.step===0?area.entry:area.tasks[state.step-1];
  if(near(item,state.step===0?2.45:2.7))return i;
 }
 return -1;
}
function advanceAnnex(index,power='use'){
 const area=annexes[index],state=annexProgress[index];
 if(state.step===0){
  state.step=1;announce(area.name+' · '+area.brief,8);saveCampaign();return;
 }
 const task=area.tasks[state.step-1];
 if(!task)return;
 if(task.suit&&task.suit!==power){
  announce(mt('Switch to the '+suits[task.suit].name+' rig with Q, then fire at the panel with F.','Wechsle mit Q zum Anzug „'+localize(suits[task.suit].name)+'“ und feuere am Pult mit F.'));return;
 }
 state.step++;
 sparks(task.x,task.y,task.z,'#a5e8cf',16);
 if(state.step===3){
  if(index===1){vitality++;health=vitality;}
  pearls+=index===2?14:7;announce(area.reward,6);updateHud();saveCampaign();
 }else{
  announce('Route unlocked · '+area.tasks[state.step-1].label,5);saveCampaign();
 }
 playFoley('relay',task,.20);
}
function target(){
 if(choir)return "";
 if(tutorialActive)return tutorialTarget();
 if(moteNookTarget())return 'mote';
 if(localLight())return 'watch';
 if(nearbyRecorder())return 'recorder';
 if(seaLogNear())return 'seaLog';
 const setpieceKey=typeof spTarget==='function'?spTarget():'';if(setpieceKey)return setpieceKey;
 const surfaceKey=surfaceTarget();if(surfaceKey)return surfaceKey;
 const whalerKey=typeof whalerTarget==='function'?whalerTarget():'';if(whalerKey)return whalerKey;
 const musselKey=typeof musselTarget==='function'?musselTarget():'';if(musselKey)return musselKey;
 const tunnelKey=typeof tnTarget==='function'?tnTarget():'';if(tunnelKey)return tunnelKey;
 if(p.y>seaLevel-18&&nearbyPod(3.9))return 'pod';
 const dock=cityContact();if(dock)return dock.site.id;
 if(!dolphinJoined&&near(dolphin,2.65))return 'dolphin';
 if(nearbyWitch())return 'turtle';
 const find=oceanFinds.find(f=>f.kind!=='star'&&near(f,2.5));
 if(find)return find.id;
 const optional=annexTarget();if(optional>=0)return 'annex'+optional;
 const record=records.findIndex(item=>near(item,1.8));
 if(record>=0)return 'record'+record;
 for(const npc of npcSites)if(near(npc,2.4))return npc.kind;
 if(near(refuge,2.5))return 'refuge';
 if(chapter<0&&near(exit,2.9))return 'sluice';
 if(chapter<0)return nearbyCache()?'supply':'';
 const c=chapters[chapter],state=progress[chapter];
 if(near(c.briefing,2.2))return 'briefing';
 if(state.briefed&&!state.rescued&&!escort&&near(c.rescue,2.35))return 'rescue';
 if(!state.over&&near(c.seal,2.75))return 'seal';
 const task=c.tasks.find(t=>!state.done.includes(t.id)&&near(t,2.25));
 return task?'task'+task.id:nearbyCache()?'supply':escort&&near(escort,3)?'signalConvoy':'';
}
function completeTask(task){
 const state=progress[chapter];
 if(!state.briefed||state.done.includes(task.id))return;
 if(route==='repair/'+task.id)route='';
 noteVoyage("repairs");state.done.push(task.id);addRep(0,1);pearls+=2;
 sparks(task.x,task.y,task.z,'#c5f3d9',19);playFoley(task.power==='arc'?'relay':'crate',task,.20);
 if(!gainXP(35+chapter*5))announce('Done · '+task.label);
 updateHud();saveCampaign();
}
function activateHardware(power){
 if(power==='volt')power='arc';   // the Volt rig powers everything the Arc rig does
 const index=annexTarget();
 if(index>=0&&annexes[index].tasks[annexProgress[index].step-1]?.suit===power)advanceAnnex(index,power);
 if(chapter<0||!progress[chapter].briefed)return;
 const task=chapters[chapter].tasks.find(t=>t.power===power&&!progress[chapter].done.includes(t.id)&&near(t,power==='arc'?4.4:3.2));
 if(task)completeTask(task);
}
function getToChapter(index){
 pulse=null;
 lastSweep=[];echoFix=null;harbourRace=null;route='';homeHarbour='';chapter=index;spawnPoint=index?chapters[index-1].seal:exit;escort=null;optionalHint='';boost=0;dodge=0;wakeActive=false;lock=null;waves=[];cancelFire();
 health=vitality;stamina=100;shots=[];cutterRounds=[];
 // The unlocked destination must be reached by swimming, never by teleport.
 updateHud();saveCampaign();announce(chapters[index].name+mt(' · H to face sector comms',' · H zum Peilsender'),5);
}
function interact(){
 if(choir){answerCall();return;}
 const key=target();
 if(key==='tutorial'){tutorialInteract();return;}
 if(key==='mote'){findMote();return;}
 if(["shrimp","crab","briefing","record","turtle","dolphin"].includes(key)||key.startsWith("record"))noteVoyage("voices");
 if(key==='watch'){playWatch(localLight());return;}
 if(key==='recorder'){
  const b=nearbyRecorder();if(!b)return;
  oceanHistory.add(b.id);inventory.air++;gainXP(5);
  const [title,note]=driftRecordings[b.archive];
  playDriftRecording(b,b.archive);announce(title+' · '+note+' · Air Pearl +1',9);updateHud();saveCampaign();return;
 }
 if(key==='seaLog'){collectSeaLog(seaLogNear());return;}
 if(key.startsWith('sp/')){spInteract(key);return;}
 if(key.startsWith('surface')){surfaceInteract(key);return;}
 if(key==='mussel'){musselInteract();return;}
 if(key==='tunnel'){tnInteract();return;}
 if(key==='whaler'){whalerInteract();return;}
 if(key==='whale'){if(typeof whaleInteract==='function')whaleInteract();return;}
 if(key==='pod'){greetPod(nearbyPod(3.9));return;}
 if(key==='supply'){openCache();return;}
 if(key.startsWith('city/')){const {city,site}=cityContact();cityAction(city,site);return;}
 if(key==='dolphin'){
  dolphinJoined=true;announce('Sill joins you. Her whistle can interrupt a nearby attacker.',6);playFoley('dolphin',dolphin,.19);saveCampaign();return;
 }
 if(key==='turtle'){
  turtleWard=true;
  const witch=nearbyWitch(),verse=['A ray always leaves an opening beneath its wing. The same is true of a charging shark.','A dense echo with many small teeth is a piranha school. Give it room.','Ride the pale bubbles above my vents. The current will carry your weight.'][witch.habitat]??'When the Maw’s lantern burns, swim across its light.';
  if(route!=='turtle'||!turtleLead)turtleLead=turtleDiscovery(witch)??turtleLead;
  const clue=turtleLead?.guide===witch.name?' · '+turtleLead.name+' · '+chartDistance(turtleLead)+' · Course in journal':'';
  announce(clue?witch.name+' · Shell charm'+clue:witch.name+' knots a shell charm into your scarf. “'+verse+'”',clue?8:9);
  playFoley('turtle',witch,.18);updateHud();saveCampaign();return;
 }
 const find=oceanFinds.find(f=>f.id===key);if(find){recoverOceanFind(find);return;}
 if(key.startsWith('record')){
  const index=Number(key.slice(6)),record=records[index];
  if(!foundRecords.includes(index)){foundRecords.push(index);pearls++;updateHud();saveCampaign();}
  announce(record.title+' · '+record.text,9);return;
 }
 if(key.startsWith('annex')){advanceAnnex(Number(key.slice(5)));return;}
 if(key==='shrimp'||key==='crab'){
  const npc=npcSites.find(n=>n.kind===key);
  if(key==='shrimp')metNera=true;
  else if(!metOllo){metNera=true;metOllo=true;grantSuit('breaker');tone(250,525,.24);}
  announce(npc.name+' · '+npc.line,8);updateHud();saveCampaign();
 }
 if(key==='refuge'){
  if(checkpoint&&vitality-ranks.hull-(level()-1)===baseVitality&&pearls>=3){
   pearls-=3;vitality++;announce('Reef charm equipped · Maximum health increased');
  }else announce(vitality-ranks.hull-(level()-1)===baseVitality?'Refuge set · Return with 3 pearls for a Reef Charm':'Refuge set · Health and stamina restored');
  homeHarbour='';spawnPoint=refuge;checkpoint=true;health=vitality;stamina=100;updateHud();saveCampaign();
 }
 if(key==='sluice'){
  if(ward){
   // Whoever skipped the whistling nook is found by Mote at the sluice instead.
   if(!moteHere()){setMoteFound(true);resetMote();mote.flash=2.2;mote.receipt=mt('Mote joins you','Mote schließt sich dir an');}
   tone(495,990,.6);getToChapter(0);
  }
  else announce('The warden still controls the sluice.');
 }
 if(chapter<0)return;
 const c=chapters[chapter],state=progress[chapter];
 if(key==='signalConvoy'){
  escort.waiting=!escort.waiting;escort.path.length=0;escort.regroup=false;
  announce(escort.waiting?'Holding here · Come back and signal Follow when the way is clear.':'Follow me · Civilians have your signal.',4);
  updateHud();saveCampaign();return;
 }
 if(key==='rescue'){
  escort=newEscort(c.rescue);echoFix=null;route='rescue';
  announce('Civilians freed · Lead them to sector comms. Press E beside the group to make them wait or follow.',7);
  updateHud();saveCampaign();
 }
 if(key==='briefing'){
  homeHarbour='';spawnPoint=c.checkpoint;
  if(escort){
   if(Math.hypot(escort.x-c.briefing.x,escort.y-c.briefing.y,escort.z-c.briefing.z)>4.4){
    announce('Let the civilians reach the checkpoint first.');
   }else{
    escort=null;if(route==='rescue')route='';state.rescued=true;pearls+=8;addRep(0,2);addRep(1,1);health=vitality;stamina=100;
    if(!gainXP(50))announce('Civilians safe · +8 pearls',4);
    updateHud();saveCampaign();
   }
   return;
  }
  if(!state.briefed){
   state.briefed=true;health=vitality;stamina=100;
   if(c.loan)grantSuit(c.loan);
   updateHud();saveCampaign();announce(c.source+' · '+c.brief,10);
  }else{
   health=vitality;stamina=100;
   // Upgrades past the base bar (reef charm, sector reward, earlier linings): the first lining costs 8 pearls, four at most.
   const lining=vitality-ranks.hull-(level()-1)-(baseVitality-4);
   if(lining<8&&pearls>=lining*2){pearls-=lining*2;vitality++;health=vitality;announce('Pressure lining upgraded · Maximum health increased');}
   else announce(c.source+' · '+c.brief,8);
   updateHud();saveCampaign();
  }
 }
 if(key.startsWith('task')){
  const task=c.tasks[Number(key.slice(4))];
  if(!state.briefed)announce('Receive the briefing at the sector checkpoint first.');
  else if(task.power==='use')completeTask(task);
  else announce(mt('Switch to the '+suits[task.power].name+' rig with Q, then fire here with F.','Wechsle mit Q zum Anzug „'+localize(suits[task.power].name)+'“ und feuere hier mit F.'));
 }
 if(key==='seal'){
  if(!state.briefed||state.done.length<c.tasks.length)announce('Complete the sector’s three repairs first.');
  else if(typeof spCriticalPending==='function'&&spCriticalPending(chapter).length)announce(mt('A signal in this sector still needs you first · See the journal','In diesem Sektor braucht dich zuerst noch ein Signal · Siehe Logbuch'),5);
  else if(bossFor(c)?.hp)announce(c.boss+' still controls this checkpoint.');
  else{
   state.over=true;gainXP(90);
   if(chapter<chapters.length-1)getToChapter(chapter+1);
   else{
    route='';echoFix=null;harbourRace=null;updateHud();saveCampaign();
    tone(495,990,.6);overlay('win');
   }
  }
 }
}
function damage(source='combat',amount=1){
 if(tutorialActive)return false;
 if(source==='combat'&&(hurt>0||dodge>.07&&!(typeof rollVulnerable==='function'&&rollVulnerable())))return false;
 if(source==='combat'&&typeof shieldIntercept==='function'){
  const rest=shieldIntercept(amount);
  if(rest===true)return true;
  if(Number.isFinite(rest))amount=rest;
 }
 if(source==='combat'&&moteShield())return true;
 if(source==='combat'&&turtleWard&&breath>0){
  turtleWard=false;hurt=1.1;sparks(p.x,p.y,p.z,'#c8e3a2',15);announce('The shell charm absorbed the hit');updateHud();saveCampaign();return true;
 }
 amount=suitReduce(source,amount);
 if(source==='combat')combatHurtAt=time;
 hurt=choir?.gift===0?2:1.1+.3*perk('shell');impact=.26;health=Math.max(0,health-amount);updateHud();playFoley('hurt',p,.5,60);
 if(source==='combat'&&typeof spHurt==='function')spHurt();
 if(!health){
  if(typeof spPlayerDown==='function')spPlayerDown();
  noteVoyage("losses");fieldRun=null;abandonExpedition();resetSurge();rig.recovery=1.05;
  if(choir){restartLeg();return true;}
  echoFix=null;lastSweep=[];harbourRace=null;pulse=null;
  if(pearls){if(lostPearls)loot.push(lostPearls);lostPearls={x:p.x,y:p.y,z:p.z,amount:pearls};route='pearls';}
  pearls=0;health=vitality;stamina=100;breath=1;shots=[];cutterRounds=[];dodge=0;boost=0;wakeActive=false;cancelFire();if(typeof shieldReset==='function')shieldReset();
  if(escort){escort.regroup=true;escort.path.length=0;}optionalHint='';lock=null;waves=[];
  airborne=false;breachArmed=false;Object.assign(p,spawn,returnPoint());
  Object.assign(buddy,{x:p.x+1.6,y:p.y+.4,z:p.z});
  Object.assign(cam,{x:p.x,y:p.y+5.25,z:cameraZ()});
  // Respawn roaming mobs across the chart, including packs outside the streamed area.
  for(const id of oceanHistory)if(id.startsWith('enemy/')||id.startsWith('eco/'))oceanHistory.delete(id);
  for(const enemy of enemies.slice(0,enemiesAt.length)){
   if(!enemy.hp&&(enemy.boss||enemy===enemies[3]))continue;
   Object.assign(enemy,{x:enemy.homeX,y:enemy.homeY,z:enemy.homeZ,hp:enemy.maxHp,
    fled:false,followUp:false,guardSource:null,guardTime:0,protecting:null,guardRest:0,alert:0,openTime:0,callRest:0,volley:true,nextPulse:true,wind:0,lunge:0,cool:.6,flash:0,pattern:null,death:null,inkUsed:false,escapeTime:0,provoked:false,lastSwim:null});
  }
  resetWild();inkClouds=[];oceanChunks.clear();oceanCenter='';streamOcean();
  updateHud();saveCampaign();announce(lostPearls?'Back at your checkpoint · Your lost pearls are where you fell':'Back at your checkpoint · Try again');
  if(typeof musicStinger==='function')musicStinger('death');
 }
 return true;
}
function wardenEncounter(dt){
 // Per-frame hook for set pieces (setpieces.js): update() calls this once a frame outside the Lost Choir.
 if(typeof spTick==='function')spTick(dt);
 if(typeof retuneGap==='function')retuneGap();
 const enemy=enemies[3];
 if(!enemy.hp||chapter>=0||!gateOpen)return;
 if(!arenaIntro&&Math.abs(p.x)<22&&p.z>=64&&p.z<=86){
  arenaIntro=true;homeHarbour='';spawnPoint={x:0,y:2.15,z:61.5};
  announce('Floodway Warden · Dodge its charges. A charged Tide shot or the Breaker rig can stop a pressure pulse.',6);
  tone(108,54,.7,.11);
 }
 if(!arenaIntro)return;
 for(const wave of waves){
  const before=wave.radius;wave.radius+=dt*6.2;
  const distance=Math.hypot(p.x-wave.x,p.z-wave.z);
  if(!wave.struck&&distance>before-.75&&distance<wave.radius+.75&&Math.abs(p.y-wave.y)<1.9){
   wave.struck=true;combatImpact(scaleHit(3));
  }
 }
 waves=waves.filter(w=>w.radius<12.5);
}
