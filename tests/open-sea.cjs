const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
function visit104(n){Object.assign(p,{x:n.x,y:n.y,z:n.z});streamOcean();updateObjective()}
preferences.range=180;
for(const seed of [1,42,7241,2123456789,1234,675,9001,553355,66,902]){
 worldSeed=seed;generateDistrict();reset();overlay('play');resize();
 for(const n of [...missionSites,...npcSites,...crossingSteps.flat()]){
  visit104(n);
  assert(!blocked(n.x,n.z,.52,n.y),'Inaccessible: '+seed+' '+JSON.stringify(n)+' floor '+bottomAt(n.x,n.z));
  if(n.offstation)for(let y=n.y+1;y<100;y+=2)assert(!blocked(n.x,n.z,.52,y),'Ascent blocked: '+seed+' '+JSON.stringify(n));
 }
}
reset();overlay('play');gateOpen=ward=metNera=metOllo=breaker=true;visit104(exit);interact();
for(const c of chapters){
 const i=c.index;
 assert.equal(chapter,i);
 const last=i?chapters[i-1].seal:exit;
 assert(near(last,.01));assert.equal(returnPoint(),last);
 loadCampaign(JSON.parse(JSON.stringify(saveCampaign())));assert(near(last,.01));
 assert(moteDist(p,c.briefing)>60);
 visit104(c.briefing);assert.equal(target(),'briefing');interact();assert(progress[i].briefed);
 assert(moteDist(c.briefing,c.rescue)>60);
 surveyMode=2;surveyVisible=true;drawSurvey();surveyVisible=false;
 route='repair/2';loadCampaign(JSON.parse(JSON.stringify(saveCampaign())));
 assert.equal(route,'repair/2');assert.equal(objective.id,2);
 for(const t of c.tasks){
  assert(moteDist(c.briefing,t)>65);
  visit104(t);assert.equal(target(),'task'+t.id);
  if(t.power==='use')interact();else activateHardware(t.power);
  assert(progress[i].done.includes(t.id));
 }
 bossFor(c).hp=0;visit104(c.seal);assert.equal(target(),'seal');interact();assert(progress[i].over);
}
assert(storyFinished());
reset();overlay('play');visit104({x:0,y:50,z:0});viewYaw=manualYaw=Math.PI;keys.add('KeyW');
for(let i=0;i<60;i++)update(1/60);
keys.clear();assert(p.z< -7);
objective={x:55,y:82,z:p.z};faceCourse();assert(Math.abs(manualYaw-Math.PI/2)<.01&&manualPitch<0);
console.log('Passed 10 seeded charts, free ascent, all repairs, sector handoffs, checkpoint reloads and reverse helm');
`,sandbox);
