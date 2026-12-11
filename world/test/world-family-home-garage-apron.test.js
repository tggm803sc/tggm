import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { DOOR_SOLID_BELOW, doorLeafFootprint, doorPanels } from '../src/world/game/door-collision.js';
import { FOOT, buildSurfaceIndex, groundAt, moveCapsule } from '../src/world/game/foot-physics.js';

test('the working carriage doors open onto a grounded apron with a safe return', () => {
  const h = buildFamilyHome({settings:{dynamicLights:0}});
  const leaves = h.doors.filter(d => d.id.startsWith('chester-garage-carriage-'));
  assert.equal(leaves.length, 2);
  assert.ok(leaves.every(d => d.open === 0));
  const hall = {x:12,y:0,z:4.5};
  assert.ok(moveCapsule(hall,0,2.5,[...h.colliders,...doorPanels(leaves)]).blocked);
  const atRelease = leaves.map(d => doorLeafFootprint({...d,open:DOOR_SOLID_BELOW}));
  assert.ok(atRelease[1].minX - atRelease[0].maxX > FOOT.radius * 2, 'rendered leaves clear the player when collision lets go');
  for (const d of leaves) d.setOpen(1);
  const clear = [...h.colliders,...doorPanels(leaves.map(d => ({...d,open:1})))];
  const outside = moveCapsule(hall,0,2.5,clear);
  assert.ok(outside.z > 6.95 && !outside.blocked);
  assert.equal(groundAt(buildSurfaceIndex(h.grounds),outside.x,outside.z,{feetY:0})?.surface?.tag,'garage-apron');
  assert.ok(moveCapsule({...outside,y:0},0,-2.5,clear).z < 4.55);
  // The south fence now holds a vehicle gate: the drive is open, the fence
  // either side of it still stops a walker who leaves the apron.
  const throughGate = moveCapsule({...outside,y:0},0,3,clear);
  assert.ok(!throughGate.blocked && throughGate.z > 9.9, 'the gate opens onto the drive');
  assert.ok(moveCapsule({x:9.6,y:0,z:8.0},0,2.5,clear).blocked,'west fence still stops a walker');
  assert.ok(moveCapsule({x:14.35,y:0,z:8.0},0,2.5,clear).blocked,'east fence still stops a walker');
  assert.ok(moveCapsule({x:10.25,y:0,z:7.6},-2,0,clear).blocked,'west edge is protected');
  assert.equal(h.doorExit.to,'scene-neighborhood','only the front door changes scenes');
});
