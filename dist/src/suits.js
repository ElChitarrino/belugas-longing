'use strict';
// Salvage rigs: ownership, passive traits, the per-suit shots, ice mechanics and the two player
// animations (suit change, healing). The `suits` table lives in world.js; its `traits` feed
// suitTrait(). Drawing of the armour is in suitgear.js.
let frost=false;
const frostBonus=1.6;                 // damage multiplier against a frozen enemy
const suitOrder=['tide','breaker','arc','frost'];
// Round-2 rigs: Thermal (heat.js), Lumen (anglerfish guardian) and Volt (electric eel guardian), see guardians.js.
const suitExtra=['thermal','lumen','volt'],suitAll=[...suitOrder,...suitExtra],suitGot=new Set();
let suitChange=null,healAnim=null,resistBank=0,voltReserve=.5,incomingHit=null;
const frozenSet=new Set(),burning=new Set();
const suitFx={rings:[],bolts:[],trail:[],trailClock:0,frostBolts:[],flashes:[],beams:[],motes:[]};
function resetSuitFx(){
 suitChange=null;healAnim=null;resistBank=0;frozenSet.clear();burning.clear();suitGot.clear();voltReserve=.5;incomingHit=null;lumenBoost=0;
 suitFx.rings.length=0;suitFx.bolts.length=0;suitFx.trail.length=0;suitFx.frostBolts.length=0;suitFx.trailClock=0;
 suitFx.flashes.length=0;suitFx.beams.length=0;suitFx.motes.length=0;suitFx.quake=null;
 edgeSeen.clear();abyssState.amount=0;abyssState.range=99;abyssState.want=0;abyssState.hinted=false;
 if(abyssState.badge&&typeof clearQuestBadge==='function')clearQuestBadge('abyss/light');
 abyssState.badge=false;
 if(typeof resetHeat==='function')resetHeat();
 if(typeof shotFx!=='undefined')shotFx.reset();
}
function suitTrait(name,id=suit){
 const traits=(suits[id]??suits.tide).traits;
 return traits[name]??suits.tide.traits[name]??0;
}
function suitOwned(id){return id==='tide'||id==='breaker'&&!!breaker||id==='arc'&&!!arc||id==='frost'&&frost||suitGot.has(id);}
function ownedSuits(){return suitAll.filter(suitOwned);}
// Contract used by the heat, tunnel, warning and shield systems (typeof-guarded on their side).
function lumenRadius(){return suit==='lumen'?suitTrait('lumen')*(1+.4*Math.min(1,lumenBoost))*(typeof darkPulseFactor==='function'?darkPulseFactor():1):0;}
function heatResist(){return Math.max(0,Math.min(1,suitTrait('heat')));}
function voltCharge(){return suit==='volt'?voltReserve:Math.max(0,voltReserve);}
function suitUsesLight(){return suit==='lumen';}
function voltImmune(){return suit==='volt';}
// Anything lit by the lure lamp is revealed: pearls, murals, secret doors and camouflaged foes ask this.
function lumenReveals(x,y,z){
 const r=lumenRadius();
 return r>0&&Math.hypot(x-p.x,y-p.y,z-p.z)<=r;
}
function voltAdd(amount){voltReserve=Math.max(0,Math.min(1,voltReserve+amount));return voltReserve;}

