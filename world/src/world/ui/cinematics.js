/**
 * TGG World 2027 — the cinematic engine.
 *
 * The authoring engine behind the timeline editor: a player for any timeline it
 * produces, plus authored presets (production card, character opening, mission
 * intro and completion) that a designer can start from or preview. The story's
 * own cutscenes are the session's (`game/cinematic-sequences.js`); this module is
 * the tool that writes and previews timelines. A cinematic is plain data — a list
 * of shots with a hold, a transition and an optional camera move — so it can be
 * validated, edited, exported and replayed without touching the renderer.
 *
 * Presentation only, by contract: the player writes nothing to the career save,
 * never queues input for the game, and removes itself when it ends or is
 * skipped. "Seen" marks and voice-over preference live in localStorage next to
 * the profile, never in the save schema.
 *
 * No stylesheet is imported here: this module is imported by Node tests. The
 * browser entry (`main.js`) loads `cinematics-2027.css`.
 */

export const CINEMATIC_VERSION = 1;

const DEFAULT_HOLD = 2400;
const MIN_HOLD = 600;
const MAX_HOLD = 12000;
const SEEN_PREFIX = 'tgg2027.cine.';
const VOICE_PREFIX = 'tgg2027.voice.';

const TRANSITIONS = ['cut', 'dissolve', 'push', 'whip'];
const CAMERA_MOVES = ['push', 'pull', 'pan-left', 'pan-right', 'crane-up', 'static'];

const clampHold = (value) => Math.min(MAX_HOLD, Math.max(MIN_HOLD, Math.round(Number(value) || DEFAULT_HOLD)));

/**
 * One shot, with every field the player reads made explicit. Unknown values are
 * normalised rather than rejected so an imported timeline cannot break playback.
 */
export function normalizeShot(shot = {}, index = 0) {
  const camera = shot.camera && typeof shot.camera === 'object'
    ? {
        from: String(shot.camera.from || 'wide'),
        to: String(shot.camera.to || 'close'),
        move: CAMERA_MOVES.includes(shot.camera.move) ? shot.camera.move : 'push',
      }
    : null;
  return {
    id: String(shot.id || `shot-${index + 1}`),
    kicker: String(shot.kicker || ''),
    title: String(shot.title || ''),
    sub: String(shot.sub || ''),
    hold: clampHold(shot.hold),
    transition: TRANSITIONS.includes(shot.transition) ? shot.transition : 'dissolve',
    camera,
    voice: shot.voice ? String(shot.voice) : null,
    subtitle: shot.subtitle ? String(shot.subtitle) : null,
  };
}

export function createTimeline({ id = 'cinematic', title = 'Cinematic', kind = 'scene', shots = [], voice = false } = {}) {
  return {
    version: CINEMATIC_VERSION,
    id: String(id),
    title: String(title),
    kind: String(kind),
    voice: Boolean(voice),
    shots: shots.map((shot, index) => normalizeShot(shot, index)),
  };
}

export function timelineDuration(timeline) {
  return (timeline?.shots || []).reduce((total, shot) => total + shot.hold, 0);
}

/** Which shot is on screen at `elapsed` ms, and how far through it we are. */
export function shotAt(timeline, elapsed = 0) {
  const shots = timeline?.shots || [];
  if (!shots.length) return null;
  let remaining = Math.max(0, Number(elapsed) || 0);
  for (let index = 0; index < shots.length; index += 1) {
    const shot = shots[index];
    if (remaining < shot.hold || index === shots.length - 1) {
      return {
        index,
        shot,
        progress: Math.min(1, shot.hold ? remaining / shot.hold : 1),
        remaining: Math.max(0, shot.hold - remaining),
        total: shots.length,
      };
    }
    remaining -= shot.hold;
  }
  return null;
}

/** Structural problems, in the words a timeline editor can show the player. */
export function validateTimeline(timeline) {
  const problems = [];
  if (!timeline || typeof timeline !== 'object') return ['Not a timeline.'];
  if (!timeline.id) problems.push('The timeline needs an id.');
  const shots = timeline.shots;
  if (!Array.isArray(shots) || !shots.length) problems.push('A cinematic needs at least one shot.');
  (shots || []).forEach((shot, index) => {
    if (!shot.title && !shot.sub) problems.push(`Shot ${index + 1} has no title or subtitle.`);
    if (!(shot.hold >= MIN_HOLD && shot.hold <= MAX_HOLD)) problems.push(`Shot ${index + 1} holds for an unusable time.`);
    if (shot.transition && !TRANSITIONS.includes(shot.transition)) problems.push(`Shot ${index + 1} uses an unknown transition.`);
  });
  return problems;
}

