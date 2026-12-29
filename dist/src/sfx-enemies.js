'use strict';
// =============================================================================
//  ENEMY SOUNDS (sound overhaul, package 4)  --  loaded after sfx.js
//
//  Every enemy gets a character-driven SOUND SET, synthesised procedurally with the `dsp` library and registered with
//  sfxRegister() under the names  en/<set>/<event>  where event is one of
//      idle swim alert wind strike hurt hurtH death
//  <set> is  r<role id>  (the 42 `fauna` roles), g100 / g101 (anglerfish and eel guardians), k<kind> (campaign enemies
//  and chapter bosses by `kind`), kwarden (the Warden).  The second moves of fauna.js attackKinds / biomeAttacks have
//  their own wind-up and launch sounds  en/atk/<id>/(wind|launch),  and shared states (elite aura, boss presence, frozen,
//  stunned, blinded, camouflage reveal, retreat to heal, kraken phase change, ...) live under  en/x/<name>.
//  Whaling ships, electric jellies, poison fish and the neutral schools register their own names (see the end of the
//  synthesis half).  The runtime half (below the SYNTH marker) triggers all of it from enemy state, with one global idle
//  budget, aware-range gating, boss ducking and a presence cue.
//
//  Hooks (all typeof-guarded in the other files):  enemySound() -> enemySfx(),  hit() -> enemyHurtSfx(),
//  defeat() -> enemyDeathSfx(),  warnOfNearbyEnemy() -> enemyCanWarn()/enemyWarn(),  engine tick -> sfxEnemiesTick().
// =============================================================================
const enemySfxLib=(()=>{
 const D=typeof dsp!=='undefined'?dsp:null;
 const lib={sets:{},roleSet:{},kindSet:{},atk:{},special:{},events:['idle','swim','alert','wind','strike','hurt','hurtH','death'],names:[],misc:[],durs:{}};
 if(!D||typeof sfxRegister!=='function')return lib;
 const clamp=(v,a,b)=>v<a?a:v>b?b:v;
 const PV=[1,.94,1.07];
 // Render `fn` into a scratch buffer, then add it into `b` (so per-layer processors never touch other layers).
 const lay=(b,t,d,g,fn)=>{const x=D.buf(d);fn(x);D.mix(b,x,{t,gain:g});return b};
 // ---------------------------------------------------------------- building blocks
 function thump(b,t,f0,f1,d,a,r){
  D.sine(b,{f:[f0,f1],t,d,a,env:d*.3});
  D.fnoise(b,{type:'lowpass',f:[f0*5,f0*1.5],t,d:d*.6,a:a*.35,env:'fall',color:'pink',rng:r});
 }
 function whoosh(b,t,d,f0,f1,a,r,q=.8,env='swell'){D.fnoise(b,{type:'bandpass',f:[f0,f1],q,t,d,a,env,rng:r})}
 function splash(b,t,d,a,r,lo=700){
  D.fnoise(b,{type:'highpass',f:lo,t,d,a,env:d*.28,rng:r});
  D.bubbles(b,{rate:[70,8],t,d:d*.9,a:a*.45,fmin:500,fmax:2600,rng:r});
 }
 function snap(b,t,a,f,r){
  D.click(b,{t,a:a*.7,len:.0008});
  D.modal(b,{f,mode:'wood',decay:.07,t,a:a*.8,strike:.9,rng:r});
  D.fnoise(b,{type:'bandpass',f:3200,q:1.3,t,d:.035,a:a*.45,env:.012,rng:r});
 }
 function clicks(b,t,d,r0,r1,f,a,r,len=.012){
  let tt=0;
  while(tt<d){
   D.click(b,{t:t+tt,a:a*(.65+.35*r()),f:f*(1+.14*(r()-.5)),len});
   tt+=(1/D.sweep([r0,r1],tt/d))*(.85+.3*r());
  }
 }
 function chitter(b,t,d,rate,a,r,f=2600){
  D.grains(b,{rate,kind:'tick',f:[f*.6,f*1.4],len:[.002,.006],a,t,d,rng:r,env:'flat'});
  D.grains(b,{rate:rate*.5,kind:'click',f:[1000,4000],a:a*.6,t,d,rng:r,env:'flat'});
 }
 function squelch(b,t,d,a,f,r){
  D.bubbles(b,{rate:[110,25],t,d,a:a*.8,fmin:f*.4,fmax:f*1.7,tau:.007,rise:1.3,rng:r});
  D.fnoise(b,{type:'bandpass',f:[f*.6,f*1.5],q:3,t,d:d*.75,a:a*.3,env:'swell',rng:r});
 }
 function pop(b,t,f,a){D.bubble(b,{f,tau:.005,rise:2.4,t,a});D.click(b,{t,a:a*.25,len:.0006})}
 function slap(b,t,a,f,r){
  D.fnoise(b,{type:'bandpass',f:[f*2.4,f*.7],q:.9,t,d:.11,a:a*.9,env:.03,rng:r});
  D.sine(b,{f:[f*.55,f*.22],t,d:.16,a:a*.7,env:.05});
  D.bubbles(b,{rate:[90,10],t:t+.02,d:.14,a:a*.3,fmin:400,fmax:1600,rng:r});
 }
 function servo(b,t,d,f0,f1,a,r){
  lay(b,t,d,a,x=>{
   D.saw(x,{f:[f0,f1],env:'rise'});D.saw(x,{f:[f0*1.5,f1*1.5],a:.5,env:'rise'});
   D.filter(x,{type:'bandpass',f:[f0*3,f1*3],q:1.4});
   D.grains(x,{rate:[18,48],kind:'tick',f:[1200,2600],len:[.002,.004],a:.5,rng:r,env:'rise'});
  });
 }
 function breathIn(b,t,d,a,r){D.fnoise(b,{type:'bandpass',f:[1700,3500],q:.6,t,d,a,env:[[0,0],[d*.25,1],[d*.8,.7],[d,0]],rng:r})}
 function breathOut(b,t,d,a,r){
  D.fnoise(b,{type:'highpass',f:1300,t,d,a:a*.6,env:'fall',rng:r});
  D.bubbles(b,{rate:[60,12],t:t+d*.05,d:d*.95,a:a*.7,fmin:450,fmax:2200,rng:r});
 }
 function crackle(b,t,d,a,r,dense=1){
  D.grains(b,{rate:[170*dense,70*dense],kind:'crackle',f:[1800,7500],len:[.001,.004],a:a*1.4,t,d,rng:r,env:'flat'});
  D.fnoise(b,{type:'highpass',f:3800,t,d,a:a*.2,env:'flat',rng:r});
  lay(b,t,d,a*.4,x=>{D.saw(x,{f:100,env:'flat'});D.tremolo(x,{rate:100,depth:.8});D.filter(x,{type:'lowpass',f:1100})});
 }
 function hum(b,t,d,f,a,o={}){
  const f1=o.f1||f;
  lay(b,t,d,a,x=>{
   D.sine(x,{f:o.f1?[f,f1]:f,env:o.env||'swell'});
   D.sine(x,{f:o.f1?[f*2.01,f1*2.01]:f*2.01,a:.35,env:o.env||'swell'});
   if(o.beat)D.sine(x,{f:f1+o.beat,a:.7,env:o.env||'swell'});
   if(o.trem)D.tremolo(x,{rate:o.trem,depth:o.td??.5});
  });
 }
 function creak(b,t,d,f,a,r){
  lay(b,t,d,a,x=>{
   D.grains(x,{rate:[f*.8,f*1.2],kind:'tick',f:[180,520],len:[.003,.007],a:1,rng:r,env:'swell'});
   D.filter(x,{type:'bandpass',f:[f*5,f*7],q:3});
  });
 }
 function voice(b,t,d,f0,vowel,a,r,o={}){
  lay(b,t,d,a,x=>{
   D.formant(x,{f0,vowel,size:o.size||1,breath:o.breath??.06,vib:o.vib,jitter:o.jitter??.015,env:o.env||'swell',rng:r});
   if(o.rough)D.tremolo(x,{rate:o.rough,depth:o.rd??.6});
   if(o.drive)D.shape(x,{drive:o.drive});
   D.filter(x,{type:'lowpass',f:o.lp||4500,q:.7});
  });
 }
 function growl(b,t,d,f0,a,r,o={}){voice(b,t,d,f0,o.vowel||['o','a'],a,r,{rough:o.rough||34,rd:.55,drive:o.drive||3,lp:o.lp||1800,size:o.size||.9,env:o.env,vib:o.vib})}
 function whistle(b,t,d,f0,f1,a,vr=6){
  D.sine(b,{f:[f0,f1],t,d,a,env:'swell',vib:{rate:vr,depth:.35,delay:.05}});
  D.sine(b,{f:[f0*2,f1*2],t,d,a:a*.22,env:'swell'});
 }
 function chirp(b,t,d,f0,f1,a){D.osc(b,{type:'sine',f:[f0,f1],t,d,a,env:'swell',fm:{r:3,i:1.5,decay:d}})}
 function bubblesRise(b,t,d,rate,a,r,fmin=420,fmax=2200){D.bubbles(b,{rate,t,d,a,fmin,fmax,rng:r})}
 function sandPuff(b,t,d,a,r){
  D.fnoise(b,{type:'bandpass',f:[900,400],q:.5,t,d,a,env:d*.3,rng:r,color:'pink'});
  D.grains(b,{rate:[120,10],kind:'noise',f:[600,2200],len:[.004,.012],a:a*.6,t,d,rng:r,env:'fall'});
 }
 // ---------------------------------------------------------------- archetypes: event -> [duration(P), fill(b,P,r,v)]
 // P = {f: base pitch Hz, sz: body size scalar, gr: grit, style, tool, act, boss}.
 const sq=P=>Math.sqrt(P.sz);
 const ARCH={};
 // ----- divers: regulator breathing, servo and cutter whine, gun-like cutter rounds, mask-muffled grunts
 ARCH.diver={
  idle:[P=>1.35,(b,P,r)=>{
   breathIn(b,0,.42,.5,r);D.click(b,{t:.43,a:.22,len:.002});breathOut(b,.6,.55,.55,r);
   D.fnoise(b,{type:'bandpass',f:[520,380],q:5,t:.1,d:1.1,a:.06,env:'swell',rng:r});
   if(P.tool==='mine')D.click(b,{t:1.0,f:2200,len:.01,a:.15});
  }],
  swim:[P=>.9,(b,P,r)=>{breathOut(b,0,.5,.4,r);whoosh(b,.05,.6,300,180,.2,r)}],
  alert:[P=>.8,(b,P,r,v)=>{
   breathIn(b,0,.12,.9,r);
   const T=P.tool;
   if(T==='salvo'){for(let i=0;i<3;i++)D.sine(b,{f:i%2?330:440,t:.12+i*.1,d:.1,a:.3,env:'flat'})}
   else if(T==='beam'){hum(b,.1,.4,300,.3,{f1:700,trem:30,td:.5})}
   else if(T==='shield'){D.modal(b,{f:380,mode:'plate',decay:.2,t:.12,a:.4,strike:.8,rng:r})}
   else if(T==='mine'){D.sine(b,{f:1500,t:.14,d:.04,a:.3,env:.02});D.sine(b,{f:1500,t:.24,d:.04,a:.3,env:.02})}
   else{D.sine(b,{f:T==='arm'?1100:T==='harpoon'?2300:1400,t:.14,d:.05,a:.3,env:.02});D.sine(b,{f:T==='arm'?1500:T==='harpoon'?3000:1900,t:.2,d:.06,a:.3,env:.02})}
   voice(b,.08,.38,[P.f*PV[v]*1.4,P.f*1.7],'a',.8,r,{size:.8,lp:1250,rough:P.gr>.5?40:0});
   bubblesRise(b,.35,.4,[50,10],.25,r);
  }],
  wind:[P=>.85,(b,P,r)=>{
   const T=P.tool;
   if(T==='arm'){servo(b,0,.78,260,1500,.75,r);breathIn(b,.3,.4,.3,r)}
   else if(T==='harpoon'){clicks(b,0,.62,14,30,1800,.7,r,.006);whoosh(b,.1,.6,500,2400,.35,r,.9,'rise');D.click(b,{t:.68,f:2600,len:.01,a:.6})}
   else if(T==='beam'){hum(b,0,.8,180,.5,{f1:760,env:'rise',trem:24,td:.3});crackle(b,.2,.6,.25,r,.6)}
   else if(T==='shield'){D.modal(b,{f:420,mode:'plate',decay:.35,t:0,a:.7,strike:1,rng:r});hum(b,.1,.7,90,.55,{env:'rise'});whoosh(b,.2,.5,700,300,.25,r)}
   else if(T==='mine'){for(let i=0;i<3;i++)D.sine(b,{f:1500,t:i*.2,d:.06,a:.4,env:.03});D.modal(b,{f:210,mode:'metal',decay:.2,t:.62,a:.5,strike:.7,rng:r})}
   else{servo(b,0,.8,130,520,.6,r);for(let i=0;i<6;i++)D.sine(b,{f:i%2?330:440,t:i*.12,d:.1,a:.28,env:'flat'})}
  }],
  strike:[P=>.7,(b,P,r)=>{
   const T=P.tool;
   if(T==='arm'){whoosh(b,0,.22,3800,700,.7,r,.7);D.modal(b,{f:2300,mode:'metal',decay:.25,t:.07,a:.55,strike:.6,rng:r});thump(b,.04,150,60,.2,.5,r)}
   else if(T==='beam'){crackle(b,0,.32,.9,r);thump(b,0,260,90,.2,.6,r);D.sine(b,{f:[1800,500],t:0,d:.25,a:.3,env:.08})}
   else if(T==='shield'){D.modal(b,{f:310,mode:'plate',decay:.45,t:0,a:.9,strike:1,rng:r});thump(b,0,110,42,.3,.9,r);splash(b,.02,.2,.4,r)}
   else if(T==='mine'){pop(b,0,300,.8);D.modal(b,{f:180,mode:'metal',decay:.3,t:.03,a:.6,strike:.8,rng:r});splash(b,.05,.3,.3,r)}
   else{
    const shots=T==='salvo'?3:1;
    for(let i=0;i<shots;i++){const o=i*.1;
     D.fnoise(b,{type:'highpass',f:2500,t:o,d:.05,a:.8,env:.015,rng:r});D.sine(b,{f:[700,150],t:o,d:.14,a:.7,env:.05});
     D.modal(b,{f:T==='harpoon'?820:1450,mode:'metal',decay:.2,t:o+.01,a:.35,rng:r});
    }
    thump(b,0,120,50,.22,.6,r);if(T==='harpoon')whoosh(b,.05,.3,3000,500,.4,r,1);
    bubblesRise(b,.12,.25,[40,10],.2,r);
   }
  }],
  hurt:[P=>.5,(b,P,r,v)=>{
   voice(b,0,.3,[P.f*PV[v]*1.1,P.f*.75],'uh',.9,r,{lp:900,size:.8,rough:38,rd:.4});
   bubblesRise(b,.05,.4,[80,15],.4,r);D.modal(b,{f:600,mode:'metal',decay:.1,t:0,a:.15,strike:1,rng:r});
  }],
  hurtH:[P=>.8,(b,P,r,v)=>{
   voice(b,0,.45,[P.f*PV[v]*1.3,P.f*.6],'a',1,r,{lp:1000,size:.8,rough:44,rd:.5,drive:2});
   breathIn(b,.4,.2,.4,r);bubblesRise(b,0,.65,[110,15],.55,r);thump(b,0,130,50,.2,.5,r);
   D.modal(b,{f:420,mode:'metal',decay:.2,t:.02,a:.3,strike:1,rng:r});
  }],
  death:[P=>1.9,(b,P,r,v)=>{
   voice(b,0,.55,[P.f*PV[v]*1.2,P.f*.45],'o',.9,r,{lp:900,size:.8,rough:30,rd:.7});
   D.bubbles(b,{rate:[160,20],t:.1,d:1.3,a:.75,fmin:350,fmax:2000,rng:r});
   whoosh(b,.3,.6,2200,500,.35,r,.5,'fall');
   for(const t of [.6,.85,1.05,1.3])D.modal(b,{f:260+r()*700,mode:'metal',decay:.14,t,a:.25,strike:.9,rng:r});
   thump(b,1.45,90,38,.35,.5,r);sandPuff(b,1.5,.35,.25,r);
  }]
 };
 // ----- whales and dolphin-kin: whistles, clicks, pulsed calls, tonal horns, moans, the sperm whale click train
 function whaleVoice(b,P,r,v,t,mode){
  const f=P.f*PV[v],S=P.style,loud=mode==='alert'?1:mode==='hurt'?.9:.55;
  if(S==='beluga'){for(let i=0;i<(mode==='alert'?5:3);i++)chirp(b,t+i*.1,.09,f*(1+.08*i),f*(1.55+.1*i),.7*loud);whistle(b,t+.35,.35,f*.9,f*1.5,.4*loud)}
  else if(S==='orca'){whistle(b,t,.5,f,f*(mode==='hurt'?.6:1.7),.6*loud);clicks(b,t,.4,30,70,2600,.45*loud,r);if(mode==='alert')voice(b,t+.1,.5,[260,420],'ae',.45,r,{lp:2200,vib:{rate:6,depth:.5}})}
  else if(S==='narwhal'){D.modal(b,{f:f*.7,mode:'bell',decay:.8,t,a:.6*loud,strike:.4,rng:r});voice(b,t,.5,[f*.55,f*.6],'ae',.55*loud,r,{lp:2800,rough:60,rd:.5,drive:2})}
  else if(S==='pilot'){lay(b,t,.6,.7*loud,x=>{D.saw(x,{f:[f*.8,f*1.3],env:'swell'});D.tremolo(x,{rate:26,depth:.75});D.filter(x,{type:'bandpass',f:[900,1500],q:2.2})});whistle(b,t+.05,.5,f*.9,f*1.2,.25*loud)}
  else if(S==='humpback'){voice(b,t,1.5,[f,f*2.3],'o',.8*loud,r,{lp:1500,size:.6,vib:{rate:4,depth:.4,delay:.2}});voice(b,t+.6,1.2,[f*2.4,f*1.1],'u',.5*loud,r,{lp:1100,size:.55})}
  else{clicks(b,t,mode==='alert'?1.1:.9,mode==='alert'?3:2,mode==='alert'?55:12,1100+P.f*8,.8*loud,r,.007);if(mode==='alert')hum(b,t+.3,.8,P.f*.7,.4,{env:'swell'})}
 }
 ARCH.whale={
  idle:[P=>P.style==='humpback'?2.3:1.2,(b,P,r,v)=>whaleVoice(b,P,r,v,0,'idle')],
  swim:[P=>.9,(b,P,r)=>{whoosh(b,0,.8,220/sq(P),90,.45,r,.5);thump(b,.1,60/sq(P),32,.5,.35,r)}],
  alert:[P=>P.style==='humpback'?2.2:1.3,(b,P,r,v)=>{whaleVoice(b,P,r,v,0,'alert');thump(b,0,80/sq(P),36,.3,.4,r)}],
  wind:[P=>1.2,(b,P,r,v)=>{
   const S=P.style,f=P.f*PV[v];
   if(S==='beluga'){for(let i=0;i<4;i++)D.modal(b,{f:1900+i*350,mode:'bell',decay:.25,t:i*.2,a:.35+i*.1,strike:.6,rng:r});D.sine(b,{f:[500,1800],t:0,d:1,a:.2,env:'rise'})}
   else if(S==='orca'){whoosh(b,0,.9,250,900,.6,r,.6,'rise');growl(b,.2,.8,[70,110],.55,r,{env:'rise'});clicks(b,.5,.5,20,60,2400,.35,r)}
   else if(S==='narwhal'){D.sine(b,{f:[f*.6,f*1.5],t:0,d:.95,a:.45,env:'rise'});D.modal(b,{f:f*1.6,mode:'bell',decay:.5,t:.7,a:.5,strike:.5,rng:r});whoosh(b,.2,.7,900,3000,.25,r,1,'rise')}
   else if(S==='pilot'){for(let i=0;i<3;i++)whaleVoice(b,{...P,f:f*(1+i*.12)},r,0,i*.38,'alert')}
   else if(S==='humpback'){voice(b,0,1.3,[f*.9,f*1.7],'o',.75,r,{lp:1500,size:.6,env:'rise'});D.sine(b,{f:[40,70],t:0,d:1.3,a:.55,env:'rise'});whoosh(b,.2,1,150,500,.35,r,.5,'rise')}
   else{clicks(b,0,1.2,[5][0],70,1800,.8,r,.007);hum(b,.2,1,45,.6,{f1:62,env:'rise'});creak(b,.6,.6,40,.3,r)}
  }],
  strike:[P=>.9,(b,P,r,v)=>{
   const S=P.style;
   if(S==='humpback'){thump(b,0,70,24,.8,.95,r);D.fnoise(b,{type:'lowpass',f:[900,100],t:0,d:.7,a:.6,env:.2,rng:r});D.sine(b,{f:[200,40],t:0,d:.5,a:.4,env:.15})}
   else if(S==='beluga'){D.sine(b,{f:[2800,900],t:0,d:.4,a:.6,env:.12});D.fnoise(b,{type:'bandpass',f:[4000,900],q:1,t:0,d:.3,a:.5,env:.08,rng:r});thump(b,0,200,70,.3,.5,r)}
   else if(S==='narwhal'){whoosh(b,0,.3,5200,900,.7,r,.8);D.modal(b,{f:1250,mode:'bell',decay:.7,t:.05,a:.6,strike:.8,rng:r});thump(b,.03,130,52,.3,.5,r)}
   else if(S==='pilot'){whaleVoice(b,{...P,f:P.f*1.2},r,v,0,'alert');thump(b,0,110,45,.4,.6,r)}
   else if(S==='sperm'){thump(b,0,62,22,.9,1,r);whoosh(b,0,.6,1400,150,.8,r,.5,'fall');snap(b,.03,.5,300,r);splash(b,.05,.5,.35,r)}
   else{whoosh(b,0,.45,1500,180,.8,r,.6,'fall');thump(b,.02,100,40,.5,.9,r);snap(b,.12,.6,900,r)}
  }],
  hurt:[P=>.55,(b,P,r,v)=>{
   const S=P.style,f=P.f*PV[v];
   if(S==='sperm'){clicks(b,0,.3,40,80,1900,.8,r,.006);growl(b,.05,.45,[60,42],.8,r,{lp:700})}
   else if(S==='humpback')voice(b,0,.55,[f*1.8,f*.9],'o',.9,r,{lp:1300,size:.6});
   else if(S==='orca'){whistle(b,0,.3,f*1.8,f*.8,.8);clicks(b,0,.2,60,90,2800,.4,r)}
   else if(S==='narwhal')voice(b,0,.4,[f*.6,f*.45],'ae',.8,r,{lp:2000,rough:55,rd:.5,drive:2});
   else if(S==='pilot')whistle(b,0,.4,f*1.4,f*.7,.8);
   else {chirp(b,0,.15,f*1.6,f*.8,.9);chirp(b,.14,.15,f*1.4,f*.7,.6)}
   splash(b,0,.3,.3,r);
  }],
  hurtH:[P=>.9,(b,P,r,v)=>{
   const f=P.f*PV[v],S=P.style;
   if(S==='sperm'||S==='humpback'){growl(b,0,.8,[f*1.3,f*.5],.95,r,{lp:900,size:.55});clicks(b,0,.4,50,90,1700,.5,r,.006)}
   else{whistle(b,0,.7,f*2,f*.55,.9,8);growl(b,.05,.55,[f*.4,f*.25],.6,r,{lp:1100})}
   thump(b,0,110/sq(P),38,.4,.6,r);splash(b,.05,.5,.45,r);
  }],
  death:[P=>2.6,(b,P,r,v)=>{
   const f=P.f*PV[v],S=P.style;
   if(S==='sperm')clicks(b,0,1.5,[8][0],2,1600,.7,r,.007);
   voice(b,0,1.8,[f*1.6,f*.35],S==='orca'||S==='beluga'||S==='pilot'?'a':'o',.85,r,{lp:1500,size:.6,vib:{rate:5,depth:.5}});
   D.bubbles(b,{rate:[140,15],t:.3,d:1.9,a:.7,fmin:300,fmax:1800,rng:r});
   D.sine(b,{f:[60/sq(P),26],t:.5,d:1.6,a:.5,env:'swell'});
   thump(b,1.9,70,30,.6,.7,r);sandPuff(b,1.95,.55,.3,r);
  }]
 };
 // ----- sharks: low pressure thumps, water displacement, snapping jaws; no voice (the bull shark growls)
 ARCH.shark={
  idle:[P=>1.1,(b,P,r)=>{
   whoosh(b,.02,.7,190,420,.4,r,.6);thump(b,.05,78/sq(P),36,.4,.55*Math.min(1.5,sq(P)),r);thump(b,.62,70/sq(P),34,.35,.35,r);
  }],
  swim:[P=>.9,(b,P,r)=>{whoosh(b,0,.8,300,140,.5,r,.5);thump(b,.15,72/sq(P),32,.4,.7,r);splash(b,.1,.35,.18,r,500)}],
  alert:[P=>.65+.2*P.sz,(b,P,r,v)=>{
   const hz={reef:1,blue:1.6,hammer:.6,tiger:.85,white:.5,goblin:1.2,bull:.75}[P.style]||1;
   thump(b,0,98/sq(P),38,.4,.9,r);whoosh(b,.04,.55,2600*hz,900*hz,.3,r,.7,'fall');
   if(P.style==='hammer')D.sine(b,{f:[160,120],t:.05,d:.5,a:.2,env:'swell',vib:{rate:7,depth:1.2,delay:.02}});
   if(P.style==='bull')growl(b,.12,.75,[62,48],.7,r,{lp:700,rough:28});
   else D.fnoise(b,{type:'lowpass',f:[220,90],t:.1,d:.6,a:.5,env:'swell',color:'brown',rng:r});
   if(P.style==='goblin')snap(b,.5,.35,620,r);
  }],
  wind:[P=>1,(b,P,r)=>{
   const S=P.style;
   if(S==='hammer')whoosh(b,0,.95,160,1100,.85,r,.28,'rise');
   else whoosh(b,0,.9,200,760,.7,r,.7,'rise');
   D.sine(b,{f:[42,68],t:0,d:.95,a:.55*Math.min(1.4,sq(P)),env:'rise'});
   if(S==='goblin'){creak(b,.1,.6,70,.4,r);thump(b,.78,150,62,.2,.6,r)}
   if(S==='bull')growl(b,.3,.65,[50,80],.55,r,{lp:650,env:'rise'});
   if(S==='white')D.fnoise(b,{type:'lowpass',f:[120,60],t:0,d:.9,a:.5,env:'rise',color:'brown',rng:r});
  }],
  strike:[P=>.6,(b,P,r)=>{
   whoosh(b,0,.34,1900,260,.85,r,.6,'fall');thump(b,.02,100/sq(P),40,.4,.8*Math.min(1.5,sq(P)),r);
   snap(b,.11,.75,P.style==='white'?520:760,r);splash(b,.12,.25,.3,r);
   if(P.style==='goblin')thump(b,.0,180,70,.18,.6,r);
   if(P.style==='bull')growl(b,.05,.4,[80,60],.45,r,{lp:900});
  }],
  hurt:[P=>.5,(b,P,r,v)=>{splash(b,0,.35,.5,r);voice(b,.02,.22,[P.f*1.7*PV[v],P.f*1.1],'uh',.55,r,{lp:800,rough:50,size:.7});thump(b,0,90,40,.2,.5,r)}],
  hurtH:[P=>.8,(b,P,r)=>{splash(b,0,.6,.7,r);whoosh(b,0,.45,2400,300,.5,r,.7,'fall');voice(b,.03,.4,[190,70],'a',.6,r,{lp:800,rough:44,size:.7});thump(b,0,80,32,.35,.8,r)}],
  death:[P=>2,(b,P,r)=>{
   for(const [t,a] of [[0,.7],[.28,.55],[.55,.4],[.9,.28]])splash(b,t,.3,a,r,500+t*400);
   D.sine(b,{f:[90/sq(P),28],t:.2,d:1.6,a:.6,env:'swell'});whoosh(b,.2,1.3,500,100,.35,r,.5,'fall');
   D.bubbles(b,{rate:[90,12],t:.5,d:1.4,a:.5,fmin:400,fmax:1800,rng:r});thump(b,1.6,75,32,.4,.6,r);sandPuff(b,1.62,.35,.25,r);
  }]
 };
 // ----- cephalopods: wet squelches, suction pops, ink-puff jets, tentacle slaps
 ARCH.cephalopod=(()=>{
  const F=P=>(P.f||420)/sq(P);
  return {
   idle:[P=>.95,(b,P,r)=>{squelch(b,0,.5,.5,F(P),r);pop(b,.3,F(P)*.9,.5);pop(b,.55,F(P)*1.2,.35);D.fnoise(b,{type:'bandpass',f:260,q:2,t:.05,d:.8,a:.06,env:'swell',rng:r})}],
   swim:[P=>.7,(b,P,r)=>{whoosh(b,0,.5,[700,320][0],240,.55,r,.8,'swell');bubblesRise(b,.1,.4,[40,8],.3,r)}],
   alert:[P=>.8,(b,P,r)=>{
    if(P.style==='ring'){for(let i=0;i<5;i++)D.bubble(b,{f:1500+i*140,tau:.01,rise:.2,t:i*.07,a:.55})}
    else if(P.style==='mimic'){D.fnoise(b,{type:'bandpass',f:[900,2400],q:1.4,t:0,d:.5,a:.35,env:'swell',rng:r});chitter(b,.1,.4,50,.2,r,1400)}
    else if(P.style==='squid'){whoosh(b,0,.28,3000,550,.75,r,1,'fall');pop(b,.3,F(P)*1.5,.5);pop(b,.42,F(P)*1.8,.4);D.sine(b,{f:[260,110],t:.05,d:.3,a:.2,env:.1})}
    else if(P.style==='vampire'){hum(b,0,.7,170,.45,{f1:130,trem:9,td:.6});D.sine(b,{f:[2200,700],t:.05,d:.35,a:.15,env:.12});whoosh(b,.1,.5,700,250,.3,r,2)}
    else if(P.style==='cuttle'){chitter(b,0,.4,55,.55,r,2200);whoosh(b,.05,.3,2000,800,.4,r,1.3,'fall');pop(b,.45,F(P)*1.4,.4)}
    else{whoosh(b,0,.3,1500,300,.7,r,.8,'fall');squelch(b,.05,.4,.5,F(P),r);pop(b,.4,F(P)*1.3,.5)}
   }],
   wind:[P=>.85,(b,P,r)=>{
    const S=P.style;
    if(S==='squid')whoosh(b,0,.8,280,1700,.7,r,.9,'rise');
    else if(S==='ring')hum(b,0,.8,3800,.12,{f1:4600,env:'rise',trem:38,td:.6});
    else if(S==='vampire'){hum(b,0,.85,170,.55,{trem:7,td:.7});D.fnoise(b,{type:'bandpass',f:[300,800],q:3,t:.2,d:.6,a:.3,env:'rise',rng:r})}
    else{creak(b,0,.8,F(P)*.35,.55,r);for(let i=0;i<5;i++)pop(b,.15+i*.14,F(P)*(.7+.12*i),.35)}
    squelch(b,.1,.6,.35,F(P)*.8,r);
   }],
   strike:[P=>.55,(b,P,r)=>{
    const S=P.style;
    if(S==='squid'){whoosh(b,0,.4,2200,300,.85,r,.7,'fall');thump(b,.02,120,50,.25,.6,r);bubblesRise(b,.1,.3,[80,10],.4,r)}
    else if(S==='cuttle'){for(let i=0;i<3;i++){whoosh(b,i*.09,.12,3600,900,.6,r,1,'fall')}squelch(b,0,.3,.3,F(P),r)}
    else if(S==='ring'){D.click(b,{t:0,a:.7,f:3200,len:.012});D.bubble(b,{f:2400,t:.02,tau:.008,rise:.2,a:.5})}
    else if(S==='mimic'||S==='vampire'||P.act==='snare'){squelch(b,0,.35,.8,F(P),r);pop(b,.3,F(P)*1.1,.7);slap(b,.02,.45,F(P)*1.3,r)}
    else{slap(b,0,.95,F(P)*1.3,r);whoosh(b,0,.25,1100,250,.5,r,.8,'fall');thump(b,.02,110/sq(P),44,.3,.45*sq(P),r)}
   }],
   hurt:[P=>.5,(b,P,r)=>{squelch(b,0,.3,.85,F(P)*1.2,r);pop(b,.18,F(P)*1.5,.5);whoosh(b,0,.25,1200,350,.35,r,.8,'fall')}],
   hurtH:[P=>.8,(b,P,r)=>{squelch(b,0,.55,1,F(P),r);voice(b,0,.35,[F(P)*.45,F(P)*.28],'uh',.5,r,{lp:700,rough:40});whoosh(b,.05,.6,1600,200,.6,r,.7,'fall');bubblesRise(b,.1,.5,[90,12],.5,r)}],
   death:[P=>1.9,(b,P,r)=>{
    whoosh(b,0,1.3,1800,120,.65,r,.6,'fall');squelch(b,.05,1,.7,F(P),r);
    D.bubbles(b,{rate:[130,12],t:.3,d:1.4,a:.6,fmin:350,fmax:1700,rng:r});
    pop(b,.9,F(P),.5);slap(b,1.5,.5,F(P)*.8,r);sandPuff(b,1.55,.3,.2,r);
   }]
  };
 })();
 // ----- fish: piranha chitter, barracuda snap, needlefish hiss, lionfish spine flick, electric ray hum
 ARCH.fish=(()=>({
  idle:[P=>.8,(b,P,r)=>{
   const S=P.style;
   if(S==='piranha'){D.click(b,{t:.05,f:2600,len:.006,a:.5});D.click(b,{t:.22,f:3100,len:.006,a:.4});D.click(b,{t:.5,f:2400,len:.006,a:.45})}
   else if(S==='barracuda'){D.fnoise(b,{type:'bandpass',f:2400,q:1.2,t:.05,d:.08,a:.5,env:.03,rng:r});thump(b,.04,220,90,.1,.3,r);whoosh(b,.3,.4,1400,600,.15,r)}
   else if(S==='needle')whoosh(b,0,.5,[3000,5200][0],5200,.25,r,1.2,'swell');
   else if(S==='lion'){D.fnoise(b,{type:'bandpass',f:1300,q:1.3,t:0,d:.6,a:.3,env:'swell',rng:r});D.tremolo(b,{rate:14,depth:.6})}
   else{whoosh(b,0,.6,380,140,.45,r,.6);hum(b,.1,.6,120,.12,{trem:3,td:.5})}
  }],
  swim:[P=>.5,(b,P,r)=>{whoosh(b,0,.4,P.style==='ray'?[420][0]:1200,P.style==='ray'?150:500,.5,r,.7);if(P.style==='ray')thump(b,.1,100,50,.3,.3,r)}],
  alert:[P=>.6,(b,P,r)=>{
   const S=P.style;
   if(S==='piranha')chitter(b,0,.5,70,.7,r);
   else if(S==='barracuda'){snap(b,0,.55,1700,r);whoosh(b,.02,.3,5000,1500,.4,r,1,'fall')}
   else if(S==='needle'){D.click(b,{t:0,f:3200,len:.008,a:.5});D.click(b,{t:.09,f:3200,len:.008,a:.5});whoosh(b,.15,.2,6000,1800,.4,r,1.2,'fall')}
   else if(S==='lion'){D.fnoise(b,{type:'highpass',f:2800,t:0,d:.12,a:.8,env:.04,rng:r});D.click(b,{t:.01,f:4200,len:.006,a:.5});chitter(b,.1,.3,40,.2,r,3600)}
   else{crackle(b,0,.4,.7,r,.5);whoosh(b,.1,.3,500,200,.3,r)}
  }],
  wind:[P=>.7,(b,P,r)=>{
   const S=P.style;
   if(S==='piranha')chitter(b,0,.6,[20,110][1]*.7,.7,r);
   else if(S==='barracuda'){lay(b,0,.65,.8,x=>{D.fnoise(x,{type:'bandpass',f:[900,2600],q:1,env:'rise',rng:r});D.tremolo(x,{rate:46,depth:.8})});thump(b,.4,160,90,.2,.3,r)}
   else if(S==='needle')D.sine(b,{f:[1600,4200],t:0,d:.65,a:.35,env:'rise'});
   else if(S==='lion'){D.grains(b,{rate:[10,70],kind:'tick',f:[2800,5200],len:[.002,.004],a:.9,t:0,d:.7,rng:r,env:'rise'});D.fnoise(b,{type:'highpass',f:4000,t:.2,d:.5,a:.2,env:'rise',rng:r})}
   else{hum(b,0,.7,90,.6,{f1:430,env:'rise',trem:20,td:.3});crackle(b,.15,.55,.45,r,.8)}
  }],
  strike:[P=>.35,(b,P,r)=>{
   const S=P.style;
   if(S==='piranha'){snap(b,0,.8,1900,r);D.grains(b,{rate:260,kind:'noise',f:[800,3000],len:[.003,.008],a:.5,t:.01,d:.12,rng:r,env:'fall'})}
   else if(S==='barracuda'){whoosh(b,0,.14,5500,900,.9,r,1,'fall');snap(b,.06,.9,1300,r);D.bubble(b,{f:1100,t:.1,a:.3})}
   else if(S==='needle'){whoosh(b,0,.12,7000,1800,.8,r,1.2,'fall');D.click(b,{t:.08,f:3500,len:.008,a:.6})}
   else if(S==='lion'){for(let i=0;i<4;i++){D.fnoise(b,{type:'highpass',f:3200,t:i*.045,d:.05,a:.7,env:.014,rng:r});D.click(b,{t:i*.045,f:4500,len:.005,a:.35})}}
   else{crackle(b,0,.3,1,r);thump(b,0,240,80,.2,.7,r);D.sine(b,{f:[2200,600],t:0,d:.25,a:.3,env:.08})}
  }],
  hurt:[P=>.35,(b,P,r)=>{D.osc(b,{f:[2600,1500],t:0,d:.12,a:.55,env:'swell'});splash(b,0,.2,.35,r);if(P.style==='ray')crackle(b,0,.2,.5,r,.6)}],
  hurtH:[P=>.55,(b,P,r)=>{D.osc(b,{f:[2400,900],t:0,d:.25,a:.6,env:'swell'});splash(b,0,.4,.6,r);thump(b,0,140,55,.2,.45,r);if(P.style==='ray')crackle(b,0,.4,.7,r,.8)}],
  death:[P=>.95,(b,P,r)=>{
   if(P.style==='piranha')for(let i=0;i<5;i++)D.click(b,{t:i*.09,f:2600-i*250,len:.006,a:.5-i*.07});
   if(P.style==='ray')crackle(b,0,.7,.7,r,.4);
   splash(b,.1,.3,.5,r);splash(b,.4,.25,.3,r);D.bubbles(b,{rate:[60,10],t:.2,d:.7,a:.45,fmin:500,fmax:1900,rng:r});thump(b,.8,110,45,.15,.3,r);
  }]
 }))();
 // ----- turtles: shell knocks and clunks, a soft grumble, a hiss, the shell-spin whirr
 ARCH.turtle=(()=>{
  const sh=(b,t,P,a,r)=>D.modal(b,{f:170/sq(P),mode:'shell',decay:.28,t,a,strike:.9,strikeHz:1600,rng:r});
  return {
   idle:[P=>1.1,(b,P,r,v)=>{voice(b,.05,.5,[100/sq(P)*PV[v],78/sq(P)],'o',.55,r,{lp:650,size:.7,breath:.2});whoosh(b,.4,.6,260,120,.25,r,.5)}],
   swim:[P=>.9,(b,P,r)=>{whoosh(b,0,.7,300/sq(P),110,.45,r,.5);thump(b,.1,64,34,.3,.35,r)}],
   alert:[P=>.5+.18*P.sz,(b,P,r)=>{D.fnoise(b,{type:'bandpass',f:[3600/sq(P),2400/sq(P)],q:.8,t:0,d:.45,a:.5,env:'swell',rng:r});sh(b,.3,P,.7,r);if(P.sz>1.4)thump(b,.3,70,34,.3,.5,r)}],
   wind:[P=>.9,(b,P,r)=>{creak(b,0,.6,55/sq(P)+30,.55,r);breathIn(b,.15,.5,.45,r);D.sine(b,{f:[60,95],t:.2,d:.7,a:.35,env:'rise'})}],
   strike:[P=>.55,(b,P,r)=>{
    if(P.act==='bash'||P.act==='wave'){sh(b,0,P,.9,r);thump(b,0,95/sq(P),40,.4,.9,r);whoosh(b,0,.3,900,200,.5,r,.7,'fall');if(P.act==='wave')D.sine(b,{f:[260,70],t:.05,d:.45,a:.35,env:.14})}
    else{snap(b,0,.9,1400,r);whoosh(b,0,.16,2000,500,.45,r,1,'fall');sh(b,.05,P,.4,r)}
   }],
   hurt:[P=>.4,(b,P,r)=>{sh(b,0,P,.8,r);voice(b,.05,.25,[150,100],'uh',.5,r,{lp:700,size:.7})}],
   hurtH:[P=>.7,(b,P,r)=>{
    D.fnoise(b,{type:'bandpass',f:2400,q:.7,t:0,d:.05,a:.8,env:.014,rng:r});
    for(let i=0;i<3;i++)D.modal(b,{f:700+i*210,mode:'wood',decay:.1,t:.01+i*.03,a:.5,strike:.8,rng:r});
    sh(b,.02,P,.7,r);thump(b,0,100/sq(P),40,.3,.6,r);voice(b,.08,.4,[170,90],'a',.5,r,{lp:800,size:.7});
   }],
   death:[P=>1.9,(b,P,r)=>{
    voice(b,0,1.1,[110/sq(P),42],'o',.7,r,{lp:620,size:.65,breath:.25});
    D.bubbles(b,{rate:[90,12],t:.2,d:1.4,a:.55,fmin:350,fmax:1500,rng:r});
    sh(b,1.1,P,.7,r);thump(b,1.1,80,32,.35,.7,r);sandPuff(b,1.15,.5,.3,r);
   }]
  };
 })();
 // ----- the two anglerfish: a resonant lure hum that dips and pulses, wet bite crunch, a dark pulse sub boom
 ARCH.angler=(()=>{
  const lure=(b,t,d,P,a,o={})=>hum(b,t,d,190*(o.k||1),a,{f1:o.f1,beat:7,trem:o.trem||1.4,td:.6,env:o.env});
  const big=P=>P.style==='big';
  return {
   idle:[P=>1.7,(b,P,r)=>{lure(b,0,1.6,P,.55);bubblesRise(b,.2,1.2,[18,5],.18,r)}],
   swim:[P=>.9,(b,P,r)=>{whoosh(b,0,.8,250,110,.4,r,.5);D.sine(b,{f:[190,170],t:.1,d:.7,a:.12,env:'swell'})}],
   alert:[P=>big(P)?1.5:.9,(b,P,r)=>{lure(b,0,big(P)?1.4:.8,P,.5,{f1:big(P)?380:560,k:big(P)?1:1.3,trem:5});growl(b,.2,big(P)?1.1:.6,[big(P)?70:120,big(P)?40:70],.7,r,{lp:big(P)?800:1200,rough:26});D.sine(b,{f:[40,32],t:.1,d:1,a:.35,env:'swell'})}],
   wind:[P=>1.1,(b,P,r)=>{
    lure(b,0,1.05,P,.6,{f1:520,trem:2,env:'rise'});
    lay(b,0,1.05,1,x=>{D.sine(x,{f:[190,520],env:'flat',a:1});D.tremolo(x,{rate:D.sweep([1.5,10],.5),depth:.8})});
    creak(b,.4,.6,45,.35,r);whoosh(b,.2,.85,300,1300,.35,r,.9,'rise');
   }],
   strike:[P=>.7,(b,P,r)=>{
    whoosh(b,0,.28,1500,230,.8,r,.7,'fall');thump(b,0,150,48,.3,.95,r);snap(b,.1,.8,420,r);
    squelch(b,.12,.3,.6,320,r);D.grains(b,{rate:[300,20],kind:'noise',f:[500,2200],len:[.003,.009],a:.55,t:.12,d:.28,rng:r,env:'fall'});
   }],
   hurt:[P=>.5,(b,P,r)=>{voice(b,0,.28,[180,110],'uh',.7,r,{lp:900,rough:42,size:.7});squelch(b,0,.3,.4,500,r);D.sine(b,{f:[190,95],t:0,d:.3,a:.25,env:.1})}],
   hurtH:[P=>.8,(b,P,r)=>{growl(b,0,.6,[160,60],.85,r,{lp:1000});squelch(b,0,.5,.6,420,r);thump(b,0,100,40,.3,.6,r);D.sine(b,{f:[190,60],t:0,d:.6,a:.3,env:.2})}],
   death:[P=>2.3,(b,P,r)=>{
    hum(b,0,1.7,190,.55,{f1:48,trem:3,td:.7,env:'fall'});growl(b,.1,1.2,[110,40],.55,r,{lp:800,env:'fall'});
    D.bubbles(b,{rate:[120,10],t:.3,d:1.6,a:.6,fmin:300,fmax:1700,rng:r});thump(b,1.8,90,30,.5,.8,r);sandPuff(b,1.85,.4,.3,r);
   }]
  };
 })();
 // ----- electric eel: electric hum and crackle, a charge that climbs, zaps
 ARCH.eel={
  idle:[P=>1.4,(b,P,r)=>{hum(b,0,1.3,110,.3,{trem:7,td:.5,beat:3});crackle(b,.1,1.1,.3,r,.25);whoosh(b,.1,1,260,140,.2,r,.5)}],
  swim:[P=>.8,(b,P,r)=>{whoosh(b,0,.7,500,200,.5,r,.6);crackle(b,.1,.4,.25,r,.3)}],
  alert:[P=>.7,(b,P,r)=>{crackle(b,0,.4,.9,r,1);D.sine(b,{f:[200,900],t:0,d:.3,a:.3,env:.1});whoosh(b,.1,.5,600,200,.3,r)}],
  wind:[P=>1.2,(b,P,r)=>{hum(b,0,1.15,90,.65,{f1:980,env:'rise',trem:18,td:.4,beat:4});crackle(b,.2,.95,.55,r,.9);D.grains(b,{rate:[4,60],kind:'tick',f:[2000,6000],a:.5,t:0,d:1.1,rng:r,env:'rise'})}],
  strike:[P=>.55,(b,P,r)=>{whoosh(b,0,.25,2400,350,.8,r,.7,'fall');thump(b,0,200,70,.25,.9,r);snap(b,.08,.6,700,r);crackle(b,0,.35,.8,r,1)}],
  hurt:[P=>.4,(b,P,r)=>{crackle(b,0,.25,.9,r,1);D.osc(b,{f:[1800,900],t:0,d:.2,a:.4,env:'swell'});splash(b,0,.25,.3,r)}],
  hurtH:[P=>.7,(b,P,r)=>{crackle(b,0,.55,1,r,1.3);thump(b,0,150,50,.35,.7,r);splash(b,0,.5,.55,r);D.osc(b,{f:[2000,500],t:0,d:.4,a:.5,env:'swell'})}],
  death:[P=>1.9,(b,P,r)=>{
   crackle(b,0,1.2,.9,r,.9);for(let i=0;i<4;i++)D.sine(b,{f:[900-i*150,200],t:i*.18,d:.18,a:.2,env:.06});
   splash(b,.2,.6,.5,r);D.bubbles(b,{rate:[80,8],t:.4,d:1.3,a:.4,rng:r});thump(b,1.5,90,34,.4,.5,r);
  }]
 };
 // ----- Mourning Maw (monsterfish): deep roar, gulp suction, bone rattle
 const boneRattle=(b,t,d,a,r)=>{for(let i=0;i<9;i++)D.modal(b,{f:260+r()*900,mode:'wood',decay:.07,t:t+i*d/9*(.7+.6*r()),a:a*(.5+.5*r()),strike:.7,rng:r})};
 ARCH.maw={
  idle:[P=>2,(b,P,r)=>{growl(b,0,1.3,[48,40],.8,r,{lp:420,size:.5,rough:18});D.fnoise(b,{type:'lowpass',f:130,t:.2,d:1.6,a:.4,env:'swell',color:'brown',rng:r});boneRattle(b,1.1,.6,.18,r)}],
  swim:[P=>1.1,(b,P,r)=>{whoosh(b,0,1,260,100,.5,r,.4);thump(b,.2,52,28,.6,.5,r)}],
  alert:[P=>2,(b,P,r)=>{growl(b,0,1.7,[85,40],1,r,{lp:1100,size:.5,rough:22,drive:4});thump(b,.1,60,26,.8,.7,r);boneRattle(b,.8,.8,.25,r);whoosh(b,0,.5,1800,200,.35,r,.5,'fall')}],
  wind:[P=>1.2,(b,P,r)=>{whoosh(b,0,1.1,140,700,.8,r,.35,'rise');creak(b,.1,.9,38,.5,r);D.sine(b,{f:[34,60],t:0,d:1.15,a:.6,env:'rise'});boneRattle(b,.5,.6,.2,r)}],
  strike:[P=>1.1,(b,P,r)=>{thump(b,0,80,24,.9,1,r);snap(b,.04,.7,150,r);boneRattle(b,.04,.3,.45,r);growl(b,.1,.8,[110,50],.75,r,{lp:1200,size:.5,drive:4});whoosh(b,0,.5,1400,150,.7,r,.5,'fall')}],
  hurt:[P=>.7,(b,P,r)=>{growl(b,0,.55,[120,60],.9,r,{lp:900,size:.5});splash(b,0,.4,.4,r)}],
  hurtH:[P=>1.1,(b,P,r)=>{growl(b,0,.95,[160,45],1,r,{lp:1000,size:.5,drive:4});thump(b,0,70,26,.6,.8,r);boneRattle(b,.1,.5,.3,r);splash(b,.05,.7,.55,r)}],
  death:[P=>3.8,(b,P,r)=>{
   growl(b,0,2.8,[120,28],.9,r,{lp:800,size:.45,env:'fall'});D.sine(b,{f:[50,20],t:.5,d:3,a:.55,env:'swell'});
   D.bubbles(b,{rate:[160,12],t:.4,d:3,a:.55,fmin:250,fmax:1500,rng:r});boneRattle(b,1.2,1.8,.25,r);thump(b,3.3,60,22,.7,.9,r);sandPuff(b,3.35,.6,.35,r);
  }]
 };
 // ----- Giant kraken (and its spawn use the cephalopod set): the biggest sound in the game
 ARCH.kraken={
  idle:[P=>2.4,(b,P,r)=>{growl(b,0,1.8,[44,36],.85,r,{lp:380,size:.45,rough:14});creak(b,.3,1.5,34,.35,r);bubblesRise(b,.4,1.6,[22,6],.3,r,250,900);squelch(b,1.4,.8,.2,150,r)}],
  swim:[P=>1.3,(b,P,r)=>{whoosh(b,0,1.1,240,90,.55,r,.4);squelch(b,.2,.8,.4,160,r);thump(b,.4,48,26,.6,.5,r)}],
  alert:[P=>2.4,(b,P,r)=>{growl(b,0,2,[70,34],1,r,{lp:900,size:.45,rough:20,drive:4});thump(b,.1,52,22,1,.8,r);squelch(b,.6,1,.5,200,r);whoosh(b,0,.6,1500,120,.4,r,.4,'fall')}],
  wind:[P=>1.4,(b,P,r)=>{creak(b,0,1.3,30,.65,r);squelch(b,0,1.2,.55,160,r);D.sine(b,{f:[30,56],t:0,d:1.35,a:.7,env:'rise'});whoosh(b,.2,1.1,120,600,.6,r,.35,'rise')}],
  strike:[P=>1.6,(b,P,r)=>{
   thump(b,0,58,20,1.2,1,r);slap(b,.02,1,170,r);whoosh(b,0,.7,1200,100,.8,r,.45,'fall');
   splash(b,.05,.8,.7,r,400);sandPuff(b,.1,.8,.4,r);D.sine(b,{f:[130,38],t:0,d:.8,a:.6,env:.25});
  }],
  hurt:[P=>.9,(b,P,r)=>{growl(b,0,.7,[110,46],.9,r,{lp:800,size:.45});squelch(b,0,.5,.5,200,r);thump(b,0,70,30,.4,.5,r)}],
  hurtH:[P=>1.4,(b,P,r)=>{growl(b,0,1.2,[150,38],1,r,{lp:900,size:.45,drive:4});thump(b,0,60,22,.7,.8,r);squelch(b,0,.9,.7,180,r);splash(b,.05,.8,.5,r)}],
  death:[P=>4,(b,P,r)=>{
   growl(b,0,2.5,[100,26],1,r,{lp:700,size:.4,env:'fall',rough:16});creak(b,.5,2.8,26,.55,r);
   for(const t of [.8,1.4,2.2])slap(b,t,.8-t*.15,150-t*20,r);
   D.sine(b,{f:[44,16],t:.8,d:3,a:.6,env:'swell'});D.bubbles(b,{rate:[200,10],t:.3,d:3.4,a:.55,fmin:200,fmax:1400,rng:r});
   whoosh(b,1.6,2,500,70,.45,r,.4,'fall');thump(b,3.1,52,18,.8,1,r);sandPuff(b,3.15,.8,.4,r);
  }]
 };
 lib.ARCH=ARCH;
 // ---------------------------------------------------------------- the sets
 // [id, arch, display name, params]
 const S=(id,arch,name,P)=>{lib.sets[id]={id,arch,name,f:150,sz:1,gr:.3,range:30,style:'',tool:'',act:'',boss:false,...P}};
 // divers (roles 0-5): different tools
 S('r0','diver','Salvage diver',{f:150,sz:.9,tool:'arm',act:'ram',range:24});
 S('r1','diver','Harpoon hunter',{f:140,sz:1,tool:'harpoon',act:'bolt',range:28});
 S('r2','diver','Pressure engineer',{f:165,sz:.9,tool:'beam',act:'repair',range:24});
 S('r3','diver','Riot diver',{f:125,sz:1.15,tool:'shield',act:'bash',range:26,gr:.6});
 S('r4','diver','Mine layer',{f:155,sz:.95,tool:'mine',act:'mine',range:24});
 S('r5','diver','Sub commander',{f:105,sz:1.35,tool:'salvo',act:'fan',range:36,gr:.7});
 // orca family (6-11)
 S('r6','whale','Rogue beluga',{f:1100,sz:.8,style:'beluga',act:'echo',range:28});
 S('r7','whale','Orca hunter',{f:650,sz:1.35,style:'orca',act:'ram',range:36});
 S('r8','whale','Narwhal lancer',{f:520,sz:1.2,style:'narwhal',act:'lance',range:34});
 S('r9','whale','Pilot whale',{f:400,sz:1.4,style:'pilot',act:'call',range:38});
 S('r10','whale','Humpback sentinel',{f:130,sz:2.3,style:'humpback',act:'wave',range:58});
 S('r11','whale','Sperm whale',{f:70,sz:2.6,style:'sperm',act:'bash',range:68});
 // sharks (12-17, 35, 36)
 S('r12','shark','Reef shark',{sz:.8,style:'reef',act:'ram',range:24});
 S('r13','shark','Blue shark',{sz:.7,style:'blue',act:'lance',range:22});
 S('r14','shark','Hammerhead',{sz:1.2,style:'hammer',act:'wave',range:32});
 S('r15','shark','Tiger shark',{sz:1.25,style:'tiger',act:'pounce',range:32});
 S('r16','shark','Great white',{sz:1.9,style:'white',act:'bash',range:44});
 S('r17','shark','Goblin shark',{sz:1,style:'goblin',act:'snare',range:28});
 S('r35','shark','Great hammerhead',{sz:1.7,style:'hammer',act:'bash',range:42});
 S('r36','shark','Bull shark',{sz:1.35,style:'bull',act:'pounce',range:34});
 // cephalopods (18-23, 37-39)
 S('r18','cephalopod','Reef octopus',{f:430,sz:.9,style:'octo',act:'sweep',range:20});
 S('r19','cephalopod','Blue-ringed octopus',{f:520,sz:.55,style:'ring',act:'venom',range:16});
 S('r20','cephalopod','Cuttlefish',{f:470,sz:.8,style:'cuttle',act:'fan',range:22});
 S('r21','cephalopod','Humboldt squid',{f:380,sz:1.1,style:'squid',act:'lance',range:28});
 S('r22','cephalopod','Vampire squid',{f:350,sz:.9,style:'vampire',act:'silence',range:24});
 S('r23','cephalopod','Giant squid',{f:300,sz:2,style:'squid',act:'snare',range:44});
 S('r37','cephalopod','Giant octopus',{f:300,sz:2,style:'octo',act:'snare',range:44});
 S('r38','cephalopod','Kelp mimic octopus',{f:450,sz:1,style:'mimic',act:'sweep',range:20});
 S('r39','cephalopod','Kraken spawn',{f:420,sz:.85,style:'squid',act:'lance',range:24});
 // fish (24-29)
 S('r24','fish','Needlefish',{style:'needle',sz:.5,act:'lance',range:18});
 S('r25','fish','Piranha',{style:'piranha',sz:.4,act:'bite',range:16});
 S('r26','fish','Barracuda',{style:'barracuda',sz:.7,act:'pounce',range:22});
 S('r27','fish','Lionfish',{style:'lion',sz:.55,act:'fan',range:18});
 S('r28','fish','Electric ray',{style:'ray',sz:.9,act:'shock',range:24});
 S('r29','angler','Anglerfish',{style:'small',sz:1,act:'snare',range:30});
 // turtles (30-34)
 S('r30','turtle','Green sea turtle',{sz:.8,act:'bash',range:20});
 S('r31','turtle','Hawksbill turtle',{sz:.7,act:'bite',range:18});
 S('r32','turtle','Loggerhead turtle',{sz:1.15,act:'bash',range:24});
 S('r33','turtle','Leatherback turtle',{sz:1.6,act:'wave',range:32});
 S('r34','turtle','Ancient sea turtle',{sz:2.1,act:'bash',range:40});
 // mini bosses
 S('r40','whale','Deep sperm whale',{f:60,sz:3.2,style:'sperm',act:'bash',range:85,boss:true});
 S('r41','kraken','Giant kraken',{f:40,sz:4.2,style:'kraken',act:'sweep',range:95,boss:true});
 // guardians
 S('g100','angler','Abyssal Anglerfish',{style:'big',sz:2,act:'guardian',range:62,boss:true});
 S('g101','eel','Electric Eel',{sz:1.6,act:'guardian',range:58,boss:true});
 // campaign enemies / chapter bosses by kind
 S('kdiver','diver','Diver',{f:145,sz:1,tool:'gun',act:'bolt',range:26});
 S('kshark','shark','Shark',{sz:1.2,style:'reef',act:'ram',range:32});
 S('koctopus','cephalopod','Octopus',{f:400,sz:1.1,style:'octo',act:'sweep',range:24});
 S('korca','whale','Orca',{f:620,sz:1.5,style:'orca',act:'ram',range:38});
 S('kbarracuda','fish','Barracuda',{style:'barracuda',sz:.7,act:'pounce',range:22});
 S('kpiranha','fish','Piranha',{style:'piranha',sz:.4,act:'bite',range:16});
 S('kmonsterfish','maw','Mourning Maw',{sz:3.4,act:'bash',range:80,boss:true});
 S('kwarden','diver','Warden',{f:88,sz:1.9,tool:'shield',act:'bash',range:48,gr:.8,boss:true});
 for(let id=0;id<42;id++)lib.roleSet[id]='r'+id;
 lib.roleSet[100]='g100';lib.roleSet[101]='g101';
 for(const k of ['diver','shark','octopus','orca','barracuda','piranha','monsterfish'])lib.kindSet[k]='k'+k;
 lib.kindSet.angler='g100';lib.kindSet.eel='g101';
 // ---------------------------------------------------------------- registration of the species sets
 const PRI={idle:2,swim:2,alert:5,wind:5,strike:6,hurt:5,hurtH:6,death:7};
 const GAIN={idle:.55,swim:.5,alert:.9,wind:.8,strike:1,hurt:.85,hurtH:.95,death:1};
 const PEAK={idle:.55,swim:.5,alert:.85,wind:.8,strike:.9,hurt:.8,hurtH:.88,death:.9};
 function finish(b,peak){
  D.dc(b);D.fade(b,.003,.03);D.shape(b,{drive:1.15,type:'tanh',mix:.5});D.norm(b,1);
  // Sparse sounds (click trains, single ticks) get a loudness lift by soft clipping so they carry as far as dense ones.
  const rms=D.rms(b),want=peak*.2;
  if(rms>1e-6&&rms<want*.8){D.gain(b,Math.min(4,want/rms));for(let i=0;i<b.length;i++)b[i]=Math.tanh(b[i])}
  D.norm(b,peak);return b;
 }
 function reg(name,dur,fn,o={}){
  lib.names.push(name);lib.durs[name]=dur;
  sfxRegister(name,{dur,variants:o.variants||2,bus:o.bus||'sfx',range:o.range||40,gain:o.gain??1,priority:o.priority??5,cooldown:o.cooldown||0,
   maxVoices:o.maxVoices||3,loop:!!o.loop,stereo:false,rateJitter:o.rateJitter??.03,warm:!!o.warm,...(o.rate?{rate:o.rate}:{}),
   synth:(rng,variant,dsp)=>{let out=fn(dsp.buf(dur),rng,variant);if(variant>0&&!o.loop)out=dsp.resample(out,PV[variant%3]);return finish(out,o.peak||.85)}});
 }
 for(const set of Object.values(lib.sets)){
  const arch=ARCH[set.arch];
  for(const ev of lib.events){
   const def=arch[ev];if(!def)continue;
   const dur=clamp(def[0](set),.25,4.6),big=set.boss?1:0;
   reg('en/'+set.id+'/'+ev,dur,(b,r,v)=>{def[1](b,set,r,v);return b},{
    bus:'voice',range:ev==='idle'||ev==='swim'?set.range*.8:set.range*1.15,gain:GAIN[ev],priority:PRI[ev]+(big?(ev==='idle'||ev==='swim'?0:2):0),
    peak:PEAK[ev],maxVoices:set.boss?2:ev==='idle'||ev==='swim'?2:3,cooldown:ev==='idle'||ev==='swim'?.2:.05,rate:set.sz>=1.8?16000:0});
  }
 }
 // ---------------------------------------------------------------- attack kinds: wind-up and launch (creature-independent)
 const ATK={
  spines:{wind:[.9,(b,r)=>{D.grains(b,{rate:[12,70],kind:'tick',f:[2200,5200],len:[.002,.005],a:.9,t:0,d:.85,rng:r,env:'rise'});D.fnoise(b,{type:'highpass',f:3500,t:.3,d:.55,a:.2,env:'rise',rng:r})}],
   launch:[.5,(b,r)=>{for(let i=0;i<5;i++){D.fnoise(b,{type:'bandpass',f:[5200,2200],q:1.3,t:i*.03,d:.07,a:.7-i*.05,env:.02,rng:r});D.click(b,{t:i*.03,f:4800,len:.004,a:.25})}bubblesRise(b,.15,.3,[40,8],.2,r)}]},
  spit:{wind:[1,(b,r)=>{D.bubbles(b,{rate:[8,70],t:0,d:.95,a:.7,fmin:300,fmax:1200,rng:r,rise:1.5});growl(b,.2,.7,[90,150],.4,r,{lp:900,env:'rise'})}],
   launch:[.6,(b,r)=>{D.fnoise(b,{type:'bandpass',f:[1600,700],q:1,t:0,d:.12,a:.8,env:.04,rng:r});D.bubble(b,{f:260,tau:.03,rise:1.8,t:.02,a:.9});squelch(b,.05,.3,.4,420,r)}]},
  ink:{wind:[.95,(b,r)=>{squelch(b,0,.9,.5,300,r);D.fnoise(b,{type:'lowpass',f:[600,1400],t:.2,d:.7,a:.25,env:'rise',rng:r})}],
   launch:[.6,(b,r)=>{whoosh(b,0,.35,2200,380,.7,r,.8,'fall');D.bubble(b,{f:200,tau:.035,rise:1.6,t:.03,a:.8});squelch(b,.1,.3,.35,350,r)}]},
  mine:{wind:[.95,(b,r)=>{D.bubbles(b,{rate:[6,45],t:0,d:.9,a:.8,fmin:400,fmax:1500,rng:r,rise:.9});hum(b,.1,.8,140,.2,{f1:240,env:'rise'})}],
   launch:[.7,(b,r)=>{D.bubble(b,{f:380,tau:.02,rise:1.2,t:0,a:.9});pop(b,.02,900,.6);for(let i=0;i<4;i++)D.click(b,{t:.25+i*.12,f:2400,len:.005,a:.3})}]},
  sonic:{wind:[1.1,(b,r)=>{hum(b,0,1.05,260,.6,{f1:900,env:'rise',trem:12,td:.4});clicks(b,.3,.7,15,50,2800,.4,r)}],
   launch:[.8,(b,r)=>{D.sine(b,{f:[820,85],t:0,d:.7,a:.8,env:.2});D.fnoise(b,{type:'bandpass',f:[2600,300],q:.9,t:0,d:.5,a:.65,env:.14,rng:r});D.modal(b,{f:540,mode:'bell',decay:.5,t:.02,a:.35,strike:.4,rng:r})}]},
  spin:{wind:[.75,(b,r)=>{creak(b,0,.5,70,.35,r);whoosh(b,.15,.6,300,1300,.5,r,.7,'rise')}],
   launch:[.75,(b,r)=>{lay(b,0,.7,.9,x=>{D.fnoise(x,{type:'bandpass',f:[700,1700],q:.9,env:'swell',rng:r});D.tremolo(x,{rate:22,depth:.7})});thump(b,0,110,48,.3,.5,r)}]},
  tail:{wind:[.8,(b,r)=>{whoosh(b,0,.75,160,520,.55,r,.5,'rise');D.sine(b,{f:[50,80],t:0,d:.75,a:.35,env:'rise'})}],
   launch:[.6,(b,r)=>{whoosh(b,0,.4,1300,150,.9,r,.35,'fall');slap(b,.18,.7,200,r);thump(b,.17,90,38,.4,.7,r)}]},
  combo:{wind:[.6,(b,r)=>{D.grains(b,{rate:[22,40],kind:'tick',f:[1400,2800],a:.7,t:0,d:.55,rng:r,env:'rise'});whoosh(b,.1,.4,500,1500,.25,r,1,'rise')}],
   launch:[.45,(b,r)=>{snap(b,0,.85,1100,r);snap(b,.14,.8,1250,r);whoosh(b,0,.3,3000,500,.4,r,1,'fall')}]},
  ambush:{wind:[.95,(b,r)=>{D.grains(b,{rate:[40,200],kind:'noise',f:[400,1600],len:[.004,.012],a:.7,t:0,d:.9,rng:r,env:'rise'});D.sine(b,{f:[38,64],t:0,d:.9,a:.5,env:'rise'})}],
   launch:[.6,(b,r)=>{sandPuff(b,0,.45,.8,r);whoosh(b,0,.3,1800,300,.7,r,.7,'fall');snap(b,.07,.7,800,r)}]},
  click:{wind:[1.35,(b,r)=>{clicks(b,0,1.2,[3][0],70,1800,.9,r,.007);creak(b,.8,.5,45,.3,r);hum(b,.3,.95,46,.5,{f1:70,env:'rise'})}],
   launch:[1.2,(b,r)=>{thump(b,0,70,22,1,1,r);D.sine(b,{f:[900,70],t:0,d:.9,a:.65,env:.25});D.fnoise(b,{type:'bandpass',f:[3200,260],q:.8,t:0,d:.7,a:.6,env:.18,rng:r});D.modal(b,{f:480,mode:'bell',decay:.9,t:.03,a:.3,strike:.4,rng:r})}]},
  slam:{wind:[1.3,(b,r)=>{creak(b,0,1.2,32,.6,r);squelch(b,0,1.2,.5,170,r);D.sine(b,{f:[30,52],t:0,d:1.25,a:.65,env:'rise'});whoosh(b,.3,.9,120,500,.5,r,.35,'rise')}],
   launch:[1.5,(b,r)=>{thump(b,0,56,19,1.2,1,r);slap(b,.01,1,160,r);whoosh(b,0,.5,1000,100,.7,r,.4,'fall');splash(b,.04,.7,.6,r,400);sandPuff(b,.08,.7,.4,r)}]},
  squeeze:{wind:[1.1,(b,r)=>{squelch(b,0,1,.6,180,r);whoosh(b,.1,.9,150,700,.45,r,.45,'rise');creak(b,.3,.7,36,.4,r)}],
   launch:[1.1,(b,r)=>{slap(b,0,.7,200,r);creak(b,.1,.95,55,.75,r);D.sine(b,{f:[60,38],t:.1,d:.9,a:.4,env:'swell'});squelch(b,.1,.8,.5,170,r)}]},
  inkstorm:{wind:[1.25,(b,r)=>{squelch(b,0,.5,.5,250,r);squelch(b,.5,.5,.5,300,r);D.fnoise(b,{type:'lowpass',f:[400,1600],t:.3,d:.9,a:.3,env:'rise',rng:r})}],
   launch:[1.4,(b,r)=>{whoosh(b,0,1.3,2000,250,.8,r,.6,'swell');D.fnoise(b,{type:'lowpass',f:[900,200],t:0,d:1.3,a:.55,env:'swell',color:'brown',rng:r});D.bubble(b,{f:180,tau:.04,rise:1.5,t:.05,a:.7})}]},
  summon:{wind:[1.55,(b,r)=>{voice(b,0,1.4,[70,210],'o',.8,r,{lp:1100,size:.6,env:'rise'});bubblesRise(b,.2,1.2,[6,60],.5,r);D.sine(b,{f:[40,90],t:0,d:1.4,a:.45,env:'rise'})}],
   launch:[.9,(b,r)=>{for(let i=0;i<4;i++)pop(b,i*.1,420+i*140,.7);hum(b,0,.8,110,.4,{env:'fall'});squelch(b,.05,.5,.4,350,r)}]},
  dive:{wind:[1.5,(b,r)=>{D.sine(b,{f:[44,95],t:0,d:1.45,a:.7,env:'rise'});D.fnoise(b,{type:'lowpass',f:[120,700],t:0,d:1.45,a:.55,env:'rise',color:'brown',rng:r});clicks(b,.4,1,6,24,1500,.4,r,.007)}],
   launch:[1,(b,r)=>{whoosh(b,0,.8,1700,160,.9,r,.4,'fall');thump(b,.05,80,28,.8,.8,r);D.sine(b,{f:[200,50],t:0,d:.6,a:.5,env:.18})}]}
 };
 for(const [id,a] of Object.entries(ATK)){
  lib.atk[id]=a;
  for(const [kind,[dur,fn]] of [['wind',a.wind],['launch',a.launch]])
   reg('en/atk/'+id+'/'+kind,dur,(b,r)=>{fn(b,r);return b},{range:kind==='wind'?36:44,priority:kind==='wind'?5:6,gain:kind==='wind'?.85:1,peak:kind==='wind'?.8:.9,maxVoices:3,cooldown:.04});
 }
 // ---------------------------------------------------------------- specials (shared): elite aura, boss presence, states
 const X={
  aura:{dur:2.6,loop:true,bus:'amb',range:38,priority:3,gain:.5,peak:.5,fn:(b,r)=>{
   D.sine(b,{f:96,a:.6,env:'flat'});D.sine(b,{f:96*1.5+.7,a:.3,env:'flat'});D.sine(b,{f:96*2.005,a:.28,env:'flat'});D.sine(b,{f:96*3.01,a:.12,env:'flat'});D.sine(b,{f:96*4.2,a:.05,env:'flat'});
   D.tremolo(b,{rate:.8,depth:.35});D.fnoise(b,{type:'bandpass',f:620,q:4,a:.05,env:'flat',rng:r});
  }},
  presence:{dur:3.2,loop:true,bus:'amb',range:62,priority:4,gain:.8,peak:.6,fn:(b,r)=>{
   D.fnoise(b,{type:'lowpass',f:90,a:.8,env:'flat',color:'brown',rng:r});D.sine(b,{f:38,a:.7,env:'flat'});D.sine(b,{f:39.3,a:.5,env:'flat'});D.sine(b,{f:57,a:.18,env:'flat'});D.tremolo(b,{rate:.55,depth:.45});
  }},
  eliteSting:{dur:1.2,range:55,priority:6,gain:.9,peak:.8,fn:(b,r)=>{
   hum(b,0,1.1,120,.6,{f1:240,env:'swell',beat:5});D.modal(b,{f:360,mode:'bell',decay:.9,t:.15,a:.4,strike:.5,rng:r});thump(b,0,90,38,.5,.6,r);whoosh(b,0,.9,200,1400,.3,r,.8,'rise');
  }},
  frozen:{dur:.8,range:30,priority:5,gain:.8,peak:.7,fn:(b,r)=>{
   D.modal(b,{f:2600,mode:'glass',decay:.35,t:0,a:.5,strike:.5,rng:r});D.fnoise(b,{type:'highpass',f:5000,t:0,d:.3,a:.4,env:.1,rng:r});
   voice(b,.1,.55,[190,160],'uh',.35,r,{lp:420,size:.7,breath:.3,rough:12});creak(b,.2,.5,110,.25,r);
  }},
  stunned:{dur:.9,range:30,priority:5,gain:.8,peak:.7,fn:(b,r)=>{
   D.osc(b,{f:[900,220],t:0,d:.8,a:.45,env:'swell',vib:{rate:9,depth:2.5,delay:.02}});D.bubbles(b,{rate:[40,8],t:.1,d:.7,a:.4,rng:r});thump(b,0,110,48,.2,.4,r);
  }},
  blinded:{dur:.8,range:30,priority:5,gain:.8,peak:.7,fn:(b,r)=>{
   D.osc(b,{f:[1500,700],t:0,d:.7,a:.4,env:'swell',vib:{rate:14,depth:3,delay:.01}});D.fnoise(b,{type:'highpass',f:3000,t:0,d:.5,a:.25,env:'swell',rng:r});D.bubbles(b,{rate:[35,10],t:.1,d:.6,a:.3,rng:r});
  }},
  reveal:{dur:.9,range:28,priority:5,gain:.8,peak:.7,fn:(b,r)=>{
   D.fnoise(b,{type:'bandpass',f:[500,2800],q:1.2,t:0,d:.5,a:.5,env:'swell',rng:r});chitter(b,.1,.5,45,.3,r,1500);squelch(b,.15,.5,.4,500,r);
  }},
  retreat:{dur:1.5,range:40,priority:6,gain:.85,peak:.8,fn:(b,r)=>{
   voice(b,0,.7,[320,120],'a',.55,r,{lp:1100,size:.8,rough:30});bubblesRise(b,.2,1.1,[90,15],.5,r);
   for(let i=0;i<3;i++)D.sine(b,{f:520*(1+i*.25),t:.55+i*.16,d:.5,a:.18,env:.18});
  }},
  phase:{dur:3,range:100,priority:9,gain:1,peak:.9,fn:(b,r)=>{
   growl(b,0,2.4,[60,32],1,r,{lp:1000,size:.4,rough:16,drive:5,env:'fall'});thump(b,0,48,16,1.4,1,r);creak(b,.2,2.3,28,.5,r);squelch(b,.3,1.8,.5,170,r);
   whoosh(b,.1,1.8,1800,100,.5,r,.4,'swell');D.sine(b,{f:[30,50],t:0,d:2.6,a:.55,env:'swell'});
  }},
  enrage:{dur:1.4,range:60,priority:7,gain:1,peak:.9,fn:(b,r)=>{
   growl(b,0,1.2,[80,50],1,r,{lp:1300,size:.5,rough:30,drive:5});thump(b,0,70,26,.8,.8,r);whoosh(b,0,.8,1500,200,.4,r,.5,'fall');
  }},
  frenzy:{dur:1,range:40,priority:6,gain:.9,peak:.85,fn:(b,r)=>{
   growl(b,0,.85,[60,100],.9,r,{lp:900,rough:42,drive:4});clicks(b,.2,.6,16,40,1400,.3,r);whoosh(b,.1,.6,300,1300,.4,r,.8,'rise');
  }},
  grab:{dur:1.2,loop:true,bus:'sfx',range:45,priority:7,gain:.9,peak:.8,fn:(b,r)=>{
   creak(b,0,1.2,48,.9,r);D.sine(b,{f:70,a:.3,env:'flat'});D.sine(b,{f:70.8,a:.25,env:'flat'});squelch(b,0,1.2,.3,160,r);
  }},
  shellSpin:{dur:.8,range:28,priority:6,gain:.85,peak:.8,fn:(b,r)=>{
   lay(b,0,.75,.9,x=>{D.fnoise(x,{type:'bandpass',f:[500,1400],q:1.1,env:'swell',rng:r});D.tremolo(x,{rate:19,depth:.7})});
   D.modal(b,{f:190,mode:'shell',decay:.25,t:0,a:.5,strike:.8,rng:r});
  }},
  guard:{dur:.7,range:28,priority:5,gain:.8,peak:.7,fn:(b,r)=>{D.modal(b,{f:330,mode:'plate',decay:.4,t:0,a:.6,strike:.8,rng:r});hum(b,.05,.6,130,.3,{env:'swell'})}},
  bubbleRelease:{dur:1,range:30,priority:4,gain:.8,peak:.6,fn:(b,r)=>{D.bubbles(b,{rate:[120,15],t:0,d:.95,a:.8,fmin:300,fmax:2200,rng:r})}},
  sink:{dur:1,range:28,priority:4,gain:.8,peak:.7,fn:(b,r)=>{thump(b,.03,80,32,.4,.8,r);sandPuff(b,.05,.7,.4,r);D.bubbles(b,{rate:[40,6],t:.15,d:.7,a:.3,rng:r})}}
 };
 for(const [id,x] of Object.entries(X)){
  lib.special[id]=x;
  reg('en/x/'+id,x.dur,(b,r)=>{x.fn(b,r);return b},{bus:x.bus||'sfx',range:x.range,priority:x.priority,gain:x.gain,peak:x.peak,loop:x.loop,maxVoices:x.loop?2:3,cooldown:x.loop?0:.05});
 }
 // ---------------------------------------------------------------- whaling ships (override the nine foleys vessels.js added)
 const SHIP={
  engineRumble:{dur:.5,range:110,priority:3,gain:.7,peak:.7,fn:(b,r)=>{
   for(const [t,a] of [[0,1],[.24,.75]]){D.sine(b,{f:[62,40],t,d:.2,a,env:.07});D.fnoise(b,{type:'lowpass',f:[400,120],t,d:.16,a:a*.5,env:.05,color:'brown',rng:r});D.fnoise(b,{type:'bandpass',f:[300,200],q:2,t:t+.02,d:.12,a:a*.2,env:.04,rng:r})}
   D.sine(b,{f:31,a:.25,env:'flat'});
  }},
  harpoonShot:{dur:.9,range:150,priority:6,gain:1,peak:.9,fn:(b,r)=>{
   thump(b,0,110,32,.35,1,r);D.fnoise(b,{type:'highpass',f:1800,t:0,d:.18,a:.8,env:.05,rng:r});whoosh(b,.04,.5,4200,700,.5,r,.9,'fall');
   D.modal(b,{f:160,mode:'metal',decay:.4,t:.02,a:.35,strike:.8,rng:r});bubblesRise(b,.2,.5,[50,8],.25,r);
  }},
  harpoonHit:{dur:.8,range:150,priority:7,gain:1,peak:.9,fn:(b,r)=>{
   thump(b,0,95,34,.4,1,r);slap(b,.01,.7,260,r);D.modal(b,{f:800,mode:'metal',decay:.2,t:.01,a:.4,strike:.9,rng:r});growl(b,.08,.5,[200,90],.35,r,{lp:700});splash(b,.03,.4,.4,r);
  }},
  ropeTaut:{dur:.9,range:100,priority:4,gain:.7,peak:.7,fn:(b,r)=>{
   D.pluck(b,{f:92,decay:.9985,bright:.55,t:0,d:.8,a:.6,rng:r});creak(b,.05,.7,70,.45,r);D.fnoise(b,{type:'bandpass',f:[1900,900],q:1.5,t:0,d:.5,a:.15,env:'fall',rng:r});
  }},
  chargeTick:{dur:.3,range:80,priority:4,gain:.7,peak:.7,fn:(b,r)=>{
   D.click(b,{t:0,f:1700,len:.012,a:.8});D.modal(b,{f:980,mode:'metal',decay:.1,t:.01,a:.4,strike:.8,rng:r});D.click(b,{t:.13,f:1300,len:.012,a:.5});
  }},
  depthCharge:{dur:2.4,range:260,priority:9,gain:1,peak:.9,fn:(b,r)=>{
   thump(b,0,66,20,1.3,1,r);D.fnoise(b,{type:'bandpass',f:[1800,160],q:.7,t:0,d:1.1,a:.9,env:.25,rng:r});
   D.sine(b,{f:[40,18],t:.05,d:1.8,a:.55,env:'swell'});D.modal(b,{f:92,mode:'bowl',decay:1.4,t:.03,a:.35,strike:.4,rng:r});
   splash(b,.2,.8,.5,r,300);D.bubbles(b,{rate:[160,10],t:.3,d:1.8,a:.5,fmin:200,fmax:1400,rng:r});
   for(let i=0;i<6;i++)D.modal(b,{f:200+r()*600,mode:'wood',decay:.1,t:.5+i*.18*(.5+r()),a:.12,strike:.7,rng:r});
  }},
  depthChargeDrop:{dur:1.1,range:90,priority:5,gain:.8,peak:.75,fn:(b,r)=>{
   thump(b,0,130,60,.18,.5,r);splash(b,.02,.35,.7,r,500);D.bubbles(b,{rate:[90,10],t:.2,d:.8,a:.5,fmin:350,fmax:1500,rng:r});D.sine(b,{f:[500,300],t:.35,d:.7,a:.1,env:'fall'});
  }},
  hullCrack:{dur:.7,range:110,priority:6,gain:.9,peak:.85,fn:(b,r)=>{
   D.fnoise(b,{type:'bandpass',f:[3600,700],q:1,t:0,d:.08,a:.9,env:.02,rng:r});
   for(let i=0;i<4;i++)D.modal(b,{f:260+i*180,mode:'wood',decay:.14,t:.01+i*.035,a:.55,strike:.9,rng:r});
   thump(b,0,120,48,.25,.6,r);creak(b,.15,.45,80,.3,r);
  }},
  shipHorn:{dur:1.8,range:170,priority:7,gain:1,peak:.85,fn:(b,r)=>{
   lay(b,0,1.7,1,x=>{
    for(const [f,a] of [[98,1],[147.1,.7],[196.4,.35],[245,.2],[295,.1]])D.saw(x,{f,a:a*.4,env:[[0,0],[.1,1],[1.4,.9],[1.7,0]]});
    D.shape(x,{drive:1.6,mix:.5});D.filter(x,{type:'lowpass',f:900,q:.9});
   });
   D.fnoise(b,{type:'bandpass',f:200,q:2,t:0,d:1.6,a:.06,env:'swell',rng:r});
  }},
  sinkGroan:{dur:3,range:260,priority:8,gain:1,peak:.9,fn:(b,r)=>{
   creak(b,0,2.8,32,.8,r);voice(b,0,2.6,[96,34],'o',.55,r,{lp:500,size:.5,rough:10});
   D.sine(b,{f:[58,24],t:.2,d:2.6,a:.5,env:'swell'});D.bubbles(b,{rate:[60,160],t:.3,d:2.4,a:.6,fmin:250,fmax:1500,rng:r});
   for(const t of [.6,1.3,2.0])D.modal(b,{f:240+r()*300,mode:'metal',decay:.4,t,a:.25,strike:.8,rng:r});
   splash(b,1.6,1,.4,r,300);
  }},
  shipSearch:{dur:2.4,loop:true,bus:'amb',range:60,priority:3,gain:.45,peak:.45,fn:(b,r)=>{
   D.sine(b,{f:120,a:.6,env:'flat'});D.sine(b,{f:240.6,a:.3,env:'flat'});D.sine(b,{f:360,a:.1,env:'flat'});D.tremolo(b,{rate:1.25,depth:.3});D.fnoise(b,{type:'bandpass',f:1900,q:6,a:.03,env:'flat',rng:r});
  }},
  hullCreak:{dur:1.6,range:90,priority:4,gain:.75,peak:.7,fn:(b,r)=>{creak(b,0,1.5,38,.7,r);D.modal(b,{f:190,mode:'metal',decay:.6,t:.5,a:.2,strike:.7,rng:r})}}
 };
 for(const [name,x] of Object.entries(SHIP)){lib.misc.push(name);reg(name,x.dur,(b,r)=>{x.fn(b,r);return b},{bus:x.bus||'sfx',range:x.range,priority:x.priority,gain:x.gain,peak:x.peak,loop:x.loop,maxVoices:x.loop?2:3,cooldown:0})}
 // ---------------------------------------------------------------- jellyfish, poison fish, schools
 const MISC={
  jellyPulse:{dur:.45,range:22,priority:2,gain:.5,peak:.5,fn:(b,r)=>{D.sine(b,{f:[560,380],t:0,d:.35,a:.7,env:'swell'});D.sine(b,{f:[1120,760],t:0,d:.3,a:.15,env:'swell'});D.bubble(b,{f:900,t:.18,tau:.01,rise:.5,a:.2})}},
  jellyHum:{dur:2,loop:true,bus:'amb',range:20,priority:2,gain:.4,peak:.4,fn:(b,r)=>{
   D.sine(b,{f:150,a:.5,env:'flat'});D.sine(b,{f:300.7,a:.2,env:'flat'});D.tremolo(b,{rate:2,depth:.7});D.grains(b,{rate:6,kind:'crackle',f:[3000,6500],a:.12,rng:r,env:'flat'});D.fnoise(b,{type:'bandpass',f:700,q:3,a:.03,env:'flat',rng:r});
  }},
  jellyWarn:{dur:1.2,loop:true,bus:'sfx',range:18,priority:4,gain:.6,peak:.6,fn:(b,r)=>{
   D.sine(b,{f:660,a:.5,env:'flat'});D.sine(b,{f:662.5,a:.4,env:'flat'});D.tremolo(b,{rate:5,depth:.9});D.grains(b,{rate:16,kind:'crackle',f:[3500,7000],a:.2,rng:r,env:'flat'});
  }},
  zap:{dur:.6,range:40,priority:6,gain:.9,peak:.85,fn:(b,r)=>{
   crackle(b,0,.5,.95,r,1.1);D.sine(b,{f:[2400,300],t:0,d:.35,a:.4,env:.1});thump(b,0,180,70,.2,.5,r);D.fnoise(b,{type:'bandpass',f:[5200,1500],q:1,t:0,d:.2,a:.4,env:.06,rng:r});
  }},
  pufferInflate:{dur:.7,range:22,priority:4,gain:.7,peak:.7,fn:(b,r)=>{
   D.osc(b,{f:[500,1900],t:0,d:.4,a:.55,env:'swell',vib:{rate:18,depth:1.5,delay:.01}});D.bubbles(b,{rate:[20,70],t:0,d:.4,a:.4,fmin:500,fmax:1800,rng:r});
   for(let i=0;i<3;i++)D.click(b,{t:.42+i*.07,f:3200,len:.005,a:.45});
  }},
  puff:{dur:.8,range:30,priority:4,gain:.75,peak:.7,fn:(b,r)=>{D.fnoise(b,{type:'bandpass',f:[900,2200],q:.9,t:0,d:.55,a:.5,env:'swell',rng:r});D.bubbles(b,{rate:[80,10],t:.05,d:.6,a:.5,fmin:450,fmax:1700,rng:r})}},
  sting:{dur:.45,range:30,priority:5,gain:.85,peak:.8,fn:(b,r)=>{
   D.fnoise(b,{type:'highpass',f:2800,t:0,d:.06,a:.8,env:.018,rng:r});D.click(b,{t:.005,f:4200,len:.005,a:.5});D.bubble(b,{f:800,tau:.012,rise:.8,t:.05,a:.35});thump(b,.02,200,90,.12,.35,r);
  }},
  lionFlick:{dur:.4,range:24,priority:4,gain:.75,peak:.75,fn:(b,r)=>{for(let i=0;i<3;i++){D.fnoise(b,{type:'highpass',f:3200,t:i*.05,d:.05,a:.6,env:.014,rng:r});D.click(b,{t:i*.05,f:4800,len:.004,a:.3})}}},
  stoneThud:{dur:.5,range:24,priority:5,gain:.85,peak:.8,fn:(b,r)=>{thump(b,0,100,42,.28,.9,r);D.modal(b,{f:420,mode:'wood',decay:.1,t:.01,a:.4,strike:.9,rng:r});D.click(b,{t:.05,f:3000,len:.005,a:.3})}},
  schoolSwish:{dur:3,loop:true,bus:'amb',range:42,priority:2,gain:.4,peak:.4,fn:(b,r)=>{
   D.fnoise(b,{type:'bandpass',f:1700,q:.6,a:.4,env:'flat',rng:r,color:'pink'});D.tremolo(b,{rate:7.3,depth:.4});
   D.grains(b,{rate:55,kind:'noise',f:[1400,3800],len:[.006,.02],a:.18,rng:r,env:'flat'});D.fnoise(b,{type:'lowpass',f:260,a:.25,env:'flat',color:'brown',rng:r});
  }},
  swordSwish:{dur:3,loop:true,bus:'amb',range:36,priority:2,gain:.4,peak:.4,fn:(b,r)=>{
   D.fnoise(b,{type:'bandpass',f:1100,q:.7,a:.35,env:'flat',rng:r,color:'pink'});D.tremolo(b,{rate:3.1,depth:.5});D.grains(b,{rate:18,kind:'noise',f:[1000,2800],len:[.01,.03],a:.2,rng:r,env:'flat'});D.fnoise(b,{type:'lowpass',f:200,a:.3,env:'flat',color:'brown',rng:r});
  }}
 };
 for(const [name,x] of Object.entries(MISC)){lib.misc.push(name);reg(name,x.dur,(b,r)=>{x.fn(b,r);return b},{bus:x.bus||'sfx',range:x.range,priority:x.priority,gain:x.gain,peak:x.peak,loop:x.loop,maxVoices:x.loop?3:3,cooldown:0})}
 // Guardian moves already play named foleys from guardians.js: map them onto the new sets (aliases, same synth).
 const alias=(name,set,ev,o={})=>{const def=ARCH[lib.sets[set].arch][ev],P=lib.sets[set];lib.misc.push(name);reg(name,clamp(def[0](P),.25,4.6),(b,r,v)=>{def[1](b,P,r,v);return b},{bus:'voice',range:60,priority:o.priority??7,gain:o.gain??1,peak:o.peak??.9,maxVoices:2})};
 alias('anglerWind','g100','wind');alias('anglerStrike','g100','strike');alias('eelWind','g101','wind');alias('eelStrike','g101','strike');
 reg('eelZap',.9,(b,r)=>{
  crackle(b,0,.8,1,r,1.4);thump(b,0,150,48,.5,.95,r);D.sine(b,{f:[3000,200],t:0,d:.6,a:.4,env:.15});whoosh(b,0,.7,5200,500,.7,r,.8,'fall');
  for(let i=0;i<5;i++)D.fnoise(b,{type:'highpass',f:3000,t:.05+i*.09,d:.06,a:.5,env:.02,rng:r});return b;
 },{range:70,priority:8,gain:1,peak:.9,maxVoices:2});
 reg('darkPulse',1.4,(b,r)=>{
  D.sine(b,{f:[74,26],t:0,d:1.3,a:1,env:.5});D.fnoise(b,{type:'lowpass',f:[400,60],t:0,d:1.2,a:.5,env:.4,color:'brown',rng:r});
  hum(b,.1,1.2,190,.18,{f1:60,env:'fall',beat:6});D.modal(b,{f:55,mode:'bowl',decay:1.1,t:.02,a:.3,strike:.3,rng:r});return b;
 },{range:70,priority:8,gain:1,peak:.9,maxVoices:2});
 lib.misc.push('eelZap','darkPulse');
 return lib;
})();
// =============================================================================
//  RUNTIME: triggers from enemy state
// =============================================================================
const enRun={states:new WeakMap(),uid:0,next:0,lastTime:0,idleUntil:[],nextIdleStart:0,lastDuck:-9,lastNear:-9,
 jelly:new Map(),puff:new Map(),stone:new Map(),lion:new Map(),shipCreak:new Map(),
 stats:{idle:0,alert:0,wind:0,strike:0,hurt:0,death:0,duck:0,loops:0,special:0}};
