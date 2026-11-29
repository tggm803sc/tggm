/**
 * Pedestrian behaviour tests: the variety that stops a crowd reading as one
 * animation played repeatedly, plus the pause-and-turn movement tick.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { walkProfileFor, advanceWalk, WALK_STYLES } from '../src/world/game/pedestrian-behaviour.js';

test('a profile is deterministic for a seed', () => {
  const a = walkProfileFor(42);
  const b = walkProfileFor(42);
  assert.deepEqual(a, b);
  assert.notDeepEqual(walkProfileFor(42), walkProfileFor(43));
});

test('different pedestrians walk at different speeds and cadences', () => {
  const profiles = Array.from({ length: 12 }, (_, i) => walkProfileFor(i * 13 + 5));
  const speeds = new Set(profiles.map((p) => p.speed));
  const strides = new Set(profiles.map((p) => p.stride));
  const phases = new Set(profiles.map((p) => p.phase));
  assert.ok(speeds.size >= 4, `speed variety too low: ${speeds.size}`);
  assert.ok(strides.size >= 3, `stride variety too low: ${strides.size}`);
  assert.ok(phases.size >= 8, `stride phase variety too low: ${phases.size}`);
});

test('profiles stay inside a believable range', () => {
  for (let seed = 0; seed < 60; seed += 1) {
    const profile = walkProfileFor(seed);
    assert.ok(profile.speed >= 0.45 && profile.speed <= 1.4, `speed out of range: ${profile.speed}`);
    assert.ok(profile.stride >= 0.7 && profile.stride <= 1.2, `stride out of range: ${profile.stride}`);
    assert.ok(profile.dwell >= 0.2 && profile.dwell <= 6.1, `dwell out of range: ${profile.dwell}`);
    assert.ok(WALK_STYLES[profile.style], 'style comes from the vocabulary');
  }
});

test('a walker turns around at the end of the stretch and pauses there', () => {
  const state = { offset: 4.1, direction: 1, pause: 0, heading: 0, dwell: 2, dirX: 1, dirZ: 0 };
  const turned = advanceWalk(state, 0.5, { reach: 4.2, speed: 1, baseSpeed: 0.9, turn: 6 });
  assert.equal(turned.offset, 4.2, 'clamped to the reach');
  assert.equal(turned.direction, -1, 'reversed');
  assert.equal(turned.pause, 2, 'dwells before walking back');
  assert.equal(turned.paused, false, 'the tick it turns still counts as moving');
});

test('during the dwell the walker holds position', () => {
  const state = { offset: 4.2, direction: -1, pause: 1, heading: 0, dwell: 2, dirX: 1, dirZ: 0 };
  const holding = advanceWalk(state, 0.4, { reach: 4.2, speed: 1, baseSpeed: 0.9, turn: 6 });
  assert.equal(holding.offset, 4.2, 'no pacing on the spot');
  assert.equal(holding.paused, true);
  const released = advanceWalk({ ...holding, pause: 0.05 }, 0.2, { reach: 4.2, speed: 1, baseSpeed: 0.9, turn: 6 });
  assert.ok(released.offset < 4.2, 'walking resumes after the dwell');
});

test('turning eases instead of snapping', () => {
  const state = { offset: 0, direction: 1, pause: 0, heading: Math.PI, dwell: 0, dirX: 1, dirZ: 0 };
  const tick = advanceWalk(state, 0.016, { reach: 4.2, speed: 1, baseSpeed: 0.9, turn: 6 });
  assert.ok(Math.abs(tick.heading - Math.PI) > 0, 'heading moves toward the target');
  assert.ok(Math.abs(tick.heading) > 0.01, 'but does not snap to it in one frame');
});

test('faster styles travel further in the same tick', () => {
  const base = { offset: 0, direction: 1, pause: 0, heading: 0, dwell: 0, dirX: 1, dirZ: 0 };
  const stroll = advanceWalk(base, 0.5, { speed: 0.78 });
  const brisk = advanceWalk(base, 0.5, { speed: 1.2 });
  assert.ok(brisk.offset > stroll.offset);
});
