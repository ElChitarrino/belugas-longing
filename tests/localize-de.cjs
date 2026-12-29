'use strict';
// German localizer: English dictionary keys must not match inside German words (umlauts are letters).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
function load(settings){
 const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
 sandbox.global=sandbox;
 vm.runInContext('const nop='+env+(settings?";saved['beluga-settings']=JSON.stringify("+JSON.stringify(settings)+");":''),sandbox);
 for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g)){
  if(!fs.existsSync(path.join(__dirname,'../dist',file))){console.warn('skipping missing '+file);continue;}
  vm.runInContext(read(file),sandbox,{filename:file});
 }
 return sandbox;
}

const sandbox=load();
vm.runInContext(`(()=>{
preferences.language='de';
// Words that used to break: 'ne' -> 'NO' in grüne/Töne, 'use' -> 'Benutzen' in Gehäuse.
for(const word of ['Töne','Gehäuse','grüne','Leitung in Grün','Hülle','Lösung','Käse','Größe','Äste','Übung','Schüsse','Fußnote','Büsche'])
 assert.equal(localize(word),word,'German word survives localize: '+word);
for(const sentence of ['Die grüne Leitung gehört zur Lösung.','Töne und Gehäuse'])
 assert.equal(localize(sentence),sentence,'German sentence survives: '+sentence);
// English still translates, and is idempotent on its own output.
const en='Settings',de1=localize(en);
assert.notEqual(de1,en,'English UI text is still translated');
assert.equal(localize(de1),de1,'translating twice changes nothing');
preferences.language='en';
assert.equal(localize('Töne'),'Töne','English mode does nothing');
})()`,sandbox);
console.log('Passed German localizer: umlaut words are not rewritten, English still translates, idempotent');
