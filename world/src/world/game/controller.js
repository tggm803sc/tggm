/**
 * Controller support for every surface, not only the walking controls.
 *
 * The session reads the left stick and A/X for gameplay, plus B/Y to leave a car.
 * This layer owns everything a console player expects around that: Start for
 * pause, B for menu back, Y for photo mode on foot, Back for the map, and a focus cursor for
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

// The DOM menu loop and simulation loop poll independently. When a menu
// closes on a pad edge, record it before dispatching the click/Escape so that
// the same held press cannot fall through on a slower rendered frame.
const menuButtons = new Map();
const worldX = new Map();
const playtestDialog = 'dialog.tgg-playtest-dialog[open]';
const ownedGamepadDialog='dialog.s4-chester-live[open], dialog.w-night-meet[open]';

function worldXState(pad) {
  let state=worldX.get(pad.index);
  if (!state) worldX.set(pad.index,state={ sampled:false, pending:false });
  return state;
}

// The World simulation and menu input loop can run at different rates. Preserve
// one tap seen by the faster loop even if it is released before the game tick;
// if the game tick sees it first, the menu loop never queues a second ACT.
export function sampleWorldX(pad, { accept = false, consumed = false } = {}) {
  if (!pad) return false;
  const state=worldXState(pad);
  const down=Boolean(pad.buttons?.[PAD.X]?.pressed);
  const edge=down&&!state.sampled;
  state.sampled=down;
  const accepted=accept&&!consumed&&(edge||state.pending);
  state.pending=false;
  return accepted;
}

function consumeMenuButton(pad, button) {
  let consumed = menuButtons.get(pad.index);
  if (!consumed) menuButtons.set(pad.index, consumed = new Set());
  consumed.add(button);
}

export function menuGamepadButtonHeld(pad, button) {
  if (!pad) return false;
  const consumed = menuButtons.get(pad.index);
  if (!consumed?.has(button)) return false;
  if (pad.buttons?.[button]?.pressed) return true;
  consumed.delete(button);
  return false;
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
    act: Boolean(pad?.buttons?.[PAD.A]?.pressed || pad?.buttons?.[PAD.X]?.pressed),
    leaveVehicle: Boolean(pad?.buttons?.[PAD.B]?.pressed || pad?.buttons?.[PAD.Y]?.pressed),
    vehicleCamera: Boolean(pad?.buttons?.[PAD.RS]?.pressed),
    sprint: Boolean(pad?.buttons?.[PAD.LS]?.pressed),
    handbrake: Boolean(pad?.buttons?.[PAD.LB]?.pressed) };
}

const FOCUSABLE = 'button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const SCOPED_MODAL = '.act2-cypher-duel[aria-modal="true"]:not([hidden]), .w-checkout[aria-modal="true"]:not([hidden]), .w-dialogue[data-pad-choice][aria-modal="true"]:not([hidden]), .w-sequencer[data-pad-choice][aria-modal="true"]:not([hidden])';
const STUDIO_CONSOLE_SCOPE='.w-console[aria-modal="true"]:not([hidden])';
const PHONE_PAUSE_SCOPE='.w-pause:not([hidden]), .w-phone:not([hidden])';

/** Existing narrow dialogs retain priority. Otherwise use the current phone
 * or pause surface; no open overlay means ordinary world menu behavior. */
export function scopedControllerModal(doc){
  return doc?.querySelector?.(playtestDialog)||doc?.querySelector?.(SCOPED_MODAL)||
    doc?.querySelector?.(STUDIO_CONSOLE_SCOPE)||doc?.querySelector?.(PHONE_PAUSE_SCOPE)||null;
}

/** Chromium can report a layout rect for input controls inside a collapsed
 * details element. They cannot receive focus; only that details' first
 * summary (including its descendants) is available while closed. */
