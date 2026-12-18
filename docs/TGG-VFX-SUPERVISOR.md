# TGG VFX Supervisor — Production Department Foundation

**Status:** Foundation / architecture proposal  
**Owner:** TGG  
**Scope:** TGG World, TGG Graphics Studio, TGG Creative Universe and TGG cinematic production  
**Product boundary:** Unreal TGG World remains its own game project. The browser/Three.js Graphics Studio is a separate preview, authoring and validation surface. Shared asset contracts may cross the boundary; renderers, runtime assumptions and release artifacts do not.

## Mission
TGG VFX Supervisor is the in-house visual-effects department and production-control system. It coordinates the visual pipeline from brief to approved, optimized, versioned asset and verifies how that asset appears in its target runtime. It is not merely a prompt box or a collection of filters.

## Department roles
- **VFX Supervisor / Visual Director:** shot intent, visual targets, approvals, continuity and final quality gates.
- **Environment & World Art:** districts, buildings, roads, terrain, props, set dressing, foliage and world composition.
- **Lighting & Look Development:** day/night, practical lights, exposure, color pipeline, atmosphere, reflections and shadow strategy.
- **Materials & Surfacing:** PBR base color, normal, roughness, metallic, ambient occlusion, decals, trim sheets and material instances.
- **Character & Creature FX:** hair, cloth, skin look-dev, accessories, facial and body effects; character identity and rig integrity remain protected.
- **Vehicle & Hard-Surface FX:** paint, glass, chrome, tires, lights, damage, dirt, wetness and customization variants.
- **Simulation & Dynamics:** particles, smoke, fire, sparks, dust, rain, water, debris, cloth and destruction where supported.
- **Compositing & Cinematics:** camera language, shot assembly, depth, motion blur, color grade, transitions and finishing.
- **Animation / Mocap Integration:** imports and validates animation, retargeting, timing and effect synchronization without silently changing canonical character rigs.
- **Technical Art & Pipeline:** asset conversion, GLB/glTF and Unreal import profiles, LODs, texture packing, shader variants, naming, dependency tracking and build automation.
- **Performance & Device QA:** GPU/CPU budgets, memory, draw calls, texture residency, shader cost, frame pacing and device-specific visual acceptance.
- **Capture & Review:** reproducible screenshots/video, comparison baselines, annotations, approvals and regression evidence.

## Core product workspaces
1. **Supervisor Dashboard** — production queue, active shots/assets, owners, blockers, review state and release readiness.
2. **Shot & Scene Lab** — shot lists, camera/framing, lighting notes, reference boards, scene versions and shot continuity.
3. **World Look-Dev Lab** — district-wide time-of-day, weather, atmosphere, material and lighting presets.
4. **Material Forge** — PBR material authoring, texture channels, decals, material instances and platform variants.
5. **FX Graph** — reusable effect recipes for particles, Niagara (Unreal), GPU/CPU fallbacks, triggers and parameter controls.
6. **Asset Forge** — GLB/glTF and Unreal asset intake, validation, previews, LOD/texture budgets, metadata and version history.
7. **Character / Vehicle Look Lab** — identity-safe character looks, wardrobe, hair, vehicle paint, glass, lighting and damage variants.
8. **Cinematic & Compositing Bay** — sequence assembly, camera tracks, transitions, grade, overlays and final export.
9. **Performance Command** — PC and Android profiles, frame-time captures, GPU budgets and quality-tier recommendations.
10. **Review & Delivery** — visual diff, supervisor sign-off, build provenance, export manifests and deployment handoff.

## Production lifecycle
Brief → Reference & Art Direction → Blockout → Asset / FX Build → Look Development → Integration → Device / Runtime Validation → Supervisor Review → Approved Version → Delivery.

Every stage produces a versioned artifact and evidence. A prompt or generated image is a concept reference until an actual runtime asset has been imported and tested.

## Asset contract
Every production asset should carry:
- stable asset ID, display name, department, owner and version;
- target project(s): Unreal, browser/Three.js, or shared interchange;
- source files and dependencies with checksums where available;
- units, scale, coordinate convention, pivot and orientation;
- material/texture channel map and color-space declarations;
- geometry, LOD, draw-call, material-slot and texture-size measurements;
- rig/skeleton/animation compatibility when applicable;
- license/provenance and whether it is generated, authored, scanned or externally sourced;
- platform variants and quality tier;
- validation results, reviewer, approval state and evidence links.

