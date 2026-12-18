# TGG / FreeBuff integration contract

This document is the host-facing contract for TGG Creative Universe. The
machine-readable source is [`src/integrations/manifest.js`](../src/integrations/manifest.js);
shared identifiers live in [`src/core/contracts.js`](../src/core/contracts.js),
and the transport layer is [`src/integrations/adapters.js`](../src/integrations/adapters.js).

## Non-negotiables

- The studio never writes into another project, game or DAW. Imports create
  local scene objects or library assets; exports are handed back as files or
  bridge messages.
- No API key, token or password belongs in a project file, asset payload,
  exported HTML or log. AI keys stay in browser `localStorage`.
- A reader must reject a newer format version explicitly rather than load half
  a document. Missing versions are treated as version 1 for legacy files.
- Manifest entries are promises: contract tests import every service module and
  fail if a named export disappears.
- Every document service must have an adapter, and every adapter must be
  declared. `adapterCoverage()` enforces this against the manifest.

## Manifest

```js
import { INTEGRATION_MANIFEST, integrationSummary } from './src/integrations/manifest.js';
```

`INTEGRATION_MANIFEST` contains:

| Field | Meaning |
| --- | --- |
| `id` | `tgg-creative-universe` |
| `name` | Human-readable studio name |
| `version` | Studio version (`app.version`) |
| `formats` | Document IDs, versions and media types |
| `bridge` | Bridge event, manifest URL and directions |
| `services` | Stable module paths and named exports |

`integrationSummary()` returns the same identity with format names, service IDs
and the bridge event for lightweight host display.

## Formats

| Document | ID | Version | Media type |
| --- | --- | --- | --- |
| Project | `tgg-creative-universe` | 1 | `application/json` |
| Asset library pack | `tgg-asset-library` | 1 | `application/json` |
| Library asset | `tgg-library-asset` | 1 | `application/json` |
| GLB | `gltf-binary` | 2.0 | `model/gltf-binary` |
| Material asset | `tgg-material` | 1 | `application/json` |
| Clip payload | `tgg-clip` | 1 | embedded in `tgg-animation` |
| Particle system | `tgg-particle` | 1 | embedded in effect assets |
| Environment | `tgg-environment` | 1 | embedded in project `env` |
| Shader graph | `tgg-shader-graph` | 1 | `application/json` |
| Effect asset | `tgg-effect` | 1 | `application/json` |
| Light rig | `tgg-light-rig` | 1 | `application/json` |
| Character | `tgg-character` | 1 | `application/json` |
| Pose | `tgg-pose` | 1 | `application/json` |
| Animation clip | `tgg-animation` | 1 | `application/json` |
| Film | `tgg-film` | 1 | `application/json` |
| Game export metadata | `tgg-game-export` | 1 | `application/json` |

### Version rules

- Numeric formats accept a missing version as version 1 and reject anything
  newer before the scene or library is mutated.
- The GLB format is a string version (`2.0`) and must match exactly.
- `projectFormatError(data)` and `assetPackError(pack)` remain the readable
  single-purpose checks; `documentVersionError(adapter, version)` is the shared
  policy used by the adapters.
- Bump a version only for a breaking change; add a migration before the bump.
- Older documents migrate through the adapter registry.
  `registerDocumentMigration(format, fromVersion, migrate)` registers a function
  that receives a copy of the document and returns a full document with a
  higher `version`; `documentMigrations(format)` lists the registered sources.
  `importDocument` refuses newer documents, applies migrations in ascending
  order, re-validates the migrated document and reports the applied versions in
  `migrations`. A missing migration, a non-document return or one that does not
  advance the version fails with a readable message and changes nothing.
  Built-in migrations upgrade legacy project and asset-library documents from
  version 0.
- Clips carry `tgg-clip` version 1. `migrateClip(clip)` upgrades a legacy clip
  with no version (adds the format, version, default fps and loop flag) and the
  library runs it on insert; `applyAsset` reports a clip it cannot migrate.
- Clips also carry optional blend layers within version 1. `layers` is an
  additive field: each entry names another library clip by `clipId` and a 0–1
  `weight`, plus an optional `muted` flag and a stable id. A layer is sampled
  from its source clip and blended over the owning clip's own value, so a host
  that ignores `layers` reads the clip exactly as before. Layers never recurse
  into the source clip's own layers, a clip cannot layer itself and duplicate
  layer ids or out-of-range weights are rejected by `validateClip`. A layer may
  also set `mode: "additive"` (the default is `"blend"` and is not stored):
  an additive layer adds the source clip's motion, `source − firstKey`, to the
  base value instead of mixing toward it, with quaternion deltas slerped. A
  layer only touches properties the base clip itself animates, so a host can
  ignore extra source tracks without changing the base result.
- Poses carry `tgg-pose` version 1 (`createPoseDocument`) with bone quaternions,
  bone offsets and the facial expression channels. `validatePoseDocument`
  enforces the format, version and channel shapes; `applyPoseDocument` ignores
  bones the target rig does not have and returns them in `ignored`, so a pose
  from a different rig degrades instead of throwing. Poses are library assets
  (`kind: 'pose'`) and can be exported as a single-asset document.
- Particle systems carry `tgg-particle` version 1 (`particleDocument`), and
  environment documents carry `tgg-environment` version 1
  (`environmentDocument`). `applyEnvironment` rejects an unsupported environment
  document, records a diagnostic and leaves the live environment unchanged.
