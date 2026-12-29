'use strict';
// "Before the flood": a short playable flashback that teaches the basics. Sola is a calf again, her mother
// watches over a calm nursery reef high in the water column, and every lesson is a small gesture
// (look, swim, rise and dive, sprint, collect, shoot, charge, dodge, lock on, face the target, echo, map, journal, air,
// pack and salve). It runs in a sandbox of open water, far from the Lowmarket, using the normal world renderer,
// with no enemies at all: the practice buoys are plain objects. The player's real state is snapshotted at the
// start and restored at the end, nothing in the prologue changes the save except the "done" flag.
// Globals: tutorialActive (read by many systems), tutorialDone (persisted), tutorialPending (set by newVoyage).
let tutorialActive=false,tutorialDone=true,tutorialPending=false;
const tut={step:-1,age:0,pause:0,site:null,snap:null,ev:{},buoys:[],shells:[],chest:null,wave:null,card:'',gate:0,look:0,sprint:0,deep:false,
 salve0:0,viewSeen:null,stuck:0,hooked:false,pearls:0,stepAge:0,orbit:0};
const tutorialSites=new Map();
const tutorialRange={floor:29,ceiling:2,leash:92};
// The Depth readout in the flashback: the sandbox is 29 units (145 m) deep, but it is a calm nursery reef, so the readout is
// scaled down and capped. Only the text changes; air and pressure use the real depth.
const tutorialDepthCap=18,tutorialDepthScale=.12;
function tutorialDepthShown(meters){return tutorialActive?Math.min(tutorialDepthCap,meters*tutorialDepthScale):meters;}
function tutorialStart(){const site=tutorialActive&&tut.site?tut.site:tutorialSite();return {x:site.x-5,z:site.z-32};}
// Sandbox coordinates: (u,v) is a point on the water plane relative to the start, dy is height above mid-depth.
function tutorialAt(u,v,dy=0){const s=tutorialStart();return {x:s.x+u,y:seaLevel-9+dy,z:s.z+v};}
// Distance from (mx,mz) to the nearest island footprint, estimated from each island's centre and radii (the seamount
// flank reaches about 1.5 radii), capped at `cap`. No island geometry is built, so scanning many sites stays cheap.
function tutorialIslandGap(mx,mz,cap){
 let gap=cap;
 for(let ix=Math.floor((mx-cap-60)/islandSpacing);ix<=Math.ceil((mx+cap+60)/islandSpacing);ix++)
  for(let iz=Math.floor((mz-cap-60)/islandSpacing);iz<=Math.ceil((mz+cap+60)/islandSpacing);iz++){
   const slot=islandSlot(ix,iz);if(slot.empty)continue;
   gap=Math.min(gap,Math.hypot(Math.max(Math.abs(mx-slot.x)-slot.rx*1.5,0),Math.max(Math.abs(mz-slot.z)-slot.rz*1.5,0)));
  }
 return gap;
}
// The sea floor below the whole play area must be deep (no island flank, no shoal), so the sand shelf the prologue
// draws is always the highest ground. The floor is sampled every 14 units.
function tutorialSiteOk(x,z){
 if(offshore(x,z)<120)return false;
 for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++)if(bottomAt(x+a*14,z+b*14)>seaLevel-52)return false;
 return true;
}
// A calm patch of open sea with deep water below it, as far from islands as the (dense) archipelago allows: the
// first site of a spiral walk with 120 units of clear water wins, otherwise the roomiest one. The prologue hides
// every other island, city and seabed structure and ignores their collision (see `blocked`), so this only
// decides where the memory starts. Deterministic per world seed; cached.
function tutorialSite(){
 if(tutorialSites.has(worldSeed))return tutorialSites.get(worldSeed);
 let site=null,best=-1;
 for(let k=0;k<240&&best<120;k++){
  const a=k*2.39996+.6,r=300+k*20,x=Math.round(Math.cos(a)*r),z=Math.round(Math.sin(a)*r)-200;
  if(offshore(x,z)<120)continue;
  const gap=tutorialIslandGap(x+13,z+2,120);
  if(gap<=best||!tutorialSiteOk(x,z))continue;
  best=gap;site={x,z};
 }
 tutorialSites.set(worldSeed,site);
 return site;
}
// ---- Text -----------------------------------------------------------------------------------------------------
const tutorialPlan=[
 {id:'look',title:['Look around','Umsehen'],
  line:['Lift your head, little one. Do you see how the whole reef is awake?','Heb den Kopf, Kleine. Siehst du, wie das ganze Riff erwacht ist?'],
  hint:['Move the mouse to look around. [Z] and [X] also turn the view.','Bewege die Maus, um dich umzusehen. Auch [Z] und [X] drehen die Ansicht.'],
  touch:['Open [Tools] and tap [Z] or [X] to turn the view.','Öffne [Tools] und tippe auf [Z] oder [X], um die Ansicht zu drehen.']},
 {id:'swim',title:['Swim','Schwimmen'],
  line:['Now swim to the bell buoy. Slow, easy strokes.','Jetzt schwimm zur Glockenboje. Langsame, ruhige Schläge.'],
  hint:['[W] [A] [S] [D] swim. Follow the gold ring.','[W] [A] [S] [D] schwimmen. Folge dem goldenen Ring.'],
  touch:['Drag the helm (bottom left) to swim. Follow the gold ring.','Zieh am Steuer (unten links), um zu schwimmen. Folge dem goldenen Ring.']},
 {id:'depth',title:['Rise and dive','Auftauchen und Abtauchen'],
  line:['The reef has a roof and a floor. Learn to use both.','Das Riff hat ein Dach und einen Boden. Lerne, beides zu nutzen.'],
  hint:['[Space] rises, [C] dives. Pass through the upper ring, then the lower one.','[Leertaste] steigt auf, [C] taucht ab. Durch den oberen Ring, dann durch den unteren.']},
 {id:'sprint',title:['Sprint','Sprinten'],
  line:['When nothing hunts you, you can race the current. Hold on tight.','Wenn dich nichts jagt, kannst du der Strömung davonschwimmen. Halt dich fest.'],
  hint:['Hold [Shift] while swimming to sprint. It costs stamina and only works outside a fight.','Halte [Umschalt] beim Schwimmen zum Sprinten. Das kostet Ausdauer und geht nur außerhalb eines Kampfes.'],
  touch:['Tap [Shift] to switch sprint on while swimming. It costs stamina and only works outside a fight.','Tippe auf [Umschalt], um beim Schwimmen das Sprinten einzuschalten. Das kostet Ausdauer und geht nur außerhalb eines Kampfes.']},
 {id:'shells',title:['Collect','Sammeln'],
  line:['Pearl shells! Gently now, they open for a friendly voice.','Perlmuscheln! Ganz sacht, für eine freundliche Stimme öffnen sie sich.'],
  hint:['Swim close to a shell and press [E]. Collect all three.','Schwimm nah an eine Muschel und drücke [E]. Sammle alle drei.']},
 {id:'shoot',title:['Tide shot','Gezeitenschuss'],
  line:['These buoys are for practice. They cannot hurt you, and you cannot hurt them.','Diese Bojen sind zum Üben. Sie können dir nichts tun, und du ihnen auch nicht.'],
  hint:['Press [F] to fire a Tide shot (it reaches 150 m). Hit all three buoys.','Drücke [F] für einen Gezeitenschuss (Reichweite 150 m). Triff alle drei Bojen.']},
 {id:'charge',title:['Charged shot','Ladeschuss'],
  line:['Hold your breath, then let it go: a bigger bolt, a longer reach.','Halte den Atem an und lass ihn dann los: ein größerer Schuss mit größerer Reichweite.'],
  hint:['Hold [F] until the meter fills, then release.','Halte [F], bis sich die Anzeige füllt, und lass dann los.']},
 {id:'dodge',title:['Dodge','Ausweichen'],
  line:['When something rushes you, do not push back. Slip aside.','Wenn dich etwas anstürmt, halte nicht dagegen. Weich aus.'],
  hint:['In a fight [Shift] dodges. Press it as the pulse ring reaches you.','Im Kampf weicht [Umschalt] aus. Drücke es, wenn der Impulsring dich erreicht.'],
  touch:['Tap [Shift] just as the pulse ring reaches you.','Tippe auf [Umschalt], wenn der Impulsring dich erreicht.']},
 {id:'lock',title:['Lock on','Ziel erfassen'],
  line:['Keep your eyes on one thing and the water does the rest.','Behalte eine Sache im Blick, den Rest erledigt das Wasser.'],
  hint:['Press [L] to lock onto a target in view, up to 200 m away. [L] again cycles, then releases.','Drücke [L], um ein sichtbares Ziel bis 200 m zu erfassen. Nochmal [L] wechselt, dann löst es.'],
  touch:['Open [Tools] and tap [L] to lock onto a target in view, up to 200 m away.','Öffne [Tools] und tippe auf [L], um ein sichtbares Ziel bis 200 m zu erfassen.']},
 {id:'face',title:['Face the target','Ziel anvisieren'],
  line:['Lost your bearings? Turn to face it again.','Orientierung verloren? Dreh dich wieder zum Ziel.'],
  hint:['Press [FACE] to turn toward your target at once, or toward your goal when nothing is locked.','Drücke [FACE], um dich sofort zum Ziel zu drehen, oder zu deinem Ziel, wenn nichts erfasst ist.'],
  touch:['Open [Tools] and tap [FACE] to turn toward your target at once.','Öffne [Tools] und tippe auf [FACE], um dich sofort zum Ziel zu drehen.']},
 {id:'echo',title:['Echo','Echo'],
  line:['Clicks carry farther than eyes. Send one out and listen.','Klicks tragen weiter als Augen. Schick einen hinaus und lausche.'],
  hint:['Press [P] to send an echo. Hidden things answer and get marked. Swim to the marker.','Drücke [P] für ein Echo. Verborgenes antwortet und wird markiert. Schwimm zur Markierung.'],
  touch:['Open [Tools] and tap [P] to send an echo. Hidden things answer and get marked. Swim to the marker.','Öffne [Tools] und tippe auf [P] für ein Echo. Verborgenes antwortet und wird markiert. Schwimm zur Markierung.']},
 {id:'map',title:['Map','Karte'],
  line:['Never lose the way home. The tides forget, the map does not.','Verliere nie den Heimweg. Die Gezeiten vergessen, die Karte nicht.'],
  hint:['Press [M] to open the map. Press it again to enlarge it, once more to close it.','Drücke [M] für die Karte. Nochmal vergrößert sie, ein weiteres Mal schließt sie.'],
  touch:['Open [Tools] and tap [M] to open the map. Tap it again to enlarge it, once more to close it.','Öffne [Tools] und tippe auf [M] für die Karte. Nochmal vergrößert sie, ein weiteres Mal schließt sie.']},
 {id:'journal',title:['Journal','Logbuch'],
  line:['Write down what you find. The journal remembers it for you.','Schreib auf, was du findest. Das Logbuch merkt es sich für dich.'],
  hint:['Press [N] to open the journal, then close it again.','Drücke [N], um das Logbuch zu öffnen, und schließe es wieder.'],
  touch:['Open [Tools], tap [N] to open the journal, then close it again.','Öffne [Tools], tippe auf [N], um das Logbuch zu öffnen, und schließe es wieder.']},
 {id:'air',title:['Air','Atemluft'],
  line:['You breathe air, not water. Never forget that.','Du atmest Luft, kein Wasser. Vergiss das nie.'],
  hint:['Dive with [C] and watch the O₂ dial at the top left. Then rise with [Space] to the surface to breathe.','Tauche mit [C] ab und beobachte die O₂-Anzeige oben links. Steig dann mit [Leertaste] zur Oberfläche, um zu atmen.']},
 {id:'pack',title:['Pack and Kelp Salve','Inventar und Tangsalbe'],
  line:['A scrape? Kelp mends it. I packed some for you.','Eine Schramme? Kelp heilt sie. Ich habe dir welchen eingepackt.'],
  hint:['Press [I] to open the pack, choose Kelp Salve and press Use.','Drücke [I], um das Inventar zu öffnen, wähle Tangsalbe und drücke Benutzen.'],
  touch:['Open [Tools], tap [I] to open the pack, choose Kelp Salve and press Use.','Öffne [Tools], tippe auf [I], um das Inventar zu öffnen, wähle Tangsalbe und drücke Benutzen.']},
 {id:'finale',title:['Home','Heimat'],
  line:['Sola, whatever happens, follow the air lines home. I will find you.','Sola, was auch geschieht: Folge den Luftleitungen nach Hause. Ich finde dich.'],
  hint:['','']}
];
function tutorialFaceKey(){return typeof faceTarget==='function'?'Tab':'H';}
function tutorialText(row){return mt(row[0],row[1]);}
// Touch screens have no keys: the hint swaps each key for the label of the on-screen button that sends it.
function tutorialTouch(){return !!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);}
const tutorialButtons={Space:'Space',Leertaste:'Space',C:'KeyC',Shift:'ShiftLeft',Umschalt:'ShiftLeft',E:'KeyE',F:'KeyF',L:'KeyL',P:'KeyP',M:'KeyM',N:'KeyN',I:'KeyI',Z:'KeyZ',X:'KeyX',Tab:'Tab',H:'KeyH'};
function tutorialKeyLabel(key,touch){
 if(!touch)return key;
 if(key==='Tools'){const b=byId('helmTools');return b&&b.textContent.trim()||key;}
 const code=tutorialButtons[key],b=code&&document.querySelector('[data-key="'+code+'"]');
 return b&&b.textContent.trim()||key;
}
function tutorialHintRow(step){return tutorialTouch()&&step.touch?step.touch:step.hint;}
function tutorialHintHtml(row,el){
 const touch=tutorialTouch();
 const text=tutorialText(row).replace('[FACE]','['+tutorialFaceKey()+']');
 const nodes=[];
 for(const part of text.split(/(\[[^\]]+\])/)){
  if(!part)continue;
  if(part[0]==='['){const k=document.createElement('kbd');k.textContent=tutorialKeyLabel(part.slice(1,-1),touch);nodes.push(k);}
  else nodes.push(document.createTextNode(part));
 }
 el.replaceChildren(...nodes);
}
// ---- Coach box ------------------------------------------------------------------------------------------------
function tutorialShow(){
 const el=byId('coach');if(!el)return;
 const step=tutorialPlan[tut.step];
 if(!step){el.classList.remove('show');return;}
 el.hidden=false;el.replaceChildren();
 const head=document.createElement('b'),line=document.createElement('span'),hint=document.createElement('i');
 head.textContent=mt('Mother','Mutter')+'  ·  '+(tut.step+1)+' / '+tutorialPlan.length;
 line.textContent=tutorialText(step.line);
 tutorialHintHtml(tutorialHintRow(step),hint);
 el.append(head,line);if(step.hint[0])el.append(hint);
 el.classList.add('tutorial','show');
 if(typeof coach==='object'){coach.gap=Infinity;coach.until=0;}
 tutorialBadge();
}
function tutorialHide(){
 const el=byId('coach');
 if(el){el.classList.remove('show','tutorial');el.hidden=true;}
 if(typeof coach==='object')coach.gap=time+1.6;
}
function tutorialBadge(){
 const step=tutorialPlan[tut.step];
 if(!tutorialActive||!step){clearQuestBadge('tutorial');return;}
 const goal=tutorialGoalPoint();
 setQuestBadge({id:'tutorial',kind:'tutorial',priority:10,title:mt('Lesson ','Lektion ')+(tut.step+1)+' / '+tutorialPlan.length,
  detail:tutorialText(step.title),target:goal,marker:false});
}
// ---- Hooks (installed once; they only act while the prologue runs) ---------------------------------------------
function tutorialInstall(){
 if(tut.hooked)return;
 tut.hooked=true;
 const wrap=(name,make)=>{if(typeof globalThis[name]==='function'){const base=globalThis[name];globalThis[name]=make(base);}};
 wrap('overlay',base=>function(next){const r=base.apply(this,arguments);tutorialRefreshUi();return r;});
 wrap('streamOcean',base=>function(){const r=base.apply(this,arguments);if(tutorialActive)enemies=enemies.slice(0,enemiesAt.length);return r;});
 wrap('chartVisit',base=>function(){if(!tutorialActive)return base.apply(this,arguments);});
 wrap('faceTarget',base=>function(){const r=base.apply(this,arguments);if(tutorialActive)tutorialEvent('face');return r;});
 // The journal belongs to the real campaign (spoilers, Set course, Track nearest): in the flashback it only holds a short note.
 wrap('openJournal',base=>function(){
  const r=base.apply(this,arguments);
  if(tutorialActive&&byId('journal').open){
   const note=document.createElement('p');note.className='tutorial-note';
   note.textContent=mt('The journal is empty. Mother\'s lessons come first.','Das Logbuch ist leer. Mutters Lektionen kommen zuerst.');
   byId('journalBody').replaceChildren(note);
   tutorialEvent('journal');
  }
  return r;
 });
 wrap('openPack',base=>function(){const r=base.apply(this,arguments);if(tutorialActive&&byId('pack').open)tutorialEvent('pack');return r;});
 wrap('pingOcean',base=>function(){const r=base.apply(this,arguments);if(tutorialActive&&pulse&&pulse.age<.2)tutorialEvent('ping');return r;});
 wrap('changeLock',base=>function(){if(tutorialActive)return tutorialLock();return base.apply(this,arguments);});
 // The sandbox sits in real open water: a passing whale or biome border must not pay XP or write discoveries into the save.
 wrap('gnSighted',base=>function(){if(!tutorialActive)return base.apply(this,arguments);});
 wrap('noteBiomeEntry',base=>function(){if(!tutorialActive)return base.apply(this,arguments);});
}
function tutorialEvent(name){tut.ev[name]=true;}
// Lock-on with the practice buoys (they are not in `enemies`, so the normal lock code cannot see them).
function tutorialLock(cycle=true){
 if(lock&&!cycle){lock=null;return;}
 const seen=tut.buoys.filter(b=>typeof lockable==='function'?lockable(b):true);
 if(!seen.length){lock=null;return;}
 const index=seen.indexOf(lock);
 if(index>=0&&cycle){
  const next=seen[index+1];
  if(!next){lock=null;tone(820,560,.11,.028);announce(mt('Lock released','Ziel gelöst'),1.1);return;}
  lock=next;
 }else lock=seen.reduce((a,b)=>Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z)<Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)?b:a);
 tone(680,820,.13,.033);announce(mt('Locked · Practice buoy','Erfasst · Übungsboje'),1.25);
}
// ---- Targets and prompts ---------------------------------------------------------------------------------------
function tutorialShellNear(){return tut.shells.find(s=>!s.taken&&near(s,TUT_REACH));}
function tutorialChestNear(){return tut.chest&&tut.chest.revealed&&!tut.chest.opened&&near(tut.chest,TUT_REACH+.6);}
const TUT_REACH=2.6;
function tutorialTarget(){return tutorialActive&&(tutorialPlan[tut.step]?.id==='shells'&&tutorialShellNear()||tutorialChestNear())?'tutorial':'';}
function tutorialPrompt(){
 if(!tutorialActive)return '';
 return tutorialShellNear()?mt('E · Open the pearl shell','E · Perlmuschel öffnen'):tutorialChestNear()?mt('E · Open the chest','E · Truhe öffnen'):'';
}
function tutorialInteract(){
 const shell=tutorialShellNear();
 if(shell){
  shell.taken=true;tut.pearls++;sparks(shell.x,shell.y,shell.z,'#ffe5a2',14);tone(620+tut.pearls*90,1100,.3,.05);
  announce(mt('Pearl shell · ','Perlmuschel · ')+tut.pearls+' / '+tut.shells.length,2);return;
 }
 if(tutorialChestNear()){
  tut.chest.opened=true;sparks(tut.chest.x,tut.chest.y,tut.chest.z,'#8defef',18);tone(520,1040,.4,.05);
  announce(mt('A little lantern. It still glows.','Eine kleine Laterne. Sie leuchtet noch.'),3);
 }
}
// The current lesson's destination, for the badge and the objective line.
function tutorialGoalPoint(){
 const id=tutorialPlan[tut.step]?.id;
 if(id==='swim')return tutorialAt(0,14);
 if(id==='depth')return tut.gate===0?tutorialAt(0,14,7):tutorialAt(0,14,-6);
 if(id==='sprint')return tutorialAt(14,42);
 if(id==='shells'){const s=tut.shells.filter(s=>!s.taken).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0];return s||null;}
 if(id==='shoot'||id==='charge'||id==='lock'||id==='face'){return tut.buoys[0]||null;}
 if(id==='echo'&&tut.chest?.revealed)return tut.chest;
 return null;
}
function tutorialGoal(){
 const step=tutorialPlan[tut.step],point=tutorialGoalPoint();
 const label=step?tutorialText(step.title):mt('Before the flood','Vor der Flut');
 return point?{x:point.x,y:point.y,z:point.z,label}:{x:p.x,y:p.y,z:p.z,label,freeSwim:true};
}
// ---- Lifecycle -------------------------------------------------------------------------------------------------
function tutorialCard(kicker,title,line){
 const reduced=!!preferences.motion||!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
 Object.assign(cinema,{on:true,age:0,dur:reduced?3.6:6.6,skip:false,still:reduced,dir:1,yaw:0,pitch:0,arm:0,applied:false,cue:true});
 byId('cinemaKicker').textContent=kicker;byId('cinemaTitle').textContent=title;byId('cinemaLine').textContent=line;
 byId('cinemaSkip').textContent=mt('Press any key to continue','Beliebige Taste zum Fortfahren');
 document.body.dataset.cinema=reduced?'still':'on';
 coach.gap=Infinity;
 const box=byId('coach');if(box){box.classList.remove('show');box.hidden=true;}
}
function tutorialMaybeBegin(){
 if(tutorialDone)return false;
 if(preferences.skipTutorial){tutorialDone=true;return false;}
 return tutorialBegin();
}
function tutorialBegin(replay=false){
 tutorialPending=false;
 if(tutorialActive||choir)return false;
 if(!replay&&preferences.skipTutorial){tutorialDone=true;return false;}
 const site=tutorialSite();
 if(!site){tutorialDone=true;return false;}
 tutorialInstall();
 tut.site=site;
 tut.snap={p:{...p},cam:{...cam},viewYaw,viewPitch,manualYaw,manualPitch,swimYaw,health,vitality,breath,stamina,salve:inventory.salve,lock:null,fromPause:replay,xp,pearls,history:new Set(oceanHistory),survey:surveyMode};
 tutorialActive=true;
 Object.assign(tut,{step:0,age:0,pause:0,ev:{},card:'intro',gate:0,look:0,sprint:0,deep:false,pearls:0,stepAge:0,stuck:0,wave:null,viewSeen:null});
 lock=null;shots=[];cutterRounds=[];waves=[];cancelFire();
 const start=tutorialAt(0,0);
 Object.assign(p,{x:start.x,y:start.y,z:start.z,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1});
 viewYaw=manualYaw=swimYaw=0;viewPitch=.34;manualPitch=0;
 Object.assign(cam,{x:p.x,y:p.y+3.2,z:p.z-9});
 health=vitality;stamina=100;breath=1;
 tut.buoys=[[30,60,1],[38,52,-2],[26,70,2]].map(([u,v,dy])=>({...tutorialAt(u,v,dy),hp:99,maxHp:99,kind:'buoy',dummy:true,wind:0,flash:0,hits:0,heavy:0}));
 tut.shells=[[18,46,-1.5],[23,50,-3],[17,55,-.5]].map(([u,v,dy])=>({...tutorialAt(u,v,dy),taken:false}));
 tut.chest={...tutorialAt(-20,42,-5),revealed:false,opened:false};
 oceanChunks.clear();oceanCenter='';streamOcean();
 if(typeof sectorGrade==='object')sectorGrade.at=-1;
 factionNames.buoy=mt('Practice buoy','Übungsboje');
 clearQuestBadge('objective');
 tutorialCard(mt('Before the flood · A memory','Vor der Flut · Eine Erinnerung'),mt('The nursery reef','Das Kinderriff'),
  mt('The last calm morning. Mother is waiting, and she has things to show you.','Der letzte ruhige Morgen. Mutter wartet und will dir etwas zeigen.'));
 updateObjective();tutorialRefreshUi();if(typeof updateHud==='function')updateHud();
 return true;
}
function tutorialReplay(){
 if(tutorialActive||choir)return false;
 if(mode==='pause')overlay('play');
 return tutorialBegin(true);
}
function tutorialSkip(){
 if(!tutorialActive)return;
 tutorialEnd(true);
}
function tutorialEnd(skipped){
 if(!tutorialActive)return;
 const snap=tut.snap;
 tutorialActive=false;tutorialDone=true;tutorialPending=false;
 if(lock?.dummy)lock=null;
 tut.buoys=[];tut.shells=[];tut.chest=null;tut.wave=null;tut.step=-1;
 clearQuestBadge('tutorial');
 if(cinema.on)endCinema(true);
 if(snap){
  Object.assign(p,snap.p);Object.assign(cam,snap.cam);
  viewYaw=snap.viewYaw;viewPitch=snap.viewPitch;manualYaw=snap.manualYaw;manualPitch=snap.manualPitch;swimYaw=snap.swimYaw;
  health=Math.min(vitality,Math.max(1,snap.health));breath=snap.breath;stamina=snap.stamina;inventory.salve=snap.salve;
 }
 // The memory's XP is rolled back, so is any level-up health it paid.
 if(snap){xp=snap.xp;pearls=snap.pearls;if(Number.isFinite(snap.vitality)){vitality=snap.vitality;health=Math.min(vitality,health)}for(const key of [...oceanHistory])if(!snap.history.has(key))oceanHistory.delete(key);}
 surveyMode=0;surveyVisible=false;byId('survey').hidden=true;byId('survey').classList.remove('chart');
 shots=[];lock=null;cancelFire();
 Object.assign(buddy,moteHere()?{x:p.x+1.6,y:p.y+.4,z:p.z}:{x:moteNook.x,y:moteNook.y+.15,z:moteNook.z});
 oceanChunks.clear();oceanCenter='';streamOcean();
 tutorialHide();
 updateHud();updateObjective();saveCampaign();
 if(snap?.fromPause){announce(mt('Back in the present','Zurück in der Gegenwart'),2.5);}
 else if(!skipped&&!cinema.on&&typeof beginVoyageCinema==='function'&&chapter<0&&!progressStarted())beginVoyageCinema();
 else if(!moteHere())announce(mt('Something is whistling in the wreck…','Im Wrack pfeift etwas …'),5);
 tutorialRefreshUi();
}
function progressStarted(){return xp>0||progress.some(c=>c.briefed);}
function tutorialReset(){
 tutorialInstall();
 if(tutorialActive){const el=byId('coach');if(el){el.classList.remove('show','tutorial');}}
 tutorialActive=false;tutorialDone=true;tutorialPending=false;
 tut.step=-1;tut.buoys=[];tut.shells=[];tut.chest=null;tut.wave=null;tut.snap=null;tut.ev={};
 if(lock?.dummy)lock=null;
 const skip=byId('tutorialSkip');if(skip)skip.hidden=true;
}
// A fresh voyage: Mote is absent and the prologue is pending. Tests and reset() keep the old defaults.
function newVoyage(){
 reset();
 setMoteFound(false);resetMote();
 tutorialDone=!!preferences.skipTutorial;tutorialPending=!tutorialDone;
 saveCampaign();
}
// Buttons: Skip (HUD, pause menu) and Replay (pause menu).
function tutorialRefreshUi(){
 const skip=byId('tutorialSkip'),menu=byId('tutorialBtn');
 // The pause menu's goal line would end in a dangling separator (the sandbox has no compass direction).
 if(tutorialActive&&mode==='pause'&&byId('pauseGoalContext'))uiText(byId('pauseGoalContext'),mt('Before the flood · Nursery reef','Vor der Flut · Kinderriff'));
 if(skip)skip.hidden=!(tutorialActive&&mode==='play'&&!cinema.on);
 if(menu){
  const show=mode==='pause'&&!choir;
  menu.hidden=!show;
  if(show)menu.textContent=tutorialActive?mt('Skip tutorial','Tutorial überspringen'):mt('Replay tutorial','Tutorial wiederholen');
 }
 if(skip&&!skip.hidden)skip.textContent=mt('Skip tutorial','Tutorial überspringen');
}
function tutorialMenuAction(){
 if(tutorialActive){tutorialSkip();if(mode==='pause')overlay('play');}
 else tutorialReplay();
}
// ---- Per-frame logic -------------------------------------------------------------------------------------------
function tutorialAngle(a,b){return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));}
function tutorialDone1(){
 // Marks the current lesson complete: chime, sparks and a short pause before the next one.
 sparks(p.x,p.y,p.z,'#ffe3a6',12);tone(660,990,.22,.045);tut.pause=1.0;
}
function tutorialLessonDone(id,dt){
 const u=tut;
 switch(id){
  case 'look':{
   const now={v:viewYaw,m:manualYaw,pi:manualPitch};
   if(u.viewSeen)u.look+=tutorialAngle(now.v,u.viewSeen.v)+tutorialAngle(now.m,u.viewSeen.m)*.5+Math.abs(now.pi-u.viewSeen.pi);
   u.viewSeen=now;return u.look>=.9;
  }
  case 'swim':return near(tutorialAt(0,14),TUT_REACH);
  case 'depth':{
   if(u.gate===0&&near(tutorialAt(0,14,7),TUT_REACH+.4)){u.gate=1;sparks(p.x,p.y,p.z,'#ffe3a6',8);tone(560,760,.15,.035);tutorialBadge();}
   return u.gate===1&&near(tutorialAt(0,14,-6),TUT_REACH+.4);
  }
  case 'sprint':{
   if(typeof sprinting!=='undefined'&&sprinting||u.ev.sprint)u.sprint+=dt;
   return u.sprint>=.7&&near(tutorialAt(14,42),TUT_REACH+.8);
  }
  case 'shells':return u.pearls>=u.shells.length;
  case 'shoot':return u.buoys.every(b=>b.hits>0);
  case 'charge':return u.buoys.some(b=>b.heavy>0);
  case 'dodge':return !!u.ev.dodged;
  case 'lock':return !!(lock&&lock.dummy);
  case 'face':return !!u.ev.face;
  case 'echo':return !!(u.chest&&u.chest.revealed&&near(u.chest,TUT_REACH+.6));
  case 'map':return surveyMode!==0;
  case 'journal':return !!u.ev.journal;
  case 'air':{
   if(p.y<seaLevel-12)u.deep=true;
   return u.deep&&p.y>=seaLevel-.9;
  }
  case 'pack':return inventory.salve<u.salve0||u.ev.healed||health>=Math.min(vitality,u.healthTarget??vitality);
  case 'finale':return u.stepAge>6.5;
 }
 return false;
}
function tutorialEnter(id){
 const u=tut;
 u.stepAge=0;u.stuck=0;u.ev={};
 if(id==='depth')u.gate=0;
 if(id==='sprint')u.sprint=0;
 if(id==='shoot'||id==='charge')for(const b of u.buoys){b.hits=0;b.heavy=0;}
 if(id==='lock'||id==='face'){lock=null;}
 if(id==='face'){u.faceBase=Math.atan2(u.buoys[0].x-p.x,u.buoys[0].z-p.z);}
 if(id==='dodge'){u.wave=null;u.waveClock=0;}
 if(id==='map'){surveyMode=0;surveyVisible=false;byId('survey').hidden=true;byId('survey').classList.remove('chart');}
 if(id==='air'){breath=.55;u.deep=false;}
 if(id==='pack'){u.salve0=inventory.salve+1;inventory.salve=u.salve0;u.healthTarget=Math.min(vitality,Math.max(3,Math.round(vitality*.5)));health=Math.max(1,Math.round(vitality*.3));u.healthStart=health;updateHud();}
 tutorialShow();
}
function tutorialTick(dt){
 if(!tutorialActive)return;
 const u=tut;
 u.age+=dt;
 if(cinema.on){tutorialRefreshUi();return;}
 // Intro card done: the first lesson starts.
 if(u.card==='intro'){u.card='';tutorialEnter(tutorialPlan[u.step].id);tutorialRefreshUi();}
 if(u.card==='outro'){tutorialEnd(false);return;}
 u.stepAge+=dt;
 // Keep the lesson in the shallows: a soft floor, and a leash back to the start.
 const floor=seaLevel-tutorialRange.floor;
 if(p.y<floor){p.y=floor;if(p.vy<0)p.vy=0;}
 const mid=tutorialAt(18,34);
 if(Math.hypot(p.x-mid.x,p.z-mid.z)>tutorialRange.leash){
  const s=tutorialAt(0,0);Object.assign(p,{x:s.x,y:s.y,z:s.z,vx:0,vy:0,vz:0});announce(mt('The reef calls you back','Das Riff ruft dich zurück'),2.5);
 }
 // The lessons before the air lesson are long: keep a comfortable breath so nobody drowns before the dial is explained.
 if(u.card===''&&tutorialPlan[u.step]?.id!=='air'&&breath<.6)breath=Math.min(.6,breath+dt*.5);
 tutorialShots(dt);
 // Props that answer to the lesson.
 const step=tutorialPlan[u.step];
 if(!step){tutorialEnd(false);return;}
 for(const b of u.buoys)b.flash=Math.max(0,b.flash-dt);
 if(step.id==='dodge')tutorialWave(dt);
 if(step.id==='dodge'&&typeof markCombat==='function')markCombat();
 if(step.id==='echo'&&u.ev.ping&&!u.chest.revealed){
  u.chest.revealed=true;sparks(u.chest.x,u.chest.y,u.chest.z,'#8defef',20);tone(900,1500,.4,.05);
  announce(mt('Something answers from the coral · Swim to the marker','Etwas antwortet aus den Korallen · Schwimm zur Markierung'),5);
  if(typeof addMarker==='function')addMarker({id:'tutorial/chest',x:u.chest.x,y:u.chest.y,z:u.chest.z,kind:'loot',label:mt('Hidden chest','Versteckte Truhe'),ttl:Infinity,reach:2});
  tutorialBadge();
 }
 if(step.id==='pack'&&inventory.salve<u.salve0){u.ev.healed=true;}
 // The lesson is a gentle ring or prop; progress is checked in lesson order.
 if(u.pause>0){u.pause-=dt;if(u.pause<=0)tutorialAdvance();return;}
 if(tutorialLessonDone(step.id,dt)){
  if(step.id==='finale'){u.card='outro';tutorialCard(mt('The flood','Die Flut'),mt('Then the water rose','Dann stieg das Wasser'),
   mt('The wardens opened the sluices. Nothing was ever the same again.','Die Wärter öffneten die Schleusen. Nichts war je wieder wie zuvor.'));u.pause=0;return;}
  tutorialDone1();
 }
 u.stuck+=dt;
 if(u.stuck>80&&!u.stuckHint){u.stuckHint=true;announce(mt('Stuck? Esc opens the menu, where you can skip the tutorial.','Hängst du fest? Esc öffnet das Menü, dort kannst du das Tutorial überspringen.'),5);}
 // Keep the HUD helpers in sync a few times a second.
 if(Math.floor(u.age*4)!==Math.floor((u.age-dt)*4))tutorialBadge();
 u.orbit+=dt;
}
function tutorialAdvance(){
 const u=tut;
 u.stuckHint=false;
 u.step++;
 if(u.step>=tutorialPlan.length){tutorialEnd(false);return;}
 tutorialEnter(tutorialPlan[u.step].id);
 if(typeof updateHud==='function')updateHud();
}
// Shots fired at the buoys: each frame test the stretch a bolt flew since the last frame.
function tutorialShots(dt){
 for(const shot of shots){
  if(!shot.tp&&!shot.assisted){
   // A bolt fired roughly at a buoy is steered onto it, like the aim assist on real targets.
   shot.assisted=true;
   // A locked buoy takes the shot, like a locked enemy does; otherwise the buoy closest to the line of fire.
   const locked=lock&&lock.dummy&&tut.buoys.includes(lock);let best=locked?.5:.93,aim=null;
   for(const b of locked?[lock]:tut.buoys){
    const x=b.x-shot.x,y=b.y-shot.y,z=b.z-shot.z,d=Math.hypot(x,y,z);
    if(d<.5||d>(shot.reach||30))continue;
    const dot=(x*shot.dx+y*shot.dy+z*shot.dz)/d;
    if(dot>best){best=dot;aim={dx:x/d,dy:y/d,dz:z/d};}
   }
   if(aim)Object.assign(shot,aim);
  }
  const from=shot.tp||{x:shot.x-shot.dx,y:shot.y-shot.dy,z:shot.z-shot.dz};
  for(const b of tut.buoys){
   const sx=shot.x-from.x,sy=shot.y-from.y,sz=shot.z-from.z,len=Math.max(1e-6,sx*sx+sy*sy+sz*sz);
   const k=Math.max(0,Math.min(1,((b.x-from.x)*sx+(b.y-from.y)*sy+(b.z-from.z)*sz)/len));
   const d=Math.hypot(from.x+sx*k-b.x,from.y+sy*k-b.y,from.z+sz*k-b.z);
   if(d<(shot.heavy?1.5:1.1)&&shot.t>0){
    b.hits++;b.flash=.45;if(shot.heavy)b.heavy++;shot.t=0;
    sprayBurst(b.x,b.y,b.z,-shot.dx,-shot.dy,-shot.dz,shot.heavy?1.7:1,'impact');sparks(b.x,b.y,b.z,'#ffe3a6',shot.heavy?14:8);tone(shot.heavy?420:560,shot.heavy?640:880,.2,.04);
   }
  }
  shot.tp={x:shot.x,y:shot.y,z:shot.z};
 }
}
// The dodge lesson: a harmless pulse ring spreads from the first buoy. Slipping aside as it passes completes the lesson.
function tutorialWave(dt){
 const u=tut,b=u.buoys[0];
 if(!u.wave){
  if((u.waveClock=(u.waveClock||0)+dt)>1.5){u.wave={x:b.x,y:b.y,z:b.z,r:.6,passed:false,dodged:false};u.waveClock=0;tone(180,110,.5,.07);}
  return;
 }
 const w=u.wave,before=w.r;w.r+=dt*7.5;
 const d=Math.hypot(p.x-w.x,p.y-w.y,p.z-w.z);
 if(dodge>0&&Math.abs(d-w.r)<7)w.dodged=true;
 if(!w.passed&&d<w.r+.8&&d>before-.8){
  w.passed=true;
  if(w.dodged){u.ev.dodged=true;}else{announce(mt('Too slow · Press Shift just as the ring reaches you','Zu langsam · Drücke Umschalt, wenn der Ring dich erreicht'),2.6);sparks(p.x,p.y,p.z,'#9fd8f0',6);}
 }
 if(w.r>d+6||w.r>50){u.wave=null;u.waveClock=0;}
}
// ---- Drawing ---------------------------------------------------------------------------------------------------
function tutorialBeluga(x,y,z,angle,scale,calf,phase){
 const sin=Math.sin(angle),cos=Math.cos(angle),beat=Math.sin(time*2.7+phase)*.15;
 const at=(u,v,w)=>[x+(u*cos+w*sin)*scale,y+(v+Math.max(0,-w-.3)*beat)*scale,z+(w*cos-u*sin)*scale];
 const colors=calf?['#9aa9ae','#7e949c','#62808c']:['#eceee4','#c6d4cf','#9fb7ba'];
 mesh(...at(0,0,-.12),.52*scale,.45*scale,1.24*scale,colors,angle,13);
 mesh(...at(0,.15,.83),.42*scale,.45*scale,.49*scale,colors,angle,13);
 mesh(...at(0,-.065,1.12),.31*scale,.19*scale,.33*scale,colors,angle,10);
 mesh(...at(0,-.04,-1.15),.19*scale,.17*scale,.54*scale,colors,angle,10);
 for(const side of [-1,1]){
  mesh(...at(side*.32,-.05,-1.54),.42*scale,.066*scale,.22*scale,colors,angle+side*.24,9);
  mesh(...at(side*.46,-.20,-.26),.17*scale,.085*scale,.39*scale,colors,angle-side*.63,9);
  mesh(...at(side*.392,.105,.94),.038*scale,.042*scale,.049*scale,['#273d47'],angle,7);
 }
}
function tutorialHoop(q,color,live){
 if(!attends(q.x,q.y,q.z,3,90))return;
 const r=2.4,t=live&&!preferences.motion?time:0;
 const point=(a,d)=>[q.x+Math.cos(a)*d*yawCos,q.y+Math.sin(a)*d,q.z-Math.cos(a)*d*yawSin];
 for(let i=0;i<32;i++){
  const a=i/32*TAU,b=a+.17,pulse=live&&i%8===Math.floor(t*3)%8;
  polygon([point(a,r),point(b,r),point(b,r+(pulse?.26:.1)),point(a,r+(pulse?.26:.1))],live?(pulse?'#fff0c2':color):'#92cfdf6a',null,null,surface.light);
 }
 if(live)branch([q.x,q.y+r,q.z],[q.x,Math.min(seaLevel-.5,q.y+16),q.z],.04,.02,'#ffe6a4aa',5,surface.light);
}
function tutorialReef(){
 const s=tutorialStart(),base=seaLevel-tutorialRange.floor-1.7;
 // Warm nursery shelf the calves play on: a wide sand disc ringed by low dunes, with coral heads, fans, sea grass and kelp.
 const c=tutorialAt(18,34);
 const sand=['#d6c08c','#b49c6c','#85704c'];
 if(attends(c.x,base,c.z,80,170))mesh(c.x,base-1.2,c.z,74,1.9,74,sand,0,22,surface.sand);
 for(let i=0;i<9;i++){
  const a=i*.7+.4,r=46+(i%3)*9,x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r;
  if(attends(x,base,z,16,150))mesh(x,base-.3,z,14+(i%4)*3,1.1+(i%2)*.4,11+(i%3)*3,['#d9c697','#b9a275','#8b7650'],a,14,surface.sand);
 }
 for(let i=0;i<46;i++){
  const a=i*2.399,r=7+Math.sqrt(i)*9.5,x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r;
  if(!attends(x,base,z,5,110))continue;
  const h=1.1+((i*37)%11)*.16,hue=i%4;
  const col=[['#ff9d7a','#e0705e','#a8453f'],['#ffd27a','#e6a84f','#b3742d'],['#f0a0c4','#c76d9b','#8f4570'],['#9be4c9','#5eb8a0','#2f7d70']][hue];
  mesh(x,base+h*.5,z,.6+h*.35,h*.6,.6+h*.3,col,a,9,surface.stone);
  if(i%3===0)mesh(x+.5,base+h*.7,z-.3,.3,h*.4,.3,col,a+1,8,surface.stone);
  if(i%2===0){
   const sway=preferences.motion?0:Math.sin(time*.9+i)*.5;
   branch([x+.7,base+.1,z+.5],[x+.7+sway,base+3.4+(i%5)*.5,z+.5+sway*.6],.07,.03,i%4===1?'#8fbf72':'#5f9a63',5,surface.plant);
  }
  // Sea fans: a flat, ribbed colour wheel that stands in the current, and a tuft of grass beside the heads.
  if(i%3===1){
   const fan=[['#ff7f9a','#d94f73','#9c2f4f'],['#ffb347','#e68a2e','#a85a1c'],['#c58cff','#9a5fd6','#6b3d9e']][(i>>1)%3],sway=preferences.motion?0:Math.sin(time*.7+i)*.12;
   branch([x-.9,base+.2,z],[x-.9+sway,base+1.1+h*.5,z],.12,.03,'#9c6a4f',5,surface.plant);
   mesh(x-.9+sway,base+1.5+h*.5,z,.95+h*.2,.85+h*.2,.07,fan,a*.4,10,surface.plant);
  }
  if(i%4===3){
   for(let g=0;g<5;g++){
    const sway=preferences.motion?0:Math.sin(time*1.3+i+g)*.35,ga=g*1.26+i;
    branch([x+Math.cos(ga)*.35,base+.1,z+Math.sin(ga)*.35],[x+Math.cos(ga)*.5+sway,base+1.5+g*.12,z+Math.sin(ga)*.5+sway*.5],.05,.015,g%2?'#79c27a':'#58a867',4,surface.plant);
   }
  }
 }
 // Sunlight falling through the surface: a few slim, faint shafts over the shelf, and a brighter one over each lesson.
 for(let i=0;i<5;i++){
  const x=c.x-24+i*14,z=c.z+((i*53)%40)-20;
  if(attends(x,base+14,z,6,150))branch([x,seaLevel-1,z],[x+4,base+.2,z+2],.5,1.3,'#ffe7a42e',5,surface.light);
 }
 for(const [u,v,dy] of [[0,14,0],[18,48,-1],[-20,42,-4]]){
  const q=tutorialAt(u,v,dy);
  if(attends(q.x,q.y,q.z,6,120))branch([q.x-3,seaLevel-1,q.z-2],[q.x,q.y-5,q.z],.7,.9,'#fff0b840',6,surface.light);
 }
 // Little shoals of reef fish circling the lessons: gold, coral and silver, tails swinging.
 const shoals=[[2,20,1.2,'#ffd45e','#f29a2e'],[24,44,-1.5,'#ff8f6e','#d8553e'],[-14,34,-3,'#cfe9ee','#86b6c4'],[30,66,2,'#ffe59a','#f0b24a']];
 for(let k=0;k<shoals.length;k++){
  const [u,v,dy,c1,c2]=shoals[k],hub=tutorialAt(u,v,dy);
  if(!attends(hub.x,hub.y,hub.z,10,110))continue;
  for(let i=0;i<7;i++){
   const t=preferences.motion?i*.9:time*(.5+k*.04)+i*.9,r=3.2+(i%3)*.9+k*.2,a=t+k*1.7;
   const x=hub.x+Math.cos(a)*r,z=hub.z+Math.sin(a)*r,y=hub.y+Math.sin(t*1.7+i)*.7+(i%3)*.35,heading=-a;
   mesh(x,y,z,.11,.09,.24,[c1,c2],heading,8,surface.skin);
   const tail=Math.sin(t*9+i)*.07;
   mesh(x-Math.sin(heading)*.26+tail,y,z-Math.cos(heading)*.26,.04,.1,.08,[c2],heading,6,surface.skin);
  }
 }
}
function tutorialScene(){
 const step=tutorialPlan[tut.step];if(!step)return;
 tutorialReef();
 // Mother stays close to the start; the pod drifts a little further out.
 const t=preferences.motion?0:time*.15;
 const m=tutorialAt(5+Math.sin(t*3.1)*4,9+Math.cos(t*3.1)*3.5,1.2);
 const finale=step.id==='finale',face=Math.atan2(p.x-m.x,p.z-m.z);
 tutorialBeluga(m.x,m.y,m.z,finale?face:t*3.1+1.2,1.35,false,0);
 for(let i=0;i<3;i++){
  const q=tutorialAt(-16+Math.sin(t*2+i*2.1)*5,26+Math.cos(t*2+i*2.1)*4,2.5-i*1.4);
  tutorialBeluga(q.x,q.y,q.z,t*2+i*2.1+1.5,i===2?.62:1,i===2,i+1);
 }
 // Lesson props.
 const id=step.id;
 const gates={swim:[tutorialAt(0,14)],depth:[tutorialAt(0,14,7),tutorialAt(0,14,-6)],sprint:[tutorialAt(14,42)]}[id];
 if(gates)gates.forEach((q,i)=>tutorialHoop(q,'#f8cb76',id!=='depth'||i===tut.gate));
 for(const shell of tut.shells){
  if(shell.taken||!attends(shell.x,shell.y,shell.z,2,90))continue;
  const open=.18+.1*Math.sin(time*2+shell.z);
  mesh(shell.x,shell.y-open,shell.z,.5,.14,.4,['#f1d9d0','#cba79c','#98756c'],shell.z,10,surface.stone);
  mesh(shell.x,shell.y+open,shell.z,.5,.14,.4,['#f6e6df','#d8b8ad','#a1827a'],shell.z,10,surface.stone);
  mesh(shell.x,shell.y,shell.z,.14,.14,.14,['#fffbe8','#e9e2c4'],0,9,surface.light);
 }
 for(const b of tut.buoys){
  if(!attends(b.x,b.y,b.z,3,150))continue;
  const bob=b.y+.15*Math.sin(time*1.4+b.z),hot=b.flash>0;
  mesh(b.x,bob,b.z,.75,.75,.75,hot?['#fff0c2','#ffd27a','#d99a3a']:['#ff8d6e','#d9563f','#8e2f25'],0,12,surface.skin);
  mesh(b.x,bob+.2,b.z,.78,.16,.78,['#fff4e0','#e9d7b8'],0,12,surface.skin);
  mesh(b.x,bob+.95,b.z,.12,.3,.12,['#ffe6a4'],0,8,surface.light);
  branch([b.x,bob-.7,b.z],[b.x,Math.max(seaLevel-tutorialRange.floor,bob-9),b.z],.05,.04,'#8c7a5c',5,surface.cloth);
  if(lock===b)drawPressureRing(b.x,bob-.3,b.z,1.3,false,'#b8efde88');
 }
 const chest=tut.chest;
 if(chest&&attends(chest.x,chest.y,chest.z,3,120)){
  if(chest.revealed&&!chest.opened){
   mesh(chest.x,chest.y,chest.z,.6,.36,.42,['#a8825a','#7a5a3c','#4a3626'],0,10,surface.stone);
   mesh(chest.x,chest.y+.3,chest.z,.5,.1,.38,['#c9a56e','#9b7a46'],0,10,surface.stone);
   mesh(chest.x,chest.y+.75+.1*Math.sin(time*3),chest.z,.16,.16,.16,['#fffbd8','#8defef'],0,9,surface.light);
   drawPressureRing(chest.x,chest.y-.3,chest.z,1.1+.2*Math.sin(time*2.4),false,'#8defee77');
  }
  // The coral that hides it.
  for(let i=0;i<4;i++){const a=i*1.6+.5;mesh(chest.x+Math.cos(a)*1.4,chest.y-.2+i*.25,chest.z+Math.sin(a)*1.4,.9,1.1,.9,['#e69a8d','#c5675a','#8c403a'],a,9,surface.stone);}
 }
 if(tut.wave)drawPressureRing(tut.wave.x,tut.wave.y,tut.wave.z,tut.wave.r,true,'#9fd8f09a');
}
function drawTutorial(){
 if(!tutorialActive)return;
 tutorialScene();
}
// ---- Wiring ----------------------------------------------------------------------------------------------------
try{const saved=JSON.parse(localStorage.getItem('beluga-settings'));if(saved&&saved.skipTutorial===true)preferences.skipTutorial=true;}catch{}
{
 const skip=byId('tutorialSkip'),menu=byId('tutorialBtn'),box=byId('skipTutorial'),options=byId('options');
 if(skip)skip.onclick=()=>tutorialSkip();
 if(menu)menu.onclick=tutorialMenuAction;
 if(box){
  box.onchange=()=>{
   preferences.skipTutorial=box.checked;
   try{localStorage.setItem('beluga-settings',JSON.stringify(preferences));}catch{}
  };
 }
 if(options&&box&&options.addEventListener)options.addEventListener('click',()=>{box.checked=!!preferences.skipTutorial;});
}
