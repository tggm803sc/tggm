# TGG Creative Universe — 250-task program

**Goal:** broaden the complete studio across five workstreams while preserving
the verified game checkpoint for the final integration/release pass.

**Strategy:** short waves, targeted tests after every task batch, full
regression and production build at each milestone. The game exporter is not
rebuilt for unrelated studio changes.

**Task identity:** `W<workstream>-<nn>`. Dependencies name the task that must
land first. `—` means no prerequisite.

## State policy

| State | Meaning |
| --- | --- |
| DEVELOPMENT | Active, unverified changes in this worktree |
| VERIFIED CHECKPOINT | Last integrated state with passing tests/build and recorded evidence |
| RELEASE CANDIDATE | Final combined build after all workstreams are integrated |

The current verified checkpoint is recorded in `docs/CHECKPOINTS.md`. Never
overwrite it with an unverified build.

## Status legend

`done` — implemented and evidenced. `partial` — some capability exists, the
named deliverable does not. `queued` — planned, not started. `blocked` — an
external capability or decision is required.

## Wave 0 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-08** | Bounded diagnostics log | `src/core/diagnostics.js`, `test/diagnostics.test.js` |
| **W4-01** | Shared contract constants | `src/core/contracts.js` |
| **W4-02** | Project format/version enforcement | `src/core/project.js`, project persistence test |
| **W4-03** | Asset pack format/version validation | `src/assets/library.js`, integration contract test |
| **W4-04** | Integration manifest and module registry | `src/integrations/manifest.js`, contract test |
| **W4-05** | Host integration documentation | `docs/INTEGRATION.md` |
| **W5-01** | Verified game checkpoint recorded | `docs/CHECKPOINTS.md` |
| **W5-02** | Checkpoint restore procedure | `docs/CHECKPOINTS.md` |
| **W5-03** | Collision code review and probe API trim | `src/game/exporter.js`, game-export tests |
| **W5-04** | Grounded ledge fall fix | `src/game/exporter.js`, falling-past-roof test |
| **W5-05** | Falling-past-roof regression | `test/game-export.test.js` |
| **W5-06** | Browser deck-edge fall validation | screenshots + measured samples in ledger |

## Wave 1 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-06 / W4-07** | Project import and export adapters | `src/integrations/adapters.js`, `src/assets/io.js`, adapter round-trip test |
| **W4-08 / W4-09** | Asset-pack import and export adapters | `src/assets/pack.js`, `src/assets/library.js`, browser exchange check |
| **W4-10…W4-19** | GLB, shader, material, lighting, VFX, character, animation, film, game-export and library adapters | 12-adapter registry, per-service round-trip tests |
| **W4-49** | Contract coverage through real transports | `adapterCoverage()`, JSON and base64 GLB transfer tests |
| **W1-09** | Diagnostics report download | Settings diagnostics panel |
| **W1-33** | Library pack import validation flow | Library workspace Import pack, entry-by-entry validation |
| **W1-48** | Diagnostics report panel | Settings panel: rows, copy, download, clear |
| **W5-07** | Camera occlusion under overhead geometry | `src/game/camera-occlusion.js`, live runtime + export, browser under-deck check |
| **W5-17** | Controller capsule configuration | `src/game/avatar.js` (`PLAYER_CAPSULE`) |
| **W5-18** | Avatar character binding | Export tags and binds the authored character; browser `bound=TGG_PLAYER_AVATAR` |

## Wave 2 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-02** | Material asset version validation | `validateMaterialAsset` rejects zero and future versions |
| **W2-03** | Texture slot validation | `validateTextureSlots` in `src/create/materials.js`; unknown slots and non-image values rejected |
| **W2-04** | Texture size guard | 8 MB encoded / 4096 px limit; oversized uploads and assets rejected, 2048 px warns |
| **W2-05** | Texture memory report | `textureMemoryReport` with per-slot encoded and estimated GPU bytes |
| **W3-01** | Clip validation version contract | `CLIP_FORMAT`/`CLIP_VERSION`; `validateClip` rejects newer clips and unknown formats |
| **W3-02** | Clip migration hook | `migrateClip` upgrades legacy clips; library insertion uses it |
| **W3-20** | Particle asset version contract | `particleDocument`/`validateParticleDocument`; one parameter rule set shared with effect assets |
| **W3-30** | Environment asset version contract | `environmentDocument`/`validateEnvironmentAsset`; unsupported documents leave the live environment untouched |

## Wave 3 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-06** | Shader graph version contract | `validateShaderGraphAsset` and graph-level `tgg-shader-graph` v1 checks; graphs are stamped on save/build |
| **W2-07** | Shader graph migration hook | `migrateShaderGraph` upgrades legacy graphs and runs on asset apply |
| **W3-03** | Animation track groups | `clipTrackGroups`/`setTrackGroup`/`renameTrackGroup`; collapsible group headers with counts and rename |
| **W3-07** | Timeline snapping options | `TIMELINE_SNAP_OPTIONS`, `snapTime`, snapped seeks and key insertion; SNAP control in the timeline |

## Wave 4 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-08** | Subgraph node type | `subgraph`/`input` node types; declared sockets, nested graph validation, neighbour editor palette |
| **W2-09** | Subgraph flatten/compile pass | `compileShaderGraph` inlines nested graphs with prefixed names and bound input expressions; nested subgraphs nest recursively |
| **W3-08** | Multi-select timeline keys | `selectTimelineKey`/`isKeySelected`/`selectedKeyCount`; shift-click selection, selected-key deletion, per-clip selection reset |
| **W3-09** | Timeline copy/paste keys | `copySelectedKeys`/`pasteKeys` with relative offsets, track groups, snapped paste origin and overwrite-in-place |

## Wave 5 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-10** | Node search | `searchNodeTypes` filters the palette by label, id, socket names/types and aliases; the palette has a live search field and an empty-result message |
| **W2-11** | Multi-select graph nodes | `selectNode`/`isNodeSelected`/`clearSelection`/`removeNodes`; shift/⌘/Ctrl-click adds or toggles, the inspector reports the group, dragging moves the whole selection and Delete removes it as one undo step |
| **W2-12** | Graph copy/paste | `copyNodes`/`pasteNodes` with a tagged editor clipboard, fresh ids, remapped internal edges, paste offset, one undo entry; Output is never duplicated and `input` nodes only paste inside a subgraph |

## Wave 6 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-13** | Comment and group nodes | `comment` is annotation-only (never emitted); `groupNodes` sizes a frame around the selection, dragging the frame moves its members, and copy/paste remaps membership while delete prunes it |
| **W2-14** | Texture node | `texture` samples a per-node `uTex<n>` sampler from a `data:image/…` URL, samples white until loaded or when unbound, has a brightness control and an image picker; `compileShaderGraph` returns the sampler list |
| **W2-15** | Constant node | Typed scalar constant (`float`/`vec2`/`vec3`) broadcasting one value, with type/value inspector controls |
| **W2-16** | Time node | `time` emits `uTime`; palette/registry node covered by the new compiler tests |
| **W2-17** | Normal node | `normal` emits `normalize(vNormalW)` as a `vec3` source |
| **W2-18** | Fresnel node | `fresnel` rim term `pow(1 - abs(dot(N, V)), 2)`; covered by the new compiler tests |

## Wave 7 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-26** | Export filename sanitizer | `sanitizeFilename` in `src/core/files.js`: leaf-only names, illegal characters, reserved device names, extension-preserving truncation and a fallback; every `download()` and the PNG export use it |
| **W2-19** | Preview lighting controls | The shader editor preview stage has a lit matte ball plus Key/Ambient sliders wired to a directional and ambient light |
| **W3-06** | Animation curve easing | `KEY_EASINGS` and a per-key `ease` (`smooth` default preserves existing curves, plus linear/easeIn/easeOut/easeInOut/step); `sampleTrack` shapes the segment, copy/paste keeps the curve, and the EASE select applies to selected keys |
| **W3-10** | Timeline loop region | `loopRegion`/`setLoopRegion`/`clearLoopRegion`; `tick` re-enters, wraps and stops inside the region; IN/OUT fields and a clear button in the transport, validated by `validateClip` |
| **W3-11** | Timeline markers | `clipMarkers`/`addMarker`/`removeMarker`; markers render on the ruler, click seeks and shift-click removes, and `validateClip` checks ids, labels and bounds |
| **W4-24** | Remote asset URL allowlist | `src/integrations/remote.js`: https-only (loopback http for development), credential rejection and a host allowlist enforced by `importGLBFromUrl`; `setRemoteAssetAllowlist` extends it |

## Wave 8 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-20** | Shader error line mapping | `compileShaderGraph` returns a `lineMap` from every emitted GLSL line to its node; `shaderErrorReport`/`describeShaderError` attribute driver `ERROR: 0:LINE:` output, live materials keep `userData.shaderLineMap`, and `renderer.debug.onShaderError` shows the node label in the preview status and error list |
| **W2-21** | Uniform and texture caching | Sampler uniforms are cached per source URL, so rebuilding a material (any graph edit) reuses the decoded texture instead of reloading it; all materials on one source share the texture behind their own uniform, unbound Texture nodes share one white sampler, the cache is bounded to 12 sources, and `shaderTextureCacheInfo`/`clearShaderTextureCache` expose it for diagnostics |
| **W4-20** | Project migration registry | `registerDocumentMigration(format, fromVersion, migrate)` plus `documentMigrations(format)`; `importDocument` applies migrations in order, returns `migrations` and refuses missing or non-advancing migrations. Legacy project version 0 upgrades to the current contract |
| **W4-21** | Asset migration registry | The same registry covers the asset-library pack; legacy version 0 fills `assets` and stamps the current format/version. Unknown formats, negative versions and non-function migrations are rejected at registration |
| **W4-24 follow-up** | Redirect-safe remote imports | `fetchRemoteAsset` re-checks the allowlist against the final URL after redirects, omits credentials, and returns bytes; `importGLBFromUrl` parses those bytes so the loader cannot follow a second redirect chain |

