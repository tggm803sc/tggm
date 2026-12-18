/**
 * TGG 2027 Interface — loading screen.
 *
 * A canvas-based loading overlay with game tips, progress reporting and
 * department credits. Pure rendering: the session drives `setProgress(0..1)`
 * and `setStatus(text)` as assets load, then calls `hide()` when ready.
 *
 * No three.js import — testable headlessly.
 */

const TIPS = [
  'The cargo van handles best with gentle steering at speed.',
  'Recording studios accept vocal sessions between 10:00 and 22:00.',
  'Headlights use less power when engine is off — save your battery.',
  'Chester garage repairs vehicles for a flat fee.',
  'Midtown rush hour is 07:00–09:00 and 16:00–18:00.',
  'The East Lofts studio is open late for night sessions.',
  'Family conversations change based on your relationship score.',
  'Moving Day ends when all six boxes are inside the unit.',
  'Suspension compresses on kerbs — drive over them slowly.',
  'Neon signs bloom at night; they cost nothing to look at.',
];

function tipFor(seed) {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TIPS[(h >>> 0) % TIPS.length];
}

export function createLoadingScreen({ container, tipSeed = 'loading' } = {}) {
  const el = document.createElement('div');
  el.style.position = 'fixed';
  el.style.top = '0';
  el.style.left = '0';
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.background = '#0a0a0c';
  el.style.color = '#e8e8ea';
  el.style.display = 'flex';
  el.style.flexDirection = 'column';
  el.style.alignItems = 'center';
  el.style.justifyContent = 'center';
  el.style.zIndex = '10000';
  el.style.fontFamily = 'system-ui, sans-serif';

  const title = document.createElement('h1');
  title.textContent = 'TGG World 2027';
  title.style.margin = '0 0 1rem 0';
  title.style.fontSize = '2rem';
  title.style.letterSpacing = '0.1em';
  el.appendChild(title);

  const tip = document.createElement('p');
  tip.textContent = tipFor(tipSeed);
  tip.style.fontSize = '0.95rem';
  tip.style.color = '#9ca3af';
  tip.style.maxWidth = '40rem';
  tip.style.textAlign = 'center';
  tip.style.margin = '0 0 1.5rem 0';
  el.appendChild(tip);

  const barTrack = document.createElement('div');
  barTrack.style.width = '24rem';
  barTrack.style.height = '1rem';
  barTrack.style.background = '#1f2937';
  barTrack.style.borderRadius = '0.5rem';
  barTrack.style.overflow = 'hidden';
  el.appendChild(barTrack);

  const barFill = document.createElement('div');
  barFill.style.width = '0%';
  barFill.style.height = '100%';
  barFill.style.background = '#7cf6c9';
  barTrack.appendChild(barFill);

  const status = document.createElement('p');
  status.textContent = 'Initialising…';
  status.style.fontSize = '0.8rem';
  status.style.color = '#6b7280';
  status.style.margin = '0.5rem 0 0 0';
  el.appendChild(status);

  if (container) container.appendChild(el);
  else document.body.appendChild(el);

  let progress = 0;
  let statusText = 'Initialising…';

  return {
    setProgress(value) {
      progress = Math.max(0, Math.min(1, Number(value) || 0));
      barFill.style.width = `${(progress * 100).toFixed(1)}%`;
      return this;
    },
    setStatus(text) {
      statusText = String(text || '');
      status.textContent = statusText;
      return this;
    },
    setTip(seed) {
      tip.textContent = tipFor(seed);
      return this;
    },
    hide() {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.4s ease';
      setTimeout(() => { el.remove?.(); }, 400);
    },
    show() {
      el.style.opacity = '1';
      return this;
    },
    get progress() { return progress; },
    get status() { return statusText; },
  };
}
