import * as THREE from 'three';
import { buildFootprints } from './buildings.js';
import { buildingBounds, buildingCentre, placeAt } from './dataset.js';

const distanceTo = ({ x, z }, b) => Math.hypot(
  Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ),
);

/**
 * Build imported scenery one visible tile at a time instead of eagerly
 * extruding every footprint. This is only for geography outside a separately
 * authored playable district. It never supplies roads or collision.
 */
export function buildFootprintStream(data, {
  transform = {}, quality = 'low', radius = 720, heightAt, skip,
  cellSize = 160, loadWithin = 218, releaseBeyond = 280, maxTiles = 4, onBuildingsAdded = null,
} = {}) {
  const group = new THREE.Group();
  group.name = 'geo-buildings';
  const tiles = new Map();
  let considered = 0;
  for (const building of data.buildings) {
    const centre = buildingCentre(building);
    if (Math.hypot(centre.x, centre.z) > radius || skip?.(building, centre)) continue;
    const centreScene = placeAt(transform, centre.x, centre.z);
    const key = Math.floor(centreScene.x / cellSize) + ':' + Math.floor(centreScene.z / cellSize);
    let tile = tiles.get(key);
    if (!tile) {
      tile = { key, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, buildings: [] };
      tiles.set(key, tile);
    }
    const b = buildingBounds(building);
    for (const [x, z] of [[b.minX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.minZ], [b.maxX, b.maxZ]]) {
      const q = placeAt(transform, x, z);
      tile.minX = Math.min(tile.minX, q.x);
      tile.maxX = Math.max(tile.maxX, q.x);
      tile.minZ = Math.min(tile.minZ, q.z);
      tile.maxZ = Math.max(tile.maxZ, q.z);
    }
    tile.buildings.push(building);
    considered++;
  }

  const residents = new Map();
  const stats = {
    draws: 0, triangles: 0, buildings: 0, considered, totalTiles: tiles.size, residentTiles: 0,
  };
  let disposed = false;
  let bucketX, bucketZ;
  let pending = [];

  function drop(key) {
    const tile = residents.get(key);
    group.remove(tile.group);
    tile.dispose();
    residents.delete(key);
    stats.draws -= tile.stats.draws;
    stats.triangles -= tile.stats.triangles;
    stats.buildings -= tile.stats.buildings;
    stats.residentTiles--;
  }

  return {
    group,
    stats,
    colliders: [],
    update(position) {
      if (disposed || !Number.isFinite(position?.x) || !Number.isFinite(position?.z)) return;
      const nextX = Math.floor(position.x / 8);
      const nextZ = Math.floor(position.z / 8);
      if (nextX !== bucketX || nextZ !== bucketZ) {
        bucketX = nextX;
        bucketZ = nextZ;
        const chosen = [...tiles.values()].map(tile => ({ tile, distance: distanceTo(position, tile) }))
          .filter(({ tile, distance }) => distance <= (residents.has(tile.key) ? releaseBeyond : loadWithin))
          .sort((a, b) => a.distance - b.distance || a.tile.key.localeCompare(b.tile.key))
          .slice(0, maxTiles).map(({ tile }) => tile);
        const keep = new Set(chosen.map(tile => tile.key));
        for (const key of residents.keys()) if (!keep.has(key)) drop(key);
        pending = chosen.filter(tile => !residents.has(tile.key));
      }

      // Building a tile extrudes and merges the source polygons; at most one
      // tile pays that CPU cost per frame, including when a scene first appears.
      const tile = pending.shift();
      if (!tile) return;
      const part = buildFootprints({ ...data, buildings: tile.buildings },
        { transform, quality, radius, heightAt });
      part.group.name = 'geo-building-tile:' + tile.key;
      group.add(part.group);
      onBuildingsAdded?.(part.group);
      residents.set(tile.key, part);
      stats.draws += part.stats.draws;
      stats.triangles += part.stats.triangles;
      stats.buildings += part.stats.buildings;
      stats.residentTiles++;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      pending = [];
      for (const key of residents.keys()) drop(key);
    },
  };
}
