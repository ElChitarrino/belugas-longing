const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
shieldTuning.base=0;
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
assert.equal(enemies[0].role.name,"Reef octopus");assert.equal(enemies[0].hp,2);
pingOcean();for(let frame=0;frame<100;frame++)advanceEcho(1/60);
assert(oceanHistory.has("scan/18"));assert(oceanHistory.has("scan/12"));assert(level()>=2);reset();
assert.equal(new Set(fauna.map(f=>f.name)).size,fauna.length);assert(fauna.length>=42,'30 campaign roles plus the biome fauna');
const ids=new Set();
for(const c of chapters)for(const t of c.tasks){
 const k=oceanChunk(Math.floor(t.x/chunkSize),Math.floor(t.z/chunkSize));
 for(const e of k.pack.filter(e=>e.oceanId.startsWith('watch/')))ids.add(e.role.id);
}
assert.equal(ids.size,30);
Object.assign(p,{x:0,y:40,z:0});streamOcean();
for(const r of fauna){
 const d=r.range-.3;
 const e=assignRole({x:0,y:40,z:d,homeX:0,homeY:40,homeZ:d,angle:Math.PI,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:0,sector:-1,oceanId:'watch/test'},r.id,7);
 enemies.splice(enemiesAt.length);enemies.push(e);cutterRounds=[];depthCharges=[];
 Object.assign(p,{x:0,y:40,z:0,vx:0,vy:0,vz:0});health=vitality;hurt=0;stamina=100;
 const prev=xp;scanFoe(e);scanFoe(e);assert.equal(xp-prev,15);
 assert(wildTurn(e,.016,d,0,0,-d));assert.equal(e.wind,r.wind);assert.equal(windDuration(e),r.wind);
 e.wind=.001;update(1/60);
 assert(!e.wind&&e.cool>0,r.name);
 if(isRush(r.action))assert(e.lunge>0);
 else if(r.action==='mine'){assert.equal(depthCharges.length,1);tickMines(2);assert.equal(depthCharges.length,0)}
 else if(r.action==='fan')assert.equal(cutterRounds.length,3);
 else if(['repair','call','bolt'].includes(r.action))assert.equal(cutterRounds.length,1);
 else assert.equal(health,vitality-strikeDamage(e),r.name);
 assert([p.x,p.y,p.z,e.x,e.y,e.z].every(Number.isFinite));
}
reset();xp=546;assert.equal(level(),10);assert.equal(skillPoints(),9);
assert(!learn('stand'));assert(learn('pressure'));assert(!learn('mark'));assert(learn('pressure'));assert(learn('shell'));
xp=levelThresholds.at(-1);assert.equal(level(),40);
for(const s of skillTree)for(let k=0;k<3;k++)learn(s.key);
assert.equal(perk('stand'),3);assert.equal(perk('counter'),3);assert.equal(perk('bond'),3,'level 40 now pays the whole tree');assert.equal(skillPoints(),0);
const snap=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(snap);
assert.equal(skillPoints(),0);assert.deepEqual(paths,snap.rpg.paths);
restorePaths({stand:3,beacon:-4,slip:4,tempo:2});assert.equal(pathSpent(),3);
reset();restoreMote({finds:4,focus:3});assert.equal(training.focus,0);
restoreMote({finds:5,focus:1});assert.equal(moteRange(),20);
beginTrial();for(let i=0;i<4501;i++)sampleTrial(.02);
assert(!trialRun);assert(trialReport.includes('50.0 FPS'));
console.log('Passed 30 sentries, '+fauna.length+' attack cycles, first scans, 40 levels, skill tree gates, bond, path reload and 90s synthetic frame sample');
`,sandbox);
