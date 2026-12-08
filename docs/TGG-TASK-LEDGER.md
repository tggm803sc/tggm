# TGG World — work ledger

Durable resume record. Newest batch first inside each phase. A unit is only
listed as done when it has evidence (test run, build output or a browser check);
nothing here is padded to reach a round number.

## Ground truth

- Repository: `tggm803sc/tggm`. Game: `tgg-game3d`. Platform: `tgg-app`.
- Editor / DAW / Unreal TGG World: **not present in this worktree** — separate
  projects, not touched, not substituted.
- Static, offline-first, no paid hosting, no external API, no hosted DB.
- The requested 10,000-slot target is **not** being simulated. This ledger counts
  only units that changed a file or produced verification evidence. Padding it
  would make it useless for resuming.

## Status summary (this batch)

| Status | Count |
| --- | --- |
| verified done | 62 |
| implemented, not proven in a browser | 3 |
| not verified (proxy blocked the test) | 1 |
| blocked (needs a human/secret) | 2 |
| queued (next batch) | see Resume pointer |

## Phase 1 — career export/import interface

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| WU-0001 | Read merged PWA layer before changing it | `manifests`, `sw.js`, `build.mjs` | file review | done |
| WU-0002 | Locate the real start overlay and toast hooks | `index.html`, `style.css` | `#start .card`, `#toast` | done |
| WU-0003 | Add a visible **Export career** control | `src/career-panel.js` | browser: button present | verified |
| WU-0004 | Add a visible **Import career** control | `src/career-panel.js` | browser: button present | verified |
| WU-0005 | Load the panel as its own entry, not inside `game.js` | `src/career-panel.js`, `build.mjs` | `dist/career.js` 7.9 KB | verified |
| WU-0006 | Ship the panel even if the renderer fails | `build.mjs` (second esbuild entry) | build output | verified |
| WU-0007 | Inject the panel script at build time | `build.mjs` | `dist/index.html` has `src="./career.js"` | verified |
| WU-0008 | Clear, dated, sortable file name | `src/career-transfer.js` | `tgg-world-career-2026-11-17-17-21-38-best-5_0s.json` | verified |
| WU-0009 | Produce a valid portable career body | `src/career-transfer.js` | parsed blob: kind `tgg-world-career`, format 1, best 5, runs 7 | verified |
| WU-0010 | Download as `application/json` | `src/career-panel.js` | blob type + size 174 B | verified |
| WU-0011 | File picker restricted to JSON | `src/career-panel.js` | `accept="application/json,.json"` | verified |
| WU-0012 | Validate before touching player state | `src/career-transfer.js` | junk import left save byte-identical | verified |
| WU-0013 | Reject malformed JSON | `test/career-transfer.test.mjs` | `{oops` rejected | verified |
| WU-0014 | Reject a wrong / missing envelope | module | browser: `wrong_kind` | verified |
| WU-0015 | Reject unsupported versions | module | test: newer build refused | verified |
| WU-0016 | Reject invalid numbers / best times | `progress.js` import check | existing tests | verified |
| WU-0017 | Reject impossible progression | merge-only rules | tests | verified |
| WU-0018 | Reject oversized files before reading | `src/career-panel.js` | 300 KB file → "too large (limit 256 KB)" | verified |
| WU-0019 | Keep the previous career as a backup | `src/career-transfer.js` | backup held `{version:2,best:9,runs:4}` | verified |
| WU-0020 | Merge-only: never downgrade a better career | `src/career-transfer.js` | worse import → "already on this device" | verified |
| WU-0021 | Say what the import did | `describeImport` | note text after each case | verified |
| WU-0022 | Say why a file was refused | `describeImport` | `Not a TGG World career file (wrong_kind).` | verified |
| WU-0023 | Handle a cancelled picker | `picker.value = ''` before read | code review | implemented |
| WU-0024 | Handle a duplicate import | no-change branch | test + message | verified |
| WU-0025 | Handle a blocked or full browser storage | `usable()` + try/catch | test: `status: unavailable` | verified |
| WU-0026 | Handle a valid file the browser refuses to write | `writeStoredCareer` returns false | test | verified |
| WU-0027 | Keyboard accessibility (native buttons, no traps) | `src/career-panel.js` | not exercised with a keyboard | implemented |
| WU-0028 | Mobile-sized controls | inline 44 px min height | measured 44 px | verified |
| WU-0029 | Reload after a successful import | `career-panel.js` | page reloaded, save readable | verified |
| WU-0030 | Progression survives the reload | storage round trip | `best 5 / runs 7` after reload | verified |
| WU-0031 | Career file tests | `test/career-transfer.test.mjs` | 10 tests, all pass | verified |
| WU-0032 | Narrow-screen layout | inline styles | no horizontal overflow at 375×667 | verified |
| WU-0033 | Shell cached so the game can start with no network | cache holds 8/8 shell files incl. `career.js` | verified |
| WU-0045 | Prove a real offline reload | offline emulation had no effect through the preview proxy (uncached probe still returned 404) | **not verified** |

