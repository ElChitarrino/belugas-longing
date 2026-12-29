'use strict';
// =============================================================================
//  BELUGA'S LONGING: SCORE PERFORMANCE ENGINE
//
//  Plays the composed cues in score.js with synthesised instruments (Web Audio,
//  no audio files). Responsibilities:
//    * instruments: strings, solo cello, soprano voice, SATB choir, harp, piano,
//      vibraphone, bells, bass, horn, brass, pizzicato, percussion, whale, ...
//    * sequencer: loops cues on a beat grid, schedules a short look-ahead, swings
//    * adaptive control: picks a cue from the game state (menu, city, surface,
//      deep, Lost Choir, danger, boss, finale), crossfades on musical boundaries,
//      layers tracks by danger, and rests between plays so it never nags
//    * stingers (discovery, level-up, death) that duck the main cue
//    * offline rendering of any cue for analysis and export
// =============================================================================
const mus={
 ctx:null,out:null,dry:null,wet:null,reverb:null,duck:null,vib:null,noise:null,
 timer:0,started:false,active:0,compiled:{},cue:null,fading:[],warned:false,
 danger:0,energy:0,combat:false,combatSince:0,calmSince:0,restUntil:0,lastStinger:0,
 level:0,lastTick:0,plays:0,override:null,rng:1,last:null,
 whaling:false,whalingSince:0,whalingCalm:0,nextFade:0,region:null,latch:{},situation:null,statementAt:-999,seen:null
};
// Whaling battle music: enters when a whaling ship is within `near` units, leaves once it has stayed
// beyond `far` (or is gone: sunk, left) for `hold` seconds, and never before `min` seconds in. The
// exploration cue fades out over `out` s as the battle cue fades in over `inn` s; on the way back the
// battle cue fades out over `back` s while the exploration music fades in over the same time.
const MUS_WHALING={near:120,far:200,hold:2,min:10,out:2.5,inn:2,back:3.5};
const musClamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const musHz=m=>440*Math.pow(2,(m-69)/12);
function musRandom(seed){
 let a=seed>>>0;
 return ()=>{a=a+0x6D2B79F5>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
function musNoise(){
 if(mus.noise&&mus.noiseRate===mus.ctx.sampleRate)return mus.noise;
 const c=mus.ctx,buffer=c.createBuffer(1,c.sampleRate,c.sampleRate),d=buffer.getChannelData(0);
 let s=22222;for(let i=0;i<d.length;i++){s=Math.imul(s,1664525)+1013904223>>>0;d[i]=s/2147483648-1}
 mus.noiseRate=c.sampleRate;return mus.noise=buffer;
}
// A hall: stereo noise whose brightness decays with the tail, after a short pre-delay.
function musImpulse(c,seconds=3.4){
 const rate=c.sampleRate,length=Math.floor(rate*seconds),buffer=c.createBuffer(2,length,rate),pre=Math.floor(rate*.018);
 for(let ch=0;ch<2;ch++){
  const d=buffer.getChannelData(ch);let s=777+ch*991,low=0;
  for(let i=pre;i<length;i++){
   s=Math.imul(s,1664525)+1013904223>>>0;
   const x=(i-pre)/(length-pre),k=.62-.5*x;
   low+=((s/2147483648-1)-low)*k;
   d[i]=low*Math.pow(1-x,2.4);
  }
 }
 return buffer;
}

// ---- Voice builder: keeps oscillators, nodes and cleanup in one place -------------
function musV(c,t,end){
 const v={src:[],nodes:[]};
 v.node=n=>{v.nodes.push(n);return n};
 v.osc=(type,freq,dest,detune)=>{
  const o=c.createOscillator();o.type=type;o.frequency.value=freq;
  if(detune)o.detune.value=detune;
  o.connect(dest);o.start(t);o.stop(end);v.src.push(o);v.nodes.push(o);return o;
 };
 // an oscillator behind its own level control
 v.layer=(type,freq,level,dest,detune)=>{
  const g=v.node(c.createGain());g.gain.value=level;g.connect(dest);
  return v.osc(type,freq,g,detune);
 };
 v.noise=(dest)=>{
  const s=c.createBufferSource();s.buffer=musNoise();s.loop=true;s.connect(dest);
  s.start(t,Math.random()*.6);s.stop(end);v.src.push(s);v.nodes.push(s);return s;
 };
 v.done=()=>{
  mus.active++;
  v.src[0].onended=()=>{mus.active--;for(const n of v.nodes){try{n.disconnect()}catch{}}};
 };
 return v;
}
// attack / sustain / release envelope on a gain node
function musShape(g,t,level,attack,dur,release){
 const hold=t+Math.max(dur,attack);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);
 g.gain.setValueAtTime(level,hold);g.gain.linearRampToValueAtTime(0,hold+release);
}
function musFilter(v,c,type,freq,q){const f=v.node(c.createBiquadFilter());f.type=type;f.frequency.value=freq;f.Q.value=q??.7;return f}

// Vowel formants (F1, F2, F3) for soprano and choir parts.
const MUS_FORMANTS={
 soprano:{ah:[850,1220,2810],oo:[380,830,2770]},
 alto:{ah:[800,1150,2800],oo:[350,800,2800]},
 tenor:{ah:[650,1080,2650],oo:[290,800,2260]},
 bass:{ah:[600,1040,2250],oo:[300,870,2240]}
};
function musFormants(v,c,source,sink,set,f0){
 let [f1,f2,f3]=set;
 f1=Math.max(f1,Math.min(1150,f0*1.05));            // sopranos tune F1 to the pitch
 for(const [hz,q,gain] of [[f1,9,1],[f2,11,.55],[f3,13,.2]]){
  const bp=musFilter(v,c,'bandpass',hz,q),g=v.node(c.createGain());g.gain.value=gain;
  source.connect(bp);bp.connect(g);g.connect(sink);
 }
}
// Vibrato that blooms after the attack, as real singers and string players do.
function musVibrato(v,c,t,params,rate,cents,delay,rise){
 const vg=v.node(c.createGain());
 vg.gain.setValueAtTime(0,t);vg.gain.setValueAtTime(0,t+delay);vg.gain.linearRampToValueAtTime(cents,t+delay+rise);
 v.osc('sine',rate,vg);
 for(const p of params)vg.connect(p);
}

// ---- Instruments -----------------------------------------------------------------------
const MUS_INST={
 strings(c,t,e,out){
  const f=musHz(e.midi),att=Math.min(1.1,.4+(1-e.vel)*.6),rel=.9,hold=Math.max(e.dur,att);
  const end=t+hold+rel+.12,v=musV(c,t,end),g=v.node(c.createGain());
  musShape(g,t,.2*e.vel,att,e.dur,rel);
  const open=(lp)=>{lp.frequency.setValueAtTime(f*2+400,t);lp.frequency.linearRampToValueAtTime(Math.min(5200,f*5+1100),t+att+.5)};
  // two desks, hard-ish left and right, each with its own detuned pair; the centre voice feeds both
  const sides=[-1,1].map(side=>{
   const lp=musFilter(v,c,'lowpass',f*2+400,.5);open(lp);
   let tail=lp;
   if(c.createStereoPanner){const p=v.node(c.createStereoPanner());p.pan.value=side*.55;lp.connect(p);tail=p}
   tail.connect(g);return lp;
  });
  sides.forEach((lp,i)=>{const o=v.osc('sawtooth',f,lp,i?9:-9);if(mus.vib)mus.vib.connect(o.detune)});
  const centre=v.osc('sawtooth',f,sides[0]);centre.connect(sides[1]);
  g.connect(out);v.done();
 },
 cello(c,t,e,out){
  const f=musHz(e.midi),att=.1,rel=.32,end=t+Math.max(e.dur,att)+rel+.12,v=musV(c,t,end);
  const g=v.node(c.createGain()),lp=musFilter(v,c,'lowpass',1300+2400*e.vel,.8);
  const body=musFilter(v,c,'peaking',380,1.2);body.gain.value=4;
  const mix=v.node(c.createGain());
  const saw=v.osc('sawtooth',f,mix),sq=v.layer('square',f,.22,mix);
  for(const o of [saw,sq]){o.frequency.setValueAtTime(f*.985,t);o.frequency.linearRampToValueAtTime(f,t+.07)}
  musVibrato(v,c,t,[saw.detune,sq.detune],5.3,13,.28,.4);
  mix.connect(lp);lp.connect(body);body.connect(g);g.connect(out);
  musShape(g,t,.34*e.vel,att,e.dur,rel);v.done();
 },
 voice(c,t,e,out){
  const f=musHz(e.midi),att=.12+(1-e.vel)*.1,rel=.55,end=t+Math.max(e.dur,att)+rel+.12,v=musV(c,t,end);
  const env=v.node(c.createGain()),src=v.node(c.createGain()),mix=v.node(c.createGain());
  const o1=v.osc('sawtooth',f,src),o2=v.osc('triangle',f,src,3);
  for(const o of [o1,o2]){o.frequency.setValueAtTime(f*.985,t);o.frequency.linearRampToValueAtTime(f,t+.09)}
  if(e.glideTo)for(const o of [o1,o2])o.frequency.exponentialRampToValueAtTime(musHz(e.glideTo),t+e.dur);
  musVibrato(v,c,t,[o1.detune,o2.detune],5.6,18,.4,.5);
  musFormants(v,c,src,mix,MUS_FORMANTS.soprano[e.vowel||'ah'],f);
  const breath=v.node(c.createGain());breath.gain.value=.05*e.vel;
  const bp=musFilter(v,c,'bandpass',3400,.7);v.noise(bp);bp.connect(breath);breath.connect(mix);
  mix.connect(env);env.connect(out);musShape(env,t,.55*e.vel,att,e.dur,rel);v.done();
 },
 choir(c,t,e,out){
  const f=musHz(e.midi),att=.55+(1-e.vel)*.2,rel=1,end=t+Math.max(e.dur,att)+rel+.12,v=musV(c,t,end);
  const type=['bass','tenor','alto','soprano'][e.voice??2],env=v.node(c.createGain()),src=v.node(c.createGain()),mix=v.node(c.createGain());
  const oscs=[-12,0,12].map(d=>v.osc('sawtooth',f,src,d));
  musVibrato(v,c,t,oscs.map(o=>o.detune),4.8,8,.7,.8);
  musFormants(v,c,src,mix,MUS_FORMANTS[type][e.vowel||'ah'],f);
  const breath=v.node(c.createGain());breath.gain.value=.03*e.vel;
  const bp=musFilter(v,c,'bandpass',2800,.6);v.noise(bp);bp.connect(breath);breath.connect(mix);
  mix.connect(env);env.connect(out);musShape(env,t,.4*e.vel,att,e.dur,rel);v.done();
 },
 harp(c,t,e,out){
  const f=musHz(e.midi),d=musClamp(1.9*Math.pow(220/f,.35),.5,3.4),end=t+d*1.25+.1,v=musV(c,t,end);
  const lp=musFilter(v,c,'lowpass',1800+4200*e.vel,.6),amps=[1,.5,.32,.2,.12,.07];
  amps.forEach((a,i)=>{
   const k=i+1,g=v.node(c.createGain()),dk=d/(1+.6*i);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22*e.vel*a,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+dk);
   v.osc('sine',f*k*(1+.0002*k*k),g);g.connect(lp);
  });
  lp.connect(out);v.done();
 },
 piano(c,t,e,out){
  const f=musHz(e.midi),d=musClamp(3.4*Math.pow(130/f,.45),.6,5),damp=e.dur<d,stop=damp?e.dur+.3:d;
  const end=t+stop+.25,v=musV(c,t,end),master=v.node(c.createGain()),lp=musFilter(v,c,'lowpass',1400+5200*e.vel,.5);
  master.gain.setValueAtTime(1,t);
  if(damp){master.gain.setValueAtTime(1,t+e.dur);master.gain.linearRampToValueAtTime(0,t+e.dur+.25)}
  const B=.00035*Math.pow(f/200,2),amps=[1,.72,.48,.32,.2,.13,.08];
  amps.forEach((a,i)=>{
   const k=i+1,g=v.node(c.createGain()),dk=d/(1+.55*i),fk=f*k*Math.sqrt(1+B*k*k);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16*e.vel*a,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+dk);
   v.osc('sine',fk,g);if(i===0)v.osc('sine',fk,g,4);g.connect(lp);
  });
  const hammer=v.node(c.createGain());hammer.gain.setValueAtTime(.09*e.vel,t);hammer.gain.exponentialRampToValueAtTime(.0001,t+.035);
  const hp=musFilter(v,c,'bandpass',2800,.8);v.noise(hp);hp.connect(hammer);hammer.connect(lp);
  lp.connect(master);master.connect(out);v.done();
 },
 vibes(c,t,e,out){
  const f=musHz(e.midi),d=musClamp(2.8*Math.pow(262/f,.45),.8,4.2),end=t+d+.15,v=musV(c,t,end),master=v.node(c.createGain());
  master.gain.value=1;
  [[1,1],[4,.2],[10,.05]].forEach(([k,a],i)=>{
   const g=v.node(c.createGain());g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.2*e.vel*a,t+.004);
   g.gain.exponentialRampToValueAtTime(.0001,t+d/(1+i*.8));v.osc('sine',f*k,g);g.connect(master);
  });
  const mallet=v.node(c.createGain());mallet.gain.setValueAtTime(.05*e.vel,t);mallet.gain.exponentialRampToValueAtTime(.0001,t+.02);
  const hp=musFilter(v,c,'highpass',3000,.7);v.noise(hp);hp.connect(mallet);mallet.connect(master);
  const tremolo=v.node(c.createGain());tremolo.gain.value=.12;tremolo.connect(master.gain);v.osc('sine',4.6,tremolo);
  master.connect(out);v.done();
 },
 bell(c,t,e,out){
  const f=musHz(e.midi),dur=3.2+Math.min(2,e.dur),end=t+dur+.1,v=musV(c,t,end),g=v.node(c.createGain());
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.2*e.vel,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  v.osc('sine',f,g);
  for(const [ratio,level,fall] of [[2.76,.34,.35],[5.4,.12,.16]]){
   const p=v.node(c.createGain());p.gain.setValueAtTime(level,t);p.gain.exponentialRampToValueAtTime(.001,t+dur*fall);v.osc('sine',f*ratio,p);p.connect(g);
  }
  g.connect(out);v.done();
 },
 ping(c,t,e,out){
  const f=musHz(e.midi),dur=4.2,end=t+dur+.1,v=musV(c,t,end),g=v.node(c.createGain());
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16*e.vel,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  v.osc('sine',f,g);const p=v.node(c.createGain());p.gain.setValueAtTime(.2,t);p.gain.exponentialRampToValueAtTime(.001,t+.6);v.osc('sine',f*2.41,p);p.connect(g);
  g.connect(out);v.done();
 },
 bass(c,t,e,out){
  const f=musHz(e.midi),len=Math.min(1.5,Math.max(.35,e.dur*1.05)),end=t+len+.3,v=musV(c,t,end),g=v.node(c.createGain());
  const lp=musFilter(v,c,'lowpass',500+700*e.vel,.7);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.5*e.vel,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+len+.2);
  v.osc('triangle',f,lp);v.osc('sine',f/2,lp);v.layer('sawtooth',f,.18,lp);
  lp.connect(g);g.connect(out);v.done();
 },
 sub(c,t,e,out){
  const f=musHz(e.midi),att=Math.min(1.8,Math.max(.4,e.dur*.35)),rel=2.2,end=t+Math.max(e.dur,att)+rel+.12,v=musV(c,t,end),g=v.node(c.createGain());
  musShape(g,t,.42*e.vel,att,e.dur,rel);v.osc('sine',f,g);v.layer('triangle',f*2,.16,g);
  g.connect(out);v.done();
 },
 horn(c,t,e,out){
  const f=musHz(e.midi),att=.9,rel=.9,end=t+Math.max(e.dur,att)+rel+.12,v=musV(c,t,end),g=v.node(c.createGain());
  const lp=musFilter(v,c,'lowpass',250,.9);
  lp.frequency.setValueAtTime(220,t);lp.frequency.linearRampToValueAtTime(900+800*e.vel,t+att+.6);
  v.osc('sawtooth',f,lp,-5);v.osc('sawtooth',f,lp,5);
  musShape(g,t,.32*e.vel,att,e.dur,rel);lp.connect(g);g.connect(out);v.done();
 },
 brass(c,t,e,out){
  const f=musHz(e.midi),att=.03,rel=.14,end=t+Math.max(e.dur,att)+rel+.12,v=musV(c,t,end),g=v.node(c.createGain());
  const lp=musFilter(v,c,'lowpass',500,1.2),mix=v.node(c.createGain());
  lp.frequency.setValueAtTime(500,t);lp.frequency.exponentialRampToValueAtTime(3000*(.45+e.vel),t+.07);
  lp.frequency.exponentialRampToValueAtTime(1400,t+Math.max(.2,e.dur));
  v.osc('sawtooth',f,mix,-6);v.osc('sawtooth',f,mix,6);v.layer('square',f,.25,mix);
  mix.connect(lp);lp.connect(g);g.connect(out);musShape(g,t,.2*e.vel,att,e.dur,rel);v.done();
 },
 pizz(c,t,e,out){
  const f=musHz(e.midi),end=t+.6,v=musV(c,t,end),g=v.node(c.createGain()),lp=musFilter(v,c,'lowpass',1100+800*e.vel,.8);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.45*e.vel,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+.34);
  v.osc('triangle',f,lp);v.layer('sawtooth',f,.3,lp);
  lp.connect(g);g.connect(out);v.done();
 },
 spicc(c,t,e,out){
  const f=musHz(e.midi),len=Math.max(.06,Math.min(e.dur,.25)),end=t+len+.2,v=musV(c,t,end),g=v.node(c.createGain()),lp=musFilter(v,c,'lowpass',2600,.7);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.2*e.vel,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+len+.12);
  for(const d of [-6,6])v.osc('sawtooth',f,lp,d);lp.connect(g);g.connect(out);v.done();
 },
 whale(c,t,e,out){
  const f=musHz(e.midi),target=e.glideTo?musHz(e.glideTo):f,att=1.2,rel=2,end=t+Math.max(e.dur,att)+rel+.2,v=musV(c,t,end),g=v.node(c.createGain());
  const a=v.osc('sine',f,g),b=v.layer('sine',f*2.003,.22,g);
  a.frequency.setValueAtTime(f,t);a.frequency.exponentialRampToValueAtTime(target,t+e.dur);
  b.frequency.setValueAtTime(f*2.003,t);b.frequency.exponentialRampToValueAtTime(target*2.003,t+e.dur);
  musVibrato(v,c,t,[a.detune,b.detune],3,32,.5,1.5);
  musShape(g,t,.26*e.vel,att,e.dur,rel);g.connect(out);v.done();
 },
 taiko(c,t,e,out){
  const f=musHz(e.midi),end=t+1.3,v=musV(c,t,end),g=v.node(c.createGain());
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.8*e.vel,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+1.0);
  const o=v.osc('sine',f*2.6,g);o.frequency.setValueAtTime(f*2.6,t);o.frequency.exponentialRampToValueAtTime(f,t+.22);
  const n=v.node(c.createGain());n.gain.setValueAtTime(.35*e.vel,t);n.gain.exponentialRampToValueAtTime(.0001,t+.09);
  const lp=musFilter(v,c,'lowpass',420,.8);v.noise(lp);lp.connect(n);n.connect(out);g.connect(out);v.done();
 },
 timpani(c,t,e,out){
  const f=musHz(e.midi),end=t+2.1,v=musV(c,t,end),g=v.node(c.createGain());
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.6*e.vel,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+1.8);
  const o=v.osc('sine',f*1.06,g);o.frequency.setValueAtTime(f*1.06,t);o.frequency.exponentialRampToValueAtTime(f,t+.07);
  const h=v.node(c.createGain());h.gain.setValueAtTime(.2*e.vel,t);h.gain.exponentialRampToValueAtTime(.0001,t+.9);v.osc('sine',f*1.5,h);h.connect(g);
  const n=v.node(c.createGain());n.gain.setValueAtTime(.2*e.vel,t);n.gain.exponentialRampToValueAtTime(.0001,t+.05);
  const bp=musFilter(v,c,'bandpass',900,.9);v.noise(bp);bp.connect(n);n.connect(out);g.connect(out);v.done();
 },
 frame(c,t,e,out){
  const end=t+.5,v=musV(c,t,end),g=v.node(c.createGain());
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.5*e.vel,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+.3);
  const o=v.osc('sine',150,g);o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(92,t+.09);
  const n=v.node(c.createGain());n.gain.setValueAtTime(.3*e.vel,t);n.gain.exponentialRampToValueAtTime(.0001,t+.18);
  const bp=musFilter(v,c,'bandpass',720,1);v.noise(bp);bp.connect(n);n.connect(out);g.connect(out);v.done();
 },
 shaker(c,t,e,out){
  const end=t+.15,v=musV(c,t,end),g=v.node(c.createGain()),hp=musFilter(v,c,'highpass',6200,.7);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.95*e.vel,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+.09);
  v.noise(hp);hp.connect(g);g.connect(out);v.done();
 },
 brush(c,t,e,out){
  const end=t+.4,v=musV(c,t,end),g=v.node(c.createGain()),bp=musFilter(v,c,'bandpass',4800,.6);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.8*e.vel,t+.07);g.gain.exponentialRampToValueAtTime(.0001,t+.26);
  v.noise(bp);bp.connect(g);g.connect(out);v.done();
 },
 ride(c,t,e,out){
  const end=t+.8,v=musV(c,t,end),g=v.node(c.createGain()),hp=musFilter(v,c,'highpass',7200,.6);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.7*e.vel,t+.003);g.gain.exponentialRampToValueAtTime(.0001,t+.5);
  v.noise(hp);hp.connect(g);
  const p=v.node(c.createGain());p.gain.setValueAtTime(.3*e.vel,t);p.gain.exponentialRampToValueAtTime(.0001,t+.4);v.osc('sine',3550,p);v.osc('sine',5130,p);p.connect(g);
  g.connect(out);v.done();
 },
 hat(c,t,e,out){
  const end=t+.1,v=musV(c,t,end),g=v.node(c.createGain()),hp=musFilter(v,c,'highpass',8500,.7);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.8*e.vel,t+.002);g.gain.exponentialRampToValueAtTime(.0001,t+.05);
  v.noise(hp);hp.connect(g);g.connect(out);v.done();
 },
 cymbal(c,t,e,out){
  const rise=Math.max(.5,e.dur),end=t+rise+2.6,v=musV(c,t,end),g=v.node(c.createGain()),hp=musFilter(v,c,'highpass',2600,.5);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.5*e.vel,t+rise);g.gain.exponentialRampToValueAtTime(.0001,t+rise+2.4);
  v.noise(hp);hp.connect(g);g.connect(out);v.done();
 },
 metal(c,t,e,out){
  const end=t+2.6,v=musV(c,t,end),g=v.node(c.createGain());
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.38*e.vel,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+2.2);
  [1,2.32,4.19,5.43,6.8].forEach((r,i)=>{const p=v.node(c.createGain());p.gain.setValueAtTime(1/(1+i*.6),t);p.gain.exponentialRampToValueAtTime(.001,t+2.2/(1+i*.5));v.osc('sine',330*r,p);p.connect(g)});
  g.connect(out);v.done();
 }
};
// Mix settings per instrument: level, stereo position, reverb send.
const MUS_MIX={
 // calibrated from per-instrument stem loudness across all cues (see tests/music.cjs and the cue sheet)
 strings:[.59,0,.55],cello:[.47,-.15,.45],voice:[.52,0,.8],choir:[.8,0,.75],harp:[1.5,-.25,.5],piano:[1.24,-.3,.35],
 vibes:[1.55,.3,.4],bell:[1.2,.4,.75],ping:[1.6,.5,.95],bass:[.62,0,.04],sub:[.38,0,0],horn:[.65,0,.4],brass:[.65,.1,.45],
 pizz:[.87,-.1,.15],spicc:[1.1,.2,.3],whale:[.56,.15,.95],taiko:[.8,0,.3],timpani:[1.33,0,.45],frame:[1.44,-.2,.3],
 shaker:[.6,.35,.15],brush:[.7,-.15,.2],ride:[.6,.2,.3],hat:[.6,.3,.15],cymbal:[1.17,0,.5],metal:[1.24,.1,.6]
};

