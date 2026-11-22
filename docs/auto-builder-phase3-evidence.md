# TGG Auto Builder — Phase 3 Evidence

**Date:** 2026-11-22

**Baseline:** Phase 2 commit `cdfe39b`

**Scope:** real 3D assets, generated product depth, queue/recovery isolation, Android device workflow and specialist responsibilities.

**Policy:** no deployment, publishing, pushing or external provider calls.

## Result at a glance

| Area | Result | Evidence |
|---|---|---|
| Real GLB import | **PASS** | `BoxAnimated.glb`: 2 meshes, 254 triangles, 2 materials, 1 animation (3.71 s) |
| Real glTF import with external `.bin` | **PASS** | `Box.gltf` + `Box0.bin`: 1 mesh, 12 triangles |
| Missing/unsupported asset validation | **PASS** | Missing `Box0.bin` rejected by name; `.fbx` rejected |
| Hierarchy, transforms, materials, lighting | **PASS** | Position `x=2.5`, rotation `y=45°`, scale `x=1.25`, roughness `0.2` edited in the Lab |
| Animation inspection/playback | **PASS** | Clip shown at 3.71 s; playback advanced the timeline to 1.00 s |
| GLB export and round trip | **PASS** | 12,200-byte glTF 2.0 GLB; 2 meshes, 6 nodes, 1 animation; re-imported successfully |
| glTF export | **PASS** | 3,179-byte glTF 2.0 JSON with embedded data-URI buffer |
| Scene placement in generated world | **PASS** | Edited GLB persisted and loaded by `preview.html`; scene state reports `asset: "Box.gltf"` |
| Reusable 3D components | **PASS** | Generated interior and landscape components are present in the world |
| Playable game | **PASS** | Real controls, lives, target objective, start/reset menu and persisted best score |
| Functional website | **PASS** | Working navigation, add-item flow and localStorage persistence |
| Installable PWA criteria | **PASS (criteria)** | Manifest, 192/512 icons, service worker and complete offline reload; Chrome CDP reports zero installability errors |
| Physical PWA install / Android | **BLOCKED** | No physical phone or OS install flow was available |
| Queue persistence | **PASS** | 4/17 preserved across execution-server restart, then completed to `bbc2fc3` |
| Failure recovery | **PASS** | Injected test failure blocked the queue and invalidated delivery; repair completed 17/17 at `1bceafa` |
| Project isolation | **PASS** | Website changed/rebuilt; PWA hash unchanged; storage keys and task histories separate |
| Root regression/build | **PASS** | `790/790` tests; production build exit 0 |
| VR/AR | **BLOCKED** | No compatible headset, controller or motion hardware |

## 1. Real 3D asset pipeline

Implemented in the generated immersive project:

- `asset-lab.html` and `src/asset-lab.js` — actual Three.js Asset Lab.
- `src/asset-store.js` — bundle, base64 and validation rules.
- `src/placed-asset.js` — real `GLTFLoader` path back into the generated world.
- Vendored `GLTFLoader`, `GLTFExporter`, `BufferGeometryUtils` and `TextureUtils` from the installed Three.js package; bare `three` imports are rewritten to the local module.
- Real Khronos sample assets under `assets/samples/` (`BoxAnimated.glb`, `Box.gltf`, `Box0.bin`).

### Imports

The Asset Lab supports file selection and drag/drop for:

- `.glb` with a valid `glTF` header and version 2.
- `.gltf` JSON 2.0.
- Accompanying `.bin` and texture files selected together.

A glTF that references an absent external resource is rejected before a broken scene is created. The browser test selected only `Box.gltf` and received:

> Missing external asset file: Box0.bin. Select the .bin and texture files together with the .gltf.

Selecting both files produced `LOADED · Box.gltf`, one mesh and 12 triangles. The GLB path produced `LOADED · BoxAnimated.glb`, two meshes, 254 triangles, two materials and one 3.71 s animation.

### Editing

The generated Lab exposes and exercises:

- Scene hierarchy with selectable Mesh/Group/Light rows.
- Position, rotation (degrees) and scale fields.
- Base colour, roughness, metalness and opacity.
- Texture map inspection (base colour, normal, roughness, metalness, emissive).
- Key, fill and ambient lighting intensity.
- Primitive creation, duplication and deletion.
- Animation clip selection, duration/tracks, play/pause and timeline scrubbing.

### Export and placement

A real `GLTFExporter` run produced:

