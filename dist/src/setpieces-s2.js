'use strict';
// Set pieces, sector 2: Habitation Block (chapter index 1). Source: Mara / Civilian Channel. Theme: welded pods,
// size limits, the inspector's stamp, eleven nursery tags that came back on a rope. Contract: docs/campaign/setpieces.md.
// Offsets are [dx,dy,dz] in world units (5 m each) from the resolved site; +z is north.
registerSetpiece({
 id:'hab/welded-pod',sector:1,critical:true,
 title:['The Welded Nursery Pod','Die verschweißte Kinderstubenkapsel'],
 site:{from:'t0',to:'r',t:.45,lateral:-14,radius:30},
 story:{
  brief:['Mara: “They welded the nursery pods shut with the small ones inside and called it protection. The seam is still warm. Open it, and do not let the collection patrol reach the corridor before you.”',
   'Mara: „Sie haben die Kinderstubenkapseln mit den Kleinen darin zugeschweißt und nannten es Schutz. Die Naht ist noch warm. Öffne sie, und lass die Inkassopatrouille nicht vor dir den Gang erreichen.“'],
  outcome:['Eleven small shapes slip out into the corridor lamp, and the lamp does not flicker. Someone is counting out loud, and the number is right.',
   'Elf kleine Gestalten gleiten in das Licht des Gangs, und die Lampe flackert nicht. Jemand zählt laut mit, und die Zahl stimmt.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:4,label:['Listen at the welded seam','Lausche an der verschweißten Naht'],
   intro:['Tapping, always in threes · Hold still and answer it','Klopfen, immer dreimal · Halte still und antworte'],
   text:['The seam gives. The collection patrol is already circling the corridor.','Die Naht gibt nach. Die Inkassopatrouille kreist schon vor dem Gang.']},
  {kind:'wave',at:[0,1,0],radius:14,waves:[{roles:['Blue shark','Reef shark']},{roles:['Hammerhead','Blue shark'],text:['The collectors send the heavy ones','Die Eintreiber schicken die Schweren']}],
   label:['Break the collection patrol','Brich die Inkassopatrouille']},
  {kind:'escort',at:[0,0,2],to:[62,3,-30],members:3,speed:7,
   label:['Lead the small residents to the corridor lamp','Führe die Kleinen zur Gangleuchte'],
   join:['Three small shapes follow your light','Drei kleine Gestalten folgen deinem Licht'],
   pinned:['Clear the water round the small ones','Räume das Wasser um die Kleinen'],
   ambush:[{at:.55,roles:['Goblin shark','Reef shark'],text:['The collectors cut across the corridor','Die Eintreiber schneiden den Gang ab']}]}
 ],
 reward:{xp:100,pearls:8,items:{salve:1,air:1},ore:[[1,1]],rep:[[0,1]]}
});
registerSetpiece({
 id:'hab/tag-rope',sector:1,
 title:['The Rope of Tags','Das Seil mit den Marken'],
 site:{from:'p',to:'t2',t:.5,lateral:20,radius:28},
 story:{
  brief:['A rope hangs from a drifting buoy, strung with nursery tags. The ledger says eleven came back. Someone has to carry them where they can be counted, and read the last one.',
   'An einer treibenden Boje hängt ein Seil voller Kinderstubenmarken. Im Hauptbuch stehen elf Rückkehrer. Jemand muss sie dorthin tragen, wo man sie zählen kann, und die letzte lesen.'],
  outcome:['Eleven tags, eleven names scratched with a tooth. The last one is not a name. It is a direction: up, toward the light.',
   'Elf Marken, elf Namen, mit einem Zahn eingeritzt. Die letzte ist kein Name. Sie ist eine Richtung: nach oben, zum Licht.']},
 steps:[
  {kind:'salvage',from:[0,0,0],to:[-26,3,18],guards:['Piranha','Piranha','Piranha'],
   label:['Cut the rope of tags from the buoy','Schneide das Seil mit den Marken von der Boje'],prompt:['Take the rope of tags','Das Seil mit den Marken nehmen'],
   deliver:['Carry the tags to the memorial lamp','Trage die Marken zur Gedenklaterne'],
   alert:['A school scatters from the rope · It was bait','Ein Schwarm stiebt vom Seil auf · Es war Köder'],
   text:['The tags hang quietly on the lamp. One of them is warm, as if just taken off a neck.','Die Marken hängen still an der Laterne. Eine ist warm, als hätte man sie eben erst abgenommen.']},
  {kind:'tunnel',reach:500,label:['Trace the tags to the culvert','Verfolge die Marken bis zum Durchlass'],prompt:['Read the last tag','Die letzte Marke lesen'],
   skip:['No culvert answers here · The tags will have to be enough','Hier antwortet kein Durchlass · Die Marken müssen genügen'],
   intro:['The last tag was cut from a neck inside the rock · A light suit would show the walls','Die letzte Marke wurde im Fels von einem Hals geschnitten · Ein Lichtanzug würde die Wände zeigen']}
 ],
 reward:{xp:60,pearls:5,items:{salve:1,air:1},rep:[[2,1]]}
});
registerSetpiece({
 id:'hab/inspectors-launch',sector:1,
 title:['The Inspector’s Launch','Das Boot des Prüfers'],
 site:{from:'b',to:'t1',t:.55,lateral:-18,radius:28},
 story:{
  brief:['A sunken launch with the inspector’s stamp on its bow. Its log is still readable, if you can hold the pages together while the water tries to take them.',
   'Ein gesunkenes Boot mit dem Stempel des Prüfers am Bug. Das Logbuch ist noch lesbar, wenn man die Seiten zusammenhält, solange das Wasser sie fortzureißen versucht.'],
  outcome:['Page after page of “cooperative”, each in a different hand and the same stamp. At the bottom someone pressed a fin print into the ink, small and white.',
   'Seite um Seite „kooperativ“, jede in anderer Schrift und mit demselben Stempel. Unten hat jemand eine Flossenspur in die Tinte gedrückt, klein und weiß.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Search the sunken launch','Durchsuche das gesunkene Boot'],prompt:['Open the launch log','Logbuch des Boots öffnen']},
  {kind:'hold',at:[0,0,0],radius:6,seconds:34,label:['Hold the pages together','Halte die Seiten zusammen'],
   pressure:{roles:['Harpoon hunter','Riot diver'],every:12,max:2,first:6,text:['Stamp-bearers close in on the wreck','Stempelträger nähern sich dem Wrack']}},
  {kind:'miniboss',at:[10,1,8],role:'Great white',rank:4,hpMul:1.3,adds:['Reef shark'],name:['The Inspector’s hound','Der Hund des Prüfers'],
   label:['Drive off the inspector’s hound','Vertreibe den Hund des Prüfers'],
   intro:['It still answers to the stamp','Er hört noch immer auf den Stempel']}
 ],
 reward:{xp:70,pearls:6,ore:[[0,2],[1,1]],rep:[[1,1]]}
});
// Required second beat of the sector (critical, registered after the first so every earlier piece keeps its site):
// the measuring gate. Pacing: about +5 minutes typical (tools/pacing.cjs).
registerSetpiece({
 id:'hab/size-gate',sector:1,critical:true,
 title:['The Size Gate','Das Maßtor'],
 site:{from:'t0',to:'z',t:.4,lateral:18,radius:28},
 story:{
  brief:['Mara: “The size gate measures every newcomer against a painted line, and the small ones are always too small. Take the inspector’s rod from his post, break the line, and hold the gate open until they are through.”',
   'Mara: „Das Maßtor misst jeden Neuankömmling an einer aufgemalten Linie, und die Kleinen sind immer zu klein. Nimm dem Prüfer die Messlatte von seinem Posten, brich die Linie und halte das Tor offen, bis sie hindurch sind.“'],
  outcome:['The painted line floats loose from the gate, and the small ones swim through it without being counted. At the far post an inspector keeps measuring the empty water and does not look up.',
   'Die aufgemalte Linie löst sich vom Tor, und die Kleinen schwimmen hindurch, ohne gezählt zu werden. Am Außenposten misst ein Prüfer weiter das leere Wasser und blickt nicht auf.']},
 steps:[
  {kind:'stealth',at:[22,0,-4],goal:[46,2,-22],radius:10,sight:9,watchers:['Riot diver','Harpoon hunter','Salvage diver'],alarm:['Riot diver'],
   label:['Slip through the queue to the measuring post','Schleiche durch die Warteschlange zum Messposten'],
   intro:['Inspectors pace the queue with lamps and rods · Swim slowly, stay low, use the weed','Prüfer gehen mit Lampen und Messlatten die Schlange ab · Schwimm langsam, bleib tief, nutze den Tang'],
   alarmLabel:['Spotted · Fight on or slip away to the post','Entdeckt · Kämpfe oder schleiche zum Posten']},
  {kind:'investigate',at:[46,2,-22],label:['Take the inspector’s rod','Nimm die Messlatte des Prüfers'],prompt:['Take the rod','Messlatte nehmen'],
   text:['The rod is notched with eleven small marks, each scratched out. Somebody starts to ring the alarm.','Die Messlatte trägt elf kleine Kerben, jede durchgestrichen. Jemand schlägt Alarm.']},
  {kind:'run',gates:[[40,2,-18],[30,4,-8],[16,2,0],[0,5,6],[-14,3,2],[-26,2,-8],[-34,4,-20]],limit:40,
   label:['Carry the rod down the size lane before the lamps cycle','Trage die Messlatte die Maßgasse hinab, bevor die Lampen umspringen'],
   intro:['The lamps count down along the lane · Pass the gates before the gate shuts','Die Lampen zählen die Gasse hinab · Passiere die Tore, bevor das Maßtor schließt']},
  {kind:'wave',at:[-34,4,-20],radius:14,
   waves:[{roles:['Riot diver','Harpoon hunter','Salvage diver']},{roles:['Hammerhead','Blue shark'],text:['The gate crew calls in the heavy ones','Die Torwache ruft die Schweren']}],
   label:['Break the gate crew','Brich die Torwache']},
  {kind:'hold',at:[-34,4,-20],radius:7,seconds:30,label:['Hold the gate open for the small ones','Halte das Tor offen für die Kleinen'],
   pressure:{roles:['Harpoon hunter','Riot diver'],every:11,max:2,first:5,text:['Stamp-bearers push toward the gate','Stempelträger drängen zum Tor']}},
  {kind:'miniboss',at:[-30,3,-16],role:'Orca hunter',rank:4,hpMul:1.5,adds:['Salvage diver','Salvage diver'],name:['Tally, the gate orca','Tally, der Torwal'],
   label:['Face the orca that guards the line','Stell dich dem Wal, der die Linie bewacht'],
   intro:['It has counted every body through this gate and kept the tally in its scars','Er hat jeden Körper durch dieses Tor gezählt und die Strichliste in seinen Narben']}
 ],
 reward:{xp:115,pearls:9,items:{salve:1},ore:[[1,1],[0,1]],rep:[[0,1]]}
});
