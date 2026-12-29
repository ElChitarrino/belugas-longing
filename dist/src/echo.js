'use strict';
// =============================================================================
//  ECHO PING (P): outgoing sonar wave, staggered reveal, glints, and the 10 second highlight window.
//
//  world.js pingOcean() calls echoPing.start(pulse); advanceEcho() calls echoPing.update(dt) every game tick, so the
//  window only runs while the game itself runs (not in pause, the book, or menus) and a new ping restarts it.
//  actors.js drawPlayer() calls drawEcho() next to drawShield(). presentation.js asks echoPing.labels() for the
//  name tags. hud.js markEcho() asks echoPing.left() for its marker lifetime and registers the marker ids with
//  echoPing.track() so they are cleared together with everything else.
//
//  What a ping highlights: HUD beacons (markers, hud.js), name tags, and the 3D wave, glints and rings in this
//  file. All three die at echoTuning.highlight seconds. What it deliberately leaves: lastSweep (the journal's
//  "Last sonar sweep" list, saved nowhere, replaced by the next ping) and echoFix (a journal waypoint the player
//  pinned on purpose).
//  No shader work: everything is built from the renderer's polygon / branch helpers and shield.js orientedRing.
// =============================================================================
const echoTuning={
 highlight:10,   // seconds a ping keeps its targets highlighted (game time, from the moment of the ping)
 fade:2,         // the last seconds fade out (and blink gently unless motion is reduced)
 speed:32,       // wave speed in units per second: the same speed world.js uses to decide when a target answers
 maxTargets:12,  // 3D glints drawn at once (nearest first); the HUD has its own marker limit
 glintEvery:2.2, // a returning glint repeats this often on each target (full motion only)
 jump:30         // the player moving this far in one tick means a respawn or teleport: drop the highlight
};
const echoPing={
 on:false,age:0,origin:null,range:0,targets:[],ids:new Set(),last:null,
 // Begin a ping. `pulse` is the world.js pulse record ({x,y,z,range,echoes}).
 start(pl){
  this.clear();
  if(!pl)return;
  this.on=true;this.age=0;this.origin={x:pl.x,y:pl.y,z:pl.z};this.range=pl.range;this.last={x:pl.x,y:pl.y,z:pl.z};
  this.targets=(pl.echoes||[]).map((e,i)=>({e,distance:e.distance,seed:i*1.7+e.distance,at:null,revealed:false,age:0})).slice(0,64);
  this.sound();
 },
 // Drop all highlight state, including the HUD markers the last ping made.
 clear(){
  for(const id of this.ids)if(typeof removeMarker==='function')removeMarker(id);
  this.ids.clear();this.on=false;this.age=0;this.targets=[];this.origin=null;this.last=null;
 },
 reset(){this.clear();},
 active(){return this.on&&this.age<echoTuning.highlight;},
 left(){return this.on?Math.max(0,echoTuning.highlight-this.age):echoTuning.highlight;},
 // Fade factor 0..1 for the whole highlight (1 until the last echoTuning.fade seconds).
 level(){
  if(!this.active())return 0;
  const l=this.left();
  return l>=echoTuning.fade?1:Math.max(0,l/echoTuning.fade);
 },
 track(id){if(id!==undefined&&id!==null)this.ids.add(id);},
 update(dt){
  if(!this.on)return;
  // A respawn or teleport moves the player far from where the ping went out.
  if(typeof p!=='undefined'&&this.last){
   if(Math.hypot(p.x-this.last.x,p.y-this.last.y,p.z-this.last.z)>echoTuning.jump){this.clear();return;}
   this.last.x=p.x;this.last.y=p.y;this.last.z=p.z;
  }
  this.age+=dt;
  if(this.age>=echoTuning.highlight){this.clear();return;}
  for(const t of this.targets){
   if(t.revealed){t.age+=dt;continue;}
   if(this.age*echoTuning.speed>=t.distance){t.revealed=true;t.age=this.age-t.distance/echoTuning.speed;}
  }
 },
 // Kind (colour) of a target.
 kindOf(t){
  const e=t.e,item=e.item||{};
  let kind=typeof echoMarkerKind==='function'?echoMarkerKind(e):'';
  if(!kind)kind=item.hp!==undefined?'danger':'structure';
  return kind;
 },
 // Live position of a target (enemies move, everything else uses the fix taken at the ping).
 pos(t){
  const e=t.e,item=e.item;
  if(item&&item.hp!==undefined&&Number.isFinite(item.x))return item;
  return e.fix||item;
 },
 live(t){return t.revealed&&(typeof activeEcho!=='function'||activeEcho(t.e));},
 // Revealed, still-answering targets, nearest first, at most `limit`.
 shown(limit){
  const out=[];
  for(const t of this.targets){if(this.live(t)){out.push(t);if(out.length>=limit)break;}}
  return out;
 },
 // The bell leaves with the wave and the whale answers a moment later (the second one has its own lead-in silence).
 sound(){
  if(typeof playFoley!=='function'||typeof p==='undefined')return;
  playFoley('sola.echo.bell',p,.95,60);
  playFoley('sola.echo.whale',p,.9,60);
 },
 // Name tags for the nearest targets, in the HUD pass (presentation.js).
 labels(){
  if(!this.active()||typeof label!=='function'||typeof ctx==='undefined')return;
  const a=this.level();if(a<=.02)return;
  const save=ctx.globalAlpha;ctx.globalAlpha=save*a;
  for(const t of this.shown(5)){const at=this.pos(t);label(at.x,at.y+.85,at.z,String(t.e.name||'').toUpperCase());}
  ctx.globalAlpha=save;
 }
};
function echoReset(){echoPing.reset();}
// The colour a kind of target glints in (matches the HUD beacons in hud.js).
const echoKindColor={loot:'#ffd35c',objective:'#6fe8ff',danger:'#ff7d6e',structure:'#e8fbff'};

