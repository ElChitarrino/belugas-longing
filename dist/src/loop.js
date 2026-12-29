'use strict';
function resize(){
 // WebGL profiles: [max scale, pixel budget, wanted scale]. Balanced renders at
 // the display's native density (Retina 2x) within a 4.2 MP budget; High adds
 // supersampling (at least 1.5x, so 1x displays are anti-aliased too) within
 // 7.5 MP; Performance stays near 1x. The adaptive scaler lowers renderScale
 // whenever frames run long, so a slow GPU degrades gracefully.
 const dpr=Math.max(1,devicePixelRatio||1);
 const profiles=renderer?{fast:[1,1100000,1],balanced:[2,4200000,dpr],sharp:[2.25,7500000,Math.max(dpr,1.5)]}:
  {fast:[.75,230400],balanced:[1,518400],sharp:[1,921600]};
 const profile=profiles[preferences.quality];
 const wanted=renderer?profile[2]:dpr;
 const scale=renderScale*Math.min(profile[0],wanted,Math.sqrt(profile[1]/Math.max(1,canvas.clientWidth*canvas.clientHeight)));
 const w=Math.max(1,Math.round(canvas.clientWidth*scale)),h=Math.max(1,Math.round(canvas.clientHeight*scale));
 if(w===width&&h===height&&canvas.width===w&&canvas.height===h&&geometry.width===w&&geometry.height===h)return;
 width=canvas.width=w;
 height=canvas.height=h;
 geometry.width=optics.width=width;geometry.height=optics.height=height;
 focal=Math.min(height*.75,width*1.05);
}
window.addEventListener('resize',resize);
let statSeconds=0,statFrames=0,frameMs=[],statHistory=[],cpuRenderMs=0;
function clearFrameHistory(){statSeconds=statFrames=0;frameMs.length=statHistory.length=0}
function frame(now){
 const elapsed=last?(now-last)/1000:0;last=now;
 readPad(now,elapsed);mouseTick();
 if(mode!=='play'||document.hidden||byId('guideBook').open||byId('journal').open||byId('pack').open){last=0;clearFrameHistory();requestAnimationFrame(frame);return;}
 // Loading gate (renderer.js): draw frames so the shaders and textures warm up, but keep the simulation and the clock still.
 if(typeof loadGate!=='undefined'&&loadGate&&loadGate.holding){loadGate.tick();render();last=0;requestAnimationFrame(frame);return;}
 feelTick(elapsed);
 const dt=Math.min(.24,elapsed)*(feel.stop>0?.08:1);
 adaptQuality(elapsed);
 const meter=byId('fpsMeter');
 if(meter.hidden===!!preferences.showFps)meter.hidden=!preferences.showFps;
 if(!preferences.showFps&&(statHistory.length||statFrames))clearFrameHistory();
 if(preferences.showFps&&elapsed>0){
  statSeconds+=elapsed;statFrames++;frameMs.push(elapsed*1000);
  if(statSeconds>=.8){
   meter.textContent=Math.round(statFrames/statSeconds)+' FPS · '+(renderer?'Abyss III · WebGL 2':'Software 3D')+' · '+width+' × '+height;
   statHistory.push(frameMs.slice());
   if(statHistory.length>6)statHistory.shift();
   const recent=statHistory.flat().sort((a,b)=>a-b);
   const p95=recent[Math.ceil(.95*recent.length)-1],p99=recent[Math.ceil(.99*recent.length)-1];
   meter.textContent+=' · p95 '+p95.toFixed(1)+' · p99 '+p99.toFixed(1)+' ms';
   meter.style.color=p99>34.5?'#ffcd89':'';
   if(economy||renderScale<1)meter.textContent+=' · '+Math.round(renderScale*100)+'%';
   meter.textContent+=solaAssets?' · GLB '+((!renderer||economy||preferences.quality==='fast'?solaAssets.low:solaAssets.high).indices.length/3000).toFixed(1)+'k':' · Built-in Sola';
   meter.title='v107 · '+recent.filter(n=>n>1000/30).length+' / '+recent.length+' frames > 33.3 ms';
   if(renderer){
    meter.title+=' · CPU render '+cpuRenderMs.toFixed(1)+' ms · submission '+renderer.stats.submitMs.toFixed(1)+' ms';
    meter.title+=renderer.stats.gpuMs===null?' · GPU timer unavailable':' · GPU '+renderer.stats.gpuMs.toFixed(1)+' ms';
    meter.title+=' · '+(renderer.stats.refraction?'Refraction active':'Refraction off')+' · '+Math.round(renderer.stats.frameBytes/1024)+' KiB dynamic geometry · '+Math.round((renderer.stats.modelBytes+renderer.stats.terrainBytes)/1024)+' KiB resident geometry';
   }
   frameMs.length=0;statSeconds=statFrames=0;
  }
 }
 time+=dt;
 {
  const steps=Math.max(1,Math.ceil(dt*60));
  for(let i=0;i<steps&&mode==='play'&&!book.open;i++)update(dt/steps);
 }
 if(mode!=='play'){requestAnimationFrame(frame);return;}
 updateZone();updateInstruments();{const next=byId('nextTarget');if(next)next.hidden=!lock;}coachTick();abilityTick();
 const measure=preferences.showFps,renderStart=measure?performance.now():0;
 render();if(trialRun)sampleTrial(elapsed);
 if(measure)cpuRenderMs=cpuRenderMs*.8+(performance.now()-renderStart)*.2;
 chartVisit();if(surveyVisible)drawSurvey();
 requestAnimationFrame(frame);
}
