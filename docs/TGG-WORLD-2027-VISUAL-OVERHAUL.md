# TGG World — 2027 Visual Overhaul

**Status:** Production upgrade brief and implementation contract. This document does not claim that visual changes have shipped.
**Target runtime:** Official browser/FreeBuff Living City on `tgg-world/living-city-cameras`.
**Separate products:** Unreal TGG World remains a separate project; TGG Graphics Studio remains the asset-authoring/QA tool, not a second game runtime.
**Priority:** Visual fidelity is now a top-level product blocker.

---

## 1. Diagnosis: why the world can still read as early-2000s

The current runtime already has several modern rendering foundations:
- Three.js WebGL renderer with ACES filmic tone mapping.
- HDR environment lighting and PMREM environment maps.
- PBR-capable standard materials, directional shadows and a bloom post pass.
- Day/dusk/night lighting, weather tinting and adaptive quality profiles.
- Static prop batching, chunking, authored character GLB loading and distance LOD.
- Renderer telemetry for FPS, frame time, draw calls, triangles, textures and geometry.

Those foundations are not the same as a modern art result. The visible gap is primarily **asset fidelity, surface detail, silhouettes, character quality and scene composition**:

1. The city is still built largely from procedural boxes and primitive trim. The building builder adds cornices, pilasters, balconies and fire escapes, but the overall silhouette and facade language can still feel blocky.
2. Many street props and vehicles are primitive-built. Their shapes, joins, wheel geometry, glass, interiors and contact with the ground need authored detail.
3. The player is still rendered by the procedural Studio 2026 character. The catalog explicitly records the TGG Humanoid Base as pending, with facial blendshape mapping, hair cards, skinned clothing and LOD meshes still outstanding.
4. Authored cast GLBs exist, but the catalog records gaps in facial animation, material maps, clip coverage and LOD completeness for some entries.
5. PBR, HDR and bloom cannot compensate for missing geometry, poor silhouettes, flat facade surfaces or placeholder character assets.
6. A renderer can report a good FPS while the art still looks dated. Visual acceptance must therefore include screenshot review, not only automated counters.

**Conclusion:** Do not spend the whole upgrade on stronger bloom, brighter lights or higher pixel ratio. Build a real art pipeline and replace the most visible placeholders with authored, licensed, optimized assets.

---

## 2. 2027 visual north star

TGG World should feel like a premium contemporary open-world entertainment-industry game, not a retro low-poly prototype and not a plastic mobile game.

### Visual targets

- **City:** believable architecture, varied rooflines, real storefront depth, glass with controlled reflections, detailed concrete/brick/metal, street wear, curbs, drains, road markings, signs, rooftop equipment and lived-in public spaces.
- **Lighting:** natural daylight, cinematic golden hour, physically believable night practicals, headlights that illuminate the street, soft contact shadows, controlled highlights and readable dark areas.
- **Characters:** convincing human proportions, detailed skin response, eyes, brows, hair silhouettes, layered clothing, facial expressions and natural body motion.
- **Vehicles:** authored production-quality body shells, correct wheel/tire proportions, glass, lamps, mirrors, interior/cockpit detail, paint response, tire contact and believable suspension movement.
- **Interiors:** coherent materials, practical light sources, furniture with real silhouettes, layered set dressing, signage, screens, cables and small environmental storytelling.
- **Camera:** stable driving visibility, smooth transitions, correct exposure, useful focal length, cinematic framing only when it does not interfere with play.
- **UI:** modern console/PC/mobile presentation, consistent typography, restrained motion, clear hierarchy and high-quality iconography.

### Style rules

- Aim for grounded realism with a distinct TGG visual identity.
- Avoid Roblox-like toy proportions, generic asset-store sameness, excessive neon, plastic skin, oversaturated bloom and fake mirror reflections.
- Keep the player's city recognizable: Meridian, Studio Row, The Crown, Studio 808, The Vault, Salt Flats and existing landmarks remain intact.
- Upgrade hero locations first; do not rebuild the entire city in one risky pass.

---

## 3. Asset-first upgrade plan

### Batch A — hero district art (first visible win)

Replace the most visible procedural building shells with optimized authored GLB assets while retaining the existing district layout and collision/nav data.

Priority order:
1. Studio 808 / Studio Row frontage.
2. THE CROWN and its forecourt.
3. The Vault / nightlife block.
4. TGG HQ / Harborline office frontage.
5. Salt Flats airport cargo terminal.
6. Meridian Talent Exchange and neighborhood retail.