// ---- Graph ------------------------------------------------------------------------------------
function musBuild(ctx,destination){
 mus.ctx=ctx;mus.noise=null;
 mus.out=ctx.createGain();mus.out.gain.value=0;
 mus.duck=ctx.createGain();mus.duck.gain.value=1;
 mus.dry=ctx.createGain();mus.wet=ctx.createGain();mus.wet.gain.value=.9;
 mus.reverb=ctx.createConvolver();mus.reverb.buffer=musImpulse(ctx);
 mus.dry.connect(mus.duck);mus.reverb.connect(mus.wet);mus.wet.connect(mus.duck);mus.duck.connect(mus.out);mus.out.connect(destination);
 // a slow shared vibrato for the string pad (cents)
 mus.vib=ctx.createGain();mus.vib.gain.value=5;
 const lfo=ctx.createOscillator();lfo.type='sine';lfo.frequency.value=.23;lfo.connect(mus.vib);lfo.start();
}
function musBusFor(cue,inst){
 if(cue.buses[inst])return cue.buses[inst];
 const c=mus.ctx,[level,pan,send]=MUS_MIX[inst]||[.8,0,.3];
 const input=c.createGain();input.gain.value=level;
 let tail=input;
 if(c.createStereoPanner){const p=c.createStereoPanner();p.pan.value=pan;input.connect(p);tail=p}
 tail.connect(cue.bus);
 if(send>0){const s=c.createGain();s.gain.value=send*.55;tail.connect(s);s.connect(cue.sendBus)}
 return cue.buses[inst]=input;
}

