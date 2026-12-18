/**
 * Studio 808 — the take lane.
 *
 * One overlay, no new persistence: choose the beat, hold the twelve-marker
 * pass with Space or the tap button, pick the mix, and review the result.
 * Only keeping the take sends a score to the existing booked-rate settlement.
 *
 * The lane judges on timestamps, not frames, so a slow device or a throttled
 * tab costs the player the picture, never the hit.
 */
import { h } from '../../ui/dom.js';
import { qualifiesForVideo } from '../surreal-video.js';
import { RECORDING_BEATS, RECORDING_MIXES, TAKE_HITS, judgeHit, scoreTake } from '../studio-recording.js';

const LEAD_IN_MS = 1500;
const TAIL_MS = 900;

export function mountStudioTake({ root, audio = null, rollout = null } = {}) {
  return new Promise((resolve) => {
    const overlay = h('div', { class: 'w-overlay w-take', role: 'dialog', 'aria-label': rollout?.label || 'Studio 808 recording session' });
    const kicker = h('span', { class: 'w-kicker', text: rollout ? rollout.title + ' · ' + rollout.room : 'STUDIO 808 · CONTROL ROOM · ROOM ONE' });
    const heading = h('h2', { class: 'w-take-heading', text: 'Cut the room' });
    const closeBtn = h('button', {
      class: 'w-icon-btn',
      type: 'button',
      'aria-label': 'Leave the console',
      text: '✕',
      onclick: () => finish(null),
    });
    const stageHost = h('div', { class: 'w-take-stage' });
    overlay.append(
      h(
        'div',
        { class: 'w-take-modal' },
        h('div', { class: 'w-take-head' }, h('div', {}, kicker, heading), closeBtn),
        stageHost,
      ),
    );

    const state = { beatId: RECORDING_BEATS[1].id, mixId: RECORDING_MIXES[2].id, hits: [], startedAt: 0, raf: 0, done: false };

    function clearStage() {
      stageHost.innerHTML = '';
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = 0;
    }

    function setStage(node) {
      clearStage();
      stageHost.appendChild(node);
    }

    function releaseLaneInput() {
      if (!state.keyHandler) return;
      window.removeEventListener('keydown', state.keyHandler, true);
      state.keyHandler = null;
    }

    // ------------------------------------------------------------- stage 1 --
    function beatStage() {
      heading.textContent = 'Pick the beat';
      const cards = h('div', { class: 'w-take-cards' });
      RECORDING_BEATS.forEach((beat) => {
        const card = h(
          'button',
          {
            type: 'button',
            class: `w-take-card ${state.beatId === beat.id ? 'on' : ''}`,
            onclick: () => {
              state.beatId = beat.id;
              [...cards.children].forEach((node) => node.classList.toggle('on', node === card));
              startBtn.disabled = false;
            },
          },
          h('strong', { text: beat.label }),
          h('span', { text: beat.line }),
          h('em', { text: `${beat.windowMs}ms window` }),
        );
        cards.appendChild(card);
      });

      const startBtn = h('button', {
        type: 'button',
        class: 'w-btn primary',
        text: 'Start the take ▸',
        onclick: () => takeStage(),
      });
      const hint = h('p', {
        class: 'w-take-hint',
        text: 'Twelve markers, one pass. Hit Space or the pad when the playhead crosses the line.',
      });
      setStage(h('div', { class: 'w-take-step' }, hint, cards, h('div', { class: 'w-take-actions' }, startBtn)));
    }

    // ------------------------------------------------------------- stage 2 --
    function takeStage() {
      heading.textContent = 'Hold the pass';
      const beat = RECORDING_BEATS.find((entry) => entry.id === state.beatId) || RECORDING_BEATS[1];
      state.beat = beat;
      const stepMs = 30000 / beat.bpm;
      const startAt = performance.now() + LEAD_IN_MS;
      const endAt = startAt + stepMs * TAKE_HITS + TAIL_MS;
      state.hits = [];

      const lane = h('div', { class: 'w-take-lane' });
      // The lane's clock is the player's clock: expose the grid so a QA pass (or
      // a screen reader replay) can line up with it.
      lane.dataset.startAt = String(startAt);
      lane.dataset.stepMs = String(stepMs);
      lane.dataset.windowMs = String(beat.windowMs);
      const markers = [];
      for (let index = 0; index < TAKE_HITS; index += 1) {
        const marker = h('span', { class: 'w-take-marker', 'aria-hidden': 'true' });
        marker.style.left = `${(index / TAKE_HITS) * 100}%`;
        lane.appendChild(marker);
        markers.push(marker);
      }
      const playhead = h('span', { class: 'w-take-playhead', 'aria-hidden': 'true' });
      lane.appendChild(playhead);

      const feedback = h('span', { class: 'w-take-feedback', 'aria-live': 'polite', text: 'Wait for the first marker…' });
      const counter = h('span', { class: 'w-take-counter', text: `0 / ${TAKE_HITS}` });
      const progressFill = h('span', { class: 'w-take-progress-fill' });
      const progress = h('div', { class: 'w-take-progress' }, progressFill);
      const tapBtn = h('button', {
        type: 'button',
        class: 'w-take-tap',
        'aria-label': 'Hit the marker',
        onclick: () => press(),
      }, h('strong', { text: 'HIT' }), h('span', { text: 'Space / tap' }));

      function resolved() {
        return state.hits.filter((hit) => hit !== undefined).length;
      }

      function markLane(index, judged) {
        markers[index]?.classList.add(judged.grade);
      }

      function press() {
        if (state.done) return;
        const now = performance.now();
        if (now < startAt - 320) {
          feedback.textContent = 'Too early — let the bar start.';
          return;
        }
        let nearest = -1;
        let nearestDelta = Infinity;
        for (let index = 0; index < TAKE_HITS; index += 1) {
          if (state.hits[index] !== undefined) continue;
          const delta = now - (startAt + index * stepMs);
          if (Math.abs(delta) < Math.abs(nearestDelta)) {
            nearest = index;
            nearestDelta = delta;
          }
        }
        if (nearest < 0) return;
        if (Math.abs(nearestDelta) > beat.windowMs * 1.8) {
          // Nothing is close enough to count: the press is noise, not a hit.
          feedback.textContent = 'Off the grid.';
          return;
        }
        const judged = judgeHit(nearestDelta, beat.windowMs);
        state.hits[nearest] = { delta: nearestDelta };
        markLane(nearest, judged);
        feedback.textContent = `${judged.label} · ${Math.round(nearestDelta)}ms`;
        if (judged.grade === 'perfect' && audio) audio.step('kick', nearest % 8);
        counter.textContent = `${resolved()} / ${TAKE_HITS}`;
        if (resolved() >= TAKE_HITS) feedback.textContent = 'All twelve. Let the tail run.';
      }

      function tick() {
        if (state.done) return;
        const now = performance.now();
        const elapsed = now - startAt;
        const ratio = Math.max(0, Math.min(1, elapsed / (endAt - startAt)));
        playhead.style.left = `${Math.max(0, Math.min(1, elapsed / (stepMs * TAKE_HITS))) * 100}%`;
        progressFill.style.width = `${ratio * 100}%`;
        // A marker that has gone past its window is a miss; the lane resolves
        // itself even if the player never touches the pad.
        for (let index = 0; index < TAKE_HITS; index += 1) {
          if (state.hits[index] !== undefined) continue;
          if (now > startAt + index * stepMs + beat.windowMs * 1.8) {
            state.hits[index] = null;
            markers[index]?.classList.add('miss');
            counter.textContent = `${resolved()} / ${TAKE_HITS}`;
          }
        }
        if (now >= endAt) {
          finishPass();
          return;
        }
        state.raf = requestAnimationFrame(tick);
      }

      setStage(
        h(
          'div',
          { class: 'w-take-step' },
          h('div', { class: 'w-take-meta' }, h('span', { text: beat.label }), counter),
          lane,
          progress,
          feedback,
          tapBtn,
          h('p', { class: 'w-take-hint', text: 'Space or tap when the line crosses a marker. Late counts for less; missing counts against you.' }),
        ),
      );

      function finishPass() {
        releaseLaneInput();
        mixStage();
      }

      state.raf = requestAnimationFrame(tick);

      // Keyboard capture: Space is the hit, and it must not reach the vehicle
      // brake or the interact key behind the overlay.
      state.keyHandler = (event) => {
        if (event.code !== 'Space' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        press();
      };
      window.addEventListener('keydown', state.keyHandler, true);
    }

    // ------------------------------------------------------------- stage 3 --
    function mixStage() {
      heading.textContent = 'Finish the record';
      const cards = h('div', { class: 'w-take-cards' });
      RECORDING_MIXES.forEach((mix) => {
        const card = h(
          'button',
          {
            type: 'button',
            class: `w-take-card ${state.mixId === mix.id ? 'on' : ''}`,
            onclick: () => {
              state.mixId = mix.id;
              [...cards.children].forEach((node) => node.classList.toggle('on', node === card));
            },
          },
          h('strong', { text: mix.label }),
          h('span', { text: mix.line }),
          h('em', { text: `${mix.pay > 1 ? 'pays more' : mix.pay < 1 ? 'pays less' : 'pays as booked'} · consistency ${mix.consistency >= 0 ? '+' : ''}${Math.round(mix.consistency * 100)}%` }),
        );
        cards.appendChild(card);
      });
      const finishBtn = h('button', {
        type: 'button',
        class: 'w-btn primary',
        text: 'Print the mix ▸',
        onclick: () => resultStage(),
      });
      setStage(
        h(
          'div',
          { class: 'w-take-step' },
          h('p', { class: 'w-take-hint', text: 'The mix moves weight against consistency. You can review the score before keeping the take.' }),
          cards,
          h('div', { class: 'w-take-actions' }, finishBtn),
        ),
      );
    }

    // ------------------------------------------------------------- result ---
    function resultStage() {
      heading.textContent = 'Review the take';
      const score = scoreTake({ beatId: state.beat.id, mixId: state.mixId, hits: state.hits });
      const stats = h(
        'div',
        { class: 'w-take-stats' },
        h('span', {}, h('strong', { text: `${score.percent}%` }), h('em', { text: 'accuracy' })),
        h('span', {}, h('strong', { text: String(score.perfect) }), h('em', { text: 'locked' })),
        h('span', {}, h('strong', { text: String(score.grade) }), h('em', { text: score.gradeLabel })),
        h('span', {}, h('strong', { text: String(score.bestStreak) }), h('em', { text: 'best run' })),
      );
      const notes = h('ul', { class: 'w-take-notes' }, score.lines.map((line) => h('li', { text: line })));
      const finishBtn = h('button', {
        type: 'button',
        class: 'w-btn primary',
        text: rollout?.keepLabel || 'Keep this take',
        disabled: Boolean(rollout && score.percent < rollout.minimum),
        onclick: () => finish(score),
      });
      const headphonesBtn = !rollout && qualifiesForVideo(score)
        ? h('button', {
          type: 'button',
          class: 'w-btn',
          text: 'Put on headphones · keep take',
          'data-studio-video-offer': '',
          title: 'Keep this master and enter the optional music-video dream',
          onclick: () => finish({ ...score, dreamVideo: true }),
        })
        : null;
      const discardBtn = h('button', {
        type: 'button',
        class: 'w-btn ghost',
        text: 'Discard this take',
        onclick: () => finish(null),
      });
      setStage(
        h(
          'div',
          { class: 'w-take-step' },
          h('div', { class: `w-take-grade grade-${score.grade}` }, h('strong', { text: score.grade }), h('span', { text: score.gradeLabel })),
          stats,
          notes,
          h('p', { class: 'w-take-hint', text: rollout ? (score.percent < rollout.minimum ? 'Hit at least ' + rollout.minimum + '% to keep it. Discard and try again.' : 'Keep this in-game performance. Nothing is recorded from your microphone or uploaded.') : 'Keep this score as an in-game take, or discard it and keep your booking. Nothing is uploaded or released here.' }),
          headphonesBtn ? h('p', { class: 'w-take-hint',
            text: 'Maya: “That’s a hit. Put your headphones on to imagine the video, or just keep the take.”' }) : null,
          h('div', { class: 'w-take-actions' }, finishBtn, headphonesBtn, discardBtn),
        ),
      );
      if (audio) (score.grade === 'S' || score.grade === 'A' ? audio.success : audio.fail)?.();
    }

    function finish(score) {
      if (state.done) return;
      state.done = true;
      clearStage();
      releaseLaneInput();
      overlay.remove();
      resolve(score);
    }

    root.appendChild(overlay);
    beatStage();
  });
}
