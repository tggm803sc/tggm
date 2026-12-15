/**
 * The on-foot camera rig, tested as a pure function.
 *
 * The eye tier exists because a QA walk backed the player into a storefront and
 * the shoulder rig put the lens ten centimetres behind their head, so they
 * vanished from the frame. Found by playing, not by testing. These cases pin the
 * three tiers, the hysteresis between them, and the reason the eye tier is a
 * different rig rather than a shorter boom.
 *
 * The player faces +z at heading 0, so the boom trails to -z and the rig aims
 * ahead at +z.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCameraCollision } from '../src/world/game/vehicle-camera.js';

import {
  constrainIndoorFootLens,
  findFootCameraRoom,
  EYE_AIM,
  EYE_RIG_BOOM,
  MIN_FOOT_BOOM,
  SHOULDER_AIM,
  SHOULDER_RELEASE,
  resolveFootCamera,
  wallBehind,
} from '../src/world/game/foot-camera.js';

const TARGET = { x: 0, y: 1.25, z: 0 };
const HEADING = 0;
const DESIRED = { x: 0, y: 2.6, z: -5.8 };

const run = (colliders = [], shoulder = false, target = TARGET, side = 0) => resolveFootCamera({
  target,
  desired: { x: target.x, y: DESIRED.y, z: target.z + DESIRED.z },
  heading: HEADING,
  colliders,
  shoulder,
  side,
});

/** The boom a wall at `meters` behind the player leaves, for choosing fixtures. */
const boomAt = (meters) => Math.abs(resolveCameraCollision(TARGET, DESIRED, [wallBehind(TARGET, HEADING, meters)]).z);

test('a parked car with maxY does not collapse the boom like a wall', () => {
  const car = { ...wallBehind(TARGET, HEADING, 0.8, { halfWidth: 1.2 }), maxY: 1.45, tag: 'vehicle' };
  const rig = run([car]);
  assert.equal(rig.collision.collided, false, 'the camera clears a low car');
  assert.equal(rig.collision.boom, 5.8);
  assert.equal(rig.tier, 'boom');
  // The same footprint at wall height still blocks.
  const wall = { ...wallBehind(TARGET, HEADING, 0.8), maxY: 4 };
  assert.equal(run([wall]).collision.collided, true);
});

test('open street: the boom is used untouched', () => {
  const rig = run();
  assert.equal(rig.tier, 'boom');
  assert.equal(rig.collision.collided, false);
  assert.equal(rig.collision.fallback, null);
  assert.equal(rig.collision.boom, 5.8);
  assert.deepEqual(rig.position, DESIRED);
  assert.equal(rig.hideBody, false);
});

test('a wall far enough back keeps the normal rig and only shortens the boom', () => {
  // Far enough that the boom is still past the release line.
  const meters = 3.5;
  assert.ok(boomAt(meters) > MIN_FOOT_BOOM * SHOULDER_RELEASE, `boom ${boomAt(meters)}`);
  const rig = run([wallBehind(TARGET, HEADING, meters)]);
  assert.equal(rig.collision.collided, true);
  assert.equal(rig.tier, 'boom');
  assert.equal(rig.collision.fallback, null);
  assert.ok(rig.collision.boom > MIN_FOOT_BOOM, `boom ${rig.collision.boom}`);
  assert.ok(rig.collision.boom < meters, 'the lens stops in front of the wall');
  assert.equal(rig.aim.y, TARGET.y, 'the boom tier still looks at the player');
  assert.equal(rig.aim.z, TARGET.z);
});

test('a wall inside the minimum boom switches to the shoulder rig', () => {
  const meters = 2.0;
  assert.ok(boomAt(meters) < MIN_FOOT_BOOM, `boom ${boomAt(meters)}`);
  const rig = run([wallBehind(TARGET, HEADING, meters)]);
  assert.equal(rig.tier, 'shoulder');
  assert.equal(rig.collision.fallback, 'shoulder');
  assert.equal(rig.position.y, TARGET.y + 0.7);
  assert.equal(rig.aim.z, TARGET.z + SHOULDER_AIM);
  assert.ok(rig.aim.y < TARGET.y, 'keep the lower body in frame');
  assert.equal(rig.hideBody, false);
});

const rearWall = wallBehind(TARGET, HEADING, 1.2);
const rightWall = { minX:0.56,maxX:0.83,minZ:-2,maxZ:3,top:2.7 };
const leftWall = { minX:-0.83,maxX:-0.56,minZ:-2,maxZ:3,top:2.7 };

test('a rear wall alone keeps a collision-checked third-person view', () => {
  assert.ok(boomAt(1.2) < EYE_RIG_BOOM);
  const rig = run([rearWall]);
  assert.equal(rig.tier, 'quarter');
  assert.equal(rig.hideBody, false);
  assert.equal(rig.collision.fallback, 'quarter');
  assert.ok(rig.collision.boom >= 1.48);
  assert.ok(rig.position.z > rearWall.maxZ);
  assert.ok(rig.aim.y < TARGET.y);
});

