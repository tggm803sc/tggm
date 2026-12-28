# TGG Creator + 3D Asset Studio 2027 — isolated review

The TGG suite is an original interface and workflow, not a clone of a proprietary product. No paid model services, account signups, third-party media downloads, external uploads, automatic social posting or production merges.

## What works now

Open Film Studio > 3D Asset Studio, or Video Creator. In World gameplay, the new Video capture panel records the actual canvas silently for up to 30 seconds. Capture is explicit, bounded, cancelled on visibility loss/session teardown and does not use the microphone, screen or career save. Download the clip and select it as TGG gameplay in Video Creator.

### 3D Asset Studio

- **Image relief:** a watertight textured slab with UVs and luminance-based height. Adjustable detail, depth, inverting relief and metre width. It is suitable for prototype signage, logos, embossing and surfaces, not photoreal hidden geometry.
- **Multi-view visual hull:** align transparent front/right/back cutouts; silhouette intersection builds an exterior voxel surface with projected vertex colors. Approximate hidden geometry, no neural inference, no UV texture baking and not automatically print/manifold certified.
- **Text prop:** local procedural templates (studio speaker, desk, microphone, bottle, building). No general arbitrary text-to-3D model.
- **Inspector:** local self-contained GLB import, orbit/touch zoom, material/clay/wireframe, triangle/UV counts, roughness/metallic edits. Browser GLB/OBJ/STL exports. OBJ/STL are geometry-only in browser.
- **Desktop finishing:** `blender -b --python-exit-code 1 --python scripts/asset-forge-blender.py -- input.glb new-out-dir --target-triangles 3000 --uv --rig-root`. Explicit input and new output. GLB, FBX, OBJ, STL, BLEND, native USD if installed, otherwise static USDA geometry/UV fallback. Smart unwrap when UVs are absent, decimation avoids existing skinned/morph meshes, optional rigid one-bone prop rig (not humanoid or vehicle auto-rig). No commercial API. All mesh sources, imports and export formats require review for license and intended use before production.
- For native asset review, Blender can open these exports; Unreal needs separate import, collision, LODs, mobile texture/cook, native material and game integration. USDZ, 3MF, true seamless PBR texture bake, neural remeshing, true automatic quadrangulation, photogrammetry, Gaussian splats, general text-to-3D/image-to-3D neural reconstruction, auto-rigged humans, full mocap, AR capture and world reconstruction remain distinct future modules. They are not represented as completed.

### Video Creator

- Split-screen gameplay and real-world source uploads; original templates Studio gold, Documentary, Neon short, Clean product. Local caption editing, vertical/landscape/square dimensions and mobile/HD resolution; 5–30s clips.
- Paste original text/script/article excerpt or import local TXT/MD or text-based PDF via bundled PDF.js worker. At most 15 MB PDF, 20 pages, 6000 chars and 12 editable sentence-derived scene cards, with an optional authorized animated image backdrop. Scanned PDFs need external local OCR. The document is not sent to a service.
- Optional explicitly selected local audio track, not automatic copyrighted music, no original soundtrack downloaded. Audio source video sound is muted; separate track is encoded if selected. Video download and supported OS file share, plus a manually reviewed JSON title/caption/hashtag publishing plan. No auto-post to social media.
- Video to prompt analyzes actual video dimensions, duration and five luminance samples, creates a technical prompt; semantic shot/subject/camera understanding and AI video generation are not connected. Local text planning is deterministic, not a generative model. Real AI video generation, semantic video-to-prompt, OCR, motion tracking, narration, montage editor, licensed template media and platform scheduling remain unimplemented. Direct social-media scraping/download is intentionally not implemented; import your own authorized files instead.
- Existing Studio 808 group recording remains consent-based and local/room-scoped. Not sample-synchronized or native gameplay.

## Photoreal Studio 808 graphics direction

The original TGG concept is the target, not a finished screenshot. This build introduces three distinct TGG live/standby screens, large branded wall display, dark walnut finish, black ribbed engineer seat, expanded architectural slats, glass trim, candle/notebook/plant props and warm practicals. Changes are local to Studio 808 and preserve actual collision/reachability, player interactions and existing missions. Mobile geometry and material resolution stay bounded. The screen's waveform stays flat until real samples arrive; no invented live session. Actual browser imagery remains stylized. The native static GLB contains original static kit, room shell, DAW planes and serialized light/collision coordinates; Blender lookdev uses offline area lights and is not a realtime screenshot. Photoreal human body/clothing/skin, animation, physically correct reflection/GI, camera polish and native runtime still require work.

## Evidence

- 34 targeted Node tests cover original studio, capsule reachability, co-op, server boundary, materials, creator math and asset geometry. These are not the complete 172-playtest matrix.
- Desktop and Android-sized touch Chromium: real local GLB/OBJ/STL download, hull and template generation, re-import, PDF/article extraction, prompt, landscape encoded clip with audio stream verified by FFprobe, square storyboard, JSON publish plan and nonblack WebGL Studio 808 canvas recording decoded by FFmpeg. See `scripts/accept-tgg-creator-asset-studio.mjs`. Synthetic fixture media only. No physical device/mic/saves touched.
- Native revised studio GLBs imported into Blender 4.3.2: mission 646 mesh instances/23 materials/27 images, venue 676/22/27. Static import only. Native format QA: original relief 9600 triangles reduced to 3000, GLB/FBX/OBJ/STL/BLEND rounded trip at 3000; GLB, FBX, BLEND retain one prop armature. Blender lacks native USD support; USDA fallback written but not independently imported.
- Run full branch CI independently. Actual Android/Unreal physical certification blocked until an authorized runner is available on The-Studio and a connected BLU phone. No simulated check counts as hardware or UE runtime certification.

## Free-first next gates

1. Run the full 172-check matrix and new asset/creator acceptance in the isolated branch.
2. Desktop engine: import GLB/FBX into an isolated UE test level, native PBR materials and cove lighting, collision and actual movement/recording interactions. Capture runtime proof from The-Studio, not a concept or Blender render.
3. Android: use physical device, app install/launch, GPU compatibility, touch responsiveness, memory and thermal limits, media import/export permissions and frame recordings.
4. Local neural reconstruction and video inference: model weights and licenses reviewed explicitly, install a compatible local GPU backend on The-Studio, no paid cloud. Build a single reusable provider boundary with approved local job queues, resource caps and content provenance, and export only validated assets. Do not claim any model is operational until the actual model runs on hardware.
