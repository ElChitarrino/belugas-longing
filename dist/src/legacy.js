'use strict';
const factions=[
 {name:'Lowmarket Union',color:'#ffc67e',creed:'Repair the city and bring every civilian home.',benefit:'Pledge: forge recipes use one less brass.'},
 {name:'Open Water',color:'#78f0cd',creed:'Chart habitats, answer calls and protect the living sea.',benefit:'Pledge: field dives allow 4 more seconds and pay 10 more XP.'},
 {name:'Broken Choir',color:'#9fd9ff',creed:'Listen before striking. A wounded voice can still answer.',benefit:'Pledge: Choir whales remain calm until attacked.'}
];
const moteRelayRadius=7;
const expeditionNames=['Far Current','Echo Pilgrimage','Blackwater Vigil','Mote Relay'];
let legacy,expeditionFx=0;
function restoreLegacy(data={}){
 const safe=(n,min,max,fallback=0)=>Number.isInteger(n)?Math.max(min,Math.min(max,n)):fallback;
 const rep=factions.map((_,i)=>safe(data.rep?.[i],-12,24));
 const pledge=Number.isInteger(data.pledge)&&data.pledge>=-1&&data.pledge<=2?data.pledge:-1;
 const clears=safe(data.clears,0,9999),serial=safe(data.serial,0,999999);
 const bests={};for(const [k,v] of Object.entries(data.bests??{}))if(/^[0-3]\/\d+$/.test(k)&&Number.isFinite(v)&&v>0)bests[k]=Math.min(9999,v);
 const a=data.active;
 const active=a&&storyFinished()&&[0,1,2,3].includes(a.kind)&&Number.isInteger(a.seed)&&Number.isInteger(a.stage)&&Array.isArray(a.points)&&
  a.points.length>=4&&a.points.length<=9&&a.points.every(t=>t&&[t.x,t.y,t.z].every(Number.isFinite))?
  {kind:a.kind,seed:a.seed,tier:safe(a.tier,1,10,1),stage:safe(a.stage,0,a.points.length-1),left:Math.max(1,Math.min(600,Number(a.left)||1)),elapsed:Math.max(0,Number(a.elapsed)||0),points:a.points.map(t=>({x:t.x,y:t.y,z:t.z}))}:null;
 legacy={rep,pledge:rep[pledge]>=6?pledge:-1,clears,serial,bests,active,streak:safe(data.streak,0,99)};
 expeditionFx=0;
}
function legacySave(){return JSON.parse(JSON.stringify(legacy))}
function repRank(i){const n=legacy.rep[i];return n>=14?3:n>=6?2:n>=1?1:n<=-5?-1:0}
function repTitle(i){return ['Distrusted','Unknown','Known','Trusted','Allied'][repRank(i)+1]}
function addRep(i,n){
 if(choir||!legacy||!Number.isInteger(i)||i<0||i>2||!n)return;
 const before=repRank(i),wasPledged=legacy.pledge===i;
 legacy.rep[i]=Math.max(-12,Math.min(24,legacy.rep[i]+n));
 if(wasPledged&&legacy.rep[i]<6)legacy.pledge=-1;
 const after=repRank(i);
 if(after!==before)announce(factions[i].name+' · '+repTitle(i)+(wasPledged&&legacy.pledge<0?' · Pledge released':''),2.6);
}
function accord(i){return !choir&&legacy.pledge===i&&repRank(i)>=2}
function pledge(i){
 if(repRank(i)<2)return false;
 legacy.pledge=legacy.pledge===i?-1:i;saveCampaign(true);tone(390,780,.34);return true;
}
function showAccords(){
 const cards=factions.map((f,i)=>{
  const rank=repRank(i),on=legacy.pledge===i;
  return '<article style="border-color:'+f.color+'55"><strong style="color:'+f.color+'">'+f.name+'</strong> <small>'+repTitle(i)+' · '+legacy.rep[i]+'</small><p>'+f.creed+'</p><p>'+f.benefit+'</p><div>'+
   '<button data-pledge="'+i+'" '+(rank<2?'disabled':'')+'>'+(on?'Release pledge':rank<2?'Pledge at 6 reputation':'Make pledge')+'</button></div></article>';
 }).join('');
 const end=storyFinished()?'<p>The ledger is public. Abyssal expeditions are available.</p>':'<p>Abyssal expeditions unlock after the ledger is published.</p>';
 page('ACCORDS　 /　 '+(legacy.pledge>=0?mt('PLEDGED TO ','SCHWUR: ')+factions[legacy.pledge].name.toUpperCase():'INDEPENDENT'),'Voices of the deep',
  '<div class="smith accords">'+cards+'<p>Scans and field dives build Open Water trust. Repairs, rescues and harbour work build Union trust. Listening to Choir whales builds Choir trust; attacking them breaks it. Defeating wild animals lowers Open Water trust.</p>'+end+'</div>',
  [['Journal',openJournal],...(storyFinished()?[['Abyssal expeditions',showExpeditions]]:[])]);
 for(const b of book.querySelectorAll('[data-pledge]'))b.onclick=()=>{pledge(+b.dataset.pledge);showAccords()};
}
function routePoint(x,y,z,a,d,dy){
 const nx=x+Math.sin(a)*d,nz=z+Math.cos(a)*d;
 const floor=bottomAt(nx,nz);
 return {x:nx,z:nz,y:Math.min(seaLevel-5,Math.max(floor+4,y+dy))};
}
function buildExpedition(kind){
 const tier=Math.min(10,1+Math.floor(legacy.clears/3)),seed=(worldSeed^Math.imul(++legacy.serial,2654435761)^kind*0x9e3779b9)>>>0;
 let state=seed,rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 const count=5+Math.min(3,Math.floor(tier/3)),points=[];let x=p.x,y=p.y,z=p.z,a=rand()*TAU;
 for(let i=0;i<count;i++){
  a+=.65+(rand()-.5)*1.5;
  const q=routePoint(x,y,z,a,25+rand()*12,(rand()-.5)*(10+2*tier));
  points.push(q);({x,y,z}=q);
 }
 return {kind,seed,tier,stage:0,left:Math.max(115,230-tier*9-kind*10),elapsed:0,points};
}
function startExpedition(kind){
 if(!storyFinished()||legacy.active||![0,1,2,3].includes(kind))return false;
 legacy.active=buildExpedition(kind);legacy.streak=0;setExpeditionTarget();saveCampaign(true);
 announce(expeditionNames[kind]+' · Reach '+legacy.active.points.length+' marks',5);return true;
}
function abandonExpedition(){
 if(!legacy.active)return;
 legacy.active=null;legacy.streak=0;if(echoFix?.name?.startsWith('Expedition ·'))echoFix=null;saveCampaign(true);
}
function setExpeditionTarget(){
 const a=legacy.active;if(!a)return;
 const t=a.points[a.stage];echoFix={...t,name:'Expedition · '+expeditionNames[a.kind]+' · '+(a.stage+1)+'/'+a.points.length};
 updateObjective();
}
function expeditionAdvance(){
 const a=legacy.active;if(!a)return;
 a.stage++;legacy.streak++;
 if(a.stage<a.points.length){setExpeditionTarget();tone(520,880,.22);saveCampaign();return}
 const seconds=a.elapsed,key=a.kind+'/'+a.tier,best=legacy.bests[key];
 if(!best||seconds<best)legacy.bests[key]=seconds;
 legacy.clears++;legacy.active=null;echoFix=null;
 const xp=40+a.tier*12+(accord(1)?10:0);
 gainXP(xp);addOre(0,2+a.tier);addOre(1,1+Math.floor(a.tier/3));if(a.tier>=3)addOre(2);
 addRep(0,a.kind===0?2:1);addRep(1,a.kind===3?3:2);addRep(2,a.kind===1?2:1);
 updateRank();sparks(p.x,p.y,p.z,'#c9fff0',28);tone(420,1320,.65);
 announce(expeditionNames[a.kind]+' complete · '+seconds.toFixed(1)+' s · +'+xp+' XP',6);saveCampaign(true);
}
function expeditionPing(){
 const a=legacy.active;if(a?.kind===1&&near(a.points[a.stage],2.2))expeditionAdvance();
}
function tickExpedition(dt){
 const a=legacy.active;if(!a)return;
 a.left-=dt;a.elapsed+=dt;expeditionFx=Math.max(0,expeditionFx-dt);
 if(a.left<=0){abandonExpedition();announce('Time ran out · Expedition lost',3);return}
 const t=a.points[a.stage];
 // Mote Relay: the mark only counts when Mote is alongside, so the companion has to keep up.
 if(a.kind!==1&&near(t,2)&&(a.kind!==3||near(buddy,moteRelayRadius)))expeditionAdvance();
}
function drawExpedition(){
 const a=legacy.active;if(!a)return;
 const t=a.points[a.stage];if(!attends(t.x,t.y,t.z,4,70))return;
 const color=['#80ffd2','#8de5ff','#b29cff','#ffd98a'][a.kind],pulse=.15*Math.sin(time*3);
 drawPressureRing(t.x,t.y,t.z,2.1+pulse,false,color+'cc');
 drawPressureRing(t.x,t.y,t.z,2.7-pulse,false,color+'66');
 for(let i=0;i<6;i++){const b=i*TAU/6+(preferences.motion?0:time*.25);mesh(t.x+2.35*Math.cos(b),t.y+.42*Math.sin(b*2),t.z+2.35*Math.sin(b),.08,.22,.08,[color],b,5,surface.light)}
}
function expeditionPrompt(){
 const a=legacy.active;if(!a)return '';
 const t=a.points[a.stage];
 return expeditionNames[a.kind]+' · '+(a.stage+1)+'/'+a.points.length+' · '+(a.kind===1?'P inside the ring':(a.kind===3&&!near(buddy,moteRelayRadius)?'Wait for Mote · ':'')+bearing(t.x-p.x,t.z-p.z)+echoHeight(t.y-p.y))+' · '+Math.ceil(a.left)+' s';
}
function expeditionAir(){return legacy?.active?.kind===2?.70:1}
function showExpeditions(){
 const a=legacy.active,tier=Math.min(10,1+Math.floor(legacy.clears/3));
 const rows=expeditionNames.map((name,i)=>{
  const best=legacy.bests[i+'/'+tier];
  const note=['A timed swim through open water, up and down as well as across.','Send an echo from every resonance mark.','Your air supply is 30% smaller.','Mote must be within '+moteRelayRadius+' m at every mark.'][i];
  return '<article><strong>'+name+'</strong> <small>'+mt('Tier ','Stufe ')+tier+(best?' · Best '+best.toFixed(1)+' s':'')+'</small><p>'+note+'</p><div><button data-expedition="'+i+'" '+(a?'disabled':'')+'>Begin</button></div></article>';
 }).join('');
 page('ENDGAME　 /　 '+legacy.clears+' ROUTES CLEARED','Abyssal expeditions','<div class="smith">'+rows+
  (a?'<p>'+mt('Active: ','Aktiv: ')+expeditionNames[a.kind]+' · '+(a.stage+1)+'/'+a.points.length+' · '+Math.ceil(a.left)+mt(' s remaining.',' s verbleibend.')+'</p>':'<p>Each route starts where Sola is now and winds through the water above, below and ahead. Every three clears raise the tier, up to tier 10.</p>')+
  '</div>',[['Accords',showAccords],...(a?[['Abandon active route',abandonExpedition]]:[])]);
 for(const b of book.querySelectorAll('[data-expedition]'))b.onclick=()=>{if(startExpedition(+b.dataset.expedition))book.close()};
}
