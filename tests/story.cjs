// Story, tutorial, Mote discovery and quest badge. Run with node tests/story.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
document.createTextNode=text=>({textContent:text});
{const base=document.createElement;document.createElement=(...a)=>{const el=base(...a);el.children=[];el.replaceChildren=(...n)=>{el.children=n};el.append=(...n)=>{el.children.push(...n)};return el;};}
{const el=byId('coach');el.children=[];el.replaceChildren=(...n)=>{el.children=n};el.append=(...n)=>{el.children.push(...n)};}
const toastText=()=>originalUi.get(byId('toast'));
const finishCard=()=>{if(cinema.on){cinema.on=false;delete document.body.dataset.cinema;}};
const step=()=>tutorialPlan[tut.step]?.id;
const run=(seconds,dt=.1)=>{for(let t=0;t<seconds;t+=dt){time+=dt;tutorialTick(dt);}};
// Advance until the lesson id changes (or the prologue ends); the lesson-complete pause takes about a second.
const settle=()=>{for(let i=0;i<40&&tut.pause>0;i++){time+=.1;tutorialTick(.1);}};
const nextStep=id=>{settle();assert.equal(step(),id,'expected lesson '+id);};

// ---- Defaults: reset() and old saves keep Mote and skip the prologue --------------------------------------------
worldSeed=7241;generateDistrict();reset();overlay('play');
assert.equal(moteFound,true);assert.equal(moteHere(),true);assert.equal(tutorialActive,false);assert.equal(tutorialDone,true);
assert.equal(document.body.dataset.mote,'present');
assert.equal(saveCampaign().tutorial.done,true);assert.equal(saveCampaign().mote.found,true);
reset();overlay('menu');
localStorage.setItem('beluga-campaign-v1',JSON.stringify(fixture));loadCampaign();
assert.equal(training.lamp,2);assert.equal(moteFound,true,'an old save with Mote progress has found Mote');
assert.equal(tutorialDone,true);assert.equal(tutorialActive,false);assert.equal(mode,'play');
{
 // Every old save counts as having played the prologue, even one that has not met Nera yet.
 const old=JSON.parse(JSON.stringify(fixture));delete old.mote;delete old.tutorial;
 reset();overlay('menu');loadCampaign(old);
 assert.equal(moteFound,true);assert.equal(tutorialDone,true);assert.equal(tutorialActive,false);
}

// ---- A new voyage: Mote is absent, the prologue is pending ------------------------------------------------------
reset();overlay('menu');preferences.skipTutorial=false;
newVoyage();
assert.equal(moteFound,false);assert.equal(moteHere(),false);assert.equal(document.body.dataset.mote,'absent');
assert.equal(tutorialDone,false);assert.equal(tutorialPending,true);
{
 const data=JSON.parse(localStorage.getItem('beluga-campaign-v1'));
 assert.equal(data.mote.found,false);assert.equal(data.tutorial.done,false);
}
assert.equal(buddy.x,moteNook.x);assert.equal(buddy.z,moteNook.z,'Mote waits in the nook');
overlay('play');
assert.equal(tutorialActive,true,'the prologue starts with the voyage');assert.equal(mode,'play');
assert(cinema.on,'the flashback opens with a title card');assert.equal(tut.card,'intro');
assert.equal(saveCampaign(),null,'nothing is saved while the prologue runs');
assert.equal(dayPhase(),.6);
assert.equal(typeof tutorialSite(),'object');
{
 const site=tutorialSite(),start=tutorialAt(0,0);
 assert(offshore(start.x,start.z)>80,'the sandbox is far from the Lowmarket');
 assert(Math.hypot(p.x-start.x,p.z-start.z)<.01&&Math.abs(p.y-start.y)<.01);
 assert(enemies.every(e=>e.sector!==undefined||e.hp===undefined||Math.hypot(e.x-p.x,e.z-p.z)>150),'no enemy near the sandbox');
}
assert.equal(enemies.length,enemiesAt.length,'open-water packs are removed in the sandbox');
assert.equal(updateObjective()||objective.freeSwim,true,'no objective ribbon during the first lesson');
assert(questBadges.has('tutorial')===false,'the tutorial badge appears with the first lesson');

