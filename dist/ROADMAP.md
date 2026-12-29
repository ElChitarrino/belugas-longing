# Beluga’s Longing | Development roadmap
Baseline: v100, 5fecba6a962805ab450076bb479c474cea20906f. Preserve the original cover, deterministic open world, six-sector campaign, Lost Choir, Mote, v100 saves, dot-free surface wake and browser play. Retain the custom WebGL2 engine and software fallback. Direction: original submerged Art Deco; character-first Lowmarket vertical slice, not a restart.

## 1. Development foundation
Separate engine, rendering, world, water, actors, combat, campaign, UI, audio and persistence. Add local Vite development/production commands, ES modules, asset directories and optional performance overlay. Load glTF/GLB meshes, PBR textures, animation clips and LODs, with graceful fallback. Regression-test v100 saves.

## 2. Sola
Original rigged glTF: spine, neck, pectorals, peduncle, flukes, scarf, armor mounts. Blend idle, slow/fast swim, turn/bank, ascent, dive, surface, breach, landing, attack, hit and death/recovery by speed, pitch, steering and waterline. Spring secondary motion for scarf and fins. Camera conveys mass and acceleration. Compare matched frames against v100; check attachments and shadows in motion.

## 3. Material and lighting
Albedo, normal, roughness, metallic, emissive and AO; irradiance, sun/moon, probes or cubemap and depth absorption. Stabilize directional and contact shadows with distance-aware filtering. Filmic tone map, subtle bloom, grading and adaptive exposure; aberration optional. Improve water normal spectrum, wake coupling, shoreline/obstacle foam and underside.

## 4. Lowmarket world art
Modular brass, enamel, windows, arches, ferry terminal, pipes, signage, ruins, rock, kelp and coral. Compose landmarks, channels, recognizable district silhouettes and negative space. Tell stories through shelters, checkpoints, Directorate machinery, family remnants, wrecks and recordings. Instance with LODs. Review before rolling out biome palettes and sector kits.

## 5. Combat
Differentiate scouts, pursuers, ranged, shield/support, ambush and elite foes. Telegraph attacks and recovery, show contextual health, improve impact, directional knockback and group encounters. Tie boss phases to environments. Balance damage, progression, health and Mote assistance.

## 6. Mote
Original rig, predictive positioning, avoidance, idle exploration, regroup and combat behavior. Show target selection, curved collection and return. Expand discovery/light, pickup speed/range, healing/guard and disruption; make equipment visible.

## 7. Presentation
Oxidized brass, enamel, archival typography, restrained motion. Consolidate air/health, XP, enemy bars, compass, objectives, inventory, upgrades, Mote, pause and settings. Controller navigation, focus, scaling and accessibility. Minimize persistent clutter.

## 8. Content and pacing
Time the full campaign by sector. Record repetition, dead travel, upgrades, dialogue, failures. Aim for 90–150 minutes on first completion, discoveries every few minutes and a distinct mechanic or visual development per sector. Add compact set pieces, optional encounters, secrets, records, Mote challenges and surface exploration where gaps exist.

## 9. Performance and release gate
Run the same 90-second route on Mac Chrome/Safari/Firefox across Performance/Balanced/High. Record hardware, viewport, average FPS, 1% lows, p95/p99, internal resolution, draws, triangles, memory and LOD changes. Target stable 30+ FPS, 60 in Performance, bounded memory, no long compilation stalls or disappearing terrain/water. Profile bottlenecks before cutting detail. Native GLES checks cannot certify browser FPS.

## Execution
Foundation → Sola → blend movement/water → Lowmarket materials → water and lighting → regression and native replay → matched visual comparison before release. Then combat, Mote, UI, pacing and hardware gates. See tests/RENDERER.md and README.md for checks and implementation status.

## v101 checkpoint
- Phase 1 implemented: subsystem split, Vite, asset module, checkpoint fixture, diagnostics. Legacy scripts still share state. The glTF loader targets the game’s asset format.
- Phase 2 implemented: generated Sola GLBs, two detail levels, 14 joints, 12 clips, secondary motion, camera response, GPU and software skinning. Recovery plays at respawn. Hardware timing and extended motion review remain open.
- Next: Phase 3 materials on Sola and the Lowmarket ferry approach first. Use the same camera and seed for comparisons. Keep a performance fallback.

## v102 checkpoint — Lowmarket and combat
- **3 · Shading.** Packed tileable relief, cavity and roughness data, analytic environmental reflections, variable shadow filtering, directional scattering, metered exposure, coupled surface ripples and High-profile depth-contact foam. The map is procedurally baked; no general external PBR material importer, dynamic reflection capture or full volumetric simulation. Check exposure stability and GPU time on real hardware.
- **4 · Lowmarket.** The tide exchange follows the seed of the first arch. Two stopped clocks flank the open ferry lane, with illuminated bays, brass ornament, inlaid rosettes, planted kerbs and a recoverable bell keeper’s note west of the approach. Lower detail models for distant sea fans and the terminal. Software draws simplified towers. The new architectural kit is local to Lowmarket, not yet a six-sector replacement.
- **5 · Encounters.** Divers can protect a nearby ally or themselves. Ping (P) breaks the shield when the echo reaches it; a charged Tide shot also breaks through. Brassfin has a second strike that a hit can cancel. Schools alert neighbours and stagger commitments. Attack lines show locked directions. Five chapter bosses activate marked pressure columns below half health. Leave the ring or swim above its upper rim. Keep the introductory Warden's interruptible pulse distinct.
- **Validation.** Repeat the fixed-seed captures and encounter tests in tests/RENDERER.md. Compare frame times on physical GPUs and run a complete balance playthrough before treating pacing or performance as final.
- **Next.** Phase 6: Mote movement, target selection and visible equipment. Recheck guard strength against elite and pressure encounters.

## v103 checkpoint — review and The Last Crossing
- **1–5 audit.** Ready for further development, not release sign-off. The asset module and domain scripts still share runtime state. Sola uses authored clips and recovery rather than a separate death sequence. The v102 lighting and district limits above still apply. Tide shots now check the path between frames for cover. Physical GPU, animation comparisons and full balance review remain open.
- **6 · Mote.** Existing animated rig with visible upgrades, predictive escort, local obstacle steering, retrieval arcs and return, heart priority, improved healing and a rechargeable sonar interrupt against ordinary enemies. Local avoidance is not global pathfinding. Test tight spaces and elite fights over long sessions.
- **7 · Instruments.** Desktop HUD sizes, XP, reduced overlapping labels, consistent brass/enamel menus, keyboard focus and standard gamepad navigation. Verify physical controllers, small screens and long German strings. Software projection and fallback meshes simplified; no hardware frame-rate claim.
- **8 · Archive.** Journal (N) → The Last Crossing. Six optional episodes, 20 objectives. Listen, use a vent, work with Mote, race the cargo and sing at the surface. Completed steps persist; timed runs restart. Dive log uses active simulation time by chapter, not real elapsed time. No retroactive timing for old saves. Gap measures swimming without a recorded event, not subjective repetition.
- **Verification.** npm test includes tests/voyage.cjs. It moves to targets to test triggers, retries, save continuity, rewards and companion behavior; it does not measure traversal. GLES replay adds crossing-kit. Next: time a clean start to credits, annotate repeated objectives and long gaps, then tune rewards and route density. The 90–150 minute target remains unverified.

## v104 checkpoint — Open sea navigation
- Main campaign: 30 fixed offshore sites in the seeded ocean. Swim from each completed terminal to the next briefing instead of being moved there. Comms becomes the new checkpoint when activated. Lowmarket and the five existing boss arenas remain on the central city spine. The three repairs per sector may be approached in any order. The journal saves a pinned repair, or defaults to the nearest unfinished job. Original chapter and repair IDs remain stable.
- Coordinates use five metres per unit. The mission footprint spans 2.4 km east–west and 2.88 km north–south, with offshore terminals and objectives at 45–710 m depth. These are not world boundaries. The Last Crossing uses longer climbs and lateral traversals, retaining close pairs for the vent, wire and timed cargo.
- Right-drag to orbit, WASD relative to camera bearing, Space/C for vertical thrust. H or right stick click points at a target, without auto-swimming. V restores north. Press M twice for a north-up chart fitted to your position and sector. Blue markers are higher, gold lower. N selects a repair after briefing.
- Tests: open-sea.cjs samples ten seeded charts, ascent clearance, sector handoffs, saved repair selection, checkpoint reloads, all repairs and reverse travel. GLES replay covers the south-facing comms approach and two east/west repairs at different depths. These checks do not time the full campaign. Recheck travel pacing, escort difficulty and frame times on physical GPUs; software fallback remains slow.

## v105 checkpoint — Living Abyss

### 9 · Performance and diagnostics
Shipped spherical AI activation, reduced idle updates at distance, stationary collision skips, frustum checks without temporary allocations and lighter software seabed rendering. Press F8 during a dive or use I → Performance. Play for 90 active seconds; reopen Performance for average FPS, slowest 1%, p95/p99 frame times and resolution changes. WebGL adds scene submissions and estimated mesh buffer use, not total GPU memory. Results are local.

Open: repeat the same route on physical GPUs (Lowmarket surface, dive through the exchange, sprint toward a repair, turn back). Record hardware, viewport, renderer and quality; compare 1% lows and p95 against v104. Target 30 FPS sustained. The test samples your swimming, not an automated route. Software Chrome is not a hardware benchmark. Full campaign timing remains open.

### 10 · Enemy families and field records
Shipped six roles each for Directorate divers, Broken Choir whales, Red Current sharks, Inkborn cephalopods and Shoals fish. Each offshore repair has a stable pair of sentries; all 30 roles are represented. P records contacts (+15 XP once per role). I → Enemy atlas lists counters. The opening sonar sweep now reaches both a reef octopus and a reef shark. Roles share locomotion and sound sources, with silhouette, pitch, attack, timing and stat variations. Predator encounters are nonlethal between NPCs. Existing bosses remain.
Open: bespoke animation and audio passes, whale rescue alternatives and mixed-group balance testing.

### 11 · Sola and Mote
Shipped levels 1–40, retaining original early thresholds. Missions, rescues, scans and combat grant XP. I → Skill paths: Leviathan, Tempest, Resonance and Symbiosis. Four skills per path, three ranks per skill; spend 2/4/7 points in a path to unlock successive tiers. Only one path can have a finale. Rebuild refunds path ranks, not permanent core upgrades. Lost Choir remains separate. G → Bond after five pickups: select Pathfinder, Guardian, Stormlight or Resonator.
Open: localization of new English text, companion progression beyond specialties, full-playthrough XP pacing and balance.

### Verification and next work
Run npm test including tests/living.cjs for starting sonar, seeded sentry coverage, 30 attack cycles, unique scans, path prerequisites, save restoration, Mote choices and synthetic frame timing. Native GLES replay includes five family lineups. These are not end-to-end playthroughs.
Next proposed order: 12 equipment and crafting; 13 biome encounters; 14 boss redesign; 15 reputation and faction consequences; 16 endgame. Do not require grinding to finish the campaign.

## v106 checkpoint — Tide forge and field dives

### 12 · Equipment and salvage
I → Tide forge. Six blueprints in three slots. Crest trades damage against air capacity; fins trade recovery against action cost; lens extends sonar or Mote's collection radius. Crafting auto-equips the item. Switching between crafted items costs nothing. Levels are fixed, not random affixes. Common: 2 brass. Rare: 3 brass and 1 opal. Relic: 4 brass, 2 opal and 1 sunstone. Costs are incremental. New and pre-forge campaign saves start with 2 brass. Lost Choir is separate.

Sola or Mote must actually pick up the bounty. Regular enemies carry brass, elites, offshore sentries and foes of rank 10+ carry opal, and bosses carry sunstone. Supply crates add 2 brass. Gear modifies gameplay, not the character mesh. No crafting is required to finish the story.

### 13 · Habitat encounters
I → Tide forge → Field dives lists the closest unfinished site per habitat within the loaded neighbourhood. Tracking replaces any current sonar target and ends an active harbour race. P also detects sites. Enter the first ring to start.
- Ribbon gardens: pass through three rings in 22 seconds.
- Glass sponge beds: send a sonar ping from inside the blue ring.
- Ember vents: ride the lift through two more rings, or swim up manually.

