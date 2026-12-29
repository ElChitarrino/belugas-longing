'use strict';
// Offline cache and loading screen contract: the service worker must precache
// every shipped file, the page must register it, and the loading overlay must
// be driven by every stage it waits for.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const dist=path.join(__dirname,'..','dist');
const read=f=>fs.readFileSync(path.join(dist,f),'utf8');
const walk=(dir,base='')=>fs.readdirSync(path.join(dist,dir)).flatMap(name=>{
 const rel=path.posix.join(base,name),full=path.join(dist,dir,name);
 return fs.statSync(full).isDirectory()?walk(path.join(dir,name),rel):[rel];
});
const sw=read('sw.js');
new vm.Script(sw,{filename:'sw.js'});
const core=JSON.parse(sw.match(/const CORE=(\[[\s\S]*?\]);/)[1].replace(/'/g,'"'));
const shipped=walk('').filter(f=>!/^(ROADMAP\.md|sw\.js)$/.test(f)&&!f.endsWith('.DS_Store'));
const missing=shipped.filter(f=>!core.includes(f)),stale=core.filter(f=>f!=='./'&&!shipped.includes(f));
assert.deepStrictEqual(missing,[],'files missing from the service worker precache: '+missing);
assert.deepStrictEqual(stale,[],'precache lists files that do not exist: '+stale);
assert.strictEqual(new Set(core).size,core.length,'duplicate precache entries');
assert(/const CACHE='beluga-v\d+-\d+'/.test(sw),'versioned cache name');
const manifest=JSON.parse(read('manifest.webmanifest'));
assert(manifest.name&&manifest.start_url&&manifest.icons.length,'manifest fields');
for(const icon of manifest.icons)assert(fs.existsSync(path.join(dist,icon.src)),'manifest icon '+icon.src);
const html=read('index.html');
assert(html.includes('rel="manifest"'),'manifest link');
assert(html.includes("register('sw.js')"),'service worker registration');
// Every stage the overlay waits for has a matching mark() call.
for(const stage of ['scripts','cover','model','frame'])assert(new RegExp('__boot\\.mark\\([\'"]'+stage+'[\'"]\\)|api\\.mark\\([\'"]'+stage+'[\'"]\\)').test(html),'boot stage '+stage);
assert(/z-index:(\d+);max-width/.test(html)&&+html.match(/z-index:(\d+);max-width/)[1]>+html.match(/#boot\{[^}]*z-index:(\d+)/)[1],'error banner must sit above the loading overlay');
// The shared-state scripts must stay synchronous and ordered.
assert(!/<script src="(?:abyss|choir|mote|src\/[^"]+)"[^>]*(async|defer)/.test(html),'game scripts must not be async/defer');
console.log('Passed offline precache ('+core.length+' files), manifest, registration and loading stages');
