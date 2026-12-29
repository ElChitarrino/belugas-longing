const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();preferences.range=180;
const realGear=gear,realPerk=perk;
// a fresh diver gets three minutes
gear=()=>0;perk=()=>0;
assert.equal(airCapacitySeconds(),180,'base air is three minutes');
// the upgrades help, in proportion, until the ceiling
gear=()=>1;perk=()=>0;assert.equal(airCapacitySeconds(),180*1.15);
// no combination of upgrades may exceed five minutes
for(const g of [0,1,2,3,6,50])for(const k of [0,1,2,3,6,50]){
 gear=()=>g;perk=()=>k;
 assert(airCapacitySeconds()<=300,'air ceiling holds for gear '+g+' perk '+k);
}
// Blackwater expeditions still take 30% off, from the capped value
gear=()=>50;perk=()=>50;
assert.equal(airCapacitySeconds(),300);
const savedExpedition=expeditionAir;expeditionAir=()=>.7;assert.equal(airCapacitySeconds(),210);expeditionAir=savedExpedition;
// A full tank held under water by the real update loop runs dry inside five minutes
gear=()=>50;perk=()=>50;
reset();Object.assign(p,{x:p.x,y:seaLevel-30,z:p.z});breath=1;
let t=0;const dt=.05;
while(breath>0&&t<400){Object.assign(p,{y:seaLevel-30});update(dt);t+=dt;}
assert(breath===0,'air ran out');
assert(t<=301,'a full breath lasts at most five minutes, measured '+t.toFixed(1)+' s');
assert(t>=290,'and the ceiling is actually used, measured '+t.toFixed(1)+' s');
gear=realGear;perk=realPerk;
`,sandbox);
console.log('Passed air: three minute base, five minute ceiling for any upgrades, expedition penalty, measured drain');
