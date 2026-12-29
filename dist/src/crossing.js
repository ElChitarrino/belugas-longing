'use strict';
// An optional archive alongside the main campaign. Only finished steps go
// into the existing history set. A timed attempt never survives a reload.
const crossingNames=[
 ['Borrowed minutes','Geliehene Minuten'],['The air lift','Der Luftschacht'],
 ['Sleep ward','Schlafsaal'],['Two ends of a wire','Zwei Kabelenden'],
 ['Priority cargo','Eilfracht'],['An open frequency','Offene Frequenz']
];
const crossingStory=[
 ['The west clock chimed seven minutes late. Under the bell, a second sound: a calf knocking against the hull.','Die Westuhr schlug sieben Minuten zu spät. Unter der Glocke klopfte ein Kalb gegen den Rumpf.'],
 ['A mechanic fed air into an unlisted freight tank. The meter recorded eleven breaths, then twelve.','Ein Mechaniker leitete Luft in einen ungemeldeten Tank. Der Zähler registrierte elf Atemzüge. Dann zwölf.'],
 ['The nursery log lists eleven tags. The last line has no number. It says: “Small white one. Scarf too big.”','Elf Marken stehen im Kinderbuch. Die letzte Zeile hat keine Nummer: „Kleines weißes Kalb. Schal zu groß.“'],
 ['Mote closes the broken circuit. A voice on the line tells the pilot to leave the lamps on until the white calf is clear.','Mote schließt den Stromkreis. Eine Stimme bittet, die Lampen anzulassen, bis das weiße Kalb in Sicherheit ist.'],
 ['The freight slip is signed in two different hands. Sola knows both names. Her parents stayed behind to lower the tank.','Zwei Unterschriften auf dem Frachtschein. Sola kennt beide Namen. Ihre Eltern blieben, um den Tank abzulassen.'],
 ['A recording plays above the waves. “Sola, they count the tags, never the voices. Sing back.” Across the water, eleven voices answer.','Über den Wellen erklingt eine Aufnahme. „Sola, sie zählen Marken, nie Stimmen. Sing zurück.“ Elf Stimmen antworten.']
];
const crossingSteps=[
 [[2,5,9,'ping'],[-28,24,46,'listen'],[36,51,14,'mote']],
 [[-7,1.8,128,'vent'],[-7,12,128,'ascend'],[-70,56,144,'ping']],
 [[69,29,235,'listen'],[16,77,164,'listen'],[-78,32,240,'listen']],
 [[-4,9,270,'mote'],[4,9,270,'link'],[78,73,336,'ping']],
 [[0,9,346,'start'],[-5,12,353,'race'],[5,8,363,'race'],[-4,13,374,'race'],[0,9,388,'race']],
 [[-78,20,434,'ping'],[41,57,501,'mote'],[118,99.1,432,'surface']]
].map(list=>list.map(([x,y,z,kind])=>({x,y,z,kind})));
const crossingCue={
 ping:['Sound sonar inside the ring · P','Im Ring Echo senden · P'],
 listen:['Stay still and listen','Stillhalten und lauschen'],
 mote:['Wait for Mote at the lamp','Bei der Lampe auf Mote warten'],
 vent:['Wait inside the vent for lift','Im Schacht auf Auftrieb warten'],
 ascend:['Rise through the lift · Space','Im Schacht aufsteigen · Leertaste'],
 link:['Ping while Mote holds the far coil','Echo senden, während Mote die Spule hält'],
 start:['Enter to start the courier run','Durchschwimmen zum Start'],
 race:['Reach the next hoop','Zum nächsten Ring'],
 surface:['Surface and sing · P','Auftauchen und singen · P']
};
let voyageLog,crossingRun;
function newRun(){return {id:-1,elapsed:0,stage:0,hold:0,until:0}}
function resetLog(data){
 crossingRun=newRun();
 voyageLog=crossingSteps.map((_,i)=>{
  const row={seconds:0,travel:0,gap:0,longest:0,events:0,losses:0,repairs:0,upgrades:0,voices:0};
  for(const key of Object.keys(row)){
   const value=data?.[i]?.[key];
   if(Number.isFinite(value)&&value>=0)row[key]=Math.min(1e8,value);
  }
  return row;
 });
}
function noteVoyage(type){
 if(choir||!voyageLog)return;
 const row=voyageLog[chapter+1];
 if(type==='losses'){row.losses++;return}
 if(type)row[type]++;
 row.events++;row.gap=0;
}
function crossingKey(i,j){return 'crossing/'+i+'/'+j}
function crossingDone(i){return oceanHistory.has(crossingKey(i,crossingSteps[i].length-1))}
function crossingId(value){
 const i=typeof value==='string'&&/^crossing\/[0-5]$/.test(value)?Number(value.slice(-1)):-1;
 return i>=0&&i<=unlockedSector()+1&&!crossingDone(i)?i:-1;
}
function crossingStage(i){
 if(i===4)return crossingRun.id===4?crossingRun.stage:0;
 return crossingSteps[i].findIndex((_,j)=>!oceanHistory.has(crossingKey(i,j)));
}
function crossingGoal(){
 if(choir||echoFix||harbourRace)return null;
 const i=crossingId(route);if(i<0)return null;
 const j=crossingStage(i),node=crossingSteps[i][j];
 if(!node)return null;
 let label=mt(...crossingCue[node.kind]);
 if(node.kind==='race')label+=' · '+Math.max(0,Math.ceil(24-crossingRun.elapsed))+' s';
 if(node.kind==='listen'&&near(node,2.4))label+=' · '+Math.min(100,Math.floor(crossingRun.hold*40))+'%';
 return {...node,i,j,label:(j+1)+'/'+crossingSteps[i].length+' · '+label};
}
function lampOrder(){
 const n=crossingGoal();
 if(!n)return seaLogLamp();
 if(n.kind==='link'&&near(n,12))return crossingSteps[3][0];
 if(n.kind==='mote'&&near(n,7))return n;
 return null;
}
function finishSignal(n){
 if(!n||crossingId(route)!==n.i||crossingStage(n.i)!==n.j)return;
 const last=n.j===crossingSteps[n.i].length-1;
 if(n.i!==4||last)oceanHistory.add(crossingKey(n.i,n.j));
 else crossingRun.stage++;
 crossingRun.hold=0;noteVoyage();
 tone(392*2**(n.j/6),659,.42,.07);
 if(last){
  route='';crossingRun=newRun();pearls+=6;gainXP(16);
  const all=crossingSteps.every((_,i)=>crossingDone(i));
  if(all){inventory.air+=2;inventory.salve+=2}
  const name=mt(...crossingNames[n.i]);
  announce(name+' · '+mt(...crossingStory[n.i])+'  +6 '+mt('pearls','Perlen')+(all?mt(' · +2 Air Pearls and 2 Salves',' · +2 Luftperlen und 2 Salben'):''),11);
  mote.flash=2.2;mote.receipt=name;
 }else announce(mt(...crossingCue[crossingSteps[n.i][n.j+1].kind]),3);
 updateHud();saveCampaign();
}
function crossingPing(){
 revealSeaLogs();
 if(typeof scanShoals==='function')scanShoals();
 const n=crossingGoal();
 if(!n||!near(n,3.2))return;
 if(n.kind==='link'&&moteDist(buddy,crossingSteps[3][0])>1.5){
  announce(mt('Wait for Mote to reach the other coil','Warte auf Mote an der anderen Spule'),2);return;
 }
 if(n.kind==='ping'||n.kind==='link'||n.kind==='surface'&&p.y>98.6)finishSignal(n);
}
function advanceVoyage(dt){
 if(choir)return;
 tickSeaLogs(dt);
 if(typeof tickGiants==='function')tickGiants(dt);
 if(typeof tickTunnels==='function')tickTunnels(dt);if(typeof tickHazards==='function')tickHazards(dt);
 if(typeof tickVessels==='function')tickVessels(dt);
 const row=voyageLog[chapter+1];
 row.seconds+=dt;
 if(swimSpeed>1){row.travel+=dt;row.gap+=dt;row.longest=Math.max(row.longest,row.gap)}
 const n=crossingGoal();
 if(!n){if(crossingRun.id!==-1)crossingRun=newRun();return}
 if(crossingRun.id!==n.i){crossingRun=newRun();crossingRun.id=n.i}
 if(n.kind==='race'&&(crossingRun.elapsed+=dt)>24){
  crossingRun=newRun();announce(mt('Cargo slipped free · Retry at the first ring','Fracht verloren · Am ersten Ring neu beginnen'),4);return;
 }
 const inside=near(n,n.kind==='race'?2.9:2.4);
 if(!inside){crossingRun.hold=0;return}
 if(n.kind==='listen'){
  crossingRun.hold=swimSpeed<1&&!attack&&!boost&&!dodge?crossingRun.hold+dt:0;
  if(crossingRun.hold>=2.5)finishSignal(n);
 }else if(n.kind==='vent'){
  if(ventPulse(vents[0])>=.58)finishSignal(n);
 }else if(n.kind==='mote'){
  if(moteDist(buddy,n)<1.12)finishSignal(n);
 }else if(['ascend','race','start'].includes(n.kind))finishSignal(n);
}
function drawCrossing(){
 drawSeaLogs();
 const n=crossingGoal();if(!n)return;
 const color=['#f8cb76','#8affeb','#ffc0bd','#b6c5ff','#ffbf79','#bbfcff'][n.i];
 const t=preferences.motion?0:time;
 const hoop=(q,live)=>{
  if(!attends(q.x,q.y,q.z,3,68))return;
  const r=q.kind==='race'?2.9:2.4;
  const point=(a,d)=>[q.x+Math.cos(a)*d*yawCos,q.y+Math.sin(a)*d,q.z-Math.cos(a)*d*yawSin];
  for(let i=0;i<32;i++){
   const a=i/32*TAU,b=a+.17,active=n.kind==='listen'?i<crossingRun.hold*12.8:i%8===0;
   polygon([point(a,r),point(b,r),point(b,r+(active?.24:.085)),point(a,r+(active?.24:.085))],live?active?'#ffedb5':color:'#92cfdf7c',null,null,surface.light);
  }
  if(live&&q.kind!=='race'){
   const y=q.y+.17*Math.sin(t*1.6);
   mesh(q.x,y,q.z,.155,.29,.155,[color,'#217377'],t*.23,10,surface.light);
   for(const s of [-1,1])branch([q.x+s*.3,y-.23,q.z],[q.x,y+.43,q.z],.037,.018,'#bf9057',6);
  }
 };
 hoop(n,true);
 if(n.i===4&&crossingSteps[4][n.j+1])hoop(crossingSteps[4][n.j+1],false);
 if(n.kind==='link'){
  const other=crossingSteps[3][0];hoop(other,false);
  if(moteDist(other,buddy)<1.5)branch([other.x,other.y,other.z],[n.x,n.y,n.z],.025,.025,color,5,surface.light);
 }
}
function crossingJournal(container,makeRoute){
 const count=crossingSteps.filter((_,i)=>crossingDone(i)).length;
 const title=document.createElement('h3');
 title.textContent=mt('The Last Crossing','Die letzte Überfahrt')+' · '+count+' / 6';
 container.append(title);
 if(!count){
  const intro=document.createElement('p');
  intro.textContent=mt('The ferry sailed empty, according to the manifest. Why did the bell ring twelve times? Trace its last voyage with Mote.','Laut Liste war die Fähre leer. Warum schlug die Glocke zwölfmal? Folge mit Mote der letzten Überfahrt.');
  container.append(intro);
 }
 for(let i=unlockedSector()+1;i>=0;i--){
  const name=mt(...crossingNames[i]);
  if(!crossingDone(i)){
   const node=crossingSteps[i][crossingStage(i)];
   makeRoute('crossing/'+i,name,(i?localize(chapters[i-1].name):'Lowmarket')+' · '+mt(...crossingCue[node.kind])+' · '+mt('6 pearls + 16 XP','6 Perlen + 16 EP'));
  }else{
   const entry=document.createElement('p');entry.textContent=name+' · '+mt(...crossingStory[i]);container.append(entry);
  }
 }
 seaLogJournal(container);
 const log=document.createElement('details');log.className='logbook';
 const fmt=v=>Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0');
 log.innerHTML='<summary>'+mt('Dive log','Tauchlogbuch')+' · '+fmt(voyageLog.reduce((s,r)=>s+r.seconds,0))+'</summary><table><thead><tr>'+
 (preferences.language==='de'?['Sektor','Zeit','Unterwegs','Lücke','Niederlagen']:['Sector','Time','Moving','Gap','Deaths']).map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
 voyageLog.map((row,i)=>'<tr><td>'+(i?localize(chapters[i-1].name):'Lowmarket')+'</td><td>'+fmt(row.seconds)+'</td><td>'+fmt(row.travel)+'</td><td>'+fmt(row.longest)+'</td><td>'+row.losses+'</td></tr>').join('')+
 '</tbody></table><p>'+mt('Gap: your longest stretch between two events. Counts swimming time only, not menus.','Lücke: deine längste Strecke zwischen zwei Ereignissen. Gezählt wird nur Schwimmzeit, keine Menüs.')+'</p>';
 const totals=document.createElement('p');
 totals.textContent=['voices','repairs','upgrades'].map((key,i)=>mt(...[['Voices','Stimmen'],['Repairs','Reparaturen'],['Upgrades','Verbesserungen']][i])+' · '+voyageLog.reduce((sum,row)=>sum+row[key],0)).join('   /   ');
 log.append(totals);
 container.append(log);
}

