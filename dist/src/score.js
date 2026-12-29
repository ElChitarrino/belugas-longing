'use strict';
// =============================================================================
//  BELUGA'S LONGING: ORIGINAL SCORE (composed notation + harmony engine)
//
//  Pure data and functions (no Web Audio), so the same source feeds the game's
//  sequencer, the offline renderer and the MIDI / MusicXML exporter.
//
//  Unifying idea: "Sola's longing" is a rising figure, D E F A (a reach), and
//  its answer, a falling A G E. It is stated in every cue: in the Title as a
//  sung theme, in Lowmarket as a piano quotation, turned around in the Open
//  Sea, as a distant echo in the Deep, as a hymn in the Lost Choir, as a
//  snarling brass figure in combat, and finally in D major, resolved, in the
//  finale. Mote, her companion, is a small bell call: A D E A (rising fourths).
//
//  Notation: pitches are scientific names (C4 = middle C, middle octave 4).
//  Lines are bars separated by "|"; each token is  Pitch:beats[@velocity]  ;
//  "r" is a rest; "[D4,F4,A4]:2" a chord; "A4>D5:2" a glide. Every bar must add
//  up exactly to the bar length: the parser throws if it does not.
// =============================================================================

const SC_PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function scNote(name){
 const m=/^([A-G])([#b]?)(-?\d)$/.exec(name);
 if(!m)throw new Error('Bad note name: '+name);
 return 12*(+m[3]+1)+SC_PC[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0);
}
const SC_NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
function scName(midi){return SC_NAMES[((midi%12)+12)%12]+(Math.floor(midi/12)-1)}
function scBeatsPerBar(meter){return meter[0]*4/meter[1]}

// ---- Chord symbols -----------------------------------------------------------
const SC_QUALITY={
 '':[0,4,7],m:[0,3,7],'5':[0,7,12],dim:[0,3,6],dim7:[0,3,6,9],m7b5:[0,3,6,10],
 sus2:[0,2,7],sus4:[0,5,7],'7sus4':[0,5,7,10],'6':[0,4,7,9],'69':[0,4,7,9,14],m6:[0,3,7,9],
 add9:[0,4,7,14],madd9:[0,3,7,14],'7':[0,4,7,10],'9':[0,4,7,10,14],'7b9':[0,4,7,10,13],
 m7:[0,3,7,10],m9:[0,3,7,10,14],m11:[0,3,7,10,14,17],maj7:[0,4,7,11],maj9:[0,4,7,11,14],
 'maj7#11':[0,4,7,11,18],'maj9#11':[0,4,7,11,14,18],mmaj7:[0,3,7,11],'13':[0,4,7,10,14,21]
};
function scChord(symbol){
 const m=/^([A-G][#b]?)([^\/]*)(?:\/([A-G][#b]?))?$/.exec(symbol);
 if(!m)throw new Error('Bad chord symbol: '+symbol);
 const rootPc=scNote(m[1]+'4')%12,quality=m[2],intervals=SC_QUALITY[quality];
 if(!intervals)throw new Error('Unknown chord quality "'+quality+'" in '+symbol);
 const pcs=[...new Set(intervals.map(i=>(rootPc+i)%12))];
 const bassPc=m[3]?scNote(m[3]+'4')%12:rootPc;
 // the tone that gives the chord its character: the third, or the suspension
 const colour=intervals.find(i=>i===3||i===4)??intervals.find(i=>i===5||i===2)??7;
 return {symbol,rootPc,bassPc,intervals,pcs,colourPc:(rootPc+colour)%12,
  seventhPc:intervals.includes(10)?(rootPc+10)%12:intervals.includes(11)?(rootPc+11)%12:null};
}
// "Dm9|Bbmaj9|Gm9|A7sus4:3 A7:1" -> segments {bar, beat, dur, chord}. A chord may carry
// an explicit length ("A7:1"); chords without one share the rest of the bar.
function scParseHarmony(text,bpb){
 const segs=[];
 const bars=text.split('|').map(s=>s.trim()).filter(Boolean);
 bars.forEach((bar,i)=>{
  const items=bar.split(/\s+/).map(token=>{const [symbol,length]=token.split(':');return {symbol,length:length?+length:null}});
  const fixed=items.reduce((a,x)=>a+(x.length||0),0),free=items.filter(x=>!x.length).length;
  const share=free?(bpb-fixed)/free:0;
  let t=0;
  for(const item of items){
   const dur=item.length||share;
   segs.push({bar:i+1,beat:i*bpb+t,dur,chord:scChord(item.symbol)});
   t+=dur;
  }
  if(Math.abs(t-bpb)>1e-6)throw new Error('Harmony bar '+(i+1)+' adds up to '+t+', expected '+bpb);
 });
 return segs;
}

// ---- Note lines ------------------------------------------------------------------
function scParseLine(text,from,bpb,label){
 const bars=text.split('|').map(s=>s.trim()).filter(Boolean);
 const events=[];
 bars.forEach((bar,i)=>{
  const barNo=from+i;let t=0;
  for(const token of bar.split(/\s+/)){
   const m=/^(?:(\[[^\]]+\])|([A-G][#b]?-?\d|r))(?:>([A-G][#b]?-?\d))?:([\d.]+)(?:@(\d+))?$/.exec(token);
   if(!m)throw new Error(label+' bar '+barNo+': bad token "'+token+'"');
   const dur=parseFloat(m[4]);
   if(m[2]!=='r'){
    const pitches=m[1]?m[1].slice(1,-1).split(',').map(scNote):[scNote(m[2])];
    const ev={beat:(barNo-1)*bpb+t,dur,pitches};
    if(m[3])ev.glideTo=scNote(m[3]);
    if(m[5])ev.vel=+m[5]/127;
    events.push(ev);
   }
   t+=dur;
  }
  if(Math.abs(t-bpb)>1e-6)throw new Error(label+' bar '+barNo+': '+t+' beats, expected '+bpb);
 });
 return {events,bars:bars.length};
}
// Build a sparse line: only the listed bars hold notes, the rest are rests.
function scSparse(from,to,bpb,notes){
 const out=[];
 for(let b=from;b<=to;b++)out.push(notes[b]||('r:'+bpb));
 return out.join('|');
}

// ---- Voice leading ---------------------------------------------------------------
// A small chorale harmoniser. Candidate voicings are chord tones inside each
// voice's range; a Viterbi pass picks the smoothest path, forbidding voice
// crossing and heavily penalising parallel fifths and octaves.
function scVoicings(chord,ranges,opts){
 const n=ranges.length,all=[];
 // opts.shell: only the chord shell (root, 3rd, 5th, 7th); extensions are left to other tracks
 const shell=chord.intervals.filter(i=>i<=12||chord.intervals.some(j=>j<=12&&j%12===i%12)).map(i=>(chord.rootPc+i)%12);
 const allowed=pc=>(opts.shell?shell:chord.pcs).includes(pc);
 const need=[opts.bass===false?null:chord.bassPc,chord.colourPc,opts.seventh&&chord.seventhPc!==null?chord.seventhPc:null].filter(v=>v!==null);
 const pitchesFor=(v)=>{
  const out=[];
  for(let m=ranges[v][0];m<=ranges[v][1];m++){
   const pc=m%12;
   if(v===0&&opts.bass!==false){if(pc===chord.bassPc)out.push(m)}
   else if(allowed(pc)&&!(opts.rootless&&pc===chord.rootPc&&chord.pcs.length>3))out.push(m);
  }
  return out;
 };
 const options=ranges.map((_,v)=>pitchesFor(v));
 const recurse=(v,acc)=>{
  if(v===n){
   const pcs=acc.map(m=>m%12);
   if(!need.every(pc=>pcs.includes(pc)))return;
   let cost=0;
   for(let i=0;i<n;i++)cost+=Math.abs(acc[i]-(ranges[i][0]+ranges[i][1])/2)*.35;
   const colourCount=pcs.filter(pc=>pc===chord.colourPc).length;
   if(colourCount>1)cost+=7*(colourCount-1);
   const counts={};for(const pc of pcs)counts[pc]=(counts[pc]||0)+1;
   for(const pc in counts)if(counts[pc]>1&&+pc!==chord.bassPc&&+pc!==chord.rootPc)cost+=4;
   all.push({notes:acc.slice(),cost});
   return;
  }
  for(const m of options[v]){
   if(v>0){
    const gap=m-acc[v-1];
    if(gap<=0||(v>1&&gap>12)||(v===1&&gap>19))continue;
   }
   acc.push(m);recurse(v+1,acc);acc.pop();
  }
 };
 recurse(0,[]);
 all.sort((a,b)=>a.cost-b.cost);
 return all.slice(0,48);
}
function scTransition(a,b){
 let cost=0;
 for(let i=0;i<a.length;i++){
  const d=Math.abs(a[i]-b[i]);
  cost+=d+(d>7?2*(d-7):0);
  if(i===0)cost+=d*.6;           // keep the bass line calm
 }
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
  const before=((a[j]-a[i])%12+12)%12,after=((b[j]-b[i])%12+12)%12;
  const movedBoth=a[i]!==b[i]&&a[j]!==b[j];
  const same=Math.sign(b[i]-a[i])===Math.sign(b[j]-a[j]);
  if(movedBoth&&same&&before===after&&(before===0||before===7))cost+=60;
 }
 return cost;
}
function scVoiceLead(segs,ranges,opts={}){
 const cands=segs.map(s=>scVoicings(s.chord,ranges,opts));
 cands.forEach((c,i)=>{if(!c.length)throw new Error('No voicing for '+segs[i].chord.symbol+' in bar '+segs[i].bar)});
 let layer=cands[0].map(c=>({cost:c.cost,from:-1,notes:c.notes}));
 const trace=[layer];
 for(let i=1;i<cands.length;i++){
  const next=cands[i].map(c=>{
   let best=1e18,from=0;
   layer.forEach((p,k)=>{
    // a repeated chord keeps its voicing
    const t=segs[i].chord.symbol===segs[i-1].chord.symbol&&p.notes.join()===c.notes.join()?0:scTransition(p.notes,c.notes);
    if(p.cost+t<best){best=p.cost+t;from=k}
   });
   return {cost:best+c.cost,from,notes:c.notes};
  });
  trace.push(next);layer=next;
 }
 let k=layer.reduce((bi,c,i)=>c.cost<layer[bi].cost?i:bi,0);
 const out=new Array(cands.length);
 for(let i=cands.length-1;i>=0;i--){out[i]=trace[i][k].notes;k=trace[i][k].from}
 return out;
}

// ---- Track generators ----------------------------------------------------------
const SC_RANGES={
 strings:[[40,52],[52,64],[59,71],[64,76]],
 airy:[[50,62],[57,69],[64,76],[69,81]],
 choir:[[40,55],[48,62],[55,67],[62,74]],
 brass:[[46,58],[53,65],[58,70]],
 comp:[[53,62],[57,67],[62,72]]
};
const scClamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function scLevel(track,bar){
 if(!track.levels)return 1;
 let g=track.levels[0][1];
 for(const [from,gain] of track.levels)if(bar>=from)g=gain;
 return g;
}
function scInBars(track,bar){return !track.bars||(bar>=track.bars[0]&&bar<=track.bars[1])}
function scNearest(pc,center,lo,hi){
 let best=null;
 for(let m=lo;m<=hi;m++)if(m%12===pc&&(best===null||Math.abs(m-center)<Math.abs(best-center)))best=m;
 return best;
}
const SC_ARP={
 // chord-tone indices into an ascending pool that starts on the root
 harp8:{steps:8,step:.5,idx:[0,1,2,3,4,3,2,1]},
 harp6:{steps:6,step:.5,idx:[0,2,3,4,3,2]},
 harp16:{steps:16,step:.25,idx:[0,1,2,3,2,1,2,3,0,1,2,3,2,1,2,1]},
 spic16:{steps:16,step:.25,idx:[0,1,2,1,0,1,2,1,0,1,2,1,0,1,2,3]},
 roll4:{steps:4,step:1,idx:[0,2,1,3]}
};
function scTrackEvents(cue,track,segs,bpb){
 const events=[],kind=track.kind||'line',base=track.vel??.6;
 const push=(beat,dur,midi,vel,extra)=>{
  const bar=Math.floor(beat/bpb)+1;
  if(!scInBars(track,bar))return;
  events.push({beat,dur,midi,vel:scClamp(base*scLevel(track,bar)*vel,0.01,1),...extra});
 };
 const inSeg=segs.filter(s=>scInBars(track,s.bar));
 if(kind==='line'){
  const parsed=scParseLine(track.line,track.from||1,bpb,track.name);
  for(const ev of parsed.events)for(const midi of ev.pitches)push(ev.beat,ev.dur,midi,ev.vel??1,ev.glideTo?{glideTo:ev.glideTo}:undefined);
 }else if(kind==='pad'){
  const ranges=SC_RANGES[track.ranges||'strings'];
  const voices=scVoiceLead(inSeg,ranges,{seventh:track.seventh,shell:track.shell});
  const last=new Array(ranges.length).fill(null);
  inSeg.forEach((seg,i)=>{
   voices[i].forEach((midi,v)=>{
    if(v===0&&track.noBass)return;
    const prev=last[v];
    // tie identical notes across chord changes instead of re-attacking
    if(prev&&prev.midi===midi&&Math.abs(prev.beat+prev.dur-seg.beat)<1e-6&&scLevel(track,seg.bar)===scLevel(track,Math.floor(prev.beat/bpb)+1)){prev.dur+=seg.dur;prev.ev.dur=prev.dur;return}
    push(seg.beat,seg.dur,midi,1,{voice:v});
    const ev=events[events.length-1];
    last[v]={midi,beat:seg.beat,dur:seg.dur,ev};
   });
  });
 }else if(kind==='bass'){
  const [lo,hi]=track.range||[28,50];
  inSeg.forEach(seg=>{
   const root=scNearest(seg.chord.bassPc,track.center||38,lo,hi);
   const fifth=root+7;
   if(track.pattern==='pulse'){for(let b=0;b<seg.dur;b++)push(seg.beat+b,Math.min(1,seg.dur-b)*.9,root,b?0.8:1)}
   else if(track.pattern==='root5'){
    push(seg.beat,seg.dur/2,root,1);
    if(seg.dur>1)push(seg.beat+seg.dur/2,seg.dur/2,fifth<=hi+7?fifth:root,.8);
   }
   else{
    const prev=events[events.length-1];
    // a sustained pedal holds across bars instead of re-attacking
    if(prev&&prev.midi===root&&Math.abs(prev.beat+prev.dur-seg.beat)<1e-6&&track.pattern!=='pulse'&&scLevel(track,seg.bar)===scLevel(track,Math.floor(prev.beat/bpb)+1))prev.dur+=seg.dur;
    else push(seg.beat,seg.dur,root,1);
   }
  });
 }else if(kind==='walk'){
  // The line wanders: each bar's root is the octave nearest to where the previous bar ended, and the
  // body is the variant whose last note lies closest to the next root (approach is a semitone away).
  let prev=40;
  inSeg.forEach((seg,i)=>{
   const root=scNearest(seg.chord.bassPc,(prev+42)/2,36,53),nextSeg=inSeg[i+1];
   const nextRoot=nextSeg?scNearest(nextSeg.chord.bassPc,(root+3+42)/2,36,53):root;
   const third=root+(seg.chord.intervals.includes(3)?3:4),fifth=root+7;
   // a major seventh a semitone under the pad's root would rub: skip it
   const seventh=seg.chord.intervals.includes(11)?null:root+(seg.chord.seventhPc!==null?10:9)-12;
   const variants=[[third,fifth],[fifth,third],[third,seventh],[fifth,seventh],[seventh,fifth],[fifth,root+12]];
   let best=null,bestCost=1e9;
   variants.forEach((v,k)=>{
    if(v.includes(null))return;
    const cost=(Math.abs(v[1]-nextRoot)<2?9:0)+Math.abs(v[1]-nextRoot)*2+Math.abs(v[0]-root)+Math.abs(v[1]-v[0])+((k+i)%variants.length)*.4;
    if(root+12>55&&v.includes(root+12))return;
    if(cost<bestCost){bestCost=cost;best=v}
   });
   const approach=nextRoot+(best[1]>nextRoot?1:-1);
   const line=[root,...best,approach];
   prev=approach;
   if(seg.dur>=4)line.forEach((m,b)=>push(seg.beat+b,.92,m,b===0?1:.78));
   else{const f5=root+7>52?root-5:fifth;push(seg.beat,seg.dur/2,root,1);push(seg.beat+seg.dur/2,seg.dur/2,f5,.78);prev=f5}
  });
 }else if(kind==='arp'){
  const spec=SC_ARP[track.pattern];
  const [lo,hi]=track.range||[48,84];
  inSeg.forEach(seg=>{
   const rootMidi=scNearest(seg.chord.rootPc,track.center||55,lo,hi-12);
   const pool=[];
   for(let m=rootMidi;m<=hi;m++)if(seg.chord.pcs.includes(m%12))pool.push(m);
   const barsIn=Math.round(seg.dur/bpb*100)/100;
   const steps=Math.round(seg.dur/spec.step);
   for(let s=0;s<steps;s++){
    const idx=spec.idx[s%spec.idx.length];
    push(seg.beat+s*spec.step,spec.step*(track.length||1.6),pool[Math.min(idx,pool.length-1)],s%spec.steps===0?1:.78);
   }
  });
 }else if(kind==='comp'){
  const ranges=SC_RANGES.comp;
  const voices=scVoiceLead(inSeg,ranges,{bass:false,rootless:true,seventh:true});
  inSeg.forEach((seg,i)=>{
   for(const [offset,dur,gain] of track.hits){
    if(offset>=seg.dur)continue;
    for(const midi of voices[i])push(seg.beat+offset,Math.min(dur,seg.dur-offset),midi,gain);
   }
  });
 }else if(kind==='ostinato'){
  const [lo,hi]=track.range||[34,50];
  inSeg.forEach(seg=>{
   const root=scNearest(seg.chord.bassPc,track.center||38,lo,hi);
   const steps=Math.round(seg.dur/track.step);
   for(let s=0;s<steps;s++){
    const interval=track.intervals[s%track.intervals.length];
    push(seg.beat+s*track.step,track.step*(track.length||.7),root+interval,interval===0?1:.82);
   }
  });
 }else if(kind==='stab'){
  const voices=scVoiceLead(inSeg,SC_RANGES.brass,{bass:false});
  inSeg.forEach((seg,i)=>{
   for(const [offset,dur,gain] of track.hits){
    if(offset>=seg.dur)continue;
    for(const midi of voices[i])push(seg.beat+offset,dur,midi,gain);
   }
  });
 }else if(kind==='grid'){
  // one string per bar (cycled); characters: x normal, X accent, o ghost, . rest
  const patterns=Array.isArray(track.grid)?track.grid:[track.grid];
  const stepsPerBar=patterns[0].length,step=bpb/stepsPerBar;
  const bars=track.bars||[1,cue.bars];
  for(let bar=bars[0];bar<=bars[1];bar++){
   const pattern=patterns[(bar-bars[0])%patterns.length];
   for(let s=0;s<stepsPerBar;s++){
    const c=pattern[s];if(c==='.'||c===' ')continue;
    const gain=c==='X'?1:c==='o'?.4:.72;
    push((bar-1)*bpb+s*step,track.length||step,track.midi||60,gain,track.pitchStep?{pitchStep:track.pitchStep[s%track.pitchStep.length]}:undefined);
   }
  }
 }else if(kind==='hits'){
  for(const [bar,beat,dur,gain,midi] of track.hits)push((bar-1)*bpb+beat-1,dur,midi||60,gain);
 }else throw new Error('Unknown track kind '+kind);
 return events;
}
function scCompile(cue){
 const bpb=scBeatsPerBar(cue.meter);
 const segs=scParseHarmony(cue.harmony,bpb);
 if(segs[segs.length-1].bar!==cue.bars)throw new Error(cue.id+': harmony has '+segs[segs.length-1].bar+' bars, cue declares '+cue.bars);
 const events=[];
 cue.tracks.forEach((track,ti)=>{
  for(const ev of scTrackEvents(cue,track,segs,bpb)){
   ev.track=ti;ev.inst=track.inst;ev.min=track.min||0;ev.max=track.max??1;
   if(track.vowel)ev.vowel=track.vowel;
   // never ring past the end of a looping cue's last bar
   const end=cue.bars*bpb;
   if(ev.beat+ev.dur>end&&cue.loop!==false)ev.dur=Math.max(.05,end-ev.beat);
   events.push(ev);
  }
 });
 events.sort((a,b)=>a.beat-b.beat||a.track-b.track||(a.midi||0)-(b.midi||0));
 return {bpb,beats:cue.bars*bpb,segs,events};
}

// =============================================================================
//  THE CUES
// =============================================================================
const SC_THEME_A_HARM='Dm9|Bbmaj7|Gm7|A7sus4|Dm9|Bbmaj9|Gm9|A7sus4:3 A7:1|Dm9|Fmaj9|Gm9|A7sus4:3 A7:1|Dm9|Bbmaj9|Gm9|A7sus4:3 A7:1|Bbmaj9|Gm9|A7sus4|Dm9|Bbmaj9|F69|Gm11|Dm9|Bbmaj9|Fmaj9|Gm9|A7sus4|Dm9|Bbmaj9|Gm9 A7sus4|Dmadd9';
const SC_CUES={};

// ---- 1. Title: "Beluga's Longing" -------------------------------------------------
SC_CUES.title={
 id:'title',name:"Beluga's Longing",usage:'Main menu and the first minutes of a voyage. The principal theme.',
 bpm:54,meter:[4,4],key:'D minor',bars:32,loop:true,plays:2,
 form:'Intro (1-4) | A (5-12) | A′ with cello (13-20) | B, the reach, with choir (21-28) | Coda (29-32)',
 harmony:SC_THEME_A_HARM,
 tracks:[
  {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.62,levels:[[1,.5],[5,.62],[13,.78],[21,1],[29,.55]]},
  {name:'Sub swell',inst:'sub',kind:'bass',pattern:'whole',range:[26,40],center:34,vel:.5,bars:[5,32],levels:[[5,.7],[21,1],[29,.6]]},
  {name:'Harp',inst:'harp',kind:'arp',pattern:'harp8',range:[50,88],center:52,vel:.5,levels:[[1,.62],[13,.62],[21,.75],[29,.4]]},
  {name:'Sola (voice)',inst:'voice',kind:'line',from:5,vel:.82,vowel:'ah',levels:[[5,.8],[13,.9],[21,1],[29,.75]],line:`
   D5:1.5 E5:.5 F5:1 A5:1 | A5:3 G5:1 | F5:1.5 D5:.5 Bb4:1 D5:1 | E5:2 D5:1 C#5:1 |
   D5:1.5 E5:.5 F5:1 A5:1 | C6:3 A5:1 | Bb5:2 A5:1 G5:1 | A5:2 G5:1 E5:1 |
   D5:1 F5:1 A5:1 D6:1 | C6:2 A5:1 F5:1 | D6:1.5 C6:.5 Bb5:1 G5:1 | E6:2 D6:1 C#6:1 |
   D6:2 C6:1 A5:1 | Bb5:1.5 A5:.5 G5:1 D5:1 | E5:2 G5:1 A5:1 | D5:4 |
   F5:2 A5:2 | C6:3 D6:1 | Bb5:2 C6:1 D6:1 | F6:2 E6:1 D6:1 |
   D6:2 C6:2 | E6:3 C6:1 | D6:1.5 Bb5:.5 D6:1 A5:1 | E6:3 D6:1 |
   D6:2 A5:1 F5:1 | A5:3 F5:1 | D5:2 E5:2 | D5:4`},
  {name:'Cello (counter-melody)',inst:'cello',kind:'line',from:13,vel:.78,line:`
   D4:2 A3:2 | F3:1 A3:1 C4:2 | Bb3:2 G3:2 | E3:2 G3:2 |
   F3:2 D4:2 | D4:1.5 Bb3:.5 G3:2 | D4:2 E4:2 | D4:4 |
   Bb3:1 D4:1 F4:2 | A3:1 C4:1 F4:2 | G3:1 Bb3:1 D4:2 | A3:2 F3:2 |
   Bb3:2 A3:1 G3:1 | A3:2 C4:2 | Bb3:3 D4:1 | A3:4`},
  {name:'Choir (ah)',inst:'choir',kind:'pad',ranges:'choir',vel:.5,bars:[21,32],levels:[[21,.8],[29,.5]],vowel:'ah'},
  {name:'Mote (bells)',inst:'bell',kind:'line',from:4,vel:.5,line:scSparse(4,32,4,{4:'r:2 A5:.5 D6:.5 E6:.5 A6:.5',12:'r:2.5 A5:.5 D6:.5 E6:.5',20:'r:1 A5:.5 D6:.5 E6:.5 A6:1.5',28:'r:3 A5:.5 D6:.5',32:'r:2 A5:.5 D6:.5 A6:1'})},
  {name:'Frame drum',inst:'frame',kind:'grid',grid:'x.......x.......',bars:[21,28],vel:.42,midi:60},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.5,hits:[[21,1,2,.9,38],[25,1,2,.8,34],[28,4,1,.7,45],[29,1,3,1,38]]},
  {name:'Cymbal swell',inst:'cymbal',kind:'hits',vel:.4,hits:[[20,3,2,.8,60],[28,3,2,.9,60]]}
 ]
};

// ---- 2. Lowmarket ----------------------------------------------------------------
{
 const A=`
  A4:.5 C5:.5 E5:1.5 D5:.5 C5:1 | D5:1 F5:.5 E5:.5 D5:2 | Bb4:.5 D5:.5 F5:1.5 E5:.5 D5:1 | C5:1.5 Bb4:.5 G4:2 |
  E5:1 G5:.5 A5:.5 G5:1 E5:1 | F#5:1 Eb5:.5 D5:.5 C5:2 | Bb4:2 D5:1 F5:1 | E5:1.5 D5:.5 C5:2`;
 const A2=`
  C6:1.5 A5:.5 F5:1 A5:1 | D6:1 C6:.5 A5:.5 F5:2 | G5:1.5 Bb5:.5 A5:1 F5:1 | G5:.5 E5:.5 C5:1 Bb4:2 |
  A5:1.5 G5:.5 E5:1 C5:1 | F#5:.5 A5:.5 C6:1 Eb6:1 D6:1 | Bb5:2 G5:1 D5:1 | E5:1 G5:1 Bb5:1 r:1`;
 const B=`
  D5:1.5 E5:.5 F5:1 A5:1 | A5:3 G5:1 | Bb5:2 A5:1 F5:1 | D5:4 |
  F5:1.5 D5:.5 Bb4:1 D5:1 | E5:3 C#5:1 | D5:1.5 E5:.5 F5:1 A5:1 | A5:2 G5:1 E5:1`;
 const A3=A.replace(/\| E5:1\.5 D5:\.5 C5:2\s*$/,'| A5:3 r:1');
 SC_CUES.lowmarket={
  id:'lowmarket',name:'Lowmarket',usage:'Exploring the drowned district: ferry arcade, the exchange, the brass streets.',
  bpm:88,swing:.64,meter:[4,4],key:'F major / D minor',bars:32,loop:true,plays:1,
  form:'A (1-8) | A′ (9-16) | B, Sola’s theme in Bb (17-24) | A″ (25-32)',
  harmony:'Fmaj9|Dm9|Gm9|C9|Am9|D7b9|Gm9|C9|Fmaj9|Dm9|Gm9|C9|Am9|D7b9|Gm9|C9|Bbmaj9|Gm9|Cm9 F9|Bbmaj9|Gm9|A7b9|Dm9|G9 C9|Fmaj9|Dm9|Gm9|C9|Fmaj9|Dm9|Gm9 C9|Fmaj9',
  tracks:[
   {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.4,seventh:true,shell:true,levels:[[1,.55],[17,.8],[25,.55]]},
   {name:'Upright bass',inst:'bass',kind:'walk',vel:.8},
   {name:'Piano comping',inst:'piano',kind:'comp',vel:.5,hits:[[1.5,.9,.75],[3,.7,.6]],levels:[[1,.8],[17,1],[25,.7]]},
   {name:'Vibraphone',inst:'vibes',kind:'line',from:1,vel:.62,bars:[1,16],line:A+'|'+A2},
   {name:'Piano (Sola’s theme)',inst:'piano',kind:'line',from:17,vel:.7,bars:[17,24],line:B},
   {name:'Piano (reprise)',inst:'piano',kind:'line',from:25,vel:.5,bars:[25,32],line:A3},
   {name:'Mote (bells)',inst:'bell',kind:'line',from:8,vel:.42,line:scSparse(8,32,4,{8:'r:3 A5:.5 D6:.5',16:'r:3 A5:.5 D6:.5',24:'r:2 A5:.5 D6:.5 E6:.5 A6:.5',32:'r:2 A5:.5 D6:.5 A6:1'})},
   {name:'Ride',inst:'ride',kind:'grid',grid:'x...x.x.x...x.x.',vel:.38,midi:60},
   {name:'Brush snare',inst:'brush',kind:'grid',grid:'....x.......x...',vel:.42,midi:60},
   {name:'Pedal hat',inst:'hat',kind:'grid',grid:'....o.......o...',vel:.3,midi:60,bars:[9,32]}
  ]
 };
}

// ---- 3. Open Sea -----------------------------------------------------------------
{
 const A=`
  A5:1.5 F#5:.5 E5:.5 D5:.5 | B5:1.5 D6:1.5 | C#6:1 B5:.5 A5:1 F#5:.5 | E5:1.5 F#5:.5 E5:.5 C#5:.5 |
  A5:1.5 F#5:.5 E5:.5 D5:.5 | D6:1.5 C#6:.5 B5:.5 G5:.5 | B5:1 G5:.5 F#5:1.5 | E5:1.5 D5:.5 E5:.5 A4:.5`;
 const B=`
  D5:.5 F#5:.5 B5:1.5 A5:.5 | D6:1.5 B5:.5 A5:.5 B5:.5 | A5:1.5 F#5:.5 A5:.5 D6:.5 | E6:1.5 D6:.5 B5:.5 G5:.5 |
  F#5:.5 B5:.5 D6:.5 E6:1.5 | D6:1 B5:.5 A5:1 G5:.5 | E6:1.5 D6:.5 E6:1 | C#6:1.5 A5:1.5`;
 const C=`
  D5:1.5 E5:.5 F#5:.5 A5:.5 | B5:3 | D6:1.5 C#6:.5 B5:1 | A5:3 |
  B5:1.5 A5:.5 F#5:1 | G5:1.5 B5:1.5 | E5:1.5 F#5:.5 E5:1 | E5:3`;
 SC_CUES.opensea={
  id:'opensea',name:'Open Sea',usage:'Swimming near the surface in daylight; wide water and open sky.',
  bpm:99,meter:[6,8],key:'D major (G Lydian colour)',bars:32,loop:true,plays:1,
  form:'A (1-8) | B (9-16) | A′ with cello (17-24) | C, hushed (25-32)',
  harmony:'Dmaj9|Gmaj7#11|Bm9|A69|Dmaj9|Gmaj7#11|Em9|A7sus4|Bm9|Gmaj9|Dmaj9/F#|Em9|Bm9|Gmaj9|A7sus4|A7|Dmaj9|Gmaj7#11|Bm9|A69|Dmaj9|Gmaj7#11|Em9|A7sus4|Dmaj9|Gmaj7#11|Bm9|A69|Gmaj9|Em9|A7sus4|A7',
  tracks:[
   {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.5,levels:[[1,.55],[9,.75],[17,.9],[25,.45]]},
   {name:'Harp (rolling)',inst:'harp',kind:'arp',pattern:'harp6',range:[50,90],center:62,vel:.5,levels:[[1,.7],[9,.78],[25,.45]]},
   {name:'Sola (voice, oo)',inst:'voice',kind:'line',from:1,vel:.7,vowel:'oo',bars:[1,24],line:A+'|'+B+'|'+A},
   {name:'Cello (counter)',inst:'cello',kind:'line',from:17,vel:.6,line:`
    D4:1.5 E4:.5 F#4:1 | D4:1.5 B3:.5 G3:1 | D4:1.5 C#4:.5 B3:1 | F#3:1.5 B3:.5 C#4:1 |
    D4:1.5 E4:.5 F#4:1 | G4:1.5 B4:.5 A4:1 | G4:1.5 D4:.5 E4:1 | E4:1.5 A3:1.5`},
   {name:'Mote and harp (reprise)',inst:'bell',kind:'line',from:25,vel:.5,line:C},
   {name:'Flute-like swell',inst:'voice',kind:'line',from:25,vel:.35,vowel:'oo',line:'D6:3 | r:3 | B5:3 | r:3 | D6:3 | r:3 | E6:3 | C#6:3'},
   {name:'Shaker',inst:'shaker',kind:'grid',grid:'XxxXxx',vel:.3,midi:60,bars:[1,24]},
   {name:'Frame drum',inst:'frame',kind:'grid',grid:'x..x..',vel:.35,midi:60,bars:[9,24]},
   {name:'Cymbal swell',inst:'cymbal',kind:'hits',vel:.35,hits:[[8,2,1.5,.7,60],[16,2,1.5,.8,60]]}
  ]
 };
}

// ---- 4. The Deep -----------------------------------------------------------------
SC_CUES.deep={
 id:'deep',name:'The Deep',usage:'Open water far from any city; the dark below the shelf.',
 bpm:46,meter:[4,4],key:'D (pedal)',bars:16,loop:true,plays:1,
 form:'Pedal D throughout. Two 8-bar waves; Sola’s theme heard as a distant echo',
 harmony:'Dsus2|Ebmaj7/D|Cm9/D|Dsus4|Dsus2|Bbmaj7/D|Ebmaj7/D|Dsus4|Bbmaj7#11/D|Gm9/D|Ebmaj7/D|Dsus2|Bbmaj7/D|Cm9/D|Ebmaj7/D|Dsus4',
 tracks:[
  {name:'Horn pedal',inst:'horn',kind:'bass',pattern:'whole',range:[36,45],center:38,vel:.55,levels:[[1,.7],[9,1]]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[24,34],center:26,vel:.55},
  {name:'High strings',inst:'strings',kind:'pad',ranges:'airy',noBass:true,vel:.4,levels:[[1,.5],[5,.8],[9,1],[13,.8]]},
  {name:'Echo of Sola',inst:'voice',kind:'line',from:5,vel:.55,vowel:'oo',line:'r:1 A4:3 | F5:3 r:1 | Eb5:2 D5:2 | D5:4 | r:4 | r:4 | r:4 | r:4 | r:1 D5:3 | A5:3 r:1 | G5:2 Eb5:2 | D5:4'},
  {name:'Whale',inst:'whale',kind:'line',from:3,vel:.5,line:'r:1 D4>A3:3 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:2 A3>F4:2 | r:4 | r:4 | D5>G4:4'},
  {name:'Sonar ping',inst:'ping',kind:'line',from:7,vel:.35,line:'r:2 E6:2 | r:4 | r:4 | r:4 | r:4 | r:2 A5:2'},
  {name:'Heartbeat',inst:'taiko',kind:'grid',grid:'x..o............',bars:[3,16],vel:.3,midi:40},
  {name:'Low strings tremolo',inst:'strings',kind:'pad',ranges:'strings',vel:.3,bars:[9,16],levels:[[9,.7],[13,1],[16,.55]],noBass:true},
  {name:'Distant metal',inst:'metal',kind:'hits',vel:.22,hits:[[4,1,2,.6,60],[12,1,2,.7,60]]}
 ]
};

// ---- 5. The Lost Choir ----------------------------------------------------------------
SC_CUES.lostchoir={
 id:'lostchoir',name:'The Lost Choir',usage:'The Lost Choir expeditions: the sunken sanctuary and its drowned voices.',
 bpm:50,meter:[4,4],key:'D minor, ending in D major',bars:16,loop:true,plays:1,
 form:'Hymn (1-8) | Descant (9-16), closing on a Picardy third',
 harmony:'Dm|Bbmaj7|Gm7|A7sus4:3 A7:1|Dm|Fmaj7|Gm7|A7sus4:3 A7:1|Bbmaj7|F/A|Gm7|Dm/F|Ebmaj7/G|A7sus4|A7|D',
 tracks:[
  {name:'Choir (SATB)',inst:'choir',kind:'pad',ranges:'choir',vel:.7,vowel:'oo',levels:[[1,.7],[5,.9],[9,1]]},
  {name:'Low strings',inst:'strings',kind:'pad',ranges:'strings',vel:.3,bars:[5,16]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[26,40],center:34,vel:.4,bars:[1,16]},
  {name:'Solo soprano',inst:'voice',kind:'line',from:5,vel:.8,vowel:'ah',line:`
   A5:2 F5:1 D5:1 | C6:3 A5:1 | Bb5:2 G5:1 F5:1 | E5:2 A5:1 C#6:1 |
   D6:2 C6:1 A5:1 | C6:2 A5:2 | Bb5:1.5 A5:.5 G5:2 | A5:2 F5:2 |
   G5:3 Bb5:1 | E5:2 G5:1 A5:1 | A5:1 C#6:1 E6:2 | D6:4`},
  {name:'Harp',inst:'harp',kind:'arp',pattern:'harp8',range:[52,86],center:55,vel:.34,bars:[9,16]},
  {name:'Mote (bell)',inst:'bell',kind:'line',from:8,vel:.35,line:scSparse(8,16,4,{8:'r:2 A5:.5 D6:.5 E6:.5 A6:.5',16:'r:2 A5:.5 D6:.5 F#6:1'})},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.4,hits:[[9,1,2,.6,38],[13,1,2,.6,39],[16,1,3,.7,38]]}
 ]
};

// ---- 6. Hunted (combat) -----------------------------------------------------------------
SC_CUES.hunted={
 id:'hunted',name:'Hunted',usage:'Combat: hostile creatures close in. Layers rise with danger.',
 bpm:104,meter:[4,4],key:'D minor',bars:16,loop:true,plays:99,combat:true,
 form:'8-bar ostinato | 8-bar brass statement of Sola’s figure, snarling',
 harmony:'Dm|Bb|Gm|A|Dm|Bb|Gm|A|Dm|Bb|Gm|A|Dm|Bb|A|A',
 tracks:[
  {name:'Low pizzicato ostinato',inst:'pizz',kind:'ostinato',step:.5,intervals:[0,0,12,0,0,7,0,10],range:[34,46],center:38,vel:.7,length:.55},
  {name:'Taiko',inst:'taiko',kind:'grid',grid:'x...x...x...x..x',vel:.75,midi:38},
  {name:'Frame drum',inst:'frame',kind:'grid',grid:'..x...x...x...x.',vel:.4,midi:60,min:.25},
  {name:'Shaker',inst:'shaker',kind:'grid',grid:'xoxoxoxoxoxoxoxo',vel:.3,midi:60,min:.2},
  {name:'Spiccato strings',inst:'spicc',kind:'arp',pattern:'spic16',range:[55,84],center:57,vel:.42,length:.6,min:.3},
  {name:'Brass stabs',inst:'brass',kind:'stab',hits:[[0,.4,1],[1.5,.4,.85],[3,.4,.9]],vel:.62,min:.55,bars:[1,8]},
  {name:'Brass stabs (under the figure)',inst:'brass',kind:'stab',hits:[[0,.4,1],[3,.4,.8]],vel:.4,min:.55,bars:[9,16]},
  {name:'Brass (Sola’s figure)',inst:'brass',kind:'line',from:9,vel:.62,min:.5,levels:[[9,.8],[13,1]],line:`
   D4:1.5 E4:.5 F4:1 A4:1 | Bb4:3 A4:1 | G4:1.5 Bb4:.5 D5:1 C5:1 | A4:2 E4:1 C#5:1 |
   D5:1.5 E5:.5 F5:1 A5:1 | C6:3 Bb5:1 | A5:1.5 G5:.5 E5:1 C#5:1 | E5:4`},
  {name:'Choir (ha)',inst:'choir',kind:'pad',ranges:'choir',vel:.5,min:.75,vowel:'ah',bars:[9,16]},
  {name:'Metal hits',inst:'metal',kind:'hits',vel:.35,min:.4,hits:[[1,1,2,.9,60],[9,1,2,1,60]]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[24,36],center:26,vel:.45,min:.3},
  {name:'Riser',inst:'cymbal',kind:'hits',vel:.4,min:.5,hits:[[8,3,2,.9,60],[16,3,2,1,60]]}
 ]
};

// ---- 7. Leviathan (boss) -------------------------------------------------------------------
SC_CUES.leviathan={
 id:'leviathan',name:'Leviathan',usage:'Boss encounters: the great creatures of each sector.',
 bpm:126,meter:[4,4],key:'D Phrygian dominant',bars:16,loop:true,plays:99,combat:true,trim:.85,
 form:'8-bar riff | 8-bar statement, Sola’s figure turned dark',
 harmony:'Dm|Eb|Dm|C|Dm|Eb|Gm|A|Bb|A|Bb|A|Gm|Eb|A|A',
 tracks:[
  {name:'Low riff',inst:'pizz',kind:'ostinato',step:.5,intervals:[0,0,12,0,0,7,0,6],range:[33,45],center:38,vel:.75,length:.6},
  {name:'Horn doubling',inst:'horn',kind:'ostinato',step:.5,intervals:[0,0,0,12,0,0,7,0],range:[38,50],center:38,vel:.38,length:.5,min:.2},
  {name:'Taiko',inst:'taiko',kind:'grid',grid:['x..xx..xx..xx.xx','x..xx..xx..xx...'],vel:.85,midi:38},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.6,min:.3,hits:[38,39,38,48,38,39,43,45,46,45,46,45,43,39,45,45].flatMap((m,i)=>[[i+1,1,2,1,m],[i+1,3,2,.8,m]])},
  {name:'Spiccato strings',inst:'spicc',kind:'arp',pattern:'spic16',range:[55,86],center:57,vel:.42,length:.6,min:.3},
  {name:'Brass stabs',inst:'brass',kind:'stab',hits:[[0,.4,1],[.75,.4,.8],[1.5,.4,.9],[3,.4,.85]],vel:.55,min:.4},
  {name:'Brass (statement)',inst:'brass',kind:'line',from:9,vel:.68,min:.45,line:`
   F4:1.5 G4:.5 Bb4:1 D5:1 | C#5:3 D5:1 | F5:1.5 G5:.5 Bb5:1 D6:1 | C#6:2 A5:2 |
   Bb5:2 G5:1 D5:1 | G5:2 Bb5:2 | A5:1.5 G5:.5 E5:1 C#6:1 | E5:4`},
  {name:'Choir (chant)',inst:'choir',kind:'pad',ranges:'choir',vel:.55,min:.5,vowel:'ah'},
  {name:'Metal',inst:'metal',kind:'hits',vel:.4,min:.3,hits:[[1,1,2,.9,60],[5,1,2,.7,60],[9,1,2,1,60],[13,1,2,.7,60]]},
  {name:'Riser',inst:'cymbal',kind:'hits',vel:.45,min:.3,hits:[[8,3,2,.9,60],[16,3,2,1,60]]}
 ]
};

// ---- 7b. Harpoons (whaling hunt) ---------------------------------------------------------------
// Plays while a whaling ship is hunting nearby. Faster and heavier than Hunted: driving low brass
// pulses, taiko and timpani, a tense E Phrygian motif (Sola's rising figure carried up a fifth), and a
// crying whale line that answers the brass. Music.js fades the exploration cue out into it.
SC_CUES.whaling={
 id:'whaling',name:'Harpoons',usage:'A whaling ship hunts a great whale nearby. Fades in over the exploration music; fades out when the ship is sunk or left behind.',
 bpm:138,meter:[4,4],key:'E Phrygian',bars:16,loop:true,plays:99,combat:true,whaling:true,trim:.9,
 form:'8-bar pulse with a crying whale | 8-bar brass statement of the figure, a fifth higher',
 harmony:'Em|F|Em|B7|Em|F|Dm|B7|C|Am|C|B7|Em|F|B7|B7',
 tracks:[
  {name:'Low pizzicato pulse',inst:'pizz',kind:'ostinato',step:.5,intervals:[0,0,12,0,0,7,0,10],range:[33,46],center:40,vel:.72,length:.55},
  {name:'Horn pulses',inst:'horn',kind:'ostinato',step:.5,intervals:[0,0,0,0,7,0,0,0],range:[34,46],center:40,vel:.42,length:.7,min:.15},
  {name:'Taiko',inst:'taiko',kind:'grid',grid:['x..xx.x.x..xx.x.','x..xx.x.x.xx..xX'],vel:.85,midi:36},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.62,min:.3,hits:[40,41,40,35,40,41,38,35,36,33,36,35,40,41,35,35].flatMap((m,i)=>[[i+1,1,2,1,m],[i+1,3,2,.8,m]])},
  {name:'Frame drum',inst:'frame',kind:'grid',grid:'..x...x...x...x.',vel:.4,midi:60,min:.25},
  {name:'Spiccato strings',inst:'spicc',kind:'arp',pattern:'spic16',range:[55,86],center:57,vel:.42,length:.6,min:.3},
  {name:'Brass stabs',inst:'brass',kind:'stab',hits:[[0,.4,1],[.75,.4,.8],[1.5,.4,.9],[3,.4,.85]],vel:.58,min:.4,bars:[1,8]},
  {name:'Brass stabs (under the figure)',inst:'brass',kind:'stab',hits:[[0,.4,1],[3,.4,.8]],vel:.4,min:.4,bars:[9,16]},
  {name:'Brass (the figure, a fifth up)',inst:'brass',kind:'line',from:9,vel:.66,min:.4,levels:[[9,.8],[13,1]],line:`
   E4:1.5 F4:.5 G4:1 B4:1 | C5:3 B4:1 | A4:1.5 C5:.5 E5:1 D5:1 | B4:2 F#4:1 A4:1 |
   E5:1.5 F5:.5 G5:1 B5:1 | C6:3 B5:1 | A5:1.5 G5:.5 F#5:1 Eb5:1 | E5:2 B4:2`},
  {name:'Whale (crying)',inst:'whale',kind:'line',from:3,vel:.5,line:scSparse(3,16,4,{3:'r:1 B4>E4:3',7:'r:2 E5>A4:2',11:'r:1 B4>F#4:3',15:'r:1 E5>B4:3'})},
  {name:'Choir (ha)',inst:'choir',kind:'pad',ranges:'choir',vel:.5,min:.7,vowel:'ah',bars:[9,16]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[24,36],center:28,vel:.5,min:.2},
  {name:'Metal hits',inst:'metal',kind:'hits',vel:.38,min:.35,hits:[[1,1,2,.9,60],[5,1,2,.7,60],[9,1,2,1,60],[13,1,2,.7,60]]},
  {name:'Riser',inst:'cymbal',kind:'hits',vel:.42,min:.4,hits:[[8,3,2,.9,60],[16,3,2,1,60]]}
 ]
};

// ---- 7b. Ashfall (volcanic exploration) ----------------------------------------------------
// North of the Directorate Vault the seabed turns to basalt. C Phrygian over a pedal C: horn and sub drones,
// slow rumbling timpani, glassy metal harmonics, and Sola's figure bent into the mode (C D Eb G) on low brass.
SC_CUES.ashfall={
 id:'ashfall',name:'Ashfall',usage:'Volcanic waters north of the Directorate Vault: basalt, vents and drifting ash.',
 bpm:52,meter:[4,4],key:'C Phrygian (pedal)',bars:16,loop:true,plays:1,
 form:'Pedal C throughout. Embers (1-8) | Low brass states the figure, bent into Phrygian (9-16)',
 harmony:'Csus2|Dbmaj7/C|Ebm9/C|Csus4|Csus2|Abmaj7/C|Dbmaj7/C|Csus4|Abmaj7#11/C|Fm9/C|Dbmaj7/C|Csus2|Abmaj7/C|Ebm9/C|Dbmaj7/C|Csus4',
 tracks:[
  {name:'Horn pedal',inst:'horn',kind:'bass',pattern:'whole',range:[34,43],center:36,vel:.55,levels:[[1,.7],[9,1]]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[24,33],center:24,vel:.6},
  {name:'Dark strings',inst:'strings',kind:'pad',ranges:'strings',noBass:true,vel:.34,levels:[[1,.5],[5,.8],[9,1],[13,.8]]},
  {name:'Low brass (the figure, Phrygian)',inst:'brass',kind:'line',from:9,vel:.6,levels:[[9,.8],[13,1]],line:`
   C4:1.5 D4:.5 Eb4:1 G4:1 | Ab4:3 G4:1 | F4:2 Eb4:1 D4:1 | C4:4 |
   C4:1.5 D4:.5 Eb4:1 G4:1 | Bb4:3 Ab4:1 | G4:2 Eb4:1 Db4:1 | C4:4`},
  {name:'Whale (far, low)',inst:'whale',kind:'line',from:3,vel:.4,line:'r:1 C4>G3:3 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:2 G3>Eb4:2 | r:4 | r:4 | C4>G3:4'},
  {name:'Metal harmonics',inst:'bell',kind:'line',from:2,vel:.3,line:scSparse(2,16,4,{2:'r:2 G6:.5 C7:.5 Db7:1',6:'r:3 Eb6:.5 G6:.5',10:'r:1 C7:.5 G6:.5 Eb6:2',14:'r:2 Db6:.5 G6:.5 C7:1'})},
  {name:'Vent ping',inst:'ping',kind:'line',from:7,vel:.28,line:'r:2 Db6:2 | r:4 | r:4 | r:4 | r:4 | r:2 G5:2 | r:4 | r:4 | r:4 | r:4'},
  {name:'Magma pulse',inst:'taiko',kind:'grid',grid:'x..o............',bars:[3,16],vel:.34,midi:36},
  {name:'Timpani rumble',inst:'timpani',kind:'hits',vel:.4,hits:[[5,1,3,.5,36],[7,1,3,.55,36],[9,1,3,.6,36],[11,1,3,.6,31],[13,1,3,.65,36],[15,1,3,.7,36],[16,3,3,.6,31]]},
  {name:'Anvil (distant)',inst:'metal',kind:'hits',vel:.3,hits:[[1,1,2,.6,60],[9,1,2,.8,60]]},
  {name:'Choir (oo)',inst:'choir',kind:'pad',ranges:'choir',vel:.3,vowel:'oo',bars:[9,16],levels:[[9,.7],[13,1]]}
 ]
};

// ---- 7c. Caldera (volcanic combat / eruption) -------------------------------------------------
// Tense C Phrygian: a snarling low-pizzicato ostinato with a flat-ninth sting, heavy taiko, clanging metal,
// and brass stabs. Used for combat in the volcanic waters and when a caldera is about to erupt.
SC_CUES.caldera={
 id:'caldera',name:'Caldera',usage:'Combat or an erupting caldera in the volcanic waters north of the Vault. Layers rise with danger.',
 bpm:112,meter:[4,4],key:'C Phrygian',bars:16,loop:true,plays:99,combat:true,trim:.88,
 form:'8-bar ostinato | 8-bar brass statement of the Phrygian figure over a roaring pedal',
 harmony:'Cm|Db|Cm|Bb7|Cm|Db|Fm|G7|Cm|Db|Cm|Bb7|Fm|Db|G7|G7',
 tracks:[
  {name:'Low pizzicato ostinato',inst:'pizz',kind:'ostinato',step:.5,intervals:[0,0,12,0,0,7,0,13],range:[34,46],center:36,vel:.7,length:.55},
  {name:'Taiko',inst:'taiko',kind:'grid',grid:['x..xx.x.x..xx.x.','x..xx.x.x..x..xX'],vel:.85,midi:36},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[22,34],center:24,vel:.55,levels:[[1,.8],[9,1]]},
  {name:'Frame drum',inst:'frame',kind:'grid',grid:'..x...x...x...x.',vel:.4,midi:60,min:.25},
  {name:'Anvil',inst:'metal',kind:'grid',grid:'....o.......o.o.',vel:.4,midi:60,min:.3},
  {name:'Spiccato strings',inst:'spicc',kind:'arp',pattern:'spic16',range:[55,82],center:55,vel:.4,length:.6,min:.35},
  {name:'Brass stabs',inst:'brass',kind:'stab',hits:[[0,.4,1],[1.5,.4,.85],[3,.4,.9]],vel:.62,min:.55,bars:[1,8]},
  {name:'Brass stabs (under the figure)',inst:'brass',kind:'stab',hits:[[0,.4,1],[3,.4,.8]],vel:.4,min:.55,bars:[9,16]},
  {name:'Brass (the figure, Phrygian)',inst:'brass',kind:'line',from:9,vel:.64,min:.5,levels:[[9,.8],[13,1]],line:`
   C4:1.5 D4:.5 Eb4:1 G4:1 | Ab4:3 G4:1 | F4:1.5 Ab4:.5 C5:1 Bb4:1 | G4:2 D4:1 B4:1 |
   C5:1.5 D5:.5 Eb5:1 G5:1 | Bb5:3 Ab5:1 | G5:1.5 F5:.5 D5:1 B4:1 | D5:4`},
  {name:'Choir (ha)',inst:'choir',kind:'pad',ranges:'choir',vel:.5,min:.75,vowel:'ah',bars:[9,16]},
  {name:'Timpani roll',inst:'timpani',kind:'hits',vel:.5,min:.45,hits:[[8,3,2,.8,31],[16,3,2,1,31]]},
  {name:'Riser',inst:'cymbal',kind:'hits',vel:.4,min:.5,hits:[[8,3,2,.9,60],[16,3,2,1,60]]}
 ]
};