## Wave 9 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W3-05** | Pose library assets | `src/character/pose.js` (`createPoseDocument`/`validatePoseDocument`/`applyPoseDocument`) stores bone quaternions, bone offsets and the facial expression as a `tgg-pose` v1 document; `pose` is a library kind validated by `validateLibraryItem`, saveable from the character inspector and insertable from the Library workspace, with unknown bones reported and skipped |
| **W3-13** | Clip blend layers | `clip.layers` references another project clip with a weight; `addClipLayer`/`setClipLayerWeight`/`setClipLayerMuted`/`removeClipLayer`/`clipLayers`/`blendValues` and layer-aware `applyAt`/`sampleTrack`; the timeline has a BLEND bar with source picker, weight sliders, mute and remove, and `validateClip` checks layer ids, names, source and 0–1 weights |
| **W1-14** | Shared toast queue dedupe | `toast()` keys live toasts by kind and message, refreshes the same toast and its timer on a repeat, and shows a `×n` count instead of stacking identical messages; a dismissed toast frees its key |
| **W1-15** | Shared modal focus trap | `src/ui/focus.js` (`focusableElements`/`focusFirst`/`trapFocus`) keeps Tab and Shift+Tab inside the dialog and recovers escaped focus; `openModal` focuses the opened dialog, labels it for assistive tech and restores the previously focused control on close |

**Program totals:** 72 done, 0 partial, 178 queued, 0 blocked.

## Wave 10 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W3-14** | Additive animation layer | Layers carry an optional `mode: "blend" | "additive"` within clip v1; additive layers add the source clip's motion (`next − reference`, slerped for quaternions) to the base pose, `setClipLayerMode` switches a layer, `blendValues` takes `{ additive, reference }`, `validateClip` rejects unknown modes and the BLEND bar has a mode button |
| **W1-16** | Keyboard shortcut registry | `src/ui/shortcuts.js` declares every studio key once (`registerShortcut`, `listShortcuts`, `matchShortcut`, `normalizeShortcut`, `formatShortcut`, `shortcutForEvent`); the viewport and shell key handlers now dispatch through it and the Studio guide is generated from the registry |
| **W1-17** | Shortcut conflict detection | `shortcutConflicts()` groups registrations by scope and combination and reports ids and labels; a duplicate id, a missing key or a missing handler is refused at registration |
| **W2-30** | Light-rig version validation | `LIGHT_RIG_FORMAT`/`LIGHT_RIG_VERSION` join the shared contracts; `validateLightRig` rejects a newer, zero or non-integer version, accepts a missing version as 1 and `createLightRigAsset` stamps the current version |

**Program totals:** 76 done, 0 partial, 174 queued, 0 blocked.

## Wave 11 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-18** | Mobile safe-area layout pass | `--safe-top/right/bottom/left` map `env(safe-area-inset-*)`; the body keeps notch width off the layout, the bottom bar, docks, mode sheet and toast stack add the bottom inset, and the topbar adds the top inset at the compact breakpoint |
| **W1-19** | Mobile bottom-sheet navigation | Compact layouts hide the inline mode row and open a bottom sheet from a `⌄` trigger; the sheet lists all ten modes in a three-column grid with an active state, closes on pick, backdrop or Escape, and returns focus |
| **W1-20** | Responsive rail breakpoint audit | `src/ui/layout.js` holds `RAIL_BREAKPOINTS`, `RAIL_WIDTHS`, `layoutSize` and `railLayout`; the shell tags `body[data-layout]` on load and resize and the CSS breakpoints are asserted against the same table |

**Program totals:** 79 done, 0 partial, 171 queued, 0 blocked.

## Wave 12 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-21** | WebGL context-loss recovery | `src/core/context-loss.js` tracks losses/restorations; the renderer prevents the default loss, pauses the frame loop, records diagnostics, shows a banner and re-applies size, projection, post-processing and shadow state on restore |
| **W3-04** | Bone track mirroring | `mirrorBoneName`, `mirrorKeyValue` and `mirrorBoneTracks` copy left/right bone tracks with mirrored quaternions and positions, overwrite instead of duplicating, skip centre or missing bones, and the timeline has a Mirror action |

**Program totals:** 81 done, 0 partial, 169 queued, 0 blocked.

## Wave 13 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-22** | Texture atlas export | `src/create/texture-atlas.js`: `collectMaterialTextures` merges maps shared by several slots, `planTextureAtlas` shelf-packs them deterministically into a power-of-two atlas with padding and a size limit, `textureAtlasManifest` records each map's rect and UVs, and `buildTextureAtlas` draws the PNG; the material inspector exports `<name>-atlas.png` plus `.json`, and unreadable maps are reported as skipped |
| **W2-23** | PBR anisotropy | `anisotropy` and `anisotropyRotation` descriptor fields build a `MeshPhysicalMaterial`, survive `describeMaterial`/`makeMaterial` round-trips and project save/load, are range-checked and are editable in the inspector with the angle in degrees |
| **W2-24** | PBR clearcoat | `clearcoat` and `clearcoatRoughness` use the same descriptor, validation, persistence and inspector path |
| **W2-25** | PBR transmission | `transmission`, `thickness` and `ior` (1–2.333) are validated and persisted; editing any physical property promotes the material with `physicalMaterialFrom`, preserving colour, surface values and loaded textures |

**Program totals:** 85 done, 0 partial, 165 queued, 0 blocked.

## Wave 14 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-26** | Reflection probe foundation | `src/vfx/probe-document.js` defines validated probe documents (position, radius, power-of-two resolution, intensity) and nearest-covering-probe planning; `src/vfx/reflection-probes.js` captures a `CubeCamera`/PMREM texture, assigns per-material `envMap`, applies the nearest probe over the scene, clears assignments and reports state; probes persist in `env.probes` |
| **W2-27** | PMREM refresh on environment change | `initEnvironment` and `refreshEnvironmentPMREM` build image-based lighting from the live sky/ground via `environmentPanoramaScene` (RoomEnvironment only as fallback), `applyEnvironment` schedules a debounced rebuild, `environmentPMREMReport` exposes revision/source, and captured probes re-capture on `environment:pmrem` |
| **W2-28** | HDRI import | `src/vfx/hdri.js` parses Radiance headers, validates `tgg-hdri` v1 documents (data URL, encoded size, dimensions, exposure) and applies `.hdr` files through `RGBELoader` to the environment PMREM and backdrop; `hdri` is a library kind |
| **W2-29** | HDRI export | `exportEnvironmentHdri` renders the sky/ground scene to a cube, resamples it equirectangularly and writes an uncompressed RGBE Radiance file; the UI downloads `<project>-hdri.hdr`, and a browser round-trip re-imports the result |

**Program totals:** 89 done, 0 partial, 161 queued, 0 blocked.

## Wave 15 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-31** | Directional shadow cascade settings | `src/create/shadow-settings.js` defines `SHADOW_DEFAULTS`/`SHADOW_LIMITS`, `shadowSettings`, `validateShadowSettings`, `normalizeShadowSettings`, `applyShadowSettings`, the practical-split `cascadeSplits` and `shadowReport`; new lights use the same defaults, the inspector edits bias/normal bias/radius/cascades/split lambda/extent and shows the splits, and `light.shadow` persists through the project and library round-trips. The viewport still renders one map per light and the report says so (`renderedCascades: 1`) |
| **W2-32** | Spot-light cookie support | `setSpotCookie`/`clearSpotCookie`/`spotCookieInfo` validate through `validateTextureDataUrl`, cap at 2048 px per side and set an sRGB `light.map`; the source data URL is kept in `light.userData.cookie`, serialized as `light.cookie` and restored with the light; the inspector can add, replace and clear a cookie and shows its dimensions |
| **W2-33** | Real RectAreaLight support | `rectArea` joins `LIGHT_TYPES` as a `THREE.RectAreaLight` with lazy `RectAreaLightUniformsLib.init()`; width/height are clamped to 0.1–20 m on create, edit and restore, both are serialized, the project restore path no longer falls back to a `PointLight`, and the inspector states that area lights cast no shadows |

**Program totals:** 92 done, 0 partial, 158 queued, 0 blocked.

