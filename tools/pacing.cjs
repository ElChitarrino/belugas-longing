'use strict';
// Headless pacing MODEL for the main campaign. It is NOT a playthrough: it walks
// the authored objective coordinates at Sola's real swim speeds and adds fixed
// dwell times for activities that cannot be derived from geometry (dialogue,
// fights, menus). Every assumption is a named constant below so it can be argued
// with. Run: npm run pacing   (add --json for machine-readable output)
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(path.join(__dirname,'../tests/game.cjs'),'utf8').split('const nop=')[1].split('eval(game+')[0];
const quiet={...console,log:()=>{},warn:()=>{}};
const sandbox=vm.createContext({console:quiet,URLSearchParams,performance,requestAnimationFrame:()=>{},assert:require('node:assert/strict')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
sandbox.report=null;
vm.runInContext(`
// ---- Assumptions (seconds, units, ratios). Distances are world units, 5 m each.
const CRUISE=9.6;            // engine.js: base swim speed in units per second (Tide suit 11)
const FIELD=[1.0,1.35,1.8];  // route efficiency: best line, typical, wandering/avoiding enemies
const DWELL={briefing:30,repair:14,rescueFree:10,escortHandIn:12,boss:[60,100,160],spine:[12,20,35],
 upgrades:[0,25,60],death:[0,35,90],listen:6};
const ESCORT_SPEED=8;        // followRescue moves the group at 8-10 units per second
// Set pieces (dist/src/setpieces*.js, docs/campaign/setpieces.md). Dwell per step kind, [fast, typical, slow] seconds, on top of
// the swimming between waypoints. Fight times assume the stock enemy roles at the sector's rank; "slow" includes retries.
const SP={
 piece:[14,22,32],                    // briefing toast, outcome toast, reward pickup (once per piece)
 investigate:{e:[3,5,8],hold:[2,4,8]},// E press or listening: hold seconds are added
 wave:{each:[22,38,65]},              // per wave group
 hold:{extra:[3,8,16]},               // seconds of the step itself are added
 escort:{fight:[18,30,50],base:[6,10,16]},   // per ambush fight, setup
 tunnel:{inside:[24,38,60],skip:[2,3,4]},    // winding through the tunnel; no network in reach skips the step
 run:{retry:[0.2,0.9,2.4]},           // multiples of the time limit spent on failed attempts
 stealth:{each:[18,34,60]},
 salvage:{carry:[6,10,16],guards:[14,24,40]},
 miniboss:{fight:[40,65,110],adds:[8,14,24]}
};
const NEAR=38;               // optional site counts as "on route" within this distance (190 m)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function polyline(points){return points.reduce((s,q,i)=>i?s+dist(points[i-1],q):0,0)}
// Event timeline for one sector: objectives (type 'obj') and discoveries ('opt').
function projectTime(path,pt,arr,dep){
 // Time along the route at the nearest point of the polyline to pt, and the offset distance.
 let best={d:1e9,t:0};
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],l=dist(a,b)||1;
  const u=Math.max(0,Math.min(1,((pt.x-a.x)*(b.x-a.x)+(pt.y-a.y)*(b.y-a.y)+(pt.z-a.z)*(b.z-a.z))/(l*l)));
  const q={x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u},d=dist(q,pt);
  if(d<best.d)best={d,t:arr?dep[i-1]+(arr[i]-dep[i-1])*u:0};
 }
 return best;
}
// Waypoints and dwell time of one set piece for scenario k: {points:[{p,t,extra}], dwell, steps}
function pieceModel(def,k){
 const site=spSiteSync(def);
 if(!site)return null;
 const steps=[],pts=[{p:{x:site.x,y:site.y,z:site.z},t:0,name:def.id+' site'}];
 let dwell=SP.piece[k],fights=0;
 for(const st of def.steps){
  const q=spKinds[st.kind].points(def,st).filter(Boolean);
  let t=0,slow=0;
  switch(st.kind){
   case 'investigate':t=st.hold>0?st.hold+SP.investigate.hold[k]:SP.investigate.e[k];break;
   case 'wave':t=st.waves.length*SP.wave.each[k];fights+=st.waves.length;break;
   case 'hold':t=st.seconds+SP.hold.extra[k];if(st.pressure)fights+=1;break;
   case 'escort':t=SP.escort.base[k]+(st.ambush||[]).length*SP.escort.fight[k];fights+=(st.ambush||[]).length;
    if(q.length>1)slow=dist(q[0],q[1])*(1/ESCORT_SPEED-1/CRUISE)*FIELD[k];break;   // the group is slower than Sola
   case 'tunnel':t=q.length?SP.tunnel.inside[k]+(st.prompt?SP.investigate.e[k]:0):SP.tunnel.skip[k];break;
   case 'run':{const limit=st.limit??Math.ceil(polyline(q)/6.4+7);t=limit*0.55+limit*SP.run.retry[k];break}
   case 'stealth':t=SP.stealth.each[k];fights+=k===2?1:0;break;
   case 'salvage':t=SP.salvage.carry[k]+(st.guards?SP.salvage.guards[k]:0);fights+=st.guards?1:0;break;
   case 'miniboss':t=SP.miniboss.fight[k]+(st.adds?SP.miniboss.adds[k]:0);fights+=1;break;
   default:throw new Error('pacing: no dwell for set piece step kind '+st.kind);
  }
  steps.push({kind:st.kind,t:t+slow});
  q.forEach((p,j)=>pts.push({p,t:j===q.length-1?t+slow:0,name:def.id+' '+st.kind}));
  if(!q.length)pts[pts.length-1].t+=t;
 }
 dwell+=steps.reduce((n,x)=>n+x.t,0);
 pts[0].t=SP.piece[k];
 return {def,points:pts,dwell,steps,fights};
}
// Seconds for a stand-alone excursion from the main route to a piece and back (optional pieces).
function excursion(def,route,k){
 const m=pieceModel(def,k);
 if(!m)return null;
 const near=projectTime(route,m.points[0].p),swim=(near.d*2+polyline(m.points.map(x=>x.p)))*FIELD[k]/CRUISE;
 return {def,detour:near.d,total:swim+m.dwell,fights:m.fights};
}
function sectorModel(i,seed,eff){
 const c=chapters[i],prev=i?chapters[i-1].seal:exit;
 const boss={x:0,y:3.55,z:c.bossZ};
 const todo=[...c.tasks];const route=[prev,c.briefing];const stops=[{p:c.briefing,t:DWELL.briefing,kind:'obj',name:'briefing'}];
 let here=c.briefing;
 const withRescue=eff.rescue;
 if(withRescue){
  route.push(c.rescue);stops.push({p:c.rescue,t:DWELL.rescueFree,kind:'obj',name:'rescue'});
  // Escort goes back at ESCORT_SPEED, then waits for the hand-in.
  route.push(c.briefing);stops.push({p:c.briefing,t:DWELL.escortHandIn,kind:'obj',name:'hand-in',escort:true});
  here=c.briefing;
 }
 while(todo.length){
  todo.sort((a,b)=>dist(here,a)-dist(here,b));
  const t=todo.shift();route.push(t);stops.push({p:t,t:DWELL.repair,kind:'obj',name:t.label});here=t;
 }
 // Critical set pieces sit between the repairs and the boss (setpieces never gate anything else).
 const spCrit=[];
 if(typeof spOf==='function'&&eff.sp!==false){
  worldSeed=seed;generateDistrict();
  for(const def of spOf(i).filter(d=>d.critical)){
   const m=pieceModel(def,eff.k);if(!m)continue;
   spCrit.push(m);
   for(const pt of m.points){route.push(pt.p);stops.push({p:pt.p,t:pt.t,kind:'sp',name:pt.name})}
  }
 }
 route.push(boss);stops.push({p:boss,t:DWELL.boss[eff.k]+5*DWELL.spine[eff.k],kind:'obj',name:'boss + 5 patrols'});
 route.push(c.seal);stops.push({p:c.seal,t:DWELL.upgrades[eff.k]+DWELL.death[eff.k],kind:'obj',name:'seal'});
 // Timeline: arrival time at each vertex, departure = arrival + dwell. The leg
 // rescue -> briefing is the escort leg and moves at ESCORT_SPEED.
 const arr=[0];let acc=0,swim=0,dwell=0;
 for(let k=1;k<route.length;k++){
  const sec=dist(route[k-1],route[k])*FIELD[eff.k]/(withRescue&&k===3?ESCORT_SPEED:CRUISE);
  acc+=sec;swim+=sec;arr.push(acc);acc+=stops[k-1].t;dwell+=stops[k-1].t;
 }
 const dep=arr.map((t,k)=>t+(k?stops[k-1].t:0));
 return {route,stops,arr,dep,total:acc,swim,dwell,meters:polyline(route)*5,spCrit};
}
function optionalSites(i,seed){
 const out=[];
 const c=chapters[i];
 const zlo=(i?chapters[i-1].seal.z:84)-60,zhi=c.seal.z+60;
 for(const r of records)if(r.z>=c.start-30&&r.z<=c.end+30)out.push({p:r,kind:'record',name:r.title});
 for(const a of annexes)if(a.chapter===i){out.push({p:a.entry,kind:'annex',name:a.name});for(const t of a.tasks)out.push({p:t,kind:'annex',name:a.name})}
 const steps=crossingSteps[i+1]??[];
 for(const s of crossingSteps[i+1]??[])out.push({p:s,kind:'crossing',name:'Crossing '+(i+1)});
 // Seeded ocean chunks (relics, suit salvage, field dives) near the sector's footprint.
 worldSeed=seed;generateDistrict();
 const xs=[...c.tasks,c.briefing,c.seal,c.rescue].map(t=>t.x),zs=[...c.tasks,c.briefing,c.seal,c.rescue].map(t=>t.z);
 const x0=Math.min(...xs)-60,x1=Math.max(...xs)+60,z0=Math.min(...zs,i?chapters[i-1].seal.z:84)-60,z1=Math.max(...zs)+60;
 for(let cx=Math.floor(x0/chunkSize);cx<=Math.floor(x1/chunkSize);cx++)for(let cz=Math.floor(z0/chunkSize);cz<=Math.floor(z1/chunkSize);cz++){
  const ch=oceanChunk(cx,cz);
  for(const f of ch.finds)if(f.kind!=='star')out.push({p:f,kind:f.kind,name:f.label});
  if(ch.dive)out.push({p:ch.dive,kind:'dive',name:ch.dive.name});
 }
 if(typeof seaLogSites==='function')for(const s of seaLogSites(i))out.push({p:s,kind:'log',name:s.title});
 return out;
}
function longest(spans,total){
 // spans are [start,end] intervals of activity (a point event has start===end).
 const list=[...spans].sort((a,b)=>a[0]-b[0]);let end=0,g=0,at=0;
 for(const [a,b] of list){if(a-end>g){g=a-end;at=end}end=Math.max(end,b)}
 if(total-end>g){g=total-end;at=end}
 return {g,at};
}
const SEEDS=[1,42,7241];
const rows=[],scenarios=[['fast',0,{rescue:false,k:0}],['typical',1,{rescue:true,k:1}],['slow',2,{rescue:true,k:2}]];
const totals={fast:0,typical:0,slow:0},baseTotals={fast:0,typical:0,slow:0};
const prologue=(k)=>{
 // spawn -> Nera -> Ollo -> barricade -> warden -> exit
 const r=[spawn,npcSites[0],npcSites[1],barricade,{x:enemiesAt[3][0],z:enemiesAt[3][1],y:enemiesAt[3][2]},exit];
 const sw=polyline(r)*FIELD[k]/CRUISE;
 return {swim:sw,total:sw+[40,70,110][k]+[45,90,150][k]+[0,20,60][k],meters:polyline(r)*5};
};
const pro=scenarios.map(([n,k])=>prologue(k));
scenarios.forEach(([n],k)=>{totals[n]+=pro[k].total;baseTotals[n]+=pro[k].total});
const table=[{sector:'Lowmarket prologue',objectives:5,meters:Math.round(pro[1].meters),swim:pro[1].swim,total:pro[1].total,opt:'-',gap:'-',gapPct:''}];
const spStat=[];   // per sector: critical / optional set piece minutes (typical) averaged over SEEDS, for the projection
for(let i=0;i<chapters.length;i++){
 const sums={fast:0,typical:0,slow:0},base={fast:0,typical:0,slow:0};
 let m=null,optCount=0,gapSum=0,swimSum=0,totalSum=0,metersSum=0,objectives=0;const kinds={};
 const crit=[0,0,0],opt=[0,0,0],optCountSp=[0,0,0];
 for(const seed of SEEDS){
  for(const [name,k,eff] of scenarios){
   const withSp=sectorModel(i,seed,{...eff,k}),without=sectorModel(i,seed,{...eff,k,sp:false});
   sums[name]+=withSp.total;base[name]+=without.total;
   if(name==='typical'){m=withSp;swimSum+=withSp.swim;totalSum+=withSp.total;metersSum+=withSp.meters;objectives=withSp.stops.filter(x=>x.kind==='obj').length}
  }
  // optional set pieces: whole excursion at each scenario's speed
  worldSeed=seed;generateDistrict();
  for(const [name,k] of scenarios){
   const mm=sectorModel(i,seed,{...scenarios[k][2],k});
   crit[k]+=mm.spCrit.reduce((n,x)=>n+x.dwell,0);
   for(const def of (typeof spOf==='function'?spOf(i).filter(d=>!d.critical):[])){const e=excursion(def,mm.route,k);if(e){opt[k]+=e.total;if(k===1)optCountSp[k]++}}
  }
  const sites=optionalSites(i,seed).filter(x=>projectTime(m.route,x.p).d<NEAR);
  optCount+=sites.length;for(const x of sites)kinds[x.kind]=(kinds[x.kind]||0)+1;
  const times=[...m.stops.map((_,q)=>[m.arr[q+1],m.dep[q+1]]),...sites.map(x=>{const t=projectTime(m.route,x.p,m.arr,m.dep).t;return [t,t+DWELL.listen]})];
  gapSum+=longest(times,m.total).g;
 }
 const n=SEEDS.length,mean=v=>Math.round(v/n*10)/10;
 for(const name of Object.keys(totals))totals[name]+=sums[name]/n;
 for(const name of Object.keys(totals))baseTotals[name]+=base[name]/n;
 const pieces=typeof spOf==='function'?spOf(i):[];
 spStat.push({sector:i,critical:pieces.filter(d=>d.critical).length,optional:pieces.filter(d=>!d.critical).length,
  critMin:crit.map(v=>v/n),optMin:opt.map(v=>v/n),
  critGain:['fast','typical','slow'].map(name=>(sums[name]-base[name])/n)});
 table.push({sector:chapters[i].name,objectives,meters:Math.round(metersSum/n),swim:swimSum/n,total:totalSum/n,opt:mean(optCount),
  kinds:Object.fromEntries(Object.entries(kinds).map(([k,v])=>[k,mean(v)])),gap:gapSum/n,
  sp:pieces.length,spCrit:pieces.filter(d=>d.critical).length});
}
// Optional layer: The Last Crossing (six episodes) as a bounded add-on, run once.
const crossingMin=[0,1,2].map(k=>crossingSteps.reduce((s,steps,i)=>{
 const from=i?chapters[i-1].seal:exit;const pts=[from,...steps];
 return s+polyline(pts)*FIELD[k]/CRUISE+steps.length*DWELL.listen*(k+1)/1.5+(i===4?24:0);
},0));
// Set pieces: what they add, and a projection for sectors that have none yet (they get the mean of the sectors that do).
const have=spStat.filter(r=>r.critical+r.optional>0),lack=spStat.filter(r=>r.critical+r.optional===0);
const meanOf=(list,f,k)=>list.length?list.reduce((n,r)=>n+f(r)[k],0)/list.length:0;
const optAll=[0,1,2].map(k=>spStat.reduce((n,r)=>n+r.optMin[k],0));
const projection=[0,1,2].map(k=>({critical:totals[['fast','typical','slow'][k]]+lack.length*meanOf(have,r=>r.critGain,k),
 optional:optAll[k]+lack.length*meanOf(have,r=>r.optMin,k)}));
report={table,totals,baseTotals,crossingMin,pro,spStat,optAll,projection,sectorsWith:have.length,sectorsWithout:lack.length};
`,sandbox);
const {table,totals,baseTotals,crossingMin,spStat,optAll,projection,sectorsWithout}=sandbox.report;
const min=s=>(s/60).toFixed(1);
if(process.argv.includes('--json')){console.log(JSON.stringify(sandbox.report,null,1));process.exit(0)}
console.log('BELUGA PACING MODEL (not a playthrough). 1 unit = 5 m. Cruise 9.6 u/s = 48 m/s. Typical scenario shown.\n');
const pad=(s,n)=>String(s).padEnd(n),lpad=(s,n)=>String(s).padStart(n);
console.log(pad('Sector',20)+lpad('route m',9)+lpad('swim min',10)+lpad('total min',11)+lpad('objectives',12)+lpad('optional*',11)+lpad('set pcs',9)+lpad('longest gap',13));
for(const r of table){
 console.log(pad(r.sector,20)+lpad(r.meters,9)+lpad(min(r.swim),10)+lpad(min(r.total),11)+lpad(r.objectives,12)+lpad(r.opt,11)+lpad(r.sp===undefined?'-':r.sp+' ('+r.spCrit+'c)',9)+lpad(typeof r.gap==='number'?min(r.gap)+' min':r.gap,13)+(r.kinds?'  '+Object.entries(r.kinds).map(([k,v])=>k+':'+v).join(' '):''));
}
console.log('\n* optional sites within 190 m of the main route, mean over seeds 1, 42, 7241 (records, side areas, relics, suits, field dives, Last Crossing steps, sea logs).');
console.log('\nEstimated first completion, critical path only (all five sectors):');
for(const k of ['fast','typical','slow'])console.log('  '+pad(k,8)+lpad(min(totals[k]),6)+' min');
console.log('  (before set pieces: '+['fast','typical','slow'].map(k=>min(baseTotals[k])).join(' / ')+' min; critical set pieces add '+['fast','typical','slow'].map(k=>min(totals[k]-baseTotals[k])).join(' / ')+' min)');
console.log('Set pieces (critical ones are in the total above, minutes per sector fast / typical / slow):');
for(const r of spStat)console.log('  '+pad(table[r.sector+1].sector,20)+r.critical+' critical +'+r.optional+' optional   critical adds '+r.critGain.map(v=>min(v)).join(' / ')+'   optional (all, incl. detour) '+r.optMin.map(v=>min(v)).join(' / '));
console.log('All optional set pieces together add '+optAll.map(min).join(' / ')+' min (fast / typical / slow); a typical player takes most of them but not all.');
if(sectorsWithout)console.log('Projection with the '+sectorsWithout+' sector(s) that have no set pieces yet given the mean of the others: critical path '+projection.map(x=>min(x.critical)).join(' / ')+' min; with all optional set pieces '+projection.map((x,k)=>min(x.critical+x.optional)).join(' / ')+' min.');
console.log('Optional Last Crossing episodes add roughly '+min(crossingMin[0])+' / '+min(crossingMin[1])+' / '+min(crossingMin[2])+' min (fast / typical / slow).');
const full=projection.map((x,k)=>x.critical+x.optional+crossingMin[k]);
console.log('Everything (set pieces in every sector, all optional ones, every Last Crossing episode): '+full.map(min).join(' / ')+' min (fast / typical / slow).');
const mid=totals.typical+crossingMin[1];
console.log('\nWith every Last Crossing episode: typical ~'+min(mid)+' min. Target 90-150 min.');
console.log(mid<5400?'Verdict: the modelled campaign falls SHORT of the 90-150 minute target by about '+Math.round(90-mid/60)+' min at minimum; world scale is small relative to swim speed, so content density, not travel, must carry the time.':'Verdict: within or above target.');
console.log('Caveats: deaths, fight difficulty, reading time and lost players are guesses (see DWELL in tools/pacing.cjs). Verify with a timed human playthrough.');
