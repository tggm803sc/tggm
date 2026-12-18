/**
 * Game spawn configuration (W5-08). A spawn is a plain [x, y, z] array so it
 * survives project serialization, manifests and the exported controller.
 */

export const SPAWN_COORD_MAX = 10000;
export const SPAWN_POINTS_MAX = 8;

export function normaliseSpawn(value, fallback = null) {
  const source = Array.isArray(value) ? value : null;
  if (!source || source.length < 3) return fallback ? [...fallback] : null;
  const coords = source.slice(0, 3).map((entry) => {
    const number = Number(entry);
    if (!Number.isFinite(number)) return null;
    return Math.max(-SPAWN_COORD_MAX, Math.min(SPAWN_COORD_MAX, Math.round(number * 1000) / 1000));
  });
  if (coords.some((entry) => entry === null)) return fallback ? [...fallback] : null;
  return coords;
}

export function normaliseSpawnPoints(value) {
  return (Array.isArray(value) ? value : [])
    .slice(0, SPAWN_POINTS_MAX)
    .map((entry, index) => {
      const spawn = normaliseSpawn(entry?.spawn ?? entry?.position ?? entry, null);
      if (!spawn) return null;
      const name = String(entry?.name || `Spawn ${index + 1}`).replace(/\s+/g, ' ').trim().slice(0, 40);
      return { name: name || `Spawn ${index + 1}`, spawn };
    })
    .filter(Boolean);
}

export function activeSpawnIndex(game = {}) {
  const points = normaliseSpawnPoints(game?.spawns);
  if (!points.length) return 0;
  const index = Number(game?.spawnIndex);
  return Number.isFinite(index) ? Math.min(points.length - 1, Math.max(0, Math.trunc(index))) : 0;
}

export function activeSpawnPoint(game = {}) {
  const points = normaliseSpawnPoints(game?.spawns);
  if (points.length) {
    const index = activeSpawnIndex(game);
    return { ...points[index], index };
  }
  const legacy = normaliseSpawn(game?.spawn, null);
  return legacy ? { name: 'Spawn 1', spawn: legacy, index: 0 } : null;
}

/** Read the active spawn, or null when the project has none. */
export function configuredSpawn(game = {}) {
  return activeSpawnPoint(game)?.spawn ?? null;
}

export function spawnLabel(spawn) {
  const point = normaliseSpawn(spawn);
  if (!point) return 'Automatic (scene character or camera target)';
  return `${point[0].toFixed(2)}, ${point[1].toFixed(2)}, ${point[2].toFixed(2)}`;
}
