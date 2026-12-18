import test from 'node:test';
import assert from 'node:assert/strict';
import { studioInterior } from '../src/studio-interior.js';

const present = (room, id) => room.cast.find((item) => item.id === id)?.present;

test('the room is dark and empty before the gate opens', () => {
  const room = studioInterior({ unlocked: false, stage: 'locked' });
  assert.equal(room.lighting, 'off');
  assert.match(room.caption, /dark/i);
  assert.equal(present(room, 'maya'), false);
  assert.equal(present(room, 'dante'), false);
});

test('the room lights up and Maya stands in it once the beats start', () => {
  const room = studioInterior({ unlocked: true, stage: 'meet-maya' });
  assert.equal(room.lighting, 'session');
  assert.match(room.caption, /House lights/);
  assert.equal(present(room, 'maya'), true);
  assert.equal(present(room, 'dante'), false);
});

test('the record light follows a captured take', () => {
  const room = studioInterior({ unlocked: true, stage: 'record-session', hasTake: true });
  assert.equal(room.lighting, 'record');
  assert.match(room.caption, /take is in the desk/);
  assert.equal(studioInterior({ unlocked: true, stage: 'record-session' }).lighting, 'session');
});

test('both characters stand in the room once their beats are recorded', () => {
  for (const stage of ['record-session', 'review', 'release', 'complete']) {
    const room = studioInterior({ unlocked: true, stage });
    assert.equal(present(room, 'maya'), true, stage);
    assert.equal(present(room, 'dante'), true, stage);
  }
  const beforeDante = studioInterior({ unlocked: true, stage: 'meet-dante' });
  assert.equal(present(beforeDante, 'maya'), true);
  assert.equal(present(beforeDante, 'dante'), false);
});

test('the room owns no controls and no character lines', () => {
  const room = studioInterior({ unlocked: true, stage: 'record-session' });
  assert.deepEqual(Object.keys(room).sort(), ['caption', 'cast', 'lighting', 'unlocked']);
  for (const item of room.cast) {
    assert.deepEqual(Object.keys(item).sort(), ['id', 'present'], 'cast carries presence only');
  }
});
