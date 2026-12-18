/**
 * Scene-level draw-call report for the active render profile.
 *
 * The pure budget maths live in `core/draw-budget.js`; this module adds the
 * live renderer read and the rolling meter the viewport maintains each frame.
 */
import { currentRenderProfile } from './render-profiles.js';
import { drawCallBudget, drawCallReport } from '../core/draw-budget.js';
import { view } from '../core/scene.js';

export function sceneDrawReport() {
  const profile = currentRenderProfile();
  const base = drawCallReport(view.renderer?.info, { profile: profile.id, budget: drawCallBudget(profile.id) });
  const meter = view.drawMeter?.report?.();
  return {
    ...base,
    supported: !!view.renderer,
    average: meter?.average ?? base.calls,
    peak: meter?.peak ?? base.calls,
    samples: meter?.samples ?? 0,
  };
}