/* ------------------------------------------------------------------ presets */

/** Production card and credits: the studio signature before a story starts. */
export function creditsTimeline() {
  return createTimeline({
    id: 'credits',
    title: 'Production card',
    kind: 'credits',
    shots: [
      { kicker: 'Tru Go Getta Productions', title: 'TGG World', sub: 'A Meridian story', hold: 2600, transition: 'dissolve', camera: { from: 'wide', to: 'close', move: 'push' } },
      { kicker: 'Presented by', title: 'Studio 808', sub: 'Chester, South Carolina', hold: 2000, transition: 'dissolve' },
    ],
  });
}

const CAREER_CARDS = {
  'Music Producer': { title: 'Studio 808', sub: 'Every record starts as a voice note in a bedroom.' },
  'Artist': { title: 'The Stage', sub: 'You will learn to hold a room before you fill one.' },
  'Manager': { title: 'The Roster', sub: 'Somebody has to believe in the acts nobody has heard yet.' },
  'Engineer': { title: 'The Console', sub: 'The mix is where the song stops being an idea.' },
  'A&R': { title: 'The Scout', sub: 'You hear the hit before the city does.' },
  'Film Director': { title: 'The Frame', sub: 'A story is a set of decisions about what to leave out.' },
  'Actor': { title: 'The Read', sub: 'Every take is a promise you have to keep twice.' },
};

/**
 * The opening, built from the save the game already wrote. Nothing here can
 * claim a name, a career or a hometown the player did not choose.
 */
export function openingTimeline(save) {
  const profile = save?.profile || {};
  const origin = save?.origin || {};
  const name = String(profile.name || 'Newcomer').trim();
  const career = profile.careerLabel || profile.career || 'Independent';
  const level = profile.level || 1;
  const hometown = origin.hometown ? `${origin.hometown}${origin.state ? `, ${origin.state}` : ''}` : 'Chester, SC';
  const destination = origin.destination || 'Charlotte, NC';
  const card = CAREER_CARDS[career] || { title: career, sub: 'Your career begins in Chester.' };

  return createTimeline({
    id: 'opening',
    title: 'Opening',
    kind: 'opening',
    shots: [
      { kicker: 'Tru Go Getta Productions', title: 'TGG World', sub: 'A Meridian story', hold: 2600, camera: { from: 'wide', to: 'close', move: 'push' } },
      { kicker: 'Chapter one', title: name, sub: `${career} · Level ${level}`, hold: 2400, voice: `${name}. ${career}.` },
      { kicker: 'Origin', title: hometown, sub: `→ ${destination}`, hold: 2400, transition: 'push' },
      { kicker: 'Your craft', title: card.title, sub: card.sub, hold: 2400 },
      { kicker: 'The door is open', title: 'Moving Day', sub: 'Everything after this is yours to earn.', hold: 2800, transition: 'dissolve' },
    ],
  });
}

/** A short introduction when a written mission starts. */
export function missionIntroTimeline(mission, save) {
  const chapter = mission?.chapter || 'Chapter';
  const title = mission?.title || 'Mission';
  const objectives = (mission?.objectives || []).length;
  return createTimeline({
    id: `mission-intro-${mission?.id || 'mission'}`,
    title: `Mission · ${title}`,
    kind: 'mission-intro',
    shots: [
      { kicker: chapter, title, sub: objectives ? `${objectives} objectives · ${mission?.location || 'Meridian'}` : 'Meridian', hold: 2200, transition: 'dissolve' },
    ],
  });
}

/** The completion beat that precedes the results card. */
export function missionCompleteTimeline({ mission = null, rewards = null } = {}) {
  const title = mission?.title || 'Cleared';
  const cash = rewards?.cash ? `$${Number(rewards.cash).toLocaleString('en-US')}` : null;
  return createTimeline({
    id: `mission-complete-${mission?.id || 'mission'}`,
    title: `Complete · ${title}`,
    kind: 'mission-complete',
    shots: [
      { kicker: 'The city noticed', title: 'Cleared', sub: cash ? `${title} · ${cash}` : title, hold: 1800, transition: 'whip' },
    ],
  });
}

