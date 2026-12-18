import { h } from '../../ui/dom.js';
import { judgeVideoCue, scoreSurrealVideo, VIDEO_OUTFIT_SCORE, VIDEO_STAGES, videoCueAt } from '../surreal-video.js';

const actions = Object.freeze([
  { id: 'left', name: 'Left', cue: '←', key: 'ArrowLeft' },
  { id: 'beat', name: 'Beat', cue: '●', key: 'Space' },
  { id: 'right', name: 'Right', cue: '→', key: 'ArrowRight' },
]);
const byId = (id) => actions.find((action) => action.id === id);
const button = (label, onClick, attrs = {}) => h('button', { type: 'button', text: label, onclick: onClick, ...attrs });
const makeArt = () => h('div', { class: 'mv-cut__art', 'aria-hidden': 'true' },
  h('div', { class: 'mv-cut__glow' }),
  h('div', { class: 'mv-cut__shape mv-cut__shape-a' }),
  h('div', { class: 'mv-cut__shape mv-cut__shape-b' }),
  h('div', { class: 'mv-cut__shape mv-cut__shape-c' }),
  h('div', { class: 'mv-cut__shape mv-cut__shape-d' }),
);

/** Player-controlled dream sequence, no second renderer or audio context.
 * Returns only a finished, explicitly kept result; leaving drops all cues. */
