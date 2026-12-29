'use strict';
// German dictionary integrity. A JS object literal silently keeps the last of
// two equal keys, so duplicates are checked in the source text itself.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.join(__dirname,'..','dist');
const ui=fs.readFileSync(path.join(dist,'src/ui.js'),'utf8');
const body=ui.slice(ui.indexOf('const german={'),ui.indexOf('const originalUi'));
const german=vm.runInNewContext('('+body.replace('const german=','').trim().replace(/;$/,'')+')');
const keys=Object.keys(german);
assert(keys.length>=500,'dictionary has its existing entries');
// Count key occurrences per line: a key is a quoted string followed by a colon.
const seen=new Map();
for(const m of body.matchAll(/(?:^|[,{\n])\s*("(?:[^"\\\n]|\\.)*")\s*:/g)){
 const k=JSON.parse(m[1]).toLowerCase();seen.set(k,(seen.get(k)||0)+1);
}
const duplicates=[...seen].filter(([,n])=>n>1).map(([k])=>k);
assert.deepEqual(duplicates,[],'duplicate dictionary keys: '+duplicates.join(' | '));
const lower=new Set();
for(const k of keys){
 const v=german[k];
 assert.equal(typeof v,'string',k);assert(v.trim().length>0,'empty translation for '+k);
 assert(!/undefined|\[object/.test(v),'bad value for '+k);
 assert.equal(/^\s/.test(k),/^\s/.test(v),'leading space must match for '+JSON.stringify(k));
 assert.equal(/\s$/.test(k),/\s$/.test(v),'trailing space must match for '+JSON.stringify(k));
 assert(!lower.has(k.toLowerCase()),'case-insensitive duplicate '+k);lower.add(k.toLowerCase());
}
// The language switch must honour an explicit English choice on a German browser.
assert(/saved\.language==="de"\|\|saved\.language==="en"/.test(ui),'saved language choice is honoured');
console.log('Passed German dictionary: '+keys.length+' entries, no duplicates, fragment spacing preserved');
