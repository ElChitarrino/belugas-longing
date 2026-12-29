// Cable Yard (sector 2) set pieces: registry, German, sites on four seeds, simulated playthroughs, save round trip.
// Run with node tests/setpieces-s3.cjs. Contract: docs/campaign/setpieces.md.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`(()=>{
const SECTOR=2;
const tick=(n=1,dt=.1)=>{for(let i=0;i<n;i++){time+=dt;spTick(dt)}};
const put=q=>{Object.assign(p,{x:q.x,y:q.y,z:q.z,vx:0,vy:0,vz:0});swimSpeed=0};
const fresh=seed=>{worldSeed=seed;generateDistrict();reset();overlay('play');resize();spPrimeAll()};
const brief=n=>{chapter=n;for(let i=0;i<=n;i++)progress[i].briefed=true;
 // Earlier sectors' pieces can overlap this sector's sites on some seeds; they are finished here so only this sector's pieces run.
 for(const d of spDefs)if(d.sector<n)oceanHistory.add('sp/'+d.id+'/done')};

// ---- Registry ------------------------------------------------------------------------------------------------
worldSeed=7241;generateDistrict();reset();overlay('play');
assert.equal(spRejected.length,0,'rejected set pieces: '+JSON.stringify(spRejected));
const list=spOf(SECTOR);
assert.equal(list.length,4,'Cable Yard carries four set pieces');
assert.equal(list.filter(d=>d.critical).length,2,'two critical pieces: the green line and Junction Nine');
assert.ok(list.every(d=>d.id.startsWith('cable/')&&d.sector===SECTOR),'ids are cable/... and sector 2');
const kinds=new Set(list.flatMap(d=>d.steps.map(s=>s.kind)));
assert.ok(kinds.size>=5,'at least five different step kinds: '+[...kinds]);
assert.ok(kinds.has('tunnel'),'one piece needs the light suit (tunnel)');
for(const d of list){assert.deepEqual(spValidate(d.id==='x'?d:Object.assign({},d,{id:'test/copy'})),[],d.id+' validates');assert.ok(d.steps.length>=3&&d.steps.length<=(d.critical&&d.id!=='cable/green-line'?7:4),d.id+' has 3 to 4 steps (7 for Junction Nine)');assert.ok(d.story.brief[0].length>=190&&d.story.brief[0].length<=300,d.id+' brief length '+d.story.brief[0].length)}
const crit=list.find(d=>d.critical),crits=list.filter(d=>d.critical);
assert.ok(crit.reward.xp>=90&&crit.reward.xp<=100);
for(const d of crits)assert.ok(d.reward.xp>=90&&d.reward.xp<=130,d.id+' critical xp range');
for(const d of list.filter(d=>!d.critical))assert.ok(d.reward.xp>=60&&d.reward.xp<=70,d.id+' optional xp range');

// ---- German text ------------------------------------------------------------------------------------------------
{
 const pairs=[];
 const visit=(v,where)=>{
  if(/\\.(guards|roles|adds|watchers|alarm)$/.test(where))return;
  if(spIsPair(v))pairs.push([v,where]);
  else if(Array.isArray(v))v.forEach((x,i)=>visit(x,where+'['+i+']'));
  else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))visit(x,where+'.'+k);
 };
 for(const d of list){visit(d.title,d.id+'.title');visit(d.story,d.id+'.story');d.steps.forEach((s,k)=>visit(s,d.id+'.step'+k))}
 assert.ok(pairs.length>=30,'plenty of localised text: '+pairs.length);
 preferences.language='de';
 for(const [[en,de],where] of pairs){
  assert.notEqual(en,de,where+' has a German text that differs from English');
  assert.ok(!/ \\.|\\.\\.\\.$/.test(de),where+' ends cleanly');
  assert.equal(localize(de),de,where+' survives localize(): '+de);
  assert.ok(!/\\b(the|and|you|your)\\b/i.test(de),where+' has no English words left: '+de);
 }
 for(const d of list)assert.ok(/„[^“]+“/.test(d.story.brief[1]+d.story.outcome[1]),d.id+' German speech uses „…“');
 assert.ok(!list.some(d=>/[“”]/.test(d.story.brief[1].replace(/„[^“]*“/g,'')+d.story.outcome[1].replace(/„[^“]*“/g,''))),'no English quotes left in German');
 preferences.language='en';
}

// ---- Sites on seeds ---------------------------------------------------------------------------------------------------
for(const seed of [7241,1,42,31337,99,555,2024,4096,9001,15,16,17]){
 worldSeed=seed;generateDistrict();reset();overlay('play');spPrimeAll();
 const placed=[];
 for(const d of list){
  const s=spSiteSync(d);
  assert.ok(s,'seed '+seed+': '+d.id+' found a site '+JSON.stringify(spExplain(d).why));
  assert.ok(Math.abs(s.x)<=262&&offshore(s.x,s.z)>=s.r,'seed '+seed+' '+d.id+' inside chart and district');
  assert.ok(s.y<seaLevel-6&&s.y>bottomAt(s.x,s.z)&&!blocked(s.x,s.z,.5,s.y)&&!spBad(s.x,s.y,s.z,.9),'seed '+seed+' '+d.id+' floats in open water');
  for(const t of missionSites)assert.ok(Math.hypot(t.x-s.x,t.z-s.z)>=19,'seed '+seed+' '+d.id+' keeps clear of mission sites');
  for(const o of placed)assert.ok(Math.hypot(o.x-s.x,o.z-s.z)>=s.r+o.r,'seed '+seed+' '+d.id+' does not overlap '+o.id);
  placed.push({x:s.x,z:s.z,r:s.r,id:d.id});
  const way=spWaypoints(d);
  assert.ok(way.length>=d.steps.length,d.id+' has waypoints');
  for(const q of way){
   assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.z));
   assert.ok(q.y>bottomAt(q.x,q.z)&&q.y<seaLevel,'seed '+seed+' '+d.id+' waypoint in water');
   assert.ok(!spSolidHit(q.x,q.y,q.z,.5),'seed '+seed+' '+d.id+' waypoint not in rock');
  }
 }
}

