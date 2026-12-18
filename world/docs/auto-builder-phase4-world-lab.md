# World Lab — phase 4.1 terrain and save/reload core

World Lab is the opt-in editor route added to generated immersive projects.

## Routes and files

- `world-lab.html` — controls and canvas;
- `world-lab.css` — editor layout;
- `src/world-lab.js` — Three.js preview, controls, save/load/export/import;
- `src/world-document.js` — versioned world contract;
- `src/world-store.js` — IndexedDB primary store and localStorage fallback;
- `src/terrain.js` — pure deterministic heightfield;
- `src/terrain-mesh.js` — Three.js mesh adapter;
- `tests/world-document.test.mjs` — generated contract/terrain/storage tests.

The route is included in the generated Vite multi-page build and in the builder
preview allow-list. It is linked from the existing preview HUD only.

## Save and reload

`SAVE WORLD` validates and normalizes the document, writes it to IndexedDB and
reports the backend. `LOAD` restores the newest available saved world. `EXPORT
JSON` downloads the current document; `IMPORT JSON` validates a file before
applying it. A reload of the World Lab route automatically restores the saved
world when one exists.

Assets are stored separately and are referenced in `world.assets` and by
placement `assetId`; world saves never inline binary asset bytes. The Asset Lab
remains responsible for GLB/glTF import/export.

## Verification boundary

Unit tests cover document validation, deterministic terrain, fallback save/reload
and asset reference round-trips. The browser route must be generated and opened
in a new project for live WebGL acceptance. Physical Android/PWA and VR/AR
hardware checks remain gated and are not claimed here.
