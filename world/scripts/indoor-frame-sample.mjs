/** QA-only frame timing for an existing normal-input walking segment.
 * Serialized by Playwright; do not reference module scope inside these two
 * page functions. No gameplay mutation, storage, or network. */
export function beginIndoorSample() {
  const key = '__TGG_QA_INDOOR_FRAME_SAMPLE__';
  window[key]?.stop();
  const gaps = [];
  let previous = null;
  let frameId = 0;
  const reset = () => { previous = null; };
  function frame(now) {
    if (document.hidden) previous = null;
    else {
      if (previous !== null && now > previous && gaps.length < 4096) gaps.push(now - previous);
      previous = now;
    }
    if (gaps.length < 4096) frameId = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', reset);
  window[key] = {
    stop() {
      cancelAnimationFrame(frameId);
      document.removeEventListener('visibilitychange', reset);
      delete window[key];
      return gaps;
    },
  };
  frameId = requestAnimationFrame(frame);
}

export function endIndoorSample() {
  return window.__TGG_QA_INDOOR_FRAME_SAMPLE__?.stop() || [];
}

export function summarizeIndoorGaps(gaps = []) {
  const sorted = gaps.filter((value) => Number.isFinite(value) && value > 0).sort((a,b) => a-b);
  const n = sorted.length;
  const ms = value => Number(value.toFixed(2));
  const at = q => ms(sorted[Math.ceil(n * q) - 1]);
  return {
    intervals: n,
    capped: n >= 4096,
    observedMs: ms(sorted.reduce((sum, value) => sum + value, 0)),
    p50Ms: n ? at(0.50) : null,
    p95Ms: n >= 20 ? at(0.95) : null,
    maxMs: n ? at(1) : null,
    over50Ms: sorted.filter(value => value > 50).length,
    over100Ms: sorted.filter(value => value > 100).length,
  };
}
