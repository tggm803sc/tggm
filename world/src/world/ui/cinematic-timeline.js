/**
 * TGG World 2027 — cinematic timeline authoring.
 *
 * This module owns the editable data and the timeline editor. It deliberately
 * contains no player: the authoritative playback is `game/cinematics.js`, driven
 * by the live session. The editor's Preview button hands its timeline back to
 * the host, which maps it onto that one player, so there is no second overlay
 * engine and no second story-state store.
 *
 * A timeline is plain data — shots with a kicker, title, subtitle and hold — so
 * it can be edited, validated, exported and replayed without the renderer.
 */

export const TIMELINE_VERSION = 1;
export const MIN_HOLD = 600;
export const MAX_HOLD = 12000;
const DEFAULT_HOLD = 2400;

export const TRANSITIONS = Object.freeze(['cut', 'dissolve', 'push', 'whip']);
export const CAMERA_MOVES = Object.freeze(['push', 'pull', 'pan-left', 'pan-right', 'crane-up', 'static']);

const clampHold = (value) => Math.min(MAX_HOLD, Math.max(MIN_HOLD, Math.round(Number(value) || DEFAULT_HOLD)));

/** One shot, with every field explicit; imported data is normalised, not rejected. */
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
  };
}

export function createTimeline({ id = 'cinematic', title = 'Cinematic', kind = 'scene', shots = [] } = {}) {
  return {
    version: TIMELINE_VERSION,
    id: String(id),
    title: String(title),
    kind: String(kind),
    shots: shots.map((shot, index) => normalizeShot(shot, index)),
  };
}

export function timelineDuration(timeline) {
  return (timeline?.shots || []).reduce((total, shot) => total + shot.hold, 0);
}

/** Structural problems, in the words the editor can show the author. */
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

export function addShot(timeline, shot = {}, at = null) {
  const shots = [...timeline.shots];
  const index = at == null ? shots.length : Math.max(0, Math.min(shots.length, at));
  shots.splice(index, 0, normalizeShot(shot, index));
  return { ...timeline, shots: shots.map((row, i) => ({ ...row, id: row.id || `shot-${i + 1}` })) };
}

export function removeShot(timeline, index) {
  return { ...timeline, shots: timeline.shots.filter((_, i) => i !== index) };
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
  return JSON.stringify({ version: TIMELINE_VERSION, ...timeline }, null, 2);
}

export function fromJSON(text) {
  try {
    const parsed = JSON.parse(String(text));
    return createTimeline(parsed);
  } catch {
    return null;
  }
}

/** A neutral starting point for a new authoring session; no story content. */
export function starterTimeline() {
  return createTimeline({
    id: 'new-cinematic',
    title: 'New cinematic',
    shots: [{ kicker: 'NEW BEAT', title: 'Untitled', sub: '', hold: 2400 }],
  });
}

/* ------------------------------------------------------------------ editor */

/**
 * Play an authored timeline through the session's cinematic player.
 *
 * The editor owns data; the session owns playback. Each beat is anchored to
 * the camera the author is looking at, so a preview shows the real frame, HUD
 * and score rather than a second overlay engine.
 */
export function previewTimelineThrough(session, timeline, { onEnd = null } = {}) {
  if (!session?.playCinematic) return { ok: false, reason: 'no-session' };
  if (!timeline?.shots?.length) return { ok: false, reason: 'empty-timeline' };
  const pose = session.cameraPose?.() || { pos: [0, 3, 8], target: [0, 1.2, 0], fov: 46 };
  return session.playCinematic({
    id: `editor-${timeline.id || 'preview'}`,
    kind: 'editor',
    title: timeline.title || 'Cinematic preview',
    subtitle: 'Timeline preview',
    // A tool preview should not restart the story score under the editor.
    score: 'explore',
    skippable: true,
    shots: timeline.shots.map((entry) => ({
      duration: Math.max(0.6, (entry.hold || 2400) / 1000),
      camera: { pos: pose.pos, target: pose.target, fov: pose.fov },
      title: entry.title || '',
      chapter: entry.kicker || '',
      ...(entry.sub ? { line: { speaker: '', text: entry.sub } } : {}),
    })),
  }, { onEnd });
}

const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

/**
 * Open the timeline editor over the game.
 *
 * `onPreview(timeline)` is required for Preview to work and should play the
 * timeline through the session's cinematic player. The editor never plays,
 * pauses or stores story state itself.
 */
