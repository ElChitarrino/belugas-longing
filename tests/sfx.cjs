'use strict';
// SFX engine tests: DSP library, registry, cache, voice manager, emitters, spatial maths, ducking, reverb zones,
// settings persistence, back-compat of playFoley, node-leak checks. Runs the real dist files in a vm with a Web Audio mock.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadSfx,createAudioMock}=require('./audio-mock.cjs');
const dist=path.join(__dirname,'..','dist');
const read=f=>fs.readFileSync(path.join(dist,f),'utf8');
let checks=0;
const ok=(cond,message)=>{assert(cond,message);checks++};
const eq=(a,b,message)=>{assert.equal(a,b,message);checks++};

// ---------------------------------------------------------------- 1. DSP library
{
 const g=loadSfx({ambience:false,withAudioJs:false}),dsp=g.dsp;
 const finite=b=>(Array.isArray(b)?b:[b]).every(c=>c.every(Number.isFinite));
 const peak=b=>dsp.peak(b);
 eq(dsp.rate,32000,'default rate is 32 kHz');
 const make=(fn)=>{const b=dsp.buf(.5);fn(b);return b};
 const cases={
  sine:b=>dsp.sine(b,{f:[200,800],a:.8}),tri:b=>dsp.tri(b,{f:300,a:.8}),saw:b=>dsp.saw(b,{f:[100,400],a:.8,vib:{rate:5,depth:.4}}),square:b=>dsp.square(b,{f:220,a:.8,pw:.3}),
  fm:b=>dsp.osc(b,{f:300,a:.8,fm:{r:2.5,i:4,decay:.2}}),ring:b=>dsp.osc(b,{f:300,ring:80}),
  noiseWhite:b=>dsp.noise(b,{a:.8}),noisePink:b=>dsp.noise(b,{color:'pink',a:.8}),noiseBrown:b=>dsp.noise(b,{color:'brown',a:.8}),
  lp:b=>dsp.fnoise(b,{type:'lowpass',f:[3000,300],q:1}),hp:b=>dsp.fnoise(b,{type:'highpass',f:2000}),bp:b=>dsp.fnoise(b,{type:'bandpass',f:[300,3000],q:3,order:2}),notch:b=>dsp.fnoise(b,{type:'notch',f:1000}),
  formant:b=>dsp.formant(b,{f0:[150,220],vowel:['a','o'],vib:{rate:5,depth:.3}}),whisper:b=>dsp.formant(b,{vowel:'e',whisper:true}),
  modal:b=>dsp.modal(b,{f:440,mode:'bell',decay:.4,strike:.5}),metal:b=>dsp.modal(b,{f:[600,400],mode:'metal',decay:.3}),pluck:b=>dsp.pluck(b,{f:200,a:.8}),
  grains:b=>dsp.grains(b,{rate:80,kind:'crackle'}),grainsSine:b=>dsp.grains(b,{rate:30,kind:'sine'}),bubbles:b=>dsp.bubbles(b,{rate:30}),bubble:b=>dsp.bubble(b,{f:700}),click:b=>{dsp.click(b,{t:.1});dsp.click(b,{t:.2,f:2000})},
  shape:b=>{dsp.sine(b,{f:200});dsp.shape(b,{type:'fold',drive:3});dsp.shape(b,{type:'asym'});dsp.crush(b,{bits:6,down:3})},
  mods:b=>{dsp.noise(b,{});dsp.tremolo(b,{});dsp.vibrato(b,{});dsp.comb(b,{});dsp.echo(b,{});dsp.filter(b,{type:'peak',f:800,g:6});dsp.filter(b,{type:'lowshelf',f:200,g:-4});dsp.filter(b,{type:'highshelf',f:4000,g:3})}
 };
 for(const [name,fn] of Object.entries(cases)){
  const a=make(fn);
  ok(finite(a),name+' is finite');ok(peak(a)>0,name+' makes sound');ok(peak(a)<8,name+' is bounded ('+peak(a).toFixed(2)+')');
 }
 // Deterministic per seed, different between seeds.
 const noisy=seed=>{const b=dsp.buf(.2);dsp.noise(b,{rng:dsp.rng(seed)});dsp.fnoise(b,{type:'bandpass',f:900,q:2,rng:dsp.rng(seed+1)});dsp.grains(b,{rate:60,rng:dsp.rng(seed+2)});return b};
 ok(noisy(5).every((v,i)=>v===noisy(5)[i]),'same seed, same samples');ok(noisy(5).some((v,i)=>v!==noisy(6)[i]),'different seed, different samples');
 { // default rng is reseedable
  dsp.seed(9);const a=dsp.buf(.1);dsp.noise(a,{});dsp.seed(9);const b=dsp.buf(.1);dsp.noise(b,{});ok(a.every((v,i)=>v===b[i]),'dsp.seed makes unseeded calls deterministic');
 }
 const r=dsp.rng(3);for(let i=0;i<500;i++){const v=r();ok(v>=0&&v<1,'rng range')}
 ok(dsp.rng(3).range(5,6)>=5,'rng.range');
 // Spectral behaviour.
 const hi=dsp.buf(.4),lo=dsp.buf(.4);dsp.sine(hi,{f:4000,env:'flat'});dsp.sine(lo,{f:200,env:'flat'});
 ok(dsp.centroid(hi)>dsp.centroid(lo)*5,'centroid separates high and low tones');
 ok(Math.abs(dsp.centroid(hi)-4000)<250,'centroid of a 4 kHz sine is near 4 kHz ('+dsp.centroid(hi).toFixed(0)+')');
 const wide=dsp.buf(.6),dark=dsp.buf(.6);dsp.noise(wide,{env:'flat',rng:dsp.rng(1)});dsp.noise(dark,{env:'flat',rng:dsp.rng(1)});dsp.filter(dark,{type:'lowpass',f:500});
 ok(dsp.centroid(dark)<dsp.centroid(wide)*.4,'lowpass darkens noise');
 ok(dsp.rms(dark)<dsp.rms(wide),'lowpass removes energy');
 const ring=dsp.buf(1);dsp.modal(ring,{f:500,mode:'glass',decay:.4});
 const early=dsp.rms(dsp.slice(ring,0,.1)),late=dsp.rms(dsp.slice(ring,.6,.9));ok(late<early*.25,'modal ring decays');
 // Envelopes and edges: no clicks at start or end.
 const t=dsp.buf(.3);dsp.sine(t,{f:300,env:'flat'});ok(Math.abs(t[0])<.02&&Math.abs(t[t.length-1])<.02,'edges are faded');
 const adsr=dsp.buf(.5);dsp.sine(adsr,{f:200,env:{a:.05,d:.1,s:.5,r:.1}});ok(finite(adsr)&&peak(adsr)<=1.01,'ADSR env');
 const bp=dsp.buf(.5);dsp.sine(bp,{f:200,env:[[0,0],[.1,1],[.3,.2],[.5,0]]});ok(peak(bp)<=1.01&&peak(bp)>.8,'breakpoint env');
 // Reverb, echo, loop, stereo, mix, norm.
 const dry=dsp.buf(.2);dsp.click(dry,{a:1});const wet=dsp.reverb(dsp.pad(dry,.1),{decay:1,mix:.5});
 ok(wet.length>dry.length+dsp.rate*.5,'reverb adds a tail');ok(finite(wet),'reverb finite');
 const st=dsp.reverb(dry,{decay:.6,stereo:true,width:1.3});ok(Array.isArray(st)&&st.length===2&&finite(st),'stereo reverb');
 const ir=dsp.impulse(1.2,{decay:1,rate:48000});ok(ir.length===2&&ir[0].length===Math.floor(1.2*48000)&&finite(ir),'impulse response');
 const loopSrc=dsp.buf(1);dsp.noise(loopSrc,{env:'flat',rng:dsp.rng(8)});const loop=dsp.loopify(loopSrc,.2);
 eq(loop.length,loopSrc.length-Math.round(.2*dsp.rate),'loopify shortens by the crossfade');
 ok(Math.abs(loop[0]-loopSrc[loop.length])<1e-6,'loop head continues from the original tail (seamless wrap)');
 const [L,Rr]=dsp.pan(Float32Array.from([1,1,1]),-1);ok(L[0]>1.3&&Math.abs(Rr[0])<1e-6,'hard left pan');
 const [cl,cr]=dsp.pan(Float32Array.from([1]),0);ok(Math.abs(cl[0]**2+cr[0]**2-2)<1e-3,'constant power pan');
 const h=dsp.haas(Float32Array.from([1,0,0,0,0]),{ms:1});ok(h[0].length>5,'haas delays one side');
 const s2=dsp.stereo(dsp.buf(.1).fill(.1),{pan:.5,width:1.5});ok(finite(s2),'stereo helper');
 const m1=dsp.buf(.2),m2=dsp.buf(.1).fill(.5);dsp.mix(m1,m2,{t:.05,gain:.5});ok(Math.abs(m1[Math.round(.06*dsp.rate)]-.25)<1e-6&&m1[0]===0,'mix at offset');
 const nrm=dsp.buf(.1).fill(.2);dsp.norm(nrm,.8);ok(Math.abs(dsp.peak(nrm)-.8)<1e-6,'norm to peak');
 const stn=[dsp.buf(.1).fill(.2),dsp.buf(.1).fill(.1)];dsp.norm(stn,.5);ok(Math.abs(dsp.peak(stn)-.5)<1e-6&&Math.abs(stn[1][0]*2-stn[0][0])<1e-6,'stereo norm keeps balance');
 const dc=dsp.buf(.1).fill(.3);dsp.dc(dc);ok(Math.abs(dc[10])<1e-6,'dc removal');
 ok(Math.abs(dsp.db(.5)+6.02)<.05&&Math.abs(dsp.lin(-6.02)-.5)<.01,'db helpers');ok(Math.abs(dsp.hz(69)-440)<1e-9,'midi to Hz');
 const sc=dsp.buf(.2).fill(.9);dsp.softclip(sc,2);ok(peak(sc)<=1.0001,'softclip');
 const rs=dsp.resample(dsp.buf(.2).fill(1),2);ok(Math.abs(rs.length-dsp.buf(.2).length/2)<=1,'resample');
 ok(dsp.sweep([100,400],.5)>199&&dsp.sweep([100,400],.5)<201,'geometric sweep midpoint');ok(dsp.sweep([100,400,'lin'],.5)===250,'linear sweep');
 // rate is honoured by every length computation
 dsp.rate=44100;ok(dsp.buf(1).length===44100,'buffers follow dsp.rate');dsp.rate=32000;
}

