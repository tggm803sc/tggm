import { SAVE_KEY, parseProgress } from './src/progress.js';
import {
  STUDIO_TRACKS,
  STEP_COUNT,
  TEMPO_RANGE,
  TAKE_PASS_SCORE,
  assignmentChecklist,
  clearingTrack,
  createStudioSession,
  evaluateArrangement,
  recordTake,
  releaseTake,
  reviewTake,
  sessionScore,
  setLeadTrack,
  setTempo,
  stepDurationMs,
  toggleStep,
  trackStats,
} from './src/studio-session.js';
import { THE_ROOM, THE_ROOM_BEATS, completeRoomBeat, theRoomScene } from './src/the-room-story.js';
import { createStudioAudio } from './src/studio-audio.js';

const storage = (() => {
  try { return window.localStorage; } catch { return null; }
})();

const loadStatus = (() => {
  try { return parseProgress(storage?.getItem(SAVE_KEY) ?? null).status; } catch { return 'unavailable'; }
})();
let progress = (() => {
  try { return parseProgress(storage?.getItem(SAVE_KEY) ?? null).progress; } catch { return null; }
})();
let scene = theRoomScene(progress);
let session = createStudioSession();
let take = null;
let review = null;
let playTimer = null;
let playStep = 0;
let lastSaveStatus = loadStatus;
let releasedSummary = '';

const audio = createStudioAudio();

const el = (id) => document.getElementById(id);
const objective = el('objective');
const stageLabel = el('stage');
const statusLabel = el('status');
const bpmLabel = el('bpm');
const toast = el('toast');
const beatTitle = el('beatTitle');
const beatCanon = el('beatCanon');
const beatSteps = el('beatSteps');
const beatAction = el('beatAction');
const beatAct = el('beatAct');
const mayaState = el('mayaState');
const danteState = el('danteState');
const cardMaya = el('cardMaya');
const cardDante = el('cardDante');
const grid = el('grid');
const gridHead = el('gridHead');
const checklist = el('checklist');
const tempoOut = el('tempoOut');
const btnPlay = el('btnPlay');
const btnRecord = el('btnRecord');
const btnClear = el('btnClear');
const gate = el('gate');
const gateTitle = el('gateTitle');
const gateBody = el('gateBody');
const reviewPanel = el('reviewPanel');
const reviewScore = el('reviewScore');
const reviewChecks = el('reviewChecks');
const releasePanel = el('releasePanel');
const releaseName = el('releaseName');
const completePanel = el('completePanel');
const releaseSummary = el('releaseSummary');

let toastTimer = null;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

const REFUSAL_COPY = {
  'airport-cargo-required': 'Return the cargo van to TGG HQ before Maya’s story opens',
  'assignment-incomplete': 'Clear the three assignment checks first',
  'take-required': 'Record a take before review',
  'take-below-pass-score': `A take needs ${TAKE_PASS_SCORE}+ to go to review`,
  'review-not-approved': 'The take did not pass the mix review',
  'release-required': 'The review has to be approved before release',
  'out-of-order': 'That beat is not open yet',
  'already-complete': 'That beat is already recorded',
  'the-room-complete': 'The Room is already complete',
  'newer': 'This save belongs to a newer build · read only',
  unavailable: 'Device storage is unavailable · progress was not saved',
  corrupt: 'The save could not be read safely · restore a backup',
  'invalid-story-order': 'The saved story order is unreadable',
  'unknown-beat': 'Unknown story beat',
};

function saveLabel() {
  if (lastSaveStatus === 'newer') return 'READ ONLY';
  if (lastSaveStatus === 'unavailable') return 'SESSION ONLY';
  if (lastSaveStatus === 'corrupt' || lastSaveStatus === 'invalid-story-order') return 'SAVE ERROR';
  if (lastSaveStatus === 'saved' || lastSaveStatus === 'ok') return 'SAVE OK';
  return 'THE ROOM';
}

