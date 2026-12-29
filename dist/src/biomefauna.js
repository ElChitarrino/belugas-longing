'use strict';
// Biome fauna (v110): the animals that make the underwater biomes (biomes.js) distinct.
//   Sea turtles       slow and armoured, calm until struck; a shell turns frontal blows aside (hit from the
//                     flank or tail, or crack the shell with a charged shot); a struck turtle spins its shell.
//                     Some are peaceful: they cannot be hurt, locked or farmed.
//   Great hammerhead  wide charge (a broad strike lane). Bull shark: circles, frenzy at blood.
//   Giant octopus / kelp mimic octopus   tentacle grab (snare), ink, camouflage in the kelp.
//   Kraken spawn      small squid summoned by the kraken.
//   Deep sperm whale  hostile cachalot mini-boss: ram, sonar click cone (stuns stamina and echo), rising dive.
//   Giant kraken      lair boss: tentacle slam, crushing grasp, ink storm, summons; three phases.
// Roles are appended to `fauna` (ids 30+). The atlas total follows `fauna.length`. All AI here runs only for
// enemies the biome layer tagged (`e.biome`), so roles built by hand (tests, sentries) keep the plain role flow.
if(!houses.includes('Biome fauna')){houses.push('Biome fauna');banners.push('#7fe3c0')}
const bioHouse=houses.indexOf('Biome fauna');
const bioDefs=[
 ['Green sea turtle','shark','bash',5,3.4,1.1,3,'Strike its flank or tail; the shell turns blows aside',{body:'turtle',bio:'turtle',biome:'turtle',speed:1.6,scale:1,shell:'green',color:'#7fe3a1',accessory:false}],
 ['Hawksbill turtle','shark','bite',6,3.2,.78,2.6,'Duck the beak snap, then hit its back',{body:'turtle',bio:'turtle',biome:'turtle',speed:2,scale:.9,shell:'hawks',color:'#e0b46a'}],
 ['Loggerhead turtle','shark','bash',8,3.6,1,3,'Wait for the shell spin to end, then strike',{body:'turtle',bio:'turtle',biome:'turtle',speed:1.7,scale:1.25,shell:'logger',color:'#d99a62'}],
 ['Leatherback turtle','shark','wave',10,4.6,1.1,3.4,'Leave the shock ring; crack the ridged shell with a charged shot',{body:'turtle',bio:'turtle',biome:'turtle',speed:1.7,scale:1.6,shell:'leather',color:'#8fb3c9'}],
 ['Ancient sea turtle','shark','bash',14,4,1,3.2,'Mossy shell, heavy bash: go round to its tail',{body:'turtle',bio:'turtle',biome:'turtle',speed:1.4,scale:2,shell:'ancient',color:'#9fc79c'}],
 ['Great hammerhead','shark','bash',7,6.2,.8,2.8,'Sidestep the wide charge',{bio:'hammer',biome:'shark',speed:3.2,wide:2.3,accessory:true,color:'#ff9c86'}],
 ['Bull shark','shark','pounce',6,5,.62,2,'Keep moving: it circles, and the scent of blood sends it into a frenzy',{bio:'bull',biome:'shark',accessory:true,color:'#ffb39c'}],
 ['Giant octopus','octopus','snare',9,3.4,1,3,'Break the grasp, then strike the mantle',{body:'octopus',bio:'octo',biome:'kelp',scale:1.9,speed:2,color:'#e08a6c'}],
 ['Kelp mimic octopus','octopus','sweep',6,3.2,.85,2.4,'It hides in the weed: ping with P',{body:'octopus',bio:'octo',biome:'kelp',scale:1.25,speed:2.4,color:'#b9d478'}],
 ['Kraken spawn','octopus','lance',5,6.5,.7,2.4,'Dodge the jet',{body:'squid',biome:'trench',scale:.95,color:'#b79bff'}],
 ['Deep sperm whale','orca','bash',22,8,.95,3.6,'Dodge the ram, leave the click cone, watch the floor ring',{body:'sperm',bio:'sperm',biome:'trench',hitR:3.3,barLift:3.6,speed:2.2,wide:3.4,color:'#c9b9ff'}],
 ['Giant kraken','monsterfish','sweep',40,9,1.2,3.4,'Leave the slam ring, break the grasp, strike the mantle',{body:'kraken',bio:'kraken',biome:'trench',hitR:4.1,barLift:6.4,speed:.9,scale:4.2,color:'#ff8a8a'}]
];
for(const [name,kind,action,hp,range,wind,recovery,hint,extra] of bioDefs){
 if(fauna.some(r=>r.name===name))continue;
 const id=fauna.length;
 fauna.push({id,name,kind,action,hp,range,wind,recovery,hint,house:bioHouse,...extra,color:extra.color||banners[bioHouse]});
}
const bioId=name=>fauna.find(r=>r.name===name)?.id;
// Scripted moves live in their own table so the shared attackKinds list stays the nine role alternates.
// The sonar click and the tentacle slam are still role alternates (altOf asks biomeAlt), so chooseAttack runs
// them like any ranged move.
const biomeAttacks={
 click:{id:'click',biome:true,name:'Sonar click',hint:'Leave the cone: it stuns',wind:1.25,range:15,recovery:3.2,type:'ranged',color:'#bfe9ff',tell:'cone'},
 slam:{id:'slam',biome:true,name:'Tentacle slam',hint:'Leave the marked ring',wind:1.2,range:17,recovery:2.6,type:'ranged',color:'#ff8a6b',tell:'slam'},
 squeeze:{id:'squeeze',biome:true,name:'Crushing grasp',hint:'Dodge to break free',wind:1,range:7.5,recovery:3.2,type:'special',color:'#ff7a8a',tell:'squeeze'},
 inkstorm:{id:'inkstorm',biome:true,name:'Ink storm',hint:'Stay out of the dark clouds',wind:1.2,range:14,recovery:3.6,type:'special',color:'#9a78d8',tell:'storm'},
 summon:{id:'summon',biome:true,name:'Summon spawn',hint:'Kill the spawn or strike the kraken',wind:1.5,range:30,recovery:3,type:'special',color:'#b79bff',tell:'summon'},
 dive:{id:'dive',biome:true,name:'Rising charge',hint:'Leave the ring on the water below',wind:1.5,range:20,recovery:3.4,type:'special',color:'#ffd27a',tell:'dive'}
};
const biomeAltOf={};
function biomeAlt(e){const k=e.role&&biomeAltOf[e.role.id];return k?biomeAttacks[k]:null}
for(const [name,alt] of [['Green sea turtle','spin'],['Hawksbill turtle','spin'],['Loggerhead turtle','spin'],['Leatherback turtle','spin'],['Ancient sea turtle','spin'],
 ['Great hammerhead','tail'],['Bull shark','combo'],['Giant octopus','ink'],['Kelp mimic octopus','ink'],['Kraken spawn','ink']]){
 const id=bioId(name);if(id!==undefined&&!(id in roleAlt))roleAlt[id]=alt;
}
biomeAltOf[bioId('Deep sperm whale')]='click';biomeAltOf[bioId('Giant kraken')]='slam';
// ---------- setup, hits, rewards ----------
const bioLairChunk=new WeakMap();
// Called by the biome layer after it re-assigned a role (and by lair creation): flags, placement.
function biomeSetup(e,cx,cz,j){
 const r=e.role,s=r.scale||1,bed=bottomAt(e.x,e.z);
 if(r.bio==='turtle'){
  e.docile=true;e.shell=true;
  e.peaceful=(r.name==='Green sea turtle'||r.name==='Ancient sea turtle')&&oh(cx,cz,1703+j*4)<.5;
  e.homeY=e.y=Math.max(bed+.5+.4*s,Math.min(e.y,bed+3));
 }else if(r.bio==='octo'){
  e.camo=e.biome==='kelp'&&oh(cx,cz,1704+j*4)<.8;
  e.homeY=e.y=bed+.2+.8*s;
 }else if(r.body==='squid')e.homeY=e.y=Math.max(e.y,bed+1.5);
 else if(r.bio==='sperm'){e.mini=true;e.homeY=e.y=Math.min(seaLevel-14,Math.max(bed+7,e.y))}
}
// Damage filter called by hit(). Returns the amount that gets through.
function biomeHit(e,amount,dx,dz,dy){
 const r=e.role;
 if(e.peaceful){
  if(!(time-(e.peaceNote||-9)<5)){e.peaceNote=time;announce(battleText('Peaceful sea turtle · Leave it be','Friedliche Meeresschildkröte · Lass sie in Ruhe'),1.8)}
  return 0;
 }
 if(r.bio==='turtle'){
  e.provoked=true;e.docile=false;
  const h=e.swimHeading??e.angle,l=Math.hypot(dx,dz)||1,front=-(dx*Math.sin(h)+dz*Math.cos(h))/l;
  if(e.shell&&front>.3){
   if(amount>=3){
    e.shell=false;amount=Math.ceil(amount*.7);
    sparks(e.x,e.y+.3,e.z,'#f0d9a0',14);playFoley('impactHeavy',e,.5,36);
    announce(battleText('Shell cracked','Panzer gebrochen'),1.5);
   }else{
    sparks(e.x,e.y+.3,e.z,'#cfe7e4',6);playFoley('guardClink',e,.35);
    if(!(time<(e.retalAt||0))&&!e.spinT){
     e.retalAt=time+3.4;e.spinT=.62;e.spinAng=0;e.spinHit=false;
     const ox=p.x-e.x,oy=p.y-e.y,oz=p.z-e.z,w=Math.hypot(ox,oy,oz)||1;e.ax=ox/w;e.ay=oy/w;e.az=oz/w;
    }
    if(!e.shellHint){e.shellHint=true;announce(battleText('The shell turns it aside · Hit the flank or tail, or use a charged shot','Der Panzer lenkt ab · Triff Flanke oder Schwanz, oder nutze einen aufgeladenen Schuss'),3.2)}
    amount=amount>=2?1:0;
   }
  }
 }else if(r.bio==='kraken'&&e.slam&&time-e.slam.t0<1.6)amount*=1.25;
 if(e.camo){e.camo=false;e.camoSeen=0}
 return amount;
}
function biomeReward(e){
 const r=e.role;
 if(r.bio==='sperm'||r.bio==='kraken'){
  const kraken=r.bio==='kraken',gain=kraken?14:4+Math.floor((e.rank||1)/10);
  pearls+=gain;gainXP(kraken?70:24);
  const ore=addOre(kraken?2:1,kraken?4:2);
  const drops=kraken?3:1;
  for(let i=0;i<drops;i++)healthDrops.push({x:e.x+(i-1)*1.4,y:Math.max(bottomAt(e.x,e.z)+.75,e.y),z:e.z+(i%2?1.1:-1.1),collected:false});
  if(kraken)oceanHistory.add('kraken/slain');
  announce(battleText(kraken?'The giant kraken sinks into the trench':'The deep hunter falls',kraken?'Der Riesenkrake sinkt in den Graben':'Der Tiefseejäger fällt')+' · +'+gain+' '+battleText('pearls','Perlen')+(ore||''),4);
 }
}
// ---------- lairs ----------
function bioEnemy(role,x,y,z,rank,id,angle,cool=0){
 return assignRole({x,y,z,homeX:x,homeY:y,homeZ:z,sector:-1,boss:false,angle,flash:0,wind:0,lunge:0,cool,ax:0,ay:0,az:0,oceanId:id},role.id,rank);
}
function biomeLairEnemy(chunk,site){
 const out=[],cx=chunk.cx,cz=chunk.cz,tier=Math.min(5,Math.floor(Math.hypot(cx,cz)/4)),bed=bottomAt(site.x,site.z);
 if(site.kind==='kraken'){
  const role=fauna.find(r=>r.name==='Giant kraken'),spawn=fauna.find(r=>r.name==='Kraken spawn');
  if(!role||bed>seaLevel-40)return out;
  const rank=12+tier*5+Math.floor(oh(cx,cz,1810)*4),y=bed+10;
  const k=bioEnemy(role,site.x,y,site.z,rank,site.id,oh(cx,cz,1811)*TAU);
  k.biome='trench';k.lair=true;k.mini=true;k.krSummons=0;k.camoSeen=0;
  bioLairChunk.set(k,chunk);out.push(k);
  for(let i=0;i<2&&spawn;i++){
   const a=i*Math.PI+oh(cx,cz,1812)*TAU,x=site.x+Math.cos(a)*7,z=site.z+Math.sin(a)*7;
   const g=bioEnemy(spawn,x,Math.max(bottomAt(x,z)+2,y-3),z,Math.max(1,rank-8),site.id+'/g'+i,a,i*.5);
   g.biome='trench';g.lair=true;out.push(g);
  }
 }else{
  const role=fauna.find(r=>r.name==='Deep sperm whale');
  if(!role||bed>seaLevel-30)return out;
  const count=1+(oh(cx,cz,1820)<.4?1:0);
  for(let i=0;i<count;i++){
   const a=i*2.4+oh(cx,cz,1821)*TAU,x=site.x+Math.cos(a)*(i?9:0),z=site.z+Math.sin(a)*(i?9:0);
   const y=Math.min(seaLevel-14,Math.max(bottomAt(x,z)+8,bed+8));
   const e=bioEnemy(role,x,y,z,10+tier*5+Math.floor(oh(cx,cz,1822+i)*4),site.id+'/'+i,a,i);
   e.biome='trench';e.lair=true;e.mini=true;out.push(e);
  }
 }
 return out;
}
function bioKeepOffFloor(e,gap){
 const f=bottomAt(e.x,e.z)+gap;
 if(e.y<f&&!blocked(e.x,e.z,.36,f))e.y=f;
}
// ---------- brains ----------
function bioCalm(e,dt){
 const t=time*.18+e.homeZ*.37,tx=e.homeX+Math.sin(t)*5,tz=e.homeZ+Math.cos(t*.9)*4;
 const ty=Math.max(bottomAt(tx,tz)+1.1,e.homeY+Math.sin(t*1.3)*.5),dx=tx-e.x,dz=tz-e.z,dy=ty-e.y,l=Math.hypot(dx,dy,dz)||1;
 const k=Math.min(1,dt*(e.role.speed||1.6)*.7/l);
 move(e,dx*k,dz*k,.36,dy*k);e.angle=Math.atan2(dx,dz);
}
function bioCircle(e,dt,ox,oz,d,radius,speed,fast){
 const h=Math.hypot(ox,oz)||1,nx=ox/h,nz=oz/h,side=Math.sin(e.homeX*2.39+e.homeZ*.73)<0?-1:1;
 const inward=Math.max(-1,Math.min(1,(d-radius)*.5));
 const dx=nx*inward+nz*side,dz=nz*inward-nx*side,l=Math.hypot(dx,dz)||1;
 e.angle=Math.atan2(dx,dz);
 move(e,dx/l*speed*dt,dz/l*speed*dt,.36,Math.max(-1.4,Math.min(1.4,p.y+.4-e.y))*dt*(fast?1.4:1));
}
function bioStartAttack(e,a,ox,oy,oz,d){
 e.atk=a;e.nth=(e.nth||0)+1;
 const l=d||1;e.ax=ox/l;e.ay=oy/l;e.az=oz/l;e.angle=Math.atan2(ox,oz);
 e.mark={x:p.x,y:p.y,z:p.z};
 e.wind=a.wind*difficulty().wind;enemySound(e,false);
}
function advanceBiomeFoe(e,dt,d,ox,oy,oz){
 const r=e.role;
 // The hammerhead and sperm whale strike with a broad body, not a point.
 if(r.wide&&e.lunge>0&&near(e,r.wide)&&clearWater(e,p,d)&&strikePlayer(e,r.action==='bash'?2.6:.9))e.lunge=0;
 if(!e.biome)return false;
 if(e.peaceful||e.docile&&!e.provoked){bioCalm(e,dt);return true}
 if(e.camo&&!e.provoked){
  if(d<6.8){e.camo=false;e.alert=3;e.cool=Math.min(e.cool,.25);announce(battleText('Something moves in the weed','Etwas regt sich im Tang'),1.6)}
  else return true;
 }
 if(r.bio==='bull'){
  if(time>=(e.frenzyAt||0)){
   e.frenzyAt=time+.5;
   e.frenzy=d<24&&(health<vitality*.7||enemies.some(o=>o!==e&&o.hp&&o.maxHp&&o.hp<o.maxHp*.6&&Math.hypot(o.x-e.x,o.y-e.y,o.z-e.z)<12));
  }
  if(e.frenzy&&e.cool>0)e.cool=Math.max(0,e.cool-dt*.7);
  if(e.wind>0&&e.frenzy&&!e.frenzyWind){e.wind*=.72;e.frenzyWind=true}else if(!e.wind)e.frenzyWind=false;
  if(!e.wind&&!(e.lunge>0)&&!(e.flash>0)&&!e.frenzy&&e.cool>.35&&d<16&&d>2.5){bioCircle(e,dt,ox,oz,d,6,4.4);return true}
  return false;
 }
 if((r.bio==='sperm'||r.bio==='kraken')&&d<30)e.alert=Math.max(e.alert||0,1.5);
 if(r.bio==='sperm'){
  bioKeepOffFloor(e,2.6);
  if(e.wind>0){if(e.atk?.id==='dive')move(e,0,0,.36,-3.2*dt);return false}
  if(e.lunge>0||e.flash>0||e.escapeTime>0||e.cool>0||d>34||d<5)return false;
  const every=e.hp<e.maxHp*.5?2:3;
  if(((e.nth||0)%every)===every-1&&d<22){bioStartAttack(e,biomeAttacks.dive,ox,oy,oz,d);return true}
  return false;
 }
 if(r.bio==='kraken')return krakenBrain(e,dt,d,ox,oy,oz);
 return false;
}
function krakenPhase(e){return e.hp>e.maxHp*.66?1:e.hp>e.maxHp*.33?2:3}
function krakenSpawn(e,n){
 const spawn=fauna.find(r=>r.name==='Kraken spawn'),chunk=bioLairChunk.get(e);
 if(!spawn)return;
 const alive=enemies.filter(o=>o.spawnOf===e&&o.hp).length;
 for(let i=0;i<n&&alive+i<4&&e.krSummons<14;i++){
  const a=(e.krSummons*2.4+i*3.1)%TAU,x=e.x+Math.cos(a)*6,z=e.z+Math.sin(a)*6;
  const y=Math.max(bottomAt(x,z)+1.8,e.y-2+i*.6);
  if(blocked(x,z,.5,y))continue;
  const s=bioEnemy(spawn,x,y,z,Math.max(1,(e.rank||9)-8),e.oceanId+'/s'+e.krSummons++,a,.6+i*.3);
  s.biome='trench';s.spawnOf=e;s.alert=6;
  enemies.push(s);if(chunk)chunk.pack.push(s);
  sparks(x,y,z,'#b79bff',8);
 }
}
function krakenBrain(e,dt,d,ox,oy,oz){
 bioKeepOffFloor(e,4.2);
 const ph=krakenPhase(e);
 if(ph!==e.krPhase){
  if(e.krPhase&&e.hp>0)announce(battleText(ph===2?'The kraken rears up':'The kraken thrashes in fury',ph===2?'Der Krake bäumt sich auf':'Der Krake wütet'),2.6);
  e.krPhase=ph;
 }
 if(e.slam)e.slam.age=time-e.slam.t0;
 if(e.grab){
  const g=e.grab;g.t-=dt;g.tick-=dt;e.angle=Math.atan2(ox,oz);
  if(d>3.4){const k=3*dt/Math.max(.5,d);move(p,-ox*k,-oz*k,.52,-oy*k)}
  if(g.tick<=0){g.tick=.85;strikePlayer(e,.2)}
  if(dodge>0||d>10.5||g.t<=0||health<=0){
   if(dodge>0&&g.t>0)announce(battleText('Broke free','Befreit'),1.2);
   e.grab=null;e.cool=Math.max(e.cool,1.4);
  }
  return true;
 }
 if(e.wind>0||e.lunge>0||e.flash>0||e.escapeTime>0)return false;
 if(d>40){
  // Out of reach: settle back above the lair.
  const hx=e.homeX-e.x,hz=e.homeZ-e.z,hl=Math.hypot(hx,hz);
  if(hl>2){move(e,hx/hl*1.2*dt,hz/hl*1.2*dt,.36,0);return true}
  return false;
 }
 if(ph===3&&e.cool>0)e.cool=Math.max(0,e.cool-dt*.45);
 if(e.cool>0){
  const hx=e.homeX-e.x,hz=e.homeZ-e.z,hl=Math.hypot(hx,hz);
  if(hl>14){move(e,hx/hl*1.5*dt,hz/hl*1.5*dt,.36,0);return true}
  return false;
 }
 const seq=ph===1?['sweep','slam','sweep','summon']:ph===2?['slam','squeeze','inkstorm','sweep','summon','slam']:['squeeze','slam','inkstorm','slam','summon','squeeze'];
 let pick=seq[(e.nth||0)%seq.length];
 const spawns=enemies.reduce((n,o)=>n+(o.spawnOf===e&&o.hp?1:0),0);
 if(pick==='squeeze'&&d>8.2){
  // Reach out for the grasp when Sola is near enough to close on, otherwise slam from range.
  if(d<24&&Math.hypot(e.x-e.homeX,e.z-e.homeZ)<16){
   e.angle=Math.atan2(ox,oz);move(e,ox/d*2.6*dt,oz/d*2.6*dt,.36,oy/d*1.4*dt);return true;
  }
  pick='slam';
 }
 if(pick==='summon'&&spawns>=3)pick='slam';
 if(pick==='sweep')return false;
 bioStartAttack(e,biomeAttacks[pick]||attackKinds[pick],ox,oy,oz,d);
 return true;
}
// ---------- attacks ----------
function launchBiomeAttack(e,a,d,from){
 const m=e.mark||{x:p.x,y:p.y,z:p.z};
 if(a.id==='click'){
  foeFx.push({kind:'cone',x:e.x,y:e.y,z:e.z,ax:e.ax,ay:e.ay,az:e.az,age:0,life:.6,range:a.range,color:a.color});
  if(!(typeof enemyHasSfx==='function'&&enemyHasSfx('click')))waterSound(e,120,48,.9,.18,true);
  const ox=p.x-e.x,oy=p.y-e.y,oz=p.z-e.z,dist=Math.hypot(ox,oy,oz)||1;
  if(dist<a.range&&(ox*e.ax+oy*e.ay+oz*e.az)/dist>Math.cos(.55)&&clearWater(e,p,dist)&&strikePlayer(e,1.4)){
   stamina=0;staminaDelay=Math.max(staminaDelay,2.8);pingWait=Math.max(pingWait,4.5);
   announce(battleText('Sonar stun · Stamina and echo knocked out','Sonar-Betäubung · Ausdauer und Echo ausgefallen'),2);
  }
  return true;
 }
 if(a.id==='slam'){
  const r=3.3;
  foeFx.push({kind:'ring',x:m.x,y:m.y,z:m.z,r,age:0,life:.5,color:a.color});
  sprayBurst(m.x,m.y,m.z,0,1,0,1.9,'impact',false);sparks(m.x,m.y,m.z,'#ff8a6b',12);
  if(!(typeof enemyHasSfx==='function'&&enemyHasSfx('slam')))waterSound(e,70,38,.8,.2,true);
  e.slam={x:m.x,y:m.y,z:m.z,t0:time,age:0};e.openTime=Math.max(e.openTime||0,1.6);
  if(Math.hypot(p.x-m.x,p.z-m.z)<r&&Math.abs(p.y-m.y)<5.5)strikePlayer({...from,x:m.x,y:m.y,z:m.z},1.5);
  return true;
 }
 if(a.id==='squeeze'){
  if(d<a.range+1&&clearWater(e,p,d)){
   e.grab={t:2.6,tick:.45};
   announce(battleText('Gripped · Dodge to break free','Gepackt · Weich aus, um dich zu befreien'),2);
  }else e.cool=1;
  return true;
 }
 if(a.id==='inkstorm'){
  for(let i=0;i<4;i++){
   const ang=i*TAU/4+(e.nth||0)*.9,x=m.x+Math.cos(ang)*3.4,z=m.z+Math.sin(ang)*3.4,y=Math.max(bottomAt(x,z)+.6,m.y);
   if(foeClouds.length<12)foeClouds.push({x,y,z,r:2.3,age:0,life:4.4,tick:.3,type:'ink',from});
   foeFx.push({kind:'ring',x,y,z,r:2.3,age:0,life:.5,color:a.color});
  }
  if(!(typeof enemyHasSfx==='function'&&enemyHasSfx('inkstorm')))waterSound(e,300,140,.6,.12);
  return true;
 }
 if(a.id==='summon'){krakenSpawn(e,2);if(!(typeof enemyHasSfx==='function'&&enemyHasSfx('summon')))waterSound(e,90,200,.9,.14,true);return true}
 if(a.id==='dive'){
  const dx=m.x-e.x,dy=m.y-e.y,dz=m.z-e.z,l=Math.hypot(dx,dy,dz)||1;
  e.ax=dx/l;e.ay=dy/l;e.az=dz/l;e.lunge=.62;
  sparks(e.x,e.y,e.z,'#cfe7ff',10);
  return true;
 }
 return false;
}
// ---------- drawing ----------
function bioAt(e,roll=0,pitch=0){
 const yaw=e.swimHeading??e.angle,sa=Math.sin(yaw),ca=Math.cos(yaw),cr=Math.cos(roll),sr=Math.sin(roll),cp=Math.cos(pitch),sp=Math.sin(pitch);
 return (side,up,fwd)=>{
  const s=side*cr-up*sr,v=side*sr+up*cr,f=fwd*cp-v*sp,u=v*cp+fwd*sp;
  return [e.x+ca*s+sa*f,e.y+u,e.z-sa*s+ca*f];
 };
}
function bioPose(e,dead){return !dead&&!preferences.motion?attackPose(e):{prep:0,thrust:0,flinch:0,spin:0}}
function bioDeathRoll(e,dead,age){return dead?(e.death?.roll??1)*Math.min(1,age/1.5)*1.35:0}
const bioShells={
 green:['#7a9a52','#52703c','#33502e'],hawks:['#c58f45','#7a5028','#3e2a1b'],logger:['#b57a46','#7d5232','#4b3222'],
 leather:['#3d4b58','#2a3540','#1a232c'],ancient:['#7f9378','#566b5c','#394b45']
};
function drawBiomeBody(e){
 const r=e.role,dead=!e.hp,age=e.death?.age??3;
 if(r.body==='turtle')return drawTurtle(e,r,dead,age);
 if(r.body==='octopus'||r.body==='squid'||r.body==='kraken')return drawCephalopod(e,r,dead,age);
 if(r.body==='sperm')return drawSperm(e,r,dead,age);
 return false;
}
function drawTurtle(e,r,dead,age){
 const s=r.scale||1,dist=Math.hypot(e.x-cam.x,e.y-cam.y,e.z-cam.z);
 if(!attends(e.x,e.y,e.z,1.4*s,drawDistance))return true;
 const flash=!preferences.motion&&e.flash>0,pal=flash?['#e9f2dd','#c9d8c0','#a9bba0']:(bioShells[r.shell]||bioShells.green);
 disk(e.x,bottomAt(e.x,e.z)+.025,e.z,.9*s,.7*s,'#17212b52');
 if(dist>60){mesh(e.x,e.y,e.z,.62*s,.34*s,.82*s,pal,e.swimHeading??e.angle,6,surface.skin);return true}
 const far=dist>24,pose=bioPose(e,dead),yaw=e.swimHeading??e.angle;
 const spin=e.spinT>0?e.spinAng||0:0,roll=bioDeathRoll(e,dead,age)+spin+.25*pose.flinch;
 const at=bioAt(e,roll,dead?0:(e.swimPitch||0)),beat=dead?0:Math.sin(e.stroke??0);
 const skin=flash?['#f2f4e6','#dfe8cf','#c4d1b4']:['#a9b88a','#7e9468','#566c4d'];
 // Domed shell, pale belly plate, scutes (or the leatherback's ridges).
 mesh(...at(0,.14*s,0),.64*s,.36*s,.84*s,pal,yaw,far?9:15,surface.skin);
 mesh(...at(0,-.1*s,.02*s),.52*s,.12*s,.72*s,['#e2d3a6','#b09b6c'],yaw,far?7:11,surface.skin);
 if(!far){
  if(r.shell==='leather')for(let i=-2;i<=2;i++)branch(at(i*.16*s,.5*s,-.62*s),at(i*.13*s,.46*s,.62*s),.028*s,.02*s,pal[2],6,surface.skin);
  else for(let i=0;i<5;i++){
   const z=(i-2)*.2*s,h=(.5-.1*Math.abs(i-2))*s;
   mesh(...at(0,h,z),.17*s,.05*s,.1*s,[pal[0],pal[1]],yaw,8,surface.skin);
   if(i%2===0)for(const side of [-1,1])mesh(...at(side*.34*s,h-.12*s,z),.12*s,.04*s,.1*s,[pal[1],pal[2]],yaw,7,surface.skin);
  }
  if(e.shell===false){
   for(const side of [-1,1])branch(at(side*.05*s,.52*s,-.3*s),at(side*.25*s,.42*s,.2*s),.026*s,.012*s,'#d8654a',5,surface.light);
   mesh(...at(0,.5*s,0),.16*s,.03*s,.2*s,['#c9694a','#7a3a2c'],yaw,7,surface.skin);
  }
 }
 // Head on a neck that stretches into the bite.
 const ext=(.1*pose.prep+.24*pose.thrust)*s,headZ=(1.0+ext/s)*s;
 branch(at(0,.04*s,.62*s),at(0,.06*s,headZ-.1*s),.13*s,.11*s,skin[1],far?5:8,surface.skin);
 mesh(...at(0,.06*s,headZ),.17*s,.15*s,.24*s,skin,yaw,far?7:11,surface.skin);
 mesh(...at(0,.0,headZ+.2*s),.09*s,.06*s,.1*s,['#d8b66a','#8e6e3a'],yaw,7,surface.skin);
 for(const side of [-1,1]){
  mesh(...at(side*.13*s,.12*s,headZ+.04*s),.036*s,.04*s,.04*s,['#10171c'],yaw,6);
  // Flippers: long front paddles stroke, small hind ones trail.
  const f=side*beat*.5+.15*pose.prep*side;
  const root=at(side*.5*s,0,.4*s),knee=at(side*(.92+.08*beat)*s,-.1*s+.12*s*beat,.34*s),tip=at(side*1.34*s,-.2*s+.32*s*beat,.02*s-.1*s*f);
  branch(root,knee,.11*s,.07*s,skin[1],far?5:7,surface.skin);branch(knee,tip,.075*s,.016*s,skin[0],far?5:7,surface.skin);
  const hr=at(side*.4*s,-.04*s,-.62*s),ht=at(side*.72*s,-.1*s-.08*s*beat,-.92*s);
  branch(hr,ht,.07*s,.02*s,skin[1],far?4:6,surface.skin);
 }
 branch(at(0,0,-.8*s),at(0,-.04*s,-1.1*s),.05*s,.012*s,skin[1],5,surface.skin);
 if(e.peaceful&&!far)for(let i=0;i<3;i++)mesh(...at((i-1)*.12*s,.5*s-Math.abs(i-1)*.04*s,.1*s),.03*s,.02*s,.03*s,['#cffff0'],yaw,6,surface.light);
 return true;
}
// One builder for octopus, squid and kraken. Arms are tapered branch() chains; `lod` thins them out.
function drawCephalopod(e,r,dead,age){
 const s=r.scale||1,kind=r.body,big=kind==='kraken';
 const dist=Math.hypot(e.x-cam.x,e.y-cam.y,e.z-cam.z),reach=(big?4.2:kind==='octopus'?2.2:2.8)*s;
 if(!attends(e.x,e.y,e.z,reach+(big?4:0),big?drawDistance:Math.min(drawDistance,150)))return true;
 const lod=dist>(big?90:55)?2:dist>(big?40:26)?1:0;
 const flash=!preferences.motion&&e.flash>0,yaw=e.swimHeading??e.angle;
 const camo=e.camo&&time>=(e.camoSeen||0);
 let skin=big?['#8f3a4a','#63263a','#3b1626']:kind==='squid'?['#7d6ab5','#554588','#34295a']:r.name==='Kelp mimic octopus'?['#8c9a4c','#667a3a','#46592e']:['#c4634a','#92432f','#62291f'];
 if(camo)skin=['#5f7d48','#47633a','#34502f'];
 if(flash)skin=['#f0c8c4','#d89a9a','#b87878'];
 const pale=big?['#e0a8a0','#b27078']:kind==='squid'?['#cbbfe8','#9f90c8']:['#e8b49c','#c38a74'];
 disk(e.x,bottomAt(e.x,e.z)+.025,e.z,.8*s,.8*s,'#17212b52');
 if(lod===2&&!big){mesh(e.x,e.y,e.z,.6*s,.5*s,.7*s,[skin[1]],yaw,6,surface.skin);return true}
 const pose=bioPose(e,dead),roll=bioDeathRoll(e,dead,age),at=bioAt(e,roll,0);
 const live=preferences.motion?0:1,ph=live*time,stroke=dead?0:(e.stroke||0)+ph*.9;
 const limp=dead?.3:1;
 // Targets that pull an arm: a slam, a grab, a slam wind-up.
 let target=null,pull=0;
 if(e.grab){target=[p.x,p.y,p.z];pull=.95}
 else if(e.slam&&time-e.slam.t0<.9&&!dead){target=[e.slam.x,e.slam.y,e.slam.z];pull=1-(time-e.slam.t0)/.9*.6}
 else if(e.wind>0&&e.atk?.id==='slam'&&e.mark){target=[e.mark.x,e.mark.y+3.5-2*(1-e.wind/windDuration(e)),e.mark.z];pull=.45+.4*(1-e.wind/windDuration(e))}
 const armCount=kind==='octopus'?(lod?4:8):(lod===2?4:lod===1?6:8),segs=lod===2?3:lod===1?5:big?10:7;
 const L=(kind==='octopus'?1.2:kind==='squid'?1.55:3.3)*s,r0=(kind==='octopus'?.16:.1)*s*(big?1.15:1);
 const arms=[];
 for(let i=0;i<armCount;i++){
  const idx=lod&&armCount<8?i*(8/armCount):i,th=idx*TAU/8+.2,sx=Math.sin(th),cz=Math.cos(th);
  const pts=[];
  for(let j=0;j<=segs;j++){
   const t=j/segs,w=Math.sin(stroke*(1.2+.1*idx)-t*5+idx*.9)*limp;
   let side,up,fwd;
   if(kind==='octopus'){
    const spread=.3*s+t*L*(.9+(e.wind>0?.2*Math.sin(Math.PI*(1-e.wind/Math.max(.01,windDuration(e)))):0));
    side=sx*spread+cz*w*.14*s*t;fwd=cz*spread-sx*w*.14*s*t;up=-.55*s+.1*s*(1-t)**2+.2*s*t*t*Math.abs(w)-.1*s*t*(.5-.5*Math.cos(idx*2));
   }else{
    // Squid: arms stream forward from the head, spread by a collar, drooping and writhing.
    const reachF=.1*s+t*L,spreadS=(.22*s+t*L*.34*(.6+.4*Math.abs(sx)));
    side=sx*spreadS+w*.12*L*t*cz;up=cz*(.2*s+t*L*.2)*.9-.28*L*t*t+w*.1*L*t*sx;fwd=.15*s+reachF*(1-.12*Math.abs(sx))-.05*L*t*t;
   }
   pts.push([side,up,fwd]);
  }
  // The two front arms follow a target (slam, grab).
  if(target&&(idx===0||idx===1||idx===7)&&kind!=='octopus'){
   const tl=(()=>{const dx=target[0]-e.x,dy=target[1]-e.y,dz=target[2]-e.z,sa=Math.sin(yaw),ca=Math.cos(yaw);return [dx*ca-dz*sa,dy,dx*sa+dz*ca]})();
   for(let j=1;j<=segs;j++){
    const t=j/segs,k=pull*t**.7,o=pts[j],arch=Math.sin(Math.PI*t)*.12*L*(1-pull*.6);
    o[0]+=(tl[0]*t-o[0])*k;o[1]+=(tl[1]*t+arch-o[1])*k;o[2]+=(tl[2]*t-o[2])*k;
   }
  }
  arms.push(pts);
 }
 const sides=lod===0?7:lod===1?5:4;
 for(const pts of arms)for(let j=1;j<pts.length;j++){
  const t0=(j-1)/(pts.length-1),t1=j/(pts.length-1),w0=r0*(1-t0*.92)+.008*s,w1=r0*(1-t1*.92)+.006*s;
  branch(at(...pts[j-1]),at(...pts[j]),w0,w1,j%2?skin[1]:skin[0],sides,surface.skin);
 }
 // Squids and krakens add two long feeding tentacles with clubs.
 if(kind!=='octopus'&&lod<2){
  for(const side of [-1,1]){
   let prev=at(side*.12*s,.05*s,.2*s);
   const n=lod?5:9,TL=L*1.55;
   for(let j=1;j<=n;j++){
    const t=j/n,w=Math.sin(stroke*.9-t*4+side)*limp,pt=at(side*(.14*s+t*.26*TL+w*.1*TL*t),.05*s-.1*TL*t*t+w*.05*TL*t,.2*s+t*TL);
    branch(prev,pt,(.07*s)*(1-t*.55)+.01*s,(.07*s)*(1-(j+1)/n*.55)+.01*s,skin[1],4,surface.skin);prev=pt;
   }
   mesh(...prev,.1*s,.09*s,.2*s,pale,yaw,lod?6:9,surface.skin);
  }
 }
 // Body.
 const squeeze=dead?0:Math.sin(stroke)*.03*s;
 if(kind==='octopus'){
  mesh(...at(0,-.05*s,.1*s),.54*s-squeeze,.44*s+squeeze,.5*s,skin,yaw,lod?9:15,surface.skin);
  mesh(...at(0,.2*s,-.28*s),.46*s,.58*s+squeeze,.76*s,skin,yaw,lod?9:15,surface.skin);
  if(!lod&&!camo)for(let i=0;i<9;i++){const a=i*2.4,la=.2+(i%3)*.22,rr=Math.cos(la);mesh(...at(.44*s*rr*Math.sin(a),.2*s+.56*s*Math.sin(la),-.28*s+.72*s*rr*Math.cos(a)),.04*s,.03*s,.04*s,[i%3?'#e8b27c':'#f1d6b0'],yaw,6,surface.skin)}
  for(const side of [-1,1]){
   mesh(...at(side*.42*s,.04*s,.3*s),.13*s,.14*s,.13*s,skin,yaw,lod?6:10,surface.skin);
   mesh(...at(side*.5*s,.03*s,.32*s),.09*s,.1*s,.09*s,['#f3cf8f','#bf8636'],yaw,lod?6:9,surface.skin);
   if(!lod)mesh(...at(side*.58*s,.03*s,.33*s),.02*s,.04*s,.09*s,['#14101a'],yaw,7);
  }
 }else{
  // Elongated mantle behind the head, fins at its tip.
  const ml=.95*s,mr=.42*s;
  mesh(...at(0,.02*s,-ml*.92),mr*(1-squeeze/s),mr*.96,ml,skin,yaw,lod?9:big?20:14,surface.skin);
  mesh(...at(0,.0,.28*s),.34*s,.32*s,.32*s,[skin[0],skin[1]],yaw,lod?8:14,surface.skin);
  if(!lod){
   for(const side of [-1,1]){
    const fin=[at(side*.2*s,.0,-ml*1.5),at(side*(.9+.1*Math.sin(stroke))*s,.05*s,-ml*1.75),at(side*(.8)*s,.0,-ml*2.18),at(side*.15*s,.0,-ml*2.0)];
    polygon(fin,skin[0],null,null,surface.skin);polygon(fin.slice().reverse(),skin[2],null,null,surface.skin);
   }
   for(let i=0;i<(big?14:6);i++){
    const a=i*2.7,z=-ml*(.3+.15*(i%6)),y=.4*s*Math.cos(a),x=.4*s*Math.sin(a);
    mesh(...at(x,y*.9,z),.035*s,.028*s,.035*s,[big?(i%2?'#ffd78a':'#7fffe0'):'#d8c8ff'],yaw,6,surface.light);
   }
   mesh(...at(0,-.12*s,.46*s),.09*s,.07*s,.13*s,['#2b1f26','#0e0a0c'],yaw,8,surface.skin);
  }
  for(const side of [-1,1]){
   const rage=big&&krakenPhase(e)===3&&e.hp>0;
   mesh(...at(side*.4*s,.08*s,.3*s),.14*s,.15*s,.15*s,skin,yaw,lod?6:11,surface.skin);
   mesh(...at(side*.5*s,.08*s,.32*s),.1*s,.11*s,.1*s,rage?['#ffb08a','#ff5a3c']:['#ffe39a','#e0933b','#8a5a1e'],yaw,lod?6:11,big?surface.light:surface.skin);
   if(!lod)mesh(...at(side*.585*s,.08*s,.33*s),.018*s,.06*s,.1*s,['#0e0a10'],yaw,7);
  }
 }
 if(camo&&!lod)for(let i=0;i<4;i++)branch(at((i-1.5)*.3*s,.5*s,-.2*s),at((i-1.5)*.35*s,.95*s+.1*s*Math.sin(stroke+i),-.1*s),.03*s,.01*s,'#6b9a4a',5,surface.plant);
 return true;
}
function drawSperm(e,r,dead,age){
 if(typeof gnWhale!=='function'||!gnSpecies?.sperm)return false;
 const sp=gnSpecies.sperm,L=sp.length*.8,dist=Math.hypot(e.x-cam.x,e.y-cam.y,e.z-cam.z);
 if(!attends(e.x,e.y,e.z,L*.62,drawDistance))return true;
 const pose=bioPose(e,dead),roll=bioDeathRoll(e,dead,age)+.12*pose.flinch;
 const o={x:e.x,y:e.y,z:e.z,yaw:e.swimHeading??e.angle,pitch:dead?0:(e.swimPitch||0),roll,L,kind:'sperm',calf:false,period:110,phi:.5,
  stroke:dead?0:(e.stroke||0)*.5+(preferences.motion?0:time*.6),amp:dead?0:(preferences.motion?0:.03+.02*pose.thrust),flap:preferences.motion?0:Math.sin(time*.8)};
 const lod=economy||preferences.quality==='fast'?(dist<L*3?1:2):dist<L*2.6?0:dist<L*6?1:2;
 gnWhale(o,lod,(e.homeX*7.3+e.homeZ*3.1)%97);
 if(lod<2){
  // Old harpoon scars across the flank and an open jaw while it clicks.
  const at=gnFrame(o);
  for(let i=0;i<3;i++){
   const z=(.04+i*.07)*L,shape=gnShape('sperm',z/L);
   branch(at(shape.w*L*.99,(shape.cy+shape.h*(.15-i*.18))*L,z),at(shape.w*L*.96,(shape.cy+shape.h*(.55-i*.2))*L,z+.07*L),.012*L,.008*L,'#d8d2c6',4,surface.skin);
  }
  if(e.wind>0&&e.atk?.tell==='cone'||pose.prep>.3){
   const open=Math.min(1,pose.prep+(e.wind>0?.4:0)),j0=gnShape('sperm',.2),j1=gnShape('sperm',.46);
   branch(at(0,(j0.cy-j0.h*.8)*L,.17*L),at(0,(j1.cy-j1.h*.8-.1*open)*L,.46*L),.03*L,.016*L,'#e8dfce',6,surface.skin);
  }
 }
 return true;
}
// Accessory geometry for the hammerhead and bull shark on the shared shark rig (local frame of wildShape).
function biomeShape(e,at,a,far){
 const r=e.role,bulb=(x,y,z,rx,ry,rz,pal,mat=surface.skin)=>mesh(...at(x,y,z),rx,ry,rz,pal,a,far?6:10,mat);
 if(r.bio==='hammer'){
  bulb(0,1.0,.95,1.12,.13,.3,['#7d97ab','#53708a','#3a526a']);
  for(const side of [-1,1])bulb(side*1.04,1.02,.98,.06,.06,.06,['#10171c']);
  if(e.wind>0)for(const side of [-1,1])branch(at(side*1.1,1,.9),at(side*1.1,1,.9+r.range),.02,.02,'#ff9c6b',4,surface.light);
 }else if(r.bio==='bull'){
  bulb(0,1.02,.62,.48,.4,.62,['#8b9da4','#5f7079']);
  for(const side of [-1,1])bulb(side*.4,1.02,.78,.05,.05,.05,e.frenzy?['#ff5a3c']:['#10171c'],e.frenzy?surface.light:surface.skin);
  if(e.frenzy&&!far)bulb(0,.78,.8,.3,.06,.5,['#c5483a','#7a1f1a']);
 }
}
// Tells of the kraken and sperm moves (the shared cone tell covers the sonar click).
function drawBiomeTell(e,a,progress,color){
 const m=e.mark,bed=m?bottomAt(m.x,m.z):0;
 if(a.tell==='slam'&&m){
  const y=Math.max(bed+.3,m.y-1.5);
  drawPressureRing(m.x,y,m.z,3.3,true,waterColor(color,.5));
  drawPressureRing(m.x,y+.05,m.z,3.3*progress,true,waterColor('#ffd0a8',.55));
  for(let i=0;i<6;i++){const t=i*TAU/6;branch([m.x+Math.cos(t)*3.3,y,m.z+Math.sin(t)*3.3],[m.x+Math.cos(t)*3.3,y+1.4+progress,m.z+Math.sin(t)*3.3],.03,.012,color,4,surface.light)}
 }else if(a.tell==='squeeze'){
  drawPressureRing(e.x,e.y-1.5,e.z,a.range,true,waterColor(color,.4));
  branch([e.x,e.y,e.z],[p.x,p.y,p.z],.03+.04*progress,.02,waterColor(color,.7),5,surface.light);
 }else if(a.tell==='storm'&&m){
  for(let i=0;i<4;i++){
   const ang=i*TAU/4+(e.nth||0)*.9,x=m.x+Math.cos(ang)*3.4,z=m.z+Math.sin(ang)*3.4,y=Math.max(bottomAt(x,z)+.6,m.y);
   drawPressureRing(x,y,z,2.3*(.4+.6*progress),true,waterColor(color,.55));
  }
 }else if(a.tell==='summon'){
  const y=bottomAt(e.x,e.z)+.4;
  drawPressureRing(e.x,y,e.z,6,true,waterColor(color,.45));
  for(let i=0;i<5;i++){const t=i*TAU/5+time*1.2;branch([e.x+Math.cos(t)*6,y,e.z+Math.sin(t)*6],[e.x+Math.cos(t)*6,y+2.2*progress,e.z+Math.sin(t)*6],.05,.02,color,4,surface.light)}
 }else if(a.tell==='dive'&&m){
  const y=Math.max(bed+.3,m.y-3);
  drawPressureRing(m.x,y,m.z,3,true,waterColor(color,.5));
  drawPressureRing(m.x,y+.05,m.z,3*progress,true,waterColor('#fff0c0',.5));
  branch([e.x,e.y,e.z],[m.x,m.y,m.z],.03+.03*progress,.02,waterColor(color,.6),5,surface.light);
 }
}