// ---------------------------------------------------------------- 2. registry, rendering and cache
const SYN=`
sfxRegister('t.beep',{dur:.3,variants:3,synth:(rng,v,d)=>{const b=d.buf(.3);d.sine(b,{f:[400+v*150,200],a:.8});d.noise(b,{a:.2,rng});return b}});
sfxRegister('t.loop',{dur:1,loop:true,bus:'amb',range:20,synth:(rng,v,d)=>{const b=d.buf(1);d.fnoise(b,{type:'bandpass',f:500,q:2,env:'flat',rng});return b}});
sfxRegister('t.stereo',{dur:.2,variants:1,stereo:true,synth:(rng,v,d)=>{const b=d.buf(.2);d.sine(b,{f:300});return d.pan(b,.5)}});
sfxRegister('t.cool',{dur:.1,variants:1,cooldown:1,synth:(rng,v,d)=>{const b=d.buf(.1);d.sine(b,{f:300});return b}});
sfxRegister('t.two',{dur:.1,variants:1,maxVoices:2,synth:(rng,v,d)=>{const b=d.buf(2);d.sine(b,{f:300,env:'flat'});return b}});
sfxRegister('t.low',{dur:2,variants:1,priority:1,maxVoices:50,synth:(rng,v,d)=>{const b=d.buf(2);d.sine(b,{f:300,env:'flat'});return b}});
sfxRegister('t.high',{dur:2,variants:1,priority:9,maxVoices:50,synth:(rng,v,d)=>{const b=d.buf(2);d.sine(b,{f:500,env:'flat'});return b}});
`;
{
 const g=loadSfx();g.run(SYN);
 const {run,tick,mock}=g;
 ok(run('sfxHas("t.beep")')&&!run('sfxHas("nope")'),'sfxHas');
 ok(run('sfxNames()').includes('t.beep')&&!run('sfxNames()').includes('tide'),'sfxNames excludes legacy');
 ok(run('sfxNames(true)').includes('tide'),'sfxNames(true) includes legacy foley');
 assert.throws(()=>run('sfxRegister("bad",{})'),/synth/);checks++;
 // determinism and variants
 const a0=run('sfxSynth("t.beep",0)'),a0b=run('sfxSynth("t.beep",0)'),a1=run('sfxSynth("t.beep",1)');
 ok(a0.channels[0].every((v,i)=>v===a0b.channels[0][i]),'variant renders are deterministic');
 ok(a0.channels[0].some((v,i)=>v!==a1.channels[0][i]),'variants differ');
 eq(run('sfxSynth("t.stereo",0)').channels.length,2,'stereo synth keeps two channels');
 eq(run('dsp.rate'),32000,'sfxSynth restores dsp.rate');
 // override of a legacy name wins
 const legacy=run('sfxSynth("tide",0)');eq(legacy.rate,24000,'legacy foley keeps its 24 kHz rate');
 run('sfxRegister("tide",{dur:.2,variants:1,synth:(r,v,d)=>{const b=d.buf(.2);d.sine(b,{f:900});return b}})');
 ok(run('sfxSynth("tide",0)').rate===32000&&run('sfxHas("tide")'),'registering a legacy name overrides it');
 // clipping synth is limited, NaN is scrubbed
 run('sfxRegister("t.hot",{variants:1,synth:(r,v,d)=>{const b=d.buf(.1);b.fill(5);b[3]=NaN;return b}})');
 const hot=run('sfxSynth("t.hot",0)');ok(hot.channels[0].every(Number.isFinite)&&Math.max(...hot.channels[0])<=1&&hot.rawPeak>=5&&hot.bad===1,'engine limits and scrubs bad synth output');
 // looped sounds get a seamless seam (shorter than raw)
 ok(run('sfxSynth("t.loop",0)').channels[0].length<32000,'loop buffers are crossfaded');
 // LRU cache: small cap evicts the oldest
 run('sfxState.maxBytes=200000');
 for(let i=0;i<6;i++)run(`sfxRenderInto("t.low",0);sfxRenderInto("t.two",0);sfxRenderInto("t.beep",${i%3});sfxRenderInto("t.high",0)`);
 ok(run('sfxState.cacheBytes')<=200000+300000,'cache respects its cap (one entry of slack)');
 run('sfxState.maxBytes=96*1048576;sfxState.cache.clear();sfxState.cacheBytes=0');
 // render budget: with a slow synth the second uncached sound in a frame is deferred, then plays next frame
 const clock={t:0};
 const gb=loadSfx({performance:{now:()=>clock.t},globals:{__spend:ms=>{clock.t+=ms}}});
 gb.run(`sfxRegister('slow.a',{variants:1,synth:(r,v,d)=>{__spend(8);const b=d.buf(.1);d.sine(b,{f:300});return b}});sfxRegister('slow.b',{variants:1,synth:(r,v,d)=>{__spend(8);const b=d.buf(.1);d.sine(b,{f:300});return b}});`);
 gb.tick(.05);
 const h1=gb.run('sfx("slow.a",null)'),h2=gb.run('sfx("slow.b",null)');
 ok(h1.playing,'first uncached sound renders immediately');eq(gb.run('sfxState.pending.length'),1,'second sound over budget is deferred');
 gb.tick(.1);eq(gb.run('sfxState.pending.length'),0,'deferred sound starts on a later frame');ok(gb.run('sfxStats()').played>=2,'deferred sound played');
 // pre-warm fills the cache in slices
 const gw=loadSfx();gw.run(SYN+'sfxRegister("w1",{warm:true,variants:2,synth:(r,v,d)=>d.buf(.1)});');
 gw.run('sfxPrewarm()');ok(gw.run('sfxState.warmQueue.length')>=3,'prewarm queues the sounds');
 while(gw.run('sfxWarmStep(50)')>0);ok(gw.run('sfxState.cache.has("w1#0")&&sfxState.cache.has("w1#1")&&sfxState.cache.has("t.beep#0")'),'prewarm renders warm sounds and variant 0 of the rest');
}

