# TGG AVATAR STUDIO

One creator, one identity library, multiple outputs. A local-first avatar
workspace for TGG World that runs in the browser with no API key, no provider
account, no subscription and no generation credits.

This document is the architecture and licensing report for Batch 7. It states
plainly what is implemented, what is prototype-only and what is not built.

## Why this shape

The studio is not a second renderer and not a second save format. It reuses:

- `src/world/avatar-config.js` — the avatar contract, including the 24 continuous
  face controls, expressions, look options, validation and the career-safe
  `applyAvatarToSave`.
- `src/world/game/character-2026.js` — the procedural body, face rig and PBR
  materials the street already renders.
- `src/world/game/identity-library.js` — the licensed Casual Man and Quaternius
  identities and their real file checksums.
- `three`'s own GLTFExporter, the same class the graphics pipeline already uses.

A character record is therefore a name plus the same parameter object a save
holds. There is no conversion step between portrait, 3D, motion and game.

## Departments

| Department | What it does today | What it does not claim |
| --- | --- | --- |
| Portrait Studio | Composes a deterministic SVG bust from the avatar, with six backgrounds, four lighting directions, three framings and ten expressions; exports PNG at 1200 × 1440 in the browser. | It is a drawn render, not a generated photograph. No filter is labelled AI. |
| Character Creator | Style presets (realistic, stylized, anime, fantasy, cinematic, TGG house), face shape, eyes, brows, skin tone and finish, hair, outfit, accessory, body, and all 24 face-rig sliders. Hands the full live 3D editor to the existing creator. | Presets are curated parameters, not a different art style. Licensed bodies have authored faces without a rig. |
| 3D Avatar Workshop | Builds the procedural Studio 2026 figure, exports GLB through three's exporter, re-reads the bytes with the project validator, and reports meshes, triangles, materials and animations. | FBX, OBJ and VRM are not implemented. An authored base mesh with authored blendshapes and LODs remains a prototype goal; the licensed game bodies are not re-licensed as studio exports. |
| Photo-to-Avatar Assistant | Imports a photo locally, samples skin and hair colour, maps the sample to the existing palette, and guides the manual controls. Photo stays in the tab and has an explicit delete control. | No landmark detection, segmentation or cloud inference is bundled. A future local model must be licence-checked, opt-in and downloaded only with consent. |
| Character Image Lab | Pure pixel tools: brightness, contrast, saturation, warmth, border-colour backdrop removal with tolerance and feathering, 2× bilinear resampling, PNG export, reset and delete. | Backdrop removal is a flood fill, not a matte. Upscaling interpolates; it does not invent detail. |
| Motion & Talking Avatar | Manual viseme timeline (ten shapes), three scene presets, expression selection, live portrait preview at 30 fps, still-frame export, and WebM/MP4 capture via `MediaRecorder` where the browser supports it. | No audio analysis, phoneme recognition, voice cloning or AI video generation. Audio import is not part of this build. |
| Identity Library | Local CRUD with tags, version history, duplicate, rename, revert, single-character and full-library JSON export/import, and an explicit apply-to-career action. | The library lives in this browser only. Nothing is uploaded. |

## Identity and save contract

- `normalizeAvatar` merges any legacy or partial avatar into current defaults.
  Old saves gain new fields without losing choices, and still resolve to Casual
  Man unless the player selects another identity.
- `applyCharacterToSave` delegates to `applyAvatarToSave`. Only
  `profile.avatar`, the display name and `modified` change. Cash, reputation,
  XP, skills, missions, bookings, releases and progress are carried through
  untouched; a test asserts that on a save with all of them.
- Records validate against `validateAvatarConfig`. An invalid imported record is
  reported, not silently substituted.
- Storage key: `tgg.avatar-studio.library.v1` in `localStorage`. Private modes
  that refuse storage fall back to memory for the session, and a full quota
  returns a message instead of losing the in-memory library.

## Offline and privacy

- No `fetch`, `XMLHttpRequest`, API key, provider SDK or model endpoint appears
  in the studio modules. A test scans the files for those strings.
