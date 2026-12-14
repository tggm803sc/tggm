import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCorridor } from '../src/world/game/corridor-scene.js';
import { applyCorridorLayout } from '../src/world/game/beta-corridor-layout.js';

test('building placement and road sketches apply and clear without changing the drivable corridor', () => {
  const c = buildCorridor();
  const original = JSON.stringify({ colliders: c.colliders, roads: c.map.roads, spawn: c.spawn });
  const layout = {
    building: { x: -72, z: 600, finish: 'brick' },
    road: { x1: -28, z1: 507, x2: -47, z2: 550 },
  };
  assert.deepEqual(applyCorridorLayout(c.root, layout), layout);
  const mesh = c.root.getObjectByName('beta-layout-building');
  assert.deepEqual([mesh.position.x, mesh.position.z], [-72, 600]);
  const sketch = c.root.getObjectByName('beta-layout-road-sketch');
  assert.ok(sketch.geometry.parameters.depth > 40);
  assert.equal(applyCorridorLayout(c.root, { ...layout, building: { ...layout.building, x: 600 } }), null);
  assert.equal(c.root.getObjectByName('beta-layout-building'), mesh);
  const moved = { ...layout, building: { x: -70, z: 610, finish: 'concrete' } };
  assert.deepEqual(applyCorridorLayout(c.root, moved), moved);
  assert.equal(c.root.getObjectByName('beta-layout-building').position.z, 610);
  assert.ok(applyCorridorLayout(c.root, { building: null, road: null }));
  assert.equal(c.root.getObjectByName('beta-corridor-layout'), undefined);
  assert.equal(JSON.stringify({ colliders: c.colliders, roads: c.map.roads, spawn: c.spawn }), original);
});
