'use strict';
// =============================================================================
//  COMBAT SOUND (sound overhaul, package 3): attacks, suits, weapons, projectiles, impacts.
//
//  Everything here is procedural (no audio files) and built on the engine contract of sfx.js / sfx-dsp.js:
//    sfxRegister(name,{dur,variants,bus,range,gain,priority,cooldown,maxVoices,loop,stereo,rateJitter,synth(rng,variant,dsp,spec)})
//    sfx(name,pos|null,opts)  /  sfxEmit(id,name,pos,opts)  /  sfxStop(id,fade)  /  sfxDuck(bus,amount,seconds)
//  Part 1 registers the sounds (layered: transient + body + tail + sub, 2-4 variants each, stereo where it helps).
//  Part 2 is the trigger layer: global cs* functions that the game files call behind typeof guards
//  (weapons.js, combat.js, suits.js, volley.js, shield.js, giants.js, heat.js, tunnels.js, fauna.js, engine.js).
//  A hook that returns true has produced sound; false makes the caller fall back to the old foley.
//
//  Sound families (names are `cmb.*`; a few legacy foley names are overridden so older call sites improve too):
//    cmb.<suit>.fire|heavy|charge, cmb.arc.hop, cmb.volt.hop    per-suit weapon shots, charged release, charge loops
//    cmb.suit.<id>, cmb.hum.<id>, cmb.suit.found                  suit change assemblies, equip hum, rig found
//    cmb.dry, cmb.charge.ping, cmb.whip, cmb.whip.hit, cmb.sprint
//    cmb.proj.<kind>, cmb.nearmiss, cmb.hit.<material>[Heavy]     flights and surface hits, tick and kill confirmations
//    cmb.foe.*, cmb.boom.*, cmb.status.*, cmb.world.*, cmb.mussel.*
// =============================================================================
(function(){
 if(typeof sfxRegister!=='function'||typeof dsp==='undefined')return;
 const D=dsp,TAU=Math.PI*2;
 const J=(rng,amt=.07)=>1+(rng()*2-1)*amt;          // multiplicative jitter around 1
 const dc=b=>{D.dc(b);return b};
 // Finish: remove DC, edge fades, then normalise to the sound's own peak. Handles mono or [L,R].
 function finish(b,o){
  if(Array.isArray(b)){b=[b[0],b[1]]}
  D.dc(b);D.fade(b,.002,o.loop?0:Math.min(.03,(o.dur||.3)*.08));
  D.norm(b,o.peak||.86);
  return b;
 }
 // Register with defaults. `build(b,rng,v,o)` fills (and returns) a buffer of o.dur seconds; it may return [L,R].
 function def(name,o,build){
  const spec={variants:3,bus:'sfx',range:70,gain:1,priority:5,cooldown:0,maxVoices:4,rateJitter:.03,...o};
  spec.synth=(rng,variant,dspRef)=>{
   // Loops are returned at their full length: the engine crossfades the seam itself (sfx.js loopFade).
   const b=D.buf(spec.dur);
   let out=build(b,rng,variant,spec)||b;
   // Keep every buffer exactly as long as its declared duration (reverb tails are trimmed, short ones padded).
   const want=Math.round(spec.dur*D.rate),fit=c=>c.length===want?c:(c.length>want?c.slice(0,want):D.pad(c,(want-c.length)/D.rate));
   out=Array.isArray(out)?[fit(out[0]),fit(out[1])]:fit(out);
   return finish(out,spec);
  };
  sfxRegister(name,spec);
 }
 // ---- small building blocks -----------------------------------------------------------------
 // Pitch-swept sub boom (fast start). tau is the envelope time constant.
 const boom=(b,t,f0,f1,d,tau,a=1)=>D.sine(b,{t,d,f:[f0,f1,.45],a,env:tau});
 // Rubble / gravel scatter.
 const rubble=(b,rng,t,d,a,f=[300,2600],rate=[90,10])=>D.grains(b,{t,d,a,rng,kind:'noise',f,rate,len:[.004,.02],amp:[.3,1],env:'fall'});
 // Bubble cloud: dense at first, thinning out. fmin/fmax in Hz.
 const cloud=(b,rng,t,d,a,fmin=350,fmax=2400,rate=[70,8])=>D.bubbles(b,{t,d,a,rng,fmin,fmax,rate,env:'fall'});
 // A noise swell/whoosh: bandpass noise sweeping from f0 to f1.
 const whoosh=(b,rng,t,d,a,f0,f1,q=1.1,env='swell')=>D.fnoise(b,{type:'bandpass',f:[f0,f1],q,t,d,a,rng,env});
 // Electrical crackle: random clicks plus ticking grains.
 const crackle=(b,rng,t,d,a,f=[1800,9000],rate=[160,20])=>{D.grains(b,{t,d,a,rng,kind:'click',f,rate,len:[.0006,.0015],amp:[.4,1],env:'fall'});D.grains(b,{t,d,a:a*.5,rng,kind:'tick',f,rate:[rate[0]*.35,rate[1]*.35],len:[.002,.006],amp:[.3,.8],env:'fall'})};
 // Zap: a saw sweep folded and filtered (FM + waveshaper recipe for electricity).
 const zap=(b,rng,t,d,f0,f1,a=1,drive=3)=>{
  const z=D.buf(d+.02);
  D.osc(z,{type:'saw',f:[f0,f1,.6],d,a:.8,env:'fall',fm:{r:3.01,i:3,decay:d*.5}});
  D.shape(z,{type:'fold',drive});D.filter(z,{type:'highpass',f:350,order:2});D.filter(z,{type:'lowpass',f:[9000,2200],order:1});
  D.mix(b,z,{t,gain:a*.7});
 };
 // A short struck tick (attack transient): damped sine plus a noise puff.
 const tick=(b,rng,t,f,a=.6,len=.008)=>{D.click(b,{t,f,len,a});D.fnoise(b,{type:'highpass',f:3000,t,d:.006,a:a*.5,rng,env:'fall'})};
 // Widen a mono bed into stereo with light haas + width.
 const wide=(m,w=1.5,haas=7)=>D.stereo(m,{haas,width:w});
 // Light reverb on a buffer, keeping the original length.
 const room=(b,decay=.5,mix=.18)=>{const r=D.reverb(b,{decay,mix,damp:.5});return r.length>b.length?r.slice(0,b.length):r};

 // =========================================================================================
 //  1. PER-SUIT WEAPON SOUNDS
 // =========================================================================================
 // --- TIDE: pressurised water jet -------------------------------------------------------------
 def('cmb.tide.fire',{warm:true,dur:.46,variants:4,gain:.9,priority:6,cooldown:.05,maxVoices:3},(b,rng)=>{
  const j=J(rng,.09);
  // Pitched up about six semitones (x1.42) on request: the shot reads as a bright, round "pop" instead of a low whoosh.
  D.fnoise(b,{type:'bandpass',f:[5000*j,1850*j],q:1.3,d:.26,a:.8,rng,env:.08});
  D.fnoise(b,{type:'highpass',f:6500,d:.03,a:.6,rng,env:'fall'});
  boom(b,0,300*j,110,.2,.05,.3);
  D.sine(b,{t:.01,d:.18,f:[600*j,215],a:.45,env:.04});
  cloud(b,rng,.07,.34,.5,700,3600,[50,8]);
  tick(b,rng,0,3000,.35);
  return wide(b,1.3,5);
 });
 def('cmb.tide.heavy',{dur:1.5,variants:3,gain:1,priority:8,cooldown:.1,maxVoices:2},(b,rng)=>{
  const j=J(rng,.06);
  // Pitched up about six semitones (x1.42) on request; the boom is still deeper than the light shot.
  boom(b,0,215*j,60,.7,.18,.75);                              // cannon boom
  D.sine(b,{t:0,d:1,f:[74,42],a:.4,env:.28});                 // sub
  D.fnoise(b,{type:'lowpass',f:[2000,160],q:.8,d:.65,a:.8,rng,env:.2});
  D.fnoise(b,{type:'bandpass',f:[4200*j,850],q:1,d:.45,a:.65,rng,env:.12});
  D.fnoise(b,{type:'highpass',f:5600,d:.05,a:.7,rng,env:'fall'});   // crack
  D.modal(b,{f:470*j,mode:'bowl',decay:.5,a:.38,strike:.4,t:.005,rng});
  cloud(b,rng,.12,1.3,.7,370,3300,[90,5]);                    // bubble cloud tail
  D.shape(b,{type:'tanh',drive:1.6});
  return wide(room(b,.7,.2),1.5,9);
 });
 def('cmb.tide.charge',{dur:1.2,variants:2,loop:true,gain:.55,priority:4,maxVoices:1},(b,rng)=>{
  // Turbulent water: wobbling band noise and a rising-friendly hum (integer cycles keep the loop clean).
  // Pitched up about six semitones (x1.42): band noise 880 / 2400 Hz, hum 210 / 420 Hz (still whole cycles per second).
  D.fnoise(b,{type:'bandpass',f:880,q:.9,a:.9,rng,env:'flat'});
  D.fnoise(b,{type:'bandpass',f:2400,q:1.4,a:.45,rng,env:'flat'});
  D.tremolo(b,{rate:20,depth:.45});
  D.sine(b,{f:210,a:.34,env:'flat'});D.sine(b,{f:420,a:.2,env:'flat'});
  cloud(b,rng,0,1.3,.35,570,2300,[16,16]);
  return b;
 });

 // --- BREAKER: brass-and-steel shockwave ----------------------------------------------------------
 def('cmb.breaker.fire',{dur:1.5,variants:4,gain:1,priority:8,cooldown:.15,maxVoices:2},(b,rng)=>{
  const j=J(rng,.05);
  boom(b,0,115*j,30,.8,.2,1.1);                               // low-end boom
  D.sine(b,{t:0,d:1.2,f:[48,30],a:.7,env:.3});
  const body=D.buf(.5);D.osc(body,{type:'saw',f:[200*j,70],a:.7,env:.12});D.filter(body,{type:'lowpass',f:[900,150],order:2});D.mix(b,body,{gain:.8});
  D.fnoise(b,{type:'lowpass',f:[2200,160],q:.7,d:.6,a:.9,rng,env:.16}); // pressure ring
  D.modal(b,{f:228*j,mode:'metal',decay:1.1,a:.55,strike:.9,t:.004,rng});   // steel clang
  D.modal(b,{f:151*j,mode:'bell',decay:1.3,a:.35,t:.01,rng});               // brass
  D.modal(b,{f:620*j,mode:'plate',decay:.4,a:.25,strike:.5,t:.02,rng});
  rubble(b,rng,.07,.85,.65,[400,3500],[120,8]);               // debris rattle
  D.fnoise(b,{type:'highpass',f:3500,d:.04,a:.8,rng,env:'fall'});
  D.shape(b,{type:'asym',drive:1.8,mix:.7});
  return wide(room(b,.9,.2),1.35,8);
 });
 // The slam's seabed quake: a deep, shuddering rumble with stones settling, after the clang.
 def('cmb.breaker.quake',{dur:1.6,variants:3,gain:.85,priority:6,cooldown:.2,maxVoices:2,range:80},(b,rng)=>{
  const j=J(rng,.06);
  boom(b,0,70*j,24,1.3,.45,.9);
  D.sine(b,{d:1.4,f:[38*j,26],a:.6,env:.5});
  D.fnoise(b,{type:'lowpass',f:[320,90],d:1.45,a:.8,rng,env:.5});               // ground rumble
  D.tremolo(b,{rate:11,depth:.5});
  rubble(b,rng,.12,1.2,.5,[250,2200],[70,6]);                                     // stones hopping and settling
  cloud(b,rng,.2,1.1,.2,300,1400,[30,6]);
  D.shape(b,{type:'tanh',drive:1.4});
  return wide(room(b,1.1,.22),1.3,9);
 });

 // --- ARC: conduction crackle -------------------------------------------------------------------------
 def('cmb.arc.fire',{dur:.8,variants:4,gain:.9,priority:7,cooldown:.1,maxVoices:3},(b,rng)=>{
  const j=J(rng,.1);
  crackle(b,rng,0,.55,1,[2200,9500],[260,25]);
  zap(b,rng,0,.22,1500*j,260,1,3.2);
  zap(b,rng,.07,.12,2600*j,600,.6,2.4);
  D.fnoise(b,{type:'highpass',f:6000,d:.025,a:.9,rng,env:'fall'});        // sharp spark
  D.sine(b,{d:.14,f:[90,50],a:.8,env:.04});                              // thump
  D.grains(b,{t:.1,d:.65,a:.3,rng,kind:'noise',f:[4000,9000],rate:[90,8],len:[.004,.012],env:'fall'}); // ozone sizzle
  D.fnoise(b,{type:'bandpass',f:[5200,2800],q:2,t:.05,d:.5,a:.22,rng,env:'fall'});
  return wide(b,1.8,6);
 });
 def('cmb.arc.hop',{dur:.32,variants:4,gain:.6,priority:5,cooldown:.03,maxVoices:5,range:90},(b,rng)=>{
  const j=J(rng,.12);
  zap(b,rng,0,.16,2800*j,500,1,3);
  crackle(b,rng,0,.22,.7,[3000,10000],[180,30]);
  D.sine(b,{d:.2,f:[1900*j,1100],a:.2,env:.05});
  tick(b,rng,0,3500,.5);
  return b;
 });

 // --- FROST: crystalline ---------------------------------------------------------------------------------
 const shimmer=(b,rng,t,base,n,a,decay=.4)=>{
  for(let i=0;i<n;i++)D.modal(b,{t:t+i*.012*rng(),f:base*(1+rng()*1.8)*(i%2?1.5:1),mode:'glass',decay:decay*(.6+rng()*.8),a:a*(.5+.5*rng()),rng,spread:.004});
 };
 def('cmb.frost.fire',{dur:.7,variants:4,gain:.85,priority:6,cooldown:.05,maxVoices:3},(b,rng)=>{
  const j=J(rng,.08);
  shimmer(b,rng,0,2600*j,4,.5,.4);
  D.modal(b,{f:3350*j,mode:'glass',decay:.5,a:.45,strike:.5,rng});
  D.fnoise(b,{type:'bandpass',f:[8000,3000],q:2.5,d:.22,a:.7,rng,env:.07});   // shard hiss
  D.fnoise(b,{type:'highpass',f:6500,d:.03,a:.7,rng,env:'fall'});
  D.grains(b,{t:.03,d:.3,a:.6,rng,kind:'click',f:[1500,7000],rate:[70,10],env:'fall'});  // cracking
  D.sine(b,{d:.1,f:[210,110],a:.35,env:.04});
  return wide(room(b,.5,.14),1.7,6);
 });
 def('cmb.frost.nova',{dur:1.8,variants:3,gain:1,priority:8,cooldown:.1,maxVoices:2},(b,rng)=>{
  const j=J(rng,.05);
  const sw=D.buf(.7);shimmer(sw,rng,0,2400*j,7,.5,.7);const swr=D.reverse(sw);D.mix(b,swr,{t:0,gain:.8}); // shimmer swell into the release
  D.modal(b,{t:.66,f:880*j,mode:'bell',decay:1.5,a:.6,strike:.8,rng});     // bell-like shatter release
  D.modal(b,{t:.66,f:2240*j,mode:'glass',decay:.9,a:.5,strike:.6,rng});
  shimmer(b,rng,.67,3000*j,6,.45,.8);
  D.grains(b,{t:.66,d:.9,a:.9,rng,kind:'click',f:[1500,9000],rate:[200,10],env:'fall'});
  D.fnoise(b,{type:'highpass',f:5000,t:.66,d:.5,a:.8,rng,env:.12});
  boom(b,.66,120,36,.7,.16,.9);                                           // sub whoomph
  D.fnoise(b,{type:'bandpass',f:[500,6000],q:.8,t:.4,d:.28,a:.4,rng,env:'rise'});
  return wide(room(b,1.1,.22),1.8,10);
 });
 def('cmb.frost.charge',{dur:1.0,variants:2,loop:true,gain:.5,priority:4,maxVoices:1},(b,rng)=>{
  for(const [f,a] of [[2200,.25],[3300,.2],[4400,.12],[2750,.14]])D.sine(b,{f,a,env:'flat'});
  D.tremolo(b,{rate:8,depth:.5});
  D.fnoise(b,{type:'highpass',f:6500,a:.4,rng,env:'flat'});
  D.grains(b,{d:1.2,a:.4,rng,kind:'click',f:[2500,8000],rate:30,env:'flat'});
  D.sine(b,{f:110,a:.2,env:'flat'});
  return b;
 });
 def('cmb.status.freeze',{dur:.9,variants:3,gain:.8,priority:6,cooldown:.08,maxVoices:3,range:70},(b,rng)=>{
  const j=J(rng,.1);
  D.grains(b,{d:.65,a:.9,rng,kind:'crackle',f:[2500,9000],rate:[160,18],len:[.003,.01],env:'fall'});  // freeze-over crackle
  D.modal(b,{f:2850*j,mode:'glass',decay:.6,a:.4,strike:.6,rng});
  D.fnoise(b,{type:'bandpass',f:[7000,3500],q:2,d:.3,a:.5,rng,env:.1});
  D.sine(b,{t:.02,d:.25,f:[140,80],a:.35,env:.07});
  return wide(b,1.4,5);
 });
 const shatterBuild=(big)=>(b,rng)=>{
  const j=J(rng,.1);
  D.grains(b,{d:big?.7:.4,a:1,rng,kind:'click',f:[1500,10000],rate:[big?400:260,12],env:'fall'});
  shimmer(b,rng,0,2400*j,big?8:5,.7,big?.7:.4);
  D.fnoise(b,{type:'highpass',f:4500,d:.3,a:.8,rng,env:.07});
  D.sine(b,{d:.2,f:[200,70],a:.6,env:.05});
  if(big){D.modal(b,{t:.02,f:700*j,mode:'bell',decay:.9,a:.4,rng});boom(b,0,100,35,.5,.12,.6)}
  return wide(b,1.5,6);
 };
 def('cmb.status.shatter',{dur:.65,variants:4,gain:.85,priority:7,cooldown:.05,maxVoices:4},shatterBuild(false));
 def('cmb.status.shatterKill',{dur:1.0,variants:3,gain:.95,priority:8,cooldown:.05,maxVoices:3},shatterBuild(true));
 def('cmb.status.chill',{dur:.3,variants:3,gain:.45,priority:3,cooldown:.15,maxVoices:2},(b,rng)=>{
  shimmer(b,rng,0,3200,2,.5,.2);D.fnoise(b,{type:'highpass',f:7000,d:.1,a:.5,rng,env:.04});return b;
 });

 // --- THERMAL: heat, steam and magma ------------------------------------------------------------------
 def('cmb.thermal.fire',{dur:.9,variants:4,gain:.9,priority:6,cooldown:.08,maxVoices:3},(b,rng)=>{
  const j=J(rng,.1);
  D.fnoise(b,{type:'bandpass',f:[4200,1700],q:.9,d:.45,a:.8,rng,env:.14});            // steam hiss
  boom(b,0,120*j,42,.3,.07,1);
  for(let i=0;i<3;i++)D.bubble(b,{t:.05+i*.07+rng()*.03,f:(90+rng()*90)*j,tau:.035,rise:1.4,a:.9});  // magma bloops
  D.bubbles(b,{t:.1,d:.6,a:.5,rng,rate:[40,6],fmin:80,fmax:380,tau:.02,env:'fall'});   // gurgle
  D.grains(b,{t:.04,d:.7,a:.7,rng,kind:'crackle',f:[900,5000],rate:[90,12],len:[.003,.012],env:'fall'}); // fire crackle
  D.fnoise(b,{type:'highpass',f:6500,t:.05,d:.5,a:.25,rng,env:'fall'});                 // sizzle
  D.shape(b,{type:'tanh',drive:1.5});
  return wide(b,1.3,5);
 });
 def('cmb.thermal.burst',{dur:1.7,variants:3,gain:1,priority:8,cooldown:.1,maxVoices:2},(b,rng)=>{
  const j=J(rng,.05);
  boom(b,0,100*j,28,.8,.22,1.1);
  D.fnoise(b,{type:'lowpass',f:[1800,160],q:.7,d:.8,a:.9,rng,env:.22});
  D.fnoise(b,{type:'bandpass',f:[5000,1200],q:.8,t:.04,d:.9,a:.8,rng,env:.25});     // steam gush
  for(let i=0;i<7;i++)D.bubble(b,{t:.08+i*.06+rng()*.04,f:(70+rng()*140)*j,tau:.045,rise:1.3,a:.7});
  D.bubbles(b,{t:.15,d:1.3,a:.55,rng,rate:[50,5],fmin:70,fmax:500,tau:.025,env:'fall'});
  D.grains(b,{t:.05,d:1.4,a:.9,rng,kind:'crackle',f:[800,5500],rate:[140,10],len:[.003,.014],env:'fall'});
  D.shape(b,{type:'tanh',drive:1.7});
  return wide(room(b,.8,.18),1.4,8);
 });
 def('cmb.thermal.charge',{dur:1.2,variants:2,loop:true,gain:.5,priority:4,maxVoices:1},(b,rng)=>{
  D.bubbles(b,{d:1.4,a:.8,rng,rate:30,fmin:90,fmax:420,tau:.025,env:'flat'});
  D.fnoise(b,{type:'lowpass',f:260,q:.8,a:.7,rng,env:'flat'});
  D.fnoise(b,{type:'bandpass',f:2400,q:.8,a:.25,rng,env:'flat'});
  D.sine(b,{f:55,a:.6,env:'flat'});D.sine(b,{f:110,a:.2,env:'flat'});
  D.grains(b,{d:1.4,a:.4,rng,kind:'crackle',f:[900,4500],rate:25,env:'flat'});
  return b;
 });
 def('cmb.status.ignite',{dur:.55,variants:3,gain:.6,priority:4,cooldown:.2,maxVoices:3},(b,rng)=>{
  whoosh(b,rng,0,.3,.9,600,2800,.8,.1);D.grains(b,{d:.5,a:.7,rng,kind:'crackle',f:[1000,5000],rate:[100,15],env:'fall'});boom(b,0,150,60,.18,.05,.6);return wide(b,1.3,4);
 });

 // --- LUMEN: light ---------------------------------------------------------------------------------------------
 def('cmb.lumen.fire',{dur:.9,variants:4,gain:.8,priority:6,cooldown:.08,maxVoices:3},(b,rng)=>{
  const f=[880,990,1100,1320][Math.floor(rng()*4)]*J(rng,.01);
  D.modal(b,{f,mode:'bell',decay:.8,a:.55,strike:.3,rng});                          // warm resonant chime
  D.modal(b,{t:.04,f:f*1.5,mode:'glass',decay:.5,a:.3,rng});
  D.sine(b,{f:[f*.5,f*.5],d:.5,a:.12,env:'swell'});                                 // warm pad under it
  D.sine(b,{t:.02,f:[f*2.01,f*2],d:.4,a:.3,env:'swell'});D.sine(b,{t:.03,f:f*3.02,d:.35,a:.2,env:'swell'});
  D.modal(b,{t:.06,f:f*4.5,mode:'glass',decay:.35,a:.25,rng});
  D.fnoise(b,{type:'bandpass',f:[6200,3800],q:2,d:.18,a:.5,rng,env:.05});
  D.tremolo(b,{rate:9,depth:.25,t:.1,d:.6});
  return wide(room(b,.8,.25),1.8,9);
 });
 def('cmb.lumen.flash',{dur:1.5,variants:3,gain:.95,priority:8,cooldown:.1,maxVoices:2},(b,rng)=>{
  const sw=D.buf(.55);
  for(const [f,a] of [[440,.6],[660,.5],[880,.4],[1320,.3]])D.sine(sw,{f:[f,f*2,'lin'],a,env:'rise'});
  D.mix(b,sw);
  D.fnoise(b,{type:'bandpass',f:[400,6500],q:.9,d:.5,a:.5,rng,env:'rise'});
  // bright burst "flare" on release
  D.fnoise(b,{type:'highpass',f:[9000,2500],t:.52,d:.7,a:.9,rng,env:.14});
  D.modal(b,{t:.52,f:1760,mode:'bell',decay:1.1,a:.6,strike:.7,rng});
  D.modal(b,{t:.53,f:2637,mode:'glass',decay:.8,a:.4,rng});
  D.modal(b,{t:.54,f:3520,mode:'glass',decay:.5,a:.3,rng});
  boom(b,.52,180,60,.35,.08,.5);
  D.sine(b,{t:.55,f:[4800,4800],d:.5,a:.15,env:'fall'});                           // blind sting
  return wide(room(b,1,.25),1.9,10);
 });
 def('cmb.lumen.charge',{dur:1.2,variants:2,loop:true,gain:.45,priority:4,maxVoices:1},(b,rng)=>{
  for(const [f,a] of [[440,.4],[660,.3],[880,.28],[1320,.15],[1761,.1]])D.sine(b,{f,a,env:'flat'});
  D.tremolo(b,{rate:5,depth:.45});
  D.sine(b,{f:221,a:.3,env:'flat'});
  D.fnoise(b,{type:'highpass',f:7000,a:.15,rng,env:'flat'});
  return wide(b,1.6,8);
 });
 def('cmb.status.blind',{dur:.5,variants:3,gain:.55,priority:4,cooldown:.15,maxVoices:2},(b,rng)=>{
  D.sine(b,{f:[4200,3400],d:.3,a:.5,env:.08});D.sine(b,{t:.02,f:[6300,5100],d:.2,a:.25,env:.05});D.tremolo(b,{rate:28,depth:.5});
  D.fnoise(b,{type:'highpass',f:7000,d:.05,a:.4,rng,env:'fall'});return b;
 });

 // --- VOLT: electric eel -------------------------------------------------------------------------------------------
 const hum=(b,f,a,t=0,d)=>{D.sine(b,{t,d,f,a,env:'flat'});D.sine(b,{t,d,f:f*2,a:a*.5,env:'flat'});D.sine(b,{t,d,f:f*3,a:a*.3,env:'flat'})};
 def('cmb.volt.fire',{dur:.8,variants:4,gain:.9,priority:7,cooldown:.08,maxVoices:3},(b,rng)=>{
  const j=J(rng,.08);
  const h=D.buf(.7);hum(h,60,.8,0,.7);D.shape(h,{type:'tanh',drive:2.5});D.filter(h,{type:'lowpass',f:700});
  D.mix(b,h,{gain:.5});D.tremolo(b,{rate:60,depth:.2,d:.35});
  zap(b,rng,.02,.2,3800*j,300,1,3.5);                                              // snappy discharge
  zap(b,rng,.05,.14,2200*j,500,.6,2.5);
  crackle(b,rng,.01,.55,.9,[2500,9000],[200,20]);
  D.fnoise(b,{type:'highpass',f:6000,d:.03,a:.8,rng,env:'fall'});
  D.sine(b,{d:.15,f:[110,55],a:.6,env:.04});
  return wide(b,1.7,6);
 });
 def('cmb.volt.hop',{dur:.4,variants:4,gain:.6,priority:5,cooldown:.03,maxVoices:6,range:90},(b,rng)=>{
  const j=J(rng,.1);
  zap(b,rng,0,.2,2400*j,260,1,3.5);crackle(b,rng,0,.3,.8,[2500,9500],[200,30]);
  D.sine(b,{d:.3,f:[240*j,120],a:.4,env:.06});tick(b,rng,0,2600,.5);return b;
 });
 def('cmb.volt.discharge',{dur:2.0,variants:3,gain:1,priority:9,cooldown:.15,maxVoices:2},(b,rng)=>{
  const j=J(rng,.05);
  boom(b,0,120*j,26,.9,.25,1.1);
  D.sine(b,{d:1.4,f:[50,32],a:.8,env:.35});
  const h=D.buf(1.2);hum(h,60,1,0,1.2);D.shape(h,{type:'tanh',drive:3});D.filter(h,{type:'lowpass',f:[1200,300]});D.mix(b,h,{gain:.55,t:.02});
  zap(b,rng,0,.5,5000*j,200,1,4);zap(b,rng,.08,.35,3000*j,350,.7,3);zap(b,rng,.2,.3,4200*j,500,.5,3);
  crackle(b,rng,0,1.4,1,[1800,9500],[320,12]);
  D.fnoise(b,{type:'highpass',f:[9000,3500],q:.7,d:.8,a:.6,rng,env:.2});
  D.grains(b,{t:.3,d:1.5,a:.35,rng,kind:'noise',f:[4000,9000],rate:[120,6],len:[.004,.015],env:'fall'});   // ozone sizzle
  D.shape(b,{type:'tanh',drive:1.5});
  return wide(room(b,1,.2),1.9,10);
 });
 def('cmb.volt.charge',{dur:1.2,variants:2,loop:true,gain:.5,priority:4,maxVoices:1},(b,rng)=>{
  hum(b,60,.9);D.shape(b,{type:'tanh',drive:2});D.sine(b,{f:61,a:.4,env:'flat'});     // beating pair
  D.grains(b,{d:1.4,a:.6,rng,kind:'click',f:[2000,9000],rate:22,env:'flat'});
  D.fnoise(b,{type:'bandpass',f:3200,q:1.5,a:.12,rng,env:'flat'});
  return wide(b,1.4,6);
 });
 def('cmb.status.stun',{dur:.55,variants:3,gain:.6,priority:5,cooldown:.1,maxVoices:3},(b,rng)=>{
  zap(b,rng,0,.18,2200,300,1,3);crackle(b,rng,0,.4,.6,[2000,8000],[140,20]);D.sine(b,{t:.05,f:[900,800],d:.4,a:.2,env:.12});D.tremolo(b,{rate:17,depth:.5,t:.05,d:.4});return b;
 });

 // =========================================================================================
 //  2. SUIT CHANGE SEQUENCES, HUMS, RIG FOUND, FEEDBACK
 // =========================================================================================
 // Servo whirr: a saw sweep through a resonant lowpass, wobbling, with a start/stop envelope.
 const servo=(b,rng,t,d,f0,f1,a=.5)=>{
  const s=D.buf(d+.02);D.osc(s,{type:'saw',f:[f0,f1],a:.8,env:'swell'});D.filter(s,{type:'bandpass',f:[f0*3,f1*3],q:2.5});D.tremolo(s,{rate:14+rng()*8,depth:.25});D.mix(b,s,{t,gain:a});
 };
 const latch=(b,rng,t,f=1900,a=.7)=>{tick(b,rng,t,f,a,.012);D.modal(b,{t,f:f*.36,mode:'metal',decay:.07,a:a*.5,strike:.4,rng})};
 const clunk=(b,rng,t,a=.8)=>{boom(b,t,170,70,.14,.04,a);D.modal(b,{t,f:420,mode:'plate',decay:.12,a:a*.3,rng})};
 // Per-suit signature stings, placed at the end of the 0.7 s animation (t ~ .62).
 const stings={
  tide:(b,rng,t)=>{D.modal(b,{t,f:660,mode:'bowl',decay:.5,a:.5,rng});cloud(b,rng,t,.25,.35,500,2200,[40,8])},
  breaker:(b,rng,t)=>{D.modal(b,{t,f:196,mode:'bell',decay:1,a:.7,strike:.7,rng});boom(b,t,110,38,.4,.12,.9)},
  arc:(b,rng,t)=>{zap(b,rng,t,.18,3000,400,.9,3);crackle(b,rng,t,.25,.6)},
  frost:(b,rng,t)=>{shimmer(b,rng,t,2800,4,.5,.55);D.modal(b,{t,f:1320,mode:'bell',decay:.9,a:.4,rng})},
  thermal:(b,rng,t)=>{boom(b,t,130,45,.3,.08,.9);D.fnoise(b,{type:'bandpass',f:[3500,1400],q:.9,t,d:.3,a:.5,rng,env:.1});for(let i=0;i<3;i++)D.bubble(b,{t:t+i*.05,f:110+rng()*80,tau:.035,rise:1.3,a:.7})},
  lumen:(b,rng,t)=>{D.modal(b,{t,f:1100,mode:'bell',decay:1,a:.5,rng});D.modal(b,{t:t+.05,f:1650,mode:'glass',decay:.7,a:.35,rng})},
  volt:(b,rng,t)=>{const h=D.buf(.5);hum(h,60,.9,0,.5);D.mix(b,h,{t,gain:.5});zap(b,rng,t,.15,2600,350,.7,3);crackle(b,rng,t,.3,.5)}
 };
 // Pitch of the servo whirrs and the weight of the plates per suit.
 const suitCharacter={tide:{servo:[260,620],plates:7,heavy:.6},breaker:{servo:[110,300],plates:9,heavy:1.1},arc:{servo:[300,900],plates:8,heavy:.7},frost:{servo:[340,980],plates:8,heavy:.6},thermal:{servo:[140,420],plates:8,heavy:.9},lumen:{servo:[360,1100],plates:6,heavy:.5},volt:{servo:[220,720],plates:8,heavy:.8}};
 for(const id of Object.keys(suitCharacter)){
  const c=suitCharacter[id];
  def('cmb.suit.'+id,{dur:1.1,variants:2,gain:.9,priority:8,cooldown:.2,maxVoices:1},(b,rng)=>{
   // 0-.22 s: old rig comes apart (latches release, servo spins down); .1-.7 s: plates arrive, clack and lock.
   servo(b,rng,0,.3,c.servo[1],c.servo[0]*.8,.45);
   for(let i=0;i<3;i++)latch(b,rng,.02+i*.06+rng()*.02,1500+rng()*600,.5);
   servo(b,rng,.14,.55,c.servo[0],c.servo[1],.6);
   for(let i=0;i<c.plates;i++){
    const t=.16+(i/c.plates)*.5+rng()*.02;
    latch(b,rng,t,1500+rng()*1500,.55+.2*rng());
    if(i%2===0)clunk(b,rng,t+.012,.45*c.heavy+.2);
   }
   clunk(b,rng,.66,.9*c.heavy);                                                     // magnetic clunk: the rig seats
   D.fnoise(b,{type:'bandpass',f:[300,2500],q:.8,t:.05,d:.55,a:.3,rng,env:'swell'});  // water rush over the plates
   stings[id](b,rng,.66);
   return wide(room(b,.5,.15),1.4,6);
  });
  def('cmb.hum.'+id,{dur:1.5,variants:2,gain:.18,priority:2,cooldown:1,maxVoices:1,peak:.5},(b,rng,v)=>{
   // Very quiet idle identity of the rig, heard only briefly after equipping.
   const base={tide:[90,'sine'],breaker:[55,'saw'],arc:[120,'tri'],frost:[330,'sine'],thermal:[70,'saw'],lumen:[440,'sine'],volt:[60,'saw']}[id];
   const dv=1+v*.03;
   D.osc(b,{type:base[1],f:base[0]*dv,a:.5,env:'swell'});
   D.osc(b,{type:'sine',f:base[0]*2.01*dv,a:.25,env:'swell'});
   D.filter(b,{type:'lowpass',f:id==='frost'||id==='lumen'?3000:520});
   if(id==='thermal')D.bubbles(b,{rng,rate:7,fmin:90,fmax:260,tau:.03,a:.5,env:'swell'});
   if(id==='arc'||id==='volt')D.grains(b,{rng,kind:'click',rate:10,f:[2500,7000],a:.4,env:'swell'});
   if(id==='frost')D.tremolo(b,{rate:6,depth:.5});
   return wide(b,1.5,8);
  });
 }
 def('cmb.suit.found',{dur:2.0,variants:2,gain:.85,priority:8,cooldown:.5,maxVoices:1},(b,rng)=>{
  [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>{D.modal(b,{t:i*.1,f,mode:'bell',decay:1.1,a:.55,strike:.3,rng});D.modal(b,{t:i*.1+.01,f:f*2.01,mode:'glass',decay:.5,a:.2,rng})});
  D.sine(b,{t:.5,d:1.2,f:[392,392],a:.2,env:'swell'});
  D.fnoise(b,{type:'bandpass',f:[1000,6000],q:1,d:.7,a:.25,rng,env:'swell'});
  cloud(b,rng,.3,.9,.3,700,2600,[30,6]);
  return wide(room(b,1.2,.28),1.7,10);
 });
 def('cmb.dry',{warm:true,dur:.16,variants:3,gain:.55,priority:4,cooldown:.18,maxVoices:1},(b,rng)=>{
  tick(b,rng,0,[900,1100,780][Math.floor(rng()*3)],.8,.012);boom(b,0,170,95,.08,.025,.5);D.filter(b,{type:'lowpass',f:2600});return b;
 });
 def('cmb.charge.ping',{dur:.55,variants:2,gain:.55,priority:6,cooldown:.2,maxVoices:1},(b,rng)=>{
  D.modal(b,{f:1760,mode:'bell',decay:.45,a:.6,strike:.3,rng});D.modal(b,{t:.05,f:2640,mode:'glass',decay:.3,a:.35,rng});tick(b,rng,0,3200,.3);return wide(b,1.3,4);
 });

 // =========================================================================================
 //  3. MELEE AND MOVES
 // =========================================================================================
 const whipBuild=(b,rng)=>{
  const j=J(rng,.06);
  whoosh(b,rng,0,.2,.8,500*j,2600*j,1.1,'swell');                                   // whoosh arc
  whoosh(b,rng,.1,.22,.7,2800*j,700,1.2,'swell');
  D.fnoise(b,{type:'highpass',f:3000,t:.04,d:.18,a:.35,rng,env:'swell'});            // water lash
  tick(b,rng,.13,3500,.8,.006);D.fnoise(b,{type:'highpass',f:5000,t:.13,d:.02,a:.8,rng,env:'fall'});   // snap
  boom(b,.13,260*j,60,.3,.07,.9);                                                    // slap
  D.fnoise(b,{type:'lowpass',f:[2400,400],t:.13,d:.3,a:.55,rng,env:.08});
  cloud(b,rng,.2,.3,.4,600,2200,[30,6]);
  return wide(b,1.4,5);
 };
 def('cmb.whip',{warm:true,dur:.6,variants:4,gain:.9,priority:7,cooldown:.1,maxVoices:2},whipBuild);
 def('cmb.whip.hit',{warm:true,dur:.6,variants:3,gain:.85,priority:7,cooldown:.05,maxVoices:3},(b,rng)=>{
  const j=J(rng,.06);
  tick(b,rng,0,1500,.9,.01);boom(b,0,210*j,50,.3,.07,1);
  D.fnoise(b,{type:'bandpass',f:[1600,500],q:.9,d:.22,a:.7,rng,env:.07});
  D.modal(b,{f:340*j,mode:'shell',decay:.3,a:.3,strike:.5,rng});
  cloud(b,rng,.04,.4,.5,500,2000,[50,6]);
  return wide(b,1.4,5);
 });
 def('cmb.sprint',{dur:.34,variants:3,gain:.5,priority:3,cooldown:.3,maxVoices:1},(b,rng)=>{
  boom(b,0,200,70,.18,.05,.9);whoosh(b,rng,.02,.25,.6,500,2400,1,'swell');cloud(b,rng,.08,.2,.3,700,2000,[30,10]);return b;
 });

 // =========================================================================================
 //  4. PROJECTILE FLIGHT (short loops, kept alive by sfxEmit), NEAR MISS
 // =========================================================================================
 const flight=(name,build,gain=.5)=>def(name,{dur:.36,variants:2,loop:true,gain,priority:3,maxVoices:6,range:50},(b,rng)=>{build(b,rng);return b});
 flight('cmb.proj.tide',(b,rng)=>{D.fnoise(b,{type:'bandpass',f:1300,q:1.1,a:.9,rng,env:'flat'});D.fnoise(b,{type:'bandpass',f:3200,q:1.6,a:.3,rng,env:'flat'});D.tremolo(b,{rate:28,depth:.4})},.55);
 flight('cmb.proj.frost',(b,rng)=>{D.sine(b,{f:3600,a:.3,env:'flat'});D.sine(b,{f:5400,a:.18,env:'flat'});D.fnoise(b,{type:'highpass',f:6000,a:.5,rng,env:'flat'});D.tremolo(b,{rate:44,depth:.4})},.4);
 flight('cmb.proj.ember',(b,rng)=>{D.fnoise(b,{type:'bandpass',f:900,q:.8,a:.8,rng,env:'flat'});D.grains(b,{d:.45,a:.7,rng,kind:'crackle',f:[1200,5000],rate:60,env:'flat'});D.sine(b,{f:110,a:.4,env:'flat'})},.5);
 flight('cmb.proj.volt',(b,rng)=>{D.fnoise(b,{type:'bandpass',f:2600,q:1.2,a:.6,rng,env:'flat'});D.grains(b,{d:.36,a:.8,rng,kind:'crackle',f:[2500,9000],rate:90,env:'flat'});D.sine(b,{f:120,a:.35,env:'flat'});D.tremolo(b,{rate:60,depth:.35})},.45);
 flight('cmb.proj.lumen',(b,rng)=>{D.sine(b,{f:1320,a:.3,env:'flat'});D.sine(b,{f:1980,a:.2,env:'flat'});D.tremolo(b,{rate:20,depth:.5});D.fnoise(b,{type:'highpass',f:7000,a:.15,rng,env:'flat'})},.35);
 flight('cmb.proj.harpoon',(b,rng)=>{D.fnoise(b,{type:'bandpass',f:1800,q:1.5,a:.8,rng,env:'flat'});D.sine(b,{f:240,a:.35,env:'flat'});D.tremolo(b,{rate:36,depth:.3})},.5);
 flight('cmb.proj.mine',(b,rng)=>{D.sine(b,{f:480,a:.3,env:'flat'});D.tremolo(b,{rate:10,depth:.8});D.bubbles(b,{d:.45,a:.5,rng,rate:14,fmin:500,fmax:1400,env:'flat'})},.4);
 def('cmb.nearmiss',{dur:.4,variants:4,gain:.6,priority:6,cooldown:.12,maxVoices:3,range:40},(b,rng)=>{
  whoosh(b,rng,0,.32,.9,[1200,3200][Math.floor(rng()*2)],[500,900][Math.floor(rng()*2)],1.3,'swell');D.sine(b,{d:.3,f:[900,420],a:.15,env:'swell'});return wide(b,1.5,4);
 });

 // =========================================================================================
 //  5. HIT CONFIRMATION BY SURFACE (light and heavy), TICK AND KILL STINGS, MISSES
 // =========================================================================================
 const hitBuilders={
  flesh:(b,rng,heavy)=>{
   const j=J(rng,.1);
   boom(b,0,(heavy?150:190)*j,heavy?40:60,heavy?.34:.2,heavy?.09:.05,1);
   D.fnoise(b,{type:'bandpass',f:[1100,420],q:.8,d:.14,a:.8,rng,env:.05});         // wet slap
   tick(b,rng,0,1300,.4);
   cloud(b,rng,.03,heavy?.4:.2,.4,500,1900,[40,8]);
   if(heavy){D.fnoise(b,{type:'lowpass',f:[1500,150],d:.35,a:.6,rng,env:.1});boom(b,0,70,30,.45,.12,.6)}
  },
  shell:(b,rng,heavy)=>{
   const j=J(rng,.08);
   D.modal(b,{f:(heavy?330:480)*j,mode:'shell',decay:heavy?.45:.25,a:.8,strike:.9,rng});
   D.modal(b,{f:(heavy?800:1100)*j,mode:'plate',decay:.15,a:.3,strike:.5,rng});
   boom(b,0,160,70,.16,.04,.6);tick(b,rng,0,2400,.5);
   if(heavy){D.grains(b,{t:.02,d:.3,a:.6,rng,kind:'click',f:[900,5000],rate:[80,10],env:'fall'});boom(b,0,90,36,.35,.1,.7)}
  },
  rock:(b,rng,heavy)=>{
   const j=J(rng,.1);
   D.modal(b,{f:(heavy?900:1500)*j,mode:'bar',decay:heavy?.22:.12,a:.7,strike:1,rng});
   D.modal(b,{f:(heavy?330:560)*j,mode:'plate',decay:.15,a:.35,strike:.4,rng});
   tick(b,rng,0,3200,.6);rubble(b,rng,.01,heavy?.4:.2,.5,[500,4000],[100,10]);
   if(heavy)boom(b,0,100,34,.4,.1,.8);
  },
  metal:(b,rng,heavy)=>{
   const j=J(rng,.06);
   D.modal(b,{f:(heavy?520:760)*j,mode:'metal',decay:heavy?.9:.5,a:.8,strike:1,rng});
   D.modal(b,{f:(heavy?190:290)*j,mode:'bell',decay:.5,a:.3,rng});
   tick(b,rng,0,3800,.6);boom(b,0,150,60,.12,.03,.5);
   if(heavy){boom(b,0,90,34,.4,.1,.8);D.grains(b,{t:.03,d:.35,a:.4,rng,kind:'click',f:[1500,7000],rate:[60,8],env:'fall'})}
  },
  ice:(b,rng,heavy)=>{
   const j=J(rng,.1);
   D.modal(b,{f:(heavy?2000:3000)*j,mode:'glass',decay:heavy?.5:.3,a:.7,strike:.8,rng});
   D.grains(b,{d:heavy?.35:.18,a:.8,rng,kind:'click',f:[1500,9000],rate:[200,20],env:'fall'});
   D.fnoise(b,{type:'highpass',f:5000,d:.05,a:.5,rng,env:'fall'});boom(b,0,170,70,.12,.03,.5);
   if(heavy){shimmer(b,rng,0,2500*j,4,.5,.4);boom(b,0,100,36,.3,.08,.6)}
  },
  soft:(b,rng,heavy)=>{
   const j=J(rng,.1);
   boom(b,0,(heavy?130:170)*j,heavy?36:55,heavy?.34:.2,.07,.9);
   D.fnoise(b,{type:'lowpass',f:[900,260],q:.8,d:.2,a:.8,rng,env:.07});           // squelch
   D.bubbles(b,{t:.02,d:heavy?.4:.22,a:.7,rng,rate:[60,10],fmin:200,fmax:900,tau:.02,env:'fall'});
   if(heavy)boom(b,0,70,30,.45,.12,.6);
  }
 };
 for(const [mat,fn] of Object.entries(hitBuilders)){
  def('cmb.hit.'+mat,{warm:mat==='flesh'||mat==='shell',dur:.4,variants:4,gain:.75,priority:6,cooldown:.03,maxVoices:5,range:60},(b,rng)=>{fn(b,rng,false);return wide(b,1.2,4)});
  def('cmb.hit.'+mat+'Heavy',{dur:.7,variants:3,gain:.95,priority:8,cooldown:.05,maxVoices:3,range:80},(b,rng)=>{fn(b,rng,true);return wide(room(b,.4,.12),1.3,5)});
 }
 def('cmb.hit.sand',{dur:.3,variants:3,gain:.5,priority:3,cooldown:.05,maxVoices:3,range:40},(b,rng)=>{
  D.fnoise(b,{type:'lowpass',f:[1800,300],q:.7,d:.2,a:.9,rng,env:.07});boom(b,0,120,55,.15,.04,.5);rubble(b,rng,.02,.2,.3,[400,2200],[120,15]);return b;
 });
 def('cmb.hit.kelp',{dur:.4,variants:3,gain:.45,priority:3,cooldown:.05,maxVoices:3,range:40},(b,rng)=>{
  whoosh(b,rng,0,.3,.8,[1200,2800][Math.floor(rng()*2)],900,.9,'swell');D.grains(b,{d:.3,a:.4,rng,kind:'noise',f:[2000,7000],rate:[60,15],len:[.003,.01],env:'fall'});return b;
 });
 def('cmb.hit.splash',{dur:.4,variants:3,gain:.45,priority:3,cooldown:.05,maxVoices:3,range:50},(b,rng)=>{
  D.fnoise(b,{type:'bandpass',f:[2500,800],q:.8,d:.3,a:.8,rng,env:.08});cloud(b,rng,.02,.3,.5,600,2400,[60,10]);boom(b,0,160,70,.15,.04,.4);return wide(b,1.3,4);
 });
 // Hit confirmation tick (non-positional; pitch scales with damage) and the critical/frozen version.
 def('cmb.tick',{warm:true,dur:.12,variants:3,gain:.4,priority:5,cooldown:.025,maxVoices:3},(b,rng)=>{tick(b,rng,0,2600*J(rng,.05),.9,.01);D.modal(b,{f:1900,mode:'bar',decay:.06,a:.3,rng});return b});
 def('cmb.tick.crit',{dur:.3,variants:3,gain:.45,priority:6,cooldown:.05,maxVoices:2},(b,rng)=>{
  tick(b,rng,0,3200,.7,.01);D.modal(b,{f:2400*J(rng,.03),mode:'glass',decay:.22,a:.7,strike:.6,rng});D.modal(b,{t:.015,f:3600,mode:'glass',decay:.14,a:.35,rng});return wide(b,1.3,4);
 });
 def('cmb.kill',{dur:.7,variants:3,gain:.45,priority:6,cooldown:.1,maxVoices:2},(b,rng)=>{
  D.sine(b,{d:.4,f:[420,150,.6],a:.5,env:.12});D.modal(b,{t:.02,f:[660,784,880][Math.floor(rng()*3)],mode:'bell',decay:.5,a:.3,rng});cloud(b,rng,.05,.4,.25,500,1800,[25,6]);return wide(room(b,.5,.15),1.4,6);
 });
 def('cmb.kill.big',{dur:1.4,variants:2,gain:.7,priority:8,cooldown:.2,maxVoices:1},(b,rng)=>{
  boom(b,0,110,28,.9,.25,1);D.modal(b,{t:.05,f:392,mode:'bell',decay:1.2,a:.4,rng});D.modal(b,{t:.12,f:588,mode:'bell',decay:1,a:.25,rng});D.fnoise(b,{type:'lowpass',f:[1200,120],d:.8,a:.5,rng,env:.25});cloud(b,rng,.05,1.1,.5,300,2000,[50,4]);return wide(room(b,.9,.22),1.5,8);
 });

 // =========================================================================================
 //  6. ENEMY PROJECTILES AND EXPLOSIONS
 // =========================================================================================
 def('cmb.foe.spines',{dur:.8,variants:3,gain:.7,priority:6,cooldown:.2,maxVoices:2,range:60},(b,rng)=>{
  for(let i=0;i<6;i++)whoosh(b,rng,i*.025+rng()*.02,.4,.35,2200+rng()*1800,700,1.8,'fall');
  D.grains(b,{d:.3,a:.5,rng,kind:'click',f:[3000,9000],rate:[80,10],env:'fall'});D.sine(b,{d:.3,f:[1900,900],a:.1,env:.1});return wide(b,1.6,5);
 });
 def('cmb.foe.spineHit',{dur:.4,variants:3,gain:.8,priority:7,cooldown:.05,maxVoices:3,range:40},(b,rng)=>{
  for(let i=0;i<3;i++){tick(b,rng,i*.02,1700+rng()*800,.6);D.fnoise(b,{type:'bandpass',f:[900,400],q:1,t:i*.02,d:.1,a:.5,rng,env:.03})}
  boom(b,0,170,60,.2,.05,.9);D.fnoise(b,{type:'lowpass',f:[1400,300],d:.2,a:.6,rng,env:.06});return wide(b,1.2,4);
 });
 for(const [name,acid] of [['spitLaunch',true],['inkLaunch',false]])
  def('cmb.foe.'+name,{dur:.4,variants:3,gain:.6,priority:5,cooldown:.15,maxVoices:2,range:50},(b,rng)=>{
   D.bubbles(b,{d:.3,a:.9,rng,rate:[70,15],fmin:acid?250:140,fmax:acid?1100:520,tau:.03,env:'fall'});boom(b,0,acid?220:130,70,.2,.05,.6);whoosh(b,rng,.05,.25,.4,acid?1600:700,400,1,'swell');return wide(b,1.3,4);
  });
 for(const [name,acid] of [['spitLand',true],['inkLand',false]])
  def('cmb.foe.'+name,{dur:.8,variants:3,gain:.7,priority:6,cooldown:.15,maxVoices:3,range:55},(b,rng)=>{
   boom(b,0,acid?190:120,50,.25,.07,.9);D.fnoise(b,{type:'bandpass',f:[acid?1800:800,300],q:.8,d:.25,a:.8,rng,env:.07});cloud(b,rng,.03,.4,.6,acid?400:200,acid?1800:800,[60,8]);
   if(acid){D.grains(b,{t:.05,d:.7,a:.7,rng,kind:'crackle',f:[3000,9000],rate:[160,25],len:[.002,.006],env:'fall'});D.fnoise(b,{type:'highpass',f:6500,t:.08,d:.6,a:.3,rng,env:'fall'})}
   else D.fnoise(b,{type:'lowpass',f:[500,150],t:.05,d:.5,a:.4,rng,env:.2});
   return wide(b,1.4,5);
  });
 def('cmb.foe.sizzle',{dur:.4,variants:3,gain:.45,priority:4,cooldown:.2,maxVoices:2,range:30},(b,rng)=>{
  D.grains(b,{d:.35,a:.8,rng,kind:'crackle',f:[3000,9000],rate:[200,40],len:[.002,.006],env:'fall'});D.fnoise(b,{type:'highpass',f:6000,d:.3,a:.3,rng,env:'fall'});boom(b,0,160,90,.1,.03,.4);return b;
 });
 def('cmb.foe.mineLaunch',{dur:.35,variants:3,gain:.5,priority:4,cooldown:.15,maxVoices:2,range:40},(b,rng)=>{
  cloud(b,rng,0,.3,.9,500,1900,[50,10]);boom(b,0,260,110,.12,.04,.4);return b;
 });
 def('cmb.foe.minePop',{dur:.4,variants:3,gain:.6,priority:5,cooldown:.08,maxVoices:3,range:50},(b,rng)=>{
  D.bubble(b,{f:900,tau:.05,rise:.8,a:1});D.bubble(b,{t:.01,f:1500,tau:.03,rise:.6,a:.6});tick(b,rng,0,2800,.6);cloud(b,rng,.02,.3,.6,500,2200,[80,10]);return wide(b,1.3,4);
 });
 def('cmb.foe.mineBoom',{dur:1.2,variants:3,gain:.95,priority:8,cooldown:.1,maxVoices:3,range:90},(b,rng)=>{
  const j=J(rng,.06);
  boom(b,0,150*j,34,.6,.16,1);D.sine(b,{d:.8,f:[60,32],a:.6,env:.2});
  D.fnoise(b,{type:'lowpass',f:[2400,160],q:.7,d:.55,a:.9,rng,env:.14});         // pressure
  D.fnoise(b,{type:'highpass',f:3500,d:.05,a:.8,rng,env:'fall'});
  cloud(b,rng,.05,1,.7,250,2300,[100,6]);rubble(b,rng,.04,.4,.3,[500,3000],[60,8]);
  D.shape(b,{type:'tanh',drive:1.6});return wide(room(b,.8,.2),1.4,8);
 });
 def('cmb.foe.sonic',{dur:.9,variants:3,gain:.85,priority:7,cooldown:.2,maxVoices:2,range:70},(b,rng)=>{
  // Pressure thump: a falling sub with a cone of filtered noise sweeping away from the source.
  boom(b,0,95,26,.7,.2,1);D.sine(b,{t:.02,d:.5,f:[190,110],a:.35,env:.12});
  D.fnoise(b,{type:'bandpass',f:[180,1800],q:1.6,t:.02,d:.5,a:.7,rng,env:'swell'});
  D.modal(b,{f:60,mode:'pipe',decay:.6,a:.3,rng});D.tremolo(b,{rate:26,depth:.3,d:.4});return wide(room(b,.6,.15),1.3,7);
 });
 def('cmb.foe.tailSlam',{dur:.8,variants:3,gain:.9,priority:7,cooldown:.15,maxVoices:2,range:70},(b,rng)=>{
  whoosh(b,rng,0,.18,.6,400,1800,1,'swell');boom(b,.16,170,38,.4,.1,1.1);D.fnoise(b,{type:'lowpass',f:[2200,200],t:.16,d:.4,a:.8,rng,env:.1});cloud(b,rng,.2,.5,.5,300,1800,[70,6]);return wide(room(b,.5,.15),1.4,6);
 });
 def('cmb.foe.harpoonHit',{dur:.55,variants:3,gain:.85,priority:7,cooldown:.1,maxVoices:3,range:50},(b,rng)=>{
  D.modal(b,{f:620*J(rng,.06),mode:'metal',decay:.4,a:.6,strike:1,rng});boom(b,0,160,55,.2,.05,.9);tick(b,rng,0,3000,.7);D.fnoise(b,{type:'bandpass',f:[1400,500],q:1,d:.12,a:.5,rng,env:.04});return wide(b,1.2,4);
 });
 def('cmb.foe.depthDrop',{dur:.6,variants:2,gain:.55,priority:5,cooldown:.15,maxVoices:3,range:60},(b,rng)=>{
  D.modal(b,{f:310,mode:'metal',decay:.3,a:.6,strike:1,rng});boom(b,0,140,70,.2,.06,.6);cloud(b,rng,.05,.5,.5,400,1500,[30,8]);return b;
 });
 // The armed charge: three beeps that speed up over 1.75 s, finishing just before the blast.
 def('cmb.foe.depthArm',{dur:1.8,variants:2,gain:.5,priority:5,cooldown:.2,maxVoices:3,range:60},(b,rng)=>{
  const j=J(rng,.04);
  [0,.55,1.0,1.3,1.5,1.65].forEach((t,i)=>{D.sine(b,{t,d:.09,f:(880+i*50)*j,a:.8,env:.04});D.sine(b,{t,d:.07,f:(1760+i*100)*j,a:.2,env:.03})});return b;
 });
 def('cmb.foe.depthBoom',{dur:2.2,variants:3,gain:1,priority:9,cooldown:.2,maxVoices:2,range:120},(b,rng)=>{
  const j=J(rng,.05);
  boom(b,0,110*j,24,1,.3,1.2);D.sine(b,{d:1.6,f:[44,26],a:.9,env:.4});
  D.fnoise(b,{type:'lowpass',f:[2000,90],q:.7,d:1.2,a:1,rng,env:.3});             // shockwave rumble
  D.fnoise(b,{type:'highpass',f:3000,d:.06,a:.8,rng,env:'fall'});
  cloud(b,rng,.08,1.9,.7,200,2200,[120,4]);rubble(b,rng,.06,1.1,.45,[300,3000],[70,4]);
  D.modal(b,{t:.3,f:70,mode:'pipe',decay:1.2,a:.25,rng});
  D.shape(b,{type:'tanh',drive:1.8});return wide(room(b,1.4,.25),1.5,10);
 });
 def('cmb.boom.lava',{dur:1.4,variants:3,gain:.85,priority:7,cooldown:.1,maxVoices:3,range:100},(b,rng)=>{
  boom(b,0,120,30,.6,.16,1);D.fnoise(b,{type:'bandpass',f:[4500,1300],q:.8,d:.7,a:.7,rng,env:.2});            // steam
  for(let i=0;i<5;i++)D.bubble(b,{t:.05+i*.07+rng()*.05,f:70+rng()*120,tau:.04,rise:1.3,a:.7});
  D.grains(b,{t:.05,d:1.2,a:.8,rng,kind:'crackle',f:[900,5500],rate:[130,10],len:[.003,.012],env:'fall'});
  rubble(b,rng,.08,.7,.3,[400,3000],[60,8]);D.shape(b,{type:'tanh',drive:1.5});return wide(room(b,.8,.2),1.4,8);
 });
 def('cmb.boom.eruption',{dur:4.0,variants:2,gain:1,priority:10,cooldown:1,maxVoices:1,range:260},(b,rng)=>{
  boom(b,0,90,22,2,.6,1.2);D.sine(b,{d:3.4,f:[38,24],a:.9,env:.9});
  D.fnoise(b,{type:'lowpass',f:[1500,70],q:.8,d:3,a:1,rng,env:.8});              // long rumble
  D.fnoise(b,{type:'bandpass',f:[3500,700],q:.7,t:.2,d:2,a:.6,rng,env:.5});      // steam / gas
  D.fnoise(b,{type:'highpass',f:3000,d:.1,a:.8,rng,env:'fall'});
  for(let i=0;i<14;i++)D.bubble(b,{t:.1+rng()*1.5,f:50+rng()*120,tau:.06,rise:1.2,a:.6});
  cloud(b,rng,.2,3.4,.6,150,1800,[80,3]);rubble(b,rng,.3,2.6,.5,[200,2600],[50,4]);
  D.grains(b,{t:.4,d:3,a:.5,rng,kind:'crackle',f:[800,5000],rate:[80,6],len:[.004,.014],env:'fall'});
  D.shape(b,{type:'tanh',drive:1.6});return wide(room(b,1.8,.25),1.6,12);
 });

 // =========================================================================================
 //  7. WORLD IMPACTS: barricade, crate, relay, door, mussel
 // =========================================================================================
 def('cmb.world.barricade',{dur:1.8,variants:3,gain:1,priority:8,cooldown:.2,maxVoices:2,range:100},(b,rng)=>{
  const j=J(rng,.05);
  boom(b,0,100*j,28,.8,.2,1.1);
  D.modal(b,{f:180*j,mode:'metal',decay:1.2,a:.6,strike:1,rng});D.modal(b,{t:.05,f:310*j,mode:'plate',decay:.8,a:.4,strike:.6,rng});
  rubble(b,rng,.04,1.3,.8,[300,4000],[130,6]);                                                   // twisted metal and rubble
  for(let i=0;i<5;i++)latch(b,rng,.2+i*.12+rng()*.08,800+rng()*1500,.4);
  D.fnoise(b,{type:'lowpass',f:[2000,150],d:.7,a:.7,rng,env:.2});cloud(b,rng,.1,1.3,.5,250,1900,[60,4]);
  return wide(room(b,.8,.2),1.4,8);
 });
 def('cmb.world.crate',{dur:.9,variants:4,gain:.8,priority:6,cooldown:.1,maxVoices:3,range:50},(b,rng)=>{
  const j=J(rng,.1);
  D.modal(b,{f:430*j,mode:'wood',decay:.15,a:.8,strike:1,rng});D.modal(b,{t:.04,f:260*j,mode:'wood',decay:.2,a:.5,rng});
  boom(b,0,140,55,.2,.05,.7);rubble(b,rng,.03,.5,.6,[500,3500],[100,10]);
  for(let i=0;i<3;i++)D.modal(b,{t:.25+i*.07+rng()*.04,f:(1500+rng()*2500),mode:'metal',decay:.12,a:.25,rng});   // pearls and fittings
  cloud(b,rng,.1,.5,.3,400,1800,[30,6]);return wide(b,1.3,5);
 });
 def('cmb.world.relay',{dur:1.0,variants:3,gain:.7,priority:6,cooldown:.1,maxVoices:3,range:50},(b,rng)=>{
  // Electric thunk, then a rising hum and a confirming double beep.
  boom(b,0,180,60,.2,.05,.9);tick(b,rng,0,2000,.7);zap(b,rng,.02,.12,1800,300,.6,3);crackle(b,rng,0,.2,.5);
  const h=D.buf(.7);hum(h,60,.6,0,.7);D.filter(h,{type:'lowpass',f:500});D.mix(b,h,{t:.1,gain:.5});D.fade(h,.1,.3);
  D.sine(b,{t:.38,d:.12,f:[700,700],a:.35,env:.05});D.sine(b,{t:.52,d:.18,f:[1050,1050],a:.35,env:.08});
  return wide(b,1.3,5);
 });
 def('cmb.world.door',{dur:2.4,variants:2,gain:.9,priority:7,cooldown:.5,maxVoices:1,range:70},(b,rng)=>{
  // Stone grind: low rumble, scraping noise with a stick-slip wobble, dust grains and a final thud.
  D.fnoise(b,{type:'lowpass',f:[220,120],q:.9,d:2,a:.9,rng,env:'swell'});
  const g=D.buf(2);D.fnoise(g,{type:'bandpass',f:[500,900],q:2.2,a:1,rng,env:'swell'});D.tremolo(g,{rate:7,depth:.7});D.mix(b,g,{t:.05,gain:.6});
  D.grains(b,{t:.1,d:1.9,a:.35,rng,kind:'noise',f:[600,4000],rate:[40,25],len:[.004,.015],env:'swell'});
  D.sine(b,{t:.1,d:1.9,f:[44,38],a:.5,env:'swell'});
  boom(b,2.05,100,32,.34,.08,1);D.modal(b,{t:2.05,f:90,mode:'plate',decay:.3,a:.3,rng});
  return wide(room(b,.9,.2),1.4,7);
 });
 def('cmb.mussel.crack',{dur:.38,variants:4,gain:.7,priority:6,cooldown:.05,maxVoices:3,range:45},(b,rng)=>{
  const j=J(rng,.1);
  D.modal(b,{f:620*j,mode:'shell',decay:.18,a:.8,strike:1,rng});tick(b,rng,0,2600,.6);boom(b,0,150,60,.14,.04,.6);
  D.grains(b,{t:.02,d:.2,a:.5,rng,kind:'click',f:[1500,6000],rate:[90,15],env:'fall'});return wide(b,1.2,4);
 });
 def('cmb.mussel.open',{dur:1.3,variants:3,gain:.85,priority:7,cooldown:.2,maxVoices:2,range:55},(b,rng)=>{
  const j=J(rng,.06);
  D.grains(b,{d:.12,a:.8,rng,kind:'click',f:[1200,6000],rate:[200,40],env:'fall'});                // shell cracking
  D.modal(b,{t:.05,f:420*j,mode:'shell',decay:.4,a:.9,strike:1,rng});boom(b,.05,150,45,.3,.08,.9);       // pop
  D.osc(b,{t:.08,d:.35,type:'saw',f:[130,95],a:.3,env:'swell'});D.filter(b,{type:'bandpass',f:[500,900],q:3,t:.08,d:.35});   // creaking hinge
  for(let i=0;i<9;i++)D.bubble(b,{t:.12+i*.07+rng()*.05,f:600+i*140+rng()*200,tau:.03,rise:.8,a:.6});   // oxygen bubbles
  cloud(b,rng,.1,1.1,.5,500,2400,[40,6]);
  for(let i=0;i<3;i++)D.modal(b,{t:.3+i*.12,f:1400*(1+i*.45)*j,mode:'glass',decay:.5,a:.18,rng});          // pearl glint
  return wide(room(b,.7,.2),1.5,7);
 });

 // =========================================================================================
 //  8. SHIELD, GUARD AND LEGACY NAME OVERRIDES
 // =========================================================================================
 def('parry',{dur:.8,variants:3,gain:.8,priority:8,cooldown:.1,maxVoices:2,range:60},(b,rng)=>{
  D.modal(b,{f:1480*J(rng,.03),mode:'bell',decay:.7,a:.8,strike:1,rng});D.modal(b,{t:.004,f:2220,mode:'glass',decay:.45,a:.45,rng});
  tick(b,rng,0,3800,.8);D.fnoise(b,{type:'highpass',f:5500,d:.06,a:.5,rng,env:'fall'});boom(b,0,200,80,.15,.04,.5);
  return wide(room(b,.5,.15),1.5,6);
 });
 def('guardClink',{dur:.4,variants:3,gain:.65,priority:5,cooldown:.05,maxVoices:3,range:50},(b,rng)=>{
  D.modal(b,{f:1150*J(rng,.08),mode:'metal',decay:.28,a:.8,strike:1,rng});tick(b,rng,0,3500,.7);boom(b,0,170,80,.1,.03,.4);return wide(b,1.2,4);
 });
 def('shieldHit',{dur:.55,variants:3,gain:.7,priority:6,cooldown:.05,maxVoices:3,range:50},(b,rng)=>{
  boom(b,0,220,90,.2,.05,.9);D.modal(b,{f:960*J(rng,.05),mode:'bowl',decay:.4,a:.6,strike:.5,rng});D.fnoise(b,{type:'bandpass',f:[3500,1200],q:1.2,d:.12,a:.4,rng,env:.04});cloud(b,rng,.03,.3,.3,800,2600,[40,10]);return wide(b,1.4,5);
 });
 def('shieldBreak',{dur:1.0,variants:3,gain:.9,priority:8,cooldown:.2,maxVoices:2,range:70},(b,rng)=>{
  D.grains(b,{d:.6,a:1,rng,kind:'click',f:[1500,10000],rate:[320,12],env:'fall'});shimmer(b,rng,0,2200,6,.6,.5);D.fnoise(b,{type:'highpass',f:4000,d:.4,a:.7,rng,env:.1});
  boom(b,0,170,50,.4,.1,.8);cloud(b,rng,.1,.8,.5,400,2400,[60,5]);return wide(room(b,.7,.2),1.6,8);
 });
 def('shieldUp',{dur:.7,variants:3,gain:.6,priority:5,cooldown:.1,maxVoices:2,range:50},(b,rng)=>{
  D.sine(b,{f:[320,900,'lin'],d:.45,a:.4,env:'swell'});D.sine(b,{t:.05,f:[480,1350,'lin'],d:.4,a:.25,env:'swell'});
  D.fnoise(b,{type:'bandpass',f:[800,4500],q:1.2,d:.4,a:.3,rng,env:'swell'});D.modal(b,{t:.38,f:1320,mode:'bowl',decay:.3,a:.3,rng});return wide(b,1.5,6);
 });
 // Legacy foley names used by older call sites (playFoley): the same character as the cmb versions.
 def('impact',{warm:true,dur:.4,variants:4,gain:.75,priority:6,cooldown:.03,maxVoices:5,range:60},(b,rng)=>{hitBuilders.flesh(b,rng,false);return wide(b,1.2,4)});
 def('impactHeavy',{dur:.7,variants:3,gain:.95,priority:8,cooldown:.05,maxVoices:3,range:80},(b,rng)=>{hitBuilders.flesh(b,rng,true);return wide(room(b,.4,.12),1.3,5)});
 def('whip',{dur:.6,variants:4,gain:.9,priority:7,cooldown:.1,maxVoices:2},whipBuild);
 def('freeze',{dur:.9,variants:3,gain:.8,priority:6,cooldown:.08,maxVoices:3,range:70},(b,rng)=>{
  D.grains(b,{d:.65,a:.9,rng,kind:'crackle',f:[2500,9000],rate:[160,18],len:[.003,.01],env:'fall'});D.modal(b,{f:2850*J(rng,.1),mode:'glass',decay:.6,a:.4,strike:.6,rng});
  D.fnoise(b,{type:'bandpass',f:[7000,3500],q:2,d:.3,a:.5,rng,env:.1});D.sine(b,{t:.02,d:.25,f:[140,80],a:.35,env:.07});return wide(b,1.4,5);
 });
 def('shatter',{dur:.65,variants:4,gain:.85,priority:7,cooldown:.05,maxVoices:4},shatterBuild(false));
 def('suitChange',{dur:1.1,variants:2,gain:.8,priority:7,cooldown:.2,maxVoices:1},(b,rng)=>{
  servo(b,rng,0,.6,300,760,.55);for(let i=0;i<6;i++){const t=.1+i*.08;latch(b,rng,t,1500+rng()*1400,.5);if(i%2===0)clunk(b,rng,t+.01,.4)}
  clunk(b,rng,.66,.8);D.modal(b,{t:.66,f:880,mode:'bowl',decay:.5,a:.4,rng});return wide(room(b,.5,.15),1.4,6);
 });
 def('crate',{dur:.9,variants:4,gain:.8,priority:6,cooldown:.1,maxVoices:3,range:50},(b,rng)=>{
  D.modal(b,{f:430*J(rng,.1),mode:'wood',decay:.15,a:.8,strike:1,rng});boom(b,0,140,55,.2,.05,.7);rubble(b,rng,.03,.5,.6,[500,3500],[100,10]);
  for(let i=0;i<3;i++)D.modal(b,{t:.25+i*.07+rng()*.04,f:1500+rng()*2500,mode:'metal',decay:.12,a:.25,rng});return wide(b,1.3,5);
 });
 def('relay',{dur:1.0,variants:3,gain:.7,priority:6,cooldown:.1,maxVoices:3,range:50},(b,rng)=>{
  boom(b,0,180,60,.2,.05,.9);tick(b,rng,0,2000,.7);zap(b,rng,.02,.12,1800,300,.6,3);crackle(b,rng,0,.2,.5);
  const h=D.buf(.7);hum(h,60,.6,0,.7);D.filter(h,{type:'lowpass',f:500});D.fade(h,.1,.3);D.mix(b,h,{t:.1,gain:.5});
  D.sine(b,{t:.38,d:.12,f:[700,700],a:.35,env:.05});D.sine(b,{t:.52,d:.18,f:[1050,1050],a:.35,env:.08});return wide(b,1.3,5);
 });
 def('clamOpen',{dur:1.3,variants:3,gain:.85,priority:7,cooldown:.2,maxVoices:2,range:55},(b,rng)=>{
  D.grains(b,{d:.12,a:.8,rng,kind:'click',f:[1200,6000],rate:[200,40],env:'fall'});D.modal(b,{t:.05,f:420*J(rng,.06),mode:'shell',decay:.4,a:.9,strike:1,rng});boom(b,.05,150,45,.3,.08,.9);
  for(let i=0;i<9;i++)D.bubble(b,{t:.12+i*.07+rng()*.05,f:600+i*140+rng()*200,tau:.03,rise:.8,a:.6});cloud(b,rng,.1,1.1,.5,500,2400,[40,6]);return wide(room(b,.7,.2),1.5,7);
 });
 def('eruption',{dur:4.0,variants:2,gain:1,priority:10,cooldown:1,maxVoices:1,range:260},(b,rng)=>{
  boom(b,0,90,22,2,.6,1.2);D.sine(b,{d:3.4,f:[38,24],a:.9,env:.9});D.fnoise(b,{type:'lowpass',f:[1500,70],q:.8,d:3,a:1,rng,env:.8});
  D.fnoise(b,{type:'bandpass',f:[3500,700],q:.7,t:.2,d:2,a:.6,rng,env:.5});for(let i=0;i<14;i++)D.bubble(b,{t:.1+rng()*1.5,f:50+rng()*120,tau:.06,rise:1.2,a:.6});
  cloud(b,rng,.2,3.4,.6,150,1800,[80,3]);rubble(b,rng,.3,2.6,.5,[200,2600],[50,4]);D.shape(b,{type:'tanh',drive:1.6});return wide(room(b,1.8,.25),1.6,12);
 });
})();

