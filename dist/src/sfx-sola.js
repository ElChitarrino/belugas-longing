'use strict';
// =============================================================================
//  SOLA, MOTE AND UI SOUNDS  (package 2 of the sound overhaul)
//
//  Part 1  sound designs: every sound is registered with sfxRegister (see sfx.js) and synthesised with the
//          `dsp` library. Designs follow transient + body + tail, three to five parameter-randomised variants.
//  Part 2  triggers: a per-tick state watcher plus typeof-guarded wrappers around existing game functions, and
//          one delegated DOM listener that gives every button, select, slider and checkbox its sound.
//
//  Names: sola.* body and breath, sola.v.* Sola's voice, sola.hurt*, pick.* pickups, mote.*, npc.*, ui.*.
//  Overrides of the legacy foley names: hurt heal roll shieldUp shieldHit shieldBreak parry guardClink warn warnHot
//  crate relay buoy levelRing.
//  Everything is a no-op when the engine (sfx.js) is missing, so audio never blocks the game.
// =============================================================================
const SOLA_SOUNDS=[];
(function solaDesigns(){
 if(typeof sfxRegister!=='function'||typeof dsp==='undefined')return;
 const D=dsp;
 // ---- helpers ---------------------------------------------------------------------------------------------------
 const R=(rng,a,b)=>a+(b-a)*rng();
 const finish=(b,peak,out=.02)=>{D.dc(b);D.fade(b,.002,out);D.norm(b,peak);return b};
 // Register and remember the name (the test walks SOLA_SOUNDS).
 function S(name,dur,o,synth){SOLA_SOUNDS.push(name);const spec={dur,variants:3,...o,synth};if(spec.bus==='ui')spec.priority=8;sfxRegister(name,spec)}
 // A beluga call: a list of segments [start,length,hzFrom,hzTo,level]. Sine whistle with FM roughness over a nasal formant layer.
 function call(b,segs,o={}){
  const a=o.a??1,t0=o.t??0,env=o.env||'swell';
  for(const [st,du,f1,f2,amp=1] of segs){
   D.osc(b,{f:[f1,f2],t:t0+st,d:du,a:a*amp*.55,env,vib:{rate:o.vr||6,depth:o.vd??.3,delay:.05},fm:{r:o.fr||2,i:o.rough??.7,decay:du*.8}});
   D.formant(b,{f0:[f1,f2],vowel:o.vowel||'nasal',breath:o.breath??.06,t:t0+st,d:du,a:a*amp*.3,env,size:o.size||1.3});
  }
 }
 const ping=(b,f,t,a,decay,mode='glass',strike=.5)=>D.modal(b,{f,mode,decay,t,a,strike,strikeHz:5200});
 const puff=(b,t,d,a,f0,f1)=>{D.fnoise(b,{type:'bandpass',f:[f0,f1],q:.8,color:'pink',t,d,a,env:'swell'})};
 const thump=(b,t,a,f0,f1,tau=.09)=>D.sine(b,{f:[f0,f1],t,d:tau*5,a,env:tau});

 // =========================================================================================================================
 //  1. SOLA'S BODY
 // =========================================================================================================================
 // Swim strokes: idle fin ripple, cruise, sprint tail beat, rising and diving bubble trails, and a turn swish.
 S('sola.stroke.idle',.6,{variants:4,bus:'sfx',cooldown:.12,maxVoices:3,priority:1},(rng)=>{
  const b=D.buf(.6),f=R(rng,280,420);
  D.fnoise(b,{type:'bandpass',f:[f,f*1.7],q:.7,color:'pink',env:'swell',a:.5,d:.5,t:.02});
  D.fnoise(b,{type:'lowpass',f:[240,110],t:.05,d:.45,env:'swell',a:.4});
  for(let i=0,n=2+rng.int(3);i<n;i++)D.bubble(b,{f:R(rng,600,1700),t:.12+rng()*.38,a:.1+rng()*.12});
  return finish(b,.55,.1);
 });
 S('sola.stroke.cruise',.7,{variants:4,bus:'sfx',cooldown:.1,maxVoices:3,priority:1},(rng)=>{
  const b=D.buf(.7),f=R(rng,380,600);
  thump(b,.02,.5,R(rng,100,125),50,.08);
  D.fnoise(b,{type:'bandpass',f:[f,f*2.4],q:.8,color:'pink',env:'swell',a:.7,d:.55,t:.02});
  D.fnoise(b,{type:'lowpass',f:[300,120],t:.06,d:.5,env:'swell',a:.5});
  D.bubbles(b,{rate:[26,5],fmin:500,fmax:1900,t:.18,d:.4,a:.18,env:'fall'});
  return finish(b,.7,.12);
 });
 S('sola.stroke.sprint',.85,{variants:4,bus:'sfx',cooldown:.1,maxVoices:3,priority:2},(rng)=>{
  const b=D.buf(.85),f=R(rng,520,780);
  thump(b,.0,1,R(rng,78,98),38,.11);D.click(b,{t:0,a:.4,len:.0015,f:240});
  D.fnoise(b,{type:'bandpass',f:[f,f*3.8],q:.9,color:'pink',env:'swell',a:1,d:.6,t:.015,order:2});
  D.fnoise(b,{type:'highpass',f:[1600,2600],t:.04,d:.35,env:'fall',a:.3});
  D.fnoise(b,{type:'lowpass',f:[500,140],t:.04,d:.65,env:'swell',a:.7});
  D.bubbles(b,{rate:[70,8],fmin:500,fmax:2400,t:.1,d:.65,a:.34,env:'fall'});
  return finish(b,.82,.16);
 });
 S('sola.stroke.rise',1,{variants:3,bus:'sfx',cooldown:.5,maxVoices:2,priority:1},(rng)=>{
  const b=D.buf(1);
  D.bubbles(b,{rate:[28,70,'lin'],fmin:400,fmax:1500,t:0,d:.8,a:.34,env:'swell',rise:1});
  D.fnoise(b,{type:'bandpass',f:[300,1500],q:.7,color:'pink',env:'swell',a:.5,d:.8});
  thump(b,.0,.3,90,50,.07);
  return finish(b,.55,.15);
 });
 S('sola.stroke.dive',1,{variants:3,bus:'sfx',cooldown:.5,maxVoices:2,priority:1},(rng)=>{
  const b=D.buf(1);
  D.fnoise(b,{type:'bandpass',f:[1500,260],q:.7,color:'pink',env:'swell',a:.6,d:.85});
  D.bubbles(b,{rate:[60,10],fmin:600,fmax:2000,t:0,d:.75,a:.3,env:'fall'});
  thump(b,.05,.35,110,45,.09);
  return finish(b,.55,.15);
 });
 S('sola.turn',.4,{variants:3,bus:'sfx',cooldown:.25,maxVoices:2,priority:1},(rng)=>{
  const b=D.buf(.4);
  D.fnoise(b,{type:'bandpass',f:[R(rng,1000,1300),R(rng,300,420)],q:.9,color:'pink',env:'swell',a:.7,d:.34,t:.01});
  D.bubble(b,{f:R(rng,800,1300),t:.18,a:.15});
  return finish(b,.35,.08);
 });
 // Water entering and leaving.
 S('sola.splash.big',1.7,{variants:4,bus:'sfx',cooldown:.4,maxVoices:2,priority:3},(rng)=>{
  const b=D.buf(1.7);
  D.fnoise(b,{type:'bandpass',f:[4200,700],q:.6,color:'white',d:.5,a:1,env:'fall',order:2});
  D.fnoise(b,{type:'lowpass',f:[1800,260],d:.9,a:.9,env:.3});
  thump(b,.0,.8,R(rng,80,100),36,.14);
  D.bubbles(b,{rate:[90,6],fmin:300,fmax:2400,t:.05,d:1.4,a:.45,env:'fall'});
  D.grains(b,{rate:[160,10],kind:'bubble',f:[1500,5000],len:[.004,.01],amp:[.1,.4],t:.1,d:1,a:.3,env:'fall'});
  return finish(b,.8,.3);
 });
 S('sola.splash.small',.8,{variants:4,bus:'sfx',cooldown:.25,maxVoices:3,priority:2},(rng)=>{
  const b=D.buf(.8);
  D.fnoise(b,{type:'bandpass',f:[3500,900],q:.7,d:.3,a:.9,env:'fall'});
  thump(b,0,.4,R(rng,110,140),55,.07);
  D.bubbles(b,{rate:[60,6],fmin:500,fmax:2400,t:.04,d:.6,a:.4,env:'fall'});
  return finish(b,.6,.15);
 });
 S('sola.plunge',1.4,{variants:3,bus:'sfx',cooldown:.4,maxVoices:2,priority:3},(rng)=>{
  const b=D.buf(1.4);
  D.fnoise(b,{type:'lowpass',f:[3000,300],d:.7,a:1,env:.22});
  D.fnoise(b,{type:'bandpass',f:[2200,500],q:.7,d:.4,a:.7,env:'fall'});
  thump(b,.01,.9,70,32,.16);
  D.bubble(b,{f:R(rng,160,230),tau:.07,rise:1.2,t:.08,a:.7});
  D.bubbles(b,{rate:[120,8],fmin:250,fmax:2200,t:.06,d:1.1,a:.4,env:'fall'});
  return finish(b,.75,.25);
 });
 S('sola.drip',.35,{variants:5,bus:'sfx',cooldown:.3,maxVoices:3,priority:0},(rng)=>{
  const b=D.buf(.35),f=R(rng,900,1900);
  D.bubble(b,{f,tau:.012,rise:.9,a:.9});D.bubble(b,{f:f*1.5,tau:.006,rise:.5,t:.002,a:.3});
  D.fnoise(b,{type:'bandpass',f:3400,q:2,d:.03,a:.15,env:'fall'});
  return finish(b,.28,.1);
 });
 // Breath: an air exhale, the surfacing blowhole gasp and low-air stress.
 S('sola.exhale',1,{variants:4,bus:'sfx',cooldown:2,maxVoices:1,priority:1},(rng)=>{
  const b=D.buf(1);
  D.bubbles(b,{rate:[45,5],fmin:300,fmax:1500,t:.02,d:.85,a:.5,env:'fall'});
  puff(b,0,.35,.35,900,500);
  D.fnoise(b,{type:'lowpass',f:[400,150],d:.7,a:.3,env:'swell'});
  return finish(b,.4,.2);
 });
 S('sola.gasp',1.2,{variants:3,bus:'sfx',cooldown:1.5,maxVoices:1,priority:3},(rng)=>{
  const b=D.buf(1.2);
  // The blow: a sharp pressurised burst through the blowhole, then a long in-draw with a tight whistle in it.
  D.fnoise(b,{type:'bandpass',f:[2600,900],q:1,color:'white',d:.3,a:1,env:'fall',order:2});
  D.formant(b,{f0:[260,200],vowel:'o',whisper:true,t:0,d:.3,a:.7,env:'fall'});
  thump(b,0,.3,140,70,.05);
  D.fnoise(b,{type:'bandpass',f:[900,2100],q:.9,color:'pink',t:.34,d:.55,a:.7,env:'swell'});
  D.osc(b,{f:[R(rng,1500,1750),R(rng,2100,2400)],t:.4,d:.4,a:.1,env:'swell',vib:{rate:7,depth:.4,delay:.05}});
  D.bubbles(b,{rate:[30,4],fmin:600,fmax:2000,t:.12,d:.8,a:.2,env:'fall'});
  return finish(b,.6,.2);
 });
 // Heart beat for low health or low air. Two pulses (lub-dub) under a muffled chest.
 S('sola.heart',.8,{variants:3,bus:'sfx',cooldown:.25,maxVoices:1,priority:8},(rng)=>{
  const b=D.buf(.8);
  thump(b,0,1,R(rng,58,66),38,.07);D.fnoise(b,{type:'lowpass',f:130,d:.12,a:.55,env:.04});
  thump(b,.24,.65,R(rng,52,60),34,.07);D.fnoise(b,{type:'lowpass',f:110,t:.24,d:.12,a:.35,env:.04});
  D.filter(b,{type:'lowpass',f:260,q:.7});
  return finish(b,.8,.06);
 });
 S('sola.pressure',2.2,{variants:2,bus:'sfx',cooldown:2,maxVoices:1,priority:2},(rng)=>{
  const b=D.buf(2.2);
  D.fnoise(b,{type:'lowpass',f:[90,160,'lin'],color:'brown',env:'swell',a:1});
  D.sine(b,{f:[36,31],a:.5,env:'swell'});D.sine(b,{f:[72,64],a:.25,env:'swell'});
  D.tremolo(b,{rate:1.7,depth:.4});
  return finish(b,.6,.4);
 });
 S('sola.airwarn',.9,{variants:2,bus:'sfx',cooldown:1.2,maxVoices:1,priority:8},(rng,v)=>{
  // A muffled twin sonar ping from the air gauge.
  const b=D.buf(.9),f=v?600:520;
  ping(b,f,0,.8,.35,'bowl',.1);ping(b,f*1.5,.2,.7,.4,'bowl',.1);
  D.filter(b,{type:'lowpass',f:1600,q:.6});D.echo(b,{time:.11,fb:.3,mix:.3,damp:.5});
  return finish(b,.55,.15);
 });
 S('sola.drown',1.3,{variants:3,bus:'sfx',cooldown:.8,maxVoices:1,priority:9},(rng)=>{
  const b=D.buf(1.3);
  D.bubbles(b,{rate:[110,20],fmin:150,fmax:900,d:1.1,a:.8,env:'fall',rise:1.2});
  D.osc(b,{f:[140,70],d:.9,a:.4,env:'swell',fm:{r:1.5,i:3,decay:.6},vib:{rate:9,depth:.8}});
  D.fnoise(b,{type:'lowpass',f:[1200,200],d:1.1,a:.6,env:'fall'});
  thump(b,.0,.7,100,40,.1);
  return finish(b,.75,.2);
 });
 S('sola.tired',1.1,{variants:3,bus:'sfx',cooldown:3,maxVoices:1,priority:2},(rng)=>{
  const b=D.buf(1.1);
  for(const [t,a] of [[0,1],[.5,.8]]){
   D.bubbles(b,{rate:[50,6],fmin:350,fmax:1300,t,d:.4,a:.4*a,env:'fall'});
   D.fnoise(b,{type:'bandpass',f:[800,420],q:.8,color:'pink',t,d:.4,a:.5*a,env:'swell'});
   D.formant(b,{f0:[170,130],vowel:'uh',breath:.7,t,d:.3,a:.3*a,env:'swell'});
  }
  return finish(b,.5,.2);
 });
 S('sola.recover',.8,{variants:2,bus:'sfx',cooldown:2,maxVoices:1,priority:2},(rng)=>{
  const b=D.buf(.8);
  D.fnoise(b,{type:'bandpass',f:[600,1800],q:.7,color:'pink',d:.4,a:.5,env:'swell'});
  ping(b,1568,.28,.3,.4);ping(b,2093,.38,.2,.4);
  return finish(b,.4,.15);
 });
 // Collisions with the world.
 S('sola.bump.rock',.5,{variants:4,bus:'sfx',cooldown:.3,maxVoices:2,priority:2},(rng)=>{
  const b=D.buf(.5);
  thump(b,0,1,R(rng,85,115),40,.07);D.fnoise(b,{type:'lowpass',f:[1200,250],d:.2,a:.8,env:.05});
  D.modal(b,{f:R(rng,190,260),mode:'wood',decay:.18,a:.5,strike:.3});
  return finish(b,.8,.1);
 });
 S('sola.bump.metal',.9,{variants:4,bus:'sfx',cooldown:.3,maxVoices:2,priority:2},(rng)=>{
  const b=D.buf(.9),f=R(rng,150,240);
  thump(b,0,.7,110,50,.06);
  D.modal(b,{f,mode:'plate',decay:.7,a:.9,strike:.5,strikeHz:1800});
  D.modal(b,{f:f*1.47,mode:'metal',decay:.4,a:.4,t:.003});
  D.filter(b,{type:'lowpass',f:3800,q:.5});
  return finish(b,.8,.2);
 });
 S('sola.bump.coral',.55,{variants:4,bus:'sfx',cooldown:.3,maxVoices:2,priority:2},(rng)=>{
  const b=D.buf(.55);
  thump(b,0,.5,130,60,.05);
  D.grains(b,{rate:[220,20],kind:'crackle',f:[1500,5000],len:[.002,.006],amp:[.3,1],d:.35,a:.7,env:'fall'});
  D.bubbles(b,{rate:20,fmin:700,fmax:1800,t:.1,d:.3,a:.15,env:'fall'});
  return finish(b,.6,.12);
 });
 S('sola.bump.sand',.5,{variants:4,bus:'sfx',cooldown:.3,maxVoices:2,priority:1},(rng)=>{
  const b=D.buf(.5);
  thump(b,0,.5,95,45,.07);
  D.fnoise(b,{type:'bandpass',f:[1100,400],q:.5,color:'pink',d:.4,a:.8,env:'fall'});
  D.grains(b,{rate:[300,40],kind:'noise',f:[600,2500],len:[.002,.005],amp:[.2,.7],d:.35,a:.4,env:'fall'});
  return finish(b,.55,.12);
 });
 S('sola.scrape',.7,{variants:4,bus:'sfx',cooldown:.45,maxVoices:1,priority:1},(rng)=>{
  const b=D.buf(.7);
  D.fnoise(b,{type:'bandpass',f:[R(rng,500,800),R(rng,300,550)],q:.9,color:'pink',env:'swell',a:1});
  D.grains(b,{rate:140,kind:'noise',f:[800,3000],len:[.002,.006],amp:[.1,.6],a:.5,env:'swell'});
  D.tremolo(b,{rate:R(rng,22,34),depth:.45});
  return finish(b,.5,.15);
 });
 S('mote.bump',.3,{variants:3,bus:'sfx',cooldown:2,maxVoices:1,priority:1},(rng)=>{
  const b=D.buf(.3),f=R(rng,1100,1500);
  D.bubble(b,{f,tau:.03,rise:.6,a:.8});ping(b,f*1.5,.01,.2,.12,'glass',.2);
  return finish(b,.35,.08);
 });
 S('sola.creak',2,{variants:3,bus:'sfx',cooldown:12,maxVoices:1,priority:1},(rng)=>{
  const b=D.buf(2),f=R(rng,52,70);
  D.saw(b,{f:[f,f*.74],a:.6,env:'swell'});
  D.filter(b,{type:'bandpass',f:[150,420,'lin'],q:5,order:2});
  D.tremolo(b,{rate:R(rng,5,9),depth:.5});
  D.modal(b,{f:f*3,mode:'plate',decay:1.2,t:.5,a:.2,strike:.1});
  D.filter(b,{type:'lowpass',f:700,q:.6});
  return finish(b,.5,.4);
 });
 S('sola.scarf',.6,{variants:3,bus:'sfx',cooldown:1.4,maxVoices:1,priority:0},(rng)=>{
  const b=D.buf(.6);
  D.fnoise(b,{type:'bandpass',f:[R(rng,1800,2600),R(rng,1200,1800)],q:1.1,env:'swell',a:1});
  D.tremolo(b,{rate:R(rng,24,34),depth:.8});
  return finish(b,.22,.15);
 });

 // =========================================================================================================================
 //  2. SOLA'S VOICE: a beluga, the canary of the sea
 // =========================================================================================================================
 const voice={bus:'voice',maxVoices:1,priority:3,cooldown:.8};
 S('sola.v.curious',.8,{...voice,variants:5},(rng,v)=>{
  const b=D.buf(.8),k=R(rng,.92,1.1);
  call(b,[[0,.16,720*k,1280*k,.8],[.22,.22,1150*k,1750*k,1]],{vowel:v&1?'e':'i',rough:.5});
  if(v>2)call(b,[[.52,.14,1500*k,1900*k,.6]],{vowel:'i',rough:.4});
  return finish(b,.5,.1);
 });
 S('sola.v.happy',1,{...voice,variants:5},(rng,v)=>{
  const b=D.buf(1),k=R(rng,.92,1.08),n=4+rng.int(3);
  for(let i=0;i<n;i++)call(b,[[i*.1,.085,(880+i*70)*k,(1450+i*95)*k,.7+.3*i/n]],{vowel:'i',rough:.9,vd:.6,vr:9});
  call(b,[[n*.1+.04,.3,1700*k,2100*k,.7]],{vowel:'e',rough:.4});
  return finish(b,.5,.2);
 });
 S('sola.v.alarm',.9,{...voice,variants:4,priority:5},(rng,v)=>{
  const b=D.buf(.9),k=R(rng,.94,1.08);
  call(b,[[0,.34,2200*k,3000*k,1],[.4,.3,2700*k,2000*k,.85]],{vowel:'i',rough:2.2,fr:1.5,breath:.12,vr:11,vd:.5});
  D.tremolo(b,{rate:R(rng,26,40),depth:.35,t:0,d:.7});
  return finish(b,.6,.15);
 });
 S('sola.v.effort',.4,{...voice,variants:5,cooldown:.5,priority:2},(rng)=>{
  const b=D.buf(.4),f=R(rng,150,210);
  D.formant(b,{f0:[f*1.15,f*.8],vowel:'uh',breath:.55,t:.01,d:.22,a:.9,env:{a:.03,d:.1,s:.4,r:.1}});
  D.fnoise(b,{type:'bandpass',f:[900,500],q:.8,t:.0,d:.18,a:.3,env:'fall'});
  D.bubble(b,{f:R(rng,500,900),t:.15,a:.12});
  return finish(b,.5,.1);
 });
 S('sola.v.content',1.3,{...voice,variants:4,cooldown:6,priority:1},(rng)=>{
  const b=D.buf(1.3),k=R(rng,.94,1.06);
  call(b,[[0,.6,1100*k,1500*k,.8],[.58,.6,1500*k,1180*k,.8]],{vowel:'u',rough:.2,breath:.04,vd:.25,vr:5});
  return finish(b,.35,.2);
 });
 S('sola.v.sad',1.9,{...voice,variants:3,priority:4,cooldown:3},(rng)=>{
  const b=D.buf(1.9);
  call(b,[[0,.7,640,520,.8],[.7,1,520,230,1]],{vowel:'o',rough:.4,breath:.15,vd:.5,vr:4.5,size:1.15});
  D.fnoise(b,{type:'lowpass',f:[400,120],t:.8,d:.9,a:.2,env:'swell'});
  return finish(b,.55,.4);
 });
 S('sola.v.call',1,{...voice,variants:4,cooldown:1.2},(rng)=>{
  const b=D.buf(1),k=R(rng,.94,1.06);
  call(b,[[0,.22,820*k,1150*k,.8],[.28,.4,1550*k,1050*k,1]],{vowel:'a',rough:.6,vd:.45});
  call(b,[[.74,.18,900*k,1250*k,.6]],{vowel:'o',rough:.3});
  return finish(b,.5,.15);
 });
 // Echolocation: the click train that precedes an echo ping, then a short buzz as it closes in.
 S('sola.clicks',.55,{variants:4,bus:'voice',maxVoices:1,priority:3,cooldown:.5},(rng)=>{
  const b=D.buf(.55);
  let t=0,gap=.085;
  while(t<.4){D.click(b,{t,a:.5+.5*rng(),len:.0035,f:R(rng,2400,3600)});D.click(b,{t,a:.9,len:.0004});t+=gap;gap=Math.max(.012,gap*.82)}
  D.osc(b,{f:[2300,2600],t:t,d:.12,a:.2,env:'swell',type:'square'});
  D.filter(b,{type:'bandpass',f:3200,q:.7});
  D.filter(b,{type:'highpass',f:1400});
  D.echo(b,{time:.03,fb:.25,mix:.3});
  return finish(b,.6,.1);
 });
 // The return, one flavour per kind of contact.
 S('sola.echo.loot',1.5,{variants:3,bus:'sfx',maxVoices:3,priority:3,range:80},(rng)=>{
  const b=D.buf(1.5),f=R(rng,1500,1760);
  ping(b,f,0,1,.7,'glass');ping(b,f*1.5,.14,.7,.7,'glass');ping(b,f*2,.3,.45,.8,'glass');
  D.grains(b,{rate:[60,4],kind:'sine',f:[3500,7000],len:[.004,.012],amp:[.05,.2],d:1,a:.3,env:'fall'});
  D.echo(b,{time:.16,fb:.35,mix:.35,damp:.4});
  return finish(b,.6,.3);
 });
 S('sola.echo.danger',1.3,{variants:3,bus:'sfx',maxVoices:3,priority:4,range:80},(rng)=>{
  const b=D.buf(1.3),f=R(rng,150,190);
  ping(b,f,0,1,.6,'bowl',.4);ping(b,f*.94,.24,.8,.7,'bowl',.4);
  D.osc(b,{f:[f*2,f*1.8],a:.2,d:.8,env:'swell',type:'saw'});
  D.filter(b,{type:'lowpass',f:1100,q:.8});D.shape(b,{drive:1.6,mix:.4});
  return finish(b,.7,.3);
 });
 S('sola.echo.structure',1.1,{variants:3,bus:'sfx',maxVoices:3,priority:2,range:80},(rng)=>{
  const b=D.buf(1.1),f=R(rng,320,420);
  for(let i=0;i<3;i++)D.modal(b,{f:f*(i===1?1.19:1),mode:i===2?'wood':'bar',decay:.28,t:i*.13,a:1-i*.22,strike:.6,strikeHz:3000});
  D.echo(b,{time:.09,fb:.3,mix:.3,damp:.5});
  return finish(b,.55,.2);
 });
 // The P ping itself (echo.js): a high glass bell as the wave leaves, and a soft distant whale phrase that follows it.
 // Both are also legacy foley names (audio.js), so the engine versions override them and the old synth is the fallback.
 S('sola.echo.bell',1.7,{variants:3,bus:'sfx',maxVoices:1,priority:3,range:80},(rng,v)=>{
  const b=D.buf(1.7),f=[1760,1976,2217][v%3]*R(rng,.985,1.015);
  // Soft attack (short swell instead of a hard strike), inharmonic glass partials, natural 1-1.5 s decay.
  const parts=[[1,1,1.5],[2.32,.42,1.0],[3.18,.2,.7],[1.5,.16,1.2]];
  for(const [r,a,tau] of parts)D.osc(b,{f:f*r*R(rng,.998,1.002),a:a*.5,d:tau*1.1+.2,env:{a:.007,d:tau*.5,s:.0,r:tau*.6}});
  D.modal(b,{f,mode:'glass',decay:1.1,t:0,a:.35,strike:.08,strikeHz:4200});
  D.grains(b,{rate:[30,3],kind:'sine',f:[4200,7500],len:[.004,.01],amp:[.03,.12],t:.03,d:.8,a:.12,env:'fall'});
  D.filter(b,{type:'lowpass',f:7200,q:.5});
  D.echo(b,{time:.19,fb:.3,mix:.28,damp:.5});
  return finish(b,.46,.35);
 });
 S('sola.echo.whale',2.7,{variants:3,bus:'sfx',maxVoices:1,priority:2,range:80},(rng,v)=>{
  const b=D.buf(2.7),k=[1,.92,1.08][v%3]*R(rng,.97,1.03);
  // One moan that rises and falls over about two seconds; the first half-second is silent so the bell leads.
  const t0=.4,phrase=[[0,.95,190*k,330*k],[.75,1.25,330*k,205*k]];
  for(const [st,du,f1,f2] of phrase){
   const amps=[1,.6,.36,.2,.1];
   amps.forEach((am,h)=>D.osc(b,{f:[f1*(h+1),f2*(h+1)],t:t0+st,d:du,a:am*.4,env:'swell',vib:{rate:3.6+h*.15,depth:.32,delay:.3}}));
   D.formant(b,{f0:[f1,f2],vowel:['o','a'],size:1.6,breath:.1,t:t0+st,d:du,a:.35,env:'swell',vib:{rate:3.8,depth:.3,delay:.3}});
  }
  D.fnoise(b,{type:'lowpass',f:[300,120],t:t0,d:2,a:.06,env:'swell'});
  D.filter(b,{type:'lowpass',f:1900,q:.5});
  D.echo(b,{time:.31,fb:.4,mix:.38,damp:.6});
  return finish(b,.28,.5);
 });

 // =========================================================================================================================
 //  3. COMBAT FEEDBACK FOR SOLA
 // =========================================================================================================================
 S('hurt',.8,{variants:3,bus:'sfx',maxVoices:3,priority:8,range:60},(rng)=>{
  const b=D.buf(.8);
  thump(b,0,1,R(rng,120,150),42,.1);D.fnoise(b,{type:'lowpass',f:[1400,220],d:.3,a:.9,env:.07});
  D.fnoise(b,{type:'bandpass',f:[2200,700],q:.7,d:.25,a:.4,env:'fall'});
  D.modal(b,{f:R(rng,900,1100),mode:'bowl',decay:.35,t:.01,a:.18,strike:.1});
  D.bubbles(b,{rate:[40,6],fmin:400,fmax:1500,t:.08,d:.5,a:.18,env:'fall'});
  return finish(b,.85,.15);
 });
 // Hurt, by size of the wound: a grunt, a yelp, a cry with a ringing in the ears.
 S('sola.hurt1',.6,{variants:4,bus:'voice',maxVoices:1,priority:8,cooldown:.2},(rng)=>{
  const b=D.buf(.6),k=R(rng,.92,1.08);
  call(b,[[0,.16,980*k,1450*k,.9],[.14,.12,1400*k,1050*k,.6]],{vowel:'ae',rough:1.2,breath:.18});
  D.formant(b,{f0:[190,140],vowel:'uh',breath:.4,t:0,d:.2,a:.35,env:'perc'});
  return finish(b,.6,.1);
 });
 S('sola.hurt2',.9,{variants:4,bus:'voice',maxVoices:1,priority:8,cooldown:.2},(rng)=>{
  const b=D.buf(.9),k=R(rng,.92,1.08);
  call(b,[[0,.28,1900*k,1050*k,1],[.22,.28,1500*k,820*k,.8]],{vowel:'ae',rough:2,breath:.2,vr:10,vd:.6});
  D.formant(b,{f0:[200,120],vowel:'uh',breath:.4,t:0,d:.3,a:.45,env:'perc'});
  thump(b,0,.5,100,45,.1);
  D.modal(b,{f:R(rng,1200,1500),mode:'bowl',decay:.5,t:.02,a:.12,strike:.1});
  return finish(b,.72,.15);
 });
 S('sola.hurt3',1.7,{variants:3,bus:'voice',maxVoices:1,priority:9,cooldown:.3},(rng)=>{
  const b=D.buf(1.7),k=R(rng,.94,1.06);
  call(b,[[0,.4,2400*k,3100*k,1],[.36,.5,2900*k,1100*k,1]],{vowel:'ae',rough:3,breath:.25,vr:12,vd:.8});
  D.formant(b,{f0:[220,90],vowel:'a',breath:.5,t:0,d:.5,a:.5,env:'perc'});
  thump(b,0,1,70,28,.2);D.fnoise(b,{type:'lowpass',f:[900,100],d:.6,a:.9,env:.15});
  D.osc(b,{f:R(rng,4100,4600),t:.1,d:1.5,a:.07,env:'fall'});D.osc(b,{f:R(rng,4100,4600)*1.012,t:.1,d:1.5,a:.05,env:'fall'});
  D.filter(b,{type:'lowpass',f:7000});
  return finish(b,.85,.3);
 });
 S('shieldUp',.8,{variants:3,bus:'sfx',maxVoices:2,priority:3,range:40},(rng)=>{
  const b=D.buf(.8);
  D.sine(b,{f:[220,640],a:.5,d:.45,env:'swell'});
  D.fnoise(b,{type:'bandpass',f:[600,3500],q:.9,color:'pink',d:.45,a:.4,env:'swell'});
  ping(b,R(rng,1300,1500),.3,.5,.5,'glass');ping(b,R(rng,1900,2100),.36,.3,.5,'glass');
  D.bubbles(b,{rate:[20,50],fmin:900,fmax:2800,t:.15,d:.4,a:.2,env:'fall'});
  return finish(b,.5,.15);
 });
 S('shieldHit',.6,{variants:4,bus:'sfx',maxVoices:3,priority:4,range:50},(rng)=>{
  const b=D.buf(.6),f=R(rng,780,1000);
  thump(b,0,.6,160,70,.05);
  ping(b,f,0,1,.35,'glass',.8);ping(b,f*1.52,.004,.5,.3,'glass');
  D.fnoise(b,{type:'bandpass',f:[3500,1500],q:1,d:.1,a:.4,env:'fall'});
  D.echo(b,{time:.05,fb:.25,mix:.25});
  return finish(b,.7,.12);
 });
 S('shieldBreak',1.4,{variants:3,bus:'sfx',maxVoices:2,priority:8,range:60},(rng)=>{
  const b=D.buf(1.4);
  D.grains(b,{rate:[500,20],kind:'crackle',f:[2500,9000],len:[.002,.007],amp:[.2,1],d:.7,a:.9,env:'fall'});
  for(let i=0;i<6;i++)ping(b,R(rng,1500,4400),i*.025+rng()*.02,.5,.28,'glass',.7);
  thump(b,0,.8,100,36,.14);D.fnoise(b,{type:'bandpass',f:[6000,900],q:.6,d:.35,a:.8,env:'fall'});
  D.bubbles(b,{rate:[90,10],fmin:700,fmax:2600,t:.1,d:1,a:.28,env:'fall'});
  return finish(b,.85,.3);
 });
 S('parry',.7,{variants:4,bus:'sfx',maxVoices:2,priority:5,range:60},(rng)=>{
  const b=D.buf(.7),f=R(rng,1900,2300);
  D.click(b,{a:.9,len:.002,f:4200});
  ping(b,f,0,1,.45,'metal',.8);ping(b,f*1.51,0,.6,.35,'glass');ping(b,f*.5,.004,.35,.3,'bell');
  D.grains(b,{rate:[300,30],kind:'sine',f:[4000,10000],len:[.002,.006],amp:[.1,.5],d:.3,a:.4,env:'fall'});
  return finish(b,.8,.15);
 });
 S('guardClink',.35,{variants:4,bus:'sfx',maxVoices:3,priority:3,range:40},(rng)=>{
  const b=D.buf(.35),f=R(rng,1500,2100);
  D.click(b,{a:.6,len:.0015,f:3500});ping(b,f,0,1,.2,'metal',.6);ping(b,f*1.8,0,.4,.15,'metal');
  return finish(b,.55,.08);
 });
 S('roll',.8,{variants:4,bus:'sfx',maxVoices:2,priority:3,range:40},(rng)=>{
  const b=D.buf(.8);
  D.fnoise(b,{type:'bandpass',f:[R(rng,380,500),R(rng,1800,2500),'exp'],q:.9,color:'pink',d:.35,a:1,env:'swell',order:2});
  D.fnoise(b,{type:'bandpass',f:[2200,350],q:.9,color:'pink',t:.3,d:.4,a:.7,env:'fall'});
  thump(b,.03,.4,130,60,.06);
  D.bubbles(b,{rate:[40,20],fmin:700,fmax:2300,t:.1,d:.5,a:.25,env:'swell'});
  return finish(b,.6,.15);
 });
 // R dash (swim surge): swift bubbling water under a breeze of air. No voice: the spiral dash is all water and wind.
 S('surge',.75,{variants:4,bus:'sfx',maxVoices:2,priority:4,range:40,gain:1},(rng)=>{
  const b=D.buf(.75);
  // Breeze: a quick airy rush that opens up and thins out (high band, soft).
  D.fnoise(b,{type:'bandpass',f:[R(rng,900,1300),R(rng,3600,4800),'exp'],q:.7,color:'pink',d:.3,a:1,env:'swell',order:2});
  D.fnoise(b,{type:'highpass',f:[5200,2400],q:.5,color:'white',t:.06,d:.4,a:.3,env:'fall'});
  // Bubbling water: a dense stream that climbs in pitch, plus a few round pops at the start.
  D.bubbles(b,{rate:[90,35],fmin:650,fmax:3100,t:.01,d:.5,a:.6,env:'fall'});
  D.bubble(b,{f:R(rng,240,320),tau:.035,rise:1.5,a:.5});D.bubble(b,{f:R(rng,420,560),tau:.03,rise:1.4,t:.045,a:.4});
  thump(b,.02,.3,150,70,.05);
  return finish(b,.75,.12);
 });
 S('sola.perfect',.9,{variants:3,bus:'sfx',maxVoices:1,priority:4},(rng)=>{
  const b=D.buf(.9);
  ping(b,1318.5,0,1,.4,'glass',.5);ping(b,1975.5,.09,.9,.6,'glass',.5);
  D.fnoise(b,{type:'bandpass',f:[800,5000],q:.9,d:.18,a:.4,env:'swell'});
  D.grains(b,{rate:[80,8],kind:'sine',f:[4000,9000],len:[.003,.01],amp:[.05,.3],t:.1,d:.7,a:.25,env:'fall'});
  return finish(b,.55,.2);
 });
 S('warn',.7,{variants:2,bus:'sfx',maxVoices:1,priority:4,range:200},(rng,v)=>{
  const b=D.buf(.7),f=v?880:830;
  ping(b,f,0,1,.2,'bowl',.1);ping(b,f*1.335,.12,.9,.25,'bowl',.1);
  D.filter(b,{type:'lowpass',f:2600,q:.6});D.echo(b,{time:.09,fb:.3,mix:.3,damp:.5});
  return finish(b,.4,.12);
 });
 S('warnHot',.7,{variants:2,bus:'sfx',maxVoices:1,priority:5,range:200},(rng,v)=>{
  const b=D.buf(.7),f=v?1040:990;
  for(let i=0;i<3;i++)ping(b,f*(i===1?.75:1),i*.1,1,.12,'bowl',.2);
  D.filter(b,{type:'lowpass',f:3200,q:.7});
  return finish(b,.5,.1);
 });
 S('heal',1.4,{variants:3,bus:'sfx',maxVoices:1,priority:4,range:40},(rng)=>{
  const b=D.buf(1.4);
  // Kelp salve: a soft gulp, then a green sparkle of rising glass notes.
  D.bubble(b,{f:R(rng,160,220),tau:.05,rise:1.4,a:.8});D.bubble(b,{f:R(rng,260,340),tau:.04,rise:1.2,t:.09,a:.5});
  D.fnoise(b,{type:'bandpass',f:[500,1400],q:.8,d:.3,a:.3,env:'swell',t:.05});
  [[.18,784],[.3,988],[.42,1175],[.56,1568]].forEach(([t,f],i)=>ping(b,f*R(rng,.995,1.005),t,.7-i*.06,.7,'glass',.3));
  D.grains(b,{rate:[90,6],kind:'sine',f:[3500,8000],len:[.004,.012],amp:[.05,.2],t:.2,d:1,a:.28,env:'fall'});
  D.echo(b,{time:.14,fb:.3,mix:.3,damp:.4});
  return finish(b,.55,.3);
 });
 S('sola.levelup',2,{variants:2,bus:'sfx',maxVoices:1,priority:5},(rng)=>{
  const b=D.buf(2);
  // A shimmer under the level-up stinger: it does not repeat the melody, only lights it from below.
  D.fnoise(b,{type:'bandpass',f:[900,6000],q:.8,d:1.2,a:.4,env:'swell'});
  for(let i=0;i<5;i++)ping(b,[1568,1976,2349,2637,3136][i],.12+i*.09,.5,.9,'bell',.2);
  D.grains(b,{rate:[120,20],kind:'sine',f:[3000,10000],len:[.004,.014],amp:[.05,.25],t:.1,d:1.7,a:.35,env:'fall'});
  D.sine(b,{f:[392,784],a:.2,d:1.2,env:'swell'});
  return finish(b,.45,.5);
 });
 S('levelRing',1.6,{variants:2,bus:'sfx',maxVoices:1,priority:4},(rng)=>{
  const b=D.buf(1.6);
  ping(b,660,0,.8,1.3,'bell',.3);ping(b,990,.06,.5,1.1,'bell',.2);ping(b,1320,.12,.3,.9,'glass',.2);
  D.bubbles(b,{rate:[40,8],fmin:900,fmax:2500,t:.1,d:.8,a:.2,env:'fall'});
  return finish(b,.5,.4);
 });
 S('sola.death',2.4,{variants:2,bus:'voice',maxVoices:1,priority:10},(rng)=>{
  const b=D.buf(2.4);
  call(b,[[0,.6,780,520,.9],[.6,1.3,520,170,1]],{vowel:'o',rough:.5,breath:.2,vd:.5,vr:4,size:1.1});
  thump(b,.05,.9,70,26,.3);D.fnoise(b,{type:'lowpass',f:[1200,80],d:2,a:.6,env:'fall'});
  D.bubbles(b,{rate:[80,4],fmin:200,fmax:1200,t:.2,d:2,a:.35,env:'fall'});
  return finish(b,.8,.5);
 });
 S('sola.respawn',1.5,{variants:2,bus:'sfx',maxVoices:1,priority:6},(rng)=>{
  const b=D.buf(1.5);
  D.bubbles(b,{rate:[30,90],fmin:300,fmax:2200,d:1,a:.35,env:'swell',rise:1.2});
  D.fnoise(b,{type:'bandpass',f:[300,1800],q:.7,color:'pink',d:1,a:.4,env:'swell'});
  ping(b,784,.7,.5,.6);ping(b,1175,.85,.4,.6);ping(b,1568,1,.3,.6);
  return finish(b,.55,.4);
 });

 // =========================================================================================================================
 //  4. PICKUPS AND INTERACTION
 // =========================================================================================================================
 const pick={bus:'sfx',maxVoices:3,priority:4,range:40};
 S('pick.pearl',.9,{...pick,variants:5,cooldown:.04},(rng)=>{
  const b=D.buf(.9),f=R(rng,1700,2000);
  ping(b,f,0,1,.5,'glass',.5);ping(b,f*2.01,.002,.35,.35,'glass');ping(b,f*.5,.01,.3,.5,'bell');
  D.bubble(b,{f:R(rng,900,1300),tau:.01,rise:.8,a:.4});
  D.echo(b,{time:.07,fb:.2,mix:.2,damp:.4});
  return finish(b,.5,.2);
 });
 S('pick.glowstar',1.3,{...pick,variants:3},(rng)=>{
  const b=D.buf(1.3);
  ping(b,1046,0,.8,.9,'bell',.3);ping(b,1568,.07,.6,.9,'bell',.3);ping(b,2093,.14,.45,.9,'glass');
  D.grains(b,{rate:[70,5],kind:'sine',f:[3000,8000],len:[.004,.012],amp:[.05,.3],d:1.1,a:.35,env:'fall'});
  D.sine(b,{f:[260,520],a:.15,d:.7,env:'swell'});
  return finish(b,.5,.3);
 });
 S('pick.salvage',.7,{...pick,variants:4},(rng)=>{
  const b=D.buf(.7),f=R(rng,700,1100);
  D.click(b,{a:.5,len:.002,f:3000});ping(b,f,0,.8,.3,'metal',.7);ping(b,f*1.7,.07,.6,.25,'metal',.5);ping(b,f*.8,.14,.5,.3,'plate',.5);
  return finish(b,.55,.1);
 });
 S('pick.ore',.7,{...pick,variants:4},(rng)=>{
  const b=D.buf(.7),f=R(rng,300,450);
  thump(b,0,.5,160,70,.04);D.modal(b,{f,mode:'bar',decay:.2,a:.8,strike:.7});
  D.grains(b,{rate:[160,20],kind:'tick',f:[2000,6000],len:[.002,.004],amp:[.1,.5],t:.03,d:.3,a:.4,env:'fall'});
  ping(b,f*5.3,.08,.3,.4,'glass');
  return finish(b,.6,.12);
 });
 S('crate',1.3,{...pick,variants:3},(rng)=>{
  const b=D.buf(1.3);
  // Creaking lid: a rusty sweep with knocks, then the clasp springs and a glint.
  D.saw(b,{f:[R(rng,130,170),R(rng,260,340)],t:.0,d:.45,a:.5,env:'swell'});
  D.filter(b,{type:'bandpass',f:[500,1400],q:6,t:0,d:.5});
  D.tremolo(b,{rate:R(rng,18,26),depth:.5,t:0,d:.5});
  D.modal(b,{f:R(rng,180,230),mode:'wood',decay:.15,t:.5,a:.9,strike:.5});
  D.click(b,{t:.54,a:.8,len:.002,f:4200});ping(b,R(rng,1500,1800),.54,.5,.25,'metal',.6);
  ping(b,2637,.65,.35,.6,'glass');ping(b,3520,.72,.2,.6,'glass');
  return finish(b,.7,.25);
 });
 S('relay',1,{...pick,variants:3},(rng)=>{
  const b=D.buf(1);
  // A relay handshake: three radio blips with a bit of static.
  [[0,880],[.11,1175],[.22,1480]].forEach(([t,f])=>D.osc(b,{f:[f,f*1.01],t,d:.07,a:.6,env:'flat',type:'square'}));
  D.filter(b,{type:'bandpass',f:1500,q:.8});
  D.grains(b,{rate:80,kind:'noise',f:[2000,6000],len:[.001,.003],amp:[.05,.3],t:.3,d:.4,a:.3,env:'fall'});
  ping(b,1760,.34,.5,.5,'glass');
  return finish(b,.5,.2);
 });
 S('buoy',1.7,{...pick,variants:3,range:50},(rng)=>{
  const b=D.buf(1.7),f=R(rng,420,500);
  D.modal(b,{f:f*.5,mode:'bell',decay:1.4,a:.4,strike:.3});
  ping(b,f,0,1,1.4,'bell',.4);ping(b,f*2.4,.005,.4,.8,'bell');
  D.fnoise(b,{type:'lowpass',f:[1200,300],t:.0,d:.3,a:.3,env:'fall'});
  D.echo(b,{time:.22,fb:.3,mix:.3,damp:.5});
  return finish(b,.6,.4);
 });
 S('pick.moor',.9,{...pick,variants:3},(rng)=>{
  const b=D.buf(.9);
  D.modal(b,{f:R(rng,120,160),mode:'plate',decay:.5,a:.8,strike:.6});
  for(let i=0;i<4;i++)D.click(b,{t:.05+i*.045+rng()*.02,a:.4,len:.003,f:R(rng,1800,3000)});
  thump(b,.0,.5,90,45,.08);
  ping(b,R(rng,520,620),.3,.4,.8,'bell',.1);
  return finish(b,.65,.2);
 });
 S('pick.harbour',1.6,{...pick,variants:2,range:50},(rng)=>{
  const b=D.buf(1.6);
  [523,659,784,1046].forEach((f,i)=>ping(b,f,i*.12,.8-i*.1,1,'bell',.2));
  D.echo(b,{time:.2,fb:.3,mix:.3,damp:.5});
  return finish(b,.55,.4);
 });
 S('pick.relic',2,{...pick,variants:2},(rng)=>{
  const b=D.buf(2);
  D.osc(b,{f:196,a:.3,env:'swell'});D.osc(b,{f:294,a:.22,env:'swell'});D.osc(b,{f:392,a:.2,env:'swell'});
  ping(b,784,.3,.7,1.2,'bell',.2);ping(b,1176,.5,.5,1.2,'bell',.2);
  D.grains(b,{rate:[60,8],kind:'sine',f:[2000,7000],len:[.005,.02],amp:[.05,.25],t:.2,d:1.6,a:.3,env:'fall'});
  D.echo(b,{time:.3,fb:.4,mix:.3,damp:.5});
  return finish(b,.5,.6);
 });
 S('pick.record',1.4,{...pick,variants:3},(rng)=>{
  const b=D.buf(1.4);
  D.fnoise(b,{type:'bandpass',f:3000,q:.5,d:.5,a:.35,env:'fall'});
  D.click(b,{a:.8,len:.003,f:1500});D.click(b,{t:.12,a:.5,len:.003,f:1200});
  D.grains(b,{rate:60,kind:'noise',f:[1500,6000],len:[.001,.004],amp:[.05,.3],d:.6,a:.3,env:'fall'});
  ping(b,1175,.25,.6,.6,'bell');ping(b,880,.4,.5,.7,'bell');
  D.sine(b,{f:[2400,1200],t:.15,d:.5,a:.1,env:'swell'});
  return finish(b,.5,.3);
 });
 S('pick.door',1.5,{...pick,variants:3,priority:3},(rng)=>{
  const b=D.buf(1.5);
  D.click(b,{a:.8,len:.003,f:900});thump(b,.0,.6,100,50,.05);
  D.modal(b,{f:R(rng,110,150),mode:'plate',decay:.9,t:.03,a:.7,strike:.5});
  D.fnoise(b,{type:'bandpass',f:[3500,1200],q:.7,t:.2,d:.7,a:.4,env:'swell'});
  D.saw(b,{f:[R(rng,70,90),R(rng,100,130)],t:.25,d:1,a:.2,env:'swell'});D.filter(b,{type:'lowpass',f:600,q:.5,t:.2});
  return finish(b,.7,.3);
 });
 S('ui.interact',.3,{bus:'ui',variants:3,maxVoices:2,priority:2,cooldown:.1},(rng)=>{
  const b=D.buf(.3);
  D.modal(b,{f:R(rng,700,900),mode:'wood',decay:.1,a:.8,strike:.5});ping(b,R(rng,1600,1900),0,.3,.12,'glass');
  return finish(b,.35,.08);
 });

 // ---- Mote: the lantern fish, FM chirps and glassy blips -----------------------------------------------------------------
 const mote={bus:'sfx',maxVoices:2,priority:3,range:60,cooldown:.3};
 const blip=(b,t,f0,f1,a=1,d=.09,idx=2)=>D.osc(b,{f:[f0,f1],t,d,a:a*.6,env:'perc',fm:{r:2.5,i:idx,decay:d*.6}});
 S('mote.greet',.9,{...mote,variants:4},(rng)=>{
  const b=D.buf(.9),k=R(rng,.95,1.06);
  blip(b,0,1100*k,1500*k,.8);blip(b,.12,1300*k,1900*k,.9);blip(b,.26,1700*k,2300*k,1,.14);
  ping(b,3000*k,.3,.3,.3,'glass');
  return finish(b,.45,.2);
 });
 S('mote.loot',.6,{...mote,variants:4},(rng)=>{
  const b=D.buf(.6),k=R(rng,.95,1.06);
  blip(b,0,1400*k,1800*k,.8,.07);blip(b,.1,1900*k,2500*k,1,.1);ping(b,3300*k,.15,.3,.25,'glass');
  return finish(b,.42,.15);
 });
 S('mote.shield',.7,{...mote,variants:3,priority:4},(rng)=>{
  const b=D.buf(.7);
  blip(b,0,900,1500,.7,.12,3);D.bubble(b,{f:R(rng,500,800),tau:.04,rise:1,t:.04,a:.5});
  ping(b,R(rng,1700,2000),.1,.7,.4,'glass',.4);D.fnoise(b,{type:'bandpass',f:[1500,4000],q:.8,t:.05,d:.3,a:.25,env:'swell'});
  return finish(b,.5,.2);
 });
 S('mote.disrupt',.6,{...mote,variants:3,priority:4},(rng)=>{
  const b=D.buf(.6);
  D.osc(b,{f:[2400,500],d:.22,a:.7,env:'perc',fm:{r:1.5,i:4,decay:.1}});D.click(b,{a:.5,len:.002,f:3800});
  D.fnoise(b,{type:'bandpass',f:[4000,800],q:1,d:.2,a:.4,env:'fall'});ping(b,R(rng,700,900),.12,.3,.25,'bowl');
  return finish(b,.5,.15);
 });
 S('mote.hungry',.9,{...mote,variants:3,cooldown:6},(rng)=>{
  const b=D.buf(.9);
  const k=R(rng,.9,1.12);
  D.osc(b,{f:[1500*k,800*k],d:.45,a:.6,env:'swell',vib:{rate:R(rng,8,10),depth:1,delay:.05},fm:{r:2,i:1.2}});
  D.osc(b,{f:[900*k,650*k],t:.48,d:.35,a:.5,env:'swell',vib:{rate:R(rng,6,8),depth:.8,delay:.05},fm:{r:2,i:1}});
  return finish(b,.4,.2);
 });
 S('mote.idle',.5,{...mote,variants:5,cooldown:8,priority:1},(rng)=>{
  const b=D.buf(.5),k=R(rng,.9,1.1);
  blip(b,0,1500*k,1900*k,.7,.06,1.5);if(rng()<.6)blip(b,.1,1800*k,2200*k,.5,.07,1.5);
  return finish(b,.28,.1);
 });
 S('mote.found',1.8,{...mote,variants:2,priority:5},(rng)=>{
  const b=D.buf(1.8);
  [[0,1000,1400],[.14,1250,1700],[.28,1500,2000],[.42,1800,2400],[.6,2200,2800]].forEach(([t,a,c],i)=>blip(b,t,a,c,.8,.12+i*.015));
  ping(b,3135,.7,.5,.9,'glass');ping(b,4186,.8,.35,.9,'glass');
  D.grains(b,{rate:[80,6],kind:'sine',f:[3000,9000],len:[.004,.012],amp:[.05,.25],t:.3,d:1.4,a:.3,env:'fall'});
  return finish(b,.55,.4);
 });
 // ---- NPC talk: short mumbled phrases that suggest a voice without words -------------------------------------------------
 function mumble(rng,dur,f0,size,gap,count,vowels,level){
  const b=D.buf(dur);let t=.02;
  for(let i=0;i<count&&t<dur-.15;i++){
   const len=R(rng,.07,.13),f=f0*R(rng,.88,1.2),vw=rng.pick(vowels);
   D.formant(b,{f0:[f,f*R(rng,.85,1.12)],vowel:vw,size,breath:.12,t,d:len,a:level,env:{a:.015,d:.04,s:.6,r:.03}});
   t+=len+R(rng,gap*.5,gap);
   if(rng()<.2)t+=.1;
  }
  D.filter(b,{type:'lowpass',f:2400,q:.5});
  return b;
 }
 S('npc.talk.human',1.2,{bus:'voice',variants:5,maxVoices:2,priority:2,range:30,cooldown:.5},(rng,v)=>
  finish(mumble(rng,1.2,v%2?125:185,v%2?.95:1.12,.06,4+rng.int(5),['a','e','o','uh','i','ae'],.8),.4,.08));
 S('npc.talk.turtle',1.4,{bus:'voice',variants:3,maxVoices:2,priority:2,range:30,cooldown:.5},(rng)=>
  finish(mumble(rng,1.4,72,.8,.14,4,['o','u','uh'],.9),.4,.1));
 S('npc.talk.dolphin',1,{bus:'voice',variants:4,maxVoices:2,priority:2,range:30,cooldown:.5},(rng)=>{
  const b=D.buf(1);
  for(let i=0,t=0;i<5+rng.int(3);i++){const f=R(rng,1300,2400);call(b,[[t,.09,f,f*R(rng,.7,1.5),.8]],{vowel:'i',rough:1.2,vd:.5,vr:10});D.click(b,{t:t+.1,a:.4,len:.003,f:3600});t+=R(rng,.1,.18)}
  return finish(b,.4,.1);
 });

 // =========================================================================================================================
 //  5. UI: glass and brass, quiet
 // =========================================================================================================================
 const ui={bus:'ui',maxVoices:3,priority:2};
 S('ui.hover',.1,{...ui,variants:4,cooldown:.04,maxVoices:2,priority:0},(rng)=>{
  const b=D.buf(.1),f=R(rng,1700,2300);
  D.bubble(b,{f,tau:.004,rise:.5,a:.8});D.click(b,{a:.2,len:.002,f:f*1.5});
  return finish(b,.18,.03);
 });
 S('ui.press',.4,{...ui,variants:4,cooldown:.03},(rng)=>{
  const b=D.buf(.4),f=R(rng,420,560);
  D.bubble(b,{f,tau:.03,rise:1.1,a:.9});ping(b,R(rng,1400,1700),.005,.4,.14,'glass',.3);
  D.click(b,{a:.15,len:.002,f:2800});
  return finish(b,.38,.1);
 });
 S('ui.primary',1,{...ui,variants:3},(rng)=>{
  const b=D.buf(1),f=R(rng,780,880);
  D.bubble(b,{f:f*.5,tau:.03,rise:1,a:.7});
  ping(b,f,.01,1,.7,'bell',.3);ping(b,f*1.5,.05,.55,.7,'bell',.2);ping(b,f*2,.09,.3,.6,'glass');
  D.echo(b,{time:.12,fb:.25,mix:.25,damp:.5});
  return finish(b,.45,.3);
 });
 S('ui.toggle.on',.3,{...ui,variants:3,cooldown:.05},(rng)=>{
  const b=D.buf(.3);
  D.bubble(b,{f:R(rng,600,720),tau:.015,rise:1.2,a:.8});ping(b,R(rng,1900,2200),.03,.4,.12,'glass');
  return finish(b,.35,.08);
 });
 S('ui.toggle.off',.3,{...ui,variants:3,cooldown:.05},(rng)=>{
  const b=D.buf(.3);
  D.bubble(b,{f:R(rng,520,640),tau:.02,rise:-.5,a:.8});ping(b,R(rng,1000,1250),.02,.35,.1,'glass');
  return finish(b,.3,.08);
 });
 S('ui.tick',.1,{...ui,variants:3,cooldown:.025,maxVoices:2},(rng)=>{
  const b=D.buf(.1);
  D.modal(b,{f:R(rng,1500,1700),mode:'wood',decay:.04,a:.8,strike:.6,d:.07});
  return finish(b,.22,.02);
 });
 S('ui.open',.7,{...ui,variants:3},(rng)=>{
  const b=D.buf(.7);
  D.fnoise(b,{type:'bandpass',f:[300,2200],q:.8,color:'pink',d:.5,a:.5,env:'swell'});
  D.sine(b,{f:[150,260],a:.3,d:.45,env:'swell'});ping(b,R(rng,1300,1500),.25,.45,.3,'glass');
  D.bubbles(b,{rate:[10,30],fmin:700,fmax:2000,t:.1,d:.4,a:.12,env:'fall'});
  return finish(b,.4,.2);
 });
 S('ui.close',.5,{...ui,variants:3},(rng)=>{
  const b=D.buf(.5);
  D.fnoise(b,{type:'bandpass',f:[2000,300],q:.8,color:'pink',d:.35,a:.5,env:'swell'});
  D.sine(b,{f:[240,130],a:.3,d:.3,env:'fall'});ping(b,R(rng,900,1100),0,.3,.2,'glass');
  return finish(b,.33,.15);
 });
 S('ui.tab',.2,{...ui,variants:4,cooldown:.04},(rng)=>{
  const b=D.buf(.2),f=R(rng,900,1200);
  D.modal(b,{f,mode:'wood',decay:.07,a:.7,strike:.6});ping(b,f*2.7,0,.3,.1,'glass');
  return finish(b,.3,.04);
 });
 S('ui.slot',.18,{...ui,variants:4,cooldown:.03},(rng)=>{
  const b=D.buf(.18);
  D.modal(b,{f:R(rng,520,700),mode:'bowl',decay:.08,a:.8,strike:.5});D.bubble(b,{f:R(rng,1200,1600),tau:.006,t:.01,a:.3});
  return finish(b,.28,.04);
 });
 S('ui.equip',.6,{...ui,variants:3},(rng)=>{
  const b=D.buf(.6);
  D.click(b,{a:.6,len:.002,f:2500});D.modal(b,{f:R(rng,260,340),mode:'plate',decay:.25,t:.01,a:.8,strike:.5});
  ping(b,R(rng,1500,1800),.07,.4,.3,'glass');
  return finish(b,.38,.12);
 });
 S('ui.use',.6,{...ui,variants:3},(rng)=>{
  const b=D.buf(.6);
  D.bubble(b,{f:R(rng,200,280),tau:.05,rise:1.4,a:.8});D.bubble(b,{f:R(rng,320,420),tau:.04,rise:1.2,t:.08,a:.5});
  ping(b,R(rng,1500,1800),.15,.4,.35,'glass');ping(b,R(rng,2300,2700),.24,.25,.35,'glass');
  return finish(b,.38,.15);
 });
 S('ui.skill',1.6,{...ui,variants:2,priority:4},(rng)=>{
  const b=D.buf(1.6);
  [1046,1318,1568,1976,2637].forEach((f,i)=>ping(b,f,i*.08,.9-i*.1,.8,'glass',.3));
  D.grains(b,{rate:[80,8],kind:'sine',f:[3500,9000],len:[.004,.012],amp:[.05,.25],t:.1,d:1.2,a:.3,env:'fall'});
  D.echo(b,{time:.15,fb:.3,mix:.3,damp:.4});
  return finish(b,.5,.4);
 });
 S('ui.denied',.35,{...ui,variants:2,cooldown:.15},(rng)=>{
  const b=D.buf(.35);
  D.square(b,{f:[R(rng,122,142),R(rng,108,126)],d:.22,a:.5,env:'flat'});D.tremolo(b,{rate:38,depth:.6});
  D.filter(b,{type:'lowpass',f:700,q:.7});thump(b,0,.3,100,70,.05);
  return finish(b,.35,.1);
 });
 S('ui.pause',.9,{...ui,variants:1,priority:4},(rng)=>{
  const b=D.buf(.9);
  D.fnoise(b,{type:'lowpass',f:[3500,140],q:1.2,color:'pink',d:.8,a:.9,env:'fall'});
  D.sine(b,{f:[320,70],a:.5,d:.6,env:'fall'});ping(b,880,0,.3,.3,'bowl',.1);
  return finish(b,.5,.3);
 });
 S('ui.unpause',.8,{...ui,variants:1,priority:4},(rng)=>{
  const b=D.buf(.8);
  D.fnoise(b,{type:'lowpass',f:[140,4000],q:1.2,color:'pink',d:.6,a:.8,env:'swell'});
  D.sine(b,{f:[80,380],a:.4,d:.5,env:'swell'});ping(b,1320,.45,.3,.4,'glass');
  return finish(b,.45,.3);
 });
 S('ui.voyage',3.2,{...ui,variants:1,priority:5},(rng)=>{
  const b=D.buf(2);
  D.fnoise(b,{type:'bandpass',f:[200,1800],q:.7,color:'pink',d:1.7,a:.35,env:'swell'});
  D.modal(b,{f:98,mode:'bell',decay:2,a:.6,strike:.2});D.modal(b,{f:147,mode:'bell',decay:1.8,t:.15,a:.4});D.modal(b,{f:196,mode:'bell',decay:1.6,t:.3,a:.3});
  ping(b,784,.5,.4,1.2,'glass');ping(b,1175,.7,.3,1.1,'glass');
  return D.reverb(finish(b,.4,.3),{decay:1.2,mix:.3});
 });
 S('ui.lesson',.8,{...ui,variants:2},(rng)=>{
  const b=D.buf(.8);
  ping(b,1175,0,.9,.4,'glass');ping(b,1760,.1,.8,.5,'glass');D.bubble(b,{f:700,tau:.02,rise:1,a:.3});
  return finish(b,.38,.2);
 });
 S('ui.toast',.3,{...ui,variants:3,cooldown:.5},(rng)=>{
  const b=D.buf(.3);
  D.bubble(b,{f:R(rng,700,900),tau:.012,rise:1,a:.7});ping(b,R(rng,1800,2100),.015,.3,.1,'glass');
  return finish(b,.25,.08);
 });
 S('ui.lock.on',.25,{...ui,variants:2,cooldown:.1},(rng)=>{
  const b=D.buf(.25);
  D.click(b,{a:.5,len:.002,f:3000});ping(b,R(rng,1400,1600),0,.6,.12,'metal',.5);ping(b,R(rng,2100,2400),.06,.5,.12,'metal',.3);
  return finish(b,.32,.06);
 });
 S('ui.lock.off',.2,{...ui,variants:2,cooldown:.1},(rng)=>{
  const b=D.buf(.2);
  D.click(b,{a:.4,len:.002,f:2200});ping(b,R(rng,1100,1300),0,.6,.1,'metal',.4);
  return finish(b,.26,.05);
 });
 S('ui.page',.5,{...ui,variants:4,cooldown:.15},(rng)=>{
  const b=D.buf(.5);
  D.fnoise(b,{type:'bandpass',f:[R(rng,2500,3500),R(rng,5500,7500)],q:.6,d:.3,a:.8,env:'swell'});
  D.grains(b,{rate:[160,30],kind:'noise',f:[1500,6000],len:[.001,.004],amp:[.05,.4],d:.35,a:.4,env:'swell'});
  return finish(b,.3,.1);
 });
 S('ui.map.open',.7,{...ui,variants:2},(rng)=>{
  const b=D.buf(.7);
  D.fnoise(b,{type:'bandpass',f:[1500,5000],q:.5,color:'pink',d:.5,a:.7,env:'swell'});
  D.grains(b,{rate:[120,60],kind:'noise',f:[1000,5000],len:[.001,.005],amp:[.05,.4],d:.5,a:.4,env:'swell'});
  D.modal(b,{f:R(rng,520,640),mode:'plate',decay:.2,t:.38,a:.4,strike:.4});ping(b,1500,.4,.3,.25,'metal',.4);
  return finish(b,.35,.15);
 });
 S('ui.map.close',.5,{...ui,variants:2},(rng)=>{
  const b=D.buf(.5);
  D.fnoise(b,{type:'bandpass',f:[5000,1500],q:.5,color:'pink',d:.35,a:.7,env:'swell'});
  D.grains(b,{rate:[100,40],kind:'noise',f:[1000,5000],len:[.001,.005],amp:[.05,.4],d:.35,a:.4,env:'swell'});
  D.modal(b,{f:R(rng,380,480),mode:'plate',decay:.15,t:.28,a:.4,strike:.4});
  return finish(b,.3,.12);
 });
 S('ui.marker',.9,{...ui,variants:3,cooldown:.25,priority:2},(rng)=>{
  const b=D.buf(.9),f=R(rng,1500,1700);
  ping(b,f,0,.8,.5,'glass',.2);ping(b,f*1.5,.09,.4,.4,'glass',.1);D.echo(b,{time:.18,fb:.3,mix:.3,damp:.4});
  return finish(b,.28,.25);
 });
 S('ui.badge',.7,{...ui,variants:2,priority:3},(rng)=>{
  const b=D.buf(.7);
  D.fnoise(b,{type:'bandpass',f:[500,3200],q:.8,color:'pink',d:.3,a:.6,env:'swell'});
  ping(b,R(rng,1250,1350),.2,.6,.4,'glass',.3);ping(b,1875,.26,.4,.4,'glass');
  return finish(b,.33,.2);
 });
 S('ui.compass',.12,{...ui,variants:3,cooldown:.1},(rng)=>{
  const b=D.buf(.12);
  D.click(b,{a:.5,len:.002,f:3200});D.modal(b,{f:R(rng,1100,1300),mode:'metal',decay:.06,a:.6,strike:.4,d:.1});
  return finish(b,.28,.03);
 });
 S('ui.quest.start',1.1,{...ui,variants:2,priority:4},(rng)=>{
  const b=D.buf(1.1);
  ping(b,587,0,.9,.9,'bell',.3);ping(b,880,.14,.8,.9,'bell',.3);D.bubble(b,{f:420,tau:.025,rise:1.2,a:.3});
  D.echo(b,{time:.18,fb:.25,mix:.25,damp:.5});
  return finish(b,.45,.3);
 });
 S('ui.quest.done',1.6,{...ui,variants:2,priority:5},(rng)=>{
  const b=D.buf(1.6);
  [523,659,784,1046].forEach((f,i)=>ping(b,f,i*.1,.8,1.1,'bell',.3));
  D.grains(b,{rate:[60,8],kind:'sine',f:[3000,8000],len:[.004,.012],amp:[.05,.2],t:.3,d:1.2,a:.25,env:'fall'});
  D.echo(b,{time:.2,fb:.3,mix:.3,damp:.5});
  return finish(b,.5,.4);
 });
})();

