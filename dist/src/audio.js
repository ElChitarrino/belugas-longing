'use strict';
// Master chain: mix -> tone (depth-aware lowpass) -> limiter -> output,
// with a short synthetic reverb send. Falls back to a direct connection if
// any node is unavailable so sound never depends on the enhancements.
let masterTone=null,masterWet=null,masterLimiter=null,masterRoom=null,masterAir=null,masterWarm=null,masterGlue=null;
function reverbImpulse(seconds,decay){
 const rate=audio.sampleRate,length=Math.floor(rate*seconds),buffer=audio.createBuffer(2,length,rate);
 for(let c=0;c<2;c++){
  const data=buffer.getChannelData(c);let smooth=0;
  for(let i=0;i<length;i++){
   const fall=Math.pow(1-i/length,decay);
   // One-pole lowpass that closes over time: later reflections are darker.
   const k=.55-.45*(i/length);
   smooth+=(Math.random()*2-1-smooth)*k;
   data[i]=smooth*fall;
  }
 }
 return buffer;
}
function buildMaster(){
 masterTone=audio.createBiquadFilter();masterTone.type='lowpass';masterTone.frequency.value=18000;masterTone.Q.value=.5;
 const limiter=audio.createDynamicsCompressor();
 limiter.threshold.value=-12;limiter.knee.value=14;limiter.ratio.value=5;limiter.attack.value=.006;limiter.release.value=.22;
 masterLimiter=limiter;
 // Tone shaping (air shelf, low warmth) and a gentle glue compressor ahead of the limiter; each is optional.
 let tail=masterTone;
 try{
  masterAir=audio.createBiquadFilter();masterAir.type='highshelf';masterAir.frequency.value=7500;masterAir.gain.value=0;
  masterWarm=audio.createBiquadFilter();masterWarm.type='lowshelf';masterWarm.frequency.value=140;masterWarm.gain.value=0;
  masterGlue=audio.createDynamicsCompressor();
  masterGlue.threshold.value=-20;masterGlue.knee.value=20;masterGlue.ratio.value=2;masterGlue.attack.value=.02;masterGlue.release.value=.25;
  masterTone.connect(masterAir);masterAir.connect(masterWarm);masterWarm.connect(masterGlue);tail=masterGlue;
 }catch(error){masterAir=masterWarm=masterGlue=null;tail=masterTone}
 mix.connect(masterTone);tail.connect(limiter);limiter.connect(audio.destination);
 if(audio.createConvolver){
  const room=audio.createConvolver();room.buffer=reverbImpulse(2.4,2.6);masterRoom=room;
  masterWet=audio.createGain();masterWet.gain.value=.12;
  tail.connect(masterWet);masterWet.connect(room);room.connect(limiter);
 }
}
function bus(){
 if(!mix){
  mix=audio.createGain();mix.gain.value=preferences.volume;
  try{buildMaster()}catch(error){
   try{mix.disconnect()}catch(ignored){}
   masterTone=masterWet=masterLimiter=masterRoom=masterAir=masterWarm=masterGlue=null;mix.connect(audio.destination);
  }
 }
 return mix;
}
// Water absorbs highs: muffle with depth, open up above the surface, and
// give submerged sound a longer tail than open air.
function updateMaster(t){
 if(!masterTone)return;
 const under=cam.y<seaLevel;
 const depthFactor=Math.max(0,Math.min(1,(seaLevel-cam.y)/90));
 const cutoff=under?7200-4200*depthFactor:18000;
 masterTone.frequency.setTargetAtTime(cutoff,t,under?.18:.08);
 // Above water: a touch of air. Below: a little low-end weight that grows with depth.
 if(masterAir)masterAir.gain.setTargetAtTime(under?-1.5-2.5*depthFactor:2,t,.3);
 if(masterWarm)masterWarm.gain.setTargetAtTime(under?1.5+3*depthFactor:0,t,.4);
 if(masterWet)masterWet.gain.setTargetAtTime(under?.17+.11*depthFactor:.06,t,.4);
}
function zoneBed(buffer,gate,frequency){
 const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
 source.buffer=buffer;source.loop=true;filter.type='bandpass';filter.frequency.value=frequency;
 gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(gate);
 source.start(0,Math.random()*2);
 return gain.gain;
}
// Per-sector drone beds (index = sector, 0 has none: Lowmarket keeps the city bed).
// Each is a few oscillators through a lowpass and a slow throb, summed into one gain
// that crossfades by sector weight (see sectorSoundscape).
const sectorBedDesign=[null,
 {layers:[['sine',41,.9],['sine',82,.35],['triangle',123,.12]],cutoff:260,throb:1.05,depth:.5,level:.085},   // Pump Exchange: distant pump throb
 {layers:[['sine',110,.5],['sine',165.4,.35],['sine',220.7,.12]],cutoff:520,throb:.17,depth:.3,level:.055},    // Habitation Block: warm hull hum
 {layers:[['sawtooth',60,.3],['sine',120,.5],['sine',180,.25]],cutoff:720,throb:7.3,depth:.12,level:.05},     // Cable Yard: hum of cables
 {layers:[['sawtooth',48,.35],['sine',71,.3]],cutoff:230,throb:.31,depth:.6,level:.07},                      // Freight Transit: groaning freight
 {layers:[['sine',36,.9],['sine',36.7,.7],['sine',54.3,.3]],cutoff:190,throb:.09,depth:.35,level:.1}];       // Directorate Vault: deep drone
