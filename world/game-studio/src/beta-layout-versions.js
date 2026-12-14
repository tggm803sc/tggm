export const LAYOUT_VERSIONS_KEY = 'tgg-world:qa:builder:layout-versions:v1';
const LIMIT = 10;
const finiteAt = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const x = n => finiteAt(n, -90, 120);
const z = n => finiteAt(n, 0, 900);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function normalizeLayoutState(value) {
  if (!record(value) || !Object.hasOwn(value, 'building') || !Object.hasOwn(value, 'road')) return null;
  const { building, road } = value;
  if (building !== null &&
      (!record(building) || !x(building.x) || !z(building.z) || !['brick', 'concrete'].includes(building.finish))) return null;
  if (road !== null &&
      (!record(road) || !x(road.x1) || !z(road.z1) || !x(road.x2) || !z(road.z2))) return null;
  return {
    building: building === null ? null : { x: building.x, z: building.z, finish: building.finish },
    road: road === null ? null : { x1: road.x1, z1: road.z1, x2: road.x2, z2: road.z2 },
  };
}

const validLabel = label => typeof label === 'string' && label.length > 0 &&
  label.length <= 48 && !/[\u0000-\u001f\u007f]/u.test(label);
const validId = id => typeof id === 'string' && /^[-a-z0-9]{1,40}$/.test(id);

export function listLayoutVersions(storage) {
  try {
    const raw = storage.getItem(LAYOUT_VERSIONS_KEY);
    if (typeof raw !== 'string' || raw.length > 20000) return [];
    const versions = JSON.parse(raw);
    if (!Array.isArray(versions)) return [];
    const seen = new Set();
    return versions.slice(0, LIMIT).flatMap(entry => {
      if (!record(entry) || !validId(entry.id) || !validLabel(entry.label) || seen.has(entry.id) ||
          !Number.isSafeInteger(entry.createdAt) || entry.createdAt <= 0) return [];
      const state = normalizeLayoutState(entry.state);
      if (!state) return [];
      seen.add(entry.id);
      return [{ id: entry.id, label: entry.label, createdAt: entry.createdAt, state }];
    });
  } catch {
    return [];
  }
}

export function getLayoutVersion(storage, id) {
  if (!validId(id)) return null;
  return listLayoutVersions(storage).find(entry => entry.id === id) ?? null;
}

export function putLayoutVersion(storage, label, state) {
  if (typeof label !== 'string') return null;
  label = label.trim();
  state = normalizeLayoutState(state);
  if (!validLabel(label) || !state) return null;
  try {
    const old = listLayoutVersions(storage);
    const createdAt = Date.now();
    const stem = createdAt.toString(36);
    let id = stem;
    for (let serial = 1; old.some(entry => entry.id === id); serial++) id = stem + '-' + serial;
    const entry = { id, label, createdAt, state };
    storage.setItem(LAYOUT_VERSIONS_KEY, JSON.stringify([entry, ...old].slice(0, LIMIT)));
    return entry;
  } catch {
    return null;
  }
}
