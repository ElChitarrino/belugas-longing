const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
for(const seed of [1,42,7241,2123456789]){
 worldSeed=seed;generateDistrict();reset();overlay('play');resize();
 for(const nodes of crossingSteps)for(const n of nodes)
  assert(!blocked(n.x,n.z,.52,n.y),'Inaccessible: '+seed+' '+JSON.stringify(n));
}
assert.equal(crossingId('crossing/1'),-1);
const step103=()=>{time+=1/60;swimMote(1/60,false);advanceVoyage(1/60)};
for(let i=0;i<6;i++){
 chapter=i-1;route='crossing/'+i;updateObjective();
 for(let j=0;j<crossingSteps[i].length;j++){
  const n=crossingGoal();assert(n&&n.j===j,'goal '+i+':'+j);
  Object.assign(p,{x:n.x,y:n.y,z:n.z});
  if(n.kind!=='link')resetMote();
  if(n.kind==='listen'){
   swimSpeed=5;for(let k=0;k<200;k++)step103();
   assert.equal(crossingStage(i),j);
   swimSpeed=0;
  }
  if(['ping','surface','link'].includes(n.kind)){
   pingWait=0;pingOcean();
  }else for(let k=0;k<400&&crossingStage(i)===j&&!crossingDone(i);k++)step103();
  if(i===4&&j===0){
   advanceVoyage(25);assert.equal(crossingStage(i),0);
   step103();assert.equal(crossingStage(i),1);
  }
  if(!j&&i===0){
   const log=saveCampaign(true);loadCampaign(log);
   assert.equal(route,'crossing/0');assert.equal(crossingStage(i),1);
  }
  assert(crossingDone(i)||crossingStage(i)===j+1,'stalled '+i+':'+j);
  const old=pearls;finishSignal(n);assert.equal(old,pearls);
 }
 assert(crossingDone(i));assert.equal(route,'');
}
assert.equal(pearls,36);assert.equal(inventory.air,2);
assert.equal(inventory.salve,2);
assert(voyageLog[0].seconds>0);const logCopy=saveCampaign(true);
loadCampaign(logCopy);assert(crossingSteps.every((_,i)=>crossingDone(i)));
reset();overlay('play');Object.assign(p,{x:0,y:3.38,z:16});resetMote();
Object.assign(buddy,{x:0,z:16,y:3.38});
loot=[{x:0,y:3.4,z:22,amount:2}];
for(let k=0;k<320&&loot.length;k++){
 step103();assert(!blocked(buddy.x,buddy.z,.12,buddy.y),'Mote inside pipe');
}
assert.equal(loot.length,0,'Mote must detour around a pipe');
training.guard=2;health=1;const heart={x:buddy.x,y:buddy.y,z:buddy.z,collected:false};
moteCollect(heart,true);assert.equal(health,4,'a guard-trained Mote heals three');
training.pulse=2;const foe={...buddy,hp:3,wind:.5};assert(moteDisrupt(foe));
assert.equal(foe.wind,0);assert.equal(training.recharge,16);
assert(!moteDisrupt({...foe,wind:1}));training.recharge=0;
assert(!moteDisrupt({...foe,wind:1,boss:true}));
loadCampaign(saveCampaign());assert.equal(training.pulse,2);
document.querySelector=()=>null;
const controller={index:1,axes:[.8,-1,0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
padFrame(controller,0,0);padFrame(controller,16,.016);
assert(padState.x>.5&&padState.z===1);
controller.buttons[7].pressed=true;padFrame(controller,32,.016);assert.equal(fireSource,'pad');
padFrame(null,48,.016);assert.equal(fireSource,null);assert.equal(mode,'pause');assert.equal(padState.x,0);
console.log('Passed 6 archive chapters, save continuity, single awards, pipe detour, healing, resonance and gamepad disconnect');
`,sandbox);
