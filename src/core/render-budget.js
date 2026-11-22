/**
 * Frame-budget maths shared by the render loop, render profiles and the
 * viewport overlays. Pure functions only: no renderer, DOM or app state, so the
 * frame cap, cinematic bars and adaptive resolution can be tested in Node.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));

/** Cap-aware render gate: true when this frame is allowed to draw. */
export function shouldRenderFrame(now, last, cap) {
  const fps = Number(cap);
  if (!Number.isFinite(fps) || fps <= 0) return true;
  return !last || now - last >= 1000 / fps;
}

/**
 * Letterbox bars for a target aspect. `fraction` is the height of each bar as a
 * share of the viewport, so CSS can use it directly as a percentage.
 */
export function letterboxBars({ frame = 2.39, aspect = 16 / 9 } = {}) {
  const target = Number(frame) > 0 ? Number(frame) : 0;
  const ratio = Number(aspect) > 0 ? Number(aspect) : 1;
  if (!target || ratio >= target) return { frame: target, fraction: 0, visible: false };
  const fraction = (1 - ratio / target) / 2;
  return {
    frame: target,
    fraction: Math.round(fraction * 10000) / 10000,
    visible: fraction > 0.0005,
  };
}

/**
 * Next pixel ratio for a measured frame time. Slow frames lower the ratio, fast
 * frames raise it, and a deadband around the target prevents oscillation.
 */
export function adaptivePixelRatio({
  current = 1,
  renderMs = 16.7,
  targetMs = 16.7,
  min = 0.5,
  max = 2,
  step = 0.1,
  deadband = 0.15,
} = {}) {
  const ratio = clamp(current, min, max);
  const time = Number(renderMs);
  const target = Number(targetMs) > 0 ? Number(targetMs) : 16.7;
  if (!Number.isFinite(time) || time <= 0) return ratio;
  const slow = time > target * (1 + deadband);
  const fast = time < target * (1 - deadband);
  if (!slow && !fast) return ratio;
  const next = slow ? ratio - step : ratio + step;
  return Math.round(clamp(next, min, max) * 100) / 100;
}

/** Device pixel ratio as a safe multiplier, clamped to the profile's base. */
export function clampPixelRatio(base, devicePixelRatio = 1) {
  const device = Number(devicePixelRatio) > 0 ? Number(devicePixelRatio) : 1;
  const cap = Number(base) > 0 ? Number(base) : 1;
  return Math.round(Math.min(device, cap) * 100) / 100;
}
