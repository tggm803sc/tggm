/**
 * A visible FULL SCREEN / EXIT FULL SCREEN control shared by the menu and the
 * pause dialog. It reflects browser state, including Esc-driven exits.
 */
import { h } from '../../ui/dom.js';
import { isFullscreen, toggleFullscreen } from '../fullscreen.js';

export function createFullscreenButton({ className = 'w-btn ghost' } = {}) {
  let busy = false;
  const button = h('button', {
    class: `${className} w-fullscreen-btn`,
    type: 'button',
    title: 'Toggle full screen',
  });

  const update = () => {
    const active = isFullscreen();
    button.textContent = active ? 'EXIT FULL SCREEN' : 'FULL SCREEN';
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  };

  const onChange = () => {
    if (!busy) update();
  };

  button.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    const result = await toggleFullscreen(document.documentElement);
    busy = false;
    if (!result.ok) {
      button.textContent = result.reason === 'unsupported' ? 'FULL SCREEN UNAVAILABLE' : 'FULL SCREEN BLOCKED';
      button.title = result.reason === 'unsupported' ? 'This browser does not support full screen.' : 'The browser rejected the full-screen request.';
      setTimeout(() => {
        update();
        button.title = 'Toggle full screen';
      }, 2400);
      return;
    }
    update();
  });

  document.addEventListener('fullscreenchange', onChange);
  document.addEventListener('webkitfullscreenchange', onChange);
  update();

  button.destroy = () => {
    document.removeEventListener('fullscreenchange', onChange);
    document.removeEventListener('webkitfullscreenchange', onChange);
  };
  return button;
}
