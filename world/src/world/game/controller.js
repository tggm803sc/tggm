/** Standard Gamepad API input for TGG World (no OS driver or keyboard emulation). */
import { createXboxMenu, xboxMenuSurface } from './xbox-menu.js';
import { openXboxTextEntry } from './xbox-text-entry.js';

export const PAD = Object.freeze({
  A: 0, B: 1, X: 2, Y: 3,
  LB: 4, RB: 5, LT: 6, RT: 7,
  BACK: 8, START: 9,
  LS: 10, RS: 11,
  UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
});

export const XBOX_DEADZONE = 0.15;
let activeIndex = null;

function legalPads(nav) {
  try {
    return Array.from(nav?.getGamepads?.() || []).filter(p => p?.connected &&
      (p.mapping === 'standard' || (!p.mapping && p.buttons?.length >= 16 &&
        /xbox|xinput|x-box/i.test(p.id || ''))));
  } catch { return []; }
}

/** Match the same attached controller in the game loop and UI loop. */
export function connectedGamepad(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (typeof document !== 'undefined' && document.hidden) return null;
  const pads = legalPads(nav);
  return pads.find(p => p.index === activeIndex) ?? pads[0] ?? null;
}

const finite = value => Number.isFinite(value) ? value : 0;
const clamp = (value, lower, upper) => Math.min(upper, Math.max(lower, finite(value)));
const button = (pad, id) => Boolean(pad?.buttons?.[id]?.pressed);

export function filterXboxStick(rawX, rawY, deadzone = XBOX_DEADZONE) {
  const x = clamp(rawX, -1, 1), y = clamp(rawY, -1, 1);
  const radius = Math.hypot(x, y);
  const dz = clamp(deadzone, 0, 0.99);
  if (radius <= dz) return [0, 0];
  // Circular deadzone and a continuous soft onset. Diagonals never exceed
  // unit length, and full stick stays full for crisp steering and sprint.
  const t = (Math.min(radius, 1) - dz) / (1 - dz);
  const strength = t * (0.65 + 0.35 * t);
  return [x * strength / radius, y * strength / radius];
}

export function gameplayPad(pad, deadzone = XBOX_DEADZONE) {
  const [x, y] = filterXboxStick(pad?.axes?.[0], pad?.axes?.[1], deadzone);
  const [lookX, lookY] = filterXboxStick(pad?.axes?.[2], pad?.axes?.[3], deadzone);
  const trigger = id => {
    const entry = pad?.buttons?.[id];
    return clamp(Number.isFinite(entry?.value) ? entry.value : Number(!!entry?.pressed), 0, 1);
  };
  const primary = button(pad, PAD.A);
  return {
    x, y: -y || 0, lookX, lookY,
    accelerate: trigger(PAD.RT), brake: trigger(PAD.LT),
    interact: primary, primary, secondary: button(pad, PAD.B),
    vehicleAction: button(pad, PAD.X), phone: button(pad, PAD.Y),
    sprint: button(pad, PAD.LS), resetCamera: button(pad, PAD.RS),
    handbrake: primary || button(pad, PAD.RB),
    boost: button(pad, PAD.B) || button(pad, PAD.LB), active: Boolean(pad),
  };
}

export function stickDirection(axes = [], deadzone = 0.55) {
  const x = Number(axes[0]) || 0;
  const y = Number(axes[1]) || 0;
  if (Math.abs(x) < deadzone && Math.abs(y) < deadzone) return null;
  if (Math.abs(y) >= Math.abs(x)) return y < 0 ? 'up' : 'down';
  return x < 0 ? 'left' : 'right';
}

/** Step through a list in DOM order; wrap at both ends. */
export function moveFocusIndex(length, index, direction) {
  if (!length) return -1;
  const step = direction === 'up' || direction === 'left' ? -1 : 1;
  if (index < 0 || index >= length) return step > 0 ? 0 : length - 1;
  return (index + step + length) % length;
}

