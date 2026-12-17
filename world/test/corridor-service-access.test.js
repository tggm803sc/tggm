import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { buildTerrain } from '../src/world/geo/terrain.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';

test('Rock Hill can be reached and left on northbound pavement without crossing the median', () => {
  const corridor = buildCorridor({ settings: { mobile: true, detail: 'low', dynamicLights: 0 } });
  const roads = corridor.map.roads.filter((road) => road.label === 'Rock Hill Fuel & Go');
  assert.equal(roads.length, 5);
  assert.ok(roads[0].from.x > 0 && roads.at(-1).to.x > 0, 'both exits meet the northbound carriageway');
  const fuel = corridor.homeAnchors.find((anchor) => anchor.id === 'fuel-stop');
  const zone = corridor.map.zones.find((entry) => entry.label === 'Fuel & Go');
  assert.ok(fuel && zone);
  assert.deepEqual([fuel.x, fuel.z], [corridor.fuelStop.x, corridor.fuelStop.z]);
  assert.deepEqual([zone.x, zone.z], [fuel.x, fuel.z]);
  assert.ok(roads.some(({ from, to }) => from.x === fuel.x && to.x === fuel.x && from.z <= fuel.z && to.z >= fuel.z));
  corridor.root.updateMatrixWorld(true);
  const paved = (x, z) => corridor.grounds.some((g) => g.tag === 'exit-ramp'
    && x >= g.minX && x <= g.maxX && z >= g.minZ && z <= g.maxZ);
  for (let i = 0; i < roads.length; i += 1) {
    const { from, to } = roads[i];
    if (i) assert.deepEqual(roads[i - 1].to, from);
    const mesh = corridor.root.getObjectByName('i77-rock-hill-deck-' + (i + 1));
    assert.ok(mesh?.isMesh);
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    for (let j = 0; j <= 30; j += 1) {
      const x = from.x + (to.x - from.x) * j / 30;
      const z = from.z + (to.z - from.z) * j / 30;
      const local = mesh.worldToLocal(mesh.position.clone().set(x, mesh.position.y, z));
      assert.ok(Math.abs(local.x) < mesh.geometry.parameters.width / 2);
      assert.ok(Math.abs(local.z) < mesh.geometry.parameters.depth / 2);
      assert.ok(paved(x, z) && x < 13.6, 'service path stays paved and northbound');
      const stationary = corridor.colliders.filter((solid) => solid.tag !== 'traffic');
      const moved = resolveVehicleFootprint({ x, z, heading, speed: 5 }, stationary, { radius: 1.15, halfLength: 1.3 });
      assert.ok(Math.hypot(moved.x - x, moved.z - z) < 0.01, 'static scenery must not block the service lane');
    }
  }
  const studs = corridor.root.getObjectByName('i77-lane-delineators');
  assert.ok(studs?.isInstancedMesh && studs.count <= 108 && studs.material.isMeshBasicMaterial);
});

test('coarse world-space DEM triangles cannot rise into an authored road footprint', () => {
  const heights = Array.from({ length: 81 }, (_, i) => i === 40 ? 0 : 15 + (i % 9) * 3);
  const data = { terrain: { size: 9, mPerCell: 25, min: 0, grid: heights } };
  const rect = { minX: 14, maxX: 22, minZ: -43, maxZ: 57 };
  const terrain = buildTerrain(data, {
    quality: 'low', radius: 120, transform: { x: 16, z: 4, rotation: 0.31, scale: 1.1 }, flattenWorld: [rect],
  });
  const mesh = terrain.group.getObjectByName('terrain-surface');
  const pos = mesh.geometry.attributes.position;
  const ix = mesh.geometry.index;
  let relevant = 0;
  for (let i = 0; i < ix.count; i += 3) {
    const ids = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
    const xs = ids.map((k) => pos.getX(k));
    const zs = ids.map((k) => pos.getZ(k));
    if (Math.max(...xs) < rect.minX || Math.min(...xs) > rect.maxX ||
      Math.max(...zs) < rect.minZ || Math.min(...zs) > rect.maxZ) continue;
    relevant += 1;
    for (const k of ids) assert.equal(pos.getY(k), 0);
  }
  assert.ok(relevant > 0);
  assert.ok(Array.from({ length: pos.count }, (_, i) => pos.getY(i)).some((y) => y > 0), 'unrelated landscape retains relief');
  terrain.dispose();
});
