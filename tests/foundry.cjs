const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
shieldTuning.base=0; // this suite counts hearts: the shield has its own suite (shield.cjs)
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
assert.deepEqual(forge.stock,[2,0,0]);assert(fitItem(0,true));assert.equal(powerFactor(),1.1);
assert(!fitItem(0,true));assert(!fitItem(1,false));
for(const [e,i] of [[enemies[0],0],[{...enemies[1],rank:10},1],[bossFor(chapters[0]),2]]){
 const prev=forge.stock[i];dropBounty(e);const d=loot.at(-1);
 assert.equal(d.ore,i);moteCollect(d,i!==1);moteCollect(d,true);assert.equal(forge.stock[i],prev+1);
}
forge.stock=[100,100,100];
for(let i=0;i<6;i++){
 while(forge.levels[i]<3)assert(fitItem(i,true));
 assert(!fitItem(i,true));assert.equal(gear(i),3);assert.equal(gear(i^1),0);
}
assert.equal(moteRange(),23);assert(spend(20));assert(Math.abs(stamina-84.2)<.01);
const snap=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(snap);
assert.deepEqual(forge,snap.rpg.forge);delete snap.rpg.forge;loadCampaign(snap);
assert.deepEqual(forge.stock,[2,0,0]);restoreForge({stock:[-5,0,Infinity],worn:[2,3,4],levels:[8,2,2,0,0]});
assert.deepEqual(forge.worn,[-1,-1,-1]);assert.deepEqual(forge.stock,[0,0,0]);
reset();
const sites=[];
for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
 const t=oceanChunk(i,j).dive;
 if(!t)continue;
 assert.deepEqual(t,oceanChunk(i,j).dive);sites[t.h]??=t;
}
for(let h=0;h<3;h++){
 const t=sites[h];assert(t);Object.assign(p,t.points[0]);streamOcean();
 tickDive(.01);assert.equal(fieldRun.t.id,t.id);tickDive(24);assert.equal(fieldRun,null);tickDive(.01);
 const old=xp;
 if(h===1){pingWait=0;pingOcean();advanceEcho(.04)}
 else if(h===0){for(let i=1;i<=2;i++){Object.assign(p,t.points[i]);tickDive(.016)}}
 else for(let i=0;i<230&&fieldRun;i++)tickDive(1/60);
 assert(oceanHistory.has(t.id),t.name);assert(xp>=old+25);
 const before=xp;finishDive(t);assert.equal(xp,before);
}
assert.deepEqual(forge.stock,[11,3,3]);
const diveSave=JSON.parse(JSON.stringify(saveCampaign(true)));loadCampaign(diveSave);
for(const t of sites)assert(oceanHistory.has(t.id));
for(const c of chapters){
 reset();chapter=c.index;const boss=bossFor(c);boss.hp=boss.maxHp*.25;
 Object.assign(p,{x:0,y:2,z:c.bossZ-2});surgeWait=0;advanceSurge(.01);
 assert(surge.zones.length);assert.equal(surge.zones.some(v=>insideFinal(v,p)),chapter!==3);
 const hp=health;
 if(chapter===1)p.x=4;else if(chapter!==3)p.y=8;
 for(let i=0;i<160;i++)advanceSurge(1/60);
 assert.equal(health,hp);assert(boss.openTime>0);assert(!surge);
 p.x=0;p.y=2;surgeWait=0;advanceSurge(.01);
 if(chapter===3)p.x=4;
 for(let i=0;i<160;i++)advanceSurge(1/60);
 assert.equal(health,hp-1);
}
// Equipped gear is drawn on Sola, and more of it at higher levels; nothing is drawn unworn or in the Lost Choir.
{
 reset();let n=0;const real=[mesh,branch,polygon];
 mesh=branch=polygon=()=>{n++};
 const at=(a,b,c)=>[p.x+a,p.y+b,p.z+c],count=()=>{n=0;drawForgeGear(at,0);return n};
 forge.worn=[-1,-1,-1];assert.equal(count(),0,'nothing drawn when nothing is worn');
 for(let id=0;id<6;id++){
  forge.worn=[-1,-1,-1];forge.worn[id>>1]=id;
  forge.levels=[0,0,0,0,0,0];forge.levels[id]=1;const low=count();
  forge.levels[id]=3;const high=count();
  assert(low>0,'item '+id+' is visible');assert(high>low||id===5||id===4,'item '+id+' grows with level (lenses change colour instead)');
  choir=true;assert.equal(count(),0,'no forge gear in the Lost Choir');choir=false;
 }
 [mesh,branch,polygon]=real;
}
console.log("Passed forge, salvage, legacy restore, deterministic dives, payouts, five final attacks, escapes and visible gear");
`,sandbox);
