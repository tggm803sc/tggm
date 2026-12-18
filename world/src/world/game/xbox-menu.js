/** Xbox navigation goes through the visible UI, never global keyboard Escape.
 * Direct native clicks keep game/save validation in the feature's own action. */
const SURFACES = [
  ['text','.w-xbox-keyboard'],
  ['streetball','[data-xbox-gameplay="streetball"]'],
  ['photo','[data-xbox-gameplay="photo"], .w-photo'],
  ['build','dialog.w-build-buy-dock[open]'],
  ['drawer','.tgg-drawer:not([hidden])'],
  ['wardrobe','.w-avatar-studio.is-live-wardrobe'],
  ['avatar','.w-avatar-studio'],
  ['phone','.w-phone:not([hidden])'],
  ['pause','.w-pause:not([hidden])'],
  ['radio','dialog.w-world-radio[open], .act2-radio-overlay'],
  ['creation','.w-creation'],
  ['main','.w-menu'],
  ['modal','dialog[open], [role="dialog"], .w-overlay:not([hidden]), .w-screen, .w-cinema:not([hidden]), .w-life, .w-map, .w-inventory, .w-career'],
];
const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
const PRIMARY = {
  main:'.tgg-nav .is-primary', drawer:'.tgg-drawer-close',
  phone:'.w-hub-app, .w-home-app, .w-phone-appback',
  pause:'.tgg-pause-item.is-primary', build:'.w-build-catalog-choose',
  wardrobe:'.w-drip-choice[aria-pressed="true"]',
};
const BACK = {
  text:'[data-xbox-key="cancel"]',
  build:'.w-build-mode-return',
  drawer:'.tgg-drawer-close',
  wardrobe:'[aria-label="Close wardrobe"]',
  avatar:'[aria-label="Close avatar creator"]',
  creation:'.w-create-back',
  photo:'.w-photo [data-action="exit"], [data-action="exit"]',
  pause:'.tgg-pause-item.is-primary',
  radio:'.act2-radio-head button, .w-world-radio-head button',
};
const BUILD = new WeakMap();
const DIRECTION = {
  left:[-1,0], right:[1,0], up:[0,-1], down:[0,1],
};

/** The feature owns the adapter and unregisters it when its dialog closes. */
export function registerXboxBuildDock(dialog, adapter) {
  BUILD.set(dialog, adapter);
  return () => BUILD.delete(dialog);
}

