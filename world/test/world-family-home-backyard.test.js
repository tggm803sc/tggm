import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { doorPanels } from '../src/world/game/door-collision.js';
import { buildSurfaceIndex, groundAt, moveCapsule } from '../src/world/game/foot-physics.js';

test('rear hall door connects a solid fenced backyard without changing the Chester exit', () => {
  const home = buildFamilyHome({settings:{dynamicLights:0}});
  const rear = home.doors.find(d => d.id === 'chester-backyard');
  assert.equal(rear.open, 0);
  const inside = {x:0,y:0,z:-6.4};
  assert.ok(moveCapsule(inside,0,-1.8,[...home.colliders,...doorPanels([rear])]).blocked,'closed door blocks at the hinge line');
  rear.setOpen(1);
  const open = [...home.colliders,...doorPanels([{...rear,open:1}])];
  const outside = moveCapsule(inside,0,-1.8,open);
  assert.ok(outside.z < -8.1 && !outside.blocked,'walk out to the patio');
  assert.ok(moveCapsule({x:0,y:0.12,z:outside.z},0,1.8,open).z > -6.5,'walk back inside');
  assert.ok(moveCapsule({x:0,y:0.02,z:-11},0,-2,open).blocked,'rear fence prevents leaving the map');
  assert.equal(groundAt(buildSurfaceIndex(home.grounds),0,-8.2,{feetY:0}).surface.tag,'backyard-patio');
  assert.equal(home.doorExit.to,'scene-neighborhood');
  assert.equal(home.doorExit.event,'home-leave');
  assert.ok(home.map.zones.some(z => z.label==='Backyard patio'));
});
