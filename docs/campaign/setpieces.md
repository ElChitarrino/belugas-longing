# Set pieces

Authored, replay-safe side stories and sector beats that sit between a sector's repairs and its boss. They exist to
add campaign length without grinding: each is a short list of steps (2 to 4 minutes), has a story beat in English and
German, pays a reward once, and never respawns. The framework is `dist/src/setpieces.js`. Per-sector data lives in
`dist/src/setpieces-s1.js` ... `setpieces-s5.js` and only calls `registerSetpiece({...})`. Adding set pieces to a sector
does not need a framework change.

Status (2026-12-27): sectors 1 (Pump Exchange) and 2 (Habitation Block) are filled, three pieces each.
`setpieces-s3.js`, `-s4.js`, `-s5.js` are empty stubs, already registered in `dist/index.html` and `dist/sw.js` CORE.
Sectors 3 to 5 (Cable Yard, Freight Transit, Directorate Vault) take their pieces without touching the framework.

## Rules a set piece follows

- It gates nothing unless `critical:true`. Per sector: one to three critical pieces (they stand between the repairs and the
  boss/seal; sectors 1 to 3 carry two each, in registration order) plus one or two optional ones. Critical pieces become the objective after the repairs, block the seal with a
  hint toast until done, and are shown gold on the chart. Optional pieces are listed in the journal as routes
  (`route='setpiece/<id>'`) and as blue stars on the chart.
- Open-water enemies are never reduced. Set-piece foes are pushed behind the authored roster (`enemies.slice(0,
  enemiesAt.length)` is untouched), and removed again when the step ends or the player leaves.
- Positions are derived, never rolled. A site is found by a deterministic search round an anchor leg (see Site below).
  `oceanChunk` is only called, never changed, so `tests/ocean-gen.baseline.json` stays byte-identical. Never add rolls to
  the sequential `oceanChunk` stream.
- Completion persists in `oceanHistory` strings (`sp/<id>/go`, `sp/<id>/s<k>`, `sp/<id>/done`), which every save already
  carries. Old saves load unchanged. A step in progress restarts at its beginning after loading, dying or leaving.
- All player-facing text is an `[english, german]` pair. A string that is not a pair is rejected at registration.

## Data schema

```js
registerSetpiece({
 id:'cable/dead-line',          // sector-prefix/name, lowercase, digits, hyphen; unique; never rename once shipped (save key)
 sector:2,                      // chapter index 0..4 (Cable Yard is 2); must match the file's sector
 critical:false,                // true = gates the sector seal and shows as the objective after the repairs
 title:['The Dead Line','Die tote Leitung'],
 requires:{tasks:2,rescued:true,after:'cable/other'},   // optional: repairs done, rescue done, another piece done
 site:{from:'b',to:'t1',t:.5,lateral:-16,radius:26,height:7,trigger:18},
 story:{brief:[en,de],outcome:[en,de]},                 // brief shows on start, outcome on completion and in the journal
 steps:[ {kind:'investigate',...}, ... ],               // 1..7 steps, run in order
 reward:{xp:60,pearls:5,items:{salve:1,air:1},ore:[[1,1]],rep:[[0,1]]}
});
```

- `site.from` / `site.to`: anchors of the sector: `p` previous seal (or the exit for sector 1), `b` briefing, `r` rescue,
  `s` seal, `z` boss arena, `t0` `t1` `t2` repair sites. The piece sits at `t` along that leg (0 = from, 1 = to, -0.3..1.3
  allowed) pushed `lateral` units sideways (the sign picks the side, max 60). `radius` 12..70 (default 20)
  is the clear water the piece needs, `height` 4..24 (default 7) lifts the site above the seabed, `trigger` 8..40
  (default 18) is how close Sola must come to start it.
- `reward.xp` 0..400, `pearls` 0..40, `items` keys `salve|air|force|current` 1..3 each, `ore` `[[0 Brass|1 Opal|2
  Sunstone, 1..4]]`, `rep` `[[0 Lowmarket Union|1 Open Water|2 Broken Choir, -3..3]]`. Keep rewards close to the existing
  ones (critical 90 to 100 xp, optional 60 to 70) so the economy does not drift.
- Step fields common to every kind: `kind`, `label` (pair, required: the objective text), optional `intro` (toast when the
  step begins), `text` (toast when it ends), `prompt` (E prompt, required by the kinds that use E).
- Offsets `[dx,dy,dz]` are world units (5 m each) from the site, +z north. Keep them within roughly 70 units of the site:
  the resolver only guarantees open water at the site, and `spPos` swings points out of rock and seabed (and escort
  destinations round obstacles) but cannot invent water. Positions are cached per seed.