- Shader graphs carry `tgg-shader-graph` version 1 on both the asset payload and
  the embedded graph. `ensureGraphId` stamps a graph, `validateShaderGraph`
  rejects an unknown format or newer graph, and `migrateShaderGraph` upgrades a
  legacy graph with no version (adds format, version, opacity and edges).
  `shaderFromAsset` migrates before it builds a material. Subgraph nodes are
  additive within version 1: a `subgraph` node embeds a nested graph in
  `params.graph`, its sockets are declared in `params.inputs` and its inner
  `input` nodes supply the bound values. `input` nodes are only valid inside a
  subgraph, and the compile pass inlines (flattens) the nested graph rather than
  emitting a function call, so the shader document needs no new consumer. The
  editor's node clipboard (`tgg-shader-graph-nodes`) is session-local: it is
  never written into a graph, asset or project, and paste mints fresh node ids
  and remaps internal edges, so a host never sees copied ids. Node types stay
  additive within version 1: `constant` emits a typed scalar, `normal` the world
  normal, and `texture` samples a per-node `uTex<n>` uniform from a
  `data:image/…` URL (white until loaded or when unbound) — a built material
  therefore carries one extra sampler uniform per Texture node, while the graph
  document only stores the source URL. `compileShaderGraph` also returns a
  `lineMap` that points every emitted GLSL line at its node (including the
  final Output write); `shaderErrorReport`/`describeShaderError` turn driver
  `ERROR: 0:LINE:` output into node-attributed messages, live materials keep
  the map in `userData.shaderLineMap`, and the editor preview reports the node
  label when the driver rejects the shader. Sampler uniforms are cached per
  source URL, so rebuilding a material (any structural edit) reuses the decoded
  image instead of reloading it; materials keep their own uniform object while
  sharing one texture, unbound Texture nodes share a single white sampler and
  the cache is bounded to 12 sources. `comment` nodes are canvas annotations
  with `members`; they never reach validation edges or the shader, and a host
  may drop them without changing compilation.
- Light rigs carry `tgg-light-rig` version 1 (`LIGHT_RIG_FORMAT`/
  `LIGHT_RIG_VERSION` in the shared contracts). `createLightRigAsset` stamps the
  version and `validateLightRig` rejects a newer, zero or non-integer version,
  treating a missing version as 1 before any light is added to the scene.
- User lights carry an optional `shadow` descriptor (`mapSize` power of two
  256–4096, `bias`, `normalBias`, `radius`, `cascades` 1–4, `splitLambda`,
  orthographic `extent`, `near`, `far`) and, for spot lights, an optional
  `cookie { dataUrl, name }` capped at 2048 px per side. `applyShadowSettings`
  clamps and applies the descriptor; `cascadeSplits` returns the practical
  splits. A host must treat `renderedCascades` as 1: one map is rendered per
  light, splits are data for engines that render cascades. `RectAreaLight`
  nodes add `width`/`height` in metres and never carry a shadow.
- GLB exports return `textureReport` (`count`, unique `textures`,
  `totalEncodedBytes`, `resized`, per-profile `limits`, `warnings`, `ok`).
  Exports above the profile's encoded-byte budget fail with that message;
  `maxTextureSize` is handed to `GLTFExporter` so larger maps are downscaled.
- GLB fallbacks include `terrain-layers` entries when a terrain has more layer
  maps than the single base map glTF can carry; dropped layer ids are named in
  the entry and export warning.
- Terrain distance LOD is runtime-only: the mesh may display reduced geometry,
  but project snapshots serialize the full-resolution base and GLB exports swap
  to it before validation, restoring the display level afterwards.
- Terrain materials may carry a `terrain` descriptor
  (`textures`/`tiling`/`layers`/`range`) that restores the four-map layer shader;
  projects without it stay vertex-coloured.
- A baked terrain normal map is an ordinary `textures.normalMap` PNG data URL
  (64/128/256 px square), with `normalScale` carrying strength and
  `terrain.normal { resolution, strength, signature }` recording how it was
  made. `signature` is advisory: a mismatch means the heights moved since the
  bake, so a host may offer regeneration instead of treating the map as wrong.
  The map remains a normal texture for glTF (`normalTexture` plus its scale).
- GLB exports return `extensions` (`required`, `unsupported`, per-entry detail)
  and `fallbackReport` (`total`, `converted`, `skipped`, per-object `fallbacks`,
  `warnings`, `summary`). `formatExportReport` includes both. Texture
  compression hints are advisory per-profile recommendations and never
  transcode an image.
- Diagnostics export carries `gpu` (`supported`, `api`, `reason`, `lastMs`,
  `averageMs`, `peakMs`, `samples`, `pending`, `dropped`) and `draws` (`calls`,
  `triangles`, `budget`, `profile`, `ratio`, `level`, `average`, `peak`). GPU
  timing depends on `EXT_disjoint_timer_query`; hosts must treat
  `supported: false` as normal. Draw-call budgets are advisory thresholds, not
  hard limits.
- The diagnostics export also carries `complexity`
  (`preset`/`presetLabel`/`profile`/`limits`/`metrics`/`ratio`/`level`/
  `warnings`). Presets are Showcase, Production, Mobile and Draft preview and
  cover triangles, meshes, lights and textures; `app.settings.complexityPreset`
  may be `auto` (profile-derived) or a preset id. The draw-call ceiling is not a
  preset value: `limits.drawCalls` and `metrics.drawCalls.limit` both read
  `drawCallBudget(profile)`, the same number as `draws.budget`, so a frame never
  has two draw-call limits. Budgets grade a scene and never throttle it, counts
  include hidden objects, and `metrics.drawCalls` is absent until a frame has
  rendered.
- Render profiles are browser preferences (`app.settings.renderProfile`,
  `pixelRatio`, `shadows`, `bloom`, `frame`, `frameCap`,
  `adaptivePixelRatio`). A profile may also set renderer exposure and bloom
  values; `frame` is a display-only letterbox target and `frameCap` skips
  drawing above the requested fps without pausing input or playback. The
  cinematic frame is DOM chrome and never crops exported stills.
- Cameras persist `type`, `fov`, `focalLength` (36 mm horizontal FOV),
  `orthoSize`, `zoom`, `near`/`far`, `position` and `target`. Lens presets are
  UI conveniences over the same fields, and the orthographic frame helper only
  writes `type`, `orthoSize`, `zoom`, `position` and `target`. Safe-frame guides
  are a browser preference (`app.settings.safeFrame`), not part of the project
  document, and are drawn as DOM so they never appear in exported stills.
