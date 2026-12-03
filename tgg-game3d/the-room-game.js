import { SAVE_KEY, parseProgress, studioRelease, studioSession } from './src/progress.js';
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
  setLeadTrack,
  setTempo,
  stepDurationMs,
  toggleStep,
  trackStats,
} from './src/studio-session.js';
import {
  THE_ROOM,
  THE_ROOM_BEATS,
  completeRoomBeat,
  theRoomScene,
} from './src/the-room-story.js';
import { saveMayaStudioSession } from './src/maya-story-progress.js';
import { careerHud, careerLabelFor, readSelectedCareer } from './src/career-save.js';
import { createStudioAudio } from './src/studio-audio.js';
import { studioInterior } from './src/studio-interior.js';

const storage = (() => {
  try { return window.localStorage; } catch { return null; }
})();

const loaded = (() => {
  try { return parseProgress(storage?.getItem(SAVE_KEY) ?? null); } catch { return { status: 'unavailable', progress: null }; }
})();
let progress = loaded.progress;
let lastSaveStatus = loaded.status;
let scene = theRoomScene(progress);
let session = studioSession(progress) ?? createStudioSession();
let take = null;
let review = null;
let playTimer = null;
let playbackTick = null;
let playStep = 0;
let releasedSummary = takeSummary(studioRelease(progress));

const audio = createStudioAudio();

const el = (id) => document.getElementById(id);
const objective = el('objective');
const stageLabel = el('stage');
const statusLabel = el('status');
const bpmLabel = el('bpm');
const careerStatus = el('careerStatus');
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
const interiorEl = el('interior');
const interiorCaption = el('interiorCaption');
const figMaya = el('figMaya');
const figDante = el('figDante');

