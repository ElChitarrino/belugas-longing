const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`{
const visit=n=>{Object.assign(p,{x:n.x,y:n.y,z:n.z});streamOcean();updateObjective()};
const step=()=>{time+=1/60;swimMote(1/60,false);advanceVoyage(1/60)};
// 1 placement is deterministic, reachable and stable across seeds and calls
preferences.range=180;
for(const seed of [1,42,7241,2123456789,1234,675,9001,553355,66,902]){
 worldSeed=seed;generateDistrict();reset();overlay('play');resize();
 const logs=seaLogs();assert.equal(logs.length,20);
 assert.deepEqual(logs.map(l=>l.id),Array.from({length:20},(_,i)=>'log/'+i));
 for(const s of logs){
  visit(s);
  assert(!blocked(s.x,s.z,.52,s.y),'Inaccessible sea log: '+seed+' '+s.id+' floor '+bottomAt(s.x,s.z));
  assert(s.y<seaLevel-8&&s.y>bottomAt(s.x,s.z),'height '+s.id);
  assert(s.title&&s.text&&s.titleDe&&s.textDe,'text '+s.id);
  assert.notEqual(s.titleEn,s.titleDe);assert.notEqual(s.textEn,s.textDe);
 }
 // Every sector has exactly four, and they are well spaced from objectives and each other.
 for(let i=0;i<5;i++)assert.equal(seaLogSites(i).length,4,'sector '+i);
 for(const a of logs){
  for(const b of logs)if(a!==b)assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>14,'cluster '+a.id+' '+b.id);
  for(const t of missionSites)assert(Math.hypot(a.x-t.x,a.y-t.y,a.z-t.z)>12,'too near objective '+a.id);
 }
 assert.deepEqual(seaLogs().map(l=>[l.x,l.y,l.z]),logs.map(l=>[l.x,l.y,l.z]));
}
// 2 each kind collects once, awards through the existing systems, and persists
worldSeed=42;generateDistrict();reset();overlay('play');resize();gateOpen=ward=metNera=metOllo=breaker=true;
const find=kind=>seaLogs().find(s=>s.kind===kind&&!seaLogDone(s));
let log=find('log');visit(log);assert.equal(target(),'seaLog');
assert(seaLogPrompt().startsWith('E · '));
let xp0=xp,brass0=forge.stock[0],rep0=legacy.rep[log.faction];
interact();assert(seaLogDone(log));assert.equal(forge.stock[0],brass0+1);assert(xp>xp0);assert(legacy.rep[log.faction]>rep0);
const xpAfter=xp;interact();assert.equal(xp,xpAfter,'single award');
assert.equal(target()==='seaLog',false);
// echo cache is hidden until a ping answers
let cache=find('echo');visit(cache);assert.equal(target()==='seaLog',false);
assert(!seaLogRevealed.has(cache.id));
pingWait=0;pingOcean();assert(seaLogRevealed.has(cache.id));assert.equal(target(),'seaLog');
const opal0=forge.stock[1];interact();assert(seaLogDone(cache));assert.equal(forge.stock[1],opal0+1);
// listening post needs stillness
let post=find('listen');visit(post);swimSpeed=5;for(let k=0;k<200;k++)step();assert(!seaLogDone(post),'moving does not count');
swimSpeed=0;for(let k=0;k<200;k++){swimSpeed=0;step()}assert(seaLogDone(post));
// lamp: Mote must come to it
let lamp=find('lamp');visit(lamp);resetMote();assert(seaLogLamp()===lamp,'Mote is told to wait at the lamp');
Object.assign(buddy,{x:lamp.x,y:lamp.y,z:lamp.z});step();assert(seaLogDone(lamp));
// journal tracking and save round trip
const body=document.createElement('div');seaLogJournal(body);
const done=seaLogCount();assert.equal(done,4);
const saved=JSON.parse(JSON.stringify(saveCampaign()));
assert(saved.oceanHistory.includes('log/'+log.index));
reset();loadCampaign(saved);assert.equal(seaLogCount(),4);assert(seaLogDone(log));
// 3 archive completion pays the capstone once and never in combat-free grinding loops
for(const s of seaLogs())if(!seaLogDone(s)){visit(s);seaLogRevealed.add(s.id);if(s.kind==='log'||s.kind==='echo')interact();else collectSeaLog(s)}
assert.equal(seaLogCount(),20);
assert(forge.stock[2]>=2,'sunstone capstone');
loadCampaign(JSON.parse(JSON.stringify(saveCampaign())));assert.equal(seaLogCount(),20);
// 4 old saves (no log ids) load with an empty archive
const old=JSON.parse(JSON.stringify(saveCampaign()));old.oceanHistory=old.oceanHistory.filter(id=>!id.startsWith('log/'));
loadCampaign(old);assert.equal(seaLogCount(),0);
console.log('Passed 20 sea logs on 10 seeds: reachable, spaced, four kinds, single awards, ping reveal, stillness, Mote lamp, save round trip and old-save load');
}`,sandbox);
