'use strict';
// Sola, Mote and UI sound (dist/src/sfx-sola.js).
//  A. every registered design builds for every variant: finite, peak <= .9, audible, sane length, variants differ;
//  B. the trigger logic in a small sandbox with the real engine and the Web Audio mock: hurt scales with the wound, the heartbeat
//     starts under 25 % air, pearls climb a scale, tones are routed, splashes, echoes, the delegated UI listener;
//  C. the same wiring in the full game (every script from index.html in one context).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadSfx,createAudioMock}=require('./audio-mock.cjs');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');

// ---- coverage: every event from the brief and the sound(s) that serve it ---------------------------------------------------
const coverage={
 'swim strokes (idle, cruise, sprint, rise, dive, turn)':['sola.stroke.idle','sola.stroke.cruise','sola.stroke.sprint','sola.stroke.rise','sola.stroke.dive','sola.turn'],
 'water entering and leaving, dripping':['sola.splash.big','sola.splash.small','sola.plunge','sola.drip'],
 'breathing: exhale, surfacing gasp, low air, drowning':['sola.exhale','sola.gasp','sola.heart','sola.pressure','sola.airwarn','sola.drown'],
 'stamina exhausted and recovered':['sola.tired','sola.recover'],
 'collisions, scraping, Mote bump, scarf, deep creak':['sola.bump.rock','sola.bump.metal','sola.bump.coral','sola.bump.sand','sola.scrape','mote.bump','sola.scarf','sola.creak'],
 'vocalisations: curious, happy, alarm, effort, content, sad, call for Mote':['sola.v.curious','sola.v.happy','sola.v.alarm','sola.v.effort','sola.v.content','sola.v.sad','sola.v.call'],
 'echolocation: clicks, one return per kind, the ping bell and whale':['sola.clicks','sola.echo.loot','sola.echo.danger','sola.echo.structure','sola.echo.bell','sola.echo.whale'],
 'hurt by 1 / 2 / 3+ hearts':['hurt','sola.hurt1','sola.hurt2','sola.hurt3'],
 'shield: raise, hit, break, parry, guard, roll, perfect, warnings':['shieldUp','shieldHit','shieldBreak','parry','guardClink','roll','sola.perfect','warn','warnHot'],
 'heal, level up, death and respawn':['heal','sola.levelup','levelRing','sola.death','sola.respawn'],
 'pickups: pearl, glowstar, salvage, ore, crate, relay, buoy, mooring, harbour, relic, recorder, door, E':['pick.pearl','pick.glowstar','pick.salvage','pick.ore','crate','relay','buoy','pick.moor','pick.harbour','pick.relic','pick.record','pick.door','ui.interact'],
 'Mote: greeting, loot, shield, disrupt, hungry, idle, found, bump':['mote.greet','mote.loot','mote.shield','mote.disrupt','mote.hungry','mote.idle','mote.found','mote.bump'],
 'NPC talk blips':['npc.talk.human','npc.talk.turtle','npc.talk.dolphin'],
 'quests, journal, map, marker, badge, compass':['ui.quest.start','ui.quest.done','ui.page','ui.map.open','ui.map.close','ui.marker','ui.badge','ui.compass'],
 'UI: hover, press, primary, toggle, slider, menu, tab, slot, equip, use, skill, denied, pause, voyage, lesson, toast, lock':
  ['ui.hover','ui.press','ui.primary','ui.toggle.on','ui.toggle.off','ui.tick','ui.open','ui.close','ui.tab','ui.slot','ui.equip','ui.use','ui.skill','ui.denied','ui.pause','ui.unpause','ui.voyage','ui.lesson','ui.toast','ui.lock.on','ui.lock.off']
};

