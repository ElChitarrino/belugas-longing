# Material Maker texture pipeline

Offline pipeline that turns procedural material graphs into small tileable WebP textures for the game.
Material Maker is a build-time tool only: nothing from it ships to players, only the baked WebP files do.

## The tool

| | |
|---|---|
| Project | Material Maker, https://github.com/RodZill4/material-maker (author Rodolphe Suescun, Godot based) |
| Version used | 1.8 (released 2026-10-25), built on Godot 4.7.2 |
| License | MIT (the tool, its bundled node library and example materials). Textures you author or bake are yours, no attribution needed in the game. |
| Download | `material_maker_1_8.dmg`, 137,711,855 bytes, sha256 `2549aa9c18b71550355b752e03a1afd5a199dc7f56eafb371c06b721182ef3d8` (GitHub release asset, universal x86_64 + arm64, signed with hardened runtime) |
| Verified | Run on this Mac (Apple M5 Pro, macOS 27): the CLI exports PNGs without any GUI interaction |

The tool is not vendored in the repo (138 MB). Install it anywhere and point the bake script at it.

### Install

```sh
mkdir -p /tmp/mm-dl && cd /tmp/mm-dl
curl -L -O https://github.com/RodZill4/material-maker/releases/download/1.8/material_maker_1_8.dmg
shasum -a 256 material_maker_1_8.dmg                 # compare with the table above
hdiutil attach -nobrowse -readonly -mountpoint /tmp/mm-mnt material_maker_1_8.dmg
mkdir -p /tmp/mm-app && cp -R "/tmp/mm-mnt/Material Maker.app" /tmp/mm-app/
hdiutil detach /tmp/mm-mnt
```

Copying the app out of the mounted image did not set a quarantine flag here. If macOS ever blocks it, clear it for that
one app only: `xattr -dr com.apple.quarantine "/tmp/mm-app/Material Maker.app"`.

### Headless, but not GPU-less

`--headless` does not work for exports: the graphs are rendered with GLSL on the GPU (Vulkan/Metal), so the CLI needs a
GPU and starts as a normal macOS process (a Dock icon may appear for the duration; I did not check for a window). It
needs no interaction and exits by itself. It will not run on a GPU-less CI box. One run exporting six materials at
512 px takes about 30 s on this Mac.

The bundled docs (`Material Maker.app/Contents/MacOS/doc/command_line.html`) only document the basic form below. Two
details were found by experiment: the target name must match an export profile exactly (`Godot/Godot 4 Standard`
produces `<name>_albedo.png`, `_normal.png`, `_orm.png`, `_heightmap.png` and a `.tres`), and `--size 512` sets the
export resolution. The `size` parameter stored in the Material node is ignored by the CLI (default 2048). An
unconnected metallic input exports as fully metallic, so the graphs tie it to 0 explicitly. `_orm.png` is only written
when roughness, metallic or ao is connected, and `_normal.png` only when the normal input is connected.

## Command lines

Bake everything (the normal workflow):

```sh
node tools/bake-materials.cjs --app "/tmp/mm-app/Material Maker.app"      # or MATERIAL_MAKER=... in the environment
node tools/bake-materials.cjs --app "..." --only seabed_sand,wet_basalt   # subset (manifest keeps the others)
node tools/bake-materials.cjs --app "..." --keep-png /tmp/mm-png --preview /tmp/mm-preview.png
```

`--keep-png` keeps the 512 px PNG exports; `--preview` writes a sheet with every albedo tiled 4x2 so seams are visible.
The script exits non-zero if a material has a visible seam or the total passes the budget. Run `npm test` afterwards.

The raw Material Maker call it wraps:

```sh
"/tmp/mm-app/Material Maker.app/Contents/MacOS/Material Maker" --export-material \
  --target "Godot/Godot 4 Standard" --size 512 -o /tmp/mm-png tools/materials/*.ptex
```

Editing in the GUI: open the `.ptex` in Material Maker (`open -a "/tmp/mm-app/Material Maker.app" tools/materials/seabed_sand.ptex`),
tweak, Save, then bake again. The `.ptex` files are the source of truth (plain JSON, diffable).

