/**
 * Short, skippable title cinematic for the Living City game boot.
 * It is intentionally CSS-only so it remains light on Android and does not
 * block the game renderer or require a video download.
 */
import { h } from '../../ui/dom.js';

export function mountCinematicIntro(root, { onComplete = () => {} } = {}) {
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    screen.remove();
    onComplete();
  };

  const screen = h(
    'section',
    {
      class: 'w-cinematic-intro',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'TGG World cinematic introduction',
    },
    h(
      'div',
      { class: 'w-cinematic-city', 'aria-hidden': 'true' },
      h('div', { class: 'w-cinematic-city-back' }),
      h('div', { class: 'w-cinematic-city-front' }),
      h('div', { class: 'w-cinematic-road' }),
      h('div', { class: 'w-cinematic-beam' }),
    ),
    h(
      'div',
      { class: 'w-cinematic-copy' },
      h('span', { class: 'w-cinematic-eyebrow', text: 'TRU GO GETTA PRESENTS' }),
      h('div', { class: 'w-cinematic-brand', text: 'TGG CREATIVE UNIVERSE' }),
      h('h1', { class: 'w-cinematic-title' }, 'TGG ', h('span', { text: 'WORLD' })),
      h('p', { class: 'w-cinematic-subtitle', text: 'MERIDIAN IS YOURS.' }),
      h('p', { class: 'w-cinematic-tagline', text: 'Build the life. Make the city remember.' }),
    ),
    h('span', { class: 'w-cinematic-build', text: 'LIVING CITY · 2027' }),
    h('button', {
      class: 'w-cinematic-skip',
      type: 'button',
      text: 'SKIP INTRO',
      'aria-label': 'Skip cinematic introduction',
      onclick: finish,
    }),
  );

  screen.addEventListener('animationend', (event) => {
    if (event.target === screen) finish();
  });
  root.appendChild(screen);
  return { finish, element: screen };
}
