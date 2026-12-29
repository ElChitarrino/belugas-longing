'use strict';
// Baked material textures (tools/bake-materials.cjs, docs/tools/material-maker.md).
// A tiny lazy loader: nothing is fetched until a texture is asked for, and every failure (missing file, offline
// miss, no createImageBitmap, lost GL context) degrades to null so the shaders keep their procedural look.
//   textures.get('seabed_sand_alb')        -> ImageBitmap/Image once decoded, otherwise null (starts the load)
//   textures.uploadGL(gl,'seabed_sand_nrm',{repeat:true,mipmaps:true,anisotropy:true,srgb:false}) -> WebGLTexture or null
//   textures.info('seabed_sand')           -> {roughness,metallic,albedo:[r,g,b]} measured at bake time, or null
// Names are <material>_<slot>: alb = sRGB albedo, nrm = tangent-space normal (+Y up, z rebuilt in the shader).
// caustics has only alb: a greyscale tileable line network. Upload albedo with {srgb:true} if the shader works in
// linear light; the default is raw bytes, which matches this game's gamma-space shading.
const textures=(()=>{
 const BASE='assets/textures/';
 const NAMES=[
  'seabed_sand_alb','seabed_sand_nrm','wet_basalt_alb','wet_basalt_nrm','coral_limestone_alb','coral_limestone_nrm',
  'ship_hull_wood_alb','ship_hull_wood_nrm','rusted_iron_alb','rusted_iron_nrm','caustics_alb',
 ];
 // Measured at bake time (textures.json); keeps shaders from needing a second fetch for the averages.
 const INFO={
  seabed_sand:{roughness:.882,metallic:0,albedo:[.663,.586,.42]},
  wet_basalt:{roughness:.564,metallic:0,albedo:[.072,.08,.096]},
  coral_limestone:{roughness:.806,metallic:0,albedo:[.788,.709,.612]},
  ship_hull_wood:{roughness:.842,metallic:0,albedo:[.368,.31,.263]},
  rusted_iron:{roughness:.353,metallic:.843,albedo:[.357,.157,.065]},
  caustics:{roughness:1,metallic:0,albedo:[.264,.286,.295]},
 };
 const state=new Map(); // name -> {status:'loading'|'ready'|'failed', image}
 const glCache=new WeakMap(); // gl -> Map(key -> WebGLTexture)
 function decode(blob){
  if(typeof createImageBitmap==='function')return createImageBitmap(blob,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  return new Promise((resolve,reject)=>{
   const img=new Image(),url=URL.createObjectURL(blob);
   img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};
   img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('decode'))};
   img.src=url;
  });
 }
 function load(name){
  const entry={status:'loading',image:null};
  state.set(name,entry);
  try{
   if(typeof fetch!=='function')throw Error('no fetch');
   fetch(BASE+name+'.webp').then(r=>{if(!r.ok)throw Error(String(r.status));return r.blob()})
    .then(decode).then(image=>{entry.image=image;entry.status='ready'})
    .catch(()=>{entry.status='failed'});
  }catch(e){entry.status='failed'}
  return entry;
 }
 const textures_failed=name=>{const e=state.get(name);return !!e&&e.status==='failed'};
 function get(name){
  if(!NAMES.includes(name))return null;
  const entry=state.get(name)||load(name);
  return entry.status==='ready'?entry.image:null;
 }
 function uploadGL(gl,name,options){
  if(!gl||typeof gl.createTexture!=='function')return null;
  const o=Object.assign({repeat:true,mipmaps:true,anisotropy:true,srgb:false},options);
  const key=name+'|'+(o.repeat?1:0)+(o.mipmaps?1:0)+(o.anisotropy?1:0)+(o.srgb?1:0);
  let cache=glCache.get(gl);
  if(!cache)glCache.set(gl,cache=new Map());
  if(cache.has(key))return cache.get(key);
  const image=get(name);
  if(!image)return null; // not decoded yet (or failed): ask again on a later frame
  if(typeof gl.isContextLost==='function'&&gl.isContextLost())return null;
  const tex=gl.createTexture();
  if(!tex)return null;
  // Leave the caller's GL state exactly as it was.
  const prevTex=gl.getParameter(gl.TEXTURE_BINDING_2D),prevUnit=gl.getParameter(gl.ACTIVE_TEXTURE);
  const prevFlip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),prevPremul=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
  const prevConv=gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL);
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D,0,o.srgb&&gl.SRGB8_ALPHA8?gl.SRGB8_ALPHA8:gl.RGBA8||gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  const wrap=o.repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  if(o.mipmaps){gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);}
  else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  if(o.anisotropy){
   const ext=gl.getExtension('EXT_texture_filter_anisotropic');
   if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1));
  }
  gl.bindTexture(gl.TEXTURE_2D,prevTex);gl.activeTexture(prevUnit);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,prevFlip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,prevPremul);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,prevConv);
  cache.set(key,tex);
  return tex;
 }
 // One TEXTURE_2D_ARRAY holds every material the fragment shader samples, so the whole set costs a single texture
 // unit (the fragment stage is already near the 16-unit minimum). Layer order is the shader's contract (renderer.js,
 // `matTex`): material m has albedo on layer 2m and normal on layer 2m+1; the caustics network is layer 10.
 const ATLAS=['seabed_sand','wet_basalt','coral_limestone','ship_hull_wood','rusted_iron'].flatMap(m=>[m+'_alb',m+'_nrm']).concat('caustics_alb');
 const ATLAS_SIZE=512,ATLAS_LEVELS=10;
 // atlasGL(gl,unit) -> {texture,flags,update(),count}: `flags[layer]` is 1 once the material that owns the layer is
 // complete (albedo and normal both uploaded), else 0. Layers that are not uploaded hold zeros, so the shader must
 // check the flag. update() is cheap when nothing changed (one array walk, no GL calls) and uploads newly decoded
 // layers, then rebuilds the mip chain. Returns null when the context cannot do array textures.
 function atlasGL(gl,unit){
  if(!gl||typeof gl.createTexture!=='function'||typeof gl.texStorage3D!=='function'||!gl.TEXTURE_2D_ARRAY)return null;
  if(typeof gl.isContextLost==='function'&&gl.isContextLost())return null;
  const texture=gl.createTexture();
  if(!texture)return null;
  const target=gl.TEXTURE_2D_ARRAY,seen=ATLAS.map(()=>false),good=ATLAS.map(()=>false),flags=new Float32Array(ATLAS.length);
  let dead=false,pending=ATLAS.length;
  const prevUnit=gl.getParameter(gl.ACTIVE_TEXTURE),prevTex=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,texture);
  gl.texStorage3D(target,ATLAS_LEVELS,gl.RGBA8,ATLAS_SIZE,ATLAS_SIZE,ATLAS.length);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.REPEAT);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  const ext=gl.getExtension('EXT_texture_filter_anisotropic');
  if(ext)gl.texParameterf(target,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1));
  gl.bindTexture(target,prevTex);gl.activeTexture(prevUnit);
  function update(){
   if(dead||!pending)return flags;
   let dirty=false,prev=null;
   for(let i=0;i<ATLAS.length;i++){
    if(seen[i])continue;
    const image=get(ATLAS[i]);
    if(!image){if(textures_failed(ATLAS[i])){seen[i]=true;pending--}continue}
    seen[i]=true;pending--;
    if(image.width!==ATLAS_SIZE||image.height!==ATLAS_SIZE)continue; // wrong size: the layer stays unflagged
    if(!dirty){
     prev={unit:gl.getParameter(gl.ACTIVE_TEXTURE),tex:gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY),flip:gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),
      premul:gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),conv:gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL)};
     gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,texture);
     gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
     gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);dirty=true;
    }
    gl.texSubImage3D(target,0,0,0,i,ATLAS_SIZE,ATLAS_SIZE,1,gl.RGBA,gl.UNSIGNED_BYTE,image);
    good[i]=true;
   }
   if(dirty){
    gl.generateMipmap(target);
    gl.bindTexture(target,prev.tex);gl.activeTexture(prev.unit);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,prev.flip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,prev.premul);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,prev.conv);
   }
   // A material is usable only when every layer it owns is on the GPU (albedo and normal), caustics needs only itself.
   for(let m=0;m<5;m++)flags[2*m]=flags[2*m+1]=good[2*m]&&good[2*m+1]?1:0;
   flags[10]=good[10]?1:0;
   return flags;
  }
  return {texture,flags,update,get done(){return pending===0},count:ATLAS.length,names:ATLAS.slice(),dispose(){dead=true;flags.fill(0);gl.deleteTexture(texture)}};
 }
 // Start every download (call once when the renderer is created, or leave it lazy). Returns a promise that resolves
 // once every file has settled, decoded or failed (never rejects, never hangs longer than `timeoutMs`), and calls
 // onProgress(settled,total) as files finish. With no fetch (node tests, ancient browsers) it resolves at once.
 function preload(onProgress,timeoutMs){
  const names=NAMES.slice();
  for(const name of names)get(name);
  return new Promise(resolve=>{
   let finished=false,timer=null,poll=null;
   const settled=()=>names.filter(n=>{const e=state.get(n);return e&&e.status!=='loading'}).length;
   const done=()=>{if(finished)return;finished=true;clearTimeout(timer);clearInterval(poll);resolve(progress())};
   const check=()=>{const n=settled();if(onProgress)try{onProgress(n,names.length)}catch(e){}if(n>=names.length)done()};
   if(!state.size||typeof fetch!=='function'){finished=true;resolve(progress());return}
   poll=setInterval(check,30);
   if(timeoutMs>0)timer=setTimeout(done,timeoutMs);
   check();
  });
 }
 // {total, ready, failed, loading, settled}: what the loader knows right now (does not start any download).
 function progress(){
  let ready=0,failed=0;
  for(const n of NAMES){const e=state.get(n);if(!e)continue;if(e.status==='ready')ready++;else if(e.status==='failed')failed++}
  return {total:NAMES.length,ready,failed,loading:NAMES.length-ready-failed,settled:ready+failed};
 }
 // The loading gate (docs/tools/material-maker.md, "Loading"). When the player presses Start or Continue the game is
 // held for a moment, simulation frozen and frames drawn, until the materials are final; an overlay appears only if
 // that takes longer than showAfter ms and then stays at least minShown ms. A hard timeout releases the game with
 // whatever is ready (the shader keeps its neutral procedural path for anything missing), so nothing can soft-lock.
 //   deps.now()          -> ms clock                       deps.later(fn,ms) -> timer id (safety net if frames stop)
 //   deps.needed()       -> false when nothing has to load (Performance quality, no WebGL, software renderer)
 //   deps.status()       -> {ready:boolean, progress:0..1}  deps.show(on) / deps.progress(0..1) / deps.release(reason)
 function loadGate(deps,options){
  const o=Object.assign({showAfter:150,minShown:400,timeout:8000},options);
  let state='idle',t0=0,shownAt=0,shown=false,passed=false,timer=null,lastReason=null;
  function finish(reason){
   if(state!=='holding')return;
   state='idle';if(reason==='ready'||reason==='timeout'||reason==='skipped')passed=true;
   lastReason=reason;
   if(shown){shown=false;try{deps.show(false)}catch(e){}}
   try{deps.release(reason)}catch(e){}
  }
  function tick(){
   if(state!=='holding')return;
   const t=deps.now()-t0;
   let r;try{r=deps.status()||{ready:true,progress:1}}catch(e){r={ready:true,progress:1}} // a broken status must never trap the player
   const timedOut=t>=o.timeout;
   if(!shown&&!r.ready&&!timedOut&&t>=o.showAfter){shown=true;shownAt=deps.now();try{deps.show(true)}catch(e){}}
   if(shown)try{deps.progress(Math.max(0,Math.min(1,r.progress||0)))}catch(e){}
   if(r.ready||timedOut){
    if(shown&&deps.now()-shownAt<o.minShown)return; // keep the bar up long enough not to flicker
    finish(r.ready?'ready':'timeout');
   }
  }
  return {
   // Returns true when the game is now held (the caller keeps its simulation frozen and calls tick() every frame).
   begin(){
    if(state==='holding')return true;
    let needed=true;try{needed=!passed&&deps.needed()}catch(e){needed=false}
    if(!needed){if(!passed){passed=true;lastReason='skipped'}return false}
    state='holding';t0=deps.now();shown=false;
    // frames can stop (hidden tab, lost context): a timer enforces the timeout anyway
    timer=deps.later?deps.later(()=>{if(state==='holding'){const t=deps.now()-t0;if(t>=o.timeout)finish('timeout');else tick()}},o.timeout+100):null;
    tick();
    return state==='holding';
   },
   tick,
   // Leave without waiting (player opened the menu again); the next Start holds again.
   cancel(){if(state==='holding'){state='idle';lastReason='cancelled';if(shown){shown=false;try{deps.show(false)}catch(e){}}}},
   // Texture contexts are rebuilt after a lost context: hold again on the next Start.
   reset(){passed=false},
   get holding(){return state==='holding'},
   get shown(){return shown},
   get passed(){return passed},
   get reason(){return lastReason},
  };
 }
 const info=material=>INFO[material]||null;
 return {NAMES,ATLAS,get,uploadGL,atlasGL,preload,progress,loadGate,info,ready:name=>get(name)!==null};
})();