export function mountSurrealVideo({
  root, track, mobileLow = false, reducedMotion = false, ultraRealistic = false, signal,
} = {}) {
  if (!root || !track || signal?.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const previous = document.activeElement;
    const stageHost = h('div', { class: 'mv-cut__content' });
    const close = button('Return to Studio 808', () => finish(null), { class: 'mv-cut__exit' });
    const overlay = h('dialog', {
      class: 'mv-cut', 'aria-label': 'Studio 808 surreal music video', 'data-surreal-video': '',
    }, h('header', { class: 'mv-cut__head' },
      h('div', null, h('small', { text: 'STUDIO 808 / HEADPHONE CUT' }),
        h('h2', { text: track.title || 'Your studio master' })),
      close,
    ), stageHost);

    const canMove = Boolean(ultraRealistic && !reducedMotion && !mobileLow)
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    overlay.dataset.motion = canMove ? 'cinematic' : 'still';
    overlay.dataset.render = mobileLow ? 'mobile-low' : 'standard';
    const motion = h('input', { type: 'checkbox', checked: !canMove, disabled: !canMove });
    motion.addEventListener('change', () => { overlay.dataset.motion = motion.checked ? 'still' : 'cinematic'; });

    let raf = 0, finished = false, press = null, hiddenAt = null, paused = 0;
    function finish(value) {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', keydown, true);
      document.removeEventListener('visibilitychange', visibilityChanged);
      signal?.removeEventListener('abort', abort);
      if (overlay.open) overlay.close();
      overlay.remove();
      if (previous?.isConnected) previous.focus?.({ preventScroll: true });
      resolve(value);
    }

    function abort() { finish(null); }
    function keydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish(null);
        return;
      }
      const action = actions.find(({ key }) => event.code === key);
      if (press && action) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) press(action.id);
      } else if (!['Tab', 'Enter', 'Space'].includes(event.code)) {
        // Key handling normally belongs to the live world, under this dialog.
        event.stopImmediatePropagation();
      }
    }

    function visibilityChanged() {
      if (!press) return;
      const now = performance.now();
      if (document.hidden && hiddenAt === null) hiddenAt = now;
      if (!document.hidden && hiddenAt !== null) {
        paused += now - hiddenAt;
        hiddenAt = null;
      }
    }

    function showScenePicker() {
      overlay.dataset.phase = 'select';
      stageHost.replaceChildren(
        h('p', { class: 'mv-cut__intro', text: 'Your master is safe. Pick an optional video set, follow the cues, and keep a cut to add track hype. No audio needed.' }),
        h('div', { class: 'mv-cut__choices' }, VIDEO_STAGES.map((stage) =>
          h('button', { class: 'mv-cut__choice', type: 'button', 'data-video-stage': stage.id, onclick: () => play(stage) },
            makeArt(),
            h('span', { class: 'mv-cut__card-copy' }, h('small', { text: stage.kicker }),
              h('strong', { text: stage.label }), h('span', { text: stage.description }),
              h('small', { text: `${VIDEO_OUTFIT_SCORE}% · ${stage.rewardLabel}` }))))),
        canMove ? h('label', { class: 'mv-cut__motion' }, motion, ' Limit visual motion') :
          h('p', { class: 'mv-cut__motion', text: 'Still scenery · captions and buttons stay playable.' }),
      );
      stageHost.querySelector('.mv-cut__choice')?.focus();
    }

    function play(stage) {
      overlay.dataset.phase = 'playing';
      overlay.dataset.stage = stage.id;
      let index = 0;
      let painted = -Infinity;
      const hits = [];
      const startAt = performance.now();
      const elapsed = (now) => (hiddenAt ?? now) - startAt - paused;
      const cue = h('p', { class: 'mv-cut__cue', 'data-next-cue': '', 'aria-live': 'polite' });
      const label = h('p', { class: 'mv-cut__cue-note', 'aria-live': 'polite' });
      const progress = h('progress', { max: stage.cueMs, 'aria-label': 'Cue timing' });
      const counter = h('p', { class: 'mv-cut__count' });
      function advance() {
        if (index >= stage.cues.length) {
          showResult(stage, hits);
          return;
        }
        const action = stage.cues[index];
        cue.dataset.nextCue = action;
        cue.dataset.targetMs = String(videoCueAt(stage, index));
        cue.dataset.targetAt = String(startAt + paused + videoCueAt(stage, index));
        cue.textContent = `${byId(action).cue}  ${byId(action).name}`;
        counter.textContent = `Cue ${index + 1} of ${stage.cues.length}`;
      }

      const field = h('section', { class: 'mv-cut__scene', 'data-video-stage': stage.id },
        makeArt(), h('div', { class: 'mv-cut__cue-card' },
          h('small', { text: stage.kicker }), h('h3', { text: stage.label }),
          counter, cue, progress, label),
      );
      field.dataset.startedAt = String(startAt);

      function tap(action) {
        const time = elapsed(performance.now());
        if (document.hidden || index >= stage.cues.length) return;
        const result = judgeVideoCue(stage, index, action, time);
        if (result === null) {
          if (Math.abs(time - videoCueAt(stage, index)) < stage.windowMs) {
            label.textContent = `Find the ${byId(stage.cues[index]).name.toLowerCase()} cue.`;
          }
          return;
        }
        hits.push(result);
        label.textContent = result === 2 ? 'Locked on.' : 'Good timing.';
        index += 1;
        advance();
      }

      press = tap;
      stageHost.replaceChildren(field,
        h('div', { class: 'mv-cut__pads', role: 'group', 'aria-label': 'Music-video action pads' },
          actions.map((action) => h('button', {
            type: 'button', 'data-video-action': action.id, 'aria-label': action.name, onclick: () => tap(action.id),
          }, h('strong', { text: action.cue }), h('span', { text: action.name })))),
        h('p', { class: 'mv-cut__help', text: 'Tap the matching pad (or use ← / Space / →) as the meter fills. You can leave anytime.' }),
      );
      close.focus();
      advance();
      function tick(now) {
        if (finished || !press) return;
        const time = elapsed(now);
        const target = videoCueAt(stage, index);
        while (index < stage.cues.length && time > videoCueAt(stage, index) + stage.windowMs) {
          hits.push(0);
          label.textContent = 'Cue passed.';
          index += 1;
          advance();
        }
        if (!press) return;
        if (!document.hidden && now - painted >= (mobileLow ? 42 : 17)) {
          painted = now;
          const current = index < stage.cues.length ? videoCueAt(stage, index) : target;
          progress.value = Math.max(0, Math.min(stage.cueMs, stage.cueMs + time - current));
          field.dataset.inWindow = Math.abs(time - current) <= stage.windowMs ? 'true' : 'false';
          cue.dataset.targetAt = String(startAt + paused + current);
        }
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }

    function showResult(stage, hits) {
      press = null;
      cancelAnimationFrame(raf);
      overlay.dataset.phase = 'review';
      const result = { stageId: stage.id, hits: [...hits] };
      const scored = scoreSurrealVideo(result);
      const keep = button('Keep this music video', () => finish(result),
        { class: 'mv-cut__primary', 'data-video-keep': '', disabled: !scored?.hype });
      const retry = button('Choose a set again', () => {
        paused = 0;
        hiddenAt = null;
        showScenePicker();
      });
      stageHost.replaceChildren(h('section', { class: 'mv-cut__result', 'aria-label': 'Video cut review' },
        h('small', { text: stage.kicker }), h('h3', { text: stage.label }),
        h('strong', { class: 'mv-cut__score', text: `${scored?.score || 0}%` }),
        h('p', { 'aria-live': 'polite', text: scored?.hype
          ? `Keep the cut to add ${scored.hype} track hype.`
          : 'No hype from this take. Try the set again or return to Studio 808.' }),
        h('p', { text: scored?.dropId ? `${stage.rewardLabel} unlocks at the TGG Boutique.`
          : `Hit ${VIDEO_OUTFIT_SCORE}% to unlock this set’s exclusive look.` }),
        h('div', { class: 'mv-cut__review-actions' }, keep, retry),
      ));
      (scored?.hype ? keep : retry).focus();
    }

    overlay.addEventListener('cancel', (event) => { event.preventDefault(); finish(null); });
    overlay.addEventListener('close', () => finish(null));
    window.addEventListener('keydown', keydown, true);
    document.addEventListener('visibilitychange', visibilityChanged);
    signal?.addEventListener('abort', abort, { once: true });
    root.append(overlay);
    overlay.showModal();
    showScenePicker();
  });
}
