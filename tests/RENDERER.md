# Abyss renderer verification

The Node suite exercises the retained GPU geometry, scene submission order,
compositor calls, Canvas fallback, seed stability and expedition progression.

```bash
node tests/game.cjs
node tests/graphics.cjs
EGL_PLATFORM=surfaceless python3 tests/shaders.py
```

The optional EGL check requires Mesa or another compatible GLES 3 provider.
It compiles and links the same shaders used in the published game and reads
an actual composited pixel back from a small offscreen surface. It does not
replace browser playtesting.

## Browser playtest

1. Confirm the original cover is visible. Open Settings and look for the
   renderer readout. WebGL-capable systems should show **Abyss III · v102 · WebGL 2**.
2. Enter Lowmarket and swim towards the first arch. Check Sola's scarf and
   flukes, Mote, moving kelp, and the window reflections.
3. Swing the camera side to side and swim through the arch. Check that the
   path and objective labels remain clear. Open Mote training and the map.
4. Rise with Space, turn at the waterline, then dive with C. Check that the
   sea remains continuous to the horizon and the camera does not jump.
5. Reload and verify the same seed layout and progress. Run the same route
   with Performance selected and with WebGL unavailable.
6. Compare the same 90-second route with v71 on Safari, Chrome and Firefox. Record
   the profile, viewport, graphics hardware and frame rates separately.

## Reproducing the renderer benchmark

Serve dist over local HTTP with a clean storage origin. Use seed 1234.
Run tests/route.js in the page console. The route starts with a 1920 × 1080
drawing buffer, leaves adaptation enabled and repeats swimming, ascending
and diving in five-second stages. Use a multiple of 15 seconds. Keep the
tab foregrounded and avoid screenshots during sampling.

Read window.report after completion. The columns array labels all and the
three stage arrays. Inspect minWidth, minHeight, minScale and reduced before
comparing rates. Each checks row records mode, vertical position, forward
position and the WebGL error flag. Timings use requestAnimationFrame and
include CPU and presentation stalls. They are not isolated GPU timings.

The model cache uploads indexed meshes on first use. renderer.stats reports
model and terrain bytes separately. frameBytes covers the dynamic triangle
stream only. Exercise a context loss and restoration before testing the
coarsest adaptive mode, then confirm normal rendering returns on recovery.


## v97 upgrade and acceptance

- Retain large escarpment geometry and its smooth vertex normals. Reuse
  the resident mesh for nearby directional shadows; cap the terrain cache.
- Replace scene hash interpolation with a deterministic 32³ RGBA volume
  (height and wrap-safe gradient). Generate mipmaps once; sample gradients
  for close-range mineral relief. Texture/detail tests exercise production
  shader code and real texture bytes on GLES 3.
- Use two filtered bloom samples, and reserve the broad contact-shadow
  radius for High. High internal buffer is capped at 2560×1440 (HUD remains
  native); Balanced is capped at 1920×1080.
- The FPS readout tooltip exposes CPU draw/submit duration, asynchronous
  GPU query duration when the device supports it, geometry uploads and
  resident memory. GPU duration is not total display frame time.
- Sola has swept flukes, soft skin wrap lighting and speed-responsive scarf
  drag. Mote's flexible lure tip and light follow the same swimming phase.

Pending acceptance: capture matched v96/v97 WebGL browser footage on the
target Mac and run the fixed 90-second route on each. Check the longest
swim/surface transition, target 30+ FPS and inspect 99th-percentile frame
time, visual pop-in, material legibility and transitions between presets.
The software browser fallback and local GLES tests alone cannot establish
the target hardware's FPS or the complete cinematic visual quality gate.

## v98 — P0/P1 implementation and evidence

### P0: stability, coverage and performance

- Coarse terrain now uses resident camera-centred chunks in every direction,
  frustum culling and consistent seabed height sampling. Fine terrain joins
  the flat bank edges exactly; close detail bounds track camera heading.
- Software rendering has independent resolution budgets and adaptation down
  to 50%. Visible long stalls trigger adaptation; hidden and menu gaps do not.
- Preserve the existing world seed, saves, expedition logic and cover art.
- Full native GLES frame replay exercises production mesh uploads, shaders,
  depth attachments, opaque framebuffer blits, and draw ordering.

### P1: visual quality and character motion