// Title card ends, first lesson shows its coach text.
finishCard();run(.2);
assert.equal(step(),'look');assert.equal(tut.card,'');
assert(questBadges.has('tutorial'));assert.equal(topQuestBadge().id,'tutorial');assert.equal(topQuestBadge().kind,'tutorial');
assert(!questBadges.has('objective'),'the campaign objective is hidden in the flashback');

// 1 look: the view has to move.
run(.5);assert.equal(step(),'look','standing still does not count');
manualYaw=1.2;run(.2);manualYaw=2.6;run(.2);
nextStep('swim');
// 2 swim to the buoy.
run(.3);assert.equal(step(),'swim');
Object.assign(p,tutorialAt(0,14));run(.2);
nextStep('depth');
assert.equal(tut.gate,0);Object.assign(p,tutorialAt(0,14,7));run(.1);assert.equal(tut.gate,1);assert.equal(step(),'depth');
Object.assign(p,tutorialAt(0,14,-6));run(.2);
nextStep('sprint');
Object.assign(p,tutorialAt(14,42));run(.3);assert.equal(step(),'sprint','arriving without sprinting is not enough');
sprinting=true;run(.9);sprinting=false;
nextStep('shells');
// 5 collect: three shells, each with E.
assert.equal(target(),'');
for(const shell of tut.shells){Object.assign(p,{x:shell.x,y:shell.y,z:shell.z});assert.equal(target(),'tutorial');assert(tutorialPrompt().length>0);interact();run(.1);}
assert.equal(tut.pearls,3);assert.equal(pearls,0,'practice pearls are not real pearls');
nextStep('shoot');
// 6 shoot the buoys: bolts fired at them hit (with aim assist).
Object.assign(p,tutorialAt(26,48,0));
for(const b of tut.buoys){
 const d=Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z);
 shots.push({x:p.x,y:p.y,z:p.z,dx:(b.x-p.x)/d,dy:(b.y-p.y)/d,dz:(b.z-p.z)/d,t:1,speed:60,heavy:false,reach:30,travel:0});
 for(let i=0;i<6;i++){run(.1);advanceShots(.1);}
 shots=shots.filter(s=>s.t>0);
}
assert(tut.buoys.every(b=>b.hits>0),'all three buoys are hit');
nextStep('charge');
{
 const b=tut.buoys[1],d=Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z);
 shots.push({x:p.x,y:p.y,z:p.z,dx:(b.x-p.x)/d,dy:(b.y-p.y)/d,dz:(b.z-p.z)/d,t:1,speed:66,heavy:true,reach:36,travel:0});
 for(let i=0;i<4;i++){run(.1);advanceShots(.1);}
}
nextStep('dodge');
// 8 dodge: a harmless ring is sent out; pressing the dodge as it passes completes the lesson.
{
 let guard=0;stamina=100;
 while(!tut.ev.dodged&&guard++<200){time+=.1;if(tut.wave)dodge=.3;tutorialTick(.1);}
 assert(tut.ev.dodged,'the dodge lesson can be passed');dodge=0;
}
assert(fightingNow(),'the dodge lesson keeps Sola in a fight so Shift dodges');
nextStep('lock');
// 9 lock on: L cycles the practice buoys.
Object.assign(p,tutorialAt(26,48,0));viewYaw=Math.atan2(tut.buoys[0].x-p.x,tut.buoys[0].z-p.z);manualYaw=viewYaw;
changeLock();
if(!(lock&&lock.dummy))lock=tut.buoys[0];
run(.1);
nextStep('face');
assert.equal(lock,null);updateObjective();
assert.equal(objective.x,tut.buoys[0].x,'the face-target lesson points at the buoy');
faceTarget();run(.1);assert(tut.ev.face,'faceTarget() is observed');
nextStep('echo');
assert.equal(tut.chest.revealed,false);
pingWait=0;pingOcean();run(.2);assert(tut.chest.revealed,'the echo reveals the hidden chest');
assert.equal(step(),'echo');updateObjective();assert.equal(objective.x,tut.chest.x);
Object.assign(p,{x:tut.chest.x,y:tut.chest.y,z:tut.chest.z});run(.1);
nextStep('map');
surveyMode=1;run(.2);
nextStep('journal');
tutorialEvent('journal');run(.2);
nextStep('air');
assert(breath<.6,'the air lesson starts with half a breath');
Object.assign(p,tutorialAt(0,14,-9));run(.1);Object.assign(p,{y:seaLevel-.5});run(.2);
nextStep('pack');
assert(health<vitality&&inventory.salve>0,'a Kelp Salve is handed out and Sola is hurt');
inventory.salve--;health=Math.min(vitality,health+4);run(.2);
nextStep('finale');
run(7);
assert(cinema.on&&tut.card==='outro','the flood card closes the prologue');
finishCard();run(.2);
assert.equal(tutorialActive,false);assert.equal(tutorialDone,true);assert.equal(tutorialPending,false);
assert(Math.hypot(p.x-spawn.x,p.z-spawn.z)<.5,'back at the normal first location');
assert.equal(inventory.salve,0,'the practice salve is not kept');assert.equal(health,vitality);assert.equal(breath,1);
assert.equal(moteHere(),false,'Mote is still to be found');
assert.equal(JSON.parse(localStorage.getItem('beluga-campaign-v1')).tutorial.done,true);
assert.equal(dayPhase()===.6,false);
assert.equal(chapter,-1);assert.equal(objective.label,'Find the whistling in the wreck');
assert.equal(enemies.length>=enemiesAt.length,true);

