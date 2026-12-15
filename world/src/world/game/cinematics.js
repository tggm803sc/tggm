/**
 * The cinematic player.
 *
 * A sequence of timed shots (see `cinematic-sequences.js`) is played against
 * the live session: the session supplies the camera, the actors and the audio,
 * this module owns the timeline, the letterbox, the subtitles, skipping and the
 * Reduced Motion cut mode.
 *
 * It has no scene knowledge. Every shot callback is handed to the session, so
 * the same player can frame a bed in Chester or a delivery bay in Midtown.
 */

const fmt = (seconds) => {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
};

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

/**
 * Pure timeline lookup, exported so the shot pacing can be tested without a
 * browser. Returns the active shot and its local progress.
 */
export function shotAt(sequence, seconds) {
  const shots = sequence?.shots || [];
  let remaining = Math.max(0, Number(seconds) || 0);
  for (let index = 0; index < shots.length; index += 1) {
    const entry = shots[index];
    const duration = Number(entry.duration) || 0;
    if (remaining < duration || index === shots.length - 1) {
      return {
        index,
        shot: entry,
        local: Math.min(duration, remaining),
        progress: duration > 0 ? Math.min(1, remaining / duration) : 1,
      };
    }
    remaining -= duration;
  }
  return { index: 0, shot: shots[0] || null, local: 0, progress: 0 };
}

