# TGG World — Street Life and Chapter 5

Date: 2026-11-28 · Branch `freebuff/767dbf7e4a43a86e1d6056d8`
Base: `1e19ca9` (Workbench frozen at **FOUNDATION PARTIAL**)

This batch does two things: it simplifies the Workbench→ProjectForge link onto
ProjectForge's public read API, and it resumes game work with a street-life
system, a new Chapter 5 and the tests and browser evidence to go with them.

## 1. Workbench link — simplified, same behaviour

`src/workbench/projectforge-link.js` used to read `store.state.receipts`
directly: internal document state, not an API. It now calls
`ProjectForgeStore.listReceipts(projectId)`, a public read added beside
`listFiles`, and keeps every other read on `listProjects`, `getProject`,
`listFiles` and `validateProject`.

Two smaller cleanups came out of the same review:

- the pointless `openStore()` wrapper is gone; the store is constructed once per
  read call, as before;
- `ProjectForgeWorkspace.snapshot()` no longer reads `store.state.receipts.length`
  — it reuses the `generationCount` the store's own `snapshot()` already returns.

Output shapes are unchanged, so the eight link tests pass untouched. The
Workbench chunk went from 137.69 kB to 137.54 kB (gzip 34.98 → 34.96 kB).

## 2. Street life

`src/world/street-life.js` is a pure model: who is on the pavement, at what
hour, in what weather, at what profile budget. It never touches three.js.

- Ten corners anchored to real landmark entrances (`neon-room`, `the-current`,
  `the-vault`, `harborline`, `west-depot`, `vega-casting`, `nadine-salon`,
  `studio-808`, `meridian-festival`, `the-crown`).
- Ten roles with shifts that wrap midnight: vendor, busker, door staff, flyer
  crew, courier, barista, street sweeper, flower seller, newsstand, cab hail.
- Placement uses the same outward-normal rule as the booking queues, so a body
  cannot land inside a wall or in the road. A test asserts every hotspot's
  pavement points are outside the district colliders.
- Rain (≥ 0.35) halves each group and pulls it under the doors (`shelter`), and
  still keeps at least one person per open group.
- Profile budgets: `pc` 36 actors / 28 props / 5 practicals; `mobile` 16 / 14 / 2.
- `signature` changes only when the street changes, which is what makes a 2 Hz
  clock tick cheap.

`src/world/game/street-life-layer.js` renders the plan: one instanced crowd,
one primitive mesh group per prop (cart, amp, rope, bike, bench, planter,
bollard, hydrant, sign, flyers, stand, buckets, broom, cup), and a budgeted
point light per lit corner at night. Wet weather lowers prop roughness
(0.82 → 0.32) and raises metalness, so a rainy street picks up sheen. Day spends
no practical lights.

`src/world/game/city.js` exposes `setStreetLife()` on the district, and
`session.js` calls it wherever the clock already re-blends lighting: scene
attach, the half-second lighting tick, `setTimeOfDay`, `setWeatherFx` and
`debugSetHour`. Interiors and the airport return nothing, so the call is a no-op
outside the district.

## 3. Chapter 5 — Street Level

`src/world/street-missions.js` adds a five-chapter chain's successor:

| Mission | Shape | Decision |
| --- | --- | --- |
| `m5-01-block-walk` | drive → drive + dialogue branch → drive | cover the vendor's pitch / organise the block / keep moving |
| `m5-02-night-market` | drive → drive + dialogue branch → drive | independent / sponsored / city-backed |

They reuse the proven street-mission shape (`m2-04`: district scene, drive
beats, a branch on the middle beat) and the existing decision store. The chain
is appended **after** Act 4.5, so `missionPrerequisites` for every earlier
mission is unchanged — a test pins `m4-01`'s prerequisite at `m3-04-signature`.
The six new objectives are registered in `MISSION_EVENTS`, so the session can
dispatch them through the same table as every other beat.

## 4. Checks actually run

| Check | Command | Result |
| --- | --- | --- |
| Syntax | `node --check` on the three new modules | exit 0 |
| Full suite | `npm test` | **1225 passed, 0 failed** (16.7 s) |
| Build | `npm run build` | exit 0, 5.22 s |
| World chunk | `dist/assets/main-SMHQlSCP.js` | 1,074.03 kB (gzip 373.39 kB) |
| Index chunk | `dist/assets/main-BS9cKJgI.js` | 1,111.54 kB (gzip 353.01 kB) |

