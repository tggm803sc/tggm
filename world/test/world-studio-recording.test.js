/**
 * Studio 808 — the take lane.
 *
 * The lane is judged on timestamps, so most of it can be tested without a
 * browser: these pin the hit windows, the grade ladder, the mix trade and the
 * one thing the label looks at — a clean take.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RECORDING_BEATS,
  RECORDING_MIXES,
  TAKE_HITS,
  judgeHit,
  qualifiesForLabel,
  recordingBeat,
  scoreTake,
  takeSummary,
} from '../src/world/studio-recording.js';

const clean = Array.from({ length: TAKE_HITS }, () => ({ delta: 0 }));
const late = Array.from({ length: TAKE_HITS }, () => ({ delta: 0 }));

test('the hit window forgives a hand inside it and scores outside it', () => {
  const beat = recordingBeat('boom-bap');
  assert.equal(beat.windowMs, 120);
  assert.equal(judgeHit(10, beat.windowMs).grade, 'perfect');
  assert.equal(judgeHit(-70, beat.windowMs).grade, 'good');
  assert.equal(judgeHit(150, beat.windowMs).grade, 'late');
  assert.equal(judgeHit(400, beat.windowMs).grade, 'miss');
  // Close is worth more than late, and both are worth more than nothing.
  assert.ok(judgeHit(10, 120).points > judgeHit(90, 120).points);
  assert.ok(judgeHit(90, 120).points > judgeHit(400, 120).points);
});

test('a clean pass grades S and a lane left alone grades D', () => {
  const perfect = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: clean });
  assert.equal(perfect.grade, 'S');
  assert.equal(perfect.percent, 100);
  assert.equal(perfect.miss, 0);
  assert.equal(perfect.bestStreak, TAKE_HITS);
  assert.equal(qualifiesForLabel(perfect), true);

  const empty = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: [] });
  assert.equal(empty.grade, 'D');
  assert.equal(empty.miss, TAKE_HITS);
  assert.equal(qualifiesForLabel(empty), false);

  // Half the lane missed is a rough take, not a clean one.
  const half = scoreTake({ beatId: 'boom-bap', mixId: 'ride', hits: [...Array(6).fill({ delta: 0 }), null, null, null, null, null, null] });
  assert.equal(half.miss, 6);
  assert.ok(['B', 'C'].includes(half.grade));
  assert.equal(qualifiesForLabel(half), false);
});

test('the mix moves consistency against weight, and the pay follows the grade', () => {
  const dry = scoreTake({ beatId: 'boom-bap', mixId: 'dry', hits: clean });
  const low = scoreTake({ beatId: 'boom-bap', mixId: 'low-end', hits: clean });
  assert.equal(dry.grade, 'S');
  assert.ok(low.payMultiplier > dry.payMultiplier, `${low.payMultiplier} vs ${dry.payMultiplier}`);
  assert.ok(low.payMultiplier <= 1.35);

  // Rough playing is still rough when the kick is louder.
  const rough = late.map((hit) => ({ delta: 260 }));
  const roughDry = scoreTake({ beatId: 'boom-bap', mixId: 'dry', hits: rough });
  const roughLow = scoreTake({ beatId: 'boom-bap', mixId: 'low-end', hits: rough });
  assert.ok(roughLow.accuracy <= roughDry.accuracy);
});

test('the beat sets the window, and the summary names the take', () => {
  assert.deepEqual(
    RECORDING_BEATS.map((beat) => beat.id),
    ['half-time', 'boom-bap', 'room-tempo'],
  );
  assert.ok(recordingBeat('half-time').windowMs > recordingBeat('room-tempo').windowMs);
  assert.equal(RECORDING_MIXES.length, 3);
  const score = scoreTake({ beatId: 'room-tempo', mixId: 'ride', hits: clean });
  assert.match(takeSummary(score), /Mastered · 100% · Room tempo · 104 · Ride the fader/);
});