No asset is considered production-ready solely because it exists in a manifest.

## Render and platform strategy
- **Unreal:** native Unreal materials, Niagara, Sequencer, Movie Render Queue and platform scalability settings. Keep Unreal project assets and build pipeline authoritative for Unreal runtime.
- **Browser/Three.js:** WebGL-compatible PBR, supported texture formats, browser-safe effects and explicit GPU budgets. Do not pretend Niagara or Unreal shaders execute in Three.js.
- **Interchange:** GLB/glTF, texture maps, animation and metadata are exchange formats, not a shared runtime.
- **PC tier:** highest approved quality, scalable shadows/reflections, richer effects and higher texture/geometry budgets.
- **Android tier:** adaptive resolution, conservative shadows, baked/probe lighting where suitable, reduced particle counts, compressed textures, LODs and thermal/frame-pacing safeguards.
- **Quality profiles:** low, medium, high and ultra must map to actual runtime settings, not merely change a label in a UI.

## Required quality gates
1. **Visual intent:** reference, target platform, shot/scene and acceptance notes exist.
2. **Asset integrity:** file parses; dependencies resolve; scale, orientation and material channels are valid.
3. **Look-dev:** lighting/material result reviewed in the target renderer.
4. **Continuity:** character, vehicle, location, weather, time and story state remain consistent.
5. **Performance:** measured against the target tier; no budget bypasses to make a pass.
6. **Runtime proof:** asset/effect is visible in the actual target scene, not only in a standalone preview.
7. **Regression:** screenshots/video compared against approved baseline; unrelated gameplay/save systems remain intact.
8. **Supervisor approval:** named reviewer and evidence attached.
9. **Delivery provenance:** exact source commit, build ID, artifact and deployed preview are recorded.

## Initial implementation phases
### Phase 1 — Foundation
- Establish department taxonomy, asset contract, pipeline manifest and review states.
- Add a read-only inventory of existing Graphics Studio capabilities and gaps.
- Define separate Unreal and browser adapters.

### Phase 2 — Supervisor workspace
- Build dashboard, asset/shot queues, visual review and evidence capture.
- Connect to the existing browser Graphics Studio renderer without creating a duplicate scene.
- Provide Unreal-side integration points as a separate adapter; do not claim a working Unreal plugin until it is built and tested in the Unreal project.

### Phase 3 — Production tools
- Material Forge, Asset Forge, FX Graph, lighting/look-dev and cinematic review.
- Support both authored and AI-assisted asset creation; AI outputs enter the same validation gates.
- Maintain local-first workflows where possible; no mandatory external API key for core authoring.

### Phase 4 — Runtime integration
- Import and validate real assets in both target projects.
- Add measured PC/Android quality profiles and capture tests.
- Require actual in-world before/after evidence.

### Phase 5 — Production release
- Versioned tool release, documentation, sample production, regression suite and device certification.

## Non-goals / safeguards
- This foundation does not claim a finished VFX application, Unreal plugin, renderer, Niagara graph editor, compositor or deployed visual upgrade.
- Never overwrite the frozen production checkpoint or merge divergent branches wholesale.
- Never silently replace canonical character faces, rigs, mission scenes, saves or story assets.
- Never substitute concept art or generated previews for runtime integration.
- Do not add runtime Gemini or require GEMINI_API_KEY. External generation providers remain optional adapters.
- All visual changes must preserve gameplay and be measured on real target devices.

## First production sample
Use one controlled vertical slice: a Midtown street at golden hour transitioning to night, with a player vehicle driving through it. Deliver the same art direction as:
- Unreal target scene and native material/lighting/effect setup;
- browser/Three.js scene using compatible materials and browser-safe effects;
- PC and Android quality profiles;
- matching camera shots and before/after capture set;
- measured frame-time, draw-call, triangle and texture budgets.

This sample proves the department can create, integrate, compare and approve real in-game visuals before scaling across the city.