export function hiddenByClosedDetails(element){
  for(let parent=element?.parentElement;parent;parent=parent.parentElement){
    if(parent.tagName!=='DETAILS'||parent.open)continue;
    const summary=Array.from(parent.children||[]).find(child=>child.tagName==='SUMMARY');
    if(!summary?.contains?.(element))return true;
  }
  return false;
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
  if (!root?.querySelectorAll) return [];
  return [...root.querySelectorAll(FOCUSABLE)].filter((element) => {
    if (element.disabled || element.getAttribute('aria-hidden') === 'true') return false;
    if (element.closest('[hidden]')||hiddenByClosedDetails(element)) return false;
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(element) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return element.getClientRects?.().length > 0 || style == null;
  });
}

export function isMenuSurfaceOpen(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc?.querySelector) return false;
  return Boolean(
    doc.querySelector('.w-screen, .w-overlay:not([hidden]), .w-cinema:not([hidden]), .w-photo, .w-life, .w-map, .w-inventory, .w-career, .w-avatar-studio[aria-modal="true"], .streetball-boutique[open], .w-new-life-confirm[open], '+SCOPED_MODAL+', '+ownedGamepadDialog+', '+playtestDialog),
  );
}

function fireEscape() {
  if (typeof window === 'undefined') return;
  // One bubbling event from the focused control. Dispatching separately on
  // window and document delivered Escape twice to the session (window is on
  // both paths), which toggled pause closed and straight back open.
  const target = document.querySelector(playtestDialog) || document.activeElement || document.body || document;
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
  ownsButtons = null,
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
  let lastScopedModal = null;
  const edges = { a: 0, b: 0, start: 0 };
  let previousOwnedDialog = false;
  let studioScope = null;
  let heldStudioKey = null;
  let studioPadIndex = null;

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

  // World-owned modals keep focus out of the open game's HUD.
  const activeScopedModal = () => scopedControllerModal(doc);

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

  function activate(scope = doc, modalOpen = false) {
    const controls = visibleControls(scope);
    const active = doc.activeElement;
    if (active && active !== doc.body && typeof active.click === 'function' && controls.includes(active)) {
      active.click();
      return true;
    }
    // Leaving the modal's focus must never activate an invisible choice.
    if (modalOpen) ensureFocus(controls);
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

  function releaseStudioKey() {
    if (!heldStudioKey) return;
    const key=heldStudioKey;heldStudioKey=null;
    key.dispatchEvent(new win.CustomEvent('tgg-studio-key-release'));
  }
  function disarmStudio() {
    releaseStudioKey();
    studioScope?.querySelector('[data-tgg-keys-rack]')?.dispatchEvent(new win.CustomEvent('tgg-studio-keys-disarm'));
    studioScope=null;studioPadIndex=null;
  }
  function moveStudioPitch(direction,scope) {
    const active=doc.activeElement;
    if (!['left','right'].includes(direction)||!active?.matches?.('[data-tgg-keys-note]'))return false;
    const rack=active.closest('[data-tgg-keys-rack]');
    if (!rack||!scope.contains(rack))return false;
    const controls=visibleControls(rack).filter(el=>el.matches('[data-tgg-keys-note]'));
    releaseStudioKey();
    controls.forEach(el=>el.classList.remove('w-pad-focus'));
    const next=controls[moveFocusIndex(controls.length,controls.indexOf(active),direction)];
    next?.focus({preventScroll:true});next?.classList.add('w-pad-focus');
    next?.scrollIntoView({block:'nearest',inline:'nearest'});
    return true;
  }
  function holdStudioKey(scope) {
    const active=doc.activeElement;
    if (!active?.matches?.('[data-tgg-keys-note]')||!scope.contains(active))return false;
    const rack=active.closest('[data-tgg-keys-rack]');
    if(rack?.open&&rack.dataset.keysEnabled==='true'&&visibleControls(rack).includes(active)){
      heldStudioKey=active;
      active.dispatchEvent(new win.CustomEvent('tgg-studio-key-hold'));
    }
    // A disabled key must not fall through to synthetic click.
    return true;
  }

  function step(now) {
    raf = win.requestAnimationFrame(step);
    if (now - last < 70) return;
    const dt = Math.min(.1,(now - last) / 1000);
    last = now;
    const current = pad();
    if (!current) {
      disarmStudio();
      if (connected) {
        connected = false;
        menuButtons.clear();
        worldX.clear();
        previousOwnedDialog=false;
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
    const inPlaytest = Boolean(doc.querySelector(playtestDialog));
    [PAD.A, PAD.B, PAD.X, PAD.Y].forEach(index => menuGamepadButtonHeld(current, index));
    const matchOwnsButtons=Boolean(ownsButtons?.());
    const ownsGamepad=matchOwnsButtons||Boolean(doc.querySelector(ownedGamepadDialog));
    if(!inPlaytest && (ownsGamepad||previousOwnedDialog)){
      disarmStudio();
      // Leave the match’s gameplay buttons to its simulation but retain
      // menu edge ownership on the frame the match closes.
      if (matchOwnsButtons && edge(PAD.START)) { edges.start += 1; fireEscape(); }
      const owned=worldXState(current);
      owned.sampled=pressed(current,PAD.X);
      owned.pending=false;
      for(const index of [PAD.A,PAD.B,PAD.X,PAD.Y])if(pressed(current,index))consumeMenuButton(current,index);
      previous=Object.fromEntries(Array.from(current.buttons,(button,index)=>[index,button.pressed]));
      previousOwnedDialog=ownsGamepad;
      lastDirection=null;
      return;
    }
    if (inPlaytest) previousOwnedDialog = false;
    const scopedModal = activeScopedModal();
    // Never let the world A press that opens a panel carry into a choice.
    const enteringScopedModal = !!scopedModal && scopedModal !== lastScopedModal;
    lastScopedModal = scopedModal;
    const studioModal=scopedModal?.matches?.(STUDIO_CONSOLE_SCOPE)?scopedModal:null;
    if(studioScope&&(studioScope!==studioModal||studioPadIndex!==current.index)){disarmStudio();}
    if(studioModal&&!studioScope){
      studioScope=studioModal;studioPadIndex=current.index;
      studioModal.removeAttribute('data-studio-pad-ready');
      lastDirection=null;
      const summary=studioModal.querySelector('[data-tgg-keys-rack] > summary');
      if(summary&&visibleControls(studioModal).includes(summary)){
        summary.focus({preventScroll:true});summary.classList.add('w-pad-focus');summary.scrollIntoView({block:'nearest'});
      }else ensureFocus(visibleControls(studioModal));
    }else if (enteringScopedModal) ensureFocus(visibleControls(scopedModal));
    if(studioModal&&!pressed(current,PAD.A)&&!pressed(current,PAD.X))
      studioModal.setAttribute('data-studio-pad-ready','');
    if(studioModal&&!studioModal.hasAttribute('data-studio-pad-ready')){
      for(const index of [PAD.A,PAD.X])if(pressed(current,index))consumeMenuButton(current,index);
      const x=worldXState(current);x.sampled=pressed(current,PAD.X);x.pending=false;
    }
    if(heldStudioKey&&(!pressed(current,PAD.A)||doc.activeElement!==heldStudioKey||!studioModal?.contains(heldStudioKey)||doc.hidden))
      releaseStudioKey();
    if(studioModal&&doc.hidden){
      disarmStudio();
      previous=Object.fromEntries(Array.from(current.buttons,(button,index)=>[index,button.pressed]));
      return;
    }
    const scopedChoice=scopedModal?.hasAttribute?.('data-pad-choice');
    // The simulation and menu poll on different clocks. Wait until the
    // actual menu poll observes the opening face buttons released, rather
    // than relying on a single frame's entering state. A held opener can
    // never double-submit, and the next genuine edge can always select.
    if(scopedChoice&&!pressed(current,PAD.X)&&!pressed(current,PAD.A))
      scopedModal.setAttribute('data-pad-ready','');
    const scopeCanSelect=studioModal?studioModal.hasAttribute('data-studio-pad-ready'):scopedChoice?scopedModal.hasAttribute('data-pad-ready'):!enteringScopedModal;

    const creator = doc.querySelector?.('.w-creation[data-step]');
    const newLifeModal = doc.querySelector?.('.w-new-life-confirm[open]');
    const styleModal = doc.querySelector?.('.w-avatar-studio[aria-modal="true"], .streetball-boutique[open]');
    const dialogStack=[...(doc.querySelectorAll?.('dialog[open], [role="dialog"][aria-modal="true"]') || [])];
    const modal = scopedModal || newLifeModal || ((creator || styleModal) && dialogStack.findLast(el =>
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
      if (!creationOwnsPad) { if(studioModal)disarmStudio(); fireEscape(); }
    }
    if (advanceEdge) advance();
    if (!creator && !modal && edge(PAD.BACK) && onMap) {
      rumble(current, 0.2);
      onMap();
    }
    // This camera button reflects the session vehicle state even on TV when
    // the entire touch layout is visually hidden. Driving Y belongs to exit.
    const inVehicle = Boolean(doc.querySelector('.w-hud--road-corners, .w-touch-btn.camera:not(.hidden)'));
    if (!creator && !modal && !inVehicle && edge(PAD.Y) && onPhoto) {
      rumble(current, 0.3);
      onPhoto();
    }

    if (menuOpen) {
      const direction = stickDirection(current.axes) || (pressed(current, PAD.UP) ? 'up' : pressed(current, PAD.DOWN) ? 'down' : pressed(current, PAD.LEFT) ? 'left' : pressed(current, PAD.RIGHT) ? 'right' : null);
      if (direction) {
        if (direction !== lastDirection || now >= repeatAt) {
          if(studioModal){
            releaseStudioKey();
            if(!moveStudioPitch(direction,scope)&&!(doc.activeElement?.closest?.('[data-tgg-keys-rack]')&&adjustCreatorControl(direction,scope)))move(direction,scope);
          }else if (!(creator || styleModal) || !adjustCreatorControl(direction,scope)) move(direction,scope);
          repeatAt = now + (direction === lastDirection ? 170 : 340);
        }
      }
      lastDirection = direction;
      if (edge(PAD.A) && scopeCanSelect) {
        consumeMenuButton(current, PAD.A);
        edges.a += 1;
        rumble(current, 0.25);
        if (!(studioModal&&holdStudioKey(scope)) && !advanceEdge && !activate(scope, Boolean(modal)) && creationOwnsPad) advance();
      }
      if (edge(PAD.B)) {
        consumeMenuButton(current, PAD.B);
        edges.b += 1;
        rumble(current, 0.2);
        if (creationOwnsPad) (creator.querySelector('[data-creator-back]') || creator.querySelector('.w-create-back'))?.click();
        else { if(studioModal)disarmStudio();fireEscape(); }
      }
      if (edge(PAD.X)) {
        consumeMenuButton(current, PAD.X);
        // A courthouse entry tap must not submit an opening choice.
        if(studioModal){ /* X is the world opener, not a Studio note. */ }
        else if(scopedChoice){
          if(scopeCanSelect)activate(scope,true);
        }else if(!inPlaytest && scopedModal?.getAttribute?.('aria-label')!=='Courthouse Flash Cypher 1v1') fireKey('Enter', 'Enter');
      }
    } else if (edge(PAD.X)) {
      if (!doc.querySelector('.w-hud')) onInteract?.({source:'gamepad-x'});
      else if (!inVehicle) {
        const x=worldXState(current);
        if(!x.sampled)x.pending=true;
      }
      // Do not send a second ACT from this loop. The live game session owns
      // the pending X action; a seated X is owned by its horn/race logic.
    }

    previous = {};
    current.buttons.forEach((button, index) => { previous[index] = button.pressed; });
  }

  raf = win.requestAnimationFrame(step);
  doc.body?.classList?.add?.('w-pad-ready');

  return {
    destroy() {
      win.cancelAnimationFrame(raf);
      disarmStudio();
      menuButtons.clear();
      worldX.clear();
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