- Material textures are per-slot image data URLs checked by
  `validateTextureSlots`. The guard rejects a payload above 8 MB encoded or
  4096 px per side and warns above 2048 px; `textureMemoryReport` estimates
  encoded and GPU bytes for a host or diagnostics panel. `buildTextureAtlas`
  exports the selected materials' unique maps as one PNG plus a
  `tgg-texture-atlas` v1 manifest (`rect` and `uv` per map, `flipY: true`,
  UV origin bottom-left); it packages maps for external tools and does not
  change the model's own UVs.
- Standard material descriptors may carry the physical extensions
  `anisotropy`, `anisotropyRotation`, `clearcoat`, `clearcoatRoughness`,
  `transmission`, `thickness` and `ior`, range-checked against
  `PHYSICAL_LIMITS`. A descriptor with anisotropy, clearcoat or transmission
  builds a `MeshPhysicalMaterial`; a plain material stays
  `MeshStandardMaterial`. Hosts editing a live standard material must promote it
  with `physicalMaterialFrom`, which reuses its loaded textures.
- Reflection probes are `tgg-reflection-probe` v1 documents stored in the
  environment document's `probes` array (at most eight, validated by
  `validateEnvironmentAsset`). Each carries an id, name, position, radius, a
  power-of-two `resolution` between 16 and 512, an intensity and an enabled
  flag. Cube captures are runtime GPU state, not documents: a restored project
  lists its probes but they stay uncaptured until `captureReflectionProbe`
  runs. `probePlan`/`findProbeForPoint` choose the nearest enabled probe whose
  radius reaches a target; `applyNearestReflectionProbes` assigns materials'
  `envMap` and records `userData.reflectionProbe`.
- The scene PMREM is rebuilt from the live sky and ground whenever the
  environment changes (debounced); `environmentPMREMReport` exposes the revision,
  source (`sky`, `room` or `hdri`) and whether a map exists. Captured probes
  re-capture on the `environment:pmrem` event.
- HDRI assets are `tgg-hdri` v1 documents: `{ name, dataUrl, width, height,
  exposure, bytes }` with a base64 Radiance payload (48 MB / 8192×4096 limits).
  `hdri` is a library kind, and applying one decodes it with `RGBELoader` and
  replaces the scene environment and backdrop. `parseRadianceHeader` reads
  dimensions without decoding pixels; export writes an uncompressed
  `32-bit_rle_rgbe` panorama of the current sky/ground and is display-referred,
  not a physical camera capture.
- Remote assets are fetched only from an https host on the policy allowlist in
  `src/integrations/remote.js`. Loopback http (including `[::1]`) is allowed for
  development, URLs with embedded credentials are rejected and
  `importGLBFromUrl` fetches through `fetchRemoteAsset`, which checks the
  original URL, follows redirects without credentials, then re-checks the
  **final** URL before returning bytes to the loader — a loader never receives
  a URL that could redirect again. `setRemoteAssetAllowlist(hosts)` extends the
  built-in hosts; hosts should call it at startup rather than bypassing it.
- Download filenames pass through `sanitizeFilename` (`src/core/files.js`) in
  `src/assets/io.js`, so a project or asset name cannot produce a path segment,
  a reserved device name or an unusable export name.

## Adapters

```js
import {
  exportDocument,
  importDocument,
  documentToLibraryAsset,
  adapterCoverage,
} from './src/integrations/adapters.js';
```

`exportDocument(serviceId, payload)` validates the payload and returns
`{ ok, service, format, version, mediaType, name, document, payload, size }`.
`importDocument(textOrObject)` reads JSON (or an object), resolves the adapter by
`format`, checks the version, re-validates the document and returns the same
shape. Adapters do not touch the scene or IndexedDB; applying a decoded document
is a separate, explicit call.

| Service | Format | Read payload |
| --- | --- | --- |
| `project` | Project | project document for `applyWorld` |
| `asset-library` | Asset library pack | pack for `importLibraryPack` |
| `asset-library-item` | Library asset | `{ kind, name, payload, tags }` |
| `glb` | GLB | `{ bytes, name }` |
| `material` | Material asset | material asset payload |
| `shader-graph` | Shader graph | shader asset payload |
| `effect` | Effect asset | effect asset payload |
| `lighting` | Light rig | light-rig payload |
| `character` | Character | `{ params, pose, rig }` for `characterFromDocument` |
| `animation` | Animation clip | clip object |
| `film` | Film | film object |
| `game-export` | Game export metadata | filename, size, spawn, pickups, warnings |

### Host exchange examples

```js
// Export a character as a portable document.
const out = exportDocument('character', createCharacterDocument(char).document);
const fileText = JSON.stringify(out.document);

// Read it back in another session and rebuild the rig.
const read = importDocument(fileText);
const rebuilt = characterFromDocument(read.document);

// A material document can become a shared-library entry directly.
const mapped = documentToLibraryAsset(materialDocument);
if (mapped.ok) await saveAsset(mapped.asset);
```

## Library packs

- `exportLibraryPack()` serializes JSON-safe assets and reports Blob-backed
  videos as skipped instead of writing empty objects.
- `importLibraryPack(pack)` validates the envelope and every entry, then writes
  each valid entry through `saveAsset`. Invalid entries are reported in
  `errors`, counted in `skipped`, and never abort the whole pack.
- Library kinds are `object`, `character`, `pose`, `scan`, `clip`, `film`,
  `material`, `shader`, `effect`, `light-rig` and `video` (`LIBRARY_KINDS` in
  `src/assets/pack.js`); `validateLibraryItem` rejects anything else. `pose`
  entries carry a `tgg-pose` document and apply through `applyPoseDocument`, so
  an inserted pose never replaces the character's rig or params.
- The writer is injectable (`{ save }`) so hosts can route imports to their own
  storage in tests or workers.
- Dropping a `.json` file on the viewport now recognises project documents,
  library packs and single assets. Single assets are saved to the shared
  library; characters are rebuilt from params and pose when inserted.

## Bridge protocol

- Event: `tgg:creative-universe` (`BRIDGE_EVENT`).
- Discovery: `/tgg-assets/manifest.json`, or a host-provided
  `tgg:assetBridge` entry in `localStorage`.
- Export message:

```js
{
  type: 'tgg:creative-universe',
  version: 1,        // BRIDGE_EVENT_VERSION
  direction: 'export',
  payload,           // exported file metadata, GLB or cue sheet
  at: Date.now()
}
```