// ---- Suit damage identity ----------------------------------------------------------------------
// traits.damage stays the rig's even base hit (per stamina, see tests/suit-economy). On top, every rig hits far harder in its
// own niche: suitEdge() is a damage multiplier that hit() applies after its guard checks, so a niche bonus never turns a
// light shot into a guard breaker. Capped at edgeCap.
const abyssMeters=750,edgeCap=2.6;
function depthMeters(y=p.y){return (seaLevel-y)*metersPerUnit;}
function foeBody(e){
 const role=e.role,name=String(role&&role.name||'').toLowerCase(),body=role&&role.body;
 if(e.shell||body==='turtle'||/turtle|crab/.test(name))return 'shell';
 if(e.sentinel||e.kind==='diver'||/robot|drone|sentry|mech/.test(name))return 'metal';
 if(e.kind==='octopus'||body==='squid'||body==='kraken'||body==='octopus'||/octopus|squid|kraken|jelly/.test(name))return 'soft';
 return 'flesh';
}
function onSeabed(e,gap=3){return typeof bottomAt==='function'&&e.y-bottomAt(e.x,e.z)<gap;}
const clamp01=v=>Math.max(0,Math.min(1,v));
function suitEdge(enemy,id=suit,o={}){
 const body=foeBody(enemy);let k=1;
 if(id==='breaker'){
  const reach=suitTrait('reach','breaker');
  k*=1+.6*clamp01((reach-(o.dist??reach))/(reach-1));          // point blank: up to x1.6
  if(body==='shell'||body==='metal'||enemy.guardian)k*=1.6;      // cracks shells and plating
  if(onSeabed(enemy))k*=1.3;                                     // pinned against the floor
 }else if(id==='arc'){
  k*=Math.min(1.8,1+.2*Math.max(0,(o.struck||1)-1));             // every body in the circuit makes it stronger
  if(body==='metal')k*=1.4;
 }else if(id==='frost'){
  k*=enemy.frozen>0?1.5:enemy.chill>0?1.3:1;                     // shatter (stacks with frostBonus inside hit)
 }else if(id==='thermal'){
  if(enemy.burn>0)k*=1.25;
  if(body==='soft')k*=1.35;
 }else if(id==='lumen'){
  if(enemy.blind>0)k*=1.6;
  k*=1+.8*clamp01((depthMeters(enemy.y)-500)/(abyssMeters-500)); // the deep is the lamp's hunting ground
 }else if(id==='volt'){
  if(body==='metal')k*=1.6;
  if(enemy.stun>0)k*=1.3;
 }
 return Math.min(edgeCap,k);
}
const edgeTone={breaker:'#ffc66b',arc:'#8ff5ff',frost:'#e6f9ff',thermal:'#ff9a3c',lumen:'#f4ffff',volt:'#fff3a8'};
const edgeNotes={
 breaker:['Breaker crushes shells, plating and foes on the seabed','Brecher zermalmt Panzer, Metall und Gegner am Grund'],
 arc:['Arc grows stronger with every foe in the circuit','Lichtbogen wird mit jedem Gegner im Stromkreis stärker'],
 frost:['Frost shatters chilled and frozen foes','Frost zerschlägt unterkühlte und gefrorene Gegner'],
 thermal:['Thermal sears burning and soft-bodied foes','Thermo versengt brennende und weiche Gegner'],
 lumen:['Lumen strikes blinded foes and the deep hardest','Lumen trifft Geblendete und die Tiefe am härtesten'],
 volt:['Volt fries metal and stunned foes','Volt grillt Metall und betäubte Gegner']
};
const edgeSeen=new Set();
// ---- The abyss: below 750 m no light from above reaches; only the Lumen rig's lamp sees ------------------------------
// Read by the renderer together with tunnelShade(): `amount` of the view fades to black, fully black at `range` units.
const abyssState={amount:0,range:99,want:0,hinted:false,badge:false};
function abyssShade(){return abyssState;}
// True while the abyss blinds the current rig (drives the 'Too dark to see' hint in tunnels.js).
function abyssBlind(){return abyssState.want>.4&&suit!=='lumen';}
const abyssText=(en,de)=>typeof mt==='function'?mt(en,de):en;
function tickAbyss(dt){
 const live=mode==='play'&&!(typeof choir!=='undefined'&&choir)&&!(typeof tutorialActive!=='undefined'&&tutorialActive);
 const meters=depthMeters(),u=live?clamp01((meters-(abyssMeters-20))/30):0,want=u*u*(3-2*u),lamp=suit==='lumen';
 abyssState.want=want;
 const goal=lamp?want*.9:want*.97,range=lamp?Math.max(8,lumenRadius()*1.3+2):7;
 abyssState.amount+=(goal-abyssState.amount)*(1-Math.exp(-dt*4));
 abyssState.range+=((want>.01?range:99)-abyssState.range)*(1-Math.exp(-dt*(want>.01?6:3)));
 if(want<=.01&&abyssState.amount<.02){abyssState.amount=0;abyssState.range=99;}
 if(want>.4&&!abyssState.hinted){
  abyssState.hinted=true;
  if(typeof announce==='function')announce(abyssText('The abyss swallows all light · Only the Lumen suit can see below 750 m','Der Abgrund verschluckt alles Licht · Nur der Lumen-Anzug sieht unter 750 m'),5);
 }
 if(live&&meters<700)abyssState.hinted=false;
 const lost=want>.4&&!lamp;
 if(lost&&!abyssState.badge&&typeof setQuestBadge==='function'){
  setQuestBadge({id:'abyss/light',title:abyssText('Wear the Lumen suit','Den Lumen-Anzug tragen'),detail:abyssText('Below 750 m the abyss is pitch black. Only the Lumen suit\'s lamp lights the way.','Unter 750 m ist der Abgrund stockdunkel. Nur die Lampe des Lumen-Anzugs leuchtet den Weg.'),kind:'quest',priority:2,marker:false});
  abyssState.badge=true;
 }else if(!lost&&abyssState.badge){
  if(typeof clearQuestBadge==='function')clearQuestBadge('abyss/light');
  abyssState.badge=false;
 }
}
// A suit shot landing on a foe: base damage times the rig's edge, with a coloured burst when the niche bonus kicks in.
function suitHit(enemy,amount,dx,dz,dy,id=suit,o){
 const edge=suitEdge(enemy,id,o),before=enemy.hp;
 hit(enemy,amount,dx,dz,dy,edge);
 if(edge>=1.3&&enemy.hp<before){
  sparks(enemy.x,enemy.y+.2,enemy.z,edgeTone[id]||'#ffffff',Math.round(4+6*(edge-1)));
  suitFx.rings.push({x:enemy.x,y:enemy.y,z:enemy.z,r0:.3,r1:1+.6*edge,age:0,life:.32,color:edgeTone[id]||'#ffffff'});
  if(edge>=1.5&&!edgeSeen.has(id)&&edgeNotes[id]&&typeof announce==='function'){edgeSeen.add(id);announce(battleText(...edgeNotes[id])+' ×'+edge.toFixed(1),2.6);}
 }
 return edge;
}
// Short German/English blurbs for the three round-2 rigs (Gear tab inspector).
function suitBlurb(id){
 const t=battleText;
 if(id==='tide')return ' · '+t('Quick shots · hold F for a heavier jet','Schnelle Schüsse · F halten für einen stärkeren Strahl');
 if(id==='breaker')return ' · '+t('Heavy close-range slam shakes the seabed · crushes shells, metal and foes on the floor · opens bulkheads · takes less damage','Schwerer Nahkampfschlag erschüttert den Grund · zermalmt Panzer, Metall und Gegner am Boden · öffnet Schotts · steckt mehr ein');
 if(id==='arc')return ' · '+t('Shock bursts jump between foes, stronger the more are caught · powers blue relays','Stromstöße springen zwischen Gegnern über, je mehr, desto stärker · versorgt blaue Relais');
 if(id==='frost')return ' · '+t('Ice shots freeze foes in place · shatters frozen foes','Eisschüsse frieren Gegner fest · zerschlägt gefrorene Gegner');
 if(id==='thermal')return ' · '+t('Heat resistant 85% · sears burning and soft foes · slower swimmer · swims through lava plumes','Hitzebeständig 85 % · versengt brennende und weiche Gegner · langsamer · durchschwimmt Lavafontänen');
 if(id==='lumen')return ' · '+t('Lure lamp lights the dark · the only rig that sees below 750 m · Flash blinds · hits blinded and deep foes hard · seen from farther','Köderlampe leuchtet · sieht als einziger Anzug unter 750 m · Blitz blendet · trifft Geblendete und Tiefseegegner hart · wird früher entdeckt');
 if(id==='volt')return ' · '+t('Ranged lightning bolt chains between foes · fries metal and stunned foes · static field · immune to shocks · weak to water shots','Weitreichender Blitz springt zwischen Gegnern über · grillt Metall und Betäubte · Statisches Feld · immun gegen Schocks · schwach gegen Wasserschüsse');
 return '';
}
function suitGlyph(id){
 return id==='tide'?'M2 16q9 -12 18 0t18 0M5 22q7 -9 15 0t15 0M12 9q8 -8 16 0':
  id==='arc'?'M23 2L8 16h10l-2 10L32 11H21Z':
  id==='frost'?'M20 1v26M7 8l26 12M7 20l26-12M16 3l4 4 4-4M16 25l4-4 4 4':
  id==='thermal'?'M20 2c6 6 9 10 9 15a9 9 0 0 1-18 0c0-3 2-5 4-7 0 3 2 4 3 4-1-4 0-8 2-12zM12 26h16':
  id==='lumen'?'M6 20c4-8 12-8 18-3M24 17c2 0 5 2 5 5M24 17c-1-5-5-9-9-11M15 6a2.500 2.500 0 1 0 .1 0ZM9 22l3 2M13 24l3 2':
  id==='volt'?'M4 14h6l3-8 5 16 4-12 2 4h8M6 22h28':
  'M4 13l7-9 9 10 9-10 7 9-16 12Z';
}
// Backward-compatible restore: older saves carry only suit/arc/breaker.
function restoreSuits(data){
 const list=Array.isArray(data.ownedSuits)?data.ownedSuits:[];
 frost=!!data.frost||list.includes('frost')||data.suit==='frost';
 if(list.includes('arc'))arc=true;
 resetSuitFx();
 for(const id of suitExtra)if(list.includes(id)||data.suit===id)suitGot.add(id);
}
// Own a suit and (by default) put it on.
function grantSuit(id,equip=true){
 if(!suits[id]||id==='tide')return false;
 if(id==='breaker')breaker=true;else if(id==='arc')arc=true;else if(id==='frost')frost=true;else if(suitExtra.includes(id))suitGot.add(id);
 if(typeof csSuitFound==='function')csSuitFound(id);
 if(equip)beginSuitChange(id);
 return true;
}
function cycleSuit(){
 const list=ownedSuits();
 if(list.length<2)return false;
 beginSuitChange(list[(list.indexOf(suit)+1)%list.length]);
 return true;
}
// Roughly a third of the Arc rigs lying on the seabed are Frost rigs instead. The choice is a hash
// of the find id, so the seeded open-water generation (and its test baseline) is untouched.
function frostFind(f){
 if(f.kind!=='suit'||f.variant!=='arc')return f;
 let h=2166136261;
 for(let i=0;i<f.id.length;i++){h^=f.id.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
 return h%3===0?{...f,variant:'frost',label:suits.frost.name+' rig'}:f;
}
// Damage absorbed by the worn rig (combat damage only; whole numbers stay whole, never below 1).
function suitReduce(source,amount){
 if(source!=='combat')return amount;
 // Volt is a good conductor: water-based projectiles (spit, ink, bubble mines, sonic) hit 25% harder.
 const wet=suitTrait('wet');
 if(wet>0&&incomingHit?.water&&amount>0)amount=Number.isInteger(amount)?Math.max(1,Math.round(amount*(1+wet))):amount*(1+wet);
 const r=suitTrait('resist');
 if(!(r>0)||!(amount>0))return amount;
 const reduced=amount*(1-r);
 if(!Number.isInteger(amount))return Math.max(.25,reduced);
 // Whole-number hits: round, but carry the rounding error to the next hit (error diffusion in resistBank) so a 10% or 15% rig
 // really absorbs 10% or 15% over a fight even when each hit is only 2-5. Before, round() threw it away: Frost's 10% did
 // nothing below 5 damage. A hit never drops below 1 (a 1-damage hit is always 1), and that forfeited remainder is not banked.
 if(amount<=1)return amount;
 const want=reduced+resistBank,out=Math.round(want);
 if(out<1){resistBank=0;return 1;}
 resistBank=Math.max(-1,Math.min(1,want-out));
 return out;
}

// ---- Suit change -----------------------------------------------------------------------------
const suitChangeSeconds=.7;
function beginSuitChange(next){
 if(!suits[next])return false;
 const from=suit;
 cancelFire();suit=next;resistBank=0;
 if(typeof updateHud==='function')updateHud();
 if(from===next)return true;
 const dur=preferences.motion?.28:suitChangeSeconds;
 suitChange={from,to:next,age:0,dur};
 const color=suits[next].color;
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.5,r1:2.6,age:0,life:dur*1.05,color,follow:true});
 if(!preferences.motion)suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.3,r1:1.7,age:-.14,life:dur*.9,color:'#ffffff',follow:true});
 sparks(p.x,p.y,p.z,color,preferences.motion?6:16);
 if(typeof csSuitChange==='function'&&csSuitChange(from,next,dur))void 0;else{
 if(typeof suitSound==='function')suitSound('suitChange',false);
 if(typeof tone==='function')tone(250,next==='frost'?640:385,.16);}
 return true;
}
// 0..1 progress of the transformation (1 when idle).
function suitChangeProgress(){return suitChange?Math.min(1,suitChange.age/suitChange.dur):1;}
// Assembly of one armour piece, 0..1: pieces of the new suit arrive one after another.
function suitPieceProgress(index,count=12){
 if(!suitChange)return 1;
 const u=suitChange.age/suitChange.dur;
 return Math.max(0,Math.min(1,(u*1.55-.12-index/Math.max(1,count)*.6)*1.7));
}
// The old suit comes apart in the first third.
function suitFadeProgress(){
 if(!suitChange)return 0;
 return Math.max(0,1-suitChange.age/(suitChange.dur*.32));
}
// Brief tint of the body in the suit colour while changing.
function suitFlash(){
 if(!suitChange)return 0;
 const u=suitChange.age/suitChange.dur;
 return Math.sin(Math.PI*Math.min(1,u*1.15))**2*(preferences.motion?.25:1);
}