/* ------------------------------------------------------------------- marks */

function profileKey(save) {
  const profile = save?.profile;
  if (!profile) return null;
  return String(profile.createdAt || profile.name || 'newcomer');
}

function readLocal(key) {
  try {
    return typeof localStorage !== 'undefined' && key ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeLocal(key, value) {
  try {
    if (typeof localStorage !== 'undefined' && key) localStorage.setItem(key, value);
  } catch {
    // A browser that refuses storage simply replays the cinematic.
  }
}

export function cinematicSeen(save, id) {
  const profile = profileKey(save);
  if (!profile || !id) return false;
  return Boolean(readLocal(`${SEEN_PREFIX}${profile}.${id}`));
}

export function markCinematicSeen(save, id) {
  const profile = profileKey(save);
  if (!profile || !id) return false;
  writeLocal(`${SEEN_PREFIX}${profile}.${id}`, new Date().toISOString());
  return true;
}

/** Voice-over preference: off unless the player (or QA) turns it on. */
export function voiceEnabled(save) {
  const profile = profileKey(save) || 'any';
  return readLocal(`${VOICE_PREFIX}${profile}`) === 'on';
}

export function setVoiceEnabled(save, enabled) {
  const profile = profileKey(save) || 'any';
  writeLocal(`${VOICE_PREFIX}${profile}`, enabled ? 'on' : 'off');
  return Boolean(enabled);
}

/**
 * Speak one line through the browser's own synthesizer. There is no recorded
 * voice-over asset in the project, so this is the supported resource: it is
 * silent unless it has been explicitly enabled, and it is never required for a
 * cinematic to read correctly (the subtitle is the line).
 */
export function speakLine(text, { enabled = false } = {}) {
  if (!enabled || !text || typeof speechSynthesis === 'undefined') return false;
  try {
    const line = new SpeechSynthesisUtterance(String(text));
    line.rate = 0.94;
    line.pitch = 0.96;
    speechSynthesis.speak(line);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  try {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  } catch {
    // Nothing to stop.
  }
}

/* ------------------------------------------------------------------ editor */

export function addShot(timeline, shot = {}, at = null) {
  const shots = [...timeline.shots];
  const index = at == null ? shots.length : Math.max(0, Math.min(shots.length, at));
  shots.splice(index, 0, normalizeShot(shot, index));
  return { ...timeline, shots: shots.map((row, i) => ({ ...row, id: row.id || `shot-${i + 1}` })) };
}

export function removeShot(timeline, index) {
  const shots = timeline.shots.filter((_, i) => i !== index);
  return { ...timeline, shots };
}

export function updateShot(timeline, index, patch = {}) {
  return {
    ...timeline,
    shots: timeline.shots.map((shot, i) => (i === index ? normalizeShot({ ...shot, ...patch }, i) : shot)),
  };
}

export function moveShot(timeline, from, to) {
  const shots = [...timeline.shots];
  if (from < 0 || from >= shots.length || to < 0 || to >= shots.length || from === to) return timeline;
  const [row] = shots.splice(from, 1);
  shots.splice(to, 0, row);
  return { ...timeline, shots };
}

export function toJSON(timeline) {
  return JSON.stringify({ version: CINEMATIC_VERSION, ...timeline }, null, 2);
}

export function fromJSON(text) {
  try {
    const parsed = JSON.parse(String(text));
    return createTimeline(parsed);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ player */

function isReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const CAMERA_CLASS = (camera) => (camera ? `is-${camera.move}` : 'is-static');

/**
 * Play a timeline over the game.
 *
 * Returns a handle: `{ shots, skip, stop, get index }`. `onDone` fires once,
 * on natural completion or skip, after the overlay has begun to fade.
 */
export function playCinematic({
  timeline,
  save = null,
  onDone = null,
  once = false,
  voice = null,
  className = '',
  skipLabel = 'Skip',
} = {}) {
  if (typeof document === 'undefined' || !document.body || !timeline) return null;
  if (once && cinematicSeen(save, timeline.id)) {
    onDone?.();
    return null;
  }
  document.querySelector('.tgg-cine')?.remove();

  const reduced = isReducedMotion();
  const shots = timeline.shots || [];
  if (!shots.length) {
    onDone?.();
    return null;
  }
  const speaking = voice == null ? voiceEnabled(save) : Boolean(voice);

  const root = document.createElement('div');
  root.className = `tgg-cine ${className}`.trim();
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', timeline.title || 'Cinematic');

  const frame = document.createElement('div');
  frame.className = 'tgg-cine-frame';

  const barTop = document.createElement('span');
  barTop.className = 'tgg-cine-bar is-top';
  barTop.setAttribute('aria-hidden', 'true');
  const barBottom = barTop.cloneNode();
  barBottom.className = 'tgg-cine-bar is-bottom';

  const stage = document.createElement('div');
  stage.className = 'tgg-cine-stage';

  const kicker = document.createElement('span');
  kicker.className = 'tgg-cine-kicker';

  const title = document.createElement('strong');
  title.className = 'tgg-cine-title';

  const sub = document.createElement('span');
  sub.className = 'tgg-cine-sub';

  const subtitle = document.createElement('p');
  subtitle.className = 'tgg-cine-subtitle';
  subtitle.setAttribute('aria-live', 'polite');

  const rule = document.createElement('i');
  rule.className = 'tgg-cine-rule';

  stage.append(kicker, title, sub, subtitle, rule);

  const progress = document.createElement('div');
  progress.className = 'tgg-cine-progress';
  progress.setAttribute('aria-hidden', 'true');
  const cells = shots.map(() => {
    const cell = document.createElement('i');
    progress.append(cell);
    return cell;
  });

  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'tgg-cine-skip';
  skip.textContent = `${skipLabel} ▸`;

  const foot = document.createElement('footer');
  foot.className = 'tgg-cine-foot';
  const hint = document.createElement('span');
  hint.className = 'tgg-cine-hint';
  hint.textContent = 'Click or press any key to advance';
  foot.append(hint, progress, skip);

  frame.append(barTop, stage, foot, barBottom);
  root.append(frame);
  document.body.append(root);

  let index = -1;
  let finished = false;
  let timer = 0;

  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    window.removeEventListener('keydown', onKey, true);
    if (once) markCinematicSeen(save, timeline.id);
    stopSpeaking();
    root.classList.add('is-out');
    document.body.classList.remove('is-cinematic');
    const dead = root;
    window.setTimeout(() => dead.remove(), 620);
    onDone?.();
  };

  const paint = () => {
    const shot = shots[index];
    stage.className = `tgg-cine-stage ${CAMERA_CLASS(shot.camera)}`;
    kicker.textContent = shot.kicker || '';
    title.textContent = shot.title || '';
    sub.textContent = shot.sub || '';
    subtitle.textContent = shot.subtitle || '';
    subtitle.hidden = !shot.subtitle;
    cells.forEach((cell, i) => {
      cell.classList.toggle('is-past', i < index);
      cell.classList.toggle('is-now', i === index);
    });
    stage.classList.remove('is-in');
    void stage.offsetWidth;
    stage.classList.add('is-in');
    if (shot.voice) speakLine(shot.voice, { enabled: speaking });
  };

  const advance = () => {
    if (finished) return;
    index += 1;
    if (index >= shots.length) {
      finish();
      return;
    }
    paint();
    const shot = shots[index];
    timer = window.setTimeout(advance, reduced ? Math.min(shot.hold, 1600) : shot.hold);
  };

  function onKey(event) {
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
  document.body.classList.add('is-cinematic');

  requestAnimationFrame(() => root.classList.add('is-on'));
  advance();

  return {
    timeline,
    get index() {
      return index;
    },
    get shots() {
      return shots.length;
    },
    skip: finish,
    stop: finish,
  };
}

/**
 * A small timeline editor, mounted in the browser. It edits the same data the
 * player plays, previews it, and exports JSON so a cinematic can be authored
 * once and reviewed like any other asset.
 */
export function openTimelineEditor({ timeline, onClose = null, onSaved = null } = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  document.querySelector('.tgg-timeline')?.remove();
  let working = createTimeline(timeline || creditsTimeline());

  const root = document.createElement('div');
  root.className = 'tgg-timeline';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Cinematic timeline editor');

  const head = document.createElement('header');
  head.className = 'tgg-timeline-head';
  const heading = document.createElement('div');
  const kicker = document.createElement('span');
  kicker.className = 'tgg-cine-kicker';
  kicker.textContent = 'Cinematic timeline';
  const name = document.createElement('strong');
  name.className = 'tgg-timeline-title';
  heading.append(kicker, name);

  const actions = document.createElement('div');
  actions.className = 'tgg-timeline-actions';
  const previewBtn = document.createElement('button');
  previewBtn.type = 'button';
  previewBtn.className = 'tgg-cine-skip';
  previewBtn.textContent = 'Preview';
  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'tgg-cine-skip';
  exportBtn.textContent = 'Copy JSON';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'tgg-cine-skip';
  closeBtn.textContent = 'Close';
  actions.append(previewBtn, exportBtn, closeBtn);
  head.append(heading, actions);

  const list = document.createElement('ol');
  list.className = 'tgg-timeline-list';
  const status = document.createElement('p');
  status.className = 'tgg-timeline-status';

  root.append(head, list, status);
  document.body.append(root);

  const render = () => {
    name.textContent = working.title;
    list.textContent = '';
    working.shots.forEach((shot, i) => {
      const row = document.createElement('li');
      row.className = 'tgg-timeline-shot';
      row.dataset.index = String(i);

      const order = document.createElement('span');
      order.className = 'tgg-timeline-order';
      order.textContent = String(i + 1).padStart(2, '0');

      const fields = document.createElement('div');
      fields.className = 'tgg-timeline-fields';
      const make = (label, value, onChange, type = 'text') => {
        const wrap = document.createElement('label');
        wrap.className = 'tgg-timeline-field';
        const caption = document.createElement('span');
        caption.textContent = label;
        const input = document.createElement('input');
        input.type = type;
        if (type === 'number') {
          input.min = String(MIN_HOLD);
          input.max = String(MAX_HOLD);
          input.step = '100';
        }
        input.value = String(value);
        input.addEventListener('change', () => {
          working = updateShot(working, i, { [label]: onChange(input.value) });
          render();
        });
        wrap.append(caption, input);
        return wrap;
      };
      fields.append(
        make('kicker', shot.kicker, (v) => v),
        make('title', shot.title, (v) => v),
        make('sub', shot.sub, (v) => v),
        make('hold', shot.hold, (v) => Number(v), 'number'),
      );

      const tools = document.createElement('div');
      tools.className = 'tgg-timeline-tools';
      const up = document.createElement('button');
      up.type = 'button';
      up.textContent = '↑';
      up.className = 'tgg-timeline-tool';
      up.title = 'Move earlier';
      up.disabled = i === 0;
      up.addEventListener('click', () => {
        working = moveShot(working, i, i - 1);
        render();
      });
      const down = document.createElement('button');
      down.type = 'button';
      down.textContent = '↓';
      down.className = 'tgg-timeline-tool';
      down.title = 'Move later';
      down.disabled = i === working.shots.length - 1;
      down.addEventListener('click', () => {
        working = moveShot(working, i, i + 1);
        render();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '✕';
      remove.className = 'tgg-timeline-tool is-danger';
      remove.title = 'Delete shot';
      remove.addEventListener('click', () => {
        working = removeShot(working, i);
        render();
      });
      tools.append(up, down, remove);

      row.append(order, fields, tools);
      list.append(row);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'tgg-timeline-add';
    add.textContent = '+ Add shot';
    add.addEventListener('click', () => {
      working = addShot(working, { kicker: 'New beat', title: 'Untitled', sub: '', hold: 2000 });
      render();
    });
    list.append(add);

    const problems = validateTimeline(working);
    status.textContent = problems.length
      ? problems.join(' · ')
      : `${working.shots.length} shots · ${(timelineDuration(working) / 1000).toFixed(1)}s`;
  };

  previewBtn.addEventListener('click', () => playCinematic({ timeline: working }));
  exportBtn.addEventListener('click', () => {
    const text = toJSON(working);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
    status.textContent = 'Timeline JSON copied.';
    onSaved?.(working);
  });
  closeBtn.addEventListener('click', () => {
    root.remove();
    onClose?.();
  });

  render();
  return {
    get timeline() {
      return working;
    },
    close: () => {
      root.remove();
      onClose?.();
    },
  };
}
