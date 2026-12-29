'use strict';
// Stable IDs live outside the indexed campaign roster. Roles reuse a locomotion
// rig but specify their own combat geometry, timing, ecology and silhouette.
const houses=['Directorate','Broken Choir','Red Current','Inkborn','Shoals'];
const banners=['#ffad63','#a4deff','#ff7969','#df9dfb','#9ff8ae'];
const fauna=[
 ['Salvage diver','diver','ram',3,4,.65,1.8,'Slip past the cutting arm'],
 ['Harpoon hunter','diver','bolt',3,11,.94,2,'Break line of sight'],
 ['Pressure engineer','diver','repair',4,8,1.2,4,'Interrupt the repair beam'],
 ['Riot diver','diver','bash',6,5,.88,2.4,'Break its shield with an echo, then strike'],
 ['Mine layer','diver','mine',4,9,.83,3,'Leave the marked sphere'],
 ['Sub commander','diver','fan',9,11,1.3,3,'Dive beneath the salvo'],
 ['Rogue beluga','orca','echo',4,5,.83,2.3,'Swim out of the echo ring'],
 ['Orca hunter','orca','ram',6,7,.7,1.7,'Sidestep the ram'],
 ['Narwhal lancer','orca','lance',5,9,1,2.35,'Dodge across the tusk'],
 ['Pilot whale','orca','call',5,8,1.1,4,'Interrupt the rally call'],
 ['Humpback sentinel','orca','wave',8,8,1.2,3,'Enter the calm centre'],
 ['Sperm whale','orca','bash',10,7,1.4,3.2,'Dodge its heavy head strike'],
 ['Reef shark','shark','ram',3,5,.6,1.8,'Sidestep its charge'],
 ['Blue shark','shark','lance',3,7,.54,1.85,'Dodge its swift pass'],
 ['Hammerhead','shark','wave',5,6,.86,2.4,'Swim close under the head'],
 ['Tiger shark','shark','pounce',5,6,.72,2.15,'Break the rising ambush'],
 ['Great white','shark','bash',8,8,1.05,2.6,'Sidestep its rising charge'],
 ['Goblin shark','shark','snare',5,5,.9,2.4,'Retreat beyond its jaws'],
 ['Reef octopus','octopus','sweep',3,3.6,.8,1.8,'Retreat from the arms'],
 ['Blue-ringed octopus','octopus','venom',3,4,.94,2.6,'Avoid the draining touch'],
 ['Cuttlefish','octopus','fan',4,8,.95,2.6,'Dive past the ink darts'],
 ['Humboldt squid','octopus','lance',5,7,.68,2,'Sidestep the jet'],
 ['Vampire squid','octopus','silence',5,6,1.05,3,'Escape before sonar jams'],
 ['Giant squid','octopus','snare',8,7,1.22,3.1,'Dodge the grasp or interrupt'],
 ['Needlefish','barracuda','lance',2,7,.61,2.3,'Sidestep its beak'],
 ['Piranha','piranha','bite',1,3.4,.48,1.55,'Separate the school'],
 ['Barracuda','barracuda','pounce',3,7,.7,1.7,'Dodge its intercept'],
 ['Lionfish','piranha','fan',3,6,.92,2.6,'Avoid the spine fan'],
 ['Electric ray','piranha','shock',4,4.6,1.04,3,'Get outside the electric field'],
 ['Anglerfish','barracuda','snare',5,5,.88,2.3,'Stay clear of the lure']
].map(([name,kind,action,hp,range,wind,recovery,hint],id)=>({id,name,kind,action,hp,range,wind,recovery,hint,house:Math.floor(id/6),color:banners[Math.floor(id/6)]}));
// Secondary attacks (v109). Every role keeps its authored first attack; from the second strike on, many
// roles mix in a second move: ranged volleys that fire from beyond biting reach, or a melee variant.
// `type` ranged: fires when Sola is outside the role's own reach (or on every third strike); melee:
// every third strike in reach. Each move has its own wind-up tell (see drawAttackTell, attackPose).
const attackKinds=Object.fromEntries(Object.entries({
 spines:{name:'Spine volley',hint:'Dodge between the spines',wind:.84,range:11,recovery:2.3,type:'ranged',color:'#ffd27a',tell:'spines'},
 spit:{name:'Acid spit',hint:'Leave the marked spot',wind:1,range:12,recovery:2.8,type:'ranged',color:'#a4f06a',tell:'mouth'},
 ink:{name:'Ink glob',hint:'Leave the marked spot',wind:.95,range:11,recovery:2.7,type:'ranged',color:'#9a78d8',tell:'mouth'},
 mine:{name:'Bubble mine',hint:'Outswim the bubble or pop it',wind:.9,range:12,recovery:3.4,type:'ranged',color:'#9fe7ff',tell:'bubble'},
 sonic:{name:'Sonic cone',hint:'Leave the cone',wind:1.05,range:7.5,recovery:2.6,type:'ranged',color:'#b9f1ff',tell:'cone'},
 spin:{name:'Spin charge',hint:'Break away from the spin',wind:.72,range:4.6,recovery:2.2,type:'melee',color:'#ff9a73',tell:'spin'},
 tail:{name:'Tail sweep',hint:'Swim clear of the tail',wind:.78,range:3.4,recovery:2,type:'melee',color:'#ffc47a',tell:'tail'},
 combo:{name:'Bite combo',hint:'Keep moving between bites',wind:.56,range:4.2,recovery:2.5,type:'melee',color:'#ff8f75',tell:'combo'},
 ambush:{name:'Seabed ambush',hint:'Watch the seabed beneath you',wind:.9,range:6.2,recovery:2.4,type:'melee',color:'#e5c28a',tell:'ambush'}
}).map(([id,a])=>[id,{id,...a}]));
// Role id -> secondary attack. Roles that already shoot (Harpoon hunter, Lionfish...) or carry a field
// attack keep it as their first move; the second move gives them a different shape.
const roleAlt={0:'combo',2:'mine',3:'combo',5:'mine',6:'sonic',7:'sonic',8:'spines',9:'sonic',10:'sonic',11:'sonic',12:'tail',13:'spin',14:'spin',15:'ambush',
 16:'tail',17:'spit',18:'ink',19:'spit',20:'ink',21:'ink',22:'mine',23:'spit',24:'spines',25:'combo',26:'combo',27:'spines',28:'mine',29:'spit'};