Each site awards 25 XP, 3 brass, 1 opal and 1 sunstone once. Completed IDs persist. Leaving, dying, timing out or reloading resets unfinished attempts. Patrol families are weighted by habitat without changing campaign sentry IDs.

### 14 · Boss phases
Health ticks mark 50% (pressure vents) and 30% (unique final attack). In the arena the next final warning holds its position for 1.9 seconds. Avoid the discharge to expose the boss for 2.2 seconds. Rise above the Pump Foreman's vents, turn across the Collection Shark's lane, exit the Security Diver's cable layer vertically, stay in the Freight Captain's quiet centre, or escape the Mourning Maw's cross diagonally. These extend existing fights; no new boss meshes or arenas.

### Verification and remaining work
tests/foundry.cjs covers validated equipment restore, crafting costs, both collectors, one-time payouts, dive retries and all five final attacks, including damage and avoidance. Native GLES replay includes the Maw cross. Test fixtures can reposition Sola; they do not prove every generated route is comfortable or balanced. Still open: real-device frame pacing, full campaign playthrough, localization and visual gear attachments. Next: 15 faction reputation and consequences, then 16 endgame and replayability.

## v107 checkpoint — Accords and the endless deep

### 15 · Reputation and consequences
I → Accords shows signed standing from −12 to 24 for the Lowmarket Union, Open Water and the Broken Choir. The tiers are Distrusted, Unknown, Known, Trusted and Allied. Reputation is event-driven and capped:
- Repairs, rescues and harbour work build Union standing.
- First scans and field dives build Open Water standing. Defeating wild animals lowers it.
- Scanning Choir whales builds Choir standing. Attacking one costs standing immediately; defeating it costs more.

At 6 standing, Sola may pledge to one faction or remain independent. Switching or releasing a pledge is free and explicit. Union recipes cost one less brass. Open Water field dives grant four extra seconds and 10 extra XP. Choir whales remain calm until Sola attacks. A pledge releases automatically if its standing falls below 6. Distrusted Choir whales wind attacks 18% faster; Distrusted Open Water shortens field dives by two seconds. Reputation does not block the main story. Existing saves begin independent at neutral standing.

### 16 · Endgame and replayability
Publishing the ledger unlocks I → Accords → Abyssal expeditions. Each route is generated deterministically from the world seed, completion serial and Sola’s current 3D position. Marks extend laterally and vertically through the open world rather than along the campaign axis:
- Far Current: reach every mark before time expires.
- Echo Pilgrimage: enter each ring and ping with P.
- Blackwater Vigil: traverse with air capacity reduced by 30%.

Routes contain five to eight marks. Every three clears increases the tier; tier 10 is the cap. Higher tiers add marks and reduce time. The board records the best time for each route and tier. Clears grant scaling XP and forge materials, plus reputation with all three factions. Active route, remaining time, current mark, completion count, generated serial and records persist. Death, manual abandonment or timeout ends the route without deleting records. The next route always generates a new stable course.

### Verification and known limits
tests/legacy.cjs covers reputation bounds, pledge gating and release, Union discounts, Choir neutrality and provocation, legacy-save migration, postgame locking, deterministic 3D courses, all three rulesets, tier progression, records, timeout and active-route reload. Native GLES replay renders a Blackwater marker in the streamed ocean. Full automated tests retain v100 save compatibility.

This closes the planned phases 1–16 at a systems-complete browser prototype level. Remaining production work is content and polish rather than another numbered phase: translated new copy, bespoke faction NPC scenes, visible equipped gear, additional expedition objectives, real-device GPU profiling and a manually timed 90–150 minute campaign balance pass. The endgame reuses the procedural ocean and existing enemy population; it does not add a second campaign, cinematic epilogue or new boss models.

## v108 working notes — polish pass (unreleased)

- **Audio.** `bus()` now routes through a depth-aware lowpass (18 kHz above water, about 6 kHz just under the surface, about 2.4 kHz deep), a generated reverb send and a limiter. It falls back to the direct output if any node is unavailable. Verified by measuring node values in Chrome; there is no automated test for the audio graph and it has not been judged by ear.
- **Post-process.** Triangular dither (anti-banding) and edge chromatic aberration in Balanced/High only (`abyss.js`).
- **Water.** Moon glitter path at night, whitecaps on swell crests and back-lit crest glow, Balanced/High only, camera above water (`renderer.js`). Visual tuning only; no physical-GPU comparison.
- **Bioluminescence.** `drawBioluminescence()` in `water-effects.js`, material `surface.plankton` (12). Dark water only (night or depth), WebGL only, off in Performance. `tests/plankton.cjs` covers budgets, trail expiry and the disabled paths.
- **Release readiness.** Loading overlay driven by real stages (`__boot` in `index.html`), one-time error banner, theme/social meta tags, web app manifest, service worker (`sw.js`) with network-first fetching and a full precache. `tests/offline.cjs` fails if a file in `dist/` is missing from the precache list. Bump `CACHE` in `sw.js` when releasing.
- **Caching caveat.** The service worker cannot intercept requests Chrome answers from its own HTTP or memory cache. A static host that sends no `Cache-Control` header (for example `python -m http.server`) can therefore serve stale scripts after an update. Serve `index.html`, `*.js` and `*.css` with `Cache-Control: no-cache` in production, and test locally with `npm run dev` (Vite sets this).
- **Still open.** Real-device GPU and Safari/Firefox profiling, touch-control verification on a physical device, PNG icons for installability and the 90–150 minute balance pass. (German strings for the loading screen and error banner are done.)

### v108 additions (swells, wildlife, German)
- **Swells.** One amplitude table, `swellAmp` in `water.js`, now drives the JS `swell()`, the vertex shader, the fragment shader's waterline and the terrain culling bound. Long swells are about twice as tall; troughs and crests are shaded by true swell height. Change the three numbers to retune; do not edit the shaders separately.
- **Wildlife.** `drawOpenWaterJellies()` (`water-effects.js`) places drifting jellyfish on a hashed grid, independent of world generation. A deterministic third of the open-water schools are large shoals (up to 24 fish, `swimShoals` in `actors.js`). `tests/wildlife.cjs` covers placement, budgets and disabled paths.
- **German.** The dictionary in `ui.js` grew from about 530 to about 940 entries (translated in parallel batches, then merged and validated). `page()` now runs `localizeTree()` over dialog pages, so menus built from raw English (Accords, Skill paths, Atlas, Tide forge, Field dives) are translated. The phrase matcher only applies word boundaries where a key starts or ends with a letter, so fragment keys such as `' per rank.'` work. The game defaults to German when the browser language is German and no setting is saved; an explicit saved English choice is honoured. The loading screen, error banner and the Lost Choir tag are localized. `tests/german.cjs` rejects duplicate or whitespace-mismatched keys.
- **German limits.** Translations were written by language models and have not been reviewed by a native speaker. Coverage was checked by opening every dialog page in German and listing English text that remained; HUD toasts and rarely triggered messages were not exhaustively checked. Terms: Directorate is "Direktorium" (matching the older entries).

### v108 image sharpness pass
- **Resolution.** `resize()` in `loop.js` now renders Balanced at the display's native density (Retina 2x) within a 4.2 MP budget, and High at no less than 1.5x (supersampling, also on 1x displays) within 7.5 MP. Before, Balanced was capped at 2.07 MP, which meant about 1.26x on a 1440x900 Retina window and a visibly soft upscale. Performance stays near 1x. The adaptive scaler still lowers `renderScale` if frames run long, so a slow GPU trades resolution for frame rate instead of stuttering.
- **Textures.** Surface relief map 128 to 512 texels (`reliefSide`), keeping the same world-space slope and roughness statistics; mineral volume 32 to 64 voxels per tile (`mineralWidth`); 8x anisotropic filtering on the relief map. Startup cost about 45 ms.
- **Post.** Contrast-limited sharpening (4 taps, clamped to avoid halos) after the edge anti-aliasing and lens fringing, Balanced and High only.
- **Measured (headless Chrome, emulated 1440x900 at 2x):** Performance 1327x829, Balanced 2592x1620, High 2880x1800, all 60 FPS (GPU 3.9 / 10.2 / 8.8 ms). Not measured on physical GPUs or other browsers.
- **Divers.** The Directorate diver (`drawEnemy` in `actors.js`) is rebuilt as an atmospheric diving suit: riveted brass helmet with front and side portholes and a crown lamp, collar ring, breastplate, corrugated canvas suit with knee pads, belt with weight pouches, twin back tanks with valves and hoses, gauntlets, weighted boots and a salvage tool. It keeps the existing animation hooks (kick cycle, arm reach on wind-up and strike, hit flash, death roll). Distant divers drop the small details. About 62 GPU primitives near, 35 far; ten divers on screen measured 60 FPS. `tests/diver.cjs` covers poses, finiteness and budgets. Sharks, orcas, octopi and fish were rebuilt later in v108 (see below); whales other than the orca and the dolphin keep their original builds.

### v108 score and predators
- **Music.** The game has an original composed score. `dist/src/score.js` holds the notation (themes, counter-melodies, harmony, orchestration, dynamics for 8 cues and 3 stingers) plus a harmoniser (Viterbi SATB voice-leading that forbids parallel fifths and octaves). `dist/src/music.js` performs it with about 25 synthesised instruments and an adaptive controller: it picks a cue from the game state (menu, city, surface, deep, Lost Choir, danger, boss, victory), changes cues on bar lines with a crossfade, layers tracks as danger rises, rests in silence between plays, and fires stingers (discovery, level-up, death). Unifying idea: Sola's longing, D E F A rising and A G E falling, appears in every cue; Mote is a bell call, A D E A. `npm run score` exports MIDI, MusicXML and a cue sheet to `score/`; `musRenderCue()` renders any cue offline. An independent music-theory review found and drove fixes for a dynamics bug, an octave-leaping walking bass, string/piano clashes, parallel fifths between voice and cello and a clash in the final chord. Tests: `tests/score.cjs` (composition lint) and `tests/music.cjs` (engine). The mix was calibrated from per-instrument stem loudness. Not judged by ear: tell me what to change.
- **Sharks and orcas.** `predatorBody` now subdivides the lofted profile with a Catmull-Rom spline and shades with analytic normals; fins are real swept blades (`finBlade`, quad strips) instead of cones; swept pectoral fins; smaller eyes with amber rims; cooler palettes; the orca keeps its white eye patch. About 580 to 630 polygons near, roughly half that at distance; a crowd of 12 predators and divers measured 60 FPS. `tests/predator.cjs` covers geometry, normals and budgets. (Octopi and fish were rebuilt after this; see the next bullet.)
- **Octopus and fish.** `fishModel` (`world.js`) now lofts the body with a Catmull-Rom spline and analytic normals (it passed none before, so every polygon was flat-shaded), 26 to 30 sides up close, real blade fins via `finBlade` (dorsal, anal, forked swaying tail, swept pectorals; see `FISH_FINS`) instead of pyramids. The octopus (`actors.js`) has a swept-back mantle flowing into a head, eyes with horizontal slit pupils under a brow, a siphon, chromatophore patches, eight long tapering arms with curled tips and suckers, and webbing between the arm bases. About 570 polygons per fish up close, roughly half that at distance; a mixed crowd of 14 measured 60 FPS. `tests/creatures.cjs` covers geometry, normals, LOD and poses. The anglerfish's jaws and the dolphin are unchanged.

