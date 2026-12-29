// glTF 2.0 subset for Sola: one mesh, one skin, tightly packed local data.
// Never follow external URLs supplied by a model.
const types={5121:Uint8Array,5123:Uint16Array,5126:Float32Array};
export function decode(buffer,external){
 const view=new DataView(buffer);
 let doc,bin;
 if(view.getUint32(0,true)===0x46546c67){
  if(view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength||view.getUint32(16,true)!==0x4e4f534a)throw Error('GLB header');
  const end=20+view.getUint32(12,true);
  doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,end-20)));
  if(view.getUint32(end+4,true)!==0x004e4942)throw Error('Missing binary chunk');
  bin=buffer.slice(end+8,end+8+view.getUint32(end,true));
 }else{doc=JSON.parse(new TextDecoder().decode(buffer));bin=external}
 if(!bin||doc.asset.version!=='2.0'||doc.buffers.length!==1||doc.buffers[0].byteLength>bin.byteLength)throw Error('Unsupported asset');
 function read(id,type,count){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],T=types[a.componentType];
  const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
  if(!T||a.type!==type||a.sparse||v.byteStride||v.buffer!==0||a.count<1||(count!=null&&a.count!==count)||a.count*n*T.BYTES_PER_ELEMENT+(a.byteOffset||0)>v.byteLength)throw Error('Invalid accessor');
  const out=new T(bin,(v.byteOffset||0)+(a.byteOffset||0),n*a.count);
  if(!out.every(Number.isFinite))throw Error('Non-finite data');
  return out;
 }
 const prim=doc.meshes[0].primitives[0],a=prim.attributes,skin=doc.skins[0],joints=skin.joints;
 if(joints.length>24||!joints.length||prim.mode!==4&&prim.mode!=null)throw Error('Unsupported rig');
 const pos=read(a.POSITION,'VEC3'),n=pos.length/3,normal=read(a.NORMAL,'VEC3',n),colors=read(a.COLOR_0,'VEC4',n),ids=read(a.JOINTS_0,'VEC4',n),weights=read(a.WEIGHTS_0,'VEC4',n),indices=read(prim.indices,'SCALAR');
 if(n>65535||indices.length%3||indices.some(i=>i>=n)||ids.some(i=>i>=joints.length))throw Error('Invalid indices');
 const kind=read(a._SURFACE,'SCALAR',n),region=read(a._REGION,'SCALAR',n);
 const vertices=new Float32Array(n*12),bindings=new Float32Array(n*8);
 for(let i=0;i<n;i++){
  const w=weights.subarray(i*4,i*4+4);
  if(w.some(x=>x<0)||Math.abs(w[0]+w[1]+w[2]+w[3]-1)>.001)throw Error('Invalid skin weights');
  vertices.set(pos.subarray(i*3,i*3+3),12*i);vertices.set(normal.subarray(i*3,i*3+3),12*i+3);
  vertices.set(colors.subarray(i*4,i*4+4),12*i+6);vertices[i*12+10]=kind[i];vertices[i*12+11]=region[i];
  bindings.set(ids.subarray(i*4,i*4+4),i*8);bindings.set(w,i*8+4);
 }
 const bones=joints.map((id,i)=>{
  const node=doc.nodes[id],parent=joints.findIndex(k=>doc.nodes[k].children?.includes(id));
  if(parent>=i||node.rotation||node.matrix||node.scale)throw Error('Expected ordered translation bind pose');
  return {name:node.name,parent,offset:node.translation||[0,0,0]};
 });
 const clips={};
 for(const c of doc.animations)clips[c.name]=c.channels.map(ch=>{
  const sampler=c.samplers[ch.sampler],times=read(sampler.input,'SCALAR'),bone=joints.indexOf(ch.target.node);
  if(bone<0||ch.target.path!=='rotation'||times.length<2||times.at(-1)<=0||times.some((x,i)=>i&&x<=times[i-1]))throw Error('Invalid clip');
  return {bone,times,keys:read(sampler.output,'VEC4',times.length)};
 });
 const maps={},mat=doc.materials?.[prim.material],pbr=mat?.pbrMetallicRoughness;
 for(const [key,ref] of Object.entries({color:pbr?.baseColorTexture,orm:pbr?.metallicRoughnessTexture,normal:mat?.normalTexture,ao:mat?.occlusionTexture,emissive:mat?.emissiveTexture})){
  if(!ref)continue;
  const image=doc.images[doc.textures[ref.index].source],v=doc.bufferViews[image.bufferView];
  if(!v||!['image/png','image/jpeg'].includes(image.mimeType))throw Error('Expected embedded image');
  maps[key]=new Blob([new Uint8Array(bin,v.byteOffset||0,v.byteLength)],{type:image.mimeType});
 }
 return {vertices,indices:new Uint16Array(indices),bindings,bones,clips,inverse:read(skin.inverseBindMatrices,'MAT4',bones.length),maps,uv:a.TEXCOORD_0==null?null:read(a.TEXCOORD_0,'VEC2',n)};
}
export async function loadModel(url,binaryURL){
 const get=async path=>{const r=await fetch(path,{signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error('Missing '+path);return r.arrayBuffer()};
 const model=decode(...await Promise.all([get(url),binaryURL?get(binaryURL):undefined]));
 model.textures={};
 for(const [key,blob] of Object.entries(model.maps))model.textures[key]=await createImageBitmap(blob);
 return model;
}
export async function loadSola(){
 const models=await Promise.allSettled(['sola','sola-low'].map(id=>loadModel('./assets/'+id+'.glb?v=111-1')));
 const [high,low]=models.map(r=>r.value);
 if(!high&&!low)throw models[0].reason;
 return {high:high||low,low:low||high};
}
