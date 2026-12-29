'use strict';
// Composition lint. These checks encode what a peer review of the score found:
// every bar adds up, instruments stay in range, pads are voice-led without
// parallel fifths/octaves, walking bass walks, dynamics are honoured, hand-written
// counterpoint has no parallels, and the leitmotif is really there.
const assert=require('node:assert/strict');
const S=require('../dist/src/score.js');
const cues=Object.values(S.SC_CUES);
assert.equal(cues.length,16,'thirteen cues (with whaling, the two volcanic themes, Abyss and Ledger) and three stingers');
const compiled=Object.fromEntries(cues.map(c=>[c.id,S.scCompile(c)]));
const RANGE={voice:[57,89],cello:[36,81],horn:[34,77],brass:[40,86],harp:[36,100],bell:[60,100],ping:[60,100],piano:[28,96],vibes:[53,89],
 bass:[28,55],pizz:[30,60],spicc:[50,96],sub:[20,45],whale:[43,86],strings:[40,76],choir:[40,74]};
const pcOf=m=>((m%12)+12)%12;
for(const cue of cues){
 const c=compiled[cue.id];
 assert.equal(c.segs.at(-1).bar,cue.bars,cue.id+' harmony covers every bar');
 for(const e of c.events){
  if(RANGE[e.inst])assert(e.midi>=RANGE[e.inst][0]&&e.midi<=RANGE[e.inst][1],cue.id+': '+e.inst+' note '+S.scName(e.midi)+' at beat '+e.beat+' is out of range');
  assert(e.vel>0&&e.vel<=1&&e.dur>0&&Number.isFinite(e.beat),cue.id+': valid event');
  if(cue.loop!==false)assert(e.beat+e.dur<=c.beats+1e-6,cue.id+': nothing rings past the loop end');
 }
}
// ---- pads: no parallel perfect intervals between consecutive chords ----------------------
function parallels(voicings){
 let found=0;
 for(let k=1;k<voicings.length;k++){
  const a=voicings[k-1],b=voicings[k];
  for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
   const before=pcOf(a[j]-a[i]),after=pcOf(b[j]-b[i]);
   if(a[i]!==b[i]&&a[j]!==b[j]&&Math.sign(b[i]-a[i])===Math.sign(b[j]-a[j])&&before===after&&(before===0||before===7))found++;
  }
 }
 return found;
}
let padsChecked=0;
for(const cue of cues){
 const bpb=S.scBeatsPerBar(cue.meter),segs=S.scParseHarmony(cue.harmony,bpb);
 for(const track of cue.tracks){
  if(track.kind!=='pad')continue;
  const ranges=S.SC_RANGES[track.ranges||'strings'];
  const inSeg=segs.filter(s=>!track.bars||(s.bar>=track.bars[0]&&s.bar<=track.bars[1]));
  const v=S.scVoiceLead(inSeg,ranges,{seventh:track.seventh,shell:track.shell});
  assert.equal(parallels(v),0,cue.id+' / '+track.name+': parallel fifths or octaves in the pad');
  v.forEach((chord,i)=>chord.forEach((m,k)=>assert(m>=ranges[k][0]&&m<=ranges[k][1],cue.id+' pad note out of its voice range')));
  padsChecked++;
 }
}
// ---- the walking bass walks ------------------------------------------------------------------
{
 const bass=compiled.lowmarket.events.filter(e=>e.inst==='bass').sort((a,b)=>a.beat-b.beat);
 let widest=0;for(let i=1;i<bass.length;i++)widest=Math.max(widest,Math.abs(bass[i].midi-bass[i-1].midi));
 assert(bass.length>100&&widest<=9,'walking bass leaps at most a major sixth, widest '+widest);
}
// ---- dynamics curves are honoured by held notes ---------------------------------------------------
for(const cue of cues){
 const c=compiled[cue.id],bpb=c.bpb;
 cue.tracks.forEach((track,ti)=>{
  if(!track.levels||(track.kind!=='pad'&&track.kind!=='bass'))return;
  for(const e of c.events.filter(e=>e.track===ti)){
   const first=Math.floor(e.beat/bpb)+1,last=Math.floor((e.beat+e.dur-1e-6)/bpb)+1;
   for(let bar=first;bar<=last;bar++)assert.equal(S.scLevelFor?S.scLevelFor(track,bar):require('../dist/src/score.js').scLevel?.(track,bar),S.scLevelFor?S.scLevelFor(track,first):undefined,'unused');
  }
 });
}
// (the level helper is internal; verify through events instead: no held note spans a level change)
for(const cue of cues){
 const c=compiled[cue.id],bpb=c.bpb;
 cue.tracks.forEach((track,ti)=>{
  if(!track.levels||(track.kind!=='pad'&&track.kind!=='bass'))return;
  const level=bar=>{let g=track.levels[0][1];for(const [from,gain] of track.levels)if(bar>=from)g=gain;return g};
  for(const e of c.events.filter(e=>e.track===ti)){
   const first=Math.floor(e.beat/bpb)+1,last=Math.floor((e.beat+e.dur-1e-6)/bpb)+1;
   for(let bar=first;bar<=last;bar++)assert.equal(level(bar),level(first),cue.id+' / '+track.name+': a held note spans a dynamic change at bar '+bar);
  }
 });
}
// ---- counterpoint: voice against cello ---------------------------------------------------------------
function counterpoint(id,upperName,lowerName){
 const c=compiled[id],tracks=S.SC_CUES[id].tracks;
 const find=n=>tracks.findIndex(t=>t.name.startsWith(n));
 const hi=c.events.filter(e=>e.track===find(upperName)),lo=c.events.filter(e=>e.track===find(lowerName));
 const pairs=[];
 for(const a of hi){const b=lo.find(x=>Math.abs(x.beat-a.beat)<1e-6);if(b)pairs.push([a.midi,b.midi,a.beat])}
 let bad=0;
 for(let k=1;k<pairs.length;k++){
  const [u0,l0]=pairs[k-1],[u1,l1]=pairs[k];
  const before=pcOf(u0-l0),after=pcOf(u1-l1);
  if(u0!==u1&&l0!==l1&&Math.sign(u1-u0)===Math.sign(l1-l0)&&before===after&&(before===0||before===7))bad++;
 }
 return {pairs:pairs.length,bad};
}
for(const [id,upper,lower] of [['title','Sola','Cello'],['opensea','Sola','Cello'],['finale','Sola','Cello']]){
 const r=counterpoint(id,upper,lower);
 assert(r.pairs>10,id+' voice and cello have simultaneous onsets to check');
 assert.equal(r.bad,0,id+': parallel fifths/octaves between voice and cello');
}
// ---- harmony and cadences --------------------------------------------------------------------------------
assert(/D69$/.test(S.SC_CUES.finale.harmony),'the finale closes on D6/9, with no C# under the tonic melody');
{
 const lastBar=compiled.finale.events.filter(e=>e.beat>=(S.SC_CUES.finale.bars-1)*4&&['strings','choir'].includes(e.inst));
 assert(lastBar.length&&lastBar.every(e=>pcOf(e.midi)!==1),'no C# in the final chord of the finale');
}
for(const id of ['title','lostchoir','finale'])assert(/A7sus4:3 A7:1/.test(S.SC_CUES[id].harmony),id+' resolves its suspensions on beat 4');
// ---- the leitmotif is really there -----------------------------------------------------------------------------
function contains(id,trackName,names){
 const c=compiled[id],tracks=S.SC_CUES[id].tracks,ti=tracks.findIndex(t=>t.name.startsWith(trackName));
 const notes=c.events.filter(e=>e.track===ti).sort((a,b)=>a.beat-b.beat).map(e=>S.scName(e.midi));
 for(let i=0;i+names.length<=notes.length;i++)if(names.every((n,k)=>notes[i+k]===n))return true;
 return false;
}
assert(contains('title','Sola',['D5','Eb'.replace('Eb','E5'),'F5','A5']),'title states D E F A');
assert(contains('hunted','Brass (Sola',['D4','E4','F4','A4']),'hunted snarls D E F A in brass');
assert(contains('finale','Sola',['D5','E5','F#5','A5']),'finale resolves it in D major');
assert(contains('whaling','Brass (the figure',['E4','F4','G4','B4']),'the whaling cue carries the rising figure a fifth up, in the hunters\u2019 Phrygian');
assert(S.SC_CUES.whaling.combat&&S.SC_CUES.whaling.whaling&&S.SC_POOLS.whaling[0]==='whaling','whaling is a combat-class cue with its own pool');
assert(S.SC_CUES.whaling.bpm>S.SC_CUES.hunted.bpm,'the whaling battle cue is faster than Hunted');
assert(contains('leviathan','Brass (statement)',['A5','G5','E5']),'leviathan carries the falling answer A G E');
assert(contains('title','Mote',['A5','D6','E6','A6']),'Mote’s call, A D E A, completes in the title');
assert(contains('ashfall','Low brass',['C4','D4','Eb4','G4']),'Ashfall bends the figure into C Phrygian (C D Eb G)');
assert(contains('caldera','Brass (the figure',['C4','D4','Eb4','G4']),'Caldera snarls the Phrygian figure');
assert(S.SC_CUES.caldera.combat&&!S.SC_CUES.ashfall.combat,'Caldera is the combat-class volcanic cue, Ashfall the exploration one');
assert.deepEqual([S.SC_POOLS.volcano,S.SC_POOLS.volcanoCombat],[['ashfall'],['caldera']],'the volcanic pools');
// every cue has a role; the pools keep exploration and combat music apart
for(const [id,c] of Object.entries(S.SC_CUES))assert(['explore','combat','stinger'].includes(c.role),id+' has a role');
for(const [mood,pool] of Object.entries(S.SC_POOLS)){
 const combat=S.SC_COMBAT_MOODS.includes(mood);
 for(const id of pool)assert.equal(S.SC_CUES[id].role==='combat',combat,mood+' pool: '+id+' belongs to the '+(combat?'combat':'exploration')+' set');
}
assert.deepEqual(Object.keys(S.SC_CUES).filter(id=>S.SC_CUES[id].role==='combat').sort(),['caldera','hunted','leviathan','whaling'],'the cues reserved for fights');
for(const m of ['menu','surface','happy'])assert.deepEqual(S.SC_POOLS[m],['title'],m+' plays the main theme');
assert.deepEqual([S.SC_POOLS.abyss,S.SC_POOLS.vault],[['abyss','deep'],['ledger']],'Abyss and Ledger have their places');
assert(S.SC_CUES.caldera.bpm>S.SC_CUES.ashfall.bpm,'Caldera is faster than Ashfall');
// ---- melodic shape: no wild leaps in the hand-written lines ---------------------------------------------------------
for(const cue of cues){
 cue.tracks.forEach((track,ti)=>{
  if(track.kind!=='line'||['bell','ping','whale','harp'].includes(track.inst))return;
  const notes=compiled[cue.id].events.filter(e=>e.track===ti).sort((a,b)=>a.beat-b.beat);
  for(let i=1;i<notes.length;i++){
   const gap=notes[i].beat-(notes[i-1].beat+notes[i-1].dur);
   if(gap>1.01)continue;                                // a rest separates the phrases
   assert(Math.abs(notes[i].midi-notes[i-1].midi)<=12,cue.id+' / '+track.name+': leap larger than an octave at beat '+notes[i].beat);
  }
 });
}
const events=cues.reduce((a,c)=>a+compiled[c.id].events.length,0);
console.log('Passed score: 16 cues, '+events+' notes, '+padsChecked+' voice-led pads without parallels, walking bass, dynamics, counterpoint and motif');