## Wave 16 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-34** | Focal-length presets | `CAMERA_LENS_PRESETS` holds six full-frame lenses (14/24/35/50/85/135 mm); `lensPreset` resolves an id or nearest millimetre, `cameraLensReport` returns focal length/FOV/preset/sensor width and `applyCameraLensPreset` routes through `updateCamera` so the FOV, project document and history stay in step; the Cameras panel highlights the active lens |
| **W2-35** | Orthographic frame helper | `orthoFrameSize` fits a box to the current aspect, padding and title-safe fraction; `frameOrthoCamera` switches the camera to orthographic, sets `orthoSize`, resets zoom, targets the bounds centre and keeps the viewing direction at a clearing distance; the Cameras panel offers “Fit selection” for orthographic cameras |
| **W2-36** | Camera safe-frame overlay | `src/core/safe-frame.js` provides normalised action/title rectangles, thirds and centre geometry, validation and the `app.settings.safeFrame` preference; the viewport draws a pointer-transparent overlay with both chrome and camera-panel toggles, and the guides never appear in WebGL stills |

**Program totals:** 95 done, 0 partial, 155 queued, 0 blocked.

## Wave 17 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-37** | Cinematic render profile | `cinematic` adds filmic exposure (1.18), tuned bloom (0.62/0.72/0.82), full resolution and shadows, plus a 2.39:1 frame; `applyRenderProfile` drives exposure/bloom and the viewport draws letterbox bars from `letterboxBars` for the live aspect; bars are DOM-only, so stills stay uncropped |
| **W2-38** | Battery-saver render profile | `battery` sets a 0.75× pixel ratio, disables shadows/bloom and caps drawing at 30 fps through `app.settings.frameCap`; the loop keeps controls, tweens and callbacks live and skips only the draw, gated by the tested `shouldRenderFrame` |
| **W2-39** | Adaptive pixel ratio | `src/core/render-budget.js` supplies the deadband/step/clamp controller; `syncAdaptivePixelRatio` consumes `viewport:stats`, changes at most once per 1.2 s and reports `{enabled, base, ratio, targetMs, measuredMs}`; the Performance section has an Adaptive pixel ratio toggle, and cinematic disables it for a stable look |

**Program totals:** 98 done, 0 partial, 152 queued, 0 blocked.

## Wave 18 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-40** | GPU timer diagnostics | `src/core/gpu-timer.js` detects `EXT_disjoint_timer_query_webgl2` (WebGL 1 fallback), pools at most 4 pending queries, discards disjoint batches and keeps last/average/peak over 30 samples; the loop brackets the draw, `viewport:stats` carries the report, the Performance panel shows GPU ms or the extension reason, and the diagnostics export includes `gpu` |
| **W2-41** | Draw-call budget report | `src/core/draw-budget.js` grades `renderer.info.render.calls` against per-profile budgets (desktop 1200, balanced 800, mobile 320, cinematic 1500, battery 200) with ok/near/over warnings and a 90-frame average/session peak; the Performance panel shows calls/budget/percent/average/peak and the diagnostics export includes `draws` |

**Program totals:** 100 done, 0 partial, 150 queued, 0 blocked.

## Wave 19 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-42** | Texture compression hints | `src/create/texture-compression.js` maps the active profile to S3TC/DXT or ASTC 4×4, estimates uncompressed vs compressed VRAM from dimensions and alpha, warns on NPOT/oversized/unknown maps, and aggregates `textureMemoryReport().slots`; the material inspector shows format, savings and the first warning |
| **W2-43** | Validation extension report | `GLTF_EXTENSIONS`/`assetExtensionReport` list clearcoat, transmission, anisotropy, emissive-strength and lights requirements plus unsupported features (custom shaders, points); `validateObject3D` carries the report, GLB exports include it and the export summary names the extensions |
| **W2-44** | GLB fallback report | `src/assets/glb-report.js` structures shader-graph conversions and skipped objects into converted/skipped counts with per-object detail, warnings and a summary; `buildObjectGLB`/`exportGLB` return `fallbackReport` on success and failure and `formatExportReport` appends it |

**Program totals:** 103 done, 0 partial, 147 queued, 0 blocked.

## Wave 20 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-45** | GLB texture embedding limits | `src/assets/glb-texture-limits.js` counts unique embedded data-URL textures, applies profile caps (desktop/cinematic 4096 px · 24 MB, balanced 2048 · 16 MB, mobile 1024 · 12 MB, battery 512 · 6 MB), passes `maxTextureSize` to the exporter, reports downscaled maps and refuses exports over the encoded-byte budget; `textureReport` is returned and summarised |
| **W2-46** | Terrain material layers | `src/create/terrain-layers.js` blends four optional image maps (base, vegetation, high, rock) by the baked height/slope thresholds with per-layer tiling and vertex-colour fallback; terrain gains UVs, the inspector has add/replace/clear per layer plus a repeat slider, and maps/tiling/range persist through the material descriptor |

**Program totals:** 105 done, 0 partial, 145 queued, 0 blocked.

## Wave 21 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-47** | Terrain distance LOD | Terrain builds a cached high/medium/low chain (1 / 0.5 / 0.25, minimum 8 segments) from the authoritative heightfield with matching layer colours; auto mode switches on camera distance every 0.35 s, the brush suspends switching, manual Auto/High/Medium/Low is in the inspector with a triangle/chain readout, and every edit restores full detail while saves and GLB exports always use full-resolution geometry |
| **Fix** | Wave 20 terrain export | Layered terrain maps now produce a `terrain-layers` GLB fallback and export warning naming the dropped maps; the carrier base map is no longer duplicated in the material descriptor |

**Program totals:** 106 done, 0 partial, 144 queued, 0 blocked.

## Wave 22 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-48** | Terrain normal-map generation | `src/create/terrain-normal.js` bakes a tangent-space normal map from the authoritative heightfield (central differences over bilinear samples), encodes it as an 8-bit RGBA PNG data URL with a dependency-free stored-deflate encoder, and attaches it to `material.normalMap`; the inspector offers 64²/128²/256² resolution, a live 0–4× `normalScale` strength, Generate/Regenerate/Clear and a bytes/staleness readout; a height fingerprint marks edits stale without discarding the map; `terrain.normal` plus `textures.normalMap` persist through the material descriptor and `makeMaterial`, and the map counts against the GLB texture budget and is embedded on export |

**Program totals:** 107 done, 0 partial, 143 queued, 0 blocked.

## Wave 23 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W2-50** | Scene complexity budget presets | `src/create/complexity.js` defines four frozen presets (Showcase, Production, Mobile, Draft preview) covering triangles, meshes, lights, textures and draw calls, with `auto` mapped from the render profile (desktop/cinematic → Showcase, balanced → Production, mobile → Mobile, battery → Draft); `sceneCounts` measures the live graph, `gradeComplexity` grades each metric pure with per-metric warnings and the worst-case level, draw calls join only after a rendered frame, the Performance & complexity panel offers the preset select plus value/limit usage lines, the choice persists in `app.settings.complexityPreset`, and diagnostics export `complexity` |

**Fix (B24):** the draw-call ceiling now has a single owner —
`drawCallBudget(profile)` in `src/core/draw-budget.js`. Presets grade content
(triangles, meshes, lights, textures) only, the panel shows draw calls once, and
a render-profile change refreshes the readout. Covered by the cinematic
draw-call test in `test/program-wave23.test.js`.

**Program totals:** 108 done, 0 partial, 142 queued, 0 blocked.

## Wave 25 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-25** | Bridge manifest handshake | `src/integrations/bridge-handshake.js` defines protocol 1 messages `tgg:bridge-hello` (studio manifest summary, request id) and `tgg:bridge-ack` (host id/name/version/capabilities) with strict validation, and an injectable state machine (`idle`/`pending`/`ready`/`timeout`/`unavailable`) that sends to host window/opener, times out after 1.5 s and lets a late valid ack still complete the handshake, while acks from windows the hello was not posted to are ignored; `beginBridgeHandshake`/`initBridgeHandshake` are declared bridge exports, `bridgeStatus()` carries `handshake`, `tgg:bridge-handshake` updates the Settings panel, and the manifest's bridge service lists the new API |

**Program totals:** 109 done, 0 partial, 141 queued, 0 blocked.

## Wave 26 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-26** | Bridge postMessage schema | `src/integrations/bridge-schema.js` validates all three bridge messages (`tgg:bridge-hello`, `tgg:bridge-ack`, `tgg:creative-universe` export) and returns a normalised copy or a reason; every field is bounded (request id 128, ids 64, name 64, version 32, 16 capabilities of 32 chars, 32 formats/services, export kind 48), unknown fields are dropped and duplicates removed; `readBridgeAck` now runs through it, `sendAssetToTGG` refuses a malformed export instead of posting it, `readBridgeMessage` is a declared bridge export, and the handshake requires a source window (missing `event.source` is untrusted) |

**Program totals:** 110 done, 0 partial, 140 queued, 0 blocked.

## Wave 27 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-29** | Integration health check | `src/integrations/health.js` returns a pure report — status (`ok`/`attention`/`degraded`), per-service module/export/adapter rows, every format with id/version/media type, bridge state with host summary and a ten-minute staleness flag, `adapterCoverage()` problems and coded issues with severities; the Settings panel shows `healthSummary()` and refreshes it on every handshake change, and the diagnostics report embeds the report under `integration` |

**Program totals:** 111 done, 0 partial, 139 queued, 0 blocked.

## Wave 28 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-30** | Integration diagnostics report | `src/integrations/diagnostics-report.js` builds the shared report (`reportVersion` 1, app, timestamp, full health report under `integration`, bounded log, caller context), redacts credential-named keys recursively, trims the oldest events to a 64 KiB default budget and returns a reduced `oversized` report when even health alone exceeds it; the Settings Copy/Download actions now use it |

