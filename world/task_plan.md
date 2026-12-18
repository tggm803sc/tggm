# TGG World — task plan

Standing backlog for the browser world (`world.html` / `src/world`). Seeded from
`docs/engineering/TGG-GRAPHICS-STUDIO-RUNTIME-MATRIX-2026-11-29.md` §7 and its
defect register.

## How to continue without a prompt per step

1. Read this file first, then `docs/engineering/TGG-GRAPHICS-STUDIO-RUNTIME-MATRIX-2026-11-29.md`.
2. Take the top unchecked item in **Now**, finish it end to end (code, test, browser
   evidence, matrix row), then update **Progress** here and the matrix, and commit.
3. Do not stop after an audit, a plan or a single fix: after the commit, take the next
   unchecked item in the same session.
4. Pause only for: a destructive or external action (push, deploy, deleting data),
   a missing credential, or a decision only the owner can make. Everything else is
   covered by the item's "done when" line.
5. Never mark an item done without its evidence line filled in — a command and its
   exit status, a browse query result, or a capture path.

## Now

- [x] **Navigation graph — cover the district.** Done: one graph over pedestrian
      beats, venue frontages, kerbside pavement links, forecourts and traffic lanes;
      overlapping collinear pavement merged to one edge carrying every route name.
      Measured at `pc-high`: 356 nodes, 539 edges, 9,323.8 m, **1 component**,
      largest walkable 312, 0 isolated, 17/17 doors, 39 connectors; spawn approach
      to The Neon Room door 117.6 m; Studio 808 kerb to door 8.8 m.
- [x] **Navigation graph — venue walkers on it.** `graphLoopRoute()` + `venueWalkRoute()`;
      4/4 walkers at `pc-high` report `routeSource: 'graph'`, positions 0.000 m off
      their route polyline, distance advancing; authored frontage is the fallback.
- [x] **Navigation graph — pedestrian crowd on it.** `graphBeatRoute()` +
      `pedestrianWalkRoute()`; every beat's authored waypoints are snapped and each
      leg walked through `findPath`, with the authored loop as the fallback. Measured
      headlessly through `createTraffic()` over the real graph: 14 pedestrians / 10
      beats, all `routeSource: 'graph'`, bodies within 1.03 m of their polyline (the
      separation push), `navGraph: null` reports `'authored'`. Full-cycle check: 300 s
      at 60 Hz at hours 12, 16 and 21 covers every one of the 10 beats on a walking
      schedule — 0.00 s stalled while walking, 1.46–7.52 laps each, 0 backwards
      steps; the only still figures are inside authored `work`/`idle` windows.
      Also cut the collinear
      road guard: measured with and without it, the graph is identical (353 nodes /
      533 edges / 9,303.4 m, road 148), because the avenue lanes meet at T-junctions
      rather than lying over one another.
- [x] **Navigation graph — traffic on it.** `graphLaneRoute()` composes each lane
      from road-layer nodes (closing leg included) and `createTraffic()` builds its
      lanes from that, reporting `routeSource` per car and per lane; the authored
      lane is the fallback. Evidence: `npm run movement:check` (300 s at 60 Hz,
      hours 12/16/21) — 12/12 vehicles `'graph'`, 2.91–4.30 laps each, 0 s still
      without waiting, 0.00 m off lane; every lane within 0.5 m of its authored
      length; nav tests assert every lane step is a `road` edge. The first run found
      the load-in crew standing in the avenue's inner lane (anchor −4,−86, 0.6 m from
      the centre) with the avenue queued behind them all night; anchor moved to the
      kerb at (16, −85.8), and the check now refuses any anchor within 3.5 m of a
      lane centre.
- [x] **Movement diagnostic in CI habit.** `npm run movement:check` is the
      reusable 300 s headless check (crowd + traffic, stated tolerances in
      `scripts/movement-cycle-check.mjs`), and it now also runs on every
      `npm test`: the script exports `buildGraph`, `run`, `checkAnchors` and
      `checkFallback`, and `test/movement-check.test.js` drives them over 20 s and
      two 15 s spans at hours 12, 16 and 21. Done: `node --test
      test/movement-check.test.js` **4/4 pass** (1.94 s) with every walker, car and
      lane `'graph'`, no stall over tolerance, every walker lapping, anchors 3.5 m
      clear and the authored fallback moving; `npm run movement:check` still
      **PASS**, exit 0 after the refactor; `npm test` 1,473 passed, 0 failed.
