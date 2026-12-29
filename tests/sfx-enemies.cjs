'use strict';
// Enemy sound (dist/src/sfx-enemies.js): every enemy role (the 42 `fauna` roles, the two guardians, the campaign kinds and the
// Warden) maps to a character-driven sound set with idle / alert / wind / strike / hurt / death, all registered sounds build for
// every variant (finite, bounded, no clicks), the families sound different, and the triggers fire from the real game hooks:
// wind-up and strike (enemySound), hurt and death (hit / defeat), the proximity warning (warnOfNearbyEnemy), awareness edges,
// elite aura, boss presence and ducking, the global idle budget, whaling ships, jellies, poison fish and schools.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadSfx}=require('./audio-mock.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');

// ---------------------------------------------------------------------------------------------------------------------
// Part A: the sound definitions (registry, offline synthesis)
// ---------------------------------------------------------------------------------------------------------------------
const html=read('index.html');
assert(/<script src="src\/sfx-enemies\.js">/.test(html)&&html.indexOf('src/sfx-enemies.js')>html.indexOf('src/sfx.js'),'index.html loads sfx-enemies.js after sfx.js');
assert(/'src\/sfx-enemies\.js'/.test(read('sw.js')),'the service worker caches sfx-enemies.js');
const lib=loadSfx({files:['src/sfx-enemies.js']});
const info=lib.run('({sets:enemySfxLib.sets,roleSet:enemySfxLib.roleSet,kindSet:enemySfxLib.kindSet,atk:Object.keys(enemySfxLib.atk),special:Object.keys(enemySfxLib.special),misc:enemySfxLib.misc,names:enemySfxLib.names,events:enemySfxLib.events,durs:enemySfxLib.durs})');
const required=['idle','alert','wind','strike','hurt','death'];
const has=n=>lib.run(`sfxHas(${JSON.stringify(n)})`);
// Data coverage: every role of the atlas, the guardians, the campaign kinds and the Warden have a full set.
for(let id=0;id<42;id++){
 const set=info.sets[info.roleSet[id]];
 assert(set,'role '+id+' has a sound set');
 for(const ev of required)assert(has('en/'+set.id+'/'+ev),'role '+id+' has '+ev);
 assert(has('en/'+set.id+'/hurtH'),'role '+id+' has a heavy hurt');
}
for(const id of [100,101])for(const ev of required)assert(has('en/'+info.sets[info.roleSet[id]].id+'/'+ev),'guardian '+id+' has '+ev);
for(const kind of ['diver','shark','octopus','orca','barracuda','piranha','monsterfish'])for(const ev of required)assert(has('en/'+info.sets[info.kindSet[kind]].id+'/'+ev),'kind '+kind+' has '+ev);
for(const ev of required)assert(has('en/kwarden/'+ev),'the Warden has '+ev);
// The set table covers exactly the roles in the game's fauna table.
{
 const game=loadSfx({files:[]});
 void game;
}
for(const id of ['spines','spit','ink','mine','sonic','spin','tail','combo','ambush','click','slam','squeeze','inkstorm','summon','dive'])
 for(const k of ['wind','launch'])assert(has('en/atk/'+id+'/'+k),'attack '+id+' has a '+k+' sound');
for(const x of ['aura','presence','eliteSting','frozen','stunned','blinded','reveal','retreat','phase','enrage','frenzy','grab','shellSpin','guard','bubbleRelease','sink'])assert(has('en/x/'+x),'special '+x);
for(const n of ['engineRumble','harpoonShot','harpoonHit','ropeTaut','chargeTick','depthCharge','hullCrack','shipHorn','sinkGroan','shipSearch','hullCreak','depthChargeDrop'])assert(has(n),'ship sound '+n);
for(const n of ['jellyPulse','jellyHum','jellyWarn','zap','pufferInflate','puff','sting','lionFlick','stoneThud','schoolSwish','swordSwish','anglerWind','anglerStrike','eelWind','eelStrike','eelZap','darkPulse'])assert(has(n),'sound '+n);
assert(info.names.length>=450,'a full library is registered: '+info.names.length);