Events written before W4-27 carried no `version` and are read as version 1;
a newer event version is rejected with a reason rather than half-read, and
`INTEGRATION_MANIFEST.bridge.version` advertises the current one. The handshake
keeps its own `BRIDGE_PROTOCOL_VERSION`, which is versioned independently.

The studio dispatches a DOM `CustomEvent` and posts the same detail to
`window.opener` / `window.parent` when they exist. Cross-origin refusals are
ignored; the DOM event still fires. Inbound assets are fetched from explicit
URLs and imported as normal GLB objects.

`buildDAWCueSheet(film)` returns film title, FPS, cues and duration. It never
rewrites audio or another project.

### Handshake (W4-25)

The studio advertises its manifest and learns the host identity before any asset
flows:

| Message | Direction | Fields |
| --- | --- | --- |
| `tgg:bridge-hello` | studio → host | `protocol` (1), `requestId`, `at`, `studio` (`id`, `version`, `formats`, `services`, `bridgeEvent`, `bridgeVersion`) |
| `tgg:bridge-ack` | host → studio | `protocol` (1), `requestId`, `host` (`id` required, `name`, `version`, `capabilities[]`) |

`initBridgeHandshake()` binds the acknowledgement listener once at boot and
`beginBridgeHandshake()` posts to `window.parent` / `window.opener`, returning
the state (`idle`, `pending`, `ready`, `timeout`, `unavailable`).
`bridgeStatus()` carries the live `handshake` report and `tgg:bridge-handshake`
fires on every change. Acknowledgements are matched to `event.source`: a window
that did not receive the hello is ignored without touching state, and a new
begin or a reset forgets the previous target list. Protocol versions other than
1 and acknowledgements for another request are rejected with a reason; a valid
ack that arrives after the 1.5 s deadline still upgrades `timeout` to `ready`,
because a stalled main thread is not a missing host. A source is mandatory: a
call with no `event.source` is treated as untrusted.

### FreeBuff host detection (W4-45)

`detectFreeBuffHost({ globals, host })` is passive: it reads the handshake host
id/name and the names of `FreeBuff`, `freebuff` or `__FREEBUFF__` globals, and
returns `{ detected, source, globals, id, name, version, capabilities }`.
`freeBuffHostLabel()` renders the result for the integration panel. Detection
never posts a message, reads another window, or opens the queued W4-46
capability handshake; a detected global alone does not make bridge state ready.

### Message schema (W4-26)

`readBridgeMessage(data)` validates every bridge message and returns a
normalised copy or `{ ok: false, reason }`. Unknown fields are dropped, strings
are trimmed and clamped, and capability lists are capped, so an untrusted
window cannot grow the panel, diagnostics or export payload:

| Field | Limit |
| --- | --- |
| `requestId` | 128 characters |
| studio / host `id` | 64 characters |
| host `name` | 64 characters (falls back to the id) |
| host `version` | 32 characters |
| `capabilities` | 16 items, 32 characters each, duplicates dropped |
| studio `formats` / `services` | 32 items |
| export `payload.kind` | 48 characters |

Accepted types are `tgg:bridge-hello` (protocol, request id, timestamp and a
complete studio manifest), `tgg:bridge-ack` (protocol, optional request id and a
host identity) and `tgg:creative-universe` with `direction: 'export'` (an object
payload and a timestamp). `sendAssetToTGG` validates its own envelope and
returns `{ ok: false, reason }` instead of posting a malformed export. The schema
reader is exported as `readBridgeMessage` and declared on the `bridge` service.

Export payloads are measured after serialisation and rejected above 262,144
characters, and a payload that cannot be serialised (for example a cycle) is
rejected too, so no bridge message can grow the panel or the diagnostics report
without a bound.

### Health (W4-29)

`integrationHealth({ bridge, services, formats, now })` returns a pure report:

- `status` — `ok`, `attention` (warnings) or `degraded` (errors), plus `counts`
  (`error`, `warning`, `info`).
- `checkedAt`, `version` (studio version) and `protocol` (bridge protocol 1).
- `services[]` — manifest id, module, export count and whether an adapter backs it.
- `formats[]` — key, id, version and media type for every declared format.
- `bridge` — availability, handshake state, host summary (with capability count),
  elapsed ms and `stale` (a ready handshake older than
  `HEALTH_HANDSHAKE_STALE_MS`, ten minutes).
- `issues[]` — code, severity and human message. Adapter coverage problems appear
  here as `service.adapter` errors; there is no separate coverage field.

A missing host is informational (`bridge.unavailable`, severity `info`) so a
standalone studio still reports `ok`; a timeout or a stale handshake is a
warning; a missing adapter, duplicate service, empty export list or unusable
format is an error. `healthSummary(report)` renders the one-line settings text.

### Errors (W4-28)

Every schema and handshake rejection carries a stable `code` beside its human
`reason`. Codes are grouped: `bridge.malformed`, `bridge.type`, `bridge.protocol`,
`bridge.hello`, `bridge.ack`, `bridge.request`, `bridge.source`, `bridge.idle`,
`bridge.export`, `bridge.export-version`, `bridge.export-payload`,
`bridge.handshake-timeout` and `bridge.handshake-unavailable`.

`reportBridgeError()` writes one bounded diagnostic line (`kind: 'bridge'`,
`code: message`) and returns the coded error. The studio reports only failures it
can act on: a handshake that times out or finds no host, a bad ack from a window
we posted to, and an export that fails validation. A stray window's message is
ignored without a log line, so an unfriendly iframe cannot fill the log. The
cue-sheet action now shows the actual export failure instead of a success toast.

### Storage (W4-23)

`src/core/storage.js` is the one persistence interface: `get`, `set`, `remove`,
`readJSON(key, fallback)` and `writeJSON(key, value)`. JSON helpers never throw —
a missing or corrupt value returns the fallback and a failing write returns
`false`, so callers decide whether to warn, retry or continue.

- `browserStorage()` returns `localStorage` only when a write probe succeeds,
  otherwise `null`.
