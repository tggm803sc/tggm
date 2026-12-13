import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments, apartmentTvWithinReach, toggleApartmentTv } from '../src/world/game/apartment-scene.js';

test('Unit 2B TV can be operated from clear floor only in front of the console', () => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });
  for (const [x, z] of [[7.36, 3.66], [7.19, 3.35], [7.53, 3.35], [7.19, 3.97], [7.53, 3.97]]) {
    assert.equal(apartmentTvWithinReach({ x, z }), true);
    const radius = 0.42;
    assert.equal(scene.colliders.some(c => x + radius > c.minX && x - radius < c.maxX &&
      z + radius > c.minZ && z - radius < c.maxZ), false, 'reachable without entering a furniture collider');
  }
  for (const [x, z] of [[6.40, 4.6], [8.6, 3.5], [7.48, 8.1], [6, 4.6]]) {
    assert.equal(apartmentTvWithinReach({ x, z }), false);
  }
});

test('Unit 2B toggles only its existing real screen and starts dark in a new scene', () => {
  const scene = buildApartments({ settings: { dynamicLights: 0 } });
  const screen = scene.root.getObjectByName('apartment-television-screen');
  assert.ok(screen.isMesh);
  assert.equal(screen.material.color.getHexString(), '20323c');
  assert.equal(toggleApartmentTv(screen), true);
  assert.equal(screen.material.color.getHexString(), '75a8c7');
  assert.equal(toggleApartmentTv(screen), false);
  assert.equal(screen.material.color.getHexString(), '20323c');
  assert.equal(toggleApartmentTv(null), null);
  assert.equal(toggleApartmentTv(scene.root.getObjectByName('apartment-television')), null);
});
