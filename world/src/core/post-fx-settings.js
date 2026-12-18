/**
 * Post-processing render decisions (W3-40).
 *
 * Bloom and motion blur share one composer. The composer is needed when either
 * effect is enabled, and blur damping is clamped so the pass cannot be left at
 * an invalid value.
 */
export const MOTION_BLUR_DAMP = 0.82;

export function motionBlurConfig(enabled, damp = MOTION_BLUR_DAMP) {
  const value = Number(damp);
  return {
    enabled: Boolean(enabled),
    damp: Number.isFinite(value) ? Math.min(0.98, Math.max(0.1, value)) : MOTION_BLUR_DAMP,
  };
}

export function needsComposer(settings = {}) {
  return Boolean(settings.bloom || settings.motionBlur || settings.dof || settings.colorGrade);
}
