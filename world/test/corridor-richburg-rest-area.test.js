import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

const corridor = buildCorridor({ settings: { mobile: true, detail: 'low', dynamicLights: 0 } });
corridor.root.updateMatrixWorld(true);
const fixed = corridor.colliders.filter((c) => c.tag !== 'traffic');

test('Richburg has clear paved northbound off-ramp, parking aisle and re-entry', () => {
  const label = 'Richburg Rest Area';
  const roads = corridor.map.roads.filter((road) => road.label === label);
  assert.equal(roads.length, 7);
  assert.ok(roads[0].from.x > 0 && roads.at(-1).to.x > 0);
  assert.ok(roads.at(-1).to.z < corridor.map.roads.find((road) => road.label === 'Rock Hill Fuel & Go').from.z);
  const rails = corridor.root.children.filter((node) => node.name === 'i77-guardrail-beam')
    .map((mesh) => new Box3().setFromObject(mesh));
  for (const [i, { from, to }] of roads.entries()) {
    if (i) assert.deepEqual(roads[i - 1].to, from);
    const deck = corridor.root.getObjectByName('i77-richburg-deck-' + (i + 1));
    assert.ok(deck?.isMesh);
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    for (let j = 0; j <= 24; j += 1) {
      const x = from.x + (to.x - from.x) * j / 24;
      const z = from.z + (to.z - from.z) * j / 24;
      const p = deck.worldToLocal(deck.position.clone().set(x, deck.position.y, z));
      assert.ok(Math.abs(p.x) < deck.geometry.parameters.width / 2);
      assert.ok(Math.abs(p.z) < deck.geometry.parameters.depth / 2);
      assert.ok(corridor.grounds.some((g) => g.tag === 'richburg-ramp'
        && x >= g.minX && x <= g.maxX && z >= g.minZ && z <= g.maxZ));
      assert.equal(rails.some((r) => x + 1.15 > r.min.x && x - 1.15 < r.max.x
        && z + 1.3 > r.min.z && z - 1.3 < r.max.z), false, 'route must not visibly cross a rail');
      const state = resolveVehicleFootprint({ x, z, heading, speed: 5 }, fixed, { radius: 1.15, halfLength: 1.3 });
      assert.ok(Math.hypot(state.x - x, state.z - z) < 1e-4, 'route must not be wedged by scene collisions');
    }
  }
  assert.ok(corridor.map.zones.find((zone) => zone.label === label));
  assert.ok(corridor.root.getObjectByName('corridor-sign-richburg-rest-area-'));
});

test('the parking bay and shelter are joined by walkable pavement; walls are solid', () => {
  const path = corridor.root.getObjectByName('richburg-parking-to-shelter');
  const floor = corridor.root.getObjectByName('richburg-shelter-floor');
  const lot = corridor.root.getObjectByName('richburg-parking-forecourt');
  assert.ok(path && floor && lot);
  const pathBox = new Box3().setFromObject(path);
  const floorBox = new Box3().setFromObject(floor);
  const lotBox = new Box3().setFromObject(lot);
  assert.ok(pathBox.intersectsBox(floorBox) && pathBox.intersectsBox(lotBox));
  for (let x = -39; x >= -53; x -= 0.3) {
    assert.equal(blockedByCapsule(fixed, x, 312, 0.1), null, 'open shelter entry');
  }
  assert.equal(blockedByCapsule(fixed, -47.4, 308.4, 0.1)?.tag, 'richburg-shelter-wall');
});

