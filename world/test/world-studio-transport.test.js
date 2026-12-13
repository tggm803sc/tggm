import { test } from 'node:test';
import assert from 'node:assert/strict';
import { studioSourcePosition, studioTrackOffset } from '../src/world/game/studio-transport.js';

test('varispeed follows the sample clock, holds the cue before the Web Audio start, and wraps at source length', () => {
  const cue = { startAt: 10, offset: 3, rate: 1.2, length: 8 };
  assert.equal(studioSourcePosition({ ...cue, now: 9.99 }), 3);
  assert.equal(studioSourcePosition({ ...cue, now: 12.5 }), 6);
  assert.equal(studioSourcePosition({ ...cue, now: 15 }), 8);
  assert.equal(studioSourcePosition({ ...cue, now: 15, loop: true }), 1);
  assert.equal(studioSourcePosition({ ...cue, now: 12.5, rate: 0.8 }), 5);
  assert.equal(studioSourcePosition({ ...cue, now: 12.5, length: 0 }), 0);
});

test('seeking never replays the last syllable of a short take, and per-source loop wraps safely', () => {
  assert.equal(studioTrackOffset(1.25, 3), 1.25);
  assert.equal(studioTrackOffset(3, 3), null);
  assert.equal(studioTrackOffset(7, 3), null);
  assert.equal(studioTrackOffset(7, 3, true), 1);
  assert.equal(studioTrackOffset(0, 0, true), null);
});