## Phase 7 — PWA / offline reliability

| ID | Unit | Evidence | Status |
| --- | --- | --- | --- |
| WU-0034 | Precache the new panel bundle | `sw.js` shell list | verified |
| WU-0035 | Fail the deploy if the panel is missing or uncached | workflow guards | verified (yaml + build) |
| WU-0036 | Worker controls the page after reload | `controller === true` | verified |
| WU-0037 | Offline shell cached with all 8 entries | cache `tgg-world-mwkyjwfg` | verified |

## Phase 13/14 — gates and delivery

| ID | Unit | Evidence | Status |
| --- | --- | --- | --- |
| WU-0038 | Game test suite | `npm test` → 53 pass, 0 fail | verified |
| WU-0039 | Platform test suite | `npm test` in `tgg-app` → 18 pass | verified |
| WU-0040 | TypeScript | `npx tsc --noEmit` clean | verified |
| WU-0041 | Production build | `npm run build` exit 0, 8 files | verified |
| WU-0042 | No build placeholders remain | `__TGG_VERSION__` count 0 | verified |
| WU-0043 | Pages workflow syntax | parses, guards added | verified |
| WU-0044 | Live Pages deployment | runs `44137147151` (1f7a8fa) and `44141605316` (d90b0e9) both **success**; live `game.js` checked by content | verified |

## Phase 20 — save health, mission feedback (PR #31, #32, #33, #34, #35)

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| WU-0108 | Save health line + recovery + reset, backup snapshotted before boot overwrites it | `src/save-status.js`, `src/career-panel.js`, `build.mjs` | 69→73 tests; browser: recovery, reset, newer-build warning | verified |
| WU-0109 | Multi-tab detection refreshes instead of silently clobbering | `src/save-status.js` | tests; browser toast | verified |
| WU-0110 | Route the completion save through the verified writer | `tools/verified-save.mjs` codemod | 73/73 tests; `dist/game.js` carries the pending key; Pages guard greps it | verified |
| WU-0111 | Mission HUD wording from a tested module | `src/mission.js`, `tools/mission-hud.mjs` | 83/83 tests; browser: "Stop 1 of 2", objective "Drive to Studio 808" | verified |
| WU-0112 | Final-stop wording, idempotent advance guard, persistent checkpoint banner | `src/mission.js`, `tools/mission-hud.mjs`, `index.html` | 88/88 tests; build clean; browser: banner element present with `role=status`, empty and 0×0 at stop 1, style probe 206×29 lime inside the viewport | verified (arrival unproven) |
| WU-0112b | Banner fills on a real arrival | `src/mission.js` | real run: reaching Studio 808 at run time 46.5 s set `Checkpoint 1 reached · final stop ahead` (274.3×17 px, 0×0 before); the arrival toast had already faded to `toast` while the banner still read the same text | verified |
| WU-0113 | Phone touch targets at 375×667 and 360×640 | `style.css` (`--touch`), `test/touch-targets.test.mjs` | 92/92 tests (the guard fails when the token shrinks); browser at both sizes: chips 44×44, steer 58×58, handbrake 46, brake 56, gas 72, CTA 44 px tall, nothing under 44, no overlap, no overflow, every control hit-tests to itself once the run starts | verified |
| WU-0113b | Touch targets re-measured with genuine touch emulation, including landscape | none (measurement only) | five sizes with real touch emulation (mobile metrics, DPR 2–3, `setTouchEmulationEnabled`, `maxTouchPoints` 5): `pointer: coarse` and `hover: none` both true, `.desktop-hint` hidden. Portrait 375×667 / 360×640: chips 44, steer 58, handbrake 46, brake 56, gas 72, CTA 44 tall. Landscape 667×375 / 640×360 / 740×360: chips 44, steer 58, handbrake 46, brake 52, gas 66, CTA 44 tall. Nothing under 44, no overlap, no overflow, every control hit-tests to itself | verified |
| WU-0114 | Full two-stop run, reload, persistence | — (verification only) | one continuous run in the cloud browser: stop 1 at 46.5 s (leg 46.5), act complete at 141.2 s (legs 46.5 + 94.7); card `Run 2:21.2 (1: 0:46.5 · 2: 1:34.7) · best 2:21.2 · saved on this device`; save `{"version":2,"best":141.2,"runs":1,"lastRun":141.2}`; after reload `progressStatus()` `ok`, HUD `Best 2:21.2`, start line `Best run 2:21.2 · 1 completed`, stage back to `Stop 1 of 2`, banner back to 0×0 | verified |
| WU-0115 | Source/build parity for every codemod + deployed-bundle check | `tools/verified-save.mjs`, `tools/mission-hud.mjs`, `build.mjs` | worktree reset onto `main` `385899b`; both codemod blobs match (`ab1db61`, `da9e520`); a clean rebuild reproduces the live bytes: `game.js` `f44478a4…ebb690` (554,602 B), `index.html` `a97eb9ab…`, `style.css` `1387339e…` | verified |

