/**
 * Photo mode.
 *
 * The live renderer is the camera: this freezes the simulation, gives the
 * player an orbit rig with no collision, applies a colour grade to the real
 * frame, and captures a PNG from the game canvas. It is the same city, the
 * same car and the same character the player was just using.
 */

export const PHOTO_FILTERS = Object.freeze([
  { id: 'natural', label: 'Natural', css: 'none' },
  { id: 'gold', label: 'Meridian Gold', css: 'saturate(1.16) contrast(1.08) sepia(0.12)' },
  { id: 'noir', label: 'Chester Noir', css: 'grayscale(1) contrast(1.2) brightness(1.03)' },
  { id: 'chrome', label: 'Neon Chrome', css: 'saturate(0.92) contrast(1.14) brightness(1.05) hue-rotate(-8deg)' },
]);

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || 0));

export function openPhotoMode({ session, hud = null, doc = typeof document !== 'undefined' ? document : null, onClose = null } = {}) {
  if (!session || !doc) return null;
  if (doc.querySelector('.w-photo')) return null;

  const started = session.startPhotoMode?.();
  if (!started?.ok) {
    hud?.showToast?.('Photo mode is not available in this scene.', 3);
    return null;
  }

  let filterIndex = 0;
  let pose = { yaw: started.yaw, pitch: started.pitch, distance: started.distance };
  let dragging = null;
  let grid = true;
  let closed = false;

  const root = doc.createElement('div');
  root.className = 'w-photo';
  root.innerHTML = `
    <div class="w-photo-frame" aria-hidden="true"></div>
    <div class="w-photo-grid" aria-hidden="true"></div>
    <header class="w-photo-head">
      <div>
        <span class="w-photo-kicker">TGG WORLD · 2027</span>
        <strong>PHOTO MODE</strong>
      </div>
      <span class="w-photo-hint">DRAG TO FRAME · WHEEL TO ZOOM · C TO CAPTURE · ESC TO EXIT</span>
    </header>
    <div class="w-photo-tools">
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
    if (canvas) canvas.style.filter = '';
    session.endPhotoMode?.();
    doc.body.classList.remove('w-photo-active');
    root.remove();
    removeListeners();
    onClose?.();
  }

  function onPointerDown(event) {
    if (event.target.closest('.w-photo-tools, .w-photo-head')) return;
    dragging = { x: event.clientX, y: event.clientY };
    root.setPointerCapture?.(event.pointerId);
  }
  function onPointerMove(event) {
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    dragging = { x: event.clientX, y: event.clientY };
    applyPose({ yaw: pose.yaw - dx * 0.0055, pitch: pose.pitch - dy * 0.004 });
  }
  function onPointerUp() {
    dragging = null;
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
    if (event.key === 'c' || event.key === 'C') {
      event.preventDefault();
      capture();
      return;
    }
    if (event.key === 'g' || event.key === 'G') {
      grid = !grid;
      root.classList.toggle('no-grid', !grid);
      return;
    }
    if (/^[1-4]$/.test(event.key)) {
      setFilter(Number(event.key) - 1);
      return;
    }
    const step = 0.12;
    if (event.key === 'ArrowLeft') applyPose({ yaw: pose.yaw + step });
    if (event.key === 'ArrowRight') applyPose({ yaw: pose.yaw - step });
    if (event.key === 'ArrowUp') applyPose({ pitch: pose.pitch + step * 0.5 });
    if (event.key === 'ArrowDown') applyPose({ pitch: pose.pitch - step * 0.5 });
    if (event.key === '+' || event.key === '=') applyPose({ distance: pose.distance - 0.5 });
    if (event.key === '-') applyPose({ distance: pose.distance + 0.5 });
  }

  root.querySelector('[data-action="capture"]').addEventListener('click', capture);
  root.querySelector('[data-action="exit"]').addEventListener('click', close);
  root.querySelector('[data-action="grid"]').addEventListener('click', () => {
    grid = !grid;
    root.classList.toggle('no-grid', !grid);
  });
  doc.addEventListener('pointerdown', onPointerDown);
  doc.addEventListener('pointermove', onPointerMove);
  doc.addEventListener('pointerup', onPointerUp);
  doc.addEventListener('wheel', onWheel, { passive: false });
  doc.addEventListener('keydown', onKey, true);

  // Controller: the right stick frames, X cycles the grade, A/Start captures,
  // B exits. It runs beside the generic focus controller so photo mode is fully
  // usable without a mouse.
  let raf = 0;
  let lastButtons = {};
  function framePad() {
    raf = requestAnimationFrame(framePad);
    const pad = navigator.getGamepads?.()?.find?.((entry) => entry?.connected);
    if (!pad) return;
    const edge = (index) => pad.buttons?.[index]?.pressed && !lastButtons[index];
    const x = pad.axes?.[2] || 0;
    const y = pad.axes?.[3] || 0;
    if (Math.abs(x) > 0.2 || Math.abs(y) > 0.2) {
      applyPose({ yaw: pose.yaw - x * 0.035, pitch: pose.pitch - y * 0.025 });
    }
    if (edge(2)) setFilter(filterIndex + 1);
    if (edge(0) || edge(9)) capture();
    if (edge(1)) close();
    lastButtons = {};
    pad.buttons.forEach((button, index) => { lastButtons[index] = button.pressed; });
  }
  raf = requestAnimationFrame(framePad);

  function removeListeners() {
    cancelAnimationFrame(raf);
    doc.removeEventListener('pointerdown', onPointerDown);
    doc.removeEventListener('pointermove', onPointerMove);
    doc.removeEventListener('pointerup', onPointerUp);
    doc.removeEventListener('wheel', onWheel);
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