// =============================================================================================================================
//  PART 2: TRIGGERS
//  A per-tick watcher (state diffs: breath, health, stamina, pearls, collisions, the surface) plus wrappers around existing
//  game functions and one delegated DOM listener for the UI. All of it is guarded: a missing engine, a missing function or any
//  exception must never reach the game loop.
// =============================================================================================================================
const solaSfx={log:[],wrapped:[],pending:[],listeners:0,dialogs:false};
const solaSt={ready:false,time:0,nextBeat:0,nextPressure:0,nextIdle:3,nextExhale:10,nextCreak:30,nextDrip:0,dripUntil:0,nextBump:0,nextScrape:0,nextScarf:0,nextTurn:0,
 nextVert:0,nextCall:12,nextVoice:0,voiceAt:{},pearls:0,health:0,stamina:100,exhausted:false,minBreath:1,streak:0,streakAt:-99,healAt:-9,alarmAt:-99,
 rolling:false,surveyMode:0,records:0,rescued:0,briefed:0,x:0,y:0,z:0,yaw:0,slide:0,nextMote:15,nextMoteBump:0,stillSince:0,nextSurfaceCall:20,
 toastAt:-9,toastMsg:'',announced:0,tabAt:-9,hoverEl:null,strokeCount:0};
function solaOk(){return typeof sfx==='function'&&typeof sfxHas==='function'&&typeof mode!=='undefined'&&mode==='play'&&!(typeof muted!=='undefined'&&muted)}
function solaLog(name){const l=solaSfx.log;l.push(name);if(l.length>300)l.splice(0,100)}
// World-bus sound (muted on the menu and in pause). `at` is a position or null for Sola's own ears.
function solaPlay(name,opts,at){
 if(!solaOk()||!sfxHas(name))return null;
 solaLog(name);
 try{return sfx(name,at||null,opts)}catch(error){return null}
}
// UI bus sound: also plays on the title screen.
function solaUI(name,opts){
 if(typeof sfxUI!=='function'||typeof sfxHas!=='function'||!sfxHas(name))return null;
 solaLog(name);
 try{return sfxUI(name,opts)}catch(error){return null}
}
// Sola's voice. Every context has its own minimum gap; calm calls also share a global gap so she never chatters.
const solaVoices={curious:['sola.v.curious',.55,9],happy:['sola.v.happy',.6,4],alarm:['sola.v.alarm',.8,5],effort:['sola.v.effort',.55,.9],
 content:['sola.v.content',.45,18],sad:['sola.v.sad',.8,0],call:['sola.v.call',.6,4],hurt1:['sola.hurt1',.75,0],hurt2:['sola.hurt2',.85,0],hurt3:['sola.hurt3',.95,0]};