// ---------------------------------------------------------------------------------------------------------------------
// A. designs
// ---------------------------------------------------------------------------------------------------------------------
const lib=loadSfx({files:['src/sfx-sola.js']});
const names=lib.run('SOLA_SOUNDS');
assert(names.length>=100,'a full set is registered, saw '+names.length);
assert.equal(new Set(names).size,names.length,'no name is registered twice');
for(const [what,list] of Object.entries(coverage))for(const n of list)assert(names.includes(n),what+': '+n+' is registered');
for(const n of ['hurt','heal','roll','shieldUp','shieldHit','shieldBreak','parry','guardClink','warn','warnHot','crate','relay','buoy','levelRing'])
 assert(lib.run(`sfxHas(${JSON.stringify(n)})`),'the legacy name '+n+' is overridden');
const render=lib.run('(name,variant)=>{const r=sfxSynth(name,variant);return {rate:r.rate,channels:r.channels,spec:sfxState.registry.get(name)}}');
const diff=(a,b)=>{let d=0;for(let i=0;i<Math.min(a.length,b.length);i+=5)d+=Math.abs(a[i]-b[i]);return d};
let built=0;
const peaks={};
for(const name of names){
 const first=render(name,0),spec=first.spec,rate=first.rate,rendered=[];
 assert(spec.variants>=1&&spec.variants<=5,name+' has 1-5 variants');
 assert(['sfx','voice','amb','ui'].includes(spec.bus),name+' has a bus');
 if(spec.bus==='ui')assert(spec.priority>=8,name+': UI sounds must not be stolen');
 for(let v=0;v<spec.variants;v++){
  const r=v===0?first:render(name,v);
  rendered.push(r.channels[0]);built++;
  for(const ch of r.channels){
   let peak=0;
   for(let i=0;i<ch.length;i++){const a=Math.abs(ch[i]);assert(Number.isFinite(ch[i]),name+' finite');if(a>peak)peak=a}
   assert(peak<=.9,name+'#'+v+' peak '+peak.toFixed(2));
   assert(peak>.12,name+'#'+v+' is audible, peak '+peak.toFixed(2));
   peaks[name]=Math.max(peaks[name]||0,peak);
   // no click at the start or the end
   assert(Math.abs(ch[0])<.05&&Math.abs(ch[ch.length-1])<.05,name+'#'+v+' starts and ends silent');
  }
  const seconds=r.channels[0].length/rate;
  assert(seconds>=spec.dur*.85&&seconds<=spec.dur*1.15+.05,name+' length '+seconds.toFixed(2)+' s vs dur '+spec.dur);
  assert(seconds<=4.2&&seconds>=.08,name+' has a sane length');
 }
 if(spec.variants>1)for(let v=1;v<spec.variants;v++)assert(diff(rendered[0],rendered[v])>1e-3,name+': variant '+v+' differs from variant 0');
}
// Loudness staging: UI is quiet, Sola's voice is soft, hurt is prominent.
const ui=names.filter(n=>n.startsWith('ui.')),louder=name=>peaks[name];
assert(ui.every(n=>louder(n)<=.55),'UI sounds are quiet');
assert(louder('sola.hurt3')>=.8&&louder('hurt')>=.8,'hurt is prominent');
assert(louder('sola.v.content')<=.5&&louder('sola.v.curious')<=.6,'calm calls are soft');