Three existing tests asserted hardcoded totals that the new content legitimately
moves. Each was updated to the new truth, not loosened:

- `world-day4.test.js`: 37 → 39 beat-driven missions.
- `world-production.test.js`: 40 → 42 implemented missions, plus the two new ids
  in the list it checks.
- `world-act4*.test.js` (three files): "Act 4.5 is last" became "Act 4.5 is the
  last Act 4 chapter" (the new chapter follows it), instead of "the last chapter
  in the file".

Browser evidence, cloud browser on the local Vite server (`world.html`):

| Evidence | Observed |
| --- | --- |
| Hub renders Chapter 5 | `CH 5 · Street Level`, `5.1 Block Walk`, `5.2 Night Market` |
| Footer count | `42 playable missions · 14 director departments · 16/16 production stages generated` |
| Career creation | four steps; Music Producer / Third Shift; `Start career` boots `scene-airport` at 23:00, sky `#0b1420` |
| Free roam | `scene-district`, canvas present, 528 draw calls, 654,268 triangles at 23:02 |
| Clock drives content | noon 647,792 triangles, sky `#8fb4d6`; 22:00 670,458 triangles, sky `#0b1420` |
| Save round-trip | `tgg-world:saves:v1`, version 1, slot `Buffy`, cash 1,350, hour 23; after reload the hub offers `Continue · Buffy` |

Screenshot: `docs/evidence/world-street-night.png` (night free-roam, mobile
profile, touch controls, street figures on the pavement).

## 5. Truthful limitations

- **Not played end to end.** The two new missions sit behind the full Act 4
  chain, so browser play was not possible without faking save progress. They are
  verified structurally (objectives, events, branches, payouts) and render in
  the hub; they were **not** driven beat by beat.
- **Street actors do not walk.** `createCrowd` places instanced figures; there is
  no gait animation in this worktree, and this batch does not add one.
- **No new shadows.** Lighting gains are the practicals-by-night rule, the wet
  prop response, and the existing clock blend.
- **Bundle delta is unmeasured.** The previous build artifact was not kept, so
  the world chunk's growth is reported as its absolute size, not a delta.
- **Unreal TGG World is not in this repository.** It remains a separate official
  project; this batch touches only the browser implementation.
- **TGG Graphics Studio was not changed** in this batch.

## 6. Recovery point

This document, `docs/acceptance/TGG-WORLD-STREET-LIFE-2026-11-28.json` and the
source changes are committed together; the bundle hash is recorded in the final
hand-off. Nothing was pushed, deployed or provisioned.

## 7. Follow-up — collider sweep and the Chapter 5 playthrough

### What the audit found

Sweeping 192 plans (24 hours at half-hour steps, both profiles, dry and rain)
gave 1,956 actor and 3,950 prop placements. Exactly one was inside a collider:
the `neon-forecourt` bollard authored at `along -5.2` stood 0.6 m inside the Neon
Room's collision margin. It is now at `-3.4`. The same sweep now reports **0
violations** and is a test.

Two related defects were fixed while in there:

- every worker-owned prop was placed at one fixed pavement tile, stacking all
  carts, amps and stands in the same spot; props now stand where their worker
  stands;
- worker props were appended after static fittings, so the prop budget cut the
  cart before a spare bollard. Role props are now ordered first.

### A dead first objective, found by playing it

`m5-01-block-walk`/`sl-reach-block` used `point: 'van'`, but the district's
van-mount branch was hardcoded to the Flats mission's `reach-flats` objective.
Block Walk could never leave its first beat. The district now mounts the van for
**any** street beat whose point is `van`.

### Debug-only mission entry

`start(id, { bypassAvailability })` skips the lock and nothing else; the mission
still runs the real scene load, beats, decisions, rewards and save path.
`window.__TGG_WORLD__.debugStartMission` is attached only when
`location.hash === '#debug'`. Verified in the browser: `#debug` → `function`,
plain `world.html` → `undefined`.

### Both missions played end to end (browser, mobile touch layout, 440×880)

