// Set pieces: registry, sites, localisation, save round trip, objective flow and simulated playthroughs.
// Run with node tests/setpieces.cjs. See docs/campaign/setpieces.md.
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

// ---- Registry --------------------------------------------------------------------------------------------------
worldSeed=7241;generateDistrict();reset();overlay('play');
assert.equal(spRejected.length,0,'rejected set pieces: '+JSON.stringify(spRejected));
assert.ok(spDefs.length>=6,'sectors 0 and 1 carry three set pieces each');
for(const sector of [0,1,2,3,4].filter(k=>spOf(k).length)){
 const list=spOf(sector);
 assert.ok(list.length>=3,'sector '+sector+' has at least 3 set pieces');
 assert.ok(list.filter(d=>d.critical).length>=1&&list.filter(d=>d.critical).length<=3,'sector '+sector+' has one to three critical set pieces');
 assert.ok(new Set(list.flatMap(d=>d.steps.map(s=>s.kind))).size>=4,'sector '+sector+' mixes at least four step kinds');
}
assert.equal(new Set(spDefs.map(d=>d.id)).size,spDefs.length,'ids are unique');

// ---- Validation catches mistakes ---------------------------------------------------------------------------------
{
 const good=JSON.parse(JSON.stringify(spDefs[0]));good.id='test/ok';
 assert.deepEqual(spValidate(good),[],'a copy of a real definition validates');
 const bad=(mutate,pattern)=>{const d=JSON.parse(JSON.stringify(good));d.id='test/bad';mutate(d);const out=spValidate(d).join(' | ');assert.match(out,pattern,'expected '+pattern+' in: '+out)};
 bad(d=>{d.id='Bad Id'},/id must look/);
 bad(d=>{d.sector=9},/sector must be/);
 bad(d=>{d.title='x'},/title must be/);
 bad(d=>{d.steps[0].kind='fly'},/unknown kind/);
 bad(d=>{d.steps=[]},/steps must hold/);
 bad(d=>{delete d.steps[0].label},/needs a label/);
 bad(d=>{d.steps[0].label=['only english','']},/needs a label/);
 bad(d=>{d.site.from='q'},/site.from/);
 bad(d=>{d.site.t=5},/site.t/);
 bad(d=>{d.reward.xp=9999},/reward.xp/);
 bad(d=>{d.reward.items={gold:1}},/reward.items/);
 bad(d=>{d.story.outcome='x'},/story/);
 bad(d=>{d.id=spDefs[0].id},/duplicate id/);
 bad(d=>{d.steps[0]={kind:'wave',label:['a','b'],at:[0,0,0],waves:[{roles:['Dragon']}]}},/roles/);
 const before=spDefs.length;
 {const w=console.warn;console.warn=()=>{};assert.equal(registerSetpiece({id:'test/junk'}),null);console.warn=w}
 assert.equal(spDefs.length,before);assert.equal(spRejected.length,1);spRejected.length=0;
}

// ---- German text -------------------------------------------------------------------------------------------------
{
 const pairs=[];
 const visit=(v,where)=>{
  if(/\\.(guards|roles|adds|watchers|alarm)$/.test(where))return;
  if(spIsPair(v))pairs.push([v,where]);
  else if(Array.isArray(v))v.forEach((x,i)=>visit(x,where+'['+i+']'));
  else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))visit(x,where+'.'+k);
 };
 for(const d of spDefs){visit(d.title,d.id+'.title');visit(d.story,d.id+'.story');d.steps.forEach((s,k)=>visit(s,d.id+'.step'+k))}
 assert.ok(pairs.length>60,'the set pieces carry plenty of localised text');
 preferences.language='de';
 for(const [[en,de],where] of pairs){
  assert.notEqual(en,de,where+' has a German text that differs from English');
  assert.ok(!/ \\.|\\.\\.\\.$/.test(de),where+' ends cleanly');
  assert.equal(localize(de),de,where+' survives localize(): '+de);
  assert.ok(!/\\b(the|and|you|your)\\b/i.test(de),where+' has no English words left: '+de);
 }
  assert.ok(spDefs.some(d=>/„/.test(d.story.brief[1]+d.story.outcome[1])),'German speech uses the „…“ quotation marks');
 preferences.language='en';
}

