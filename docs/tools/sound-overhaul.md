# Sound system (sound overhaul, 2026-12-25 to 2026-12-27)

All game audio except music is procedural: no audio files. A sound is a function that renders a `Float32Array` with the `dsp` library. The engine caches the result, spatialises it and mixes it. Music (`src/music.js`) is separate and only gets ducked by the engine.

## Files

| File | Role |
|---|---|
| `dist/src/audio.js` | Legacy `foley` table, master chain (`bus()`, `masterLimiter`), `ambience`, `playFoley()` (now a thin route into the new engine), `oceanVoices()` per-frame tick |
| `dist/src/sfx-dsp.js` | DSP library (global `dsp`). Runs in plain Node too. Full API in the header comment |
| `dist/src/sfx.js` | Engine: registry, lazy synthesis and cache, buses, HRTF spatialiser, occlusion, doppler, reverb zones, voice manager, ducking, emitters. Full API in the header comment |
| `dist/src/sfx-sola.js` | Sola (strokes, breath, hurt, voices, death), Mote, UI sounds, tutorial and menu tones. Wraps game functions (`swimStroke`, `damage`, `tone`, `waterSound` ...) |
| `dist/src/sfx-combat.js` | Per-suit weapons, charges, projectiles, impacts, status effects, booms. Trigger layer is the global `cs*` functions |
| `dist/src/sfx-enemies.js` | 52 enemy sound sets (42 roles, 2 guardians, 7 kinds, Warden) with idle, alert, wind, strike, hurt, death; attacks; ships; schools. Triggers `enemy*`, `sfxEnemiesTick` |
| `dist/src/sfx-world.js`, `sfx-world-tick.js` | Biome and depth beds, positional emitters, whale calls, currents, tunnels, surface, cities. Driver `updateWorldSound()` |
| `tools/render-sfx.cjs` | Offline WAV preview and loudness report |
| `tests/audio-mock.cjs` | Web Audio mock plus sandbox loader (`createAudioMock`, `loadSfx`). A helper, not a suite |

Script order in `dist/index.html` is fixed: `audio.js`, `sfx-dsp.js`, `sfx.js`, `sfx-combat.js`, `sfx-enemies.js`, `sfx-world.js`, `sfx-world-tick.js`, then the game files, and `sfx-sola.js` last (it wraps functions from `mote.js` and others). Every file must also be in the `CORE` list of `dist/sw.js` (`tests/offline.cjs` checks this).

## Bus layout

```
per voice: BufferSource -> lowpass -> gain -> HRTF panner -> bus input
sfx | voice | amb  -> per-bus input gain -> compressor -> duck gain -> out -> ambience.gate -> master chain
ui                 -> per-bus chain                                   -> uiOut (Master volume) -> masterLimiter
music (mus.out)    -> musicDuck gain                                   -> masterLimiter
```

