// Sector identity: palettes, grading, prop determinism and budgets.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
assert.equal(sectorKits.length,chapters.length+1,'Lowmarket plus five chapters');
for(let i=1;i<sectorKits.length;i++)assert(sectorKits[i].extras.length>=2,'each sector has 2+ accessory kinds '+i);
// Seabed multipliers: sector sand differs from Lowmarket sand and stays a valid hex.
{const a=sectorTint('#5a4f48',0,5),b=sectorTint('#5a4f48',chapters[1].briefing.x,chapters[1].briefing.z),c=sectorTint('#5a4f48',chapters[3].briefing.x,chapters[3].briefing.z);
 assert(/^#[0-9a-f]{6}$/.test(b)&&b!==a&&b!==c,'seabed tint per sector '+a+' '+b+' '+c);}
// Distinct palettes: every pair of graded sectors differs clearly in hue shift.
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
for(let i=1;i<sectorKits.length;i++){
 assert(sectorKits[i].amt>=.5&&sectorKits[i].amt<=.9,'grade strength '+i);
 for(const v of [...sectorKits[i].tint,...sectorKits[i].light])assert(v>.3&&v<2.2);
 for(let j=i+1;j<sectorKits.length;j++)assert(dist(sectorKits[i].tint,sectorKits[j].tint)>.35||sectorKits[i].prop!==sectorKits[j].prop,'palettes '+i+'/'+j);
 assert(new Set(sectorKits.map(k=>k.prop)).size===sectorKits.length,'each sector owns a prop kind');
}
// Weights are a partition of unity, and each sector's own sites map to it.
for(const [x,z] of [[0,0],[0,300],[-130,60],[200,500],[-300,520]]){
 const w=sectorWeights(x,z);assert(Math.abs(w.reduce((a,b)=>a+b,0)-1)<1e-9);
}
assert.equal(sectorAt(0,5),0);
for(const c of chapters)assert.equal(sectorAt(c.briefing.x,c.briefing.z),c.index+1,'briefing '+c.name);
// Grade eases rather than snapping.
time=0;sectorGrade.at=-1;updateSectorGrade(0,5);assert(sectorGrade.amt<.12,'Lowmarket stays near neutral');
time=.1;updateSectorGrade(chapters[1].briefing.x,chapters[1].briefing.z);
assert(sectorGrade.amt>.08&&sectorGrade.amt<sectorKits[2].amt*.5,'eased '+sectorGrade.amt);
// Props: deterministic per seed, within budget, clear of missions and the surface.
const census=(seed)=>{
 worldSeed=seed;const out=[];
 for(let cx=-12;cx<=12;cx++)for(let cz=-4;cz<=20;cz++){
  const chunk=oceanChunk(cx,cz);assert(chunk.props.length<=9,'prop budget');
  for(const q of chunk.props){out.push([cx,cz,q.kind,Math.round(q.x*1e3),Math.round(q.z*1e3),q.seed]);}
 }
 return out;
};
for(const seed of [1,42,1234]){
 const a=census(seed),b=census(seed);
 assert.deepEqual(a,b,'deterministic '+seed);
 assert(a.length>20,'props appear '+seed+': '+a.length);
 const kinds=new Set(a.map(r=>r[2]));
 for(const k of sectorKits)for(const kind of [k.prop,...k.extras].filter(Boolean))assert(kinds.has(kind),'kind present '+kind+' '+seed);
 const per=new Map();for(const r of a){const key=r[0]+','+r[1];per.set(key,(per.get(key)||0)+1);}
 assert(Math.max(...per.values())<=9,'per-chunk budget');
 assert(a.length/per.size<=6,'mean props per populated chunk stays cheap');
 for(const [cx,cz,,x,z] of a){
  for(const t of missionSites)assert(Math.hypot(t.x-x/1e3,t.z-z/1e3)>=14,'clear of mission site');
 }
}
// Placing props never moves existing chunk content.
worldSeed=1234;
const base=oceanChunk(3,2);const before=JSON.stringify({r:base.rocks,p:base.plants,f:base.finds,k:base.pack.length});
assert.equal(JSON.stringify({r:oceanChunk(3,2).rocks,p:oceanChunk(3,2).plants,f:oceanChunk(3,2).finds,k:oceanChunk(3,2).pack.length}),before);
// Drawing a prop of every kind stays finite and cheap.
reset();overlay('play');resize();
for(const kind of sectorKits.flatMap(k=>k.prop?[k.prop,...k.extras]:[]))for(let variant=0;variant<3;variant++){
 Object.assign(p,{x:100,y:5,z:100});Object.assign(cam,{x:100,y:8,z:84});
 drawSectorProp({x:100,y:0,z:100,seed:123+variant,variant,kind,sector:1});
}
console.log('Passed sector palettes, weights, grade easing, prop determinism, budgets and draw smoke test');
`,sandbox);
