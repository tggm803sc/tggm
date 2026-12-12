import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { addRichburgRestroom, RICHBURG_RESTROOMS } from '../src/world/game/corridor-restroom.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { batchStaticScene } from '../src/world/game/static-batch.js';

const corridor = buildCorridor({ settings: { mobile: true, detail: 'low', dynamicLights: 0 } });

test('both Richburg restrooms are mapped and step-free from the parking pavement to the fixtures', () => {
  for (const restroom of RICHBURG_RESTROOMS) {
    const { id, x, z, direction, label } = restroom;
    const tag = 'richburg-' + id + '-restroom';
    assert.ok(corridor.map.zones.some((zone) => zone.label === label));
    assert.ok(corridor.map.buildings.some((building) => building.label === label));
    for (const item of ['approach','floor','sign','sink','toilet']) {
      assert.ok(corridor.root.getObjectByName(tag + '-' + item)?.isMesh, item);
    }
    const contains = (g, xx, zz) => xx >= g.minX && xx <= g.maxX && zz >= g.minZ && zz <= g.maxZ;
    const desiredParking = id === 'north' ? 'richburg-parking' : 'richburg-south-parking';
    let previous = 0.06;
    for (let step = 0; step <= 45; step += 1) {
      const u = -2.75 + step * 0.25;
      const xx = x + direction * u;
      const levels = corridor.grounds.filter((g) => contains(g, xx, z) &&
        (g.tag === desiredParking || g.tag.startsWith(tag)));
      assert.ok(levels.length, 'there is supported ground');
      const top = Math.max(...levels.map((g) => g.top));
      assert.ok(Math.abs(top - previous) <= 0.02, 'threshold does not have a large step');
      previous = top;
      for (const offset of [-0.35, 0, 0.35]) {
        assert.equal(blockedByCapsule(corridor.colliders, xx, z + offset, top), null, 'foot capsule can enter and get to fixtures');
      }
    }
    assert.equal(previous, 0.11);
    assert.equal(blockedByCapsule(corridor.colliders, x + direction * 3.5, z - 2.04, 0.11)?.tag,
      tag + '-privacy-screen');
    assert.equal(blockedByCapsule(corridor.colliders, x + direction * 8.9, z - 2.45, 0.11)?.tag,
      tag + '-toilet');
  }
});

test('paired bathrooms batch to a bounded number of meshes with no dynamic lights added', () => {
  const root = new Group();
  for (const restroom of RICHBURG_RESTROOMS) addRichburgRestroom(root, [], [], restroom);
  const counts = batchStaticScene(root);
  assert.ok(counts.before > 50);
  assert.ok(counts.after <= 18, 'paired static facilities use at most 18 authored meshes');
  let lights = 0;
  root.traverse((child) => { if (child.isLight) lights++; });
  assert.equal(lights, 0);
});
