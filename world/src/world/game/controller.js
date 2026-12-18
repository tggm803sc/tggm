/** A device may be exposed by the browser only after a real pad button is
 * pressed. Poll promptly without requiring any mouse or keyboard gesture. */
import {
  activeControllerSurface, controllerHit, queryBackButton, stepCursor, textTarget,
  visibleControls, changeFocusedValue, mountControllerKeyboard,
} from './controller-ui.js';

export { visibleControls };

export const PAD = Object.freeze({
  A: 0, B: 1, X: 2, Y: 3,
  LB: 4, RB: 5, LT: 6, RT: 7,
  BACK: 8, START: 9,
  LS: 10, RS: 11,
  UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
});

export const PAD_ACT = Object.freeze({ a: 1, x: 2 });

export function connectedGamepad(nav = typeof navigator !== 'undefined' ? navigator : null) {
  try { return Array.from(nav?.getGamepads?.() || []).find(pad => pad?.connected) || null; }
  catch { return null; }
}

export const padPressed = (pad, index) => Boolean(pad?.buttons?.[index]?.pressed);
export const actButtons = pad => Number(padPressed(pad,PAD.A)) | (Number(padPressed(pad,PAD.X)) << 1);

export function gameplayPad(pad, deadzone = 0.16) {
  const axis = index => {
    const value = Number(pad?.axes?.[index]) || 0;
    return Math.abs(value) > deadzone ? Math.max(-1, Math.min(1, value)) : 0;
  };
  const trigger = index => Math.max(0, Math.min(1, Number(pad?.buttons?.[index]?.value) || (padPressed(pad,index) ? 1 : 0)));
  return { x: axis(0), y: -axis(1), lookX: axis(2), lookY: axis(3),
    accelerate: trigger(PAD.RT), brake: trigger(PAD.LT),
    interact: Boolean(actButtons(pad)), sprint: padPressed(pad,PAD.LS), handbrake: padPressed(pad,PAD.LB) };
}

/** UI can close on the same frame A is still down. Suppress that physical
 * press until release, so clicking Resume or a phone tab is not also ACT.
 * Scope the reservation to this document and the one connected device. */
const uiReservations = new WeakMap();
export function worldActButtons(pad, doc = typeof document !== 'undefined' ? document : null) {
  const mask = actButtons(pad);
  const entry = doc && uiReservations.get(doc);
  if (!entry || entry.index !== pad?.index) return mask;
  entry.mask &= mask;
  return mask & ~entry.mask;
}
function reserveUiAct(doc, pad) {
  const mask = actButtons(pad);
  if (mask) uiReservations.set(doc, { index: pad.index, mask });
}

export function stickDirection(axes = [], deadzone = 0.55) {
  const x = Number(axes[0]) || 0;
  const y = Number(axes[1]) || 0;
  if (Math.abs(x) < deadzone && Math.abs(y) < deadzone) return null;
  if (Math.abs(y) >= Math.abs(x)) return y < 0 ? 'up' : 'down';
  return x < 0 ? 'left' : 'right';
}

export function moveFocusIndex(length, index, direction) {
  if (!length) return -1;
  const step = direction === 'up' || direction === 'left' ? -1 : 1;
  if (index < 0 || index >= length) return step > 0 ? 0 : length - 1;
  return (index + step + length) % length;
}

export function isMenuSurfaceOpen(doc = typeof document !== 'undefined' ? document : null) {
  return Boolean(activeControllerSurface(doc));
}

function rumble(gamepad, strength = 0.35) {
  try {
    gamepad.vibrationActuator?.playEffect?.('dual-rumble', {
      duration: 160, strongMagnitude: strength, weakMagnitude: strength * 0.6,
    })?.catch?.(() => {});
  } catch { /* Optional hardware effect. */ }
}

