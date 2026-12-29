// Open-sea generation guard: (1) every pre-existing chunk feature stays byte-identical
// (finds, rocks, plants, original packs, witch, pod, dive, school), so seeded landmarks and
// missions never move; (2) added ecology content is deterministic and budgeted.
// Regenerate the baseline only deliberately: node tests/ocean-gen.cjs --write-baseline
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
const gridSeeds=[1,42,7241,2123456789,9001],gridCells=[];
for(let cx=-6;cx<=14;cx+=2)for(let cz=-4;cz<=30;cz+=3)gridCells.push([cx,cz]);
for(const c of [[2,-2],[0,-1],[5,5],[-9,12],[20,-15],[30,40]])gridCells.push(c);
sandbox.gridSeeds=gridSeeds;sandbox.gridCells=gridCells;
const out=vm.runInContext(`
const stable=c=>JSON.stringify({cx:c.cx,cz:c.cz,rocks:c.rocks,plants:c.plants,finds:c.finds,school:c.school,witch:c.witch,pod:c.pod,dive:c.dive,habitat:c.habitat,
 pack:c.pack.filter(e=>!String(e.oceanId).startsWith('eco/')).map(e=>({...e,role:e.role&&e.role.id}))});
const rows={},eco={};
for(const seed of gridSeeds){
 worldSeed=seed;generateDistrict();reset();overlay('play');
 for(const [cx,cz] of gridCells){
  const c=oceanChunk(cx,cz),again=oceanChunk(cx,cz);
  assert.equal(JSON.stringify(c),JSON.stringify(again),'determinism '+seed+' '+cx+','+cz);
  rows[seed+':'+cx+','+cz]=stable(c);
  eco[seed+':'+cx+','+cz]={pack:c.pack.filter(e=>String(e.oceanId).startsWith('eco/')).length,base:c.pack.length-c.pack.filter(e=>String(e.oceanId).startsWith('eco/')).length,structs:(c.structs||[]).length,zone:c.zone};
 }
}
({rows,eco})
`,sandbox);
const sha=s=>crypto.createHash('sha256').update(s).digest('hex').slice(0,16);
const hashes={};for(const k of Object.keys(out.rows))hashes[k]=sha(out.rows[k]);
const file=path.join(__dirname,'ocean-gen.baseline.json');
if(process.argv.includes('--write-baseline')){fs.writeFileSync(file,JSON.stringify(hashes));console.log('baseline written',Object.keys(hashes).length);process.exit(0);}
const base=JSON.parse(fs.readFileSync(file,'utf8'));
let moved=0;for(const k of Object.keys(base))if(hashes[k]!==base[k]){moved++;if(moved<4)console.log('moved',k);}
assert.equal(moved,0,moved+' chunks changed their seeded content');
const eco=Object.values(out.eco);
const basePacks=eco.reduce((n,e)=>n+e.base,0),extra=eco.reduce((n,e)=>n+e.pack,0);
console.log('chunks',eco.length,'base enemies',basePacks,'eco enemies',extra,'structs',eco.reduce((n,e)=>n+e.structs,0));
assert(extra>=basePacks*0&&extra<=basePacks*.55,'ecology adds at most +55% enemies (got '+(extra/basePacks).toFixed(2)+')');
for(const e of eco)assert(e.pack<=8&&e.structs<=4,'per-chunk budget');
console.log('Passed: seeded open-sea content unchanged across '+Object.keys(base).length+' chunks; ecology deterministic and within budget');