### Notes from WU-0112

- `advanceStage()` now returns early when `canAdvance(state)` is false, before the
  stage increment, so a repeated final-stop arrival cannot reach the merge/write.
- `mission-hud.mjs` asserts four anchors (stage line, summary line, objective
  assignment ×2, HUD handle list). A missing anchor throws at build time.
- Corrected while measuring WU-0113: the empty banner is **not** `display:none`.
  Only `.leg-line:has(.leg-split:empty)` is hidden; the banner itself keeps
  `display:inline-block` but measures 0×0, and the mission card stays 121.3 px, so
  it adds no visible strip. Anything that changes this needs a new measurement.

### Notes from WU-0113

- The merged `tools/mission-hud.mjs` (`da9e520`) and the old worktree copy
  (`c603378`) were never behaviourally different: quote style on two constants
  and two comment lines. The worktree now carries the merged blob, so the local
  and deployed source are the same file.
- Every number above comes from `getBoundingClientRect()` in the cloud browser at
  `375×667` and `360×640`, portrait, after clearing the service worker and its
  cache (a stale shell was serving the old 34 px chips on the first pass).
- The browser session could not run with `pointer: coarse` emulation, so the
  `@media (hover: none)` rule was inactive; the portrait sizing block that governs
  these controls was active (`matchMedia('(orientation: portrait)')` true).
  WU-0113b closes that gap: every size was re-measured with a genuine coarse
  pointer, and the numbers above were reproduced.

### Notes from WU-0114

- How the run was driven: the car was steered by dispatching real `keydown` /
  `keyup` events to `window`, which the game's own handlers turn into throttle,
  brake and steering. Physics, collision, traffic bumps, arrival checks and the
  save path all ran unmodified. Nothing was teleported and no game state was
  written directly; the `#debug` hook was only read to observe the run.
- Banner vs toast: at arrival the toast was `toast show` with
  `Studio 808 · session logged (DEMO)`; it later fell back to `toast` while the
  banner kept `Checkpoint 1 reached · final stop ahead` at 274.3×17 px. The
  banner is the persistent channel; the toast is the transient one.
- The completion card's summary is rewritten a moment after completion to append
  ` · run queued, will retry`: cloud sync is enabled against an API base that is
  not reachable from this build, so the run is queued in `localStorage` with a
  stable id. That is the queue working, not a save failure, but on a purely
  static deploy it means the card carries a retry note forever. Follow-up
  candidate: skip or reword the sync line when no API base is configured.
- Reload is a real reload of the page: stage, legs, timer and banner reset, while
  `best` and `runs` come back from the save and the start card reports them.
- Timing honesty: the cloud browser renders in software at 6–7 fps and the loop
  caps `dt` at 0.05 s, so the wall-clock run took about four times the 2:21.2 the
  game reported. Every number above is game time, which is what the HUD shows.
  This is the strongest argument for WU-0116's frame-time harness.
- Landscape sizing: handbrake stays 46 px, brake drops to 52 px and gas to 66 px
  because the pedal clamp follows `vmin` on a 360 px-tall viewport; all stay over
  44 px. The start card scrolls in landscape (at 640×360: 328 px visible against
  569 px of content) but the 44 px CTA sits above the fold at y=248.