### v108 release chores and gear
- **Icons.** `icon-192.png`, `icon-512.png` and maskable variants (full-bleed, art in the safe zone) are rendered from `fluke.svg`, listed in the manifest and precached; `index.html` links an apple-touch icon. `CACHE` in `sw.js` is now `beluga-v108-1`.
- **Visible gear.** `drawForgeGear` (`foundry.js`, called from `drawPlayer`) draws the worn item on Sola: Breaker tooth is a swept horn on the melon, Diving bell a brass dome with lamp and hose on the back, Ribbon blades flat pennants trailing from the pectorals, Slip vanes swept blades along the peduncle, Listening glass a flared horn and lens each side, Beacon prism a cut gem on a chain. Brass is constant; inlays take the grade colour (brass, opal, sunstone) and their count follows the level. `drawMoteLens` shows the worn lens (ring or gem) on Mote. Reduced-motion switches off the sway. Checked by eye in Chrome from the default trailing camera, Tide suit only; the armoured suits and front or side views have not been reviewed. `tests/foundry.cjs` checks that each item draws, scales and disappears in the Lost Choir.
- **Mote Relay.** A fourth Abyssal expedition: a normal timed route, but a mark only counts when Mote is within 7 m (`moteRelayRadius`). The prompt shows "Wait for Mote" when it lags. It pays one extra Open Water standing. Records are kept per kind and tier, and saves with kind 0-2 load unchanged. German strings added.
- **Tests.** `music.cjs` no longer fails intermittently: the post-fight rest is 6-12 s after the next bar line, and the bound now allows for that bar.
- **Silent foley fix.** The title-screen audio unlock (`music.js`) can create the ambience while `mode` is still `menu`, which created the foley gate (`ambience.gate`) closed; some start paths (title screen, then "Continue campaign") never reopened it, so dash, attack, water and enemy sounds were silent while the music (which bypasses the gate) still played. `oceanVoices()` in `audio.js` now reopens the gate whenever the game is in play. Verified in Chrome: gate 0 before, 1 after on that path. There is no automated test for it.
- **Shift dash sound.** The `dodge` foley is now a swish: a noise band that sweeps up (600 to 2300 Hz) and falls away (1900 to 450 Hz) over a soft body thump and three bubble blips, at about 1.6x its old level. New `swish` texture in `makeFoley`. `tests/foley.cjs` checks that every foley design builds and that the dodge is audible, short and swelling. Judged by measurement only, not by ear.
- **Combat sound.** Hits, kills and damage taken had only a filtered-noise whoosh, a few triangle beeps or nothing. New foley designs: `impact` (body thump and splash), `impactHeavy` (3+ damage or a finishing blow), `guardClink` (blocked hits on shielded targets), `defeat` (falling groan, thump and bubbles; louder for bosses) and `hurt` (Sola taking damage). Wired in `hit()` and `defeat()` (`combat.js`) and `damage()` (`campaign.js`). Levels were set by measurement against the existing attack sounds and checked live in Chrome (each fires once, no console errors); not judged by ear, so tell me which feel too loud or quiet.
- **Gate fix kept honest.** The gate reopening now lives in `syncGate()` (`audio.js`) and `tests/foley.cjs` covers it: closed on the menu, open in play, closed when muted.
- **Fuzz test.** `tests/fuzz.cjs` plays seeded random sessions (keys, hits, damage, teleports to the objective and across the map, pauses, save/load round trips, random gear, a software-render pass every 75 frames) and fails on any exception or non-finite position, health, stamina, breath or enemy state. The suite runs 27,000 frames; `FUZZ_FRAMES=70000` ran 210,000 frames (about an hour of game time) without a failure. This is state robustness only: it does not judge balance, and the render pass uses the software path with a stubbed canvas.
- **German.** Scanned every `announce('...')` literal in `src/`, `choir.js`, `abyss.js` and `mote.js` against the dictionary; one was missing (frame test toast) and is added. Dynamically built strings are not covered by that scan.
- **Finding Ollo.** The crab who gives the Breaker suit was always at (49, 37, -6) on the eastern ridge, a small dark figure on a stilted platform in dark water. I could not reproduce a code regression (the objective, compass and distance all point to him). While he is the active objective he now carries a lantern that grows with distance, and he is drawn out to about 450 m instead of 180 m.
- **Still open from the list above:** real-device GPU and browser checks, ear and eye review (score, German), the 90-150 minute pacing pass, bespoke faction scenes, environment kits beyond Lowmarket, the primitive art on the dolphin, non-orca whales, Mourning Maw and Sola's own mesh, and the `Cache-Control: no-cache` hosting setting.

## v108 status at a glance (unreleased)

**Done in v108**
- Image: native-resolution rendering (Balanced) and supersampling (High), 512² surface relief, 64³ mineral volume, anisotropic filtering, sharpening, dithering, edge fringing.
- Water: taller long swells shaded by true height, moon glitter path, whitecaps, crest glow, bioluminescent plankton.
- Life: drifting jellyfish in open water, large shoals; rebuilt divers, sharks, orcas, octopi, barracuda, piranha (smooth bodies, blade fins).
- Sound: depth-aware master chain and limiter; an original composed score (8 cues, 3 stingers, adaptive engine); Music volume setting; MIDI, MusicXML and cue sheet export (`npm run score`).
- Release readiness: loading screen, error banner, offline cache (service worker), web manifest, social meta tags.
- Language: German dictionary about 940 entries, dialog pages translated, German default on German browsers.
- Tests: 19 suites (`npm test`), including new ones for offline cache, plankton, wildlife, German, divers, score, music engine, predators and creatures.

**Still open**
1. Real-device verification: physical GPUs, Safari and Firefox (the adaptive resolution scaler is the safety net on slower machines); touch controls on a physical device.
2. Ear and eye review by a person: the score's mix and mood, and the German text (model-written, not reviewed by a native speaker).
3. The 90–150 minute campaign balance and pacing pass, and the full-campaign timing (roadmap items 8 and 9).
4. Content that needs authoring: bespoke faction scenes, more environment kits beyond Lowmarket, more expedition objectives beyond the four now in.
5. Art still on the original primitive builds: the dolphin, non-orca whales, the Mourning Maw's jaws, Sola's own mesh and the other sector bosses' arenas.
6. Release chores: PNG icons and `CACHE` bump (done), serve HTML/JS/CSS with `Cache-Control: no-cache`, regenerate `CHECKSUMS.sha256` (done at the end of the v108 pass), remove the stale `~/Downloads/beluga-music-preview.wav` from the earlier generative music.
7. Rendering stack: WebGPU backend was considered and deliberately not started (WebGL2 reaches 60 FPS with large headroom); revisit only if profiling on real hardware shows a CPU-bound or compute-bound case.


## v108 parallel pass (unreleased): opening, fidelity, sectors, pacing, air

Four agents worked in parallel on separate files; the orchestrator then ran the full suite. Nothing below was judged by ear, on a physical GPU, or in a timed playthrough.

### First five minutes
- **Opening.** A 6.6 s skippable cinematic on a fresh voyage only (menu to play, xp 0, no chapter): camera sweep, letterbox bars, "Lowmarket" title card with a first line. Any key, click or movement skips it. Reduced motion replaces the sweep with a 3.6 s fade. `cinema`, `feel` and `coach` live at the end of `presentation.js`; `session.js` starts and ends it; `engine.js` holds the camera offset and a slight dash pull-back.
- **Feel.** `hit()` calls `feelImpact`. Hit-stop (about 0.04-0.09 s) scales the update `dt` in `loop.js`; canvas punch, bubble bursts on hurt and dash, hurt vignette, pulse at 1 health, gold flash on pickups and healing, level-up ring. Reduced motion removes hit-stop, punch and pulses.
- **Coach.** One-shot hints (first goal and controls, course marker, dash, first hunter) in `#coach`, only while xp is under 30, no chapter is active and no dialog is open.
- **Sound.** New foley `titleSwell` and `levelRing`; the title card fires the `discovery` stinger. Test stubs have no `setTimeout`, so the new code runs on game time only.
- **Checked in Chrome:** cinematic, skip, coach hints. **Not checked:** hit-stop, punch, hurt and level-up overlays, every sound, touch layouts. German copy is model-written.

### Visual fidelity
- **Sola GLB v2** (`tools/sola.cjs`, `npm run model`): 17k high and 3.5k low vertices, melon with brow, neck crease, longer dorsal ridge, layered eye, notched upturned fluke, warmer belly.
- **Dolphin:** melon and beak profile in `fishModel`, `dolphinFins()` in `actors.js` (blade dorsal, paddle pectorals, notched two-sided fluke); 745 polygons near, 73 far.
- `tests/cetaceans.cjs` guards both budgets and normals. Gotcha: lofted patches that collapse to a point need a non-zero ring radius or normals come out zero.
- **Still primitive:** Mourning Maw jaws and the pilot and sperm whale accessory shapes in `fauna.js` `wildShape`. No clear in-game dolphin close-up was captured.

### Sector identity
- Smooth position-based grade (hue shift plus light multiplier) from a six-entry `sectorKits` table in `world.js`, eased by `updateSectorGrade`; new `sectorFog` and `sectorLight` uniforms in `renderer.js` (underwater only; `swellAmp` untouched). Lowmarket stays near neutral.
- One signature prop per sector at 0-2 per chunk from an independent hash (`sectorProps`, `drawSectorProp`): pressure tanks, habitat pods, lattice relay pylon, container and crane stack, half-buried vault door. Seeded landmarks and mission coordinates are unchanged. Props are decor only, no collision. The city spine (|x| < 58) has the grade but no props.
- `tests/sectors.cjs`. **Screenshots only for Pump Exchange and an early Habitation view**; Cable Yard, Freight Transit and Directorate Vault tints were tuned but not reviewed on screen. Sector fauna not done.

### Pacing and discoveries
- `npm run pacing` (`tools/pacing.cjs`) loads the real scripts, walks the objective coordinates at 9.6 u/s (1 unit = 5 m) and adds named dwell-time constants. **A model, not a playthrough.** Typical first completion about 51 minutes (about 24 fast, 69 slow) against the 90-150 target. Swim time is 2-3 minutes per sector and the longest event-free gap is already 20-30 s, so the shortfall is content, not travel.
- **Sea logs** (`crossing.js`): 20 authored discoveries, four per sector, on the long legs of the main route. Kinds: log (E to play), echo (ping within 20 units reveals a cache), listen (hold still 2.5 s), lamp (Mote waits beside it). Rewards use existing XP, brass, opal, pearls, Air Pearl on every second lamp, reputation, plus +2 sunstone and +60 XP for all 20. Progress is `log/N` in `oceanHistory`; old saves load with an empty archive. Journal lists them with "Track nearest". `tests/discoveries.cjs`. Marker drawing not yet checked on screen.
- **Next:** authored set pieces, encounters and mechanics per sector to close the length gap, then a timed playthrough.

### Air
- Full lungs now last at most **5 minutes** under water. `airCapacitySeconds()` (`engine.js`): base 180 s, Diving bell and Deep lungs scale it by 15% per level and rank, capped at 300 s; Blackwater expeditions take 30% off the capped value. The HUD countdown (`world.js`) uses the same function. Before: base 480 s, uncapped upgrades (up to about 900 s). Refill at the surface is unchanged (about 4.5 s). `tests/air.cjs` measures the drain through the real update loop.
- Open: whether 3 minutes is the right base for deep offshore legs (up to 710 m). Needs play feel; Air Pearls and surfacing now matter much more.

### v108 round two: map, life, grade, health, face (unreleased)
Three agents worked in parallel on separate files, then the orchestrator integrated and ran the full suite (`npm test`). Same caveats as before: nothing audio was judged by ear, no physical GPU, no timed playthrough.

