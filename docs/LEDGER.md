# Implementation ledger

## Batch B65 — 2026-11-21 — Creator-to-game export completion (animation + VFX)

**State:** release candidate; both remaining creator-to-game export gaps closed and
re-verified in a browser against the exported artifact itself.

### Gaps closed

- **Authored animation was dropped without a warning.** `buildGameGLB()` now tags
  the authored avatar, traces the active clip (`activeCharacterClip`) through
  `gameAnimationExport()` into `buildObjectGLB({ animations })`, and the exported
  runtime starts an `AnimationMixer` on the bound avatar using the clip's
  duration and loop flag from the manifest.
- **Particle VFX were excluded from GLB.** `collectGameParticles()` serialises
  every `userData.vfx` Points system — exact position/seed/scale attributes,
  preset parameters, extras and world transform — and the exported runtime
  rebuilds it with the studio shader. `buildObjectGLB({ runtimePoints })` no
  longer reports these systems as dropped points.
- **Unsupported content is named.** Non-exportable expression channels
  (`browRaise`), missing bones, unsupported track paths and root motion each
  produce a warning naming the clip and track. Sprite-sheet particles warn and
  fall back to the soft sprite instead of vanishing.

### Files created

- `src/game/animation-export.js`
- `src/game/particle-export.js`
- `test/game-export-animation-vfx.test.js`

### Files modified

- `src/game/exporter.js` — animation/particle wiring, runtime mixer and particle
  update, manifest sections, debug-gated `?tggDebug` handle.
- `src/assets/io.js` — `runtimePoints` option and runtime particle report.
- `src/assets/glb-report.js` — `runtime-particles` fallback type.
- `src/game/export-manifest.js` — `animation` and `vfx` manifest sections.
- `src/vfx/particles.js` — exported the studio shader sources for the runtime.
- `docs/LEDGER.md`, `docs/CHECKPOINTS.md`, `docs/PROGRAM-250.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused export tests | **19/19 passed** (4 new: GE-01…GE-04) |
| Full `npm test` | **508/508 passed**, exit 0 |
| `npm run build` | exit 0, `dist/assets/index-DR9plKdp.js` **1,735,107 bytes / 545.81 kB gzip**, SHA-256 `75c41298ecfb13ac5536fceaa4ca4d6a8fe1d0b50364f19549fa842b8919f853`; `dist/index.html` SHA-256 `cd862d27c10d2c96f752ee8e15a5ba8ebabd0d7097d9e03dc1fc585e4ca9ce88` |
| Live workflow | `Creator 1.0 QA`: Aria + obsidian stage/neon ground + neon ring, Wave clip active, 4 cinematic shots, Embers VFX, core pickup, spawn `[0,0.35,2.2]` |
| Save/reopen + refresh | after a real browser refresh: 1 character (Aria), 1 clip (Wave active), 4 shots, core pickup, Embers FX, spawn intact |
| Cross-project reuse | `Obsidian Stage Kit` saved from `Creator 1.0 QA` and inserted into `Reuse QA` at `[0.6,0.17,0]`, material `#0b0d12`, provenance `Creator 1.0 QA` |
| Export manifest | animation `Wave` 2.4 s / 7 tracks / loop; vfx 1 system / 420 points / embers |
| Exported artifact | `artifacts/tgg-creator-workflow.html`, 1,305,718 bytes, SHA-256 `b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054`; exported from production bundle `dist/assets/index-DR9plKdp.js` |
| Production-bundle export | Game panel → **Export offline HTML**; dialog showed exactly 1 warning (“Wave” … `browRaise`) and no particle warning; manifest `animation.warnings: 1` / `vfx.warnings: 0` |
| Regenerated gameplay | score 0 → **750**, **1/1**, win card; `mixer=true`; ForearmR/UpperArmR/Head quaternions changed and kept changing; **420** particles drawn; avatar stayed at `y=0.35` |
| Exported gameplay | score **750**, **1/1** collected, win card shown; `mixer=true`; ForearmR, UpperArmR and Head quaternions changed across samples and kept changing; `renderer.info.render.points = 420`; Embers `uTime` advanced each frame; avatar stayed on the stage at `y=0.35` |
| Export warnings | `“Wave” animates the “browRaise” expression, which has no exported blendshape; that track is not in the game.` |
| Preserved 1.0 build | `artifacts/tgg-1.0-build/` — JS SHA-256 `bcfe9abcae47fa0ff3537d463306bbec305728308e434991de54707fc3aebeea` — unchanged |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` — SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| RC freeze | New `checkpoints/tgg-1.0-rc-2026-11-21.html` — 1,305,718 bytes, SHA-256 `b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054` — copy of the production-bundle acceptance artifact; the 2026-11-20 checkpoint and the preserved 1.0 build are untouched |
| Offline runtime | `public/game-runtime.js` — SHA-256 `72fc8d93dc507f30145dc208db6a402d135f4dcc07631f5719e9496035f0a7f6` — unchanged |

### Post-review simplification

Same batch, after reviewing the export diff: `buildGameGLB()` is now the only
place the avatar is tagged, so `exportGameHTML()` no longer wraps it in a second
tag/restore cycle; the embedded runtime carries only `ANIMATION_LOOP` instead of
the whole animation summary; and animation warnings are no longer counted as
VFX warnings in the manifest. Focused export tests **19/19**, full suite
**508/508**, build `dist/assets/index-DR9plKdp.js` **1,735,107 bytes / 545.81 kB
gzip**, SHA-256
`75c41298ecfb13ac5536fceaa4ca4d6a8fe1d0b50364f19549fa842b8919f853`.
The acceptance artifact was then regenerated from the production bundle
`dist/assets/index-DR9plKdp.js` with the refactored exporter and re-verified in
the browser (score 750, animation moving, 420 particles drawn, warning
separation intact), so `artifacts/tgg-creator-workflow.html` matches the shipped
code.

### Remaining limitations

- `browRaise` has no exported blendshape; the track is reported by name.
- Root-motion channels are not exported because the standalone controller owns
  the player transform; reported by name when present.
- Sprite-sheet particle textures are not carried by the export; particles fall
  back to the soft round sprite with a named warning.
- Physical-camera mocap retry still requires hardware.

No commit, push, publish, deployment or release was performed.

## Batch B64 — 2026-11-21 — Creator-to-game acceptance run

**State:** release candidate; workflow verified after two persistence fixes.

### Defects found and repaired

- **Collectible type lost on save/load.** Project serialization saved
  `gameTag` but not `userData.collectibleType`, so a core pickup came back as a
  generic signal and exported at 600 instead of 750 points. Added
  `meta.collectibleType` to project save/restore and a regression test.
- **File-open result was not autosaved.** `importProjectJSON()` applied a
  project without scheduling autosave, so a refresh restored the previous
  project. File open now schedules autosave; browser reload preserved the
  loaded scene.

### End-to-end creator run

- New project `Creator 1.0 QA`, character **Aria**, obsidian stage and neon
  pillar; materials applied (`0b0d12`, emissive `2.4`).
- Stage kit saved to the library and reused in a second project; asset kept
  provenance `Creator 1.0 QA` and reinserted as a mesh with the same material.
- Wave clip: 2.4 s, 5 tracks; Embers VFX: 420 points; hero-reveal film: 4 shots
  with fade/cut/cut/fade and one captured shot version.
- Core pickup `Creator Signal Core`; project save is 46,384 bytes.
- Project reload: 1 character, 1 clip (`Wave`), 4 shots, 1 asset reference,
  1 VFX system, 1 core pickup, 6 root objects.
- Browser refresh: same counts and `collectibleType: core` preserved.
- Offline export: `artifacts/tgg-creator-workflow.html`, 1,206,891 bytes;
  played with keyboard, collected **1/1**, scored **750**, win card shown,
  WebGL 2 canvas ready, no error dialog.
- Checkpoint save/restore also verified in the exported game: collect → restore
  returned score to 0, picked 0, win hidden.

### Known workflow limitations

- Particle systems are not exported to GLB. Export warns that `Embers FX` is a
  Points object and omits its point geometry, so VFX is authored in studio but
  absent from the standalone game.
- Authored clip animation is not attached to the game export. `Wave` is valid
  and moves bones/expression in studio, but `buildObjectGLB({ objects })` is
  called without animations and the standalone runtime creates no
  `AnimationMixer`, so the exported Aria is static. No warning is shown for
  this omission.

### Verification

| Check | Result |
| --- | --- |
| Focused wave 55 | **8/8 passed** (includes collectible round-trip) |
| Full `npm test` | **504/504 passed**, exit 0 |
| `npm run build` | exit 0, `dist/assets/index-OZ4oVF54.js` **1,726,538 bytes / 543.149 kB gzip**, SHA-256 `26e648ad59bc6a4aa8f305ed2595197fe377f9cd37b52e0d2aabbfe30855ad28`; `dist/index.html` SHA-256 `7aef69037499e043a13512165569d3df7f31ef1c20a30470051c5a0c14847c69` |
| Creator workflow | character + world + materials + reuse + animation + cinematic + pickup + export + play |
| Save/load | project file and autosave reload both preserve typed pickup; exported game scores 750 |
| Cross-project reuse | `Obsidian Stage Kit` inserted into a second project with material `0b0d12` |
| Preserved 1.0 build | `artifacts/tgg-1.0-build/` — JS SHA-256 `bcfe9abcae47fa0ff3537d463306bbec305728308e434991de54707fc3aebeea` |

## Batch B63 — 2026-11-21 — Wave 62 (final 30-task completion sprint)

**State:** RELEASE CANDIDATE (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-37/W1-50** — asset usage references and the 8-check core milestone
  audit.
- **W3-15/16/17/19** — IK poles, bone rename, retarget profiles and mocap
  retry policy with studio controls.
- **W3-22/23/39/41/42/43/44** — particle collision/sprite sheets, DOF,
  render layers, alpha pass, colour grading and 3D LUT import.
- **W3-45/46/47/48/50** — storyboard shot versioning, transition preview,
  film scrub, export manifest and cinematic templates.
- **W4-46/47/48/50** — FreeBuff capability handshake, asset picker, save/open
  and the integration release audit.
- **W5-15/30/31/41/47/48/49/50** — typed collectibles, offline standalone
  runtime, pinned CDN fallback, moving platforms, analytics consent, release
  candidate, desktop/mobile validation and the final readiness report.

### Files created

- `src/assets/usage.js`, `src/core/milestone-audit.js`,
  `src/character/retarget.js`, `src/character/ik-controls.js`,
  `src/anim/mocap-retry.js`.
- `src/vfx/lut.js`, `src/vfx/render-layers.js`,
  `src/core/post-fx-settings.js`.
- `src/film/timeline.js`, `src/film/transitions.js`, `src/film/manifest.js`,
  `src/film/templates.js`, `src/film/storyboard.js`, `src/film/director.js`.
- `src/integrations/freebuff-contract.js`, `src/integrations/release-audit.js`,
  `src/integrations/analytics.js`.
- `src/game/collectible-types.js`, `src/game/moving-platforms.js`,
  `src/game/cdn.js`, `src/release/readiness.js`.
- `scripts/build-game-runtime.mjs`, `public/game-runtime.js`.
- `test/program-wave67.test.js` (6), `test/program-wave68.test.js` (5),
  `test/program-wave69.test.js` (5), `test/program-wave70.test.js` (9).

### Files modified

- `src/core/project.js` (asset refs), `src/assets/library.js` (usage writes),
  `src/ui/modes.js` (rig, post FX, film, game type/moving platform/offline
  controls), `src/ui/settings.js` (analytics consent).
- `src/core/scene.js` (`BokehPass`, grade `ShaderPass`, LUT upload, alpha),
  `src/core/state.js`, `src/vfx/particles.js`.
- `src/game/runtime.js` (typed scores and moving-platform tick),
  `src/game/exporter.js` (typed pickups/colors, CDN fallback, offline runtime),
  `src/game/export-manifest.js`, `src/game/cdn.js`.
- `src/film/director.js` — browser test caught `scrubFilm` calling an
  unimported `previewShotCamera`; the import was added and scrub re-verified.
- `package.json` — `build:runtime` and `prebuild`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`,
  `docs/INTEGRATION.md`, `docs/LEDGER.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused wave tests | **25/25 passed** across waves 67–70 |
| Full `npm test` | **503/503 passed**, exit 0 |
| `npm run build` | exit 0, `dist/assets/index-CFWk4kih.js` **1,726,404 bytes / 543.14 kB gzip**, SHA-256 `bcfe9abcae47fa0ff3537d463306bbec305728308e434991de54707fc3aebeea`; `dist/index.html` SHA-256 `54decc6e7b788297fa44b56145b4e6c7dd0f7830c237f2cc06ffd3051527da50` |
| Offline runtime asset | `public/game-runtime.js` 692 KB, SHA-256 `72fc8d93dc507f30145dc208db6a402d135f4dcc07631f5719e9496035f0a7f6` |
| Core audit (browser) | ready **8/8** — project format/round-trip, asset exchange, 15 timeline tracks, 27 materials, 19 bones, 3 shots, budget gate |
| Integration audit (browser) | ready **9/9** — 12 services/adapters, bridge schema, capability handshake, health, picker, save/open, sync queue |
| VFX browser | composer passes `RenderPass, UnrealBloom, BokehPass, ShaderPass, Afterimage, Output`; DOF `focus 3.4`; grade `saturation 1.2 / contrast 1.1`; 2³ LUT applied and cleared |
| Film browser | shot version captured/restored; scrub 5.2 s resolved `Medium — Wave` with a `cut` transition |
| Rig browser | `Set pole` → `Left arm pole set`; `Apply profile` → `TGG Humanoid: names already match` |
| Game browser | core collectible scored **750** (250 + 500); moving platform `x=-1.95 → -2.33` in live Play |
| Offline export browser | 1,470,779-byte file loaded with unpkg/jsdelivr blocked: no blocked requests made, canvas ready, timer `0:04.6`, no page errors |
| Mobile browser | 390×844 standalone game: canvas, `#joy`, `#jump`, timer `0:05.0`, no error dialog, `scrollWidth=390`; desktop 1440×900 no overflow |
| CDN fallback browser | Primary `esm.sh` blocked; jsdelivr loaded Three + GLTFLoader, canvas ready, timer `0:01.3`, no page errors |
| Mobile touch browser | Touch-enabled 390×844: `(pointer: coarse)`, joystick `display:block`; drag changed position `0.00,0.14,0.00` → `1.53,0.14,1.23` (**1.96 m**), knob reset on release |
| Exported collectible browser | Offline export with a core pickup at spawn: `1 / 1 found`, score **750**, win card visible, canvas ready, no error dialog |
| Release readiness | `release-ready`; only external limitation: physical-camera mocap retry |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Remaining

- Physical-camera mocap retry requires camera hardware.
- Mobile validation uses a touch-enabled browser context, not a physical device.
- CDN failover and offline loading are browser-verified; the CDN test blocked
  the primary esm.sh origin and observed the jsdelivr fallback.
- No commit, push, publish or deploy was performed.

## Batch B62 — 2026-11-21 — Wave 61 (track-key review and camera shake)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review

- VFX, shader and camera key insertion/replacement/removal now share
  `src/anim/track-key.js`. The three wrappers only supply path, validation and
  labels, removing three copies of the 0.02 s key-replacement rules.
- `createShaderTrack` had no callers after consolidation and was removed.
- `keyVfxTrack`, `keyCameraTrack` and `keyShaderTrack` now share
  `finishTrackKey` for duration growth, re-apply, commit and event emission.

### Task completed

- **W3-38** — deterministic handheld camera shake. Offsets derive from clip time
  and a seed, are captured from the clean sampled pose, and never accumulate on
  repeated seeks. A `Shake` button in the `CAMERA` control toggles the effect.

### Files created

- `src/anim/track-key.js`, `src/anim/camera-shake.js`,
  `test/program-wave66.test.js`.

### Files modified

- `src/anim/vfx-track.js`, `src/anim/shader-track.js`,
  `src/anim/camera-track.js`, `src/anim/timeline.js`, `src/ui/panels.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused track-key tests | **20/20 passed** across VFX, shader, camera and timeline waves |
| Focused camera-shake tests | **2/2 passed** |
| Full `node --test` | **478/478 passed** |
| `npm run build` | exit 0, `dist/assets/index-CSVCsV7g.js` **1,681.99 kB / 530.34 kB gzip** (1,683,861 bytes), SHA-256 `6d4b24e9a0af8aae770729d5bbd5c214e00faa1210209eb229a404ece17e89ff`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — shake on | `CAMERA` control exposed `Shake`; clicking it set `cameraShake.enabled`, moved the camera from `[3.4,2.4,4.6]` to `[3.570,2.282,4.425]`, changed the label to `Shake off` and toasted `Camera shake on · 35%` |
| Browser — shake off | `Shake off` restored the base pose `[3.4,2.4,4.6]`, cleared `enabled` and toasted `Camera shake off · 35%` |
| Browser cleanup | `cameraShake` removed from the clip, playhead reset and a cleanup commit recorded |
| Task-plan structure | 250 rows, **220 done / 0 partial / 30 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B61 — 2026-11-21 — Wave 60 (shader key control and camera tracks)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W3-29 follow-up** — the timeline renders a `SHADER` control when a graph
  mesh is selected. Opacity/time values create or remove `shader:` tracks from
  the UI through `keyShaderTrack`.
- **W3-37** — camera position/target tracks use the normal sampler, and a
  `CAMERA` key control writes either channel at the playhead.

### Verification fix

- Browser verification caught an import mismatch: the panel imported
  `cameraTrackValue` from the timeline instead of the camera-track module. The
  import was corrected before the final build.

### Files created

- `src/anim/camera-track.js`, `test/program-wave65.test.js`.

### Files modified

- `src/anim/shader-track.js`, `src/anim/timeline.js`, `src/ui/panels.js`.
- Tests: `test/program-wave64.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused waves 60/59 | **8/8 passed** |
| Full `node --test` | **476/476 passed** |
| `npm run build` | exit 0, `dist/assets/index-BCLw9DaT.js` **1,682.28 kB / 530.08 kB gzip** (1,684,157 bytes), SHA-256 `1612d17fcb6af1d8f73ab9f5c668766612702ac7d29313d6bd585a49e3e136b5`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — shader key control | `SHADER` control created `shader:time` at 1.20 s with value 7 |
| Browser — camera key control | `CAMERA` control created `camera:target` at 1.50 s with `[0,1.05,0]` |
| Browser cleanup | Test shader mesh, shader track and camera track removed; page reloaded with a clean scene |
| Task-plan structure | 250 rows, **219 done / 0 partial / 31 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B60 — 2026-11-21 — Wave 59 (shader timeline and environment transitions)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W3-29** — shader animation timeline binding: `shader:opacity` and
  `shader:time` tracks drive `uOpacity` and `uTime` on live shader-graph
  materials. The normal timeline sampler handles seeking, easing and playback.
- **W3-31** — environment transition blending: `blendEnvironment` interpolates
  preset colours, numeric fields and sun position; `transitionEnvironment`
  eases preset changes and commits the final environment.

### Review simplification

- `VFX_TRACK_PARAMS` is now derived from `VFX_UNIFORMS`, so the VFX channel
  list cannot drift from its uniform mapping.

### Files created

- `src/anim/shader-track.js`, `test/program-wave64.test.js`.

### Files modified

- `src/anim/timeline.js`, `src/vfx/environment.js`, `src/ui/modes.js`,
  `src/anim/vfx-track.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused wave 59 | **3/3 passed** |
| Focused waves 59/58/57/56 | **13/13 passed** |
| Full `node --test` | **471/471 passed** |
| `npm run build` | exit 0, `dist/assets/index-BfsHAwIO.js` **1,675.51 kB / 528.74 kB gzip** (1,677,363 bytes), SHA-256 `a1fa4596f33e43345d2e28574203dcd59b905dedcc3f5cf9aaca9e5e88158ca2`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — shader binding | Real graph material changed from opacity 0.9/time 0 to 0.42/time 3.5 |
| Browser — environment transition | studio → desertDusk completed with top `#2b1836` |
| Browser — fail closed recheck | Missing/declined confirmation left 1/1 asset; confirmed delete cleared to 0 |
| Browser cleanup | Seeded asset deleted; environment restored to its prior state |
| Task-plan structure | 250 rows, **218 done / 0 partial / 32 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B59 — 2026-11-21 — Wave 58 (VFX opacity, emission and playback)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W3-26** — opacity keyframes: the clamped 0–1 opacity channel drives
  `uOpacity`; a dedicated test covers key range clamping and material updates.
- **W3-27** — emission keyframes: a new 0–3 `emission` channel drives
  `uEmission` in the particle fragment shader, serialises with the effect and
  validates as a particle parameter.
- **W3-28** — playback sync: sampled opacity and emission tracks apply together
  to the live uniforms and stored params.

### Review simplifications

- `deleteAllAssets` no longer accepts `backup:false`; deletion always downloads
  a backup and requires `confirmBackup`.
- Mocap diagnostics now reports only actual probes: camera, secure context,
  WebGL and WASM. Model URLs remain in `models` without false checkmarks.
- `formatRecordingCapabilities` uses the selected MIME type directly.

### Files created

- `test/program-wave63.test.js`.

### Files modified

- `src/assets/library.js`, `src/anim/mocap.js`, `src/film/recorder.js`,
  `src/anim/vfx-track.js`, `src/vfx/particles.js`.
- Tests: `test/program-wave62.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused waves 58/57/56 | **11/11 passed** |
| Full `node --test` | **468/468 passed** |
| `npm run build` | exit 0, `dist/assets/index-BBDohYFH.js` **1,674.07 kB / 528.33 kB gzip** (1,675,931 bytes), SHA-256 `f890e6b36203dc12fbd4b7f51832a6af041d3ce30ae54afbde01cdb3e336d52f`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — fail closed | Missing and declined confirmations left **1/1** asset intact; confirmed delete cleared to **0** |
| Browser — diagnostics | Mocap reported four real checks all true; recording selected `video/webm;codecs=vp9,opus` |
| Browser — emission | Created an embers effect with emission **2.5**; `uEmission` was live, serialised and present in the shader |
| Browser cleanup | Seeded asset deleted (0 remain); probe effect disposed |
| Task-plan structure | 250 rows, **216 done / 0 partial / 34 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B58 — 2026-11-21 — Wave 57 (fail-closed delete, mocap and recording diagnostics)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-34 follow-up** — bulk library deletion is fail closed: after the backup
  download starts, deletion requires an explicit `confirmBackup` answer. A
  missing, declined or throwing confirmation returns a coded failure and does
  not call `clearLibrary`.
- **W3-18** — mocap capability diagnostics: camera, secure context, WebGL,
  WebAssembly and pose/face model configuration are reported separately, with
  accessible labels in Mocap Studio and the Diagnostics modal.
- **W3-49** — WebM recording diagnostics: MediaRecorder support, canvas stream
  capture and every candidate codec are reported, including the selected MIME
  type and a plain-language reason when recording is unavailable.

### Files created

- `test/program-wave62.test.js`.

### Files modified

- `src/assets/library.js`, `src/ui/settings.js`, `src/ui/studios.js`,
  `src/anim/mocap.js`, `src/film/recorder.js`.
- Tests: `test/program-wave61.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused `program-wave62` | **2/2 passed** |
| Focused `program-wave61` | **6/6 passed** |
| Full `node --test` | **465/465 passed** |
| `npm run build` | exit 0, `dist/assets/index-AObQMdBO.js` **1,674.15 kB / 528.34 kB gzip** (1,676,003 bytes), SHA-256 `9488cefa741855b8b5ebeb059ed718ca8ef7bb3c493c21db049bf9b05649ba17`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — fail closed | Declined backup left **2/2** seeded assets; the confirmed retry cleared to **0** |
| Browser — mocap diagnostics | `supported:true`; camera, secure context, WebGL, WASM, pose and face checks all true |
| Browser — recording diagnostics | `supported:true`; MediaRecorder and canvas capture true; `video/webm;codecs=vp9,opus` selected |
| Browser cleanup | Seeded assets deleted (0 remain) |
| Task-plan structure | 250 rows, **213 done / 0 partial / 37 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B57 — 2026-11-21 — Wave 56 (download safety, backup, checksum, migration)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-27** — download failure handling: `downloadBlob` and
  `downloadDataUrl` now catch browser failures and return a message; project,
  image, atlas, diagnostics and library exports surface it instead of claiming
  success.
- **W1-34** — library bulk-delete backup: `deleteAllAssets` downloads a
  `tgg-asset-library` pack before clearing. If the backup download fails, the
  library is left untouched.
- **W1-41** — project export checksum: `exportProjectFile` returns the
  integrity manifest, and the success toast shows the first 12 SHA-256
  characters.
- **W1-43** — storage schema migration hook: `migrateStorageJSON` stamps
  unversioned records, runs only missing migrations, and writes the upgraded
  record back; settings load through it.

### Review simplification

- Removed the unused `formatGameBudget` import from the game exporter.

### Files created

- `src/core/storage-migrations.js`, `test/program-wave61.test.js`.

### Files modified

- `src/scan/capture.js`, `src/assets/io.js`, `src/assets/library.js`,
  `src/core/state.js`, `src/ui/settings.js`, `src/ui/shell.js`,
  `src/ui/viewport.js`, `src/ui/panels.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused `program-wave61` | **4/4 passed** |
| Full `node --test` | **461/461 passed** |
| `npm run build` | exit 0, `dist/assets/index-Bk7i8yPP.js` **1,671.18 kB / 526.97 kB gzip** (1,673,019 bytes), SHA-256 `77dd4fe9c66d34a1d9d5a0f1e8d0537d96694d1c05d493d7e1b076bca4500f68`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — exported mobile profile | At 390×844, DPR 2, the exported canvas rendered at 487/390 = **1.25** pixel ratio with `antialias:false`; HUD and `#interact` were present |
| Browser — bulk-delete backup | Seeded 2 assets, `deleteAllAssets()` returned count 2, cleared the library to 0, and downloaded a 359,778-byte backup with both names |
| Browser — project checksum | Exported hash `159de30022a6799061bf4debdd70454993e9eec193b6c3d398a5cec972167027` (291,124 canonical bytes); the downloaded file re-verified as `verified` |
| Browser — migration | Settings localStorage reported `schemaVersion:1` after reload |
| Browser cleanup | Seeded assets were deleted (0 remain); temporary mobile export removed |
| Task-plan structure | 250 rows, **211 done / 0 partial / 39 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B56 — 2026-11-21 — Wave 55 (collectible respawn, prompts, mobile quality)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W5-14** — collectible respawn: each Play run resets all authored pickups
  visible, including those collected in the previous run.
- **W5-16** — interaction prompts: Play and exported games show the nearest
  visible signal node with its distance within twice the pickup radius.
- **W5-24** — mobile performance profile: standalone games choose a mobile
  renderer profile from a coarse pointer or width under 760 px.

### Wave 54 review simplifications

- Removed unused budget fields (`vertices`, `materials`, `ok`, `warnings`) and
  the redundant `budgetLabel`; the gate owns `allowed` and warnings, and the UI
  formats the one budget object.
- Renamed the Best/button synchronizer to `syncPlayState`, which is what it now
  updates.

### Files created

- `src/game/collectible-run.js`, `src/game/interaction-prompt.js`,
  `src/game/game-profile.js`, `test/program-wave60.test.js`.

### Files modified

- `src/game/runtime.js`, `src/game/exporter.js`, `src/ui/viewport.js`,
  `src/styles.css`, `src/ui/modes.js`, `src/game/export-budget.js`.
- Tests: `test/game-export.test.js`, `test/program-wave59.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused (waves 55, 54, 53 + game export) | **27/27 passed** |
| Full `node --test` | **457/457 passed** |
| `npm run build` | exit 0, `dist/assets/index-7OwgBAmE.js` **1,669.66 kB / 526.45 kB gzip** (1,671,499 bytes), SHA-256 `3e7d6494bf49934a8e7ece4f435f4fcae5a32fdbaf1adee8dbbfc862f8e0e21f`; CSS `index-rzFJEiB3.css` 84,094 bytes, SHA-256 `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2` |
| Browser — Best/budget regression | Best 0; budget still `27 meshes · 15,695 tris · 0.52 MB GLB` |
| Browser — prompt/respawn | Six spawned signals showed `Signal node · 4.2 m`; a hidden signal returned visible on the next Play run |
| Browser — Best refresh | A 444-point run changed the stat to Best 444 |
| Exported template | Asserts mobile quality constants, the coarse-pointer media check, and the interaction prompt element |
| Browser cleanup | Removed spawned signals and the test best-score record |
| Task-plan structure | 250 rows, **207 done / 0 partial / 43 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B55 — 2026-11-21 — Wave 54 (game export budget and validation gate)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W5-25** — game asset-budget report: a non-downloading build reports meshes,
  triangles, materials, textures, texture bytes/cap and GLB bytes in Game Studio.
- **W5-26** — texture-limit enforcement: the shared GLB builder already rejects
  over-budget textures; the gate now surfaces the overrun and blocks export.
- **W5-27** — export validation gate: `gameExportGate` refuses failed GLB
  validation and texture overruns before the download step.
- **W5-28** — export warnings UI: warnings and the budget are shown in a
  confirmation prompt; cancelling returns `cancelled` and writes no file.

### Review fix

- The Game Studio **Best** stat now refreshes from device storage on
  `game:stop` (and `game:won`/project load) instead of freezing at the value
  rendered when the panel opened.

### Files created

- `src/game/export-budget.js`, `test/program-wave59.test.js`.

### Files modified

- `src/game/exporter.js`, `src/ui/modes.js`, `test/game-export.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused (budget + game export) | **18/18 passed** |
| Full `node --test` | **453/453 passed** |
| `npm run build` | exit 0, `dist/assets/index-BfzSluK-.js` **1,667.79 kB / 525.88 kB gzip** (1,669,626 bytes), SHA-256 `819795f6163aefacbc9eea54c87ebe3645317550de1021a622b182f4f191bcea`; CSS `index-DhsS44hh.css` 83,835 bytes, SHA-256 `6f7e7c384770485390fcb36270b92cc9e1f7a02653a2d97e9b6539c778b0cf80` |
| Browser — Best refresh | Best read 0, then a 555-point run made it 555 after Play stopped and stored `{"project…":555}` |
| Browser — budget | “Check export budget” reported `27 meshes · 15,695 tris · 0.52 MB GLB` and `2 warning(s)` |
| Browser — warnings gate | `exportGameHTML({ confirmWarnings: () => false })` returned `cancelled: true`, called the prompt once, and reported 2 warnings / 27 meshes |
| Browser cleanup | Removed the test best-score record |
| Task-plan structure | 250 rows, **204 done / 0 partial / 46 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B54 — 2026-11-21 — Wave 53 (touch, gamepad, best score, audio)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W5-22** — touch refinement: one shaping helper applies a 0.12 deadzone,
  analog strength and sprint above 0.86; Play and the HUD knob share it.
- **W5-23** — gamepad support: standard left stick, A/Y jump and B/RT/L3 run
  are read in Play and in the exported standalone game.
- **W5-44** — game audio: synthesized jump, pickup and win cues, a Sound cues
  project setting and the same cues in the exported game.
- **W5-45** — score persistence: best score per project is saved in device
  preferences, shown in Game Studio and the exported HUD/win screen.

### Wave 52 review simplifications

- Collapsed the duplicated history-step list and min/max filtering into one
  `HISTORY_LIMIT_OPTIONS` export.
- Removed the unused pagination `total` field and the redundant page-size
  argument/import in the library UI.
- The library quota now reads the assets already loaded instead of issuing a
  second IndexedDB `getAll` on every refresh.

### Files created

- `src/game/joystick.js`, `src/game/gamepad.js`, `src/game/score-record.js`,
  `src/game/game-audio.js`, `test/program-wave58.test.js`.

### Files modified

- `src/game/runtime.js`, `src/game/exporter.js`, `src/game/game-settings.js`,
  `src/ui/viewport.js`, `src/ui/modes.js`.
- Review: `src/core/history-settings.js`, `src/ui/settings.js`,
  `src/assets/catalog.js`, `src/ui/modes.js`.
