// Studio 808 production session.
//
// This is the renderer-free half of The Room: a 16-step, four-track arrangement
// grid, a take recorder, a mix review and a release record. It has no DOM and no
// audio dependency so the production rules can be tested without a browser.
//
// Nothing here invents story content. Track names are studio roles, not
// characters, and no character dialogue lives in this module.

export const STUDIO_TRACKS = Object.freeze([
  { id: 'drums', label: 'DRUMS', color: '#c7ff00' },
  { id: 'bass', label: 'BASS', color: '#4fd8ff' },
  { id: 'keys', label: 'KEYS', color: '#ff9de0' },
  { id: 'vocal', label: 'VOCAL', color: '#ffcd57' },
]);

export const STEP_COUNT = 16;
export const TEMPO_RANGE = Object.freeze({ min: 84, max: 104 });
export const TAKE_PASS_SCORE = 60;
export const MAX_STEPS_PER_TRACK = 12;

const TRACK_IDS = STUDIO_TRACKS.map((track) => track.id);

function emptyTrack() {
  return Array.from({ length: STEP_COUNT }, () => false);
}

function normalizeTempo(tempo) {
  if (tempo === null || tempo === undefined) return null;
  const value = Math.round(Number(tempo));
  if (!Number.isFinite(value)) return null;
  return Math.min(TEMPO_RANGE.max, Math.max(TEMPO_RANGE.min, value));
}

export function createStudioSession({ tempo = null } = {}) {
  const steps = {};
  for (const id of TRACK_IDS) steps[id] = emptyTrack();
  return { tempo: normalizeTempo(tempo), leadTrack: null, steps };
}

export function isStudioTrack(trackId) {
  return TRACK_IDS.includes(trackId);
}

export function setTempo(session, tempo) {
  const next = normalizeTempo(tempo);
  if (next === null) return { changed: false, reason: 'invalid-tempo', session };
  if (next === session.tempo) return { changed: false, reason: 'unchanged', session };
  return { changed: true, session: { ...session, tempo: next } };
}

export function setLeadTrack(session, trackId) {
  if (!isStudioTrack(trackId)) return { changed: false, reason: 'unknown-track', session };
  if (session.leadTrack === trackId) return { changed: false, reason: 'unchanged', session };
  return { changed: true, session: { ...session, leadTrack: trackId } };
}

export function toggleStep(session, trackId, step) {
  if (!isStudioTrack(trackId)) return { changed: false, reason: 'unknown-track', session };
  if (!Number.isInteger(step) || step < 0 || step >= STEP_COUNT) {
    return { changed: false, reason: 'invalid-step', session };
  }
  const row = [...session.steps[trackId]];
  row[step] = !row[step];
  return {
    changed: true,
    active: row[step],
    session: { ...session, steps: { ...session.steps, [trackId]: row } },
  };
}

export function clearingTrack(session, trackId) {
  if (!isStudioTrack(trackId)) return { changed: false, reason: 'unknown-track', session };
  return {
    changed: true,
    session: { ...session, steps: { ...session.steps, [trackId]: emptyTrack() } },
  };
}

export function trackStats(session) {
  return STUDIO_TRACKS.map((track) => {
    const row = session?.steps?.[track.id] ?? emptyTrack();
    const steps = row.filter(Boolean).length;
    return {
      id: track.id,
      label: track.label,
      color: track.color,
      steps,
      active: steps > 0,
      isLead: session?.leadTrack === track.id,
      stepsMask: row,
    };
  });
}

/**
 * The arrangement check the player has to clear before a take is recorded.
 * Three tracks, two hits on each used track and ten hits overall is the
 * smallest arrangement that reads as a produced record rather than a loop.
 */
export function evaluateArrangement(session) {
  const stats = trackStats(session);
  const tracksUsed = stats.filter((track) => track.steps > 0).length;
  const totalSteps = stats.reduce((sum, track) => sum + track.steps, 0);
  const thinTracks = stats.filter((track) => track.steps === 1).map((track) => track.id);
  const notes = [];
  if (tracksUsed < 3) notes.push('need-three-tracks');
  if (thinTracks.length > 0) notes.push('thin-track');
  if (totalSteps < 10) notes.push('need-ten-steps');
  return {
    tracksUsed,
    totalSteps,
    thinTracks,
    ready: notes.length === 0,
    notes,
    stats,
  };
}