export function visibleControls(root = typeof document !== 'undefined' ? document : null) {
  return [...(root?.querySelectorAll?.('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])]
    .filter(el => !el.closest('[hidden],[inert],[aria-hidden="true"]') && Boolean(el.getClientRects?.().length));
}

export function isMenuSurfaceOpen(doc = typeof document !== 'undefined' ? document : null) {
  return Boolean(doc && xboxMenuSurface(doc));
}

const RUMBLE = {
  interact: [55, .11, .18], impact: [165, .39, .29], drift: [85, .16, .28], curb: [84, .2, .28],
  boost: [140, .27, .36], rim: [70, .14, .24], swish: [138, .27, .54], ui: [38, .08, .13],
};
const lastRumble = new WeakMap();
export function playXboxRumble(kind, pad = connectedGamepad(), now = globalThis.performance?.now?.() ?? Date.now()) {
  const setting = RUMBLE[kind], motor = pad?.vibrationActuator;
  if (!setting || !motor?.playEffect || !Number.isFinite(now)) return false;
  const previous = lastRumble.get(motor);
  if (previous != null && now - previous < (kind === 'impact' ? 110 : 175)) return false;
  lastRumble.set(motor, now);
  const [duration, strongMagnitude, weakMagnitude] = setting;
  try {
    // Hardware and browser policies may reject asynchronously. Haptics never
    // interrupt input, even when the controller is disconnected mid-effect.
    Promise.resolve(motor.playEffect('dual-rumble', { duration, strongMagnitude, weakMagnitude })).catch(() => {});
    return true;
  } catch { return false; }
}

export function installController({
  onMap = null, onConnect = null, onStart = null, onPausePhoto = null,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (!win || !doc) return { destroy() {}, get connected() { return false; } };
  const menu = createXboxMenu({doc, win});
  let raf, lastPoll = -Infinity, connected = false, padRef = null, surfaceRef = null;
  let previous = [], release = new Set(), lastDirection = null, repeatAt = 0;
  let activeDevice = false, suspended = false;
  const edges = { a: 0, b: 0, start: 0 };

  function setDevice(value) {
    if (activeDevice === value) return;
    activeDevice = value;
    doc.body?.classList?.toggle('w-controller', value);
    if (!value) menu.clear();
  }

  function releaseControls() {
    release = new Set(Object.values(PAD));
    previous = [];
    lastDirection = null;
    repeatAt = 0;
    menu.clear();
    setDevice(false);
  }
  const onNonPad = event => {
    // Some screens dispatch browser events deliberately (e.g. Escape for
    // backing out of a modal). Only physical keyboard or pointer activity
    // should switch the displayed input prompts away from Xbox.
    if (event.isTrusted) setDevice(false);
  };
  const onBlur = () => { suspended = true; releaseControls(); };
  const onFocus = () => { suspended = false; };
  const onVisibility = () => { if (doc.hidden) onBlur(); else onFocus(); };
  win.addEventListener('keydown', onNonPad, true);
  win.addEventListener('pointerdown', onNonPad, true);
  win.addEventListener('blur', onBlur);
  win.addEventListener('focus', onFocus);
  doc.addEventListener('visibilitychange', onVisibility);

  function step(now) {
    raf = win.requestAnimationFrame(step);
    if (suspended || doc.hidden || (now - lastPoll < (connected ? 10 : 140))) return;
    lastPoll = now;
    const pads = legalPads(win.navigator);
    const used = pads.find(p => p.buttons?.some(b => b.pressed) ||
      p.axes?.some(axis => Math.abs(finite(axis)) > .25));
    if (used) activeIndex = used.index;
    const pad = pads.find(p => p.index === activeIndex) ?? pads[0];
    if (!pad) {
      if (connected) releaseControls();
      connected = false;
      activeIndex = null;
      padRef = null;
      return;
    }
    const buttons = Array.from(pad.buttons, b => Boolean(b?.pressed));
    const isNew = padRef !== pad.index;
    if (isNew) {
      // The first intentional button after initial discovery can enter the
      // menu; swapping controllers mid-action must not replay held inputs.
      if (padRef !== null) releaseControls();
      padRef = pad.index;
      if (!connected) onConnect?.();
    }
    connected = true;
    if (used) setDevice(true);
    for (const key of release) if (!buttons[key]) release.delete(key);
    const edge = i => buttons[i] && !previous[i] && !release.has(i);
    const typed = doc.querySelector?.('.w-xbox-keyboard');
    const surface = typed ? {root:typed,kind:'text'} : xboxMenuSurface(doc);
    const surfaceRoot = surface?.root ?? null;
    if (surfaceRef !== surfaceRoot) {
      menu.clear();
      lastDirection = null;
      surfaceRef = surfaceRoot;
    }
    const owner = surfaceRoot?.dataset?.xboxGameplay;
    const ownsAll = owner === 'streetball', ownsButtons = Boolean(owner);
    let routed = false;

    if (!ownsAll && surface && activeDevice) {
      const direction = [
        [PAD.UP, 'up'], [PAD.DOWN, 'down'], [PAD.LEFT, 'left'], [PAD.RIGHT, 'right'],
      ].find(([id]) => buttons[id])?.[1] ?? stickDirection(pad.axes);
      if (direction && (direction !== lastDirection || now >= repeatAt)) {
        menu.move(direction);
        repeatAt = now + (direction === lastDirection ? 145 : 315);
      }
      lastDirection = direction ?? null;
    } else lastDirection = null;

    if (!ownsButtons) {
      // At most one action per update. Holding A while an overlay mounts
      // cannot click a button in the new overlay on the next frame.
      if (edge(PAD.START)) {
        edges.start++;
        routed = onStart?.(surface) !== false;
      } else if (surface && edge(PAD.B)) {
        edges.b++;
        if (typed) { typed.querySelector('[data-xbox-key=cancel]')?.click(); routed = true; }
        else routed = menu.back() !== false;
      } else if (surface && edge(PAD.A)) {
        edges.a++;
        routed = openXboxTextEntry(doc.activeElement,doc,win) || menu.activate() !== false;
      } else if (surface?.kind === 'pause' && edge(PAD.Y)) {
        routed = onPausePhoto?.() === true;
      } else if (surface && edge(PAD.X)) {
        routed = menu.auxiliary?.() === true;
      } else if (surface && (edge(PAD.LB) || edge(PAD.RB))) {
        routed = menu.cycleTab(edge(PAD.LB) ? -1 : 1) !== false;
      } else if (!surface && edge(PAD.BACK)) {
        routed = onMap?.() !== false;
      }
    }
    if (routed) playXboxRumble('ui', pad, now);
    previous = buttons;
  }

  raf = win.requestAnimationFrame(step);
  doc.body?.classList?.add('w-pad-ready');
  return {
    destroy() {
      win.cancelAnimationFrame(raf);
      win.removeEventListener('keydown', onNonPad, true);
      win.removeEventListener('pointerdown', onNonPad, true);
      win.removeEventListener('blur', onBlur);
      win.removeEventListener('focus', onFocus);
      doc.removeEventListener('visibilitychange', onVisibility);
      releaseControls();
      doc.body?.classList?.remove('w-pad-ready');
    },
    get connected() { return connected; },
    get debug() { return { connected, activeDevice, edges: { ...edges }, menu: isMenuSurfaceOpen(doc) }; },
  };
}