- `4d-night-city-real-glb-75fecc-edited.glb` — 12,200 bytes, glTF binary version 2, JSON chunk 2,864 bytes, BIN chunk 9,308 bytes, 2 meshes, 6 nodes, 2 materials, 1 animation with 2 channels.
- `4d-night-city-real-glb-75fecc-edited.gltf` — 3,179 bytes, glTF 2.0 JSON, 1 mesh, 4 nodes and an embedded `data:application/octet-stream` buffer.

The exported GLB was re-imported into the Lab and reported the same 2 meshes / 254 triangles / 1 animation. “PLACE IN GENERATED WORLD” exports an edited GLB into project-local storage; `preview.html` then loads it through `GLTFLoader` and reports the placed asset in `getState()`.

Screenshots and the exported files are under `artifacts/phase3/` (`asset-lab-glb.png`, `asset-lab-gltf-edit.png`, `placed-asset-world.png`, `exported-asset.glb`, `exported-asset.gltf`).

**Known limitation:** placement uses browser localStorage, so very large GLBs can exceed the storage quota; the Lab reports that explicitly and asks for a separate exported asset. Remote glTF URLs are not fetched; local file bundles are used.

## 2. Advanced 3D/4D and generated products

The generated immersive world now includes reusable `src/components.js`:

- building / road components,
- walk-in interior with doorway, counter, screen and light,
- landscape/park with grass, path, trees and benches,
- reusable NPC and vehicle builders.

The generated world keeps walkable movement, collision, buildings, roads, NPCs, traffic, day/night lighting, weather, time-based events, signal interactions and spatial audio. The 4D acceptance project reported an imported asset, moved to a signal with ArrowLeft, changed it with `E` (1/3), and switched quality to mobile.

### Acceptance projects

| Product | Project | Result | Commit |
|---|---|---|---|
| Playable game | `neon-drift-playable-arcade-game-b6997d` | 5/5 tests, playable, persisted BEST score | `a74e53c` |
| Website | `northline-studio-responsive-produc-9a19cd` | 5/5 tests, navigation and add/persist flow | `28c1bfb` (manual isolation commit) |
| PWA | `pocket-ledger-installable-mobile-p-a203d5` | 5/5 tests, SW + offline reload + installability criteria | `1bceafa` |
| 4D + asset lab | `4d-night-city-real-glb-75fecc` | 11/11 tests, WebGL, asset placement and interaction | `10e19ec` |

The game was started, moved with real keyboard input, lost a life to a hazard, and displayed a persisted `BEST 123` after reload. The website navigation worked at desktop width, adding an item changed `4 → 5`, and the count/state persisted locally. The PWA added a record at 390×844 without horizontal overflow.

### PWA evidence

- `manifest.webmanifest` declares standalone display, scope, start URL and 192/512 PNG icons.
- `sw.js` caches the shell and same-origin GET responses.
- Browser test: service worker registered and controlled the page; cache contained preview, CSS, JS, manifest and both icons.
- Offline reload with network disabled still rendered the app and its input.
- Chrome DevTools `Page.getInstallabilityErrors` returned `[]`.
- One earlier browser console run logged a preview-host 403 for the manifest fetch; direct fetch and CDP installability succeeded. **An actual OS install prompt/install was not performed.**

## 3. Queue, recovery and isolation

### Queue persistence

Project `queue-persistence-acceptance-after-93831e`:

1. Four stages completed: 4/17, eight events.
2. Execution server restarted.
3. Reopened project: same progress, same four passed tasks, same events.
4. Continued through tests/build, recorded a browser check, and finished 17/17 at `bbc2fc3`, clean.

Phase 2’s cockpit close/reopen evidence remains applicable; this run additionally proves queue persistence across a process restart.

### Failure and Auto Fix

Project `pocket-ledger-installable-mobile-p-a203d5`:

- Injected `tests/app.test.mjs` failure produced a real test failure.
- Queue became **BLOCKED**; `repair`, `review`, `package`, `report` and `commit` were requeued/invalidated, not left stale.
- Auto Fix restored generated files, reran tests/build, and completed downstream work.
- Final: 17/17, clean commit `1bceafa`, **53 history events**.

### Project isolation

Website `northline-studio-responsive-produc-9a19cd` was edited and rebuilt; mobile PWA `pocket-ledger-installable-mobile-p-a203d5` was untouched:

| File | Before | After |
|---|---|---|
| Website `src/model.js` | `fb31e1c9…` | `56088b87…` |
| PWA `src/model.js` | `dbeca8da…` | `dbeca8da…` |

