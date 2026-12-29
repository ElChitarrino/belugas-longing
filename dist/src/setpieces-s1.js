'use strict';
// Set pieces, sector 1: Pump Exchange (chapter index 0). Source: Iona / Pump Works. Theme: valves, air tickets,
// crews paid in silence, the nursery line that never ran clean. Contract: docs/campaign/setpieces.md.
// Offsets are [dx,dy,dz] in world units (5 m each) from the resolved site; +z is north.
registerSetpiece({
 id:'pump/return-valve',sector:0,critical:true,
 title:['The Leaking Return Valve','Das undichte Rücklaufventil'],
 site:{from:'b',to:'t0',t:.3,lateral:14,radius:26},
 story:{
  brief:['Iona: “The return valve has leaked since before the flood. The stores only issue seals against a predator licence, so the crews hid a locker of their own. Carry a crate to the valve before the foreman shuts the cutoff.”',
   'Iona: „Das Rücklaufventil leckt seit der Flut und länger. Das Lager gibt Dichtungen nur gegen eine Raubtierlizenz aus, also haben die Mannschaften einen eigenen Spind versteckt. Bring eine Kiste zum Ventil, bevor der Meister die Absperrung schließt.“'],
  outcome:['The valve holds. For the first time in years the nursery line runs clean, and somewhere above it a pump begins to hum in tune.',
   'Das Ventil hält. Zum ersten Mal seit Jahren fließt die Kinderstubenleitung sauber, und irgendwo darüber summt eine Pumpe im Takt.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:4,label:['Listen at the manifold','Lausche am Verteiler'],
   intro:['A work order is still pinned to the manifold. Hold still and listen to the pipes.','Ein Arbeitsauftrag hängt noch am Verteiler. Halte still und lausche den Rohren.'],
   text:['Three crews, one valve, no seals. The locker lies north-west, behind the broken tank.','Drei Mannschaften, ein Ventil, keine Dichtungen. Der Spind liegt im Nordwesten, hinter dem geborstenen Tank.']},
  {kind:'salvage',from:[-16,-1,12],to:[16,1,-10],guards:['Reef octopus','Reef octopus'],
   label:['Find the hidden seal locker','Finde den versteckten Dichtungsspind'],prompt:['Take a seal crate','Eine Dichtungskiste nehmen'],
   deliver:['Carry the seals to the return valve','Bring die Dichtungen zum Rücklaufventil'],
   alert:['The tender’s octopuses wake · They guard the locker','Die Kraken des Wärters erwachen · Sie bewachen den Spind']},
  {kind:'hold',at:[16,1,-10],radius:7,seconds:28,label:['Hold the seal against the surge','Halte die Dichtung gegen den Schwall'],
   pressure:{roles:['Reef shark','Blue shark'],every:11,max:2,first:5,text:['Hunters follow the pressure wave','Jäger folgen der Druckwelle']}},
  {kind:'wave',at:[16,1,-10],radius:13,waves:[{roles:['Salvage diver','Salvage diver']}],
   label:['Drive off the cutoff crew','Vertreibe die Absperrmannschaft'],
   intro:['The foreman’s cutoff crew has come to close the line','Die Absperrmannschaft des Meisters will die Leitung schließen']}
 ],
 reward:{xp:90,pearls:8,items:{salve:1},ore:[[0,2]],rep:[[0,1]]}
});
registerSetpiece({
 id:'pump/cold-current',sector:0,
 title:['The Cold Current','Die kalte Strömung'],
 site:{from:'r',to:'t2',t:.5,lateral:18,radius:34},
 story:{
  brief:['A chalked buoy: “Do not follow the lit pipes. They lead to the pens. Follow the cold current.” Someone left a course through the dark water, and a cache at its end.',
   'Eine Boje mit Kreideschrift: „Folgt nicht den hellen Rohren. Sie führen zu den Pferchen. Folgt der kalten Strömung.“ Jemand hat einen Kurs durchs dunkle Wasser hinterlassen, mit einem Versteck an seinem Ende.'],
  outcome:['The cache holds a rope of air tickets, never cashed, and a drawing of the way out. The cold current is a promise somebody kept.',
   'Im Versteck liegen Lufttickets, nie eingelöst, und eine Zeichnung des Auswegs. Die kalte Strömung ist ein Versprechen, das jemand gehalten hat.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Read the chalked buoy','Lies die Kreideschrift an der Boje'],prompt:['Read the buoy','Boje lesen'],
   text:['Something is already hunting the water round the buoy.','Etwas jagt schon im Wasser um die Boje.']},
  {kind:'wave',at:[0,0,0],radius:15,waves:[{roles:['Barracuda','Piranha','Piranha']}],
   label:['Fight off the pen hounds','Wehre die Hunde der Pferche ab'],
   intro:['The pens keep hunters on a leash round every buoy','Die Pferche halten an jeder Boje Jäger an der Leine']},
  {kind:'run',course:{n:6,leg:24,rise:6},label:['Ride the cold current through the gates','Reite die kalte Strömung durch die Tore'],
   intro:['The cold water leans against your flank · Pass the gates before it fades','Kaltes Wasser drückt gegen deine Flanke · Passiere die Tore, bevor es nachlässt']}
 ],
 reward:{xp:60,pearls:5,items:{air:1},rep:[[1,1]]}
});
registerSetpiece({
 id:'pump/tender-yard',sector:0,
 title:['The Tender’s Yard','Der Hof des Pumpenwärters'],
 site:{from:'p',to:'r',t:.82,lateral:-16,radius:26},
 story:{
  brief:['The pump tender kept a tally of every valve and every silence. His yard is still patrolled by the Directorate, and by something older that guards the ledger.',
   'Der Pumpenwärter führte Buch über jedes Ventil und jedes Schweigen. Sein Hof wird noch immer vom Direktorium bewacht und von etwas Älterem, das das Hauptbuch hütet.'],
  outcome:['The last page reads: “Paid in silence, as agreed.” Under it, in a calf’s hand, someone has drawn a small white fish.',
   'Die letzte Seite lautet: „Wie vereinbart mit Schweigen bezahlt.“ Darunter hat eine Kinderhand einen kleinen weißen Fisch gezeichnet.']},
 steps:[
  {kind:'stealth',at:[24,0,-2],goal:[44,2,-10],radius:10,sight:9,watchers:['Salvage diver','Harpoon hunter','Salvage diver'],alarm:['Salvage diver'],
   label:['Slip past the patrol to the tender’s desk','Schleiche an der Patrouille vorbei zum Pult des Wärters'],
   intro:['Guards walk the yard in a slow ring · Swim slowly, stay low, use the weed','Wachen umkreisen den Hof in einem langsamen Ring · Schwimm langsam, bleib tief, nutze den Tang'],
   alarmLabel:['Spotted · Fight on or slip away to the desk','Entdeckt · Kämpfe oder schleiche zum Pult'],
   text:['The ledger is open. Something heavy turns in the dark beyond the desk.','Das Hauptbuch liegt offen. Hinter dem Pult dreht sich etwas Schweres im Dunkeln.']},
  {kind:'miniboss',at:[8,1,6],role:'Hammerhead',rank:4,hpMul:1.3,name:['Rivet, the yard hammerhead','Rivet, der Hofhammerhai'],
   label:['Face the yard’s guardian','Stell dich dem Wächter des Hofs'],
   intro:['It has guarded the ledger longer than the Directorate has','Er hütet das Hauptbuch länger, als das Direktorium es gibt']},
  {kind:'investigate',at:[0,0,0],label:['Take the last page of the tally','Nimm die letzte Seite der Strichliste'],prompt:['Take the last page','Die letzte Seite nehmen']}
 ],
 reward:{xp:65,pearls:5,ore:[[1,1]],rep:[[0,1]]}
});
// Required second beat of the sector (critical, registered after the first so every earlier piece keeps its site):
// the intake grate behind the return valve. Pacing: about +5 minutes typical (tools/pacing.cjs).
registerSetpiece({
 id:'pump/nursery-intake',sector:0,critical:true,
 title:['The Choked Intake','Der verstopfte Einlass'],
 site:{from:'t2',to:'z',t:.3,lateral:20,radius:30},
 story:{
  brief:['Iona: “The valve holds, but the intake grate is choked with weed and silt, and three calves hid behind it when the cutoff came. Clear the grate, then lead them to the clean pocket before the pumps cycle again.”',
   'Iona: „Das Ventil hält, aber das Einlassgitter ist von Tang und Schlick verstopft, und drei Kälber haben sich dahinter versteckt, als die Absperrung kam. Befreie das Gitter und führe sie in die saubere Kammer, bevor die Pumpen wieder anlaufen.“'],
  outcome:['The calves drift into the clean pocket one by one and breathe. Behind them the intake sighs open, and the pumps cycle without an alarm bell for the first time since the flood.',
   'Die Kälber gleiten eins nach dem anderen in die saubere Kammer und atmen. Hinter ihnen seufzt der Einlass auf, und die Pumpen laufen zum ersten Mal seit der Flut ohne Alarmglocke.']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:5,label:['Listen at the choked grate','Lausche am verstopften Gitter'],
   intro:['Silt hangs in the water like smoke · Hold still and listen for small voices','Schlick hängt wie Rauch im Wasser · Halte still und lausche nach kleinen Stimmen'],
   text:['Three small clicks answer from behind the grate. Hunters are already circling the intake.','Drei kleine Klicks antworten hinter dem Gitter. Jäger kreisen schon um den Einlass.']},
  {kind:'wave',at:[0,0,0],radius:14,
   waves:[{roles:['Reef shark','Blue shark','Barracuda']},{roles:['Salvage diver','Salvage diver','Harpoon hunter'],text:['The cutoff crew comes back for the intake','Die Absperrmannschaft kommt zurück zum Einlass']}],
   label:['Break the hunters round the intake','Brich die Jäger am Einlass']},
  {kind:'run',course:{n:6,leg:20,rise:5},limit:36,label:['Flush the silt through the gates','Spüle den Schlick durch die Tore'],
   intro:['The pumps cycle · Ride the flush through the gates before the silt settles again','Die Pumpen laufen an · Reite den Schwall durch die Tore, bevor sich der Schlick wieder setzt']},
  {kind:'escort',at:[-8,0,6],to:[30,3,-40],members:3,speed:7,
   label:['Lead the calves to the clean pocket','Führe die Kälber in die saubere Kammer'],
   join:['Three calves slip out of the grate and follow','Drei Kälber schlüpfen aus dem Gitter und folgen dir'],
   pinned:['Clear the water round the calves','Räume das Wasser um die Kälber'],
   ambush:[{at:.35,roles:['Reef octopus','Reef octopus'],text:['Octopuses unfurl from the pipework','Kraken entrollen sich aus dem Rohrwerk']},
    {at:.7,roles:['Hammerhead','Blue shark'],text:['The cutoff crew sends its hounds','Die Absperrmannschaft schickt ihre Hunde']}]},
  {kind:'hold',at:[30,3,-40],radius:7,seconds:26,label:['Keep the clean pocket sealed','Halte die saubere Kammer dicht'],
   pressure:{roles:['Blue shark','Barracuda'],every:10,max:2,first:5,text:['Hunters follow the calves’ scent','Jäger folgen dem Geruch der Kälber']}},
  {kind:'investigate',at:[32,3,-38],label:['Open the pocket sluice','Öffne die Schleuse der Kammer'],prompt:['Open the sluice','Schleuse öffnen']}
 ],
 reward:{xp:110,pearls:9,items:{air:1},ore:[[0,2]],rep:[[1,1]]}
});
