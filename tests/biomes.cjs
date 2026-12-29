'use strict';
// Underwater biomes and their fauna (dist/src/biomes.js, dist/src/biomefauna.js): the biome field, the
// stream-time re-skin (count/rank/elite preserved, deterministic, idempotent), the new roles and their
// behaviour (sea turtles, hammerhead, bull shark, giant octopus, deep sperm whale, giant kraken), lairs,
// rewards, drawing and German text. The ocean generator itself must stay untouched (tests/ocean-gen.cjs).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// ---------- 0. wiring ----------
{
 const html=read('index.html'),sw=read('sw.js'),biomes=read('src/biomes.js'),fauna=read('src/biomefauna.js');
 assert(html.indexOf('src/biomes.js')>html.indexOf('src/ocean.js')&&html.indexOf('src/biomes.js')>html.indexOf('src/fauna.js'),'biomes.js loads after ocean.js and fauna.js');
 assert(html.indexOf('src/biomefauna.js')>html.indexOf('src/biomes.js'),'biomefauna.js follows biomes.js');
 assert(/'src\/biomes\.js'/.test(sw)&&/'src\/biomefauna\.js'/.test(sw),'both files are precached');
 const code=(biomes+fauna).replace(/^\s*\/\/.*$/gm,'');
 assert(!/\broll\(/.test(code),'the biome layer never draws from the chunk generator stream');
 assert(!/oceanChunk\(/.test(code),'the biome layer never calls the chunk generator');
 assert(/biomeStream\(oceanChunks\)/.test(read('src/world.js')),'streamOcean runs the biome layer after promoteElites');
 assert(read('src/world.js').indexOf('promoteElites(c)')<read('src/world.js').indexOf('biomeStream(oceanChunks)'),'re-skin runs after elite promotion');
 assert(/biomeLabel/.test(read('src/ocean.js')),'the zone label appends the biome');
}

vm.runInContext(`(function(){
const polys=[];let calls=0;
const mockRenderer={face(v){calls++;polys.push(v)},sphere(){calls++;return true},tube(){calls++;return true},actor(){},sprat(){}};
function rest(){health=vitality;stamina=100;hurt=0;dodge=0;if(typeof shieldValue!=='undefined'){shieldFill=false;shieldValue=0;shieldQuiet=1e9;shieldOffline=0}}
function fresh(seed){worldSeed=seed;generateDistrict();reset();overlay('play');resize();preferences.range=3000;preferences.language='en';preferences.difficulty='medium';oceanHistory.clear();rest()}
function find(biome,minDist=700,seed){
 for(let r=minDist;r<3600;r+=64)for(let a=0;a<6.28;a+=.1){const x=Math.round(Math.cos(a)*r),z=Math.round(Math.sin(a)*r);
  if(biomeAt(x,z)===biome&&biomeAt(x+64,z)===biome&&biomeAt(x,z+64)===biome&&biomeAt(x-64,z)===biome&&biomeAt(x,z-64)===biome)return [x,z];}
 throw new Error('no '+biome+' for seed '+seed);
}
const seeds=[1,42,7241,675];

// ---------- 1. biome field ----------
fresh(7241);
assert.deepEqual(biomeIds,['mixed','turtle','kelp','shark','trench']);
for(const seed of seeds){
 fresh(seed);
 const counts={};let same=0,total=0;
 for(let x=-1600;x<=1600;x+=32)for(let z=-1600;z<=1600;z+=32){const b=biomeAt(x,z);assert(biomeIds.includes(b));counts[b]=(counts[b]||0)+1}
 for(let x=-1200;x<1200;x+=16)for(let z=-1200;z<1200;z+=16){const b=biomeAt(x,z);if(biomeAt(x+16,z)===b)same++;if(biomeAt(x,z+16)===b)same++;total+=2}
 const n=Object.values(counts).reduce((a,b)=>a+b,0);
 for(const id of biomeIds)assert(counts[id]/n>.05,'seed '+seed+' biome '+id+' share '+(counts[id]/n).toFixed(3));
 assert(counts.mixed/n<.5,'themed biomes cover most of the open sea');
 assert(same/total>.9,'regions are contiguous: '+(same/total).toFixed(3));
 // Deterministic: the cache never changes an answer.
 const sample=[];for(let i=0;i<200;i++)sample.push(biomeAt(i*37-3000,i*53-2000));
 biomeCache=new Map();biomeCells=new Map();
 for(let i=0;i<200;i++)assert.equal(biomeAt(i*37-3000,i*53-2000),sample[i]);
 // The story district and the area around the start stay mixed.
 for(const [x,z] of [[0,0],[10,100],[-20,300],[0,500],[40,60],[60,-30],[80,40]])assert.equal(biomeAt(x,z),'mixed','start area '+x+','+z);
 // Trench only far from the start.
 for(let x=-1600;x<=1600;x+=64)for(let z=-1600;z<=1600;z+=64)if(biomeAt(x,z)==='trench')assert(Math.hypot(x,z)>=300,'trench near the start at '+x+','+z);
}
fresh(7241);const a7241=biomeAt(900,-640);fresh(1);let differs=false;for(let i=0;i<60;i++)if(biomeAt(900+i*70,-640)!==(fresh(7241),biomeAt(900+i*70,-640)))differs=true;
assert(differs,'the biome map depends on the world seed');
// Labels.
fresh(7241);
{
 const [x,z]=find('trench');
 assert(biomeLabel(x,z).includes('Deep trench')&&zoneLabel(x,z).includes('Deep trench'),'HUD zone label carries the biome');
 assert.equal(biomeLabel(0,0),'');
 preferences.language='de';assert(localize(zoneLabel(x,z)).includes('Tiefseegraben'));assert.equal(biomeName('turtle'),'Schildkrötenriff');
 preferences.language='en';assert.equal(biomeName('shark'),'Shark waters');
 for(const id of biomeIds.slice(1)){const b=biomeList.find(v=>v.id===id);preferences.language='de';assert.notEqual(localize(b.name[0]),b.name[0],id+' has a German name');assert.equal(localize(b.name[0]),b.name[1]);preferences.language='en'}
}

// ---------- 2. fauna records ----------
assert.equal(fauna.length,42);
assert.equal(new Set(fauna.map(f=>f.name)).size,fauna.length,'names are unique');
fauna.forEach((r,i)=>assert.equal(r.id,i,'ids are positions'));
{
 const bio=fauna.filter(r=>r.id>=30);
 assert.equal(bio.length,12);
 assert.deepEqual(bio.map(r=>r.name),['Green sea turtle','Hawksbill turtle','Loggerhead turtle','Leatherback turtle','Ancient sea turtle','Great hammerhead','Bull shark','Giant octopus','Kelp mimic octopus','Kraken spawn','Deep sperm whale','Giant kraken']);
 for(const r of bio){
  assert.equal(r.house,houses.indexOf('Biome fauna'));assert(r.house<banners.length);
  assert(r.hp>0&&r.range>1&&r.wind>.3&&r.recovery>1&&r.hint&&r.color&&r.name&&r.action,r.name);
  assert(['shark','octopus','orca','monsterfish'].includes(r.kind),r.name+' kind');
  preferences.language='de';assert.notEqual(localize(r.name),r.name,r.name+' German name');assert.notEqual(localize(r.hint),r.hint,r.name+' German hint');preferences.language='en';
 }
 for(const k of Object.keys(biomeAttacks)){
  const a=biomeAttacks[k];assert.equal(a.id,k);assert(a.biome&&a.name&&a.hint&&a.tell&&a.color&&a.wind>.8&&a.range>4&&a.recovery>1.5);
  preferences.language='de';assert.notEqual(localize(a.name),a.name,k+' name');assert.notEqual(localize(a.hint),a.hint,k+' hint');preferences.language='en';
 }
 assert.equal(Object.keys(attackKinds).length,9,'the shared attack list is unchanged');
 for(const r of fauna)if(roleAlt[r.id])assert(attackKinds[roleAlt[r.id]]);
 assert.equal(altOf({role:fauna.find(r=>r.name==='Deep sperm whale')}).id,'click');
 assert.equal(altOf({role:fauna.find(r=>r.name==='Giant kraken')}).id,'slam');
 assert.equal(altOf({role:fauna[0]})?.id,'combo');
 // Every biome table points at roles that exist.
 for(const [b,t] of Object.entries(biomeFauna)){assert.equal(t.roles.length,6);for(const n of t.roles)assert(fauna.some(r=>r.name===n),b+' '+n)}
 // Same role contract as the 30 campaign roles: a hand-built enemy winds up with the role's own wind and strikes.
 Object.assign(p,{x:0,y:40,z:0});streamOcean();
 for(const r of bio){
  const d=r.range-.3;
  const e=assignRole({x:0,y:40,z:d,homeX:0,homeY:40,homeZ:d,angle:Math.PI,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:0,sector:-1,oceanId:'watch/test'},r.id,7);
  enemies.splice(enemiesAt.length);enemies.push(e);cutterRounds=[];depthCharges=[];
  Object.assign(p,{x:0,y:40,z:0,vx:0,vy:0,vz:0});rest();hurt=0;stamina=100;
  assert(wildTurn(e,.016,d,0,0,-d),r.name);assert.equal(e.wind,r.wind);assert.equal(windDuration(e),r.wind);
  e.wind=.001;update(1/60);
  assert(!e.wind&&e.cool>0,r.name);
  assert([p.x,p.y,p.z,e.x,e.y,e.z].every(Number.isFinite),r.name);
  if(isRush(r.action))assert(e.lunge>0,r.name);
 }
 enemies.splice(enemiesAt.length);
 // The atlas lists every role and its total follows the role list.
 fresh(7241);
 showAtlas(houses.indexOf('Biome fauna'));
 assert(book.innerHTML.includes('Green sea turtle')&&book.innerHTML.includes('Giant kraken')&&book.innerHTML.includes('OF '+fauna.length),'atlas page for the biome house');
 assert(book.innerHTML.includes('Turtle reef'),'atlas record names carry the biome');
}

// ---------- 3. re-skin ----------
for(const seed of seeds){
 fresh(seed);
 let chunks=0,changed=0,kept=0;const roleNames=new Set();
 for(const biome of ['turtle','kelp','shark','trench','mixed']){
  const [bx,bz]=find(biome,500,seed);
  for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){
   const cx=Math.floor(bx/chunkSize)+dx,cz=Math.floor(bz/chunkSize)+dz,tier=Math.min(5,Math.floor(Math.hypot(cx,cz)/4));
   const before=oceanChunk(cx,cz),snap=before.pack.map(e=>({id:e.oceanId,n:e.role?.name,rank:e.rank,elite:e.elite2,x:e.x,z:e.z,hx:e.homeX,hz:e.homeZ,role:e.role?.id,hp:e.hp}));
   const lairs=lairsInChunk(cx,cz).length;
   promoteElites(before);const elites=before.pack.map(e=>!!e.elite2),ranks=before.pack.map(e=>e.rank);
   reskinBiomes(before);
   chunks++;
   // Count, rank, elite flags and positions never change (only lair denizens are added, at the end).
   const base=before.pack.filter(e=>!e.lair);
   assert.equal(base.length,snap.length,'enemy count preserved');
   base.forEach((e,i)=>{
    assert.equal(e.oceanId,snap[i].id);assert.equal(e.rank,ranks[i],'rank preserved');assert.equal(!!e.elite2,elites[i],'elite flag preserved');
    assert.equal(e.x,snap[i].x);assert.equal(e.z,snap[i].z);
    if(String(e.oceanId).startsWith('watch/'))assert.equal(e.role.id,snap[i].role,'sentries are authored');
    if(e.role.id!==snap[i].role){changed++;roleNames.add(e.role.name);assert(e.maxHp>=1&&e.hp===e.maxHp||e.hp<=e.maxHp)} else kept++;
    assert.equal(e.hp,e.maxHp,'full health');
    if(e.biome==='mixed')assert.equal(e.role.id,snap[i].role,'mixed waters keep their roles');
   });
   // Deterministic and idempotent.
   const key=base.map(e=>e.role.id+':'+e.biome+':'+!!e.peaceful+':'+!!e.camo).join();
   reskinBiomes(before);assert.equal(base.map(e=>e.role.id+':'+e.biome+':'+!!e.peaceful+':'+!!e.camo).join(),key,'idempotent');
   const again=oceanChunk(cx,cz);promoteElites(again);reskinBiomes(again);
   assert.equal(again.pack.filter(e=>!e.lair).map(e=>e.role.id+':'+e.biome+':'+!!e.peaceful+':'+!!e.camo).join(),key,'deterministic across regeneration');
   assert.equal(again.pack.length,before.pack.length);
   assert.equal(before.pack.length-base.length,lairs?before.pack.filter(e=>e.lair).length:0);
   // Biome rules.
   for(const e of base){
    if(String(e.oceanId).startsWith('watch/')){assert.equal(e.biome,undefined);continue}
    const b=biomeAt(e.homeX,e.homeZ);assert.equal(e.biome,b);
    if(e.role.id>=30)assert.notEqual(b,'mixed');
    if(e.role.name==='Deep sperm whale')assert(e.rank>=10&&b==='trench','sperm whales are for tougher foes in the trench');
    if(e.role.name==='Giant kraken')assert(false,'a kraken never comes from the re-skin');
    if(b==='turtle'&&e.role.id>=30)assert(e.role.bio==='turtle'&&e.docile!==undefined);
    if(e.peaceful)assert(e.role.bio==='turtle'&&e.role.name!=='Hawksbill turtle');
   }
  }
 }
 assert(changed>20,'seed '+seed+' re-skinned '+changed+' enemies');
 assert(kept>20,'some enemies keep their old role');
 for(const n of ['Green sea turtle','Bull shark','Giant octopus'])assert(roleNames.has(n)||seed!==7241,n+' appears for seed '+seed);
}
// Biome roles stay in their biome.
fresh(7241);
{
 const tally={};
 for(const biome of ['turtle','kelp','shark','trench']){
  const [bx,bz]=find(biome,600,7241);
  for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
   const c=oceanChunk(Math.floor(bx/chunkSize)+dx,Math.floor(bz/chunkSize)+dz);promoteElites(c);reskinBiomes(c);
   for(const e of c.pack)if(e.biome===biome){(tally[biome]??=new Set()).add(e.role.name)}
  }
 }
 for(const n of tally.turtle)assert(/turtle/.test(n)||fauna.find(r=>r.name===n).id<30,'turtle reef: '+n);
 assert([...tally.turtle].filter(n=>/turtle/.test(n)).length>=3,'several turtle species '+[...tally.turtle]);
 assert([...tally.kelp].some(n=>/octopus/.test(n)),'kelp: octopuses');
 assert([...tally.shark].filter(n=>/shark|hammerhead|white/i.test(n)).length>=3,'sharks '+[...tally.shark]);
 assert([...tally.trench].some(n=>/Kraken spawn|Giant squid|Vampire/.test(n)),'trench: deep squid');
 for(const n of tally.shark)assert(!/turtle/.test(n));
}
// No enemy kind disappears: the mixed waters still hold every family.
{
 const kinds=new Set();
 for(const seed of seeds){
  fresh(seed);
  for(let x=-1800;x<=1800;x+=96)for(let z=-1800;z<=1800;z+=96)if(biomeAt(x,z)==='mixed'){
   const c=oceanChunk(Math.floor(x/chunkSize),Math.floor(z/chunkSize));promoteElites(c);reskinBiomes(c);for(const e of c.pack)if(e.biome==='mixed'&&e.role.id<30)kinds.add(e.role.kind);
  }
 }
 for(const k of ['diver','orca','shark','octopus','barracuda','piranha'])assert(kinds.has(k),'mixed waters keep '+k);
}
// Streaming a real position: enemy count is the base count plus lairs only, and difficulty tuning still applies.
{
 fresh(7241);
 const [x,z]=find('shark',700,7241);
 Object.assign(p,{x,z,y:Math.max(30,bottomAt(x,z)+8)});oceanCenter='';oceanChunks.clear();streamOcean();
 const list=enemies.slice(enemiesAt.length);
 let base=0;for(const c of oceanChunks.values()){const raw=oceanChunk(c.cx,c.cz);base+=raw.pack.length;}
 assert(list.length>=base*.98&&list.length<=base+8,'stream keeps the enemy count '+list.length+' vs '+base);
 assert(list.every(e=>e.maxHp>=1&&e.tuneKey),'tuneEnemy ran on every re-skinned enemy');
 const bull=list.find(e=>e.role.name==='Bull shark');assert(bull&&bull.biome==='shark'&&bull.tuneBase!==undefined);
 setDifficulty('hard');assert(bull.maxHp>=bull.tuneBase,'difficulty re-tunes');setDifficulty('medium');
}

// ---------- 4. sea turtles ----------
fresh(7241);
const role=n=>fauna.find(r=>r.name===n);
const mk=(name,rank=8,extra={})=>{
 const r=role(name),e=assignRole({x:0,y:40,z:-6,homeX:0,homeY:40,homeZ:-6,angle:Math.PI,swimHeading:Math.PI,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:1,sector:-1,oceanId:'t/'+name+Math.random(),biome:r.biome,stroke:0,cadence:0},r.id,rank);
 biomeSetup(e,1,1,0);e.y=e.homeY=40;Object.assign(e,extra);
 Object.assign(p,{x:0,y:40,z:0,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1});streamOcean();enemies.splice(enemiesAt.length);enemies.push(e);
 rest();dodge=0;lock=null;
 return e;
};
{
 const t=mk('Loggerhead turtle',8,{peaceful:false});
 assert(t.docile&&t.shell===true&&!t.provoked);
 // Calm: sitting next to Sola for ten seconds never provokes an attack and never counts as a fight.
 t.x=0;t.z=-2.2;rest();
 for(let i=0;i<600;i++){update(1/60);assert.equal(health,vitality,'a calm turtle does not bite');assert(!t.wind&&!(t.lunge>0))}
 assert(!inFight(),'a calm turtle is not a fight');
 // A frontal light hit bounces: no damage, the turtle is provoked and spins its shell.
 t.x=0;t.z=-5;t.y=40;t.swimHeading=t.angle=0;   // faces +z, i.e. towards... the shot comes from -z, so from behind it
 hit(t,1,0,1);   // shot travelling +z hits the turtle's back
 assert(t.hp<t.maxHp,'a hit from behind goes through');
 const t2=mk('Loggerhead turtle',8,{peaceful:false});t2.x=0;t2.z=-5;t2.swimHeading=t2.angle=Math.PI;   // faces -z, towards Sola
 const hp0=t2.hp;
 hit(t2,1,0,1);   // shot travelling +z meets the front
 assert.equal(t2.hp,hp0,'the shell blocks a frontal light shot');assert(t2.provoked&&!t2.docile,'provoked');assert(t2.spinT>0,'shell spin retaliation');
 assert(t2.shell===true);
 t2.spinT=0;t2.retalAt=0;
 hit(t2,2,0,1);assert.equal(t2.hp,hp0-1,'a frontal whip is reduced to one');
 t2.flash=0;hit(t2,3,0,1);assert.equal(t2.shell,false,'a charged shot cracks the shell');assert(t2.hp<hp0-1);
 const afterCrack=t2.hp;t2.flash=0;hit(t2,1,0,1);assert(t2.hp<afterCrack,'a cracked shell no longer blocks');
 // Flank hits go through.
 const t3=mk('Green sea turtle',8,{peaceful:false});t3.x=0;t3.z=-5;t3.swimHeading=t3.angle=Math.PI;
 const hp3=t3.hp;hit(t3,1,1,0);assert(t3.hp<hp3,'flank hit lands');
 // A provoked turtle fights back with its role attack.
 const t4=mk('Loggerhead turtle',8,{peaceful:false});t4.x=0;t4.z=-3;t4.provoked=true;t4.docile=false;t4.cool=0;
 let struck=false;for(let i=0;i<200&&!struck;i++){rest();update(1/60);if(health<vitality)struck=true}
 assert(struck,'a provoked turtle bashes');
 // Peaceful: cannot be hurt, locked or scared into a fight.
 const f=mk('Green sea turtle',8,{peaceful:true});f.x=0;f.z=-5;
 const fh=f.hp;hit(f,3,0,1);hit(f,1,1,0);assert.equal(f.hp,fh,'peaceful turtles take no damage');assert(!f.provoked);
 assert(!lockable(f)&&!lockCandidates().some(c=>c.enemy===f),'peaceful turtles cannot be locked');
 assert(wildName(f).includes('peaceful'));preferences.language='de';assert(wildName(f).includes('friedlich'));preferences.language='en';
 for(let i=0;i<300;i++){update(1/60)}assert.equal(health,vitality);assert.equal(f.hp,fh);
 assert(Number.isFinite(f.x)&&Number.isFinite(f.y));
 // Peaceful turtles are not counted as XP on defeat (they cannot be defeated).
 const xp0=xp;f.flash=0;hit(f,99,0,1);assert.equal(xp,xp0);assert(f.hp>0);
}

// ---------- 5. hammerhead, bull shark, octopus ----------
{
 const h=mk('Great hammerhead',10);
 h.x=0;h.z=-2.0;h.lunge=.3;h.ax=0;h.ay=0;h.az=1;
 // 2 units away is beyond the normal 1.32 reach but inside the wide head.
 rest();advanceBiomeFoe(h,1/60,2,0,0,2);assert(health<vitality&&h.lunge===0,'the wide charge hits at head width');
 const b=mk('Bull shark',10);b.x=0;b.z=-8;b.cool=3;
 for(let i=0;i<10;i++)update(1/60);
 assert(!b.frenzy,'calm bull shark circles');
 const d0=Math.hypot(b.x-p.x,b.z-p.z);for(let i=0;i<120;i++){rest();update(1/60)}
 assert(Math.abs(Math.hypot(b.x-p.x,b.z-p.z)-d0)<9,'it keeps circling around Sola');
 health=Math.max(1,vitality-5);b.frenzyAt=0;b.cool=1;update(1/60);assert(b.frenzy,'blood sends it into a frenzy');
 const cool0=b.cool;update(1/60);assert(b.cool<cool0-.0166,'frenzy shortens recovery');
 rest();
 // Giant octopus: camouflaged in the kelp until close or pinged.
 const o=mk('Kelp mimic octopus',8);o.camo=true;o.x=0;o.z=-14;o.homeZ=-14;
 assert(concealed(o)&&!lockable(o),'camouflaged octopus is hidden');
 o.camoSeen=time+3;assert(!concealed(o),'a ping reveals it');o.camoSeen=0;
 for(let i=0;i<5;i++)update(1/60);assert(o.camo,'still hidden at range');
 o.z=-5;update(1/60);assert(!o.camo&&o.alert>0,'it springs from the weed when Sola swims close');
 const o2=mk('Giant octopus',8);o2.camo=true;o2.x=0;o2.z=-12;hit(o2,1,0,1);assert(!o2.camo&&o2.provoked,'a hit breaks the camouflage');
 const o3=mk('Giant octopus',8);o3.camo=true;o3.x=0;o3.z=-12;onWildEcho(o3);assert(!concealed(o3),'onWildEcho reveals camouflage for a while');
}

// ---------- 6. deep sperm whale ----------
{
 const w=mk('Deep sperm whale',14);
 assert.equal(w.hitR,3.3);assert.equal(w.barLift,3.6);assert(w.maxHp>=22);
 w.x=0;w.z=-12;w.y=40;
 // Sonar click: stuns stamina and echo, inside the cone only.
 w.ax=0;w.ay=0;w.az=1;w.mark={x:p.x,y:p.y,z:p.z};rest();stamina=100;pingWait=0;
 const click=altOf(w);assert.equal(click.id,'click');
 assert(launchBiomeAttack(w,click,12,shooter(w)));
 assert(health<vitality&&stamina===0&&staminaDelay>=2.7&&pingWait>=4.4,'click stuns');
 assert(foeFx.some(f=>f.kind==='cone'&&f.range===15),'cone effect');
 rest();stamina=100;pingWait=0;w.az=-1;launchBiomeAttack(w,click,12,shooter(w));assert.equal(health,vitality,'outside the cone nothing happens');
 // Every third strike is the rising dive.
 w.az=1;w.cool=0;w.nth=2;w.alert=0;w.hp=w.maxHp;w.wind=0;w.lunge=0;w.x=0;w.z=-12;
 update(1/60);assert.equal(w.atk?.id,'dive','dive on the third strike');assert(w.wind>0&&w.mark);
 const y0=w.y;for(let i=0;i<20;i++){rest();update(1/60)}assert(w.y<y0,'it sinks while winding up');
 w.wind=.001;update(1/60);assert(w.lunge>0,'then rises into a charge');
 // Ram strikes with its broad body.
 const w2=mk('Deep sperm whale',14);w2.x=0;w2.z=-3;w2.lunge=.4;w2.ax=0;w2.ay=0;w2.az=1;rest();update(1/60);assert(health<vitality&&w2.lunge===0,'broad ram');
 // It never sinks into the seabed.
 const w3=mk('Deep sperm whale',14);Object.assign(p,{x:900,z:890,y:bottomAt(900,890)+6});streamOcean();enemies.splice(enemiesAt.length);enemies.push(w3);w3.x=900;w3.z=900;w3.y=bottomAt(900,900)-1;w3.alert=2;
 update(1/60);assert(w3.y>=bottomAt(900,900)+2.5,'keeps off the floor');
 // Reward.
 const w4=mk('Deep sperm whale',14);const pearls0=pearls;hit(w4,9999,0,1);assert(!w4.hp);assert(pearls>pearls0,'a deep hunter drops pearls');
 assert(healthDrops.length>0);
}

// ---------- 7. lairs and the giant kraken ----------
for(const seed of seeds){
 fresh(seed);
 let kraken=0,cach=0;
 for(let lx=-3;lx<3;lx++)for(let lz=-3;lz<3;lz++){
  const sites=lairSites(lx,lz),again=lairSites(lx,lz);
  assert.deepEqual(sites,again,'lair sites are deterministic');
  for(const s of sites){
   assert.equal(biomeAt(s.x,s.z),'trench','lairs sit in the trench');assert(Math.floor(s.x/lairCell)===lx&&Math.floor(s.z/lairCell)===lz);
   if(s.kind==='kraken'){kraken++;assert(Math.hypot(s.x,s.z)>=420)}else cach++;
   const inChunk=lairsInChunk(Math.floor(s.x/chunkSize),Math.floor(s.z/chunkSize));assert(inChunk.some(c=>c.id===s.id),'found by its chunk');
  }
 }
 seed===7241&&assert(kraken>=1&&cach>=1,'kraken and cachalot lairs exist: '+kraken+'/'+cach);
}
fresh(7241);
const lair=(()=>{for(let lx=-4;lx<4;lx++)for(let lz=-4;lz<4;lz++){const s=lairSites(lx,lz).find(v=>v.kind==='kraken');if(s)return s}})();
assert(lair,'a kraken lair for the test seed');
Object.assign(p,{x:lair.x+3,z:lair.z-28,y:bottomAt(lair.x,lair.z)+10,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1});oceanCenter='';oceanChunks.clear();streamOcean();
const k=enemies.find(e=>e.role&&e.role.name==='Giant kraken');
assert(k&&k.lair&&k.mini&&k.biome==='trench'&&k.oceanId===lair.id,'the kraken is part of the stream');
assert(k.hp>=60,'a boss-sized health pool '+k.hp);assert(k.rank>=12);assert.equal(strikeDamage(k),Math.min(Math.round(enemyDamage(k)*gapDamage(k)),Math.ceil(vitality*.5)));
assert(enemyDamage(k)>=4,'it hits like a high-level boss');
const guards=enemies.filter(e=>String(e.oceanId).startsWith(lair.id+'/g'));assert.equal(guards.length,2);assert(guards.every(g=>g.role.name==='Kraken spawn'));
assert.equal(enemies.filter(e=>e.oceanId===lair.id).length,1,'one kraken');
{
 // Stream away and back: still exactly one kraken, same stats; a defeated kraken stays defeated.
 const rank0=k.rank;Object.assign(p,{x:lair.x+400,z:lair.z});oceanCenter='';streamOcean();assert(!enemies.includes(k));
 Object.assign(p,{x:lair.x+3,z:lair.z-28});oceanCenter='';streamOcean();
 const k2=enemies.find(e=>e.role?.name==='Giant kraken');assert(k2&&k2.rank===rank0&&enemies.filter(e=>e.role?.name==='Giant kraken').length===1);
}
const kr=enemies.find(e=>e.role?.name==='Giant kraken');
{
 // Phases and the scripted moves.
 Object.assign(p,{x:kr.x+3,z:kr.z-16,y:kr.y});enemies.splice(enemiesAt.length,enemies.length,...enemies.slice(enemiesAt.length).filter(e=>e===kr));
 const seen=new Set();let phases=new Set();
 for(let i=0;i<60*70;i++){
  rest();p.x=kr.x+3;p.z=kr.z-9;p.y=kr.y;
  update(1/60);
  if(kr.atk&&kr.wind>0)seen.add(kr.atk.id);
  phases.add(krakenPhase(kr));
  if(i===900)kr.hp=kr.maxHp*.5;
  if(i===2200)kr.hp=kr.maxHp*.2;
  assert([p.x,p.y,p.z,kr.x,kr.y,kr.z].every(Number.isFinite),'finite at '+i);
 }
 for(const m of ['slam','summon'])assert(seen.has(m),'kraken used '+m+' ('+[...seen]+')');
 assert(seen.has('squeeze')||seen.has('inkstorm'),'later phases add grasp or ink '+[...seen]);
 assert.deepEqual([...phases].sort(),[1,2,3]);
 const spawns=enemies.filter(e=>e.spawnOf===kr);assert(spawns.length>=1&&spawns.length<=4+0,'summons are capped: '+spawns.length);
 assert(kr.krSummons<=14);
 // The slam hits only inside its ring, then leaves the kraken exposed.
 rest();kr.mark={x:p.x,y:p.y,z:p.z};kr.hp=kr.maxHp;kr.flash=0;
 launchBiomeAttack(kr,biomeAttacks.slam,10,shooter(kr));assert(health<vitality,'slam hits at the mark');assert(kr.openTime>0,'exposed after the slam');
 rest();kr.mark={x:p.x+9,y:p.y,z:p.z};launchBiomeAttack(kr,biomeAttacks.slam,10,shooter(kr));assert.equal(health,vitality,'slam misses outside the ring');
 // Grasp: pulls and squeezes, a dodge breaks it.
 kr.grab=null;p.x=kr.x+2;p.z=kr.z-6;p.y=kr.y;rest();
 assert(launchBiomeAttack(kr,biomeAttacks.squeeze,6,shooter(kr))&&kr.grab,'grasp takes hold in reach');
 const d0=Math.hypot(kr.x-p.x,kr.z-p.z);for(let i=0;i<40;i++){kr.cool=0;krakenBrain(kr,1/60,Math.hypot(kr.x-p.x,kr.y-p.y,kr.z-p.z),p.x-kr.x,p.y-kr.y,p.z-kr.z)}
 assert(Math.hypot(kr.x-p.x,kr.z-p.z)<d0,'the grasp pulls Sola in');
 dodge=.3;krakenBrain(kr,1/60,5,1,0,1);assert.equal(kr.grab,null,'a dodge breaks the grasp');dodge=0;
 kr.cool=0;p.x=kr.x;p.z=kr.z-30;kr.grab=null;assert(launchBiomeAttack(kr,biomeAttacks.squeeze,30,shooter(kr)));assert(!kr.grab,'no grasp out of reach');
 // Ink storm lays four clouds.
 foeClouds=[];kr.mark={x:p.x,y:p.y,z:p.z};launchBiomeAttack(kr,biomeAttacks.inkstorm,10,shooter(kr));assert.equal(foeClouds.length,4);
 // Defeat: rewards, persistence.
 enemies.splice(enemiesAt.length,enemies.length,...enemies.slice(enemiesAt.length));
 const pearls0=pearls,hd=healthDrops.length;kr.flash=0;hit(kr,99999,0,1);assert(!kr.hp);
 assert(oceanHistory.has(kr.oceanId)&&oceanHistory.has('kraken/slain'));assert(pearls>=pearls0+14);assert(healthDrops.length>=hd+3);
 oceanCenter='';Object.assign(p,{x:lair.x+400,z:lair.z});streamOcean();Object.assign(p,{x:lair.x+3,z:lair.z-28});oceanCenter='';streamOcean();
 assert(!enemies.some(e=>e.role?.name==='Giant kraken'&&e.hp),'a defeated kraken does not return');
}
// The generator is untouched by the layer: chunk output equals the stored baseline hash (see ocean-gen.cjs); here: no biome fields.
fresh(7241);
{const c=oceanChunk(40,40);assert(!c.biomeDone&&c.pack.every(e=>e.biome===undefined),'oceanChunk output carries no biome data');}

// ---------- 8. biome entry ----------
fresh(7241);
{
 const [x,z]=find('turtle',800,7241);
 biomeShown='';oceanHistory.delete('biome/turtle');Object.assign(p,{x,z,y:Math.max(30,bottomAt(x,z)+8)});noteBiomeEntry();
 assert(oceanHistory.has('biome/turtle'),'first visit is recorded');
 biomeShown='';const before=oceanHistory.size;noteBiomeEntry();assert.equal(oceanHistory.size,before);
 biomeShown='';updateZone();assert(byId('zone').textContent.includes('Turtle reef'));
 preferences.language='de';originalUi.delete(byId('zone'));updateZone();assert(byId('zone').textContent.includes('Schildkrötenriff'),'German HUD label: '+byId('zone').textContent);preferences.language='en';originalUi.delete(byId('zone'));
}

// ---------- 9. drawing ----------
fresh(7241);
renderer=mockRenderer;preferences.motion=false;economy=false;preferences.quality='balanced';
Object.assign(p,{x:0,y:20,z:100});Object.assign(cam,{x:0,y:22,z:94});
for(const r of fauna.filter(r=>r.id>=30)){
 for(const dz of [6,24,70,200])for(const state of ['idle','wind','dead','camo','peaceful','attack']){
  const e=assignRole({x:0,y:20,z:100+dz,homeX:0,homeY:20,homeZ:100+dz,angle:Math.PI,swimHeading:Math.PI,swimPitch:.1,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:-1,sector:-1,oceanId:'d/'+r.id,stroke:1.3,cadence:2,mark:{x:0,y:20,z:100}},r.id,12);
  e.biome=r.biome||'mixed';
  if(state==='wind'){e.atk=biomeAttacks[r.bio==='kraken'?'slam':r.bio==='sperm'?'click':'dive'];e.wind=.5}
  if(state==='attack'){e.lunge=.2;e.flash=.2;e.spinT=.3;e.spinAng=1.2;e.grab=r.bio==='kraken'?{t:1,tick:1}:undefined;e.slam=r.bio==='kraken'?{x:0,y:20,z:100,t0:time-.2,age:.2}:undefined}
  if(state==='dead'){e.hp=0;e.death={age:.9,roll:1,startY:20}}
  if(state==='camo')e.camo=true;
  if(state==='peaceful'){e.peaceful=true;e.shell=false}
  polys.length=0;calls=0;
  drawEnemy(e);drawIntent(e);
  assert(polys.every(v=>v.every(q=>q.every(Number.isFinite))),r.name+' '+state+' '+dz+' finite');
  if(dz===6&&state==='idle')assert(calls>5,r.name+' draws its body ('+calls+')');
 }
}
for(const k of Object.keys(biomeAttacks)){
 const e=assignRole({x:0,y:20,z:106,homeX:0,homeY:20,homeZ:106,angle:Math.PI,swimHeading:Math.PI,wind:.4,lunge:0,cool:0,flash:0,ax:0,ay:0,az:-1,sector:-1,oceanId:'t/k',stroke:1,cadence:2,mark:{x:0,y:20,z:100},atk:biomeAttacks[k]},role('Giant kraken').id,12);
 polys.length=0;calls=0;drawIntent(e);assert(calls>0,k+' draws a tell');assert(polys.every(v=>v.every(q=>q.every(Number.isFinite))));
}
// A kraken is a bigger draw than a spawn, but stays within a face budget.
{
 const mk2=n=>assignRole({x:0,y:20,z:112,homeX:0,homeY:20,homeZ:112,angle:Math.PI,swimHeading:Math.PI,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:-1,sector:-1,oceanId:'b/'+n,stroke:1,cadence:2},role(n).id,12);
 renderer={face(v){calls++},sphere(){calls++;return true},tube(){calls++;return true},actor(){},sprat(){}};
 let near=0,far=0;const kk=mk2('Giant kraken');kk.biome='trench';calls=0;drawEnemy(kk);near=calls;kk.z=100+200;calls=0;drawEnemy(kk);far=calls;
 assert(near>60&&near<400,'kraken draw calls near: '+near);assert(far<=near,'far kraken is cheaper');
 const sp=mk2('Deep sperm whale');sp.biome='trench';calls=0;drawEnemy(sp);assert(calls<2500,'sperm whale faces '+calls);
}
renderer=mockRenderer;
// Reduced motion freezes the animated poses.
preferences.motion=true;{const e=assignRole({x:0,y:20,z:110,homeX:0,homeY:20,homeZ:110,angle:Math.PI,swimHeading:Math.PI,wind:.4,lunge:0,cool:0,flash:0,ax:0,ay:0,az:-1,sector:-1,oceanId:'m/1',stroke:5,cadence:2,mark:{x:0,y:20,z:100},atk:biomeAttacks.slam},role('Giant kraken').id,12);
 polys.length=0;drawEnemy(e);const a=JSON.stringify(polys);time+=.7;polys.length=0;drawEnemy(e);assert.equal(JSON.stringify(polys),a,'the kraken holds still with reduced motion');}
preferences.motion=false;renderer=null;

console.log('Passed biomes: contiguous seeded regions, count-preserving re-skin, turtles/sharks/octopus/sperm whale/kraken behaviour, lairs, rewards, drawing and German text');
})()`,sandbox);
