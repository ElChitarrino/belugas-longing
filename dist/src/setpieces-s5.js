'use strict';
// Set pieces, sector 5: Directorate Vault (chapter index 4, the finale sector). Source: Nera / Open Channel. Theme: the
// auction floor and its lot book, the night recorder of the flood, the holding pens, the lamp gallery of small humming
// lights, and always the slow turning of something very large beneath the floor. These pieces add testimony and detail;
// they never resolve the main plot (Mourning Maw, the ledger broadcast, the Last Crossing keep that).
// Contract: docs/campaign/setpieces.md. Offsets are [dx,dy,dz] in world units (5 m each) from the resolved site; +z is north.
registerSetpiece({
 id:'vault/last-lot',sector:4,critical:true,
 title:['The Last Lot','Das letzte Los'],
 site:{from:'t2',to:'z',t:.55,lateral:18,radius:30},
 story:{
  brief:['Nera: “The auction floor is still lit. Every lot the Directorate ever sold went into a book that never left the room. Find the book, and be gone before the auctioneer calls the last lot.”',
   'Nera: „Der Auktionssaal ist noch hell erleuchtet. Jedes Los, das das Direktorium je verkauft hat, steht in einem Buch, das den Raum nie verließ. Finde das Buch und sei fort, bevor der Auktionator das letzte Los ausruft.“'],
  outcome:['Every line in the lot book carries the stamp “sold”, except the last twelve. Those are struck through in a tidy hand, with one word in the margin: “withdrawn”. Far below the floor, something vast turns over and goes on listening.',
   'Im Losbuch trägt jede Zeile den Stempel „verkauft“, nur die letzten zwölf nicht. Sie sind mit ordentlicher Hand durchgestrichen, am Rand steht ein Wort: „zurückgezogen“. Tief unter dem Boden wälzt sich etwas Riesiges herum und lauscht weiter.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:5,label:['Listen at the auction floor','Lausche am Auktionsboden'],
   intro:['The floor hums in a slow, wet rhythm, like breath through a very large throat · Hold still and count it','Der Boden brummt in einem langsamen, feuchten Takt, wie Atem in einer riesigen Kehle · Halte still und zähle mit'],
   text:['Every eleventh beat is missing. The wardens walk the hall in that gap.','Jeder elfte Schlag fehlt. In dieser Lücke gehen die Wächter durch die Halle.']},
  {kind:'stealth',at:[28,0,-4],goal:[52,3,-16],radius:11,sight:9,watchers:['Salvage diver','Harpoon hunter','Riot diver'],alarm:['Riot diver','Pressure engineer'],rank:1,
   label:['Slip through the hall of bidders to the book room','Schleiche durch die Halle der Bieter zum Buchraum'],
   intro:['Bidders’ lamps hang in rows · Keep to the dark between them','Die Lampen der Bieter hängen in Reihen · Halte dich im Dunkeln dazwischen'],
   alarmLabel:['Spotted · Fight on or slip away to the book room','Entdeckt · Kämpfe oder schleiche zum Buchraum'],
   text:['The book room lies behind the old ballast tunnels.','Der Buchraum liegt hinter den alten Ballasttunneln.']},
  {kind:'tunnel',reach:420,label:['Follow the ballast tunnels to the book room','Folge den Ballasttunneln zum Buchraum'],prompt:['Open the lot book','Das Losbuch öffnen'],
   skip:['No ballast tunnel answers here · The book room is open to the water','Hier antwortet kein Ballasttunnel · Der Buchraum liegt offen im Wasser'],
   intro:['The tunnels are black and the walls remember every bid · A Lumen light suit would show the way','Die Tunnel sind schwarz, und die Wände erinnern sich an jedes Gebot · Ein Lichtanzug würde den Weg zeigen']},
  {kind:'miniboss',at:[12,1,8],role:'Sub commander',rank:4,hpMul:1.4,adds:['Riot diver'],name:['The Auctioneer','Der Auktionator'],
   label:['Silence the auctioneer','Bring den Auktionator zum Schweigen'],
   intro:['Going once, going twice · He rings the bell for you','Zum Ersten, zum Zweiten · Er läutet die Glocke für dich']}
 ],
 reward:{xp:110,pearls:10,items:{salve:1,air:1},ore:[[2,1]],rep:[[0,1]]}
});
registerSetpiece({
 id:'vault/night-recorder',sector:4,
 title:['The Night Recorder','Der Nachtschreiber'],
 site:{from:'p',to:'b',t:.55,lateral:-20,radius:32},
 story:{
  brief:['A pressure recorder still ticks in a drowned booth. On the night of the flood it wrote the evacuation route minute by minute. Wake it, then swim the route it describes, as fast as that night allowed.',
   'Ein Druckschreiber tickt noch in einer gefluteten Kabine. In der Nacht der Flut schrieb er die Fluchtroute Minute für Minute auf. Weck ihn und schwimm die Route, die er beschreibt, so schnell, wie jene Nacht es erlaubte.'],
  outcome:['The tape ends mid-sentence: “Keep to the lamps, small ones in the middle, and whoever stays to close the gate, we will carry your name.” Someone has wound a strand of kelp round the spool, the way you tie a promise.',
   'Das Band endet mitten im Satz: „Haltet euch an die Lampen, die Kleinen in die Mitte, und wer bleibt, um das Tor zu schließen, dessen Namen tragen wir weiter.“ Jemand hat einen Tangfaden um die Spule gewunden, so wie man ein Versprechen bindet.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Wake the flood recorder','Wecke den Flutschreiber'],prompt:['Wake the recorder','Den Schreiber wecken'],
   text:['The tape starts at 02:14 and the first order is already late.','Das Band beginnt um 02:14 Uhr, und der erste Befehl kommt schon zu spät.']},
  {kind:'run',course:{n:6,leg:22,rise:5},label:['Swim the evacuation route as the tape reads it','Schwimm die Fluchtroute, wie das Band sie vorliest'],
   intro:['The tape counts the minutes aloud · Reach every lamp before it is switched off','Das Band zählt die Minuten laut mit · Erreiche jede Lampe, bevor sie erlischt']},
  {kind:'hold',at:[-14,2,10],radius:7,seconds:30,label:['Guard the playback at the last lamp','Schütze die Wiedergabe an der letzten Lampe'],
   pressure:{roles:['Harpoon hunter','Riot diver'],every:12,max:2,first:6,text:['Wardens follow the sound of the old alarm','Wächter folgen dem Klang des alten Alarms']}},
  {kind:'investigate',at:[-14,2,10],hold:6,label:['Listen to the last minute of the tape','Lausche der letzten Minute des Bands'],
   intro:['The recorder stutters, then plays on · Hold still','Der Schreiber stottert und spielt dann weiter · Halte still']}
 ],
 reward:{xp:70,pearls:6,items:{air:1},ore:[[1,1]],rep:[[2,1]]}
});
registerSetpiece({
 id:'vault/holding-pens',sector:4,
 title:['The Holding Pens','Die Verwahrpferche'],
 site:{from:'b',to:'r',t:.5,lateral:22,radius:28},
 story:{
  brief:['Nera: “The auction kept its stock in pens under the gallery. The doors stayed shut, even when the water came. Take the keys from the warden’s desk and lead out whoever can still swim.”',
   'Nera: „Die Versteigerung hielt ihre Ware in Pferchen unter der Galerie. Die Türen blieben zu, selbst als das Wasser kam. Hol die Schlüssel vom Pult des Wärters und führ hinaus, wer noch schwimmen kann.“'],
  outcome:['Three thin shapes leave the pens, slowly, holding one another. Further down the row eight doors have been forced from the inside and scratched with one small mark. Someone got out first, and left the way marked.',
   'Drei dünne Gestalten verlassen die Pferche, langsam, aneinander gestützt. Weiter hinten in der Reihe sind acht Türen von innen aufgedrückt und mit einem kleinen Zeichen geritzt. Jemand kam zuerst hinaus und hat den Weg markiert.']},
 steps:[
  {kind:'stealth',at:[20,0,2],goal:[44,2,-12],radius:10,sight:9,watchers:['Harpoon hunter','Riot diver','Salvage diver'],alarm:['Pressure engineer'],rank:1,
   label:['Slip past the pen wardens to the key desk','Schleiche an den Pferchwächtern vorbei zum Schlüsselpult'],
   intro:['The wardens count the doors in a slow ring · Swim low','Die Wächter zählen die Türen im langsamen Ring · Schwimm tief'],
   alarmLabel:['Spotted · Fight on or slip away to the key desk','Entdeckt · Kämpfe oder schleiche zum Schlüsselpult']},
  {kind:'salvage',from:[44,2,-12],to:[-8,1,6],guards:['Riot diver','Harpoon hunter'],
   label:['Lift the pen keys from the desk','Heb die Pferchschlüssel vom Pult'],prompt:['Take the pen keys','Die Pferchschlüssel nehmen'],
   deliver:['Carry the keys to the pens','Bring die Schlüssel zu den Pferchen'],
   alert:['The desk was wired · Guards drop in on the ring','Das Pult war gesichert · Wächter stürzen auf den Ring zu'],
   text:['Three doors open. The thin shapes inside do not cheer. They only look at the water.','Drei Türen öffnen sich. Die dünnen Gestalten darin jubeln nicht. Sie sehen nur auf das Wasser.']},
  {kind:'escort',at:[-8,1,6],to:[-58,4,30],members:3,speed:6.5,
   label:['Lead the survivors out of the pens','Führe die Überlebenden aus den Pferchen'],
   join:['Three thin shapes follow your light','Drei dünne Gestalten folgen deinem Licht'],
   pinned:['Clear the water round the survivors','Räume das Wasser um die Überlebenden'],
   ambush:[{at:.5,roles:['Tiger shark','Reef shark'],text:['The wardens loose the auction hounds','Die Wächter lassen die Hunde der Versteigerung los']}]},
  {kind:'wave',at:[-58,4,30],radius:13,waves:[{roles:['Riot diver','Riot diver']}],
   label:['Drive off the gate wardens','Vertreibe die Torwächter'],
   intro:['The gate wardens have seen the survivors','Die Torwächter haben die Überlebenden gesehen']}
 ],
 reward:{xp:75,pearls:6,items:{salve:1},ore:[[0,2]],rep:[[1,1],[0,1]]}
});
registerSetpiece({
 id:'vault/lamp-gallery',sector:4,
 title:['The Lamp Gallery','Die Lampengalerie'],
 site:{from:'t0',to:'t1',t:.5,lateral:-16,radius:28},
 story:{
  brief:['Beneath the Vault runs a gallery of cages for small lights, the kind that hum. The Directorate priced them by the lumen. The corridor is black, and something with a lure keeps it that way. A Lumen suit would help.',
   'Unter dem Tresor liegt eine Galerie mit Käfigen für kleine Lichter, die summen. Das Direktorium bepreiste sie nach Lumen. Der Gang ist schwarz, und etwas mit einem Köder hält ihn so. Ein Lichtanzug würde helfen.'],
  outcome:['Every cage is empty and every tag filled in but one. The blank tag hangs where Mote circles it, humming three notes, and he will not say what he remembers.',
   'Jeder Käfig ist leer und jedes Schild beschriftet bis auf eines. Das leere Schild hängt dort, wo Mote es umkreist und drei Noten summt, und er verrät nicht, woran er sich erinnert.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:5,label:['Listen at the gallery mouth','Lausche am Eingang der Galerie'],
   intro:['A faint humming rises from the dark · Hold still','Ein leises Summen steigt aus der Dunkelheit auf · Halte still'],
   text:['The humming stops when something larger moves.','Das Summen verstummt, sobald sich etwas Größeres regt.']},
  {kind:'tunnel',reach:450,label:['Follow the cages into the dark gallery','Folge den Käfigen in die dunkle Galerie'],prompt:['Read the last tag','Das letzte Schild lesen'],
   skip:['No gallery answers here · The cages will have to be remembered','Hier führt keine Galerie hinab · Die Käfige müssen im Gedächtnis bleiben'],
   intro:['The cages hang in rows and every one has been opened · A Lumen light suit shows the walls','Die Käfige hängen in Reihen, und jeder wurde geöffnet · Ein Lichtanzug zeigt die Wände']},
  {kind:'miniboss',at:[10,1,6],role:'Anglerfish',rank:3,hpMul:1.5,adds:['Electric ray'],name:['The Gallery Keeper','Der Galeriewärter'],
   label:['Put out the keeper’s lure','Lösche den Köder des Wärters'],
   intro:['Its lure has hung over the cages since the first lot','Sein Köder hängt seit dem ersten Los über den Käfigen']},
  {kind:'investigate',at:[0,0,0],label:['Take the blank tag','Nimm das leere Schild'],prompt:['Take the blank tag','Das leere Schild nehmen']}
 ],
 reward:{xp:70,pearls:6,items:{salve:1,air:1},ore:[[2,1]],rep:[[2,1]]}
});
// Finale of the sector, two chained required pieces after the lot book: first the drop through the ballast shaft, then the
// turning of the floor (stealth, carrying, an escort, a stand at the lift, a gate fight and a named whale).
registerSetpiece({
 id:'vault/ballast-floor',sector:4,critical:true,requires:{after:'vault/last-lot'},
 title:['The Ballast Floor','Der Ballastboden'],
 site:{from:'t1',to:'z',t:.3,lateral:-22,radius:30},
 story:{
  brief:['Nera: “The lot book lists a floor below the floor, where the Directorate kept what it would not sell. Drop through the ballast shaft, past the pumps, and find out what turns down there. Do not let the water close behind you.”',
   'Nera: „Das Losbuch nennt einen Boden unter dem Boden, wo das Direktorium verwahrte, was es nicht verkaufen wollte. Steig durch den Ballastschacht hinab, an den Pumpen vorbei, und finde heraus, was sich dort unten dreht. Lass das Wasser nicht hinter dir zufallen.“'],
  outcome:['The lower hall is a ring of empty slips round a hole in the floor, wide as a harbour basin. The water above it moves in slow circles. Something very large is holding its breath.',
   'Die untere Halle ist ein Ring leerer Liegeplätze um ein Loch im Boden, so breit wie ein Hafenbecken. Das Wasser darüber kreist langsam. Etwas sehr Großes hält den Atem an.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:6,label:['Listen at the ballast shaft','Lausche am Ballastschacht'],
   intro:['Cold bubbles rise in slow pulses · Hold still and listen','Kalte Blasen steigen in langsamen Stößen auf · Halte still und lausche'],
   text:['The pulses do not come from a pump. They come at the pace of a heartbeat.','Die Stöße stammen von keiner Pumpe. Sie kommen im Takt eines Herzschlags.']},
  {kind:'tunnel',reach:480,label:['Drop through the dark ballast shaft','Steige durch den dunklen Ballastschacht hinab'],prompt:['Open the lower hatch','Die untere Luke öffnen'],
   skip:['No ballast shaft answers here · The lower hall lies open to the water','Hier antwortet kein Ballastschacht · Die untere Halle liegt offen im Wasser'],
   intro:['Black water, old pumps, and the walls hum back at you · A Lumen light suit shows the way','Schwarzes Wasser, alte Pumpen, und die Wände summen zurück · Ein Lichtanzug zeigt den Weg']},
  {kind:'hold',at:[10,2,6],radius:7,seconds:30,label:['Keep the pump lamps lit while the shaft floods','Halte die Pumpenlampen am Leuchten, während der Schacht vollläuft'],
   pressure:{roles:['Electric ray','Riot diver'],every:11,max:2,first:6,text:['The pumps draw rays and wardens up the shaft','Die Pumpen ziehen Rochen und Wächter den Schacht herauf']}},
  {kind:'run',course:{n:6,leg:14,rise:4},label:['Ride the flood out of the shaft before the hatch closes','Reite die Flut aus dem Schacht, bevor die Luke sich schließt'],
   intro:['The shaft floods within a minute · Pass every marker before the hatch closes','Der Schacht läuft innerhalb einer Minute voll · Passiere jede Markierung, bevor die Luke sich schließt']}
 ],
 reward:{xp:100,pearls:8,items:{salve:1,air:1},ore:[[0,2]],rep:[[0,1]]}
});
registerSetpiece({
 id:'vault/the-turning',sector:4,critical:true,requires:{after:'vault/ballast-floor'},
 title:['The Turning','Die Drehung'],
 site:{from:'t1',to:'z',t:.5,lateral:26,radius:28,height:9},
 story:{
  brief:['Nera: “The floor is opening. What the Directorate kept below it has woken, and the last of the stock is still in the lower hall. Cut the winch key loose, bring them to the lift and face whatever turns.”',
   'Nera: „Der Boden öffnet sich. Was das Direktorium darunter verwahrte, ist erwacht, und der Rest der Ware steckt noch in der unteren Halle. Löse den Windenschlüssel, bring sie zum Fahrstuhl und stell dich dem, was sich dreht.“'],
  outcome:['The whale sinks back into the dark, and for a moment the whole floor lies still. In the keeper’s logbook the last entry is a single line: “It was never stock. It was waiting for the water.”',
   'Der Pottwal sinkt zurück ins Dunkel, und für einen Augenblick liegt der ganze Boden still. Im Logbuch des Wärters steht als letzter Eintrag eine einzige Zeile: „Es war nie Ware. Es hat auf das Wasser gewartet.“']},
 steps:[
  {kind:'stealth',at:[24,0,-6],goal:[52,2,-22],radius:11,sight:9,watchers:['Salvage diver','Riot diver','Harpoon hunter'],alarm:['Pressure engineer'],rank:2,
   label:['Slip past the winch crew to the key','Schleiche an der Windenmannschaft vorbei zum Schlüssel'],
   intro:['The winch crew works by lamplight, afraid of the sound below · Keep to the dark','Die Windenmannschaft arbeitet im Lampenlicht, voller Angst vor dem Geräusch darunter · Halte dich im Dunkeln'],
   alarmLabel:['Spotted · Fight on or slip away to the key','Entdeckt · Kämpfe oder schleiche zum Schlüssel']},
  {kind:'salvage',from:[52,2,-22],to:[-4,1,8],guards:['Riot diver','Sub commander'],
   label:['Cut the winch key loose','Löse den Windenschlüssel'],prompt:['Take the winch key','Den Windenschlüssel nehmen'],
   deliver:['Carry the key to the floor gate','Bring den Schlüssel zum Bodentor'],
   alert:['The winch crew will not lose the key · They dive for it','Die Windenmannschaft gibt den Schlüssel nicht her · Sie taucht danach']},
  {kind:'escort',at:[-4,1,8],to:[-52,4,34],members:4,speed:6.5,
   label:['Lead the last of the stock to the lift','Führe den Rest der Ware zum Fahrstuhl'],
   join:['Four thin shapes crawl from the lower pens and follow your light','Vier dünne Gestalten kriechen aus den unteren Pferchen und folgen deinem Licht'],
   pinned:['Clear the water round the survivors','Räume das Wasser um die Überlebenden'],
   ambush:[{at:.35,roles:['Tiger shark','Hammerhead'],text:['The floor shakes loose what lives under it','Der Boden schüttelt ab, was darunter lebt']},
    {at:.75,roles:['Electric ray','Riot diver','Riot diver'],text:['The lift guards have seen your light','Die Wächter des Fahrstuhls haben dein Licht gesehen']}]},
  {kind:'hold',at:[-52,4,34],radius:7,seconds:30,label:['Hold the lift while the floor opens','Halte den Fahrstuhl, während der Boden sich öffnet'],
   pressure:{roles:['Pressure engineer','Sub commander'],every:12,max:2,first:6,text:['The last wardens come for the lift','Die letzten Wächter kommen zum Fahrstuhl']}},
  {kind:'miniboss',at:[-20,0,10],role:'Sperm whale',rank:4,hpMul:1.8,adds:['Humboldt squid','Humboldt squid'],name:['The Undertow','Der Sog'],
   label:['Face what turns under the floor','Stell dich dem, was unter dem Boden kreist'],
   intro:['The basin water begins to circle · It has waited since the first lot','Das Wasser des Beckens beginnt zu kreisen · Es wartet seit dem ersten Los']},
  {kind:'investigate',at:[-20,0,10],label:['Take the keeper’s logbook','Nimm das Logbuch des Wärters'],prompt:['Take the logbook','Das Logbuch nehmen']}
 ],
 reward:{xp:130,pearls:10,items:{salve:2,air:1},ore:[[2,2]],rep:[[0,1],[1,1]]}
});
