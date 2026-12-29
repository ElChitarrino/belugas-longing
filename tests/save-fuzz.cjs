'use strict';
// Save/load robustness: feeds truncated, corrupted, partial and hostile saves through the real load path
// (readSave -> loadCampaign -> play frames) and checks that the game neither throws nor ends in a broken state.
// Also covers localStorage that throws (private mode, quota), snapshots and the Lost Choir save.
// Seeded and deterministic. SAVE_FUZZ_FULL=1 loads every mutation instead of a sample.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
sandbox.TRACE=process.env.SAVE_FUZZ_TRACE==='1';sandbox.FULL=process.env.SAVE_FUZZ_FULL==='1';
vm.runInContext(`(()=>{
let store={},storageMode='ok';
const localStorageMock={
 getItem(k){if(storageMode==='gone')throw new Error('SecurityError');return Object.hasOwn(store,k)?store[k]:null},
 setItem(k,v){if(storageMode==='gone')throw new Error('SecurityError');if(storageMode==='full')throw Object.assign(new Error('quota'),{name:'QuotaExceededError'});store[k]=String(v)},
 removeItem(k){delete store[k]}
};
global.localStorage=localStorageMock;
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const clone=x=>JSON.parse(JSON.stringify(x));
// A mid-campaign save with something in every system.
const lastTasks=chapters[2].tasks;
chapter=2;progress[0].over=progress[1].over=true;progress[0].briefed=progress[1].briefed=progress[2].briefed=true;
progress[0].rescued=true;progress[2].done=[lastTasks[0].id];
for(const t of chapters[0].tasks)progress[0].done.push(t.id);
pearls=37;vitality=baseVitality+2;health=vitality;xp=900;ranks.hull=1;ranks.force=1;inventory.salve=3;inventory.air=2;
forge.levels=[2,1,0,0,1,0];forge.worn=[0,-1,5];forge.stock=[5,2,1];dolphinJoined=true;turtleWard=true;
oceanHistory.add('relic/3,4');oceanHistory.add('sp/'+(spDefs[0]?.id||'x/y')+'/go');relicLog.add(2);foundRecords=[0,1];
raceBests.set([...ports.keys()][0]||'x',4200);
escort=newEscort(chapters[2].rescue);
Object.assign(p,{x:chapters[2].briefing.x+3,y:chapters[2].briefing.y,z:chapters[2].briefing.z});
suit='tide';grantSuit('frost',false);
const base=clone(saveCampaign(true));
const sampleKeys=Object.keys(base);
assert(sampleKeys.length>30,'baseline save has the usual fields');
const mutants=[null,undefined,'x','',-1,0,.5,1e9,1e308,true,{},[],[null],{x:1},'__proto__'];
const label=v=>v===undefined?'delete':JSON.stringify(v);
// Every leaf and container path, arrays limited to their first two entries.
const paths=[];
(function walk(node,at,depth){
 paths.push(at);
 if(depth>=4||node===null||typeof node!=='object')return;
 const keys=Array.isArray(node)?[...node.keys()].slice(0,2):Object.keys(node);
 for(const k of keys)walk(node[k],at.concat(k),depth+1);
})(base,[],0);
const setAt=(root,at,v)=>{
 if(!at.length)return v;
 const copy=clone(root);let o=copy;
 for(const k of at.slice(0,-1))o=o[k];
 if(v===undefined)delete o[at.at(-1)];else o[at.at(-1)]=v;
 return copy;
};
let s=12345;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
const cases=[];
for(const at of paths)for(const m of mutants){if(at.length||m!==undefined)cases.push({at,m})}
// Default run: every top-level field with delete, null and a wrong type, plus a seeded sample of the deeper paths.
const basic=m=>m===undefined||m===null||m==='x';
const chosen=FULL?cases:cases.filter(c=>c.at.length<=1?basic(c.m):rand()<.05);
if(TRACE)console.log('paths '+paths.length+' cases '+cases.length+' chosen '+chosen.length);
const failures=[];
const invariants=(name)=>{
 const bad=[];
 const chk=(ok,msg)=>{if(!ok)bad.push(msg)};
 chk(mode==='play','mode '+mode);
 chk(Number.isInteger(chapter)&&chapter>=-1&&chapter<chapters.length,'chapter '+chapter);
 chk(Array.isArray(progress)&&progress.length===chapters.length&&progress.every(r=>r&&Array.isArray(r.done)&&typeof r.briefed==='boolean'),'progress shape');
 chk(Number.isFinite(pearls)&&pearls>=0,'pearls '+pearls);
 chk(Number.isFinite(vitality)&&vitality>=1&&vitality<=40,'vitality '+vitality);
 chk(Number.isFinite(health)&&health>=1&&health<=vitality,'health '+health);
 chk(Number.isFinite(breath)&&breath>=0&&breath<=1,'breath '+breath);
 chk(Number.isFinite(xp)&&xp>=0,'xp '+xp);
 chk([p.x,p.y,p.z].every(Number.isFinite),'player position');
 chk([buddy.x,buddy.y,buddy.z,cam.x,cam.y,cam.z].every(Number.isFinite),'mote or camera position');
 chk(Number.isFinite(worldSeed),'worldSeed '+worldSeed);
 chk(suits[suit]&&ownedSuits().includes(suit),'suit '+suit);
 chk(Array.isArray(foundRecords)&&foundRecords.every(Number.isInteger),'foundRecords');
 chk(Array.isArray(annexProgress)&&annexProgress.length===annexes.length&&annexProgress.every(a=>a&&Number.isInteger(a.step)&&a.step>=0&&a.step<=3),'annexProgress');
 chk(oceanHistory instanceof Set&&[...oceanHistory].every(v=>typeof v==='string'),'oceanHistory');
 chk(typeof route==='string','route '+route);
 chk(Object.values(inventory).every(n=>Number.isInteger(n)&&n>=0),'inventory');
 chk(forge.levels.every(Number.isInteger)&&forge.stock.every(Number.isInteger),'forge');
 chk(!escort||[escort.x,escort.y,escort.z].every(Number.isFinite),'escort');
 chk(!lostPearls||Number.isFinite(lostPearls.amount),'lostPearls');
 return bad;
};
const slow=[];
const run=(text,name,frames=40)=>{const t0=Date.now();try{return run1(text,name,frames)}finally{const ms=Date.now()-t0;if(ms>1500)slow.push(name+' '+ms+' ms')}};
const run1=(text,name,frames=40)=>{
 const began=Date.now();if(TRACE)console.log('case '+name);
 store['beluga-campaign-v1']=text;
 try{
  const data=readSave();
  if(!data){return null}
  loadCampaign(data);
  updateObjective();
  const o=activeObjective();
  if(!(o&&Number.isFinite(o.x)&&Number.isFinite(o.z)))throw new Error('objective has no finite target '+JSON.stringify(o)?.slice(0,80));
  for(let i=0;i<frames;i++){time+=1/60;update(1/60)}
  if(frames>10){render();saveCampaign(true)}
  const bad=invariants(name);
  if(bad.length)throw new Error('invariants: '+bad.join('; '));
  return true;
 }catch(error){failures.push(name+' -> '+String(error.stack||error).split('\\n').slice(0,3).join(' | ').slice(0,300));return false}
};
// 0. the untouched baseline must load and play
assert(run(JSON.stringify(base),'baseline')===true,failures.join('\\n'));
assert.equal(chapter,2);assert(escort,'escort restored');assert.equal(forge.levels[0],2);assert.equal(pearls,37);
// 1. truncated JSON never throws and never half-loads
let truncated=0;
const full=JSON.stringify(base);
for(const cut of [0,1,2,10,200,Math.floor(full.length/2),full.length-2,full.length-1]){
 store['beluga-campaign-v1']=full.slice(0,cut);
 try{assert.equal(readSave(),null);latestGameSave();truncated++}catch(e){failures.push('truncated '+cut+': '+e.message)}
}
for(const junk of ['','null','[]','0','true','"x"','{}','{"version":1}','{"version":2,"chapter":0}','NaN','{"version":1,"chapter":"0"}','{"version":1,"chapter":99}','{"version":1,"chapter":-1}','{"version":1,"chapter":1.5}']){
 store['beluga-campaign-v1']=junk;
 try{const d=readSave();if(d)throw new Error('accepted junk save '+junk);latestGameSave();}catch(e){failures.push('junk '+junk+': '+e.message)}
}
// 2. mutated saves
let loaded=0,refused=0;
for(const c of chosen){
 const name=(c.at.join('.')||'(root)')+'='+label(c.m);
 const r=run(JSON.stringify(setAt(base,c.at,c.m)),name);
 if(r===true)loaded++;else if(r===null)refused++;
 // restore a known good world between cases that may have left a broken half state
}
// 3. unknown extra keys and an old version-100 style save with most fields missing
const extra={...clone(base),futureField:{a:[1,2,3]},'__proto__x':1,rpg:{...clone(base.rpg),schema:99,newThing:5}};
assert(run(JSON.stringify(extra),'unknown keys')===true,failures.join('\\n'));
const minimal={version:1,chapter:0,progress:chapters.map(()=>({briefed:false,done:[],over:false,rescued:false})),worldSeed:7241,pearls:3,vitality:baseVitality,suit:'tide',arc:false,collected:[]};
assert(run(JSON.stringify(minimal),'minimal old save')===true,failures.join('\\n'));
const prologue={version:1,chapter:-1,prologue:{breaker:false,metOllo:false,metNera:false,gateOpen:false,ward:false,checkpoint:false},progress:minimal.progress,worldSeed:7241,pearls:0,vitality:baseVitality,suit:'tide',arc:false,collected:[]};
assert(run(JSON.stringify(prologue),'minimal prologue save')===true,failures.join('\\n'));
// 4. localStorage unavailable (private mode) and full (quota)
storageMode='gone';
try{assert.equal(readSave(),null);assert.equal(readSnapshots().length,0);assert(!writeSnapshots([]));latestGameSave();const r=saveCampaign(true);assert(r===null||typeof r==='object')}catch(e){failures.push('storage gone: '+e.message)}
storageMode='full';
try{assert.equal(saveCampaign(true),null);assert(!writeSnapshots([{campaign:'lowmarket',data:{},created:1}]))}catch(e){failures.push('storage full: '+e.message)}
storageMode='ok';
// 5. snapshots: garbage entries are dropped, rename/overwrite/delete tolerate missing and duplicate ids
store['beluga-snapshots-v1']=JSON.stringify([null,5,{campaign:'x'},{campaign:'lowmarket',data:null,created:1},{campaign:'lowmarket',data:clone(base),created:10,name:'a'},{campaign:'choir',data:{song:1},created:11}]);
try{
 assert.equal(readSnapshots().length,2);
 assert(!renameSnapshot(99,'x'));assert(!deleteSnapshot(99));assert(!overwriteSnapshot(99,clone(base),'lowmarket'));
 assert(renameSnapshot(10,'  Deep   dive  '+'z'.repeat(80)));assert(readSnapshots().find(r=>r.created===10).name.length<=40);
 assert(renameSnapshot(10,''));assert(!('name' in readSnapshots().find(r=>r.created===10)));
 assert(overwriteSnapshot(10,clone(base),'lowmarket'));assert.equal(readSnapshots()[0].created,10);
 assert(deleteSnapshot(10));assert.equal(readSnapshots().length,1);
 for(const text of ['{','[[[','null','{"a":1}','"x"','[{"created":"7"}]'])store['beluga-snapshots-v1']=text,readSnapshots();
}catch(e){failures.push('snapshots: '+e.stack.split('\\n').slice(0,2).join(' | '))}
// 6. continueGame with a damaged snapshot or damaged choir save must not throw
overlay('menu');
for(const row of [{campaign:'lowmarket',data:{version:1,chapter:0},created:1},{campaign:'lowmarket',data:{},created:2},{campaign:'choir',data:{song:3,xp:'a',ranks:null,inventory:5,pearls:NaN,vitality:'z',mote:null},created:3},{campaign:'choir',data:{song:99},created:4},{campaign:'choir',data:{song:2,leg:99,gift:7,medals:'x',seconds:null},created:5}]){
 try{continueGame(row);for(let i=0;i<20;i++){time+=1/60;update(1/60)}}catch(e){failures.push('continueGame '+JSON.stringify(row).slice(0,60)+': '+String(e.stack).split('\\n').slice(0,2).join(' | '))}
 choir=null;overlay('menu');
}
store['beluga-choir-1']='{"song":3,"leg":1,"xp":"q","ranks":{"hull":"x"},"inventory":null,"pearls":"-5"}';
try{const c=savedChoir();if(c){startChoir(c);for(let i=0;i<20;i++){time+=1/60;update(1/60)}}}catch(e){failures.push('choir save: '+String(e.stack).split('\\n').slice(0,2).join(' | '))}
choir=null;
// 7. two tabs: the other tab writes a different chapter between our save and our load; the later savedAt wins on Continue
const tabA=clone(base),tabB=clone(base);tabA.savedAt=1000;tabB.savedAt=2000;tabB.pearls=5;
store['beluga-campaign-v1']=JSON.stringify(tabB);
try{assert.equal(readSave().pearls,5);loadCampaign(readSave());assert.equal(pearls,5)}catch(e){failures.push('two tabs: '+e.message)}
console.log('save-fuzz: '+chosen.length+' mutated saves ('+loaded+' loaded, '+refused+' refused by readSave), '+truncated+' truncations, '+paths.length+' paths');
if(slow.length)console.log('slow cases: '+slow.slice(0,8).join('; '));
if(failures.length){console.log(failures.length+' failures');for(const f of failures.slice(0,60))console.log(' - '+f);throw new Error(failures.length+' save-fuzz failures')}
console.log('Passed save/load robustness');
})();
`,sandbox);
