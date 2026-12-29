# Seabed styles

The seabed has three looks, one per region. Before this, three hand-picked habitat floors (Ribbon gardens, Glass sponge beds, Ember vents) were blended by a noise value, so the colour wandered and looked like a bug.

| Style | Code | Look | Floor | Rock | Shader |
|---|---|---|---|---|---|
| watery | 0 | wet, glossy, caustic-rich, cool green-teal | `habitats[0].floor` (the old Ribbon gardens floor) | `habitats[0].rock` | damp mottling on flats, weed algae and wet glints on rock, caustics x1.32, basalt texture on rock, sand texture on flats |
| volcanic | 1 | dark basalt, matte | near black `#2c2527` ... | reddish-black | ash over cracked basalt (`wet_basalt`) on flats too, caustics x0.38, matte, ember glow in the cracks |
| sandy | 2 | warm yellow sand with ripples | `#d9b56a` ... | sandstone `#c3a161` ... | `seabed_sand` with broader ripples, `coral_limestone` on rock, matte, no algae, warm caustics, warm grade (x1.3, 1.0, 0.68) so it stays yellow in deep water |

## What looked "watery" (and why the other parts did not)

Found with screenshots on the frozen copy. The look the user liked is the **stone branch** of the fragment shader on seabed rock and mounds: weed-green algae mottling (`base*vec3(.42,1.14,.90)`), a wet specular glint, the `wet_basalt` texture and the caustic web. Flat sand tiles use the `surface.sand` branch (ripples only, gloss 10, spec .04) and looked dry. Far terrain is all `stone` (kind 26). So wetness depended on which material code a tile happened to get, on top of three unrelated floor palettes and per-sector colour multipliers.

## Mapping

`seabedStyleMix(x,z)` in `src/biomes.js` returns the weights `[watery, volcanic, sandy]`. It is a pure function of `(worldSeed, x, z)`, uses `oh()` salts 1830-1832 only, never touches the chunk generator (`tests/ocean-gen.cjs` baseline unchanged).

| Region | Style |
|---|---|
| Turtle reef, Kelp and cave grounds | watery |
| Shark waters | sandy |
| Deep trench | volcanic |
| Mixed, per 288-unit biome cell | habitat at the cell heart: Ribbon gardens watery, Glass sponge beds sandy, Ember vents volcanic |
| Start: the story district and about 300 units around the corridor (x = 0, z -14..518) | always watery, fading into the regions over 340 units (noise-bent, never a circle) |

Region borders: the Voronoi lookup is bent by a slow noise (up to 28 units) so borders never run straight, and every nearby cell takes a share that falls to zero 64 units farther than the nearest one (continuous at three-way corners). The sector multiplier (`seabedMix`) is bilinear between 16-unit cell centres and damped to 65 percent (watery) or 30 percent (volcanic, sandy) so sector tints never turn sand blue or lava grey.

## How it reaches the screen

- `world.js`: `seabedFloors`, `seabedRocks`, `seabedKeep`, `oceanSand(x,z,k)`, `seabedRock(x,z,i)`, `seabedRockSet`.
- `scenery.js`: `seabedKind(kind,x,z,terrain)` adds `100*(1+terrain+2*(qa+17*qb))` to the material code, `qa` and `qb` being the watery and volcanic weights in sixteenths. Used by coarse and fine terrain, steep patches, channel walls, escarpments and boulders. The Lowmarket road keeps the plain code. No new vertex attribute: the code rides in the existing `kind` float.
- `renderer.js`: the vertex shader unpacks it (`unpackStyle`) into a flat `vec4 seaStyle` (three weights and a terrain flag). Terrain faces blend sand and rock by their smoothed normal in the fragment shader (`rockW`), so there is no material step at a tile edge. Textures go through `matAdd`, which cross-fades up to three layers by weight. `ocean.js drawStruct` sets `stoneStyle` so stacks and arches take the style of the ground.
- Volcanic embers: the darkest part of the `wet_basalt` albedo (its cracks) glows `vec3(1.05,.34,.07)`, masked by a slow noise and a slow pulse. No new program, no new texture unit.
- Performance and Economy keep their cheap path (`detail>.1` gates everything).

## Start area findings (before the fix)

Abrupt changes at the start: (1) the story district's far terrain used a random four-tone palette per coarse tile, with no vertex colours; (2) flat channel tiles used fixed teal colours, sloped ones the habitat blend; (3) channel walls (`floorWall`) were fixed dark browns; (4) sand (`surface.sand`) versus stone material codes switched per tile on steepness, so ripples, wet glints and the basalt texture started and stopped at tile edges; (5) the sector multiplier was constant per 16-unit cell; (6) the habitat palettes changed within one screen. All are replaced by the single watery look with slope-based blending. Texture strength still fades with distance (`smoothstep(26,64,depth)`), which is a LOD fade and not a step.

## Retuning

- Colours: `seabedFloors`, `seabedRocks` (world.js), `seabedAlgaeTones` and `seabedCaps` (scenery.js).
- Region size and borders: `biomeCell` (288), `seabedBlend` (64), `seabedWarp` (28), `seabedHomeRadius` (300), `seabedHomeFade` (340) in biomes.js.
- Look per style: the `styW`, `styL`, `styD` terms in the fragment shader (gloss, caustic gain `1.+.32*styW-.26*styD-.62*styL`, ember strength, warm grade).

## Tests

`tests/seabed-style.cjs`: determinism per seed and cache reset, every style present, style changes per 2000 units, no speckle, border width and bend, biome to style mapping, palettes (sandy r>g>b, volcanic dark), kind-code round trip against the shader arithmetic, start is watery, colour/rock/weight step along eight 1600-unit lines through the start at 2-unit spacing, continuous sector multiplier, drawing smoke test. Measured on an Apple M5 Pro (Chrome, 1280x720, GPU timer): about 3.2 ms at the start, 4 to 5 ms on watery/sandy/volcanic close-ups.