- Website Vite build exit 0.
- Website manual recovery commit `28c1bfb`, clean.
- Storage keys are project-specific (`tgg-project-<slug>`, `tgg-game-best:<slug>`, `tgg-asset-world:<slug>`).
- Each project has its own `builder.json`, queue history, package, report and git repository.

## 4. Specialist workforce

The 27-specialist count and definitions remain intact. Their declared responsibilities now cover the Phase 3 areas, with **planned assignments kept separate from execution evidence**:

| Responsibility | Declared owner(s) | Actual evidence |
|---|---|---|
| 3D asset engineering | Gameplay Engineer / Systems Architect | Asset Lab, GLTFLoader/Exporter, hierarchy and bundle tests |
| Environment design | Systems Architect / UI/UX Designer | `components.js`, interior and landscape in generated world |
| Character creation | Gameplay Engineer / Narrative Designer | Player, NPC and vehicle runtime components |
| Animation | Narrative Designer / QA | Real GLB animation inspection and playback |
| Physics | Gameplay Engineer | Collision and movement tests |
| Lighting and materials | Frontend Engineer | Editable material and light controls |
| Spatial audio | Frontend Engineer | Generated HRTF spatial audio path |
| Mobile optimization | Performance Engineer | Quality profiles, touch layout and cloud measurements |
| VR/AR compatibility | Performance Engineer | WebXR capability is only detected/planned; **no headset test** |
| Asset validation / QA | QA Engineer / Security Reviewer | Missing-resource rejection, format rejection and round-trip verification |

`SPATIAL_ROLES` now has 13 declared roles, including asset engineering, mobile optimization, VR/AR compatibility and asset QA. These are definitions and planned work ownership, not claims that 13 agents executed independently.

## 5. Android validation

Cloud browser emulation from Phase 2 remains: no horizontal overflow at 360×640, 412×915, 915×412, 800×1280 and 1280×900; 44 px segmented/auto controls, 48 px primary actions; WebGL fallback tested.

New Phase 3 checks:

- Asset Lab remained usable at a 440 px mobile viewport; the LAB link is present in both desktop HUD and touch controls.
- PWA at 390×844 had no horizontal overflow.
- 4D at a narrow viewport reported WebGL active, quality switching and real touch controls.

**Physical Android result: BLOCKED.** No physical phone, keyboard, memory profiler or OS install flow was available in this environment. The repeatable checklist is in [auto-builder-phase3-android-checklist.md](auto-builder-phase3-android-checklist.md). Cloud FPS/memory figures (for example 7 FPS at a narrow 4D viewport) are software-rendered cloud measurements, not phone benchmarks.

**VR/AR result: BLOCKED.** No compatible headset/controller/motion hardware was tested.

## 6. Final quality gate

- Root `npm test`: **790/790 passed**.
- Root `npm run build`: **exit 0**.
- Generated acceptance tests: asset 11/11, game 5/5, website 5/5, PWA 5/5, queue 5/5.
- All 13 Phase 2 project types remain complete at 17/17; their local commits and histories were not reset.
- Exports verified:
  - 4D asset package 512 kB, includes `asset-lab.html`, `assets/`, `src`, vendor addons, tests and `dist/`.
  - Website/PWA packages 14 kB, include `sw.js`, `manifest.webmanifest`, icons, tests and `dist/`.
- Browser checks: no application page errors; only a preview-host favicon/manifest fetch noise was observed. The manifest limitation is recorded above.
- No deployment, publishing, pushing or external provider calls.

## 7. Remaining blockers and limits

1. **Physical Android/PWA installation** — not performed; checklist supplied.
2. **VR/AR hardware** — not performed.
3. **Hardware performance/memory** — cloud software rendering only; no phone benchmark claim.
4. **Preview-host manifest request** — one browser run logged 403 despite direct 200 and zero CDP installability errors; a real host deployment may behave differently.
5. **Asset local-storage quota** — very large placed GLBs need static asset hosting instead.
6. **Remote asset URLs** — not fetched; local selected files only.
7. **All 13 Phase 2 templates** — preserved, but only the four acceptance products were regenerated after the Phase 3 template changes.

## Local commits and recovery points

- Phase 3 generated acceptance commits: `a74e53c`, `28c1bfb`, `1bceafa`, `10e19ec`, `bbc2fc3`.
- Phase 3 root/evidence commit: `7c4d2e6`; the review simplification is a local follow-up commit.
- Existing Phase 2 project commits remain in their individual workspaces.