// ---- 7d. Abyss (trench, dark caves, the deepest water) ---------------------------------------------------
SC_CUES.abyss={
 id:'abyss',name:'Abyss',usage:'The deep trench, the dark tunnels and caves, and the black water far below the shelf.',
 bpm:42,meter:[4,4],key:'F# minor (pedal)',bars:16,loop:true,plays:1,
 form:'Pedal F# throughout. Pressure (1-8) | A cello remembers the figure, a fifth-and-a-third lower (9-16)',
 harmony:'F#m9|Dmaj9/F#|Bm9/F#|F#sus4|F#m9|Amaj7/F#|Dmaj7#11/F#|C#7sus4/F#|Dmaj9/F#|Bm9/F#|Amaj7/F#|F#m9|Bm9/F#|Dmaj7/F#|Amaj9/F#|F#sus2',
 tracks:[
  {name:'Horn pedal',inst:'horn',kind:'bass',pattern:'whole',range:[34,46],center:42,vel:.5,levels:[[1,.6],[9,1]]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[26,38],center:30,vel:.6},
  {name:'Low strings',inst:'strings',kind:'pad',ranges:'strings',noBass:true,vel:.36,levels:[[1,.5],[5,.8],[9,1],[13,.7]]},
  {name:'Cello (the figure, remembered)',inst:'cello',kind:'line',from:9,vel:.6,line:`
   F#3:1.5 G#3:.5 A3:1 C#4:1 | D4:3 C#4:1 | B3:2 A3:1 G#3:1 | F#3:4 |
   F#3:1.5 G#3:.5 A3:1 C#4:1 | E4:3 D4:1 | C#4:2 A3:1 G#3:1 | F#3:4`},
  {name:'Whale (very deep)',inst:'whale',kind:'line',from:2,vel:.45,line:'r:2 F#4>C#4:2 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:1 C#4>A4:3 | r:4 | r:4 | r:4 | r:4 | r:4 | F#4>C#4:4'},
  {name:'Sonar ping',inst:'ping',kind:'line',from:6,vel:.3,line:'r:3 A6:1 | r:4 | r:4 | r:4 | r:4 | r:4 | r:2 E6:2 | r:4 | r:4 | r:4 | r:4'},
  {name:'Heartbeat',inst:'taiko',kind:'grid',grid:'x.....o.........',bars:[3,16],vel:.28,midi:36},
  {name:'Distant metal',inst:'metal',kind:'hits',vel:.2,hits:[[5,1,2,.6,60],[13,1,2,.7,60]]}
 ]
};

