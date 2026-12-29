'use strict';
// Round of 2026-12-27 (late): pause screen without difficulty, hidden surface healing, Mote's Mending glow and Shock
// upgrades, and the pack click bug (clicks inside the Skills tab were swallowed by the tab switcher).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// 1. difficulty lives only in Settings (title and pause screens no longer carry it)
const css=read('quest.css');
assert(!/difficultyRow|difficultyPick/.test(css+read('index.html')),'no difficulty row on the title or pause screen');
assert(/id="difficulty"/.test(read('index.html')),'settings keep the difficulty selector');

// 4. the pack: only real tab buttons switch tabs; #packBody carries data-tab for CSS and must not match
const world=read('src/world.js');
assert(world.includes("event.target.closest?.('[role=tab]')")&&!world.includes("event.target.closest?.('[data-tab]')"),'tab switcher ignores #packBody');
assert(/<div[^>]*id="packBody"/.test(read('index.html'))||world.includes("byId('packBody').dataset.tab=tab"),'packBody still marks the tab for CSS');

vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
// 2. surface healing: one health per 5 s above water, none below
vitality=10;health=4;surfaceMend=0;
p.y=seaLevel-3;for(let i=0;i<600;i++)update(1/60);
assert.equal(health,4,'no healing under water: '+health);
p.y=seaLevel-.5;p.vy=0;
let before=health;for(let i=0;i<60*5.2;i++){p.y=seaLevel-.5;p.vy=0;update(1/60)}
assert.equal(health,before+1,'one health after 5 s at the surface: '+health);
before=health;for(let i=0;i<60*10.3;i++){p.y=seaLevel-.5;p.vy=0;update(1/60)}
assert.equal(health,before+2,'two more after 10 s: '+health);
health=vitality;for(let i=0;i<60*6;i++){p.y=seaLevel-.5;p.vy=0;update(1/60)}
assert(health<=vitality,'never above vitality');

// 3. Mote: new upgrades train, persist and count towards its level
reset();overlay('play');moteFound=true;pearls=500;
assert.equal(training.mend,0);assert.equal(training.zap,0);
const level0=moteLevel();
for(const k of ['mend','zap'])while(training[k]<3)assert(trainMote(k),'train '+k);
assert(!trainMote('mend')&&!trainMote('zap'));assert.equal(moteLevel(),level0+6);
loadCampaign(saveCampaign());assert.equal(training.mend,3);assert.equal(training.zap,3);
restoreMote({mend:9,zap:-2});assert.equal(training.mend,3);assert.equal(training.zap,0);
// Mending glow: 30/20/12 s, only while hurt and with Mote near
restoreMote({mend:1});resetMote();vitality=10;health=5;Object.assign(buddy,{x:p.x+2,y:p.y,z:p.z});
for(let i=0;i<29;i++)moteMend(1);assert.equal(health,5,'rank 1 needs 30 s');
moteMend(1.5);assert.equal(health,6,'rank 1 heals one');
training.mend=3;for(let i=0;i<11;i++)moteMend(1);assert.equal(health,6);moteMend(1);assert.equal(health,7,'rank 3 every 12 s');
Object.assign(buddy,{x:p.x+40});for(let i=0;i<40;i++)moteMend(1);assert.equal(health,7,'Mote too far away');
Object.assign(buddy,{x:p.x+2});health=vitality;for(let i=0;i<40;i++)moteMend(1);assert.equal(health,vitality,'no overheal');
// Shock: damage equals the rank, calm creatures are left alone, cooldown applies
restoreMote({zap:2});resetMote();Object.assign(buddy,{x:p.x+2,y:p.y,z:p.z});
const calm={x:buddy.x+3,y:buddy.y,z:buddy.z,hp:50,maxHp:50,flash:0};
const angry={...calm,x:buddy.x-3,provoked:true};
enemies.length=0;enemies.push(calm);assert(!moteZap(.1),'does not shock a calm creature');
enemies.length=0;enemies.push(calm,angry);
const hp0=angry.hp;assert(moteZap(.1),'shocks a fighting foe');
assert(hp0-angry.hp>=2&&hp0-angry.hp<=2*powerFactor()*(1+ranks.force*.2)*1.5+.01,'rank 2 does about 2 damage: '+(hp0-angry.hp));
assert.equal(calm.hp,50);assert(!moteZap(.1),'cooldown');
for(let i=0;i<8;i++)moteZap(1);assert(mote.zapT>=0);
restoreMote({zap:1});resetMote();assert.equal(moteZapEvery(),8);training.zap=3;assert.equal(moteZapEvery(),4);
// 5. snapshots: rename and delete by creation time, names are trimmed and capped
localStorage.setItem(snapshotKey,JSON.stringify([{campaign:'lowmarket',data:{},created:111},{campaign:'choir',data:{},created:222}]));
assert(renameSnapshot(222,'  Before   the wreck  '));assert.equal(readSnapshots().find(s=>s.created===222).name,'Before the wreck');
assert(renameSnapshot(111,'x'.repeat(90)));assert.equal(readSnapshots().find(s=>s.created===111).name.length,snapshotNameMax);
assert(renameSnapshot(111,'   '));assert.equal(readSnapshots().find(s=>s.created===111).name,undefined,'an empty name restores the default');
assert(!renameSnapshot(999,'ghost'));assert(deleteSnapshot(111));assert.deepEqual(readSnapshots().map(s=>s.created),[222]);assert(!deleteSnapshot(111));
// overwrite keeps name and slot id, swaps content and campaign, moves the snapshot to the top
localStorage.setItem(snapshotKey,JSON.stringify([{campaign:'lowmarket',data:{v:1},created:111,name:'Old'},{campaign:'lowmarket',data:{v:2},created:222}]));
assert(overwriteSnapshot(222,{v:3},'choir'));
{const [a,b]=readSnapshots();assert.equal(a.created,222);assert.equal(a.campaign,'choir');assert.deepEqual(a.data,{v:3});assert(a.saved>=Date.now()-5000);assert.equal(b.created,111);assert.equal(b.name,'Old');}
assert(overwriteSnapshot(111,{v:4},'lowmarket'));assert.equal(readSnapshots()[0].name,'Old','the name survives an overwrite');
assert(!overwriteSnapshot(999,{v:5},'lowmarket'));assert(!overwriteSnapshot(111,null,'lowmarket'));assert.equal(readSnapshots().length,2);
// 6. a failed pointer capture must not throw
assert.doesNotThrow(()=>capturePointer({setPointerCapture(){throw new Error('InvalidStateError')}},1));
assert.doesNotThrow(()=>capturePointer({},1));
`,sandbox);
console.log('Passed pause-mote: pause screen, surface healing, Mote mend and shock, pack tab click');