// Body tint per suit (the skinned model multiplies its colour by this), brightened while changing.
const suitTints={tide:[1,1,1],breaker:[1.1,.9,.72],arc:[.62,.9,1.1],frost:[.82,1.02,1.18],thermal:[1.14,.84,.7],lumen:[.7,.98,1.22],volt:[.92,.98,1.24]};
function suitBodyTint(){
 const base=suitTints[suit]??suitTints.tide,flash=suitFlash()*.5;
 const out=flash>.01?base.map(v=>v+flash):base;
 // The last F shot leaves a glow in the rig's own colour (each rig has its own tint, see shotFx).
 const glow=typeof shotFx!=='undefined'?shotFx.bodyTint():null;
 return glow?out.map((v,i)=>v+glow[i]):out;
}

// ---- Healing ---------------------------------------------------------------------------------
function playHealAnim(amount=0){
 healAnim={age:0,dur:preferences.motion?.4:.8,amount};
 if(typeof suitSound==='function')suitSound('heal',false);
 if(typeof tone==='function')tone(520,880,.34,.05);
 if(typeof sparks==='function')sparks(p.x,p.y,p.z,'#9dffb0',preferences.motion?4:10);
 return healAnim;
}
function healProgress(){return healAnim?Math.min(1,healAnim.age/healAnim.dur):1;}
// Head tilt and nod: added to the neck bones by rigPose (frozen under reduced motion).
function healPose(A){
 if(!healAnim||preferences.motion)return;
 const k=Math.sin(Math.PI*healProgress())**1.3;
 A[5]+=.24*k;A[3]-=.14*k;A[6]-=.06*k;
}