// ---- Sites on many seeds -----------------------------------------------------------------------------------------
for(const seed of seeds){
 worldSeed=seed;generateDistrict();reset();overlay('play');spPrimeAll();
 const placed=[];
 for(const d of spDefs){
  const s=spSite(d);
  assert.ok(s,'seed '+seed+': '+d.id+' found a site '+JSON.stringify(spExplain(d).why));
  assert.ok(Math.abs(s.x)<=262,'seed '+seed+' '+d.id+' stays on the chart');
  assert.ok(offshore(s.x,s.z)>=s.r,'seed '+seed+' '+d.id+' is inside the district');
  assert.ok(s.y<seaLevel-6&&s.y>bottomAt(s.x,s.z),'seed '+seed+' '+d.id+' floats in open water');
  assert.ok(!blocked(s.x,s.z,.5,s.y),'seed '+seed+' '+d.id+' site is not inside a solid');
  assert.ok(!spBad(s.x,s.y,s.z,.9),'seed '+seed+' '+d.id+' site is not inside rock or a city');
  for(const t of missionSites)assert.ok(Math.hypot(t.x-s.x,t.z-s.z)>=19,'seed '+seed+' '+d.id+' keeps clear of mission sites');
  for(const o of placed)if(o.sector===d.sector)assert.ok(Math.hypot(o.x-s.x,o.z-s.z)>=s.r+o.r,'seed '+seed+' '+d.id+' does not overlap '+o.id);
  placed.push({x:s.x,z:s.z,r:s.r,sector:d.sector,id:d.id});
  // every step position is in water
  const way=spWaypoints(d);
  assert.ok(way.length>=d.steps.length,d.id+' has waypoints');
  for(const q of way){
   assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.z),d.id+' waypoint is finite');
   assert.ok(q.y>bottomAt(q.x,q.z)&&q.y<seaLevel,'seed '+seed+' '+d.id+' waypoint is in the water column '+JSON.stringify([q,bottomAt(q.x,q.z)]));
   assert.ok(!spSolidHit(q.x,q.y,q.z,.5),'seed '+seed+' '+d.id+' waypoint is not inside rock');
  }
 }
 // The site cache is stable when asked again.
 const again=spSite(spDefs[0]);assert.equal(again.x,spSite(spDefs[0]).x);
}

// ---- Availability and the objective flow ---------------------------------------------------------------------------
fresh(7241);
assert.equal(spActive(),false,'inactive before a voyage starts');
chapter=0;
assert.equal(spAvailable(spDef('pump/return-valve')),false,'not available before the briefing');
brief(0);
assert.equal(spAvailable(spDef('pump/return-valve')),true);
assert.equal(spAvailable(spDef('hab/welded-pod')),false,'other sectors wait for their briefing');
assert.equal(spCriticalPending(0).length,spOf(0).filter(d=>d.critical).length);
{
 // Repairs come first, then the critical piece shows up as the objective.
 const c=chapters[0];
 assert.equal(spCriticalGoal(c),null,'the critical piece does not hijack the objective before the repairs');
 progress[0].done=[0,1,2].slice(0,c.tasks.length);
 const goal=spCriticalGoal(c);
 assert.ok(goal&&goal.setpiece==='pump/return-valve','critical set piece becomes the objective after the repairs');
 assert.equal(activeObjective().setpiece,'pump/return-valve');
 progress[0].done=[];
}

