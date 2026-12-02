import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_STEPS_PER_TRACK,
  STEP_COUNT,
  STUDIO_TRACKS,
  TAKE_PASS_SCORE,
  TEMPO_RANGE,
  assignmentChecklist,
  clearingTrack,
  createStudioSession,
  evaluateArrangement,
  isStudioTrack,
  recordTake,
  releaseTake,
  reviewTake,
  sessionScore,
  setLeadTrack,
  setTempo,
  stepDurationMs,
  toggleStep,
  trackStats,
} from '../src/studio-session.js';

function program(session, trackId, steps) {
  let next = session;
  for (const step of steps) {
    const result = toggleStep(next, trackId, step);
    assert.equal(result.changed, true);
    next = result.session;
  }
  return next;
}

function readySession() {
  let session = createStudioSession();
  session = setTempo(session, 92).session;
  session = program(session, 'drums', [0, 4, 8, 12]);
  session = program(session, 'bass', [0, 6, 10]);
  session = program(session, 'keys', [2, 7, 11, 14]);
  return setLeadTrack(session, 'keys').session;
}

test('a fresh session has four empty tracks, sixteen steps and no tempo', () => {
  const session = createStudioSession();
  assert.equal(session.tempo, null);
  assert.equal(session.leadTrack, null);
  assert.deepEqual(session.steps.drums, Array.from({ length: STEP_COUNT }, () => false));
  assert.deepEqual(
    Object.keys(session.steps).sort(),
    STUDIO_TRACKS.map((track) => track.id).sort(),
  );
});

test('tempo is clamped into the session range and invalid values are refused', () => {
  const session = createStudioSession();
  assert.equal(setTempo(session, 60).session.tempo, TEMPO_RANGE.min);
  assert.equal(setTempo(session, 200).session.tempo, TEMPO_RANGE.max);
  assert.equal(setTempo(session, 92).session.tempo, 92);
  assert.equal(setTempo(session, 'fast').changed, false);
  const same = setTempo(session, null);
  assert.equal(same.changed, false);
  assert.equal(same.session.tempo, null);
});

test('steps and lead track only accept real tracks and step indexes', () => {
  const session = createStudioSession();
  assert.equal(toggleStep(session, 'guitar', 0).changed, false);
  assert.equal(toggleStep(session, 'drums', STEP_COUNT).changed, false);
  assert.equal(toggleStep(session, 'drums', 1.5).changed, false);
  assert.equal(setLeadTrack(session, 'nobody').changed, false);
  const on = toggleStep(session, 'drums', 3);
  assert.equal(on.session.steps.drums[3], true);
  assert.equal(on.session.steps.drums[2], false);
  assert.equal(session.steps.drums[3], false, 'toggle must not mutate the old session');
  const off = toggleStep(on.session, 'drums', 3);
  assert.equal(off.session.steps.drums[3], false);
  assert.equal(clearingTrack(readySession(), 'drums').session.steps.drums.some(Boolean), false);
});

test('the arrangement check needs three tracks, two hits each and ten hits total', () => {
  let session = createStudioSession();
  assert.equal(evaluateArrangement(session).ready, false);

  session = program(session, 'drums', [0, 4, 8]);
  session = program(session, 'bass', [0, 4, 8]);
  session = program(session, 'keys', [0]);
  let arrangement = evaluateArrangement(session);
  assert.equal(arrangement.tracksUsed, 3);
  assert.equal(arrangement.totalSteps, 7);
  assert.equal(arrangement.ready, false);
  assert.ok(arrangement.notes.includes('thin-track'));
  assert.ok(arrangement.notes.includes('need-ten-steps'));

  session = program(session, 'keys', [4, 8, 12]);
  arrangement = evaluateArrangement(session);
  assert.equal(arrangement.totalSteps, 10);
  assert.equal(arrangement.ready, true);
  assert.deepEqual(arrangement.notes, []);

  session = program(session, 'drums', [1, 2, 3, 5, 6, 7, 9, 10, 11, 13]);
  arrangement = evaluateArrangement(session);
  assert.equal(arrangement.stats.find((track) => track.id === 'drums').steps, 13);
  assert.ok(arrangement.ready, 'a dense single track does not fail the arrangement check');
});