function altOf(e){const id=e.role&&roleAlt[e.role.id];return id?attackKinds[id]:typeof biomeAlt==='function'?biomeAlt(e):null}
function chooseAttack(e,d){
 const a=altOf(e);
 if(!a||d>=a.range)return null;
 const nth=e.nth||0;
 if(a.type==='ranged')return time>=(e.altReady||0)&&(d>=e.role.range||nth%3===1)?a:null;
 return nth%3===2?a:null;
}
const isRush=a=>['ram','bash','pounce','bite','lance'].includes(a);
const fieldActions=new Set(['sweep','echo','venom','shock','silence','snare','wave','repair','call']);
let depthCharges=[];
function resetWild(){depthCharges=[];ecologyClock=0;resetVolleys();if(typeof resetVessels==='function')resetVessels()}
function assignRole(e,id,rank){
 const role=fauna[id];
 e.role=role;e.kind=role.kind;e.rank=rank;
 if(role.hitR!==undefined){e.hitR=role.hitR;e.barLift=role.barLift}
 e.maxHp=e.hp=role.hp+Math.floor(rank/9);
 return e;
}
function wildName(e){return (e.elite2?battleText('Elite ','Elite-'):'')+localize(e.role.name)+' · Lv '+e.rank+(e.peaceful?' · '+battleText('peaceful','friedlich'):'')}
function seedPatrols(chunk,cx,cz){
 const seed=(worldSeed^Math.imul(cx,83117)^Math.imul(cz,17389))>>>0;
 const tier=Math.min(5,Math.floor(Math.hypot(cx,cz)/4));
 for(const [j,e] of chunk.pack.entries()){
  // Gardens favour shoals and hunters, sponge reefs harbour ink and
  // scavengers, vent ridges draw whales and the Directorate.
  const family=e.kind==='piranha'?4:[[4,2,4,1,2],[3,0,3,2,4],[1,0,1,3,0]][chunk.habitat][(seed>>>4)%5];
  const variant=e.kind==='piranha'?1:((seed>>>7)+j)%(Math.min(6,2+tier));
  assignRole(e,6*family+variant,1+tier*6+((seed>>>15)%5));
 }
 // Two unique sentries for every offshore repair. They load with the
 // objective's cell, not a random roll, and do not respawn after a kill.
 for(const c of chapters)for(const t of c.tasks){
  if(Math.floor(t.x/chunkSize)!==cx||Math.floor(t.z/chunkSize)!==cz)continue;
  for(let j=0;j<2;j++){
   const k=c.index*6+t.id*2+j,id=(k*7+12)%30;
   const a=(seed%360)*Math.PI/180+j*2.7;
   const x=t.x+4.4*Math.cos(a),z=t.z+4.4*Math.sin(a);
   const y=Math.max(bottomAt(x,z)+3,t.y+(j?2.4:1));
   if(y>97)continue;
   chunk.pack.push(assignRole({x,y,z,homeX:x,homeY:y,homeZ:z,sector:-1,boss:false,angle:a+Math.PI,flash:0,wind:0,lunge:0,cool:1+j,ax:0,ay:0,az:0,oceanId:'watch/'+k},id,4+c.index*6+t.id));
  }
 }
}
function scanFoe(e){
 if(!e.role||choir)return;
 const key='scan/'+e.role.id;
 if(oceanHistory.has(key))return;
 oceanHistory.add(key);addRep(1,1);if(e.role.house===1)addRep(2,1);gainXP(15);updateRank();
 announce(wildName(e)+' · '+e.role.hint+' · +15 XP',3);
 saveCampaign(true);
}
function wildTurn(e,dt,d,x,y,z){
 const r=e.role;
 if(e.wind>0||e.lunge>0||e.flash>0||e.escapeTime>0||d<.01||e.sleep>0)return;
 if(r.house===1&&accord(2)&&!e.provoked)return false;
 if(e.hp<=e.maxHp*.27&&!e.fled){
  e.fled=true;e.escapeX=-x/d;e.escapeZ=-z/d;e.escapeTime=1.5;e.cool=1.7;return true;
 }
 const alt=altOf(e);
 if(d>(e.alert>0?16:Math.max(11,r.range+1,alt?alt.range+1:0))*(typeof coverSight==='function'?coverSight(e):1))return;
 e.angle=Math.atan2(x,z);
 const atk=e.cool?null:chooseAttack(e,d);
 if(!e.cool&&(d<r.range||atk)&&reserveStrike(e)&&clearWater(e,p,d)){
  e.atk=atk;e.nth=(e.nth||0)+1;
  if(atk?.type==='ranged')e.altReady=time+(atk.id==='sonic'?3.4:4.6);
  const lead=r.action==='pounce'?.23:0;
  const ax=x+lead*p.vx,ay=y+lead*p.vy,az=z+lead*p.vz,len=Math.hypot(ax,ay,az)||1;
  e.ax=ax/len;e.ay=ay/len;e.az=az/len;e.wind=(atk?atk.wind:r.wind)*difficulty().wind*(r.house===1&&repRank(2)<0?.82:1);enemySound(e,false);
  if(e.elite2&&!atk&&(e.nth%2===0))e.feint=true;
  e.mark={x:p.x,y:p.y,z:p.z};return true;
 }
 let side=(e.homeX>0?1:-1)*Math.sin(e.homeZ+time*.9);
 // Elites flank: they swing wide round Sola's side and slip in from behind her heading.
 if(e.elite2)side*=1+1.4*Math.max(0,-(x*p.dx+z*p.dz)/d);
 const offset=r.action==='pounce'||r.id===16?2:0;
 const ideal=r.range*(e.cool>.3?.98:.56);
 const forward=Math.max(-1,Math.min(1,(d-ideal)*.8));
 const speed=dt*(r.speed??(r.id===13?5.8:r.hp>6?2.55:3.85))*(e.elite2?1.18:1)*(e.frenzy?1.35:1)/d;
 move(e,(forward*x+side*z*.52)*speed,(forward*z-side*x*.52)*speed,.36,(forward*y-offset)*speed);
 return true;
}
function fireWild(e,d){
 const r=e.role,atk=e.atk;
 if(e.feint){
  // Feint: the strike is held back, Sola's dodge is spent, and a short second wind-up follows.
  e.feint=false;e.wind=.36*difficulty().wind;e.ax=(p.x-e.x);e.ay=(p.y-e.y);e.az=(p.z-e.z);
  const l=Math.hypot(e.ax,e.ay,e.az)||1;e.ax/=l;e.ay/=l;e.az/=l;e.mark={x:p.x,y:p.y,z:p.z};e.feinted=time;return;
 }
 // Foes five or more levels above Sola recover faster between attacks (gapPace in tactics.js).
 e.cool=(atk?atk.recovery:r.recovery)*gapPace(e);
 if(atk){e.atk=null;launchAttack(e,atk,d);return}
 const a=r.action;
 if(isRush(a)){e.lunge=a==='bash'?.58:.42;return}
 if(a==='mine'){
  if(depthCharges.length<8&&e.mark){depthCharges.push({...e.mark,life:1.75});if(typeof csFoe==='function')csFoe('depth','drop',e.mark)}
  return;
 }
 if(a==='fan'||a==='bolt'){
  for(const [dx,dy,dz] of shotDirections(e))cutterRounds.push({x:e.x,y:e.y,z:e.z,dx,dy,dz,t:1.06,rank:e.rank,elite2:e.elite2});
  return;
 }
 if(a==='repair'||a==='call'){
  let found=false;
  for(const other of enemies){
   if(other===e||!other.hp||other.boss||!other.role||moteDist(e,other)>r.range||!clearWater(e,other,moteDist(e,other)))continue;
   if(a==='repair'&&other.hp<other.maxHp){other.hp=Math.min(other.maxHp,other.hp+2);sparks(other.x,other.y,other.z,'#8beabb',9);found=true;break}
   if(a==='call'){other.alert=6;other.cool=Math.min(other.cool,.38);found=true}
  }
  if(!found)cutterRounds.push({x:e.x,y:e.y,z:e.z,dx:e.ax,dy:e.ay,dz:e.az,t:1,rank:e.rank,elite2:e.elite2});
  return;
 }
 if(d>r.range||!clearWater(e,p,d)||a==='wave'&&d<2.6)return;
 const before=health;
 strikePlayer(e,a==='echo'?2.4:a==='wave'?3.5:.6);
 if(health>=before||health<=0)return;
 if(a==='shock'||a==='venom'){stamina=Math.max(0,stamina-(a==='shock'?50:23));staminaDelay=a==='venom'?2.4:1.15}
 if(a==='silence')pingWait=Math.max(5,pingWait);
 if(a==='snare')for(let i=0;i<8;i++)move(p,(e.x-p.x)*.065,(e.z-p.z)*.065,.52,(e.y-p.y)*.065);
}
function tickMines(dt){
 for(let j=depthCharges.length-1;j>=0;j--){
  const m=depthCharges[j];m.life-=dt;
  if(m.life>0)continue;
  depthCharges.splice(j,1);sparks(m.x,m.y,m.z,'#ffb166',18);if(typeof csFoe==='function')csFoe('depth','boom',m);
  if(near(m,3)&&clearWater(m,p,moteDist(m,p)))strikePlayer(m,1.8);
 }
}
function wildWarnings(){
 for(const m of depthCharges){
  drawPressureRing(m.x,m.y,m.z,3,true);mesh(m.x,m.y,m.z,.27,.27,.27,['#ff7357'],0,8,surface.light);
 }
}
function wildField(e){
 const {action:a,range}=e.role;
 if(a==='mine'&&e.mark){drawPressureRing(e.mark.x,e.mark.y,e.mark.z,3,true);return true}
 if(!fieldActions.has(a))return false;
 drawPressureRing(e.x,e.y,e.z,range,true);
 if(a==='wave')drawPressureRing(e.x,e.y,e.z,2.6,false,'#81ffcc');
 return true;
}
// ---- Smooth lofted heads (v109 rounding pass): pilot and sperm whale heads, the sperm whale's lower jaw, the goblin shark's
// rostrum and jaw. Rows are [z, half width, top y, bottom y] around the body centre (y = 0); the cross-section is a superellipse
// with exponent `pw` (2 = ellipse, higher = squarer), the front closes in a rounded dome (rfCap), normals and per-vertex colours
// come from rfDraw, so there are no flat slabs. `dy(z)` shifts a ring (jaw hinge, upturned blade).
function whRing(sides,pw){
 const e=2/pw;
 return Array.from({length:sides},(_,i)=>{const a=TAU*i/sides,s=Math.sin(a),c=Math.cos(a);return [Math.sign(s)*Math.abs(s)**e,Math.sign(c)*Math.abs(c)**e,c]});
}
function whWorld(at,rows,unit,dy){
 return rows.map(([z,w,top,bot])=>{const mid=(top+bot)/2,hh=(top-bot)/2,d=dy?dy(z):0;return unit.map(([sx,sy])=>at(w*sx,1+mid+hh*sy+d,z))});
}
function whBuild(keys,tip,pw,sides,sub,steps,tone){
 const rows=rfCap(rfSpline(keys,sub).map(r=>[r[0],Math.max(0,r[1]),r[2],r[3]]),tip,steps),unit=whRing(sides,pw);
 return {rows,unit,hex:rows.map(()=>unit.map(u=>rfHex(tone(u[2]))))};
}
const whSkin=(skin,t)=>{const x=Math.max(0,Math.min(1,t))*(skin.length-1),i=Math.min(skin.length-2,Math.floor(x));return rfMix(rfRGBc(skin[i]),rfRGBc(skin[i+1]),x-i)};
// Pilot whale (9): a deep, bulbous melon over a short beak. Sperm whale (11): a huge squared head with a flat, vertical front.
const WHALE_HEADS={
 9:{pw:2.15,sides:18,sub:2,tip:1.52,eyeZ:.72,eyeA:Math.PI/2+.04,eyeOut:.02,lamp:.38,
  keys:[[-.35,.44,.39,-.39],[.2,.50,.58,-.40],[.65,.47,.69,-.34],[1.05,.38,.66,-.27],[1.3,.25,.50,-.19],[1.42,.13,.31,-.11]]},
 11:{pw:2.7,sides:20,sub:2,tip:1.98,eyeZ:.14,eyeA:Math.PI/2+.30,eyeOut:.03,lamp:.5,
  keys:[[-.45,.44,.40,-.38],[-.1,.57,.74,-.45],[.45,.67,.84,-.46],[1.0,.67,.84,-.46],[1.5,.62,.80,-.44],[1.72,.5,.70,-.40]],
  jaw:{pw:2,sides:12,tip:1.78,keys:[[.05,.14,-.43,-.74],[.7,.17,-.44,-.77],[1.3,.14,-.45,-.76],[1.58,.09,-.47,-.72]]}}
};
const whaleCache=new Map();
function whaleHead(id,far){
 const spec=WHALE_HEADS[id];
 if(!spec)return null;
 const key=id+(far?'f':'n');
 let h=whaleCache.get(key);
 if(h)return h;
 const skin=orcaLook(id).skin,tone=up=>whSkin(skin,(1+up)*.5),sides=far?Math.round(spec.sides*.6):spec.sides;
 h=whBuild(spec.keys,spec.tip,spec.pw,sides,far?1:spec.sub,far?3:5,tone);
 h.eyeZ=spec.eyeZ;h.eyeA=spec.eyeA;h.eyeOut=spec.eyeOut;h.lamp=spec.lamp;
 if(spec.jaw){
  const j=spec.jaw;
  h.jaw=whBuild(j.keys,j.tip,j.pw,far?7:j.sides,far?1:2,far?2:3,up=>rfMix(tone(up),[214,220,212],.2+.3*(1-up)*.5));
 }
 whaleCache.set(key,h);
 return h;
}
function drawWhaleHead(e,at,far,id,a,bulb){
 const h=whaleHead(id,far);
 rfDraw(whWorld(at,h.rows,h.unit),h.hex);
 if(h.jaw){
  const ap=(e.wind>0||e.lunge>0)&&e.hp&&!preferences.motion?attackPose(e):null,drop=ap?.34*Math.max(ap.prep,ap.thrust):0;
  rfDraw(whWorld(at,h.jaw.rows,h.jaw.unit,z=>-drop*Math.min(1,Math.max(0,(z+.1)/1.7))),h.jaw.hex);
  // Peg teeth along the lower jaw, standing up into the sockets of the upper jaw.
  if(!far)for(let j=0;j<6;j++)for(const s of [-1,1]){
   const z=.38+j*.17,dz=drop*Math.min(1,(z+.1)/1.7);
   branch(at(s*.11,1-.50-dz,z),at(s*.11,1-.37-dz,z+.012),.027,.009,'#eee5cd',5,surface.skin);
  }
  // Blowhole: a slim dark slit off-centre near the front of the head.
  if(!far)mesh(...at(-.16,1+rfKeyAt(h.rows,1.55)[2]+.003,1.55),.035,.011,.075,['#0f151a'],a,7);
 }else if(!far){
  // Pilot whale: a short, gentle mouth line along the lower beak and a small blowhole behind the melon.
  for(const side of [-1,1]){
   const path=[];
   for(let q=0;q<=8;q++){const u=q/8,ang=Math.PI/2+.86-.5*u**1.6;path.push([1.28-.66*u,side>0?ang:TAU-ang])}
   rfStrip(at,h.rows,path,.0085,'#12161b',.004,1);
  }
  mesh(...at(0,1+rfKeyAt(h.rows,.25)[2]+.004,.25),.035,.011,.02,['#10161b'],a,7);
 }
}
// Goblin shark (17): a long, flat, slightly upturned rostrum blade above the snout and a lower jaw that shoots forward and down on the strike.
const GOBLIN_BLADE=[[.8,.09,.09,.0],[1.08,.14,.078,.01],[1.5,.13,.064,.02],[1.95,.088,.056,.026],[2.25,.045,.05,.03]];
const GOBLIN_JAW=[[.5,.10,-.07,-.17],[.85,.115,-.09,-.18],[1.08,.085,-.10,-.17]];
function drawGoblinHead(e,at,far,bulb){
 const pink=up=>rfMix(rfRGBc('#f1d3cf'),rfRGBc('#cf9aa6'),(1+up)*.5),up=z=>z>1.2?.065*((z-1.2)/.95)**1.4:0;
 const blade=whBuild(GOBLIN_BLADE,2.38,2,far?8:14,far?1:2,far?2:4,pink);
 rfDraw(whWorld(at,blade.rows,blade.unit,up),blade.hex);
 const ap=e.hp&&!preferences.motion&&(e.wind>0||e.lunge>0)?attackPose(e):null,gape=ap?Math.max(ap.prep,ap.thrust):0;
 if(gape<.04)return;
 const out=.62*gape,jaw=whBuild(GOBLIN_JAW,1.2,2,far?8:12,far?1:2,far?2:3,u=>rfMix(rfRGBc('#f6dcd6'),rfRGBc('#d6a5ac'),(1+u)*.5));
 const sh=z=>-.15*gape*Math.min(1,(z-.4)/.6),fwd=rows=>rows.map(([z,w,t,b])=>[z+out,w,t,b]);
 rfDraw(whWorld(at,fwd(jaw.rows),jaw.unit,z=>sh(z-out)),jaw.hex);
 if(!far&&gape>.2)for(let j=0;j<5;j++)for(const s of [-1,1]){
  const z=.88+out+j*.075,y=-.1+sh(z-out);
  branch(at(s*(.07-.004*j),1+y,z),at(s*(.065-.004*j),1+y+.07,z+.025),.012,.003,'#f3eedb',4,surface.skin);
 }
}
// Faction marker on sharks and whales: a slim lamp bar sunk into the back in front of the dorsal fin.
// The light material blooms to white, so the lamp is painted a shade darker than the faction colour to keep the hue readable.
function dorsalLamp(bulb,color,top,z,rz=.12){bulb(0,1+top-.006,z,.03,.02,rz,[rfHex(rfRGB(color).map(v=>v*.6))],surface.light)}
// Smooth lofted part (v108): rings along z with half-axes w (across) and h (up), swept
// over the angles `from..to` around `cy`; `sign` -1 builds the lower half of the ring.
// Analytic ellipse normals as in `fishModel`, so there are no flat facets. `lift(z)` moves
// a ring up or down (used to hinge a jaw open). Returns the smoothed keys for teeth.
function loftPart(at,keys,sides,from,to,cy,sign,pal,lift=null){
 const e=.05,o=at(0,0,0);
 const dir=(x,y,z)=>{const q=at(x*e,y*e,z*e),dx=q[0]-o[0],dy=q[1]-o[1],dz=q[2]-o[2],l=Math.hypot(dx,dy,dz)||1;return [dx/l,dy/l,dz/l]};
 const rows=[],norms=[];
 keys.forEach(([z,w,h],r)=>{
  const a=keys[Math.max(0,r-1)],b=keys[Math.min(keys.length-1,r+1)],dz=(b[0]-a[0])||1,dw=(b[1]-a[1])/dz,dh=(b[2]-a[2])/dz,y0=cy+(lift?lift(z):0);
  const row=[],nrm=[];
  for(let i=0;i<=sides;i++){
   const t=from+(to-from)*i/sides,sn=Math.sin(t),cs=Math.cos(t);
   row.push(at(sn*w,y0+sign*cs*h,z));
   let nx=h*sn,ny=sign*w*cs,nz=-(h*dw*sn*sn+w*dh*cs*cs),l=Math.hypot(nx,ny,nz);
   if(l<1e-6){nx=0;ny=0;nz=1;l=1}
   nrm.push(dir(nx/l,ny/l,nz/l));
  }
  rows.push(row);norms.push(nrm);
 });
 for(let r=1;r<rows.length;r++)for(let i=0;i<sides;i++){
  const m=from+(to-from)*(i+.5)/sides;
  polygon([rows[r-1][i],rows[r-1][i+1],rows[r][i+1],rows[r][i]],material(pal,(1+sign*Math.cos(m))*.5),null,
   [norms[r-1][i],norms[r-1][i+1],norms[r][i+1],norms[r][i]],surface.skin);
 }
}
// The Mourning Maw's jaws: an upper jaw and a hinged, protruding lower jaw as smooth lofts,
// a dark mouth lining, and interlocking fangs. `gap` is the opening (wider on the wind-up).
function mawJaws(at,close,gap){
 const sub=close?2:1,sides=close?8:5,open=gap-.2;
 const up=smoothProfile([[1.9,1.15,.55],[2.5,1.1,.5],[3.0,.85,.38],[3.45,.5,.2],[3.62,.14,.09]],sub);
 const lo=smoothProfile([[1.9,1.1,.5],[2.6,1.05,.42],[3.2,.8,.32],[3.75,.45,.22],[3.95,.12,.09]],sub);
 const hinge=z=>-.12-open*Math.min(1,Math.max(0,(z-1.7)/2.2));
 const cy=-.12;
 loftPart(at,up,sides,-Math.PI/2,Math.PI/2,cy,1,['#8d7b84','#5f4e5c','#3d3243']);
 loftPart(at,lo,sides,-Math.PI/2,Math.PI/2,cy,-1,['#a28d93','#76646d','#4c3f4d'],hinge);
 for(let i=0;i<up.length-1;i++)for(const s of [-1,1]){
  const u0=[s*up[i][1],cy,up[i][0]],u1=[s*up[i+1][1],cy,up[i+1][0]],l0=[s*lo[i][1],hinge(lo[i][0]),lo[i][0]],l1=[s*lo[i+1][1],hinge(lo[i+1][0]),lo[i+1][0]];
  polygon([at(...u0),at(...u1),at(...l1),at(...l0)],'#3a1f30',null,null,surface.skin);
 }
 if(!close)return;
 for(let i=2;i<up.length;i++)for(const s of [-1,1]){
  const len=.2+.07*Math.sin(i*2.3),[z,w]=up[i];
  polygon([at(s*w,cy,z),at(s*w,cy,z+.2),at(s*w*.97,cy-len-.05,z+.08)],'#e5d8b9',null,null,surface.skin);
  const [zl,wl]=lo[i],yl=hinge(zl);
  polygon([at(s*wl,yl,zl+.08),at(s*wl,yl,zl+.28),at(s*wl*.97,yl+len*.9+.08,zl+.17)],'#cfc6aa',null,null,surface.skin);
 }
 // Front fangs across the tip of the lower jaw.
 for(let i=-2;i<=2;i++){const z=lo.at(-3)[0],y=hinge(z);polygon([at(i*.1-.04,y+.02,z+.35),at(i*.1+.04,y+.02,z+.35),at(i*.1,y+.3,z+.4)],'#e5d8b9',null,null,surface.skin)}
}
// Hammerhead cephalofoil: a wide, smooth lens-section wing (rounded front edge with a faint median dip, rounded tips) that
// melts into the snout. The eyes sit at its tips (drawn with the other predator eyes in actors.js).
function cephalofoil(at,far,look){
 const skin=(look||sharkLook(14)).skin,top=rfRGB(skin[2]),flank=rfRGB(skin[1]),belly=rfRGB(skin[0]);
 rfFin(at,far?10:22,[0,1,0],s=>{
  const m=s*2-1,a=Math.abs(m),z0=1.20-.27*a**1.7-.05*Math.exp(-((a/.16)**2)),z1=.58+.16*a**1.8,c=(z0-z1)*Math.sqrt(Math.max(0,1-a**8)),zc=(z0+z1)/2+.02*a;
  return {x:m*1.07,y:1.0-.018*a*a,z0:zc+c/2,z1:zc-c/2,t:.105*(1-.62*a**1.3)+.014};
 },(s,sd,c)=>sd<0?rfMix(belly,flank,.2):rfMix(top,flank,.55*(1-rfStep(0,.55,c))),far?[0,.25,.65,1]:undefined);
}
const ROGUE_ACCENT=[.55,.2,.2];   // a non-zero accent switches on Sola's flank scars (renderer.js)
// Accessory geometry uses the animated local frame, not world axes.
function wildShape(e,at,a,far){
 const role=e.role,{id,color,house}=role;
 if(e.role.accessory&&typeof biomeShape==='function')biomeShape(e,at,a,far);
 const brass=['#bd8b52','#704329','#ffe8a3'],plate=['#334e5c','#172d3a','#537283'];
 const bulb=(x,y,z,rx,ry,rz,pal=[color],mat=surface.skin)=>mesh(...at(x,y,z),rx,ry,rz,pal,a,far?6:10,mat);
 const rod=(u,v,r,s,t=color)=>branch(at(...u),at(...v),r,s,t,far?4:6);
 const beat=e.hp&&!preferences.motion?Math.sin(time*4+e.homeX):0;
 if(id===5){
  bulb(0,1,0,.98,.84,1.94,plate,surface.metal);bulb(0,1.17,1.38,.69,.56,.67,brass,surface.metal);
  bulb(0,1.16,1.76,.46,.39,.39,['#83cddf','#284965']);bulb(0,1.87,-.26,.37,.48,.41,plate);
  for(const s of [-1,1]){rod([s*.88,.8,-1.34],[s*.88,.8,1.1],.28,.19,'#9b7955');bulb(s*.88,.8,1.15,.12,.12,.08,[color],surface.light)}
  return true;
 }
 if(house===0){
  if(id===0)rod([.28,1.18,.4],[.63,1.3,1.25],.14,.11);
  if(id===1)rod([.36,1.05,0],[.36,1.12,1.65],.085,.023);
  if(id===2)for(const s of [-1,1])rod([s*.19,1.43,-.26],[s*.41,2.24,-.23],.11,.04,'#75edcc');
  if(id===3)bulb(-.28,1,.6,.7,.87,.12,brass,surface.metal);
  if(id===4)for(const s of [-1,1])bulb(s*.39,1.22,-.27,.23,.23,.23,brass);
 }else if(house===1){
  if(id===6){
   // A scarred, grey-cast beluga on Sola's own skinned model (same skin, eyes and flukes); the primitive
   // body below is the fallback when the model or the WebGL renderer is missing.
   if(typeof drawBeluga==='function'&&renderer&&solaAssets){
    const c=at(0,1,0),dead=!e.hp,age=e.death?.age??3,d=Math.hypot(c[0]-cam.x,c[1]-cam.y,c[2]-cam.z);
    const b={x:c[0],y:c[1],z:c[2],yaw:a,pitch:dead?0:e.swimPitch??0,bank:dead?(e.death?.roll??1)*Math.min(1,age/1.5)*1.35:0,scale:1.12,girth:1.08,stretch:1.04,
     tint:e.flash>0&&!preferences.motion?[1.18,.9,.88]:[.62,.68,.76],gait:dead?0:(e.stroke??0),effort:e.wind>0||e.lunge>0?.9:.45,turn:0,look:0,seed:e.homeX??0,key:'rogue/'+(e.oceanId??e.homeX??0)+'/'+e.homeZ};
    if(drawBeluga(b,!economy&&d<22,ROGUE_ACCENT))return true;
   }
   const pale=['#e0e0d1','#8baec1','#bed4d9'];
   bulb(0,1,0,.54,.52,1.32,pale);bulb(0,1.19,.88,.48,.45,.5,pale);bulb(0,1,1.22,.39,.23,.37,pale);
   rod([0,1,-.75],[0,1+.17*beat,-1.97],.42,.09,'#93b7c5');
   for(const s of [-1,1]){bulb(s*.45,1.13,.91,.056,.055,.064,plate);bulb(s*.38,1+.17*beat,-1.95,.49,.07,.29,pale);rod([s*.32,.94,.18],[s*.94,.62+.08*beat,-.38],.22,.08,'#b3cbd2')}
   return true;
  }
  if(id===8)drawTusk(at,a,far,beat);   // left-side spiral tusk, see suitgear.js
  if(id===9||id===11)drawWhaleHead(e,at,far,id,a,bulb);
  if(id===10)for(const s of [-1,1])rod([s*.31,1,.31],[s*1.72,.88+.2*beat,-1],.27,.06,'#c7e1d6');
 }else if(house===2){
  if(id===14)cephalofoil(at,far,sharkLook(14));
  if(id===17)drawGoblinHead(e,at,far,bulb);
  if(id===13)rod([0,1.19,-.4],[0,1.63,-1],.17,.03,'#458ac9');
 }else if(id>=20&&id<=23){
  const k=id===23?1.4:1,skin=id===22?'#a84469':id===21?'#bf655d':'#9675a9';
  bulb(0,1,-.26,.48*k,.46*k,1.06*k,[skin,'#663556']);
  for(const s of [-1,1]){
   bulb(s*.46*k,1.06,.35,.1,.11,.13,['#fff0b5'],surface.light);
   bulb(s*.39*k,1,-.85,.49*k,.09,(id===20?.96:.44)*k,[skin]);
  }
  for(let i=0;i<(far?4:8);i++){
   const t=i*Math.PI/4,dx=Math.sin(t),dy=Math.cos(t),r=k*(e.wind?.83:.44);
   const elbow=[dx*r,1+dy*r,1.05*k];
   rod([dx*.29,1+dy*.29,.38],elbow,.102,.069,skin);
   rod(elbow,[dx*r*.72+.14*beat,1+dy*r*.7+.1*beat,(i%4?1.43:2.05)*k],.075,.012,skin);
  }
  return true;
 }else if(id===28){
  for(const s of [-1,1])bulb(s*.43,1+.09*beat,0,.68,.12,.59,['#72a5ac','#334756']);
  rod([0,1,-.2],[0,.94,-1.6],.11,.009);return true;
 }else if(id===27){
  for(let i=-3;i<=3;i++)rod([0,1,0],[i*.2,1.7-Math.abs(i)*.1,i*.18],.07,.008,'#ffb96a');
 }else if(id===29){
  rod([0,1.16,.19],[0,1.69,.55],.04,.02);bulb(0,1.69,.55,.13,.13,.13,['#ffdb87'],surface.light);
 }else if(id===24)rod([0,1,.37],[0,1,1.36],.068,.009);
 if(id===19)for(let j=0;j<7;j++)bulb(.43*Math.sin(j),1.14,.43*Math.cos(j),.085,.085,.085,['#67d1ff'],surface.light);
 if(!far&&id!==25){
  const kind=e.kind||role.kind;
  if(kind==='shark'||kind==='orca'){
   // Marker lamp: a slim bar let into the back ahead of the dorsal fin (or on the whale's head), not a ball standing on the body.
   const hd=id===9||id===11?whaleHead(id,false):null;
   if(hd)dorsalLamp(bulb,color,rfKeyAt(hd.rows,hd.lamp)[2],hd.lamp);
   else{
    const look=kind==='orca'?orcaLook(id):sharkLook(id),keys=scaledKeys(kind==='orca'?ORCA_KEYS:SHARK_KEYS,look.girth),z=kind==='orca'?.22:.3;
    dorsalLamp(bulb,color,ringAt(keys,z)[1],z);
   }
  }else bulb(0,house===0?1.93:1.39,.15,.086,.07,.12,[color],surface.light);
 }
 return false;
}
// Low-frequency contacts. Nearby combat takes priority; wild skirmishes
// cannot award loot, kill quest targets or finish a fight for the player.
let ecologyClock=0;
function ecology(dt){
 if(choir||(ecologyClock-=dt)>0)return;
 ecologyClock=.42;
 const local=enemies.filter(e=>e.hp&&e.role&&e.oceanId&&near(e,32));
 for(const e of local){
  e.rival=null;
  if(e.wind||e.lunge||e.flash>0||near(e,11)||moteDist(e,{x:e.homeX,y:e.homeY,z:e.homeZ})>9)continue;
  const f=e.role.house;
  let reach=8;
  for(const a of local){
   if(a===e||a.role.house===f)continue;
   const h=a.role.house;
   if(!(f===2&&h===4||f===1&&h===2||f===0&&h===3||f===4&&h===2))continue;
   const d=moteDist(e,a);
   if(d<reach){reach=d;e.rival=a}
  }
  if(e.rival&&reach<1.6&&!e.cool&&f!==4&&clearWater(e,e.rival,reach)){
   e.cool=2;e.rival.hp=Math.max(1,e.rival.hp-.5);e.rival.flash=.18;
   sparks(e.rival.x,e.rival.y,e.rival.z,e.role.color,4);
  }
 }
}
function huntWild(e,dt){
 const a=e.rival;
 if(!a?.hp)return false;
 const d=moteDist(e,a),dir=e.role.house===4?-1:1;
 if(d<.1||d>10)return false;
 const speed=dir*dt*(dir<0?3:2.55)/d;
 e.angle=Math.atan2((a.x-e.x)*dir,(a.z-e.z)*dir);
 if(d>1||dir<0)move(e,(a.x-e.x)*speed,(a.z-e.z)*speed,.36,(a.y-e.y)*speed);
 return true;
}
