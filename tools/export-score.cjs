'use strict';
// Exports the score as Standard MIDI Files (format 1), MusicXML (partwise 3.1) and a
// cue sheet. Reads the same notation data the game plays (dist/src/score.js).
//   node tools/export-score.cjs [outputDirectory]     (default: ./score)
const fs=require('node:fs'),path=require('node:path');
const S=require('../dist/src/score.js');
const outDir=path.resolve(process.argv[2]||path.join(__dirname,'..','score'));
fs.mkdirSync(path.join(outDir,'midi'),{recursive:true});fs.mkdirSync(path.join(outDir,'musicxml'),{recursive:true});

const PPQ=480;
const KEY={ // key signature per cue: [sharps(+)/flats(-), minor?]
 title:[-1,1],lowmarket:[-1,0],opensea:[2,0],deep:[-1,1],lostchoir:[-1,1],hunted:[-1,1],leviathan:[-1,1],ashfall:[-3,1],caldera:[-3,1],abyss:[3,1],ledger:[-2,1],finale:[2,0],
 discovery:[2,0],levelup:[2,0],death:[-1,1]
};
const GM={strings:48,cello:42,voice:54,choir:52,harp:46,piano:0,vibes:11,bell:9,ping:9,bass:32,sub:38,horn:60,brass:61,pizz:45,spicc:48,whale:91,timpani:47};
const DRUM={taiko:41,frame:45,shaker:70,brush:40,ride:51,hat:44,cymbal:49,metal:56};
const PERCUSSION=new Set(Object.keys(DRUM));
const DISPLAY={strings:'Strings',cello:'Solo cello',voice:'Solo soprano',choir:'Choir',harp:'Harp',piano:'Piano',vibes:'Vibraphone',bell:'Glass bells',ping:'Sonar ping',
 bass:'Upright bass',sub:'Sub drone',horn:'Horns',brass:'Brass',pizz:'Pizzicato strings',spicc:'Spiccato strings',whale:'Whale',timpani:'Timpani',taiko:'Taiko',
 frame:'Frame drum',shaker:'Shaker',brush:'Brush snare',ride:'Ride cymbal',hat:'Pedal hi-hat',cymbal:'Cymbal swell',metal:'Metal hit'};

// ---------------------------------------------------------------------------------- MIDI
const vlq=n=>{const b=[n&0x7f];while((n>>=7))b.unshift((n&0x7f)|0x80);return b};
const chunk=(type,bytes)=>{const h=Buffer.alloc(8);h.write(type,0,'ascii');h.writeUInt32BE(bytes.length,4);return Buffer.concat([h,Buffer.from(bytes)])};
const text=(type,s)=>[0xff,type,...vlq(s.length),...Buffer.from(s,'latin1')];
function trackChunk(events){
 events.sort((a,b)=>a.tick-b.tick||(a.order??1)-(b.order??1));
 const bytes=[];let last=0;
 for(const e of events){bytes.push(...vlq(e.tick-last),...e.bytes);last=e.tick}
 bytes.push(0,0xff,0x2f,0);return chunk('MTrk',bytes);
}
function midiFile(cue,compiled){
 const bpb=compiled.bpb,tracks=[];
 const [sf,mi]=KEY[cue.id]||[0,0];
 const micro=Math.round(60e6/cue.bpm),den=cue.meter[1];
 tracks.push(trackChunk([
  {tick:0,order:0,bytes:text(0x03,cue.name)},{tick:0,order:0,bytes:text(0x02,'Original score for Beluga’s Longing')},
  {tick:0,order:0,bytes:[0xff,0x51,3,(micro>>16)&255,(micro>>8)&255,micro&255]},
  {tick:0,order:0,bytes:[0xff,0x58,4,cue.meter[0],Math.log2(den),24,8]},
  {tick:0,order:0,bytes:[0xff,0x59,2,sf&255,mi]},
  ...compiled.segs.map(seg=>({tick:Math.round(seg.beat*PPQ),order:2,bytes:text(0x06,seg.chord.symbol)}))
 ]));
 let channel=0;
 cue.tracks.forEach((track,ti)=>{
  const drum=PERCUSSION.has(track.inst);
  let ch=drum?9:channel;if(!drum){channel++;if(channel===9)channel=10;if(channel>15)channel=15}
  const events=[{tick:0,order:0,bytes:text(0x03,track.name)}];
  if(!drum)events.push({tick:0,order:0,bytes:[0xc0|ch,GM[track.inst]??0]});
  for(const e of compiled.events.filter(e=>e.track===ti)){
   const start=Math.round(e.beat*PPQ),end=Math.max(start+1,Math.round((e.beat+e.dur)*PPQ));
   const note=drum?DRUM[track.inst]:e.midi,vel=Math.max(1,Math.min(127,Math.round(e.vel*127*1.3)));
   events.push({tick:start,order:1,bytes:[0x90|ch,note,vel]},{tick:end,order:0,bytes:[0x80|ch,note,0]});
  }
  tracks.push(trackChunk(events));
 });
 const header=Buffer.alloc(14);header.write('MThd',0,'ascii');header.writeUInt32BE(6,4);header.writeUInt16BE(1,8);header.writeUInt16BE(tracks.length,10);header.writeUInt16BE(PPQ,12);
 return Buffer.concat([header,...tracks]);
}