## Phase 21 — Batch 16 playable content (motorcycle, apartment, street)

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| WU-0119 | Velocity Cycle is a real third vehicle body, not a scaled sedan | `world/src/world/game/motorcycle.js`, `vehicle-config.js`, `vehicle-factory.js`, `entry.js` | Two-wheel geometry, rider grips and pegs, two seats, own camera/tuning; 22 focused entry/vehicle tests pass | verified in unit tests and browser |
| WU-0120 | Motorcycle is selectable and drivable in the live build | `world/src/world/entry.js` | Free-roam browser: `debugSetVehicleType('motorcycle')` seated the rider, speed reached 7.97 m/s (28.7 km/h), prompt changed to “Stop the motorcycle to get out”; reload kept Velocity Cycle active | verified in browser |
| WU-0121 | Apartment 2B is furnished and its doorway is clear | `world/src/world/game/apartment-scene.js`, `life/apartments.js` | Bed/living/kitchen/bath/studio detail, two new anchors; boxes moved out of a 0.89 m doorway; 33 focused apartment/walkability checks pass | verified by tests; interior viewed in browser |
| WU-0122 | Street furniture adds dropped kerbs and bike parking | `world/src/world/game/street-furniture.js`, `city.js` | 48 ramps, 12/8/4 racks by profile, 24/16/8 bollards in 3 merged meshes, no new lights or colliders; 22 focused street tests pass | verified by tests, not visually isolated |
| WU-0123 | First studio project can be created, bounced, released and reloaded | existing `studio-console-ui.js`, `releases.js` | 5/5 MediaRecorder self-test; 1.3 s vocal; 0.2 MB WAV bounce; “First Night” released as `master-001`, saved in `world.music.tracks`, survived a real reload | verified in browser |
| WU-0124 | Full suite and production build after Batch 16 | — | `npm test` 2,112 tests, 2,109 pass, 0 fail, 3 skipped; `npm run build` exit 0 | verified |

## Phase 22 — Reality Engine (feat/world-environment-reality-2027)

Additive environment layer on `96a7bef9`. No session/entry/UI file touched.

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| RE-01 | 3D window surrounds, sills, lintels and mullions aligned to the painted facade grid | `src/world/reality/architecture.js`, `game/city.js` | 1,755 surrounds on PC High; tests recover every painted pane row; before/after frame shows the projection | verified |
| RE-02 | Planted window boxes, service doors, cornice brackets and chimneys | same | 146 boxes, 342 brackets, 22 chimneys, 1 door in the measured district | verified in measurement + screenshot |
| RE-03 | Planting layer: grass, shrubs, park trees | `src/world/reality/vegetation.js` | 226 grass / 120 shrubs / 12 trees, 4 instanced meshes, 38,728 tris on PC High | verified by tests and screenshots |
| RE-04 | Rain ripples on the carriageway tied to the session wetness | `src/world/reality/weather.js` | 182 active at wetness 0.7 (28 on mobile-low), instances on the road (y 0.05), zero and hidden when dry (test) | implemented; not readable at grazing camera angles |
| RE-05 | Quality profiles for PC High / Mobile Balanced / Mobile Low | `src/world/reality/profiles.js` | mobile-low caps at 26 windows/building; measured 494 surrounds vs 1,755 | verified |
| RE-06 | Licensed-geography tile streaming join + provenance gate | `src/world/reality/geo-tiles.js` | unlicensed collection throws; licensed fixture streams within 4 tiles on mobile-low | verified |
| RE-07 | Skyline rebuilt as stepped towers with crowns and spires | `game/city.js` | visible in `after-avenue-dusk.png` | verified visually, not measured |
| RE-08 | Full suite and runtime build | — | `node --test test/*.test.js` 2,143 tests, 2,140 pass, 0 fail, 3 skipped; `npm run build:runtime` exit 0 | verified |
| RE-09 | Matched before/after captures | `scripts/capture-reality.mjs` | 6 paired frames in `screenshots/reality-2027/`; day pair differs on 50,631 sampled pixels | verified |
| RE-10 | Hardware-independent cost measurement | `scripts/measure-reality.mjs` | PC High meshes 1,218→1,237, triangles 401,222→637,162; Mobile Low 391,842→453,826 | verified |
| RE-11 | Frame rate on hardware | — | software rasteriser sat at the 50 ms cap on both builds | **not verified** |
| RE-12 | Terrain, elevation and waterways | `src/world/geo/terrain.js`, `water.js` | real DEM terrain with 34.4 / 25.9 / 40.4 m of relief in the three live scenes; 33 streams + 4 ponds at 721 East, 52 streams on I-77 | **implemented for the real-geography scenes**; the fabric district still stands on its authored plane |
| RE-13 | Real licensed datasets for six places | `scripts/fetch-geo.mjs`, `public/geo/*.json` | OSM ODbL + Terrarium DEM; Chester 236 roads/123 buildings, Rock Hill 861/614, Fort Mill 409/480, Charlotte 2,651/1,186, 721 East 451/1,672, I-77 6,417/5,683 | verified (counts, licence gate test) |
| RE-14 | Provenance gate refuses unlicensed geography | `src/world/geo/dataset.js` | non-ODbL licence, missing source and missing terrain grid all throw | verified by test |
| RE-15 | Real street network with kerbs, sidewalks, markings and bridge decks | `src/world/geo/streets.js` | 170 roads / 14,860 m at Chester, 172 at 721 East; 3 draws | verified by test + live report |
| RE-16 | Real building footprints extruded to tagged heights | `src/world/geo/buildings.js` | 120 / 700 / 310 real buildings in the three scenes, 3 draws each, colliders per footprint | verified by test + live report |
| RE-17 | Residential realism kit (porch, gable, garage, driveway, fence, mailbox, trees) | `src/world/geo/residential.js` | 18 homes, 14 draws, 10,420 tris at Rock Hill r=500 | verified by 9 tests; **not yet placed in a scene** |
| RE-18 | Real interstate kit (44 bridge ways, ramps, gore, signs, fuel, rest area) | `src/world/geo/interstate.js` | 16 bridges, 42 ramps, 5 draws, 41,178 tris | verified by 7 tests; **not overlaid on the authored corridor** |
| RE-19 | Interior kits (kitchen, bedroom, bathroom, studio, living) | `src/world/geo/interiors.js` | 7,756 tris for a whole floor, 96 draws | verified by 10 tests; **not placed** (721 East has authored furniture) |
| RE-20 | Distance LOD, budgets, adaptive quality, GPU harness | `src/world/geo/lod.js`, `scripts/measure-gpu.mjs` | budget/cull/quality maths tested; harness reports renderer + frame times + memory | logic verified; **hardware run not verified** |
| RE-21 | Scene wiring of the real fabric | `game/chester.js`, `game/apartment-scene.js`, `game/corridor-scene.js` | live report: chester ok 7 draws/9,012 tris, 721-east ok 11/22,082, i77 ok 6/8,166 | verified in the running scene |
| RE-22 | Matched geography on/off captures | `scripts/capture-real-cities.mjs` | 7 pairs; aerial 52.5 %, rooftop 34.0 %, verge 33.2 %, street 12.9 % of sampled pixels changed | verified |

