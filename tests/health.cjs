const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert,fixture:require('./fixtures/v100.json')});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`
shieldTuning.base=0; // these suites count hearts: the shield has its own suite (shield.cjs)
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
// a new voyage starts with six health and gains one per level
assert.equal(baseVitality,6);assert.equal(vitality,6);assert.equal(health,6);
xp=levelThresholds[2]-1;health=4;assert(gainXP(1));assert.equal(level(),3);assert.equal(vitality,7,'level 3 adds one health');assert.equal(health,5);
assert(gainXP(levelThresholds[5]-xp));assert.equal(level(),6);assert.equal(vitality,10,'three levels at once add three');assert.equal(health,8);
assert(!gainXP(1));assert.equal(vitality,10,'xp without a level adds nothing');
reset();overlay('play');assert.equal(vitality,6);
// early foes cost one or two, harder ones more, bosses most
xp=levelThresholds[6];vitality=12; // the same-level ladder: Sola at level 7 (the level gap has its own suite, level-gap.cjs)
const foe=(rank,extra={})=>({rank,maxHp:5,...extra});
assert.equal(strikeDamage(foe(1)),1);assert.equal(strikeDamage(foe(2)),1);
assert.equal(strikeDamage(foe(3)),2);assert.equal(strikeDamage(foe(6)),2);
assert.equal(strikeDamage(foe(7)),3);
assert.equal(strikeDamage({boss:true,maxHp:30}),4);assert.equal(strikeDamage({elite:true,maxHp:12}),3);
assert.equal(strikeDamage({maxHp:3}),1);assert.equal(strikeDamage({maxHp:7}),2);assert.equal(strikeDamage({maxHp:20}),3);
assert.equal(strikeDamage({}),1,'projectiles without stats cost one');
for(let r=1;r<=2;r++)assert(strikeDamage(foe(r))<=2);
// damage takes an amount and never goes below zero
hurt=0;health=6;damage('combat',2);assert.equal(health,4);
hurt=0;damage('combat');assert.equal(health,3);
hurt=0;damage('drowning',2);assert.equal(health,1);
// a hit that lands while Sola is not guarded is applied once, with knock-back
hurt=0;health=6;Object.assign(p,{x:0,y:40,z:0});
const before={x:p.x,y:p.y,z:p.z};
assert(strikePlayer({x:0,y:40,z:-1,rank:2,maxHp:3},1));assert.equal(health,5);
hurt=0;assert(strikePlayer({x:0,y:40,z:-1,rank:5,maxHp:8},1));assert.equal(health,3);
xp=0;vitality=6;
// death restores the full bar
hurt=0;health=1;damage('combat',3);assert.equal(health,vitality,'defeat respawns with full health');
// Save migration. Old bars were fixed (four points before healthScale, ten after); they move onto the new base
// and gain one point per level already earned, upgrades (hull, charm, lining) kept.
const atLevel=n=>levelThresholds[n-1];
const oldSave=(scale,vit,lv,ph)=>{const s=JSON.parse(JSON.stringify(saveCampaign(true)));delete s.healthModel;if(scale)s.healthScale=10;else delete s.healthScale;
 s.vitality=vit;s.rpg.xp=atLevel(lv);s.rpg.ranks={hull:0,force:0,current:0};s.position={x:p.x,y:p.y,z:p.z,health:ph,breath:1};return s};
loadCampaign(oldSave(true,10,8,10));assert.equal(level(),8);assert.equal(vitality,13,'ten-point save at level 8: 6 + 7');
loadCampaign(oldSave(true,12,8,10));assert.equal(vitality,15,'two upgrades on the ten-point bar are kept');
loadCampaign(oldSave(true,10,1,7));assert.equal(vitality,6,'a level 1 ten-point save starts on the new base');
loadCampaign(oldSave(false,6,1,3));assert.equal(vitality,8,'old four-point vitality 6 (two upgrades) becomes 6 + 2');
assert(health>=1&&health<=vitality);
loadCampaign(oldSave(false,4,8,4));assert.equal(vitality,13,'four-point save at level 8: 6 + 7');
// saves without an rpg block derive xp from progress; the level points still follow that xp
{const s=oldSave(true,10,1,10);delete s.rpg;loadCampaign(s);assert.equal(vitality,6+level()-1)}
// A current save round-trips without shifting, at any level and with upgrades.
loadCampaign(oldSave(true,10,8,10));ranks.hull=0;vitality+=2;health=vitality-3;
const fresh=JSON.parse(JSON.stringify(saveCampaign(true)));assert.equal(fresh.healthScale,10);assert.equal(fresh.healthModel,2);assert.equal(fresh.vitality,15);
loadCampaign(fresh);assert.equal(vitality,15,'new saves are not shifted twice');assert.equal(health,12,'saved health is kept');
loadCampaign(JSON.parse(JSON.stringify(saveCampaign(true))));assert.equal(vitality,15);
// The Lost Choir saves have no model: the bar is at least base + level + hull, extra points earned are kept.
assert.equal(cleanChoir({song:0,leg:0,xp:atLevel(8),vitality:10,ranks:{hull:1}}).vitality,14,'old Choir save at level 8 with one hull rank');
assert.equal(cleanChoir({song:0,leg:0,xp:atLevel(8),vitality:16,ranks:{hull:1}}).vitality,16,'Choir extras are kept');
assert.equal(cleanChoir({song:0,leg:0,xp:0}).vitality,6);
`,sandbox);
console.log('Passed health: six point bar plus one per level, rank-scaled damage (1-2 early), drowning, respawn, old-save migration');
