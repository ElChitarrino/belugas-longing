'use strict';
// Blood and ichor (v109). Soft, dissipating clouds rather than gore: dark red puffs that bloom and fade in
// the water, a thin wisp trailing from wounded foes, a big plume when one falls, and a spray when Sola is
// hurt. Octopuses and squid bleed blue. `preferences.blood` turns it off; reduced motion halves it.
let bloodPuffs=[],combatHurtAt=-9;
const bloodCap=150;
function bloodLevel(){return preferences.blood===false?0:preferences.motion?.45:1}
function resetGore(){bloodPuffs=[]}
function bloodTint(kind){
 return kind==='octopus'?['#2f4aa0','#4a6fd0','#1d2f78']:['#7d0f1c','#a8192b','#5c0a16'];
}
function bleed(x,y,z,n,dx=0,dy=0,dz=0,opts={}){
 const level=bloodLevel();
 if(!level)return 0;
 const count=Math.max(1,Math.round(n*level)),tint=opts.tint??bloodTint(),big=opts.big?1.6:1;
 let made=0;
 for(let i=0;i<count;i++){
  if(bloodPuffs.length>=bloodCap)bloodPuffs.shift();
  const a=Math.random()*TAU,s=(.25+Math.random()*.9)*big;
  bloodPuffs.push({x:x+(Math.random()-.5)*.25,y:y+(Math.random()-.5)*.2,z:z+(Math.random()-.5)*.25,
   vx:dx*.5+Math.cos(a)*s,vy:dy*.5+.15+Math.random()*.5,vz:dz*.5+Math.sin(a)*s,
   age:0,life:(opts.life??1.5)*(.7+Math.random()*.7),r0:(opts.r??.14)*(.7+Math.random()*.6),grow:(opts.grow??2.6),color:tint[i%tint.length]});
  made++;
 }
 return made;
}
// A hit on an enemy: a burst along the blow, much larger when it lands the kill.
function bleedHit(enemy,damage,dx,dz,dy=0){
 if(!bloodLevel()||!enemy)return;
 const tint=bloodTint(enemy.kind),killed=!enemy.hp,h=Math.hypot(dx,dz,dy)||1;
 const n=killed?26:Math.max(4,Math.min(12,3+Math.round(damage*2)));
 bleed(enemy.x,enemy.y+.05,enemy.z,n,dx/h*2,dy/h*2,dz/h*2,{tint,big:killed,r:killed?.24:.15,life:killed?2.6:1.5,grow:killed?3.4:2.6});
}
// Sola is hurt: a small spray at her flank and a stronger one on a heavy hit.
function bleedSelf(amount){
 if(!bloodLevel()||time-combatHurtAt>.8||amount<=0)return;
 bleed(p.x,p.y+.15,p.z,6+Math.min(10,amount*3),-p.dx*1.5,0,-p.dz*1.5,{r:.12,life:1.7});
}
// A wounded foe leaves a thin wisp behind while it is below half health.
function advanceGore(dt){
 if(!bloodLevel())return;
 for(const e of enemies){
  if(!e.hp||!e.maxHp||e.hp>=e.maxHp*.5||!near(e,26))continue;
  e.bleedT=(e.bleedT??Math.random()*.2)-dt;
  if(e.bleedT>0)continue;
  e.bleedT=.2+Math.random()*.15+(e.hp<e.maxHp*.25?0:.12);
  bleed(e.x,e.y+.05,e.z,1,0,0,0,{tint:bloodTint(e.kind),r:.1,life:1.9,grow:2.2});
 }
 if(!bloodPuffs.length)return;
 for(const b of bloodPuffs){
  b.age+=dt;
  const drag=Math.exp(-dt*2.4);
  b.vx*=drag;b.vy*=drag;b.vz*=drag;
  b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
 }
 bloodPuffs=bloodPuffs.filter(b=>b.age<b.life&&b.y<seaLevel-.2);
}
// A camera-facing soft disc (the same trick as the ink clouds): works in the WebGL and 2D paths.
function softBlob(cx,cy,cz,r,color,sides=9){
 const pts=[];
 for(let k=0;k<sides;k++){
  const v=k*TAU/sides,w=r*(.95+.08*Math.sin(3*v+cx*7));
  const side=Math.cos(v)*w,up=Math.sin(v)*w*.88;
  pts.push([cx+side*yawCos+up*yawSin*pitchSin,cy+up*pitchCos,cz-side*yawSin+up*yawCos*pitchSin]);
 }
 polygon(pts,color);
}
function drawGore(){
 for(const b of bloodPuffs){
  if(!attends(b.x,b.y,b.z,1,drawDistance))continue;
  const k=b.age/b.life,fade=Math.pow(1-k,1.3),r=b.r0*(1+b.grow*Math.sqrt(k));
  softBlob(b.x,b.y,b.z,r,waterColor(b.color,.62*fade));
  if(r>.3)softBlob(b.x+r*.18,b.y+r*.1,b.z,r*.58,waterColor(b.color,.42*fade),7);
 }
}
