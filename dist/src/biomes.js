'use strict';
// Underwater biomes (v110). The open sea is split into big contiguous regions, each with its own fauna:
//   mixed   the old open-sea mix, so no enemy kind disappears from the campaign
//   turtle  Turtle reef: slow armoured sea turtles, many of them peaceful
//   kelp    Kelp & cave grounds: octopuses that hide in the weed
//   shark   Shark waters: reef sharks, bull sharks, hammerheads and packs
//   trench  Deep trench: deep squid, hostile sperm whales and, rarely, a giant kraken lair
// `biomeAt(x,z)` is a pure function of (worldSeed, x, z): a jittered Voronoi grid of 288-unit cells, each cell
// rolling a biome, bent by seabed depth (reefs need shallows, the trench needs deep water). The story district
// and everything within 90 units of the start stay mixed.
//
// The authored chapter enemies are never touched. Open-sea enemies are re-assigned at STREAM TIME by
// `reskinBiomes(chunk)`, a separate layer that runs after `oceanChunk()` returned (like `promoteElites`),
// uses its own `oh()` hashes (salts >= 1600) and never rolls inside the chunk generator, so the generator
// baseline (tests/ocean-gen.cjs) stays untouched. It keeps every enemy (count, rank, elite flag, position) and
// only swaps the role, re-running `assignRole`; `tuneEnemy` then re-scales toughness. Lairs (a giant kraken, a
// pod of hostile sperm whales) are extra enemies pushed into the lair's chunk, hashed per 640-unit lair cell.
const biomeList=[
 {id:'mixed',name:['Mixed waters','Gemischte Gewässer'],color:'#9fc7d8'},
 {id:'turtle',name:['Turtle reef','Schildkrötenriff'],color:'#7fe3a1'},
 {id:'kelp',name:['Kelp & cave grounds','Tang- und Höhlengründe'],color:'#9bd66a'},
 {id:'shark',name:['Shark waters','Haigewässer'],color:'#ff9c86'},
 {id:'trench',name:['Deep trench','Tiefseegraben'],color:'#b79bff'}
];
const biomeIds=biomeList.map(b=>b.id);
const biomeCell=288,biomeTrenchFrom=330,biomeHome=90;
// Role name per power step (0..5) of each biome; the step is the old role's variant (id % 6), so a level-1 reef
// shark never becomes a mini-boss. `keep` is the share of enemies left as they were (escorts, strays).
const biomeFauna={
 turtle:{keep:.18,roles:['Green sea turtle','Green sea turtle','Hawksbill turtle','Loggerhead turtle','Leatherback turtle','Ancient sea turtle']},
 kelp:{keep:.2,roles:['Reef octopus','Blue-ringed octopus','Kelp mimic octopus','Cuttlefish','Giant octopus','Giant squid']},
 shark:{keep:.15,roles:['Reef shark','Blue shark','Bull shark','Great hammerhead','Tiger shark','Great white']},
 trench:{keep:.12,roles:['Kraken spawn','Goblin shark','Vampire squid','Anglerfish','Giant squid','Deep sperm whale']}
};
let biomeSeed=null,biomeCache=new Map(),biomeCells=new Map();
function biomeName(id){const b=biomeList.find(v=>v.id===id)||biomeList[0];return battleText(b.name[0],b.name[1])}
// English key for the HUD label; ui.js localizes it.
function biomeEnglish(id){return (biomeList.find(v=>v.id===id)||biomeList[0]).name[0]}
function biomeVoronoi(x,z){
 const gx=Math.floor(x/biomeCell),gz=Math.floor(z/biomeCell);
 let best=Infinity,cell=null;
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const cx=gx+i,cz=gz+j,fx=(cx+.15+.7*oh(cx,cz,1650))*biomeCell,fz=(cz+.15+.7*oh(cx,cz,1651))*biomeCell;
  const d=(fx-x)*(fx-x)+(fz-z)*(fz-z);
  if(d<best){best=d;cell={cx,cz,fx,fz,roll:oh(cx,cz,1652)}}
 }
 return cell;
}
function biomeSeabed(x,z){return typeof seabed==='function'?seabed(x,z):seaLevel-110}
// A cell's biome is decided once, from its roll and the mean water depth around its centre, so a region
// never speckles with the seabed's own ripples.
function biomeOfCell(c){
 if(typeof offshore==='function'&&offshore(c.fx,c.fz)<=0)return 'mixed';
 const dist=Math.hypot(c.fx,c.fz);
 if(dist<biomeHome+biomeCell*.5)return 'mixed';
 let depth=0;
 for(const [dx,dz] of [[0,0],[110,0],[-110,0],[0,110],[0,-110]])depth+=seaLevel-biomeSeabed(c.fx+dx,c.fz+dz);
 depth/=5;
 const r=c.roll;
 if(r<.26)return 'mixed';
 if(r<.46)return depth<124?'turtle':'mixed';
 if(r<.66)return depth<130?'kelp':'mixed';
 if(r<.84)return 'shark';
 return dist>=biomeTrenchFrom&&depth>=112?'trench':'shark';
}
function biomeCompute(x,z){
 if(typeof offshore==='function'&&offshore(x,z)<=0)return 'mixed';
 if(Math.hypot(x,z)<biomeHome)return 'mixed';
 const c=biomeVoronoi(x,z),key=c.cx+','+c.cz;
 let id=biomeCells.get(key);
 if(id===undefined){id=biomeOfCell(c);biomeCells.set(key,id)}
 // The cell's heart is far from home; its near edge may not be.
 return id==='trench'&&Math.hypot(x,z)<biomeTrenchFrom?'shark':id;
}
function biomeAt(x,z){
 if(biomeSeed!==worldSeed){biomeSeed=worldSeed;biomeCache=new Map();biomeCells=new Map()}
 const key=((Math.floor(x/16)+4096)*8192+Math.floor(z/16)+4096);
 let id=biomeCache.get(key);
 if(id===undefined){
  if(biomeCache.size>6000)biomeCache.clear();
  id=biomeCompute((Math.floor(x/16)+.5)*16,(Math.floor(z/16)+.5)*16);biomeCache.set(key,id);
 }
 return id;
}
function biomeLabel(x,z){const id=biomeAt(x,z);return id==='mixed'?'':' · '+biomeEnglish(id)}
// ---------- lairs ----------
// One lair cell is 20 chunks (640 units). A kraken lair needs trench water at least 420 units from the start;
// a cachalot (sperm whale) lair needs trench water beyond 330. Candidate spots are hashed, the first valid one wins.
const lairCell=640;
function lairSites(lx,lz){
 const out=[];
 const spot=(salt,n)=>{
  for(let k=0;k<n;k++){
   const x=(lx+.1+.8*oh(lx,lz,salt+k*2))*lairCell,z=(lz+.1+.8*oh(lx,lz,salt+1+k*2))*lairCell;
   if(biomeAt(x,z)==='trench')return {x,z};
  }
  return null;
 };
 if(oh(lx,lz,1760)<.55){
  const s=spot(1762,8);
  if(s&&Math.hypot(s.x,s.z)>=420)out.push({kind:'kraken',...s,id:'lair/kraken/'+lx+','+lz});
 }
 if(oh(lx,lz,1790)<.6){
  const s=spot(1792,8);
  if(s&&!out.some(o=>Math.hypot(o.x-s.x,o.z-s.z)<90))out.push({kind:'cachalot',...s,id:'lair/cachalot/'+lx+','+lz});
 }
 return out;
}
function lairsInChunk(cx,cz){
 const x0=cx*chunkSize,z0=cz*chunkSize,lx=Math.floor(x0/lairCell),lz=Math.floor(z0/lairCell);
 return lairSites(lx,lz).filter(s=>s.x>=x0&&s.x<x0+chunkSize&&s.z>=z0&&s.z<z0+chunkSize);
}
// ---------- re-skinning ----------
function bioRole(name){return fauna.find(r=>r.name===name)||null}
function biomePick(biome,e,cx,cz,j){
 const table=biomeFauna[biome];if(!table)return null;
 if(oh(cx,cz,1700+j*4)<table.keep)return null;
 const old=e.role.id%6,h=oh(cx,cz,1701+j*4);
 let step=Math.max(0,Math.min(5,old+(h<.2?-1:h>.8?1:0)));
 let name=table.roles[step];
 // Sperm whales are deep mini-bosses: only for tougher foes, otherwise a giant squid stands in.
 if(name==='Deep sperm whale'&&((e.rank||1)<10||oh(cx,cz,1702+j*4)>.5))name='Giant squid';
 return bioRole(name);
}
function reskinBiomes(chunk){
 if(!chunk||chunk.biomeDone||!chunk.pack||typeof tutorialActive!=='undefined'&&tutorialActive)return;
 chunk.biomeDone=true;
 const cx=chunk.cx,cz=chunk.cz;
 chunk.pack.forEach((e,j)=>{
  if(!e.role||e.boss||e.biome!==undefined||String(e.oceanId).startsWith('watch/')||e.lair)return;
  const biome=biomeAt(e.homeX??e.x,e.homeZ??e.z);
  e.biome=biome;
  if(biome==='mixed')return;
  const role=biomePick(biome,e,cx,cz,j);
  if(!role||role.id===e.role.id)return;
  const bonus=e.maxHp-(e.role.hp+Math.floor((e.rank||1)/9)),rank=e.rank;
  assignRole(e,role.id,rank);
  if(bonus>0)e.maxHp=e.hp=e.hp+bonus;
  e.tuneKey=undefined;e.tuneBase=undefined;
  if(typeof biomeSetup==='function')biomeSetup(e,cx,cz,j);
 });
 for(const site of lairsInChunk(cx,cz))addLair(chunk,site);
}
// Lair denizens are extra enemies (the open-sea count only ever grows). Defeats are remembered by oceanId.
function addLair(chunk,site){
 if(typeof biomeLairEnemy!=='function')return;
 const list=biomeLairEnemy(chunk,site);
 for(const e of list)if(!oceanHistory.has(e.oceanId)&&!chunk.pack.some(o=>o.oceanId===e.oceanId))chunk.pack.push(e);
}
// Entering a biome for the first time is announced and remembered (journal/discovery key 'biome/<id>').
let biomeShown='';
function noteBiomeEntry(){
 if(typeof p==='undefined'||typeof offshore!=='function'||offshore(p.x,p.z)<=0)return;
 const id=biomeAt(p.x,p.z);
 if(id===biomeShown)return;
 biomeShown=id;
 if(id==='mixed'||typeof oceanHistory==='undefined'||oceanHistory.has('biome/'+id))return;
 oceanHistory.add('biome/'+id);
 if(typeof announce==='function')announce(battleText('Entering the ','Du erreichst: ')+biomeName(id),3.2);
}
function biomeStream(chunks){
 for(const c of chunks.values())reskinBiomes(c);
 noteBiomeEntry();
}
// ---------- seabed styles ----------
// The seabed has exactly three looks, one per region (docs/tools/seabed-styles.md):
//   0 watery    wet, glossy, caustic-rich, cool green-teal (the old Ribbon gardens floor)
//   1 volcanic  dark basalt, matte, faint ember cracks
//   2 sandy     warm yellow sand with ripples
// The style is a pure function of (worldSeed, x, z) built on the same jittered 288-unit Voronoi cells as the biomes
// and never rolls inside oceanChunk: turtle reef and kelp are watery, shark waters sandy, the deep trench volcanic.
// Mixed cells take the look of the habitat at the cell's heart (Ribbon gardens watery, Glass sponge beds sandy,
// Ember vents volcanic), so a mixed region is one look, never a speckle. The Voronoi lookup is bent by a slow noise
// (borders wiggle by up to 28 units, never run straight) and borders blend over about `seabedBlend` units. The start
// (the story district and a few hundred units around it) is one watery look that melts into the regions over
// `seabedHomeFade` units, so the first thing the player sees never changes abruptly.
const seabedStyleNames=['watery','volcanic','sandy'];
const seabedBlend=64,seabedWarp=28,seabedHomeRadius=300,seabedHomeFade=340;
const seabedBiomeStyle={turtle:0,kelp:0,shark:2,trench:1};
const seabedHeartStyle=[0,2,1];
const seabedWeights=[0,0,0],seabedNear=[];
function seabedHeart(c){
 const key=c.cx+','+c.cz;
 let id=biomeCells.get(key);
 if(id===undefined){id=biomeOfCell(c);biomeCells.set(key,id)}
 return id;
}
function seabedCellStyle(c,x,z){
 let id=seabedHeart(c);
 // As in biomeCompute: the cell's near edge may lie inside the start radius.
 if(id==='trench'&&Math.hypot(x,z)<biomeTrenchFrom)id='shark';
 const s=seabedBiomeStyle[id];
 return s!==undefined?s:seabedHeartStyle[habitatAt(c.fx,c.fz)];
}
// How much of the start look applies at a point: 1 within seabedHomeRadius of the story corridor (x=0, z -14..518),
// easing to 0 over seabedHomeFade units, with a slow noise so the fringe is never a circle or a line.
function seabedHome(x,z){
 const d=Math.hypot(x,z-Math.max(-14,Math.min(518,z)))+(zoneNoise(x,z,1832,160)-.5)*150;
 const t=Math.max(0,Math.min(1,(d-seabedHomeRadius)/seabedHomeFade));
 return 1-t*t*(3-2*t);
}
// Shared array [watery, volcanic, sandy] weights summing to 1. Copy it if you keep it.
function seabedStyleMix(x,z){
 if(biomeSeed!==worldSeed){biomeSeed=worldSeed;biomeCache=new Map();biomeCells=new Map()}
 const w=seabedWeights;
 w[0]=w[1]=w[2]=0;
 const home=seabedHome(x,z);
 if(home<1){
  const wx=x+(zoneNoise(x,z,1830,110)-.5)*2*seabedWarp,wz=z+(zoneNoise(x,z,1831,110)-.5)*2*seabedWarp;
  const gx=Math.floor(wx/biomeCell),gz=Math.floor(wz/biomeCell);
  // Every nearby cell takes a share that falls to zero when it is `seabedBlend` units farther away than the nearest one:
  // continuous everywhere, including where three cells meet.
  const near=seabedNear;let d1=Infinity,n=0;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const cx=gx+i,cz=gz+j,fx=(cx+.15+.7*oh(cx,cz,1650))*biomeCell,fz=(cz+.15+.7*oh(cx,cz,1651))*biomeCell;
   const d=Math.hypot(fx-wx,fz-wz);
   near[n++]={cx,cz,fx,fz,roll:oh(cx,cz,1652),d};
   if(d<d1)d1=d;
  }
  let total=0;
  for(let i=0;i<n;i++){
   const c=near[i],t=1-(c.d-d1)/seabedBlend;
   if(t<=0){c.share=0;continue}
   c.share=t*t*(3-2*t);total+=c.share;
  }
  for(let i=0;i<n;i++){
   const c=near[i];
   if(c.share>0)w[seabedCellStyle(c,x,z)]+=c.share/total;
  }
  if(home>0){for(let i=0;i<3;i++)w[i]*=1-home;w[0]+=home}
 }else w[0]=1;
 return w;
}
// Dominant style at a point: 0 watery, 1 volcanic, 2 sandy.
function seabedStyle(x,z){
 const w=seabedStyleMix(x,z);
 return w[0]>=w[1]&&w[0]>=w[2]?0:w[1]>=w[2]?1:2;
}