// ---- 7e. Ledger (Directorate Vault) ------------------------------------------------------------------------
SC_CUES.ledger={
 id:'ledger',name:'Ledger',usage:'The Directorate Vault: black slabs, tolling bells, an institution that counts everything and mourns nothing.',
 bpm:58,meter:[4,4],key:'G minor',bars:16,loop:true,plays:1,
 form:'Toll and pedal (1-4) | The figure in horn over strings, a clerk\u2019s piano ticking above (5-12) | Reprise (13-16)',
 harmony:'Gm|Eb|Cm7|D7sus4:3 D7:1|Gm|Ebmaj7|Cm9|D7sus4:3 D7:1|Eb|Bb/D|Cm7|Gm/Bb|Ebmaj7|Cm7|D7sus4|Gm9',
 tracks:[
  {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.5,levels:[[1,.5],[5,.75],[9,1],[13,.7]]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[26,40],center:31,vel:.5,levels:[[1,.7],[9,1]]},
  {name:'Horn (the figure in G)',inst:'horn',kind:'line',from:5,vel:.6,levels:[[5,.8],[9,1]],line:`
   G3:1.5 A3:.5 Bb3:1 D4:1 | Eb4:3 D4:1 | C4:1.5 Eb4:.5 G4:1 F4:1 | D4:4 |
   G3:1.5 A3:.5 Bb3:1 D4:1 | F4:3 Eb4:1 | D4:2 C4:1 A3:1 | G3:4`},
  {name:'Clerk (piano)',inst:'piano',kind:'line',from:5,vel:.4,line:scSparse(5,16,4,{5:'r:1 D6:.5 D6:.5 G5:2',7:'r:2 Bb5:.5 A5:.5 G5:1',9:'D6:.5 r:.5 D6:.5 r:.5 Bb5:2',11:'r:3 A5:1',13:'G5:1 Bb5:1 D6:2',15:'r:2 A5:.5 G5:1.5'})},
  {name:'Vault bell',inst:'bell',kind:'line',from:1,vel:.34,line:scSparse(1,16,4,{1:'G4:4',5:'G4:4',9:'G4:2 D5:2',13:'G4:4'})},
  {name:'Toll',inst:'metal',kind:'hits',vel:.3,hits:[[1,1,3,.9,60],[5,1,3,.7,60],[9,1,3,1,60],[13,1,3,.7,60]]},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.4,hits:[[9,1,3,.6,31],[13,1,3,.6,31],[16,3,2,.5,31]]},
  {name:'Frame drum',inst:'frame',kind:'grid',grid:'x...............',bars:[5,16],vel:.28,midi:60}
 ]
};

