/**
 * Pedestrian behaviour tests: the variety that stops a crowd reading as one
 * animation played repeatedly, plus the stop-to-stop movement tick.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { walkProfileFor, advanceRoute, forwardGap, WALK_STYLES } from '../src/world/game/pedestrian-behaviour.js';
import { routeLength } from '../src/world/npc-ai.js';

// An out-and-back frontage loop, the shape every walker uses.
const LINE = [{ x: 0, z: 0 }, { x: 10, z: 0 }];
const LENGTH = routeLength(LINE);
const MOVE = { route: LINE, length: LENGTH, speed: 1, baseSpeed: 0.9, turn: 6 };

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

test('a walker advances toward its stop and reports the arrival once', () => {
  const walking = advanceRoute(
    { distance: 2, destination: 8, pause: 0, heading: 0, dwell: 1.5 },
    0.5,
    MOVE,
  );
  assert.ok(Math.abs(walking.distance - 2.45) < 1e-9, 'walks at the style speed');
  assert.equal(walking.arrived, false);

  const arriving = advanceRoute(
    { distance: 7.9, destination: 8, pause: 0, heading: 0, dwell: 1.5 },
    0.5,
    MOVE,
  );
  assert.equal(arriving.distance, 8, 'clamped to the stop, never overshooting it');
  assert.equal(arriving.arrived, true);
  assert.equal(arriving.pause, 1.5, 'dwells at the destination');
  assert.equal(arriving.paused, false, 'the tick it arrives still counts as moving');
});

test('during the dwell the walker holds position and then resumes', () => {
  const holding = advanceRoute(
    { distance: 8, destination: 18, pause: 1, heading: 0, dwell: 2 },
    0.4,
    MOVE,
  );
  assert.equal(holding.distance, 8, 'no pacing on the spot');
  assert.equal(holding.paused, true);
  const released = advanceRoute({ ...holding, pause: 0.05 }, 0.2, MOVE);
  assert.ok(released.distance > 8, 'walking resumes after the dwell');
});

test('the route is a loop, so the walker turns at the corner instead of reversing', () => {
  const onward = advanceRoute(
    { distance: 10, destination: 14, pause: 0, heading: Math.PI / 2, dwell: 0 },
    0.5,
    MOVE,
  );
  assert.ok(onward.distance > 10, 'continues forward past the corner');
  assert.ok(Math.abs(onward.heading) > 1.4, 'faces back down the pavement');
  assert.equal(forwardGap(18, 2, LENGTH), 4, 'distance wraps around the loop');
});

test('turning eases instead of snapping', () => {
  const tick = advanceRoute(
    { distance: 10.2, destination: 12, pause: 0, heading: Math.PI / 2, dwell: 0 },
    0.016,
    MOVE,
  );
  assert.ok(Math.abs(tick.heading - Math.PI / 2) > 0.05, 'is already turning');
  assert.ok(tick.heading > 0.5, 'but has not snapped to the far pavement in one frame');
});

test('faster styles travel further in the same tick', () => {
  const base = { distance: 1, destination: 9, pause: 0, heading: 0, dwell: 0 };
  const stroll = advanceRoute(base, 0.5, { ...MOVE, speed: 0.78 });
  const brisk = advanceRoute(base, 0.5, { ...MOVE, speed: 1.2 });
  assert.ok(brisk.distance > stroll.distance);
});
