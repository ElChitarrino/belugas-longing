'use strict';
// Separate controller state prevents a disconnected pad from clearing a
// keyboard key or leaving a charged shot live in a menu.
const padState={id:null,down:[],x:0,y:0,z:0,poll:0,next:0,disabled:false};
function axisPad(x){
 const n=Math.abs(x||0);return n<.19?0:Math.sign(x)*Math.min(1,(n-.19)/.81);
}
function padFrame(pad,now,dt){
 const state=padState;
 state.x=state.y=state.z=0;state.sprint=false;state.guard=false;
 if(!pad||state.id!==pad.index){
  if(fireSource==='pad')cancelFire();
  if(!pad&&state.id!==null&&mode==='play'&&!document.querySelector('dialog[open]'))overlay('pause');
  state.id=pad?.index??null;state.down=pad?pad.buttons.map(b=>b.pressed):[];return;
 }
 const was=state.down,down=pad.buttons.map(b=>b.pressed);
 state.down=down;
 const tap=n=>down[n]&&!was[n];
 const modal=document.querySelector('dialog[open]');
 const menu=modal||(mode!=='play'?byId('screen'):null);
 if(menu){
  if(fireSource==='pad')cancelFire();
  const focus=document.activeElement;
  if(tap(1)||tap(9)){
   if(modal){
    const ev=new Event('cancel',{cancelable:true});
    if(modal.dispatchEvent(ev))modal.close();
   }else if(mode==='pause')overlay('play');
   return;
  }
  if(tap(0)&&menu.contains(focus)&&focus?.matches('button,input,summary')){focus.click();return}
  const index=[12,13,14,15].find(i=>down[i]);
  if(index&&(tap(index)||now>=state.next)){
   state.next=now+(tap(index)?340:120);
   const code=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'][index-12];
   byId('screen').dataset.menuInput='keyboard';
   if(index>=14&&focus?.matches('input[type=range]')){
    if(index===14)focus.stepDown();else focus.stepUp();
    focus.dispatchEvent(new Event('input',{bubbles:true}));
   }else menuNavigation({code,preventDefault(){}});
  }
  return;
 }
 if(tap(9)){overlay('pause');return}
 if(tap(8)){openJournal();return}
 // B dodges in fights and sprints (held) outside them.
 if(tap(1)&&inFight()){press('ShiftLeft');keys.delete('ShiftLeft');return}
 for(const [button,code] of [[0,'KeyE'],[2,'KeyP'],[3,'KeyQ'],[10,'KeyR'],[11,'Tab'],[6,'KeyL'],[12,'KeyG'],[13,'KeyI'],[14,'KeyM'],[15,'KeyT']]){
  if(tap(button)){press(code);keys.delete(code);return}
 }
 state.sprint=!!down[1]&&!inFight();
 // In a fight LB raises the guard (shield.js); outside it still dives.
 state.guard=!!down[4]&&inFight();
 state.x=axisPad(pad.axes[0]);state.z=-axisPad(pad.axes[1]);state.y=Number(!!down[5])-Number(!!down[4]&&!state.guard);
 turnCamera(axisPad(pad.axes[2])*dt*1.7);
 manualPitch=Math.max(-1.32,Math.min(.84,manualPitch+axisPad(pad.axes[3])*dt*1.3));
 if(tap(7))beginFire('pad');
 if(!down[7]&&fireSource==='pad')releaseFire('pad');
}
function readPad(now,dt){
 if(padState.disabled||!globalThis.navigator?.getGamepads)return;
 let pads;
 try{pads=navigator.getGamepads()}catch{padState.disabled=true;return}
 const pad=Array.from(pads).find(q=>q?.connected&&q.mapping==='standard');
 if(document.hidden||!document.hasFocus()){
  padState.x=padState.y=padState.z=0;padState.sprint=false;padState.guard=false;padState.id=null;
  if(fireSource==='pad')cancelFire();
  return;
 }
 if(pad||padState.id!==null)padFrame(pad,now,Math.min(.05,dt));
}
function setInstrumentStyle(){
 document.body.dataset.scale=preferences.scale;
 document.body.classList.toggle('quiet',preferences.quiet);
}
setInstrumentStyle();

