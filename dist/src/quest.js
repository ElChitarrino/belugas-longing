'use strict';
// Quest badge: the tracked quest, or the item being searched for, pinned to the right edge of the HUD.
// Other systems call setQuestBadge({id,title,detail,target:{x,y,z},kind,priority}) and clearQuestBadge(id).
// The main objective is mirrored automatically by syncObjectiveBadge() (campaign.js).
// The badge with the highest priority is shown (latest wins ties); the rest are counted in a "+N" chip.
const questBadges=new Map();
let questSerial=0,questBadgeTop=null,questBadgeClock=0,questBadgeDirty=true,questBadgeKey='';
const questBadgeView={visible:false,id:'',title:'',detail:'',kind:'',more:0,distance:null,angle:0,vertical:0};
function questValidTarget(t){return t&&Number.isFinite(t.x)&&Number.isFinite(t.z)?{x:t.x,y:Number.isFinite(t.y)?t.y:undefined,z:t.z}:null;}
function questNow(){return typeof time==='number'?time:0;}
function setQuestBadge(spec){
 if(!spec||spec.id===undefined||spec.id===null||spec.id==='')return null;
 const id=String(spec.id),old=questBadges.get(id),target=questValidTarget(spec.target);
 const title=String(spec.title??''),detail=String(spec.detail??''),kind=String(spec.kind??'quest');
 const priority=Number.isFinite(spec.priority)?spec.priority:2;
 if(old){
  const changed=old.title!==title||old.detail!==detail||old.kind!==kind;
  old.priority=priority;old.target=target;old.marker=spec.marker!==false;
  if(changed){old.title=title;old.detail=detail;old.kind=kind;old.changed=questNow();old.pulse=true;questBadgeDirty=true;}
  return old;
 }
 const entry={id,title,detail,kind,target,priority,marker:spec.marker!==false,order:++questSerial,since:questNow(),changed:questNow(),pulse:false,isNew:true,markerAt:null};
 questBadges.set(id,entry);questBadgeDirty=true;
 return entry;
}
function clearQuestBadge(id){
 id=String(id);
 if(!questBadges.delete(id))return false;
 if(typeof removeMarker==='function')removeMarker('quest/'+id);
 questBadgeDirty=true;return true;
}
function clearQuestBadges(){
 for(const id of [...questBadges.keys()])clearQuestBadge(id);
 questBadgeTop=null;questBadgeKey='';questBadgeDirty=true;
}
function topQuestBadge(){
 let best=null;
 for(const entry of questBadges.values())
  if(!best||entry.priority>best.priority||entry.priority===best.priority&&entry.order>best.order)best=entry;
 return best;
}
const questKindNames={
 main:['Main story','Hauptgeschichte'],mote:['Looking for','Gesucht'],pearls:['Lost pearls','Verlorene Perlen'],rescue:['Rescue','Rettung'],
 escort:['Escort','Geleit'],race:['Harbour run','Hafenrennen'],echo:['Echo return','Echo-Rückkehr'],repair:['Repair','Reparatur'],
 watch:['Night watch','Nachtwache'],charm:['Shell charm','Muschelamulett'],return:['Return','Rückkehr'],mooring:['Mooring','Anlegeboje'],
 harbour:['Harbour','Hafen'],travel:['Whale song','Walgesang'],crossing:['The Last Crossing','Die letzte Überfahrt'],tutorial:['Before the flood','Vor der Flut'],setpiece:['Side story','Nebengeschichte'],quest:['Quest','Auftrag']
};
function questKindLabel(kind){const row=questKindNames[kind]||questKindNames.quest;return mt(row[0],row[1]);}
// Keep the optional world marker (hud.js) in step with the shown badge. Added once per target, never re-added after
// the player reaches it.
function questMarker(entry){
 if(typeof addMarker!=='function'||!entry||!entry.marker||!entry.target)return;
 const t=entry.target,at=entry.markerAt;
 if(at&&Math.hypot(at.x-t.x,at.z-t.z)<1.5)return;
 entry.markerAt={x:t.x,z:t.z};
 addMarker({id:'quest/'+entry.id,x:t.x,y:t.y??p.y,z:t.z,kind:'objective',label:entry.title,ttl:Infinity,priority:5});
}
function questBadgeRender(el,top,more){
 const calm=!!preferences.motion;
 if(!top){if(!el.hidden)el.hidden=true;return;}
 const was=el.hidden,sig=top.id+'|'+top.kind+'|'+top.title+'|'+top.detail+'|'+more+'|'+preferences.language;
 if(sig!==questBadgeKey){
  const fresh=top.id!==(questBadgeTop?.id??'');
  questBadgeKey=sig;
  el.dataset.kind=top.kind;
  byId('qbKind').textContent=questKindLabel(top.kind);
  byId('qbTitle').textContent=top.title;
  byId('qbDetail').textContent=top.detail;
  byId('qbDetail').hidden=!top.detail;
  const chip=byId('qbMore');chip.hidden=!more;chip.textContent='+'+more;
  el.classList.toggle('calm',calm);
  if(was||fresh||top.isNew){el.classList.remove('pulse');el.classList.add('enter');void el.offsetWidth;}
  else{el.classList.remove('enter');el.classList.add('pulse');void el.offsetWidth;}
  top.isNew=false;top.pulse=false;
 }
 if(was)el.hidden=false;
}
function questBadgeSuppressed(){
 return typeof mode!=='undefined'&&mode!=='play'||typeof choir!=='undefined'&&!!choir;
}
function updateQuestBadge(){
 const el=byId('questBadge');if(!el)return;
 const hidden=questBadgeSuppressed();
 const top=hidden?null:topQuestBadge();
 if(questBadgeDirty||top!==questBadgeTop){
  questBadgeDirty=false;
  const more=Math.max(0,questBadges.size-1);
  questBadgeRender(el,top,more);
  questBadgeTop=top;
  if(top)questMarker(top);
 }
 questBadgeView.visible=!!top;questBadgeView.id=top?.id??'';questBadgeView.title=top?.title??'';questBadgeView.detail=top?.detail??'';
 questBadgeView.kind=top?.kind??'';questBadgeView.more=Math.max(0,questBadges.size-1);
 if(!top||questNow()<questBadgeClock&&questBadgeClock-questNow()<.5)return;
 questBadgeClock=questNow()+.12;
 const t=top.target,nav=el.querySelector?.('.qb-nav');
 if(!t||typeof p==='undefined'){questBadgeView.distance=null;if(nav&&!nav.hidden)nav.hidden=true;return;}
 if(nav&&nav.hidden)nav.hidden=false;
 const dx=t.x-p.x,dz=t.z-p.z,dy=(t.y??p.y)-p.y,dist=Math.hypot(dx,dy,dz);
 const a=Math.atan2(dx,dz)-(typeof viewYaw==='number'?viewYaw:0),angle=Math.atan2(Math.sin(a),Math.cos(a));
 const meters=Math.round(dist*metersPerUnit);
 const lift=dy>2?'↑ ':dy<-2?'↓ ':'';
 questBadgeView.distance=meters;questBadgeView.angle=angle;questBadgeView.vertical=dy>2?1:dy<-2?-1:0;
 const text=lift+meters+' m';
 const arrow=byId('qbArrow'),distance=byId('qbDist');
 if(distance.textContent!==text)distance.textContent=text;
 arrow.style.transform='rotate('+(angle*180/Math.PI).toFixed(0)+'deg)';
}
// Which kind of goal the HUD objective currently is, in the same priority order as updateObjective().
function objectiveKind(){
 if(typeof choir!=='undefined'&&choir)return '';
 if(harbourRace)return 'race';
 if(route.startsWith('crossing/')&&typeof crossingGoal==='function'&&crossingGoal())return 'crossing';
 if(route.startsWith('repair/')&&!escort&&repairCourse(route))return 'repair';
 if(echoFix)return 'echo';
 if(route==='watch'&&nextLight())return 'watch';
 if(route==='turtle'&&turtleLead)return 'charm';
 if(route==='return')return 'return';
 if(route.startsWith('mooring/'))return 'mooring';
 if(route==='rescue'&&chapter>=0&&!progress[chapter].rescued)return 'rescue';
 if(route==='pearls'&&lostPearls)return 'pearls';
 if(ports.has(route))return 'harbour';
 if(objective&&objective.setpiece&&!escort)return 'setpiece';
 if(escort)return 'escort';
 if(chapter<0&&!moteHere())return 'mote';
 return 'main';
}
let objectiveBadgeKey='';
// Mirror the HUD objective into the badge. Called from updateObjective().
function syncObjectiveBadge(){
 if(typeof tutorialActive!=='undefined'&&tutorialActive){if(questBadges.has('objective'))clearQuestBadge('objective');objectiveBadgeKey='';return;}
 const o=objective,kind=o&&!o.freeSwim?objectiveKind():'';
 if(!o||o.freeSwim||!kind){if(questBadges.has('objective'))clearQuestBadge('objective');objectiveBadgeKey='';return;}
 const mainTitle=chapter<0?mt('The Lowmarket','Der Tiefenmarkt'):localize(chapters[chapter]?.name??'');
 const piece=kind==='setpiece'&&typeof spDef==='function'?spDef(o.setpiece):null;
 const title=piece?spT(piece.title):kind==='main'?mainTitle:kind==='mote'?mt('Mote, the lanternfish','Mote, der Laternenfisch'):(o.name&&['echo','pearls','charm'].includes(kind)?localize(o.name):localize(o.label));
 const detail=piece||kind==='main'||kind==='mote'||kind==='escort'||kind==='rescue'?localize(o.label):'';
 const key=kind+'|'+title+'|'+detail+'|'+preferences.language;
 const entry=setQuestBadge({id:'objective',kind,title,detail,priority:1,marker:kind!=='main'&&kind!=='escort'&&kind!=='echo',target:o});
 objectiveBadgeKey=key;return entry;
}