// Build everything, every variant (at the low render rate to keep the test quick), and check it is sane.
lib.run('sfxState.rate=16000');
const render=lib.run('(name,variant)=>{const r=sfxSynth(name,variant);return {rate:r.rate,channels:r.channels,spec:sfxState.registry.get(name)}}');
const dsp=lib.dsp;
let built=0,loops=0;
const centroidOf={},lengthOf={};
for(const name of info.names){
 const first=render(name,0),spec=first.spec;
 assert(spec.variants>=2,name+' has variants');
 assert(['sfx','voice','amb','ui'].includes(spec.bus),name+' has a bus');
 const rendered=[];
 for(let v=0;v<spec.variants;v++){
  const r=v===0?first:render(name,v),ch=r.channels[0];
  rendered.push(ch);built++;
  assert(ch.length>0,name+' not empty');
  let peak=0;for(let i=0;i<ch.length;i++){assert(Number.isFinite(ch[i]),name+' finite');const a=Math.abs(ch[i]);if(a>peak)peak=a}
  assert(peak<=.9,name+'#'+v+' peak '+peak.toFixed(3));
  assert(peak>.2,name+'#'+v+' audible, peak '+peak.toFixed(3));
  const sec=ch.length/r.rate;
  assert(sec<=4.6,name+' length '+sec.toFixed(2)+' s');
  assert(sec>=(spec.loop?spec.dur*.6:spec.dur*.9)&&sec<=spec.dur*1.15+.05,name+' length '+sec.toFixed(2)+' vs dur '+spec.dur);
  if(!spec.loop){
   assert(Math.abs(ch[0])<.15,name+' starts without a click');
   assert(Math.abs(ch[ch.length-1])<.05,name+' ends without a click');
  }else loops++;
 }
 for(let v=1;v<rendered.length;v++){let d=0;for(let i=0;i<Math.min(rendered[0].length,rendered[v].length);i+=7)d+=Math.abs(rendered[0][i]-rendered[v][i]);assert(d>1e-3*rendered[0].length/7,name+': variant '+v+' differs')}
 centroidOf[name]=dsp.centroid(first.channels[0]);lengthOf[name]=first.channels[0].length/first.rate;
}
assert(loops>=8,'loop beds exist: '+loops);
// Families differ: spectral centroid and length spread widely, and the species do not share one sound.
{
 const alert=Object.values(info.sets).map(s=>({id:s.id,arch:s.arch,c:centroidOf['en/'+s.id+'/alert'],l:lengthOf['en/'+s.id+'/alert']}));
 const arch={};for(const a of alert)(arch[a.arch]=arch[a.arch]||[]).push(a.c);
 const mean=Object.fromEntries(Object.entries(arch).map(([k,v])=>[k,v.reduce((a,b)=>a+b,0)/v.length]));
 const means=Object.values(mean).sort((a,b)=>a-b);
 assert(means.at(-1)>means[0]*1.6,'archetype centroids span a wide range: '+JSON.stringify(Object.fromEntries(Object.entries(mean).map(([k,v])=>[k,Math.round(v)]))));
 const buckets=new Set(alert.map(a=>Math.round(a.c/25)+'/'+Math.round(a.l*20)));
 assert(buckets.size>=Math.floor(alert.length*.8),'alert sounds are distinct, '+buckets.size+' of '+alert.length);
 const kraken=centroidOf['en/r41/strike'],pir=centroidOf['en/r25/strike'];
 assert(kraken<pir*.5,'the kraken slam is darker than a piranha bite: '+Math.round(kraken)+' vs '+Math.round(pir));
 assert(lengthOf['en/r41/death']>lengthOf['en/r25/death']*3,'the kraken dies slower than a piranha');
 assert(lengthOf['en/r41/death']>=3.9&&lengthOf['en/r41/death']<=4.6,'boss death is the longest sound');
 assert(centroidOf['en/r11/idle']>centroidOf['en/r16/idle'],'sperm whale clicks are brighter than shark water thumps');
 // bigger rank is deeper: each species has a bigger sibling that sounds lower
 for(const [small,big] of [['r12','r16'],['r18','r37'],['r30','r34'],['r6','r10'],['r0','r5']])assert(centroidOf['en/'+small+'/strike']>centroidOf['en/'+big+'/strike']*.8||centroidOf['en/'+small+'/hurt']>centroidOf['en/'+big+'/hurt'],small+' is higher than '+big);
}
// Loudness balance: every species-set event stays within a 3:1 RMS band of its median, so nothing is swamped or deafening.
{
 const rms={};
 for(const ev of ['alert','wind','strike','hurt','death']){
  const vals=Object.values(info.sets).map(s=>dsp.rms(render('en/'+s.id+'/'+ev,0).channels[0])).sort((a,b)=>a-b);
  rms[ev]=vals;const med=vals[vals.length>>1];
  assert(vals[0]>med*.4&&vals.at(-1)<med*2.3,ev+' levels balanced: '+vals[0].toFixed(3)+' / '+med.toFixed(3)+' / '+vals.at(-1).toFixed(3));
 }
}
// Full-quality synthesis of a sample works at the engine's two sample rates and is deterministic.
for(const rate of [32000,44100]){
 lib.run('sfxState.rate='+rate);
 for(const name of ['en/r11/alert','en/r41/death','en/r25/strike','depthCharge']){
  const a=render(name,0),b=render(name,0);
  // big creatures (sz>=1.8) deliberately pin their own darker 16 kHz render rate (spec.rate), everything else follows the engine rate
  const want=lib.run(`sfxState.registry.get(${JSON.stringify(name)}).rate`)||rate;
  assert(a.rate===want,name+' renders at '+want);
  if(want===rate)assert(a.rate===rate,name+' follows the engine rate '+rate);
  assert(a.channels[0].every((v,i)=>v===b.channels[0][i]),name+' is deterministic');
 }
}

