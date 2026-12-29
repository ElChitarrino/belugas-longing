// Record the actual game renderer's WebGL call stream for native GLES replay.
 // No browser APIs or authentication are used by this offline regression.
// Deterministic game-logic smoke tests. Run with node tests/game.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
const game=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>read(m[1])).join('\n');
const nop=()=>{},ctxStub=new Proxy({measureText:()=>({width:30}),createLinearGradient:()=>({addColorStop:nop}),createRadialGradient:()=>({addColorStop:nop})},{get:(a,b)=>a[b]||nop});
let nodes={},saved={};
const mock=()=>({clientWidth:1300,clientHeight:900,classList:{add:nop,remove:nop,toggle:nop},getContext:()=>ctxStub,setAttribute:nop,getAttribute:nop,addEventListener:nop,style:{},dataset:{},firstElementChild:{style:{}},append:nop,querySelector:()=>mock(),querySelectorAll:()=>[],focus:nop,blur:nop,close(){this.open=false},showModal(){this.open=true}});
global.Path2D=function(){return ctxStub};global.document={getElementById:id=>nodes[id]??=mock(),body:mock(),querySelectorAll:()=>[],createElement:mock};global.window=global;global.location={search:''};global.addEventListener=nop;global.devicePixelRatio=1;global.localStorage={getItem:k=>saved[k],setItem:(k,v)=>saved[k]=v};

