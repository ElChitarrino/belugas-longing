'use strict';
// Bakes tools/materials/*.ptex (Material Maker graphs) into dist/assets/textures/*.webp.
//   1. Material Maker CLI exports albedo/normal PNGs (--size 512; see docs/tools/material-maker.md)
//   2. each PNG is checked for seamless tiling and measured (mean albedo, roughness, metallic)
//   3. cwebp converts to WebP; tools/materials/textures.json records sizes, seam checks and measurements
// usage: node tools/bake-materials.cjs [--app "<path to Material Maker.app>"] [--keep-png <dir>] [--only name,name] [--preview <png>]
// The app path can also come from the MATERIAL_MAKER env var. Needs `cwebp` on PATH (brew install webp).
const fs=require('fs'),os=require('os'),path=require('path'),zlib=require('zlib'),cp=require('child_process');
const root=path.join(__dirname,'..');
const matDir=path.join(__dirname,'materials');
const outDir=path.join(root,'dist','assets','textures');

// Which maps each material ships. alb = sRGB albedo, nrm = tangent-space normal (OpenGL convention, +Y up).
// q is the cwebp quality. Keep this in sync with NAMES in dist/src/textures.js (tests/textures.cjs checks it).
const MATERIALS={
 seabed_sand:{alb:80,nrm:90},
 wet_basalt:{alb:80,nrm:90},
 coral_limestone:{alb:80,nrm:90},
 ship_hull_wood:{alb:80,nrm:90},
 rusted_iron:{alb:80,nrm:90},
 caustics:{alb:85},
};
const BUDGET=1500*1024;
const SEAM_MAX=1.0; // wrap-around neighbour difference must not exceed the largest interior one