// sfx-combat.js already plays the projectile side of these launches (csFoe); ours is the quieter creature side.
const enCombatLaunch={spines:1,spit:1,ink:1,mine:1,sonic:1,tail:1};
const enPri={idle:2,swim:2,alert:5,wind:5,strike:6,hurt:5,hurtH:6,death:7};
const enNow=()=>typeof time==='number'?time:0;
const enOk=()=>typeof sfx==='function'&&typeof sfxHas==='function'&&enemySfxLib.names.length>0;
const enBig=e=>!!(e&&(e.boss||e.guardian||e.mini||typeof enemies!=='undefined'&&e===enemies[3]||e.role&&(e.role.bio==='kraken'||e.role.bio==='sperm')));
const enElite=e=>!!(e&&(e.elite2||e.elite===true&&e.kind==='barracuda'));
// The sound set of an enemy: role id first, then guardians, then the campaign enemy kind.
function enemySfxSet(e){
 if(!e)return null;
 const lib=enemySfxLib;
 if(e.guardian)return lib.sets[lib.roleSet[e.role&&e.role.id]||'g'+(e.guardian==='lumen'?100:101)]||null;
 if(typeof enemies!=='undefined'&&e===enemies[3]&&!e.role)return lib.sets.kwarden;
 if(e.role&&lib.roleSet[e.role.id]!==undefined)return lib.sets[lib.roleSet[e.role.id]];
 return lib.sets[lib.kindSet[e.kind]]||null;
}
function enState(e){
 let s=enRun.states.get(e);
 if(!s){
  s={id:++enRun.uid,det:(((enRun.uid*37)%11)-5)*.011,last:{},aware:null,camo:null,frozen:false,stun:false,blind:false,heal:false,frenzy:false,spin:false,guard:false,
   phase:null,nextIdle:enNow()+.5+(enRun.uid*.37)%3,lastIdle:-99,lastAlert:-99,noticed:false,slam:0};
  enRun.states.set(e,s);
 }
 return s;
}
function enRate(e,set,st){
 const rank=Number.isFinite(e.rank)?e.rank:1,id=e.role?e.role.id:0;
 let r=1+st.det+((id%7)-3)*.01-Math.min(.16,rank*.0045);
 if(enBig(e))r*=.95;if(enElite(e))r*=.96;
 return clamp2(r,.6,1.4);
}
function clamp2(v,a,b){return v<a?a:v>b?b:v}
function enDuck(amb,music,seconds){
 if(typeof sfxDuck!=='function')return;
 const t=enNow();if(t-enRun.lastDuck<.35)return;
 enRun.lastDuck=t;enRun.stats.duck++;
 sfxDuck('amb',amb,seconds);if(music>0)sfxDuck('music',music,seconds);
}
// Play one event of the enemy's own set. o: {vol,rate,delay,rangeMul,pos}. Returns the handle, or null when there is no such sound.
function enPlay(e,ev,o={}){
 if(!enOk())return null;
 const set=enemySfxSet(e);if(!set)return null;
 const name='en/'+set.id+'/'+ev;
 if(!sfxHas(name))return null;
 const st=enState(e),t=enNow(),gap=ev==='idle'||ev==='swim'?.3:.06;
 if(t-(st.last[ev]??-9)<gap)return null;
 st.last[ev]=t;
 const big=enBig(e),elite=enElite(e),rank=Number.isFinite(e.rank)?e.rank:1;
 const vol=(o.vol??1)*(1+Math.min(.3,rank*.008))*(big?1.15:1);
 const h=sfx(name,o.pos||e,{vol,rate:enRate(e,set,st)*(o.rate||1),range:set.range*(big?1.2:1)*(o.rangeMul||1),priority:Math.min(10,enPri[ev]+(big?2:0)+(elite?1:0)),delay:o.delay||0,follow:!o.pos});
 if(enRun.stats[ev==='hurtH'?'hurt':ev==='swim'?'idle':ev]!==undefined)enRun.stats[ev==='hurtH'?'hurt':ev==='swim'?'idle':ev]++;
 return h||{};
}
function enSpecial(e,id,o={}){
 if(!enOk())return null;
 const name='en/x/'+id;if(!sfxHas(name))return null;
 const st=enState(e),t=enNow();
 if(t-(st.last['x'+id]??-9)<(o.gap??.5))return null;
 st.last['x'+id]=t;enRun.stats.special++;
 const set=enemySfxSet(e),big=enBig(e);
 return sfx(name,o.pos||e,{vol:(o.vol??1)*(big?1.1:1),rate:(set?enRate(e,set,st):1)*(o.rate||1),range:(o.range||(set?set.range*1.1:40)),priority:Math.min(10,(o.priority??6)+(big?1:0)),delay:o.delay||0,follow:!o.pos})||{};
}
// Wind-up / strike from the enemy brains (audio.js enemySound routes here). Returns true when the new sounds took over.
function enemySfx(e,ev){
 if(!enOk()||!e)return false;
 const set=enemySfxSet(e);if(!set)return false;
 const a=e.atk,big=enBig(e),t=enNow(),st=enState(e);
 let played=false;
 if(a&&a.id&&sfxHas('en/atk/'+a.id+'/'+(ev==='wind'?'wind':'launch'))){
  // second moves have their own tell and launch; the creature itself adds a quieter voice at the start
  const name='en/atk/'+a.id+'/'+(ev==='wind'?'wind':'launch');
  if(t-(st.last[name]??-9)>.05){
   st.last[name]=t;
   sfx(name,e,{vol:(big?1.15:1)*(.85+Math.min(.3,(set.sz||1)*.1))*(ev==='strike'&&enCombatLaunch[a.id]?.55:1),rate:clamp2((1.18-.12*Math.sqrt(set.sz||1))*(1+st.det),.55,1.5),range:(set.range+14)*(big?1.2:1),priority:Math.min(10,(ev==='wind'?5:6)+(big?2:0)),follow:true});
   enRun.stats[ev]++;played=true;
  }
  if(ev==='wind')enPlay(e,'alert',{vol:.45});
 }else played=!!enPlay(e,ev,{vol:ev==='strike'?1:.95});
 if(played&&big)enBossDuck(e,a,ev);
 return played;
}
function enBossDuck(e,a,ev){
 const kraken=e.role&&e.role.bio==='kraken';
 if(ev==='strike'){
  if(kraken&&a&&(a.id==='slam'||a.id==='squeeze'||a.id==='inkstorm'))enDuck(.5,.2,.8);
  else enDuck(.3,.1,.5);
 }else if(kraken)enDuck(.25,0,.6);
}
function enemyHurtSfx(e,damage,amount){
 if(!enOk()||!e||!e.hp)return false;
 const ratio=(damage||1)/Math.max(1,e.maxHp||5),heavy=amount>=3||ratio>=.2;
 return !!enPlay(e,heavy?'hurtH':'hurt',{vol:.7+.3*Math.min(1,ratio*4)});
}
function enemyDeathSfx(e){
 if(!enOk()||!e)return false;
 const set=enemySfxSet(e);if(!set)return false;
 const big=enBig(e),floor=typeof bottomAt==='function'?bottomAt(e.x,e.z)+.6:e.y;
 const h=enPlay(e,'death',{vol:big?1.1:1});
 enSpecial(e,'bubbleRelease',{delay:.2,vol:.8,range:set.range*.8,priority:4});
 enSpecial(e,'sink',{delay:Math.min(1.8,.9+(set.sz||1)*.25),pos:{x:e.x,y:floor,z:e.z},range:set.range*.9,priority:5,vol:.6+.15*Math.min(3,set.sz||1)});
 if(big)enDuck(e.role&&e.role.bio==='kraken'?.5:.4,.3,e.role&&e.role.bio==='kraken'?1.3:.9);
 return !!h;
}
// The proximity warning of audio.js: every enemy with a sound set can announce itself, not only eight kinds.
function enemyCanWarn(e){
 if(!enOk()||!e||e.peaceful||e.sleep>0||e.sentinel||e.mode==='hide'||e.docile&&!e.provoked||e.camo&&enNow()>=(e.camoSeen||0))return false;
 const set=enemySfxSet(e);
 return !!set&&sfxHas('en/'+set.id+'/alert');
}
function enemyWarn(e,blocked,dist){
 if(!enemyCanWarn(e))return false;
 const st=enState(e),set=enemySfxSet(e);
 st.lastAlert=enNow();
 const name='en/'+set.id+'/alert';
 st.last.alert=enNow();
 sfx(name,e,{vol:.5*(1+Math.min(.3,(Number.isFinite(e.rank)?e.rank:1)*.008)),rate:enRate(e,set,st)*1.03,range:set.range*(enBig(e)?1.2:1),occlude:blocked?'force':true,priority:5,follow:true});
 enRun.stats.alert++;
 return true;
}
// For the hazard and ship hooks: play a registered one-shot, or return false so the caller keeps its old foley.
function enemySfxEv(name,pos,opts){
 if(!enOk()||!sfxHas(name))return false;
 sfx(name,pos,opts||{});return true;
}
function enemyHasSfx(id){return typeof sfxHas==='function'&&sfxHas('en/atk/'+id+'/launch')}
// ---------------------------------------------------------------- the per-tick state watcher
function enIdleBudget(now){
 const q=enRun.idleUntil;for(let i=q.length-1;i>=0;i--)if(q[i]<=now)q.splice(i,1);
 return q.length;
}
function sfxEnemiesTick(){
 if(!enOk()||typeof enemies==='undefined'||typeof p==='undefined')return;
 if(typeof mode!=='undefined'&&mode!=='play')return;
 const now=enNow();
 if(now<enRun.lastTime-1)enRun.next=0;
 enRun.lastTime=now;
 if(now<enRun.next)return;
 enRun.next=now+.1;
 const near=[],idle=[];
 let boss=[],elites=[];
 for(const e of enemies){
  if(!e||!(e.hp>0))continue;
  const dx=e.x-p.x,dy=e.y-p.y,dz=e.z-p.z,sq=dx*dx+dy*dy+dz*dz;
  if(sq>12100)continue;
  const set=enemySfxSet(e);if(!set)continue;
  const d=Math.sqrt(sq),st=enState(e),big=enBig(e);
  // ---- awareness: notice / alert voice on the rising edge
  const aware=(e.alert>0||e.provoked===true||e.noticed===true||e.wind>0||e.lunge>0||e.guardian==='volt'&&e.mode==='stalk'||e.guardian==='lumen'&&e.lure>.95);
  if(st.aware===null)st.aware=aware;
  else if(aware&&!st.aware){
   st.aware=true;
   if(now-st.lastAlert>5&&d<set.range*1.1){
    st.lastAlert=now;
    enPlay(e,'alert',{vol:big?1.1:.9});
    if(enElite(e)&&!st.noticed){st.noticed=true;enSpecial(e,'eliteSting',{priority:7,range:55})}
    if(big)enDuck(.3,.1,.6);
   }
  }else if(!aware&&!(e.alert>0))st.aware=false;
  // ---- state edges
  const camo=!!(e.camo&&now>=(e.camoSeen||0));
  if(st.camo===true&&!camo&&d<set.range)enSpecial(e,'reveal');
  st.camo=camo;
  const frozen=e.frozen>0;if(frozen&&!st.frozen&&d<set.range)enSpecial(e,'frozen',{vol:.7});st.frozen=frozen;
  const stun=e.stun>0||e.stunned>0||e.zapped>now;if(stun&&!st.stun&&d<set.range)enSpecial(e,'stunned',{vol:.8});st.stun=stun;
  const blind=e.blind>0;if(blind&&!st.blind&&d<set.range)enSpecial(e,'blinded',{vol:.8});st.blind=blind;
  const heal=e.healT>0;if(heal&&!st.heal&&d<set.range*1.2)enSpecial(e,'retreat',{vol:.9});st.heal=heal;
  const frenzy=!!e.frenzy;if(frenzy&&!st.frenzy&&d<set.range)enSpecial(e,'frenzy');st.frenzy=frenzy;
  const spin=e.spinT>0&&e.role&&e.role.bio==='turtle';if(spin&&!st.spin&&now-(st.last.strike??-9)>.4&&d<set.range)enSpecial(e,'shellSpin');st.spin=spin;
  const guard=e.guardTime>0;if(guard&&!st.guard&&d<set.range)enSpecial(e,'guard',{vol:.8});st.guard=guard;
  if(e.role&&e.role.bio==='kraken'){
   const ph=typeof krakenPhase==='function'?krakenPhase(e):1;
   if(st.phase!==null&&ph!==st.phase){enSpecial(e,'phase',{priority:9,range:110,gap:2,vol:1.2});enDuck(.5,.3,1.4)}
   st.phase=ph;
  }
  if(e.guardian&&e.enraged&&!st.enraged){st.enraged=true;enSpecial(e,'enrage',{priority:8,range:70})}
  if(e.grab&&d<60&&typeof sfxLoop==='function'){sfxLoop('en/grab/'+st.id,'en/x/grab',e,{vol:.9,range:55});enRun.stats.loops++}
  if(big&&d<64)boss.push([d,e,st]);
  else if(enElite(e)&&d<40)elites.push([d,e,st]);
  if(enElite(e)&&big&&d<40)elites.push([d,e,st]);
  if(!camo&&!(e.sleep>0)&&!e.peaceful&&d<set.range*.8)idle.push([d,e,st,set]);
  near.push(e);
 }
 // ---- boss presence rumble (low) and elite aura hum (harmonic), nearest few only
 if(typeof sfxLoop==='function'){
  boss.sort((a,b)=>a[0]-b[0]);
  for(const [d,e,st] of boss.slice(0,2)){sfxLoop('en/pres/'+st.id,'en/x/presence',e,{vol:.9,range:62});enRun.stats.loops++}
  elites.sort((a,b)=>a[0]-b[0]);
  for(const [d,e,st] of elites.slice(0,3)){sfxLoop('en/aura/'+st.id,'en/x/aura',e,{vol:.9,range:38});enRun.stats.loops++}
 }
 // ---- idle voices: one global budget (at most 4 sounding, one new start per .35 s), nearest-and-longest-silent first,
 //      far creatures wait longer between calls
 if(idle.length&&now>=enRun.nextIdleStart&&enIdleBudget(now)<4){
  let best=null,score=1e9;
  for(const c of idle){
   const [d,e,st,set]=c;
   if(now<st.nextIdle)continue;
   const sc=d/set.range-Math.min(1.5,(now-st.lastIdle)*.02);
   if(sc<score){score=sc;best=c}
  }
  if(best){
   const [d,e,st,set]=best,moving=(e.cadence||0)>2.2;
   const ev=moving&&sfxHas('en/'+set.id+'/swim')&&(st.id%2||now-st.lastIdle>14)?'swim':'idle';
   const h=enPlay(e,ev,{vol:.9-.35*d/set.range});
   const dur=(enemySfxLib.durs['en/'+set.id+'/'+ev]||1)/Math.max(.5,enRate(e,set,st));
   const base=set.boss?6:set.sz>=1.6?5:set.sz<.7?3.4:4.2;
   st.nextIdle=now+(base+Math.random()*base*.8)*(1+1.8*d/set.range);
   st.lastIdle=now;
   if(h){enRun.idleUntil.push(now+dur);enRun.nextIdleStart=now+.35}
   else st.nextIdle=now+1.5;
  }
 }
 enAmbientCreatures(now);
 enShips(now);
}
// ---------------------------------------------------------------- ships, jellies, poison fish and schools
function enShips(now){
 if(typeof wvRun==='undefined'||typeof sfxLoop!=='function')return;
 const night=typeof wvNight==='function'?wvNight()>.3:false;
 for(const s of wvRun.values()){
  if(!s||!s.def)continue;
  const d=Math.hypot(s.x-p.x,s.z-p.z);
  if(d>140)continue;
  const id=s.def.id;
  if(s.phase==='live'&&night&&typeof seaLevel==='number'){sfxLoop('en/ship/'+id+'/lamp','shipSearch',{x:s.x,y:seaLevel+3,z:s.z},{vol:.8,range:60});enRun.stats.loops++}
  if((s.phase==='sinking')&&now>=(enRun.shipCreak.get(id)||0)){
   enRun.shipCreak.set(id,now+1.6+Math.random()*1.4);
   sfx('hullCreak',{x:s.x,y:seaLevel,z:s.z},{vol:.9,range:90});
  }
 }
}
function enAmbientCreatures(now){
 if(typeof seaLevel!=='number'||p.y>seaLevel-1||typeof sfxLoop!=='function')return;
 // electric jellyfish: a soft pulse hum on the nearest three, a rising warning ring tone when one is about to zap
 if(typeof hzJellyEach==='function'){
  const list=[];
  hzJellyEach(22,(o,id)=>{list.push([Math.hypot(o.x-p.x,o.y-p.y,o.z-p.z),id,o.x,o.y,o.z,o.size])});
  list.sort((a,b)=>a[0]-b[0]);
  for(const [d,id,x,y,z,size] of list.slice(0,3)){
   sfxLoop('en/jelly/'+id,'jellyHum',{x,y,z},{vol:.8*Math.min(1.3,.7+size*.3),range:20});enRun.stats.loops++;
   if(now>=(enRun.jelly.get(id)||0)){enRun.jelly.set(id,now+1.6+Math.random()*1.8);if(d<16)sfx('jellyPulse',{x,y,z},{vol:.8,range:20})}
  }
  if(enRun.jelly.size>80)for(const [k,v] of enRun.jelly)if(v<now)enRun.jelly.delete(k);
 }
 if(typeof hzWarn!=='undefined'&&hzWarn.length){const w=hzWarn[0];sfxLoop('en/jellywarn','jellyWarn',{x:w.x,y:w.y,z:w.z},{vol:.9,range:18});enRun.stats.loops++}
 // poison fish: the puffer swells, the lionfish flares, the stonefish is revealed by a sting
 if(typeof hzEach==='function'&&typeof hzFish!=='undefined'){
  hzEach('puffer',p.x,p.z,16,(c,j,id,o)=>{
   const st=hzFish.get(id),on=!!(st&&st.inf>.5);
   if(on&&!enRun.puff.get(id)){sfx('pufferInflate',{x:o.x,y:o.y,z:o.z},{vol:.9,range:22})}
   enRun.puff.set(id,on);
  });
  hzEach('lion',p.x,p.z,16,(c,j,id,o)=>{
   const st=hzFish.get(id),on=!!(st&&st.wind>0);
   if(on&&!enRun.lion.get(id))sfx('lionFlick',{x:o.x,y:o.y,z:o.z},{vol:.9,range:24});
   enRun.lion.set(id,on);
  });
  hzEach('stone',p.x,p.z,14,(c,j,id,o)=>{
   const st=hzFish.get(id),on=!!(st&&st.reveal>5.4);
   if(on&&!enRun.stone.get(id))sfx('stoneThud',{x:o.x,y:o.y,z:o.z},{vol:.9,range:24});
   enRun.stone.set(id,on);
  });
  for(const m of [enRun.puff,enRun.lion,enRun.stone])if(m.size>160)m.clear();
 }
 // neutral schools: a soft collective swish, no voice
 if(typeof shoalList==='function'){
  for(const s of shoalList()){
   const d=Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z);
   if(d>46)continue;
   sfxLoop('en/school/'+s.id,s.kind==='tuna'?'schoolSwish':'swordSwish',{x:s.x,y:s.y,z:s.z},{vol:Math.min(1,.4+(s.n||20)/90),range:s.kind==='tuna'?42:36});enRun.stats.loops++;
  }
 }
}
function enemySfxStats(){return {...enRun.stats,idleActive:enRun.idleUntil.length,sets:Object.keys(enemySfxLib.sets).length,names:enemySfxLib.names.length}}
