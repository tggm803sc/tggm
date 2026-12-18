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

/** Read device identity without owning, creating or losing a GPU context. */
export function inspectWebGlRenderer(renderer) {
  try {
    const gl = renderer.getContext();
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return (extension && gl.getParameter(extension.UNMASKED_RENDERER_WEBGL))
      || gl.getParameter(gl.RENDERER) || null;
  } catch {
    return null;
  }
}

/** Verify a document once; title → gameplay reuses the positive capability.
 * Release the scratch context immediately and retry unsuccessful probes.
 */
export function createWebGlSupportProbe(getDocument = () => globalThis.document) {
  const supported = new WeakSet();
  return () => {
    try {
      const doc = getDocument();
      if (!doc) return false;
      if (supported.has(doc)) return true;
      const canvas = doc.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return false;
      supported.add(doc);
      try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* optional cleanup */ }
      return true;
    } catch {
      return false;
    }
  };
}
