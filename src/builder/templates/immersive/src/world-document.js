/**
 * __PROJECT_NAME__ — versioned world document contract.
 *
 * This module is intentionally free of Three.js and DOM access so the builder,
 * generated tests and the browser editor all validate the same document.
 */

import {
  SCULPT_MAX_DABS,
  SCULPT_MAX_STROKES,
  SCULPT_VERSION,
  TERRAIN_PRESETS,
  normalizeSculpt,
  sampleTerrainSurface,
  validateSculpt,
} from './terrain.js';

// Terrain presets live in the terrain module so the document contract can use
// the sampler without terrain depending back on the document.
export { TERRAIN_PRESETS };

export const WORLD_FORMAT = 'tgg-world';
export const WORLD_VERSION = 1;
export const WORLD_STORAGE_PREFIX = 'tgg-world:';
export const WORLD_ASSET_PREFIX = 'tgg-world-asset:';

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
  return `${WORLD_ASSET_PREFIX}${slug}:${assetId}`;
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

/**
 * Asset kinds each placement kind may reference. An empty list marks a kind
 * that is generated procedurally (roads) and needs no asset at all.
 */
export const PLACEMENT_ASSET_TYPES = Object.freeze({
  asset: ASSET_KINDS,
  building: Object.freeze(['glb', 'gltf']),
  road: Object.freeze([]),
  vehicle: Object.freeze(['glb', 'gltf']),
  character: Object.freeze(['character', 'glb']),
  prop: Object.freeze(['glb', 'gltf']),
});

/**
 * The area placements may occupy, derived from the world terrain: a placement
 * must stay over the mesh and vertically inside the surface band.
 */
export function placementBounds(world = {}) {
  const terrain = plain(world?.terrain) ? world.terrain : {};
  const fallbackHeight = TERRAIN_PRESETS[terrain.preset]?.height ?? 6;
  const size = integer(terrain.size, 120, 20, 300);
  const height = clamp(terrain.height ?? fallbackHeight, 0, 40);
  return { half: size / 2, size, minY: 0, maxY: height };
}

/**
 * Fill only the fields the caller left out. Submitted values are passed
 * through untouched so validation can reject them instead of silently moving
 * them into range.
 */
function placementDraft(input, { index = 0, world = {}, id } = {}) {
  const source = plain(input) ? input : {};
  return {
    id: text(id ?? source.id, '', 100) || `placement-${index + 1}`,
    kind: PLACEMENT_KINDS.includes(source.kind) ? source.kind : 'prop',
    assetId: text(source.assetId, '', 100) || null,
    name: text(source.name, source.kind || 'Prop', 120),
    x: source.x ?? 0,
    y: source.y ?? 0,
    z: source.z ?? 0,
    rotationY: source.rotationY ?? 0,
    scale: source.scale ?? 1,
    collisionRadius: source.collisionRadius ?? 0,
  };
}

/**
 * Fill placement defaults and clamp it into the world bounds. Missing
 * coordinates default to the origin and missing scale to 1, so a normalized
 * placement is always inside its world. Normalization is for repairing stored
 * or default data; incoming edits should be validated instead.
 */
export function normalizePlacement(input = {}, { index = 0, world = {} } = {}) {
  const bounds = placementBounds(world);
  const draft = placementDraft(input, { index, world });
  return {
    ...draft,
    x: clamp(draft.x, -bounds.half, bounds.half),
    y: clamp(draft.y, bounds.minY, bounds.maxY),
    z: clamp(draft.z, -bounds.half, bounds.half),
    rotationY: clamp(draft.rotationY, -Math.PI * 4, Math.PI * 4),
    scale: clamp(draft.scale, 0.01, 100),
    collisionRadius: clamp(draft.collisionRadius, 0, bounds.half),
  };
}

/**
 * Strict placement validation for imports, World Lab edits and saves. A
 * placement references an asset by id; GLB bytes stay in the asset store and
 * are never part of this document.
 */
