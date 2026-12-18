// App-local gamepad navigation. Never forwards clicks to browser chrome,
// embedded frames, or outside the active TGG screen/dialog.
const TARGET = 'button,input:not([type="hidden"]),textarea,select,summary,[role="button"],[role="tab"],[tabindex],a[href]';
const GAME_PANEL = [
  'dialog[open]', '[role="dialog"]', '#world-root .w-screen', '#world-root .w-overlay',
  '#world-root .w-cinema', '#world-root .w-photo', '#world-root .w-life',
  '#world-root .w-map', '#world-root .w-inventory', '#world-root .w-career',
  '#world-root .w-fallback', '.w-world-radio[open]',
].join(',');
const TEXT_TYPES = new Set(['text', 'search', 'email', 'tel', 'url', 'number']);
const BACK_CONTROL = /^(?:back|cancel|close|dismiss|leave court|resume|exit)(?:$|\b)/i;
const RISKY_BACK = /(?:project|career save|wager|forfeit|delete|discard|reset)/i;

export function rendered(el) {
  if (!el?.isConnected || el.closest('[hidden],[inert],[aria-hidden="true"],.hidden')) return false;
  const closed = el.closest('details:not([open])');
  if (closed && !closed.querySelector(':scope>summary')?.contains(el)) return false;
  const style = el.ownerDocument?.defaultView?.getComputedStyle?.(el);
  return (!style || (style.visibility === 'visible' && style.display !== 'none')) && el.getClientRects().length > 0;
}

function anchorOkay(el) {
  if (el.tagName !== 'A') return true;
  // A TGG button remains available for real flows. Generic cursor navigation
  // does not launch URLs, which can be player-supplied content.
  return /^#[A-Za-z][\w:.-]*$/.test(el.getAttribute('href') || '') &&
    !el.hasAttribute('target') && !el.hasAttribute('download');
}

export function isControllerTarget(el) {
  return rendered(el) && !el.matches(':disabled,[aria-disabled="true"],[contenteditable],iframe,object,embed') &&
    !el.closest('[aria-disabled="true"]') && anchorOkay(el) &&
    !(el.getAttribute('tabindex') === '-1' && !el.matches('button,input,select,textarea,summary,a,[role="button"],[role="tab"]'));
}

export function visibleControls(root) {
  return [...(root?.querySelectorAll?.(TARGET) || [])].filter(isControllerTarget);
}

function ownedPanel(el, root) {
  if (root?.contains(el)) return true;
  // Game dialogs are also mounted as body portals. External iframes and
  // unrelated document controls are never part of the navigation scope.
  return el.parentElement === el.ownerDocument.body &&
    [...el.classList].some((name) => name.startsWith('w-') || name.startsWith('tgg-') || name.startsWith('s4-'));
}

export function activeControllerSurface(doc) {
  const root = doc?.getElementById?.('world-root');
  if (!root) return null;
  const all = [...doc.querySelectorAll(GAME_PANEL)].filter((el) => ownedPanel(el, root) && rendered(el));
  const modal = all.filter((el) => el.matches('dialog[open]'));
  if (modal.length) return modal.at(-1);
  // Overlays are normally appended in front of world HUD. Prefer the
  // frontmost dialog over the underlay, even if focus was not moved yet.
  return all.filter((el) => el.matches('[role="dialog"],.w-overlay,.w-cinema,.w-photo,.w-life,.w-map,.w-inventory,.w-career')).at(-1)
    ?? all.at(-1) ?? null;
}

export function controllerHit(surface, x, y) {
  const hit = surface?.ownerDocument?.elementFromPoint?.(x, y)?.closest?.(TARGET);
  return hit && surface.contains(hit) && isControllerTarget(hit) ? hit : null;
}

export function stepCursor(point, axes, dt, width, height) {
  const speed = Math.max(480, Math.min(1150, Math.min(width, height) * 0.95));
  const realDt = Math.max(0, Math.min(0.04, dt));
  const vector = (n) => {
    const val = Math.min(1, Math.max(-1, Number(n) || 0));
    const linear = Math.max(0, (Math.abs(val) - 0.19) / 0.81);
    return Math.sign(val) * (0.30 * linear + 0.70 * linear * linear);
  };
  return {
    x: Math.max(1, Math.min(width - 2, point.x + vector(axes[2]) * speed * realDt)),
    y: Math.max(1, Math.min(height - 2, point.y + vector(axes[3]) * speed * realDt)),
  };
}

