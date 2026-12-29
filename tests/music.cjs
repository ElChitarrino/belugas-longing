'use strict';
// Score engine: swing, layering by danger, cue selection from the game state,
// crossfades on bar boundaries, rests between plays, stingers, voice cleanup,
// and volume / mute / pause.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
const scripts=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
assert(scripts.indexOf('src/score.js')>=0&&scripts.indexOf('src/score.js')<scripts.indexOf('src/music.js'),'score loads before the engine');
assert(scripts.indexOf('src/audio.js')<scripts.indexOf('src/music.js'),'engine loads after audio');
for(const file of scripts)vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
// ---- a recording fake of the parts of Web Audio the engine uses ----
let pendingEnds=[];
const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(v){this.value=v}});
const node=()=>({connect(){},disconnect(){},start(t,o,d){if(d!==undefined)pendingEnds.push({t:t+d,node:this})},stop(t){pendingEnds.push({t,node:this})},onended:null,
 frequency:param(),detune:param(),gain:param(),Q:param(),pan:param(),delayTime:param(),type:'',buffer:null});
const fake={sampleRate:8000,currentTime:0,state:'running',destination:node(),createGain:node,createOscillator:node,createBiquadFilter:node,createConvolver:node,
 createStereoPanner:node,createBufferSource:node,createBuffer:(c,l)=>({getChannelData:()=>new Float32Array(l)})};