- `memoryStorage()` is a Map-backed store with the same shape.
- `createStorage(backend)` wraps any localStorage-shaped backend and reports
  `persistent: false` for the memory fallback, so a host can warn that work will
  not survive a reload.
- The shared `storage` re-checks the backend when `localStorage` changes identity
  (a host or test harness swapping it) and otherwise probes once; without a
  backend everything lands in memory.

Preferences (`tggcu:settings:v1`, `tggcu:ai:v1`), the project autosave
(`tggcu:autosave:v1`) and the bridge hint (`tgg:assetBridge`) all go through it.
A full or unavailable store now surfaces as `Save failed: Device storage is
unavailable or full.`, and autosave failures still emit `project:autosave-failed`.
The asset library keeps its own IndexedDB store.

### AI provider errors (W4-42)

Provider failures classify to `api.auth`, `api.forbidden`, `api.quota`,
`api.rate-limit`, `api.bad-request`, `api.not-found`, `api.timeout`,
`api.network`, `api.server`, `api.config` or `api.unknown`. HTTP statuses map
through `apiCodeForStatus` (401 auth, 402 quota, 403 forbidden, 404 not found,
408 timeout, 409/413/415/422 bad request, 429 rate limit, 5xx server); without a
status, an `AbortError`/`ETIMEDOUT` is a timeout, a `TypeError` or "failed to
fetch" is network, and anything else is unknown.

`apiError(code, message, { status })` throws an `Error` with `code`, `status` and
`retryable`; rate limit, timeout, network and server are retryable, everything
else is not. Provider config mistakes (missing key or base URL) are `api.config`.
`classifyApiError()` returns the same shape without throwing, and
`testConnection()` reports `{ ok: false, code, retryable, message }`, which
Settings shows with the code beside the message.

### Offline sync queue (W4-34)

`sendAssetToTGG` posts the export to the opener/parent window and fires the DOM
event as before. When no host window is listening, the export is no longer
reported as a bare failure: it is stored in `tggcu:sync-queue:v1` (bounded to 20
entries, oldest dropped) and the caller gets `{ ok: false, queued: true, id }`.
The Settings toast says the cue sheet was queued.

On the next bridge handshake reaching `ready`, `flushSyncQueue` re-posts pending
entries in order. Posting is not delivery: an entry keeps its place with
`sentAt` and `attempts` until the host sends a delivery acknowledgement for its
id, and is re-posted only after `SYNC_ACK_TIMEOUT_MS` (30 s) without one. The
flush is single-flight per queue, so repeated ready handshakes share one run.
Each export carries an `id`, and a host acknowledges with
`{ type: 'tgg:bridge-delivery-ack', protocol: 1, deliveryId, revision? }`.
An ack for an entry that was never posted is refused, so a stray message cannot
drop undelivered work.

The stored envelope keeps its original `at` and `version`, so a delayed delivery
is still stamped with when it was built. `createSyncQueue` accepts an injected
store, key, limit and clock (`flushSyncQueue` accepts the queue, a `post`
callback and a clock) for tests and for other call sites.

### Conflict metadata (W4-35)

Every export also carries `meta: { assetId, revision, baseRevision, at }`.
`src/assets/conflict.js` classifies the local revision against the one a host
reports in its delivery ack: `same`, `local-newer`, `host-newer`, `diverged`, or
`unknown` when the host names no revision. `resolveConflict` returns the action
a policy takes — `send`, `receive` or `ask` — and defaults to `ask` on a host-newer
or diverged pair, so nothing is overwritten silently. The bridge emits one
`tgg:sync-acked` event carrying `{ id, assetId, conflict }`; when the host looks
newer or diverged, `conflict.status` and `conflict.action` say so. The ack still
removes the entry because delivery did happen.

### Export integrity (W4-38)

Project files and library packs carry an `integrity` manifest:
`{ algorithm: 'sha256', version: 1, bytes, hash }`. The hash covers a canonical
JSON form of the document — object keys sorted, JSON's undefined/array rules —
with the `integrity` field itself excluded, so re-serialising or re-stamping does
not change the result. `src/integrations/integrity.js` exports `canonicalJSON`,
`sha256Hex`, `integrityManifest` and `withIntegrity`; a host without
`crypto.subtle` gets an explicit error rather than a weaker hash, and both export
paths turn that into a toast instead of an unhandled rejection.

On import, `verifyIntegrity` accepts a document with no manifest (exports from
before W4-38), verifies a matching one, and refuses an unsupported algorithm or
any mismatch with `integrity.unsupported` / `integrity.mismatch`.
`importProjectJSON` checks before `applyWorld`, and `importLibraryPack` checks
before saving any asset, so a tampered file never reaches the scene or the
library.

### Rate limits (W4-40)

A `429` pauses only the provider that sent it. `parseRetryAfter` reads seconds or
an HTTP date and caps the wait at fifteen minutes; without a header the pause is
`RATE_LIMIT_DEFAULT_MS` (30 s). The shared `rateLimiter` keeps per-provider
cooldowns, so a Google limit does not block TGG.

While a provider is paused, `complete()` fails fast with `api.rate-limit` and
`retryAfterMs` instead of reaching the network, and the message says how long to
wait. Other HTTP failures classify normally and leave the cooldown alone. Retry
and backoff loops are W4-41; this layer only remembers the wait.

### Retries (W4-41)

`complete()` retries only transient failures — `api.timeout`, `api.network` and
`api.server` — up to three attempts, with exponential delays from 400 ms (800 ms,
1.6 s …) capped at 8 s and ±25 % jitter so parallel callers do not retry in
lockstep. Authentication, quota, bad-request, not-found and configuration errors
fail on the first attempt, and `api.rate-limit` is not retried at all: the
cooldown from `rate-limit.js` owns that wait.

`withRetry(fn, { attempts, baseMs, maxMs, jitter, sleep, random, onRetry })` and
`backoffDelay(attempt, …)` are exported for other callers, and `sleep`/`random`
are injectable so tests do not wait. A retry re-sends the same prompt; callers
that must not duplicate a generation can catch the error themselves and skip
`complete()`'s retry by handling transient failures above it.