## Blocked

| ID | Unit | Why |
| --- | --- | --- |
| B-01 | Hosted DB verification run | no `DATABASE_URL` secret; only the repo owner can add it |
| B-02 | Career sync across devices via API | ruled out: no external API / paid hosting |
| B-03 | Genuine offline reload proof | the preview proxy ignores offline emulation; only cache contents can be proven here |

## Resume pointer — next batch (priority order)

1. **Cabin re-author for the class bodies** (`world/src/world/game/vehicle-bodies.js`).
   The four new shells build and are unit-tested, but the borrowed van/GT cabins
   still sit outside their own roofs and glass: the SUV and pickup headliners had
   to be moved by hand and the seats/dash still read as an open frame in the
   Vehicle Studio. Re-author seat, dash and liner positions per class, then wire
   `bodyId` in `vehicle-config.js` (one line per class) and re-run
   `test/vehicle-bodies-2027.test.js`.
2. **WU-0116** Frame-time measurement harness (no invented FPS numbers). Batch 16
   browser measurements stayed at the software-renderer floor of 27 fps, so no
   hardware performance claim is made.
3. **WU-0125 candidate** Give the motorcycle a bespoke rider lean/steering clip;
   the current rider uses the shared seat fit. Batch 17 added the lean channel
   itself (see below); the clip is still the shared seat fit.
4. **WU-0126 candidate** Run the full Chester → Charlotte drive on normal
   controls through the apartment door and into the recording corner as one
   uninterrupted acceptance run. Batch 16 verified the scenes and systems
   separately, not the whole drive.

## Phase 20 — human and motor reality (batch 17)