let toastTimer = null;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function takeSummary(release) {
  if (!release) return '';
  return `“${release.title}” · ${release.tempo} BPM · score ${release.score}/100 · released ${release.releasedAt?.slice(0, 10) ?? 'on this save'}. The released take is stored in the campaign save.`;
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

function persistSession() {
  if (!scene.unlocked || lastSaveStatus === 'newer') return false;
  const snapshot = { ...session, updatedAt: new Date().toISOString() };
  const result = saveMayaStudioSession(storage, snapshot);
  if (result.changed) {
    progress = result.progress;
    session = studioSession(progress) ?? snapshot;
    lastSaveStatus = result.status;
    statusLabel.textContent = saveLabel();
    return true;
  }
  if (['newer', 'unavailable', 'corrupt', 'locked'].includes(result.status)) {
    lastSaveStatus = result.status;
    render();
    showToast(result.status === 'unavailable'
      ? 'Session is only in memory · storage is unavailable'
      : result.status === 'newer'
        ? 'This save belongs to a newer build · read only'
        : 'Arrangement was not saved · campaign save needs recovery');
  }
  return false;
}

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
  const stats = new Map(trackStats(session).map((item) => [item.id, item]));
  const locked = !scene.unlocked || lastSaveStatus === 'newer';
  for (const track of STUDIO_TRACKS) {
    const row = grid.querySelector(`.track[data-track="${track.id}"]`);
    if (!row) continue;
    row.querySelectorAll('.step').forEach((button, index) => {
      const on = Boolean(session.steps[track.id][index]);
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
      button.classList.toggle('playing', on && playTimer !== null && index === playStep);
      button.disabled = locked;
    });
    const lead = row.querySelector('.lead');
    lead.setAttribute('aria-pressed', String(session.leadTrack === track.id));
    lead.disabled = locked;
    lead.title = stats.get(track.id)?.active ? `Make ${track.label.toLowerCase()} the lead` : 'Program a step first';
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

function renderInterior() {
  const room = studioInterior({
    unlocked: scene.unlocked && lastSaveStatus !== 'newer',
    stage: scene.stage,
    hasTake: Boolean(take) || Boolean(studioRelease(progress)),
  });
  interiorEl.dataset.lighting = room.lighting;
  interiorCaption.textContent = room.caption;
  figMaya.hidden = !room.cast.find((item) => item.id === 'maya')?.present;
  figDante.hidden = !room.cast.find((item) => item.id === 'dante')?.present;
}

function render() {
  objective.textContent = scene.objective;
  stageLabel.textContent = `THE ROOM · ${scene.progressLabel}`;
  statusLabel.textContent = saveLabel();
  if (careerStatus) careerStatus.textContent = careerHud(storage).text;
  renderBeat();
  renderCast();
  renderGrid();
  renderChecklist();
  renderInterior();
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
      || 'The Room is complete on this save, but this save has no stored take — the release is still recorded in the campaign journal.';
    completePanel.classList.remove('hidden');
  } else {
    completePanel.classList.add('hidden');
  }
}

// Only statuses a save operation can report may move the HUD badge; a refused
// beat returns the scene status, which must not overwrite READ ONLY / SESSION ONLY.
const SAVE_STATUSES = new Set(['saved', 'ok', 'newer', 'unavailable', 'corrupt', 'invalid-story-order', 'locked']);

function applyResult(result) {
  if (result.changed) {
    progress = result.progress;
    scene = result.scene;
    lastSaveStatus = result.status ?? 'saved';
    render();
    return true;
  }
  if (SAVE_STATUSES.has(result.status)) lastSaveStatus = result.status;
  showToast(REFUSAL_COPY[result.reason] ?? 'That action is not available yet');
  render();
  return false;
}

// Beats that capture something already announce themselves; the rest get a
// plain confirmation instead of reading "Record the take recorded".
const BEAT_DONE_COPY = { record: null, review: 'Review approved', release: 'Record released' };

// A career reward is the more useful confirmation, so it replaces the plain
// "Beat recorded" line while the progress bar redraws underneath.
function rewardCopy(reward) {
  const label = careerLabelFor(reward.careerId);
  return reward.leveledUp
    ? `${label} level ${reward.levelAfter} · +${reward.xpAwarded} XP`
    : `+${reward.xpAwarded} XP · +${reward.reputationAwarded} REP · ${label}`;
}

function complete(beatId, context = {}) {
  const result = completeRoomBeat(storage, beatId, {
    progress,
    careerId: readSelectedCareer(storage),
    ...context,
  });
  if (result.changed) {
    const copy = beatId in BEAT_DONE_COPY
      ? BEAT_DONE_COPY[beatId]
      : `${THE_ROOM_BEATS.find((beat) => beat.id === beatId)?.title ?? 'Beat'} recorded`;
    if (result.reward) showToast(rewardCopy(result.reward));
    else if (copy) showToast(copy);
  }
  return applyResult(result);
}

function changeTempo(delta) {
  const base = session.tempo ?? Math.round((TEMPO_RANGE.min + TEMPO_RANGE.max) / 2);
  const result = setTempo(session, base + delta);
  if (!result.changed) return;
  session = result.session;
  // Keep a running preview locked to the newly selected tempo.
  if (playTimer !== null && playbackTick) {
    clearInterval(playTimer);
    playTimer = setInterval(playbackTick, Math.max(60, stepDurationMs(session.tempo)));
  }
  showToast(`Tempo ${session.tempo} BPM`);
  renderGrid();
  renderChecklist();
  persistSession();
}

function stopPlayback() {
  if (playTimer !== null) clearInterval(playTimer);
  playTimer = null;
  playbackTick = null;
  btnPlay.textContent = 'PLAY';
  btnPlay.setAttribute('aria-pressed', 'false');
  for (const button of grid.querySelectorAll('.step.playing')) button.classList.remove('playing');
}

function silence() {
  return !STUDIO_TRACKS.some((track) => session.steps[track.id].some(Boolean));
}

function startPlayback() {
  if (playTimer !== null) return;
  if (silence()) {
    showToast('Program a step before playing');
    return;
  }
  audio.ensure();
  btnPlay.textContent = 'STOP';
  btnPlay.setAttribute('aria-pressed', 'true');
  playStep = 0;
  const tick = () => {
    if (silence()) {
      stopPlayback();
      return;
    }
    for (const track of STUDIO_TRACKS) {
      if (session.steps[track.id][playStep]) audio.play(track.id);
    }
    const current = playStep;
    playStep = (playStep + 1) % STEP_COUNT;
    for (const button of grid.querySelectorAll('.step.playing')) button.classList.remove('playing');
    for (const button of grid.querySelectorAll('.step')) {
      if (Number(button.dataset.step) === current && button.classList.contains('on')) {
        button.classList.add('playing');
      }
    }
  };
  playbackTick = tick;
  tick();
  playTimer = setInterval(playbackTick, Math.max(60, stepDurationMs(session.tempo ?? 92)));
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
  review = take ? reviewTake(take) : null;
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
  releasePanel.classList.add('hidden');
  complete('release', { release: result });
  releasedSummary = takeSummary(result.release);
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
      persistSession();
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
    persistSession();
  }
});

el('tempoDown').addEventListener('click', () => changeTempo(-4));
el('tempoUp').addEventListener('click', () => changeTempo(4));
btnPlay.addEventListener('click', () => (playTimer === null ? startPlayback() : stopPlayback()));
btnRecord.addEventListener('click', () => {
  if (!captureTake()) return;
  if (scene.beat?.id === 'record') complete('record', { take });
  else if (scene.stage === 'review' || scene.stage === 'release') openReview();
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
  persistSession();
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

if (lastSaveStatus === 'newer') {
  showToast('This save belongs to a newer build · The Room is read only');
} else if (lastSaveStatus === 'corrupt') {
  showToast('The campaign save could not be read safely');
}

// Stop the preview when the player backgrounds or leaves the route. This avoids
// hidden audio continuing on mobile and releases the interval promptly.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stopPlayback();
});
window.addEventListener('pagehide', stopPlayback);

buildGrid();
render();