- `sfx`: effects (combat, pickups, Sola's body). Volume: Settings "Effects volume" (`preferences.sfxVolume`).
- `voice`: creatures and Sola's voices. Same slider as `sfx`.
- `amb`: beds, loops, emitters, distant events. Slider "Ambience volume" (`preferences.ambVolume`).
- `ui`: menu and HUD feedback, plays on the title screen. Follows `sfxVolume * 0.9` and the master volume.
- `ambience.gate` is closed on the menu and in pause (`session.js` `overlay()`), and while muted. Gated buses (`sfx`, `voice`, `amb`) are therefore silent there, and `sfx()` returns an inert handle (counted in `sfxStats().dropped.gate`). Only `ui` and music are audible on the title screen.
- Settings sliders apply live (`input` event in `ui.js` calls `sfxApplyVolumes()`) and persist in `localStorage['beluga-settings']`.
- Voice manager: 40 voices in total, per-name `maxVoices`, per-name `cooldown`, 10 new voices per frame, priority stealing (0 to 10, higher wins). The compressors on the buses (threshold -16 dB, ratio 2.5) catch pile-ups.
- Reverb zones (`open`, `cave`, `tunnel`, `city`, `surface`, `wreck`) are chosen from game state by `reverbZone()`. Force one with `sfxReverbZone(name)`.

## How to add a sound

1. Pick the file by topic (see the table). Register at load time inside that file, guarded the way the file already is:

```js
sfxRegister('cmb.example',{dur:.6,variants:3,bus:'sfx',range:70,gain:.9,priority:5,cooldown:.05,maxVoices:3,
 synth:(rng,variant,D)=>{
  const b=D.buf(.6);
  D.sine(b,{f:[220,90],d:.5,a:.8,env:.12});                 // sub thump
  D.fnoise(b,{type:'bandpass',f:[3000,800],q:1,d:.3,a:.5,env:'fall',rng});
  D.norm(b,.85);                                           // peak between .6 and .9
  return b;
 }});
```

   Rules: use `dsp.rate` and seconds, never literal sample counts; the synth must be deterministic per (name, variant) (use the passed `rng`); make variants audibly different; keep peaks at or below 0.9; loops return their full length (the engine crossfades the seam); set `rate:16000` or `24000` for dark or large sounds. Registering an existing foley name overrides the legacy sound.
2. Trigger it. From game code, call behind a guard so a missing engine is harmless: `if(typeof sfx==='function')sfx('cmb.example',{x,y,z},{vol:1,follow:enemy})`. Non-positional: `sfx(name,null)`. UI: `sfxUI(name)`. Persistent positional loops: call `sfxEmit(id,name,pos,{vol})` every tick, and `sfxStop(id)` to end. Ducking: `sfxDuck('music',.4,1.5)`. Prefer adding a hook to the content file's own trigger layer (`cs*`, `enemy*`, `solaWrap(...)`, the `wsEmitter` tables) over editing game files.
3. Add it to the matching suite: each `tests/sfx-*.cjs` checks that every registered name builds, is finite, within peak bounds and audible, and that triggers fire in the real game through the mock.
4. Run the loudness pass (below) and listen to the WAVs.

## Preview and loudness check

```
node tools/render-sfx.cjs /tmp/beluga-sfx-preview                 # all sounds, 32 kHz
node tools/render-sfx.cjs /tmp/beluga-sfx-preview --filter='^en/r11' --variants=2
node tools/render-sfx.cjs /tmp/beluga-sfx-preview --rate=44100    # 'sharp' quality rate
node tools/render-sfx.cjs /tmp/beluga-sfx-preview --legacy        # also the old foley designs
```

Always pass an output directory: the default is `~/Downloads/beluga-sfx-preview`. Output is `<outDir>/<bus>/<prefix>/<name>.v<N>.wav` plus `report.txt` with peak, RMS, duration, spectral centroid and raw (pre-normalisation) peak per variant. A full run takes about 70 s for 784 sounds and 1,775 files.

Result of the 2026-12-27 pass: no clipping (maximum peak about -1.3 dBFS, no raw peak above 1.0); the only warnings are "long" for beds, `eruption`, whale calls and similar sounds that are meant to be long. After applying each sound's `gain`, no sound is more than 12 dB above its bus median (sfx -20 dB, voice -17 dB, amb -21 dB, ui -27 dB RMS). Idle creature sounds are about 17 dB below the voice median on purpose. A stress test of 300 bursts of 6 sounds peaked at 25 simultaneous voices (cap 40) with 461 per-name drops and 455 steals.

## Running the suites

```
node tests/sfx.cjs            # engine: registry, cache, buses, gating, ducking, voice limits, sliders, DSP
node tests/sfx-sola.cjs       # Sola, Mote, UI
node tests/sfx-combat.cjs     # attacks, suits, projectiles
node tests/sfx-enemies.cjs    # enemy sets and triggers
node tests/sfx-world.cjs      # beds, emitters, whales, hooks
for t in sfx sfx-sola sfx-combat sfx-enemies sfx-world; do node tests/$t.cjs || break; done
```

`tests/audio-mock.cjs` is a helper (`loadSfx({files,globals,audio})` returns `{sandbox,run,mock,tick,dsp}`); it is not a suite. The suites run in plain Node. Part B or C of each suite loads every script of `dist/index.html` into one vm context, so a failure there often means a game file changed, not the sound code.

## Known quirks (for test authors)

- Big creatures (size 1.8 or more) deliberately render at 16 kHz (`spec.rate`), so `sfxSynth()` for those reports `rate:16000` whatever `sfxState.rate` is.
- Beds fade with a 1.4 s time constant: wait about 10 s of mock time after a state change before asserting a bed is gone.
- The world driver only treats positions with `offshore(x,z)>0` (outside the Lowmarket district corridor, `|x|>58`) as open sea; biome beds need that.
- Values returned from `vm.runInContext` have another realm's `Array`/`Object`: use `Array.from(...)` or `JSON.parse(JSON.stringify(...))` before `assert.deepEqual`.
- Sentinel enemies need `choir` set (`mote.js` `dropBounty` reads `choir.song`); legacy `tone()` needs a full audio object, so spy it in sandboxes that use a stub `audio`.