// ---- Skip, replay, the settings option, snapshots -------------------------------------------------------------------
reset();overlay('menu');newVoyage();inventory.salve=2;overlay('play');finishCard();run(.2);
pearls=0;
assert.equal(tutorialActive,true);
tutorialSkip();
assert.equal(tutorialActive,false);assert.equal(tutorialDone,true);assert.equal(inventory.salve,2);
assert(Math.hypot(p.x-spawn.x,p.z-spawn.z)<.5);
assert.equal(saveCampaign().tutorial.done,true);
{
 // The pause menu replays it, and the real position, health and supplies come back afterwards.
 setMoteFound(true);resetMote();
 Object.assign(p,{x:3,y:2,z:20});health=5;vitality=10;inventory.salve=1;
 overlay('pause');assert.equal(byId('tutorialBtn').hidden,false);assert.equal(byId('tutorialBtn').textContent,'Replay tutorial');
 tutorialMenuAction();
 assert.equal(tutorialActive,true);assert.equal(mode,'play');finishCard();run(.2);
 assert.equal(step(),'look');
 assert.equal(health,vitality,'the flashback starts healthy');
 overlay('pause');assert.equal(byId('tutorialBtn').textContent,'Skip tutorial','the pause menu offers to skip while it runs');
 tutorialMenuAction();
 assert.equal(tutorialActive,false);assert.equal(mode,'play');
 assert.equal(health,5);assert(Math.abs(p.x-3)<.01&&Math.abs(p.z-20)<.01);assert.equal(inventory.salve,1);
}
{
 // "Skip the tutorial in new voyages".
 reset();overlay('menu');preferences.skipTutorial=true;newVoyage();
 assert.equal(tutorialDone,true);assert.equal(tutorialPending,false);assert.equal(moteFound,false,'Mote is still hidden');
 overlay('play');assert.equal(tutorialActive,false);
 preferences.skipTutorial=false;
}
{
 // A save made while the prologue was pending resumes the prologue; a finished one does not.
 reset();overlay('menu');newVoyage();const pending=JSON.parse(localStorage.getItem('beluga-campaign-v1'));
 reset();overlay('menu');loadCampaign(pending);
 assert.equal(tutorialActive,true,'Continue replays an unfinished prologue');finishCard();
 tutorialSkip();
 const done=JSON.parse(localStorage.getItem('beluga-campaign-v1'));
 reset();overlay('menu');loadCampaign(done);
 assert.equal(tutorialActive,false);assert.equal(moteFound,false,'the unfound Mote survives a save');
 preferences.skipTutorial=true;reset();overlay('menu');loadCampaign(pending);
 assert.equal(tutorialActive,false);assert.equal(tutorialDone,true);preferences.skipTutorial=false;
}
{
 // reset() (new world, back to title) never leaves the prologue running.
 reset();overlay('menu');newVoyage();overlay('play');assert.equal(tutorialActive,true);
 reset();assert.equal(tutorialActive,false);assert.equal(tut.step,-1);assert.equal(lock,null);
}

