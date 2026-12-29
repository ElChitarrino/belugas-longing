'use strict';
function cameraZ(){
 const room=annexes.find(a=>within(p.x,p.z,a));
 const farther=p.z-11.4;
 if(!room)return farther;
 const wall=room.z-room.d*.5;
 return p.z>wall+2?Math.max(farther,wall+.65):farther;
}
function approach(current,target,amount){return current+(target-current)*amount;}
// Seconds a full lungful lasts under water. Base 3 minutes; Deep lungs and
// the Diving bell can stretch it, but never beyond the 5 minute ceiling.
// Blackwater expeditions then take their 30% off the result.
const airBaseSeconds=180,airMaxSeconds=300;
function airCapacitySeconds(){
 const stretched=airBaseSeconds*(1+.15*gear(1)+.15*perk('pressure'));
 return Math.min(airMaxSeconds,stretched)*expeditionAir();
}
function waterFootprint(){return true;}

function bottomAt(x,z){
 if(choir)return 0;
 for(const area of annexes)if(within(x,z,area))return area.foot;
 for(const channel of channels)if(within(x,z,channel))return channel.bottom;
 return offshore(x,z)>0?Math.max(seabed(x,z),islandFloor(x,z)):seabed(x,z);
}
function blocked(x,z,r=0,y=0){
 if(choir)return y<r||y>seaLevel+3-r;
 // The prologue is a sandbox of open water: the real seabed, islands and cities around it are not there to bump into.
 if(tutorialActive)return y<seaLevel-tutorialRange.floor-3-r||y>seaLevel+3-r;
 if(Math.abs(z-21)<3.8+r&&Math.abs(Math.abs(x)-6.66)<2.35+r&&y>-.1-r&&y<11.85+r){
  const pose=abyssLandmarkPose(worldSeed,0),c=Math.cos(pose.turn),s=Math.sin(pose.turn);
  const localX=Math.abs(x*c-(z-pose.z)*s),localZ=x*s+(z-pose.z)*c;
  const half=y>9.9+r?.64:y>8.34+r?1.32:1.62;
  if(Math.abs(localX-6.66)<half+r&&Math.abs(localZ)<half+r)return true;
 }
 if(offshore(x,z)>0){
  const lot=cityLotAt(x,z,r);
  if(lot&&y>lot.y-r&&y<lot.y+lot.h+r)return true;
  if(lot&&Math.abs(x-lot.x)<lot.w*.36+r&&Math.abs(z-lot.z)<lot.d*.36+r&&y>=lot.y+lot.h-r&&y<lot.y+lot.h+[1.3,1.2,2.1][lot.roof]+r)return true;
 }
 if(y<bottomAt(x,z)+r&&!(typeof isleTunnelOpen==='function'&&isleTunnelOpen(x,z,r,y))||y>seaLevel+3-r)return true;
 if(!gateOpen&&Math.abs(x)<22+r&&y<11&&Math.abs(z-barricade.z)<.62+r)return true;
 if(chapter<0&&Math.abs(x)<22+r&&y<11&&Math.abs(z-88)<.51+r)return true;
 if(typeof tnBlocked==='function'&&tnBlocked(x,z,r,y))return true;
 const shelterSide=y<2.77+r&&Math.abs(Math.abs(x-refuge.x)-1.6)<.125+r&&Math.abs(z-refuge.z-.5)<1.45+r;
 const shelterRoof=y>2.55-r&&y<2.83+r&&Math.abs(x-refuge.x)<1.74+r&&Math.abs(z-refuge.z-.5)<1.45+r;
 return shelterSide||shelterRoof||blocks.some(b=>y<b.h+.22+r&&y>-r&&within(x,z,b,r))||
  structures.some(c=>y>c.y-r&&y<c.y+c.h+r&&within(x,z,c,r))||
  annexWalls.some(c=>y>c.y-r&&y<c.y+c.h+r&&within(x,z,c,r))||
  parkedVehicles.some(c=>y>c.y-r&&y<c.y+c.h+r&&within(x,z,c,r))||
  [rocks,oceanRocks,oceanSolids].some(group=>group.some(c=>Math.abs(c.z-z)<c.rz+r&&Math.abs(c.x-x)<c.rx+r&&
   ((x-c.x)/(c.rx+r))**2+((y-c.y)/(c.ry+r))**2+((z-c.z)/(c.rz+r))**2<1));
}
function move(entity,dx,dz,r,dy=0){
 if(dx&&!blocked(entity.x+dx,entity.z,r,entity.y))entity.x+=dx;
 if(dz&&!blocked(entity.x,entity.z+dz,r,entity.y))entity.z+=dz;
 if(dy&&!blocked(entity.x,entity.z,r,entity.y+dy))entity.y+=dy;
}
function ageNotices(dt){
 for(const note of xpNotices)note.age+=dt;
 while(xpNotices.length&&xpNotices.at(-1).age>=2-1e-8)xpNotices.pop();
}
function update(dt){
 if(cinema.applied){viewYaw-=cinema.yaw;viewPitch-=cinema.pitch;cinema.applied=false;}
 ageNotices(dt);riposte=Math.max(0,riposte-dt);
 if(tutorialActive)tutorialTick(dt);
 if(storyFinished()&&!escort){
  const local=chapters.find(c=>near(c.briefing,10)||near(c.rescue,10)||near(c.seal,10)||Math.abs(p.x)<24&&p.z>=c.start&&p.z<=c.end);
  if(local&&local.index!==chapter){chapter=local.index;spawnPoint=local.checkpoint;updateHud();}
 }
 if(!choir){streamOcean();tickDive(dt);tickExpedition(dt);ecology(dt);swimWithDolphin(dt);}if(inkClouds.length)advanceInk(dt);advanceEcho(dt);listenForPod();
 if(!choir)wardenEncounter(dt);
 advanceSurge(dt);
 hitFeedback=Math.max(0,hitFeedback-dt);impact=Math.max(0,impact-dt);
 if(lock&&(!lock.hp||concealed(lock)))lock=null;
 tickLock(dt);
 attack=Math.max(0,attack-dt);attackCooldown=Math.max(0,attackCooldown-dt);if(typeof whipTick==='function')whipTick();
 const dashing=dodge>0||(typeof rolling!=='undefined'&&rolling), surging=boost>0;
 hurt=Math.max(0,hurt-dt);dodge=Math.max(0,dodge-dt);boost=Math.max(0,boost-dt);
 if(typeof shieldTick==='function')shieldTick(dt);
 staminaDelay=Math.max(0,staminaDelay-dt);
 updatePowers(dt);
 if(!staminaDelay)stamina=Math.min(100,stamina+44*(1+.14*gear(2)+ranks.current*.12)*(powerUps.current>0?1.5:1)*dt);
 advanceCharge(dt);
 const bar=byId('vigor'), remaining=String(Math.round(stamina));
 if(bar.dataset.full!==String(remaining==='100'))bar.dataset.full=String(remaining==='100');
 if(bar.getAttribute('aria-valuenow')!==remaining){
  bar.firstElementChild.style.width=remaining+'%';bar.setAttribute('aria-valuenow',remaining);byId('staminaValue').textContent=remaining+'%';
 }
 oceanVoices();
 if(typeof sfxEnemiesTick==='function')sfxEnemiesTick();
 if(ambience&&time>=nextAmbient){
  nextAmbient=time+10+Math.random()*11;
  if(offshore(p.x,p.z)>0){
   const pitch=[360,510,135][habitatAt(p.x,p.z)];
   tone(pitch,pitch*1.18,.72,.017);
  }else ambientCreak();
 }
 if(ambience){
  const inside=annexes.some(a=>within(p.x,p.z,a));
  const habitat=offshore(p.x,p.z)>0?habitatAt(p.x,p.z):-1;
  if(inside!==ambience.inside||habitat!==ambience.habitat){
   ambience.inside=inside;ambience.habitat=habitat;
   ambience.filter.frequency.setTargetAtTime(inside?80:([245,320,115][habitat]??150),audio.currentTime,.45);
   ambience.motor.frequency.setTargetAtTime(inside?36:([51,63,32][habitat]??44),audio.currentTime,.5);
  }
 }
 const meters=Math.max(0,(seaLevel-p.y)*metersPerUnit);
 const depth=meters<2?'At the surface':'Depth '+Math.round(typeof tutorialDepthShown==='function'?tutorialDepthShown(meters):meters)+' m';
 if(originalUi.get(byId('depthLine'))!==depth)uiText(byId('depthLine'),depth);
 const hour=Math.floor(dayPhase()*24),minute=Math.floor((dayPhase()*24%1)*60);
 uiText(byId('clockLine'),String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')+(dayPhase()>=.25&&dayPhase()<.75?' · Day':' · Night'));
 if(p.y<seaLevel-4)surfaceBreathArmed=true;
 if(p.y>=seaLevel-.9){
  if(surfaceBreathArmed){surfaceBreathArmed=false;waterSound(p,1840,480,.66,.55*solaMovementGain);}
  breath=Math.min(1,breath+dt*.22);breathWarning=0;breathDamage=0;
  // Hidden mechanic: in the open air Sola slowly heals, one health every 5 s.
  // Only out of a fight: otherwise a hunted Sola could simply float up and out-heal the foes that follow her.
  if(health>0&&health<vitality&&!(typeof fightingNow==='function'&&fightingNow())){surfaceMend+=dt;if(surfaceMend>=5){surfaceMend-=5;health=Math.min(vitality,health+1);updateHud()}}else surfaceMend=0;
 }else{
  surfaceMend=0;
  const airCapacity=airCapacitySeconds(),secondsUntilEmpty=breath*airCapacity;
  breath=Math.max(0,breath-dt/airCapacity);
  if(breath>0)breathDamage=0;
  else{
   breathDamage+=Math.max(0,dt-secondsUntilEmpty);
   if(breathDamage>=4){breathDamage-=4;damage('drowning',2);}
  }
 }
 const severity=showAirReserve();
 if(severity>breathWarning){
  announce(severity===2?'Surface now':inventory.air?'Low on air · Surface, or use an Air Pearl':'Low on air · Head for the surface',5);
  waterSound(p,severity===2?490:680,360,.32,.11,true);
 }
 breathWarning=severity;
 if(toastTimer>0&&(toastTimer-=dt)<=0)byId('toast').style.opacity=0;
 let dx=padState.x+helmX+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 let dy=padState.y+Number(keys.has('Space'))-Number(keys.has('KeyC'));
 let dz=padState.z+helmZ+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
 // With the mouse captured, forward swimming follows the camera pitch (look up to swim up).
 if(dz&&pointerLocked()&&!choir)dy+=Math.max(-1,Math.min(1,dz))*Math.sin(Math.max(-.9,Math.min(.9,-manualPitch)))*.9;
 // Helm and keyboard directions follow the current camera bearing.
 if(dx||dz){
  const co=Math.cos(viewYaw),si=Math.sin(viewYaw);
  [dx,dz]=[dx*co+dz*si,dz*co-dx*si];
 }
 if(dx||dy||dz){
  const length=Math.hypot(dx,dy,dz);
  if(!dashing&&!lock){p.dx=dx/length;p.dy=dy/length;p.dz=dz/length;}
  const scale=Math.max(1,length);dx/=scale;dy/=scale;dz/=scale;
 }
 if(lock&&!dashing&&!surging){
  const x=lock.x-p.x,y=lock.y-p.y,z=lock.z-p.z,d=Math.hypot(x,y,z);
  if(d>.15){p.dx=x/d;p.dy=y/d;p.dz=z/d;}
 }
 // Turning the mouse also turns Sola toward where the camera looks while she idles.
 if(pointerLocked()&&!lock&&!dashing&&!surging&&!(dx||dy||dz)&&time-mouseAt<.9){
  const look=lookDirection();p.dx=look.dx;p.dy=look.dy;p.dz=look.dz;
 }
 const currentSpeed=(choir?.gift===1?1.12:1)*(1+ranks.current*.06)*(powerUps.current>0?1.25:1);
 const sprintNow=advanceSprint(dt,!!(dx||dy||dz));
 const speed=(dashing?(typeof rollPace==='function'?rollPace():17):surging?23:suitTrait('swim'))*currentSpeed*(sprintNow?sprintTuning.speed:1)*(typeof guardSlow==='function'?guardSlow():1);
 if(dashing&&!(typeof rolling!=='undefined'&&rolling)&&(dx||dy||dz)){const len=Math.hypot(dx,dy,dz);p.dx=dx/len;p.dy=dy/len;p.dz=dz/len;}
 const directed=dashing||surging;
 const acceleration=1-Math.exp(-dt*(directed?20:(dx||dy||dz)?11:9));
 if(p.y<seaLevel-3){breachArmed=true;airborne=false;}
 const wasOffshore=offshore(p.x,p.z)>0,beforeX=p.x,beforeY=p.y,beforeZ=p.z;
 const steering=airborne?1-Math.exp(-dt*1.1):acceleration;
 p.vx=approach(p.vx,(directed?p.dx:dx)*speed,steering);
 p.vz=approach(p.vz,(directed?p.dz:dz)*speed,steering);
 const up=directed?p.dy:dy;
 let verticalStep;
 if(airborne){
  const gravity=up<0?34:22;
  verticalStep=p.vy*dt-.5*gravity*dt*dt;p.vy-=gravity*dt;
 }
 else{
  let vertical=up*(p.y>12?Math.max(speed,25*currentSpeed):speed);
  if(!breachArmed&&p.y>seaLevel-1.6&&up>=0)vertical=(seaLevel-.26-p.y)*5;
  p.vy=approach(p.vy,vertical,acceleration);
  if(breachArmed&&p.y<seaLevel&&p.vy>3&&p.y+p.vy*dt>=seaLevel){
   // Transfer only part of the underwater stroke into the aerial arc.
   const fraction=Math.max(0,Math.min(1,(seaLevel-p.y)/(dt*p.vy)));
   const launch=Math.min(9.4,p.vy*.44);
   move(p,0,0,.52,seaLevel-p.y);
   if(p.y>=seaLevel-.001){
    airborne=true;breachArmed=false;p.vy=launch;
    sprayBurst(p.x,seaLevel,p.z,0,1,0,1+launch*.08,'breach');
    const remaining=dt*(1-fraction);verticalStep=launch*remaining-11*remaining*remaining;p.vy-=22*remaining;
   }
  }
 }
 const flow=typeof currentPush==='function'?currentPush(dt,!!(dx||dy||dz)):null;
 move(p,p.vx*dt+(flow?flow.x:0),p.vz*dt+(flow?flow.z:0),.52,(verticalStep??p.vy*dt)+(flow?flow.y:0));
 if(typeof tickCurrents==='function')tickCurrents(dt);
 if(!airborne&&p.y>=seaLevel)breachArmed=false;
 if(airborne&&p.vy<0&&p.y<=seaLevel){
  sprayBurst(p.x,seaLevel,p.z,0,1,0,Math.min(2.4,1+Math.abs(p.vy)*.10),'breach');
  airborne=false;p.vy*=.32;
 }

 const inPlume=ridePlume(dt);
 if(inPlume&&time>=nextVentSound){nextVentSound=time+1.35;playFoley('vent',p,.11);}
 advanceRace(dt,beforeX,beforeY,beforeZ);
 if(wasOffshore!==(offshore(p.x,p.z)>0)){
  updateHud();
  if(!wasOffshore)announce('Uncharted waters · Press P to send an echo',4);
 }
 if(chapter>=0&&!surging&&!dashing){
  for(const vent of vents){
   if(Math.abs(vent.z-p.z)>vent.r||p.y<-.4||p.y>4.9||ventPulse(vent)<.58)continue;
   if(Math.hypot(p.x-vent.x,p.z-vent.z)<vent.r)move(p,0,0,.52,dt*4.8);
  }
 }
 const yaw=Math.hypot(p.dx,p.dz)>.04?Math.atan2(p.dx,p.dz):swimYaw;
 const delta=Math.atan2(Math.sin(yaw-swimYaw),Math.cos(yaw-swimYaw));
 swimYaw+=delta*(1-Math.exp(-dt*12));
 swimSpeed=approach(swimSpeed,Math.hypot(p.vx,p.vy,p.vz),1-Math.exp(-dt*7));const lastBeat=Math.floor(gait/TAU);
 gait+=dt*(1.6+Math.min(11,swimSpeed)*.63);
 advanceRig(dt,delta);
 updateSurf(dt,beforeY,beforeX,beforeZ);
 if(time>=dashSoundUntil&&swimSpeed>2&&Math.floor(gait/TAU)!==lastBeat)swimStroke();
 for(const f of oceanFinds)if(f.kind==='star'&&near(f,1.18))recoverOceanFind(f);
 for(const seed of seeds){
  if(!seed.taken&&near(seed,1.18)){
   seed.taken=true; health=Math.min(vitality,health+1);pearls++;playHealAnim(1);sparks(seed.x,seed.y,seed.z,'#ffe28a',13);
   tone(525,1050,.28);updateHud();saveCampaign();announce('Glowstar eaten · Health restored');
  }
 }
 for(const enemy of enemies){
  if(enemy.hp||!enemy.death||enemy.death.age>=3&& !near(enemy,34))continue;
  enemy.death.age=Math.min(3,enemy.death.age+dt);
  const floor=bottomAt(enemy.x,enemy.z)+.65;
  enemy.y=Math.max(floor,enemy.y-dt*(.55+enemy.death.age*.35));
 }
 advanceShots(dt);if(depthCharges.length)tickMines(dt);
 for(const enemy of enemies){
  if(!enemy.hp)continue;
  const sx=enemy.x-p.x,sy=enemy.y-p.y,sz=enemy.z-p.z;
  const sq=sx*sx+sy*sy+sz*sz;
  const hunting=enemy.hunt>0;
  if(sq>1089&&!hunting)continue;
  if((enemy.frozen>0||enemy.chill>0)&&frostTick(enemy,dt))continue;
  // Distant roaming is advisory. Retain the full physics tick for attacks (and for a foe hunting Sola down).
  if(sq>324&&!enemy.wind&&!enemy.lunge&&!enemy.escapeTime&&!hunting){
   enemy.idleTime=(enemy.idleTime||0)+dt;
   if(enemy.idleTime<.1)continue;
  }
  const driftDt=Math.min(.12,enemy.idleTime||dt);enemy.idleTime=0;
  // Sea creatures stay in the water: without this a chasing shark followed a leaping Sola up to 15 m into the air.
  if(enemy.y>seaLevel-.5&&!enemy.sentinel)enemy.y=seaLevel-.5;
  const rise=enemy.lastSwim?enemy.y-enemy.lastSwim.y:0;
  const travel=enemy.lastSwim?Math.hypot(enemy.x-enemy.lastSwim.x,enemy.y-enemy.lastSwim.y,enemy.z-enemy.lastSwim.z):0;
  const lastPos=enemy.lastSwim??={};
  lastPos.x=enemy.x;lastPos.y=enemy.y;lastPos.z=enemy.z;
  const turn=1-Math.exp(-dt*(enemy.lunge>0?14:7));
  const yaw=enemy.swimHeading??enemy.angle,delta=enemy.angle-yaw;
  // Ease into a turn, then let the fins level out after the heading settles.
  const turnError=Math.atan2(Math.sin(delta),Math.cos(delta));
  enemy.lean=approach(enemy.lean??0,Math.max(-1,Math.min(1,turnError)),1-Math.exp(-dt*6));
  enemy.swimHeading=yaw+turnError*turn;
  const pitch=travel>.008?Math.asin(Math.max(-.55,Math.min(.55,rise/travel))):0;
  enemy.swimPitch=(enemy.swimPitch??0)+(pitch-(enemy.swimPitch??0))*turn;
  const speed=Math.min(12,travel/Math.max(.001,dt));
  enemy.cadence=(enemy.cadence??0)+(speed-(enemy.cadence??0))*(1-Math.exp(-dt*5));
  enemy.stroke=(enemy.stroke??enemy.homeX)+dt*((enemy.kind==='piranha'?4.8:1.9)+enemy.cadence*(enemy.kind==='monsterfish'?.34:.88));
  const ox=p.x-enemy.x,oy=p.y-enemy.y,oz=p.z-enemy.z,dist=Math.hypot(ox,oy,oz);
  const tactics=predatorTactics[enemy.kind];
  warnPack(enemy,dist,dt);advanceGuard(enemy,dt,dist);
  // driftDt, not dt: far-away foes tick every ~0.1 s and used to count down at a fraction of real time (and by frame rate).
  enemy.flash-=driftDt;enemy.cool=Math.max(0,enemy.cool-driftDt*difficulty().pace);
  if(hunting&&huntSola(enemy,dt,dist,ox,oy,oz))continue;
  if(advanceFoe(enemy,dt,dist,ox,oy,oz))continue;
  if(enemy.escapeTime>0){
   enemy.escapeTime-=dt;enemy.angle=Math.atan2(enemy.escapeX,enemy.escapeZ);
   move(enemy,enemy.escapeX*dt*2,enemy.escapeZ*dt*2,.36,.38*dt);continue;
  }
  if(enemy.role&&wildTurn(enemy,dt,dist,ox,oy,oz))continue;
  if(enemy.wind>0){
   enemy.wind=Math.max(0,enemy.wind-dt);
   if(!enemy.wind){
    enemySound(enemy,true);
    if(enemy.role)fireWild(enemy,dist);
    else if(enemy===enemies[3]&&enemy.pattern==='pulse'){
     waves.push({x:enemy.x,y:enemy.y,z:enemy.z,radius:.4,struck:false});
     enemy.pattern=null;enemy.cool=1.3;
     tone(170,55,.43,.12);
    }else if(mawVolley(enemy)){
     for(const [dx,dy,dz] of shotDirections(enemy)){
      cutterRounds.push({x:enemy.x+dx*2,y:enemy.y+enemy.ay*2,z:enemy.z+dz*2,dx,dy:enemy.ay,dz,t:1.05,maw:true,boss:enemy.boss,maxHp:enemy.maxHp,bd:enemy.boss?bossDamage(enemy):0});
     }
     enemy.volley=false;enemy.cool=1.65;
    }else if(enemy.kind==='octopus'){
     enemy.cool=tactics.recovery;
     sprayBurst(enemy.x,enemy.y,enemy.z,0,1,0,1.05,'impact',false);
     if(dist<3.05*bossReach(enemy)&&clearWater(enemy,p,dist))strikePlayer(enemy,1.08);
    }else if(enemy.kind==='diver'){
     for(const [dx,dy,dz] of shotDirections(enemy))cutterRounds.push({x:enemy.x+dx*.61,y:enemy.y+dy*.61,z:enemy.z+dz*.61,dx,dy,dz,t:1.04,rank:enemy.rank,boss:enemy.boss,maxHp:enemy.maxHp,bd:enemy.boss?bossDamage(enemy):0});
     enemy.cool=enemy.boss&&enemy.hp<enemy.maxHp*.5?.47:.94;
    }else if(eliteLead(enemy)){
     enemy.lunge=.44;enemy.followUp=!enemy.followUp;
     enemy.cool=enemy.followUp?.76:2.05;
    }else if(bossChain(enemy)){
     // Phase 2 of the shark and orca bosses: two lunges in a row, then a long recovery.
     enemy.lunge=.40;enemy.followUp=!enemy.followUp;enemy.cool=enemy.followUp?.8:1.7;
    }else{enemy.volley=true;enemy.lunge=enemy.kind==='monsterfish'?.50:enemy.kind==='barracuda'?.44:.32;enemy.cool=enemy.boss&&enemy.hp<enemy.maxHp*.5?.64:(tactics.recovery??1.17);}
   }
  }
  if(enemy.lunge>0){
   enemy.lunge=Math.max(0,enemy.lunge-dt);
   const v=enemy.role?(enemy.role.range+1)/(enemy.role.action==="bash"?.58:.42):{octopus:7,shark:15,orca:12,diver:13,barracuda:19,piranha:10,monsterfish:14}[enemy.kind]*(enemy.boss&&enemy.hp<enemy.maxHp/2?1.26:1);
   move(enemy,enemy.ax*v*dt,enemy.az*v*dt,.36,enemy.ay*v*dt);
   if(near(enemy,enemy.kind==='monsterfish'?2.55:1.32)&&clearWater(enemy,p,dist)&&strikePlayer(enemy,enemy.role?.action==="bash"?2.9:enemy.boss?1.32:enemy.kind==='piranha'?.38:.82))enemy.lunge=0;
  }else if(!enemy.role&&!enemy.wind&&enemy.flash<=0&&dist<(enemy===enemies[3]&&arenaIntro?13:enemy.boss?12:enemy.alert>0?13:9.1)*(typeof coverSight==='function'?coverSight(enemy):1)&&dist>.1){
   enemy.angle=Math.atan2(ox,oz);
   if(enemy===enemies[3]&&arenaIntro&&!enemy.cool&&enemy.hp<=Math.ceil(enemy.maxHp*.65)&&dist<8.5&&enemy.nextPulse!==false){
    enemy.pattern='pulse';enemy.nextPulse=false;enemy.wind=1.16;
    if(!(typeof enemySfx==='function'&&enemySfx(enemy,'wind')))waterSound(enemy,110,220,.75,.15,true);
   }else if(!enemy.cool&&dist<tactics.range*bossReach(enemy)&&(enemy.kind!=='shark'||oy>1.3||dist<2.4||enemy.y-bottomAt(enemy.x,enemy.z)<.7)){
    if(!reserveStrike(enemy)||!clearWater(enemy,p,dist)){enemy.cool=.38;continue;}
    enemy.ax=ox/dist;enemy.az=oz/dist;enemy.ay=oy/dist;
    if(enemy===enemies[3])enemy.nextPulse=true;
    if(enemy.kind==='piranha'){
     // Other school members keep circling until the first bite has passed.
     for(const mate of enemies)if(mate!==enemy&&mate.hp&&mate.kind==='piranha'&&Math.hypot(mate.x-enemy.x,mate.y-enemy.y,mate.z-enemy.z)<7)
      mate.cool=Math.max(mate.cool,.88);
    }
    enemy.wind=windDuration(enemy);enemySound(enemy,false);
   }else if(enemy.kind==='piranha'||enemy.kind==='barracuda'&&enemy.cool>0){
    circlePrey(enemy,ox,oy,oz,dist,dt);
   }else if(['shark','octopus','diver','orca'].includes(enemy.kind)){
    stalkPrey(enemy,ox,oy,oz,dist,dt);
   }else if(dist>1.55){
    const speed={octopus:2.2,shark:4.2,orca:3.6,diver:3.1,barracuda:4.8,piranha:3.7,monsterfish:3}[enemy.kind];
    move(enemy,ox/dist*speed*dt,oz/dist*speed*dt,.36,oy/dist*speed*dt);
   }
  }else if(enemy.oceanId&&dist>9.1&&dist<32&&!enemy.wind&&!enemy.lunge){
   if(enemy.role&&dist>11&&huntWild(enemy,driftDt))continue;
   const t=time*(enemy.kind==='octopus'?.22:.41)+enemy.homeZ;
   const tx=enemy.homeX+Math.sin(t)*3.4,tz=enemy.homeZ+Math.cos(t)*2.3;
   const ty=Math.max(bottomAt(tx,tz)+1,enemy.homeY+Math.sin(t*.8)*.65);
   const dx=tx-enemy.x,dz=tz-enemy.z,dy=ty-enemy.y;
   const step=Math.min(1,driftDt*1.8/Math.max(.01,Math.hypot(dx,dy,dz)));
   move(enemy,dx*step,dz*step,.36,dy*step);
   enemy.angle=Math.atan2(dx,dz);
  }
 }
 for(const round of cutterRounds){
  const step=Math.min(round.t,dt)*13;
  round.x+=round.dx*step;round.y+=round.dy*step;round.z+=round.dz*step;round.t-=dt;
  if(typeof coverStops==='function'&&coverStops(round)){round.t=0;round.end='kelp';}
  else if(blocked(round.x,round.z,0,round.y)||blocked(round.x-round.dx*step*.5,round.z-round.dz*step*.5,0,round.y-round.dy*step*.5)){round.t=0;round.end='rock';}
  else if(near(round,.73)){
   strikePlayer({x:p.x-round.dx,y:p.y-round.dy,z:p.z-round.dz,rank:round.rank,elite2:round.elite2,boss:round.boss,maxHp:round.maxHp,bd:round.bd},round.maw?1.08:.56);round.t=0;round.end='hit';
  }
 }
 if(typeof csProjStep==='function')csProjStep(cutterRounds,dt,'harpoon');
 cutterRounds=cutterRounds.filter(round=>round.t>0);
 advanceVolleys(dt);
 if(!harbourRace&&!echoFix&&(route==='return'||route.startsWith('mooring/'))&&near(objective,2)){
  const message=route==='return'?'Return point reached':'Mooring reached';
  route='';updateObjective();saveCampaign();announce(message,2.4);
 }
 swimShoals(dt);
 if(escort)followRescue(dt);
 if(choir){advanceChoir(dt);if(mode!=='play'||book.open)return;}
 const interaction=target(), prompt=byId('prompt');
 if(dialog!==interaction){
  dialog=interaction;prompt.classList.toggle('show',!!dialog);
 }
 const sideIndex=dialog.startsWith('annex')?Number(dialog.slice(5)):-1;
 const recordIndex=dialog.startsWith('record')?Number(dialog.slice(6)):-1;
 const dock=dialog.startsWith('city/')?cityContact():null;
 const promptText=dock?'E · '+({keeper:oceanHistory.has(dock.city.id+'paid')?'Harbour run · '+dock.city.name:'Talk to '+dock.site.label,berth:homeHarbour===dock.city.id?'Rest at your mooring':'Set this harbour as your checkpoint',medic:'Visit the reef medic ('+(oceanHistory.has(dock.city.id+'paid')?'free':'1 pearl')+')',cache:'Open pearl locker',event:['Recover capsule','Inspect relay','Free diver'][dock.city.job]}[dock.site.role]):dialog.startsWith('suit/')?'E · Equip salvage rig':dialog.startsWith('relic/')?'E · Investigate signal':dialog.startsWith('wreck/')?'E · '+battleText('Open sunken locker','Versunkenen Spind öffnen'):recordIndex>=0?'E · Read '+records[recordIndex].title:
  sideIndex>=0?(annexProgress[sideIndex].step===0?'E · '+annexes[sideIndex].name:'E · '+annexes[sideIndex].tasks[annexProgress[sideIndex].step-1].label):
  dialog.startsWith('task')?chapters[chapter].tasks[Number(dialog.slice(4))].label+' · E for instructions':
  {mote:mt('E · Free the trapped light','E · Das gefangene Licht befreien'),tutorial:tutorialPrompt(),watch:'E · Play the night bell',recorder:'E · Listen to the recorder',pod:'E · Answer the pod',signalConvoy:escort?.waiting?'E · Signal Follow':'E · Signal Hold',supply:'E · Open supply crate',dolphin:'E · Call Sill the dolphin',turtle:'E · Ask for a shell charm',shrimp:'E · Talk to Nera',crab:'E · Talk to Ollo · Get the Breaker rig',refuge:checkpoint&&vitality-ranks.hull-(level()-1)===baseVitality&&pearls>=3?'E · Equip Reef Charm (3 pearls)':'E · Rest at the refuge',
   sluice:'E · Open the sluice',rescue:'E · Free the civilians',briefing:'E · Briefing / Rest / Upgrade',seal:'E · Operate the sector airlock'}[dialog]||'';
 const cue=promptText||divePrompt()||expeditionPrompt();
 if(originalUi.get(prompt)!==cue){uiText(prompt,cue);prompt.classList.toggle("show",!!cue)}
 updateObjective();
 const deltaY=objective.y-p.y,dist=Math.round(Math.hypot(objective.x-p.x,deltaY,objective.z-p.z)*metersPerUnit);
 const dxGoal=objective.x-p.x,dzGoal=objective.z-p.z;
 const heading=bearing(dxGoal,dzGoal);
 const rescueText=chapter>=0&&progress[chapter].briefed&&!progress[chapter].rescued&&!escort?' · Rescue beacon active':'';
 let winding;
 for(const foe of enemies){
  if(foe.hp&&foe.wind>0&&near(foe,13)&&(!winding||foe.wind<winding.wind))winding=foe;
 }
 const threatLine=byId('threatLine');
 if(threatLine.hidden===!!winding)threatLine.hidden=!winding;
 if(winding){
  const plan=winding.role??predatorTactics[winding.kind];
  const action=eliteLead(winding)?battleText(winding.followUp?'Return strike':'Double strike',winding.followUp?'Rückangriff':'Doppelschlag'):winding.pattern==='pulse'?'Pressure pulse':winding.kind==='monsterfish'&&winding.hp<=winding.maxHp*.5&&winding.volley!==false?'Maw volley':plan.action;
  const tactic=winding.pattern==='pulse'?'Interrupt or dodge':plan.hint;
  const cue=(winding.atk?.name??winding.role?.name??action)+' · '+bearing(winding.x-p.x,winding.z-p.z)+' · '+(winding.atk?.hint??tactic);
  if(originalUi.get(threatLine)!==cue)uiText(threatLine,cue);
 }
 const nav=objective.freeSwim?(tutorialActive?'':rescueText.trim().replace(/^· /,'')||'The ledger is public'):(harbourRace?Math.max(0,harbourRace.limit-harbourRace.elapsed).toFixed(1)+' s · ':'')+dist+' m '+heading+(Math.abs(deltaY)>2?' · '+(deltaY>0?'↑ ':'↓ ')+Math.round(Math.abs(deltaY)*metersPerUnit)+' m':'')+rescueText;
 if(originalUi.get(byId('direction'))!==nav)uiText(byId('direction'),nav);
 for(const dot of particles){dot.x+=dot.dx*dt;dot.z+=dot.dz*dt;dot.y+=dot.dy*dt;dot.dy-=9*dt;dot.t-=dt;}
 particles=particles.filter(dot=>dot.t>0);
 const follow=1-Math.exp(-9*dt);
 const look=lock?Math.atan2(lock.x-p.x,lock.z-p.z):manualYaw;
 const tilt=lock?Math.max(-.32,Math.min(.32,(p.y-lock.y)*.046)):preferences.motion?0:-.23*Math.tanh(p.vy*.09);
 viewYaw+=Math.atan2(Math.sin(look-viewYaw),Math.cos(look-viewYaw))*follow;
 if(Math.abs(viewYaw)>Math.PI)viewYaw-=Math.sign(viewYaw)*TAU;
 const waterGap=seaLevel-p.y;
 const desired=.34+manualPitch+tilt+(preferences.motion?0:.036*Math.tanh((rig.speed-Math.hypot(p.vx,p.vz))*.24));
 const mawFight=chapter===4&&bossFor(chapters[4])?.hp&&near(bossFor(chapters[4]),15);
 // Dashes pull the camera back a little so speed reads; the opening sweep adds its own offset.
 cameraArm=approach(cameraArm,(mawFight?15:9.0)+(preferences.motion?0:(boost>0?1.1:0)+(dodge>0?.45:0)),follow);const radius=cameraArm;
 const sweep=advanceCinema(dt,!!(dx||dy||dz||fireSource));
 const arm=typeof tnArm==='function'?tnArm(radius+sweep*15,viewYaw,viewPitch,dt):radius+sweep*15;
 const shake=preferences.motion?0:Math.sin(time*94)*impact*.28;
 viewPitch=approach(viewPitch,desired,1-Math.exp(-dt*4));
 cinema.yaw=sweep*1.1*cinema.dir;cinema.pitch=sweep*.34;cinema.applied=sweep>0;
 if(cinema.applied){viewYaw+=cinema.yaw;viewPitch+=cinema.pitch;}
 // Track the waterline without changing the camera radius. Keep the
 // camera submerged through the climb, then ease over the crest on breach.
 const surfacing=Math.max(0,Math.min(1,(1.5-waterGap)/1.35));
 const surfaceCap=Math.max(.16,waterGap-.85)+3.52*surfacing*surfacing*(3-2*surfacing);
 const lift=Math.min(arm*Math.sin(viewPitch),surfaceCap);
 const reach=Math.sqrt(Math.max(1,arm*arm-lift*lift));
 cam.x=p.x-reach*Math.sin(viewYaw)+shake;
 const wasAbove=cam.y>=seaLevel;
 cam.y=p.y+lift+shake*.32;
 if(wasAbove!==(cam.y>=seaLevel)&&Math.abs(cam.y-seaLevel)<4)surf.wet=.62;
 cam.z=p.z-reach*Math.cos(viewYaw);
 // Keep the orbit above the terrain when looking up out of a trench.
 if(!choir&&cam.y<45){
  const grade=bottomAt(cam.x,cam.z);
  if(grade>cam.y-.6){
   let k=1;
   while(k>.16&&bottomAt(p.x+(cam.x-p.x)*k,p.z+(cam.z-p.z)*k)>p.y+lift*k-.45)k*=.78;
   cam.x=p.x+(cam.x-p.x)*k;cam.z=p.z+(cam.z-p.z)*k;cam.y=p.y+lift*k;
  }
 }
 swimMote(dt,inPlume);advanceVoyage(dt);
 const wakeSpeed=Math.hypot(p.vx,p.vy,p.vz);
 const leavesWake=(directed||sprinting)&&p.y<seaLevel-1.8&&wakeSpeed>1;
 if(leavesWake&&!wakeActive){wakeChain++;trail=0;}
 wakeActive=leavesWake;
 if(leavesWake&&(trail-=dt)<=0){
  const dx=p.vx/wakeSpeed,dy=p.vy/wakeSpeed,dz=p.vz/wakeSpeed;
  const x=p.x-dx*1.35,y=p.y-dy*1.35,z=p.z-dz*1.35,phase=time*23;
  swimWake.push({x,y,z,dx,dz,age:0,chain:wakeChain,phase});
  shedBubbles(waterFrame(x,y,z,dx,dy,dz),phase,1.1,surging?6:5);
  trail=.035;
 }
}
