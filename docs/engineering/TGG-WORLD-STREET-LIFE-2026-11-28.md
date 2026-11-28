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
