import { moveFocusIndex, visibleControls } from './controller.js';

const directions = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const aliases = { 13: 'Enter', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 10009: 'Escape' };

export const isTVArrow = key => Object.prototype.hasOwnProperty.call(directions, key);

// Samsung's browser-facing path has only DOM events. Prefer supported
// semantic keys, then accept the documented D-pad numbers even when a
// browser attaches a nonstandard, nonempty legacy direction label.
export function tvKey(event) {
  const key = event.key;
  if (key === 'Back' || key === 'BrowserBack') return 'Escape';
  if (isTVArrow(key) || key === 'Enter' || key === 'Escape') return key;
  const legacy = aliases[event.keyCode];
  if (isTVArrow(legacy)) return legacy;
  return !key || key === 'Unidentified' ? legacy || '' : key;
}

/** Queue at most one sample per direction, never a timed movement macro.
 * A tap released before input sampling otherwise vanishes from held keys. */
export function createTVArrowLatch() {
  const pending = new Set();
  return {
    press(key) { if (isTVArrow(key)) pending.add(key.toLowerCase()); },
    consume() {
      if (!pending.size) return null;
      const pulse = new Set(pending);
      pending.clear();
      return pulse;
    },
    clear() { pending.clear(); },
  };
}

export function tvRemoteEnabled(location = globalThis.location, nav = globalThis.navigator) {
  const choice = new URLSearchParams(location?.search || '').get('controls');
  if (choice === 'tv') return true;
  if (choice === 'keyboard') return false;
  return /\/play\.html\/?$/.test(location?.pathname || '')
    || /SMART-TV.*Tizen|Tizen.*SMART-TV/i.test(nav?.userAgent || '');
}

export function tvInputEditor(target) {
  return !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
    || !!target.closest?.('[role="textbox"], [role="combobox"], [role="slider"]'));
}

export function tvWorldPrompt(text) {
  return String(text || '').replace(/\b((?:press|hold) )E\b/gi, '$1OK').replace(/\bE to\b/g, 'OK to');
}

const surfaces = '.w-screen, .w-overlay:not([hidden]), .w-cinema:not([hidden]), .w-photo, .w-life, .w-map, .w-inventory, .w-career';
const closeSelectors = '.w-phone-close, .w-create-back, .sr-back, .w-cinema-skip, [aria-label="Leave the console"], button[aria-label="Close"], .w-close';
const safeBackLabels = /^(back(?: to (?:menu|game|pause))?|close|return|cancel)$/i;

const obscured = (el) => el.closest('[hidden], [inert], [aria-hidden="true"]');
const visible = (el) => !obscured(el) && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';

function topSurface(root) {
  const open = [...root.querySelectorAll(surfaces)].filter(visible);
  // Secondary panels and dialogs are appended after the view behind them.
  return open.at(-1) || null;
}

function selectControls(surface) {
  return visibleControls(surface).filter(el => !obscured(el) && !tvInputEditor(el)
    && el.getAttribute('aria-disabled') !== 'true'
    && el.matches('button, a[href], [role="button"], [role="tab"]'));
}

export function installTVRemote(root, win = globalThis.window) {
  if (!win || !root || !tvRemoteEnabled(win.location, win.navigator)) return;
  const doc = root.ownerDocument;
  doc.documentElement.dataset.tggControls = 'tv';
  const hint = doc.createElement('div');
  hint.className = 'w-tv-remote-hint';
  hint.textContent = 'D-pad: walk / drive / select  ·  OK: act  ·  Back: pause';
  doc.body.append(hint);
  if (new URLSearchParams(win.location.search).get('tvdiag') === '1') {
    const status = doc.createElement('div');
    status.textContent = 'D-pad: no direction events received';
    hint.append(status);
    let presses = 0, releases = 0;
    const report = (event) => {
      if (tvInputEditor(event.target) || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      const key = tvKey(event);
      if (!isTVArrow(key)) return;
      if (event.type === 'keydown') presses += 1;
      else releases += 1;
      status.textContent = 'D-pad: ' + directions[key] + ' · ' + presses + ' down / ' + releases + ' up';
    };
    win.addEventListener('keydown', report, true);
    win.addEventListener('keyup', report, true);
  }

  win.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey
        || event.metaKey || tvInputEditor(event.target)) return;
    const key = tvKey(event);
    if (!isTVArrow(key) && key !== 'Enter' && key !== 'Escape') return;
    const surface = topSurface(root);
    if (!surface) return;
    const controls = selectControls(surface);
    const consume = () => { event.preventDefault(); event.stopImmediatePropagation(); };
    const focus = (el) => {
      if (!el) return;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    if (key === 'Escape') {
      // Pause and ordinary interaction are owned by the existing session.
      // Use a real known Back/Close control when this surface exposes one.
      // Never turn Back on the title screen into a browser history jump.
      if (surface.matches('.w-pause')) return;
      const back = (surface.matches('.w-creation') && controls.find(el => /^back$/i.test(el.textContent.trim())))
        || controls.find(el => el.matches(closeSelectors))
        || controls.find(el => safeBackLabels.test(el.textContent.trim()));
      if (surface.matches('.w-dialogue.w-checkout') && !back) return;
      consume();
      if (!event.repeat) back?.click();
      return;
    }

    if (surface.matches('.w-cinema') && key === 'Enter' && !controls.length) return;
    consume();
    if (isTVArrow(key)) {
      focus(controls[moveFocusIndex(controls.length, controls.indexOf(doc.activeElement), directions[key])]);
      return;
    }
    if (event.repeat) return;
    if (controls.includes(doc.activeElement)) doc.activeElement.click();
    else focus(controls[0]); // An unfocused OK selects focus; it never buys or confirms.
  }, true);
}