Branch `feat/world-human-motor-reality-2027`.

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| H-01 | Floating-foot fix at source: `buildLeg` lifts the ankle by the sole deficit instead of offsetting the root, so seat transforms stay put | `src/world/game/character-2026.js` | `test/character-fit.test.js`: `footContact` was `lowest -0.0110` for seeds 3/5/7/11 and is `0.0000` after | verified |
| H-02 | Character fit inspection API: `footContact`, `groundCharacter`, `inspectDeformation`, `inspectClearance` (signed nearest-surface clearance), `inspectCharacterFit` | `src/character/fit.js` (new) | same test file | verified (unit) |
| H-03 | "Inspect fit" action in the existing Rigging & skinning panel | `src/ui/modes.js` | build passes; panel action not clicked in a browser | implemented, not proven in a browser |
| M-01 | Motorcycle rider lean channel: `maxLean`/`leanRate`/`leanStopSpeed`, `lean` state, `stats().leanDegrees`, lean applied on the contact-line group so rider and wheels bank together; car spring-roll suppressed while leaning | `src/world/game/vehicle-motion.js`, `src/world/game/motorcycle.js`, `src/world/game/vehicle-config.js` | `test/motorcycle-lean.test.js` | verified (unit) |
| M-02 | Dealership and garage maths: 6-slot garage, price from tuning, 62% resale, purchase/sell as pure save functions | `src/world/dealership.js` (new), `src/world/phone.js`, `src/world/game/phone-ui.js` | `test/dealership.test.js`; the phone Dealership block was not driven in a browser | verified (unit) |
| M-03 | Four class shells (2-door fastback, long-bonnet muscle, SUV, pickup) with tread band, rim, brake disc, doors, tailgates — **authored and tested, deliberately not wired** | `src/world/game/vehicle-bodies.js` (new), `src/world/game/vehicle-factory.js`, tests | `test/vehicle-bodies-2027.test.js` (26/26 with the other three files); Vehicle Studio screenshots show the cabins still out of register | not shipped |

Screenshots: `world/screenshots/2027-batch/`. `01-showroom-classes.png`,
`03-sports-coupe.png` are the shipped state; `04`–`06` are the unwired shells
after the roof/glass/headliner fixes of this batch. Street captures are black
under SwiftShader — the world canvas never finishes loading there — so no
gameplay recording exists for this batch.

## Phase 21 — class cabins, phase 2 (worktree `phase2`, branch `feat/world-human-motor-reality-2027-p2`)

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| C-01 | Parametric class cabin: floor, footwell, firewall, seats with headrests, dash with binnacle and screens, centre console, wheel with grips, pedals with toe contacts, headliner with mirror/visors/domes, pillars, sill and door-card trim, boot or pickup bed, cabin light, live cluster | `world/src/world/game/class-cabin.js` (new) | `world/test/class-cabin.test.js`: 5 tests, cabin contract complete on both bodies | verified (unit) |
| C-02 | Coupe and muscle re-authored onto it; their roofs, screens, A-pillars, bonnets and door glass moved to the cabin volume so glass reaches the roofline and the dash stays behind the screen base | `world/src/world/game/vehicle-bodies.js` | same test file: liner under roof, seats clear the liner plane, dash behind screen, glass top within 0.1 m of roof, wheel ahead of seat and inboard of the screen | verified (unit) |
| C-03 | Cabin inspection page for interior captures (`cabin-preview.html`, `?body=coupe\|muscle&view=driver\|dash\|side`), not part of the game bundle | `world/cabin-preview.html`, `world/src/world/game/cabin-preview.js` | screenshots in `world/screenshots/2027-phase2/` | verified (real GPU) |
| C-04 | Real-GPU measurement: cabin scene at 1280×800 renders p50 6.1 ms / p95 6.1 ms, 48 draw calls, 9,374 triangles, 56 geometries, 5 textures on an RTX 4060 via ANGLE D3D11 | `world/src/world/game/cabin-preview.js` | frame-runner in that page; numbers above | verified |
| C-05 | Coupe and muscle remain **unwired**: a real-GPU showroom render still shows the coupe exterior breaking into separate plates (roof, bonnet and rear deck floating apart), so `bodyId` stays off and the collection keeps the verified van/GT shells | `world/src/world/game/vehicle-config.js`, `world/test/vehicle-bodies-2027.test.js` | `world/screenshots/2027-phase2/coupe-exterior.png` | not shipped |

Next in this phase: the class **exteriors**. The cabins fit now, and the harness
(unit invariants plus a GPU capture page) is in place; what is left on the four
bodies is the shell itself — continuous side panels between the wheels, a
roof joined to the beltline by real pillars, and glass flush with both. Re-author
those, re-run `class-cabin.test.js`, then wire `bodyId` one class at a time.

