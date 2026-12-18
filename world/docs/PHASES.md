# Delivery phases

TGG Creative Universe was built modularly so each discipline can evolve without
destabilising the others. This is the implementation record for v0.1.

## Phase 0 — Foundation

- Vite + Three.js (`0.160.0`) app shell, no UI framework.
- Shared event bus, app state, selection registry, preferences, base64 helpers.
- Renderer with ACES tone mapping, shadows, orbit/transform controls, bloom composer, camera presets, screenshots, raycasting.
- Project model with snapshot undo/redo, autosave, `.tggcu.json` import/export.
- Studio shell: nine-mode navigation, outliner, inspector, context footer, toasts, settings modal, mobile docks.

**Status:** complete.

## Phase 1 — 3D creation

- 12 parametric primitives and 21 set/prop generators.
- 22 material presets, per-material inspector controls.
- Mesh modifiers: tessellate, simplify, relax, displace, mirror, spherify, twist, flatten, merge.
- Vertex sculpt brushes: inflate, deflate, flatten, pinch, noise; symmetry and live cursor.
- Import/export: GLB, glTF, OBJ, PNG, project JSON.

**Status:** complete. Sculpting works on static meshes and bakes raw geometry into the project.

## Phase 2 — Characters and rigging

- Procedural humanoid mesh (skinned), 19 bones, weighted skinning.
- Parametric body: height, build, shoulders, hips, head size, arm/leg length.
- Face morphs (head width, jaw, cheek, brow, nose, lips, eye size/spacing, chin), eye/brow/mouth parts, five hair styles.
- Expression channels: smile, jaw, brow raise, blink, brow angle.
- Wardrobe colours, presets, randomiser, clone, save-to-library.
- Two-bone IK and pose helpers in `character/rig.js`.

**Status:** complete. Characters serialize as parameters + pose, not meshes.

## Phase 3 — Animation and motion capture

- Timeline with per-object transform tracks, per-bone quaternion tracks and expression tracks.
- Scrubbing, playhead, loop, speed, clip duration, key add/delete, clip CRUD.
- Eight procedural clips (idle, walk, run, dance, wave, jump, cheer, stretch).
- Motion capture: MediaPipe Pose + Face loaded on demand, live rig driving, take recording baked to editable keyframes; graceful fallback if the camera or model is unavailable.
- Asset library integration for clips.

**Status:** complete. Mocap models are fetched from a CDN on first use.

## Phase 4 — Scanning & Reality Capture

- Camera capture studio (webcam, image upload, or video frame sampling) with a capture session per scan.
- Shape-from-silhouette voxel carving, surface-nets meshing, mesh cleanup, polygon reduction and a cylindrical photo-sampled texture atlas.
- Coverage and image-quality gates before reconstruction; a job cannot complete without a validated GLB.
- Scale/orientation controls, reference-height support, library opt-in, GLB export and re-import.
- Human/body and face scans can become ordinary rigged characters while the raw scan remains a separate asset.
- Depth capability detection with an explicit RGB/photo fallback; depth frames are not fabricated.
- Environment capture: lighting/palette path plus optional volume reconstruction. A panorama is explicitly not treated as a room mesh.

**Status:** implemented and exercised end-to-end on rendered test sources. Phase
4.1 below supersedes the original verification notes: the body, face, video,
browser textured-GLB re-import, library-filter and mobile flows were verified in
the browser. Physical camera and depth hardware remain unavailable here.

## Phase 5 — VFX and environments

- Ten environment presets with sky shader, sun/hemi/rim lighting, fog, ground material and exposure.
- Nine particle systems with colour, speed, gravity, opacity and size controls.
- Six animated surface shaders applied to selections and serialized by preset.
- Bloom controls and post-FX toggle.
- Environment capture integrated with the scan studio.

**Status:** complete.

## Phase 6 — Film and video

- Shot model: name, scene, duration, camera A→B, subject, clip/action, prompt, transition.
- Local storyboard generator with three camera languages; AI storyboard ops.
- Director playback with letterbox, captions, shot progress and camera interpolation.
- Still export (PNG, up to 2560×1440) and WebM shot/film recording via `MediaRecorder`.
- Recordings saved to the asset library; DAW cue-sheet bridge for TGG hosts.

**Status:** complete. Recording is video-only WebM and browser-dependent.

## Phase 7 — Games

- Third-person controller: WASD/arrows, run, jump, orbit camera, touch joystick.
- Collectible tagging, pickup rings, score/timer HUD, win state.
- Standalone HTML export: scene baked to GLB, compact controller, runs from static hosting.

**Status:** complete. Exported games need a WebGL browser and network access to the Three.js CDN.

## Phase 8 — AI direction

- Provider abstraction: local planner, Google AI Studio (Gemini), TGG AI (OpenAI-compatible).
- Local intent planner for characters, props, primitives, VFX, environments, clips, films, games, expressions and camera moves.
- Provider JSON op planning with validation and a scene-op executor.
- Chat console with apply/preview, auto-apply toggle, suggestions and provider status.
- Keys held only in browser `localStorage`; optional face-vision integration.

**Status:** complete. Providers are optional; the local director always works.

## Phase 9 — Assets, integrations, delivery

- IndexedDB library (characters, objects, clips, films, games, videos) with thumbnails.
- TGG bridge: manifest discovery, asset import, postMessage export, DAW cue sheets. Never edits another project.
- Demo universe (Nova on stage) with two clips and a three-shot film.
- Responsive PC/mobile layout, keyboard shortcuts, help and settings.
- Production build verified with `vite build`; live browser boot verified with the demo scene, timeline and storyboard populated.

**Status:** complete for v0.1.

## Creative Universe Phase 1 — Hub and shared pipeline

### Audit

- The nine production modes shared one viewport, project model, history stack and
  IndexedDB library, but there was no central workspace or unified asset view.