// ---- Cue instances ------------------------------------------------------------------------------
function musCompiled(id){
 if(!mus.compiled[id])mus.compiled[id]=scCompile(SC_CUES[id]);
 return mus.compiled[id];
}
function musStartCue(id,t,{fade=1.4}={}){
 const def=SC_CUES[id],c=mus.ctx;
 const cue={id,def,compiled:musCompiled(id),start:t,beatSec:60/def.bpm,ptr:0,loops:0,ended:false,stopAt:null,buses:{},
  bus:c.createGain(),sendBus:c.createGain(),maxLoops:def.plays||1};
 cue.loopSec=cue.compiled.beats*cue.beatSec;
 cue.bus.connect(mus.dry);cue.sendBus.connect(mus.reverb);
 cue.bus.gain.setValueAtTime(0,t);cue.bus.gain.linearRampToValueAtTime(def.trim||1,t+fade);
 return cue;
}
function musEventTime(cue,e){
 const beat=e.beat%1,swing=cue.def.swing;
 let shift=0;
 // swing: off-beat eighths land later in the beat (short notes only)
 if(swing&&Math.abs(beat-.5)<1e-6&&e.dur<=1.001&&e.inst!=='strings'&&e.inst!=='choir')shift=swing-.5;
 return cue.start+cue.loops*cue.loopSec+(e.beat+shift)*cue.beatSec;
}
function musPlay(cue,e,t,energy){
 if(e.min>energy+1e-6||e.max<energy-1e-6)return;
 if(cue.only&&!cue.only.includes(e.inst))return;
 const f=MUS_INST[e.inst];if(!f)return;
 if(mus.active>320&&(e.inst==='harp'||e.inst==='shaker'||e.inst==='spicc'||e.inst==='hat'))return;
 const sound={midi:e.midi,dur:e.dur*cue.beatSec,vel:e.vel,glideTo:e.glideTo,vowel:e.vowel,voice:e.voice};
 try{f(mus.ctx,t,sound,musBusFor(cue,e.inst))}catch(error){if(!mus.warned){mus.warned=true;console.warn('Score voice failed:',e.inst,error)}}
}
function musFeed(cue,upTo,energy,{offline=false}={}){
 const events=cue.compiled.events,now=mus.ctx.currentTime;
 let guard=0;
 while(!cue.ended&&guard++<40000){
  if(cue.ptr>=events.length){
   cue.loops++;cue.ptr=0;
   if(cue.def.loop===false||(!cue.endless&&cue.loops>=cue.maxLoops)){cue.ended=true;cue.endTime=cue.start+cue.loops*cue.loopSec;break}
   continue;
  }
  const e=events[cue.ptr],t=musEventTime(cue,e);
  if(t>=upTo)break;
  cue.ptr++;
  if(cue.stopAt!==null&&t>=cue.stopAt)continue;
  if(!offline&&t<now-.05)continue;                         // late (tab was asleep): skip, don't pile up
  musPlay(cue,e,t,energy);
 }
}
// The next phrase boundary (every `bars` bars) after `earliest`, on the cue's own grid.
function musBoundary(cue,earliest,bars){
 const barSec=cue.compiled.bpb*cue.beatSec*bars,n=Math.ceil((earliest-cue.start)/barSec-1e-9);
 return cue.start+Math.max(0,n)*barSec;
}
function musRetire(cue,at,tau){
 cue.stopAt=at;cue.ended=true;
 cue.bus.gain.setTargetAtTime(0,at,tau);
 mus.fading.push({cue,until:at+tau*6+6});
}