// ---- drawing -------------------------------------------------------------------------------------------------------------------
function echoStar(x,y,z,len,color,mat){
 // Three crossing tapered spikes read as a glint from every side.
 const w=len*.09;
 branch([x-len,y,z],[x+len,y,z],w,w,color,4,mat);
 branch([x,y-len,z],[x,y+len,z],w,w,color,4,mat);
 branch([x,y,z-len],[x,y,z+len],w,w,color,4,mat);
}
function drawEcho(){
 if(typeof mode==='undefined'||mode!=='play'||!echoPing.active()||typeof polygon!=='function'||typeof orientedRing!=='function')return;
 const E=echoPing,T=echoTuning,calm=!!preferences.motion,hi=!!preferences.contrast,fast=preferences.quality==='fast',o=E.origin,age=E.age,light=surface.light;
 const level=E.level(),blink=!calm&&E.left()<T.fade?.78+.22*Math.sin(time*16):1;
 const fadeAll=level*blink;
 // 1. Sola's melon pulse: a soft glow and ring just in front of her forehead for the first moment.
 if(age<.8){
  const u=age/.8,dir=[p.dx,p.dy,p.dz],len=Math.hypot(dir[0],dir[1],dir[2])||1;
  const c=[p.x+dir[0]/len*.95,p.y+dir[1]/len*.95+.2,p.z+dir[2]/len*.95];
  const [ru,rv]=perpendicular(dir[0],dir[1],dir[2]);
  const k=Math.sin(Math.PI*Math.min(1,u*1.25))*(1-u*.4);
  orientedRing(c,ru,rv,.28*k+.05,.28*k+.05,hexAlpha('#e6fbff',.5*(1-u)),fast?8:12);
  if(!calm)for(let i=0;i<(fast?1:2);i++){
   const v=Math.max(0,u-i*.18);
   orientedRing(c,ru,rv,.2+1.1*v,.04,hexAlpha('#bff4ff',.6*(1-v)),fast?12:18);
  }
 }
 // 2. The outgoing wave: thin shells at the speed the targets answer at.
 const r=age*T.speed;
 if(calm){
  // Reduced motion: no expanding spectacle, one soft ring around Sola that simply fades.
  if(age<.7)orientedRing([p.x,p.y,p.z],[1,0,0],[0,0,1],1.5,.05,hexAlpha('#d8f8ff',.45*(1-age/.7)),16);
 }else if(r<E.range+2&&age<4){
  const fade=Math.max(0,1-r/(E.range+2)),width=.04+r*.005,segs=fast?18:Math.max(24,Math.min(44,Math.round(20+r*.6)));
  const col=hexAlpha('#d8f8ff',Math.min(1,age*8)*(.16+.5*fade**.8));
  const set=fast?[[[1,0,0],[0,0,1]],[[1,0,0],[0,1,0]],[[0,0,1],[0,1,0]]]:
   [[[1,0,0],[0,0,1]],[[1,0,0],[0,1,0]],[[0,0,1],[0,1,0]],[[.7071,.7071,0],[0,0,1]],[[0,.7071,.7071],[1,0,0]]];
  for(const [u,v] of set)orientedRing([o.x,o.y,o.z],u,v,r,width,col,segs);
  if(!fast&&r>2){
   const tail=hexAlpha('#7fe3ff',.22*fade**.8);
   orientedRing([o.x,o.y,o.z],[1,0,0],[0,0,1],r-1.4,width*.8,tail,segs);
  }
 }
 // 3. Targets: a ripple where the wave arrives, then glints that return while the highlight lasts.
 if(fadeAll<=.01)return;
 const list=E.shown(T.maxTargets);
 for(let i=0;i<list.length;i++){
  const t=list[i],at=E.pos(t);
  if(!attends(at.x,at.y,at.z,3,140))continue;
  const kind=E.kindOf(t),base=echoKindColor[kind]||'#e8fbff';
  const dist=Math.hypot(at.x-cam.x,at.y-cam.y,at.z-cam.z);
  const size=Math.max(.32,Math.min(1.7,.3+dist*.012));
  // Arrival ripple.
  if(t.age<.8&&!calm){
   const u=t.age/.8,rr=.3+(fast?1.4:2.2)*u;
   orientedRing([at.x,at.y,at.z],[1,0,0],[0,0,1],rr,.06+.05*u,hexAlpha(base,.7*(1-u)*fadeAll),fast?10:14);
   if(!fast)orientedRing([at.x,at.y,at.z],[1,0,0],[0,1,0],rr*.8,.05,hexAlpha('#ffffff',.45*(1-u)*fadeAll),12);
  }
  // Returning glint: a flash on arrival, then a soft return every glintEvery seconds. Steady when motion is reduced.
  let flash=.55;
  if(!calm){
   const since=t.age%T.glintEvery;
   flash=.35+.65*Math.exp(-since*3.6)+(t.age<.35?.4:0);
  }
  const a=Math.min(1,flash)*fadeAll;
  echoStar(at.x,at.y,at.z,size*(.55+.45*Math.min(1,flash)),hexAlpha(base,Math.min(1,(hi?.6:.35)+.6*a)),light);
  if(!fast&&i<6)echoStar(at.x,at.y,at.z,size*.28,hexAlpha('#ffffff',.9*a),light);
  // A slow halo so each target is easy to find again.
  if(!fast&&i<6)orientedRing([at.x,at.y,at.z],[1,0,0],[0,0,1],size*(1.1+(calm?0:.12*Math.sin(time*3+t.seed))),.05,hexAlpha(base,(hi?.75:.4)*fadeAll),12);
 }
}
