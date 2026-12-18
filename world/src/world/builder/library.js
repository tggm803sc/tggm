/**
 * TGG 3D World Builder — shared asset library.
 *
 * One versioned record type for everything the Builder can make: avatars,
 * humanoids, props, environments, materials, rigs, animations, images and
 * scenes. The contract in `docs/TGG-3D-WORLD-BUILDER.md` asks for a single
 * asset schema rather than a format per department, and for versioned copies
 * instead of silent overwrites — those two rules are what this module enforces.
 *
 * Pure by design: no three.js, no DOM, no ambient storage. A caller injects a
 * `storage` object (`getItem`/`setItem`) when it wants persistence, so the
 * library can be built, versioned and tested without a browser.
 *
 * Nothing here touches a career save. `worldHandoff()` is the only door out,
 * and it refuses any asset the user has not explicitly approved for TGG World.
 */

export const BUILDER_SCHEMA_VERSION = 1;
export const LIBRARY_FORMAT = 'tgg.world.builder.library.v1';
export const STORAGE_KEY = 'tgg:builder:library:v1';

/** The kinds the shared contract allows. Anything else normalises to `prop`. */
export const ASSET_KINDS = Object.freeze([
  'avatar',
  'humanoid',
  'prop',
  'environment',
  'material',
  'rig',
  'animation',
  'image',
  'scene',
]);

const NAME_LIMIT = 48;
const NOTE_LIMIT = 160;
const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const nowValue = (now) => (Number.isFinite(Number(now)) ? Number(now) : Date.now());

function clampText(value, limit, fallback = '') {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text.slice(0, limit) : fallback;
}

function finiteOr(value, fallback = null) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clone(value) {
  if (value === undefined) return undefined;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      /* fall through to JSON: payloads are plain data by contract */
    }
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return {};
  }
}

function kindOr(raw) {
  return ASSET_KINDS.includes(raw) ? raw : 'prop';
}

function slug(text) {
  return String(text || 'asset')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'asset';
}

/** A small stable hash so a seeded id is the same on every run. */
function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Deterministic when `seed` is supplied, so tests and re-imports can be stable;
 * otherwise the clock plus a counter keeps ids unique within a session.
 */
let idCounter = 0;
function makeId({ name, kind, seed }) {
  if (seed != null) return `asset-${slug(kind)}-${hash32(`${name}:${kind}:${seed}`)}`;
  idCounter += 1;
  return `asset-${slug(kind)}-${Date.now().toString(36)}${idCounter.toString(36)}`;
}

function normaliseProvenance(raw = {}) {
  const source = isObject(raw) ? raw : {};
  return {
    source: clampText(source.source, 120, 'local'),
    creator: clampText(source.creator, 80, 'TGG creator'),
    license: clampText(source.license, 80, 'TGG-owned'),
    tool: clampText(source.tool, 80, 'TGG 3D World Builder'),
    restrictions: clampText(source.restrictions, 160, ''),
    createdAt: finiteOr(source.createdAt, null),
  };
}

function normaliseVersionEntry(raw, fallbackVersion) {
  if (!isObject(raw)) return null;
  return {
    version: Math.max(1, Math.floor(finiteOr(raw.version, fallbackVersion) || fallbackVersion)),
    payload: isObject(raw.payload) ? clone(raw.payload) : {},
    note: clampText(raw.note, NOTE_LIMIT, ''),
    savedAt: finiteOr(raw.savedAt, null),
  };
}

function normaliseRecord(raw, index = 0) {
  if (!isObject(raw)) return null;
  const id = clampText(raw.id, 80, '');
  const kind = kindOr(raw.kind);
  const version = Math.max(1, Math.floor(finiteOr(raw.version, 1)));
  const versions = Array.isArray(raw.versions)
    ? raw.versions.map((entry) => normaliseVersionEntry(entry, version)).filter(Boolean)
    : [];
  return {
    schemaVersion: BUILDER_SCHEMA_VERSION,
    // A record with no id cannot be addressed, so it is given a recovered one
    // rather than dropped: losing a user's asset is worse than losing its name.
    id: id || `asset-recovered-${index + 1}`,
    name: clampText(raw.name, NAME_LIMIT, 'Untitled asset'),
    kind,
    version,
    createdAt: finiteOr(raw.createdAt, null),
    updatedAt: finiteOr(raw.updatedAt, null),
    favorite: raw.favorite === true,
    approvedForWorld: raw.approvedForWorld === true,
    provenance: normaliseProvenance(raw.provenance),
    tags: Array.isArray(raw.tags)
      ? [...new Set(raw.tags.map((tag) => clampText(tag, 24, '')).filter(Boolean))].slice(0, 12)
      : [],
    payload: isObject(raw.payload) ? clone(raw.payload) : {},
    versions,
  };
}