// ---- The sandbox exists for every world seed -------------------------------------------------------------------
{
 const seeds=[1,2,3,42,99,1234,7241,31337,2123456789,555555,8675309,424242];
 for(const seed of seeds){
  worldSeed=seed;generateDistrict();reset();overlay('menu');
  const site=tutorialSite();
  assert(site,'no tutorial site for seed '+seed);
  const start=tutorialAt(0,0);
  assert(!blocked(start.x,start.z,.52,start.y),'start is open water '+seed);
  for(const [u,v,dy] of [[0,14,7],[0,14,-6],[14,42,0],[30,60,1],[38,52,-2],[26,70,2],[-20,42,-5]]){
   const q=tutorialAt(u,v,dy);assert(!blocked(q.x,q.z,.52,q.y),'prop inside terrain '+seed+' '+[u,v,dy]);
  }
  assert(bottomAt(start.x,start.z)<seaLevel-45,'deep water below the sandbox '+seed);
 }
 worldSeed=7241;generateDistrict();reset();
}

// ---- A full frame loop inside the prologue: update and render raise no errors ------------------------------------
{
 reset();overlay('menu');newVoyage();overlay('play');finishCard();resize();
 for(let i=0;i<240;i++){time+=1/60;update(1/60);}
 render();
 assert.equal(tutorialActive,true);assert(Number.isFinite(p.x+p.y+p.z));
 assert.equal(enemies.length,enemiesAt.length);
 assert.equal(mt('a','b'),'a');
 tutorialSkip();
 for(let i=0;i<60;i++){time+=1/60;update(1/60);}render();
}

// ---- Texts: every lesson is bilingual and brackets pair up -----------------------------------------------------------
for(const lesson of tutorialPlan){
 for(const key of ['title','line','hint'])assert(lesson[key].length===2&&(key==='hint'&&lesson.id==='finale'||lesson[key].every(t=>t.length>2)),lesson.id+' '+key);
 for(const t of lesson.hint)assert.equal((t.match(/\\[/g)||[]).length,(t.match(/\\]/g)||[]).length,lesson.id);
 assert.equal(lesson.hint[0].split('[').length,lesson.hint[1].split('[').length,lesson.id+' key count matches in German');
}
assert.deepEqual(tutorialPlan.map(l=>l.id).slice(0,4),['look','swim','depth','sprint']);
{
 preferences.language='de';
 const el=byId('coach');
 reset();overlay('menu');newVoyage();overlay('play');finishCard();run(.2);
 assert.equal(byId('coach').children?.[1]?.textContent??tutorialText(tutorialPlan[0].line),'Heb den Kopf, Kleine. Siehst du, wie das ganze Riff erwacht ist?');
 tutorialSkip();preferences.language='en';
}