// ---- Ice -------------------------------------------------------------------------------------
function frozenPower(enemy){return enemy.boss||enemy===enemies[3]?.5:1;}
// Thaw immunity: once ice breaks the foe cannot be frozen again for a while (it is only chilled, slowed by 40%), so Frost can no
// longer keep one foe frozen for ever (it did: 83% uptime on a plain foe, 48% on a boss). Plain foes: 2 s frozen, 3 s immune
// (at most 40% uptime); bosses and the sector warden: 1 s frozen, 8 s immune (at most 11%). A frozen foe is never re-extended.
const thawImmunity=3,bossThawImmunity=8;
function thawWindow(enemy){return frozenPower(enemy)<1?bossThawImmunity:thawImmunity;}
function chillEnemy(enemy,seconds=3){
 if(!enemy.hp)return false;
 enemy.chill=Math.max(enemy.chill||0,seconds);
 enemy.cold=(enemy.cold||0)+1;
 if(enemy.cold>=2)return freezeEnemy(enemy);
 if(typeof csStatus==='function')csStatus('chill',enemy);
 sparks(enemy.x,enemy.y,enemy.z,'#cfefff',5);
 return false;
}
function freezeEnemy(enemy,seconds=suitTrait('freeze','frost')||2){
 if(!enemy.hp)return false;
 const was=enemy.frozen>0,length=seconds*frozenPower(enemy);
 enemy.cold=0;
 if(was)return false;
 if(enemy.thaw>0){enemy.chill=Math.max(enemy.chill||0,2);sparks(enemy.x,enemy.y,enemy.z,'#cfefff',4);return false;}
 enemy.chill=Math.max(enemy.chill||0,length+1.2);
 enemy.frozen=length;enemy.frozenFor=length;enemy.wind=0;enemy.lunge=0;
 frozenSet.add(enemy);
 sparks(enemy.x,enemy.y,enemy.z,'#d9f6ff',14);
 suitFx.rings.push({x:enemy.x,y:enemy.y,z:enemy.z,r0:.3,r1:1.8,age:0,life:.45,color:'#cdefff'});
 if(typeof csStatus==='function'&&csStatus('freeze',enemy))void 0;else if(typeof playFoley==='function')playFoley('freeze',enemy,.45,36);
 return true;
}
function shatterIce(enemy,killed){
 frozenSet.delete(enemy);
 sparks(enemy.x,enemy.y,enemy.z,'#e6f9ff',killed?26:12);
 suitFx.rings.push({x:enemy.x,y:enemy.y,z:enemy.z,r0:.4,r1:killed?3:2,age:0,life:.5,color:'#e6f9ff'});
 if(typeof csStatus==='function'&&csStatus(killed?'shatterKill':'shatter',enemy))void 0;else if(typeof playFoley==='function')playFoley('shatter',enemy,killed?.6:.4,36);
}
// Called from the enemy loop. True means the enemy loses this tick (frozen, or slowed by the chill).
function frostTick(enemy,dt){
 if(enemy.frozen>0){
  if(!enemy.hp){enemy.frozen=0;shatterIce(enemy,true);return false;}
  enemy.frozen-=dt;enemy.flash=Math.max(0,(enemy.flash||0)-dt);
  if(enemy.frozen<=0){enemy.frozen=0;enemy.thaw=thawWindow(enemy);shatterIce(enemy,false);}
  return true;
 }
 if(enemy.stun>0){
  // Volt stun: the enemy loses the whole tick, then a short slow follows.
  if(!enemy.hp){enemy.stun=0;return false;}
  enemy.stun-=dt;enemy.flash=Math.max(0,(enemy.flash||0)-dt);
  if(enemy.stun<=0){enemy.stun=0;enemy.chill=Math.min(enemy.chill||0,.3);}
  return true;
 }
 if(enemy.chill>0){
  enemy.chill=Math.max(0,enemy.chill-dt);
  if(!enemy.chill)enemy.cold=0;
  // A chilled enemy loses 40% of its ticks: it moves, turns and winds up at 60% speed.
  enemy.chillAcc=(enemy.chillAcc||0)+.4;
  if(enemy.chillAcc>=1){enemy.chillAcc-=1;return true;}
 }
 return false;
}
function frostRange(heavy){
 let range=10;
 if(typeof shotRange==='function'){
  const v=Number(shotRange(heavy));
  if(Number.isFinite(v)&&v>0)range=v>60?v/(typeof metersPerUnit==='number'?metersPerUnit:5):v;
 }
 return range*.9;
}
function aimAt(origin,maxDist){
 // With the mouse captured the bolt follows the camera (see weapons.js), otherwise Sola's heading.
 const steered=typeof pointerLocked==='function'&&pointerLocked()&&!lock&&typeof lookDirection==='function';
 const base=steered?lookDirection():{dx:p.dx,dy:p.dy,dz:p.dz};
 if(steered){p.dx=base.dx;p.dy=base.dy;p.dz=base.dz;}
 let aim=base,best=.72;
 for(const enemy of (lock?.hp?[lock]:enemies)){
  const x=enemy.x-origin.x,y=enemy.y-origin.y,z=enemy.z-origin.z,dist=Math.hypot(x,y,z);
  if(!enemy.hp||dist<.1||dist>maxDist||concealed(enemy))continue;
  const dot=(x*base.dx+y*base.dy+z*base.dz)/dist;
  if((dot>best||lock===enemy)&&clearWater(origin,enemy,dist)){best=dot;aim={dx:x/dist,dy:y/dist,dz:z/dist};}
 }
 return aim;
}
// kind: 'frost' (default), 'ember' (Thermal), 'lumen' (Lumen light dart) or 'volt' (Volt lightning bolt); they share the bolt list.
const boltKinds={frost:{speed:44,spray:'frost'},ember:{speed:32,spray:'breaker'},lumen:{speed:54,spray:'impact'},volt:{speed:56,spray:'arc'}};
function frostBolt(kind='frost'){
 const spec=boltKinds[kind]||boltKinds.frost,origin={x:p.x,y:p.y,z:p.z},range=frostRange(false),speed=spec.speed;
 const aim=aimAt(origin,range);
 suitFx.frostBolts.push({...origin,...aim,t:range/speed,speed,age:0,kind});
 if(typeof csProj==='function')csProj(boltKinds[kind]?kind:'frost',suitFx.frostBolts.at(-1));
 sprayBurst(p.x+aim.dx*.9,p.y+aim.dy*.9,p.z+aim.dz*.9,aim.dx,aim.dy,aim.dz,.5,spec.spray,false);
 return suitFx.frostBolts.at(-1);
}
// Charged frost nova: a ring of ice that freezes everything around Sola.
function frostNova(){
 const reach=4.6;let frozen=0;
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>reach||!clearWater(p,enemy,Math.max(.15,dist)))continue;
  const d=Math.max(.15,dist);
  suitHit(enemy,1,x/d*.5,z/d*.5,y/d*.5,'frost');
  if(enemy.hp&&freezeEnemy(enemy))frozen++;
 }
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.5,r1:reach,age:0,life:.6,color:'#cdefff'});
 suitFx.rings.push({x:p.x,y:p.y-.1,z:p.z,r0:.3,r1:reach*.7,age:-.08,life:.5,color:'#ffffff'});
 sprayBurst(p.x,p.y,p.z,0,1,0,reach*.9,'frost',false);
 if(typeof shotFx!=='undefined')shotFx.hero('frostNova',p.x,p.y,p.z,reach/4.6);
 sparks(p.x,p.y,p.z,'#e6f9ff',20);
 if(typeof feelImpact==='function')feelImpact(.5);
 return frozen;
}
function advanceFrostBolts(dt){
 const list=suitFx.frostBolts;
 for(const bolt of list){
  if(bolt.kind==='volt')voltSteer(bolt,dt);
  const step=Math.min(bolt.t,dt)*bolt.speed,sx=bolt.x,sy=bolt.y,sz=bolt.z;
  bolt.x+=bolt.dx*step;bolt.y+=bolt.dy*step;bolt.z+=bolt.dz*step;bolt.t-=dt;bolt.age+=dt;
  if(blocked(bolt.x,bolt.z,0,bolt.y)||!clearWater({x:sx,y:sy,z:sz},bolt,step*3)){
   if(typeof shotFx!=='undefined'&&bolt.kind!=='frost')shotFx.impact(bolt.kind,sx,sy,sz,bolt.dx,bolt.dy,bolt.dz,.8);else sprayBurst(sx,sy,sz,-bolt.dx,-bolt.dy,-bolt.dz,.7,(boltKinds[bolt.kind]||boltKinds.frost).spray,false);sparks(sx,sy,sz,bolt.kind==='ember'?'#ffb36a':bolt.kind==='lumen'?'#bff8ff':bolt.kind==='volt'?'#fff3a8':'#d9f6ff',6);bolt.t=0;bolt.end='rock';continue;
  }
  for(const enemy of enemies){
   if(!enemy.hp)continue;
   const along=Math.min(step,Math.max(0,(enemy.x-sx)*bolt.dx+(enemy.y-sy)*bolt.dy+(enemy.z-sz)*bolt.dz));
   if(Math.hypot(enemy.x-sx-bolt.dx*along,enemy.y-sy-bolt.dy*along,enemy.z-sz-bolt.dz*along)>(enemy.hitR??(enemy.kind==='monsterfish'?2:enemy.guardian?1.9:.95))+(bolt.kind==='volt'?.3:0))continue;
   if(bolt.kind==='ember')emberStrike(enemy,bolt);else if(bolt.kind==='lumen')lumenStrike(enemy,bolt);else if(bolt.kind==='volt')voltStrike(enemy,bolt);else frostStrike(enemy,bolt);
   bolt.t=0;bolt.end='enemy';break;
  }
  if(bolt.t<=0&&!bolt.end&&bolt.kind==='volt')voltFizzle(bolt);
 }
 if(typeof csProjStep==='function')csProjStep(list,dt);
 suitFx.frostBolts=list.filter(b=>b.t>0);
}
// One frost shot reaching an enemy: damage (with the frozen bonus inside hit) and chill/freeze.
function frostStrike(enemy,bolt){
 sprayBurst(bolt.x,bolt.y,bolt.z,-bolt.dx,-bolt.dy,-bolt.dz,.9,'frost',false);
 if(typeof shotFx!=='undefined')shotFx.impact('frost',bolt.x,bolt.y,bolt.z,bolt.dx,bolt.dy,bolt.dz,1);
 const push=suitTrait('knock','frost');
 suitHit(enemy,suitTrait('damage','frost'),bolt.dx*push,bolt.dz*push,bolt.dy*push,'frost');
 if(enemy.hp)chillEnemy(enemy);
}

