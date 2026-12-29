# Echo ping (P): highlight window, wave, sounds

Code: `dist/src/echo.js` (state, drawing, sound trigger), hooks in `world.js` (`pingOcean`, `advanceEcho`), `actors.js`
(`drawEcho()` next to `drawShield()`), `presentation.js` (name tags), `hud.js` (`markEcho`), `session.js` (`echoReset`).
Test: `tests/echo.cjs`.

## What a ping highlights, and for how long

- HUD beacons (markers from `markEcho`), the name tags, and the 3D wave, rings and glints from `echo.js`.
- All of them end together `echoTuning.highlight` seconds (10) after the ping. The clock is game time: it only advances
  inside `advanceEcho(dt)`, which runs from `update()`, so the pause menu, the book and the title screen do not run it.
- The last `echoTuning.fade` seconds (2) fade out; with full motion the glints also blink gently, with reduced motion
  (`preferences.motion`) they only fade.
- A new ping restarts the window and removes the previous ping's beacons first.
- `reset()` (new game, load, death-and-retry) and a jump of more than `echoTuning.jump` units in one tick (respawn,
  teleport) clear the highlight.
- Kept on purpose: `lastSweep` (the journal's "Last sonar sweep" list, never saved, replaced by the next ping),
  `echoFix` (a waypoint the player pinned) and the tutorial chest marker (the lesson's objective).

## Tuning

Everything is in `echoTuning` at the top of `echo.js`: `highlight` (seconds), `fade`, `speed` (wave speed, keep it equal
to the `32` used by `advanceEcho` in `world.js`), `maxTargets` (3D glints), `glintEvery`, `jump`.

## Adding an echo target kind

1. Add its candidate to the `candidates` list in `pingOcean()` (`world.js`) with `{item,name}`; `item` needs x, y, z.
2. If it should get a HUD beacon, map it to a kind in `echoMarkerKind()` (`hud.js`): `loot`, `objective`, `danger`, `structure`.
3. If a collected or defeated item must stop glowing, make `activeEcho()` (`world.js`) return false for it.
4. The 3D glint colour comes from `echoKindColor` in `echo.js` (same kinds). Nothing else is needed: the sweep reveals the
   target when the wave reaches it, and the glint, name tag and beacon follow.

## Sounds

`sola.echo.bell` (high glass bell, partials about 1.8-5 kHz, 1.7 s) and `sola.echo.whale` (soft rising-falling moan,
2.7 s with a 0.4 s lead-in of silence so the bell leads) are designed in `sfx-sola.js`; `audio.js` has foley entries
with the same names that serve as the fallback when the engine is absent. Both play from `echoPing.sound()` through
`playFoley`, so the sound gate, quiet and volume settings apply. Preview:
`node tools/render-sfx.cjs /tmp/echo-preview --filter='sola.echo' --variants=3`.