export function validatePlacement(world = {}, input, { index = 0, replacing = null } = {}) {
  const errors = [];
  const warnings = [];
  if (!plain(input)) return { ok: false, errors: [`Placement ${index + 1} must be an object.`], warnings };
  const finite = (value) => typeof value === 'number' && Number.isFinite(value);
  const id = text(input.id, '', 100);
  const label = id ? `Placement "${id}"` : `Placement ${index + 1}`;
  const bounds = placementBounds(world);
  if (!id) errors.push(`${label} needs an id.`);
  if (!PLACEMENT_KINDS.includes(input.kind)) errors.push(`${label} has an unknown kind.`);
  if (!finite(input.x) || Math.abs(input.x) > bounds.half) errors.push(`${label} x must be a number within ±${bounds.half} m.`);
  if (!finite(input.z) || Math.abs(input.z) > bounds.half) errors.push(`${label} z must be a number within ±${bounds.half} m.`);
  if (!finite(input.y) || input.y < bounds.minY || input.y > bounds.maxY) errors.push(`${label} y must be between ${bounds.minY} and ${bounds.maxY} m.`);
  if (!finite(input.rotationY) || Math.abs(input.rotationY) > Math.PI * 4) errors.push(`${label} rotationY must be within ±4π.`);
  if (!finite(input.scale) || input.scale <= 0 || input.scale > 100) errors.push(`${label} scale must be greater than 0 and at most 100.`);
  if (!finite(input.collisionRadius) || input.collisionRadius < 0 || input.collisionRadius > bounds.half) errors.push(`${label} collisionRadius must be between 0 and ${bounds.half} m.`);

  const assetId = text(input.assetId, '', 100);
  const allowed = PLACEMENT_ASSET_TYPES[input.kind] || [];
  const assets = Array.isArray(world?.assets) ? world.assets : [];
  const asset = assetId ? assets.find((candidate) => plain(candidate) && candidate.id === assetId) : null;
  if (allowed.length > 0) {
    if (!assetId) errors.push(`${label} needs an asset reference.`);
    else if (!asset) errors.push(`${label} references missing asset "${assetId}".`);
    else if (!allowed.includes(asset.kind)) errors.push(`${label} cannot use a ${asset.kind} asset ("${assetId}").`);
  } else if (assetId && !asset) {
    errors.push(`${label} references missing asset "${assetId}".`);
  }

  if (id && Array.isArray(world?.placements) && world.placements.some((other) => other !== input && other !== replacing && plain(other) && text(other.id, '', 100) === id)) {
    errors.push(`${label} reuses an existing placement id.`);
  }
  return { ok: errors.length === 0, errors, warnings };
}

function placementsOf(world) {
  return Array.isArray(world?.placements) ? world.placements : [];
}

function rejectPlacement(errors) {
  return { ok: false, errors: Array.isArray(errors) ? errors : [errors] };
}

function uniquePlacementId(world, base) {
  const taken = new Set(placementsOf(world).map((entry) => entry?.id));
  const root = text(base, 'placement', 100) || 'placement';
  if (!taken.has(root)) return root;
  let suffix = 2;
  while (taken.has(`${root}-${suffix}`)) suffix += 1;
  return `${root}-${suffix}`;
}

function locatePlacement(world, id) {
  const key = text(id, '', 100);
  if (!key) return { error: 'Placement id is required.' };
  const index = placementsOf(world).findIndex((entry) => entry?.id === key);
  if (index < 0) return { error: `Placement "${key}" was not found.` };
  return { index, placement: placementsOf(world)[index] };
}

function commitPlacements(world, placements, placement) {
  return { ok: true, world: { ...world, placements }, placement };
}

/**
 * Put a placement on the rendered surface. `snap` is the default and replaces
 * y with the sampled triangle height; `snap: false` keeps the supplied height
 * but still refuses one that would sit under the terrain.
 */