- High mode adds depth-tested screen-space refraction near the waterline,
  Snell/Fresnel transitions and cloud reflection. Refraction textures are
  released when the pass is inactive; Balanced and Performance do not copy
  opaque color/depth. Distant submerged scenery no longer leaks into the
  surface pass. Horizon fade and depth-dependent caustics are improved.
- New chamfered masonry, layered Art Deco windows and instanced lanterns
  with glass and brass details; near/far pane layouts match. Warmer local
  lights provide contrast without increasing the whole scene exposure.
- Sola's scarf, flippers, head and body flex and Mote's flexible lure and
  light attachment use consistent CPU/GPU deformation.

### Repeatable native GPU-path check

```bash
node tests/gles_capture.cjs | EGL_PLATFORM=surfaceless python3 tests/gles_replay.py /tmp/beluga-v98-captures
```

This records the game's real GL command stream and replays it on an EGL GLES
3 context; requires Python, Mesa/EGL/GLES, Pillow and numpy. Captures six
960x540 3D framebuffer scenes. No GL errors in 3,286 replayed commands.
The screenshots are 3D framebuffer output, not browser/HUD composites.
Node game and graphics suites and native shader probes pass, including all
85 expedition transitions, terrain stitching, refraction depth rejection,
and CPU/GPU character animation parity.

Matched warm Lowmarket trace (v97 -> v98): dynamic triangle streaming
1309 -> 1216 KiB per frame (~7.1% reduction); resident uploads 0 -> 0;
draws 77 -> 89; triangles 288,443 -> 306,831, reflecting expanded coverage
and detailed architecture. Performance-profile triangles 43,565 -> 42,125.
These are command-stream measurements, not GPU speed or browser FPS.

Cloud Chrome preview confirmed v98 and loading an existing save, correct
HUD, climb and dive inputs and adaptive software resolution. That browser
reported WebGL 2 unavailable and 1–4 FPS, so it cannot validate GPU speed.

### Remaining acceptance gates

- P0: measure 90-second real WebGL2 runs on target desktop hardware and
  browsers; inspect p95/p99, shader compilation, context recovery and long
  traversal. Stable 30+ FPS is a target, not a measured result yet.
- P1: dedicated art-authored character models with skeletal rigs, material
  textures and lighting authored for every biome; visual review of all
  biomes and waterline transitions on GPU-backed browsers. The retained
  custom browser engine is not Unreal Engine 5, and the analytic lighting
  and procedural meshes cannot substitute for a complete AAA asset pipeline.

## v100 surface wake

Single world-space wake mesh with soft cross-section transparency, a
speed-dependent bow, fluke-driven expanding wave fronts and asymmetric
steering. The old surface foam diamonds, spray beads, repeating idle ring,
camera-lens dot overlay, and independent water-shader wake were removed. The actual breach sheet
and submerged dash effects remain; bubbles are suppressed near the surface.
The GLES replay adds moving, turning and stopped surface captures. The game
suite checks geometry type, lifetime, speed, phases, turns and memory caps.

## v101 character checks
Run npm test from root with Node 24. startup.cjs replays separate script evaluation, loads a synthetic v100 checkpoint, then renders with rigged assets. asset.cjs tests binary and JSON forms, truncated input, waterline transitions, finite joint transforms and asset failures. Compare matching native frames against v100 in Lowmarket and the surface turn. Check the flukes, scarf, shadow and waterline. Repeat in Performance and Balanced. A successful replay does not measure browser GPU speed.

## v102 optics, exchange and encounters
Use Node 24, Python with Pillow and NumPy, Mesa EGL/GLES 3. From repository root:

    npm test
    EGL_PLATFORM=surfaceless python3 tests/shaders.py
    node tests/gles_capture.cjs | EGL_PLATFORM=surfaceless python3 tests/gles_replay.py /tmp/beluga-v102

The replay captures 13 fixed views, including the night approach, Performance LOD, pressure warning and active discharge. The last two deliberately stage overlapping cues for visibility review, not a timed playthrough. The blue backing is a diagnostic substitute for the canvas panorama; the HUD is not included. Compare the first nine to v101. The preview browser used for this release had no WebGL2; it checked campaign resume, echolocation and pause in software only.

Check four world seeds for tower collisions and passage, then use an existing save. Verify the west record gives a pearl once and the turtle still directs you to the original hydrophone. Check a shield with a normal shot, with P and with a charged shot. Watch the second Brassfin attack, escape an arena vent laterally and vertically, and confirm the warning clears on death or leaving the arena. Use Settings for frame timing; software and native replay are not hardware FPS tests.
