# Effekseer (evaluated, not used)

**Decision, 2026-12-27: no Effekseer runtime in the game.** The runtime (EffekseerForWebGL 1.80.8, MIT, 1.57 MB) was integrated behind a flag and then removed again, together with `dist/vendor/effekseer/` and its `sw.js` cache entries.

## Why
- It plays effect files (`.efk`, `.efkefc`). Those can only be authored in the Effekseer GUI editor. The editor could not be installed on the development machine (access denied by the user on 2026-12-27) and there is no supported command-line route to write effect files.
- With no effect file to play, the runtime was dead weight: it was only loaded with `?vfx=1`, and nothing in the game ever registered an effect, so it never ran.
- The five effects that were wanted ship as a **procedural layer** in `dist/src/vfx.js`, built from the game's own helpers (glow sprites, tubes, rings, point lights). It is always available, costs nothing while idle and needs no download.

## What exists now
`vfx.play(name,x,y,z,opts)` with `zap`, `volt`, `shockwave`, `eruption`, `guardianDeath`. Call sites (all guarded with `typeof vfx!=='undefined'`): `guardians.js`, `hazards.js`, `suits.js`, `heat.js`, `combat.js`. Drawing happens in `presentation.js` (`vfx.drawFx()`). The Settings checkbox "Visual effects" (`preferences.effects`, default on) and `?vfx=0` turn it off. `tests/vfx.cjs` covers shapes, budgets, call sites, and that no runtime is referenced.

## If it is ever wanted again
Only worthwhile if someone authors effects in the Effekseer editor (an artist, or a machine where the editor may be installed). Then: download EffekseerForWebGL from the official release (`github.com/effekseer/Effekseer`, tag 1808 or newer), put it under `dist/vendor/effekseer/`, list the files in `sw.js` `CORE`, and write a small adapter that creates the context from the game's WebGL 2 context, mirrors z (the game is left-handed) and builds matrices matching the game camera (yaw, pitch, near .48, .02 vertical lift). The previous adapter did exactly this and measured no GL state changes with state restoration on; it is in the 2026-12-27 session history, not in the tree. Do not add it before there is at least one authored effect file.
