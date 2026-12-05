/**
 * WebGL context-loss bookkeeping.
 *
 * A canvas can lose its GPU context at any time — driver reset, tab eviction,
 * mobile memory pressure. The browser restores it automatically when the page
 * prevents the default loss, so the studio only needs to pause rendering, say
 * what happened and confirm the recovery. Kept free of Three.js so the state
 * machine can be tested without a renderer.
 */

export const CONTEXT_LOST_MESSAGE = 'Graphics context lost — waiting for the browser to restore it.';
export const CONTEXT_RESTORED_MESSAGE = 'Graphics restored.';

export function createContextRecovery() {
  return { lost: false, losses: 0, restorations: 0, lastEventAt: 0 };
}

export function noteContextLost(recovery, { at = Date.now() } = {}) {
  recovery.lost = true;
  recovery.losses += 1;
  recovery.lastEventAt = at;
  const repeats = recovery.losses > 1 ? ` (${recovery.losses} times this session)` : '';
  return { ...recovery, message: `${CONTEXT_LOST_MESSAGE}${repeats}` };
}

export function noteContextRestored(recovery, { at = Date.now() } = {}) {
  recovery.lost = false;
  recovery.restorations += 1;
  recovery.lastEventAt = at;
  return { ...recovery, message: CONTEXT_RESTORED_MESSAGE };
}

/** Plain report for diagnostics and host panels. */
export function contextRecoveryReport(recovery) {
  return {
    state: recovery.lost ? 'lost' : 'ready',
    losses: recovery.losses,
    restorations: recovery.restorations,
    lastEventAt: recovery.lastEventAt || null,
  };
}
