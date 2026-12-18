/**
 * Photo mode.
 *
 * The live renderer is the camera: this freezes the simulation, gives the
 * player a wall-aware orbit rig, applies a colour grade to the real
 * frame, and captures a PNG from the game canvas. It is the same city, the
 * same car and the same character the player was just using.
 */

import { connectedGamepad, gameplayPad, PAD } from '../game/controller.js';

export const PHOTO_FILTERS = Object.freeze([
  { id: 'natural', label: 'Natural', css: 'none' },
  { id: 'gold', label: 'Meridian Gold', css: 'saturate(1.16) contrast(1.08) sepia(0.12)' },
  { id: 'noir', label: 'Chester Noir', css: 'grayscale(1) contrast(1.2) brightness(1.03)' },
  { id: 'chrome', label: 'Neon Chrome', css: 'saturate(0.92) contrast(1.14) brightness(1.05) hue-rotate(-8deg)' },
  { id: 'sunset', label: 'Carolina Sunset', css: 'saturate(1.17) contrast(1.07) sepia(0.19) brightness(1.04)' },
  { id: 'dusk', label: 'Blue Hour', css: 'saturate(0.83) contrast(1.13) hue-rotate(11deg) brightness(0.98)' },
]);

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

/** Read the same standard mapping as the Live controls. Buttons must first
 * go neutral when the panel opens/reconnects; axes are frame-rate independent. */
export function createPhotoXboxInput(){
 const buttons=[PAD.A,PAD.B,PAD.X,PAD.Y,PAD.START];
 let padIndex=null,previous=0;
 return (pad,seconds)=>{
  const idle={yaw:0,pitch:0,distance:0,activate:false,filter:false,grid:false,exit:false};
  if(!pad){padIndex=null;previous=0;return idle;}
  const numeric=gameplayPad(pad);
  let mask=0;
  for(let n=0;n<buttons.length;n++)if(pad.buttons?.[buttons[n]]?.pressed)mask|=1<<n;
  const index=pad.index??0;
  const edge=padIndex===index?mask&~previous:0;
  padIndex=index;previous=mask;
  const dt=clamp(seconds,0,.08);
  return {
   yaw:(-numeric.lookX*2.1*dt)||0,pitch:(-numeric.lookY*1.5*dt)||0,
   distance:(numeric.brake-numeric.accelerate)*5.8*dt,
   activate:!!(edge&1),exit:!!(edge&(2|16)),filter:!!(edge&4),grid:!!(edge&8),
  };
 };
}


