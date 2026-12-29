const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
assert.deepEqual(legacy.rep,[0,0,0]);assert.equal(legacy.pledge,-1);assert(!pledge(0));
addRep(0,6);assert.equal(repRank(0),2);assert(pledge(0));assert(accord(0));
forge.stock=[1,0,0];assert(fitItem(0,true),'Union pledge reduces common brass by one');
assert.equal(forge.stock[0],0);
addRep(1,14);assert.equal(repTitle(1),'Allied');addRep(1,99);assert.equal(legacy.rep[1],24);
addRep(1,-99);assert.equal(legacy.rep[1],-12);assert.equal(repTitle(1),'Distrusted');
addRep(2,6);assert(pledge(2));const calm=assignRole({x:0,y:2,z:5,homeX:0,homeY:2,homeZ:5,hp:7,maxHp:7,angle:0,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:0,escapeTime:0},7,4);
assert.equal(wildTurn(calm,.016,5,0,0,-5),false);hit(calm,1,0,1);calm.flash=0;assert(calm.provoked);assert(wildTurn(calm,.016,5,0,0,-5));
const factionSave=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(factionSave);
assert.equal(legacy.pledge,-1);assert.equal(legacy.rep[2],5,'attacking a Choir whale has consequences');
assert(!accord(2),'pledge releases below trusted reputation');
assert(!startExpedition(0),'endgame remains locked before the ledger');showAccords();assert(book.innerHTML.includes('Abyssal expeditions unlock')); 
progress.at(-1).over=true;showExpeditions();assert(book.innerHTML.includes('Far Current'));Object.assign(p,{x:220,y:30,z:210});
const kindsSeen=[];
for(let kind=0;kind<4;kind++){
 assert(startExpedition(kind));const run=legacy.active;kindsSeen.push(run.seed);
 assert(run.points.length>=5&&run.points.some(t=>Math.abs(t.y-run.points[0].y)>.5));
 const serial=run.seed,copy=JSON.parse(JSON.stringify(run));legacy.active=null;legacy.serial--;
 assert.equal(buildExpedition(kind).seed,serial,'route seed is stable for its serial');
 legacy.active=copy;setExpeditionTarget();
 while(legacy.active){
  const at=legacy.active.points[legacy.active.stage];Object.assign(p,at);
  if(kind===3){ // Mote Relay: the mark does not count while Mote lags behind
   Object.assign(buddy,{x:at.x+40,y:at.y,z:at.z});const stage=legacy.active.stage;tickExpedition(.016);
   assert.equal(legacy.active.stage,stage,'Mote Relay waits for Mote');assert(expeditionPrompt().includes('Wait for Mote'));
   Object.assign(buddy,{x:at.x+2,y:at.y,z:at.z});
  }
  if(kind===1){tickExpedition(.016);expeditionPing()}else tickExpedition(.016);
 }
 assert.equal(legacy.clears,kind+1);assert(legacy.bests[kind+'/'+run.tier]>0);
}
assert.equal(new Set(kindsSeen).size,4);assert.equal(expeditionAir(),1);
assert(startExpedition(2));assert.equal(expeditionAir(),.7);
const activeSave=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(activeSave);
assert(legacy.active&&legacy.active.kind===2);assert(echoFix.name.startsWith('Expedition ·')); legacy.active.left=.01;tickExpedition(.02);assert(!legacy.active);
assert.equal(legacy.clears,4);assert.equal(Math.min(10,1+Math.floor(legacy.clears/3)),2);
const safe=legacySave();safe.active={kind:99,points:[]};restoreLegacy(safe);assert(!legacy.active);
restoreLegacy({rep:[Infinity,6,6],pledge:9,clears:-2,bests:{bad:-1}});assert.deepEqual(legacy.rep,[0,6,6]);assert.equal(legacy.pledge,-1);
console.log('Passed reputation tiers, pledges, mechanical consequences, stable 3D endgame routes, records, timeout and restore');
`,sandbox);
