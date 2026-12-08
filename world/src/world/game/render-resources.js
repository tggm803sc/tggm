/** Keep the post-processing pipeline at the renderer's actual pixel ratio.
 * Three's EffectComposer stores its own ratio; renderer.setPixelRatio alone
 * does not resize its targets. Pass sizes are owned by the composer.
 */
export function resizePostChain(composer, renderer, width, height) {
  if (!composer) return false;
  const ratio = renderer.getPixelRatio();
  composer.setPixelRatio(Number.isFinite(ratio) && ratio > 0 ? ratio : 1);
  composer.setSize(Math.max(1, Number(width) || 1), Math.max(1, Number(height) || 1));
  return true;
}

/** The composer's dispose() releases its targets, not every added pass.
 * Dispose each owned pass once before releasing the composer itself.
 */
export function disposePostChain(composer) {
  if (!composer) return false;
  for (const pass of new Set(composer.passes || [])) pass?.dispose?.();
  composer.dispose?.();
  return true;
}
