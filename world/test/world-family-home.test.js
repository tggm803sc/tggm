import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { moveCapsule } from '../src/world/game/foot-physics.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();

function save() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Home Runner' }),
    backgroundId: 'graft',
    careerId: 'producer',
    now: 10,
  }).profile;
  return createCareerSave({ profile, now: 20 }).save;
}

test('a new life starts inside the family home and can walk it', () => {
  const { session } = createHeadlessSession({ dom, save: save() });
  const started = session.start('family-home');
  assert.equal(started.scene, 'scene-family-home');
  const scene = session.debugScene();
  assert.equal(scene.sceneId, 'scene-family-home');
  assert.ok(scene.colliders > 25, `the house is solid (${scene.colliders})`);
  const foot = session.debugFoot();
  assert.ok(foot.x < -3 && foot.z < -0.5, `spawned in the bedroom (${foot.x}, ${foot.z})`);
  // The simulation has to survive its own frame loop inside the house: the
  // district's cast, traffic and showcase are all absent here.
  for (let i = 0; i < 5; i += 1) session.debugTick(1 / 60);
});

test('walking straight out of the front door lands in the Chester block', () => {
  const actions = [];
  const { session, tutorials } = createHeadlessSession({
    dom,
    save: save(),
    callbacks: { onHomeAction: (action) => actions.push(action) },
  });
  session.start('family-home');
  assert.equal(session.debugScene().sceneId, 'scene-family-home');

  // The doorway itself is still the house: the E prompt there has to keep
  // working, and the continuous acceptance run acts from z = 6.4.
  session.debugTeleport(0, 6.6, 0);
  session.debugTick(1 / 60);
  assert.equal(session.debugScene().sceneId, 'scene-family-home', 'standing in the doorway is not the exit');

  // One step past the door line and the house hands over to the street, with
  // the player on the porch facing Main Street.
  session.debugTeleport(0, 7.4, 0);
  session.debugTick(1 / 60);
  assert.equal(session.debugScene().sceneId, 'scene-neighborhood', 'the front door opens into the city');
  const foot = session.debugFoot();
  assert.ok(foot.z > 8 && foot.z < 11, `spawned on the porch outside the house (${foot.z})`);
  assert.ok(Math.abs(foot.x) < 1.5, 'in front of the door, not across the block');
  assert.ok(tutorials.some((line) => /still in the family garage/i.test(line)), 'the street says where the car really is');
  assert.equal(session.debugVehicle().inScene,false,'a walk outside never duplicates the starter at the curb');
  assert.deepEqual(actions, ['leave'], 'walking out is the same event as pressing E at the door');
});

test('coming back in through the front door stands in the living room', () => {
  const { session } = createHeadlessSession({ dom, save: save() });
  session.start('family-home');
  session.enterScene('scene-neighborhood');
  assert.equal(session.debugScene().sceneId, 'scene-neighborhood');
  session.enterScene('scene-family-home', { spawn: { x: 0, z: 5.6, heading: Math.PI } });
  assert.equal(session.debugScene().sceneId, 'scene-family-home');
  const foot = session.debugFoot();
  assert.ok(foot.z > 4.5 && foot.z < 6.6, `inside by the front door (${foot.z})`);
  // Just inside the door is still inside: one tick must not bounce the player
  // straight back out to the street.
  session.debugTick(1 / 60);
  assert.equal(session.debugScene().sceneId, 'scene-family-home', 'the entry spawn is inside the house');
});


test('the living-room opening clears the walking capsule beside the coat rack', () => {
  const { colliders } = buildFamilyHome();
  for (const x of [-1.8, -1.6, -1.4]) {
    const crossing = moveCapsule({ x, y: 0, z: 2.28 }, 0, 1.92, colliders);
    assert.ok(crossing.z > 4.19, `the capsule clears the doorway at x=${x}`);
    assert.equal(crossing.blocked, false);
  }
});

test('the in-game kitchen can use the stove without replacing the table interaction', () => {
  const actions = [];
  const { session } = createHeadlessSession({
    dom,
    save: save(),
    callbacks: { onHomeAction: (action) => actions.push(action) },
  });
  session.start('family-home');
  session.debugTeleport(7.3, 5.52, 0);
  session.debugTick(1 / 60);
  session.tapInteract();
  session.debugTick(1 / 60);
  assert.ok(actions.includes('cook-breakfast'), 'the cooktop can be used from the clear kitchen floor');
  session.debugTeleport(7.2, 3, 0);
  session.debugTick(1 / 60);
  session.tapInteract();
  session.debugTick(1 / 60);
  assert.ok(actions.includes('breakfast'), 'the existing table meal is still reachable');
});