**Program totals:** 112 done, 0 partial, 138 queued, 0 blocked.

## Wave 29 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-27** | Bridge event versioning | `BRIDGE_EVENT_VERSION` (1) is stamped on every export by the new `bridgeExport()` builder; `readBridgeMessage` treats a versionless event as version 1, rejects a newer version explicitly and rejects unusable values; the manifest advertises `bridge.version`, the hello carries `studio.bridgeVersion`, and the studio re-exports and declares `bridgeExport` |

**Program totals:** 113 done, 0 partial, 137 queued, 0 blocked.

## Wave 30 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-28** | Bridge error reporting | `src/integrations/bridge-errors.js` defines the bridge error codes and `reportBridgeError()`; every schema and handshake rejection now carries a code, the studio logs one bounded diagnostic for reportable failures only (handshake timeout/unavailable, bad ack from a posted window, invalid export) and ignores stray windows, and the cue-sheet action surfaces export failures instead of a false success toast |

**Program totals:** 114 done, 0 partial, 136 queued, 0 blocked.

## Wave 31 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-42** | API error taxonomy | `src/ai/api-errors.js` classifies provider failures into eleven codes with HTTP-status mapping, abort/network detection and a retryable flag; `apiError()` throws coded errors and `classifyApiError()` returns the same shape; provider config, HTTP and proxy failures now use it, `testConnection()` returns `{ code, retryable }` and Settings shows the code beside the message |

**Program totals:** 115 done, 0 partial, 135 queued, 0 blocked.

## Wave 32 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-23** | Storage abstraction | `src/core/storage.js` provides `get`/`set`/`remove`/`readJSON`/`writeJSON` over any localStorage-shaped backend, with a write-probed browser backend, a Map-backed memory fallback and a `persistent` flag; preferences, the project autosave and the bridge hint now use it, a full store surfaces as an honest save failure, and the shared store re-resolves when the backend identity changes |

**Program totals:** 116 done, 0 partial, 134 queued, 0 blocked.

## Wave 33 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-40** | API rate-limit handling | `src/ai/rate-limit.js` parses `Retry-After` (seconds or HTTP date, capped at fifteen minutes, 30 s default) and keeps per-provider cooldowns; a 429 pauses only that provider, and while paused `complete()` fails fast with `api.rate-limit` plus `retryAfterMs` instead of calling the network, leaving other failures unaffected |

**Program totals:** 117 done, 0 partial, 133 queued, 0 blocked.

## Wave 34 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-41** | API retry and backoff | `src/ai/retry.js` retries only timeout/network/server up to three attempts with exponential 400 ms–8 s delays and ±25 % jitter, leaving auth/quota/config failures and rate limits to fail fast; `complete()` wraps the provider call, and `withRetry`/`backoffDelay` accept injected clock, sleep and randomness for tests |

**Program totals:** 118 done, 0 partial, 132 queued, 0 blocked.

## Wave 35 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-34** | Offline asset-sync queue | `src/assets/sync-queue.js` keeps undeliverable bridge exports in `tggcu:sync-queue:v1` (20-entry cap, per-entry attempts), `sendAssetToTGG` reports `queued` instead of dropping them, and a `ready` handshake flushes the queue in order, keeping anything a host refuses |

**Program totals:** 119 done, 0 partial, 131 queued, 0 blocked.

## Wave 36 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-34 hardening** | Single-flight, ack-gated flush | `flushSyncQueue` shares one in-flight run per queue; posted entries stay queued with `sentAt` until a `tgg:bridge-delivery-ack` for their id arrives, are re-posted only after the 30 s ack window, and an ack for an unposted entry is refused |
| **W4-35** | Conflict-resolution metadata | Exports carry `{ assetId, revision, baseRevision, at }`; `src/assets/conflict.js` classifies `same`/`local-newer`/`host-newer`/`diverged`/`unknown` and resolves a policy to `send`/`receive`/`ask`, defaulting to ask when the host is newer or the revisions diverged |

**Program totals:** 120 done, 0 partial, 130 queued, 0 blocked.

## Wave 37 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-38** | Export checksum manifest | Project exports and library packs now carry `integrity { algorithm: 'sha256', version: 1, bytes, hash }` over a canonical JSON form that excludes the manifest itself; `src/integrations/integrity.js` provides canonicalisation, SHA-256 and stamping, and export failures surface as a toast instead of an unhandled promise |

**Program totals:** 121 done, 0 partial, 129 queued, 0 blocked.

## Wave 38 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W4-39** | Import integrity checks | `verifyIntegrity` reports `absent`/`verified`/`unsupported`/`mismatch`; project import verifies before touching the scene and library import verifies before saving any asset, both refusing with `integrity.*` codes while pre-W4-38 files still load; project and library export now catch hashing failures and toast them |

**Program totals:** 122 done, 0 partial, 128 queued, 0 blocked.

## Wave 39 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-29** | Export metadata manifest | `src/game/export-manifest.js` builds a `tgg-game-export-manifest` v1 (formats/versions, title, scene counts, spawn, character, player tag, environment palette, GLB bytes/validation) and embeds it as a JSON `<script>` in the standalone game, with `<` escaped; `exportGameHTML` also returns the manifest |

**Program totals:** 123 done, 0 partial, 127 queued, 0 blocked.

## Wave 40 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-34** | Environment export manifest | `src/game/environment-manifest.js` builds a `tgg-environment-manifest` v1 (source preset, nine-colour palette, lighting intensities/exposure/sun position, fog/stars/clouds/weather, water, probe count, contract) and the game manifest carries it as `environment`; missing values are explicit nulls |

**Program totals:** 124 done, 0 partial, 126 queued, 0 blocked.

## Wave 41 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-35** | Terrain collision tags | Terrain meshes carry `userData.gameTag = 'terrain'` (and older scenes are recognised from `userData.terrain`); `src/game/terrain-collision.js` builds `{ name, walkable, size, segments, preset }` records and the game manifest lists them under `collision.terrain` |

**Program totals:** 125 done, 0 partial, 125 queued, 0 blocked.

## Wave 42 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-36** | Slope limits | Terrain records carry `maxSlopeDeg` (default 45, clamped 1–89, per-terrain override); `src/game/slope-limits.js` provides the clamped limit and an embeddable `slopeDegreesAt`/`withinSlopeLimit` pair, and the exported controller refuses horizontal steps whose measured gradient exceeds the limit |

**Program totals:** 126 done, 0 partial, 124 queued, 0 blocked.

## Wave 43 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-37** | Capsule collision | `src/game/capsule-collision.js` embeds `capsuleBoxes`/`capsuleBlocked`/`resolveCapsuleMove`; the exported game builds tall-prop boxes (terrain names excluded, low steps walkable) and resolves movement per axis against the 0.34 m × 1.38 m player capsule |

**Program totals:** 127 done, 0 partial, 123 queued, 0 blocked.

## Wave 44 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-01** | Project template registry | `src/core/project-templates.js` defines four built-in starts (Blank Universe, Film Scene, Game World, Night Stage) with environment/demo options; lookups return copies and `projectTemplateOptions` refuses unknown ids |
| **W3-32** | Lighting preset library | `src/create/lighting-presets.js` lists rigs, builds lights through an injected `createLight`, and never touches the scene |
| **W3-33** | Three-point lighting preset | Warm key, cool fill and a bright rim, each with position/intensity/colour |
| **W3-34** | Neon lighting preset | Magenta and cyan practicals plus a violet hemisphere fill |
| **W3-35** | Outdoor lighting preset | Sun, sky/ground hemisphere and a warm bounce fill |
| **W3-36** | Lighting preset save/load | `tgg-lighting-preset` v1 documents validate type/position/intensity/colour, save live `createLight` lights (max 8) and rebuild them through `buildLightingPresetLights` |
| **W4-31** | Integration settings panel | `src/integrations/panel.js` summarises health status, services/formats, host globals/capabilities, the first four notes and the sync-queue length; Settings → TGG systems renders the lines and refreshes on handshake/ack/export events |
| **W5-39** | Jump buffering | `src/game/movement.js` embeds a 120 ms buffer; Space and the mobile jump button only queue a press, consumed on landing |
| **W5-40** | Coyote time | The exported controller records the last grounded frame and allows a jump within 100 ms of leaving the ground |

**Program totals:** 136 done, 0 partial, 114 queued, 0 blocked.

## Wave 45 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-02** | New-project preset metadata and preview | `openProjectTemplates` renders the four registry starts with environment, tags and demo/empty badge; `newProject` now accepts and applies the template's environment; the AI panel's New project button opens the picker |
| **W1-03** | Recent-projects index | `src/core/recent-projects.js` keeps a bounded, name-deduplicated list in `tggcu:recent-projects:v1`; successful manual saves record the project and Settings shows the latest three |
| **W1-04** | Project rename validation | `src/core/project-name.js` trims/collapses spaces, caps at 64 characters, rejects control characters and warns when a recent project uses the name; the header input restores the old name on error |
| **W1-06** | Autosave last-good backup | `src/core/autosave-backup.js` copies the previous document to `tggcu:autosave:backup:v1` before each save; loading falls back to it and Settings can restore it |
| **W2-01** | Material preset audit | `src/create/material-audit.js` reports preset count, metal/transparent/emissive coverage, duplicate labels and invalid colour/roughness/metalness/opacity/emission pairs |
| **W3-21** | Particle system LOD | `src/vfx/particle-lod.js` scales draw ranges by distance (near 100%, mid 60%, far 25%, floor 16); the live ticker applies it to every system each frame |
| **W4-32** | Secrets-boundary audit | `src/integrations/secrets-boundary.js` scans exported documents for key-shaped values and secret-named fields without echoing them; Settings runs it over the project export and diagnostics |
| **W5-43** | Game lighting preset | `src/game/game-lighting.js` maps each environment to a studio rig (studio → three-point, city-night/club → neon, outdoor scenes → outdoor); the exported game builds those lights and the manifest records the preset |