// ---------------------------------------------------------------- 3. playback, voices, buses
{
 const g=loadSfx();g.run(SYN);const {run,tick,mock}=g;
 tick(.1);
 const h=run('sfx("t.beep",{x:3,y:50,z:4})');
 ok(h.playing,'sfx returns a playing handle');
 const gb=run('sfxState.voices[0]');ok(gb&&gb.panner&&gb.panner.panningModel==='HRTF','positional voices use an HRTF panner');
 eq(mock.listener.forwardZ.value,-1,'listener faces game +z as Web Audio -z (mirrored)');
 ok(gb.panner.positionX.value===3&&gb.panner.positionZ.value===-4,'panner position mirrors z');
 // listener yaw
 run('viewYaw=Math.PI/2');tick(.05);ok(Math.abs(mock.listener.forwardX.value-1)<1e-6,'listener follows viewYaw');run('viewYaw=0');tick(.05);
 // a source on Sola's right (+x with yaw 0) is on the listener's right in Web Audio terms (right = forward x up)
 // forward (0,0,-1) x up (0,1,0) = (1,0,0): positive x is right.
 ok(mock.listener.forwardZ.value===-1&&mock.listener.upY.value===1,'listener up vector');
 tick(.8);eq(run('sfxStats().voices'),0,'one-shot ends and is removed');
 // inert handle when dropped
 const far=run('sfx("t.beep",{x:500,y:50,z:0})');ok(!far.playing&&typeof far.stop==='function'&&typeof far.set==='function','out-of-range returns an inert handle');far.stop();far.set({vol:1});
 ok(run('sfxStats().dropped.range')>=1,'range cull counted');
 ok(!run('sfx("t.beep",{x:1,y:50,z:1},{vol:.0005})').playing,'inaudible sounds are skipped');
 // cooldown
 run('sfx("t.cool",null)');const c2=run('sfx("t.cool",null)');ok(!c2.playing&&run('sfxStats().dropped.cooldown')===1,'cooldown blocks a repeat');
 tick(1.1);ok(run('sfx("t.cool",null)').playing,'cooldown expires');
 // per-name maxVoices
 run('sfx("t.two",null);sfx("t.two",null)');const third=run('sfx("t.two",null,{priority:5})');
 eq(run('sfxState.voices.filter(v=>v.name==="t.two").length'),2,'per-name voice limit');ok(run('sfxStats().dropped.maxVoices')+run('sfxStats().stolen')>=1,'excess voice dropped or stolen');
 run('sfxStopAll(.05)');tick(1);
 // global cap with priority stealing
 run('sfxState.maxVoices=6;sfxState.maxPerFrame=99');
 for(let i=0;i<6;i++)run('sfx("t.low",null)');
 eq(run('sfxState.voices.length'),6,'cap reached');
 const low=run('sfx("t.low",null)');ok(!low.playing,'equal priority newcomer is dropped at the cap');
 const high=run('sfx("t.high",null)');ok(high.playing&&run('sfxStats().stolen')>=1,'higher priority steals a voice');
 tick(.05);eq(run('sfxState.voices.length'),6,'cap holds after stealing');
 run('sfxStopAll(.05)');tick(1);
 // per-frame spawn limit
 run('sfxState.maxVoices=40;sfxState.maxPerFrame=3;sfxState.frameStart=-1');
 for(let i=0;i<8;i++)run('sfx("t.beep",null,{variant:0})');
 ok(run('sfxStats().dropped.rate')>=1,'per-frame rate limit');
 run('sfxState.maxPerFrame=10');
 // handle.set and stop
 tick(1);
 const mv=run('sfx("t.low",{x:2,y:50,z:2})');mv.set({x:6,y:50,z:0,vol:.5});tick(.2);
 const v0=run('sfxState.voices[0]');ok(v0.pos.x===6&&v0.panner.positionX.value===6,'handle.set moves the source');
 mv.stop(.05);tick(.6);ok(!mv.playing,'handle.stop ends the voice');
 // follow: a moving enemy
 run('globalThis.__e={x:5,y:50,z:5}');run('sfx("t.low",__e,{follow:true})');run('__e.x=9');tick(.3);ok(run('sfxState.voices[0].panner.positionX.value')===9,'follow:true tracks a moving object');
 run('sfxStopAll(.05)');tick(1);
 // gating: menu silences sfx but not the UI bus; mute silences all
 run("mode='menu'");ok(!run('sfx("t.beep",null)').playing,'gated sounds do not play on the menu');
 ok(run('sfxUI("t.beep")').playing,'UI sounds play on the menu');tick(1);
 run('muted=true');ok(!run('sfxUI("t.beep")').playing,'muted blocks UI sounds too');run('muted=false;mode="play"');
 // legacy playFoley through the engine
 const before=run('sfxStats().played');run('playFoley("tideHeavy",{x:3,y:50,z:3},.3)');ok(run('sfxStats().played')===before+1,'legacy foley plays through the engine');
 run('sfxStopAll(.05)');tick(1);
 // registered override plays instead of the legacy design
 run('sfxRegister("tide",{variants:1,synth:(r,v,d)=>{const b=d.buf(.2);d.sine(b,{f:900});return b}})');run('playFoley("tide",{x:2,y:50,z:2},.3)');
 ok(run('sfxState.voices.some(v=>v.name==="tide"&&!v.spec.legacy)'),'playFoley uses a registered override');
 // obstructed legacy flag becomes forced occlusion (low cutoff)
 run('sfxStopAll(.05)');tick(1);
 run('playFoley("tideHeavy",{x:3,y:50,z:3},.3,29,true)');tick(.15);ok(run('sfxState.voices[0].lp.frequency.value')<3000,'obstructed foley is muffled');
 run('sfxStopAll(.05)');tick(1);
 // stereo buffer plays
 ok(run('sfx("t.stereo",null)').playing,'stereo sounds play');tick(.5);
 // unknown sound
 ok(!run('sfx("does.not.exist",null)').playing&&run('sfxStats().unknown')>=1,'unknown sound is inert');
 // buses exist and settings volumes apply
 ok(run('Object.keys(sfxState.buses).sort().join()')==='amb,sfx,ui,voice','four buses');
 run('preferences.sfxVolume=.3;preferences.ambVolume=.2');tick(.4);
 ok(Math.abs(run('sfxState.buses.sfx.input.gain.value')-.3)<1e-6&&Math.abs(run('sfxState.buses.amb.input.gain.value')-.2)<1e-6,'effects and ambience sliders drive the bus gains');
 ok(Math.abs(run('ambience.bedOut.gain.value')-.2)<1e-6,'ambience slider scales the old drone beds');
 ok(Math.abs(run('sfxState.uiOut.gain.value')-.75)<1e-6,'UI path follows master volume');
 // sources above the waterline are muffled underwater
 run('sfxStopAll(.05)');tick(1);
 run('p.y=96;cam.y=98');
 run('sfx("t.low",{x:2,y:101,z:2})');tick(.15);const abv=run('sfxState.voices[0].lp.frequency.value');run('sfxStopAll(.05)');tick(1);
 run('sfx("t.low",{x:2,y:96,z:2})');tick(.15);const bel=run('sfxState.voices[0].lp.frequency.value');
 ok(abv<bel*.5,'surface transmission muffles sources above the waterline ('+abv.toFixed(0)+' vs '+bel.toFixed(0)+')');
 run('sfxStopAll(.05)');tick(1);run('p.y=50;cam.y=55');
 // occlusion from terrain via blocked()
 run('globalThis.__walls=false;blocked=(x,z,r,y)=>__walls&&x>3&&x<5');
 run('sfx("t.low",{x:12,y:50,z:0})');tick(.5);const clear=run('sfxState.voices[0].lp.frequency.value');run('sfxStopAll(.05)');tick(1);
 run('__walls=true');run('sfx("t.low",{x:12,y:50,z:0})');tick(.5);const walled=run('sfxState.voices[0].lp.frequency.value');
 ok(walled<clear*.6&&run('sfxState.voices[0].occ')>.3,'a wall between source and Sola muffles the sound ('+walled.toFixed(0)+' vs '+clear.toFixed(0)+')');
 run('sfxStopAll(.05)');tick(1);
 // no leaks: churn then everything is freed
 for(let i=0;i<60;i++){run(`sfx("t.beep",{x:${i%7},y:50,z:${i%5}},{variant:${i%3}})`);tick(.05)}
 run('sfxEmit("leak","t.loop",{x:1,y:50,z:1})');tick(.3);run('sfxStopAll(.05)');tick(2);
 const s=run('sfxStats()');eq(s.voices,0,'no voices left');eq(s.dying,0,'no dying voices left');eq(s.nodesLive,0,'every voice node was disconnected ('+JSON.stringify({c:s.nodesCreated,f:s.nodesFreed})+')');
 eq(mock.sources.size,0,'no buffer sources left playing');eq(run('sfxState.hrtfVoices'),0,'hrtf counter returns to zero');
 // works when the context is suspended and when Web Audio is missing
 mock.state='suspended';ok(!run('sfx("t.beep",null)').playing,'suspended context plays nothing');mock.state='running';
 const none=loadSfx({audio:null,globals:{audio:undefined}});none.run(SYN);ok(!none.run('sfx("t.beep",null)').playing&&!none.run('sfxUI("t.beep")').playing,'no Web Audio: inert and silent');none.run('sfxTick();sfxStats()');
}

