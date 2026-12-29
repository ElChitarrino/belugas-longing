'use strict';
// =============================================================================
//  SFX DSP LIBRARY  (global object `dsp`)
//
//  Offline sample-buffer synthesis for the procedural sound effects. No Web Audio, no DOM: this file
//  also runs in plain Node (tools/render-sfx.cjs, tests/sfx.cjs). A "buffer" is a mono Float32Array
//  at `dsp.rate` (default 32000; the engine sets 44100 for 'sharp' quality: ALWAYS use dsp.rate and
//  seconds, never literal sample counts). Stereo is a pair [L,R] of such arrays.
//
//  CONVENTIONS
//   * Generators ADD into the buffer (so layers just stack) and return it. Times are in seconds:
//       t = start offset (default 0), d = duration (default: to the end of the buffer), a = amplitude (default 1).
//   * Frequency / parameter specs `f`: a number, or [start,end] (geometric sweep), or [start,end,curve]
//       with curve 'exp' (default, geometric), 'lin', or a number c (geometric with u^c, c<1 = fast start).
//   * Envelope spec `env` (amplitude shape over the note's own duration):
//       'perc' (default: 3 ms attack, exponential decay),  'flat' (ramps only), 'swell' (sine hump),
//       'rise', 'fall', a number tau (exp decay time constant in s), an ADSR object {a,d,s,r} (seconds, sustain level),
//       an array of [seconds,value] breakpoints, or a function (age,dur)->value. A 2 ms edge fade is always applied.
//   * Pass `rng` (dsp.rng(seed), a function) when you need deterministic noise; the engine already calls
//     dsp.seed(...) before each synth() so unseeded calls are deterministic per sound and variant too.
//
//  GENERATORS (all add into `buf`)
//   dsp.buf(sec)                                zeroed Float32Array
//   dsp.rng(seed)                               deterministic [0,1) function; props .range(a,b) .int(n) .pick(arr) .gauss()
//   dsp.osc(buf,{type:'sine'|'tri'|'saw'|'square',f,t,d,a,env,ph,pw,vib:{rate,depth,delay},fm:{r|hz,i,decay},ring})
//   dsp.sine/tri/saw/square(buf,o)              shorthands for osc with type preset
//   dsp.noise(buf,{color:'white'|'pink'|'brown',t,d,a,env,rng})
//   dsp.fnoise(buf,{type:'lowpass'|'highpass'|'bandpass'|'notch',f,q,color,order,t,d,a,env,rng,comp})   filtered noise, f sweeps
//   dsp.formant(buf,{f0,vowel:'a'|'e'|'i'|'o'|'u'|'ae'|'uh'|'nasal'|['a','o']|[[hz,bw,amp],..],size,breath,whisper,vib,jitter,t,d,a,env})  voices, calls, whistles
//   dsp.modal(buf,{f,mode:'metal'|'bell'|'glass'|'shell'|'wood'|'bar'|'plate'|'bowl'|'string'|'pipe'|[[ratio,amp,decayMul],..],decay,damp,strike,spread,t,d,a,rng})  struck resonators
//   dsp.pluck(buf,{f,decay,bright,t,d,a,rng})   Karplus-Strong
//   dsp.grains(buf,{rate,kind:'click'|'tick'|'sine'|'noise'|'bubble'|'crackle',f:[lo,hi],len:[lo,hi],amp:[lo,hi],t,d,a,env,rng})  scatter: sparks, gravel, crackle, drizzle
//   dsp.bubble(buf,{f,tau,rise,t,a})            one Minnaert-style bubble (rising chirp, exp ring)
//   dsp.bubbles(buf,{rate,fmin,fmax,t,d,a,env,rng,tau,rise})   random bubble stream (rate per second, number or [a,b])
//   dsp.click(buf,{t,a,len,f})                  impulse (len s) or damped-sine tick when f is given
//
//  PROCESSORS (in place unless noted; region t..t+d)
//   dsp.filter(buf,{type:'lowpass'|'highpass'|'bandpass'|'notch'|'peak'|'lowshelf'|'highshelf',f,q,g,order,t,d})   biquad with sweeping f
//   dsp.shape(buf,{type:'tanh'|'fold'|'clip'|'asym',drive,bias,mix})  waveshaper / saturation
//   dsp.crush(buf,{bits,down})                  bitcrush / sample-rate reduce
//   dsp.tremolo(buf,{rate,depth,t,d}) / dsp.vibrato(buf,{rate,depth,t,d})   depth: 0..1 / seconds of delay swing
//   dsp.comb(buf,{delay,fb,mix})                comb / resonator (delay in s)
//   dsp.echo(buf,{time,fb,mix,damp})            feedback echo (length unchanged; dsp.pad() first for the tail)
//   dsp.reverb(buf,{decay,size,damp,mix,pre,stereo,width})            Freeverb-style; RETURNS a longer buffer (or [L,R])
//   dsp.impulse(sec,{decay,damp,pre,density,flutter,rate,rng,metal})  [L,R] impulse response for convolvers
//   dsp.pad(buf,sec) -> longer copy, dsp.slice(buf,from,to), dsp.concat(a,b), dsp.reverse(buf), dsp.resample(buf,ratio), dsp.loopify(buf,xfadeSec)
//
//  STEREO / LEVEL
//   dsp.pan(mono,pos) -> [L,R] (-1..1, constant power), dsp.widen(st,amt), dsp.haas(mono,{ms,side}), dsp.stereo(mono,{pan,width,haas}), dsp.mono(st)
//   dsp.mix(dst,src,{t,gain}) add src (mono or [L,R]) into dst (mono or [L,R]) at t s;  dsp.gain(buf,g), dsp.fade(buf,inSec,outSec)
//   dsp.norm(buf,peak=.9)  scale to peak (stereo keeps the balance), dsp.dc(buf), dsp.softclip(buf,k)
//   dsp.rms(buf), dsp.peak(buf), dsp.centroid(buf) (Hz, spectral), dsp.db(x), dsp.lin(dB), dsp.hz(midi), dsp.len(buf) (frames)
// =============================================================================
const dsp=(()=>{
 const TWO_PI=Math.PI*2;
 const D={rate:32000,defaultRng:null,version:1};
 const clamp=(v,a,b)=>v<a?a:v>b?b:v;
 const isStereo=b=>Array.isArray(b);
 const F32=Float32Array;
 // ---- basics ---------------------------------------------------------------
 D.buf=sec=>new F32(Math.max(1,Math.round(sec*D.rate)));
 D.len=b=>isStereo(b)?b[0].length:b.length;
 D.hz=m=>440*Math.pow(2,(m-69)/12);
 D.db=x=>20*Math.log10(Math.max(1e-9,x));
 D.lin=db=>Math.pow(10,db/20);
 D.rng=seed=>{
  let a=(seed>>>0)||1;
  const r=()=>{a=a+0x6D2B79F5>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  r.range=(lo,hi)=>lo+(hi-lo)*r();
  r.int=n=>Math.floor(r()*n);
  r.pick=arr=>arr[Math.floor(r()*arr.length)];
  r.gauss=()=>{let s=0;for(let i=0;i<4;i++)s+=r();return (s-2)*1.7320508};
  return r;
 };
 D.seed=s=>{D.defaultRng=D.rng(s);return D.defaultRng};
 D.seed(0x9e3779b9);
 const R=o=>(o&&o.rng)||D.defaultRng;
 const span=(buf,o)=>{
  const start=Math.max(0,Math.round((o&&o.t||0)*D.rate));
  const end=o&&o.d!=null?Math.min(buf.length,start+Math.round(o.d*D.rate)):buf.length;
  return [start,Math.max(start,end)];
 };
 // ---- parameter sweeps and envelopes ----------------------------------------
 const sweep=(spec,u)=>{
  if(typeof spec==='number')return spec;
  if(typeof spec==='function')return spec(u);
  const a=spec[0],b=spec[1],c=spec[2];
  if(c==='lin')return a+(b-a)*u;
  const v=c==null||c==='exp'?u:Math.pow(u,c);
  return a>0&&b>0?a*Math.pow(b/a,v):a+(b-a)*v;
 };
 D.sweep=sweep;
 const isSweep=spec=>typeof spec!=='number';
 const envFn=(spec,dur)=>{
  const edge=age=>age>.002&&dur-age>.002?1:Math.min(1,age/.002,Math.max(0,dur-age)/.002);
  if(typeof spec==='function')return age=>spec(age,dur)*edge(age);
  if(spec==null||spec==='perc')return age=>Math.min(1,age/.003)*Math.exp(-age*5/dur)*edge(age);
  if(spec==='flat')return age=>Math.min(1,age/.004,Math.max(0,dur-age)/.006)*edge(age);
  if(spec==='swell')return age=>Math.sin(Math.PI*clamp(age/dur,0,1))*edge(age);
  if(spec==='rise')return age=>Math.pow(clamp(age/dur,0,1),2)*edge(age);
  if(spec==='fall')return age=>Math.pow(1-clamp(age/dur,0,1),1.5)*Math.min(1,age/.003)*edge(age);
  if(typeof spec==='number')return age=>Math.min(1,age/.003)*Math.exp(-age/spec)*edge(age);
  if(Array.isArray(spec)){
   return age=>{
    if(age<=spec[0][0])return spec[0][1]*edge(age);
    for(let i=1;i<spec.length;i++)if(age<=spec[i][0]){const [t0,v0]=spec[i-1],[t1,v1]=spec[i];return (v0+(v1-v0)*(age-t0)/Math.max(1e-9,t1-t0))*edge(age)}
    return spec[spec.length-1][1]*edge(age);
   };
  }
  const a=spec.a??.01,dd=spec.d??.1,s=spec.s??.7,r=spec.r??.1;
  return age=>{
   let v;
   if(age<a)v=age/Math.max(1e-6,a);
   else if(age<a+dd)v=s+(1-s)*Math.exp(-(age-a)*4/Math.max(1e-6,dd));
   else v=s;
   if(age>dur-r)v*=Math.max(0,(dur-age)/Math.max(1e-6,r));
   return v*edge(age);
  };
 };
 D.envFn=envFn;
 D.adsr=(a,d,s,r)=>({a,d,s,r});
 // ---- oscillators ------------------------------------------------------------
 const poly=(t,dt)=>{if(t<dt){t/=dt;return t+t-t*t-1}if(t>1-dt){t=(t-1)/dt;return t*t+t+t+1}return 0};
 D.osc=(buf,o={})=>{
  const [s,e]=span(buf,o),rate=D.rate,n=e-s,dur=n/rate,amp=o.a??1,type=o.type||'sine',pw=o.pw??.5;
  if(n<=0)return buf;
  const env=envFn(o.env,dur),fm=o.fm,vib=o.vib;
  let ph=o.ph||0,mph=0;
  const fmDecay=fm&&fm.decay?fm.decay:0;
  for(let i=0;i<n;i++){
   const age=i/rate,u=i/n;
   let f=sweep(o.f??440,u);
   if(vib)f*=Math.pow(2,vib.depth*Math.sin(TWO_PI*vib.rate*age)*Math.min(1,age/(vib.delay||.001))/12);
   const dt=f/rate;
   let v;
   if(fm){
    mph+=(fm.hz!=null?fm.hz:f*(fm.r??2))/rate;
    const idx=(fm.i??2)*(fmDecay?Math.exp(-age/fmDecay):1);
    v=Math.sin(TWO_PI*ph+idx*Math.sin(TWO_PI*mph));
   }else if(type==='sine')v=Math.sin(TWO_PI*ph);
   else if(type==='tri')v=4*Math.abs(ph-.5)-1;
   else if(type==='saw')v=2*ph-1-poly(ph,dt);
   else v=(ph<pw?1:-1)+poly(ph,dt)-poly((ph-pw+1)%1,dt);
   if(o.ring)v*=Math.sin(TWO_PI*o.ring*age);
   buf[s+i]+=v*env(age)*amp;
   ph+=dt;if(ph>=1)ph-=Math.floor(ph);
  }
  return buf;
 };
 for(const type of ['sine','tri','saw','square'])D[type]=(buf,o)=>D.osc(buf,{...o,type});
 // ---- noise -------------------------------------------------------------------
 const noiseGen=(color,rng)=>{
  if(color==='pink'){
   let b0=0,b1=0,b2=0;
   return ()=>{const w=rng()*2-1;b0=.99765*b0+w*.0990460;b1=.96300*b1+w*.2965164;b2=.57000*b2+w*1.0526913;return (b0+b1+b2+w*.1848)*.22};
  }
  if(color==='brown'){let l=0;return ()=>{l=(l+(rng()*2-1)*.04)*.998;return l*3.4}};
  return ()=>rng()*2-1;
 };
 D.noise=(buf,o={})=>{
  const [s,e]=span(buf,o),n=e-s,env=envFn(o.env,n/D.rate),g=noiseGen(o.color,R(o)),amp=o.a??1;
  for(let i=0;i<n;i++)buf[s+i]+=g()*env(i/D.rate)*amp;
  return buf;
 };
 // RBJ biquad coefficients (normalised): [b0,b1,b2,a1,a2]
 const biquad=(type,f,q,gDb)=>{
  f=clamp(f,8,D.rate*.47);q=Math.max(.05,q||.707);
  const w=TWO_PI*f/D.rate,cw=Math.cos(w),sw=Math.sin(w),al=sw/(2*q);
  let b0,b1,b2,a0,a1,a2;
  const A=Math.pow(10,(gDb||0)/40);
  switch(type){
   case 'highpass':b0=(1+cw)/2;b1=-(1+cw);b2=b0;a0=1+al;a1=-2*cw;a2=1-al;break;
   case 'bandpass':b0=al;b1=0;b2=-al;a0=1+al;a1=-2*cw;a2=1-al;break;
   case 'notch':b0=1;b1=-2*cw;b2=1;a0=1+al;a1=-2*cw;a2=1-al;break;
   case 'peak':b0=1+al*A;b1=-2*cw;b2=1-al*A;a0=1+al/A;a1=-2*cw;a2=1-al/A;break;
   case 'lowshelf':{const sq=2*Math.sqrt(A)*al;b0=A*((A+1)-(A-1)*cw+sq);b1=2*A*((A-1)-(A+1)*cw);b2=A*((A+1)-(A-1)*cw-sq);a0=(A+1)+(A-1)*cw+sq;a1=-2*((A-1)+(A+1)*cw);a2=(A+1)+(A-1)*cw-sq;break}
   case 'highshelf':{const sq=2*Math.sqrt(A)*al;b0=A*((A+1)+(A-1)*cw+sq);b1=-2*A*((A-1)+(A+1)*cw);b2=A*((A+1)+(A-1)*cw-sq);a0=(A+1)-(A-1)*cw+sq;a1=2*((A-1)-(A+1)*cw);a2=(A+1)-(A-1)*cw-sq;break}
   default:b0=(1-cw)/2;b1=1-cw;b2=b0;a0=1+al;a1=-2*cw;a2=1-al;
  }
  return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];
 };
 D.biquad=biquad;
 // Run a sweeping biquad (1 or 2 cascaded stages) over src[s..e) into dst.
 const runFilter=(dst,src,s,e,o)=>{
  const n=e-s,stages=o.order===2?2:1,sweeping=isSweep(o.f??1000)||isSweep(o.q??1)||isSweep(o.g??0);
  const z=[[0,0],[0,0]];let c=null;
  for(let i=0;i<n;i++){
   if(!c||(sweeping&&(i&31)===0)){const u=i/Math.max(1,n);c=biquad(o.type||'lowpass',sweep(o.f??1000,u),sweep(o.q??.707,u),sweep(o.g??0,u))}
   let x=src[s+i];
   for(let k=0;k<stages;k++){
    const zk=z[k],y=c[0]*x+zk[0];
    zk[0]=c[1]*x-c[3]*y+zk[1];zk[1]=c[2]*x-c[4]*y;x=y;
   }
   dst[s+i]=x;
  }
 };
 D.filter=(buf,o={})=>{const [s,e]=span(buf,o);runFilter(buf,buf,s,e,o);return buf};
 D.fnoise=(buf,o={})=>{
  const [s,e]=span(buf,o),n=e-s,dur=n/D.rate,amp=o.a??1,type=o.type||'lowpass',g=noiseGen(o.color,R(o)),env=envFn(o.env,dur);
  if(n<=0)return buf;
  const tmp=new F32(n);
  for(let i=0;i<n;i++)tmp[i]=g();
  runFilter(tmp,tmp,0,n,{...o,type});
  let comp=1;
  if(o.comp!==false){
   const fm=sweep(o.f??1000,.5),q=sweep(o.q??.707,.5),half=D.rate/2;
   const bw=type==='lowpass'?fm:type==='highpass'?half-fm:type==='bandpass'?fm/Math.max(.1,q):half;
   comp=clamp(Math.sqrt(half/Math.max(30,bw)),1,6)*.35;
   if(type==='bandpass')comp*=1.6;
  }
  for(let i=0;i<n;i++)buf[s+i]+=tmp[i]*comp*env(i/D.rate)*amp;
  return buf;
 };
 // ---- voices / formants ---------------------------------------------------------
 const VOWELS={
  a:[[800,80,1],[1150,90,.5],[2900,120,.28],[3900,130,.12]],
  e:[[400,70,1],[1700,100,.4],[2600,120,.28],[3300,130,.12]],
  i:[[270,60,1],[2300,100,.3],[3000,120,.22],[3700,130,.1]],
  o:[[450,70,1],[800,80,.55],[2830,120,.2],[3800,130,.1]],
  u:[[325,60,1],[700,70,.4],[2530,120,.15],[3500,130,.08]],
  ae:[[660,80,1],[1700,100,.45],[2400,120,.25],[3400,130,.1]],
  uh:[[600,80,1],[1200,90,.45],[2400,120,.2],[3300,130,.08]],
  nasal:[[300,60,1],[1000,150,.2],[2200,160,.15],[3300,150,.1]]
 };
 D.vowels=VOWELS;
 const vowelOf=v=>typeof v==='string'?(VOWELS[v]||VOWELS.a):v||VOWELS.a;
 D.formant=(buf,o={})=>{
  const [s,e]=span(buf,o),n=e-s,rate=D.rate,dur=n/rate,amp=o.a??1,env=envFn(o.env??'swell',dur),rng=R(o);
  if(n<=0)return buf;
  const pair=Array.isArray(o.vowel)&&o.vowel.length===2&&(typeof o.vowel[0]==='string'||(Array.isArray(o.vowel[0])&&Array.isArray(o.vowel[0][0])));
  const va=vowelOf(pair?o.vowel[0]:o.vowel),vb=vowelOf(pair?o.vowel[1]:o.vowel);
  const bands=Math.min(va.length,vb.length),size=o.size??1,breath=o.breath??.04,whisper=o.whisper;
  const z=[];for(let k=0;k<bands;k++)z.push([0,0]);
  const coefs=new Array(bands);
  let ph=0,tilt=0,jit=1;const vibPh=rng()*6.28;
  for(let i=0;i<n;i++){
   const age=i/rate,u=i/n;
   if((i&31)===0){
    for(let k=0;k<bands;k++){
     const a=va[k],b=vb[k],fr=(a[0]+(b[0]-a[0])*u)*size,bw=(a[1]+(b[1]-a[1])*u)*Math.max(.5,size);
     coefs[k]=biquad('bandpass',fr,fr/Math.max(20,bw),0);
    }
    jit=1+(o.jitter??.004)*(rng()*2-1);
   }
   let f0=sweep(o.f0??180,u)*jit;
   if(o.vib)f0*=Math.pow(2,o.vib.depth*Math.sin(TWO_PI*o.vib.rate*age+vibPh)*Math.min(1,age/(o.vib.delay||.001))/12);
   const dt=f0/rate;
   ph+=dt;if(ph>=1)ph-=1;
   // glottal-ish pulse: band-limited saw through a one-pole tilt
   const src=whisper?(rng()*2-1):((2*ph-1-poly(ph,dt))*(1-breath)+(rng()*2-1)*breath);
   tilt+=(src-tilt)*.3;
   const x=whisper?src:tilt;
   let y=0;
   for(let k=0;k<bands;k++){
    const c=coefs[k],zk=z[k],out=c[0]*x+zk[0];
    zk[0]=c[1]*x-c[3]*out+zk[1];zk[1]=c[2]*x-c[4]*out;
    y+=out*(va[k][2]+(vb[k][2]-va[k][2])*u);
   }
   buf[s+i]+=y*3.2*env(age)*amp;
  }
  return buf;
 };
 // ---- modal / struck resonators -----------------------------------------------------
 const MODES={
  metal:[[1,1,1],[2.76,.7,.8],[5.4,.5,.6],[8.93,.35,.45],[13.3,.2,.3],[18.6,.12,.2]],
  bell:[[.5,.6,1.3],[1,1,1],[1.19,.7,.9],[1.56,.6,.8],[2,.7,.7],[2.51,.5,.6],[3.01,.4,.5],[4.17,.3,.4]],
  glass:[[1,1,1],[2.32,.6,.7],[4.25,.45,.5],[6.63,.3,.35],[9.38,.2,.25]],
  shell:[[1,1,.7],[1.7,.7,.5],[2.9,.6,.4],[4.1,.4,.3],[6.2,.25,.2]],
  wood:[[1,1,.6],[2.32,.55,.4],[4.07,.35,.3],[6.2,.2,.2]],
  bar:[[1,1,1],[2.76,.6,.5],[5.4,.3,.3],[8.93,.12,.2]],
  plate:[[1,1,1],[1.59,.8,.9],[2.14,.7,.8],[2.3,.6,.7],[2.65,.5,.6],[2.92,.4,.5],[3.5,.3,.4],[4.3,.25,.3]],
  bowl:[[1,1,1],[2.7,.55,.6],[5.2,.3,.4],[8.5,.15,.25]],
  string:[[1,1,1],[2,.55,.85],[3,.4,.7],[4,.3,.6],[5,.2,.5],[6,.13,.4]],
  pipe:[[1,1,1],[2.02,.2,.7],[3.01,.35,.6],[4.03,.1,.5]]
 };
 D.modes=MODES;
 D.modal=(buf,o={})=>{
  const [s]=span(buf,o),rate=D.rate,decay=o.decay??.6,damp=o.damp??1,amp=o.a??1,rng=R(o);
  const parts=typeof o.mode==='string'||o.mode==null?(MODES[o.mode||'metal']||MODES.metal):o.mode;
  const n=Math.min(buf.length-s,Math.round((o.d??decay*1.3)*rate)),f0=o.f??440,fTop=Math.max(sweep(f0,0),sweep(f0,1));
  if(n<=0)return buf;
  const spread=o.spread??.002,dets=parts.map(()=>1+(rng()*2-1)*spread);
  for(let p=0;p<parts.length;p++){
   const [ratio,pa,dm]=parts[p];
   if(fTop*ratio*(1+spread)>=rate*.47)continue;
   const t60=Math.max(.01,decay*dm/(1+Math.max(0,damp-1)*(ratio-1)*.2)),k=6.9/t60,gain=pa*amp*.4,rampIn=Math.max(1,Math.round(.0008*rate)),rampOut=Math.max(1,Math.round(.004*rate));
   if(!isSweep(f0)){
    // steady pitch: a decaying phasor (one complex multiply per sample, no trig)
    const w=TWO_PI*f0*ratio*dets[p]/rate,mag=Math.exp(-k/rate),cr=mag*Math.cos(w),ci=mag*Math.sin(w);
    let re=1,im=0;
    for(let i=0;i<n;i++){
     const nr=re*cr-im*ci;im=re*ci+im*cr;re=nr;
     const edge=(i<rampIn?i/rampIn:1)*(n-i<rampOut?(n-i)/rampOut:1);
     buf[s+i]+=im*gain*edge;
    }
   }else{
    let ph=0;
    for(let i=0;i<n;i++){
     const age=i/rate;
     ph+=sweep(f0,i/n)*ratio*dets[p]/rate;
     buf[s+i]+=Math.sin(TWO_PI*ph)*gain*Math.exp(-age*k)*Math.min(1,i/rampIn)*Math.min(1,(n-i)/rampOut);
    }
   }
  }
  if(o.strike){
   const tn=Math.round(.006*rate),g=noiseGen('white',rng),kk=clamp(TWO_PI*(o.strikeHz||3500)/rate,.02,.9);
   let lp=0;
   for(let i=0;i<tn&&s+i<buf.length;i++){lp+=(g()-lp)*kk;buf[s+i]+=lp*(1-i/tn)*o.strike*amp}
  }
  return buf;
 };
 D.pluck=(buf,o={})=>{
  const [s,e]=span(buf,o),rate=D.rate,f=o.f??220,N=Math.max(2,Math.round(rate/f)),rng=R(o),line=new F32(N);
  const decay=o.decay??.996,bright=clamp(o.bright??.5,0,1),amp=o.a??1,n=e-s;
  for(let i=0;i<N;i++)line[i]=rng()*2-1;
  let idx=0;
  for(let i=0;i<n;i++){
   const cur=line[idx],next=line[(idx+1)%N];
   buf[s+i]+=cur*amp*Math.min(1,(n-i)/(.004*rate));
   line[idx]=((1-bright*.5)*cur+bright*.5*next)*decay;
   idx=(idx+1)%N;
  }
  return buf;
 };
 // ---- bubbles, grains, clicks ----------------------------------------------------------
 D.bubble=(buf,o={})=>{
  const rate=D.rate,f=o.f??900,tau=o.tau??(.003+8/f),rise=o.rise??.6,amp=o.a??1;
  const s=Math.max(0,Math.round((o.t||0)*rate)),n=Math.min(buf.length-s,Math.round(tau*6*rate)),decay=Math.exp(-1/(tau*rate)),chirp=Math.round(tau*2*rate);
  let ph=0,env=amp;
  for(let i=0;i<n;i++){
   const fr=f*(1+rise*(i<chirp?i/chirp:1));
   ph+=fr/rate;env*=decay;
   buf[s+i]+=Math.sin(TWO_PI*ph)*env*(i<13?i/13:1);
  }
  return buf;
 };
 D.bubbles=(buf,o={})=>{
  const [s,e]=span(buf,o),rng=R(o),dur=(e-s)/D.rate,env=envFn(o.env??'flat',dur),amp=o.a??1,fmin=o.fmin??500,fmax=o.fmax??1800;
  let t=0;
  while(t<dur){
   const rt=Math.max(.1,sweep(o.rate??12,t/dur));
   t+=-Math.log(1-rng())/rt;
   if(t>=dur)break;
   D.bubble(buf,{f:fmin*Math.pow(fmax/fmin,rng()*rng()),tau:o.tau,rise:o.rise,t:s/D.rate+t,a:amp*env(t)*(.35+.65*rng())});
  }
  return buf;
 };
 D.click=(buf,o={})=>{
  const rate=D.rate,s=Math.round((o.t||0)*rate),amp=o.a??1;
  if(s<0||s>=buf.length)return buf;
  if(o.f){
   const len=o.len??.01,n=Math.min(buf.length-s,Math.round(len*rate));
   for(let i=0;i<n;i++)buf[s+i]+=Math.sin(TWO_PI*o.f*i/rate)*Math.exp(-i/rate/(len/5))*amp;
  }else{
   const n=Math.max(1,Math.round((o.len??.0003)*rate));
   for(let i=0;i<n&&s+i<buf.length;i++)buf[s+i]+=amp*(1-i/n);
  }
  return buf;
 };
 D.grains=(buf,o={})=>{
  const [s,e]=span(buf,o),rate=D.rate,dur=(e-s)/rate,rng=R(o),env=envFn(o.env??'flat',dur),amp=o.a??1;
  const [flo,fhi]=o.f||[800,4000],[llo,lhi]=o.len||[.002,.008],[alo,ahi]=o.amp||[.3,1],kind=o.kind||'click';
  let t=0;
  while(t<dur){
   t+=-Math.log(1-rng())/Math.max(.1,sweep(o.rate??40,t/dur));
   if(t>=dur)break;
   const f=flo*Math.pow(fhi/flo,rng()),len=llo+(lhi-llo)*rng(),a=(alo+(ahi-alo)*rng())*env(t)*amp,at=s/rate+t;
   if(kind==='bubble')D.bubble(buf,{f,t:at,a,tau:len/4});
   else if(kind==='click')D.click(buf,{t:at,a:a*(rng()<.5?-1:1),len:Math.min(len,.0015)});
   else{
    const gs=Math.round(at*rate),gn=Math.min(buf.length-gs,Math.round(len*rate));
    let ph=0,lp=0;const kk=clamp(TWO_PI*f/rate,.02,.95);
    for(let i=0;i<gn;i++){
     const w=Math.exp(-i/Math.max(1,gn)*(kind==='crackle'?6:4))*Math.min(1,i/8);
     let v;
     if(kind==='sine'){ph+=f/rate;v=Math.sin(TWO_PI*ph)}
     else if(kind==='tick'){ph+=f/rate;v=Math.sin(TWO_PI*ph)*.7+(rng()*2-1)*.3}
     else{lp+=((rng()*2-1)-lp)*kk;v=lp*2}
     buf[gs+i]+=v*w*a;
    }
   }
  }
  return buf;
 };
 // ---- shaping / modulation ------------------------------------------------------------------
 D.shape=(buf,o={})=>{
  const [s,e]=span(buf,o),drive=o.drive??2,mix=o.mix??1,bias=o.bias||0,type=o.type||'tanh',norm=type==='tanh'?1/Math.tanh(drive):1;
  for(let i=s;i<e;i++){
   const x=buf[i];let y;
   if(type==='fold'){let v=x*drive+bias;v=((v+1)%4+4)%4;y=v<2?v-1:3-v}
   else if(type==='clip')y=clamp(x*drive+bias,-1,1);
   else if(type==='asym'){const v=x*drive+bias;y=v>=0?Math.tanh(v):Math.tanh(v*.5)*1.6}
   else y=Math.tanh(x*drive+bias)*norm;
   buf[i]=x+(y-x)*mix;
  }
  return buf;
 };
 D.softclip=(buf,k=1)=>{
  const t=Math.tanh(k);
  for(const c of isStereo(buf)?buf:[buf])for(let i=0;i<c.length;i++)c[i]=Math.tanh(c[i]*k)/t;
  return buf;
 };
 D.crush=(buf,o={})=>{
  const levels=Math.pow(2,(o.bits??8)-1),down=Math.max(1,Math.round(o.down||1));
  let held=0;
  for(let i=0;i<buf.length;i++){if(i%down===0)held=Math.round(buf[i]*levels)/levels;buf[i]=held}
  return buf;
 };
 D.tremolo=(buf,o={})=>{
  const [s,e]=span(buf,o),rate=o.rate??6,depth=o.depth??.5;
  for(let i=s;i<e;i++)buf[i]*=1-depth*(.5+.5*Math.sin(TWO_PI*rate*(i-s)/D.rate));
  return buf;
 };
 D.vibrato=(buf,o={})=>{
  const [s,e]=span(buf,o),copy=buf.slice(),rate=o.rate??5,depth=(o.depth??.0012)*D.rate;
  for(let i=s;i<e;i++){
   const pos=i-depth*(1+Math.sin(TWO_PI*rate*(i-s)/D.rate)),i0=Math.floor(pos),fr=pos-i0;
   const a=copy[clamp(i0,0,copy.length-1)],b=copy[clamp(i0+1,0,copy.length-1)];
   buf[i]=a+(b-a)*fr;
  }
  return buf;
 };
 D.comb=(buf,o={})=>{
  const d=Math.max(1,Math.round((o.delay??.004)*D.rate)),fb=o.fb??.7,mix=o.mix??.6,[s,e]=span(buf,o),line=new F32(d);
  let idx=0;
  for(let i=s;i<e;i++){
   const x=buf[i],y=line[idx];
   line[idx]=x+y*fb;idx=(idx+1)%d;
   buf[i]=x*(1-mix*.5)+y*mix;
  }
  return buf;
 };
 D.echo=(buf,o={})=>{
  const d=Math.max(1,Math.round((o.time??.2)*D.rate)),fb=o.fb??.4,mix=o.mix??.4,damp=o.damp??.3,n=buf.length;
  const wet=new F32(n);let lp=0;
  for(let i=0;i<n;i++){
   const fed=i>=d?wet[i-d]*fb+buf[i-d]:0;
   lp+=(fed-lp)*(1-damp);wet[i]=lp;
  }
  for(let i=0;i<n;i++)buf[i]+=wet[i]*mix;
  return buf;
 };
 // Freeverb: 8 damped combs in parallel into 4 allpasses; delays scaled from 44.1 kHz.
 const COMBS=[1116,1188,1277,1356,1422,1491,1557,1617],ALLPASS=[556,441,341,225];
 D.reverb=(buf,o={})=>{
  const rate=D.rate,decay=o.decay??1.2,size=o.size??1,damp=clamp(o.damp??.4,0,.95),mix=o.mix??.25,pre=Math.round((o.pre??.012)*rate);
  const tail=Math.round(Math.min(4,decay)*rate),total=buf.length+tail,scale=rate/44100*size,chans=o.stereo?2:1;
  const out=[];
  for(let c=0;c<chans;c++){
   const wet=new F32(total),combs=COMBS.map(d=>{const L=Math.max(8,Math.round((d+c*23)*scale));return {line:new F32(L),i:0,lp:0,fb:Math.pow(10,-3*(L/rate)/Math.max(.05,decay))}});
   const aps=ALLPASS.map(d=>({line:new F32(Math.max(4,Math.round((d+c*11)*scale))),i:0}));
   for(let i=0;i<total;i++){
    const x=i-pre>=0&&i-pre<buf.length?buf[i-pre]*.015:0;
    let y=0;
    for(const cb of combs){
     const L=cb.line.length,v=cb.line[cb.i];
     cb.lp=v*(1-damp)+cb.lp*damp;
     cb.line[cb.i]=x+cb.lp*cb.fb;cb.i=cb.i+1===L?0:cb.i+1;y+=v;
    }
    for(const ap of aps){const L=ap.line.length,b=ap.line[ap.i];ap.line[ap.i]=y+b*.5;ap.i=ap.i+1===L?0:ap.i+1;y=b-y}
    wet[i]=y;
   }
   const res=new F32(total);
   for(let i=0;i<total;i++)res[i]=(i<buf.length?buf[i]*(1-mix*.5):0)+wet[i]*mix*8;
   out.push(res);
  }
  if(chans===1)return out[0];
  if(o.width!=null&&o.width!==1)D.widen(out,o.width);
  return out;
 };
 D.impulse=(sec,o={})=>{
  const rate=o.rate||D.rate,n=Math.floor(sec*rate),rng=o.rng||D.rng(77),decay=o.decay??sec,damp=o.damp??.5,pre=Math.round((o.pre??.012)*rate);
  const out=[new F32(n),new F32(n)];
  for(let c=0;c<2;c++){
   let lp=0;const d=out[c];
   for(let i=pre;i<n;i++){
    const x=(i-pre)/rate,k=clamp(.7-damp*.6*Math.min(1,x/decay),.04,.95);
    let v=rng()*2-1;
    if(o.density&&rng()>o.density)v*=.15;
    lp+=(v-lp)*k;
    let w=lp*Math.pow(10,-3*x/Math.max(.05,decay));
    if(o.flutter)w*=1+.5*Math.sin(TWO_PI*o.flutter*x+c);
    if(o.metal)w+=(rng()*2-1)*.04*Math.exp(-x*8);
    d[i]=w;
   }
   for(let r=0;r<6;r++){const at=pre+Math.round((.004+rng()*.04)*rate*(1+c*.1));if(at<n)d[at]+=(rng()*2-1)*.6}
  }
  return out;
 };
 // ---- buffer utilities --------------------------------------------------------------------------
 D.pad=(buf,sec)=>{const mk=b=>{const r=new F32(b.length+Math.round(sec*D.rate));r.set(b);return r};return isStereo(buf)?[mk(buf[0]),mk(buf[1])]:mk(buf)};
 D.slice=(buf,from,to)=>{const f=b=>b.slice(Math.round(from*D.rate),to==null?b.length:Math.round(to*D.rate));return isStereo(buf)?[f(buf[0]),f(buf[1])]:f(buf)};
 D.concat=(a,b)=>{const f=(x,y)=>{const r=new F32(x.length+y.length);r.set(x);r.set(y,x.length);return r};return isStereo(a)?[f(a[0],b[0]),f(a[1],b[1])]:f(a,b)};
 D.reverse=buf=>{for(const c of isStereo(buf)?buf:[buf])c.reverse();return buf};
 D.resample=(buf,ratio)=>{
  const f=b=>{const n=Math.max(1,Math.floor(b.length/ratio)),r=new F32(n);for(let i=0;i<n;i++){const p=i*ratio,i0=Math.floor(p);r[i]=b[i0]+((b[Math.min(b.length-1,i0+1)]-b[i0])*(p-i0))}return r};
  return isStereo(buf)?[f(buf[0]),f(buf[1])]:f(buf);
 };
 // Crossfade the tail into the head so a looped buffer has no seam. The result is `xf` seconds shorter.
 D.loopify=(buf,xf=.25)=>{
  const f=b=>{
   const x=Math.min(Math.round(xf*D.rate),Math.floor(b.length/3)),n=b.length-x,r=new F32(n);
   for(let i=0;i<n;i++)r[i]=b[i];
   for(let i=0;i<x;i++){const w=.5-.5*Math.cos(Math.PI*i/x);r[i]=b[i]*w+b[n+i]*(1-w)}
   return r;
  };
  return isStereo(buf)?[f(buf[0]),f(buf[1])]:f(buf);
 };
 D.mono=buf=>{if(!isStereo(buf))return buf;if(buf.length<2)return buf[0];const r=new F32(buf[0].length);for(let i=0;i<r.length;i++)r[i]=(buf[0][i]+buf[1][i])*.5;return r};
 D.pan=(mono,pos=0)=>{
  const a=(clamp(pos,-1,1)+1)*Math.PI/4,l=Math.cos(a)*1.4142,r=Math.sin(a)*1.4142,L=new F32(mono.length),Rr=new F32(mono.length);
  for(let i=0;i<mono.length;i++){L[i]=mono[i]*l;Rr[i]=mono[i]*r}
  return [L,Rr];
 };
 D.widen=(st,amt=1.4)=>{
  for(let i=0;i<st[0].length;i++){const m=(st[0][i]+st[1][i])*.5,s=(st[0][i]-st[1][i])*.5*amt;st[0][i]=m+s;st[1][i]=m-s}
  return st;
 };
 D.haas=(mono,o={})=>{
  const d=Math.round((o.ms??12)/1000*D.rate),L=new F32(mono.length+d),Rr=new F32(mono.length+d);
  L.set(mono,o.side==='left'?d:0);Rr.set(mono,o.side==='left'?0:d);
  return [L,Rr];
 };
 D.stereo=(mono,o={})=>{
  const st=o.haas?D.haas(mono,{ms:o.haas}):[mono.slice(),mono.slice()];
  if(o.pan){const a=(clamp(o.pan,-1,1)+1)*Math.PI/4,l=Math.cos(a)*1.4142,r=Math.sin(a)*1.4142;for(let i=0;i<st[0].length;i++){st[0][i]*=l;st[1][i]*=r}}
  if(o.width&&o.width!==1)D.widen(st,o.width);
  return st;
 };
 D.mix=(dst,src,o={})=>{
  const off=Math.round((o.t||0)*D.rate),g=o.gain??1,dS=isStereo(dst),sS=isStereo(src);
  const add=(d,s)=>{for(let i=0;i<s.length;i++){const j=off+i;if(j>=0&&j<d.length)d[j]+=s[i]*g}};
  if(dS){add(dst[0],sS?src[0]:src);add(dst[1],sS?src[1]:src)}
  else add(dst,sS?D.mono(src):src);
  return dst;
 };
 D.gain=(buf,g)=>{for(const c of isStereo(buf)?buf:[buf])for(let i=0;i<c.length;i++)c[i]*=g;return buf};
 D.fade=(buf,inS=.003,outS=.01)=>{
  for(const c of isStereo(buf)?buf:[buf]){
   const a=Math.min(c.length,Math.round(inS*D.rate)),b=Math.min(c.length,Math.round(outS*D.rate));
   for(let i=0;i<a;i++)c[i]*=i/a;
   for(let i=0;i<b;i++)c[c.length-1-i]*=i/b;
  }
  return buf;
 };
 D.peak=buf=>{let m=0;for(const c of isStereo(buf)?buf:[buf])for(let i=0;i<c.length;i++){const v=Math.abs(c[i]);if(v>m)m=v}return m};
 D.rms=buf=>{let e=0,n=0;for(const c of isStereo(buf)?buf:[buf]){for(let i=0;i<c.length;i++)e+=c[i]*c[i];n+=c.length}return n?Math.sqrt(e/n):0};
 D.norm=(buf,peak=.9)=>{const m=D.peak(buf);if(m>1e-9)D.gain(buf,peak/m);return buf};
 D.dc=buf=>{for(const c of isStereo(buf)?buf:[buf]){let m=0;for(let i=0;i<c.length;i++)m+=c[i];m/=Math.max(1,c.length);for(let i=0;i<c.length;i++)c[i]-=m}return buf};
 // In-place radix-2 FFT.
 D.fft=(re,im)=>{
  const n=re.length;
  for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){
   const ang=-TWO_PI/len,wr=Math.cos(ang),wi=Math.sin(ang);
   for(let i=0;i<n;i+=len){
    let cr=1,ci=0;
    for(let k=0;k<len/2;k++){
     const a=i+k,b=a+len/2,tr=re[b]*cr-im[b]*ci,ti=re[b]*ci+im[b]*cr;
     re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti;
     const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr;
    }
   }
  }
 };
 D.centroid=buf=>{
  const m=isStereo(buf)?D.mono(buf):buf,N=1024;
  if(m.length<64)return 0;
  const re=new Float64Array(N),im=new Float64Array(N),hop=Math.max(N/2,Math.floor(m.length/150));
  let num=0,den=0;
  for(let s=0;s===0||s+N<=m.length;s+=hop){
   for(let i=0;i<N;i++){const v=m[s+i]||0;re[i]=v*(.5-.5*Math.cos(TWO_PI*i/N));im[i]=0}
   D.fft(re,im);
   for(let k=1;k<N/2;k++){const p=re[k]*re[k]+im[k]*im[k];num+=p*k*D.rate/N;den+=p}
  }
  return den>1e-12?num/den:0;
 };
 return D;
})();
