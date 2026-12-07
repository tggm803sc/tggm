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

import {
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

const run = (colliders = [], shoulder = false, target = TARGET) => resolveFootCamera({
  target,
  desired: { x: target.x, y: DESIRED.y, z: target.z + DESIRED.z },
  heading: HEADING,
  colliders,
  shoulder,
});

/** The boom a wall at `meters` behind the player leaves, for choosing fixtures. */
const boomAt = (meters) => run([wallBehind(TARGET, HEADING, meters)]).collision.boom;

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
  // Over the player's head, not on the ceiling.
  assert.equal(rig.position.y, TARGET.y + 1.35);
  // Aiming past the player into the room, so their head is not all that shows.
  assert.equal(rig.aim.z, TARGET.z + SHOULDER_AIM);
  assert.equal(rig.hideBody, false);
});

test('flush against the wall uses the eye tier and hides the body', () => {
  const meters = 1.2;
  assert.ok(boomAt(meters) < EYE_RIG_BOOM, `boom ${boomAt(meters)}`);
  const rig = run([wallBehind(TARGET, HEADING, meters)]);
  assert.equal(rig.tier, 'eye');
  assert.equal(rig.collision.fallback, 'eye');
  // The regression that created this tier: the lens must not sit behind a head
  // it cannot see past. At most a hand's width back, at eye height.
  assert.ok(Math.hypot(rig.position.x - TARGET.x, rig.position.z - TARGET.z) <= 0.1);
  assert.equal(rig.position.y, TARGET.y + 0.45);
  assert.equal(rig.aim.z, TARGET.z + EYE_AIM);
  assert.equal(rig.aim.y, 1.45);
  // Standing at the eye means the player's own body would fill the lens.
  assert.equal(rig.hideBody, true);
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

test('the eye tier is entered and left by the same sticky rule', () => {
  // Just outside the eye boundary it is still a shoulder rig; crossing it makes
  // the eye rig, and coming back out returns to the shoulder rig, not to the
  // boom, because the wall is still inside the minimum boom.
  const nearShoulder = 1.9;
  assert.ok(boomAt(nearShoulder) > EYE_RIG_BOOM && boomAt(nearShoulder) < MIN_FOOT_BOOM);
  assert.equal(run([wallBehind(TARGET, HEADING, nearShoulder)], true).tier, 'shoulder');

  const atEye = run([wallBehind(TARGET, HEADING, 1.2)], true);
  assert.equal(atEye.tier, 'eye');
  const backOut = run([wallBehind(TARGET, HEADING, nearShoulder)], atEye.shoulder);
  assert.equal(backOut.tier, 'shoulder');
  assert.equal(backOut.hideBody, false);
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
