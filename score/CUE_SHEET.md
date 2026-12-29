# Beluga’s Longing: original score, cue sheet

Composed as notation data in `dist/src/score.js`; performed in the game by synthesised instruments (`dist/src/music.js`). Regenerate this folder with `node tools/export-score.cjs`.

**Concept.** Sola’s longing is a rising figure, D E F A, answered by a falling A G E. It appears in every cue (sung in the Title, quoted on piano in Lowmarket, turned around in the Open Sea, a distant echo in the Deep, a hymn in the Lost Choir, bent into C Phrygian on low brass in the volcanic waters, snarled by brass in combat, and resolved in D major in the finale). Mote, her companion, is a small bell call: A D E A.

| Cue | id | ♩ | Meter | Key | Bars | Length (one pass) | Behaviour |
|---|---|---|---|---|---|---|---|
| Beluga's Longing | `title` | 54 | 4/4 | D minor | 32 | 2:22 | plays 2×, then rests |
| Lowmarket | `lowmarket` | 88 | 4/4 (swing) | F major / D minor | 32 | 1:27 | plays 1×, then rests |
| Open Sea | `opensea` | 99 | 6/8 | D major (G Lydian colour) | 32 | 0:58 | plays 1×, then rests |
| The Deep | `deep` | 46 | 4/4 | D (pedal) | 16 | 1:23 | plays 1×, then rests |
| The Lost Choir | `lostchoir` | 50 | 4/4 | D minor, ending in D major | 16 | 1:17 | plays 1×, then rests |
| Hunted | `hunted` | 104 | 4/4 | D minor | 16 | 0:37 | loops while in a fight (combat only) |
| Leviathan | `leviathan` | 126 | 4/4 | D Phrygian dominant | 16 | 0:30 | loops while in a fight (combat only) |
| Harpoons | `whaling` | 138 | 4/4 | E Phrygian | 16 | 0:28 | loops while in a fight (combat only) |
| Ashfall | `ashfall` | 52 | 4/4 | C Phrygian (pedal) | 16 | 1:14 | plays 1×, then rests |
| Caldera | `caldera` | 112 | 4/4 | C Phrygian | 16 | 0:34 | loops while in a fight (combat only) |
| Abyss | `abyss` | 42 | 4/4 | F# minor (pedal) | 16 | 1:31 | plays 1×, then rests |
| Ledger | `ledger` | 58 | 4/4 | G minor | 16 | 1:06 | plays 1×, then rests |
| Songs Return | `finale` | 60 | 4/4 | D major | 24 | 1:36 | plays once |
| Discovery | `discovery` | 84 | 4/4 | D major | 2 | 0:06 | stinger |
| Level Up | `levelup` | 100 | 4/4 | D major | 2 | 0:05 | stinger |
| Returned | `death` | 48 | 4/4 | D minor | 4 | 0:20 | stinger |

## How the game uses them

- **Reserved by function.** Exploration cues (Title, Lowmarket, Open Sea, The Deep, Abyss, Ledger, Ashfall, The Lost Choir, Songs Return) are only ever chosen when nothing is hunting the player; combat cues (Hunted, Caldera, Harpoons, Leviathan) are only ever chosen in a fight. The pools in `SC_POOLS` and the roles in `SC_CUES[id].role` enforce it, and `tests/score.cjs` / `tests/music.cjs` check it.

### Where each cue plays

| Situation or place | Mood | Cue |
|---|---|---|
| Main menu, title screen, pause-to-menu | menu | **Title** (the main, happy theme) |
| At or near the surface (less than 4 units deep; stays until 14 units deep), airborne, around islands and the harbour | surface | **Title** |
| First time in a kelp forest or turtle reef, freeing Mote, answering a pod: a brief eight-bar statement, once per 240 s, never in danger | happy | **Title**, then back to the area cue |
| Lowmarket, Pump Exchange, Habitation Block; briefings, refuge and other conversations; rescue escorts | calm | **Lowmarket** |
| Cable Yard, Freight Transit | deep | **The Deep** |
| Directorate Vault | vault | **Ledger** |
| Volcanic waters north of the Vault (z > 500, basalt, the vent field, near a caldera) | volcano | **Ashfall** |
| Sunlit shallows by day (reef, kelp and open water above y 60, until it drops below 50) | shallows | **Open Sea** |
| Open and mid water, night, hunting grounds, shark waters | deep | **The Deep** |
| Trench, tunnels and caves, the black water below y 22 (until it rises above 32) | abyss | **Abyss** |
| Wreck field; low health (below 30 %, until it recovers to 55 %) | wreck | **The Lost Choir** |
| Lost Choir expedition | choir | **The Lost Choir** |
| Victory | win | **Songs Return** |
| Fight (general / any district) | combat | **Hunted** |
| Fight in the volcanic waters, or a caldera about to erupt nearby | volcanoCombat | **Caldera** |
| Whaling ship within 120 units (crossfades over the exploration music; out in 2.5 s, back in 3.5 s once the ship is sunk or beyond 200 units) | whaling | **Harpoons** |
| Boss | boss | **Leviathan** |

