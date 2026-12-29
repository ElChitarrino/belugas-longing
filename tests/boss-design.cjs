// Boss design: authored health above the sector minions and rising, per-boss damage and telegraph, phase 2 traits,
// and the stagger limit (a boss is interrupted at most once per bossStaggerGap seconds of game time).
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8');
const env=fs.readFileSync(__dirname+'/game.cjs','utf8').split('const nop=')[1].split('eval(game+')[0];
const sandbox=vm.createContext({console,URLSearchParams,performance,requestAnimationFrame:()=>{},assert});
sandbox.global=sandbox;
vm.runInContext('const nop='+env,sandbox);
for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))vm.runInContext(read(file),sandbox,{filename:file});
vm.runInContext(`(()=>{
shieldTuning.base=0;
worldSeed=7241;generateDistrict();reset();overlay('play');resize();
const bosses=[0,1,2,3,4].map(i=>enemies.slice(0,enemiesAt.length).find(e=>e.boss&&e.sector===i));
assert(bosses.every(Boolean),'five chapter bosses');
// health: rising, and clearly above the biggest minion of the same sector
let last=0;
for(const b of bosses){
 const minions=enemies.slice(0,enemiesAt.length).filter(e=>e.sector===b.sector&&!e.boss);
 // Compare at the sector's own level: minions above Sola's level grow tougher (level gap, tactics.js).
 xp=levelThresholds[Math.max(...minions.map(e=>e.rank))-1];retuneGap(true);
 const top=Math.max(...minions.map(e=>e.maxHp));
 assert(b.maxHp>last,'boss health rises: '+b.sector+' '+b.maxHp);last=b.maxHp;
 assert(b.maxHp>=top*2.5,'sector '+b.sector+' boss '+b.maxHp+' vs minion '+top);
}
xp=0;retuneGap(true);
assert(bosses[0].maxHp>=20&&bosses[4].maxHp>=70);
// damage and telegraph differ per boss and per phase; phase 2 starts at half health
const fresh=b=>{b.hp=b.maxHp;return b};
const dmg=bosses.map(b=>[bossDamage(fresh(b)),(b.hp=b.maxHp*.5,bossDamage(b))]);
fresh(bosses[0]);
assert(new Set(dmg.map(d=>d.join())).size>=3,'bosses hit differently '+JSON.stringify(dmg));
assert(dmg.every(([a,b])=>b>=a&&b<=5),'phase 2 never softer, never above five');
assert.equal(strikeDamage({boss:true,maxHp:30}),Math.min(4,Math.ceil(vitality*.5)),'a boss with no sector keeps 4 (under the cap of a six-point bar)');
for(const b of bosses){
 fresh(b);b.pattern=null;const w1=windDuration(b);b.hp=b.maxHp*.5;const w2=windDuration(b);fresh(b);
 assert(w2<=w1&&w2>=.5,'phase 2 telegraph is faster but readable: '+w1+' -> '+w2);
 assert(w1>=predatorTactics[b.kind].wind-1e-9,'boss telegraph is never shorter than the plain foe');
}
preferences.difficulty='hard';
assert(windDuration(fresh(bosses[3]))>=.5);
preferences.difficulty='medium';
// phase 2 traits
bosses[0].hp=bosses[0].maxHp*.4;assert(bossReach(bosses[0])>1);fresh(bosses[0]);assert.equal(bossReach(bosses[0]),1);
bosses[2].hp=bosses[2].maxHp*.4;assert.equal(shotDirections(bosses[2]).length,3);fresh(bosses[2]);assert.equal(shotDirections(bosses[2]).length,1);
for(const i of [1,3]){bosses[i].hp=bosses[i].maxHp*.4;assert(bossChain(bosses[i]));fresh(bosses[i]);assert(!bossChain(bosses[i]))}
// stagger limit: a heavy hit interrupts a winding boss once per three seconds of game time, light hits never
const b=bosses[3];tuneEnemy(b);b.hp=b.maxHp;
const wind=()=>{b.flash=0;b.wind=.6;b.lunge=0;b.staggerUntil=b.staggerUntil||0};
wind();hit(b,2,0,1,0);assert.equal(b.wind,0,'first heavy hit interrupts');
wind();hit(b,2,0,1,0);assert(b.wind>0,'second heavy hit within 3 s does not');
const damaged=b.hp;wind();b.flash=0;hit(b,2,0,1,0);assert(b.hp<damaged,'but still hurts');
time+=bossStaggerGap+.1;wind();hit(b,2,0,1,0);assert.equal(b.wind,0,'after the gap it interrupts again');
time+=bossStaggerGap+.1;wind();hit(b,1,0,1,0);assert(b.wind>0,'light hits never interrupt');
// other instant cancels share the limit
b.wind=.6;b.staggerUntil=time+2;assert(!bossStagger(b));b.staggerUntil=0;assert(bossStagger(b)&&b.staggerUntil>time);
b.wind=0;b.lunge=0;b.staggerUntil=0;assert(bossStagger(b)&&b.staggerUntil===0,'an idle boss has nothing to interrupt');
// ordinary foes are untouched by the limit
const shark=enemies.find(e=>e.hp>0&&!e.boss&&!e.role&&enemies.indexOf(e)>10);shark.hp=shark.maxHp=50;shark.flash=0;shark.wind=.5;hit(shark,2,0,1,0);assert.equal(shark.wind,0);
shark.flash=0;shark.wind=.5;hit(shark,2,0,1,0);assert.equal(shark.wind,0,'minions are always interrupted');
// difficulty still scales boss health
// At the boss's own level (sector 4 crew are level 23, the boss counts as 25) only the difficulty applies.
xp=levelThresholds[24];retuneGap(true);
preferences.difficulty='hard';for(const e of enemies)tuneEnemy(e);assert.equal(bosses[4].maxHp,Math.round(72*1.3));
preferences.difficulty='easy';for(const e of enemies)tuneEnemy(e);assert.equal(bosses[4].maxHp,Math.round(72*.8));
preferences.difficulty='medium';for(const e of enemies)tuneEnemy(e);assert.equal(bosses[4].maxHp,72);
// Under-levelled, a chapter boss grows like its crew: level 1 against the sector 4 boss is a fight for skill only.
xp=0;retuneGap(true);assert(bosses[4].maxHp>=72*3,'level 1 vs sector 4 boss: '+bosses[4].maxHp);assert(strikeDamage(fresh(bosses[4]))>bossDamage(bosses[4])||strikeDamage(bosses[4])===Math.ceil(vitality*.5));
xp=levelThresholds[24];retuneGap(true);
console.log('Passed boss design: health, per-boss damage and telegraph, phase 2 traits, stagger limit');
})()`,sandbox);
