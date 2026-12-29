// Set pieces of sector 4, Freight Transit (chapter index 3): registry, German text, sites on many seeds, currents under the
// run step, a simulated player per piece, and the save round trip. Run with node tests/setpieces-s4.cjs.
// The generic framework checks live in tests/setpieces.cjs; this file pins what is specific to the Freight Transit pieces.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`(()=>{
const SECTOR=3,IDS=['freight/live-manifest','freight/deep-highway','freight/siding-line','freight/departure-gate'];
const seeds=[7241,1,42,31337,99,555,2024,4096,9001,15,16,17];
const tick=(n=1,dt=.1)=>{for(let i=0;i<n;i++){time+=dt;spTick(dt)}};
const put=q=>{Object.assign(p,{x:q.x,y:q.y,z:q.z,vx:0,vy:0,vz:0});swimSpeed=0};
const fresh=seed=>{worldSeed=seed;generateDistrict();reset();overlay('play');resize();spPrimeAll()};
const brief=n=>{chapter=n;for(let i=0;i<=n;i++)progress[i].briefed=true};

// ---- Registry ---------------------------------------------------------------------------------------------------
worldSeed=7241;generateDistrict();reset();overlay('play');
assert.equal(spRejected.length,0,'rejected set pieces: '+JSON.stringify(spRejected));
const mine=spOf(SECTOR);
assert.deepEqual(mine.map(d=>d.id),IDS,'Freight Transit carries exactly its four pieces, in registration order');
assert.deepEqual(mine.filter(d=>d.critical).map(d=>d.id),[IDS[0],IDS[3]],'two critical pieces, the gate chained after the manifest');
assert.equal(spDef(IDS[3]).requires.after,IDS[0]);
for(const d of mine){
 {const copy=JSON.parse(JSON.stringify(d));copy.id='test/'+d.id.split('/')[1];assert.deepEqual(spValidate(copy),[],d.id+' validates')}
 assert.ok(d.id.startsWith('freight/'),d.id+' uses the freight/ prefix');
 assert.ok(d.steps.length>=3&&d.steps.length<=7,d.id+' has 3 to 7 steps');
 assert.ok(d.reward.xp<=(d.steps.length>4?130:100)&&d.reward.pearls<=10,d.id+' stays near the existing rewards');
 assert.ok(d.story.brief[0].length>=180&&d.story.brief[0].length<=300,d.id+' brief length '+d.story.brief[0].length);
 assert.ok(d.steps.every(s=>!/boss/.test(JSON.stringify(s.role||''))),'no boss flag roles');
}
const kinds=new Set(mine.flatMap(d=>d.steps.map(s=>s.kind)));
assert.ok(kinds.size>=5,'at least five different step kinds: '+[...kinds]);
assert.ok(kinds.has('run'),'one step rides the deep highway current');
assert.ok(kinds.has('tunnel'),'one step uses the transit siding');

// ---- German text ---------------------------------------------------------------------------------------------------
{
 const pairs=[];
 const visit=(v,where)=>{
  if(/\\.(guards|roles|adds|watchers|alarm)$/.test(where))return;
  if(spIsPair(v))pairs.push([v,where]);
  else if(Array.isArray(v))v.forEach((x,i)=>visit(x,where+'['+i+']'));
  else if(v&&typeof v==='object')for(const [k,x] of Object.entries(v))visit(x,where+'.'+k);
 };
 for(const d of mine){visit(d.title,d.id+'.title');visit(d.story,d.id+'.story');d.steps.forEach((s,k)=>visit(s,d.id+'.step'+k))}
 assert.ok(pairs.length>=40,'plenty of localised text: '+pairs.length);
 preferences.language='de';
 for(const [[en,de],where] of pairs){
  assert.notEqual(en,de,where+' German differs from English');
  assert.ok(!/ \\.|\\.\\.\\.$/.test(de),where+' ends cleanly');
  assert.equal(localize(de),de,where+' survives localize(): '+de);
  assert.ok(!/\\b(the|and|you|your|of|to)\\b/i.test(de),where+' has no English words left: '+de);
 }
 assert.ok(mine.some(d=>/„[^“]+“/.test(d.story.brief[1])),'the German brief speaks in „…“');
 assert.ok(/^Mara: „/.test(mine[0].story.brief[1]),'Mara speaks the critical brief in German quotes');
 assert.ok(/^Mara: “/.test(mine[0].story.brief[0]),'and in English quotes');
 assert.equal(spT(mine[0].title),'Die lebende Frachtliste');
 preferences.language='en';
 assert.equal(spT(mine[0].title),'The Live Manifest');
}

