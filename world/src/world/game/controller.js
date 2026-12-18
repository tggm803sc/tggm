/**
 * Controller support for every surface, not only the walking controls.
 *
 * The session already reads the left stick and A for movement and interaction.
 * This layer owns everything a console player expects around that: Start for
 * pause, B for back, Y for photo mode, Back for the map, and a focus cursor for
 * menus, the phone, settings, the map, cinematics and photo mode.
 *
 * It never invents a game action: a menu press is a click on the focused
 * control, and Back is the same Escape the mouse and keyboard already send.
 */

export const PAD = Object.freeze({
  A: 0, B: 1, X: 2, Y: 3,
  LB: 4, RB: 5, LT: 6, RT: 7,
  BACK: 8, START: 9,
  LS: 10, RS: 11,
  UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
});

/** Standard-mapped Xbox/PlayStation pads, including sparse GamepadList slots. */
export function connectedGamepad(nav = typeof navigator !== 'undefined' ? navigator : null) {
  try { return Array.from(nav?.getGamepads?.() || []).find(pad => pad?.connected) || null; }
  catch { return null; }
}

export function gameplayPad(pad, deadzone = 0.16) {
  const axis = index => {
    const value = Number(pad?.axes?.[index]) || 0;
    return Math.abs(value) > deadzone ? Math.max(-1, Math.min(1, value)) : 0;
  };
  const trigger = index => Math.max(0, Math.min(1, Number(pad?.buttons?.[index]?.value) || (pad?.buttons?.[index]?.pressed ? 1 : 0)));
  return { x: axis(0), y: -axis(1), lookX: axis(2), lookY: axis(3),
    accelerate: trigger(PAD.RT), brake: trigger(PAD.LT),
    interact: Boolean(pad?.buttons?.[PAD.A]?.pressed),
    sprint: Boolean(pad?.buttons?.[PAD.LS]?.pressed),
    handbrake: Boolean(pad?.buttons?.[PAD.LB]?.pressed) };
}

const FOCUSABLE = 'button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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
  if (!root?.querySelectorAll) return [];
  return [...root.querySelectorAll(FOCUSABLE)].filter((element) => {
    if (element.disabled || element.getAttribute('aria-hidden') === 'true') return false;
    if (element.closest('[hidden]')) return false;
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(element) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return element.getClientRects?.().length > 0 || style == null;
  });
}

export function isMenuSurfaceOpen(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.querySelector) return false;
  return Boolean(
    doc.querySelector('.w-screen, .w-overlay:not([hidden]), .w-cinema:not([hidden]), .w-photo, .w-life, .w-map, .w-inventory, .w-career, .w-avatar-studio[aria-modal="true"], .streetball-boutique[open]'),
  );
}

function fireEscape() {
  if (typeof window === 'undefined') return;
  // One bubbling event from the focused control. Dispatching separately on
  // window and document delivered Escape twice to the session (window is on
  // both paths), which toggled pause closed and straight back open.
  const target = document.activeElement || document.body || document;
  target.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    bubbles: true,
    cancelable: true,
  }));
}

function fireKey(key, code = key) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
}

function rumble(gamepad, strength = 0.35) {
  try {
    gamepad.vibrationActuator?.playEffect?.('dual-rumble', {
      duration: 160,
      strongMagnitude: strength,
      weakMagnitude: strength * 0.6,
    });
  } catch {
    // Rumble is a nicety, never a requirement.
  }
}