// ---- 8. Songs Return (finale) --------------------------------------------------------------
SC_CUES.finale={
 id:'finale',name:'Songs Return',usage:'The ledger is published and the gates are open: Sola’s theme resolved in D major.',
 bpm:60,meter:[4,4],key:'D major',bars:24,loop:false,plays:1,trim:.8,
 form:'Statement (1-8) | Reach (9-16) | Full statement (17-23) | Resolution (24)',
 harmony:'D|Bm7|Gmaj7|A7sus4:3 A7:1|D|Bm7|Gmaj7|A7sus4:3 A7:1|Bm7|Gmaj9|D/F#|Em7|Gmaj7|Em7|A7sus4|A7|D|Bm7|Gmaj7|A7sus4:3 A7:1|Bm7|Gmaj9|A7sus4:3 A7:1|D69',
 tracks:[
  {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.7,levels:[[1,.55],[9,.8],[17,1],[24,1]]},
  {name:'Sub',inst:'sub',kind:'bass',pattern:'whole',range:[26,40],center:34,vel:.5,levels:[[1,.6],[17,1]]},
  {name:'Harp',inst:'harp',kind:'arp',pattern:'harp8',range:[50,90],center:54,vel:.5,levels:[[1,.5],[9,.65],[17,.8]]},
  {name:'Sola (voice)',inst:'voice',kind:'line',from:1,vel:.85,vowel:'ah',line:`
   D5:1.5 E5:.5 F#5:1 A5:1 | B5:3 A5:1 | D6:2 B5:1 G5:1 | A5:2 G5:1 E5:1 |
   D5:1.5 E5:.5 F#5:1 A5:1 | D6:3 C#6:1 | B5:2 A5:1 G5:1 | A5:2 G5:1 E5:1 |
   D6:1.5 C#6:.5 B5:1 F#5:1 | G5:1 B5:1 D6:2 | A5:2 D6:2 | B5:2 G5:2 |
   D6:2 E6:2 | D6:3 B5:1 | E6:3 D6:1 | C#6:4 |
   D5:1.5 E5:.5 F#5:1 A5:1 | B5:3 A5:1 | D6:2 B5:1 G5:1 | A5:2 G5:1 E5:1 |
   D6:1.5 C#6:.5 B5:1 A5:1 | B5:2 D6:2 | E6:2 D6:1 C#6:1 | D6:4`},
  {name:'Horn (statement)',inst:'horn',kind:'line',from:17,vel:.72,line:`
   D4:1.5 E4:.5 F#4:1 A4:1 | B4:3 A4:1 | D5:2 B4:1 G4:1 | A4:2 G4:1 E4:1 |
   D5:1.5 C#5:.5 B4:1 A4:1 | B4:2 D5:2 | E5:2 D5:1 C#5:1 | D5:4`},
  {name:'Cello (counter)',inst:'cello',kind:'line',from:9,vel:.78,line:`
   B3:2 D4:2 | G3:2 B3:2 | F#3:2 A3:2 | G3:2 B3:2 |
   B3:2 D4:2 | G3:2 E3:2 | E3:2 A3:2 | E3:4 |
   F#3:2 A3:2 | D4:1 B3:1 F#3:2 | B3:2 D4:2 | A3:2 E3:2 |
   B3:2 D4:2 | G3:2 B3:2 | E3:2 A3:2 | D3:4`},
  {name:'Choir',inst:'choir',kind:'pad',ranges:'choir',vel:.62,vowel:'ah',bars:[9,24],levels:[[9,.7],[17,1]]},
  {name:'Mote (bells)',inst:'bell',kind:'line',from:4,vel:.45,line:scSparse(4,24,4,{4:'r:2 A5:.5 D6:.5 E6:.5 A6:.5',12:'r:2 A5:.5 D6:.5 E6:.5 A6:.5',20:'r:2 A5:.5 D6:.5 E6:.5 A6:.5',24:'A5:.5 D6:.5 F#6:.5 A6:2.5'})},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.55,hits:[[9,1,2,.7,38],[13,1,2,.7,43],[17,1,2,.9,38],[21,1,2,.8,35],[24,1,4,1,38]]},
  {name:'Cymbal swells',inst:'cymbal',kind:'hits',vel:.45,hits:[[8,3,2,.8,60],[16,3,2,.9,60],[23,3,2,1,60]]},
  {name:'Frame drum',inst:'frame',kind:'grid',grid:'x.......x.......',bars:[17,23],vel:.4,midi:60}
 ]
};