function sectorBeds(gate){
 return sectorBedDesign.map(d=>{
  if(!d)return null;
  const filter=audio.createBiquadFilter(),throb=audio.createGain(),bed=audio.createGain(),lfo=audio.createOscillator(),lfoGain=audio.createGain();
  filter.type='lowpass';filter.frequency.value=d.cutoff;throb.gain.value=1-d.depth;bed.gain.value=0;
  lfo.frequency.value=d.throb;lfoGain.gain.value=d.depth;lfo.connect(lfoGain);lfoGain.connect(throb.gain);lfo.start();
  for(const [type,hz,level] of d.layers){
   const osc=audio.createOscillator(),g=audio.createGain();
   osc.type=type;osc.frequency.value=hz;g.gain.value=level;osc.connect(g);g.connect(filter);osc.start();
  }
  filter.connect(throb);throb.connect(bed);bed.connect(gate);
  return bed.gain;
 });
}
function startAmbience(){
 if(!audio||ambience)return;
 const length=audio.sampleRate*3,buffer=audio.createBuffer(1,length,audio.sampleRate),data=buffer.getChannelData(0);
 let pressure=0;
 for(let i=0;i<length;i++){pressure=(pressure+(Math.random()*2-1)*.025)*.985;data[i]=pressure*2.7;}
 const noise=audio.createBufferSource(),filter=audio.createBiquadFilter(),level=audio.createGain(),motor=audio.createOscillator(),motorGain=audio.createGain();
 noise.buffer=buffer;noise.loop=true;filter.type='lowpass';filter.frequency.value=145;motor.type='sine';motor.frequency.value=44;
 motorGain.gain.value=.18;level.gain.value=.11;
 noise.connect(filter);filter.connect(level);motor.connect(motorGain);motorGain.connect(level);level.connect(bus());
 const swell=audio.createOscillator(),swellGain=audio.createGain();
 swell.type='sine';swell.frequency.value=.13;swellGain.gain.value=.025;
 swell.connect(swellGain);swellGain.connect(level.gain);swell.start();
 const water=audio.createBufferSource(),flow=audio.createBiquadFilter(),wash=audio.createGain(),gate=audio.createGain();
 water.buffer=buffer;water.loop=true;flow.type='bandpass';flow.Q.value=.65;flow.frequency.value=560;wash.gain.value=.15;
 // The drone beds feed bedOut so the Ambience volume slider (sfx.js) can scale them apart from the gate.
 const bedOut=audio.createGain();bedOut.connect(gate);
 level.disconnect();level.connect(bedOut);water.connect(flow);flow.connect(wash);wash.connect(bedOut);gate.connect(bus());
 gate.gain.value=mode==='play'&&!muted&&!(typeof loadGate!=='undefined'&&loadGate&&loadGate.holding)?1:0;water.start();noise.start();motor.start();
 const beds={surface:zoneBed(buffer,bedOut,2100),city:zoneBed(buffer,bedOut,490),deep:zoneBed(buffer,bedOut,92)};
 ambience={level,filter,motor,flow,wash,gate,bedOut,buffer,beds,sector:sectorBeds(bedOut),nextSector:0,nextSectorVoice:0,nextVoice:0,nextMix:0,nextThreat:0,nextZone:0,heard:new WeakMap(),turn:0,inside:false};
 if(typeof sfxApplyVolumes==='function')sfxApplyVolumes();
 if(typeof startMusic==='function')startMusic();
}
function waterSound(at,hz,endHz,duration,volume,voiced=false,delay=0){
 if(!ambience||audio.state!=='running'||muted||mode!=='play')return;
 const dist=Math.hypot(at.x-p.x,at.y-p.y,at.z-p.z),t=audio.currentTime+delay;
 const gain=audio.createGain(),pan=audio.createStereoPanner(),source=voiced?audio.createOscillator():audio.createBufferSource();
 const filter=audio.createBiquadFilter();
 filter.type='bandpass';filter.Q.value=voiced?.8:1.25;
 if(voiced){source.type='sine';source.frequency.setValueAtTime(hz,t);source.frequency.exponentialRampToValueAtTime(endHz,t+duration);filter.frequency.value=(hz+endHz)*.5;}
 else{source.buffer=ambience.buffer;filter.frequency.setValueAtTime(hz,t);filter.frequency.exponentialRampToValueAtTime(endHz,t+duration);}
 const lateral=(at.x-p.x)*Math.cos(viewYaw)-(at.z-p.z)*Math.sin(viewYaw);
 pan.pan.value=Math.max(-.9,Math.min(.9,lateral/Math.max(3,dist)));
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume/(1+dist*.12)),t+duration*.17);
 gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
 source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect((typeof sfxBusNode==='function'&&sfxBusNode(voiced?'voice':'amb'))||ambience.gate);
 source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
 if(voiced)source.start(t);else source.start(t,Math.random());source.stop(t+duration+.01);
}
const solaMovementGain=.125;
const solaCalls=[
 [[0,690,1030,.29],[.34,1080,810,.22]],
 [[0,920,1390,.24],[.27,1340,1140,.42]],
 [[0,1250,690,.085],[.14,1360,810,.075],[.35,810,1170,.32]]
];
let nextSolaCall=0;
function swimStroke(){
 const effort=Math.min(1,swimSpeed/11),variation=Math.random();
 const cutoff=250+effort*310+variation*95;
 const duration=.24+variation*.10-effort*.04;
 waterSound(p,cutoff,130+effort*80,duration,(.13+swimSpeed*.013)*solaMovementGain);
}
function callFromSola(){
 if(time<nextSolaCall)return;
 if(attack||chargeAge!==null||hurt||breath<.25||pulse||enemies.some(e=>e.hp&&e.wind>0&&near(e,12)))return;
 nextSolaCall=time+24+Math.random()*23;
 const phrase=solaCalls[Math.floor(Math.random()*solaCalls.length)],pitch=.94+Math.random()*.12;
 for(const [delay,start,end,duration] of phrase){
  waterSound(p,start*pitch,end*pitch,duration,.027,true,delay);
 }
}
// Each layer has a delay, duration, initial and final frequency, and level.
const foley={
 dash:{resonance:[[0,.20,90,44,.95],[.061,.12,264,122,.54]],voice:[[.027,.25,480,1840,.58],[.18,.15,1440,810,.35]]},
 // A quick swish: a noise band sweeps up as Sola kicks off, then falls away behind her, over a soft body thump and a flurry of bubbles.
 dodge:{swish:[[0,.15,600,2300,1],[.11,.2,1900,450,.62]],resonance:[[.004,.1,230,105,.4]],bubbles:[[.075,.04,950,1550,.3],[.115,.035,1350,1950,.24],[.155,.03,1750,2350,.17]]},
 // Combat feedback. A landed hit is a body thump with a splash of water; heavy hits and finishing blows add weight.
 impact:{resonance:[[0,.14,170,62,.9],[.01,.07,520,280,.35]],wash:[[0,.11,2100,520,.55]],bubbles:[[.05,.04,800,1400,.25]]},
 impactHeavy:{resonance:[[0,.26,135,42,1],[.012,.14,420,190,.45]],wash:[[0,.2,2600,380,.75]],jet:[[.03,.22,1600,300,.5]],bubbles:[[.09,.05,700,1300,.28],[.14,.04,1000,1700,.2]]},
 // Tail whip: a fast double swish as the flukes lash round, a deep slap of water and a trailing bubble burst.
 whip:{swish:[[0,.12,420,1900,.85],[.09,.16,2100,520,.7]],resonance:[[.13,.2,150,52,.85],[.14,.09,460,230,.3]],wash:[[.13,.22,2400,420,.6]],bubbles:[[.2,.045,760,1350,.26],[.25,.04,1000,1700,.21],[.3,.035,1300,2100,.16]]},
 guardClink:{resonance:[[0,.16,1480,1240,.5],[.004,.12,2230,1900,.3],[.012,.1,990,880,.3]],wash:[[0,.04,3600,2000,.3]]},
 // Shield system (shield.js): the barrel roll, the bubble taking a hit, glass breaking, the bubble raising, a perfect block, and two quiet threat pings.
 roll:{swish:[[0,.2,420,2400,1],[.15,.26,2100,340,.7]],resonance:[[.004,.16,200,70,.55]],wash:[[.02,.3,1600,300,.35]],bubbles:[[.07,.045,900,1500,.3],[.14,.04,1250,1900,.26],[.21,.04,1600,2300,.2],[.28,.035,1900,2500,.14]]},
 // R dash: a quick burst of bubbling water over a breeze of air (tone-shaped highs), see sfx-sola.js `surge`.
 surge:{swish:[[0,.18,700,3600,.9],[.1,.3,3000,600,.65]],wash:[[0,.34,2200,500,.42]],resonance:[[.003,.12,150,60,.35]],bubbles:[[.02,.05,650,1400,.34],[.055,.045,850,1800,.32],[.09,.04,1000,2200,.3],[.13,.04,1250,2500,.27],[.17,.04,1450,2800,.23],[.22,.035,1700,3100,.17],[.28,.035,1900,3300,.11]]},
 shieldHit:{resonance:[[0,.2,980,740,.4],[.01,.26,1470,1100,.25]],wash:[[0,.1,3000,1200,.4]]},
 shieldBreak:{wash:[[0,.22,6200,900,.9],[.03,.3,4300,600,.7]],resonance:[[0,.09,3400,1800,.5],[.02,.12,2500,1200,.4],[.05,.14,1700,800,.3]],bubbles:[[.1,.05,900,1800,.25],[.17,.045,1300,2200,.2]]},
 shieldUp:{resonance:[[0,.3,520,1040,.3],[.08,.3,780,1560,.22]],wash:[[0,.18,900,2600,.25]]},
 parry:{resonance:[[0,.22,1900,1500,.6],[.004,.18,2850,2300,.4],[.015,.2,1250,1100,.3]],wash:[[0,.06,5200,2400,.5]]},
 warn:{resonance:[[0,.14,880,880,.22],[.11,.16,1175,1175,.2]]},
 warnHot:{resonance:[[0,.09,1040,1040,.3],[.1,.09,780,780,.3],[.2,.1,1040,1040,.3]]},
 defeat:{voice:[[0,.5,420,120,.55]],resonance:[[.02,.3,150,48,.7]],wash:[[.04,.42,1400,260,.5]],bubbles:[[.2,.05,600,1100,.28],[.27,.045,820,1500,.24],[.34,.04,1050,1800,.2]]},
 hurt:{resonance:[[0,.24,120,44,.95]],wash:[[0,.2,1200,240,.6]],voice:[[.03,.3,720,360,.38]],bubbles:[[.2,.05,520,900,.2]]},
 surfaceWash:{wash:[[0,1.3,3250,1320,.65],[.28,1.32,1870,445,.54]],bubbles:[[.44,.084,1340,2090,.15],[.67,.074,1720,2380,.14]]},
 cityPump:{resonance:[[0,.31,92,86,.49],[.18,.42,203,159,.39],[.57,.31,93,85,.43]],wash:[[.09,.86,620,370,.25]]},
 deepRumble:{resonance:[[0,1.7,66,34,.59]],wash:[[.16,1.58,205,61,.38]],voice:[[.38,.67,131,84,.22]]},
 tide:{jet:[[0,.23,3335,1095,.93],[.033,.22,1805,570,.45]],bubbles:[[.103,.064,780,1305,.22],[.166,.052,1080,1690,.24],[.222,.048,1450,2185,.14]]},
 tideHeavy:{jet:[[0,.41,4375,965,.94],[.019,.39,2060,440,.69],[.091,.31,1305,540,.36]],bubbles:[[.148,.091,610,1150,.25],[.221,.078,910,1465,.22],[.294,.060,1220,1945,.18],[.365,.044,1635,2440,.13]]},
 breaker:{resonance:[[0,.37,119,42,.96],[.026,.22,275,111,.32]],wash:[[.005,.34,1230,170,.61]]},
 // Frost: a glassy chime over a cold hiss. freeze/shatter: ice setting and breaking. suitChange/heal: the two player animations.
 frost:{resonance:[[0,.22,2350,1650,.34],[.03,.18,3140,2200,.22],[.07,.2,1760,1320,.2]],wash:[[0,.16,5200,2300,.5]],bubbles:[[.1,.05,1900,2600,.2]]},
 freeze:{resonance:[[0,.3,2600,1900,.3],[.05,.25,3300,2500,.2]],wash:[[0,.22,4600,1800,.55]]},
 shatter:{wash:[[0,.14,5200,1700,.8],[.04,.22,3900,1100,.6]],resonance:[[0,.12,2900,1100,.4],[.02,.1,4400,2000,.25],[.06,.1,3600,1500,.18]]},
 suitChange:{wash:[[0,.4,300,2400,.5],[.3,.36,2600,700,.4]],resonance:[[.28,.34,330,660,.4],[.3,.3,495,990,.26]],bubbles:[[.5,.05,900,1800,.2]]},
 heal:{resonance:[[0,.5,523,784,.34],[.1,.5,659,988,.26],[.22,.55,784,1175,.2]],bubbles:[[.15,.05,1000,1700,.22],[.32,.045,1300,2100,.18]]},
 arc:{wash:[[0,.071,3600,1100,.61],[.051,.045,2900,840,.42],[.106,.037,3450,910,.31]],resonance:[[.015,.19,523,830,.30]],bubbles:[[.139,.058,1660,940,.22]]},
 sharkWind:{wash:[[0,.34,260,630,.53]],resonance:[[.08,.18,93,142,.15]]},
 sharkStrike:{wash:[[0,.25,1270,290,.76]],resonance:[[.027,.16,181,64,.28]]},
 barracudaWind:{wash:[[0,.41,480,1180,.65]],bubbles:[[.17,.052,740,1530,.29]]},
 barracudaStrike:{wash:[[0,.15,2180,570,.76]],bubbles:[[.032,.053,1160,450,.53]]},
 piranhaWind:{bubbles:[[0,.047,1330,810,.54],[.088,.043,1790,1030,.38]]},
 piranhaStrike:{wash:[[0,.076,2780,1050,.57]],bubbles:[[.012,.045,1610,670,.63]]},
 octopusWind:{bubbles:[[0,.14,580,310,.44],[.12,.15,430,210,.56]],wash:[[.07,.31,520,170,.26]]},
 octopusStrike:{wash:[[0,.22,860,230,.68]],resonance:[[.034,.12,141,72,.25]]},
 diverWind:{wash:[[0,.31,1400,600,.55]],bubbles:[[.028,.07,810,1460,.29],[.19,.06,1070,1780,.20]]},
 diverStrike:{wash:[[0,.11,3220,960,.81]],resonance:[[.012,.17,763,346,.39]]},
 orcaWind:{voice:[[0,.44,460,710,.69],[.13,.31,580,950,.20]]},
 orcaStrike:{wash:[[0,.33,1080,180,.72]],resonance:[[.022,.22,184,68,.49]]},
 monsterfishWind:{voice:[[0,.73,139,65,.56]],resonance:[[.13,.49,248,81,.32]],wash:[[.06,.53,420,129,.41]]},
 monsterfishStrike:{resonance:[[0,.42,139,39,.79],[.06,.38,191,55,.34]],wash:[[.019,.48,970,138,.70]]},
 crate:{resonance:[[0,.15,760,528,.49],[.088,.22,359,237,.53]],wash:[[.06,.19,1300,520,.29]]},
 relay:{resonance:[[0,.12,620,325,.42]],voice:[[.12,.2,419,629,.30],[.22,.31,628,808,.26]]},
 buoy:{resonance:[[0,.48,498,482,.52],[.015,.31,742,721,.29]],wash:[[.07,.25,1210,590,.42]]},
 vent:{wash:[[0,.46,660,259,.63]],bubbles:[[.03,.095,371,640,.32],[.14,.073,660,1050,.29],[.24,.058,1000,1390,.23]]},
 dolphin:{voice:[[0,.24,1150,1930,.60],[.19,.18,1770,1340,.32]]},
 turtle:{resonance:[[0,.26,239,139,.37]],bubbles:[[.14,.12,361,585,.31]]},
 // Opening title card swell and the level-up ring (see presentation.js).
 titleSwell:{voice:[[0,2.6,98,147,.42]],wash:[[0,2.8,180,1100,.4]],resonance:[[.9,1.7,392,388,.34],[1.15,1.5,588,582,.2]]},
 levelRing:{resonance:[[0,.9,660,655,.5],[.08,.8,990,983,.3],[.16,.7,1320,1310,.2]],bubbles:[[.1,.05,900,1700,.3],[.19,.05,1100,1900,.22]]},
 // Sector ambience one-shots (see sectorSoundscape): a pump clank, a hull tick, cable crackle, a freight creak and a far vault toll.
 pumpClank:{resonance:[[0,.5,148,140,.5],[.04,.4,221,205,.3],[.31,.4,150,141,.28]],wash:[[.02,.3,420,160,.3]]},
 hullTick:{resonance:[[0,.12,880,610,.25],[.003,.1,1330,900,.12]],bubbles:[[.2,.04,640,1100,.18]]},
 cableCrackle:{wash:[[0,.05,3800,2200,.5],[.07,.04,3300,1900,.4],[.16,.05,4000,2500,.35]],resonance:[[.01,.2,520,500,.12]]},
 freightCreak:{voice:[[0,.9,95,62,.35],[.5,.7,140,88,.28]],resonance:[[.02,.35,310,220,.2]]},
 vaultToll:{resonance:[[0,2.2,73,70,.55],[.01,1.8,146,141,.3],[.02,1.4,219,212,.14]],wash:[[0,1.2,150,60,.25]]},
 pod:{voice:[[0,.31,640,950,.61],[.25,.25,1130,770,.45]],bubbles:[[.56,.058,1520,970,.28],[.66,.049,1780,1200,.21]]},
 // Giant whales and mussels (see giants.js): a long falling-and-rising moan, a heavy blow, a clam snapping open.
 whaleCall:{voice:[[0,1.1,62,118,.5],[.9,1.3,136,84,.46],[2.15,1.6,92,150,.36]],resonance:[[.5,1.4,58,52,.24]],wash:[[0,.8,150,60,.12]]},
 // P echo ping (echo.js): a high glass bell as the wave leaves and a soft whale phrase after it. The engine designs of the same names (sfx-sola.js) override these.
 'sola.echo.bell':{resonance:[[0,1.1,1850,1830,.3],[.004,.8,4300,4250,.12],[.004,.6,2900,2880,.1]]},
 'sola.echo.whale':{voice:[[.4,.95,190,330,.34],[1.15,1.25,330,205,.32]],resonance:[[.5,1.6,95,100,.12]],wash:[[.45,1.8,320,130,.05]]},
 whaleBlow:{wash:[[0,.55,2300,620,.7],[.12,.7,1500,380,.5]],bubbles:[[.4,.07,500,900,.2],[.52,.06,700,1200,.15]]},
 clamOpen:{resonance:[[0,.14,430,250,.55],[.1,.5,1320,1300,.2],[.15,.45,1760,1750,.14]],wash:[[.01,.18,1800,500,.35]],bubbles:[[.06,.06,620,1200,.3],[.13,.05,900,1700,.28],[.2,.045,1200,2000,.22],[.28,.04,1500,2300,.16]]},
 // Round 2 rigs and guardians (suits.js, heat.js, guardians.js): an ember crackle, a light chime, electric buzz, the three heavy
 // versions, a caldera eruption and the two guardians' wind-ups, strikes and the eel's zap.
 thermal:{wash:[[0,.26,900,260,.6]],resonance:[[0,.2,160,70,.7]],bubbles:[[.1,.05,700,1300,.25],[.18,.045,950,1700,.2]]},
 emberBurst:{wash:[[0,.42,1500,200,.8],[.05,.3,700,150,.6]],resonance:[[0,.4,110,44,.9],[.04,.3,220,90,.4]],bubbles:[[.15,.06,500,1100,.3],[.24,.05,800,1500,.25]]},
 lumen:{resonance:[[0,.3,1320,1560,.32],[.04,.28,1980,2300,.2]],bubbles:[[.1,.05,1500,2300,.2]],wash:[[0,.12,4200,2600,.3]]},
 flash:{wash:[[0,.4,5200,900,.7]],resonance:[[0,.5,880,1760,.4],[.05,.45,1320,2640,.28],[.1,.4,1760,3520,.2]]},
 volt:{wash:[[0,.09,3900,1300,.62],[.06,.07,3200,1000,.45],[.12,.06,3600,1200,.35]],resonance:[[.01,.2,620,980,.28],[.05,.18,930,1400,.18]]},
 discharge:{wash:[[0,.5,4200,500,.75],[.1,.35,2600,400,.5]],resonance:[[0,.55,120,60,.85],[.02,.4,360,720,.35]],bubbles:[[.2,.06,900,1900,.25]]},
 eruption:{resonance:[[0,1.4,62,30,.9],[.1,1.1,95,48,.55]],wash:[[0,1.2,420,90,.7],[.3,.9,900,200,.4]],voice:[[.2,.8,70,42,.3]]},
 anglerWind:{voice:[[0,.9,190,330,.45]],resonance:[[.3,.5,92,150,.3]],wash:[[.2,.6,400,1300,.4]]},
 anglerStrike:{wash:[[0,.3,1300,260,.8]],resonance:[[0,.3,150,50,.9],[.03,.2,310,120,.4]]},
 darkPulse:{resonance:[[0,1.1,70,34,.7]],wash:[[0,1.0,320,70,.5]],voice:[[.1,.8,110,60,.25]]},
 eelWind:{wash:[[0,.9,800,3400,.5]],resonance:[[.1,.8,180,520,.3]],bubbles:[[.5,.05,1300,2200,.22]]},
 eelStrike:{wash:[[0,.28,2400,500,.78]],resonance:[[0,.22,200,76,.6]]},
 eelZap:{wash:[[0,.5,4800,700,.8],[.08,.4,3300,500,.55]],resonance:[[0,.45,140,64,.8],[.03,.3,520,980,.35]]}
};
const foleyBuffers=new Map();
function makeFoley(name,variant){
 const rate=24000,design=foley[name];
 const duration=Math.max(...Object.values(design).flat().map(([start,length])=>start+length));
 const buffer=audio.createBuffer(1,Math.ceil(rate*duration),rate),data=buffer.getChannelData(0);
 let seed=(name.length*2737+variant*71341)>>>0;
 const ratio=[.94,1,1.065][variant];
 for(const [texture,layers] of Object.entries(design))for(const [start,length,from,to,level] of layers){
  let phase=0,slow=0,fast=0;
  const offset=Math.round(start*rate),samples=Math.min(data.length-offset,Math.ceil(length*rate));
  for(let i=0;i<samples;i++){
   const age=i/rate,t=age/length,hz=ratio*from*(to/from)**t;
   phase+=TAU*hz/rate;
   let signal,envelope;
   if(texture==='wash'||texture==='jet'||texture==='swish'){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const white=seed/2147483648-1;
    fast+=(white-fast)*Math.min(.94,TAU*hz/rate);
    slow+=(white-slow)*Math.min(.44,TAU*hz*.27/rate);
    if(texture==='jet'){
     const turbulence=.76+.13*Math.sin(TAU*age*29)+.11*Math.sin(TAU*age*47);
     signal=((fast-slow)*1.88+slow*.32)*turbulence;
     envelope=Math.min(1,age/.024)*Math.min(1,(1-t)*3.3)**.86;
    }else if(texture==='swish'){
     // Narrow noise band with a swelling envelope: reads as air or water rushing past.
     signal=(fast-slow)*2.6;envelope=Math.min(1,age/.008)*Math.sin(Math.PI*t**.65)**1.3;
    }else{
     signal=(fast-slow)*2.1;envelope=Math.min(1,age/.013)*(1-t)**1.5;
    }
   }else if(texture==='resonance'){
    signal=Math.sin(phase)+.26*Math.sin(phase*1.63)+.14*Math.sin(phase*2.39);
    envelope=Math.min(1,age/.004)*Math.exp(-5.3*t)*(1-t);
   }else if(texture==='bubbles'){
    signal=Math.sin(phase)+.27*Math.sin(phase*2);
    envelope=Math.min(1,age/.005)*Math.exp(-4.2*t)*(1-t);
   }else{
    const voice=phase+.21*Math.sin(TAU*age*21);
    signal=Math.sin(voice)+.27*Math.sin(2*voice)+.11*Math.sin(3*voice);
    envelope=Math.sin(Math.PI*t)**1.25;
   }
   data[offset+i]+=signal*envelope*level;
  }
 }
 for(let i=0;i<data.length;i++)data[i]=Math.tanh(data[i]*.88);
 return buffer;
}
function playFoley(name,at,level,range=29,obstructed=false,rate=1){
 if(!ambience||audio.state!=='running'||muted||mode!=='play')return;
 // The sfx engine (sfx.js) plays registered sounds, and old designs below, with HRTF, occlusion, reverb and voice limiting.
 if(typeof sfxPlayFoley==='function'&&sfxPlayFoley(name,at,level,range,obstructed,rate))return;
 if(!foley[name])return;   // new engine-only sounds have no legacy design to fall back to
 const dist=Math.hypot(at.x-p.x,at.y-p.y,at.z-p.z);
 if(dist>range)return;
 const variant=Math.floor(Math.random()*3),key=name+'/'+variant;
 if(!foleyBuffers.has(key))foleyBuffers.set(key,makeFoley(name,variant));
 const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),pan=audio.createStereoPanner(),gain=audio.createGain();
 source.buffer=foleyBuffers.get(key);if(rate!==1&&source.playbackRate)source.playbackRate.value=rate;filter.type='lowpass';filter.frequency.value=(obstructed?1550:4800)/(1+dist*.065);
 pan.pan.value=Math.max(-.9,Math.min(.9,((at.x-p.x)*Math.cos(viewYaw)-(at.z-p.z)*Math.sin(viewYaw))/Math.max(3,dist)));
 gain.gain.value=level*(obstructed?.8:1)/(1+dist*.10);
 source.connect(filter);filter.connect(pan);pan.connect(gain);gain.connect(ambience.gate);
 source.onended=()=>{source.disconnect();filter.disconnect();pan.disconnect();gain.disconnect();};
 source.start();
}
let dashSoundUntil=0,nextVentSound=0;
function dashSound(boosting){
 dashSoundUntil=time+(boosting?.46:.32);
 // The R dash is an action sound, not swim foley: it is not scaled down by solaMovementGain (that made it inaudible).
 playFoley(boosting?'surge':'dodge',p,boosting?.8:.95*solaMovementGain);
}
function suitSound(rig,charged){
 const heavy={frost:'freeze',thermal:'emberBurst',lumen:'flash',volt:'discharge'}[rig]||'tideHeavy';
 playFoley(charged?heavy:rig,p,rig==='tide'&&!charged?.28:rig==='suitChange'||rig==='heal'?.4:.34);
}
function enemySound(enemy,striking){
 if(typeof enemySfx==='function'&&enemySfx(enemy,striking?'strike':'wind'))return;
 const rate=enemy.role?1.18-.078*(enemy.role.id%6):1;
 playFoley(enemy.kind+(striking?'Strike':'Wind'),enemy,striking?.25:.22,29,false,rate);
}

