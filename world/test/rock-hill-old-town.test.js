import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { OLD_TOWN_ROCK_HILL as town } from '../src/world/game/rock-hill-old-town.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';

const corridor = buildCorridor({ settings: { detail: 'low', mobile: true, dynamicLights: 0 } });
const staticColliders = corridor.colliders.filter(c => c.tag !== 'traffic');
const geometry = { surfaces: buildSurfaceIndex(corridor.grounds), colliders: staticColliders, bounds: corridor.bounds };

test('Old Town connects to Exit 82 without narrowing the northbound ramp or parking apron', () => {
  const lane = corridor.map.roads.find(road => road.label === town.road.label);
  assert.deepEqual(lane, town.road);
  const paved = corridor.grounds.find(g => g.tag === 'old-town-east-main-pavement');
  for (let x = -42; x > -85; x -= 0.25) {
    assert.ok(paved.minX <= x && x <= paved.maxX);
    for (const direction of [-1, 1]) {
      const z = lane.from.z + direction * 1.15;
      const moved = resolveVehicleFootprint({ x, z, heading: direction * Math.PI / 2, speed: 4 }, staticColliders, { radius: 1.1, halfLength: 1.3 });
      assert.ok(Math.hypot(x - moved.x, z - moved.z) < .015, 'civic street must stay clear in both directions');
    }
  }
  assert.ok(corridor.homeAnchors.some(a => a.id === 'fuel-stop'));
  assert.equal(corridor.map.roads.filter(r => r.label === 'Rock Hill Fuel & Go').length, 5);
});

test('Jordan can walk through the crosswalk to public park and back without climbing a curb or structure', () => {
  let foot = { x: -69.4, z: 626.2, y: .073, grounded: true, vy: 0 };
  const route = [
    { x: -76.1, z: 625.35 }, { x: -76.1, z: 617.7 },
    { x: -80.6, z: 617.7 }, { x: -76.1, z: 617.7 },
    { x: -76.1, z: 628.2 }, { x: -76.1, z: 625.35 }, { x: -69.4, z: 626.2 },
  ];
  for (const target of route) {
    for (let i = 0; i < 460; i++) {
      const dx = target.x - foot.x, dz = target.z - foot.z, m = Math.hypot(dx, dz);
      if (m < .09) break;
      foot = stepFoot(foot, { dirX: dx / m, dirZ: dz / m, speed: 2.5 }, geometry, 1 / 60);
    }
    assert.ok(Math.hypot(foot.x - target.x, foot.z - target.z) < .11, JSON.stringify({ target, foot }));
  }
  assert.ok(corridor.map.zones.some(zone => zone.label === 'Fountain Park'));
  assert.ok(corridor.map.buildings.some(b => b.label === 'U.S. Post Office and Courthouse'));
});
