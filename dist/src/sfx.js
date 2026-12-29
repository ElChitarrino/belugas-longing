'use strict';
// =============================================================================
//  SFX ENGINE  (registry, lazy synthesis cache, mixer buses, spatializer, voice manager)
//
//  Loaded right after audio.js and sfx-dsp.js. Content files (sfx-sola.js, sfx-combat.js, sfx-enemies.js,
//  sfx-world.js) register sounds with sfxRegister() at load time and play them with sfx()/sfxEmit()/sfxUI().
//  Everything is procedural: a registered synth() renders a Float32Array with the `dsp` library, the engine
//  caches it (LRU, ~96 MB cap), and plays it through a per-voice chain
//        BufferSource -> lowpass (absorption + occlusion + medium) -> gain -> Panner (HRTF) -> bus
//  with buses  sfx | voice | amb  (gated by ambience.gate: silent on the menu, muted when `muted`)  and  ui  (always on).
//
//  ------------------------------------------------------------------------------------------------
//  REGISTRY
//   sfxRegister(name,{dur,variants=3,bus='sfx',range=29,gain=1,priority=5,cooldown=0,maxVoices=4,loop=false,
//                     stereo=false,rateJitter=.04,warm=false,rate,loopFade,synth(rng,variant,dsp,spec)})
//        name         unique string; registering an existing (even legacy foley) name OVERRIDES it
//        dur          nominal seconds (informational; the synth's real buffer length is what plays)
//        bus          'sfx' (default) | 'voice' (creatures, Sola) | 'amb' (beds, emitters) | 'ui'
//        range        audible distance in GAME UNITS (1 unit = 5 m); beyond it the sound is culled
//        gain         static trim multiplied into every play (use it to balance loudness)
//        priority     0..10 (higher wins voice stealing; 5 normal, 8+ player hurt / UI)
//        cooldown     minimum seconds between plays of this name; maxVoices = simultaneous voices of this name
//        loop         buffer is looped by sfxEmit/sfxLoop (the engine crossfades the seam: `loopFade` s, default .25)
//        warm         true: pre-rendered during loading in idle time (use for the common sounds)
//        rate         buffer sample rate override (default dsp.rate: 32000, 44100 on 'sharp' quality)
//        synth        (rng,variant,dsp,spec) => Float32Array (mono) | [L,R]. Deterministic per (name,variant).
//                     rng is dsp.rng(seed); variant is 0..variants-1, make variants audibly different.
//   sfxHas(name) -> bool, sfxNames() -> string[]  (sfxNames(true) includes legacy foley names)
//   sfxSynth(name,variant) -> {channels:[Float32Array...],rate}   pure offline render, no cache (tools/tests)
//
//  PLAYBACK  (pos = {x,y,z} in game units, or null/undefined for non-positional)
//   sfx(name,pos,opts) -> handle   opts {vol=1,rate=1,range,occlude=true|false|'force',variant,bus,priority,delay=0,
//                                        pitchJitter,doppler=true,reverb=1,follow=false}
//        handle = {stop(fade=.1), set({vol,rate,x,y,z}), playing}. Always returns a handle (inert when dropped).
//        follow:true keeps reading pos.x/y/z every update (use for moving enemies and long sounds).
//   sfxUI(name,opts)                      non-positional on the UI bus; plays on the title screen once audio is unlocked
//   sfxEmit(id,name,pos,{vol,rate,range,fade=.4})  / sfxLoop(id,name,pos,opts)   positional looping emitter: CALL EVERY TICK.
//        faded in/out by distance, culled beyond range, freed 0.5 s after the last call. Non-positional if pos is null.
//   sfxStop(id,fade=.3), sfxStopAll(fade)
//   sfxDuck(bus,amount,seconds)           bus 'sfx'|'voice'|'amb'|'ui'|'music'|'all'; amount 0..1 (1 = silence), then recovers
//   sfxReverbZone(name)                   force a zone ('open'|'cave'|'tunnel'|'city'|'surface'|'wreck'); null = automatic; returns current
//   reverbZone()                          automatic zone from game state
//   sfxBusNode(name)                      input GainNode of a bus (or null) for hand-built Web Audio graphs
//   sfxApplyVolumes()                     re-read preferences.sfxVolume / ambVolume (called by the settings dialog)
//   sfxPrewarm(names?)                    render warm sounds (or given names) in idle time; sfxStats() for tests
//  MATHS (pure, used by the engine and tested):  sfxAttenuation(dist,range), sfxAbsorb(dist,depth,air), sfxOcclusion(fraction),
//   sfxMedium(listenerUnder,sourceUnder), sfxDoppler(closingSpeed)
// =============================================================================
const SFX_BUSES=['sfx','voice','amb','ui'];
const SFX_ZONES={
 open:{wet:.10,decay:1.5,damp:.6},
 cave:{wet:.36,decay:3.0,damp:.45,density:.9},
 tunnel:{wet:.32,decay:2.2,damp:.4,flutter:11},
 city:{wet:.22,decay:1.6,damp:.55,metal:true},
 surface:{wet:.04,decay:.5,damp:.8},
 wreck:{wet:.26,decay:1.9,damp:.5,metal:true,density:.8}
};
const sfxState={
 registry:new Map(),legacy:new Map(),cache:new Map(),cacheBytes:0,warmHeavy:[],maxBytes:96*1048576,rate:32000,
 voices:[],dying:[],emitters:new Map(),lastPlay:new Map(),lastVariant:new Map(),pending:[],bgQueue:[],warmQueue:[],warmTimer:0,warmed:false,
 maxVoices:40,maxPerFrame:10,spawned:0,frameStart:-1,frameMs:0,budgetMs:5,frame:0,occBudget:3,nextSlow:0,nextId:1,
 ctx:null,buses:null,uiOut:null,reverb:null,zone:'open',forcedZone:null,nextZone:0,duck:{},musicDuck:null,musicWired:null,
 listener:{x:0,y:0,z:0,t:0,vx:0,vy:0,vz:0},hrtfVoices:0,
 stats:{played:0,rendered:0,renderMs:0,deferred:0,stolen:0,unknown:0,peakVoices:0,nodesCreated:0,nodesFreed:0,
  dropped:{cooldown:0,maxVoices:0,range:0,quiet:0,cap:0,rate:0,gate:0,expired:0}}
};
const sfxNow=()=>typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
const sfxClamp=(v,a,b)=>v<a?a:v>b?b:v;
function sfxHash(text){let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}