export function openPhotoMode({ session, hud = null, doc = typeof document !== 'undefined' ? document : null, onClose = null } = {}) {
  if (!session || !doc) return null;
  if (doc.querySelector('.w-photo')) return null;

  const started = session.startPhotoMode?.();
  if (!started?.ok) {
    hud?.showToast?.('Photo mode is not available in this scene.', 3);
    return null;
  }

  let filterIndex = 0;
  const initialPose = { yaw: started.yaw, pitch: started.pitch, distance: started.distance };
  let pose = { ...initialPose };
  let lens = started.lens || { enabled:false, available:false, focus:4, thickness:1.6 };
  const pointers = new Map();
  let grid = true;
  let closed = false;

  const root = doc.createElement('div');
  root.className = 'w-photo';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Photo Mode');
  root.dataset.xboxGameplay='photo';
  root.innerHTML = `
    <div class="w-photo-touch-area" aria-hidden="true"></div>
    <div class="w-photo-frame" aria-hidden="true"></div>
    <div class="w-photo-grid" aria-hidden="true"></div>
    <header class="w-photo-head">
      <div>
        <span class="w-photo-kicker">TGG WORLD · 2027</span>
        <strong>PHOTO MODE</strong>
      </div>
      <span class="w-photo-hint">DRAG / RS FRAME · WHEEL / PINCH / LT &amp; RT ZOOM · C / A CAPTURE · ESC / B / MENU EXIT</span>
    </header>
    <div class="w-photo-tools">
      <details class="w-photo-lens">
        <summary>Lens &amp; Framing</summary>
        <div class="w-photo-lens-grid">
          <div class="w-photo-orbits" role="group" aria-label="Orbit camera">
            <button type="button" class="w-photo-btn" aria-label="Orbit left" data-orbit="left">←</button>
            <button type="button" class="w-photo-btn" aria-label="Orbit right" data-orbit="right">→</button>
            <button type="button" class="w-photo-btn" aria-label="Orbit up" data-orbit="up">↑</button>
            <button type="button" class="w-photo-btn" aria-label="Orbit down" data-orbit="down">↓</button>
            <button type="button" class="w-photo-btn" aria-label="Zoom in" data-orbit="in">＋</button>
            <button type="button" class="w-photo-btn" aria-label="Zoom out" data-orbit="out">−</button>
            <button type="button" class="w-photo-btn" data-orbit="reset">Reset</button>
          </div>
          <label class="w-photo-depth-toggle"><input type="checkbox" data-lens="enabled"> Depth of field</label>
          <label class="w-photo-range">Focus distance <output data-value="focus"></output>
            <input type="range" data-lens="focus" min="1.3" max="85" step="0.1">
          </label>
          <label class="w-photo-range">Focus thickness <output data-value="thickness"></output>
            <input type="range" data-lens="thickness" min="0.3" max="12" step="0.1">
          </label>
          <p class="w-photo-lens-status" role="status"></p>
        </div>
      </details>
      <div class="w-photo-filters" role="group" aria-label="Photo filters"></div>
      <div class="w-photo-actions">
        <button type="button" class="w-photo-btn" data-action="grid">GRID <b>G</b></button>
        <button type="button" class="w-photo-btn primary" data-action="capture">CAPTURE <b>C</b></button>
        <button type="button" class="w-photo-btn" data-action="exit">EXIT <b>ESC</b></button>
      </div>
    </div>
    <div class="w-photo-flash" aria-hidden="true"></div>
  `;
  doc.body.appendChild(root);
  doc.body.classList.add('w-photo-active');
  const canvas = session.photoCanvas?.();
  const originalFilter = canvas?.style.filter || '';
  if (canvas) canvas.style.filter = PHOTO_FILTERS[filterIndex].css;

  const filterHost = root.querySelector('.w-photo-filters');
  PHOTO_FILTERS.forEach((filter, index) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'w-photo-filter';
    button.textContent = filter.label;
    button.dataset.filter = filter.id;
    button.setAttribute('aria-pressed', index === 0 ? 'true' : 'false');
    button.addEventListener('click', () => setFilter(index));
    filterHost.appendChild(button);
  });

  function setFilter(index) {
    filterIndex = (index + PHOTO_FILTERS.length) % PHOTO_FILTERS.length;
    filterHost.querySelectorAll('button').forEach((button, i) => {
      button.setAttribute('aria-pressed', i === filterIndex ? 'true' : 'false');
    });
    if (canvas) canvas.style.filter = PHOTO_FILTERS[filterIndex].css;
  }

  function applyPose(patch = {}) {
    pose = {
      yaw: Number(patch.yaw ?? pose.yaw),
      pitch: clamp(patch.pitch ?? pose.pitch, -0.35, 0.85),
      distance: clamp(patch.distance ?? pose.distance, 1.6, 16),
    };
    session.setPhotoPose?.(pose);
  }

  const lensToggle = root.querySelector('[data-lens="enabled"]');
  const focusControl = root.querySelector('[data-lens="focus"]');
  const thicknessControl = root.querySelector('[data-lens="thickness"]');
  const lensStatus = root.querySelector('.w-photo-lens-status');
  function syncLensControls() {
    lensToggle.checked = lens.enabled === true;
    lensToggle.disabled = !lens.available;
    focusControl.value = lens.focus;
    thicknessControl.value = lens.thickness;
    focusControl.disabled = thicknessControl.disabled = !lens.available || !lens.enabled;
    root.querySelector('[data-value="focus"]').textContent = `${Number(lens.focus).toFixed(1)} m`;
    root.querySelector('[data-value="thickness"]').textContent = `${Number(lens.thickness).toFixed(1)} m`;
    lensStatus.textContent = !lens.available
      ? 'Depth of field needs desktop High or Ultra with supported graphics. Photos stay sharp here.'
      : lens.enabled ? 'Depth of field is active in the preview and saved photo.' : 'Depth of field is off.';
  }
  function applyLens() {
    lens = session.setPhotoLens?.({
      enabled:lensToggle.checked, focus:Number(focusControl.value), thickness:Number(thicknessControl.value),
    }) || lens;
    syncLensControls();
  }
  lensToggle.addEventListener('change', applyLens);
  focusControl.addEventListener('input', applyLens);
  thicknessControl.addEventListener('input', applyLens);
  syncLensControls();

  function orbit(direction) {
    const step = 0.15;
    if (direction === 'left') applyPose({ yaw: pose.yaw + step });
    if (direction === 'right') applyPose({ yaw: pose.yaw - step });
    if (direction === 'up') applyPose({ pitch: pose.pitch + step * 0.6 });
    if (direction === 'down') applyPose({ pitch: pose.pitch - step * 0.6 });
    if (direction === 'in') applyPose({ distance: pose.distance - 0.5 });
    if (direction === 'out') applyPose({ distance: pose.distance + 0.5 });
    if (direction === 'reset') applyPose(initialPose);
  }
  root.querySelectorAll('[data-orbit]').forEach((button) => {
    button.addEventListener('click', () => orbit(button.dataset.orbit));
  });

  function capture() {
    const shot = session.capturePhoto?.({ filter: PHOTO_FILTERS[filterIndex].css });
    if (!shot?.dataUrl) {
      hud?.showToast?.('The frame could not be captured.', 3);
      return;
    }
    const flash = root.querySelector('.w-photo-flash');
    flash.classList.remove('fire');
    void flash.offsetWidth;
    flash.classList.add('fire');
    const link = doc.createElement('a');
    link.href = shot.dataUrl;
    link.download = `tgg-world-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    doc.body.appendChild(link);
    link.click();
    link.remove();
    hud?.showToast?.(`Photo saved · ${PHOTO_FILTERS[filterIndex].label}`, 3.2);
    return shot;
  }

  function close() {
    if (closed) return;
    closed = true;
    if (canvas) canvas.style.filter = originalFilter;
    session.endPhotoMode?.();
    doc.body.classList.remove('w-photo-active');
    root.remove();
    removeListeners();
    onClose?.();
  }

  const touchArea = root.querySelector('.w-photo-touch-area');
  const pointerGap = () => {
    const [a,b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (pointers.size >= 2) return;
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    touchArea.setPointerCapture?.(event.pointerId);
  }
  function onPointerMove(event) {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const gap = pointerGap();
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    if (pointers.size === 2 && gap >= 6) {
      applyPose({ distance:pose.distance * gap / Math.max(6, pointerGap()) });
    } else if (pointers.size === 1) {
      applyPose({
        yaw:pose.yaw - (event.clientX - previous.x) * 0.0055,
        pitch:pose.pitch - (event.clientY - previous.y) * 0.004,
      });
    }
  }
  function onPointerUp(event) {
    pointers.delete(event.pointerId);
  }
  function onWheel(event) {
    event.preventDefault();
    applyPose({ distance: pose.distance + Math.sign(event.deltaY) * 0.6 });
  }
  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      const focusables = [...root.querySelectorAll('button:not(:disabled), input:not(:disabled), summary')]
        .filter((node) => node.getClientRects().length);
      if (!focusables.length) return;
      const index = focusables.indexOf(doc.activeElement);
      if (index < 0 || (!event.shiftKey && index === focusables.length - 1) || (event.shiftKey && index === 0)) {
        event.preventDefault();
        focusables[event.shiftKey ? focusables.length - 1 : 0]?.focus();
      }
      return;
    }
    if (event.target?.matches?.('input, select, textarea, [contenteditable]')) return;
    if (event.key === 'c' || event.key === 'C') {
      event.preventDefault();
      capture();
      return;
    }
    if (event.key === 'g' || event.key === 'G') {
      toggleGrid();
      return;
    }
    if (/^[1-6]$/.test(event.key)) {
      setFilter(Number(event.key) - 1);
      return;
    }
    const step = 0.12;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(event.key)) event.preventDefault();
    if (event.key === 'ArrowLeft') applyPose({ yaw: pose.yaw + step });
    if (event.key === 'ArrowRight') applyPose({ yaw: pose.yaw - step });
    if (event.key === 'ArrowUp') applyPose({ pitch: pose.pitch + step * 0.5 });
    if (event.key === 'ArrowDown') applyPose({ pitch: pose.pitch - step * 0.5 });
    if (event.key === '+' || event.key === '=') applyPose({ distance: pose.distance - 0.5 });
    if (event.key === '-') applyPose({ distance: pose.distance + 0.5 });
  }

  root.querySelector('[data-action="capture"]').addEventListener('click', capture);
  root.querySelector('[data-action="exit"]').addEventListener('click', close);
  function toggleGrid(){
    grid=!grid;
    root.classList.toggle('no-grid',!grid);
  }
  root.querySelector('[data-action="grid"]').addEventListener('click',toggleGrid);
  touchArea.addEventListener('pointerdown', onPointerDown);
  touchArea.addEventListener('pointermove', onPointerMove);
  touchArea.addEventListener('pointerup', onPointerUp);
  touchArea.addEventListener('pointercancel', onPointerUp);
  touchArea.addEventListener('lostpointercapture', onPointerUp);
  touchArea.addEventListener('wheel', onWheel, { passive: false });
  doc.addEventListener('keydown', onKey, true);

  // Generic navigation still focuses the filter and tool buttons. Only this
  // view consumes action edges so standard buttons never fire twice.
  let raf=0,lastPadTime=null;
  const samplePad=createPhotoXboxInput();
  samplePad(connectedGamepad(),0);
  function framePad(ts) {
    if(closed)return;
    const dt=lastPadTime===null?0:(ts-lastPadTime)/1000;
    lastPadTime=ts;
    const action=samplePad(connectedGamepad(),dt);
    if(action.exit){close();return;}
    if(action.yaw||action.pitch||action.distance)applyPose({
      yaw:pose.yaw+action.yaw,pitch:pose.pitch+action.pitch,distance:pose.distance+action.distance,
    });
    if(action.filter)setFilter(filterIndex+1);
    if(action.grid)toggleGrid();
    if(action.activate){
      const focused=doc.activeElement?.closest?.('button:not([disabled])');
      if(focused&&root.contains(focused))focused.click();
      else capture();
    }
    if(!closed)raf=requestAnimationFrame(framePad);
  }
  raf=requestAnimationFrame(framePad);

  function removeListeners() {
    cancelAnimationFrame(raf);
    touchArea.removeEventListener('pointerdown', onPointerDown);
    touchArea.removeEventListener('pointermove', onPointerMove);
    touchArea.removeEventListener('pointerup', onPointerUp);
    touchArea.removeEventListener('pointercancel', onPointerUp);
    touchArea.removeEventListener('lostpointercapture', onPointerUp);
    touchArea.removeEventListener('wheel', onWheel);
    pointers.clear();
    doc.removeEventListener('keydown', onKey, true);
  }

  setTimeout(() => root.querySelector('[data-action="capture"]')?.focus?.({ preventScroll: true }), 30);

  return {
    root,
    close,
    capture,
    setFilter,
    setPose: applyPose,
    get filter() {
      return PHOTO_FILTERS[filterIndex];
    },
  };
}
