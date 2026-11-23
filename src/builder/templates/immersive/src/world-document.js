/**
 * __PROJECT_NAME__ — versioned world document contract.
 *
 * This module is intentionally free of Three.js and DOM access so the builder,
 * generated tests and the browser editor all validate the same document.
 */

export const WORLD_FORMAT = 'tgg-world';
export const WORLD_VERSION = 1;
export const WORLD_STORAGE_PREFIX = 'tgg-world:';

export const TERRAIN_PRESETS = Object.freeze({
  'rolling-hills': { label: 'Rolling hills', color: '#31573e', height: 6 },
  valley: { label: 'Valley basin', color: '#3b5137', height: 8 },
  'city-basin': { label: 'City basin', color: '#343c42', height: 5 },
  flat: { label: 'Flat pad', color: '#232b2e', height: 0 },
});

export const WEATHER_OPTIONS = Object.freeze(['clear', 'clouds', 'rain', 'storm']);
export const LIGHTING_PRESETS = Object.freeze(['dawn', 'noon', 'dusk', 'night']);
export const ASSET_KINDS = Object.freeze(['glb', 'gltf', 'texture', 'character', 'audio']);
export const PLACEMENT_KINDS = Object.freeze(['asset', 'building', 'road', 'vehicle', 'character', 'prop']);

const DEFAULT_SEED = 7;
const MAX_PLACEMENTS = 500;
const MAX_ASSETS = 250;

const number = (value, fallback) => {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
};

const integer = (value, fallback, min, max) => Math.round(Math.min(max, Math.max(min, number(value, fallback))));

const clamp = (value, min, max) => Math.min(max, Math.max(min, number(value, min)));

const text = (value, fallback = '', max = 120) => String(value ?? fallback).trim().slice(0, max);

const plain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const timestamp = (value, fallback) => {
  const next = Number(value);
  return Number.isFinite(next) && next >= 0 ? next : fallback;
};

export function worldStorageKey(slug = '__PROJECT_SLUG__') {
  return `${WORLD_STORAGE_PREFIX}${slug}`;
}

export function worldAssetKey(slug = '__PROJECT_SLUG__', assetId = '') {
  return `tgg-world-asset:${slug}:${assetId}`;
}

function assetRef(input, index) {
  const source = plain(input) ? input : {};
  return {
    id: text(source.id, `asset-${index + 1}`, 100),
    kind: ASSET_KINDS.includes(source.kind) ? source.kind : 'glb',
    name: text(source.name, `Asset ${index + 1}`, 160),
    byteLength: integer(source.byteLength, 0, 0, Number.MAX_SAFE_INTEGER),
    hash: text(source.hash, '', 128) || null,
  };
}

function placement(input, index) {
  const source = plain(input) ? input : {};
  return {
    id: text(source.id, `placement-${index + 1}`, 100),
    kind: PLACEMENT_KINDS.includes(source.kind) ? source.kind : 'prop',
    assetId: text(source.assetId, '', 100) || null,
    name: text(source.name, source.kind || 'Prop', 120),
    x: clamp(source.x, -500, 500),
    y: clamp(source.y, -100, 100),
    z: clamp(source.z, -500, 500),
    rotationY: clamp(source.rotationY, -Math.PI * 4, Math.PI * 4),
    scale: clamp(source.scale, 0.01, 100),
    collisionRadius: clamp(source.collisionRadius, 0, 100),
  };
}

/**
 * Fill defaults and clamp ranges without rejecting a document. Importers should
 * call validateWorldDocument first when they need to distinguish bad input.
 */
export function normalizeWorldDocument(input = {}, { now = Date.now() } = {}) {
  const source = plain(input) ? input : {};
  const terrain = plain(source.terrain) ? source.terrain : {};
  const player = plain(source.player) ? source.player : {};
  const lighting = plain(source.lighting) ? source.lighting : {};
  const time = plain(source.time) ? source.time : {};
  const preset = TERRAIN_PRESETS[terrain.preset] ? terrain.preset : 'rolling-hills';
  const defaultHeight = TERRAIN_PRESETS[preset].height;
  // The seed lives on the world and on its terrain block so terrain sampling
  // never has to remember to re-attach it. Both values are kept equal.
  const seed = integer(source.seed ?? terrain.seed, DEFAULT_SEED, 0, 0xffffffff);
  return {
    format: WORLD_FORMAT,
    version: WORLD_VERSION,
    name: text(source.name, 'Untitled world', 80),
    seed,
    createdAt: timestamp(source.createdAt, now),
    updatedAt: timestamp(source.updatedAt, now),
    terrain: {
      preset,
      seed,
      size: integer(terrain.size, 120, 20, 300),
      segments: integer(terrain.segments, 64, 16, 128),
      height: clamp(terrain.height ?? defaultHeight, 0, 40),
    },
    player: {
      x: clamp(player.x, -500, 500),
      z: clamp(player.z, -500, 500),
      yaw: clamp(player.yaw, -Math.PI * 4, Math.PI * 4),
    },
    lighting: {
      preset: LIGHTING_PRESETS.includes(lighting.preset) ? lighting.preset : 'dusk',
      shadows: Boolean(lighting.shadows ?? true),
    },
    time: {
      hour: clamp(time.hour ?? 18, 0, 24),
      speed: clamp(time.speed ?? 1, 0.1, 16),
    },
    weather: WEATHER_OPTIONS.includes(source.weather) ? source.weather : 'clear',
    placements: Array.isArray(source.placements)
      ? source.placements.slice(0, MAX_PLACEMENTS).map(placement)
      : [],
    assets: Array.isArray(source.assets) ? source.assets.slice(0, MAX_ASSETS).map(assetRef) : [],
  };
}

