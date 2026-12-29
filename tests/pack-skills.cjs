'use strict';
// Pack layout (2026-12-27): Supplies / Gear / Skills tabs, skill tree inline in the Skills tab, records (enemy atlas,
// accords, Mote) and the frame test in the journal. Headless: the DOM is the stub from game.cjs plus a few recorders.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.join(__dirname,'../dist');
const read=f=>fs.readFileSync(path.join(dist,f),'utf8');
const html=read('index.html'),css=read('tide.css'),ui=read('src/ui.js');

// ---- markup ----
const pack=html.slice(html.indexOf('<dialog id="pack"'),html.indexOf('</dialog>',html.indexOf('<dialog id="pack"')));
const tabIds=[...pack.matchAll(/role="tab" id="(\w+)" data-tab="(\w+)"[^>]*aria-controls="(\w+)"/g)].map(m=>m.slice(1));
assert.deepEqual(tabIds,[['tabSupplies','supplies','panelSupplies'],['tabGear','gear','panelGear'],['tabSkills','skills','panelSkills']],'three tabs: supplies, gear, skills');
for(const [tab,,panel] of tabIds)assert(new RegExp('<section id="'+panel+'" role="tabpanel" aria-labelledby="'+tab+'"').test(pack),panel+' is labelled by '+tab);
assert(!/tabRecords|panelRecords|recordLinks|data-tab="records"|pathsBtn|pathLinks|packMote|trialPanel/.test(pack),'no records tab, skill-path button, Mote link or frame test left in the pack');
const section=id=>pack.slice(pack.indexOf('<section id="'+id+'"'),pack.indexOf('</section>',pack.indexOf('<section id="'+id+'"')));
const gear=section('panelGear'),skills=section('panelSkills');
assert(gear.includes('id="suitSlots"')&&gear.includes('id="forgeBtn"'),'gear holds suits and the Tide forge');
assert(!/id="talents"|skill|Skill|Permanent upgrades/.test(gear),'gear holds no talents or skill buttons');
assert(skills.includes('id="talents"')&&skills.includes('id="skillTree"')&&skills.includes('id="skillFoot"'),'skills holds the talents and the tree');
assert(/<header class="dlg-head">[\s\S]*id="packJournal"[\s\S]*<\/header>/.test(pack),'the pack header keeps a Journal link');
assert(!/data-tab=records/.test(css)&&/\.pack-body\[data-tab=skills\] \.item-inspector\{display:none\}/.test(css),'css follows the skills tab and drops the records tab');
assert(/#panelSkills\[hidden\]\{display:none\}/.test(css),'a hidden skills panel does not size the pack');
assert(/max-height:620px\)\{\.sk-talents\{display:none\}/.test(css),'short screens drop the talents row and keep the tree');
for(const text of ['Skill paths','Records</button>'])assert(!html.includes(text),'stale label gone from index.html: '+text);

// ---- sandbox with recorders for the pack listeners ----
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
vm.runInContext(`nodes.pack=Object.assign(mock(),{listeners:{},addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}});`,sandbox);
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

vm.runInContext(`{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const pack=byId('pack');
assert.deepEqual(packTabs,['supplies','gear','skills']);
assert(!packTabs.includes('records'));

// tab bookkeeping: aria-selected, roving tabindex, hidden panels, data-tab
const attr={};
for(const name of packTabs){const id='tab'+name[0].toUpperCase()+name.slice(1);const el=byId(id);el.setAttribute=(k,v)=>{attr[id+'.'+k]=v};}
setPackTab('skills');
assert.equal(packTab,'skills');assert.equal(byId('packBody').dataset.tab,'skills');
assert.equal(attr['tabSkills.aria-selected'],'true');assert.equal(attr['tabGear.aria-selected'],'false');assert.equal(attr['tabSupplies.aria-selected'],'false');
assert.equal(byId('tabSkills').tabIndex,0);assert.equal(byId('tabGear').tabIndex,-1);
assert.equal(byId('panelSkills').hidden,false);assert.equal(byId('panelGear').hidden,true);assert.equal(byId('panelSupplies').hidden,true);
setPackTab('records');assert.equal(packTab,'supplies','a removed tab falls back to supplies');
setPackTab('gear');assert.equal(selectedSlot.container,'suits','gear selects a suit');

// the Skills tab shows the unspent points like the Pack toggle
const packClasses=new Set();byId('packToggle').classList={toggle(name,on){on?packClasses.add(name):packClasses.delete(name)},add(name){packClasses.add(name)},remove(name){packClasses.delete(name)},contains(name){return packClasses.has(name)}};
xp=levelThresholds[9];packRows();updateRank();
const pts=skillPoints();assert(pts>0);
assert.equal(originalUi.get(byId('tabSkills')),'Skills · '+pts);
assert.equal(originalUi.get(byId('packLabel')),'Pack','the Pack button shows its key, not a number');
assert(packClasses.has('points'),'unspent points light the Pack button');
// the tree is drawn inline from the shared builders
setPackTab('skills');
const treeHtml=byId('skillTree').innerHTML;
assert(treeHtml.includes('class="sk-tree"')&&treeHtml.includes('class="sk-detail"'),'tree and detail are in the tab');
assert.equal((treeHtml.match(/<button[^>]*class="sk/g)||[]).length,skillTree.length,'every skill is a button');
assert(byId('skillFoot').innerHTML.includes('Level '+level()),'points readout');
assert.equal(byId('skillPane').hidden,false);

// ---- clicks: the listeners are plain delegation, so drive them with a fake target ----
const click=(sel,el)=>pack.listeners.click.forEach(fn=>fn({target:{closest:s=>s===sel?el:null}}));
const node=key=>({dataset:{skill:key},focus(){}});
const buy=()=>click('#skillTree [data-learn]',{dataset:{learn:skillFocus}});

reset();xp=levelThresholds[9];packRows();setPackTab('skills');
const before=skillPoints();
click('#skillTree [data-skill]',node('quick'));assert.equal(skillFocus,'quick');
assert(byId('skillTree').innerHTML.includes('data-learn="quick"'));
buy();assert.equal(perk('quick'),1,'a skill is bought from the tab');assert.equal(skillPoints(),before-1);
assert.equal(originalUi.get(byId('tabSkills')),before-1?'Skills · '+(before-1):'Skills','label follows the points');
// gates still apply
click('#skillTree [data-skill]',node('counter'));buy();assert.equal(perk('counter'),0,'a locked skill cannot be bought');
// a talent slot jumps to its node and upgrading it works from the tab
const hp=vitality;
click('.item-slot',{dataset:{container:'talents',item:'hull'}});assert.equal(skillFocus,'hull');
buy();assert.equal(ranks.hull,1);assert.equal(vitality,hp+1);
assert.equal(skillRank('hull'),1);
// out of points: nothing is bought
const left=skillPoints();for(let i=0;i<left;i++)learn('shell')||learn('pressure')||learn('reach');
xp=levelThresholds[1];
skillFocus='surge';const had=pathSpent();buy();assert.equal(pathSpent(),had);

// rebuild asks first, refunds on yes, keeps the core talents
reset();xp=levelThresholds[9];learn('pressure');learn('quick');ranks.hull=1;packRows();setPackTab('skills');
assert(byId('skillFoot').innerHTML.includes('data-rebuild="ask"'),'rebuild is offered once paths are spent');
const spentBefore=pathSpent();
click('#skillFoot [data-rebuild]',{dataset:{rebuild:'ask'}});
assert(byId('skillFoot').innerHTML.includes('data-rebuild="yes"')&&pathSpent()===spentBefore,'rebuild asks for confirmation');
click('#skillFoot [data-rebuild]',{dataset:{rebuild:'no'}});assert.equal(pathSpent(),spentBefore);assert(!byId('skillFoot').innerHTML.includes('data-rebuild="yes"'));
click('#skillFoot [data-rebuild]',{dataset:{rebuild:'ask'}});click('#skillFoot [data-rebuild]',{dataset:{rebuild:'yes'}});
assert.equal(pathSpent(),0,'paths refunded');assert.equal(ranks.hull,1,'permanent upgrades stay');
assert(!byId('skillFoot').innerHTML.includes('data-rebuild'),'nothing left to rebuild');

// the choir has no skills
choir={};packRows();assert.equal(byId('skillPane').hidden,true);assert.equal(byId('gearLinks').hidden,true);choir=null;packRows();assert.equal(byId('skillPane').hidden,false);

// showPaths() opens the pack on the Skills tab
setPackTab('supplies');byId('pack').open=false;showPaths('stand');assert.equal(packTab,'skills');assert.equal(skillFocus,'stand');assert.equal(byId('pack').open,true);byId('pack').open=false;

// ---- keyboard: arrows move across the tabs, Down enters the panel ----
const tabs=packTabs.map((name,i)=>({dataset:{tab:name},focus(){document.activeElement=this},getBoundingClientRect:()=>({left:i*100,top:0,width:90,height:30})}));
pack.querySelectorAll=sel=>sel==='[data-tab]'||sel==='[role=tab]'?tabs:[];
let entered=null;pack.querySelector=sel=>/data-skill|section:not/.test(sel)?{focus(){entered=sel}}:null;
const key=(k,target)=>pack.listeners.keydown.forEach(fn=>fn({key:k,code:k,target,preventDefault(){}}));
setPackTab('supplies');document.activeElement=tabs[0];
key('ArrowRight',tabs[0]);assert.equal(packTab,'gear');
key('ArrowRight',tabs[1]);assert.equal(packTab,'skills');
key('ArrowRight',tabs[2]);assert.equal(packTab,'skills','no wrap past the last tab');
key('ArrowLeft',tabs[2]);assert.equal(packTab,'gear');
setPackTab('skills');key('ArrowDown',tabs[2]);assert(/data-skill/.test(entered),'Down from the Skills tab lands on the focused skill');
setPackTab('gear');key('ArrowDown',tabs[1]);assert(/section:not/.test(entered),'Down from Gear lands on the first slot');
// arrows between skill nodes
const nodes=[0,1,2].map(i=>({dataset:{skill:'k'+i},focus(){document.activeElement=this},getBoundingClientRect:()=>({left:i*100,top:0,width:50,height:50})}));
pack.querySelectorAll=sel=>sel==='#skillTree [data-skill]'?nodes:[];
document.activeElement=nodes[0];key('ArrowRight',{dataset:{},closest:s=>s==='#skillTree'?{}:null});assert.equal(document.activeElement,nodes[1],'arrows move between skill nodes');
document.activeElement=null;

// ---- the Log holds the records ----
const mk=()=>{const el=mock();el.children=[];el.append=(...n)=>{el.children.push(...n)};el.replaceChildren=(...n)=>{el.children=n};return el};
{const base=document.createElement;document.createElement=(...a)=>{const el=base(...a);el.children=[];el.append=(...n)=>{el.children.push(...n)};el.replaceChildren=(...n)=>{el.children=n};return el};}
const body=byId('journalBody');body.children=[];body.append=(...n)=>{body.children.push(...n)};body.replaceChildren=(...n)=>{body.children=n};
const all=(el,out=[])=>{out.push(el);(el.children||[]).forEach(c=>all(c,out));return out};
reset();overlay('play');openJournal();
assert.equal(byId('journal').open,true);
const find=id=>all(body).find(e=>e.id===id);
for(const id of ['journalAlmanac','atlasBtn','accordBtn','journalMote','journalTools','trialPanel','trialStart','trialReport'])assert(find(id),'journal contains '+id);
assert.equal(body.children.indexOf(find('journalAlmanac'))<3,true,'the almanac is near the top of the log');
assert.equal(body.children.at(-1),find('journalTools'),'tools sit at the bottom');
assert(/^Enemy atlas · \\d+\\/\\d+$/.test(originalUi.get(find('atlasBtn'))));
assert(/^Accords · /.test(originalUi.get(find('accordBtn'))));
assert.equal(originalUi.get(all(find('journalAlmanac')).find(e=>e.tagName===undefined&&originalUi.get(e)==='Almanac')),'Almanac');
assert(!all(body).some(e=>e.id==='packJournal'||e.id==='pathsBtn'));
// atlas and accords open their pages, and the frame test starts from the log
find('atlasBtn').onclick();assert.equal(byId('journal').open,false);assert(book.innerHTML.includes('FIELD RECORDS'),'atlas page');
openJournal();find('accordBtn').onclick();assert(book.innerHTML.includes('ACCORDS'),'accords page');
openJournal();assert.equal(originalUi.get(find('trialStart')),'Start test');
find('trialStart').onclick();assert(trialRun,'frame test begins');
openJournal();assert.equal(originalUi.get(find('trialStart')),'Cancel test');
assert(/^Recording · /.test(originalUi.get(find('trialReport'))));
trialRun=null;
// the Mote entry only matters once Mote exists; the click must not throw either way
openJournal();find('journalMote').onclick();
// the pack header link opens the log
byId('pack').open=false;byId('journal').open=false;byId('packJournal').onclick();assert.equal(byId('journal').open,true);
byId('journal').open=false;

// ---- German ----
preferences.language='de';translated.clear();
openJournal();
assert.equal(find('journalAlmanac').children[0].textContent,'Almanach');
assert.equal(find('journalAlmanac').children[1].textContent,'Gegneratlas, Abkommen und dein Begleiter.');
assert(/^Gegneratlas · /.test(find('atlasBtn').textContent));assert(/^Abkommen · /.test(find('accordBtn').textContent));
assert.equal(find('journalTools').children[0].textContent,'Testwerkzeuge');
setPackTab('skills');packRows();
const pts2=skillPoints();assert.equal(localize(originalUi.get(byId('tabSkills'))),pts2?'Fertigkeiten · '+pts2:'Fertigkeiten');
assert.equal(localize('Level 4 · 2 skill points'),'Stufe 4 · 2 Fertigkeitspunkte','points readout in German');
for(const text of ['Skills','Skills · 2','Almanac','Test tools','Skill tree','Permanent upgrades','Tide forge','Gear','Supplies','Journal'])assert.notEqual(localize(text),text,'German missing: '+text);
assert.equal(localize('Almanac'),'Almanach');assert.equal(localize('Skills'),'Fertigkeiten');
preferences.language='en';translated.clear();
}`,sandbox);

// ---- dictionary and wording ----
assert(/"Almanac": "Almanach"/.test(ui)&&/"Skills": "Fertigkeiten"/.test(ui)&&/"Skills · ": "Fertigkeiten · "/.test(ui));
for(const f of ['index.html','choir.js','src/tutorial.js','src/hud.js','src/quest.js','src/story.js'])assert(!/Skill paths|skill paths/.test(read(f)),f+' no longer sends players to Skill paths');
console.log('Passed pack-skills: Supplies/Gear/Skills tabs, inline skill tree, records in the journal, keyboard, German');