export function openTimelineEditor({ timeline, onPreview = null, onClose = null, onSaved = null } = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  document.querySelector('.tgg-timeline')?.remove();
  let working = createTimeline(timeline || starterTimeline());
  const previouslyFocused = document.activeElement;

  const root = make('div', 'tgg-timeline');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Cinematic timeline editor');

  const head = make('header', 'tgg-timeline-head');
  const heading = make('div');
  heading.append(
    make('span', 'tgg-timeline-kicker', 'Cinematic timeline'),
    make('strong', 'tgg-timeline-title', working.title),
  );

  const actions = make('div', 'tgg-timeline-actions');
  const previewBtn = make('button', 'tgg-timeline-action', 'Preview');
  previewBtn.type = 'button';
  previewBtn.disabled = !onPreview;
  previewBtn.title = onPreview ? 'Play through the session cinematic player' : 'Preview is unavailable here';
  const exportBtn = make('button', 'tgg-timeline-action', 'Copy JSON');
  exportBtn.type = 'button';
  const closeBtn = make('button', 'tgg-timeline-action is-close', 'Close');
  closeBtn.type = 'button';
  actions.append(previewBtn, exportBtn, closeBtn);
  head.append(heading, actions);

  const list = make('ol', 'tgg-timeline-list');
  const status = make('p', 'tgg-timeline-status');
  status.setAttribute('role', 'status');
  root.append(head, list, status);
  document.body.append(root);

  const refreshStatus = () => {
    const problems = validateTimeline(working);
    status.textContent = problems.length
      ? problems.join(' · ')
      : `${working.shots.length} shots · ${(timelineDuration(working) / 1000).toFixed(1)}s`;
    status.classList.toggle('is-error', problems.length > 0);
  };

  const close = () => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keydown', anchorKeys, true);
    root.remove();
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
      try {
        previouslyFocused.focus({ preventScroll: true });
      } catch {
        // The original control may belong to a panel that has since closed.
      }
    }
    onClose?.();
  };

  // The editor is modal: any key pressed while it is open is meant for it, so
  // game keys never leak through to movement (the editor takes the keyboard
  // for the duration; the game's own Escape/tab handling stays out of it).
  const anchorKeys = (event) => {
    if (root.classList.contains('is-previewing')) return;
    if (event.key === 'Escape' || event.key === 'Tab' || event.key === ' ') event.stopPropagation();
  };

  const onKeyDown = (event) => {
    // While previewing, Escape/Space belong to the cinematic player.
    if (root.classList.contains('is-previewing')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  const field = (label, value, save, { type = 'text', step = null } = {}) => {
    const wrap = make('label', 'tgg-timeline-field');
    wrap.append(make('span', null, label));
    const input = make('input');
    input.type = type;
    input.value = String(value);
    if (type === 'number') {
      input.min = String(MIN_HOLD);
      input.max = String(MAX_HOLD);
      input.step = String(step || 100);
    }
    input.addEventListener('change', () => {
      save(input.value);
      refreshStatus();
    });
    wrap.append(input);
    return { wrap, input };
  };

  const render = () => {
    list.textContent = '';
    working.shots.forEach((shot, index) => {
      const row = make('li', 'tgg-timeline-shot');
      row.dataset.index = String(index);
      row.append(make('span', 'tgg-timeline-order', String(index + 1).padStart(2, '0')));

      const fields = make('div', 'tgg-timeline-fields');
      const kicker = field('kicker', shot.kicker, (value) => {
        working = updateShot(working, index, { kicker: value });
      });
      const title = field('title', shot.title, (value) => {
        working = updateShot(working, index, { title: value });
      });
      const sub = field('sub', shot.sub, (value) => {
        working = updateShot(working, index, { sub: value });
      });
      const hold = field('hold', shot.hold, (value) => {
        working = updateShot(working, index, { hold: Number(value) });
      }, { type: 'number' });
      fields.append(kicker.wrap, title.wrap, sub.wrap, hold.wrap);

      const tools = make('div', 'tgg-timeline-tools');
      const button = (text, label, disabled, run, danger = false) => {
        const control = make('button', `tgg-timeline-tool${danger ? ' is-danger' : ''}`, text);
        control.type = 'button';
        control.title = label;
        control.setAttribute('aria-label', label);
        control.disabled = disabled;
        control.addEventListener('click', () => {
          run();
          render();
          refreshStatus();
        });
        return control;
      };
      tools.append(
        button('↑', 'Move earlier', index === 0, () => {
          working = moveShot(working, index, index - 1);
        }),
        button('↓', 'Move later', index === working.shots.length - 1, () => {
          working = moveShot(working, index, index + 1);
        }),
        button('✕', 'Delete shot', false, () => {
          working = removeShot(working, index);
        }, true),
      );

      row.append(fields, tools);
      list.append(row);
    });

    const add = make('button', 'tgg-timeline-add', '+ Add shot');
    add.type = 'button';
    add.addEventListener('click', () => {
      working = addShot(working, { kicker: 'NEW BEAT', title: 'Untitled', sub: '', hold: 2000 });
      render();
      refreshStatus();
    });
    list.append(add);
    refreshStatus();
  };

  previewBtn.addEventListener('click', () => {
    if (!onPreview) return;
    // The session player owns the frame and sits under this editor, so step
    // aside while it plays and come back when its end callback fires.
    root.classList.add('is-previewing');
    const restore = () => root.classList.remove('is-previewing');
    const result = onPreview(working, { onEnd: restore });
    if (!result || result.ok === false) {
      restore();
      status.textContent = `Preview unavailable: ${result?.reason || 'no player'}`;
      status.classList.add('is-error');
    }
  });

  exportBtn.addEventListener('click', () => {
    const text = toJSON(working);
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
    else {
      const area = make('textarea', 'tgg-timeline-export');
      area.value = text;
      root.append(area);
      area.select();
    }
    status.textContent = 'Timeline JSON copied.';
    status.classList.remove('is-error');
    onSaved?.(working);
  });

  closeBtn.addEventListener('click', close);
  window.addEventListener('keydown', anchorKeys, true);
  window.addEventListener('keydown', onKeyDown, true);

  render();
  list.querySelector('input')?.focus({ preventScroll: true });
  return {
    get timeline() {
      return working;
    },
    close,
  };
}

/** Every open editor, so other overlays can yield to a preview in progress. */
export function isTimelinePreviewing() {
  return Boolean(typeof document !== 'undefined' && document.querySelector('.tgg-timeline.is-previewing'));
}