// ---- The other suits' shots ------------------------------------------------------------------
function breakerShock(){
 const reach=suitTrait('reach','breaker'),knock=suitTrait('knock','breaker'),damage=suitTrait('damage','breaker');
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>=reach||!clearWater(p,enemy,dist))continue;
  const d=Math.max(.15,dist);
  suitHit(enemy,damage,x/d*knock,z/d*knock,y/d*knock,'breaker',{dist});
  if(enemy.hp){enemy.cool=Math.max(enemy.cool||0,.9);if(bossStagger(enemy))enemy.wind=0;}   // the shockwave staggers (bosses once per bossStaggerGap)
 }
 strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,reach);
 activateHardware('breaker');
 if(!gateOpen&&near(barricade,reach-.55)){
  gateOpen=true;if(typeof csWorld==='function')csWorld('barricade',barricade);updateHud();saveCampaign();announce('Bulkhead breached · The floodway is open');
 }
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.5,r1:reach,age:0,life:.5,color:'#ffc66b'});
 suitFx.rings.push({x:p.x,y:p.y+.2,z:p.z,r0:.3,r1:reach*.75,age:-.07,life:.45,color:'#fff0c4'});
 sprayBurst(p.x,p.y,p.z,0,1,0,reach,'breaker',false);
 if(typeof vfx!=='undefined')vfx.play('shockwave',p.x,p.y,p.z,{scale:reach/6});
 if(typeof shotFx!=='undefined')shotFx.hero('breakerSlam',p.x,p.y,p.z,reach/3.9);
 for(const side of [-1,1]){
  const cs=Math.cos(swimYaw),sn=Math.sin(swimYaw);
  sprayBurst(p.x+side*.65*cs,p.y+.2,p.z-side*.65*sn,side*cs,0,-side*sn,.85,'impact',false);
 }
 breakerQuake();
 if(typeof feelImpact==='function')feelImpact(.7);
}
// The slam also shakes the seabed: dust rings run out along the floor, rocks bounce, and foes near the floor in a wider
// ring are knocked off balance (light damage, a short stagger). Far above the floor only a weaker tremor shows.
function breakerQuake(){
 const radius=suitTrait('quake','breaker')||6.5,reach=suitTrait('reach','breaker');
 const floor=typeof bottomAt==='function'?bottomAt(p.x,p.z):-Infinity,height=p.y-floor,grounded=Number.isFinite(height)&&height<12;
 const gy=grounded?floor+.15:p.y-1.2;
 let shaken=0;
 if(grounded)for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,z=enemy.z-p.z,flat=Math.hypot(x,z);
  if(flat>radius||Math.hypot(x,enemy.y-p.y,z)<reach||!onSeabed(enemy,3.2))continue;
  const d=Math.max(.15,flat);
  suitHit(enemy,1,x/d*.9,z/d*.9,.6,'breaker',{dist:reach});
  if(enemy.hp){enemy.cool=Math.max(enemy.cool||0,.6);if(bossStagger(enemy))enemy.wind=0;}
  shaken++;
 }
 const scale=grounded?radius/6.5:.6;
 suitFx.rings.push({x:p.x,y:gy,z:p.z,r0:.8,r1:radius*(grounded?1:.6),age:-.05,life:.8,color:'#a08a62'});
 if(grounded){
  suitFx.rings.push({x:p.x,y:gy+.05,z:p.z,r0:.4,r1:radius*.7,age:-.18,life:.7,color:'#7a6a52'});
  for(let i=0;i<6;i++){const a=swimYaw+i*TAU/6,r=radius*.55;sprayBurst(p.x+Math.sin(a)*r,gy+.2,p.z+Math.cos(a)*r,Math.sin(a)*.4,1,Math.cos(a)*.4,.7,'impact',false);}
  sparks(p.x,gy+.3,p.z,'#e2cf9f',preferences.motion?6:14);
 }
 if(typeof vfx!=='undefined')vfx.play('quake',p.x,gy,p.z,{scale,kind:grounded?'ground':'water'});
 if(!preferences.motion)impact=Math.max(impact,grounded?.62:.48);
 const rumble=typeof csPlay==='function'&&csPlay('cmb.breaker.quake',{x:p.x,y:gy,z:p.z},{vol:grounded?.9:.5,delay:.06});
 if(!rumble&&grounded&&typeof playFoley==='function')playFoley('impactHeavy',{x:p.x,y:gy,z:p.z},.45,36);
 suitFx.quake={x:p.x,y:gy,z:p.z,grounded,shaken,at:time};
 return shaken;
}
// Arc: every enemy in reach is struck, then the current jumps on to nearby enemies (chain).
function arcChain(){
 const reach=suitTrait('reach','arc'),damage=suitTrait('damage','arc'),links=suitTrait('chain','arc');
 // The whole circuit is found first: its size is Arc's edge (suitEdge), so every foe in it is struck harder.
 const struck=[],from=new Map();
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>=reach||!clearWater(p,enemy,dist))continue;
  struck.push(enemy);
 }
 const primary=struck.length;
 // Conduction: up to `links` further enemies within 4.2 units of an already struck one.
 let jumps=0;
 for(let i=0;i<struck.length&&jumps<links;i++){
  const src=struck[i];
  for(const enemy of enemies){
   if(jumps>=links)break;
   if(!enemy.hp||struck.includes(enemy))continue;
   const dist=Math.hypot(enemy.x-src.x,enemy.y-src.y,enemy.z-src.z);
   if(dist>4.2||!clearWater(src,enemy,Math.max(.15,dist)))continue;
   struck.push(enemy);from.set(enemy,src);jumps++;
  }
 }
 const ctx={struck:struck.length};
 struck.forEach((enemy,i)=>{
  const a=i<primary?p:from.get(enemy),x=enemy.x-a.x,y=enemy.y-a.y,z=enemy.z-a.z,d=Math.max(.15,Math.hypot(x,y,z));
  suitHit(enemy,i<primary?damage:1,x/d,z/d,y/d,'arc',ctx);
  suitFx.bolts.push({a:{x:a.x,y:a.y,z:a.z},b:{x:enemy.x,y:enemy.y,z:enemy.z},age:i<primary?0:-.08*(i-primary+2),seed:Math.random()*99,ribbon:true,life:.5});
  if(typeof csArc==='function')csArc(a,enemy,'arc');
 });
 // Nothing in reach: the plasma still licks out and fades, so the shot never looks dead.
 if(!struck.length)for(let i=0;i<3;i++){
  const ang=swimYaw+(i-1)*.95+(Math.random()-.5)*.4,len=reach*(.55+.25*Math.random());
  suitFx.bolts.push({a:{x:p.x,y:p.y,z:p.z},b:{x:p.x+Math.sin(ang)*len,y:p.y+(Math.random()-.5)*len*.5,z:p.z+Math.cos(ang)*len},age:-.04*i,seed:Math.random()*99,ribbon:true,life:.36});
 }
 strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,reach);
 activateHardware('arc');
 sprayBurst(p.x,p.y,p.z,0,1,0,reach*.55,'arc',false);   // a smaller splash: the teal ribbons are the picture
 for(const side of [-1,1]){
  const cs=Math.cos(swimYaw),sn=Math.sin(swimYaw);
  sprayBurst(p.x+side*.65*cs,p.y+.2,p.z-side*.65*sn,side*cs,0,-side*sn,.85,'impact',false);
 }
 return struck.length;
}
// Entry point from weapons.js for every suit except Tide. True when handled.
function suitShot(id,heavy){
 if(id==='thermal'){if(heavy)emberBurst();else frostBolt('ember');}
 else if(id==='lumen'){if(heavy)lumenFlash();else frostBolt('lumen');}
 else if(id==='volt'){if(heavy)voltDischarge();else voltBolt();}
 else if(id==='breaker')breakerShock();
 else if(id==='arc')arcChain();
 else if(id==='frost'){if(heavy)frostNova();else frostBolt();}
 else return false;
 if(typeof shotFx!=='undefined')shotFx.fire(id,heavy);
 return true;
}


