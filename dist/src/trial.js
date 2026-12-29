'use strict';
// Local-only frame sampler. Never moves the swimmer or alters campaign data.
let trialRun=null,trialReport='';
function beginTrial(){
 if(trialRun){trialRun=null;announce('Frame test cancelled');return}
 trialRun={seconds:0,ms:[],peak:0,draws:0,triangles:0,changes:0,scale:renderScale,profile:preferences.quality,backend:renderer?'WebGL 2':'Software 3D'};
 announce('90 s frame test · Swim normally · F8 cancels',4);
}
function reportTrial(r){
 const t=r.ms.sort((a,b)=>a-b),n=t.length;
 const pct=q=>t[Math.ceil(q*n)-1].toFixed(1);
 const tail=t.slice(-Math.ceil(n*.01));
 const low=1000*tail.length/tail.reduce((s,v)=>s+v,0);
 return r.backend+' · '+r.profile+' · '+width+' × '+height+' · '+(n/r.seconds).toFixed(1)+' FPS · 1% low '+low.toFixed(1)+' FPS · p95 '+pct(.95)+' / p99 '+pct(.99)+' ms · '+r.changes+' scale changes'+(r.backend==='WebGL 2'?' · scene average '+Math.round(r.draws/n)+' draws / '+Math.round(r.triangles/n)+' triangles · '+(r.peak/1048576).toFixed(1)+' MiB peak mesh buffers':'');
}
function sampleTrial(elapsed){
 const r=trialRun;
 if(!r||elapsed<=0)return;
 if(preferences.quality!==r.profile||r.backend!==(renderer?'WebGL 2':'Software 3D')){trialRun=null;announce('Renderer changed · restart frame test');return}
 r.seconds+=elapsed;r.ms.push(elapsed*1000);
 if(r.scale!==renderScale){r.changes++;r.scale=renderScale}
 if(renderer){
  const stats=renderer.stats;
  r.peak=Math.max(r.peak,stats.modelBytes+stats.terrainBytes);
  r.draws+=stats.sceneDraws;r.triangles+=stats.sceneTriangles;
 }
 if(r.seconds>=90){
  trialReport=reportTrial(r);trialRun=null;announce('Frame test ready · N for results',6);
 }
}
