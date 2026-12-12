/**
 * TGG World — the room doors swing on their own clock.
 *
 * The swing used to live in the walk step, so it only ran while the player was
 * walking: a body placed by a teleport or held by a cinematic left the leaves
 * shut even when it stood in the doorway. It belongs to the frame update now,
 * and this covers that.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

function homeSession() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Door QA' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  const save = createCareerSave({ profile, now: 20 }).save;
  const harness = createHeadlessSession({ dom, save });
  const { session } = harness;
  session.start('free-roam');
  session.enterScene('scene-family-home');
  for (let frame = 0; frame < 20; frame += 1) session.debugTick(1 / 60);
  return harness;
}

/** The leaves, their closed and open angles, and how far each has swung. */
function leaves(session) {
  return session.debugDoorAngles();
}

test('the doors start shut across their openings', () => {
  const { session } = homeSession();
  const all = leaves(session);
  assert.ok(all.length >= 3, `the home should have its three interior doors, got ${all.length}`);
  all.forEach((leaf) => {
    assert.equal(leaf.angle, leaf.closed, 'a door starts closed');
    assert.notEqual(leaf.open, leaf.closed, 'a door has somewhere to swing to');
  });
});

test('a teleported body opens the door without ever walking', () => {
  const { session } = homeSession();
  const bedDoor = leaves(session)[0];
  assert.equal(bedDoor.angle, bedDoor.closed, 'the bedroom door starts shut');

  // The bedroom door hinges at x = -3, z = -3.88. Stand just inside its reach
  // and let the frame update run: nothing here walks or holds an input.
  session.debugTeleport(-3, -3.2, Math.PI / 2);
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);

  const after = leaves(session)[0];
  assert.notEqual(after.angle, after.closed, 'the door moved for a body that only arrived');
  assert.ok(
    Math.abs(after.angle - after.open) < 0.05,
    `the door should finish open (${after.angle} vs ${after.open})`,
  );
});

test('the leaves answer to the frame update, not to the walk step', () => {
  // The swing used to be called from the walk step. It is the frame update's
  // job now, so that whatever places the body — a walk, a teleport, a
  // cinematic — the doors follow it. Read as a source check because the
  // behaviour is only distinguishable when the two paths disagree, which is
  // exactly the case this guards against regressing to.
  const source = readFileSync(new URL('../src/world/game/session.js', import.meta.url), 'utf8');
  const tick = source.slice(source.indexOf('function tick({'), source.indexOf('function updateVehicleDoors'));
  const foot = source.slice(source.indexOf('function updateFoot(delta)'), source.indexOf('function updateFoot(delta)') + 400);
  assert.ok(tick.includes('swingDoors(delta)'), 'the frame update swings the doors');
  assert.ok(!foot.includes('swingDoors('), 'the walk step no longer owns the swing, so it runs once per frame');
});

test('the swing is progressive rather than a snap, whatever placed the body', () => {
  const { session } = homeSession();
  session.debugTeleport(-3, -3.2, Math.PI / 2);
  const seen = [];
  for (let frame = 0; frame < 30; frame += 1) {
    session.debugTick(1 / 60);
    const leaf = leaves(session)[0];
    seen.push(Math.abs(leaf.angle - leaf.closed));
  }
  const partial = seen.filter((angle) => angle > 0.05 && angle < 1.5);
  assert.ok(partial.length >= 3, `the swing passes through intermediate angles (saw ${partial.length})`);
  // Monotonic: it opens, it does not jitter back and forth.
  for (let i = 1; i < seen.length; i += 1) {
    assert.ok(seen[i] >= seen[i - 1] - 1e-6, 'the leaf never swings backwards while opening');
  }
});

test('the door falls shut again once the body has moved on', () => {
  const { session } = homeSession();
  session.debugTeleport(-3, -3.2, Math.PI / 2);
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  assert.ok(Math.abs(leaves(session)[0].angle - leaves(session)[0].open) < 0.05, 'opened first');

  // Out into the middle of the hallway, clear of the hinge's reach.
  session.debugTeleport(0, 0, 0);
  for (let frame = 0; frame < 40; frame += 1) session.debugTick(1 / 60);
  const shut = leaves(session)[0];
  assert.ok(
    Math.abs(shut.angle - shut.closed) < 0.05,
    `the door closes behind the body (${shut.angle} vs ${shut.closed})`,
  );
});

test('a staged body still drives its door', () => {
  const { session } = homeSession();
  // The cinematic owns the body: staging it must not freeze the doors.
  session.debugStagePlayer({ pose: 'stand', x: -3, z: -3.2, heading: Math.PI / 2 });
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  const leaf = leaves(session)[0];
  assert.notEqual(leaf.angle, leaf.closed, 'a staged body opens the door it stands in');
  assert.ok(Math.abs(leaf.angle - leaf.open) < 0.05, 'and swings it fully open');
});