// ---- Stingers ------------------------------------------------------------------------------------
SC_CUES.discovery={
 id:'discovery',name:'Discovery',usage:'A record, relic or secret is found.',stinger:true,
 bpm:84,meter:[4,4],key:'D major',bars:2,loop:false,plays:1,form:'Mote’s call, answered',
 harmony:'Dmaj9|Dmaj9',
 tracks:[
  {name:'Bells',inst:'bell',kind:'line',from:1,vel:.7,line:'A5:.5 D6:.5 F#6:.5 A6:2.5 | r:4'},
  {name:'Harp',inst:'harp',kind:'line',from:1,vel:.5,line:'D4:.5 A4:.5 F#5:.5 D6:.5 A5:2 | r:4'},
  {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.45,noBass:true}
 ]
};
SC_CUES.levelup={
 id:'levelup',name:'Level Up',usage:'Sola grows stronger.',stinger:true,
 bpm:100,meter:[4,4],key:'D major',bars:2,loop:false,plays:1,form:'Rising run into D major',
 harmony:'D|Dmaj9',
 tracks:[
  {name:'Harp run',inst:'harp',kind:'line',from:1,vel:.65,line:'D4:.25 F#4:.25 A4:.25 D5:.25 F#5:.25 A5:.25 D6:.25 F#6:.25 A6:2 | r:4'},
  {name:'Choir',inst:'choir',kind:'pad',ranges:'choir',vel:.55,vowel:'ah'},
  {name:'Bells',inst:'bell',kind:'line',from:1,vel:.5,line:'r:2 D6:.5 A6:.5 D7:1 | r:4'},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.5,hits:[[1,1,2,.8,38]]},
  {name:'Cymbal',inst:'cymbal',kind:'hits',vel:.35,hits:[[1,1,1.5,.7,60]]}
 ]
};
SC_CUES.death={
 id:'death',name:'Returned',usage:'Sola is overcome and is carried back to her last checkpoint.',stinger:true,
 bpm:48,meter:[4,4],key:'D minor',bars:4,loop:false,plays:1,form:'The figure falls away',
 harmony:'Dm|Bbmaj7|Gm7|Dm',
 tracks:[
  {name:'Strings',inst:'strings',kind:'pad',ranges:'strings',vel:.5,levels:[[1,1],[3,.7]]},
  {name:'Voice',inst:'voice',kind:'line',from:1,vel:.6,vowel:'oo',line:'A5:2 F5:2 | D5:3 r:1 | Bb4:2 A4:2 | D4:4'},
  {name:'Whale',inst:'whale',kind:'line',from:1,vel:.4,line:'r:4 | D4>A3:4 | r:4 | A3>D3:4'},
  {name:'Timpani',inst:'timpani',kind:'hits',vel:.5,hits:[[1,1,3,.9,38],[3,1,3,.6,36]]}
 ]
};

