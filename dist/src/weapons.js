'use strict';
// Tide shot reach in game units (5 m each): 30 units is the 150 m main attack range; a charged shot flies 36 (180 m).
// Bolts are fast (60 and 66 units/s) so the flight time stays under 0.6 s at full range. Damage has no falloff.
const shotReach={normal:30,charged:36},shotSpeed={normal:60,charged:66};
function shotRange(heavy=false){return heavy?shotReach.charged:shotReach.normal}
function waterShot(requestCharge=false){
 if(attackCooldown>0||dodge)return;
 const heavy=!!suitTrait('charge')&&requestCharge&&stamina>=chargedCost;
 if(!spend((heavy?chargedCost:suits[suit].cost)*suitTrait('staminaCost'))){if(typeof csDry==='function')csDry(suit,heavy);return;}
 attack=.34;attackCooldown=heavy?suitTrait('heavyCooldown'):suitTrait('cooldown');
 if(!(typeof csFire==='function'&&csFire(suit,heavy)))suitSound(suit,heavy);
 if(suit!=='tide'){if(typeof markCombat==='function')markCombat();suitShot(suit,heavy);return;}
 if(suit==='tide'){
  const origin={x:p.x,y:p.y,z:p.z};
  // With the mouse captured the bolt follows the camera; otherwise it follows Sola's heading.
  const base=pointerLocked()&&!lock?lookDirection():{dx:p.dx,dy:p.dy,dz:p.dz},reach=shotRange(heavy);
  let aim=base,best=.72;
  if(pointerLocked()&&!lock){p.dx=base.dx;p.dy=base.dy;p.dz=base.dz;}
  for(const enemy of (lock?.hp?[lock]:enemies)){
   const x=enemy.x-origin.x,y=enemy.y-origin.y,z=enemy.z-origin.z,dist=Math.hypot(x,y,z);
   if(!enemy.hp||dist<.1||dist>reach||concealed(enemy))continue;
   const dot=(x*base.dx+y*base.dy+z*base.dz)/dist,cone=.72+.2*dist/reach;
   if((dot>Math.max(best,cone)||lock===enemy)&&clearWater(origin,enemy,dist)){best=dot;aim={dx:x/dist,dy:y/dist,dz:z/dist};}
  }
  sprayBurst(p.x+aim.dx*.9,p.y+aim.dy*.9,p.z+aim.dz*.9,aim.dx,aim.dy,aim.dz,heavy?1:.56,'impact',false);
  markCombat();
  const speed=heavy?shotSpeed.charged:shotSpeed.normal;
  shots.push({...origin,...aim,phase:Math.random()*TAU,t:reach/speed,speed,heavy,travel:0,reach});
  if(typeof csProj==='function')csProj('tide',shots.at(-1));
  if(typeof shotFx!=='undefined')shotFx.fire('tide',heavy,aim);
  return;
 }
}
function advanceShots(dt){
 advanceSuitEffects(dt);
 for(const sample of swimWake)sample.age+=dt;
 swimWake=swimWake.filter(sample=>sample.age<.56);
 for(const drop of airBubbles)drop.age+=dt;
 airBubbles=airBubbles.filter(drop=>drop.age<drop.life);
 for(const f of splashes)f.age+=dt;
 splashes=splashes.filter(f=>f.age<f.life);
 for(const shot of shots){
  const step=Math.min(shot.t,dt)*shot.speed,startX=shot.x,startY=shot.y,startZ=shot.z;
  shot.x+=shot.dx*step;shot.y+=shot.dy*step;shot.z+=shot.dz*step;shot.t-=dt;shot.travel=(shot.travel||0)+step;
  if(blocked(shot.x,shot.z,0,shot.y)||!clearWater({x:startX,y:startY,z:startZ},shot,step*3)){
   sprayBurst(startX,startY,startZ,-shot.dx,-shot.dy,-shot.dz,shot.heavy?1.55:.91,'impact');shot.t=0;shot.end='rock';continue;
  }
  if(strikeAmbient(startX,startY,startZ,shot.x,shot.y,shot.z,shot.heavy?.9:.5)&&!shot.heavy){shot.t=0;shot.end='ambient';continue;}
  for(const enemy of enemies){
   if(!enemy.hp||enemy.flash>0)continue;
   const along=Math.min(step,Math.max(0,(enemy.x-startX)*shot.dx+(enemy.y-startY)*shot.dy+(enemy.z-startZ)*shot.dz));
   if(Math.hypot(enemy.x-startX-shot.dx*along,enemy.y-startY-shot.dy*along,enemy.z-startZ-shot.dz*along)>(enemy.hitR??(enemy.kind==='monsterfish'?2.0:enemy.guardian?1.9:shot.heavy?1.17:.86))+.5*Math.min(1,(shot.travel||0)/(shot.reach||30)))continue;
   if(!clearWater(shot,enemy,Math.hypot(enemy.x-shot.x,enemy.y-shot.y,enemy.z-shot.z)*2))continue;
   sprayBurst(shot.x,shot.y,shot.z,-shot.dx,-shot.dy,-shot.dz,shot.heavy?1.75:1.03,'impact');
   if(typeof shotFx!=='undefined')shotFx.impact('tide',shot.x,shot.y,shot.z,shot.dx,shot.dy,shot.dz,shot.heavy?1.5:1);
   shot.t=0;shot.end='enemy';hit(enemy,shot.heavy?3:1,shot.dx*(shot.heavy?1.9:1),shot.dz*(shot.heavy?1.9:1),shot.dy*(shot.heavy?1.9:1));break;
  }
 }
 if(typeof csProjStep==='function')csProjStep(shots,dt);
 shots=shots.filter(shot=>shot.t>0);
}
function near(item,distance){const x=item.x-p.x,y=(item.y??1.55)-p.y,z=item.z-p.z;return x*x+y*y+z*z<distance*distance;}