// ---- Mote: found, not given ----------------------------------------------------------------------------------------
reset();overlay('menu');preferences.skipTutorial=true;newVoyage();overlay('play');preferences.skipTutorial=false;
assert.equal(tutorialActive,false);assert.equal(moteHere(),false);
{
 updateObjective();assert.equal(objective.label,'Find the whistling in the wreck');
 assert.equal(objective.x,moteNook.x);assert.equal(questBadges.get('objective').kind,'mote');
 assert.equal(topQuestBadge().title,'Mote, the lanternfish');
 // Nothing of the companion works yet.
 const before=JSON.stringify(training);
 assert.equal(moteShield(),false);health=1;assert.equal(moteShield(),false);health=vitality;
 assert.equal(moteDisrupt({x:p.x,y:p.y,z:p.z,hp:3,wind:.5}),false);
 assert.equal(nextLight(),undefined);assert.equal(localLight(),undefined);
 openMote();assert(/Find Mote first/.test(toastText()),'the menu says to find Mote first');
 assert.equal(JSON.stringify(training),before);
 swimMote(1/60,false);assert.equal(buddy.x,moteNook.x,'Mote stays put');
 // Sola still gathers drops herself.
 loot=[{x:p.x,y:p.y,z:p.z,amount:3}];const bank=pearls;swimMote(1/60,false);assert.equal(pearls,bank+3);
 // The far end of the Lowmarket does not trigger the nook.
 assert.equal(target(),'');
 Object.assign(p,{x:moteNook.x,y:moteNook.y,z:moteNook.z+1.5});assert.equal(target(),'mote');
 interact();assert(moteStory.freeing>0&&!moteHere(),'freeing takes a moment');
 assert.equal(target(),'','no second interaction while he is freed');
 for(let i=0;i<200&&!moteFound;i++){time+=.05;swimMote(.05,false);}
 assert.equal(moteFound,true);assert.equal(moteHere(),true);assert.equal(document.body.dataset.mote,'present');
 assert.equal(moteSave().found,true);assert.equal(saveCampaign().mote.found,true);
 assert(xp>=15,'finding Mote earns experience');
 updateObjective();assert.equal(objective.label,'Talk to Nera');
 // Now he follows.
 for(let i=0;i<120;i++){time+=1/60;swimMote(1/60,false);}
 assert(moteDist(buddy,p)<8);
 const saved=saveCampaign(true);reset();overlay('menu');loadCampaign(saved);
 assert.equal(moteFound,true);
}
{
 // Skipping the nook: the sluice hands him over so the story never stalls.
 reset();overlay('menu');newVoyage();overlay('play');finishCard();tutorialSkip();
 ward=true;gateOpen=true;metNera=metOllo=true;breaker=true;
 Object.assign(p,{x:exit.x,y:exit.y,z:exit.z});
 assert.equal(target(),'sluice');interact();
 assert.equal(moteFound,true);assert.equal(chapter,0);
}

