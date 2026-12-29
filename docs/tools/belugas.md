# The other belugas: pods, calves, convoy civilians

Sola is a beluga with a skinned model (`dist/assets/sola.glb`, 50k triangles, and `sola-low.glb`, 9k, both written by
`tools/sola.cjs`). Until this change the other belugas were a handful of ellipsoid primitives with a generic skin
shader. They now use Sola's model, skeleton and shading.

## Where each beluga comes from

| Character | Draw path | Model |
|---|---|---|
| Sola | `drawPlayer()` in `actors.js` | `solaRig` / `solaLite`, shared rig palette |
| Pod members (adult, adult, calf) | `drawBelugaPods()` -> `drawBelugaPod()` -> `drawBeluga()` in `actors.js`, called from `drawFriends()` in `world.js` | `solaRig` for the nearest six members within 30 m, else `solaLite` |
| Convoy civilians (4 calves) | `drawConvoy()` in `actors.js`, called from `presentation.js` | `solaLite`, scale 0.30 |
| Fallback (model missing, canvas renderer) | `drawBelugaPodPrimitive()` in `actors.js` | the old ellipsoid builder |
| Not belugas | Mote (lanternfish, `moteDesign` in `abyss.js`), Sill (dolphin, `fishModel('dolphin')` in `world.js`), Nera (shrimp), Ollo (crab) | unchanged |
| Hostile "Rogue beluga" (`fauna.js`) | enemy path `drawEnemy` -> `predatorBody(orca)` + `wildShape` | unchanged, still the lofted orca body |

## How a member is drawn

1. `belugaPodMember(pod,i)` reads heading, pitch and bank off the pod path 0.4 s ahead (`podPosition(pod,i,when)`), turns the
   pod toward Sola while she answers, and lets each head look at her within 18 m.
2. `drawBeluga(b,high)` calls `belugaPose(model,key,pose)` in `rig.js`: it samples the `idle`/`cruise`/`turn` clips with
   `sampleClips`, adds head look, fin and scull motion, solves the skeleton with `solveSkeleton` into a private palette
   (one scratch set per beluga key, 24 kept, oldest recycled) and zeroes the matrices of bones 10-13 (Scarf, Fold, Hem,
   Armor). Those four bones carry the red scarf, its knot and the brass pin, so the scarf collapses into the body.
3. `renderer.actor(kind,origin,basis,motion,tint,accent,palette)` takes the palette as a 7th argument. `renderer.js` and the
   shadow pass in `abyss.js` upload `a.palette||rig.palette`.
4. The scars across Sola's left flank are gated in the fragment shader by `lureTint.x>.3`. Sola passes the default accent
   (`[.64,1,.87]`); everyone else passes `BELUGA_ACCENT=[0,0,0]`, which also keeps their coat free of Sola's marks.

## Adding a variant

Edit `belugaKinds` in `actors.js` (`scale`, `girth`, `stretch`, `tint`, `seed`). `tint` multiplies the model's vertex colours,
so `[1,1,1]` is Sola's near white and `[.66,.74,.81]` a grey calf. A new pod member needs a distinct `key`
(`pod.key+'/'+i`) so it gets its own palette. Scars or other marks per animal would need a shader switch next to the
`lureTint.x` gate; there is none today.

## Why the old ones looked fuzzy (measured on 2026-12-27, close-ups at 4 m, 12 m and 35 m)

- Build: 8 to 11 instanced ellipsoids per beluga (body, head, melon, rostrum, peduncle, two flukes, two flippers). The
  overlaps showed as creases and lumps; there was no neck, no sculpted melon and no real fluke notch.
- Shading: `surface.skin` ellipsoids went through the generic branch of the fragment shader (rough 0.42, no wrap lighting,
  no translucent fins, no rim light, no relief normal). Sola's `actor==15` branch has all of those. The only skin detail
  on the primitives was the 2.7x and 15x noise (`mottle`, `film`) multiplied into the albedo, which read as blotchy
  blocks at 3 m.
- Eyes: a 0.04 m dark ellipsoid, drawn only within 24 m, no lid, no catchlight, no mouth line.
- Colour: three flat stops per body part with no belly-to-back gradient across the body.

## Performance (Chromium, software-assisted GL, 30 FPS cap, ms from `renderer.stats`, camera 12 m from the pod)

| Scene | GPU ms before | GPU ms after | drawFriends CPU ms before | after |
|---|---|---|---|---|
| 1 pod + Sola | 4.23 | 4.29 | 0.26 | 0.02 |
| 9 pods in view (synthetic) | 4.10 | 4.74 | 0.29 | 0.12 |
| 17 pods in view (synthetic) | not measured | 5.16 | not measured | 0.24 |

Scene triangles with one pod rise from 104k to 234k (three detailed members at 50k each). With nine pods the cap keeps
it at about 626k: six detailed models plus low models for the rest. The CPU cost fell because the primitive builder
issued dozens of `mesh()` calls per beluga; the skinned path is one `actor()` call and a 14-bone solve.

## Tests

`tests/belugas.cjs`: Sola's glb hashes, shared builder in the draw paths, LOD thresholds and the six-model cap, private
finite palettes, collapsed scarf bones, no scars, calf and adult proportions, 900 frames of animation, convoy, scratch
recycling and both fallbacks.