**Program totals:** 144 done, 0 partial, 106 queued, 0 blocked.

## Wave 46 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-05** | Dirty-project unload guard | `src/core/unload-guard.js` installs one `beforeunload` handler that warns only while `app.project.dirty`; the bootstrap installs it after restore/new-project |
| **W1-07** | Autosave failure retry action | The save hint becomes “Autosave blocked — retry” (click or Enter/Space) and calls the manual save again; the hint survives later dirty updates |
| **W1-11** | Undo history labels | `history:changed` labels update the undo button to “Undo <action> (⌘Z)” while skipping undo/redo/init events |
| **W1-23** | Import file-size guard | `src/assets/import-guard.js` rejects files over 16/32/64 MB by kind before reading; `importFiles` and the project import action use it |
| **W2-49** | Terrain collision metadata | Collision records now carry `surface { material, layers }` and `lod { levels, active }` alongside the existing walkable/slope/size fields |
| **W3-24** | Particle preset library | `src/vfx/preset-library.js` lists built-ins and validates `tgg-particle-preset` v1 documents (count 16–5000, mode, colours, numeric params) |
| **W4-33** | Integration feature flags | `src/integrations/feature-flags.js` has safe defaults, persisted overrides, typo refusal and reset; Settings renders the five toggles |
| **W4-43** | Log redaction pass | Diagnostics details, messages and stacks pass through `redactSecrets` for Google/`sk-`/bearer shapes before storage |
| **W5-38** | Step-down smoothing | `src/game/step-down.js` keeps a grounded walk down a step (≤ step height) instead of falling, easing the feet at 20/s; larger drops still fall |

**Program totals:** 153 done, 0 partial, 97 queued, 0 blocked.

## Wave 62 — final completion sprint (2026-11-21)

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-37** | Asset usage references | `src/assets/usage.js`; library applications record `assetRefs`, project round-trip preserves them |
| **W1-50** | Core milestone audit | `src/core/milestone-audit.js`; live browser audit ready **8/8** (project, round-trip, exchange, 15 timeline tracks, 27 materials, 19 bones, 3 shots, budget) |
| **W3-15 / W3-16 / W3-17** | IK poles, bone rename, retarget profiles | Bone editor and IK/retarget panel; browser `Set pole` and `Apply profile` actions both toasted success |
| **W3-19** | Mocap recording retry | `src/anim/mocap-retry.js`, injected transient-retry tests; physical camera path remains a hardware limitation |
| **W3-22 / W3-23** | Particle collision and sprite sheets | `src/vfx/particles.js`; VFX panel toggles both live |
| **W3-39 / W3-43 / W3-44** | DOF, colour grading, LUT import | Real `BokehPass` + grade `ShaderPass`; browser toggled DOF `focus 3.4`, grade `saturation 1.2 / contrast 1.1`, applied and cleared a parsed 2³ LUT |
| **W3-41 / W3-42** | Render layers and alpha pass | `src/vfx/render-layers.js`; layers/alpha actions present in VFX panel |
| **W3-45…W3-48 / W3-50** | Storyboard versions, transitions, scrub, manifest, templates | `src/film/*`; browser captured/restored a shot version and scrubbed to `Medium — Wave` at 5.2 s with a cut transition |
| **W4-46…W4-48 / W4-50** | FreeBuff capability, picker, save/open and release audit | `src/integrations/freebuff-contract.js`, `release-audit.js`; browser integration audit ready **9/9** |
| **W5-15** | Collectible types | `src/game/collectible-types.js`; studio Play core pickup scored **750**; collectible type now survives project save/import and autosave reload (regression test), and the exported offline game scored **750** with **1/1** picked |
| **W5-30** | Standalone offline HTML | Export embeds `public/game-runtime.js`; loaded with CDN requests blocked (canvas, timer, no errors) and again with a real core collectible collected **1/1** for **750** points |
| **W5-31** | CDN fallback and version pinning | Pinned Three `0.160.0` with esm.sh → jsdelivr fallback; browser verified with the primary CDN deliberately blocked |
| **W5-41** | Moving platforms | `src/game/moving-platforms.js`; browser Play moved a tagged platform from `x=-1.95` to `x=-2.33` without drift |
| **W5-47** | Analytics opt-in | Separate consent in `src/integrations/analytics.js`; Settings toggle; no events are sent |
| **W5-48** | Release candidate build | `dist/assets/index-DR9plKdp.js`, 1,735,107 bytes, SHA-256 `75c41298ecfb13ac5536fceaa4ca4d6a8fe1d0b50364f19549fa842b8919f853`; 1.0 build preserved at `artifacts/tgg-1.0-build/` |
| **W5-49** | Desktop and mobile validation | Desktop 1440×900 studio + Play + export; touch-enabled mobile 390×844 standalone game: joystick displayed, drag moved the avatar **1.96 m**, knob reset, no overflow |
| **W5-50** | Final integration and release report | Core audit 8/8 + integration audit 9/9 + desktop/mobile matrix → `release-ready`; limitations recorded below |

**Program totals:** **250 done, 0 partial, 0 queued, 0 blocked.**

### Release readiness

- Production build: exit 0, `dist/assets/index-DR9plKdp.js` **1,735,107 bytes / 545.81 kB gzip**.
- Full regression: **508/508 passed**.
- Core cross-workstream audit: **8/8**; integration audit: **9/9**.
- Desktop and mobile workflows: **verified** (mobile is viewport/touch emulation, not a physical device).
- Creator-to-game export completion: the exported standalone game plays the authored **Wave** clip through an `AnimationMixer` (ForearmR/UpperArmR/Head quaternions change during play) and renders the authored **Embers** system (420 points drawn), scoring **750** with **1/1** collected. Unsupported content is named: `browRaise` has no exported blendshape, root motion stays with the controller, and sprite-sheet particles use the soft-sprite fallback. The acceptance artifact `artifacts/tgg-creator-workflow.html` was regenerated from the production bundle (`index-DR9plKdp.js`) and re-verified, so it matches the shipped code.
- Release status: **release-ready** with remaining limitations: the named export fallbacks above and physical-camera mocap retry, which cannot be exercised without hardware. CDN failover and mobile touch were both failure-tested in a browser.

## Wave 61 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W3-38** | Camera shake effect | Deterministic clip-level shake rides on camera position/target tracks without drift; the `CAMERA` control toggles it |
| **Review** | Shared track-key helper | `src/anim/track-key.js` now owns VFX/shader/camera key insert, replace and remove; dead `createShaderTrack` and repeated timeline commit blocks were removed |

**Program totals:** 220 done, 0 partial, 30 queued, 0 blocked.

## Wave 60 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W3-29** | Shader key control | The timeline now shows a `SHADER` control for selected graph meshes; opacity/time values create or remove `shader:` tracks from the UI |
| **W3-37** | Camera animation track | `camera:position` and `camera:target` tracks drive the editor camera and orbit target; a `CAMERA` key control writes keys at the playhead |

**Program totals:** 219 done, 0 partial, 31 queued, 0 blocked.

## Wave 59 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W3-29** | Shader animation timeline binding | `shader:opacity` and `shader:time` tracks drive `uOpacity`/`uTime` on live shader-graph materials; seeking and playback reuse the normal timeline sampler |
| **W3-31** | Environment transition blending | `blendEnvironment` interpolates preset colours, numbers and sun position; `transitionEnvironment` eases preset changes and commits the final environment |

### Review simplification

- VFX track parameters are now derived from the uniform map, removing a second hand-maintained parameter list.

**Program totals:** 218 done, 0 partial, 32 queued, 0 blocked.

## Wave 58 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W3-26** | VFX opacity keyframes | Opacity remains a clamped 0–1 VFX channel driving `uOpacity`; dedicated keying test covers the range and material update |
| **W3-27** | VFX emission keyframes | New `emission` channel (0–3) drives `uEmission` in the particle shader, serialises with the effect and validates as a particle parameter |
| **W3-28** | VFX playback sync | Playback applies opacity and emission tracks together from sampled clip values; test covers both uniforms and stored params at the same time |

### Review simplifications

- Removed the `backup:false` opt-out from `deleteAllAssets`; every bulk delete now requires a backup download and explicit confirmation.
- Removed the always-true pose/face checkmarks from the mocap report; model URLs stay in `models` without pretending to be probes.
- Simplified the recording summary to use the selected MIME type directly.

**Program totals:** 216 done, 0 partial, 34 queued, 0 blocked.

