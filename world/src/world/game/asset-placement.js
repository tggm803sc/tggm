/**
 * TGG World — placement state for delivered assets.
 *
 * A placement says "this delivered asset, at this spot, at this rotation and
 * size". It is world/build state: its own key, its own document, and no path
 * into a career save. Deleting a career leaves placements alone; clearing
 * placements cannot touch cash, XP, missions or identity.
 */
export const PLACEMENT_FORMAT = 'tgg.world.placements.v1';
/** Deliberately not a career key: `tgg-world:saves:v1` is the career store. */
export const PLACEMENT_KEY = 'tgg:world:placements:v1';
export const MAX_PLACEMENTS = 48;
export const SCALE_RANGE = Object.freeze([0.25, 8]);
/**
 * Where a placement may stand when the caller has no scene bounds. The live
 * session passes the district's own extents plus a margin, so this is only the
 * fallback for a document edited outside a scene.
 */
export const DEFAULT_BOUNDS = Object.freeze({ minX: -240, maxX: 240, minZ: -240, maxZ: 240 });

export function emptyPlacementState() {
  return { format: PLACEMENT_FORMAT, updatedAt: null, placements: [] };
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clampScale(scale) {
  return Math.min(SCALE_RANGE[1], Math.max(SCALE_RANGE[0], num(scale, 1)));
}

/**
 * Keep a placement on the ground plan. Returns the clamped spot and whether it
 * moved, so the caller can say so instead of silently relocating an asset.
 */
export function clampToBounds(bounds, x, z) {
  const box = bounds || DEFAULT_BOUNDS;
  const clampedX = Math.min(num(box.maxX, DEFAULT_BOUNDS.maxX), Math.max(num(box.minX, DEFAULT_BOUNDS.minX), num(x, 0)));
  const clampedZ = Math.min(num(box.maxZ, DEFAULT_BOUNDS.maxZ), Math.max(num(box.minZ, DEFAULT_BOUNDS.minZ), num(z, 0)));
  return {
    x: clampedX,
    z: clampedZ,
    clamped: Math.abs(clampedX - num(x, 0)) > 0.001 || Math.abs(clampedZ - num(z, 0)) > 0.001,
  };
}

/**
 * The delivery a placement was made from, or null. A delivered asset keeps the
 * package and manifest digests it was verified under, so a restored layout can
 * say which bytes an object stands for; an object placed by hand has none.
 */
function normaliseProvenance(value) {
  if (!value || typeof value !== 'object') return null;
  const packageSha256 = typeof value.packageSha256 === 'string' ? value.packageSha256 : null;
  const manifestSha256 = typeof value.manifestSha256 === 'string' ? value.manifestSha256 : null;
  if (!packageSha256 && !manifestSha256) return null;
  return { packageSha256, manifestSha256 };
}

function normalisePlacement(entry) {
  if (!entry || typeof entry.assetId !== 'string' || !entry.assetId.trim()) return null;
  const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : null;
  if (!id) return null;
  const provenance = normaliseProvenance(entry.provenance);
  return {
    id,
    assetId: entry.assetId.trim(),
    version: typeof entry.version === 'string' ? entry.version : '',
    x: num(entry.x, 0),
    z: num(entry.z, 0),
    heading: num(entry.heading, 0),
    scale: clampScale(entry.scale),
    placedAt: entry.placedAt ?? null,
    // Omitted rather than written as null: an older reader keeps its own shape.
    ...(provenance ? { provenance } : {}),
  };
}

/** Accept our own document only; anything else is rebuilt empty. */
export function normalisePlacementState(value) {
  if (!value || value.format !== PLACEMENT_FORMAT || !Array.isArray(value.placements)) return emptyPlacementState();
  const placements = value.placements.map(normalisePlacement).filter(Boolean).slice(0, MAX_PLACEMENTS);
  return { format: PLACEMENT_FORMAT, updatedAt: value.updatedAt ?? null, placements };
}

export function readPlacementState(text) {
  if (!text) return { ok: false, reason: 'No placements stored.', state: emptyPlacementState() };
  let parsed;
  try {
    parsed = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    return { ok: false, reason: 'Stored placements are not valid JSON; starting from an empty layout.', state: emptyPlacementState() };
  }
  if (parsed?.format !== PLACEMENT_FORMAT) {
    return { ok: false, reason: 'Stored placements are from an unknown format; starting from an empty layout.', state: emptyPlacementState() };
  }
  const state = normalisePlacementState(parsed);
  const dropped = (parsed.placements?.length ?? 0) - state.placements.length;
  return {
    ok: true,
    reason: dropped > 0 ? `${dropped} unreadable placement(s) were dropped.` : null,
    state,
  };
}

function withPlacements(state, placements, now) {
  return {
    format: PLACEMENT_FORMAT,
    updatedAt: now || new Date().toISOString(),
    // Re-normalised, not copied: every document this module produces has the
    // same shape as one it reads back.
    placements: placements.map(normalisePlacement).filter(Boolean).slice(0, MAX_PLACEMENTS),
  };
}

/**
 * Add one placement. Refuses a duplicate id, and refuses the same asset at the
 * same spot, which would be two objects fighting over one position.
 */
export function addPlacement(state, draft, { now = null, id = null, bounds = null } = {}) {
  const base = normalisePlacementState(state);
  if (base.placements.length >= MAX_PLACEMENTS) {
    return { ok: false, error: 'limit', message: `A layout holds at most ${MAX_PLACEMENTS} placed assets.` , state: base };
  }
  const spot = clampToBounds(bounds, draft?.x, draft?.z);
  const entry = normalisePlacement({
    ...draft,
    x: spot.x,
    z: spot.z,
    id: id || draft?.id || `place-${Math.random().toString(36).slice(2, 10)}`,
    placedAt: now || new Date().toISOString(),
  });
  if (!entry) {
    return { ok: false, error: 'invalid', message: 'A placement needs an id and an asset id.', state: base };
  }
  if (base.placements.some((existing) => existing.id === entry.id)) {
    return { ok: false, error: 'duplicate_id', message: `A placement with id ${entry.id} already exists.`, state: base };
  }
  const collision = base.placements.some(
    (existing) =>
      existing.assetId === entry.assetId &&
      Math.abs(existing.x - entry.x) < 0.01 &&
      Math.abs(existing.z - entry.z) < 0.01,
  );
  if (collision) {
    return {
      ok: false,
      error: 'duplicate_placement',
      message: `${entry.assetId} is already placed at that exact spot.`,
      state: base,
    };
  }
  const placements = [...base.placements, entry];
  return { ok: true, state: withPlacements(base, placements, now), placement: entry, clamped: spot.clamped };
}

export function placementById(state, id) {
  return normalisePlacementState(state).placements.find((entry) => entry.id === id) || null;
}

/** Move, rotate, scale or re-point one placement. */
export function updatePlacement(state, id, patch = {}, { now = null, bounds = null } = {}) {
  const base = normalisePlacementState(state);
  const index = base.placements.findIndex((entry) => entry.id === id);
  if (index < 0) return { ok: false, error: 'missing', message: `No placement ${id}.`, state: base };
  const current = base.placements[index];
  const moved = 'x' in patch || 'z' in patch;
  const spot = moved
    ? clampToBounds(bounds, 'x' in patch ? patch.x : current.x, 'z' in patch ? patch.z : current.z)
    : null;
  const next = normalisePlacement({
    ...current,
    ...(spot ? { x: spot.x, z: spot.z } : {}),
    ...('heading' in patch ? { heading: num(patch.heading, current.heading) } : {}),
    ...('scale' in patch ? { scale: clampScale(patch.scale) } : {}),
    ...('assetId' in patch && patch.assetId ? { assetId: patch.assetId, version: patch.version ?? '' } : {}),
  });
  if (!next) return { ok: false, error: 'invalid', message: 'That update would make the placement unreadable.', state: base };
  const placements = base.placements.map((entry, position) => (position === index ? next : entry));
  return { ok: true, state: withPlacements(base, placements, now), placement: next, clamped: !!spot?.clamped };
}

export function removePlacement(state, id, { now = null } = {}) {
  const base = normalisePlacementState(state);
  const placements = base.placements.filter((entry) => entry.id !== id);
  if (placements.length === base.placements.length) {
    return { ok: false, error: 'missing', message: `No placement ${id}.`, state: base };
  }
  return { ok: true, state: withPlacements(base, placements, now) };
}

/** Swap the asset a placement shows, keeping its position on the ground. */
export function replacePlacementAsset(state, id, { assetId, version = '' }, { now = null } = {}) {
  if (!assetId) return { ok: false, error: 'invalid', message: 'Choose an asset to replace it with.', state: normalisePlacementState(state) };
  return updatePlacement(state, id, { assetId, version }, { now });
}

export function persistPlacementState(storage, state, { now = null } = {}) {
  if (!storage?.setItem) return { ok: false, error: 'unavailable', message: 'No storage is available for placements.' };
  // The same document `readPlacementState` rebuilds on the next boot, so what
  // is saved and what is restored cannot drift (a field added to a placement
  // but dropped here would survive in memory and vanish on reload).
  const document = readPlacementState(JSON.stringify(normalisePlacementState(state))).state;
  const payload = JSON.stringify({ ...document, updatedAt: now || document.updatedAt || new Date().toISOString() });
  try {
    storage.setItem(PLACEMENT_KEY, payload);
    return { ok: true, bytes: payload.length };
  } catch (error) {
    return { ok: false, error: 'quota', message: `Placements could not be saved: ${error.message}` };
  }
}
