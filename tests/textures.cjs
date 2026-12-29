'use strict';
// Baked material textures: the loader must be a harmless no-op without files or a browser, every texture the
// loader names must ship as a 512x512 lossy WebP inside the size budget, and the .ptex sources, the bake script,
// the manifest and the loader must agree with each other. No GL and no browser are needed.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const root=path.join(__dirname,'..'),dist=path.join(root,'dist'),texDir=path.join(dist,'assets','textures');
const src=fs.readFileSync(path.join(dist,'src','textures.js'),'utf8');
const bake=require(path.join(root,'tools','bake-materials.cjs'));
const run=(globals={})=>{const c=vm.createContext(globals);vm.runInContext(src+';this.textures=textures;',c);return c.textures};
const flush=()=>new Promise(r=>setTimeout(r,5));

(async()=>{
// 1. Without fetch, createImageBitmap or GL the loader must not throw and must report "not loaded".
{
 const t=run({});
 assert(t.NAMES.length>=10,'loader lists its textures');
 for(const name of t.NAMES)assert.strictEqual(t.get(name),null,name+' is null without fetch');
 assert.strictEqual(t.get('no_such_texture'),null,'unknown name');
 assert.strictEqual(t.uploadGL(null,'seabed_sand_alb'),null,'no GL context');
 assert.strictEqual(t.uploadGL({},'seabed_sand_alb'),null,'not a GL context');
 assert.strictEqual(t.ready('seabed_sand_alb'),false);
 assert.strictEqual(t.info('seabed_sand').metallic,0);assert.strictEqual(t.info('nope'),null);
}
// 2. Missing files (404) and network errors fall back to null, and the failure is not retried every frame.
{
 let calls=0;
 const t=run({fetch:()=>{calls++;return Promise.resolve({ok:false,status:404})}});
 assert.strictEqual(t.get('wet_basalt_alb'),null);await flush();
 assert.strictEqual(t.get('wet_basalt_alb'),null);assert.strictEqual(t.get('wet_basalt_alb'),null);
 assert.strictEqual(calls,1,'a failed texture is requested once');
 const t2=run({fetch:()=>Promise.reject(Error('offline'))});
 t2.get('caustics_alb');await flush();assert.strictEqual(t2.get('caustics_alb'),null);
 const t3=run({fetch:()=>{throw Error('blocked')}});
 assert.strictEqual(t3.get('caustics_alb'),null);
}
// 3. Happy path with stubs: decoded once, uploaded once per option set, GL state restored.
{
 const fetched=[],bitmap={width:512,height:512};
 const t=run({fetch:url=>{fetched.push(url);return Promise.resolve({ok:true,blob:()=>Promise.resolve({})})},createImageBitmap:()=>Promise.resolve(bitmap)});
 assert.strictEqual(t.get('seabed_sand_alb'),null,'first call starts the load');
 await flush();
 assert.strictEqual(t.get('seabed_sand_alb'),bitmap);
 assert.deepStrictEqual(fetched,['assets/textures/seabed_sand_alb.webp']);
 const calls=[];let bound='prev',unit='unitPrev';
 const rec=n=>(...a)=>{calls.push([n,...a])};
 const gl={TEXTURE_2D:1,TEXTURE_BINDING_2D:2,ACTIVE_TEXTURE:3,UNPACK_FLIP_Y_WEBGL:4,UNPACK_PREMULTIPLY_ALPHA_WEBGL:5,UNPACK_COLORSPACE_CONVERSION_WEBGL:6,NONE:0,
  RGBA:7,RGBA8:8,SRGB8_ALPHA8:9,UNSIGNED_BYTE:10,REPEAT:11,CLAMP_TO_EDGE:12,TEXTURE_WRAP_S:13,TEXTURE_WRAP_T:14,TEXTURE_MAG_FILTER:15,TEXTURE_MIN_FILTER:16,LINEAR:17,LINEAR_MIPMAP_LINEAR:18,
  createTexture:()=>({id:calls.length}),isContextLost:()=>false,
  getParameter:p=>p===2?bound:p===3?unit:p===4||p===5?false:1,
  bindTexture:(t,x)=>{bound=x;rec('bind')(x)},activeTexture:u=>{unit=u},pixelStorei:rec('pixelStorei'),
  texImage2D:rec('texImage2D'),texParameteri:rec('texParameteri'),texParameterf:rec('texParameterf'),generateMipmap:rec('generateMipmap'),
  getExtension:n=>n==='EXT_texture_filter_anisotropic'?{TEXTURE_MAX_ANISOTROPY_EXT:30,MAX_TEXTURE_MAX_ANISOTROPY_EXT:31}:null};
 const a=t.uploadGL(gl,'seabed_sand_alb',{repeat:true,mipmaps:true,anisotropy:true});
 assert(a,'uploaded once the image is decoded');
 assert.strictEqual(t.uploadGL(gl,'seabed_sand_alb',{repeat:true,mipmaps:true,anisotropy:true}),a,'cached per option set');
 assert.notStrictEqual(t.uploadGL(gl,'seabed_sand_alb',{srgb:true}),a,'srgb is a separate texture');
 assert(calls.some(c=>c[0]==='generateMipmap')&&calls.some(c=>c[0]==='texParameterf'),'mipmaps and anisotropy are applied');
 assert(calls.filter(c=>c[0]==='texImage2D').length===2,'one texImage2D per distinct upload');
 assert.strictEqual(bound,'prev','the previous texture binding is restored');assert.strictEqual(unit,'unitPrev','the active unit is restored');
 assert.strictEqual(t.uploadGL(gl,'wet_basalt_alb'),null,'a texture that has not loaded yet gives null');
 const lost=Object.assign({},gl,{isContextLost:()=>true});
 assert.strictEqual(t.uploadGL(lost,'seabed_sand_alb',{repeat:false}),null,'lost context gives null');
}
// 4. Every texture the loader names ships as a lossy 512x512 WebP, inside the budget.
const names=run({}).NAMES;let total=0;
for(const name of names){
 const file=path.join(texDir,name+'.webp');
 assert(fs.existsSync(file),'missing '+name+'.webp (run tools/bake-materials.cjs)');
 const b=fs.readFileSync(file);total+=b.length;
 assert.strictEqual(b.toString('latin1',0,4),'RIFF',name+' RIFF');
 assert.strictEqual(b.toString('latin1',8,12),'WEBP',name+' WEBP');
 assert.strictEqual(b.toString('latin1',12,16),'VP8 ',name+' is plain lossy VP8 (no alpha channel)');
 assert.strictEqual(b.readUInt32LE(4)+8,b.length,name+' RIFF length matches the file');
 assert.strictEqual(b[23],0x9d,name+' VP8 start code');assert.strictEqual(b[24],0x01);assert.strictEqual(b[25],0x2a);
 assert.strictEqual(b.readUInt16LE(26)&0x3fff,512,name+' width');assert.strictEqual(b.readUInt16LE(28)&0x3fff,512,name+' height');
 assert(b.length<260*1024,name+' is '+b.length+' bytes, over the per-file cap');
}
assert(total<=bake.BUDGET,'textures total '+total+' bytes, budget '+bake.BUDGET);
// 5. No stray files in dist/assets/textures: everything there is a named texture (the bake manifest lives in tools/materials).
assert.deepStrictEqual(fs.readdirSync(texDir).filter(f=>!f.startsWith('.')).sort(),Array.from(names,n=>n+'.webp').sort(),'textures dir contents');
// 6. Bake script, manifest, loader and .ptex sources agree.
const manifest=JSON.parse(fs.readFileSync(path.join(root,'tools','materials','textures.json'),'utf8'));
const t0=run({}),fromBake=Object.entries(bake.MATERIALS).flatMap(([m,slots])=>Object.keys(slots).map(s=>m+'_'+s)).sort();
assert.deepStrictEqual(fromBake,Array.from(names).sort(),'bake script MATERIALS and loader NAMES list the same textures');
assert.strictEqual(manifest.size,512);
for(const [m,slots] of Object.entries(bake.MATERIALS)){
 const entry=manifest.materials[m];assert(entry,'manifest entry '+m);
 assert(entry.seam<=bake.SEAM_MAX,m+' must tile seamlessly, seam ratio '+entry.seam);
 for(const s of Object.keys(slots))assert.strictEqual(entry.files[s],m+'_'+s+'.webp');
 assert.strictEqual(entry.bytes,Object.keys(slots).reduce((n,s)=>n+fs.statSync(path.join(texDir,m+'_'+s+'.webp')).size,0),m+' manifest bytes are current');
 const info=t0.info(m);
 assert(info,m+' has loader info');
 assert(Math.abs(info.roughness-(entry.roughness??info.roughness))<.002&&Math.abs(info.metallic-(entry.metallic??info.metallic))<.002,m+' loader roughness/metallic match the manifest');
 entry.albedo.forEach((v,i)=>assert(Math.abs(info.albedo[i]-v)<.002,m+' loader albedo matches the manifest'));
 // The graph must be valid JSON with a Material node whose albedo input is connected and whose size is 2^9.
 const g=JSON.parse(fs.readFileSync(path.join(root,'tools','materials',m+'.ptex'),'utf8'));
 const mat=g.nodes.find(n=>n.type==='material');assert(mat,m+'.ptex has a Material node');
 assert(g.connections.some(c=>c.to===mat.name&&c.to_port===0),m+'.ptex connects albedo');
 if(slots.nrm)assert(g.connections.some(c=>c.to===mat.name&&c.to_port===4),m+'.ptex connects normal');
 const ids=new Set(g.nodes.map(n=>n.name));
 for(const c of g.connections)assert(ids.has(c.from)&&ids.has(c.to),m+'.ptex connection to unknown node '+c.from+'>'+c.to);
}
assert.strictEqual(manifest.totalBytes,total,'manifest totalBytes is current');
console.log('Passed textures: loader fallback and upload, '+names.length+' WebP files, '+(total/1024).toFixed(0)+' KiB of '+(bake.BUDGET/1024)+' KiB, seamless tiling recorded for '+Object.keys(bake.MATERIALS).length+' materials');
})().catch(e=>{console.error(e);process.exit(1)});
