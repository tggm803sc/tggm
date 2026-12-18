/**
 * Real geographic datasets for TGG World.
 *
 * The files under `public/geo/*.json` are produced by `scripts/fetch-geo.mjs`
 * from OpenStreetMap (ODbL 1.0) and the Terrarium elevation tiles. Every
 * dataset carries provenance and is refused if that provenance is missing, so
 * the game can never quietly present invented geography as surveyed data.
 *
 * Coordinates in a dataset are local metres around `origin` (equirectangular),
 * +x east and +z south. Scenes place them with `placeAt()`.
 */

export const GEO_PLACES = Object.freeze({
  chester: Object.freeze({ file: 'geo/chester.json', label: 'Chester, South Carolina' }),
  'rock-hill': Object.freeze({ file: 'geo/rock-hill.json', label: 'Rock Hill, South Carolina' }),
  'fort-mill': Object.freeze({ file: 'geo/fort-mill.json', label: 'Fort Mill, South Carolina' }),
  charlotte: Object.freeze({ file: 'geo/charlotte.json', label: 'Charlotte, North Carolina' }),
  '721-east': Object.freeze({ file: 'geo/721-east.json', label: '721 East Apartments, Charlotte' }),
  i77: Object.freeze({ file: 'geo/i77.json', label: 'I-77 · Chester to Charlotte' }),
});

const cache = new Map();

export function geoPlace(slug) {
  const place = GEO_PLACES[slug];
  if (!place) throw new Error(`Unknown geographic place: ${slug}`);
  return place;
}

/** A dataset is only usable when it declares where it came from and its licence. */
export function validateGeoDataset(data) {
  if (!data || data.schema !== 2) throw new Error('Geographic dataset schema 2 required');
  const { provenance } = data;
  if (!provenance?.source || !provenance?.license) throw new Error('Geographic provenance required');
  if (!/odbl/i.test(provenance.license)) throw new Error('Dataset licence is not ODbL (OpenStreetMap)');
  if (!Array.isArray(data.roads) || !Array.isArray(data.buildings)) throw new Error('Roads and buildings required');
  if (!data.terrain || !Array.isArray(data.terrain.grid) || data.terrain.size < 2) throw new Error('Terrain grid required');
  if (data.terrain.grid.length !== data.terrain.size * data.terrain.size) throw new Error('Terrain grid is not square');
  return data;
}

/** Load one place, caching the promise so parallel callers share one fetch. */
export async function loadGeoPlace(slug, { base = '', fetchImpl = globalThis.fetch } = {}) {
  const place = geoPlace(slug);
  const key = `${base}${place.file}`;
  if (!cache.has(key)) {
    const pending = (async () => {
      if (typeof fetchImpl !== 'function') throw new Error('No fetch available for geographic data');
      const response = await fetchImpl(`${base}${place.file}`);
      if (!response.ok) throw new Error(`Geographic data ${place.file}: HTTP ${response.status}`);
      return validateGeoDataset(await response.json());
    })().catch(error => {
      // Speculative prefetch is not allowed to poison a later scene load.
      if (cache.get(key) === pending) cache.delete(key);
      throw error;
    });
    cache.set(key, pending);
  }
  return cache.get(key);
}

export function clearGeoCache() {
  cache.clear();
}

/* ── Terrain sampling ──────────────────────────────────────────────────── */

export function terrainExtent(data) {
  const { size, mPerCell } = data.terrain;
  const span = mPerCell * (size - 1);
  return { span, half: span / 2, size, mPerCell };
}

/**
 * Bilinear elevation in metres above sea level at a dataset-local (x,z).
 * Values outside the grid clamp to the edge, which matters for the corridor.
 */