## Wave 57 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-34** | Bulk-delete fail-closed follow-up | Deletion requires an explicit backup confirmation after the download starts; a missing, declined or throwing confirmation leaves every asset in place |
| **W3-18** | Mocap capability diagnostics | `mocapCapabilities` reports camera, secure context, WebGL, WASM and model configuration; Mocap Studio and Diagnostics expose the report |
| **W3-49** | WebM recording diagnostics | `recordingCapabilityReport` reports MediaRecorder, canvas capture and every candidate codec; Diagnostics exposes the report |

**Program totals:** 213 done, 0 partial, 37 queued, 0 blocked.

## Wave 56 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-27** | Download failure handling | `downloadBlob`/`downloadDataUrl` catch browser failures, return `{ok:false,message}`, and export actions surface the message; failed library backups abort deletion |
| **W1-34** | Library bulk-delete backup | `deleteAllAssets` writes a `tgg-asset-library` backup download before clearing; a failed download leaves the library untouched |
| **W1-41** | Project export checksum | `exportProjectFile` returns the integrity manifest and the success toast shows the first 12 SHA-256 characters |
| **W1-43** | Storage schema migration hook | `migrateStorageJSON` stamps unversioned records and runs only missing migrations; settings load through it |

**Program totals:** 211 done, 0 partial, 39 queued, 0 blocked.

## Wave 55 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-14** | Collectible respawn | Every Play run resets authored pickups visible, including ones collected in the previous run; the standalone already recreates them |
| **W5-16** | Interaction prompts | Play and exported games show the nearest visible signal node and its distance within twice the pickup radius |
| **W5-24** | Mobile performance profile | Standalone games choose the mobile renderer profile from coarse pointer or width under 760px: no antialias/shadows and 1.25× pixel ratio |

**Program totals:** 207 done, 0 partial, 43 queued, 0 blocked.

## Wave 54 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-25** | Game asset-budget report | Game Studio can build the export without downloading it and reports meshes, triangles, textures, texture bytes/cap and GLB size |
| **W5-26** | Game texture-limit enforcement | The shared builder rejects over-budget textures; the export gate surfaces the overrun and blocks the download |
| **W5-27** | Export validation gate | `gameExportGate` blocks missing/failed validation and texture overruns before any file is written |
| **W5-28** | Export warnings UI | Warnings are listed in a confirmation prompt with the budget; cancelling returns `cancelled` and writes nothing |

**Program totals:** 204 done, 0 partial, 46 queued, 0 blocked.

## Wave 53 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W5-22** | Touch-control refinement | Shared joystick shaping adds a 0.12 centre deadzone, analog strength and sprint at 0.86; the HUD knob follows the shaped vector |
| **W5-23** | Gamepad support | Standard gamepad left stick moves, A/Y jumps, B/RT/L3 runs; Play and the exported game both poll it |
| **W5-44** | Game audio hooks | Synthesized jump, pickup and win cues with a project-level Sound cues toggle; exported games carry the same cues |
| **W5-45** | Score persistence | Best score is stored per project, shown in Game Studio and the exported HUD/win screen, and survives reloads |

**Program totals:** 200 done, 0 partial, 50 queued, 0 blocked.

## Wave 52 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-12** | History size preference | Settings exposes 10/24/50/100 undo steps; `historyLimit` clamps to 5–100, trims old past/future states and persists in device preferences |
| **W1-30** | Asset catalog pagination | `paginateLibraryAssets` uses eight-item pages with clamped page numbers; the library shows `1–8 of 13` style ranges and Previous/Next controls |
| **W1-31** | Catalog empty and error states | Distinct “Nothing saved” and “No assets match these filters” states, a Clear filters action, and an error panel with Retry when IndexedDB reads fail |
| **W1-47** | Actionable error toasts | `toast()` accepts a labeled recovery action; library read failures offer Retry in both the error panel and the toast |

**Program totals:** 196 done, 0 partial, 54 queued, 0 blocked.

## Wave 51 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-45** | Selection history | `src/core/selection-history.js` keeps a bounded back/forward stack; header buttons and Alt+←/Alt+→ restore previous selections, and project loads reset it |
| **W1-46** | Viewport focus mode | Viewport focus button and ⌘/Ctrl+Shift+F hide the header, docks and footer; Escape restores the workspace |
| **W1-49** | Mobile diagnostics view | A mobile-only Diagnostics action opens the bounded session log as a full-screen modal with wrapped traces and stacked report actions |
| **W5-10** | Checkpoint save/load in the scene | C saves position, score, collected items and time; R restores them. Play also exposes Save/Restore checkpoint buttons and the exported game supports both keys |
| **W5-11** | Respawn on true void | Play and the exported controller probe the scene's walkable geometry; leaving it is a real fall, and passing 25 m below spawn returns the avatar to the active point |
| **W5-21** | Game settings menu | Project game settings add look sensitivity and control-hint visibility; the exported pause menu exposes both controls |
| **W5-46** | Completion screen | Play and exported games show score, signals and elapsed time with Play Again and Continue/Return actions |

**Program totals:** 192 done, 0 partial, 58 queued, 0 blocked.

## Wave 50 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-39** | Cross-project catalog search | `filterLibraryAssets` and `listAssets` search name, kind, tags, provenance source and project name; the library placeholder is “Search name, tag or project…” |
| **W1-42** | Autosave interval setting | `src/core/autosave-settings.js` normalizes 1/2/5/10 s; Settings exposes the select and `scheduleAutosave()` uses the chosen delay |
| **W1-44** | Outliner keyboard navigation | ArrowUp/ArrowDown/Home/End move selection and Enter frames the object; focus is restored after the outliner re-render |
| **W4-45** | FreeBuff host detection | `src/integrations/freebuff-host.js` detects the bridge host identity plus `FreeBuff`, `freebuff` and `__FREEBUFF__` globals; the integration panel names the detected host |
| **W5-09** | Multiple spawn points | `src/game/spawn-config.js` stores up to eight named points with an active index and legacy fallback; Game Studio can set, add, rename, remove, clear and select points, and export uses the active one |
| **W5-13** | 3D collectible pickup check | `src/game/pickup-distance.js` compares full 3D distance in studio Play and the exported game instead of ignoring height |
| **W5-33** | Game error screen | Exported games show a titled error overlay with Retry and Continue actions on parse failure, including synchronous throws and a 15 s load watchdog |

**Program totals:** 185 done, 0 partial, 65 queued, 0 blocked.

## Wave 49 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-29** | Asset sort controls | `sortLibraryAssets` sorts by newest, oldest, name or kind without mutating the catalog; the library toolbar adds a sort select |
| **W1-32** | Library storage quota report | `src/assets/library-storage.js` sums stored asset payload bytes and reports the browser origin usage/quota, with a graceful unavailable label; the library meta row shows the report |
| **W1-35** | Asset rename and tag edit | `src/assets/asset-metadata.js` normalizes names/tags and `updateAssetMetadata` persists edits; the library card opens name and comma-separated tag prompts |
| **W1-36** | Asset duplicate action | `duplicateAsset` builds a fresh id/name/payload copy through `duplicateAssetDraft`; copied names are unique (`copy`, `copy 2`) |
| **W4-37** | Project provenance metadata | `src/core/project-provenance.js` stamps source, studio version, original project name and creation time; project create/serialize/import preserve it |
| **W5-08** | Spawn marker system | `src/game/spawn-config.js` clamps and persists `game.spawn`; Game Studio sets it from the selection or view target, shows a helper-only marker and exports it as the start point |
| **W5-20** | Pause and resume | Play mode binds P to pause/resume and freezes the simulation timer; exported games bind Escape/KeyP, show a pause overlay and expose a Resume button |
| **W5-32** | Game loading screen | Exported games show a branded loading overlay until the GLB is ready, then fade it out; a failed load reports the fallback status |

**Program totals:** 178 done, 0 partial, 72 queued, 0 blocked.

## Wave 48 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-22** | Renderer capability report | `src/core/renderer-capabilities.js` summarises WebGL level, texture/cubemap/uniform limits, anisotropy, float textures, pixel ratio and unmasked GPU strings; Settings → Diagnostics → Renderer report shows the summary |
| **W1-28** | Asset tag filter | `src/assets/catalog.js` filters the loaded catalog by kind, query and tag; the library adds a tag select populated from saved assets |
| **W1-38** | Thumbnail fallback placeholder | Missing thumbnails use a kind glyph (or the asset initial); a broken image is replaced by the same glyph on `error` |
| **W1-40** | Offline status indicator | `src/integrations/network-status.js` renders Online/Offline beside the save status and follows browser online/offline events |
| **W3-40** | Motion-blur toggle | `src/core/post-fx-settings.js` drives an AfterimagePass in the shared composer; Settings → Studio has a Motion blur toggle that persists |
| **W4-36** | Asset provenance metadata | `src/assets/provenance.js` stamps saved assets with source, studio version, project name and creation time; library cards show the source and project |
| **W5-12** | Collectible radius configuration | `src/game/pickup-config.js` clamps a 0.3–4 m radius; Game Studio exposes a slider, the manifest records `scene.pickupRadius` and the exported controller uses it |
| **W5-19** | Game HUD diagnostics toggle | Exported games include a hidden diagnostics panel toggled with H, showing fps, triangles, position, grounded state, pickups and radius; the manifest records `hud.diagnosticsKey` |

**Program totals:** 170 done, 0 partial, 80 queued, 0 blocked.

### Follow-up delivered with this batch

