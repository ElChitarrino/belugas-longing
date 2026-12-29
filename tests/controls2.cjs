'use strict';
// Controls round: lock-on validation (200 m, on screen, clear water, 1.5 s grace), sprint stamina rules,
// 150 m Tide shot reach, the turn-to-target button and mouse look.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g)){
 if(!fs.existsSync(path.join(__dirname,'../dist',file))){console.warn('skipping missing '+file);continue;}
 vm.runInContext(read(file),sandbox,{filename:file});
}
// The settings dialog carries the mouse controls and the help text mentions the new keys.
const html=read('index.html');
assert(/id="mouseLook"/.test(html)&&/id="mouseSens"/.test(html),'settings have Mouse look and sensitivity');
assert(/data-key="Tab"/.test(html),'tool tray has a Face target button');
assert(/Sprint outside fights/.test(html)&&/200 m/.test(html),'help text covers sprint and 200 m locking');
vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
assert.equal(preferences.mouseLook,true,'mouse look defaults on');
assert.equal(preferences.mouseSens,1,'sensitivity defaults to 1');
const realBlocked=blocked;
const open=(x,y,z)=>!realBlocked(x,z,.3,y);
// A stand-in enemy in open water: spawn real enemy objects far from everything else.
const dummy=enemies.find(e=>e.hp>0&&!e.boss&&!e.role&&enemies.indexOf(e)!==3);
assert(dummy,'found an enemy to move around');
const others=enemies.filter(e=>e!==dummy);
// Find a clear spot with 60 units of open water in every direction we test (blocked is overridden below anyway).
let home={x:0,y:20,z:150};
blocked=(x,z,r,y)=>y<-1000?true:false;     // empty ocean: nothing is solid
const park=()=>{for(const e of others)Object.assign(e,{x:9000,y:20,z:9000});};
function setup(){
 time=100;mode='play';stamina=100;dodge=0;boost=0;attack=0;attackCooldown=0;lock=null;lockVisited.clear();
 hurt=0;combatAt=-99;sprintLatch=false;sprintLocked=false;fighting=false;health=vitality;healthSeen=null;
 preferences.motion=false;keys.clear();padState.sprint=false;
 Object.assign(p,{x:home.x,y:home.y,z:home.z,dx:0,dy:0,dz:1,vx:0,vy:0,vz:0});
 viewYaw=manualYaw=0;viewPitch=.34;manualPitch=0;cameraArm=9;airborne=false;
 park();
 Object.assign(dummy,{hp:dummy.maxHp||3,flash:0,wind:0,lunge:0,alert:0,provoked:false,cool:5,death:null,inkUsed:false});
 dummy.x=p.x;dummy.y=p.y;dummy.z=p.z+12;
 shots=[];inkClouds=[];
}
// ---- Lock-on validation ----
setup();
assert(lockable(dummy),'visible enemy 12 units (60 m) ahead is lockable');
dummy.z=p.z+39;assert(lockable(dummy),'195 m is lockable');
dummy.z=p.z+41;assert(!lockable(dummy),'205 m is out of lock range');
dummy.z=p.z-12;viewYaw=Math.PI;assert(!lockable(dummy)===false,'turning the camera brings an enemy into view');
viewYaw=0;dummy.z=p.z+12;dummy.x=p.x+60;assert(!lockable(dummy),'far to the side is off screen');
dummy.x=p.x;dummy.z=p.z+12;dummy.y=p.y+60;assert(!lockable(dummy),'far above is off screen');
dummy.y=p.y;
// Hidden behind terrain: a wall between Sola and the enemy.
blocked=(x,z,r,y)=>Math.abs(z-(home.z+6))<.6&&Math.abs(y-home.y)<30;
assert(!lockable(dummy),'terrain between Sola and the enemy blocks the lock');
blocked=(x,z,r,y)=>false;
assert(lockable(dummy),'lockable again when the wall is gone');
// Behind the camera is never visible.
dummy.z=p.z-30;assert(!lockable(dummy),'an enemy far behind the camera is not visible');
dummy.z=p.z+12;
// Ink concealment.
inkClouds.push({x:dummy.x,y:dummy.y,z:dummy.z,owner:dummy,age:0,revealedUntil:0});dummy.inkUsed=true;
assert(!lockable(dummy),'ink hides the enemy from lock-on');
inkClouds=[];dummy.inkUsed=false;
// changeLock only locks valid targets, and tells the player when there are none.
press('KeyL');assert.equal(lock,dummy,'L locks the visible enemy');
press('KeyL');assert.equal(lock,null,'L with a single valid target releases it');
dummy.z=p.z+50;press('KeyL');assert.equal(lock,null,'L does not lock beyond 200 m');
// Cycling only visits valid targets.
setup();const second=others.find(e=>e.hp>0);Object.assign(second,{x:p.x+4,y:p.y,z:p.z+14});
const third=others.filter(e=>e.hp>0)[1];Object.assign(third,{x:p.x,y:p.y,z:p.z+70});// out of range
press('KeyL');const first=lock;assert(first===dummy||first===second,'locked one of the two valid enemies');
press('KeyL');assert(lock&&lock!==first&&lock!==third,'cycled to the other valid enemy only');
press('KeyL');assert.equal(lock,null,'cycle ends in a release, never visiting the out-of-range enemy');
// ---- Lock keeps for 1.5 s out of range, then drops ----
setup();lock=dummy;dummy.z=p.z+60;
for(let i=0;i<9;i++)tickLock(.15);
assert.equal(lock,dummy,'lock survives 1.35 s out of range');
for(let i=0;i<3;i++)tickLock(.15);
assert.equal(lock,null,'lock drops after 1.5 s out of range');
setup();lock=dummy;dummy.z=p.z+60;for(let i=0;i<6;i++)tickLock(.15);dummy.z=p.z+12;for(let i=0;i<12;i++)tickLock(.15);
assert.equal(lock,dummy,'coming back in range resets the grace timer');
setup();lock=dummy;blocked=(x,z,r,y)=>Math.abs(z-(home.z+6))<.6&&Math.abs(y-home.y)<30;
for(let i=0;i<12;i++)tickLock(.15);assert.equal(lock,null,'lock drops after 1.5 s hidden behind terrain');
blocked=(x,z,r,y)=>false;
// ---- Combat awareness ----
setup();assert.equal(inFight(),false,'quiet water is not a fight');
dummy.z=p.z+8;assert.equal(inFight(),true,'a hostile within 12 units is a fight');
dummy.z=p.z+40;assert.equal(inFight(),false,'a distant hostile is not');
dummy.z=p.z+16;dummy.alert=3;assert.equal(inFight(),true,'an alerted enemy within 90 m is a fight');dummy.alert=0;
dummy.provoked=true;assert.equal(inFight(),true,'a provoked enemy nearby is a fight');dummy.provoked=false;
dummy.z=p.z+60;assert.equal(inFight(),false);
markCombat();assert.equal(inFight(),true,'having attacked within 4 s is a fight');
time+=4.2;assert.equal(inFight(),false,'the fight ends 4 s after the last attack');
hurt=1;assert.equal(inFight(),true,'being hit is a fight');hurt=0;
// ---- Sprint ----
function swim(seconds,withKeys=['KeyW']){
 for(const k of withKeys)keys.add(k);
 for(let i=0;i<Math.round(seconds*30);i++){update(1/30);time+=1/30;}
}
setup();dummy.z=p.z+200;
swim(1.0,['KeyW']);const walkSpeed=Math.hypot(p.vx,p.vz);assert(!sprinting,'no sprint without Shift');
const stBefore=stamina;
setup();dummy.z=p.z+200;
keys.add('ShiftLeft');swim(1.0,['KeyW']);
assert(sprinting,'Shift outside a fight sprints');
assert(Math.hypot(p.vx,p.vz)>walkSpeed*1.35,'sprint is faster: '+Math.hypot(p.vx,p.vz).toFixed(1)+' vs '+walkSpeed.toFixed(1));
assert(stamina<=86&&stamina>40,'sprint drains stamina smoothly: '+stamina.toFixed(1));
assert(sprintFov>.5&&focal<Math.min(height*.75,width*1.05),'FOV widens while sprinting');
assert.equal(dodge,0,'Shift does not dodge outside fights');
// Drain to zero: sprint stops, and stays locked out until stamina recovers.
swim(8,['KeyW']);
assert(!sprinting&&sprintLocked,'sprint ends at zero stamina and locks out');
stamina=10;staminaDelay=5;
swim(.3,['KeyW']);assert(!sprinting,'still locked out while Shift is held');
keys.delete('ShiftLeft');keys.delete('KeyW');
for(let i=0;i<5;i++){update(1/30);time+=1/30;}
assert(sprintLocked,'lockout lasts until stamina recovers past the threshold');
staminaDelay=0;
for(let i=0;i<60;i++){update(1/30);time+=1/30;}
assert(stamina>22&&!sprintLocked,'stamina recovers and the lockout ends: '+stamina.toFixed(1));
keys.add('ShiftLeft');keys.add('KeyW');swim(.2,[]);
assert(sprinting&&!sprintLocked,'sprint is available again once stamina passes the threshold');
keys.clear();
// No sprint without moving, nor in a fight.
setup();dummy.z=p.z+200;keys.add('ShiftLeft');swim(.3,[]);assert(!sprinting,'Shift alone does not sprint');
setup();dummy.z=p.z+7;keys.add('ShiftLeft');swim(.5,['KeyW']);assert(!sprinting,'no sprint while an enemy is on you');
// Shift is the dodge in fights and does nothing but sprint outside them.
setup();dummy.z=p.z+7;stamina=100;press('ShiftLeft');assert(dodge>0,'Shift dodges in a fight');keys.clear();
setup();dummy.z=p.z+200;stamina=100;press('ShiftLeft');assert.equal(dodge,0,'Shift does not dodge outside a fight');keys.clear();
// Touch/gamepad latch toggles sprint, and a fight cancels it.
setup();dummy.z=p.z+200;sprintLatch=true;swim(.3,['KeyW']);assert(sprinting,'latched sprint works without a held key');
dummy.z=p.z+7;swim(.1,['KeyW']);assert(!sprinting&&!sprintLatch,'a fight cancels the sprint latch');
keys.clear();
// ---- Tide shot reach: 150 m (30 units), charged 180 m ----
assert.equal(shotRange(false),30,'normal shot range is 30 units (150 m)');assert.equal(shotRange(true),36,'charged shot range is 36 units');
assert.equal(shotRange(false)*metersPerUnit,150);
function shootAt(distance,charged){
 setup();suit='tide';dummy.hp=dummy.maxHp=9;dummy.z=p.z+distance;stamina=100;
 waterShot(charged);const shot=shots[0];
 const flown=shot.speed*shot.t;
 for(let i=0;i<60&&shots.length;i++)advanceShots(1/30);
 return {hp:dummy.hp,flown,shot};
}
const near=shootAt(10,false);assert(near.hp<9,'hits at 50 m');
const mid=shootAt(28,false);assert(mid.hp<9,'hits at 140 m');
assert(Math.abs(mid.flown-30)<.01,'normal bolt flies 30 units: '+mid.flown);
const far=shootAt(33,false);assert.equal(far.hp,9,'a normal shot does not reach 165 m');
const heavy=shootAt(34,true);assert(heavy.hp<9,'a charged shot reaches 170 m');assert(Math.abs(heavy.flown-36)<.01);
const farHeavy=shootAt(39,true);assert.equal(farHeavy.hp,9,'a charged shot does not reach 195 m');
// Flight time stays fair: a full-range normal bolt lands in under 0.6 s.
assert(30/shotSpeed.normal<=.6,'time of flight is playable');
// Aim assist: a locked target is hit even when Sola faces away.
setup();suit='tide';dummy.hp=dummy.maxHp=9;dummy.x=p.x+9;dummy.z=p.z+20;lock=dummy;p.dx=-1;p.dz=0;stamina=100;
waterShot(false);const shot=shots[0];
assert(shot.dx>.3&&shot.dz>.7,'the bolt turns toward the locked target');
for(let i=0;i<60&&shots.length;i++)advanceShots(1/30);assert(dummy.hp<9,'locked shot lands');
lock=null;
// Out-of-cone enemies are ignored by the free aim assist.
setup();suit='tide';dummy.hp=dummy.maxHp=9;dummy.x=p.x+25;dummy.z=p.z+8;stamina=100;waterShot(false);
assert(Math.abs(shots[0].dz-1)<1e-9,'free aim ignores an enemy far off the heading');
// ---- Turn to target ----
setup();dummy.x=p.x+10;dummy.z=p.z;dummy.y=p.y;
assert.equal(turnTarget(),dummy,'nearest valid enemy is the default target');
let faced=faceTarget();assert.equal(faced,dummy);
assert(Math.abs(manualYaw-Math.PI/2)<1e-6,'camera turns toward the enemy: '+manualYaw);
assert(p.dx>.99,'Sola turns her body toward the enemy');
// With a lock, the locked enemy wins over a nearer one.
setup();Object.assign(second,{x:p.x-4,y:p.y,z:p.z+3});dummy.z=p.z+15;lock=dummy;
assert.equal(faceTarget(),dummy,'the locked target is preferred');lock=null;
assert.equal(faceTarget(),second,'without a lock the nearest enemy is chosen');
// Press the key.
setup();dummy.x=p.x-10;dummy.z=p.z;manualYaw=0;press('Tab');
assert(Math.abs(manualYaw+Math.PI/2)<1e-6,'Tab turns toward the target');
// No enemy: falls back to the objective.
setup();dummy.z=p.z+500;
objective={x:p.x+30,y:p.y,z:p.z,label:'x'};
assert.equal(faceTarget(),'objective','no enemy: face the objective');
assert(Math.abs(manualYaw-Math.PI/2)<1e-6);
assert.equal(typeof padState,'object');
// ---- Mouse look ----
setup();lock=null;
lookBy(100,0);assert(manualYaw>.2&&Math.abs(viewYaw-manualYaw)<1e-9,'mouse right turns the view right: '+manualYaw);
const yaw1=manualYaw;preferences.mouseSens=2;lookBy(100,0);assert(manualYaw-yaw1>.4,'sensitivity scales the turn');preferences.mouseSens=1;
lookBy(0,100000);assert(manualPitch<=.84+1e-9,'pitch is clamped down');lookBy(0,-1000000);assert(manualPitch>=-1.32-1e-9,'pitch is clamped up');
manualPitch=0;lock=dummy;const vy=viewYaw;lookBy(80,0);assert.equal(viewYaw,vy,'a locked view is not turned by the mouse');lock=null;
// Pointer lock: unavailable pointer lock falls back, and overlays release it.
assert.equal(captureMouse(),false,'no pointer lock API: fall back to right-drag');
assert.equal(pointerLocked(),false);
let released=0;const doc=globalThis.document;
canvas.requestPointerLock=()=>{doc.pointerLockElement=canvas;};
doc.exitPointerLock=()=>{doc.pointerLockElement=null;released++;};
assert.equal(captureMouse(),true,'click captures the mouse when playing');assert(pointerLocked());
preferences.mouseLook=false;mouseTick();assert(!pointerLocked(),'turning mouse look off releases the pointer');preferences.mouseLook=true;
captureMouse();overlay('pause');assert(!pointerLocked(),'any overlay releases the pointer');overlay('play');
assert.equal(captureMouse(),true);mode='pause';mouseTick();assert(!pointerLocked(),'the per-frame guard releases outside play');mode='play';
// Forward swimming follows the camera pitch while the mouse is captured.
setup();captureMouse();manualPitch=-.6;dummy.z=p.z+200;keys.add('KeyW');swim(1.0,[]);
assert(p.vy>2,'looking up and swimming forward rises: vy='+p.vy.toFixed(2));
keys.clear();doc.pointerLockElement=null;
blocked=realBlocked;
})()`,sandbox);
console.log('Passed controls: 200 m visible lock-on with 1.5 s grace, cycling, sprint stamina rules, 150 m shot reach, turn to target, mouse look');