### Game export budget and gate (W5-25, W5-26, W5-27, W5-28)

`gameExportBudget(result)` summarises validation stats, texture bytes and the
GLB payload; `formatGameBudget` renders it for Game Studio. Game Studio can
build the export without downloading it, and the same budget is returned by a
successful `exportGameHTML`. `gameExportGate(result)` blocks a failed GLB
validation or an over-budget texture set. Warning-only exports call an optional
`confirmWarnings(warnings, budget)` callback before `downloadBlob`; returning
false yields `{ ok: false, cancelled: true }` and writes no file.

### Game export metadata (W5-29)

A standalone game HTML carries a machine-readable
`<script type="application/json" id="tgg-game-manifest">` block describing the
export: manifest format/version, creation time, title, studio and game/project
contract versions, scene counts (collectibles, spawn, fallback floor, character,
player tag, avatar bound), the environment palette and the GLB size/validation
summary. `<` is escaped so a title cannot close the script element.
`buildGameExportManifest` and `manifestScriptTag` live in
`src/game/export-manifest.js`; the manifest is also returned from
`exportGameHTML` so a host can read it without parsing HTML. It describes the
export and does not duplicate scene data.

The `environment` field is the W5-34 environment manifest
(`tgg-environment-manifest` v1) built by `src/game/environment-manifest.js`:
source (format/version/preset), the nine palette colours, lighting intensities,
exposure and sun position, fog/stars/clouds/weather, water presence, probe count
Missing or malformed values are `null`; colours must be `#rrggbb`.

The `collision` field is the W5-35 terrain record: `{ version: 1, terrain: [{
name, version, walkable, size, segments, preset }] }`. Terrain is recognised from
`userData.gameTag === 'terrain'` (set on new terrain) or the older
`userData.terrain` heightfield metadata, so projects saved before the tag still
list their ground. The record is descriptive; the exported controller still
probes the baked meshes by raycast.

Each terrain record also carries `maxSlopeDeg` (W5-36, default 45, clamped
1–89°, overridable through `userData.terrain.maxSlopeDeg`). The exported
controller embeds `slopeDegreesAt`/`withinSlopeLimit` from
`src/game/slope-limits.js`: it samples the floor probe in a cross around the
character and refuses a horizontal step when the local gradient exceeds the
limit. Flat ground measures 0°, a 45° ramp measures 45°.

Capsule collision (W5-37) is embedded from `src/game/capsule-collision.js`.
After the GLB loads, boxes are built for every mesh taller than the step height,
excluding the terrain names the manifest lists; a mesh shorter than a step is
walkable and ignored. Movement resolves X and Z separately against the boxes
expanded by the 0.34 m capsule radius and 1.38 m height, so a wall blocks one
axis while the character slides along the other. There is no vertical capsule
resolution: floors remain the surface probe's job.

### Diagnostics report (W4-30)

`integrationDiagnosticsReport({ extra, health, maxChars })` returns the JSON
text behind the Settings **Copy report** / **Download report** actions:
`reportVersion` (1), `app`, `at`, the full health report under `integration`,
the bounded session log and the caller's context. Caller keys named like a
credential (`key`, `apiKey`, `token`, `secret`, `password`, `authorization`,
`credential`) are replaced with `[redacted]` recursively, including inside
arrays and nested objects.

The document is bounded to `maxChars` (64 KiB by default) by dropping the oldest
log events and reporting `eventsTruncated`. If the health report alone exceeds
the budget, the result keeps the status, counts and issues, drops all events and
sets `oversized: true`, so a report is never silently cut mid-JSON.

## Verification

```bash
node --test test/integration-contract.test.js test/integration-adapters.test.js
node --test test/game-export.test.js test/camera-occlusion.test.js
```

The contract test checks the manifest versions against the real format constants,
unique service IDs, every listed module and exported function. The adapter test
round-trips a real document for every service through JSON, applies material,
shader, character, animation and film documents, transfers GLB bytes, imports a
mixed-validity library pack, and confirms malformed/future documents are
rejected before mutation. `adapterCoverage()` keeps the manifest and adapter
registry in sync.

## Lighting preset document (W3-32…W3-36)

A lighting rig travels as `tgg-lighting-preset` version 1:

```json
{ "format": "tgg-lighting-preset", "version": 1, "preset": "threePoint",
  "label": "Three-point", "lights": [ { "type": "directional", "name": "Key Light",
  "position": [4.5, 7, 4], "intensity": 2.6, "color": "#fff1d6" } ] }
```

`validateLightingPreset` checks the format/version, the eight-light cap, light
types from `LIGHT_TYPES`, three-number positions, numeric intensities and
`#rrggbb` colours before anything is created. `buildLightingPresetLights` builds
through the caller's `createLight` (defaulting to the studio factory) and never
adds lights to the scene. `saveLightingPreset` ignores non-light objects and
serialises only lights made by `createLight` (they carry
`userData.light.type`). The three built-ins are `threePoint`, `neon` and
`outdoor`; a custom document is labelled `custom`.

## Game movement tuning (W5-39/W5-40)

The standalone game embeds `JUMP_BUFFER_MS = 120` and `COYOTE_MS = 100`.
Pressing Space or the mobile jump button only records `performance.now()` in
`jumpQueuedAt`; the controller jumps when a press is at most 120 ms old and the
player is either grounded or left the ground at most 100 ms ago. Both windows
are inclusive at the boundary and are pure, unit-tested helpers.

## Integration panel summary (W4-31)

`integrationPanelSummary({ bridge, health, queueSize })` returns the health
status, handshake state, service/format counts, host name/version/capability
count, host globals, at most four notes and the sync-queue length. Text is
clamped to 120 characters and the panel refreshes on `tgg:bridge-handshake`,
`tgg:sync-acked` and `tgg:bridge-export`, removing those listeners when the
Settings modal closes.

## Secrets-boundary audit (W4-32)

`auditSecretsBoundary({ project, diagnostics, ... })` accepts any exported
documents (strings or parsed JSON) and returns `{ ok, status, scanned,
findings }`. It flags Google-style, `sk-`-style and bearer values, plus
non-empty fields whose normalised name is `apikey`, `api_key`, `token`,
`secret`, `password`, `passphrase`, `authorization`, `credential` or
`credentials`. Findings carry only the document location and a reason — never
the matched value. It does not read the live provider key or inspect network
traffic.

