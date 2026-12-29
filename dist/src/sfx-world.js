'use strict';
// =============================================================================
//  SFX WORLD: environment sound definitions (loaded after sfx.js; the game-state driver is sfx-world-tick.js)
//
//  Everything is synthesised with the global `dsp` library (src/sfx-dsp.js) and registered with sfxRegister().
//  Four families:
//    BEDS      long seamless stereo loops (bus 'amb', non-positional) that crossfade by depth, biome, ecology zone,
//              time of day and place: sunlit, twilight, abyss, trench, turtle reef, kelp grounds, shark waters,
//              night plankton, hunting ground, wreck field, glass sponge, ember vents, above-water sea, harbour,
//              city, tunnel, nursery reef, current and vegetation rustle.
//    EMITTERS  mono loops for positional sources (vents, lava, calderas, lanterns, lighthouse, glow beds, kelp, hulls,
//              arches, cities, pumps, docks, buoys, flotsam, tide pools, shore surf, whales, schools, jellies, mussels,
//              ships, turtles, the light suit's lamp).
//    EVENTS    one-shots: whale calls (blue, fin, humpback song, sperm clicks), blows, gulls, ship horns, bells, ice, hull
//              groans, splashes, sonar, plankton, shrimp, tunnel drips, door grinding, pressure creaks and the old
//              foley names (surfaceWash, cityPump, deepRumble, vent, pumpClank, hullTick, cableCrackle, freightCreak,
//              vaultToll, whaleCall, whaleBlow, clamOpen, eruption) redone at AAA quality.
//  Loops are seamless by construction: noise layers are rendered longer and folded with an equal-power crossfade, tones
//  have whole cycles per loop, and scattered events wrap around the end.
// =============================================================================
const WS_TAU=Math.PI*2;
const wsDefs=[];
function wsDef(name,spec){wsDefs.push([name,spec]);}
function wsSub(rng){return dsp.rng(Math.floor(rng()*4294967294)+1);}
// Smooth random amplitude curve in [1-depth,1]: a few incommensurate sines.
function wsMod(n,rng,rate,depth,k){
 k=k||3;
 const R=dsp.rate,out=new Float32Array(n),f=[],ph=[],w=[],step=48;let sw=0;
 for(let j=0;j<k;j++){f.push(rate*(.6+rng()*.9)*(1+j*.83));ph.push(rng()*WS_TAU);const a=1/(1+j*.7);w.push(a);sw+=a;}
 // Evaluated every `step` samples and interpolated: the curves are slow, the saving is large.
 let prev=0,next=0;
 const at=i=>{let v=0;const t=i/R;for(let j=0;j<k;j++)v+=w[j]*Math.sin(WS_TAU*f[j]*t+ph[j]);return 1-depth*(.5-.5*v/sw);};
 prev=at(0);
 for(let i=0;i<n;i+=step){
  next=at(i+step);
  const m=Math.min(step,n-i);
  for(let q=0;q<m;q++)out[i+q]=prev+(next-prev)*q/step;
  prev=next;
 }
 return out;
}
function wsMul(buf,mod){const n=Math.min(buf.length,mod.length);for(let i=0;i<n;i++)buf[i]*=mod[i];return buf;}
// Equal-power fold of an extended render (n+x samples) into a seamless loop of n samples.
function wsFold(ext,n,x){
 const out=new Float32Array(n);
 for(let i=0;i<n;i++)out[i]=ext[i];
 for(let i=0;i<x;i++){const a=(i+.5)/x*Math.PI/2;out[i]=ext[i]*Math.sin(a)+ext[n+i]*Math.cos(a);}
 return out;
}
// Add `src` into `dst` at t seconds, wrapping around the end of the loop.
function wsWrap(dst,src,t,g){
 const n=dst.length,s0=Math.round(t*dsp.rate)%n,k=g==null?1:g;
 for(let i=0;i<src.length;i++)dst[(s0+i)%n]+=src[i]*k;
}
// Poisson-scattered events; make(rng,index) returns a mono buffer (or null).
function wsScatter(dst,rng,rate,make){
 const sec=dst.length/dsp.rate;
 let t=-Math.log(1-rng())/rate,i=0;
 while(t<sec){const b=make(rng,i++);if(b)wsWrap(dst,b,t);t+=-Math.log(1-rng())/rate;}
}
// Add a continuous layer scaled to a target rms.
function wsLayer(dst,rms,fn){
 const t=new Float32Array(dst.length);fn(t);
 const r=dsp.rms(t);
 if(r>1e-9){const g=rms/r;for(let i=0;i<dst.length;i++)dst[i]+=t[i]*g;}
}
// A pure tone with whole cycles per loop (so the seam is exact), optional slow amplitude modulation (also whole cycles).
function wsTone(dst,sec,f,a,am,depth,ph){
 const R=dsp.rate,n=dst.length,fs=Math.max(1,Math.round(f*sec))/sec,ms=am?Math.max(1,Math.round(am*sec))/sec:0,p0=ph||0,d=depth||0;
 for(let i=0;i<n;i++){
  const t=i/R;let v=Math.sin(WS_TAU*fs*t+p0);
  if(ms)v*=1-d+d*(.5+.5*Math.sin(WS_TAU*ms*t+p0*.7));
  dst[i]+=v*a;
 }
}
function wsLoop(sec,o,rng){
 const R=dsp.rate,n=Math.round(sec*R),x=Math.round((o.xf||1.2)*R);
 let out;
 if(o.noise){const ext=new Float32Array(n+x);o.noise(ext,sec+(o.xf||1.2),wsSub(rng));wsHp(ext,16);out=wsFold(ext,n,x);}
 else out=new Float32Array(n);
 if(o.tonal)o.tonal(out,sec,wsSub(rng));
 if(o.events)o.events(out,sec,wsSub(rng));
 return out;
}
function wsLevel(buf,target,peak){
 const chans=Array.isArray(buf)?buf:[buf];
 let e=0,n=0;
 for(const c of chans){for(let i=0;i<c.length;i++)e+=c[i]*c[i];n+=c.length;}
 const rms=Math.sqrt(e/Math.max(1,n)),g=rms>1e-9?target/rms:1,cap=peak||.95,knee=cap*.6;
 // Scale to the target loudness, then soft-limit: sparse peaks (bubbles, clangs) are tamed without shrinking the whole bed.
 for(const c of chans)for(let i=0;i<c.length;i++){
  let x=c[i]*g;const a=x<0?-x:x;
  if(a>knee){const y=knee+(cap-knee)*Math.tanh((a-knee)/(cap-knee));x=x<0?-y:y;}
  c[i]=x;
 }
 return buf;
}
// DC and sub-sonic cleanup (a one-pole high pass) so layers of brown noise never drift the loop.
function wsHp(buf,f){dsp.filter(buf,{type:'highpass',f:f||18,q:.6});return buf;}
function wsBed(name,sec,o){
 wsDef(name,{dur:sec,variants:1,bus:'amb',loop:true,loopFade:0,rate:o.rate||16000,warm:!!o.warm,stereo:true,range:0,gain:o.gain==null?1:o.gain,priority:o.priority==null?1:o.priority,maxVoices:1,
  synth(rng){
   const make=r=>wsLoop(sec,o,r);
   const out=[make(wsSub(rng)),make(wsSub(rng))];
   if(o.share){for(let i=0;i<out[0].length;i++){const m=(out[0][i]+out[1][i])*.5*o.share;out[0][i]=out[0][i]*(1-o.share*.5)+m;out[1][i]=out[1][i]*(1-o.share*.5)+m;}}
   wsLevel(out,o.level||.08);
   return out;
  }});
}
function wsEmitter(name,sec,o){
 wsDef(name,{dur:sec,variants:o.variants||1,bus:'amb',loop:true,loopFade:0,rate:o.rate||16000,stereo:false,range:o.range||60,gain:o.gain==null?1:o.gain,priority:o.priority==null?2:o.priority,maxVoices:o.maxVoices||4,
  synth(rng){const out=wsLoop(sec,o,wsSub(rng));wsLevel(out,o.level||.1);return out;}});
}
// ---- small event builders (mono buffers) ----------------------------------------------------------------------------
const wsE={
 bell(f,dec,a,mode,g){const b=dsp.buf(dec*1.25+.05);dsp.modal(b,{f,mode:mode||'bell',decay:dec,a,rng:g});return b;},
 drip(f,a){const b=dsp.buf(.3);dsp.bubble(b,{f,rise:1.15,tau:.012,a});return b;},
 bub(f,a,tau){const b=dsp.buf(.35);dsp.bubble(b,{f,tau:tau||.02,a,rise:.7});return b;},
 thump(f0,f1,dur,a){const b=dsp.buf(dur);dsp.osc(b,{f:[f0,f1],a,env:dur/4});return b;},
 tick(f,a,len){const b=dsp.buf((len||.012)+.01);dsp.click(b,{f,len:len||.012,a});return b;},
 puff(dur,f0,f1,a,g,color){const b=dsp.buf(dur);dsp.fnoise(b,{type:'lowpass',f:[f0,f1],q:.7,color:color||'pink',a,env:'fall',rng:g});return b;},
 // A strained creak: sawtooth sweep with rough amplitude, resonantly filtered.
 creak(g,dur,f0,f1,a,bp,rough){
  const b=dsp.buf(dur);
  dsp.osc(b,{type:'saw',f:[f0,f1],a:1,env:'swell'});
  dsp.tremolo(b,{rate:rough||(13+g()*12),depth:.7});
  dsp.filter(b,{type:'bandpass',f:[bp,bp*(.8+g()*.5)],q:2.4});
  dsp.norm(b,a);
  return b;
 },
 snap(g,a){const b=dsp.buf(.02);dsp.click(b,{f:2800+g()*3200,len:.004,a});return b;}
};
// Pentatonic-ish pitches for glassy chimes.
const wsPenta=[1,1.125,1.25,1.5,1.667,2];
// =============================================================================================================
//  BEDS
// =============================================================================================================
// Sunlit shallows: soft water body, shimmering caustic crackle, surf swells overhead.
wsBed('bedSunlit',12,{warm:true,level:.085,share:.3,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:850,q:.55,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.11,.55));});
  wsLayer(b,.045,x=>{dsp.fnoise(x,{type:'lowpass',f:420,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.15,.8));});
  wsLayer(b,.014,x=>{dsp.fnoise(x,{type:'highpass',f:3200,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.4,.85,4));});
 },
 tonal(b,sec){wsTone(b,sec,58,.012,.083,.6);},
 events(b,sec,g){wsScatter(b,g,16,r=>{const c=dsp.buf(.04);dsp.grains(c,{rate:300,kind:'tick',f:[3000,7500],len:[.001,.003],amp:[.2,.7],env:'swell',a:.9,rng:r});return c;});
  wsScatter(b,g,.5,r=>wsE.bub(900+r()*900,.03,.01));}
});
// Twilight: a mid-water hush with distant bubbles and a slow breath.
wsBed('bedTwilight',12,{warm:true,level:.08,share:.4,
 noise(b,sec,g){
  wsLayer(b,.06,x=>{dsp.fnoise(x,{type:'lowpass',f:260,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.09,.45));});
  wsLayer(b,.022,x=>{dsp.fnoise(x,{type:'bandpass',f:520,q:.9,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.07,.8));});
 },
 tonal(b,sec){wsTone(b,sec,71,.02,.167,.5);wsTone(b,sec,106.5,.012,.25,.6,1.3);},
 events(b,sec,g){wsScatter(b,g,.5,r=>wsE.bub(300+r()*500,.05,.03));wsScatter(b,g,.12,r=>wsE.bell(180+r()*120,1.2,.03,'bowl',r));}
});
// Abyss: pressure, slow creaks.
wsBed('bedAbyss',14,{warm:true,level:.085,share:.5,
 noise(b,sec,g){
  wsLayer(b,.07,x=>{dsp.fnoise(x,{type:'lowpass',f:110,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.07,.5));});
  wsLayer(b,.012,x=>{dsp.fnoise(x,{type:'bandpass',f:240,q:1.2,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.05,.9));});
 },
 tonal(b,sec){wsTone(b,sec,38,.04,.143,.4);wsTone(b,sec,38.7,.035,.071,.5,.8);wsTone(b,sec,57,.015,.214,.7,2.1);},
 events(b,sec,g){
  wsScatter(b,g,.11,r=>wsE.creak(r,1.2+r()*1.2,38+r()*30,32+r()*15,.09,170+r()*60,9+r()*8));
  wsScatter(b,g,.16,r=>wsE.tick(700+r()*400,.025,.01));
 }
});
// Trench: infrasonic moans and pressure ticks.
wsBed('bedTrench',16,{level:.08,share:.6,
 noise(b,sec,g){
  wsLayer(b,.06,x=>{dsp.fnoise(x,{type:'lowpass',f:70,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.05,.6));});
  wsLayer(b,.01,x=>{dsp.fnoise(x,{type:'bandpass',f:130,q:1.5,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.04,.9));});
 },
 tonal(b,sec){wsTone(b,sec,27,.03,.125,.5);wsTone(b,sec,54,.035,.188,.6,1.1);wsTone(b,sec,81.5,.012,.0625,.7,.4);},
 events(b,sec,g){
  wsScatter(b,g,.075,r=>{const c=dsp.buf(5);dsp.formant(c,{f0:[44+r()*8,34+r()*6],vowel:['o','u'],size:.3,breath:.2,a:.22,env:'swell',rng:r});return c;});
  wsScatter(b,g,.2,r=>wsE.tick(500+r()*300,.03,.012));
 }
});
// Turtle reef: gentle bubbling, snapping shrimp, soft chimes.
wsBed('bedTurtle',14,{level:.075,share:.25,
 noise(b,sec,g){
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'bandpass',f:700,q:.5,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.5));});
  wsLayer(b,.025,x=>{dsp.fnoise(x,{type:'lowpass',f:250,color:'brown',env:'flat',rng:g});});
  wsLayer(b,.03,x=>{dsp.bubbles(x,{rate:[4,7],fmin:500,fmax:2200,a:1,rng:g});});
 },
 tonal(b,sec){wsTone(b,sec,196,.006,.143,.6);},
 events(b,sec,g){
  wsScatter(b,g,.5,r=>{const c=dsp.buf(.5);for(let k=0;k<2+Math.floor(r()*5);k++)dsp.click(c,{t:k*(.01+r()*.05),f:3000+r()*3000,len:.004,a:.06+r()*.05});return c;});
  wsScatter(b,g,.32,r=>wsE.bell(440*wsPenta[Math.floor(r()*6)]*(r()<.5?2:4),.7,.022,'glass',r));
 }
});
// Kelp grounds: swaying creak, rustle, wooden groans.
wsBed('bedKelp',14,{level:.08,share:.3,
 noise(b,sec,g){
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:320,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.12,.5));});
  wsLayer(b,.032,x=>{dsp.fnoise(x,{type:'bandpass',f:2400,q:.8,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.22,.9,4));});
 },
 events(b,sec,g){
  wsScatter(b,g,.2,r=>wsE.creak(r,.7+r()*.8,70+r()*40,90+r()*50,.07,260+r()*160));
  wsScatter(b,g,.14,r=>wsE.bell(95+r()*90,.9,.06,'wood',r));
  wsScatter(b,g,.4,r=>wsE.bub(500+r()*600,.03,.02));
 }
});
// Shark waters: sparse, tense low pulses and distant sonar pings.
wsBed('bedShark',16,{level:.07,share:.5,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'lowpass',f:190,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.08,.5));});
 },
 tonal(b,sec){wsTone(b,sec,49,.03,.0625,.5);wsTone(b,sec,73.5,.01,.125,.8,.9);},
 events(b,sec,g){
  // A heartbeat every ~3.2 s that fades in and out across the loop.
  for(let t=.3,k=0;t<sec;t+=3.2,k++){
   const a=.16*(.55+.45*Math.sin(k*1.7+1));
   wsWrap(b,wsE.thump(60,38,.4,a),t);wsWrap(b,wsE.thump(54,36,.35,a*.6),t+.34);
  }
  wsScatter(b,g,.1,r=>{const c=dsp.buf(2.4);dsp.osc(c,{f:[1850+r()*300,1790+r()*300],a:.05,env:.28});dsp.echo(c,{time:.55,fb:.4,mix:.5,damp:.5});return c;});
 }
});
// Night plankton: soft sparkling tinkles over a faint high shimmer.
wsBed('bedPlankton',12,{level:.05,share:.15,
 noise(b,sec,g){
  wsLayer(b,.02,x=>{dsp.fnoise(x,{type:'highpass',f:5200,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.13,.9));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'bandpass',f:900,q:.6,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.09,.6));});
 },
 events(b,sec,g){wsScatter(b,g,3.2,r=>wsE.bell(2400*wsPenta[Math.floor(r()*6)]*(r()<.3?.5:1),.28+r()*.3,.05+r()*.05,'glass',r));}
});
// Hunting ground: dissonant low drone, creeping tension.
wsBed('bedHunting',14,{level:.07,share:.5,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'lowpass',f:160,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.06,.6));});
  wsLayer(b,.012,x=>{dsp.fnoise(x,{type:'bandpass',f:800,q:2,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.05,.95));});
 },
 tonal(b,sec){wsTone(b,sec,55,.03,.143,.5);wsTone(b,sec,58.3,.03,.071,.5,1.2);wsTone(b,sec,116,.012,.1,.8,.3);wsTone(b,sec,123.5,.01,.143,.8,2.4);},
 events(b,sec,g){wsScatter(b,g,.12,r=>wsE.creak(r,1.4+r()*1.4,110+r()*60,160+r()*100,.045,600+r()*400,5+r()*5));}
});
// Wreck field: metal creaks and drips.
wsBed('bedWreck',14,{level:.07,share:.3,
 noise(b,sec,g){wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'lowpass',f:230,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.08,.5));});},
 tonal(b,sec){wsTone(b,sec,62,.018,.143,.5);wsTone(b,sec,93.1,.007,.071,.7,.5);},
 events(b,sec,g){
  wsScatter(b,g,.22,r=>wsE.bell(120+r()*220,1.6,.1,'metal',r));
  wsScatter(b,g,.17,r=>wsE.creak(r,.9+r()*1.2,160+r()*140,120+r()*90,.07,420+r()*300));
  wsScatter(b,g,.5,r=>wsE.drip(1200+r()*1300,.06));
 }
});
// Glass sponge beds: sparse glass tinkles in an airy hush.
wsBed('bedGlass',14,{level:.045,share:.2,
 noise(b,sec,g){wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'bandpass',f:4800,q:.5,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.9));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:300,color:'brown',env:'flat',rng:g});});},
 events(b,sec,g){wsScatter(b,g,1.25,r=>wsE.bell(1800*Math.pow(2,r()*1.6),.7+r()*.6,.07,'glass',r));}
});
// Ember vents: sub rumble, steam hiss, lava gurgles and crackles.
wsBed('bedEmber',14,{level:.085,share:.4,
 noise(b,sec,g){
  wsLayer(b,.07,x=>{dsp.fnoise(x,{type:'lowpass',f:75,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.09,.7));});
  wsLayer(b,.02,x=>{dsp.fnoise(x,{type:'highpass',f:3500,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.17,.8));});
  wsLayer(b,.02,x=>{dsp.grains(x,{rate:5,kind:'crackle',f:[800,2600],len:[.004,.02],amp:[.3,1],env:'flat',rng:g});});
 },
 events(b,sec,g){wsScatter(b,g,.9,r=>wsE.bub(110+r()*260,.14,.06));wsScatter(b,g,.07,r=>wsE.puff(2.2,200,60,.35,r,'brown'));}
});
// Above the water: lapping waves, wind, the odd slap.
wsBed('bedAirSea',16,{warm:true,level:.09,share:.35,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:[500,900],q:.5,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.17,.85));});
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:700,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.26,.9));});
  wsLayer(b,.022,x=>{dsp.fnoise(x,{type:'bandpass',f:[1700,2300],q:3,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.06,.95));});
 },
 events(b,sec,g){wsScatter(b,g,.4,r=>wsE.puff(.7,900,250,.22,r));wsScatter(b,g,.6,r=>wsE.bub(700+r()*1300,.025,.01));}
});
// Harbour: wood creak, rope, slosh, clinking.
wsBed('bedHarbour',14,{level:.075,share:.25,
 noise(b,sec,g){
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:520,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.2,.8));});
  wsLayer(b,.012,x=>{dsp.fnoise(x,{type:'bandpass',f:1500,q:.8,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.3,.9));});
 },
 events(b,sec,g){
  wsScatter(b,g,.3,r=>wsE.creak(r,.8+r()*.9,80+r()*60,100+r()*60,.09,300+r()*200));
  wsScatter(b,g,.45,r=>wsE.bell(500+r()*400,.35,.04,'metal',r));
  wsScatter(b,g,.2,r=>wsE.bell(140+r()*60,.4,.08,'wood',r));
 }
});
// The city: pump throb, machine hum, cable buzz, clangs, drips.
wsBed('bedCity',12,{warm:true,level:.085,share:.3,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:220,q:.9,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.4));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:140,color:'brown',env:'flat',rng:g});});
 },
 tonal(b,sec){wsTone(b,sec,50,.045,.9167,.6);wsTone(b,sec,100,.02,.9167,.5,.6);wsTone(b,sec,150,.008,.0833,.6,1);wsTone(b,sec,120,.006,7.5,.6,.2);},
 events(b,sec,g){
  for(let t=.2;t<sec-.5;t+=1.09){wsWrap(b,wsE.thump(70,44,.3,.09),t);wsWrap(b,wsE.puff(.22,700,250,.05,g),t+.04);}
  wsScatter(b,g,.16,r=>wsE.bell(100+r()*130,.8,.08,'metal',r));
  wsScatter(b,g,.4,r=>wsE.drip(900+r()*1200,.05));
  wsScatter(b,g,.08,r=>wsE.puff(1.4,3200,1500,.05,r,'white'));
 }
});
// Tunnels: dark low drone, breathing air resonance, long echoing drips and rock creaks.
wsBed('bedTunnel',14,{level:.08,share:.55,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'lowpass',f:150,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.06,.6));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'bandpass',f:[320,420],q:1.1,color:'pink',env:'flat',rng:g});dsp.comb(x,{delay:.0165,fb:.78,mix:.7});wsMul(x,wsMod(x.length,g,.07,.85));});
 },
 tonal(b,sec){wsTone(b,sec,45,.03,.0714,.5);wsTone(b,sec,67.5,.014,.143,.7,1.6);},
 events(b,sec,g){
  wsScatter(b,g,.3,r=>{const c=dsp.buf(3);dsp.mix(c,wsE.drip(900+r()*900,.14));dsp.mix(c,wsE.bell(1700+r()*800,.12,.08,'glass',r));dsp.echo(c,{time:.19+r()*.1,fb:.5,mix:.6,damp:.4});return c;});
  wsScatter(b,g,.09,r=>wsE.creak(r,1.2+r()*1.2,60+r()*30,48+r()*20,.1,190+r()*90,7+r()*5));
 }
});
// The nursery reef: warm, calm, golden: soft chord, tiny bubbles, quiet water.
wsBed('bedTutorial',12,{warm:true,level:.07,share:.2,
 noise(b,sec,g){
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'bandpass',f:800,q:.5,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.4));});
  wsLayer(b,.02,x=>{dsp.bubbles(x,{rate:[3,5],fmin:600,fmax:2000,a:1,rng:g});});
 },
 tonal(b,sec){
  // A warm open fifth and sixth: D3, A3, B3 with slow breathing.
  wsTone(b,sec,146.8,.03,.0833,.5);wsTone(b,sec,220,.022,.1667,.5,1.1);wsTone(b,sec,247,.012,.0833,.6,2.2);wsTone(b,sec,293.7,.006,.25,.7,.5);
 },
 events(b,sec,g){wsScatter(b,g,.3,r=>wsE.bell(587*wsPenta[Math.floor(r()*6)],1.1,.025,'glass',r));}
});
// Currents: a broadband rush with turbulent flutter.
wsBed('bedCurrent',10,{level:.1,share:.2,
 noise(b,sec,g){
  wsLayer(b,.07,x=>{dsp.fnoise(x,{type:'bandpass',f:620,q:.45,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.35,.5,4));});
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'lowpass',f:200,color:'brown',env:'flat',rng:g});});
  wsLayer(b,.02,x=>{dsp.fnoise(x,{type:'highpass',f:2000,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.8,.8,4));});
 }
});
// Brushing through seagrass or kelp: close, muffled rustle.
wsBed('bedRustle',8,{level:.08,share:.4,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:1900,q:.6,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,1.3,.85,4));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:600,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.7,.7));});
 },
 events(b,sec,g){wsScatter(b,g,6,r=>{const c=dsp.buf(.06);dsp.fnoise(c,{type:'bandpass',f:2500+r()*2500,q:1.5,color:'white',a:.6,env:'fall',rng:r});return c;});}
});
// =============================================================================================================
//  EMITTERS (mono loops, positional)
// =============================================================================================================
// Hydrothermal vent plume: bubbling column, steam hiss and a deep rumble.
wsEmitter('ventPlume',10,{level:.11,range:70,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.bubbles(x,{rate:[12,18],fmin:260,fmax:1500,a:1,rng:g});});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'highpass',f:2400,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.3,.6));});
  wsLayer(b,.06,x=>{dsp.fnoise(x,{type:'lowpass',f:95,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.25,.5));});
 },
 events(b,sec,g){wsScatter(b,g,.5,r=>wsE.bub(130+r()*200,.12,.05));}
});
// Lava rock: sizzle, crackle, slow glops.
wsEmitter('lavaSizzle',9,{rate:24000,level:.1,range:55,
 noise(b,sec,g){
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'highpass',f:3000,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.5,.7,4));});
  wsLayer(b,.05,x=>{dsp.grains(x,{rate:30,kind:'crackle',f:[1200,5000],len:[.003,.012],amp:[.3,1],env:'flat',rng:g});});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:130,color:'brown',env:'flat',rng:g});});
 },
 events(b,sec,g){wsScatter(b,g,1.1,r=>wsE.bub(100+r()*220,.18,.07));}
});
// Caldera: continuous sub-bass rumble with slow swells and falling rock.
wsEmitter('calderaRumble',14,{level:.13,range:170,gain:1,
 noise(b,sec,g){
  wsLayer(b,.09,x=>{dsp.fnoise(x,{type:'lowpass',f:60,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.12,.7));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:240,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.2,.95));});
 },
 tonal(b,sec){wsTone(b,sec,31,.05,.143,.6);wsTone(b,sec,46,.03,.0714,.7,1.5);},
 events(b,sec,g){wsScatter(b,g,.4,r=>wsE.puff(1.2,500,120,.12,r,'brown'));wsScatter(b,g,.8,r=>wsE.tick(300+r()*200,.05,.02));}
});
// Lantern: faint electrical buzz over a glass ring.
wsEmitter('lanternBuzz',8,{level:.05,range:22,
 tonal(b,sec){wsTone(b,sec,100,.04,.5,.3);wsTone(b,sec,200,.025,1,.4,.7);wsTone(b,sec,300,.012,0.5,.5,1.4);wsTone(b,sec,2400,.0035,.5,.8,.4);},
 noise(b,sec,g){wsLayer(b,.012,x=>{dsp.fnoise(x,{type:'bandpass',f:3000,q:2,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.7,.9,4));});},
 events(b,sec,g){wsScatter(b,g,.5,r=>{const c=dsp.buf(.05);dsp.grains(c,{rate:400,kind:'tick',f:[2500,6000],len:[.001,.002],amp:[.3,1],env:'swell',a:.5,rng:r});return c;});}
});
// Lighthouse mechanism: turning gears, motor hum.
wsEmitter('lighthouseHum',10,{level:.1,range:240,
 noise(b,sec,g){wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'bandpass',f:180,q:1.2,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.4));});},
 tonal(b,sec){wsTone(b,sec,82.4,.05,.1,.3);wsTone(b,sec,123.6,.03,.2,.4,.9);wsTone(b,sec,247,.008,.3,.5,.2);},
 events(b,sec,g){for(let t=.1;t<sec;t+=.625)wsWrap(b,wsE.tick(900,.03,.01),t);}
});
// Glow beds: crystalline shimmer.
wsEmitter('glowShimmer',10,{rate:24000,level:.06,range:42,
 noise(b,sec,g){wsLayer(b,.02,x=>{dsp.fnoise(x,{type:'bandpass',f:5200,q:.6,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.2,.9));});},
 tonal(b,sec){wsTone(b,sec,880,.006,.2,.8);wsTone(b,sec,1320,.004,.3,.8,1);},
 events(b,sec,g){wsScatter(b,g,2.4,r=>wsE.bell(2000*Math.pow(2,r()*1.7),.5+r()*.5,.08,'glass',r));}
});
// Kelp forest: swaying creak and rustle.
wsEmitter('kelpSway',10,{rate:24000,level:.1,range:48,
 noise(b,sec,g){
  wsLayer(b,.045,x=>{dsp.fnoise(x,{type:'bandpass',f:2000,q:.7,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.25,.85,4));});
  wsLayer(b,.035,x=>{dsp.fnoise(x,{type:'lowpass',f:300,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.15,.7));});
 },
 events(b,sec,g){wsScatter(b,g,.3,r=>wsE.creak(r,.8+r()*.8,75+r()*40,95+r()*50,.07,260+r()*160));}
});
// Shipwreck or sub hull: resonant drone, creak, drips and metal ticks.
wsEmitter('hullDrone',12,{level:.1,range:55,
 noise(b,sec,g){wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:200,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.6));});},
 tonal(b,sec){wsTone(b,sec,58,.03,.1667,.5);wsTone(b,sec,87.2,.014,.0833,.7,1.2);wsTone(b,sec,133,.006,.25,.7,.4);},
 events(b,sec,g){
  wsScatter(b,g,.22,r=>wsE.creak(r,1+r()*1.2,150+r()*130,110+r()*80,.09,420+r()*300));
  wsScatter(b,g,.5,r=>wsE.drip(1100+r()*1300,.07));
  wsScatter(b,g,.3,r=>wsE.bell(300+r()*500,.4,.05,'metal',r));
 }
});
// Spire or arch: resonant water-through-stone tones with a slow gust and an echo.
wsEmitter('windTone',10,{level:.1,range:48,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:[380,430],q:22,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.12,.9));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'bandpass',f:[570,610],q:26,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.09,.95));});
  wsLayer(b,.025,x=>{dsp.fnoise(x,{type:'lowpass',f:160,color:'brown',env:'flat',rng:g});});
 }
});
// City machinery: a harmonic hum with a pump throb.
wsEmitter('cityHum',10,{level:.1,range:75,
 noise(b,sec,g){wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'bandpass',f:260,q:1,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.1,.4));});},
 tonal(b,sec){wsTone(b,sec,50,.05,1.1,.5);wsTone(b,sec,100,.03,1.1,.5,.5);wsTone(b,sec,150,.012,.1,.6,1);wsTone(b,sec,60,.006,6,.5,.3);},
 events(b,sec,g){wsScatter(b,g,.15,r=>wsE.bell(110+r()*120,.9,.07,'metal',r));wsScatter(b,g,.4,r=>wsE.drip(900+r()*1100,.05));}
});
// A single pump: heavy rhythmic chug.
wsEmitter('pumpThrum',9,{level:.14,range:60,
 noise(b,sec,g){wsLayer(b,.025,x=>{dsp.fnoise(x,{type:'lowpass',f:200,color:'brown',env:'flat',rng:g});});},
 tonal(b,sec){wsTone(b,sec,41,.04,.9,.3);},
 events(b,sec,g){for(let t=.1;t<sec-.2;t+=.9){wsWrap(b,wsE.thump(78,42,.34,.4),t);wsWrap(b,wsE.puff(.3,800,200,.12,g),t+.03);wsWrap(b,wsE.thump(66,40,.3,.22),t+.42);}}
});
// Docks and moored boats: wood creak, rope strain, water slap.
wsEmitter('dockCreak',12,{level:.1,range:36,
 noise(b,sec,g){wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:500,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.2,.85));});},
 events(b,sec,g){
  wsScatter(b,g,.35,r=>wsE.creak(r,.7+r()*.9,80+r()*60,105+r()*60,.1,300+r()*200));
  wsScatter(b,g,.35,r=>wsE.bell(130+r()*70,.35,.09,'wood',r));
  wsScatter(b,g,.5,r=>wsE.puff(.35,900,300,.1,r));
 }
});
// Buoy bell: irregular clinks that follow the swell, in two groups per loop.
wsEmitter('buoyBell',16,{level:.12,range:95,
 noise(b,sec,g){wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:450,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.15,.85));});},
 events(b,sec,g){
  for(const base of [1.1,9.2]){
   let t=base;
   for(let k=0;k<2+Math.floor(g()*3);k++){wsWrap(b,wsE.bell(498*(1+(g()-.5)*.02),2.6,.35*(.6+.4*g()),'bell',g),t);t+=.9+g()*1.6;}
  }
 }
});
// Flotsam bobbing: lapping and the knock of wood.
wsEmitter('flotsamSlosh',8,{level:.09,range:32,
 noise(b,sec,g){wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:700,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.3,.9));});},
 events(b,sec,g){wsScatter(b,g,.35,r=>wsE.bell(170+r()*60,.2,.1,'wood',r));wsScatter(b,g,1,r=>wsE.bub(600+r()*800,.04,.012));}
});
// Tide pool: trickle and drips.
wsEmitter('tidePool',8,{rate:24000,level:.08,range:26,
 noise(b,sec,g){wsLayer(b,.04,x=>{dsp.bubbles(x,{rate:[9,14],fmin:800,fmax:2800,tau:.008,a:1,rng:g});});
  wsLayer(b,.012,x=>{dsp.fnoise(x,{type:'highpass',f:4000,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.3,.8));});},
 events(b,sec,g){wsScatter(b,g,.8,r=>wsE.drip(1200+r()*1600,.1));}
});
// Island shore: waves that build, crash, hiss and drain back, twice per loop.
wsEmitter('surfBreak',14,{level:.13,range:130,
 noise(b,sec,g){
  const n=b.length,R=dsp.rate,cycle=n/2;
  const crash=new Float32Array(n),foam=new Float32Array(n),low=new Float32Array(n);
  dsp.fnoise(crash,{type:'bandpass',f:[500,1500],q:.5,color:'pink',env:'flat',rng:g});
  dsp.fnoise(foam,{type:'highpass',f:2800,color:'white',env:'flat',rng:g});
  dsp.fnoise(low,{type:'lowpass',f:260,color:'brown',env:'flat',rng:g});
  for(let i=0;i<n;i++){
   const u=((i%cycle)/cycle),swell=u<.35?Math.pow(u/.35,2):Math.exp(-(u-.35)*3.2),froth=u<.3?0:Math.min(1,(u-.3)/.12)*Math.exp(-(u-.3)*3.2);
   b[i]=crash[i]*swell*1.1+foam[i]*froth*.5+low[i]*(.35+.65*swell)*.8;
  }
 },
 events(b,sec,g){wsScatter(b,g,3,r=>wsE.bub(900+r()*1800,.03,.008));}
});
// A swimming whale: slow breathing wash and the heavy beat of the flukes.
wsEmitter('whaleSwim',10,{level:.14,range:130,
 noise(b,sec,g){
  wsLayer(b,.08,x=>{dsp.fnoise(x,{type:'lowpass',f:130,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.17,.6));});
  wsLayer(b,.025,x=>{dsp.fnoise(x,{type:'bandpass',f:320,q:.7,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.2,.9));});
 },
 tonal(b,sec){wsTone(b,sec,24,.03,.2,.5);}
});
// A fish school: a flutter of tails, soft and busy; the swordfish version is sparser and sharper.
wsEmitter('schoolSwish',8,{rate:24000,level:.09,range:48,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:1700,q:.8,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,1.4,.8,4));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:380,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.4,.6));});
 },
 events(b,sec,g){wsScatter(b,g,25,r=>{const c=dsp.buf(.05);dsp.fnoise(c,{type:'bandpass',f:1500+r()*2500,q:1.2,color:'white',a:.5,env:'fall',rng:r});return c;});}
});
wsEmitter('swordSwish',8,{rate:24000,level:.08,range:44,
 noise(b,sec,g){
  wsLayer(b,.05,x=>{dsp.fnoise(x,{type:'bandpass',f:[900,1500],q:.9,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.5,.9,3));});
  wsLayer(b,.03,x=>{dsp.fnoise(x,{type:'lowpass',f:300,color:'brown',env:'flat',rng:g});});
 },
 events(b,sec,g){wsScatter(b,g,2.2,r=>{const c=dsp.buf(.3);dsp.fnoise(c,{type:'bandpass',f:[700,2600],q:1.6,color:'white',a:.5,env:'swell',rng:r});return c;});}
});
// Jellyfish: soft pulsing blips and a faint shimmer; electric crackle when close.
wsEmitter('jellyPulse',8,{level:.07,range:30,
 noise(b,sec,g){wsLayer(b,.02,x=>{dsp.fnoise(x,{type:'bandpass',f:2600,q:.9,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.4,.9));});},
 events(b,sec,g){for(let t=.2;t<sec-.2;t+=1.0){const c=dsp.buf(.5);dsp.osc(c,{f:[360,540],a:.2,env:.14});dsp.osc(c,{f:[720,1080],a:.06,env:.1});wsWrap(b,c,t);}}
});
wsEmitter('jellyCrackle',8,{rate:24000,level:.1,range:14,
 noise(b,sec,g){wsLayer(b,.05,x=>{dsp.grains(x,{rate:22,kind:'crackle',f:[2000,9000],len:[.001,.005],amp:[.3,1],env:'flat',rng:g});});},
 events(b,sec,g){wsScatter(b,g,1.3,r=>{const c=dsp.buf(.2);dsp.fnoise(c,{type:'bandpass',f:[6000,1500],q:2,color:'white',a:.6,env:'fall',rng:r});return c;});}
});
// Oxygen bubble stream from an open mussel.
wsEmitter('bubbleStream',8,{level:.12,range:28,
 noise(b,sec,g){wsLayer(b,.06,x=>{dsp.bubbles(x,{rate:[18,26],fmin:500,fmax:2400,tau:.014,a:1,rng:g});});}
});
// A whaling or sailing ship under way: rigging, wood, flapping canvas and hull wash.
wsEmitter('shipRigging',12,{level:.1,range:100,
 noise(b,sec,g){
  wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:420,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.18,.8));});
  wsLayer(b,.02,x=>{dsp.fnoise(x,{type:'bandpass',f:900,q:1,color:'pink',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,5.5,.9,4));});
 },
 events(b,sec,g){wsScatter(b,g,.4,r=>wsE.creak(r,.8+r()*.9,85+r()*55,110+r()*60,.1,320+r()*220));wsScatter(b,g,.3,r=>wsE.bell(120+r()*60,.3,.09,'wood',r));}
});
// A gliding turtle: soft water and the occasional flipper swish.
wsEmitter('turtleGlide',8,{level:.06,range:22,
 noise(b,sec,g){wsLayer(b,.04,x=>{dsp.fnoise(x,{type:'lowpass',f:420,color:'brown',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.35,.8));});},
 events(b,sec,g){for(let t=.5;t<sec;t+=3){const c=dsp.buf(.6);dsp.fnoise(c,{type:'bandpass',f:[500,1100],q:.7,color:'pink',a:.3,env:'swell',rng:g});wsWrap(b,c,t);}}
});
// The light suit's lamp: a warm, bright hum.
wsEmitter('lumenHum',8,{level:.05,range:30,
 tonal(b,sec){wsTone(b,sec,220,.04,.5,.25);wsTone(b,sec,440,.02,.667,.4,.8);wsTone(b,sec,880,.007,1,.5,.2);wsTone(b,sec,1320,.003,.5,.6,1.1);},
 noise(b,sec,g){wsLayer(b,.01,x=>{dsp.fnoise(x,{type:'highpass',f:4200,color:'white',env:'flat',rng:g});wsMul(x,wsMod(x.length,g,.4,.8));});}
});
// =============================================================================================================
//  EVENTS (one-shots)
// =============================================================================================================
function wsEvent(name,dur,o,synth){
 wsDef(name,{dur,variants:o.variants||3,bus:o.bus||'amb',rate:o.rate||24000,range:o.range||120,gain:o.gain==null?1:o.gain,priority:o.priority==null?2:o.priority,
  cooldown:o.cooldown||0,maxVoices:o.maxVoices||2,rateJitter:o.rateJitter==null?.04:o.rateJitter,
  synth(rng,variant){
   const out=synth(rng,variant,dur);
   const chans=Array.isArray(out)?out:[out];
   for(const c of chans)wsHp(c,o.hp||20);
   wsLevel(out,o.rms||.09,o.peak||.9);
   return out;
  }});
}
function wsPeak(buf,peak){dsp.norm(buf,peak);return buf;}
// Spoken-vowel whale unit: formant voice with vibrato and a swell.
function wsUnit(b,t,d,f0,f1,v0,v1,a,o){
 o=o||{};
 dsp.formant(b,{f0:[f0,f1],vowel:[v0,v1],size:o.size||1,breath:o.breath==null?.12:o.breath,vib:o.vib||{rate:5.5,depth:.25,delay:.2},t,d,a,env:o.env||'swell',jitter:.006});
}
// Harmonic stack with a shared glide (used for the very low whales).
function wsStack(b,t,d,f0,f1,amps,a,env){
 for(let k=0;k<amps.length;k++){
  if(f0*(k+1)>dsp.rate*.45)break;
  dsp.osc(b,{type:'sine',f:[f0*(k+1),f1*(k+1)],t,d,a:a*amps[k],env:env||'swell'});
 }
}
function wsVerb(buf,decay,mix,size,damp){return dsp.reverb(buf,{decay,mix,size:size||1,damp:damp==null?.5:damp,stereo:false});}
// ---- whales ---------------------------------------------------------------------------------------------------
// Blue whale: very long, very low moans (A-B pattern) with a thick harmonic stack, falling to about 17 Hz.
wsEvent('whaleBlue',20,{rate:16000,range:520,priority:4,variants:2,cooldown:6,hp:12},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 const d1=6.5+rng()*1.5,d2=5+rng()*1.5,t2=d1+1.6;
 wsStack(b,.4,d1,31+rng()*3,20+rng()*2,[.7,1,.95,.75,.5,.34,.2,.12],.2,'swell');
 wsStack(b,t2,d2,23+rng()*2,17.5,[.8,1,.9,.6,.4,.25,.15],.2,'swell');
 // slow throb as the call ends
 const n=b.length,R=dsp.rate;
 for(let i=0;i<n;i++)b[i]*=.82+.18*Math.sin(WS_TAU*.9*i/R);
 dsp.shape(b,{type:'tanh',drive:1.5});
 return wsVerb(dsp.pad(b,3),3.2,.4,1.4,.6);
});
// Fin whale: a train of 20 Hz downward pulses.
wsEvent('whaleFin',16,{rate:16000,range:420,priority:4,variants:2,cooldown:6,hp:12},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 let t=.3;
 for(let k=0;k<5;k++){wsStack(b,t,1.1,29-k*.4,17.5,[.8,1,.8,.5,.3,.15],.24*(1-k*.08),'fall');t+=1.7+rng()*.25;}
 dsp.echo(b,{time:.62,fb:.35,mix:.35,damp:.6});
 return wsVerb(dsp.pad(b,2.5),2.6,.35,1.3,.6);
});
// Humpback song: units (moans, cries, whistles, growls) strung into repeated phrases with slow variation.
wsEvent('whaleHumpback',34,{rate:16000,range:520,priority:4,variants:3,cooldown:10,hp:30},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 const units=[];
 const count=4+Math.floor(rng()*2);
 for(let k=0;k<count;k++){
  const kind=Math.floor(rng()*4);
  const up=rng()<.5;
  const base=[90,170,300,520][kind]*(.85+rng()*.4);
  units.push({kind,len:[1.9,1.2,.9,.55][kind]*(.8+rng()*.5),f0:up?base*.7:base,f1:up?base:base*.62,vA:['o','u','a','e'][kind],vB:['a','o','i','u'][Math.floor(rng()*4)],gap:.15+rng()*.35});
 }
 let t=.6;
 for(let rep=0;rep<3;rep++){
  for(const u of units){
   const jig=1+(rep?(rng()-.5)*.08:0),len=u.len*jig;
   if(t+len>dur-3)break;
   if(u.kind===0){wsUnit(b,t,len,u.f0,u.f1,u.vA,u.vB,.34,{breath:.2});}
   else if(u.kind===1){wsUnit(b,t,len,u.f0,u.f1,u.vA,u.vB,.3,{size:.9});const c=dsp.buf(len);wsUnit(c,0,len,u.f0*.5,u.f1*.5,'o','u',.2,{});dsp.tremolo(c,{rate:28+rng()*12,depth:.75});dsp.mix(b,c,{t});}
   else if(u.kind===2){const c=dsp.buf(len);dsp.osc(c,{f:[u.f0*1.5,u.f1*2],a:.14,fm:{r:1,i:1.6},vib:{rate:6,depth:.3,delay:.1},env:'swell'});dsp.mix(b,c,{t});wsUnit(b,t,len,u.f0*.6,u.f1*.6,'o','a',.18,{});}
   else{const c=dsp.buf(len);dsp.osc(c,{f:[u.f1*2.2,u.f0*3],a:.1,env:'swell',vib:{rate:7,depth:.4,delay:.05}});dsp.mix(b,c,{t});wsUnit(b,t,len,u.f0,u.f1,'u','o',.2,{});}
   t+=len+u.gap;
  }
  t+=.9+rng()*.6;
 }
 dsp.echo(b,{time:.5,fb:.38,mix:.4,damp:.55});
 return wsVerb(dsp.pad(b,3),2.8,.38,1.4,.5);
});
// Sperm whale: coda click trains, then a creak that speeds up; every click has the head's multi-pulse echo.
wsEvent('whaleSperm',10,{range:420,priority:4,variants:3,cooldown:6,hp:200},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 const clickAt=(t,a)=>{
  const f=1400+rng()*900;
  dsp.click(b,{t,f,len:.007,a});dsp.click(b,{t:t+.0062,f:f*.8,len:.007,a:a*-.6});dsp.click(b,{t:t+.0128,f:f*.7,len:.008,a:a*.35});
  dsp.click(b,{t,f:90,len:.03,a:a*.4});
 };
 let t=.2;
 const codas=[[0,.22,.44,.66,1.4],[0,.4,.8],[0,.2,.4,.6,.8,1.0]];
 for(let c=0;c<2;c++){const p=codas[Math.floor(rng()*codas.length)];for(const o of p)clickAt(t+o,.5*(.8+.2*rng()));t+=p[p.length-1]+1.2+rng()*.6;}
 // creak: accelerating clicks
 let gap=.32;
 while(t<dur-1&&gap>.014){clickAt(t,.22+.3*(1-gap/.32));t+=gap;gap*=.88;}
 dsp.echo(b,{time:.31,fb:.3,mix:.35,damp:.6});
 return wsVerb(dsp.pad(b,2),2.2,.3,1.2,.4);
});
// Generic whale call (used by the whaling, rescue and travel code): a long moan with a rising second unit.
wsEvent('whaleCall',9,{rate:16000,range:360,priority:4,variants:3,cooldown:2,hp:30},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 wsUnit(b,.2,2.6,62+rng()*14,118,'o','u',.34,{size:.7,breath:.1});
 wsUnit(b,2.6,2.8,136,84,'u','o',.3,{size:.7});
 wsUnit(b,5.1,2.4,92,160+rng()*30,'o','a',.24,{size:.7});
 wsStack(b,.3,6,38,32,[1,.8,.5,.3],.12,'swell');
 dsp.echo(b,{time:.45,fb:.32,mix:.35,damp:.55});
 return wsVerb(dsp.pad(b,2),2.4,.35,1.3,.5);
});
// A whale blowing: a hard exhale, a wet rush and falling droplets.
wsEvent('whaleBlow',3.4,{range:200,priority:3,variants:3,cooldown:1.5,hp:60},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'bandpass',f:[1900,500],q:.7,color:'white',a:.8,t:0,d:1.1,env:[[0,0],[.06,1],[.5,.55],[1.1,0]],rng});
 dsp.fnoise(b,{type:'lowpass',f:[900,260],color:'pink',a:.9,t:.02,d:1.6,env:[[0,0],[.15,1],[1.6,0]],rng});
 dsp.osc(b,{f:[75,48],a:.5,t:0,d:.35,env:.1});
 dsp.bubbles(b,{rate:[22,3],fmin:500,fmax:1900,t:.5,d:2.4,a:.18,env:'fall',rng});
 return wsVerb(dsp.pad(b,1),1.1,.15,1,.5);
});
// ---- the old foley names, rebuilt ---------------------------------------------------------------------------------
wsEvent('surfaceWash',3.2,{range:90,hp:60},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'bandpass',f:[500,1400],q:.5,color:'pink',a:1,env:[[0,0],[1.1,1],[2.6,.25],[3.2,0]],rng});
 dsp.fnoise(b,{type:'highpass',f:[2400,3800],color:'white',a:.28,t:.8,d:2,env:'swell',rng});
 dsp.bubbles(b,{rate:12,fmin:800,fmax:2600,t:1.6,d:1.4,a:.1,env:'fall',rng});
 return b;
});
wsEvent('cityPump',2.2,{range:90,hp:30},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 for(const t of [0,.5,1.1]){dsp.mix(b,wsE.thump(80,44,.4,.55),{t});dsp.mix(b,wsE.puff(.32,900,200,.12,rng),{t:t+.04});}
 dsp.mix(b,wsE.bell(110,.9,.12,'metal',rng),{t:1.2});
 dsp.fnoise(b,{type:'lowpass',f:300,color:'brown',a:.2,env:'swell',rng});
 return b;
});
wsEvent('deepRumble',5,{rate:16000,range:140,hp:14},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'lowpass',f:[170,60],color:'brown',a:.9,env:'swell',rng});
 dsp.osc(b,{f:[52,34],a:.4,env:'swell'});dsp.osc(b,{f:[78,50],a:.18,env:'swell'});
 dsp.tremolo(b,{rate:6+rng()*3,depth:.35});
 return wsVerb(dsp.pad(b,1),1.8,.2,1.2,.6);
});
wsEvent('vent',1.1,{range:60,hp:60},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'highpass',f:[1800,3200],color:'white',a:.35,env:'swell',rng});
 dsp.bubbles(b,{rate:[26,6],fmin:260,fmax:1400,a:.55,env:'fall',rng});
 dsp.osc(b,{f:[110,70],a:.35,env:.2});
 return b;
});
wsEvent('pumpClank',1.8,{range:70,hp:50},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(150,1.1,.7,'metal',rng));dsp.mix(b,wsE.bell(224,.8,.35,'metal',rng),{t:.03});dsp.mix(b,wsE.bell(152,.8,.4,'metal',rng),{t:.34});
 dsp.mix(b,wsE.puff(.3,1500,400,.25,rng),{t:.01});
 return wsVerb(dsp.pad(b,.5),.9,.18,.8,.5);
});
wsEvent('hullTick',1,{rate:32000,range:50,hp:80},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(700+rng()*400,.18,.5,'metal',rng));dsp.mix(b,wsE.bell(1200+rng()*500,.12,.25,'metal',rng),{t:.004});
 dsp.mix(b,wsE.drip(900+rng()*500,.2),{t:.3+rng()*.2});
 return b;
});
wsEvent('cableCrackle',1,{rate:32000,range:60,hp:100},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.grains(b,{rate:70,kind:'crackle',f:[2500,7500],len:[.002,.01],amp:[.3,1],t:0,d:.6,env:'fall',a:.7,rng});
 dsp.fnoise(b,{type:'highpass',f:3500,color:'white',a:.15,t:0,d:.4,env:'fall',rng});
 dsp.osc(b,{f:[120,118],a:.08,t:.05,d:.5,env:.2});
 return b;
});
wsEvent('freightCreak',3,{rate:16000,range:80,hp:40},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.creak(rng,1.5,60+rng()*20,95+rng()*20,.9,230,10+rng()*5));
 dsp.mix(b,wsE.creak(rng,1.0,100,70,.55,300,13),{t:1.3});
 dsp.mix(b,wsE.bell(88,1.2,.25,'wood',rng),{t:.2});
 return wsVerb(dsp.pad(b,.8),1.2,.2,1,.5);
});
wsEvent('vaultToll',6.5,{rate:16000,range:200,priority:3,hp:40},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(73.4,4.8,.9,'bell',rng));dsp.mix(b,wsE.bell(146.8,3.4,.35,'bell',rng),{t:.01});dsp.mix(b,wsE.bell(220,2.2,.2,'metal',rng),{t:.02});
 dsp.fnoise(b,{type:'lowpass',f:[400,80],color:'brown',a:.18,t:0,d:3,env:'fall',rng});
 return wsVerb(dsp.pad(b,1.5),3.4,.45,1.4,.5);
});
wsEvent('clamOpen',1.9,{range:50,priority:3,hp:60},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(430,.2,.75,'shell',rng));dsp.mix(b,wsE.bell(1300,.5,.2,'glass',rng),{t:.1});
 dsp.mix(b,wsE.creak(rng,.5,150,260,.4,520,18),{t:.05});
 dsp.fnoise(b,{type:'bandpass',f:[1800,500],q:.8,color:'white',a:.25,t:.01,d:.35,env:'fall',rng});
 dsp.bubbles(b,{rate:[30,8],fmin:500,fmax:2400,t:.12,d:1.5,a:.5,env:'fall',rng});
 return b;
});
wsEvent('eruption',8,{rate:16000,range:330,priority:6,hp:20,variants:2,cooldown:3},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.osc(b,{f:[58,24],a:1,t:0,d:3.2,env:.7});dsp.osc(b,{f:[110,40],a:.5,t:0,d:2.2,env:.5});
 dsp.fnoise(b,{type:'lowpass',f:[500,70],color:'brown',a:1.2,t:0,d:6,env:[[0,0],[.08,1],[1.5,.7],[6,0]],rng});
 dsp.fnoise(b,{type:'bandpass',f:[1400,300],q:.5,color:'pink',a:.7,t:.1,d:3.5,env:[[0,0],[.2,1],[3.5,0]],rng});
 dsp.grains(b,{rate:[60,6],kind:'crackle',f:[400,3500],len:[.004,.03],amp:[.3,1],t:.4,d:5,a:.6,env:'fall',rng});
 dsp.fnoise(b,{type:'highpass',f:2500,color:'white',a:.22,t:.6,d:4.5,env:'swell',rng});
 dsp.bubbles(b,{rate:[40,5],fmin:100,fmax:800,t:.6,d:6,a:.4,env:'fall',rng});
 dsp.shape(b,{type:'tanh',drive:1.8});
 return wsVerb(dsp.pad(b,1.5),2.4,.3,1.3,.6);
});
// ---- events: surface and sky ------------------------------------------------------------------------------------------
function wsGull(b,t,rng,a){
 const d=.22+rng()*.2,f=1500+rng()*500;
 const c=dsp.buf(d+.05);
 dsp.osc(c,{f:[f*1.25,f*.78],a:1,t:0,d,fm:{r:1.5,i:2.2},env:'swell'});
 dsp.fnoise(c,{type:'bandpass',f:[2400,1800],q:3,color:'white',a:.5,t:0,d,env:'swell',rng});
 dsp.norm(c,a);dsp.mix(b,c,{t});
}
wsEvent('gullCry',2.6,{rate:32000,range:260,hp:300},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 let t=.05;const n=2+Math.floor(rng()*3);
 for(let k=0;k<n;k++){wsGull(b,t,rng,.5*(1-k*.1));t+=.3+rng()*.3;}
 return wsVerb(dsp.pad(b,.5),.9,.18,1,.4);
});
wsEvent('shipHornFar',6,{rate:16000,range:520,priority:3,hp:40,variants:2,cooldown:20},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 const f=[87.3,92.5][v%2];
 for(const [m,a] of [[1,.5],[1.5,.4],[2,.18],[3,.08]]){
  dsp.osc(b,{type:'saw',f:f*m,a,t:0,d:2.8,env:{a:.35,d:.3,s:.85,r:.9}});
  dsp.osc(b,{type:'saw',f:f*m*1.004,a:a*.7,t:0,d:2.8,env:{a:.4,d:.3,s:.85,r:.9}});
 }
 dsp.filter(b,{type:'lowpass',f:[360,800],q:.8,order:2});
 dsp.echo(b,{time:.9,fb:.4,mix:.4,damp:.6});
 return wsVerb(dsp.pad(b,2),2.8,.4,1.5,.6);
});
wsEvent('harborHorn',4.5,{rate:16000,range:300,priority:3,hp:60,variants:2,cooldown:15},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 const f=[116.5,123.5][v%2];
 for(const [m,a] of [[1,.5],[1.25,.3],[1.5,.4],[2,.15]]){
  dsp.osc(b,{type:'saw',f:f*m,a,t:0,d:1.8,env:{a:.18,d:.2,s:.9,r:.5}});
  dsp.osc(b,{type:'saw',f:f*m*1.005,a:a*.6,t:0,d:1.8,env:{a:.2,d:.2,s:.9,r:.5}});
 }
 dsp.filter(b,{type:'lowpass',f:[600,1400],q:.8,order:2});
 return wsVerb(dsp.pad(b,2),2.2,.35,1.4,.5);
});
wsEvent('foghorn',9,{rate:16000,range:420,priority:3,hp:30,variants:2,cooldown:20},(rng,v,dur)=>{
 const b=dsp.buf(dur),f0=[55,51.9][v%2];
 for(const [m,a] of [[1,.6],[1.5,.35],[2,.22],[3,.1]]){
  dsp.osc(b,{type:'saw',f:f0*m,a,t:.1,d:4,env:{a:.7,d:.3,s:.85,r:1.2}});
  dsp.osc(b,{type:'saw',f:f0*1.006*m,a:a*.8,t:.1,d:4,env:{a:.8,d:.3,s:.85,r:1.2}});
 }
 dsp.filter(b,{type:'lowpass',f:[200,420],q:.9,order:2});
 dsp.echo(b,{time:1.1,fb:.4,mix:.35,damp:.6});
 return wsVerb(dsp.pad(b,2),3.2,.4,1.6,.7);
});
wsEvent('lighthouseBell',7,{range:260,priority:3,hp:50,cooldown:6},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(196,5.5,.7,'bell',rng));dsp.mix(b,wsE.bell(392,3.2,.25,'bell',rng),{t:.02});
 dsp.mix(b,wsE.tick(1500,.2,.02));
 return wsVerb(dsp.pad(b,1),2.6,.3,1.4,.5);
});
wsEvent('cityBell',6,{range:180,priority:2,hp:70},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 const f=[262,330,294][v%3];
 dsp.mix(b,wsE.bell(f,4,.6,'bell',rng));dsp.mix(b,wsE.bell(f*2,2,.15,'bell',rng),{t:.01});
 return wsVerb(dsp.pad(b,1),2.2,.3,1.3,.5);
});
wsEvent('hammerClang',2,{rate:32000,range:130,hp:100},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 let t=0;
 for(let k=0;k<2+Math.floor(rng()*2);k++){
  const f=700+rng()*500,a=.7-k*.12;
  dsp.mix(b,wsE.bell(f,.5,a,'metal',rng),{t});dsp.mix(b,wsE.tick(2400,.4*a,.006),{t});
  t+=.34+rng()*.14;
 }
 return wsVerb(dsp.pad(b,.6),1,.2,1,.4);
});
wsEvent('distantBoom',5,{rate:16000,range:520,priority:3,hp:20,cooldown:10},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.osc(b,{f:[60,28],a:.8,t:0,d:2,env:.5});
 dsp.fnoise(b,{type:'lowpass',f:[300,70],color:'brown',a:1,t:0,d:3.5,env:[[0,0],[.04,1],[3.5,0]],rng});
 dsp.shape(b,{type:'tanh',drive:1.4});
 dsp.echo(b,{time:.7,fb:.3,mix:.3,damp:.7});
 return wsVerb(dsp.pad(b,1.2),2.6,.35,1.4,.7);
});
wsEvent('iceCrack',3.2,{rate:32000,range:360,hp:200,cooldown:20},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'bandpass',f:[7000,900],q:1.2,color:'white',a:1,t:0,d:.22,env:[[0,0],[.005,1],[.22,0]],rng});
 for(let k=0;k<6;k++)dsp.mix(b,wsE.tick(1500+rng()*3500,.25*rng(),.006),{t:.12+k*(.05+rng()*.12)});
 dsp.mix(b,wsE.bell(1500+rng()*600,1.1,.2,'glass',rng),{t:.08});
 dsp.osc(b,{f:[120,60],a:.4,t:0,d:.4,env:.08});
 return wsVerb(dsp.pad(b,1),1.6,.3,1.2,.3);
});
wsEvent('hullGroan',5,{rate:16000,range:180,hp:25,cooldown:8},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.creak(rng,2.6,48+rng()*10,34+rng()*8,.8,190,8+rng()*4));
 dsp.mix(b,wsE.creak(rng,1.6,70+rng()*20,52,.5,330,12),{t:1.6});
 dsp.mix(b,wsE.bell(88+rng()*30,2.4,.3,'metal',rng),{t:.4});
 return wsVerb(dsp.pad(b,1.2),2,.3,1.3,.6);
});
wsEvent('schoolPass',4.2,{range:90,hp:120,cooldown:6},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'bandpass',f:[1100,2200],q:.9,color:'pink',a:.9,env:'swell',rng});
 dsp.grains(b,{rate:[40,120],kind:'noise',f:[1500,5000],len:[.004,.012],amp:[.2,.7],env:'swell',a:.6,rng});
 dsp.fnoise(b,{type:'lowpass',f:380,color:'brown',a:.5,env:'swell',rng});
 return b;
});
wsEvent('fishJump',1.6,{range:110,hp:200,cooldown:4},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'bandpass',f:[3200,1200],q:.6,color:'white',a:.8,t:0,d:.2,env:'fall',rng});
 dsp.fnoise(b,{type:'lowpass',f:[900,300],color:'pink',a:.6,t:.02,d:.5,env:'fall',rng});
 dsp.bubbles(b,{rate:[60,10],fmin:900,fmax:3200,t:.1,d:1.1,a:.28,env:'fall',tau:.007,rng});
 return b;
});
wsEvent('sonarPing',4,{rate:32000,range:420,hp:300,cooldown:12,variants:2},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.osc(b,{f:[1900+rng()*200,1830+rng()*200],a:.7,t:0,d:1.2,env:.22});
 dsp.osc(b,{f:[3800,3700],a:.1,t:0,d:.6,env:.1});
 dsp.echo(b,{time:.62,fb:.4,mix:.5,damp:.5});
 return wsVerb(dsp.pad(b,1.2),1.8,.3,1.3,.6);
});
wsEvent('planktonTinkle',2.4,{rate:32000,range:40,hp:600,cooldown:3},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 let t=0;
 for(let k=0;k<3+Math.floor(rng()*4);k++){dsp.mix(b,wsE.bell(2400*wsPenta[Math.floor(rng()*6)]*(rng()<.4?1.5:1),.35+rng()*.3,.35,'glass',rng),{t});t+=.05+rng()*.2;}
 return wsVerb(dsp.pad(b,.5),.9,.25,.9,.2);
});
wsEvent('shrimpClicks',2.4,{rate:32000,range:40,hp:1000,cooldown:2},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 for(let burst=0;burst<3;burst++){
  const t0=burst*.5+rng()*.4;
  for(let k=0;k<4+Math.floor(rng()*8);k++)dsp.click(b,{t:t0+k*(.008+rng()*.04),f:3000+rng()*3500,len:.004,a:.3+rng()*.5});
 }
 return b;
});
wsEvent('woodGroan',3,{range:90,hp:50,cooldown:5},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.creak(rng,1.6+rng()*.8,70+rng()*30,100+rng()*40,.8,280+rng()*120,10+rng()*8));
 dsp.mix(b,wsE.bell(105+rng()*40,.8,.3,'wood',rng),{t:.2});
 return wsVerb(dsp.pad(b,.5),.8,.15,1,.4);
});
wsEvent('dolphinChitter',2,{rate:32000,range:120,hp:300,cooldown:6},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 for(let k=0;k<10+Math.floor(rng()*14);k++)dsp.click(b,{t:.05+k*(.02+rng()*.02),f:5000+rng()*3000,len:.003,a:.35});
 dsp.osc(b,{f:[2600+rng()*400,6200+rng()*600],a:.3,t:.5+rng()*.2,d:.7,env:'swell',vib:{rate:8,depth:.3,delay:.1}});
 dsp.osc(b,{f:[6200,3000],a:.18,t:1.1,d:.5,env:'swell'});
 return wsVerb(dsp.pad(b,.4),.8,.2,.9,.3);
});
wsEvent('motherCall',6,{rate:16000,range:200,priority:3,hp:100,cooldown:20,variants:3},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 // Warm, gentle, far away: a falling then rising two-note call.
 wsUnit(b,.3,1.6,520+rng()*60,640,'o','a',.28,{size:.9,breath:.08});
 wsUnit(b,2.1,2.2,640,480,'a','o',.26,{size:.9,breath:.08});
 dsp.echo(b,{time:.38,fb:.4,mix:.45,damp:.5});
 return wsVerb(dsp.pad(b,2),2.6,.45,1.5,.4);
});
// ---- events: tunnels and the deep ------------------------------------------------------------------------------------
wsEvent('tunnelDrip',3,{rate:32000,range:80,hp:200,cooldown:2},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.drip(900+rng()*900,.5));dsp.mix(b,wsE.bell(1700+rng()*800,.14,.18,'glass',rng),{t:.004});
 dsp.echo(b,{time:.2+rng()*.12,fb:.5,mix:.6,damp:.4});
 return wsVerb(dsp.pad(b,1.2),1.8,.35,1.2,.4);
});
wsEvent('rockCreak',3.5,{rate:16000,range:90,hp:50,cooldown:6},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.creak(rng,2+rng(),55+rng()*25,42+rng()*12,.9,200+rng()*100,7+rng()*5));
 dsp.fnoise(b,{type:'lowpass',f:[500,150],color:'brown',a:.3,t:.2,d:1.5,env:'swell',rng});
 for(let k=0;k<4;k++)dsp.mix(b,wsE.tick(300+rng()*400,.3*rng(),.015),{t:1+rng()*1.8});
 return wsVerb(dsp.pad(b,1),2.4,.4,1.3,.6);
});
wsEvent('tunnelEcho',5,{rate:16000,range:130,hp:50,cooldown:6},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(80+rng()*50,.7,.7,'bowl',rng));dsp.mix(b,wsE.tick(240,.4,.02));
 dsp.echo(b,{time:.37+rng()*.15,fb:.5,mix:.7,damp:.55});
 return wsVerb(dsp.pad(b,2),3.4,.5,1.5,.6);
});
wsEvent('doorGrind',5,{rate:16000,range:90,priority:4,hp:30,variants:2},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'lowpass',f:[420,180],color:'brown',a:1,t:0,d:4,env:[[0,0],[.3,1],[3.4,.8],[4,0]],rng});
 const c=dsp.buf(dur);dsp.osc(c,{type:'saw',f:[64,52],a:1,t:0,d:4,env:'swell',vib:{rate:3,depth:.4,delay:.1}});dsp.tremolo(c,{rate:5.5,depth:.5});dsp.filter(c,{type:'bandpass',f:[210,150],q:2});dsp.norm(c,.5);dsp.mix(b,c);
 dsp.mix(b,wsE.thump(70,38,.6,.7),{t:3.9});dsp.mix(b,wsE.bell(70,1,.3,'plate',rng),{t:3.9});
 return wsVerb(dsp.pad(b,1.2),2.4,.35,1.3,.6);
});
wsEvent('pressureCreak',1.8,{range:20,hp:30,cooldown:5,bus:'amb'},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.creak(rng,1.3,95,62,.5,160,14));
 dsp.mix(b,wsE.tick(500,.22,.01),{t:.05});
 return b;
});
wsEvent('quakeRumble',6,{rate:16000,range:200,priority:4,hp:15,cooldown:8},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.fnoise(b,{type:'lowpass',f:[130,70],color:'brown',a:1,env:'swell',rng});
 dsp.tremolo(b,{rate:7.5,depth:.5});
 dsp.grains(b,{rate:[3,25,'lin'],kind:'crackle',f:[150,900],len:[.01,.05],amp:[.2,.8],a:.4,env:'swell',rng});
 dsp.osc(b,{f:[44,32],a:.5,env:'swell'});
 return wsVerb(dsp.pad(b,1),2,.2,1.2,.6);
});
wsEvent('bubbleBurst',1.2,{range:40,hp:200,cooldown:1},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.bubbles(b,{rate:[40,8],fmin:300,fmax:2200,a:.5,env:'fall',rng});
 return b;
});
wsEvent('musselTick',.6,{rate:32000,range:26,hp:300,cooldown:1},(rng,v,dur)=>{
 const b=dsp.buf(dur);
 dsp.mix(b,wsE.bell(800+rng()*300,.12,.6,'shell',rng));dsp.mix(b,wsE.tick(2200,.3,.004),{t:.0});
 return b;
});
function wsRegisterAll(){
 if(typeof sfxRegister!=='function')return 0;
 let n=0;
 for(const [name,spec] of wsDefs){try{sfxRegister(name,spec);n++}catch(error){if(typeof console!=='undefined')console.warn('sfx-world: could not register '+name,error)}}
 return n;
}
const wsRegistered=wsRegisterAll();