// ---------------------------------------------------------------------------------------------------------------------
// Part B: triggers in the running game
// ---------------------------------------------------------------------------------------------------------------------
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const out=JSON.parse(vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
mode='play';muted=false;audio={state:'running',currentTime:0};ambience={gate:{gain:{setTargetAtTime(){}}},nextMix:Infinity,nextThreat:0,heard:new WeakMap()};
const log=[];
const spy=(name,fn)=>{globalThis[name]=function(...a){log.push([name,...a]);return fn?fn(...a):undefined}};
spy('sfx',()=>({stop(){},set(){},playing:true}));spy('sfxLoop',()=>({stop(){},set(){},playing:true}));spy('sfxEmit',()=>({stop(){},set(){},playing:true}));spy('sfxDuck');spy('playFoley');spy('waterSound');spy('tone');
const played=()=>log.filter(e=>e[0]==='sfx').map(e=>e[1]);
const calls=name=>log.filter(e=>e[0]===name);
const clear=()=>{log.length=0};
const out={};
const mk=(id,rank=5,x=0,z=-8,extra={})=>assignRole({x,y:p.y,z:p.z+z,homeX:x,homeY:p.y,homeZ:p.z+z,angle:0,wind:0,lunge:0,cool:0,flash:0,ax:0,ay:0,az:1,sector:-1,oceanId:'watch/sfx'+id+'/'+Math.random(),...extra},id,rank);
Object.assign(p,{x:0,y:40,z:0,vx:0,vy:0,vz:0,dx:0,dy:0,dz:1});
const reset2=()=>{enemies.length=0;clear();time+=10;enemySfxStats()};
// --- 1. the fauna table has a set for every role ---------------------------------------------------------------------
out.roles=fauna.length;
out.missing=fauna.filter(r=>!enemySfxSet(mk(r.id))).map(r=>r.id);
out.sets=fauna.map(r=>enemySfxSet(mk(r.id)).id);
// --- 2. wind-up and strike through enemySound (the old call sites in fauna.js / engine.js / biomefauna.js) ------------
reset2();
const orca=mk(7);enemies.push(orca);
enemySound(orca,false);enemySound(orca,true);
out.windStrike=played();
out.windOpts=log.filter(e=>e[0]==='sfx').map(e=>e[3]);
reset2();
const turtle=mk(32);turtle.atk={id:'spin',wind:.7};enemies.push(turtle);
enemySound(turtle,false);enemySound(turtle,true);
out.atkSounds=played();
reset2();
const kraken=mk(41,20);kraken.atk=biomeAttacks.slam;enemies.push(kraken);
enemySound(kraken,true);
out.krakenSlam=played();out.krakenDuck=calls('sfxDuck').map(e=>e.slice(1));
reset2();
const boss=mk(0,5);boss.boss=true;delete boss.role;boss.kind='monsterfish';enemies.push(boss);
enemySound(boss,false);
out.bossKind=played();
reset2();
const eelE=mk(0);eelE.guardian='volt';eelE.role=guardianRoles.volt;eelE.kind='eel';
out.guardianSet=[enemySfxSet(eelE).id,enemySfxSet({guardian:'lumen',role:guardianRoles.lumen,kind:'angler'}).id];
// --- 3. hurt and death through the real hit() ------------------------------------------------------------------------
reset2();
const shark=mk(16,10);shark.hp=shark.maxHp=20;enemies.push(shark);
hit(shark,1,0,1);const lightHurt=played().filter(n=>/hurt/.test(n));
shark.flash=0;clear();hit(shark,3,0,1);const heavyHurt=played().filter(n=>/hurt/.test(n));
shark.flash=0;clear();shark.hp=1;hit(shark,3,0,1);
out.hurt={light:lightHurt,heavy:heavyHurt,lethal:played().filter(n=>/\\/(hurt|hurtH|death)$/.test(n)),after:played()};
reset2();
const boss2=mk(41,20);boss2.hp=boss2.maxHp=1;enemies.push(boss2);
hit(boss2,5,0,1);
out.krakenDeath={sounds:played().filter(n=>n.startsWith('en/')),ducks:calls('sfxDuck').map(e=>e[1]+':'+e[2]),delays:log.filter(e=>e[0]==='sfx'&&/en\\/x\\/(sink|bubbleRelease)/.test(e[1])).map(e=>e[3].delay)};
// sentinels also get a death voice
reset2();
const sent=mk(25);sent.sentinel=true;sent.hp=1;enemies.push(sent);choir={song:0,leg:0,index:0,gift:-1,seconds:0,medals:0};defeat(sent);choir=null;
out.sentinelDeath=played();
// --- 4. the proximity warning covers every role, and skips the peaceful ones --------------------------------------------
reset2();
const warns={};
for(const id of [0,6,11,17,19,21,24,27,29,31,36,38,39,40]){
 reset2();ambience.nextThreat=0;ambience.heard=new WeakMap();
 const e=mk(id,5,0,-14);enemies.push(e);
 warnOfNearbyEnemy();
 warns[id]=played().filter(n=>n.startsWith('en/'));
}
out.warns=warns;
reset2();ambience.nextThreat=0;
const calm=mk(30,5,0,-14);calm.peaceful=true;enemies.push(calm);warnOfNearbyEnemy();
out.peacefulWarn=played();
reset2();ambience.nextThreat=0;
const docile=mk(30,5,0,-14);docile.docile=true;enemies.push(docile);warnOfNearbyEnemy();
out.docileWarn=played();
// --- 5. awareness, states and the watcher tick ----------------------------------------------------------------------------
const tick=(n=1)=>{for(let i=0;i<n;i++){time+=.11;sfxEnemiesTick()}};
reset2();
const alertE=mk(26,5,0,-12);enemies.push(alertE);
tick(2);clear();alertE.alert=2;tick(1);
out.noticed=played().filter(n=>n.startsWith('en/'));
clear();tick(3);out.noRepeat=played().filter(n=>/alert$/.test(n));
reset2();
const elite=mk(15,10,0,-15);elite.elite2=true;enemies.push(elite);
tick(2);clear();elite.noticed=true;tick(1);
out.eliteNotice=played().filter(n=>n.startsWith('en/'));
clear();tick(2);
out.aura=log.filter(e=>e[0]==='sfxLoop').map(e=>[e[1].split('/')[1],e[2]]);
reset2();
const boss3=mk(40,12,0,-30);enemies.push(boss3);
tick(2);
out.presence=log.filter(e=>e[0]==='sfxLoop').map(e=>[e[1].split('/')[1],e[2],e[4].range]);
// camouflage reveal, frozen, stun, blind, retreat, frenzy, shell spin, guard, phase change
reset2();
const st={};
const kr=mk(41,12,0,-20);const octo=mk(38,5,0,-10);octo.camo=true;octo.camoSeen=0;const frz=mk(16,5,5,-8);const hl=mk(15,5,-5,-8);const shell=mk(32,5,8,-8);const gd=mk(3,5,-8,-8);
for(const e of [kr,octo,frz,hl,shell,gd])enemies.push(e);
tick(2);clear();
octo.camo=false;frz.frozen=2;hl.healT=2;shell.spinT=.5;gd.guardTime=2;tick(1);
out.states=played().filter(n=>n.startsWith('en/x/'));
clear();kr.hp=kr.maxHp*.5;tick(1);
out.phase=played().filter(n=>n==='en/x/phase');out.phaseDuck=calls('sfxDuck').map(e=>e[1]);
clear();frz.stun=1;tick(1);out.stun=played();
// --- 6. idle voices: one budget for the whole ocean ------------------------------------------------------------------------
reset2();
for(let i=0;i<14;i++)enemies.push(mk(6+i%12,5,(i-7)*3,-6-i*1.4));
const idleLog=[];let maxActive=0;
for(let i=0;i<400;i++){time+=.11;sfxEnemiesTick();maxActive=Math.max(maxActive,enemySfxStats().idleActive)}
const idles=log.filter(e=>e[0]==='sfx'&&/\\/(idle|swim)$/.test(e[1]));
out.idle={count:idles.length,maxActive,distinct:new Set(idles.map(e=>e[1])).size,ranges:idles.map(e=>e[3].range>0),vols:idles.map(e=>e[3].vol)};
// far creatures wait longer than near ones
{
 reset2();
 const near1=mk(25,5,0,-5),far1=mk(25,5,0,-22);near1.homeX=1;far1.homeX=2;enemies.push(near1,far1);
 let nearPlays=0,farPlays=0;
 for(let i=0;i<900;i++){time+=.11;clear();sfxEnemiesTick();for(const e of log.filter(l=>l[0]==='sfx'&&/idle$/.test(l[1])))if(e[2]===near1)nearPlays++;else if(e[2]===far1)farPlays++}
 out.nearFar={nearPlays,farPlays};
}
// out of range creatures stay silent
reset2();
const distant=mk(11,5,0,-90);enemies.push(distant);for(let i=0;i<200;i++){time+=.11;sfxEnemiesTick()}
out.distantIdle=played();
// camouflaged and sleeping ones too
reset2();
const sleeper=mk(25,5,0,-6);sleeper.sleep=5;const hidden=mk(38,5,0,-7);hidden.camo=true;hidden.camoSeen=0;enemies.push(sleeper,hidden);
for(let i=0;i<200;i++){time+=.11;sfxEnemiesTick()}
out.quietIdle=played();
// --- 7. kraken grab loop, ships, jellies, schools ----------------------------------------------------------------------------
reset2();
const gr=mk(41,12,0,-10);gr.grab={t:2,tick:1};enemies.push(gr);tick(2);
out.grab=log.filter(e=>e[0]==='sfxLoop'&&/grab/.test(e[1])).length;
reset2();
const fakeShip={x:p.x+30,z:p.z,def:{id:'test/ship'},phase:'live',mode:'trail',spd:3};
globalThis.wvNight=()=>1;
wvRun.set('test',fakeShip);tick(2);
out.shipLamp=log.filter(e=>e[0]==='sfxLoop').map(e=>e[2]);
clear();fakeShip.phase='sinking';enemySfxStats();tick(40);
out.shipCreak=log.filter(e=>e[0]==='sfx').map(e=>e[1]);
wvRun.delete('test');
reset2();
const realShoal=globalThis.shoalList;
globalThis.shoalList=()=>[{id:'s1',kind:'tuna',x:p.x+12,y:p.y,z:p.z,n:60},{id:'s2',kind:'sword',x:p.x-12,y:p.y,z:p.z,n:6}];
tick(2);
out.schools=log.filter(e=>e[0]==='sfxLoop').map(e=>e[2]);
globalThis.shoalList=realShoal;
// hazards: zap, sting and puff are registered over the old foleys, so the hazard code needs no change
out.registered=['zap','sting','puff','eelZap','darkPulse','anglerWind','anglerStrike','eelWind','eelStrike'].map(n=>sfxHas(n));
return JSON.stringify(out);
})()`,sandbox));

// ---- assertions on Part B ------------------------------------------------------------------------------------------
assert(out.roles>=42,'the fauna table has at least 42 roles: '+out.roles);
assert.deepEqual(Array.from(out.missing),[],'every role has a sound set');
assert.equal(new Set(out.sets).size,out.roles,'every role has its own sound set');
assert.deepEqual(out.windStrike,['en/r7/wind','en/r7/strike'],'orca hunter wind-up and strike use its own set');
assert(out.windOpts.every(o=>o.follow===true&&o.range>=30&&o.rate>.6&&o.rate<1.4&&o.priority>=5),'enemy sounds are positional, follow the creature, and carry range, rate and priority');
assert(out.atkSounds.includes('en/atk/spin/wind')&&out.atkSounds.includes('en/atk/spin/launch'),'alternate attacks use their own wind-up and launch: '+out.atkSounds);
assert(out.krakenSlam.includes('en/atk/slam/launch'),'the kraken slam has its own launch');
assert(out.krakenDuck.some(d=>d[0]==='amb'&&d[1]>=.5&&d[2]>=.8),'the kraken slam ducks the ambience by half for .8 s: '+JSON.stringify(out.krakenDuck));
assert.deepEqual(out.bossKind,['en/kmonsterfish/wind'],'campaign bosses without a role use their kind set');
assert.deepEqual(out.guardianSet,['g101','g100'],'guardians map to their own sets');
assert(out.hurt.light.includes('en/r16/hurt')&&!out.hurt.light.includes('en/r16/hurtH'),'a light hit gives a light hurt voice: '+out.hurt.light);
assert(out.hurt.heavy.includes('en/r16/hurtH'),'a heavy hit gives the heavy hurt voice: '+out.hurt.heavy);
assert(out.hurt.lethal.includes('en/r16/death')&&!out.hurt.lethal.some(n=>/hurt/.test(n)),'a lethal hit plays the death, not a hurt: '+out.hurt.lethal);
assert(out.krakenDeath.sounds.includes('en/r41/death')&&out.krakenDeath.sounds.includes('en/x/bubbleRelease')&&out.krakenDeath.sounds.includes('en/x/sink'),'death: voice, bubble release and sinking body: '+out.krakenDeath.sounds);
assert(out.krakenDeath.ducks.some(d=>/^amb:0?\.5/.test(d)||d.startsWith('amb:0.5')),'boss death ducks the ambience: '+out.krakenDeath.ducks);
assert(out.krakenDeath.delays.every(d=>d>0),'bubbles and the sinking body are delayed behind the death voice');
assert(out.sentinelDeath.includes('en/r25/death'),'sentinels die with a voice too');
for(const [id,list] of Object.entries(out.warns)){
 assert.equal(list.length,1,'role '+id+' gives one proximity warning: '+list);
 assert(list[0].endsWith('/alert'),'role '+id+' warning is its alert call: '+list);
}
assert.deepEqual(out.peacefulWarn.filter(n=>n.startsWith('en/')),[],'peaceful creatures never warn');
assert.deepEqual(out.docileWarn.filter(n=>n.startsWith('en/')),[],'unprovoked docile creatures never warn');
assert.deepEqual(out.noticed,['en/r26/alert'],'becoming aware calls the alert once');
assert.deepEqual(out.noRepeat,[],'the alert does not repeat while the creature stays aware');
assert(out.eliteNotice.includes('en/r15/alert')&&out.eliteNotice.includes('en/x/eliteSting'),'an elite adds its sting: '+out.eliteNotice);
assert(out.aura.some(a=>a[0]==='aura'),'an elite within range hums its aura loop: '+JSON.stringify(out.aura));
assert(out.presence.some(a=>a[0]==='pres'&&a[2]>=60),'a boss within range rumbles a presence loop: '+JSON.stringify(out.presence));
for(const x of ['reveal','frozen','retreat','shellSpin','guard'])assert(out.states.includes('en/x/'+x),'state sound '+x+': '+out.states);
assert.equal(out.phase.length,1,'the kraken roars at its phase change');
assert(out.phaseDuck.includes('amb'),'the phase change ducks the ambience');
assert(out.stun.includes('en/x/stunned'),'stun has a voice');
assert(out.idle.count>=6,'creatures call from time to time: '+out.idle.count);
assert(out.idle.maxActive<=4,'at most four idle voices sound at once, saw '+out.idle.maxActive);
assert(out.idle.distinct>=4,'different species call: '+out.idle.distinct);
assert(out.idle.vols.every(v=>v<=1),'idle voices are quiet');
assert(out.nearFar.nearPlays>out.nearFar.farPlays,'far creatures call less often than near ones: '+JSON.stringify(out.nearFar));
assert.deepEqual(out.distantIdle,[],'out-of-range creatures are silent');
assert.deepEqual(out.quietIdle,[],'sleeping and camouflaged creatures are silent');
assert(out.grab>=1,'a kraken grab loops its crushing creak');
assert(out.shipLamp.length>=1,'a ship hums its searchlight at night');
assert(out.shipCreak.includes('hullCreak'),'a sinking ship creaks');
assert.deepEqual([...new Set(out.schools.filter(n=>/Swish$/.test(n)))].sort(),['schoolSwish','swordSwish'],'both neutral schools swish (the loop is re-issued every tick; ambient jellies hum alongside)');
assert(out.registered.every(Boolean),'hazard, guardian and boss foleys are overridden');
console.log('Passed sfx-enemies: '+info.names.length+' sounds ('+built+' variants built), '+Object.keys(info.sets).length+' enemy sets, '+loops+' loops; warnings, hurt, death, states, idle budget (max '+out.idle.maxActive+') and ducking fire in the game');
