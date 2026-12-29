'use strict';
// Loading gate for the baked materials (textures.js loadGate/preload/progress, glue in renderer.js, session.js, loop.js,
// audio.js, input.js, index.html). The gate logic is pure (injected clock and callbacks), so every path is checked here:
// nothing to load, ready before the overlay shows, slow load, ready right after the overlay shows (minimum time),
// timeout, failed files, a throwing status, cancel, and frames that stop. The glue is checked by source.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const dist=path.join(__dirname,'..','dist'),read=f=>fs.readFileSync(path.join(dist,f),'utf8');
const loader=read('src/textures.js');
const load=(globals={})=>{const c=vm.createContext(Object.assign({setTimeout,clearTimeout,setInterval,clearInterval},globals));vm.runInContext(loader+';this.textures=textures;',c);return c.textures};
const flush=(ms=5)=>new Promise(r=>setTimeout(r,ms));

// A scripted environment: time advances only when the test says so.
function rig(opts={},status){
 const log=[],r={t:0,shown:false,bar:null,released:null,timers:[],log};
 const deps={
  now:()=>r.t,later:(fn,ms)=>{r.timers.push({fn,at:r.t+ms});return r.timers.length},
  needed:()=>opts.needed!==false,
  status:status||(()=>({ready:false,progress:.5})),
  show:on=>{r.shown=on;log.push('show:'+on)},progress:f=>{r.bar=f},release:why=>{r.released=why;log.push('release:'+why)},
 };
 r.gate=load().loadGate(deps);
 r.advance=(ms,step=16)=>{for(let i=0;i<ms;i+=step){r.t+=step;r.gate.tick();for(const t of r.timers.slice())if(t.at<=r.t&&!t.done){t.done=true;t.fn()}}};
 return r;
}