function updateSoundscape(){
 const t=audio.currentTime;
 updateMaster(t);
 const surface=Math.max(0,Math.min(1,(p.y-76)/24));
 let pump=null,distance=44;
 for(const city of nearbyCities){
  const d=Math.hypot(p.x-city.x,p.z-city.z);
  if(d<distance){distance=d;pump={x:city.x,y:city.y+4,z:city.z};}
 }
 if(offshore(p.x,p.z)===0&&Math.abs(p.x)<28&&p.z>=-7&&p.z<=500){
  const dz=Math.round(p.z/18)*18;
  pump={x:p.x<0?-14:14,y:3,z:dz};
 }
 if(pump)distance=Math.hypot(p.x-pump.x,p.y-pump.y,p.z-pump.z);
 const city=pump?Math.max(0,1-distance/48)*(1-surface):0;
 const deep=Math.max(0,Math.min(1,(12-p.y)/45))*(1-city);
 ambience.beds.surface.setTargetAtTime(surface*(.18+.09*Math.sin(time*.85)),t,.42);
 ambience.beds.city.setTargetAtTime(city*.20,t,.48);
 ambience.beds.deep.setTargetAtTime(deep*.31,t,.7);
 if(ambience.sector&&time>=ambience.nextSector){ambience.nextSector=time+.3;sectorSoundscape(t,surface)}
 if(time<ambience.nextZone)return;
 ambience.nextZone=time+4+Math.random()*5;
 if(surface>.34)playFoley('surfaceWash',{x:p.x+5*Math.sin(time),y:seaLevel,z:p.z+5*Math.cos(time)},.26*surface,36);
 else if(city>.25)playFoley('cityPump',pump,.27*city,46);
 else if(deep>.36)playFoley('deepRumble',p,.17*deep);
}
// Crossfade the sector beds by position weight, fading them out toward the surface, and
// sprinkle sector one-shots (a few seconds apart) from just off Sola.
const sectorShots=[null,'pumpClank','hullTick','cableCrackle','freightCreak','vaultToll'];
function sectorSoundscape(t,surface){
 const w=sectorWeights(p.x,p.z),under=cam.y<seaLevel?1-surface:0;
 for(let i=1;i<ambience.sector.length;i++)ambience.sector[i].setTargetAtTime(w[i]*under*sectorBedDesign[i].level*(i===5?.6+.4*Math.min(1,(seaLevel-p.y)/60):1),t,.9);
 if(time<ambience.nextSectorVoice||under<.5)return;
 let best=1;for(let i=2;i<w.length;i++)if(w[i]>w[best])best=i;
 ambience.nextSectorVoice=time+(best===5?14:6)+Math.random()*(best===5?12:8);
 if(w[best]<.45)return;
 const a=Math.random()*TAU,r=8+Math.random()*10;
 playFoley(sectorShots[best],{x:p.x+Math.cos(a)*r,y:p.y+(Math.random()-.5)*6,z:p.z+Math.sin(a)*r},best===5?.5:.32,40);
}
function warnOfNearbyEnemy(){
 if(mode!=='play'||time<ambience.nextThreat)return;
 ambience.nextThreat=time+.36;
 let warning=null,distance=46;
 for(const enemy of enemies){
  if(!enemy.hp||enemy.wind>0||enemy.lunge>0||!(foley[enemy.kind+'Wind']||typeof enemyCanWarn==='function'&&enemyCanWarn(enemy)))continue;
  const d=Math.hypot(enemy.x-p.x,enemy.y-p.y,enemy.z-p.z);
  if(d<distance&&d>5&&(ambience.heard.get(enemy)??0)<=time){warning=enemy;distance=d;}
 }
 if(!warning)return;
 ambience.nextThreat=time+1.8;
 ambience.heard.set(warning,time+5.5);
 const blockedSound=concealed(warning)||!clearWater(p,warning,distance);
 if(typeof enemyWarn==='function'&&enemyWarn(warning,blockedSound,distance))return;
 playFoley(warning.kind+'Wind',warning,.32,46,blockedSound);
}
// The title screen can unlock audio before play starts, which creates the foley gate closed. While playing it must be open.
function syncGate(){
 if(ambience&&!muted&&mode==='play'&&!(typeof loadGate!=='undefined'&&loadGate&&loadGate.holding)&&ambience.gate.gain.value<.99)ambience.gate.gain.setTargetAtTime(1,audio.currentTime,.12);
}
function oceanVoices(){
 if(!ambience||audio.state!=='running'||muted)return;
 syncGate();
 if(typeof sfxTick==='function')sfxTick();
 if(typeof updateWorldSound==='function')updateWorldSound();
 if(time>=ambience.nextMix){
  ambience.nextMix=time+.09;
  updateSoundscape();warnOfNearbyEnemy();
  const t=audio.currentTime,speed=time<dashSoundUntil?0:Math.min(1,swimSpeed/9);
  ambience.wash.gain.setTargetAtTime(.055+speed*.54*solaMovementGain,t,.10);
  ambience.flow.frequency.setTargetAtTime(240+speed*690,t,.18);
 }
 callFromSola();
 if(time<ambience.nextVoice)return;
 ambience.nextVoice=time+1.6+Math.random()*1.7;
 const nearby=[];
 function hear(at,kind){if(near(at,23))nearby.push({at,kind});}
 for(const a of npcSites)hear(a,a.kind);
 for(const t of tideWitches)hear(t,'turtle');
 hear(dolphin,'dolphin');hear(buddy,'buddy');
 for(const c of oceanChunks.values())if(c.school)hear(specimenPosition(c),'school');
 if(escort)hear(escort,'diver');
 localCitySites((city,a)=>{if(a.role==='keeper'||a.role==='medic')hear(a,'diver');});
 if(!nearby.length)return;
 const {at,kind}=nearby[ambience.turn++%nearby.length];
 const sounds={dolphin:[1260,1910,.23,.053,true],orca:[230,375,.54,.06,true],monsterfish:[105,49,.73,.11],diver:[630,1250,.40,.16],octopus:[420,160,.28,.18],turtle:[245,145,.54,.12],shrimp:[1450,620,.045,.36],crab:[860,400,.07,.29],piranha:[880,340,.13,.28],school:[680,245,.32,.23],shark:[310,100,.46,.21],barracuda:[520,180,.20,.25],buddy:[740,880,.095,.019,true]};
 waterSound(at,...(sounds[kind]??sounds.school));
}
function ambientCreak(){
 if(!audio||audio.state!=='running'||muted||mode!=='play')return;
 const t=audio.currentTime,osc=audio.createOscillator(),filter=audio.createBiquadFilter(),gain=audio.createGain();
 const pan=audio.createStereoPanner();
 osc.type='sawtooth';osc.frequency.setValueAtTime(54+Math.random()*31,t);
 osc.frequency.exponentialRampToValueAtTime(41+Math.random()*20,t+1.6);
 filter.type='lowpass';filter.frequency.value=280;
 pan.pan.value=Math.random()*1.5-.75;
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.018,t+.35);
 gain.gain.exponentialRampToValueAtTime(.0001,t+2);
 osc.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(bus());osc.start(t);osc.stop(t+2.03);
}
function tone(hz,end,seconds,volume=.075){
 if(!audio||audio.state!=='running'||muted)return;
 const osc=audio.createOscillator(), gain=audio.createGain(), start=audio.currentTime;
 osc.type='triangle';osc.frequency.setValueAtTime(hz,start);osc.frequency.exponentialRampToValueAtTime(end,start+seconds);
 gain.gain.setValueAtTime(volume,start);gain.gain.exponentialRampToValueAtTime(.001,start+seconds);
 osc.connect(gain);gain.connect(bus());osc.start();osc.stop(start+seconds);
}