export function installController({
  onPhoto = null, onMap = null, onConnect = null,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  if (!win || !doc) return { destroy() {}, get connected() { return false; } };
  let raf = 0, last = 0, connected = false, previous = 0, activeIndex = null;
  let lastDirection = null, repeatAt = 0, surface = null, focus = null, keyboard = null;
  let nextScan = 0, cursorMode = false, adjust = null, lbStarted = null;
  let point = { x: win.innerWidth / 2, y: win.innerHeight / 2 };
  const edges = { a: 0, b: 0, start: 0 };
  const cursor = doc.createElement('i');
  cursor.className = 'w-pad-cursor';
  cursor.setAttribute('aria-hidden','true');
  cursor.hidden = true;

  function unfocus() {
    focus?.classList?.remove('w-pad-focus');
    focus = null;
  }
  function setFocus(target, scroll = true) {
    if (!target) return null;
    unfocus();
    if (target.tabIndex < 0 && !target.hasAttribute('tabindex')) target.setAttribute('tabindex','-1');
    target.focus({ preventScroll: true });
    target.classList.add('w-pad-focus');
    if (scroll) target.scrollIntoView?.({ block:'nearest', inline:'nearest' });
    focus = target;
    return target;
  }
  function menuRoot() {
    if (keyboard && !keyboard.root.isConnected) keyboard = null;
    return keyboard?.root || surface;
  }
  function refreshSurface(now, fast = false) {
    if (!fast && now < nextScan && (!surface || surface.isConnected)) return;
    nextScan = now + 72;
    const active = activeControllerSurface(doc);
    if (active === surface) return;
    if (keyboard) keyboard.close();
    surface = active;
    cursorMode = false;
    cursor.hidden = true;
    adjust = null;
    unfocus();
    if (surface) {
      const current = doc.activeElement;
      const set = visibleControls(surface);
      // Keep the app's deliberate focus target (e.g. a newly selected Origin
      // card) and only choose a sensible default when it has no active item.
      setFocus(set.includes(current) ? current : set.find(el=>el.matches('.tgg-nav-item.is-primary,.w-create-actions .primary')) || set[0], false);
    } else cursor.remove();
  }
  function fireEscape() {
    const target = menuRoot()?.contains(doc.activeElement) ? doc.activeElement :
      menuRoot() || doc.activeElement || doc.body;
    return target.dispatchEvent(new win.KeyboardEvent('keydown', {
      key:'Escape', code:'Escape', bubbles:true, cancelable:true,
    }));
  }
  function command(action) {
    const root = doc.getElementById('world-root');
    return root?.dispatchEvent(new win.CustomEvent('tgg-world-pad', {
      detail:{ action }, bubbles:true, cancelable:true,
    })) === false;
  }
  function closeTop() {
    if (keyboard) { keyboard.close(); return; }
    if (adjust) { adjust = null; return; }
    if (surface?.matches('dialog[open]')) {
      // Native Escape behavior is a cancel request, not an unconditional
      // close: wagers and other guarded actions keep their own cancellation.
      const accepted = surface.dispatchEvent(new win.Event('cancel', { cancelable:true }));
      if (accepted && surface.open) surface.close();
      return;
    }
    if (surface?.matches('.w-pause,.w-phone,.w-cinema,.w-photo,.w-dialogue')) {
      fireEscape();
      return;
    }
    const back = queryBackButton(surface);
    if (back) back.click();
    else if (!surface?.matches('.w-menu')) fireEscape();
  }
  function cycle(direction, scope = menuRoot()) {
    if (!scope) return false;
    const lists = [...scope.querySelectorAll('[role="tablist"],.w-world-radio-dial')];
    const list = lists.find(el => el.contains(doc.activeElement)) ??
      lists.find(el => visibleControls(el).length > 1);
    if (!list) return false;
    const tabs = visibleControls(list).filter(el => el.matches('[role="tab"],[data-world-station]'));
    if (tabs.length < 2) return false;
    const index = tabs.findIndex(el => el.matches('[aria-selected="true"],[aria-pressed="true"]'));
    const selected = tabs[(Math.max(index,0)+direction+tabs.length)%tabs.length];
    selected.click();
    const current = visibleControls(menuRoot()).find(el => el.matches('[role="tab"][aria-selected="true"],[data-world-station][aria-pressed="true"]'));
    setFocus(current || selected);
    return true;
  }
  function activate() {
    const scope = menuRoot();
    if (!scope) return false;
    const controls = visibleControls(scope);
    const current = doc.activeElement;
    const hit = cursorMode ? controllerHit(scope,point.x,point.y) : null;
    // A non-target under the cursor must never trigger an unrelated focused
    // purchase, delete, or form button. Move the D-pad to resume focus mode.
    if (cursorMode && !hit) return false;
    const target = hit || (controls.includes(current) ? current : controls[0]);
    if (!target) return false;
    setFocus(target, !hit);
    if (textTarget(target)) {
      keyboard = mountControllerKeyboard(surface,target,() => { keyboard = null; cursorMode = false; cursor.hidden = true; });
      cursorMode = false;
      cursor.hidden = true;
    } else if (target.matches('select,input[type="range"]')) {
      adjust = adjust === target ? null : target;
    } else if (hit) {
      // One app-local mouse Click event gives coordinate-based widgets their
      // target, bubbling/cancellation and element default activation. It is
      // deliberately synthetic, with no browser/OS pointer privileges.
      target.dispatchEvent(new win.MouseEvent('click', { bubbles:true, cancelable:true,
        composed:true, clientX:point.x, clientY:point.y, button:0, detail:1 }));
    } else target.click();
    return true;
  }

  function step(now) {
    const dt = last ? (now-last)/1000 : 1/60;
    last = now;
    const current = connectedGamepad(win.navigator);
    if (!current) {
      if (connected) {
        previous = 0;
        connected = false;
        activeIndex = null;
        lastDirection = null;
        lbStarted = null;
        doc.body?.classList.remove('w-controller');
        cursor.hidden = true;
        cursor.remove();
        unfocus();
        keyboard?.close();
        surface = null;
        uiReservations.delete(doc);
      }
      return;
    }
    const fresh = !connected || activeIndex !== current.index;
    if (fresh) {
      connected = true;
      previous = 0;
      activeIndex = current.index;
      doc.body?.classList.add('w-controller');
      onConnect?.();
    }
    let held = 0;
    for (let n=0;n<16;n++) if (padPressed(current,n)) held |= 1 << n;
    const rising = held & ~previous;
    const fell = previous & ~held;
    previous = held;
    const edge = i => Boolean(rising & (1 << i));
    refreshSurface(now, fresh || !!rising);
    const owner = surface?.dataset.worldPadMode;
    if (surface) { reserveUiAct(doc,current); lbStarted=null; }

    if (surface && owner !== 'court-play') {
      const scope = menuRoot();
      const uiScope = scope && !keyboard ? scope : null;
      const direction = padPressed(current,PAD.UP) ? 'up' : padPressed(current,PAD.DOWN) ? 'down' :
        padPressed(current,PAD.LEFT) ? 'left' : padPressed(current,PAD.RIGHT) ? 'right' :
        owner === 'race-drive' && !keyboard && !adjust ? null : stickDirection(current.axes);
      if (direction && (direction !== lastDirection || now >= repeatAt)) {
        repeatAt = now+(direction===lastDirection?145:320);
        cursorMode=false;
        cursor.hidden=true;
        if (adjust?.isConnected) changeFocusedValue(adjust, direction==='up'||direction==='right'?1:-1);
        else {
          adjust = null;
          const controls = visibleControls(scope);
          const index = moveFocusIndex(controls.length,controls.indexOf(doc.activeElement),direction);
          setFocus(controls[index]);
        }
      }
      lastDirection = direction;

      const axes = current.axes || [];
      if (Math.hypot(axes[2] || 0, axes[3] || 0) > .23) {
        adjust = null;
        if (!cursorMode) {
          const rect = focus?.getBoundingClientRect?.();
          point = rect ? {x:rect.left+rect.width/2,y:rect.top+rect.height/2} :
            {x:win.innerWidth/2,y:win.innerHeight/2};
        }
        cursorMode=true;
      }
      if (cursorMode && scope) {
        if (cursor.parentElement !== scope) scope.append(cursor);
        point=stepCursor(point,axes,dt,win.innerWidth,win.innerHeight);
        cursor.style.transform=`translate(${Math.round(point.x-13.5)}px,${Math.round(point.y-13.5)}px)`;
        cursor.classList.toggle('is-target',!!controllerHit(scope,point.x,point.y));
        cursor.hidden=false;
      }

      if (edge(PAD.B)) { edges.b++; closeTop(); return; }
      if (edge(PAD.Y) && surface.matches('.w-phone')) { closeTop(); return; }
      if (edge(PAD.START)) {
        edges.start++;
        if (keyboard) { closeTop(); return; }
        if (surface.matches('.w-pause')) { onPhoto?.(); return; }
        if (surface.matches('.w-photo')) { closeTop(); return; }
        if (surface.matches('.w-creation')) {
          visibleControls(surface).find(el => el.matches('.w-create-actions .primary'))?.click();
          return;
        }
        if (surface.matches('.w-phone')) { closeTop(); command('pause'); return; }
        if(owner==='court-paused') return;
      }
      if (edge(PAD.LB) || edge(PAD.RB)) {
        const dir=edge(PAD.RB)?1:-1;
        if (uiScope?.matches('.w-creation')) {
          const selector=dir===1?'.w-create-actions .primary':'.w-create-actions button:not(.primary)';
          visibleControls(surface).find(el=>el.matches(selector))?.click();
        } else cycle(dir);
        return;
      }
      if (edge(PAD.A) || (edge(PAD.X) && owner !== 'race-drive')) {
        edges.a++;
        if (activate()) rumble(current,.2);
      }
      return;
    }
    cursor.hidden=true;
    if (owner === 'court-play') return;
    if (edge(PAD.START)) { edges.start++; if(command('pause')) rumble(current,.25); return; }
    if (edge(PAD.Y)) { command('phone-camera'); return; }
    if (edge(PAD.BACK)) { onMap?.(); return; }
    if (edge(PAD.B)) { edges.b++; command('live-back'); }
    if (edge(PAD.RB)) command('next-station');
    if (edge(PAD.LB)) lbStarted=now;
    if ((fell & (1 << PAD.LB)) && lbStarted !== null) {
      if (now-lbStarted < 230) command('previous-station');
      lbStarted=null;
    }
  }

  function frame(now) { raf = win.requestAnimationFrame(frame); step(now); }
  function wake() {
    nextScan=0;
    // Canceling the current scheduled frame avoids processing its input twice.
    win.cancelAnimationFrame(raf);
    frame(win.performance.now());
  }
  function deactivatePointer(event) {
    if (event.isTrusted) { cursorMode=false; cursor.hidden=true; }
  }
  doc.body?.classList.add('w-pad-ready');
  // Defer the synchronous initial input sample until initial DOM markup is
  // installed; even an A already held on the title is consumed only once.
  win.queueMicrotask(() => { if (alive) wake(); });
  let alive = true;
  win.addEventListener('focus',wake);
  win.addEventListener('gamepadconnected',wake);
  win.addEventListener('gamepaddisconnected',wake);
  win.addEventListener('pointermove',deactivatePointer,{passive:true});

  return {
    destroy() {
      alive=false;
      win.cancelAnimationFrame(raf);
      win.removeEventListener('focus',wake);
      win.removeEventListener('gamepadconnected',wake);
      win.removeEventListener('gamepaddisconnected',wake);
      win.removeEventListener('pointermove',deactivatePointer);
      keyboard?.close();
      cursor.remove();
      unfocus();
      uiReservations.delete(doc);
      doc.body?.classList.remove('w-pad-ready','w-controller');
    },
    get connected() { return connected; },
    get debug() { return { connected, edges:{...edges}, menu:!!surface, cursor:cursorMode }; },
  };
}