- The existing demo (Nova // Signal), clips, film, persistence and undo/redo were
  healthy and are preserved unchanged.
- Preview 503s were isolated to individual dev-module requests through the cloud
  preview proxy; direct retries returned 200. The production build is a single
  JS/CSS bundle, so production-preview verification is the relevant delivery
  check.

### Delivered

- Universe is the default mode and the TGG brand returns to it. The `0` shortcut
  opens it without changing the existing `1`–`9` mappings.
- Full-stage production hub: project hero, live stats, nine studio launch cards,
  shared asset browser, filters, search and pipeline actions.
- Compact Universe rail for production stats, import, save-selection, library and
  AI actions.
- `assets/pipeline.js` normalizes live characters, scene roots, clips and the
  current film alongside library assets. Library assets can jump to their studio
  or be inserted; storage failures leave the live catalog available.
- Scanner and Motion cards open their existing immersive studios; all other cards
  route to the matching production mode.

### Verification

- `npm test`: 8 regression tests pass, including the asset catalog, library
  merge/filter/storage failure, clip/film/character undo/redo and save/load.
- `npm run build`: production bundle succeeds.
- Browser-verified: hub boot, all nine launchers (including Scan and Motion
  overlays), live asset → studio jumps, clip → timeline, library save/insert,
  search filtering, brand return, `0` shortcut and the restored Nova demo.

**Status:** complete for Creative Universe Phase 1.

## Creative Universe Phase 2 — 3D engine and asset studio

### Audit

- The existing Create workspace already covered primitives, props, modifiers,
  sculpting, material presets, camera presets, environments and GLB/OBJ export.
  The real gaps were texture management, asset validation, a Create-side asset
  studio and device-aware rendering profiles.
- The Nova demo, save/load, autosave, undo/redo, character, clips and film
  systems were preserved. The Phase 1 hub and shared catalog remain the entry
  point; Phase 2 extends them rather than replacing them.
- Hub import/export/save handlers duplicated wiring. Launch and asset-action
  plans now live in `src/ui/wiring.js` and are shared by the hub and tests.

### Delivered

- Six PBR texture slots (base colour, normal, roughness, metalness, ambient
  occlusion, emissive) in the material inspector. Images are read as data URLs,
  applied to Three.js PBR maps and serialized through material descriptors so
  they survive project save/load and shared-library insertion.
- Structural GLB/glTF validation in `src/assets/validate.js`: container headers,
  JSON chunks, required scenes/meshes/accessors/buffers, image references and
  external-resource detection. Invalid imports fail with a readable message
  before the loader runs.
- A Create **3D Asset Studio** section with live catalog counts, shared-catalog
  jump, GLB/glTF/OBJ import, validation, GLB export, save-to-library, camera
  composition presets, environment selection and render profiles.
- Render profiles in `src/create/render-profiles.js`: Auto, High (desktop),
  Balanced and Mobile. Profiles control pixel ratio, shadows, sun shadow-map
  size and bloom, persist in settings, and apply at boot.
- Character and clip payload foundations are retained in the shared library;
  object assets validate before insertion and preserve geometry and PBR maps.
- `src/ui/wiring.js` replaces duplicated hub launch/action decisions; all nine
  studio cards and catalog actions resolve through tested, pure plans.
- Regression tests for real GLB round-trip, corrupt GLB rejection, external
  glTF rejection, object validation, texture save/load and library insertion,
  character/clip payloads, render profiles and hub/studio/asset wiring.

### Verification

- `npm test`: **22/22 pass**, including a real GLB written by the exporter and
  read back through the validator and loader, plus texture persistence and hub
  wiring. No browser or WebGL is required for the suite.
- `npm run build`: succeeds with Vite 5.4.21; production JS is 997.75 kB
  (283.20 kB gzip), CSS 66.46 kB (13.27 kB gzip).
- Desktop browser flow: created a cube, changed position, tessellated it to 72
  vertices, applied a base colour and a real 16×16 PNG base-colour map, ran
  validation (`1 mesh · 72 verts · 1 texture`), saved it to the library, checked
  that the stored payload retained its geometry and texture data URL, exported
  a GLB, re-imported that downloaded file with one textured mesh, and reopened
  the saved asset from the Library with its texture intact.
- Exported asset inspection: `file` identifies a glTF binary model, version 2,
  4,180 bytes; validation reports one mesh, 72 vertices, 24 triangles, one
  material, one texture and one 2,480-byte binary chunk.
- Render profile: switching to Mobile in a 390×844 viewport produced a live
  pixel ratio of 1 and disabled shadows; Auto was restored afterwards.
- Mobile layout: at 390×844 the page scroll width stays 390 px, the slide-in
  studio is usable, a primitive can be added, and the mode panel fits without
  page-level horizontal overflow. See
  [mobile studio](../artifacts/phase2-mobile-studio.png).
- Production preview: the built app boots the Nova demo (nine studio cards, 11
  outliner roots), serves only the hashed production bundle and demo chunk (no
  `/src/` requests), has no console errors, and the Create workspace validates
  a new cube in the production build. See
  [desktop 3D Asset Studio](../artifacts/phase2-asset-studio.png).

### Limitations

- Texture maps are stored as data URLs in the project and library. Large images
  increase save size and memory use; compress textures before import.
- glTF import accepts single-file `.glb` or embedded-data `.gltf`. External
  buffers and image files are rejected instead of being silently dropped.
- Validation is structural, not full Khronos conformance or a guarantee that a
  third-party viewer will render a file identically. KHR extension behaviour is
  delegated to the loader.
- Auto profile selection happens at boot from viewport width and touch
  capability; resizing or switching devices later requires choosing a profile.
- The desktop acceptance flow used the dev build; the production build was
  independently verified for boot and Create/validate. Touch gestures such as
  orbit and pinch were not re-run as an automated mobile gesture suite.

**Status:** complete for Creative Universe Phase 2.

## Creative Universe Phase 3 — Character production, rigging and animation

### Audit

- The Phase 2 character builder already had a 19-bone skinned humanoid, body
  proportions, face morphs, hair/wardrobe colours and expression channels. The
  gaps were wardrobe variety, accessories, facial blendshape access, skin-weight
  inspection, a visible skeleton, transform-key editing, clip duplication,
  rigged/animated GLB proof and an honest mocap capability path.
- The existing Character, Animate, timeline, inspector, library and GLB systems
  were extended. The Universe hub, Create workspace, shared catalog and Nova
  demo were not rebuilt or replaced.
- The cloud preview had intermittent 503s on individual dev-module requests.
  Verification therefore used the production bundle, which loads as one JS/CSS
  asset pair and does not depend on those per-module proxy requests.

### Delivered

- **Character creator:** four top styles (tee, long-sleeve, jacket, tank), six
  accessory styles (earrings, none, headphones, cap, glasses, chain), three
  fabric finishes (matte, satin, leather), configurable accessory colour, hair,
  skin/wardrobe colours and the existing body/face controls. Characters still
  save to the shared catalog as parameter payloads.
- **Facial foundations:** four real morph targets on the head geometry (smile,
  jaw, pucker, frown) exposed as expression sliders and editable expression
  channels. The default Nova appearance and the clean demo are unchanged.
- **Rigging:** `character/rig.js` now exposes the bone hierarchy, generated
  skin-weight inspection, a serialized rig descriptor and descriptor
  validation (19 bones, 2,703 weighted vertices, 2 max influences).
  `character/rig-visual.js` draws a real viewport-only skeleton overlay that is
  excluded from GLB export. Rig descriptors serialize with character save/load
  and are validated before library insertion.
- **Animation:** selective position/rotation/scale keys (`Key move`, `Key
  turn`, `Key scale`), transform keys, clip validation, clip duplication and
  clip library insertion with validation. The Animate panel refreshes when the
  active clip changes, so generated or duplicated clips select immediately.
- **Interoperability:** `assets/io.js` builds a `THREE.AnimationClip` from the
  editable timeline and exports a rigged character GLB carrying skin, skeleton
  and the active clip. Mouth expression tracks become glTF morph-weight
  animation; the four blendshapes export with the names `smile`, `jaw`,
  `pucker` and `frown`. Import preserves glTF animations, validates skins and
  animation channels, and previews the first imported animation with an
  `AnimationMixer`. Rig helpers are hidden from export.
- **Mocap:** `mocapCapabilities()` and `cameraErrorMessage()` distinguish an
  available camera API, unsupported browsers, missing devices and denied
  permission. The studio keeps controls visible but disables recording when no
  camera exists. No tracking, skeleton motion or take is simulated.

### Verification — tested

- `npm test`: **31/31 pass**. The new suite covers customization (top,
  accessories, fabric, accessory colour, four blendshapes), rig hierarchy and
  skin validation, skeleton overlay lifecycle, pose/expression and rig
  persistence, explicit transform keys, playback, stop, duplication, clip
  library insertion, mocap capability reporting, and a real rigged animated
  GLB with a named mouth morph-weight channel written, validated, loaded and
  re-imported.
- `npm run build`: succeeds (Vite 5.4.21). Production JS is 1,031.89 kB
  (293.60 kB gzip), CSS 67.04 kB (13.39 kB gzip), demo chunk 4.05 kB.
- **Desktop Character UI** at 1440×1000: wardrobe switched to long-sleeve,
  headphones and satin; pucker set to 0.65; skeleton overlay shown; rig
  validation returned “Rig valid · 19 bones · skin weights valid.” The panel
  reported 19 bones, 2,703 weighted vertices, 2 max influences and 4
  blendshapes. See
  [character and rigging](../artifacts/phase3-character-rigged.png).
- **Desktop Animate UI:** generated a Wave clip, duplicated it to “Wave Copy”
  (6 tracks, 2.40 s), added a move key, played to 0:00.20 and 0:00.40, paused,
  stopped at 0:00.00, and scrubbed to 0:00.96. Play, pause, stop and scrubbing
  all changed the actual timeline. The mocap screenshot also shows the explicit
  transform-key buttons and active clip. See
  [mocap capability state](../artifacts/phase3-mocap-status.png).
- **Mocap capability page:** the cloud browser reported “Camera API available”
  but “No usable camera was found on this device.” Start take was disabled;
  no pose or take was created. The unavailable-device path is therefore
  honestly exposed rather than simulated.
- **Rigged animated GLB, browser export:** exported the clean Nova with the
  active Wave clip from the Character inspector after the final build. The
  downloaded file is 335,016 bytes. Structural validation reports `ok: true`,
  11 meshes, 51,256 vertices, one animation and one skin. glTF inspection shows
  one skin with 19 joints (skeleton `Hips`), four named mouth morph targets,
  no rig-helper nodes, and animation channels for rotation on `UpperArmR`,
  `ForearmR`, `Head` plus a `weights` channel on `Mouth`.
- **Rigged animated GLB, browser import:** imported a browser-exported rigged
  character through the Asset Studio file picker. The app reported 31 scene
  meshes, 14 draw meshes, 51,953 vertices, 1 animation and 1 skin, and added
  the imported root to the outliner. Import validation accepted the skin and
  animation.
- **Library:** saved the customized Nova and the active Wave Copy clip (2
  assets), with INSERT actions available for both. Clip and rig payloads are
  validated before save/insertion.
- **Mobile layout:** at 390×844 the Character and Animate slide-in panels fit
  at 351 px, page scroll width stayed 390 px with no page-level horizontal
  overflow, all rig sections and key buttons were present, and the transport
  played from 0:00.96 to 0:01.06. See
  [mobile Character](../artifacts/phase3-mobile-character.png) and
  [mobile Animate](../artifacts/phase3-mobile-animate.png).
- **Production preview:** the built app serves only the hashed bundle
  (`index-DQjgdJO9.js`, `index-C4x8wUni.css`, `demo-Bktkcglc.js`), boots the
  clean 11-root Nova demo with 2 clips and 3 film shots, logs no console
  errors, and makes no `/src/` requests. See
  [clean production demo](../artifacts/phase3-clean-demo.png).
- **Post-delivery review:** removed a duplicate track lookup and dead mocap UI
  state, fixed the mocap restart timer and take clock, stale skeleton overlays
  after character rebuilds, library insertion ID collisions, and acceptance of
  bone-only tracks without a path. Rig skin warnings now surface in validation.
  The rebuilt production UI was rechecked at 1440: skeleton hide, wardrobe
  rebuild and skeleton show all worked, mocap still reported no usable camera
  with Start take disabled, and the clean Nova demo was restored.

### Verification — planned or not exercised

- Live camera mocap on a device with a working camera was not exercised in the
  cloud browser. MediaPipe model download, live pose/face tracking and take
  recording remain unverified here; only capability detection and the
  unavailable-device path were tested.
- Bone creation/deletion and manual skin-weight painting are not exposed. The
  rig can be posed and bone transforms edited, and generated weights can be
  inspected and validated, but the procedural skeleton is not a full weight
  authoring tool.
- Imported skinned glTF assets preview with their first animation but are not
  converted into editable project characters; imported animation clips are not
  serialized into the project JSON and are not carried by a later generic
  scene GLB export. Character clips authored in the timeline are serialized and
  re-exported.
- Mouth blendshape names and morph-weight animation survive GLB export, but
  brow raise and eye blink remain procedural part transforms rather than glTF
  morph channels. Skeleton naming and retargeting profiles for Unity/Unreal are
  not included.
- GLTFExporter emits a non-fatal circular `userData` warning for character
  roots and normalizes some normal attributes. Geometry, materials, skin and
  animation survive; custom character userData is not part of the GLB.
- The desktop flow was exercised at 1440×1000 and mobile layout at 390×844.
  Intermediate breakpoints and touch gestures were not part of an automated
  cross-device suite.

**Status:** complete for Creative Universe Phase 3, with the camera-tracking and
rig-authoring limitations above.

## Creative Universe Phase 4 — Scanning & Reality Capture delivery

### What was built

- **Capture sessions** (`src/scan/reconstruction.js`): each studio tab owns one
  session. Sessions collect source images, validate masks and coverage, and only
  then start a reconstruction job. The job reports staged progress and keeps the
  last result when the studio is reopened.
- **Real image/video input** (`src/scan/capture.js`): images and up to two videos
  are accepted. `videoToShots` samples real decoded video frames through
  `requestVideoFrameCallback` (or `drawImage`) and rejects videos with no usable
  duration. `cameraCapabilities()` reports secure-context, `getUserMedia` and
  camera availability instead of pretending a camera is present.
- **Geometry** (`src/scan/silhouette.js`): multi-view silhouette carving into a
  voxel occupancy grid followed by surface-nets meshing. The grid was
  axis-transposed; indexing is now `(j * N + k) * N + i`, so Y is upright
  (confirmed by dimensions changing from `1.28 × 1.28 × 2.05` to
  `1.28 × 2.05 × 1.28`). Cleanup removes degenerate triangles only. The polygon
  budget is applied while carving (a lower voxel resolution) instead of by
  decimating the finished mesh, so the atlas and its UVs are baked on the final
  topology.
- **Textures** (`src/scan/texture.js`): per-vertex cylindrical UVs, source-pixel
  sampling with background rejection, a 3×3 median filter and a 512×256 RGBA
  atlas stored as a data URL. No texture is claimed if no source pixel can be
  sampled.
- **Quality gates and export**: at least 4 valid views, no gap over 120°, valid
  masks, non-empty geometry and a validated GLB are required. Export uses the
  existing GLB exporter; catalog insertion uses the shared library.
- **Character integration** (`src/scan/bodyfit.js`, `src/scan/facefit.js`):
  silhouette-derived body measurements plus an optional reference height create
  a normal 19-bone character through `addCharacter`. Source images/scan metadata
  are stored separately; the editable character is not the raw scan mesh.
- **UI** (`src/ui/studios.js`): Object, Face, Body and Environment tabs share the
  existing scanner workspace. Object/body scans expose photo count, coverage,
  scale axis, reference height, rotation, polygon budget and catalog opt-in.
  The depth row always states RGB/photo fallback unless a readable depth track
  is exposed.

### Verification — actually exercised

- `npm test`: **37/37 passing**, including the six Phase 4 regression tests for
  depth honesty, coverage rejection, metric/relative scale, cleanup and polygon
  reduction, body proportions and raw scan metadata persistence.
- `npm run build`: production build succeeded at `index-D__yn4zx.js`
  (1,066.32 kB; 305.19 kB gzip), `index-dYlqp9d-.css` (67.81 kB; 13.53 kB
  gzip).
- **Object scan in the built browser UI**: 12 rendered views of a modelled vase
  from `artifacts/phase4-source-vase/` produced **2,654 vertices / 5,304
  triangles**, an 85% coverage estimate, a 55° largest gap, a **512×256**
  texture atlas and dimensions of **1.28 × 2.05 × 1.28 relative units**. The
  result was added to the scene upright and textured;
  `artifacts/phase4-vase-scene.png` is the screenshot. The earlier rocket object
  scan produced 2,492 vertices / 4,980 triangles / 512×256 texture and a
  validated 208,736-byte GLB.
- **Catalog and export path**: “Save to catalog” reported the scan saved to the
  shared catalog, and “Export GLB” produced a validated file (earlier vase export
  211,488 bytes; rocket export 208,736 bytes). The exported rocket GLB was
  re-opened through `parseGLTFAsset` in Node after normalizing typed-array views:
  it parsed as 1 mesh / 2,492 vertices / 4,980 triangles / 1 texture reference.
- **Source provenance**: these are **software-rendered turntable views**, not
  physical-camera photographs. They exercise image decode, masking, silhouette
  carving, texturing and GLB export, but they are not evidence of a phone camera
  capture.

### Verification — planned or not exercised

- **No physical camera, microphone or depth sensor** exists in the cloud browser.
  Live webcam capture, camera permissions on a real phone/PC, and depth hardware
  were not tested. The app reports the API/secure-context capability and falls
  back honestly; no depth frames are invented or used for geometry.
- **Video frame sampling** was exercised in an isolated Playwright page against
  the real `src/scan/capture.js` module and the generated
  `artifacts/phase4-orbit.webm`: 12 unique timestamps from 0.51 s to 12.19 s,
  each returned as a 256×256 JPEG frame with `source: "video"`. The studio's
  file-picker import and the resulting video reconstruction were not exercised
  end-to-end before the runner restart invalidated the preview login ticket.
- **Body scan → rigged character** and **face scan → character** were not run in
  the final browser session. The body proportion calculation has a unit test and
  the character path reuses the existing 19-bone rig, but this is not a
  substitute for an end-to-end body/face scan test.
- **Browser GLB re-import with texture decode** was not completed: the Node import
  parsed geometry and the texture reference, but Node has no `Image`/DOM texture
  loader (`Couldn't load texture blob`). The app’s browser import path remains to
  be checked on a device/browser with the preview session available.
- **Library Scans filter, camera-unavailable UI and mobile layout** were not
  re-checked in the final production bundle after the restart. The implementation
  is present and the build passes; they are not claimed as final-browser verified.
- **Environment volume reconstruction** reuses the same object pipeline and UI,
  but the final environment scan flow was not exercised end-to-end.

**Status (superseded):** this section records the original Phase 4 delivery.
Phase 4.1 below re-verified the object, body, face, video, library and mobile
flows and records the current status and remaining limitations.

## Creative Universe Phase 4.1 — Acceptance and hardening

### Fixes landed in this pass

- **Body raw-scan save is failure-visible**: `createRiggedCharacterFromBodyScan`
  saves the raw scan before creating the character and throws if the catalog save
  fails; the studio no longer swallows the error with `.catch(() => null)`.
- **Carve false negative**: `hasUsableIntersection` replaces the fixed 60% voxel
  threshold. A valid 54³ body capture (1,660 voxels versus the old 1,749.6
  cutoff) now builds.
- **Shot grid layout**: `.shot-grid` / `.shot-thumb` styles were missing;
  thumbnails rendered full width and their controls fell offscreen. The grid is
  now three columns with contained thumbnails and visible remove buttons.
- **Provenance and validation**: thumbnails carry `LIVE` / `VIDEO` / `IMPORT`
  badges, video frames show source filename and timestamp, the coverage line
  counts sources, and face previews state `LIVE CAMERA` or `IMPORTED IMAGE`.
  32×32 luminance fingerprints reject duplicate/blank video frames and require
  at least four usable frames; the import toast reports rejections and sampling.
- **Cleanup**: shared `materialForScan` lives in `texture.js`, unused
  `blendScanShots` was removed, and `costDepth` became
  `captureDepthMetadata`.
- **Polygon budget**: the budget now lowers the carve resolution instead of
  decimating the finished mesh, so the texture atlas is baked on the final
  topology. Post-mesh decimation was removed; the isolated single-object visual
  check confirmed a solid surface. `scanResolutionForBudget(46, 0.7)` returns 38;
  the result surfaces a warning that the budget was applied while carving.
- Result warnings from the job are displayed in the result card.

### Verified in this pass

- `npm test`: **40/40 passing**; `npm run build` exit 0 with
  `index-zkojMsJY.js` 1,068.22 kB (306.12 kB gzip) and
  `index-BA089NVO.css` 68.73 kB (13.70 kB gzip).
- **Object flow** (12 rendered vase views, 85% coverage, 55° maximum gap): the
  70% budget carved at 38³ and produced **1,798 vertices / 3,592 triangles**,
  a 512×256 atlas and **1.26 × 2.05 × 1.26 relative units**. Screenshot:
  `artifacts/phase4-acceptance-vase-scene-single.png`.
- **Direct GLB export**: 201,276 bytes, 1 node / 1 mesh / 1 primitive,
  POSITION + COLOR_0 + NORMAL + TEXCOORD_0, embedded PNG texture, double-sided,
  metallic 0.02, roughness 0.72, bounds x/z ±0.6308 and y 0..2.05. File:
  `artifacts/phase4-acceptance-vase-budget.glb`.
- **Browser textured re-import**: the `map` texture slot decoded and became
  active; the toast reported “1 mesh · 1,798 verts · 1 texture · 176.9 KiB
  binary”. The asset saved to the library and re-exported as 201,424 bytes with
  2 nodes, the same mesh attributes, texture, material and bounds. Screenshot:
  `artifacts/phase4-acceptance-reimport-budget.png`; file:
  `artifacts/phase4-acceptance-vase-budget-reimport.glb`.
- **Body flow**: 12 rendered T-pose views produced 963 vertices / 1,910
  triangles / 512×256, a 1.82 m reference height, a 19-bone character with 2,703
  weighted vertices and 4 blendshapes, plus the “Raw scan kept separately” toast
  and a “Full body scan raw” catalog entry. Screenshots:
  `phase4-acceptance-body.png`, `phase4-acceptance-body-character.png`.
- **Face flow**: an imported portrait fitted to Scan Subject at 62% local
  confidence; no face mesh was fabricated. Screenshot:
  `phase4-acceptance-face.png`.
- **Video flow**: the moving rocket-orbit WebM yielded 8 usable frames with 4
  duplicates rejected, 83% coverage / 60° gap and 2,624 vertices / 5,244
  triangles; the static `phase4-orbit.webm` was correctly rejected with one
  usable frame. Screenshots: `phase4-acceptance-video-import.png`,
  `phase4-acceptance-video-result.png`.
- **Library and mobile**: the Scans filter showed four `kind=scan` assets,
  including the raw body scan; the final scan save toast was confirmed. Mobile
  at 390×844 had a 390 px page/studio, a three-column 108 px shot grid, visible
  tabs/actions and no horizontal overflow; the depth row reported no exposed
  depth stream and camera start reported “Requested device not found”.
- **Browser device**: Chromium 156, secure context, MediaDevices / MediaRecorder
  / WebXR APIs present, no camera and no depth device.
- **Rendering finding**: apparent “holes” in early screenshots were z-fighting
  from multiple scans and imported GLBs stacked at the same origin. A scene with
  one scan renders a solid surface (`phase4-acceptance-vase-scene-single.png`).

### Unverified or unsupported

- **No physical camera, microphone or depth sensor**: live phone/desktop capture
  and depth hardware were not tested. No RGB frame is treated as depth.
- **Material and background variety**: only rendered opaque vase/body/rocket
  sources were used; reflective, transparent, featureless objects and cluttered
  backgrounds remain untested.
- **Environment volume** reconstruction was not exercised end-to-end; a panorama
  is not converted into a room mesh.
- **Metric accuracy** is not claimed. Sizes are relative unless a reference size
  is supplied.
- **Texture quality**: this is a projection bake, not photogrammetry; hidden
  surfaces and seams use a surface-colour fallback, and the 38³ budget result is
  visibly lower-detail than the 46³ baseline (5,304 triangles).
- **Mobile** was not re-screenshotted after the final carve-budget change; the
  layout code was unchanged and only slider copy changed.
- The body, face and video runs above were recorded before the carve-budget
  change and are historical. They were re-run on the final Phase 5 bundle; use
  the Phase 5 acceptance numbers below (body **675 / 1,358**, video **1,769 /
  3,536**, face **62%**). The Phase 4.1 numbers above are not current.
- Automated coverage is unit-level plus manual browser runs; no physical-device
  or cross-browser suite was run.

## Creative Universe Phase 5 — Environment & World Building

Phase 5 extends the existing Create workspace and the shared scene/catalog
pipeline. No parallel editor was added: terrain, groups, lights and cameras are
ordinary project objects, saved by the existing project serializer and exposed
through the existing outliner, inspector, history and renderer.

### What shipped

- **Scene builder**: recursive outliner rows with expand/collapse, Group,
  Collection and Ungroup actions, duplicate/rename/delete through the existing
  object commands, parent selection in the inspector, and world-space X/Y/Z
  alignment. Grouping uses `THREE.Group.attach()`, so world transforms are kept
  when parenting changes. Groups and collections serialize with their children
  and can be saved as reusable library templates.
- **Reusable scene templates**: Street Corner, Forest Clearing, Backstage Set
  and Room Shell. Each is a real assembly of existing props plus editable
  terrain, not a picture or a fake loading card.
- **Terrain**: deterministic heightfield generation (Rolling Hills, Desert
  Dunes, Mountain Ridge, Island Shelf, Salt Flats, Valley Floor), raise/lower,
  smooth, flatten and noise brushes, vertex-colour material layers, regeneration
  and a mobile segment reduction. The mesh stores raw positions, normals and
  colours, so it uses the same save/load, history, GLB and catalog paths as any
  other mesh.
- **Environment**: architectural and natural props from the shared prop catalog,
  sky/cloud controls, day/night sun, fog via the existing environment presets,
  viewport-only rain/snow particles, and a reflective water surface foundation
  with an animated normal map.
- **Lighting**: user Directional, Point, Spot, Ambient and Hemisphere lights,
  shadow toggles/map-size controls and environment lighting intensity. The
  existing PMREM environment map remains active for PBR reflection interaction.
- **Cameras**: multiple project cameras, Perspective/Orthographic projection,
  36 mm full-frame focal-length conversion, ortho size, composition capture,
  activation from the viewport camera select, delete with a one-camera minimum,
  and serialization in saved project files.
- **Scanned asset integration**: imported GLB/glTF objects, body scans and the
  save-to-library flow place assets in the same world/outliner. Scanned GLB
  terrain that was exported with its `terrain` metadata comes back with its
  editable terrain inspector (grid and size restored).
- **Performance**: live scene triangle/mesh/light/texture counts, render-profile
  budget warnings and mobile terrain reduction.
- **Scan studio layout fix**: the studio body was using a `1fr 270px` grid while
  the instruction sidebar was appended first, which squeezed the live stage and
  result card into 270 px (and then 2 px after its own two-column layout). The
  grid is now `280px minmax(0, 1fr)`, so the stage and result card get the wide
  column on desktop while the mobile single-column rule is unchanged.

### Tested on the final build

- `npm test`: **51/51 passing**. Eleven Phase 5 tests cover terrain
  sculpt/layers/optimization/serialization, group transform preservation,
  parenting and alignment, grouped terrain-template serialization, group and
  camera undo/redo, camera projection/focal-length save-load, user light
  serialization, complexity counts, textured-export `COLOR_0` stripping,
  order-independent smoothing, orthographic projection/framing, and terrain
  undo plus the brush/gizmo lock.
- `npm run build`: exit 0; `dist/assets/index-DIMaVJDV.js` **1,115.09 kB**
  (**321.04 kB gzip**) and `dist/assets/index-DC-HWLtk.css` **70.06 kB**
  (**13.96 kB gzip**).
- **Scene save/load**: a scene containing the demo, a 64-segment editable
  terrain (4,225 vertices / 8,192 triangles / 24 m), the Street Corner template
  group and a user Directional Light saved to local storage and reloaded after a
  full page reload. The outliner restored the terrain, the group, the light and
  **two cameras**; the viewport camera select showed `Camera 1 · 40mm` and
  `Camera 2 · 40mm`.
- **Scene builder browser run**: the Street Corner group expanded to eight
  children — Street Ground terrain, two buildings, a bench, a car, two lamps and
  a Street Key light. The live scene reported **46,266 triangles** after adding
  the terrain and template to the demo scene. Group/collection, parent and align
  behaviour is also covered by the unit tests above.
- **GLB scene round-trip**: exporting the selected Street Corner group produced
  `phase5-street-corner.glb`, **171,648 bytes**, 43 nodes / 33 meshes / 33
  materials / 3 punctual lights. Importing it into the same scene returned
  **33 meshes / 2,839 vertices / 125.1 KiB binary**, preserved the nested
  `Street_Corner` group with eight children, restored the terrain badge and
  raised the scene count by **3,432 triangles** (58,713 → 62,145). The imported
  Street Ground terrain showed a 32×32 grid, 30 m size and 1,089 vertices /
  2,048 triangles in the terrain inspector.
- **Object scan re-run (12 rendered vase views)**: 85% coverage, 55° maximum
  gap, 38³ carve at the 70% budget, **1,798 vertices / 3,592 triangles**, a
  **512×256** atlas and **1.26 × 2.05 × 1.26 relative units**. Exported GLB:
  **179,404 bytes**, 1 node / 1 mesh / 1 texture / 1 embedded image,
  attributes **POSITION + NORMAL + TEXCOORD_0** (no `COLOR_0`), double-sided.
  Browser re-import reported 1 mesh, 1,798 vertices, 1 texture, 155.9 KiB binary,
  and the Base color texture slot decoded with a thumbnail.
- **Body scan re-run (12 T-pose views)**: 85% coverage, 55° gap, 38³ carve,
  **675 vertices / 1,358 triangles**, 512×256 atlas, 131 KB GLB and
  **0.37 × 1.82 × 0.49 m** with the 1.82 m reference. “Create rigged character”
  produced a 19-bone character with **2,703 weighted vertices**, 2 maximum
  influences and 4 blendshapes, and kept the raw scan separately (toast
  confirmed).
- **Face scan re-run**: the imported portrait fitted Scan Subject at **62%**
  local confidence; no face mesh or depth data was fabricated.
- **Video scan re-run**: the moving rocket-orbit WebM sampled 8 usable frames
  (4 duplicates rejected), 83% coverage, 60° gap, **1,769 vertices / 3,536
  triangles**, 512×256, 179 KB GLB and **1.35 × 1.82 × 1.37 m**. The static
  `phase4-orbit.webm` was rejected with “Only 1 usable frame were extracted”;
  the build requires at least four distinct non-blank frames.
- **Colour-attribute strip**: the textured scan export contains no `COLOR_0`
  while retaining `TEXCOORD_0` and its embedded texture, so viewers do not tint
  the baked map. The live mesh keeps its colour attribute; the strip is applied
  only around export and restored in a `finally` block.
- **Mobile 390 × 844**: page and body scroll width stayed **390 px**, with no
  page-level horizontal overflow; the topbar stayed 390 px, the Create panel
  342 px, both mobile toggles were present, and the camera select remained
  reachable. Screenshot: `artifacts/phase5-acceptance-mobile-390.png`.
- **Weather/camera browser smoke**: snow changed the live viewport weather to
  snow particles, the camera section listed both cameras, “Add from view”
  created Camera 2, and the World select persisted after save/reload. No
  console exceptions were observed in these runs (only Chrome WebGL
  `ReadPixels` performance warnings).

### Follow-up confidence checks — desktop sculpting, stills and reload

The four checks recommended after the Phase 5 review were run in the cloud
browser at a real desktop viewport (`1440×900`, canvas `830×620`) and against
the app's own still path.

- **Desktop sculpting.** With the Terrain selected and framed, a real mouse drag
  raised the height sum from **5,351.34 to 5,398.37 (+47.03)**. OrbitControls was
  disabled during the stroke and enabled after pointer-up; the transform gizmo
  stayed detached.
- **Undo / redo.** `undo()` restored **5,351.34** exactly (selection cleared, as
  the project restore path does), and `redo()` restored **5,398.37** exactly.
- **Scene reload.** After `autosaveNow()` (1,110,119 bytes) and a full page
  reload, the terrain sum came back at **5,398.37** and a new drag raised it to
  **5,425.24 (+26.87)**, with orbit still restored afterwards.
- **Multiple terrains.** A second terrain (`Second Terrain`, mountains, 32
  segments, 16 m) was added at `x = 30`. A drag on Terrain A changed only A
  (**5,425.24 → 5,453.99, +28.75**) with B unchanged at 3,566.18; a drag on
  Terrain B changed only B (**3,566.18 → 3,582.48, +16.30**) with A unchanged at
  5,453.99. Selection drives the pick, so each brush stroke edits exactly the
  selected heightfield.
- **1920×1080 orthographic still.** The still path produced a real 1920×1080
  PNG (IHDR checked in the browser) from an orthographic camera (zoom 0.7392,
  14.67 m visible width). Visual inspection found a defect: the transform gizmo,
  the yellow selection box and the grid were baked into the image.
  `screenshot()` now hides the editor grid, gizmo and helper group for the
  capture and restores their previous visibility afterwards, so exported PNGs
  and library thumbnails no longer contain editor overlays. Screenshots:
  `artifacts/phase5-ortho-still-1920x1080.png` (before, helpers visible) and
  `artifacts/phase5-ortho-still-clean-1920x1080.png` (after).

### Review pass — orthographic cameras and terrain sculpting

A second read of the Phase 5 code drove the two paths that had only unit
coverage in the browser. Four defects were found and fixed:

- `pickTerrain()` read `view.selection`, which does not exist (selection lives
  on `app`), so every brush pointer event threw and the terrain brush could
  never sculpt in a browser. It now reads `app.selection`.
- The terrain brush button called `setSculptActive` without importing it, so
  arming the brush threw `ReferenceError` and enabled nothing. The import is
  restored.
- The transform gizmo stayed attached to the terrain while the brush was armed,
  so the same drag also moved the whole mesh (−0.3 m in the run that exposed it)
  and recorded a second undo step that made the first undo a no-op. The gizmo is
  now locked and detached while the brush is active, and a transform snapshot is
  only recorded when the gizmo actually moved an object.
- The render loop re-enabled OrbitControls every frame, overriding the brush
  lock, so the camera orbited during a stroke. The loop now enforces only the
  transform-drag lock and leaves tool locks alone.

Tightened in the same pass:

- One `applyCameraProjection()` / `viewportAspect()` pair now drives resize,
  camera activation and stills. Orthographic stills previously kept the
  viewport frustum, so a 16:9 render was stretched.
- `frameObject()` frames orthographic cameras by zoom instead of distance.
- The smooth brush averaged the buffer it was mutating, so the result depended
  on vertex order; it now averages the pre-stroke heights.
- Removed dead state and unused exports (`lastPoint`, `lightSummary`,
  `currentWeather`, `currentTerrainBrush`) and the duplicated projection maths.

Browser evidence (dev build, Chrome):

- **Orthographic switching** at 1024 × 768 (canvas 498 × 496, aspect 1.004):
  Camera 2 switched Perspective ↔ Orthographic from the Cameras panel; the
  viewport select relabelled to `Camera 2 · Ortho` and
  `view.camera.isOrthographicCamera` followed the active camera in both
  directions. Framing the 24 m terrain set zoom **0.202** (**29.64 m** visible
  height) and targeted the terrain centre.
- **Orthographic still** at 1920 × 1080: the render used a **10.667 m** wide
  frustum (6 m × 16/9) and restored the 6.024 m viewport frustum afterwards.
  The previous code left the 6.024 m viewport frustum in place and stretched
  the still.
- **Terrain sculpt** at 440 × 432 (mobile layout, canvas 440 × 180, orthographic
  camera, 4,225-vertex heightfield): the green cursor ring appeared at the
  2.4 m radius; a real pointer drag raised summed height **5,299.95 → 5,543.18**
  (max **3.20 → 3.80**), the terrain position stayed `[0, 0, 0]`, orbit stayed
  locked during the stroke, exactly one `Sculpt terrain` history entry was
  added, and Ctrl+Z restored **5,299.95 / 3.20** exactly.
- Regression tests were added for the smoothing order, orthographic projection
  and framing, and terrain undo with the brush/gizmo lock.

### Evidence files

- `artifacts/phase5-review-sculpt-before.png` — terrain and 2.4 m brush ring
  before a real stroke (orthographic camera).
- `artifacts/phase5-review-sculpt-after.png` — the same camera after the stroke,
  with the raised mound.
- `artifacts/phase5-scene-builder.png` — assembled terrain + Street Corner
  scene with snow, outliner and camera select.
- `artifacts/phase5-terrain-editor.png` — terrain controls and live counts.
- `artifacts/phase5-acceptance-object-result.png` — object scan result card
  (1,798 / 3,592, 512×256, 175 KB GLB, 38³ budget).
- `artifacts/phase5-object-scan.glb` — textured object export used for the
  `COLOR_0` check and browser re-import.
- `artifacts/phase5-acceptance-body-character.png` — rigged character created
  from the body scan.
- `artifacts/phase5-acceptance-face.png` — imported portrait and face fit.
- `artifacts/phase5-acceptance-reimport-texture.png` — textured GLB re-import
  in the Create scene.
- `artifacts/phase5-street-corner.glb` — GLB scene/group export used for the
  scene round-trip.
- `artifacts/phase5-acceptance-mobile-390.png` — 390 × 844 layout.

### Limitations and things not claimed

- **No full open-world engine**: this is scene assembly plus a real heightfield
  editor and environment foundations. There is no streaming world, LOD system,
  navmesh, physics terrain, vegetation scattering or open-world renderer.
- **Water is a surface foundation**, not a fluid simulation. There is no
  buoyancy, refraction pass or shoreline wetness. Weather particles are
  viewport-only and do not affect terrain or materials.
- **Terrain layers are vertex-colour blends**, not layered image textures or a
  splat-map shader. Scanned terrain is only editable as a heightfield when it
  was imported from a TGG heightfield export carrying terrain metadata; a
  general scanned environment mesh is not automatically retopologised into a
  heightfield.
- **Depth of field is not implemented**. Camera focal length uses a 36 mm
  full-frame horizontal field of view; no focus distance, aperture or bokeh
  pass is claimed.
- **No physical camera, microphone or depth sensor** was available in the cloud
  browser. Face/body/video runs use imported files; no depth reconstruction is
  claimed. Motion capture is likewise not re-verified here.
- **Body and video counts differ from the historical Phase 4.1 numbers** because
  the current 70% polygon budget lowers the carve resolution to 38³. Phase 4.1
  recorded 963 / 1,910 for the body and 2,624 / 5,244 for the video before that
  budget change; those figures are not current. The object count is unchanged
  at 1,798 / 3,592.
- **Scan quality** remains a silhouette carve plus projection-baked texture,
  not photogrammetry. Hidden surfaces use a surface-colour fallback, and only
  opaque, reasonably isolated subjects were exercised.
- **Environment reconstruction** was not exercised end-to-end; a panorama is
  not converted into a room mesh.
- **GLB terrain metadata** is preserved for TGG-exported heightfields, but
  arbitrary DCC terrain and imported meshes are not guaranteed to expose the
  terrain inspector. Camera objects are project data and are saved in the TGG
  project; they are not claimed as GLB camera export.
- **Automated tests are unit-level plus manual browser acceptance**; no
  cross-browser or physical-device suite was run.

## Creative Universe Phase 6 — Materials, Lighting & VFX (in progress)

Phase 6 starts from a reusable asset spine: materials, shader graphs, effects and
light rigs are descriptors in the shared catalog, so they can be applied to
characters, scans, terrain and whole scenes instead of living inside one editor.

### Shipped in this slice

- **Orbit input locks.** Tools register a named lock instead of writing
  `controls.enabled`. Locks are independent, so overlapping tools cannot
  re-enable orbit mid-gesture, and the render loop re-asserts the correct state
  every frame without overriding a tool that still holds one. Film playback
  releases both its lock and viewport pointer input when it is cancelled with
  `stopFilm({ restore: false })`; terrain and sculpt strokes release on
  `pointerup` and `pointercancel`; mocap releases only its own lock.
- **Reusable material assets** (`kind: material`). Materials serialize to a
  validated PBR descriptor with colour, roughness, metalness, emissive, opacity,
  wireframe, side, vertex colours and texture maps as data URLs. Applying an
  asset walks a group and gives every mesh its own material instance. The
  Material inspector saves the selected object's material to the library.
- **Procedural materials.** Six seeded styles (marble, wood, rust, concrete,
  fabric, neon) generate PBR values and colours; the same seed reproduces the
  same material, and the style/seed pair is stored on the material and in the
  saved asset. The inspector can generate one onto the selection.
- **Shader graph foundation** (`kind: shader`). Typed nodes (`uv`, `time`,
  `fresnel`, `noise`, `color`, `tint`, `multiply`, `add`, `mix`, `output`)
  validate socket types, unknown links, a missing output and cycles, then
  compile to real GLSL with a `ShaderMaterial`. Graphs save as assets and apply
  to every non-skinned mesh under a selection.
- **Effect assets** (`kind: effect`). Particle presets serialize with their
  parameter overrides, colour and position, and rebuild through the existing
  particle system. Inserting one from the library places it at the orbit target.
  The Particles inspector has **Save effect to library**, which captures the
  live colours, speed, opacity and transform after any edits.
- **Light rigs** (`kind: light-rig`). Multiple lights serialize with type,
  colour, intensity, position, target, distance, decay, cone angle and penumbra,
  then apply as a group so a whole setup can be reused. The Lights panel has
  **Save lights as rig**, which stores every user light in the scene (the
  environment key/fill/rim rig stays with its environment preset).
- **Catalog application.** `applyAsset()` handles `material`, `shader`,
  `effect` and `light-rig` alongside clips, films, videos and meshes, so saved
  assets are usable from the existing Library workspace.
- **GLB shader fallback and report.** Shader-graph materials cannot be
  represented in glTF, so `buildObjectGLB()` now temporarily swaps each one for
  a `MeshStandardMaterial` (first colour node, graph opacity, roughness 0.5,
  metalness 0.1), exports the mesh instead of hiding it, and restores the live
  `ShaderMaterial` afterwards. Results carry `warnings` with one line per
  converted object (graph name and exact fallback values) plus a structured
  `materialReport.shaderFallbacks`. The same report lists custom
  `ShaderMaterial`s without a graph and visible Points objects that are skipped,
  so an otherwise clean export cannot hide omissions. Asset Studio renders the
  report in a warning panel and every GLB export toast repeats it. Cleanup runs
  in a `finally` block, so materials and visibility are restored on success,
  validation failure and exporter errors alike.
- **Game export shares the GLB path.** `buildGameGLB()` hides collectibles (their
  positions are embedded separately), then calls `buildObjectGLB`, so shader
  fallbacks, validation, skip warnings and cleanup are identical to normal GLB
  export. `exportGameHTML()` returns the same `validation`, `warnings` and
  `materialReport`, and the Game panel and export menu show the report in their
  toast.
- **Terrain-aware game spawn and collision.** The exported controller probes
  the loaded GLB downward (skinned meshes excluded). Spawn follows the first
  scene character (or the editor camera target) and chooses the surface nearest
  that authored height, so a character under a bridge does not spawn on its
  deck; the per-frame floor ignores surfaces above the avatar's feet plus a 0.6
  step, so walking under a bridge or roof cannot snap the avatar onto it.
  Walking off a ledge clears `grounded` when the floor drops more than the
  airborne allowance, so a fall uses the 0.02 m airborne step instead of the
  0.6 m walking allowance and cannot be pulled back onto a roof passing below
  the feet. The follow camera still uses the topmost probe; camera collision and
  visibility under overhead geometry remain a separate milestone. Collectibles
  rise to the higher of their authored height or the surface plus 0.65. True
  voids fall back to the scene's own lowest point, and the fallback ground plane
  sits at that height rather than world zero. The probe source is embedded in
  the HTML and evaluated by Node regression tests against real three.js
  geometry, including holes, overlapping slabs, overhead bridges, walking under
  a bridge, falling past a roof and scene fallbacks.

### Visual shader graph editor

The VFX panel opens a node canvas over the existing compiler
(`src/ui/shader-editor.js`, editing rules in `src/vfx/graph-editor.js`).

- **Nodes and wiring.** Create nodes from the palette, drag headers, connect a
  typed output dot to a compatible input dot, and click a filled input to
  disconnect. Type mismatches and cycles are rejected before an edge exists,
  with the reason in a toast (`Cannot connect vec2 to float (UV → Mix.t).`).
- **Sockets and parameters.** Every port shows its name and `float`/`vec2`/`vec3`
  type. Selecting a node exposes its parameters (colour + intensity, noise
  scale) plus graph opacity; edits update the preview while dragging.
- **Validation.** Errors are listed live. Save and Apply are disabled while a
  graph is invalid, and the preview keeps the last valid material. Deleting the
  node feeding `Output.color` reports `Output.color is not connected.`
- **Undo/redo** is editor-local (buttons and Ctrl/Cmd+Z / Shift+Z) and separate
  from project history; applying a graph commits one undoable scene change, and
  pushing an edit to applied instances commits one more.
- **Shared instances.** Every graph carries a stable `id` and applied materials
  store it, so changing a parameter, adding/removing a node or reconnecting an
  edge rebuilds **every** object using that graph in one undoable step. The
  side panel reports the count (“3 scene objects use this graph — edits update
  all of them.”), and the id survives asset save, project serialization and
  page reload, so edits keep propagating afterwards. A graph that is not in the
  scene yet only updates the editor preview until it is applied.
- **Persistence and undo.** Applied graphs serialize into project data as
  `kind: shader-graph` materials, so undo/redo and project save/load rebuild the
  same graph on every object using it. The replaced material's descriptor is
  kept exactly (colour, roughness, metalness, emissive, opacity, `depthWrite`,
  flat shading, side, texture data URLs, procedural metadata and asset
  metadata), and a missing or invalid graph falls back to a standard material
  with a console warning instead of failing the load. Replaced materials are no
  longer disposed on apply, because a material may be shared with meshes
  outside the selection.
- **Assets.** Save writes a `kind: shader` asset; the asset list loads graphs
  back, and **Load from selection** reads the graph stored on a live shader
  material.
- **Preview.** The colour output renders on an opaque ball so low-alpha graphs
  stay readable; materials applied to the scene keep their own transparency.

### Verification

- `npm test` — 87/87 passing, including eight game-export checks (the game GLB
  uses the shared fallback, reports skipped shader/points objects and hides
  collectibles; `exportGameHTML` returns the shared validation and warnings and
  embeds a scene spawn plus scene fallback; the inlined surface probe spawns the
  avatar and collectibles on terrain geometry, falls through holes, selects the
  topmost overlapping surface, ignores overhead surfaces while walking, falls
  past a roof without being caught by the walking step allowance, clears
  `grounded` when walking off a ledge, and uses the embedded fallback for true
  voids) and a real shader-fallback GLB round-trip
  (two graph materials plus one PBR material exported, validated, written to
  disk and re-imported with their fallback colours and values), a skip-report
  test (one custom shader mesh and one Points object omitted with warnings while
  the plain mesh exports), a forced-exporter-failure test (fallback active
  during export, live material and visibility restored afterwards), four
  shared-instance checks (one graph
  id across three objects survives save/load, a colour edit rebuilds all three
  and leaves the old materials untouched, a structural add-node/connect edit
  rebuilds all three with the new topology, and undo/redo moves all three to the
  edited graph and back), five shader-undo checks (PBR descriptor round-trip,
  exact material restore after undo, previous shader graph restore plus redo,
  three objects keeping a shared graph through serialization, and
  invalid-graph fallback), five graph-editor checks and the earlier Phase 6
  checks. The 87-check total also covers the shared project/asset version
  contract, the machine-checked integration manifest and the bounded
  diagnostics log.
- `npm run build` — exit 0, `index` bundle 1,157.24 kB / 335.24 kB gzip.
- Browser, cloud preview: generating the rust procedural changed the Neon Arch
  material from `#4fd1c5` / roughness 0.40 to `#63381d` / 0.68 with metalness
  0.35 and `procedural: { style: 'rust', seed: 1878 }`; saving it produced a
  `material` catalog asset with the procedural descriptor intact, and applying
  it reported `Applied "Neon Arch material" to 3 meshes.`
- Browser, film lock: during playback orbit was disabled and `view.enabled` was
  false; after `stopFilm({ restore: false })` both were restored and the
  director was inactive.
- Browser, brush lock: a real mouse drag on the terrain raised the height sum
  from 5,322.16 to 5,351.34 while orbit was disabled, and orbit returned on
  pointer-up.
- Browser, save controls: after adding a spot (intensity 55) and a point light
  (intensity 12), **Save lights as rig** produced a `2-light rig` asset and
  inserting it added both lights. After creating a sparks system and editing it
  to `#22ccff` / opacity 0.4, **Save effect to library** produced a `Sparks
  effect` asset with exactly those values, and inserting it rebuilt a `Points`
  system.
- Browser, shader editor at 1440×900: the starter graph showed 7 nodes, 6 edges
  and `Graph compiles to GLSL.`; adding a Color node and wiring it to
  `Output.color` kept 6 edges (the input was replaced) and stayed valid. Editing
  the colour to `#ff0044` kept the preview live (frame clock advanced
  0.84 s → 7.76 s). Deleting that node left 7 nodes / 5 edges, reported
  `Output.color is not connected.` and disabled Apply; undo restored 8 nodes and
  6 edges, redo returned the invalid state. An attempted `UV → Mix.t`
  connection was refused (`Cannot connect vec2 to float (UV → Mix.t).`) with the
  edge count unchanged at 6.
- Browser, shader assets: **Save shader asset** wrote `Browser Pulse` (7 nodes);
  after adding a node (8) the asset list restored 7 nodes and the name;
  **Apply to selection** turned Neon Arch into a `ShaderMaterial` named
  `Browser Pulse` with the 7-node graph and reported `Applied “Browser Pulse” to
  1 mesh.`; **Load from selection** read it back; the modal closed cleanly. The
  asset survived a full page reload (1 shader asset, 7 nodes).
- Browser, compiler defect found by the preview: the generated GLSL contained
  `tggNoise((n_uv) * 9)` — an int literal in a `vec2` multiply — so the program
  failed to link (`useProgram: program not valid`) and graph shaders drew
  nothing. Numeric parameters now compile as float literals, with a regression
  assertion. After the fix the preview ball sampled teal (`30, 181, 166`) rather
  than the neutral backdrop (`58, 69, 83` before).
- Browser, mobile 390×844: the editor stacks (palette strip scrolls
  horizontally), the page has no horizontal overflow (`scrollWidth 390`), the
  modal is 374 px wide and the node canvas 372×420. Screenshots:
  `artifacts/phase6-shader-editor.png` and
  `artifacts/phase6-shader-editor-mobile.png`.
- Browser, shader apply undo: Neon Arch was given a distinctive PBR material
  (`#b87333`, roughness 0.31, metalness 0.92, emissive `#2a1508`, opacity 0.72,
  `depthWrite` true, flat shading, double-sided, a data-URL base map and
  `procedural: { style: 'rust', seed: 7 }`). Applying a graph from the editor
  produced a `ShaderMaterial`; one undo restored a `MeshStandardMaterial` whose
  descriptor was **identical (`diffs: []`, exact: true)**, including the loaded
  map and procedural metadata. Redo restored the shader and a second undo was
  exact again.
- Browser, project persistence: the same graph applied to three objects (Hero
  Stage, Stage Edge Light, Neon Arch) survived `autosaveNow()` (1,198,501 bytes)
  and a full page reload; all three loaded as `ShaderMaterial` with the
  7-node graph. A crafted project containing an invalid `shader-graph` material
  loaded its object as a standard material and logged
  `[TGG] Shader graph could not be rebuilt; using a standard material. Broken`
  without throwing.
- Browser, shared edits: the graph was applied to Hero Stage, Stage Edge Light
  and Neon Arch, then loaded from Neon Arch into the editor; the panel reported
  “3 scene objects use this graph — edits update all of them.” Changing the
  colour node from `#4fd1c5` to `#ff0044` rebuilt **all three** materials as new
  `ShaderMaterial` instances with the same graph id and the new colour, and one
  undo restored `#4fd1c5` on all three; redo restored `#ff0044` on all three.
  After a full page reload the three objects kept the id and colour, still
  reported “3 scene objects”, and a further edit to `#00ff88` again updated all
  three, with undo returning them to `#ff0044`.
- Browser, structural edit: with the same graph loaded from Neon Arch, clicking
  the palette's **Color** button rebuilt all three materials as new
  `ShaderMaterial` instances with 8 nodes each, the same graph id and the sync
  note still reading “3 scene objects”; one undo returned all three to the
  7-node graph.
- Browser, GLB shader export: Neon Arch used the 7-node graph `WP2 Export Look`
  (`#ff0044`, opacity 0.9). Asset Studio's **Export GLB** produced
  `neon-arch.glb`; the panel switched to `asset-validation warn` with
  “Neon Arch” uses shader graph “WP2 Export Look”, which cannot be represented
  in glTF; exported a PBR fallback (#ff0044, roughness 0.5, metalness 0.1,
  opacity 0.9).”, and the toast repeated it. The live object stayed a
  `ShaderMaterial` after export. The downloaded 69,064-byte file validated with
  no warnings (1 node / 1 mesh / 1 material, 1,573 vertices) and re-imported
  through the production loader as `MeshStandardMaterial` `#ff0044`, roughness
  0.5, metalness 0.1, opacity 0.9; artifact:
  `artifacts/wp2-neon-arch-fallback.glb`.
- Browser, skip report: a group containing one plain cube, one custom-shader
  mesh and one Points object exported only the cube (1 mesh / 24 verts). The
  `asset-validation warn` panel and toast both named “Legacy Browser Shader Mesh”
  as skipped (custom shader without a graph) and “Browser Skipped Points” as
  skipped (point geometry not exported). After export the custom mesh was still
  a visible `ShaderMaterial` and the Points object was visible again.
- Browser, standalone game export: the Game panel produced a 2,809,878-byte
  `tgg-game.html` with a 2,099,520-byte embedded GLB. The production browser
  loader imported it (137 meshes, 3 skins, 2 textures, no validation errors);
  Neon Arch re-imported as `MeshStandardMaterial` `#ff0044`, roughness 0.5,
  metalness 0.1, and the three graph materials were named `… (PBR fallback)`.
  No custom-shader, Points or pickup nodes were baked; the pickup position
  `[2, 0, 0]` was embedded in `PICKUPS` instead. The completion toast carried
  the shared report: three PBR fallbacks, “Browser Game Custom Mesh” skipped as
  a custom shader, and six Points objects skipped. All live shader materials
  and object visibility were restored afterwards.
- Browser, bridge game re-export and collision check: `scripts/export-bridge-game.mjs`
  built a real scene (ground, 4.2 m bridge deck with four pillars, side stairs,
  two collectibles) through `exportGameHTML()`, producing
  `artifacts/wp2-game-export-fixed.html` (508,435 bytes, embedded spawn
  `[0, 0, 7]`, scene fallback `-2`, 2 pickups, clean validation and no
  warnings). In the cloud browser the controller walked from `[0, 0, 7]` to
  `[0, 0, 0.14]` underneath the deck: avatar `y = 0`, `grounded = true`, floor
  `0` while the topmost surface was the deck at `4.2`. A jump under the deck was
  airborne and reached a sampled `y = 0.77`; the floor never rose above `0`, and
  the avatar landed back at `y = 0`, `grounded = true`, with no pickup
  collected. The check used a read-only debug probe appended to the page
  response; the artifact itself is the unmodified export. Screenshots:
  [opening](../artifacts/wp2-game-bridge-opening.png),
  [under the deck](../artifacts/wp2-game-bridge-walk.png),
  [mid-jump](../artifacts/wp2-game-bridge-jump.png). The follow camera sits
  below the deck and looks down, so the deck is mostly outside the frame while
  the avatar is underneath; the measured state is the collision evidence, not
  the camera framing.
- Browser, bridge deck-edge fall: the avatar ran up the east stairs to the deck
  at `[5, 4.2, -0.5]` (`grounded = true`, floor `4.2`), then walked off the open
  south edge. The first airborne sample was `y = 4.10`, `grounded = false`,
  floor `0`; the fall never rose (`maxRise = 0`), the airborne floor never rose
  above `0`, and the avatar landed at `[5, 0, 5.94]` with `grounded = true`.
  Decorative rails were removed because their `0.39 m` top is inside the walking
  step allowance and made the avatar step onto the rail instead of leaving the
  deck. Screenshots:
  [deck](../artifacts/wp2-game-bridge-deck.png),
  [fall](../artifacts/wp2-game-bridge-fall.png),
  [landed](../artifacts/wp2-game-bridge-landed.png).
- Collision probe cleanup: the exported probe no longer exposes the unused
  `.walkable` / `.fallbackY` properties or accepts unused per-call fallback
  arguments. `top`, `nearest` and the callable probe keep the same behaviour;
  focused game-export tests remain 8/8.
- Program foundation: the shared contract/manifest/diagnostics wave passes
  87/87 tests and the production build. The studio booted at 1440×900 and
  390×844 with no page errors or horizontal overflow; captures:
  [desktop](../artifacts/program-wave0-desktop.png),
  [mobile](../artifacts/program-wave0-mobile.png). See
  [PROGRAM-250.md](PROGRAM-250.md), [LEDGER.md](LEDGER.md) and
  [CHECKPOINTS.md](CHECKPOINTS.md).

### Not implemented yet

- **Graph-editor undo is session-local.** Closing the editor drops its local
  history; synced scene edits are kept as project-history steps.
- **GLB shader fallback is an approximation.** It uses the first colour node
  and graph opacity with fixed roughness/metalness; it does not evaluate the
  node graph, textures, normals or animated uniforms. Non-graph custom
  `ShaderMaterial`s and Points objects are skipped from GLB export and reported
  as warnings. In game export, tagged collectibles are intentionally excluded
  from the GLB because their positions are embedded and recreated by the
  controller; that deliberate omission is not listed as a warning.
- **No reusable function/subgraph nodes**, texture nodes or constant nodes
  beyond the per-node parameters; there is no node search or multi-select.
- **No advanced lighting yet**: no volumetric lighting, HDRI/IBL browser,
  reflection probes, exposure/tone-mapping/colour-grading controls or
  PC/mobile lighting profiles. Lights are still direct Three.js lights.
- **No compositing stack** (render layers, alpha passes, depth effects) and no
  water improvements; water remains a surface foundation, not a simulation.
- **Effects are not keyframed** on a timeline and are CPU particle systems, not
  GPU particles.
- **Procedural materials are not texture bakes**; they set PBR values and a
  colour. Texture painting and packed texture export are not implemented.
- **Shader assets do not support skinning**, so applying one to a character is
  refused rather than silently breaking the rig.
- **No performance budget panel** or quality-profile UI for the new effects.

## Next candidates

- Audio recording and waveform sync in the film recorder.
- Skeleton naming/retarget profiles for Unity and Unreal.
- Multi-character animation tracks and motion layers.
- Manual skin-weight painting and bone creation/deletion.
- Conversion of imported skinned glTF rigs into editable project characters,
  including serialized imported animation clips.
- Live mocap verification on a physical camera device and take review tools.
- Server-side AI proxy for providers that restrict browser CORS.
- Collaborative scene sessions through the TGG bridge.
- Terrain splat-map shaders and image-texture layers.
- Streaming/LOD world assembly and vegetation scattering.
- GLB camera export and editable imported rig conversion.
- Shader subgraphs/texture nodes, evaluated GLB shader baking and volumetric/
  IBL lighting.
- Texture compression and baked procedural texture maps.
