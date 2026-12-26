import test from 'node:test';
import assert from 'node:assert/strict';
import { VENUES } from '../src/world/venues.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { crossedDoorExit } from '../src/world/game/door-exits.js';

for (const id of ['east-lofts','east-tower','west-annex']) {
  test(`${id}: unstaffed authored room enters and has a clear return door`, () => {
    const venue = VENUES.find(v => v.id === id);
    assert.equal(venue.npc, null);
    const room = buildInterior(venue, {settings:{dynamicLights:0}});
    assert.equal(room.root.name, `scene-${id}`);
    assert.equal(room.venue, venue);
    assert.deepEqual(room.npcs, []);
    assert.deepEqual(room.spawn, venue.spawn);
    const {x,z}=room.spawn;
    assert.ok(x > room.bounds.minX && x < room.bounds.maxX && z > room.bounds.minZ && z < room.bounds.maxZ);
    assert.equal(room.doorExit.from, `scene-venue-${id}`);
    assert.equal(crossedDoorExit(room.doorExit, room.spawn), false);
    assert.equal(crossedDoorExit(room.doorExit, {x:0,z:venue.exit.z}), true);
    assert.equal(crossedDoorExit(room.doorExit, {x:0,z:venue.exit.z}, 'vehicle'), false);
    assert.ok(!room.colliders.some(c => c.minX < .42 && c.maxX > -.42 &&
      c.minZ <= venue.exit.z && c.maxZ >= venue.exit.z), 'doorway obstructed');
    assert.ok(room.rings.exit && room.rings.activity);
  });
}