- Tests: `test/program-wave52.test.js`, `test/program-wave57.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused (waves 52, 57, 58 + game export) | **27/27 passed** |
| Full `node --test` | **449/449 passed** |
| `npm run build` | exit 0, `dist/assets/index-zTUQ3Ndz.js` **1,665.25 kB / 524.98 kB gzip** (1,667,075 bytes), SHA-256 `93876f316ff5d276ed74627f9d59f43de8d2d129178417cabe253d1cacb6e84e`; CSS `index-DhsS44hh.css` 83,835 bytes, SHA-256 `6f7e7c384770485390fcb36270b92cc9e1f7a02653a2d97e9b6539c778b0cf80` |
| Browser — Wave 52 review | 13 seeded assets showed `1–8 of 13` (8 cards); Next showed `9–13 of 13` (5 cards, `2 / 2`); a no-match search showed the Clear filters state and clearing restored `1–8 of 13` |
| Browser — touch | Centre stick (0.05) produced 0 speed; edge push (0.9, −0.9) produced 5.2 m/s |
| Browser — gamepad | A fake 0.95 left-stick axis produced 4.94 m/s without touching the keyboard |
| Browser — audio | A jump created one AudioContext oscillator; Sound cues toggled off then on and persisted in the project setting |
| Browser — best score | A 740-point run wrote `{"project…":740}` and Game Studio showed Score 740 / Best 740 |
| Browser cleanup | Deleted all 13 review assets and removed the test best-score record |
| Task-plan structure | 250 rows, **200 done / 0 partial / 50 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B53 — 2026-11-21 — Wave 52 (history depth, catalog paging and recovery)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-12** — undo-history depth: Settings offers 10/24/50/100 steps,
  `historyLimit` clamps to 5–100, tightening trims old past/future snapshots and
  the value persists in device preferences.
- **W1-30** — catalog pagination: eight assets per page, clamped page numbers,
  Previous/Next controls, page label and visible ranges.
- **W1-31** — catalog empty/error states: separate empty-library and no-match
  states, a Clear filters action, and a standing Retry panel when IndexedDB
  reads fail.
- **W1-47** — actionable error toasts: toasts accept a labeled recovery action;
  library failures expose Retry in both the panel and toast.

### Review fixes found by the browser pass

- Catalog filtering moved from the IndexedDB query into the local catalog pass.
  A no-match search previously looked like an empty library, so the Clear
  filters recovery could not appear.

### Files created

- `src/core/history-settings.js`, `test/program-wave52.test.js`.

### Files modified

- `src/core/state.js`, `src/assets/catalog.js`, `src/ui/settings.js`,
  `src/ui/modes.js`, `src/ui/toast.js`, `src/styles.css`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused (wave 43, game export, wave 52, wave 57) | **27/27 passed** |
| Full `node --test` | **444/444 passed** |
| `npm run build` | exit 0, `dist/assets/index-BR87VK9X.js` **1,659.48 kB / 522.85 kB gzip** (1,661,306 bytes), SHA-256 `b7e227301c60ea325df40376ff1adb428b37a2371dcd24ccdeeeb163ebaa4900`; CSS `index-DhsS44hh.css` 83,835 bytes, SHA-256 `6f7e7c384770485390fcb36270b92cc9e1f7a02653a2d97e9b6539c778b0cf80` |
| Browser — history depth | Settings select changed 10 → 50; localStorage saved `historyLimit: 50` |
| Browser — pagination | 13 seeded assets showed `1–8 of 13`, page `1 / 2`, 8 cards; Next showed `9–13 of 13`, page `2 / 2`, 5 cards, disabled Next |
| Browser — empty state | No-match search showed “No assets match these filters.” and Clear filters; clearing restored `1–8 of 13` with an empty search field |
| Browser — error state | Simulated IndexedDB `getAll` failure showed “Library unavailable.”, the error reason and Retry; the toast carried a Retry action |
| Browser — recovery | Restored IndexedDB and clicked the toast Retry; catalog reloaded `1–8 of 13` with 8 cards |
| Browser cleanup | Deleted all 13 seeded `Paged Asset` records; library returned to 0 assets |
| Task-plan structure | 250 rows, **196 done / 0 partial / 54 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

No commit, push, publish or deploy was performed.

## Batch B52 — 2026-11-21 — Wave 51 (selection history, focus, mobile diagnostics, game feedback)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-45** — selection history: bounded back/forward stack, header controls,
  Alt+←/Alt+→ shortcuts and reset on project load.
- **W1-46** — viewport focus mode: hides the header, docks and footer; the
  viewport control and ⌘/Ctrl+Shift+F toggle it, Escape restores the workspace.
- **W1-49** — mobile diagnostics: a mobile-only header action opens the bounded
  log full-screen with wrapped traces and stacked report actions.
- **W5-10** — in-run checkpoints: C saves position, score, collected items and
  elapsed time; R restores them. Play also exposes Save/Restore checkpoint
  actions and the exported game supports both keys.
- **W5-11** — true-void respawn: Play and the exported controller use the
  scene's walkable geometry as the floor, so walking off it is a real fall; after
  25 m below spawn the avatar returns to the active point.
- **W5-21** — game settings: project-level look sensitivity and control-hint
  visibility, used by Play and exposed in the exported pause menu.
- **W5-46** — completion screen: score, signals and elapsed time with Play Again
  and Continue/Return actions in Play and the exported game.

### Wave 50 review simplifications

- Outliner focus is retained across the synchronous and debounced re-renders;
  the 160 ms delayed-refocus workaround is gone.
- Legacy single spawns display as `Spawn 1`, matching the active readout, and
  the first Add adopts the legacy point once instead of normalizing it twice.
- Corrected the stale pickup-config comment now that checks use 3D distance.
- Removed the unused checkpoint-summary helper and its test-only assertions.
- Save/restore buttons now rely on the single `game:checkpoint` event toast
  instead of adding a duplicate message.
- Game settings are normalized once when stored rather than twice.

### Files created

- `src/core/selection-history.js`, `src/game/game-settings.js`,
  `src/game/checkpoint.js`, `test/program-wave57.test.js`.

### Files modified

- `src/core/state.js`, `src/core/project.js`, `src/ui/shell.js`,
  `src/ui/viewport.js`, `src/ui/modes.js`, `src/ui/settings.js`,
  `src/ui/panels.js`, `src/game/runtime.js`, `src/game/exporter.js`,
  `src/game/slope-limits.js`, `src/game/pickup-config.js`, `src/styles.css`.
- Tests: `test/game-export.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.
- Evidence export: `artifacts/game-wave57-check.html`.
- Current export evidence: `artifacts/game-w5-11-export.html` (763,895 bytes,
  SHA-256 `a24e17e02852783ec29f0756e2dc9b66ecb33bd762e06831773a73f2906d9221`)
  plus `artifacts/w5-11-play-respawn.png` and
  `artifacts/w5-11-export-respawn.png`.

### Verification

| Check | Result |
| --- | --- |
| Focused (slope + game export + wave 57) | **23/23 passed** |
| Full `node --test` | **440/440 passed** |
| `npm run build` | exit 0, `dist/assets/index-DQxSantL.js` **1,657.04 kB / 522.07 kB gzip** (1,658,859 bytes), SHA-256 `7b47c03a45e23b514612553b5165c16422e82a3f1d5afacf6c519eea505b21f6`; CSS `index-Ce3osuxB.css` 83.39 kB / 16.59 kB gzip (83,393 bytes), SHA-256 `d6a352c6d8de3dd6ccae2b4c4ca61e8984f0db6a12a83066a2695b9930158690` |
| Browser — outliner | ArrowDown selected “Stage Edge Light” with focus retained after the re-render |
| Browser — selection history | Selected Hero Stage then Neon Arch; back returned Hero Stage, forward Neon Arch, Alt+← returned Hero Stage again |
| Browser — focus mode | Focus hid the topbar and left dock; Escape restored `flex` layout |
| Browser — Play void fall | Walked off the stage holding W; after the full fall the HUD showed “Returned to the spawn point.” (`artifacts/w5-11-play-respawn.png`) |
| Browser — exported void fall | Walked off the stage: position went `2.66, 0.06` → `3.64, -0.85` → `6.58, -13.13`, then reset to spawn with `respawns 1` (`artifacts/w5-11-export-respawn.png`) |
| Browser — game settings | Look sensitivity `1.5`, hints off; Play hid the control hint |
| Browser — studio checkpoint | C saved at `0:02.79`; after movement `0:03.69`; R restored `0:02.79` and showed “Checkpoint restored” |
| Browser — mobile diagnostics | Full-screen diagnostics modal at a mobile-width test viewport, with wrapped report content |
| Browser — export settings | Captured export embedded `{"lookSensitivity":1.5,"showHints":false}`; pause controls showed `1.5` and off |
| Browser — completion | One-pickup test export showed “600 points · 1 / 1 signals · 0:00.0”, HUD `0:00.5`, and hid the control hint |
| Exported inline module | `node --check` exit 0 |
| Task-plan structure | 250 rows, **192 done / 0 partial / 58 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Selection history stores object references, filters removed objects on restore,
  and resets when a project is replaced.
- Checkpoints are per Play session; leaving Play clears them. Score persistence
  across reloads remains W5-45.
- The exported pause menu settings are session-local; project settings are baked
  into the next export.
- No commit, push, publish or deploy was performed.

## Batch B51 — 2026-11-21 — Wave 50 (search, autosave, outliner, FreeBuff, spawns, pickup, errors)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-39** — cross-project catalog search: library filtering now searches name,
  kind, tags and provenance source/project in both the UI filter and the
  storage query, so a card cannot be dropped before provenance is matched.
- **W1-42** — autosave interval: normalized 1/2/5/10-second choices persisted in
  studio settings; the autosave scheduler uses the selected delay.
- **W1-44** — outliner keyboard navigation: ArrowUp/ArrowDown/Home/End move the
  selection, Enter frames it, and focus returns to the selected row after the
  debounced outliner render.
- **W4-45** — FreeBuff host detection: passive detection from the bridge host
  identity and `FreeBuff`/`freebuff`/`__FREEBUFF__` globals; the integration
  panel reports the detected host without changing bridge state.
- **W5-09** — multiple spawn points: up to eight named points with an active
  index, legacy single-spawn fallback, active-point marker, select/set/add/
  rename/remove/clear controls and active-point export.
- **W5-13** — 3D collectible pickup: studio Play and exported games compare the
  full 3D distance, so height alone no longer collects an item.
- **W5-33** — exported game error screen: titled overlay with Retry and
  Continue, synchronous parse-failure catch and a 15-second load watchdog.

### Wave 49 review simplifications

- Quota reporting uses a plain default estimate instead of a duplicated byte
  accounting branch.
- Library meta layout uses explicit count/quota classes instead of
  `nth-child` selectors.
- Play/Pause/Exit labels and disabled state follow `game:start`, `game:stop` and
  `game:pause`; Play is disabled while active and Pause becomes Resume.

### Files created

- `src/core/autosave-settings.js`, `src/integrations/freebuff-host.js`,
  `src/game/pickup-distance.js`, `test/program-wave56.test.js`.

### Files modified

- `src/assets/catalog.js`, `src/assets/library.js`, `src/core/project.js`,
  `src/core/state.js`, `src/game/exporter.js`, `src/game/runtime.js`,
  `src/game/spawn-config.js`, `src/ui/modes.js`, `src/ui/panels.js`,
  `src/ui/settings.js`, `src/integrations/panel.js`, `src/integrations/tgg.js`.
- Tests: `test/game-export.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.
- Evidence export: `artifacts/game-wave56-check.html`.

### Verification

| Check | Result |
| --- | --- |
| Focused (wave 56 + game export) | **18/18 passed** before the final browser fixes |
| Full `node --test` | **444/444 passed** |
| `npm run build` | exit 0, `dist/assets/index-CpxESCW3.js` **1,646.23 kB / 518.96 kB gzip** (1,648,019 bytes), SHA-256 `17291a44ddfc987f1ebd6036c95a3023a68dae8fc80ef2b1e91804035feea854`; CSS `index-CNX0Lxg0.css` 82.50 kB / 16.41 kB gzip (82,501 bytes), SHA-256 `d19a9193bbcbb3b00925d9a463ab7359fc2bb61c4b9484bacf7fe9761db6575e` |
| Browser — outliner | ArrowDown selected “Stage Edge Light” with row focus, End selected “Stage Embers”, Home returned to “Hero Stage” |
| Browser — autosave | Settings showed `1 s`; choosing `5` persisted `autosaveInterval: 5` in `tggcu:settings:v1` |
| Browser — FreeBuff | With `window.FreeBuff = {}` the panel showed `FreeBuff host: FreeBuff (global)` |
| Browser — catalog search | Saved “Hero Stage” under project “TGG Creative Universe — Pilot”; query `pilot` returned **1 of 1 asset** |
| Browser — spawn points | Added two points; select showed Spawn 1/Spawn 2, Spawn 2 readout `0.00, 1.05, 0.00`; export embedded `const SPAWN = [0,1.05,0];` |
| Browser — error screen | Corrupt GLB JSON produced `#error` at `display:grid` with “Scene could not load”, the parse message and RETRY; CONTINUE hid the overlay and kept the canvas |
| Browser — play labels | `Play now` disabled to “Playing” while active, Pause changed to Resume, Exit enabled; restored on exit |
| Exported inline module | `node --check` exit 0 |
| Task-plan structure | 250 rows, **185 done / 0 partial / 65 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- W1-41 remains queued: project downloads already apply `withIntegrity`
  through `exportProjectFile`.
- FreeBuff detection is passive and does not open a handshake; the queued W4-46
  capability handshake is still the contract boundary.
- The exported error watchdog prevents a malformed or stalled GLB from leaving
  the loading screen forever; Continue starts the fallback controller without
  applying a late scene.
- No commit, push, publish or deploy was performed.

## Batch B50 — 2026-11-21 — Wave 49 (library management, project provenance, game feedback)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-29** — asset sort controls: newest, oldest, name and kind; one pure
  sorter used by the library toolbar, with the source list left untouched.
- **W1-32** — library quota report: estimates stored asset bytes from payloads,
  thumbnails and metadata, then reports origin usage/quota with an unavailable
  fallback when the browser blocks `storage.estimate()`.
- **W1-35** — asset rename and tag edit: shared name/tag normalization (120-char
  names, 12 tags) persisted through `updateAssetMetadata` and exposed from each
  library card.
- **W1-36** — asset duplicate: fresh id and unique copy name, cloned payload so
  editing the copy cannot mutate the source.
- **W4-37** — project provenance: source, studio version, original project name
  and creation time at the project-document root; preserved through serialize,
  apply and import, with old documents stamped as imported.
- **W5-08** — spawn marker system: clamped/persisted `game.spawn`, Game Studio
  controls for selection or view target, a helper-only marker that serialization
  and the GLB skip, and exporter precedence over the first character.
- **W5-20** — pause/resume: studio Play freezes the simulation on P, exported
  games toggle Escape/KeyP with an overlay and Resume button.
- **W5-32** — game loading screen: branded overlay stays until GLB parsing is
  ready, then fades; a failed load reports the fallback status.

### Files created

- `src/assets/asset-metadata.js`, `src/assets/library-storage.js`,
  `src/core/project-provenance.js`, `src/game/spawn-config.js`,
  `src/game/spawn-marker.js`, `test/program-wave55.test.js`.

### Files modified

- `src/assets/catalog.js`, `src/assets/library.js`, `src/core/project.js`,
  `src/core/scene.js`, `src/game/runtime.js`, `src/game/exporter.js`,
  `src/game/export-manifest.js`, `src/ui/modes.js`, `src/styles.css`.
- Tests: `test/game-export.test.js`, `test/program-wave33.test.js`
  (stabilized a real-clock cooldown assertion that could land 1 ms short).
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.
- Evidence export: `artifacts/game-wave55-check.html`.

### Verification

