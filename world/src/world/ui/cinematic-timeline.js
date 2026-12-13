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
 * it can be edited, validated, exported and replayed without the renderer. The
 * fields the editor does not show (camera coordinates, stage directions, cues)
 * ride along in `shot.story`; `ui/cinematic-authoring.js` owns that bridge and
 * the round-trip back into `cinematic-sequences.js`.
 */

import {
  findSequenceLiteral,
  parsePasted,
  previewSequenceFrom,
  replaceSequenceLiteral,
  sequenceToTimeline,
  toSequenceSource,
} from './cinematic-authoring.js';
import { REVIEW_TAKE_FPS, REVIEW_TAKE_MS, startReviewTake } from './cinematic-review-take.js';

export const TIMELINE_VERSION = 1;
export const MIN_HOLD = 600;
export const MAX_HOLD = 12000;
const DEFAULT_HOLD = 2400;

/** The fields the editor renders; everything else travels in `shot.story`. */
const EDITOR_FIELDS = new Set(['id', 'kicker', 'title', 'sub', 'hold', 'transition', 'camera', 'story']);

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

export function createTimeline({ id = 'cinematic', title = 'Cinematic', kind = 'scene', shots = [], meta } = {}) {
  return {
    version: TIMELINE_VERSION,
    id: String(id),
    title: String(title),
    kind: String(kind),
    shots: shots.map((shot, index) => ({ ...normalizeShot(shot, index), ...(shot.story ? { story: shot.story } : {}) })),
    ...(meta ? { meta } : {}),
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
  // A duplicate keeps what the editor does not show, so re-adding a real shot
  // does not lose its camera.
  const added = normalizeShot(shot, index);
  shots.splice(index, 0, shot.story === undefined ? added : { ...added, story: shot.story });
  return { ...timeline, shots: shots.map((row, i) => ({ ...row, id: row.id || `shot-${i + 1}` })) };
}

export function removeShot(timeline, index) {
  return { ...timeline, shots: timeline.shots.filter((_, i) => i !== index) };
}

export function updateShot(timeline, index, patch = {}) {
  return {
    ...timeline,
    shots: timeline.shots.map((shot, i) => {
      if (i !== index) return shot;
      const next = normalizeShot({ ...shot, ...patch }, i);
      // `story` is the sequence data the editor cannot show (camera, cues,
      // stage). The normaliser only knows the editor's own fields, so an edit
      // to a title would otherwise erase the shot's camera.
      return shot.story === undefined ? next : { ...next, story: shot.story };
    }),
  };
}

/** Author an absolute, locked camera frame from the live session, not a fake thumbnail. */
export function frameShotFromPose(timeline, index, pose) {
  const vec = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
  if (!timeline?.shots?.[index] || !vec(pose?.pos) || !vec(pose?.target) ||
      !Number.isFinite(pose.fov) || pose.fov < 1 || pose.fov > 179 ||
      pose.pos.every((axis, i) => axis === pose.target[i])) return null;
  const shots = [...timeline.shots];
  const shot = shots[index];
  const story = { ...shot.story, pos: [...pose.pos], target: [...pose.target], fov: pose.fov };
  // Reframing explicitly replaces both ends of the old move. Keep dialogue,
  // cues, and other non-camera fields untouched.
  delete story.relative;
  delete story.cameraEnd;
  shots[index] = { ...shot, camera: { from: 'static', to: 'static', move: 'static' }, story };
  return { ...timeline, shots };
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
export function previewTimelineThrough(session, timeline, { onEnd = null, reviewFrameRate = 0 } = {}) {
  if (!session?.playCinematic) return { ok: false, reason: 'no-session' };
  if (!timeline?.shots?.length) return { ok: false, reason: 'empty-timeline' };
  const pose = session.cameraPose?.() || { pos: [0, 3, 8], target: [0, 1.2, 0], fov: 46 };
  // A real sequence previews through its own camera, so a preview is the shot
  // the player would show; a timeline authored from scratch has no camera data
  // yet and falls back to the frame the author is looking at.
  const sequence = previewSequenceFrom(timeline, pose);
  return session.playCinematic(sequence, { onEnd, ...(reviewFrameRate ? { reviewFrameRate } : {}) });
}

const downloadFile = (name, text) => {
  if (typeof document === 'undefined' || typeof URL?.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
};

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
export function openTimelineEditor({
  timeline,
  onPreview = null,
  getCameraPose = null,
  getReviewSource = null,
  onCancelReview = null,
  onClose = null,
  onSaved = null,
  sequences = null,
  loadSequence = null,
} = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  document.querySelector('.tgg-timeline')?.remove();
  let working = createTimeline(timeline || starterTimeline());
  let workingSource = null;
  let take = null, takeUrl = null;
  const clearTakeUrl = () => {
    if (takeUrl) URL.revokeObjectURL(takeUrl);
    takeUrl = null;
  };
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
  const importBtn = make('button', 'tgg-timeline-action', 'Paste…');
  importBtn.type = 'button';
  importBtn.title = 'Load a timeline or a story sequence from pasted JSON';
  const exportBtn = make('button', 'tgg-timeline-action', 'Copy JSON');
  exportBtn.type = 'button';
  const codeBtn = make('button', 'tgg-timeline-action', 'To sequence code');
  codeBtn.type = 'button';
  codeBtn.title = 'Export as the literal for cinematic-sequences.js';
  const closeBtn = make('button', 'tgg-timeline-action is-close', 'Close');
  closeBtn.type = 'button';
  actions.append(previewBtn);
  const recordBtn = make('button', 'tgg-timeline-action', 'Record review take');
  recordBtn.type = 'button';
  recordBtn.title = 'Record up to 30 seconds of the game picture only; no microphone or desktop capture';
  if (onPreview && getReviewSource) actions.append(recordBtn);
  actions.append(importBtn, exportBtn, codeBtn, closeBtn);
  head.append(heading, actions);

  // Real story sequences open read-only-in-shape but fully editable: their
  // camera, cues and lines travel in `shot.story` and survive the round-trip.
  let sourcePicker = null;
  if (Array.isArray(sequences) && sequences.length) {
    sourcePicker = make('label', 'tgg-timeline-source');
    sourcePicker.append(make('span', null, 'Sequence'));
    const select = make('select');
    select.append(new Option('New cinematic', ''));
    for (const id of sequences) select.append(new Option(id, id));
    select.addEventListener('change', () => {
      if (!select.value) return;
      const loaded = loadSequence?.(select.value) || null;
      const sequenceTimeline = loaded ? { timeline: sequenceToTimeline(loaded.sequence || loaded), source: loaded.source || null } : null;
      if (!sequenceTimeline) {
        status.textContent = `Could not read ${select.value}.`;
        status.classList.add('is-error');
        return;
      }
      working = sequenceTimeline.timeline;
      workingSource = sequenceTimeline.source;
      renderTitle();
      render();
    });
    sourcePicker.append(select);
    head.insertBefore(sourcePicker, actions);
  }

  const list = make('ol', 'tgg-timeline-list');
  const status = make('p', 'tgg-timeline-status');
  status.setAttribute('role', 'status');
  const panel = make('section', 'tgg-timeline-panel');
  panel.hidden = true;
  root.append(head, list, panel, status);
  document.body.append(root);

  const renderTitle = () => {
    heading.replaceChildren(
      make('span', 'tgg-timeline-kicker', workingSource ? 'Authored sequence' : 'Cinematic timeline'),
      make('strong', 'tgg-timeline-title', working.title),
    );
  };

  const refreshStatus = () => {
    const problems = validateTimeline(working);
    status.textContent = problems.length
      ? problems.join(' · ')
      : `${working.shots.length} shots · ${(timelineDuration(working) / 1000).toFixed(1)}s`;
    status.classList.toggle('is-error', problems.length > 0);
  };

  const showPanel = (title, text, actions = []) => {
    clearTakeUrl();
    panel.replaceChildren(make('h2', 'tgg-timeline-panel-title', title));
    if (text != null) {
      const area = make('textarea', 'tgg-timeline-export');
      area.value = text;
      area.readOnly = true;
      area.spellcheck = false;
      area.setAttribute('aria-label', title);
      area.addEventListener('focus', () => area.select());
      panel.append(area);
    }
    if (actions.length) {
      const bar = make('div', 'tgg-timeline-actions');
      for (const [label, run] of actions) {
        const control = make('button', 'tgg-timeline-action', label);
        control.type = 'button';
        control.addEventListener('click', run);
        bar.append(control);
      }
      panel.append(bar);
    }
    panel.hidden = false;
    panel.querySelector('textarea')?.focus({ preventScroll: true });
  };

  const hidePanel = () => {
    panel.hidden = true;
    panel.replaceChildren();
    clearTakeUrl();
  };

  // The clipboard is a convenience, not the export: a browser without it (or
  // a document-only host) still gets the text in the panel to copy by hand.
  const copyText = (text) => {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : null;
    if (clipboard?.writeText) return Promise.resolve(clipboard.writeText(text)).catch(() => false);
    return Promise.resolve(false);
  };

  const close = () => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keydown', anchorKeys, true);
    take?.cancel();
    root.remove();
    hidePanel();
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

      if (getCameraPose) {
        const frameBtn = make('button', 'tgg-timeline-tool is-framing', 'Frame');
        frameBtn.type = 'button';
        frameBtn.title = 'Replace this shot’s camera move with a locked frame from your current game view';
        frameBtn.setAttribute('aria-label', `Frame shot ${index + 1} from game`);
        frameBtn.addEventListener('click', () => {
          const framed = frameShotFromPose(working, index, getCameraPose());
          status.classList.toggle('is-error', !framed);
          if (!framed) {
            status.textContent = 'No live camera frame is available.';
            return;
          }
          working = framed;
          frameBtn.dataset.framed = 'true';
          status.textContent = `Shot ${index + 1} now uses the current game camera.`;
        });
        tools.prepend(frameBtn);
      }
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

  recordBtn.addEventListener('click', async () => {
    if (take) return;
    const ms = timelineDuration(working);
    if (!ms || ms > REVIEW_TAKE_MS) {
      status.textContent = 'Use a timeline between one shot and 30 seconds for a review take.';
      status.classList.add('is-error');
      return;
    }
    const source = getReviewSource();
    recordBtn.disabled = true;
    const capture = startReviewTake(source);
    if (!root.isConnected) {
      if (capture.ok) capture.cancel();
      return;
    }
    if (!capture.ok) {
      recordBtn.disabled = false;
      status.textContent = capture.reason;
      status.classList.add('is-error');
      return;
    }
    take = capture;
    root.classList.add('is-previewing');
    const restore = () => root.classList.remove('is-previewing');
    try {
      const playback = onPreview(working, { reviewFrameRate: REVIEW_TAKE_FPS, onEnd: () => { restore(); capture.finish(); } });
      if (!playback || playback.ok === false) {
        restore();
        capture.cancel('The game could not play this timeline.');
      }
    } catch {
      restore();
      capture.cancel('The game could not play this timeline.');
    }
    const result = await capture.done;
    take = null;
    recordBtn.disabled = false;
    if (!root.isConnected) return;
    status.classList.toggle('is-error', !result.ok);
    if (!result.ok) {
      if (root.classList.contains('is-previewing')) {
        onCancelReview?.();
        restore();
      }
      status.textContent = result.reason;
      return;
    }
    showPanel('Review take · game picture only', null, [['Close', hidePanel]]);
    takeUrl = URL.createObjectURL(result.blob);
    const player = make('video', 'tgg-timeline-review-video');
    player.muted = true;
    player.src = takeUrl;
    player.controls = true;
    player.playsInline = true;
    player.preload = 'metadata';
    player.setAttribute('aria-label', 'Recorded game preview');
    player.addEventListener('error', () => {
      status.classList.add('is-error');
      status.textContent = 'This browser could not play the encoded preview.';
    }, { once: true });
    const save = make('a', 'tgg-timeline-action is-save-take', 'Save take');
    save.href = takeUrl;
    save.download = 'tgg-review-take.' + (result.blob.type.startsWith('video/mp4') ? 'mp4' : 'webm');
    panel.append(player, save);
    status.textContent = `${result.frames} game frames recorded. Nothing was uploaded, saved to your career or published.`;
  });

  exportBtn.addEventListener('click', () => {
    const text = toJSON(working);
    copyText(text);
    showPanel('Timeline JSON — paste back with “Paste…”', text);
    status.textContent = 'Timeline JSON ready to copy.';
    status.classList.remove('is-error');
    onSaved?.(working);
  });

  codeBtn.addEventListener('click', () => {
    const code = toSequenceSource(working);
    // `workingSource` is the real file (or a captured `__SOURCE__`) when the
    // timeline came from a shipped sequence; a freestanding one has none.
    const file = workingSource?.source || (typeof workingSource === 'string' ? workingSource : null);
    const located = file ? findSequenceLiteral(file, working.id) : null;
    // The host supplies the replacement, because only it knows where the file
    // is; without one the literal is still produced, just not applied.
    const applied = typeof workingSource?.replace === 'function'
      ? (() => {
          const result = workingSource.replace(code);
          return result?.ok ? result.source : null;
        })()
      : null;
    const text = applied || code;
    const title = applied
      ? `cinematic-sequences.js — ${working.id} replaced; save the file to apply`
      : `cinematic-sequences.js — add or replace the “${working.id}” entry with this`;
    copyText(text);
    showPanel(title, text, [
      ['Copy again', () => copyText(text)],
      ['Download file', () => downloadFile(applied ? 'cinematic-sequences.js' : `${working.id}.js`, text)],
      ['Close', hidePanel],
    ]);
    status.textContent = located
      ? `Found ${working.id} at offset ${located.start}.`
      : applied
        ? `${working.id} written into the shipped source.`
        : `${working.id} is built at play time — add its literal as a new entry.`;
    status.classList.toggle('is-error', !applied && Boolean(located));
    onSaved?.(working);
  });

  importBtn.addEventListener('click', () => {
    const area = make('textarea', 'tgg-timeline-import');
    area.placeholder = 'Paste a timeline JSON, a story sequence, or a whole entry from cinematic-sequences.js';
    area.setAttribute('aria-label', 'Paste a timeline or sequence');
    panel.replaceChildren(make('h2', 'tgg-timeline-panel-title', 'Paste JSON'), area);
    const bar = make('div', 'tgg-timeline-actions');
    const load = make('button', 'tgg-timeline-action', 'Load');
    load.type = 'button';
    load.addEventListener('click', () => {
      const parsed = parsePasted(area.value);
      if (!parsed.ok) {
        status.textContent = `Could not load: ${parsed.reason.replace('-', ' ')}.`;
        status.classList.add('is-error');
        return;
      }
      working = parsed.timeline;
      workingSource = null;
      renderTitle();
      hidePanel();
      render();
      status.textContent = parsed.kind === 'sequence'
        ? `Loaded sequence ${working.id} · ${working.shots.length} shots.`
        : `Loaded timeline ${working.id} · ${working.shots.length} shots.`;
      status.classList.remove('is-error');
    });
    const cancel = make('button', 'tgg-timeline-action', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', hidePanel);
    bar.append(load, cancel);
    panel.append(bar);
    panel.hidden = false;
    area.focus({ preventScroll: true });
  });

  closeBtn.addEventListener('click', close);
  window.addEventListener('keydown', anchorKeys, true);
  window.addEventListener('keydown', onKeyDown, true);

  render();
  list.querySelector('input')?.focus({ preventScroll: true });
  renderTitle();
  return {
    get timeline() {
      return working;
    },
    get source() {
      return workingSource;
    },
    close,
  };
}

/** Every open editor, so other overlays can yield to a preview in progress. */
export function isTimelinePreviewing() {
  return Boolean(typeof document !== 'undefined' && document.querySelector('.tgg-timeline.is-previewing'));
}