// ---------------------------------------------------------------------------------------------------------------------
// B. triggers in a small sandbox
// ---------------------------------------------------------------------------------------------------------------------
const handlers=[];
const calls=[];
const stubs=`
 let health=10,vitality=10,breath=1,stamina=100,pearls=0,swimSpeed=0,swimYaw=0,airborne=false,metersPerUnit=5,tutorialActive=false,rolling=false,sprinting=false,
  surveyMode=0,foundRecords=[],progress=[{rescued:false,briefed:false}],buddy={x:3,y:50,z:0},moteFound=true,packTab='supplies',toastTimer=0,
  attack=null,chargeAge=null,hurt=0,pulse=null,enemies=[],markers=[],questBadges=new Map(),objective=null;
 const moteHere=()=>moteFound,near=()=>false;
 function damage(source='combat',amount=1){if(globalThis.__absorb)return true;health=Math.max(0,health-amount);return true}
 function sprayBurst(x,y,z,dx,dy,dz,power,type,audible=true){legacySpray.push([type,audible])}
 function waterSound(at,hz,end){legacyWater.push([hz,end])}
 function soundEcho(e){legacyEcho.push(e)}
 function belugaClicks(){legacyClicks++}
 function echoMarkerKind(e){return e.kind||''}
 function announce(message,seconds=2.7){}
 function musicStinger(id){}
 function overlay(next){const was=mode;mode=next}
 function addMarker(spec){if(markers.some(m=>m.id===spec.id))return markers.find(m=>m.id===spec.id);markers.push(spec);return spec}
 function setQuestBadge(spec){const known=questBadges.has(String(spec.id));const e={id:spec.id,kind:spec.kind,isNew:!known};questBadges.set(String(spec.id),e);return e}
 function setPackTab(tab){packTab=tab}
 function addOre(i,n=1){return i<3?' · +'+n+' ore':''}
 function target(){return globalThis.__target||''}
 function interact(){if(globalThis.__talk)announce('hello',3)}
 function tailWhip(){}
 function playHealAnim(){}
 function dashSound(){}
 function faceCourse(){}
 const legacySpray=[],legacyWater=[];let legacyEcho=[],legacyClicks=0;
`;
const doc={addEventListener(type,fn,capture){handlers.push({type,fn,capture})}};
const env=loadSfx({files:[],globals:{document:doc}});
vm.runInContext(stubs,env.context);
vm.runInContext(read('src/sfx-sola.js'),env.context,{filename:'sfx-sola.js'});
const run=env.run,sandbox=env.sandbox;
// Spy on the engine: record every play with its options.
run(`globalThis.__plays=[];{const real=sfx,realUI=sfxUI;
 globalThis.sfx=function(name,pos,o){if(!(o&&o.bus==='ui'))__plays.push({name,pos,o:o||{}});return real(name,pos,o)};
 globalThis.sfxUI=function(name,o){__plays.push({name,pos:null,o:o||{},ui:true});return realUI(name,o)}}`);
const plays=()=>run('__plays');
const clear=()=>run('__plays.length=0;solaSfx.log.length=0');
const names2=()=>Array.from(plays(),x=>x.name);
const advance=(seconds,step=.05)=>{for(let t=0;t<seconds-1e-9;t+=step){env.mock.advance(step);run(`time+=${step};solaTick()`)}};
const tickReady=()=>{run('time+=100;solaSt.ready=false;solaTick();');clear()};

// wrapped game functions
const wrapped=Array.from(run('solaSfx.wrapped'));
for(const n of ['oceanVoices','tone','waterSound','sprayBurst','damage','musicStinger','soundEcho','belugaClicks','overlay','announce','interact','addMarker','setQuestBadge','setPackTab','addOre'])
 assert(wrapped.includes(n),'wrapped '+n);

