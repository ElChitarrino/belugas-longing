'use strict';
// Set pieces (campaign length, 2026-12-27). Authored side stories and sector beats that sit between the repairs and
// the boss: a short list of steps (investigate, wave, hold, escort, tunnel, run, stealth, salvage, miniboss), a story
// beat with briefing and outcome text (English and German), a reward and an optional prerequisite. The contract and
// the authoring guide live in docs/campaign/setpieces.md; per-sector data lives in setpieces-s1.js ... setpieces-s5.js
// and only calls registerSetpiece(). This file is the framework: registry, validation, site resolution, the runtime
// state machine, the step kinds, and the hooks into the objective, journal, chart, prompt and draw code.
//
// Rules this file keeps (tests/setpieces.cjs checks most of them):
//  - Positions come from the chapter geometry (an anchor leg like the sea logs) plus a deterministic clearing search.
//    Only independent hashes and static geometry are used; oceanChunk() is called, never changed, so
//    tests/ocean-gen.baseline.json stays byte-identical.
//  - Persistence is oceanHistory strings, which every save already carries: 'sp/<id>/go' (started), 'sp/<id>/s<k>'
//    (step k done) and 'sp/<id>/done'. Old saves load unchanged; a step in progress restarts its step on reload.
//  - Encounters add enemies on top of the open-water ones. They are pushed behind the authored roster and never
//    counted in `defeated`/`corpsePositions` (those only cover the first enemiesAt.length entries).
//  - Prefix `sp` keeps the global namespace clear (tests/game.cjs evals every script as one program).
const spDefs=[],spById=new Map(),spRejected=[];
const spSeconds=s=>Math.max(0,Number.isFinite(s)?s:0);
const spIsPair=v=>Array.isArray(v)&&v.length===2&&typeof v[0]==='string'&&typeof v[1]==='string'&&v[0].trim().length>0&&v[1].trim().length>0;
const spT=pair=>spIsPair(pair)?(preferences.language==='de'?pair[1]:pair[0]):'';
const spIsVec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const spDist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const spNear=(a,r)=>spDist(a,p)<r;
const spAnchorKeys=['p','b','r','s','z','t0','t1','t2'];
const spOreCount=3;
// ---------------------------------------------------------------------------------------------------------------
// Registry and validation
// ---------------------------------------------------------------------------------------------------------------
// A step kind supplies: check(step,def) -> problems[], enter(rs), tick(rs,dt) -> true when finished, goal(rs) -> point
// with a pair-localised label, optional leave(rs), draw(rs), prompt(rs), interact(rs), points(rs|def,step) for pacing.
const spKinds={};
function spValidate(def){
 const bad=[],need=(ok,msg)=>{if(!ok)bad.push(msg)};
 need(def&&typeof def==='object','definition must be an object');if(!def||typeof def!=='object')return bad;
 need(typeof def.id==='string'&&/^[a-z0-9-]+\/[a-z0-9-]+$/.test(def.id),'id must look like sector/name (lowercase, digits, hyphen)');
 need(!spById.has(def.id),'duplicate id '+def.id);
 need(Number.isInteger(def.sector)&&def.sector>=0&&def.sector<chapters.length,'sector must be 0..'+(chapters.length-1));
 need(spIsPair(def.title),'title must be [en,de]');
 need(def.critical===undefined||typeof def.critical==='boolean','critical must be a boolean');
 const req=def.requires;
 need(req===undefined||req&&typeof req==='object','requires must be an object');
 if(req&&typeof req==='object'){
  need(req.tasks===undefined||Number.isInteger(req.tasks)&&req.tasks>=0&&req.tasks<=3,'requires.tasks must be 0..3');
  need(req.rescued===undefined||typeof req.rescued==='boolean','requires.rescued must be a boolean');
  need(req.after===undefined||typeof req.after==='string','requires.after must be a set piece id');
 }
 const s=def.site;
 need(s&&typeof s==='object','site is required');
 if(s&&typeof s==='object'){
  need(spAnchorKeys.includes(s.from)&&spAnchorKeys.includes(s.to),'site.from/to must be one of '+spAnchorKeys.join(','));
  need(Number.isFinite(s.t)&&s.t>=-.3&&s.t<=1.3,'site.t must be -0.3..1.3 (0 = from, 1 = to; outside that range extends the leg)');
  need(Number.isFinite(s.lateral)&&Math.abs(s.lateral)<=60,'site.lateral must be a number within 60');
  need(s.radius===undefined||Number.isFinite(s.radius)&&s.radius>=12&&s.radius<=70,'site.radius must be 12..70');
  need(s.height===undefined||Number.isFinite(s.height)&&s.height>=4&&s.height<=24,'site.height must be 4..24');
  need(s.trigger===undefined||Number.isFinite(s.trigger)&&s.trigger>=8&&s.trigger<=40,'site.trigger must be 8..40');
 }
 need(Array.isArray(def.steps)&&def.steps.length>=1&&def.steps.length<=7,'steps must hold 1..7 entries');
 if(Array.isArray(def.steps))def.steps.forEach((st,k)=>{
  const kind=st&&spKinds[st.kind];
  need(!!kind,'step '+k+' has an unknown kind '+(st&&st.kind));
  need(st&&spIsPair(st.label),'step '+k+' needs a label [en,de]');
  for(const key of ['intro','text','prompt'])need(!st||st[key]===undefined||spIsPair(st[key]),'step '+k+' '+key+' must be [en,de]');
  if(kind&&kind.check)for(const m of kind.check(st,def))bad.push('step '+k+' ('+st.kind+'): '+m);
 });
 const r=def.reward;
 need(r&&typeof r==='object','reward is required');
 if(r&&typeof r==='object'){
  need(Number.isFinite(r.xp)&&r.xp>=0&&r.xp<=400,'reward.xp must be 0..400');
  need(Number.isInteger(r.pearls??0)&&(r.pearls??0)>=0&&(r.pearls??0)<=40,'reward.pearls must be 0..40');
  need(r.items===undefined||r.items&&typeof r.items==='object'&&Object.entries(r.items).every(([k,v])=>['salve','air','force','current'].includes(k)&&Number.isInteger(v)&&v>=1&&v<=3),'reward.items keys must be salve/air/force/current, 1..3 each');
  need(r.ore===undefined||Array.isArray(r.ore)&&r.ore.every(o=>Array.isArray(o)&&Number.isInteger(o[0])&&o[0]>=0&&o[0]<spOreCount&&Number.isInteger(o[1])&&o[1]>=1&&o[1]<=4),'reward.ore must be [[kind 0..2, amount 1..4],...]');
  need(r.rep===undefined||Array.isArray(r.rep)&&r.rep.every(o=>Array.isArray(o)&&Number.isInteger(o[0])&&o[0]>=0&&o[0]<=2&&Number.isInteger(o[1])&&Math.abs(o[1])<=3),'reward.rep must be [[faction 0..2, amount],...]');
 }
 const st=def.story;
 need(st&&spIsPair(st.brief)&&spIsPair(st.outcome),'story.brief and story.outcome must be [en,de]');
 return bad;
}
function registerSetpiece(def){
 const problems=spValidate(def);
 if(problems.length){spRejected.push({id:def&&def.id,problems});if(typeof console!=='undefined'&&console.warn)console.warn('Set piece rejected: '+(def&&def.id)+' · '+problems.join(' | '));return null;}
 def.site={radius:20,height:7,trigger:18,...def.site};
 def.critical=!!def.critical;def.requires=def.requires||{};
 spDefs.push(def);spById.set(def.id,def);
 return def;
}
function spDef(id){return spById.get(id)}
function spOf(sector){return spDefs.filter(d=>d.sector===sector)}
// ---------------------------------------------------------------------------------------------------------------
// Persistence (oceanHistory strings) and availability
// ---------------------------------------------------------------------------------------------------------------
const spKey=(id,tag)=>'sp/'+id+'/'+tag;
function spDone(def){return oceanHistory.has(spKey(def.id,'done'))}
function spStarted(def){return oceanHistory.has(spKey(def.id,'go'))}
function spStepIndex(def){let k=0;while(k<def.steps.length&&oceanHistory.has(spKey(def.id,'s'+k)))k++;return k}
function spCount(){let n=0;for(const d of spDefs)if(spDone(d))n++;return n}
function spActive(){return !choir&&!tutorialActive&&typeof chapter==='number'&&chapter>=0&&Array.isArray(progress)}
function spAvailable(def){
 if(!spActive())return false;
 const st=progress[def.sector];
 if(!st||!st.briefed)return false;
 const q=def.requires;
 if(q.tasks!==undefined&&st.done.length<q.tasks)return false;
 if(q.rescued&&!st.rescued)return false;
 if(q.after&&!oceanHistory.has(spKey(q.after,'done')))return false;
 return !!spSite(def);
}
// Critical pieces that still stand between the player and the sector seal.
function spCriticalPending(sector){
 if(!spActive()||progress[sector]?.over)return [];
 return spDefs.filter(d=>d.critical&&d.sector===sector&&!spDone(d)&&spAvailable(d));
}
// ---------------------------------------------------------------------------------------------------------------
// Sites: an anchor leg like the sea logs plus a deterministic search for open water
// ---------------------------------------------------------------------------------------------------------------
function spAnchor(i,key){
 const c=chapters[i];
 return key==='p'?(i?chapters[i-1].seal:exit):key==='b'?c.briefing:key==='r'?c.rescue:key==='s'?c.seal:key==='z'?{x:0,y:3.55,z:c.bossZ}:c.tasks[Number(key[1])];
}
let spCache={seed:null,sites:new Map(),points:new Map(),chunks:new Map(),nets:new Map()};
function spCacheSync(){
 if(spCache.seed!==worldSeed)spCache={seed:worldSeed,sites:new Map(),points:new Map(),chunks:new Map(),nets:new Map()};
 return spCache;
}
function spChunk(a,b){
 const c=spCacheSync(),k=a+','+b;
 let ch=c.chunks.get(k);
 if(!ch){ch=oceanChunk(a,b);c.chunks.set(k,ch)}
 return ch;
}
// Rocks, spires and wrecks of the chunks around a point (same ellipsoid test blocked() uses).
function spSolidHit(x,y,z,r){return spRocksHit(spRocksNear(x,z,r+2),x,y,z,r)}
// The rocks, spires and wrecks within `range` of (x,z): collected once so a clearing is tested against a short list.
function spRocksNear(x,z,range){
 const out=[],c0=Math.floor((x-range)/chunkSize),c1=Math.floor((x+range)/chunkSize),d0=Math.floor((z-range)/chunkSize),d1=Math.floor((z+range)/chunkSize);
 for(let a=c0-1;a<=c1+1;a++)for(let b=d0-1;b<=d1+1;b++){
  const ch=spChunk(a,b);
  for(const group of [ch.rocks,ch.solids||[]])for(const c of group)if(Math.abs(c.x-x)<range+c.rx&&Math.abs(c.z-z)<range+c.rz)out.push(c);
 }
 return out;
}
function spRocksHit(list,x,y,z,r){
 for(const c of list){
  if(Math.abs(c.z-z)>=c.rz+r||Math.abs(c.x-x)>=c.rx+r)continue;
  if(((x-c.x)/(c.rx+r))**2+((y-c.y)/(c.ry+r))**2+((z-c.z)/(c.rz+r))**2<1)return true;
 }
 return false;
}
function spBad(x,y,z,r){
 if(y<bottomAt(x,z)+r+.2||y>seaLevel-6)return true;
 if(typeof tnCityNear==='function'&&tnCityNear(x,z,r+1.5))return true;
 if(typeof tnBlocked==='function'&&tnBlocked(x,z,r,y))return true;
 return spSolidHit(x,y,z,r);
}
function spTunnelNear(x,z,pad){
 if(typeof tnCellNet!=='function')return false;
 const gx=Math.floor(x/tnCell),gz=Math.floor(z/tnCell);
 for(let i=gx-1;i<=gx+1;i++)for(let j=gz-1;j<=gz+1;j++){
  const net=tnCellNet(i,j);
  if(net&&Math.hypot(net.x-x,net.z-z)<net.reach+pad)return true;
 }
 return false;
}
// Candidate offsets round the leg point: the leg point itself, then rings of growing radius (12 angles each, starting
// on the side of the leg that `site.lateral` names). Nearest first, so a clear spot close to the authored point wins.
function spCandidates(){
 const out=[];
 for(const shift of [0,.12,-.12,.25,-.25])for(const r of [0,18,38,62,90])for(let i=0;i<(r?8:1);i++)out.push([shift,r,i]);
 return out;
}
const spCandidateList=spCandidates();
// Rules per pass: the clearing is searched strictly first, then the rules relax one step at a time. `scale` shrinks the
// checked radius, `mission` is the clearance to repair, rescue, briefing and seal sites, `tunnel` the padding round a
// tunnel network (negative lets the clearing overlap the network's outer circle), `finds` keeps clear of chunk
// finds (relics, salvage, shrines, pods, dive rings), `shallow` is how far below the surface the seabed round the clearing must stay.
const spPasses=[
 {scale:1,mission:R=>Math.max(28,R+8),tunnel:R=>R+10,finds:true,shallow:24},
 {scale:.75,mission:R=>Math.max(24,R*.75+6),tunnel:()=>0,finds:false,shallow:20},
 {scale:.6,mission:()=>20,tunnel:()=>-24,finds:false,shallow:16}
];
// Returns '' when the spot is acceptable, otherwise the name of the first rule it breaks (used by spExplain).
function spSiteReject(x,y,z,R,rule,placed){
 for(const o of placed)if(Math.hypot(o.x-x,o.z-z)<R+o.r+12)return 'piece';
 if(spTunnelNear(x,z,rule.tunnel(R)))return 'tunnel';
 if(typeof seaLogs==='function')for(const l of seaLogs())if(Math.hypot(l.x-x,l.z-z)<R*.4+12)return 'sealog';
 const rings=[[0,1],[R*.5,6],[R,10]],pts=[];
 let high=0;
 for(const [rr,n] of rings)for(let k=0;k<n;k++){
  const a=k/n*TAU,sx=x+Math.cos(a)*rr,sz=z+Math.sin(a)*rr,up=bottomAt(sx,sz)>y-2.6;
  if(up&&rr<R)return 'seabed';
  if(up)high++;
  if(typeof tnCityNear==='function'&&tnCityNear(sx,sz,4))return 'city';
  pts.push([sx,sz]);
 }
 if(high>3)return 'seabed';   // at most three outer-ring points may be seabed above the site
 const rocks=spRocksNear(x,z,R+4);
 for(const [sx,sz] of pts)if(spRocksHit(rocks,sx,y,sz,1.4)||spRocksHit(rocks,sx,y+3,sz,1.4))return 'rock';
 if(rule.finds){
  const core=Math.min(R,16),cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
  for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++){
   const ch=spChunk(a,b);
   for(const f of [...ch.finds,...(ch.salvage||[]),ch.witch,ch.pod,ch.school,...(ch.dive?ch.dive.points:[])])
    if(f&&Number.isFinite(f.x)&&Math.hypot(f.x-x,f.z-z)<core+3)return 'find';
  }
 }
 return '';
}
// One search over the candidates; `why` (optional) counts the reason for every rejected candidate.
function spResolve(def,placed,why){
 const s=def.site,a=spAnchor(def.sector,s.from),b=spAnchor(def.sector,s.to),dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
 const px=-dz/len*Math.sign(s.lateral||1),pz=dx/len*Math.sign(s.lateral||1),base=Math.atan2(pz,px),off=Math.abs(s.lateral);
 const no=r=>{if(why)why[r]=(why[r]||0)+1;return null};
 // Candidates nearest to the authored point first.
 const goal=[a.x+dx*s.t+px*off,a.z+dz*s.t+pz*off];
 const order=spCandidateList.map(([shift,r,i])=>{
  const u=Math.min(1.35,Math.max(-.35,s.t+shift)),ang=base+i*TAU/8;
  return [a.x+dx*u+px*off+Math.cos(ang)*r,a.z+dz*u+pz*off+Math.sin(ang)*r];
 }).sort((m,n)=>Math.hypot(m[0]-goal[0],m[1]-goal[1])-Math.hypot(n[0]-goal[0],n[1]-goal[1]));
 for(const [passIndex,rule] of spPasses.entries()){
  const R=Math.max(12,s.radius*rule.scale),near=Math.max(28,rule.mission(s.radius));
  for(const [x,z] of order){
   if(Math.abs(x)>262){no('chart');continue}
   if(offshore(x,z)<R+4){no('district');continue}
   let missions=false;
   for(const t of missionSites)if(Math.hypot(t.x-x,t.z-z)<(passIndex>=3?20:near)){missions=true;break}
   if(missions){no('mission');continue}
   let top=bottomAt(x,z);
   if(top>seaLevel-rule.shallow){no('shallow');continue}
   for(let q=0;q<6;q++){const t=q*TAU/6;top=Math.max(top,bottomAt(x+Math.cos(t)*R*.5,z+Math.sin(t)*R*.5))}
   if(top>seaLevel-rule.shallow){no('shallow');continue}   // islands and their shoulders: the encounter needs open water
   const y=top+s.height,why2=spSiteReject(x,y,z,R,rule,placed);
   if(why2){no(why2);continue}
   return {id:def.id,x,y,z,r:R,pass:passIndex,drift:Math.hypot(x-goal[0],z-goal[1])};
  }
 }
 return null;
}
// Why a definition finds (or does not find) a site for the current seed: {reason:count}.
function spExplain(def){
 const placed=[],why={};
 for(const d of spDefs){if(d===def)break;if(d.sector!==def.sector)continue;const s=spSiteSync(d);if(s)placed.push(s)}
 return {site:spResolve(def,placed,why),why};
}
// Sites are resolved one piece at a time (spPrimeStep, one per frame) because the search touches tunnel networks and
// ocean chunks. spSite() only reads the cache; spSiteSync() resolves now (tests, pacing, restoring a saved route).
// A site only avoids the earlier pieces of its own sector, so resolving one piece never needs the whole registry.
function spSite(def){return spCacheSync().sites.get(def.id)||null}
function spSiteSync(def){
 const c=spCacheSync();
 if(!c.sites.has(def.id)){
  const placed=[];
  for(const d of spDefs){
   if(d.sector!==def.sector)continue;
   if(!c.sites.has(d.id))c.sites.set(d.id,spResolve(d,placed));
   const found=c.sites.get(d.id);
   if(d===def)break;
   if(found)placed.push(found);
  }
 }
 return c.sites.get(def.id)||null;
}
function spPrimeStep(){
 const c=spCacheSync();
 for(const d of spDefs)if(!c.sites.has(d.id)){spSiteSync(d);return true}
 return false;
}
function spPrimeAll(){while(spPrimeStep());}
// A step position: the site plus an [dx,dy,dz] offset, nudged out of rock and seabed (cached per seed).
// With `fromOff` the point is also the end of a straight swim from that offset: when seabed or rock blocks the straight
// line, the end swings round the start (and shortens) until the line is clear. Escorts use it for their destination.
function spPos(def,off,fromOff){
 const c=spCacheSync(),site=spSiteSync(def);
 if(!site)return null;
 const key=def.id+':'+off.join(',')+(fromOff?'<'+fromOff.join(','):'');
 let q=c.points.get(key);
 if(q)return q;
 if(fromOff){
  const a=spPos(def,fromOff),len=Math.hypot(off[0]-fromOff[0],off[2]-fromOff[2]),base=Math.atan2(off[2]-fromOff[2],off[0]-fromOff[0]);
  const clear=b=>{
   const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/3);
   for(let i=1;i<=n;i++){const t=i/n;if(spBad(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t,.7))return false}
   return true;
  };
  let first=spPos(def,off);
  if(!clear(first)){
   search:for(const sc of [1,.85,.7,.55])for(const turn of [.3,-.3,.6,-.6,.9,-.9,1.3,-1.3,1.8,-1.8,2.5,-2.5,3.1]){
    const cand=spPos(def,[fromOff[0]+Math.cos(base+turn)*len*sc,off[1],fromOff[2]+Math.sin(base+turn)*len*sc]);
    if(cand&&clear(cand)){first=cand;break search}
   }
  }
  q=first;c.points.set(key,q);return q;
 }
 let x=site.x+off[0],z=site.z+off[2],y=site.y+off[1];
 // Offsets that land on an island or its shoulders swing round the site and shrink until the water is open.
 if(bottomAt(x,z)>seaLevel-14){
  const len=Math.hypot(off[0],off[2]),base=Math.atan2(off[2],off[0]);
  search:for(const sc of [1,.8,.6,.4,.2])for(const turn of [0,.5,-.5,1,-1,1.6,-1.6,2.4,-2.4,3.1]){
   const cx=site.x+Math.cos(base+turn)*len*sc,cz=site.z+Math.sin(base+turn)*len*sc;
   if(bottomAt(cx,cz)<=seaLevel-14){x=cx;z=cz;break search}
  }
 }
 const x0=x,z0=z,y0=y;
 for(let t=0;t<16;t++){
  if(!spBad(x,y,z,.9))break;
  if(t%2===0)y+=2.4;else{const a=t*2.1;x=x0+Math.cos(a)*(1+t*.3);z=z0+Math.sin(a)*(1+t*.3);y=y0}
 }
 y=Math.max(bottomAt(x,z)+1.8,Math.min(seaLevel-8,y));
 q={x,y,z};c.points.set(key,q);return q;
}
// ---------------------------------------------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------------------------------------------
const sp={hist:null,seed:null,run:new Map(),hinted:new Set(),carry:null,clock:0,rank:{}};
function spEnsure(){
 if(sp.hist!==oceanHistory||sp.seed!==worldSeed){spClear();sp.hist=oceanHistory;sp.seed=worldSeed;sp.hinted.clear()}
}
function spClear(){for(const rs of [...sp.run.values()])spLeave(rs);sp.run.clear();sp.carry=null}
function spReset(){spClear();sp.hist=null;sp.seed=null}
function spRank(def,extra=0){return 3+def.sector*5+(extra|0)}
function spRole(name){return fauna.find(r=>r.name===name)}
// Enemy bookkeeping. Set-piece foes are pushed behind the authored roster and removed again when the step ends.
function spMob(rs,roleName,rank,x,y,z,opts={}){
 const role=spRole(roleName);
 if(!role)return null;
 const n=rs.serial=(rs.serial||0)+1;
 const e=assignRole({x,y,z,homeX:x,homeY:y,homeZ:z,kind:role.kind,sector:-1,boss:false,angle:Math.atan2(p.x-x,p.z-z),flash:0,wind:0,lunge:0,cool:1+(n%3)*.3,ax:0,ay:0,az:0,
  oceanId:'sp/'+rs.def.id+'/m'+rs.k+'.'+(rs.round|0)+'.'+n},role.id,rank);
 e.spOwner=rs.def.id;
 if(opts.hpMul){e.maxHp=e.hp=Math.max(1,Math.round(e.maxHp*opts.hpMul))}
 if(opts.elite){e.elite2=true;e.rank+=3}
 if(opts.name)e.role=Object.assign({},e.role,{name:spT(opts.name)||e.role.name});
 if(opts.patrol)e.spPatrol=true;
 rs.mobs.push(e);enemies.push(e);tuneEnemy(e);
 sparks(x,y,z,'#9fe9ff',8);
 return e;
}
// A free spot on a ring round `at` (the first of several angles that is not inside rock or seabed).
function spRingSpot(at,radius,index,count,phase=0,lift=0){
 for(let t=0;t<14;t++){
  const a=phase+(index+(t?t*.37:0))/count*TAU,r=radius*(1+(t>6?-.4:0)),x=at.x+Math.cos(a)*r,z=at.z+Math.sin(a)*r;
  let y=at.y+lift+(index%2?1.5:-.5);
  if(!spBad(x,y,z,.8)&&!blocked(x,z,.5,y))return {x,y,z};
  y=at.y+lift+3;
  if(!spBad(x,y,z,.8)&&!blocked(x,z,.5,y))return {x,y,z};
 }
 return {x:at.x,y:at.y+lift,z:at.z};
}
function spAlive(rs){return rs.mobs.filter(m=>m.hp>0)}
// Hunters that leave their home post and close in (the stock roaming code would walk them back).
function spPursue(rs,dt,range=13){
 for(const m of rs.mobs){
  if(!(m.hp>0)||m.spPatrol&&!m.spAlert)continue;
  m.alert=Math.max(m.alert||0,2);
  const dx=p.x-m.x,dy=p.y-m.y,dz=p.z-m.z,d=Math.hypot(dx,dy,dz)||1;
  if(d>range&&!m.wind&&!m.lunge&&!m.escapeTime&&!(m.frozen>0)){
   const s=Math.min(1,3.4*dt/d);move(m,dx*s,dz*s,.36,dy*s*.8);m.angle=Math.atan2(dx,dz);
   m.homeX=m.x;m.homeY=m.y;m.homeZ=m.z;
  }
 }
}
function spLeave(rs){
 for(const m of rs.mobs){
  const i=enemies.indexOf(m);if(i>=0)enemies.splice(i,1);
  if(typeof lock!=='undefined'&&lock===m)lock=null;
 }
 rs.mobs.length=0;
 const kind=spKinds[rs.step.kind];
 if(kind&&kind.leave)kind.leave(rs);
 if(sp.carry&&sp.carry.id===rs.def.id)sp.carry=null;
}
// A started piece whose step changed or finished gets a fresh runtime record.
function spEnter(def,site,k){
 const rs={def,site,k,step:def.steps[k],t:0,mobs:[],data:{},serial:0,round:0};
 const kind=spKinds[rs.step.kind];
 if(kind.enter)kind.enter(rs);
 if(rs.step.intro)announce(spT(rs.step.intro),6);
 return rs;
}
function spStart(def){
 oceanHistory.add(spKey(def.id,'go'));
 if(!def.critical&&(route===''||route.startsWith('setpiece/')))route='setpiece/'+def.id;
 announce(spT(def.title)+' · '+spT(def.story.brief),11);
 if(typeof mote==='object'){mote.flash=1.6;mote.receipt=spT(def.title)}
 if(typeof musicStinger==='function')musicStinger('discovery');
 tone(392,784,.4,.07);
 saveCampaign();updateHud();
}
function spStepDone(def,rs){
 oceanHistory.add(spKey(def.id,'s'+rs.k));
 const text=rs.step.text;
 spLeave(rs);sp.run.delete(def.id);
 sparks(p.x,p.y,p.z,'#ffe2a2',14);tone(440+rs.k*70,880,.3,.06);
 if(spStepIndex(def)>=def.steps.length){spFinish(def,text);return}
 if(text)announce(spT(text),7);
 saveCampaign();
}
function spFinish(def,text){
 oceanHistory.add(spKey(def.id,'done'));
 for(const id of [...oceanHistory])if(id.startsWith('sp/'+def.id+'/m'))oceanHistory.delete(id);
 const r=def.reward,notes=[];
 gainXP(r.xp);
 if(r.pearls){pearls+=r.pearls;notes.push('+'+r.pearls+' '+mt('pearls','Perlen'))}
 for(const [kind,n] of Object.entries(r.items||{})){inventory[kind]+=n;notes.push('+'+n+' '+({salve:mt('Kelp Salve','Tangsalbe'),air:mt('Air Pearl','Luftperle'),force:mt('Surge Cell','Kraftzelle'),current:mt('Current Capsule','Strömungskapsel')})[kind])}
 for(const [i,n] of r.ore||[]){const note=addOre(i,n);if(note)notes.push(note.replace(/^ · /,''))}
 for(const [i,n] of r.rep||[])addRep(i,n);
 if(route==='setpiece/'+def.id)route='';
 if(typeof mote==='object'){mote.flash=2.2;mote.receipt=spT(def.title)}
 if(typeof musicStinger==='function')musicStinger('discovery');
 sparks(p.x,p.y,p.z,'#ffe2a2',22);tone(494,988,.5,.07);
 announce((text?spT(text)+' · ':'')+spT(def.story.outcome)+' · +'+r.xp+' '+mt('XP','EP')+(notes.length?' · '+notes.join(' · '):''),12);
 noteVoyage('voices');
 updateHud();saveCampaign();
}
function spPlayerDown(){
 // The step restarts from its beginning; the site and finished steps stay.
 if(!sp.run.size)return;
 for(const rs of [...sp.run.values()]){spLeave(rs);sp.run.delete(rs.def.id)}
 sp.carry=null;
}
function spHurt(){
 const c=sp.carry;
 if(!c)return;
 const rs=sp.run.get(c.id);
 sp.carry=null;
 if(rs&&rs.data){rs.data.state=2;rs.data.drop={x:p.x,y:p.y,z:p.z};announce(mt('The crate slipped from your grip · Pick it up again','Die Kiste ist dir entglitten · Heb sie wieder auf'),3)}
}
function spTick(dt){
 if(choir||tutorialActive||!spDefs.length)return;
 spEnsure();
 spPrimeStep();
 if(!spActive())return;
 sp.clock+=dt;
 for(const def of spDefs){
  if(spDone(def)){const old=sp.run.get(def.id);if(old){spLeave(old);sp.run.delete(def.id)}continue}
  if(!spAvailable(def)){const old=sp.run.get(def.id);if(old){spLeave(old);sp.run.delete(def.id)}continue}
  const site=spSite(def),horizontal=Math.hypot(site.x-p.x,site.z-p.z);
  if(!spStarted(def)){
   if(horizontal<def.site.trigger&&Math.abs(site.y-p.y)<34)spStart(def);
   else if(horizontal<def.site.trigger*3.4&&!sp.hinted.has(def.id)){
    sp.hinted.add(def.id);
    announce(mt('A light burns in the water ahead · ','Voraus brennt ein Licht im Wasser · ')+spT(def.title)+' · '+Math.round(horizontal*metersPerUnit)+' m',5);
   }
   continue;
  }
  const k=spStepIndex(def);
  if(k>=def.steps.length){spFinish(def);continue}
  let rs=sp.run.get(def.id);
  if(rs&&rs.k!==k){spLeave(rs);rs=null}
  if(!rs){rs=spEnter(def,site,k);sp.run.set(def.id,rs)}
  rs.t+=dt;
  if(spKinds[rs.step.kind].tick(rs,dt))spStepDone(def,rs);
 }
}
// ---------------------------------------------------------------------------------------------------------------
// Step kinds
// ---------------------------------------------------------------------------------------------------------------
const spOffsetOk=(v,name)=>spIsVec(v)?[]:[name+' must be [dx,dy,dz]'];
const spRolesOk=(list,name)=>Array.isArray(list)&&list.length>=1&&list.length<=6&&list.every(n=>typeof n==='string'&&!!spRole(n))?[]:[name+' must list 1..6 role names from fauna'];
const spLabelPoint=(rs,point,label)=>({x:point.x,y:point.y,z:point.z,label,setpiece:rs.def.id,step:rs.k});
const spHeadingLabel=(label,point)=>spT(label)+' · '+Math.round(Math.hypot(point.x-p.x,point.y-p.y,point.z-p.z)*metersPerUnit)+' m';
// -- investigate: swim to a point; press E (or hold still for `hold` seconds) ---------------------------------------
spKinds.investigate={
 check:(s)=>[...spOffsetOk(s.at,'at'),...(s.hold===undefined||Number.isFinite(s.hold)&&s.hold>=0&&s.hold<=12?[]:['hold must be 0..12']),...(s.hold>0||spIsPair(s.prompt)?[]:['an E step needs a prompt [en,de]'])],
 enter(rs){rs.data={held:0};rs.at=spPos(rs.def,rs.step.at)},
 tick(rs,dt){
  const s=rs.step,r=s.r??2.8;
  if(!(s.hold>0))return false;
  if(spNear(rs.at,r)&&swimSpeed<1&&!attack&&!boost&&!dodge){rs.data.held+=dt;if(rs.data.held>=s.hold)return true}else rs.data.held=0;
  return false;
 },
 goal(rs){
  const s=rs.step,extra=s.hold>0&&rs.data.held>0?' · '+Math.min(100,Math.floor(rs.data.held/s.hold*100))+'%':'';
  return spLabelPoint(rs,rs.at,spT(s.label)+extra);
 },
 target(rs){return !(rs.step.hold>0)&&spNear(rs.at,rs.step.r??2.8)},
 prompt(rs){return 'E · '+spT(rs.step.prompt)},
 interact(rs){sparks(rs.at.x,rs.at.y,rs.at.z,'#ffe2a2',12);playFoley('relay',rs.at,.2);return true},
 points(def,s){return [spPos(def,s.at)]},
 draw(rs){spDrawMark(rs.at,rs.step.hold>0?2.4:1.4,'#ffe2a2')}
};
// -- wave: defeat one or more groups of enemies --------------------------------------------------------------------
spKinds.wave={
 check:(s)=>{
  const out=[...spOffsetOk(s.at,'at')];
  if(!Array.isArray(s.waves)||s.waves.length<1||s.waves.length>4)out.push('waves must hold 1..4 groups');
  else s.waves.forEach((w,i)=>out.push(...spRolesOk(w.roles,'waves['+i+'].roles')));
  return out;
 },
 enter(rs){rs.data={wave:-1,engaged:false,gap:0};rs.at=spPos(rs.def,rs.step.at)},
 tick(rs,dt){
  const s=rs.step,d=rs.data,away=spDist(rs.at,p);
  if(!d.engaged){
   if(away<(s.engage??36)){d.engaged=true;d.gap=.2;announce(spT(s.intro||s.label),3)}
   return false;
  }
  if(away>150){for(const m of rs.mobs){const i=enemies.indexOf(m);if(i>=0)enemies.splice(i,1)}rs.mobs.length=0;rs.round++;d.engaged=false;d.wave=-1;announce(mt('You drifted too far · Go back to the site','Zu weit weg · Kehre zum Ort zurück'),3);return false}
  spPursue(rs,dt);
  if(spAlive(rs).length)return false;
  if(d.wave+1>=s.waves.length)return true;
  if((d.gap-=dt)>0)return false;
  const w=s.waves[++d.wave];
  w.roles.forEach((name,i)=>{
   const at=spRingSpot(rs.at,(s.radius??14)+(w.spread??0),i,w.roles.length,d.wave*.9);
   spMob(rs,name,spRank(rs.def,w.rank),at.x,at.y,at.z);
  });
  if(d.wave>0)announce(spT(w.text||[ 'More hunters close in','Weitere Jäger rücken heran']),2.4);
  d.gap=1.2;
  return false;
 },
 goal(rs){
  const s=rs.step,live=spAlive(rs);
  if(!rs.data.engaged||!live.length)return spLabelPoint(rs,rs.at,spT(s.label));
  const near=live.reduce((a,b)=>spDist(a,p)<spDist(b,p)?a:b);
  return spLabelPoint(rs,near,spT(s.label)+' · '+live.length+' '+mt('left','übrig'));
 },
 points(def,s){return [spPos(def,s.at)]},
 draw(rs){if(!rs.data.engaged)spDrawMark(rs.at,2.6,'#ff9a73')}
};
// -- hold: stay inside a radius while the water pushes back ---------------------------------------------------------
spKinds.hold={
 check:(s)=>[...spOffsetOk(s.at,'at'),...(Number.isFinite(s.seconds)&&s.seconds>=10&&s.seconds<=120?[]:['seconds must be 10..120']),
  ...(s.pressure===undefined?[]:[...spRolesOk(s.pressure.roles,'pressure.roles'),...(Number.isFinite(s.pressure.every)&&s.pressure.every>=5&&Number.isInteger(s.pressure.max)&&s.pressure.max>=1&&s.pressure.max<=4?[]:['pressure.every must be >=5 and pressure.max 1..4'])])],
 enter(rs){rs.data={held:0,next:(rs.step.pressure?.first??6),waves:0};rs.at=spPos(rs.def,rs.step.at)},
 tick(rs,dt){
  const s=rs.step,d=rs.data,inside=spDist(rs.at,p)<(s.radius??7);
  if(inside){
   d.held+=dt;
   if(s.pressure&&(d.next-=dt)<=0){
    d.next=s.pressure.every;
    if(spAlive(rs).length<s.pressure.max){
     const roles=s.pressure.roles,name=roles[d.waves%roles.length],at=spRingSpot(rs.at,(s.radius??7)+11,d.waves,5,d.waves*1.7);
     spMob(rs,name,spRank(rs.def,s.pressure.rank),at.x,at.y,at.z);d.waves++;
     announce(spT(s.pressure.text||['Something stirs at the edge of the light','Am Rand des Lichts regt sich etwas']),2.4);
    }
   }
  }
  spPursue(rs,dt,11);
  return d.held>=s.seconds;
 },
 goal(rs){
  const s=rs.step,pct=Math.min(100,Math.floor(rs.data.held/s.seconds*100)),inside=spDist(rs.at,p)<(s.radius??7);
  return spLabelPoint(rs,rs.at,spT(s.label)+' · '+pct+'%'+(inside?'':' · '+mt('Return to the light','Zurück ins Licht')));
 },
 points(def,s){return [spPos(def,s.at)]},
 draw(rs){spDrawMark(rs.at,rs.step.radius??7,'#8cf5d8')}
};
// -- escort: lead a small group across open water ------------------------------------------------------------------
spKinds.escort={
 check:(s)=>[...spOffsetOk(s.at,'at'),...spOffsetOk(s.to,'to'),
  ...(Number.isInteger(s.members)&&s.members>=1&&s.members<=5?[]:['members must be 1..5']),
  ...(s.ambush===undefined?[]:Array.isArray(s.ambush)&&s.ambush.length<=3&&s.ambush.every(a=>Number.isFinite(a.at)&&a.at>.1&&a.at<.95&&!spRolesOk(a.roles,'x').length)?[]:['ambush must be up to 3 entries {at:.1-.95,roles:[...]}'])],
 enter(rs){
  const a=spPos(rs.def,rs.step.at);
  rs.at=a;rs.to=spPos(rs.def,rs.step.to,rs.step.at);
  rs.data={lead:{x:a.x,y:a.y,z:a.z},path:[],state:'waiting',fired:new Set(),total:Math.hypot(rs.to.x-a.x,rs.to.z-a.z)||1,pinned:false};
 },
 tick(rs,dt){
  const s=rs.step,d=rs.data,e=d.lead,away=spDist(e,p);
  if(d.state==='waiting'&&away<6){d.state='following';announce(spT(s.join||['They follow your light','Sie folgen deinem Licht']),4)}
  if(d.state==='waiting')return false;
  d.pinned=spAlive(rs).some(m=>spDist(m,e)<7);
  const toGoal=Math.hypot(rs.to.x-e.x,rs.to.z-e.z),progress=1-toGoal/d.total;
  for(const [i,a] of (s.ambush||[]).entries()){
   if(progress>=a.at&&!d.fired.has(i)){
    d.fired.add(i);
    a.roles.forEach((name,j)=>{const at=spRingSpot(e,12,j,a.roles.length,i*1.3);spMob(rs,name,spRank(rs.def,a.rank),at.x,at.y,at.z)});
    announce(spT(a.text||['Hunters ahead · Clear the way','Jäger voraus · Räume den Weg frei']),3);
   }
  }
  spPursue(rs,dt,11);
  if(away>26){d.hold=true}else if(away<12)d.hold=false;
  const tail=d.path.at(-1)??e;
  if(Math.hypot(p.x-tail.x,p.y-tail.y,p.z-tail.z)>.65)d.path.push({x:p.x,y:p.y,z:p.z});
  if(d.path.length>80)d.path.splice(0,d.path.length-80);
  if(!d.pinned&&!d.hold&&away>2.2&&d.path.length){
   const n=d.path[0],x=n.x-e.x,y=n.y-e.y,z=n.z-e.z,l=Math.hypot(x,y,z);
   if(l<.15)d.path.shift();else{const st=Math.min(l,dt*(away>8?10:s.speed??7.5))/l;move(e,x*st,z*st,.33,y*st)}
  }
  if(Math.hypot(rs.to.x-e.x,rs.to.z-e.z)<5&&away<9)return true;
  return false;
 },
 goal(rs){
  const d=rs.data,s=rs.step;
  if(d.state==='waiting')return spLabelPoint(rs,rs.at,spT(s.label));
  if(d.pinned)return spLabelPoint(rs,d.lead,spT(s.pinned||['Clear the water round the group','Räume das Wasser um die Gruppe'] ));
  if(d.hold)return spLabelPoint(rs,d.lead,mt('Wait for the group · They fall behind','Warte auf die Gruppe · Sie fallen zurück'));
  return spLabelPoint(rs,rs.to,spT(s.label)+' · '+Math.round(Math.hypot(rs.to.x-d.lead.x,rs.to.z-d.lead.z)*metersPerUnit)+' m');
 },
 points(def,s){return [spPos(def,s.at),spPos(def,s.to,s.at)]},
 draw(rs){
  const d=rs.data,e=d.lead,n=rs.step.members;
  for(let i=0;i<n;i++){
   if(!attends(e.x,e.y,e.z,3,68))break;
   const phi=i*1.25+time*.8,x=e.x+Math.cos(phi)*.6,y=e.y+Math.sin(phi)*.34,z=e.z-(i*.42);
   mesh(x,y,z,.2,.15,.34,['#f3f0e6','#cfd9dc','#8aa0a8'],phi,12);
   mesh(x,y+.22,z+.2,.05,.05,.05,['#fffbd8'],0,6,surface.light);
  }
  if(d.state==='waiting')spDrawMark(e,2.4,'#ffe2a2');
  spDrawMark(rs.to,3.2,'#8cf5d8');
 }
};
// -- tunnel: reach the deepest room of the nearest tunnel network (the light suit shows the way) ---------------------
function spTunnelPlan(site,reach){
 const c=spCacheSync(),key=site.id+':'+reach;
 if(c.nets.has(key))return c.nets.get(key);
 let best=null;
 if(typeof tnCellNet==='function'){
  const g0=Math.floor((site.x-reach)/tnCell),g1=Math.floor((site.x+reach)/tnCell),h0=Math.floor((site.z-reach)/tnCell),h1=Math.floor((site.z+reach)/tnCell);
  for(let i=g0;i<=g1;i++)for(let j=h0;j<=h1;j++){
   const net=tnCellNet(i,j);if(!net)continue;
   const d=Math.hypot(net.x-site.x,net.z-site.z);
   if(d<reach&&(!best||d<best.d)){
    const mouth=net.entrances.map(n=>net.nodes[n]).reduce((a,b)=>Math.hypot(a.x-site.x,a.z-site.z)<Math.hypot(b.x-site.x,b.z-site.z)?a:b);
    const room=net.nodes.filter(n=>n.kind==='room').sort((a,b)=>b.arc-a.arc)[0]??net.nodes.filter(n=>!n.entrance).sort((a,b)=>b.arc-a.arc)[0]??net.nodes[0];
    best={d,id:net.id,mouth:{x:mouth.x,y:mouth.y,z:mouth.z},room:{x:room.x,y:room.y,z:room.z}};
   }
  }
 }
 c.nets.set(key,best);return best;
}
spKinds.tunnel={
 check:(s)=>[...(s.reach===undefined||Number.isFinite(s.reach)&&s.reach>=100&&s.reach<=500?[]:['reach must be 100..500']),...(spIsPair(s.skip)?[]:['skip [en,de] is needed for seeds without a tunnel'])],
 enter(rs){rs.data={stage:0,plan:spTunnelPlan(rs.site,rs.step.reach??380)}},
 tick(rs){
  const d=rs.data,plan=d.plan;
  if(!plan){announce(spT(rs.step.skip),6);return true}
  if(d.stage===0&&(spDist(plan.mouth,p)<10||typeof tnState==='object'&&tnState.inside))d.stage=1;
  return !rs.step.prompt&&d.stage===1&&spDist(plan.room,p)<5.2;
 },
 target(rs){return !!rs.step.prompt&&rs.data.stage===1&&!!rs.data.plan&&spDist(rs.data.plan.room,p)<4},
 prompt(rs){return 'E · '+spT(rs.step.prompt)},
 interact(rs){const r=rs.data.plan.room;sparks(r.x,r.y,r.z,'#ffe2a2',12);playFoley('relay',r,.2);return true},
 goal(rs){
  const d=rs.data,plan=d.plan;
  if(!plan)return spLabelPoint(rs,rs.site,spT(rs.step.label));
  return spLabelPoint(rs,d.stage===0?plan.mouth:plan.room,spT(rs.step.label)+' · '+(d.stage===0?mt('Find the tunnel mouth','Finde den Tunneleingang'):mt('Follow the tunnel to its far room','Folge dem Tunnel bis zum hinteren Raum')));
 },
 points(def,s){
  const site=spSiteSync(def),plan=site&&spTunnelPlan(site,s.reach??380);
  return plan?[plan.mouth,plan.room]:[];
 },
 draw(rs){const plan=rs.data.plan;if(plan)spDrawMark(rs.data.stage?plan.room:plan.mouth,3.4,'#7af0ff')}
};
// -- run: pass a chain of gates against the clock; the course leans into the best current ------------------------------
function spCourse(def,step){
 const c=spCacheSync(),key=def.id+':course'+def.steps.indexOf(step),site=spSiteSync(def);
 if(c.points.has(key))return c.points.get(key);
 let gates;
 if(Array.isArray(step.gates))gates=step.gates.map(o=>spPos(def,o));
 else{
  const n=step.course.n,leg=step.course.leg;
  let best=0,bestScore=-1e9,cu={x:0,y:0,z:0,speed:0};
  for(let h=0;h<8;h++){
   const a=h*TAU/8+(step.course.heading??0),dx=Math.cos(a),dz=Math.sin(a);
   let score=0;
   for(let i=0;i<n;i++){
    const x=site.x+dx*leg*(i-(n-1)/2),z=site.z+dz*leg*(i-(n-1)/2);
    if(typeof currentAt==='function'){currentAt(x,site.y,z,cu);score+=cu.x*dx+cu.z*dz}
    // Prefer headings whose gates are free of rock and seabed.
    if(spBad(x,site.y,z,1.2))score-=3;
   }
   if(score>bestScore){bestScore=score;best=a}
  }
  const dx=Math.cos(best),dz=Math.sin(best);
  gates=[];
  for(let i=0;i<n;i++)gates.push(spPos(def,[dx*leg*(i-(n-1)/2),(step.course.rise??0)*(i/(n-1)-.5),dz*leg*(i-(n-1)/2)]));
 }
 c.points.set(key,gates);return gates;
}
spKinds.run={
 check:(s)=>{
  const out=[];
  if(Array.isArray(s.gates)){if(s.gates.length<3||s.gates.length>9||!s.gates.every(spIsVec))out.push('gates must be 3..9 offsets [dx,dy,dz]')}
  else if(!(s.course&&Number.isInteger(s.course.n)&&s.course.n>=3&&s.course.n<=9&&Number.isFinite(s.course.leg)&&s.course.leg>=14&&s.course.leg<=40))out.push('give gates:[[dx,dy,dz]...] or course:{n:3..9,leg:14..40}');
  if(s.limit!==undefined&&!(Number.isFinite(s.limit)&&s.limit>=10&&s.limit<=120))out.push('limit must be 10..120 seconds');
  return out;
 },
 enter(rs){rs.gates=spCourse(rs.def,rs.step);rs.limit=rs.step.limit??Math.ceil(rs.gates.reduce((s,g,i)=>i?s+spDist(g,rs.gates[i-1]):0,0)/6.4+7);rs.data={i:0,t:0,run:false}},
 tick(rs,dt){
  const d=rs.data,g=rs.gates[d.i];
  if(spNear(g,3.1)){
   if(d.i===0)d.run=true,d.t=0;
   d.i++;tone(392*2**(d.i/6),659,.3,.06);sparks(g.x,g.y,g.z,'#ffedb5',8);
   if(d.i>=rs.gates.length)return true;
  }
  if(d.run){
   d.t+=dt;
   if(d.t>rs.limit){d.i=0;d.run=false;d.t=0;announce(mt('Too slow · Back to the first gate','Zu langsam · Zurück zum ersten Tor'),3.5)}
  }
  return false;
 },
 goal(rs){
  const d=rs.data,g=rs.gates[d.i];
  return spLabelPoint(rs,g,spT(rs.step.label)+' · '+(d.i+1)+'/'+rs.gates.length+(d.run?' · '+Math.max(0,Math.ceil(rs.limit-d.t))+' s':''));
 },
 points(def,s){return spCourse(def,s)},
 draw(rs){
  const d=rs.data;
  rs.gates.forEach((g,i)=>{if(i>=d.i&&i<=d.i+2)spDrawHoop(g,i===d.i,'#9fe9ff')});
 }
};
// -- stealth: slip past a patrol; being seen turns the patrol into a fight --------------------------------------------
spKinds.stealth={
 check:(s)=>[...spOffsetOk(s.at,'at'),...spOffsetOk(s.goal,'goal'),...(spIsVec(s.at)&&spIsVec(s.goal)&&Math.hypot(s.at[0]-s.goal[0],s.at[2]-s.goal[2])<(s.radius??14)+6?['goal must lie at least radius+6 beyond the patrol centre (at), or arriving finishes the step']:[]),...spRolesOk(s.watchers,'watchers'),
  ...(s.alarm===undefined?[]:spRolesOk(s.alarm,'alarm')),...(s.sight===undefined||Number.isFinite(s.sight)&&s.sight>=5&&s.sight<=16?[]:['sight must be 5..16'])],
 enter(rs){
  rs.at=spPos(rs.def,rs.step.at);rs.goalAt=spPos(rs.def,rs.step.goal);
  rs.data={built:false,alarm:false,seen:false};
 },
 tick(rs,dt){
  const s=rs.step,d=rs.data,away=spDist(rs.at,p);
  if(!d.built){
   if(away>(s.engage??60))return false;
   d.built=true;
   s.watchers.forEach((name,i)=>{
    const a=i/s.watchers.length*TAU,r=s.radius??14,x=rs.at.x+Math.cos(a)*r,z=rs.at.z+Math.sin(a)*r;
    const at=spRingSpot(rs.at,r,i,s.watchers.length,0);
    const e=spMob(rs,name,spRank(rs.def,s.rank),at.x,at.y,at.z,{patrol:true});
    if(e){e.spPhase=a;e.spDir=i%2?-1:1;e.spRadius=r}
   });
  }
  if(!d.alarm){
   for(const m of rs.mobs){
    if(!(m.hp>0))continue;
    m.spPhase+=dt*m.spDir*(2.3/m.spRadius);
    const tx=rs.at.x+Math.cos(m.spPhase)*m.spRadius,tz=rs.at.z+Math.sin(m.spPhase)*m.spRadius,ty=rs.at.y+Math.sin(m.spPhase*2)*1.2;
    const dx=tx-m.x,dz=tz-m.z,dy=ty-m.y,l=Math.hypot(dx,dy,dz)||1,st=Math.min(1,3*dt/l);
    move(m,dx*st,dz*st,.36,dy*st);m.angle=Math.atan2(dx,dz);m.homeX=m.x;m.homeY=m.y;m.homeZ=m.z;
    const dd=spDist(m,p),sneak=swimSpeed<2.5&&!boost&&!dodge?.62:1,sight=(s.sight??10)*sneak*(typeof coverSight==='function'?coverSight(m):1);
    const facing=Math.sin(m.angle)*(p.x-m.x)+Math.cos(m.angle)*(p.z-m.z)>-.2*dd;
    if(m.hp<m.maxHp||(dd<sight&&facing||dd<3.6)&&clearWater(m,p,dd)){spRaise(rs,m);break}
   }
  }else spPursue(rs,dt,12);
  return d.built&&spDist(rs.goalAt,p)<3;
 },
 goal(rs){
  const d=rs.data,s=rs.step;
  if(d.alarm)return spLabelPoint(rs,spAlive(rs)[0]??rs.goalAt,spT(s.alarmLabel||['Spotted · Fight on or slip away to the goal','Entdeckt · Kämpfe oder schleiche zum Ziel']));
  return spLabelPoint(rs,rs.goalAt,spT(s.label));
 },
 points(def,s){return [spPos(def,s.at),spPos(def,s.goal)]},
 draw(rs){spDrawMark(rs.goalAt,2.6,rs.data.alarm?'#ff9a73':'#b6c5ff')}
};
function spRaise(rs,seenBy){
 const d=rs.data;if(d.alarm)return;
 d.alarm=true;d.seen=true;
 for(const m of rs.mobs){m.spAlert=true;m.alert=6;m.cool=Math.min(m.cool,.6)}
 announce(mt('Spotted · The patrol closes in','Entdeckt · Die Patrouille rückt vor'),3);
 if(rs.step.alarm)rs.step.alarm.forEach((name,j)=>{const at=spRingSpot(rs.goalAt,16,j,rs.step.alarm.length,2.1);const e=spMob(rs,name,spRank(rs.def,rs.step.rank),at.x,at.y,at.z);if(e){e.spAlert=true;e.alert=6}});
 sparks(seenBy.x,seenBy.y,seenBy.z,'#ff9a73',12);
 if(typeof musicStinger==='function')musicStinger('alert');
}
// Patrol members that have not noticed Sola skip the stock attack code.
if(typeof advanceFoe==='function'){
 const spBaseFoe=advanceFoe;
 advanceFoe=function(e){if(e.spPatrol&&!e.spAlert&&e.hp>0)return true;return spBaseFoe.apply(this,arguments)};
}
// -- salvage: pick something up and carry it home; a hit knocks it loose ---------------------------------------------
spKinds.salvage={
 check:(s)=>[...spOffsetOk(s.from,'from'),...spOffsetOk(s.to,'to'),...(s.guards===undefined?[]:spRolesOk(s.guards,'guards')),...(spIsPair(s.prompt)?[]:['prompt [en,de] is needed for the pick-up'])],
 enter(rs){rs.from=spPos(rs.def,rs.step.from);rs.to=spPos(rs.def,rs.step.to);rs.data={state:0,drop:null}},
 tick(rs,dt){
  const d=rs.data,s=rs.step;
  if(d.state===1){
   spPursue(rs,dt,11);
   if(sp.carry?.id!==rs.def.id)d.state=2;
   if(spDist(rs.to,p)<3.4){sp.carry=null;return true}
  }else if(d.state===2&&!d.drop)d.drop={x:p.x,y:p.y,z:p.z};
  else if(d.state===2)spPursue(rs,dt,11);
  return false;
 },
 goal(rs){
  const d=rs.data,s=rs.step;
  if(d.state===0)return spLabelPoint(rs,rs.from,spT(s.label));
  if(d.state===2)return spLabelPoint(rs,d.drop,mt('Pick the crate up again','Heb die Kiste wieder auf'));
  return spLabelPoint(rs,rs.to,spT(s.deliver||['Deliver the crate','Bringe die Kiste hin'])+' · '+Math.round(spDist(rs.to,p)*metersPerUnit)+' m');
 },
 target(rs){
  const d=rs.data;
  return d.state===0&&spNear(rs.from,2.8)||d.state===2&&d.drop&&spNear(d.drop,2.8);
 },
 prompt(rs){return 'E · '+spT(rs.step.prompt)},
 interact(rs){
  const d=rs.data,first=d.state===0;
  d.state=1;d.drop=null;sp.carry={id:rs.def.id};
  if(first&&rs.step.guards){
   rs.step.guards.forEach((name,i)=>{const at=spRingSpot(rs.from,13,i,rs.step.guards.length,.6);spMob(rs,name,spRank(rs.def,rs.step.rank),at.x,at.y,at.z)});
   announce(spT(rs.step.alert||['Something heard you lift it','Etwas hat dich gehört']),3);
  }
  playFoley('crate',rs.from,.3);
  return false;
 },
 points(def,s){return [spPos(def,s.from),spPos(def,s.to)]},
 draw(rs){
  const d=rs.data;
  if(d.state===0)spDrawCrate(rs.from);
  else if(d.state===2&&d.drop)spDrawCrate(d.drop);
  else spDrawMark(rs.to,3,'#8cf5d8');
 }
};
// -- miniboss: one tougher named foe with optional escorts -------------------------------------------------------------
spKinds.miniboss={
 check:(s)=>[...spOffsetOk(s.at,'at'),...(typeof s.role==='string'&&spRole(s.role)?[]:['role must be a fauna role name']),
  ...(spIsPair(s.name)?[]:['name [en,de] is needed']),...(s.hpMul===undefined||Number.isFinite(s.hpMul)&&s.hpMul>=1&&s.hpMul<=3?[]:['hpMul must be 1..3 (elites already take x1.85)']),
  ...(s.adds===undefined?[]:spRolesOk(s.adds,'adds'))],
 enter(rs){rs.at=spPos(rs.def,rs.step.at);rs.data={engaged:false}},
 tick(rs,dt){
  const s=rs.step,d=rs.data,away=spDist(rs.at,p);
  if(!d.engaged){
   if(away<(s.engage??38)){
    d.engaged=true;
    const at=spRingSpot(rs.at,5,0,1,0);
    d.boss=spMob(rs,s.role,spRank(rs.def,s.rank??4),at.x,at.y,at.z,{elite:true,hpMul:s.hpMul??1.3,name:s.name});
    (s.adds||[]).forEach((name,i)=>{const a=spRingSpot(rs.at,12,i,s.adds.length,1.1);spMob(rs,name,spRank(rs.def,(s.rank??4)-2),a.x,a.y,a.z)});
    announce(spT(s.name)+' · '+spT(s.intro||['It has been waiting','Er hat gewartet']),4);
   }
   return false;
  }
  if(away>150){for(const m of rs.mobs){const i=enemies.indexOf(m);if(i>=0)enemies.splice(i,1)}rs.mobs.length=0;rs.round++;d.engaged=false;announce(mt('You drifted too far · Go back to the site','Zu weit weg · Kehre zum Ort zurück'),3);return false}
  spPursue(rs,dt,14);
  return !!d.boss&&!(d.boss.hp>0);
 },
 goal(rs){
  const s=rs.step,b=rs.data.boss;
  if(!rs.data.engaged||!(b&&b.hp>0))return spLabelPoint(rs,rs.at,spT(s.label));
  return spLabelPoint(rs,b,spT(s.label)+' · '+spT(s.name));
 },
 points(def,s){return [spPos(def,s.at)]},
 draw(rs){if(!rs.data.engaged)spDrawMark(rs.at,3,'#ff9a73')}
};
// ---------------------------------------------------------------------------------------------------------------
// Pacing support: the places a player visits for each step, in order (tools/pacing.cjs adds the dwell times)
// ---------------------------------------------------------------------------------------------------------------
function spWaypoints(def){
 const site=spSiteSync(def);
 if(!site)return [];
 const out=[{x:site.x,y:site.y,z:site.z}];
 for(const st of def.steps)for(const q of spKinds[st.kind].points(def,st))if(q)out.push(q);
 return out;
}
// ---------------------------------------------------------------------------------------------------------------
// Objective, prompt, journal, chart, draw
// ---------------------------------------------------------------------------------------------------------------
const spColor=def=>def.critical?'#ffd98a':'#9fe9ff';
function spGoalFor(def){
 const site=spSite(def);
 if(!site)return null;
 if(!spStarted(def))return {x:site.x,y:site.y,z:site.z,label:mt('Trace the signal · ','Folge dem Signal · ')+spT(def.title),setpiece:def.id,step:-1};
 const rs=sp.run.get(def.id);
 if(rs&&rs.k===spStepIndex(def)){
  const g=spKinds[rs.step.kind].goal(rs);
  if(g)return g;
 }
 const k=Math.min(def.steps.length-1,spStepIndex(def));
 return {x:site.x,y:site.y,z:site.z,label:spT(def.steps[k].label),setpiece:def.id,step:k};
}
// The main-story objective takes a critical piece that is started, or one that waits after the repairs.
function spCriticalGoal(chapterDef){
 const list=spCriticalPending(chapterDef.index);
 if(!list.length)return null;
 const state=progress[chapterDef.index];
 const started=list.find(spStarted);
 if(started)return spGoalFor(started);
 if(state.done.length>=chapterDef.tasks.length)return spGoalFor(list[0]);
 return null;
}
function spGoalForRoute(route){
 if(typeof route!=='string'||!route.startsWith('setpiece/'))return null;
 const def=spDef(route.slice(9));
 if(!def||spDone(def)||!spAvailable(def)||def.critical)return null;
 return spGoalFor(def);
}
function spRouteOk(value){
 // Restoring a saved route must not wait for the background priming.
 const def=typeof value==='string'&&value.startsWith('setpiece/')?spDef(value.slice(9)):null;
 if(def)spSiteSync(def);
 return !!spGoalForRoute(value);
}
function spTarget(){
 for(const rs of sp.run.values()){
  const kind=spKinds[rs.step.kind];
  if(kind.target&&kind.target(rs))return 'sp/'+rs.def.id;
 }
 return '';
}
function spInteract(key){
 const rs=sp.run.get(key.slice(3));
 if(!rs)return;
 const kind=spKinds[rs.step.kind];
 if(kind.interact&&kind.target&&kind.target(rs)){
  if(kind.interact(rs))spStepDone(rs.def,rs);else saveCampaign();
 }
}
function spPrompt(){
 for(const rs of sp.run.values()){
  const kind=spKinds[rs.step.kind];
  if(kind.target&&kind.target(rs)&&kind.prompt)return kind.prompt(rs);
 }
 return '';
}
if(typeof seaLogPrompt==='function'){
 const spBasePrompt=seaLogPrompt;
 seaLogPrompt=function(){return spPrompt()||spBasePrompt.apply(this,arguments)};
}
function spJournal(body,makeRoute){
 const defs=spDefs.filter(d=>spDone(d)||spAvailable(d));
 const title=document.createElement('h3');
 title.textContent=mt('Side stories','Nebengeschichten')+' · '+spCount()+' / '+spDefs.length;
 body.append(title);
 const blurb=document.createElement('p');
 blurb.textContent=mt('Distress signals and unfinished business between the repair sites. Gold ones stand between you and the sector seal, the others are optional.','Notrufe und offene Rechnungen zwischen den Reparaturorten. Goldene stehen zwischen dir und dem Sektorsiegel, die übrigen sind freiwillig.');
 body.append(blurb);
 for(const def of defs){
  if(spDone(def)){
   const row=document.createElement('p');row.textContent=spT(def.title)+' · '+spT(def.story.outcome);body.append(row);continue;
  }
  const site=spSite(def),meters=Math.round(Math.hypot(site.x-p.x,site.y-p.y,site.z-p.z)*metersPerUnit);
  const info=(def.critical?mt('Required · ','Pflicht · '):mt('Optional · ','Freiwillig · '))+localize(chapters[def.sector].name)+' · '+meters+' m '+bearing(site.x-p.x,site.z-p.z)+(spStarted(def)?' · '+mt('step ','Schritt ')+(Math.min(spStepIndex(def)+1,def.steps.length))+'/'+def.steps.length:'')+' · '+spT(def.story.brief);
  if(def.critical){
   const row=document.createElement('article'),h=document.createElement('h3'),t=document.createElement('p');
   h.textContent=spT(def.title);t.textContent=info;row.append(h,t);body.append(row);
  }else makeRoute('setpiece/'+def.id,spT(def.title),info);
 }
}
// Chart: a star at each open site, filled for gold pieces, drawn over the stock chart.
if(typeof drawChart==='function'){
 const spBaseChart=drawChart;
 drawChart=function(map,g){
  const r=spBaseChart.apply(this,arguments);
  try{spChart(g)}catch(e){}
  return r;
 };
}
function spChart(g){
 if(!spActive()||typeof chartView!=='object')return;
 const v=chartView;
 g.save();g.beginPath();g.rect(v.left,v.top,v.w,v.h);g.clip();
 for(const def of spDefs){
  if(spDone(def)||!spAvailable(def))continue;
  const s=spSite(def),x=v.x(s.x),y=v.z(s.z),r=def.critical?4.2:3.4;
  g.beginPath();
  for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;g[i?'lineTo':'moveTo'](x+Math.cos(a)*rr,y+Math.sin(a)*rr)}
  g.closePath();
  g.fillStyle=def.critical?spColor(def):'#081a21';g.fill();
  g.strokeStyle=spStarted(def)?'#ffffff':spColor(def);g.lineWidth=1.2;g.stroke();
 }
 g.restore();
}
if(typeof surveyKey==='function'){
 const spBaseKey=surveyKey;
 surveyKey=function(id,items,en,de){
  if(id==='chart'&&Array.isArray(items)&&!items.some(i=>i[2]==='side story'))items=[...items,['✦','#ffd98a','side story','Nebengeschichte']];
  return spBaseKey.call(this,id,items,en,de);
 };
}
// Visuals ------------------------------------------------------------------------------------------------------------
function spDrawMark(q,r,color){
 if(!attends(q.x,q.y,q.z,r+2,72))return;
 const t=preferences.motion?0:time;
 drawPressureRing(q.x,q.y,q.z,r,false,color+'a8');
 mesh(q.x,q.y+.14*Math.sin(t*1.7),q.z,.13,.26,.13,[color,'#217377'],t*.23,10,surface.light);
}
function spDrawCrate(q){
 if(!attends(q.x,q.y,q.z,2,72))return;
 const t=preferences.motion?0:time;
 mesh(q.x,q.y+.1*Math.sin(t*1.4),q.z,.42,.3,.34,['#a37b4c','#6e5036','#3d2e22'],.3,10,surface.metal);
 drawPressureRing(q.x,q.y-.2,q.z,1.2,false,'#ffd98a80');
}
function spDrawHoop(q,live,color){
 if(!attends(q.x,q.y,q.z,3,68))return;
 const r=2.9;
 const point=(a,d)=>[q.x+Math.cos(a)*d*yawCos,q.y+Math.sin(a)*d,q.z-Math.cos(a)*d*yawSin];
 for(let i=0;i<32;i++){
  const a=i/32*TAU,b=a+.17,active=live&&i%8===0;
  polygon([point(a,r),point(b,r),point(b,r+(active?.24:.085)),point(a,r+(active?.24:.085))],live?active?'#ffedb5':color:'#92cfdf7c',null,null,surface.light);
 }
}
function spDraw(){
 if(!spActive()||!spDefs.length)return;
 const t=preferences.motion?0:time;
 for(const def of spDefs){
  if(spDone(def)||!spAvailable(def))continue;
  const site=spSite(def);
  if(!spStarted(def)){
   if(!attends(site.x,site.y,site.z,4,160))continue;
   const color=spColor(def);
   drawPressureRing(site.x,site.y,site.z,3.6+.5*Math.sin(t*2),false,color+'a0');
   mesh(site.x,site.y+.2*Math.sin(t*1.3),site.z,.2,.4,.2,[color,'#217377'],t*.23,10,surface.light);
   mesh(site.x,site.y+.62,site.z,.08,.08,.08,['#ffffff'],t,6,surface.light);
   if(typeof lxAdd==='function')lxAdd('sp/'+def.id,site.x,site.y+.4,site.z,16,1,.85,.5,1.1,0,70);
   continue;
  }
  const rs=sp.run.get(def.id);
  if(rs){const k=spKinds[rs.step.kind];if(k.draw)k.draw(rs)}
 }
 if(sp.carry){
  const rs=sp.run.get(sp.carry.id);
  if(rs)mesh(p.x,p.y+1.05,p.z,.34,.25,.28,['#a37b4c','#6e5036','#3d2e22'],time*.5,10,surface.metal);
 }
}
if(typeof drawCrossing==='function'){
 const spBaseDraw=drawCrossing;
 drawCrossing=function(){const r=spBaseDraw.apply(this,arguments);try{spDraw()}catch(e){}return r};
}
// Keep this piece's enemies in the roster whenever the ocean stream rebuilds it.
if(typeof streamOcean==='function'){
 const spBaseStream=streamOcean;
 streamOcean=function(){
  const r=spBaseStream.apply(this,arguments);
  if(sp.run.size)for(const rs of sp.run.values())for(const m of rs.mobs)if(!enemies.includes(m))enemies.push(m);
  return r;
 };
}
if(typeof reset==='function'){
 const spBaseReset=reset;
 reset=function(){spReset();return spBaseReset.apply(this,arguments)};
}
