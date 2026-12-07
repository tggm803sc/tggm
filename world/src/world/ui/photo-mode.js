/**
 * TGG World 2027 — Photo Mode.
 *
 * Freezes the live session, hides every HUD surface, lets the player choose a
 * look and a framing grid, then captures the actual WebGL frame through the
 * session's own render hook. The saved file is composed on a 2D canvas with the
 * TGG caption bar, so it is a photograph of the game rather than a screenshot
 * of the page (no menu chrome, no touch controls, no debug text).
 */
import { h } from '../../ui/dom.js';
import './photo-mode.css';

export const PHOTO_FILTERS = Object.freeze([
  { id: 'natural', label: 'Natural', note: 'True colour', filter: 'none' },
  { id: 'legacy', label: 'Legacy Gold', note: 'Warm film', filter: 'sepia(0.32) saturate(1.18) contrast(1.04) brightness(1.02)' },
  { id: 'noir', label: 'Obsidian', note: 'Monochrome', filter: 'grayscale(1) contrast(1.2) brightness(0.92)' },
  { id: 'midnight', label: 'Midnight', note: 'Cool night', filter: 'saturate(0.78) hue-rotate(-10deg) brightness(0.86) contrast(1.1)' },
]);

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('That frame could not be read.'));
    image.src = src;
  });
}

/**
 * Compose the captured frame into a photograph: filter, a subtle vignette and
 * the TGG caption strip. Done on a 2D canvas so the result is a real file.
 */
export async function composePhoto(dataUrl, { filter = 'none', scene = 'Meridian', caption = 'TGG WORLD 2027' } = {}) {
  if (!dataUrl) throw new Error('No frame to compose.');
  const image = await loadImage(dataUrl);
  const maxWidth = 1920;
  const scale = Math.min(1, maxWidth / Math.max(1, image.width));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const bar = Math.max(54, Math.round(height * 0.075));
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height + bar;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('This browser cannot compose a photo.');
  ctx.fillStyle = '#03050a';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.save();
  ctx.filter = filter || 'none';
  ctx.drawImage(image, 0, 0, width, height);
  ctx.restore();
  // A restrained vignette keeps the frame readable under the caption.
  const vignette = ctx.createRadialGradient(width / 2, height / 2, height * 0.2, width / 2, height / 2, height * 0.85);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.36)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#03050a';
  ctx.fillRect(0, height, width, bar);
  ctx.fillStyle = '#d8a850';
  ctx.fillRect(Math.round(width * 0.035), height + Math.round(bar * 0.24), Math.max(22, Math.round(width * 0.022)), 2);
  const display = "'Bahnschrift SemiCondensed', 'DIN Condensed', system-ui, sans-serif";
  ctx.fillStyle = '#f4d391';
  ctx.font = `700 ${Math.max(12, Math.round(bar * 0.24))}px ${display}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(caption, width * 0.035, height + bar * 0.54);
  ctx.fillStyle = 'rgba(236,232,221,0.55)';
  ctx.font = `500 ${Math.max(10, Math.round(bar * 0.17))}px ${display}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(scene || 'Meridian').toUpperCase(), width * 0.965, height + bar * 0.54);
  return out.toDataURL('image/png');
}