function flush(upTo){const keep=[];for(const e of pendingEnds){if(e.t<=upTo)e.node.onended?.();else keep.push(e)}pendingEnds=keep}
const played=[];
const realInst={};
let resetActive=false;
for(const name of Object.keys(MUS_INST)){realInst[name]=MUS_INST[name];MUS_INST[name]=(c,t,e,out)=>{played.push({inst:name,t,midi:e.midi,vel:e.vel,dur:e.dur});const r=realInst[name](c,t,e,out);if(resetActive)mus.active=0;return r}}
function fresh(){
 mus.cue=null;mus.fading=[];mus.active=0;mus.compiled={};mus.combat=false;mus.calmSince=0;mus.danger=0;mus.energy=0;mus.restUntil=0;mus.last=null;mus.override=null;
 mus.whaling=false;mus.whalingSince=0;mus.whalingCalm=0;mus.nextFade=0;mus.region=null;mus.latch={};mus.situation=null;mus.statementAt=-999;mus.seen=null;mus.moteSeen=false;
 mus.lastStinger=-99;mus.level=0;mus.warned=false;pendingEnds=[];played.length=0;fake.currentTime=0;mus.started=true;
 musBuild(fake,fake.destination);mus.lastTick=0;
}
function advance(seconds,{dt=.1}={}){
 for(const end=fake.currentTime+seconds;fake.currentTime<end;){fake.currentTime+=dt;musStep(fake.currentTime,dt);flush(fake.currentTime)}
}
// ---- 1. a cue plays all of its notes, in time, on its own beat grid ----
fresh();resetActive=true;
for(const id of Object.keys(SC_CUES)){
 const cue=musStartCue(id,1,{fade:.01});cue.maxLoops=1;cue.endless=false;
 played.length=0;musFeed(cue,1e6,1,{offline:true});
 const compiled=musCompiled(id),expected=compiled.events.length;
 assert.equal(played.length,expected,id+': every note is played, got '+played.length+' of '+expected);
 assert(played.every(n=>Number.isFinite(n.t)&&n.t>=1-1e-9),id+': finite start times');
 const end=1+compiled.beats*60/SC_CUES[id].bpm;
 if(SC_CUES[id].loop!==false)assert(played.every(n=>n.t<end),id+': nothing starts after the loop end');
 assert(cue.ended,id+': a one-pass cue ends');
}
// ---- 2. swing delays off-beat eighths, only where the cue asks for it ----
{
 fresh();const cue=musStartCue('lowmarket',0,{fade:.01}),e={beat:4.5,dur:.5,inst:'vibes'},straight={beat:4.5,dur:.5,inst:'vibes'};
 const swung=musEventTime(cue,e)-(4.5*cue.beatSec);
 assert(Math.abs(swung-(SC_CUES.lowmarket.swing-.5)*cue.beatSec)<1e-9,'off-beat eighths land late by the swing amount');
 assert.equal(musEventTime(cue,{beat:4,dur:.5,inst:'vibes'}),4*cue.beatSec,'on-beat notes stay put');
 assert.equal(musEventTime(cue,{beat:4.5,dur:2,inst:'strings'}),4.5*cue.beatSec,'pads never swing');
 const plain=musStartCue('opensea',0,{fade:.01});assert.equal(musEventTime(plain,e),4.5*plain.beatSec,'straight cues do not swing');
}
// ---- 3. danger layers the combat cues ----
fresh();
const count=(id,energy)=>{const cue=musStartCue(id,1,{fade:.01});cue.maxLoops=1;cue.endless=false;played.length=0;musFeed(cue,1e6,energy,{offline:true});return played.length};
for(const id of ['hunted','leviathan','whaling','caldera']){
 const low=count(id,0),mid=count(id,.25),high=count(id,1);
 assert(low<mid&&mid<high,id+': more layers as danger rises ('+low+' < '+mid+' < '+high+')');
 assert(low>200,id+': the base groove is always there');
}
assert.equal(count('title',0),count('title',1),'exploration cues do not change with danger');
resetActive=false;
// ---- 4. the game state chooses the cue ----
const pickFor=(override,mood)=>{fresh();mus.override=override;mode=mood||'play';advance(1);const id=mus.cue&&mus.cue.id;mode='play';return id};
assert.equal(pickFor({mood:'calm'}),'lowmarket','city -> Lowmarket');
assert.equal(pickFor({mood:'surface'}),'title','the surface plays the main theme (the title cue)');
assert.equal(pickFor({mood:'shallows'}),'opensea','sunlit shallows -> Open Sea');
assert.equal(pickFor({mood:'abyss'}),'abyss','trench, caves and the black water -> Abyss');
assert.equal(pickFor({mood:'vault'}),'ledger','Directorate Vault -> Ledger');
assert.equal(pickFor({mood:'wreck'}),'lostchoir','wreck fields and low health -> the hymn of The Lost Choir');
assert.equal(pickFor({mood:'deep'}),'deep','open deep water -> The Deep');
assert.equal(pickFor({mood:'choir'}),'lostchoir','Lost Choir -> Lost Choir');
assert.equal(pickFor({mood:'menu'},'menu'),'title','menu -> title');
assert.equal(pickFor({mood:'calm',danger:.9}),'hunted','danger -> Hunted');
assert.equal(pickFor({mood:'surface',danger:0,whaling:60}),'whaling','a whaling hunt nearby -> Harpoons');
assert.equal(pickFor({mood:'calm',danger:.9,whaling:60}),'whaling','the hunt outranks Hunted');
assert.equal(pickFor({mood:'calm',danger:.9,boss:true}),'leviathan','boss -> Leviathan');
assert.equal(pickFor({mood:'win'},'win'),'finale','victory -> finale');
assert.equal(pickFor({mood:'volcano'}),'ashfall','volcanic waters -> Ashfall');
assert.equal(pickFor({mood:'volcano',danger:.9}),'caldera','danger in the volcanic waters -> Caldera');
assert.equal(pickFor({mood:'volcano',danger:.9,boss:true}),'leviathan','a boss still outranks Caldera');
// ---- the mood follows the player's position: one cue per part of the map ----
{
 fresh();const keep={x:p.x,y:p.y,z:p.z,time,health,vitality};
 const at=(x,y,z)=>{p.x=x;p.y=y;p.z=z;mus.region=null;mus.latch={};return musMoodName()};
 const day=()=>{time=(.5-.14)*dayLength},night=()=>{time=(.9-.14)*dayLength};
 const scan=(pred,x0,x1,z0,z1,step)=>{for(let x=x0;x<=x1;x+=step)for(let z=z0;z<=z1;z+=step){p.x=x;p.z=z;mus.region=null;if(pred(musRegion()))return [x,z]}return null};
 day();
 // the surface plays the main theme anywhere, and hysteresis keeps it from flickering at the waterline
 assert.equal(at(0,seaLevel+3,300),'surface','airborne over the water');
 assert.equal(at(0,seaLevel-2,300),'surface','just under the waterline');
 assert.equal(at(0,seaLevel-9,20),'calm','nine units down inside the district is the city');
 mus.latch={};p.y=seaLevel-2;assert.equal(musMoodName(),'surface');p.y=seaLevel-9;assert.equal(musMoodName(),'surface','still the surface at 9 units (hysteresis band 4..14)');
 p.y=seaLevel-16;assert.notEqual(musMoodName(),'surface','dived below the band');p.y=seaLevel-9;assert.notEqual(musMoodName(),'surface','and back in the band it stays underwater');
 p.y=seaLevel-2;assert.equal(musMoodName(),'surface','only surfacing again brings the main theme back');
 // the drowned district, sector by sector (z bands of the chapters)
 assert.equal(at(0,60,20),'calm','Lowmarket');assert.equal(at(0,60,130),'calm','Pump Exchange');assert.equal(at(0,60,210),'calm','Habitation Block');
 assert.equal(at(0,60,290),'deep','Cable Yard');assert.equal(at(0,60,370),'deep','Freight Transit');
 assert.equal(at(0,60,455),'vault','Directorate Vault');
 // north of the Vault: the volcanic waters
 const volc=scan(r=>r.volc,-1200,1200,520,1600,48);assert(volc,'some water north of the Vault is volcanic');
 assert.equal(at(volc[0],40,volc[1]),'volcano','volcanic waters -> Ashfall mood');
 assert.notEqual(at(volc[0],seaLevel-1,volc[1]),'volcano','the surface above it is the main theme');
 // open water by zone, biome and depth
 const wreck=scan(r=>r.sea&&r.zone===3&&r.biome!=='trench'&&!r.volc,-1500,1500,-1500,1500,64);
 assert(wreck,'wreck water exists');assert.equal(at(wreck[0],60,wreck[1]),'wreck','wreck field -> Lost Choir hymn');
 const trench=scan(r=>r.sea&&r.biome==='trench'&&!r.volc,-3000,3000,-3000,3000,96);
 assert(trench,'trench water exists');assert.equal(at(trench[0],60,trench[1]),'abyss','trench -> Abyss');
 const reef=scan(r=>r.sea&&(r.biome==='turtle'||r.biome==='kelp')&&r.zone!==1&&r.zone!==3&&r.zone!==4&&!r.volc,-3000,3000,-3000,3000,96);
 assert(reef,'a bright reef or kelp biome exists');
 assert.equal(at(reef[0],70,reef[1]),'shallows','reef shallows by day -> Open Sea');
 night();assert.equal(at(reef[0],70,reef[1]),'deep','the same water at night -> The Deep');day();
 assert.equal(at(reef[0],18,reef[1]),'abyss','the black water far below the shelf -> Abyss');
 const open=scan(r=>r.sea&&r.biome==='mixed'&&r.zone===0&&!r.volc,-3000,3000,-3000,3000,96);
 assert(open,'open water exists');assert.equal(at(open[0],40,open[1]),'deep','open blue below the sunlit band -> The Deep');
 // moments: low health, a conversation, a rescue convoy
 p.x=reef[0];p.z=reef[1];p.y=70;vitality=6;health=1;mus.region=null;mus.latch={};assert.equal(musMoodName(),'wreck','low health -> the lament');
 health=2;assert.equal(musMoodName(),'wreck','still low at 33% (hysteresis)');health=4;assert.equal(musMoodName(),'shallows','recovered above 55%');
 health=keep.health;vitality=keep.vitality;
 mus.situation={kind:'talk',until:1e9};assert.equal(musMoodName(),'calm','a conversation keeps the human Lowmarket theme');mus.situation=null;
 time=keep.time;Object.assign(p,{x:keep.x,y:keep.y,z:keep.z});mus.region=null;mus.latch={};
}
// from exploration to the volcano: Ashfall takes over on a bar line, no hard cut
{
 fresh();mus.override={mood:'deep',danger:0};advance(2);const deep=mus.cue;assert.equal(deep.id,'deep');
 mus.override={mood:'volcano',danger:0};advance(40);
 assert.equal(mus.cue.id,'ashfall','entering the volcanic waters crossfades to Ashfall');
 assert(deep.stopAt!==null&&mus.cue.start===deep.stopAt,'at the old cue\u2019s bar line');
}
// combat inside the volcano uses Caldera, and leaving it returns to Hunted elsewhere
{
 fresh();mus.override={mood:'volcano',danger:0};advance(2);mus.override={mood:'volcano',danger:.9};advance(2);
 assert.equal(mus.cue.id,'caldera');mus.override={mood:'calm',danger:.9};advance(2);assert.equal(mus.cue.id,'hunted','outside the volcano combat is Hunted again');
}
// ---- 5. a fight crossfades on a bar boundary, then the music breathes and rests ----
{
 fresh();mus.override={mood:'calm',danger:0};advance(2);const city=mus.cue;assert.equal(city.id,'lowmarket');
 advance(6);const before=fake.currentTime;
 mus.override={mood:'calm',danger:.9};advance(2);
 assert.equal(mus.cue.id,'hunted','combat cue takes over');
 assert(city.stopAt!==null&&mus.cue.start===city.stopAt,'the new cue starts exactly where the old one stops');
 const barSec=city.compiled.bpb*city.beatSec,bars=(city.stopAt-city.start)/barSec;
 assert(Math.abs(bars-Math.round(bars))<1e-6,'the switch lands on a bar line of the old cue');
 assert(city.stopAt>=before-.01,'it never cuts the old cue in the past');
 assert(mus.fading.some(f=>f.cue===city),'the old cue is kept alive to fade out');
 assert(!played.some(n=>n.t>=city.stopAt&&n.inst==='bass'&&n.t<mus.cue.start),'the old cue stops scheduling at the switch');
 // the fight ends
 mus.override={mood:'calm',danger:0};
 let quiet=false,restLength=0;
 for(let i=0;i<400&&!quiet;i++){advance(.1);if(mus.cue===null){quiet=true;restLength=mus.restUntil-fake.currentTime}}
 assert(quiet,'after the fight the music breathes out and rests');
 // the rest is 6-12 s after the next bar line, so allow up to one bar of the old cue on top
 assert(restLength>=5.5&&restLength<=12.5+barSec,'the rest after a fight is a few seconds, saw '+restLength.toFixed(1));
 advance(restLength+3);assert(mus.cue!==null&&!mus.cue.def.combat,'then an exploration cue resumes');
}
// ---- 5b. music is reserved by function: exploration cues never fight, combat cues only fight ----
{
 const moods=Object.keys(SC_POOLS);
 for(const m of moods){
  const combat=SC_COMBAT_MOODS.includes(m);
  for(const id of SC_POOLS[m])assert.equal(!!SC_CUES[id].combat,combat,m+' pool holds '+id+' ('+(combat?'combat':'exploration')+' only)');
 }
 fresh();
 for(const m of moods.filter(m=>!SC_COMBAT_MOODS.includes(m)))for(let i=0;i<40;i++){mus.last=null;assert(!SC_CUES[musPick(m,Math.random)].combat,m+' never picks a combat cue')}
 for(const m of ['calm','shallows','deep','abyss','wreck','vault','volcano','surface','happy','menu']){
  fresh();mus.override={mood:m,danger:0};advance(40);assert(mus.cue&&!mus.cue.def.combat,m+': no combat cue without danger')
 }
 for(const [mood,cue] of [['calm','hunted'],['deep','hunted'],['abyss','hunted'],['vault','hunted'],['volcano','caldera'],['surface','hunted']]){
  fresh();mus.override={mood,danger:.9};advance(4);assert.equal(mus.cue.id,cue,mood+' + fight -> '+cue);assert(mus.cue.def.combat)
 }
 fresh();mus.override={mood:'deep',danger:.9,boss:true};advance(4);assert.equal(mus.cue.id,'leviathan','boss fights have their own cue');
 fresh();mus.override={mood:'deep',danger:.9,whaling:true};advance(4);assert.equal(mus.cue.id,'whaling','a whaling ship has its own cue');
}
// ---- 5c. combat hysteresis: a flicker of danger does not start a fight, and a lull does not end one at once ----
{
 fresh();mus.override={mood:'deep',danger:0};advance(2);assert(!mus.cue.def.combat);
 mus.override={mood:'deep',danger:.2};advance(5);assert(!mus.combat&&!mus.cue.def.combat,'mild danger is not a fight');
 mus.override={mood:'deep',danger:.9};advance(3);assert(mus.combat&&mus.cue.id==='hunted','danger above .4 starts the fight');
 mus.override={mood:'deep',danger:.3};advance(10);assert(mus.combat&&mus.cue.id==='hunted','danger between .15 and .4 keeps the fight going');
 mus.override={mood:'deep',danger:0};advance(2);assert(mus.combat&&mus.cue&&mus.cue.id==='hunted','a 2 s lull keeps the fight cue');
 mus.override={mood:'deep',danger:.9};advance(6);assert(mus.cue.id==='hunted','danger returning in the grace window does not restart it');
 mus.override={mood:'deep',danger:0};advance(40);assert(!mus.combat&&(!mus.cue||!mus.cue.def.combat),'a real lull ends the fight');
}
// ---- 5d. the main theme: menu, surface, and a brief statement when something happy is found ----
{
 const prevMode=mode;
 fresh();mode='menu';advance(2);assert.equal(mus.cue.id,'title','the main menu plays the main theme');
 mode='play';mus.override={mood:'deep',danger:0};advance(2);
 // pause-to-menu while an area cue plays hands back to the theme on a bar line
 fresh();mus.override={mood:'deep',danger:0};advance(2);assert.equal(mus.cue.id,'deep');mode='menu';mus.override=null;advance(1);const d=mus.cue;advance(4);
 assert.equal(mus.cue.id,'title','back to the menu: the main theme returns');mode='play';
 // surfacing while the sea is resting brings the theme in without waiting out the rest
 fresh();mus.override={mood:'deep',danger:0};advance(2);mus.cue.ended=true;mus.cue.endTime=fake.currentTime;advance(1);assert(mus.cue===null&&mus.restUntil>fake.currentTime+20,'resting underwater');
 mus.override={mood:'surface',danger:0};advance(2);assert.equal(mus.cue&&mus.cue.id,'title','the surface plays the main theme at once');
 // a happy find: eight bars of the theme, then the area's own cue
 fresh();mus.override={mood:'shallows',danger:0};advance(2);assert.equal(mus.cue.id,'opensea');advance(31);
 mus.override={mood:'shallows',danger:0,happy:true};advance(4);const st=mus.cue;assert.equal(st.id,'title','a happy discovery states the main theme');assert(st.statement);
 mus.override={mood:'shallows',danger:0};
 const bars=8*st.compiled.bpb*st.beatSec;advance(bars+4);
 assert.equal(mus.cue.id,'opensea','the statement hands back to the area theme');assert(mus.cue.start-st.start<bars+8,'after about eight bars');
 mus.override={mood:'shallows',danger:0,happy:true};advance(40);assert.notEqual(mus.cue&&mus.cue.id,'title','no second statement inside the cool-down');
 mus.override={mood:'shallows',danger:0};advance(MUS_STATEMENT.cool);mus.override={mood:'shallows',danger:0,happy:true};advance(4);assert.equal(mus.cue.id,'title','after the cool-down it can happen again');
 // never in danger, never at the surface or in the volcano
 for(const m of ['volcano','surface']){fresh();mus.override={mood:m,danger:0,happy:true};advance(40);assert(!(mus.cue&&mus.cue.statement),m+': no statement')}
 fresh();mus.override={mood:'deep',danger:.9,happy:true};advance(6);assert.equal(mus.cue.id,'hunted','no happy statement in a fight');
 // interacting with Mote or a pod is a happy situation; with a shrimp, a conversation
 fresh();musInteracted('mote');assert(musSituationIs('happy',fake.currentTime));musInteracted('briefing');assert(musSituationIs('talk',fake.currentTime));
 mode=prevMode;
}
// ---- 5e. different parts of the map really do play different cues ----
{
 fresh();const cues=new Set();
 for(const m of ['calm','deep','vault','volcano','abyss','wreck','shallows','surface']){mus.last=null;cues.add(musPick(m,()=>0))}
 assert.equal(cues.size,8,'every part of the map has its own cue');
}
// ---- 6. exploration cues rest between plays; the menu never does ----
{
 fresh();mus.override={mood:'surface',danger:0};advance(1);const sea=mus.cue;
 const length=sea.loopSec*(sea.def.plays||1);
 advance(length+2);
 assert(mus.cue===null,'an exploration cue ends after its plays');
 assert(mus.restUntil>=sea.endTime+26,'and rests for at least 26 s before the next');
 fresh();mus.override={mood:'menu'};mode='menu';advance(1);const title=mus.cue;advance(title.loopSec*2.2);
 assert(mus.cue===title&&title.loops>=2,'the menu theme loops without resting');mode='play';
}
// ---- 7. stingers duck the cue; death takes over; they are rate limited ----
{
 fresh();mus.override={mood:'calm',danger:0};advance(3);
 const ducks=[];const setTarget=mus.duck.gain.setTargetAtTime.bind(mus.duck.gain);mus.duck.gain.setTargetAtTime=(v,t,k)=>{ducks.push(v);setTarget(v,t,k)};
 musicStinger('levelup');assert(mus.fading.some(f=>f.cue.id==='levelup'),'the stinger plays');assert(ducks[0]<1&&ducks.at(-1)===1,'the cue is ducked under it, then recovers');
 const n=mus.fading.length;musicStinger('discovery');assert.equal(mus.fading.length,n,'stingers are rate limited');
 fake.currentTime+=4;musicStinger('death');
 assert(mus.cue===null,'death stops the current cue');assert(mus.restUntil>fake.currentTime+10,'and the score stays quiet afterwards');
}
// ---- 8. every voice is released ----
{
 fresh();mus.override={mood:'calm',danger:.9};advance(60);
 mus.override={mood:'calm',danger:0};advance(40);flush(fake.currentTime+30);
 for(const f of mus.fading)musFeed(f.cue,1e9,0,{offline:true});flush(fake.currentTime+60);
 assert(mus.active<30,'voices are released, '+mus.active+' left');
}
// ---- 9. volume, mute, pause ----
mus.override=null;preferences.volume=.8;preferences.musicVolume=.5;muted=false;mode='play';
assert(Math.abs(musTarget()-.4)<1e-9,'master x music volume');
preferences.musicVolume=0;assert.equal(musTarget(),0,'music volume zero');preferences.musicVolume=.5;
mode='pause';assert(Math.abs(musTarget()-.14)<1e-9,'ducked while paused');mode='menu';assert(Math.abs(musTarget()-.34)<1e-9,'menu level');mode='play';
muted=true;assert.equal(musTarget(),0,'muted');muted=false;
assert.equal(defaultSettings.musicVolume,.7);
// ---- 10. nothing explodes without audio ----
mus.started=false;audio=null;startMusic();assert.equal(mus.started,false,'no audio context, no music, no error');
console.log('Passed music engine: every cue plays every note, swing, danger layers, adaptive cue choice, bar-line crossfades, rests, stingers, voice release');
`,sandbox);
const html=read('index.html');assert(/id="musicVolume"/.test(html),'music slider in settings');