// ---- registry ---------------------------------------------------------------------------------------------------
function sfxRegister(name,spec){
 if(!name||!spec||typeof spec.synth!=='function')throw new Error('sfxRegister('+name+'): a synth function is required');
 const entry=Object.assign({dur:1,variants:3,bus:'sfx',range:29,gain:1,priority:5,cooldown:0,maxVoices:4,loop:false,stereo:false,rateJitter:.04,warm:false},spec,{name});
 entry.variants=Math.max(1,Math.floor(entry.variants));
 sfxState.registry.set(name,entry);
 sfxDropCache(name);
 if(sfxState.warmed&&entry.warm)for(let v=0;v<entry.variants;v++)sfxState.warmQueue.push([name,v]);
 return entry;
}
function sfxHas(name){return sfxState.registry.has(name)}
function sfxNames(includeLegacy){
 const names=[...sfxState.registry.keys()];
 if(includeLegacy&&typeof foley!=='undefined')for(const n of Object.keys(foley))if(!sfxState.registry.has(n))names.push(n);
 return names;
}
// Old audio.js foley designs keep working: they become lazily registered legacy specs that play through this engine.
function sfxLegacySpec(name){
 const L=sfxState.legacy;
 if(L.has(name))return L.get(name);
 if(typeof foley==='undefined'||!foley[name]||typeof makeFoley!=='function')return null;
 const design=foley[name],dur=Math.max(...Object.values(design).flat().map(([start,length])=>start+length));
 const ambient=/^(surfaceWash|cityPump|deepRumble|pumpClank|hullTick|cableCrackle|freightCreak|vaultToll)$/.test(name);
 const voiced=/^(whaleCall|dolphin|pod|defeat|hurt|turtle)$/.test(name)||/(Wind|Strike)$/.test(name);
 const spec={name,legacy:true,dur,variants:3,bus:ambient?'amb':voiced?'voice':'sfx',range:29,gain:1,priority:/^(hurt|defeat)$/.test(name)?8:ambient?3:5,
  cooldown:0,maxVoices:4,loop:false,stereo:false,rateJitter:.03,warm:false,rate:24000,
  synth:(rng,variant)=>Float32Array.from(makeFoley(name,variant).getChannelData(0))};
 L.set(name,spec);return spec;
}
const sfxSpecOf=name=>sfxState.registry.get(name)||sfxLegacySpec(name);

// ---- synthesis and cache -----------------------------------------------------------------------------------------
function sfxQualityRate(){return typeof preferences!=='undefined'&&preferences&&preferences.quality==='sharp'?44100:32000}
function sfxSynth(name,variant=0){
 const spec=sfxSpecOf(name);
 if(!spec)throw new Error('unknown sound '+name);
 const rate=spec.rate||sfxState.rate,previous=dsp.rate,seed=sfxHash(name);
 dsp.rate=rate;dsp.seed((seed+variant*7919+1)>>>0);
 let out;
 try{
  out=spec.synth(dsp.rng((seed^Math.imul(variant+1,2654435761))>>>0),variant,dsp,spec);
  if(spec.loop&&spec.loopFade!==0&&out)out=dsp.loopify(out,Math.min(spec.loopFade??.25,dsp.len(out)/rate/3));
 }finally{dsp.rate=previous}
 const channels=Array.isArray(out)?[out[0],out[1]||out[0]]:[out];
 let peak=0,bad=0;
 for(const c of channels)for(let i=0;i<c.length;i++){
  let v=c[i];
  if(v!==v||v===Infinity||v===-Infinity){v=0;c[i]=0;bad++}
  const a=v<0?-v:v;if(a>peak)peak=a;
 }
 const rawPeak=peak;
 if(peak>.999){const k=.999/peak;for(const c of channels)for(let i=0;i<c.length;i++)c[i]*=k}
 return {channels,rate,rawPeak,bad};
}
function sfxCacheKey(name,variant){return name+'#'+variant}
function sfxDropCache(name){
 for(const key of [...sfxState.cache.keys()])if(key.startsWith(name+'#')){sfxState.cacheBytes-=sfxState.cache.get(key).bytes;sfxState.cache.delete(key)}
}
function sfxCached(name,variant){
 const key=sfxCacheKey(name,variant),entry=sfxState.cache.get(key);
 if(entry){sfxState.cache.delete(key);sfxState.cache.set(key,entry)}   // LRU refresh
 return entry||null;
}
function sfxRenderInto(name,variant){
 const key=sfxCacheKey(name,variant);
 if(sfxState.cache.has(key))return sfxState.cache.get(key);
 const t0=sfxNow(),{channels,rate}=sfxSynth(name,variant);
 const entry={name,variant,rate,data:channels,ab:null,bytes:channels.reduce((n,c)=>n+c.length*4,0),ms:0};
 entry.ms=sfxNow()-t0;
 const st=sfxState;
 st.cache.set(key,entry);st.cacheBytes+=entry.bytes;st.stats.rendered++;st.stats.renderMs+=entry.ms;st.frameMs+=entry.ms;
 while(st.cacheBytes>st.maxBytes&&st.cache.size>1){
  const [oldKey,old]=st.cache.entries().next().value;
  if(oldKey===key)break;
  st.cache.delete(oldKey);st.cacheBytes-=old.bytes;
 }
 return entry;
}
function sfxAudioBuffer(entry){
 if(entry.ab)return entry.ab;
 const ab=audio.createBuffer(entry.data.length,entry.data[0].length,entry.rate);
 for(let c=0;c<entry.data.length;c++){
  const dst=ab.getChannelData(c);
  if(dst&&dst.set)dst.set(entry.data[c]);
 }
 entry.ab=ab;
 if(!sfxState.keepData)entry.data=null;
 return ab;
}
// Idle pre-warm: one sound at a time with a time budget per slot, never inside a frame's critical path.
function sfxPrewarm(names){
 const st=sfxState;
 if(names&&names.length){for(const n of names){const s=sfxSpecOf(n);if(s)for(let v=0;v<s.variants;v++)st.warmQueue.push([n,v])}}
 else{
  // warm:true sounds get every variant first; then everything else gets variant 0 (highest priority first) so no sound is a first-play hitch.
  st.warmed=true;
  for(const [n,s] of st.registry)if(s.warm)for(let v=0;v<s.variants;v++)st.warmQueue.push([n,v]);
  const rest=[...st.registry.values()].filter(s=>!s.warm).sort((a,b)=>b.priority-a.priority);
  for(const s of rest)st.warmQueue.push([s.name,0]);
 }
 sfxWarmSchedule();
}
// Synthesis costs about 25 ms per second of audio (beds and long calls take 300-700 ms in one uninterruptible call), so while
// the game is being played only short sounds are pre-rendered; long ones wait for the menu or pause screen (st.warmHeavy).
const SFX_WARM_PLAY_MAX=1.1;
function sfxWarmStep(maxMs=7){
 const st=sfxState,t0=sfxNow();
 const play=typeof mode!=='undefined'&&mode==='play';
 if(!play&&st.warmHeavy.length)st.warmQueue.push(...st.warmHeavy.splice(0));
 while(st.warmQueue.length&&sfxNow()-t0<maxMs){
  const [n,v]=st.warmQueue.shift();
  if(st.cache.has(sfxCacheKey(n,v)))continue;
  const spec=sfxSpecOf(n);
  if(!spec)continue;
  if(play&&!spec.warm&&(spec.dur||0)>SFX_WARM_PLAY_MAX){st.warmHeavy.push([n,v]);continue}
  try{sfxRenderInto(n,v)}catch(error){}
 }
 return st.warmQueue.length;
}
function sfxWarmSchedule(){
 const st=sfxState;
 if(st.warmTimer)return;
 if(!st.warmQueue.length){
  // Only long sounds are left and the game is being played: look again in a while (they render once the menu or pause is open).
  if(st.warmHeavy.length&&typeof setTimeout==='function'){const h=setTimeout(()=>{st.warmTimer=0;sfxWarmStep(0.01);sfxWarmSchedule()},1500);if(h&&h.unref)h.unref();st.warmTimer=h||1}
  return;
 }
 const run=deadline=>{
  st.warmTimer=0;
  const room=deadline&&deadline.timeRemaining?Math.max(2,Math.min(8,deadline.timeRemaining()-1)):6;
  if(sfxWarmStep(room)||st.warmHeavy.length)sfxWarmSchedule();
 };
 if(typeof requestIdleCallback==='function')st.warmTimer=requestIdleCallback(run,{timeout:400});
 else if(typeof setTimeout==='function'){const h=setTimeout(()=>run(null),24);if(h&&h.unref)h.unref();st.warmTimer=h||1}
}

