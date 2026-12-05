/**
 * One measured performance budget for the adaptive-quality path.
 *
 * Two references, because they answer different questions. The scene's own
 * first measured window says whether this scene got heavier than it was born;
 * the profile ceiling says whether it was born too heavy to ship at all. A
 * scene with no baseline is not automatically fine.
 *
 * Every field is a counter (draw calls and triangles from the renderer,
 * textures from its memory report, mixers and actors from the session systems
 * that drive them), so a slow frame can be explained instead of merely noticed.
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

/**
 * Absolute per-profile ceilings, so a scene that is born heavy is still over.
 *
 * Anchored on the measured shipped frames rather than invented: 867 draw calls
 * and 516,897 triangles at `pc-high`, and 718 calls / 250,682 triangles on
 * `mobile` (docs/engineering/TGG-GRAPHICS-STUDIO-RUNTIME-MATRIX-2026-11-29.md).
 * Each ceiling leaves the measured frame real headroom — roughly 1.6× the calls
 * and 3.5× the triangles at desktop, 1.25× and 3.5× on mobile, where triangles
 * are not the limiter — so only a genuine spawn leak or unbudgeted layer trips
 * it. Triangles carry more slack because the district's static merge trades
 * draw calls for triangles on purpose.
 */
export const BUDGET_CEILINGS = Object.freeze({
  'mobile-low': Object.freeze({ drawCalls: 900, triangles: 900_000 }),
  'mobile-balanced': Object.freeze({ drawCalls: 1100, triangles: 1_600_000 }),
  'pc-high': Object.freeze({ drawCalls: 1400, triangles: 1_800_000 }),
  'pc-ultra': Object.freeze({ drawCalls: 1800, triangles: 2_600_000 }),
});

/** Legacy profile ids resolve to the shipped profile whose ceiling they share. */
const PROFILE_ALIASES = Object.freeze({
  performance: 'mobile-low',
  mobile: 'mobile-balanced',
  pc: 'pc-high',
  tv: 'pc-ultra',
});

/** The ceiling for a profile id, including the legacy aliases, or null. */
export function budgetCeilingFor(profile) {
  if (!profile) return null;
  return BUDGET_CEILINGS[PROFILE_ALIASES[profile] || profile] || null;
}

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
 * @param {object|null} [input.ceiling] absolute limits; defaults to the profile's
 */
export function createPerformanceBudget({
  profile = null,
  measured = {},
  baseline = null,
  fps = null,
  tolerance = BUDGET_TOLERANCE,
  targetFps = BUDGET_TARGET_FPS,
  ceiling = null,
} = {}) {
  const values = Object.fromEntries(BUDGET_FIELDS.map((field) => [field, finite(measured[field])]));
  const ratios = {};
  if (baseline) {
    BUDGET_FIELDS.forEach((field) => {
      const base = finite(baseline[field]);
      if (base > 0) ratios[field] = round(values[field] / base);
    });
  }
  const limits = ceiling || budgetCeilingFor(profile);
  const ceilingRatios = {};
  const overCeiling = [];
  if (limits) {
    BUDGET_TRIPPING_FIELDS.forEach((field) => {
      const limit = finite(limits[field]);
      if (limit <= 0) return;
      ceilingRatios[field] = round(values[field] / limit);
      if (values[field] > limit) overCeiling.push(field);
    });
  }
  // A field is over if it drifted above the scene's own baseline or is above
  // the absolute profile ceiling. The first window has no baseline, but the
  // ceiling already applies to it — that is how a scene born too heavy reads as
  // over instead of warming.
  const over = BUDGET_TRIPPING_FIELDS.filter(
    (field) => ratios[field] > tolerance || overCeiling.includes(field),
  );
  const slow = Number.isFinite(fps) && fps > 0 && fps < targetFps;
  const status = over.length || slow ? 'over' : !baseline ? 'warming' : 'ok';
  return {
    profile,
    status,
    targetFps,
    tolerance,
    fps: Number.isFinite(fps) ? fps : null,
    measured: values,
    baseline: baseline ? Object.fromEntries(BUDGET_FIELDS.map((field) => [field, finite(baseline[field])])) : null,
    ceiling: limits
      ? Object.fromEntries(BUDGET_TRIPPING_FIELDS.map((field) => [field, finite(limits[field])]))
      : null,
    ratios,
    ceilingRatios,
    over,
    overCeiling,
  };
}

/** The counter that tripped hardest, or null — the one worth naming in a toast. */
export function budgetPressure(budget) {
  if (!budget || budget.status !== 'over') return null;
  const ceilings = new Set(budget.overCeiling || []);
  const tripped = (budget.over || [])
    .map((field) => (ceilings.has(field)
      ? { field, ratio: budget.ceilingRatios?.[field] ?? null, source: 'ceiling' }
      : { field, ratio: budget.ratios[field] || 0, source: 'baseline' }))
    .sort((a, b) => (b.ratio ?? Infinity) - (a.ratio ?? Infinity))[0];
  return tripped || (Number.isFinite(budget.fps) ? { field: 'fps', ratio: null, source: 'fps' } : null);
}