// ---- Game state -> cue ---------------------------------------------------------------------------
// Where Sola is, cached by position (recomputed after she has moved 8 units): the sector of the drowned district,
// the open-sea ocean zone and biome, and whether the water is volcanic (north of the Directorate Vault, whose sector ends
// at z 495, wherever the seabed is basalt, the zone is the vent field or a caldera is near).
function musRegion(){
 const r=mus.region;
 if(r&&Math.hypot(p.x-r.x,p.z-r.z)<8)return r;
 const sea=typeof offshore==='function'?offshore(p.x,p.z)>0:false;
 const next={x:p.x,z:p.z,sea,zone:0,biome:'mixed',sector:-1,volc:false};
 if(sea){
  if(typeof oceanZone==='function')next.zone=oceanZone(p.x,p.z);
  if(typeof biomeAt==='function')next.biome=biomeAt(p.x,p.z);
  next.volc=p.z>500&&(next.zone===4||
   (typeof calderasNear==='function'&&calderasNear(p.x,p.z,140).length>0)||
   (typeof seabedStyle==='function'&&seabedStyle(p.x,p.z)===1));
 }else if(typeof sectorAt==='function'&&p.z>-7&&p.z<500)next.sector=sectorAt(p.x,p.z);
 mus.region=next;return next;
}
// A caldera about to erupt (or erupting) close by is a threat even with no enemy in sight.
function musEruption(){
 if(typeof calderasNear!=='function'||typeof calderaTelegraph!=='function'||typeof p==='undefined')return 0;
 for(const c of calderasNear(p.x,p.z,90)){
  if(Math.hypot(c.x-p.x,c.z-p.z)>c.r+60)continue;
  if(calderaTelegraph(c)>0||calderaErupting(c))return .55;
 }
 return 0;
}
// Schmitt trigger: a latched flag that turns on at `on` and off at `off`, so a mood never flickers at a boundary.
function musLatch(key,value,on,off){
 if(mus.latch[key])mus.latch[key]=!off(value);else mus.latch[key]=!!on(value);
 return mus.latch[key];
}
// Interactions and story moments that colour the score for a while. kind: 'talk' (a conversation, a briefing, the
// refuge) keeps the human Lowmarket theme; 'happy' asks for a brief statement of the main theme.
function musicSituation(kind,seconds=45){
 const now=mus.ctx?mus.ctx.currentTime:mus.lastTick||0;
 mus.situation={kind,until:now+seconds};
}
const MUS_TALK=['briefing','shrimp','crab','turtle','dolphin','refuge','supply','recorder','seaLog'];
function musInteracted(key){
 if(!key)return;
 if(key==='mote'||key==='pod')musicSituation('happy',20);
 else if(MUS_TALK.includes(key)||String(key).startsWith('city/'))musicSituation('talk',40);
}
function musHookInteract(){
 if(typeof interact!=='function'||interact.musWrapped)return;
 const original=interact,wrapped=function(...args){
  let key='';try{key=typeof target==='function'?target():''}catch{}
  const result=original.apply(this,args);
  try{musInteracted(key)}catch{}
  return result;
 };
 wrapped.musWrapped=true;
 try{globalThis.interact=wrapped}catch{}
}
function musSituationIs(kind,now){
 const s=mus.situation;return !!s&&s.kind===kind&&now<s.until;
}
// The main theme belongs to the menu, the surface and brief moments of happy discovery. Underwater the score follows
// the place (sector, ocean zone, biome, depth) and the moment (a conversation, a rescue, low health), each with its own
// pool in SC_POOLS. Combat cues are never mood pools of exploration: see musStep.
const MUS_SURFACE={enter:4,leave:14},MUS_BRIGHT={enter:60,leave:50},MUS_ABYSS={enter:22,leave:32};
function musMoodName(){
 if(mus.override?.mood)return mus.override.mood;
 const m=typeof mode==='undefined'?'play':mode;
 if(m==='win')return 'win';
 if(m==='menu')return 'menu';
 if(typeof choir!=='undefined'&&choir)return 'choir';
 const depth=typeof seaLevel==='number'?seaLevel-p.y:0;
 if(musLatch('surface',depth,d=>d<MUS_SURFACE.enter,d=>d>MUS_SURFACE.leave))return 'surface';
 const now=mus.ctx?mus.ctx.currentTime:mus.lastTick||0,region=musRegion();
 if(region.volc)return 'volcano';
 // the drowned district, sector by sector: Lowmarket, Pump Exchange and Habitation Block are lived-in; Cable Yard and
 // Freight Transit are cold machinery; the Vault is the Ledger
 if(region.sector===5)return 'vault';
 if(musSituationIs('talk',now)||(typeof escort!=='undefined'&&escort&&!region.sea))return 'calm';
 if(region.sector>=0&&region.sector<=2)return 'calm';
 if(region.sector===3||region.sector===4)return 'deep';
 if(typeof escort!=='undefined'&&escort)return 'calm';
 const hp=typeof health==='number'&&typeof vitality==='number'&&vitality>0?health/vitality:1;
 if(musLatch('lowHealth',hp,v=>v<=.3,v=>v>=.55))return 'wreck';
 if(typeof tnState!=='undefined'&&tnState.inside)return 'abyss';
 if(region.zone===3)return 'wreck';
 if(region.biome==='trench'||musLatch('abyss',p.y,y=>y<MUS_ABYSS.enter,y=>y>MUS_ABYSS.leave))return 'abyss';
 const day=typeof daylight==='function'&&daylight()>.25;
 const bright=musLatch('bright',p.y,y=>y>MUS_BRIGHT.enter,y=>y<MUS_BRIGHT.leave);
 if(day&&bright&&region.zone!==1&&region.biome!=='shark')return 'shallows';
 return 'deep';
}
function musDanger(){
 if(mus.override&&mus.override.danger!==undefined)return mus.override.danger;
 if(typeof mode==='undefined'||mode!=='play'||typeof enemies==='undefined')return 0;
 let d=0;
 for(const e of enemies){
  if(!e.hp)continue;
  const dist=Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z);
  if(dist>20)continue;
  const hot=e.wind>0||e.lunge>0?1:(e.alert>0||e.provoked||e.boss)?.75:e.sentinel?.35:.2;
  d=Math.max(d,hot*Math.pow(1-dist/20,.8)*(e.boss?1.4:1));
 }
 if(musRegion().volc)d=Math.max(d,musEruption());
 return musClamp(d*1.25,0,1);
}
// Distance (units) to the nearest hostile whaling ship that is afloat and hunting, Infinity when none.
function musWhalerDistance(){
 if(mus.override&&mus.override.whaling!==undefined)return mus.override.whaling===true?0:typeof mus.override.whaling==='number'?mus.override.whaling:Infinity;
 if(typeof mode==='undefined'||mode!=='play'||typeof whalerThreat!=='function')return Infinity;
 const d=whalerThreat();return Number.isFinite(d)?d:Infinity;
}
// The state machine behind mus.whaling (hysteresis on distance, a minimum stay, a calm timer on exit).
function musWhalingStep(now){
 const d=musWhalerDistance(),W=MUS_WHALING;
 if(!mus.whaling){
  if(d<=W.near){mus.whaling=true;mus.whalingSince=now;mus.whalingCalm=0}
 }else if(d>W.far){
  if(!mus.whalingCalm)mus.whalingCalm=now;
  if(now-mus.whalingCalm>=W.hold&&now-mus.whalingSince>=W.min){mus.whaling=false;mus.whalingCalm=0}
 }else mus.whalingCalm=0;
 return mus.whaling;
}
function musBossNear(){
 if(mus.override&&mus.override.boss!==undefined)return mus.override.boss;
 if(typeof mode==='undefined'||mode!=='play'||typeof enemies==='undefined')return false;
 return enemies.some(e=>e.hp&&e.boss&&Math.hypot(e.x-p.x,e.y-p.y,e.z-p.z)<48);
}
function musPick(mood,rand){
 let pool=SC_POOLS[mood]||SC_POOLS.calm;
 // exploration never draws a combat cue; combat cues are only drawn by the combat moods
 if(!SC_COMBAT_MOODS.includes(mood)){const calm=pool.filter(id=>!SC_CUES[id].combat);pool=calm.length?calm:SC_POOLS.calm}
 const fresh=pool.filter(id=>id!==mus.last),list=fresh.length?fresh:pool;
 return list[Math.floor(rand()*list.length)];
}
function musTarget(){
 if(!mus.ctx||(typeof muted!=='undefined'&&muted))return 0;
 const m=typeof mode==='undefined'?'play':mode;
 const scene=m==='play'?1:m==='pause'?.35:.85;
 return (preferences.volume??.75)*(preferences.musicVolume??.7)*scene;
}

