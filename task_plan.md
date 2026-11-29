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

- [ ] **Navigation graph — finish the pavement network.** Graph module, district
      wiring and QA query are in (`src/world/game/nav-graph.js`,
      `debugNavGraph()`). It currently measures the real city: 120 nodes, 156
      edges, 4,553 m, 7 components (road network 77 nodes), 7 walkable components,
      largest walkable component 33 nodes, 10 isolated nodes.
      **Gap:** only 7 of 17 venue doors have pavement within 6 m; the other 10
      (`harborline`, `west-depot`, `voss-office`, `meridian-festival`,
      `nadine-salon`, `studio-808`, `meridian-hall`, `meridian-block`,
      `crown-records`, `pier-12`) have no pedestrian beat on their frontage, and
      the pedestrian beats are separate islands that never join.
      Next: add pavement links (data, not graph hacks) along the avenue and the
      cross streets so the beats join and every door lands within 2 m of a
      pavement; re-run `node --test test/nav-graph.test.js` and `debugNavGraph()`
      in the browser, and expect `walkableComponents` to fall and
      `venuesUnconnected` to empty.
      Done when: `venuesUnconnected` is `[]` in the browser and on mobile, and
      `node --test test/nav-graph.test.js` passes with the new numbers.
- [ ] **Rooftop plant proxy LOD decision.** The mobile roof layer is now visible
      (7 roofs / 14 units). Decide whether plant needs its own proxy LOD, and if
      yes add it to `rooftop-kit.js` with a budget row per profile.
      Done when: either a measured reason not to (draw calls / triangles of the
      layer at `mobile-low`) or a proxy tier with a browser capture.
- [ ] **Population pressure scenario.** More candidate residents than the cap,
      certified in the browser, so mobile caps are observed rather than inferred.
      Done when: `debugPopulation()` at `mobile-low` reports residents at the cap
      with a non-zero `capped` count, captured in the browser.
- [ ] **Performance budget object.** One measured budget (draw calls, triangles,
      textures, mixers, actors) consumed by the adaptive-quality path, every field
      from a real counter.
      Done when: `debugState()` exposes the budget object and the adaptive path
      reads it; the numbers match `debugRenderAudit()`.
- [ ] **District variation.** Reusable district configuration for building mix,
      storefront density, furniture and lighting character, so a second district
      is a configuration rather than a copied block.
      Done when: a second district builds from config alone and a test asserts two
      configurations produce different building mixes from the same builder.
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
