#!/usr/bin/env node
'use strict';
// Offline preview of every registered sound effect (no browser, no Web Audio).
//
//   node tools/render-sfx.cjs [outDir] [--filter=regex] [--variants=N] [--rate=44100] [--fresh] [--legacy]
//
// Loads dist/src/sfx-dsp.js, sfx.js and every dist/src/sfx-*.js into a vm sandbox, renders all variants of every registered
// sound and writes 16-bit WAVs to outDir/<bus>/<prefix>/<name>.v<N>.wav plus report.txt (peak, RMS, duration, spectral
// centroid, clipping). Default outDir is ~/Downloads/beluga-sfx-preview/. Nothing is ever deleted: existing files with the
// same names are overwritten, others are left alone; --fresh adds a timestamp to the folder name instead.
// --legacy also renders the old audio.js foley designs (listed under bus "legacy").
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const root=path.join(__dirname,'..','dist','src');
const args=process.argv.slice(2),flags=Object.fromEntries(args.filter(a=>a.startsWith('--')).map(a=>{const [k,v]=a.slice(2).split('=');return [k,v===undefined?true:v]}));
const positional=args.filter(a=>!a.startsWith('--'));
let outDir=positional[0]||path.join(os.homedir(),'Downloads','beluga-sfx-preview');
if(flags.fresh)outDir+='-'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
const filter=flags.filter?new RegExp(flags.filter):null;
const sandbox={console,Math,Float32Array,Float64Array,Array,Map,Set,WeakMap,Object,Number,String,JSON,Error,Promise,Date,Infinity,NaN,TAU:Math.PI*2,performance,
 setTimeout:()=>0,preferences:{quality:flags.rate==='44100'?'sharp':'balanced'},audio:{createBuffer:(c,l)=>{const d=new Float32Array(l);return {getChannelData:()=>d,length:l}}}};
sandbox.window=sandbox;
const context=vm.createContext(sandbox);
const load=file=>vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
if(flags.legacy)load('audio.js');
load('sfx-dsp.js');load('sfx.js');
const contentFiles=fs.readdirSync(root).filter(f=>/^sfx-.+\.js$/.test(f)&&f!=='sfx-dsp.js').sort();
for(const f of contentFiles){
 try{load(f)}catch(error){console.error('FAILED to load '+f+': '+error.message)}
}
const run=code=>vm.runInContext(code,context);
run('sfxState.rate='+(flags.rate==='44100'?44100:32000));
let names=run('sfxNames('+(flags.legacy?'true':'false')+')');
if(filter)names=names.filter(n=>filter.test(n));
function prefixOf(name){
 const m=name.match(/^([^./:_-]+)[./:_-]/);
 if(m)return m[1];
 const camel=name.match(/^[a-z0-9]+/);
 return camel?camel[0]:'misc';
}
function wav16(channels,rate){
 const n=channels[0].length,ch=channels.length,data=Buffer.alloc(44+n*ch*2);
 data.write('RIFF',0);data.writeUInt32LE(36+n*ch*2,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(ch,22);
 data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*ch*2,28);data.writeUInt16LE(ch*2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(n*ch*2,40);
 let o=44;
 for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const v=Math.max(-1,Math.min(1,channels[c][i]));data.writeInt16LE(Math.round(v*32767),o);o+=2}
 return data;
}
fs.mkdirSync(outDir,{recursive:true});
const dsp=run('dsp'),rows=[],problems=[];
const db=x=>20*Math.log10(Math.max(1e-9,x));
const t0=Date.now();
sandbox.__tool={names};
for(const name of names){
 const spec=run('sfxSpecOf('+JSON.stringify(name)+')');
 if(!spec)continue;
 const variants=Math.min(spec.variants,flags.variants?Number(flags.variants):spec.variants);
 const bus=spec.legacy?'legacy':spec.bus,prefix=prefixOf(name),dir=path.join(outDir,bus,prefix);
 fs.mkdirSync(dir,{recursive:true});
 for(let v=0;v<variants;v++){
  const started=process.hrtime.bigint();
  let result;
  try{result=run('sfxSynth('+JSON.stringify(name)+','+v+')')}catch(error){problems.push(name+' v'+v+': synth threw '+error.message);continue}
  const ms=Number(process.hrtime.bigint()-started)/1e6;
  const {channels,rate,rawPeak,bad}=result;
  const rate0=dsp.rate;dsp.rate=rate;
  const sig=channels.length>1?channels:channels[0];
  const peak=dsp.peak(sig),rms=dsp.rms(sig),centroid=dsp.centroid(sig);dsp.rate=rate0;
  const seconds=channels[0].length/rate;
  fs.writeFileSync(path.join(dir,name.replace(/[^\w.-]/g,'_')+'.v'+v+'.wav'),wav16(channels,rate));
  const row={name,variant:v,bus,priority:spec.priority,seconds,peakDb:db(peak),rmsDb:db(rms),centroid,rawPeak,bad,ms,loop:!!spec.loop,channels:channels.length};
  rows.push(row);
  if(bad)problems.push(name+' v'+v+': '+bad+' non-finite samples');
  if(rawPeak>1.0)problems.push(name+' v'+v+': clips before limiting (raw peak '+rawPeak.toFixed(2)+')');
  if(rawPeak<1e-4)problems.push(name+' v'+v+': silent');
  else if(row.rmsDb<-50&&!spec.loop)problems.push(name+' v'+v+': very quiet (RMS '+row.rmsDb.toFixed(1)+' dBFS)');
  if(seconds>8)problems.push(name+' v'+v+': long ('+seconds.toFixed(1)+' s)');
 }
}
const pad=(s,n)=>String(s).padEnd(n),num=(x,d=1)=>x.toFixed(d).padStart(7);
const lines=['Beluga SFX render report  '+new Date().toISOString(),'sounds: '+names.length+'  files: '+rows.length+'  folder: '+outDir,'',
 pad('name',36)+pad('v',3)+pad('bus',7)+'  peak dB  rms dB   secs   centroid  rawPeak  ms'];