## Phase 22 — lofted vehicle shells (phase 3, Team A)

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| A-01 | Lofted hull builder: closed cross-section rings stitched along the body, material per region (paint / glass / dark), nose and tail caps, wheel arches cut per quad with extra stations at each axle, doors and bonnet/boot/bed as surfaces of the same rings so they are flush and hinged at their own edge | `world/src/world/game/vehicle-hull.js` (new) | `vehicle-bodies-2027.test.js` + `class-cabin.test.js`, 11/11; captures in `world/screenshots/2027-phase3-bodies/` | verified |
| A-02 | Four class bodies rebuilt on the loft (coupe, muscle, SUV, pickup), each with its own fitted cabin, arches, lamps (head, brake, reverse, indicators), rocker and 4 wheels with tread/rim/disc | `world/src/world/game/vehicle-bodies.js` | measured: coupe 1.91×1.16×4.57 m, muscle 2.04×1.40×5.15 m, SUV 2.39×2.32×4.12 m, pickup 2.45×2.08×5.13 m | verified |
| A-03 | Coupe (Vortex GT) and muscle (Ironcrest Rumble) activated in the collection | `world/src/world/game/vehicle-config.js` | live showroom capture, RTX 4060, no page errors | activated |
| A-04 | SUV and pickup remain on the van shell: their rear glazing currently covers the whole tail, so the back of the car reads as one window | — | `suv-rear.png`, `pickup-front.png` | blocked |
| A-05 | Real-GPU performance per body (RTX 4060, ANGLE D3D11, 1280×800): p50 6.1 ms / p95 6.2 ms for all four; 24.4k-28.7k triangles; 122-146 draw calls; 131-154 meshes | `world/src/world/game/body-preview.js` | frame runner + `renderer.info` | verified |

## Phase 23 — glass bands, evidence rules (phase 4, Team A)

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| A-06 | `glassTopRanges` on the loft: the rear window is a band of stations instead of every top quad in a glazed phase, so the SUV tail stops being one continuous window | `world/src/world/game/vehicle-hull.js`, `world/src/world/game/vehicle-bodies.js` | `vehicle-bodies-2027.test.js` + `class-cabin.test.js`, 11/11; `suv-rear.png` before/after in `world/screenshots/2027-phase4-bodies/` | verified (geometry) |
| A-07 | SUV and pickup **not** activated: the showroom capture's panel and stage disagreed about which vehicle was displayed, and the pickup cab still reads as a roof slab over one continuous side pane | `world/src/world/game/vehicle-config.js` | `showroom-suv-verified.png` (panel: Meridian Horizon, stage: pickup-shaped body) | blocked |
| A-08 | Acceptance rule applied: a vehicle is activated only when a capture shows the selected body and the selector agreeing, and the shell reads correctly at three angles | this ledger | coupe and muscle satisfy it (`#301`); SUV and pickup do not | policy |

## Phase 24 — live mechanical integration and showroom selection (Phase 5, Teams A+B)

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| B-09 | `session.js` drives the mechanical layer: per-wheel suspension from a road-height field, body pitch/roll/heave, rack-rate steering sync, indicator stalk (Z/X) and hazards (H) | `world/src/world/game/session.js`, `world/src/world/game/vehicle-motion.js`, `world/src/world/game/vehicle-road-profile.js` | live run in `scene-neighborhood`, Meridian Horizon: speed 8.18 → 16.42 m/s under throttle, spin 38.3 → 192.1 rad, per-corner suspension `[0.0018,0.0024,-0.0022,0.0009]` changing every frame, steer 0.5236 rad with cockpit wheel 0.72 rad, indicator `{side:1,on:true}`, hazards `{hazard:true}`; `showroom-selection.test.js` 9/9 | verified (runtime + visual) |
| B-10 | QA telemetry bug: `read()` never returned `speed`, so `vehicleMotion()` reported 0 m/s for a car doing 60 km/h while its wheels spun | `world/src/world/game/vehicle-motion.js`, `world/src/world/game/session.js` | before: `speed: 0` with `spin: 319`; after: `speed: 16.42` at `spin: 192` | verified |
| A-09 | Showroom selection bug: selecting a card scrolls the rail, which slides other cards under a resting cursor and fires `mouseenter` on them, so hover preview stole the selection and the panel, active card and 3D stage described different vehicles | `world/src/world/ui/vehicle-picker.js`, `world/src/world/ui/hover-freshness.js` (new) | before: programmatic select of `family-sedan` reported `motorcycle`; after: all nine cards `coherent:true`, and a five-step rapid burst settles on the last selected id (`family-sedan` for all three surfaces) | verified (live) |
| A-10 | `window.__SHOWROOM__` observation hook: `selectedId`, `stageId`, `panelId`, `coherent`, so the three surfaces can be compared from outside instead of by eye | `world/src/world/ui/vehicle-picker.js` | used by the Playwright probe that produced the coherence table above | verified |
| A-11 | SUV and pickup still not activated: with the selector fixed, the SUV stage shows open door panels, detached wheels and floating roof rails; the pickup cab is a roof slab over one continuous side pane | `world/src/world/game/vehicle-config.js` | `showroom-suv-selected.png` | blocked |
| B-11 | Cockpit pedals driven through the mechanical layer: `animateVanControls` is the only writer and routes `pedalTravel` → `applyPedals`, putting the authored rest angle back on top of the throw and letting the toe contacts ride the pads. The session presents the controls before sampling the grip/toe contacts and passes `motion:false`, so the road-driven spring step is not integrated twice | `world/src/world/game/meshes.js`, `world/src/world/game/vehicle-motion.js`, `world/src/world/game/session.js` | live run in `scene-neighborhood`, Meridian Horizon: idle pedals `-0.18 / -0.18` with contacts `-0.029 / -0.024`; throttle 9.81 m/s → accelerator `-0.68`, contact `-0.064`; brake at 5.97 m/s → brake `-0.96`, contact `-0.045`; released → `-0.18 / -0.18`, contacts back to `-0.029 / -0.024`; `vehicle-driver-controls-binding.test.js` 4/4 | verified (runtime) |
| B-12 | Engine, tyre and brake descriptors bound to WebAudio: `createAudio.vehicleAudio` drives the engine oscillators, a looping tyre band and a brake squeal oscillator from `vehicle-audio.js`; `stopEngine`/`stopVehicleAudio` fade and release them, and `__TGG_WORLD__.vehicleAudio()` reads the live node values | `world/src/world/game/audio.js`, `world/src/world/game/session.js`, `world/src/world/game/vehicle-audio.js` | live run in `scene-neighborhood` with `AudioContext` `running`: idle 25 Hz / 0.145 gain / 738 Hz cutoff; 9.81 m/s → 216.67 Hz / 0.39 gain / 4400 Hz cutoff and tyre 0.033; braking at 5.97 m/s → brake 0.118 gain at 3730 Hz and tyre 0.239; released at 3.12 m/s → engine 141.67 Hz, brake 0.0001; zero page errors | verified (runtime) |