function solaVoice(ctx,o={}){
 const d=solaVoices[ctx],st=solaSt;
 if(!d||typeof time!=='number')return null;
 const urgent=ctx==='alarm'||ctx==='effort'||ctx==='sad'||ctx.startsWith('hurt');
 if(!urgent&&time<st.nextVoice)return null;
 if(time<(st.voiceAt[ctx]??-1e9)+d[2])return null;
 const handle=solaPlay(d[0],{vol:d[1]*(o.vol??1),delay:o.delay,rate:o.rate,pitchJitter:o.pitchJitter??.03});
 if(handle){st.voiceAt[ctx]=time;if(!urgent)st.nextVoice=time+1.4}
 return handle;
}
// ---- wrapping ----------------------------------------------------------------------------------------------------------------
function solaWrap(name,make){
 const original=globalThis[name];
 if(typeof original!=='function'||original.solaWrapped)return false;
 const wrapped=function(...args){return make.call(this,original,args)};
 wrapped.solaWrapped=true;wrapped.solaOriginal=original;
 try{globalThis[name]=wrapped}catch(error){return false}
 solaSfx.wrapped.push(name);return true;
}
function solaSafely(fn){try{return fn()}catch(error){return undefined}}

// ---- the legacy tone() beep: events with a real sound are routed to it, everything else keeps its beep -----------------------------
// key = round(hz)|round(end)|round(seconds*100); '*|end|seconds' matches any starting pitch. Entry: [sound,volume,bus,extra]. null silences the beep.
const solaTones={
 '560|700|10':['ui.compass',.8,'ui'],'820|560|11':['ui.lock.off',.8,'ui'],'680|820|13':['ui.lock.on',.8,'ui'],
 '450|880|20':['sola.perfect',.7,'sfx'],'520|1040|22':['sola.perfect',.7,'sfx'],
 '525|1050|28':null,'520|880|34':null,
 '480|970|42':['sola.levelup',.8,'sfx',()=>solaVoice('happy',{delay:.5})],
 '460|920|22':['ui.skill',.9,'ui'],'510|1050|40':['ui.skill',.9,'ui'],
 '470|940|38':['mote.shield',.9,'sfx'],'*|1100|22':['mote.loot',.9,'sfx'],'1160|370|23':['mote.disrupt',.9,'sfx'],
 '520|780|30':['mote.hungry',.8,'sfx'],'660|990|25':['mote.greet',.8,'sfx'],'880|1320|30':['mote.found',.8,'sfx'],
 '390|780|34':['ui.equip',.8,'ui'],'330|990|24':['ui.equip',.8,'ui'],'330|660|24':['ui.equip',.8,'ui'],
 '390|820|30':['pick.relic',.8,'sfx'],'520|980|28':['pick.ore',.7,'sfx'],
 '700|1100|34':['sola.v.call',.6,'sfx'],
 '*|1100|30':['pick.pearl',.5,'sfx'],'520|1040|40':['crate',.5,'sfx'],'660|990|22':['ui.lesson',.9,'ui'],'560|760|15':['ui.marker',.9,'ui'],
 '900|1500|40':['pick.glowstar',.6,'sfx'],'*|980|40':['pick.glowstar',.5,'sfx'],
 '250|525|24':['ui.quest.start',.9,'ui'],'495|990|60':['ui.quest.done',.9,'ui'],'420|1320|65':['ui.quest.done',.9,'ui'],
 '520|880|22':['ui.marker',.9,'ui'],'*|880|13':['ui.marker',.9,'ui'],'415|1245|55':['pick.glowstar',.6,'sfx'],'440|680|30':['ui.marker',.9,'ui'],'540|860|24':['ui.marker',.9,'ui']
};
function solaToneRoute(hz,end,seconds){
 const e=Math.round(end),s=Math.round(seconds*100);
 const key=Math.round(hz)+'|'+e+'|'+s;
 if(key in solaTones)return solaTones[key];
 const wild='*|'+e+'|'+s;
 return wild in solaTones?solaTones[wild]:undefined;
}
// ---- applying everything that wraps game functions -----------------------------------------------------------------------------
function solaApplyWraps(){
 // Per-tick watcher: ride on the game's own sound tick.
 solaWrap('oceanVoices',(orig,a)=>{solaSafely(solaTick);return orig.apply(null,a)});
 // Swim strokes and her idle call are replaced by the richer ones below.
 solaWrap('swimStroke',(orig,a)=>{if(typeof sfxHas==='function'&&sfxHas('sola.stroke.cruise'))return solaSafely(solaStroke);return orig.apply(null,a)});
 solaWrap('callFromSola',(orig,a)=>{if(typeof sfxHas==='function'&&sfxHas('sola.v.curious'))return solaSafely(solaIdleCall);return orig.apply(null,a)});
 solaWrap('tone',(orig,a)=>{
  const route=typeof sfxHas==='function'?solaToneRoute(a[0],a[1],a[2]):undefined;
  if(route===undefined)return orig.apply(null,a);
  if(route===null)return;
  const [name,vol,bus,extra]=route;
  if(!sfxHas(name))return orig.apply(null,a);
  if(bus==='ui'){if(typeof audio!=='undefined'&&audio&&audio.state==='running'&&!(typeof muted!=='undefined'&&muted)){solaUI(name,{vol});return}return orig.apply(null,a)}
  if(!solaOk())return orig.apply(null,a);
  solaPlay(name,{vol});
  if(extra)solaSafely(extra);
 });
 // Sola's own waterSound() calls: the surfacing gasp, the low-air warning and the dive ring become real sounds.
 solaWrap('waterSound',(orig,a)=>{
  const [at,hz,end]=a;
  if(at===p&&typeof sfxHas==='function'&&solaOk()){
   if(hz===1840&&end===480&&sfxHas('sola.gasp')){solaSafely(solaGasp);return}
   if((hz===490||hz===680)&&end===360&&sfxHas('sola.airwarn')){solaPlay('sola.airwarn',{vol:.8});return}
   if(hz===420&&end===85&&sfxHas('sola.splash.small')){solaPlay('sola.splash.small',{vol:.25+Math.min(.6,Math.abs(p.vy||0)*.06)});return}
  }
  return orig.apply(null,a);
 });
 // Breaching and re-entry splashes.
 solaWrap('sprayBurst',(orig,a)=>{
  if(a[7]==='breach'&&a[8]!==false&&typeof sfxHas==='function'&&sfxHas('sola.splash.big')&&solaOk()){
   const power=Number(a[6])||1;
   if((p.vy||0)>0){solaPlay('sola.splash.big',{vol:Math.min(1,.45+power*.3)});solaSt.dripUntil=time+3;solaSt.nextDrip=time+.5}
   else{solaPlay('sola.plunge',{vol:Math.min(1,.4+Math.abs(p.vy||0)*.05)})}
   a=a.slice();a[8]=false;
  }
  return orig.apply(null,a);
 });
 // Hurt: a voice that scales with the size of the wound, plus a drowning gurgle, a cry when nearly dead.
 solaWrap('damage',(orig,a)=>{
  const before=typeof health==='number'?health:0,source=a[0]??'combat';
  const result=orig.apply(null,a);
  solaSafely(()=>solaAfterDamage(before,source,result));
  return result;
 });
 solaWrap('musicStinger',(orig,a)=>{const r=orig.apply(null,a);if(a[0]==='death')solaSafely(solaDeath);return r});
 solaWrap('playHealAnim',(orig,a)=>{solaSt.healAt=typeof time==='number'?time:0;return orig.apply(null,a)});
 // Echolocation: a click train going out, and a return that sounds like what answered.
 solaWrap('belugaClicks',(orig,a)=>{
  if(typeof sfxHas==='function'&&sfxHas('sola.clicks')&&solaOk()){solaPlay('sola.clicks',{vol:.8,pitchJitter:.02});return}
  return orig.apply(null,a);
 });
 solaWrap('soundEcho',(orig,a)=>{
  if(typeof sfxHas!=='function'||!sfxHas('sola.echo.loot')||!solaOk())return orig.apply(null,a);
  const e=a[0];
  const done=solaSafely(()=>solaEcho(e));
  return done?undefined:orig.apply(null,a);
 });
 solaWrap('faceCourse',(orig,a)=>{const r=orig.apply(null,a);solaUI('ui.compass',{vol:.8});return r});
 solaWrap('tailWhip',(orig,a)=>{const r=orig.apply(null,a);if(solaOk())solaVoice('effort',{vol:.8});return r});
 solaWrap('dashSound',(orig,a)=>orig.apply(null,a));
 // Toasts get a soft pop; a talk or interaction gets blips that fit who answered.
 solaWrap('announce',(orig,a)=>{
  solaSt.announced++;
  solaSafely(()=>{
   const msg=String(a[0]??'');
   if(solaOk()&&msg&&(Number(a[1])||2.7)>1.3&&!(msg===solaSt.toastMsg&&time-solaSt.toastAt<3)){
    solaSt.toastMsg=msg;solaSt.toastAt=time;solaUI('ui.toast',{vol:.7});
   }
  });
  return orig.apply(null,a);
 });
 solaWrap('interact',(orig,a)=>{
  const key=solaSafely(()=>typeof target==='function'?String(target()||''):'')||'';
  const before=solaSt.announced,r=orig.apply(null,a);
  solaSafely(()=>solaAfterInteract(key,solaSt.announced>before));
  return r;
 });
 solaWrap('addMarker',(orig,a)=>{
  const spec=a[0],known=typeof markers!=='undefined'&&spec&&spec.id!==undefined&&markers.some(m=>m.id===spec.id);
  const r=orig.apply(null,a);
  if(r&&!known&&solaOk())solaSafely(()=>solaUI('ui.marker',{vol:spec.kind==='danger'?.7:.9}));
  return r;
 });
 solaWrap('setQuestBadge',(orig,a)=>{
  const known=typeof questBadges!=='undefined'&&a[0]&&questBadges.has(String(a[0].id));
  const r=orig.apply(null,a);
  if(r&&!known&&solaOk()&&!(typeof tutorialActive!=='undefined'&&tutorialActive)){
   solaUI('ui.badge',{vol:.8});
   if(r.kind==='quest'||r.kind==='main'||r.kind==='rescue')solaUI('ui.quest.start',{vol:.6,delay:.18});
  }
  return r;
 });
 solaWrap('setMoteFound',(orig,a)=>{
  const was=typeof moteFound!=='undefined'?moteFound:true,r=orig.apply(null,a);
  if(!was&&a[0]&&solaOk())solaPlay('mote.found',{vol:.9},typeof buddy!=='undefined'?buddy:null);
  return r;
 });
 solaWrap('addOre',(orig,a)=>{const r=orig.apply(null,a);if(r&&solaOk())solaPlay('pick.ore',{vol:.6});return r});
 solaWrap('setPackTab',(orig,a)=>{
  if(typeof packTab!=='undefined'&&a[0]!==packTab&&typeof time==='number'&&time-solaSt.tabAt>.1)solaUI('ui.tab',{vol:.8});
  solaSt.tabAt=typeof time==='number'?time:0;
  return orig.apply(null,a);
 });
 // Pause and resume, and the swell that opens a voyage.
 solaWrap('overlay',(orig,a)=>{
  const previous=typeof mode!=='undefined'?mode:'',r=orig.apply(null,a),next=a[0];
  solaSafely(()=>{
   if(previous==='play'&&next==='pause')solaUI('ui.pause',{vol:.9});
   else if(previous==='pause'&&next==='play')solaUI('ui.unpause',{vol:.9});
   else if(previous==='menu'&&next==='play')solaUI('ui.voyage',{vol:.7});
   else if(next==='win'&&previous!=='win')solaUI('ui.quest.done',{vol:.9});
  });
  return r;
 });
}
// ---- trigger bodies ------------------------------------------------------------------------------------------------------------------
function solaStroke(){
 if(!solaOk())return;
 const st=solaSt,effort=Math.min(1,(swimSpeed||0)/11),sprint=typeof sprinting!=='undefined'&&sprinting,vy=p.vy||0;
 let name='sola.stroke.cruise',vol=.35+.4*effort;
 if(sprint){name='sola.stroke.sprint';vol=.75}
 else if(effort<.3){name='sola.stroke.idle';vol=.3+.5*effort}
 if(!sprint&&Math.abs(vy)>3.5&&time>=st.nextVert){name=vy>0?'sola.stroke.rise':'sola.stroke.dive';st.nextVert=time+1.1;vol=.5}
 st.strokeCount++;
 if(p.y>seaLevel-1.1&&!airborne){if(st.strokeCount%2)solaPlay('sola.splash.small',{vol:.18+.15*effort});return}
 solaPlay(name,{vol,rate:.93+.14*effort,pitchJitter:.04});
}
function solaIdleCall(){
 const st=solaSt;
 if(time<st.nextCall)return;
 if(attack||chargeAge!==null||hurt||breath<.25||pulse||enemies.some(e=>e.hp&&e.wind>0&&near(e,12)))return;
 st.nextCall=time+22+Math.random()*26;
 const surfaced=p.y>=seaLevel-.9,r=Math.random();
 if(surfaced&&r<.5)solaVoice('content');
 else if(typeof moteHere==='function'&&moteHere()&&typeof buddy!=='undefined'&&Math.hypot(buddy.x-p.x,buddy.y-p.y,buddy.z-p.z)>14&&r<.55)solaVoice('call');
 else solaVoice('curious');
}
function solaGasp(){
 const st=solaSt,strength=Math.max(0,Math.min(1,1-st.minBreath));
 solaPlay('sola.gasp',{vol:.45+.5*strength});
 if(strength>.45)solaVoice('content',{delay:1.4,vol:.8});
 st.minBreath=1;st.dripUntil=time+3.5;st.nextDrip=time+.9;
}
function solaAfterDamage(before,source,result){
 if(!solaOk())return;
 const dealt=before-health;
 if(!(dealt>0))return;
 const size=dealt>=3?3:dealt>=2?2:1,st=solaSt;
 if(source==='drowning')solaPlay('sola.drown',{vol:.9});
 else solaVoice('hurt'+size);
 st.hurtAt=time;
 const low=vitality>1&&health<=Math.max(1,Math.round(vitality*.25));
 if(low&&health>0&&time-st.alarmAt>7){st.alarmAt=time;solaVoice('alarm',{delay:.45});}
}
function solaDeath(){
 solaPlay('sola.death',{vol:.95});
 solaPlay('sola.respawn',{vol:.7,delay:1.7});
 solaSt.ready=false;
}
function solaEcho(e){
 const fix=e&&(e.fix||e.item);
 if(!fix||!Number.isFinite(fix.x))return false;
 let kind=typeof echoMarkerKind==='function'?echoMarkerKind(e):'';
 const item=e.item||{};
 if(item.hp!==undefined)kind='danger';
 else if(!kind)kind=e.species!==undefined?'loot':'structure';
 const name=kind==='danger'?'sola.echo.danger':kind==='loot'||kind==='objective'?'sola.echo.loot':'sola.echo.structure';
 const dy=(fix.y??p.y)-p.y,dist=Math.hypot(fix.x-p.x,dy,fix.z-p.z),tilt=Math.abs(dy)<2?0:dy/Math.max(1,dist);
 solaPlay(name,{vol:.95,rate:2**(Math.sign(tilt)*Math.sqrt(Math.abs(tilt))*.3),range:100,pitchJitter:.01},{x:fix.x,y:fix.y??p.y,z:fix.z});
 return true;
}
function solaAfterInteract(key,spoke){
 if(!solaOk())return;
 if(key==='recorder'||key==='seaLog'){if(spoke)solaPlay('pick.record',{vol:.8});return}
 const speaker=key==='turtle'?'npc.talk.turtle':key==='dolphin'?'npc.talk.dolphin':(['briefing','shrimp','crab'].includes(key)||key.startsWith('city/'))?'npc.talk.human':'';
 if(speaker&&spoke){solaPlay(speaker,{vol:.7,delay:.1});return}
 if(spoke&&key&&key!=='supply'&&key!=='mussel'&&key!=='tunnel'&&key!=='whaler'&&key!=='whale'&&key!=='pod')solaPlay('ui.interact',{vol:.7});
}
// ---- the per-tick state watcher ----------------------------------------------------------------------------------------------------
function solaBaseline(){
 const st=solaSt;
 st.ready=true;st.time=time;st.pearls=pearls;st.health=health;st.stamina=stamina;st.exhausted=stamina<=3;st.minBreath=breath;st.x=p.x;st.y=p.y;st.z=p.z;st.yaw=swimYaw;
 st.rolling=typeof rolling!=='undefined'&&rolling;st.surveyMode=typeof surveyMode!=='undefined'?surveyMode:0;
 st.records=typeof foundRecords!=='undefined'?foundRecords.length:0;
 st.rescued=typeof progress!=='undefined'?progress.filter(c=>c.rescued).length:0;st.briefed=typeof progress!=='undefined'?progress.filter(c=>c.briefed).length:0;
 st.nextBeat=Math.max(st.nextBeat,time);
}
function solaTick(){
 if(typeof p==='undefined'||typeof time!=='number'||typeof mode==='undefined'||typeof pearls==='undefined'||typeof breath==='undefined'||typeof swimSpeed==='undefined')return;
 const st=solaSt;
 if(!st.late){st.late=true;solaApplyWraps()}
 if(mode!=='play'){st.ready=false;return}
 const dt=time-st.time;
 if(!st.ready||dt<=0||dt>1){solaBaseline();return}
 st.time=time;
 if(typeof sfx!=='function'||typeof sfxHas!=='function')return;
 if(!(typeof audio!=='undefined'&&audio&&audio.state==='running')||(typeof muted!=='undefined'&&muted)){solaBaseline();return}
 const under=p.y<seaLevel-.4,surfaced=p.y>=seaLevel-.9,tutorial=typeof tutorialActive!=='undefined'&&tutorialActive;
 // Pearls: a glassy ping that climbs a major scale while she keeps collecting, and drops back after a pause.
 if(pearls>st.pearls){
  const gain=pearls-st.pearls;
  if(gain<=40&&time-st.healAt>.1){
   st.streak=time-st.streakAt<2.4?st.streak+1:0;st.streakAt=time;
   const steps=[0,2,4,5,7,9,11,12];
   solaPlay(gain>=5?'pick.salvage':'pick.pearl',{vol:.55,rate:2**(steps[Math.min(7,st.streak)]/12),pitchJitter:.006});
   if(st.streak===5)solaVoice('happy',{delay:.2});
  }
 }
 st.pearls=pearls;
 // Records found and the story beats.
 if(typeof foundRecords!=='undefined'){if(foundRecords.length>st.records)solaPlay('pick.record',{vol:.8});st.records=foundRecords.length}
 if(typeof progress!=='undefined'){
  const rescued=progress.filter(c=>c.rescued).length,briefed=progress.filter(c=>c.briefed).length;
  if(rescued>st.rescued){solaUI('ui.quest.done',{vol:.9});solaVoice('happy',{delay:.6})}
  else if(briefed>st.briefed)solaUI('ui.quest.start',{vol:.9});
  st.rescued=rescued;st.briefed=briefed;
 }
 if(typeof surveyMode!=='undefined'&&surveyMode!==st.surveyMode){solaUI(surveyMode===0?'ui.map.close':'ui.map.open',{vol:.8});st.surveyMode=surveyMode}
 // Air: heartbeat and muffled pressure as the breath runs low, the exhale puffs of an idling beluga.
 if(under&&breath<st.minBreath)st.minBreath=breath;
 const lowAir=!surfaced&&breath<.25?1-breath/.25:0;
 const lowHealth=!tutorial&&vitality>1&&health<=Math.max(1,Math.round(vitality*.25))&&health>0?1:0;
 const stress=Math.max(lowAir,lowHealth*.7);
 if(stress>0&&time>=st.nextBeat){
  st.nextBeat=time+(breath<=0&&!surfaced?.46:1.2-.62*stress);
  solaPlay('sola.heart',{vol:.35+.5*stress,rate:.95+.2*stress,pitchJitter:.01});
 }
 if(lowAir>.45&&time>=st.nextPressure){st.nextPressure=time+4.5;solaPlay('sola.pressure',{vol:.4+.4*lowAir})}
 if(under&&!surfaced&&time>=st.nextExhale){
  st.nextExhale=time+(breath<.5?8:14)+Math.random()*10;
  if(swimSpeed<4)solaPlay('sola.exhale',{vol:.3+.2*(1-breath)});
 }
 // Stamina.
 if(!st.exhausted&&stamina<=3&&st.stamina>3){st.exhausted=true;solaPlay('sola.tired',{vol:.7});}
 else if(st.exhausted&&stamina>=35){st.exhausted=false;solaPlay('sola.recover',{vol:.6})}
 st.stamina=stamina;
 // Effort grunt when the barrel roll starts.
 const rollingNow=typeof rolling!=='undefined'&&rolling;
 if(rollingNow&&!st.rolling&&Math.random()<.7)solaVoice('effort');
 st.rolling=rollingNow;
 // Idle fin ripples, a little scarf flutter at speed, a creak of the deep, drips after leaving the water.
 if(under&&!surfaced&&swimSpeed<1.8&&time>=st.nextIdle){st.nextIdle=time+2.6+Math.random()*1.8;solaPlay('sola.stroke.idle',{vol:.22+Math.random()*.1})}
 if(under&&swimSpeed>8&&time>=st.nextScarf){st.nextScarf=time+1.6+Math.random();solaPlay('sola.scarf',{vol:.5})}
 const meters=Math.max(0,(seaLevel-p.y)*metersPerUnit);
 if(meters>40&&time>=st.nextCreak){st.nextCreak=time+24+Math.random()*30;solaPlay('sola.creak',{vol:Math.min(.9,.35+meters/400)})}
 if(time<st.dripUntil&&time>=st.nextDrip){st.nextDrip=time+.28+Math.random()*.4;if(p.y>seaLevel-2)solaPlay('sola.drip',{vol:.35+Math.random()*.3})}
 // Floating on the surface for a while: a content whistle.
 if(surfaced&&swimSpeed<1.2){
  if(!st.stillSince)st.stillSince=time;
  if(time-st.stillSince>7&&time>=st.nextSurfaceCall){st.nextSurfaceCall=time+25+Math.random()*25;solaVoice('content')}
 }else st.stillSince=0;
 // Turning hard.
 const dyaw=Math.atan2(Math.sin(swimYaw-st.yaw),Math.cos(swimYaw-st.yaw))/dt;
 if(Math.abs(dyaw)>5&&swimSpeed>3&&under&&time>=st.nextTurn){st.nextTurn=time+.7;solaPlay('sola.turn',{vol:.3+Math.min(.3,Math.abs(dyaw)*.02)})}
 st.yaw=swimYaw;
 // Collisions: she was meant to move but the world said no. Bumps against terrain, scraping along the seabed.
 const moved=Math.hypot(p.x-st.x,p.y-st.y,p.z-st.z)/dt,speed=Math.hypot(p.vx||0,p.vy||0,p.vz||0);
 if(under&&!airborne&&p.y<seaLevel-1.4&&speed>3.4&&moved<speed*.4&&moved<14&&time>=st.nextBump){
  st.nextBump=time+.5;
  const bed=typeof bottomAt==='function'?bottomAt(p.x,p.z):-99,city=typeof offshore==='function'&&offshore(p.x,p.z)<=0;
  const name=p.y-bed<1.3?'sola.bump.sand':city?'sola.bump.metal':Math.random()<.3?'sola.bump.coral':'sola.bump.rock';
  solaPlay(name,{vol:Math.min(1,.35+speed*.05)});
  if(speed>7)solaVoice('effort',{vol:.6});
 }else if(under&&speed>4&&moved<speed*.8&&moved>speed*.3&&typeof bottomAt==='function'&&p.y-bottomAt(p.x,p.z)<1.3){
  st.slide+=dt;
  if(st.slide>.3&&time>=st.nextScrape){st.nextScrape=time+.7;solaPlay('sola.scrape',{vol:.4+Math.min(.3,speed*.03)})}
 }else st.slide=0;
 st.x=p.x;st.y=p.y;st.z=p.z;
 // Mote: an occasional lamp chirp, and a nudge when they collide.
 if(typeof moteHere==='function'&&moteHere()&&typeof buddy!=='undefined'){
  const d=Math.hypot(buddy.x-p.x,buddy.y-p.y,buddy.z-p.z);
  if(d<.9&&swimSpeed>3&&time>=st.nextMoteBump){st.nextMoteBump=time+3;solaPlay('mote.bump',{vol:.7},buddy)}
  if(time>=st.nextMote&&d<14){st.nextMote=time+16+Math.random()*24;solaPlay(Math.random()<.07?'mote.hungry':'mote.idle',{vol:.7},buddy)}
 }
}
// ---- the delegated UI listener --------------------------------------------------------------------------------------------------------
const SOLA_UI_SELECTOR='button,select,input,summary,[role=tab],[role=button],.item-slot';
function solaUiTarget(event){
 const t=event&&event.target;
 return t&&t.closest?t.closest(SOLA_UI_SELECTOR):null;
}
function solaDisabled(el){return !!(el.disabled||(el.getAttribute&&el.getAttribute('aria-disabled')==='true'))}
function solaClickSound(el){
 const type=(el.type||'').toLowerCase(),tag=(el.tagName||'').toLowerCase();
 if(tag==='select'||type==='range'||type==='checkbox'||type==='radio')return null;
 if(el.id==='play'||el.id==='continue')return null;
 if(el.matches&&el.matches('[data-tab],[role=tab]'))return 'ui.tab';
 if(el.classList&&el.classList.contains('item-slot'))return 'ui.slot';
 if(el.id==='itemAction'){const label=String(el.textContent||'');return /equip|wear|put on|anleg|ausr|trag/i.test(label)?'ui.equip':'ui.use'}
 if(el.matches&&el.matches('.primary,[data-primary]'))return 'ui.primary';
 return 'ui.press';
}
function solaOnHover(event){
 const el=solaUiTarget(event);
 if(!el||el===solaSt.hoverEl||solaDisabled(el))return;
 if((el.type||'').toLowerCase()==='range'&&event.type==='mouseover')return;
 solaSt.hoverEl=el;
 solaUI('ui.hover',{vol:.7,pitchJitter:.05});
}
function solaOnLeave(event){if(solaSt.hoverEl&&(!event.relatedTarget||!solaSt.hoverEl.contains||!solaSt.hoverEl.contains(event.relatedTarget)))solaSt.hoverEl=null}
function solaOnClick(event){
 const el=solaUiTarget(event);
 if(!el)return;
 if(solaDisabled(el)){solaUI('ui.denied',{vol:.8});return}
 const name=solaClickSound(el);
 if(name)solaUI(name,{vol:name==='ui.primary'?.9:.8,pitchJitter:.03});
}
function solaOnChange(event){
 const el=event.target;
 if(!el||!el.tagName)return;
 const tag=el.tagName.toLowerCase(),type=(el.type||'').toLowerCase();
 if(type==='checkbox'||type==='radio')solaUI(el.checked?'ui.toggle.on':'ui.toggle.off',{vol:.8});
 else if(tag==='select')solaUI('ui.tab',{vol:.8});
}
function solaOnInput(event){
 const el=event.target;
 if(!el||(el.type||'').toLowerCase()!=='range')return;
 const min=Number(el.min||0),max=Number(el.max||100),v=(Number(el.value)-min)/Math.max(1e-6,max-min);
 solaUI('ui.tick',{vol:.7,rate:.85+.5*Math.max(0,Math.min(1,v)),pitchJitter:0});
}
function solaOnFocus(event){
 const el=solaUiTarget(event);
 if(!el||solaDisabled(el)||el===solaSt.hoverEl)return;
 let visible=false;try{visible=!!(el.matches&&el.matches(':focus-visible'))}catch(error){}
 if(visible){solaSt.hoverEl=el;solaUI('ui.hover',{vol:.6})}
}
function solaInstallUi(){
 if(typeof document==='undefined'||!document||typeof document.addEventListener!=='function')return false;
 const on=(type,fn,capture=true)=>{document.addEventListener(type,e=>{try{fn(e)}catch(error){}},capture);solaSfx.listeners++};
 on('mouseover',solaOnHover);on('mouseout',solaOnLeave);on('focusin',solaOnFocus);
 on('click',solaOnClick);on('change',solaOnChange);on('input',solaOnInput);
 // Dialogs (pack, journal, settings, guide): a swell on open, a short settle on close, paper for the books.
 if(typeof HTMLDialogElement!=='undefined'&&HTMLDialogElement.prototype&&!HTMLDialogElement.prototype.showModal.solaWrapped){
  const proto=HTMLDialogElement.prototype,show=proto.showModal,close=proto.close;
  const book=el=>el&&(el.id==='journal'||el.id==='guideBook');
  proto.showModal=function(...a){const was=this.open,r=show.apply(this,a);if(!was)solaSafely(()=>solaUI(book(this)?'ui.page':'ui.open',{vol:.8}));return r};
  proto.showModal.solaWrapped=true;
  proto.close=function(...a){const was=this.open,r=close.apply(this,a);if(was)solaSafely(()=>solaUI(book(this)?'ui.page':'ui.close',{vol:.8}));return r};
  solaSfx.dialogs=true;
 }
 return true;
}
solaApplyWraps();
solaInstallUi();