The timeline's VFX key control creates and edits a track on the selected particle system: parameter select, value field, Key and Remove-key actions, with the parameter and sampled value preserved across re-render. Covered by `test/program-wave54.test.js`.

## Wave 47 — delivered in this batch

| Task | Deliverable | Evidence |
| --- | --- | --- |
| **W1-10** | Boot fatal screen with diagnostics copy | `src/ui/fatal-screen.js` escapes the error, shows the diagnostics JSON and offers Reload and Copy diagnostics; `main.js` wires the buttons without inline handlers |
| **W1-13** | Snapshot diff summary | `src/core/snapshot-diff.js` compares object ids/names/transforms, clips and environment; undo/redo return the diff and the shell toast shows e.g. “Undo · −1 object” |
| **W1-24** | Import extension and MIME check | The guard now rejects unknown extensions and mismatched non-generic MIME types while tolerating empty and octet-stream types |
| **W1-25** | Drag-drop import queue | `src/assets/import-queue.js` validates, caps at 12 files and drains sequentially; window drag/drop shows a drop overlay and reports rejected files |
| **W3-12** | Audio cue markers | `src/anim/audio-cues.js` stores audio cues in clip markers with source validation (HTTPS, relative or data:audio), nearest-cue lookup and an audio marker style |
| **W3-25** | VFX timeline track | `src/anim/vfx-track.js` builds `vfx:<param>` keyframe tracks (seven parameters) and the timeline applies them to particle uniforms during playback |
| **W4-22** | Auth-ready user-scoping contract | `src/integrations/user-scope.js` normalises scopes, builds scoped storage keys, stamps owners and checks ownership with an explicit anonymous scope |
| **W4-44** | Telemetry opt-in | `src/integrations/telemetry.js` returns no event unless the telemetry flag is on, allows five event names and strips private-looking fields; status states `sends: false` |
| **W5-42** | Water-plane collision metadata | `src/game/water-collision.js` records enabled/height/opacity and the game manifest carries it under `collision.water` |

**Program totals:** 162 done, 0 partial, 88 queued, 0 blocked.

## Workstream 1 — Creative Universe core (50)

| ID | Task | Depends | Status |
| --- | --- | --- | --- |
| W1-01 | Project template registry with built-in presets | — | done |
| W1-02 | New-project preset metadata and preview | W1-01 | done |
| W1-03 | Recent-projects index in local storage | — | done |
| W1-04 | Project rename validation and duplicate warning | — | done |
| W1-05 | Dirty-project unload guard | W1-04 | done |
| W1-06 | Autosave last-good backup slot | — | done |
| W1-07 | Autosave failure retry action | W1-06, W1-08 | done |
| W1-08 | Bounded diagnostics log | — | done |
| W1-09 | Diagnostics report download | W1-08 | done |
| W1-10 | Boot fatal screen with diagnostics copy | W1-08 | done |
| W1-11 | Undo history labels in the UI | — | done |
| W1-12 | History size preference | — | done |
| W1-13 | Snapshot diff summary | W1-11 | done |
| W1-14 | Shared toast queue dedupe | — | done |
| W1-15 | Shared modal focus trap | — | done |
| W1-16 | Keyboard shortcut registry | — | done |
| W1-17 | Shortcut conflict detection | W1-16 | done |
| W1-18 | Mobile safe-area layout pass | — | done |
| W1-19 | Mobile bottom-sheet navigation | W1-18 | done |
| W1-20 | Responsive rail breakpoint audit | W1-18 | done |
| W1-21 | WebGL context-loss recovery | — | done |
| W1-22 | Renderer capability report | — | done |
| W1-23 | Import file-size guard | — | done |
| W1-24 | Import extension and MIME check | W1-23 | done |
| W1-25 | Drag-drop import queue | W1-24 | done |
| W1-26 | Export filename sanitizer | — | done |
| W1-27 | Download failure handling | W1-26 | done |
| W1-28 | Asset tag filter | — | done |
| W1-29 | Asset sort controls | — | done |
| W1-30 | Asset catalog pagination | — | done |
| W1-31 | Catalog empty and error states | — | done |
| W1-32 | Library storage quota report | — | done |
| W1-33 | Library pack import validation flow | W4-03 | done |
| W1-34 | Library bulk-delete backup | W1-06 | done |
| W1-35 | Asset rename and tag edit | — | done |
| W1-36 | Asset duplicate action | W1-35 | done |
| W1-37 | Asset usage references | — | done |
| W1-38 | Thumbnail fallback placeholder | — | done |
| W1-39 | Cross-project catalog search | W1-28 | done |
| W1-40 | Offline status indicator | — | done |
| W1-41 | Project export checksum | W4-01 | done |
| W1-42 | Autosave interval setting | — | done |
| W1-43 | Storage schema migration hook | W4-01 | done |
| W1-44 | Outliner keyboard navigation | W1-16 | done |
| W1-45 | Selection history | — | done |
| W1-46 | Viewport focus mode | — | done |
| W1-47 | Actionable error toasts | W1-14 | done |
| W1-48 | Diagnostics report panel | W1-08, W1-09 | done |
| W1-49 | Mobile diagnostics view | W1-48 | done |
| W1-50 | Core milestone audit and evidence | W1-01…W1-49 | done |

## Workstream 2 — 3D engine and materials (50)

| ID | Task | Depends | Status |
| --- | --- | --- | --- |
| W2-01 | Material preset audit and report | — | done |
| W2-02 | Material asset version validation | W4-01 | done |
| W2-03 | Texture slot validation | — | done |
| W2-04 | Texture size guard | W2-03 | done |
| W2-05 | Texture memory report | W2-04 | done |
| W2-06 | Shader graph version contract | W4-01 | done |
| W2-07 | Shader graph migration hook | W2-06 | done |
| W2-08 | Subgraph node type | W2-06 | done |
| W2-09 | Subgraph flatten/compile pass | W2-08 | done |
| W2-10 | Node search | — | done |
| W2-11 | Multi-select graph nodes | — | done |
| W2-12 | Graph copy/paste | W2-11 | done |
| W2-13 | Comment and group nodes | — | done |
| W2-14 | Texture node | W2-06 | done |
| W2-15 | Constant node | W2-06 | done |
| W2-16 | Time node | W2-06 | done |
| W2-17 | Normal node | W2-06 | done |
| W2-18 | Fresnel node | W2-06 | done |
| W2-19 | Preview lighting controls | — | done |
| W2-20 | Error line mapping in preview | — | done |
| W2-21 | Uniform caching | W2-09 | done |
| W2-22 | Texture atlas export | W2-03 | done |
| W2-23 | PBR anisotropy | — | done |
| W2-24 | PBR clearcoat | — | done |
| W2-25 | PBR transmission | — | done |
| W2-26 | Reflection probe foundation | — | done |
| W2-27 | PMREM refresh on environment change | W2-26 | done |
| W2-28 | HDRI import | W2-26 | done |
| W2-29 | HDRI export | W2-28 | done |
| W2-30 | Light-rig version validation | W4-01 | done |
| W2-31 | Directional shadow cascade settings | — | done |
| W2-32 | Spot-light cookie support | — | done |
| W2-33 | Real RectAreaLight support | — | done |
| W2-34 | Focal-length presets | — | done |
| W2-35 | Orthographic frame helper | — | done |
| W2-36 | Camera safe-frame overlay | W2-35 | done |
| W2-37 | Cinematic render profile | — | done |
| W2-38 | Battery-saver render profile | — | done |
| W2-39 | Adaptive pixel ratio | W2-38 | done |
| W2-40 | GPU timer diagnostics | — | done |
| W2-41 | Draw-call budget report | W2-40 | done |
| W2-42 | Texture compression hints | W2-05 | done |
| W2-43 | Validation extension report | — | done |
| W2-44 | GLB fallback report export | — | done |
| W2-45 | GLB texture embedding limits | W2-42 | done |
| W2-46 | Terrain material layers | — | done |
| W2-47 | Terrain LOD | W2-46 | done |
| W2-48 | Terrain normal-map generation | W2-46 | done |
| W2-49 | Terrain collision metadata | W5-35 | done |
| W2-50 | Scene complexity budget presets | W2-41 | done |

## Workstream 3 — Animation, VFX and cinematic tools (50)