function buildGrid() {
  gridHead.innerHTML = Array.from({ length: STEP_COUNT }, (_, index) => `<span>${index + 1}</span>`).join('');
  grid.innerHTML = STUDIO_TRACKS.map((track) => `
    <div class="track" data-track="${track.id}" style="--accent:${track.color}">
      <div class="track-head">
        <span class="swatch"></span><b>${track.label}</b>
        <button class="lead" type="button" data-lead="${track.id}" aria-pressed="false">LEAD</button>
      </div>
      <div class="steps">${Array.from({ length: STEP_COUNT }, (_, step) => `<button class="step" type="button" data-step="${step}" aria-pressed="false" aria-label="${track.label} step ${step + 1}"></button>`).join('')}</div>
    </div>`).join('');
}

function renderGrid() {
  for (const track of STUDIO_TRACKS) {
    const row = grid.querySelector(`.track[data-track="${track.id}"]`);
    if (!row) continue;
    const stats = trackStats(session).find((item) => item.id === track.id);
    row.querySelectorAll('.step').forEach((button, index) => {
      const on = Boolean(session.steps[track.id][index]);
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('playing', on && playTimer !== null && index === playStep);
      button.disabled = !scene.unlocked || lastSaveStatus === 'newer';
    });
    const lead = row.querySelector('.lead');
    lead.setAttribute('aria-pressed', String(session.leadTrack === track.id));
    lead.disabled = !scene.unlocked || lastSaveStatus === 'newer';
    lead.title = stats?.active ? `Make ${track.label.toLowerCase()} the lead` : 'Program a step first';
  }
  tempoOut.textContent = session.tempo === null ? 'SET BPM' : `${session.tempo} BPM`;
  bpmLabel.textContent = session.tempo === null ? '— BPM' : `${session.tempo} BPM`;
}

function renderChecklist() {
  const { items } = assignmentChecklist(session);
  checklist.innerHTML = items
    .map((item) => `<li class="${item.done ? 'done' : ''}">${item.label}</li>`)
    .join('');
  const arrangement = evaluateArrangement(session);
  btnRecord.disabled = !arrangement.ready || !scene.unlocked || lastSaveStatus === 'newer';
  btnRecord.title = arrangement.ready
    ? 'Capture this arrangement as a take'
    : 'Build a three-track arrangement with ten hits to record';
  btnClear.disabled = !scene.unlocked || lastSaveStatus === 'newer';
  btnPlay.disabled = !scene.unlocked || lastSaveStatus === 'newer';
}

function renderCast() {
  const done = new Set(scene.completedEvents);
  cardMaya.classList.toggle('done', done.has('maya-met'));
  cardMaya.classList.toggle('active', scene.beat?.character === 'maya');
  cardDante.classList.toggle('done', done.has('dante-met'));
  cardDante.classList.toggle('active', scene.beat?.character === 'dante');
  mayaState.textContent = done.has('maya-met')
    ? 'Conversation recorded · assignments handed in.'
    : scene.unlocked
      ? 'Introduced after the cargo van returned. Her story opens here.'
      : 'Introduced only after the cargo van returns.';
  danteState.textContent = done.has('dante-met')
    ? 'Met in the live room.'
    : scene.beat?.character === 'dante'
      ? 'In the room for the session.'
      : 'Enters in the Building a Name phase, alongside Maya.';
}

function renderBeat() {
  const beat = scene.beat;
  if (!scene.unlocked) {
    beatAct.textContent = 'THE ROOM · LOCKED';
    beatTitle.textContent = 'The Room is locked';
    beatCanon.textContent = scene.status === 'corrupt'
      ? 'The saved story order is unreadable. Restore a backup, or start the airport cargo run again to rebuild the gate.'
      : 'The airport cargo run and the cargo van return have to be recorded before Maya’s story opens.';
    beatAction.textContent = 'STORY GATE CLOSED';
    beatAction.disabled = true;
  } else if (!beat) {
    beatAct.textContent = THE_ROOM.act;
    beatTitle.textContent = 'Released.';
    beatCanon.textContent = 'The Room is complete on this save. Recording, review and release are all recorded in the campaign journal.';
    beatAction.textContent = 'THE ROOM COMPLETE';
    beatAction.disabled = true;
  } else {
    beatAct.textContent = THE_ROOM.act;
    beatTitle.textContent = beat.title;
    beatCanon.textContent = beat.canon;
    beatAction.textContent = beat.action.toUpperCase();
    beatAction.disabled = lastSaveStatus === 'newer';
  }
  const completed = scene.completedEvents.length;
  beatSteps.innerHTML = THE_ROOM_BEATS
    .map((item, index) => {
      const state = index < completed ? 'done' : index === completed ? 'current' : '';
      return `<i class="${state}"></i>`;
    })
    .join('');
}