// ---- Controller -----------------------------------------------------------------------------------------
function musicTick(){
 if(!mus.ctx||mus.ctx.state!=='running')return;
 const now=mus.ctx.currentTime,dt=Math.min(.5,now-mus.lastTick||.1);mus.lastTick=now;
 musStep(now,dt);
 mus.level+=(musTarget()-mus.level)*musClamp(dt*1.5,0,1);
 mus.out.gain.setTargetAtTime(mus.level,now,.35);
}
function musStep(now,dt){
 const raw=musDanger();
 mus.danger+=(raw-mus.danger)*musClamp(dt*(raw>mus.danger?2.6:.5),0,1);
 mus.energy=mus.danger;
 // combat with hysteresis: enter above .4, leave once the danger has stayed low
 if(!mus.combat){if(raw>.4){mus.combat=true;mus.combatSince=now}}
 else if(raw<.15){if(!mus.calmSince)mus.calmSince=now;if(now-mus.calmSince>3.5){mus.combat=false;mus.calmSince=0}}
 else mus.calmSince=0;
 const boss=musBossNear(),mood=musMoodName();
 musWhalingStep(now);
 const want=mood==='win'?'finale':boss?'leviathan':mus.whaling?'whaling':mus.combat?(mood==='volcano'?'caldera':'hunted'):null;
 const cue=mus.cue,lookahead=(typeof document!=='undefined'&&document.hidden)?1.8:.5;
 if(cue){
  musFeed(cue,now+lookahead,mus.energy);
  const combatCue=!!cue.def.combat;
  if(want){
   // whaling fades straight in over the exploration music (and out of itself the same way); every
   // other change waits for the next bar line
   if(cue.id!==want&&!cue.stopAt){if(want==='whaling'||cue.def.whaling)musCrossfade(want,now);else musSwitch(want,now,true)}
  }else if(cue.def.whaling&&!cue.stopAt){
   // the ship is sunk or left behind: the battle cue fades out while the exploration music fades back in
   musRetire(cue,now,MUS_WHALING.back/4);mus.cue=null;mus.restUntil=now+.3;mus.nextFade=MUS_WHALING.back;
  }else if(combatCue&&!cue.stopAt){
   // the fight is over: let the cue breathe out at the next bar, then rest a moment
   const at=musBoundary(cue,now+.3,1);musRetire(cue,at,.9);mus.cue=null;mus.restUntil=at+6+Math.random()*6;mus.nextFade=2.8;
  }else if(!combatCue&&!cue.stopAt){
   if(cue.ended&&cue.endTime!==undefined&&now>cue.endTime-.05){mus.cue=null;mus.restUntil=cue.endTime+(mood==='menu'?1:26+Math.random()*44)}
   else if(mood==='menu'){
    // back to the main menu: the main theme returns at the next bar line
    if(cue.id!=='title')musSwitch('title',now,true);else cue.endless=true;
   }else if(cue.statement)musStatementStep(cue,mood,now);
   else{
    // the area changed: hand over on a bar line, but never within 30 s of the last change (no flip-flopping)
    const desired=musDesiredCue(mood);
    if(desired&&desired!==cue.id&&now-cue.start>MUS_DWELL)musSwitch(desired,now,false);
   }
  }
 }else if(want||now>=mus.restUntil||(mood==='surface'&&mus.last!=='title')){
  const id=want||musPick(mood,musRandom(mus.rng++*7919+(typeof worldSeed==='number'?worldSeed:1)));
  if(id)musBegin(id,now+.2);
 }
 // retire finished fades
 mus.fading=mus.fading.filter(f=>{
  if(now<f.until){musFeed(f.cue,now+lookahead,mus.energy);return true}
  for(const inst in f.cue.buses){try{f.cue.buses[inst].disconnect()}catch{}}
  try{f.cue.bus.disconnect();f.cue.sendBus.disconnect()}catch{}
  return false;
 });
 if(!want&&!mus.combat&&musHappyTrigger(now,mood))musStatement(now);
}
// ---- The happy statement ---------------------------------------------------------------------------------
// Finding a bright new place (a reef, a kelp forest), freeing Mote or answering a pod plays the first MUS_STATEMENT.bars
// bars of the main theme, then hands back to the area's own cue on a bar line. At most once per MUS_STATEMENT.cool seconds.
const MUS_STATEMENT={bars:8,cool:240},MUS_DWELL=30;
function musHappyTrigger(now,mood){
 if(mood==='menu'||mood==='win'||mood==='choir'||mood==='surface'||mood==='volcano')return false;
 if(mus.danger>.1||mus.whaling||now-mus.statementAt<MUS_STATEMENT.cool)return false;
 if(mus.override?.happy)return true;
 if(musSituationIs('happy',now)){mus.situation=null;return true}
 if(typeof moteStory!=='undefined'&&moteStory){
  if(moteStory.freeing>0){if(!mus.moteSeen){mus.moteSeen=true;return true}}else mus.moteSeen=false;
 }
 if(typeof mode==='undefined'||mode!=='play'||typeof p==='undefined'||p.y>=seaLevel-14)return false;
 const r=musRegion(),key=r.zone===2?'zone:kelp':(r.biome==='turtle'||r.biome==='kelp')?'biome:'+r.biome:'';
 if(!mus.seen){mus.seen=new Set();if(key)mus.seen.add(key);return false}
 if(key&&!mus.seen.has(key)){mus.seen.add(key);return true}
 return false;
}
function musStatement(now){
 mus.statementAt=now;
 if(mus.cue){if(mus.cue.id==='title'||mus.cue.stopAt)return;musSwitch('title',now,false)}
 else musBegin('title',now+.2);
 if(mus.cue)mus.cue.statement=true;
}
function musStatementStep(cue,mood,now){
 const end=cue.start+MUS_STATEMENT.bars*cue.compiled.bpb*cue.beatSec;
 if(now<end-6)return;
 const desired=SC_POOLS[mood]&&SC_POOLS[mood].includes('title')?'title':musDesiredCue(mood);
 if(!desired||desired==='title'){cue.statement=false;return}
 musSwitch(desired,now,false);
}
function musDesiredCue(mood){
 const pool=SC_POOLS[mood];if(!pool)return null;
 return pool.includes(mus.cue.id)?mus.cue.id:musPick(mood,musRandom(mus.rng++*104729));
}
function musBegin(id,t){
 const fade=mus.nextFade;mus.nextFade=0;
 mus.cue=musStartCue(id,t,fade?{fade}:undefined);mus.last=id;mus.plays++;
 if(musMoodName()==='menu'||SC_CUES[id].combat)mus.cue.endless=true;
}
function musSwitch(id,now,urgent){
 const old=mus.cue,at=musBoundary(old,now+(urgent?.25:1.5),urgent?1:4);
 musRetire(old,at,urgent?.55:1.2);
 mus.cue=musStartCue(id,at,{fade:urgent?.8:1.6});mus.last=id;mus.plays++;
 if(SC_CUES[id].combat||musMoodName()==='menu')mus.cue.endless=true;
}