// ---- The player plays: an autoplayer that works through every step kind -------------------------------------------------
const killAll=rs=>{for(const m of rs.mobs)m.hp=0;};
// Chained pieces (requires.after) only start once their predecessors are done: mark them so, as if the player had finished them.
const chainLength=def=>{let n=0;for(let q=def.requires.after;q;q=spDef(q).requires.after)n++;return n};
function autoplay(def,limit=400){
 const log=[];
 let guard=0;
 for(let q=def.requires.after;q;q=spDef(q).requires.after)oceanHistory.add('sp/'+q+'/done');
 put(spSite(def));tick(3);
 assert.ok(spStarted(def),def.id+' starts when the player reaches the site');
 while(!spDone(def)&&guard++<limit){
  const k=spStepIndex(def);let rs=sp.run.get(def.id);
  if(!rs||rs.k!==k){tick(1);rs=sp.run.get(def.id);if(!rs||rs.k!==k){if(spDone(def))break;assert.fail(def.id+' step '+k+' has no runtime record')}}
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

for(const seed of [7241,1,42,31337])for(const sector of [0,1,2,3,4].filter(k=>spOf(k).length)){
 for(const def of spOf(sector)){
  fresh(seed);brief(sector);
  const roster=enemies.length,xp0=xp,pearls0=pearls,inv0={...inventory};
  const log=autoplay(def);
  const skipped=def.steps.filter(st=>st.kind==='tunnel'&&!spTunnelPlan(spSite(def),st.reach??380)).length;
  if(skipped)console.log('  seed '+seed+': '+def.id+' skips its tunnel step (no network within reach)');
  assert.equal(def.steps.length-skipped,log.length,def.id+' visited every step in order: '+log.join(','));
  assert.equal(enemies.length,roster,def.id+' leaves no set-piece enemies behind');
  assert.ok(xp>xp0||def.reward.xp===0,'reward xp');
  assert.ok(pearls>=pearls0+(def.reward.pearls||0),def.id+' pays pearls');
  for(const [kind,n] of Object.entries(def.reward.items||{}))assert.ok(inventory[kind]>=inv0[kind]+n,def.id+' pays '+kind);
  assert.ok(oceanHistory.has('sp/'+def.id+'/done'));
  assert.ok(![...oceanHistory].some(k=>k.startsWith('sp/'+def.id+'/m')),'transient mob ids are pruned');
  assert.equal(spGoalFor(def)&&spAvailable(def)&&!spDone(def),false,'a finished piece offers no goal to chase');
  assert.equal(spCount(),1+chainLength(def));
 }
}

// ---- Dying restarts the step but keeps progress ------------------------------------------------------------------------
{
 fresh(7241);brief(0);
 const def=spDef('pump/return-valve');
 put(spSite(def));tick(3);put(sp.run.get(def.id).at);tick(60);
 assert.equal(spStepIndex(def),1,'first step done');
 tick(1);const rs=sp.run.get(def.id);put(rs.from);tick(2);interact();
 assert.ok(sp.carry&&rs.mobs.length>0);
 const roster=enemies.length;
 spPlayerDown();
 assert.equal(sp.run.size,0);assert.equal(sp.carry,null);
 assert.ok(enemies.length<roster,'guards leave with the player');
 assert.equal(spStepIndex(def),1,'finished steps stay');tick(2);
 assert.equal(sp.run.get(def.id).k,1,'step 2 starts again from its beginning');
}

// ---- Critical pieces gate the seal, nothing else ---------------------------------------------------------------------------
{
 fresh(7241);brief(0);progress[0].done=[0,1,2].slice(0,chapters[0].tasks.length);
 const crits=spOf(0).filter(d=>d.critical);
 assert.equal(spCriticalPending(0).length,crits.length);
 // optional pieces never block
 for(const d of spOf(0))if(!d.critical)assert.ok(!spCriticalPending(0).includes(d));
 for(const [k,def] of crits.entries()){
  assert.equal(spCriticalPending(0).length,crits.length-k,'every required piece still blocks the seal');
  autoplay(def);
 }
 assert.equal(spCriticalPending(0).length,0,'finishing every critical piece releases the seal');
 assert.equal(spCriticalGoal(chapters[0]),null);
}

// ---- Optional pieces become route objectives and show in the journal ------------------------------------------------------
{
 fresh(7241);brief(0);
 const def=spOf(0).find(d=>!d.critical);
 assert.equal(spGoalForRoute('setpiece/'+def.id).setpiece,def.id);
 assert.equal(spGoalForRoute('setpiece/'+spOf(0).find(d=>d.critical).id),null,'critical pieces never become a route');
 assert.equal(spRouteOk('setpiece/nope/none'),false);
 assert.equal(spRouteOk('setpiece/'+def.id),true);
 route='setpiece/'+def.id;updateObjective();
 assert.equal(objective.setpiece,def.id,'the objective follows the chosen route');
 assert.equal(objectiveKind(),'setpiece');
 const body={children:[],append(...n){this.children.push(...n)}};
 const prior=document.createElement;
 document.createElement=(...a)=>{const el=prior(...a);el.children=[];el.append=(...n)=>{el.children.push(...n)};return el};
 const routes=[];
 spJournal(body,(r,title,info)=>routes.push([r,title,info]));
 document.createElement=prior;
 assert.ok(body.children.length>=2,'journal heading and blurb');
 assert.ok(routes.some(([r])=>r==='setpiece/'+def.id),'optional pieces list a route button');
}

// ---- Save round trip ----------------------------------------------------------------------------------------------------------
{
 fresh(7241);brief(0);
 const def=spDef('pump/return-valve');
 put(spSite(def));tick(3);put(sp.run.get(def.id).at);tick(60);
 const optional=spOf(0).find(d=>!d.critical);
 oceanHistory.add('sp/'+optional.id+'/go');route='setpiece/'+optional.id;
 const saved=JSON.parse(JSON.stringify(saveCampaign()));
 assert.ok(saved.oceanHistory.includes('sp/'+def.id+'/s0'),'step progress is saved');
 assert.equal(saved.route,'setpiece/'+optional.id,'the chosen set piece route is saved');
 reset();overlay('menu');
 assert.equal(spStepIndex(def),0);
 loadCampaign(saved);
 assert.equal(spStepIndex(def),1,'step progress is restored');
 assert.equal(route,'setpiece/'+optional.id,'the set piece route survives loading');
 tick(2);
 assert.equal(sp.run.get(def.id)?.k,1,'the piece resumes at its saved step');
 // finishing keeps the history compact
 reset();overlay('play');
 const rp=autoplayAgain();
 function autoplayAgain(){fresh(7241);brief(0);return autoplay(def)}
 const finished=JSON.parse(JSON.stringify(saveCampaign()));
 reset();loadCampaign(finished);
 assert.ok(spDone(def),'completion persists');
 assert.equal(spCount(),1);
}
{
 // An old save with no set piece data loads unchanged and nothing is started or finished.
 reset();overlay('menu');
 const old=JSON.parse(JSON.stringify(fixture));
 loadCampaign(old);
 assert.equal(spCount(),0);
 assert.ok(![...oceanHistory].some(k=>k.startsWith('sp/')));
 assert.equal(training.lamp,2);
 const again=saveCampaign();
 assert.ok(!again.oceanHistory.some(k=>String(k).startsWith('sp/')),'loading an old save adds no set piece data');
 // a mid-sector old save (briefed, repairs done) can still meet its set pieces
 const mid=JSON.parse(JSON.stringify(fixture));mid.chapter=0;mid.progress[0]={briefed:true,done:[0,1,2],over:false,rescued:true};
 reset();overlay('menu');loadCampaign(mid);
 assert.equal(chapter,0);
 spPrimeAll();
 assert.equal(spCriticalPending(0).length,spOf(0).filter(d=>d.critical).length,'a mid-sector save meets the critical pieces before the seal');
 assert.ok(activeObjective().setpiece,'and is pointed at it');
}

// ---- Drawing, chart and prompt hooks do not throw -------------------------------------------------------------------------------
{
 fresh(7241);brief(0);
 const def=spDef('pump/return-valve');
 const g=new Proxy(function(){},{get:(t,k)=>k==='canvas'?{width:300,height:300}:(...a)=>g,set:()=>true,apply:()=>g});
 put(spSite(def));tick(3);
 spDraw();
 for(const d of spOf(0)){
  const fresh2=()=>{fresh(7241);brief(0)};
  fresh2();put(spSite(d));tick(3);
  const rs=sp.run.get(d.id)||(tick(1),sp.run.get(d.id));
  spDraw();spChart(g);
  assert.equal(typeof spPrompt(),'string');
 }
 const legend=byId('surveyLegend');delete legend.dataset.key;
 surveyKey('chart',[['a','#fff','x','y']],'EN','DE');
 assert.match(legend.innerHTML,/side story|Nebengeschichte/,'the chart legend names the side story star');
}

// ---- Enemies stream with the ocean and the open-water roster stays untouched ------------------------------------------------
{
 fresh(7241);brief(0);
 const def=spDef('pump/return-valve');
 put(spSite(def));tick(3);
 put(sp.run.get(def.id).at);tick(60);tick(1);
 const rs=sp.run.get(def.id);
 put(rs.from);tick(2);interact();
 const mobs=[...rs.mobs];assert.ok(mobs.length>0);
 const base=enemiesAt.length;
 streamOcean();
 for(const m of mobs)assert.ok(enemies.includes(m),'set piece foes survive a stream rebuild');
 assert.equal(enemies.slice(0,base).some(e=>e.spOwner),false,'the authored roster is never touched');
 // the open water roster is a pure function of the world: a stream without a set piece gives the same ocean ids
 const ids=enemies.filter(e=>!e.spOwner).map(e=>e.oceanId||'').join('|');
 spReset();
 for(const m of mobs){const i=enemies.indexOf(m);if(i>=0)enemies.splice(i,1)}
 streamOcean();
 assert.equal(enemies.filter(e=>!e.spOwner).map(e=>e.oceanId||'').join('|'),ids,'set pieces add on top and never change the ocean roster');
}

// ---- Pacing hooks ----------------------------------------------------------------------------------------------------------------
{
 fresh(7241);
 for(const d of spDefs){
  const way=spWaypoints(d);
  assert.ok(way.length>=2,d.id+' has pacing waypoints');
 }
}
})()`,sandbox);
console.log('Passed set pieces: registry, localisation, sites, flow, save round trip and playthroughs');
