# Checkpoints

## Release candidate — 2026-11-21 (Wave 62)

| Field | Value |
| --- | --- |
| State | **RELEASE CANDIDATE** |
| Branch | `freebuff/e1c48f12cf7c9824967c2dbd` |
| Program position | **250 done / 0 partial / 0 queued / 0 blocked** |
| Build | `dist/assets/index-DR9plKdp.js`, 1,735,107 bytes / 545.81 kB gzip |
| Build SHA-256 | `75c41298ecfb13ac5536fceaa4ca4d6a8fe1d0b50364f19549fa842b8919f853` |
| HTML SHA-256 | `cd862d27c10d2c96f752ee8e15a5ba8ebabd0d7097d9e03dc1fc585e4ca9ce88` |
| Preserved 1.0 build | `artifacts/tgg-1.0-build/`, JS SHA-256 `bcfe9abcae47fa0ff3537d463306bbec305728308e434991de54707fc3aebeea` |
| Offline runtime | `public/game-runtime.js`, 692 KB, SHA-256 `72fc8d93dc507f30145dc208db6a402d135f4dcc07631f5719e9496035f0a7f6` |
| Offline verification file | `artifacts/tgg-offline-verify.html`, 1,470,779 bytes |
| CDN fallback verification file | `artifacts/tgg-cdn-verify.html`, 763,508 bytes, SHA-256 `c504fbed0e03066ccab576e3d72551ffce51c183e4df49479987e964ee2630bc` |
| Collectible export verification file | `artifacts/tgg-offline-collectible.html`, 1,470,798 bytes, SHA-256 `f48648529ea6f7a4df5e37694519f7922eda1760243e8421bde446b750fb3538` |
| Creator workflow export | `artifacts/tgg-creator-workflow.html`, 1,305,718 bytes, SHA-256 `b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054`; exported from production bundle `dist/assets/index-DR9plKdp.js`; carries the Wave animation (`AnimationMixer`) and 1 Embers particle system (420 points) |
| Creator workflow screenshots | `artifacts/tgg-creator-game.png` (865,631 bytes, SHA-256 `546df0c25b0c7860cad1e1feffea6c0716404ffcbf6f497d88b437cc1970a465`); `artifacts/tgg-creator-win.png` (522,653 bytes, SHA-256 `e3ac2cc162716c1c1c42fd5e159921b0fe4be8883a3faf82b82b9c2628220817`) |
| Tests | **508/508 passed** |
| Core audit | **8/8 ready** |
| Integration audit | **9/9 ready** |
| Desktop | 1440×900 studio + Play + export, no horizontal overflow |
| Mobile | 390×844 standalone game, touch controls, timer, no overflow |
| Readiness | `release-ready`; exported games carry the authored Wave animation and Embers VFX. Remaining limitations: `browRaise` has no exported blendshape, root motion is controller-owned, sprite-sheet particles use the soft-sprite fallback, and physical-camera mocap needs hardware |
| RC frozen artifact | `checkpoints/tgg-1.0-rc-2026-11-21.html`, 1,305,718 bytes, SHA-256 `b8caca81ba5258aa369a24cd3c5973ea8d8b9f536ea4ea8270bb85ab4b903054` — exported from production bundle `index-DR9plKdp.js` and re-verified (750 points, animation moving, 420 particles drawn) |
| Frozen checkpoint | 508,435 bytes, SHA-256 `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` — unchanged |
| Working game artifact | 510,675 bytes, SHA-256 `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` — unchanged |

### Evidence

- Browser core audit: project format and round-trip, asset exchange, 15
  timeline tracks, 27 materials, 19 bones, 3 film shots, budget gate.
- Browser integration audit: manifest (12 services), adapters (12), bridge
  schema rejection, FreeBuff handshake, health, asset picker, save/open and
  sync queue.
- Offline export loaded with external CDNs blocked: canvas ready, game timer
  advanced, no page errors.