- **Health.** New voyages start with 10 health (`baseVitality` in `session.js`). `damage(source,amount)` takes an amount; `strikeDamage()` (`tactics.js`) prices a hit by the attacker: rank 1-2 foes cost 1, rank 3-6 cost 2, rank 7+ and elites 3, bosses 4, boss shock waves 3, unranked projectiles 1, drowning 2 per tick. Hearts heal 2 (Mote with guard training 3), Salves 4, glowstars 1. The low-health pulse and Mote's heart priority use 25% and 30% of the bar. Reef Charm and Pressure Lining checks are offset by `baseVitality-4`, so their costs are unchanged. Upgrades still add +1 each, which is a smaller relative gain than before: a candidate for tuning. Old saves are lifted by +6 when `healthScale` is missing (`persistence.js`), keeping their upgrades. The Lost Choir keeps the shared default of 1 damage per hit but now starts on 10 health, so it is easier than before. `tests/health.cjs`.
- **Map.** Titled "Map" (German "Karte") with a subtitle for the mode. The old text line ("Contours every 25 m · Mint: mission · ...") is now an icon key plus a "25 m contours" note. The sector chart (second M press) is an archival plate: six coloured sector regions, fog of war that fills as Sola explores (saved as a hex `chart` field; old saves are seeded from story progress), city spine and harbour, repairs, seals, boss arenas, sea logs, field dives, route line, compass, 500 m scale bar, sector ledger and depth profile. Static layers are cached by fog version, sector and language. Open: hover tooltips, zoom, narrow and touch layouts. Coach hints are hidden while the chart is open. `tests/chart.cjs`.
- **Sector life and sound.** `drawSectorLife()` (`water-effects.js`): rays over the Pump Exchange, lantern shoals in Habitation, coiled eels at the Cable Yard, walking crabs and scavenger schools in Freight Transit, tube worms and pale fish at the Vault. Stateless, hashed per cell, capped at 150 primitives, off in Performance, economy and software fallback. Five drone beds crossfade by sector weight and depth (`audio.js`) plus five one-shots. `tests/ambient.cjs`. None of it has been seen or heard in a full session.
- **Maw and whales.** Mourning Maw jaws (hinged lofts, open on the wind-up, fangs) and the sperm and pilot whale heads are lofted (`loftPart`, `mawJaws`). `tests/maw.cjs`. Other whales remain primitive.
- **Sector grade.** The Vault was a flat pink wall; it is now a cold, desaturated slate violet. Props cluster into districts: up to 2 satellites per main prop at 0.55-0.8 scale, up to 6 per chunk; habitat pods have lit bands and hatches. Open: depth-dependent god rays, shallow caustics, parallax marine snow and the absorption curve were not started; Habitation, Cable Yard and Freight need another look.
- **Sola's look.** A first cartoon attempt (big outlined eyes, blush, long smile) was rejected on sight. The shipped version keeps her small black eye and makes the head closer to a real beluga: a rounder melon that bulges forward over a short, blunt beak, with a step between them (profile rows in `tools/sola.cjs`). The body is a clean white belly over a soft blue-grey back (`bodyColor`, body patch only). Individual marks: a grey-blue saddle behind the shoulders, three pale scars across her left flank, a dark freckle patch on the right of the melon and a smudge at the right flipper root; with her red scarf they make her recognisable. Regenerated with `npm run model` (17,048 high / 3,496 low vertices). Checked in Chrome from both sides and a three-quarter view; front view, forge gear attachments (Breaker tooth, Listening glass), a close view from below and the software fallback were not rechecked. Marks are baked into vertex colours, so they are soft at this mesh density.

### v108 round three: atmosphere and sector looks (unreleased)
- **Atmosphere** (`water.js` `atmosphere` table, post shader in `abyss.js`, Balanced and High only, `level()` 0 / .68 / 1 by profile): four world-locked marine-snow shells with parallax (drift with the current, freeze under reduced motion); a wavelength-dependent absorption curve (red fades first, then green, deep water goes blue-black below 14 units of depth, bright and emissive pixels protected, `sectorFog` and `sectorLight` untouched); god rays fade with depth and brighten slightly in lit shallows. Caustics were already depth-faded and are unchanged; there is still no swell-modulated caustic strength. `tests/atmosphere.cjs`. Seen on screen as stills at 12 m and 65 m depth plus daytime sector views; parallax in motion, High and Performance profiles and GPU cost are unchecked.
- **Sector accessories** (`world.js`, `scenery.js`): 11 new prop kinds from a second hash stream, clustered on the main prop (`kelp` and `valve` for Pump Exchange, `lantern` and `walk` for Habitation, `dish` and `mast` for Cable Yard, `stack` and `gantry` for Freight, `column`, `chain` and `gate` for the Vault), up to 9 props per chunk, lamps and beacons as emissive points. Per-sector sand, rust and slate seabed and rock tints (`seabedMul`, `sectorTint`, cached per 16-unit cell). `tests/sectors.cjs` covers budgets, tints and a draw smoke test per kind.
- **Review by eye (daytime, Balanced):** Freight Transit and Cable Yard read well (deep blue with shafts, violet with cables and pylons). Habitation was a muddy olive with flat mustard slabs; its orange tint was cut from amt .74 to .52 (tint `[1.5,1.0,.72]`) and its seabed multiplier from `[1.38,1.1,.78]` to `[1.2,1.06,.88]`, which gave a cleaner teal. Other seabed multipliers were softened the same way.
- **Open:** at about 450 m the Habitation pods still read as mossy grey-green boulders with a small lit hatch; the depth absorption and sector grade swamp their cream shell and orange band even after brightening the palette. Next options: raise the emissive share of the band and portholes, or exempt props from absorption. The lantern looks oversized at close range, and the valve scale and walkway orientation were not checked. Pump Exchange, the Vault and the other accessory kinds were not reviewed after this round. Only one night-time and one daytime pass were made.

### v108 round four: islands, ambient kills, ability bar (unreleased)
- **Island flora** (`world.js` `islandFlora` / `drawIslandFlora`, `tests/flora.cjs`): palms, oaks, pines, bushes, flower patches, and oil-drum camps (barrels standing or fallen, crates, logs) replace the cone trees. Placement is lazy, cached per island, uses its own seeded stream (original landmarks, missions and recorders do not move) and is LOD-gated by camera distance.
- **Killable ambient creatures** (`water-effects.js` `strikeAmbient`, `weapons.js`, `tests/ambient-kill.cjs`): open-water jellyfish and Pump Exchange rays die to melee and Tide shots. No XP, reputation, loot, atlas or scan credit. Kills persist in `oceanHistory` as `ambient/...` ids and do not reset on respawn. Not verified by eye or ear. Follow-up: make eels and crabs killable the same way.
- **Ability bar** (`presentation.js` `abilityList` / `abilityTick`, `#abilityBar`, `instruments.css`, `tests/abilities.cjs`): P Echo, F weapon, Shift Slip, R Surge and Q Suit (only with a second suit) sit under the vitals box with ready / cooling / low-stamina / active states and a cooldown sweep. Hidden outside play, in the Lost Choir and on touch devices. The local map moved down to `top:208px`.
- Cache is `beluga-v108-5`.

## Session summary, 2026-12-23, and plan (unreleased v108)

**Result of the day.** Everything below is in the working tree, covered by `npm test` (32 suites, exit 0) and cache `beluga-v108-5`. It is not released: `build/` is stale, so run `npm run build` first.

| Area | Result | Checked |
|---|---|---|
| First five minutes | Opening cinematic with title card, coach hints, game feel (hurt vignette, hit-stop, punch) | Browser |
| Air | 3 min base, 5 min ceiling with any upgrades (`airCapacitySeconds`) | Test, browser readout |
| Health | 10-point bar, rank-scaled damage (1 for early mobs, up to 4 for bosses), old saves lifted by +6 | Test, browser |
| Map | Called "Map", legend explained, sector chart with fog of war saved in the save file | Browser |
| Sola | Realistic beluga head, small black eyes, white belly, markings (`tools/sola.cjs`), dolphin rebuilt | Browser (side and three-quarter views) |
| Sectors | Five sector kits, tints, props, 11 accessory kinds, life per sector, audio beds | Browser (Cable Yard, Freight Transit, Vault) |
| Atmosphere | Marine snow, depth absorption, god-ray fade | Test, browser |
| Pacing | 20 sea logs, `tools/pacing.cjs` model | Test |
| Islands | Palms, oaks, pines, bushes, flowers, oil-drum camps | Browser |
| Ambient kills | Jellyfish and Pump Exchange rays die to melee and Tide shots, no XP, saved | Test only |
| Ability bar | P, F, Shift, R (and Q) with ready / cooling / low / active states under the vitals box | Test, browser |

**Not verified.** Sound and hit-stop by ear; pods at depth; the ambient kill animation; the Mourning Maw and whale heads in play; the front view of Sola's face and forge gear on the new head; High and Performance quality; any physical GPU, Safari or Firefox; touch devices; the German text (model-written).

**Known problems**
- Habitation pods read as grey-green boulders at about 450 m, and the lantern prop looks oversized.
- The campaign is about 51 minutes by the pacing model (24 fast, 69 slow) against the 90–150 minute target.
- Upgrades add +1 health each, a smaller gain on a 10-point bar. The Lost Choir now starts on 10 health with 1 damage per hit, which makes it easier.
- Island terrain texture is blotchy green (older issue).
- A ray can be killable on a frame where the sector-life budget skipped drawing it.

**Plan, in order** (superseded by the 2026-12-24 plan update at the end of this file)
1. **Release check.** Run `npm run build`, play from the menu to the first boss in a real browser, and listen to the sound changes (hit-stop, kill foley, score).
2. **Campaign length.** One authored set piece per sector (an encounter plus a story beat), then re-run `tools/pacing.cjs` and aim at 90 minutes for a typical first run. This is the largest gap to the AAA goal.
3. **Combat tuning.** Rebalance upgrade steps and Lost Choir damage for the 10-point bar. Optionally make eels and crabs killable like jellyfish.
4. **Look.** Habitation pods and lantern, island terrain texture, a High-quality pass.
5. **Devices and language.** Test on a physical GPU, Safari, Firefox and a touch device. Have a native speaker review the German text.

### v108 round five: open-sea ecology, structures and surface life (unreleased)
Plan, scope and agent split were agreed with the user on 2026-12-24 (enemy count must stay as is or grow by at most 50%). Cache is `beluga-v108-6`.

- **Open-sea ecology** (`dist/src/ocean.js`, called from the end of `oceanChunk()` in `world.js`). Own hash stream (`oh()`), so the sequential roll stream in `oceanChunk` and every seeded find, rock, pack, witch, pod and dive stays byte-identical. `tests/ocean-gen.cjs` hashes 685 chunks over 5 seeds against `tests/ocean-gen.baseline.json` (regenerate only on purpose: `node tests/ocean-gen.cjs --write-baseline`).
  - **Zones** (value noise, 224 and 288 unit cells, about 45% open water): Hunting ground, Kelp forest, Wreck field, Vent field. The HUD zone label appends the name (`zoneLabel`, German entries in `ui.js`).
  - **Enemies:** base packs untouched. Hunting grounds add a mixed pack (leader plus escorts of another family, sometimes an elite leader at rank +6, 3-5 hunters, a second pair 30% of the time); elsewhere a lone roamer 15% of chunks. Measured +23% to +38% enemies in open water (`eco/` ids, respawn with the other roaming mobs on retry). Enemy AI already sleeps beyond 33 units and throttles beyond 18, so no extra sleeping logic was needed.
  - **Structures** (`chunk.structs`, about 0.3 per chunk): spires, arches, wrecks, sunken subs, whale bones, vents with plumes, pipelines, kelp forests and glow beds (bioluminescent stalks). Up to eight placement attempts each, kept clear of city lots, mission sites, pods, dives, rocks, base enemies and finds. Wrecks and subs hold a salvage locker (`kind:'salvage'`, id `wreck/...`, brass, opal, sunstone, pearls, XP, reputation); lockers show up in echo pings and the chart. Colliders live in `oceanSolids` (checked in `blocked()`); pipes, bones, kelp and glow beds are decor only.
  - **Terrain strata** (`strata()`, `scenery.js`): cliff faces take the habitat rock with banded sediment, flats get mottling and ripples. Colour only; seabed heights are untouched.
  - **Horizon chunks** skip ecology (`oceanChunk(cx,cz,true)`).
- **Surface life** (`dist/src/surface.js`, `tests/surface.cjs`): drifting flotsam (crates, message bottles with 8 drift notes, lifebuoys), weather buoys that reveal the sector chart and list sea logs, and island tide pools (Kelp Salve, pearls). Stateless hashed cells, ids `surface/...` in `oceanHistory`, collectible at the surface only, reduced-motion safe. Not done: ghost nets, bait balls and gulls, vessels, storms.
- **Measured** (Chrome, Balanced, macOS GPU, headless 30 FPS rAF): frame CPU 0.9-1.1 ms with 12-16 structures in view, `drawStruct` 0.006-0.045 ms per frame, GPU about 3.5 ms. Generation is not a bottleneck (5 ms for a cold 25-chunk fill, under 1 ms per chunk-border crossing).
- **Seen on screen:** wreck, vent, arch, kelp forest, flotsam bottle (pickup, prompt, drift note, once only) and buoy. **Not seen:** spire close-up, sunken sub, bones, pipeline, glow beds, tide pools, the salvage locker prompt, night view, High and Performance quality, Safari and Firefox, any sound. Every open-sea structure sits at 420 m or deeper (the seabed is that deep offshore), so depth absorption makes them dark; the porthole lamps, vent caps and glow beds are the emissive accents.
- **Open:** ghost nets, bait balls, vessels; habitat pods and lantern look (round three note); island terrain texture; time-of-day dependent ecology (not done to keep generation deterministic); structures only exist inside the 5x5 streamed window (about 160 units), not on the horizon.