// Crossfade now, off the bar grid: the old cue fades out (time constant out/4, about -35 dB after
// `out` seconds) while the new one ramps in over `inn` seconds. No gap, and the two never fight for
// the bus because each has its own gain.
function musCrossfade(id,now){
 const old=mus.cue,W=MUS_WHALING,leaving=!!old.def.whaling,out=leaving?W.back:W.out,inn=leaving?W.back*.7:W.inn;
 musRetire(old,now+.05,out/4);
 mus.cue=musStartCue(id,now+.15,{fade:inn});mus.last=id;mus.plays++;
 if(SC_CUES[id].combat)mus.cue.endless=true;
}

// ---- Stingers --------------------------------------------------------------------------------------------
function musicStinger(id){
 if(!mus.started||!mus.ctx||mus.ctx.state!=='running'||!SC_CUES[id])return;
 const now=mus.ctx.currentTime;
 if(now-mus.lastStinger<3.5&&id!=='death')return;
 mus.lastStinger=now;
 const t=now+.05,cue=musStartCue(id,t,{fade:.02});
 musFeed(cue,t+cue.loopSec+1,mus.energy);
 mus.fading.push({cue,until:t+cue.loopSec+8});
 const length=cue.loopSec;
 mus.duck.gain.setTargetAtTime(id==='death'?.2:.45,t,.05);
 mus.duck.gain.setTargetAtTime(1,t+length*.8,.8);
 if(id==='death'&&mus.cue){musRetire(mus.cue,t+.2,.5);mus.cue=null;mus.restUntil=t+length+10}
}