Each hero building should include:
- A distinct silhouette and roof profile.
- Real window recesses, mullions, frames and interior depth.
- Material-separated concrete/brick/painted metal/glass.
- Signs mounted to physical structures, not floating text planes.
- Rooftop HVAC, vents, ducts, access doors, railings and utility detail.
- LOD0/LOD1/LOD2 meshes and collision simplified independently of render geometry.
- Baked or authored texture maps with consistent UV scale.
- Correct lightmap/AO strategy where supported by the runtime.
- Credits, license, source and measured triangle/material/texture cost.

### Batch B — player and main cast

Make the TGG Humanoid Base a real deliverable rather than a catalog placeholder:
- Production-ready base mesh and clean deformation topology.
- 68-joint rig and the intended 52 ARKit-compatible facial blendshapes.
- Map all 24 current face controls to actual morph targets or documented rig controls.
- Separate realistic hair systems/styles; no single helmet-like hair mass.
- Modular clothing with cloth-like roughness/normal response and clean skin/clothing intersections.
- LOD meshes with stable proportions and silhouette.
- Shared animation set: idle, walk, jog, turn, sit, talk, phone use, work, drive, celebrate, argue and performance.
- Facial animation and eye direction for dialogue scenes.
- Preserve existing appearance saves and wardrobe IDs through a compatibility adapter.

### Batch C — vehicles

Replace primitive vehicle shells with authored GLB vehicle assets:
- Player coupe first, then cargo van, then traffic fleet.
- Correct proportions, wheel arches, tire sidewalls, rim detail, glass thickness, headlamp housings, brake lamps, mirrors, door seams and interiors.
- Separate moving wheels, steering, suspension, doors and light emissive parts.
- PBR paint with clearcoat, glass with controlled transmission/roughness, rubber and metal materials.
- LODs and collision proxies separate from visual meshes.
- Keep current vehicle IDs, garage state, paint, wear, fuel, mission use and control code stable.

### Batch D — street, venue and interior dressing

Upgrade high-frequency visual props:
- Streetlights, traffic signals, bus shelters, benches, planters, hydrants, bins, bollards and utility cabinets.
- Road wear, lane paint, sidewalk joints, curb cuts, manholes, storm drains and puddles.
- Venue stages, speakers, lighting rigs, truss, backstage equipment, furniture and production consoles.
- Realistic wall/floor/ceiling material sets with normal and roughness variation.
- Small interactive environmental details where they support missions or life simulation.

### Batch E — lighting and post effects

After the asset base improves:
- Add a measured ambient-occlusion/contact-shadow pass for supported high-end profiles.
- Tune HDR exposure and environment intensity per time of day.
- Improve sun/sky direction, shadow softness and shadow coverage.
- Improve wet-road response and puddle reflections without turning the street into a mirror.
- Add restrained depth-of-field only for photo/cinematic modes, never as a permanent gameplay blur.
- Keep bloom selective and restrained; emissive sources should glow without washing out signs or faces.
- Evaluate anti-aliasing/upscaling per profile on actual PC and Android hardware.

Do not add expensive screen-space effects to every mobile profile by default. Each effect must have a quality tier, measured cost and graceful fallback.

---

## 4. Quality tiers and device targets

Retain the current adaptive quality system and profile compatibility. The visual overhaul must not force PC settings onto Android.

| Profile | Intended experience | Acceptance target |
|---|---|---|
| Mobile Performance | Older/lower-end phones | Stable 30 FPS target with reduced effects and readable silhouettes |
| Mobile Balanced | Typical Android phones | Stable 30 FPS target, full material response, useful shadows and good resolution |
| Mobile Visual | Capable Android phones | Higher resolution, richer shadows/props and selected post effects; adaptive fallback allowed |
| PC High | Main desktop experience | 60 FPS target with high-quality materials, shadows and full scene detail |
| PC Ultra/Cinematic | Powerful desktop | Highest authored assets, richer shadows/AO and photo-mode effects |

The proposed Mobile Visual profile is a new tier, not a claim that every phone can run it. The UI must show the active profile and any adaptive reduction honestly.

Measure on representative devices:
- 390 px Android portrait and landscape.
- Mid-range Android.
- Higher-end Android.
- Desktop integrated GPU.
- Desktop discrete GPU.

Record actual device/GPU/browser, resolution, frame-time percentiles, draw calls, triangles, texture count, memory and screenshot. Do not certify a device from desktop CI.

---

## 5. Visual acceptance gate

A graphics change is not complete because the build passes.