(async()=>{
// 1. Nothing to load (Performance quality, no WebGL): no hold, no overlay, and it never holds again.
{
 const r=rig({needed:false});
 assert.strictEqual(r.gate.begin(),false);assert.strictEqual(r.gate.holding,false);assert.deepStrictEqual(r.log,[]);
 assert.strictEqual(r.gate.reason,'skipped');
}
// 2. Ready within a few frames: held, but the overlay never appears (the common case when preload ran at page load).
{
 let frames=0;const r=rig({}, ()=>({ready:++frames>=4,progress:.9}));
 assert.strictEqual(r.gate.begin(),true);assert.strictEqual(r.gate.holding,true);
 r.advance(200);
 assert.strictEqual(r.released,'ready');assert.strictEqual(r.gate.holding,false);assert(!r.log.includes('show:true'),'no flash of the overlay');
 assert.strictEqual(r.gate.begin(),false,'once passed the gate does not hold again in this session');
 r.gate.reset();frames=0;assert.strictEqual(r.gate.begin(),true,'reset (new GL context) holds again');
}
// 3. Slow load: the overlay appears after showAfter (150 ms), progress is forwarded and clamped, release when ready.
{
 let ready=false;const r=rig({}, ()=>({ready,progress:ready?1:1.7}));
 r.gate.begin();r.advance(100);assert.strictEqual(r.shown,false,'not shown before 150 ms');
 r.advance(100);assert.strictEqual(r.shown,true,'shown after 150 ms');assert.strictEqual(r.bar,1,'progress is clamped to 1');
 r.advance(800);assert.strictEqual(r.released,null,'still holding');
 ready=true;r.advance(32);assert.strictEqual(r.released,'ready');assert.strictEqual(r.shown,false);
 assert.deepStrictEqual(r.log.filter(x=>x.startsWith('show')||x.startsWith('release')),['show:true','show:false','release:ready']);
}
// 4. Ready just after the overlay appeared: it stays at least 400 ms.
{
 let ready=false;const r=rig({}, ()=>({ready,progress:.5}));
 r.gate.begin();r.advance(160);assert.strictEqual(r.shown,true);const shownAt=r.t;
 ready=true;r.advance(160);assert.strictEqual(r.released,null,'held until the minimum display time has passed');
 r.advance(300);assert.strictEqual(r.released,'ready');assert(r.t-shownAt>=400,'overlay was visible for '+(r.t-shownAt)+' ms');
}
// 5. Timeout: never ready (file hangs): release after 8 s with reason timeout, overlay hidden, no soft-lock, not held again.
{
 const r=rig({}, ()=>({ready:false,progress:.3}));
 r.gate.begin();r.advance(7900);assert.strictEqual(r.released,null);
 r.advance(200);assert.strictEqual(r.released,'timeout');assert.strictEqual(r.gate.holding,false);assert.strictEqual(r.shown,false);
 assert.strictEqual(r.gate.begin(),false,'a timed-out gate is passed: the game runs with the fallback shader path');
}
// 6. Frames stop (hidden tab, lost context): the safety timer still enforces the timeout.
{
 const r=rig({}, ()=>({ready:false,progress:0}));
 r.gate.begin();r.t=8200;for(const t of r.timers)t.fn();
 assert.strictEqual(r.released,'timeout');
}
// 7. A throwing status or throwing UI callbacks must never trap the player.
{
 const r=rig({}, ()=>{throw Error('boom')});r.gate.begin();r.advance(50);assert.strictEqual(r.released,'ready','a broken status counts as ready');
 const bad=load().loadGate({now:()=>0,needed:()=>{throw Error('x')},status:()=>({ready:true}),show(){},progress(){},release(){}});
 assert.strictEqual(bad.begin(),false,'a throwing needed() skips the gate');
}
// 8. Cancel (player opened the menu again) leaves without a release and hides the overlay; the next Start holds again.
{
 const r=rig({}, ()=>({ready:false,progress:.2}));
 r.gate.begin();r.advance(200);assert.strictEqual(r.shown,true);r.gate.cancel();
 assert.strictEqual(r.gate.holding,false);assert.strictEqual(r.shown,false);assert.strictEqual(r.released,null);
 assert.strictEqual(r.gate.begin(),true);
}
// 9. preload(): resolves with ready/failed counts, tolerates 404s, hangs and a missing fetch, reports progress.
{
 const ok=load({fetch:()=>Promise.resolve({ok:true,blob:()=>Promise.resolve({})}),createImageBitmap:()=>Promise.resolve({width:512,height:512})});
 const seen=[];const p=await ok.preload((n,t)=>seen.push([n,t]),2000);
 assert.strictEqual(p.ready,ok.NAMES.length);assert.strictEqual(p.failed,0);assert.strictEqual(p.settled,p.total);
 assert(seen.length&&seen.at(-1)[0]===ok.NAMES.length,'progress reaches the total');
 const missing=load({fetch:()=>Promise.resolve({ok:false,status:404})});
 const q=await missing.preload(null,2000);assert.strictEqual(q.failed,missing.NAMES.length);assert.strictEqual(q.settled,q.total,'failed files count as settled so the gate does not wait for them');
 const none=load({});const n=await none.preload(null,2000);assert.strictEqual(n.settled,n.total,'no fetch: settled at once');
 const hang=load({fetch:()=>new Promise(()=>{})});const t0=Date.now();const h=await hang.preload(null,60);
 assert(Date.now()-t0<1000&&h.settled===0&&h.loading===hang.NAMES.length,'a hanging download ends at the preload timeout');
 // decode failure (WebP unsupported): the file settles as failed
 const nodecode=load({fetch:()=>Promise.resolve({ok:true,blob:()=>Promise.resolve({})}),createImageBitmap:()=>Promise.reject(Error('decode'))});
 const d=await nodecode.preload(null,2000);assert.strictEqual(d.failed,nodecode.NAMES.length);
}
// 10. Glue, by source: the gate is wired at every entry from the menu, freezes the simulation, keeps audio and input quiet.
{
 const session=read('src/session.js'),loop=read('src/loop.js'),audio=read('src/audio.js'),input=read('src/input.js'),renderer=read('src/renderer.js'),html=read('index.html'),ui=read('src/ui.js');
 assert(/if\(previous==='menu'&&typeof loadGate!=='undefined'&&loadGate\)loadGate\.begin\(\)/.test(session),'overlay("play") from the menu begins the hold (New voyage, Continue, tutorial)');
 assert(session.indexOf('loadGate.begin()')<session.indexOf('tutorialBegin()'),'the hold starts before the tutorial and the voyage cinema');
 assert(/if\(next!=='play'&&typeof loadGate!=='undefined'&&loadGate\)loadGate\.cancel\(\)/.test(session),'leaving play cancels the hold');
 assert(/loadGate\.holding\)\{loadGate\.tick\(\);render\(\);last=0;requestAnimationFrame\(frame\);return;\}/.test(loop),'loop draws only while held');
 assert(loop.indexOf('loadGate.holding')<loop.indexOf('adaptQuality(elapsed)')&&loop.indexOf('loadGate.holding')<loop.indexOf('time+=dt'),'no quality adaptation, clock or update while held');
 assert((audio.match(/loadGate&&loadGate\.holding/g)||[]).length===2,'both ambience gate openings respect the hold');
 assert(/loadGate&&loadGate\.holding\)\{if\(supported\.has\(e\.code\)\)e\.preventDefault\(\);return;\}/.test(input),'keyboard input is ignored while held');
 assert(/release\(\)\{if\(typeof keys!=='undefined'\)keys\.clear\(\)\}/.test(renderer),'keys pressed behind the overlay are dropped on release');
 assert(/textures\.preload\(null,8000\)/.test(renderer)&&/preferences\.quality!=='fast'/.test(renderer.slice(renderer.indexOf('function enableRenderer'))),'downloads start at page load, never on Performance');
 assert(/needed:\(\)=>!!renderer&&!!renderer\.warmMaterials&&renderer\.stats\.matTextures&&preferences\.quality!=='fast'&&!economy/.test(renderer),'Performance, economy and software rendering skip the gate');
 assert(/mode==='menu'&&typeof render==='function'\)try\{render\(\)\}catch/.test(renderer),'one warm-up draw behind the title screen');
 assert(/timeout:8000/.test(loader),'8 s hard timeout');
 assert(/id="loadGate" hidden/.test(html)&&/id="loadBar"/.test(html)&&/id="loadText"/.test(html),'overlay markup exists and starts hidden');
 assert(/#loadGate\[hidden\]\{display:none\}/.test(html)&&/prefers-reduced-motion:reduce\)\{#loadGate img\{animation:none\}#loadGate,#loadGate \.rail i\{transition:none\}/.test(html),'hidden state and reduced motion are styled');
 assert(/"Loading the sea…":"Das Meer wird geladen …"/.test(ui),'German text');
 // the page-load overlay keeps its four boot marks (tests/startup.cjs covers the order)
 for(const m of ['scripts','frame'])assert(html.includes('__boot.mark("'+m+'")'),'boot mark '+m);
}
console.log('Passed loading gate: no-op, fast, slow, minimum display, timeout, stalled frames, broken status, cancel, preload failures, glue');
})().catch(e=>{console.error(e);process.exit(1)});
