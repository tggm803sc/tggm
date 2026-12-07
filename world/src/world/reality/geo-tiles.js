/**
 * TGG Reality Engine — licensed geography, streamed in tiles.
 *
 * The world already ships the two halves this needs, and neither is reimplemented
 * here:
 *   - `geo-world.js` validates a GeoJSON collection and refuses anything without
 *     `source`, `license` and `version` provenance;
 *   - `geo-streaming.js` plans tile residency in local metres under a budget.
 *
 * What was missing is the join: a loader that takes a licensed collection, keeps
 * the base tile resident, and streams the surrounding tiles within the profile's
 * budget. No dataset is bundled with this repository — a fixture that claims to
 * be a real place without a licence is exactly the failure the provenance gate
 * exists to stop. Point `collection` at data you can license (city open-data
 * portals, a commercial provider, or a surveyed export) and this streams it.
 *
 * Pure: no THREE, no network, no side effects, so the tiling contract is
 * testable in Node.
 */
import { importGeoWorld, localProjection } from '../game/geo-world.js';
import { planGeoTiles, GEO_QUALITY } from '../game/geo-streaming.js';

/** Profiles that carry a geographic world, and the tile budget each may hold. */
export const GEO_PROFILE = Object.freeze({
  'pc-high': GEO_QUALITY.desktop,
  'mobile-balanced': GEO_QUALITY.mobile,
  'mobile-low': Object.freeze({ tileSize: 512, radius: 1, maxTiles: 4 }),
});

/**
 * Ingest a licensed collection and work out which tiles are resident around a
 * position.
 *
 * @param {{
 *   collection: object,
 *   origin: [number, number],
 *   source: string,
 *   license: string,
 *   version: string,
 *   x?: number,
 *   z?: number,
 *   profile?: string,
 *   resident?: string[],
 * }} input
 */
export function streamGeoWorld({
  collection,
  origin,
  source,
  license,
  version,
  x = 0,
  z = 0,
  profile = 'pc-high',
  resident = [],
} = {}) {
  const world = importGeoWorld(collection, { origin, source, license, version });
  const budget = GEO_PROFILE[profile] || GEO_PROFILE['pc-high'];
  const residency = planGeoTiles({
    x,
    z,
    tileSize: budget.tileSize,
    radius: budget.radius,
    maxTiles: budget.maxTiles,
    resident,
  });
  const project = localProjection(origin[0], origin[1]);
  const tileOf = (point) => ({
    id: `${Math.floor(point[0] / budget.tileSize)}:${Math.floor(point[1] / budget.tileSize)}`,
  });
  const roadTiles = new Set();
  const buildingTiles = new Set();
  world.roads.forEach((road) => {
    const mid = road.points[Math.floor(road.points.length / 2)];
    roadTiles.add(tileOf(mid).id);
  });
  world.buildings.forEach((building) => {
    const ring = building.rings[0];
    const cx = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
    const cz = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    buildingTiles.add(tileOf([cx, cz]).id);
  });
  return {
    world,
    provenance: { source, license, version, origin: [...origin] },
    residency,
    projection: project,
    tiles: {
      roads: [...roadTiles].sort(),
      buildings: [...buildingTiles].sort(),
    },
    stats: {
      roads: world.roads.length,
      buildings: world.buildings.length,
      rejected: world.rejected.length,
      load: residency.load.length,
      unload: residency.unload.length,
      retain: residency.retain.length,
      tileSize: budget.tileSize,
      maxTiles: budget.maxTiles,
    },
  };
}