// ---- Objective flow: the critical piece appears after the repairs and gates the seal --------------------------------------
fresh(7241);brief(SECTOR);
assert.equal(spCriticalPending(SECTOR).length,2);
{
 const c=chapters[SECTOR];
 assert.equal(spCriticalGoal(c),null,'no objective before the repairs');
 progress[SECTOR].done=[0,1,2].slice(0,c.tasks.length);
 assert.equal(spCriticalGoal(c).setpiece,'cable/green-line');
 assert.equal(activeObjective().setpiece,'cable/green-line');
 progress[SECTOR].done=[];
}
for(const d of list.filter(d=>!d.critical)){assert.equal(spGoalForRoute('setpiece/'+d.id).setpiece,d.id);assert.equal(spRouteOk('setpiece/'+d.id),true)}

// ---- The player plays: an autoplayer that works through every step kind -------------------------------------------------
const killAll=rs=>{for(const m of rs.mobs)m.hp=0;};
function autoplay(def,limit=400){
 const log=[];
 let guard=0;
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


for(const seed of [7241,1,42,31337,99,15])for(const def of list){
 fresh(seed);brief(SECTOR);
 const roster=enemies.length,xp0=xp,pearls0=pearls,inv0={...inventory};
 const log=autoplay(def);
 const skipped=def.steps.filter(st=>st.kind==='tunnel'&&!spTunnelPlan(spSite(def),st.reach??380)).length;
 if(skipped)console.log('  seed '+seed+': '+def.id+' skips its tunnel step (no network within reach)');
 assert.equal(def.steps.length-skipped,log.length,def.id+' visited every step in order: '+log.join(','));
 assert.equal(enemies.length,roster,def.id+' leaves no set-piece enemies behind');
 assert.ok(xp>xp0);assert.ok(pearls>=pearls0+(def.reward.pearls||0));
 for(const [kind,n] of Object.entries(def.reward.items||{}))assert.ok(inventory[kind]>=inv0[kind]+n,def.id+' pays '+kind);
 assert.ok(oceanHistory.has('sp/'+def.id+'/done'));
 assert.equal(spCount(),spDefs.filter(d=>d.sector<SECTOR).length+1,'only this piece is newly done');
}

// ---- Critical piece releases the seal ----------------------------------------------------------------------------------------
{
 fresh(7241);brief(SECTOR);progress[SECTOR].done=[0,1,2].slice(0,chapters[SECTOR].tasks.length);
 assert.equal(spCriticalPending(SECTOR).length,2);
 for(const d of list.filter(d=>!d.critical))assert.ok(!spCriticalPending(SECTOR).includes(d));
 autoplay(crit);
 assert.equal(spCriticalPending(SECTOR).length,1,'one required piece is still open after the first');
 autoplay(crits[1]);
 assert.equal(spCriticalPending(SECTOR).length,0,'finishing both critical pieces releases the seal');
}

// ---- Dying restarts the step but keeps progress; save round trip ----------------------------------------------------------------
{
 fresh(7241);brief(SECTOR);
 put(spSite(crit));tick(3);put(sp.run.get(crit.id).at);tick(60);
 assert.equal(spStepIndex(crit),1);
 spPlayerDown();tick(2);
 assert.equal(spStepIndex(crit),1,'finished steps stay after dying');
 assert.equal(sp.run.get(crit.id).k,1,'the step restarts from its beginning');
 const opt=list.find(d=>!d.critical);
 oceanHistory.add('sp/'+opt.id+'/go');route='setpiece/'+opt.id;
 const saved=JSON.parse(JSON.stringify(saveCampaign()));
 assert.ok(saved.oceanHistory.includes('sp/'+crit.id+'/s0'));
 assert.equal(saved.route,'setpiece/'+opt.id);
 reset();overlay('menu');assert.equal(spStepIndex(crit),0);
 loadCampaign(saved);
 assert.equal(spStepIndex(crit),1,'step progress restored');
 assert.equal(route,'setpiece/'+opt.id);
 reset();overlay('play');fresh(7241);brief(SECTOR);autoplay(crit);
 const done=JSON.parse(JSON.stringify(saveCampaign()));
 reset();loadCampaign(done);
 assert.ok(spDone(crit),'completion persists');
}

// ---- Drawing and chart hooks do not throw -----------------------------------------------------------------------------------------
{
 const g=new Proxy(function(){},{get:(t,k)=>k==='canvas'?{width:300,height:300}:(...a)=>g,set:()=>true,apply:()=>g});
 for(const d of list){fresh(7241);brief(SECTOR);put(spSite(d));tick(3);if(!sp.run.get(d.id))tick(1);spDraw();spChart(g);assert.equal(typeof spPrompt(),'string')}
}
})()`,sandbox);
console.log('Passed Cable Yard set pieces: registry, localisation, sites, flow, save round trip and playthroughs');
