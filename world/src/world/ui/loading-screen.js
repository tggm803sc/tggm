/**
 * TGG World loading screen.
 *
 * The overlay is in `world.html` so it paints with the document, before any
 * module script runs — that is what stops the black rectangle a WebGL canvas
 * shows between first paint and first rendered frame. This module only moves it
 * forward through milestones the game can actually observe.
 *
 * There is deliberately no percentage: the world has no single measurable
 * total (scene build, identity stream and mission data are independent), and a
 * fabricated number is worse than an honest stage label. The bar fills by
 * completed milestones, which is real progress.
 */

let loadingErrorHooked = false;

const STAGES = [
  { key: 'boot', label: 'Starting Meridian' },
  { key: 'scene', label: 'Building the district' },
  { key: 'player', label: 'Placing you on the street' },
  { key: 'render', label: 'Lighting the city' },
  { key: 'ready', label: 'Ready' },
];

function resolveRoot() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('world-loading');
}

export function createLoadingScreen({ root = resolveRoot() } = {}) {
  let current = 'boot';
  let finished = false;
  let failed = false;
  let retryAction = null;
  const reached = new Set(['boot']);

  const el = root;
  const label = el?.querySelector('[data-load-label]');
  const step = el?.querySelector('[data-load-step]');
  const bar = el?.querySelector('[data-load-bar]');
  const errorBox = el?.querySelector('[data-load-error]');
  const errorText = el?.querySelector('[data-load-error-text]');
  const retry = el?.querySelector('[data-load-retry]');

  function paint() {
    if (!el) return;
    const index = Math.max(0, STAGES.findIndex((stage) => stage.key === current));
    const stage = STAGES[index] || STAGES[0];
    if (label) label.textContent = stage.label;
    if (step) step.textContent = `Stage ${index + 1} of ${STAGES.length}`;
    if (bar) bar.style.setProperty('--load-progress', `${((index + 1) / STAGES.length) * 100}%`);
    el.dataset.stage = current;
    if (bar) bar.setAttribute('aria-valuenow', String(index + 1));
    if (bar) bar.setAttribute('aria-valuemax', String(STAGES.length));
    el.querySelectorAll('[data-load-tick]').forEach((tick) => {
      const key = tick.getAttribute('data-load-tick');
      tick.classList.toggle('is-done', reached.has(key));
    });
  }

  /**
   * Reveal the overlay. It is hidden in the markup until the world actually
   * starts building, because the session (and therefore this controller) is
   * constructed while the menu is still on screen — showing it from the start
   * covered the menu and swallowed the button that enters the world.
   */
  function show() {
    if (finished || failed || !el) return;
    el.classList.add('is-active');
  }

  function stage(key, detail = null) {
    if (finished || failed) return;
    if (!STAGES.some((entry) => entry.key === key)) return;
    reached.add(key);
    current = key;
    paint();
    if (detail && label) label.textContent = detail;
  }

  function ready() {
    if (finished || failed) return;
    finished = true;
    reached.add('ready');
    current = 'ready';
    paint();
    if (!el) return;
    el.classList.add('is-ready');
    el.setAttribute('aria-busy', 'false');
    // Remove it from the tree after the fade so it can never swallow a tap on
    // the controls underneath.
    const motion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (motion) {
      el.remove();
      return;
    }
    setTimeout(() => el.remove(), 520);
  }

  function fail(error, { onRetry = null } = {}) {
    if (finished || failed) return;
    failed = true;
    retryAction = onRetry;
    const message = error?.message || String(error || 'The world could not start.');
    if (label) label.textContent = 'Meridian did not load';
    if (step) step.textContent = 'Something failed while building the world';
    if (errorBox) errorBox.hidden = false;
    if (errorText) errorText.textContent = message.slice(0, 240);
    if (el) {
      el.classList.add('is-error');
      el.setAttribute('role', 'alert');
    }
    // Keep the console useful for support without putting a stack on screen.
    console.error('[world] boot failed', error);
  }

  if (retry) {
    retry.addEventListener('click', () => {
      if (retryAction) {
        const action = retryAction;
        retryAction = null;
        failed = false;
        el?.classList.remove('is-error');
        el?.setAttribute('role','status');
        if (errorBox) errorBox.hidden = true;
        stage('scene', 'Loading your 3D player…');
        action();
      } else if (typeof location !== 'undefined') location.reload();
    });
  }

  // A throw during the scene build used to leave the overlay claiming progress
  // forever. Catch it at the window, while the overlay is still up, and turn it
  // into a readable failure with a retry.
  if (typeof window !== 'undefined' && !loadingErrorHooked) {
    loadingErrorHooked = true;
    window.addEventListener('error', (event) => {
      if (finished) return;
      fail(event.error || event.message);
    });
    window.addEventListener('unhandledrejection', (event) => {
      if (finished) return;
      fail(event.reason);
    });
  }

  if (el) el.setAttribute('aria-busy', 'true');
  paint();

  return {
    show,
    stage,
    ready,
    fail,
    get state() {
      return { stage: current, finished, failed, stages: STAGES.map((entry) => entry.key) };
    },
  };
}
