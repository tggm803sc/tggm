/**
 * Pure launch/action plans for the Creative Universe hub and shared catalog.
 * Keeping these maps free of DOM code makes the hub wiring testable in Node.
 */
export const HUB_MODE = 'universe';

export const STUDIO_LAUNCH_PLANS = {
  create: { mode: 'create' },
  scan: { mode: 'scan', overlay: 'scan', tab: 'object' },
  character: { mode: 'character' },
  motion: { mode: 'animate', overlay: 'mocap' },
  animate: { mode: 'animate' },
  vfx: { mode: 'vfx' },
  film: { mode: 'film' },
  game: { mode: 'game' },
  library: { mode: 'library' },
};

export function studioLaunchPlan(id) {
  return STUDIO_LAUNCH_PLANS[id] || null;
}

/**
 * Translate a normalized catalog entry into the action the hub should take.
 * Scene entries only become studio jumps when their Three.js object is alive.
 */
export function assetActionPlan(entry) {
  if (!entry) return { type: 'unavailable', reason: 'No asset was selected.' };
  if (entry.source === 'library') {
    if (!entry.asset) return { type: 'unavailable', reason: 'The library payload is missing.' };
    return { type: 'library-insert' };
  }
  if (entry.kind === 'character') {
    if (!entry.object?.isObject3D) return { type: 'unavailable', reason: 'That character is no longer in the scene.' };
    return { type: 'studio-jump', mode: 'character', select: entry.object };
  }
  if (entry.kind === 'object') {
    if (!entry.object?.isObject3D) return { type: 'unavailable', reason: 'That object is no longer in the scene.' };
    return { type: 'studio-jump', mode: 'create', select: entry.object };
  }
  if (entry.kind === 'clip') {
    return { type: 'clip', clipId: entry.refId, mode: 'animate' };
  }
  if (entry.kind === 'film') {
    return { type: 'film', mode: 'film' };
  }
  return { type: 'unavailable', reason: `The ${entry.kind || 'asset'} type cannot be opened here.` };
}
