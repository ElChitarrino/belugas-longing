'use strict';
// F shot signatures (2026-12-28): every salvage rig has its own look for the tap and the charged F shot. Pins the style table
// (palette, shape, motion, trail, impact, muzzle, light colour, body flash, camera feel), that the drawing of each rig really
// differs, the primitive budgets and the economy governor, reduced motion, and that the gameplay numbers did not move.
// Run with node tests/suit-shots.cjs.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});

// ---- source level: transient visuals only ----------------------------------------------------------------------------
const vfxSource=read('src/vfx.js'),block=vfxSource.slice(vfxSource.indexOf('// Suit shot signatures'));
assert(!/Math\.random|localStorage|saveCampaign|oceanChunk|oceanHistory/.test(block),'the shot layer uses no RNG stream, no save and no ocean data');
assert(/typeof shotFx!=='undefined'\)shotFx\.fire\(id,heavy\)/.test(read('src/suits.js')),'suitShot fires the muzzle effect for every non-Tide rig');
assert(/shotFx\.fire\('tide',heavy,aim\)/.test(read('src/weapons.js')),'the Tide shot fires it too');
assert(/shotFx\.drawCharge\(suit/.test(read('src/actors.js'))&&/shotFx\.pose\(A\)/.test(read('src/rig.js')),'the charge visual and the body pulse are wired');
assert(/Volt arcs are drawn by the volt effect/.test(read('src/suitgear.js')),'Volt arcs are not drawn twice');

vm.runInContext(`(()=>{
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
mode='play';preferences.motion=false;preferences.quality='balanced';economy=false;
const ids=['tide','frost','thermal','lumen','volt','breaker','arc'];
const hex6=/^#[0-9a-f]{6}$/i;

// ---- 1. every rig has a complete, distinct style -----------------------------------------------------------------------
assert.deepEqual([...shotFx.ids],ids,'one style per rig');
const seen={core:new Set(),glow:new Set(),light:new Set(),tint:new Set(),tapShape:new Set(),tapMotion:new Set(),tapTrail:new Set(),tapImpact:new Set(),tapMuzzle:new Set(),chShape:new Set(),chMotion:new Set(),pose:new Set()};
for(const id of ids){
 const st=shotFx.styles[id];
 for(const k of ['core','body','glow','accent','spark'])assert(hex6.test(st.palette[k]),id+' palette '+k);
 assert(st.light.length===3&&st.light.every(v=>v>=0&&v<=1),id+' light colour');
 for(const mode of ['tap','charged'])for(const k of ['shape','motion','trail','impact','muzzle'])assert(typeof st[mode][k]==='string'&&st[mode][k].length>3,id+' '+mode+' '+k);
 assert(st.body.tint.length===3&&st.body.tint.every(v=>v>=0&&v<=.6),id+' body flash stays modest');
 assert(st.cam.tap.shake>=0&&st.cam.tap.shake<=.6&&st.cam.charged.shake<=.6&&st.cam.tap.punch<=.6&&st.cam.charged.punch<=.6,id+' camera feel is small');
 assert(st.sound.tap.startsWith('cmb.')&&st.sound.charged.startsWith('cmb.'),id+' names its sound');
 seen.core.add(st.palette.core+st.palette.body);seen.glow.add(st.palette.glow);seen.light.add(st.light.join());seen.tint.add(st.body.tint.join());
 seen.tapShape.add(st.tap.shape);seen.tapMotion.add(st.tap.motion);seen.tapTrail.add(st.tap.trail);seen.tapImpact.add(st.tap.impact);seen.tapMuzzle.add(st.tap.muzzle);
 seen.chShape.add(st.charged.shape);seen.chMotion.add(st.charged.motion);seen.pose.add(JSON.stringify(st.body.pose));
}
for(const [k,set] of Object.entries(seen))assert.equal(set.size,7,k+' is distinct for all seven rigs');
// the briefed palettes
const dom=(hex)=>{const n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;return r>g&&r>b?'r':g>=r&&g>b?'g':b>=r&&b>=g?'b':'?'};
assert.equal(dom(shotFx.styles.thermal.palette.glow),'r','Thermal glows orange-red');
assert.equal(dom(shotFx.styles.arc.palette.body),'g','Arc is green-teal');
assert.equal(dom(shotFx.styles.frost.palette.glow),'b','Frost is blue-white');
assert(shotFx.styles.volt.palette.body==='#fff27a'&&shotFx.styles.volt.palette.glow==='#9a5cff','Volt is electric yellow and violet');
assert(/lens|prism|flare/.test(Object.values(shotFx.styles.lumen.tap).join(' '))&&/ring|nova|bloom/.test(Object.values(shotFx.styles.frost.charged).join(' ')),'shape names fit the brief');

// ---- 2. gameplay numbers did not move ----------------------------------------------------------------------------------
const want={
 tide:{cooldown:.36,heavyCooldown:.58,charge:1,reach:10,knock:1,damage:1,cost:18},
 breaker:{cooldown:.8,heavyCooldown:.8,charge:0,reach:3.9,knock:2.4,damage:3,cost:35},
 arc:{cooldown:.62,heavyCooldown:.62,charge:0,reach:5.1,knock:1,damage:2,chain:3,cost:28},
 frost:{cooldown:.5,heavyCooldown:.9,charge:1,reach:9,knock:.6,damage:1,freeze:2,cost:24},
 thermal:{cooldown:.7,heavyCooldown:.95,charge:1,reach:5.2,knock:1.2,damage:2,cost:31},
 lumen:{cooldown:.5,heavyCooldown:.9,charge:1,reach:12,knock:.5,damage:1,blind:3,cost:20},
 volt:{cooldown:.4,heavyCooldown:.95,charge:1,reach:12,knock:.8,damage:1.3,chain:5,shock:12,cost:22}
};
for(const [id,t] of Object.entries(want))for(const [k,v] of Object.entries(t))assert.equal(k==='cost'?suits[id].cost:suits[id].traits[k],v,id+' '+k+' is unchanged');
assert.deepEqual({...shotReach},{normal:30,charged:36});assert.deepEqual({...shotSpeed},{normal:60,charged:66});
assert.deepEqual(JSON.parse(JSON.stringify(boltKinds)),{frost:{speed:44,spray:'frost'},ember:{speed:32,spray:'breaker'},lumen:{speed:54,spray:'impact'},volt:{speed:56,spray:'arc'}},'bolt speeds are unchanged (Volt fires a lightning bolt now)');
assert.equal(chargeSeconds,.78);assert.equal(chargedCost,39);

// ---- 3. firing starts the signature, never touches gameplay state ---------------------------------------------------
function arena(id,dist=6){
 reset();mode='play';preferences.motion=false;suit=id;suitChange=null;for(const s of suitAll)suitGot.add(s);breaker=arc=frost=true;
 Object.assign(p,{x:0,y:40,z:0,dx:0,dy:0,dz:1});swimYaw=0;stamina=100;attackCooldown=0;attack=0;dodge=0;lock=null;shots.length=0;
 resetSuitFx();vfx.clearFx();
 const e=enemies[0];Object.assign(e,{x:0,y:40,z:dist,hp:50,maxHp:50,flash:0,frozen:0,chill:0,wind:0,cool:99});
 for(const o of enemies)if(o!==e){o.x=500;o.z=500}
 return e;
}
for(const id of ids){
 for(const heavy of [false,true]){
  if(heavy&&!suits[id].traits.charge)continue;
  const foe=arena(id);const hp0=foe.hp,fx0=vfx.fxCount();
  waterShot(heavy);
  const st=shotFx.state;
  assert(st&&st.id===id&&st.heavy===heavy,id+(heavy?' charged':' tap')+' marks the shot');
  assert(vfx.fxCount()>fx0,id+(heavy?' charged':' tap')+' spawns a muzzle effect');
  assert(shotFx.glowAmount()>.5,id+' glows right after firing');
  assert(shotFx.bodyTint().some(v=>v>0),id+' flashes the body');
  assert(attackCooldown===(heavy?suits[id].traits.heavyCooldown:suits[id].traits.cooldown),id+' cooldown follows the trait');
  const need=(heavy?chargedCost:suits[id].cost)*suits[id].traits.staminaCost;
  assert(Math.abs((100-stamina)-need)<.6,id+' costs '+need+' stamina, paid '+(100-stamina));
 }
}
// time ends the glow; reduced motion mutes it and freezes the pose
{
 arena('volt');waterShot(false);time+=1;assert.equal(shotFx.glowAmount(),0,'the glow ends');
 arena('breaker');waterShot(false);const A=new Float32Array(42),B=new Float32Array(42);
 time+=.1;shotFx.pose(A);preferences.motion=true;shotFx.pose(B);preferences.motion=false;
 assert(A.some(v=>v!==0)&&B.every(v=>v===0),'the pose pulse moves the body, and is off under reduced motion');
 assert(shotFx.glowAmount()>0,'reduced motion keeps a (quarter strength) glow');
}
// every rig bends the body differently
{
 const poses=new Set();
 for(const id of ids){arena(id);waterShot(false);time+=.1;const A=new Float32Array(42);shotFx.pose(A);poses.add(Array.from(A,v=>v.toFixed(3)).join());attackCooldown=0}
 assert.equal(poses.size,7,'seven different body poses');
}
// one tap deals the rig's base damage times its niche edge (suitEdge: Breaker point blank, Thermal vs soft bodies...)
{
 for(const [id,hp] of [['frost',1],['thermal',2],['breaker',3],['arc',2]]){
  const foe=arena(id,id==='breaker'?2.5:4),edge=suitEdge(foe,id,{dist:foe.z-p.z,struck:1});waterShot(false);for(let i=0;i<90;i++)advanceShots(1/60);
  assert(Math.abs(50-foe.hp-hp*powerFactor()*edge)<1e-9,id+' deals its base damage x'+edge.toFixed(2)+': '+(50-foe.hp));
 }
}

// ---- 4. the drawing: distinct, bounded, governed ---------------------------------------------------------------------------
const calls={tube:0,poly:0,sprite:0,sphere:0,colors:new Set()};
const realBranch=branch,realPolygon=polygon,realSprite=lxSprite,realMesh=mesh;
function count(fn){
 calls.tube=calls.poly=calls.sprite=calls.sphere=0;calls.colors=new Set();
 branch=(a,b,r1,r2,color,...rest)=>{calls.tube++;calls.colors.add(String(color).slice(0,7));};
 polygon=(v,color)=>{calls.poly++;calls.colors.add(String(color).slice(0,7));};
 lxSprite=(x,y,z,r,hex)=>{calls.sprite++;calls.colors.add(String(hex).slice(0,7));return true};
 mesh=(x,y,z,rx,ry,rz,colors)=>{calls.sphere++;for(const c of colors)calls.colors.add(String(c).slice(0,7));};
 try{fn()}finally{branch=realBranch;polygon=realPolygon;lxSprite=realSprite;mesh=realMesh}
 return {tube:calls.tube,poly:calls.poly,sprite:calls.sprite,sphere:calls.sphere,colors:[...calls.colors]};
}
Object.assign(cam,{x:4,y:40,z:-8});
const bolt=(kind,extra={})=>({x:0,y:40,z:3,dx:0,dy:0,dz:1,age:.2,t:.3,speed:40,kind,phase:0,travel:8,...extra});
const draw={};
for(const kind of ['tide','frost','ember','lumen'])draw[kind]=count(()=>shotFx.drawBolt(kind,bolt(kind,kind==='tide'?{speed:60}:{}),0));
draw.tideHeavy=count(()=>shotFx.drawBolt('tide',bolt('tide',{heavy:true,speed:66}),0));
for(const [k,v] of Object.entries(draw))assert(v.tube+v.poly+v.sprite+v.sphere>0&&v.tube+v.poly+v.sprite+v.sphere<=170,k+' projectile stays within its budget: '+JSON.stringify({t:v.tube,p:v.poly,s:v.sprite,m:v.sphere}));
assert.equal(new Set(['tide','frost','ember','lumen'].map(k=>draw[k].colors.sort().join())).size,4,'the four bolts use four different colour sets');
assert(draw.frost.tube>draw.tide.tube&&draw.lumen.poly>0&&draw.tide.poly>draw.frost.poly,'frost is cones, lumen has flare quads, tide is rings');
assert(draw.tideHeavy.poly>draw.tide.poly,'the charged jet adds rings');
// economy / fast quality draws less
for(const kind of ['tide','frost','ember','lumen']){
 const full=draw[kind],total=v=>v.tube+v.poly+v.sprite+v.sphere;
 preferences.quality='fast';const lean=count(()=>shotFx.drawBolt(kind,bolt(kind,kind==='tide'?{speed:60}:{}),0));preferences.quality='balanced';
 economy=true;const eco=count(()=>shotFx.drawBolt(kind,bolt(kind,kind==='tide'?{speed:60}:{}),0));economy=false;
 assert(total(lean)<total(full)&&total(eco)<total(full),kind+' draws less at fast quality and in economy: '+total(full)+' > '+total(lean)+'/'+total(eco));
}
// the charge shape of each rig that can charge
const chargeDraw={};
for(const id of ['tide','frost','thermal','lumen','volt']){
 chargeDraw[id]=count(()=>assert(shotFx.drawCharge(id,[0,40,3],1,true,[0,0,1])));
 const half=count(()=>shotFx.drawCharge(id,[0,40,3],.3,false,[0,0,1]));
 assert(chargeDraw[id].tube+chargeDraw[id].poly+chargeDraw[id].sprite>=half.tube+half.poly+half.sprite&&chargeDraw[id].tube+chargeDraw[id].poly+chargeDraw[id].sprite<=140,id+' charge grows and stays cheap');
}
assert.equal(new Set(Object.values(chargeDraw).map(v=>v.colors.sort().join())).size,5,'five different charge looks');
assert.equal(shotFx.drawCharge('breaker',[0,40,3],1,true,[0,0,1]),false,'Breaker and Arc do not charge');
// Arc ribbons
{
 const r={a:{x:0,y:40,z:0},b:{x:0,y:40,z:4},age:.1,life:.5,ribbon:true};
 const full=count(()=>shotFx.drawRibbon(r));preferences.quality='fast';const lean=count(()=>shotFx.drawRibbon(r));preferences.quality='balanced';
 assert(full.tube>=20&&full.tube<=60&&lean.tube<full.tube,'a tethered ribbon of helical strands, fewer when lean: '+full.tube+'/'+lean.tube);
 assert(full.colors.some(c=>/^#(35f0b8|00d9c0|b8ffe6)/i.test(c)),'Arc ribbons are green-teal');
}

// From the normal chase camera (about 8 m behind Sola) a flying bolt must not shrink to a speck: its size grows with the distance to
// the camera (up to a cap), and the hold-F orb floats above the muzzle so Sola's head does not hide it.
{
 const widest=fn=>{let w=0,m=0;const rb=branch,rm=mesh;branch=(a,b,r1,r2)=>{w=Math.max(w,r1,r2)};mesh=(x,y,z,rx)=>{m=Math.max(m,rx)};try{fn()}finally{branch=rb;mesh=rm}return Math.max(w,m)};
 for(const kind of ['tide','frost','ember','lumen']){
  const at=z=>widest(()=>shotFx.drawBolt(kind,bolt(kind,{z,speed:kind==='tide'?60:40}),0));
  Object.assign(cam,{x:0,y:40,z:-8});const nearW=at(2),farW=at(18);
  assert(farW>nearW*1.4&&farW<=nearW*2.3,kind+' bolt grows with its distance from the camera and is capped: '+nearW.toFixed(2)+' -> '+farW.toFixed(2));
 }
 Object.assign(cam,{x:4,y:40,z:-8});
 const ys=[];const rm=mesh;mesh=(x,y)=>{ys.push(y)};try{shotFx.drawCharge('tide',[0,40,3],1,true,[0,0,1])}finally{mesh=rm}
 assert(ys.length&&ys.every(y=>y>40.2),'the hold-F orb floats above the muzzle line: '+ys.map(y=>y.toFixed(2)));
 let tubeR=0;const rb=branch;branch=(a,b,r1)=>{tubeR=Math.max(tubeR,r1)};
 try{shotFx.drawRibbon({a:{x:0,y:40,z:0},b:{x:0,y:40,z:4},age:.1,life:.5,ribbon:true})}finally{branch=rb}
 assert(tubeR>=.08,'Arc strands are thick enough to read from the chase camera: '+tubeR);
}
// Thermal's muzzle and impact flashes stay amber (a cream flash turns yellow under water)
for(const [name,make] of [['muzzle',()=>vfx.play('muzzle',0,40,0,{kind:'thermal',dir:[0,0,1]})],['impact',()=>shotFx.impact('ember',0,40,0,0,0,1,1)]]){
 vfx.clearFx();make();time+=.03;const c=count(()=>vfx.drawFx());
 assert(c.colors.some(x=>/^#ffa23c/i.test(x)),'Thermal '+name+' flash is amber');
}

// ---- 5. the hero bursts, per rig ----------------------------------------------------------------------------------------
{
 const heroes={frostNova:'frost',emberRing:'thermal',lumenShell:'lumen',voltWeb:'volt',breakerSlam:'breaker'};
 const colorSets=new Set(),peaks={};
 for(const [name,id] of Object.entries(heroes)){
  vfx.clearFx();const h=shotFx.hero(name,0,40,0,1,[0,0,1]);assert(h&&h.exists,name+' plays');
  let peak=0,cols=new Set();
  for(let i=0;i<70;i++){
   time+=1/60;
   const c=count(()=>vfx.drawFx());peak=Math.max(peak,c.tube+c.poly+c.sprite+c.sphere);c.colors.forEach(x=>cols.add(x));
  }
  peaks[name]=peak;assert(peak>10&&peak<=330,name+' stays within its primitive budget: '+peak);
  colorSets.add([...cols].sort().join());
 }
 assert.equal(colorSets.size,5,'five bursts with five colour sets');
 // the lean governor trims them
 economy=true;vfx.clearFx();shotFx.hero('emberRing',0,40,0,1,[0,0,1]);time+=.5;const eco=count(()=>vfx.drawFx());economy=false;
 vfx.clearFx();shotFx.hero('emberRing',0,40,0,1,[0,0,1]);time+=.5;const full=count(()=>vfx.drawFx());
 assert(eco.tube+eco.poly+eco.sprite<full.tube+full.poly+full.sprite,'economy draws a smaller fire ring');
 // muzzles and impacts differ per rig
 const muzzleColors=new Set(),impactColors=new Set();
 for(const id of ids){vfx.clearFx();vfx.play('muzzle',0,40,0,{kind:id,dir:[0,0,1]});time+=.1;muzzleColors.add(count(()=>vfx.drawFx()).colors.sort().join())}
 for(const kind of ['tide','frost','ember','lumen']){vfx.clearFx();shotFx.impact(kind,0,40,0,0,0,1,1);time+=.15;impactColors.add(count(()=>vfx.drawFx()).colors.sort().join())}
 assert.equal(muzzleColors.size,7,'seven muzzle effects');assert.equal(impactColors.size,4,'four impact bursts');
 // pool cap and effects switch
 vfx.clearFx();preferences.effects=false;assert.equal(shotFx.hero('frostNova',0,40,0,1),null,'the Visual effects setting turns the bursts off');preferences.effects=true;
}
// camera feel: Breaker shudders hardest, Lumen kicks the picture, nothing shakes under reduced motion
{
 const feelBefore=feel.punch;impact=0;feel.punch=0;arena('breaker');waterShot(false);const b=impact,pb=feel.punch;
 impact=0;feel.punch=0;arena('lumen');waterShot(true);const l=impact,pl=feel.punch;
 impact=0;feel.punch=0;arena('frost');waterShot(false);const f=impact;
 assert(b>.4&&b>l&&b>f,'Breaker shakes the camera: '+b);assert(pl>.4,'a charged Lumen flash kicks the picture: '+pl);assert(pb>.4);
 arena('breaker');preferences.motion=true;impact=0;feel.punch=0;attackCooldown=0;waterShot(false);assert(impact===0&&feel.punch===0,'no camera shake under reduced motion');preferences.motion=false;
 impact=0;feel.punch=feelBefore;
}
})()`,sandbox);
console.log('Passed suit-shots: seven distinct styles, bolts, charges, ribbons, bursts, budgets, governor, reduced motion, unchanged numbers');
