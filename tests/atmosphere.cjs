'use strict';
// Underwater atmosphere: marine snow shells, depth-dependent god rays and the
// wavelength-dependent absorption curve. The shader reads one table (water.js),
// effects stay off in Performance, and the budgets are fixed.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const a=atmosphere;
// Table sanity: ordered shells, bounded count, grid cells larger than the particle.
assert(a.snow.length>=3&&a.snow.length<=6,'snow layer budget');
for(let i=0;i<a.snow.length;i++){
 const l=a.snow[i];
 assert(l.r>0&&l.cell>.02&&l.cell<.2&&l.chance>0&&l.chance<=.5,'layer '+i+' bounds');
 if(i)assert(l.r>a.snow[i-1].r,'shells ascend');
}
assert(a.snow[a.snow.length-1].r<=24,'far shell inside the lit range');
// Red is absorbed first, then green, blue least; deep water ends blue-black.
assert(a.absorb[0]>a.absorb[1]&&a.absorb[1]>a.absorb[2]&&a.absorb[2]>0,'wavelength order');
const at=D=>a.absorb.map(k=>Math.exp(-Math.max(0,D-a.shallow)*k)*Math.exp(-Math.max(0,D-a.shallow)*a.darken));
assert.deepEqual(at(0),[1,1,1],'identity in the shallows');
const deep=at(100);assert(deep[0]<deep[1]&&deep[1]<deep[2],'deep water leans blue');
assert(deep[2]<.9&&deep[0]<.45,'deep water darkens');
// Shafts fade with depth but never vanish.
assert(Math.exp(-80*a.shaftFall)<.25&&a.shaftFall>0,'god-ray falloff');
// Quality gating mirrors the post-process detail value (0 off, Balanced, High).
preferences.quality='fast';assert.equal(a.level(),0,'Performance off');
preferences.quality='balanced';economy=true;assert.equal(a.level(),0,'economy off');economy=false;
assert(a.level()>.1&&a.level()<1,'Balanced reduced');
preferences.quality='sharp';assert.equal(a.level(),1,'High full');
// Determinism: the table is plain data, identical on every read.
assert.equal(JSON.stringify(a.snow),JSON.stringify(a.snow));
// swell stays the single source of motion truth and freezes under reduced motion.
preferences.motion=true;time=5;const f1=swell(3,4);time=50;assert.equal(swell(3,4),f1,'frozen swell');preferences.motion=false;
`,sandbox);
// The shader template consumes the table and gates the effects on detail.
const post=read('abyss.js');
for(const k of ['atmosphere.snow','atmosphere.absorb','atmosphere.shaftFall','atmosphere.drift','atmosphere.shallow'])assert(post.includes(k),'post shader reads '+k);
assert(/if\(glow>\.1\)\{\s*\/\/ Marine snow/.test(post),'marine snow gated on Balanced/High');
assert(post.includes('float snowShell('),'snow shell function present');
console.log('Passed atmosphere: snow shells, absorption curve, god-ray falloff, gating and reduced motion');