Capture fixed views at identical camera pose, time, weather and quality tier:
1. Studio Row approach.
2. Studio 808 entrance and interior.
3. THE CROWN exterior/forecourt.
4. The Vault exterior and interior.
5. Salt Flats cargo terminal.
6. Player close-up, front/three-quarter/profile.
7. Player coupe exterior and cockpit.
8. Night street with headlights, wet pavement and practical lights.
9. Daylight street with facade and shadow detail.
10. Android touch-camera driving view.

For every view, compare:
- Silhouette and scale.
- Surface/material response.
- Texture sharpness and UV scale.
- Lighting, exposure and shadow quality.
- Character/vehicle realism.
- Composition/readability.
- Frame-time and memory cost.

Acceptance requires:
- No broken missions, collisions, navigation, saves, venue entrances or camera modes.
- No missing textures or external runtime asset dependencies.
- No invalid asset licenses or missing credits.
- No visible LOD pop or asset disappearance in normal play.
- Performance remains within the measured profile budget.
- Before/after screenshots show a meaningful improvement, not merely changed color grading.

---

## 6. Technical implementation order

1. **Baseline capture:** use the existing renderer diagnostics and fixed QA camera poses to capture the current visual baseline on desktop and Android.
2. **Asset pipeline hardening:** GLB manifest, license metadata, texture checks, LOD checks, collision separation, loading/unloading and per-profile budgets.
3. **Hero location replacement:** one building at a time, beginning with Studio 808 / Studio Row, with procedural fallback preserved.
4. **Player character replacement:** integrate the authored TGG Humanoid Base while preserving appearance-save compatibility.
5. **Vehicle replacement:** coupe, then van, then traffic fleet.
6. **Street/interior dressing:** shared modular asset kits and deterministic placement.
7. **Lighting/post pass:** AO and refined exposure only after asset surfaces are ready.
8. **Visual QA and optimization:** fixed screenshot comparisons and real device performance checks.
9. **Deployment:** only after exact-head CI and visual acceptance pass.

### Architecture guardrails

- Keep one official Living City renderer and one world scene.
- TGG Graphics Studio authors, validates and previews assets; it does not become a second runtime.
- Keep Unreal TGG World separate.
- Preserve district layout data as the authority for navigation, collision and mission coordinates.
- Preserve mission/save/career/venue behavior while swapping render assets.
- Use GLB/glTF with embedded or locally bundled resources; no runtime API keys or remote model calls.
- Reuse instancing, batching and LOD. Do not solve visual quality by exploding draw calls.
- Retain procedural fallbacks so missing or rejected assets never break the world.

---

## 7. First implementation milestone: Studio Row visual slice

The first production slice should deliver a complete before/after visual upgrade in one compact area rather than scatter small cosmetic changes across the map.

**Deliverables**
- Studio 808 exterior with a more realistic authored facade and visible interior depth.
- Two adjacent building shells using the same modular facade kit with distinct materials and window patterns.
- Upgraded sidewalk/curb/road material treatment.
- Rooftop HVAC and street dressing.
- Day, dusk and night lighting passes.
- Player/cast scale check against doors, vehicles and sidewalk.
- Mobile and PC LODs.
- Fixed screenshots and performance report.

**Definition of done**
- The approach shot reads as a contemporary real city block at first glance.
- The Studio 808 entrance is recognizable from driving and walking cameras.
- The player and vehicles no longer look visually disconnected from the environment.
- Android remains playable at its intended frame-rate target.
- Existing mission triggers, nav graph and save state are unchanged.

---

## 8. Honest current state

Already present in the Living City source:
- ACES tone mapping, HDR environment maps, PBR materials, bloom, directional shadows and day/dusk/night lighting.
- Adaptive mobile/PC quality profiles and renderer telemetry.
- Procedural city dressing, deterministic variation, static batching and rooftop planning.
- Authored character GLB loading and distance LOD for cast.
- Studio 2026 player avatar controls and wardrobe system.

Still required for the 2027 target:
- Authored hero architecture and building facade asset kits.
- Production TGG Humanoid Base GLB, facial blendshape mapping, hair, clothing and complete LODs.
- Higher-fidelity authored player vehicles and traffic fleet.
- Consistent authored street/venue/interior asset library.
- Ambient-occlusion and refined lighting pass with measured quality tiers.
- Fixed-view before/after evidence and real PC/Android visual/performance certification.

**This document is a production contract and art direction. It does not claim the 2027 visual target has already been achieved.**