function render() {
  objective.textContent = scene.objective;
  stageLabel.textContent = `THE ROOM · ${scene.progressLabel}`;
  statusLabel.textContent = saveLabel();
  renderBeat();
  renderCast();
  renderGrid();
  renderChecklist();
  const locked = !scene.unlocked;
  gate.classList.toggle('hidden', !locked);
  if (locked) {
    gateTitle.textContent = scene.status === 'corrupt' ? 'The saved story order is unreadable' : 'The Room is locked';
    gateBody.textContent = scene.status === 'corrupt'
      ? 'The campaign save contains a Maya beat without the airport cargo chain, or an unreadable order. Nothing is granted from this screen; restore a backup or replay the cargo run.'
      : 'Maya’s story opens only after the airport cargo run and the van return are recorded in the campaign save.';
  }
  if (scene.status === 'complete') {
    releaseSummary.textContent = releasedSummary
      || 'The Room is complete on this save. Recording, review and release are each recorded in the campaign journal; the take itself is not stored in the save.';
    completePanel.classList.remove('hidden');
  } else {
    completePanel.classList.add('hidden');
  }
}

function applyResult(result) {
  if (result.changed) {
    progress = result.progress;
    scene = result.scene;
    lastSaveStatus = result.status ?? 'saved';
    render();
    return true;
  }
  lastSaveStatus = result.status ?? lastSaveStatus;
  showToast(REFUSAL_COPY[result.reason] ?? 'That action is not available yet');
  render();
  return false;
}

function complete(beatId, context = {}) {
  const result = completeRoomBeat(storage, beatId, { progress, ...context });
  if (result.changed) showToast(`${THE_ROOM_BEATS.find((beat) => beat.id === beatId)?.title ?? 'Beat'} recorded`);
  return applyResult(result);
}

function changeTempo(delta) {
  const base = session.tempo ?? Math.round((TEMPO_RANGE.min + TEMPO_RANGE.max) / 2);
  const result = setTempo(session, base + delta);
  if (!result.changed && result.reason === 'unchanged') return;
  if (result.changed) {
    session = result.session;
    showToast(`Tempo ${session.tempo} BPM`);
    renderGrid();
    renderChecklist();
  }
}

function stopPlayback() {
  if (playTimer !== null) clearInterval(playTimer);
  playTimer = null;
  btnPlay.textContent = 'PLAY';
  btnPlay.setAttribute('aria-pressed', 'false');
}

function startPlayback() {
  if (playTimer !== null) return;
  audio.ensure();
  btnPlay.textContent = 'STOP';
  btnPlay.setAttribute('aria-pressed', 'true');
  playStep = 0;
  const tick = () => {
    const stats = trackStats(session);
    for (const track of STUDIO_TRACKS) {
      const on = session.steps[track.id][playStep];
      if (on) audio.play(track.id);
    }
    const current = playStep;
    playStep = (playStep + 1) % STEP_COUNT;
    grid.querySelectorAll(`.step.playing`).forEach((button) => button.classList.remove('playing'));
    grid.querySelectorAll('.step').forEach((button) => {
      if (Number(button.dataset.step) === current && button.classList.contains('on')) {
        button.classList.add('playing');
      }
    });
    if (stats.every((stat) => !stat.active)) stopPlayback();
  };
  tick();
  playTimer = setInterval(tick, Math.max(60, stepDurationMs(session.tempo ?? 92)));
}

function captureTake() {
  const result = recordTake(session, {
    label: `The Room — ${session.tempo ?? 92} BPM take`,
    now: new Date().toISOString(),
  });
  if (!result.ok) {
    const arrangement = evaluateArrangement(session);
    const why = arrangement.notes.includes('need-three-tracks')
      ? 'Program at least three tracks'
      : arrangement.notes.includes('thin-track')
        ? 'Give every used track two hits'
        : 'Program at least ten hits';
    showToast(`${why} before recording`);
    return null;
  }
  take = result.take;
  review = reviewTake(take);
  showToast(`Take captured · ${take.score}/100`);
  renderChecklist();
  return take;
}