- CDN export loaded with the primary `esm.sh` origin blocked: jsdelivr supplied
  Three and GLTFLoader, canvas ready, timer advanced, no page errors.
- Touch-enabled 390×844 context: joystick drag moved the avatar **1.96 m** and
  the knob reset on release.
- Desktop game evidence: typed core collectible scored 750; moving platform
  moved from `x=-1.95` to `x=-2.33` without accumulating drift.
- Film evidence: shot version restore and scrub to `Medium — Wave` at 5.2 s.
- VFX evidence: DOF, grading and 2³ LUT applied/cleared through the live
  composer. Point geometry is still not baked into the GLB; the standalone
  runtime recreates each authored particle system from the manifest with the
  studio shader. Embers exported **420 points** and
  `renderer.info.render.points` reported **420** during play.
- Creator workflow: Aria + stage/world + materials + reusable stage kit + Wave
  clip + Embers + four-shot hero-reveal film + core pickup, saved, reloaded,
  exported and played. Save/reload/export preserved the core type and the
  exported game scored **750** with `1 / 1` collected.
- Animation evidence: `Wave` changes UpperArmR, ForearmR, Head and expression
  channels between 0 s, 0.8 s and 1.6 s. The regenerated standalone game starts
  an `AnimationMixer` on bound Aria; ForearmR/UpperArmR/Head quaternions changed
  across samples and kept changing during play. `browRaise` is named in the
  export warning because it has no exported blendshape.
- Production-bundle acceptance: exported from `dist/assets/index-DR9plKdp.js`
  through the Game panel. The dialog showed exactly **1** warning (“Wave” …
  `browRaise`) and no particle warning; the manifest reported
  `animation.warnings: 1` / `vfx.warnings: 0`. The regenerated game scored
  **750** with **1/1**, animated Aria, and drew **420** Embers points.
- Cross-project reuse: `Obsidian Stage Kit` loaded into a second project with
  the original `0b0d12` material and provenance `Creator 1.0 QA`.

This is a local release candidate. Nothing was committed, pushed, published or
deployed.

## Verified checkpoint — 2026-11-20 (Wave 0)

| Field | Value |
| --- | --- |
| State | **VERIFIED CHECKPOINT** |
| Branch | `freebuff/e1c48f12cf7c9824967c2dbd` |
| Game artifact | `artifacts/wp2-game-export-fixed.html` |
| Frozen copy | `checkpoints/game-verified-2026-11-20.html` |
| Size | 508,435 bytes |
| SHA-256 | `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` |
| Scene | Bridge Run: ground, 4.2 m deck, four pillars, east stairs, two collectibles |
| Embedded spawn | `[0, 0, 7]` |
| Scene fallback | `-2` |
| Game GLB validation | clean, no warnings |

### Evidence

- Focused game-export tests: **8/8**.
- Contract, persistence, diagnostics and game focused batch: **18/18**.
- Full suite: **87/87**.
- Production build: exit 0, `dist/assets/index-a6zK0LWt.js`
  **1,157.24 kB / 335.24 kB gzip**, SHA-256
  `e4b7a79f122869123d4bd7e0ba4338a86f80adfd49d3197646280a88e0d52e2f`.
- Browser, under-bridge walk/jump: deck top `4.2`, avatar floor `0`, jump peak
  `0.77`, airborne floor `0`, landed `0`.
- Browser, deck-edge fall: airborne from `y = 4.10` with floor `0`, never rose,
  landed `y = 0`.
- Browser, studio boot: desktop 1440×900 and mobile 390×844, no page errors, no
  horizontal overflow.

Screenshots:

- [bridge opening](../artifacts/wp2-game-bridge-opening.png)
- [under deck](../artifacts/wp2-game-bridge-walk.png)
- [mid-jump](../artifacts/wp2-game-bridge-jump.png)
- [on deck](../artifacts/wp2-game-bridge-deck.png)
- [mid-fall](../artifacts/wp2-game-bridge-fall.png)
- [landed](../artifacts/wp2-game-bridge-landed.png)
- [studio desktop](../artifacts/program-wave0-desktop.png)
- [studio mobile](../artifacts/program-wave0-mobile.png)

