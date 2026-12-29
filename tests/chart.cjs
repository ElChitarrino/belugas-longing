// Sector chart: fog-of-war storage, save validation, region cells and the draw path.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`{
const count=()=>chartFog.reduce((a,b)=>a+b,0);
worldSeed=42;generateDistrict();reset();overlay('play');resize();
// 1 a new voyage starts blank and walking reveals a disc, once
chartReset();assert.equal(count(),0);
Object.assign(p,{x:0,y:40,z:100});assert(chartReveal(p.x,p.z)>10);const first=count();
assert.equal(chartReveal(p.x,p.z),0);assert.equal(count(),first);
chartVisit();assert(count()>=first);
// 2 off-chart positions are ignored, not thrown
assert.equal(chartIndex(9999,9999),-1);assert.equal(chartReveal(9999,9999),0);
// 3 hex round trip is exact and compact
for(let n=0;n<40;n++)chartReveal(-250+n*13,-10+n*16,2);
const text=chartSave(),before=Array.from(chartFog);
assert.equal(text.length,Math.ceil(chartGrid.w*chartGrid.h/4));assert(/^[0-9a-f]+$/.test(text));
chartReset();assert.equal(count(),0);chartLoad(text);assert.deepEqual(Array.from(chartFog),before);
// 4 malformed saves fall back to a safe chart instead of throwing
for(const bad of [undefined,null,42,'',{},'zz','0'.repeat(10),'g'.repeat(text.length),text+'0']){
 assert.doesNotThrow(()=>chartLoad(bad));assert(chartFog.length===chartGrid.w*chartGrid.h);
 assert(Array.from(chartFog).every(v=>v===0||v===1));
}
// 5 an old save with story progress gets a seeded chart
chapter=2;progress=chapters.map((c,i)=>({briefed:i<=2,done:[],over:i<2,rescued:false}));
chartLoad(undefined);assert(count()>60,'old save seeded');
// 6 the saved campaign carries the chart and loads back
chapter=0;progress=chapters.map(()=>({briefed:false,done:[],over:false,rescued:false}));
chartReset();chartReveal(50,200,3);const data=saveCampaign();assert.equal(data.chart,chartSave());
// 7 every sector owns cells and a label point
const {cells,labels}=chartSectorCells();
for(let s=0;s<sectorKits.length;s++){assert(cells.includes(s),'cells '+s);assert(Number.isFinite(labels[s].x)&&Number.isFinite(labels[s].z));}
for(let s=0;s<sectorKits.length;s++)assert(typeof chartColour(s)==='string');
assert.notEqual(chartColour(1),chartColour(2));
// 8 drawing the chart and the local survey does not throw in any state
overlay('play');surveyVisible=true;
for(const mode of [1,2]){surveyMode=mode;assert.doesNotThrow(()=>drawSurvey());}
chapter=3;progress=chapters.map(()=>({briefed:true,done:[0],over:false,rescued:true}));objective=activeObjective();
surveyMode=2;chartLayer=null;assert.doesNotThrow(()=>drawSurvey());assert(chartLayer&&chartLayer.sheet,'chart layer built');
preferences.language='de';assert.doesNotThrow(()=>drawSurvey());preferences.language='en';
}`,sandbox);
console.log('chart: ok');