export function heightAt(data, x, z) {
  const { grid, size, min } = data.terrain;
  const { span } = terrainExtent(data);
  const u = (x + span / 2) / span * (size - 1);
  const v = (z + span / 2) / span * (size - 1);
  const cx = Math.min(size - 1, Math.max(0, u));
  const cz = Math.min(size - 1, Math.max(0, v));
  const x0 = Math.floor(cx);
  const z0 = Math.floor(cz);
  const x1 = Math.min(size - 1, x0 + 1);
  const z1 = Math.min(size - 1, z0 + 1);
  const fx = cx - x0;
  const fz = cz - z0;
  const h00 = grid[z0 * size + x0];
  const h10 = grid[z0 * size + x1];
  const h01 = grid[z1 * size + x0];
  const h11 = grid[z1 * size + x1];
  const value = h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz;
  return Number.isFinite(value) ? value : min;
}

/** Datum for a place: the elevation at its own centre, so scenes start at y≈0. */
export function terrainDatum(data) {
  return heightAt(data, 0, 0);
}

/** Elevation relative to the dataset centre — what scenes actually use. */
export function reliefAt(data, x, z, datum = terrainDatum(data)) {
  return heightAt(data, x, z) - datum;
}

/* ── Feature helpers ───────────────────────────────────────────────────── */

export function ringOf(building) {
  const flat = building.ring;
  const points = [];
  for (let i = 0; i + 1 < flat.length; i += 2) points.push([flat[i], flat[i + 1]]);
  return points;
}

export function buildingCentre(building) {
  if (Number.isFinite(building.cx) && Number.isFinite(building.cz)) return { x: building.cx, z: building.cz };
  const ring = ringOf(building);
  let x = 0;
  let z = 0;
  for (const [px, pz] of ring) { x += px; z += pz; }
  return { x: x / (ring.length || 1), z: z / (ring.length || 1) };
}

export function buildingBounds(building) {
  const ring = building.ring;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i + 1 < ring.length; i += 2) {
    minX = Math.min(minX, ring[i]);
    maxX = Math.max(maxX, ring[i]);
    minZ = Math.min(minZ, ring[i + 1]);
    maxZ = Math.max(maxZ, ring[i + 1]);
  }
  return { minX, maxX, minZ, maxZ, w: maxX - minX, d: maxZ - minZ };
}

/** Stable height estimate when OSM has no height or level tags. */
export function buildingHeight(building) {
  if (building.height > 0) return building.height;
  const area = building.area || 40;
  const storeys = area > 900 ? 6 : area > 450 ? 4 : area > 220 ? 2 : building.kind === 'house' || building.kind === 'yes' ? 1 : 1;
  return storeys * 3.3 + 0.4;
}

export function roadWidth(road) {
  if (road.width) return road.width;
  const byClass = {
    motorway: 22, motorway_link: 8, trunk: 17, trunk_link: 8, primary: 13, primary_link: 7,
    secondary: 11, secondary_link: 7, tertiary: 9.5, tertiary_link: 6.5,
    residential: 7.4, unclassified: 6.8, living_street: 6, service: 4.5,
  };
  const lanes = road.lanes ? road.lanes * 3.5 : 0;
  return Math.max(lanes, byClass[road.kind] || 7);
}

/** All road paths flattened with widths, ready for ribbon rendering. */
export function roadSegments(data, { kinds = null, minWidth = 0 } = {}) {
  const out = [];
  for (const road of data.roads) {
    if (kinds && !kinds.includes(road.kind)) continue;
    const width = roadWidth(road);
    if (width < minWidth) continue;
    out.push({ road, width });
  }
  return out;
}

/**
 * Translate a dataset-local point into a scene's own coordinate space.
 * `scale` is exposed for scenes that compress distance deliberately; leaving it
 * at 1 keeps real metres real metres.
 */
export function placeAt(transform, x, z) {
  const scale = transform.scale ?? 1;
  const rotation = transform.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const sx = x * scale;
  const sz = z * scale;
  return {
    x: (transform.x ?? 0) + sx * cos - sz * sin,
    z: (transform.z ?? 0) + sx * sin + sz * cos,
  };
}