// ---------------------------------------------------------------- 4. emitters
{
 const g=loadSfx();g.run(SYN);const {run,tick}=g;
 tick(.1);
 ok(run('sfxEmit("fire","t.loop",{x:3,y:50,z:3},{vol:.8,fade:.5})').playing,'emitter starts');
 eq(run('sfxStats().emitters'),1,'one emitter');
 const em=run('sfxState.voices[0]');ok(em.loop&&em.gain.gain.events.some(e=>e[0]==='linearRampToValueAtTime'),'emitter fades in and loops');
 for(let i=0;i<30;i++){run('sfxEmit("fire","t.loop",{x:3,y:50,z:3},{vol:.8})');tick(.05)}
 eq(run('sfxStats().emitters'),1,'refreshed emitter stays');eq(run('sfxStats().voices'),1,'and keeps one voice');
 run('sfxEmit("fire","t.loop",{x:4,y:50,z:3},{vol:.4,rate:1.1})');ok(run('sfxState.voices[0].vol')<.5,'emitter volume follows the call');
 tick(.9);eq(run('sfxStats().emitters'),0,'emitter frees itself after 0.5 s without refresh');
 tick(.6);eq(run('sfxStats().voices'),0,'and its voice ends');
 // distance cull
 ok(!run('sfxEmit("far","t.loop",{x:200,y:50,z:0})'),'emitter beyond range is not created');
 run('sfxEmit("walk","t.loop",{x:5,y:50,z:0})');run('sfxEmit("walk","t.loop",{x:60,y:50,z:0})');tick(.5);eq(run('sfxStats().emitters'),0,'emitter leaving range is stopped');
 // sfxStop and name change
 run('sfxEmit("a","t.loop",null)');run('sfxStop("a",.05)');tick(.5);eq(run('sfxStats().emitters'),0,'sfxStop');
 run('sfxEmit("b","t.loop",null);sfxEmit("b","t.beep",null)');ok(run('sfxState.emitters.get("b").name')==='t.beep','changing the sound under one id swaps the emitter');
 run('sfxLoop("c","t.loop",{x:1,y:50,z:1})');ok(run('sfxState.emitters.has("c")'),'sfxLoop alias');
 run('sfxStopAll(.05)');tick(3);eq(run('sfxStats().nodesLive'),0,'emitters leak no nodes');
 // non-positional emitters
 run('sfxEmit("bed","t.loop",null,{vol:.5})');ok(run('sfxState.voices[0].panner')===null,'null position: no panner');
}