/**
 * Strict, versioned validation for imports and saved records.
 */
export function validateWorldDocument(input) {
  const errors = [];
  const warnings = [];
  if (!plain(input)) return { ok: false, errors: ['World document must be an object.'], warnings };
  if (input.format !== WORLD_FORMAT) errors.push(`Unsupported world format "${input.format ?? 'missing'}".`);
  if (input.version !== WORLD_VERSION) errors.push(`Unsupported world version "${input.version ?? 'missing'}". Only version ${WORLD_VERSION} is supported.`);
  if (typeof input.name !== 'string' || !input.name.trim()) errors.push('World name is required.');
  if (!Number.isInteger(input.seed) || input.seed < 0) errors.push('World seed must be a non-negative integer.');
  if (input.createdAt != null && (!Number.isFinite(Number(input.createdAt)) || Number(input.createdAt) < 0)) errors.push('World createdAt must be a non-negative number.');

  const terrain = input.terrain;
  if (!plain(terrain)) errors.push('World terrain is required.');
  else {
    if (!TERRAIN_PRESETS[terrain.preset]) errors.push(`Unknown terrain preset "${terrain.preset}".`);
    if (terrain.seed != null && (!Number.isInteger(terrain.seed) || terrain.seed < 0)) errors.push('Terrain seed must be a non-negative integer.');
    else if (terrain.seed != null && Number.isInteger(input.seed) && terrain.seed !== input.seed) errors.push('Terrain seed must match the world seed.');
    if (!Number.isFinite(Number(terrain.size)) || terrain.size < 20 || terrain.size > 300) errors.push('Terrain size must be between 20 and 300.');
    if (!Number.isInteger(terrain.segments) || terrain.segments < 16 || terrain.segments > 128) errors.push('Terrain segments must be an integer between 16 and 128.');
    if (!Number.isFinite(Number(terrain.height)) || terrain.height < 0 || terrain.height > 40) errors.push('Terrain height must be between 0 and 40.');
  }

  const player = input.player;
  if (!plain(player)) errors.push('World player position is required.');
  else if (!['x', 'z', 'yaw'].every((key) => Number.isFinite(Number(player[key])))) errors.push('Player x, z and yaw must be finite numbers.');

  if (!plain(input.lighting) || !LIGHTING_PRESETS.includes(input.lighting.preset)) errors.push('Lighting preset is invalid.');
  if (!plain(input.time) || !Number.isFinite(Number(input.time.hour)) || !Number.isFinite(Number(input.time.speed))) errors.push('World time must have finite hour and speed values.');
  if (!WEATHER_OPTIONS.includes(input.weather)) errors.push(`Unknown weather "${input.weather}".`);
  if (!Array.isArray(input.placements)) errors.push('World placements must be an array.');
  if (!Array.isArray(input.assets)) errors.push('World assets must be an array.');

  const placementIds = new Set();
  for (const [index, entry] of (Array.isArray(input.placements) ? input.placements : []).entries()) {
    if (!plain(entry)) {
      errors.push(`Placement ${index + 1} must be an object.`);
      continue;
    }
    if (!entry.id || placementIds.has(entry.id)) errors.push(`Placement ${index + 1} needs a unique id.`);
    placementIds.add(entry.id);
    if (!PLACEMENT_KINDS.includes(entry.kind)) errors.push(`Placement ${entry.id || index + 1} has an unknown kind.`);
    for (const key of ['x', 'y', 'z', 'rotationY', 'scale']) {
      if (!Number.isFinite(Number(entry[key]))) errors.push(`Placement ${entry.id || index + 1} has an invalid ${key}.`);
    }
  }
  const assetIds = new Set();
  for (const [index, entry] of (Array.isArray(input.assets) ? input.assets : []).entries()) {
    if (!plain(entry)) {
      errors.push(`Asset ${index + 1} must be an object.`);
      continue;
    }
    if (!entry.id || assetIds.has(entry.id)) errors.push(`Asset ${index + 1} needs a unique id.`);
    assetIds.add(entry.id);
    if (!ASSET_KINDS.includes(entry.kind)) errors.push(`Asset ${entry.id || index + 1} has an unknown kind.`);
  }
  if (input.placements?.length > MAX_PLACEMENTS) errors.push(`World supports at most ${MAX_PLACEMENTS} placements.`);
  if (input.assets?.length > MAX_ASSETS) errors.push(`World supports at most ${MAX_ASSETS} asset references.`);
  if (!input.lighting?.shadows) warnings.push('Shadows are disabled for this world.');
  return { ok: errors.length === 0, errors, warnings };
}

export function createWorldDocument(overrides = {}, options = {}) {
  const document = normalizeWorldDocument({ ...overrides, format: WORLD_FORMAT, version: WORLD_VERSION }, options);
  return document;
}

export function worldDocumentSummary(document) {
  const valid = validateWorldDocument(document);
  const preset = TERRAIN_PRESETS[document?.terrain?.preset];
  return {
    valid: valid.ok,
    errors: valid.errors,
    name: document?.name || 'Untitled world',
    seed: document?.seed ?? null,
    terrain: preset?.label || 'Unknown terrain',
    size: document?.terrain?.size ?? null,
    placements: document?.placements?.length || 0,
    assets: document?.assets?.length || 0,
    weather: document?.weather || null,
  };
}
