'use strict';
// The Shift dash ("dodge") is a swift swish: loud enough to hear, short, finite and unclipped,
// with a swelling noise band that peaks early and fades out. Every foley design must also build.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(path.join(__dirname,'..','dist','src','audio.js'),'utf8');
const audio={createBuffer:(channels,length)=>{const data=new Float32Array(length);return {getChannelData:()=>data,length}}};
const context=vm.createContext({TAU:Math.PI*2,Math,audio});
vm.runInContext(src.slice(src.indexOf('const foley={'),src.indexOf('function playFoley'))+';this.foley=foley;this.makeFoley=makeFoley;',context);
for(const name of Object.keys(context.foley))for(let variant=0;variant<3;variant++){
 const data=context.makeFoley(name,variant).getChannelData(0);
 assert(data.every(Number.isFinite),name+' is finite');
 assert(Math.max(...data.map(Math.abs))<=1,name+' does not clip');
}
const dodge=context.makeFoley('dodge',0).getChannelData(0),rate=24000;
const peak=Math.max(...dodge.map(Math.abs));
assert(dodge.length/rate<.4,'dodge stays short');assert(peak>.5,'dodge is audible, saw '+peak.toFixed(2));
const rms=(from,to)=>{let e=0;for(let i=Math.round(from*rate);i<Math.round(to*rate);i++)e+=dodge[i]*dodge[i];return Math.sqrt(e/((to-from)*rate))};
assert(rms(.03,.09)>rms(0,.01)*1.3,'dodge swells in from the start');
assert(rms(.03,.09)>rms(.24,.3)*3,'dodge fades out behind Sola');
// Combat feedback has its own sounds, and a heavy hit carries more energy than a light one.
for(const name of ['impact','impactHeavy','guardClink','defeat','hurt'])assert(context.foley[name],name+' exists');
const energy=name=>{let e=0;for(const v of context.makeFoley(name,0).getChannelData(0))e+=v*v;return e};
assert(energy('impactHeavy')>energy('impact')*1.5,'heavy impact is heavier');
// Regression: the title-screen unlock can create the ambience gate closed. Playing must reopen it, and a muted or paused game must not.
{
 const gate={gain:{value:0,setTargetAtTime(v){this.value=v}}};
 const scope=vm.createContext({TAU:Math.PI*2,Math,audio:{state:'running',currentTime:0},muted:false,mode:'menu',time:0,
  ambience:{gate,nextMix:Infinity}});
 vm.runInContext(src,scope);
 vm.runInContext('syncGate()',scope);assert.equal(gate.gain.value,0,'the gate stays closed on the menu');
 vm.runInContext("mode='play'",scope);vm.runInContext('syncGate()',scope);assert.equal(gate.gain.value,1,'the gate opens once play starts');
 gate.gain.value=0;vm.runInContext('muted=true',scope);vm.runInContext('syncGate()',scope);assert.equal(gate.gain.value,0,'mute keeps it closed');
}
console.log('Passed foley: '+Object.keys(context.foley).length+' designs build, dodge swish is audible, short and swelling, combat sounds present');
