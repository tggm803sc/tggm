import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECTOR_DEFAULT_CUE as cue, DIRECTOR_MAX_CUES, DIRECTOR_MAX_MS,
  normalizeDirectorTake, directorCueAt, directorLensPose, boundDirectorLens,
} from '../src/act2-director-take.js';

const take = {
  title: 'First Light', version: 1, durationMs: 4500, format: 'music', music: 'pulse',
  cues: [cue, { ...cue, atMs: 2100, shot: 'crane', lighting: 'neon', lens: 'wide' }],
};
test('portable replay accepts ordered cues and strips fields outside the schema', () => {
  assert.deepEqual(normalizeDirectorTake({ ...take, ownerToken: 'exclude', cues: [{...cue, url: 'exclude'}, take.cues[1]] }), take);
  assert.equal(directorCueAt(take, 2099).lighting, 'natural');
  assert.equal(directorCueAt(take, 2100).lighting, 'neon');
});
test('malformed, oversized and unrecognized replay data fail closed', () => {
  for (const broken of [
    { ...take, durationMs: DIRECTOR_MAX_MS + 1 },
    { ...take, durationMs: 200 },
    { ...take, format: 'screen-share' },
    { ...take, music: 'javascript:alert(1)' },
    { ...take, cues: [{ ...cue, atMs: 1 }] },
    { ...take, cues: [cue, cue] },
    { ...take, cues: [...take.cues, { ...cue, atMs: take.durationMs }] },
    { ...take, cues: [{ ...cue, azimuth: 181 }] },
    { ...take, cues: [{ ...cue, lens: '__proto__' }] },
    { ...take, cues: Array.from({length: DIRECTOR_MAX_CUES + 1}, (_, i) => ({ ...cue, atMs: i })) },
  ]) assert.equal(normalizeDirectorTake(broken), null);
});
test('dolly changes distance on a fixed height, crane raises and opens lens', () => {
  const start = directorLensPose(cue, 0);
  const end = directorLensPose(cue, 4600);
  assert.ok(Math.hypot(end.x, end.z) < Math.hypot(start.x, start.z));
  assert.equal(start.y, end.y);
  assert.deepEqual(end, directorLensPose(cue, 99_000));
  const crane = take.cues[1];
  assert.ok(directorLensPose(crane, 4200).y > directorLensPose(crane, 0).y);
  assert.equal(directorLensPose(crane, 0).fov, 60);
});
test('angle rotates around the subject; portrait mode holds a locked close-up', () => {
  const close = { ...cue, shot: 'close', lens: 'portrait', azimuth: 0 };
  const start = directorLensPose(close, 0);
  assert.deepEqual(start, directorLensPose(close, 3000));
  assert.equal(start.fov, 30);
  const side = directorLensPose({ ...close, azimuth: 90 }, 0);
  assert.ok(Math.abs(side.z) < 1e-8);
  assert.ok(side.x > 1);
});


test('room camera stays below the ceiling and does not look through an intervening wall', () => {
  const aim = { x: 0, y: 1.2, z: 0 };
  const desired = { x: 0, y: 3.7, z: 3 };
  const wall = { minX: -6, maxX: 6, minZ: 1.5, maxZ: 2 };
  const bounded = boundDirectorLens(aim, desired, { colliders: [wall], ceiling: 3 });
  assert.ok(bounded.z < wall.minZ && bounded.y < 3);
  const behindAvatar = boundDirectorLens(aim, desired, {colliders: [{ ...wall, minZ: .4, maxZ: .6 }]});
  assert.ok(Math.hypot(behindAvatar.x, behindAvatar.z) >= .9);
  assert.ok(behindAvatar.z < .4);
});