| Step | Observed |
| --- | --- |
| 5.1 start | `scene-district`, objective `sl-reach-block`, all three objectives listed, prompt “The cargo van is on the Studio Row curb” |
| Touch ACT at the van | mode `vehicle`, objective `sl-hear-block`, toast “Objective: Hear what the corner lost” |
| Arrive Neon Room forecourt | Nia dialogue, two lines, three-way branch |
| Choose “Get the block to split the cost” | decision `paid: true`, flag `block-organised`, reputation 6 → 16, xp 110 |
| Market gate | 3/3 objectives ticked, **MISSION COMPLETE**, `$0 / +6 rep / +220 xp`, reputation 22 |
| 5.2 start | objective `sl-setup-market`; ACT at the van → `sl-vendor-terms` |
| Marisol dialogue | chose “Run it independent”: +$600, +8 rep, +120 xp, flag `market-independent` |
| Gate | **MISSION COMPLETE**, `$600 / +8 rep / +260 xp`, rows include “Chapter 5 complete” and “Decision · Run it independent” |
| Totals | cash 1,350 → 2,550, reputation 22 → 38, xp 330 → 710 |
| Reload | `tgg-world:saves:v1` v1, both missions in `missionsCompleted`, both flags, both decisions, totals intact |
| Console | no application errors or rejected mission events |

The completion card's hidden prompt button (`w-prompt hidden`) was checked and is
correctly invisible, not a stale-input bug.

## 8. Fresh-eyes pass — simplification, branch replays, two more defects

### Simplification

`streetLifeAt` built a `byHotspot` map and then guarded its own lookups with a
`has()` check that could never be false, because the map was filled from the same
loop that read it. Map and guard are gone; the function walks the plans directly.
A duplicated comment in `session.start` about the availability bypass was merged
into one. No behaviour changed — the 10 street-life tests and the full suite ran
unchanged afterwards.

### Defects found while replaying the branches

- **A short tap on ACT was dropped.** The HUD set `touch.interact` on
  `pointerdown` and cleared it on `pointerup`, while the session samples touch
  state once per frame. A press-and-release inside one frame never set
  `interactPressed`. The flag is now held for 80 ms after release, longer than a
  frame at any supported rate, so a tap is always seen exactly once.
- **`debugStartMission` rebuilt the game in a live run.** It called `startGame`,
  the menu entry point, which tears down and recreates the HUD, audio and scene.
  In a live game it now switches missions through `session.start`, the same path
  the phone uses, and still skips only mission availability.

### All six branch options played (browser, mobile touch layout, 440×880)

Each replay started the mission on the live session, mounted the van with the
ACT touch button, drove to the mission venue with the placement hook, chose the
option, finished, and stood at the booth. Baseline before the replays: cash
2,550, reputation 38, xp 710, both missions complete.

| Mission | Option played | Decision | Flag after | Paid | Totals after |
| --- | --- | --- | --- | --- | --- |
| 5.1 | Cover the vendor's pitch | `block-cover-pitch` | `block-pitch-covered` | false | 2,550 / 38 / 710 |
| 5.1 | Keep moving | `block-keep-moving` | `block-walked-past` | false | 2,550 / 38 / 710 |
| 5.2 | Take the sponsor's money | `market-sponsored` | `market-sponsored` | false | 2,550 / 38 / 710 |
| 5.2 | Take it to the city | `market-city-backed` | `market-city-backed` | false | 2,550 / 38 / 710 |

After every replay the previous choice's flag was gone, the new flag was present,
the mission stayed in `missionsCompleted`, and cash, reputation and xp were
unchanged — replaying a decision rewrites the story flag without paying twice.
A reload after the last branch kept both decisions, both flags, both completions
and all three totals.

### Checks after this pass

| Check | Command | Result |
| --- | --- | --- |
| Full suite | `npm test` | **1227 passed, 0 failed** (16.6 s) |
| Build | `npm run build` | exit 0, 5.34 s |
| World chunk | `dist/assets/main-SMHQlSCP.js` | 1,074.03 kB (gzip 373.39 kB) |
| Index chunk | `dist/assets/main-BPEW1jb2.js` | 1,111.76 kB (gzip 353.14 kB) |

The suite last ran before a one-line return-value tidy inside `main.js`, which
has no unit tests; the build and the browser check after that tidy both passed.

### Still not proved

- Steering over a full route is still simulated with `debugSetVan`; the arrival
  triggers, dialogue, beats and rewards are the real ones.
- The touch layout is the cloud browser's, not a physical handset.

### What this playthrough does not prove

- Driving used the vehicle-placement QA hook (`debugSetVan`) instead of holding
  steer keys for a full route; the arrival triggers, dialogue and beats were the
  real ones.
- Branch choices were real UI clicks. The other four options were played later;
  see §8.
- Mobile was the cloud browser's touch layout, not a physical handset.
- Replay and relaunch were exercised in §8.
