'use strict';
// Hidden test unlock. The dim version line at the very bottom of the Help page ("How to play") unlocks
// every skill, every suit and a fully trained Mote after seven quick taps (or seven presses of Enter).
// Everything goes through the real structures (ranks, paths, forge, suit ownership, training), so saves stay valid.
// Load order: after mote.js and choir.js (it wraps the Help buttons and uses mt()).
const unlockKey='beluga-unlock-v1',unlockTaps=7,unlockWindow=1500;
let unlockOn=false,unlockCount=0,unlockLast=-1e9,unlockStatus=null;
try{unlockOn=localStorage.getItem(unlockKey)==='1'}catch{}
const coreMax=3,moteKeys=['lamp','fins','guard','pulse','mend','zap'];
// The skill tree costs 9 core + 32 path points and level 40 pays exactly 41 (levelPoints), so the bonus is 0.
// It stays as a safety net: should the tree ever grow past the pool, a tester at the cap gets the difference.
function unlockBonus(){
 if(!unlockOn||level()<levelThresholds.length)return 0;
 const need=skillTree.reduce((sum,n)=>sum+n.max,0);
 return Math.max(0,need-levelPoints(levelThresholds.length));
}
function unlockActive(){return mode==='play'||mode==='pause'}
// True when every item that applies to the running campaign is already maxed.
function allUnlocked(){
 if(!Object.keys(ranks).every(k=>ranks[k]>=coreMax)||skillPoints()<0)return false;
 if(!moteFound||training.finds<5||!moteKeys.every(k=>training[k]>=3))return false;
 if(choir)return true;
 return skillTree.every(n=>n.core||perk(n.key)>=n.max)&&suitAll.every(suitOwned)&&forge.levels.every(n=>n>=3)&&forge.worn.every(i=>i>=0);
}
// In The Lost Choir the path skills, suits and forge are switched off, so only the core talents and Mote are
// raised there. Run it again in Lowmarket to get the rest. Safe to run any number of times.
function unlockEverything(){
 if(!unlockActive())return false;
 const done=allUnlocked(),was=moteFound;
 unlockOn=true;
 try{localStorage.setItem(unlockKey,'1')}catch{}
 if(!done){
  // Level pool first: enough XP for the cap (each level adds a health point, as in gainXP), then the same path as a
  // normal talent upgrade (hull adds health).
  const lv0=level();
  xp=Math.max(xp,levelThresholds.at(-1));
  if(level()>lv0){vitality+=level()-lv0;health=Math.min(vitality,health+level()-lv0);if(typeof retuneGap==='function')retuneGap();}
  for(const key of Object.keys(ranks))while(ranks[key]<coreMax&&upgradeTalent(key));
  if(!choir){
   for(const n of skillTree)if(!n.core)paths[n.key]=n.max;
   for(const id of suitAll)if(!suitOwned(id))grantSuit(id,false);
   forge.levels.fill(3);
   forge.worn.forEach((id,j)=>{if(id<0)forge.worn[j]=j*2});
   if(typeof clearQuestBadge==='function')clearQuestBadge('forge-thermal');
  }
  setMoteFound(true);if(!was)resetMote();
  for(const key of moteKeys)training[key]=3;
  training.finds=Math.max(training.finds,5);
  updateHud();saveCampaign(true);
 }
 announce(mt('Everything unlocked','Alles freigeschaltet'),3);
 refreshUnlockStatus();
 return !done;
}
function unlockStatusText(){
 if(!allUnlocked())return '';
 return choir?mt('Everything unlocked that applies in The Lost Choir: talents and Mote. Skills and suits unlock in Lowmarket.','Alles freigeschaltet, was im Verlorenen Chor gilt: Talente und Mote. Fähigkeiten und Anzüge folgen in Lowmarket.')
  :mt('Everything unlocked: all skills, all suits and Mote fully trained.','Alles freigeschaltet: alle Fähigkeiten, alle Anzüge und Mote voll trainiert.');
}
function refreshUnlockStatus(){
 if(!unlockStatus)return;
 const text=unlockStatusText();
 unlockStatus.textContent=text;unlockStatus.hidden=!text;
}
// Seven taps, each within 1.5 s of the one before. Returns true when this tap fires the unlock.
function unlockTap(now=performance.now()){
 unlockCount=now-unlockLast<=unlockWindow?unlockCount+1:1;
 unlockLast=now;
 if(unlockCount<unlockTaps){
  // Like a developer-mode switch: after the third tap the game says how many are left.
  if(unlockCount>=3)announce(mt((unlockTaps-unlockCount)+' more to go','Noch '+(unlockTaps-unlockCount)+' mal'),1.2);
  return false;
 }
 unlockCount=0;unlockEverything();return true;
}
// The two elements at the bottom of the Help page: a plain status line (empty until everything is unlocked)
// and the nearly invisible dot.
function guideSeal(){
 const note=document.createElement('p');
 note.className='unlock-status';note.hidden=true;note.style.cssText='margin:.6em 0 0;font-size:.85em;opacity:.8';
 note.setAttribute('role','status');
 const dot=document.createElement('button');
 dot.type='button';dot.className='seal';dot.textContent=mt('Beluga’s Longing · v111','Belugas Sehnsucht · v111');dot.tabIndex=0;
 dot.setAttribute('aria-label',mt('Edition mark','Ausgabenzeichen'));
 dot.style.cssText='display:block;margin:1.2em 0 14px auto;padding:.4em 0;border:0;background:none;color:inherit;font:inherit;font-size:11px;letter-spacing:.06em;line-height:1.2;opacity:.4;cursor:default;box-shadow:none;min-height:0';
 unlockStatus=note;refreshUnlockStatus();
 return [note,dot];
}
function wrapGuide(open){
 return ()=>{
  open();
  const book=document.getElementById('guideBook');
  for(const el of guideSeal())book.append(el);
 };
}
{
 const guide=byId('guideBtn').onclick;
 if(typeof guide==='function')byId('controls').onclick=byId('guideBtn').onclick=wrapGuide(guide);
 const book=document.getElementById('guideBook');
 // Key repeat must not count as seven taps: holding Enter on the dot does nothing.
 book.addEventListener('keydown',e=>{if(e.repeat&&e.target?.closest?.('.seal'))e.preventDefault()});
 book.addEventListener('click',e=>{if(e.target?.closest?.('.seal'))unlockTap()});
}