export function queryBackButton(surface) {
  const controls = visibleControls(surface);
  return controls.find(el => el.matches('[data-controller-back],.w-phone-close,.w-create-back,[data-action="exit"],[data-stage-close]')) ||
    controls.find(el => {
      const name = (el.getAttribute('aria-label') || el.textContent || '').trim();
      return BACK_CONTROL.test(name) && !RISKY_BACK.test(name);
    }) || null;
}

export function textTarget(el) {
  return !el.readOnly && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXT_TYPES.has(el.type)));
}

export function changeFocusedValue(el, direction) {
  const view = el.ownerDocument.defaultView;
  if (el.tagName === 'SELECT') {
    const options = [...el.options];
    if (!options.length) return false;
    let i = el.selectedIndex < 0 ? (direction < 0 ? 0 : -1) : el.selectedIndex;
    for (let n = 0; n < options.length; n++) {
      i = (i + direction + options.length) % options.length;
      if (options[i].disabled || options[i].hidden || options[i].parentElement?.disabled) continue;
      if (i !== el.selectedIndex) {
        el.selectedIndex = i;
        el.dispatchEvent(new view.Event('input', { bubbles: true }));
        el.dispatchEvent(new view.Event('change', { bubbles: true }));
      }
      return true;
    }
  } else if (el.tagName === 'INPUT' && el.type === 'range') {
    const initial = el.value;
    if (el.step === 'any') {
      const min = Number(el.min || 0), max = Number(el.max || 100);
      el.value = String(Math.max(min, Math.min(max, Number(initial) + direction * ((max - min) / 100))));
    } else if (direction > 0) el.stepUp();
    else el.stepDown();
    if (initial !== el.value) {
      el.dispatchEvent(new view.Event('input', { bubbles: true }));
      el.dispatchEvent(new view.Event('change', { bubbles: true }));
    }
    return true;
  }
  return false;
}

export function mountControllerKeyboard(parent, target, done) {
  const doc = target.ownerDocument;
  const keyboard = doc.createElement('div');
  keyboard.className = 'w-pad-keyboard';
  keyboard.setAttribute('role', 'group');
  keyboard.setAttribute('aria-label', 'Xbox on-screen keyboard');
  const heading = doc.createElement('h2');
  heading.textContent = target.getAttribute('aria-label') || 'Enter text';
  const readout = doc.createElement('output');
  const value = doc.createElement('div');
  value.className = 'w-pad-keygrid';
  let draft = target.value;
  let upper = false;
  const letters = [];
  function set(next) {
    const max = target.maxLength;
    draft = max >= 0 ? next.slice(0, max) : next;
    readout.textContent = draft || '—';
    readout.setAttribute('aria-label', draft);
  }
  function action(label, callback, name = label) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-label', name);
    b.addEventListener('click', callback);
    value.append(b);
    return b;
  }
  function finish(apply) {
    if (apply && target.isConnected) {
      const view = doc.defaultView;
      target.value = draft;
      target.dispatchEvent(new view.Event('input', { bubbles: true }));
      target.dispatchEvent(new view.Event('change', { bubbles: true }));
    }
    keyboard.remove();
    if (target.isConnected) target.focus({ preventScroll: true });
    done();
  }
  const numeric = target.type === 'number' || target.inputMode === 'numeric' || target.inputMode === 'decimal';
  const keys = numeric ? '1234567890.-' : '1234567890qwertyuiopasdfghjklzxcvbnm-_.@!?#,';
  for (const key of keys) {
    const letter = action(key, () => set(draft + (upper ? key.toUpperCase() : key)));
    if (/[a-z]/.test(key)) letters.push({ letter, key });
  }
  if (!numeric) {
    action('Shift', () => {
      upper = !upper;
      for (const { letter, key } of letters) {
        const label = upper ? key.toUpperCase() : key;
        letter.textContent = label;
        letter.setAttribute('aria-label', label);
      }
    });
    action('Space', () => set(draft + ' '));
  }
  action('⌫', () => set([...draft].slice(0, -1).join('')), 'Backspace');
  action('Clear', () => set(''));
  action('Cancel', () => finish(false));
  const accept = action('Apply', () => finish(true));
  accept.classList.add('w-pad-key-apply');
  set(draft);
  keyboard.append(heading, readout, value);
  parent.append(keyboard);
  value.firstElementChild?.focus({ preventScroll: true });
  return { root: keyboard, close: () => finish(false) };
}
