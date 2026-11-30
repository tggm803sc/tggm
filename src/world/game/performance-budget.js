/**
 * One measured performance budget for the adaptive-quality path.
 *
 * The quality profile is a ceiling; this object says what the renderer is
 * actually doing against the scene's own first measured window. Every field is
 * a counter (draw calls and triangles from the renderer, textures from its
 * memory report, mixers and actors from the session systems that drive them),
 * so a slow frame can be explained instead of merely noticed.
 *
 * Pure: no renderer, no DOM, so the policy is testable in Node.
 */

/** The counters the budget carries, in report order. */
export const BUDGET_FIELDS = ['drawCalls', 'triangles', 'textures', 'mixers', 'actors'];

/** A window may drift this far above its baseline before it counts as over. */
export const BUDGET_TOLERANCE = 1.25;

/** Below this measured frame rate the budget is over regardless of counters. */
export const BUDGET_TARGET_FPS = 45;

/** Only these fields can trip the adaptive path: resolution does not change them. */
export const BUDGET_TRIPPING_FIELDS = ['drawCalls', 'triangles'];

const round = (value) => Math.round(value * 100) / 100;
const finite = (value) => (Number.isFinite(value) ? value : 0);

/**
 * @param {object} input
 * @param {string|null} [input.profile] shipped quality profile id
 * @param {object} [input.measured] current window's counters
 * @param {object|null} [input.baseline] the scene's first measured window
 * @param {number|null} [input.fps] frame rate of the same window
 * @param {number} [input.tolerance] allowed drift above the baseline
 * @param {number} [input.targetFps] frame rate that must hold
 */
export function createPerformanceBudget({
  profile = null,
  measured = {},
  baseline = null,
  fps = null,
  tolerance = BUDGET_TOLERANCE,
  targetFps = BUDGET_TARGET_FPS,
} = {}) {
  const values = Object.fromEntries(BUDGET_FIELDS.map((field) => [field, finite(measured[field])]));
  const ratios = {};
  if (baseline) {
    BUDGET_FIELDS.forEach((field) => {
      const base = finite(baseline[field]);
      if (base > 0) ratios[field] = round(values[field] / base);
    });
  }
  const over = BUDGET_TRIPPING_FIELDS.filter((field) => ratios[field] > tolerance);
  const slow = Number.isFinite(fps) && fps > 0 && fps < targetFps;
  // Without a baseline there is nothing to compare against yet, so the budget
  // reports 'warming' rather than pretending the first frame is the truth.
  const status = !baseline ? 'warming' : over.length || slow ? 'over' : 'ok';
  return {
    profile,
    status,
    targetFps,
    tolerance,
    fps: Number.isFinite(fps) ? fps : null,
    measured: values,
    baseline: baseline ? Object.fromEntries(BUDGET_FIELDS.map((field) => [field, finite(baseline[field])])) : null,
    ratios,
    over,
  };
}

/** The counter that tripped first, or null — the one worth naming in a toast. */
export function budgetPressure(budget) {
  if (!budget || budget.status !== 'over') return null;
  const tripped = budget.over
    .map((field) => ({ field, ratio: budget.ratios[field] || 0 }))
    .sort((a, b) => b.ratio - a.ratio)[0];
  return tripped || (Number.isFinite(budget.fps) ? { field: 'fps', ratio: null } : null);
}