// ---------------------------------------------------------------- 5. spatial maths
{
 const g=loadSfx({ambience:false,withAudioJs:false});const {run}=g;
 let last=2;
 for(let d=0;d<=29;d+=.5){const a=run(`sfxAttenuation(${d},29)`);ok(a<=1&&a>=0&&a<=last+1e-9,'attenuation is monotone and bounded');last=a}
 eq(run('sfxAttenuation(29,29)'),0,'zero at range');eq(run('sfxAttenuation(50,29)'),0,'zero beyond range');eq(run('sfxAttenuation(0,29)'),1,'full at the source');
 let cut=1e9;for(let d=0;d<=60;d+=3){const c=run(`sfxAbsorb(${d},.3,false)`);ok(c<=cut&&c>=300,'absorption cutoff falls with distance');cut=c}
 ok(run('sfxAbsorb(20,1,false)')<run('sfxAbsorb(20,0,false)'),'deeper water absorbs more');ok(run('sfxAbsorb(20,0,true)')>run('sfxAbsorb(20,0,false)')*1.5,'air absorbs less than water');
 let oc=run('sfxOcclusion(0)');ok(oc.cut>15000&&oc.gain===1,'no occlusion at 0');
 for(const f of [.2,.5,.8,1]){const n=run(`sfxOcclusion(${f})`);ok(n.cut<oc.cut&&n.gain<=oc.gain,'occlusion lowers cutoff and gain monotonically');oc=n}
 ok(run('sfxOcclusion(1).cut')<1200,'full occlusion is dull');
 ok(run('sfxMedium(true,true).cut')===20000&&run('sfxMedium(true,false).cut')<1500&&run('sfxMedium(false,true).gain')<1,'medium transmission');
 ok(run('sfxDoppler(1000)')<=1.0801&&run('sfxDoppler(-1000)')>=.9199&&run('sfxDoppler(0)')===1,'doppler is clamped to 8 %');
 ok(run('sfxDoppler(10)')>1&&run('sfxDoppler(-10)')<1,'approach raises pitch');
}

