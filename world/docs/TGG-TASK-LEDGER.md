
## Phase 21 — the full player-facing interface (team 1)

Branch `feat/world-ui-complete-2027`, on top of `main`'s continuous story
(#274). Gameplay, controls and the save contract are untouched: every screen
here is presentation over the same session, the same save writer and the same
handlers.

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| UI-01 | World Map: three honestly different layers (Midtown from real `VENUES`/`DISTRICT_LANDMARKS` coordinates, the I-77 corridor from `ROUTE`/`travelOptions`, the Atlas from `LOCATIONS`), contextual rail, GPS and step-inside through the session | `src/world/ui/world-map.js` + `.css` (new) | screenshots; not yet keyboard-driven end to end | implemented, visually verified |
| UI-02 | Inventory & properties ledger: garage from the live garage, lease state from `apartmentSummary`, gear from `producerSummary`, masters from `releases`, business from `careerRoster`/`readRelationships` | `src/world/ui/inventory.js` + `.css` (new) | screenshots | implemented, visually verified |
| UI-03 | Career board: seven tracks with the real rank ladder, banked XP and gated ranks; switching goes through `switchCareer` | `src/world/ui/career-select.js` + `.css` (new) | screenshots | implemented, visually verified |
| UI-04 | Settings & accessibility: display profile, UI scale, look sensitivity, sound, subtitles, reduced motion, camera shake, traffic laws, large text, weather FX; each change persists through the ordinary save writer | `src/world/ui/settings-2027.js` + `.css` (new) | screenshots; keys cross-checked against `createCareerSave` | implemented, visually verified |
| UI-05 | Phone OS: a launcher home screen with grouped app tiles and a dock, app headers that return home, every existing app kept | `src/world/game/phone-ui.js`, `src/world/ui/phone-2027.css` | screenshots (desktop + 390px) | implemented, visually verified |
| UI-06 | Life & World rebuilt as a console surface; all seven sections, all actions preserved, CSS moved out of the JS string into `life-2027.css` | `src/world/ui/life-hub.js`, `src/world/ui/life-2027.css` | screenshots | implemented, visually verified |
| UI-07 | Cinematic dialogue: letterbox, speaker ident, beat counter, wide branch choices | `src/world/ui/dialogue-2027.css`, `hud.js` | screenshots | implemented, visually verified |
| UI-08 | Mission results as a full-screen card with a cleared stamp, run log and payout column | `src/world/ui/mission-2027.css`, `hud.js` | screenshots | implemented, visually verified |
| UI-09 | Cinematic title screen for loading, milestone stages from the real boot sequence, no invented percentage | `world.html`, `ui/loading-screen.js` | screenshots | implemented, visually verified |
| UI-10 | Scene title cards on entry (skipped under Reduced Motion) | `src/world/ui/scene-transition.js` + `.css` (new) | visible in gameplay flow | implemented |
| UI-11 | Menu and pause entry points for every new surface; pause now carries Continue story, World map, Career, Inventory, Vehicles, Properties and Settings | `src/world/main.js`, `src/world/ui/menu.js`, `hud.js` | screenshots | implemented, visually verified |

Regression found and fixed in this pass: the new dialogue and results overlays
were mounted at boot and out-ranked their own `hidden` attribute, so an empty
conversation covered the live HUD and swallowed the pause key. Both now carry
explicit `[hidden]` rules.

Checks run: `npm run build` passes; `node --test test/world-entry.test.js
test/world-continuous-play.test.js test/world-mission-start.test.js
test/world-first-key.test.js` → 26 passed, 0 failed; the full `npm test` run
was 2,229 passed / 1 failed, the failure being `tgg-server.test.js`
"concurrent deployments…" which timed out on a lock held by a leftover
`deploy locked-app` process (pid 13300), not on anything in this pass.

Not done: the settings panel's keyboard slider handling, the career switch and
the map's GPS were not each driven to their effect in a browser; the screens
were captured and inspected, and the handlers were read, not clicked.

## Phase 22 — Studio 808, the Atlas universes and the opening (team 1, batch 2)

Branch `feat/world-studio-atlas-cinematics-2027`, cut from `5c0cb838` (the
merged result of #284). Gameplay, the save writer and the continuous story are
untouched: every screen here is presentation over the same session and the same
handlers.

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| UI-12 | Studio 808 as a control room: 2027 obsidian/gold skin over the existing DAW — transport, two lanes, five-preset rack, five faders, release sheet. No handler changed. | `src/world/game/studio-2027.css` (new), import in `studio-console-ui.js` | `b2-studio-desktop.png`, `b2-studio-mobile.png`; 5 presets and 5 faders present, session title field live | implemented, visually verified |
| UI-13 | Game Universe selection: three doors (living world / Atlas of Echoes / Wild Kingdom 3D) before the realm shelf, twelve seal sockets filled from the save, realm plates tinted from each realm's own palette | `src/world/ui/mystic-2027.css` (new), `src/world/ui/mystic.js` | `b2-atlas-universes-*.png`, `b2-atlas-realms-*.png`; 3 universes, 17 realm plates, 17 seal sockets | implemented, visually verified |
| UI-14 | Opening cinematic: four beats built from the real profile (production card, name + career, origin → destination, Moving Day), skippable, once per profile, no save-schema change | `src/world/ui/opening.js`, `src/world/ui/opening-2027.css` (new), `main.js` | `b2-opening-*.png`; 4 beats, overlay removed after skip | implemented, visually verified |
| UI-15 | Studio 808 reachable from the pause overlay's WORLD actions | `game/hud.js`, `main.js` | `b2-pause-*.png` shows the action; the console opens from it in both captures | implemented, verified |

Defects found by the inspection and fixed here:

- Phone pause menu: two nested scrollers clipped the nav to one row and let the
  session card paint over it. One scrolling column now (`pause-2027.css`).
- Phone studio console: the sticky footer covered the rack. Footer back in flow.
- Opening: a transform-animated 130px line was promoted to its own composited
  layer and never painted under SwiftShader. The entrance animates opacity only.
- Atlas: the new stylesheet had lost `position: fixed` and the book rendered in
  page flow beneath the pause overlay.

Not done: the story hand-off behind Continue story was not reproduced in a
browser (it needs Moving Day complete and a set-up 2B, which a new life cannot
afford); the pause menu's controller/D-pad travel and the realm board's
keyboard play were not driven.

## Phase 23 — Cinematic Experience 2027 (team 1, shipped in #310)

Merged to `main` as `087f22ea` (squash of `2169db46`, which reconciled `b33c247c`
with main `b2c8c3ec` — #322, #317, #318, #323). The cinematic layer is now the
single engine from `#305`: `game/cinematics.js` + `game/cinematic-sequences.js`.
The branch-local player, stylesheet, gamepad navigator and photo stylesheet were
deleted, so the game, missions and studio tools share one timeline and playback
contract.

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| C-01 | One cinematic engine and sequence library; opening, chapter transitions, departure, interstate, Charlotte arrival, mission briefs, dorm/apartment beats | `game/cinematics.js`, `game/cinematic-sequences.js` | `cinematic-2027/01..05` | shipped, verified |
| C-02 | Photo mode captures the real gameplay frame (failure-tolerant camera raycast in the city) | `game/session.js`, `ui/photo-mode.js` | `2027-phase2/06-photo-captured.png` (768x432 capture) | shipped, verified |
| C-03 | Live settings, subtitles, reduced motion and camera shake wired to the save writer | `ui/settings-2027.js`, `game/hud.js` | `2027-phase2/11-settings.png` | shipped, verified |
| C-04 | GPS destination-id fixes and properties opening the right inventory tab | `ui/world-map.js`, `ui/inventory.js` | `2027-phase2/09..10` | shipped, verified |
| C-05 | Recursive pause-panel stacking fixed; pause overlay hidden under a panel while the world stays paused | `game/hud.js` | 63-step run, cinematic acceptance pause actions | shipped, verified |
| C-06 | Mobile ACT button no longer swallows pause; touch, phone and fullscreen at 390x844 | `game/mobile-controls*`, `ui/*-2027.css` | `cinematic-2027/07-awakening-mobile.png`, `screenshots/acceptance-42b1c6e1/` | shipped, verified |
| C-07 | Reproducible evidence recorder for stills and the walkthrough | `scripts/record-walkthrough-2027.mjs` | `2027-phase2/tgg-world-phase2-walkthrough.webm` (95 s) | shipped |

Verification on the merged build `42b1c6e1`/`2169db46` (identical runtime):

- `npm test` — 2,369 tests, 2,366 pass, 3 skipped, 0 fail (61.6 s).
- `npm run build` — pass (7.7 s).
- `scripts/acceptance-continuous.mjs` — **PASS 63 steps, 0 failures** (creation,
  career, opening, family home, bed, walking, leasing 2B, boxes, recording corner,
  studio self-test 5/5).
- `tools/tgg-browser/run.mjs --only mission,mobile` — **PASS 2/2 tasks, 5/5 steps**.
- `scripts/accept-cinematics-2027.mjs` — **21/21 checks pass** (ident, awakening,
  skip keeps scene and save, family goodbye, departure, mission brief, interstate,
  Charlotte arrival, photo capture, pause actions, mobile letterbox, D-pad/B).
- Exact-head CI on `2169db46`: all ten required checks pass.
- Pages run 48012031775 on `087f22ea` (build, publish, live smoke) succeeded;
  `https://tggm803sc.github.io/tggm/world/` serves the same `world-e242_oFr.js`
  chunk this build produced.

Limits: no physical Android device or controller (mobile was a 390x844 viewport and
the controller a synthesized Gamepad API), no hardware-GPU performance numbers, and
the other teams' PRs (#306, #298) were not merged into this release — the shared
engine here is the one from #305, so any later cinematic work must extend it rather
than add a second player.

## Phase 24 — #306 disposition and the merged-suite baseline (Team 1 / Team 10)

`#306` (`feat/world-interactive-batch3-2027`, head `41b13358`) was reconciled against
current `main` (`08a49339`) in a detached worktree, one conflict at a time, and the
merged tree was compared with `main`:

- Merging `origin/main` into `41b13358` produced **exactly one conflicting file**,
  `world/src/world/main.js`, in two hunks (the `./ui/cinematics.js` import and the
  `previewCinematic` / `openCinematicEditor` acceptance routes).
- Both hunks resolve in `main`'s favour. `main` routes the timeline editor and its
  previews through the one session player (`previewTimelineInWorld` →
  `session.playCinematic`); `#306`'s side called `playCinematic` from
  `ui/cinematics.js`, the duplicate DOM player `#335` deliberately removed.
  Keeping it would re-introduce the second player Phase 23 eliminated.
- After resolving, `git diff --cached origin/main` reports **0 changed files**.
  Every file `#306` adds is already on `main`, and every file it edits already
  carries its content: `#335` (`08a49339`) absorbed the whole branch, screenshot
  evidence included.

So `#306` is **superseded, not blocked**: nothing in it is missing from `main`, and
merging it would only duplicate the cinematic player. Its studio session book,
tuning presets, First Key path and keyboard Atlas are already live from `#335`.

### Measured baseline on `main` `08a49339` (this merge)

| Check | Command | Result |
| --- | --- | --- |
| Unit/integration suite | `world/npm test` | **2,377 tests — 2,374 pass, 0 fail, 3 skipped** (60.1 s) |
| Production build | `world/npm run build` | pass (7.8 s); main chunk 2,130 kB (692 kB gzip) |

The three skipped tests are all in `test/world-asset-texture-slots.test.js`
(`the delivered block resolves every texture slot its glTF declares`, `a corrupt
embedded image refuses the level as a texture failure, not a mount`, `a declaration
pointing at an image the file does not contain is malformed`). They skip because
`public/assets/world/tgg.textured-block/1.0.1/lod/pc/lod0.glb` is not present. This
is **not** a missing local unpack: `npm run world:unpack` cannot run either, because
its inputs (`artifacts/handoff/*.tggworld.json`) are not in the repository or in any
checkout on this machine. The tests self-skip by design (`SKIP_DELIVERED`) and the
rest of that file still runs. They remain skipped until the delivered world package
is committed or produced.

### Count reconciliation

| Source | Tests | Note |
| --- | --- | --- |
| Phase 23 ledger (`2169db46`) | 2,369 | branch built on `b2c8c3ec` |
| `main` `08a49339` (this run) | 2,377 | +8 from `#335`: `cinematic-timeline.test.js` |
| "2,285 / 6 new studio tests" (outside report) | 2,285 | not reproducible at any head tested here |

The external 2,285 figure does not match this repository: `main` and the reconciled
`#306` tree both run 2,377 tests with 0 failures. No test was added, removed or
skipped to reach any of these numbers.

## Phase 25 — drive verification after the Phase 6 body merge

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| A-15 | Drive gate corrected and passing for both classes: each class reloads into its own cleared store (the menu's Continue used to load the previous class's save), reverse is pressed only after the brake has returned to the authored rest angle, and the hull / glass / wheel / door-glass / delivery checks now measure the live meshes instead of returning nothing | `world/scripts/check-drive-phase6.mjs`, `world/src/world/game/session.js` (`debugVehicleObject().hull`, `debugInstruments()`, `debugStreamNow()`), `world/src/world/gate-hooks.js`, `world/src/world/main.js` | `artifacts/phase6/drive-gate.json`: **SUV 47/47 PASS, pickup 47/47 PASS**, zero page errors. SUV: hull 212 quads / 25 stations, 40 glazing triangles in the body's glass slot, 0 glass vertices in the B- and C-pillar bands, door glass stops at the C-pillar (z 0.18), tyres 0.946 m against 1.11 m of paint, 0 glazed rail triangles; top speed 3.19 m/s over 6.82 m, reverse −0.64 m/s with the cluster reading `R`; accelerator −0.68, brake −0.96, both back to −0.18; toe on accelerator 0.059 m, on brake 0.075 m; palms 0.059 / 0.042 m; authored skeleton, arm lengths unchanged (0.243/0.226 and 0.246/0.251 m); delivered probe object mounted in the renderer; engine 25.4 → 125.2 Hz, tyre 0.009. Pickup: 36 glazing triangles, toe 0.059 / 0.078 m, top 2.50 m/s, reverse −0.80 m/s. `artifacts/phase6/drive-run.log` | verified (live) |
| A-16 | SUV and pickup pedal contact repaired at the cause: the firewall and pedals were placed at the cabin's screen base (`screenZ + 0.1`), which is under the bonnet on the tall bodies, so the driver's toe was 10–13 cm short of the accelerator; the firewall now builds from the dash and the pads sit in a footwell 0.62 m ahead of the hip, clamped inside the body's inner flank so the left toe is not driven through the door card. No bone is scaled | `world/src/world/game/class-cabin.js` (`cabinFrontZ`, `firewallHeight`, pad x clamp) | drive gate toe 0.104 → 0.059 m (accelerator) and 0.127 → 0.075 m (SUV brake) / 0.078 m (pickup brake); `class-cabin.test.js` now covers the SUV and pickup cabins and asserts both pads sit ahead of the seat, behind the screen and on the driver's side | verified (live + tests) |
| A-17 | Full suite and build after the repair: 2402 tests, 2399 pass, 0 fail, 3 skipped; `npm run build` green in 18.6 s | none | `artifacts/phase6/suite.log`, `artifacts/phase6/build.log` | verified |

## Phase 25 — delivered assets placed, and the drive contract on every class

| ID | Unit | Files | Evidence | Status |
| --- | --- | --- | --- | --- |
| A-18 | The Builder's in-game delivery now **places** the object, not just stages it: a staged mount lives only while the Builder is open and is never restored, so a delivered asset used to vanish at the next scene. The delivery is now also a real placement in the layout (aimed in front of the player unless a gate pins a spot, saved, mounted through the distance stream, with the package hash in its provenance), and the Builder says which of the two happened | `world/src/world/game/session.js` (`stageDeliveredPackage`), `world/src/world/ui/world-builder.js` | gate detail `placed: true` with the placement mounted in the scene for both classes; `world-asset-placement.test.js` + `world-builder-world-package.test.js` 13/13 | verified (live + tests) |
| A-19 | The drive contract covers **every drivable class**: the SUV/pickup test became a loop over compact sedan, family sedan, sports coupe, muscle car, luxury sedan, electric sedan, SUV and pickup, each selected on its own and driven, braked and reversed | `world/test/world-vehicle-architecture.test.js` | 14/14, all eight classes forward, brake to rest, reverse with cluster `R` | verified (tests) |
| A-20 | SUV and pickup launch fixed at the cause of the failed pickup run: at 9.5 m/s² the pickup covered 0.6 m in the sample window because the first metres went into tyre slip. Launch raised to 11 (SUV) and 12 (pickup) m/s²; top speed, grip and braking unchanged | `world/src/world/game/vehicle-config.js` | drive gate: SUV 7.81 m / 3.04 m/s (was 6.82 / 3.19), pickup 8.96 m / 2.92 m/s (was failing at 0.6 m); SUV 47/47, pickup 47/47 | verified (live) |
| A-21 | Visual evidence for the drive: ten 1280×800 captures (seated, driving, stopped, kerb, exited per class) and the measured gate dumps committed beside the code | `world/screenshots/2027-phase6-drive/` | `suv-seated.png`, `pickup-driving.png` and the rest; `drive-gate.json` / `drive-suv.json` / `drive-pickup.json` carry every check | verified (visual) |
| A-22 | The delivered-asset placement is now measured headlessly, not only by the live drive gate. The decision moved out of `session.js` into `delivered-placement.js`, and a real session boots with a headless renderer, delivers a verified package through `debugDeliverWorldPackage`, and the test reads the saved layout back from storage and the mounts back from the scene. It also caught two real bugs: `deliverPackage` nests the digests under `delivery.ledger.assets[id].current` (so no placement ever carried a package hash), and `withPlacements` rebuilt entries without `provenance` | `world/src/world/game/delivered-placement.js`, `world/src/world/game/engine.js` (headless renderer), `world/src/world/game/session.js`, `world/src/world/game/asset-placement.js`, `world/scripts/lib/delivery-session.mjs` | `world-delivered-placement.test.js` 3/3: placed + saved with both digests + in scene, reload restores and mounts the same placement, a full layout is staged and writes nothing; suite 2419 (2416 pass, 0 fail), build green | verified (tests) |

Full suite after these changes: 2416 tests, 2413 pass, 0 fail, 3 skipped; `npm run build` green.
