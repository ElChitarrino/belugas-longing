'use strict';
// The hidden unlock at the bottom of the Help page: seven quick taps give every skill, every suit and a fully
// trained Mote through the real structures, saves stay valid, and it is idempotent.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
const index=read('index.html'),files=[...index.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
// the main session registers src/cheat.js in index.html; until then load it after the last script like it will be
if(!files.includes('src/cheat.js'))files.push('src/cheat.js');
for(const file of files)vm.runInContext(read(file),sandbox,{filename:file});
assert(files.indexOf('src/cheat.js')>files.indexOf('mote.js')&&files.indexOf('src/cheat.js')>files.indexOf('choir.js'),'cheat.js loads after mote.js and choir.js');

vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('pause');resize();
const maxCore=()=>Object.keys(ranks).every(k=>ranks[k]===3);
// a plain level-1 start: nothing is unlocked and the bonus points do not exist
assert(!allUnlocked());assert.equal(unlockBonus(),0);assert.equal(skillPoints(),0);
const said=[];announce=m=>said.push(m);
const startVitality=vitality,startHealth=health;
assert(!suitOwned('arc')&&!suitOwned('frost')&&!suitOwned('volt'));

// 1. the Help page: a status line (hidden until unlocked) and a nearly invisible dot at the very bottom
const guide=document.getElementById('guideBook'),added=[];
guide.append=el=>added.push(el);
byId('guideBtn').onclick();
assert.equal(added.length,2,'status line and dot are appended after the page content');
let [note,dot]=added;
assert.equal(dot.className,'seal');assert(/v111/.test(dot.textContent)&&!/unlock|cheat/i.test(dot.textContent),'looks like a harmless version line');
assert(/opacity:\\.4/.test(dot.style.cssText)&&/font-size:11px/.test(dot.style.cssText)&&/border:0/.test(dot.style.cssText),'dim, no button chrome');
assert.equal(dot.tabIndex,0,'keyboard users can still reach it');
assert.equal(note.hidden,true,'no status before the unlock');
assert(note.style.cssText.length&&!/opacity:\\.0/.test(note.style.cssText));

// 2. six quick taps do nothing, a slow tap restarts the count, the seventh fires
const t0=1e6;
for(let i=0;i<6;i++)assert(!unlockTap(t0+i*200));
assert(!allUnlocked()&&xp<levelThresholds.at(-1));
assert(!unlockTap(t0+6*200+3000),'a pause longer than 1.5 s restarts the count');
for(let i=1;i<6;i++)assert(!unlockTap(t0+6*200+3000+i*300));
assert(unlockTap(t0+6*200+3000+6*300),'the seventh quick tap unlocks');
assert(allUnlocked());

// 3. what got unlocked
assert(maxCore());assert.equal(xp,levelThresholds.at(-1));assert.equal(level(),40);
for(const n of skillTree)assert.equal(skillRank(n.key),n.max,n.key);
assert(skillPoints()>=0,'points '+skillPoints());assert.equal(skillPoints(),0);
assert.equal(vitality,startVitality+39+3,'39 levels and three hull ranks add 42 health');assert.equal(health,startHealth+39+3);
for(const id of suitAll)assert(suitOwned(id),'owns '+id);
assert.deepEqual(ownedSuits(),suitAll);assert.equal(suit,'tide','the worn suit is not changed');
assert(forge.levels.every(n=>n===3));assert(forge.worn.every((id,j)=>Math.floor(id/2)===j&&forge.levels[id]===3));
assert(moteFound);assert(moteKeys.every(k=>training[k]===3));assert(training.finds>=5);assert.equal(moteLevel(),19);
assert.equal(unlockStatus,note);assert.equal(note.hidden,false);assert(/Everything unlocked/.test(note.textContent));
assert.equal(said.at(-1),'Everything unlocked','announce confirms it');

// 4. save and load keep every rank (restorePaths and the rank clamp use skillPoints())
const snap=JSON.stringify([ranks,paths,xp,vitality,forge,moteSave().lamp,[...ownedSuits()]]);
const data=saveCampaign(true);
assert(data&&data.rpg.paths.bond===3&&data.rpg.ranks.hull===3&&data.ownedSuits.length>=6&&data.mote.zap===3);
reset();overlay('pause');assert(!allUnlocked(),'reset really clears it');
loadCampaign(JSON.parse(JSON.stringify(data)));
assert(allUnlocked(),'the loaded save is fully unlocked');assert(skillPoints()>=0);
assert.equal(JSON.stringify([ranks,paths,xp,vitality,forge,moteSave().lamp,[...ownedSuits()]]),snap);
for(const id of suitAll)assert(suitOwned(id),'owns after load '+id);

// 5. idempotent: a second run changes nothing, not even the save
const before=JSON.stringify(saveCampaign(true).rpg)+JSON.stringify(moteSave())+vitality+health+JSON.stringify(ownedSuits());
assert.equal(unlockEverything(),false);
assert.equal(JSON.stringify(saveCampaign(true).rpg)+JSON.stringify(moteSave())+vitality+health+JSON.stringify(ownedSuits()),before);
// and from a half-way state it only fills the gaps
reset();overlay('pause');xp=levelThresholds[12];learn('pressure');ranks.hull=1;vitality++;health++;paths.shell=1;grantSuit('arc',false);training.zap=1;
const v=vitality;assert(unlockEverything());assert(allUnlocked());assert.equal(vitality,v+27+2,'only the 27 missing levels and the two missing hull ranks add health');
assert.equal(unlockEverything(),false);

// 6. level 40 pays the whole tree by itself (extra points at levels 20 and 30), so the unlock bonus is 0
unlockOn=false;assert.equal(unlockBonus(),0);assert.equal(skillPoints(),0,'without the unlock the cap pays exactly the 41 points the tree costs');unlockOn=true;
reset();assert.equal(unlockBonus(),0,'no bonus below the level cap');assert.equal(skillPoints(),0);
assert.deepEqual([1,19,20,29,30,39,40].map(levelPoints),[0,18,20,29,31,40,41],'one point per level, plus one at levels 20 and 30');assert.equal(levelPoints(levelThresholds.length),skillTree.reduce((sum,n)=>sum+n.max,0),'the cap pays the whole tree');

// 7. Mote not found yet (fresh Lowmarket voyage): found and next to Sola afterwards
reset();overlay('pause');setMoteFound(false);resetMote();assert(!moteHere());
unlockEverything();assert(moteHere()&&Math.hypot(buddy.x-p.x,buddy.z-p.z)<3);

// 8. The Lost Choir: skills, suits and the forge are off, so only core talents and Mote are raised
reset();overlay('pause');choir={song:0,leg:0,gift:-1,seconds:0,medals:0,order:'G',kind:'G',nodes:[]};
const choirVit=vitality;assert(!allUnlocked());
assert(unlockEverything());assert(maxCore());assert(moteKeys.every(k=>training[k]===3));
assert.equal(vitality,choirVit+39+3);assert.equal(pathSpent(),0,'no path skills in the Choir');assert(allUnlocked());
assert(/Lost Choir/.test(unlockStatusText()));
assert.equal(unlockEverything(),false);
const saved=JSON.parse(localStorage.getItem('beluga-choir-1'));assert.equal(saved.ranks.hull,3);assert.equal(saved.mote.pulse,3);
choir=null;

// 9. outside play and pause (title screen) nothing happens
reset();overlay('menu');assert.equal(unlockEverything(),false);assert(!allUnlocked());

// 10. German text and a missing localStorage must not break it
preferences.language='de';reset();overlay('pause');unlockEverything();assert(/Alles freigeschaltet/.test(unlockStatusText()));
preferences.language='en';
})()`,sandbox);
// 11. static checks on the sources
const choirSrc=read('choir.js'),cheat=read('src/cheat.js');
assert(!/unlockEverything|unlockTap|data-seal/.test(choirSrc),'choir.js is untouched: the entry is added by cheat.js');
assert(/book\.addEventListener\('keydown'[^]*e\.repeat/.test(cheat),'key repeat is ignored');
assert(/typeof unlockBonus==='function'/.test(read('src/world.js')),'skillPoints asks for the bonus');
assert(!/<button[^>]*\bseal\b/.test(index)&&!/seal/.test(read('quest.css')),'no static markup for the entry');
console.log('Passed cheat: hidden unlock, skills, suits, Mote, save round trip, idempotent');
