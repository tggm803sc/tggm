import { beginHandoffPhases } from './handoff-phases.js';
// Device Lab: local-only, opt-in browser callback gaps (not GPU timings).
const MAX_DURATION = 15000;
const MAX_SAMPLES = 3000;
export function summarizeFrameGaps(gaps, elapsedMs, reason) {
  const sorted = [...gaps].sort((a, b) => a - b);
  const round = n => Math.round(n * 10) / 10;
  const percentile = p => sorted.length ? round(sorted[Math.ceil(p * sorted.length) - 1]) : null;
  return {
    reason,
    elapsedMs: round(elapsedMs),
    samples: sorted.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    worstMs: percentile(1),
    over50Ms: sorted.filter(ms => ms > 50).length,
    over100Ms: sorted.filter(ms => ms > 100).length,
    over250Ms: sorted.filter(ms => ms > 250).length,
  };
}

export function createFrameCapture({ requestFrame, cancelFrame, clock, complete }) {
  let run = null;
  function stop(reason = 'manual') {
    if (!run) return;
    const snapshot = run;
    run = null;
    if (snapshot.handle != null) cancelFrame(snapshot.handle);
    complete(summarizeFrameGaps(snapshot.gaps, clock() - snapshot.started, reason));
  }
  function start() {
    if (run) return false;
    const active = { started: clock(), gaps: [], last: null, handle: null };
    run = active;
    function tick(stamp) {
      if (run !== active) return;
      if (active.last !== null && stamp > active.last) active.gaps.push(stamp - active.last);
      active.last = stamp;
      if (clock() - active.started >= MAX_DURATION || active.gaps.length >= MAX_SAMPLES) {
        stop('limit');
      } else {
        active.handle = requestFrame(tick);
      }
    }
    active.handle = requestFrame(tick);
    return true;
  }
  return { start, stop };
}

export function installFrameCapture(win = window, doc = document) {
  const box = doc.createElement('aside');
  box.setAttribute('aria-label', 'Local Device Lab frame capture');
  box.style.cssText = 'position:fixed;top:max(3px,env(safe-area-inset-top));right:3px;z-index:10000;max-width:calc(100vw - 12px);padding:6px;background:#101219;color:#fff;border-radius:6px;font:13px system-ui;pointer-events:auto';
  const button = doc.createElement('button');
  const summary = doc.createElement('pre');
  summary.style.cssText = 'max-height:25vh;overflow:auto;margin:4px 0 0';
  summary.setAttribute('aria-live', 'polite');
  button.type = 'button';
  button.textContent = 'Record drive (15 sec)';
  summary.textContent = 'Local Device Lab · start after entering the car.';
  box.append(button, summary);
  doc.body.append(box);

  let running = false;
  let finishPhases;
  const capture = createFrameCapture({
    requestFrame: callback => win.requestAnimationFrame(callback),
    cancelFrame: id => win.cancelAnimationFrame(id),
    clock: () => win.performance.now(),
    complete: report => {
      running = false;
      const handoffPhases = finishPhases?.();
      finishPhases = null;
      if (handoffPhases && Object.keys(handoffPhases).length) report.handoffPhases = handoffPhases;
      button.textContent = 'Record drive (15 sec)';
      summary.textContent = report.samples
        ? JSON.stringify(report, null, 2)
        : 'No foreground frames sampled (' + report.reason + ').';
    },
  });
  button.addEventListener('click', () => {
    if (running) return capture.stop();
    if (doc.hidden || !capture.start()) return;
    finishPhases = beginHandoffPhases();
    running = true;
    button.textContent = 'Stop recording';
    summary.textContent = 'Recording foreground browser frame gaps…';
  });
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) capture.stop('hidden');
  });
  win.addEventListener('pagehide', () => capture.stop('pagehide'));
}