// ---- Cue selection data -------------------------------------------------------------------
// Every cue has one role. EXPLORATION cues play when nothing is hunting Sola and COMBAT cues only while a fight, a boss
// or a whaling hunt is on; stingers are one-shots. Moods name a situation; each draws from its own pool.
for(const id in SC_CUES)SC_CUES[id].role=SC_CUES[id].stinger?'stinger':SC_CUES[id].combat?'combat':'explore';
const SC_POOLS={
 // main theme: menu, surface, and the brief statement when a happy new place is found
 menu:['title'],surface:['title'],happy:['title'],
 // underwater, by place
 shallows:['opensea'],calm:['lowmarket','opensea'],deep:['deep','abyss'],abyss:['abyss','deep'],wreck:['lostchoir'],vault:['ledger'],volcano:['ashfall'],choir:['lostchoir'],
 // combat only
 combat:['hunted'],volcanoCombat:['caldera'],whaling:['whaling'],boss:['leviathan'],
 win:['finale']
};
const SC_COMBAT_MOODS=['combat','volcanoCombat','whaling','boss'];

if(typeof module!=='undefined'&&module.exports)module.exports={scNote,scName,scChord,scParseHarmony,scParseLine,scVoiceLead,scVoicings,scCompile,scBeatsPerBar,SC_CUES,SC_POOLS,SC_COMBAT_MOODS,SC_RANGES};