// ---------------------------------------------------------------- 6. ducking and reverb zones
{
 const g=loadSfx();g.run(SYN);const {run,tick,mock}=g;
 tick(.2);run('sfx("t.beep",null)');tick(.1);
 run('sfxDuck("amb",.6,2)');
 const t=mock.currentTime;
 ok(Math.abs(run(`sfxDuckLevel("amb",${t})`)-.4)<1e-6,'duck drops the bus to 1-amount');
 ok(run(`sfxDuckLevel("amb",${t+2.6})`)>.9,'and recovers');ok(run(`sfxDuckLevel("amb",${t+1})`)>.4&&run(`sfxDuckLevel("amb",${t+1})`)<1,'recovery is gradual');
 ok(run('sfxState.buses.amb.duck.gain.events.some(e=>e[0]==="setTargetAtTime"&&e[1]===1)'),'recovery is scheduled on the duck gain');
 run('sfxDuck("amb",.2,2)');ok(Math.abs(run(`sfxDuckLevel("amb",${t})`)-.4)<1e-6,'a weaker duck does not shorten a deeper one');
 run('sfxDuck("all",.5,1)');ok(['sfx','voice','amb','ui','music'].every(b=>run(`sfxDuckLevel("${b}",${mock.currentTime})`)<=.5+1e-6),'duck all');
 // ducking the music: rewires mus.out once through a gain
 const out=mock.createGain();out.connect(mock.destination);
 g.sandbox.mus={ctx:mock,out};tick(.4);run('sfxDuck("music",.5,1)');
 ok(run('sfxState.musicDuck')&&out.connections.includes(run('sfxState.musicDuck')),'music output is routed through the duck gain');
 // zones
 const Z=()=>run('reverbZone()');
 eq(Z(),'open','open water by default');
 run('p.y=100');eq(Z(),'surface','at the waterline');run('p.y=50');
 run('nearbyCities=[{x:3,y:45,z:3}]');eq(Z(),'city','inside a city');run('nearbyCities=[]');
 run('oceanChunks=new Map([["a",{structs:[{k:"wreck",x:2,y:50,z:2}]}]])');eq(Z(),'wreck','near a wreck');run('oceanChunks=new Map()');
 run('tnNetAt=()=>({nodes:[{x:0,y:50,z:0,rc:0}]});tnInVoid=()=>true');eq(Z(),'tunnel','in a tunnel segment');
 run('tnNetAt=()=>({nodes:[{x:0,y:50,z:0,rc:5}]})');eq(Z(),'cave','in a cave chamber');
 run('tnNetAt=undefined;tnInVoid=undefined');
 eq(run('sfxReverbZone("cave")'),'cave','sfxReverbZone forces a zone');eq(run('sfxState.forcedZone'),'cave','forced zone is remembered');tick(.8);eq(run('sfxState.zone'),'cave','tick keeps the forced zone');
 ok(run('sfxState.reverb.zones.cave.conv.buffer.length')>run('audio.sampleRate')*2,'cave impulse is long');ok(run('sfxState.reverb.zones.cave.wet.gain.value')>.3,'cave wet level');
 run('sfxReverbZone(null)');tick(.8);eq(run('sfxState.zone'),'open','automatic detection resumes');
 tick(3);ok(run('sfxState.reverb.zones.cave.connected')===false,'unused zone convolvers are disconnected');
 ok(!run('sfxState.reverb.zones.open.conv.buffer')||run('sfxState.reverb.zones.open.conv.buffer.length')>0,'open zone has an impulse');
 for(const name of ['open','cave','tunnel','city','surface','wreck'])ok(run(`SFX_ZONES.${name}.wet`)>0,'zone table '+name);
 // the master chain gains EQ and glue
 const m=loadSfx({ambience:false});m.run('bus()');ok(m.run('masterAir&&masterWarm&&masterGlue')&&m.run('masterLimiter')?true:false,'master chain has air, warmth and glue stages');
 m.run('cam.y=50;updateMaster(1)');ok(m.run('masterAir.gain.value')<0&&m.run('masterWarm.gain.value')>0,'underwater: darker air shelf, warmer lows');
 m.run('cam.y=110;updateMaster(1)');ok(m.run('masterAir.gain.value')>0&&m.run('masterTone.frequency.value')>=18000,'above water: open top end');
}

