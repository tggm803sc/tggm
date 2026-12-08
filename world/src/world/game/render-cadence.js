/** Renderer-independent frame pacing. Never use only the last RAF delta
 * when throttling the render callback: that halves gameplay time at 60 Hz. */
export function createRenderCadence() {
  return { phase: 0, pending: 0 };
}

export function advanceRenderCadence(state, tick, interval = 0) {
  const dt = Number.isFinite(tick) ? Math.max(0, Math.min(0.05, tick)) : 0;
  const period = Number.isFinite(interval) && interval > 0 ? interval : 0;
  state.pending = Math.min(0.1, state.pending + dt);
  state.phase += dt;
  if (period && state.phase + 1e-9 < period) return { render: false, delta: 0 };
  // Preserve pacing remainder, but do not re-simulate already consumed time.
  state.phase = period ? Math.max(0, state.phase - period * Math.max(1, Math.floor((state.phase + 1e-9) / period))) : 0;
  const delta = state.pending;
  state.pending = 0;
  return { render: true, delta };
}

/** Desktop keeps the existing 45 FPS threshold. A 30 FPS capped device is
 * healthy near its own target, not automatically 15 FPS below budget. */
export function minimumProfileFps(frameRate) {
  return Number.isFinite(frameRate) && frameRate > 0 ? Math.min(45, frameRate * 0.9) : 45;
}
