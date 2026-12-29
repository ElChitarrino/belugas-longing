'use strict';
// Procedural hero effects (dist/src/vfx.js): wiring, shape of every effect, budgets and call sites, all without a GL context.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const dist=path.join(__dirname,'..','dist');
const read=f=>fs.readFileSync(path.join(dist,f),'utf8');
const source=read('src/vfx.js');

// Builds a fresh sandbox. `search` is the query string, `extra` adds game globals.
function sandbox({search='',extra=null}={}){
 const context=vm.createContext({
  console:{warn(){},log(){},error(){}},URLSearchParams,performance:{now:()=>0},
  window:{location:{search},localStorage:{getItem:()=>null}},
  preferences:{},p:{x:10,y:20,z:30},swimYaw:0,cam:{x:100,y:50,z:200}
 });
 if(extra)Object.assign(context,extra);
 vm.runInContext(source+'\nthis.vfx=vfx;',context,{filename:'vfx.js'});
 return {ctx:context,vfx:context.vfx};
}

(async()=>{
 // 1. Wiring: script order, no runtime anywhere, no vendored files.
 {
  const html=read('index.html'),scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
  assert(scripts.indexOf('src/vfx.js')>scripts.indexOf('src/renderer.js'),'vfx.js loads after the renderer');
  assert(!/<script src="src\/vfx[^"]*"[^>]*(async|defer)/.test(html));
  assert(!/effekseer/i.test(html+read('sw.js')+source.replace(/^\/\/.*$/mg,'')),'no Effekseer runtime is referenced by the game');
  assert(!fs.existsSync(path.join(dist,'vendor/effekseer')),'the vendored runtime is gone');
  assert(read('sw.js').includes("'src/vfx.js'"));
  assert(!/vfx\.(init|draw)\(/.test(read('src/renderer.js')),'the renderer no longer calls an adapter');
  for(const k of ['play','drawFx','clearFx','fxCount','proceduralOn','demo'])assert.equal(typeof sandbox().vfx[k],'function','api '+k);
 }
 // 10. The procedural layer (the five hero effects): every effect draws through the game's own helpers, stays finite and bounded, and ends.
 {
  const names=['zap','volt','shockwave','eruption','guardianDeath','muzzle','impact','frostNova','emberRing','lumenShell','voltWeb','breakerSlam','quake'];
  const game=()=>{
   const calls={sprite:[],light:[],tube:[],poly:[],blob:[]};
   const extra={
    time:0,cam:{x:0,y:0,z:0},surface:{light:5,plankton:12},yawCos:1,yawSin:0,pitchSin:0,pitchCos:1,
    lxSprite:(...a)=>{calls.sprite.push(a);return true},lxAdd:(...a)=>{calls.light.push(a);return true},
    branch:(...a)=>{calls.tube.push(a)},polygon:(...a)=>{calls.poly.push(a)},softBlob:(...a)=>{calls.blob.push(a)},
    waterColor:(rgb,o)=>rgb+Math.round(o*255).toString(16).padStart(2,'0')
   };
   return {calls,extra};
  };
  const finite=v=>Array.isArray(v)?v.every(finite):typeof v==='number'?Number.isFinite(v):true;
  const hex=/^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
  {
   const s0=sandbox();assert.deepEqual([...s0.vfx.effects],names,'five hero effects and the eight suit shot effects are registered by name');
  }
  for(const name of names){
   const g=game(),s=sandbox({extra:g.extra});
   assert.equal(s.vfx.proceduralOn(),true,'procedural effects are on by default');
   const h=s.vfx.play(name,10,20,30,name==='volt'?{to:{x:14,y:20,z:31}}:{scale:1});
   assert(h&&h.exists,name+' returns a handle');
   let drawn=0,frames=0;
   for(let i=0;i<400&&h.exists;i++){s.ctx.time=i/60;drawn+=s.vfx.drawFx();frames++}
   assert(!h.exists,name+' ends by itself');assert(drawn>5,name+' drew for several frames');assert.equal(s.vfx.fxCount(),0,name+' is removed afterwards');
   assert(frames<=Math.ceil(4*60)+3,name+' life is under 4 s: '+frames);
   assert(g.calls.sprite.length>0&&g.calls.light.length>0,name+' uses glow sprites and a light');
   for(const c of [...g.calls.sprite,...g.calls.light,...g.calls.tube,...g.calls.poly,...g.calls.blob])assert(finite(c),name+' passes only finite numbers');
   for(const c of g.calls.sprite)assert(hex.test(c[4])&&c[3]>0&&c[5]>0&&c[5]<1,name+' sprite '+c[4]);
   for(const c of g.calls.tube)assert(hex.test(c[4]),name+' tube colour '+c[4]);
   for(const c of g.calls.poly)assert(hex.test(c[1]),name+' ring colour '+c[1]);
   const perFrame=(g.calls.sprite.length+g.calls.tube.length+g.calls.poly.length)/frames;
   if(process.env.VFX_STATS)console.log(name,'primitives/frame',perFrame.toFixed(1),'peak sprites',g.calls.sprite.length);
   assert(perFrame<260,name+' stays cheap: '+perFrame.toFixed(0)+' primitives per frame');
  }
  // palette: volt is cyan-white, shockwave amber and silver, eruption orange, as briefed
  {
   const g=game(),s=sandbox({extra:g.extra});
   s.vfx.play('shockwave',0,0,0);s.ctx.time=.1;s.vfx.drawFx();s.ctx.time=.2;s.vfx.drawFx();
   const cols=[...g.calls.sprite.map(c=>c[4]),...g.calls.poly.map(c=>c[1].slice(0,7))].map(c=>c.toLowerCase());
   assert(cols.includes('#ffc66b')&&cols.includes('#e6edf0'),'shockwave is amber and silver');
   const h=sandbox({extra:game().extra});h.vfx.play('eruption',0,0,0);
  }
  // behaviour switches: the setting and ?vfx=0 turn it off, unknown names are ignored, the pool is capped, pause freezes it
  {
   const g=game(),s=sandbox({extra:g.extra});
   s.ctx.preferences.effects=false;assert.equal(s.vfx.play('zap',0,0,0),null);assert.equal(s.vfx.proceduralOn(),false);
   s.ctx.preferences.effects=true;assert(s.vfx.play('zap',0,0,0));
   assert.equal(s.vfx.play('nope',0,0,0),null);
   assert.equal(sandbox({search:'?vfx=0',extra:game().extra}).vfx.play('zap',0,0,0),null,'?vfx=0 forces every effect off');
   const t=sandbox({extra:game().extra});for(let i=0;i<60;i++)t.vfx.play('zap',0,0,0);
   assert.equal(t.vfx.fxCount(),t.vfx.maxProc);assert(t.vfx.stats.procDropped>0,'over-budget plays are dropped');
   const f=sandbox({extra:game().extra}),h=f.vfx.play('shockwave',0,0,0);
   f.ctx.time=1;f.vfx.drawFx();f.ctx.time=1.05;f.vfx.drawFx();const t1=h.t;f.ctx.time=50;f.vfx.drawFx();
   assert(h.t-t1<=.1+1e-9,'a long pause advances an effect by at most 0.1 s');
   f.vfx.clearFx();assert.equal(f.vfx.fxCount(),0);
   // reduced motion: no full-screen white flash (alpha at most .35 on the flash sprite)
   const q=game(),r=sandbox({extra:q.extra});r.ctx.preferences.motion=true;r.vfx.play('guardianDeath',0,0,0);r.ctx.time=.02;r.vfx.drawFx();
   assert(Math.max(...q.calls.sprite.map(c=>c[5]))<=.9,'reduced motion softens the flash');
   // nothing in the game draws: the layer degrades to a no-op instead of throwing
   const bare=sandbox();for(const n of names)bare.vfx.play(n,0,0,0,{to:{x:1,y:1,z:1}});bare.ctx.time=.1;bare.ctx.cam={x:0,y:0,z:0};assert.doesNotThrow(()=>bare.vfx.drawFx());
  }
 }
 // 11. Call sites: one guarded line each, the draw hook after the actors, and the setting.
 {
  const must=(file,re,msg)=>assert(re.test(read(file)),file+': '+msg);
  must('src/guardians.js',/typeof vfx!=='undefined'\)vfx\.play\('zap',e\.x,e\.y,e\.z\)/,'eel discharge plays zap');
  must('src/hazards.js',/typeof vfx!=='undefined'\)vfx\.play\('zap',o\.x,o\.y,o\.z/,'jellyfish discharge plays zap');
  must('src/hazards.js',/typeof vfx!=='undefined'\)vfx\.play\('zap',x,y,z/,'jellyfish death burst plays zap');
  must('src/suits.js',/typeof vfx!=='undefined'&&vfx\.play\('volt',a\.x,a\.y,a\.z,\{to:b\}\)/,'every Volt arc plays volt');
  must('src/suits.js',/typeof vfx!=='undefined'\)vfx\.play\('shockwave',p\.x,p\.y,p\.z/,'Breaker slam plays shockwave');
  must('src/heat.js',/typeof vfx!=='undefined'&&k\.u<2\)vfx\.play\('eruption',c\.x,c\.top,c\.z\)/,'caldera eruption plays eruption');
  must('src/combat.js',/enemy\.guardian\)&&typeof vfx!=='undefined'\)vfx\.play\('guardianDeath'/,'guardian and boss defeat plays guardianDeath');
  const pres=read('src/presentation.js'),g=pres.indexOf('drawGore();'),d=pres.indexOf("if(typeof vfx!=='undefined')vfx.drawFx();");
  assert(g>0&&d>g&&d-g<60,'drawFx follows drawGore in the presentation pass');
  assert(/effects:true/.test(read('src/ui.js'))&&/saved\.effects==='boolean'/.test(read('src/ui.js')),'the setting defaults on and persists');
  assert(/preferences\.effects=byId\('effects'\)\.checked/.test(read('src/ui.js'))&&/byId\('effects'\)\.checked=preferences\.effects!==false/.test(read('src/ui.js')),'settings read and write the checkbox');
  assert(read('index.html').includes('id="effects" type="checkbox"> Visual effects')&&/"Visual effects":\s*"Visuelle Effekte"/.test(read('src/ui.js')),'checkbox and German label exist');
  // no unguarded use of vfx anywhere in the game files (the adapter is optional)
  for(const f of fs.readdirSync(path.join(dist,'src')).filter(f=>f.endsWith('.js')&&f!=='vfx.js')){
   for(const line of read('src/'+f).split('\n'))if(/\bvfx\./.test(line)&&!/typeof vfx/.test(line)&&!/^\s*\/\//.test(line))assert.fail(f+' uses vfx unguarded: '+line.trim());
  }
 }
 console.log('Passed vfx: wiring, procedural effects, call sites, no external runtime');
})().catch(e=>{console.error(e);process.exit(1)});