## Materials

All use 2^9 = 512 px. Every noise node uses integer scales, which keeps Material Maker's perlin, voronoi and warp nodes periodic.

| Material | Use | alb | nrm | Notes |
|---|---|---|---|---|
| `seabed_sand` | open seabed, dunes, shallow floors | 10 KB | 108 KB | sine ripples warped by noise over fine grain, roughness 0.88 |
| `wet_basalt` | dark rock, cave and trench walls, vents | 8 KB | 139 KB | cracked plates, near black albedo, low roughness on plate faces |
| `coral_limestone` | reef walls, coral heads, bone-pale stone | 8 KB | 103 KB | pale pitted stone, warm cream |
| `ship_hull_wood` | whaler and wreck planking | 11 KB | 39 KB | 8 planks, adapted from the bundled `wooden_floor` example |
| `rusted_iron` | whaler plates, wreck iron, pipes | 38 KB | 187 KB | adapted from the bundled `rusted_metal` example, metallic 0.84 |
| `caustics` | light network for the water/sea-floor shader | 41 KB | none | greyscale bright line network, scroll two copies against each other |

Total 677 KiB of WebP (budget 1500 KiB). Only the shipped `dist/assets/textures/*.webp` count towards the page weight.
`tools/materials/textures.json` records bytes, seam score, mean albedo and mean roughness/metallic of the last bake.

## Texture conventions

- Size: 512x512, power of two, tileable. Mip-map and `REPEAT` them. Do not use 1024 or more without a reason: this is an offline PWA.
- Names: `<material>_<slot>.webp` in `dist/assets/textures/`. Slots: `alb` (sRGB albedo, opaque RGB), `nrm` (tangent-space
  normal, OpenGL convention with +Y up, opaque RGB; rebuild z from xy in the shader if you want to drop precision).
- Roughness and metallic are not shipped as textures: they are almost uniform per material, so the bake records the mean
  (`textures.info('seabed_sand').roughness`) and the shader uses it as a constant. Packing them into a lossy WebP would
  need 4:4:4 chroma, which cwebp does not offer, and an alpha channel costs a premultiply trap in `createImageBitmap`.
  If a material ever needs a varying roughness map, add a greyscale `rgh` slot (a lossy greyscale WebP is cheap).
- Colour space: PNG exports are authored in sRGB. The loader decodes with `colorSpaceConversion:'none'`, so the bytes
  reach the shader unchanged. The game shades in gamma space, so sample albedo as is; if a shader moves to linear
  lighting pass `{srgb:true}` to `uploadGL` for the `alb` textures only. Never use `srgb` for `nrm`.
- WebP: `cwebp -q 80 -m 6 -sharp_yuv` for albedo, `-q 90` for normals (lossy; 4:2:0 chroma, fine for these soft
  normals), `caustics` at q 85. libwebp 1.6.0 was used. Files must be plain `VP8 ` lossy (the test checks this).
- Tiling: `tools/bake-materials.cjs` rejects a material whose wrap-around seam is larger than the biggest seam between
  ordinary neighbouring rows/columns (seam score above 1.0). `tests/textures.cjs` re-checks the recorded score.

## Adding a material

1. Create `tools/materials/<name>.ptex` in Material Maker (start from an example or copy a graph here). Use integer
   noise scales, connect albedo (port 0), roughness (2), normal (4) and depth (6) on the Material node, and tie metallic
   (port 1) to a constant. Or add a block to `tools/materials/gen-ptex.cjs` (helpers `node`, `grad`, `link`, `graph`).
2. Add it to `MATERIALS` in `tools/bake-materials.cjs` (slot -> webp quality) and to `NAMES` and `INFO` in `dist/src/textures.js`
   (INFO values are printed by the bake in `tools/materials/textures.json`; the test compares them).
3. `node tools/bake-materials.cjs --app ... --only <name>`, look at the preview sheet.
4. Add the new `assets/textures/*.webp` names to `CORE` in `dist/sw.js`, then `npm test`.