// ---- pure maths ----------------------------------------------------------------------------------------------------------
// Gain by distance in game units: inverse falloff from 1.5 u, windowed to zero over the last 30 % of `range`.
function sfxAttenuation(dist,range){
 if(!(dist<range))return 0;
 const base=1/(1+Math.max(0,dist-1.5)*.12),x=sfxClamp((dist/range-.7)/.3,0,1);
 return base*(1-x*x*(3-2*x));
}
// Highs lost to water with distance (and a little more with depth); air absorbs far less.
function sfxAbsorb(dist,depth=0,air=false){
 const hz=air?20000/(1+dist*.035):14000/(1+dist*.10*(1+.6*sfxClamp(depth,0,1)));
 return sfxClamp(hz,300,air?20000:16000);
}
// Obstruction 0..1 (fraction of the ray blocked) -> lowpass cutoff and gain.
function sfxOcclusion(fraction){
 const f=sfxClamp(fraction,0,1);
 return {cut:16000*Math.pow(.045,Math.sqrt(f)),gain:1-.5*Math.sqrt(f)};
}
// Sound crossing the waterline is heard muffled from both sides.
function sfxMedium(listenerUnder,sourceUnder){
 return listenerUnder===sourceUnder?{cut:20000,gain:1}:{cut:900,gain:.45};
}
// closing speed in game units/s (positive = approaching) -> playbackRate factor, exaggerated and clamped to +-8 %.
function sfxDoppler(closing){return 1+sfxClamp(closing/45,-.08,.08)}