// ---- Lifecycle ---------------------------------------------------------------------------------------------
function startMusic(){
 if(mus.started||!audio||typeof audio.createGain!=='function'||typeof SC_CUES==='undefined')return;
 mus.started=true;
 try{
  musBuild(audio,(typeof masterLimiter!=='undefined'&&masterLimiter)||audio.destination);
  mus.lastTick=audio.currentTime;mus.restUntil=0;musHookInteract();
  mus.timer=setInterval(musicTick,100);
 }catch(error){mus.started=false;console.warn('Music unavailable:',error)}
}
function stopMusic(){
 clearInterval(mus.timer);mus.timer=0;
 try{mus.out?.gain.setTargetAtTime(0,mus.ctx.currentTime,.2)}catch{}
 mus.started=false;
}

// ---- Offline rendering (analysis and export) ---------------------------------------------------------------
// Renders `id` for `loops` passes plus a tail at a fixed energy (0..1) into an AudioBuffer.
async function musRenderCue(id,{loops=1,tail=5,energy=0,sampleRate=32000,only=null}={}){
 const def=SC_CUES[id],compiled=musCompiled(id),beatSec=60/def.bpm;
 const seconds=compiled.beats*beatSec*loops+tail+.1;
 const ctx=new OfflineAudioContext(2,Math.ceil(seconds*sampleRate),sampleRate);
 const limiter=ctx.createDynamicsCompressor();
 limiter.threshold.value=-12;limiter.knee.value=14;limiter.ratio.value=5;limiter.attack.value=.006;limiter.release.value=.22;
 limiter.connect(ctx.destination);
 const saved={ctx:mus.ctx,out:mus.out,dry:mus.dry,wet:mus.wet,reverb:mus.reverb,duck:mus.duck,vib:mus.vib,noise:mus.noise,active:mus.active};
 try{
  musBuild(ctx,limiter);mus.out.gain.value=.7;mus.active=0;
  const cue=musStartCue(id,.1,{fade:.01});
  cue.maxLoops=loops;cue.endless=false;cue.only=only;
  musFeed(cue,seconds+10,energy,{offline:true});
  return await ctx.startRendering();
 }finally{
  Object.assign(mus,saved);
 }
}

// Browsers only allow sound after a gesture. Unlock on the first click or key
// press anywhere (including the main menu), so the title theme can play there.
if(typeof window!=='undefined'&&window.addEventListener){
 const unlock=()=>{
  window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('keydown',unlock,true);
  try{
   if(!audio&&window.AudioContext)audio=new AudioContext();
   audio?.resume().then(startAmbience).catch(()=>{});
  }catch(error){}
 };
 window.addEventListener('pointerdown',unlock,true);window.addEventListener('keydown',unlock,true);
}
