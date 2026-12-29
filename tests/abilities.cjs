'use strict';
// Ability bar: slots follow the controls, and state follows cooldowns and stamina.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
assert(/id="abilityBar"/.test(read('index.html')),'ability bar markup exists');
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const by=()=>Object.fromEntries(abilityList().map(a=>[a.id,a]));
let l=by();
assert(l.ping&&l.fire&&l.whip,'core slots');
assert(!l.slip&&!l.surge,'Shift and R are not shown on the HUD');
assert.equal(l.ping.key,'P');assert.equal(l.fire.key,'F');
assert(!l.suit,'Q slot hidden without a second suit');
pingWait=3;assert(by().ping.cd>0,'Echo cools down after use');
pingWait=0;assert.equal(by().ping.cd,0);
stamina=0;assert(by().fire.cost>0&&stamina<by().fire.cost,'F unaffordable without stamina');
stamina=100;dodge=.3;boost=.5;assert(!by().slip&&!by().surge,'dodge and boost never create HUD entries');dodge=boost=0;
`,sandbox);
console.log('Passed ability bar slots, cooldowns, costs and active states');