// ---- Web Audio graph: buses, reverb, master ---------------------------------------------------------------------------------
const sfxUsable=()=>typeof audio!=='undefined'&&audio&&audio.state==='running'&&typeof audio.createGain==='function';
function sfxMake(kind){
 const node=audio['create'+kind]();sfxState.stats.nodesCreated++;return node;
}
function sfxFree(node){
 if(!node)return;
 try{node.disconnect()}catch(error){}
 sfxState.stats.nodesFreed++;
}
function sfxSetParam(param,value,tc=.05){
 if(!param)return;
 if(typeof param.setTargetAtTime==='function'&&audio&&typeof audio.currentTime==='number')param.setTargetAtTime(value,audio.currentTime,tc);
 else param.value=value;
}
function sfxPref(key,fallback){return typeof preferences!=='undefined'&&preferences&&Number.isFinite(preferences[key])?preferences[key]:fallback}
// The gated buses need ambience.gate; the UI bus only needs an unlocked context.
function sfxEnsure(needGate){
 const st=sfxState;
 if(!sfxUsable())return false;
 if(st.ctx!==audio){st.ctx=audio;st.buses=null;st.uiOut=null;st.reverb=null;st.musicDuck=null;st.musicWired=null;st.voices.length=0;st.emitters.clear()}
 if(!st.buses){
  try{
   if(typeof bus==='function')bus();
   const tail=typeof masterLimiter!=='undefined'&&masterLimiter?masterLimiter:audio.destination;
   st.uiOut=audio.createGain();st.uiOut.gain.value=sfxPref('volume',.75);st.uiOut.connect(tail);
   st.buses={};
   st.buses.ui=sfxBuild('ui',st.uiOut);
   st.rate=sfxQualityRate();
  }catch(error){st.buses=null;return false}
 }
 if(needGate){
  if(typeof ambience==='undefined'||!ambience||!ambience.gate)return false;
  if(!st.buses.sfx){
   try{
    for(const name of ['sfx','voice','amb'])st.buses[name]=sfxBuild(name,ambience.gate);
    sfxBuildReverb();
    sfxApplyVolumes();
   }catch(error){delete st.buses.sfx;return false}
  }
 }
 return true;
}
function sfxBuild(name,destination){
 const input=audio.createGain(),duck=audio.createGain(),out=audio.createGain();
 let comp=null;
 if(typeof audio.createDynamicsCompressor==='function'){
  comp=audio.createDynamicsCompressor();
  comp.threshold.value=-16;comp.knee.value=12;comp.ratio.value=2.5;comp.attack.value=.006;comp.release.value=.16;
  input.connect(comp);comp.connect(duck);
 }else input.connect(duck);
 duck.gain.value=1;duck.connect(out);out.connect(destination);
 return {name,input,comp,duck,out};
}
function sfxBusNode(name){
 if(!sfxEnsure(name!=='ui'))return null;
 return sfxState.buses[name]?.input||null;
}
function sfxApplyVolumes(){
 const st=sfxState;
 if(!st.buses)return;
 const effects=sfxPref('sfxVolume',.9),ambient=sfxPref('ambVolume',.8);
 const set=(name,v)=>{if(st.buses[name])sfxSetParam(st.buses[name].input.gain,v,.05)};
 set('sfx',effects);set('voice',effects);set('ui',effects*.9);set('amb',ambient);
 if(st.uiOut)sfxSetParam(st.uiOut.gain,sfxPref('volume',.75),.05);
 if(typeof ambience!=='undefined'&&ambience&&ambience.bedOut)sfxSetParam(ambience.bedOut.gain,ambient,.05);
}
function sfxBuildReverb(){
 const st=sfxState,input=audio.createGain(),out=audio.createGain();
 out.gain.value=1;out.connect(ambience.gate);
 st.reverb={input,out,zones:{},ready:false};
}
// Impulse responses are built one zone at a time (the current one first) so no frame pays for more than one.
function sfxZoneNodes(name){
 const r=sfxState.reverb;
 if(!r||!audio.createConvolver)return null;
 if(r.zones[name])return r.zones[name];
 const z=SFX_ZONES[name];
 if(!z)return null;
 const sec=Math.min(3.4,z.decay*1.15+.1),ir=dsp.impulse(sec,{rate:audio.sampleRate,decay:z.decay,damp:z.damp,density:z.density,flutter:z.flutter,metal:z.metal,rng:dsp.rng(sfxHash('zone'+name))});
 const buffer=audio.createBuffer(2,ir[0].length,audio.sampleRate);
 buffer.getChannelData(0).set(ir[0]);buffer.getChannelData(1).set(ir[1]);
 const conv=audio.createConvolver(),wet=audio.createGain();
 conv.buffer=buffer;wet.gain.value=0;conv.connect(wet);wet.connect(r.out);
 return r.zones[name]={conv,wet,connected:false,off:0};
}
function sfxSetZone(name){
 const st=sfxState,r=st.reverb;
 if(!SFX_ZONES[name])name='open';
 if(name===st.zone&&r&&r.zones[name])return;
 st.zone=name;
 if(!r)return;
 const nodes=sfxZoneNodes(name);
 if(!nodes)return;
 const now=audio.currentTime;
 if(!nodes.connected){r.input.connect(nodes.conv);nodes.connected=true}
 nodes.off=0;
 sfxSetParam(nodes.wet.gain,SFX_ZONES[name].wet,.5);
 for(const [other,z] of Object.entries(r.zones))if(other!==name&&z.connected){sfxSetParam(z.wet.gain,0,.5);z.off=now+2.5}
}
function sfxReverbZone(name){
 const st=sfxState;
 if(name!==undefined){st.forcedZone=name||null;if(sfxState.reverb)sfxSetZone(name||reverbZone())}
 return st.zone;
}
function reverbZone(){
 try{
  if(typeof p==='undefined'||typeof seaLevel==='undefined')return 'open';
  if(typeof tnNetAt==='function'&&typeof tnInVoid==='function'&&p.y<seaLevel-4){
   const net=tnNetAt(p.x,p.z);
   if(net&&tnInVoid(net,p.x,p.y,p.z,0)){
    if(net.nodes&&net.nodes.some(n=>n.rc&&Math.hypot(n.x-p.x,n.y-p.y,n.z-p.z)<n.rc))return 'cave';
    return 'tunnel';
   }
  }
  if(p.y>=seaLevel-.9)return 'surface';
  if(typeof nearbyCities!=='undefined'&&nearbyCities.some(c=>Math.abs(p.x-c.x)<26&&Math.abs(p.z-c.z)<26&&Math.abs(p.y-c.y)<45))return 'city';
  if(typeof oceanChunks!=='undefined'&&oceanChunks&&oceanChunks.values){
   for(const c of oceanChunks.values())if(c.structs)for(const s of c.structs)
    if((s.k==='wreck'||s.k==='sub'||s.k==='bones')&&Math.abs(s.x-p.x)<9&&Math.abs(s.z-p.z)<9&&Math.abs(s.y-p.y)<8)return 'wreck';
  }
 }catch(error){}
 return 'open';
}

// ---- ducking -----------------------------------------------------------------------------------------------------------------
function sfxWireMusic(){
 const st=sfxState;
 if(typeof mus==='undefined'||!mus||!mus.out||mus.ctx!==audio||st.musicWired===mus.out)return;
 try{
  const duck=audio.createGain();duck.gain.value=1;
  mus.out.disconnect();mus.out.connect(duck);
  duck.connect(typeof masterLimiter!=='undefined'&&masterLimiter?masterLimiter:audio.destination);
  st.musicDuck=duck;st.musicWired=mus.out;
 }catch(error){}
}
function sfxDuck(bus,amount,seconds){
 const st=sfxState;
 if(!sfxUsable())return;
 const targets=bus==='all'?['sfx','voice','amb','ui','music']:[bus],now=audio.currentTime,level=sfxClamp(1-amount,0,1),hold=Math.max(.05,seconds*.35),tc=Math.max(.05,seconds*.3);
 for(const name of targets){
  const prev=st.duck[name];
  if(prev&&sfxDuckLevel(name,now)<=level&&prev.until>now+seconds*.5)continue;   // a deeper duck is already running
  st.duck[name]={level,start:now,hold:now+hold,tc,until:now+hold+tc*4};
  let gain=null;
  if(name==='music'){sfxWireMusic();gain=st.musicDuck&&st.musicDuck.gain}
  else if(st.buses&&st.buses[name])gain=st.buses[name].duck.gain;
  if(!gain)continue;
  if(gain.cancelScheduledValues)gain.cancelScheduledValues(now);
  sfxSetParam(gain,level,.02);
  if(gain.setTargetAtTime)gain.setTargetAtTime(1,now+hold,tc);
 }
}
// Analytic duck multiplier at time t (what the gain ramps are scheduled to do); also used by tests.
function sfxDuckLevel(bus,t){
 const d=sfxState.duck[bus];
 if(!d)return 1;
 if(t<d.hold)return d.level;
 return 1-(1-d.level)*Math.exp(-(t-d.hold)/d.tc);
}