function openReview() {
  if (!take) {
    showToast('Record a take before review');
    return;
  }
  review = reviewTake(take);
  reviewScore.textContent = String(review.score);
  reviewChecks.innerHTML = review.checks
    .map((check) => `<li class="${check.ok ? 'ok' : ''}">${check.label}</li>`)
    .join('');
  el('btnApprove').disabled = !review.approved;
  reviewPanel.classList.remove('hidden');
}

function openRelease() {
  if (!review?.approved) {
    review = take ? reviewTake(take) : null;
  }
  if (!review?.approved) {
    showToast('An approved take is required before release');
    return;
  }
  releasePanel.classList.remove('hidden');
  releaseName.focus();
}

function doRelease() {
  const result = releaseTake(take, { title: releaseName.value, now: new Date().toISOString() });
  if (!result.ok) {
    showToast('An approved take is required before release');
    return;
  }
  const done = scene.beat?.id === 'release'
    ? completeRoomBeat(storage, 'release', { progress, release: result })
    : { changed: false, reason: 'already-complete', status: lastSaveStatus, scene };
  if (done.changed) {
    progress = done.progress;
    scene = done.scene;
    lastSaveStatus = done.status ?? 'saved';
  }
  releasePanel.classList.add('hidden');
  const release = result.release;
  releasedSummary = `“${release.title}” · ${release.tempo} BPM · score ${release.score}/100. Recording, review and release are each recorded in the campaign journal.`;
  releaseSummary.textContent = releasedSummary;
  completePanel.classList.remove('hidden');
  render();
}

beatAction.addEventListener('click', () => {
  const beat = scene.beat;
  if (!beat) return;
  if (beat.kind === 'conversation') {
    complete(beat.id);
  } else if (beat.kind === 'assignment') {
    complete('assignments', { assignment: assignmentChecklist(session) });
  } else if (beat.kind === 'production') {
    if (captureTake()) complete('record', { take });
  } else if (beat.kind === 'review') {
    openReview();
  } else if (beat.kind === 'release') {
    openRelease();
  }
});

grid.addEventListener('click', (event) => {
  const lead = event.target.closest('[data-lead]');
  if (lead) {
    const result = setLeadTrack(session, lead.dataset.lead);
    if (result.changed) {
      session = result.session;
      showToast(`${lead.dataset.lead.toUpperCase()} is the lead`);
      renderGrid();
      renderChecklist();
    }
    return;
  }
  const step = event.target.closest('.step');
  if (!step) return;
  const track = step.closest('[data-track]')?.dataset.track;
  const result = toggleStep(session, track, Number(step.dataset.step));
  if (result.changed) {
    session = result.session;
    renderGrid();
    renderChecklist();
  }
});

el('tempoDown').addEventListener('click', () => changeTempo(-4));
el('tempoUp').addEventListener('click', () => changeTempo(4));
btnPlay.addEventListener('click', () => (playTimer === null ? startPlayback() : stopPlayback()));
btnRecord.addEventListener('click', () => {
  if (captureTake() && scene.beat?.id === 'record') complete('record', { take });
  else if (take && (scene.stage === 'review' || scene.stage === 'release')) openReview();
});
btnClear.addEventListener('click', () => {
  stopPlayback();
  for (const track of STUDIO_TRACKS) {
    const result = clearingTrack(session, track.id);
    if (result.changed) session = result.session;
  }
  session = { ...session, leadTrack: null };
  showToast('Arrangement cleared');
  renderGrid();
  renderChecklist();
});
el('btnApprove').addEventListener('click', () => {
  reviewPanel.classList.add('hidden');
  if (scene.beat?.id === 'review') {
    if (!complete('review', { take, review })) return;
  }
  openRelease();
});
el('btnTakeAgain').addEventListener('click', () => reviewPanel.classList.add('hidden'));
el('btnRelease').addEventListener('click', doRelease);
el('btnReleaseBack').addEventListener('click', () => releasePanel.classList.add('hidden'));

if (loadStatus === 'newer') {
  showToast('This save belongs to a newer build · The Room is read only');
} else if (loadStatus === 'corrupt') {
  showToast('The campaign save could not be read safely');
}

buildGrid();
render();
if (scene.unlocked) {
  completePanel.classList.add('hidden');
}