// ---- minimal PNG reader (8-bit, non-interlaced, colour types 0/2/6) ----
function readPng(file){
 const b=fs.readFileSync(file);
 if(b.readUInt32BE(0)!==0x89504e47)throw Error(file+': not a PNG');
 let p=8,w=0,h=0,depth=0,type=0,interlace=0;const idat=[];
 while(p<b.length){
  const len=b.readUInt32BE(p),tag=b.toString('latin1',p+4,p+8),d=b.subarray(p+8,p+8+len);
  if(tag==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);depth=d[8];type=d[9];interlace=d[12];}
  else if(tag==='IDAT')idat.push(d);
  p+=12+len;
 }
 if(depth!==8||interlace||![0,2,6].includes(type))throw Error(file+': unsupported PNG (depth '+depth+' type '+type+')');
 const ch={0:1,2:3,6:4}[type],stride=w*ch,raw=zlib.inflateSync(Buffer.concat(idat));
 const px=Buffer.alloc(h*stride);
 for(let y=0;y<h;y++){
  const f=raw[y*(stride+1)],src=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1)),dst=px.subarray(y*stride,(y+1)*stride),prev=y?px.subarray((y-1)*stride,y*stride):null;
  for(let x=0;x<stride;x++){
   const a=x>=ch?dst[x-ch]:0,u=prev?prev[x]:0,c=prev&&x>=ch?prev[x-ch]:0;
   let v=src[x];
   if(f===1)v+=a;else if(f===2)v+=u;else if(f===3)v+=(a+u)>>1;
   else if(f===4){const pp=a+u-c,pa=Math.abs(pp-a),pb=Math.abs(pp-u),pc=Math.abs(pp-c);v+=(pa<=pb&&pa<=pc)?a:(pb<=pc?u:c);}
   dst[x]=v&255;
  }
 }
 return {w,h,ch,px};
}
const crcTable=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c});
const crc=buf=>{let c=-1;for(const v of buf)c=crcTable[(c^v)&255]^(c>>>8);return (c^-1)>>>0};
function writePng(file,w,h,rgb){ // rgb: Buffer w*h*3
 const raw=Buffer.alloc(h*(w*3+1));
 for(let y=0;y<h;y++){raw[y*(w*3+1)]=0;rgb.copy(raw,y*(w*3+1)+1,y*w*3,(y+1)*w*3);}
 const chunk=(tag,d)=>{const o=Buffer.alloc(12+d.length);o.writeUInt32BE(d.length,0);o.write(tag,4,'latin1');d.copy(o,8);o.writeUInt32BE(crc(o.subarray(4,8+d.length)),8+d.length);return o};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=2;
 fs.writeFileSync(file,Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}

// Seam check. For every pair of neighbouring columns (rows) take the mean absolute difference; the pair formed by
// the last and the first column is the wrap-around seam. A tileable image has a seam within the range of ordinary
// neighbours, so the result is seam / max(interior pairs): <= 1 passes, a visible seam is typically 2-10.
function seam(img){
 const {w,h,ch,px}=img,lum=(x,y)=>{const i=(y*w+x)*ch;return ch===1?px[i]:(px[i]+px[i+1]+px[i+2])/3};
 const cols=[],rows=[];
 for(let x=0;x<w;x++){let d=0;for(let y=0;y<h;y++)d+=Math.abs(lum(x,y)-lum((x+1)%w,y));cols.push(d/h);}
 for(let y=0;y<h;y++){let d=0;for(let x=0;x<w;x++)d+=Math.abs(lum(x,y)-lum(x,(y+1)%h));rows.push(d/w);}
 const ratio=a=>a[a.length-1]/Math.max(.5,Math.max(...a.slice(0,-1)));
 return Math.max(ratio(cols),ratio(rows));
}
const mean=(img,c)=>{let s=0;for(let i=c;i<img.px.length;i+=img.ch)s+=img.px[i];return s/(img.px.length/img.ch)/255};

function sh(cmd,args,opts){const r=cp.spawnSync(cmd,args,{encoding:'utf8',...opts});if(r.error)throw r.error;return r}

function main(){
 const args=process.argv.slice(2),opt=n=>{const i=args.indexOf(n);return i<0?null:args[i+1]};
 const app=opt('--app')||process.env.MATERIAL_MAKER||'/Applications/Material Maker.app';
 const bin=path.join(app,'Contents','MacOS','Material Maker');
 const only=(opt('--only')||'').split(',').filter(Boolean);
 const names=Object.keys(MATERIALS).filter(n=>!only.length||only.includes(n));
 if(!fs.existsSync(bin)){console.error('Material Maker not found at '+bin+'. Pass --app or set MATERIAL_MAKER (see docs/tools/material-maker.md).');process.exit(2);}
 if(sh('cwebp',['-version']).status!==0){console.error('cwebp not found (brew install webp).');process.exit(2);}
 const tmp=opt('--keep-png')?path.resolve(opt('--keep-png')):fs.mkdtempSync(path.join(os.tmpdir(),'beluga-mm-'));
 fs.mkdirSync(tmp,{recursive:true});fs.mkdirSync(outDir,{recursive:true});
 // One Material Maker run for all graphs. It needs a GPU (Vulkan/Metal): there is no --headless mode.
 const r=sh(bin,['--export-material','--target','Godot/Godot 4 Standard','--size','512','-o',tmp,...names.map(n=>path.join(matDir,n+'.ptex'))],{timeout:600000});
 if(r.status!==0){console.error(r.stdout+r.stderr);process.exit(1);}
 const manifestFile=path.join(matDir,'textures.json'); // bake record, not shipped
 const manifest=fs.existsSync(manifestFile)&&only.length?JSON.parse(fs.readFileSync(manifestFile,'utf8')):{generator:'tools/bake-materials.cjs',materialMaker:null,size:512,materials:{}};
 const ver=sh(bin,['--version']).stdout.trim().split('\n').pop();
 manifest.materialMaker={version:'1.8',godot:ver};
 let failed=false;
 for(const name of names){
  const entry={files:{},bytes:0,seam:0};
  const ormFile=path.join(tmp,name+'_orm.png'); // Material Maker skips it when no roughness/metallic/ao input is connected
  if(fs.existsSync(ormFile)){const orm=readPng(ormFile);entry.roughness=+mean(orm,1).toFixed(3);entry.metallic=+mean(orm,2).toFixed(3);}
  for(const [slot,q] of Object.entries(MATERIALS[name])){
   const png=path.join(tmp,name+(slot==='alb'?'_albedo':'_normal')+'.png'),img=readPng(png);
   if(img.w!==512||img.h!==512)throw Error(png+' is '+img.w+'x'+img.h+', expected 512x512 (the CLI --size flag sets this; the size parameter on the Material node is ignored)');
   const s=seam(img);entry.seam=Math.max(entry.seam,+s.toFixed(2));
   if(slot==='alb')entry.albedo=[0,1,2].map(c=>+mean(img,c).toFixed(3));
   const out=path.join(outDir,name+'_'+slot+'.webp');
   const c=sh('cwebp',['-quiet','-q',String(q),'-m','6','-sharp_yuv','-alpha_q','100',png,'-o',out]);
   if(c.status!==0){console.error(c.stderr);process.exit(1);}
   const head=fs.readFileSync(out).subarray(0,16).toString('latin1');
   if(head.slice(12,16)!=='VP8 ')console.warn('note: '+path.basename(out)+' is not plain opaque lossy ('+head.slice(12,16)+')');
   entry.files[slot]=name+'_'+slot+'.webp';entry.bytes+=fs.statSync(out).size;
  }
  manifest.materials[name]=entry;
  if(entry.seam>SEAM_MAX){failed=true;console.error('NOT TILEABLE: '+name+' seam ratio '+entry.seam);}
  console.log(name.padEnd(18),String(entry.bytes).padStart(8),'bytes  seam',entry.seam,' roughness',entry.roughness,' metallic',entry.metallic);
 }
 const total=Object.values(manifest.materials).reduce((a,m)=>a+m.bytes,0);
 manifest.totalBytes=total;
 fs.writeFileSync(manifestFile,JSON.stringify(manifest,null,1)+'\n');
 console.log('total',total,'bytes',total>BUDGET?'(OVER BUDGET '+BUDGET+')':'(budget '+BUDGET+')');
 const pv=opt('--preview');
 if(pv){ // sheet of the albedo maps, each tiled 4x2 at half size, to eyeball seams: one row per material
  const imgs=names.map(n=>readPng(path.join(tmp,n+'_albedo.png'))),SW=1024,SH=256*imgs.length,buf=Buffer.alloc(SW*SH*3);
  imgs.forEach((im,k)=>{for(let y=0;y<256;y++)for(let x=0;x<SW;x++){
   const i=(((y*2)%512)*512+((x*2)%512))*im.ch,o=((k*256+y)*SW+x)*3;
   for(let c=0;c<3;c++)buf[o+c]=im.px[i+Math.min(c,im.ch-1)];
  }});
  writePng(pv,SW,SH,buf);console.log('preview',pv);
 }
 if(!opt('--keep-png'))fs.rmSync(tmp,{recursive:true,force:true});
 if(failed||total>BUDGET)process.exit(1);
}
if(require.main===module)main();
module.exports={MATERIALS,BUDGET,SEAM_MAX,readPng,seam};