test('a right obstruction selects the other shoulder and keeps it once clear', () => {
  const first=run([rearWall,rightWall]);
  assert.equal(first.tier,'quarter');
  assert.equal(first.side,-1);
  const second=run([rearWall],true,TARGET,first.side);
  assert.equal(second.side,-1);
  assert.ok(second.position.x<0);
});

test('the eye fallback is kept for an actual alcove with both sides blocked', () => {
  const rig = run([rearWall,rightWall,leftWall]);
  assert.equal(rig.tier,'eye');
  assert.equal(rig.hideBody,true);
  assert.equal(rig.collision.fallback,'eye');
  assert.ok(Math.hypot(rig.position.x-TARGET.x,rig.position.z-TARGET.z)<=0.1);
  assert.equal(rig.aim.z,TARGET.z+EYE_AIM);
  assert.equal(rig.aim.y,1.45);
});

test('the shoulder rig is sticky on both sides of its threshold', () => {
  // Hysteresis band: (1.9, 2.565). Inside it, whichever tier was already active
  // stays active, which is what stops the view flapping while walking a facade.
  const band = [wallBehind(TARGET, HEADING, 2.9)];
  const boom = boomAt(2.9);
  assert.ok(boom > MIN_FOOT_BOOM && boom < MIN_FOOT_BOOM * SHOULDER_RELEASE, `band boom ${boom}`);
  assert.equal(run(band, false).tier, 'boom', 'not yet in the shoulder rig');
  assert.equal(run(band, true).tier, 'shoulder', 'already in it, so it stays');

  // Past the release line it drops back even if it was in the shoulder rig.
  const pastRelease = [wallBehind(TARGET, HEADING, 3.6)];
  assert.ok(boomAt(3.6) > MIN_FOOT_BOOM * SHOULDER_RELEASE, `boom ${boomAt(3.4)}`);
  assert.equal(run(pastRelease, true).tier, 'boom');
});

test('leaving the wall clears the stickiness', () => {
  const stuck = run([wallBehind(TARGET, HEADING, 2.0)], true);
  assert.equal(stuck.shoulder, true);
  const clear = run([], stuck.shoulder);
  assert.equal(clear.shoulder, false);
  assert.equal(clear.tier, 'boom');
});

test('the quarter view releases only after the larger clearance threshold', () => {
  const band = [wallBehind(TARGET, HEADING, 1.8)];
  assert.ok(boomAt(1.8) > EYE_RIG_BOOM);
  assert.equal(run(band,true).tier,'shoulder');
  assert.equal(run(band,true,TARGET,1).tier,'quarter');
  assert.equal(run([wallBehind(TARGET, HEADING, 2.15)],true,TARGET,1).tier,'shoulder');
});

test('a low collider is looked over instead of shortening the boom', () => {
  const car = wallBehind(TARGET, HEADING, 2.5, { top: 1.65 });
  const rig = run([car]);
  assert.equal(rig.collision.collided, false, 'the boom passes above a 1.65 m car');
  assert.equal(rig.tier, 'boom');
});

test('no tier ever puts the lens behind the wall it resolved against', () => {
  for (const meters of [0.6, 0.9, 1.2, 1.6, 2.0, 2.6, 3.4]) {
    const wall = wallBehind(TARGET, HEADING, meters);
    const rig = run([wall], true);
    assert.ok(
      rig.position.z > wall.maxZ,
      `${meters} m: lens at z=${rig.position.z} is inside or past the wall (z=${wall.maxZ})`,
    );
  }
});

test('a lagging indoor camera cannot stay above the roof or behind a doorway wall', () => {
  const wall = { minX: -6, maxX: 6, minZ: -1.2, maxZ: -1, top: 2.75 };
  const safe = constrainIndoorFootLens(TARGET, { x: 0, y: 4.2, z: -2 }, 2.75, [wall]);
  assert.ok(safe.y <= 2.45);
  assert.ok(safe.z > wall.maxZ);
  const outdoor = { x: 0, y: 4.2, z: -2 };
  assert.equal(constrainIndoorFootLens(TARGET, outdoor, undefined, [wall]), outdoor);
});

test('the low header wins on both sides of the exterior doorway without lowering the whole yard', () => {
  const wholeRoom = { minX: -9, maxX: 9, minZ: -8, maxZ: 8, ceiling: 2.75 };
  const header = { minX: -1.55, maxX: 1.55, minZ: -9.85, maxZ: -4.45, ceiling: 2.10 };
  for (const z of [-6.5, -7.15, -8.2]) {
    const player = { x: 0, y: 0.12, z };
    const room = findFootCameraRoom([wholeRoom, header], player);
    assert.equal(room, header);
    const rendered = constrainIndoorFootLens({ ...player, y: 1.25 }, { x: 0, y: 3, z: z + 2 }, room.ceiling, []);
    assert.ok(rendered.y <= 1.8);
  }
  assert.equal(findFootCameraRoom([wholeRoom, header], { x: 3, y: 0, z: -9 }), undefined);
  assert.equal(findFootCameraRoom([wholeRoom, header], { x: 0, y: 2.1, z: -8.2 }), undefined);
});
