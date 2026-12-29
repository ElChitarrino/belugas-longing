'use strict';
// Set pieces, sector 3: Cable Yard (chapter index 2). Source: Tamsin / Cable Crew. Theme: the green line outside the
// Directorate grid, live copper, electric rays that sleep on it, a duct the crew used as a dead drop, apprentice relays.
// Contract: docs/campaign/setpieces.md. Offsets are [dx,dy,dz] in world units (5 m each) from the resolved site; +z is north.
registerSetpiece({
 id:'cable/green-line',sector:2,critical:true,
 title:['The Green Line','Die Leitung in Grün'],
 site:{from:'t2',to:'z',t:.42,lateral:16,radius:30},
 story:{
  brief:['Tamsin: “The green line runs outside the Directorate grid, and somebody has cut it at the splice box. The override cannot reach Transit without it. Splice it, and mind the rays: they sleep on live copper.”',
   'Tamsin: „Die Leitung in Grün verläuft außerhalb des Direktoriumnetzes, und jemand hat sie am Spleißkasten gekappt. Ohne sie erreicht die Freigabe das Frachtterminal nicht. Spleiße sie neu, und nimm dich vor den Rochen in Acht: Sie schlafen auf stromführendem Kupfer.“'],
  outcome:['The line hums green from the splice to Transit. The first thing it carries is a roll call, and one entry is not a name: “Small, white, bound for the freight cages. Keep the lamps on.”',
   'Die Leitung summt grün vom Spleiß bis zum Frachtterminal. Das Erste, was sie trägt, ist ein Appell, und ein Eintrag ist kein Name: „Klein, weiß, unterwegs zu den Frachtkäfigen. Lasst die Lampen an.“']},
 steps:[
  {kind:'investigate',at:[0,0,0],hold:5,label:['Listen at the cut splice','Lausche am gekappten Spleiß'],
   intro:['The green line ends in a frayed knot of copper · Hold still and feel the pulse','Die Leitung in Grün endet in einem ausgefransten Kupferknoten · Halte still und spüre den Puls'],
   text:['The pulse is faint and steady, and not alone: rays have settled round the live cable, and cutters are on their way.','Der Puls ist schwach und gleichmäßig, aber nicht allein: Rochen haben sich um das stromführende Kabel gelegt, und Kabelschneider sind unterwegs.']},
  {kind:'wave',at:[0,0,0],radius:14,
   waves:[{roles:['Electric ray','Electric ray','Salvage diver']},{roles:['Pressure engineer','Harpoon hunter','Salvage diver'],text:['The cutting crew sends its engineer','Der Schneidtrupp schickt seinen Drucktechniker']}],
   label:['Clear the splice of rays and cutters','Befreie den Spleiß von Rochen und Kabelschneidern']},
  {kind:'salvage',from:[-24,2,16],to:[0,0,0],guards:['Electric ray','Electric ray'],
   label:['Find the crew’s spare splice sleeve','Finde die Ersatzmuffe der Mannschaft'],prompt:['Take the splice sleeve','Die Spleißmuffe nehmen'],
   deliver:['Carry the sleeve to the splice box','Trage die Muffe zum Spleißkasten'],
   alert:['Rays wake along the cable · A Volt rig shrugs off their shock','Rochen erwachen am Kabel · Ein Stromanzug steckt ihre Schläge weg']},
  {kind:'run',course:{n:6,leg:22,rise:5},limit:40,label:['Chase the pulse down the green line','Jage dem Puls entlang der Leitung in Grün nach'],
   intro:['The splice takes · The pulse runs ahead of you down the line · Pass the gates before it fades','Der Spleiß hält · Der Puls läuft dir voraus die Leitung entlang · Passiere die Tore, bevor er verklingt']}
 ],
 reward:{xp:100,pearls:8,items:{salve:1,air:1},ore:[[1,2]],rep:[[0,1]]}
});
registerSetpiece({
 id:'cable/dead-drop',sector:2,
 title:['The Duct Dead Drop','Der tote Briefkasten im Kabelschacht'],
 site:{from:'p',to:'b',t:.55,lateral:-18,radius:28},
 story:{
  brief:['The cable crew kept a dead drop where the Directorate never looked: inside a cable duct, behind a ring of patrol lamps. The duct is black. A light suit shows its walls; without one you must swim by feel.',
   'Der Kabeltrupp hatte einen toten Briefkasten dort, wo das Direktorium nie suchte: in einem Kabelschacht, hinter einem Ring aus Patrouillenlampen. Der Schacht ist schwarz. Ein Lichtanzug zeigt seine Wände, sonst musst du dich vorantasten.'],
  outcome:['A tin of fuses, a spool of green wire, and a note in a tired hand: “If you find this, we are not coming back for it. Use it well.” Beneath the note hangs a very small, very white fin print.',
   'Eine Dose Sicherungen, eine Spule grüner Draht und eine Notiz in müder Schrift: „Wenn du das findest, holen wir es nicht mehr ab. Nutze es gut.“ Unter der Notiz zeichnet sich eine sehr kleine, sehr weiße Flossenspur ab.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Read the crew’s chalk board','Lies die Kreidetafel der Mannschaft'],prompt:['Read the chalk board','Tafel lesen'],
   text:['Three marks and an arrow: the duct mouth lies past the patrol lamps.','Drei Striche und ein Pfeil: Der Schachteingang liegt hinter den Patrouillenlampen.']},
  {kind:'stealth',at:[18,0,-4],goal:[44,2,-20],radius:10,sight:9,watchers:['Salvage diver','Harpoon hunter','Pressure engineer'],alarm:['Riot diver'],
   label:['Slip past the lamp patrol to the duct','Schleiche an der Lampenpatrouille vorbei zum Schacht'],
   intro:['Inspectors circle the duct with cutter lamps · Swim slowly, stay low, use the weed','Prüfer umkreisen den Schacht mit Schneidlampen · Schwimm langsam, bleib tief, nutze den Tang'],
   alarmLabel:['Spotted · Fight on or slip away to the duct','Entdeckt · Kämpfe oder schleiche zum Schacht']},
  {kind:'tunnel',reach:500,label:['Follow the cable duct to the dead drop','Folge dem Kabelschacht zum Briefkasten'],prompt:['Open the dead drop','Den Briefkasten öffnen'],
   skip:['No duct answers here · The chalk board will have to be enough','Hier antwortet kein Schacht · Die Kreidetafel muss genügen'],
   intro:['Pitch black inside · A light suit shows the walls, the cables lead on','Drinnen ist es stockfinster · Ein Lichtanzug zeigt die Wände, die Kabel führen weiter']}
 ],
 reward:{xp:65,pearls:5,items:{current:1},ore:[[1,1]],rep:[[2,1]]}
});
registerSetpiece({
 id:'cable/relay-eleven',sector:2,
 title:['Relay Eleven','Relais Elf'],
 site:{from:'t1',to:'t0',t:.5,lateral:18,radius:30},
 story:{
  brief:['Tamsin: “Relay Eleven was the apprentices’ relay, wired by the youngest hands in the yard. Two of them still hide in the trench. Lead them to it, light it, and hold your ground against whatever the surge draws in.”',
   'Tamsin: „Relais Elf war das Relais der Lehrlinge, verdrahtet von den jüngsten Händen der Werft. Zwei von ihnen verstecken sich noch im Graben. Führe sie hin, bring es zum Leuchten und halte stand gegen alles, was der Stromstoß anlockt.“'],
  outcome:['The relay glows blue and the two small ones press against its casing as if against a mother. Along the cable, far off, something answers with three taps: a tide-bell from the cages.',
   'Das Relais leuchtet blau, und die zwei Kleinen drängen sich an seine Hülle wie an eine Mutter. Weit entfernt antwortet etwas am Kabel mit drei Schlägen: eine Gezeitenglocke aus den Käfigen.']},
 steps:[
  {kind:'escort',at:[0,0,0],to:[50,3,-26],members:2,speed:7,
   label:['Lead the apprentices to Relay Eleven','Führe die Lehrlinge zu Relais Elf'],
   join:['Two small shapes uncurl from the cable and follow','Zwei kleine Gestalten rollen sich vom Kabel ab und folgen dir'],
   pinned:['Clear the water round the apprentices','Räume das Wasser um die Lehrlinge'],
   ambush:[{at:.5,roles:['Electric ray','Electric ray'],text:['Rays rise off the live copper','Rochen steigen vom stromführenden Kupfer auf']}]},
  {kind:'hold',at:[50,3,-26],radius:7,seconds:30,label:['Keep the relay lit through the surge','Halte das Relais im Stromstoß am Leuchten'],
   pressure:{roles:['Electric ray','Blue shark'],every:10,max:2,first:5,text:['The surge draws hunters to the glow','Der Stromstoß lockt Jäger zum Schein']}},
  {kind:'miniboss',at:[42,2,-22],role:'Electric ray',rank:4,hpMul:1.6,adds:['Electric ray'],name:['Old Eleven, the yard ray','Alte Elf, der Werftrochen'],
   label:['Face the ray that sleeps on Relay Eleven','Stell dich dem Rochen, der auf Relais Elf schläft'],
   intro:['It has fed on this relay since the flood · A Volt rig shrugs off its shocks','Er lebt seit der Flut von diesem Relais · Ein Stromanzug steckt seine Schläge weg']}
 ],
 reward:{xp:70,pearls:6,items:{force:1},ore:[[2,1]],rep:[[1,1]]}
});
// Required second beat of the sector (critical, registered after the first so every earlier piece keeps its site):
// the sealed junction. Pacing: about +6 minutes typical (tools/pacing.cjs).
registerSetpiece({
 id:'cable/junction-nine',sector:2,critical:true,
 title:['Junction Nine','Verteiler Neun'],
 site:{from:'r',to:'t2',t:.5,lateral:-18,radius:28},
 story:{
  brief:['Tamsin: “Junction Nine feeds half the yard from inside a sealed duct. The cutters took its fuses and left their foreman to guard the box. Get in through the duct, bring the breakers up, and do not let the copper cool.”',
   'Tamsin: „Verteiler Neun speist die halbe Werft aus einem versiegelten Schacht. Die Schneider haben seine Sicherungen mitgenommen und ihren Vorarbeiter als Wache dagelassen. Dring durch den Schacht ein, fahr die Schalter hoch und lass das Kupfer nicht abkühlen.“'],
  outcome:['Nine lamps come on in the duct, one after another, and the yard’s dark water turns green to the horizon. On the board someone has chalked a tenth lamp, small, and left it unlit for the one still on the way.',
   'Neun Lampen gehen nacheinander im Schacht an, und das dunkle Wasser der Werft färbt sich grün bis zum Horizont. An der Tafel hat jemand eine zehnte Lampe aufgemalt, klein, und sie dunkel gelassen für die, die noch unterwegs ist.']},
 steps:[
  {kind:'investigate',at:[0,0,0],label:['Read the junction’s fault board','Lies die Störungstafel des Verteilers'],prompt:['Read the fault board','Störungstafel lesen'],
   text:['Nine breakers, nine red marks, and the cutters’ patrol on its way back to the box.','Neun Schalter, neun rote Markierungen, und die Patrouille der Schneider ist auf dem Rückweg zum Kasten.']},
  {kind:'wave',at:[0,0,0],radius:14,
   waves:[{roles:['Salvage diver','Harpoon hunter','Electric ray']}],
   label:['Drive the cutters off the junction','Vertreibe die Schneider vom Verteiler']},
  {kind:'tunnel',reach:500,label:['Follow the sealed duct to the junction box','Folge dem versiegelten Schacht zum Verteilerkasten'],prompt:['Open the junction box','Verteilerkasten öffnen'],
   skip:['No duct answers here · The fault board will have to be enough','Hier antwortet kein Schacht · Die Störungstafel muss genügen'],
   intro:['Black water, live copper on the walls · A light suit shows the way in','Schwarzes Wasser, stromführendes Kupfer an den Wänden · Ein Lichtanzug zeigt den Weg hinein']},
  {kind:'hold',at:[0,0,0],radius:7,seconds:28,label:['Bring the breakers up one by one','Fahre die Schalter einzeln hoch'],
   pressure:{roles:['Electric ray','Blue shark'],every:10,max:2,first:5,text:['The warming copper draws rays out of the duct','Das warme Kupfer lockt Rochen aus dem Schacht']}},
  {kind:'run',course:{n:8,leg:22,rise:5},limit:42,label:['Race the current down the main bus','Rase dem Strom die Hauptschiene hinab nach'],
   intro:['The breakers hold · The current runs ahead of you down the bus · Pass the gates before it fades','Die Schalter halten · Der Strom läuft dir die Schiene voraus · Passiere die Tore, bevor er verklingt']},
  {kind:'miniboss',at:[12,2,-10],role:'Pressure engineer',rank:4,hpMul:1.8,adds:['Salvage diver','Harpoon hunter'],name:['Foreman Vane, the cutter chief','Vorarbeiter Vane, der Schneidchef'],
   label:['Face the cutters’ foreman at the main bus','Stell dich dem Vorarbeiter der Schneider an der Hauptschiene'],
   intro:['He cut the fuses himself and wants the line dark · A Volt rig shrugs off the copper','Er hat die Sicherungen selbst gekappt und will die Leitung dunkel · Ein Stromanzug steckt das Kupfer weg']}
 ],
 reward:{xp:120,pearls:10,items:{force:1},ore:[[1,2]],rep:[[0,1]]}
});