// ---- listener, voices -----------------------------------------------------------------------------------------------------------
function sfxListener(now){
 const st=sfxState,L=audio.listener;
 if(typeof p==='undefined')return;
 const prev=st.listener,dt=now-prev.t;
 if(dt>.001&&dt<.5){prev.vx=(p.x-prev.x)/dt;prev.vy=(p.y-prev.y)/dt;prev.vz=(p.z-prev.z)/dt}
 prev.x=p.x;prev.y=p.y;prev.z=p.z;prev.t=now;
 if(!L)return;
 const yaw=typeof viewYaw==='number'?viewYaw:0,fx=Math.sin(yaw),fz=-Math.cos(yaw);   // z is mirrored: game space is left-handed, Web Audio right-handed
 if(L.positionX){
  L.positionX.value=p.x;L.positionY.value=p.y;L.positionZ.value=-p.z;
  L.forwardX.value=fx;L.forwardY.value=0;L.forwardZ.value=fz;L.upX.value=0;L.upY.value=1;L.upZ.value=0;
 }else if(L.setPosition){L.setPosition(p.x,p.y,-p.z);L.setOrientation(fx,0,fz,0,1,0)}
}
function sfxPos(v){
 if(v.follow&&v.follow.x!==undefined){v.pos.x=v.follow.x;v.pos.y=v.follow.y??v.pos.y;v.pos.z=v.follow.z}
 return v.pos;
}
function sfxDistance(pos){
 if(typeof p==='undefined')return 0;
 return Math.hypot(pos.x-p.x,(pos.y??p.y)-p.y,pos.z-p.z);
}
function sfxVoiceScore(v){return v.priority*10+Math.min(2,v.audibility)*5}
function sfxVoicesNamed(name){let n=0;for(const v of sfxState.voices)if(v.name===name)n++;return n}
// Free a slot if the newcomer outranks someone; returns false when the newcomer should be dropped.
function sfxAdmit(spec,name,priority,audibility){
 const st=sfxState,score=priority*10+Math.min(2,audibility)*5;
 const weakest=list=>{let w=null;for(const v of list)if(!w||sfxVoiceScore(v)<sfxVoiceScore(w))w=v;return w};
 if(sfxVoicesNamed(name)>=spec.maxVoices){
  const victim=weakest(st.voices.filter(v=>v.name===name));
  if(!victim||sfxVoiceScore(victim)>=score){st.stats.dropped.maxVoices++;return false}
  sfxKill(victim,.03);st.stats.stolen++;
 }
 if(st.voices.length>=st.maxVoices){
  const victim=weakest(st.voices);
  if(!victim||sfxVoiceScore(victim)>=score){st.stats.dropped.cap++;return false}
  sfxKill(victim,.03);st.stats.stolen++;
 }
 return true;
}
function sfxNullHandle(){return {stop(){},set(){},playing:false}}
function sfxHandle(job){
 return {
  stop(fade=.1){job.cancelled=true;if(job.voice)sfxKill(job.voice,fade)},
  set(o={}){
   if(!o)return;
   job.set=Object.assign(job.set||{},o);
   if(job.voice)sfxApplySet(job.voice,o);
  },
  get playing(){return !!(job.voice&&job.voice.alive)||(!job.voice&&!job.cancelled&&!!job.queued)}
 };
}
function sfxApplySet(v,o){
 if(o.vol!==undefined)v.vol=o.vol;
 if(o.rate!==undefined)v.rate=o.rate;
 if(o.x!==undefined||o.y!==undefined||o.z!==undefined){
  if(!v.pos)v.pos={x:0,y:0,z:0};
  if(o.x!==undefined)v.pos.x=o.x;if(o.y!==undefined)v.pos.y=o.y;if(o.z!==undefined)v.pos.z=o.z;
  v.follow=null;
 }
 v.nextUpdate=0;
}
function sfxReady(isUI){
 if(typeof muted!=='undefined'&&muted)return false;
 if(!sfxUsable())return false;
 if(isUI)return sfxEnsure(false);
 if(typeof mode!=='undefined'&&mode!=='play')return false;
 return sfxEnsure(true);
}
function sfxPickVariant(spec,name,o){
 const st=sfxState;
 if(o.variant!=null)return ((o.variant%spec.variants)+spec.variants)%spec.variants;
 const cached=[];
 for(let v=0;v<spec.variants;v++)if(st.cache.has(sfxCacheKey(name,v)))cached.push(v);
 if(cached.length<spec.variants&&cached.length>0)for(let v=0;v<spec.variants;v++)if(!cached.includes(v)&&!st.bgQueue.some(q=>q[0]===name&&q[1]===v))st.bgQueue.push([name,v]);
 const pool=cached.length?cached:Array.from({length:spec.variants},(_,i)=>i),last=st.lastVariant.get(name);
 const choices=pool.length>1?pool.filter(v=>v!==last):pool;
 const pick=choices[Math.floor(Math.random()*choices.length)];
 st.lastVariant.set(name,pick);
 return pick;
}
function sfx(name,pos,opts){
 const o=opts||{},st=sfxState;
 const isUI=o.bus==='ui';
 if(!sfxReady(isUI)){st.stats.dropped.gate++;return sfxNullHandle()}
 const spec=sfxSpecOf(name);
 if(!spec){st.stats.unknown++;return sfxNullHandle()}
 return sfxPlay(name,spec,pos,o,isUI?'ui':(o.bus||spec.bus),null);
}
function sfxUI(name,opts){
 const st=sfxState;
 if(typeof audio!=='undefined'&&audio&&audio.state==='suspended'&&audio.resume){
  const t=sfxNow();if(t>(st.nextResume||0)){st.nextResume=t+1000;try{const r=audio.resume();if(r&&r.catch)r.catch(()=>{})}catch(error){}}
 }
 return sfx(name,null,Object.assign({},opts,{bus:'ui'}));
}
function sfxPlay(name,spec,pos,o,bus,emitter){
 const st=sfxState,now=audio.currentTime;
 if(st.frameStart<0||now-st.frameStart>.016){st.frameStart=now;st.spawned=0}
 if(spec.cooldown&&now<(st.lastPlay.get(name)||-1e9)+spec.cooldown){st.stats.dropped.cooldown++;return sfxNullHandle()}
 const range=o.range??spec.range,priority=o.priority??spec.priority,vol=(o.vol??1)*spec.gain;
 let position=null,dist=0,att=1;
 if(pos&&pos.x!==undefined){
  position={x:pos.x,y:pos.y??(typeof p!=='undefined'?p.y:0),z:pos.z};
  dist=sfxDistance(position);
  if(dist>=range){st.stats.dropped.range++;return sfxNullHandle()}
  att=sfxAttenuation(dist,range);
 }
 const audibility=vol*att;
 if(audibility<.004){st.stats.dropped.quiet++;return sfxNullHandle()}
 if(st.spawned>=st.maxPerFrame&&priority<8){st.stats.dropped.rate++;return sfxNullHandle()}
 if(!sfxAdmit(spec,name,priority,audibility))return sfxNullHandle();
 const job={name,spec,position,follow:o.follow&&pos&&pos.x!==undefined?pos:null,o,bus,priority,vol,range,audibility,emitter,voice:null,cancelled:false,queued:false,at:now};
 st.lastPlay.set(name,now);
 job.handle=sfxHandle(job);
 const variant=sfxPickVariant(spec,name,o);
 job.variant=variant;
 if(!st.cache.has(sfxCacheKey(name,variant))&&st.frameMs>=st.budgetMs){
  // Out of synthesis budget this frame: try again next frame; give up when the moment has passed.
  job.queued=true;job.expires=now+(priority>=7?1.2:.45);st.pending.push(job);st.stats.deferred++;
  return job.handle;
 }
 sfxStart(job);
 return job.handle;
}
function sfxStart(job){
 const st=sfxState,spec=job.spec;
 let entry;
 try{entry=sfxRenderInto(job.name,job.variant)}catch(error){return false}
 let ab;
 try{ab=sfxAudioBuffer(entry)}catch(error){return false}
 const now=audio.currentTime,o=job.o,loop=!!job.emitter,positional=!!job.position;
 const v={name:job.name,spec,bus:job.bus,priority:job.priority,vol:job.vol,rate:o.rate??1,range:job.range,audibility:job.audibility,pos:job.position,follow:job.follow,
  loop,emitter:job.emitter,alive:true,nodes:[],start:now+(o.delay||0),end:0,panner:null,stereoPan:null,hrtf:false,lp:null,gain:null,send:null,src:null,
  jitter:1+((Math.random()*2-1)*(o.pitchJitter??spec.rateJitter)),doppler:o.doppler!==false&&spec.doppler!==false,occlude:o.occlude!==false,forceOcc:o.occlude==='force',
  reverb:o.reverb??1,occ:0,occTarget:0,nextOcc:0,nextUpdate:0,cut:20000,prevPos:null,prevT:0,vel:null,fadeIn:o.fade??0,dop:1,handle:job.handle,job};
 const bus=st.buses[v.bus]||st.buses.sfx;
 try{
  const src=sfxMake('BufferSource'),lp=sfxMake('BiquadFilter'),g=sfxMake('Gain');
  v.src=src;v.lp=lp;v.gain=g;v.nodes.push(src,lp,g);
  src.buffer=ab;src.loop=loop;
  lp.type='lowpass';lp.Q.value=.5;
  src.connect(lp);lp.connect(g);
  let tail=g;
  if(positional){
   if(audio.createPanner){
    const pn=sfxMake('Panner');
    v.hrtf=st.hrtfVoices<14;
    pn.panningModel=v.hrtf?'HRTF':'equalpower';pn.distanceModel='linear';pn.refDistance=1;pn.maxDistance=10000;pn.rolloffFactor=0;
    if(v.hrtf)st.hrtfVoices++;
    v.panner=pn;v.nodes.push(pn);g.connect(pn);tail=pn;
   }else if(audio.createStereoPanner){
    const sp=sfxMake('StereoPanner');v.stereoPan=sp;v.nodes.push(sp);g.connect(sp);tail=sp;
   }
  }
  tail.connect(bus.input);
  if(st.reverb&&bus.name!=='ui'&&v.reverb>0){
   const send=sfxMake('Gain');send.gain.value=.5*v.reverb;v.send=send;v.nodes.push(send);g.connect(send);send.connect(st.reverb.input);
  }
  sfxUpdateVoice(v,now,true);
  v.duration=ab.duration||(ab.length||ab.getChannelData(0).length)/entry.rate;
  const when=Math.max(now,v.start);
  if(loop){src.start(when,Math.random()*(v.duration||1));v.end=Infinity}
  else{src.start(when);v.end=when+v.duration/Math.max(.25,v.rate*v.jitter)}
  if(v.fadeIn>0&&v.gain.gain.linearRampToValueAtTime){v.gain.gain.setValueAtTime(.0001,now);v.gain.gain.linearRampToValueAtTime(Math.max(.0002,v.curGain||v.vol),now+v.fadeIn)}
  src.onended=()=>sfxDispose(v);
 }catch(error){
  st.lastError=error;
  for(const n of v.nodes)sfxFree(n);
  if(v.hrtf&&st.hrtfVoices>0)st.hrtfVoices--;
  return false;
 }
 job.voice=v;job.queued=false;
 st.voices.push(v);st.spawned++;st.stats.played++;
 if(st.voices.length>st.stats.peakVoices)st.stats.peakVoices=st.voices.length;
 if(job.set)sfxApplySet(v,job.set);
 return true;
}
function sfxKill(v,fade=.1){
 if(!v||!v.alive)return;
 const st=sfxState;
 v.alive=false;
 const i=st.voices.indexOf(v);if(i>=0)st.voices.splice(i,1);
 const now=audio.currentTime;
 try{
  v.gain.gain.cancelScheduledValues&&v.gain.gain.cancelScheduledValues(now);
  v.gain.gain.setTargetAtTime?v.gain.gain.setTargetAtTime(0,now,Math.max(.005,fade/4)):(v.gain.gain.value=0);
  v.src.onended=()=>sfxRelease(v);
  v.src.stop(now+fade+.03);
 }catch(error){sfxRelease(v)}
 v.releaseAt=now+fade+.5;
 st.dying.push(v);
}
function sfxDispose(v){
 const st=sfxState;
 if(v.alive){v.alive=false;const i=st.voices.indexOf(v);if(i>=0)st.voices.splice(i,1)}
 sfxRelease(v);
}
function sfxRelease(v){
 if(v.released)return;
 v.released=true;
 const st=sfxState;
 if(v.hrtf&&st.hrtfVoices>0)st.hrtfVoices--;
 try{v.src.onended=null}catch(error){}
 for(const n of v.nodes)sfxFree(n);
 const i=st.dying.indexOf(v);if(i>=0)st.dying.splice(i,1);
 if(v.emitter&&st.emitters.get(v.emitter)&&st.emitters.get(v.emitter).voice===v)st.emitters.delete(v.emitter);
}
// Occlusion: fraction of a coarse ray (about 1 unit steps) through solid terrain or structures.
function sfxRay(pos){
 if(typeof p==='undefined')return 0;
 if(pos.y>(typeof seaLevel==='number'?seaLevel:1e9)||p.y>(typeof seaLevel==='number'?seaLevel:1e9))return 0;
 const dx=pos.x-p.x,dy=pos.y-p.y,dz=pos.z-p.z,d=Math.hypot(dx,dy,dz);
 if(d<2.5)return 0;
 if(typeof blocked==='function'){
  const steps=sfxClamp(Math.ceil(d/1.2),3,36);let hit=0;
  for(let i=1;i<steps;i++){const t=i/steps;if(blocked(p.x+dx*t,p.z+dz*t,.05,p.y+dy*t))hit++}
  return hit?sfxClamp(.45+hit/steps*1.2,0,1):0;
 }
 if(typeof clearWater==='function')return clearWater(p,pos,d)?0:.7;
 return 0;
}
// Recompute gain, lowpass, panner position and playback rate for a voice (about 10 times a second).
function sfxUpdateVoice(v,now,first){
 const st=sfxState,pos=v.pos?sfxPos(v):null;
 let cut=20000,gain=v.vol,rate=v.rate*v.jitter;
 if(pos){
  const dist=sfxDistance(pos),under=typeof cam!=='undefined'&&typeof seaLevel==='number'?cam.y<seaLevel:true;
  const depth=typeof seaLevel==='number'&&typeof cam!=='undefined'?sfxClamp((seaLevel-cam.y)/90,0,1):0;
  const srcUnder=typeof seaLevel==='number'?pos.y<seaLevel:true;
  const att=sfxAttenuation(dist,v.range);
  v.audibility=v.vol*att;
  gain*=att;
  cut=sfxAbsorb(dist,depth,!under&&!srcUnder);
  const medium=sfxMedium(under,srcUnder);cut=Math.min(cut,medium.cut);gain*=medium.gain;
  if(v.occlude&&(first||now>=v.nextOcc)&&(first||st.occBudget>0)){
   if(!first)st.occBudget--;
   v.nextOcc=now+.2+Math.random()*.1;
   v.occTarget=v.forceOcc?.8:sfxRay(pos);
  }else if(v.forceOcc)v.occTarget=.8;
  v.occ+=(v.occTarget-v.occ)*(first?1:.5);
  const oc=sfxOcclusion(v.occ);cut=Math.min(cut,oc.cut);gain*=oc.gain;
  if(v.doppler&&!first&&v.prevPos&&now>v.prevT+.02){
   const dt=now-v.prevT,L=st.listener,rx=pos.x-L.x,ry=pos.y-L.y,rz=pos.z-L.z,rd=Math.hypot(rx,ry,rz)||1;
   const vsx=(pos.x-v.prevPos.x)/dt,vsy=(pos.y-v.prevPos.y)/dt,vsz=(pos.z-v.prevPos.z)/dt;
   const closing=-((vsx-L.vx)*rx+(vsy-L.vy)*ry+(vsz-L.vz)*rz)/rd;
   v.dop+=(sfxDoppler(closing)-v.dop)*.5;
  }
  if(v.doppler){v.prevPos={x:pos.x,y:pos.y,z:pos.z};v.prevT=now}
  rate*=v.dop;
  if(v.panner){
   const pn=v.panner;
   if(pn.positionX){pn.positionX.value=pos.x;pn.positionY.value=pos.y;pn.positionZ.value=-pos.z}
   else if(pn.setPosition)pn.setPosition(pos.x,pos.y,-pos.z);
  }else if(v.stereoPan&&typeof p!=='undefined'){
   const yaw=typeof viewYaw==='number'?viewYaw:0,d=Math.max(3,sfxDistance(pos));
   v.stereoPan.pan.value=sfxClamp(((pos.x-p.x)*Math.cos(yaw)-(pos.z-p.z)*Math.sin(yaw))/d,-.9,.9);
  }
  if(typeof ambience!=='undefined'&&!first){/* ambience gate handles menu/pause silence */}
 }
 v.curGain=gain;v.cut=cut;
 if(first){v.gain.gain.value=gain;v.lp.frequency.value=cut;if(v.src.playbackRate)v.src.playbackRate.value=rate}
 else{
  sfxSetParam(v.gain.gain,gain,.08);sfxSetParam(v.lp.frequency,cut,.08);
  if(v.src.playbackRate)sfxSetParam(v.src.playbackRate,rate,.1);
 }
}
// ---- emitters ----------------------------------------------------------------------------------------------------------------
function sfxEmit(id,name,pos,opts){
 const st=sfxState,o=opts||{};
 if(!sfxReady(o.bus==='ui'))return null;
 const now=audio.currentTime,spec=sfxSpecOf(name);
 if(!spec){st.stats.unknown++;return null}
 let e=st.emitters.get(id);
 if(e&&e.name!==name){sfxStop(id,.15);e=null}
 const range=o.range??spec.range;
 let position=null;
 if(pos&&pos.x!==undefined){
  position=pos;
  if(sfxDistance(position)>=range){if(e)sfxStop(id,.3);return null}
 }
 if(e&&e.voice&&e.voice.alive){
  e.touched=now;
  const v=e.voice;
  v.vol=(o.vol??1)*spec.gain;v.rate=o.rate??1;v.range=range;
  if(position){v.pos={x:position.x,y:position.y??v.pos.y,z:position.z};v.follow=position}
  return e.handle;
 }
 if(e)st.emitters.delete(id);
 const job={name,spec,o:Object.assign({fade:o.fade??.4,doppler:o.doppler,occlude:o.occlude,reverb:o.reverb,pitchJitter:o.pitchJitter??0,rate:o.rate,variant:o.variant},{}),
  position:position?{x:position.x,y:position.y??(typeof p!=='undefined'?p.y:0),z:position.z}:null,follow:position,bus:o.bus||spec.bus,priority:o.priority??spec.priority,
  vol:(o.vol??1)*spec.gain,range,audibility:(o.vol??1)*spec.gain*(position?sfxAttenuation(sfxDistance(position),range):1),emitter:id,voice:null,cancelled:false,queued:false,at:now};
 if(job.audibility<.004)return null;
 if(!sfxAdmit(spec,name,job.priority,job.audibility))return null;
 job.handle=sfxHandle(job);
 job.variant=o.variant!=null?o.variant%spec.variants:Math.floor(Math.random()*spec.variants);
 if(!sfxStart(job))return null;
 e={id,name,voice:job.voice,handle:job.handle,touched:now};
 st.emitters.set(id,e);
 return e.handle;
}
function sfxLoop(id,name,pos,opts){return sfxEmit(id,name,pos,opts)}
// playFoley() in audio.js routes here: registered sounds (which override old names) and the legacy foley designs both
// play through the engine. Returns false when the engine cannot take the sound, so audio.js falls back to its old path.
function sfxPlayFoley(name,at,level,range,obstructed,rate){
 if(!sfxReady(false))return false;
 const spec=sfxSpecOf(name);
 if(!spec)return false;
 sfx(name,at,{vol:level,range,rate,occlude:obstructed?'force':true});
 return true;
}
// Level meter on a bus ('master' taps the limiter) for debugging and tests; created on first use.
function sfxMeter(name='master'){
 const st=sfxState;
 if(!sfxUsable()||!audio.createAnalyser)return null;
 st.meters=st.meters||{};
 if(!st.meters[name]){
  const node=name==='master'?(typeof masterLimiter!=='undefined'?masterLimiter:null):st.buses&&st.buses[name]&&st.buses[name].out;
  if(!node)return null;
  const a=audio.createAnalyser();a.fftSize=512;node.connect(a);st.meters[name]={a,buf:new Float32Array(512)};
 }
 const m=st.meters[name];m.a.getFloatTimeDomainData(m.buf);
 let e=0,pk=0;for(const v of m.buf){e+=v*v;if(Math.abs(v)>pk)pk=Math.abs(v)}
 return {rms:Math.sqrt(e/m.buf.length),peak:pk};
}
function sfxStop(id,fade=.3){
 const st=sfxState,e=st.emitters.get(id);
 if(!e)return;
 st.emitters.delete(id);
 if(e.voice)sfxKill(e.voice,fade);
}
function sfxStopAll(fade=.2){
 const st=sfxState;
 for(const v of [...st.voices])sfxKill(v,fade);
 st.emitters.clear();st.pending.length=0;
}

