'use strict';
// R dash: the barrel spiral rides the swim surge, with its own water-and-air sound; Shift keeps sprint and the in-fight roll.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
function load(settings){
 const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
 sandbox.global=sandbox;
 vm.runInContext('const nop='+env+(settings?";saved['beluga-settings']=JSON.stringify("+JSON.stringify(settings)+");":''),sandbox);
 for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g)){
  if(!fs.existsSync(path.join(__dirname,'../dist',file))){console.warn('skipping missing '+file);continue;}
  vm.runInContext(read(file),sandbox,{filename:file});
 }
 return sandbox;
}

const sandbox=load();
vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
blocked=(x,z,r,y)=>false;
const park=()=>{for(const e of enemies)if(!e.fake)Object.assign(e,{x:9000,y:20,z:9000});};
function setup(){
 time=100;mode='play';stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;lock=null;staminaDelay=0;
 hurt=0;combatAt=-99;sprintLatch=false;fighting=false;vitality=baseVitality;health=vitality;
 preferences.motion=false;preferences.quiet=false;keys.clear();
 Object.assign(p,{x:0,y:20,z:150,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});
 viewYaw=manualYaw=0;viewPitch=.34;manualPitch=0;cameraArm=9;airborne=false;swimYaw=0;
 park();shieldReset();advanceShield(0);
}
const step=(seconds,withKeys=[])=>{for(const k of withKeys)keys.add(k);for(let i=0;i<Math.round(seconds*60);i++){update(1/60);time+=1/60;}};
// ---- R starts the surge and the spiral ----
setup();
assert(!inFight(),'calm water');
const st0=stamina;
press('KeyR');keys.delete('KeyR');
assert(boost>0,'R starts the surge');
assert(stamina<st0,'R still costs stamina');
assert(dashLen>0&&dashLen===boost,'the spiral is armed with the surge length');
let peak=0,seen=0;
for(let i=0;i<40&&boost>0;i++){step(1/60);peak=Math.max(peak,Math.abs(rig.rollAngle));if(Math.abs(rig.rollAngle)>.05)seen++;}
assert(peak>1,'the body turns through a barrel spiral during the surge, saw peak '+peak.toFixed(2));
assert(seen>5,'the spiral is visible for several frames');
assert(!rolling,'R is not the Shift roll: no i-frame roll state');
step(.8);
assert.equal(boost,0);assert.equal(rig.rollAngle,0,'the body is level again after the surge');assert.equal(dashLen,0);
// ---- Reduced motion: only a small bank, no full turn ----
setup();preferences.motion=true;
press('KeyR');keys.delete('KeyR');peak=0;
for(let i=0;i<40&&boost>0;i++){step(1/60);peak=Math.max(peak,Math.abs(rig.rollAngle));}
assert(peak>0&&peak<.7,'reduced motion banks gently, peak '+peak.toFixed(2));
preferences.motion=false;
// ---- Alternates sides ----
setup();press('KeyR');keys.delete('KeyR');const s1=dashSpin;step(1);press('KeyR');keys.delete('KeyR');
assert.notEqual(dashSpin,s1,'the spiral alternates its turning direction');
// ---- Shift is unchanged: sprint when calm, no spiral ----
setup();keys.add('KeyW');
press('ShiftLeft');step(.5,['KeyW','ShiftLeft']);
assert(!rolling&&boost===0&&dashLen===0,'Shift outside a fight neither rolls nor surges');
keys.clear();
// ---- Shift in a fight is still the roll ----
setup();markCombat();press('ShiftLeft');keys.delete('ShiftLeft');
assert(rolling,'Shift in a fight still rolls');
// ---- Saving writes no dash state ----
setup();saveCampaign();assert(!/dashLen|dashSpin/.test(JSON.stringify(saved)),'no dash state is persisted');
})()`,sandbox);

// ---- Sound: R asks for 'surge', which exists as a legacy foley and as a designed sound; no grunt ----
const audio=read('src/audio.js'),sola=read('src/sfx-sola.js'),input=read('src/input.js'),shield=read('src/shield.js');
assert(/playFoley\(boosting\?'surge':'dodge'/.test(audio),'dashSound(true) plays the surge sound');
// Regression: the R dash was inaudible because its level was multiplied by solaMovementGain (.125) and sat under the ambience.
const dashLine=audio.split('function dashSound')[1].split('\n}')[0];
assert(/boosting\?\.8:/.test(dashLine)&&!/\(boosting\?[0-9.]+:[0-9.]+\)\*solaMovementGain/.test(dashLine),'the R dash level is an action level, not scaled by solaMovementGain');
const surgeDesign=sola.split("S('surge',")[1].split("S('sola.perfect'")[0];
assert(/priority:4/.test(surgeDesign)&&/finish\(b,\.75/.test(surgeDesign),'the surge design is normalised to .75 and has priority 4');
assert(/\n surge:\{swish:/.test(audio)&&/bubbles:\[\[/.test(audio.split('\n surge:{')[1].split('\n')[0]),'the legacy foley table has surge with swish and bubbles');
assert(/S\('surge',/.test(sola),'sfx-sola designs surge');
const surgeSrc=sola.split("S('surge',")[1].split("S('sola.perfect'")[0];
assert(/D\.bubbles\(/.test(surgeSrc)&&/D\.fnoise\(/.test(surgeSrc),'the surge is bubbles plus airy noise');
assert(!/solaVoice\('effort'/.test(sola.split("solaWrap('dashSound'")[1].split('\n')[0]),'the R dash has no grunt');
assert(/startDashSpiral\(boost\)/.test(input),'R calls the spiral');
assert(/playFoley\('dash',p,\.42/.test(read('src/controls.js')),'sprint start keeps its own dash sound');
console.log('Passed dash spiral: R surge turns the barrel spiral, reduced motion banks gently, Shift sprint and in-fight roll unchanged, water-and-air surge sound without grunt');