### Switching rules

- Moods change on bar lines with a crossfade, but an exploration cue is never replaced within **30 s** of its start, and the surface, sunlit-shallows, deep and low-health moods use **hysteresis bands** (see the table), so the music does not flip-flop at a boundary.
- A fight starts when danger rises above 0.4 and ends only after danger has stayed under 0.15 for **3.5 s**; the combat cue then breathes out on the next bar and the score rests **6–12 s**. Danger layers (extra tracks) join as it rises.
- Exploration cues play, then **rest in silence for 26–70 seconds** so the score never nags; combat cues loop until the fight ends. The menu and the surface bring the main theme back at once.
- The happy statement plays the first eight bars of Title, then hands over to the area’s own cue about six seconds before the bar-8 line.
- **Stingers:** Discovery (a relic or record), Level Up, and Returned (Sola is overcome) duck the music underneath.

## Cues

### Beluga's Longing (`title`)

Main menu and the first minutes of a voyage. The principal theme.

- **Form:** Intro (1-4) | A (5-12) | A′ with cello (13-20) | B, the reach, with choir (21-28) | Coda (29-32)
- **Orchestration:** Strings, Sub drone, Harp, Solo soprano, Solo cello, Choir, Glass bells, Frame drum, Timpani, Cymbal swell
- **Harmony:** `Dm9 | Bbmaj7 | Gm7 | A7sus4 | Dm9 | Bbmaj9 | Gm9 | A7sus4:3 A7:1 | Dm9 | Fmaj9 | Gm9 | A7sus4:3 A7:1 | Dm9 | Bbmaj9 | Gm9 | A7sus4:3 A7:1 | Bbmaj9 | Gm9 | A7sus4 | Dm9 | Bbmaj9 | F69 | Gm11 | Dm9 | Bbmaj9 | Fmaj9 | Gm9 | A7sus4 | Dm9 | Bbmaj9 | Gm9 A7sus4 | Dmadd9`
- **Layers (by danger):** none, always the full texture
- **Notes:** 550

### Lowmarket (`lowmarket`)

Exploring the drowned district: ferry arcade, the exchange, the brass streets.

- **Form:** A (1-8) | A′ (9-16) | B, Sola’s theme in Bb (17-24) | A″ (25-32)
- **Orchestration:** Strings, Upright bass, Piano, Vibraphone, Glass bells, Ride cymbal, Brush snare, Pedal hi-hat
- **Harmony:** `Fmaj9 | Dm9 | Gm9 | C9 | Am9 | D7b9 | Gm9 | C9 | Fmaj9 | Dm9 | Gm9 | C9 | Am9 | D7b9 | Gm9 | C9 | Bbmaj9 | Gm9 | Cm9 F9 | Bbmaj9 | Gm9 | A7b9 | Dm9 | G9 C9 | Fmaj9 | Dm9 | Gm9 | C9 | Fmaj9 | Dm9 | Gm9 C9 | Fmaj9`
- **Layers (by danger):** none, always the full texture
- **Notes:** 851

### Open Sea (`opensea`)

Swimming near the surface in daylight; wide water and open sky.

- **Form:** A (1-8) | B (9-16) | A′ with cello (17-24) | C, hushed (25-32)
- **Orchestration:** Strings, Harp, Solo soprano, Solo cello, Glass bells, Shaker, Frame drum, Cymbal swell
- **Harmony:** `Dmaj9 | Gmaj7#11 | Bm9 | A69 | Dmaj9 | Gmaj7#11 | Em9 | A7sus4 | Bm9 | Gmaj9 | Dmaj9/F# | Em9 | Bm9 | Gmaj9 | A7sus4 | A7 | Dmaj9 | Gmaj7#11 | Bm9 | A69 | Dmaj9 | Gmaj7#11 | Em9 | A7sus4 | Dmaj9 | Gmaj7#11 | Bm9 | A69 | Gmaj9 | Em9 | A7sus4 | A7`
- **Layers (by danger):** none, always the full texture
- **Notes:** 576

### The Deep (`deep`)

Open water far from any city; the dark below the shelf.

- **Form:** Pedal D throughout. Two 8-bar waves; Sola’s theme heard as a distant echo
- **Orchestration:** Horns, Sub drone, Strings, Solo soprano, Whale, Sonar ping, Taiko, Metal hit
- **Harmony:** `Dsus2 | Ebmaj7/D | Cm9/D | Dsus4 | Dsus2 | Bbmaj7/D | Ebmaj7/D | Dsus4 | Bbmaj7#11/D | Gm9/D | Ebmaj7/D | Dsus2 | Bbmaj7/D | Cm9/D | Ebmaj7/D | Dsus4`
- **Layers (by danger):** none, always the full texture
- **Notes:** 91