## Game lighting preset (W5-43)

`gameLightingRig(environment)` maps the project environment to a studio rig:
`studio` → `threePoint`, `cityNight` and `club` → `neon`, and outdoor presets
(`desertDusk`, `forest`, `saltFlats`, `snow`, `ocean`) → `outdoor`. The exporter
embeds the chosen light specs (type, name, colour, intensity, position, ground
colour, distance) as a JSON array, builds each light with the matching three.js
class, and the game manifest records `lighting: { preset, label, lights }`.

## Recent projects and autosave backup (W1-03/W1-06)

`tggcu:recent-projects:v1` stores at most eight `{ name, at, mode, objects }`
entries, deduplicated by case-insensitive name; it is only an index and never
holds a project document. `tggcu:autosave:backup:v1` holds the previous autosave,
written best-effort before each new save. A read prefers the current autosave and
falls back to the backup when the current one is missing.

## Feature flags (W4-33)

`tggcu:feature-flags:v1` stores boolean overrides. `featureFlags()` merges them
over defaults: `bridgeAssetDiscovery` and `offlineSyncQueue` default on;
`remoteAssets`, `telemetry` and `diagnosticsOverlay` default off. Unknown ids are
refused by `setFeatureFlag` and read as disabled. `resetFeatureFlags` clears the
overrides; malformed or non-boolean stored values fall back to defaults.

## Autosave backup ordering (W1-06 follow-up)

The current document is written first; the previous document is copied into
`tggcu:autosave:backup:v1` afterwards, best-effort. If the current save fails,
the backup slot is removed and the save retried once. A failed backup write
therefore cannot block a successful save.

## Step-down smoothing (W5-38)

The exported controller eases a grounded walk down a drop of at most the step
height at `STEP_DOWN_RATE = 20` per second; drops larger than the step height
remain falls and jumps are unaffected. Only the standalone game uses it.

## User scoping (W4-22)

Documents can carry `owner: { version: 1, id }`. `normaliseUserId` accepts
`[a-z0-9][a-z0-9_-]{1,63}` and maps empty input to the explicit `local` scope;
invalid ids return null. `scopedStorageKey(base, id)` appends `:user:<id>` and
`assertDocumentOwner` accepts a matching or absent owner, refusing another
scope. Auth is not implemented; this is the contract a host would enforce.

## Telemetry (W4-44)

Telemetry is off unless the `telemetry` feature flag is on. Only `app.boot`,
`game.start`, `game.export`, `export.failed` and `import.rejected` can be
built; private-looking property keys (email, name, path, url, token, key, secret,
user) are dropped and strings are capped at 48 characters. Nothing is sent.

## Water collision metadata (W5-42)

`collision.water` carries `{ version: 1, enabled, height, opacity }`. Disabled
water reports null height/opacity; an enabled plane rounds height to three
decimals and clamps opacity to 0–1.

## Catalog, provenance and network (W1-28, W1-30, W1-31, W1-38, W1-40, W1-47, W4-36)