// ---- per-frame tick (called from oceanVoices in audio.js) -------------------------------------------------------------------------------
function sfxTick(){
 const st=sfxState;
 if(!sfxUsable())return;
 const play=typeof mode!=='undefined'&&mode==='play';
 if(!sfxEnsure(play))return;
 const now=audio.currentTime;
 st.frame++;st.frameMs=0;st.spawned=0;st.frameStart=now;st.occBudget=3;
 if(!st.buses.sfx)return;
 sfxListener(now);
 if(now>=st.nextSlow){
  st.nextSlow=now+.25;
  sfxApplyVolumes();
  sfxWireMusic();
  const rate=sfxQualityRate();
  if(rate!==st.rate){st.rate=rate;for(const k of [...st.cache.keys()])st.cache.delete(k);st.cacheBytes=0}
  if(now>=st.nextZone){st.nextZone=now+.5;sfxSetZone(st.forcedZone||reverbZone())}
  const r=st.reverb;
  if(r)for(const z of Object.values(r.zones))if(z.connected&&z.off&&now>z.off){try{r.input.disconnect(z.conv)}catch(error){}z.connected=false;z.off=0}
  for(const [id,e] of st.emitters)if(now-e.touched>.5){st.emitters.delete(id);if(e.voice)sfxKill(e.voice,.35)}
  for(const v of [...st.voices])if(v.alive&&!v.loop&&now>v.end+.6)sfxDispose(v);
  for(const v of [...st.dying])if(now>v.releaseAt)sfxRelease(v);
  if(r&&!r.ready&&st.zone)r.ready=!!sfxZoneNodes(st.zone);
 }
 if(play){
  for(const v of st.voices)if(now>=v.nextUpdate){v.nextUpdate=now+(v.audibility<.05?.2:.1);sfxUpdateVoice(v,now,false)}
 }
 // deferred starts and background variant rendering use whatever synth budget is left
 for(let i=0;i<st.pending.length&&st.frameMs<st.budgetMs;i++){
  const job=st.pending[i];
  if(job.cancelled||now>job.expires){st.pending.splice(i--,1);if(!job.cancelled)st.stats.dropped.expired++;continue}
  st.pending.splice(i--,1);
  job.queued=false;
  if(play||job.bus==='ui')sfxStart(job);
 }
 while(st.bgQueue.length&&st.frameMs<st.budgetMs*.6){
  const [n,v]=st.bgQueue.shift();
  if(sfxSpecOf(n)&&!st.cache.has(sfxCacheKey(n,v))){try{sfxRenderInto(n,v)}catch(error){}}
 }
}
function sfxStats(){
 const st=sfxState,s=st.stats;
 return {voices:st.voices.length,dying:st.dying.length,emitters:st.emitters.size,pending:st.pending.length,registered:st.registry.size,
  cacheEntries:st.cache.size,cacheBytes:st.cacheBytes,played:s.played,rendered:s.rendered,renderMs:s.renderMs,deferred:s.deferred,stolen:s.stolen,
  unknown:s.unknown,peakVoices:s.peakVoices,nodesLive:s.nodesCreated-s.nodesFreed,nodesCreated:s.nodesCreated,nodesFreed:s.nodesFreed,
  dropped:Object.assign({},s.dropped),zone:st.zone,hrtfVoices:st.hrtfVoices,frameMs:st.frameMs};
}
// Start rendering the warm list once the page has loaded, in the browser only.
if(typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext)&&typeof setTimeout==='function')setTimeout(()=>sfxPrewarm(),1800);