## In the game

Six materials, one array texture. `src/textures.js` `atlasGL(gl,7)` builds a single `TEXTURE_2D_ARRAY` (512x512, 10 mip levels,
11 layers, anisotropy 8, REPEAT) on **texture unit 7**; the fragment shader declares `uniform highp sampler2DArray matTex`
and `uniform float matReady[12]`. Layer order is a contract between the loader and the shader (checked by
`tests/texture-shader.cjs`): albedo of material m is layer 2m, its normal 2m+1 (0 sand, 1 basalt, 2 limestone, 3 wood,
4 iron), layer 10 is the caustics network. Units now in use: 0, 3 (mineral volume), 4/5 (opaque colour/depth), 6 (relief), 7 (materials).
One array instead of ten 2D textures matters because the fragment stage already uses 5 samplers and WebGL2 only guarantees 16.
Cost in memory: 11 x 512 x 512 x 4 bytes x 1.33 = about 15 MiB of VRAM (the download stays 677 KiB).

| Where in the shader | Material code | Texture | What it does |
|---|---|---|---|
| lit-surface block, before `sun` is computed (`if(detail>.1&&depth<64.)`) | `surface.sand` (8) | `seabed_sand` | albedo ratio x0.58, normal gain .34, tile 2.9 units; the procedural ripple stays as the far look |
| same | `surface.stone` (4) | `wet_basalt` for dark paint, `coral_limestone` when paint luminance > .34 | albedo x0.55 / x0.50, normal gain .42 / .38, tile 3.3 units. The Lowmarket brass-inlay floor strip is skipped. Boulders and coral are other draw paths and are not textured |
| same | `surface.metal` 1..1.5 (hulls, plates, lamp posts, city kit glass) | `rusted_iron` | albedo x0.42, normal gain .26, tile 1.7 units |
| same | `surface.wood` (1.75, new) | `ship_hull_wood` | whaler deck planks only (`vessels.js`); own lit branch (gloss 18, spec .08). The hull stays `metal`, so it gets the iron plates |
| `sunWeb()` (the refracted light bands, Balanced and Sharp) | all | `caustics` | the three-wave `line` term is replaced by `min(a,b)*1.7+a*b*.5` of two copies scrolling against each other; light pools, depth and facing fades are unchanged |

How they are blended: `matSample()` samples up to three planes (weights `pow(abs(N),4)`, planes under weight .1 skipped with `textureGrad`),
divides by the baked mean albedo (`INFO` in `textures.js`, injected as constants) so the average colour stays the vertex colour,
pulls the ratio half-way to its luminance (keeps hue from the world palette), clamps it to .35..2.2 and mixes it in by `k*fade`. Fade is
`1-smoothstep(26,64,depth)`; beyond 64 units the shader runs no texture code at all. The normal offset is added to `N`
before lighting, so diffuse, specular and rim all see the bumps. Tiling repetition is broken by a slow world-space wobble of
the tile coordinates (`warp`, one `grain` lookup pair) and a low-frequency brightness `macro`.

Fallbacks and the quality gate:
- `matReady[layer]` is 0 until every layer a material owns is uploaded (albedo and normal) and is always all zeros on **Performance** (`quality==='fast'`)
  and in economy mode; `detail>.1` also gates every texture branch. On Performance nothing is even downloaded (checked: no `.webp` request except the cover and Mote).
  The Performance sine caustics block is untouched. If a file fails to fetch or decode, the layer stays unflagged and the game looks exactly like before textures
  (verified with `createImageBitmap` forced to reject: identical to `stats.matTextures=false`).
- `renderer.stats.matTextures=false` switches everything off at run time (used for the A/B screenshots and timing).
- Material codes: `surface.wood = 1.75` sits inside the old `1..2.5` branch ladder; the hero-shadow exclusion for skin was narrowed to `>1.8` so wood receives shadows like metal.