## Plan update, 2026-12-24

**User requests since the last plan**
1. Go ahead with the proposed scope, but **do not reduce the number of enemies in open water: keep it or raise it by up to 50%.** This is a standing rule for any later generation or balance change (measured after round five: +18% to +38%).
2. **Fan out subagents** for parallel work. Done in round five: one agent built the surface features, one reviewed the new code, one wrote the structure tests, while the main session did generation, terrain and browser checks. Keep doing this for independent files; keep browser checks in the main session (one shared Chrome page, background tabs get no rAF).

**Status of the agreed scope**
| Item | Status |
|---|---|
| A. Generation guard (`tests/ocean-gen.cjs`, baseline file) | Done |
| B1. Ecology zones and HUD label | Done |
| B2. Mixed packs, elite leaders, roamers (+18% to +38% enemies) | Done |
| B3. Seabed structures, wreck salvage, colliders | Done; spire close-up, sub, bones, pipeline and glow beds not seen on screen |
| C. Terrain strata and bioluminescent glow beds | Done; strata seen, glow beds not seen |
| D. Performance | Measured, no change needed (enemy AI already sleeps beyond 33 units) |
| Surface: flotsam, weather buoys, tide pools | Done; flotsam and buoy seen, tide pools not seen |
| B4 city variety, ghost nets, bait balls and gulls, vessels | Not started |

**Next, in order**
1. **Look at what was not seen:** spire, sub, bones, pipeline, glow beds, tide pools, the locker prompt, a night pass, and High and Performance quality. Fix whatever reads badly (deep structures are dark; add emissive accents if needed).
2. **Release check:** `npm run build`, play from the menu to the first boss, listen to hit-stop, kill foley and the score, test on a physical GPU, Safari, Firefox and touch.
3. **Campaign length:** one authored set piece per sector, then re-run `npm run pacing` (about 51 minutes against the 90-150 target). This is still the largest gap.
4. **Open-sea follow-ups** (delegate in parallel): city layout variety and ruined variants (separate hash stream, ports already on the chart must not move); ghost nets, bait balls and gulls; vessels; structures on the horizon beyond the 5x5 window.
5. **Combat tuning** for the 10-point health bar and the Lost Choir; optionally make eels and crabs killable. Re-check enemy density after any change (rule 1 above).
6. **Look:** Habitation pods and lantern, island terrain texture.
7. **Language:** native review of the German text.

### v108 round six and seven: lighting, controls, islands, graphics overhaul (unreleased, 2026-12-24)
Cache is `beluga-v108-7`. `npm test` runs 38 suites, exit 0. Checked in Chrome (Balanced, macOS GPU) on frozen copies of dist/ (Vite reloads while agents edit).

**Lighting and post** (`renderer.js`, `abyss.js`, main session)
- Hemispheric ambient; explorer fill light around Sola below about 100 m (skips Sola via `actor` 15/1, water, particles, emissive) with a GGX-like wet sheen; cool downwelling rim; far-field rock banding beyond 48 units; stone algae only below the waterline.
- Post: near-field colour (red/gold kept within about 30 units at depth), mid-frequency clarity, vibrance, eye adaptation up to 1.24, distance softening (depth-of-field style, 34-92 units underwater, 120-420 above), a third wide bloom lobe. All gated on `glow` (off in Performance).
- `triangulate()` accepts per-vertex colours (`f.colors`); instanced stone spheres use real (lumpy) normals.

**Controls and UI**
- T = tail whip (`combat.js` `tailWhip`, 3.6 units, 2 damage, knockback strongest behind, splash, `whip` foley, 14 stamina, 1.1 s cooldown, vertical fluke lash via `whipLash` in `rig.js`, `tests/whip.cjs`). L is the only lock key (lock, cycle, release). Gamepad button 15 now whips.
- F: normal Tide shot reach 10 units (50 m); charged about 69 m.
- HUD keeps only Pack. Esc opens the pause menu, now styled like the title screen (cover art, title, ornament) with Journal and Help entries. Ability bar sizes to its content (five slots).

**World and art** (subagents)
- Islands (`world.js` `islandCell`): 48 segments, 23 rings, reef-wall flank with spurs and grooves, clean beach rings (colour per quad), rounded dome land (max about 45 degrees), smooth normals, `island.bounds` (also used by city-lot exclusion). Underwater the full mesh is kept to 120 units. `ocean-gen` baseline regenerated with user approval: enemies unchanged (1277 base, 220 eco), structures 235 to 217.
- Trees (`world.js` flora): curved ringed palms with folded drooping fronds and coconuts, forked broadleaf with clump canopies, three-layer jagged pines, clumped bushes, wind sway.
- Primitives (`renderer.js` helpers): `tower()` as smooth instanced foot/belly/lip pieces, new `crag()`, sphere LODs 6/16/32 with a lumpy stone sphere, more tube sides. Structures (`ocean.js`): eroded spires and arches, listing wreck hull with ribs, proper sub, curved rib cages, crag vents; accents kept.
- Terrain (`scenery.js`): smooth seabed normals, 16x16 coarse cells, per-vertex `bedTone` colours, split steep tiles (`terrainPatch`), escarpments with ledges and cracks, clustered boulders, rounded ruins and debris, curved kelp, smaller lantern. `tests/seabed.cjs`.
- Offshore cities (`world.js` `drawCities`): five styles (art-deco setback, chamfered tower, rotunda, gabled hall, ruin), framed windows with about 32-50% lit and slow flicker, algae, kelp, pipes, cables and footbridges. `tests/cities.cjs`.
- Sola (`tools/sola.cjs`, GLBs 2.25 MB / 0.49 MB, `rig.js`, Sola shading in `renderer.js`): melon and short beak, smile line, lidded eyes with catchlight, neck folds, dorsal ridge, paddle fins, notched flukes, woven scarf with knot and striped tails, wrap/translucent skin, secondary motion (head roll, fin banking, scarf flutter). Eye centre is hard-coded in the shader to match `EYE` in `sola.cjs`.

**Open, in order**
1. **Island seamount profile:** from shallow water the flanks still read as tall flat cyan walls because the base only widens from 0.78 to 1.32 times the radius over 150 units (nearly a cylinder). Needs a much wider sloped base; that changes generation near islands again (new baseline, likely fewer structures) and must avoid overlapping neighbours.
2. **Visual checks not done:** whip lash in motion, Sola eyes/scarf close-up in deep water, rotunda portholes and gable roofs, Lowmarket `building()` facades (not yet reworked), High and Performance on the new geometry, frame time on a physical integrated GPU (sphere tiers are now 256/1024 triangles).
3. **Release check:** `npm run build`, menu to first boss, sound by ear, Safari, Firefox, touch.
4. **Campaign length:** one authored set piece per sector (about 51 minutes against 90-150).
5. City colliders are up to 0.4 units outside the visible rotunda and set-back walls; pipes and bridges have none. Escarpment rocks still use one colour per face.
6. German text review.

## Player feedback round, 2026-12-25 (verbatim list, status tracked below)

Source: user feedback pasted 2026-12-25. Work is split across parallel subagents; status column is updated at the end of the round.

| # | Feedback | Status |
|---|---|---|
| 1 | Difficulty levels (Easy, Medium, Hard) | done: Easy/Medium/Hard (Medium = old balance), selector on title screen and in Settings |
| 2 | Enemies at higher levels deal more damage than low-level enemies | done: damage 1/2/3/4/5 by level band, projectiles carry shooter rank, hit cap per difficulty |
| 3 | Spacing in inventory and Mote menu must be exact and fit well; inventory and skill tree reworked and refined | done: pack tabs with equal 8px-grid slots and fixed inspector, Mote cards, checked in Chrome |
| 4 | Keep only meaningful skills, fewer of them, maybe one tree instead of tabs | done: one tree, 3 lanes, 11 skills + 3 core talents, old saves refunded |
| 5 | One unique button design throughout the game that fits the underwater theme | done: one glass-and-brass button system in tide.css, enforced by tests/menus.cjs |
| 6 | Control the game with the mouse (look around when moving the mouse) | done: pointer-lock mouse look (right-drag fallback), sensitivity slider |
| 7 | The narwhal horn is not rendered correctly (feedback text said "is rendered correctly"; read as a bug report) | done: tusk rebuilt as spiral ivory on the Narwhal lancer; not seen on screen |
| 8 | Suits look different and behave differently, e.g. ice powers | done: Tide, Breaker, Arc and new Frost suit with traits and ice freeze/shatter; Breaker, Frost seen on screen |
| 9 | Tutorial at the beginning teaching the basics; maybe in an area before the Lowmarket, maybe a flashback to Sola's past | done: 16-lesson flashback "Before the flood", skippable and replayable; site look judged only in one pass |
| 10 | Things found with P are highlighted in the distance so you can swim to them | done: echo finds get world beacons with distance pills and edge arrows (hud.js markers) |
| 11 | Compass at the top shows directions (Himmelsrichtungen) in addition to the rotating HUD element | done: scrolling heading tape with N/NE/E... (DE: N/NO/O/SO...) |
| 12 | Lighthouse lights the area at night | done: night lighthouse beam plus point light; shader compiled and rendered, beam seen only at the horizon |
| 13 | Mote is not there from the start; the player has to find him | done: Mote is found in a wreck nook; old saves count as found |
| 14 | Special, smarter and tougher enemies (elites) | done: elites (about 6-20% of enemies) with flank, feint, retreat and loot; not larger in size |
| 15 | Button to turn toward the main target | done: Tab, middle click, tray button, gamepad stick press |
| 16 | Health bar slightly bigger and red; stamina always shown; suit and skill HUD elements all on the left | done: red 12px health bar, stamina always shown, suit and ability cluster on the left |
| 17 | Sprint outside fights (Shift outside of fights) | done: Shift sprints outside fights (1.5x, 15 stamina/s) |
| 18 | Animations for healing, putting on suits, more enemy attack variety; higher health for high-level enemies | done: heal and suit-change animations, nine new attack kinds with tells, level HP scaling; animations not seen in motion |
| 19 | Do not show the Shift and R actions and their cooldown | done: Shift and R entries removed from the ability bar; coach hints reworded |
| 20 | Lock on only to visible enemies within 200 m | done: lock needs alive, visible, clear water and 200 m |
| 21 | Main attack range 150 m | done: Tide shot reach 30 units (150 m), charged 36 |
| 22 | More enemies with projectile attacks | done: about 21 enemy roles can now fire at range (was 5) |
| 23 | Really big blue whales, humpback whales etc. at real size | done: blue, fin, humpback, sperm whales sized relative to Sola (blue 21 units, about 6 Sola lengths) |
| 24 | More underwater lighting: lanterns, lava-spitting stones | done: lanterns, lava-spitting rocks and vent lava with point lights; lanterns seen, lava not seen |
| 25 | Blood on enemies and when losing HP | done: blood clouds on hit, trails below 50% hp, plume on defeat, player spray; setting "Show blood effects" |
| 26 | Mussels on the seabed that you can rush onto and that contain oxygen | done: mussels with +35% air (great one full), welcome cluster before the Lowmarket; closed shells seen |
| 27 | Breaker suit looks like WarGreymon from Digimon; refine the metal mask | done: WarGreymon-style gold helm, silver faceplate with amber eye slits, wings and claws; seen from behind and three-quarter view |
| 28 | Permanent notification badge on the right when looking for a specific item or when a quest starts | done: right-side quest badge via setQuestBadge API, seen for Mote and main quest |

Standing rule from earlier: never reduce open-water enemy count (keep it or raise by up to 50%).

### Feedback round 2026-12-25: summary
Cache is `beluga-v108-8`. `npm test` runs 46 suites, exit 0. New files: `src/tutorial.js`, `quest.js`, `story.js`, `hud.js`, `lights.js`, `giants.js`, `suits.js`, `suitgear.js`, `volley.js`, `gore.js`, `glyphs.js`, `quest.css`; new tests `enemies`, `controls2`, `suits`, `menus`, `hud`, `story`, `giants`, `lighting`.
Checked in Chrome (Balanced, macOS GPU) on a frozen copy: title, tutorial, real start, Pack, Gear, skill tree, Mote menu, Settings, Breaker, Frost, a blue whale, night lighthouse, mussels, console clean.
**Open after this round**
1. Not seen on screen: narwhal tusk, lava rocks, enemy attack animations in motion, heal and suit-change animations, elite look up close, High and Performance quality, touch layout, 1920x1080 and 800 px HUD widths.
2. Tutorial site: no spot with 120 units of clear water and a shallow floor exists on the map (islands and cities fill it), so it uses the roomiest open-water spot with a drawn sand shelf.
3. Elites are marked by crest, scars and gold bar, not by size (model radii are fixed).
4. Whale shark and basking shark, a whale atlas page and a heat-shimmer effect were not done.
5. Old pack-leader elite barracuda now hits base+1 (2-3 hearts) instead of a flat 3.
6. Tune by feel: lantern and lava light strength (about 1.9), tutorial warm tint (strength .5), Hard difficulty damage.

