/**
 * Terrain collision tags (W5-35).
 *
 * Terrain is walkable by construction, so the exported game needs to identify
 * heightfield meshes without guessing from names. New terrain carries
 * `userData.gameTag = 'terrain'`; older projects only have `userData.terrain`,
 * which is equally authoritative here. These helpers describe the collision
 * surfaces for the export manifest and never mutate the scene.
 */

import { DEFAULT_MAX_SLOPE_DEG, normaliseMaxSlope } from './slope-limits.js';

export const TERRAIN_COLLISION_VERSION = 1;
export const TERRAIN_GAME_TAG = 'terrain';

const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const label = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) || null : null);

/** Collision tag for one object, or null when it is not terrain. */
export function terrainCollisionTag(node) {
  const terrain = node?.userData?.terrain;
  const tagged = node?.userData?.gameTag === TERRAIN_GAME_TAG;
  if (!terrain && !tagged) return null;
  return {
    name: label(node.name, 64) || label(node.userData?.id, 64) || 'Terrain',
    walkable: true,
    maxSlopeDeg: normaliseMaxSlope(terrain?.maxSlopeDeg, DEFAULT_MAX_SLOPE_DEG),
    size: num(terrain?.size),
    segments: num(terrain?.segments),
    preset: label(terrain?.preset, 32),
    surface: {
      material: label(node?.material?.name, 64),
      layers: (() => {
        const layers = node?.material?.userData?.terrainLayers;
        if (!layers || typeof layers !== 'object') return 0;
        return ['low', 'mid', 'high', 'rock'].filter((key) => key in layers).length;
      })(),
    },
    lod: {
      levels: Array.isArray(node?.userData?.terrainLod?.levels) ? node.userData.terrainLod.levels.length : 0,
      active: num(node?.userData?.terrainLod?.active),
    },
  };
}

/** Every terrain collision surface under `root`, in traversal order. */
export function collectTerrainCollision(root) {
  const entries = [];
  root?.traverse?.((node) => {
    const tag = terrainCollisionTag(node);
    if (tag) entries.push(tag);
  });
  return entries;
}
