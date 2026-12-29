const fs=require('node:fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(__dirname+'/../dist/'+f,'utf8');
const models=read('abyss.js');
const adaptive=read('choir.js').split('function drawShafts')[0];
const preferences={quality:'balanced'},resize=()=>{};let renderer=true;
eval(models+'\n'+adaptive+`
for(const [id,m] of Object.entries(abyssModels)){
 if(id==='fallback')continue;
 assert(m.vertices.every(Number.isFinite),id);
 assert(m.indices.every(k=>k<m.vertices.length/12),id);
 assert.equal(m.indices.length%3,0);
}
assert.equal(new Set(Array.from({length:6},(_,i)=>abyssModels['seal'+i].vertices.length)).size,6);
assert(abyssModels.reef.indices.length>0);assert(abyssModels.fanLow.indices.length<abyssModels.fan.indices.length*.2);
assert(abyssModels.exchangeLow.indices.length<abyssModels.exchangeHigh.indices.length*.8);
const packedMap=reliefData();assert.equal(packedMap.length,reliefSide*reliefSide*4);assert(reliefSide>=512,'relief map keeps its HD resolution');
assert.deepEqual(packedMap,reliefData());assert(new Set(packedMap).size>210);
// The mineral lattice must be repeatable, tileable, and carry actual slopes.
{
 const W=mineralWidth,M=W-1,data=mineralVolumeData(),at=(x,y,z)=>4*((x&M)+W*((y&M)+W*(z&M)));
 assert(W>=64,'mineral volume keeps its HD density');
 assert.equal(data.length,W**3*4);
 assert.equal(data,mineralVolumeData());
 assert(new Set(data).size>240);
 for(let z=0;z<W;z+=3)for(let y=0;y<W;y+=3)for(let x=0;x<W;x+=3){
  const k=at(x,y,z);
  for(let a=0;a<3;a++){
   const left=[x,y,z],right=[x,y,z];left[a]--;right[a]++;
   assert.equal(data[k+1+a],128+Math.round(.49*(data[at(...right)]-data[at(...left)])));
  }
 }
 const v=abyssModels.mote.vertices;
 let bulb=0,stalk=0;
 for(let i=0;i<v.length;i+=12)if(v[i+11]===5){if(v[i+10]===19)bulb++;if(v[i+10]===16)stalk++;}
 assert(bulb>100&&stalk>100,'lure mesh and stalk share the animation region');
}
// Keep the shoal budget per fish while preserving both eyes and the full tail.
{
 const {vertices:v,indices}=abyssModels.sprat;
 assert(indices.length/3<=480);
 for(const side of [-1,1]){
  const eye=[];
  for(let i=0;i<v.length;i+=12)if(v[i+10]===17&&side*v[i]>0)eye.push(v.slice(i,i+3));
  assert(eye.length>0);
  for(const [axis,center,radius] of [[0,side*.064,.014],[1,.032,.021],[2,.152,.022]]){
   const values=eye.map(pt=>pt[axis]);
   assert(Math.abs(Math.max(...values)-center-radius)<.0001);
   assert(Math.abs(Math.min(...values)-center+radius)<.0001);
  }
 }
 assert(v.some((value,i)=>i%12===2&&value<-.4));
}
// The old modulo pattern never produced any lighted panes.
function litPanes(mesh){
 const v=mesh.vertices,panes=[];
 for(let i=0;i<v.length;i+=12){
  if(v[i+10]!==21||v[i+8]!==-1)continue;
  assert.equal(Math.abs(v[i+6]),1);
  assert.equal(Math.abs(v[i+7]),1);
  assert.equal(v[i+9],1);
  panes.push(Array.from(v.slice(i,i+3)));
 }
 assert.equal(panes.length,2*4*4);
 return panes;
}
assert.deepEqual(litPanes(abyssModels.facade),litPanes(abyssModels.facadeLow));
function sidePanes(mesh){
 const v=mesh.vertices,panes=[];
 for(let i=0;i<v.length;i+=12)if(v[i+10]===21&&v[i+8]===-2){
  assert(Math.abs(Math.abs(v[i])-.504)<.00001);
  assert.equal(Math.abs(v[i+6]),1);assert.equal(Math.abs(v[i+7]),1);
  panes.push(Array.from(v.slice(i,i+3)));
 }
 assert(panes.length>=24);
 return panes;
}
assert.deepEqual(sidePanes(abyssModels.facade),sidePanes(abyssModels.facadeLow));
for(const id of ['facade','kelp'])assert(abyssModels[id+'Low'].indices.length<abyssModels[id].indices.length);
assert.deepEqual(abyssLandmarkPose(1234,0),abyssLandmarkPose(1234,0));
// Adaptive quality (rewritten 2026-12-27): Balanced and High are patient and High never enters economy mode.
const steady=(n,dt)=>{for(let i=0;i<n;i++)adaptQuality(dt)};
for(const quality of ['fast','sharp','balanced']){
 preferences.quality=quality;
 steady(210,1/30);
 assert(!economy&&renderScale===1,'Maintain detail at 30 Hz');
 if(quality==='fast'){steady(12,1/24);assert(renderScale<1,'Performance reacts quickly')}
 else{
  steady(12,1/24);
  assert(!economy&&renderScale===1,quality+' ignores a short overload');
  steady(400,1/24);
  if(quality==='sharp'){assert(!economy,'High never drops the textures');assert(renderScale>=.85&&renderScale<1,'High only softens the resolution slightly')}
  else assert(economy,'Balanced does adapt to sustained overload');
 }
 steady(3000,1/60);
 assert(!economy&&renderScale===1,quality+' recovers '+economy+' '+renderScale);
}
// Startup hitches (world generation, shader compiles, texture uploads) must not cost quality, in any preset except Performance.
for(const quality of ['sharp','balanced']){
 preferences.quality=quality;adaptQuality(1/60);
 for(const hitch of [.4,.35,.5,.3,.45])adaptQuality(hitch);
 steady(30,1/60);
 assert(!economy&&renderScale===1,quality+' ignores hitches right after a refresh');
 // later: single stalls are ignored too, repeated ones are not (Balanced only)
 steady(600,1/30);
 adaptQuality(.4);steady(60,1/30);adaptQuality(.4);steady(60,1/30);
 assert(!economy&&renderScale===1,quality+' ignores isolated stalls');
 adaptQuality(.4);adaptQuality(.4);adaptQuality(.4);
 assert(quality==='sharp'?!economy:economy,quality+' repeated stalls');
 steady(3000,1/60);
 assert(!economy&&renderScale===1);
}
// A display that is capped at 30 Hz must win back detail it lost.
preferences.quality='balanced';steady(300,1/30);steady(400,1/24);assert(economy);
steady(1800,1/30);assert(!economy&&renderScale===1,'Recovery at 30 FPS '+economy+' '+renderScale);
preferences.quality='fast';adaptQuality(1/60);
for(let i=0;i<12;i++)adaptQuality(1/25);
assert.equal(renderScale<1,true);
steady(3600,1/60);
assert.equal(renderScale,1);assert(!economy);
// Visible stalls over a second must not get mistaken for a hidden tab.
renderer=false;
preferences.quality='fast';
for(let i=0;i<6;i++)adaptQuality(1.05);
assert.equal(renderScale,.5);
steady(3600,1/60);
assert.equal(renderScale,1);
renderer=true;preferences.quality='fast';adaptQuality(2);
assert(renderScale<1);steady(3600,1/60);
console.log("Passed geometry, LOD, seed and adaptive resolution checks");
`);
