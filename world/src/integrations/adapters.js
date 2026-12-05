/**
 * Service adapters — the transport layer between studio modules and hosts.
 *
 * Every document service in the integration manifest has an adapter with the
 * same three jobs: validate the payload, wrap it in its versioned document, and
 * read it back. Adapters never touch the scene or IndexedDB, so a host can use
 * them in a worker or a Node build and the studio can use the same code path in
 * the browser. Applying a decoded document is a separate, explicit step.
 */
import {
  ANIMATION_FORMAT,
  ANIMATION_VERSION,
  ASSET_LIBRARY_FORMAT,
  ASSET_LIBRARY_VERSION,
  CHARACTER_FORMAT,
  CHARACTER_VERSION,
  FILM_FORMAT,
  FILM_VERSION,
  GAME_EXPORT_FORMAT,
  GAME_EXPORT_VERSION,
  GLB_FORMAT,
  GLB_VERSION,
  LIBRARY_ASSET_FORMAT,
  LIBRARY_ASSET_VERSION,
  PROJECT_FORMAT,
  PROJECT_VERSION,
} from '../core/contracts.js';
import { projectFormatError } from '../core/project.js';
import { validateLibraryItem, validateLibraryPack } from '../assets/pack.js';
import { validateMaterialAsset } from '../create/material-assets.js';
import { validateShaderGraphAsset } from '../vfx/shader-graph.js';
import { validateEffectAsset, validateLightRig } from '../vfx/effect-assets.js';
import { createCharacterDocument, validateCharacterDocument } from '../character/asset.js';
import { validateClip } from '../anim/timeline.js';
import { INTEGRATION_MANIFEST } from './manifest.js';

const GLB_MAGIC = 0x46546c67; // 'glTF' little-endian