## Site resolution

The search tries candidates round the authored point nearest-first (leg shifts x rings x 8 angles), then relaxes the rules in
three passes (`spPasses`). Rules: on the chart (|x| <= 262), inside the district, clear of mission sites (repair, briefing,
rescue, seal), open water (seabed below `seaLevel-24..-16`, no island shoulders), clear of tunnel networks and cities and
rocks, clear of chunk finds (strict pass only), clear of sea logs and of earlier pieces of the same sector. Typical drift from the
authored point is 0 to 120 units. Sites differ per seed (that is intended) and are resolved one per frame in the background
(`spPrimeStep`); `spSiteSync(def)` resolves immediately (tests, pacing, restoring a saved route).

To debug a piece that finds no site (it is silently unavailable, tests fail): in a test harness call `spExplain(def)`, which
returns `{site, why}` with a count per rejection reason (`chart district mission shallow tunnel sealog seabed city rock find
piece`). Move the anchor leg or shrink `radius` rather than weakening the rules.

## Step kinds

Each kind lives in `spKinds` in `setpieces.js`. Parameters (default in brackets):

| kind | what the player does | parameters |
|---|---|---|
| `investigate` | reach a spot, then press E, or hold still near it for `hold` seconds | `at`, `hold` (0..12; omit for an E step), `r` [2.8], `prompt` (needed for an E step) |
| `wave` | defeat one to four groups, one after the other | `at`, `waves:[{roles,rank,spread,text}]`, `engage` [36], `radius` [14] |
| `hold` | stay inside a ring for `seconds` while hunters trickle in | `at`, `seconds` (10..120), `radius` [7], `pressure:{roles,every,max,first,rank,text}` |
| `escort` | lead a small group to a destination; ambushes fire at progress fractions | `at`, `to`, `members` (1..5), `speed` [7.5], `ambush:[{at:.1 to .95,roles,rank,text}]`, `join`, `pinned` |
| `tunnel` | enter the nearest tunnel network (light suit shows the way) and reach its far room | `reach` [380] (100..500), optional E `prompt`, `skip` pair (needed: the step is skipped with this text on seeds with no network in reach) |
| `run` | pass a chain of gates against the clock; failing restarts the run | `gates:[[dx,dy,dz],...]` (3..9) or `course:{n,leg,rise,heading}` (oriented along the best current), `limit` (10..120 s, default from length) |
| `stealth` | cross a patrol ring unseen; being seen turns the watchers into a fight | `at` (patrol centre), `goal` (at least radius+6 away from `at`), `watchers`, `radius` [14], `sight` [10], `alarm` (extra foes on alarm), `alarmLabel`, `engage` [60], `rank` |
| `salvage` | pick up a crate with E and carry it; a hit knocks it loose | `from`, `to`, `guards` (spawn when the crate is lifted), `prompt` (required), `deliver`, `alert` |
| `miniboss` | defeat one named elite with optional adds | `at`, `role`, `name` pair, `hpMul` [1.3] (1..3, elites already take x1.85), `adds`, `engage` [38], `rank` [4], `intro` |

Roles are `fauna` names (for example `Reef shark`, `Hammerhead`, `Great white`, `Piranha`, `Salvage diver`,
`Harpoon hunter`, `Riot diver`, `Reef octopus`). Enemy rank is `3 + sector*5 + rank` so pieces scale with the sector; use the
`rank` field (-2..+4) to tune a group, not the role. Never set `e.boss` on a set-piece foe (`bossFor()` would break).

## Adding a set piece (sectors 3 to 5)

1. Open the sector's file (`setpieces-s3.js` for Cable Yard, `-s4` Freight Transit, `-s5` Directorate Vault). Do not edit
   `setpieces.js`. Append only: the order of registration decides which piece claims space first within a sector and so
   changes where every later piece resolves.
2. Pick an anchor leg per piece so the three pieces of a sector are spread: one before the boss (critical), the others on
   the rescue and previous-seal legs. Reuse the chapter's existing hazards: tunnels (`tunnel`), currents (`run`), whalers and
   sector enemy roles.
3. Write the story in the melancholic flooded-city tone (Beluga Sola searching for Mote): short, concrete, no jokes. The
   brief is read in a toast (about 12 s), so aim for 200 to 280 characters in English.
4. Write the German by hand. It must pass the conventions of `tests/german.cjs` and `localize(de)===de` (tests/setpieces.cjs
   checks both): „…“ for speech, no English words left, no ellipsis dots at the end, `Sola` and `Mote` kept as names.
   Use the established terms (Pumpenzentrale, Wohnblock, Direktorium).