// ---------------------------------------------------------------------------------- MusicXML
const DIV=4;                                              // divisions per quarter note: a sixteenth is the grid
const TYPES=[[16,'whole',0],[12,'half',1],[8,'half',0],[6,'quarter',1],[4,'quarter',0],[3,'eighth',1],[2,'eighth',0],[1,'16th',0]];
function splitDuration(n){                                // a duration in divisions -> allowed note values (tied)
 const parts=[];
 while(n>0){const t=TYPES.find(x=>x[0]<=n);parts.push(t);n-=t[0]}
 return parts;
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const STEP={C:'C',D:'D',E:'E',F:'F',G:'G',A:'A',B:'B'};
function pitchXml(midi){
 const name=S.scName(midi),m=/^([A-G])([#b]?)(-?\d)$/.exec(name);
 return '<pitch><step>'+m[1]+'</step>'+(m[2]?'<alter>'+(m[2]==='#'?1:-1)+'</alter>':'')+'<octave>'+m[3]+'</octave></pitch>';
}
const KIND={'':['major',''],m:['minor','m'],'5':['power',''],dim:['diminished',''],dim7:['diminished-seventh',''],m7b5:['half-diminished',''],sus2:['suspended-second',''],
 sus4:['suspended-fourth',''],'7sus4':['dominant',' sus4'],'6':['major-sixth',''],'69':['major-sixth',' add9'],m6:['minor-sixth',''],add9:['major',' add9'],madd9:['minor',' add9'],
 '7':['dominant',''],'9':['dominant-ninth',''],'7b9':['dominant',' b9'],m7:['minor-seventh',''],m9:['minor-ninth',''],m11:['minor-11th',''],maj7:['major-seventh',''],
 maj9:['major-ninth',''],'maj7#11':['major-seventh',' #11'],'maj9#11':['major-ninth',' #11'],mmaj7:['major-minor',''],'13':['dominant-13th','']};
function harmonyXml(symbol){
 const m=/^([A-G][#b]?)([^\/]*)(?:\/([A-G][#b]?))?$/.exec(symbol),root=m[1],q=m[2],bass=m[3];
 const alter=r=>r[1]==='#'?'<root-alter>1</root-alter>':r[1]==='b'?'<root-alter>-1</root-alter>':'';
 const kind=KIND[q]||['other',''];
 return '<harmony><root><root-step>'+root[0]+'</root-step>'+alter(root)+'</root><kind text="'+esc(q)+'">'+kind[0]+'</kind>'+
  (bass?'<bass><bass-step>'+bass[0]+'</bass-step>'+(bass[1]==='#'?'<bass-alter>1</bass-alter>':bass[1]==='b'?'<bass-alter>-1</bass-alter>':'')+'</bass>':'')+'</harmony>';
}
// Allocate events to monophonic voices, then write each voice measure by measure.
function allocateVoices(events,percussive){
 const voices=[];
 const sorted=events.slice().sort((a,b)=>a.beat-b.beat||(a.midi||0)-(b.midi||0));
 for(const e of sorted){
  const start=Math.round(e.beat*DIV),end=start+Math.max(1,Math.round(e.dur*DIV));
  let v=e.voice!==undefined&&!percussive?voices.find(x=>x.key===e.voice):null;
  if(!v&&percussive===false&&e.voice===undefined){
   // chords from one instrument stack in the same voice; otherwise take a free voice
   v=voices.find(x=>!x.key&&x.end<=start);
  }
  if(!v)v=voices.find(x=>x.key===undefined&&x.end<=start)||null;
  if(!v){v={key:e.voice,notes:[],end:0};voices.push(v)}
  v.notes.push({start,end,midi:e.midi});v.end=end;
 }
 return voices;
}
function chordsAtSameTime(notes){                           // group notes of one voice that start together (chords)
 const groups=[];
 for(const n of notes){const g=groups.find(x=>x.start===n.start&&x.end===n.end);if(g)g.midis.push(n.midi);else groups.push({start:n.start,end:n.end,midis:[n.midi]})}
 return groups;
}
function partXml(id,cue,compiled,track,ti){
 const bpb=compiled.bpb,measureDiv=Math.round(bpb*DIV),bars=cue.bars,percussive=PERCUSSION.has(track.inst);
 const events=compiled.events.filter(e=>e.track===ti);
 const voiceLists=allocateVoices(events,percussive).map(v=>chordsAtSameTime(v.notes));
 if(!voiceLists.length)voiceLists.push([]);
 const avg=events.length?events.reduce((a,e)=>a+e.midi,0)/events.length:60;
 const [sf,mi]=KEY[cue.id]||[0,0];
 const clef=percussive?'<clef><sign>percussion</sign></clef>':avg>=57?'<clef><sign>G</sign><line>2</line></clef>':'<clef><sign>F</sign><line>4</line></clef>';
 let xml='<part id="'+id+'">\n';
 for(let bar=0;bar<bars;bar++){
  const lo=bar*measureDiv,hi=lo+measureDiv;
  xml+=' <measure number="'+(bar+1)+'">\n';
  if(bar===0){
   xml+='  <attributes><divisions>'+DIV+'</divisions><key><fifths>'+sf+'</fifths><mode>'+(mi?'minor':'major')+'</mode></key><time><beats>'+cue.meter[0]+'</beats><beat-type>'+cue.meter[1]+'</beat-type></time>'+clef+'</attributes>\n';
   if(ti===0)xml+='  <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>'+cue.bpm+'</per-minute></metronome></direction-type><sound tempo="'+cue.bpm+'"/></direction>\n';
  }
  voiceLists.forEach((groups,vi)=>{
   if(vi>0)xml+='  <backup><duration>'+measureDiv+'</duration></backup>\n';
   let cursor=lo;
   const emitRest=(len)=>{
    // one rest per allowed value; a whole-measure rest is marked as such
    if(len===measureDiv){xml+='  <note><rest measure="yes"/><duration>'+len+'</duration><voice>'+(vi+1)+'</voice></note>\n';return}
    for(const [d,type,dots] of splitDuration(len))xml+='  <note><rest/><duration>'+d+'</duration><voice>'+(vi+1)+'</voice><type>'+type+'</type>'+(dots?'<dot/>':'')+'</note>\n';
   };
   for(const g of groups){
    if(g.end<=lo||g.start>=hi)continue;
    const start=Math.max(g.start,lo),end=Math.min(g.end,hi);
    if(start>cursor)emitRest(start-cursor);
    const pieces=splitDuration(end-start);
    pieces.forEach(([d,type,dots],pi)=>{
     g.midis.forEach((midi,ci)=>{
      const tieStop=(g.start<lo&&pi===0)||pi>0,tieStart=(g.end>hi&&pi===pieces.length-1)||pi<pieces.length-1;
      xml+='  <note>'+(ci?'<chord/>':'')+(percussive?'<unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>':pitchXml(midi))+
       '<duration>'+d+'</duration>'+(tieStop?'<tie type="stop"/>':'')+(tieStart?'<tie type="start"/>':'')+'<voice>'+(vi+1)+'</voice><type>'+type+'</type>'+(dots?'<dot/>':'')+
       (tieStop||tieStart?'<notations>'+(tieStop?'<tied type="stop"/>':'')+(tieStart?'<tied type="start"/>':'')+'</notations>':'')+'</note>\n';
     });
    });
    cursor=end;
   }
   if(cursor<hi)emitRest(hi-cursor);
  });
  xml+=' </measure>\n';
 }
 return xml+'</part>\n';
}
function chordPart(id,cue,compiled){
 const bpb=compiled.bpb,measureDiv=Math.round(bpb*DIV);
 let xml='<part id="'+id+'">\n';
 for(let bar=1;bar<=cue.bars;bar++){
  xml+=' <measure number="'+bar+'">\n';
  if(bar===1)xml+='  <attributes><divisions>'+DIV+'</divisions><key><fifths>'+(KEY[cue.id]||[0,0])[0]+'</fifths><mode>'+((KEY[cue.id]||[0,0])[1]?'minor':'major')+'</mode></key><time><beats>'+cue.meter[0]+'</beats><beat-type>'+cue.meter[1]+'</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>\n';
  for(const seg of compiled.segs.filter(s=>s.bar===bar)){
   const len=Math.round(seg.dur*DIV);
   xml+='  '+harmonyXml(seg.chord.symbol)+'\n';
   for(const [d,type,dots] of splitDuration(len))xml+='  <note><rest/><duration>'+d+'</duration><voice>1</voice><type>'+type+'</type>'+(dots?'<dot/>':'')+'</note>\n';
  }
  xml+=' </measure>\n';
 }
 return xml+'</part>\n';
}
function musicXml(cue,compiled){
 const ids=cue.tracks.map((_,i)=>'P'+(i+2));
 let xml='<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="3.1">\n';
 xml+='<work><work-title>'+esc(cue.name)+'</work-title></work>\n<identification><creator type="composer">Original score for Beluga’s Longing</creator><encoding><software>Beluga score exporter</software></encoding></identification>\n';
 xml+='<part-list>\n<score-part id="P1"><part-name>Chord symbols</part-name></score-part>\n';
 cue.tracks.forEach((t,i)=>{xml+='<score-part id="'+ids[i]+'"><part-name>'+esc(t.name)+'</part-name><part-abbreviation>'+esc((DISPLAY[t.inst]||t.inst).slice(0,6))+'</part-abbreviation></score-part>\n'});
 xml+='</part-list>\n';
 xml+=chordPart('P1',cue,compiled);
 cue.tracks.forEach((t,i)=>{xml+=partXml(ids[i],cue,compiled,t,i)});
 return xml+'</score-partwise>\n';
}

// ---------------------------------------------------------------------------------- cue sheet
function cueSheet(){
 const rows=[],details=[];
 const mmss=s=>Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
 for(const cue of Object.values(S.SC_CUES)){
  const c=S.scCompile(cue),bpb=c.bpb,seconds=cue.bars*bpb*60/cue.bpm;
  const insts=[...new Set(cue.tracks.map(t=>DISPLAY[t.inst]||t.inst))].join(', ');
  rows.push('| '+cue.name+' | `'+cue.id+'` | '+cue.bpm+' | '+cue.meter.join('/')+(cue.swing?' (swing)':'')+' | '+cue.key+' | '+cue.bars+' | '+mmss(seconds)+' | '+(cue.stinger?'stinger':cue.loop===false?'plays once':cue.combat?'loops while in a fight (combat only)':'plays '+cue.plays+'×, then rests')+' |');
  details.push('### '+cue.name+' (`'+cue.id+'`)\n\n'+cue.usage+'\n\n- **Form:** '+cue.form+'\n- **Orchestration:** '+insts+'\n- **Harmony:** `'+cue.harmony.replace(/\|/g,' | ')+'`\n'+
   '- **Layers (by danger):** '+(cue.tracks.some(t=>t.min)?cue.tracks.filter(t=>t.min).map(t=>t.name+' ≥ '+t.min).join('; '):'none, always the full texture')+'\n- **Notes:** '+c.events.length+'\n');
 }
 return '# Beluga’s Longing: original score, cue sheet\n\nComposed as notation data in `dist/src/score.js`; performed in the game by synthesised instruments (`dist/src/music.js`). Regenerate this folder with `node tools/export-score.cjs`.\n\n'+
 '**Concept.** Sola’s longing is a rising figure, D E F A, answered by a falling A G E. It appears in every cue (sung in the Title, quoted on piano in Lowmarket, turned around in the Open Sea, a distant echo in the Deep, a hymn in the Lost Choir, bent into C Phrygian on low brass in the volcanic waters, snarled by brass in combat, and resolved in D major in the finale). Mote, her companion, is a small bell call: A D E A.\n\n'+
 '| Cue | id | ♩ | Meter | Key | Bars | Length (one pass) | Behaviour |\n|---|---|---|---|---|---|---|---|\n'+rows.join('\n')+'\n\n## How the game uses them\n\n'+
 '- **Reserved by function.** Exploration cues (Title, Lowmarket, Open Sea, The Deep, Abyss, Ledger, Ashfall, The Lost Choir, Songs Return) are only ever chosen when nothing is hunting the player; combat cues (Hunted, Caldera, Harpoons, Leviathan) are only ever chosen in a fight. The pools in `SC_POOLS` and the roles in `SC_CUES[id].role` enforce it, and `tests/score.cjs` / `tests/music.cjs` check it.\n\n'+
 '### Where each cue plays\n\n| Situation or place | Mood | Cue |\n|---|---|---|\n'+
 '| Main menu, title screen, pause-to-menu | menu | **Title** (the main, happy theme) |\n'+
 '| At or near the surface (less than 4 units deep; stays until 14 units deep), airborne, around islands and the harbour | surface | **Title** |\n'+
 '| First time in a kelp forest or turtle reef, freeing Mote, answering a pod: a brief eight-bar statement, once per 240 s, never in danger | happy | **Title**, then back to the area cue |\n'+
 '| Lowmarket, Pump Exchange, Habitation Block; briefings, refuge and other conversations; rescue escorts | calm | **Lowmarket** |\n'+
 '| Cable Yard, Freight Transit | deep | **The Deep** |\n'+
 '| Directorate Vault | vault | **Ledger** |\n'+
 '| Volcanic waters north of the Vault (z > 500, basalt, the vent field, near a caldera) | volcano | **Ashfall** |\n'+
 '| Sunlit shallows by day (reef, kelp and open water above y 60, until it drops below 50) | shallows | **Open Sea** |\n'+
 '| Open and mid water, night, hunting grounds, shark waters | deep | **The Deep** |\n'+
 '| Trench, tunnels and caves, the black water below y 22 (until it rises above 32) | abyss | **Abyss** |\n'+
 '| Wreck field; low health (below 30 %, until it recovers to 55 %) | wreck | **The Lost Choir** |\n'+
 '| Lost Choir expedition | choir | **The Lost Choir** |\n'+
 '| Victory | win | **Songs Return** |\n'+
 '| Fight (general / any district) | combat | **Hunted** |\n'+
 '| Fight in the volcanic waters, or a caldera about to erupt nearby | volcanoCombat | **Caldera** |\n'+
 '| Whaling ship within 120 units (crossfades over the exploration music; out in 2.5 s, back in 3.5 s once the ship is sunk or beyond 200 units) | whaling | **Harpoons** |\n'+
 '| Boss | boss | **Leviathan** |\n\n'+
 '### Switching rules\n\n'+
 '- Moods change on bar lines with a crossfade, but an exploration cue is never replaced within **30 s** of its start, and the surface, sunlit-shallows, deep and low-health moods use **hysteresis bands** (see the table), so the music does not flip-flop at a boundary.\n'+
 '- A fight starts when danger rises above 0.4 and ends only after danger has stayed under 0.15 for **3.5 s**; the combat cue then breathes out on the next bar and the score rests **6–12 s**. Danger layers (extra tracks) join as it rises.\n'+
 '- Exploration cues play, then **rest in silence for 26–70 seconds** so the score never nags; combat cues loop until the fight ends. The menu and the surface bring the main theme back at once.\n'+
 '- The happy statement plays the first eight bars of Title, then hands over to the area\u2019s own cue about six seconds before the bar-8 line.\n'+
 '- **Stingers:** Discovery (a relic or record), Level Up, and Returned (Sola is overcome) duck the music underneath.\n\n## Cues\n\n'+details.join('\n')+
 '\n## Files\n\n- `midi/*.mid`: Standard MIDI Files, one track per instrument, tempo, meter, key and chord symbols included. Swing (Lowmarket) is a playback feel, written straight.\n- `musicxml/*.musicxml`: full scores with chord symbols, openable in MuseScore, Dorico, Sibelius or Finale.\n- `audio/*.wav`: renders of each cue from the game’s own synthesiser.\n';
}

for(const cue of Object.values(S.SC_CUES)){
 const compiled=S.scCompile(cue);
 fs.writeFileSync(path.join(outDir,'midi',cue.id+'.mid'),midiFile(cue,compiled));
 fs.writeFileSync(path.join(outDir,'musicxml',cue.id+'.musicxml'),musicXml(cue,compiled));
}
fs.writeFileSync(path.join(outDir,'CUE_SHEET.md'),cueSheet());
console.log('Exported '+Object.keys(S.SC_CUES).length+' cues to '+outDir);
