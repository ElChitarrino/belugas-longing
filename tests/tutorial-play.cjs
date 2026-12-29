// Browser play-test fixes for the tutorial / flashback (XP leak, air floor, touch hints, coach box). Run with node tests/tutorial-play.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;sandbox.cssText=read('quest.css');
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
const settle=()=>{for(let i=0;i<40&&tut.pause>0;i++){time+=.1;tutorialTick(.1);}};
const begin=()=>{reset();overlay('menu');preferences.skipTutorial=false;newVoyage();overlay('play');finishCard();run(.2);};

// ---- Browser play-test fixes (2026-12-27) ----------------------------------------------------------------------
// 1. A whale or biome border met inside the sandbox must not pay XP or write discoveries into the save.
begin();
assert.equal(tutorialActive,true);
{
 const xp0=xp,known=new Set(oceanHistory);
 gnSighted({kind:'blue'});noteBiomeEntry();
 assert.equal(xp,xp0,'no XP from a whale seen in the flashback');
 assert(!oceanHistory.has('giant/blue'),'no whale discovery written in the flashback');
 // And whatever else leaks is rolled back when the memory ends.
 xp=30;pearls=9;oceanHistory.add('biome/turtle');oceanHistory.add('scan/leak');
 tutorialSkip();
 assert.equal(tutorialActive,false);
 assert.equal(xp,xp0,'XP is restored');assert.equal(pearls,0,'pearls are restored');
 assert(!oceanHistory.has('biome/turtle')&&!oceanHistory.has('scan/leak'),'discoveries are rolled back');
 assert.deepEqual([...oceanHistory].filter(k=>!known.has(k)),[]);
 gnSighted({kind:'blue',members:[]});
 assert(oceanHistory.has('giant/blue'),'the real world rewards the sighting again');
 assert(xp>xp0);
}

// 2. The first lessons are long: the air dial must not run dry before the air lesson explains it.
begin();
breath=.1;run(1.5);
assert(breath>=.5,'breath is topped up in the early lessons (drowning is not a lesson)');
tut.step=tutorialPlan.findIndex(l=>l.id==='air');tutorialEnter('air');
assert(breath<.6,'the air lesson starts with half a breath');
breath=.1;run(1.5);assert(breath<.2,'the air lesson itself lets the dial fall');
tutorialSkip();

// 3. The map the player opened stays open into the real game: it is closed with the memory.
begin();
surveyMode=2;surveyVisible=true;byId('survey').hidden=false;
tutorialSkip();
assert.equal(surveyMode,0);assert.equal(surveyVisible,false);assert.equal(byId('survey').hidden,true);

// 4. The coach box is hidden while a card (intro, flood) is up.
begin();
{
 const el=byId('coach'),removed=[],base=el.classList.remove;el.classList.remove=(...a)=>{removed.push(...a);};
 el.hidden=false;
 tutorialCard('a','b','c');
 el.classList.remove=base;
 assert.equal(el.hidden,true);assert(removed.includes('show'),'the show class is dropped');
}
finishCard();tutorialSkip();

// 5. The lesson badge no longer repeats the "Before the flood" kicker in its title.
begin();
assert.equal(questBadges.get('tutorial').title,'Lesson 1 / 16');
preferences.language='de';tutorialBadge();assert.equal(questBadges.get('tutorial').title,'Lektion 1 / 16');preferences.language='en';
tutorialSkip();

// 6. Touch: keys become the labels of the on-screen buttons, and the touch hint text is used.
begin();
{
 const labels={Space:'Rise',KeyC:'Dive',ShiftLeft:'Dodge',KeyE:'Use',KeyF:'Fire',KeyL:'Lock',Tab:'Face target',KeyZ:'Look left',KeyX:'Look right'};
 const qs=document.querySelector;
 global.matchMedia=q=>({matches:/pointer:coarse/.test(q)});
 document.querySelector=sel=>{const m=/data-key="([A-Za-z]+)"/.exec(sel);return m&&labels[m[1]]?{textContent:' '+labels[m[1]]+' '}:null;};
 assert.equal(tutorialTouch(),true);
 assert.equal(tutorialKeyLabel('Space',true),'Rise');assert.equal(tutorialKeyLabel('Shift',true),'Dodge');assert.equal(tutorialKeyLabel('Umschalt',true),'Dodge');
 assert.equal(tutorialKeyLabel('W',true),'W','unknown keys are left alone');
 assert.equal(tutorialKeyLabel('Space',false),'Space');
 const swim=tutorialPlan.find(l=>l.id==='swim');
 assert.equal(tutorialHintRow(swim),swim.touch);
 assert(!swim.touch[0].includes('[W]'),'no W A S D on a touch screen');
 for(const l of tutorialPlan)if(l.touch){
  assert.equal(l.touch.length,2,l.id);
  for(const t of l.touch)assert.equal(t.split('[').length,t.split(']').length,l.id);
  assert.equal(l.touch[0].split('[').length,l.touch[1].split('[').length,l.id+' touch key count matches in German');
 }
 // Every lesson that needs a tray button or a helm names it.
 for(const id of ['look','swim','sprint','dodge','lock','face','echo','map','journal','pack'])assert(tutorialPlan.find(l=>l.id===id).touch,id+' has a touch hint');
 global.matchMedia=undefined;document.querySelector=qs;
 assert.equal(tutorialTouch(),false);assert.equal(tutorialHintRow(swim),swim.hint);
}
tutorialSkip();

// 7. The pause menu's goal line has no dangling separator in the flashback.
begin();
overlay('pause');
assert.equal(originalUi.get(byId('pauseGoalContext')),'Before the flood · Nursery reef');
overlay('play');tutorialSkip();

// 8. Style rules for the pause menu, cinematic cards and touch screens.
{
 const css=cssText;
 assert(css.includes('body[data-screen]:not([data-screen=play]) #coach.show'),'coach hides over the pause menu');
 assert(css.includes('[data-cinema=on],[data-cinema=still]) #coach.show{opacity:0'),'coach hides over cinematic cards');
 assert(css.includes('@media(pointer:coarse){#tutorialSkip{right:auto;bottom:auto;left:'),'Skip moves off the swim buttons on touch screens');
 assert(css.includes('#questBadge[data-kind=tutorial]{display:none}'));
 assert(css.includes('body #coach.tutorial{left:'),'the coach box keeps clear of the swim buttons on landscape phones');
}
console.log('Tutorial play-test fixes passed: no XP leak, air floor, map closed, coach hidden on cards, touch hints, pause line');
`,sandbox);
