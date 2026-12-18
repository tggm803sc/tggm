# TGG CGI & Animation Studio

**Product line:** TGG Creative Universe  
**Positioning:** Create the shot. Build the world. Bring it to life.  
**Status:** Product and engineering specification. This document does not claim the full pipeline is implemented.

## 1. Mission

Build a TGG-owned CGI, animation, and visual-effects production environment that connects the TGG 3D World Builder, TGG Avatar Studio, TGG Graphics Studio, and TGG World. It should support real-time game cinematics and offline production workflows, from a single character performance to a complete animated sequence.

This is an original TGG product. Do not copy another company's branding, interface, proprietary assets, model weights, or marketing language.

## 2. Product architecture

TGG CGI & Animation Studio is a department within TGG Creative Universe, not a separate duplicated application.

- **TGG 3D World Builder:** meshes, props, environments, UVs, materials, GLB/glTF asset handoff.
- **TGG Avatar Studio:** character identity, appearance, face controls, wardrobe, saved looks.
- **TGG CGI & Animation Studio:** scene assembly, rigging, animation, cameras, lighting, VFX, compositing, rendering, and editorial.
- **TGG Graphics Studio:** real-time Three.js preview, materials, optimization, LODs, and performance profiles.
- **TGG World:** approved game-ready assets and cinematic sequences through explicit import/handoff. Keep Unreal TGG World separate from browser/Three.js tools; connect by documented interchange, not runtime duplication.

## 3. Departments

### A. TGG Scene & Set Builder
- Build scenes from imported assets, modular sets, primitives, and reusable environment kits.
- Place characters, props, lights, cameras, and effects.
- Support scene hierarchy, collections, snapping, transforms, grouping, and reusable prefabs.
- Provide set dressing, stage/blocking, and location templates.
- Save scene versions and allow safe revert.

### B. TGG Character & Creature Lab
- Import TGG Avatar Studio identities and compatible GLB/glTF characters.
- Support humanoid and creature skeleton inspection, bone mapping, skinning validation, and rig presets.
- Preserve source meshes and provide non-destructive rig versions.
- Support facial morph targets and expression controls when present.
- Manual rigging and pose adjustment are the baseline. Automatic rigging is an optional model-backed capability, not a fake one-click promise.

### C. TGG Animation Workshop
- Timeline with tracks for transforms, bones, morph targets, cameras, lights, audio, and effects.
- Keyframe creation, interpolation, easing, looping, markers, clip trimming, and playback range.
- Pose library, animation clips, retargeting for verified compatible skeletons, and reusable motion assets.
- Sequencer for multi-shot scenes and character blocking.
- Manual facial animation and viseme tracks for dialogue.
- Undo/redo, autosave, deterministic playback, and versioned clips.

### D. TGG Motion Capture
- Import supported motion files and retarget through explicit skeleton mapping.
- Support video reference footage, frame stepping, and manual keyframe/pose extraction.
- Optional local video-motion model adapter only when a real model is installed, licensed, hardware-compatible, and tested.
- Never claim markerless AI mocap from ordinary video unless that pipeline is genuinely available.
- No mandatory cloud upload, API key, paid credits, or external account.

### E. TGG Cinematography
- Multi-camera scene, shot list, camera rails, orbit, dolly, crane, handheld-style procedural motion, and cut editing.
- Focal length, aperture/depth-of-field controls where supported, exposure, framing guides, safe areas, and aspect-ratio presets.
- Shot continuity tools: camera bookmarks, matching eyelines, screen direction, and reusable camera rigs.
- Export a shot list and storyboard/contact sheet.

### F. TGG Lighting & Rendering
- Real-time preview lighting and environment maps.
- Key/fill/rim setups, area/point/spot/directional lights, shadows, fog, volumetrics where supported, and light linking where available.
- Render quality profiles for Android/mobile preview, desktop real-time, and offline/high-quality rendering.
- Render queue with progress, cancellation, resumable jobs where supported, and per-shot output settings.
- Do not promise offline path tracing or photoreal output unless a real renderer and target hardware support it.

### G. TGG VFX & Simulation
- Particle systems for sparks, smoke-like stylized effects, dust, rain, snow, embers, magic, muzzle flashes, and environmental ambience.
- Procedural motion graphics, titles, transitions, trails, and impact effects.
- Physics/simulation adapters for cloth, rigid bodies, hair, fluids, and destruction only where the engine actually supports them.
- Provide deterministic low-cost fallbacks for mobile.
- Expose simulation controls and baked caches; never silently simulate unsupported physics.

### H. TGG Compositing & Finishing
- Layered image/video sequence, alpha compositing, blend modes, masks, color correction, grading, and basic keying where supported.
- Audio tracks, dialogue, ambience, music, and timing markers.
- Titles, credits, subtitles/captions, transitions, and aspect-ratio reframing.
- Preview and export deliverables with codec/container support clearly listed according to actual browser/device capability.

### I. TGG Asset & Project Library
- Central catalog for scenes, characters, rigs, animation clips, cameras, materials, VFX presets, audio, renders, and project files.
- Search, tag, favorite, duplicate, version, and provenance/license metadata.
- Reuse assets across departments without duplicating source files unnecessarily.
- Explicit import/export and replacement actions. Never overwrite existing game saves or canonical assets silently.

## 4. Local-first and no-key rules

