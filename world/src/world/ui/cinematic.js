/**
 * TGG World 2027 — in-engine cinematic layer.
 *
 * A shot player, not a video: each shot is a title card, a place, and at most
 * one spoken line with a speaker and an expression. It is skippable with a
 * button, Escape, Enter/Space or a controller's B/A, honours Reduced Motion,
 * and always restores focus and removes itself. Nothing here touches the save.
 *
 * The opening is deliberately short (four shots, ~7 s): a premium ident, the
 * goodbye, the road and the arrival. It plays over the showroom when a new life
 * picks its car, before the world mounts, so it can never swallow a gameplay
 * input. QA URLs skip it; a player can skip it too.
 */
import { h } from '../../ui/dom.js';
import './cinematic.css';

let activeCinematic = null;
let identPlayed = false;

const STORY_SHOTS = Object.freeze({
  'scene-corridor': {
    label: 'The departure',
    shots: [
      {
        id: 'departure',
        kicker: 'CHESTER, SC · 05:58',
        title: 'GOODBYE, 721',
        sub: 'Mom watches the car until the corner.',
        speaker: 'Mom',
        expression: 'WARM',
        line: 'Drive safe. And call me when you get there — not when you remember.',
        duration: 2400,
      },
      {
        id: 'i77',
        kicker: 'I-77 NORTH · CHESTER → CHARLOTTE',
        title: 'THE ROAD OUT',
        sub: 'The city is still an hour away. It already feels like another life.',
        duration: 1900,
      },
    ],
  },
  'scene-apartments': {
    label: 'Charlotte arrival',
    shots: [
      {
        id: 'charlotte',
        kicker: 'CHARLOTTE, NORTH CAROLINA · 08:15',
        title: 'WELCOME TO 2B',
        sub: '721 East Apartments · uptown',
        speaker: 'Imani',
        expression: 'DRY',
        line: 'Keys are under the mat. The lift is slow. The rest is yours.',
        duration: 2400,
      },
      {
        id: 'neighbours',
        kicker: '721 EAST · SECOND FLOOR',
        title: 'THIN WALLS',
        sub: 'Maya is already listening.',
        speaker: 'Maya',
        expression: 'GUARDED',
        line: "I heard the lift stop on two. That means you're either the new tenant or a very lost delivery.",
        duration: 2400,
      },
    ],
  },
});

export const OPENING_SHOTS = Object.freeze([
  {
    id: 'ident',
    kicker: 'TRU GO GETTA PRODUCTIONS',
    title: 'A TGG STORY',
    sub: 'Meridian · 2027',
    duration: 1400,
  },
  {
    id: 'goodbye',
    kicker: 'CHESTER, SOUTH CAROLINA · 05:42',
    title: 'MOVING DAY',
    sub: '721 East · the family home',
    speaker: 'Mom',
    expression: 'WARM',
    line: 'You do not have to take the whole house, baby. Just take enough to come back to.',
    duration: 2200,
  },
  {
    id: 'road',
    kicker: 'I-77 NORTH · CHESTER → CHARLOTTE',
    title: 'THE ROAD OUT',
    sub: 'Two bags, one car, and a city that does not know your name yet.',
    duration: 2000,
  },
  {
    id: 'arrival',
    kicker: 'CHARLOTTE, NORTH CAROLINA · 08:15',
    title: '721 EAST · 2B',
    sub: 'The keys are under the mat.',
    speaker: 'Imani',
    expression: 'DRY',
    line: 'Neighbours are loud, the lift is slow, and the studio is twenty minutes away. Welcome to 2B.',
    duration: 2200,
  },
]);

function prefersReducedMotion() {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('w-reduced-motion')) return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isTyping(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable === true;
}

/**
 * Play a list of shots. Resolves once the sequence ends, is skipped, or is torn
 * down by a newer cinematic. The overlay is a modal presentation surface: it
 * blocks input on purpose, because a cutscene that lets the player walk away
 * mid-line is not a cutscene.
 */
