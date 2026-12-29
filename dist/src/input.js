'use strict';
byId('play').onclick=()=>{
 if(!audio&&window.AudioContext)audio=new AudioContext();
 audio?.resume().then(startAmbience).catch(()=>{});
 if(mode==='menu'&&readSave()){confirmNew();return;}
 if(mode==='menu'){newVoyage();}
 overlay('play');
 captureMouse();
};
byId('regen').onclick=()=>{
 worldSeed=1+((worldSeed+1+Math.floor(Math.random()*99999997))%99999999);
 const url=new URL(location.href);
 url.searchParams.set('seed',worldSeed);
 try{history.replaceState(null,'',url);}catch{/* Local file playback still supports regeneration. */}
 generateDistrict();reset();overlay('menu');
 previewOcean();
};
byId('touchPause').onclick=()=>overlay('pause');
const hudPause=byId('pause');if(hudPause)hudPause.onclick=()=>overlay('pause');
const supported=new Set(['F8','KeyH','KeyZ','KeyX','KeyV','KeyG','KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyC','KeyF','KeyR','KeyM','KeyN','KeyI','KeyB','KeyL','KeyT','KeyP','Escape','KeyQ','KeyE','ShiftLeft','ShiftRight','Tab','KeyK']);
const helm=byId('helm'),helmThumb=byId('helmThumb');
let helmPointer=null,helmX=0,helmZ=0;
function releaseHelm(){
 helmPointer=null;helmX=helmZ=0;helmThumb.style.transform='';
}
function setHelmTools(open){
 byId('toolTray').hidden=!open;byId('helmTools').setAttribute('aria-expanded',String(open));
}
byId('helmTools').onclick=()=>setHelmTools(byId('toolTray').hidden);
function steerHelm(e){
 if(e.pointerId!==helmPointer)return;
 const rect=helm.getBoundingClientRect(),radius=rect.width*.31;
 const x=(e.clientX-rect.left-rect.width/2)/radius,z=(rect.top+rect.height/2-e.clientY)/radius;
 const len=Math.hypot(x,z),scale=1/Math.max(1,len);
 const strength=Math.min(1,Math.max(0,(len-.13)/.87));
 helmX=len?x/len*strength:0;helmZ=len?z/len*strength:0;
 helmThumb.style.transform='translate('+x*scale*radius+'px,'+(-z*scale*radius)+'px)';
}
// setPointerCapture throws InvalidStateError when the pointer is already gone (a quick tap, a released touch or a synthetic
// event). Capture is only a convenience, so a failed capture must never break the control.
function capturePointer(element,id){try{element.setPointerCapture?.(id)}catch{}}
helm.onpointerdown=e=>{
 if(mode!=='play'||helmPointer!==null)return;
 e.preventDefault();helmPointer=e.pointerId;capturePointer(helm,e.pointerId);steerHelm(e);
};
helm.onpointermove=steerHelm;
helm.onpointerup=helm.onpointercancel=helm.onlostpointercapture=e=>{if(e.pointerId===helmPointer)releaseHelm();};
function turnCamera(delta){
 manualYaw=Math.atan2(Math.sin(manualYaw+delta),Math.cos(manualYaw+delta));
}
function faceCourse(){
 if(!objective||objective.freeSwim)return;
 lock=null;
 const x=objective.x-p.x,z=objective.z-p.z,d=Math.hypot(x,z);
 if(d>.15)manualYaw=Math.atan2(x,z);
 manualPitch=Math.max(-1.32,Math.min(.84,Math.atan2(p.y-objective.y,d)-.24));
}
function press(code){
 if(mode!=='play')return;
 keys.add(code);
 if(code==='F8')beginTrial();
 if(code==='KeyG')openMote();
 if(code==='KeyZ'||code==='KeyX')turnCamera(code==='KeyZ'?-.18:.18);
 if(code==='KeyH')faceCourse();
 if(code==='Tab')faceTarget();
 if(code==='KeyV'){manualYaw=0;manualPitch=0;}
 if(code==='KeyF')beginFire('keyboard');
 if(code==='KeyL')changeLock();
 if(code==='KeyT')tailWhip();
 if(code==='KeyP')pingOcean();
 if(code==='KeyN')openJournal();
 if(code==='KeyI')openPack();
 if(code==='KeyM'&&choir){showScore();return;}
 if(code==='KeyM'){surveyMode=(surveyMode+1)%3;surveyVisible=surveyMode!==0;byId('survey').hidden=!surveyVisible;byId('survey').classList.toggle('chart',surveyMode===2);}
 if(code==='KeyB'){
  muted=!muted;if(ambience)ambience.gate.gain.setTargetAtTime(muted?0:1,audio.currentTime,.08);
  announce(muted?'Sound muted':'Sound on',1.8);
 }
 if(code==='KeyR'&&!boost&&!dodge&&spend(24)){boost=(annexProgress[0].step>=3?.62:.44)+.1*perk('surge');dashSound(true);if(typeof startDashSpiral==='function')startDashSpiral(boost);}
 if(code==='KeyE')interact();
 if(code==='KeyQ'&&ownedSuits().length>1)cycleSuit();
 // Outside fights Shift is sprint (held, handled in advanceSprint); in fights it is the dodge.
 if(code.startsWith('Shift')&&inFight()){
  // A directional barrel roll (shield.js). Without it the plain dash is the fallback.
  if(typeof startRoll==='function')startRoll();
  else if(!dodge&&!boost&&spend(27)){cancelFire();dodgeReward=false;dodge=.36;dashSound(false);}
 }
}
function menuNavigation(event){
 const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
 if(!arrows.includes(event.code)||event.altKey||event.ctrlKey||event.metaKey)return;
 const modal=document.querySelector('dialog[open]');
 const menu=modal??(mode==='play'?null:byId('screen'));
 if(!menu)return;
 const controls=[...menu.querySelectorAll('button,select,input,summary')].flatMap(element=>{
  if(element.matches(':disabled')||element.closest('[hidden],[inert]')||
     getComputedStyle(element).visibility!=='visible'||!element.getClientRects().length)return [];
  return [{element,rect:element.getBoundingClientRect()}];
 });
 if(!controls.length)return;
 const focus=document.activeElement,origin=controls.find(control=>control.element===focus);
 const horizontal=event.code==='ArrowLeft'||event.code==='ArrowRight',sign=event.code==='ArrowLeft'||event.code==='ArrowUp'?-1:1;
 if(horizontal&&focus.matches('input[type=range]'))return;
 if(horizontal&&focus.matches('input[type=text]'))return; // the caret moves inside a text field (snapshot names)
 event.preventDefault();
 if(horizontal&&focus.matches('select')){
  const option=Math.max(0,Math.min(focus.options.length-1,focus.selectedIndex+sign));
  if(focus.selectedIndex!==option){focus.selectedIndex=option;focus.dispatchEvent(new Event('input',{bubbles:true}));}
  return;
 }
 if(!origin){
  controls.sort((a,b)=>a.rect.top-b.rect.top||a.rect.left-b.rect.left);
  controls[0].element.focus();return;
 }
 const axis=horizontal?'x':'y',cross=horizontal?'y':'x';
 const size=horizontal?'width':'height',crossSize=horizontal?'height':'width';
 const center=(rect,coordinate,length)=>rect[coordinate]+rect[length]/2;
 const from=origin.rect;
 let next,bestRow=Infinity,bestOffset=Infinity;
 for(const {element,rect} of controls){
  const advance=sign*(center(rect,axis,size)-center(from,axis,size));
  if(advance<=2)continue;
  // A directional move must leave the current row or column.
  if(advance<(from[size]+rect[size])*.44)continue;
  const offset=Math.abs(center(rect,cross,crossSize)-center(from,cross,crossSize));
  if(advance<bestRow-4||Math.abs(advance-bestRow)<=4&&offset<bestOffset){
   next=element;bestRow=advance;bestOffset=offset;
  }
 }
 next?.focus();
}
byId('screen').addEventListener('pointermove',()=>{delete byId('screen').dataset.menuInput;});
window.addEventListener('keydown',e=>{
 // Browser and OS shortcuts (Ctrl/Cmd+R reload, Ctrl+L, Cmd+I ...) must neither fire a game action nor be swallowed.
 if(e.ctrlKey||e.metaKey||e.altKey){if(mode==='play'&&e.metaKey)keys.clear();return;}
 if(typeof loadGate!=='undefined'&&loadGate&&loadGate.holding){if(supported.has(e.code))e.preventDefault();return;} // input waits behind the loading overlay
 if(mode!=='play'&&(e.code==='Tab'||e.code.startsWith('Arrow')))byId('screen').dataset.menuInput='keyboard';
 menuNavigation(e);if(e.defaultPrevented)return;
 if(byId('guideBook').open||byId('settings').open||byId('journal').open||byId('pack').open||!supported.has(e.code))return;
 if(mode==='play'||e.code==='Escape')e.preventDefault();
 if(e.code==='Escape'&&!e.repeat){
  const justReleased=(globalThis.performance?performance.now():0)-lockExitAt<300;
  if(mode==='play')overlay('pause'); else if(mode==='pause'&&!justReleased)overlay('play');
 }else if(!e.repeat||mode==='play'&&(e.code==='KeyZ'||e.code==='KeyX'))press(e.code);
});
window.addEventListener('keyup',e=>{
 keys.delete(e.code);
 // macOS sends no keyup for a key that was held while Cmd was pressed: forget every held key when Cmd is released.
 if(e.code==='MetaLeft'||e.code==='MetaRight')keys.clear();
 if(e.code==='KeyF')releaseFire('keyboard');
});
// A key released while the window is not focused never reaches us: drop every held input on blur and when the page is hidden,
// including while the pack or journal is open (those leave the mode on 'play' and do not pause).
function dropHeldInput(){keys.clear();releaseHelm();cancelFire();sprintLatch=false;dragLook=null;}
window.addEventListener('blur',()=>{
 dropHeldInput();
 if(mode==='play'&&!book.open&&!byId("pack").open&&!byId("journal").open)overlay('pause');
});
(document.addEventListener?document:window).addEventListener('visibilitychange',()=>{
 if(!document.hidden)return;
 dropHeldInput();
 if(mode==='play'&&!book.open&&!byId("pack").open&&!byId("journal").open)overlay('pause');
});
function firePointer(element){
 element.addEventListener('pointerdown',e=>{
  if(mode!=='play'||e.button!==0)return;
  e.preventDefault();capturePointer(element,e.pointerId);beginFire(e.pointerId);
 });
 element.addEventListener('pointerup',e=>releaseFire(e.pointerId));
 for(const event of ['pointercancel','lostpointercapture']){
  element.addEventListener(event,e=>{if(fireSource===e.pointerId)cancelFire();});
 }
}
firePointer(canvas);
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 if(mode==='play'&&e.pointerType==='mouse'&&e.button===0)captureMouse();
 if(mode==='play'&&e.button===1){e.preventDefault();faceTarget();return;}
 if(e.button!==2||mode!=='play'||pointerLocked())return;
 e.preventDefault();capturePointer(canvas,e.pointerId);
 dragLook={id:e.pointerId,x:e.clientX,y:e.clientY};
});
canvas.addEventListener('pointermove',e=>{
 if(dragLook?.id!==e.pointerId)return;
 turnCamera((e.clientX-dragLook.x)*.0036);
 manualPitch=Math.max(-1.32,Math.min(.84,manualPitch+(e.clientY-dragLook.y)*.0029));
 dragLook.x=e.clientX;dragLook.y=e.clientY;
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(dragLook?.id===e.pointerId)dragLook=null;});
// Mouse look: with the pointer captured, relative movement turns the camera. Esc (or any overlay) releases it.
let lockExitAt=-1e9;
const lockEvents=document.addEventListener?document:window;
lockEvents.addEventListener('mousemove',e=>{
 if(mode!=='play'||!pointerLocked()||!mouseLookOn())return;
 lookBy(e.movementX||0,e.movementY||0);
});
lockEvents.addEventListener('pointerlockchange',()=>{
 // Browsers swallow Esc while the pointer is captured: treat the release as the pause key.
 if(!pointerLocked()&&mode==='play'&&!document.querySelector('dialog[open]')&&!book.open){
  lockExitAt=globalThis.performance?performance.now():0;overlay('pause');
 }
});