export function openPhotoMode({ session, hud, save, scene = 'Meridian', onClose } = {}) {
  if (typeof document === 'undefined' || !session) return null;
  const filters = PHOTO_FILTERS;
  let filter = filters[0];
  let shot = null;
  let busy = false;
  let grid = false;
  let closed = false;

  // Freeze the simulation through the HUD's own pause path. The pause panel is
  // hidden by body CSS while photo mode is open; it returns when this closes.
  hud?.setPaused?.(true);
  document.body.classList.add('tgg-photo-open');

  const shutter = h('button', { class: 'w-photo-shutter', type: 'button', 'aria-label': 'Take photo', title: 'Take photo (Enter)' }, h('i'));
  const saveBtn = h('button', {
    class: 'w-photo-action primary',
    type: 'button',
    text: 'SAVE PHOTO',
    disabled: true,
    onclick: () => {
      if (!shot) return;
      const link = document.createElement('a');
      link.href = shot;
      link.download = `tgg-world-${stamp()}-${filter.id}.png`;
      document.body.append(link);
      link.click();
      link.remove();
      status.textContent = 'Saved to your downloads.';
      status.classList.add('is-ok');
      saveBtn.textContent = 'SAVED ✓';
      setTimeout(() => {
        if (!closed) saveBtn.textContent = 'SAVE PHOTO';
      }, 1500);
    },
  });
  const retake = h('button', {
    class: 'w-photo-action',
    type: 'button',
    text: 'RETAKE',
    onclick: () => {
      shot = null;
      preview.classList.remove('is-shot');
      preview.removeAttribute('src');
      saveBtn.disabled = true;
      root.classList.remove('is-captured');
      status.textContent = 'Frame the city, then press the shutter.';
      status.classList.remove('is-ok', 'is-error');
      shutter.focus?.();
    },
  });
  const status = h('span', { class: 'w-photo-status', text: 'Frame the city, then press the shutter.' });
  const preview = h('img', { class: 'w-photo-preview', alt: 'Captured TGG World frame' });
  const gridLayer = h('div', { class: 'w-photo-grid', 'aria-hidden': 'true' });
  const filterButtons = new Map();

  const filterRail = h(
    'div',
    { class: 'w-photo-filters', role: 'radiogroup', 'aria-label': 'Photo look' },
    ...filters.map((entry) => {
      const button = h(
        'button',
        {
          class: `w-photo-filter${entry.id === filter.id ? ' is-on' : ''}`,
          type: 'button',
          role: 'radio',
          'aria-checked': entry.id === filter.id ? 'true' : 'false',
          dataset: { filter: entry.id },
          onclick: () => selectFilter(entry),
        },
        h('span', { class: 'w-photo-filter-swatch', dataset: { look: entry.id } }),
        h('span', { class: 'w-photo-filter-copy' }, h('strong', { text: entry.label }), h('em', { text: entry.note })),
      );
      filterButtons.set(entry.id, button);
      return button;
    }),
  );

  const root = h(
    'div',
    { class: 'w-photo', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Photo mode' },
    h('div', { class: 'w-photo-frame', 'aria-hidden': 'true' }),
    gridLayer,
    preview,
    h(
      'header',
      { class: 'w-photo-head' },
      h(
        'div',
        { class: 'w-photo-brand' },
        h('span', { class: 'w-photo-brand-mark', text: 'TGG' }),
        h('div', {}, h('strong', { text: 'PHOTO MODE' }), h('em', { text: 'TGG WORLD 2027 · MERIDIAN' })),
      ),
      h('span', { class: 'w-photo-scene', text: String(scene || 'Meridian').toUpperCase() }),
      h('button', { class: 'w-photo-close', type: 'button', text: 'CLOSE ✕', 'aria-label': 'Close photo mode', onclick: () => close() }),
    ),
    h(
      'aside',
      { class: 'w-photo-rail' },
      h('span', { class: 'w-photo-rail-label', text: 'LOOK' }),
      filterRail,
      h(
        'button',
        {
          class: 'w-photo-grid-toggle',
          type: 'button',
          'aria-pressed': 'false',
          text: 'THIRDS GRID',
          onclick: () => {
            grid = !grid;
            gridLayer.classList.toggle('is-on', grid);
            document.activeElement?.setAttribute?.('aria-pressed', grid ? 'true' : 'false');
          },
        },
      ),
    ),
    h(
      'footer',
      { class: 'w-photo-foot' },
      h('span', { class: 'w-photo-hint' }, h('b', { text: 'ENTER' }), ' shutter · ', h('b', { text: 'ESC' }), ' close'),
      status,
      h('div', { class: 'w-photo-actions' }, retake, saveBtn, shutter),
    ),
  );

  function selectFilter(entry) {
    filter = entry;
    filterButtons.forEach((button, id) => {
      const on = id === entry.id;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if (shot) {
      // Re-compose the same frame with the new look, so choosing a filter after
      // the shutter is not a dead control.
      void composeCurrent();
    }
  }

  async function composeCurrent() {
    if (!shot) return;
    try {
      status.textContent = 'Composing photograph…';
      status.classList.remove('is-ok', 'is-error');
      const composed = await composePhoto(shot.raw, { filter: filter.filter, scene, caption: 'TGG WORLD 2027' });
      shot.composed = composed;
      preview.src = composed;
      saveBtn.disabled = false;
      status.textContent = `${filter.label} · ready to save.`;
    } catch (error) {
      status.textContent = error?.message || 'That frame could not be composed.';
      status.classList.add('is-error');
    }
  }

  async function capture() {
    if (busy) return;
    busy = true;
    root.classList.add('is-busy');
    status.textContent = 'Capturing frame…';
    status.classList.remove('is-ok', 'is-error');
    try {
      const raw = session.captureFrame?.();
      if (!raw) throw new Error('The renderer did not return a frame. Try again after the world settles.');
      shot = { raw, composed: null };
      const composed = await composePhoto(raw, { filter: filter.filter, scene, caption: 'TGG WORLD 2027' });
      shot.composed = composed;
      preview.src = composed;
      preview.classList.add('is-shot');
      root.classList.add('is-captured');
      saveBtn.disabled = false;
      status.textContent = `${filter.label} · ready to save.`;
      saveBtn.focus?.();
    } catch (error) {
      shot = null;
      status.textContent = error?.message || 'The frame could not be captured.';
      status.classList.add('is-error');
    } finally {
      busy = false;
      root.classList.remove('is-busy');
    }
  }

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    document.body.classList.remove('tgg-photo-open');
    root.remove();
    hud?.setPaused?.(true);
    onClose?.();
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Enter' && !shot) {
      event.preventDefault();
      void capture();
    }
  }

  shutter.addEventListener('click', () => void capture());
  document.addEventListener('keydown', onKey, true);
  document.body.append(root);
  requestAnimationFrame(() => shutter.focus?.());
  window.__TGG_PHOTO__ = { capture, close, compose: composePhoto, get shot() { return shot; } };
  return { root, close, capture, get filter() { return filter.id; } };
}