### Source state

- `src/game/exporter.js`: callable surface probe with `top` and `nearest`;
  `floorAt` clears `grounded` when the floor drops away; airborne step `0.02`.
- `scripts/export-bridge-game.mjs`: reproducible bridge-scene export.
- Shared contracts, integration manifest and diagnostics are studio-side only;
  the game artifact does not include them.

### Known limitation (frozen copy)

The frozen copy still has the Wave 0 follow camera: it uses the topmost surface
probe, so the camera can sit below an overhead deck and frame it out of view.
This is fixed in the working development artifact (W5-07 below); the frozen
checkpoint is deliberately not rewritten.

## Working development artifact — Wave 1 (not frozen)

| Field | Value |
| --- | --- |
| State | **DEVELOPMENT** |
| Artifact | `artifacts/wp2-game-export-fixed.html` |
| Size | 510,675 bytes |
| SHA-256 | `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63` |
| Frozen checkpoint | unchanged, `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e` |
| New behaviour | authored avatar bound to the controller; follow-camera occlusion |

### Evidence

- Full suite: **102/102**. Adapter/camera/game batch: **23/23**.
- Production build: exit 0, `dist/assets/index-NMjfRzGm.js`
  **1,186.24 kB / 344.18 kB gzip**, SHA-256
  `e58ccb964628337ac5b7a8ed45cfce918820e242066a98d017c8cf8053239616`.
- Browser, avatar binding: `bound = TGG_PLAYER_AVATAR`, placeholder capsule
  hidden, 19 occluder meshes.
- Browser, under-deck camera: `y = 3.502` against a deck underside of `3.7`;
  distance `3.572` versus `4.793` in the open.
- Studio desktop 1440×900 and mobile 390×844: ready, no overflow.

Screenshots:

- [game camera under deck](../artifacts/program-wave1-game-camera.png)
- [studio desktop](../artifacts/program-wave1-desktop.png)
- [library pack controls](../artifacts/program-wave1-library.png)
- [studio mobile](../artifacts/program-wave1-mobile.png)

