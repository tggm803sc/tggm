import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';
import { resolveVehicleFootprint } from '../src/world/driving.js';
import { TOWN_EXIT } from '../src/world/life/neighborhood.js';

const block = buildNeighbourhood({ settings: { quality: 'low' } });
block.root.updateMatrixWorld(true);
const market = block.homeAnchors.find(({ id }) => id === 'market');
const marketDoor = block.doors.find(({ id }) => id === 'chester-market-entry');

test('the signed main-street market can be walked into and left through its real door', () => {
  assert.ok(marketDoor?.group.isGroup);
  assert.ok(block.root.getObjectByName('chester-sign-chester-market'));
  assert.ok(block.root.getObjectByName('chester-market-front-glass-left'));
  const start = { x: market.x, z: 16.70, y: 0 };
  const dz = market.z - start.z;
  const closed = moveCapsule(start, 0, dz, [...block.colliders, ...doorPanels([{ ...marketDoor, open: 0 }])]);
  assert.ok(closed.blockedZ && closed.z < 17.5);
  const open = moveCapsule(start, 0, dz, [...block.colliders, ...doorPanels([{ ...marketDoor, open: 1 }])]);
  assert.ok(!open.blocked && Math.abs(open.z - market.z) < 0.001);
  assert.ok(!moveCapsule({ ...open, y: 0 }, 0, -dz, block.colliders).blocked);
  assert.ok(moveCapsule({ ...start, x: 15 }, 0, dz, block.colliders).blockedZ, 'glazing is solid');
});

test('stocked checkout and clerk stay inside the dry footprint without overlap with the neighbor', () => {
  const roof = block.weatherExclusions.find(({ id }) => id === 'chester-market');
  const box = new Box3().setFromObject(block.root.getObjectByName('chester-market-roof'));
  assert.ok(roof?.maxY + 1e-6 >= box.max.y);
  assert.ok(roof.minX < market.x && roof.maxX > market.x && roof.minZ < market.z && roof.maxZ > market.z);
  const checked = block.npcs.find(({ id }) => id === 'chester-market-clerk');
  assert.ok(checked && checked.position.z > market.z);
  assert.equal(blockedByCapsule(block.colliders, checked.position.x, checked.position.z, 0), null);
  assert.equal(blockedByCapsule(block.colliders, market.x, market.z, 0), null);
  assert.ok(block.root.getObjectByName('chester-market-stock-0')?.isInstancedMesh);
  const houses = block.colliders.filter(({ tag }) => tag === 'house');
  assert.ok(houses.every((house) => !(roof.minX < house.maxX && roof.maxX > house.minX && roof.minZ < house.maxZ && roof.maxZ > house.minZ)));
});

test('rear parking has rendered pavement, and East 7th can reach it without moving the interstate gate', () => {
  assert.equal(block.exitRoute, TOWN_EXIT);
  const road = block.map.roads.find(({ label }) => label === 'Market parking access');
  const pave = new Box3().setFromObject(block.root.getObjectByName('chester-market-parking-access'));
  assert.ok(pave.min.x <= road.from.x && pave.max.x >= road.to.x);
  for (let x = road.from.x; x <= road.to.x; x += 0.5) {
    const z = road.from.z;
    const found = resolveVehicleFootprint({ x, z, heading: Math.PI / 2, speed: 4 }, block.colliders);
    assert.ok(Math.hypot(found.x - x, found.z - z) < 1e-6, 'blocked at ' + x);
  }
});