5. Mix step kinds inside the sector (the test wants at least four different kinds per sector across its pieces) and keep
   a piece to 3 to 4 steps.
6. Run `node tests/setpieces.cjs`. It checks the schema, German text, that every piece finds an open-water site on 12 seeds
   and all its waypoints are in water, plays every piece of sectors 0 and 1 through with a simulated player, the save
   round trip, loading the old v100 save, and the objective flow. Extend its sector loop (`for(const sector of [0,1])`)
   to include your sector so your pieces are played through too.
7. Run `node tools/pacing.cjs` and read the set-piece section (below). A piece should add 2 to 4 minutes in the typical case.

### Adding a new step kind

Only if none of the nine fits. Add `spKinds.<name>={check,enter,tick,goal,points,draw,...}` in `setpieces.js`:
`check(step,def)` returns problem strings, `enter(rs)` builds runtime state in `rs.data`, `tick(rs,dt)` returns true when the
step is done, `goal(rs)` returns `{x,y,z,label}` for the objective arrow, `points(def,step)` lists the waypoints for the
pacing tool, and optional `target/prompt/interact` (E), `draw(rs)` and `leave(rs)`. Spawn enemies only through `spMob(rs,...)`
so they are cleaned up. Add a dwell time for it in `tools/pacing.cjs` (`SP` table; the tool throws on an unknown kind) and a
branch in the autoplayer of `tests/setpieces.cjs`.

## Integration points (for reference)

| where | what |
|---|---|
| `campaign.js` `wardenEncounter(dt)` | calls `spTick(dt)` once per frame (state machine) |
| `campaign.js` `activeObjective()` / `updateObjective()` | critical goal first; `route==='setpiece/<id>'` for optional pieces |
| `campaign.js` `openJournal()` | `spJournal(body,makeRoute)` section |
| `campaign.js` `target()` / `interact()` | keys `sp/<id>` for E steps (crate, buoy, tag) |
| `campaign.js` seal gating | `spCriticalPending(chapter)` hint toast |
| `campaign.js` `damage()` | `spHurt()` drops a carried crate, `spPlayerDown()` resets the step |
| `quest.js` | badge kind `setpiece` (title, step label) |
| `persistence.js` `loadCampaign` | route whitelist accepts `setpiece/<id>` via `spRouteOk` |
| wrappers installed by `setpieces.js` | `drawChart`, `surveyKey` (legend), `drawCrossing` (world visuals), `streamOcean` (keep foes in the roster), `advanceFoe` (patrols stay unalerted), `reset`, `seaLogPrompt` (E prompt) |

## Localisation

`spT(pair)` picks the language. Dynamic parts (distances, counters) are built from `mt(en,de)` pairs in the framework. Role
names inside `watchers`, `guards`, `roles`, `adds` and `alarm` are fauna names and are not translated by the set piece
(the game localises role names itself).

## Pacing

`tools/pacing.cjs` (npm run pacing) adds set pieces to the sector model:

- Critical pieces are routed after the repairs and before the boss, so they raise the critical path. Their waypoints come
  from `spKinds[kind].points`, the swim between them is derived from the resolved positions, and each step adds a dwell
  from the `SP` table (fast / typical / slow seconds per step kind, plus ~22 s per piece for briefing, outcome and reward).
- Optional pieces are counted as full excursions (swim to the site and back, internal route, dwell) in the "optional" line.
- The projection line gives sectors without pieces the mean of the sectors that have them. It drops as you fill in sectors 3
  to 5 and then becomes the real figure.
- Changing a kind's dwell is an argument about player behaviour, not geometry: edit `SP` and say why in the commit.

Numbers at 2026-12-27 (typical player, mean over seeds 1, 42, 7241): critical path 49.7 min (was 43.7), each filled sector
about +3 min critical and +5 min optional; projected with 3 pieces in every sector 58.6 min critical and 85 min with all
optional; with every Last Crossing episode 92 min.

## Testing

```
node tests/setpieces.cjs       # registry, German, sites on 12 seeds, playthrough of sectors 0 and 1, save, objective flow
node tests/german.cjs
node tests/ocean-gen.cjs       # must stay green; never regenerate its baseline for a set piece
node tests/offline.cjs         # every new script must be in sw.js CORE
```

Needs a human in a browser (no Node test can judge): visuals of beacon, hoops, crate and escort figures; the feel of the stealth
patrol and the current run; the tunnel step with the light suit; mini-boss tuning; toast lengths and German wording on a real
HUD; the chart star and legend; the journal section and quest badge; and the first-resolution hitch when a piece resolves.