// ---- Thermal, Lumen and Volt shots (round 2) ---------------------------------------------------
let lumenBoost=0;
function igniteEnemy(enemy,seconds=3){
 if(!enemy.hp)return false;
 if(!(enemy.burn>0)&&typeof csStatus==='function')csStatus('ignite',enemy);
 enemy.burn=Math.max(enemy.burn||0,seconds);enemy.burnT=Math.min(enemy.burnT||.75,.75);burning.add(enemy);
 if(enemy.frozen>0)enemy.frozen=Math.min(enemy.frozen,.2);
 return true;
}
function emberStrike(enemy,bolt){
 if(typeof shotFx!=='undefined')shotFx.impact('ember',bolt.x,bolt.y,bolt.z,bolt.dx,bolt.dy,bolt.dz,1);else sprayBurst(bolt.x,bolt.y,bolt.z,-bolt.dx,-bolt.dy,-bolt.dz,.9,'breaker',false);
 const push=suitTrait('knock','thermal');
 suitHit(enemy,suitTrait('damage','thermal'),bolt.dx*push,bolt.dz*push,bolt.dy*push,'thermal');
 sparks(bolt.x,bolt.y,bolt.z,'#ffb36a',8);
 if(enemy.hp)igniteEnemy(enemy);
}
// Charged Thermal: a ring of molten spray round Sola. Everything near is hit and set alight.
function emberBurst(){
 const reach=suitTrait('reach','thermal'),damage=suitTrait('damage','thermal');let struck=0;
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>reach||!clearWater(p,enemy,Math.max(.15,dist)))continue;
  const d=Math.max(.15,dist);
  suitHit(enemy,damage,x/d*1.4,z/d*1.4,y/d*1.4,'thermal');struck++;
  if(enemy.hp)igniteEnemy(enemy,4);
 }
 strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,reach);
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.5,r1:reach,age:0,life:.55,color:'#ff8a3a'});
 suitFx.rings.push({x:p.x,y:p.y+.2,z:p.z,r0:.3,r1:reach*.7,age:-.07,life:.45,color:'#ffe0a0'});
 sprayBurst(p.x,p.y,p.z,0,1,0,reach*.9,'breaker',false);
 if(typeof shotFx!=='undefined')shotFx.hero('emberRing',p.x,p.y,p.z,reach/6);
 sparks(p.x,p.y,p.z,'#ff9a3c',18);
 if(typeof feelImpact==='function')feelImpact(.6);
 return struck;
}
function lumenStrike(enemy,bolt){
 if(typeof shotFx!=='undefined')shotFx.impact('lumen',bolt.x,bolt.y,bolt.z,bolt.dx,bolt.dy,bolt.dz,1);else sprayBurst(bolt.x,bolt.y,bolt.z,-bolt.dx,-bolt.dy,-bolt.dz,.6,'impact',false);
 const push=suitTrait('knock','lumen');
 suitHit(enemy,suitTrait('damage','lumen'),bolt.dx*push,bolt.dz*push,bolt.dy*push,'lumen');
 sparks(bolt.x,bolt.y,bolt.z,'#bff8ff',6);
 if(enemy.hp)blindEnemy(enemy,.8);
}
// A blinded enemy loses sight of Sola: it cancels its attack, cannot start another and mills about.
function blindEnemy(enemy,seconds=3){
 if(!enemy.hp)return false;
 const length=seconds*(enemy.boss?.5:enemy.guardian?.7:1);
 if(!(enemy.blind>0)&&typeof csStatus==='function')csStatus('blind',enemy);
 enemy.blind=Math.max(enemy.blind||0,length);
 enemy.wind=0;enemy.lunge=0;enemy.spinT=0;enemy.comboLeft=0;enemy.cool=Math.max(enemy.cool||0,.5);
 sparks(enemy.x,enemy.y,enemy.z,'#f4ffff',7);
 return true;
}
function lumenFlash(){
 const reach=suitTrait('reach','lumen'),seconds=suitTrait('blind','lumen')||3;
 const origin={x:p.x,y:p.y,z:p.z},aim=aimAt(origin,reach);
 let blinded=0;
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>reach||dist<.1)continue;
  const dot=(x*aim.dx+y*aim.dy+z*aim.dz)/dist;
  if(dot<.5||!clearWater(p,enemy,dist))continue;
  if(blindEnemy(enemy,seconds))blinded++;
 }
 lumenBoost=3;
 suitFx.flashes.push({x:p.x,y:p.y,z:p.z,dx:aim.dx,dy:aim.dy,dz:aim.dz,age:0,life:.6,range:reach});
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.4,r1:reach*.55,age:0,life:.5,color:'#d8ffff'});
 if(typeof shotFx!=='undefined')shotFx.hero('lumenShell',p.x,p.y,p.z,reach/12,[aim.dx,aim.dy,aim.dz]);
 sparks(p.x+aim.dx*2,p.y+aim.dy*2,p.z+aim.dz*2,'#f4ffff',16);
 if(typeof feelImpact==='function')feelImpact(.35);
 return blinded;
}
function stunEnemy(enemy,seconds=1){
 if(!enemy.hp)return false;
 const length=seconds*(enemy.boss?.4:enemy.guardian?.5:1);
 if(!(enemy.stun>0)&&typeof csStatus==='function')csStatus('stun',enemy);
 enemy.stun=Math.max(enemy.stun||0,length);enemy.chill=Math.max(enemy.chill||0,enemy.stun+.05);
 if(bossStagger(enemy)){enemy.wind=0;enemy.lunge=0;enemy.spinT=0;enemy.comboLeft=0;}
 return true;
}
const voltArc=(a,b,life=.3,color='#fff3a8')=>(typeof csArc==='function'&&csArc(a,b,'volt'),typeof vfx!=='undefined'&&vfx.play('volt',a.x,a.y,a.z,{to:b}),suitFx.bolts.push({a:{x:a.x,y:a.y,z:a.z},b:{x:b.x,y:b.y,z:b.z},age:0,life,color,kind:'volt',seed:Math.random()*99}));
// Chain lightning, now a ranged shot: a fast bolt of lightning flies out (up to `range` units), bending a little toward the
// foe it was aimed at. On impact it strikes that foe and jumps on, up to `chain` foes in all, each hop within 5.5 units.
// With reserve in the rig (8% per shot) it is full strength and stuns; a drained rig still fires at 60%.
function voltBolt(){
 const range=suitTrait('range','volt')||22,charged=voltReserve>=.08,power=charged?1:.6;
 if(charged)voltAdd(-.08);
 const origin={x:p.x,y:p.y+.1,z:p.z},aim=aimAt(origin,range);
 // Homing target: the best-centred foe in a forward cone, nearer ones winning when they are about as centred.
 let target=null,best=-Infinity;
 for(const enemy of (lock?.hp?[lock]:enemies)){
  const x=enemy.x-origin.x,y=enemy.y-origin.y,z=enemy.z-origin.z,dist=Math.hypot(x,y,z);
  if(!enemy.hp||dist<.1||dist>range||concealed(enemy))continue;
  const dot=(x*aim.dx+y*aim.dy+z*aim.dz)/dist,score=dot-.08*dist/range;
  if(lock!==enemy&&(dot<=.5||score<=best))continue;
  if(clearWater(origin,enemy,dist)){best=score;target=enemy;}
 }
 const speed=boltKinds.volt.speed;
 const bolt={x:origin.x+aim.dx*.6,y:origin.y+aim.dy*.6,z:origin.z+aim.dz*.6,...aim,t:range/speed,speed,age:0,kind:'volt',target,power,charged,seed:Math.random()*99};
 suitFx.frostBolts.push(bolt);
 if(typeof csProj==='function')csProj('volt',bolt);
 sprayBurst(p.x+aim.dx*.9,p.y+aim.dy*.9,p.z+aim.dz*.9,aim.dx,aim.dy,aim.dz,.45,'arc',false);
 activateHardware('volt');
 return bolt;
}
// Mild homing: the bolt turns toward its target while the target stays in a forward cone.
function voltSteer(bolt,dt){
 const tg=bolt.target;
 if(!tg||!tg.hp)return;
 const x=tg.x-bolt.x,y=tg.y-bolt.y,z=tg.z-bolt.z,l=Math.hypot(x,y,z);
 if(l<.2||(x*bolt.dx+y*bolt.dy+z*bolt.dz)/l<.35)return;
 const k=Math.min(1,dt*7),nx=bolt.dx+(x/l-bolt.dx)*k,ny=bolt.dy+(y/l-bolt.dy)*k,nz=bolt.dz+(z/l-bolt.dz)*k,n=Math.hypot(nx,ny,nz)||1;
 bolt.dx=nx/n;bolt.dy=ny/n;bolt.dz=nz/n;
}
function voltStrike(enemy,bolt){
 const links=suitTrait('chain','volt'),dmg=suitTrait('damage','volt'),power=bolt.power??1,charged=bolt.charged!==false&&power>=1;
 if(typeof shotFx!=='undefined')shotFx.impact('volt',bolt.x,bolt.y,bolt.z,bolt.dx,bolt.dy,bolt.dz,1);
 const chain=[enemy];
 while(chain.length<links){
  const from=chain.at(-1);let next=null,nd=5.5;
  for(const e of enemies){
   if(!e.hp||chain.includes(e))continue;
   const d=Math.hypot(e.x-from.x,e.y-from.y,e.z-from.z);
   if(d<nd&&clearWater(from,e,Math.max(.15,d))){nd=d;next=e;}
  }
  if(!next)break;chain.push(next);
 }
 let prev={x:bolt.x-bolt.dx*.4,y:bolt.y-bolt.dy*.4,z:bolt.z-bolt.dz*.4};
 chain.forEach((e,i)=>{
  const x=e.x-prev.x,y=e.y-prev.y,z=e.z-prev.z,l=Math.max(.15,Math.hypot(x,y,z));
  if(i)voltArc(prev,e,.32);
  suitHit(e,dmg*(i?.8:1)*power,x/l*.6,z/l*.6,y/l*.6,'volt');
  if(e.hp&&charged)stunEnemy(e,.9);
  prev=e;
 });
 strikeAmbient(bolt.x,bolt.y,bolt.z,enemy.x,enemy.y,enemy.z,.7);
 sparks(enemy.x,enemy.y,enemy.z,'#fff3a8',8);
 return chain.length;
}
// A bolt that reaches the end of its range forks out into the water and dies.
function voltFizzle(bolt){
 for(let i=0;i<2;i++){
  const a=(bolt.seed||0)+i*2.1,len=1.2+.6*i;
  voltArc(bolt,{x:bolt.x+bolt.dx*len+Math.sin(a)*.9,y:bolt.y+Math.cos(a*1.7)*.6,z:bolt.z+bolt.dz*len+Math.cos(a)*.9},.22);
 }
 sparks(bolt.x,bolt.y,bolt.z,'#fff3a8',4);
}
// Charged Volt: a shockwave through the water hitting everything within 12 units. Uses half the reserve.
function voltDischarge(){
 const power=Math.max(.4,Math.min(1,voltReserve/.5)),reach=suitTrait('shock','volt')*(.6+.4*power);
 voltAdd(-.5);let struck=0,arcs=0;
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z,dist=Math.hypot(x,y,z);
  if(dist>reach||!clearWater(p,enemy,Math.max(.15,dist)))continue;
  const d=Math.max(.15,dist);
  hit(enemy,2*power,x/d*.8,z/d*.8,y/d*.8);struck++;
  if(enemy.hp)stunEnemy(enemy,1.6*power);
  if(arcs++<8)voltArc({x:p.x,y:p.y,z:p.z},enemy,.4);
 }
 strikeAmbient(p.x,p.y,p.z,p.x,p.y,p.z,reach*.7);
 activateHardware('volt');
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.6,r1:reach,age:0,life:.7,color:'#ffe36a'});
 suitFx.rings.push({x:p.x,y:p.y,z:p.z,r0:.4,r1:reach*.78,age:-.1,life:.6,color:'#7ad6ff'});
 sprayBurst(p.x,p.y,p.z,0,1,0,reach*.8,'arc',false);
 if(typeof shotFx!=='undefined')shotFx.hero('voltWeb',p.x,p.y,p.z,reach/12);
 sparks(p.x,p.y,p.z,'#fff3a8',22);
 if(typeof feelImpact==='function')feelImpact(.8);
 return struck;
}
// Static field: tiny enemies touching a Volt rig are shocked; electric jellyfish recharge the reserve.
function voltJellyTouch(dt){
 if(typeof jellyCell!=='function'||p.y>seaLevel-8)return false;
 const cell=34,cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell),t=preferences.motion?0:time;
 let touching=false;
 for(let gx=cx-1;gx<=cx+1&&!touching;gx++)for(let gz=cz-1;gz<=cz+1&&!touching;gz++){
  const c=jellyCell(gx,gz,cell);if(!c||Math.hypot(c.bx-p.x,c.bz-p.z)>46)continue;
  for(let j=0;j<c.count;j++){
   if(oceanHistory.has(jellyId(gx,gz,j)))continue;
   const o=jellyPose(c,j,t);
   if(Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z)<o.size*.9+1.2){
    touching=true;
    if((suitFx.motes.clock=(suitFx.motes.clock||0)-dt)<=0){suitFx.motes.clock=.28;voltArc(o,p,.2);sparks(o.x,o.y,o.z,'#fff3a8',2);}
    break;
   }
  }
 }
 if(touching)voltAdd(dt*.4);
 return touching;
}
function voltPassive(dt){
 voltAdd(dt*.03);
 for(const enemy of enemies){
  if(!enemy.hp||enemy.boss||enemy.guardian||!near(enemy,2.2))continue;
  const tiny=enemy.kind==='piranha'||(enemy.maxHp||9)<=3;
  if(!tiny||time-(enemy.staticAt??-9)<1.1)continue;
  enemy.staticAt=time;voltArc(p,enemy,.2);
  hit(enemy,1,0,0,0);if(enemy.hp)stunEnemy(enemy,.7);
 }
 voltJellyTouch(dt);
 if(typeof chapter==='number'&&chapter>=0&&chapters[chapter]){
  for(const task of chapters[chapter].tasks)if(task.power==='arc'&&near(task,4.4)){voltAdd(dt*.35);break;}
 }
}
// Lumen: foes see the lamp from farther away; blinded or stunned foes cannot act.
function lumenPassive(dt){
 lumenBoost=Math.max(0,lumenBoost-dt);
 const reach=11*(1+suitTrait('sight'));
 for(const enemy of enemies){
  if(!enemy.hp||enemy.blind>0||enemy.sentinel)continue;
  const x=enemy.x-p.x,y=enemy.y-p.y,z=enemy.z-p.z;
  if(x*x+y*y+z*z>reach*reach)continue;
  if(clearWater(enemy,p,Math.hypot(x,y,z)))enemy.alert=Math.max(enemy.alert||0,.4);
 }
}
function tickDebuffs(dt){
 for(const enemy of enemies){
  if(!(enemy.blind>0))continue;
  if(!enemy.hp){enemy.blind=0;continue;}
  enemy.blind=Math.max(0,enemy.blind-dt);
  enemy.wind=0;enemy.lunge=0;enemy.cool=Math.max(enemy.cool||0,.4);
  if(!enemy.guardian){enemy.angle=(enemy.angle||0)+dt*1.7;move(enemy,Math.sin(enemy.angle)*dt*1.1,Math.cos(enemy.angle)*dt*1.1,.36,0);}
 }
 for(const enemy of enemies)if(enemy.thaw>0)enemy.thaw=Math.max(0,enemy.thaw-dt);
 for(const enemy of burning){
  if(!enemy.hp||!(enemy.burn>0)){burning.delete(enemy);enemy.burn=0;continue;}
  enemy.burn-=dt;enemy.burnT=(enemy.burnT??.75)-dt;
  if(enemy.burnT<=0){
   enemy.burnT=.75;
   // A burn tick is damage over time, not a blow: it must not cancel a wind-up, lunge or combo, nor start the .31 s hit flash
   // that would make the foe ignore the player's next shot.
   const keep=[enemy.wind,enemy.lunge,enemy.spinT,enemy.comboLeft,enemy.flash];
   hit(enemy,.5,0,0,0);
   if(enemy.hp){enemy.wind=keep[0];enemy.lunge=keep[1];enemy.spinT=keep[2];enemy.comboLeft=keep[3];enemy.flash=keep[4];}
   sparks(enemy.x,enemy.y,enemy.z,'#ff9a3c',3);
  }
 }
}