export function installController({
  onPhoto = null,
  onMap = null,
  onConnect = null,
  onInteract = null,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (!win || !doc) return { destroy() {}, get connected() { return false; } };
  let raf = 0;
  let last = 0;
  let connected = false;
  let previous = {};
  let focusIndex = -1;
  let repeatAt = 0;
  let lastDirection = null;
  const edges = { a: 0, b: 0, start: 0 };

  const pressed = (pad, index) => Boolean(pad?.buttons?.[index]?.pressed);

  function pad() {
    return connectedGamepad(win.navigator);
  }

  function ensureFocus(controls) {
    const active = doc.activeElement;
    const inList = controls.indexOf(active);
    if (inList >= 0) {
      focusIndex = inList;
      return active;
    }
    focusIndex = Math.min(Math.max(0, focusIndex), controls.length - 1);
    const next = controls[focusIndex] || controls[0];
    next?.focus?.({ preventScroll: true });
    next?.classList?.add?.('w-pad-focus');
    next?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return next;
  }

  function move(direction, scope = doc) {
    const controls = visibleControls(scope);
    if (!controls.length) return;
    const current = controls.indexOf(doc.activeElement);
    focusIndex = moveFocusIndex(controls.length, current, direction);
    controls.forEach((element) => element.classList?.remove?.('w-pad-focus'));
    const next = controls[focusIndex];
    next?.focus?.({ preventScroll: true });
    next?.classList?.add?.('w-pad-focus');
    next?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function activate(scope = doc) {
    const active = doc.activeElement;
    if (active && active !== doc.body && typeof active.click === 'function' && visibleControls(scope).includes(active)) {
      active.click();
      return true;
    }
    return false;
  }

  function adjustCreatorControl(direction, scope) {
    if (!['left','right'].includes(direction)) return false;
    const active = doc.activeElement;
    if (!active || !scope.contains(active) || active.disabled) return false;
    if (active.type === 'range') {
      if (direction === 'right') active.stepUp();
      else active.stepDown();
      active.dispatchEvent(new win.Event('input',{bubbles:true}));
      active.dispatchEvent(new win.Event('change',{bubbles:true}));
      return true;
    }
    if (active.tagName === 'SELECT') {
      const delta = direction === 'right' ? 1 : -1;
      const next = active.selectedIndex + delta;
      if (next >= 0 && next < active.options.length && !active.options[next].disabled) {
        active.selectedIndex = next;
        active.dispatchEvent(new win.Event('change',{bubbles:true}));
      }
      return true;
    }
    return false;
  }

  function step(now) {
    raf = win.requestAnimationFrame(step);
    if (now - last < 70) return;
    const dt = Math.min(.1,(now - last) / 1000);
    last = now;
    const current = pad();
    if (!current) {
      if (connected) {
        connected = false;
        previous = {};
        lastDirection = null;
        doc.body?.classList?.remove?.('w-controller');
      }
      return;
    }
    if (!connected) {
      connected = true;
      doc.body?.classList?.add?.('w-controller');
      onConnect?.();
    }

    const edge = (index) => pressed(current, index) && !previous[index];
    const menuOpen = isMenuSurfaceOpen(doc);

    const creator = doc.querySelector?.('.w-creation[data-step]');
    const newLifeModal = doc.querySelector?.('.w-new-life-confirm[open]');
    const styleModal = doc.querySelector?.('.w-avatar-studio[aria-modal="true"], .streetball-boutique[open]');
    const dialogStack=[...(doc.querySelectorAll?.('dialog[open], [role="dialog"][aria-modal="true"]') || [])];
    const modal = newLifeModal || ((creator || styleModal) && dialogStack.findLast(el =>
      !el.closest('[hidden]') && el.getClientRects?.().length)) || styleModal;
    const scope = modal || creator || doc;
    const creationOwnsPad = Boolean(creator && !modal);
    const advance = () => {
      const button = creator?.querySelector('[data-creator-continue]:not([disabled])');
      button?.click();
    };
    if (creationOwnsPad && creator.dataset.step === 'look') {
      const look = gameplayPad(current,.18);
      const orbit = { x:look.lookX * 2.6 * dt, y:-look.lookY * 1.7 * dt, zoom:(look.brake - look.accelerate) * 1.6 * dt };
      if (orbit.x || orbit.y || orbit.zoom) creator.dispatchEvent(new win.CustomEvent('tgg-avatar-orbit',{detail:orbit}));
    } else if(modal?.classList?.contains('w-avatar-studio')){
      const look=gameplayPad(current,.18);
      const orbit={x:look.lookX*2.6*dt,y:0,zoom:(look.brake-look.accelerate)*1.6*dt};
      if(orbit.x||orbit.zoom)modal.dispatchEvent(new win.CustomEvent('tgg-avatar-orbit',{detail:orbit}));
    }
    const advanceEdge = creationOwnsPad && (edge(PAD.START) || edge(PAD.RB));

    // The creator owns progression. Outside it, Start pauses the game.
    if (edge(PAD.START)) {
      edges.start += 1;
      rumble(current, 0.25);
      if (!creationOwnsPad) fireEscape();
    }
    if (advanceEdge) advance();
    if (!creator && !modal && edge(PAD.BACK) && onMap) {
      rumble(current, 0.2);
      onMap();
    }
    if (!creator && !modal && edge(PAD.Y) && onPhoto) {
      rumble(current, 0.3);
      onPhoto();
    }

    if (menuOpen) {
      const direction = stickDirection(current.axes) || (pressed(current, PAD.UP) ? 'up' : pressed(current, PAD.DOWN) ? 'down' : pressed(current, PAD.LEFT) ? 'left' : pressed(current, PAD.RIGHT) ? 'right' : null);
      if (direction) {
        if (direction !== lastDirection || now >= repeatAt) {
          if (!(creator || styleModal) || !adjustCreatorControl(direction,scope)) move(direction,scope);
          repeatAt = now + (direction === lastDirection ? 170 : 340);
        }
      }
      lastDirection = direction;
      if (edge(PAD.A)) {
        edges.a += 1;
        rumble(current, 0.25);
        if (!advanceEdge && !activate(scope) && creationOwnsPad) advance();
      }
      if (edge(PAD.B)) {
        edges.b += 1;
        rumble(current, 0.2);
        if (creationOwnsPad) (creator.querySelector('[data-creator-back]') || creator.querySelector('.w-create-back'))?.click();
        else fireEscape();
      }
      if (edge(PAD.X)) fireKey('Enter', 'Enter');
    } else if (!menuOpen && onInteract && edge(PAD.X) && !doc.querySelector('.w-hud--road-corners')) {
      // A live driver owns X horns and street challenges in the vehicle tick,
      // not the menu adapter's old tap (which would also try to exit the seat).
      onInteract();
    }

    previous = {};
    current.buttons.forEach((button, index) => { previous[index] = button.pressed; });
  }

  raf = win.requestAnimationFrame(step);
  doc.body?.classList?.add?.('w-pad-ready');

  return {
    destroy() {
      win.cancelAnimationFrame(raf);
      doc.body?.classList?.remove?.('w-pad-ready', 'w-controller');
    },
    get connected() {
      return connected;
    },
    /** Read-only QA surface: proves which edge the pad actually delivered. */
    get debug() {
      return { connected, edges: { ...edges }, menu: isMenuSurfaceOpen(doc) };
    },
  };
}
