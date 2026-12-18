# TGG Graphics Studio — mainline integration

TGG Graphics Studio is the production and verification layer for the browser game in tgg-game3d/. It remains separate from the Unreal Engine project under game/unreal/. This integration is based on the current main game code, not the older diverged feat/tgg-clean-history snapshot.

## Integrated capabilities

- Asset manifest that distinguishes assets actually present in the current runtime from reserved, not-yet-built GLB assets.
- GLB container parser, structural validator and mesh-cost measurement. It rejects malformed containers and extensions for which the runtime has no decoder.
- Runtime GLB loading into the existing game scene, with concurrent-load deduplication, manifest state, safe unload and GPU-resource disposal.
- Local browser GLB import into reserved character/vehicle slots. Imports are size/type checked, structurally validated, limited to embedded resources, and checked against per-slot triangle, draw-call, material, texture and image budgets before attachment. Embedded PNG/JPEG/WebP bufferView dimensions are inspected; images over 4096px on either axis or 16 megapixels are rejected.
- Quality profiles and conservative device detection for low, medium, high and ultra.
- Frame-time percentiles, draw-call/triangle/texture/geometry counters and budgets, including per-profile live texture-count limits.
- Fixed photo-view definitions, screenshot capture and pixel-diff helpers.
- Procedural PBR material factory for paint, glass, metal trim, pavers, concrete and asphalt. The current player coupe now uses the PBR paint/glass factory.

## Mainline runtime integration

The game exposes the studio through its existing #debug diagnostic hook as window.__tgg.graphicsStudio. It samples frame timing in the existing animation loop and reads renderer counters from the actual game renderer. It does not create a second scene or renderer and does not change mission, collision, save or traffic code.

The existing adaptive pixel-ratio controller remains in place. The studio can report and request profile changes through its debug facade, but the current runtime only applies the pixel-ratio part of a profile.

## User-facing workspace

The production build also publishes /graphics-studio.html. It embeds the current game as a live preview and connects to the same renderer diagnostics. It provides low/medium/high/ultra profile selection, live FPS and GPU-counter reporting, manifest validation, and local screenshot-baseline save/compare controls. The page is included in the offline shell and the Pages smoke test checks that its HTML, script and stylesheet are deployed.

## Honest current limits

The runtime GLB loading and local import path are implemented and covered by CI, but no authored player-avatar or sports-car GLB is currently shipped in the manifest. The reserved slots remain placeholders until real models are imported and visually certified. Local imports are browser-session only and are not uploaded to a server. Dynamic shadow mapping and environment-map reflections are not claimed as complete. The PBR factory is available and used for procedural surfaces; broader authored normal/roughness/AO integration and texture-compression export remain follow-ups.

The older graphics branch also contains a Harbour Row district rebuild, but it is 135 commits ahead and 61 behind current main. It was not merged wholesale because that would risk regressing newer player-profile, cargo, weather, and deployment work. Its geometry work needs a focused port against the current city APIs.

## Verification

Run from tgg-game3d/:

    npm test
    npm run build

The graphics unit suite validates GLB parsing/rejection, embedded-only local import, per-slot geometry/material/texture/image budgets and embedded image-dimension limits, asset-manifest integrity, quality profiles, device selection, draw-call/triangle/texture-count performance budgets, photo-view resolution and pixel-diff behavior. Real-device FPS, mobile GPU cost, authored-asset appearance and visual baseline acceptance still require device/browser evidence.
