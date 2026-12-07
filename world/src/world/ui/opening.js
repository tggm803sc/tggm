/**
 * TGG World 2027 — the opening.
 *
 * A short, skippable title sequence for the first entry into a new life: the
 * production card, the player's name, where they came from and where they are
 * going. It is presentation only. It writes nothing to the career save, it
 * never queues input for the game, and it removes itself the moment it ends or
 * is skipped, so the family home underneath is exactly as it would have been.
 *
 * The sequence is shown once per profile (a localStorage mark keyed to the
 * profile, not to the save schema) and can always be replayed from the console
 * or `window.__TGG_WORLD__.playOpening()`.
 */
// `opening-2027.css` is imported by the browser entry (`main.js`), keeping this
// module free of stylesheet imports so Node can import it in tests.

const MARK = 'tgg2027.opening.';

function markKey(save) {
  const profile = save?.profile;
  if (!profile) return null;
  return `${MARK}${profile.createdAt || profile.name || 'newcomer'}`;
}

function readMark(key) {
  try {
    return typeof localStorage !== 'undefined' && key ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeMark(key) {
  try {
    if (typeof localStorage !== 'undefined' && key) localStorage.setItem(key, new Date().toISOString());
  } catch {
    // A private-mode browser that refuses storage simply sees the opening again.
  }
}

/** Has this profile already sat through the opening? */
export function openingSeen(save) {
  return Boolean(readMark(markKey(save)));
}

/**
 * The beats are built from the save the game already wrote, so the sequence
 * cannot claim a name, a career or a hometown the player did not choose.
 */
export function openingBeats(save) {
  const profile = save?.profile || {};
  const origin = save?.origin || {};
  const name = String(profile.name || 'Newcomer').trim();
  const career = profile.careerLabel || profile.career || 'Independent';
  const level = profile.level || 1;
  const hometown = origin.hometown ? `${origin.hometown}${origin.state ? `, ${origin.state}` : ''}` : 'Chester, SC';
  const destination = origin.destination || 'Charlotte, NC';

  return [
    { kicker: 'Tru Go Getta Productions', line: 'TGG World', sub: 'A Meridian story', hold: 2600 },
    { kicker: 'Chapter one', line: name, sub: `${career} · Level ${level}`, hold: 2400 },
    { kicker: 'Origin', line: hometown, sub: `→ ${destination}`, hold: 2400 },
    { kicker: 'The door is open', line: 'Moving Day', sub: 'Everything after this is yours to earn.', hold: 2800 },
  ];
}

export function playOpening({ save = null, beats = null, onDone = null } = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  // Never stack two openings over each other.
  document.querySelector('.tgg-opening')?.remove();

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sequence = (beats || openingBeats(save)).map((beat) => ({ hold: 2400, ...beat }));
  if (!sequence.length) {
    onDone?.();
    return null;
  }

  const root = document.createElement('div');
  root.className = 'tgg-opening';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'TGG World opening');

  const frame = document.createElement('div');
  frame.className = 'tgg-opening-frame';

  const top = document.createElement('span');
  top.className = 'tgg-opening-bar is-top';
  top.setAttribute('aria-hidden', 'true');

  const bottom = document.createElement('span');
  bottom.className = 'tgg-opening-bar is-bottom';
  bottom.setAttribute('aria-hidden', 'true');

  const stage = document.createElement('div');
  stage.className = 'tgg-opening-stage';

  const kicker = document.createElement('span');
  kicker.className = 'tgg-opening-kicker';

  const line = document.createElement('strong');
  line.className = 'tgg-opening-line';

  const sub = document.createElement('span');
  sub.className = 'tgg-opening-sub';

  const rule = document.createElement('i');
  rule.className = 'tgg-opening-rule';

  stage.append(kicker, line, sub, rule);

  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'tgg-opening-skip';
  skip.textContent = 'Skip ▸';

  const progress = document.createElement('div');
  progress.className = 'tgg-opening-progress';
  progress.setAttribute('aria-hidden', 'true');

  const cells = sequence.map(() => {
    const cell = document.createElement('i');
    progress.append(cell);
    return cell;
  });

  const footer = document.createElement('footer');
  footer.className = 'tgg-opening-foot';
  footer.append(
    Object.assign(document.createElement('span'), {
      className: 'tgg-opening-hint',
      textContent: 'Click or press any key to advance',
    }),
    progress,
    skip,
  );

  frame.append(top, stage, footer, bottom);
  root.append(frame);
  document.body.append(root);

  let index = -1;
  let finished = false;
  let timer = 0;

  const cleanup = () => {
    window.clearTimeout(timer);
    window.removeEventListener('keydown', onKey, true);
    root.classList.add('is-out');
    const dead = root;
    window.setTimeout(() => dead.remove(), 620);
  };

  const finish = () => {
    if (finished) return;
    finished = true;
    writeMark(markKey(save));
    cleanup();
    onDone?.();
  };

  const paint = () => {
    const beat = sequence[index];
    if (!beat) return;
    kicker.textContent = beat.kicker || '';
    line.textContent = beat.line || '';
    sub.textContent = beat.sub || '';
    cells.forEach((cell, cellIndex) => {
      cell.classList.toggle('is-past', cellIndex < index);
      cell.classList.toggle('is-now', cellIndex === index);
    });
    // Restart the entrance animation on every beat without a reflow storm.
    stage.classList.remove('is-in');
    void stage.offsetWidth;
    stage.classList.add('is-in');
  };

  const advance = () => {
    if (finished) return;
    index += 1;
    if (index >= sequence.length) {
      finish();
      return;
    }
    paint();
    const beat = sequence[index];
    timer = window.setTimeout(advance, reduced ? Math.min(beat.hold, 1600) : beat.hold);
  };

  function onKey(event) {
    // The opening owns the keyboard while it is up: a stray WASD must not walk
    // the player behind the title card.
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') finish();
    else advance();
  }

  skip.addEventListener('click', (event) => {
    event.stopPropagation();
    finish();
  });
  frame.addEventListener('click', advance);
  window.addEventListener('keydown', onKey, true);

  requestAnimationFrame(() => root.classList.add('is-on'));
  advance();

  return {
    get index() {
      return index;
    },
    get beats() {
      return sequence.length;
    },
    skip: finish,
  };
}