function groundPlacement(world, placement, { snap = true } = {}) {
  if (!Number.isFinite(placement.x) || !Number.isFinite(placement.z)) return { ok: true, placement };
  const surface = sampleTerrainSurface(world, placement.x, placement.z);
  if (!surface.inside) return { ok: true, placement };
  if (snap) return { ok: true, placement: { ...placement, y: surface.y } };
  if (Number.isFinite(placement.y) && placement.y < surface.y - 1e-6) {
    return {
      ok: false,
      errors: [`Placement would sit ${(surface.y - placement.y).toFixed(3)} m under the terrain surface at y=${surface.y.toFixed(3)}.`],
    };
  }
  return { ok: true, placement };
}

function updatePlacement(world, id, patch, { snap = null } = {}) {
  const found = locatePlacement(world, id);
  if (found.error) return rejectPlacement(found.error);
  let candidate = { ...found.placement, ...patch };
  if (snap !== null) {
    const grounded = groundPlacement(world, candidate, { snap });
    if (!grounded.ok) return rejectPlacement(grounded.errors);
    candidate = grounded.placement;
  }
  const check = validatePlacement(world, candidate, { index: found.index, replacing: found.placement });
  if (!check.ok) return rejectPlacement(check.errors);
  const placements = [...placementsOf(world)];
  placements[found.index] = candidate;
  return commitPlacements(world, placements, candidate);
}

/**
 * Placement operations. Each one returns a new world document and leaves the
 * input untouched, including on failure. Submitted values are validated, never
 * clamped; only omitted fields receive defaults.
 */
export function addPlacement(world, input, { id, snap = true } = {}) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  if (placementsOf(world).length >= MAX_PLACEMENTS) return rejectPlacement(`World supports at most ${MAX_PLACEMENTS} placements.`);
  const index = placementsOf(world).length;
  const requested = text(id ?? input?.id, '', 100);
  const draft = placementDraft(input, {
    index,
    world,
    id: requested || uniquePlacementId(world, `placement-${index + 1}`),
  });
  const grounded = groundPlacement(world, draft, { snap });
  if (!grounded.ok) return rejectPlacement(grounded.errors);
  const candidate = grounded.placement;
  const check = validatePlacement(world, candidate, { index });
  if (!check.ok) return rejectPlacement(check.errors);
  return commitPlacements(world, [...placementsOf(world), candidate], candidate);
}

export function movePlacement(world, id, delta = {}, { snap = true } = {}) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  if (!plain(delta) || !['x', 'y', 'z'].some((key) => delta[key] !== undefined)) {
    return rejectPlacement('Move needs at least one of x, y or z.');
  }
  const patch = {};
  for (const key of ['x', 'y', 'z']) {
    if (delta[key] !== undefined) patch[key] = delta[key];
  }
  return updatePlacement(world, id, patch, { snap });
}

export function rotatePlacement(world, id, rotationY) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  return updatePlacement(world, id, { rotationY });
}

export function scalePlacement(world, id, scale) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  return updatePlacement(world, id, { scale });
}

export function duplicatePlacement(world, id, { id: nextId, offset, snap = true } = {}) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  if (placementsOf(world).length >= MAX_PLACEMENTS) return rejectPlacement(`World supports at most ${MAX_PLACEMENTS} placements.`);
  const found = locatePlacement(world, id);
  if (found.error) return rejectPlacement(found.error);
  const requested = text(nextId, '', 100);
  let candidate = {
    ...found.placement,
    id: requested || uniquePlacementId(world, `${found.placement.id}-copy`),
  };
  if (plain(offset)) {
    for (const key of ['x', 'y', 'z']) {
      if (offset[key] !== undefined) candidate[key] = found.placement[key] + offset[key];
    }
  }
  // A copy that lands on different terrain must follow it, exactly like add and
  // move. An offset y is kept only through the explicit-height opt-out.
  const grounded = groundPlacement(world, candidate, { snap });
  if (!grounded.ok) return rejectPlacement(grounded.errors);
  candidate = grounded.placement;
  const index = placementsOf(world).length;
  const check = validatePlacement(world, candidate, { index });
  if (!check.ok) return rejectPlacement(check.errors);
  return commitPlacements(world, [...placementsOf(world), candidate], candidate);
}