// ---- Targeting, fights, sprint and mouse look ----
// Units: 5 m = 1 unit (metersPerUnit). Lock-on reaches 200 m (40 units); the Tide shot 150 m (30 units).
const lockRangeUnits=40,lockGrace=1.5;
const sprintTuning={speed:1.5,drain:15,resume:22,fov:.1,lockSeconds:.9};
let sprinting=false,sprintLocked=false,sprintLatch=false,sprintFov=0,sprintTime=0;
let combatAt=-99,fighting=false,lockLost=0,lockProbe=0,healthSeen=null,mouseAt=-99,mouseDrive=false;
// An enemy that is alert, provoked, winding up or lunging, or any hostile close enough to
// notice Sola (the engine's own acquisition range is 9.1 units), means "in a fight".
function fightingNow(){
 if(time-combatAt<4||hurt>0)return true;
 for(const e of enemies){
  if(!e.hp||e.sentinel)continue;
  const x=e.x-p.x,y=e.y-p.y,z=e.z-p.z,sq=x*x+y*y+z*z;
  if(sq>324)continue;
  if(e.wind>0||e.lunge>0||e.alert>0||e.provoked||e.boss&&sq<225)return true;
  if(!e.role&&sq<144&&!concealed(e))return true;
 }
 return false;
}
function inFight(){fighting=fightingNow();return fighting}
function markCombat(){combatAt=time}
// Ideal chase camera, derived from the view angles so it does not depend on `cam` being current.
function viewBasis(){
 const pitch=viewPitch-.075,sy=Math.sin(viewYaw),cy=Math.cos(viewYaw),sp=Math.sin(pitch),cp=Math.cos(pitch),arm=cameraArm||9;
 return {cx:p.x-arm*Math.cos(viewPitch)*sy,cy:p.y+arm*Math.sin(viewPitch),cz:p.z-arm*Math.cos(viewPitch)*cy,
  fx:sy*cp,fy:-sp,fz:cy*cp,rx:cy,rz:-sy,ux:sy*sp,uy:cp,uz:cy*sp};
}
function inView(x,y,z,slack=1){
 const b=viewBasis(),dx=x-b.cx,dy=y-b.cy,dz=z-b.cz;
 const depth=dx*b.fx+dy*b.fy+dz*b.fz;
 if(depth<.5)return false;
 const w=width||1280,h=height||720,f=focal||Math.min(h*.75,w*1.05);
 const side=dx*b.rx+dz*b.rz,rise=dx*b.ux+dy*b.uy+dz*b.uz;
 return Math.abs(side)/depth<=w*.5/f*slack&&Math.abs(rise)/depth<=h*.5/f*slack;
}
// A target Sola may lock: alive, not hidden in ink, within 200 m, on screen and with a clear line of water.
function lockable(e,slack=1,range=lockRangeUnits){
 if(!e||!e.hp||e.peaceful||concealed(e)||(typeof coverHides==='function'&&coverHides(e)))return false;
 const x=e.x-p.x,y=e.y-p.y,z=e.z-p.z,d=Math.hypot(x,y,z);
 if(d<.1||d>range||!inView(e.x,e.y,e.z,slack))return false;
 return clearWater(p,e,d);
}
function lockCandidates(){
 const list=[];
 for(const e of enemies){
  if(!lockable(e))continue;
  const x=e.x-p.x,y=e.y-p.y,z=e.z-p.z,d=Math.hypot(x,y,z);
  list.push({enemy:e,rank:(x*p.dx+y*p.dy+z*p.dz)/d-d*.02+(e===enemies[3]&&arenaIntro?.32:0)});
 }
 return list;
}
// Keeps the lock honest: a target that stays out of range or sight for 1.5 s is dropped.
function tickLock(dt){
 if(!lock){lockLost=0;lockProbe=0;return;}
 lockProbe+=dt;
 if(lockProbe<.15)return;
 const step=lockProbe;lockProbe=0;
 if(lockable(lock,1.3,lockRangeUnits+1.5)){lockLost=0;return;}
 lockLost+=step;
 if(lockLost>lockGrace){lock=null;lockLost=0;lockVisited.clear();announce('Target lost',1.2);}
}
// Direction the camera is looking (yaw from the view, pitch from the mouse), for mouse-aimed shots.
function lookDirection(){
 const up=Math.max(-.9,Math.min(.9,-manualPitch)),c=Math.cos(up);
 return {dx:Math.sin(viewYaw)*c,dy:Math.sin(up),dz:Math.cos(viewYaw)*c};
}
// The target the turn button faces: the lock, else the nearest enemy in range and line of sight.
function turnTarget(){
 if(lock&&lock.hp&&!concealed(lock))return lock;
 let best=null,bestD=Infinity;
 for(const e of enemies){
  if(!e.hp||concealed(e))continue;
  const d=Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z);
  if(d<bestD&&d>.1&&d<=lockRangeUnits&&clearWater(p,e,d)){best=e;bestD=d;}
 }
 return best;
}
function faceTarget(){
 const t=turnTarget();
 if(!t){
  if(objective&&!objective.freeSwim){faceCourse();return 'objective';}
  return null;
 }
 const x=t.x-p.x,y=t.y-p.y,z=t.z-p.z,flat=Math.hypot(x,z),d=Math.hypot(x,y,z);
 if(flat>.05)manualYaw=Math.atan2(x,z);
 manualPitch=Math.max(-1.32,Math.min(.84,Math.atan2(p.y-t.y,Math.max(.5,flat))*.7));
 if(d>.15&&!dodge){p.dx=x/d;p.dy=y/d;p.dz=z/d;}
 tone(560,700,.1,.026);
 announce(localize('Facing · ')+targetName(t),1.1);
 return t;
}
// Sprint: Shift outside fights. Drains stamina smoothly, locks out at zero until it recovers.
function sprintHeld(){return keys.has('ShiftLeft')||keys.has('ShiftRight')||sprintLatch||padState.sprint===true;}
function advanceSprint(dt,moving){
 fighting=fightingNow();
 if(healthSeen!==null&&health<healthSeen)combatAt=time;
 healthSeen=health;
 const wanted=sprintHeld()&&moving&&!fighting&&!dodge&&!boost&&!airborne&&p.y<seaLevel-.5;
 // After running dry, sprint stays off until the key is released and stamina has recovered a little.
 if(sprintLocked&&stamina>=sprintTuning.resume&&!sprintHeld())sprintLocked=false;
 if(fighting)sprintLatch=false;
 const was=sprinting;
 sprinting=wanted&&!sprintLocked&&stamina>0;
 if(sprinting){
  stamina=Math.max(0,stamina-sprintTuning.drain*(1-.07*gear(3))*dt);
  staminaDelay=Math.max(staminaDelay,.45);
  sprintTime+=dt;
  if(stamina<=0){sprinting=false;sprintLocked=true;sprintLatch=false;announce('Out of stamina',1.2);}
 }
 if(sprinting&&!was){playFoley('dash',p,.42*solaMovementGain,24);if(typeof csSprint==='function')csSprint();}
 if(!sprinting)sprintTime=0;
 const calm=preferences.motion?0:1;
 sprintFov=approach(sprintFov,sprinting?calm:0,1-Math.exp(-dt*5));
 if(width&&height&&focal)focal=Math.min(height*.75,width*1.05)*(1-sprintTuning.fov*sprintFov);
 return sprinting;
}
function sprintFovReset(){sprintFov=0;sprinting=false;if(width&&height)focal=Math.min(height*.75,width*1.05);}
// Mouse look. Pointer lock while playing; right-drag remains the fallback.
function mouseLookOn(){return preferences.mouseLook!==false;}
function lookBy(dx,dy){
 const sens=(preferences.mouseSens||1),yaw=dx*.0024*sens,pitch=dy*.0020*sens;
 if(!yaw&&!pitch)return;
 manualYaw=Math.atan2(Math.sin(manualYaw+yaw),Math.cos(manualYaw+yaw));
 if(!lock){viewYaw=Math.atan2(Math.sin(viewYaw+yaw),Math.cos(viewYaw+yaw));}
 manualPitch=Math.max(-1.32,Math.min(.84,manualPitch+pitch));
 mouseAt=time;
}
function pointerLocked(){return !!globalThis.document?.pointerLockElement;}
function captureMouse(){
 if(!mouseLookOn()||mode!=='play'||pointerLocked())return false;
 if(typeof canvas.requestPointerLock!=='function')return false;
 try{const r=canvas.requestPointerLock();if(r&&r.catch)r.catch(()=>{});}catch{return false;}
 return true;
}
function releaseMouse(){
 if(pointerLocked()){try{document.exitPointerLock();}catch{/* already released */}}
}
// Per-frame guard: the cursor is only captured while playing with no dialog or overlay open.
function mouseTick(){
 if(!pointerLocked())return;
 const dialogOpen=!!document.querySelector?.('dialog[open]');
 if(mode!=='play'||dialogOpen||!mouseLookOn())releaseMouse();
}