- Default mode must work without a cloud AI provider, API key, subscription, or paid credit.
- Core scene assembly, manual animation, keyframing, camera work, lighting controls, procedural effects, and supported exports must not depend on generative AI.
- AI functions are optional adapters with provider default set to none.
- Local model installation is user-initiated, size-labeled, removable, and gated by license, storage, memory, GPU/accelerator, and estimated runtime checks.
- No Gemini runtime, no GEMINI_API_KEY, no TinyFish dependency, no hidden cloud fallback.
- User media and source footage stay local by default. Do not upload a face, voice, video, or project to a third party without explicit user action.
- Clearly distinguish manual, procedural, imported, and AI-generated content in the UI and asset provenance.

## 5. Shared project and asset formats

Use a versioned TGG project manifest that references:
- scene graph and stable node IDs;
- assets and source provenance/licenses;
- coordinate system, units, transforms, and bounds;
- materials and texture references;
- skeletons, skin weights, morph targets, and animation clips;
- cameras, shot list, lights, effects, and simulation caches;
- audio, timeline, markers, render settings, and output metadata;
- LOD and performance budgets for mobile/desktop/game use.

Use GLB/glTF as the primary interchange for static and animated 3D assets where the feature is supported. Keep animation clips, scene manifests, audio, and render outputs in documented companion formats as needed. Add FBX, OBJ, VRM, USD/USDZ, Alembic, and video formats only through tested adapters with explicit capability labels. Do not claim interchange support just because a file extension is recognized.

## 6. Mobile, desktop, and game performance

- Android-first responsive interface with touch-friendly timeline scrubbing, viewport navigation, and large controls.
- Desktop mode provides full timeline, hierarchy, inspector, and multi-panel workspace.
- Proxy meshes, LODs, texture limits, progressive loading, and preview quality controls.
- Keep heavy simulation and high-resolution rendering optional; show estimated memory and storage requirements before running.
- Never freeze the editor during long jobs; use cancellable/background work where supported.
- Provide low, balanced, and high preview profiles only when the renderer can honor them.

## 7. Delivery pipeline

1. Create or import assets in TGG 3D World Builder.
2. Create or select character identities in TGG Avatar Studio.
3. Assemble scene and set in TGG CGI & Animation Studio.
4. Rig, pose, animate, and optionally retarget motion.
5. Set cameras, lighting, and VFX.
6. Composite, add audio, titles, and grade.
7. Render preview and final output.
8. Validate and package assets for TGG Graphics Studio or explicit TGG World import.
9. Preserve project, asset provenance, and version history.

## 8. Implementation workstreams — coordinated batch

**A. Audit and shared contracts:** inspect existing avatar modules, the partial studio modules, Three.js runtime, GLB utilities, save APIs, asset storage, and existing graphics handoffs. Do not assume local-only files exist remotely.

**B. Unified studio shell:** add CGI & Animation as a department inside TGG Creative Universe, reusing the current studio shell where present. Avoid duplicating app entry points or menu systems.

**C. Scene graph and stage:** implement scene/project manifest, hierarchy, transforms, viewport controls, reusable scene save/load, and import of verified GLB assets.

**D. Timeline and animation:** implement timeline tracks, keyframes, easing, playback, clip save/load, and manual face/viseme tracks. Reuse the existing motion timeline if it is present and tested.

**E. Cameras and lighting:** implement camera rigs, shot list, bookmarks, light types, and quality controls with responsive UI.

**F. VFX and compositing baseline:** implement deterministic procedural particle presets, layer composition, audio/titles timeline, and supported preview/export. Defer unsupported simulation features behind capability gates.

**G. Integration and certification:** connect avatar and asset libraries, implement explicit Graphics Studio/TGG World handoff, protect legacy saves, and add round-trip, performance, browser, and mobile viewport tests.

## 9. Acceptance gates

- [ ] CGI & Animation appears inside the existing TGG Creative Universe / Avatar Studio platform without a duplicate app.
- [ ] Create, save, reload, duplicate, and version a scene without network access.
- [ ] Import a supported GLB and preserve expected hierarchy, materials, transforms, and animation data.
- [ ] Create a camera, light, scene object, and timeline track; keyframe and replay a short sequence.
- [ ] Save and reload a timeline with stable timing and values.
- [ ] Reuse a TGG avatar without changing its canonical identity or game progression.
- [ ] Export a supported animated GLB and reopen it in the TGG validation path.
- [ ] Procedural VFX and compositing features are accurately labeled and reproducible.
- [ ] Android narrow viewport and desktop browser workflows pass.
- [ ] Tests, production build, bundle verification, and relevant browser suites pass on the exact pushed commit.
- [ ] CI status is checked on the exact branch tip; no CI link is invented.
- [ ] No merge or deployment without separate approval.

## 10. Explicitly deferred until proven

Automatic video mocap, generative text-to-video, voice cloning, neural rendering, full fluid/cloth/destruction simulation, photoreal path tracing, and broad proprietary-format interchange are not baseline promises. They require real model/engine integrations, license review, hardware benchmarks, and end-to-end evidence.

## 11. Required report

Report exact branch and commit SHA, changed files, tests and counts, build/bundle status, CI run URL and exact commit, browser/viewport evidence, and known gaps. Classify every feature as **implemented**, **tested**, **prototype**, **optional local-model dependent**, or **not implemented**. Never call a design document or mock UI a working CGI pipeline.