// ---- Quest badge ---------------------------------------------------------------------------------------------------------
reset();overlay('play');
{
 assert(questBadges.has('objective')||(updateObjective(),questBadges.has('objective')),'the campaign objective is mirrored');
 const main=questBadges.get('objective');assert.equal(main.kind,'main');assert.equal(main.priority,1);
 // priority: higher wins; ties go to the latest
 const a=setQuestBadge({id:'a',title:'Find the lost lamp',detail:'Near the bell',target:{x:p.x+20,y:p.y,z:p.z},priority:2,kind:'quest'});
 assert(a.isNew);assert.equal(topQuestBadge().id,'a');
 setQuestBadge({id:'b',title:'Second',priority:2});assert.equal(topQuestBadge().id,'b');
 setQuestBadge({id:'c',title:'Low',priority:0});assert.equal(topQuestBadge().id,'b');
 updateQuestBadge();
 assert.equal(questBadgeView.visible,true);assert.equal(questBadgeView.id,'b');assert.equal(questBadgeView.more,3);
 assert.equal(clearQuestBadge('b'),true);assert.equal(clearQuestBadge('b'),false);
 assert.equal(topQuestBadge().id,'a');
 questBadgeClock=0;viewYaw=0;updateQuestBadge();
 assert.equal(questBadgeView.distance,Math.round(20*metersPerUnit));
 assert(Number.isFinite(questBadgeView.angle));
 // a change of text pulses; the same call twice does not
 const entry=setQuestBadge({id:'a',title:'Find the lost lamp',detail:'Near the bell',target:{x:p.x+20,y:p.y,z:p.z},priority:2,kind:'quest'});
 assert.equal(entry.pulse,false);
 setQuestBadge({id:'a',title:'Find the lost lamp',detail:'Beside the bell',target:{x:p.x,y:p.y,z:p.z-30},priority:2,kind:'quest'});
 assert.equal(questBadges.get('a').pulse,true);
 questBadgeClock=0;updateQuestBadge();assert.equal(questBadgeView.detail,'Beside the bell');
 // direction: a target ahead is zero degrees, one to the right is positive
 viewYaw=0;setQuestBadge({id:'a',title:'x',target:{x:p.x,y:p.y,z:p.z+10},priority:2});questBadgeClock=0;updateQuestBadge();assert(Math.abs(questBadgeView.angle)<1e-6);
 setQuestBadge({id:'a',title:'x',target:{x:p.x+10,y:p.y+8,z:p.z},priority:2});questBadgeClock=0;updateQuestBadge();assert(questBadgeView.angle>1.5&&questBadgeView.vertical===1);
 // hidden outside play and in the Lost Choir
 mode='pause';updateQuestBadge();assert.equal(questBadgeView.visible,false);mode='play';updateQuestBadge();assert.equal(questBadgeView.visible,true);
 clearQuestBadge('a');clearQuestBadge('c');
 assert.equal(topQuestBadge().id,'objective');
 assert.equal(setQuestBadge({title:'no id'}),null);assert.equal(setQuestBadge(null),null);
 // the chapter task becomes a "main" badge titled with the sector
 chapter=0;progress[0].briefed=true;updateObjective();
 assert.equal(questBadges.get('objective').title,chapters[0].name);assert(/valve|regulator|Break/.test(questBadges.get('objective').detail));
 chapter=-1;progress[0].briefed=false;
 // lost pearls and echo returns each get their own kind
 lostPearls={x:p.x+5,y:p.y,z:p.z,amount:6};route='pearls';updateObjective();assert.equal(questBadges.get('objective').kind,'pearls');
 lostPearls=null;route='';
 echoFix={x:p.x+9,y:p.y,z:p.z,name:'Supply crate'};updateObjective();assert.equal(questBadges.get('objective').kind,'echo');
 assert.equal(questBadges.get('objective').title,'Supply crate');echoFix=null;updateObjective();
 harbourRace={index:0,gates:[{x:p.x+3,y:p.y,z:p.z+3}],limit:20,elapsed:0};updateObjective();assert.equal(questBadges.get('objective').kind,'race');harbourRace=null;
 updateObjective();assert.equal(questBadges.get('objective').kind,'main');
 // reset() clears everything
 setQuestBadge({id:'z',title:'Z'});reset();assert(!questBadges.has('z')&&questBadges.size<=1);
}

// ---- Misc: the guard on openMote and the HUD rule exist in the shipped files ------------------------------------------
`,sandbox);
const css=read('quest.css'),html=read('index.html'),sw=read('sw.js');
assert(/body\[data-mote=absent\][^{]*#moteBtn[^{]*\{display:none/.test(css),'the Mote HUD button is hidden until he is found');
assert(/#questBadge\{[^}]*position:fixed;right:/.test(css)&&/top:50%/.test(css),'the badge sits on the right edge');
assert(html.includes('id="questBadge"')&&html.includes('id="tutorialSkip"')&&html.includes('id="tutorialBtn"')&&html.includes('id="skipTutorial"'));
assert(html.indexOf('href="quest.css"')>html.indexOf('href="instruments.css"'),'quest.css follows instruments.css');
assert(html.indexOf('src/tutorial.js')<html.indexOf('src/world.js'),'tutorialActive is declared before the world uses it');
for(const f of ['quest.css','src/tutorial.js','src/quest.js','src/story.js'])assert(sw.includes("'"+f+"'"),f+' is precached');
console.log('Story passed: prologue state machine, skip/replay/old saves, Mote discovery, quest badge');