## Player feedback round 2, 2026-12-25 (translated from German; status tracked below)

| # | Feedback | Status |
|---|---|---|
| 29 | Underwater currents (Unterwasserströmungen) | done: stateless current field (rivers, deep highways, channel and arch jets), push, draft bonus, HUD tag; not seen |
| 30 | Enemies split by underwater biome: turtles, octopuses, sharks, sperm whales + giant krakens | done: five biomes (turtle reef, kelp, shark waters, deep trench, mixed), 12 new roles incl. sperm whale and giant kraken lairs; turtle biome and label seen |
| 31 | Surface boats that hunt whales; music fades out into battle music | done: whaling ships hunt whales, harpoons, depth charges, sinkable, rope cut; battle cue "Harpoons" crossfades in and out; ship seen on the surface |
| 32 | Heat-resistant suit that protects against underwater volcanoes | done: Thermal suit, heat meter, calderas and lava bombs, forge recipe; not seen |
| 33 | Tunnel systems that need the light suit to light them up | done: tunnel networks with real colliders, dark without light, starter tunnel near spawn; tunnel mouth seen |
| 34 | Mussels that must be cracked open and drop oxygen | done: mussels must be cracked (rams, whip, shots), release oxygen bubbles |
| 35 | Grass and corals that give cover (line-of-sight protection) | done: seagrass and coral cover hides Sola, enemies lose track, projectiles stopped; not seen |
| 36 | Warning system with blinking encounters | done: edge chevrons, blinking markers, DANGER strip, compass ticks, Settings toggle; chevrons seen |
| 37 | Shield system, dodge roll | done: barrel dodge roll with i-frames and perfect roll, regenerating shield, guard on K or right mouse; shield bar seen |
| 38 | Poisonous fish (pufferfish, tiger/lion fish) | done: pufferfish, lionfish, stonefish with poison status and badge; not seen |
| 39 | Jellyfish should be electric | done: jellyfish zap with cooldown, warning ring, death burst; not seen |
| 40 | Light suit (from the anglerfish) | done: Lumen light suit, dropped by the abyssal anglerfish; not seen |
| 41 | Electric suit (from the electric eel) | done: Volt electric suit, dropped by the electric eel; not seen |
| 42 | Swordfish and tuna as generally neutral fish schools | done: neutral tuna schools and swordfish groups; not seen |
| 43 | Fast travel system (e.g. via friendly whales) | done: befriend whales (hold E), call from chart (J, Enter) or Journal, ridden trip; not seen |

### Feedback round 2 (rows 29-43): summary
Cache `beluga-v108-9`. `npm test` runs 53 suites, exit 0. New files: `src/currents.js`, `cover.js`, `shoals.js`, `biomes.js`, `biomefauna.js`, `heat.js`, `guardians.js`, `shield.js`, `tunnels.js`, `hazards.js`, `vessels.js`, `travel.js`; CSS `currents.css`, `shield.css`, `tunnels.css`; tests `currents`, `biomes`, `suits2`, `shield`, `tunnels`, `whalers`, `travel`. Cue sheet and MIDI/MusicXML gained the "Harpoons" whaling cue.
Checked in Chrome: HUD with shield bar and threat chevrons, whaling ship on the surface, starter tunnel mouth, turtle-reef label and enemies, console clean. Integration fixes: whaler music and badge use true 3D distance (no battle music at spawn), edge markers kept below the compass, tests that count hearts zero the shield (`shieldTuning.base=0`), ocean-structs zone label includes the biome.
**Open:** nothing from rows 29-43 except the whaler/tunnel/guardian/kraken/current/cover/shoal/poison visuals has been looked at in motion (see "not seen"); battle-music feel, kraken and sperm whale HP, current strength, poison and heat damage need tuning by play; `tunnelEntrances()` is not exported so tunnel mouths are not yet fast-travel stops; Volt has no storm recharge source; mussel bounce is not a collider.

## Sound overhaul plan, 2026-12-25 ("barely existent": enemy, Sola, environment, attack and suit sounds)

Audit: audio is fully procedural (`src/audio.js`, `src/music.js`). The `foley` table has about 95 entries built from four textures (wash/jet/swish noise, resonance, bubbles, voice) at 24 kHz mono, 3 variants, panned and low-passed only (no HRTF, occlusion, reverb zones, doppler, voice limiting or ducking). Only about 40 distinct sounds are triggered in the whole game; most enemy roles share one wind-up and strike sound, Sola has swim strokes and a rare call, the environment is a few drone beds, suits and attacks share five sounds, and the UI has no sounds.

Plan (five parallel work packages against one contract; the main session then runs a QA and loudness pass):
1. Engine: `src/sfx-dsp.js` (DSP library), `src/sfx.js` (buses SFX/voice/ambience/UI, HRTF spatializer, occlusion, doppler, reverb zones, voice manager with priorities, positional loops and emitters, ducking, lazy synthesis with pre-warm and cache), Settings sliders, `playFoley` kept as a thin route, offline WAV preview tool `tools/render-sfx.cjs`, `tests/audio-mock.cjs`, `tests/sfx.cjs`.
2. Sola, Mote and UI: `src/sfx-sola.js`.
3. Attacks, suits, projectiles and impacts: `src/sfx-combat.js`.
4. Enemies, guardians, bosses, ships: `src/sfx-enemies.js`.
5. Environment: `src/sfx-world.js` (biome and depth beds, emitters, whales, currents, tunnels, surface, cities).

## Tooling evaluation for the AAA goal, 2026-12-27

Question: should Wicked Engine, Jolt Physics, Effekseer, Terrain3D or Material Maker be used? Facts checked against current docs (Context7) on 2026-12-27; the game is a 31k-line classic-script WebGL2 PWA.

| Tool | Verdict | Reason |
|---|---|---|
| Wicked Engine | not used | Native C++ engine (Windows, Linux, macOS, iOS, Xbox, PS5; no web target listed). Adopting it is a full rewrite and loses browser delivery and offline PWA. |
| Jolt Physics | optional later | Has an Emscripten/WASM build (determinism tested on WASM). Game collision is custom and mostly kinematic swimming; use only for a specific feature (wrecks, carcasses, debris), not as a replacement. |
| Effekseer | spike 2026-12-27 | EffekseerForWebGL takes our own WebGL context plus projection/camera matrices, so it fits the custom renderer. Effects must be authored in the Effekseer editor. Result and recommendation: `docs/tools/effekseer.md`. |
| Terrain3D | not used | Godot 4 plugin only; its web export is documented as very experimental. |
| Material Maker | offline tool, 2026-12-27 | Godot-based; exports PNG/EXR and runs from the command line; no WebGL target. Used to bake tileable textures to WebP. Pipeline and results: `docs/tools/material-maker.md`. |

Usage notes for each tool live in `docs/tools/` (sound overhaul, Effekseer, Material Maker). Engine choice is not the main gap to AAA: campaign length (about 51 of 90-150 min), art direction, animation and tuning by play are.

### Tooling, sound and tutorial session, 2026-12-27: summary
Cache `beluga-v108-10`. `npm test` runs 61 suites, exit 0. Four parallel work packages; usage notes in `docs/tools/`.

- **Sound overhaul finished** (`docs/tools/sound-overhaul.md`): `sfx-sola`, `sfx-enemies` and `sfx-world` were failing because of test setup (stubbed `ambience` lacked `filter`/`motor`, vm realm in `deepEqual`, player stood in the Lowmarket corridor where biome beds do not play, reef bed needs 12 s to fade), not game bugs. Hooks verified, no duplicate globals, sliders persist, gate closed at menu. `tools/render-sfx.cjs` over 784 sounds: no clipping (peak about -1.3 dBFS), none more than 12 dB above its bus median, voice cap 40 never reached (peak 25). Always pass an output directory to that tool. Open: `warnOfNearbyEnemy` still runs at the menu (silent, wasted work).
- **Effekseer 1.80.8 spike** (`docs/tools/effekseer.md`): MIT, `dist/vendor/effekseer/` (1.57 MB), adapter `src/vfx.js`, off by default (`?vfx=1`, `localStorage['beluga-vfx']='1'` or `preferences.vfx`). Works on the game's WebGL2 context, no GL state damage, depth-tested, drawn before the post pass; about 2.9 ms CPU per draw with 48 live effects. Hooks: `renderer.js` (3 lines), `guardians.js` `eelDischarge` plays `zap`. No effects are authored yet (editor is a GUI): `demo` and `zap` do nothing until registered. Recommendation: adopt for about 5-6 hero effects (eel discharge, Volt arc, Breaker shockwave, caldera eruption, guardian death) or drop it (removal steps in the doc).
- **Material Maker 1.8 pipeline** (`docs/tools/material-maker.md`): MIT, Godot 4.7.2, needs a GPU (`--headless` fails), CLI export works, 30 s for six materials, byte-identical re-bakes. Six tileable 512 px materials (seabed sand, wet basalt, coral limestone, ship hull wood, rusted iron, caustics) in `tools/materials/*.ptex`, baked by `tools/bake-materials.cjs` into `dist/assets/textures/` (677 KiB of a 1500 KiB budget), loader `src/textures.js`. NOT yet used by any shader. Integration points in `renderer.js`: ripple branch `material>7.5` (sand), strata branch `material<4.5` (basalt or limestone), `material<1.5` (iron), the `caustic` block; texture units 7+ are free. Keep the bake out of `npm test`.
- **Tutorial play-tested in Chrome** (all 16 steps completable, none soft-locks, console clean, three difficulties): 8 bugs fixed in `tutorial.js`/`quest.css`, pinned by `tests/tutorial-play.cjs` (XP and discovery leak that suppressed the Lowmarket cinema, air running out before the air lesson, map left open, coach over the flood card and pause menu, quest badge wrap, touch hints, touch layout, dangling "·" in the pause goal). Also fixed `session.js` pause goal separator.
- **Tutorial open items:** flashback shows "Depth 145 m" at the sand floor (29 units x 5 m; needs a tutorial depth cap or scale); the Journal in the flashback shows campaign spoilers and live "Set course"/"Track nearest" buttons (hide while `tutorialActive`); pause menu and objective panel are cramped on 390 px-high touch screens; echo announcement briefly overlaps the coach text; mouse look could not be tested in the test browser.
- **Next candidates:** wire seabed sand and basalt into the shader behind a distance fade and check frame time; author 5-6 Effekseer effects; campaign length (about 51 of 90-150 min) remains the largest gap.

## Plan, 2026-12-27 (leftovers after the tooling session; order set by the user)

User request: execute the leftovers in the order textures and shaders, then Effekseer, then campaign length, then the other candidates; fan out subagents; no AAA list exists yet, so only the items already identified are in scope. Standing rules still apply: open-water enemy count is kept or raised (at most +50%), `tests/ocean-gen.baseline.json` is regenerated only with user approval, nothing is committed by an agent.

