/**
 * Moving platforms (W5-41). A tagged platform keeps its authored transform as
 * the base and is offset procedurally, so Play mode can stand on it without
 * accumulating drift.
 */
export const MOVING_PLATFORM_TAG = 'movingPlatform';

export function normalisePlatformMotion(value = {}) {
  const axis = ['x', 'y', 'z'].includes(value.axis) ? value.axis : 'x';
  const amplitude = Math.min(8, Math.max(0.05, Number(value.amplitude) || 1));
  const speed = Math.min(3, Math.max(0.05, Number(value.speed) || 0.5));
  const phase = Number.isFinite(Number(value.phase)) ? Number(value.phase) : 0;
  return { axis, amplitude, speed, phase, kind: 'sine' };
}

export function platformOffset(motion, time = 0) {
  const normal = normalisePlatformMotion(motion);
  const amount = Math.sin(time * normal.speed * Math.PI * 2 + normal.phase) * normal.amplitude;
  return { x: normal.axis === 'x' ? amount : 0, y: normal.axis === 'y' ? amount : 0, z: normal.axis === 'z' ? amount : 0 };
}

export function tagMovingPlatform(object, motion = {}) {
  if (!object?.userData) return { ok: false, message: 'That object cannot move.' };
  object.userData.movingPlatform = normalisePlatformMotion(motion);
  object.userData.gameTag = object.userData.gameTag || 'platform';
  return { ok: true, motion: object.userData.movingPlatform, message: `Moving platform: ${object.userData.movingPlatform.axis} ±${object.userData.movingPlatform.amplitude}.` };
}

export function collectMovingPlatforms(root) {
  const list = [];
  root?.traverse?.((object) => {
    if (!object?.userData?.movingPlatform) return;
    // Play mode starts from the authored transform so studio edits made
    // between runs never leave a stale base behind.
    object.userData.movingPlatformBase = object.position.toArray();
    list.push(object);
  });
  return list;
}

export function updateMovingPlatforms(objects, time = 0) {
  (Array.isArray(objects) ? objects : []).forEach((object) => {
    const base = object?.userData?.movingPlatformBase;
    if (!base) return;
    const offset = platformOffset(object.userData.movingPlatform, time);
    object.position.set(base[0] + offset.x, base[1] + offset.y, base[2] + offset.z);
    object.updateMatrixWorld?.(true);
  });
}
