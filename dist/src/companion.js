'use strict';
// Local steering, not a second world pathfinder. Test the short travel corridor
// at scan cadence. Cache an escape direction until the obstruction is passed.
function moteWaypoint(goal){
 const distance=moteDist(goal,buddy);
 if(distance<.08)return goal;
 const nx=(goal.x-buddy.x)/distance,ny=(goal.y-buddy.y)/distance,nz=(goal.z-buddy.z)/distance;
 const free=(x,y,z)=>y<seaLevel-.14&&!blocked(x,z,.13,y);
 const along=(x,y,z,r)=>({x:buddy.x+x*r,y:buddy.y+y*r,z:buddy.z+z*r});
 const clear=(x,y,z,length)=>{
  for(let i=1,n=Math.ceil(length/.32);i<=n;i++){
   const k=i*length/n;
   if(!free(buddy.x+x*k,buddy.y+y*k,buddy.z+z*k))return false;
  }
  return true;
 };
 if(clear(nx,ny,nz,Math.min(distance,2.4))){mote.divert=null;return goal}
 let best=Infinity,choice=null;
 const flat=Math.hypot(nx,nz),lx=flat?nz/flat:1,lz=flat?-nx/flat:0;
 for(const [side,rise] of [[0,1],[1,0],[-1,0],[0,-1],[1,1],[-1,1]]){
  const len=Math.hypot(side,rise),x=lx*side/len,y=rise/len,z=lz*side/len;
  if(!clear(x,y,z,1.56))continue;
  const point=along(x,y,z,1.56);
  const penalty=free(point.x+nx,point.y+ny,point.z+nz)?0:3;
  const score=moteDist(point,goal)+penalty+(mote.divert?.side===side&&mote.divert.rise===rise?-1:0);
  if(score<best){best=score;choice=point;mote.nextBias={side,rise}}
 }
 mote.divert=mote.nextBias;
 return choice||goal;
}
function glideMote(aim,dt,speed){
 if((mote.steer-=dt)<=0||mote.pathTarget!==mote.target){
  mote.steer=.145;mote.pathTarget=mote.target;
  const waypoint=moteWaypoint(aim);
  mote.waypoint=waypoint===aim?null:waypoint;
 }
 const to=mote.waypoint||aim;
 const dx=to.x-buddy.x,dy=to.y-buddy.y,dz=to.z-buddy.z;
 const distance=Math.max(.001,Math.hypot(dx,dy,dz)),factor=Math.min(speed/distance,7);
 const blend=1-Math.exp(-dt*(mote.waypoint?19:12));
 // The retrieve arc is normal to the approach and dies out at both ends.
 const arc=mote.target&&!mote.waypoint?Math.min(.26,distance*.06)*Math.sin(Math.min(1,mote.legAge*1.9)*Math.PI)*mote.side:0;
 mote.vx=approach(mote.vx,(dx+dz*arc)*factor,blend);
 mote.vz=approach(mote.vz,(dz-dx*arc)*factor,blend);
 mote.vy=approach(mote.vy,dy*factor,blend);
 const before={...buddy};
 const steps=Math.max(1,Math.ceil(dt*Math.hypot(mote.vx,mote.vy,mote.vz)/.2));
 for(let j=0;j<steps;j++){
  const h=dt/steps;
  move(buddy,mote.vx*h,mote.vz*h,.13,mote.vy*h);
 }
 buddy.y=Math.min(seaLevel-.26,buddy.y);
 mote.stuck=speed>2&&moteDist(before,buddy)<dt*.28?mote.stuck+dt:0;
 // Recover from a teleport, a sealed compartment or an invalid checkpoint.
 if(mote.stuck>1.3||moteDist(p,buddy)>Math.max(46,moteRange()+12)){
  if(mote.target){mote.avoid=mote.target;mote.retry=3}
  Object.assign(buddy,{x:p.x,y:Math.min(p.y,seaLevel-.45),z:p.z});
  mote.vx=mote.vy=mote.vz=mote.stuck=mote.steer=0;
  mote.scan=0;mote.waypoint=null;mote.target=null;mote.regroup=1;
 }
}
function moteDisrupt(enemy){
 if(!moteHere()||!training.pulse||training.recharge>0||!enemy.hp||enemy.boss||enemy===enemies[3]||enemy.wind<=0||
    moteDist(buddy,enemy)>6+training.pulse*2||!clearWater(buddy,enemy,moteDist(buddy,enemy)))return false;
 enemy.wind=0;enemy.cool=1.1+.25*training.pulse;
 training.recharge=[0,24,16,10][training.pulse];
 if(training.focus===3)hit(enemy,1,0,0);
 mote.shock=.5;mote.flash=1.7;mote.receipt=mt('Pulse · Attack interrupted','Impuls · Angriff gestoppt');
 tone(1160,370,.23,.05);sparks(enemy.x,enemy.y,enemy.z,'#8de6ed',7);
 return true;
}
function drawMoteGear(at,accent){
 const gold='#d3a665',nearView=moteDist(buddy,cam)<23;
 if(nearView){
  for(const s of [-1,1]){
   for(let j=0;j<training.fins;j++){
    const slot=-.03-j*.08;
    const fin=(a,b,c)=>at(...moteLocalPose(a,b,c,1,mote.beat));
    branch(fin(s*.235,.01,slot),fin(s*(.48-.028*j),-.105,slot-.16),.017,.006,j===0?gold:accent,5,j===0?surface.metal:surface.light);
   }
   if(training.guard){
    mesh(...at(s*.257,.04,-.032),.041,.098,.12,['#356879','#122c41'],mote.yaw,7,surface.metal);
    for(let i=0;i<training.guard;i++)mesh(...at(s*.299,.09-.042*i,-.028),.015,.013,.064,[training.cool?gold:accent],mote.yaw,5,surface.light);
   }
   if(training.pulse)branch(at(s*.12,.16,-.11),at(s*(.16+.027*training.pulse),.34,-.32),.036,.008,training.recharge?gold:'#a9fbf5',6,surface.light);
  }
  for(let i=0;i<training.lamp;i++){
   const t=.42+i*.14;
   const band=(a)=>at(...moteLocalPose(.048*Math.sin(a),.14+.41*Math.sin(t*1.94)+.048*Math.cos(a),.15+t*.31,5,mote.beat));
   for(let k=0;k<6;k++)branch(band(k*TAU/6),band((k+1)*TAU/6),.009,.009,gold,4,surface.metal);
  }
 }
 if(mote.shock>0)drawPressureRing(buddy.x,buddy.y,buddy.z,.5+(1-mote.shock*2)*4,false,waterColor('#72ecff',mote.shock));
 const goal=mote.target;
 if(goal&&moteDist(p,goal)<35&&attends(goal.x,goal.y,goal.z,1,44)){
  const r=.49+(preferences.motion?0:.058*Math.sin(time*4));
  drawPressureRing(goal.x,goal.y-.22,goal.z,r,false,goal.amount?'#ffcd796d':'#99fddc77');
 }
}