// ---- Sites on many seeds: clear of missions, cities, rock; no overlap; currents and tunnels near their steps ------
let currentHits=0,tunnelSeeds=0;
for(const seed of seeds){
 worldSeed=seed;generateDistrict();reset();overlay('play');spPrimeAll();
 const placed=[];
 for(const d of mine){
  const s=spSite(d);
  assert.ok(s,'seed '+seed+': '+d.id+' found a site '+JSON.stringify(spExplain(d).why));
  assert.ok(Math.abs(s.x)<=262&&offshore(s.x,s.z)>=s.r,'seed '+seed+' '+d.id+' stays on the chart, inside the district');
  assert.ok(s.y<seaLevel-6&&s.y>bottomAt(s.x,s.z),'seed '+seed+' '+d.id+' floats in open water');
  assert.ok(!blocked(s.x,s.z,.5,s.y)&&!spBad(s.x,s.y,s.z,.9),'seed '+seed+' '+d.id+' is not inside a solid');
  for(const t of missionSites)assert.ok(Math.hypot(t.x-s.x,t.z-s.z)>=19,'seed '+seed+' '+d.id+' keeps clear of mission sites');
  for(const o of placed)assert.ok(Math.hypot(o.x-s.x,o.z-s.z)>=s.r+o.r,'seed '+seed+' '+d.id+' does not overlap '+o.id);
  placed.push({x:s.x,z:s.z,r:s.r,id:d.id});
  assert.ok(s.drift<=160||s.pass>=0,'drift is finite');
  for(const q of spWaypoints(d)){
   assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.z),d.id+' waypoint finite');
   assert.ok(q.y>bottomAt(q.x,q.z)&&q.y<seaLevel,'seed '+seed+' '+d.id+' waypoint in the water column');
   assert.ok(!spSolidHit(q.x,q.y,q.z,.5),'seed '+seed+' '+d.id+' waypoint not inside rock');
  }
 }
 // the deep highway has a current under its gates on most seeds
 const hw=spDef('freight/deep-highway'),gates=spCourse(hw,hw.steps.find(s=>s.kind==='run'));
 assert.equal(gates.length,6);
 for(let i=1;i<gates.length;i++)assert.ok(Math.hypot(gates[i].x-gates[i-1].x,gates[i].z-gates[i-1].z)<40,'gates are a swimmable distance apart');
 const cu={x:0,y:0,z:0,speed:0};let fast=0;
 for(const g of gates){currentAt(g.x,g.y,g.z,cu);if(Math.hypot(cu.x,cu.y,cu.z)>.15)fast++}
 if(fast>=3)currentHits++;
 if(spTunnelPlan(spSite(spDef('freight/siding-line')),500))tunnelSeeds++;
}
assert.ok(currentHits>=1,'the run course meets a real current on at least one seed ('+currentHits+'/'+seeds.length+')');
console.log('  current under the highway gates on '+currentHits+'/'+seeds.length+' seeds, siding tunnel in reach on '+tunnelSeeds+'/'+seeds.length);

// ---- The player plays each piece end to end ---------------------------------------------------------------------------
const killAll=rs=>{for(const m of rs.mobs)m.hp=0;};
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
  assert.ok(g&&Number.isFinite(g.x)&&Number.isFinite(g.y)&&Number.isFinite(g.z)&&typeof g.label==='string'&&g.label.length>0,def.id+' step '+k+' has a goal');
  if(kind==='investigate'){
   put(rs.at);
   if(s.hold>0)tick(Math.ceil(s.hold/.1)+5);else{tick(1);assert.equal(spTarget(),'sp/'+def.id);assert.match(spPrompt(),/^E · /);interact()}
  }else if(kind==='wave'){
   put(rs.at);tick(2);
   for(let i=0;i<60&&sp.run.get(def.id)===rs;i++){killAll(rs);tick(3)}
  }else if(kind==='hold'){
   put(rs.at);
   for(let i=0;i<Math.ceil(s.seconds/.5)+40&&sp.run.get(def.id)===rs;i++){tick(5);killAll(rs)}
  }else if(kind==='escort'){
   put(rs.at);tick(3);
   assert.equal(rs.data.state,'following');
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
   health=Math.max(health,2);spHurt();assert.equal(sp.carry,null);assert.equal(rs.data.state,2);
   put(rs.data.drop);tick(1);assert.equal(spTarget(),'sp/'+def.id);interact();assert.ok(sp.carry);
   killAll(rs);put(rs.to);tick(2);
  }else if(kind==='miniboss'){
   put(rs.at);tick(2);assert.ok(rs.data.boss&&rs.data.boss.elite2);assert.ok(!rs.data.boss.boss);
   for(let i=0;i<30&&sp.run.get(def.id)===rs;i++){killAll(rs);tick(3)}
  }else assert.fail('unhandled kind '+kind);
 }
 assert.ok(spDone(def),def.id+' finishes: '+log.join(','));
 return log;
}
for(const seed of [7241,1,42,31337])for(const def of mine){
 fresh(seed);brief(SECTOR);
 if(def.requires.after)oceanHistory.add('sp/'+def.requires.after+'/done');   // chained piece: its predecessor is finished
 const roster=enemies.length,xp0=xp,pearls0=pearls,inv0={...inventory};
 const log=autoplay(def);
 const skipped=def.steps.filter(st=>st.kind==='tunnel'&&!spTunnelPlan(spSite(def),st.reach??380)).length;
 if(skipped)console.log('  seed '+seed+': '+def.id+' skips its tunnel step (no network within reach)');
 assert.equal(def.steps.length-skipped,log.length,def.id+' visited every step in order: '+log.join(','));
 assert.equal(enemies.length,roster,def.id+' leaves no set-piece enemies behind');
 assert.ok(xp>xp0,'reward xp');
 assert.ok(pearls>=pearls0+def.reward.pearls,def.id+' pays pearls');
 for(const [kind,n] of Object.entries(def.reward.items||{}))assert.ok(inventory[kind]>=inv0[kind]+n,def.id+' pays '+kind);
 assert.ok(oceanHistory.has('sp/'+def.id+'/done'));
 assert.ok(![...oceanHistory].some(k=>k.startsWith('sp/'+def.id+'/m')),'transient mob ids are pruned');
 assert.equal(spCount(),def.requires.after?2:1);
}