for(const r of rows)lines.push(pad(r.name,36)+pad(r.variant,3)+pad(r.bus,7)+num(r.peakDb)+num(r.rmsDb)+num(r.seconds,2)+num(r.centroid,0)+num(r.rawPeak,2)+num(r.ms,0)+(r.loop?'  loop':'')+(r.rawPeak>1?'  CLIP':''));
const byBus={};for(const r of rows){const b=byBus[r.bus]=byBus[r.bus]||{n:0,sec:0,rms:0};b.n++;b.sec+=r.seconds;b.rms+=r.rmsDb}
lines.push('','Per bus:');for(const [b,v] of Object.entries(byBus))lines.push('  '+pad(b,8)+v.n+' files, '+v.sec.toFixed(1)+' s, mean RMS '+(v.rms/v.n).toFixed(1)+' dBFS');
const loud=[...rows].sort((a,b)=>b.rmsDb-a.rmsDb);
lines.push('','Loudest (RMS): '+loud.slice(0,5).map(r=>r.name+' '+r.rmsDb.toFixed(1)).join(', '),'Quietest (RMS): '+loud.slice(-5).map(r=>r.name+' '+r.rmsDb.toFixed(1)).join(', '));
const slow=[...rows].sort((a,b)=>b.ms-a.ms).slice(0,5);
lines.push('Slowest synth: '+slow.map(r=>r.name+' '+r.ms.toFixed(0)+' ms').join(', '));
lines.push('','Problems ('+problems.length+'):',...problems.map(s=>'  '+s));
fs.writeFileSync(path.join(outDir,'report.txt'),lines.join('\n')+'\n');
console.log('Rendered '+rows.length+' files for '+names.length+' sounds in '+((Date.now()-t0)/1000).toFixed(1)+' s into '+outDir);
for(const [b,v] of Object.entries(byBus))console.log('  '+pad(b,8)+v.n+' files, '+v.sec.toFixed(1)+' s, mean RMS '+(v.rms/v.n).toFixed(1)+' dBFS');
console.log('  problems: '+problems.length+(problems.length?'\n    '+problems.slice(0,15).join('\n    '):''));
console.log('  report: '+path.join(outDir,'report.txt'));
