// Deterministic game-logic smoke tests. Run with node tests/game.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
const pauseActions=read('index.html').match(/<div class="actions">(.*?)<\/div>/s)[1];
assert(pauseActions.indexOf('id="options"')>=0 && pauseActions.indexOf('id="options"')<pauseActions.indexOf('id="home"'),'Settings precedes Back to Title Menu');
const game=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>read(m[1])).join('\n');
const nop=()=>{},ctxStub=new Proxy({measureText:()=>({width:30}),createLinearGradient:()=>({addColorStop:nop}),createRadialGradient:()=>({addColorStop:nop})},{get:(a,b)=>a[b]||nop});
let nodes={},saved={};
const mock=()=>({clientWidth:1300,clientHeight:900,classList:{add:nop,remove:nop,toggle:nop},getContext:()=>ctxStub,setAttribute:nop,getAttribute:nop,addEventListener:nop,style:{},dataset:{},firstElementChild:{style:{}},append:nop,querySelector:()=>mock(),querySelectorAll:()=>[],focus:nop,blur:nop,close(){this.open=false},showModal(){this.open=true}});
global.Path2D=function(){return ctxStub};global.document={getElementById:id=>nodes[id]??=mock(),body:mock(),querySelectorAll:()=>[],createElement:mock};global.window=global;global.location={search:''};global.addEventListener=nop;global.devicePixelRatio=1;global.localStorage={getItem:k=>saved[k],setItem:(k,v)=>saved[k]=v};
eval(game+`
for(const [name,model] of Object.entries(abyssModels).filter(([name])=>name!=='fallback')){
 assert.equal(model.vertices.length%12,0,name);
 assert.equal(model.indices.length%3,0,name);
 assert(model.vertices.every(Number.isFinite),name);
 assert(model.indices.every(index=>index<model.vertices.length/12),name);
}
assert(abyssModels.sola.indices.length>abyssModels.fallback.sola.indices.length);
for(let index=0;index<6;index++){
 assert.deepEqual(abyssLandmarkPose(122,index),abyssLandmarkPose(122,index));
 assert(Math.abs(abyssLandmarkPose(122,index).turn)<.1);
}
assert.notDeepEqual(abyssLandmarkPose(122,0),abyssLandmarkPose(178,0));
{
 // Compare the fast box test with all eight corners in shader clip space.
 const savedView=[width,height,focal,yawSin,yawCos,pitchSin,pitchCos];
 const faces=[{a:[1,2,3],b:[0,-4,7],c:[2,0,1]},{vertices:[[-3,5,0],[4,2,6],[1,1,1]]}];
 assert.deepEqual(terrainBounds(faces),[-3,-4,0,4,5,7]);
 assert.equal(terrainBounds(faces),terrainBounds(faces));
 let rejected=0,visibleCount=0;
 for(const aspect of [.6,1,16/9,2.4])for(let n=0;n<12;n++){
  width=600*aspect;height=600;focal=500;
  yawSin=Math.sin(n*.53);yawCos=Math.cos(n*.53);
  pitchSin=Math.sin(n*.2-1);pitchCos=Math.cos(n*.2-1);
  updateTerrainFrustum();
  for(let j=0;j<90;j++){
   const x=cam.x+50*Math.cos(j*2.7),y=cam.y+j%37-20,z=cam.z+50*Math.sin(j*3.1);
   const box=[x,y,z,x+16,y+6,z+16],best=Array(5).fill(-Infinity);
   for(const a of [x,x+16])for(const b of [y,y+6])for(const c of [z,z+16]){
    const [u,v,w]=toView(a,b,c),cx=u*2*focal/width,cy=v*2*focal/height+w*.02;
    [w-.24,w+cx,w-cx,w+cy,w-cy].forEach((d,k)=>best[k]=Math.max(best[k],d));
   }
   const visible=terrainVisible(box);
   if(best.every(d=>d>=0)){assert(visible);visibleCount++}
   if(best.some(d=>d<-.2)){assert(!visible);rejected++}
  }
 }
 assert(rejected>1000&&visibleCount>100);
 [width,height,focal,yawSin,yawCos,pitchSin,pitchCos]=savedView;
}
// For each skipped prefix, all its vertices at both swell extrema must
// lie beyond one common clip plane. This also covers triangles spanning
// the view with no vertex inside it.
{
 const savedView=[width,height,focal,yawSin,yawCos,pitchSin,pitchCos];
 for(const sea of [abyssModels.water,abyssModels.waterFast]){
  assert.equal(sea.outerRadii.length*sea.stripIndices,sea.indices.length);
  let partial=0;
  for(const pitch of [-1.1,-.34,0,.34,1.1])for(const level of [-6,-.5,0,.5,20,98]){
   width=960;height=540;focal=460;
   yawSin=Math.sin(level);yawCos=Math.cos(level);
   pitchSin=Math.sin(pitch);pitchCos=Math.cos(pitch);
   updateTerrainFrustum();
   const first=firstOceanIndex(sea,level);
   assert.equal(first%sea.stripIndices,0);
   assert(first>=0&&first<=sea.indices.length);
   if(level===0&&pitch===0)assert(first>0,'Near plane clips the innermost rings');
   if(first===0)continue;
   if(first<sea.indices.length)partial++;
   let outside=31;
   const cols=sea.stripIndices/6,rows=first/sea.stripIndices;
   for(let i=0;i<(rows+1)*(cols+1);i++){
    const x=sea.vertices[i*12],z=sea.vertices[i*12+2];
    for(const dy of [-.78,.78]){
     const [u,v,w]=toView(cam.x+x,cam.y+level+dy,cam.z+z);
     const cx=u*2*focal/width,cy=v*2*focal/height+w*.02;
     outside&=(w<.24?1:0)|(cx< -w?2:0)|(cx>w?4:0)|(cy< -w?8:0)|(cy>w?16:0);
    }
   }
   assert(outside,'Skipped ocean rings must be fully clipped');
  }
  assert(partial>0);
 }
 [width,height,focal,yawSin,yawCos,pitchSin,pitchCos]=savedView;
}
for(const mesh of ['facade','facadeLow']){
 const points=abyssModels[mesh].vertices,box=new Float64Array(6);
 facadeWorldBox(box,instanceBounds(mesh),[12,0,-13,4,7,8],0);
 for(let i=0;i<points.length;i+=12){
  for(let axis=0;axis<3;axis++){
   const pos=[12,0,-13][axis]+points[i+axis]*[4,7,8][axis];
   assert(pos>=box[axis]&&pos<=box[axis+3],mesh);
  }
 }
}
// Bound the animated vertices even as an instance fades to nearly zero.
for(const mesh of ['reef','fan','kelp','kelpLow']){
 const bounds=instanceBounds(mesh),points=abyssModels[mesh].vertices,box=new Float64Array(6);
 for(const scale of [.03,.8,1.8]){
  const c=Math.cos(scale*4)*scale,s=Math.sin(scale*4)*scale;
  plantWorldBox(box,bounds,[0,0,0,0,c,s,scale],0);
  for(let i=0;i<points.length;i+=12){
   const x=points[i],y=points[i+1],z=points[i+2];
   const dx=Math.abs(c*x-s*z)+y*y*(mesh==='fan'?.028:.11);
   const dz=Math.abs(s*x+c*z)+y*y*(mesh==='fan'?.044:.11*.67);
   assert(dx<=box[3]+1e-6&&dz<=box[5]+1e-6&&y*scale>=box[1]&&y*scale<=box[4],mesh);
  }
 }
}
shieldTuning.base=0; // these suites count hearts: the shield has its own suite (shield.cjs)
generateDistrict();reset();resize();overlay('play');
// Combat HUD in an isolated encounter, including both rendering paths.
{
 const oldCtx=ctx, oldEnemies=enemies, rects=[], notices=[];
 const motion=preferences.motion,language=preferences.language;
 ctx={save:nop,restore:nop,strokeText:nop,
  fillRect(...args){rects.push([this.fillStyle,...args]);},
  fillText(text,x,y){notices.push([text,this.globalAlpha,y]);}};
 preferences.motion=false;preferences.language='en';
 const e={...enemies[0],x:p.x,y:p.y,z:p.z+3,hp:2,maxHp:4,preHitHp:3,flash:.12};
 enemies=[e];
 drawEnemyBars();
 assert.equal(rects.length,3,'Frame, trailing damage and current HP');
 assert.equal(rects[2][3],(rects[0][3]-2)/2);
 assert(rects[1][3]>rects[2][3]);
 rects.length=0;preferences.motion=true;drawEnemyBars();assert.equal(rects.length,2);
 rects.length=0;e.hp=0;drawEnemyBars();assert.equal(rects.length,0);
 e.hp=1;e.z=p.z+24;drawEnemyBars();assert.equal(rects.length,0);
 e.z=p.z+3;e.inkUsed=true;inkClouds.push({owner:e,age:.4,revealedUntil:0,x:e.x,y:e.y,z:e.z});
 drawEnemyBars();assert.equal(rects.length,0);inkClouds.pop();
 e.inkUsed=false;lock=e;drawEnemyBars();assert.equal(rects.length,2);
 lock=null;enemies=oldEnemies;
 gainXP(7);drawXP();assert.equal(notices.at(-1)[0],'+7 XP');
 const origin=notices.at(-1)[2];
 ageNotices(1.675);drawXP();
 assert(Math.abs(notices.at(-1)[1]-.5)<.001);assert.equal(notices.at(-1)[2],origin);
 preferences.language='de';gainXP(5);ageNotices(.325);
 assert.equal(xpNotices.length,1);drawXP();assert.equal(notices.at(-1)[0],'+5 EP');
 ageNotices(1.675);assert.equal(xpNotices.length,0);
 xp=levelThresholds.at(-1)-2;gainXP(7);gainXP(7);
 assert.deepEqual(xpNotices,[{amount:2,age:0}]);
 for(let i=0;i<120;i++)ageNotices(1/60);
 assert.equal(xpNotices.length,0);
 preferences.motion=false;
 for(const [kind,tactics] of Object.entries(predatorTactics)){
  const pose=attackPose({kind,wind:tactics.wind/2,flash:0,lunge:0});
  assert.equal(pose.prep,1);assert.equal(pose.thrust,0);
  assert(attackPose({kind,wind:0,lunge:.16,flash:.18}).flinch>0);
 }
 const idle=bodyPose().stroke;chargeAge=chargeSeconds;
 assert(bodyPose().stroke<idle-.3);
 preferences.motion=motion;preferences.language=language;ctx=oldCtx;
 reset();overlay('play');assert.equal(xpNotices.length,0);
}
{
 const initial=worldSeed;
 for(const seed of [1,42,7241,2123456789]){
  worldSeed=seed;generateDistrict();reset();
  const gate=abyssLandmarkPose(seed,0);
  assert(!blocked(0,gate.z,.52,1.5),'clear passage under exchange');
  for(const s of [-1,1])assert(blocked(s*6.66,gate.z,.52,5),'exchange tower collision');
  assert(!blocked(4.7,12,.52,2.1),'original record remains accessible');
  assert(!blocked(-6.66,17,.52,2.15),'bell log remains accessible');
 }
 worldSeed=initial;generateDistrict();reset();overlay('play');
 const elite=enemies.find(eliteLead);
 assert(elite&&elite.maxHp===4);
 elite.followUp=true;elite.wind=.4;
 assert(windDuration(elite)<predatorTactics.barracuda.wind);
 hit(elite,1,0,1);assert(!elite.followUp&&elite.cool>1);
 // Legacy guard fixtures must not inherit the tutorial octopus role.
 const base={...enemies[0],role:null},diver={...base,x:0,y:1.55,z:5,kind:'diver',hp:6,maxHp:6},ally={...base,x:1,y:1.55,z:5,kind:'shark',hp:6,maxHp:6};
 enemies=[diver,ally];
 advanceGuard(diver,.016,4);assert(underGuard(ally));
 hit(ally,1,0,1);assert.equal(ally.hp,6);
 assert(saveCampaign(true),'a guard link must not break saving');
 pingOcean();advanceEcho(.22);assert(!underGuard(ally)&&ally.openTime>0);
 hit(ally,1,0,1);assert(ally.hp<5);
 diver.guardRest=0;enemies=[diver];
 advanceGuard(diver,.016,4);assert(underGuard(diver));
 hit(diver,3,0,1);assert(!underGuard(diver)&&diver.hp<3);
 const school=Array.from({length:3},(_,i)=>({...base,kind:'piranha',x:i,z:4,y:1.55}));
 enemies=school;warnPack(school[0],3,.016);assert(school[1].alert>0);
 school[0].wind=.4;assert(!reserveStrike(school[1]));
 school[1].kind='shark';assert(reserveStrike(school[1]));
 school[1].wind=.45;school[2].kind='diver';assert(!reserveStrike(school[2]));
 const z=p.z;dodge=.3;assert(strikePlayer(school[0],1));assert.equal(p.z,z);
 dodge=0;hurt=0;strikePlayer(school[0],1);assert(p.z<z);
 for(const c of chapters){
  reset();chapter=c.index;const boss=bossFor(c);Object.assign(p,{x:0,y:2,z:c.bossZ-2});
  advanceSurge(3);assert.equal(surge,null);
  boss.hp=boss.maxHp/2;
  for(let i=0;i<165;i++)advanceSurge(1/60);
  assert(surge&&surge.age<1.55);const hp=health;
  p.y=surge.y+6;for(let i=0;i<92;i++)advanceSurge(1/60);
  assert.equal(health,hp,'rising above a marked leak avoids damage');
  p.y=2;for(let i=0;i<20;i++)advanceSurge(1/60);
  assert.equal(health,hp-1,'single surge hit');
  boss.hp=0;advanceSurge(.01);assert(!surge);
 }
 reset();overlay('play');
 console.log('Passed seeded exchange collision, shields, echo, group limits, dodge and five arena encounters');
}
// Compare the retaining walls with the actual adjacent mesh, including
// the sloping bank and the cell boundary at z=32 in the east channel.
{
 const floorAt=(x,z)=>buildFloorTile({x,z,height:seabed(x+1,z+1)}).faces;
 let seams=0,slopes=0;
 for(const channel of channels){
  for(let x=channel.x-channel.w/2;x<channel.x+channel.w/2;x+=2){
   for(let z=channel.z-channel.d/2;z<channel.z+channel.d/2;z+=2){
    const faces=floorAt(x,z),walls=faces.slice(1);
    assert.equal(bottomAt(x+1,z+1),channel.bottom);
    let edges=0;
    for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]]){
     if(within(x+dx+1,z+dz+1,channel))continue;
     const shared=([u,y,v])=>dx?u===x+1+dx/2:v===z+1+dz/2;
     const top=floorAt(x+dx,z+dz)[0][0].filter(shared);
     const bottom=faces[0][0].filter(shared);
     const matches=walls.filter(([points])=>points.every(shared));
     assert.equal(matches.length,1,'Missing or duplicate bank at '+x+','+z);
     assert.deepEqual(matches[0][0].slice().sort(),top.concat(bottom).sort());
     if(top[0][1]!==top[1][1])slopes++;
     edges++;seams++;
    }
    assert.equal(walls.length,edges);
   }
  }
 }
 assert.equal(seams,66);
 assert(slopes>0);
 // Test arbitrary bank/flat junctions, not just the authored channels.
 let joins=0;
 for(let z=-20;z<80;z+=2)for(let x=-38;x<38;x+=2){
  const first=floorAt(x,z);
  for(const [dx,dz] of [[2,0],[0,2]]){
   const other=floorAt(x+dx,z+dz);
   const shared=([u,y,v])=>dx?u===x+2:v===z+2;
   const a=first[0][0].filter(shared),b=other[0][0].filter(shared);
   if(a.every(v=>b.some(w=>v[0]===w[0]&&v[2]===w[2]&&Math.abs(v[1]-w[1])<.000005)))continue;
   const edges=first.slice(1).concat(other.slice(1)).filter(([points])=>points.every(shared));
   assert.equal(edges.length,1,'Missing or duplicate bank edge '+JSON.stringify({x,z,dx,dz,a,b}));
   assert.deepEqual(edges[0][0].slice().sort(),a.concat(b).sort());
   joins++;
  }
 }
 assert(joins>50);
 // Coarse cells share exact vertices regardless of which is loaded first.
 const left=coarseCell(12,-1,0),right=coarseCell(12,0,0);
 const border=c=>c.faces.flatMap(f=>f.vertices.filter(v=>v[0]===0)).map(v=>v.join(',')).sort();
 assert.deepEqual(border(left),border(right));
 assert.equal(coarseCell(12,-1,0),left);
}

{
 const gate=abyssLandmarkPose(worldSeed,0);
 p.x=0;p.z=gate.z-6;p.y=3.54;
 for(let tick=0;tick<150;tick++){time+=1/60;swimShoals(1/60)}
 const shoal=swimmingShoals.get('passage/0');
 assert.equal(shoal.fish.length,16);
 for(const f of shoal.fish){
  assert([f.x,f.y,f.z,f.yaw,f.pitch,f.bank,f.vx,f.vz,f.size].every(Number.isFinite));
  assert(Math.abs(f.bank)<=.61&&Math.abs(f.pitch)<=.49);
  assert(f.y<seaLevel&&f.y>=bottomAt(f.x,f.z)+.37);
 }
 p.y=80;swimShoals(1/60);
 assert(!swimmingShoals.has('passage/0'));
 reset();overlay('play');
}
const fishDraws=[],bedDraws=[],coralDraws=[],wallDraws=[];
const gpuCalls={indexed:0,triangles:0,targets:0,scene:null,shadow:0,instanced:0,staticDraws:0,vao:null,main:null};
let mockGL=new Proxy({
 COMPILE_STATUS:1,LINK_STATUS:2,FRAMEBUFFER_COMPLETE:3,DEPTH_TEST:4,FRAMEBUFFER:5,
 createBuffer:()=>({}),createVertexArray:()=>({}),
 bindVertexArray:v=>{gpuCalls.vao=v;if(v&&!gpuCalls.main)gpuCalls.main=v},
 drawElementsInstanced:(_m,n,_t,_o,instances)=>{assert(n>0&&instances>0);gpuCalls.instanced++;if(n===abyssModels.sprat.indices.length)fishDraws.push(instances);
  if(n===abyssModels.facade.indices.length||n===abyssModels.facadeLow.indices.length){
   wallDraws.push([gpuCalls.scene===gpuCalls.shadowFbo?'shadow':'scene',n===abyssModels.facade.indices.length?'high':'low',instances]);
  }
  if(n===abyssModels.reef.indices.length||n===abyssModels.fan.indices.length){
   assert.notEqual(gpuCalls.scene,gpuCalls.shadowFbo);
   coralDraws.push([n===abyssModels.reef.indices.length?'reef':'fan',instances]);
  }
  if(n===abyssModels.kelp.indices.length||n===abyssModels.kelpLow.indices.length){
   bedDraws.push([gpuCalls.scene===gpuCalls.shadowFbo?'shadow':n===abyssModels.kelp.indices.length?'high':'low',instances]);
  }},
 drawBuffers:()=>{gpuCalls.shadowFbo=gpuCalls.scene},createTexture:()=>({}),
 blitFramebuffer:()=>{gpuCalls.blits=(gpuCalls.blits||0)+1},
 createFramebuffer:()=>({}),createRenderbuffer:()=>({}),createProgram:()=>({}),createShader:()=>({}),
 getUniformLocation:(_p,n)=>n,getShaderParameter:()=>true,getProgramParameter:()=>true,
 checkFramebufferStatus:()=>3,
 bindFramebuffer:(_target,fb)=>{gpuCalls.scene=fb},
 drawElements:(_type,count)=>{assert(gpuCalls.scene||gpuCalls.direct);assert(count>0);gpuCalls.indexed++},
 drawArrays:()=>{if(!gpuCalls.scene)gpuCalls.targets++;else if(gpuCalls.scene===gpuCalls.shadowFbo&&gpuCalls.vao===gpuCalls.main)gpuCalls.shadow++;else if(gpuCalls.vao===gpuCalls.main)gpuCalls.triangles++;else gpuCalls.staticDraws++}
},{get:(target,name)=>target[name]??nop});
global.WebGL2RenderingContext=function(){};
renderer=createRenderer({width:1280,height:720,getContext:n=>n==='webgl2'?mockGL:null});
assert(renderer);assert.equal(renderer.stats.models,0);
render();const firstUpload=renderer.stats.models;render();
assert(firstUpload>0&&firstUpload<Object.keys(abyssModels).length);
assert.equal(renderer.stats.models,firstUpload,'Reuse GPU assets on an unchanged view');
assert(renderer.stats.frameBytes>0&&renderer.stats.terrainBytes>0);
assert(gpuCalls.indexed>=8,'Each frame should submit Sola, Mote, landmarks and water');
assert.equal(gpuCalls.triangles,4,'Opaque and transparent world draws');
assert.equal(gpuCalls.targets,2,'Compositor presents once per frame');
assert.equal(gpuCalls.shadow,2,'Each balanced underwater frame has a depth pass');
assert(gpuCalls.instanced>0&&gpuCalls.staticDraws>0);
preferences.quality='fast';render();assert.equal(gpuCalls.shadow,2,'Fast mode skips the shadow pass');
gpuCalls.direct=true;renderScale=.7;
const presented=gpuCalls.targets;render();
assert(!renderer.postActive);
assert(gpuCalls.targets>presented,'Direct rendering must reach the visible framebuffer');
gpuCalls.direct=false;renderScale=1;render();
assert(renderer.postActive,'Restore cinematic composite after recovery');
assert(!gpuCalls.blits,'Fast and Balanced do not copy the opaque scene');
{
 const oldY=cam.y;
 preferences.quality='sharp';cam.y=seaLevel+2;render();
 assert(renderer.stats.refraction&&renderer.stats.refractionBytes===1280*720*8);
 assert.equal(gpuCalls.blits,1);
 cam.y=seaLevel-30;render();
 assert(!renderer.stats.refraction&&renderer.stats.refractionBytes===0);
 assert.equal(gpuCalls.blits,1);
 cam.y=oldY;preferences.quality="balanced";render();
}
preferences.quality='balanced';
// The shadow stream shares the far mesh's GPU buffer. Exercise growth,
 // colour re-upload, empty frames and the shadow-free quality setting.
{
 wallDraws.length=0;
 const wall=(x,z=cam.z)=>renderer.facade(x,z,3,7,5,[.9,1,1],[1,.8,1]);
 wall(cam.x,cam.z-12); // Behind the viewer but within shadow range.
 for(let i=0;i<133;i++)wall(cam.x);
 wall(cam.x+90);
 wall(cam.x,cam.z+50);
 renderer.draw();
 assert.deepEqual(wallDraws,[['shadow','low',134],['scene','high',133],['scene','low',1]]);
 wallDraws.length=0;
 renderer.draw();
 assert.deepEqual(wallDraws,[]);
 preferences.quality='fast';
 wall(cam.x);wall(cam.x+90);wall(cam.x,cam.z+50);renderer.draw();
 assert.deepEqual(wallDraws,[['scene','low',2]]);
 preferences.quality='balanced';
}
// Interleaved plants must grow independently and clear after the colour pass.
{
 coralDraws.length=0;
 renderer.reef(cam.x,cam.y,cam.z-10,0,1,0,1);
 for(let i=0;i<133;i++){
  renderer.reef(p.x,p.y,p.z,i,.4,.3,.5);
  if(i%2===0)renderer.fan(p.x,p.y,p.z,-i,.3,-.4,.5);
 }
 renderer.draw();
 assert.deepEqual(coralDraws,[['reef',133],['fan',67]]);
 coralDraws.length=0;
 renderer.draw();
 assert.deepEqual(coralDraws,[]);
 renderer.fan(p.x,p.y,p.z,0,1,0,1);
 renderer.draw();
 assert.deepEqual(coralDraws,[['fan',1]]);
}
// Stress both VAOs, including a distant plant culled only from the shadow map.
{
 bedDraws.length=0;
 for(let i=0;i<130;i++)renderer.kelp(p.x,p.y,p.z,i,.5,0,.5,i%2===0);
 renderer.kelp(cam.x,cam.y-90*pitchSin,cam.z+90*pitchCos,.3,.5,0,.5,true);
 renderer.draw();
 assert.deepEqual(bedDraws,[['shadow',130],['low',66],['high',65]]);
 bedDraws.length=0;
 renderer.draw();
 assert.deepEqual(bedDraws,[],'Do not redraw stale instances');
 // A kelp behind the eye can cast a shadow but cannot enter the colour pass.
 renderer.kelp(cam.x,cam.y,cam.z-5,0,1,0,1);
 renderer.kelp(p.x,p.y,p.z,0,1,0,1);
 renderer.draw();
 assert.deepEqual(bedDraws,[['shadow',2],['low',1]]);
 bedDraws.length=0;
 preferences.quality='fast';
 renderer.kelp(p.x,p.y,p.z,.3,.5,0,.5);
 renderer.draw();
 assert.deepEqual(bedDraws,[['low',1]],'No depth pass in Performance mode');
 preferences.quality='balanced';
}
// Force two buffer growths, then reuse the buffer with fewer fish and none.
fishDraws.length=0;
for(const count of [81,3,0]){
 for(let i=0;i<count;i++)renderer.sprat({x:i,y:1,z:0,pitch:.1,bank:.2,beat:i,size:1},0,1);
 renderer.draw();
 assert.equal(renderer.stats.sprats,count);
}
assert.deepEqual(fishDraws,[81,3],'One draw per nonempty shoal batch');
p.z=8;p.y=2;time=dayLength*.32;tick(100);render();
assert(renderer.stats.sprats>0,'Detailed shoals should be visible in the harbour');
preferences.quality='fast';render();assert.equal(renderer.stats.sprats,0);
preferences.quality='balanced';
reset();overlay('play');assert.equal(createRenderer({getContext:()=>null}),null);
renderer=null;delete global.WebGL2RenderingContext;
function tick(n){for(let i=0;i<n;i++){time+=1/60;update(1/60)}}
function swim(n){for(let i=0;i<n;i++)swimMote(1/60,false)}
tick(2);render();surveyVisible=true;drawSurvey();surveyVisible=false;
for(const beacon of watch){
 const lights=scramble(beacon);
 assert(!lights.every(Boolean));
 for(let step=0;step<beacon.size&&!lights.every(Boolean);step++){
  const hint=chimeHint(lights);assert(Number.isInteger(hint));chimeToggle(lights,hint);
 }
 assert(lights.every(Boolean));
 assert(!blocked(beacon.x,beacon.z,.52,beacon.y),'Unreachable '+beacon.name);
}
route='watch';updateObjective();assert.equal(objective.name,watch[0].name);
saveCampaign();loadCampaign();assert.equal(route,'watch');
route='';updateObjective();
const start={...buddy};swim(120);assert(moteDist(start,buddy)>1);
assert(trainMote('lamp'));assert(!trainMote('lamp'));assert.equal(pearls,0);
let e=enemies[0];Object.assign(e,{x:p.x+9,y:p.y,z:p.z+7,hp:0});defeat(e);
assert.equal(loot.length,1);assert.equal(pearls,0);loadCampaign();
assert.equal(training.lamp,1);assert.equal(loot.length,1);
health=2;healthDrops.push({x:p.x+3,y:p.y,z:p.z+1,collected:false});swim(60);
assert.equal(health,4,'a heart heals two');swim(180);assert.equal(pearls,2);assert.equal(training.finds,2);
loadCampaign();assert.equal(pearls,2);assert.equal(loot.length,0);
pearls=100;assert(trainMote('guard'));health=2;damage();assert.equal(health,2);hurt=0;damage();assert.equal(health,1);
for(const k of ['lamp','fins','guard'])while(training[k]<3)assert(trainMote(k));
assert(!trainMote('guard'));assert.equal(moteLevel(),10);
lostPearls={x:p.x+22,y:p.y,z:p.z,amount:21};const balance=pearls;swim(140);assert.equal(pearls,balance+21);
keys.add('Space');
for(let t=0;t<370;t++){
 tick(1);assert(Math.abs(moteDist(cam,p)-9.0)<.2);
 if(p.y<98.5)assert(cam.y<100);
}
render();assert(p.y>98);assert(Math.abs(moteDist(cam,p)-9.0)<.2);
keys.delete('Space');keys.add('KeyW');tick(65);
assert(surf.track.length>10&&surf.active);render();
assert(surf.packets.length>1&&surf.packets.length<=10);
assert(surf.track.length<=surfLimit);
// Surface geometry is exclusively soft-edged continuous wave ribbons. The
// profile reacts to stroke phase, age, power and steering, not random dots.
{
 const sample=surf.track.at(-1),q=surfProfile(sample,1);
 assert(surfProfile({...sample,t:surfLife},1).energy===0);
 assert(surfProfile({...sample,power:sample.power*.3},1).height<q.height);
 assert.notEqual(surfProfile({...sample,phase:sample.phase+Math.PI},1).height,q.height);
 assert.notEqual(surfProfile({...sample,turn:.8},1).spread,surfProfile({...sample,turn:.8},-1).spread);
 const origPolygon=polygon,origSolid=solid,origMesh=mesh,origBubble=bubble;let waveFaces=0;
 try{
  polygon=(vertices,color,caption,normals,material)=>{assert.equal(material,surface.wake);assert.equal(vertices.length,4);assert(vertices.flat().every(Number.isFinite));waveFaces++;};
  solid=mesh=bubble=()=>{throw Error('Legacy surface dot geometry');};
  drawSurf();assert(waveFaces>40);
 }finally{polygon=origPolygon;solid=origSolid;mesh=origMesh;bubble=origBubble;}
}
keys.delete('KeyW');keys.add('KeyD');tick(22);
assert(surf.turn>.02&&surf.track.some(s=>s.dx>.5));
keys.delete('KeyD');tick(160);assert(!surf.active&&!surf.track.length&&!surf.packets.length&&!surf.ring);
keys.add('KeyW');tick(45);assert(surf.active);

const ridingHeight=ridePose(0,1).lift;tick(13);assert.notEqual(ridePose(0,1).lift,ridingHeight);
preferences.motion=true;assert.equal(ridePose(0,1).lift,0);preferences.motion=false;
keys.delete('KeyW');keys.add('KeyC');tick(10);assert(surf.ring&&surf.wet>0);render();
tick(60);keys.delete('KeyC');assert(!surf.track.length&&!surf.packets.length&&!surf.wet);
const img={data:new Uint8ClampedArray(4*8*8)};
scanFaces(img,[{points:[[-1,-1],[6,-1],[6,6]],color:'#3cccee'},{points:[[-1,-1],[6,6],[-1,6]],color:'#3cccee'}],8,8);
for(let y=0;y<8;y++)for(let x=0;x<8;x++)assert.equal(img.data[4*(y*8+x)],x<6&&y<6?60:0);
saveCampaign();const original=saved['beluga-campaign-v1'];
startChoir(null);assert.equal(moteLevel(),1);trainMote('fins');startChoir(savedChoir());assert.equal(training.fins,1);
let stages=0;
for(let n=0;n<songs.length;n++){
 choir.song=n;
 for(let j=0;j<songs[n][1].length;j++){
  choir.leg=j;buildLeg();saveChoir();stages++;
  tick(2);render();
  while(choir&&choir.leg===j&&choir.song===n){
   const a=choir.nodes[choir.index];Object.assign(p,a);
   if(choir.calf)Object.assign(choir.calf,p);
   if(choir.kind==='F'){for(const e of enemies)hit(e,100,0,0);swim(240)}
   if(choir.kind==='S')pingOcean();
   if(choir.kind==='M')nextNode();else advanceChoir(.01);
   if(choir&&choir.nodes[choir.index]===a)throw Error(JSON.stringify({n,j,p,buddy,loot,hp:enemies.map(e=>e.hp)}))
  }
 }
}
assert.equal(savedChoir().song,12);assert.equal(stages,85);assert.equal(original,saved['beluga-campaign-v1']);
loadCampaign();assert.equal(moteLevel(),10);
const wallet=pearls;
for(const b of watch){lightReward(b);lightReward(b)}
assert.equal(lightCount(),6);assert.equal(pearls,wallet+30);loadCampaign();assert.equal(lightCount(),6);
console.log('Passed retained mesh and frame submission, deterministic landmarks, gameplay and 85 expedition transitions');
`)
