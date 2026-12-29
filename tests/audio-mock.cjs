'use strict';
// =============================================================================
//  Web Audio mock + game sandbox for the SFX tests.
//
//    const {createAudioMock,loadSfx}=require('./audio-mock.cjs');
//
//  createAudioMock({sampleRate=48000,state='running'}) -> an AudioContext look-alike with createGain, createStereoPanner,
//    createPanner, createBiquadFilter, createBufferSource, createConvolver, createDynamicsCompressor, createOscillator,
//    createAnalyser, createDelay, createBuffer, listener, destination, currentTime, state, resume().
//    mock.advance(seconds)   moves currentTime and fires `onended` of buffer sources whose stop time / natural end has passed
//    mock.stats()            {created:{Gain:n,...},disconnected:n,activeSources:n,sources:[...]}
//    mock.sources            started buffer sources (still playing); every node records .connections and .disconnected
//  AudioParams keep the LAST value passed to any setter in `.value` (and every call in `.events`), which is enough to assert
//  on gains, filter cutoffs, playbackRate and panner positions.
//
//  loadSfx({files=[],globals={},audio,withAudioJs=true}) -> {sandbox,run(code),mock,tick(seconds),dsp}
//    Loads dist/src/audio.js (legacy foley + master chain), sfx-dsp.js, sfx.js and any extra files (e.g. 'src/sfx-sola.js')
//    into a vm context with the game globals the engine reads (p, cam, seaLevel, viewYaw, mode, muted, preferences, ambience...).
//    `run('sfx("x",{x:1,y:50,z:2})')` evaluates in that context; tick(sec) advances the mock and runs sfxTick() every 1/60 s.
// =============================================================================
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function createAudioMock(options={}){
 const ctx={sampleRate:options.sampleRate||48000,state:options.state||'running',currentTime:0,sources:new Set(),all:[],created:{},nodeId:0};
 const param=(initial=0)=>{
  const q={value:initial,events:[]};
  for(const name of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime'])q[name]=(v,t)=>{q.value=v;q.events.push([name,v,t]);return q};
  q.setTargetAtTime=(v,t,tc)=>{q.value=v;q.events.push(['setTargetAtTime',v,t,tc]);return q};
  q.cancelScheduledValues=t=>{q.events.push(['cancel',t]);return q};
  q.setValueCurveAtTime=(c,t,d)=>{q.events.push(['curve',c,t,d]);return q};
  return q;
 };
 const node=(type,props={})=>{
  const n={type,connections:[],disconnected:false,inputs:0,...props};
  n.connect=dst=>{n.connections.push(dst);if(dst&&dst.inputs!==undefined)dst.inputs++;return dst};
  n.disconnect=dst=>{
   if(dst){const i=n.connections.indexOf(dst);if(i>=0){n.connections.splice(i,1);if(dst.inputs)dst.inputs--}}
   else{for(const d of n.connections)if(d&&d.inputs)d.inputs--;n.connections.length=0;n.disconnected=true}
  };
  ctx.created[type]=(ctx.created[type]||0)+1;ctx.all.push(n);n.id=++ctx.nodeId;
  return n;
 };
 ctx.destination=node('Destination');
 ctx.listener={positionX:param(),positionY:param(),positionZ:param(),forwardX:param(),forwardY:param(),forwardZ:param(),upX:param(),upY:param(1),upZ:param()};
 ctx.createGain=()=>node('Gain',{gain:param(1)});
 ctx.createStereoPanner=()=>node('StereoPanner',{pan:param()});
 ctx.createPanner=()=>node('Panner',{positionX:param(),positionY:param(),positionZ:param(),orientationX:param(),orientationY:param(),orientationZ:param(),
  panningModel:'equalpower',distanceModel:'inverse',refDistance:1,maxDistance:10000,rolloffFactor:1,coneInnerAngle:360,coneOuterAngle:360,coneOuterGain:0});
 ctx.createBiquadFilter=()=>node('BiquadFilter',{type:'lowpass',frequency:param(350),Q:param(1),gain:param(0),detune:param(0)});
 ctx.createConvolver=()=>node('Convolver',{buffer:null,normalize:true});
 ctx.createDynamicsCompressor=()=>node('DynamicsCompressor',{threshold:param(-24),knee:param(30),ratio:param(12),attack:param(.003),release:param(.25),reduction:0});
 ctx.createDelay=()=>node('Delay',{delayTime:param()});
 ctx.createAnalyser=()=>node('Analyser',{fftSize:2048,getFloatTimeDomainData(a){a.fill(0)},getByteFrequencyData(a){a.fill(0)}});
 ctx.createOscillator=()=>{
  const o=node('Oscillator',{type:'sine',frequency:param(440),detune:param(0),onended:null});
  o.start=()=>{o.started=true};o.stop=()=>{};return o;
 };
 ctx.createBuffer=(channels,length,rate)=>{
  const data=Array.from({length:channels},()=>new Float32Array(length));
  return {numberOfChannels:channels,length,sampleRate:rate,duration:length/rate,getChannelData:c=>data[c],copyToChannel:(src,c)=>data[c].set(src)};
 };
 ctx.createBufferSource=()=>{
  const s=node('BufferSource',{buffer:null,loop:false,playbackRate:param(1),detune:param(0),onended:null,started:false,startTime:0,stopTime:Infinity});
  s.start=(when=0,offset=0)=>{s.started=true;s.startTime=Math.max(when,ctx.currentTime);s.offset=offset;ctx.sources.add(s)};
  s.stop=when=>{s.stopTime=when===undefined?ctx.currentTime:when};
  return s;
 };
 ctx.resume=()=>{ctx.state='running';return Promise.resolve()};
 ctx.suspend=()=>{ctx.state='suspended';return Promise.resolve()};
 ctx.advance=seconds=>{
  ctx.currentTime+=seconds;
  for(const s of [...ctx.sources]){
   const natural=s.loop||!s.buffer?Infinity:s.startTime+s.buffer.duration/Math.max(.01,s.playbackRate.value);
   if(ctx.currentTime>=Math.min(s.stopTime,natural)){ctx.sources.delete(s);if(s.onended)s.onended()}
  }
 };
 ctx.stats=()=>({created:{...ctx.created},disconnected:ctx.all.filter(n=>n.disconnected).length,activeSources:ctx.sources.size,total:ctx.all.length});
 return ctx;
}

function loadSfx(options={}){
 const root=path.join(__dirname,'..','dist');
 const mock=options.audio||createAudioMock();
 const sandbox={console,Math,Float32Array,Float64Array,Array,Map,Set,WeakMap,Object,Number,String,JSON,Error,Promise,Date,Infinity,NaN,
  TAU:Math.PI*2,audio:mock,muted:false,mode:'play',time:0,
  performance:options.performance||{now:()=>Date.now()},
  setTimeout:()=>0,
  preferences:{volume:.75,musicVolume:.7,sfxVolume:.9,ambVolume:.8,quality:'balanced',...(options.preferences||{})},
  p:{x:0,y:50,z:0},cam:{x:0,y:55,z:-9},seaLevel:100,viewYaw:0,viewPitch:0,mix:null,ambience:null,
  nearbyCities:[],oceanChunks:new Map(),enemies:[],nearby:()=>false,...(options.globals||{})};
 sandbox.window=sandbox;
 const context=vm.createContext(sandbox);
 const load=file=>vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 if(options.withAudioJs!==false)load('src/audio.js');
 load('src/sfx-dsp.js');load('src/sfx.js');
 for(const f of options.files||[])load(f);
 // A gate like the game's: audio.js creates ambience.gate in startAmbience; tests just need the node.
 if(!sandbox.ambience&&options.ambience!==false){
  const gate=mock.createGain();gate.connect(mock.destination);
  sandbox.ambience={gate,bedOut:mock.createGain(),nextMix:Infinity,heard:new WeakMap(),beds:{},sector:null};
 }
 const run=code=>vm.runInContext(code,context);
 const tick=(seconds=.1,step=1/60)=>{
  for(let t=0;t<seconds-1e-9;t+=step){mock.advance(step);run('time+='+step+';if(typeof sfxTick===\'function\')sfxTick()')}
 };
 return {sandbox,context,run,mock,tick,get dsp(){return run('dsp')}};
}
module.exports={createAudioMock,loadSfx};