export function createCinematicPlayer({
  root = typeof document !== 'undefined' ? document.body : null,
  hud = null,
  audio = null,
  reducedMotion = false,
  onFrame = () => {},
  onStage = () => {},
  onCue = () => {},
  onGesture = () => {},
  onExpression = () => {},
  onEnd = () => {},
  onSkip = () => {},
} = {}) {
  let overlay = null;
  let titleEl = null;
  let chapterEl = null;
  let speakerEl = null;
  let lineEl = null;
  let skipEl = null;
  let progressEl = null;
  let timeEl = null;
  let queue = [];
  let sequence = null;
  let elapsed = 0;
  let index = -1;
  let active = false;
  let finished = true;
  let skipped = false;
  let totalBefore = 0;
  let totalDuration = 0;
  let lastSpeaker = null;
  let endCallback = null;
  let reduce = !!reducedMotion;
  // Cinematic time is wall-clock, not simulation time. The renderer caps its
  // delta to keep physics stable; on a slow device that cap would stretch a
  // ten-second scene into minutes. `lastTick` is reset for every sequence.
  let lastTick = 0;

  function build() {
    if (!root || overlay || typeof document === 'undefined') return overlay;
    overlay = document.createElement('div');
    overlay.className = 'w-cinema';
    overlay.hidden = true;
    overlay.setAttribute('role', 'region');
    overlay.setAttribute('aria-label', 'Cinematic sequence');
    // Build actual elements so DOM adapters need not implement HTML parsing.
    const add = (parent, tag, className) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      parent.appendChild(node);
      return node;
    };
    add(overlay, 'div', 'w-cinema-bar w-cinema-bar-top');
    add(overlay, 'div', 'w-cinema-bar w-cinema-bar-bottom');
    const top = add(overlay, 'div', 'w-cinema-top');
    chapterEl = add(top, 'span', 'w-cinema-chapter');
    timeEl = add(top, 'span', 'w-cinema-time');
    titleEl = add(add(overlay, 'div', 'w-cinema-title-wrap'), 'span', 'w-cinema-title');
    const sub = add(overlay, 'div', 'w-cinema-sub');
    sub.setAttribute('aria-live', 'polite');
    speakerEl = add(sub, 'strong', 'w-cinema-speaker');
    lineEl = add(sub, 'span', 'w-cinema-line');
    skipEl = add(overlay, 'button', 'w-cinema-skip');
    skipEl.setAttribute('type', 'button');
    skipEl.textContent = 'SKIP ';
    add(skipEl, 'b', '').textContent = 'ESC';
    progressEl = add(add(overlay, 'div', 'w-cinema-progress'), 'i', '');
    root.appendChild(overlay);
    skipEl.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      skip();
    });
    return overlay;
  }

  function setSubtitle(line, duration = 3) {
    if (!overlay) return;
    const speaker = line?.speaker || '';
    const text = line?.text || '';
    speakerEl.textContent = speaker;
    speakerEl.hidden = !speaker;
    lineEl.textContent = text;
    overlay.classList.toggle('has-line', !!text);
    lastSpeaker = text ? speaker || null : null;
    if (text && hud?.showSubtitle) hud.showSubtitle(speaker, text, Math.max(2.4, duration + 0.6));
  }

  function setTitle(entry) {
    if (!overlay) return;
    chapterEl.textContent = entry?.chapter || sequence?.subtitle || '';
    titleEl.textContent = entry?.title || '';
    titleEl.hidden = !entry?.title;
    overlay.classList.toggle('has-title', !!entry?.title);
    overlay.classList.toggle('is-logo', !!entry?.logo);
  }

  function startShot(entry, shotIndex) {
    index = shotIndex;
    setTitle(entry);
    setSubtitle(entry?.line || null, entry?.duration || 3);
    if (entry?.stage) onStage(entry.stage);
    if (entry?.expression) onExpression(entry.expression);
    if (entry?.cue) onCue(entry.cue);
    if (skipEl) skipEl.hidden = sequence?.skippable === false;
  }

  function beginNext() {
    if (!queue.length) {
      finish(false);
      return;
    }
    sequence = queue.shift();
    lastTick = 0;
    elapsed = 0;
    index = -1;
    totalBefore = totalDuration;
    totalDuration += (sequence.shots || []).reduce((sum, entry) => sum + (Number(entry.duration) || 0), 0);
    build();
    active = true;
    finished = false;
    skipped = false;
    if (overlay) {
      overlay.hidden = false;
      overlay.classList.toggle('reduced', reduce);
      overlay.classList.toggle('is-ident', sequence.kind === 'ident');
    }
    if (typeof document !== 'undefined') document.body.classList.add('w-cinema-active');
    if (audio?.setScore) audio.setScore(sequence.score || 'explore');
    if (sequence.shots?.[0]) startShot(sequence.shots[0], 0);
    update(0);
  }

  function play(input, { onEnd: done = null } = {}) {
    const list = Array.isArray(input) ? input : [input];
    queue = list.filter(Boolean);
    totalDuration = 0;
    endCallback = done;
    if (!queue.length) {
      done?.({ skipped: false });
      return null;
    }
    build();
    beginNext();
    return sequence;
  }

  function finish(wasSkipped) {
    if (finished) return;
    finished = true;
    active = false;
    skipped = !!wasSkipped;
    lastSpeaker = null;
    if (overlay) {
      overlay.hidden = true;
      overlay.classList.remove('has-line', 'has-title', 'is-ident');
    }
    if (typeof document !== 'undefined') document.body.classList.remove('w-cinema-active');
    if (hud?.hideSubtitle) hud.hideSubtitle();
    const done = endCallback;
    endCallback = null;
    const summary = { id: sequence?.id || null, skipped: !!wasSkipped, queue: queue.length };
    if (wasSkipped) onSkip(summary);
    onEnd(summary);
    done?.(summary);
    queue = [];
    sequence = null;
    totalDistanceReset();
  }

  function totalDistanceReset() {
    totalBefore = 0;
    totalDuration = 0;
    elapsed = 0;
    index = -1;
  }

  /** Jump to a shot's local time; the acceptance run uses it to inspect every
   *  frame without waiting out the whole sequence on a software renderer. */
  function seek(seconds) {
    if (!active || !sequence) return false;
    elapsed = Math.max(0, Math.min(totalDuration - totalBefore, Number(seconds) || 0));
    const found = shotAt(sequence, elapsed);
    lastTick = typeof performance !== 'undefined' ? performance.now() : 0;
    index = -1;
    startShot(found.shot, found.index);
    onFrame(found.shot, found.local, found.progress, { reduced: reduce, sequence });
    const absolute = totalBefore + elapsed;
    if (progressEl) progressEl.style.width = `${Math.min(100, totalDuration ? (absolute / totalDuration) * 100 : 0)}%`;
    if (timeEl) timeEl.textContent = `${fmt(absolute)} / ${fmt(totalDuration)}`;
    return true;
  }

  function skip() {
    if (!active) return;
    if (sequence?.skippable === false) return;
    // A skip finishes this sequence and any queued one: the player asked to get
    // back to the game, not to sit through the next title card as well.
    if (audio?.cue) audio.cue('skip', { gain: 0.5 });
    queue = [];
    finish(true);
  }

  function cancel() {
    if (!active && finished) return;
    queue = [];
    endCallback = null;
    finish(true);
  }

  function update(delta, { maxStepSeconds = Infinity } = {}) {
    if (!active || !sequence) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    const wall = lastTick && now ? Math.min(1.25, Math.max(0, (now - lastTick) / 1000)) : 0;
    // The larger of the two: a headless test can pass a step directly, while a
    // slow device gets the wall-clock time the renderer's cap threw away.
    // The short interactive wake asks for multiple actually rendered poses
    // even on slow devices. Other authored movies keep their wall-clock pace.
    const step = Math.min(maxStepSeconds, Math.max(0, Number(delta) || 0, wall));
    lastTick = now;
    elapsed += step;
    const found = shotAt(sequence, elapsed);
    if (found.index !== index) startShot(found.shot, found.index);
    const entry = found.shot;
    if (!entry) {
      beginNext();
      return;
    }
    onFrame(entry, found.local, found.progress, { reduced: reduce, sequence });
    if (entry.gesture) onGesture({ ...entry.gesture, progress: found.progress });
    if (entry.expression) onExpression(entry.expression);
    const absolute = totalBefore + elapsed;
    if (progressEl) progressEl.style.width = `${Math.min(100, totalDuration ? (absolute / totalDuration) * 100 : 0)}%`;
    if (timeEl) timeEl.textContent = `${fmt(absolute)} / ${fmt(totalDuration)}`;
    if (absolute >= totalDuration - 0.0001) {
      if (queue.length) beginNext();
      else finish(false);
    }
  }

  function setReducedMotion(value) {
    reduce = !!value;
    overlay?.classList.toggle('reduced', reduce);
  }

  function destroy() {
    cancel();
    overlay?.remove();
    overlay = null;
    if (typeof document !== 'undefined') document.body.classList.remove('w-cinema-active');
  }

  return {
    play,
    update,
    seek,
    skip,
    cancel,
    destroy,
    setReducedMotion,
    get active() {
      return active;
    },
    get current() {
      return sequence;
    },
    get shotIndex() {
      return index;
    },
    get speaker() {
      return lastSpeaker;
    },
    get progress() {
      return totalDuration ? Math.min(1, (elapsed - totalBefore) / totalDuration) : 0;
    },
    get duration() {
      return totalDuration;
    },
  };
}
