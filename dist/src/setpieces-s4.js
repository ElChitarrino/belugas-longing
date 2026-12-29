'use strict';
// Set pieces, sector 4: Freight Transit (chapter index 3). Source: Mara / Freight Control. Theme: cargo class live,
// cages on the departure gantry, the deep highway under the whalers' lanes, the quiet siding where cargo waited for the auction.
// Contract: docs/campaign/setpieces.md. Offsets are [dx,dy,dz] in world units (5 m each) from the resolved site; +z is north.
// Note: the framework has no step kind for whaling ships (they only sail in open sea beyond the district), so the whalers
// are story and the hunters that crew them are enemy roles.
registerSetpiece({
 id:'freight/live-manifest',sector:3,critical:true,
 title:['The Live Manifest','Die lebende Frachtliste'],
 site:{from:'t1',to:'z',t:.45,lateral:-18,radius:30},
 story:{
  brief:['Mara: “The freight desk logs the cages as cargo class live. No names, only weights. Read the list, reach the cages before the gantry hears the departure code, and lead whoever is inside to the refugee sub’s berth.”',
   'Mara: „Der Frachtschalter führt die Käfige als Ladungsklasse lebend. Keine Namen, nur Gewichte. Lies die Liste, erreiche die Käfige, bevor die Verladebrücke den Abfahrtscode hört, und führe die Insassen zum Liegeplatz des Flüchtlings-U-Boots.“'],
  outcome:['The cages open one by one and nobody speaks. A hand lamp passes from fin to fin, and at the berth wall someone crosses out “cargo class live” and slowly writes a column of names.',
   'Die Käfige öffnen sich einer nach dem anderen, und niemand spricht. Eine Handlampe wandert von Flosse zu Flosse, und an der Wand des Liegeplatzes streicht jemand „Ladungsklasse lebend“ durch und schreibt langsam eine Spalte mit Namen.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Read the live manifest at the loading desk','Lies die Frachtliste am Verladepult'],prompt:['Read the manifest','Frachtliste lesen'],
   text:['Forty-one weights, no names. At the foot of the page someone drew a small white fish. The cages stand beyond the gantry patrol.','Einundvierzig Gewichte, keine Namen. Am Fuß der Seite hat jemand einen kleinen weißen Fisch gezeichnet. Die Käfige stehen hinter der Patrouille der Verladebrücke.']},
  {kind:'stealth',at:[14,0,2],goal:[38,2,-14],radius:12,sight:9,watchers:['Riot diver','Harpoon hunter','Pressure engineer'],alarm:['Riot diver'],
   label:['Slip past the gantry patrol to the cage bank','Schleiche an der Patrouille der Verladebrücke vorbei zur Käfigreihe'],
   intro:['Crane crews walk the quay under the lamps · Swim low and keep the cage shadows between you and them','Kranmannschaften gehen unter den Lampen die Kaje ab · Schwimm tief und halte die Käfigschatten zwischen dir und ihnen'],
   alarmLabel:['Spotted · Fight on or slip away to the cages','Entdeckt · Kämpfe oder schleiche zu den Käfigen'],
   text:['The cage bank is quiet. Four shapes press against the bars and stay silent, as they were taught.','Die Käfigreihe ist still. Vier Gestalten drücken sich ans Gitter und schweigen, so wie sie es gelernt haben.']},
  {kind:'escort',at:[38,2,-14],to:[-8,4,-38],members:4,speed:7,
   label:['Lead the cargo to the refugee sub’s berth','Führe die Fracht zum Liegeplatz des Flüchtlings-U-Boots'],
   join:['Four shapes slip from the open cages and follow your light','Vier Gestalten gleiten aus den offenen Käfigen und folgen deinem Licht'],
   pinned:['Clear the water round the cargo','Räume das Wasser um die Fracht'],
   ambush:[{at:.4,roles:['Orca hunter','Reef shark'],text:['The dispatcher sends the quay hunters','Der Disponent schickt die Jäger der Kaje']},
    {at:.78,roles:['Mine layer','Riot diver'],text:['The berth is mined and watched','Der Liegeplatz ist vermint und bewacht']}]},
  {kind:'wave',at:[-8,4,-38],radius:13,waves:[{roles:['Pressure engineer','Riot diver']},{roles:['Sub commander','Salvage diver'],text:['The departure crew shuts the last hatch behind you','Die Abfahrtsmannschaft schließt hinter dir die letzte Luke']}],
   label:['Hold the berth against the departure crew','Halte den Liegeplatz gegen die Abfahrtsmannschaft'],
   intro:['The dispatcher will not let a manifest sail short','Der Disponent lässt keine Frachtliste unvollständig auslaufen']}
 ],
 reward:{xp:100,pearls:9,items:{salve:1,air:1},ore:[[2,1]],rep:[[1,1]]}
});
registerSetpiece({
 id:'freight/deep-highway',sector:3,
 title:['The Deep Highway','Die Tiefenstraße'],
 site:{from:'t0',to:'t2',t:.45,lateral:24,radius:34,height:8},
 story:{
  brief:['Freight clerks never trusted the surface lanes, where the whalers wait. A chalked marker names a second road: the deep highway, a river of cold water that carries a swimmer further than any engine. A courier’s drop lies at its end.',
   'Die Frachtschreiber trauten den Oberflächenrouten nicht, wo die Walfänger lauern. Eine Markierung aus Kreide nennt einen zweiten Weg: die Tiefenstraße, ein Strom aus kaltem Wasser, der einen Schwimmer weiter trägt als jeder Motor. An ihrem Ende liegt das Versteck eines Kuriers.'],
  outcome:['The drop holds an oilskin of hand-copied manifests and a chart of the lanes where the whaling fleet turns. Overhead a hull drags its shadow across the water and finds nobody.',
   'Im Versteck liegt ein Ölzeugbeutel mit handkopierten Frachtlisten und einer Karte der Bahnen, in denen die Walfangflotte wendet. Über dir zieht ein Rumpf seinen Schatten durchs Wasser und findet niemanden.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:5,label:['Listen to the hull overhead','Lausche dem Rumpf über dir'],
   intro:['A whaling hull drags its engine note across the surface · Hold still until it has passed','Der Rumpf eines Walfängers zieht sein Motorbrummen über die Oberfläche · Halte still, bis er vorbeigezogen ist'],
   text:['The engine fades north. The marker points down into cold, fast water.','Das Brummen verklingt im Norden. Die Markierung weist hinunter in kaltes, schnelles Wasser.']},
  {kind:'run',course:{n:6,leg:24,rise:8},label:['Ride the deep highway through the markers','Reite die Tiefenstraße durch die Markierungen'],
   intro:['The highway runs cold and fast · Let it carry you and pass the markers before it slackens','Die Straße fließt kalt und schnell · Lass dich tragen und passiere die Markierungen, bevor sie nachlässt']},
  {kind:'salvage',from:[-18,0,14],to:[20,2,-16],guards:['Harpoon hunter','Harpoon hunter','Salvage diver'],
   label:['Find the courier’s drop','Finde das Versteck des Kuriers'],prompt:['Take the courier’s oilskin','Den Ölzeugbeutel des Kuriers nehmen'],
   deliver:['Carry it clear of the whaling lane','Bring ihn aus der Bahn der Walfänger'],
   alert:['The harpoon crews saw the splash · They dive for the drop','Die Harpunenmannschaften haben das Spritzen gesehen · Sie tauchen nach dem Versteck']},
  {kind:'miniboss',at:[0,2,0],role:'Sperm whale',rank:3,hpMul:1.2,adds:['Orca hunter'],name:['Poller, the lane warden','Poller, der Wächter der Fahrrinne'],
   label:['Face the warden of the lane','Stell dich dem Wächter der Fahrrinne'],
   intro:['Whalers herded it here long ago and it never left','Walfänger trieben ihn vor langer Zeit hierher, und er ist nie gegangen']}
 ],
 reward:{xp:65,pearls:5,items:{current:1},ore:[[0,2]],rep:[[1,1]]}
});
registerSetpiece({
 id:'freight/siding-line',sector:3,
 title:['The Siding Line','Das Abstellgleis'],
 site:{from:'s',to:'t0',t:.18,lateral:20,radius:28},
 story:{
  brief:['Freight ran on two lines: in cages on the gantry, and in a siding under the rock where cargo waited unseen for the auction. The siding lamps still burn. Follow them to the far room and copy what the walls say.',
   'Fracht lief auf zwei Linien: in Käfigen an der Verladebrücke und in einem Abstellgleis unter dem Fels, wo die Ladung unbemerkt auf die Versteigerung wartete. Die Lampen des Gleises brennen noch. Folge ihnen zum hinteren Raum und schreibe ab, was die Wände sagen.'],
  outcome:['The walls are covered in tally strokes, bundles of five, hundreds of them, and every row ends in the same small mark: a scratched wave. Whoever waited here counted the days like a tide.',
   'Die Wände sind voller Strichlisten, Fünferbündel zu Hunderten, und jede Reihe endet in demselben kleinen Zeichen: einer eingeritzten Welle. Wer hier wartete, zählte die Tage wie Gezeiten.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:4,label:['Listen at the siding grate','Lausche am Gitter des Gleises'],
   intro:['A lamp hums behind the grate, always on the same note · Hold still and listen','Hinter dem Gitter summt eine Lampe, immer auf demselben Ton · Halte still und lausche'],
   text:['The hum is a signal. Something down the line has heard you listening.','Das Summen ist ein Signal. Etwas weiter unten an der Linie hat dich lauschen hören.']},
  {kind:'hold',at:[0,0,0],radius:7,seconds:30,label:['Keep the signal lamp lit while the siding wakes','Halte die Signallampe am Leuchten, während das Gleis erwacht'],
   pressure:{roles:['Humboldt squid','Orca hunter'],every:12,max:2,first:6,text:['Heavy shapes surface from the siding mouth','Schwere Gestalten steigen aus dem Mund des Gleises auf']}},
  {kind:'tunnel',reach:500,label:['Follow the siding lamps to the far room','Folge den Lampen des Gleises bis zum hinteren Raum'],prompt:['Copy the wall tallies','Die Strichlisten der Wand abschreiben'],
   skip:['No siding answers here · The lamps lead nowhere on this chart','Hier antwortet kein Abstellgleis · Die Lampen führen auf dieser Karte ins Leere'],
   intro:['The siding runs deep into the rock · A light suit would show the walls','Das Gleis reicht tief in den Fels · Ein Lichtanzug würde die Wände zeigen']}
 ],
 reward:{xp:65,pearls:5,items:{salve:1,air:1},ore:[[1,1]],rep:[[2,1]]}
});
// Second required piece of the sector (chained after the live manifest): the departure gate. Seven steps in four moods:
// carrying, holding, racing the clock, sneaking, a gate fight and a named hunter.
registerSetpiece({
 id:'freight/departure-gate',sector:3,critical:true,requires:{after:'freight/live-manifest'},
 title:['The Departure Gate','Das Abfahrtstor'],
 site:{from:'t2',to:'z',t:.2,lateral:26,radius:32},
 story:{
  brief:['Mara: “The refugee sub cannot leave yet. The departure gate answers to a clock, a fuel line and a lock, and the dispatcher’s crews are already winding the clock forward. Ready the sub, open the gate and hold it until the last hull is clear.”',
   'Mara: „Das Flüchtlings-U-Boot kann noch nicht ablegen. Das Abfahrtstor hört auf eine Uhr, eine Treibstoffleitung und ein Schloss, und die Mannschaften des Disponenten drehen die Uhr schon vor. Mach das U-Boot klar, öffne das Tor und halte es, bis der letzte Rumpf frei ist.“'],
  outcome:['The gate rolls open on a grey lane of water. The sub’s lamps go out one by one as it slips under the quay, and the dispatcher’s clock stops at a minute it was never meant to reach.',
   'Das Tor rollt auf und gibt eine graue Bahn aus Wasser frei. Die Lampen des U-Boots erlöschen eine nach der anderen, als es unter der Kaje abtaucht, und die Uhr des Disponenten bleibt in einer Minute stehen, die sie nie erreichen sollte.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Read the departure board at the gate','Lies die Abfahrtstafel am Tor'],prompt:['Read the board','Tafel lesen'],
   text:['Three lines still burn red: fuel, clock, lock. A name stood beside each line once, and every name is crossed out.','Drei Zeilen stehen noch auf Rot: Treibstoff, Uhr, Schloss. Neben jeder Zeile stand einmal ein Name, und alle Namen sind durchgestrichen.']},
  {kind:'salvage',from:[-22,0,14],to:[16,2,-12],guards:['Harpoon hunter','Pressure engineer'],
   label:['Lift the fuel valve from the depot','Heb das Treibstoffventil aus dem Depot'],prompt:['Take the fuel valve','Das Treibstoffventil nehmen'],
   deliver:['Carry the valve to the sub’s fuel line','Bring das Ventil zur Treibstoffleitung des U-Boots'],
   alert:['The depot crew heard the valve · They drop on the line','Die Depotmannschaft hat das Ventil gehört · Sie stürzt sich auf die Leitung']},
  {kind:'hold',at:[16,2,-12],radius:7,seconds:40,label:['Keep the fuel line pressed while the sub warms up','Halte die Treibstoffleitung unter Druck, während das U-Boot warmläuft'],
   pressure:{roles:['Mine layer','Riot diver'],every:12,max:2,first:6,text:['Quay crews cut across the water to the fuel line','Kajenmannschaften queren das Wasser zur Treibstoffleitung']}},
  {kind:'run',course:{n:7,leg:22,rise:6},label:['Race the gate clock down the express lane','Laufe gegen die Uhr des Tors die Schnellbahn hinab'],
   intro:['The clock strikes in under a minute · Pass every marker before it does','Die Uhr schlägt in weniger als einer Minute · Passiere jede Markierung, bevor sie schlägt']},
  {kind:'stealth',at:[0,0,12],goal:[-22,2,-14],radius:12,sight:9,watchers:['Harpoon hunter','Orca hunter','Harpoon hunter'],alarm:['Orca hunter'],rank:1,
   label:['Slip under the spotter crews to the gate lock','Schleiche unter den Spähtrupps hindurch zum Schloss des Tors'],
   intro:['Whaler spotters sweep the lane with lamps · Keep under the quay shadow','Walfänger-Späher leuchten die Bahn ab · Bleib im Schatten der Kaje'],
   alarmLabel:['Spotted · Fight on or slip away to the lock','Entdeckt · Kämpfe oder schleiche zum Schloss'],
   text:['The lock is a wheel as wide as a hull. It starts to turn, and the gate crews come at once.','Das Schloss ist ein Rad, so breit wie ein Rumpf. Es beginnt sich zu drehen, und die Torwächter kommen sofort.']},
  {kind:'wave',at:[-22,2,-14],radius:14,waves:[{roles:['Pressure engineer','Riot diver']},{roles:['Mine layer','Harpoon hunter','Salvage diver'],text:['The second shift comes down the quay','Die zweite Schicht kommt die Kaje herab']}],
   label:['Hold the opening gate against the crews','Halte das sich öffnende Tor gegen die Mannschaften'],
   intro:['The wheel is turning · Hold the gate until it stops','Das Rad dreht sich · Halte das Tor, bis es stillsteht']},
  {kind:'miniboss',at:[-26,2,-18],role:'Great white',rank:4,hpMul:1.4,adds:['Orca hunter','Orca hunter'],name:['Fathom, the harbour hound','Fathom, der Hafenhund'],
   label:['Stop the harbour hound at the gate','Halte den Hafenhund am Tor auf'],
   intro:['The dispatcher cuts its chain · Whalers fed it here for years','Der Disponent löst die Kette · Walfänger fütterten ihn hier jahrelang']}
 ],
 reward:{xp:120,pearls:10,items:{salve:1,air:1},ore:[[1,2]],rep:[[1,1],[2,1]]}
});
