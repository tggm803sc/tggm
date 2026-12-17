import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

const corridor = buildCorridor({ settings: { mobile: true, detail: 'low', dynamicLights: 0 } });
corridor.root.updateMatrixWorld(true);
const fixed = corridor.colliders.filter((c) => c.tag !== 'traffic');

test('paired Richburg service roads diverge and merge with their own carriageway, never crossing the median', () => {
  const rails = corridor.root.children.filter((node) => node.name === 'i77-guardrail-beam')
    .map((mesh) => new Box3().setFromObject(mesh));
  const configs = [
    { label: 'Richburg Rest Area', travel: 1, prefix: 'i77-richburg-deck-', minX: -42, maxX: 5 },
    { label: 'Richburg Southbound Rest Area', travel: -1, prefix: 'i77-richburg-south-deck-', minX: 19, maxX: 62 },
  ];
  for (const cfg of configs) {
    const roads = corridor.map.roads.filter((road) => road.label === cfg.label);
    assert.ok(roads.length >= 6);
    assert.ok(corridor.map.zones.some((zone) => zone.label === cfg.label));
    for (const [i, { from, to }] of roads.entries()) {
      assert.equal(Math.sign(to.z - from.z), cfg.travel, 'entry and rejoin preserve driving direction');
      if (i > 0) assert.deepEqual(from, roads[i - 1].to);
      const mesh = corridor.root.getObjectByName(cfg.prefix + (i + 1));
      assert.ok(mesh?.isMesh);
      const heading = Math.atan2(to.x - from.x, to.z - from.z);
      for (let j = 0; j <= 20; j += 1) {
        for (const lateral of [-0.85, 0, 0.85]) {
          const x = from.x + (to.x - from.x) * j / 20 + lateral * Math.cos(heading);
          const z = from.z + (to.z - from.z) * j / 20 - lateral * Math.sin(heading);
          assert.ok(x >= cfg.minX && x <= cfg.maxX);
          const p = mesh.worldToLocal(mesh.position.clone().set(x, mesh.position.y, z));
          assert.ok(Math.abs(p.x) + 1.15 < mesh.geometry.parameters.width / 2, 'deck covers vehicle width');
          assert.ok(Math.abs(p.z) <= mesh.geometry.parameters.depth / 2, 'covered join');
          const moved = resolveVehicleFootprint({ x, z, heading, speed: 10 }, fixed, { radius: 1.15, halfLength: 1.3 });
          assert.ok(Math.hypot(moved.x - x, moved.z - z) < 1e-4, 'driver is clear of all fixed colliders');
          assert.equal(rails.some((r) => x + 1.3 > r.min.x && x - 1.3 < r.max.x
            && z + 1.3 > r.min.z && z - 1.3 < r.max.z), false, 'driver is clear of visible rails');
        }
      }
    }
  }
});

test('southbound signs face the travel route and parking opens into a walkable shelter', () => {
  const lot = corridor.root.getObjectByName('richburg-south-parking');
  const walk = corridor.root.getObjectByName('richburg-south-parking-to-shelter');
  const shelter = corridor.root.getObjectByName('richburg-south-shelter-floor');
  const enter = corridor.root.getObjectByName('richburg-south-entry-sign');
  const rejoin = corridor.root.getObjectByName('richburg-south-rejoin-sign');
  assert.ok(lot && walk && shelter && enter && rejoin);
  assert.match(enter.userData.tggSignText, /^RICHBURG SOUTH\nREST AREA/);
  assert.match(rejoin.userData.tggSignText, /^I-77 SOUTH\nCHESTER/);
  const bounds = new Box3().setFromObject(walk);
  assert.ok(bounds.intersectsBox(new Box3().setFromObject(lot)));
  assert.ok(bounds.intersectsBox(new Box3().setFromObject(shelter)));
  for (let x = 59; x < 79.5; x += 0.25) {
    assert.equal(blockedByCapsule(fixed, x, 325, 0.12), null);
  }
  assert.equal(blockedByCapsule(fixed, 67.3, 321.3, 0.12)?.tag, 'richburg-south-wall');
});

