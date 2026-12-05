# TGG 3D World Builder

Status: product and engineering specification; implementation is not certified by this document.

## Product

**TGG 3D World Builder — See it. Build it. Bring it to life.**

A TGG-owned, mobile-first and web-capable 3D creation workspace. It belongs inside the unified TGG Avatar Studio Platform and shares its asset pipeline with TGG Graphics Studio and TGG World. It is not a separate V2Fun clone and must not copy V2Fun branding, page text, proprietary models, UI, or assets.

### Product promise

- A useful creation pipeline with no required subscription, API key, paid credits, or external AI account.
- Local-first handling of photos and project files. Never upload a user's photo to a third party by default.
- Core manual and procedural tools remain usable when offline and when no AI model is installed.
- AI-powered features are optional, explicitly labeled, and enabled only when a compatible local model is installed and the device passes a capability check.
- Never label a procedural result as AI-generated or promise cloud-model quality from a no-key offline workflow.

## Where it lives

Add **3D World Builder** as a department inside the unified TGG Creative Universe / Avatar Studio Platform, not as a new standalone app. Connect it to:

1. **TGG Avatar Studio** — reusable human/character identities, face controls, hair, outfits, rigs, and saved looks.
2. **TGG Graphics Studio** — materials, lighting, environment previews, optimization, and asset inspection.
3. **TGG CGI & Animation Studio** — scene assembly, rigging, animation, cinematography, VFX, compositing, rendering, and final delivery. See [TGG CGI & Animation Studio](TGG-CGI-ANIMATION-STUDIO.md).
4. **TGG World** — approved character and prop imports, with explicit user action before a game asset is replaced.
5. **TGG Creative Universe** — shared library, project handoff, animation, VFX, and production workflow.

Keep the Unreal TGG World project separate from the browser/Three.js TGG Graphics Studio. Use documented export/import handoffs rather than merging their runtimes.

## Experiences

### 1. TGG Capture — mobile

- Capture a photo with the device camera or import an image from the device.
- Provide framing guides for full body, face, object, and environment capture.
- Support multiple reference views and allow users to add front, side, rear, and detail photos.
- Show capture quality guidance: lighting, focus, occlusion, scale reference, and background.
- Preview the source locally and let the user discard it.
- Do not require account sign-in or network access for local capture and project saving.

### 2. TGG 3D Workshop — web and mobile

- Create a scene from a photo reference, multiple views, a text brief, a primitive, or an existing GLB/glTF asset.
- Provide orbit, pan, zoom, 360-degree inspection, grid, turntable, camera presets, and before/after comparison.
- Include a non-AI procedural baseline: primitives, editable proportions, mesh assembly, transforms, material assignment, and object cleanup.
- Provide a guided workflow: Import → Inspect → Build/Generate → Refine → Materialize → Rig → Preview → Optimize → Export.
- Keep heavy controls usable on desktop while providing touch-first mobile controls and responsive layouts.

### 3. TGG Material Lab

- PBR material slots for base color, normal, roughness, metallic, ambient occlusion, and emissive maps where supported.
- Material presets, color controls, texture assignment, UV preview, and texture-resolution options.
- Manual image-based material creation and procedural material presets must work without AI.
- Optional local AI texture generation/upscaling may be added only behind a real model adapter and capability check.

### 4. TGG Auto-Rig & Motion Lab

- Rigging workflow for supported humanoid meshes, with a clear preview and validation step before applying a rig.
- Preserve source mesh and provide reversible rigging operations.
- Support manual bone placement/adjustment, pose library, keyframes, and animation preview as the offline baseline.
- Add motion-library retargeting only where skeleton compatibility is verified.
- Video motion capture is an optional advanced module. Do not claim AI mocap until an actual local model pipeline is installed, tested, and measured.
- Support manual viseme/lip-sync tracks and user-supplied audio as the baseline talking-character workflow. Do not claim voice cloning or automatic phoneme extraction unless implemented and tested.

### 5. TGG Asset Library

- Search, tag, duplicate, version, favorite, and organize user-owned assets and projects.
- Store source images, generated/intermediate files, meshes, materials, rigs, animation clips, previews, and export metadata together.
- Include provenance: source, creator, license, model/tool used, creation date, and any restrictions.
- Never silently overwrite an existing TGG World avatar, save, mission state, or asset. Use versioned copies and explicit replace/restore actions.

## AI and no-key architecture

Define provider-neutral interfaces such as `ImageGenerator`, `MultiViewEstimator`, `MeshReconstructor`, `TextureGenerator`, `AutoRigger`, and `VideoMotionCapture`.