Touch targets now have real numbers at five sizes (portrait 375×667, 360×640;
landscape 667×375, 640×360, 740×360), all measured with a genuine coarse pointer.

Update this file in the same commit as the work it records.

## Phase 25 — vehicle bodies Phase 6: SUV and pickup repair and activation

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| A-12 | SUV and pickup cab repaired: seam stations split the side into quads at the door seam and pillar edges, so a body-colour B-pillar is real geometry; the pickup door glass stops at the B-pillar (quarter light behind it) and the SUV door glass stops at the C-pillar; the greenhouse scales only the roof so door panels no longer close over the glass; the wheel arch is cut around the wheel centre; tyres sit inside the hull with liners, and the rocker is inset behind the wheel faces | `world/src/world/game/vehicle-hull.js` (`refineAtZ`, `rail` region, `pillarRanges`, `doorGlassRanges`), `world/src/world/game/vehicle-bodies.js`, `world/src/world/game/class-cabin.js` (headliner hangs from `roofFrontZ`/`roofBackZ`) | `suv-front|side|rear.png` and `pickup-front|side|rear.png` in `world/screenshots/2027-phase6-bodies/` (1280×800, RTX 4060 ANGLE D3D11); `vehicle-bodies-2027.test.js` + `class-cabin.test.js` 12/12, including a new test that no glazing vertex sits inside the pillar band and every tyre stays inside the paint | verified (visual + geometry) |
| A-13 | SUV and pickup re-enabled under rule A-08: `bodyId: "suv"` / `"pickup"` on the configs, and the showroom gate opened the real Vehicle Collection through `main.js` and selected each class in turn | `world/src/world/game/vehicle-config.js`, `world/gate.html` (new), `world/src/world/gate-hooks.js` (new), `world/src/world/main.js`, `world/scripts/check-showroom-phase6.mjs` (new) | COHERENCE PASS for suv, pickup, sports-coupe, muscle-car and family-sedan (selected = stage = panel, coherent true), zero page errors; `showroom-suv.png` and `showroom-pickup.png` show each card with its own body on the stage; full suite 2198 tests, 2195 pass, 0 fail, 3 skipped; `npm run build` green | verified (live) |
| A-14 | Pedal and audio wiring from #315 left intact: `meshes.js`, `audio.js`, `vehicle-motion.js` and `vehicle-audio.js` are not touched by this batch | none | `vehicle-driver-controls-binding.test.js` and the vehicle audio tests still pass in the full suite | verified (tests) |