/** 0-100 production score: arrangement coverage plus how much of the bar is used. */
export function sessionScore(session) {
  const stats = trackStats(session);
  const tracksUsed = stats.filter((track) => track.steps > 0).length;
  const totalSteps = stats.reduce((sum, track) => sum + track.steps, 0);
  return Math.min(100, tracksUsed * 20 + Math.min(totalSteps, STEP_COUNT));
}

/**
 * The three assignment objectives from Act III. Each one maps to a real
 * operation on the session, so the checklist cannot be marked complete by a
 * decorative button.
 */
export function assignmentChecklist(session) {
  const arrangement = evaluateArrangement(session);
  const items = [
    {
      id: 'set-tempo',
      label: `Set the session tempo (${TEMPO_RANGE.min}-${TEMPO_RANGE.max} BPM)`,
      done: typeof session?.tempo === 'number',
    },
    {
      id: 'arrange',
      label: 'Build the arrangement past the arrangement check',
      done: arrangement.ready,
    },
    {
      id: 'lead-track',
      label: 'Choose the lead track for the take',
      done: Boolean(session?.leadTrack),
    },
  ];
  return { items, complete: items.every((item) => item.done) };
}

function cloneSteps(steps) {
  const copy = {};
  for (const id of TRACK_IDS) copy[id] = [...(steps?.[id] ?? emptyTrack())];
  return copy;
}

/**
 * Capture one take. A take is a frozen copy of the pattern plus the numbers the
 * review panel checks, so editing the grid afterwards cannot improve a released
 * record.
 */
export function recordTake(session, { label = null, now = null } = {}) {
  const arrangement = evaluateArrangement(session);
  if (!arrangement.ready) {
    return { ok: false, reason: 'arrangement-not-ready', arrangement };
  }
  return {
    ok: true,
    take: {
      label: typeof label === 'string' && label.trim() ? label.trim().slice(0, 60) : 'Session take',
      tempo: session.tempo,
      leadTrack: session.leadTrack,
      score: sessionScore(session),
      tracksUsed: arrangement.tracksUsed,
      totalSteps: arrangement.totalSteps,
      steps: cloneSteps(session.steps),
      recordedAt: now,
    },
  };
}

/** Mix review. Approval needs the arrangement size and a usable level on each track. */
export function reviewTake(take) {
  if (!take || typeof take !== 'object') {
    return { approved: false, score: 0, checks: [], reason: 'no-take' };
  }
  const rows = TRACK_IDS.map((id) => (take.steps?.[id] ?? []).filter(Boolean).length);
  const used = rows.filter((count) => count > 0);
  const checks = [
    {
      id: 'arrangement',
      label: 'At least three tracks carry the record',
      ok: used.length >= 3,
    },
    {
      id: 'tempo',
      label: 'Tempo is inside the session range',
      ok: typeof take.tempo === 'number'
        && take.tempo >= TEMPO_RANGE.min
        && take.tempo <= TEMPO_RANGE.max,
    },
    {
      id: 'headroom',
      label: `No single track stacks past ${MAX_STEPS_PER_TRACK} hits`,
      ok: rows.every((count) => count <= MAX_STEPS_PER_TRACK),
    },
  ];
  const score = Math.min(100, (take.tracksUsed ?? 0) * 20 + Math.min(take.totalSteps ?? 0, STEP_COUNT));
  return {
    approved: checks.every((check) => check.ok) && score >= TAKE_PASS_SCORE,
    score,
    checks,
  };
}

/** Freeze the approved take as the released record. */
export function releaseTake(take, { title = '', now = null } = {}) {
  const review = reviewTake(take);
  if (!review.approved) {
    return { ok: false, reason: 'review-required', review };
  }
  const cleaned = typeof title === 'string' ? title.trim().slice(0, 60) : '';
  return {
    ok: true,
    release: {
      id: 'the-room-release',
      title: cleaned || 'The Room — Take 1',
      tempo: take.tempo,
      leadTrack: take.leadTrack,
      score: review.score,
      tracksUsed: take.tracksUsed,
      totalSteps: take.totalSteps,
      releasedAt: now,
    },
  };
}

/** Milliseconds per step at a session tempo (sixteenth notes). */
export function stepDurationMs(bpm) {
  const tempo = normalizeTempo(bpm) ?? 92;
  return 60000 / tempo / 4;
}