test('the session score rewards track coverage and bar coverage without exceeding a hundred', () => {
  assert.equal(sessionScore(createStudioSession()), 0);
  const full = STUDIO_TRACKS.reduce(
    (session, track) => program(session, track.id, Array.from({ length: STEP_COUNT }, (_, i) => i)),
    createStudioSession(),
  );
  assert.equal(sessionScore(full), 96);
  assert.equal(sessionScore(readySession()), 3 * 20 + 11);
});

test('a take cannot be recorded until the arrangement check passes', () => {
  const refused = recordTake(createStudioSession());
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'arrangement-not-ready');
  const { ok, take } = recordTake(readySession(), { label: ' Room take ', now: '2026-12-02T00:00:00.000Z' });
  assert.equal(ok, true);
  assert.equal(take.label, 'Room take');
  assert.equal(take.tempo, 92);
  assert.equal(take.tracksUsed, 3);
  assert.equal(take.totalSteps, 11);
  assert.equal(take.score, 71);
  assert.ok(take.score >= TAKE_PASS_SCORE);
  assert.equal(take.recordedAt, '2026-12-02T00:00:00.000Z');
});

test('a recorded take is frozen: later grid edits cannot change it', () => {
  const session = readySession();
  const take = recordTake(session).take;
  const before = JSON.stringify(take.steps);
  const edited = program(session, 'vocal', [1, 2, 3]);
  assert.notEqual(JSON.stringify(edited.steps), before);
  assert.equal(JSON.stringify(take.steps), before);
});

test('review approves a real arrangement and rejects a thin or overstacked take', () => {
  const take = recordTake(readySession()).take;
  const review = reviewTake(take);
  assert.equal(review.approved, true);
  assert.equal(review.score >= TAKE_PASS_SCORE, true);
  assert.deepEqual(review.checks.map((check) => check.id), ['arrangement', 'tempo', 'headroom']);
  assert.equal(review.checks.every((check) => check.ok), true);

  const thin = { ...take, steps: { ...take.steps, vocal: [] }, tracksUsed: 2 };
  assert.equal(reviewTake(thin).approved, false);

  const stacked = {
    ...take,
    steps: {
      ...take.steps,
      drums: Array.from({ length: STEP_COUNT }, (_, i) => i < MAX_STEPS_PER_TRACK + 1),
    },
  };
  assert.equal(reviewTake(stacked).approved, false);
  assert.equal(reviewTake(null).approved, false);
});

test('release refuses an unapproved take and returns the one record', () => {
  const take = recordTake(readySession()).take;
  assert.equal(releaseTake({ ...take, tracksUsed: 1 }).ok, false);
  assert.equal(releaseTake(take).release.title, 'The Room — Take 1');
  const released = releaseTake(take, { title: '  Room mix  ', now: '2026-12-02T00:00:00.000Z' });
  assert.equal(released.ok, true);
  assert.equal(released.release.title, 'Room mix');
  assert.equal(Object.hasOwn(released.release, 'id'), false, 'Studio 808 releases one record, so it needs no id');
  assert.equal(released.release.releasedAt, '2026-12-02T00:00:00.000Z');
});

test('the three assignment checks map to real session state', () => {
  let session = createStudioSession();
  assert.equal(assignmentChecklist(session).complete, false);
  session = setTempo(session, 92).session;
  assert.deepEqual(
    assignmentChecklist(session).items.map((item) => item.done),
    [true, false, false],
  );
  session = readySession();
  assert.equal(assignmentChecklist(session).complete, true);
  session = setLeadTrack(session, 'keys').session;
  assert.equal(assignmentChecklist(session).complete, true);
});

test('step duration follows the tempo and falls back to the default tempo', () => {
  assert.equal(Math.round(stepDurationMs(92)), Math.round(60000 / 92 / 4));
  assert.equal(stepDurationMs(92), stepDurationMs(null));
  assert.ok(isStudioTrack('vocal'));
  assert.equal(isStudioTrack('synth'), false);
  assert.equal(trackStats(readySession()).find((track) => track.id === 'keys').isLead, true);
});