Waves 2–21 changed studio asset contracts, shader graphs, timeline, characters,
import/export tools, keyboard handling, responsive layout, graphics resilience
and shared UI only (texture validation,
clip/particle/environment/shader-graph versions, track groups, snapping, subgraph
nodes, multi-select keys and copy/paste, palette search, graph node multi-select
and copy/paste, comment/group nodes, constant/normal/texture nodes and sampler
uniforms, filename hygiene, key easing, loop regions, clip markers, preview
lighting, the remote asset allowlist and redirect check, GLSL error line mapping,
sampler texture caching, document migration registries, the pose library, clip
blend layers, additive layers, toast dedupe, the modal focus trap, the keyboard
shortcut registry with conflict detection, light-rig version validation, the
mobile safe-area pass, bottom-sheet mode navigation, the responsive rail audit,
WebGL context-loss recovery, bone track mirroring, texture atlas export and the
physical PBR extensions for anisotropy, clearcoat and transmission, reflection
probes, live-sky PMREM refresh and Radiance HDRI import/export, light shadow
descriptors with cascade splits, spot-light cookies and real RectAreaLights,
full-frame lens presets, orthographic selection framing and the camera
safe-frame overlay, the cinematic and battery render profiles, the 30 fps
render cap and adaptive pixel ratio, GPU timer diagnostics, the draw-call
budget report, texture compression hints, glTF extension reporting, the GLB
fallback report, GLB embedded-texture limits, layered terrain materials,
terrain export fallback reporting, terrain distance LOD, terrain
normal-map generation, selectable scene complexity budget presets with
profile-owned draw-call ceilings, the host bridge manifest handshake, a bounded
bridge message schema with event versioning and coded error reporting, the
integration health report, a bounded, redacted diagnostics report, the AI provider
error taxonomy, the storage abstraction, provider rate-limit cooldowns and
retry/backoff, an ack-gated offline asset-sync queue, conflict metadata, export
integrity manifests, import verification, game/environment export metadata,
terrain collision tags, slope limits and capsule collision, jump buffering and
coyote time, the project template registry and picker, the three lighting
presets with their save/load document, the integration settings summary, the
recent-project index, rename validation, the last-good autosave backup, the
material preset audit, distance particle LOD, the secrets-boundary audit and
the game lighting preset, the dirty-unload guard, autosave retry hint, undo
labels, import-size limits, terrain surface/LOD collision metadata, the
particle preset library, integration feature flags, diagnostic redaction and
step-down smoothing, the fatal boot diagnostics screen, snapshot diff summaries,
import extension/MIME checks and the drag-drop queue, audio cue markers, VFX
timeline tracks, the user-scoping contract, telemetry opt-in and water collision
metadata, renderer capability reports, library tag filtering and thumbnail
fallbacks, the offline status pill, motion blur, asset provenance, configurable
collectible radius and exported-game HUD diagnostics, plus a timeline VFX key
control; library sorting, rename/tags, duplication and quota reporting; project
provenance; spawn markers, pause/resume and the exported loading screen; the
exported game’s HUD toggle and motion-blur appearance were verified in the
browser); the working
artifact was not regenerated and remains 510,675
bytes,
SHA-256
`0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 61 verification (2026-11-21)

- Shared `upsertTrackKey` owns VFX/shader/camera key insert, replace and remove;
  focused track-key tests **20/20**, camera-shake tests **2/2**, full suite
  **478/478**.
- Production build exit 0, `dist/assets/index-CSVCsV7g.js` **1,681.99 kB /
  530.34 kB gzip** (1,683,861 bytes), SHA-256
  `6d4b24e9a0af8aae770729d5bbd5c214e00faa1210209eb229a404ece17e89ff`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Browser: `Shake` enabled shake and moved the camera from `[3.4,2.4,4.6]` to
  `[3.570,2.282,4.425]`; `Shake off` restored the base and cleared the state.
  Test state was removed afterwards.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 60 verification (2026-11-21)

- Full suite **476/476**; production build exit 0,
  `dist/assets/index-BCLw9DaT.js` **1,682.28 kB / 530.08 kB gzip** (1,684,157
  bytes), SHA-256
  `1612d17fcb6af1d8f73ab9f5c668766612702ac7d29313d6bd585a49e3e136b5`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Browser: the `SHADER` control created `shader:time` at 1.20 s/value 7; the
  `CAMERA` control created `camera:target` at 1.50 s. Test mesh and tracks were
  removed. An import mismatch found during this check was fixed before build.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 59 verification (2026-11-21)

- Full suite **471/471**; production build exit 0,
  `dist/assets/index-BfsHAwIO.js` **1,675.51 kB / 528.74 kB gzip** (1,677,363
  bytes), SHA-256
  `a1fa4596f33e43345d2e28574203dcd59b905dedcc3f5cf9aaca9e5e88158ca2`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Browser: a real shader graph accepted opacity/time keys (0.9/0 → 0.42/3.5);
  the environment transition completed from studio to desertDusk; fail-closed
  deletion survived its review recheck. Seeded data was removed and the
  environment restored.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 58 verification (2026-11-21)

- Full suite **468/468**; production build exit 0,
  `dist/assets/index-BBDohYFH.js` **1,674.07 kB / 528.33 kB gzip** (1,675,931
  bytes), SHA-256
  `f890e6b36203dc12fbd4b7f51832a6af041d3ce30ae54afbde01cdb3e336d52f`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Browser: missing and declined backup confirmation left the seeded asset
  intact; confirmed deletion cleared it. Mocap reported four real checks true;
  recording selected VP9/Opus. An embers probe exposed live `uEmission` at 2.5.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 57 verification (2026-11-21)

- Full suite **465/465**; production build exit 0,
  `dist/assets/index-AObQMdBO.js` **1,674.15 kB / 528.34 kB gzip** (1,676,003
  bytes), SHA-256
  `9488cefa741855b8b5ebeb059ed718ca8ef7bb3c493c21db049bf9b05649ba17`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Browser: declining the backup confirmation left both seeded assets intact;
  the confirmed retry cleared them. Mocap reported all six capability checks
  true; recording selected `video/webm;codecs=vp9,opus` with canvas capture.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 56 verification (2026-11-21)

- Full suite **461/461**; production build exit 0,
  `dist/assets/index-Bk7i8yPP.js` **1,671.18 kB / 526.97 kB gzip** (1,673,019
  bytes), SHA-256
  `77dd4fe9c66d34a1d9d5a0f1e8d0537d96694d1c05d493d7e1b076bca4500f68`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Exported mobile profile at 390×844, DPR 2: canvas **487/390 = 1.25** pixel
  ratio, `antialias:false`, HUD and interaction prompt present.
- Seeded 2 library assets; bulk delete produced a 359,778-byte backup with both
  names and left 0 assets. A project export carried SHA-256
  `159de300…672027` and re-verified. Settings stored `schemaVersion:1`.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 55 verification (2026-11-21)

- Full suite: **457/457**; production build exit 0,
  `dist/assets/index-7OwgBAmE.js` **1,669.66 kB / 526.45 kB gzip** (1,671,499
  bytes), SHA-256
  `3e7d6494bf49934a8e7ece4f435f4fcae5a32fdbaf1adee8dbbfc862f8e0e21f`; CSS
  `index-rzFJEiB3.css` 84,094 bytes, SHA-256
  `d7ee403bae756f778d3dbd5e89cb655fa8eadce5f9bb19afc5d6a294d1aa6ed2`.
- Browser: six spawned signals showed `Signal node · 4.2 m`; a hidden signal
  returned on the next Play run; Best refreshed to 444 after a 444-point run.
  The export template asserts the mobile quality profile and prompt element.
  Spawned signals and the test score record were removed.

### Wave 54 verification (2026-11-21)

- Full suite: **453/453**; production build exit 0,
  `dist/assets/index-BfzSluK-.js` **1,667.79 kB / 525.88 kB gzip** (1,669,626
  bytes), SHA-256
  `819795f6163aefacbc9eea54c87ebe3645317550de1021a622b182f4f191bcea`; CSS
  `index-DhsS44hh.css` 83,835 bytes, SHA-256
  `6f7e7c384770485390fcb36270b92cc9e1f7a02653a2d97e9b6539c778b0cf80`.
- Browser: Best refreshed from 0 to 555 after Play stopped; the budget button
  reported 27 meshes, 15,695 tris and 0.52 MB GLB with 2 warnings; a cancelled
  warning prompt returned `cancelled` and wrote no file. Test score data was
  removed.

### Wave 53 verification (2026-11-21)

- Full suite: **449/449**; production build exit 0,
  `dist/assets/index-zTUQ3Ndz.js` **1,665.25 kB / 524.98 kB gzip** (1,667,075
  bytes), SHA-256
  `93876f316ff5d276ed74627f9d59f43de8d2d129178417cabe253d1cacb6e84e`; CSS
  `index-DhsS44hh.css` 83,835 bytes, SHA-256
  `6f7e7c384770485390fcb36270b92cc9e1f7a02653a2d97e9b6539c778b0cf80`.
- Browser: the reviewed library still pages 8 + 5 and recovers from a no-match
  filter; touch deadzone gave 0 speed and edge push 5.2 m/s; a 0.95 gamepad
  axis gave 4.94 m/s; a jump created one audio cue; a 740-point run saved and
  displayed Best 740. Test assets and the score record were removed afterwards.

### Wave 52 verification (2026-11-21)

- Full suite: **444/444**; production build exit 0,
  `dist/assets/index-BR87VK9X.js` **1,659.48 kB / 522.85 kB gzip** (1,661,306
  bytes), SHA-256
  `b7e227301c60ea325df40376ff1adb428b37a2371dcd24ccdeeeb163ebaa4900`; CSS
  `index-DhsS44hh.css` 83,835 bytes, SHA-256
  `6f7e7c384770485390fcb36270b92cc9e1f7a02653a2d97e9b6539c778b0cf80`.
- Browser: history depth saved `50`; 13 catalog assets paginated 8 + 5;
  no-match search showed Clear filters and restored the page; a simulated
  IndexedDB failure showed the error panel and Retry toast, and Retry recovered
  the catalog. Seeded assets were removed afterwards.

### Wave 51 verification (2026-11-21)

- Full suite: **440/440**; production build exit 0,
  `dist/assets/index-DQxSantL.js` **1,657.04 kB / 522.07 kB gzip** (1,658,859
  bytes), SHA-256
  `7b47c03a45e23b514612553b5165c16422e82a3f1d5afacf6c519eea505b21f6`; CSS
  `index-Ce3osuxB.css` 83,393 bytes, SHA-256
  `d6a352c6d8de3dd6ccae2b4c4ca61e8984f0db6a12a83066a2695b9930158690`.
- Browser: walking off the stage in Play produced a real fall and “Returned to
  the spawn point.”; the exported game fell from `2.66, 0.06` to `6.58, -13.13`
  and reset to spawn with `respawns 1`. Outliner navigation retained focus;
  selection back/forward and focus mode worked by button and shortcut; mobile
  diagnostics filled the viewport; game settings loaded at sensitivity `1.5`
  with hints off; a studio checkpoint restored the timer from `0:03.69` to
  `0:02.79`; a one-pickup export showed the completion summary and exported
  pause controls.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

### Wave 50 verification (2026-11-21)

- Full suite: **444/444**; production build exit 0,
  `dist/assets/index-CpxESCW3.js` **1,646.23 kB / 518.96 kB gzip** (1,648,019
  bytes), SHA-256
  `17291a44ddfc987f1ebd6036c95a3023a68dae8fc80ef2b1e91804035feea854`; CSS
  `index-CNX0Lxg0.css` 82,501 bytes, SHA-256
  `d19a9193bbcbb3b00925d9a463ab7359fc2bb61c4b9484bacf7fe9761db6575e`.
- Browser: outliner ArrowDown/End/Home moved selection with focus; autosave
  interval persisted `5`; FreeBuff host reported as detected from a global;
  catalog search `pilot` matched saved provenance; two spawn points exported
  `const SPAWN = [0,1.05,0]`; a corrupt GLB showed the error overlay and Continue
  kept the fallback canvas.
- Frozen checkpoint unchanged at 508,435 bytes and
  `e6f502542bd4bc254484e1f19ed12d4e92768f880538711b85d4bbf07e14226e`.
- Working artifact unchanged at 510,675 bytes and
  `0c8e104f626f61d256d34143773619f77b1bff013038989273e5e23d28e44f63`.

This artifact is not a checkpoint. Re-freeze it only in the release batch after
W5-48/W4-50 complete.

## Release candidate

Not started. The release candidate is gated on W5-48 and the final integration
tasks; see `docs/PROGRAM-250.md`.

## Restore procedure

1. Confirm the frozen copy hash still matches the value above:
   `sha256sum checkpoints/game-verified-2026-11-20.html`.
2. Copy it over the working artifact only when intentionally restoring:
   `cp checkpoints/game-verified-2026-11-20.html artifacts/wp2-game-export-fixed.html`.
3. Run `node --test test/game-export.test.js` and the full `npm test`.
4. Do not overwrite `checkpoints/game-verified-2026-11-20.html` with an
   unverified build. Record a new checkpoint file for a new verified state.