| ID | Task | Depends | Status |
| --- | --- | --- | --- |
| W3-01 | Clip validation version contract | W4-01 | done |
| W3-02 | Clip migration hook | W3-01 | done |
| W3-03 | Animation track groups | — | done |
| W3-04 | Bone track mirroring | — | done |
| W3-05 | Pose library assets | — | done |
| W3-06 | Animation curve easing | — | done |
| W3-07 | Timeline snapping options | — | done |
| W3-08 | Multi-select timeline keys | — | done |
| W3-09 | Timeline copy/paste keys | W3-08 | done |
| W3-10 | Timeline loop region | — | done |
| W3-11 | Timeline markers | — | done |
| W3-12 | Audio cue markers | W3-11 | done |
| W3-13 | Clip blend layers | W3-03 | done |
| W3-14 | Additive animation layer | W3-13 | done |
| W3-15 | IK pole targets | — | done |
| W3-16 | Bone rename mapping | W3-02 | done |
| W3-17 | Rig retarget profiles | W3-16 | done |
| W3-18 | Mocap capability diagnostics | W1-08 | done |
| W3-19 | Mocap recording retry | W3-18 | done |
| W3-20 | Particle asset version contract | W4-01 | done |
| W3-21 | Particle system LOD | — | done |
| W3-22 | Particle collision | — | done |
| W3-23 | Particle sprite sheets | — | done |
| W3-24 | Particle preset library | — | done |
| W3-25 | VFX timeline track | — | done |
| W3-26 | VFX opacity keyframes | W3-25 | done |
| W3-27 | VFX emission keyframes | W3-25 | done |
| W3-28 | VFX playback sync | W3-25 | done |
| W3-29 | Shader animation timeline binding | W3-28 | done |
| W3-30 | Environment asset version contract | W4-01 | done |
| W3-31 | Environment transition blending | — | done |
| W3-32 | Lighting preset library | — | done |
| W3-33 | Three-point lighting preset | W3-32 | done |
| W3-34 | Neon lighting preset | W3-32 | done |
| W3-35 | Outdoor lighting preset | W3-32 | done |
| W3-36 | Lighting preset save/load | W3-32 | done |
| W3-37 | Camera animation track | — | done |
| W3-38 | Camera shake effect | W3-37 | done |
| W3-39 | Depth-of-field controls | — | done |
| W3-40 | Motion-blur toggle | — | done |
| W3-41 | Compositing render layers | — | done |
| W3-42 | Alpha-pass export | W3-41 | done |
| W3-43 | Colour-grading controls | — | done |
| W3-44 | LUT import | W3-43 | done |
| W3-45 | Storyboard shot versioning | — | done |
| W3-46 | Shot transition preview | — | done |
| W3-47 | Film timeline scrub | — | done |
| W3-48 | Film export manifest | W3-45 | done |
| W3-49 | WebM recording diagnostics | W1-08 | done |
| W3-50 | Cinematic sequence template | W3-37 | done |

## Workstream 4 — FreeBuff integration (50)

| ID | Task | Depends | Status |
| --- | --- | --- | --- |
| W4-01 | Shared contract constants | — | done |
| W4-02 | Project format/version enforcement | W4-01 | done |
| W4-03 | Asset pack format/version validation | W4-01 | done |
| W4-04 | Integration manifest and module registry | W4-01 | done |
| W4-05 | Host integration documentation | W4-04 | done |
| W4-06 | Project import adapter | W4-02 | done |
| W4-07 | Project export adapter | W4-02 | done |
| W4-08 | Asset-pack import adapter | W4-03 | done |
| W4-09 | Asset-pack export adapter | W4-03 | done |
| W4-10 | GLB service adapter | W4-04 | done |
| W4-11 | Shader service adapter | W4-04 | done |
| W4-12 | Material service adapter | W4-04 | done |
| W4-13 | Lighting service adapter | W4-04 | done |
| W4-14 | VFX service adapter | W4-04 | done |
| W4-15 | Character service adapter | W4-04 | done |
| W4-16 | Animation service adapter | W4-04 | done |
| W4-17 | Film service adapter | W4-04 | done |
| W4-18 | Game-export service adapter | W4-04 | done |
| W4-19 | Asset-library adapter | W4-04 | done |
| W4-20 | Project migration registry | W4-02 | done |
| W4-21 | Asset migration registry | W4-03 | done |
| W4-22 | Auth-ready user-scoping contract | W4-06 | done |
| W4-23 | Storage abstraction | W4-19 | done |
| W4-24 | Remote asset URL allowlist | W4-08 | done |
| W4-25 | Bridge manifest handshake | W4-04 | done |
| W4-26 | Bridge postMessage schema | W4-25 | done |
| W4-27 | Bridge event versioning | W4-26 | done |
| W4-28 | Bridge error reporting | W4-26 | done |
| W4-29 | Integration health check | W4-25 | done |
| W4-30 | Integration diagnostics report | W4-29, W1-08 | done |
| W4-31 | Integration settings panel | W4-25 | done |
| W4-32 | Secrets-boundary audit | W4-31 | done |
| W4-33 | Integration feature flags | W4-31 | done |
| W4-34 | Offline asset-sync queue | W4-23 | done |
| W4-35 | Conflict-resolution metadata | W4-34 | done |
| W4-36 | Asset provenance metadata | W4-08 | done |
| W4-37 | Project provenance metadata | W4-07 | done |
| W4-38 | Export checksum manifest | W4-07 | done |
| W4-39 | Import integrity checks | W4-38 | done |
| W4-40 | API rate-limit handling | W4-23 | done |
| W4-41 | API retry and backoff | W4-40 | done |
| W4-42 | API error taxonomy | W4-28 | done |
| W4-43 | Log redaction pass | W4-32 | done |
| W4-44 | Telemetry opt-in | W4-31 | done |
| W4-45 | FreeBuff host detection | W4-25 | done |
| W4-46 | FreeBuff capability handshake | W4-45 | done |
| W4-47 | FreeBuff asset-picker contract | W4-46 | done |
| W4-48 | FreeBuff save/open contract | W4-46 | done |
| W4-49 | Contract coverage for every service | W4-04 | done |
| W4-50 | Release integration verification | W4-06…W4-49 | done |

## Workstream 5 — Game, environment and export (50)

| ID | Task | Depends | Status |
| --- | --- | --- | --- |
| W5-01 | Verified game checkpoint | — | done |
| W5-02 | Checkpoint restore procedure | W5-01 | done |
| W5-03 | Terrain-aware collision audit | — | done |
| W5-04 | Grounded ledge fall fix | W5-03 | done |
| W5-05 | Falling-past-roof regression | W5-04 | done |
| W5-06 | Browser deck-edge fall validation | W5-04 | done |
| W5-07 | Camera occlusion under overhead geometry | W5-03 | done |
| W5-08 | Spawn marker system | — | done |
| W5-09 | Multiple spawn points | W5-08 | done |
| W5-10 | Checkpoint save/load in the scene | W5-08 | done |
| W5-11 | Respawn on true void | W5-03 | done |
| W5-12 | Collectible radius configuration | — | done |
| W5-13 | 3D collectible pickup check | W5-12 | done |
| W5-14 | Collectible respawn | W5-12 | done |
| W5-15 | Collectible types | W5-12 | done |
| W5-16 | Interaction prompts | W5-12 | done |
| W5-17 | Controller capsule configuration | — | done |
| W5-18 | Avatar character binding | W5-17 | done |
| W5-19 | Game HUD diagnostics toggle | W1-08 | done |
| W5-20 | Pause and resume | — | done |
| W5-21 | Game settings menu | W5-20 | done |
| W5-22 | Touch-control refinement | — | done |
| W5-23 | Gamepad support | W5-22 | done |
| W5-24 | Mobile performance profile | W2-38 | done |
| W5-25 | Game asset-budget report | W2-41 | done |
| W5-26 | Game texture-limit enforcement | W2-45 | done |
| W5-27 | Export validation gate | — | done |
| W5-28 | Export warnings UI | W5-27 | done |
| W5-29 | Export metadata manifest | W4-38 | done |
| W5-30 | Standalone HTML offline mode | — | done |
| W5-31 | CDN fallback and version pinning | W5-30 | done |
| W5-32 | Game loading screen | — | done |
| W5-33 | Game error screen | W5-32 | done |
| W5-34 | Environment export manifest | W5-29 | done |
| W5-35 | Terrain collision tags | W5-03 | done |
| W5-36 | Slope limits | W5-35 | done |
| W5-37 | Capsule collision | W5-35 | done |
| W5-38 | Step-down smoothing | W5-04 | done |
| W5-39 | Jump buffering | W5-04 | done |
| W5-40 | Coyote time | W5-04 | done |
| W5-41 | Moving platforms | W5-37 | done |
| W5-42 | Water-plane collision metadata | W5-35 | done |
| W5-43 | Game lighting preset | W3-32 | done |
| W5-44 | Game audio hooks | — | done |
| W5-45 | Score persistence | W5-10 | done |
| W5-46 | Completion screen | — | done |
| W5-47 | Analytics opt-in | W4-44 | done |
| W5-48 | Release candidate build | W5-07…W5-47 | done |
| W5-49 | Desktop and mobile game validation | W5-48 | done |
| W5-50 | Final game integration and release report | W5-48, W4-50 | done |

## Wave order

1. **Wave 0 (delivered):** contracts, manifest, diagnostics, collision/checkpoint.
2. **Wave 1 (delivered):** service adapters W4-06…W4-19, transport coverage
   W4-49, library pack import W1-33, diagnostics panel W1-48/W1-09, camera
   occlusion W5-07 and avatar binding W5-17/W5-18.
3. **Wave 2 — studio breadth:** W1-01…W1-31 and the W2/W3 foundations that do
   not depend on adapters. Delivered so far: W2-02…W2-29 material, texture,
   atlas, physical-shading, reflection-probe, PMREM and HDRI work,
   W2-08/W2-09 subgraph nodes and flattening, and
   W3-01/W3-02/W3-03/W3-07/W3-08/W3-09/W3-20/W3-30 clip, particle, environment,
   track-group, snapping and timeline key editing work.
4. **Wave 3 — game systems:** W5-07…W5-47, preserving the checkpoint.
5. **Release candidate:** W4-50, W5-48…W5-50, full regression, production build,
   desktop/mobile browser validation and release report.

No task is marked complete without a test, build or browser result recorded in
`docs/LEDGER.md`.