export function emptyLibrary() {
  return { format: LIBRARY_FORMAT, schemaVersion: BUILDER_SCHEMA_VERSION, assets: [] };
}

/** Tolerate anything ever written: JSON text, an array, a wrapped list, junk. */
export function normaliseLibrary(raw) {
  let source = raw;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      source = null;
    }
  }
  const rawAssets = Array.isArray(source)
    ? source
    : isObject(source) && Array.isArray(source.assets)
      ? source.assets
      : [];

  const seen = new Set();
  const assets = [];
  rawAssets.forEach((entry, index) => {
    const record = normaliseRecord(entry, index);
    if (!record) return;
    // Ids are the identity: a duplicate id would make versioning ambiguous.
    let id = record.id;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${record.id}-${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    assets.push({ ...record, id });
  });

  return { format: LIBRARY_FORMAT, schemaVersion: BUILDER_SCHEMA_VERSION, assets };
}

/** A new, unsaved record. Give it to `addAsset` to put it in a library. */
export function makeRecord({ name, kind, provenance, payload, tags } = {}, { now, seed } = {}) {
  const createdAt = nowValue(now);
  return {
    schemaVersion: BUILDER_SCHEMA_VERSION,
    id: makeId({ name, kind: kindOr(kind), seed }),
    name: clampText(name, NAME_LIMIT, 'Untitled asset'),
    kind: kindOr(kind),
    version: 1,
    createdAt,
    updatedAt: createdAt,
    favorite: false,
    approvedForWorld: false,
    provenance: { ...normaliseProvenance(provenance), createdAt },
    tags: Array.isArray(tags) ? tags.map((tag) => clampText(tag, 24, '')).filter(Boolean).slice(0, 12) : [],
    payload: isObject(payload) ? clone(payload) : {},
    versions: [],
  };
}

function withAssets(library, assets) {
  const base = normaliseLibrary(library);
  return { ...base, assets };
}

/** Add a record, giving it a fresh id if the draft collides with a live one. */
export function addAsset(library, draft, { now } = {}) {
  const base = normaliseLibrary(library);
  const record = normaliseRecord(draft);
  if (!record) return { library: base, asset: null };
  const taken = new Set(base.assets.map((asset) => asset.id));
  let id = record.id;
  let suffix = 2;
  while (taken.has(id)) {
    id = `${record.id}-${suffix}`;
    suffix += 1;
  }
  const asset = {
    ...record,
    id,
    createdAt: record.createdAt ?? nowValue(now),
    updatedAt: nowValue(now),
  };
  return { library: withAssets(base, [...base.assets, asset]), asset };
}

/**
 * A new version of an existing asset. The previous payload moves into `versions`
 * so an edit is never an overwrite, and the old payload stays addressable.
 */
export function saveVersion(library, id, payload, note = '', { now } = {}) {
  const base = normaliseLibrary(library);
  const index = base.assets.findIndex((asset) => asset.id === id);
  if (index < 0) return base;
  const previous = base.assets[index];
  const stamp = nowValue(now);
  const history = [
    {
      version: previous.version,
      payload: clone(previous.payload),
      note: clampText(note, NOTE_LIMIT, ''),
      savedAt: stamp,
    },
    ...previous.versions,
  ].slice(0, 20);
  const next = {
    ...previous,
    version: previous.version + 1,
    payload: isObject(payload) ? clone(payload) : clone(previous.payload),
    updatedAt: stamp,
    versions: history,
  };
  const assets = base.assets.slice();
  assets[index] = next;
  return withAssets(base, assets);
}

