/**
 * GPU frame timing through EXT_disjoint_timer_query (WebGL 2) with the WebGL 1
 * extension as a fallback. The extension is optional, so every entry point
 * reports support instead of throwing; the viewport keeps rendering when no
 * timer is available.
 */

export const GPU_TIMER_DEFAULTS = Object.freeze({ maxPending: 4, maxSamples: 30 });

function detectTimerExtension(gl) {
  if (!gl || typeof gl.getExtension !== 'function') {
    return { supported: false, api: null, extension: null, reason: 'No WebGL context for GPU timing.' };
  }
  const webgl2 = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (webgl2?.TIME_ELAPSED_EXT != null) return { supported: true, api: 'webgl2', extension: webgl2, reason: null };
  const webgl1 = gl.getExtension('EXT_disjoint_timer_query');
  if (webgl1?.TIME_ELAPSED_EXT != null) return { supported: true, api: 'webgl1', extension: webgl1, reason: null };
  return {
    supported: false,
    api: null,
    extension: null,
    reason: 'EXT_disjoint_timer_query is not available on this device.',
  };
}

/** Public support facts only; the raw WebGL extension stays internal. */
export function gpuTimerSupport(gl) {
  const { supported, api, reason } = detectTimerExtension(gl);
  return { supported, api, reason };
}

function queryBackend(gl, support) {
  const ext = support.extension;
  if (support.api === 'webgl2') {
    return {
      create: () => gl.createQuery(),
      begin: (query) => gl.beginQuery(ext.TIME_ELAPSED_EXT, query),
      end: () => gl.endQuery(ext.TIME_ELAPSED_EXT),
      available: (query) => !!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE),
      result: (query) => gl.getQueryParameter(query, gl.QUERY_RESULT),
      remove: (query) => gl.deleteQuery(query),
      disjoint: () => !!gl.getParameter(ext.GPU_DISJOINT_EXT),
    };
  }
  return {
    create: () => ext.createQueryEXT(),
    begin: (query) => ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, query),
    end: () => ext.endQueryEXT(ext.TIME_ELAPSED_EXT),
    available: (query) => !!ext.getQueryObjectEXT(query, ext.QUERY_RESULT_AVAILABLE_EXT),
    result: (query) => ext.getQueryObjectEXT(query, ext.QUERY_RESULT_EXT),
    remove: (query) => ext.deleteQueryEXT(query),
    disjoint: () => !!gl.getParameter(ext.GPU_DISJOINT_EXT),
  };
}

/**
 * Create a timer around a renderer. Call `begin()` before drawing, `end()` after
 * and `poll()` once per frame; results arrive a frame or two later.
 */
export function createGpuTimer(renderer, {
  maxPending = GPU_TIMER_DEFAULTS.maxPending,
  maxSamples = GPU_TIMER_DEFAULTS.maxSamples,
} = {}) {
  const gl = renderer?.getContext?.() || null;
  const detected = detectTimerExtension(gl);
  const support = { supported: detected.supported, api: detected.api, reason: detected.reason };
  const backend = detected.supported ? queryBackend(gl, detected) : null;
  const pending = [];
  const samples = [];
  let active = null;
  let lastMs = 0;
  let peakMs = 0;
  let dropped = 0;

  const timer = {
    support,
    begin() {
      if (!backend || active) return false;
      active = backend.create();
      backend.begin(active);
      return true;
    },
    end() {
      if (!backend || !active) return false;
      backend.end();
      pending.push(active);
      active = null;
      if (pending.length > maxPending) {
        backend.remove(pending.shift());
        dropped += 1;
      }
      return true;
    },
    /** Collect finished queries; a disjoint GPU invalidates the batch. */
    poll() {
      if (!backend) return timer.report();
      if (backend.disjoint()) {
        pending.splice(0).forEach((query) => backend.remove(query));
        return timer.report();
      }
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const query = pending[index];
        if (!backend.available(query)) continue;
        const ms = Number(backend.result(query)) / 1e6;
        backend.remove(query);
        pending.splice(index, 1);
        if (Number.isFinite(ms) && ms >= 0) {
          lastMs = Math.round(ms * 100) / 100;
          samples.push(lastMs);
          if (samples.length > maxSamples) samples.shift();
          peakMs = Math.max(peakMs, lastMs);
        }
      }
      return timer.report();
    },
    reset() {
      samples.length = 0;
      lastMs = 0;
      peakMs = 0;
      dropped = 0;
    },
    report() {
      const average = samples.length
        ? Math.round((samples.reduce((sum, value) => sum + value, 0) / samples.length) * 100) / 100
        : 0;
      return {
        supported: support.supported,
        api: support.api,
        reason: support.reason,
        lastMs,
        averageMs: average,
        peakMs,
        samples: samples.length,
        pending: pending.length,
        dropped,
      };
    },
  };
  return timer;
}
