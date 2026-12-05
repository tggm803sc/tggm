/**
 * Collectible types (W5-15). Each type has a stable score and presentation
 * colour; the type travels through Play mode, the export manifest and the
 * standalone controller.
 */
export const COLLECTIBLE_TYPES = Object.freeze({
  signal: { id: 'signal', label: 'Signal node', score: 100, color: '#1de9b6' },
  crystal: { id: 'crystal', label: 'Crystal shard', score: 150, color: '#f5b544' },
  core: { id: 'core', label: 'Power core', score: 250, color: '#ff4fa3' },
  echo: { id: 'echo', label: 'Echo fragment', score: 300, color: '#8b5cf6' },
});

export const COLLECTIBLE_TYPE_IDS = Object.freeze(Object.keys(COLLECTIBLE_TYPES));

export function collectibleType(id) {
  return COLLECTIBLE_TYPES[id] || COLLECTIBLE_TYPES.signal;
}

export function normaliseCollectibleType(id) {
  return COLLECTIBLE_TYPE_IDS.includes(id) ? id : 'signal';
}

export function collectibleScore(objectOrType) {
  const raw = typeof objectOrType === 'string' ? objectOrType : objectOrType?.userData?.collectibleType;
  return collectibleType(normaliseCollectibleType(raw)).score;
}

export function tagCollectibleType(object, type = 'signal') {
  if (!object?.userData) return { ok: false, message: 'That object cannot become a collectible.' };
  const id = normaliseCollectibleType(type);
  object.userData.gameTag = 'pickup';
  object.userData.collectibleType = id;
  return { ok: true, type: id, ...collectibleType(id), message: `${collectibleType(id).label} · ${collectibleType(id).score} points.` };
}

export function collectibleSummary(objects = []) {
  const counts = Object.fromEntries(COLLECTIBLE_TYPE_IDS.map((id) => [id, 0]));
  (Array.isArray(objects) ? objects : []).forEach((object) => {
    if (object?.userData?.gameTag !== 'pickup') return;
    counts[normaliseCollectibleType(object.userData.collectibleType)] += 1;
  });
  return counts;
}