// -- hurt scales with the wound
for(const [amount,expect] of [[1,'sola.hurt1'],[2,'sola.hurt2'],[3,'sola.hurt3'],[5,'sola.hurt3']]){
 run('health=10;time+=5');tickReady();
 run(`damage('combat',${amount})`);
 assert(names2().includes(expect),'damage '+amount+' plays '+expect+', saw '+names2());
}
{
 clear();run('health=10;time+=5');run("damage('drowning',2)");
 assert(names2().includes('sola.drown'),'drowning gurgles');
 assert(!names2().some(n=>n.startsWith('sola.hurt')),'drowning has its own sound');
 // an absorbed hit (health unchanged) is silent
 clear();run('time+=5;health=10');run("globalThis.__absorb=true;damage();globalThis.__absorb=false");
 assert(!names2().some(n=>n.startsWith('sola.hurt')),'an absorbed hit does not hurt');
 // near death adds an alarm cry
 clear();run('health=3;time+=20');run("damage('combat',1)");
 assert(names2().includes('sola.hurt1'),'still hurts');
 assert(plays().some(x=>x.name==='sola.v.alarm'&&x.o.delay>0),'a cry for help when nearly dead');
 run('health=10');
}
// -- low air: heartbeat starts below 25 % and speeds up; nothing above
{
 run('breath=.5;health=10;p.y=50;time+=10');tickReady();advance(4);
 assert(!names2().includes('sola.heart'),'no heartbeat with air to spare');
 clear();run('breath=.2');advance(5);
 const slow=names2().filter(n=>n==='sola.heart').length;
 assert(slow>=3,'heartbeat starts under 25 % air, saw '+slow);
 clear();run('breath=.04;time+=3');advance(5);
 const fast=names2().filter(n=>n==='sola.heart').length;
 assert(fast>slow,'it speeds up as the breath runs out ('+slow+' -> '+fast+')');
 assert(names2().includes('sola.pressure'),'muffled pressure under the heartbeat');
 clear();run('breath=0;time+=3');advance(3);
 assert(names2().filter(n=>n==='sola.heart').length>=6,'at zero air it races');
 run('breath=1');
}
// -- pearls climb a major scale while she keeps collecting, and start over after a pause
{
 run('breath=1;health=10;pearls=0;time+=10');tickReady();
 for(let i=0;i<4;i++){run('pearls++');advance(.5)}
 const rates=plays().filter(x=>x.name==='pick.pearl').map(x=>x.o.rate);
 assert.equal(rates.length,4,'one ping per pearl');
 assert(rates[0]===1&&rates[1]>rates[0]&&rates[2]>rates[1]&&rates[3]>rates[2],'the pings climb: '+rates.map(r=>r.toFixed(3)));
 assert(Math.abs(rates[3]/rates[0]-2**(5/12))<1e-9,'on a major scale');
 clear();advance(3);run('pearls++');advance(.1);
 assert.equal(plays().find(x=>x.name==='pick.pearl').o.rate,1,'the scale starts over after a pause');
 clear();run('pearls+=6');advance(.1);
 assert(names2().includes('pick.salvage'),'a big haul sounds heavier');
 clear();run('solaSt.healAt=time;pearls++');advance(.05);
 assert(!names2().includes('pick.pearl'),'a glowstar is a heal, not a pearl');
}
// -- legacy beeps are routed to real sounds
{
 tickReady();
 run('tone(525,1050,.28)');assert.equal(plays().length,0,'the glowstar beep is silenced (the heal plays)');
 const before=env.mock.created.Oscillator||0;
 run('tone(123,456,.3)');assert.equal(plays().length,0);assert((env.mock.created.Oscillator||0)>before,'an unknown beep still plays as before');
 run('tone(450,880,.2)');assert(names2().includes('sola.perfect'),'perfect dodge');
 run('tone(820,560,.11,.028)');assert(plays().some(x=>x.name==='ui.lock.off'&&x.ui),'lock release is a UI sound');
 clear();run('tone(480,970,.42)');assert(names2().includes('sola.levelup'),'level up shimmer');
 assert(plays().some(x=>x.name==='sola.v.happy'&&x.o.delay>0),'and a happy trill after it');
 clear();run('tone(460,920,.22)');assert(names2().includes('ui.skill'),'skill learned');
 clear();run('tone(620+90*2,1100,.3,.05)');assert(names2().includes('pick.pearl'),'wildcard routes by end pitch and length');
 clear();run('mode="menu"');run('tone(450,880,.2)');assert.equal(plays().length,0,'no world sounds outside play');run('mode="play"');
}
// -- water: breach out, plunge in, a gasp when she surfaces, the air gauge warning
{
 tickReady();
 run('p.vy=5');run("sprayBurst(0,100,0,0,1,0,1.2,'breach')");
 assert(names2().includes('sola.splash.big'),'breaching');
 assert.equal(run('legacySpray.at(-1)')[1],false,'the old splash sound is silenced');
 clear();run('p.vy=-8');run("sprayBurst(0,100,0,0,1,0,1.2,'breach')");
 assert(names2().includes('sola.plunge'),'re-entry');
 clear();run("sprayBurst(0,100,0,0,1,0,1,'impact')");assert.equal(plays().length,0);assert.equal(run('legacySpray.at(-1)')[1],true,'other sprays are untouched');
 clear();run('time+=30;solaSt.minBreath=.05');run('waterSound(p,1840,480,.66,.07)');
 const gasp=plays().find(x=>x.name==='sola.gasp');
 assert(gasp&&gasp.o.vol>.8,'a hard gasp after a long dive');
 assert(plays().some(x=>x.name==='sola.v.content'&&x.o.delay>1),'a relieved call after it');
 assert.equal(run('legacyWater.length'),0,'the old whoosh is gone');
 clear();run('solaSt.minBreath=.9;time+=5');run('waterSound(p,1840,480,.66,.07)');
 assert(plays().find(x=>x.name==='sola.gasp').o.vol<.6,'an easy breath is gentle');
 clear();run('waterSound(p,490,360,.32,.11,true)');assert(names2().includes('sola.airwarn'),'low-air warning');
 clear();run('waterSound({x:3,y:5,z:5},100,100,.3,.1)');assert.equal(plays().length,0);assert.equal(run('legacyWater.length'),1,'other water sounds pass through');
 // dripping follows the breach
 clear();run('p.y=run_surface_y()'.replace('run_surface_y()','seaLevel+.5'));run('solaSt.dripUntil=time+3;solaSt.nextDrip=time');advance(1);
 assert(names2().includes('sola.drip'),'drips after leaving the water');
 run('p.y=50');
}
// -- echolocation
{
 tickReady();
 run('belugaClicks()');assert(names2().includes('sola.clicks'),'the click train');assert.equal(run('legacyClicks'),0);
 for(const [e,expect] of [[{fix:{x:5,y:50,z:5},item:{hp:3}},'sola.echo.danger'],[{fix:{x:5,y:50,z:5},item:{},kind:'loot'},'sola.echo.loot'],[{fix:{x:5,y:50,z:5},item:{},kind:'structure'},'sola.echo.structure']]){
  clear();vm.runInContext('globalThis.__e='+JSON.stringify(e),env.context);run('soundEcho(__e)');
  const hit=plays().find(x=>x.name===expect);
  assert(hit&&hit.pos&&hit.pos.x===5,'the return sounds from where it came: '+expect);
 }
 clear();run('soundEcho({fix:{x:5,y:90,z:5},item:{},kind:"loot"})');
 assert(plays()[0].o.rate>1,'a contact above her sounds higher');
 clear();run('soundEcho({fix:{x:5,y:10,z:5},item:{},kind:"loot"})');assert(plays()[0].o.rate<1,'a contact below sounds lower');
}
// -- stamina, rolling, bumping, the surface
{
 run('p.vx=0;p.vy=0;p.vz=0;time+=5;stamina=100');tickReady();
 run('stamina=2');advance(.1);assert(names2().includes('sola.tired'),'exhausted');
 clear();run('stamina=10');advance(.1);assert(!names2().includes('sola.recover'),'not yet');
 run('stamina=50');advance(.1);assert(names2().includes('sola.recover'),'recovered');
 clear();let grunts=0;for(let i=0;i<30;i++){run('time+=.9;rolling=true');advance(.05);run('rolling=false');advance(.05);}
 grunts=names2().filter(n=>n==='sola.v.effort').length;assert(grunts>=5,'effort grunts on rolls, saw '+grunts);
 run('time+=10');tickReady();run('solaSt.nextBump=0;p.vx=8;p.vz=0;p.vy=0;swimSpeed=8');advance(.2);
 const bump=names2().find(n=>n.startsWith('sola.bump.'));assert(bump,'bumped into something');
 const bumpVol=plays().find(x=>x.name===bump).o.vol;
 clear();run('p.vx=0;swimSpeed=0');advance(.5);assert(!names2().some(n=>n.startsWith('sola.bump.')),'no bump when idle');
 // idle ripples
 run('time+=10');tickReady();advance(8);assert(names2().includes('sola.stroke.idle'),'gentle fin ripples while idle');
 // a quiet floating call at the surface
 clear();run('time+=100;p.y=seaLevel+.1');tickReady();advance(40);assert(names2().includes('sola.v.content'),'a content whistle when floating at the surface');
 run('p.y=50');
}
// -- UI delegation
{
 const find=type=>handlers.filter(h=>h.type===type);
 for(const t of ['mouseover','click','change','input','focusin'])assert(find(t).length===1,'a delegated '+t+' listener');
 const el=(o={})=>{const e={tagName:'BUTTON',id:'',type:'button',disabled:false,classList:{contains:c=>(o.classes||[]).includes(c)},textContent:o.text||'',
  closest(){return e},matches(sel){return (o.selectors||[]).some(s=>sel.includes(s))},getAttribute(){return null},contains(x){return x===e},...o};return e};
 const fire=(type,target,extra={})=>find(type)[0].fn({type,target,...extra});
 clear();
 const plain=el(),primary=el({selectors:['.primary']}),tab=el({selectors:['[data-tab]']}),slot=el({classes:['item-slot']}),use=el({id:'itemAction',text:'Use Kelp Salve'}),equip=el({id:'itemAction',text:'Equip Frost rig'});
 for(const [target,expect] of [[plain,'ui.press'],[primary,'ui.primary'],[tab,'ui.tab'],[slot,'ui.slot'],[use,'ui.use'],[equip,'ui.equip']]){
  clear();fire('click',target);const hit=plays().find(x=>x.name===expect);assert(hit&&hit.ui,'click -> '+expect);
 }
 clear();fire('click',el({id:'play'}));assert.equal(plays().length,0,'the voyage button has its own swell');
 clear();fire('click',el({disabled:true}));assert(names2().includes('ui.denied'),'a disabled button denies');
 clear();fire('click',el({disabled:false,getAttribute:n=>n==='aria-disabled'?'true':null}));assert(names2().includes('ui.denied'),'an aria-disabled button denies');
 clear();const hover=el();fire('mouseover',hover);fire('mouseover',hover);assert.equal(names2().filter(n=>n==='ui.hover').length,1,'hover ticks once per element');
 find('mouseout')[0]&&0;fire('mouseover',el());assert.equal(names2().filter(n=>n==='ui.hover').length,2,'and again on the next one');
 clear();fire('change',el({tagName:'INPUT',type:'checkbox',checked:true}));fire('change',el({tagName:'INPUT',type:'checkbox',checked:false}));
 assert.deepEqual(names2(),['ui.toggle.on','ui.toggle.off'],'checkboxes');
 clear();fire('change',el({tagName:'SELECT',type:'select-one'}));assert.deepEqual(names2(),['ui.tab'],'selects');
 clear();fire('input',el({tagName:'INPUT',type:'range',min:'0',max:'100',value:'10'}));fire('input',el({tagName:'INPUT',type:'range',min:'0',max:'100',value:'90'}));
 const ticks=plays().filter(x=>x.name==='ui.tick');assert(ticks.length===2&&ticks[1].o.rate>ticks[0].o.rate,'sliders tick higher towards the top');
 clear();fire('click',el({tagName:'INPUT',type:'checkbox'}));assert.equal(plays().length,0,'checkboxes sound on change, not on click');
 // UI sounds also work outside play (title screen)
 clear();run('mode="menu"');fire('click',plain);assert(names2().includes('ui.press'),'the title screen has sounds too');run('mode="play"');
}
// -- other wrapped functions
{
 tickReady();
 run("overlay('pause')");assert(names2().includes('ui.pause'),'pause');
 clear();run("overlay('play')");assert(names2().includes('ui.unpause'),'resume');
 clear();run("mode='menu';overlay('play')");assert(names2().includes('ui.voyage'),'a new voyage');
 clear();run("addMarker({id:'a',x:1,y:2,z:3,kind:'loot'});addMarker({id:'a',x:1,y:2,z:3,kind:'loot'})");assert.equal(names2().filter(n=>n==='ui.marker').length,1,'a new marker pings once');
 clear();run("setQuestBadge({id:'q1',kind:'quest'});setQuestBadge({id:'q1',kind:'quest'})");assert.equal(names2().filter(n=>n==='ui.badge').length,1,'the badge slides in once');
 assert(names2().includes('ui.quest.start'),'a quest starts');
 clear();run("setPackTab('gear')");assert(names2().includes('ui.tab'),'pack tab');
 clear();run("addOre(0,2)");assert(names2().includes('pick.ore'),'ore');
 clear();run("globalThis.__target='turtle';globalThis.__talk=true;interact()");assert(names2().includes('npc.talk.turtle'),'the turtle mumbles');
 clear();run("globalThis.__target='briefing';interact()");assert(names2().includes('npc.talk.human'),'people talk');
 clear();run("globalThis.__talk=false;globalThis.__target='';interact()");assert.equal(names2().length,0,'nothing to say, nothing to hear');
 clear();run("foundRecords.push(1)");advance(.1);assert(names2().includes('pick.record'),'a recording found');
 clear();run("progress[0].briefed=true");advance(.1);assert(names2().includes('ui.quest.start'),'briefing starts a quest');
 clear();run("progress[0].rescued=true");advance(.1);assert(names2().includes('ui.quest.done'),'a rescue completes one');
 clear();run("surveyMode=1");advance(.1);run("surveyMode=0");advance(.1);assert.deepEqual(names2().filter(n=>n.startsWith('ui.map')),['ui.map.open','ui.map.close'],'the chart opens and closes');
 clear();run("musicStinger('death')");assert(names2().includes('sola.death')&&plays().some(x=>x.name==='sola.respawn'&&x.o.delay>1),'death and respawn');
 // Mote
 clear();run('time+=50');tickReady();run('buddy.x=p.x+.3;buddy.y=p.y;buddy.z=p.z;swimSpeed=5');advance(.1);
 assert(plays().some(x=>x.name==='mote.bump'&&x.pos),'Mote is bumped');
 clear();run('swimSpeed=0;time+=200');tickReady();advance(60);
 assert(names2().some(n=>n==='mote.idle'||n==='mote.hungry'),'Mote chirps now and then');
}
// -- unwrapped is safe: with the engine missing every trigger is a no-op
{
 const bare=loadSfx({files:[],globals:{document:{addEventListener(){}}}});
 vm.runInContext('function damage(){return true}',bare.context);
 vm.runInContext(read('src/sfx-sola.js'),bare.context);
 assert.doesNotThrow(()=>bare.run('solaPlay("x");solaUI("x");solaTick()'));
 const none=vm.createContext({console,Math,time:0,mode:'play'});
 assert.doesNotThrow(()=>vm.runInContext(read('src/sfx-sola.js'),none),'loads without an engine');
}