- Default provider is **none**. All core screens and manual workflows must operate without a provider.
- A local model adapter may be enabled only after checking model presence, license, hardware capability, storage, and expected runtime.
- Model downloads are optional, user-initiated, size-labeled, and removable. Do not download large models silently.
- No Gemini runtime, no GEMINI_API_KEY, no TinyFish dependency, no hidden cloud fallback, no telemetry upload of source photos.
- If no compatible model is available, show the exact unavailable capability and offer the manual/procedural workflow instead.
- Keep model licenses and third-party notices with the model package. Do not redistribute weights unless the license permits it.

## Shared asset contract

Create or extend one versioned TGG asset schema rather than inventing separate formats for each department. It should describe:

- stable asset ID and schema version;
- asset kind: avatar, humanoid, prop, environment, material, rig, animation, image, or scene;
- source references and provenance/license;
- mesh and node hierarchy;
- transforms, units, coordinate conventions, and scale;
- PBR material and texture references;
- skeleton, skin weights, morph targets, and animation clips when present;
- thumbnails, preview camera, bounds, LODs, and optimization metadata;
- export history and compatibility notes.

Use GLB/glTF as the first-class interchange and preview format. Treat FBX, OBJ, VRM, and 3MF as later format adapters, each with explicit capability and round-trip tests. 3MF is for supported printable mesh workflows, not a substitute for a rigged character format.

## Quality, performance, and privacy gates

- Never lose or rewrite legacy TGG avatar identities or user saves.
- Appearance-only changes must preserve career, cash, reputation, XP, missions, releases, and progression.
- Validate asset dimensions, triangle count, texture sizes, UVs, normals, skeleton integrity, and missing references before export.
- Reopen every exported GLB in the TGG preview/import path and compare hierarchy, materials, and transforms.
- Add desktop and narrow Android viewport checks; test touch interactions and low-memory behavior.
- Use progressive loading, LODs, texture compression where supported, and configurable quality presets.
- Provide local project deletion and source-photo deletion controls.
- Treat imported files as untrusted: validate paths, MIME/type, size, archive entries, and malformed mesh data. Never execute imported content.

## Workstreams to implement together

A. **Audit and contracts** — inspect the current avatar schema, identity library, Three.js loader/exporter, project storage, and existing TGG Graphics Studio handoff. Reuse existing systems and document gaps.

B. **Unified product shell** — add the 3D World Builder department to the existing Avatar Studio navigation, with Capture, Workshop, Material Lab, Rig & Motion, and Asset Library workspaces.

C. **Capture and procedural creation** — implement local image import/capture flow, multi-view reference board, primitive/procedural mesh creation, scene editing, and 360-degree preview.

D. **Asset and export pipeline** — implement shared asset manifest, validation, GLB/glTF import/export, thumbnails, versioned library entries, and round-trip tests.

E. **Materials and animation baseline** — implement manual PBR editing, pose/keyframe preview, basic rig inspection, and manual viseme tracks. Keep advanced AI adapters disabled unless truly available.

F. **Integration and certification** — connect the library to Avatar Studio and Graphics Studio; add explicit TGG World import handoff; preserve game saves; run tests, build, bundle verification, browser checks, and mobile viewport checks.

## Acceptance criteria

- [ ] The department appears inside the existing TGG Avatar Studio Platform; no duplicate standalone app is created.
- [ ] Capture/import and project save work without network access or API keys.
- [ ] Manual/procedural mesh creation and 360-degree preview work without an AI provider.
- [ ] Asset library supports create, save, reload, duplicate, version, and delete.
- [ ] GLB/glTF export succeeds and the exported file reopens with expected hierarchy, materials, transforms, and scale.
- [ ] Existing avatar identities remain loadable; appearance changes preserve all gameplay progression.
- [ ] PBR editing, basic rig inspection, pose/keyframe preview, and manual lip-sync are accurately represented in the UI.
- [ ] Unsupported AI features are clearly marked unavailable rather than simulated or misrepresented.
- [ ] No source photo is sent to an external service by default.
- [ ] Android narrow-screen and desktop browser checks pass; no critical touch/overflow issues.
- [ ] Tests, production build, bundle verification, and relevant browser suites pass.
- [ ] Report exact branch, commit SHA, changed files, test counts, CI run, screenshots, and remaining gaps.
- [ ] Do not merge or deploy as part of this workstream without separate approval.

## Required implementation report

Separate **implemented**, **tested**, **prototype**, **optional/local-model dependent**, and **not yet implemented**. Include exact evidence for every claimed pass. Do not report a generated 3D model, automatic rig, AI texture, or video mocap as working unless the feature has been exercised end to end with a real supported input and exported result.
