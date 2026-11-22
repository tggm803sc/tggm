# TGG Creative Universe

One browser-native studio for **3D creation, scanning, character design, rigging, animation, motion capture, VFX, filmmaking, games and asset management** — built on Three.js, with Google AI Studio (Gemini) and TGG AI as optional creative partners.

Everything runs on the device: photos are never uploaded for scanning, mocap is processed locally, projects autosave to the browser, and AI keys stay in `localStorage`.

![The studio running the Nova demo](docs/screenshot.png)

---

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # production bundle in dist/
npm run preview      # serve the production build at http://localhost:3000
npm test             # 727 regression checks across the studios, agency and TGG World
```

Requirements: a modern browser with WebGL 2. Camera, microphone and WebM recording support vary by browser. No backend is required.

`npm test` runs the Node regression suite for save/load, undo/redo, real GLB file round-trips, material texture persistence, render profiles and shared hub/studio wiring; it needs no browser or WebGL.

---

## The creative workspaces

| Mode | What it does |
| --- | --- |
| **Universe** | Production hub and shared pipeline. Live project assets and saved library assets in one searchable catalog, with direct launches into every studio. |
| **Create** | 12 parametric primitives, 21 props, modifiers (tessellate, simplify, relax, displace, mirror, spherify, twist, flatten), sculpt brushes, 22 material presets, six PBR texture slots, validated GLB/glTF/OBJ import and export, a 3D Asset Studio for catalog/validation/library work, a scene builder with groups, collections and starter templates, editable terrain with sculpt/layer tools, user lights, multiple perspective/orthographic cameras, environments and Auto/High/Balanced/Mobile render profiles. |
| **Character** | Procedural humanoid with a 19-bone skinned rig, proportional body controls, face morphs, four mouth blendshapes, brow/blink controls, wardrobe colours, five hair styles, expressions and one-click generated performances. Characters are stored as parameters + pose, so files stay small and editable. |
| **Scan** | Face fitting from a portrait, full-body turntable silhouette capture, object photogrammetry-style carving, and environment capture from photos or a panorama. The solver intersects silhouettes into a voxel volume, extracts a surface with surface nets and samples vertex colours from the photos. |
| **Animate** | Keyframe timeline with transform, bone-quaternion and expression tracks. Generate eight procedural clips, key poses, drag/scrub time, loop and adjust speed. |
| **VFX** | Nine particle systems, six animated surface shaders, ten environment presets, live light/fog/exposure controls and bloom tuning. |
| **Film** | AI/local storyboard generation, shot list, per-shot camera A→B moves, clip selection, transitions, full-film playback with letterboxing, PNG stills, WebM shot and film recording. |
| **Game** | Third-person Play mode (WASD/arrows, Shift, Space, orbit drag), collectible tagging and rings, score HUD, touch joystick, and a standalone-HTML game export with the scene baked to GLB. |
| **Library** | IndexedDB asset library for characters, objects, clips, films, games and recorded renders. Thumbnails, search, insert and delete. |
| **AI** | Chat-style director. The built-in local planner works with no key; Google AI Studio or TGG AI can be selected in Settings for richer direction and vision-based face fitting. |

The viewport is shared across every mode, so work never leaves the universe.

---

## AI providers

Open **Settings** (gear icon) → **AI providers**.

- **Local director** — no key, always available, deterministic intent planner. Recognises characters, props, primitives, VFX, environments, clips, films, game setups, expressions and camera moves.
- **Google AI Studio** — paste a Gemini API key. Get one at <https://aistudio.google.com/app/apikey>. Default model: `gemini-2.5-flash`.
- **TGG AI** — OpenAI-compatible endpoint, default base URL `https://api.tgg.ai/v1`. Change the model and base URL in Settings; an optional proxy URL is supported.

Keys are stored only in this browser (`tggcu:ai:v1`) and are sent only to the selected provider. They are never bundled in the app or written to project files. **Test connection** verifies the provider.

Face scanning can optionally use Gemini vision to estimate facial proportions; local analysis always remains available.

---

## Scanning tips

1. Use even light and a plain background.
2. Keep the whole subject in frame.
3. For body/object scans, take 8–24 photos around the subject at the same height. You can also import a short orbit video; its decoded frames become the views.
4. Keep at least four usable views and avoid gaps over 120°; the studio refuses a reconstruction that cannot produce a validated mesh.
5. Face scans work best with a front-facing, neutral expression portrait.

All reconstruction runs in the browser: silhouette carving → mesh cleanup → polygon reduction → cylindrical texture atlas → validated GLB. Higher scan resolutions produce denser meshes and take longer. A scan can be saved to the shared catalog, re-imported as a GLB, or used as the basis of a rigged character while the raw scan stays a separate asset. Depth hardware is detected but is not simulated; without it, scans use ordinary RGB photos.

---

## Filmmaking and export