// ---------------------------------------------------------------------------------------------------------------------
// C. the game itself: every script from index.html in one context, real functions, mock audio
// ---------------------------------------------------------------------------------------------------------------------
{
 const gameSrc=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
 const sb=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
 sb.global=sb;
 vm.runInContext('const nop='+gameSrc,sb);
 const scripts=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
 assert(scripts.includes('src/sfx-sola.js'),'index.html loads the sound package');
 assert(scripts.indexOf('src/sfx-sola.js')>scripts.indexOf('src/sfx.js'),'after the engine');
 assert(scripts.indexOf('src/sfx-sola.js')>scripts.indexOf('mote.js'),'after every function it wraps');
 const sw=read('sw.js');assert(sw.includes("'src/sfx-sola.js'"),'cached for offline play');
 for(const file of scripts)vm.runInContext(read(file),sb,{filename:file});
 vm.runInContext(`worldSeed=7241;generateDistrict();reset();overlay('play');resize();`,sb);
 const mock=createAudioMock();
 sb.__mock=mock;
 vm.runInContext(`audio=__mock;muted=false;{const gate=audio.createGain();gate.connect(audio.destination);ambience={gate,bedOut:audio.createGain(),filter:audio.createBiquadFilter(),motor:audio.createOscillator(),nextMix:Infinity,heard:new WeakMap(),beds:{},sector:null,buffer:null}}`,sb);
 const g=code=>vm.runInContext(code,sb);
 const wrappedGame=Array.from(g('solaSfx.wrapped'));
 for(const n of ['oceanVoices','swimStroke','callFromSola','tone','waterSound','sprayBurst','damage','musicStinger','playHealAnim','belugaClicks','soundEcho','faceCourse','tailWhip','dashSound','announce','interact','addMarker','setQuestBadge','setMoteFound','addOre','setPackTab','overlay'])
  assert(wrappedGame.includes(n),'the real game function '+n+' is wrapped');
 g(`globalThis.__plays=[];{const real=sfx,realUI=sfxUI;globalThis.sfx=function(n,pos,o){if(!(o&&o.bus==='ui'))__plays.push({name:n,pos,o:o||{}});return real(n,pos,o)};globalThis.sfxUI=function(n,o){__plays.push({name:n,o:o||{},ui:true});return realUI(n,o)}}`);
 const gplays=()=>Array.from(g('__plays'),x=>x.name);
 const gclear=()=>g('__plays.length=0');
 g(`overlay('play');health=vitality;breath=1;p.y=seaLevel-10;`);gclear();
 g(`time+=5;damage('hazard',3)`);
 assert(gplays().includes('sola.hurt3'),'the real damage() plays the big hurt: '+gplays());
 assert(gplays().includes('hurt'),'and the game\'s own hurt foley is now the new body impact');
 gclear();g(`time+=5;health=vitality;damage('hazard',1)`);assert(gplays().includes('sola.hurt1'),'a small wound is a small cry');
 // the real tick: low air starts the heartbeat
 gclear();g(`health=vitality;pearls=0;time+=1;solaSt.ready=false;solaTick();breath=.1;p.y=seaLevel-12`);
 for(let i=0;i<60;i++){mock.advance(.1);g(`time+=.1;solaTick()`)};
 assert(gplays().filter(n=>n==='sola.heart').length>=3,'the heartbeat in the real game');
 // the real swim stroke
 gclear();g(`breath=1;mode='play';swimSpeed=6;p.vy=0;sprinting=false;swimStroke()`);assert(gplays().includes('sola.stroke.cruise'),'a real swim stroke');
 gclear();g(`sprinting=true;swimStroke()`);assert(gplays().includes('sola.stroke.sprint'),'a sprint stroke');g('sprinting=false');
 gclear();g(`swimSpeed=1;swimStroke()`);assert(gplays().includes('sola.stroke.idle'),'a gentle ripple');
 // the real echo and clicks
 gclear();g(`belugaClicks()`);assert(gplays().includes('sola.clicks'),'real echolocation clicks');
 // the real UI: dialogs wrap
 // tutorial and menu tones route through the wrapper
 gclear();g(`tone(450,880,.20)`);assert(gplays().includes('sola.perfect'),'the real tone() is routed');
 // idle call comes from the new voice system
 gclear();g(`time+=100;solaSt.nextCall=0;solaSt.nextVoice=0;attack=null;chargeAge=null;hurt=0;pulse=null;breath=1;callFromSola()`);
 assert(gplays().some(n=>n.startsWith('sola.v.')),'a real idle call is one of her voices: '+gplays());
 // every game event that names a sound resolves to something registered
 for(const n of ['hurt','heal','roll','shieldUp','shieldHit','shieldBreak','parry','guardClink','warn','warnHot','crate','relay','buoy','levelRing'])assert(g(`sfxHas(${JSON.stringify(n)})`),n+' is served by the new engine');
 // a real update loop runs without exceptions with the watcher attached
 g(`overlay('play');health=vitality;breath=1;stamina=100`);
 let errors=0;for(let i=0;i<120;i++){try{g('update(1/60)')}catch(error){errors++;if(errors===1)console.log('update error:',error.stack)}}
 assert.equal(errors,0,'the game updates cleanly with the sound watcher attached');
}
const total=names.length;
console.log('Passed sfx-sola: '+total+' designs ('+built+' variants) build and differ, '+Object.keys(coverage).length+' event groups covered, triggers fire in the sandbox and in the real game');