const enums={
 ARRAY_BUFFER:0x8892,ELEMENT_ARRAY_BUFFER:0x8893,STATIC_DRAW:0x88e4,DYNAMIC_DRAW:0x88e8,
 BLEND:0x0be2,DEPTH_TEST:0x0b71,POLYGON_OFFSET_FILL:0x8037,LEQUAL:0x0203,
 COLOR_ATTACHMENT0:0x8ce0,DEPTH_ATTACHMENT:0x8d00,COLOR_BUFFER_BIT:0x4000,DEPTH_BUFFER_BIT:0x100,
 FRAMEBUFFER:0x8d40,READ_FRAMEBUFFER:0x8ca8,DRAW_FRAMEBUFFER:0x8ca9,FRAMEBUFFER_COMPLETE:0x8cd5,
 RGBA:0x1908,RGBA8:0x8058,DEPTH_COMPONENT:0x1902,DEPTH_COMPONENT24:0x81a6,
 TEXTURE_2D:0x0de1,TEXTURE_3D:0x806f,TEXTURE_MIN_FILTER:0x2801,TEXTURE_MAG_FILTER:0x2800,
 TEXTURE_WRAP_S:0x2802,TEXTURE_WRAP_T:0x2803,TEXTURE_WRAP_R:0x8072,TEXTURE_MAX_LEVEL:0x813d,
 TEXTURE_COMPARE_MODE:0x884c,TEXTURE_COMPARE_FUNC:0x884d,COMPARE_REF_TO_TEXTURE:0x884e,
 LINEAR:0x2601,NEAREST:0x2600,LINEAR_MIPMAP_LINEAR:0x2703,LINEAR_MIPMAP_NEAREST:0x2701,
 REPEAT:0x2901,CLAMP_TO_EDGE:0x812f,ONE:1,NONE:0,SRC_ALPHA:0x0302,ONE_MINUS_SRC_ALPHA:0x0303,
 TRIANGLES:4,UNSIGNED_BYTE:0x1401,UNSIGNED_SHORT:0x1403,UNSIGNED_INT:0x1405,FLOAT:0x1406,
 VERTEX_SHADER:0x8b31,FRAGMENT_SHADER:0x8b30,COMPILE_STATUS:0x8b81,LINK_STATUS:0x8b82
};
for(let i=0;i<7;i++)enums['TEXTURE'+i]=0x84c0+i;
const out=process.stdout,emit=(name,args=[],result)=>out.write(JSON.stringify([name,args.map(a=>ArrayBuffer.isView(a)?{bytes:Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64'),stride:a.BYTES_PER_ELEMENT}:a),result])+'\n');
let next=1;
const proxy=new Proxy(enums,{get(target,name){
 if(name in target)return target[name];
 if(name==='getExtension')return ()=>null;
 if(name.startsWith('create')||name==='getUniformLocation')return (...args)=>{let id=next++;emit(name,args,id);return id};
 if(name==='getProgramParameter'||name==='getShaderParameter')return (...args)=>{emit(name,args);return true};
 if(name==='checkFramebufferStatus')return (...args)=>{emit(name,args);return enums.FRAMEBUFFER_COMPLETE};
 if(/^[A-Z]/.test(name))throw Error('Missing enum '+name);
 return (...args)=>{
  if(name==='bufferData'&&args.length===5){args[1]=args[1].subarray(args[3],args[3]+args[4]);args.length=3;}
  if(name==='bufferSubData'&&args.length===5){args[2]=args[2].subarray(args[3],args[3]+args[4]);args.length=3;}
  emit(name,args);
 };
}});
global.WebGL2RenderingContext=function(){};
eval(game+`
const loadRig=file=>{const b=fs.readFileSync(path.join(__dirname,'../dist/assets/',file));return require('../dist/src/assets.mjs').decode(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))};
installSola({high:loadRig('sola.glb'),low:loadRig('sola-low.glb')});
worldSeed=1234;generateDistrict();reset();overlay('play');
canvas.clientWidth=960;canvas.clientHeight=540;
geometry.getContext=name=>name==='webgl2'?proxy:null;
renderer=createRenderer(geometry);preferences.quality='balanced';resize();
time=dayLength*.32;render();
emit('capture',['lowmarket',width,height]);
render();emit('capture',['warm-lowmarket',width,height]);
viewYaw=Math.PI;render();emit('capture',['turn-back',width,height]);viewYaw=0;
preferences.quality='sharp';p.y=99.55;cam.y=102.9;cam.x=p.x;cam.z=p.z-8;
buddy.y=99.2;buddy.x=p.x+.8;buddy.z=p.z+1.6;
render();emit('capture',['surface',width,height]);
// A real moving trail followed by a turn and a complete stop.
keys.add('KeyW');for(let i=0;i<100;i++){time+=1/60;update(1/60);}
assert(surf.track.length>15);render();emit('capture',['surf-swimming',width,height]);
keys.delete('KeyW');keys.add('KeyD');for(let i=0;i<32;i++){time+=1/60;update(1/60);}
render();emit('capture',['surf-turn',width,height]);
keys.clear();for(let i=0;i<145;i++){time+=1/60;update(1/60);}
render();emit('capture',['surf-idle',width,height]);
cam.y=96.8;cam.z=p.z-8;p.y=99.1;render();emit('capture',['underwater-surface',width,height]);
preferences.quality='fast';render();emit('capture',['performance',width,height]);
reset();overlay('play');preferences.quality='balanced';time=dayLength*.03;
Object.assign(p,{z:12,y:2});Object.assign(cam,{x:0,y:5,z:3});
render();emit('capture',['terminal-night',width,height]);
preferences.quality='fast';render();emit('capture',['terminal-fast',width,height]);
preferences.quality='balanced';chapter=4;const arenaBoss=bossFor(chapters[4]);
Object.assign(p,{z:arenaBoss.z-6,y:2.4});Object.assign(cam,{x:0,y:5,z:p.z-9});
arenaBoss.hp=10;arenaBoss.angle=Math.PI;arenaBoss.az=-1;arenaBoss.ax=arenaBoss.ay=0;
for(let i=0;i<214;i++)advanceSurge(1/60);assert(surge);arenaBoss.wind=.5;
render();emit('capture',['surge-warning',width,height]);
p.y=6;arenaBoss.wind=0;for(let i=0;i<44;i++)advanceSurge(1/60);
render();emit('capture',['surge-active',width,height]);
resetSurge();arenaBoss.hp=4;surgeWait=0;p.y=2.4;advanceSurge(.01);advanceSurge(.94);assert(surge.zones);render();emit('capture',['maw-cross',width,height]);
reset();overlay('play');progress.at(-1).over=true;chapter=4;Object.assign(p,{x:210,y:28,z:210});startExpedition(2);const abyssMark=legacy.active.points[0];Object.assign(p,{x:abyssMark.x-6,y:abyssMark.y,z:abyssMark.z-6});streamOcean();Object.assign(cam,{x:p.x-5,y:p.y+3,z:p.z-7});render();emit('capture',['abyssal-route',width,height]);
reset();overlay('play');preferences.quality='balanced';
restoreMote({lamp:3,fins:3,guard:3,pulse:3});route='crossing/0';updateObjective();
Object.assign(buddy,{x:1.75,y:2.2,z:0});mote.yaw=-1.24;
render();emit('capture',['crossing-kit',width,height]);
chapter=0;gateOpen=ward=true;route='';
for(const [site,angle,name] of [[chapters[0].briefing,Math.PI,'south-comms'],[chapters[0].tasks[0],Math.PI/2,'deep-east'],[chapters[0].tasks[1],-Math.PI/2,'high-west']]){
 viewYaw=manualYaw=angle;
 const dx=Math.sin(angle),dz=Math.cos(angle);
 Object.assign(p,{x:site.x-6*dx,y:site.y+1,z:site.z-6*dz});streamOcean();
 Object.assign(cam,{x:p.x-9*dx,y:p.y+3,z:p.z-9*dz});
 Object.assign(buddy,{x:p.x+dz*2,y:p.y+.5,z:p.z-2*dx});
 swimYaw=angle;updateObjective();render();emit('capture',[name,width,height]);
}
reset();overlay('play');viewYaw=0;preferences.quality='balanced';
Object.assign(p,{x:0,y:32,z:0});Object.assign(cam,{x:0,y:34,z:-8});Object.assign(buddy,{x:2,y:32,z:0});
beginTrial();
for(let i=0;i<5;i++){
 enemies.length=enemiesAt.length;
 for(let j=0;j<6;j++){
  const x=(j%3-1)*4.8,z=5+(j<3?2:0),y=32+(j<3?3:-.7);
  const a=assignRole({x,y,z,homeX:x,homeY:y,homeZ:z,angle:2.55,flash:0,wind:0,lunge:0,cool:0,ax:0,ay:0,az:-1},6*i+j,10);
  enemies.push(a);
 }
 render();sampleTrial(.02);
 assert(Number.isFinite(trialRun.triangles)&&trialRun.triangles>0);
 emit('capture',['house-'+i,width,height]);
}
`);
