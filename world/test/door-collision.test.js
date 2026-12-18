import test from 'node:test';
import assert from 'node:assert/strict';
import { doorLeafFootprint, doorPanels, doorBlocksPoint, normaliseDoorOpen, DOOR_SOLID_BELOW } from '../src/world/game/door-collision.js';
import { stepFoot, buildSurfaceIndex } from '../src/world/game/foot-physics.js';

const door = {
  id: 'venue-exit',
  hingeX: -1.6,
  hingeZ: 0,
  width: 3.2,
  thickness: 0.18,
  heading: 0,
  open: 0,
};

test('a shut leaf fills the opening and an open leaf clears it', () => {
  const shut = doorLeafFootprint(door);
  assert.ok(shut.minX < 0 && shut.maxX > 0, 'shut leaf spans the opening');
  assert.ok(Math.abs(shut.maxZ - shut.minZ) < 0.2, 'shut leaf is thin');

  const open = doorLeafFootprint({ ...door, open: 1 });
  // Swung 99°, the leaf runs away from the opening: its x span collapses.
  assert.ok(Math.abs(open.maxX - open.minX) < 1.2, `open leaf still spans x ${open.minX}..${open.maxX}`);
  assert.ok(open.maxZ - open.minZ > 2, 'open leaf lies along the wall');
  assert.equal(doorBlocksPoint({ ...door, open: 1 }, 0, 0), false);
  assert.equal(doorBlocksPoint(door, 0, 0), true);
});

test('half-open doors stay solid until they clear the opening', () => {
  const half = doorLeafFootprint({ ...door, open: DOOR_SOLID_BELOW - 0.01 });
  assert.ok(half.maxX - half.minX > 2.5, 'still across the doorway');
  assert.equal(doorPanels([{ ...door, open: DOOR_SOLID_BELOW - 0.01 }]).length, 1);
  assert.equal(doorPanels([{ ...door, open: DOOR_SOLID_BELOW + 0.01 }]).length, 0);
});

test('the foot solver cannot walk through a closed door and can walk through an open one', () => {
  const surfaces = buildSurfaceIndex([{ minX: -10, maxX: 10, minZ: -10, maxZ: 10, top: 0, kind: 'floor' }]);
  const wall = [
    { minX: -8, maxX: -1.6, minZ: -0.1, maxZ: 0.1, minY: 0, maxY: 3 },
    { minX: 1.6, maxX: 8, minZ: -0.1, maxZ: 0.1, minY: 0, maxY: 3 },
  ];
  const shut = [...wall, ...doorPanels([door])];
  let state = { x: 0, y: 0, z: -2, vy: 0, grounded: true };
  for (let i = 0; i < 90; i += 1) {
    state = stepFoot(state, { dirX: 0, dirZ: 1, speed: 2.4 }, { surfaces, colliders: shut }, 1 / 60);
  }
  assert.ok(state.z < 0, `walked through a shut door to z=${state.z}`);

  const open = [...wall, ...doorPanels([{ ...door, open: 1 }])];
  let through = { x: 0, y: 0, z: -2, vy: 0, grounded: true };
  for (let i = 0; i < 120; i += 1) {
    through = stepFoot(through, { dirX: 0, dirZ: 1, speed: 2.4 }, { surfaces, colliders: open }, 1 / 60);
  }
  assert.ok(through.z > 1.5, `open door still blocked the walker at z=${through.z}`);
});

test('door open state normalises booleans and clamps numbers', () => {
  assert.equal(normaliseDoorOpen(true), 1);
  assert.equal(normaliseDoorOpen(false), 0);
  assert.equal(normaliseDoorOpen(2), 1);
  assert.equal(normaliseDoorOpen(-3), 0);
  assert.equal(normaliseDoorOpen('0.5'), 0.5);
});