### The Lost Choir (`lostchoir`)

The Lost Choir expeditions: the sunken sanctuary and its drowned voices.

- **Form:** Hymn (1-8) | Descant (9-16), closing on a Picardy third
- **Orchestration:** Choir, Strings, Sub drone, Solo soprano, Harp, Glass bells, Timpani
- **Harmony:** `Dm | Bbmaj7 | Gm7 | A7sus4:3 A7:1 | Dm | Fmaj7 | Gm7 | A7sus4:3 A7:1 | Bbmaj7 | F/A | Gm7 | Dm/F | Ebmaj7/G | A7sus4 | A7 | D`
- **Layers (by danger):** none, always the full texture
- **Notes:** 198

### Hunted (`hunted`)

Combat: hostile creatures close in. Layers rise with danger.

- **Form:** 8-bar ostinato | 8-bar brass statement of Sola’s figure, snarling
- **Orchestration:** Pizzicato strings, Taiko, Frame drum, Shaker, Spiccato strings, Brass, Choir, Metal hit, Sub drone, Cymbal swell
- **Harmony:** `Dm | Bb | Gm | A | Dm | Bb | Gm | A | Dm | Bb | Gm | A | Dm | Bb | A | A`
- **Layers (by danger):** Frame drum ≥ 0.25; Shaker ≥ 0.2; Spiccato strings ≥ 0.3; Brass stabs ≥ 0.55; Brass stabs (under the figure) ≥ 0.55; Brass (Sola’s figure) ≥ 0.5; Choir (ha) ≥ 0.75; Metal hits ≥ 0.4; Sub ≥ 0.3; Riser ≥ 0.5
- **Notes:** 968

### Leviathan (`leviathan`)

Boss encounters: the great creatures of each sector.

- **Form:** 8-bar riff | 8-bar statement, Sola’s figure turned dark
- **Orchestration:** Pizzicato strings, Horns, Taiko, Timpani, Spiccato strings, Brass, Choir, Metal hit, Cymbal swell
- **Harmony:** `Dm | Eb | Dm | C | Dm | Eb | Gm | A | Bb | A | Bb | A | Gm | Eb | A | A`
- **Layers (by danger):** Horn doubling ≥ 0.2; Timpani ≥ 0.3; Spiccato strings ≥ 0.3; Brass stabs ≥ 0.4; Brass (statement) ≥ 0.45; Choir (chant) ≥ 0.5; Metal ≥ 0.3; Riser ≥ 0.3
- **Notes:** 948

### Harpoons (`whaling`)

A whaling ship hunts a great whale nearby. Fades in over the exploration music; fades out when the ship is sunk or left behind.

- **Form:** 8-bar pulse with a crying whale | 8-bar brass statement of the figure, a fifth higher
- **Orchestration:** Pizzicato strings, Horns, Taiko, Timpani, Frame drum, Spiccato strings, Brass, Whale, Choir, Sub drone, Metal hit, Cymbal swell
- **Harmony:** `Em | F | Em | B7 | Em | F | Dm | B7 | C | Am | C | B7 | Em | F | B7 | B7`
- **Layers (by danger):** Horn pulses ≥ 0.15; Timpani ≥ 0.3; Frame drum ≥ 0.25; Spiccato strings ≥ 0.3; Brass stabs ≥ 0.4; Brass stabs (under the figure) ≥ 0.4; Brass (the figure, a fifth up) ≥ 0.4; Choir (ha) ≥ 0.7; Sub ≥ 0.2; Metal hits ≥ 0.35; Riser ≥ 0.4
- **Notes:** 961

### Ashfall (`ashfall`)

Volcanic waters north of the Directorate Vault: basalt, vents and drifting ash.

- **Form:** Pedal C throughout. Embers (1-8) | Low brass states the figure, bent into Phrygian (9-16)
- **Orchestration:** Horns, Sub drone, Strings, Brass, Whale, Glass bells, Sonar ping, Taiko, Timpani, Metal hit, Choir
- **Harmony:** `Csus2 | Dbmaj7/C | Ebm9/C | Csus4 | Csus2 | Abmaj7/C | Dbmaj7/C | Csus4 | Abmaj7#11/C | Fm9/C | Dbmaj7/C | Csus2 | Abmaj7/C | Ebm9/C | Dbmaj7/C | Csus4`
- **Layers (by danger):** none, always the full texture
- **Notes:** 127

### Caldera (`caldera`)

