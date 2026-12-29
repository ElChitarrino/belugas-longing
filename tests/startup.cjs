const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
generateDistrict();reset();overlay('menu');resize();
localStorage.setItem('beluga-campaign-v1',JSON.stringify(fixture));loadCampaign();
assert.equal(worldSeed,7241);assert.equal(pearls,19);assert.equal(training.lamp,2);assert.equal(mode,'play');
render();console.log('Separate script startup and v100 checkpoint passed');
`,sandbox);
const {decode}=require('../dist/src/assets.mjs');
const mesh=id=>decode(Uint8Array.from(fs.readFileSync('dist/assets/'+id+'.glb')).buffer);
sandbox.pair={high:mesh('sola'),low:mesh('sola-low')};
vm.runInContext('installSola(pair);render();assert(rig.palette.every(Number.isFinite));',sandbox);
