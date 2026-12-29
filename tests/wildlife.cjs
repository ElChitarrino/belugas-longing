'use strict';
// Ambient wildlife: open-water jellyfish are deterministic, bounded and only
// drawn on the WebGL path in deep water; a fixed share of sea schools become
// large shoals without exceeding the fish budget.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=300;
const drawn=[];
const fake={actor(kind,origin,basis,motion,tint){drawn.push({kind,origin:[...origin],basis,tint})},sprat(){},face(){}};
function open(){renderer=fake;economy=false;preferences.quality='balanced';preferences.motion=false;time=100;
 Object.assign(p,{x:-300,z:400});p.y=bottomAt(p.x,p.z)+14;Object.assign(cam,{x:p.x,y:p.y+2,z:p.z});drawn.length=0}
function jellies(){drawn.length=0;drawOpenWaterJellies();return drawn.filter(d=>d.kind==='medusa')}
// Across many cells at least some jellyfish appear, within a sane budget.
let total=0,maxSeen=0;const first=[];
for(let i=0;i<40;i++){open();p.x=-600+i*37;p.z=100+i*53;p.y=bottomAt(p.x,p.z)+14;Object.assign(cam,{x:p.x,y:p.y+2,z:p.z});
 const seen=jellies();total+=seen.length;maxSeen=Math.max(maxSeen,seen.length);if(i<5)first.push(JSON.stringify(seen.map(s=>s.origin)));}
assert(total>0,'jellyfish appear in open water');assert(maxSeen<=27,'jellyfish budget, saw '+maxSeen);
// Deterministic for the same seed, position and time.
for(let i=0;i<5;i++){open();p.x=-600+i*37;p.z=100+i*53;p.y=bottomAt(p.x,p.z)+14;Object.assign(cam,{x:p.x,y:p.y+2,z:p.z});
 assert.equal(JSON.stringify(jellies().map(s=>s.origin)),first[i],'stable placement');}
// Every drawn bell has a finite, positive scale, a tint, and stays under the surface.
open();for(let i=0;i<40;i++){p.x=-600+i*37;p.z=100+i*53;p.y=bottomAt(p.x,p.z)+14;Object.assign(cam,{x:p.x,y:p.y+2,z:p.z});
 for(const j of jellies()){assert(Number.isFinite(j.basis[0])&&j.basis[0]>0&&j.basis[0]<2);assert(j.tint.length===3);assert(j.origin[1]<seaLevel-8+4);}}
// Disabled paths.
open();preferences.quality='fast';assert.equal(jellies().length,0,'Performance mode');
open();economy=true;assert.equal(jellies().length,0,'economy mode');
open();renderer=null;assert.equal(jellies().length,0,'software renderer');
open();Object.assign(cam,{y:seaLevel-3});assert.equal(jellies().length,0,'near the surface');
// Shoals: roughly a third are large, none exceed 24 fish, small ones keep their count.
open();swimmingShoals.clear();oceanChunks.clear();
let grandExpected=0,n=0;
for(let cx=-14;cx<-4;cx++)for(let cz=8;cz<16;cz++){
 const school={x:p.x+((cx*7+cz*3)%30)-15,y:p.y,z:p.z+((cx*3+cz*5)%30)-15,phase:cx+cz,count:5+(cx+cz+30)%5};
 oceanChunks.set(cx+'/'+cz,{cx,cz,school});n++;
 if(random(cx*131.3+cz*71.9+worldSeed*.19)<.34)grandExpected++;
}
for(let i=0;i<3;i++)swimShoals(.016);
const sizes=[...swimmingShoals.entries()].filter(([k])=>k.startsWith('sea/')).map(([k,g])=>g.fish.length);
assert(sizes.length>10,'schools are streamed in range, saw '+sizes.length);
assert(Math.max(...sizes)<=24,'fish cap per school');assert(Math.max(...sizes)>=14,'large shoals exist');assert(Math.min(...sizes)<=9,'small schools remain');
assert(grandExpected/n>.2&&grandExpected/n<.5,'about a third are large, got '+grandExpected+'/'+n);
console.log('Passed wildlife: '+total+' open-water jellyfish over 40 cells, deterministic, bounded; large shoals capped at '+Math.max(...sizes));
`,sandbox);