- **Storyboard** — choose 3–6 shots and generate boards with camera moves, or let the AI director plan the film.
- **Camera moves** — frame the viewport and press **Set A**, then **Set B**. Shots interpolate between them.
- **Play film** — letterboxed playback with captions and progress.
- **Record** — captures the live canvas with `MediaRecorder` to WebM (video only; record audio separately if needed).
- **Export** — top-bar Export offers GLB, OBJ, 2560×1440 PNG, the complete `.tggcu.json` project, a playable HTML game, plus import for GLB/glTF/OBJ/project files.

The Film workspace also saves renders to the Library and can send a DAW cue sheet to a host TGG system through the integration bridge.

---

## Controls

| Input | Action |
| --- | --- |
| `Q` `W` `E` `R` | Select / move / rotate / scale |
| `F` | Frame selection |
| `Space` | Play or pause the timeline |
| `Cmd/Ctrl + Z`, `Shift + Cmd/Ctrl + Z` | Undo / redo |
| `Cmd/Ctrl + S` | Save on this device |
| `0` | Open the Universe production hub |
| `1`–`9` | Jump to a workspace |
| `G`, `B` | Toggle grid, bloom |
| `Delete` | Delete selection |
| `Shift` + click | Multi-select |
| `Esc` | Exit play, direction or a studio overlay |
| Drag & drop | Import GLB/glTF/OBJ/project files |

Touch devices get a joystick and jump button in Play mode, larger controls, and slide-in docks.

---

## Architecture

```
src/
  core/         state bus, scene/renderer, project model, persistence, demo
  create/       primitives, materials, mesh modifiers, sculpt brush
  character/    procedural humanoid, face parts, rig, IK
  anim/         keyframe timeline, procedural clips, MediaPipe mocap
  scan/         capture sessions, depth capability, silhouette solver, texture atlas, reconstruction, body/face fitting
  vfx/          environments, particles, shaders
  film/         storyboard, director, canvas recorder
  game/         play runtime, standalone exporter
  assets/       import/export, GLB/glTF validation, IndexedDB library, shared Universe catalog
  ai/           providers, local planner, scene-op executor, context
  integrations/ TGG bridge (manifest, postMessage, DAW cue sheet)
  agency/       1,107-agent production agency: departments, factories, teams, handoffs, clients, provider adapters, code scaffolds, HQ
  ui/           shell, viewport chrome, panels, modes, studios, hub/studio wiring plans, settings
docs/PHASES.md  delivery phases and module status
docs/TGG-AGENCY.md  agency organization, workflow, HQ and verification
```

- **Scene is the source of truth.** Projects serialize the Three.js world; characters serialize parameters and bone poses rather than baked meshes.
- **Undo is snapshot-based** (`app.hooks.snapshot`), with autosave to `localStorage` and a 24-step history.
- **Modular ops.** AI plans are arrays of scene operations (`addCharacter`, `addProp`, `addVfx`, `setEnvironment`, `planFilm`, `setupGame`, …) executed by `ai/ops.js`.
- **No framework.** Vanilla ES modules and a typed DOM helper keep the bundle self-contained.

---

## Integrations and limits

- **TGG systems** are reused through `integrations/tgg.js`: it reads a manifest at `/tgg-assets/manifest.json` (or `localStorage`), imports compatible assets, and posts cue sheets/assets to a host window. It never edits another project.
- **MediaPipe** pose/face models download from jsDelivr on first mocap use (~6 MB). Without network or camera access, procedural clips and rig controls still work.
- **Recording** is WebM and depends on `MediaRecorder`; Safari support varies. Audio is not captured.
- **WebGL memory** limits very dense scans; export a project file before experimenting with high resolutions.
- **Texture maps** are stored as data URLs in the project and library, so very large images inflate save size. Compress textures before importing them.
- **glTF import** accepts single-file `.glb` or embedded `.gltf`; external buffers and image files are rejected rather than silently dropped.
- **Asset validation** checks GLB/glTF structure (container, JSON, scenes, meshes, accessors, buffers and image references). It is not a full Khronos conformance validator, and it does not guarantee that a third-party viewer renders a file identically.
- **Render profiles** apply immediately to the live renderer; Auto chooses once at boot from viewport width and touch capability. Pick a profile manually after changing devices or window class.
- **AI providers** are called directly from the browser. If a provider blocks browser CORS, configure the optional proxy URL in Settings.

---

## Status

v0.1 — all nine workspaces implemented and wired to the shared scene. Creative Universe Phases 1–4 are verified; Phase 5 adds scene building, editable terrain, environment foundations, scene lighting, multiple cameras and complexity reporting. See [docs/PHASES.md](docs/PHASES.md) for exact evidence and the camera/depth/character limitations that remain unverified. The 250-task expansion program is tracked in [docs/PROGRAM-250.md](docs/PROGRAM-250.md), [docs/LEDGER.md](docs/LEDGER.md) and [docs/CHECKPOINTS.md](docs/CHECKPOINTS.md); the host contract is [docs/INTEGRATION.md](docs/INTEGRATION.md).