// ---- v108 Sea logs: authored discoveries on the long legs between sector sites ----
// Twenty recorded fragments, four per sector, laid along the main route (previous seal ->
// briefing -> repairs -> boss -> seal). Positions come from fixed fractions of those legs,
// not from the seed, so the story order is stable; only the height follows the seabed.
// Progress is stored as 'log/N' strings in oceanHistory, which every save already carries.
// kind: log (E), echo (sonar P reveals a cache, then E), listen (hold still), lamp (Mote waits).
const seaLogData=[
 // [sector, from, to, t, lateral, rise, kind, faction, title en, title de, text en, text de]
 [0,'p','b',.42,12,5,'log',0,'Pump tender’s tally','Pumpenwärters Strichliste','Forty-one valves, three crews, one foreman. The crews were paid in air tickets. The foreman was paid in silence.','Einundvierzig Ventile, drei Mannschaften, ein Vorarbeiter. Die Mannschaften bekamen Lufttickets. Der Vorarbeiter bekam Schweigen.'],
 [0,'b','t0',.5,-11,2,'echo',0,'Spare-seal locker','Dichtungsspind','A locker the crews hid from the stores clerk. Seals in every size, all stamped with a licence number that never existed.','Ein Spind, den die Mannschaften vor dem Lagerverwalter versteckten. Dichtungen in jeder Größe, alle mit einer erfundenen Lizenznummer gestempelt.'],
 [0,'t1','t2',.5,14,0,'listen',2,'Hum in the pipes','Summen in den Rohren','Hold still. Water in the old intake sings in two voices, a low one and a lower one, as if someone were teaching a calf the scale.','Halt still. Das Wasser im alten Einlass singt zweistimmig, tief und noch tiefer, als lehre jemand ein Kalb die Tonleiter.'],
 [0,'t2','z',.55,-13,6,'log',1,'Open Water buoy','Boje der Offenen See','Chalked on the casing: “Do not follow the lit pipes. They lead to the pens. Follow the cold current.”','Auf dem Gehäuse in Kreide: „Folgt nicht den hellen Rohren. Sie führen zu den Pferchen. Folgt der kalten Strömung.“'],
 [1,'p','b',.45,-13,4,'log',2,'A calf’s drawing','Die Zeichnung eines Kalbs','Scratched into a hull plate with a tooth: eleven tags on a rope, and one small white figure holding it.','Mit einem Zahn in eine Rumpfplatte geritzt: elf Marken an einem Seil und eine kleine weiße Gestalt, die es hält.'],
 [1,'b','r',.5,12,-3,'lamp',1,'Waiting lamp','Wartelampe','Someone left a lamp burning for a swimmer who never came. Let Mote sit beside it and it answers with a faint chime.','Jemand ließ eine Lampe für eine Schwimmerin brennen, die nie kam. Lass Mote daneben warten, und sie antwortet mit leisem Klang.'],
 [1,'t0','t1',.5,-14,4,'echo',0,'Dormitory pantry','Schlafsaal-Vorrat','Cans stamped for the residents under the size limit. The inspector’s seal was never broken. Someone kept them safe for later.','Dosen für die Bewohner unter der Größengrenze. Das Siegel des Prüfers blieb ungebrochen. Jemand hielt sie für später auf.'],
 [1,'t2','z',.5,13,3,'log',0,'Inspector’s receipt','Quittung des Prüfers','Received: eleven small residents. Condition: “cooperative.” Signed with a stamp, not a name.','Erhalten: elf kleine Bewohner. Zustand: „kooperativ“. Unterschrieben mit einem Stempel, nicht mit einem Namen.'],
 [2,'p','b',.5,14,5,'log',1,'Cable crew shanty','Seemannslied der Kabelcrew','Four lines scratched on a spool: pull it through, pull it clean, nobody owns the green line, nobody owns the sea.','Vier Zeilen auf einer Spule: Zieh es durch, zieh es rein, die grüne Leitung gehört keinem, das Meer gehört keinem.'],
 [2,'b','t0',.5,-12,-2,'listen',2,'Cold current choir','Chor der kalten Strömung','Hold still where the trench breathes. The Broken Choir once sang here, and the rock remembers the interval.','Halt still, wo der Graben atmet. Der Zerbrochene Chor sang hier einst, und der Fels erinnert sich an das Intervall.'],
 [2,'t1','t2',.45,13,3,'echo',1,'Switchboard cache','Schaltschrank-Versteck','A sealed case of relay fuses wrapped in kelp. A note: “For whoever finishes what we started.”','Ein versiegelter Kasten Relaissicherungen, in Seetang gewickelt. Notiz: „Für den, der vollendet, was wir begannen.“'],
 [2,'t2','z',.5,-14,5,'log',0,'Union ledger page','Seite des Union-Hauptbuchs','Dues unpaid for nine years. Reason noted: “Members relocated without notice.” Relocated is underlined twice.','Beiträge seit neun Jahren offen. Grund: „Mitglieder ohne Nachricht umgesiedelt.“ „Umgesiedelt“ ist doppelt unterstrichen.'],
 [3,'p','b',.45,-14,4,'log',2,'Pilot’s last reel','Letzte Spule des Piloten','A voice, very calm: “Lamps on until the white calf is clear. Tell her the tank was never heavy.”','Eine sehr ruhige Stimme: „Lampen an, bis das weiße Kalb in Sicherheit ist. Sag ihr, der Tank war nie schwer.“'],
 [3,'b','r',.5,13,-4,'echo',1,'Smuggler’s niche','Schmugglernische','A hollowed rock with a sunstone chip and a folded chart. The chart shows only the places the Directorate never looked.','Ein ausgehöhlter Fels mit Sonnenstein-Splitter und gefalteter Karte. Sie zeigt nur Orte, die das Direktorium nie ansah.'],
 [3,'t0','t1',.5,-13,2,'lamp',2,'Choir relay lamp','Chor-Relaislampe','A lamp tuned to the old Choir note. Mote waits beside it, and the water answers a half step lower than it should.','Eine auf den alten Chorton gestimmte Lampe. Mote wartet daneben, und das Wasser antwortet einen Halbton zu tief.'],
 [3,'t2','z',.5,12,4,'log',0,'Freight clerk’s margin','Randnotiz des Frachtschreibers','Beside the manifest, in pencil: “Cargo class live. I am not signing this again. Tell her I tried.”','Neben dem Frachtschein, mit Bleistift: „Frachtklasse lebendig. Ich unterschreibe das nicht noch einmal. Sag ihr, ich habe es versucht.“'],
 [4,'p','b',.45,13,5,'log',1,'Open Water signal','Signal der Offenen See','A repeating click, three short, one long. Every pod in the district knows it. It means: the way is open.','Ein wiederholtes Klicken, dreimal kurz, einmal lang. Jede Gruppe im Revier kennt es. Es heißt: Der Weg ist frei.'],
 [4,'b','t0',.5,-12,3,'listen',2,'Mourning quiet','Trauernde Stille','Hold still beneath the Vault. The silence has a shape. It is exactly the size of one family.','Halt still unter dem Tresor. Die Stille hat eine Form. Sie hat genau die Größe einer Familie.'],
 [4,'t1','t2',.5,14,5,'echo',0,'Ledger copy','Abschrift des Hauptbuchs','A second copy of the ledger, sealed in a bell jar. Its margins list names. The last name is circled: Sola’s mother.','Eine zweite Abschrift des Hauptbuchs im Glassturz. Am Rand stehen Namen. Der letzte ist eingekreist: Solas Mutter.'],
 [4,'t2','z',.5,-13,4,'log',2,'Eleven voices','Elf Stimmen','A recording, very faint: eleven calls, then a twelfth that waits for her. It is her own, from years ago.','Eine sehr leise Aufnahme: elf Rufe, dann ein zwölfter, der auf sie wartet. Es ist ihr eigener, von vor Jahren.']
];
const seaLogKinds={log:['Recorder','Rekorder'],echo:['Hidden cache','Verstecktes Depot'],listen:['Listening post','Lauschposten'],lamp:['Waiting lamp','Wartelampe']};
const seaLogColor={log:'#f8cb76',echo:'#86faff',listen:'#b6c5ff',lamp:'#ffc0bd'};
let seaLogCache={seed:null,list:null},seaLogHold=0,seaLogRevealed=new Set();
function seaLogAnchor(i,key){
 const c=chapters[i];
 return key==='p'?(i?chapters[i-1].seal:exit):key==='b'?c.briefing:key==='r'?c.rescue:key==='s'?c.seal:key==='z'?{x:0,y:3.55,z:c.bossZ}:c.tasks[Number(key[1])];
}
function seaLogClear(x,y,z){
 const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
 for(let a=cx-1;a<=cx+1;a++)for(let b=cz-1;b<=cz+1;b++)for(const r of oceanChunk(a,b).rocks){
  const u=(x-r.x)/(r.rx+1.4),v=(y-r.y)/(r.ry*1.6+1.4),w=(z-r.z)/(r.rz+1.4);
  if(u*u+v*v+w*w<1)return false;
 }
 return !cityLotAt(x,z,2.5);
}
function seaLogs(){
 if(seaLogCache.seed===worldSeed)return seaLogCache.list;
 const list=seaLogData.map(([sector,from,to,t,lateral,rise,kind,faction,en,de,textEn,textDe],index)=>{
  const a=seaLogAnchor(sector,from),b=seaLogAnchor(sector,to),dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
  // Islands and rock rise from some seeds' seabed here: slide sideways, then along the leg, to open water.
  let x=0,z=0,y=0;
  for(const [k,shift] of [[1,0],[-1,0],[1.7,0],[-1.7,0],[.5,0],[-.5,0],[2.4,0],[-2.4,0],[1,.08],[-1,.08],[1,-.08],[-1,-.08],[1.7,.12],[-1.7,-.12],[3,0],[-3,0]]){
   const u=Math.min(.9,Math.max(.1,t+shift));
   x=a.x+dx*u-dz/len*lateral*k;z=a.z+dz*u+dx/len*lateral*k;
   y=Math.min(seaLevel-9,Math.max(a.y+(b.y-a.y)*u+rise,bottomAt(x,z)+2.6));
   for(let r=0;r<6&&!seaLogClear(x,y,z);r++)y=Math.min(seaLevel-9,y+3.5);
   if(bottomAt(x,z)<seaLevel-16&&seaLogClear(x,y,z))break;
  }
  return {id:'log/'+index,index,sector,kind,faction,x,y,z,titleEn:en,titleDe:de,textEn,textDe,get title(){return mt(this.titleEn,this.titleDe)},get text(){return mt(this.textEn,this.textDe)}};
 });
 seaLogCache={seed:worldSeed,list};return list;
}
function seaLogSites(sector){return seaLogs().filter(s=>s.sector===sector)}
function seaLogDone(s){return oceanHistory.has(s.id)}
function seaLogCount(){return seaLogs().filter(seaLogDone).length}
function seaLogOpen(sector){return sector<=unlockedSector()+1}
function seaLogNear(){
 if(choir||chapter<-1)return null;
 for(const s of seaLogs()){
  if(seaLogDone(s)||(s.kind!=='log'&&s.kind!=='echo')||!near(s,2.5))continue;
  if(s.kind==='echo'&&!seaLogRevealed.has(s.id))continue;
  return s;
 }
 return null;
}
function collectSeaLog(s){
 if(!s||seaLogDone(s)||choir)return;
 oceanHistory.add(s.id);seaLogRevealed.delete(s.id);
 if(echoFix?.name===s.title)echoFix=null;
 const done=seaLogCount(),all=done===seaLogData.length;
 const xp=8+s.sector*2+(s.kind==='log'?0:4),notes=[];
 addOre(0,s.kind==='echo'?2:1);notes.push('+'+(s.kind==='echo'?2:1)+' '+mt('brass','Messing'));
 if(s.kind==='echo'){addOre(1);notes.push('+1 '+mt('opal','Opal'))}
 if(s.kind==='lamp'||s.kind==='listen'){pearls+=2;notes.push('+2 '+mt('pearls','Perlen'))}
 addRep(s.faction,1);
 if(s.kind==='lamp'&&!(done%2)){inventory.air++;notes.push('+1 '+mt('Air Pearl','Luftperle'))}
 if(all){addOre(2,2);gainXP(60);notes.push(mt('Archive complete · +2 sunstone · +60 XP','Archiv vollständig · +2 Sonnenstein · +60 EP'))}
 gainXP(xp);noteVoyage('voices');
 sparks(s.x,s.y,s.z,seaLogColor[s.kind],18);tone(430+done*8,980,.4,.07);
 mote.flash=1.2;mote.receipt=s.title;
 announce(s.title+' · '+s.text+' · '+done+' / '+seaLogData.length+' · '+notes.join(' · ')+' · +'+xp+' '+mt('XP','EP'),10);
 if(typeof musicStinger==='function')musicStinger('discovery');
 updateHud();saveCampaign();
}
function seaLogPrompt(){
 if(choir)return '';
 const s=seaLogNear();
 return s?'E · '+(s.kind==='echo'?mt('Open hidden cache','Depot öffnen'):mt('Play recording','Aufnahme abspielen'))+' · '+s.title:surfacePrompt()||(typeof musselPrompt==='function'?musselPrompt():'')||(typeof tnPrompt==='function'?tnPrompt():'');
}
function revealSeaLogs(){
 // Called from every sonar ping: hidden caches within 20 units answer.
 let found=0;
 for(const s of seaLogs())if(s.kind==='echo'&&!seaLogDone(s)&&!seaLogRevealed.has(s.id)&&near(s,20)){seaLogRevealed.add(s.id);found++}
 if(found)announce(mt('Echo returns · Something metallic lies close by','Echo kehrt zurück · Etwas Metallisches liegt ganz nah'),4);
}
function tickSeaLogs(dt){
 if(choir||chapter<-1)return;
 tickSurface(dt);
 let hold=false;
 for(const s of seaLogs()){
  if(seaLogDone(s)||!near(s,2.4))continue;
  if(s.kind==='listen'){
   hold=true;
   if(swimSpeed<1&&!attack&&!boost&&!dodge){seaLogHold+=dt;if(seaLogHold>=2.5){seaLogHold=0;collectSeaLog(s)}}else seaLogHold=0;
  }else if(s.kind==='lamp'&&moteDist(buddy,s)<1.2)collectSeaLog(s);
 }
 if(!hold)seaLogHold=0;
}
function seaLogLamp(){
 // Mote walks to a waiting lamp when Sola is close, as for the archive lamps.
 if(choir)return null;
 for(const s of seaLogs())if(s.kind==='lamp'&&!seaLogDone(s)&&near(s,7))return s;
 return null;
}
function drawSeaLogs(){
 if(choir)return;
 const t=preferences.motion?0:time;
 for(const s of seaLogs()){
  if(seaLogDone(s)||(s.kind==='echo'&&!seaLogRevealed.has(s.id))||!attends(s.x,s.y,s.z,3,72))continue;
  const color=seaLogColor[s.kind],y=s.y+.14*Math.sin(t*1.7+s.index);
  drawPressureRing(s.x,s.y,s.z,s.kind==='listen'?2.4:1.3,false,color+(s.kind==='listen'?Math.min(255,90+Math.floor(seaLogHold*60)).toString(16):'a8'));
  mesh(s.x,y,s.z,.13,.26,.13,[color,'#217377'],t*.23,10,surface.light);
  mesh(s.x,y+.38,s.z,.05,.05,.05,['#ffffff'],t,5,surface.light);
 }
}
function seaLogJournal(container){
 const title=document.createElement('h3'),done=seaLogCount();
 title.textContent=mt('Sea logs','Seelogs')+' · '+done+' / '+seaLogData.length;
 container.append(title);
 const open=seaLogs().filter(s=>!seaLogDone(s)&&seaLogOpen(s.sector));
 const blurb=document.createElement('p');
 blurb.textContent=done?mt('Recorders, listening posts and caches left along the sector routes. Echo caches only answer a sonar ping from close by.','Rekorder, Lauschposten und Depots entlang der Sektorrouten. Echo-Depots antworten nur auf ein Sonar aus der Nähe.'):mt('Between the repair sites, survivors left recordings in buoys and caches. Track one from here, then swim to the ring.','Zwischen den Reparaturorten ließen Überlebende Aufnahmen in Bojen und Depots zurück. Verfolge eine von hier und schwimm zum Ring.');
 container.append(blurb);
 const trackable=open.filter(s=>s.kind!=='echo').sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)-Math.hypot(b.x-p.x,b.y-p.y,b.z-p.z))[0];
 if(trackable){
  const row=document.createElement('p'),button=document.createElement('button');
  const meters=Math.round(moteDist(trackable,p)*metersPerUnit);
  button.textContent=mt('Track nearest','Nächstes verfolgen')+' · '+mt(...seaLogKinds[trackable.kind])+' · '+meters+' m '+bearing(trackable.x-p.x,trackable.z-p.z);
  button.onclick=()=>{harbourRace=null;echoFix={x:trackable.x,y:trackable.y,z:trackable.z,name:trackable.title};byId('journal').close();updateObjective();saveCampaign()};
  row.append(button);container.append(row);
 }
 const hidden=open.filter(s=>s.kind==='echo').length;
 if(hidden){const note=document.createElement('p');note.textContent=mt('Hidden caches open in unlocked sectors: ','Offene versteckte Depots: ')+hidden;container.append(note)}
 for(const s of seaLogs().filter(seaLogDone)){
  const entry=document.createElement('p');entry.textContent=s.title+' · '+s.text;container.append(entry);
 }
}