| # | Package | Owner files | Browser | Wave |
|---|---|---|---|---|
| 1 | **Textures into shaders.** Mix `seabed_sand`, `wet_basalt`, `coral_limestone`, `rusted_iron` (and a wood code for whaler hulls if cheap) and the `caustics` texture into the fragment shader (`renderer.js`) behind a distance fade and the quality setting; neutral fallback until loaded; measure frame cost with the GPU timer. | `renderer.js`, `textures.js`, `docs/tools/material-maker.md` | chrome-devtools, port 5204 | 1 |
| 2 | **Effekseer effects.** Find out whether `.efkefc` can be produced without the GUI (editor CLI, `.efkproj` conversion); author the 5-6 hero effects (eel zap, Volt arc, Breaker shockwave, caldera eruption, guardian death) and hook them; decide the flag default. | `vfx.js`, `dist/vendor/effekseer/`, `dist/assets/vfx/`, `docs/tools/effekseer.md` | Playwright, port 5202 | 1 |
| 3 | **Campaign length, framework and sectors 1-2.** Authored set pieces (encounter plus story beat, EN and DE) as a registry in a new `setpieces.js`; Pump Exchange and Habitation Block get 2-3 each; `tools/pacing.cjs` counts them; contract documented for sectors 3-5. | `campaign.js`, `setpieces.js`, `story.js`, `tools/pacing.cjs`, `docs/campaign/` | none (node tests) | 1 |
| 4 | **Campaign length, sectors 3-5** (Cable Yard, Freight Transit, Directorate Vault) against the contract from package 3; re-run pacing, target about 90 min typical. | sector data files, `tools/pacing.cjs` | none | 2 (after 3) |
| 5 | **Tutorial and small leftovers.** Flashback depth cap (145 m at the sand floor), hide Journal spoilers and "Set course"/"Track nearest" in the flashback, cramped touch pause menu and objective panel, echo text over the coach box, `warnOfNearbyEnemy` running at the menu. | `tutorial.js`, `quest.css`, `ui.js` (small), `engine.js` (small) | chrome-devtools after package 1 ends | 2 |
| 6 | **Main-session integration.** Register new files (`sw.js` CORE, `index.html`, `package.json`), full `npm test`, cache bump, manifest and checksums, ROADMAP and memory. | all registries | - | after each wave |

Contention rules: only one agent per browser MCP at a time; `renderer.js` belongs to package 1, `campaign.js` to package 3; every agent re-reads a shared file right before a targeted Edit; agents never edit `package.json`, manifest, checksums or this ROADMAP (the main session does).

### Plan additions, 2026-12-27 (later requests, same session)
| # | Request | Status |
|---|---|---|
| 7 | **Sola's bubble rings invisible at rest** (three rings hung around Sola at 15% calm, 42% in fights): rings now draw only on a hit flash, perfect roll, shield recharge or held guard; pinned by `tests/shield.cjs` | done, not seen on screen |
| 8 | **R dash gets the barrel spiral and its own sound** (water bubbling plus a breeze of air); R sound was inaudible because it was scaled by `solaMovementGain` (.125), now level .8 and measured against the ambience with `sfxMeter`; Shift (sprint, and the roll in fights) unchanged; `tests/dash-spiral.cjs` | done, spiral not seen in motion |
| 9 | **Echolot (P): highlight for 10 s only, better animation, high bell plus whale sound** (`src/echo.js`, `echoTuning.highlight=10`, `sola.echo.bell`, `sola.echo.whale`, `docs/tools/echo-ping.md`, `tests/echo.cjs`) | done, not seen or heard by the user yet |
| 10 | **Loading screen while textures finish** | with the textures agent (package 1) |
| 11 | **Other belugas look fuzzy, refine them** | agent running (`docs/tools/belugas.md`) |
| 12 | **Campaign sectors 3-5** (package 4) | three agents running, one per sector file |
| 13 | **Seabed by biome.** The seabed currently mixes colours smoothly (three hand-picked `habitats` floor palettes blended by a noise value in `oceanSand`, `world.js`), which reads as a bug. Wanted: three clear seabed looks that follow the underwater biomes: watery/wet (the glossy wet look the user liked), volcanic dark stone, yellowish sand; no random patches of one inside another; narrow blends at borders only. Touches `world.js` (habitats, oceanSand), `scenery.js` (bedTone, terrainPatch), `biomes.js`, and the seabed branches of the shader in `renderer.js`, so it starts after package 1 ends | queued |

### Result of the 2026-12-27 session (everything after row 13)
Cache `beluga-v108-12`. `npm test` chain runs 75 suites (new: `sfx*`, `textures`, `vfx`, `tutorial-play`, `dash-spiral`, `echo`, `setpieces*`, `localize-de`, `texture-shader`, `texture-gate`, `belugas`, `seabed-style`, `leftovers`, `pack-skills`, `sola-look`). Tool notes live in `docs/tools/`.

- **Campaign.** `setpieces.js` framework plus 15 set pieces in 5 sectors (`setpieces-s1..s5.js`, `docs/campaign/setpieces.md`). `tools/pacing.cjs` projects critical path 36 / 62 / 98 min (fast / typical / slow); with optional pieces and the Last Crossing 63 / 103 / 160 min. Gaps: no whaler step kind; a tunnel waypoint can end up inside rock on 3 of 80 extra seeds. Never played through in a browser.
- **Seabed by biome.** `seabedStyleMix` in `biomes.js`: watery, sandy, volcanic; the start area is always watery and fades out over about 340 units. Not checked on screen: far views, night, the outward walk.
- **Belugas.** Pod members and convoy civilians use Sola's skinned model (`docs/tools/belugas.md`). The rogue beluga enemy still has the orca silhouette.
- **Pack and Log.** Pack tabs are Supplies / Gear / Skills; the Records tab is gone; the Almanac (enemy atlas, accords, Mote) and the test tools live in the Journal.
- **Sola look.** Engine pods removed from the Tide suit, round orb for the F shot and charge (all suits), Tide shot and charge sounds raised by about 6 semitones, melon reshaped in `tools/sola.cjs` (new `sola.glb` md5 3414e84f..., `sola-low.glb` 6a23b1ed...). **Not compared with `cover.webp` on screen yet.**
- **Quality governor (`adaptQuality`, `choir.js`).** Before: one visible frame over 0.25 s sent every preset into economy mode (no baked textures, low Sola model, less detail), and recovery needed 55 FPS. A refresh produces such frames (world generation, shader compile, texture upload), so High dropped to basic after a few seconds and stayed there on 30 Hz displays. Now: 8 s warm-up without adaptation; Balanced and High ignore isolated stalls (3 within 10 s count) and need 3 overloaded windows in a row; **High never enters economy** (render scale floor .85 only); recovery also at a steady 27+ FPS. Performance reacts as before. `tests/graphics.cjs` was changed deliberately and pins this. Checked in Chrome: High after a reload keeps `economy=false`, `renderScale=1` for 20 s.
- **Fixes found on the way.** `renderer.js` `mesh()` shadowed the global `surface` (crash on styled seabed structures; regression check in `texture-shader.cjs`); German phrase localizer split words with umlauts ("Töne" became "TöNO").
- **Effekseer runtime removed (user decision, later the same day).** `dist/vendor/effekseer/` (1.57 MB), the loader and draw hooks in `vfx.js`/`renderer.js` and the `sw.js` entries are gone; `vfx.js` is now only the procedural layer (it was the only part ever used). `docs/tools/effekseer.md` records why and how to bring it back. Earlier ROADMAP lines about the spike describe the state before removal. Cache `beluga-v108-12`.
- **Open decisions.** Shift roll in fights still spirals no differently from before; the rogue beluga look.
- **Never seen on screen:** the 15 set pieces, night seabed, short-touch Skills tab, German texts, shield rings in a fight, the sounds (surge, bell, whale, Tide shot).

### Follow-up (2026-12-27, late): Sola's melon toned down
The cover-art melon pass overshot (head top .755 m, a hump .2 m above the back). `tools/sola.cjs` now peaks at about .64 m (back is .54 m) and tapers into a finer beak; the Breaker helmet rows in `dist/src/suitgear.js` were lowered to match. Same vertex counts, bones and clips; md5 pins in `tests/sola-look.cjs` and `tests/belugas.cjs` updated, dome range now .60 to .68. Effekseer runtime is gone (see `docs/tools/effekseer.md` for how to bring it back). Slowest test suites (sequential, ~17 min for 75): fuzz 125 s, story 96 s, leftovers 74 s, setpieces-s4 68 s, setpieces 66 s.

### Follow-up (2026-12-27, night): pause, surface heal, Mote upgrades, pack fix
- **Pack bug (could not spend skill points).** `#packBody` carries `data-tab` for CSS; the pack click handler in `world.js` matched it with `closest('[data-tab]')`, re-rendered the panel under every click inside the Skills tab and detached the Learn button before `growth.js` saw the click. It now matches `[role=tab]` only (same for the arrow-key tab handler). Supplies/Gear slot clicks were hit by the same bug.
- **Pause screen** no longer shows the difficulty row (title screen and Settings keep it): `quest.css`.
- **Hidden surface healing:** at the surface (`p.y>=seaLevel-.9`, also while leaping) Sola regains 1 health per 5 s (`engine.js`, `surfaceMend` in `actors.js`).
- **Mote upgrades:** `mend` (Mending glow: 1 health every 30/20/12 s while hurt and Mote is within 10 m) and `zap` (Shock: nearest fighting foe within 9 m of Mote, damage 1/2/3 every 8/6/4 s, goes through `hit()` so Tidal Force applies). Both are trained with pearls like the other four, count towards Mote's level, persist in the save (`restoreMote`). `tests/pause-mote.cjs` covers them (registered in `package.json`).
- **Sola's head** is lower again (peak about .60 m, was .755 in the first pass). Cache `beluga-v108-13` and a `?v=108-13` query on the model URLs force browsers and the service worker to refetch the glb.

### Follow-up (2026-12-28): snapshots, tail whip, hidden unlock
- **Snapshots** can be renamed (pencil), overwritten with the current game (disk icon, only while paused, asks first, keeps name and slot, moves to the top) and deleted (trash, asks first). The Close button is gone (the X closes the dialog); Settings got an X and keeps Done. The difficulty row is gone from the title and pause screens (Settings only).
- **Pointer capture**: `capturePointer()` in `input.js` swallows the InvalidStateError that `setPointerCapture` throws for a pointer that is already gone.
- **Tail whip (T)** now moves only the tail: no `attack` clip, no spine arch; a long wind-up, a fast slam and a springy rebound (`whipKeys` in `combat.js`), and at 0.28 s `whipTick()` strikes the seabed (sand, water burst, shudder) when it is within reach, or slaps the water otherwise.
- **Hidden unlock** (`dist/src/cheat.js`, `tests/cheat.cjs`): seven quick taps on a nearly invisible dot at the bottom of the Help page unlock every skill, every suit and a fully trained Mote. `skillPoints()` adds `unlockBonus()` (2 points at the level cap) so a maxed tree stays valid; the flag lives in localStorage `beluga-unlock-v1`.

## 2026-12-28 (roundness pass)
- Sharks, dolphin, whale roles: elliptical nose caps (`capTip`), more ring sides, smoothed fin levels and Chaikin-rounded fin outlines (`roundOutline`) in `actors.js`/`world.js`/`fauna.js`.
- Dolphin close-LOD polygon budget raised 900 -> 1250 on purpose (`tests/cetaceans.cjs`). Monsterfish keeps its old path to stay under the `maw` budget.
- Hidden unlock: dim version line at the bottom of Help, tap 7 times.

