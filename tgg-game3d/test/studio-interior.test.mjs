import test from 'node:test';
import assert from 'node:assert/strict';
import { INTERIOR_SURFACES, studioInterior } from '../src/studio-interior.js';
import {
  createStudioSession,
  setLeadTrack,
  setTempo,
  toggleStep,
} from '../src/studio-session.js';

function program(session, trackId, steps) {
  let next = session;
  for (const step of steps) next = toggleStep(next, trackId, step).session;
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

const surface = (room, id) => room.surfaces.find((item) => item.id === id);
const present = (room, id) => room.cast.find((item) => item.id === id)?.present;

test('the room is dark and every surface is sealed before the gate opens', () => {
  const room = studioInterior({ unlocked: false, stage: 'locked', session: createStudioSession() });
  assert.equal(room.lighting, 'off');
  assert.match(room.caption, /dark/i);
  assert.equal(room.surfaces.length, INTERIOR_SURFACES.length);
  assert.deepEqual(room.surfaces.map((item) => item.id), INTERIOR_SURFACES.map((item) => item.id));
  for (const item of room.surfaces) {
    assert.equal(item.enabled, false, `${item.id} must stay sealed`);
    assert.ok(item.hint.length > 0, `${item.id} explains itself`);
  }
  assert.equal(present(room, 'maya'), false);
  assert.equal(present(room, 'dante'), false);
});

test('the room lights up and Maya is in it once the beats start', () => {
  const room = studioInterior({ unlocked: true, stage: 'meet-maya', session: createStudioSession() });
  assert.equal(room.lighting, 'session');
  assert.equal(present(room, 'maya'), true);
  assert.equal(present(room, 'dante'), false);
  assert.equal(surface(room, 'console').enabled, true);
  assert.equal(surface(room, 'door').enabled, true);
  assert.equal(surface(room, 'booth').enabled, false);
  assert.match(surface(room, 'console').hint, /0\/3 tracks/);
});

test('the booth opens only for the session, with a ready arrangement and no take', () => {
  const idle = studioInterior({ unlocked: true, stage: 'maya-assignments', session: readySession() });
  assert.equal(surface(idle, 'booth').enabled, false, 'the booth waits for the session beat');

  const session = studioInterior({ unlocked: true, stage: 'record-session', session: readySession() });
  assert.equal(surface(session, 'booth').enabled, true);
  assert.match(surface(session, 'booth').hint, /Record the take/);

  const captured = studioInterior({ unlocked: true, stage: 'record-session', session: readySession(), hasTake: true });
  assert.equal(surface(captured, 'booth').enabled, false);
  assert.equal(captured.lighting, 'record');

  const thin = studioInterior({
    unlocked: true,
    stage: 'record-session',
    session: setTempo(createStudioSession(), 92).session,
  });
  assert.equal(surface(thin, 'booth').enabled, false, 'an empty desk cannot record');
});

test('both characters stand in the room once their beats are recorded', () => {
  for (const stage of ['record-session', 'review', 'release', 'complete']) {
    const room = studioInterior({ unlocked: true, stage, session: readySession() });
    assert.equal(present(room, 'maya'), true, stage);
    assert.equal(present(room, 'dante'), true, stage);
  }
  const beforeDante = studioInterior({ unlocked: true, stage: 'meet-dante', session: readySession() });
  assert.equal(present(beforeDante, 'maya'), true);
  assert.equal(present(beforeDante, 'dante'), false);
});

test('the interior carries no character lines', () => {
  const room = studioInterior({ unlocked: true, stage: 'record-session', session: readySession() });
  for (const item of room.surfaces) {
    assert.equal(Object.hasOwn(item, 'line'), false);
    assert.equal(Object.hasOwn(item, 'dialogue'), false);
  }
  for (const item of room.cast) {
    assert.deepEqual(Object.keys(item).sort(), ['id', 'present'], 'cast carries presence only');
  }
});
