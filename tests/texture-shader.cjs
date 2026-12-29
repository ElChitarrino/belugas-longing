'use strict';
// Material textures in the fragment shader (docs/tools/material-maker.md, "In the game"). No GL is available in node,
// so this checks the contract by source and with a stub context: the renderer file still parses, the array sampler
// is declared and owns texture unit 7 alone, every texture path is behind a ready flag and the quality gate, the
// loader's layer order matches what the shader indexes, the atlas uploads only complete materials and restores GL
// state, and the whaler deck uses the wood code.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const dist=path.join(__dirname,'..','dist','src');
const renderer=fs.readFileSync(path.join(dist,'renderer.js'),'utf8'),loader=fs.readFileSync(path.join(dist,'textures.js'),'utf8');
const vessels=fs.readFileSync(path.join(dist,'vessels.js'),'utf8');

(async()=>{
// 1. The file must still parse (a stray backtick in a GLSL comment ends the template literal and kills the game).
new Function(renderer);
const frag=renderer.slice(renderer.indexOf('const fragment=`'));
const fragment=frag.slice(0,frag.indexOf('`;',16)+1);
assert(!/`[^`]*`[^`]*`/.test(fragment.slice(16).replace(/\$\{[^}]*\}/g,'')),'no backticks inside the fragment shader');

// 2. Declarations and units.
assert(/uniform highp sampler2DArray matTex;/.test(fragment),'matTex is a highp sampler2DArray');
assert(/uniform float matReady\[12\];/.test(fragment),'matReady flags declared');
assert(renderer.includes("'matTex','matReady'"),'uniform locations are looked up');
const units=[...renderer.matchAll(/gl\.uniform1i\(uniforms\.(\w+),(\d+)\)/g)].map(m=>[m[1],+m[2]]);
const byUnit=new Map();
for(const [name,unit] of units){if(byUnit.has(unit)&&byUnit.get(unit)!==name)assert.fail('texture unit '+unit+' used by '+byUnit.get(unit)+' and '+name);byUnit.set(unit,name)}
assert.strictEqual(byUnit.get(7),'matTex','matTex owns unit 7');
for(const [name,unit] of [['mineralVolume',3],['opaqueColor',4],['opaqueDepth',5],['relief',6]])assert.strictEqual(byUnit.get(unit),name,name+' keeps unit '+unit);
assert(/gl\.activeTexture\(gl\.TEXTURE7\);gl\.bindTexture\(gl\.TEXTURE_2D_ARRAY,matAtlas\.texture\)/.test(renderer),'atlas bound on unit 7 each frame');
assert(!/TEXTURE_2D_ARRAY/.test(renderer.replace(/gl\.activeTexture\(gl\.TEXTURE7\);gl\.bindTexture\(gl\.TEXTURE_2D_ARRAY,matAtlas\.texture\)/,'')),'no other binding of an array texture in the renderer');
assert(/\.atlasGL\(gl,7\)/.test(renderer),'loader uploads to the same unit 7');

// 3. Every sampling site is behind the ready flag; materials are only sampled when detail is on.
const uses=[...fragment.matchAll(/texture(?:Grad)?\(matTex/g)].map(m=>m.index);
assert(uses.length>=4,'matTex is sampled (albedo, normal, two caustics layers)');
for(const at of uses){
 const before=fragment.slice(Math.max(0,at-1400),at);
 assert(/matReady\[/.test(before)||/void matSample\(/.test(before.slice(-900)),'a matTex sample far from any matReady check at offset '+at);
}
// Seabed styles: one helper (matAdd) owns the call to matSample and returns early for an unready layer.
{
 const add=fragment.slice(fragment.indexOf('void matAdd('));
 assert(/if\(w<\.04\|\|matReady\[int\(layer\)\]<\.5\)return;\s*vec3 ta,tb;\s*matSample\(layer,/.test(add),'matSample runs only for a ready layer with weight');
 const callers=[...fragment.matchAll(/matAdd\(\d+\.,/g)];
 assert(callers.length>=5,'all material layers go through matAdd');
 for(const call of callers){
  const before=fragment.slice(Math.max(0,call.index-3200),call.index);
  assert(/if\(detail>\.1&&depth<64\.\)/.test(before),'matAdd runs only with detail on and inside the fade distance');
 }
 assert(!/matSample\(layer,mean/.test(fragment.replace(add.slice(0,add.indexOf(' vec4 weather')),'')),'no other direct matSample call');
}
assert(/if\(matReady\[10\]>\.5\)\{/.test(fragment),'the baked caustics network replaces the line term only when ready');
assert(/float line=width\*width\/\(width\*width\+edge\*edge\);\n  if\(matReady\[10\]/.test(fragment),'procedural sunWeb line stays as the fallback');
assert(/if\(detail<\.1\)\{\n\s+vec2 flow=worldPoint\.xz\+worldPoint\.y\*\.32;/.test(fragment),'the Performance sine caustics are untouched');
assert(/fade=1\.-smoothstep\(26\.,64\.,depth\)/.test(fragment),'texture strength fades with distance');

// 4. Quality gate and neutral fallback on the CPU side.
assert(/const mt=matAtlas&&stats\.matTextures&&preferences\.quality!=='fast'&&!economy\?matAtlas:null;\s*gl\.uniform1fv\(uniforms\.matReady,mt\?mt\.update\(\):matOff\)/.test(renderer),
 'Performance and economy upload all-zero flags and never call update() (so nothing is downloaded)');
assert(/matOff=new Float32Array\(12\)/.test(renderer)&&/uniform1fv\(uniforms\.matReady,matOff\)/.test(renderer),'flags start at zero before the first frame');
assert(/typeof textures!=='undefined'&&textures\.atlasGL\?/.test(renderer),'renderer works without the loader');
assert(/matTextures:true/.test(renderer),'stats.matTextures A/B switch exists');

// 5. Loader contract: layer order matches the shader (albedo 2m, normal 2m+1, caustics 10).
const t=(()=>{const c=vm.createContext({});vm.runInContext(loader+';this.textures=textures;',c);return c.textures})();
assert.deepStrictEqual(Array.from(t.ATLAS),['seabed_sand_alb','seabed_sand_nrm','wet_basalt_alb','wet_basalt_nrm','coral_limestone_alb','coral_limestone_nrm','ship_hull_wood_alb','ship_hull_wood_nrm','rusted_iron_alb','rusted_iron_nrm','caustics_alb']);
for(const [layer,name] of [[0,'seabed_sand'],[2,'wet_basalt'],[4,'coral_limestone'],[6,'ship_hull_wood'],[8,'rusted_iron']])assert(t.ATLAS[layer].startsWith(name),'layer '+layer);
const layerIn=re=>{const m=fragment.match(re);assert(m,String(re));return +m[1]};
assert.strictEqual(layerIn(/matAdd\((\d+)\.,\$\{matMean\('seabed_sand'\)\},mix\(\.34,\.28,dry\)/),0,'sand layer');
assert.strictEqual(layerIn(/matAdd\((\d+)\.,\$\{matMean\('coral_limestone'\)\},\.3,\.5,\.38,wLim/),4,'limestone layer');
assert.strictEqual(layerIn(/matAdd\((\d+)\.,\$\{matMean\('wet_basalt'\)\},\.3,mix\(\.55,\.6,sandW\)/),2,'basalt layer');
assert.strictEqual(layerIn(/material>=1\.&&material<1\.5\)matAdd\((\d+)\./),8,'iron layer');
assert.strictEqual(layerIn(/material>1\.7&&material<1\.8\)matAdd\((\d+)\./),6,'wood layer');
for(const n of ['seabed_sand','wet_basalt','coral_limestone','ship_hull_wood','rusted_iron'])assert(t.info(n),'mean albedo for '+n);

// 6. Atlas upload with a stub GL: partial materials are not flagged, the wrong size is rejected, state is restored.
const calls=[];let unit='U',bound='B',flip='F',conv='C';
const gl={TEXTURE_2D_ARRAY:1,TEXTURE0:100,ACTIVE_TEXTURE:2,TEXTURE_BINDING_2D_ARRAY:3,UNPACK_FLIP_Y_WEBGL:4,UNPACK_PREMULTIPLY_ALPHA_WEBGL:5,UNPACK_COLORSPACE_CONVERSION_WEBGL:6,NONE:0,
 RGBA:7,RGBA8:8,UNSIGNED_BYTE:9,REPEAT:10,TEXTURE_WRAP_S:11,TEXTURE_WRAP_T:12,TEXTURE_MAG_FILTER:13,TEXTURE_MIN_FILTER:14,LINEAR:15,LINEAR_MIPMAP_LINEAR:16,
 createTexture:()=>({id:1}),deleteTexture(){},isContextLost:()=>false,
 getParameter:p=>p===2?unit:p===3?bound:p===4?flip:p===6?conv:false,
 activeTexture:u=>{unit=u},bindTexture:(a,b)=>{bound=b},pixelStorei:(k,v)=>{if(k===4)flip=v;if(k===6)conv=v},
 texStorage3D:(...a)=>calls.push(['storage',...a]),texParameteri(){},texParameterf(){},getExtension:()=>null,
 texSubImage3D:(tg,lv,x,y,layer,w,h,d,f,ty,img)=>calls.push(['sub',layer,w,h,img.width]),generateMipmap:()=>calls.push(['mip'])};
const images={};
const ctx=vm.createContext({fetch:url=>Promise.resolve({ok:true,blob:()=>Promise.resolve({name:url})}),
 createImageBitmap:blob=>Promise.resolve(images[blob.name]||{width:512,height:512})});
vm.runInContext(loader+';this.textures=textures;',ctx);
const T=ctx.textures,flush=()=>new Promise(r=>setTimeout(r,5));
assert.strictEqual(T.atlasGL({},7),null,'no atlas without texStorage3D');
assert.strictEqual(T.atlasGL(Object.assign({},gl,{texStorage3D:undefined}),7),null);
const atlas=T.atlasGL(gl,7);
assert(atlas&&atlas.flags.length===11&&atlas.flags.every(v=>v===0),'all flags 0 before anything is decoded');
assert.deepStrictEqual(calls[0].slice(0,6),['storage',1,10,8,512,512],'512 px, 10 mip levels');
assert.strictEqual(calls[0][6],11,'11 layers');
assert.strictEqual(unit,'U');assert.strictEqual(bound,'B','creation restores the binding');
// the first update starts the downloads, nothing is ready yet
atlas.update();assert(atlas.flags.every(v=>v===0));
await flush();
atlas.update();
assert([...atlas.flags].every(v=>v===1),'complete materials and caustics are flagged: '+[...atlas.flags]);
assert.strictEqual(calls.filter(c=>c[0]==='sub').length,11,'every layer uploaded once');
assert.strictEqual(calls.filter(c=>c[0]==='mip').length,1,'one mip rebuild for the batch');
assert.strictEqual(unit,'U');assert.strictEqual(bound,'B');assert.strictEqual(flip,'F');assert.strictEqual(conv,'C','GL state restored');
const n=calls.length;atlas.update();assert.strictEqual(calls.length,n,'update() is free once everything is on the GPU');

// partial and wrong-size cases with a fresh loader
{
 const c2=vm.createContext({fetch:url=>Promise.resolve(/wet_basalt_nrm|seabed_sand_alb/.test(url)?{ok:false,status:404}:{ok:true,blob:()=>Promise.resolve({name:url})}),
  createImageBitmap:blob=>Promise.resolve(/rusted_iron_alb/.test(blob.name)?{width:256,height:256}:{width:512,height:512})});
 vm.runInContext(loader+';this.textures=textures;',c2);
 const a=c2.textures.atlasGL(gl,7);a.update();await flush();a.update();
 const f=a.flags;
 assert.strictEqual(f[0]+f[1],0,'sand missing its albedo is not flagged');
 assert.strictEqual(f[2]+f[3],0,'basalt missing its normal is not flagged');
 assert.strictEqual(f[4]+f[5],2,'limestone complete');
 assert.strictEqual(f[8]+f[9],0,'a wrong-size layer never flags its material');
 assert.strictEqual(f[10],1,'caustics need only their own layer');
}

// 7. Whaler deck uses the wood code, and the code sits where the shader expects it.
assert(/wood:1\.75/.test(renderer)&&/'#6c5a44':'#5e4e3b',surface\.wood/.test(vessels),'deck planks use surface.wood');
assert(/else if\(material<1\.9\)\{/.test(fragment),'wood has its own lit branch between iron and skin');
// Regression (2026-12-27): mesh() read the global `surface` while a later `const surface=` in the same function shadowed it,
// a temporal-dead-zone crash ("Cannot access 'surface' before initialization") on every seabed structure with a style.
{
 const rsrc=require('node:fs').readFileSync(require('node:path').join(__dirname,'../dist/src/renderer.js'),'utf8');
 const body=rsrc.split('\nfunction mesh(')[1].split('\nfunction branch(')[0];
 assert(/surface\.stone/.test(body),'mesh() still reads the global surface table');
 assert(!/\b(const|let|var)\s+surface\b/.test(body),'mesh() must not declare a local named surface (it shadows the global material table)');
}
console.log('Passed texture shader: array sampler on unit 7, ready flags and quality gate, fallback paths, layer order, atlas upload and state restore, wood deck');
})().catch(e=>{console.error(e);process.exit(1)});
