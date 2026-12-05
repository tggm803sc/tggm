/**
 * Renderer capability report (W1-22).
 *
 * Summarises the WebGL limits that decide texture size, anisotropy and float
 * render-target support. It is descriptive and returns `available: false`
 * before the viewport exists, so diagnostics can call it at any time.
 */
export const CAPABILITY_REPORT_VERSION = 1;

export function rendererCapabilityReport(renderer) {
  if (!renderer) return { version: CAPABILITY_REPORT_VERSION, available: false };
  const capabilities = renderer.capabilities || {};
  let debug = null;
  let gl = null;
  try {
    gl = renderer.getContext?.() || null;
    debug = gl?.getExtension?.('WEBGL_debug_renderer_info') || null;
  } catch {
    debug = null;
  }
  return {
    version: CAPABILITY_REPORT_VERSION,
    available: true,
    webgl2: Boolean(capabilities.isWebGL2),
    maxTextureSize: Number(capabilities.maxTextureSize) || null,
    maxCubemapSize: Number(capabilities.maxCubemapSize) || null,
    maxAnisotropy: Number(capabilities.getMaxAnisotropy?.()) || null,
    floatVertexTextures: Boolean(capabilities.floatVertexTextures),
    maxVertexUniforms: Number(capabilities.maxVertexUniforms) || null,
    maxFragmentUniforms: Number(capabilities.maxFragmentUniforms) || null,
    pixelRatio: Number(renderer.getPixelRatio?.()) || null,
    vendor: debug ? String(gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) || '') : '',
    renderer: debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) || '') : '',
  };
}

export function capabilitySummary(report) {
  if (!report?.available) return 'Renderer not ready.';
  return [
    report.webgl2 ? 'WebGL 2' : 'WebGL 1',
    `${report.maxTextureSize || '?'}px textures`,
    `${report.maxAnisotropy || '?'}× anisotropy`,
    report.floatVertexTextures ? 'float vertex textures' : 'no float vertex textures',
    `${report.pixelRatio || 1}× pixel ratio`,
  ].join(' · ');
}