/** A copy with its own id and version 1: history is never shared between them. */
export function duplicateAsset(library, id, { now, seed } = {}) {
  const base = normaliseLibrary(library);
  const source = base.assets.find((asset) => asset.id === id);
  if (!source) return base;
  const copy = {
    ...source,
    id: makeId({ name: `${source.name} copy`, kind: source.kind, seed: seed ?? `${source.id}:${base.assets.length}` }),
    name: clampText(`${source.name} copy`, NAME_LIMIT, 'Untitled asset'),
    version: 1,
    createdAt: nowValue(now),
    updatedAt: nowValue(now),
    favorite: false,
    approvedForWorld: false,
    payload: clone(source.payload),
    versions: [],
  };
  let unique = copy.id;
  let suffix = 2;
  const taken = new Set(base.assets.map((asset) => asset.id));
  while (taken.has(unique)) {
    unique = `${copy.id}-${suffix}`;
    suffix += 1;
  }
  return withAssets(base, [...base.assets, { ...copy, id: unique }]);
}

function patchAsset(library, id, patch) {
  const base = normaliseLibrary(library);
  const index = base.assets.findIndex((asset) => asset.id === id);
  if (index < 0) return base;
  const assets = base.assets.slice();
  assets[index] = { ...assets[index], ...patch };
  return withAssets(base, assets);
}

export function renameAsset(library, id, name, { now } = {}) {
  const label = clampText(name, NAME_LIMIT, '');
  if (!label) return normaliseLibrary(library);
  return patchAsset(library, id, { name: label, updatedAt: nowValue(now) });
}

export function toggleFavorite(library, id, { now, favorite } = {}) {
  const base = normaliseLibrary(library);
  const asset = base.assets.find((entry) => entry.id === id);
  if (!asset) return base;
  const next = typeof favorite === 'boolean' ? favorite : !asset.favorite;
  return patchAsset(base, id, { favorite: next, updatedAt: nowValue(now) });
}

export function deleteAsset(library, id) {
  const base = normaliseLibrary(library);
  if (!base.assets.some((asset) => asset.id === id)) return base;
  return withAssets(base, base.assets.filter((asset) => asset.id !== id));
}

export function getAsset(library, id) {
  return normaliseLibrary(library).assets.find((asset) => asset.id === id) || null;
}

/** Old versions, newest first. The live payload is on the asset itself. */
export function versionsOf(library, id) {
  const asset = getAsset(library, id);
  return asset ? asset.versions.map((entry) => clone(entry)) : [];
}

/** Search by name, tag, kind or source. Filters combine with AND. */
export function listAssets(library = null, { query = '', kind = null, favorite = null } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  return normaliseLibrary(library)
    .assets.filter((asset) => {
      if (kind && asset.kind !== kind) return false;
      if (favorite != null && asset.favorite !== !!favorite) return false;
      if (!needle) return true;
      const haystack = [asset.name, asset.kind, asset.provenance.source, asset.provenance.license, ...asset.tags]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

/**
 * Approve or revoke an asset for TGG World. Approval is per asset and survives
 * versions, but `worldHandoff` still carries the exact version it was given.
 */
export function approveForWorld(library, id, { approved = true, now } = {}) {
  return patchAsset(library, id, { approvedForWorld: approved === true, updatedAt: nowValue(now) });
}

/**
 * The only route from the library into the game: an approved asset, its exact
 * version and its payload. An unapproved asset answers `null`, so no screen can
 * hand an unvetted mesh to TGG World by accident.
 */
export function worldHandoff(library, id) {
  const asset = getAsset(library, id);
  if (!asset || asset.approvedForWorld !== true) return null;
  return {
    assetId: asset.id,
    version: asset.version,
    kind: asset.kind,
    name: asset.name,
    payload: clone(asset.payload),
  };
}

export function libraryToJSON(library) {
  return JSON.stringify(normaliseLibrary(library));
}

export function libraryFromJSON(text) {
  return normaliseLibrary(text);
}

/** Read through an injected storage object. A broken store reads as empty. */
export function loadLibrary(storage, { key = STORAGE_KEY } = {}) {
  if (!storage || typeof storage.getItem !== 'function') return emptyLibrary();
  try {
    const raw = storage.getItem(key);
    if (!raw) return emptyLibrary();
    return normaliseLibrary(raw);
  } catch {
    return emptyLibrary();
  }
}

/** Write through an injected storage object. Returns whether the write landed. */
export function persistLibrary(storage, library, { key = STORAGE_KEY } = {}) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(key, libraryToJSON(library));
    return true;
  } catch {
    return false;
  }
}
