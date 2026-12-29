// Run in DevTools on a disposable LOCAL copy. Adaptive quality stays active.
// Calls existing game actions and resets the test world every 15 seconds.
(async (duration=90)=>{
 worldSeed=1234;generateDistrict();reset();overlay('play');
 preferences.quality='balanced';renderScale=1;resize();
 preferences.showFps=true;
 let minScale=1,minWidth=1920,minHeight=1080,reduced=0;
 width=1920;height=1080;focal=810;
 for(const el of [canvas,geometry,optics]){el.width=width;el.height=height}
 const gl=geometry.getContext('webgl2');
 const frames=[],stages=[[],[],[]],checks=[];
 let start=0,last=0,previous=-1;
 function metrics(arr){
  const a=arr.slice().sort((x,y)=>x-y),sum=a.reduce((s,n)=>s+n,0);
  return [a.length,+(1000*a.length/sum).toFixed(1),+a[Math.floor(a.length*.5)].toFixed(1),+a[Math.floor(a.length*.99)].toFixed(1),a.filter(n=>n>1000/30).length,+a.at(-1).toFixed(2)]
 }
 return await new Promise(resolve=>{function tick(t){
  if(!start)start=t;
  minScale=Math.min(renderScale,minScale);minWidth=Math.min(minWidth,width);minHeight=Math.min(minHeight,height);
  if(economy)reduced++;
  const seconds=(t-start)/1000,phase=seconds%15,stage=Math.floor(phase/5);
  if(last){frames.push(t-last);stages[stage].push(t-last)}
  last=t;
  if(stage!==previous){
   if(previous!==-1)checks.push([mode,Math.round(p.y),Math.round(p.z),gl.getError()]);
   previous=stage;keys.clear();
   if(stage===0){reset();overlay('play');time=dayLength*.32;keys.add('KeyW')}
   if(stage===1){p.y=76;p.z=4;keys.add('Space');keys.add('KeyW')}
   if(stage===2){keys.add('KeyC');keys.add('KeyD')}
  }
  if(seconds<duration)requestAnimationFrame(tick);
  else{keys.clear();window.report={minScale,minWidth,minHeight,reduced,columns:['frames','fps','medianMs','p99Ms','overBudget','maxMs'],size:[width,height],all:metrics(frames),stages:stages.map(metrics),checks};resolve(window.report)}
 }requestAnimationFrame(tick)})
})(90).then(console.table)
