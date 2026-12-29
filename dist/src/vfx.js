'use strict';
// Hero particle effects, built only from the game's own helpers (lxSprite glow discs, branch tubes, fxRing, lxAdd lights).
// No external runtime: a vendored Effekseer WebGL runtime was tried on 2026-12-27 and removed again the same day because no
// effect file could be authored without its GUI editor (see docs/tools/effekseer.md).
// Settings: preferences.effects (default on, "Visual effects" checkbox); ?vfx=0 forces it off.
// Positions passed to play() are plain game world units (1 unit = 5 m). Effect size is opts.scale.
const vfx=(()=>{
 const win=typeof window!=='undefined'?window:null;
 const api={stats:{proc:0,procDropped:0}};

 // Debug: demo('zap') plays any named effect six units ahead of the player.
 api.demo=function(name){
  if(name===undefined)return false;
  const a=typeof swimYaw==='number'?swimYaw:0,d=6,x=p.x+Math.sin(a)*d,z=p.z+Math.cos(a)*d;
  return !!api.play(name,x,p.y,z,name==='volt'?{to:{x:p.x,y:p.y,z:p.z}}:undefined);
 };
 api.play=(name,x,y,z,opts)=>procSpawn(name,x,y,z,opts);

 // ---------------------------------------------------------------------------------------------------------------
 // Procedural effects. Built only from the game's own helpers (lxSprite glow discs, branch tubes, polygon strips, lxAdd
 // point lights, softBlob puffs), so they cost nothing while idle and look like the rest of the game. Every helper is
 // feature-tested because this file also runs in node tests. Effect size is `opts.scale` (nominal radius in the table).
 //   zap          radius 9.2 u   electric eel / jellyfish discharge: flash, ring, radial forked lightning
 //   volt         from (x,y,z) to opts.to {x,y,z}: one chain-lightning hop with forks and impact flash
 //   shockwave    radius 6 u     Breaker slam: amber and silver rings, glints
 //   eruption     height ~25 u   caldera burst: flash, lava bombs, ash, orange light
 //   guardianDeath radius 7 u    white flash, shells of light, flying motes, rising souls (opts.color tints it)
 const TAU=Math.PI*2;
 const fx=[];
 let fxId=0,fxClock=null;
 api.maxProc=32;

 // The settings checkbox and ?vfx=0. Default on.
 function procOn(){
  try{
   const q=win&&win.location&&win.location.search?new URLSearchParams(win.location.search).get('vfx'):null;
   if(q==='0')return false;
  }catch{}
  try{return !(typeof preferences!=='undefined'&&preferences&&preferences.effects===false)}catch{return true}
 }
 const calm=()=>{try{return typeof preferences!=='undefined'&&!!preferences.motion}catch{return false}};
 const lean=()=>{try{return typeof preferences!=='undefined'&&preferences.quality==='fast'||typeof economy!=='undefined'&&!!economy}catch{return false}};
 const rnd=(seed,i)=>{const v=Math.sin(seed*127.1+i*311.7)*43758.5453;return v-Math.floor(v)};
 const out2=u=>{u=u<0?0:u>1?1:u;return 1-(1-u)*(1-u)};
 const out3=u=>{u=u<0?0:u>1?1:u;return 1-(1-u)*(1-u)*(1-u)};
 const withAlpha=(hex,a)=>hex+Math.max(0,Math.min(255,Math.round(a*255))).toString(16).padStart(2,'0');

 // Camera-facing emissive glow disc.
 function spr(x,y,z,r,hex,a){
  if(a>.02&&r>0&&typeof lxSprite==='function')lxSprite(x,y,z,r,hex,Math.min(.98,a),130);
 }
 // A dynamic point light for this item (the lighting pool smooths it in and out).
 function lamp(it,x,y,z,r,rgb,k,reach){
  if(k>.01&&typeof lxAdd==='function')lxAdd('vfx/'+it.id,x,y,z,r,rgb[0],rgb[1],rgb[2],k,0,reach||r*3);
 }
 function tube(a,b,r,hex,alpha){
  if(alpha>.02&&typeof branch==='function')branch(a,b,r,r*.8,withAlpha(hex,alpha),4,typeof surface!=='undefined'?surface.light:0);
 }
 // A flat ring strip. axis 0: horizontal; axis 1: faces the camera (a vertical disc).
 function ring(x,y,z,r,w,axis,hex,alpha,seg){
  if(alpha<.02||r<=0||typeof polygon!=='function')return;
  let ux=1,uy=0,uz=0,vx=0,vy=0,vz=1;
  if(axis===1){ux=typeof yawCos==='number'?yawCos:1;uz=typeof yawSin==='number'?-yawSin:0;vx=0;vy=1;vz=0}
  const inner=Math.max(0,r-w),col=withAlpha(hex,alpha),mat=typeof surface!=='undefined'?surface.light:0;
  const at=(a,rad)=>{const c=Math.cos(a)*rad,s=Math.sin(a)*rad;return [x+ux*c+vx*s,y+uy*c+vy*s,z+uz*c+vz*s]};
  for(let i=0;i<seg;i++){
   const a=i*TAU/seg,b=(i+1)*TAU/seg;
   polygon([at(a,inner),at(a,r),at(b,r),at(b,inner)],col,null,null,mat);
  }
 }
 // Jagged path from a to b: n segments, sideways wander of up to amp*length, none at the ends.
 function jag(a,b,seed,n,amp){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,l=Math.hypot(dx,dy,dz)||1e-6;
  let ux=-dz,uz=dx;const ul=Math.hypot(ux,uz);
  if(ul<1e-4){ux=1;uz=0}else{ux/=ul;uz/=ul}
  const vx=(dy*uz)/l,vy=(dz*ux-dx*uz)/l,vz=(-dy*ux)/l;
  const pts=[[a.x,a.y,a.z]];
  for(let i=1;i<n;i++){
   const t=i/n,env=Math.sin(t*Math.PI)*amp*l,j=(rnd(seed,i)-.5)*2*env,k=(rnd(seed,i+40)-.5)*2*env;
   pts.push([a.x+dx*t+ux*j+vx*k,a.y+dy*t+vy*k,a.z+dz*t+uz*j+vz*k]);
  }
  pts.push([b.x,b.y,b.z]);
  return pts;
 }
 // A lightning bolt: soft coloured sheath around a bright thin core.
 function bolt(a,b,seed,n,amp,w,core,glow,alpha,sheath){
  const pts=jag(a,b,seed,n,amp);
  for(let i=0;i<n;i++){
   if(sheath)tube(pts[i],pts[i+1],w*3.4,glow,alpha*.34);
   tube(pts[i],pts[i+1],w,core,alpha);
  }
  return pts;
 }

 const recipes={
  zap:{life:.8,draw(it,t,k,q){
   const s=it.s,R=9.2*s,x=it.x,y=it.y,z=it.z,quiet=calm();
   const flash=Math.max(0,1-t/.26);
   spr(x,y,z,(2.4+2.4*(1-flash))*s,'#f4ffff',(quiet?.3:.95)*flash);
   spr(x,y,z,(1.4+.9*k)*s,'#7fe3ff',.6*(1-k)*(1-k));
   const e=Math.min(1,t/.45);
   ring(x,y,z,R*.88*out2(e),(.25+.4*(1-e))*s,0,'#9fe9ff',.6*(1-e),q<1?14:24);
   if(k<.7){
    const grow=Math.min(1,t/.1),fade=1-k/.7,frame=quiet?0:Math.floor(t*30),n=Math.max(4,Math.round(7*q));
    for(let i=0;i<n;i++){
     const a=i*TAU/n+rnd(it.seed,i)*.6,el=(rnd(it.seed,i+9)-.5)*.9,len=R*(.55+.4*rnd(it.seed,i+3))*grow;
     const end={x:x+Math.cos(a)*Math.cos(el)*len,y:y+Math.sin(el)*len*.7,z:z+Math.sin(a)*Math.cos(el)*len};
     bolt({x,y,z},end,it.seed+frame*7.3+i*3.1,6,.2,.05*s,'#f4ffff','#6fd8ff',.9*fade,i%2===0);
     spr(end.x,end.y,end.z,.5*s,'#9fe9ff',.7*fade);
    }
   }
   lamp(it,x,y,z,14*s,[.6,.85,1],1.9*(1-k)*(1-k),60*s);
  }},
  volt:{life:.34,draw(it,t,k,q){
   const s=it.s,a={x:it.x,y:it.y,z:it.z},b=it.to||{x:it.x+Math.sin(it.seed)*5,y:it.y+(rnd(it.seed,2)-.5)*2,z:it.z+Math.cos(it.seed)*5};
   const l=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),fade=1-k,frame=calm()?0:Math.floor(t*40),seed=it.seed+frame*5.7;
   // Volt lightning: yellow-white core in a violet sheath, forked, with the previous frame left behind as an afterimage.
   if(frame>0&&q>=1)bolt(a,b,it.seed+(frame-1)*5.7,7,.16,.03*s,'#c58bff','#9a5cff',.38*fade,false);
   const pts=bolt(a,b,seed,7,.16,.04*s,'#fffbd0','#9a5cff',.95*fade,true);
   if(q>=1&&l>1){
    for(let f=0;f<3;f++){
     const from=pts[1+f*2],ang=rnd(it.seed,f+20)*TAU,len=l*(.2+.14*rnd(it.seed,f+30));
     const mid=bolt({x:from[0],y:from[1],z:from[2]},{x:from[0]+Math.cos(ang)*len,y:from[1]+(rnd(it.seed,f+50)-.5)*len,z:from[2]+Math.sin(ang)*len},seed+f*3.3,4,.22,.026*s,'#fff3a8','#9a5cff',.75*fade,false);
     if(f===0)bolt({x:mid[2][0],y:mid[2][1],z:mid[2][2]},{x:mid[2][0]+Math.sin(ang*2)*len*.5,y:mid[2][1]+len*.2,z:mid[2][2]+Math.cos(ang*2)*len*.5},seed+9.1,3,.25,.018*s,'#fff3a8','#c58bff',.6*fade,false);
    }
   }
   spr(a.x,a.y,a.z,.5*s,'#fff3a8',.5*fade);
   spr(b.x,b.y,b.z,(.6+.9*Math.min(1,t/.1))*s,'#fffbd0',(calm()?.35:.9)*fade);
   spr(b.x,b.y,b.z,(1+1.1*Math.min(1,t/.12))*s,'#9a5cff',.35*fade);
   lamp(it,b.x,b.y,b.z,9*s,[.85,.75,1],1.5*fade*fade,40);
  }},
  shockwave:{life:.62,draw(it,t,k,q){
   const s=it.s,R=6*s,x=it.x,y=it.y,z=it.z,seg=q<1?16:28,e=out3(t/.5);
   const flash=Math.max(0,1-t/.22);
   spr(x,y,z,(1.1+1.6*(1-flash))*s,'#fff0c4',(calm()?.3:.9)*flash);
   ring(x,y,z,R*e,(.4+.7*(1-e))*s,0,'#ff9a2a',.85*(1-e*e),seg);
   ring(x,y+.15*s,z,R*.8*out3((t-.06)/.5),.22*s,0,'#e6edf0',.8*(1-out2((t-.06)/.5)),seg);
   ring(x,y,z,R*.9*e,(.18+.3*(1-e))*s,1,'#ffb050',.55*(1-e),seg);
   const n=Math.round(14*q);
   for(let i=0;i<n;i++){
    const a=i*2.399+rnd(it.seed,i)*.5,el=(rnd(it.seed,i+7)-.5)*1.6,d=R*(.5+.55*rnd(it.seed,i+3))*e;
    spr(x+Math.cos(a)*Math.cos(el)*d,y+Math.sin(el)*d*.8,z+Math.sin(a)*Math.cos(el)*d,.2*s*(1-k),i%3?'#ffc66b':'#f2f6f8',.85*(1-k));
   }
   lamp(it,x,y,z,10*s,[1,.74,.38],1.6*(1-k)*(1-k),44*s);
  }},
  eruption:{life:3.8,draw(it,t,k,q){
   const s=it.s,x=it.x,y=it.y,z=it.z,quiet=calm();
   const flash=Math.max(0,1-t/.45);
   spr(x,y+1.5*s,z,(5+5*(1-flash))*s,'#ffc060',(quiet?.3:.9)*flash);
   const e=Math.min(1,t/1.4);
   ring(x,y+.4,z,14*s*out2(e),(.5+.8*(1-e))*s,0,'#ff6a10',.8*(1-e),lean()?18:30);
   ring(x,y+.6,z,9*s*out2(Math.min(1,t/1)),.35*s,0,'#ffb050',.6*(1-Math.min(1,t/1)),lean()?14:22);
   // glowing column over the vent
   const col=Math.min(1,t/.9)*(1-k)*(1-k);
   for(let j=0;j<6;j++)spr(x,y+(1.2+j*3.2)*s*Math.min(1,t/.8),z,(3.4-j*.4)*s,j<2?'#ff9a30':'#ff4a10',.55*col);
   // lava bombs: thrown up, slowed by the water, cooling from white-yellow to dull red
   const n=Math.round(22*q);
   for(let i=0;i<n;i++){
    const delay=rnd(it.seed,i)*.5,tt=t-delay;if(tt<0)continue;
    const ang=rnd(it.seed,i+11)*TAU,el=.12+.5*rnd(it.seed,i+21),v=(8+10*rnd(it.seed,i+31))*Math.sqrt(s),d=1.3;
    const dist=v*(1-Math.exp(-d*tt))/d,sink=.5*1.8*Math.max(0,tt-1.2)**2,life=2.2+rnd(it.seed,i+41);
    const heat=Math.max(0,1-tt/life);if(heat<=0)continue;
    const bx=x+Math.sin(el)*Math.cos(ang)*dist,by=y+Math.cos(el)*dist-sink,bz=z+Math.sin(el)*Math.sin(ang)*dist;
    const hex=heat>.66?'#ffb040':heat>.33?'#ff6a10':heat>.12?'#d83a08':'#7a1c08',r=(.75+.9*rnd(it.seed,i+51))*Math.sqrt(s);
    spr(bx,by,bz,r,hex,.95*Math.min(1,heat*2.2));
    spr(bx-Math.sin(el)*Math.cos(ang)*.7,by-Math.cos(el)*.7,bz-Math.sin(el)*Math.sin(ang)*.7,r*.75,'#ff4a0a',.55*heat);
   }
   // ash and smoke puffs rising from the crater
   if(typeof softBlob==='function'&&typeof waterColor==='function'&&t>.5){
    const puffs=lean()?3:6;
    for(let i=0;i<puffs;i++){
     const u=Math.min(1,(t-.5)/3.2),a=rnd(it.seed,i+60)*TAU,rise=(3+9*rnd(it.seed,i+70))*s*out2(u);
     softBlob(x+Math.cos(a)*1.4*s*u,y+rise+1,z+Math.sin(a)*1.4*s*u,(1.2+2*u)*s,waterColor('#2b2220',.34*(1-u)));
    }
   }
   lamp(it,x,y+3,z,44*s,[1,.45,.12],2.6*(1-k)**1.5,150);
  }},
  guardianDeath:{life:2.5,draw(it,t,k,q){
   const s=it.s,x=it.x,y=it.y,z=it.z,tint=it.color||'#bff0ff',quiet=calm();
   const flash=Math.max(0,1-t/.32);
   spr(x,y,z,(3+3.5*(1-flash))*s,'#ffffff',(quiet?.3:.95)*flash);
   spr(x,y,z,(2.4*(1-k)+.4)*s,tint,.55*(1-k)*(1-k));
   const e=out2(t/1.3),seg=q<1?16:28;
   ring(x,y,z,7*s*e,(.35+.6*(1-e))*s,0,tint,.8*(1-e),seg);
   ring(x,y,z,6*s*e,(.25+.4*(1-e))*s,1,'#ffffff',.7*(1-e),seg);
   ring(x,y,z,4.5*s*out2((t-.18)/1.3),.3*s,0,tint,.6*(1-out2((t-.18)/1.3)),seg);
   // motes thrown outwards, slowed by the water, twinkling
   const n=Math.round(30*q);
   for(let i=0;i<n;i++){
    const th=rnd(it.seed,i)*TAU,ph=Math.acos(2*rnd(it.seed,i+9)-1),v=(4+5*rnd(it.seed,i+19))*Math.sqrt(s),d=2;
    const dist=v*(1-Math.exp(-d*t))/d,tw=quiet?1:.65+.35*Math.sin(t*22+i*3.1);
    spr(x+Math.sin(ph)*Math.cos(th)*dist,y+Math.cos(ph)*dist+.5*t,z+Math.sin(ph)*Math.sin(th)*dist,(.16+.18*rnd(it.seed,i+29))*s,i%3?tint:'#ffffff',.9*(1-k**1.5)*tw);
   }
   // slow souls rising from the body
   const m=Math.round(10*q);
   for(let i=0;i<m;i++){
    const tt=t-.35-rnd(it.seed,i+60)*.5;if(tt<0)continue;
    const a=rnd(it.seed,i+70)*TAU,r0=rnd(it.seed,i+80)*1.6*s,pulse=quiet?1:.7+.3*Math.sin(tt*6+i);
    spr(x+Math.cos(a)*r0,y+.9*tt*Math.sqrt(s)+.3,z+Math.sin(a)*r0,.3*s,tint,.8*pulse*Math.max(0,1-tt/1.9));
   }
   lamp(it,x,y,z,18*s,[.75,.94,1],2.2*(1-k)*(1-k),80*s);
  }}
 };
 // ================================================================================================================
 // Suit shot signatures (the F key). Every rig owns a style row (palette, shapes, trail, impact, muzzle, light, body
 // flash, camera feel) and its own drawing, so no two rigs share a projectile or a burst. All drawing is stateless
 // (it reads the projectile record and the game clock) and transient: nothing here touches save state or any RNG
 // stream of the ocean. Gameplay (damage, range, cooldown, hit tests) stays in suits.js / weapons.js.
 //   tide     white-cyan pressure spindle, rolling vortex rings, foamy bubble trail
 //   frost    ice lance with two flanking shards, crystal barbs, mist and glints; charged nova of blooming crystals
 //   thermal  lobbed molten blob, rising embers and steam, heat shimmer; charged ring of fire and eruption
 //   lumen    needle of light with a prism fringe and lens-flare cross; charged blinding flash and light shells
 //   volt     jagged yellow/violet lightning with forks and afterimage; charged lightning web and shockwave
 //   breaker  amber/steel ground-slam pulse, fracture lines, dust and debris
 //   arc      green/teal plasma ribbons that jump between targets
 // ================================================================================================================
 const SHOT_STYLES={
  tide:{name:'Tide',palette:{core:'#f4ffff',body:'#9fefff',glow:'#49bfe6',accent:'#ffffff',spark:'#d8fbff'},light:[.45,.85,1],
   tap:{shape:'pressure-spindle',motion:'rolling-vortex-rings',trail:'foam-bubbles',impact:'pressure-foam',muzzle:'spray-cone'},
   charged:{shape:'pressure-lance',motion:'double-vortex-rings',trail:'foam-bubbles',impact:'pressure-foam',muzzle:'spray-cone'},
   body:{tint:[.04,.26,.34],aura:.9,pose:{1:[-.1,0,0],2:[-.05,0,0],4:[.1,0,0]}},
   cam:{tap:{shake:0,punch:.06},charged:{shake:.05,punch:.18}},sound:{tap:'cmb.tide.fire',charged:'cmb.tide.heavy'}},
  frost:{name:'Frost',palette:{core:'#ffffff',body:'#cdefff',glow:'#8fd0ff',accent:'#e9fbff',spark:'#ffffff'},light:[.62,.84,1],
   tap:{shape:'ice-lance-volley',motion:'spinning-crystal-helix',trail:'mist-and-glints',impact:'shard-burst',muzzle:'crystal-fan'},
   charged:{shape:'crystal-nova',motion:'ring-bloom',trail:'snow-sparkle',impact:'shard-bloom',muzzle:'ice-flower'},
   body:{tint:[.16,.3,.4],aura:.8,pose:{1:[.12,0,0],2:[.06,0,0],8:[0,0,.25],9:[0,0,-.25]}},
   cam:{tap:{shake:0,punch:.05},charged:{shake:0,punch:.12}},sound:{tap:'cmb.frost.fire',charged:'cmb.frost.nova'}},
  thermal:{name:'Thermal',palette:{core:'#fff0c8',body:'#ff9a30',glow:'#ff5a14',accent:'#ff9a30',spark:'#ffb36a'},light:[1,.5,.14],
   tap:{shape:'molten-blob',motion:'lobbed-wobble',trail:'rising-embers-steam',impact:'lava-splash',muzzle:'ember-puff'},
   charged:{shape:'fire-ring',motion:'ground-ring-eruption',trail:'flame-tongues',impact:'lava-splash',muzzle:'flame-crown'},
   body:{tint:[.42,.14,0],aura:1,pose:{0:[-.08,0,0],1:[.1,0,0],3:[.1,0,0]}},
   cam:{tap:{shake:.04,punch:.08},charged:{shake:.2,punch:.25}},sound:{tap:'cmb.thermal.fire',charged:'cmb.thermal.burst'}},
  lumen:{name:'Lumen',palette:{core:'#ffffff',body:'#fff1b0',glow:'#ffd36a',accent:'#fffbe0',spark:'#fff6c8'},light:[1,.9,.55],
   tap:{shape:'prism-needle',motion:'straight-streak',trail:'rainbow-fringe',impact:'starburst',muzzle:'lens-flare-cross'},
   charged:{shape:'light-shell',motion:'expanding-shells',trail:'ray-fan',impact:'starburst',muzzle:'prism-star'},
   body:{tint:[.38,.34,.2],aura:1.1,pose:{1:[.18,0,0],2:[.1,0,0],8:[0,0,.3],9:[0,0,-.3]}},
   cam:{tap:{shake:0,punch:.1},charged:{shake:0,punch:.55}},sound:{tap:'cmb.lumen.fire',charged:'cmb.lumen.flash'}},
  volt:{name:'Volt',palette:{core:'#ffffff',body:'#fff27a',glow:'#9a5cff',accent:'#c58bff',spark:'#fff3a8'},light:[.8,.7,1],
   tap:{shape:'forked-lightning',motion:'jagged-flicker',trail:'afterimage',impact:'spark-fork',muzzle:'snout-crackle'},
   charged:{shape:'lightning-web',motion:'web-shockwave',trail:'afterimage',impact:'spark-fork',muzzle:'arc-corona'},
   body:{tint:[.3,.26,.46],aura:.9,pose:{1:[0,0,.06],3:[0,0,.1],4:[0,0,.12]},shudder:true},
   cam:{tap:{shake:.06,punch:.06},charged:{shake:.22,punch:.3}},sound:{tap:'cmb.volt.fire',charged:'cmb.volt.discharge'}},
  breaker:{name:'Breaker',palette:{core:'#fff0c4',body:'#c98a2e',glow:'#e0a040',accent:'#aeb6bd',spark:'#8a7a5c'},light:[1,.66,.3],
   tap:{shape:'slam-pulse',motion:'ground-shock-ring',trail:'dust-and-cracks',impact:'debris-burst',muzzle:'head-slam-dust'},
   charged:{shape:'slam-pulse',motion:'ground-shock-ring',trail:'dust-and-cracks',impact:'debris-burst',muzzle:'head-slam-dust'},
   body:{tint:[.36,.22,.05],aura:.7,pose:{1:[-.34,0,0],2:[-.16,0,0],3:[-.12,0,0],4:[.3,0,0]}},
   cam:{tap:{shake:.55,punch:.5},charged:{shake:.55,punch:.5}},sound:{tap:'cmb.breaker.fire',charged:'cmb.breaker.fire'}},
  arc:{name:'Arc',palette:{core:'#eafff7',body:'#35f0b8',glow:'#00d9c0',accent:'#b8ffe6',spark:'#7dffd2'},light:[.2,1,.75],
   tap:{shape:'plasma-ribbon',motion:'chain-hop',trail:'tether-beads',impact:'node-flare',muzzle:'plasma-ring'},
   charged:{shape:'plasma-ribbon',motion:'chain-hop',trail:'tether-beads',impact:'node-flare',muzzle:'plasma-ring'},
   body:{tint:[0,.34,.3],aura:.9,pose:{0:[0,0,.18],3:[0,0,-.14],4:[0,0,.2]}},
   cam:{tap:{shake:.05,punch:.1},charged:{shake:.05,punch:.1}},sound:{tap:'cmb.arc.fire',charged:'cmb.arc.fire'}}
 };
 api.shot={styles:SHOT_STYLES,ids:Object.keys(SHOT_STYLES),state:null};
 const T=()=>typeof time==='number'?time:0;
 const MATL=()=>typeof surface!=='undefined'?surface.light:0;
 const unit=(x,y,z)=>{const l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l]};
 const at3=(c,d,k)=>[c[0]+d[0]*k,c[1]+d[1]*k,c[2]+d[2]*k];
 const camRight=()=>[typeof yawCos==='number'?yawCos:1,0,typeof yawSin==='number'?-yawSin:0];
 const camUp=()=>{
  const ys=typeof yawSin==='number'?yawSin:0,yc=typeof yawCos==='number'?yawCos:1,ps=typeof pitchSin==='number'?pitchSin:0,pc=typeof pitchCos==='number'?pitchCos:1;
  return [ys*ps,pc,yc*ps];
 };
 // Two unit vectors perpendicular to d (a ring across the direction of travel).
 function basisOf(d){
  const a=Math.abs(d[1])>.9?[1,0,0]:[0,1,0];
  let u=[a[1]*d[2]-a[2]*d[1],a[2]*d[0]-a[0]*d[2],a[0]*d[1]-a[1]*d[0]];const l=Math.hypot(u[0],u[1],u[2])||1;u=[u[0]/l,u[1]/l,u[2]/l];
  return [u,[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]]];
 }
 function ringUV(c,u,v,r,w,hex,alpha,seg){
  if(alpha<.02||r<=0||typeof polygon!=='function')return;
  const inner=Math.max(0,r-w),col=withAlpha(hex,alpha),mat=MATL();
  for(let i=0;i<seg;i++){
   const a=i*TAU/seg,b=(i+1)*TAU/seg,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
   const pt=(co,si,rad)=>[c[0]+(u[0]*co+v[0]*si)*rad,c[1]+(u[1]*co+v[1]*si)*rad,c[2]+(u[2]*co+v[2]*si)*rad];
   polygon([pt(ca,sa,inner),pt(ca,sa,r),pt(cb,sb,r),pt(cb,sb,inner)],col,null,null,mat);
  }
 }
 // A tapered spike from a to b (crystal, flame tongue, ray).
 function cone(a,b,r1,r2,hex,alpha,sides=5){
  if(alpha>.02&&typeof branch==='function')branch(a,b,r1,r2,withAlpha(hex,alpha),sides,MATL());
 }
 // A crystal: tinted body with a bright core streak.
 function crystal(c,d,len,w,hex,alpha,sides=5){
  const tip=at3(c,d,len);
  cone(c,tip,w,w*.05,hex,alpha,sides);
  cone(at3(c,d,len*.1),at3(c,d,len*.92),w*.42,w*.02,'#ffffff',alpha*.75,4);
 }
 // A camera-facing four-point glint.
 function star(c,len,w,hex,alpha,rot){
  if(alpha<.02||len<=0||typeof polygon!=='function')return;
  const R=camRight(),U=camUp(),col=withAlpha(hex,alpha),mat=MATL();
  for(let k=0;k<2;k++){
   const a=rot+k*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a),l=len*(k?.62:1);
   const ax=R[0]*ca+U[0]*sa,ay=R[1]*ca+U[1]*sa,az=R[2]*ca+U[2]*sa,bx=-R[0]*sa+U[0]*ca,by=-R[1]*sa+U[1]*ca,bz=-R[2]*sa+U[2]*ca;
   polygon([[c[0]+ax*l,c[1]+ay*l,c[2]+az*l],[c[0]+bx*w,c[1]+by*w,c[2]+bz*w],[c[0]-ax*l,c[1]-ay*l,c[2]-az*l],[c[0]-bx*w,c[1]-by*w,c[2]-bz*w]],col,null,null,mat);
  }
 }
 function puff(x,y,z,r,hex,alpha){
  if(alpha>.02&&typeof softBlob==='function'&&typeof waterColor==='function')softBlob(x,y,z,r,waterColor(hex,alpha));
 }
 function chunk(x,y,z,r,hex,alpha){
  if(alpha<=.02)return;
  if(typeof mesh==='function')mesh(x,y,z,r,r*.7,r*.85,[hex,'#4a4234'],x*3,5,typeof surface!=='undefined'?surface.skin:0);
  else spr(x,y,z,r*1.4,hex,alpha);
 }
 function glow(key,x,y,z,r,rgb,k){lamp({id:key},x,y,z,r,rgb,k,r*3.2)}
 const fastQ=()=>lean();
 // From the normal chase camera (about 8 m behind Sola) a bolt flying away shrinks fast and the first metres sit behind
 // Sola's own head. Everything a projectile draws grows with its distance from the camera, up to a cap, so it still reads.
 const farK=(x,y,z,near=7,cap=2.1)=>{
  if(typeof cam!=='object'||!cam)return 1;
  const d=Math.hypot(x-cam.x,y-cam.y,z-cam.z);
  return Math.max(1,Math.min(cap,d/near));
 };

 // ---- projectiles (called from the draw pass, one call per live projectile) --------------------------------------
 function drawTide(s,idx){
  const heavy=!!s.heavy,R=(heavy?.52:.30)*farK(s.x,s.y,s.z),d=[s.dx,s.dy,s.dz],[u,v]=basisOf(d),live=!calm(),ph=s.phase||0;
  const x=s.x,y=s.y,z=s.z,r=R*(1+(live?.07*Math.sin(T()*15+ph):0)),c=[x,y,z],fast=fastQ(),mat=MATL();
  if(typeof attends==='function'&&!attends(x,y,z,r*4,110))return;
  // Pressure spindle: tapered tail, bright body, pointed nose, white core streak.
  cone(at3(c,d,-r*4.2),c,r*.04,r*.62,'#49bfe6',.7,fast?6:8);
  cone(c,at3(c,d,r*2.6),r*.62,r*.03,'#9fefff',.85,fast?6:8);
  cone(at3(c,d,-r*2.4),at3(c,d,r*2),r*.2,r*.015,'#ffffff',.95,5);
  if(typeof mesh==='function'){
   mesh(x,y,z,r*.5,r*.5,r*.5,['#d8fbff','#7fe3f5'],0,fast?6:10,mat);
   mesh(x,y,z,r*.3,r*.3,r*.3,['#ffffff'],0,fast?5:8,mat);
  }
  // Rolling vortex rings along the path, each tilting a little as it rolls.
  const n=fast?2:heavy?5:4,seg=fast?12:18,step=r*(heavy?1.7:1.5);
  for(let i=0;i<n;i++){
   const roll=T()*(heavy?13:17)-i*1.9+ph,rr=r*(1.25+.28*i)*(1+(live?.09*Math.sin(roll):0));
   const cc=at3(at3(at3(c,d,-(r*2.4+i*step)),u,Math.sin(roll)*r*.13),v,Math.cos(roll*1.3)*r*.13);
   ringUV(cc,u,v,rr,r*(.2-.015*i),i%2?'#49bfe6':'#d8fbff',.85*(1-i/(n+.7)),seg);
   if(heavy&&!fast&&i<2)ringUV(at3(cc,d,r*.35),u,v,rr*.8,r*.07,'#ffffff',.5*(1-i/3),seg);
  }
  // Pressure front: a cone-shaped ring that leads a charged jet.
  if(heavy&&!fast)ringUV(at3(c,d,r*1.05),u,v,r*.95,r*.1,'#ffffff',.55,seg);
  // Foamy bubble trail.
  const nb=fast?3:8;
  if(typeof bubble==='function')for(let i=0;i<nb;i++){
   const w=(i+1)/(nb+1),a=T()*5+ph+i*2.399,off=Math.sin(a)*r*.55*w,off2=Math.cos(a*1.3)*r*.45*w,dist=r*(2.2+w*5.5);
   bubble(x-d[0]*dist+u[0]*off+v[0]*off2,y-d[1]*dist+u[1]*off+v[1]*off2,z-d[2]*dist+u[2]*off+v[2]*off2,.045+(1-w)*r*.2,.7-w*.45,a);
  }
  // Refraction: a faint clear lens round the head, brighter inside.
  spr(x,y,z,r*1.9,'#8fe9ff',.24);
  if(!fast)spr(x-d[0]*r*.6,y-d[1]*r*.6,z-d[2]*r*.6,r*3.4,'#ffffff',.07);
  if(idx<2)glow('shot/tide/'+idx,x,y,z,heavy?9:6,SHOT_STYLES.tide.light,heavy?1.5:1);
 }
 function drawFrost(b,idx){
  const d=[b.dx,b.dy,b.dz],[u,v]=basisOf(d),live=!calm(),age=b.age||0,spin=live?age*7:0,c=[b.x,b.y,b.z],fast=fastQ();
  if(typeof attends==='function'&&!attends(c[0],c[1],c[2],1.4,110))return;
  // Central lance: a long bipyramid crystal.
  const K=farK(c[0],c[1],c[2]),mid=at3(c,d,-.12*K);
  cone(mid,at3(c,d,1.15*K),.16*K,.012*K,'#bfe6ff',.92,6);
  cone(mid,at3(c,d,-.85*K),.16*K,.02*K,'#6fb8f0',.9,6);
  cone(at3(c,d,-.05*K),at3(c,d,1*K),.05*K,.004*K,'#ffffff',.9,4);
  // Barbs: small crystals sweeping back off the shaft.
  const nb=fast?3:5;
  for(let i=0;i<nb;i++){
   const a=spin+i*2.4,rad=[u[0]*Math.cos(a)+v[0]*Math.sin(a),u[1]*Math.cos(a)+v[1]*Math.sin(a),u[2]*Math.cos(a)+v[2]*Math.sin(a)];
   const base=at3(at3(c,d,(-.04-i*.14)*K),rad,.1*K),dir=unit(rad[0]*.8-d[0]*.5,rad[1]*.8-d[1]*.5,rad[2]*.8-d[2]*.5);
   crystal(base,dir,(.34-i*.04)*K,.05*K,'#cdefff',.9,4);
  }
  // Two flanking shards wind round the lance: the volley.
  for(let k=0;k<2;k++){
   const a=spin*.9+k*Math.PI,rad=[u[0]*Math.cos(a)+v[0]*Math.sin(a),u[1]*Math.cos(a)+v[1]*Math.sin(a),u[2]*Math.cos(a)+v[2]*Math.sin(a)];
   const base=at3(at3(c,d,(-.42-k*.22)*K),rad,.36*K);
   cone(base,at3(base,d,.78*K),.07*K,.008*K,'#d9f6ff',.9,5);
   cone(base,at3(base,d,-.34*K),.07*K,.012*K,'#8fd0ff',.8,5);
  }
  // Mist trail and glints.
  const nm=fast?3:6;
  for(let i=0;i<nm;i++){
   const w=(i+1)/nm,dist=.7+w*3.4,drift=Math.sin(age*3+i*1.7)*.12*w;
   spr(c[0]-d[0]*dist+u[0]*drift,c[1]-d[1]*dist+.08*w+u[1]*drift,c[2]-d[2]*dist+u[2]*drift,(.28+.5*w)*K,'#bfe8ff',.2*(1-w*.8));
  }
  if(!fast&&live)for(let i=0;i<5;i++){
   const w=(i+.5)/5,tw=.5+.5*Math.sin(T()*18+i*2.7),dist=.4+w*3,a=age*2+i*1.9;
   star(at3(at3(at3(c,d,-dist),u,Math.cos(a)*.3*w),v,Math.sin(a)*.3*w),(.14+.16*tw)*K,.02*K,'#ffffff',.9*tw*(1-w*.6),T()*2+i);
  }
  spr(c[0],c[1],c[2],.5*K,'#cdefff',.45);
  spr(c[0],c[1],c[2],1.2*K,'#9fd8ff',.3);
  if(idx<2)glow('shot/frost/'+idx,c[0],c[1],c[2],6,SHOT_STYLES.frost.light,1);
 }
 function drawEmber(b,idx){
  const d=[b.dx,b.dy,b.dz],[u,v]=basisOf(d),live=!calm(),age=b.age||0,total=age+Math.max(0,b.t||0),fast=fastQ();
  const lob=.26*Math.sin(Math.PI*Math.min(1,age/Math.max(.2,total)));
  const c=[b.x,b.y+lob,b.z],mat=MATL(),K=farK(c[0],c[1],c[2]);
  if(typeof attends==='function'&&!attends(c[0],c[1],c[2],1.6,110))return;
  const flick=live?1+.08*Math.sin(age*21):1;
  // Molten blob: a core and three wobbling lobes that merge into one lump.
  if(typeof mesh==='function'){
   mesh(c[0],c[1],c[2],.32*flick*K,.32*flick*K,.32*flick*K,['#e24a12','#9a1e06'],0,fast?7:12,mat);
   mesh(c[0],c[1],c[2],.18*K,.18*K,.18*K,['#ff9a30'],0,fast?5:8,mat);
   for(let i=0;i<3;i++){
    const a=(live?age*9:0)+i*2.1,o=(.2+.04*Math.sin(age*13+i*3))*K;
    mesh(c[0]+(u[0]*Math.cos(a)+v[0]*Math.sin(a))*o,c[1]+(u[1]*Math.cos(a)+v[1]*Math.sin(a))*o,c[2]+(u[2]*Math.cos(a)+v[2]*Math.sin(a))*o,.15*K,.15*K,.15*K,['#c8300c','#6a1604'],0,fast?5:7,mat);
   }
  }else spr(c[0],c[1],c[2],.5*K,'#ff9a30',.9);
  // Heat shimmer: a wavering orange halo and a wide dull-red one.
  spr(c[0]+(live?.05*Math.sin(age*30):0),c[1],c[2],.9*K,'#ff5a18',.4);
  if(!fast)spr(c[0],c[1]+(live?.05*Math.sin(age*23):0),c[2],1.7*K,'#ff4a10',.16);
  // Embers and bubbles rise from the blob's wake; steam puffs follow further back.
  const ne=fast?3:6;
  for(let i=0;i<ne;i++){
   const w=(i+1)/ne,dist=.5+w*2.2,rise=w*w*.9+.1*w,a=age*4+i*2.4,heat=1-w;
   const hex=heat>.6?'#ff8a28':heat>.3?'#ff4a0c':'#b82406';
   spr(c[0]-d[0]*dist+Math.cos(a)*.1*w,c[1]-d[1]*dist+rise,c[2]-d[2]*dist+Math.sin(a)*.1*w,(.17+.14*heat)*K,hex,.9*heat+.12);
   if(typeof bubble==='function'&&i%2===0)bubble(c[0]-d[0]*(dist+.3)+Math.cos(a)*.18,c[1]-d[1]*(dist+.3)+rise+.2,c[2]-d[2]*(dist+.3)+Math.sin(a)*.18,.05+.04*w,.55*heat+.15,a);
  }
  if(!fast)for(let i=0;i<3;i++){
   const w=(i+1)/3,dist=2.1+w*2.4;
   puff(c[0]-d[0]*dist,c[1]-d[1]*dist+.5+w*1.3,c[2]-d[2]*dist,.25+.35*w,'#c9d2d8',.16*(1-w*.6));
  }
  if(idx<2)glow('shot/ember/'+idx,c[0],c[1],c[2],7,[1,.45+.1*(live?Math.sin(age*18):0),.12],1.3);
 }
 function drawLumen(b,idx){
  const d=[b.dx,b.dy,b.dz],[u,v]=basisOf(d),live=!calm(),age=b.age||0,c=[b.x,b.y,b.z],fast=fastQ(),K=farK(c[0],c[1],c[2]);
  if(typeof attends==='function'&&!attends(c[0],c[1],c[2],2.6,120))return;
  const tail=at3(c,d,-2.5*Math.sqrt(K));
  // Needle of light: golden sheath, white-hot core.
  cone(tail,at3(c,d,.25*K),.01,.1*K,'#ffc23a',.62,5);
  cone(tail,at3(c,d,.35*K),.006,.045*K,'#fffbe0',.95,5);
  // Prism fringe: three dispersed lines fan out behind the needle.
  if(!fast){
   const fr=[['#ff6a6a',1],['#7dff9a',0],['#8a7aff',-1]];
   for(const [hex,k] of fr){
    const off=(k*.2+Math.sin(age*14+k)*(live?.02:0))*K;
    cone(at3(c,d,-.1),at3(at3(c,d,-2.2),u,off),.012*K,.02*K,hex,.5,4);
   }
  }
  // Lens-flare cross at the head, twinkling.
  const tw=live?.8+.2*Math.sin(age*26):1;
  star(c,1.05*tw*K,.05*K,'#fffbe0',.9,0);
  star(c,.6*tw*K,.04*K,'#ffd36a',.7,Math.PI/4);
  spr(c[0],c[1],c[2],.34*K,'#ffffff',.9);
  spr(c[0],c[1],c[2],.85*K,'#ffd36a',.34);
  if(!fast)spr(c[0],c[1],c[2],1.6*K,'#fff1b0',.12);
  // Glints in changing colours left along the beam.
  if(!fast&&live){
   const hues=['#ff9a9a','#9affb8','#9ab4ff','#fff1b0'];
   for(let i=0;i<4;i++){const w=(i+.7)/4,tw2=.5+.5*Math.sin(T()*20+i*3);spr(c[0]-d[0]*w*2.4+u[0]*Math.sin(i*2.1)*.12,c[1]-d[1]*w*2.4+u[1]*Math.sin(i*2.1)*.12,c[2]-d[2]*w*2.4+u[2]*Math.sin(i*2.1)*.12,(.12+.1*tw2)*K,hues[i],.75*tw2*(1-w*.5))}
  }
  if(idx<2)glow('shot/lumen/'+idx,c[0],c[1],c[2],9,SHOT_STYLES.lumen.light,1.5);
 }
 // Volt lightning bolt in flight: a jagged white-hot head with violet sheath, crackling forks around it and a flickering
 // afterimage trail of broken arcs. Seeds change in frame steps (frozen under reduced motion), never from a random stream.
 function drawVolt(b,idx){
  const d=[b.dx,b.dy,b.dz],[u,v]=basisOf(d),live=!calm(),age=b.age||0,c=[b.x,b.y,b.z],fast=fastQ(),K=farK(c[0],c[1],c[2]);
  if(typeof attends==='function'&&!attends(c[0],c[1],c[2],3,120))return;
  const P=SHOT_STYLES.volt.palette,frame=live?Math.floor(age*30):0,seed=(b.seed||0)+frame*1.37,pw=b.power??1;
  const head={x:c[0]+d[0]*.35*K,y:c[1]+d[1]*.35*K,z:c[2]+d[2]*.35*K},tail=at3(c,d,-1.4*K);
  bolt({x:tail[0],y:tail[1],z:tail[2]},head,seed,5,.16,.045*K*(.7+.3*pw),P.core,P.glow,.95,true);
  // afterimage: two older, dimmer segments further back
  if(!fast)for(let i=0;i<2;i++){
   const a=at3(c,d,-(1.5+i*1.1)*K),e=at3(c,d,-(2.4+i*1.1)*K);
   bolt({x:a[0],y:a[1],z:a[2]},{x:e[0],y:e[1],z:e[2]},seed+7+i*3,3,.3,.03*K,P.body,P.accent,.55-.2*i,false);
  }
  // forks crackling off the head
  const forks=fast?2:3;
  for(let i=0;i<forks;i++){
   const a=rnd(seed,i)*TAU,len=(.45+.5*rnd(seed,i+5))*K,o=[u[0]*Math.cos(a)+v[0]*Math.sin(a),u[1]*Math.cos(a)+v[1]*Math.sin(a),u[2]*Math.cos(a)+v[2]*Math.sin(a)];
   const st=at3(c,d,-.3*K*rnd(seed,i+9));
   bolt({x:st[0],y:st[1],z:st[2]},{x:st[0]+o[0]*len-d[0]*len*.4,y:st[1]+o[1]*len-d[1]*len*.4,z:st[2]+o[2]*len-d[2]*len*.4},seed+i*2.3,3,.35,.022*K,P.body,P.glow,.8,false);
  }
  const fl=live?.75+.25*Math.sin(age*60):1;
  spr(c[0],c[1],c[2],.32*K*fl,P.core,.95);
  spr(c[0],c[1],c[2],.8*K*fl,P.body,.42);
  if(!fast)spr(c[0],c[1],c[2],1.5*K,P.glow,.16);
  if(idx<2)glow('shot/volt/'+idx,c[0],c[1],c[2],8,SHOT_STYLES.volt.light,1.4*fl);
 }
 api.shot.drawBolt=function(kind,b,idx=0){
  if(kind==='tide')drawTide(b,idx);else if(kind==='frost')drawFrost(b,idx);else if(kind==='ember'||kind==='thermal')drawEmber(b,idx);else if(kind==='lumen')drawLumen(b,idx);else if(kind==='volt')drawVolt(b,idx);
 };
 // Arc plasma ribbon between two points (suitFx.bolts entry with ribbon:true).
 api.shot.drawRibbon=function(b){
  const a=b.a,e=b.b,life=b.life||.5,u=Math.min(1,b.age/life),fade=1-u*u,fast=fastQ(),live=!calm();
  const dx=e.x-a.x,dy=e.y-a.y,dz=e.z-a.z,len=Math.hypot(dx,dy,dz)||1e-6,d=[dx/len,dy/len,dz/len],[pu,pv]=basisOf(d);
  // Thick enough to read from the chase camera, and wider again when the pair is far from it.
  const K=1.35*farK((a.x+e.x)/2,(a.y+e.y)/2,(a.z+e.z)/2,9,1.6);
  const n=fast?6:10,strands=fast?2:3,hexes=['#35f0b8','#00d9c0','#b8ffe6'];
  const pts=s=>{
   const out=[];
   for(let i=0;i<=n;i++){
    const t=i/n,amp=.2*K*Math.sin(Math.PI*t)*(1-u*.4)*Math.min(1,len/2.5+.35),ang=t*TAU*1.5+(live?b.age*16:0)+s*TAU/strands;
    const sag=Math.sin(Math.PI*t)*.12*(1-u);
    out.push([a.x+dx*t+(pu[0]*Math.cos(ang)+pv[0]*Math.sin(ang))*amp,a.y+dy*t-sag+(pu[1]*Math.cos(ang)+pv[1]*Math.sin(ang))*amp,a.z+dz*t+(pu[2]*Math.cos(ang)+pv[2]*Math.sin(ang))*amp]);
   }
   return out;
  };
  for(let s=0;s<strands;s++){
   const P=pts(s);
   for(let i=0;i<n;i++)cone(P[i],P[i+1],.065*K,.065*K,hexes[s%3],.9*fade,5);
  }
  cone([a.x,a.y,a.z],[e.x,e.y,e.z],.03*K,.03*K,'#eafff7',.9*fade,4);
  // Plasma beads travel along the tether.
  const nb=fast?2:4;
  for(let i=0;i<nb;i++){
   const t=((live?b.age*2.6:0)+i/nb)%1;
   spr(a.x+dx*t,a.y+dy*t,a.z+dz*t,(.26+.14*Math.sin(t*Math.PI))*K,i%2?'#b8ffe6':'#35f0b8',.9*fade);
  }
  for(const [pt,sz] of [[a,.5*K],[e,.8*K]]){
   spr(pt.x,pt.y,pt.z,sz*(.7+.5*(1-u)),'#35f0b8',.5*fade);
   spr(pt.x,pt.y,pt.z,sz*.4,'#eafff7',.8*fade);
  }
  if(!fast)ringUV([e.x,e.y,e.z],pu,pv,(.35+.9*u)*K,.07*K,'#7dffd2',.7*fade,16);
  glow('shot/arc/'+(Math.round(e.x*3+e.z*5)&3),e.x,e.y,e.z,6,SHOT_STYLES.arc.light,1.1*fade);
 };

 // ---- hold-F charge (drawn in front of the muzzle, c = centre, d = heading) --------------------------------------
 api.shot.drawCharge=function(id,c0,prog,ready,d){
  const st=SHOT_STYLES[id];if(!st||id==='breaker'||id==='arc')return false;   // those two rigs have no hold-F shot
  // From the chase camera Sola's own head hides an orb that sits right at the muzzle: float it up (screen up) and a bit forward.
  const cu=camUp(),lift=.44+.1*prog,c=[c0[0]+cu[0]*lift+d[0]*.25,c0[1]+cu[1]*lift+d[1]*.25,c0[2]+cu[2]*lift+d[2]*.25];
  const live=!calm(),fast=fastQ(),P=st.palette,[u,v]=basisOf(d),t=T(),r=.12+prog*.26;
  const orb=(hex1,hex2,k)=>{if(typeof mesh==='function'){mesh(c[0],c[1],c[2],r*k,r*k,r*k,[hex1,hex2],0,fast?6:10,MATL());mesh(c[0],c[1],c[2],r*k*.5,r*k*.5,r*k*.5,[P.core],0,fast?5:8,MATL());}spr(c[0],c[1],c[2],r*2.2,P.glow,.4+.2*prog)};
  if(id==='tide'){
   orb('#49bfe6','#2a8fc4',1);
   for(let i=0;i<3;i++){const ph=((live?t*1.8:0)+i/3)%1,rr=r*(3.2-2.2*ph);ringUV(at3(c,d,.12*(1-ph)),u,v,rr,r*.12,i%2?'#7fe3f5':'#f4ffff',.7*ph*(.4+prog),fast?12:18)}
   if(ready&&!fast)for(let i=0;i<5;i++){const a=t*6+i*1.26;spr(c[0]+(u[0]*Math.cos(a)+v[0]*Math.sin(a))*r*1.8,c[1]+(u[1]*Math.cos(a)+v[1]*Math.sin(a))*r*1.8,c[2]+(u[2]*Math.cos(a)+v[2]*Math.sin(a))*r*1.8,.07,'#ffffff',.85)}
  }else if(id==='frost'){
   if(typeof mesh==='function')mesh(c[0],c[1],c[2],r*.5,r*.5,r*.5,['#8fd0ff','#5aa8e8'],0,fast?5:7,MATL());
   const n=3+Math.round(prog*5)+(ready?2:0);
   for(let i=0;i<n;i++){
    const a=(live?t*1.4:0)+i*TAU/n,rad=[u[0]*Math.cos(a)+v[0]*Math.sin(a),u[1]*Math.cos(a)+v[1]*Math.sin(a),u[2]*Math.cos(a)+v[2]*Math.sin(a)];
    crystal(c,unit(rad[0]*.8+d[0]*.5,rad[1]*.8+d[1]*.5,rad[2]*.8+d[2]*.5),.26+.4*prog,.06+.04*prog,i%2?'#8fd0ff':'#bfe6ff',.92,4);
   }
   spr(c[0],c[1],c[2],r*2.4,'#8fd0ff',.35+.2*prog);
   if(!fast&&live)for(let i=0;i<4;i++){const tw=.5+.5*Math.sin(t*16+i*2);star(at3(c,[Math.cos(i*1.7),Math.sin(i*2.3)*.6,Math.sin(i*1.7)],.35+.2*prog),.1+.1*tw,.015,'#ffffff',.9*tw,t+i)}
   if(ready)ringUV(c,u,v,r*2.6,.03,'#e9fbff',.7,fast?12:20);
  }else if(id==='thermal'){
   orb('#e24a12','#9a1e06',1.05);
   const n=fast?3:6;
   for(let i=0;i<n;i++){
    const ph=((live?t*1.3:0)+i/n)%1,a=t*5+i*TAU/n,rr=r*(3.2-2.4*ph);
    spr(c[0]+(u[0]*Math.cos(a)+v[0]*Math.sin(a))*rr,c[1]+(u[1]*Math.cos(a)+v[1]*Math.sin(a))*rr+.2*ph,c[2]+(u[2]*Math.cos(a)+v[2]*Math.sin(a))*rr,.06+.05*ph,ph>.5?'#ff7a24':'#e83a0c',.9*Math.min(1,ph*3));
   }
   if(ready)for(let i=0;i<6;i++){
    const a=i*TAU/6+t*2,fl=.7+.3*Math.sin(t*22+i*2.3);
    cone([c[0]+Math.cos(a)*r*.9,c[1]+r*.4,c[2]+Math.sin(a)*r*.9],[c[0]+Math.cos(a)*r*.7,c[1]+r*(1.3+.9*fl),c[2]+Math.sin(a)*r*.7],r*.28,.01,i%2?'#ff9a30':'#ff9a30',.85,5);
   }
  }else if(id==='lumen'){
   orb('#ffd36a','#e8a830',.8);
   const L=.5+prog*1.1+(ready?.5:0);
   star(c,L,.045,'#fffbe0',.9,live?t*.9:0);
   star(c,L*.65,.035,'#ffd36a',.75,live?t*.9+Math.PI/4:Math.PI/4);
   const hues=['#ff6a6a','#7dff9a','#8a7aff'];
   for(let i=0;i<3;i++){const a=t*4+i*TAU/3;spr(c[0]+(u[0]*Math.cos(a)+v[0]*Math.sin(a))*r*2,c[1]+(u[1]*Math.cos(a)+v[1]*Math.sin(a))*r*2,c[2]+(u[2]*Math.cos(a)+v[2]*Math.sin(a))*r*2,.09,hues[i],.85)}
   if(ready)ringUV(c,u,v,r*2.6,.025,'#fffbe0',.7,fast?12:20);
  }else if(id==='volt'){
   orb('#9a5cff','#59b8ff',.9);
   const n=fast?3:3+Math.round(prog*3),frame=live?Math.floor(t*30):0;
   for(let i=0;i<n;i++){
    const a=rnd(frame+i*7.1,i)*TAU,el=(rnd(frame+3.3,i+5)-.5)*2.4,len=r*(2+2.5*prog),end={x:c[0]+Math.cos(a)*Math.cos(el)*len,y:c[1]+Math.sin(el)*len,z:c[2]+Math.sin(a)*Math.cos(el)*len};
    bolt({x:c[0],y:c[1],z:c[2]},end,frame*3.1+i*5.7,4,.35,.02,'#ffffff',i%2?'#9a5cff':'#fff27a',.9,false);
   }
   if(ready)ringUV(c,u,v,r*2.6,.03,'#c58bff',.7,fast?12:20);
  }
  return true;
 };

 // ---- the muzzle and impact recipes -------------------------------------------------------------------------------
 const dirOf=it=>it.dir||[0,0,1];
 const shotRecipes={
  muzzle:{life:.45,draw(it,t,k,q){
   const s=it.s,kind=it.kind||'tide',st=SHOT_STYLES[kind]||SHOT_STYLES.tide,P=st.palette,d=dirOf(it),[u,v]=basisOf(d);
   const c=[it.x,it.y,it.z],fade=1-k,e=out2(t/.3),flash=Math.max(0,1-t/.1),quiet=calm(),seg=lean()?12:18;
   const off=(a,f)=>[u[0]*Math.cos(a)*f+v[0]*Math.sin(a)*f,u[1]*Math.cos(a)*f+v[1]*Math.sin(a)*f,u[2]*Math.cos(a)*f+v[2]*Math.sin(a)*f];
   const fan=(i,spread)=>{const o=off(rnd(it.seed,i)*TAU,spread*(.4+.6*rnd(it.seed,i+9)));return unit(d[0]+o[0],d[1]+o[1],d[2]+o[2])};
   spr(c[0],c[1],c[2],(.5+.6*e)*s*(kind==='lumen'?1.7:1),kind==='thermal'?'#ffa23c':P.core,(quiet?.3:.85)*flash);   // Thermal's flash stays amber, the water would wash a cream one to yellow
   if(kind==='tide'){
    for(let i=0;i<3;i++){const tt=t-i*.05;if(tt<0)continue;const ee=out2(tt/.32);ringUV(at3(c,d,.3+ee*1.1+i*.15),u,v,(.22+.7*ee)*s*(1+i*.25),.07*s,i%2?P.body:P.core,.8*(1-ee),seg)}
    for(let i=0;i<Math.round(9*q);i++){const f=out2(t/.42)*(.5+1.3*rnd(it.seed,i+9))*s,o=off(rnd(it.seed,i)*TAU,f*.5);spr(c[0]+d[0]*f*1.5+o[0],c[1]+d[1]*f*1.5+o[1],c[2]+d[2]*f*1.5+o[2],.07*s,P.spark,.75*fade)}
   }else if(kind==='frost'){
    for(let i=0;i<Math.round(7*q);i++){const dir=fan(i,.7),len=(.35+.5*rnd(it.seed,i+3))*s*e;crystal(at3(c,d,.15),dir,len,.05*s,i%2?P.body:P.accent,.9*fade,4)}
    ringUV(at3(c,d,.5),u,v,(.3+.8*e)*s,.05*s,'#e9fbff',.6*fade,seg);
    for(let i=0;i<Math.round(6*q);i++){const dir=fan(i+20,1),f=(.3+1.2*rnd(it.seed,i+30))*e*s;star(at3(c,dir,f),.1*s,.015*s,'#ffffff',.9*fade*(.5+.5*Math.sin(t*30+i)),t*3+i)}
   }else if(kind==='thermal'){
    for(let i=0;i<Math.round(8*q);i++){const dir=fan(i,.9),f=out2(t/.45)*(.5+1.2*rnd(it.seed,i+9))*s,rise=.5*t*(1+rnd(it.seed,i+4));spr(c[0]+dir[0]*f,c[1]+dir[1]*f+rise,c[2]+dir[2]*f,.09*s,i%3?'#ff7a24':'#e83a0c',.9*fade)}
    puff(c[0]+d[0]*.5,c[1]+.3+t*.8,c[2]+d[2]*.5,(.3+.6*k)*s,'#c9d2d8',.28*fade);
    spr(c[0]+d[0]*.3,c[1],c[2]+d[2]*.3,.9*s*(1-k*.6),'#ff7a1c',.5*fade);
   }else if(kind==='lumen'){
    star(c,(1.6+.5*e)*s,.07*s,P.accent,.95*fade,0);
    star(c,(1.1+.3*e)*s,.05*s,P.glow,.8*fade,Math.PI/4);
    const hues=['#ff6a6a','#7dff9a','#8a7aff'];
    for(let i=0;i<3;i++)ringUV(at3(c,d,.4),u,v,(.35+.9*e)*s*(1+i*.08),.025*s,hues[i],.7*fade,seg);
   }else if(kind==='volt'){
    const frame=quiet?0:Math.floor(t*40);
    for(let i=0;i<Math.round(5*q);i++){const dir=fan(i+frame*3,1.5),len=(.7+.9*rnd(it.seed,i+frame))*s,end={x:c[0]+dir[0]*len,y:c[1]+dir[1]*len,z:c[2]+dir[2]*len};bolt({x:c[0],y:c[1],z:c[2]},end,it.seed+frame*3.7+i*2.9,4,.3,.03*s,'#ffffff',i%2?P.glow:P.body,.9*fade,true)}
    ringUV(c,u,v,(.3+.5*e)*s,.04*s,P.body,.6*fade,seg);
   }else if(kind==='breaker'){
    const gy=c[1]-.35;
    ring(c[0],gy,c[2],(.6+2*e)*s,(.35*(1-e)+.1)*s,0,'#c98a2e',.7*fade,seg+4);
    ring(c[0],gy+.05,c[2],(.5+1.5*e)*s,.1*s,0,'#aeb6bd',.8*fade,seg+4);
    for(let i=0;i<Math.round(5*q);i++){const a=i*TAU/5+rnd(it.seed,i)*.6,r2=(.8+1.6*e)*s;puff(c[0]+Math.cos(a)*r2,gy+.2+k*.6,c[2]+Math.sin(a)*r2,(.35+.5*k)*s,'#6b5a43',.4*fade)}
   }else if(kind==='arc'){
    const ph=out2(Math.min(1,t/.16)),rr=t<.16?(1.1-.8*ph)*s:(.3+1.2*out2((t-.16)/.3))*s;
    ringUV(at3(c,d,.3),u,v,rr,.07*s,P.body,.9*fade,seg);ringUV(at3(c,d,.3),u,v,rr*.7,.04*s,P.core,.7*fade,seg);
    const frame=quiet?0:Math.floor(t*30);
    for(let i=0;i<4;i++){const a=i*TAU/4+frame*.3,o=off(a,rr),end={x:c[0]+d[0]*.3+o[0]*1.4,y:c[1]+d[1]*.3+o[1]*1.4,z:c[2]+d[2]*.3+o[2]*1.4};bolt({x:c[0]+d[0]*.3+o[0],y:c[1]+d[1]*.3+o[1],z:c[2]+d[2]*.3+o[2]},end,it.seed+i*3.3+frame,3,.3,.03*s,P.core,P.body,.8*fade,false)}
   }
   lamp(it,c[0],c[1],c[2],6*s,st.light,1.3*(1-k)*(1-k),24*s);
  }},
  impact:{life:.66,draw(it,t,k,q){
   const s=it.s,kind=it.kind||'tide',st=SHOT_STYLES[kind==='ember'?'thermal':kind]||SHOT_STYLES.tide,P=st.palette,d=dirOf(it),[u,v]=basisOf(d),c=[it.x,it.y,it.z],fade=1-k,e=out2(t/.4),seg=lean()?12:18,quiet=calm();
   const flash=Math.max(0,1-t/.12);
   const dirs=(i,bias)=>{const a=rnd(it.seed,i)*TAU,el=rnd(it.seed,i+9)*2-1,o=[Math.cos(a)*Math.sqrt(1-el*el),el,Math.sin(a)*Math.sqrt(1-el*el)];return unit(o[0]+d[0]*bias,o[1]+d[1]*bias,o[2]+d[2]*bias)};
   spr(c[0],c[1],c[2],(.8+1.1*e)*s,kind==='ember'?'#ffa23c':P.core,(quiet?.3:.9)*flash);
   if(kind==='tide'){
    ringUV(c,u,v,(.3+1.3*e)*s,.1*s*(1-e)+.03,'#d8fbff',.8*fade,seg);
    ringUV(c,u,v,(.2+.8*out2((t-.05)/.4))*s,.05*s,'#ffffff',.6*fade,seg);
    for(let i=0;i<Math.round(10*q);i++){const dir=dirs(i,.6),f=e*(.6+1.1*rnd(it.seed,i+3))*s;spr(c[0]+dir[0]*f,c[1]+dir[1]*f+.2*t,c[2]+dir[2]*f,.08*s,i%2?'#ffffff':P.body,.8*fade)}
   }else if(kind==='frost'){
    for(let i=0;i<Math.round(9*q);i++){const dir=dirs(i,.8),f=e*(.25+.5*rnd(it.seed,i+3))*s;crystal(at3(c,dir,f*.4),dir,(.3+.5*rnd(it.seed,i+5))*s*Math.min(1,t/.14),.055*s,i%2?P.body:P.accent,.95*fade,4)}
    ringUV(c,u,v,(.3+1.2*e)*s,.05*s,'#e9fbff',.7*fade,seg);
    for(let i=0;i<Math.round(8*q);i++){const dir=dirs(i+30,0),f=e*(.4+1.1*rnd(it.seed,i+13))*s;star(at3(c,dir,f),.11*s,.016*s,'#ffffff',.9*fade*(.5+.5*Math.sin(t*34+i)),t*4+i)}
    puff(c[0],c[1],c[2],(.5+1*k)*s,'#cdefff',.22*fade);
   }else if(kind==='ember'){
    ringUV(c,u,v,(.3+1.1*e)*s,.12*s*(1-e)+.03,'#ff5a14',.8*fade,seg);
    for(let i=0;i<Math.round(14*q);i++){const dir=dirs(i,.9),f=out2(t/.5)*(.7+1.8*rnd(it.seed,i+3))*s,heat=1-k*(.8+.3*rnd(it.seed,i+6));spr(c[0]+dir[0]*f,c[1]+dir[1]*f+.9*t*t+.3*t,c[2]+dir[2]*f,.2*s*(.6+.6*heat),heat>.6?'#ff7a24':heat>.3?'#e83a0c':'#901a04',.95*Math.max(0,heat))}
    for(let i=0;i<3;i++)puff(c[0]+(rnd(it.seed,i+50)-.5)*.6*s,c[1]+.2+(.4+k*2.2)*(1+i*.3)*s,c[2]+(rnd(it.seed,i+60)-.5)*.6*s,(.4+.7*k)*s,'#c9d2d8',.34*fade);
    spr(c[0],c[1],c[2],1.9*s*(1-k*.5),'#ff4a10',.55*fade);
    spr(c[0],c[1],c[2],.8*s*(1-k*.5),'#ff9a30',.7*fade);
   }else if(kind==='volt'){
    const frame=quiet?0:Math.floor(t*30);
    for(let i=0;i<Math.round(6*q);i++){const dir=dirs(i,.5),len=(.7+1.1*rnd(it.seed,i+3))*s*Math.min(1,t/.08);bolt({x:c[0],y:c[1],z:c[2]},{x:c[0]+dir[0]*len,y:c[1]+dir[1]*len,z:c[2]+dir[2]*len},it.seed+i*3.1+frame,4,.35,.035*s,P.core,P.glow,.9*fade,i<2)}
    ringUV(c,u,v,(.3+1.2*e)*s,.06*s,P.body,.75*fade,seg);
    for(let i=0;i<Math.round(8*q);i++){const dir=dirs(i+30,0),f=e*(.5+1.2*rnd(it.seed,i+13))*s;spr(c[0]+dir[0]*f,c[1]+dir[1]*f,c[2]+dir[2]*f,.09*s,i%2?P.spark:P.accent,.9*fade)}
    spr(c[0],c[1],c[2],1.5*s*(1-k*.5),P.glow,.4*fade);
   }else{  // lumen
    for(let i=0;i<4;i++)star(c,(1.7+.8*e)*s*(i%2?.7:1),.06*s,i%2?P.glow:P.accent,.9*fade,i*Math.PI/8+t*.6);
    const hues=['#ff6a6a','#7dff9a','#8a7aff'];
    for(let i=0;i<3;i++)ringUV(c,u,v,(.3+1.4*e)*s*(.9+i*.1),.03*s,hues[i],.7*fade,seg);
   }
   lamp(it,c[0],c[1],c[2],6*s,st.light,1.5*(1-k)*(1-k),26*s);
  }},
  // Charged Frost: a ring of ice and crystals that bloom outward and shatter.
  frostNova:{life:1.1,draw(it,t,k,q){
   const s=it.s,R=4.6*s,x=it.x,y=it.y,z=it.z,e=out3(Math.min(1,t/.55)),seg=lean()?16:26,quiet=calm(),fade=1-k;
   const flash=Math.max(0,1-t/.2);
   spr(x,y,z,(2.2+2*(1-flash))*s,'#e9fbff',(quiet?.3:.9)*flash);
   spr(x,y,z,(2+1.4*k)*s,'#8fd0ff',.3*fade*fade);
   ring(x,y,z,R*e,(.25+.4*(1-e))*s,0,'#cdefff',.8*(1-e*e),seg);
   ring(x,y-.1*s,z,R*.72*out3(Math.max(0,t-.08)/.5),.14*s,0,'#ffffff',.75*(1-out2(Math.max(0,t-.08)/.5)),seg);
   ring(x,y,z,R*.9*e,.12*s,1,'#9fdcff',.5*(1-e),seg);
   const n=Math.round(15*q);
   for(let i=0;i<n;i++){
    const a=i*2.399+rnd(it.seed,i)*.4,rr=R*(.35+.6*rnd(it.seed,i+3)),delay=rr/R*.45,g=Math.max(0,Math.min(1,(t-delay)/.22));
    if(g<=0)continue;
    const life=Math.max(0,Math.min(1,(t-.55)/.5)),alpha=.95*(1-life*life),tilt=.35*(1+rnd(it.seed,i+7));
    const dir=unit(Math.cos(a)*tilt,1,Math.sin(a)*tilt),len=(.9+1.4*rnd(it.seed,i+11))*s*out2(g)*(1-.3*life);
    crystal([x+Math.cos(a)*rr,y-.35*s,z+Math.sin(a)*rr],dir,len,(.14+.08*rnd(it.seed,i+13))*s,i%3?'#cdefff':'#9fdcff',alpha,5);
    if(g<1&&!quiet)spr(x+Math.cos(a)*rr,y-.2*s+len*.5,z+Math.sin(a)*rr,.3*s,'#ffffff',.5*(1-g));
   }
   const m=Math.round(14*q);
   for(let i=0;i<m;i++){const a=rnd(it.seed,i+60)*TAU,rr=R*rnd(it.seed,i+70)*Math.min(1,t*2),tw=.5+.5*Math.sin(t*26+i*3.1);star([x+Math.cos(a)*rr,y+(.2+rnd(it.seed,i+80)*1.4+t*.5)*s,z+Math.sin(a)*rr],.16*s,.02*s,'#ffffff',.9*tw*fade,t*2+i)}
   if(!lean())for(let i=0;i<5;i++){const a=i*1.256+it.seed;puff(x+Math.cos(a)*R*.5*e,y+.2*s+t*.3,z+Math.sin(a)*R*.5*e,(.7+.8*k)*s,'#bfe8ff',.2*fade)}
   lamp(it,x,y,z,16*s,[.6,.85,1],2*(1-k)*(1-k),50*s);
  }},
  // Charged Thermal: a ring of fire erupts round Sola with a central column and thrown lava.
  emberRing:{life:1.25,draw(it,t,k,q){
   const s=it.s,R=6*s,x=it.x,y=it.y,z=it.z,e=out2(Math.min(1,t/.6)),seg=lean()?16:26,quiet=calm(),fade=1-k;
   const flash=Math.max(0,1-t/.22);
   spr(x,y,z,(2.4+2.2*(1-flash))*s,'#ff9a30',(quiet?.3:.9)*flash);
   ring(x,y-.2*s,z,R*e,(.35+.6*(1-e))*s,0,'#ff5a14',.8*(1-e*e),seg);
   ring(x,y-.15*s,z,R*.7*e,.2*s,0,'#ff7a1c',.7*(1-e),seg);
   ring(x,y,z,R*e,.1*s,1,'#ff5014',.45*(1-e),seg);
   // central eruption column
   const col=Math.min(1,t/.35)*(1-k)*(1-k);
   for(let j=0;j<5;j++)spr(x,y+(.5+j*.8)*s*Math.min(1,t/.4),z,(1.9-j*.24)*s,j<2?'#ff9a30':j<4?'#ff5014':'#ff4a10',.55*col);
   // tongues of flame stand along the ring
   const n=Math.round(24*q);
   for(let i=0;i<n;i++){
    const a=i*TAU/n+rnd(it.seed,i)*.2,rr=R*e*(.88+.12*rnd(it.seed,i+3)),g=Math.max(0,1-Math.max(0,t-.5)/.7)*Math.min(1,t/.12);
    if(g<=0)continue;
    const fl=quiet?1:.7+.3*Math.sin(t*26+i*2.3),h=(1+1.3*rnd(it.seed,i+5))*s*fl*g*(1-.35*e),bx=x+Math.cos(a)*rr,bz=z+Math.sin(a)*rr,by=y-.25*s;
    cone([bx,by,bz],[bx+Math.cos(a)*.2*s*e,by+h*1.5,bz+Math.sin(a)*.2*s*e],.15*s*g,.01,i%3?'#ff4410':'#ff3008',.75*g,5);
    cone([bx,by,bz],[bx,by+h*1.05,bz],.08*s*g,.008,'#ff7a1c',.75*g,4);
    if(!lean()&&i%3===0)spr(bx,by+h*.4,bz,.55*s,'#ff7a1c',.35*g);
   }
   // thrown lava
   const m=Math.round(14*q);
   for(let i=0;i<m;i++){
    const tt=t-rnd(it.seed,i)*.2;if(tt<0)continue;
    const a=rnd(it.seed,i+11)*TAU,v0=(4+7*rnd(it.seed,i+21))*s,dist=v0*(1-Math.exp(-2*tt))/2,up=(2+3*rnd(it.seed,i+31))*s*tt-3*s*tt*tt;
    const heat=Math.max(0,1-tt/(1+.5*rnd(it.seed,i+41)));if(heat<=0)continue;
    spr(x+Math.cos(a)*dist,y+up,z+Math.sin(a)*dist,.2*s,heat>.6?'#ff9a30':heat>.3?'#e83a0c':'#901a04',.95*Math.min(1,heat*2));
   }
   if(!lean()&&t>.3)for(let i=0;i<5;i++){const a=rnd(it.seed,i+90)*TAU,u2=Math.min(1,(t-.3)/.9);puff(x+Math.cos(a)*R*.5*u2,y+(1+3*rnd(it.seed,i+95))*s*u2,z+Math.sin(a)*R*.5*u2,(.8+1.2*u2)*s,'#c9d2d8',.28*(1-u2))}
   lamp(it,x,y+1,z,22*s,[1,.45,.12],2.4*(1-k)*(1-k),70*s);
  }},
  // Charged Lumen: a blinding flash, an expanding shell of light with rainbow edges and a ray fan along the aim.
  lumenShell:{life:1,draw(it,t,k,q){
   const s=it.s,R=8*s,x=it.x,y=it.y,z=it.z,c=[x,y,z],e=out3(Math.min(1,t/.6)),seg=lean()?14:22,quiet=calm(),fade=1-k,d=dirOf(it);
   const flash=Math.max(0,1-t/.3);
   spr(x,y,z,(3+3.6*(1-flash))*s,'#ffffff',(quiet?.25:.8)*flash);
   spr(x,y,z,(2.4+2.4*e)*s,'#ffd36a',.3*fade*fade);
   const rays=Math.round(12*q);
   for(let i=0;i<rays;i++)star(c,(2.4+4.2*e)*s*(i%2?.6:1),.12*s*fade,i%3?'#fffbe0':'#ffd36a',.7*fade*Math.min(1,t/.05+.2),i*Math.PI/rays+(quiet?0:t*.4));
   const hues=['#ff6a6a','#7dff9a','#8a7aff'];
   const [u,v]=basisOf(d);
   for(let i=0;i<3;i++){
    const rr=R*e*(.9+i*.1);
    ringUV(c,u,v,rr*.5,.08*s,hues[i],.7*(1-e*e),seg);
    ring(x,y,z,rr,.12*s,0,hues[i],.55*(1-e*e),seg);
   }
   ring(x,y,z,R*e,.22*s*(1-e)+.05,0,'#fffbe0',.8*(1-e*e),seg);
   ring(x,y,z,R*e*.96,.1*s,1,'#ffffff',.6*(1-e),seg);
   // ray fan along the aim
   const fan=Math.round(5*q);
   for(let i=0;i<fan;i++){
    const o=(i-(fan-1)/2)*.22,dir=unit(d[0]+u[0]*o,d[1]+u[1]*o,d[2]+u[2]*o),len=R*1.4*e;
    cone(c,at3(c,dir,len),.04*s,.2*s,i%2?'#fff1b0':'#ffffff',.3*fade,4);
   }
   const m=Math.round(18*q);
   for(let i=0;i<m;i++){const th=rnd(it.seed,i)*TAU,ph=Math.acos(2*rnd(it.seed,i+9)-1),dist=R*e*(.4+.6*rnd(it.seed,i+19));spr(x+Math.sin(ph)*Math.cos(th)*dist,y+Math.cos(ph)*dist,z+Math.sin(ph)*Math.sin(th)*dist,.2*s,i%3?'#fff6c8':hues[i%3],.9*fade*(.5+.5*Math.sin(t*24+i)))}
   lamp(it,x,y,z,40*s,[1,.92,.6],2.3*(1-k)*(1-k),110*s);
  }},
  // Charged Volt: a shockwave ring and a web of lightning between nodes on an expanding sphere.
  voltWeb:{life:.95,draw(it,t,k,q){
   const s=it.s,R=12*s,x=it.x,y=it.y,z=it.z,e=out3(Math.min(1,t/.5)),seg=lean()?16:26,quiet=calm(),fade=1-k;
   const frame=quiet?0:Math.floor(t*30),flash=Math.max(0,1-t/.2);
   spr(x,y,z,(2.4+2.4*(1-flash))*s,'#fff3a8',(quiet?.3:.95)*flash);
   spr(x,y,z,(2+1*k)*s,'#9a5cff',.45*fade);
   ring(x,y,z,R*e,(.3+.6*(1-e))*s,0,'#ffe36a',.85*(1-e*e),seg);
   ring(x,y,z,R*.8*out3(Math.max(0,t-.08)/.5),.16*s,0,'#9a5cff',.75*(1-out2(Math.max(0,t-.08)/.5)),seg);
   ring(x,y,z,R*.9*e,.12*s,1,'#c58bff',.5*(1-e),seg);
   const N=lean()?6:9,node=[];
   for(let i=0;i<N;i++){
    const a=i*TAU/N+rnd(it.seed,i)*.3,el=(rnd(it.seed,i+9)-.5)*1.1,rr=R*.82*e;
    node.push({x:x+Math.cos(a)*Math.cos(el)*rr,y:y+Math.sin(el)*rr*.8,z:z+Math.sin(a)*Math.cos(el)*rr});
   }
   const live=t<.6,f1=1-Math.max(0,t-.15)/.75;
   if(live&&f1>0){
    const C={x,y,z};
    for(let i=0;i<N;i++){
     bolt(C,node[i],it.seed+frame*5.3+i*2.1,5,.2,.038*s,'#ffffff',i%2?'#9a5cff':'#fff27a',.9*f1,true);
     if(!quiet&&frame>0&&!lean())bolt(C,node[i],it.seed+(frame-1)*5.3+i*2.1,5,.2,.03*s,'#c58bff','#9a5cff',.35*f1,false);
     bolt(node[i],node[(i+1)%N],it.seed+frame*3.7+i*4.9,4,.16,.035*s,'#e9ffff','#c58bff',.8*f1,false);
     spr(node[i].x,node[i].y,node[i].z,.5*s,'#fff3a8',.8*f1);
    }
   }
   lamp(it,x,y,z,24*s,[.85,.75,1],2.4*(1-k)*(1-k),80*s);
  }},
  // Breaker slam: fracture lines radiate over a disc, dust and debris are thrown outward.
  breakerSlam:{life:1,draw(it,t,k,q){
   const s=it.s,R=4*s,x=it.x,y=it.y,z=it.z,e=out3(Math.min(1,t/.45)),quiet=calm(),fade=1-k,gy=y-.45*s;
   const flash=Math.max(0,1-t/.14);
   spr(x,y,z,(1.2+1.2*(1-flash))*s,'#e6edf0',(quiet?.3:.85)*flash);
   // fracture lines
   const n=Math.round(9*q),grow=out2(Math.min(1,t/.3));
   for(let i=0;i<n;i++){
    const a=i*TAU/n+rnd(it.seed,i)*.5,len=R*(.7+.5*rnd(it.seed,i+3))*grow,end={x:x+Math.cos(a)*len,y:gy,z:z+Math.sin(a)*len};
    const pts=jag({x:x+Math.cos(a)*.5*s,y:gy,z:z+Math.sin(a)*.5*s},end,it.seed+i*3.3,6,.12);
    for(let j=0;j<6;j++){tube(pts[j],pts[j+1],.1*s,'#2a1f14',.85*fade);tube(pts[j],pts[j+1],.05*s,'#ffb23a',(.95-j*.08)*fade)}
    if(i%2===0&&!lean()){const m=pts[3],ang=a+.8*(i%4?1:-1),f2={x:m[0]+Math.cos(ang)*len*.28,y:gy,z:m[2]+Math.sin(ang)*len*.28};tube(m,[f2.x,f2.y,f2.z],.04*s,'#2a1f14',.8*fade)}
   }
   // dust ring, heavy and dirty
   const seg=lean()?16:26;
   ring(x,gy,z,R*1.15*e,(.4+.5*(1-e))*s,0,'#6b5a43',.5*(1-e),seg);
   for(let i=0;i<Math.round(9*q);i++){const a=i*TAU/9+rnd(it.seed,i+20)*.4,rr=R*(.5+.7*e)*(.8+.3*rnd(it.seed,i+23));puff(x+Math.cos(a)*rr,gy+.15*s+k*1.1*s,z+Math.sin(a)*rr,(.5+.7*k)*s,i%3?'#7a6a52':'#4a4234',.5*fade)}
   // debris
   const m=Math.round(16*q);
   for(let i=0;i<m;i++){
    const tt=t-rnd(it.seed,i)*.08;if(tt<0)continue;
    const a=rnd(it.seed,i+11)*TAU,v0=(3+6*rnd(it.seed,i+21))*s,dist=v0*(1-Math.exp(-2.4*tt))/2.4,up=(2.4+3*rnd(it.seed,i+31))*s*tt-4*s*tt*tt;
    chunk(x+Math.cos(a)*dist,gy+Math.max(-.3*s,up),z+Math.sin(a)*dist,(.07+.08*rnd(it.seed,i+41))*s,i%3?'#8a7a5c':'#aeb6bd',.95*fade);
   }
   lamp(it,x,y,z,16*s,[1,.66,.3],1.8*(1-k)*(1-k),48*s);
  }},
  // Breaker quake: the slam shakes the seabed. Staggered dust rings run out along the floor (y is the floor height), rocks
  // bounce and settle, short cracks glint. kind 'water' (far above the floor): only a pale pressure tremor, no rocks.
  quake:{life:1.2,draw(it,t,k,q){
   const s=it.s,R=6.5*s,x=it.x,y=it.y,z=it.z,quiet=calm(),fade=1-k,seg=lean()?18:30,water=it.kind==='water';
   for(let i=0;i<3;i++){
    const tt=t-i*.13;if(tt<=0)continue;
    const e=out3(Math.min(1,tt/.75)),a=(1-e)*(1-e);
    ring(x,y+.05*i,z,R*(.25+.85*e)*(1-.12*i),(.35+.5*(1-e))*s,0,water?'#9fb8c4':i===1?'#a08a62':'#6b5a43',(water?.35:.6)*a,seg);
   }
   if(water){lamp(it,x,y,z,8*s,[.6,.7,.8],.5*(1-k),24*s);return}
   // dust billowing at the ring front
   const front=R*(.25+.85*out3(Math.min(1,t/.75))),n=Math.round(12*q);
   for(let i=0;i<n;i++){const a=i*TAU/n+rnd(it.seed,i)*.5,rr=front*(.85+.25*rnd(it.seed,i+3));puff(x+Math.cos(a)*rr,y+.2*s+k*1.3*s*(.5+rnd(it.seed,i+5)),z+Math.sin(a)*rr,(.45+.8*k)*s,i%3?'#7a6a52':'#5a4e3e',.42*fade)}
   // bouncing debris: decaying hops outward from the centre
   const m=Math.round(14*q);
   for(let i=0;i<m;i++){
    const tt=t-.05-rnd(it.seed,i+60)*.2;if(tt<0)continue;
    const a=rnd(it.seed,i+11)*TAU,dist=(1.2+R*.7*rnd(it.seed,i+21))*out2(Math.min(1,tt/.9)),hop=quiet?0:Math.abs(Math.sin(tt*9+rnd(it.seed,i+31)*2))*Math.exp(-tt*3.2)*(.6+.8*rnd(it.seed,i+41))*s;
    chunk(x+Math.cos(a)*dist,y+.08*s+hop,z+Math.sin(a)*dist,(.06+.1*rnd(it.seed,i+51))*s,i%3?'#8a7a5c':'#5e5446',.95*fade);
   }
   // short cracks glinting in the floor
   const cracks=Math.round(6*q),grow=out2(Math.min(1,t/.35));
   for(let i=0;i<cracks;i++){
    const a=i*TAU/cracks+rnd(it.seed,i+70)*.6,r0=R*.3,len=R*(.25+.25*rnd(it.seed,i+73))*grow;
    const pts=jag({x:x+Math.cos(a)*r0,y:y+.04,z:z+Math.sin(a)*r0},{x:x+Math.cos(a)*(r0+len),y:y+.04,z:z+Math.sin(a)*(r0+len)},it.seed+i*2.7,4,.15);
    for(let j=0;j<4;j++)tube(pts[j],pts[j+1],.05*s,'#ffb23a',.7*fade*(1-j*.15));
   }
   lamp(it,x,y+1,z,10*s,[1,.62,.3],.9*(1-k)*(1-k),30*s);
  }}
 };
 Object.assign(recipes,shotRecipes);

 // ---- firing: muzzle effect, camera feel, Sola's own body pulse -----------------------------------------------------
 api.shot.fire=function(id,heavy=false,aim=null){
  const st=SHOT_STYLES[id];
  if(!st||typeof p==='undefined'||!p)return false;
  const n=aim&&Number.isFinite(aim.dx)?unit(aim.dx,aim.dy,aim.dz):unit(p.dx||0,p.dy||0,p.dz||1);
  api.shot.state={id,heavy:!!heavy,at:T(),dur:heavy?.7:.45,dir:n};
  const reach=id==='breaker'?0:1.45;
  api.play('muzzle',p.x+n[0]*reach,p.y+n[1]*reach+(id==='breaker'?0:.05),p.z+n[2]*reach,{kind:id,dir:n,scale:heavy?1.5:1});
  if(!calm()){
   const cm=heavy?st.cam.charged:st.cam.tap;
   try{
    if(cm.shake>0&&typeof impact==='number')impact=Math.max(impact,cm.shake);
    if(cm.punch>0&&typeof feel==='object'&&feel)feel.punch=Math.max(feel.punch,cm.punch);
   }catch{}
  }
  return true;
 };
 api.shot.impact=function(kind,x,y,z,dx,dy,dz,power=1){
  if(!SHOT_STYLES[kind==='ember'?'thermal':kind])return null;
  const n=unit(-dx,-dy,-dz);
  return api.play('impact',x,y,z,{kind,dir:n,scale:Math.max(.5,power)});
 };
 api.shot.hero=function(name,x,y,z,scale,dir){return api.play(name,x,y,z,{scale,dir})};
 // 0..1 how strongly the last shot still glows on Sola.
 api.shot.glowAmount=function(){
  const st=api.shot.state;if(!st)return 0;
  const age=T()-st.at;if(!(age>=0&&age<st.dur))return 0;
  const u=age/st.dur;return (1-u)*(1-u)*(calm()?.25:1);
 };
 // Additive body tint (r,g,b) for the skinned model while the shot glows.
 api.shot.bodyTint=function(){
  const st=api.shot.state,k=api.shot.glowAmount();
  if(!st||k<=.01)return null;
  const t=SHOT_STYLES[st.id].body.tint,boost=st.heavy?1.5:1;
  return [t[0]*k*boost,t[1]*k*boost,t[2]*k*boost];
 };
 // Bone offsets added to Sola's pose (rigPose calls this next to healPose).
 api.shot.pose=function(A){
  const st=api.shot.state;if(!st||calm())return;
  const age=T()-st.at;if(!(age>=0&&age<st.dur))return;
  const sty=SHOT_STYLES[st.id],u=age/st.dur,k=Math.sin(Math.PI*Math.min(1,u*1.15))*(st.heavy?1.35:1)*(1-u*.3),sh=sty.body.shudder?Math.sin(age*70):1;
  for(const bone in sty.body.pose){const o=sty.body.pose[bone];for(let i=0;i<3;i++)if(o[i])A[3*bone+i]+=o[i]*k*sh}
 };
 // Aura round Sola while a shot glows: a halo, plus a per-rig accent.
 api.shot.drawSelf=function(){
  const st=api.shot.state,k=api.shot.glowAmount();
  if(!st||k<=.02||typeof p==='undefined'||!p)return;
  const sty=SHOT_STYLES[st.id],P=sty.palette,boost=st.heavy?1.4:1,id=st.id;
  spr(p.x,p.y+.1,p.z,(1.5+.5*(1-k))*boost*sty.body.aura,P.glow,.38*k);
  spr(p.x+st.dir[0]*.9,p.y+st.dir[1]*.9+.05,p.z+st.dir[2]*.9,.55*boost,P.core,.5*k);
  if(calm())return;
  const fr=Math.floor(T()*30);
  if(id==='volt'&&!lean()){
   for(let i=0;i<3;i++){
    const a=rnd(fr,i)*TAU,el=(rnd(fr+3,i)-.5)*1.2,e1={x:p.x+Math.cos(a)*Math.cos(el)*1.3,y:p.y+Math.sin(el)*1.3,z:p.z+Math.sin(a)*Math.cos(el)*1.3};
    bolt({x:p.x,y:p.y,z:p.z},e1,fr*2.3+i*4.1,4,.3,.025,'#ffffff','#9a5cff',.85*k,false);
   }
  }else if(id==='frost'&&!lean()){
   for(let i=0;i<4;i++){const a=T()*1.5+i*1.57;star([p.x+Math.cos(a)*.9,p.y+.2+Math.sin(a*2)*.3,p.z+Math.sin(a)*.9],.14,.02,'#ffffff',.9*k,T()*2+i)}
  }else if(id==='thermal'){
   for(let i=0;i<4;i++){const a=i*1.57+T();spr(p.x+Math.cos(a)*.7,p.y+.3+k*.5*(i%2)+.2*Math.sin(T()*8+i),p.z+Math.sin(a)*.7,.12,i%2?'#ff7a24':'#e83a0c',.85*k)}
  }else if(id==='lumen'){
   star([p.x,p.y+.35,p.z],1.2*k*boost,.05,'#fffbe0',.7*k,T()*.8);
  }else if(id==='breaker'){
   ring(p.x,p.y-.4,p.z,1.2+1.6*(1-k),.18,0,'#c98a2e',.5*k,lean()?14:22);
  }else if(id==='arc'){
   ringUV([p.x,p.y,p.z],...basisOf(st.dir),1.1+.7*(1-k),.05,'#35f0b8',.6*k,lean()?14:20);
  }else if(id==='tide'){
   ringUV([p.x+st.dir[0]*.4,p.y+st.dir[1]*.4,p.z+st.dir[2]*.4],...basisOf(st.dir),.7+.9*(1-k),.05,'#9fefff',.6*k,lean()?14:20);
  }
 };
 api.shot.reset=function(){api.shot.state=null};
 api.effects=Object.keys(recipes);

 // The scale may be a number or an [x,y,z] array; the size of a procedural effect is the first value.
 function procSpawn(name,x,y,z,opts){
  const rec=recipes[name];
  if(!rec||!procOn())return null;
  for(let i=fx.length-1;i>=0;i--)if(!fx[i].exists)fx.splice(i,1);
  if(fx.length>=api.maxProc){api.stats.procDropped++;return null}
  const o=opts||{},s=Array.isArray(o.scale)?o.scale[0]:o.scale;
  const it={name,id:++fxId,x,y,z,t:0,life:rec.life,s:Number.isFinite(s)&&s>0?s:1,seed:(fxId*7.13+x*.31+z*.17)%97,exists:true,
   color:typeof o.color==='string'&&/^#[0-9a-f]{6}$/i.test(o.color)?o.color:null,
   kind:typeof o.kind==='string'?o.kind:null,dir:Array.isArray(o.dir)&&o.dir.length===3&&o.dir.every(Number.isFinite)?o.dir.slice():null,
   to:o.to&&Number.isFinite(o.to.x)?{x:o.to.x,y:o.to.y,z:o.to.z}:null,speed:Number.isFinite(o.speed)&&o.speed>0?o.speed:1,
   stop(){this.exists=false}};
  fx.push(it);api.stats.proc++;
  return it;
 }
 // Called from the presentation pass, after the actors. Advances the clock from the game's own `time` (so pausing freezes
 // effects) and draws every live effect. Cheap when nothing is alive.
 api.drawFx=function(){
  const now=typeof time==='number'?time:typeof performance!=='undefined'?performance.now()/1000:0;
  const dt=fxClock===null?0:Math.max(0,Math.min(.1,now-fxClock));fxClock=now;
  if(!fx.length)return 0;
  const q=lean()?.5:1;let drawn=0;
  for(const it of fx){
   if(!it.exists)continue;
   it.t+=dt*it.speed;
   if(it.t>=it.life){it.exists=false;continue}
   if(typeof cam==='object'&&cam&&Math.hypot(it.x-cam.x,it.y-cam.y,it.z-cam.z)>(it.name==='eruption'?260:150))continue;
   recipes[it.name].draw(it,it.t,it.t/it.life,q);drawn++;
  }
  for(let i=fx.length-1;i>=0;i--)if(!fx[i].exists)fx.splice(i,1);
  return drawn;
 };
 api.clearFx=function(){for(const it of fx)it.exists=false;fx.length=0};
 api.fxCount=()=>fx.length;
 api.proceduralOn=procOn;

 return api;
})();
// Per-rig F shot signatures (palettes, projectile and burst drawing, body pulse): see the block above.
const shotFx=vfx.shot;