// ---- Objective flow: repairs, then the critical piece, then the seal ---------------------------------------------------
{
 fresh(7241);brief(SECTOR);
 const c=chapters[SECTOR];
 assert.equal(spAvailable(spDef(IDS[0])),true);
 assert.equal(spCriticalPending(SECTOR).length,1);
 assert.equal(spCriticalGoal(c),null,'repairs come first');
 progress[SECTOR].done=c.tasks.map((_,i)=>i);
 assert.equal(spCriticalGoal(c).setpiece,IDS[0],'then the critical piece');
 assert.equal(activeObjective().setpiece,IDS[0]);
 assert.equal(spAvailable(spDef('freight/deep-highway')),true);
 for(const id of IDS.slice(1,3))assert.equal(spGoalForRoute('setpiece/'+id).setpiece,id,'optional pieces are routes');
 for(const id of [IDS[0],IDS[3]])assert.equal(spGoalForRoute('setpiece/'+id),null,'critical pieces are never routes');
 assert.equal(spAvailable(spDef(IDS[3])),false,'the departure gate waits for the manifest');
 autoplay(spDef(IDS[0]));
 assert.equal(spCriticalPending(SECTOR).length,1,'the seal stays shut: the departure gate is next');
 assert.equal(spCriticalGoal(c).setpiece,IDS[3],'the gate becomes the objective');
 autoplay(spDef(IDS[3]));
 assert.equal(spCriticalPending(SECTOR).length,0,'the seal is released');
}

// ---- Save round trip ---------------------------------------------------------------------------------------------------
{
 fresh(7241);brief(SECTOR);
 const def=spDef(IDS[0]);
 put(spSite(def));tick(3);put(sp.run.get(def.id).at);tick(2);interact();tick(1);
 assert.equal(spStepIndex(def),1,'first step done');
 const opt=spDef(IDS[1]);oceanHistory.add('sp/'+opt.id+'/go');route='setpiece/'+opt.id;
 const saved=JSON.parse(JSON.stringify(saveCampaign()));
 assert.ok(saved.oceanHistory.includes('sp/'+def.id+'/s0'));
 assert.equal(saved.route,'setpiece/'+opt.id);
 reset();overlay('menu');assert.equal(spStepIndex(def),0);
 loadCampaign(saved);
 assert.equal(spStepIndex(def),1,'step progress is restored');
 assert.equal(route,'setpiece/'+opt.id,'the route survives loading');
 tick(2);assert.equal(sp.run.get(def.id)?.k,1,'the piece resumes at its saved step');
 reset();overlay('play');fresh(7241);brief(SECTOR);autoplay(def);
 const done=JSON.parse(JSON.stringify(saveCampaign()));
 reset();loadCampaign(done);
 assert.ok(spDone(def),'completion persists');
}

// ---- Set piece foes are additive: the open-water roster is untouched ---------------------------------------------------------
{
 fresh(7241);brief(SECTOR);
 const def=spDef(IDS[1]);
 put(spSite(def));tick(3);
 let rs=sp.run.get(def.id);put(rs.at);tick(60);          // listen to the hull
 tick(1);rs=sp.run.get(def.id);assert.equal(rs.step.kind,'run');
 for(const q of rs.gates){put(q);tick(1)}                 // ride the highway
 tick(1);rs=sp.run.get(def.id);
 assert.equal(rs.step.kind,'salvage');
 put(rs.from);tick(2);interact();
 const mobs=[...rs.mobs];assert.equal(mobs.length,3);
 const base=enemiesAt.length;
 streamOcean();
 for(const m of mobs)assert.ok(enemies.includes(m),'foes survive a stream rebuild');
 assert.equal(enemies.slice(0,base).some(e=>e.spOwner),false,'the authored roster is never touched');
 for(const d of mine)for(const m of (sp.run.get(d.id)?.mobs||[]))assert.ok(!m.boss,'no set-piece foe claims the boss flag');
}
})()`,sandbox);
console.log('Passed Freight Transit set pieces: registry, localisation, sites, playthroughs, flow, save round trip');