// =============================================================================
//  PART 2: TRIGGER LAYER. Global cs* functions called from the game files behind typeof guards.
//  Every function returns true when it produced sound (so the caller can skip its old foley) and false otherwise.
// =============================================================================
const csState={charge:null,chainT:-9,chainN:0,projN:0,hits:0};
const csFireNames={tide:['cmb.tide.fire','cmb.tide.heavy'],breaker:['cmb.breaker.fire','cmb.breaker.fire'],arc:['cmb.arc.fire','cmb.arc.fire'],
 frost:['cmb.frost.fire','cmb.frost.nova'],thermal:['cmb.thermal.fire','cmb.thermal.burst'],lumen:['cmb.lumen.fire','cmb.lumen.flash'],volt:['cmb.volt.fire','cmb.volt.discharge']};
const csChargePing={tide:1.26,frost:1.18,thermal:.72,lumen:1.32,volt:.88};
const csFlightNames={tide:'cmb.proj.tide',frost:'cmb.proj.frost',ember:'cmb.proj.ember',lumen:'cmb.proj.lumen',volt:'cmb.proj.volt',harpoon:'cmb.proj.harpoon',mine:'cmb.proj.mine'};
const csFoeSounds={
 'spines/launch':['cmb.foe.spines',.85],'spines/hit':['cmb.foe.spineHit',.95,'self'],
 'spit/launch':['cmb.foe.spitLaunch',.8],'ink/launch':['cmb.foe.inkLaunch',.8],
 'spit/land':['cmb.foe.spitLand',.9],'ink/land':['cmb.foe.inkLand',.9],
 'cloud/hit':['cmb.foe.sizzle',.8,'self'],
 'mine/launch':['cmb.foe.mineLaunch',.7],'mine/pop':['cmb.foe.minePop',.9],'mine/boom':['cmb.foe.mineBoom',1,'duck'],
 'sonic/launch':['cmb.foe.sonic',.95],'tail/launch':['cmb.foe.tailSlam',.95],
 'harpoon/hit':['cmb.foe.harpoonHit',.95,'self'],
 'depth/drop':['cmb.foe.depthDrop',.8],'depth/boom':['cmb.foe.depthBoom',1,'duck']
};
const csStatusSounds={freeze:'cmb.status.freeze',shatter:'cmb.status.shatter',shatterKill:'cmb.status.shatterKill',ignite:'cmb.status.ignite',blind:'cmb.status.blind',stun:'cmb.status.stun',chill:'cmb.status.chill'};
function csReady(){return typeof sfx==='function'&&typeof sfxHas==='function'}
function csPlay(name,pos,opts){
 if(!csReady()||!sfxHas(name))return null;
 try{return sfx(name,pos||null,opts||{})||null}catch(error){return null}
}
function csDuck(bus,amount,seconds){if(typeof sfxDuck==='function'){try{sfxDuck(bus,amount,seconds)}catch(error){}}}
const csSuit=()=>typeof suit==='string'?suit:'tide';
// ---- the player's own shots --------------------------------------------------------------------------------------
function csFire(rig,heavy){
 const pair=csFireNames[rig];
 if(!pair||!csReady())return false;
 const name=pair[heavy?1:0];
 if(!sfxHas(name))return false;
 csPlay(name,null,{vol:heavy?1:.9});
 if(heavy||rig==='breaker')csDuck('amb',rig==='volt'?.45:.35,.4);
 return true;
}
function csDry(rig){return !!csPlay('cmb.dry',null,{vol:.75,rate:rig==='breaker'?.8:rig==='lumen'?1.25:1})}
function csChargeUpdate(progress){
 const rig=csSuit(),name='cmb.'+rig+'.charge';
 if(!csReady()||typeof sfxLoop!=='function'||!sfxHas(name))return false;
 const k=Math.max(0,Math.min(1,progress));
 csState.charge=rig;
 // Tide's loop is already pitched up in its design; its sweep also starts and ends higher (0.88 -> 1.68 instead of 0.78 -> 1.40).
 const rate=rig==='tide'?.88+.80*Math.pow(k,1.45):.78+.62*Math.pow(k,1.45);
 sfxLoop('cmb.charge',name,null,{vol:.35+.65*Math.pow(k,1.2),rate,fade:.12});
 return true;
}
function csChargeEnd(){
 if(csState.charge&&typeof sfxStop==='function')sfxStop('cmb.charge',.08);
 csState.charge=null;
}
function csChargeFull(){return !!csPlay('cmb.charge.ping',null,{vol:.8,rate:csChargePing[csSuit()]||1})}
// ---- suits ---------------------------------------------------------------------------------------------------------
function csSuitChange(from,to,seconds){
 const name='cmb.suit.'+to;
 if(!csReady()||!sfxHas(name))return false;
 csPlay(name,null,{vol:1});
 csDuck('amb',.3,.7);
 csPlay('cmb.hum.'+to,null,{vol:1,delay:Math.max(.2,(seconds||.7)*1.05)});
 return true;
}
function csSuitFound(){return !!csPlay('cmb.suit.found',null,{vol:.9})}
function csSprint(){return !!csPlay('cmb.sprint',null,{vol:.6})}
// ---- hits and kills -----------------------------------------------------------------------------------------------
function csMaterial(e){
 if(e.frozen>0)return 'ice';
 const role=e.role,name=String(role&&role.name||'').toLowerCase(),body=role&&role.body;
 if(body==='turtle'||/turtle/.test(name))return 'shell';
 if(e.sentinel||e.kind==='diver'||/robot|drone|sentry|mech/.test(name))return 'metal';
 if(e.kind==='octopus'||body==='squid'||body==='kraken'||body==='octopus'||/octopus|squid|kraken|jelly/.test(name))return 'soft';
 return 'flesh';
}
function csHit(e,amount,damage){
 if(!csReady()||!sfxHas('cmb.hit.flesh'))return false;
 const killed=!e.hp,heavy=amount>=3||killed,big=!!(e.boss||e.guardian||(e.hitR||0)>=2.4);
 const name='cmb.hit.'+csMaterial(e)+(heavy?'Heavy':'');
 csPlay(name,e,{vol:Math.min(1.25,.62+.1*(damage||amount||1))*(big?1.15:1),rate:big?.78:(e.hitR||0)>=1.6?.9:1});
 if(typeof csTick==='function')csTick(e,damage||amount||1);
 if(heavy)csDuck('amb',.3,.3);
 return true;
}
function csTick(e,damage){
 const crit=e.frozen>0||e.openTime>0||damage>=3||(typeof riposte!=='undefined'&&riposte>0);
 return !!csPlay(crit?'cmb.tick.crit':'cmb.tick',null,{vol:crit?.6:.5,rate:Math.min(1.45,.85+damage*.09)});
}
function csKill(e){
 const big=!!(e.boss||e.guardian);
 if(big)csDuck('amb',.5,1.2);
 return !!csPlay(big?'cmb.kill.big':'cmb.kill',null,{vol:big?.9:.6});
}
function csWhip(struck){
 if(!csReady()||!sfxHas('cmb.whip'))return false;
 csPlay('cmb.whip',null,{vol:1});
 if(struck)csPlay('cmb.whip.hit',null,{vol:Math.min(1.2,.7+.15*struck),delay:.07});
 return true;
}
// ---- projectile flight, near misses, ends -----------------------------------------------------------------------
function csProj(kind,obj){
 if(!obj||obj.csId)return;
 obj.csKind=kind;obj.csId='cmb.p'+(csState.projN=(csState.projN+1)%96);obj.csD=undefined;
 csFlight(obj);
}
function csFlight(obj){
 const name=csFlightNames[obj.csKind];
 if(!name||typeof sfxEmit!=='function'||!sfxHas(name))return;
 sfxEmit(obj.csId,name,obj,{vol:obj.heavy?1:.8,rate:obj.heavy?.78:obj.csKind==='harpoon'?.9:1,fade:.05});
}
const csEnded=o=>o.life!==undefined&&o.age!==undefined?o.age>=o.life:!(o.t>0);
function csProjStep(list,dt,kind){
 if(!csReady())return;
 for(const o of list){
  if(o.csDone)continue;
  if(!o.csId&&kind)csProj(kind,o);
  if(csEnded(o)){csProjEnd(o);continue}
  if(!o.csId)continue;
  csFlight(o);
  if(o.csKind==='harpoon'||o.csKind==='spine'){
   const d=typeof p==='object'?Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z):99;
   if(!o.csNear&&o.csD!==undefined&&d>o.csD&&o.csD<2.6&&o.csD>.8&&!o.refl){o.csNear=true;csPlay('cmb.nearmiss',o,{vol:.85,range:30})}
   o.csD=d;
  }
 }
}
function csProjEnd(o){
 o.csDone=true;
 if(o.csId&&typeof sfxStop==='function')sfxStop(o.csId,.05);
 const kind=o.csKind,how=o.end;
 if(how==='enemy'||o.refl)return;
 if(how==='hit'){csFoe(kind==='harpoon'?'harpoon':'spines','hit',null);return}
 const solid={tide:o.heavy?'cmb.hit.rockHeavy':'cmb.hit.rock',frost:'cmb.hit.ice',ember:'cmb.foe.sizzle',lumen:'cmb.hit.rock',volt:'cmb.volt.hop',spine:'cmb.hit.rock',harpoon:'cmb.hit.metal'}[kind];
 if(how==='rock'&&solid)csPlay(solid,o,{vol:.5,range:45});
 else if(how==='kelp')csPlay('cmb.hit.kelp',o,{vol:.6});
 else if(how===undefined&&kind==='volt')csPlay('cmb.volt.hop',o,{vol:.35,rate:1.2,range:40});
 else if(how===undefined&&(kind==='tide'||kind==='frost'||kind==='ember'||kind==='lumen'))csPlay('cmb.hit.splash',o,{vol:.4,range:40});
}
// Enemy projectiles and area attacks. `at` is a position (or null for sounds on Sola herself).
function csFoe(kind,phase,at){
 const def=csFoeSounds[kind+'/'+phase];
 if(!def||!csReady())return false;
 const pos=def[2]==='self'?null:at;
 csPlay(def[0],pos,{vol:def[1]});
 if(def[2]==='duck')csDuck('amb',.4,.6);
 if(kind==='depth'&&phase==='drop')csPlay('cmb.foe.depthArm',at,{vol:.7,delay:.1});
 return true;
}
function csBoom(kind,at){
 const name=kind==='eruption'?'cmb.boom.eruption':kind==='lava'?'cmb.boom.lava':null;
 if(!name||!csReady()||!sfxHas(name))return false;
 csPlay(name,at,{vol:kind==='eruption'?1:.9});
 csDuck('amb',kind==='eruption'?.45:.25,kind==='eruption'?3:.6);
 return true;
}
function csWorld(kind,at){
 const name={door:'cmb.world.door',barricade:'cmb.world.barricade'}[kind];
 if(!name||!csReady()||!sfxHas(name))return false;
 csPlay(name,at,{vol:1});
 if(kind==='barricade')csDuck('amb',.4,1);
 return true;
}
function csMussel(stage,s,how,fraction){
 const at={x:s.x,y:s.bed+s.size*.4,z:s.z};
 if(stage==='open')return !!csPlay('cmb.mussel.open',at,{vol:s.big?1.1:.9,rate:s.big?.8:1});
 const strong=how==='ram'||how==='charged'||how==='shock';
 return !!csPlay('cmb.mussel.crack',at,{vol:strong?1:.8,rate:(strong?.82:1)*(.85+.5*(fraction||0))});
}
function csStatus(kind,e){
 const name=csStatusSounds[kind];
 if(!name||!csReady()||!sfxHas(name))return false;
 return !!csPlay(name,e,{vol:kind==='chill'?.6:.8});
}
// Chain lightning hop: each successive hop within a volley is pitched up.
function csArc(a,b,kind){
 const now=typeof time==='number'?time:0;
 if(now-csState.chainT>.35)csState.chainN=0;
 csState.chainT=now;
 const n=csState.chainN++;
 return !!csPlay(kind==='volt'?'cmb.volt.hop':'cmb.arc.hop',b,{vol:Math.max(.35,.85-n*.04),rate:1+.09*Math.min(n,8)});
}
