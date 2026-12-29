'use strict';
// HUD fit: the overlay canvas (labels, world markers, enemy bars, edge arrows) is laid out in CSS pixels, but its
// buffer is up to 2x the CSS size on dense displays and below 1x when the quality governor lowers renderScale.
// Before this fix a Retina window drew all of it at half size and let markers sit behind the DOM HUD at the edge.
// enterUiSpace/leaveUiSpace (presentation.js) must put width/height/focal and the overlay transform in CSS space
// for the duration of the overlay pass, then restore the buffer values exactly.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const html=read('index.html'),pres=read('src/presentation.js'),css=read('instruments.css');

// ---- Source facts ----
assert(/function enterUiSpace\(\)/.test(pres)&&/function leaveUiSpace\(/.test(pres),'ui space helpers exist');
const renderSrc=pres.slice(pres.indexOf('function render(){'));
assert(/const uiSpace=enterUiSpace\(\);\s*try\{[\s\S]*if\(mode==='play'\)\{[\s\S]*drawMarkers\(\)[\s\S]*\}finally\{leaveUiSpace\(uiSpace\)\}/.test(renderSrc),
 'the play-mode overlay pass runs inside enterUiSpace with a finally that restores the buffer globals');
assert(renderSrc.indexOf('enterUiSpace()')>renderSrc.indexOf('renderer.draw();ctx=overlay2d'),'ui space starts after the 3D draw, on the overlay');
assert(/\.hc #hud \.box|#hud \.vitals/.test(css),'sanity: HUD css present');
assert(/<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/.test(html),'viewport meta');
assert(/canvas\{display:block;width:100%;height:100%/.test(html),'canvas fills the page in CSS pixels');

// ---- Behaviour ----
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const calls=[];overlay2d.setTransform=(...a)=>calls.push(a);
const keep={renderer,ctx,width,height,focal};
renderer={};ctx=overlay2d;
const probe=[10,20,30];
const project=()=>{Object.assign(p,{x:0,y:20,z:0});cam.x=0;cam.y=20;cam.z=-10;viewYaw=0;return onScreen(...probe)};
const cases=[[2,1280,720],[1.5,1280,720],[1.944,1440,900],[.65,1440,900],[1,1440,900]];
for(const [k,cssW,cssH] of cases){
 canvas.clientWidth=cssW;canvas.clientHeight=cssH;
 width=Math.round(cssW*k);height=Math.round(cssH*k);focal=Math.min(height*.75,width*1.05);
 const bufW=width,bufH=height,bufF=focal,bufMark=project();calls.length=0;
 const saved=enterUiSpace();
 if(k===1){assert.equal(saved,null,'no work at 1x');assert.equal(calls.length,0);assert.equal(width,bufW);continue;}
 assert(saved,'enters ui space at '+k+'x');
 const kk=bufW/cssW;
 assert(Math.abs(width-cssW)<1e-6&&Math.abs(height-bufH/kk)<1e-6,'width/height are CSS-sized at '+k+'x');
 assert(Math.abs(focal-bufF/kk)<1e-6,'focal follows');
 assert.deepEqual(calls[0].map(v=>Math.round(v*1e6)/1e6),[kk,0,0,kk,0,0].map(v=>Math.round(v*1e6)/1e6),'overlay carries the buffer/CSS transform');
 const mark=project();
 assert(Math.abs(mark[0]*kk-bufMark[0])<1e-6&&Math.abs(mark[1]*kk-bufMark[1])<1e-6,'a world point lands on the same pixel once the transform is applied');
 // edge markers keep their design margins in CSS pixels
 const behind=markerScreen({x:0,y:20,z:-80});
 assert(behind.x>=34-1e-6&&behind.x<=width-34+1e-6&&behind.y>=116-1e-6&&behind.y<=height-64+1e-6,'edge markers keep a 34/116/64 css px margin at '+k+'x');
 leaveUiSpace(saved);
 assert.equal(width,bufW);assert.equal(height,bufH);assert.equal(focal,bufF,'buffer globals restored');
 assert.deepEqual(calls[calls.length-1],[1,0,0,1,0,0],'transform reset');
}
// software path and missing layout leave everything alone
renderer=null;canvas.clientWidth=1280;width=2560;height=1440;focal=1080;calls.length=0;
assert.equal(enterUiSpace(),null);assert.equal(width,2560);
renderer={};canvas.clientWidth=0;assert.equal(enterUiSpace(),null,'unlaid-out canvas is ignored');
canvas.clientWidth=1300;canvas.clientHeight=900;
Object.assign(globalThis,{});
({renderer,ctx,width,height,focal}=keep);
}`,sandbox);
console.log('Passed HUD fit: overlay canvas is drawn in CSS pixels at 0.65x, 1.5x and 2x buffer density');
