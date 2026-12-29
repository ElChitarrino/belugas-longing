'use strict';
// Menu design: one button system, the reworked pack, the single skill tree,
// the Mote menu and keyboard navigation. Headless: the DOM is stubbed, so the
// markup is checked as generated strings and the CSS as text.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.join(__dirname,'../dist');
const read=f=>fs.readFileSync(path.join(dist,f),'utf8');
const html=read('index.html');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// ---- static: every script and stylesheet is shipped offline ----
const sw=read('sw.js');
assert(html.includes('src="src/glyphs.js"'),'glyphs.js is loaded');
assert(sw.includes("'src/glyphs.js'"),'glyphs.js is cached for offline play');
assert(html.indexOf('src/glyphs.js')<html.indexOf('src/world.js'),'glyphs load before the pack code');

// ---- the button system ----
const tide=read('tide.css');
for(const token of ['--btn-top','--btn-bottom','--btn-rim','--btn-glow','--btn-h','--btn-h-sm','--btn-h-xs','--pearl-top'])assert(tide.includes(token+':'),'token '+token);
for(const sel of ['button.primary','button.ghost','button.icon-btn','button.chip','button.sm','button:disabled','button:focus-visible','button:active','button:hover','button::before','button::after','body.hc button','prefers-reduced-motion','input[type=range]','select{','input[type=checkbox]'])assert(tide.includes(sel),'tide.css defines '+sel);
// No button anywhere sets its own paint: only tide.css decorates buttons.
function cssRules(text){
 text=text.replace(/\/\*[\s\S]*?\*\//g,'');
 const out=[];
 (function walk(t,media){
  let depth=0,start=0,sel='';
  for(let k=0;k<t.length;k++){
   const c=t[k];
   if(c==='{'){if(depth===0){sel=t.slice(start,k).trim();start=k+1}depth++}
   else if(c==='}'){depth--;if(depth===0){const body=t.slice(start,k);start=k+1;
    if(/^@(media|supports)/.test(sel))walk(body,sel);else if(!sel.startsWith('@'))out.push({sel,body,media})}}
  }
 })(text,'');
 return out;
}
const inline=[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n');
const sheets=[['index.html',inline],...fs.readdirSync(dist).filter(f=>f.endsWith('.css')&&f!=='tide.css').map(f=>[f,read(f)])];
const buttonIds=['packToggle','reserveAir','moteBtn','rigDial','play','continue','logBtn','guideBtn','regen','choir','snapshots','controls','options','home','journalMote','itemAction','forgeBtn','atlasBtn','accordBtn','trialStart','touchPause','helmTools','dismiss','closeJournal','packJournal'];
const paint=/^(background|border|border-radius|box-shadow|color|text-shadow|filter|outline)/;
const stray=[];
for(const [name,text] of sheets)for(const r of cssRules(text))for(const s of r.sel.split(',')){
 const t=s.trim();
 const isButton=/(^|[\s>+~])button\b/.test(t)||/\.(primary|ghost|chip|icon-btn)\b/.test(t)||buttonIds.some(id=>new RegExp('#'+id+'(?![-\\w])').test(t))||/\.item-slot|\.sk\b/.test(t);
 if(!isButton)continue;
 const props=r.body.split(';').map(x=>x.split(':')[0].trim()).filter(Boolean).filter(p=>paint.test(p));
 // state accents on the Mote capsule and the global focus ring are allowed
 if(props.length&&!/(\[data-state|:focus)/.test(t)&&!/img|kbd/.test(t))stray.push(name+' '+t+' {'+props.join(',')+'}');
}
assert.deepEqual(stray,[],'buttons are painted only by tide.css:\n'+stray.join('\n'));
assert(!/\.secondary\b/.test(inline+html.replace(/<style>[\s\S]*?<\/style>/g,'')),'the old .secondary button class is gone');

// ---- every button in the markup uses the system ----
const allowedClasses=new Set(['primary','ghost','chip','sm','icon-btn','sk','cap','core','item-slot','mote-link','empty-slot']);
function auditButtons(source,where,generated){
 let n=0;
 for(const m of source.matchAll(/<button\b([^>]*)>/g)){
  n++;
  const attrs=m[1];
  // inline styles may position a node (left/top) or set --tint, never paint
  for(const st of attrs.matchAll(/style="([^"]*)"/g))assert(!/background|border|color\s*:|shadow|font|padding/.test(st[1].replace(/--tint/g,'')),where+': a button paints itself inline: '+m[0].slice(0,90));
  if(generated){
   const cls=/class="([^"]*)"/.exec(attrs);
   for(const c of (cls?cls[1].split(/\s+/):[]))assert(allowedClasses.has(c),where+': unknown button class '+c);
  }else if(!generated&&where==='index.html')assert(!/style=/.test(attrs),where+': inline style on '+m[0].slice(0,90));
 }
 return n;
}
assert(auditButtons(html,'index.html',true)>=30,'index.html buttons audited');
let generated=0;
for(const f of ['choir.js','mote.js','src/growth.js','src/foundry.js','src/legacy.js','src/campaign.js','src/world.js','src/crossing.js'])
 generated+=auditButtons(read(f),f,false);
assert(generated>=10,'generated markup audited');
for(const m of html.matchAll(/<button\b[^>]*>/g)){
 if(!/id="(play|continue|logBtn|guideBtn|regen|choir|snapshots|controls|options|home)"/.test(m[0]))continue;
 assert(!/style=/.test(m[0]));
}
// The title screen keeps one call to action.
assert(/class="primary" id="play"/.test(html),'Play is the pearl button');

// ---- bring the game up ----
// MENUS_LENIENT=1 stubs hooks that other in-progress work has not defined yet.
for(let attempt=0;;attempt++){
 try{vm.runInContext("worldSeed=7241;generateDistrict();reset();overlay('play');resize();",sandbox);break}
 catch(error){
  const missing=/^(\w+) is not defined/.exec(error.message);
  if(!process.env.MENUS_LENIENT||!missing||attempt>20)throw error;
  vm.runInContext('globalThis.'+missing[1]+'=()=>{}',sandbox);
 }
}

vm.runInContext(`{
// ---- skill tree data: one tree, a handful of meaningful skills ----
const lanes=skillLanes.length,nodes=skillTree.filter(s=>!s.core),core=skillTree.filter(s=>s.core);
assert.equal(lanes,3,'three lanes');assert.equal(core.length,3,'three trunk talents');
assert(nodes.length>=10&&nodes.length<=12,'10-12 refundable skills, found '+nodes.length);
assert.deepEqual(core.map(s=>s.key).sort(),['current','force','hull']);
assert.deepEqual(skillLanes.map(l=>l.root),['hull','force','current'],'each lane grows from a core talent');
assert.equal(new Set(skillTree.map(s=>s.key)).size,skillTree.length,'unique keys');
for(const s of skillTree){
 assert(s.max>=1&&s.max<=3,s.key+' max rank');
 assert(s.lane>=0&&s.lane<lanes,s.key+' lane');
 for(const r of s.req||[]){
  const parent=skillNode(r);assert(parent&&!parent.core,s.key+' requires a real skill '+r);
  assert.equal(parent.lane,s.lane,s.key+' prerequisites stay in the lane');
  assert(parent.row<s.row,s.key+' is above its prerequisite');
 }
}
for(let i=0;i<lanes;i++)assert(nodes.some(s=>s.lane===i&&s.capstone),'lane '+i+' has a capstone');
// every skill has a title, a numeric effect and an icon
for(const s of nodes){const n=skillNode(s.key);assert(n.title&&/\\d/.test(n.desc),s.key+' states its numbers');assert(glyphPaths[glyphOf[s.key]],s.key+' has a glyph')}
for(const s of core)assert(glyphPaths[s.glyph]||glyphPaths[glyphOf[s.glyph]],s.key+' trunk glyph');
// positions: percentages on the tree, nodes never overlap (13% wide, 12% in the grid)
const spots=skillTree.map(s=>skillPos(skillNode(s.key)));
spots.forEach(([x,y],i)=>{assert(x>8&&x<92&&y>5&&y<95,'inside the tree');spots.forEach(([x2,y2],j)=>{if(i<j&&Math.abs(y-y2)<1)assert(Math.abs(x-x2)>=15,'nodes '+i+' and '+j+' keep a gutter')})});
// edges: every non-core skill has an incoming line from its prerequisite or lane root
const edges=skillEdges();
for(const s of nodes)assert(edges.some(([a,b])=>b===s.key),s.key+' has a line');
assert(edges.every(([a,b])=>skillNode(a)&&skillNode(b)));
// ---- the code uses only skills that exist ----
}`,sandbox);
const used=new Set();
for(const f of ['choir.js','mote.js','abyss.js',...fs.readdirSync(path.join(dist,'src')).map(f=>'src/'+f)].filter(f=>f.endsWith('.js')))
 for(const m of read(f).matchAll(/perk\(\s*['"](\w+)['"]\s*\)/g))used.add(m[1]);
vm.runInContext(`globalThis.__tree=skillTree.map(s=>s.key)`,sandbox);
for(const key of used)assert(sandbox.__tree.includes(key),'perk('+key+') is read somewhere but is not in the tree');
for(const dead of ['slip','tempo','nova','relay','renew'])assert(!used.has(dead),dead+' was removed, nothing may read it');

vm.runInContext(`{
// ---- learning, gates, refunds ----
reset();xp=levelThresholds[9];
assert.equal(skillPoints(),level()-1);
assert(!learn('stand'),'capstone needs its prerequisites');assert.match(skillGate('stand'),/Needs/);
assert(learn('pressure'));assert(learn('pressure'));assert(learn('pressure'));assert(!learn('pressure'),'max rank 3');
assert(learn('shell'));assert(learn('shell'));assert(!learn('shell'),'Thick skin has two ranks');
assert.equal(skillGate('stand'),'','prerequisites and lane spend are met');
assert(learn('stand'));assert.equal(perk('stand'),1);
assert(!learn('mark'),'Harmonics needs both combat openers');
assert.equal(skillState('pressure'),'max');assert.equal(skillState('quick'),'open');assert.equal(skillState('mark'),'locked');
// core talents grow through the same pool
const before=skillPoints(),hp=vitality;assert(learn('hull'));assert.equal(vitality,hp+1);assert.equal(skillPoints(),before-1);
// the tree draws the same state
var treeHtml=skillTreeHTML();
assert.equal((treeHtml.match(/<button[^>]*class="sk/g)||[]).length,skillTree.length);
assert.equal((treeHtml.match(/<line /g)||[]).length,skillEdges().length);
assert(/data-skill="pressure"[^>]*data-state="max"/.test(treeHtml)&&/data-skill="mark"[^>]*data-state="locked"/.test(treeHtml));
assert.equal((treeHtml.match(/<svg class="sk-lines"/g)||[]).length,1,'one tree, one canvas');
assert(!/data-branch|role="tab"/.test(treeHtml),'no discipline tabs');
for(const m of treeHtml.matchAll(/<button[^>]*class="sk[^"]*"[^>]*>/g)){assert(/aria-label="[^"]+, rank \\d of \\d/.test(m[0]),'node label '+m[0]);assert(!/background|border/.test(m[0]))}
skillFocus='stand';const detail=skillDetailHTML();
assert(/data-learn="stand"/.test(detail)&&/Rank 1\\/3/.test(detail));
skillFocus='pressure';assert(/disabled/.test(skillDetailHTML())&&/Max rank/.test(skillDetailHTML()));
// every skill renders a detail card of the same structure (fixed layout)
const shape=h=>h.replace(/>[^<]*</g,'><').replace(/(data-\\w+|aria-\\w+|style|class)="[^"]*"/g,'');
for(const s of skillTree){skillFocus=s.key;assert.equal((skillDetailHTML().match(/<p[ >]/g)||[]).length,2,s.key+' detail has description and note');assert.equal((skillDetailHTML().match(/<button[ >]/g)||[]).length,1)}
skillFocus='pressure';
// rebuilding returns every path point and keeps the core talents
const spent=pathSpent(),total=skillPoints();
paths={};assert.equal(skillPoints(),total+spent);assert.equal(ranks.hull,1);

// ---- old saves ----
reset();xp=levelThresholds.at(-1);
const oldSave={shell:3,pressure:3,impact:2,stand:3,slip:3,surge:2,quick:1,counter:2,reach:3,tempo:3,mark:1,nova:3,beacon:2,relay:3,renew:3,bond:2,bogus:5,hull:3};
restorePaths(oldSave);
assert.deepEqual(Object.keys(paths).sort(),['beacon','bond','counter','impact','mark','pressure','quick','reach','shell','stand','surge']);
assert.equal(paths.shell,2,'ranks are clamped to the new maximum');assert.equal(paths.pressure,3);assert.equal(paths.bogus,undefined);
const spentOld=pathSpent();assert.equal(skillPoints(),levelPoints(level())-spentOld,'dropped skills are refunded by the level pool');
assert(skillPoints()>=0);
restorePaths({slip:3,tempo:3,nova:3,relay:3,renew:3});assert.equal(pathSpent(),0,'a save of only dropped skills restores nothing and refunds everything');
restorePaths(undefined);restorePaths(null);restorePaths({pressure:'3',shell:1.5,quick:-1});assert.equal(pathSpent(),0,'garbage ranks are ignored');
// a save that spent more than the level allows is trimmed, not rejected
reset();xp=levelThresholds[2];restorePaths(oldSave);assert(skillPoints()>=0&&pathSpent()<=level()-1);
// a round trip through the real save format
reset();xp=levelThresholds.at(-1);learn('pressure');learn('quick');learn('reach');
const snap=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(snap);assert.deepEqual(paths,{pressure:1,quick:1,reach:1});

// ---- combat, dodge and sonar still read the kept skills ----
reset();paths={stand:3};health=1;assert(Math.abs(powerFactor()-1.6)<1e-9,'Last stand');
paths={};assert.equal(powerFactor(),1);
}`,sandbox);

vm.runInContext(`{
// ---- pack: equal slots, fixed structure ----
reset();inventory.salve=2;inventory.air=0;
var supplyHtml=packSlotsHTML('supplies');
const slots=supplyHtml.match(/<button[^>]*class="item-slot[^"]*"[^>]*>[\\s\\S]*?<\\/button>/g);
assert.equal(slots.length,Object.keys(supplies).length,'one slot per supply');
const skeleton=s=>s.replace(/(data-item|data-container|aria-pressed|style|title)="[^"]*"/g,'').replace(/ class="item-slot( empty-slot)?"/,' class="item-slot"').replace(/<svg[\\s\\S]*?<\\/svg>/,'<svg/>').replace(/>[^<]+</g,'>x<');
assert.equal(new Set(slots.map(skeleton)).size,1,'every slot has the same structure');
for(const s of slots){assert(/slot-glyph/.test(s)&&/stack-count/.test(s)&&/slot-name/.test(s)&&/<svg class="glyph"/.test(s));assert(/style="--tint:#[0-9a-f]{6}"/.test(s),'only a tint variable is inline');assert(/type="button"/.test(s))}
assert(/empty-slot/.test(slots[1])&&!/empty-slot/.test(slots[0]),'empty supplies are dimmed, not removed');
assert.equal(supplyHtml.match(/aria-pressed="true"/g).length,1,'exactly one slot is selected');
var talentHtml=packSlotsHTML('talents');assert.equal((talentHtml.match(/class="item-slot/g)||[]).length,3);
assert(/0\\/3/.test(talentHtml));
var suitHtml=packSlotsHTML('suits');assert(/class="item-slot/.test(suitHtml),'at least the Tide suit is listed');
assert.equal((suitHtml.match(/class="item-slot/g)||[]).length,(suitHtml.match(/slot-name/g)||[]).length);
// no unicode letters as icons any more
for(const h of [supplyHtml,talentHtml,suitHtml])assert(!/[❧◉ϟ≈⬡✦≋]/.test(h),'icons are SVG glyphs');
// the inspector follows the selection and never changes size class
health=vitality-2;selectedSlot={container:'supplies',key:'salve'};packRows();inspectItem();
assert.equal(byId('itemName').textContent,'Kelp Salve');assert.equal(byId('itemAction').disabled,false);
selectedSlot={container:'supplies',key:'air'};inspectItem();assert.equal(byId('itemAction').disabled,true);
selectedSlot={container:'talents',key:'force'};skillPoints()>0||(xp=levelThresholds[9]);inspectItem();
assert.equal(byId('itemName').textContent,'Tidal Force');
const pointsBefore=skillPoints();byId('itemAction').onclick();assert.equal(ranks.force,1);assert.equal(skillPoints(),pointsBefore-1);
// unknown selections fall back instead of throwing
selectedSlot={container:'suits',key:'nonexistent'};inspectItem();assert.equal(selectedSlot.key,'salve');
// tabs
packRows();for(const t of ['supplies','gear','skills','nope']){setPackTab(t);assert(packTabs.includes(packTab))}
setPackTab('gear');assert.equal(selectedSlot.container,'suits','tab switch keeps a visible selection');
assert(!packTabs.includes('records'),'records moved to the journal');
setPackTab('supplies');
// summary header
assert(/Level \\d+/.test(byId('packSummary').textContent));assert(/pearls/.test(byId('packPearls').textContent));
}`,sandbox);

vm.runInContext(`{
// ---- keyboard navigation: arrow keys pick the nearest slot in a direction ----
const grid=[{x:0,y:0},{x:100,y:0},{x:200,y:0},{x:0,y:100},{x:100,y:100}];
assert.equal(nearestInDirection(grid,0,[1,0]),1);assert.equal(nearestInDirection(grid,1,[1,0]),2);
assert.equal(nearestInDirection(grid,1,[-1,0]),0);assert.equal(nearestInDirection(grid,0,[0,1]),3);
assert.equal(nearestInDirection(grid,4,[0,-1]),1);assert.equal(nearestInDirection(grid,2,[0,1]),4,'falls to the nearest below');
assert.equal(nearestInDirection(grid,2,[1,0]),-1,'edge of the grid');assert.equal(nearestInDirection(grid,0,[-1,0]),-1);
assert.equal(nearestInDirection([{x:0,y:0}],0,[1,0]),-1);
assert.equal(arrowNavigate({key:'Enter'},[]),false);

// ---- the skill tree is drawn inline in the pack, the Mote page is built through page() ----
reset();xp=levelThresholds[9];
showPaths('quick');const skillsHtml=byId('skillTree').innerHTML;assert.equal(packTab,'skills');
assert(skillsHtml.includes('sk-tree'));
assert(!skillsHtml.includes('data-branch'),'single tree, no tabs');
assert(skillsHtml.includes('data-learn="quick"'));
assert((skillsHtml.match(/<button/g)||[]).length>=skillTree.length+1);
showAtlas(0);assert(!book.dataset.view,'page() clears the view marker');
openMote();assert.equal(book.dataset.view,'mote');
const moteHtml=book.innerHTML;
assert.equal((moteHtml.match(/class="mote-card"/g)||[]).length,6);
assert.equal((moteHtml.match(/data-train="/g)||[]).length,6,'training hooks stay');
assert.equal((moteHtml.match(/data-mode="/g)||[]).length,3);
assert(/class="mote-art"[^>]*width="96" height="96"/.test(moteHtml),'preview art has a fixed size');
const cards=moteHtml.match(/<article class="mote-card"[\\s\\S]*?<\\/article>/g);
const cardShape=c=>c.replace(/>[^<]*</g,'><').replace(/"[^"]*"/g,'""').replace(/<svg[\\s\\S]*?<\\/svg>/g,'<svg/>').replace(/<i class="pip( on)?"><\\/i>/g,'');
assert.equal(new Set(cards.map(cardShape)).size,1,'all Mote cards share one structure');
assert(cards.every(c=>/Train · |Max level|Maximum|Trainieren/.test(c)),'the cost is on the button');
assert(!/style=/.test(moteHtml));
globalThis.__gen={mote:moteHtml,tree:treeHtml+skillDetailHTML(),slots:supplyHtml+talentHtml+suitHtml,page:book.innerHTML};
}`,sandbox);

for(const [name,markup] of Object.entries(sandbox.__gen))assert(auditButtons(markup,name,true)>=1,name+' generated buttons use the system');

// ---- German ----
vm.runInContext(`{
preferences.language='de';translated.clear();
for(const text of ['Skill tree','Survival','Combat','Reef & Mote','Not yet unlocked','Max rank','Put on','Worn','Gear','Records','Suits','Close pack',
 'Learn · 1 point','Upgrade · 1 point','No points','Fully upgraded','Permanent, not refunded by Rebuild','Refundable · 2 ranks','Capstone · 3 ranks',
 'Deep lungs','Thick skin','Last stand','Rapid tide','Undertow','Harmonics','Riposte','Far call','Long rush','Beacon','Twin lights',
 'Air lasts 15% longer','Protection after a hit lasts 0.3 s longer','Deal 20% more damage at two hearts or fewer','Tide shots charge 15% faster','Strikes push enemies 25% farther',
 'Echoes weaken nearby foes for 0.7 s: they take 20% more damage','After a clean dodge you deal 25% more damage for 4 s','Sonar reaches 30 m farther','Boost lasts 0.1 s longer','Mote picks things up from 15 m farther','Deal 12% more damage within 25 m of Mote',
 'Needs Deep lungs and Thick skin','Spend 3 more points in Survival','Rebuilding returns your skill points. Permanent upgrades stay as they are.','Voyage journal','Mote · Companion',
 'Enemy atlas','Accords','Tide forge','Permanent upgrades','Supplies','Skills','Skills · 2','Almanac','Test tools']){
 const out=localize(text);
 if(text!=='Riposte')assert.notEqual(out,text,'German translation missing: '+text);
}
preferences.language='en';translated.clear();
}`,sandbox);

console.log('Passed menus: one button system, 3-lane skill tree with refunds, pack grid and inspector, Mote cards, arrow navigation, German');
