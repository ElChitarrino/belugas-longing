// Leftovers (2026-12-27): flashback depth readout, flashback journal, short-screen CSS, echo text vs coach box, menu work. Run with node tests/leftovers.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;sandbox.cssText=read('quest.css');sandbox.coachCss=read('instruments.css');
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

// 1. Flashback depth: the readout is scaled and capped in the tutorial, the real game keeps the real depth, air is untouched.
begin();
{
 assert.equal(tutorialActive,true);
 assert(tutorialDepthShown(145)>=15&&tutorialDepthShown(145)<=18,'the sand floor (145 m) reads as about 17 m');
 assert.equal(tutorialDepthShown(500),18,'the readout is capped at 18 m');
 assert(tutorialDepthShown(45)<7,'mid-depth of the sandbox reads shallow');
 assert(tutorialDepthShown(2)<1);
 p.y=seaLevel-tutorialRange.floor+1;
 const real=(seaLevel-p.y)*metersPerUnit;assert(real>135,'the sandbox floor really is deep');
 // engine.js writes the readout from update(); evaluate the same expression it uses.
 const before=breath;
 update(.05);
 const text=originalUi.get(byId('depthLine'));
 assert(/^Depth (1[0-8]|[0-9]) m$/.test(text),'readout in the flashback: '+text);
 assert(breath<=before,'air keeps draining by the real rules');
 tutorialSkip();
 assert.equal(tutorialDepthShown(145),145,'outside the flashback the real depth is shown');
 p.y=seaLevel-29;update(.05);
 assert.equal(originalUi.get(byId('depthLine')),'Depth 145 m');
}

// 2. The journal in the flashback: no campaign rows, no Set course / Track buttons, only the tutorial voice note.
begin();
{
 const body=byId('journalBody');
 body.children=[];body.replaceChildren=(...n)=>{body.children=n};body.append=(...n)=>{body.children.push(...n)};
 const dlg=byId('journal');dlg.showModal=()=>{dlg.open=true};dlg.close=()=>{dlg.open=false};
 overlay('play');
 openJournal();
 assert.equal(dlg.open,true);
 assert.equal(body.children.length,1,'one note only, no campaign rows');
 assert.equal(body.children[0].textContent,"The journal is empty. Mother's lessons come first.");
 assert(!body.children.some(c=>c.tagName==='BUTTON'||c.tagName==='ARTICLE'));
 assert.equal(tut.ev.journal,true,'the journal lesson still completes');
 preferences.language='de';openJournal();
 assert.equal(body.children[0].textContent,'Das Logbuch ist leer. Mutters Lektionen kommen zuerst.');preferences.language='en';
 dlg.open=false;
 tutorialSkip();
 openJournal();
 assert(body.children.length>1||body.children[0].textContent!=="The journal is empty. Mother's lessons come first.",'the real journal is back after the flashback');
 dlg.open=false;
}

// 3. Short-screen CSS: objective panel and pause menu.
{
 const css=cssText,short=css.slice(css.indexOf('@media(max-height:500px){'));
 assert(css.includes('@media(max-height:500px){'),'short-screen block exists');
 assert(short.includes('body #hud .top .right :is(#zone,#count,#rescues){display:none}'),'the objective panel drops zone, count and rescues on short screens');
 assert(short.includes('body[data-screen=pause] #screen .actions{width:100%;display:grid;grid-template-columns:1fr 1fr'),'pause buttons use two columns on short screens');
 assert(short.includes('body[data-screen=pause] #ornament{display:none}'),'the pause ornament folds away on short screens');
 assert(css.includes('@media(min-width:620px) and (max-width:860px){body #hud .top .right{max-width:calc(50vw - 92px)}}'),'the objective panel clears the heading ribbon in narrow windows');
}

// 4. Echo text and the coach box: the announcement moves to the top while a coach hint shows.
{
 const css=cssText;
 assert(css.includes('body:has(#coach.show) #toast{top:24%;bottom:auto}'),'toast leaves the coach strip');
 // The coach box sits in the bottom strip, the toast's top position is above it on every height.
 assert(coachCss.includes('#coach{position:fixed;left:50%;bottom:calc(12% + 70px)'),'the coach box still lives in the bottom strip');
}

// 5. The proximity warning only runs in play mode (at the title and pause menus it is silent, wasted work).
{
 const keep={mode,time,ambience,enemies:enemies.slice()};
 ambience={nextThreat:0,heard:new WeakMap()};
 enemies.push({hp:5,kind:'shark',x:p.x+20,y:p.y,z:p.z,wind:0,lunge:0});
 for(const m of ['menu','pause','win','dead']){ambience.nextThreat=0;mode=m;time=10;warnOfNearbyEnemy();assert.equal(ambience.nextThreat,0,'no scan in '+m);}
 enemies.length=0;
 mode='play';ambience.nextThreat=0;time=10;warnOfNearbyEnemy();
 assert(ambience.nextThreat>10,'the scan runs in play');
 mode=keep.mode;time=keep.time;ambience=keep.ambience;enemies.length=0;enemies.push(...keep.enemies);
}
console.log('Leftovers passed: flashback depth, flashback journal, short-screen CSS, toast over coach, menu work');
`,sandbox);
