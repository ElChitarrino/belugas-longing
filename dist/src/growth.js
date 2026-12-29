'use strict';
// One skill tree. Three lanes grow from the three permanent core talents
// (stored in `ranks`); every other skill is a refundable path rank (stored in
// `paths`). Both draw on the same pool: one point per level.
const skillLanes=[
 {id:'survival',name:'Survival',color:'#f0a46a',x:17,root:'hull'},
 {id:'combat',name:'Combat',color:'#8fe0f4',x:50,root:'force'},
 {id:'reef',name:'Reef & Mote',color:'#a6ecc4',x:83,root:'current'}
];
const skillTree=[
 // The trunk: permanent upgrades. Names and effects come from `talents`.
 {key:'hull',lane:0,row:0,dx:0,core:true,max:3,glyph:'hull'},
 {key:'force',lane:1,row:0,dx:0,core:true,max:3,glyph:'tidalForce'},
 {key:'current',lane:2,row:0,dx:0,core:true,max:3,glyph:'waves'},
 // Survival
 {key:'pressure',lane:0,row:1,dx:-8.5,title:'Deep lungs',desc:'Air lasts 15% longer',max:3},
 {key:'shell',lane:0,row:1,dx:8.5,title:'Thick skin',desc:'Protection after a hit lasts 0.3 s longer',max:2},
 {key:'stand',lane:0,row:2,dx:0,title:'Last stand',desc:'Deal 20% more damage at two hearts or fewer',max:3,req:['pressure','shell'],spend:3,capstone:true},
 // Combat
 {key:'quick',lane:1,row:1,dx:-8.5,title:'Rapid tide',desc:'Tide shots charge 15% faster',max:3},
 {key:'impact',lane:1,row:1,dx:8.5,title:'Undertow',desc:'Strikes push enemies 25% farther',max:3},
 {key:'mark',lane:1,row:2,dx:0,title:'Harmonics',desc:'Echoes weaken nearby foes for 0.7 s: they take 20% more damage',max:3,req:['quick','impact'],spend:2},
 {key:'counter',lane:1,row:3,dx:0,title:'Riposte',desc:'After a clean dodge you deal 25% more damage for 4 s',max:3,req:['mark'],spend:5,capstone:true},
 // Reef and Mote
 {key:'reach',lane:2,row:1,dx:-8.5,title:'Far call',desc:'Sonar reaches 30 m farther',max:3},
 {key:'surge',lane:2,row:1,dx:8.5,title:'Long rush',desc:'Boost lasts 0.1 s longer',max:3},
 {key:'beacon',lane:2,row:2,dx:0,title:'Beacon',desc:'Mote picks things up from 15 m farther',max:3,req:['reach','surge'],spend:2},
 {key:'bond',lane:2,row:3,dx:0,title:'Twin lights',desc:'Deal 12% more damage within 25 m of Mote',max:3,req:['beacon'],spend:5,capstone:true}
];
const skillRows=[87,63,39,15];
let paths={},riposte=0,skillFocus='pressure';
function resetGrowth(){paths={};riposte=0;skillFocus='pressure'}
function perk(key){return choir?0:paths[key]||0}
function pathSpent(){return Object.values(paths).reduce((a,b)=>a+b,0)}
function skillNode(key){
 const n=skillTree.find(s=>s.key===key);
 if(!n)return null;
 return n.core?{...n,title:talents[key].name,desc:talents[key].description}:n;
}
function skillRank(key){return skillNode(key)?.core?ranks[key]:perk(key)}
function laneSpent(lane){return skillTree.reduce((n,s)=>n+(s.lane===lane&&!s.core?perk(s.key):0),0)}
// Why a skill cannot be learned yet, or '' when it is open.
function skillGate(key){
 const n=skillNode(key);
 if(!n||n.core)return '';
 const missing=(n.req||[]).filter(k=>!perk(k));
 if(missing.length)return 'Needs '+missing.map(k=>skillNode(k).title).join(' and ');
 const need=(n.spend||0)-laneSpent(n.lane);
 return need>0?'Spend '+need+' more points in '+skillLanes[n.lane].name:'';
}
function skillState(key){
 const n=skillNode(key),rank=skillRank(key);
 if(rank>=n.max)return 'max';
 if(skillGate(key))return 'locked';
 return rank>0?'ranked':'open';
}
function learn(key){
 const n=skillNode(key);
 if(!n||choir||skillPoints()<1||skillRank(key)>=n.max)return false;
 if(n.core)return upgradeTalent(key);
 if(skillGate(key))return false;
 paths[key]=perk(key)+1;return true;
}
// Saves written by older versions use skills that no longer exist. Unknown
// keys are skipped and ranks are clamped; points follow from the level, so
// anything dropped here is automatically refunded.
function restorePaths(save){
 paths={};
 for(const n of skillTree){
  if(n.core)continue;
  const rank=save?.[n.key];
  if(!Number.isInteger(rank)||rank<1)continue;
  for(let k=0;k<Math.min(rank,n.max)&&skillPoints()>=1;k++)paths[n.key]=(paths[n.key]||0)+1;
 }
}
function pips(rank,max){
 let out='';
 for(let i=0;i<max;i++)out+='<i class="pip'+(i<rank?' on':'')+'"></i>';
 return '<span class="pips" aria-hidden="true">'+out+'</span>';
}
function skillEdges(){
 const edges=[];
 for(const n of skillTree){
  if(n.core)continue;
  const parents=n.req||[skillLanes[n.lane].root];
  for(const parent of parents)edges.push([parent,n.key]);
 }
 return edges;
}
function skillPos(n){return [skillLanes[n.lane].x+n.dx,skillRows[n.row]]}
function skillTreeHTML(){
 const lanes=skillLanes.map((l,i)=>'<span data-lane="'+i+'">'+l.name+'</span>').join('');
 const lines=skillEdges().map(([a,b])=>{
  const [x1,y1]=skillPos(skillNode(a)),[x2,y2]=skillPos(skillNode(b));
  const lit=skillRank(a)>0;
  return '<line class="'+(lit?'lit':'')+'" data-lane="'+skillNode(b).lane+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"/>';
 }).join('');
 const nodes=skillTree.map(s=>{
  const n=skillNode(s.key),rank=skillRank(s.key),[x,y]=skillPos(n),state=skillState(s.key);
  const label=n.title+', rank '+rank+' of '+n.max+(state==='locked'?', locked':'');
  return '<button type="button" class="sk'+(n.core?' core':n.capstone?' cap':'')+'" data-skill="'+n.key+'" data-lane="'+n.lane+'" data-state="'+state+'" aria-pressed="'+(skillFocus===n.key)+'" aria-label="'+label+'" title="'+n.title+' · '+n.desc.replace(/"/g,'')+'" style="left:'+x+'%;top:'+y+'%">'+svgGlyph(n.glyph||n.key)+pips(rank,n.max)+(state==='locked'?'<b class="lockmark">'+svgGlyph('lock')+'</b>':'')+'</button>';
 }).join('');
 return '<div class="sk-lanes" aria-hidden="true">'+lanes+'</div><div class="sk-tree"><svg class="sk-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+lines+'</svg>'+nodes+'</div>';
}
function skillDetailHTML(key=skillFocus){
 const n=skillNode(key),rank=skillRank(key),state=skillState(key),gate=skillGate(key),points=skillPoints();
 const lane=skillLanes[n.lane];
 const action=state==='max'?'Max rank':gate?'Not yet unlocked':points<1?'No points':rank?'Upgrade · 1 point':'Learn · 1 point';
 const note=gate||(state==='max'?'Fully upgraded':n.core?'Permanent, not refunded by Rebuild':n.capstone?'Capstone · '+n.max+' ranks':'Refundable · '+n.max+' ranks');
 return '<div class="sk-detail" data-lane="'+n.lane+'"><div class="sk-head"><span class="sk-icon">'+svgGlyph(n.glyph||n.key)+'</span><div><strong>'+n.title+'</strong><small>'+lane.name+' · Rank '+rank+'/'+n.max+'</small></div>'+pips(rank,n.max)+'</div>'+
  '<p>'+(n.core?n.desc:n.desc+' per rank.')+'</p><p class="sk-note">'+note+'</p>'+
  '<button type="button" class="primary" data-learn="'+n.key+'" '+(state==='max'||gate||points<1?'disabled':'')+'>'+action+'</button></div>';
}
// The tree lives in the Skills tab of the pack. showPaths() opens the pack there.
let skillRebuildAsk=false;
function showPaths(focus){
 if(focus&&skillNode(focus))skillFocus=focus;
 packTab='skills';skillRebuildAsk=false;
 if(byId('pack').open)packRows();else openPack();
}
function renderSkills(){
 const pane=byId('skillPane'),tree=byId('skillTree'),foot=byId('skillFoot');
 pane.hidden=!!choir;
 if(choir)return;
 if(!skillNode(skillFocus))skillFocus='pressure';
 const points=skillPoints(),spent=pathSpent();
 tree.innerHTML='<div class="sk-main">'+skillTreeHTML()+'</div>'+skillDetailHTML();
 foot.innerHTML=skillRebuildAsk&&spent
  ?'<p>Every skill rank goes back to your pool as unspent points. Your permanent upgrades stay as they are.</p><button type="button" class="sm" data-rebuild="yes">Refund ranks</button><button type="button" class="sm ghost" data-rebuild="no">Cancel</button>'
  :'<p class="sk-points">Level '+level()+' · '+points+' skill point'+(points===1?'':'s')+'</p>'+(spent?'<button type="button" class="sm" data-rebuild="ask">Rebuild · '+spent+' points</button>':'')+'<p class="fine">Rebuilding returns your skill points. Permanent upgrades stay as they are.</p>';
 localizeTree(tree);localizeTree(foot);
}
function focusSkill(key){
 if(!skillNode(key))return;
 skillFocus=key;renderSkills();
 byId('skillTree').querySelector('[data-skill="'+key+'"]')?.focus();
}
// Buy one rank of the focused skill (same rules as before: gate, points, cap).
function learnFocused(){
 if(!learn(skillFocus))return false;
 noteVoyage('upgrades');updateHud();updateRank();saveCampaign(true);tone(460,920,.22);
 packRows();
 const tree=byId('skillTree');
 (tree.querySelector('[data-learn]:enabled')||tree.querySelector('[data-skill="'+skillFocus+'"]'))?.focus();
 return true;
}
function rebuildSkills(step){
 if(step==='ask'){skillRebuildAsk=true;renderSkills();byId('skillFoot').querySelector('[data-rebuild="no"]')?.focus();return}
 skillRebuildAsk=false;
 if(step==='yes'){paths={};riposte=0;saveCampaign(true);updateRank();packRows();byId('skillTree').querySelector('[data-skill="'+skillFocus+'"]')?.focus();return}
 renderSkills();byId('skillFoot').querySelector('[data-rebuild="ask"]')?.focus();
}
byId('pack').addEventListener('click',event=>{
 const hit=sel=>event.target.closest?.(sel);
 const node=hit('#skillTree [data-skill]'),learnBtn=hit('#skillTree [data-learn]'),rebuild=hit('#skillFoot [data-rebuild]'),slot=hit('.item-slot');
 if(node)focusSkill(node.dataset.skill);
 else if(learnBtn)learnFocused();
 else if(rebuild)rebuildSkills(rebuild.dataset.rebuild);
 else if(slot?.dataset.container==='talents')focusSkill(slot.dataset.item);
});
function showAtlas(i=0){
 const scanned=fauna.filter(r=>oceanHistory.has('scan/'+r.id)).length;
 const tabs=houses.map((n,j)=>'<button data-family="'+j+'" class="chip" aria-pressed="'+(i===j)+'">'+n+'</button>').join('');
 const rows=fauna.filter(r=>r.house===i).map(r=>{
  const seen=oceanHistory.has('scan/'+r.id),fell=oceanHistory.has('fell/'+r.id);
  return '<div class="node"><div><strong>'+r.name+(r.biome&&typeof biomeName==='function'?' · '+biomeName(r.biome):'')+'</strong><p>'+(seen||fell?r.hint:'Send an echo with P to log this creature')+'</p></div><span>'+(seen?'◆':'◇')+(fell?' ✓':'')+'</span></div>';
 }).join('');
 page('FIELD RECORDS　 /　 '+scanned+' OF '+fauna.length,houses[i],'<div class="currents" style="--path:'+banners[i]+'"><nav>'+tabs+'</nav>'+rows+'<p>◆ Scanned · ✓ Defeated · First scan awards 15 XP.</p></div>',[['Journal',openJournal]]);
 for(const b of book.querySelectorAll('[data-family]'))b.onclick=()=>showAtlas(Number(b.dataset.family));
 book.querySelector('[data-family="'+i+'"]')?.focus();
}
function onWildEcho(e){
 scanFoe(e);
 if(e.camo)e.camoSeen=time+4;
 if(choir||e.boss||e===enemies[3]||!near(e,10)||!clearWater(p,e,moteDist(p,e)))return;
 if(perk('mark'))e.openTime=Math.max(e.openTime||0,.7*perk('mark'));
}
function powerFactor(){
 return 1+.10*gear(0)+(health<=2?.2*perk('stand'):0)+(riposte>0?.25*perk('counter'):0)+(perk('bond')&&near(buddy,5)?.12*perk('bond'):0);
}
// ---- The Log (voyage journal) holds the records that used to sit in the pack ----
function journalButton(parent,label,action,id){
 const b=document.createElement('button');b.type='button';b.id=id;if(label)uiText(b,label);
 b.onclick=()=>{byId('journal').close();action()};parent.append(b);return b;
}
// "Almanac": enemy atlas, accords, Mote. Called from openJournal().
function journalAlmanac(body){
 const section=document.createElement('article'),heading=document.createElement('h3'),note=document.createElement('p'),links=document.createElement('div');
 section.id='journalAlmanac';links.className='pack-links';
 uiText(heading,'Almanac');uiText(note,'Enemy atlas, accords and your companion.');
 const scanned=fauna.filter(r=>oceanHistory.has('scan/'+r.id)).length;
 journalButton(links,'Enemy atlas · '+scanned+'/'+fauna.length,()=>showAtlas(),'atlasBtn');
 journalButton(links,'Accords · '+(legacy.pledge>=0?factions[legacy.pledge].name:'Independent'),()=>showAccords(),'accordBtn');
 const mote=journalButton(links,'',()=>openMote(),'journalMote'),img=document.createElement('img'),label=document.createElement('span');
 mote.className='mote-link';img.src='mote.webp';img.alt='';img.width=32;img.height=32;uiText(label,'Mote · Companion');
 mote.append(img,label);
 section.append(heading,note,links);body.append(section);
}
// Developer tools at the bottom of the journal: the 90 s frame test.
function journalTools(body){
 const section=document.createElement('article'),heading=document.createElement('h3'),details=document.createElement('details'),summary=document.createElement('summary'),report=document.createElement('p'),start=document.createElement('button');
 section.id='journalTools';details.id='trialPanel';report.id='trialReport';start.type='button';start.id='trialStart';start.className='sm';
 uiText(heading,'Test tools');uiText(summary,'Performance · 90 s frame test');
 uiText(report,trialRun?'Recording · '+Math.floor(trialRun.seconds)+' / 90 s':trialReport||'Swim the same route for each profile. Menus pause the test. Results stay in the journal.');
 uiText(start,trialRun?'Cancel test':'Start test');
 start.onclick=()=>{byId('journal').close();beginTrial()};
 details.append(summary,report,start);section.append(heading,details);body.append(section);
}