export function playCinematic({
  shots = [],
  label = 'Cinematic sequence',
  skipLabel = 'SKIP INTRO',
  passive = false,
  allowSkip = true,
  reducedMotion = prefersReducedMotion(),
  onShot = null,
} = {}) {
  if (typeof document === 'undefined' || !Array.isArray(shots) || !shots.length) {
    return Promise.resolve({ skipped: true, shots: 0 });
  }
  activeCinematic?.close?.();

  return new Promise((resolve) => {
    const root = h('div', {
      class: `tgg-cinematic${passive ? ' is-passive' : ''}${reducedMotion ? ' is-still' : ''}`,
      role: passive ? 'presentation' : 'dialog',
      'aria-modal': passive ? null : 'true',
      'aria-label': label,
    });
    root.dataset.cinematic = label;
    const returnFocus = typeof document !== 'undefined' ? document.activeElement : null;

    const count = h('span', { class: 'tgg-cine-count', text: `01 / ${String(shots.length).padStart(2, '0')}` });
    const progress = h('span', { class: 'tgg-cine-progress', 'aria-hidden': 'true' });
    const progressFill = h('i');
    progress.append(progressFill);

    const shotHost = h('div', { class: 'tgg-cine-shot-host' });

    const skip = passive || !allowSkip
      ? null
      : h('button', {
          class: 'tgg-cine-skip',
          type: 'button',
          text: `${skipLabel}  ✕`,
          onclick: () => finish({ skipped: true }),
        });

    root.append(
      h('div', { class: 'tgg-cine-bar is-top', 'aria-hidden': 'true' }),
      h('div', { class: 'tgg-cine-bar is-bottom', 'aria-hidden': 'true' }),
      h('span', { class: 'tgg-cine-grain', 'aria-hidden': 'true' }),
      h(
        'header',
        { class: 'tgg-cine-head' },
        h('span', { class: 'tgg-cine-brand' }, 'TGG WORLD ', h('em', { text: '2027' })),
        h('span', { class: 'tgg-cine-rule', 'aria-hidden': 'true' }),
        count,
      ),
      h('div', { class: 'tgg-cine-stage' }, shotHost),
      h(
        'footer',
        { class: 'tgg-cine-foot' },
        h('span', { class: 'tgg-cine-hint', text: passive ? 'TRU GO GETTA PRODUCTIONS' : 'ESC / ENTER TO SKIP' }),
        progress,
        skip,
      ),
    );

    let index = -1;
    let timer = null;
    let finished = false;
    let currentShot = null;
    let resolveFn = resolve;

    function clearTimer() {
      if (timer) clearTimeout(timer);
      timer = null;
    }

    function renderShot(shot) {
      currentShot = shot;
      count.textContent = `${String(index + 1).padStart(2, '0')} / ${String(shots.length).padStart(2, '0')}`;
      progressFill.style.width = `${((index + 1) / shots.length) * 100}%`;
      shotHost.innerHTML = '';
      const line = shot.line
        ? h(
            'div',
            { class: 'tgg-cine-line' },
            h(
              'div',
              { class: 'tgg-cine-speaker' },
              h('span', { class: 'tgg-cine-monogram', text: (String(shot.speaker || 'T').trim()[0] || 'T').toUpperCase() }),
              h('div', {}, h('strong', { text: shot.speaker }), h('em', { text: shot.expression || 'NEUTRAL' })),
            ),
            h('p', { text: shot.line }),
          )
        : null;
      shotHost.append(
        h(
          'article',
          { class: 'tgg-cine-card', dataset: { shot: shot.id || String(index) }, 'aria-live': 'polite' },
          h('span', { class: 'tgg-cine-kicker', text: shot.kicker || '' }),
          h('h2', { class: 'tgg-cine-title', text: shot.title || '' }),
          shot.sub ? h('p', { class: 'tgg-cine-sub', text: shot.sub }) : null,
          shot.line ? null : h('i', { class: 'tgg-cine-mark', 'aria-hidden': 'true' }),
          line,
        ),
      );
      onShot?.(shot, index);
    }

    function next() {
      if (finished) return;
      index += 1;
      if (index >= shots.length) {
        finish({ skipped: false });
        return;
      }
      renderShot(shots[index]);
      const duration = Math.max(700, Number(shots[index].duration) || 2200);
      clearTimer();
      timer = setTimeout(next, duration);
    }

    function remove() {
      root.classList.add('is-out');
      const removeNow = () => root.remove();
      if (prefersReducedMotion()) removeNow();
      else setTimeout(removeNow, 460);
      if (activeCinematic?.root === root) activeCinematic = null;
      returnFocus?.focus?.();
    }

    function finish({ skipped = false } = {}) {
      if (finished) return;
      finished = true;
      clearTimer();
      document.removeEventListener('keydown', onKey, true);
      remove();
      const done = resolveFn;
      resolveFn = null;
      done?.({ skipped, shots: index + 1, last: currentShot?.id || null });
    }

    function onKey(event) {
      if (isTyping(event.target)) return;
      // The world keeps rendering under a story beat; capture movement keys so
      // the player cannot walk or drive while the shot is on screen.
      if (!passive) event.stopPropagation();
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        if (passive) return;
        event.preventDefault();
        event.stopPropagation();
        finish({ skipped: true });
      }
    }

    activeCinematic = { root, close: () => finish({ skipped: true }) };
    document.body.append(root);
    if (!passive) document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => {
      root.classList.add('is-on');
      skip?.focus?.();
    });
    next();
  });
}

/** The four-shot Moving Day opening. QA runs and Reduced Motion skip it. */
export function playOpeningSequence({ debug = false, reducedMotion = prefersReducedMotion(), force = false } = {}) {
  if (typeof document === 'undefined') return Promise.resolve({ skipped: true, shots: 0 });
  if (debug && !force) return Promise.resolve({ skipped: true, shots: 0 });
  if (reducedMotion) {
    // Reduced Motion keeps the story but drops the camera/letterbox movement:
    // the player still reads the four beats, one at a time.
    return playCinematic({ shots: OPENING_SHOTS, label: 'Moving Day opening', reducedMotion: true });
  }
  return playCinematic({ shots: OPENING_SHOTS, label: 'Moving Day opening' });
}

/** A story beat for a scene, or null when the scene has no authored beat. */
export function storyCinematicFor(sceneId) {
  return STORY_SHOTS[sceneId] || null;
}

/**
 * The production ident on the first menu of a tab. Passive: it never takes a
 * pointer, so the menu is usable from its first frame, and it never replays
 * when the player returns from the game.
 */
export function playMenuIdent({ reducedMotion = prefersReducedMotion() } = {}) {
  if (identPlayed || reducedMotion || typeof document === 'undefined') return null;
  identPlayed = true;
  const root = h(
    'div',
    { class: 'tgg-cine-ident', 'aria-hidden': 'true' },
    h('span', { class: 'tgg-cine-ident-kicker', text: 'TRU GO GETTA PRODUCTIONS' }),
    h('strong', { class: 'tgg-cine-ident-title' }, 'TGG ', h('em', { text: 'WORLD' })),
    h('span', { class: 'tgg-cine-ident-rule' }),
    h('span', { class: 'tgg-cine-ident-sub', text: 'YOUR LIFE. YOUR CITY. YOUR LEGACY.' }),
  );
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add('is-on'));
  setTimeout(() => {
    root.classList.add('is-out');
    setTimeout(() => root.remove(), 700);
  }, 2300);
  return root;
}
