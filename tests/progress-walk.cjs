'use strict';
// Campaign state machine under disruption: every set piece is played through while, at the start of every step, the player
// dies, saves and reloads, is carried 600 units away by a whale ride and comes back, or walks off and returns. The piece
// must still finish exactly once and pay its reward exactly once. Also walks the sector chain (briefing, repairs, rescue,
// critical piece, boss, seal) with the same disruptions. Run with node tests/progress-walk.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const quiet=()=>{};sandbox.WALK_ALL=process.env.WALK_ALL==='1';
vm.runInContext(`(()=>{
const seeds=[1,42,99,7241,555,2024,31337,4096,9001,15,16,17];
const tick=(n=1,dt=.1)=>{for(let i=0;i<n;i++){time+=dt;spTick(dt)}};
const put=q=>{Object.assign(p,{x:q.x,y:q.y,z:q.z,vx:0,vy:0,vz:0});swimSpeed=0};
const fresh=seed=>{worldSeed=seed;generateDistrict();reset();if(typeof tvResetState==='function')tvResetState();overlay('play');resize();spPrimeAll()};   // reset() keeps a whale song of the previous run alive when the seed is the same
const brief=n=>{chapter=n;for(let i=0;i<=n;i++)progress[i].briefed=true};
const killAll=rs=>{for(const m of rs.mobs)m.hp=0;};
// Chained pieces (requires.after) only start once their predecessors are done: mark them so, as if the player had finished them.
const chainLength=def=>{let n=0;for(let q=def.requires.after;q;q=spDef(q).requires.after)n++;return n};
function autoplay(def,limit=400,disrupt=null){
 const log=[];
 let guard=0;
 for(let q=def.requires.after;q;q=spDef(q).requires.after)oceanHistory.add('sp/'+q+'/done');
 put(spSite(def));tick(3);const disrupted=new Set();
 assert.ok(spStarted(def),def.id+' starts when the player reaches the site');
 while(!spDone(def)&&guard++<limit){
  const k=spStepIndex(def);let rs=sp.run.get(def.id);
  if(!rs||rs.k!==k){tick(1);rs=sp.run.get(def.id);if(!rs||rs.k!==k){if(spDone(def))break;assert.fail(def.id+' step '+k+' has no runtime record')}}
  if(disrupt&&!disrupted.has(def.id+':'+k)){disrupted.add(def.id+':'+k);disrupt(def,k,rs);continue}
 const s=rs.step,kind=s.kind;
  if(log[log.length-1]!==k+':'+kind)log.push(k+':'+kind);
  // the goal always exists, has a finite position and a label
  const g=activeObjectiveFor(def);
  assert.ok(g&&Number.isFinite(g.x)&&Number.isFinite(g.y)&&Number.isFinite(g.z)&&typeof g.label==='string'&&g.label.length>0,def.id+' step '+k+' has a goal');
  if(kind==='investigate'){
   put(rs.at);
   if(s.hold>0){tick(Math.ceil(s.hold/.1)+5)}else{tick(1);assert.equal(spTarget(),'sp/'+def.id,'E target on the '+kind+' step');assert.match(spPrompt(),/^E · /);interact()}
  }else if(kind==='wave'){
   put(rs.at);tick(2);
   for(let i=0;i<60&&sp.run.get(def.id)===rs;i++){killAll(rs);tick(3)}
  }else if(kind==='hold'){
   put(rs.at);
   for(let i=0;i<Math.ceil(s.seconds/.5)+40&&sp.run.get(def.id)===rs;i++){tick(5);killAll(rs)}
  }else if(kind==='escort'){
   put(rs.at);tick(3);
   assert.equal(rs.data.state,'following','the group follows when Sola reaches it');
   for(let i=0;i<900&&sp.run.get(def.id)===rs;i++){
    killAll(rs);
    const e=rs.data.lead,dx=rs.to.x-e.x,dz=rs.to.z-e.z,l=Math.hypot(dx,dz)||1,st=Math.min(l,.55);
    put({x:e.x+dx/l*st+dx/l*2,y:e.y,z:e.z+dz/l*st+dz/l*2});tick(1,.1);
   }
  }else if(kind==='tunnel'){
   const plan=rs.data.plan;
   if(plan){put(plan.mouth);tick(2);put(plan.room);tick(2);if(s.prompt){assert.equal(spTarget(),'sp/'+def.id);interact()}}
   else tick(2);
  }else if(kind==='run'){
   for(const q of rs.gates){put(q);tick(1)}
  }else if(kind==='stealth'){
   put(rs.at);tick(3);assert.ok(rs.data.built,'patrol is built when Sola nears');
   put(rs.goalAt);tick(2);
  }else if(kind==='salvage'){
   put(rs.from);tick(2);assert.equal(spTarget(),'sp/'+def.id,'E target on the crate');
   interact();assert.ok(sp.carry,'the crate is carried');
   assert.equal(sp.run.get(def.id),rs,'picking the crate up does not finish the step');
   if(s.guards)assert.equal(rs.mobs.length,s.guards.length,'guards appear when the crate is lifted');
   // a hit knocks it loose, pick it up again
   health=Math.max(health,2);spHurt();assert.equal(sp.carry,null,'a hit drops the crate');assert.equal(rs.data.state,2);
   put(rs.data.drop);tick(1);assert.equal(spTarget(),'sp/'+def.id);interact();assert.ok(sp.carry);
   killAll(rs);
   put(rs.to);tick(2);
  }else if(kind==='miniboss'){
   put(rs.at);tick(2);
   assert.ok(rs.data.boss&&rs.data.boss.elite2,'the mini boss is an elite');
   assert.ok(!rs.data.boss.boss,'it never claims the boss flag');
   for(let i=0;i<30&&sp.run.get(def.id)===rs;i++){killAll(rs);tick(3)}
  }else assert.fail('unhandled kind '+kind);
 }
 assert.ok(spDone(def),def.id+' finishes: '+log.join(','));
 return log;
}
function activeObjectiveFor(def){return spGoalFor(def)}

const tickN=tick;
const reload=()=>{const data=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(data);spPrimeAll()};
const disruptions={
 death(def,k,rs){spPlayerDown();assert.equal(sp.run.size,0,'death clears runtime');tick(2)},
 saveload(def,k,rs){
  const doneBefore=[...oceanHistory].filter(s=>s.startsWith('sp/'+def.id+'/s')).length;
  reload();assert.equal(spStepIndex(def),doneBefore,def.id+' keeps its finished steps over a reload at step '+k);tick(2);
 },
 travel(def,k,rs){put({x:p.x+600,y:p.y,z:p.z+600});tick(40);put(spSite(def));tick(3)},
 walkoff(def,k,rs){put({x:p.x+160,y:p.y,z:p.z});tick(30);put(spSite(def));tick(3)}
};
const budget=WALK_ALL?[7241,1,42,31337]:[7241];
let runs=0,stuck=[];
for(const seed of budget)for(const sector of [0,1,2,3,4].filter(k=>spOf(k).length))for(const def of spOf(sector))for(const [name,fn] of Object.entries(disruptions)){
 fresh(seed);brief(sector);
 const xp0=xp,pearls0=pearls,roster=enemies.length;
 try{
  autoplay(def,600,fn);
  assert.ok(spDone(def),def.id+' finished after '+name);
  assert.equal(spCount(),1+chainLength(def),'only that piece and its predecessors finished');
  assert.ok(!enemies.some(e=>e.spOwner),def.id+' leaves no set-piece enemies behind after '+name);
  assert.ok(pearls-pearls0<=Math.max(def.reward.pearls||0,0)+0,'pearls paid once for '+def.id+' after '+name+': '+(pearls-pearls0));
  // finishing again changes nothing: no second reward
  const xp1=xp,pe1=pearls;tick(30);assert.equal(xp,xp1);assert.equal(pearls,pe1);
  runs++;
 }catch(error){stuck.push(seed+' '+def.id+' '+name+': '+String(error.message).split('\\n')[0].slice(0,220))}
}
console.log('disruption walk: '+runs+' playthroughs finished, '+stuck.length+' stuck');
for(const s of stuck)console.log(' - '+s);
assert.equal(stuck.length,0,'every set piece survives death, reload, travel and walking away');
// ---- The sector chain: briefing, repairs, rescue, critical piece, boss, seal; with a disruption between every action -------
// A travel whale that happens to float at the spot outranks the E prompt (its position depends on elapsed game time), and an E press next to one starts a song: drop the song and treat the whale as already befriended.
const around=q=>{put({x:q.x,y:q.y,z:q.z+.4});if(typeof tvSong!=='undefined')tvSong=null;for(let k=0;k<6&&typeof tvCandidate==='function'&&target()==='whale';k++){const c=tvCandidate();if(!c)break;oceanHistory.add(tvFriendId(c))}};
// A whale may still sit on the seal when the walk arrives (its position follows game time): wait for it to drift off.
const atSeal=q=>{around(q);for(let k=0;k<80&&target()==='whale';k++){time+=.5;around(q)}};
const goalFinite=where=>{const o=activeObjective();assert.ok(o&&Number.isFinite(o.x)&&Number.isFinite(o.z),where+': the objective points somewhere ('+JSON.stringify(o)?.slice(0,100)+')');return o};
const chainDisruptions={
 none:()=>{},
 saveload:()=>reload(),
 death:()=>{const keep=pearls;health=1;damage('combat',9);assert.ok(health>=1,'respawned');spPrimeAll()},
 travel:()=>{put({x:p.x+500,y:p.y,z:p.z+500});tick(20);streamOcean();reload()}
};
function walkChain(seed,name,disrupt){
 fresh(seed);
 // The prologue is done: start in sector 0 at the sluice.
 breaker=gateOpen=ward=metNera=metOllo=true;getToChapter(0);
 for(let c=0;c<chapters.length;c++){
  const ch=chapters[c],where=name+' sector '+c;
  assert.equal(chapter,c,where+' is the current sector');
  goalFinite(where+' start');
  around(ch.briefing);assert.equal(target(),'briefing',where+' briefing is interactable');interact();assert.ok(progress[c].briefed,where+' briefed');disrupt();
  assert.ok(progress[c].briefed,where+' briefing survives '+name);goalFinite(where+' after briefing');
  // optional rescue (even sectors) before the repairs
  if(c%2===0){
   around(ch.rescue);assert.equal(target(),'rescue',where+' rescue is interactable');interact();assert.ok(escort,where+' escort starts');disrupt();
   assert.ok(escort||progress[c].rescued,where+' escort survives '+name);goalFinite(where+' escorting');
   if(escort){Object.assign(escort,{x:ch.briefing.x,y:ch.briefing.y,z:ch.briefing.z,waiting:false,regroup:false});around(ch.briefing);interact();assert.ok(progress[c].rescued,where+' civilians handed in')}
   disrupt();
  }
  for(const t of ch.tasks){
   if(progress[c].done.includes(t.id))continue;
   around(t);
   if(t.power==='use'){assert.equal(target(),'task'+t.id,where+' task '+t.id+' is interactable');interact()}
   else{const was=suit;if(t.power==='arc'||t.power==='volt')arc=true;if(t.power==='frost')frost=true;activateHardware(t.power);suit=was}
   assert.ok(progress[c].done.includes(t.id),where+' task '+t.id+' done ('+t.power+')');
   disrupt();assert.ok(progress[c].done.includes(t.id),where+' task '+t.id+' survives '+name);goalFinite(where+' after task '+t.id);
  }
  // sealed while a critical piece or the boss is outstanding
  atSeal(ch.seal);interact();assert.ok(!progress[c].over,where+' seal stays shut while the story is open');
  for(let guard=0,list;(list=spCriticalPending(c)).length&&guard<8;guard++){const def=list[0];autoplay(def,600);disrupt();assert.ok(spDone(def),where+' critical piece '+def.id+' done')}
  assert.equal(spCriticalPending(c).length,0,where+' no critical piece left');
  goalFinite(where+' before boss');
  const boss=bossFor(ch);if(boss){boss.hp=0;boss.death={age:3,startY:boss.y,roll:1}}
  disrupt();
  if(boss)assert.ok(!bossFor(ch).hp,where+' boss stays down after '+name);
  atSeal(ch.seal);
  if(c<chapters.length-1){interact();assert.ok(progress[c].over,where+' seal opens');assert.equal(chapter,c+1,where+' next sector');disrupt();assert.ok(progress[c].over&&chapter===c+1,where+' progress survives '+name)}
  else{interact();assert.ok(progress[c].over,where+' final seal opens');assert.ok(storyFinished());assert.equal(mode,'win')}
 }
 return true;
}
let chains=0;
for(const [name,fn] of Object.entries(chainDisruptions)){
 try{walkChain(7241,name,fn);chains++}catch(error){stuck.push('chain '+name+': '+String(error.message).split('\\n')[0].slice(0,260))}
}
console.log('sector chain: '+chains+' of '+Object.keys(chainDisruptions).length+' complete runs');
for(const s of stuck.filter(x=>x.startsWith('chain')))console.log(' - '+s);
assert.equal(stuck.length,0,'the sector chain completes under every disruption');
})()`,sandbox);
console.log('Passed progress walk: set pieces survive death, reload, travel and walking away');