| Check | Result |
| --- | --- |
| Focused (wave 55 + game export) | **19/19 passed**, including exported-module parse and pause/loading/spawn assertions |
| Full `node --test` | **438/438 passed** (430 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-BZ3ZhVVu.js` **1,639.40 kB / 516.79 kB gzip** (1,641,186 bytes), SHA-256 `249fcda2058a8172019fb1a24ba6a8afa889f251e57951665dd7fa29f6809a23`; CSS `index-eBhP-hU9.css` 82.57 kB / 16.43 kB gzip (82,573 bytes), SHA-256 `f51b412bc65b8da981d37349ad5143907e2ba543bf09cef8edd9375112e31215` |
| Browser — library sort | Saved “Hero Stage”; newest `[copy, source]`, oldest `[source, copy]`, name `[Zulu Stage, Zulu Stage copy]` |
| Browser — rename/tags | Prompts renamed to “Zulu Stage” and saved `hero, stage`; the IDB record and card updated |
| Browser — duplicate | Created “Zulu Stage copy”; the card count and quota rose from 1·207.7 KB to 2·415.3 KB |
| Browser — quota | Reported `207.6 KB library · 211.8 KB of 10.00 GB device quota` after the first save |
| Browser — spawn | “From selection” changed the readout from Automatic to `0.00, 0.07, 0.00` and toasted the point |
| Browser — studio pause | Timer froze at `0:00.93` while paused, then advanced to `0:01.62` after P resumed; the PAUSED badge appeared and hid; Esc exited |
| Browser — exported spawn | Captured export embedded `const SPAWN = [0,0.07,0];`; the running game diagnostics showed `0.00, 0.14, 0.00` |
| Browser — exported pause | Escape set `#pause` to `display:grid` and RESUME; position stayed at `0.00, 0.14, 0.00` while W was held, then moved to `0.00, 0.14, -0.56` after resume |
| Browser — loading screen | Under a 2.5 s delay on unpkg, `#loading` was present at `display:grid` with “Preparing scene…”, then removed once the scene was ready |
| Exported inline module | `node --check` exit 0 |
| Task-plan structure | 250 rows, **178 done / 0 partial / 72 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Library quota is the whole origin estimate, not an IndexedDB-only figure; the
  label therefore separates library bytes from device usage/quota.
- Spawn is plain project data plus a helper marker. The marker is excluded from
  project serialization, GLB export and viewport picking.
- Exported pause freezes movement/jump input and the clock; the scene still
  renders behind the overlay.
- The loading screen is not the queued error screen (W5-33); a failed parse keeps
  the fallback controller running after reporting the failure.
- No commit, push, publish or deploy was performed.

## Batch B49 — 2026-11-21 — Wave 48, timeline VFX keys and Batch 47 review

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Follow-up — timeline VFX key control

- Added `upsertVfxTrackKey` to `src/anim/vfx-track.js` (create, replace a key
  within 0.02 s, remove a key, drop empty tracks, clamp values) and
  `keyVfxTrack`/`vfxParamValue` to the timeline.
- The Animation timeline shows a compact VFX control whenever a particle system
  is selected: parameter, value, Key and Remove-key. The parameter and sampled
  track value survive re-render, and keying applies the value immediately.
- Browser: selecting Stage Aura exposed the control; keying `size = 12.5`
  toasted “Created size VFX track at 0.00s.”; after reload the control reopened
  on size with 12.50, keying `18` toasted “Updated size at 0.00s.” and left one
  key at 0.00 s.

### Follow-up — runtime HUD, motion blur and simplification

- **Fixed:** the exported game built its HUD text with a quoted `\n` that the
  exporter emitted as a literal newline inside a JS string, so the inline module
  threw `SyntaxError` and never ran. The exporter now joins the diagnostic lines
  with `String.fromCharCode(10)`.
- **Browser — HUD:** opened `/game-runtime-check.html`, pressed H (panel
  `display none` → `block`), pressed H again (`block` → `none`), then showed it
  and held W: position changed from `0.00, 0.14, 0.00` to
  `0.00, 0.14, -0.56` with fps, triangles, grounded, pickups and radius present.
- **Browser — motion blur:** with camera orbit under motion, off produced no
  trails; on produced visible ghosted geometry, stored as
  [motion off](../artifacts/motion-off.png) and
  [motion on](../artifacts/motion-on.png).
- **Simplified:** timeline `vfxParamValue` reuses `VFX_UNIFORMS` instead of a
  second parameter map; `setMotionBlur` writes the AfterimagePass `damp` uniform;
  library tag changes go through one `applyFilters` path instead of filtering and
  counting twice; removed the unused `provenanceLabel` helper.
- **Regression guard:** `game-export.test.js` now imports the exported inline
  module and fails on `SyntaxError`, so a broken export cannot pass tests again.

### Batch 47 review (fresh eyes)

- **Fixed:** a renamed object with a changed transform was counted only as a
  rename, so “moved”/total under-reported. Both changes are now reported and
  the toast says “transformed”. Test covers both at once.
- **Fixed:** one failed file aborted the rest of a drag-drop queue. The drain
  now records “could not be imported” and continues; test covers recovery.
- **Fixed:** a keyed VFX value only reached the particles on the next seek. The
  timeline now applies the value at the playhead when the key is written.
- **Accepted limitations:** audio cues are metadata only; user scoping is a
  contract with no account backend; telemetry never sends; water metadata is
  descriptive. No other defects were found in the nine Batch 47 files.

### Tasks completed

- **W1-22** — renderer capability report, surfaced in Settings diagnostics.
- **W1-28** — library tag filter over the loaded catalog.
- **W1-38** — thumbnail glyph fallback for missing and broken images.
- **W1-40** — Online/Offline status pill following browser events.
- **W3-40** — AfterimagePass motion-blur toggle in the shared composer.
- **W4-36** — asset provenance stamped on save and shown on library cards.
- **W5-12** — clamped collectible radius in Game Studio, Play mode, project
  serialization, manifest and exported controller.
- **W5-19** — exported-game HUD diagnostics toggled with H.

### Files created

- `src/assets/catalog.js`, `src/integrations/network-status.js`,
  `src/core/renderer-capabilities.js`, `src/assets/provenance.js`,
  `src/core/post-fx-settings.js`, `src/game/pickup-config.js`,
  `test/program-wave54.test.js`.

### Files modified

- `src/anim/vfx-track.js`, `src/anim/timeline.js`, `src/ui/panels.js`,
  `src/ui/modes.js`, `src/ui/shell.js`, `src/ui/settings.js`,
  `src/core/scene.js`, `src/core/state.js`, `src/assets/library.js`,
  `src/game/export-manifest.js`, `src/game/exporter.js`, `src/styles.css`,
  `src/core/snapshot-diff.js`, `src/assets/import-queue.js`.
- Tests: `test/program-wave40.test.js`, `test/program-wave42.test.js`,
  `test/program-wave52.test.js`, `test/program-wave53.test.js`,
  `test/game-export.test.js`.
- Docs: `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Focused (wave 54 + game export) | **20/20 passed**, including the export syntax parse |
| Full `node --test` | **430/430 passed** (420 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-tJMkmCQI.js` **1,628.22 kB / 513.29 kB gzip** (1,629,973 bytes), SHA-256 `bfb6a23e25c64bd35f9cf83a614a15eaa88cffea67795e3efef49c4240836df9`; CSS `index-BK2yGOeM.css` 81.94 kB / 16.32 kB gzip (81,946 bytes), SHA-256 `70b6a0bb178f0b3307313157a9638d87983248bb517c6184c241a323ac6a256d` |
| Browser — VFX control | Created/updated a size track; parameter and value persisted; one key at 0.00 s |
| Browser — library | Saved Nova and Tuning Crystal; provenance read “studio · TGG Creative Universe — Pilot”; tag filters returned the matching single card; a forced image error replaced the thumb with “☺” |
| Browser — offline | Offline event showed “Offline · Local editing only — saves stay on this device”; online restored “Online” |
| Browser — renderer report | Settings showed “WebGL 2 · 16384px textures · 16× anisotropy · float vertex textures · 2× pixel ratio” |
| Browser — motion blur | During camera motion, off showed no trails; on showed visible ghosted geometry ([off](../artifacts/motion-off.png), [on](../artifacts/motion-on.png)) and persisted |
| Browser — pickup radius | Slider set 2.50 m; exported HTML contained `PICKUP_RADIUS = 2.5`, `id="diag"` and the KeyH handler. Set 3.25 m, saved, reloaded and the slider restored 3.25 m |
| Browser — HUD runtime | Opened the exported game; H hid/showed the panel and W updated position to `0.00, 0.14, -0.56` |
| Task-plan structure | 250 rows, **170 done / 0 partial / 80 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The library tag filter is client-side over the current query/kind result.
- Provenance defaults to `studio`; pack imports can pass their own record.
- Offline mode does not queue cloud work; it only reports the connection state.
- Motion blur uses Three.js AfterimagePass, not a velocity-buffer blur; trailing
  geometry is expected, especially at low frame rates.
- HUD diagnostics are exported-game only, not the in-studio Play HUD.
- No commit, push, publish or deploy was performed.

## Batch B48 — 2026-11-21 — Wave 47 (drop queue, diffs, cues, scope, telemetry, water)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-10** — Boot fatal screen. Extracted markup escapes the error text and
  shows a diagnostics JSON block; Reload/Copy diagnostics use listeners rather
  than inline handlers.
- **W1-13** — Snapshot diff. Object id/name/transform, clip and environment
  differences feed an undo/redo toast.
- **W1-24** — Import extension/MIME. Unknown extensions and mismatched non-generic
  MIME types are refused; empty/octet-stream stay tolerated.
- **W1-25** — Drag-drop queue. Validates before reading, caps at 12 files, drains
  sequentially, shows a drop overlay and toasts rejected files.
- **W3-12** — Audio cues. Clip markers with `kind: 'audio'`, source validation,
  nearest-cue lookup and an audio marker style.
- **W3-25** — VFX track. Validated `vfx:<param>` keyframe tracks applied to
  particle uniforms through the normal timeline sampler.
- **W4-22** — User scoping. Normalised user ids, scoped keys, ownership stamps
  and an assert helper with an explicit anonymous scope.
- **W4-44** — Telemetry opt-in. Allowlisted events only when the flag is on,
  private-looking fields dropped, and `sends: false` in the status.
- **W5-42** — Water collision. Manifest records enabled/height/opacity under
  `collision.water`.

### Files created

- `src/ui/fatal-screen.js`, `src/core/snapshot-diff.js`,
  `src/assets/import-queue.js`, `src/anim/audio-cues.js`,
  `src/anim/vfx-track.js`, `src/integrations/user-scope.js`,
  `src/integrations/telemetry.js`, `src/game/water-collision.js`.
- `test/program-wave53.test.js` (9 tests).

### Files modified

- `src/assets/import-guard.js`, `src/main.js`, `src/core/project.js`,
  `src/ui/shell.js`, `src/ui/panels.js`, `src/anim/timeline.js`,
  `src/game/export-manifest.js`, `src/styles.css`.
- `test/program-wave42.test.js`, `test/program-wave52.test.js` — collision
  manifest and extension expectations.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **9/9 passed** |
| Focused (waves 52/53 + game export) | **29/29 passed** |
| Full `node --test` | **420/420 passed** (411 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-B08AGsD5.js` **1,615.99 kB / 509.28 kB gzip** (1,617,713 bytes), SHA-256 `c9a65fb47205f5bd83e0f008feaefa0d50b5d3d6fcf0fa617a696ae28e65d3b5`; CSS `index-C0yJTT8h.css` 81.26 kB / 16.18 kB gzip (81,264 bytes), SHA-256 `8464a098d5b1ad102bef0c1116d642b9c14ac34d7a7942e649d748c8b96ace09` |
| Browser — undo diff | Adding a box then clicking Undo toasted “Undo · −1 object” |
| Browser — drag-drop | Dragenter added the drop overlay; dropping `setup.exe` toasted “setup.exe is not a supported import type.” |
| Browser — audio cue | Added “Cue probe” at 1.00s; the Animate timeline rendered a marker titled “Audio cue · Cue probe · 1.00s — click to seek, shift-click to remove” |
| Browser — fatal screen | **not triggered**: showing it requires a boot failure in a fresh app; markup is unit-tested for escaping and diagnostics |
| Browser — VFX track / scoping / telemetry / water | **unit-tested only**; no dedicated UI drives these contracts yet |
| Task-plan structure | 250 rows, **162 done / 0 partial / 88 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The drop queue accepts files but does not dedupe repeated drops of the same
  file; each drop is a new import.
- Audio cues are metadata only; no audio element is created or played.
- VFX tracks can be built through the module but the timeline UI has no add-track
  control yet.
- User scoping is a contract; no account system or backend enforces it.
- Telemetry never sends anything in this build, even when opted in.
- Water metadata is descriptive; the controller does not swim or float.
- No commit, push, publish or deploy was performed.

## Batch B47 — 2026-11-21 — Wave 46 (backup quota fix, guards, metadata, flags, step-down)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Quota fix (W1-06 follow-up)

`writeWithBackup` now saves the current document first and copies the previous
one into the backup slot afterwards, best-effort. Writing the backup first could
consume the quota the new save needed. If the save itself fails, the backup slot
is freed and the save retried once. Tests cover the old failure case, a failing
backup write, and retry-after-freeing.

### Review clean-up

- Retry hint now handles Enter/Space, not only a pointer click.
- Settings reads feature flags once when opening instead of per toggle.
- Terrain surface metadata guards against malformed non-object layer data.

### Tasks completed

- **W1-05** — Dirty unload guard. One `beforeunload` handler warns only while
  the project is dirty; installed after restore/new-project.
- **W1-07** — Autosave retry. The save hint becomes “Autosave blocked — retry”
  and retries the manual save; dirty updates no longer overwrite it.
- **W1-11** — Undo labels. History labels update the undo button title/aria
  label to the pending action.
- **W1-23** — Import size guard. Extension/kind limits (project 16 MB, OBJ
  32 MB, GLB/glTF 64 MB, images 20 MB) are checked before reading in
  `importFiles` and the project import action.
- **W2-49** — Terrain collision metadata. Records add material/layer count and
  LOD levels/active level.
- **W3-24** — Particle preset library. Built-in catalog plus validated
  `tgg-particle-preset` v1 documents.
- **W4-33** — Integration flags. Five flags with safe defaults, persisted
  overrides, unknown-id refusal, reset and Settings toggles.
- **W4-43** — Diagnostics redaction. Details, messages and stacks redact
  Google/`sk-`/bearer-shaped values.
- **W5-38** — Step-down smoothing. Grounded walks down steps up to step height
  ease to the new floor; real drops still fall.

### Files created

- `src/core/unload-guard.js`, `src/assets/import-guard.js`,
  `src/vfx/preset-library.js`, `src/integrations/feature-flags.js`,
  `src/game/step-down.js`.
- `test/program-wave52.test.js` (10 tests).

### Files modified

- `src/core/autosave-backup.js` — save-first ordering and retry.
- `src/core/diagnostics.js`, `src/game/terrain-collision.js`,
  `src/game/exporter.js`, `src/assets/io.js`, `src/main.js`, `src/ui/shell.js`,
  `src/ui/settings.js`, `src/styles.css`.
- `test/program-wave42.test.js` — deep-equal record includes new metadata.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **10/10 passed** |
| Focused (waves 42/43/49/52) | **23/23 passed** before final review tweaks; **14/14** after them |
| Full `node --test` | **411/411 passed** on the final code (401 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DRy3QYHR.js` **1,609.78 kB / 507.05 kB gzip** (1,611,487 bytes), SHA-256 `07917021ed08b787754a35b3370297bfb12a7da47a73f6a554828bb30c18593d`; CSS `index-CTUTRgil.css` 80.77 kB / 16.05 kB gzip, SHA-256 `3895cdb20789278c2cc1727d928b48d75faaa5e93fcef2414a1c5642f01d9ebc` |
| Browser — autosave retry | On the pre-final build, a quota-blocked save produced “Autosave blocked — retry” with `data-retry=1`; clicking it surfaced the save error. The final build's autosave succeeded under a 4.8 MB fill, so the failure path was not re-induced. |
| Browser — undo label | `snapshot('Final build label')` changed the undo aria label to “Undo Final build label (⌘Z)” |
| Browser — feature flags | Five toggles rendered with the documented defaults; toggling Remote assets persisted and toasted “Remote assets on.” |
| Browser — game export | Final build produced a 750,292-byte game containing `stepDownTarget`, `stepDownY` and the controller call; an earlier full-scene export (5,994,636 bytes) also contained terrain `surface`/`lod` metadata |
| Browser — oversized autosave | Reloading the 5.5 MB autosave wedged the preview tab; browser-only autosave was cleared, the scene was not changed on disk |
| Task-plan structure | 250 rows, **153 done / 0 partial / 97 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Import limits are checked on the file object; a caller that reads a file
  without `importFiles` must call the guard itself.
- The unload guard cannot be exercised headlessly; it is unit-tested and only
  active while the project is dirty.
- Particle preset documents are validated data; there is no custom-preset UI.
- Feature flags gate declarations only in this batch; existing features are not
  yet routed through them.
- Step-down smoothing is exported-game behaviour; desktop editor movement is
  unchanged.
- No commit, push, publish or deploy was performed.

## Batch B46 — 2026-11-21 — Wave 45 (templates, project safety, audits, particle LOD, game lighting)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up (Batch 44)

- The TGG systems panel printed “Integration ok · idle · 12 services · 12
  formats” immediately below the health line that already said the same thing;
  `integrationPanelLines` now returns only queue and note detail.
- `projectTemplateOptions` returned an `environment` that `newProject` ignored;
  `newProject` now applies the requested environment before snapshotting it.
- The exporter kept an unused `sun` palette variable after game lighting moved
  into the embedded rig; it is gone.

### Tasks completed

- **W1-02** — Template picker. `src/ui/new-project.js` shows the four starts
  with environment, tags and demo/empty badges, and replaces the scene through
  `newProject({ name, environment, demo })`; the AI panel button opens it.
- **W1-03** — Recent-project index. `src/core/recent-projects.js` stores at most
  eight name-deduplicated entries; successful manual saves record one and
  Settings lists the latest three.
- **W1-04** — Rename validation. `src/core/project-name.js` trims/collapses
  spaces, caps at 64 characters, rejects control characters and warns on a
  recent-name collision; `setProjectName` returns the result and the header
  input restores the old name on error.
- **W1-06** — Autosave backup. `src/core/autosave-backup.js` copies the previous
  document into one backup slot before each save; `loadAutosave` falls back to
  it and Settings can restore it.
- **W2-01** — Material audit. `src/create/material-audit.js` checks labels,
  duplicates, colour format, roughness/metalness ranges, transparency opacity
  and emissive pairs, and reports metal/transparent/emissive coverage.
- **W3-21** — Particle LOD. `src/vfx/particle-lod.js` sets draw ranges by camera
  distance (near/mid/far, floor 16); the particle ticker applies it per frame.
- **W4-32** — Secrets audit. `src/integrations/secrets-boundary.js` flags
  key-shaped values and secret-named fields in exported documents by location,
  never echoing the value; Settings audits the project export and diagnostics.
- **W5-43** — Game lighting. `src/game/game-lighting.js` maps environments to
  studio rigs and the exporter embeds the chosen light specs; the game manifest
  records the preset id/label/light count.

### Files created

- `src/core/recent-projects.js`, `src/core/project-name.js`,
  `src/core/autosave-backup.js`, `src/ui/new-project.js`,
  `src/create/material-audit.js`, `src/vfx/particle-lod.js`,
  `src/integrations/secrets-boundary.js`, `src/game/game-lighting.js`.
- `test/program-wave49.test.js` (5), `test/program-wave50.test.js` (5),
  `test/program-wave51.test.js` (4).

### Files modified

- `src/core/project.js` — environment option, backup save/load/restore, recent
  recording, rename validation.
- `src/integrations/panel.js`, `src/ui/settings.js`, `src/ui/shell.js`,
  `src/ui/modes.js`, `src/styles.css` — panel simplification, audit and restore
  actions, recent list, template picker, rename handling.
- `src/vfx/particles.js` — per-frame LOD draw range.
- `src/game/exporter.js`, `src/game/export-manifest.js` — embedded lighting rig
  and manifest field.
- `test/program-wave47.test.js` — updated for the simplified panel lines.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **14/14 passed** (5 + 5 + 4), plus the updated wave 47 suite |
| Focused (waves 47/49/50/51 + game export) | **28/28 passed** |
| Full `node --test` | **401/401 passed** (387 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DR1y_gs3.js` **1,605.47 kB / 505.40 kB gzip** (1,607,163 bytes; `gzip -9` 505,930 bytes), SHA-256 `1ea051642bff7cc274f84874ee550683d765ac22b849761fc7593035524ccd05`; CSS `index-DEJMbEYs.css` 80.68 kB / 16.02 kB gzip (80,685 bytes), SHA-256 `ab1e9d899b182f8e8cb7a3b5618a9b051d2ebdb04965e21c9077880353e72de1` |
| Browser — template picker | Four cards: Blank Universe (Studio · empty · studio), Film Scene (Desert Dusk · film · cinematic), Game World (Studio · game · third-person), Night Stage (City Night · DEMO SCENE) |
| Browser — TGG systems | Health line shows once; the detail block is empty (no queue, no notes), so the Batch 44 duplicate is gone |
| Browser — secrets audit | Clicking “Audit secrets boundary” reported “Secrets boundary clean · 2 documents scanned.” |
| Browser — game export | 5,993,906-byte HTML contains `const lighting=`, the `lighting.forEach` builder and manifest `"lighting":{"preset":"threePoint"`; the old hardcoded hemisphere/sun/rim lines are absent |
| Browser — recent-project index | **blocked**: the live test scene serialises to 5.5 MB, over this preview origin's localStorage quota, so Save failed and the index correctly stayed unrecorded. The module itself wrote and read a record in the same browser via a direct module call. |
| Task-plan structure | 250 rows, **144 done / 0 partial / 106 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- A very large scene cannot be saved to this preview origin; the backup slot
  doubles the stored bytes, so quota pressure is reached sooner. The failure is
  reported, the recent index is not updated, and no data is partially written.
- Particle LOD changes the draw range only; every vertex is still uploaded and
  the shader still evaluates the full buffer.
- The game lighting rigs reuse studio preset intensities; the game's environment
  colours still drive background, fog, grid and avatar accents.
- Secrets audit covers exported documents, not network traffic or provider
  request headers.
- No commit, push, publish or deploy was performed.

## Batch B45 — 2026-11-21 — Wave 44 (templates, lighting presets, integration panel, jump feel)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-01** — Project template registry. `src/core/project-templates.js` exports
  four built-in starts with environment and demo options; lookups and lists are
  defensive copies and `projectTemplateOptions` returns null for unknown ids.
- **W3-32…W3-36** — Lighting preset library. `src/create/lighting-presets.js`
  defines three-point, neon and outdoor rigs, validates `tgg-lighting-preset` v1
  documents (type, position, intensity, colour, eight-light cap), creates lights
  through an injectable factory and serialises live `createLight` lights back
  into a loadable document.
- **W4-31** — Integration settings panel. `src/integrations/panel.js` turns
  bridge status, the health report and the sync queue into bounded lines; the
  TGG systems section renders them and refreshes on handshake, ack and export
  events with listeners removed on close.
- **W5-39** — Jump buffering. `src/game/movement.js` embeds a 120 ms buffer;
  Space and the mobile jump button queue a press instead of jumping immediately.
- **W5-40** — Coyote time. The controller tracks the last grounded frame and
  permits a jump within 100 ms of walking off a ledge.

### Files created

- `src/core/project-templates.js`, `src/create/lighting-presets.js`,
  `src/integrations/panel.js`, `src/game/movement.js`.
- `test/program-wave45.test.js` (3), `test/program-wave46.test.js` (5),
  `test/program-wave47.test.js` (4), `test/program-wave48.test.js` (4).

### Files modified

- `src/ui/settings.js` — panel lines, queue size, event listeners and cleanup.
- `src/game/exporter.js` — movement source/constants, queued jump input, ground
  leave tracking and the buffered jump gate.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **16/16 passed** (3 + 5 + 4 + 4) |
| Full `node --test` | **387/387 passed** on rerun (371 before this batch); the first run hit an existing 29999-vs-30000 timing assertion, which passed on rerun |
| `npm run build` | exit 0, `dist/assets/index-D3qhLm4C.js` **1,598.43 kB / 503.13 kB gzip** (1,600,116 bytes), SHA-256 `a1356a9d308a6a22998a668cf26ec53979419243c4295d254a76b7f5723b7abe`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +2,314 bytes raw / +0.77 kB gzip versus B44 |
| Browser — Settings → TGG systems | Panel renders “Integration ok · idle · 12 services · 12 formats” and “No host globals detected” under the health line (no host bridge in this browser) |
| Browser — game export | Export → Playable game produced a 5,993,320-byte HTML containing `JUMP_BUFFER_MS = 120`, `COYOTE_MS = 100`, `jumpQueuedAt` and `shouldJump(grounded, jumpQueuedAt, leftGroundAt, nowMs)`; the old immediate-jump handler is absent |
| Browser — jump feel | **not exercised**: confirming a buffered/coyote jump needs frame-accurate key presses inside the exported HTML; the decision helpers are unit-tested |
| Task-plan structure | 250 rows, **136 done / 0 partial / 114 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The lighting presets are data plus creation helpers; no panel button applies
  them yet, and W5-43 will reuse the library for game lighting.
- The template registry is not yet offered by the new-project UI (W1-02).
- Buffering and coyote time use `performance.now()`; a paused tab resumes with a
  stale queue, which expires on the first frame.
- No commit, push, publish or deploy was performed.

## Batch B44 — 2026-11-21 — Slope review + Wave 43 (W5-37 capsule collision)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- The embedded `withinSlopeLimit` repeated the 45° default in its signature while
  the controller always passes its limit; the default parameter is gone.
- `exportGameHTML` re-normalised `maxSlopeDeg` that the terrain tag had already
  clamped; it now only fills in the default when no terrain exists.

### Tasks completed

- **W5-37** — Capsule collision. `src/game/capsule-collision.js` embeds
  `capsuleBoxes` (world AABBs for meshes taller than a step), `capsuleBlocked`
  (radius/height overlap, ignoring boxes below the feet or above the capsule) and
  `resolveCapsuleMove` (one axis at a time so a wall still allows a slide). The
  exported game excludes the manifest's terrain names, builds the boxes after the
  GLB loads and resolves each grounded move against the 0.34 m × 1.38 m capsule.

### Files created

- `src/game/capsule-collision.js` — version, foot margin, embedded source.
- `test/program-wave44.test.js` — 6 tests (free move, wall blocking/sliding,
  step/ceiling/distant props, feet overlap, mesh-to-box building).

### Files modified

- `src/game/slope-limits.js`, `src/game/exporter.js`, `test/program-wave43.test.js`
  — review clean-up.
- `src/game/exporter.js` — capsule source, constants, boxes and movement gate.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 44 tests | **6/6 passed** |
| Focused (waves 44, 43, 42 + game export) | **24/24 passed** |
| Full `node --test` | **371/371 passed** (365 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-Dr91VGhZ.js` **1,596.12 kB / 502.36 kB gzip** (1,597,802 bytes), SHA-256 `92fae3d7793838c2b45cb3a9f031a8054911bbdb28ef40d1b1db7dcefc60b0ae`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,723 bytes raw / +0.54 kB gzip versus B43 |
| Browser — game export | Export → Playable game produced a 5,992,582-byte HTML containing `PLAYER_RADIUS = 0.34`, `PLAYER_HEIGHT = 1.38`, `TERRAIN_NAMES = ["Terrain"]`, all three capsule functions, the box build and the `resolveCapsuleMove(obstacles, …)` movement gate; the manifest still lists the slope-limited terrain |
| Browser — walking into a prop | **not exercised**: verifying a blocked slide needs driving the character into a tall prop inside the exported HTML; the resolver is unit-tested against plain boxes |
| Task-plan structure | 250 rows, **127 done / 0 partial / 123 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Terrain is excluded from prop boxes by name from the manifest; a prop sharing a
  terrain's name would be skipped. Moving platforms (W5-41) will need boxes that
  move with their meshes.
- Collision is horizontal only and axis-separated: a wall stops the blocked axis
  rather than sliding along a normal, and props above the capsule are ignored.
- Boxes are built once after load; a prop that moves afterwards is not re-boxed
  until the next load.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B43 — 2026-11-21 — Terrain tag review + Wave 42 (W5-36 slope limits)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- Every terrain collision record repeated `version: 1` while `collision.version`
  already states it; nothing read the per-entry copy, so it is gone.
- `normaliseMaxSlope` now treats `null`/`''` as absent before `Number()`, which
  would otherwise clamp them to 1°. The review test caught it.

### Tasks completed

- **W5-36** — Slope limits. `src/game/slope-limits.js` defines the 45° default,
  clamps overrides to 1–89°, and exports an embeddable `slopeDegreesAt` (cross
  sample of the floor probe) and `withinSlopeLimit`. Terrain records carry
  `maxSlopeDeg`; `exportGameHTML` passes the first terrain's limit into the
  controller, which cancels a grounded horizontal step whose measured gradient
  exceeds it.

### Files created

- `src/game/slope-limits.js` — default, clamp, embedded measurement source.
- `test/program-wave43.test.js` — 4 tests (clamping, flat/45°/30° measurement,
  limit refusal, terrain/manifest propagation).

### Files modified

- `src/game/terrain-collision.js`, `test/program-wave42.test.js` — review clean-up
  and `maxSlopeDeg`.
- `src/game/exporter.js` — slope constant, embedded source and movement gate.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 43 tests | **4/4 passed** |
| Focused (waves 43, 42, 41 + game export) | **22/22 passed** |
| Full `node --test` | **365/365 passed** (361 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-D4dRqa4S.js` **1,594.40 kB / 501.82 kB gzip** (1,596,079 bytes), SHA-256 `81575fa6fa795514837f65cf0a2eaa653bb3f91dfcf611ca4fbf140de8e87abf`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,066 bytes raw / +0.31 kB gzip versus B42 |
| Browser — game export | Export → Playable game produced a 5,990,958-byte HTML; manifest terrain entry now `{ name: Terrain, walkable: true, maxSlopeDeg: 45, size: 24, segments: 64, preset: hills }`, the file contains `const MAX_SLOPE_DEG = 45;`, both embedded slope functions and the movement gate call |
| Browser — walking a steep slope | **not exercised**: verifying the refusal needs driving the character on a steep face inside the exported HTML; the measurement and refusal logic are unit-tested via the embedded source |
| Task-plan structure | 250 rows, **126 done / 0 partial / 124 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The limit is read once at export from the first terrain record; multiple
  terrains with different limits are not handled per-surface inside the
  controller yet (the manifest keeps each limit).
- Only grounded horizontal movement is gated; jumps and falling are unaffected,
  and a blocked step simply cancels that frame's move rather than sliding along
  the face. W5-38 step-down smoothing stays separate.
- The floor probe still raycasts raw meshes; W5-37 capsule collision will change
  how the character contacts them.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B42 — 2026-11-21 — Environment review + Wave 41 (W5-35 terrain collision tags)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- The environment manifest repeated `source.format`/`source.version` in a
  `contract` block. Nothing read the duplicate, and `source` already says which
  environment document the values came from; the block is gone.

### Tasks completed

- **W5-35** — Terrain collision tags. New terrain sets
  `userData.gameTag = 'terrain'`; `src/game/terrain-collision.js` recognises that
  tag or the older `userData.terrain` heightfield metadata and produces
  `{ name, version: 1, walkable: true, size, segments, preset }` records. The game
  export manifest lists them under `collision.terrain`; malformed sizes/segments
  become null and names fall back to the object id.

### Files created

- `src/game/terrain-collision.js` — tag reader and scene collector.
- `test/program-wave42.test.js` — 4 tests (tag sources, fallbacks, nested
  collection order, manifest listing and script embedding).

### Files modified

- `src/game/environment-manifest.js`, `test/program-wave41.test.js` — review clean-up.
- `src/create/terrain.js` — terrain game tag.
- `src/game/export-manifest.js`, `src/game/exporter.js` — collision record.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 42 tests | **4/4 passed** |
| Focused (waves 42, 41, 40, terrain waves 20–22, phase-5 scene, game export) | **55/55 passed** |
| Full `node --test` | **361/361 passed** (357 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-qI9D9hr5.js` **1,593.33 kB / 501.51 kB gzip** (1,595,013 bytes), SHA-256 `c1427104b848490e9089f84b456c1d603d4fbe72eeb399a3f66eebf568ce4f66`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +549 bytes raw / +0.12 kB gzip versus B41 |
| Browser — game export | Export → Playable game produced a 5,990,138-byte HTML whose manifest now reports `collision: { version: 1, terrain: [{ name: 'Terrain', version: 1, walkable: true, size: 24, segments: 64, preset: 'hills' }] }` beside the environment record |
| Browser — older scene without the tag | **not exercised**: the live scene's terrain already carries heightfield metadata, which the collector accepts; the metadata-only path is unit-tested |
| Task-plan structure | 250 rows, **125 done / 0 partial / 125 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The collision record is metadata: the exported controller still raycasts the
  baked meshes it loads, and does not read `gameTag` yet. W5-36 (slope limits)
  and W5-37 (capsule collision) build on this record.
- Tagging happens at terrain creation only; existing projects get the record
  through `userData.terrain` without a migration, and no saved document is
  rewritten.
- A tagged node without heightfield metadata reports null size/segments rather
  than guessing from geometry.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B41 — 2026-11-21 — Manifest review + Wave 40 (W5-34 environment manifest)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- `export-manifest.js` had its own six-key `palette()` beside the environment
  data it summarised. The environment record replaces it entirely, so the helper
  and its partial palette are gone; the game manifest now carries the structured
  environment manifest from one place.
- The rest of the game manifest holds: bounded inputs, explicit nulls, escaped
  script tag and a programmatic result field.

### Tasks completed

- **W5-34** — Environment export manifest. `src/game/environment-manifest.js`
  builds `tgg-environment-manifest` v1 from the project environment: source
  format/version/preset, nine palette colours (validated `#rrggbb`), lighting
  intensities, exposure, sun position, fog/stars/clouds, weather type and
  intensity, water presence, reflection-probe count and the environment contract.
  The game manifest embeds it as `environment`.

### Files created

- `src/game/environment-manifest.js` — environment record builder.
- `test/program-wave41.test.js` — 4 tests (full record, absent environment,
  malformed values, game-manifest embedding).

### Files modified

- `src/game/export-manifest.js`, `test/program-wave40.test.js` — palette removal
  and expectation updates.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 41 tests | **4/4 passed** |
| Focused (waves 41, 40 + game export) | **18/18 passed** |
| Full `node --test` | **357/357 passed** (353 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-YPL9YV-Q.js` **1,592.78 kB / 501.39 kB gzip** (1,594,464 bytes), SHA-256 `1bb9c53b740b73336f68369ba522cab7cefa03cb5e9c20bcd2ea4b9baa657df0`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +998 bytes raw / +0.39 kB gzip versus B40 |
| Browser — game export | Export → Playable game produced a 5,990,064-byte HTML whose manifest carries `environment: tgg-environment-manifest v1`, preset `studio`, palette (`top #080c12`, `bottom #05070a`, `rim #4fd1c5`), lighting (`sunIntensity 2.3`, `exposure 0.98`, `sunPosition [3.5, 7.5, 4.5]`), atmosphere (`fogDensity 0.02`, `stars 0.25`), water absent, 0 probes |
| Browser — malformed environment | **not exercised live**: covered by the unit tests for invalid colours, numbers and weather |
| Task-plan structure | 250 rows, **124 done / 0 partial / 126 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The environment record is descriptive: it does not re-apply the environment on
  load, and the game HTML still hard-codes the palette into its template. A host
  reading the manifest and the template gets the same values because both come
  from `app.project.env` at export time.
- `clouds` is reported only when the serialized environment contains it; the
  current studio state omits it, so the browser sample shows `null` while stars
  and fog density are present.
- Water is a presence flag only until a water document carries more detail.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B40 — 2026-11-21 — Integrity review + Wave 39 (W5-29 export metadata)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- `verifyIntegrity` returned `present` beside `status`; every non-`absent`
  status implies it, so the field is gone and the result is `{ ok, status,
  message }` plus `code` on refusal.
- `byteLength` was exported but only used inside `integrity.js`; it is private
  now. The export and import error handling otherwise holds: both export paths
  catch hashing failures, and both import paths refuse before mutating anything.

### Tasks completed

- **W5-29** — Export metadata manifest. `src/game/export-manifest.js` builds a
  `tgg-game-export-manifest` v1 record from versions, title, collectible count,
  spawn, fallback floor, character, player tag, avatar binding, environment
  palette and the GLB size/validation summary. `manifestScriptTag` embeds it as
  `<script type="application/json" id="tgg-game-manifest">` with `<` escaped so a
  title cannot close the element. The standalone game template includes the tag,
  and `exportGameHTML` returns `manifest` beside its existing report fields.

### Files created

- `src/game/export-manifest.js` — builder and safe script tag.
- `test/program-wave40.test.js` — 4 tests (record shape, malformed-input
  fallbacks, script escaping/JSON validity, count snapshot).

### Files modified

- `src/integrations/integrity.js`, `test/program-wave39.test.js` — review clean-up.
- `src/game/exporter.js` — manifest creation and embedding.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 40 tests | **4/4 passed** |
| Focused (waves 40, 39 + game export) | **20/20 passed** |
| Full `node --test` | **353/353 passed** (349 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-D7oTqmQo.js` **1,591.78 kB / 501.00 kB gzip** (1,593,466 bytes), SHA-256 `7ce9dff6e87d29f8b7adffd907547582c2d586e66e7b342927e13678ec9eb716`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,343 bytes raw / +0.44 kB gzip versus B39 |
| Browser — game export | Toolbar **Export → Playable game** produced a 5,989,607-byte HTML file containing the manifest: `format: tgg-game-export-manifest v1`, title “Nova // Signal”, `scene { pickups: 0, spawn: [0, 0.14, 0], fallbackY: -0.85, character: Nova, playerTag: TGG_PLAYER_AVATAR, avatarBound: true }`, `glb { bytes: 4,479,860, validationOk: true, warnings: 2 }`, environment bottom `#05070a` |
| Browser — manifest script safety | Not re-tested live (the malicious-title case is unit-tested); the exported document's tag parsed as JSON |
| Task-plan structure | 250 rows, **123 done / 0 partial / 127 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The manifest is advisory metadata: nothing validates it on load, and a hand-edited
  game still runs. W5-27/W5-28 own export validation gating and its UI.
- `createdAt` uses export time, so two builds of one scene differ only there and
  in sizes; the manifest is not hashed into the integrity manifest (the game HTML
  is not a W4-38 document).
- Environment metadata is a palette summary now; W5-34 extends it.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B39 — 2026-11-21 — Export error handling + Wave 38 (W4-39 import integrity)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Export failure handling (correction of B38)

B38 claimed both export paths reported hashing failures. They did not:

- `exportProjectFile` awaited `withIntegrity` with no catch, so a host without
  `crypto.subtle` rejected the promise back into the click handler. It now returns
  `{ ok: false, message: 'Project export integrity check failed: …' }`, which both
  call sites already toast.
- `exportLibraryPack`'s existing catch did turn a hashing error into a failed
  result, but the Settings **Export library** action toasted “N assets exported.”
  regardless. It now toasts `res.message` on failure and wraps the call as well.
- The B38 task note and its “both UI call sites” bullet are corrected above.

### Tasks completed

- **W4-39** — Import integrity checks. `verifyIntegrity(document)` returns
  `absent` (legacy exports still load), `verified`, `unsupported` or `mismatch`
  with `integrity.unsupported` / `integrity.mismatch` codes. `importProjectJSON`
  becomes async, verifies before `applyWorld` and returns the refusal instead of
  touching the scene. `importLibraryPack` verifies right after the format check,
  before any asset is saved, and records a diagnostic on refusal.

### Files created

- `test/program-wave39.test.js` — 6 tests (absent, verified and reordered,
  value/bytes/hash tampering, unsupported manifest, project refusal before the
  scene, library refusal before saving plus the legacy pack path).

### Files modified

- `src/integrations/integrity.js` — `verifyIntegrity`.
- `src/assets/io.js` — project export catch.
- `src/assets/library.js` — pack verification on import.
- `src/core/project.js` — async verified `importProjectJSON`.
- `src/ui/settings.js` — awaited import result, library export toast.
- `docs/LEDGER.md` (B38 correction), `docs/PROGRAM-250.md`,
  `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 39 tests | **6/6 passed** |
| Focused (waves 39, 38, 36) | **17/17 passed** |
| Full `node --test` | **349/349 passed** (343 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-C84o2s-j.js` **1,590.44 kB / 500.56 kB gzip** (1,592,123 bytes), SHA-256 `472979793bcd6727272e3bfc2c80ce56d3e4683acf2547e9d2afad2863102fd2`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,141 bytes raw / +0.47 kB gzip versus B38 |
| Browser | **not run**: the import path opens a file input the cloud browser cannot target, and the hashing-failure branch needs a host without `crypto.subtle`; both are covered by the unit tests, including the exact refusal codes |
| Task-plan structure | 250 rows, **122 done / 0 partial / 128 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- A file with no manifest still imports: old exports predate the feature and
  refusing them would strand users. A tampered manifest is refused, not repaired.
- `importProjectJSON` is async now; the only UI caller awaits it and toasts the
  refusal. `importDocument` (the adapter path for single-service documents) does
  not verify because it is synchronous; those formats do not carry manifests yet.
- Verification hashes the whole document, so a file edited in a text editor but
  with the old manifest intact fails with `integrity.mismatch` — expected.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B38 — 2026-11-21 — Ack-flush review + Wave 37 (W4-38 export integrity)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- `ack()` returned `reason` and accepted a `hostRevision` that it only copied into
  the returned snapshot; nothing read either. It now returns `{ removed, item }`,
  with a `null` item for an unknown id and the unposted entry returned intact.
- The queue's `snapshot` rebuilt `{ ...item, payload: item.payload }`, which is
  just `{ ...item }`.
- The bridge emitted `tgg:sync-acked` and then `tgg:sync-conflict` for the same
  ack. One `tgg:sync-acked` event now carries `{ id, assetId, conflict }`.
- The rest of the ack path holds: unposted acks are refused, the 30 s window
  prevents duplicate posts, and conflict output stays advisory.

### Tasks completed

- **W4-38** — Export checksum manifest. New `src/integrations/integrity.js`
  provides `canonicalJSON` (sorted keys, JSON undefined/array rules),
  `sha256Hex`, `integrityManifest` (hash over the document without its own
  manifest) and `withIntegrity` (non-mutating). `exportProjectFile` stamps the
  project document before download, and `exportLibraryPack` stamps every library
  pack. Both export paths become async; the project callers await them. Failures
  were only partly reported: a hashing rejection in `exportProjectFile` had no
  catch, and the Settings library toast ignored `res.ok`. B39 fixes both.

### Files created

- `src/integrations/integrity.js` — canonical form, SHA-256, manifest helpers.
- `test/program-wave38.test.js` — 6 tests (canonical form, SHA-256 vector, manifest
  shape, key-order stability, non-mutating re-stamp, injected digest).

### Files modified

- `src/assets/sync-queue.js`, `src/integrations/tgg.js`, `test/program-wave36.test.js`
  — review clean-up.
- `src/assets/io.js`, `src/assets/library.js`, `src/ui/settings.js`,
  `src/ui/shell.js` — integrity stamping and awaited export toasts.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 38 tests | **6/6 passed** |
| Focused (waves 35–38) | **24/24 passed** |
| Full `node --test` | **343/343 passed** (337 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-Mo27aldx.js` **1,589.30 kB / 500.09 kB gzip** (1,590,982 bytes), SHA-256 `8f83afe52e6803fa552647eb3715b16168603ff513f5140b7bda75e418393e6b`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +764 bytes raw / +0.31 kB gzip versus B37 |
| Browser — project export | Settings → **Export project file** produced a 5,501,120-byte file (`tgg-creative-universe` v1, 14 top-level keys) carrying `integrity { algorithm: 'sha256', version: 1, bytes: 5,413,175, hash: 'dcab6116…' }` |
| Browser — manifest verification | Recomputing SHA-256 over the canonical document (keys sorted, manifest excluded) in the page matched the stored hash exactly and the canonical byte count matched `bytes` |
| Browser — library export | **not exercised**: the library pack path is covered by code inspection only (no assets were added); project export and shared helper tests cover the stamping code |
| Task-plan structure | 250 rows, **121 done / 0 partial / 129 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The manifest is embedded in the document, so there is one download and no
  sidecar to lose; it describes that document only, not a multi-file bundle.
- Hashing is async because `crypto.subtle` is; a caller that cannot await
  (the old sync `exportProjectFile`) had to become async. Both project-export UI
  call sites await it and show failure toasts; the Settings library export did
  not yet respect `res.ok`, corrected in B39.
- Project export size grew by the manifest (~180 bytes) and the canonical pass
  costs one serialisation of a ~5 MB document on export; acceptable for an
  explicit download.
- Verification is not enforced on import yet (W4-39); an edited file still loads,
  with its stale manifest intact.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B37 — 2026-11-21 — Ack-gated flush + Wave 36 (W4-35 conflict metadata)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Queue hardening

B36's flush removed an entry as soon as `postMessage` did not throw, which is not
delivery, and two `ready` handshakes could overlap two flushes. Now:

- `flushSyncQueue` keeps one in-flight run per queue in a `WeakMap`, so concurrent
  callers await the same promise and `post` never runs twice for an entry.
- An entry posted to a host stays queued with `sentAt` and `attempts`, and only a
  `tgg:bridge-delivery-ack` naming its id removes it. Entries inside the 30 s ack
  window are skipped; older ones are re-posted and counted.
- `ack()` refuses an entry with no `sentAt` (`not-sent`), so a stray message
  cannot delete work the host never received, and reports `missing` otherwise.
- Entries can be enqueued with a caller id and conflict `meta`; both survive a
  reload.

### Tasks completed

- **W4-35** — Conflict-resolution metadata. Exports carry
  `{ assetId, revision, baseRevision, at }`; the schema validates the stamp and
  drops an invalid one without rejecting the export. `src/assets/conflict.js`
  classifies revisions as `same`, `local-newer`, `host-newer`, `diverged` or
  `unknown`, and `resolveConflict` maps a policy (`manual` default,
  `prefer-local`, `prefer-host`) to `send`, `receive` or `ask`. The bridge listens
  for delivery acks, records the host revision, emits `tgg:sync-acked` with the
  classification and `tgg:sync-conflict` when the host is newer or diverged.

### Files created

- `src/assets/conflict.js` — stamp, comparison, policy resolution.
- `test/program-wave36.test.js` — 5 tests (single-flight, ack-gated retention,
  ack-window re-post, unposted/unknown ack refusal, id/meta reload).
- `test/program-wave37.test.js` — 6 tests (stamp normalisation, classification,
  default ask, policies, export id/meta through the schema, delivery ack).

### Files modified

- `src/assets/sync-queue.js` — single-flight, `sentAt`, `ack`, `meta`.
- `src/core/contracts.js` — `BRIDGE_DELIVERY_ACK`.
- `src/integrations/bridge-schema.js` — export `id`/`meta`, `readDeliveryAck`.
- `src/integrations/tgg.js` — export ids and stamps, ack listener, conflict events.
- `test/program-wave35.test.js` — expectations follow ack-gated retention.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 36 tests | **5/5 passed** |
| Wave 37 tests | **6/6 passed** |
| Focused (waves 35–37) | **18/18 passed** |
| Full `node --test` | **337/337 passed** (326 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-Bg5sYEMV.js` **1,588.54 kB / 499.78 kB gzip** (1,590,218 bytes), SHA-256 `573b96b4199c76cf7bcd83d61de7a27d5deaa158633308e7b34d72a7c959cc2d`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +4,533 bytes raw / +1.16 kB gzip versus B36 |
| Browser — queue entry | App boots; Settings → TGG systems → **Send film cue sheet** queued one entry with `id: export-mwq9td0m-mgf1mw`, `kind: daw-cuesheet`, `sentAt: null` and `meta { assetId: daw-cuesheet, revision: 1795257251878, baseRevision: null, at: … }` |
| Browser — ack before posting | A `tgg:bridge-delivery-ack` for that id left the queue at **1** entry, confirming the `not-sent` guard |
| Browser — flush and ack removal | **not exercised**: no host window was available to post to, so `sentAt` could not be set through the UI; covered by the injected-`post` unit tests |
| Task-plan structure | 250 rows, **120 done / 0 partial / 130 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Revisions default to the export timestamp because the project has no revision
  counter; a real host will normally pass its own revision. `baseRevision` stays
  `null` unless a caller knows the revision it replaces, which classifies such
  pairs as `diverged` rather than guessing.
- The ack listener accepts a delivery ack from any window: the export id is
  unguessable and only posted to the host, but a same-origin frame that observes
  the queue could ack. Tightening it needs the handshake to remember which
  windows received exports; that is not built.
- An entry is removed on ack even when the classification says the host is newer;
  the conflict event is advisory and no revision is overwritten by the studio.
- Re-post after the ack window can duplicate a delivery the host accepted but did
  not acknowledge; the host should treat `id` as idempotent.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B36 — 2026-11-21 — Retry review + Wave 35 (W4-34 offline sync queue)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- `withRetry` accepted an `onRetry` callback that nothing in the app used; it was
  only there for the test that watched the waits. The test already records the
  sleeps, so the hook is gone and the retry body is one `await
  sleep(backoffDelay(...))`.
- The rest of the layer holds up: one `classifyApiError` call per failure, a
  bounded retryable set, injected clock and sleep, and a single provider caller.
  Backoff is not tuned per endpoint yet and there is no abort/cancel signal;
  both are deliberate until a caller needs them.

### Tasks completed

- **W4-34** — Offline asset-sync queue. `src/assets/sync-queue.js` stores bridge
  exports that no host received in `tggcu:sync-queue:v1` (bounded to 20, oldest
  dropped, invalid entries ignored), giving each entry an id, timestamp, kind
  and attempt count. `sendAssetToTGG` now returns `{ queued: true }` and the
  Settings toast says so. A handshake reaching `ready` calls `flushSyncQueue`,
  which re-posts in order, removes delivered entries and counts attempts on the
  rest; a throwing or refusing host keeps its entry.

### Files created

- `src/assets/sync-queue.js` — queue factory, app queue, flush helper.
- `test/program-wave35.test.js` — 7 tests (enqueue shape, cap, corrupt store,
  persistence, partial flush, throwing post, default limit).

### Files modified

- `src/ai/retry.js`, `test/program-wave34.test.js` — review clean-up.
- `src/integrations/tgg.js` — `bridgeTargets`/`postToTargets`, queue on no host,
  flush on ready.
- `src/ui/settings.js` — queued toast.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 35 tests | **7/7 passed** |
| Focused (queues, retry, rate limits, wave 30 bridge, wave 25 assets) | **40/40 passed** |
| Full `node --test` | **326/326 passed** (319 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-C0wwmUdG.js` **1,585.00 kB / 498.62 kB gzip** (1,585,685 bytes), SHA-256 `2f3fb802513431240a63638718b9354e66f3e7a820061a356b7c675896f40631`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +432 bytes raw / +0.61 kB gzip versus B35 |
| Browser — queued cue sheet | Settings → TGG systems → **Send film cue sheet** with no host: toast “Cue sheet queued; it will be sent on the next handshake.”, `tggcu:sync-queue:v1` held one `daw-cuesheet` export envelope with `attempts: 0` (probe key removed afterwards) |
| Browser — flush on handshake | **not exercised**: needs a host page that completes the handshake; flush behaviour is covered by the injected-`post` unit tests |
| Task-plan structure | 250 rows, **119 done / 0 partial / 131 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The queue stores the export envelope, not a re-derivable recipe: a host that
  changes contract between queueing and flushing may reject it, and the entry
  then stays with an incremented attempt count rather than being mutated.
- There is no expiry or manual “drop queued export” control yet; the 20-entry cap
  evicts the oldest. A Settings view of the queue is still unbuilt (W4-31 area).
- Flushing runs on every `ready` handshake and is not debounced, but it is
  sequential and a single handshake cannot interleave two flushes through the
  same queue instance.
- No commit, push or deploy; frozen checkpoint and working artifact were only
  hashed.

## Batch B35 — 2026-11-21 — Review clean-up + Wave 34 (W4-41 retry and backoff)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- **One 429 block, not two.** B34's `rateLimited()` blocked the provider and the
  `complete()` gate called it again with the remaining time, extending the pause
  by the scheduling drift. `rateLimitError(waitMs)` now only builds the coded
  error; `httpError()` is the single place that calls `rateLimiter.block()`, and
  the gate throws the pure error.
- `requestCompletion()` repeated the local-provider check that `complete()`
  already performs; the inner one was unreachable through the only caller and is
  gone.
- `withRetry()` ended with a dead `return undefined` after a loop that always
  returns or throws.
- The storage unification was reviewed again: one `wrap()` factory, one probe,
  one per-identity resolver — nothing else was removable.

### Tasks completed

- **W4-41** — API retry and backoff. `src/ai/retry.js` exports
  `backoffDelay(attempt, …)` (exponential from `RETRY_BASE_MS` 400 ms, capped at
  `RETRY_MAX_MS` 8 s, ±25 % jitter) and `withRetry(fn, …)` with injectable
  `sleep`/`random`/`onRetry`. Only `api.timeout`, `api.network` and `api.server`
  retry; auth, quota, bad request, not found and config fail immediately, and
  `api.rate-limit` is left to the W4-40 cooldown. `complete()` runs the provider
  call through three attempts; `app.ai.retryBaseMs` lets tests drive delays to 0.

### Files created

- `src/ai/retry.js` — constants, backoff, retry loop.
- `test/program-wave34.test.js` — 6 tests (backoff growth/cap/jitter, transient
  retry with recorded waits, permanent failures, rate limit not retried, attempt
  exhaustion, provider-level retry and non-retry paths).

### Files modified

- `src/ai/providers.js` — single 429 block site, retry wrapper, local check.
- `test/program-wave33.test.js` — zero-delay retry base in the 500 test.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 34 tests | **6/6 passed** |
| Wave 33 rate-limit tests after the clean-up | **5/5 passed** |
| Focused (waves 31, 33, 34) | **19/19 passed** |
| Full `node --test` | **319/319 passed** (312 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DqgvvQy6.js` **1,583.57 kB / 498.01 kB gzip** (1,585,253 bytes), SHA-256 `9cfc6cf76e88d94a7657d0e4c2d74e085c99112140b72e7106fa28098a979544`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +702 bytes raw / +0.32 kB gzip versus B34 |
| Task-plan structure | 250 rows, **118 done / 0 partial / 132 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- A retry re-sends the prompt. That is acceptable for transient transport or
  server failures, but it can duplicate a billable generation; the module doc
  says so, and a caller that must not duplicate work can catch the error itself.
- Attempts are fixed at three; delaying them is tunable only through the internal
  `retryBaseMs` test hook, deliberately not a user setting yet.
- Rate limits are never retried here even when the cooldown is short: W4-40's
  gate already fails fast and the caller sees `retryAfterMs`.
- No browser run: no UI or boot path changed; the provider path is covered by the
  stubbed-fetch tests.
- Next unblocked branch: W4-34 offline asset-sync queue, W4-31 settings panel, or
  W4-22 auth-scoping contract.

## Batch B34 — 2026-11-21 — Storage unification + Wave 33 (W4-40 rate limits)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Storage unification

`createStorage()` and the shared `storage` each carried their own copy of
get/set/remove/readJSON/writeJSON. Both now build on one `wrap(getStore,
isPersistent)` factory: `createStorage` closes over its backend, the shared store
closes over the per-identity `resolve()`, and the method bodies — including the
write catch and JSON fallback — exist once.

### Review of the storage layer

- The probe writes and removes one key; a backend without `removeItem` (the test
  harness) still passes and merely keeps the probe key.
- `resolve()` only re-probes when the `localStorage` identity changes, so a
  normal browser probes once and a harness that swaps stores per setup is
  picked up.
- `memoryStorage` keeps the Storage-shaped `key`/`length` helpers because they
  are the documented backend contract, not because the studio uses them.
Nothing further was removable without losing the fallback or the harness
compatibility that B33 had to fix.

### Tasks completed

- **W4-40** — API rate-limit handling. `src/ai/rate-limit.js` adds
  `parseRetryAfter` (seconds or HTTP date, negative/invalid ignored, capped at
  `RATE_LIMIT_MAX_MS` = fifteen minutes), `createRateLimiter` with per-provider
  cooldowns and the shared `rateLimiter`. Providers turn a 429 into
  `api.rate-limit` with `retryAfterMs` and pause only that provider
  (`RATE_LIMIT_DEFAULT_MS` 30 s when no header is present); `complete()` fails
  fast while paused without touching the network. Retry/backoff stays in W4-41.

### Files created

- `src/ai/rate-limit.js` — parser, limiter, shared instance.
- `test/program-wave33.test.js` — 5 tests (Retry-After forms and bounds,
  per-provider expiry, 429 with and without the header, non-429 untouched and a
  successful call).

### Files modified

- `src/core/storage.js` — one wrapper implementation.
- `src/ai/providers.js` — `httpError`/`rateLimited` helpers, gate in `complete`.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 33 tests | **5/5 passed** |
| Wave 32 storage tests after unification | **6/6 passed** |
| Preferences regressions (waves 16–17) | **passed** |
| Focused (waves 31–33 + preferences) | **33/33 passed** |
| Full `node --test` | **312/312 passed** (307 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CMOYpTe8.js` **1,582.87 kB / 497.69 kB gzip** (1,584,551 bytes), SHA-256 `ae923473e0fc386e7056c739e91ed6ebc0252b4db723282cbc8c26d4ab9f99f4`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +810 bytes raw / +0.31 kB gzip versus B33 |
| Task-plan structure | 250 rows, **117 done / 0 partial / 133 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The cooldown lives in memory only: a reload forgets it. That is deliberate until
  W4-41 decides how retries and persisted backoff should behave.
- A 429 on a streaming or proxied endpoint is treated the same as a direct
  provider call; the proxy owns its own upstream limits.
- Tests stub `globalThis.fetch` and restore it, and clear both `app.ai` and the
  limiter afterwards. The suite is slower with the fetch mocks (undici teardown)
  but passes.
- No browser run this batch: no UI or boot path changed, and the provider path is
  covered by the stubbed-fetch tests.
- Next unblocked branch: W4-41 retry and backoff (depends on W4-40), W4-34
  offline asset-sync queue (depends on W4-23), or W4-31 settings panel.

## Batch B33 — 2026-11-21 — W4-42 clean-up + Wave 32 (W4-23 storage abstraction)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

The taxonomy carried three things nothing read: `ok: false` on classified
results, `name: 'ApiError'` and a stored `retryable` (plus its override option)
on thrown errors. Retryability is now derived once in `classifyApiError`, thrown
errors carry only `code` and `status`, and the unused `response.status` lookup is
gone. Tests assert the same classification results through the classifier.

### Tasks completed

- **W4-23** — storage abstraction. `src/core/storage.js` defines `browserStorage()`
  (write-probed localStorage), `memoryStorage()`, `createStorage(backend)` with a
  `persistent` flag, and the shared `storage` with `get`/`set`/`remove`/`readJSON`/
  `writeJSON`. Preferences, the project autosave and the bridge hint now use it;
  a failed write is an honest `Save failed: Device storage is unavailable or full.`
  instead of an uncaught throw, and the memory fallback keeps a storage-less
  browser usable.

### Files created

- `src/core/storage.js` — backends, wrapper, shared lazy store.
- `test/program-wave32.test.js` — 6 tests (memory backend semantics, JSON
  round-trip and fallbacks, failing/full backend, no-localStorage fallback,
  preference round-trip, autosave read path).

### Files modified

- `src/core/project.js` — autosave write/read through storage.
- `src/core/state.js` — preferences and AI prefs through storage.
- `src/integrations/tgg.js` — bridge hint through storage.
- `src/ai/api-errors.js` — trimmed classifier and error shape.
- `test/program-wave31.test.js` — classifier-based retry assertion.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 32 tests | **6/6 passed** |
| Wave 31 tests after the trim | **7/7 passed** |
| Preferences regressions (waves 16–17) | **passed** |
| Full `node --test` | **307/307 passed** (301 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CRexFxck.js` **1,582.06 kB / 497.38 kB gzip** (1,583,741 bytes), SHA-256 `38ddb4902063c640a5526cbd3a999da4d6f066fe170be0bdb30f30e49d290bc7`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +472 bytes raw / +0.32 kB gzip versus B32 |
| Browser, boot + storage | Dev server: app booted, Settings opened, `localStorage` held `tggcu:autosave:v1` and `tggcu:settings:v1` written through the new layer, and the probe key was cleaned up |
| Task-plan structure | 250 rows, **116 done / 0 partial / 134 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The shared store re-probes when `localStorage` changes identity. The first
  version cached the backend at import time, which broke the test harness: it
  installs a fresh localStorage per `setupStudio()`, so writes landed in the old
  store. That regression showed up as the wave 16/17 preference tests failing and
  is why the resolution is per-backend, not once per module.
- The memory fallback is shared across calls, so preferences still round-trip in
  a storage-less environment for the life of the page.
- `saveLocal()` needs a live scene graph; the node test covers the autosave read
  path and key handling, and the browser run confirms a real write.
- IndexedDB asset-library storage was left alone; W4-23 is about the key/value
  layer, and the library has its own transaction model.
- Next unblocked branch: W4-34 offline asset-sync queue and W4-40 rate-limit
  handling (with W4-41 backoff) both open via W4-23; W4-31 settings panel opens
  three rows too.

## Batch B32 — 2026-11-21 — W4-28 clean-up + Wave 31 (W4-42 API error taxonomy)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

`bridgeError()` was only called by `reportBridgeError()` and the tests, and
`reportBridgeError()` returned an `at` timestamp that no caller read. Both are
gone: reporting now resolves the code, reason and default message in one place,
records the diagnostic and returns `{ ok, code, message }`. The tests assert the
same behaviour through `reportBridgeError` with an injected recorder, so nothing
is left untested.

### Tasks completed

- **W4-42** — API error taxonomy. `src/ai/api-errors.js` defines eleven codes
  *(B33 dropped the unused `ok`/`name`/`retryable` fields and the retryable
  override; the classifier derives it)*,
  `apiCodeForStatus()` (400/409/413/415/422 bad request, 401 auth, 402 quota, 403
  forbidden, 404 not found, 408 timeout, 429 rate limit, 5xx server),
  `apiError()` for thrown coded errors and `classifyApiError()` for caught ones.
  Aborts and `ETIMEDOUT` classify as timeout, `TypeError`/"failed to fetch" as
  network. Rate limit, timeout, network and server are retryable. Proxy, Google
  and TGG provider calls now throw coded errors; configuration problems are
  `api.config`; `testConnection()` returns `{ code, retryable }` and Settings
  appends the code to the failure toast.

### Files created

- `src/ai/api-errors.js` — codes, status mapping, builder, classifier.
- `test/program-wave31.test.js` — 7 tests (status table, retryability, thrown
  error shape, abort/network shapes, precedence, coded config failure through
  `complete`/`testConnection`, local provider still ready).

### Files modified

- `src/integrations/bridge-errors.js` — merged `bridgeError` into reporting.
- `src/ai/providers.js` — coded provider failures and classified test result.
- `src/ui/settings.js` — failure toast includes the code.
- `test/program-wave30.test.js` — asserts through `reportBridgeError`.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 31 tests | **7/7 passed** |
| Wave 30 tests | **5/5 passed** |
| Focused (waves 28–31 + contract) | **28/28 passed** |
| Full `node --test` | **301/301 passed** (294 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-C29gqHXv.js` **1,581.59 kB / 497.06 kB gzip** (1,583,269 bytes), SHA-256 `4b8bb29ef9a9d78ac2655c7e3af0e223775e92ad500a46cb2fa51753a5ce2d15`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,958 bytes raw / +0.78 kB gzip versus B31 |
| Task-plan structure | 250 rows, **115 done / 0 partial / 135 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Classification is by code, then HTTP status, then error shape; message text is
  only inspected for the two fetch failures browsers word consistently.
  Provider-specific error bodies stay in the message, not the code.
- Quota is not retryable: a 402 means the account needs attention, and a retry
  loop would only burn calls. W4-40/W4-41 can build delay and backoff on top of
  the retryable flag.
- `classifyApiError` returns a plain object rather than an Error so callers can
  pass it into a toast or diagnostics without stack noise.
- No browser run this batch: the visible change is a code suffix in an existing
  failure toast; the classification and provider paths are covered by node tests.
- Next unblocked branch: W4-31 integration settings panel, W4-23 storage
  abstraction, or W4-40 rate-limit handling (with W4-41 backoff).

## Batch B31 — 2026-11-21 — W4-27 clean-up + Wave 30 (W4-28 bridge error reporting)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

`bridgeExport` had been declared on the manifest's bridge service and re-exported
from `tgg.js`, but no host or studio path consumes it: hosts receive exports, they
do not build ours. The manifest entry and the re-export are gone; `tgg.js` keeps
importing the builder for `sendAssetToTGG`, and the test now asserts the builder
stays internal. `studio.bridgeVersion` in the hello was kept deliberately — it is
the only place a host that never fetches the manifest learns the event version.

### Tasks completed

- **W4-28** — bridge error reporting. `src/integrations/bridge-errors.js` defines
  thirteen stable codes and `bridgeError()`/`reportBridgeError()` *(B32 folded the
  standalone `bridgeError` into `reportBridgeError`)*, which writes
  one bounded `kind: 'bridge'` diagnostic (`code: message`) through an injectable
  recorder. Schema and handshake rejections now carry `code`; the handshake
  controller returns `bridge.source`, `bridge.idle` or the schema code. The studio
  reports a handshake timeout or no-host result, a bad ack from a window we
  actually posted to, and an invalid export — while a stray window stays silent
  so it cannot fill the log. The Settings cue-sheet action now shows the export
  failure instead of a success toast.

### Files created

- `src/integrations/bridge-errors.js` — codes, defaults, reporting.
- `test/program-wave30.test.js` — 5 tests (code defaults, single-report contract,
  schema codes per rejection class, handshake rejection codes, no-host logging
  through the real diagnostics log).

### Files modified

- `src/integrations/bridge-schema.js` — coded failures on every rejection.
- `src/integrations/bridge-handshake.js` — coded accept/ack failures.
- `src/integrations/tgg.js` — change reporting, listener filtering, export report.
- `src/integrations/manifest.js` — `bridgeExport` removed from exports.
- `src/ui/settings.js` — cue-sheet result toast.
- `test/program-wave29.test.js` — builder-internal assertion.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 30 tests | **5/5 passed** |
| Focused (waves 25–30 + contract) | **50/50 passed** |
| Full `node --test` | **294/294 passed** (289 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DEuGoId_.js` **1,579.63 kB / 496.28 kB gzip** (1,581,311 bytes), SHA-256 `b11314f86dda6ee52af46d25140735af88e1121ceeba64744071cf21217fa7de`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,882 bytes raw / +0.54 kB gzip versus B30 |
| Task-plan structure | 250 rows, **114 done / 0 partial / 136 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Reporting happens at the three decision points, not inside the schema: schema
  readers stay pure and return codes, so tests and adapters can classify failures
  without writing diagnostics.
- A malformed ack from a posted host logs one line per message. The log is capped
  at 50 events, so a misbehaving host cannot grow it beyond that, but a chatty
  broken host can still displace older entries.
- The `bridge.source` and `bridge.idle` codes are deliberately excluded from
  reporting; the codes still exist for callers that want to count them.
- No browser run this batch: the changed runtime paths (diagnostics line, toast)
  are covered by the node tests; the handshake UI itself is unchanged.
- Next unblocked branch: W4-42 API error taxonomy (depends on W4-28), W4-31
  integration settings panel, or W4-23 storage abstraction.

## Batch B30 — 2026-11-21 — Health doc correction + Wave 29 (W4-27 event versioning)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Docs correction

`docs/INTEGRATION.md` still listed a `coverage` field that B29 removed from the
health report. The section now matches the real shape — `status` + `counts`,
`checkedAt`, `version`, `protocol`, `services[]`, `formats[]`, `bridge`,
`issues[]` — and says that adapter coverage problems appear as `service.adapter`
issues rather than a separate field.

### Tasks completed

- **W4-27** — bridge event versioning. `BRIDGE_EVENT_VERSION` (1) is stamped on
every export by a new `bridgeExport(payload, { at })` builder, used by
  `sendAssetToTGG`. `readBridgeMessage` treats a versionless export as version 1
  (documents written before this task), rejects a newer version with
  `Bridge event version N is not supported; this studio speaks 1.` and rejects
  non-integer or below-1 values. `INTEGRATION_MANIFEST.bridge.version` advertises
  it, the hello carries `studio.bridgeVersion`, and `bridgeExport` joins the
  declared bridge exports. The handshake keeps its own `BRIDGE_PROTOCOL_VERSION`,
  versioned independently.

### Files created

- `test/program-wave29.test.js` — 6 tests (builder stamping, legacy version, newer
  version rejection, unusable versions, manifest/hello advertisement and protocol
  independence, payload bound unaffected).

### Files modified

- `src/core/contracts.js` — `BRIDGE_EVENT_VERSION`.
- `src/integrations/bridge-schema.js` — version gate, `bridgeExport` builder.
- `src/integrations/tgg.js` — builder use and re-export.
- `src/integrations/manifest.js` — `bridge.version`, `studio.bridgeVersion`,
  `bridgeExport` declared.
- `docs/INTEGRATION.md`, `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 29 tests | **6/6 passed** |
| Focused (waves 25–29 + contract) | **33/33 passed** |
| Full `node --test` | **289/289 passed** (283 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-TAU-K4Dw.js` **1,577.75 kB / 495.74 kB gzip** (1,579,429 bytes), SHA-256 `e4beb6dfed9cfd89f7b56e35bd79f08fd7f2d8adbb8c6caa249d0d01fe314326`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +461 bytes raw / +0.14 kB gzip versus B29 |
| Task-plan structure | 250 rows, **113 done / 0 partial / 137 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- A versionless export is accepted deliberately: hosts and saved flows written
  against B26/B27 must keep working, and treating absence as 1 is the only
  non-breaking reading. Newer versions fail closed.
- The hello advertises `bridgeVersion` but does not validate the host's copy; the
  host decides whether it can read our events. Only our own outbound events are
  gated.
- No browser run this batch: the change is message shape, covered by schema tests;
  the handshake UI path was unchanged from B29.
- Next unblocked branch: W4-28 bridge error reporting, then W4-42 API error
  taxonomy (which depends on W4-28).

## Batch B29 — 2026-11-21 — Review clean-up + Wave 28 (W4-30 diagnostics report)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review clean-up

- `measurePayload()` in `bridge-schema.js` existed to return `{ ok, chars }`, but
  nothing consumed `chars` and the non-string branch was unreachable for an
  object payload. The check is now inline in `readExport`: one `JSON.stringify`
  inside `try`, a length comparison and a rejection reason. `payloadChars` is gone
  from the accepted export shape and from its test.
- `integrationHealth().coverage` duplicated the `service.adapter` issues, so the
  field and its two test assertions were removed. `adapterCoverage()` still runs
  and still produces the issues; nothing was lost.

### Tasks completed

- **W4-30** — integration diagnostics report. `src/integrations/diagnostics-report.js`
  serialises one shareable document: `reportVersion` 1, `app`, `at`, the full
  health report under `integration`, the bounded session log and caller context.
  Credential-named keys (`key`, `apiKey`, `token`, `secret`, `password`,
  `authorization`, `credential`, `bearer`, `passphrase`) are replaced with
  `[redacted]` recursively through objects and arrays (depth 4, fifty items).
  The document is bounded to `maxChars` (64 KiB default) by dropping the oldest
  events and reporting `eventsTruncated`; if health alone exceeds the budget the
  result keeps status, counts and issues, drops events and sets `oversized: true`.
  Settings **Copy report** / **Download report** now use it instead of hand-built
  JSON.

### Files created

- `src/integrations/diagnostics-report.js` — redaction, report and budget.
- `test/program-wave28.test.js` — 6 tests (document shape, recursive redaction,
  event trimming to budget, oversized fallback, injected health, default budget).

### Files modified

- `src/integrations/bridge-schema.js` — inline payload check.
- `src/integrations/health.js` — `coverage` removed.
- `src/ui/settings.js` — report builder uses the shared module.
- `test/program-wave26.test.js`, `test/program-wave27.test.js` — matching test trims.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 26 tests | **8/8 passed** |
| Wave 27 tests | **9/9 passed** |
| Wave 28 tests | **6/6 passed** |
| Focused (waves 25–28 + diagnostics) | **36/36 passed** |
| Full `node --test` | **283/283 passed** (277 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DfnnVJE1.js` **1,577.29 kB / 495.60 kB gzip** (1,578,968 bytes), SHA-256 `ea4ac12a52ca982a464547657ab417dd668a0bc33604f5e768884407916526e8`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +709 bytes raw / +0.32 kB gzip versus B28 |
| Browser, report copy | Intercepted the clipboard on the dev server, opened Settings → Diagnostics and pressed **Copy report**: 5,385 characters, `reportVersion` 1, `integration.status` `ok`, 12 services, 0 events, no `oversized`, toast `Diagnostics report copied.` |
| Task-plan structure | 250 rows, **112 done / 0 partial / 138 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Redaction is by key name, not by value pattern: a secret pasted into a free-text
  field still ships. The report says so by redacting only named credential slots;
  scanning every string would mangle project names and paths.
- The budget is a character count on pretty-printed JSON, and the reduced
  `oversized` document is small but not guaranteed to fit a caller-supplied
  budget below its own size; it is returned intact rather than truncated.
- Health is injected in tests, so the report path needs no window; the browser
  run above exercised the default `integrationHealth()` call.
- Next unblocked branch: W4-27 event versioning, W4-28 bridge error reporting and
  W4-42 API error taxonomy (after W4-28) are available.

## Batch B28 — 2026-11-21 — Export payload bound + Wave 27 (W4-29 integration health)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review finding and fix

B27 claimed the schema bounded everything that reaches state, but the export
payload was passed through untouched — only its `kind` was clamped. The export
reader now measures `JSON.stringify(payload)` and rejects anything above
`BRIDGE_LIMITS.payloadChars` (262,144 characters), and rejects a payload that
cannot be serialised (cycles, BigInt). A rejected export makes `sendAssetToTGG`
return `{ ok: false, reason }` instead of posting. A test covers the oversized,
allowed and cyclic cases and asserts the reported `payloadChars`.

### Task choice

W4-31 would unblock three rows, but the Settings panel already carries bridge
status, handshake, asset discovery and cue-sheet actions, so delivering it now
would mostly rename existing UI. W4-29 was the highest-value genuine gap: it is
unblocked (W4-25 done), feeds W4-30 (its other dependency W1-08 is done), and
puts service, format and bridge health in one report for the panel and
diagnostics.

### Tasks completed

- **W4-29** — integration health check. `src/integrations/health.js` returns a
  pure report with `status` (`ok`/`attention`/`degraded`), counts, per-service
  module/export/adapter rows, every format's id/version/media type, bridge state
  (availability, handshake state, host summary, elapsed ms, ten-minute
  `stale`), `adapterCoverage()` problems and coded issues with severities.
  Errors cover missing adapters, duplicate services, empty export lists and
  unusable formats; a timeout or stale handshake warns; no host at all is
  informational so a standalone studio stays `ok`. `healthSummary()` renders the
  Settings line, which refreshes on `tgg:bridge-handshake`, and the diagnostics
  report embeds the report under `integration`.

### Files created

- `src/integrations/health.js` — health report and summary.
- `test/program-wave27.test.js` — 9 tests (stock manifest, service rows, missing
  adapter, duplicate/empty declarations, unusable format, ready host, stale and
  timeout warnings, standalone info, summary text).

### Files modified

- `src/integrations/bridge-schema.js` — serialised payload limit, `payloadChars`.
- `src/ui/settings.js` — health line and diagnostics `integration` key.
- `test/program-wave26.test.js` — 8 tests (payload bound added).
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Export payload tests | oversized payload rejected with the character limit, small payload accepted with `payloadChars`, cyclic payload rejected as not serialisable |
| Wave 26 tests | **8/8 passed** |
| Wave 27 tests | **9/9 passed** |
| Focused (waves 25–27 + contract + adapters + diagnostics) | **42/42 passed** |
| Full `node --test` | **277/277 passed** (267 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CmeFR_df.js` **1,576.58 kB / 495.28 kB gzip** (1,578,259 bytes), SHA-256 `5fc8cc13c9743d09a492ffe49c56e5c9cf9d8be67fcd28419addcc9af6689a46`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +3,288 bytes raw / +1.07 kB gzip versus B27 |
| Browser, settings panel | Opened Settings → TGG systems on the dev server; the line read `Integration health: ok · 12 services · 12 formats` beside `Handshake idle` |
| Task-plan structure | 250 rows, **111 done / 0 partial / 139 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The payload limit counts UTF-16 characters of the serialised JSON, not UTF-8
  bytes; the reason string says characters so it does not overclaim. Exports the
  studio sends itself (cue sheets, asset metadata) are far below it.
- Health imports `bridgeStatus()` for its default bridge argument; callers can
  inject a report so the module stays testable without a window.
- The health report is intentionally not on the integration manifest: it is
  runtime state, not a stable host API.
- Next unblocked branch: W4-27 event versioning, W4-28 bridge error reporting and
  W4-30 integration diagnostics report (depends on W4-29 and done W1-08) are all
  available.

## Batch B27 — 2026-11-21 — Ack source hardening + Wave 26 (W4-26 bridge schema)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Review finding and fix

The B26 source filter still had one bypass: `accept(data, { source })` skipped
the check whenever `source` was `undefined`, so any future caller that forgot the
option — or passed `{}` — could complete the handshake from any window. The guard
now defaults `source` to `null` and always requires membership in the posted
window list; an unverifiable caller is rejected with the same
`The acknowledgement did not come from a host window.` reason and no state
change. A test now pins the bare and empty-options calls, and the stale-host test
covers both rejection orders (old window → source reason; current window with an
old request id → request-id reason).

### Tasks completed

- **W4-26** — bridge postMessage schema. `src/integrations/bridge-schema.js`
  validates `tgg:bridge-hello`, `tgg:bridge-ack` and the
  `tgg:creative-universe` export envelope, returning a normalised copy or a
  reason. Unknown fields are dropped, strings trimmed and clamped, capability
  lists capped at 16 × 32 characters with duplicates removed, studio lists
  capped at 32, request ids at 128 and export kinds at 48. `readBridgeAck`
  delegates to it (keeping its protocol/identity reasons), `sendAssetToTGG`
  refuses a malformed export rather than posting it, and `readBridgeMessage` is
  re-exported and declared on the bridge service.

### Files created

- `src/integrations/bridge-schema.js` — limits, per-type readers, `readBridgeMessage`.
- `test/program-wave26.test.js` — 7 tests (hello conformance, ack normalisation
  and key set, capability cap, 13 malformed cases, export envelope, request-id
  clamp, manifest/export wiring).

### Files modified

- `src/integrations/bridge-handshake.js` — mandatory source; ack validation
  delegates to the schema.
- `src/integrations/tgg.js` — schema import/re-export, validated export, listener
  unchanged but now source-required end to end.
- `src/integrations/manifest.js` — bridge export list.
- `test/program-wave25.test.js` — 12 tests, all accepts pass a source.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 25 tests | **12/12 passed** (bare `accept(ack)` and `accept(ack, {})` are rejected, state stays `pending`) |
| Wave 26 schema tests | **7/7 passed** |
| Focused (waves 25–26 + contract + adapters + diagnostics) | **32/32 passed** |
| Full `node --test` | **267/267 passed** (259 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-D87GtxFR.js` **1,573.29 kB / 494.21 kB gzip** (1,574,971 bytes), SHA-256 `bc6fcafd354960c6db75118a57eb7f40e9e83d70e392a5d7e8d3cbfaf0c09b68`; CSS unchanged, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +2,191 bytes raw / +0.61 kB gzip versus B26 |
| Browser, spoof attempt | A temporary page framed the studio and had a same-origin sibling frame post a fabricated ack (host `evil-frame`) with the real request id; 300 ms later the panel was still `Handshake pending`. The host then answered 700 ms after the hello and the panel showed `Handshake ready · TGG Test Host 0.9.0 · 3 capabilities` — the spoof never touched state. The temporary page was removed |
| Task-plan structure | 250 rows, **110 done / 0 partial / 140 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The schema validates before the request-id match in `readBridgeAck`, so a
  malformed message from the right host is reported as malformed rather than as
  a handshake mismatch. Protocol reasons stay host-readable.
- Clamping is deliberate over rejecting for host-provided names, versions and
  capabilities: a chatty host keeps working, but nothing unbounded reaches the
  panel or diagnostics. Ids and request ids remain required.
- `readBridgeMessage` is identity-stable through `tgg.js`; the contract test
  proves the manifest export exists.
- Next unblocked branch: W4-27 event versioning, W4-28 bridge error reporting and
  W4-29 integration health check all now depend only on done work.

## Batch B26 — 2026-11-21 — Wave 25 review fix (ack source filtering)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### What changed

- **Source-checked acknowledgements.** `createBridgeHandshake` now records the
  windows that actually accepted the hello (`posted`), and `accept(data, { source })`
  ignores any acknowledgement whose `event.source` is not one of them. Rejected
  messages do not mutate state, clear the pending timer or record an error, so a
  stray frame cannot push the panel into `timeout`/error or cancel a live wait.
  A new `begin` and `reset` clear the target list, so a host from an earlier
  handshake cannot answer a later one. `acceptBridgeMessage(controller, event)`
  forwards `event.data` with `event.source ?? null`, making "no source" fail the
  same check, and the boot listener in `src/integrations/tgg.js` uses it.
- **Removed `bridgeHandshakeStatus`.** Nothing consumed it — the Settings panel
  and diagnostics read `bridgeStatus().handshake` — so the export and its
  manifest declaration were dropped rather than kept as dead API surface.

### Files modified

- `src/integrations/bridge-handshake.js` — posted-window list, source guard,
  `acceptBridgeMessage`.
- `src/integrations/tgg.js` — listener forwards the event source; unused export
  removed.
- `src/integrations/manifest.js` — bridge service export list.
- `test/program-wave25.test.js` — 2 new tests (11 total).
- `docs/INTEGRATION.md`, `docs/PROGRAM-250.md`.

### Verification

| Check | Result |
| --- | --- |
| New source tests | stray window and sourceless event rejected with `The acknowledgement did not come from a host window.`, state stays `pending`, error stays `null`, pending timer uncancelled; the same ack from the posted window becomes `ready` and cancels the timer; after `reset` the old host is ignored and state stays `idle` |
| Wave 25 tests | **11/11 passed** |
| Focused (wave 25 + integration contract + adapters + diagnostics) | **24/24 passed** |
| Full `node --test` | **259/259 passed** (257 before this fix) |
| `npm run build` | exit 0, `dist/assets/index-DMv9rx2a.js` **1,571.10 kB / 493.60 kB gzip** (1,572,780 bytes), SHA-256 `db2c584c7392b1da84ec5282bcf252b52a6bbd74237f241510d2d7bba95a88d6`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Browser, real host | A temporary page framed the studio and answered the hello; the panel showed `Handshake ready · TGG Test Host 0.9.0 · 3 capabilities`, confirming real `event.source` identity matches `window.parent` (the temporary page was removed) |
| Bundle movement | +192 bytes raw / +0.07 kB gzip versus B25 |
| Task-plan structure | 250 rows, **109 done / 0 partial / 141 queued** (review fix, no plan change) |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The guard is identity-based, not origin-based: `event.source` is compared with
  the exact `WindowProxy` objects the hello was posted to (`window.parent`,
  `window.opener`). Hosts behind a proxy that re-posts messages will not be
  recognised; that is intentional until a signed handshake lands (W4-38).
- Direct controller calls without a `source` option still accept a valid ack, so
  the pure state-machine tests and non-DOM embedders keep working; the browser
  listener always supplies a source. *(Superseded by B27: a source is now
  mandatory.)*
- No plan task was added or completed by this fix; totals stay 109/0/141.

## Batch B25 — 2026-11-21 — Wave 25 (W4-25 bridge manifest handshake)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Why this task

W4-25 was the highest-value unblocked task: its only dependency (W4-04) is
done, it sits on the release-gating path (W4-50), and it unblocks the largest
queued branch in the plan — W4-26/27/28/29/31/45 plus their dependents
(host detection, capability handshake, settings panel, diagnostics and health
check).

### Tasks completed

- **W4-25** — bridge manifest handshake. `src/integrations/bridge-handshake.js`
  defines protocol 1 as two validated messages: `tgg:bridge-hello` carries the
  studio's manifest summary (id, version, formats, services, bridge event) with
  a request id, and `tgg:bridge-ack` returns the host identity (required id,
  optional name/version/capabilities). Acknowledgements are rejected explicitly
  for a wrong type, another request's id, a missing/unsupported protocol, a
  missing host block or an empty host id, and the reason is kept on the state
  for the UI. The injectable state machine moves
  `idle → pending → ready | timeout | unavailable`, sends to injected targets,
  arms a 1.5 s timeout and accepts a valid late ack so a stalled main thread
  does not turn a real host into a timeout. `initBridgeHandshake()` binds the
  window listener once at boot, `beginBridgeHandshake()` posts to
  `window.parent`/`window.opener`, `bridgeStatus()` carries the live `handshake`
  report, `tgg:bridge-handshake` updates the Settings panel, and the manifest's
  bridge service lists the new API.

### Files created

- `src/integrations/bridge-handshake.js` — hello builder, ack reader, state
  machine.
- `test/program-wave25.test.js` — 9 tests: hello manifest summary, ack
  normalisation, eight malformed-ack reasons, begin → ready with fake timers and
  target capture, timeout plus late-ack recovery, stale ack after a new begin,
  invalid ack staying pending, unavailable/reset, and the studio export surface
  without a window.

### Files modified

- `src/core/contracts.js` — `BRIDGE_PROTOCOL_VERSION`, `BRIDGE_HELLO`,
  `BRIDGE_ACK`.
- `src/integrations/tgg.js` — controller, listener, begin/status exports,
  handshake in `bridgeStatus`.
- `src/integrations/manifest.js` — declared bridge exports.
- `src/main.js` — bind the handshake listener at boot.
- `src/ui/settings.js` — live host/handshake status, handshake button,
  subscription cleanup on close.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **9/9 passed** |
| Focused wave 25 + integration contract | **13/13 passed** |
| Full `node --test` | **257/257 passed** (248 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-C0DPwNv5.js` **1,570.91 kB / 493.53 kB gzip** (1,572,588 bytes), SHA-256 `9a26511ff1a6221d44d5fde98cec232532d525b3fcca7da6b672fecd5856a9fd`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +3,383 bytes raw / +1.16 kB gzip versus B24; CSS unchanged |
| Browser, host present | A temporary host page framed the studio, answered the hello, and the Settings panel showed `Handshake ready · TGG Test Host 0.9.0 · 3 capabilities`; the host logged `hello … · tgg-creative-universe v0.1.0 · 12 formats`. The harness file was removed afterwards |
| Browser, no host | Loading the studio top-level and pressing the button produced `Handshake unavailable · No host bridge to handshake with.` with the matching toast |
| Browser, console | Only the pre-existing GPU `ReadPixels` warnings, a 404 for a missing static asset and password-field notices |
| Task-plan structure | 250 rows, 50 per workstream, **109 done / 0 partial / 141 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The first browser run exposed a real resilience gap: under the headless
  software renderer the acknowledgement arrived after the 1.5 s deadline, so
  `accept` now completes a timed-out handshake when the ack matches its request
  id. A stale ack is still rejected after a new begin or a reset. Tests cover
  both.
- Protocol 1 is an exact match: newer hosts are rejected with a reason rather
  than half-supported, matching the document-version rule. W4-27 can extend this
  into explicit version ranges when it lands.
- The handshake identifies a host; it does not authenticate it. Origin and
  payload validation remain the host's responsibility (see `INTEGRATION.md`).
- Temporary debug instrumentation added while diagnosing the timeout was
  removed before the build above.
- Next unblocked branch: W4-26 bridge postMessage schema (depends on W4-25),
  W4-29 integration health check, or W4-31 settings panel.

## Batch B24 — 2026-11-21 — Wave 23 fix (one draw-call ceiling)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md` (no task-count change: fix only)
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fix

- **One draw-call limit.** The complexity presets carried their own `drawCalls`
  cap (Showcase 1,200) while `sceneDrawReport` and the draw meter used the
  render profile's budget (cinematic 1,500), so the Performance & complexity
  panel could show two different ceilings for the same frame. Presets now cover
  content only (triangles, meshes, lights, textures); `gradeComplexity` reads
  `drawCallBudget(profile)` from `src/core/draw-budget.js`, and the warning text
  names the profile budget rather than the preset. The panel shows draw calls
  once, on the live meter, instead of twice with different framing.
- **Profile switches refresh the readout.** The complexity panel was built once
  and kept grading against the previous profile after a render-profile change
  (it still said Mobile/320 while the meter said 1,500). It now listens for
  `render:profile` and refreshes both the complexity readout and the draw line.

### Fresh-eyes review

- **Preset `drawCalls` limits deleted** — the fifth limit was the duplicate
  source of truth the fix removes.
- **The duplicate `warning` field removed.** `sceneComplexity` returned both
  `warning` and `warnings`; the UI and diagnostics use `warnings`, so the first
  entry was redundant.
- **`sceneCounts` is no longer exported.** Nothing outside the module used it;
  `sceneComplexity` is the public report.
- **Optional chaining removed from `app.settings?.complexityPreset`** — settings
  always exist by the time a report is requested.

### Files modified

- `src/create/complexity.js` — profile-owned draw-call limit, content-only
  presets, trimmed report.
- `src/ui/modes.js` — single draw-call line, profile-change refresh.
- `test/program-wave23.test.js` — preset shape, profile-owned draw calls and the
  cinematic case.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| Wave 23 tests | **8/8 passed** (new cinematic single-ceiling test) |
| Focused wave 23 + phase 5 + render profiles | **22/22 passed** |
| Full `node --test` | **248/248 passed** |
| `npm run build` | exit 0, `dist/assets/index-BFKtqxz2.js` **1,567.53 kB / 492.37 kB gzip** (1,569,205 bytes), SHA-256 `36ca58cac196d456a2aed7aed9da5ecfba7942fe127149bde94149ffd8a2b578`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +61 bytes raw versus B23; CSS unchanged |
| Browser, desktop | Panel line `Preset: Showcase · desktop profile · worst budget 11% used`; draw line `Draw calls: 1 / 1200` |
| Browser, cinematic | Switching profile re-rendered the panel to `Showcase · cinematic` and the draw line to `Draw calls: 1 / 1500`; `sceneComplexity().metrics.drawCalls.limit === sceneDrawReport().budget` (1,500) |
| Browser, no duplication | Only the live meter lists draw calls in the panel; content metrics are triangles, meshes, lights and textures |
| Task-plan structure | 250 rows, 50 per workstream, **108 done / 0 partial / 142 queued** (unchanged) |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The render profile owns draw-call headroom because it is the actual renderer
  configuration; complexity presets are content targets that may be switched
  independently. A frame therefore has exactly one draw-call ceiling regardless
  of preset.
- Switching to a preset still takes effect immediately; only the draw-call
  ceiling stays pinned to the profile, which is why a Draft scene on a desktop
  profile can still show more draw-call headroom than its content budget seems
  to imply.
- Next studio batch: W2-49 terrain collision metadata once W5-35 exists, or the
  W5 game-side budget work that depends on these reports.

## Batch B23 — 2026-11-21 — Wave 23 (scene complexity presets)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Wave 22

- **Unused `terrainNormalInfo` wrapper removed** together with its
  `textureDataUrlInfo` import; callers that need texture metadata already use
  the material helpers.
- **The pixel bake returned two fields nobody read.** `size` and `step` are gone
  from `terrainNormalPixels`; only `pixels` and `resolution` leave the function.
- **`setTerrainNormalMap` counted the encoded bytes twice,** once for its
  message and again inside `terrainNormalReport`. It now builds the report first
  and reuses its `bytes`.
- **A redundant `mesh.userData.geo = { kind: 'raw' }` write** was dropped from
  the bake: a normal map never changes geometry.
- **`sourceGeometry` had one caller** and is now inlined into
  `terrainHeightSignature`.

### Tasks completed

- **W2-50** — scene complexity budget presets. `src/create/complexity.js` now
  exposes four frozen presets — Showcase (1.5M triangles / 1,200 meshes / 24
  lights / 300 textures / 1,200 draw calls), Production, Mobile and Draft
  preview — with `auto` mapping from the active render profile
  (desktop and cinematic → Showcase, balanced → Production, mobile → Mobile,
  battery → Draft). `sceneCounts` measures the live graph, `gradeComplexity`
  grades every metric pure (ok ≤ 70%, near ≤ 100%, over above) and reports the
  worst one plus a per-metric warning, and draw calls join only when the
  renderer has rendered so an unmeasured metric is omitted instead of reported
  as a passing zero. The Performance & complexity panel has a preset select,
  worst-budget line, per-metric value/limit/percentage lines and warnings; the
  choice persists in `app.settings.complexityPreset`, and the diagnostics export
  gains `complexity`.

### Files created

- `test/program-wave23.test.js` — 7 tests: preset set/profile mapping and
  monotonic limits, auto vs explicit resolution, per-metric grading and exact
  over-budget warning, near/ok thresholds, live counting with preset override,
  persistence with auto fallback, and renderer-only draw-call grading.

### Files modified

- `src/create/complexity.js` — presets, profile mapping, pure grading, measured
  counts, persistence.
- `src/ui/modes.js` — preset select and metric/warning readout.
- `src/ui/settings.js` — `complexity` in the diagnostics report.
- `src/create/terrain-normal.js` — the cuts listed above.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **7/7 passed** |
| Focused wave 22–23 + phase 5 + render profiles | **30/30 passed** |
| Full `node --test` | **247/247 passed** (240 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-fNxGN6ZQ.js` **1,567.47 kB / 492.34 kB gzip** (1,569,144 bytes), SHA-256 `45ecf23f89d70407fe4d4fcfae6e5b2f2ed50b99bfeaaf8fd1cddfa3cbdd8b6d`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +1,818 bytes raw / +0.60 kB gzip versus B22; CSS unchanged |
| Browser, presets | The Create panel offered `Auto (render profile)`, Showcase, Production, Mobile and Draft preview; auto resolved to `Mobile` for the narrow viewport |
| Browser, grading | With a 108-mesh / 171,087-triangle probe scene, Showcase read `11%` worst usage; Draft read `143%` and listed `Triangles exceed the Draft preview budget (171,087/120,000).`, `Meshes are near … (108/150).` and `Draw calls are near … (144/200).` |
| Browser, persistence | Switching presets wrote `complexityPreset` to the settings store and recomputed the readout; returning to `auto` restored the profile preset |
| Browser, console | Only the existing GPU `ReadPixels` stall warnings |
| Task-plan structure | 250 rows, 50 per workstream, **108 done / 0 partial / 142 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Presets grade budgets, they do not throttle rendering: a scene over budget
  still draws, the panel names the failing metric and the operator decides
  whether to reduce terrain, hide objects or switch profile.
- Counts are measured from the live graph and rounded once at the end, so a
  hidden object still counts (visibility is a render choice, not a complexity
  guarantee) and terrain LOD does not shrink the triangle count.
- Draw-call grading needs a rendered frame; before the first frame the metric is
  absent rather than zero, so a headless or freshly loaded scene cannot report
  a misleading pass.
- Next studio batch: W2-49 terrain collision metadata once W5-35 exists, or the
  W5 game-side budget work that depends on these reports.

## Batch B22 — 2026-11-21 — Wave 22 (terrain normal maps)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Wave 21

- **Three copies of the segment clamp.** `generateTerrainHeights`,
  `buildTerrainGeometry`, `createTerrain` and `optimizeTerrainForMobile` each
  repeated `max(8, min(…, round(n / 2) * 2))`. One `evenSegments()` helper now
  owns the rule, so a grid can no longer drift between call sites.
- **The LOD chain was derived twice.** `ensureTerrainLod` built the ratios with a
  forEach + dedupe while `terrainLodReport` rebuilt the same list with a reduce.
  `terrainLodChain(full)` returns the unique `{ ratio, segments }` entries once
  and both callers consume it.
- **Two identical resampling loops.** `buildTerrainLodGeometry` and
  `optimizeTerrainForMobile` walked the same bilinear `(gx / segments)` grid.
  `sampleTerrainHeights(mesh, segments)` is the single sampler.
- **`gaps` renamed to `range`** in the LOD distance code: it holds a camera
  distance, not a list of gaps.

No behaviour changed; the Wave 20–21 suites still pass unchanged.

### Tasks completed

- **W2-48** — terrain normal-map generation. `src/create/terrain-normal.js`
  bakes a tangent-space normal map from the authoritative heightfield by
  central-differencing bilinear height samples, writes it as a real 8-bit RGBA
  PNG data URL (pure-JS stored-deflate encoder, no canvas), and attaches it to
  `material.normalMap` through the normal texture slot. Resolution snaps to
  64² / 128² / 256² (default 128²), strength is the live `normalScale` (0–4),
  and the inspector's Normal map section has resolution, strength, a
  bytes/staleness readout, Generate/Regenerate and Clear. A cheap height
  fingerprint marks the map stale after a sculpt, regenerate or mobile reduce,
  and the bake always reads the LOD base geometry so a reduced display level
  never looks stale. The map persists as `textures.normalMap` plus
  `terrain.normal { resolution, strength, signature }`, and `makeMaterial`
  restores both, so a reload keeps shading and strength. Because it is a
  regular texture slot it is counted by the GLB texture budget and embedded on
  export.

### Files created

- `src/create/terrain-normal.js` — PNG encoder, normal bake, apply/scale/clear,
  staleness report.
- `test/program-wave22.test.js` — 9 tests: neutral flat encoding, X/Z slope
  channels, real PNG structure (IHDR/IDAT/IEND + inflated scanlines), texture
  parser round-trip and determinism, bake/scale/stale/re-bake, reduced-LOD
  staleness exemption, descriptor + `makeMaterial` persistence, clear, and GLB
  texture-budget accounting.

### Files modified

- `src/create/terrain.js` — `evenSegments`, `terrainLodChain`,
  `sampleTerrainHeights`; LOD distance rename.
- `src/create/materials.js` — `terrain.normal` in the descriptor and
  `makeMaterial` restore.
- `src/ui/panels.js` — Normal map inspector section and a `NORMAL` stat.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **9/9 passed** |
| Focused wave 20–22 | **22/22 passed** |
| Full `node --test` | **240/240 passed** (231 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DATYeTRs.js` **1,565.65 kB / 491.74 kB gzip** (1,567,326 bytes), SHA-256 `bef73645a0fb9d056c1e23af85f99bb1b5c6acdbda7d44aae96f5bd6b96b50c8`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +5,732 bytes raw / +2.25 kB gzip versus B21; CSS unchanged |
| Browser, bake | The terrain inspector showed `NORMAL none`, then `Normal map baked at 64×64 · 16 KiB.` and a `64²` stat |
| Browser, autosave | The autosaved descriptor carried `terrain.normal { resolution: 64, strength: 1, signature }` and `textures.normalMap` exactly once |
| Browser, decodability | The stored PNG decoded to `64 × 64` (16,516 bytes) in the page |
| Browser, GLB export | `Exported terrain.glb · 1 mesh · 4,225 verts · 1 texture · 286.9 KiB binary — Textures: 1 embedded · 16 KiB.` |
| Task-plan structure | 250 rows, 50 per workstream, **107 done / 0 partial / 143 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Normal maps are generated from the heightfield, not imported: the PNG is
  deterministic for the same heights, resolution and size. Because the encoder
  emits stored deflate blocks the file is larger than a re-compressed map would
  be (128² ≈ 64 KiB), which is why the ladder stops at 256².
- The encoded map is unit-slope; strength lives in `normalScale`, so sliding
  strength never re-bakes. glTF exports that scale as `normalTexture.scale`.
- Staleness is advisory: the map keeps rendering after an edit and the
  inspector says to regenerate. Nothing is silently discarded.
- Next studio batch: W2-50 scene complexity budget presets, or W2-49 terrain
  collision metadata once W5-35 exists.

## Batch B21 — 2026-11-20 — Wave 21 (terrain LOD, terrain-map export fixes)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fixes to Wave 20

- **Layered terrain maps now appear in the GLB fallback report.** The exporter
  only carries the base carrier map, so every terrain object with additional
  layer maps contributes a `terrain-layers` fallback entry naming the dropped
  maps, plus an export warning. The summary reads e.g. `“Terrain” has 2 layered
  terrain maps but glTF exports one base colour; mid map is not exported.`
- **The shader carrier texture is written once.** `describeMaterial` skips a
  standard texture slot when that data URL is already stored under the terrain
  layer descriptor, so the base map no longer appears in both `textures.map`
  and `terrain.textures.low`.

### Tasks completed

- **W2-47** — terrain distance LOD. Terrain now builds a cached high/medium/low
  chain (ratios 1 / 0.5 / 0.25, minimum 8 segments) sampled from the
  authoritative heightfield and coloured with the same layer thresholds. Auto
  mode picks the level from camera distance every 0.35 s (mid beyond
  `max(8, size × 1.4)`, low beyond `max(24, size × 4)`), near terrain builds no
  chain, and the brush suspends switching. Manual Auto/High/Medium/Low selection
  is available in the inspector with a live triangle/chain readout. Any sculpt,
  smooth, layer, regenerate or mobile-reduce action restores full detail and
  drops the chain; project saves serialize the full-resolution geometry and GLB
  exports swap to full detail before validation and restore the display level
  afterwards.

### Files created

- `test/program-wave21.test.js` — 8 tests: LOD chain/report maths, auto distance
  selection, edit-time full-detail restore, full-resolution save while reduced,
  full-detail GLB export plus display restore, fallback report formatting,
  terrain GLB fallback integration, and single-write descriptor de-duplication.

### Files modified

- `src/create/terrain.js` — reusable layer colouring, LOD chain, auto updates,
  full-detail guards, LOD stats, `initTerrainLod`.
- `src/assets/io.js` — terrain layer fallback/warnings, LOD-to-full export swap,
  full-detail validation.
- `src/assets/glb-report.js` — `terrain-layers` fallback entries.
- `src/create/materials.js` — carrier-map de-duplication in descriptors.
- `src/core/project.js` — serialize the LOD base geometry.
- `src/main.js` — start the LOD frame updater.
- `src/ui/panels.js` — LOD mode select and readout.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **8/8 passed** |
| Focused wave 20–21 + phase 5 terrain + glTF I/O | **31/31 passed** |
| Full `node --test` | **231/231 passed** (223 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DVFt45uW.js` **1,559.94 kB / 489.49 kB gzip** (1,561,594 bytes), SHA-256 `04634887bbdd3c60274f814a5472124dfec706474da0f07cf7944a2494695b7f`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +5,475 bytes raw / +1.80 kB gzip versus B20; CSS unchanged |
| Browser, LOD | On the 64×64 terrain the readout showed `LOD High: 8,192 triangles at 2.3 m · 64² / 32² / 16²`; selecting Low switched the live mesh to 289 vertices / 512 triangles with `94% fewer` |
| Browser, full-detail export | While Low was displayed, the GLB export reported `4,225 verts` (full detail) and left the viewport on Low afterwards |
| Browser, terrain fallback | The same export reported `Textures: 1 embedded · 1 KiB. “Terrain” has 2 layered terrain maps but glTF exports one base colour; mid map is not exported. 1 GLB fallback (1 skipped).` with the warn state |
| Browser, descriptor de-duplication | The autosaved project contained each terrain layer data URL exactly once |
| Task-plan structure | 250 rows, 50 per workstream, **106 done / 0 partial / 144 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- LOD state is runtime-only: it is deliberately not serialized, and saves and
  exports always use the authoritative full-resolution geometry. Auto/manual
  level therefore resets to High after a reload.
- Very small terrains collapse levels because every LOD is clamped to at least 8
  segments; the chain reports unique segment counts only.
- The GLB fallback names dropped maps but the exported GLB still contains no LOD
  levels; a consumer always receives full detail.
- Next studio batch: W2-48 terrain normal-map generation, W2-50 scene complexity
  presets, or W2-49 terrain collision metadata once W5-35 exists.

## Batch B20 — 2026-11-20 — Wave 20 (GLB texture budget, layered terrain)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B19

- **`buildObjectGLB` walked the selection twice for extension data.**
  `validateObject3D(target)` already returns the extension report, so the
  duplicate `assetExtensionReport(target)` call (and its import) is gone.
- **`COMPRESSION_TARGETS` repeated five near-identical objects.** Two shared
  frozen S3TC/ASTC definitions now back the five profile entries, and the
  aggregate report resolves its target once instead of twice.
- **The fallback report exposed an always-true `ok` field and rebuilt a
  filtered array to format its counts.** Both removed; formatting reads the
  stored `converted`/`skipped` counts.
- **Extension entries carried a constant `status: 'used'`.** Removed; the entry
  is now just `{ id, detail }`.

### Tasks completed

- **W2-45** — GLB texture embedding limits. `src/assets/glb-texture-limits.js`
  counts the unique data-URL textures an export will embed (shared images count
  once) and applies per-profile caps: desktop/cinematic 4096 px / 24 MB,
  balanced 2048 px / 16 MB, mobile 1024 px / 12 MB, battery 512 px / 6 MB. The
  cap is passed to `GLTFExporter.maxTextureSize`, oversized maps are reported as
  downscaled, and an export over the encoded-byte budget is refused with the
  offending total. `buildObjectGLB`/`exportGLB` return `textureReport` and the
  export summary prints the embedded count and size.
- **W2-46** — terrain material layers. `src/create/terrain-layers.js` adds four
  optional image maps (base, vegetation, high, rock) blended in the standard
  material shader by the same height/slope thresholds as the baked vertex
  colours, with per-layer tiling, a blank-map fallback to vertex colours and
  disposal of replaced textures. Terrain geometry now carries UVs. The terrain
  inspector has an add/replace/clear row per layer plus a repeat slider; maps,
  tiling, thresholds and height range persist through the material descriptor
  and survive project reload.

### Files created

- `src/assets/glb-texture-limits.js` — unique texture collection, profile caps,
  budget enforcement and summary formatting.
- `src/create/terrain-layers.js` — layer table, default tiling/thresholds,
  shader install/sync and texture lifecycle.
- `test/program-wave20.test.js` — 5 tests: unique-image counting and profile
  caps, report formatting, budget refusal in `buildObjectGLB`, terrain UVs plus
  shader injection and live threshold updates, and map persistence/clearing.

### Files modified

- `src/assets/io.js` — texture report/limit enforcement, exporter
  `maxTextureSize`, profile-aware `exportGLB`, extension reuse, summary.
- `src/create/terrain.js` — terrain-layer imports, UV generation, shader range
  sync, `setTerrainLayerTextures`, texture count in stats.
- `src/create/materials.js` — terrain layer descriptor persistence and restore.
- `src/ui/panels.js` — terrain layer map rows, repeat slider and map count.
- `src/create/texture-compression.js`, `src/assets/glb-report.js`,
  `src/assets/validate.js` — Batch B19 review cleanups.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **5/5 passed** |
| Focused wave 18–20 + phase 5 terrain | **31/31 passed** |
| Full `node --test` | **223/223 passed** (218 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CEtQJB9F.js` **1,554.47 kB / 487.69 kB gzip** (1,556,119 bytes), SHA-256 `4f50a41e4c4f614342f07fbce88eb3973f876b633be94a7a6082c655b906f72f`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +9,103 bytes raw / +3.03 kB gzip versus B19; CSS unchanged |
| Browser, terrain layers | Added editable terrain (64×64, 4,225 verts); the inspector rendered four layer rows and a repeat slider. Uploading a 64×64 checker to the base layer showed a thumbnail, Replace/Clear controls and `Maps 1`; adding a vegetation map showed `Maps 2` |
| Browser, persistence | After a full reload the autosaved terrain restored its base map (`Maps 1`, thumbnail, Replace/Clear) and the layer descriptor stored the map URL |
| Browser, GLB texture report | Exporting the terrain produced `Exported terrain.glb · 1 mesh · 4,225 verts · 1 texture · 228.4 KiB binary Textures: 1 embedded · 1 KiB.` |
| Browser, console | A fresh page load plus a second layer upload produced no console, shader or GL errors; only the existing GPU readPixels performance notices appear in older buffers |
| Task-plan structure | 250 rows, 50 per workstream, **105 done / 0 partial / 145 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The layered terrain shader is a studio feature: GLB exports the standard
  material (base map) because custom shader graphs are not part of glTF. The
  extension/fallback report does not yet flag this as a loss.
- `maxTextureSize` downscaling happens inside `GLTFExporter` and needs a browser
  canvas; the Node tests cover the report, caps and refusal path, not the pixels.
- The texture budget counts encoded data-URL bytes. GLB adds a little JSON and
  chunk overhead on top, so the reported size is a floor for the final file.
- Terrain layer textures are normal colour maps; normal-map generation is W2-48
  and heightfield LOD is W2-47.
- Next studio batch: W2-47 terrain LOD, W2-48 terrain normal-map generation or
  W2-50 scene complexity budget presets.

## Batch B19 — 2026-11-20 — Wave 19 (compression hints, extensions, GLB fallbacks)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B18

- **`gpuTimerSupport` handed the raw WebGL extension object to every caller.**
  The public function now returns only `{ supported, api, reason }`; the internal
  detector keeps the extension for `createGpuTimer`. Hosts and diagnostics can
  no longer serialise or retain a GPU object by accident.
- **`GPU_TIMER_DEFAULTS` was exported but the factory hard-coded 4/30 again.**
  The factory defaults now read the exported constants.
- **`drawCallReport` wrote the same warning sentence twice.** One formula builds
  “exceed” or “are near” from the level.

### Tasks completed

- **W2-42** — texture compression hints. `src/create/texture-compression.js`
  maps the active profile to S3TC/DXT (desktop-class) or ASTC 4×4 (mobile and
  battery), estimates uncompressed vs compressed VRAM from texture dimensions
  and alpha, and warns about non-power-of-two, oversized and unknown-dimension
  maps. `textureCompressionReport` aggregates `textureMemoryReport().slots`; the
  material inspector prints the profile’s format, savings and first warning and
  updates after every texture upload. Advice only — no image is transcoded.
- **W2-43** — validation extension report. `GLTF_EXTENSIONS` and
  `assetExtensionReport` in `src/assets/validate.js` list the
  `KHR_materials_clearcoat`, `KHR_materials_transmission`,
  `KHR_materials_anisotropy`, `KHR_materials_emissive_strength` and
  `KHR_lights_punctual` requirements of a live selection, plus features with no
  glTF representation (custom shaders, point clouds). `validateObject3D` now
  carries the report, GLB exports include it, and `formatExportReport` names the
  required extensions.
- **W2-44** — GLB fallback report. `src/assets/glb-report.js` turns the
  exporter’s shader-graph conversions and skipped objects into a structured
  report (`converted` vs `skipped`, per-object detail, warnings and a one-line
  summary). `buildObjectGLB`/`exportGLB` return it as `fallbackReport` on every
  success and failure path, and `formatExportReport` appends the summary.

### Files created

- `src/create/texture-compression.js` — profile targets, per-texture hints and
  aggregate report.
- `src/assets/glb-report.js` — structured export fallbacks and formatting.
- `test/program-wave19.test.js` — 7 tests: profile targets, hint maths and
  warnings, aggregation from real texture slots, extension detection across
  physical materials/lights/shaders/points, validation integration, fallback
  counts and summaries.

### Files modified

- `src/assets/validate.js` — extension table and report, wired into
  `validateObject3D`.
- `src/assets/io.js` — extension and fallback reports through the GLB path and
  export summary.
- `src/ui/panels.js` — material inspector compression line.
- `src/core/gpu-timer.js`, `src/core/draw-budget.js` — Batch B18 review
  cleanups.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **7/7 passed** |
| Focused wave 18–19 + glTF I/O | **22/22 passed** |
| Full `node --test` | **218/218 passed** (211 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-B8pt25jc.js` **1,545.37 kB / 484.66 kB gzip** (1,547,016 bytes), SHA-256 `1a78c169365d31c2115cb3ab9b52aca8a221e400dd1d77114d08e2890799394c`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +5,421 bytes raw / +1.98 kB gzip versus B18; CSS unchanged |
| Browser, compression hint | Uploading a 2×2 PNG to the crystal material’s first texture slot made the line read `1 texture · ASTC 4×4 saves 75% VRAM (0 KiB)` on the resolved mobile profile, with one active slot |
| Browser, extension report | Exporting the crystal produced `Extensions: KHR_materials_clearcoat.` in the export report; exporting the whole scene reported `KHR_materials_emissive_strength, KHR_materials_clearcoat, KHR_lights_punctual` |
| Browser, fallback report | The whole-scene GLB report listed both Points objects as not exported and ended with `2 GLB fallbacks (2 skipped).`; the validation panel used its warn state |
| Browser, console | Only the existing GPU readPixels performance warnings; no errors |
| Task-plan structure | 250 rows, 50 per workstream, **103 done / 0 partial / 147 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Compression hints assume a 4-byte RGBA8 source and standard block sizes
  (DXT 0.5/1 B/px, ASTC 4×4 at 1 B/px). They are estimates for budgeting, not a
  promise of what a specific GPU image packer will accept.
- Extension detection is based on material values at export time. Textures that
  need `KHR_texture_transform` or compressed-texture extensions are not produced
  by the studio’s export path, so they are not reported yet.
- Fallbacks count objects, not draw calls: one object with several shader
  materials is one conversion entry per material in the exporter’s list.
- Next studio batch: W2-45 GLB texture embedding limits, W2-01 preset audit or
  W2-46 terrain material layers.

## Batch B18 — 2026-11-20 — Wave 18 (GPU timer, draw-call budget)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B17

- **`clampPixelRatio` repeated its own “positive number else 1” logic twice.**
  Two local defaults replace the nested `Number.isFinite` checks.
- **The adaptive report shape was written three times** (fallback, disabled path,
  measured path) and could drift. `buildAdaptiveReport(patch)` now owns the shape
  and each caller adds only what it knows.
- **`letterboxBars` returned `frame: target || null` in one branch and
  `frame: target` in the other.** Both now return the numeric target (0 when
  unset).

### Tasks completed

- **W2-40** — GPU timer diagnostics. `src/core/gpu-timer.js` detects
  `EXT_disjoint_timer_query_webgl2` and falls back to the WebGL 1 extension,
  builds a query pool (max 4 pending, oldest dropped), discards a batch when the
  GPU reports disjoint, and keeps the last 30 frame times with last/average/peak.
  The render loop brackets the draw with `begin`/`end`, polls once per frame, and
  `viewport:stats` now carries the GPU report alongside fps and CPU ms. The
  Performance panel shows a GPU frame line (or the extension reason) and the
  diagnostics export includes `gpu`.
- **W2-41** — draw-call budget. `src/core/draw-budget.js` defines per-profile
  budgets (desktop 1200, balanced 800, mobile 320, cinematic 1500, battery 200),
  grades `renderer.info.render.calls` as ok/near/over with a warning, and keeps a
  90-frame rolling average plus a session peak; `src/create/draw-budget.js` joins
  that with the active profile. The viewport samples `renderer.info` each drawn
  frame, the Performance panel shows `calls / budget (%) · avg · peak` and the
  diagnostics export includes `draws`.

### Files created

- `src/core/gpu-timer.js` — extension detection, query pool and timing report.
- `src/core/draw-budget.js` — budgets, grading and rolling meter.
- `src/create/draw-budget.js` — live scene draw report for the active profile.
- `test/program-wave18.test.js` — 8 tests: timer support detection, unsupported
  timer behaviour, query collection with disjoint discard, pending bound, budget
  grading, meter window/peak, scene report merge and the pre-viewport GPU report.

### Files modified

- `src/core/scene.js` — GPU timer and draw meter on the view, draw bracketing,
  richer `viewport:stats` and `gpuTimerReport`.
- `src/ui/modes.js` — draw-call and GPU lines in Performance & complexity.
- `src/ui/settings.js` — diagnostics export carries `gpu` and `draws`.
- `src/core/render-budget.js`, `src/create/render-profiles.js` — Batch B17
  review cleanups.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **8/8 passed** |
| Focused render-profile + wave 17–18 | **19/19 passed** |
| Full `node --test` | **211/211 passed** (203 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DYJkbVP9.js` **1,539.97 kB / 482.68 kB gzip** (1,541,595 bytes), SHA-256 `327d71e243001c4878d74c9a5d38eb20237d819c2a52b89ce4dca62258486fa7`; CSS unchanged, `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +4,219 bytes raw / +1.91 kB gzip versus B17; CSS unchanged |
| Browser, GPU timer | The extension was available in this browser: Performance showed live readings (`60.07 ms`, average `61.72 ms`, peak `370.43 ms`; a later sample reached `195.36 ms` / peak `838.3 ms` while panels re-rendered). The timer really measures the composited draw, not a fabricated number |
| Browser, draw budget | Auto resolved to the touch/mobile profile and showed `Draw calls: 42 / 320 (13%)`; switching to High showed `1 / 1200 (0%) · avg 38 · peak 42`, confirming the budget follows the active profile while the meter keeps its own average and peak |
| Browser, console | Only the existing GPU readPixels performance warnings; no errors |
| Task-plan structure | 250 rows, 50 per workstream, **100 done / 0 partial / 150 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- GPU timing is optional hardware support. Post-processing and the composer are
  inside the measured bracket, so the number is a full-frame GPU cost rather
  than one pass. When the extension is absent the panel says so and nothing else
  changes.
- The headless browser reports much slower GPU frames than a desktop GPU; the
  numbers are useful as relative diagnostics, not as an absolute budget.
- Draw calls come from `renderer.info.render`, which counts the last drawn frame.
  The meter averages the last 90 drawn frames, so a paused renderer keeps
  showing the last frame rather than zero.
- Next studio batch: W2-42/W2-45 texture compression hints and GLB embedding
  limits, W2-01 preset audit, or W2-46 terrain material layers.

## Batch B17 — 2026-11-20 — Wave 17 (cinematic/battery profiles, adaptive ratio)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B16

- **`safeFrameReport` restated its own settings.** The report repeated
  `action`, `title`, `thirds` and `center` next to a full geometry object that
  already carried them. It now returns `{ enabled, settings, geometry }`, and
  the viewport listener keeps reading only `enabled`.
- **`show.action` / `show.title` were constants nobody read.** The overlay always
  draws both rectangles, so only `show.thirds` and `show.center` remain.
- **`rect()` clamped fractions the caller had already clamped.** The clamp now
  lives once, in `safeFrameGeometry`.
- **`applyCameraLensPreset` looked the camera up twice** before `updateCamera`
  looked it up again. It now reports the updated config from the result.
- **`ORTHO_FRAME_DEFAULTS.aspect` duplicated the function's default parameter.**
  Removed.

### Tasks completed

- **W2-37** — Cinematic render profile. `cinematic` joins `RENDER_PROFILES` with
  full resolution and shadows, filmic exposure (1.18), tuned bloom
  (0.62/0.72/0.82) and a 2.39:1 frame. `applyRenderProfile` now applies exposure
  and bloom values, records the frame in `app.settings.frame`, and emits
  `render:profile`; the viewport draws pointer-transparent letterbox bars whose
  height comes from `letterboxBars` for the live canvas aspect. The Cameras
  panel is unchanged; the profile grid gained Cinematic and Battery buttons.
- **W2-38** — Battery-saver profile. `battery` renders at 0.75× pixel ratio with
  shadows, bloom and soft shadow maps off, and caps rendering at 30 fps through
  `app.settings.frameCap`. The loop keeps updating controls, tweens and frame
  callbacks every animation frame and only skips drawing, so orbiting stays
  responsive while the GPU rests. `shouldRenderFrame` is the tested gate.
- **W2-39** — Adaptive pixel ratio. `src/core/render-budget.js` holds the pure
  controller (`adaptivePixelRatio`: deadband, step, min/max) and
  `src/create/render-profiles.js` feeds it measured frame times from
  `viewport:stats`, rate-limiting changes to one per 1.2 s and reporting
  `{ enabled, base, ratio, targetMs, measuredMs }`. The Performance section has
  an Adaptive pixel ratio toggle; cinematic locks the ratio off for a stable
  film look, the other profiles re-enable it.

### Files created

- `src/core/render-budget.js` — frame gate, letterbox bars, adaptive ratio and
  pixel-ratio clamp, all renderer-free.
- `test/program-wave17.test.js` — 8 tests: cinematic fields, letterbox maths,
  battery fields and frame gate, cinematic apply (exposure/settings/bloom),
  battery apply, adaptive controller, rate-limited sync and preference
  persistence.

### Files modified

- `src/create/render-profiles.js` — cinematic/battery profiles, exposure and
  bloom application, frame/adaptive settings, adaptive controller wiring.
- `src/core/scene.js` — frame-cap gate in the render loop.
- `src/ui/viewport.js` — cinematic letterbox overlay and profile/stats sync.
- `src/ui/modes.js` — profile buttons, adaptive toggle.
- `src/main.js` — `initAdaptivePixelRatio()` after the renderer exists.
- `src/core/state.js` — `frame`, `frameCap`, `adaptivePixelRatio` preferences.
- `src/core/cameras.js`, `src/core/safe-frame.js` — Batch B16 review cleanups.
- `src/styles.css` — cinematic bar styles.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **8/8 passed** |
| Focused render-profile + wave 16–17 | **18/18 passed** |
| Full `node --test` | **203/203 passed** (195 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-BJLR2oq1.js` **1,535.76 kB / 480.77 kB gzip** (1,537,376 bytes), SHA-256 `fd7ac70b1128ec13f0e091252133c562f6d956ff2240ff0d93b4fb2096aa5a01`; `index-DbblbLZb.css` 80,140 bytes, SHA-256 `c55bfa9db507125a63edd76c666182374e40973415af800a70180a60b19da159` |
| Bundle movement | +3,529 bytes raw / +1.30 kB gzip versus B16; CSS +231 bytes |
| Browser, profiles | The profile grid listed Auto/High/Balanced/Mobile/Cinematic/Battery. Cinematic stored `frame 2.39`, `pixelRatio 2`, `adaptivePixelRatio false` and a 2× canvas; battery stored `frameCap 30`, `pixelRatio 0.75` and a 0.75× canvas; Auto restored `frame null`, ratio 1 and hid the bars |
| Browser, cinematic frame | At the default 3.31:1 viewport the 2.39 bars correctly stayed hidden; after resizing the tab to a 0.98:1 canvas, both bars appeared at **29.53% / 217 px of 736 px**, matching `(1 − 0.98/2.39)/2` |
| Browser, battery cap | With Battery active the readout showed **21 fps**. That tab already renders below 30 fps, so the readout cannot prove the cap engaged; `shouldRenderFrame` is covered by unit tests instead of claimed as browser-verified |
| Browser, console | No errors or new warnings |
| Task-plan structure | 250 rows, 50 per workstream, **98 done / 0 partial / 152 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The cinematic frame is a DOM overlay, so exported stills and film recordings
  from the WebGL canvas keep their full frame. Bars are display-only framing
  aids, not a crop.
- Adaptive resolution measures the renderer's frame time from the existing
  stats event. In a headless tab that is already below target it settles at the
  base ratio; the browser run did not produce a readable step, so the controller
  is test-verified rather than screenshot-verified.
- Battery mode caps drawing, not input or animation clock, so playback keeps
  real time and controls stay responsive at 30 fps.
- Next studio batch: W2-40/W2-41 GPU timer diagnostics and draw-call budget, or
  W2-01 preset audit.

## Batch B16 — 2026-11-20 — Wave 16 (camera presets, ortho framing, safe frames)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B15

- **Cascade controls were offered on every shadowed light.** Spot and point
  lights have no directional cascade scheme, so the inspector showed a cascade
  dropdown and split readout that only wrote unused userData. Those three rows
  are now scoped to `light.isDirectionalLight`; shadow map, bias, normal bias
  and radius stay available on every shadow-casting light.

### Tasks completed

- **W2-34** — focal-length presets. `CAMERA_LENS_PRESETS` holds six full-frame
  lenses (14, 24, 35, 50, 85, 135 mm, each with an id and label); `lensPreset`
  resolves an id or nearest millimetre, `cameraLensReport` returns focal length,
  field of view, matching preset and the 36 mm sensor width, and
  `applyCameraLensPreset` routes through `updateCamera` so the FOV, project
  document and history stay in step. The Cameras panel shows one button per
  preset with the current lens highlighted.
- **W2-35** — orthographic frame helper. `orthoFrameSize` fits a box to the
  narrower axis for the current aspect, then applies padding and the title-safe
  fraction, so a framed ortho camera leaves room for the safe-frame overlay.
  `frameOrthoCamera` converts the active camera to orthographic, sets
  `orthoSize`, resets zoom, targets the bounds centre, keeps the current viewing
  direction with enough distance to clear the geometry, and commits. The button
  appears in place of the lens presets whenever the camera is orthographic.
- **W2-36** — camera safe-frame overlay. `src/core/safe-frame.js` holds the
  normalised action/title rectangles, thirds and centre geometry, validation
  and the preference state (`app.settings.safeFrame`). The viewport draws a
  pointer-transparent overlay from that geometry, and both the viewport chrome
  (`▣`) and the Cameras panel toggle it. It is a DOM guide, so stills captured
  from the WebGL canvas never contain the lines.

### Files created

- `src/core/safe-frame.js` — safe-frame geometry, validation, settings and
  change event.
- `test/program-wave16.test.js` — 7 tests: preset lookup and lens facts, preset
  application plus project round-trip, orthographic fit maths (aspect, padding,
  safe area, degenerate bounds), `frameOrthoCamera` on a real box, nested
  guide geometry, settings validation and preference persistence.

### Files modified

- `src/core/cameras.js` — lens presets/report/apply, `ORTHO_FRAME_DEFAULTS`,
  `orthoFrameSize`, `frameOrthoCamera`.
- `src/ui/modes.js` — camera panel: lens preset buttons, ortho “Fit selection”,
  safe-frame toggle, updated help text.
- `src/ui/viewport.js` — safe-frame overlay construction, action button and
  `safeframe:changed` sync.
- `src/ui/panels.js` — cascade controls scoped to directional lights.
- `src/styles.css` — safe-frame rectangles, thirds lines and centre cross.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **7/7 passed** |
| Focused wave 15–16 + scene regression | **25/25 passed** |
| Full `node --test` | **195/195 passed** (188 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-B7HNhha0.js` **1,532.24 kB / 479.47 kB gzip** (1,533,847 bytes), SHA-256 `7eb130f234458716aa55f0b0120690366e33061722260b9617ae5286c795a7ec`; `index-YYkzZjbv.css` 79,909 bytes, SHA-256 `197280a84bb4437f10abfb18c66a31519ddd4a742c2c1a7569db1478e0049483` |
| Bundle movement | +5,334 bytes raw / +2.00 kB gzip versus B15; CSS +698 bytes for the guide styles |
| Browser, cascade scoping | Spot light inspector kept Shadow map/bias/normal bias/radius but showed **no** cascade rows or split readout; the directional light still showed `CASCADES (EXPORT)`, `CASCADE SPLIT` and `splits:` |
| Browser, lens presets | Cameras panel listed 14/24/35/50/85/135 mm; clicking 85 mm changed the picker to `Camera 1 · 85mm` and marked that button active |
| Browser, safe frame | Toggling the guides (panel or `▣`) revealed the overlay with 2 nested rectangles, 4 thirds lines and the centre cross; on a 440×133 canvas the action rect measured 396×120 and the title rect 352×106 (90% / 80%), and the enabled state survived a page reload |
| Browser, ortho framing | With a crystal selected, **Orthographic → Fit selection** switched the picker to `Camera 1 · Ortho`, set `ORTHO SIZE 1.9 m`, hid the lens presets and persisted the ortho camera across a reload |
| Browser, console | Only the existing GPU readPixels performance warnings; no page or feature errors |
| Task-plan structure | 250 rows, 50 per workstream, **95 done / 0 partial / 155 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Safe-frame settings are a browser preference, not project data: two editors
  opening the same project keep their own guide toggle. The overlay is DOM, so
  it never reaches renders or stills.
- Orthographic framing assumes the guide’s 90% title-safe fraction and the live
  viewport aspect. A different delivery safe area needs `orthoFrameSize`’s
  `safe` argument rather than a new camera field.
- Lens presets stay in the 36 mm horizontal-FOV convention the camera model
  already used; vertical sensor height is not modelled.
- Next studio batch: W2-37…W2-39 render profiles and adaptive pixel ratio, or
  W2-01 preset audit.

## Batch B15 — 2026-11-20 — Wave 15 (shadows, spot cookies, area lights)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B14

- **`documentOf` restated `probeDocument`'s field list.** `listReflectionProbes`
  and `addReflectionProbe` now call `probeDocument`, so a new probe field cannot
  drift between the saved document and the report; the imports that only
  `documentOf` used (`PROBE_FORMAT`, `PROBE_VERSION`, `probePosition`) are gone.
- **`releaseProbe` leaked the cube render target.** Every capture allocated a
  `WebGLCubeRenderTarget` for the `CubeCamera`; the PMREM was disposed but the
  target never was. Removing or resyncing a probe now disposes both.
- **`findProbeForPoint` computed each candidate distance twice.** One distance
  now answers the radius test and the nearest choice.
- **`hdri.js` exported `base64ToBytes` with no caller.** HDRI import hands the
  data URL to `RGBELoader`, so the helper was dead code and is removed.

### Tasks completed

- **W2-31** — shadow settings and cascades. `src/create/shadow-settings.js`
  holds the renderer-free descriptor: `SHADOW_DEFAULTS`/`SHADOW_LIMITS`,
  `shadowSettings(light)`, `validateShadowSettings`,
  `normalizeShadowSettings`, `applyShadowSettings`, the practical-split
  `cascadeSplits` and `shadowReport`. New lights run through the same defaults,
  and the inspector gains shadow bias, normal bias, radius, cascade count,
  split lambda and orthographic extent plus a live split readout. The
  descriptor persists as `light.shadow` in the project (and in library
  light-rig nodes) and is re-applied on restore. Three.js renders one shadow
  map per light; cascades and splits are authored, saved and reported as
  `renderedCascades: 1` for engines that consume them, not faked as extra passes.
- **W2-32** — spot-light cookies. `setSpotCookie`, `clearSpotCookie` and
  `spotCookieInfo` reuse `validateTextureDataUrl`, cap cookies at 2048 px per
  side, set an sRGB `light.map` and keep the source data URL in
  `light.userData.cookie`. The cookie is serialized as `light.cookie` and
  restored with the light; the inspector can add, replace and clear it and
  shows its pixel dimensions.
- **W2-33** — real area lights. `rectArea` joins `LIGHT_TYPES` as a
  `THREE.RectAreaLight`; `RectAreaLightUniformsLib.init()` runs lazily through
  `ensureRectAreaLightSupport`, width/height are clamped to 0.1–20 m in
  create/apply and the inspector, both dimensions are serialized, and the
  project restore path no longer degrades an area light to a `PointLight`.
  Area lights cast no shadows, so the inspector hides the shadow controls and
  reports that limitation instead of offering a switch that does nothing.

### Files created

- `src/create/shadow-settings.js` — shadow descriptor, validation, application,
  cascade splits and report.
- `test/program-wave15.test.js` — 7 tests: default descriptor/report,
  validation and clamping, applied map/camera/cascade state, split blend and
  limits, cookie attach/clear/rejection, area-light creation and limits, and a
  library + project round-trip for shadow, cookie and area settings.

### Files modified

- `src/create/lights.js` — `rectArea` type, lazy LTC init, cookie helpers,
  area size clamping, shadow defaults through `applyShadowSettings`.
- `src/core/project.js` — serialize/restore `shadow`, `cookie`, area `width`
  and `height`; real `RectAreaLight` restore.
- `src/ui/panels.js` — shadow sliders/cascade select/split readout, area size
  sliders and note, cookie upload/clear controls.
- `src/vfx/reflection-probes.js`, `src/vfx/probe-document.js`, `src/vfx/hdri.js`
  — Batch B14 review simplifications.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **7/7 passed** |
| Focused wave 14–15 + scene regression | **26/26 passed** |
| Full `node --test` | **188/188 passed** (181 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-Cu90nHdq.js` **1,526.91 kB / 477.47 kB gzip** (1,528,513 bytes), SHA-256 `369ceaed237d33a2353fd74b8523104d73216b51e5092c4c58f60542b3c258b6`; `index-BihlEecZ.css` unchanged at 79,211 bytes, SHA-256 `459276112eeaec56623c2fff98403e6e6e5ba3d85af4ca49a90ebac08a3a452a` |
| Bundle movement | +253,924 bytes raw / +104.49 kB gzip versus B14 — almost all of it the RectAreaLight LTC lookup tables that `RectAreaLightUniformsLib` must upload before the first render |
| Browser, area light | Create → Area added a `RectAreaLight`; inspector showed Area width/height; width 2.0 → 5.0 m reached the autosave (`{kind:"RectAreaLight",width:5,height:1,castShadow:false}`, no shadow block) and 5.0 m was restored after a page reload |
| Browser, shadows | Directional light inspector showed bias/normal bias/radius/cascades/extent and the split readout; choosing 3 cascades produced `7.9 · 18.1 · 40.0 m`, revealed the split slider, saved `shadow {mapSize:1024,cascades:3,extent:8,far:40}` and restored the cascade split row on reload |
| Browser, cookie | Spot light → Add cookie with a 2×2 PNG showed `PROJECTED COOKIE 2×2` plus Replace/Clear; the autosave carried `cookie {name:"gobo.png", bytes:118}` and the 2×2 cookie was restored after reload |
| Browser, console | No new entries after the reload. One earlier entry, `texSubImage2D: bad image data`, came from a hand-built 1×1 PNG fixture with a bad CRC; a correctly encoded 2×2 PNG produced no warning |
| Task-plan structure | 250 rows, 50 per workstream, **92 done / 0 partial / 158 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Cookies are validated at the data-URL/header level and decoded by the browser,
  so an image with a corrupt payload can still reach WebGL and log a texture
  warning. A pixel-level CRC check is not part of the contract.
- Cascades are a data feature, not a renderer feature: the viewport keeps one
  map per light, and `shadowReport().renderedCascades` says so. Consumers that
  render cascades can read `splits` without re-deriving the practical scheme.
- Area lights need their LTC tables, so the bundled library costs about
  104 kB gzip even for scenes without one. Lazy-loading it would make
  `createLight` asynchronous, which the project restore path cannot be, so the
  cost is paid up front and recorded here.
- Next studio batch: W2-34…W2-36 camera presets and safe frames, or W2-01 preset
  audit.

## Batch B14 — 2026-11-20 — Wave 14 (reflection probes, PMREM refresh, HDRI)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B13

- **`collectMaterialTextures` stored a `bytes` field no caller read.** Removed.
- **`buildTextureAtlas` repeated its failure shape four times.** One `failed()`
  helper now builds every early return, so a new failure cannot forget the
  skipped-map list.
- **`loadImage` re-checked `typeof Image`** even though `buildTextureAtlas` had
  already returned for a non-browser canvas. Removed.
- **`planTextureAtlas` exposed `usedArea` only to compute `fill`.** The area is
  now local and only `fill` is public.
- The physical-material code held up: promotion, descriptor round-trip and
  validation needed no further change.

### Tasks completed

- **W2-26** — reflection probe foundation. `src/vfx/probe-document.js` holds the
  renderer-free contract: probe documents with position, radius, power-of-two
  cube resolution and intensity, `validateProbeDocument`, `probeCovers`,
  `findProbeForPoint` and `probePlan` (nearest enabled probe that reaches a
  target). `src/vfx/reflection-probes.js` adds the runtime: cube capture through
  `CubeCamera` + `PMREMGenerator`, per-material `envMap` assignment, nearest-probe
  application over the scene, assignment clearing, and add/remove/list reports.
  Probe documents live in `env.probes`, are validated by
  `validateEnvironmentAsset`, mark the project dirty and are restored on load.
- **W2-27** — PMREM refresh on environment change. `initEnvironment` now builds
  image-based lighting from the live sky/ground (`environmentPanoramaScene`) and
  falls back to `RoomEnvironment` only when that is impossible. `applyEnvironment`
  schedules a debounced rebuild, `refreshEnvironmentPMREM` reuses the current sky
  material, and `environmentPMREMReport` exposes revision, source and map state.
  Captured probes re-render on the resulting `environment:pmrem` event.
- **W2-28** — HDRI import. `src/vfx/hdri.js` parses the Radiance header
  (`parseRadianceHeader`), validates `tgg-hdri` v1 documents (data URL, encoded
  size, dimensions, exposure), reads `.hdr` files (`importHdriFile`) and applies
  them through `RGBELoader` to the environment PMREM and backdrop. HDRI is a
  library kind, so imports can be reused across projects.
- **W2-29** — HDRI export. `exportEnvironmentHdri` renders the sky/ground scene
  into a cube target, samples it along an equirectangular grid and writes an
  uncompressed RGBE Radiance file (`buildRadianceFile`). The pure parts
  (direction mapping, cube-face lookup, RGBE encoding, header layout) are tested;
  the UI downloads a `.hdr` named after the project.

### Files created

- `src/vfx/probe-document.js` — probe document, validation and placement maths.
- `src/vfx/reflection-probes.js` — probe runtime, capture and assignment.
- `src/vfx/hdri.js` — Radiance parsing, RGBE encoding, import and export.
- `test/program-wave14.test.js` — 8 tests: probe document clamping and
  validation, nearest/covering selection and planning, renderer-free capture
  guard plus environment persistence, environment probe-list rejection, PMREM
  guard report, Radiance header/RGBE/layout, cube-to-equirect sampling, and HDRI
  asset plus library-kind validation.

### Files modified

- `src/vfx/environment.js` — live-sky PMREM refresh and report, panorama scene,
  equirectangular application, probe list persistence and validation.
- `src/assets/pack.js` — `hdri` library kind and payload validation.
- `src/assets/library.js` — applying an HDRI asset.
- `src/ui/modes.js` — Image-based lighting section: HDRI import/export and probe
  add/capture/apply/clear controls.
- `src/ui/universe.js` — HDRI filter in the shared catalog.
- `src/main.js` — `initReflectionProbes()` after the environment boots.
- `src/create/texture-atlas.js` — Batch B13 review simplifications.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **8/8 passed** |
| Focused waves 13–14 | **15/15 passed** |
| Full `node --test` | **181/181 passed** (173 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-BLbjA1qJ.js` **1,273.00 kB / 372.98 kB gzip** (1,274,589 bytes), SHA-256 `46b160d392533c9d024eaf24d661deebfb99c55158b8cbeb8c63579ed8f8f931`; `index-BihlEecZ.css` 79.21 kB, SHA-256 `459276112eeaec56623c2fff98403e6e6e5ba3d85af4ca49a90ebac08a3a452a` |
| Bundle movement | +23,389 bytes raw / +7.77 kB gzip versus Wave 13; CSS unchanged |
| Browser, probes | VFX → Image-based lighting added a probe, captured it at 128 px and applied the nearest probe to **31 materials**; the probe document reached the autosave and the row was restored after a page reload |
| Browser, PMREM refresh | With a captured probe, switching the stage to Deep Space rebuilt the probe list (two mutation records) — the `environment:pmrem` listener re-captured it; no page errors |
| Browser, HDRI export | Export produced `1024×512` (2,097,202 bytes, `image/vnd.radiance`); the downloaded file parsed as `#?RADIANCE`, `32-bit_rle_rgbe`, **524,288 quads** (exactly 1024×512) with non-black pixels |
| Browser, HDRI import | The exported file was fed back through the Import HDRI picker and applied (“Applied HDRI “roundtrip”.”), proving Radiance validity, RGBELoader decode and the PMREM/backdrop path |
| Task-plan structure | 250 rows, 50 per workstream, **89 done / 0 partial / 161 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- Adding a probe did not originally mark the project dirty; the browser reload
  check caught it and `persistProbes` now commits, so the document survives
  autosave. Restored probes are uncaptured until “Capture all” runs — cube maps
  are GPU state, not documents.
- The exported HDRI is display-referred (rendered from the procedural sky, not a
  physically captured panorama), and its cube-face orientation was validated by
  a successful round-trip import rather than against an external HDR reference.
- Next studio batch: W2-31…W2-33 shadows and area lights, W2-34…W2-36 camera
  presets and safe frames, or W2-01 preset audit.

## Batch B13 — 2026-11-20 — Wave 13 (texture atlas export, physical PBR)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B12

- **`contextRecoveryReport` stated the same fact twice.** `pending` mirrored
  `state === 'lost'` — and that duplicate is the field that drifted in the Wave
  12 defect. It is gone and `state` is the single answer; the test asserts the
  state at every step.
- **The renderer size was applied in two places.** Context restore repeated the
  projection, renderer, composer and bloom sizing already in `bindResize`; both
  now call one `sizeRendererToHost` helper.
- **The restored banner message was hardcoded in the viewport.** It now renders
  the event's message, so `CONTEXT_RESTORED_MESSAGE` is the only copy.
- **`mirrorBoneTracks` had an unused `overwrite` flag** (no caller, no test), and
  its message repeated a bone once per track. The flag is gone and the message
  names each bone once.
- The rest of Wave 12 held up: default prevention, the paused loop, diagnostics,
  the mirror maths and the timeline action needed no further change.

### Tasks completed

- **W2-22** — texture atlas export. `src/create/texture-atlas.js` collects the
  unique maps used by the selected materials (`collectMaterialTextures`, merging
  a map shared by several slots), shelf-packs them into a power-of-two atlas
  (`planTextureAtlas`, deterministic, padding-aware, refusing maps wider than the
  limit) and writes `textureAtlasManifest` with each map's pixel rect and UVs.
  `buildTextureAtlas` draws the maps into a canvas and returns the PNG data URL
  plus the manifest; the material inspector's **Export atlas** action downloads
  `<name>-atlas.png` and `<name>-atlas.json`. It is an export packaging step, not
  a UV re-unwrap, and unreadable maps are reported as skipped.
- **W2-23** — PBR anisotropy. Descriptors carry `anisotropy` (0–1) and
  `anisotropyRotation` (−π…π); `makeMaterial` builds a `MeshPhysicalMaterial`
  when they are set, `describeMaterial` writes non-default values and project
  save/load round-trips them. The inspector exposes both with the angle shown in
  degrees.
- **W2-24** — PBR clearcoat. `clearcoat` and `clearcoatRoughness` travel the same
  descriptor path and appear as inspector sliders.
- **W2-25** — PBR transmission. `transmission`, `thickness` and `ior` (1–2.333)
  are validated, persisted and editable. Editing any physical property promotes
  the target material with `physicalMaterialFrom`, which copies colour, surface
  values, name and user-data textures and reuses the loaded textures instead of
  reloading them; standard materials are left untouched.

### Files created

- `src/create/texture-atlas.js` — map collection, shelf packing, manifest and
  canvas rendering.
- `test/program-wave13.test.js` — 7 tests: deterministic non-overlapping packing,
  limit/empty handling, texture collection with shared and unreadable maps, the
  manifest shape, physical material round-trip, promotion without losing maps,
  and descriptor range checks.

### Files modified

- `src/create/materials.js` — `PHYSICAL_LIMITS`/defaults, `hasPhysicalShading`,
  `physicalMaterialFrom`, physical construction in `makeMaterial`, non-default
  physical fields in `describeMaterial`, application in `updateMaterialFromDesc`.
- `src/create/material-assets.js` — `validateMaterialDescriptor` range-checks the
  physical fields.
- `src/ui/panels.js` — PBR extension sliders, in-place promotion and the
  Export atlas action.
- `src/core/context-loss.js` — dropped the duplicated `pending` report field.
- `src/core/scene.js` — shared `sizeRendererToHost` for resize and restore.
- `src/ui/viewport.js` — restored banner uses the event message.
- `src/anim/timeline.js` — deduplicated mirror report, removed unused `overwrite`.
- `test/program-wave12.test.js` — asserts `state` instead of `pending`.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`, `docs/INTEGRATION.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **7/7 passed** |
| Focused waves 12–13 | **12/12 passed** |
| Full `node --test` | **173/173 passed** (166 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CMEXfA7B.js` **1,249.67 kB / 365.21 kB gzip** (1,251,200 bytes), SHA-256 `1da9e1c462b95c1080f853d98007d223cf8ef7672c7c56387d7872c6d9448a7c`; `index-BihlEecZ.css` 79.21 kB, SHA-256 `459276112eeaec56623c2fff98403e6e6e5ba3d85af4ca49a90ebac08a3a452a` |
| Bundle movement | +6,879 bytes raw / +2.44 kB gzip versus Wave 12; CSS unchanged |
| Browser, physical material | Selecting Tuning Crystal shows the PBR extension sliders and Export atlas; moving Clearcoat to 0.65 promotes the mesh and the autosave project descriptor carries `"clearcoat":0.65`; no page errors |
| Browser, atlas canvas | `buildTextureAtlas` in the running page packed two generated maps into a 128×64 PNG with manifest rects and UVs |
| Task-plan structure | 250 rows, 50 per workstream, **85 done / 0 partial / 165 queued** |
| Frozen checkpoint | `checkpoints/game-verified-2026-11-20.html` 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | `artifacts/wp2-game-export-fixed.html` 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Notes

- The atlas export was exercised through the page's module and canvas, not by
  clicking the download action; the file-picker/download path reuses the already
  tested `downloadDataUrl`/`downloadBlob` helpers.
- Transmission needs a render target the browser creates on demand; only the
  descriptor, persistence and material promotion were verified, not transmitted
  refraction on a real glass render.
- Next studio batch: W2-26…W2-29 reflection probes and HDRI, W2-31…W2-33 light
  and shadow work, or W2-01 preset audit.

## Batch B12 — 2026-11-20 — Wave 12 (context-loss recovery, bone mirroring)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B11 and the Shift fallback

- **The Shift fallback rebuilt a string to drop a modifier.** `matchShortcut`
  split the normalised combination and re-joined it. The combination builder now
  takes `{ includeShift }`, so the exact and plain lookups come from the same
  function and the fallback is one call.
- **`railLayout` exposed the same fact twice.** `inlineModeRow` was the exact
  complement of `sheetNav`; it is gone and the test asserts `sheetNav` instead.
- **The compact topbar declared its height twice.** The new 820 px block repeated
  `height: var(--top)` from the older block; the duplicate is removed and only
  the safe-area padding remains.
- The rest of Wave 11 held up: the sheet state machine, focus return, backdrop
  dismissal and the safe-area tokens needed no further change.

### Tasks completed

- **W1-21** — WebGL context-loss recovery. `src/core/context-loss.js` is a
  renderer-free state machine (`createContextRecovery`, `noteContextLost`,
  `noteContextRestored`, `contextRecoveryReport`) with a repeat counter and a
  `pending` flag that follows the live state. `scene.js` prevents the default
  loss, pauses the render loop while `view.contextLost` is set, records a
  diagnostic and emits `viewport:context-lost`; on restore it re-applies the
  projection, renderer size, composer/bloom resolution and shadow update, then
  emits `viewport:context-restored`. `viewport.js` shows a fixed status banner
  that turns green and fades out after a successful restore.
- **W3-04** — bone track mirroring. `mirrorBoneName` swaps an `L`/`R` suffix
  (also `.l`, `-r`, lowercase), `mirrorKeyValue` mirrors quaternions as
  `(x, -y, -z, w)` and positions as `(-x, y, z)` and refuses Euler rotations,
  and `mirrorBoneTracks` copies timing and easing onto the opposite bone.
  Existing tracks are overwritten rather than duplicated, centre bones and bones
  the rig does not have are skipped, and the timeline has a **Mirror** action.

### Files created

- `src/core/context-loss.js` — context recovery state machine and report.
- `test/program-wave12.test.js` — 5 tests: scene wiring assertions plus the
  recovery state machine, bone-name mirroring, key-value mirroring and a real
  clip mirror through the harness rig.

### Files modified

- `src/core/scene.js` — context listeners, `view.contextLost`, paused loop,
  restore re-application and `getContextRecoveryReport`.
- `src/ui/viewport.js` — context banner and listener bindings.
- `src/anim/timeline.js` — `mirrorBoneName`, `mirrorKeyValue`, `mirrorBoneTracks`.
- `src/ui/panels.js` — Mirror timeline action and import.
- `src/ui/shortcuts.js` — shared combination builder for the Shift fallback.
- `src/ui/layout.js` — removed the redundant `inlineModeRow`.
- `src/styles.css` — context banner, removed the duplicate compact topbar height.
- `test/program-wave11.test.js` — asserts `sheetNav` instead of `inlineModeRow`.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **5/5 passed** |
| Focused waves 10–12 | **15/15 passed** |
| Full `node --test` | **166/166 passed** (161 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CVQpwGpd.js` **1,242.79 kB / 362.77 kB gzip** (1,244,321 bytes), SHA-256 `b6f6d96547adf2ab840885497f32cadce09a9119c42f69d108b07616c354edbd`; `index-BihlEecZ.css` 79.21 kB, SHA-256 `459276112eeaec56623c2fff98403e6e6e5ba3d85af4ca49a90ebac08a3a452a` |
| Bundle movement | +2,791 bytes raw / +0.98 kB gzip versus Wave 11 (+0.37 kB CSS) |
| Task-plan structure | 250 rows, 50 per workstream, **81 done / 0 partial / 169 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

The first wave-12 run caught two wrong fixtures (`ease: 'out'` is not a valid
clip easing) and a real defect: `pending` was computed as
`losses > restorations`, which reports a pending recovery after a successful
restore that followed two losses. It now follows the live `lost` flag. Both
were fixed and the suites rerun.

### Browser verification (cloud browser, dev server port 3000)

| Workflow | Result |
| --- | --- |
| Forced context loss | `WEBGL_lose_context.loseContext()` → `isContextLost() true`, banner visible with “Graphics context lost — waiting for the browser to restore it.” |
| Restore | `restoreContext()` → `isContextLost() false`, banner reads “Graphics restored.” with the success style, canvas re-sized |
| Resume | banner hid after its fade and the centre pixel read `[101,172,255,255]`, so frames are drawing again |
| Console | no page errors during loss or restore |

### Remaining

- **169 queued, 0 partial.** Next studio batch: W2-22…W2-25 texture/PBR,
  W3-12/W3-15/W3-16 animation tools, W1-22…W1-25 core resilience and
  Workstream 4 host contracts (W4-25 onward).
- Workstream 5 remains intentionally untouched (checkpoint release pass).
- The mirror action is unit-tested against the harness rig; it was not clicked
  through in the browser this batch.
- No commit, push or deploy was performed.

## Batch B11 — 2026-11-20 — Wave 11 (mobile safe areas, mode sheet, rail audit)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Follow-up fix from Wave 10

- **Shift swallowed plain letter bindings.** `matchShortcut` compared the full
  combination, so `Shift + F` produced `shift+f` and no longer framed the
  selection after the viewport switch moved into the registry. Matching now
  tries the exact combination first (an explicit `shift+d` binding still wins),
  then retries without `shift` so plain keys keep working with Shift held.
  Other modifiers are never dropped, and a Shift-only binding still does not
  fire without Shift. Covered by a new test in `test/program-wave10.test.js`.

### Tasks completed

- **W1-18** — mobile safe-area pass. Four `--safe-*` tokens map
  `env(safe-area-inset-*)`; the body reserves the left/right notch, the bottom
  bar, docks, mode sheet and toast stack add the bottom inset, and the compact
  topbar adds the top inset. `viewport-fit=cover` was already set in
  `index.html` and is now asserted by a test so it cannot be dropped.
- **W1-19** — mobile bottom-sheet navigation. Below 820 px the inline mode row
  is hidden and a `⌄` trigger opens a real bottom sheet: ten mode buttons in a
  three-column grid with the active mode highlighted, a labelled dialog with a
  close control, backdrop dismissal, Escape via the `sheet.close` global
  shortcut, and focus moved into the sheet then returned to the trigger. The
  sheet closes when a mode is picked, and its buttons share the same active
  state as the inline navigation.
- **W1-20** — responsive rail audit. `src/ui/layout.js` declares the five
  breakpoints (1320/1160/980/820/560), the rail widths the CSS uses and
  `railLayout(width)`, which reports size, rail widths, whether docks overlay
  and whether navigation is a sheet. The shell tags `body[data-layout]` on load
  and on resize; the test asserts every breakpoint and rail width still exist in
  `styles.css`, so the JS table and the stylesheet cannot drift apart.

### Files created

- `src/ui/layout.js` — breakpoint table, rail widths and `railLayout`.
- `test/program-wave11.test.js` — 4 tests: rail audit boundaries and CSS
  consistency, safe-area tokens, sheet CSS rules and Escape matching.

### Files modified

- `src/ui/shortcuts.js` — Shift fallback in `matchShortcut` (plus `findEntry`).
- `src/ui/shell.js` — mode sheet markup, `setModeSheet`, layout dataset on load
  and resize, sheet trigger, `sheet.close` shortcut and sheet active state.
- `src/ui/viewport.js` — `studio.escape` yields while the mode sheet is open.
- `src/styles.css` — safe-area tokens and insets, bottom-sheet styles, compact
  nav swap at 820 px.
- `test/program-wave10.test.js` — Shift fallback test.
- `docs/PROGRAM-250.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **4/4 passed** |
| Shortcut fix test (wave 10 file) | **6/6 passed** |
| Full `node --test` | **161/161 passed** (156 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-Dpmvvfu9.js` **1,240.00 kB / 361.79 kB gzip** (1,241,530 bytes), SHA-256 `01a2329fb28a8c877382bc3ea59073ff4d67f4ae718aae58c3c51983067460b2`; `index-BTMBdndG.css` 78.84 kB, SHA-256 `1df6c0c0c6ef28fd90b7bc32d62bd21bb060881ceb51ee734d4ebf2b5edb0647` |
| Bundle movement | +2,404 bytes raw / +0.75 kB gzip versus Wave 10 (+1.76 kB CSS) |
| Task-plan structure | 250 rows, 50 per workstream, **79 done / 0 partial / 171 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1b013038989273e5e23d28e44f63` |

The first wave-11 run caught one wrong expectation (docks overlay from the 980
breakpoint, not 820); the test was corrected and the suites rerun.

### Browser verification (cloud browser, dev server port 3000)

| Workflow | Result |
| --- | --- |
| Phone 390×844 | `body[data-layout=phone]`, `scrollWidth 390`, no horizontal overflow, inline mode row `display: none`, sheet trigger `display: grid` |
| Mode sheet | Trigger opened the sheet (`display: flex`, `body.sheet-open`), 10 mode buttons, 1 active, focus on the active mode |
| Dismissal | Escape closed it (`display: none`, `aria-hidden=true`) and `studio.escape` did not also fire |
| Sheet padding | Panel bottom padding resolves to `14px` with a zero inset, so the `env()` term is additive |
| Desktop 1440×900 | `body[data-layout=full]`, inline nav `display: flex`, trigger `display: none`, `scrollWidth 1440` |
| Console | no page errors |

### Remaining

- **171 queued, 0 partial.** Next studio batch: W2-22…W2-25 texture/PBR,
  W3-04/W3-12/W3-15 animation tools, W1-21…W1-25 core resilience and
  Workstream 4 host contracts (W4-25 onward).
- Workstream 5 remains intentionally untouched (checkpoint release pass).
- Safe-area insets read `0px` in the test browser (no notch); the inset paths
  are covered by the CSS assertions rather than simulated hardware.
- No commit, push or deploy was performed.

## Batch B10 — 2026-11-20 — Wave 10 (additive layers, shortcut registry, light-rig versions)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B9

- **Blend layers drifted between frames.** `applyBlendLayers` blended against
  `readValue(track)`, the value the scene held *after* the previous frame's
  layers ran. For a property the base clip does not animate, a 50% layer
  therefore crept toward the source every frame until it reached 100% — the
  single-sample browser probe in B9 could not see it. `applyAt` now samples the
  base clip once into a map, layers blend against that map and each layer
  updates it, so repeating a time always yields the same pose. A layer only
  modulates properties the base clip animates; extra source tracks are ignored.
  The now-unused `readValue` helper is deleted.
- **Repeated fade-out code.** `dismiss` and `progressToast.close` carried their
  own 220 ms remove timeout; both use one `fadeOut` helper.
- **Redundant guards in the focus trap.** `focusableElements` filtered a null
  check `querySelectorAll` can never produce and optional-chained
  `hasAttribute`; the selector already excludes disabled controls, so one plain
  filter remains.
- **Glyph chain.** The library card chose its glyph through a five-deep nested
  ternary; it is now an `ASSET_GLYPHS` map with a `☺` fallback.
- **Blend-bar repetition.** Weight, mute and remove each repeated the same
  toast-then-`applyAt` pair; one `applyLayerChange` helper handles all three.
- The rest of Wave 9 held up: pose documents, toast keying and modal focus
  handling needed no further change.

### Tasks completed

- **W3-14** — additive animation layer. Layers accept `mode: 'additive'`
  (default `'blend'`, which is not stored, so existing clips read unchanged).
  `blendValues` takes `{ additive, reference }` and adds `next − reference` to
  the base value, slerping quaternion deltas through identity. `setClipLayerMode`
  switches a layer and records one undo entry; `addClipLayer` accepts a mode;
  `validateClip` rejects unknown modes. The BLEND bar gained a `◐`/`≈` mode
  button, and a layer's additive motion is idempotent because it is anchored to
  the source clip's first key.
- **W1-16** — keyboard shortcut registry. `src/ui/shortcuts.js` owns
  normalisation (`mod` covers ⌘/Ctrl, `?` folds to `shift+/`), formatting,
  registration, matching and listing. `shell.js` registers `mod+s` and `shift+/`
  and reads them through `matchShortcut`; `viewport.js` registers the tool,
  viewport, timeline, selection, history and context keys instead of its
  40-line `switch`, keeping scopes separate. The Studio guide is generated from
  `listShortcuts({ listedOnly: true })`, so a binding cannot be forgotten or
  listed twice.
- **W1-17** — shortcut conflict detection. `shortcutConflicts()` reports every
  combination declared twice inside one scope with ids and labels; different
  scopes are allowed to reuse a key. Registration refuses a duplicate id, an
  empty key, a missing label or a missing handler.
- **W2-30** — light-rig version validation. `LIGHT_RIG_FORMAT` and
  `LIGHT_RIG_VERSION` moved into `src/core/contracts.js`;
  `createLightRigAsset` stamps the version and `validateLightRig` rejects a
  newer, zero or non-integer version while accepting a missing version as 1.

### Files created

- `src/ui/shortcuts.js` — registry, normalisation, formatting, matching and
  conflict detection.
- `test/program-wave10.test.js` — 5 tests: additive layers (position,
  quaternion, weight, mode switching, validation), deterministic layering and
  base-only properties, additive fallbacks, the shortcut registry and
  conflicts, and light-rig versions.

### Files modified

- `src/anim/timeline.js` — base-value map in `applyAt`, deterministic
  `applyBlendLayers`, additive `blendValues`, `CLIP_LAYER_MODES`,
  `setClipLayerMode`, mode on `addClipLayer` and `validateClip`; removed
  `readValue`.
- `src/ui/panels.js` — layer mode button and `applyLayerChange` helper.
- `src/ui/shell.js` — global shortcut registration, registry-driven key
  handler and guide sheet.
- `src/ui/viewport.js` — viewport keys declared in the registry instead of the
  switch; undo/redo, Escape and mode jumps keep their previous behaviour.
- `src/ui/toast.js` — shared `fadeOut`.
- `src/ui/focus.js` — simplified focusable filter.
- `src/ui/modes.js` — `ASSET_GLYPHS` map.
- `src/core/contracts.js`, `src/vfx/effect-assets.js` — light-rig format and
  version contract, version validation and stamping.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **5/5 passed** |
| Wave 9 regression | **5/5 passed** |
| Full `node --test` | **156/156 passed** (151 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-BTPv4JSL.js` **1,237.60 kB / 361.04 kB gzip** (1,239,126 bytes), SHA-256 `effbab63f2c810c1ed3dd76e06b210138cee532a981bfe0f58bcae3f28825dff`; `index-FuGZefmR.css` 77.08 kB, SHA-256 `ca0876530ef032311c4d512215e52c774b7f3983dc42544f7d7a48a336cd02ee` |
| Bundle movement | +3,972 bytes raw / +1.42 kB gzip versus Wave 9 |
| Task-plan structure | 250 rows, 50 per workstream, **76 done / 0 partial / 174 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

The first wave-10 run caught three wrong test expectations (additive arithmetic,
modifier-only normalisation and a duplicate-source check that runs before mode
validation); the fixtures were corrected and the suites rerun.

### Browser verification (cloud browser, dev server port 3000)

| Workflow | Result |
| --- | --- |
| Registry | 26 shortcuts registered, 16 listed in the guide, `shortcutConflicts()` empty |
| Tool keys through the registry | `q` → `↖`, `w` → `✥`, `e` → `⟳`, `r` → `⤢`; `g` toggled the grid |
| Guide sheet | `?` opened **Studio guide** with 18 rows generated from the registry, focus on **Close** |
| Escape + focus | the dialog left the DOM after its fade and focus returned to the trigger button |
| Scopes | `mod+z` dispatched `tgg:undo` from the viewport scope and did not match the global scope |
| Console | only WebGL `ReadPixels` performance warnings, no runtime errors |

### Remaining

- **174 queued, 0 partial.** Next studio batch: W1-18…W1-20 mobile layout,
  W2-22…W2-25 texture/PBR work, W3-04/W3-12/W3-15 animation tools and
  Workstream 4 host contracts (W4-25 onward).
- Workstream 5 remains intentionally untouched (checkpoint release pass).
- Play/pause could not be exercised in the browser because the universe hub has
  no active clip; the binding itself resolves (`timeline.play`).
- No commit, push or deploy was performed.

## Batch B9 — 2026-11-20 — Wave 9 (pose library, blend layers, shared UI)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B8

- **Dead eviction guard.** The texture-cache eviction compared `oldest !== src`
  before deleting a key, but `oldest` was already the first key that was not
  `src`, so the branch could never be false. The guard is gone and the evicted
  texture is still not disposed, because a material may still sample it.
- **Unbounded uniform set.** Each cache entry kept a `Set` of every uniform ever
  bound for a source, so a material rebuilt many times leaked one uniform per
  rebuild for the life of the entry. The set is cleared after a texture decodes
  and is capped while loading, so repeat material builds no longer accumulate
  dead uniform objects.
- The rest of Wave 8 held up; the only stale text was the `docs/INTEGRATION.md`
  “Not implemented yet” bullet, corrected in this batch.

### Tasks completed

- **W3-05** — pose library. `src/character/pose.js` adds
  `createPoseDocument`/`validatePoseDocument`/`applyPoseDocument` around a
  `tgg-pose` version 1 document holding bone quaternions, bone offsets and the
  facial expression channel set. `savePoseAsset` writes it through the asset
  library, `pose` joins `LIBRARY_KINDS` and `validateLibraryItem`, and applying a
  pose ignores unknown bones and reports them. The character inspector has a
  **Save pose** button and the Library workspace filters and inserts poses.
- **W3-13** — clip blend layers. `clipLayers`, `addClipLayer`,
  `setClipLayerWeight`, `setClipLayerMuted`, `removeClipLayer` and `blendValues`
  let a clip layer another library clip by `clipId` with a 0–1 weight on top of
  its own sampled values; `applyAt`/`sampleTrack`/`readValue` are layer-aware,
  and a layer never recurses into the source clip's own layers. `validateClip`
  rejects unknown layers, duplicate layer ids, weights outside 0–1 and layers
  that point at their own clip. The timeline has a BLEND bar with a source
  select, weight slider, mute, remove and **Add blend**.
- **W1-14** — toast dedupe. `src/ui/toast.js` keys live toasts by kind and
  message: repeating the same toast refreshes its timer and shows a `×n` badge
  instead of stacking a new element, and dismissal frees the key.
- **W1-15** — modal focus trap. `src/ui/focus.js` exports `FOCUSABLE_SELECTOR`,
  `focusableElements`, `focusFirst` and `trapFocus`; `openModal` sets an
  `aria-label` and `tabindex="-1"`, focuses the first control, wraps Tab and
  Shift+Tab at the edges (and pulls focus back when it escaped) and restores the
  previous focus on close. Escape keeps its documented close behaviour.

### Files created

- `src/character/pose.js` — pose document create/validate/apply.
- `src/ui/focus.js` — focusable discovery and modal focus trap.
- `test/program-wave9.test.js` — 5 tests: pose save/apply/unknown-bone reporting
  and validation, blend-layer easing and validation, `blendValues`, toast
  dedupe with a fake DOM, and the focus-trap wrap/restore maths.

### Files modified

- `src/core/contracts.js` — `POSE_FORMAT`/`POSE_VERSION`.
- `src/anim/timeline.js` — clip layer API, `blendValues`, layer-aware
  `applyAt`/`sampleTrack`/`readValue`, extracted `validateTrackList`, layer
  validation in `validateClip`.
- `src/assets/library.js` — `savePoseAsset` and the `pose` apply branch.
- `src/assets/pack.js` — `pose` kind and `validatePoseDocument` in
  `validateLibraryItem`.
- `src/ui/panels.js` — Save pose button, BLEND bar, layer imports.
- `src/ui/settings.js` — `openModal`/`closeModal` focus trap, aria-label and
  focus restore.
- `src/ui/toast.js` — live-toast map, repeat counter and `×n` badge.
- `src/ui/modes.js` — Poses filter, `◑` glyph and empty-state copy.
- `src/vfx/shader-graph.js` — review simplifications (eviction guard, uniform
  set clear).
- `src/styles.css` — `.timeline-layers*` and `.toast-count`.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **5/5 passed** |
| Full `node --test` | **151/151 passed** (146 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-Bxkf07fi.js` **1,233.68 kB / 359.62 kB gzip** (1,235,154 bytes), SHA-256 `2dfe1306a7abcdc61d7194bb6b4bd9e937910d14354486b62e26c2648695c34a`; `index-FuGZefmR.css` 77.08 kB |
| Bundle movement | +9,991 bytes raw / +2.91 kB gzip versus Wave 8 |
| Task-plan structure | 250 rows, 50 per workstream, **72 done / 0 partial / 178 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

### Browser verification (cloud browser, dev server port 3000)

| Workflow | Result |
| --- | --- |
| Studio boot | Universe hub ready; timeline and BLEND bar mounted; only WebGL `ReadPixels` warnings |
| Toast dedupe | Three identical calls produced one element showing `×3` |
| Modal focus trap | Opened on Close; Tab wrapped to the first control, Shift+Tab returned; focus restored to the opener |
| Pose round trip | 19 bones + 7 expression channels saved to IndexedDB, validated, reapplied; probe asset deleted |
| Blend layers | 50% weight sampled `[0,2,0]`, 100% `[0,4,0]`, muted `[0,0,0]`; row rendered; probe clips cleaned up |

### Remaining

- **178 queued, 0 partial.** Next studio batch: W1-16…W1-19 workspace UI,
  W2-22…W2-25 material/PBR nodes, W3-04…W3-19 remaining animation tools and
  Workstream 4 host contracts (W4-25 onward).
- Workstream 5 remains intentionally untouched (checkpoint release pass).
- Mobile/desktop layout was not re-measured this wave; the only layout change is
  the compact BLEND strip.
- No commit, push or deploy was performed.

## Batch B8 — 2026-11-20 — Wave 8 (shader diagnostics, uniform caching, migrations)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B7

- **Loopback handling was duplicated.** `URL.hostname` already returns `[::1]`
  for `http://[::1]`, so the extra `::1` branch and the bracket-retry allowlist
  lookup could never both be reached. One `LOOPBACK_HOSTS` set and the default
  host list now carry the canonical form; no accepted URL changed behaviour.
- **The allowlist checked the wrong URL.** Wave 7 validated the URL handed to
  the loader, but a redirect could leave the allowlisted host. `fetchRemoteAsset`
  now follows redirects itself, re-checks the final response URL, omits
  credentials and returns bytes, so `GLTFLoader.parseAsync` cannot follow a
  second chain.
- The rest of Wave 7 held up: no dead branches, unused parameters or duplicate
  selectors turned up, so filename hygiene, easing, loop regions, markers and
  preview lighting stay as shipped.

### Tasks completed

- **W2-20** — GLSL error line mapping. `compileShaderGraph` records the node
  behind every emitted fragment-shader line and returns `lineMap` (node id,
  type, palette label, subgraph scope); the final Output write is mapped too.
  `shaderErrorReport` parses driver `ERROR: 0:LINE:` output into
  `{ line, message, nodeId, label, scope }` and `describeShaderError` renders
  readable one-line diagnostics. `buildShaderMaterial` stores the map on
  `material.userData.shaderLineMap`; the editor preview installs
  `renderer.debug.onShaderError`, which shows the offending node label in the
  preview status and the mapped lines in the error list.
- **W2-21** — sampler/uniform caching. `textureUniform` now keeps one cache
  entry per source URL: each material still owns its uniform object, while the
  decoded texture is shared and every live uniform is updated when the image
  finishes loading. Unbound Texture nodes share one 1×1 white sampler, the cache
  is bounded to 12 sources (oldest key evicted without disposing a texture that
  a material may still use), and `shaderTextureCacheInfo` /
  `clearShaderTextureCache` support diagnostics and tests. A structural graph
  edit no longer reloads the same image.
- **W4-20 / W4-21** — document migration registries. `adapters.js` gained
  `registerDocumentMigration(format, fromVersion, migrate)` and
  `documentMigrations(format)`. Registration rejects unknown formats, negative
  source versions and non-functions. `importDocument` refuses newer documents,
  applies migrations in ascending order to a copy, requires each result to be a
  document that advances `version`, then re-validates; the result carries the
  applied `migrations`. Built-ins upgrade legacy project and asset-library
  version 0 documents (format/version plus required arrays).
- **W4-24 follow-up** — redirect-safe remote imports. `fetchRemoteAsset`
  validates the original URL, fetches with `credentials: 'omit'` and
  `redirect: 'follow'`, validates the final URL, and returns the bytes.
  `importGLBFromUrl` parses those bytes instead of giving the loader a URL.

### Files created

- `test/program-wave8.test.js` — 4 tests: line map/error attribution, texture
  cache sharing and eviction surface, project and asset-library migrations plus
  registry rejections, and redirect-safe remote fetching.

### Files modified

- `src/vfx/shader-graph.js` — line origins and `lineMap`, `shaderErrorReport`,
  `describeShaderError`, cached sampler uniforms and cache diagnostics, line map
  on built materials.
- `src/ui/shader-editor.js` — maps driver shader errors to nodes in the preview.
- `src/integrations/adapters.js` — migration registry, built-in legacy
  migrations, migration-aware `importDocument`.
- `src/integrations/remote.js` — canonical loopback set and `fetchRemoteAsset`.
- `src/assets/io.js` — remote GLB imports fetch through `fetchRemoteAsset`.
- `test/program-wave7.test.js` — default host list includes `[::1]`.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **4/4 passed** |
| Full `node --test` | **146/146 passed** (142 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-BEYX-vH6.js` **1,223.74 kB / 356.71 kB gzip** (1,225,163 bytes), SHA-256 `9d5870f724b562a3dd43f58ae9bcbb9488601218ca105d6b17d98a3e74e6b09b` |
| Bundle movement | +3.66 kB raw / +1.25 kB gzip versus Wave 7 (line map, cache and migration code) |
| Task-plan structure | 250 rows, 50 per workstream, **68 done / 0 partial / 182 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

### Browser verification (cloud browser, dev server port 3000)

| Workflow | Result |
| --- | --- |
| Studio boot + VFX | Universe hub loaded (10 objects, 1 character, 2 clips, 3 shots); VFX opens the shader graph editor with its preview canvas and the status `Live preview · colour output on an opaque ball` |
| Shader validation | Error panel reads `Validation · valid` / `Graph compiles to GLSL.`; no runtime errors, only WebGL `ReadPixels` performance warnings |
| Texture cache probe (in page, real `TextureLoader`) | Two materials on one data-URL source: cache entries `1`, tracked uniforms `2`, shared texture `true`, loaded `true` after decode |
| Line map probe (in page) | Texture node emitted `vec3 n_tex = texture2D(uTex0, n_uv).rgb …` on line 23; a synthetic driver error on that line reported `GLSL line 23 · Texture: 'sample' : undeclared identifier` |
| Migration probe (in page) | Legacy project and asset-library v0 documents both imported at version 1 with `migrations: [0]` |

### Remaining

- **182 queued, 0 partial.** Next studio batch: W3-05 pose library, W3-13
  clip blend layers, W1-14 toast dedupe and W1-15 modal focus trap; Workstream 4
  continues with real adapter transfers (W4-25 and the remaining transport
  tasks).
- Workstream 5 remains intentionally untouched (checkpoint release pass).
- No commit, push or deploy was performed.

## Batch B7 — 2026-11-20 — Wave 7 (cross-workstream platform batch)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

This wave deliberately spreads across Workstreams 1, 2, 3 and 4 instead of
deepening one subsystem. Workstream 5 stays on its checkpoint and receives the
deferred release pass described in the program.

### Tasks completed

- **W1-26** — export filename sanitizer. `sanitizeFilename` in
  `src/core/files.js` keeps only the leaf segment, replaces filesystem-illegal
  characters, strips leading/trailing dots and spaces, escapes Windows reserved
  device names, preserves the extension when truncating and falls back to
  `tgg-export`. `src/assets/io.js` applies it to every download and to the PNG
  export, so project/GLB/OBJ/JSON names cannot escape the download folder.
- **W2-19** — preview lighting controls. The shader editor preview stage now
  uses a lit matte ball (`MeshStandardMaterial`) with a directional key light
  and an ambient fill; the side panel has Key (0–6) and Ambient (0–2) sliders
  that drive them. The shader ball itself stays unlit by design.
- **W3-06** — animation curve easing. `KEY_EASINGS` and a per-key `ease` shape
  each segment through `easeFraction` inside `sampleTrack`; `smooth` is the
  implicit default, so existing clips sample exactly as before. `linear`,
  `easeIn`, `easeOut`, `easeInOut` and `step` are available, copy/paste keeps
  the curve, `setSelectedKeyEasing` applies it to the selected keys and the
  timeline gained an EASE select. `validateClip` rejects unknown curves.
- **W3-10** — timeline loop region. `loopRegion` reads `clip.loopStart/loopEnd`,
  `setLoopRegion` clamps and validates them, `clearLoopRegion` removes them and
  `tick` re-enters, wraps or stops inside the region (respecting the loop
  toggle). The transport has IN/OUT fields and a clear button; `validateClip`
  rejects a region outside the clip or with the end before the start.
- **W3-11** — timeline markers. `clipMarkers`/`addMarker`/`removeMarker` keep a
  sorted `clip.markers` list with stable ids and clamped times. Markers render
  on the ruler (click seeks, shift/⌘/Ctrl-click removes), the actions row has a
  Marker button, and `validateClip` checks ids, labels and bounds.
- **W4-24** — remote asset URL allowlist. `src/integrations/remote.js` accepts
  only https on an explicit host allowlist (loopback http is allowed for
  development), rejects URLs with embedded credentials and malformed input, and
  `importGLBFromUrl` enforces it before a loader runs. Hosts can extend the list
  with `setRemoteAssetAllowlist`.

### Files created

- `src/core/files.js` — filename sanitizer.
- `src/integrations/remote.js` — remote asset URL policy and allowlist.
- `test/program-wave7.test.js` — 5 tests: filename hygiene, remote allowlist,
  easing curves and copy/paste, loop-region wrapping/stopping/validation, and
  marker add/sort/remove/validation.

### Files modified

- `src/assets/io.js` — sanitized downloads and PNG export; remote URL check in
  `importGLBFromUrl`.
- `src/ui/shader-editor.js` — preview key/ambient lights and sliders.
- `src/anim/timeline.js` — easing, loop region, markers, validation, copy of
  per-key easing, and `insertKey` accepts an easing.
- `src/ui/panels.js` — IN/OUT region controls, Marker action, ruler markers,
  EASE select, scrub guard for marker clicks, region apply helper.
- `src/styles.css` — marker flags, region/ease controls, preview lighting block.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New wave tests | **5/5 passed** |
| Full `npm test` | **142/142 passed** (137 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-BUUceGhu.js` **1,220.08 kB / 355.46 kB gzip** (1,221,492 bytes), SHA-256 `404edd591b3a2e92a833d37893baad14a300a830ace923b74c13fca31add3493` |
| Task-plan structure | 250 rows, 50 per workstream, **64 done / 0 partial / 186 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

### Browser verification (cloud browser, dev server port 3000)

| Workflow | Result |
| --- | --- |
| Studio boot | Universe hub renders; 10 scene objects, 1 character, 2 clips, 3 shots |
| Timeline markers | Marker button added `Marker 1 · 0.00s`; `.timeline-marker` count `0 → 1` on the ruler |
| Loop region | IN `0.0`/OUT `4.0` → OUT `2.0` reported “Loop region 0.50–2.00s.” and kept `0.5/2.0`; IN `3.0` was refused with “The loop end must be after its start.” and the fields stayed `0.5/2.0` |
| Shader preview lighting | VFX → Open shader graph editor opens; preview light sliders are Key `0–6` (2.2) and Ambient `0–2` (0.6); palette lists Comment and Texture |
| Layout | Mobile 390×844: `scrollWidth 390`, nav and timeline visible, no horizontal overflow; desktop 1440×900: `scrollWidth 1440`, no overflow |
| Console | Only WebGL `ReadPixels` performance warnings, no runtime errors |

The first focused run caught one wrong marker-label expectation (numbering
depends on the existing marker count); the test was corrected and rerun.

### Remaining

- **186 queued, 0 partial.** Next safe studio batch: W2-20 error line mapping,
  W2-21 uniform caching, W1-14/W1-15 shared UI, W3-05 pose library and W3-13
  blend layers. Workstream 4 continues with W4-20/W4-21 migration registries.
- Workstream 5 remains intentionally untouched this wave (checkpoint release
  pass at the end).
- No commit, push or deploy was performed.

## Batch B6 — 2026-11-20 — Wave 6 (comment/group nodes, constant, normal, texture)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Fresh-eyes review of Batch B5

- **Palette subtitles moved into the registry.** The palette picked its small
  label with a `type.id === 'subgraph'` branch. Node types now carry an optional
  `note` (`subgraph` → “nested graph”, `comment` → “note / group”, `texture` →
  “image map”), so the palette has one rule and new types declare their own
  caption.
- **Layout columns simplified.** `layoutGraph` decided source nodes with a long
  `||` chain; it now uses one `SOURCE_TYPES` set that the new source nodes join.
- **Delete delegates.** `removeNode` repeated the not-found/output guards that
  `removeNodes` already owns; it is now a one-line delegation.
- **Clipboard had no concept of groups.** Reviewing the B5 clipboard while adding
  comments showed that a copied comment would have carried raw member ids that
  do not exist after a paste. Paste now remaps membership to the copied ids and
  drops members that were not copied; `removeNodes` prunes deleted members. Both
  paths are tested, so a pasted or edited group can never point at a missing
  node.

The B5 test that asserts the `vec3` search results was updated for the two new
`vec3` node types (Normal and Texture); search behaviour itself is unchanged.

### Tasks completed

- **W2-13** — comment and group nodes. `comment` is a registry node with no
  sockets and no emitted expression, so it is skipped by the compiler and only
  carries `text`, `width`, `height` and `members`. `groupNodes` snapshots once,
  sizes a dashed frame around the selected nodes and inserts it behind them; a
  drag on the frame moves its members, and the inspector edits the note text,
  width/height and can release the members. Validation checks the text type and
  that every member still exists. Adding a Comment with a selection groups it;
  adding one with no selection makes a plain note.
- **W2-14** — texture node. `texture` samples `uTex<n>` with an optional `uv`
  input, a `data:image/…` source and a brightness multiplier. `compileShaderGraph`
  assigns one sampler per Texture node in traversal order (nested graphs
  included) and returns `textures: [{ name, src }]`; the fragment shader declares
  exactly the samplers in use. `buildShaderMaterial` binds a 1×1 white
  `DataTexture` immediately and swaps in the loaded image (sRGB, repeat) in the
  browser, so a graph is never unrenderable. The inspector has Choose/Replace
  image (8 MB/4096 px guard from `readTextureFile`), Clear image and brightness.
- **W2-15** — constant node. `constant` emits a float literal or `vec2(...)` /
  `vec3(...)` broadcast from one value; `params.type` drives the socket type
  through `nodeDefinition`, and validation rejects a non-numeric value or an
  unknown type. The inspector has a type select and a numeric value.
- **W2-16 / W2-18** — Time and Fresnel already existed in the registry; this
  batch added the compiler tests that pin their emitted expressions (`uTime`,
  the rim term) and the single-`gl_FragColor` invariant.
- **W2-17** — normal node. `normal` is a `vec3` source emitting
  `normalize(vNormalW)`.

### Files created

- `test/graph-node-types.test.js` — 6 tests: typed constants and type errors,
  normal/time/fresnel expressions, texture sampler declaration and material
  uniforms (unbound, bound, two textures, invalid source), comment
  validation/compile isolation, grouping/copy/delete membership, and palette
  notes/search for the new types.

### Files modified

- `src/vfx/shader-graph.js` — `normal`, `texture`, `constant` and `comment`
  node types; registry `note`; typed constant emitter; `nodeDefinition` for
  constants; validation for constants, texture sources and comments; per-node
  sampler assignment and `textures` in the compile result; sampler uniforms with
  a white fallback texture in `buildShaderMaterial`.
- `src/vfx/graph-editor.js` — new defaults and aliases; `SOURCE_TYPES` layout;
  `groupNodes`; comment membership pruning on delete and remapping on paste;
  `removeNode` delegation.
- `src/ui/shader-editor.js` — registry-driven palette notes, Comment grouping
  from the palette, comment rendering (dashed frame, note text, group drag),
  shared `nodeHead`, inspector for comment/constant/texture, image picker.
- `src/styles.css` — comment frame, note text and note editor.
- `test/graph-node-selection.test.js` — updated `vec3` search expectation.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New node-type tests | **6/6 passed** |
| Focused shader-graph batch (new + B5 + subgraph + graph editor + shader updates/undo) | **30/30 passed** |
| Full `npm test` | **137/137 passed** (131 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-DhjVSoU8.js` **1,213.85 kB / 353.26 kB gzip** (1,215,239 bytes), SHA-256 `82475a11266d97e583b4d9a5a3cf4a42744827bff42d0a9095e5eab5bb0804d6` |
| Task-plan structure | 250 rows, 50 per workstream, **58 done / 0 partial / 192 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

The first focused run caught three wrong expectations in the new tests (an
Output with no colour edge, `group` also matching Subgraph, and the old `vec3`
search list) plus the shape of the float-constant fixture; the fixtures were
corrected and the suites rerun. Browser UI was not clicked for this batch: the
comment frame, texture picker and node inspectors are covered by the Node suite
and the production build only.

### Remaining

- **192 queued, 0 partial.** Next: W2-19 preview lighting controls, W2-20 error
  line mapping, W2-21 uniform caching, then W3-04…W3-19 animation tools.
- Texture images are reloaded whenever a structural edit rebuilds a material;
  W2-21 uniform caching is the natural place to cache them per graph/source.
- No commit, push or deploy was performed.

## Batch B5 — 2026-11-20 — Wave 5 (palette search, graph multi-select, node clipboard)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W2-10** — node search. `searchNodeTypes(types, query)` requires every
  whitespace-separated term to appear in the node label, id, socket names,
  socket types or an alias table (`vec3` finds the colour nodes, `perlin` finds
  Noise, `rim` finds Fresnel, `nested` finds Subgraph). The palette gained a
  live search field and an explicit “No node matches …” state; the results use
  the same node buttons, so adding a filtered node is unchanged. Inside a
  subgraph the searchable set includes the Input node.
- **W2-11** — multi-select graph nodes. Editor selection became an id list with
  `isNodeSelected`, `selectNode({ additive })`, `clearSelection` and
  `removeNodes`. Shift/⌘/Ctrl-click toggles a node in or out of the selection,
  plain clicks replace it, canvas clicks clear it, and add/connect/undo/redo
  keep the selection consistent with the graph. Dragging any selected header
  moves the whole group with one undo entry; Delete removes the selection as one
  undo step and still refuses to remove the Output node. The inspector shows the
  group size instead of one node's parameters when several are selected.
- **W2-12** — graph copy/paste. `copyNodes` snapshots the selected nodes and only
  the edges whose ends are both selected. `pasteNodes` inserts them with fresh
  type-indexed ids, offsets each paste from the previous one, remaps internal
  edges, selects the pasted group and records one undo entry. The editor
  clipboard is a tagged `tgg-shader-graph-nodes` payload that is never saved
  with the graph or exported; Copy/Paste buttons sit with Undo/Redo and
  ⌘C/⌘V work from the canvas. The Output node is never duplicated, and `input`
  nodes only paste inside a subgraph, where they are valid.

### Files created

- `test/graph-node-selection.test.js` — 5 tests: search by label/type/alias,
  selection replace/toggle/clear and undo coherence, multi-node deletion as one
  edit with Output refusal, copy/paste id remapping/offsets/undo, and clipboard
  scope rules (Output dropped, Input gated, malformed payloads refused).

### Files modified

- `src/vfx/graph-editor.js` — node search and aliases, id-list selection helpers,
  `removeNodes`, node clipboard (`copyNodes`/`pasteNodes`,
  `GRAPH_CLIPBOARD_FORMAT`), selection maintained by add/connect/remove,
  undo/redo, load and graph scopes.
- `src/ui/shader-editor.js` — palette search field, Copy/Paste controls and
  shortcuts, additive selection on node headers, group drag, group inspector
  text, multi-node Delete, and a Delete-key path that now pushes the edited
  graph to the scene like the node × button.
- `src/styles.css` — `.graph-search`.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| New node-editor tests | **5/5 passed** |
| Focused graph batch (new + subgraph + graph editor + shader undo/update) | **24/24 passed** |
| Full `npm test` | **131/131 passed** (126 before this batch) |
| `npm run build` | exit 0, `dist/assets/index-CmlnoKQ9.js` **1,207.15 kB / 351.25 kB gzip** (1,208,498 bytes), SHA-256 `6eeda82e4c76ee5e76dd746315987d1d82a1a4c4c2dbc4fcdfebe543097d66f3` |
| Task-plan structure | 250 rows, 50 per workstream, **52 done / 0 partial / 198 queued** |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

Browser UI verification was not run for this batch: palette search, multi-select
and copy/paste were exercised through the Node suite and the production build
only, not clicked in a browser. The first focused run caught one wrong test
expectation (the `MULT` query also matches Tint through its alias) and the suite
was corrected and rerun.

### Remaining

- **198 queued, 0 partial.** Next: W2-13…W2-21 comments/groups, texture,
  constant, time, normal and fresnel nodes, preview lighting, error line mapping
  and uniform caching, then W3-04…W3-19 animation tools.
- Graph entities are still one flat node list per scope: node groups/comments
  (W2-13) will need a collapsible frame concept on top of this selection model.
- No commit, push or deploy was performed.

## Batch B4 — 2026-11-20 — Wave 4 (subgraphs, timeline key editing)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W2-08** — subgraph node type. `subgraph` nodes declare their sockets in
  `params.inputs` and embed a nested graph in `params.graph`; `input` nodes are
  the subgraph-only socket markers. `nodeDefinition(type, node)` resolves those
  sockets per node, so validation, the editor and the compiler all agree.
  `validateShaderGraph` checks the nested graph, undeclared/duplicate/mistyped
  sockets, a missing inner input node and the float-output contract. The palette
  adds a subgraph from a working tint pattern and opens its inner graph, with a
  back button, breadcrumb hint and Escape. Input sockets are named uniquely and
  their name/type are editable.
- **W2-09** — subgraph flatten/compile pass. `compileShaderGraph` compiles each
  nested graph inline: inner node names are prefixed with the subgraph node id
  and inner input nodes are bound to the parent expressions, recursively for
  nested subgraphs. The fragment shader still has exactly one `gl_FragColor`.
- **W3-08** — multi-select timeline keys. `selectTimelineKey` supports replace
  and additive (shift/meta/ctrl) selection, `isKeySelected` drives the selected
  key style and `selectedKeyCount` gates the toolbar; selection belongs to one
  clip and resets when the active clip changes. `deleteSelectedKeys` removes
  keys across tracks and drops empty tracks.
- **W3-09** — timeline copy/paste keys. `copySelectedKeys` groups keys by track
  identity (`targetId`, bone, path) with offsets relative to the earliest key,
  preserving values and track groups; `pasteKeys` pastes at the playhead (or an
  explicit time), snaps the paste origin with the timeline quantum, recreates
  missing tracks, overwrites a nearby key instead of duplicating it and extends
  the clip duration to the last pasted key.

### Fresh-eyes simplification of Batch B3

- The timeline no longer loads `seek` through `import('../anim/timeline.js')`
  from modules that already import the same module statically. The two dynamic
  call sites made the HMR module graph hold a second instance, which is why the
  previous browser check had to fall back to DOM state; `seek` is now a normal
  static import and the scrub/key-click paths are one-liners.
- `trackGroupLabel(clip, groupId)` searched the whole clip for one track. It is
  replaced by a private `trackTargetLabel(track)` used where the track is
  already in hand.

### Fresh-eyes review of Batch B4

Reading the new code back found two state bugs the first tests missed; both are
fixed in this batch.

- **Subgraph undo leaked between scopes.** The editor kept one undo stack while
  it switched from a parent graph to an inner graph. Undoing after returning to
  the parent could restore an inner graph (with `input` nodes, which are only
  valid inside a subgraph) into the parent canvas and corrupt the editor state.
  Graph scopes now suspend and restore their own undo/redo stacks
  (`pushGraphScope`/`popGraphScope`), and leaving a scope rebinds saved parent
  states to the edited inner graph, so a later parent undo cannot silently
  revert subgraph work.
- **Timeline selection highlight went stale.** After additive key selection, a
  plain click cleared the selection state but left the earlier keys styled as
  selected, because the click handler only toggled its own element. Key elements
  now carry their track and time and every key is re-synced after a click.

New coverage: a scope-isolation/history-rebinding test in
`test/subgraph-nodes.test.js`, which is now 5 tests.

### Files created

- `test/subgraph-nodes.test.js` — 5 tests: sockets and flattening, the named
  validation failures, nested subgraph flattening, editor socket creation and
  scoped undo history.
- `test/timeline-key-editing.test.js` — 5 tests: multi-select/toggle and clip
  reset, cross-track deletion, copy/paste with groups and offsets, paste
  overwriting an existing key, snapped paste and an empty clipboard.

### Files modified

- `src/vfx/shader-graph.js` — `input`/`subgraph` node types, dynamic
  `nodeDefinition`, subgraph validation, flatten pass, `starterSubgraph`,
  `subgraphDefaults`, `syncSubgraphPorts`.
- `src/vfx/graph-editor.js` — subgraph and input defaults, unique input socket
  names, node-aware connections and port geometry.
- `src/ui/shader-editor.js` — inner-graph navigation (enter/back/Escape), palette
  that offers Input nodes inside a subgraph, socket and output inspectors, guards
  on save/apply/load while editing inside.
- `src/anim/timeline.js` — key selection and clipboard API, duration extension on
  paste, `trackTargetLabel` simplification.
- `src/ui/panels.js` — static `seek`, selected key state and shift-click, Copy/
  Paste keys, selection-aware delete; removed two dynamic timeline imports.
- `src/styles.css` — `.track-key.selected`.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.
- Review follow-up: `src/vfx/graph-editor.js` (scoped undo/redo helpers),
  `src/ui/shader-editor.js` (uses them while navigating subgraphs),
  `src/ui/panels.js` (selection re-sync after a key click).

### Verification

| Check | Result |
| --- | --- |
| New subgraph and timeline tests | **10/10 passed** |
| Full `npm test` | **126/126 passed** (116 before this batch, 125 before the review) |
| `npm run build` | exit 0, `dist/assets/index-5ZA1I_d7.js` **1,203.32 kB / 349.90 kB gzip** (1,204,633 bytes), SHA-256 `cee64ee81d6364bd3458eda235ce831effb8c4bed00b41067173978768f86b94` |
| Task-plan structure | 250 rows, 50 per workstream, **49 done / 0 partial / 201 queued** |
| Dynamic timeline imports | none left in `src/` |
| Frozen checkpoint | SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

Browser UI verification was not repeated for this batch: the new subgraph editor
navigation and timeline key selection were exercised through the Node suite and
the production build only, not clicked in a browser.

### Remaining

- **201 queued, 0 partial.** Next: W2-10…W2-21 node search, multi-select graph
  nodes, copy/paste, comment/group, texture/constant/normal nodes and PBR, then
  W3-04…W3-19 animation tools, W4-20/W4-21 migrations and host contracts.
- W2-11 graph node multi-select belongs with W2-12 graph copy/paste; the
  subgraph editor currently has single-node selection.
- No commit, push or deploy was performed.

## Batch B3 — 2026-11-20 — Wave 3 (shader graph contracts, track groups, snapping)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W2-06** — shader graph version contract. `validateShaderGraphAsset` enforces
  the asset version and delegates to `validateShaderGraph`, which now rejects an
  unknown graph format or a graph newer than `SHADER_GRAPH_VERSION`.
  `ensureGraphId` stamps the format and version, so saved assets and live
  materials carry the contract.
- **W2-07** — shader graph migration hook. `migrateShaderGraph` applies registered
  migrations in order (version 0 → 1 adds format, version, opacity and edges),
  refuses a migration that does not advance the version and re-validates.
  `shaderFromAsset` migrates a legacy graph before building the material.
- **W3-03** — animation track groups. Tracks can carry an explicit `group`;
  otherwise they group by their target. `clipTrackGroups` returns ordered groups
  with tracks and indexes, `setTrackGroup` moves tracks into a named group and
  `renameTrackGroup` renames one. The timeline renders collapsible group headers
  with a track count and double-click rename; `validateClip` rejects an empty
  group name.
- **W3-07** — timeline snapping options. `TIMELINE_SNAP_OPTIONS` provides off,
  frame, 0.1 s, 0.25 s and 0.5 s; `setTimelineSnap` stores the mode and
  `snapTime` quantizes (frame mode follows the clip fps). `seek` snaps by default
  with an explicit `{ snap: false }` escape, and transform/pose key insertion
  snaps to the playhead quantum. The timeline exposes a SNAP select.

### Files created

- `test/timeline-tools.test.js` — 3 tests: grouping/moving/renaming tracks,
  rejection of an empty group, and snapping of seeks and key insertions.

### Files modified

- `src/vfx/shader-graph.js` — graph format/version validation, graph stamping,
  shader graph migration registry and `migrateShaderGraph`.
- `src/anim/timeline.js` — snap options and `snapTime`, snapped `seek` and key
  insertion, track group API and group validation.
- `src/ui/panels.js` — collapsible track groups with counts and rename, SNAP
  control in the timeline actions, group-aware track summary.
- `src/styles.css` — group header button/count and snap control styling.
- `test/asset-version-contracts.test.js` — 2 new shader graph tests.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Browser verification (cloud browser, port 3000)

Environment presets and project reload with the versioned env document:

| Check | Result |
| --- | --- |
| VFX studio preset click | `City Night` → `Salt Flats`; active button moved, live state `saltFlats` |
| Project env document | `app.project.env` = `saltFlats`, `format: tgg-environment`, `version: 1` |
| Save → switch to studio → load | saved `cityNight` restored with `fog #0a0714`, format/version intact |
| Future environment document | `version: 99` rejected by `applyEnvironment`; live preset stayed `cityNight` |
| Console | only WebGL `ReadPixels` performance warnings, no runtime errors |

Timeline tools (clean reload, checked through the DOM because dynamic imports
create a separate HMR module instance):

| Check | Result |
| --- | --- |
| Track groups | `1 group · 9 tracks`, header `Nova 9` |
| Collapse / expand | rows `9 → 0 → 9`, header triangle toggles |
| SNAP control | options `off, frame, 0.1, 0.25, 0.5`; selecting `0.5` re-renders with it active |
| Snapped seek through the UI | clicking the `0.25s` key moved the playhead to `0:00.50` (12.5% of 4 s) |
| Snap reset | restored to `off` after the check |

### Verification

| Check | Result |
| --- | --- |
| New shader and timeline tests | **5/5 passed** |
| Focused shader/timeline/asset batch | **40/40 passed** |
| Full `npm test` | **116/116 passed** |
| `npm run build` | exit 0, `dist/assets/index-BAP8HWbb.js` **1,194.83 kB / 347.34 kB gzip**, SHA-256 `aae40a42a7d5ef5ae566d6b2da06282926c9198a502d173574b307e75de4cc40` |
| Task-plan structure | 250 rows, 50 per workstream, **45 done / 0 partial / 205 queued** |
| Frozen checkpoint | SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

### Remaining

- **205 queued, 0 partial.** Next: W2-08…W2-21 subgraphs, nodes and PBR,
  W3-04…W3-19 animation/timeline tools, W4-20/W4-21 migrations and host
  contracts.
- Track renaming uses `window.prompt` in the timeline; a dedicated group editor
  belongs with W3-08/W3-13 multi-select and blend layers.
- No commit, push or deploy was performed.

## Batch B2 — 2026-11-20 — Wave 2 (W2 textures/materials, W3 version contracts)

**State:** DEVELOPMENT (frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W2-02** — material asset version validation. `validateMaterialAsset` now
  rejects a zero, non-integer or future `version` before the descriptor is read.
- **W2-03** — texture slot validation. `validateTextureSlots` checks the slot id,
  the `data:image/...` payload and every entry in one pass and names the failed
  slot; material descriptors delegate to it instead of keeping a private list.
- **W2-04** — texture size guard. `validateTextureDataUrl` rejects a payload over
  8 MB encoded or 4096 px per side, warns above 2048 px (PNG IHDR and JPEG SOF
  headers are read from the first 256 KiB), and `readTextureFile` refuses an
  oversized upload before it reaches a material.
- **W2-05** — texture memory report. `textureMemoryReport` reports per-slot
  mime/dimensions/encoded bytes and estimated GPU bytes (RGBA with mipmaps),
  plus totals and unknown-dimension count.
- **W3-01** — clip version contract. `CLIP_FORMAT`/`CLIP_VERSION`; `validateClip`
  rejects a newer clip or an unknown format and treats a legacy clip with no
  version as version 1; `addClip` stamps new clips.
- **W3-02** — clip migration hook. `migrateClip` applies registered migrations in
  order (version 0 → 1 adds the format, version, fps and loop flag), refuses a
  migration that does not advance the version, and re-validates the result. The
  library runs it when a clip asset is inserted.
- **W3-20** — particle asset version contract. `particleDocument` serializes a
  live Points system with `tgg-particle` version 1, preset, params and transform;
  `validateParticleDocument` rejects newer versions, unknown presets and bad
  parameter types. `validateParticleParams` is now the single rule set shared
  with effect assets.
- **W3-30** — environment asset version contract. `environmentDocument`,
  `validateEnvironmentAsset` and `applyEnvironmentAsset`; every saved project
  environment is stamped `tgg-environment` version 1, and `applyEnvironment`
  refuses an unsupported document with a diagnostic instead of half-applying it.

### Files created

- `test/texture-slots.test.js` — 5 tests: data-URL metadata, slot errors, size
  guard and warning, memory totals, material version + texture guard.
- `test/asset-version-contracts.test.js` — 4 tests: clip stamping/rejection,
  migration, particle documents, environment round-trip and rejection.

### Files modified

- `src/create/materials.js` — texture data-URL metadata, slot validation, size
  guard, memory report and guarded texture uploads.
- `src/create/material-assets.js` — material asset version check; descriptor
  textures use the shared slot rules.
- `src/anim/timeline.js` — clip format/version policy, clip stamping, migration
  registry and `migrateClip`.
- `src/assets/library.js` — clip assets migrate on insert; pack download uses
  the shared `downloadBlob`.
- `src/vfx/particles.js` — particle document contract and shared parameter rules.
- `src/vfx/effect-assets.js` — reuses `validateParticleParams`.
- `src/vfx/environment.js` — environment document contract, validation and
  guarded application.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Wave 1 review — simplifications

Reviewed the whole Wave 1 change; removed surface that no caller, test or
contract used. No behaviour changed beyond the items above.

- `src/assets/library.js` — removed an unused `view` re-export and replaced a
  hand-rolled anchor/object-URL download with the shared `downloadBlob`.
- `src/assets/pack.js` — removed the per-entry `version` written into packs. No
  reader consumed it; `validateLibraryItem` and the library item adapter already
  carry the format version.
- `src/assets/io.js` — removed the `appNameSafe()` helper that always returned the
  same constant.
- `src/integrations/adapters.js` — dropped the unused second `toDocument`
  argument and collapsed an equivalent ternary in `documentToLibraryAsset`.
- `src/game/avatar.js`, `src/game/runtime.js` — `createPlaceholderAvatar` returns
  its group (the only property any caller read) and the unused `markerRadius`
  capsule field is gone.
- `src/ui/settings.js` — the diagnostics download reuses `downloadBlob` instead
  of repeating the anchor/object-URL block.
- `src/ui/modes.js` — the export-pack toast collapsed a ternary whose branches
  were the same expression.

Kept intentionally: the embedded camera-occlusion source in
`src/game/camera-occlusion.js`. The standalone export needs its own copy, and
`test/camera-occlusion.test.js` runs both implementations against the same
geometry so they cannot drift.

### Verification

| Check | Result |
| --- | --- |
| New texture and version-contract tests | **9/9 passed** |
| Affected suites (new + phase6 assets + integration contract/adapters + project persistence) | **31/31 passed** |
| Full `npm test` | **111/111 passed** |
| `npm run build` | exit 0, `dist/assets/index-mrzl6zxV.js` **1,190.97 kB / 346.02 kB gzip**, SHA-256 `20f5afa6642de9d8767e98fbb52259d1c05859f707407bd876bc1cc76cf217e2` |
| Task-plan structure | 250 rows, 50 per workstream, **41 done / 0 partial / 209 queued** |
| Frozen checkpoint | SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |
| Working game artifact | not regenerated; 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |

During the focused run the new slot test caught a real defect: an invalid data
URL was still listed in the validated slot metadata. Only validated slots are
returned now; the suite was rerun.

No browser check was run for this batch: the changed paths are asset validation,
version policy and runtime document contracts, covered by the Node suite. The
standalone game artifact and the frozen checkpoint were not touched.

### Remaining

- **209 queued, 0 partial.** Next: W2-06…W2-21 shader graph and PBR, W3-03…W3-19
  animation/timeline, W4-20/W4-21 migrations and the rest of the host contracts.
- Wave 1 simplifications are recorded above; no further cleanup is pending.
- No commit, push or deploy was performed.

## Batch B1 — 2026-11-20 — Wave 1

**State:** DEVELOPMENT (working artifact advanced; frozen checkpoint untouched)
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W4-06 / W4-07** — project import and export adapters.
- **W4-08 / W4-09** — asset-pack import and export adapters.
- **W4-10** — GLB adapter with base64 transport and glTF magic validation.
- **W4-11** — shader-graph adapter.
- **W4-12** — material adapter.
- **W4-13** — lighting (light-rig) adapter.
- **W4-14** — VFX effect adapter.
- **W4-15** — character adapter (params + pose, rebuilt with a fresh rig).
- **W4-16** — animation clip adapter.
- **W4-17** — film adapter.
- **W4-18** — game-export metadata adapter.
- **W4-19** — single library-asset adapter.
- **W4-49** — every manifest document service has an adapter; JSON and GLB
  transport round-trips are tested, not just module exports.
- **W1-09** — diagnostics report download.
- **W1-33** — library pack import flow in the Library workspace.
- **W1-48** — diagnostics report panel in Settings.
- **W5-07** — follow-camera occlusion under overhead geometry, in the live game
  mode and the standalone export.
- **W5-17** — shared controller capsule configuration.
- **W5-18** — authored character bound to the exported controller.

### Files created

- `src/integrations/adapters.js` — 12-service adapter registry, version policy,
  JSON/GLB transport, library mapping and manifest coverage check.
- `src/assets/pack.js` — pure asset-pack and library-item validation.
- `src/character/asset.js` — portable character document and rebuild.
- `src/game/avatar.js` — `PLAYER_CAPSULE` and authored-avatar tagging.
- `src/game/camera-occlusion.js` — ray/AABB follow-camera solver plus embedded
  export source.
- `test/integration-adapters.test.js` — 8 adapter and exchange tests.
- `test/camera-occlusion.test.js` — 5 live/embedded solver tests.
- `artifacts/program-wave1-desktop.png`, `...-mobile.png`, `...-library.png`,
  `...-game-camera.png` — browser evidence.

### Files modified

- `src/core/contracts.js` — character, animation, film, game-export and
  library-asset formats.
- `src/integrations/manifest.js` — new formats and lighting, character,
  animation and film services.
- `src/assets/library.js` — pack export/import, per-item validation, character
  reinsertion, integration diagnostics. Browser exchange caught a missing
  `ASSET_LIBRARY_VERSION` import introduced by the refactor; fixed and retested.
- `src/assets/io.js` — project export through the adapter; JSON import now
  recognises projects, packs and single assets and saves assets to the library.
- `src/game/runtime.js` — capsule config, occlusion obstacles and occluded
  follow camera.
- `src/game/exporter.js` — embeds occlusion, tags and binds the authored avatar.
- `src/ui/modes.js` — Library Import pack / Export pack controls.
- `src/ui/settings.js` — Diagnostics panel with rows, copy, download and clear.
- `test/game-export.test.js` — avatar tag/binding and export-source assertions.
- `scripts/export-bridge-game.mjs` — rejects an export without avatar binding or
  camera occlusion.
- `artifacts/wp2-game-export-fixed.html` — regenerated working game.
- `docs/PROGRAM-250.md`, `docs/INTEGRATION.md`, `docs/CHECKPOINTS.md`.

### Verification

| Check | Result |
| --- | --- |
| Adapter, camera and game-export batch | 23/23 passed |
| Full `npm test` | **102/102 passed** |
| `npm run build` | exit 0, `dist/assets/index-NMjfRzGm.js` **1,186.24 kB / 344.18 kB gzip**, SHA-256 `e58ccb964628337ac5b7a8ed45cfce918820e242066a98d017c8cf8053239616` |
| Task-plan structure | 250 rows, 50 per workstream, 33 done / 0 partial / 217 queued |
| Game browser, avatar binding | `bound = TGG_PLAYER_AVATAR`, placeholder capsule hidden |
| Game browser, camera occlusion | under deck camera `y = 3.502` (deck underside `3.7`), distance `3.572` vs `4.793` in the open |
| Studio desktop 1440×900 | ready, no page errors, scrollWidth `1440`, no overflow |
| Studio mobile 390×844 | ready, scrollWidth `390`, no overflow |
| Diagnostics panel | opens in Settings with Copy report / Download report / Clear log |
| Library controls | Import pack and Export pack present in the Library workspace |
| Browser exchange | material adapter → file import → IndexedDB saved; pack export 2 → reimport 2; cleanup left 0 |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |
| Frozen checkpoint | SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`, unchanged |

### Integration boundaries tested

- Project document → JSON → version validation → `applyWorld`.
- Character document → JSON → fresh character with the same params and pose.
- Material and shader assets → JSON → applied to a live mesh.
- Animation and film documents → JSON → validated clips and shots.
- GLB bytes → base64 → JSON → identical bytes; non-GLB header rejected.
- Library pack → entry-by-entry validation → injected writer; invalid entries are
  reported and skipped, not silently dropped.
- Browser: adapter document → `File` → `importFiles` → IndexedDB library;
  library pack export → reimport.
- Future versions, unknown formats, malformed JSON and invalid payloads rejected
  before the studio or library is mutated.

### Remaining

- **217 queued, 0 partial.** Next: W4-20/W4-21 migrations, W4-22…W4-48 host
  contracts, W1/W2/W3 studio breadth, W5 game systems.
- The frozen checkpoint intentionally predates W5-07/W5-18; the working artifact
  carries both and is not a checkpoint until the release batch re-freezes it.
- No commit, push or deploy was performed.

## Batch B0 — 2026-11-20 — Wave 0

**State:** VERIFIED CHECKPOINT
**Plan:** `docs/PROGRAM-250.md`
**Checkpoint:** `docs/CHECKPOINTS.md`

### Tasks completed

- **W1-08** — bounded diagnostics log (`src/core/diagnostics.js`).
- **W4-01** — shared contract constants (`src/core/contracts.js`).
- **W4-02** — project format/version enforcement (`src/core/project.js`).
- **W4-03** — asset-pack format/version validation (`src/assets/library.js`).
- **W4-04** — integration manifest and module registry
  (`src/integrations/manifest.js`).
- **W4-05** — host integration documentation (`docs/INTEGRATION.md`).
- **W5-01** — verified game checkpoint recorded and frozen.
- **W5-02** — checkpoint restore procedure documented.
- **W5-03** — collision review and probe API trim.
- **W5-04** — grounded ledge fall fix.
- **W5-05** — falling-past-roof regression.
- **W5-06** — browser deck-edge fall validation.

Carried from the immediate defect pass in this conversation: W5-03/W5-04/W5-05
were implemented in `src/game/exporter.js` and
`test/game-export.test.js`; this batch re-reviewed and simplified them, then
revalidated.

### Files created

- `src/core/contracts.js`
- `src/core/diagnostics.js`
- `src/integrations/manifest.js`
- `test/integration-contract.test.js`
- `test/diagnostics.test.js`
- `docs/INTEGRATION.md`
- `docs/PROGRAM-250.md`
- `docs/CHECKPOINTS.md`
- `docs/LEDGER.md`
- `checkpoints/game-verified-2026-11-20.html`

### Files modified

- `src/game/exporter.js` — removed unused probe API surface.
- `scripts/export-bridge-game.mjs` — removed climbable decorative rails from the
  deck edge; re-exported the artifact.
- `src/core/project.js` — shared format constants and `projectFormatError`.
- `src/assets/library.js` — shared library constants and `assetPackError`.
- `src/integrations/tgg.js` — bridge event now comes from the shared contract.
- `src/main.js` — diagnostics capture for fatal boot, runtime errors,
  unhandled rejections and autosave failures.
- `test/project-persistence.test.js` — format/version contract test.
- `README.md`, `docs/PHASES.md` — test count, build size and wave evidence.
- `artifacts/wp2-game-export-fixed.html` — regenerated bridge game.
- `artifacts/wp2-game-bridge-deck.png`, `...-fall.png`, `...-landed.png` —
  deck-edge browser evidence.
- `artifacts/program-wave0-desktop.png`, `...-mobile.png` — studio layout
  evidence.

### Verification

| Check | Result |
| --- | --- |
| Focused contract/persistence/diagnostics/game tests | 18/18 passed |
| Full `npm test` | 87/87 passed |
| `npm run build` | exit 0, 1,157.24 kB / 335.24 kB gzip |
| Task-plan structure | 250 unique IDs, 50 per workstream |
| Game under-bridge walk/jump | floor `0`, jump peak `0.77`, no roof snap |
| Game deck-edge fall | airborne at `y=4.10`, maxRise `0`, landed `0` |
| Studio desktop 1440×900 | ready, no page errors, no horizontal overflow |
| Studio mobile 390×844 | ready, no page errors, no horizontal overflow |
| Checkpoint hash | `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` |

### Remaining

- **237 queued, 1 partial** in the 250-task program.
- Camera occlusion under overhead geometry: **W5-07**.
- Every service adapter and remote sync contract: W4-06…W4-49.
- The 250-task plan is broad; this batch deliberately delivered a narrow,
  verified integration foundation rather than claiming the whole program.
- No commit, push or deploy was performed.
