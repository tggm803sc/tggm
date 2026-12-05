/**
 * Draw-call budget maths. `renderer.info.render.calls` counts the draw calls of
 * the last frame; budgets are per render profile and the meter keeps a short
 * rolling average and a session peak for diagnostics.
 */

export const DRAW_CALL_BUDGETS = Object.freeze({
  desktop: 1200,
  balanced: 800,
  mobile: 320,
  cinematic: 1500,
  battery: 200,
});

export function drawCallBudget(profile = 'desktop') {
  return DRAW_CALL_BUDGETS[profile] ?? DRAW_CALL_BUDGETS.desktop;
}

export function drawCallReport(info, { profile = 'desktop', budget } = {}) {
  const calls = Math.max(0, Math.round(Number(info?.render?.calls) || 0));
  const triangles = Math.max(0, Math.round(Number(info?.render?.triangles) || 0));
  const limit = Number(budget) > 0 ? Math.round(Number(budget)) : drawCallBudget(profile);
  const ratio = limit > 0 ? calls / limit : 0;
  const level = ratio > 1 ? 'over' : ratio > 0.75 ? 'near' : 'ok';
  const warning = level === 'ok'
    ? null
    : `Draw calls ${level === 'over' ? 'exceed' : 'are near'} the ${profile} budget (${calls}/${limit}).`;
  return {
    calls,
    triangles,
    budget: limit,
    profile,
    ratio: Math.round(ratio * 100) / 100,
    level,
    warning,
  };
}

/** Rolling draw-call meter: last frame, short average and session peak. */
export function createDrawCallMeter({ frames = 90 } = {}) {
  const samples = [];
  let calls = 0;
  let triangles = 0;
  let peak = 0;
  const meter = {
    sample(info) {
      calls = Math.max(0, Math.round(Number(info?.render?.calls) || 0));
      triangles = Math.max(0, Math.round(Number(info?.render?.triangles) || 0));
      peak = Math.max(peak, calls);
      if (frames > 0) {
        samples.push(calls);
        if (samples.length > frames) samples.shift();
      }
      return meter.report();
    },
    reset() {
      samples.length = 0;
      calls = 0;
      triangles = 0;
      peak = 0;
    },
    report() {
      const average = samples.length
        ? Math.round(samples.reduce((sum, value) => sum + value, 0) / samples.length)
        : calls;
      return { calls, triangles, average, peak, samples: samples.length };
    },
  };
  return meter;
}