## 2026-12-28 (v111: rounder sea life, gear fit, suit shots, HUD scale)
Version 111 (user-confirmed latest; first written up as 109), cache `beluga-v111-1`, model URLs `?v=111-1` (glbs unchanged, md5 pins still hold). Three new suites registered in `package.json`: `hud-fit`, `gear-fit`, `suit-shots` (chain now 80). Not seen by the user yet; agents checked frozen copies in a browser.
- **Sill and sharks.** `dolphinModel` and shared lofted builders in `actors.js` (lens-section fins with normals, per-vertex gradient colours, glossy eyes with socket rim and highlight, soft smile); sharks have 24-sided bodies, curved dorsal, sickle pectorals, heterocercal tail, gill grooves, underslung mouth, teeth only while gaping; the hammerhead (`cephalofoil` in `fauna.js`) is a smooth wing. Orca roles got the same fins and eyes. Close-LOD budgets raised on purpose: dolphin 1250 -> 1700 (draws ~1500), shark/orca 900 -> 1300 (`tests/cetaceans.cjs`, `tests/predator.cjs`). `ocean-gen` unchanged. Open: the faction bulb on role sharks reads as a pale blob, Sill may look too blue in dim water, sperm/pilot whale heads not reworked, `fishModel` keeps dead dolphin lines.
- **Gear fit.** The "narwhal horn" upgrade is the forge item Breaker tooth (`foundry.js`): it floated 6-30 cm above the head. It is now a spiral tusk rooted 5 cm inside the upper jaw (`SOLA_TUSK_ROOT`), on the Melon bone. Root cause of gear not following Sola: `actors.js` `at()` picked one bone by z; it now blends the skin bones (`gearPoint` in `rig.js`, `solaSkin` gives the body surface). Arc, Lumen, Volt, Thermal, Frost gear and Ribbon, Bell, Slip vane, Beacon prism items were moved onto the skin; `tests/gear-fit.cjs` checks both glbs. The enemy Narwhal lancer's own tusk anchor was not re-measured. Arc's visor and the Breaker mask are pierced by the tusk.
- **Suit F shots.** `shotFx` in `vfx.js`: each of the seven suits has its own palette, projectile shape, trail, impact, muzzle, charge visual, body tint, pose pulse and aura; charged Frost/Thermal/Lumen/Volt/Breaker get frostNova, emberRing, lumenShell, voltWeb, breakerSlam. Damage, range, cooldown and sounds unchanged (`tests/suit-shots.cjs`). Open: Sola's pose pulse sign/amplitude, Arc with several targets, the view from the normal play camera.
- **HUD scale.** The 2D overlay canvas (`overlay2d`) is up to 2x its CSS size on dense displays (loop.js `resize`), so labels, markers and edge arrows were half size and hid behind HUD boxes; and too large when `renderScale` was lowered. `enterUiSpace`/`leaveUiSpace` in `presentation.js` draw the overlay in CSS pixels (`tests/hud-fit.cjs`). Touch layout, browser zoom, quiet and high-contrast not tested.
- Test fix: `tests/suits.cjs` tusk filter now selects ivory colours only (new smooth body polygons also have 4 vertex colours).

### Follow-up (2026-12-28, later): open points of the v109 pass
Checked by the agents in frozen browser copies; the main session re-ran the touched suites (all green). Not seen by the user yet. No new test files in this round.
- **Models** (`actors.js`, `fauna.js`, `world.js`): faction lamp on sharks/whales is now a slim bar let into the back (`dorsalLamp`); Sill is bottlenose grey (was blue); tiger has tapered bars, goblin a long flat rostrum blade and a forward jaw, reef white tips, orca soft-edged per-vertex patches and near-black palette; sperm and pilot whale heads are smooth lofts (`whaleHead` hook, `tests/maw.cjs` whale-head budget 400 -> 460); dead dolphin lines and the undefined `dolphinFins` call are gone. Open: orca belly reads grey because of renderer lighting (undersides get little light), humpback and rogue beluga not re-checked, whales not seen from front or above, hammerhead not re-viewed after the lamp change.
- **Gear** (`suitgear.js`, `foundry.js`): the Breaker tooth leaves through a gasketed port in the Breaker mask and the Arc visor (`tuskPort`, `portGasket`, `solaTuskAxis`); Arc's visor now closes at z ~1.50; Thermal crest rod and Arc flank line rest on the skin; `tests/gear-fit.cjs` section 4b pins it. The enemy Narwhal lancer's tusk was checked and needed no change. Open: Arc flank line and Thermal crest not seen again in a clean view, Tide with the tooth not viewed, hit/heal/charge poses and the Mote variant not checked, the diving-bell hose stands slightly clear of the nape.
- **Shots** (`vfx.js`, one line in `suits.js`): bolts grow with camera distance (`farK`, max 2.1x), hold-F orbs float up so Sola's head no longer hides them, Lumen flash and Arc splash reduced, Thermal flashes amber, Volt/Breaker lines tuned; Arc chain checked with 0, 1 and 4 targets; sounds already differ per suit (checked from rendered numbers, not by ear). Open: real FPS, a sunlit shallow scene, Frost lance at long range is modest, Lumen charge view is dominated by the lamp rod.
- **HUD** (`hud.js`, `instruments.css`, `quest.css`, `shield.css`): this agent was stopped by the user before it reported, so there is no report; the main session reviewed the diff against `build/` and re-ran 13 HUD suites (green). Changes: DOM HUD fonts at least 11 px, centre lanes for toast/coach/prompt, touch landscape and portrait layouts, safe-area insets, narrow-phone vitals, German touch labels wrapping, edge arrows slide away from DOM panels (`hudBlockers`/`markerScreen` in `hud.js`). **Never confirmed on screen**: touch, zoom, quiet, high-contrast, notch phones. Treat as untested.

## 2026-12-28 (QA and review round: performance, world, combat, saves, UI/PWA)
Five parallel reviewers (the world-generation one was stopped by the user mid-way; its finished edits were kept and re-tested). Cache `beluga-v111-2`. Chain 84 suites after the follow-up round (new: `save-fuzz`, `progress-walk`). Baseline before the round: all 80 suites green on a frozen copy. After: the touched and neighbouring suites (60) re-run green, including `ocean-gen`; the full chain was not re-run.
- **Performance** (`renderer.js`, `lights.js`, `water-effects.js`): per-face closures/arrays in `triangulate`/`flat`, `toView` arrays, `Array.from` rings and per-sprite quads removed; `tintCache`/`paletteCache` capped at 8192. GL upload stream verified byte-identical. Measured frame cost is low (render 1.4 ms, update 0.55 ms at 2560x1600, about 150 enemies); no leak over 48 teleports. Open: full-size 2D backdrop canvas with 2-4 gradient fills per frame (`presentation.js:206`), per-frame `generateMipmap` of the scene (`abyss.js:1027`), shadow pass without cull (`abyss.js:660`), texture atlas rebuilds the whole mip chain per layer (`textures.js:133`), `airBubbles` uncapped (`giants.js:504`).
- **World** (`world.js`, `currents.js`, `giants.js`, `hazards.js`, `shoals.js`, `surface.js`, `tunnels.js`): cell caches evict the oldest entries (`trimCache`) instead of clearing whole (hitch every few hundred cells); city generation and horizon chunks are throttled and shared between caches; `cityLotAt` uses 96-unit buckets; dive-ring lookup reads only nearby chunks; tunnel mouths and nodes avoid rocks and calderas (the "waypoint inside rock on 3 of 80 seeds" gap); tunnel caches pruned. `oceanChunk` output unchanged (`ocean-gen` green). That agent never sent a report: these edits were reviewed from the diff only.
- **Combat** (`engine.js`, `combat.js`): surface healing only out of a fight; enemies clamped below the surface (sharks no longer follow a leaping Sola into the air); enemy `flash`/`cool` count down with `driftDt` (far foes ran their cooldowns at about 1/6 speed); bosses shrug off hits under 2 mid-wind-up like elites (a stationary Tide bot killed Mourning Maw untouched); Warden pulse blocks every hit under 2. Design suggestions in the report, not changed: boss stagger limit, Frost permanent freeze, soft boss HP (8/10/12/14/24), tail whip is the most stamina-efficient attack, suit resist rounds away at low damage, Hard at rank 25+ kills in about 4 s.
- **Saves** (`persistence.js`, `choir.js`): `cleanSave`/`cleanChoir` rebuild every field the loader reads (null, NaN, 1e308, wrong types, unowned suit, bad seed), failed loads return to the title with a message, full or blocked storage and a second tab writing now warn once a minute, `moteStory.freeing` reset; `savedChoir` now cleans too. `save-fuzz` (about 70 s; `SAVE_FUZZ_FULL=1` for all 2309 mutations) and `progress-walk` (16 set pieces and 4 full chains under death, reload, travel: 64/64 and 4/4, no soft-locks). Open: stale tab can overwrite (no merge), `yieldOre()` in `foundry.js` is never called, death reset leaves burn/frozen/chill/stun on respawned enemies (`campaign.js`), `saveCampaign` returns null in the tutorial.
- **Input, PWA, audio** (`input.js`, `sw.js`, `sfx.js`, `sfx-dsp.js`, `vite.config.mjs`): blur/hidden/Cmd-release clear held keys, Ctrl/Cmd/Alt combos ignored, service worker timeout no longer aborts a large download mid-body and falls back to cache on 5xx, heavy sound pre-render deferred to menus, `audio.resume()` rejections swallowed, `vite build --outDir` honoured. Open: variants 1-2 of non-warm sounds still render on first use (up to 700 ms), mute not saved, QWERTY-only help text.
- **Economy numbers** (no change): level 40 pays 39 skill points for a 41-point tree (cheat adds the 2); set pieces are 43 % of story XP; sectors take about 2.5 min of swimming each.
- Never seen on screen by the user: all of the above.

## 2026-12-28 (balance and campaign-length round, follow-up to the QA round)
Cache `beluga-v111-3`. Chain 84 suites (new: `suit-economy`, `boss-design`; `save-fuzz` and `progress-walk` from the QA round); all 84 green, run six at a time. Five parallel agents; numbers below come from their simulators (`/tmp/review-scripts`, not kept in the project). Nothing seen on screen.
- **Bosses** (`tactics.js`, `combat.js`, `engine.js`, `session.js`, `suits.js`, `shield.js`): HP by sector 26 / 36 / 44 / 56 / 72 (was 8 / 10 / 12 / 14 / 24; Hard about x1.3). Damage 3/4, 3/4, 4/4, 4/5, 4/5 (phase 1/2, was a flat 4). Phase 2 at 50% HP: octopus 1.34x wider sweep, shark and orca double lunge, diver 3-round fan, Maw keeps its volley. Interrupts of a mid-attack boss go through once per 3 s of game time (`bossStagger`); Breaker shockwave, stun and the perfect-block parry now obey the same limit (they cancelled wind-ups unconditionally). Stationary bots now lose or take 4+ hits; the dodge bot is crude, so do not tune on its Tide results. Open: Freeze, Lumen blind and Arc stun can still chain on bosses; Tide-only play against 72 HP may be long; Hard sector 5 is about 94 HP.
- **Suits** (`world.js` table, `suits.js`, `combat.js`): damage per 100 stamina now Tide 5.6, Tide charged 7.7, Breaker 7.5, Arc 7.1, Frost 5.6, Thermal 7.9, Lumen 5.0, Volt 4.9 (single-target spread 1.6x; was 3.2 to 7.7 plus whip 14.3). Whip costs 26 stamina (was 14), cooldown 1.3 s (was 1.1), still 2 damage in 3.6 units; whip per target 7.7. Frost: a frozen foe is never re-extended, plain foes are immune to freezing for 3 s after the ice breaks (uptime 83% to 33%), bosses frozen 1 s then immune 8 s (uptime 48% to 10%), the 1.6x brittle bonus applies only while frozen. Resist carries its rounding remainder to the next hit (Frost 10% now averages 0.9x at 2-5 damage). Thermal burn ticks no longer cancel wind-ups or set the hit flash that made foes ignore the next shot (Thermal cost 26 to 31 to offset). Open: crowd numbers for the whip not measured; whip is still near spammable at regen rate.
- **Difficulty** (`tactics.js`): Hard damage x1.3 (was 1.4), per-hit cap 60% of max health (was 70%), pace 1.25 (was 1.2). Hard per hit by foe rank 1/3/7/10/13/18/24/25+ at 10 HP: 1 3 4 4 5 5 5 6 (was 1 3 4 4 6 6 6 7). Easy and Medium unchanged. Two hits still kill from full health on Medium and Hard at rank 25+ (shield, roll and dodge untouched).
- **Skill points** (`world.js` `levelPoints`, `cheat.js`): levels 20 and 30 pay one extra point, so level 40 pays 41 and the whole tree is buyable without the hidden unlock (`unlockBonus()` is now 0 and stays as a safety net). Points are still derived from the level, so old saves only gain points. XP curve unchanged.
- **Campaign length** (`setpieces-s1..s5.js`, 7 new critical pieces, all EN and DE): `pump/nursery-intake`, `hab/size-gate`, `cable/junction-nine`, `freight/departure-gate`, `vault/ballast-floor`, `vault/the-turning` (finale with the mini-boss "The Undertow"); plus the second critical piece per sector rule documented in `docs/campaign/setpieces.md`. `tools/pacing.cjs` critical path: fast 60 / typical 99 / slow 155 min (was 36 / 62 / 98). New pieces pay about 18-20 XP per minute, a little below the older ones. Open: nothing played in a browser; four wave/escort/hold sites fail open-water checks on seeds outside the test lists (seeds 14, 20, 23, 27, 30); `reset()` keeps a travel-whale song alive on the same seed (possible small game bug, worked around in `progress-walk`); ordering of two critical pieces in a sector is by registration, not enforced; no whaler step kind.