- [ ] **Deploy Living City to its own GitHub Pages site.** Freebuff Sites allows
      **10 MiB for the worker modules plus every asset combined**, and this build
      is 65.5 MiB (Living City alone needs 39.7 MB of models, textures and HDR
      skies), so hosting moved to a dedicated Pages repository rather than
      compressing the game. **tggm803sc/tggm-living-city** exists (public), with
      Pages enabled at `build_type: workflow`, HTTPS enforced, target
      `https://tggm803sc.github.io/tggm-living-city/`.
      `.github/workflows/pages.yml` runs `npm ci`, the full suite and
      `npm run build`, proves the bundle (12 page entries, avatar over 10 MB,
      every HTML-referenced asset present, a 43 GLB / 31 JPG / 3 HDR census, no
      absolute `/assets/`, no source maps), uploads `dist`, deploys, then
      smoke-tests the live URL (title, `world.html`, avatar byte-for-byte,
      world chunk). Architecture and limits: `docs/deployment/GITHUB-PAGES.md`.
      **Blocked on the push:** this workspace holds no GitHub credentials
      (`git push --dry-run` → `No anonymous write access`, no `gh`, no token
      variable), so the branch has never reached the repository and Pages has
      nothing to serve yet. Needed: `git push` of this branch to `main` from a
      credentialed machine, then the workflow runs on its own.
      The unused Sites site `4f8b2c1e…` can be deleted in the Sites panel.
- [x] **Rooftop plant proxy LOD decision.** No proxy tier: measured, the layer is
      too cheap to be worth a second art set. `scripts/rooftop-lod-measure.mjs`
      builds each profile's layer from the real footprints and runs the city's own
      `mergeStaticProps` over it, so the numbers are post-merge draw calls, not
      unit counts. At `mobile-low`: 7 roofs / 14 units / 28 source meshes folding
      into **9 draw calls carrying 672 triangles** in 3 batches (75 triangles per
      call); `pc-low` 12 / 1,768, `medium` 16 / 4,704, `pc` 20 / 8,972, `ultra`
      20 / 11,252. A mobile proxy could remove at most those 9 calls and 672
      triangles — less than one storefront — so the decision is to keep the
      budgeted plan and add no tier. Guarded by `test/rooftop.test.js` (11/11):
      mobile must stay ≤ 12 calls / 1,200 triangles / 3 materials, the merge must
      still collapse more meshes than it leaves, and every smaller profile must
      cost strictly less than the one above it.
      Still open for a future profile: a browser capture of the layer, which the
      blocked preview cannot provide.
- [ ] **Population pressure scenario.** More candidate residents than the cap,
      certified in the browser, so mobile caps are observed rather than inferred.
      Done when: `debugPopulation()` at `mobile-low` reports residents at the cap
      with a non-zero `capped` count, captured in the browser.
- [x] **Performance budget object.** Done: `src/world/game/performance-budget.js`
      is a pure model holding five counters read from the systems that own them —
      draw calls and triangles from `renderer.info.render`, textures from
      `renderer.info.memory`, mixers from `districtCast.mixers` plus the player
      figure and the NPC figures, actors from the player, the authored cast, the
      traffic crowd and the NPC hosts. The scene's first measured window is the
      baseline; 1.25× drift on draw calls or triangles, or a frame rate under
      45 fps, makes the window `over`. The adaptive path reads that object: two
      consecutive over-budget windows step draw distance and resolution down one
      notch (floor 0.6), eight clean windows restore the profile ceiling. `debugState().budget` reports it and `debugRenderAudit()` now returns the same
      draw calls, triangles and textures. Evidence: `test/performance-budget.test.js`
      8/8, `test/world-budget.test.js` 3/3 (budget exposed on a booted session,
      render counters equal to the audit), suite **1,486 passed / 0 failed**,
      `npm run build` exit 0, `node scripts/verify-pages-bundle.mjs` PASS.