Combat or an erupting caldera in the volcanic waters north of the Vault. Layers rise with danger.

- **Form:** 8-bar ostinato | 8-bar brass statement of the Phrygian figure over a roaring pedal
- **Orchestration:** Pizzicato strings, Taiko, Sub drone, Frame drum, Metal hit, Spiccato strings, Brass, Choir, Timpani, Cymbal swell
- **Harmony:** `Cm | Db | Cm | Bb7 | Cm | Db | Fm | G7 | Cm | Db | Cm | Bb7 | Fm | Db | G7 | G7`
- **Layers (by danger):** Frame drum ≥ 0.25; Anvil ≥ 0.3; Spiccato strings ≥ 0.35; Brass stabs ≥ 0.55; Brass stabs (under the figure) ≥ 0.55; Brass (the figure, Phrygian) ≥ 0.5; Choir (ha) ≥ 0.75; Timpani roll ≥ 0.45; Riser ≥ 0.5
- **Notes:** 810

### Abyss (`abyss`)

The deep trench, the dark tunnels and caves, and the black water far below the shelf.

- **Form:** Pedal F# throughout. Pressure (1-8) | A cello remembers the figure, a fifth-and-a-third lower (9-16)
- **Orchestration:** Horns, Sub drone, Strings, Solo cello, Whale, Sonar ping, Taiko, Metal hit
- **Harmony:** `F#m9 | Dmaj9/F# | Bm9/F# | F#sus4 | F#m9 | Amaj7/F# | Dmaj7#11/F# | C#7sus4/F# | Dmaj9/F# | Bm9/F# | Amaj7/F# | F#m9 | Bm9/F# | Dmaj7/F# | Amaj9/F# | F#sus2`
- **Layers (by danger):** none, always the full texture
- **Notes:** 82

### Ledger (`ledger`)

The Directorate Vault: black slabs, tolling bells, an institution that counts everything and mourns nothing.

- **Form:** Toll and pedal (1-4) | The figure in horn over strings, a clerk’s piano ticking above (5-12) | Reprise (13-16)
- **Orchestration:** Strings, Sub drone, Horns, Piano, Glass bells, Metal hit, Timpani, Frame drum
- **Harmony:** `Gm | Eb | Cm7 | D7sus4:3 D7:1 | Gm | Ebmaj7 | Cm9 | D7sus4:3 D7:1 | Eb | Bb/D | Cm7 | Gm/Bb | Ebmaj7 | Cm7 | D7sus4 | Gm9`
- **Layers (by danger):** none, always the full texture
- **Notes:** 120

### Songs Return (`finale`)

The ledger is published and the gates are open: Sola’s theme resolved in D major.

- **Form:** Statement (1-8) | Reach (9-16) | Full statement (17-23) | Resolution (24)
- **Orchestration:** Strings, Sub drone, Harp, Solo soprano, Horns, Solo cello, Choir, Glass bells, Timpani, Cymbal swell, Frame drum
- **Harmony:** `D | Bm7 | Gmaj7 | A7sus4:3 A7:1 | D | Bm7 | Gmaj7 | A7sus4:3 A7:1 | Bm7 | Gmaj9 | D/F# | Em7 | Gmaj7 | Em7 | A7sus4 | A7 | D | Bm7 | Gmaj7 | A7sus4:3 A7:1 | Bm7 | Gmaj9 | A7sus4:3 A7:1 | D69`
- **Layers (by danger):** none, always the full texture
- **Notes:** 468

### Discovery (`discovery`)

A record, relic or secret is found.

- **Form:** Mote’s call, answered
- **Orchestration:** Glass bells, Harp, Strings
- **Harmony:** `Dmaj9 | Dmaj9`
- **Layers (by danger):** none, always the full texture
- **Notes:** 12

### Level Up (`levelup`)

Sola grows stronger.

- **Form:** Rising run into D major
- **Orchestration:** Harp, Choir, Glass bells, Timpani, Cymbal swell
- **Harmony:** `D | Dmaj9`
- **Layers (by danger):** none, always the full texture
- **Notes:** 18

### Returned (`death`)

Sola is overcome and is carried back to her last checkpoint.

- **Form:** The figure falls away
- **Orchestration:** Strings, Solo soprano, Whale, Timpani
- **Harmony:** `Dm | Bbmaj7 | Gm7 | Dm`
- **Layers (by danger):** none, always the full texture
- **Notes:** 22

## Files

- `midi/*.mid`: Standard MIDI Files, one track per instrument, tempo, meter, key and chord symbols included. Swing (Lowmarket) is a playback feel, written straight.
- `musicxml/*.musicxml`: full scores with chord symbols, openable in MuseScore, Dorico, Sibelius or Finale.
- `audio/*.wav`: renders of each cue from the game’s own synthesiser.