Cost (Apple M5 Pro, Chrome, 1280x720, GPU timer with `preferences.showFps=true`, median of 6 alternating on/off runs, economy forced off):
sand close-up +0.0 to +0.6 ms, sand mid-distance +0.1 ms, rock wall -0.1 to +0.9 ms, Lowmarket slope +0.4 ms on a 4.6-6.7 ms frame.
The timer is noisy by about 0.5 ms between runs, so read this as "about +0.4 ms, under 10 percent, where textures are on screen, and nothing at depth > 64 units".
The first version (two albedo samples per plane) measured up to +2.5 ms on rock-filled views; dropping the second sample for the warp/macro pair removed that.

Visual findings (screenshots with textures on vs off, same camera): sand flats gain real ripples that meander and fade by about 50 units; the
Lowmarket and reef rock walls change from smooth blobs into cracked basalt plates; caustics on the shallow seabed turn from long wobbly strings into a
cell network; the rusted whaler hull shows plates. Far dunes and cliffs are unchanged (procedural). The island terrain was not touched.

## Loading

The materials are tiny (677 KiB) but on a cold start they used to pop in about half a second after Start, because nothing asked for them
until the first 3D frame. Measured on this Mac (cache warm, no throttling), before the gate: Start pressed, the first `update()` takes 273 ms
(world generation, unchanged), the first `render()` 108 ms (driver builds its pipelines on the first draw), only then `textures.get` starts
the 11 fetches (402 ms), and the textures show at about 520 ms. The pieces themselves are cheap here: fetch of all 11 files 3 ms (cache),
WebP decode 11 ms (parallel, 2-11 ms each), upload plus mipmaps 3 ms, shader compile and link at page load 58 ms (already done synchronously inside
`createRenderer`, behind the boot overlay; `KHR_parallel_shader_compile` is available but not needed). On a slower machine, or from a cold disk
cache, fetch and decode grow and the pop-in grows with them, which is what the gate protects against.

How it works now:
1. At page load (`enableRenderer`) `textures.preload(null,8000)` starts all downloads (not on Performance quality), then `renderer.warmMaterials()` uploads
   the decoded layers, then one `render()` is drawn behind the title screen so the first-draw hitch (about 190 ms) happens there.
2. Start, Continue and the tutorial start all go through `overlay('play')` coming from the menu; `session.js` calls `loadGate.begin()` there
   (before the tutorial and the voyage cinema). While `loadGate.holding`, `loop.js` only calls `render()` (no `update`, no clock, no quality adaptation),
   `input.js` ignores keys, `audio.js` keeps the ambience gate closed. Pressing a menu key that leaves play cancels the hold.
3. The gate is released when all 11 files settled (decoded or failed), the atlas finished uploading, and three frames were drawn with the final
   materials. The overlay `#loadGate` (same look as the boot screen, text "Loading the sea..." / "Das Meer wird geladen ...", progress bar from
   downloads 60 percent, upload 25 percent, frames 15 percent) shows only if the hold lasts more than 150 ms and then stays at least 400 ms.
4. Hard timeout 8 s (plus a timer in case frames stop): the game starts with whatever is ready, the shader keeps its procedural path for the rest, and textures
   that arrive later fade in without a gate (they are never waited for twice in one session). Failed files and unsupported WebP count as settled, so they cannot hold the gate.
   Performance quality, economy mode and the software renderer skip the gate entirely.

Measured after: with warm files the overlay does not appear at all, the gate lasts about 60 ms (3 frames) and the first visible frame already has the final
textures (before: first frame without, textures at about 520 ms). With the downloads held back artificially for 1.5 s the overlay appeared 215 ms after Start,
the bar sat at 0 percent, simulation time did not advance, keys were ignored, the ambience gate stayed closed, and the game started 124 ms after the files
arrived. With `createImageBitmap` rejecting every decode the game started 770 ms after Start (overlay shown once because the first frame was slow in that run) and looked
like the untextured game. Hung downloads released the game at the 8 s timeout. `tests/texture-gate.cjs` covers the gate logic and the glue.

## API and integration notes (loader)

The bullet list of integration points below is the plan written before the wiring (line numbers are stale); what shipped is the table in "In the game". The loader API description still holds, except that the renderer uses `atlasGL` rather than per-texture `uploadGL`.

