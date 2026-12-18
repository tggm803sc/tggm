/**
 * The universal door contract.
 *
 * Two kinds of `exit` used to share a name: a venue's exit is a point with a
 * radius that raises an E prompt, while a building's doorway is a line the body
 * walks through. The session read the venue point as a line, so the contract is
 * now discriminated (`doorExit`) and every building that hands the player to a
 * street declares one: the family home, every standard venue and Studio 808.
 */
import { chesterToFamily } from '../src/world/life/chester-property-layout.js';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';
import { VENUES } from '../src/world/venues.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildStudio } from '../src/world/game/studio.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { resolveFootCamera } from '../src/world/game/foot-camera.js';
import {
  crossedDoorExit,
  defineDoorExit,
  doorExitWidth,
  isDoorExit,
  validateDoorExit,
} from '../src/world/game/door-exits.js';

const dom = installDom();

function save() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Door Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  return createCareerSave({ profile, now: 20 }).save;
}

const opening = () => defineDoorExit({
  from: 'scene-a',
  to: 'scene-b',
  z: 5,
  minX: -1.3,
  maxX: 1.3,
  spawn: { x: 0, z: 12, heading: Math.PI },
});

test('a venue exit point is not a door, and a door is a line with a width', () => {
  const venueExit = { x: 0, z: 8.1, radius: 2.3 };
  assert.equal(isDoorExit(venueExit), false);
  // The old handler fired on any x once z crossed the line. A line does not.
  assert.equal(crossedDoorExit(venueExit, { x: 4, z: 8.5 }), false);
  const door = opening();
  assert.equal(doorExitWidth(door), 2.6);
  assert.equal(crossedDoorExit(door, { x: 0, z: 4.9 }), false, 'before the threshold');
  assert.equal(crossedDoorExit(door, { x: 0, z: 5.1 }), true, 'through the opening');
  assert.equal(crossedDoorExit(door, { x: 4, z: 5.1 }), false, 'through the wall beside it');
  assert.equal(crossedDoorExit(door, { x: 0, z: 5.1 }, 'drive'), false, 'a car cannot use a door');
});

test('a doorway has to fit the player and land somewhere real', () => {
  assert.deepEqual(validateDoorExit(opening()), []);
  assert.match(validateDoorExit(opening(), { bounds: { minX: -1, maxX: 9, minZ: -7, maxZ: 9 } }).join(), /outside its own scene/);
  assert.match(validateDoorExit(opening(), { targetBounds: { minX: -1, maxX: 1, minZ: 0, maxZ: 4 } }).join(), /outside the target scene/);
  assert.match(validateDoorExit(defineDoorExit({ ...opening(), maxX: -0.5 })).join(), /narrower than the player capsule/);
  assert.match(validateDoorExit(defineDoorExit({ ...opening(), spawn: null })).join(), /no usable spawn/);
  assert.match(validateDoorExit(defineDoorExit({ ...opening(), to: 'scene-a' })).join(), /its own scene/);
  assert.match(validateDoorExit(opening(), { colliders: [{ minX: -2, maxX: 2, minZ: 10, maxZ: 14, maxY: 2.4 }] }).join(), /inside a solid/);
  // A kerb or a rug under the spawn is floor, not an obstruction.
  assert.deepEqual(validateDoorExit(opening(), { colliders: [{ minX: -2, maxX: 2, minZ: 10, maxZ: 14, maxY: 0.2 }] }), []);
});

