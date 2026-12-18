import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TUNINGS,
  studioSessionRecord,
  tuningById,
  tuningRatio,
} from '../src/world/studio-console.js';
import {
  SESSION_LIMIT,
  latestStudioSession,
  readStudioSessions,
  saveStudioSession,
} from '../src/world/studio-sessions.js';

const save = { profile: { name: 'Desk QA' }, world: { day: 3 } };

const record = (overrides = {}) =>
  studioSessionRecord({
    title: 'Late Bus',
    bpm: 92,
    chain: { presetId: 'dry', gainDb: 2 },
    recorded: true,
    durationSeconds: 61.4,
    tuning: '440',
    at: 1700000000000,
    ...overrides,
  });

test('the room runs two tunings, and 432 is a real varispeed', () => {
  assert.deepEqual(TUNINGS.map((tuning) => tuning.id), ['440', '432']);
  assert.equal(tuningRatio('440'), 1);
  assert.ok(tuningRatio('432') < 1, '432 runs slower than concert');
  assert.equal(tuningRatio('432'), 0.9818);
  assert.equal(tuningRatio('nonsense'), 1, 'an unknown tuning is concert pitch');
  assert.equal(tuningById(undefined).id, '440');
});

test('a session record carries the tuning it was cut at', () => {
  assert.equal(record().tuning, '440');
  assert.equal(record({ tuning: '432' }).tuning, '432');
  assert.equal(record({ tuning: 'floating' }).tuning, '440', 'an unknown tuning is stored as 440');
  assert.equal(record().bpm, 92);
  assert.equal(record({ bpm: 900 }).bpm, 220, 'tempo stays inside the desk');
});

test('the session book keeps the desk, not the audio', () => {
  const one = record({ title: 'One', at: 1000 });
  const result = saveStudioSession(save, one);
  assert.equal(result.ok, true);
  assert.equal(result.session.title, 'One');
  assert.equal(readStudioSessions(result.save).length, 1);
  assert.equal(save.world.studio, undefined, 'the input save is not mutated');
  assert.equal(result.session.tuning, '440');
  assert.ok(!('audio' in result.session), 'no sample data is written into a career');
});

test('saving the same session twice replaces it instead of duplicating', () => {
  const one = record({ title: 'One', at: 1000 });
  const first = saveStudioSession(save, one);
  const again = saveStudioSession(first.save, { ...one, title: 'One (reprint)' });
  const sessions = readStudioSessions(again.save);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].title, 'One (reprint)');
});

test('the shelf is newest first and capped', () => {
  let current = save;
  for (let index = 0; index < SESSION_LIMIT + 3; index += 1) {
    const written = saveStudioSession(current, record({ title: `Take ${index}`, at: 1000 + index }));
    assert.equal(written.ok, true);
    current = written.save;
  }
  const sessions = readStudioSessions(current);
  assert.equal(sessions.length, SESSION_LIMIT);
  assert.equal(sessions[0].title, `Take ${SESSION_LIMIT + 2}`, 'the newest session is first');
  assert.equal(latestStudioSession(current).title, `Take ${SESSION_LIMIT + 2}`);
});

test('junk in a save never becomes a session', () => {
  assert.deepEqual(readStudioSessions(null), []);
  assert.deepEqual(readStudioSessions({ world: { studio: { sessions: 'nope' } } }), []);
  const mixed = readStudioSessions({
    world: {
      studio: {
        sessions: [null, {}, { id: 'ok', title: 'Real', bpm: 1, tuning: '432', createdAt: 5 }, { id: 'bad', bpm: 'x', createdAt: 'later' }],
      },
    },
  });
  assert.equal(mixed.length, 2);
  assert.equal(mixed[0].id, 'ok');
  assert.equal(mixed[0].bpm, 40, 'tempo is clamped');
  assert.equal(mixed[0].tuning, '432');
  assert.equal(latestStudioSession({ world: { studio: { sessions: [] } } }), null);

  const refused = saveStudioSession(save, { title: 'No id' });
  assert.equal(refused.ok, false);
  assert.equal(saveStudioSession(null, record()).ok, false);
});