function clonePlain(value) {
  if (value == null) return value;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function fail(service, message, errors = []) {
  return { ok: false, service, message, errors: errors.length ? errors : [message] };
}

export function bytesToBase64(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (typeof btoa === 'function') {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export function base64ToBytes(text) {
  if (typeof text !== 'string' || !text.length) return null;
  if (typeof atob === 'function') {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  return new Uint8Array(Buffer.from(text, 'base64'));
}

function glbBytes(document) {
  if (!document) return null;
  if (document.bytes instanceof Uint8Array) return document.bytes;
  if (document.bytes instanceof ArrayBuffer) return new Uint8Array(document.bytes);
  if (document.encoding === 'base64' || typeof document.data === 'string') {
    return base64ToBytes(document.data);
  }
  return null;
}

function validateGlbDocument(document) {
  const bytes = glbBytes(document);
  if (!bytes || bytes.length < 12) {
    return { ok: false, errors: ['A GLB document needs base64 payload bytes with a GLB header.'] };
  }
  const header = new DataView(bytes.buffer, bytes.byteOffset, 12);
  if (header.getUint32(0, true) !== GLB_MAGIC) {
    return { ok: false, errors: ['The GLB payload does not start with the glTF magic value.'] };
  }
  if (header.getUint32(4, true) !== 2) {
    return { ok: false, errors: ['Only glTF 2.0 binary payloads are supported.'] };
  }
  return { ok: true, errors: [] };
}

function clipFrom(payload) {
  if (!payload) return null;
  if (payload.format === ANIMATION_FORMAT) return payload.clip;
  if (payload.clip) return payload.clip;
  return payload;
}

function validateAnimationDocument(payload) {
  const clip = clipFrom(payload);
  if (!clip) return { ok: false, errors: ['This is not a TGG animation document.'] };
  return validateClip(clip);
}

function validateFilmDocument(payload) {
  const film = payload?.format === FILM_FORMAT ? payload.film : payload?.film || payload;
  if (!film || typeof film !== 'object') return { ok: false, errors: ['This is not a TGG film document.'] };
  const errors = [];
  if (!Array.isArray(film.shots)) errors.push('A film needs a shots array.');
  if (film.fps != null && (!Number.isFinite(Number(film.fps)) || Number(film.fps) <= 0)) {
    errors.push('Film fps must be a positive number.');
  }
  (film.shots || []).forEach((shot, index) => {
    if (!Number.isFinite(Number(shot?.duration)) || Number(shot.duration) <= 0) {
      errors.push(`Shot ${index + 1} needs a positive duration.`);
    }
  });
  return { ok: errors.length === 0, errors };
}

function validateGameExportDocument(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') return { ok: false, errors: ['This is not a TGG game export document.'] };
  if (typeof payload.filename !== 'string' || !payload.filename) errors.push('Game export needs a filename.');
  const size = Number(payload.byteSize ?? payload.size);
  if (!Number.isFinite(size) || size <= 0) errors.push('Game export needs a positive byte size.');
  if (payload.spawn != null && (!Array.isArray(payload.spawn) || payload.spawn.length !== 3)) {
    errors.push('Game export spawn must be three coordinates.');
  }
  return { ok: errors.length === 0, errors };
}

const registry = new Map();
const byFormat = new Map();
// format → (source version → migrate(document)). W4-20/W4-21.
const migrations = new Map();

function defineAdapter(definition) {
  const adapter = Object.freeze({ ...definition });
  registry.set(adapter.id, adapter);
  byFormat.set(adapter.format, adapter);
  return adapter;
}

defineAdapter({
  id: 'project',
  label: 'Project',
  format: PROJECT_FORMAT,
  version: PROJECT_VERSION,
  mediaType: 'application/json',
  validate: (document) => {
    const error = projectFormatError(document);
    return { ok: !error, errors: error ? [error] : [] };
  },
  toDocument: (project) => ({ ...clonePlain(project), format: PROJECT_FORMAT, version: project.version ?? PROJECT_VERSION }),
});

defineAdapter({
  id: 'asset-library',
  label: 'Asset library pack',
  format: ASSET_LIBRARY_FORMAT,
  version: ASSET_LIBRARY_VERSION,
  mediaType: 'application/json',
  validate: validateLibraryPack,
  toDocument: (pack) => ({
    ...clonePlain(pack),
    format: ASSET_LIBRARY_FORMAT,
    version: pack.version ?? ASSET_LIBRARY_VERSION,
  }),
});

defineAdapter({
  id: 'asset-library-item',
  label: 'Library asset',
  format: LIBRARY_ASSET_FORMAT,
  version: LIBRARY_ASSET_VERSION,
  mediaType: 'application/json',
  validate: (item) => validateLibraryItem(item),
  toDocument: (item) => ({
    format: LIBRARY_ASSET_FORMAT,
    version: LIBRARY_ASSET_VERSION,
    kind: item.kind,
    name: item.name,
    payload: clonePlain(item.payload),
    thumb: item.thumb ?? null,
    tags: Array.isArray(item.tags) ? [...item.tags] : [],
    createdAt: item.createdAt || Date.now(),
  }),
});

defineAdapter({
  id: 'glb',
  label: 'glTF binary',
  format: GLB_FORMAT,
  version: GLB_VERSION,
  mediaType: 'model/gltf-binary',
  validate: validateGlbDocument,
  toDocument: (payload) => {
    if (payload?.format === GLB_FORMAT) return clonePlain(payload);
    const bytes = glbBytes(payload);
    return {
      format: GLB_FORMAT,
      version: GLB_VERSION,
      name: payload?.name || 'tgg-scene.glb',
      encoding: 'base64',
      data: bytesToBase64(bytes),
      byteLength: bytes.length,
    };
  },
  read: (document) => ({ bytes: glbBytes(document), name: document.name || 'tgg-scene.glb' }),
});

defineAdapter({
  id: 'material',
  label: 'Material asset',
  format: 'tgg-material',
  version: 1,
  mediaType: 'application/json',
  validate: (payload) => validateMaterialAsset(payload),
  toDocument: (payload) => ({
    ...clonePlain(payload),
    format: 'tgg-material',
    version: payload.version ?? 1,
    name: payload.name || payload.material?.name || 'Material',
  }),
});

defineAdapter({
  id: 'shader-graph',
  label: 'Shader graph asset',
  format: 'tgg-shader-graph',
  version: 1,
  mediaType: 'application/json',
  validate: (payload) => validateShaderGraphAsset(payload),
  toDocument: (payload) => ({
    ...clonePlain(payload),
    format: 'tgg-shader-graph',
    version: payload.version ?? 1,
    name: payload.name || payload.graph?.name || 'Shader Graph',
  }),
});

defineAdapter({
  id: 'effect',
  label: 'Visual effect asset',
  format: 'tgg-effect',
  version: 1,
  mediaType: 'application/json',
  validate: (payload) => validateEffectAsset(payload),
  toDocument: (payload) => ({
    ...clonePlain(payload),
    format: 'tgg-effect',
    version: payload.version ?? 1,
    name: payload.name || 'Effect',
  }),
});

defineAdapter({
  id: 'lighting',
  label: 'Light rig',
  format: 'tgg-light-rig',
  version: 1,
  mediaType: 'application/json',
  validate: (payload) => validateLightRig(payload),
  toDocument: (payload) => ({
    ...clonePlain(payload),
    format: 'tgg-light-rig',
    version: payload.version ?? 1,
    name: payload.name || 'Light Rig',
  }),
});

defineAdapter({
  id: 'character',
  label: 'Character',
  format: CHARACTER_FORMAT,
  version: CHARACTER_VERSION,
  mediaType: 'application/json',
  validate: (payload) => validateCharacterDocument(payload),
  toDocument: (payload) => {
    const source = payload?.format === CHARACTER_FORMAT ? payload : createCharacterDocument(payload).document;
    if (!source) return null;
    return { ...clonePlain(source), format: CHARACTER_FORMAT, version: source.version ?? CHARACTER_VERSION };
  },
});

defineAdapter({
  id: 'animation',
  label: 'Animation clip',
  format: ANIMATION_FORMAT,
  version: ANIMATION_VERSION,
  mediaType: 'application/json',
  validate: validateAnimationDocument,
  toDocument: (payload) => {
    const clip = clonePlain(clipFrom(payload));
    return {
      format: ANIMATION_FORMAT,
      version: ANIMATION_VERSION,
      name: payload?.name || clip?.name || 'Animation Clip',
      clip,
    };
  },
  read: (document) => document.clip,
});

defineAdapter({
  id: 'film',
  label: 'Film',
  format: FILM_FORMAT,
  version: FILM_VERSION,
  mediaType: 'application/json',
  validate: validateFilmDocument,
  toDocument: (payload) => {
    const film = clonePlain(payload?.format === FILM_FORMAT ? payload.film : payload?.film || payload);
    return {
      format: FILM_FORMAT,
      version: FILM_VERSION,
      name: payload?.name || film?.title || 'Film',
      film,
    };
  },
  read: (document) => document.film,
});

defineAdapter({
  id: 'game-export',
  label: 'Game export',
  format: GAME_EXPORT_FORMAT,
  version: GAME_EXPORT_VERSION,
  mediaType: 'application/json',
  validate: validateGameExportDocument,
  toDocument: (payload) => ({
    format: GAME_EXPORT_FORMAT,
    version: GAME_EXPORT_VERSION,
    name: payload.name || payload.title || payload.filename,
    filename: payload.filename,
    byteSize: Number(payload.byteSize ?? payload.size),
    pickups: Number(payload.pickups ?? 0),
    spawn: payload.spawn || null,
    fallbackY: payload.fallbackY ?? null,
    warnings: Array.isArray(payload.warnings) ? [...payload.warnings] : [],
    validation: payload.validation?.ok ?? null,
    generatedAt: payload.generatedAt || Date.now(),
  }),
});

function migrationMap(format) {
  if (!migrations.has(format)) migrations.set(format, new Map());
  return migrations.get(format);
}

/**
 * Register a document migration for a format. The migration receives a copy of
 * the document and must return a full document with a higher `version`; import
 * applies migrations in order until the adapter's current version.
 */
export function registerDocumentMigration(format, fromVersion, migrate) {
  if (!byFormat.has(format)) throw new Error(`Unknown document format “${format}”.`);
  if (!Number.isInteger(fromVersion) || fromVersion < 0) {
    throw new Error('A document migration needs a non-negative integer source version.');
  }
  if (typeof migrate !== 'function') throw new Error('A document migration needs a function.');
  migrationMap(format).set(fromVersion, migrate);
  return true;
}

/** Registered source versions for a format, ascending. */
export function documentMigrations(format) {
  return [...(migrations.get(format)?.keys() || [])].sort((a, b) => a - b);
}

function runDocumentMigrations(document, adapter) {
  const from = Number(document.version ?? adapter.version);
  if (!Number.isInteger(from) || from >= adapter.version) return { ok: true, document, applied: [] };
  const plan = migrationMap(adapter.format);
  const applied = [];
  let next = document;
  let version = from;
  while (version < adapter.version) {
    const migrate = plan.get(version);
    if (!migrate) return { ok: false, message: `No ${adapter.label} migration from version ${version}.`, applied };
    let migrated;
    try {
      migrated = migrate(clonePlain(next));
    } catch (error) {
      return { ok: false, message: `${adapter.label} migration from version ${version} failed: ${error.message || error}`, applied };
    }
    if (!migrated || typeof migrated !== 'object' || Array.isArray(migrated)) {
      return { ok: false, message: `The ${adapter.label} migration from version ${version} returned no document.`, applied };
    }
    const upgraded = Number(migrated.version ?? version);
    if (!Number.isInteger(upgraded) || upgraded <= version) {
      return { ok: false, message: `The ${adapter.label} migration from version ${version} did not advance the version.`, applied };
    }
    next = migrated;
    applied.push(version);
    version = upgraded;
  }
  return { ok: true, document: next, applied };
}

// Legacy documents (no format/version) upgrade in one step to the current
// project and asset-library contracts.
registerDocumentMigration(PROJECT_FORMAT, 0, (project) => ({
  ...project,
  format: PROJECT_FORMAT,
  version: PROJECT_VERSION,
  name: project.name || 'Recovered Project',
  objects: Array.isArray(project.objects) ? project.objects : [],
  clips: Array.isArray(project.clips) ? project.clips : [],
}));

registerDocumentMigration(ASSET_LIBRARY_FORMAT, 0, (pack) => ({
  ...pack,
  format: ASSET_LIBRARY_FORMAT,
  version: ASSET_LIBRARY_VERSION,
  assets: Array.isArray(pack.assets) ? pack.assets : [],
}));

export const SERVICE_ADAPTERS = registry;

export function adapterForFormat(format) {
  return byFormat.get(format) || null;
}

export function listAdapters() {
  return [...registry.values()].map((adapter) => ({
    id: adapter.id,
    label: adapter.label,
    format: adapter.format,
    version: adapter.version,
    mediaType: adapter.mediaType,
  }));
}

/**
 * Version policy: numeric formats accept missing versions as version 1 and
 * reject anything newer; string versions (glTF 2.0) must match exactly.
 */
export function documentVersionError(adapter, version) {
  if (typeof adapter.version === 'string') {
    if (version != null && String(version) !== adapter.version) {
      return `This ${adapter.label} uses version ${version}; this studio supports ${adapter.version}.`;
    }
    return null;
  }
  const value = Number(version ?? adapter.version);
  if (!Number.isInteger(value) || value < 1) return `Unsupported ${adapter.label} version "${version}".`;
  if (value > adapter.version) {
    return `This ${adapter.label} uses version ${value}; this studio supports version ${adapter.version}.`;
  }
  return null;
}

export function exportDocument(serviceId, payload, { name } = {}) {
  const adapter = registry.get(serviceId) || byFormat.get(serviceId);
  if (!adapter) return fail(String(serviceId), `Unknown integration service "${serviceId}".`);
  const check = adapter.validate(payload);
  if (!check.ok) return fail(adapter.id, check.errors[0] || `${adapter.label} is invalid.`, check.errors);
  const document = adapter.toDocument(payload);
  if (!document) return fail(adapter.id, `${adapter.label} could not be serialized.`);
  if (name && adapter.format !== GLB_FORMAT) document.name = name;
  const versionError = documentVersionError(adapter, document.version);
  if (versionError) return fail(adapter.id, versionError);
  return {
    ok: true,
    service: adapter.id,
    format: adapter.format,
    version: document.version,
    mediaType: adapter.mediaType,
    name: document.name || '',
    document,
    payload: adapter.read ? adapter.read(document) : document,
    size: JSON.stringify(document).length,
  };
}

export function importDocument(input) {
  let document = input;
  if (typeof input === 'string') {
    try {
      document = JSON.parse(input);
    } catch {
      return fail('document', 'The document is not valid JSON.');
    }
  }
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    return fail('document', 'The document is not a TGG integration object.');
  }
  const adapter = byFormat.get(document.format);
  if (!adapter) {
    return fail('document', `Unrecognised TGG document format "${document.format || 'missing'}".`);
  }
  // Never accept a newer document; older ones must migrate forward first.
  if (typeof adapter.version === 'number' && Number(document.version ?? adapter.version) > adapter.version) {
    return fail(adapter.id, documentVersionError(adapter, document.version));
  }
  const migrated = runDocumentMigrations(document, adapter);
  if (!migrated.ok) return fail(adapter.id, migrated.message);
  document = migrated.document;
  const versionError = documentVersionError(adapter, document.version);
  if (versionError) return fail(adapter.id, versionError);
  const check = adapter.validate(document);
  if (!check.ok) return fail(adapter.id, check.errors[0] || `${adapter.label} is invalid.`, check.errors);
  return {
    ok: true,
    service: adapter.id,
    format: adapter.format,
    version: document.version ?? adapter.version,
    mediaType: adapter.mediaType,
    name: document.name || '',
    migrations: migrated.applied,
    document,
    payload: adapter.read ? adapter.read(document) : document,
  };
}

/** Clone through JSON exactly as a file transfer would. */
export function transferDocument(serviceId, payload, options) {
  const exported = exportDocument(serviceId, payload, options);
  if (!exported.ok) return exported;
  const text = JSON.stringify(exported.document);
  const imported = importDocument(text);
  if (!imported.ok) return imported;
  return { ...exported, text, restored: imported };
}

/**
 * Map a decoded single-asset document to a shared-library entry. Projects,
 * library packs and GLB payloads are intentionally excluded: they have their
 * own import paths.
 */
export function documentToLibraryAsset(input) {
  const imported = input && (typeof input === 'string' || input.format) ? importDocument(input) : null;
  if (!imported?.ok) return fail('asset-library', imported?.message || 'That document could not be read.');
  const document = imported.document;
  const entry = (kind, payload, name) => ({
    ok: true,
    asset: { kind, name: name || document.name || imported.service, payload, tags: ['imported', imported.service] },
  });
  switch (imported.service) {
    case 'asset-library-item':
      return {
        ok: true,
        asset: {
          kind: document.kind,
          name: document.name,
          payload: document.payload,
          tags: ['imported', 'library-asset', ...(Array.isArray(document.tags) ? document.tags : [])],
        },
      };
    case 'material':
      return entry('material', document);
    case 'shader-graph':
      return entry('shader', document);
    case 'effect':
      return entry('effect', document);
    case 'lighting':
      return entry('light-rig', document);
    case 'character':
      return entry('character', document);
    case 'animation':
      return entry('clip', document.clip, document.name || document.clip?.name);
    case 'film':
      return entry('film', document.film, document.name || document.film?.title);
    default:
      return fail(
        imported.service,
        `${imported.service} documents are not single library assets; import the project, pack or model directly.`,
      );
  }
}

/**
 * Every document service in the manifest must have an adapter, and every
 * adapter must be discoverable from the manifest (the library-item adapter is
 * a documented sub-document of the asset-library service).
 */
export function adapterCoverage(services = INTEGRATION_MANIFEST.services) {
  const problems = [];
  const ids = new Set(services.map((service) => service.id));
  services.forEach((service) => {
    if (service.id === 'bridge') return;
    if (!registry.has(service.id)) problems.push(`No adapter for manifest service "${service.id}".`);
  });
  registry.forEach((adapter) => {
    if (!ids.has(adapter.id) && adapter.id !== 'asset-library-item') {
      problems.push(`Adapter "${adapter.id}" is not declared in the manifest.`);
    }
  });
  return { ok: problems.length === 0, problems };
}