- [x] **Absolute per-profile ceilings.** Done: `BUDGET_CEILINGS` in
      `src/world/game/performance-budget.js` caps draw calls and triangles for all
      four shipped profiles (legacy ids share the shipped profile's ceiling),
      anchored on the measured frames rather than invented: `pc-high` 867 calls /
      516,897 triangles, `mobile` 718 / 250,682, leaving ~1.6× call and 3.5×
      triangle headroom so only a spawn leak or an unbudgeted layer trips it. A
      field is over when it drifted 1.25× above the scene baseline **or** crossed
      the ceiling, so a scene that is born heavy now reads `over` on its first
      window instead of `warming`; `budgetPressure()` names the harder limit.
      Evidence: `test/performance-budget.test.js` 12/12 (born-heavy first window,
      per-profile and alias resolution, explicit ceiling, at-limit allowed,
      baseline drift still trips).
- [x] **District variation.** Done: `src/world/data/district-config.js` plans a
      district from a preset — building mix (style → count over the authored
      bank), storefront density (landmarks keep the door their venue needs),
      furniture factors (stalls, trees, benches, planters, hydrants, bins,
      arcades, parklets), height scale and lighting character (practical budget,
      streetlight cadence, festoon spans, pool tint). `buildDistrict()` now
      consumes that plan for its facades, shopfronts, rooftops, buildings, kerb
      furniture, light pools and practical budget. The Midtown preset plans
      `DISTRICT_BUILDINGS` unchanged, so the shipped district did not move;
      `HARBORLINE_DISTRICT` is a second district from config alone: 9 footprints
      (3 glass / 3 warehouse / 2 deco / 1 bank), half the non-landmark
      storefronts lit, sparse kerb, cool lighting. Evidence:
      `test/district-config.test.js` 6/6 (two configs, one builder, different
      mixes; Midtown reproduces the authored bank; broken configs throw), suite
      **1,496 passed / 0 failed**, `npm run build` exit 0.
- [ ] **Proxy LOD appearance as pixels** (open, low). Capture a tier-1 pedestrian
      frame before changing proxy art.
      Done when: `artifacts/rooftops/cast-lod1.png` exists and is inspected.
- [ ] **Street-kit bay blade double-sided audit** (closed by `7d5d689`; keep the
      regression): `node --test test/sign-reading.test.js` must stay green and
      cover every sign producer that grows a rear face.

## Later

- Weather foundations: rain/snow particles reacting to the existing `weather` plan.
- Venue interiors on the shared graph (interior waypoints, not just doors).
- Asset library entries for the rooftop kit and the district props.

## Progress

| Date | Checkpoint | What landed |
| --- | --- | --- |
| 2026-11-29 | `9585fd8` | Rooftop plant planned per profile; billboards one-sided with metal backs. |
| 2026-11-29 | `0d5609f` | Every `midtown-art.board()` rear face reads correctly; sign-reading projection test; `debugSignBoxes`. |
| 2026-11-29 | `7d5d689` | `street-kit` `doubleSided` boards get a real rear face; Studio Row bay blade captured. |
| 2026-11-29 | `9065394` | `meshes.signBoard()` rear fixed (The Crown `QUEUE`); world swept for mirrored backs; dead `flipU` removed. |
| 2026-11-29 | `9b2b4bf` | Navigation graph module over pedestrian beats, traffic lanes and venue doors; district wiring; `debugNavGraph()`; 7 tests. |
| 2026-11-29 | `905f387` | Venue frontage routes added to the graph; every door connected (17/17); `crossing` layer and dead helpers removed; 8 tests. |
| 2026-11-29 | `b9953f3` | Kerbside `PAVEMENT_LINKS` joined the pavements (17 walkable components → 2); projection maths collapsed into `projectOnEdge`/`landingOn`; 10 tests. |
| 2026-11-29 | `b9d834a` | Collinear pavement merged (236 m shared, length no longer double-counted); Studio 808 forecourt link (1 walkable component); 12 tests. |
| 2026-11-29 | `db09929` | Venue walkers routed through `findPath` with frontage fallback (4/4 on graph); forecourt moved to the near kerb so it no longer crosses Studio Row (road edges 150 → 148); 15 tests. |
| 2026-11-30 | `399aab8` | Pedestrian crowd routed through `graphBeatRoute()` with the authored loop as fallback (14/14 on graph, `'authored'` without a graph); collinear road guard cut after measuring the graph identical with and without it; 17 tests. |
| 2026-11-30 | `42ced5d` | Full pedestrian cycle certified over three 300 s runs (10/10 beats, 0.00 s Walk-state stalls, 1.46–7.52 laps, monotonic distance); dead fallback object and split route identity removed. |
| 2026-11-30 | `b24e8fc` | Rooftop plant proxy LOD measured, no tier added: mobile-low 9 draw calls / 672 triangles after the district merge (pc 20 / 8,972); `scripts/rooftop-lod-measure.mjs` and 2 rooftop tests. |
| 2026-11-30 | `acce2d2` | `movement:check` imported by the suite: the script is importable and `test/movement-check.test.js` asserts the same tolerances on 20 s / 15 s headless runs across hours 12, 16 and 21 (4 tests); 1,473 tests, diagnostic PASS, build exit 0. |
| 2026-11-30 | `c28004f` | The Pages proof and the live smoke test moved into `scripts/verify-pages-bundle.mjs` and `scripts/smoke-pages.mjs` so both run locally; the workflow dropped to two jobs with serialized deployments, and the avatar is now checked against its pin by size and SHA-256 rather than a "larger than 10 MB" guess. |
| 2026-11-30 | `17e8b25` | Performance budget measured from real counters (draw calls, triangles, textures, mixers, actors) and read by the adaptive path; `debugState().budget`; `debugRenderAudit()` returns the same counters; 11 new tests, 1,486 total. |
| 2026-11-30 | `800343f` | Absolute per-profile draw-call and triangle ceilings on the budget (born-heavy scenes read over on the first window); district variation as a preset (`district-config.js`) consumed by `buildDistrict()`; Midtown plans unchanged, Harborline from config alone; 1,496 tests, build exit 0. |
| 2026-11-30 | `a6f37f2` | Traffic routed on the graph's road layer (`graphLaneRoute`, `DRIVABLE_LAYERS`, per-car/per-lane source, authored-lane fallback, 19 nav tests); `movement:check` kept as the reusable 300 s diagnostic with stated tolerances; load-in anchor moved out of the avenue's lane after the check caught the nightly queue; 1,469 tests, build exit 0. |
| 2026-12-01 | `feat/tgg-world-freight-run` | Chapter 6 freight run rebuilt inside `scene-airport`: it starts at the cargo-van curb, holds-E loads crate 808 at the cargo shed, docks at Dock four of the expanded Meridian air-cargo hall (sign, canopy, staging, parked freighter) and returns the van to the curb. The earlier district-staged beats and the unused Maya gate (`canStartMayaStory`, `world.freight`) were deleted rather than left as dead code; completion rides the existing save (`progress.missionsCompleted`). 9 tests; 1,563 tests, 0 fail; `npm run build` exit 0; cloud-browser run at 390 px and 1440 px played all four legs to the $900 / +10 rep / +320 XP panel and it survived a reload. |
| 2026-12-01 | `feat/tgg-world-freight-run` | Chapter 7, The Room: Maya's storyline opens on the saved freight completion (`requires.missions: [m6-01-airport-freight]`), so a forged flag opens nothing and a new career cannot reach it. The invitation plays in Studio 808 on the room's existing objectives (walk in, talk to Maya, build the loop, play it for her, save the take), with the artist/producer agreement stored as a story flag and quoted back on the completion card. Menu, phone and mission list derive locked/available state from the same `missionAvailable` call — no new UI flag. 9 tests; 1,572 tests, 0 fail; `npm run build` exit 0. |