// ---- Per-frame -------------------------------------------------------------------------------
function advanceSuitEffects(dt){
 if(mode==='play'){
  if(suit==='volt')voltPassive(dt);
  else if(suit==='lumen')lumenPassive(dt);
  tickDebuffs(dt);
  if(typeof tickHeat==='function')tickHeat(dt);
  if(typeof guardianTick==='function')guardianTick(dt);
 }
 for(const f of suitFx.flashes)f.age+=dt;
 suitFx.flashes=suitFx.flashes.filter(f=>f.age<f.life);
 if(suit==='thermal'&&mode==='play'&&!preferences.motion&&swimSpeed>1.5&&(suitFx.trailClock-=dt)<=0){suitFx.trailClock=.22;sparks(p.x-Math.sin(swimYaw)*.9,p.y,p.z-Math.cos(swimYaw)*.9,'#ff8a3a',1);}
 if(suitChange){suitChange.age+=dt;if(suitChange.age>=suitChange.dur)suitChange=null;}
 if(healAnim){healAnim.age+=dt;if(healAnim.age>=healAnim.dur)healAnim=null;}
 for(const f of suitFx.rings){f.age+=dt;if(f.follow){f.x=p.x;f.y=p.y;f.z=p.z;}}
 suitFx.rings=suitFx.rings.filter(f=>f.age<f.life);
 for(const b of suitFx.bolts)b.age+=dt;
 suitFx.bolts=suitFx.bolts.filter(b=>b.age<(b.life||.24));
 if(suitFx.frostBolts.length)advanceFrostBolts(dt);
 tickAbyss(dt);
 for(const enemy of frozenSet){
  if(!enemy.hp){enemy.frozen=0;shatterIce(enemy,true);}
  else if(!(enemy.frozen>0))frozenSet.delete(enemy);
 }
 // Frost leaves a cold wake behind: it chills enemies that swim through it.
 for(const c of suitFx.trail)c.age+=dt;
 suitFx.trail=suitFx.trail.filter(c=>c.age<1.7);
 if(suit==='frost'&&mode==='play'&&swimSpeed>2.2&&(suitFx.trailClock-=dt)<=0){
  suitFx.trailClock=.09;
  const bx=-Math.sin(swimYaw),bz=-Math.cos(swimYaw);
  suitFx.trail.push({x:p.x+bx*1.1,y:p.y-.05,z:p.z+bz*1.1,age:0,seed:Math.random()*TAU});
  if(suitFx.trail.length>34)suitFx.trail.shift();
 }
 if(suitFx.trail.length){
  for(const enemy of enemies){
   if(!enemy.hp||enemy.chill>1.4||!near(enemy,18))continue;
   for(const c of suitFx.trail){
    if(c.age<.2)continue;
    if(Math.hypot(enemy.x-c.x,enemy.y-c.y,enemy.z-c.z)<1.15){enemy.chill=Math.max(enemy.chill||0,1.6);break;}
   }
  }
 }
}