The library filters loaded assets by kind, query and tag, then sorts by newest,
oldest, name or kind; tags are normalised and repeated values collapse. The
catalog renders eight assets per page with clamped Previous/Next controls and a
visible range such as `1–8 of 13`. Filters run locally so the UI can distinguish
an empty library from a no-match search; the no-match state offers Clear
filters. A failed IndexedDB read shows a standing error panel and a Retry
action, and the error toast carries the same one-click Retry. Missing or broken
thumbnails fall back to a kind glyph (or the asset's initial). Cards can rename
an asset, edit its comma-separated tags or duplicate it under a unique copy
name. The meta row estimates stored library bytes and reports the browser origin
usage/quota. Saved assets carry
`provenance: { version: 1, source, studioVersion, projectName, createdAt }` and
cards show the source/project. The shell shows Online/Offline beside the save
status; offline means local editing only, not a cloud queue.

Settings → Studio stores an undo-history depth of 10, 24, 50 or 100 steps,
clamped to 5–100; lowering it trims the oldest past and future snapshots and the
choice is saved with device preferences.

## Project provenance (W4-37)

Project documents now carry `provenance: { version: 1, source, studioVersion,
projectName, createdAt }` at the document root. Studio projects are stamped on
creation, imports without provenance are stamped as `imported`, and both
serialization and apply preserve a valid record. Asset provenance remains a
separate library concept.

## Renderer, motion blur and game config (W1-22, W3-40, W5-12, W5-19)

Settings → Diagnostics → Renderer report summarises WebGL level, texture and
uniform limits, anisotropy, float textures and GPU strings. Motion blur adds an
AfterimagePass to the shared composer and is off by default; bloom or motion
blur keeps the composer active. Orbit under motion showed visible trails with
the effect on and none with it off. Game Studio stores a clamped 0.3–4 m pickup
radius on `app.project.game.pickupRadius`; the manifest records it as
`scene.pickupRadius` and exported games use it for collection. Exported games
toggle a diagnostics panel with H and record `hud.diagnosticsKey` in the
manifest; the panel updates position and frame stats while open.

## Collectible respawn, prompts and game quality (W5-14, W5-16, W5-24)

Starting Play resets every authored pickup visible, so a previous run's
collected signals return. While playing, the nearest visible signal within twice
the pickup radius is reported with its distance; the standalone game renders the
same prompt. A standalone game chooses its renderer profile at load time:
coarse pointers or widths under 760 px use 1.25× pixel ratio with no antialias
or shadow pass, while desktop keeps 2× antialiased shadows.

## Game controls, records and audio (W5-22, W5-23, W5-44, W5-45)

Touch input is shaped once with a 0.12 centre deadzone, analog strength and
sprint above 0.86; a standard gamepad uses the left stick, A or Y to jump, and
B, RT or L3 to run. Play polls gamepads each frame and the
exported game carries the same mapping. Best scores live in
`tggcu:game:best:v1` keyed by project id and appear in Game Studio and the
exported HUD and win screen. Jump, pickup and win cues are synthesized through
WebAudio; Game settings → Sound cues stores `sound` on the project and the
exported pause menu exposes the same switch. No audio request is made while
sound is off.

## Spawn, pause and game feedback (W5-08, W5-09, W5-10, W5-11, W5-13, W5-20, W5-21, W5-32, W5-33, W5-46)

Game Studio stores up to eight named points on `app.project.game.spawns` with
`spawnIndex` selecting the active one; legacy `game.spawn` documents are read as
a single `Spawn 1` fallback. A helper-only ring/beam marks the active
point and the exporter starts the game there instead of using the first
character. Studio controls can set the active point from the selection or view
target, add, rename, remove, clear and select points. Helpers are skipped by
project serialization, GLB export and viewport picking. In studio Play, P
freezes the simulation clock; the exported game binds Escape/KeyP, shows a pause
overlay with Resume and ignores movement while paused. Studio and exported
pickup collection compare `pickupDistance` in all three axes. Exported games
show a branded loading overlay until GLB parsing finishes, then fade it out. A
parse failure, synchronous throw or a load exceeding 15 seconds shows a titled
error overlay with Retry and Continue; Continue runs the fallback world without
applying a late scene.

Game settings live on `app.project.game.settings`: a clamped 0.4–2 look
sensitivity and control-hint visibility. Play uses them immediately; the
export bakes them into `GAME_SETTINGS` and exposes both in the pause card.

In Play, C saves an in-run checkpoint (position, score, collected items and
elapsed time) and R restores it; the exported game binds the same keys. Leaving
Play clears the checkpoint. Both controllers probe walkable scene geometry; a
step off it is a real fall, and crossing 25 m below the spawn returns the avatar
to the active point. Empty or failed scene loads keep the fallback floor. The
studio HUD and exported win card report score, signals and elapsed time with
restart and continue/return actions.

Download helpers now fail closed: a browser that refuses the anchor click returns
`{ok:false, message}`, and project, image, atlas, diagnostics and library
actions show that message instead of reporting a successful export. Bulk library
deletion always downloads a `tgg-asset-library` backup and then requires an
explicit confirmation before clearing; there is no backup-free path, and a
failed download, missing confirmation, decline or thrown prompt leaves every
asset intact. Project exports return their
integrity manifest, and the success toast shows the leading SHA-256 characters.
Stored settings pass through `migrateStorageJSON`, which stamps unversioned
records at the current schema and runs only missing migrations before writing
the upgraded record back.

Mocap diagnostics report camera capture, secure context, WebGL and WebAssembly
separately, so an unavailable camera is not confused with a broken renderer;
the pose/face model URLs stay in `models` without false checkmarks. Recording
diagnostics report MediaRecorder, canvas stream capture and each candidate WebM
codec, and select the first supported MIME type. Both reports appear in the
Diagnostics modal and are included in the downloadable integration report.

Particle effects now expose an `emission` parameter (0–3) alongside opacity.
Both are keyable VFX timeline channels: they drive `uEmission` and `uOpacity`
during playback, serialise with the effect, and apply together when the
playhead seeks or the clip advances.

Live shader-graph materials accept `shader:opacity` and `shader:time` tracks,
which write `uOpacity` and `uTime` through the same sampler. A selected graph
mesh exposes a `SHADER` key control in the timeline for creating and removing
those tracks. Camera `position` and `target` channels use the same sampler and
a `CAMERA` key control, driving the editor camera and orbit target during
playback. Camera shake is a clip-level toggle in the same control: deterministic
seeded offsets ride on the sampled camera pose and are restored before each
sample, so repeated seeks do not accumulate movement. Environment preset changes
ease over 450 ms by default: colours,
numeric fields and sun position blend before the final preset is committed,
while direct environment edits stay immediate.

## FreeBuff host contract

`src/integrations/freebuff-contract.js` defines bound requests and replies for
host capabilities, asset picking and project save/open. Every message carries a
request id and protocol version; capability and result readers reject a
mismatched request id, unknown protocol version, missing host identity and
malformed asset/project fields. `readFreebuffCapabilities` returns a
`supported` map for `asset-picker`, `save`, `open`, `project`, `assets`,
`render` and `audio`.

`src/integrations/release-audit.js` runs the nine release probes (manifest,
adapters, bridge schema, handshake, health, capabilities, picker, save/open and
sync queue) with injected probes so the same report runs in tests, diagnostics
and the release checklist. The browser run is **9/9 ready**.

## Film and post-production

Film shots persist versions, transitions (`cut`, `fade`, `whip`), templates and a
validated export manifest. `scrubFilm(time)` resolves the active shot and
outgoing transition and previews the camera; it imports `previewShotCamera` from
`storyboard.js` (a missing import found during browser verification was fixed).
The VFX composer uses a real `BokehPass` and colour-grade `ShaderPass`; LUTs are
parsed from `.cube`, uploaded as a tiled `DataTexture` and cleared through the
same composer. Render layers and alpha export are separate helpers in
`src/vfx/render-layers.js`.

The game exporter embeds typed collectibles and a moving-platform setup. The
standalone HTML now has two paths: pinned CDN modules (esm.sh → jsdelivr fallback)
or an offline file that embeds `public/game-runtime.js` and the scene GLB. The
offline path is the release path; it was loaded with both CDNs blocked and ran
without network requests. The CDN path was also loaded with the primary esm.sh
origin blocked: jsdelivr supplied the pinned Three and GLTFLoader modules and the
game ran without errors. A touch-enabled 390×844 test context showed the
joystick and moved the avatar 1.96 m with a real touch drag.

## Current limitations

- The bridge handshake identifies the host but carries no authentication or
  signature. A production host must validate origin and payloads.
- Remote sync, hosted authentication and user-scoped storage are not part of the
  current contract. The manifest is local and descriptive.
- Physical-camera mocap retry needs camera hardware; only the retry policy is
  exercised in tests.
- Mobile testing uses a touch-enabled browser context, not a physical device.
- Offline sync queues and API rate limiting are implemented; they are local-only
  and do not imply a remote service.