// ---------------------------------------------------------------- 7. settings, scripts and back-compat
{
 const ui=read('src/ui.js'),html=read('index.html'),sw=read('sw.js'),audioSrc=read('src/audio.js');
 ok(/sfxVolume:\.\d+,ambVolume:\.\d+/.test(ui),'default settings include sfxVolume and ambVolume');
 ok(/saved\.sfxVolume/.test(ui)&&/saved\.ambVolume/.test(ui),'both sliders load from saved settings');
 ok(/preferences\.sfxVolume=Number\(byId\('sfxVolume'\)\.value\)\/100/.test(ui)&&/preferences\.ambVolume=Number\(byId\('ambVolume'\)\.value\)\/100/.test(ui),'both sliders save to preferences');
 ok(/byId\('sfxVolume'\)\.value=/.test(ui)&&/byId\('ambVolume'\)\.value=/.test(ui),'both sliders are populated when settings open');
 ok(/id="sfxVolume"/.test(html)&&/id="ambVolume"/.test(html),'sliders exist in the settings dialog');
 ok(html.indexOf('id="musicVolume"')<html.indexOf('id="sfxVolume"')&&html.indexOf('id="sfxVolume"')<html.indexOf('id="viewRange"'),'sliders sit next to the music volume');
 ok(/"Effects volume"/.test(ui)&&/"Ambience volume"/.test(ui),'German strings present');
 const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
 ok(scripts.indexOf('src/audio.js')<scripts.indexOf('src/sfx-dsp.js')&&scripts.indexOf('src/sfx-dsp.js')<scripts.indexOf('src/sfx.js'),'script order: audio, sfx-dsp, sfx');
 for(const f of fs.readdirSync(path.join(dist,'src')).filter(f=>/^sfx.*\.js$/.test(f)))ok(scripts.includes('src/'+f)&&sw.includes("'src/"+f+"'"),f+' is loaded by index.html and precached');
 for(const f of scripts.filter(s=>/sfx-(sola|combat|enemies|world)/.test(s)))ok(scripts.indexOf(f)>scripts.indexOf('src/sfx.js'),f+' loads after the engine');
 ok(audioSrc.includes('const foley={')&&audioSrc.includes('function playFoley')&&audioSrc.indexOf('const foley={')<audioSrc.indexOf('function playFoley'),'foley markers kept for tests/foley.cjs');
 for(const name of ['playFoley','waterSound','tone','makeFoley','suitSound','enemySound','dashSound','swimStroke'])ok(new RegExp('function '+name+'\\b').test(audioSrc),name+' still exists');
 ok(/sfxTick\(\)/.test(audioSrc)&&/sfxPlayFoley/.test(audioSrc),'audio.js ticks and routes through the engine');
 // fallback: when the engine declines a sound, playFoley still plays it the old way
 const g=loadSfx();g.tick(.1);
 g.run('sfxPlayFoley=()=>false');
 const sources=g.mock.created.BufferSource||0,played=g.run('sfxStats().played');
 g.run('playFoley("tideHeavy",{x:3,y:50,z:3},.3)');
 ok((g.mock.created.BufferSource||0)===sources+1&&g.run('sfxStats().played')===played,'legacy path still works when the engine declines');
 // the old waterSound feeds the voice/amb buses
 g.run('sfxPlayFoley=undefined;delete globalThis.sfxPlayFoley');
}
console.log('Passed sfx: '+checks+' checks (dsp, registry, cache, voices, emitters, spatial maths, ducking, zones, settings, back-compat)');
