// Set pieces of sector 5 (Directorate Vault, index 4): registry, German, sites, playthrough, save round trip, story contract.
// Run with node tests/setpieces-s5.cjs. See docs/campaign/setpieces.md.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const quiet=process.env.V?console.warn:()=>{};
vm.runInContext(`(()=>{
const seeds=[1,42,99,7241,555,2024,31337,4096,9001,15,16,17];
const tick=(n=1,dt=.1)=>{for(let i=0;i<n;i++){time+=dt;spTick(dt)}};
const put=q=>{Object.assign(p,{x:q.x,y:q.y,z:q.z,vx:0,vy:0,vz:0});swimSpeed=0};
const fresh=seed=>{worldSeed=seed;generateDistrict();reset();overlay('play');resize();spPrimeAll()};
const brief=n=>{chapter=n;for(let i=0;i<=n;i++)progress[i].briefed=true};

const S=4;
// ---- Registry ---------------------------------------------------------------------------------------------------
worldSeed=7241;generateDistrict();reset();overlay('play');
assert.equal(spRejected.length,0,'rejected set pieces: '+JSON.stringify(spRejected));
const mine=spOf(S);
assert.equal(mine.length,6,'the Directorate Vault carries six set pieces');
assert.deepEqual(mine.filter(d=>d.critical).map(d=>d.id),['vault/last-lot','vault/ballast-floor','vault/the-turning'],'three chained critical pieces build to the finale');
assert.equal(spDef('vault/ballast-floor').requires.after,'vault/last-lot');assert.equal(spDef('vault/the-turning').requires.after,'vault/ballast-floor');
assert.deepEqual(mine.map(d=>d.id),['vault/last-lot','vault/night-recorder','vault/holding-pens','vault/lamp-gallery','vault/ballast-floor','vault/the-turning']);
for(const d of mine){assert.deepEqual(spValidate({...d,id:'test/copy'}),[],d.id+' validates');assert.ok(d.id.startsWith('vault/'));assert.equal(d.sector,S)}
const kinds=new Set(mine.flatMap(d=>d.steps.map(s=>s.kind)));
assert.ok(kinds.size>=6,'at least six step kinds, got '+[...kinds]);
assert.ok(mine.every(d=>d.steps.length>=3&&d.steps.length<=7),'3 to 7 steps each');
assert.ok(spDef('vault/the-turning').steps.length>=6,'the finale has at least six stages');
assert.ok(mine.filter(d=>d.critical).every(d=>d.reward.xp>=100&&d.reward.xp<=130)&&mine.filter(d=>!d.critical).every(d=>d.reward.xp>=60&&d.reward.xp<=80),'rewards scale like the other sectors');
assert.ok(spDefs.length>=mine.length);

// ---- German and the story contract ----------------------------------------------------------------------------------
{
 const pairs=[];
 const visit=(v,where)=>{
  if(/\\.(guards|roles|adds|watchers|alarm)$/.test(where))return;
  if(spIsPair(v))pairs.push([v,where]);
  else if(Array.isArray(v))v.forEach((x,i)=>visit(x,where+'['+i+']'));
  else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))visit(x,where+'.'+k);
 };
 for(const d of mine){visit(d.title,d.id+'.title');visit(d.story,d.id+'.story');d.steps.forEach((s,k)=>visit(s,d.id+'.step'+k))}
 assert.ok(pairs.length>=50,'plenty of localised text: '+pairs.length);
 preferences.language='de';
 for(const [[en,de],where] of pairs){
  assert.notEqual(en,de,where+' is translated');
  assert.ok(!/ \\.|\\.\\.\\.$/.test(de),where+' ends cleanly');
  assert.equal(localize(de),de,where+' survives localize(): '+de);
  assert.ok(!/\\b(the|and|you|your)\\b/i.test(de),where+' has no English words left: '+de);
  assert.ok(!/"/.test(de),where+' uses typographic quotes only');
 }
 assert.ok(mine.some(d=>/„/.test(d.story.brief[1]+d.story.outcome[1])),'German speech uses „…“');
 preferences.language='en';
 for(const d of mine){
  assert.ok(d.story.brief[0].length>=170&&d.story.brief[0].length<=300,d.id+' brief length '+d.story.brief[0].length);
  assert.ok(d.story.outcome[0].length>=120,d.id+' outcome has substance');
 }
 // The outcomes never resolve the main plot.
 const forbidden=/(Mourning Maw|Maw)\\s+(is|was)?\\s*(dead|slain|defeated|falls)|gates (are|stand) open|ledger is (public|broadcast)|Mote (is|was) (found|lost|dead|home)|parents (are|were) (alive|dead|found)/i;
 for(const d of mine)assert.ok(!forbidden.test(d.story.outcome[0]+d.story.brief[0]),d.id+' does not resolve the main plot');
}

// ---- Sites on twelve seeds -------------------------------------------------------------------------------------------------
for(const seed of [1,42,99,7241,555,2024,31337,4096,9001,15,16,17]){
 worldSeed=seed;generateDistrict();reset();overlay('play');
 const placed=[];
 for(const d of mine){
  const site=spSiteSync(d);
  assert.ok(site,'seed '+seed+': '+d.id+' found a site '+JSON.stringify(spExplain(d).why));
  assert.ok(Math.abs(site.x)<=262,'seed '+seed+' '+d.id+' stays on the chart');
  assert.ok(offshore(site.x,site.z)>=site.r,'seed '+seed+' '+d.id+' is inside the district');
  assert.ok(site.y<seaLevel-6&&site.y>bottomAt(site.x,site.z),'seed '+seed+' '+d.id+' floats in open water');
  assert.ok(!spBad(site.x,site.y,site.z,.9),'seed '+seed+' '+d.id+' is clear of rock and cities');
  for(const t of missionSites)assert.ok(Math.hypot(t.x-site.x,t.z-site.z)>=19,'seed '+seed+' '+d.id+' keeps clear of mission sites');
  for(const o of placed)assert.ok(Math.hypot(o.x-site.x,o.z-site.z)>=site.r+o.r,'seed '+seed+' '+d.id+' does not overlap '+o.id);
  placed.push({x:site.x,z:site.z,r:site.r,id:d.id});
  const way=spWaypoints(d);
  assert.ok(way.length>=d.steps.length);
  for(const q of way){
   assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.z));
   assert.ok(q.y>bottomAt(q.x,q.z)&&q.y<seaLevel,'seed '+seed+' '+d.id+' waypoint in the water column');
   assert.ok(!spSolidHit(q.x,q.y,q.z,.5),'seed '+seed+' '+d.id+' waypoint not in rock');
  }
 }
}

// ---- Objective flow: only the critical piece gates the seal ---------------------------------------------------------------------
fresh(7241);brief(S);
assert.equal(spCriticalPending(S).length,1,'only the first critical piece is available, the others are chained');
assert.equal(spCriticalGoal(chapters[S]),null,'the critical piece waits for the repairs');
progress[S].done=[0,1,2];
assert.equal(spCriticalGoal(chapters[S]).setpiece,'vault/last-lot');
assert.equal(activeObjective().setpiece,'vault/last-lot');
for(const d of mine.filter(x=>!x.critical)){assert.ok(!spCriticalPending(S).includes(d));assert.equal(spGoalForRoute('setpiece/'+d.id).setpiece,d.id)}
progress[S].done=[];

// ---- Simulated player: every piece, end to end -----------------------------------------------------------------------------------
const killAll=rs=>{for(const m of rs.mobs)m.hp=0;};
// A chained piece only starts once its predecessors are done: mark them so (returns how many were marked).
function unlock(def){let n=0;for(let q=def.requires.after;q;q=spDef(q).requires.after){oceanHistory.add('sp/'+q+'/done');n++}return n}
function autoplay(def,limit=400){
 const log=[];let guard=0;
 put(spSite(def));tick(3);
 assert.ok(spStarted(def),def.id+' starts when the player reaches the site');
 while(!spDone(def)&&guard++<limit){
  const k=spStepIndex(def);let rs=sp.run.get(def.id);
  if(!rs||rs.k!==k){tick(1);rs=sp.run.get(def.id);if(!rs||rs.k!==k){if(spDone(def))break;assert.fail(def.id+' step '+k+' has no runtime record')}}
  const s=rs.step,kind=s.kind;
  if(log[log.length-1]!==k+':'+kind)log.push(k+':'+kind);
  const g=spGoalFor(def);
  assert.ok(g&&Number.isFinite(g.x)&&Number.isFinite(g.y)&&Number.isFinite(g.z)&&g.label.length>0,def.id+' step '+k+' has a goal');
  if(kind==='investigate'){
   put(rs.at);
   if(s.hold>0)tick(Math.ceil(s.hold/.1)+5);else{tick(1);assert.equal(spTarget(),'sp/'+def.id);assert.match(spPrompt(),/^E · /);interact()}
  }else if(kind==='wave'){
   put(rs.at);tick(2);for(let i=0;i<60&&sp.run.get(def.id)===rs;i++){killAll(rs);tick(3)}
  }else if(kind==='hold'){
   put(rs.at);for(let i=0;i<Math.ceil(s.seconds/.5)+40&&sp.run.get(def.id)===rs;i++){tick(5);killAll(rs)}
  }else if(kind==='escort'){
   put(rs.at);tick(3);assert.equal(rs.data.state,'following');
   for(let i=0;i<900&&sp.run.get(def.id)===rs;i++){
    killAll(rs);
    const e=rs.data.lead,dx=rs.to.x-e.x,dz=rs.to.z-e.z,l=Math.hypot(dx,dz)||1,st=Math.min(l,.55);
    put({x:e.x+dx/l*st+dx/l*2,y:e.y,z:e.z+dz/l*st+dz/l*2});tick(1,.1);
   }
  }else if(kind==='tunnel'){
   const plan=rs.data.plan;
   if(plan){put(plan.mouth);tick(2);put(plan.room);tick(2);if(s.prompt){assert.equal(spTarget(),'sp/'+def.id);interact()}}else tick(2);
  }else if(kind==='run'){
   for(const q of rs.gates){put(q);tick(1)}
  }else if(kind==='stealth'){
   put(rs.at);tick(3);assert.ok(rs.data.built);put(rs.goalAt);tick(2);
  }else if(kind==='salvage'){
   put(rs.from);tick(2);assert.equal(spTarget(),'sp/'+def.id);interact();assert.ok(sp.carry);
   if(s.guards)assert.equal(rs.mobs.length,s.guards.length);
   health=Math.max(health,2);spHurt();assert.equal(sp.carry,null);
   put(rs.data.drop);tick(1);interact();assert.ok(sp.carry);
   killAll(rs);put(rs.to);tick(2);
  }else if(kind==='miniboss'){
   put(rs.at);tick(2);assert.ok(rs.data.boss&&rs.data.boss.elite2);assert.ok(!rs.data.boss.boss,'never claims the boss flag');
   for(let i=0;i<30&&sp.run.get(def.id)===rs;i++){killAll(rs);tick(3)}
  }else assert.fail('unhandled kind '+kind);
 }
 assert.ok(spDone(def),def.id+' finishes: '+log.join(','));
 return log;
}
for(const seed of [7241,1,42,31337])for(const def of mine){
 fresh(seed);brief(S);
 const before=unlock(def);
 const roster=enemies.length,xp0=xp,pearls0=pearls,inv0={...inventory};
 const log=autoplay(def);
 const skipped=def.steps.filter(st=>st.kind==='tunnel'&&!spTunnelPlan(spSite(def),st.reach??380)).length;
 if(skipped)console.log('  seed '+seed+': '+def.id+' skips its tunnel step (no network within reach)');
 assert.equal(def.steps.length-skipped,log.length,def.id+' visited every step in order: '+log.join(','));
 assert.equal(enemies.length,roster,def.id+' leaves no set-piece enemies behind');
 assert.ok(xp>xp0);assert.ok(pearls>=pearls0+(def.reward.pearls||0));
 for(const [kind,n] of Object.entries(def.reward.items||{}))assert.ok(inventory[kind]>=inv0[kind]+n,def.id+' pays '+kind);
 assert.ok(oceanHistory.has('sp/'+def.id+'/done'));
 assert.equal(spCount(),before+1);
}
// finishing the critical piece releases the seal
fresh(7241);brief(S);progress[S].done=[0,1,2];
autoplay(spDef('vault/last-lot'));
assert.equal(spCriticalPending(S).length,1,'the seal stays shut while the next stage of the finale is open');
assert.equal(spCriticalGoal(chapters[S]).setpiece,'vault/ballast-floor','the ballast floor follows the lot book');
autoplay(spDef('vault/ballast-floor'));
assert.equal(spCriticalGoal(chapters[S]).setpiece,'vault/the-turning','then the turning');
autoplay(spDef('vault/the-turning'));
assert.equal(spCriticalPending(S).length,0,'finishing the last critical piece releases the seal');

// ---- Open-water roster is untouched --------------------------------------------------------------------------------------------------
{
 fresh(7241);brief(S);
 const def=spDef('vault/holding-pens');
 put(spSite(def));tick(3);
 const rs0=sp.run.get(def.id);put(rs0.at);tick(3);put(rs0.goalAt);tick(2);tick(1);
 const rs=sp.run.get(def.id);put(rs.from);tick(2);interact();
 const mobs=[...rs.mobs];assert.ok(mobs.length>0);
 const base=enemiesAt.length;streamOcean();
 for(const m of mobs)assert.ok(enemies.includes(m),'set piece foes survive a stream rebuild');
 assert.equal(enemies.slice(0,base).some(e=>e.spOwner),false,'the authored roster is never touched');
}

// ---- Save round trip ------------------------------------------------------------------------------------------------------------------
for(const def of mine){
 fresh(7241);brief(S);unlock(def);
 put(spSite(def));tick(3);
 const rs=sp.run.get(def.id);put(rs.at||rs.from||spSite(def));tick(60);
 const optional=mine.find(d=>!d.critical);
 oceanHistory.add('sp/'+optional.id+'/go');route='setpiece/'+optional.id;
 const saved=JSON.parse(JSON.stringify(saveCampaign()));
 const k=spStepIndex(def);
 reset();overlay('menu');assert.equal(spStepIndex(def),0);
 loadCampaign(saved);
 assert.equal(spStepIndex(def),k,def.id+' step progress is restored');
 assert.equal(route,'setpiece/'+optional.id);
 fresh(7241);brief(S);unlock(def);autoplay(def);
 const finished=JSON.parse(JSON.stringify(saveCampaign()));
 reset();loadCampaign(finished);
 assert.ok(spDone(def),def.id+' completion persists');
}

// ---- Drawing and chart hooks ---------------------------------------------------------------------------------------------------------------
{
 const g=new Proxy(function(){},{get:(t,k)=>k==='canvas'?{width:300,height:300}:(...a)=>g,set:()=>true,apply:()=>g});
 for(const d of mine){fresh(7241);brief(S);unlock(d);put(spSite(d));tick(3);tick(1);spDraw();spChart(g);assert.equal(typeof spPrompt(),'string')}
}
})()`,sandbox);
console.log('Passed sector 5 set pieces: registry, German, sites, flow, playthroughs, roster and save round trip');