`dist/src/textures.js` is a classic-script global: `textures.get(name)`, `textures.uploadGL(gl,name,{repeat,mipmaps,anisotropy,srgb})`,
`textures.preload()`, `textures.info(material)`. Everything returns `null` until a file is decoded and for any
failure, so shaders must keep their procedural path and only mix the texture in when the sampler is bound
(a `texturesReady` uniform, or a 1x1 neutral fallback texture bound on the unit). Load it before `renderer.js` in `index.html`.

Renderer integration points (read from `dist/src/renderer.js`, the main session owns that file):

- Fragment shader starts at the `const fragment=` template (about line 197). Texture units 0, 3, 4, 5 and 6 are in use
  (`relief` on 6, `mineralVolume` on 3, `opaqueColor`/`opaqueDepth` on 4 and 5, the sun shadow map): use unit 7 and up,
  declare the samplers next to `uniform sampler2D relief;` (about line 228) and set them where
  `gl.uniform1i(uniforms.relief,6)` is (about line 973).
- World-space `worldPoint`, `smoothNormal` and the material code `material` (from `surface` at the top of the file:
  metal 1, stone 4, sand 8) are already available in `main`. There is an existing axis-picking projection helper
  `weather(point,N)` (about line 229) that samples `relief` from the dominant axis. A proper triplanar sample
  (three projections blended by `pow(abs(N),vec3(4.))`) is a small function next to it.
- Seabed sand: the branch `if(material>7.5){ ... }` (about line 735) in the lit-surface block, where the procedural ripple
  is computed. Mix `seabed_sand_alb` into `base` and its normal into `N` here, scaled by `closeDetail` so it fades out
  at distance, and keep the existing `ripple` as the far-field look. World uses `surface.sand` for seabed zones 1 and 2
  (`dist/src/world.js` line 324, the `kind` assignment in the terrain face build).
- Rock: the branch `}else if(material<4.5){ ... }` (about line 754, stone strata) for `wet_basalt` and `coral_limestone`.
  Pick between them with vertex colour (`paint`): dark/blue-grey -> basalt, pale/warm -> limestone. `mineralNormal` (line 298) is
  the existing procedural normal perturbation: replace or blend it with the texture normal for `material==4.`.
- Iron and ship hulls: the `}else if(material<1.5){ ... }` branch (about line 740, rust via `grain`) for `rusted_iron`; the
  whalers in `dist/src/vessels.js` draw with the same metal material, wood is only used if a mesh gets a wood surface code.
- Caustics: the block `float caustic=0.; if(detail<.1){ ... }` (about line 779) builds caustics from two sine ridges.
  Replace the `ridge`/`crossLight` pair with `min(texture(c, uvA).r, texture(c, uvB).r)` or the product, with `uvA` and `uvB`
  scrolling in different directions (`flow*.07 + vec2(clock*.012, clock*.008)`, `flow*.09*vec2(1.,-1.) + ...`), keeping the existing
  `sunReach`, `N.y` and depth fade factors. Note the guard `detail<.1`: that is the far/low-detail path.
- Upload once when the renderer starts, e.g. `const sandTex=()=>textures.uploadGL(gl,'seabed_sand_alb')` called each frame until
  non-null, then cached by the loader. Keep `anisotropy:true` for ground planes.

## Verdict

Worth keeping as a small, cheap pipeline, with realistic expectations. The CLI works, the output is deterministic
(re-baking produced byte-identical files), the whole set is 677 KiB, and the graphs are diffable text. What it does not
do: it does not make the game look AAA by itself. These are generic tiling surfaces, and the shaders already carry
procedural detail with no download cost; the benefit shows on close-up sand, rock and hull surfaces where
procedural noise reads as noise. The tool needs a GPU and a 138 MB install, so it stays an offline step for whoever
authors art, never part of `npm test`. Done since: sand, rock, iron, wood deck and caustics are wired in behind a distance fade, the quality setting and a loading gate (see "In the game" and "Loading"). Still to check: frame time on an integrated or mobile GPU, which this Mac could not show.