test('the family home declares a door line clear of the porch roof', () => {
  const home = buildFamilyHome();
  assert.equal(home.exit, undefined, 'the home publishes one kind of exit, not two');
  const town=buildNeighbourhood();
  assert.deepEqual(validateDoorExit(home.doorExit,{bounds:town.bounds,colliders:town.colliders}),[]);
  assert.equal(home.doorExit.to, 'scene-neighborhood');
  assert.equal(home.doorExit.event, 'home-leave');
  const roof = home.cameraBlockers.find((box) => box.tag === 'porch-roof');
  assert.ok(roof, 'the overhang is published to the camera');
  assert.ok(roof.maxY > 2 && roof.maxY < 3, `the roof is a real slab (${roof.maxY})`);
  // The spawn is the front walk beyond the overhang, so the whole chase boom
  // starts in open air instead of inside the roof.
  assert.ok(chesterToFamily(home.doorExit.spawn).z > roof.maxZ, `spawn ${home.doorExit.spawn.z} is clear of ${roof.maxZ}`);
});

test('the porch overhang pulls the lens out instead of swallowing it', () => {
  const home = buildFamilyHome();
  const exit = home.doorExit;
  const boom = 6.4;
  const poseAt = (x, z) => {
    const target = { x, y: 1.25, z };
    return resolveFootCamera({
      target,
      desired: { x: x + boom, y: 2.1, z },
      heading: exit.spawn.heading,
      colliders: home.cameraBlockers,
    });
  };
  const atExit = poseAt(exit.spawn.x, exit.spawn.z);
  assert.equal(atExit.collision.collided, false, 'the exit shot is in open air');
  assert.ok(atExit.collision.boom > 5, `the full boom survives (${atExit.collision.boom})`);
  const underRoof = poseAt(0, 9.2);
  assert.equal(underRoof.collision.collided, true, 'the roof is solid to the camera');
  assert.ok(underRoof.tier === 'eye' || underRoof.collision.boom < 1, 'the lens never sits inside the slab');
});

test('every standard venue and Studio 808 declares a walk-out door', () => {
  const venue = VENUES.find((entry) => entry.exit && entry.kind !== 'crown');
  assert.ok(venue, 'a standard venue exists');
  const room = buildInterior(venue, { settings: { id: 'pc' }, detail: false });
  assert.deepEqual(validateDoorExit(room.doorExit, { bounds: room.bounds }), []);
  assert.equal(room.doorExit.to, 'scene-district');
  assert.equal(room.doorExit.event, 'venue-leave');
  // The E ring is still a ring at the venue's own point; the two contracts
  // coexist without either being read as the other.
  assert.equal(room.exit.z, venue.exit.z);
  assert.ok(room.doorExit.z < room.bounds.maxZ, 'the line is inside the walkable room');

  const studio = buildStudio({ settings: { id: 'pc', dynamicLights: 0 } });
  assert.deepEqual(validateDoorExit(studio.doorExit, { bounds: studio.bounds }), []);
  assert.equal(studio.doorExit.to, 'scene-district');
});

test('walking out of a venue in free roam returns to the street, through the opening only', () => {
  const venue = VENUES.find((entry) => entry.exit && entry.kind !== 'crown');
  const { session } = createHeadlessSession({ dom, save: save() });
  session.start('family-home');
  session.enterScene('scene-district');
  assert.equal(session.debugScene().sceneId, 'scene-district');

  const entered = session.debugEnterVenue(venue.id);
  assert.equal(entered, venue.id, 'the venue loaded');

  // Standing at the venue's old E point but beside the doorway is still inside:
  // the line has a width, unlike the point the session used to read.
  session.debugTeleport(4, 7.8, Math.PI);
  session.debugTick(1 / 60);
  assert.equal(session.debugScene().sceneId, `scene-venue-${venue.id}`, 'the wall beside the door is a wall');

  // Through the opening and the state-preserving exit returns to the street.
  session.debugTeleport(0, 7.6, Math.PI);
  session.debugTick(1 / 60);
  assert.equal(session.debugScene().sceneId, 'scene-district', 'the doorway opens onto the block');
  const foot = session.debugFoot();
  assert.ok(Math.abs(foot.x - venue.entrance.x) < 0.6, `back at the venue front (${foot.x})`);
  assert.ok(Math.abs(foot.z - (venue.entrance.z + 2.2)) < 0.6, `on the pavement outside (${foot.z})`);
});
