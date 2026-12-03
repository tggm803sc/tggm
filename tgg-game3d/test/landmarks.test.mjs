// Tests for the street-level landmark entrances.
//
// What can be wrong here without a screenshot looking obviously broken: a sign
// that faces into the tower, a light pool sunk into the raised sidewalk, or a
// "phone" budget that is actually the same size as the desktop one. The plan is
// pure data, so all three are assertions rather than opinions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS } from '../src/city.js';
import { ENTRANCE, SIDEWALK_Y, landmarkLightingPlan } from '../src/landmarks.js';

const landmarks = Object.values(LANDMARKS);

test('every landmark gets a two-faced street-level entrance', () => {
  assert.equal(landmarks.length, 3);
  for (const landmark of landmarks) {
    const plan = landmarkLightingPlan(landmark);
    assert.equal(plan.key, landmark.name);
    assert.equal(plan.faces.length, 2);
    // The assembly is turned through 180°, so one face points +Z and one -Z.
    assert.deepEqual(plan.faces, [0, Math.PI]);
    assert.deepEqual(plan.origin, [landmark.x, 0, landmark.z]);
  }
});

test('the sign sits above the canopy and in front of its own backing plate', () => {
  for (const landmark of landmarks) {
    const plan = landmarkLightingPlan(landmark);
    assert.ok(plan.sign.y > plan.canopy.y, `${landmark.name}: the canopy covers the sign`);
    assert.ok(plan.sign.y - ENTRANCE.signHeight / 2 > plan.canopy.y, `${landmark.name}: sign overlaps canopy`);
    // The plate is between the tower wall (z = 10) and the letters.
    assert.ok(plan.plate.z > 10 && plan.sign.z > plan.plate.z);
    assert.ok(plan.door.z > 10 && plan.door.z < plan.plate.z);
    assert.ok(plan.strip.z > plan.canopy.z, 'the canopy edge light has to face the street');
  }
});

test('arrival light sits on the raised sidewalk, not in the tower base', () => {
  for (const landmark of landmarks) {
    const plan = landmarkLightingPlan(landmark);
    assert.ok(plan.pool.y > SIDEWALK_Y, `${landmark.name}: the light pool is under the pavement`);
    assert.ok(plan.pool.z > plan.door.z + 1, 'the pool has to be outside the doorway');
    assert.ok(plan.ring.y >= plan.pool.y);
    assert.ok(ENTRANCE.ringOuter < ENTRANCE.poolDepth / 2);
  }
});

test('the phone budget drops the one part that is pure overdraw', () => {
  for (const landmark of landmarks) {
    const full = landmarkLightingPlan(landmark, { detail: 'full' });
    const core = landmarkLightingPlan(landmark, { detail: 'core' });
    assert.equal(full.uplights.length, 2);
    assert.equal(core.uplights.length, 0);
    assert.ok(core.drawCalls < full.drawCalls);
    // Everything a player navigates by survives the cut.
    assert.deepEqual(core.sign, full.sign);
    assert.deepEqual(core.pool, full.pool);
    assert.deepEqual(core.ring, full.ring);
    assert.deepEqual(core.door, full.door);
  }
});

test('landmark detail is deterministic, including its colour', () => {
  for (const landmark of landmarks) {
    const a = landmarkLightingPlan(landmark);
    const b = landmarkLightingPlan(landmark);
    assert.deepEqual(a, b);
    assert.equal(a.color, landmark.color);
  }
});
