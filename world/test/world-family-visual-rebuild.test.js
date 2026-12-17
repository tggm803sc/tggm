import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';
import { residentialAppearance } from '../src/world/reality/residential-finishes.js';

test('Chester rooms have distinct metre-scaled finishes and preserve local floor contact maps', () => {
  const { root } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const find = (room) => root.getObjectByName('floor-' + room);
  const bedroom = find('bedroom'), living = find('living'), kitchen = find('kitchen');
  for (const [floor, finish] of [[bedroom, 'carpet'], [living, 'oak'], [kitchen, 'kitchen-tile']]) {
    assert.equal(floor.material.map.name, `chester-floor-${finish}`);
    assert.ok(floor.material.map.generateMipmaps);
    assert.ok(floor.material.aoMap && floor.geometry.attributes.uv1);
    const uv = floor.geometry.attributes.uv;
    assert.ok(Math.abs(uv.getX(1) - uv.getX(0)) > 2, 'finish repeats by metres instead of stretching one swatch');
  }
  const kitchenData = kitchen.material.map.image.data;
  assert.ok(kitchenData[0] < kitchenData[(256 * 8 + 8) * 4], 'recessed grout is visibly darker than tile');
  assert.notEqual(bedroom.material.map, living.material.map);
  assert.notEqual(kitchen.material.map, find('bathroom').material.map);
});

test('bedroom glazing is a real sightline but the walking collider remains continuous', () => {
  const { root, colliders } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  root.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(new THREE.Vector3(-6.4, 1.74, -6.70),
    new THREE.Vector3(0, 0, -1), 0, 0.8);
  const nearest = ray.intersectObject(root, true);
  assert.ok(nearest.some(({ object }) => object.name === 'chester-glazing'));
  assert.ok(nearest.every(({ object }) => object.material.transparent),
    'no opaque wall or false outdoor picture interrupts the opening');
  assert.equal(blockedByCapsule(colliders, -6.4, -7.07, 0)?.tag, 'wall');
});

test('sectional chaise has real floor collision with a clear hall approach', () => {
  const { root, colliders } = buildFamilyHome({ settings: { dynamicLights: 0 } });
  const prop = root.getObjectByName('sofa-chaise-cushion');
  assert.ok(prop?.userData?.mergedBounds || prop?.isMesh);
  assert.equal(blockedByCapsule(colliders, -8.08, 5.57, 0)?.tag, 'sofa-chaise');
  assert.equal(moveCapsule({ x: -1.6, y: 0, z: 2.23 }, 0, 3.13, colliders).blocked, false);
  assert.equal(moveCapsule({ x: 2.35, y: 0, z: 5.58 }, 1.70, 0, colliders).blocked, false);
});

test('framed family and concert prints have distinct image content and low-quality lights can be disabled', () => {
  const family = residentialAppearance('picture', 'family');
  const studio = residentialAppearance('picture', 'studio');
  assert.notDeepEqual(family, studio);
  const painted = (data) => new Set(data.filter((_, i) => i % 4 === 0)).size;
  assert.ok(painted(family) > 90);
  assert.ok(painted(studio) > 65);
  const withLights = buildFamilyHome();
  const withoutLights = buildFamilyHome({ settings: { dynamicLights: 0 } });
  assert.ok(withLights.root.getObjectByName('family-living-floor-lamp')?.isPointLight);
  assert.equal(withoutLights.root.getObjectByName('family-living-floor-lamp'), undefined);
  assert.ok(withoutLights.batching.after <= 185, 'static scene remains within existing mobile budget');
});