export function deletePlacement(world, id) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  const found = locatePlacement(world, id);
  if (found.error) return rejectPlacement(found.error);
  const placements = placementsOf(world).filter((_, position) => position !== found.index);
  return { ok: true, world: { ...world, placements }, placement: found.placement };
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
  const size = integer(terrain.size, 120, 20, 300);
  const height = clamp(terrain.height ?? defaultHeight, 0, 40);
  const bounds = { half: size / 2, size, minY: 0, maxY: height };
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
      size,
      segments: integer(terrain.segments, 64, 16, 128),
      height,
      sculpt: normalizeSculpt(terrain.sculpt, { half: bounds.half }),
    },
    player: {
      x: clamp(player.x ?? 0, -bounds.half, bounds.half),
      z: clamp(player.z ?? 0, -bounds.half, bounds.half),
      yaw: clamp(player.yaw ?? 0, -Math.PI * 4, Math.PI * 4),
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
      ? source.placements.slice(0, MAX_PLACEMENTS).map((entry, index) => normalizePlacement(entry, { index, world: { terrain: { ...terrain, size, height } } }))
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

  const worldBounds = placementBounds(input);
  const sculptCheck = validateSculpt(terrain?.sculpt, { half: worldBounds.half });
  errors.push(...sculptCheck.errors);
  const player = input.player;
  if (!plain(player)) errors.push('World player position is required.');
  else if (!['x', 'z', 'yaw'].every((key) => Number.isFinite(Number(player[key])))) errors.push('Player x, z and yaw must be finite numbers.');
  else if (Math.abs(player.x) > worldBounds.half || Math.abs(player.z) > worldBounds.half) {
    errors.push(`Player spawn must stay within ±${worldBounds.half} m of the world centre.`);
  }

  if (!plain(input.lighting) || !LIGHTING_PRESETS.includes(input.lighting.preset)) errors.push('Lighting preset is invalid.');
  if (!plain(input.time) || !Number.isFinite(Number(input.time.hour)) || !Number.isFinite(Number(input.time.speed))) errors.push('World time must have finite hour and speed values.');
  if (!WEATHER_OPTIONS.includes(input.weather)) errors.push(`Unknown weather "${input.weather}".`);
  if (!Array.isArray(input.placements)) errors.push('World placements must be an array.');
  if (!Array.isArray(input.assets)) errors.push('World assets must be an array.');

  for (const [index, entry] of (Array.isArray(input.placements) ? input.placements : []).entries()) {
    const check = validatePlacement(input, entry, { index });
    errors.push(...check.errors);
    warnings.push(...check.warnings);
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

/**
 * Every asset id the document touches, with how often placements use it. The
 * manifest is the retained reference even when a placement is deleted; this
 * report makes both visible in the palette.
 */
export function assetUsage(document = {}) {
  const usage = new Map();
  const entry = (id) => {
    if (!usage.has(id)) usage.set(id, { assetId: id, manifest: false, placements: 0 });
    return usage.get(id);
  };
  for (const asset of Array.isArray(document?.assets) ? document.assets : []) {
    const id = text(asset?.id, '', 100);
    if (!id) continue;
    entry(id).manifest = true;
  }
  for (const placement of Array.isArray(document?.placements) ? document.placements : []) {
    const id = text(placement?.assetId, '', 100);
    if (id) entry(id).placements += 1;
  }
  return [...usage.values()];
}

/**
 * Add an asset reference without duplicating an id. Content-hash ids make
 * re-importing identical bytes a no-op, while a new id still has to produce a
 * document the store would accept.
 */
export function addAssetReference(world, input) {
  if (!plain(world)) return { ok: false, errors: ['World document must be an object.'] };
  const assets = Array.isArray(world.assets) ? world.assets : [];
  const id = text(input?.id, '', 100);
  if (!id) return { ok: false, errors: ['Asset id is required.'] };
  const existing = assets.find((asset) => plain(asset) && text(asset.id, '', 100) === id);
  if (existing) return { ok: true, world, asset: existing, added: false };
  if (assets.length >= MAX_ASSETS) return { ok: false, errors: [`World supports at most ${MAX_ASSETS} asset references.`] };
  const asset = assetRef(input, assets.length);
  const next = { ...world, assets: [...assets, asset] };
  const validation = validateWorldDocument(next);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  return { ok: true, world: next, asset, added: true };
}

/* ----------------------------------------------------------------- sculpt */

function sculptLayer(world) {
  return normalizeSculpt(plain(world?.terrain) ? world.terrain.sculpt : undefined, { half: placementBounds(world).half });
}

/**
 * Append one brush stroke. The stroke is one undo step, however many dabs it
 * holds, and is validated like any other submitted edit rather than clamped.
 */
export function addSculptStroke(world, input, { id } = {}) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  const sculpt = sculptLayer(world);
  if (sculpt.strokes.length >= SCULPT_MAX_STROKES) {
    return rejectPlacement(`Terrain supports at most ${SCULPT_MAX_STROKES} sculpt strokes.`);
  }
  const index = sculpt.strokes.length;
  const source = plain(input) ? input : {};
  // Only real numbers are rounded; a numeric string stays as submitted so
  // validation rejects it instead of quietly accepting it.
  const round = (value) => (typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(3)) : value);
  const draft = {
    id: text(id ?? source.id, '', 100) || `stroke-${index + 1}`,
    brush: source.brush,
    radius: source.radius,
    strength: source.strength,
    dabs: Array.isArray(source.dabs) ? source.dabs.slice(0, SCULPT_MAX_DABS).map((dab) => ({ x: round(dab?.x), z: round(dab?.z) })) : [],
  };
  const next = {
    ...world,
    terrain: {
      ...(plain(world.terrain) ? world.terrain : {}),
      sculpt: { version: SCULPT_VERSION, strokes: [...sculpt.strokes, draft] },
    },
  };
  const check = validateSculpt(next.terrain.sculpt, { half: placementBounds(world).half });
  if (!check.ok) return rejectPlacement(check.errors);
  const validation = validateWorldDocument(next);
  if (!validation.ok) return rejectPlacement(validation.errors);
  return { ok: true, world: next, stroke: draft };
}

/** Remove the most recent brush stroke; one call undoes one drag. */
export function undoSculptStroke(world) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  const sculpt = sculptLayer(world);
  if (!sculpt.strokes.length) return rejectPlacement('There is no sculpt stroke to undo.');
  return {
    ok: true,
    world: {
      ...world,
      terrain: {
        ...(plain(world.terrain) ? world.terrain : {}),
        sculpt: { version: SCULPT_VERSION, strokes: sculpt.strokes.slice(0, -1) },
      },
    },
    stroke: sculpt.strokes[sculpt.strokes.length - 1],
  };
}

/** Drop every sculpt stroke, returning the analytic terrain. */
export function clearSculptStrokes(world) {
  if (!plain(world)) return rejectPlacement('World document must be an object.');
  const sculpt = sculptLayer(world);
  return {
    ok: true,
    world: {
      ...world,
      terrain: {
        ...(plain(world.terrain) ? world.terrain : {}),
        sculpt: { version: SCULPT_VERSION, strokes: [] },
      },
    },
    removed: sculpt.strokes.length,
  };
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
