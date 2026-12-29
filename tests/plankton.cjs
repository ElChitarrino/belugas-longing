'use strict';
// Bioluminescent plankton: appears only in dark water on the WebGL path,
// stays inside its particle budget, flares and trails when Sola swims fast,
// and costs nothing in Performance mode or in daylight shallows.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
const seen=[];
const fake={face(vertices,color,normals,material){seen.push({vertices,color,material})}};
function step_(step){
 seen.length=0;time+=step;p.x+=step*8;cam.x=p.x;cam.y=p.y+2;cam.z=p.z;
 drawBioluminescence();
 return seen.filter(f=>f.material===surface.plankton);
}
function night(){time=dayLength*.86;economy=false;preferences.quality='balanced';renderer=fake;Object.assign(p,{x:0,y:20,z:220});Object.assign(cam,{x:0,y:22,z:220});glowLast=null;glowTrail=[]}
assert.equal(surface.plankton,12,'material id must match the shader branch');
// Dark water on WebGL: motes are drawn, as billboards with a fixed budget.
night();step_(.016);
let motes=step_(.016);
assert(motes.length>5,'dark water shows plankton, saw '+motes.length);
assert(motes.length<400,'bounded particle count');
assert(motes.every(f=>f.vertices.length===4&&f.vertices.every(v=>v.every(Number.isFinite))),'valid quads');
assert(motes.every(f=>/^#[0-9a-f]{8}$/.test(f.color)),'colour carries opacity');
assert(motes.every(f=>f.vertices.every(v=>v[1]<seaLevel)),'nothing above the surface');
// Swimming fast excites nearby plankton and leaves a trail; the trail is capped.
night();step_(.016);
for(let i=0;i<60;i++)step_(.016);
assert(glowTrail.length>0,'fast swimming leaves a trail');assert(glowTrail.length<=140,'trail cap');
// Trail particles expire once Sola stops.
for(let i=0;i<400;i++){seen.length=0;time+=.016;drawBioluminescence()}
assert.equal(glowTrail.length,0,'trail fades when still');
// Disabled paths draw nothing.
night();preferences.quality='fast';assert.equal(step_(.016).length,0,'Performance mode');
night();economy=true;assert.equal(step_(.016).length,0,'economy mode');
night();renderer=null;step_(.016);assert.equal(seen.length,0,'software renderer');
night();time=dayLength*.32;Object.assign(p,{y:92});Object.assign(cam,{y:94});assert.equal(step_(.016).length,0,'bright shallows by day');
night();Object.assign(p,{y:seaLevel+1});assert.equal(step_(.016).length,0,'above the surface');
console.log('Passed plankton: dark-water motes, excitation trail, budgets and disabled paths');
`,sandbox);