function rendered(node) {
  if (!node || node.isConnected === false || node.closest?.('[hidden], [inert], [aria-hidden="true"]')) return false;
  const css = node.ownerDocument?.defaultView?.getComputedStyle?.(node);
  if (css && (css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse')) return false;
  return Boolean(node.getClientRects?.().length);
}

function layer(node) {
  if (node.tagName === 'DIALOG' && node.open && (node.matches?.(':modal') || !node.ownerDocument?.querySelector?.(':modal'))) return 100_000_000;
  let z = 0;
  for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
    const css = ancestor.ownerDocument?.defaultView?.getComputedStyle?.(ancestor);
    if (css?.position !== 'static') z = Math.max(z, Number(css?.zIndex) || 0);
  }
  return z;
}

export function xboxMenuSurface(doc = globalThis.document) {
  if (!doc?.querySelectorAll) return null;
  const nodes = doc.querySelectorAll(SURFACES.map(([,selector])=>selector).join(','));
  let best = null;
  for (const root of nodes) {
    if (!rendered(root)) continue;
    const kind = SURFACES.find(([,selector])=>root.matches(selector))?.[0] || 'modal';
    // A drawer shares its parent's fixed z-index. The two are not
    // competitors: prefer the drawer precisely when it is visible.
    const score = kind === 'text' ? 2_000_000_000 : layer(root) * 10 + (kind === 'main' ? 0 : kind === 'drawer' ? 3 : kind === 'modal' ? 1 : 2);
    if (!best || score >= best.score) best = { root,kind,score };
  }
  return best ? { root:best.root, kind:best.kind } : null;
}

export function xboxMenuControls(root) {
  return [...(root?.querySelectorAll?.(CONTROLS) || [])]
    .filter(node=>!node.disabled && !node.matches?.(':disabled,[aria-disabled="true"],[tabindex="-1"]') && rendered(node));
}

/** Spatial input stays on the nearest row/column before considering diagonals.
 * No DOM dependency: rects can be fixtures or derived from real controls. */
export function xboxDirectionIndex(rects, index, direction) {
  const axis = DIRECTION[direction];
  if (!axis || !rects.length) return -1;
  if (index < 0 || index >= rects.length) return 0;
  const center = rect=>[(rect.left+rect.right)/2,(rect.top+rect.bottom)/2];
  const [x,y] = center(rects[index]);
  const candidates = rects.flatMap((rect,i)=>{
    if (i === index) return [];
    const [xx,yy] = center(rect);
    const forward = (xx-x)*axis[0]+(yy-y)*axis[1];
    const between = Math.abs((xx-x)*axis[1]+(yy-y)*axis[0]);
    // Prefer inline overlap. Small alternating card offsets are still one row.
    const reference = rects[index];
    const crossed = axis[0]
      ? Math.max(0,Math.max(reference.top,rect.top)-Math.min(reference.bottom,rect.bottom))
      : Math.max(0,Math.max(reference.left,rect.left)-Math.min(reference.right,rect.right));
    return [{ i,forward,between,crossed }];
  });
  const ahead = candidates.filter(row=>row.forward > 2);
  if (!ahead.length) {
    // Wrap along the intended row/column; never move to an unrelated modal.
    const back = candidates.filter(row=>row.forward < -2);
    return back.sort((a,b)=>a.crossed-b.crossed || a.forward-b.forward || a.between-b.between)[0]?.i ?? index;
  }
  return ahead.sort((a,b)=>(a.forward+a.between*1.75+a.crossed*5)-(b.forward+b.between*1.75+b.crossed*5))[0].i;
}

function logicalKey(node) {
  if (!node) return '';
  return node.id || ['catalogId','hubApp','dripId','worldStation','id','filter','action'].map(key=>node.dataset?.[key] || '').find(Boolean) ||
    node.getAttribute?.('aria-label') || node.getAttribute?.('title') || node.textContent?.trim().replace(/\s+/g,' ') || '';
}

function adjustField(field, direction, win) {
  if (!direction) return false;
  const step = direction === 'right' || direction === 'down' ? 1 : -1;
  if (field.tagName === 'SELECT') {
    const options = [...field.options];
    let index = field.selectedIndex + step;
    while (options[index]?.disabled || options[index]?.parentElement?.disabled) index += step;
    if (!options[index]) return true;
    field.selectedIndex = index;
  } else if (field.matches('input[type="range"], input[type="number"]')) {
    try {
      if (step > 0) field.stepUp();
      else field.stepDown();
    } catch { return true; } // step=any cannot be adjusted natively
  } else return false;
  field.dispatchEvent(new win.Event('input',{bubbles:true}));
  field.dispatchEvent(new win.Event('change',{bubbles:true}));
  return true;
}

function genericBack(controls) {
  // Never guess Save/Submit/Discard based on visibility or index.
  return controls.find(node=>/^(?:close(?:\s.+)?|cancel(?:\s(?:edit|selection|booking))?|back(?:\s.+)?|exit(?:\s.+)?|leave(?:\s(?:court|cypher|radio))?)$/i.test(
    (node.getAttribute?.('aria-label') || node.textContent || '').trim(),
  ));
}

export function createXboxMenu({ doc=globalThis.document, win=doc?.defaultView || globalThis.window } = {}) {
  let surfaceRoot = null;
  let marked = null;
  let markedKey = '';
  let field = null;
  const clear = () => {
    marked?.classList.remove('w-pad-focus');
    field?.classList.remove('w-pad-edit');
    marked = field = null;
    markedKey = '';
  };
  function surface() {
    const next = xboxMenuSurface(doc);
    if (next?.root !== surfaceRoot) {
      clear();
      surfaceRoot = next?.root || null;
    }
    return next;
  }
  function focus(next) {
    if (!next) return false;
    marked?.classList.remove('w-pad-focus');
    marked = next;
    markedKey = logicalKey(next);
    next.classList.add('w-pad-focus');
    next.focus({ preventScroll:true });
    next.scrollIntoView?.({ block:'nearest', inline:'nearest' });
    return true;
  }
  function active(target, items) {
    if (items.includes(doc.activeElement)) return doc.activeElement;
    return markedKey && items.find(node=>logicalKey(node) === markedKey) ||
      items.find(node=>PRIMARY[target.kind] && node.matches(PRIMARY[target.kind])) || items[0];
  }
  function move(direction) {
    const target = surface();
    if (!target || !DIRECTION[direction]) return false;
    const dock = BUILD.get(target.root);
    if (dock?.placing()) {
      const [dx,dz] = DIRECTION[direction];
      return dock.move(dx,dz);
    }
    if (field && !rendered(field)) { field.classList.remove('w-pad-edit'); field = null; }
    if (field && adjustField(field,direction,win)) return true;
    const items = xboxMenuControls(target.root);
    if (!items.length) return false;
    const before = active(target,items);
    if (before !== doc.activeElement) return focus(before);
    return focus(items[xboxDirectionIndex(items.map(node=>node.getBoundingClientRect()),items.indexOf(before),direction)]);
  }
  function activate() {
    const target = surface();
    if (!target) return false;
    const dock = BUILD.get(target.root);
    if (dock?.placing()) return dock.place();
    const node = active(target,xboxMenuControls(target.root));
    if (!node) return false;
    focus(node);
    if (node.matches('select,input[type="range"],input[type="number"]')) {
      const wasEditing = field === node;
      field?.classList.remove('w-pad-edit');
      field = wasEditing ? null : node;
      field?.classList.add('w-pad-edit');
      return true;
    }
    node.click();
    const after = surface();
    if (after?.root === target.root) {
      const fresh = xboxMenuControls(after.root);
      focus(active(after,fresh));
    }
    return true;
  }
  function back() {
    const target = surface();
    if (!target || target.kind === 'main' || target.kind === 'streetball') return false;
    const dock = BUILD.get(target.root);
    if (dock?.placing()) return dock.cancel();
    if (field) {
      field.classList.remove('w-pad-edit');
      field = null;
      return true;
    }
    const controls = xboxMenuControls(target.root);
    let action;
    if (target.kind === 'phone') {
      action = target.root.querySelector('.w-phone-shell.is-home') ? '.w-phone-close' :
        controls.some(node=>node.matches('[aria-label="Back to messages"],[aria-label="Back to contacts"]'))
          ? '[aria-label="Back to messages"],[aria-label="Back to contacts"]' : '.w-phone-homekey';
    } else action = BACK[target.kind];
    const stepBack = target.kind === 'creation'
      ? controls.find(node=>node.closest('.w-create-actions') && node.textContent.trim() === 'Back') : null;
    const button = stepBack || (action ? controls.find(node=>node.matches(action)) : genericBack(controls));
    if (button) {
      button.click();
      const next = surface();
      if (next) focus(active(next,xboxMenuControls(next.root)));
      return true;
    }
    if (target.root.tagName === 'DIALOG' && target.root.open) {
      const allowed = target.root.dispatchEvent(new win.Event('cancel',{ cancelable:true }));
      if (allowed) target.root.close();
      return true;
    }
    return false;
  }
  function cycleTab(step) {
    if (!step) return false;
    const target = surface();
    if (!target) return false;
    const dock = BUILD.get(target.root);
    if (dock?.placing()) return dock.rotate(Math.sign(step));
    if (field) return adjustField(field,step>0?'right':'left',win);
    const groups = [...target.root.querySelectorAll(
      target.kind==='build'?'.w-build-categories':
      target.kind==='radio'?'.w-world-radio-dial, .act2-radio-content .act2-radio-actions[aria-label], .act2-radio-content .act2-radio-actions:first-child':
      '[role="tablist"]',
    )].filter(rendered);
    let group = groups.find(node=>node.contains(doc.activeElement)) || groups[0];
    let buttons = xboxMenuControls(group).filter(node=>node.matches('[role="tab"],[aria-pressed],[aria-selected]'));
    let onlyFocus = false;
    if (!buttons.length && target.kind==='wardrobe') {
      buttons = [...target.root.querySelectorAll('.w-drip-slot')].map(slot=>
        (slot.querySelector('button[aria-pressed="true"]') || slot.querySelector('button'))).filter(rendered);
      onlyFocus = true;
    }
    if (!buttons.length && target.kind==='phone') {
      buttons = [...target.root.querySelectorAll('.w-hub-app')].filter(rendered);
      onlyFocus = true;
    }
    if (!buttons.length) return false;
    const current = buttons.indexOf(doc.activeElement);
    const selected = buttons.findIndex(node=>node.matches('[aria-selected="true"],[aria-pressed="true"]'));
    const at = current >= 0 ? current : selected >= 0 ? selected : step > 0 ? -1 : 0;
    const next = buttons[(at + Math.sign(step) + buttons.length) % buttons.length];
    if (onlyFocus) return focus(next);
    const key = logicalKey(next);
    next.click();
    group = surface()?.root;
    const fresh = xboxMenuControls(group);
    return focus(fresh.find(node=>logicalKey(node) === key) || fresh[0]);
  }
  function auxiliary() {
    const target = surface();
    const dock = target && BUILD.get(target.root);
    return Boolean(dock?.begin());
  }
  return { move,activate,back,cycleTab,clear,auxiliary };
}
