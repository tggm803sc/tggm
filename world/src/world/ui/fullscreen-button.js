/**
 * A visible FULL SCREEN / EXIT FULL SCREEN control shared by the menu and the
 * pause dialog. It reflects browser state, including Esc-driven exits.
 */
import { h } from '../../ui/dom.js';
import { isFullscreen, toggleFullscreen, prefersFullscreen, fullscreenButtonLabel } from '../fullscreen.js';

export function createFullscreenButton({ className = 'w-btn' } = {}) {
  let busy = false;
  let retryTimer = null;
  let destroyed = false;
  const button = h('button', {
    class: `${className} w-fullscreen-btn`,
    type: 'button',
    title: 'Toggle full screen',
  });

  const update = () => {
    const active = isFullscreen();
    const preferred = prefersFullscreen();
    button.textContent = fullscreenButtonLabel(active, preferred);
    button.title = active ? 'Exit document full screen' : preferred ? 'Restore document full screen with one click (browser may exit on reload)' : 'Open document full screen. Browser F11 is separate.';
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  };

  const onChange = () => {
    if (!busy) update();
  };

  button.addEventListener('click', async () => {
    if (busy || destroyed) return;
    if (retryTimer) clearTimeout(retryTimer);
    busy = true;
    const result = await toggleFullscreen(document.documentElement);
    busy = false;
    if (destroyed) return;
    if (!result.ok) {
      button.textContent = result.reason === 'unsupported' ? 'FULL SCREEN UNAVAILABLE' : 'FULL SCREEN BLOCKED';
      button.title = result.reason === 'unsupported' ? 'This browser does not support full screen.' : 'The browser rejected the full-screen request.';
      retryTimer = setTimeout(() => { if (!destroyed) update(); }, 2400);
      return;
    }
    update();
  });

  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  update();

  button.destroy = () => {
    destroyed = true;
    if (retryTimer) clearTimeout(retryTimer);
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
  return button;
}