- Imported photos and images are decoded into memory, adjusted on a canvas and
  never uploaded or written to storage. Each has a delete control.
- The 3D export runs on the device. There is no server render.
- Optional local models are not bundled and are never downloaded silently. The
  UI says so where a model would be needed (photo landmarks, image segmentation,
  generative styles).

## Licensing

- The studio code and the procedural Studio 2026 body are original TGG work.
- `three` is MIT and is already a dependency (`0.160.0`).
- The Quaternius packs and the Casual Man GLB remain the project's existing CC0
  game assets. They are referenced, not copied into the studio, and the studio
  does not redistribute them as exports.
- No new fonts, textures, sample characters or model weights are added by this
  batch.

## Verification

Automated (`test/avatar-studio-platform.test.js`, `node --test`):

- library persistence, duplicate, rename, versions, revert and deletion;
- single-character and full-library JSON round-trips, with invalid import
  refusal;
- legacy avatar migration and the career-preserving apply path;
- every style preset validating as a save;
- pixel adjustment clamping, resampling, cropping, compositing, colour sampling
  and border-colour removal;
- portrait determinism, expression and transparency behaviour, XML escaping, and
  PNG export refusing outside a browser;
- viseme sampling and crossfade, cue add/move/remove and invalid data;
- GLB junk rejection, filename rules, and a **real GLB export** built from the
  procedural character and re-opened with `describeGLB` and the project's
  `validateGLBBuffer`;
- a scan proving the studio modules contain no network calls or provider keys.

The studio is reached from the main menu (**Avatar Studio**). The menu entry is
mounted by `src/world/studio/launcher.js`, which reads the career slot with the
game's own save layer and writes an applied appearance back through
`applyAvatarToSave` — only `profile.avatar`, the display name and `modified`
change. The launcher does not touch live session state; the running game adopts
the saved look on its next load. Browser checks and physical-device results are
reported separately from the automated run; an emulated viewport is not Android
acceptance.

## The look: stylised, on purpose

The procedural head is a **stylised** head and this is a decision, not a
shortfall to keep nudging. Two passes of proportion tweaks produced a face whose
features were the right size and whose lighting, skin and eye construction still
could not reach realism: no authored base mesh, no scanned albedo, no corneal
shading, no normal maps. Chasing that with primitives is how a head ends up with
more triangles and no more believable.

So the procedural head has a budget, and the budget is enforced by a test
(`test/avatar-face-rig.test.js`):

| | Before the stylised pass | Now |
|---|---|---|
| Head triangles | 11,856 | 9,256 (budget 9,500) |
| Head meshes | 31 | 27 (budget 28) |
| Whole character | 29,378 | 26,778 |

What the pass cut, and why:

- **Nostril beads.** Two dark specks that read as dirt past a metre. The
  `nostrilWidth` control survives by widening the wings instead of drawing the
  openings.
- **Eye highlight beads.** Sub-pixel at gameplay distance, a white dot stuck on
  the eyeball in closeup. The lid ring and lash line carry the eye shape.
- **Segment counts on the small features** (nose tip, wings, ears, concha,
  sclera, skull 40→34). Smooth shading hides the reduction; the silhouette does
  not change.

What the stylised look keeps: all 24 face controls, the three-tier eye/brow/nose
construction, and the hairline as a shaped cap. What it does **not** pretend to
be: photoreal. If TGG World needs GTA/2K-standard faces, that is an authored
head base with textures and blendshapes, licensed or commissioned — and the
procedural head stays the fallback until it exists. Do not spend another pass
nudging primitives toward realism; spend it on the authored base.

## Remaining work

- An authored humanoid base mesh with authored blendshapes and real LODs, plus a
  quality comparison against the procedural body and licensed bodies.
- Audio import and waveform-driven cue placement (manual today), and an
  automated viseme pass only if a real local implementation is added.
- Photo landmark assistance and image segmentation as opt-in local models.
- FBX/OBJ/VRM exporters when a maintained open-source option is chosen.
- A full device pass on physical Android hardware.
