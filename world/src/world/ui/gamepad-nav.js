/**
 * TGG World 2027 — controller navigation for every interface.
 *
 * Gameplay already reads the left stick and the interact button from the
 * session. This layer is for the surfaces around it: menu, pause, phone, map,
 * inventory, settings, cinematic skip and photo mode. It focuses real DOM
 * buttons rather than painting a second menu, so keyboard, touch and controller
 * all use the same controls and the same focus ring.
 *
 * Standard mapping only: A=0, B=1, Start=9, D-pad=12–15. The left stick is used
 * when it is pushed past a generous deadzone. Nothing runs without a gamepad.
 */

const REPEAT_MS = 190;
const DEADZONE = 0.55;

const BUTTON = Object.freeze({ A: 0, B: 1, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 });

function visible(element) {
  if (!element || !element.isConnected) return false;
  const style = typeof getComputedStyle === 'function' ? getComputedStyle(element) : null;
  if (style && (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0)) return false;
  return element.getClientRects().length > 0;
}

/** The topmost modal surface, or the menu if nothing modal is open. */
export function activeSurface(root = typeof document !== 'undefined' ? document : null) {
  if (!root) return null;
  const dialogs = [...root.querySelectorAll('[role="dialog"]')].filter(visible);
  // The cinematic is a presentation dialog and owns the frame while it is on.
  const cinematic = [...root.querySelectorAll('.tgg-cinematic')].filter(visible).pop();
  if (cinematic) return cinematic;
  if (dialogs.length) return dialogs[dialogs.length - 1];
  const menu = [...root.querySelectorAll('.w-menu-2027')].filter(visible).pop();
  if (menu) return menu;
  return null;
}

export function focusablesIn(surface) {
  if (!surface) return [];
  return [...surface.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter(visible);
}

function centerOf(element) {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, rect };
}

/** Pick the nearest focusable in one direction. Exported for unit tests. */
export function pickDirectional(items, current, direction) {
  if (!items.length) return null;
  const origin = current ? centerOf(current) : null;
  if (!origin) return items[0];
  const vector = direction === 'up' ? { x: 0, y: -1 } : direction === 'down' ? { x: 0, y: 1 } : direction === 'left' ? { x: -1, y: 0 } : { x: 1, y: 0 };
  let best = null;
  let bestScore = Infinity;
  for (const item of items) {
    if (item === current) continue;
    const point = centerOf(item);
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const along = dx * vector.x + dy * vector.y;
    if (along < 12) continue;
    const across = Math.abs(dx * vector.y - dy * vector.x);
    const score = along + across * 1.35;
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

function focusWithPad(element) {
  if (!element) return;
  element.classList.add('is-pad-focus');
  element.focus?.({ preventScroll: true });
  element.addEventListener('blur', () => element.classList.remove('is-pad-focus'), { once: true });
}

function pressEscape() {
  const event = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
  const target = document.activeElement?.closest?.('[role="dialog"]') || document;
  target.dispatchEvent(event);
}

export function initGamepadNavigation({ onPause } = {}) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.getGamepads) {
    return { stop() {}, get connected() { return false; } };
  }
  let timer = null;
  let connected = false;
  const held = new Map();
  const lastMove = { up: 0, down: 0, left: 0, right: 0 };
  let stopped = false;

  function focusedIn(surface) {
    const active = document.activeElement;
    if (active && surface.contains(active) && visible(active)) return active;
    return null;
  }

  function ensureFocus(surface) {
    const current = focusedIn(surface);
    if (current) return current;
    const items = focusablesIn(surface);
    const first = items.find((item) => item.classList.contains('tgg-nav-item')) || items[0] || null;
    if (first) focusWithPad(first);
    return first;
  }

  function move(surface, direction) {
    const now = performance.now();
    if (now - lastMove[direction] < REPEAT_MS) return;
    lastMove[direction] = now;
    const items = focusablesIn(surface);
    const current = focusedIn(surface);
    const next = pickDirectional(items, current, direction);
    if (next) focusWithPad(next);
  }

  function activate(surface) {
    const current = focusedIn(surface) || ensureFocus(surface);
    if (current && !current.disabled) {
      current.click?.();
      return;
    }
    // A cinematic with no focused skip button still skips from A.
    surface.querySelector('.tgg-cine-skip')?.click?.();
  }

  function back(surface) {
    if (!surface) return;
    if (surface.classList.contains('tgg-cinematic')) {
      surface.querySelector('.tgg-cine-skip')?.click?.();
      return;
    }
    pressEscape();
  }

  function pressed(pad, index) {
    return !!pad?.buttons?.[index]?.pressed;
  }

  function edge(pad, index) {
    const down = pressed(pad, index);
    const was = held.get(index) === true;
    held.set(index, down);
    return down && !was;
  }

  function axis(pad, index) {
    return Number(pad?.axes?.[index]) || 0;
  }

  function tick() {
    const pads = navigator.getGamepads?.() || [];
    const pad = [...pads].find((entry) => entry && entry.connected) || null;
    connected = !!pad;
    document.documentElement.dataset.tggGamepad = connected ? 'on' : 'off';
    if (!pad) return;
    const surface = activeSurface();
    if (!surface) {
      // Live gameplay: Start opens the pause panel, nothing else is intercepted.
      if (edge(pad, BUTTON.START)) {
        onPause?.();
        document.querySelector('[aria-label="Pause"]')?.click?.();
      }
      return;
    }
    ensureFocus(surface);
    const directions = [
      ['up', BUTTON.UP, -axis(pad, 1)],
      ['down', BUTTON.DOWN, axis(pad, 1)],
      ['left', BUTTON.LEFT, -axis(pad, 0)],
      ['right', BUTTON.RIGHT, axis(pad, 0)],
    ];
    for (const [name, button, stick] of directions) {
      if (edge(pad, button) || stick > DEADZONE) move(surface, name);
    }
    if (edge(pad, BUTTON.A)) activate(surface);
    if (edge(pad, BUTTON.B)) back(surface);
    if (edge(pad, BUTTON.START)) {
      if (surface.classList.contains('tgg-cinematic')) surface.querySelector('.tgg-cine-skip')?.click?.();
      else pressEscape();
    }
  }

  function connect(event) {
    connected = true;
    document.documentElement.dataset.tggGamepad = 'on';
    window.dispatchEvent(new CustomEvent('tgg:gamepadconnected', { detail: { id: event.gamepad?.id || '' } }));
  }

  function disconnect() {
    connected = false;
    document.documentElement.dataset.tggGamepad = 'off';
    held.clear();
  }

  window.addEventListener('gamepadconnected', connect);
  window.addEventListener('gamepaddisconnected', disconnect);
  timer = setInterval(() => {
    if (!stopped) tick();
  }, 90);
  // Seed the indicator without waiting for the first poll.
  connected = [...(navigator.getGamepads?.() || [])].some((entry) => entry?.connected);
  document.documentElement.dataset.tggGamepad = connected ? 'on' : 'off';

  return {
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      window.removeEventListener('gamepadconnected', connect);
      window.removeEventListener('gamepaddisconnected', disconnect);
      delete document.documentElement.dataset.tggGamepad;
    },
    get connected() {
      return connected;
    },
    tick,
  };
}
