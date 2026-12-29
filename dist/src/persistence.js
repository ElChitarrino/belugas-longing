'use strict';
function readSave(){
 try{
  const data=JSON.parse(localStorage.getItem('beluga-campaign-v1'));
  return data&&typeof data==='object'&&data.version===1&&Number.isInteger(data.chapter)&&(chapters[data.chapter]||data.chapter===-1&&data.prologue&&typeof data.prologue==='object')?data:null;
 }catch{return null;}
}
// A save is user-reachable text: truncated, hand edited, written by an older build, or damaged by another tab or an
// extension. cleanSave() rebuilds every field loadCampaign() reads into the shape the game expects, so one bad field
// costs that field (it falls back to its default) instead of the whole save or the session.
const saveText=(v,max=200)=>typeof v==='string'&&v.length<=max?v:'';
const saveInt=(v,min,max,fallback)=>Number.isFinite(v)?Math.max(min,Math.min(max,Math.round(v))):fallback;
const saveObject=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:null;
const saveList=(v,max)=>Array.isArray(v)?v.slice(0,max):[];
// Coordinates in a save must lie inside the world the game can stream; absurd values (1e308) would stall chunk loops.
const saveFar=5e5;
const saveAt=v=>!!v&&typeof v==='object'&&[v.x,v.y,v.z].every(n=>Number.isFinite(n)&&Math.abs(n)<saveFar);
function cleanSave(raw){
 if(!raw||typeof raw!=='object'||!Number.isInteger(raw.chapter)||!(chapters[raw.chapter]||raw.chapter===-1))throw new Error('Unreadable save: no valid sector');
 const d={...raw};
 d.worldSeed=Number.isSafeInteger(raw.worldSeed)&&raw.worldSeed>0&&raw.worldSeed<2**31?raw.worldSeed:initialSeed;
 d.progress=chapters.map((c,i)=>{
  const row=saveObject(raw.progress?.[i])||{},ids=c.tasks.map(t=>t.id);
  return {...row,briefed:row.briefed===true,done:[...new Set(saveList(row.done,16).filter(id=>ids.includes(id)))],over:row.over===true,rescued:row.rescued===true};
 });
 d.pearls=saveInt(raw.pearls,0,1e6,0);
 d.healthScale=raw.healthScale?10:0;d.healthModel=raw.healthModel===2?2:0;
 // Health models: 0 = four-point bar, healthScale 10 = ten-point bar, healthModel 2 = baseVitality plus one per level.
 d.vitality=saveInt(raw.vitality,1,60,d.healthModel===2?baseVitality:d.healthScale||4);
 d.suit=typeof raw.suit==='string'&&suits[raw.suit]?raw.suit:'tide';
 d.arc=raw.arc===true;d.frost=raw.frost===true;
 d.ownedSuits=saveList(raw.ownedSuits,32).filter(id=>typeof id==='string');
 d.annexProgress=annexes.map((_,i)=>({step:saveInt(raw.annexProgress?.[i]?.step,0,3,0)}));
 d.foundRecords=[...new Set(saveList(raw.foundRecords,records.length+8).filter(i=>Number.isInteger(i)&&i>=0&&i<records.length))];
 d.relicLog=Array.isArray(raw.relicLog)?raw.relicLog.slice(0,64):undefined;
 d.oceanHistory=saveList(raw.oceanHistory,100000).filter(id=>typeof id==='string'&&id.length<=160);
 d.collected=seeds.map((_,i)=>raw.collected?.[i]===true);
 d.defeated=saveList(raw.defeated,4096);d.corpsePositions=saveList(raw.corpsePositions,4096).map(c=>saveAt(c)&&Number.isFinite(c.angle)?c:null);
 d.regularDefeats=Number.isFinite(raw.regularDefeats)?saveInt(raw.regularDefeats,0,1e6,0):undefined;
 d.healthDrops=saveList(raw.healthDrops,500).filter(saveAt);
 d.turtleLead=saveAt(raw.turtleLead)?raw.turtleLead:null;
 d.echoFix=saveAt(raw.echoFix)?raw.echoFix:null;
 d.convoy=saveAt(raw.convoy)?raw.convoy:null;
 d.route=saveText(raw.route);
 d.chart=typeof raw.chart==='string'?raw.chart:undefined;
 d.raceBests=saveList(raw.raceBests,500);
 d.mote=saveObject(raw.mote)||undefined;
 if(d.mote&&Array.isArray(d.mote.loot))d.mote={...d.mote,loot:d.mote.loot.slice(0,200).filter(saveAt)};
 d.voyageLog=Array.isArray(raw.voyageLog)?raw.voyageLog:undefined;
 d.prologue=saveObject(raw.prologue)||{};
 d.tutorial=saveObject(raw.tutorial)||undefined;
 const rpg=saveObject(raw.rpg);
 d.rpg=rpg&&{...rpg,xp:rpg.xp,ranks:saveObject(rpg.ranks)||{},paths:saveObject(rpg.paths)||{},forge:saveObject(rpg.forge)||undefined,legacy:saveObject(rpg.legacy)||undefined,inventory:saveObject(rpg.inventory)||{},opened:saveList(rpg.opened,4096).filter(id=>typeof id==='string')};
 const lost=saveObject(raw.lostPearls);
 d.lostPearls=lost&&saveAt(lost)&&Number.isSafeInteger(lost.amount)&&lost.amount>0&&lost.amount<=1e6?lost:null;
 if(d.rpg&&d.rpg.legacy&&d.rpg.legacy.active&&!(Array.isArray(d.rpg.legacy.active.points)&&d.rpg.legacy.active.points.every(saveAt)))d.rpg={...d.rpg,legacy:{...d.rpg.legacy,active:null}};
 const at=saveObject(raw.position),far=5e5;
 d.position=at&&[at.x,at.y,at.z,at.health,at.breath].every(Number.isFinite)&&Math.abs(at.x)<far&&Math.abs(at.z)<far&&at.y>-2e3?at:undefined;
 return d;
}
const snapshotKey='beluga-snapshots-v1';
function latestGameSave(){
 const lowmarket=readSave(),expedition=savedChoir();
 if(expedition&&(!lowmarket||(expedition.savedAt??0)>(lowmarket.savedAt??0)))return {campaign:'choir',data:expedition};
 return lowmarket?{campaign:'lowmarket',data:lowmarket}:null;
}
function readSnapshots(){
 try{
  const list=JSON.parse(localStorage.getItem(snapshotKey));
  return Array.isArray(list)?list.filter(row=>row&&(row.campaign==='lowmarket'||row.campaign==='choir')&&row.data&&Number.isFinite(row.created)): [];
 }catch{return [];}
}
// Snapshots can be renamed and deleted from the list. Each one is identified by its creation time.
const snapshotNameMax=40;
const snapshotIcons={
 rename:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 0l0 0a2 2 0 0 1 0 3L8 19z"/><path d="M14 7l3 3"/></svg>',
 overwrite:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
 remove:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>'
};
function writeSnapshots(list){
 try{localStorage.setItem(snapshotKey,JSON.stringify(list));return true}catch{return false}
}
function cleanSnapshotName(text){return String(text??'').replace(/\s+/g,' ').trim().slice(0,snapshotNameMax)}
function renameSnapshot(created,name){
 const list=readSnapshots(),item=list.find(row=>row.created===created);
 if(!item)return false;
 const clean=cleanSnapshotName(name);
 if(clean)item.name=clean;else delete item.name;
 return writeSnapshots(list);
}
// Replace a snapshot with the game as it is right now. The name and the slot stay, the saved time and the content change,
// and the snapshot moves to the top because the list is ordered by when it was last saved.
function overwriteSnapshot(created,data,campaign){
 const list=readSnapshots(),at=list.findIndex(row=>row.created===created);
 if(at<0||!data)return false;
 const [old]=list.splice(at,1);
 const next={campaign,data,created:old.created,saved:Date.now()};
 if(old.name)next.name=old.name;
 return writeSnapshots([next,...list]);
}
const snapshotTime=row=>row.saved||row.created;
function deleteSnapshot(created){
 const list=readSnapshots(),next=list.filter(row=>row.created!==created);
 return next.length!==list.length&&writeSnapshots(next);
}
function openSnapshots(editing=null,confirming=null,replacing=null){
 const list=readSnapshots(),canSave=mode==='pause',de=preferences.language==='de',actions=[];
 const t=(en,deText)=>de?deText:en,esc=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 if(canSave)actions.push([localize('Create snapshot'),()=>{
  const data=choir?saveChoir():saveCampaign(true);
  if(!data){page('',localize('Save snapshots'),'<p>'+localize('Save unavailable on this device')+'</p>',[[localize('Close')]]);return;}
  const item={campaign:choir?'choir':'lowmarket',data,created:Date.now()};
  if(!writeSnapshots([item,...list])){page('',localize('Save snapshots'),'<p>'+localize('Save unavailable on this device')+'</p>',[[localize('Close')]]);return;}
  openSnapshots();
 }]);
 const rows=list.map(snapshot=>{
  const game=localize(snapshot.campaign==='choir'?'The Lost Choir':'The Lowmarket');
  const date=new Intl.DateTimeFormat(preferences.language,{dateStyle:'short',timeStyle:'short'}).format(snapshotTime(snapshot));
  const id=snapshot.created,detail=game+' · '+date;
  const title=snapshot.name||game;
  if(editing===id){
   return '<div class="snap-row editing" data-snap="'+id+'"><input type="text" class="snap-name" maxlength="'+snapshotNameMax+'" value="'+esc(snapshot.name||'')+'" placeholder="'+esc(game)+'" aria-label="'+t('Snapshot name','Name des Speicherstands')+'">'+
    '<button type="button" class="icon-btn sm" data-snap-save aria-label="'+t('Save name','Namen speichern')+'" title="'+t('Save name','Namen speichern')+'">✓</button>'+
    '<button type="button" class="icon-btn sm" data-snap-cancel aria-label="'+t('Cancel','Abbrechen')+'" title="'+t('Cancel','Abbrechen')+'">×</button></div>';
  }
  if(replacing===id){
   return '<div class="snap-row confirming" data-snap="'+id+'"><span class="snap-ask">'+esc(t('Replace “'+title+'” ('+date+') with your game right now?','„'+title+'“ ('+date+') durch deinen aktuellen Spielstand ersetzen?'))+'</span>'+
    '<button type="button" class="sm danger" data-snap-replace>'+t('Replace','Ersetzen')+'</button>'+
    '<button type="button" class="sm" data-snap-no>'+t('Keep','Behalten')+'</button></div>';
  }
  if(confirming===id){
   return '<div class="snap-row confirming" data-snap="'+id+'"><span class="snap-ask">'+esc(t('Delete “'+title+'”?','„'+title+'“ löschen?'))+'</span>'+
    '<button type="button" class="sm danger" data-snap-yes>'+t('Delete','Löschen')+'</button>'+
    '<button type="button" class="sm" data-snap-no>'+t('Keep','Behalten')+'</button></div>';
  }
  return '<div class="snap-row" data-snap="'+id+'"><button type="button" class="snap-load" data-snap-load><strong>'+esc(title)+'</strong><small>'+esc(snapshot.name?detail:date)+'</small></button>'+
   '<button type="button" class="icon-btn sm" data-snap-rename aria-label="'+t('Rename snapshot','Speicherstand umbenennen')+'" title="'+t('Rename','Umbenennen')+'">'+snapshotIcons.rename+'</button>'+
   (canSave?'<button type="button" class="icon-btn sm" data-snap-overwrite aria-label="'+t('Overwrite snapshot with current game','Speicherstand mit aktuellem Spiel überschreiben')+'" title="'+t('Overwrite with current game','Mit aktuellem Spiel überschreiben')+'">'+snapshotIcons.overwrite+'</button>':'')+
   '<button type="button" class="icon-btn sm" data-snap-delete aria-label="'+t('Delete snapshot','Speicherstand löschen')+'" title="'+t('Delete','Löschen')+'">'+snapshotIcons.remove+'</button></div>';
 }).join('');
 const intro=localize(canSave?'Lowmarket snapshots store your position and supplies. Lost Choir snapshots resume at the start of the saved stage.':'Load a snapshot here, or pause during play to create one.');
 page('',localize('Save snapshots'),'<p>'+intro+'</p>'+(list.length?'<div class="snap-list">'+rows+'</div>':'<p class="fine">'+t('No snapshots yet.','Noch keine Speicherstände.')+'</p>'),actions);
 const find=id=>list.find(row=>row.created===id);
 const field=book.querySelector('.snap-name');
 const commit=()=>{renameSnapshot(editing,field.value);openSnapshots()};
 if(field){
  field.focus();field.select();
  field.onkeydown=e=>{
   if(e.key==='Enter'){e.preventDefault();commit()}
   else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();openSnapshots()}
  };
 }
 for(const row of book.querySelectorAll('.snap-row')){
  const id=Number(row.dataset.snap),pick=sel=>row.querySelector(sel);
  const bind=(sel,fn)=>{const b=pick(sel);if(b)b.onclick=fn};
  bind('[data-snap-load]',()=>{book.close();continueGame(find(id))});
  bind('[data-snap-rename]',()=>openSnapshots(id));
  bind('[data-snap-delete]',()=>openSnapshots(null,id));
  bind('[data-snap-overwrite]',()=>openSnapshots(null,null,id));
  bind('[data-snap-replace]',()=>{
   const data=choir?saveChoir():saveCampaign(true);
   if(!data||!overwriteSnapshot(id,data,choir?'choir':'lowmarket')){page('',localize('Save snapshots'),'<p>'+localize('Save unavailable on this device')+'</p>',[[localize('Close')]]);return}
   openSnapshots();
  });
  bind('[data-snap-save]',commit);
  bind('[data-snap-cancel]',()=>openSnapshots());
  bind('[data-snap-yes]',()=>{deleteSnapshot(id);openSnapshots()});
  bind('[data-snap-no]',()=>openSnapshots());
 }
 if(confirming!==null||replacing!==null)book.querySelector('[data-snap-no]')?.focus();
}
byId('snapshots').onclick=()=>openSnapshots();
// The Lost Choir save keeps raw numbers that startChoir() assigns straight into the game; clamp them first.
// Choir saves carry no health model. The bar is never below the base plus one point per level and per hull rank,
// so a save from the fixed ten-point bar gains its level points and a current save keeps any extra it earned.
function choirVitality(d){
 const x=saveInt(d.xp,0,levelThresholds.at(-1),0);let lv=1;while(lv<levelThresholds.length&&x>=levelThresholds[lv])lv++;
 const hull=saveInt(saveObject(d.ranks)?.hull,0,3,0);
 return Math.max(saveInt(d.vitality,1,60,baseVitality),Math.min(60,baseVitality+lv-1+hull));
}
function cleanChoir(raw){
 const d=saveObject(raw);
 if(!d||!(d.song===12||Number.isInteger(d.song)&&songs[d.song]))return null;
 const ranksIn=saveObject(d.ranks)||{},stock=saveObject(d.inventory)||{};
 const leg=d.song===12?0:saveInt(d.leg,0,songs[d.song][1].length-1,0);
 return {...d,song:d.song,leg,gift:saveInt(d.gift,-1,7,-1),seconds:saveInt(d.seconds,0,1e8,0),medals:saveInt(d.medals,0,9999,0),
  xp:saveInt(d.xp,0,levelThresholds.at(-1),0),pearls:saveInt(d.pearls,0,1e6,0),vitality:choirVitality(d),
  ranks:{hull:saveInt(ranksIn.hull,0,3,0),force:saveInt(ranksIn.force,0,3,0),current:saveInt(ranksIn.current,0,3,0)},
  inventory:{salve:saveInt(stock.salve,0,999,0),air:saveInt(stock.air,0,999,0),force:saveInt(stock.force,0,999,0),current:saveInt(stock.current,0,999,0)},
  mote:saveObject(d.mote)||undefined};
}
function continueGame(save){
 if(!save)return;
 if(save.campaign==='choir'){
  const data=cleanChoir(save.data);
  if(!data)return;
  try{if(data.song===12)intro(data);else startChoir(data)}
  catch(error){if(typeof console!=='undefined')console.warn('Lost Choir save could not be loaded',error);choir=null;overlay('menu')}
  return;
 }
 if(!audio&&window.AudioContext)audio=new AudioContext();
 audio?.resume().then(startAmbience).catch(()=>{});
 choir=null;
 try{loadCampaign(save.data)}
 catch(error){
  // A save that still defeats cleanSave() must not leave a half-built world behind: back to a clean title screen.
  if(typeof console!=='undefined')console.warn('Save could not be loaded',error);
  choir=null;try{reset()}catch{}
  overlay('menu');
  page('',mt('Continue','Weiterspielen'),'<p>'+mt('This save could not be loaded. Your other snapshots are untouched.','Dieser Spielstand konnte nicht geladen werden. Deine anderen Speicherstände sind unverändert.')+'</p>',[[localize('Close')]]);
 }
}
function saveCampaign(savePosition=false){
 if(choir)return saveChoir();
 if(tutorialActive)return null;
 const data={version:1,healthScale:10,healthModel:2,voyageLog,savedAt:Date.now(),mote:moteSave(),tutorial:{done:tutorialDone},chapter,progress,worldSeed,pearls,vitality,suit,arc,frost,ownedSuits:ownedSuits(),annexProgress,foundRecords,
  dolphinJoined,turtleWard,turtleLead,relicLog:[...relicLog],rpg:{schema:4,forge:JSON.parse(JSON.stringify(forge)),legacy:legacySave(),xp,ranks,paths:{...paths},inventory,opened:[...openedCaches]},prologue:{breaker,metOllo,metNera,gateOpen,ward,checkpoint},
  convoy:escort?{x:escort.x,y:escort.y,z:escort.z,chapter,waiting:escort.waiting}:null,route,homeHarbour,echoFix,lostPearls,raceBests:[...raceBests],oceanHistory:[...oceanHistory],chart:chartSave(),defeated:enemies.slice(0,enemiesAt.length).map(e=>!e.hp),corpsePositions:enemies.slice(0,enemiesAt.length).map(e=>e.hp?null:{x:e.x,y:e.y,z:e.z,angle:e.angle}),regularDefeats,healthDrops,collected:seeds.map(s=>s.taken)};
 if(savePosition===true)data.position={x:p.x,y:p.y,z:p.z,health,breath};
 try{localStorage.setItem('beluga-campaign-v1',JSON.stringify(data));return data;}
 catch{noteSaveFailure();return null;}
}
// Private mode or a full disk: tell the player once a minute instead of failing silently.
let saveFailureAt=-1e9;
function noteSaveFailure(){
 if(typeof time!=='number'||time-saveFailureAt<60)return;
 saveFailureAt=time;
 announce(mt('Could not save · Browser storage is full or blocked','Speichern nicht möglich · Der Browserspeicher ist voll oder gesperrt'),6);
}
function loadCampaign(data=readSave()){
 if(!data)return;
 data=cleanSave(data);
 worldSeed=data.worldSeed;generateDistrict();reset();resetLog(data.voyageLog);dolphinJoined=!!data.dolphinJoined;turtleWard=!!data.turtleWard;
 oceanHistory=new Set(data.oceanHistory??[]);chapter=data.chapter;progress=data.progress;annexProgress=data.annexProgress??annexProgress;foundRecords=data.foundRecords??[];pearls=data.pearls;vitality=data.vitality;health=vitality;suit=data.suit;arc=data.arc;restoreSuits(data);
 if(!ownedSuits().includes(suit))suit='tide';
 chartLoad(data.chart);
 for(const index of data.relicLog??[])if(Number.isInteger(index)&&relics[index])relicLog.add(index);
 for(const id of oceanHistory){
  const match=/^city\/(-?\d+),(-?\d+)\//.exec(id);
  if(!match||ports.has(match[0]))continue;
  const city=generateCity(Number(match[1]),Number(match[2]));if(city)chartPort(city);
 }
 for(const pair of Array.isArray(data.raceBests)?data.raceBests:[]){
  if(Array.isArray(pair)&&ports.has(pair[0])&&Number.isSafeInteger(pair[1])&&pair[1]>0)raceBests.set(pair[0],pair[1]);
 }
 homeHarbour=ports.has(data.homeHarbour)&&oceanHistory.has(data.homeHarbour+'paid')?data.homeHarbour:'';
 const clue=data.turtleLead;
 if(clue&&[clue.x,clue.y,clue.z].every(Number.isFinite)&&typeof clue.name==='string'&&typeof clue.guide==='string'&&
    (typeof clue.id==='string'||Number.isInteger(clue.record)&&records[clue.record])&&!leadRecovered(clue))turtleLead=clue;
 const savedFix=data.echoFix;
 if(savedFix&&[savedFix.x,savedFix.y,savedFix.z].every(Number.isFinite)&&typeof savedFix.name==='string'&&savedFix.name.length<=100)echoFix=savedFix;
 const drop=data.lostPearls;
 if(drop&&[drop.x,drop.y,drop.z].every(Number.isFinite)&&Number.isSafeInteger(drop.amount)&&drop.amount>0)lostPearls=drop;
 route=repairCourse(data.route)||crossingId(data.route)>=0||data.route==='watch'&&nextLight()||data.route==='turtle'&&turtleLead||data.route==='return'||mooringDestination(data.route)||ports.has(data.route)||typeof spRouteOk==='function'&&spRouteOk(data.route)||storyFinished()&&/^beacon\/[0-4]$/.test(data.route)&&!progress[Number(data.route.slice(7))].rescued||data.route==='pearls'&&lostPearls||data.route==='rescue'&&chapter>=0&&progress[chapter].briefed&&!progress[chapter].rescued?data.route:'';
 // Older saves recorded the coordinates of each recovered relic.
 if(!data.relicLog)for(const id of oceanHistory){
  const match=/^relic\/(-?\d+),(-?\d+)$/.exec(id);
  if(match){const relic=oceanChunk(Number(match[1]),Number(match[2])).finds.find(f=>f.id===id);if(relic)relicLog.add(relic.variant);}
 }
 escort=null;
 const convoy=data.convoy;
 if(convoy&&convoy.chapter===chapter&&chapter>=0&&progress[chapter].briefed&&!progress[chapter].rescued&&[convoy.x,convoy.y,convoy.z].every(Number.isFinite)){
  escort=newEscort(convoy,true);escort.waiting=convoy.waiting===true;
 }
 if(chapter<0){
  const pro=data.prologue;
  breaker=pro.breaker===true;metOllo=pro.metOllo===true;metNera=pro.metNera===true;gateOpen=pro.gateOpen===true;ward=pro.ward===true;checkpoint=pro.checkpoint===true;
  spawnPoint=checkpoint?refuge:spawn;
 }else{breaker=gateOpen=ward=metNera=metOllo=true;spawnPoint=progress[chapter].briefed?chapters[chapter].checkpoint:chapter?chapters[chapter-1].seal:exit;}
 enemies.forEach((e,i)=>{if(data.defeated?.[i]){
  e.hp=0;const pos=data.corpsePositions?.[i];
  if(pos&&[pos.x,pos.y,pos.z,pos.angle].every(Number.isFinite))Object.assign(e,pos);
  else e.y=Math.max(bottomAt(e.x,e.z)+.7,e.y);
  e.death={age:3,startY:e.y,roll:1};
 }});
 const rpg=data.rpg;
 if(rpg){
  const count=(value,max)=>Number.isInteger(value)?Math.min(max,Math.max(0,value)):0;
  xp=count(rpg.xp,levelThresholds.at(-1));
  for(const key of Object.keys(ranks))ranks[key]=count(rpg.ranks?.[key],Math.min(3,skillPoints()));
  restorePaths(rpg.paths);restoreForge(rpg.forge);restoreLegacy(rpg.legacy);
  for(const key of Object.keys(inventory))inventory[key]=count(rpg.inventory?.[key],Number.MAX_SAFE_INTEGER);
  openedCaches=new Set(supplyCaches.filter(c=>rpg.opened?.includes(c.id)).map(c=>c.id));
 }else{
  const pastRepairs=progress.reduce((sum,state)=>sum+(state?.done?.length??0),0);
  const pastRescues=progress.filter(state=>state?.rescued).length;
  xp=Math.min(levelThresholds.at(-1),pastRepairs*12+pastRescues*18+
   enemies.filter(e=>!e.hp).reduce((sum,e)=>sum+(e.boss||e===enemies[3]?24:7),0));
 }
 // Older saves kept a fixed bar: move it onto the new base and add the point per level already earned (xp is known now).
 const healthShift=data.healthModel===2?0:baseVitality-(data.healthScale||4)+level()-1;
 vitality=Math.max(1,Math.min(60,vitality+healthShift));health=vitality;
 if(typeof retuneGap==='function')retuneGap(true);
 regularDefeats=Number.isFinite(data.regularDefeats)?data.regularDefeats:enemies.filter((e,i)=>!e.hp&&!e.boss&&i!==3).length;
 healthDrops=Array.isArray(data.healthDrops)?data.healthDrops.filter(d=>d&&[d.x,d.y,d.z].every(Number.isFinite)).map(d=>({x:d.x,y:d.y,z:d.z,collected:!!d.collected})):[];
 seeds.forEach((s,i)=>s.taken=!!data.collected[i]);
 airborne=false;breachArmed=false;Object.assign(p,spawn,returnPoint());
 const position=data.position;
 if(position&&[position.x,position.y,position.z,position.health,position.breath].every(Number.isFinite)){
  Object.assign(p,{x:position.x,y:Math.min(seaLevel,position.y),z:position.z});
  streamOcean();
  if(blocked(p.x,p.z,.52,p.y)){Object.assign(p,spawn,returnPoint());streamOcean();}
  else{health=Math.max(1,Math.min(vitality,Math.round(position.health+healthShift)));breath=Math.max(0,Math.min(1,position.breath));}
 }
 Object.assign(buddy,{x:p.x+1.6,y:p.y+.4,z:p.z});Object.assign(cam,{x:p.x,y:p.y+5.25,z:cameraZ()});
 restoreMote(data.mote);moteStory.freeing=0;
 // Saves from before the prologue existed (no `tutorial` field) count as already played.
 tutorialDone=data.tutorial?data.tutorial.done!==false:true;
 overlay('play');if(!tutorialDone)tutorialMaybeBegin();if(legacy.active)setExpeditionTarget();updateHud();
}
byId('continue').onclick=()=>continueGame(latestGameSave());
// Two tabs share one save slot and the last writer wins. When the other tab saves, say so once, because the next save
// here would overwrite its progress.
let foreignSaveNotice=-1e9;
if(typeof addEventListener==='function')addEventListener('storage',event=>{
 if(event.key!=='beluga-campaign-v1'&&event.key!=='beluga-choir-1')return;
 if(typeof mode==='undefined'||mode!=='play'||time-foreignSaveNotice<60)return;
 foreignSaveNotice=time;
 announce(mt('Another tab saved this game · Close one of them, or its progress will be overwritten','Ein anderer Tab hat dieses Spiel gespeichert · Schließe einen von beiden, sonst wird sein Fortschritt überschrieben'),8);
});
