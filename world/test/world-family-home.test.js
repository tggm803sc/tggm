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

test('walking across the porch reaches Chester and reverses into the living room without ACT', () => {
  const actions = [];
  const listeners = new Map();
  const add = dom.window.addEventListener;
  const remove = dom.window.removeEventListener;
  dom.window.addEventListener = (event, fn) => listeners.set(event, fn);
  dom.window.removeEventListener = (event, fn) => {
    if (listeners.get(event) === fn) listeners.delete(event);
  };
  const { session, tutorials } = createHeadlessSession({
    dom,
    save: save(),
    callbacks: { onHomeAction: (action) => actions.push(action) },
  });
  try {
    session.start('family-home');
    // Stage once in the hall. After that, every crossing is driven by normal
    // keyboard input through the live simulation, never another teleport.
    session.debugTeleport(0, 6.1, 0);
    const tickUntil = predicate => {
      for (let i = 0; i < 260 && !predicate(); i += 1) session.debugTick(1 / 60);
      assert.ok(predicate(), 'held input did not reach the checkpoint');
    };
    listeners.get('keydown')({ key: 'w' });
    tickUntil(() => session.debugFoot().z >= 8.3);
    assert.equal(session.debugScene().sceneId, 'scene-family-home', 'porch stays attached to the house');
    assert.deepEqual(actions, []);
    tickUntil(() => session.debugFoot().z >= 11.3);
    listeners.get('keyup')({ key: 'w' });
    assert.equal(session.debugScene().sceneId, 'scene-neighborhood');
    assert.ok(tutorials.some(line => /car is in the family garage/i.test(line)), 'street guidance identifies the starter car');
    assert.equal(session.debugVehicle().inScene,false,'walking outside never duplicates the starter at the curb');
    assert.deepEqual(actions, ['leave'], 'walking out raises exactly one Moving Day leave event');

    listeners.get('keydown')({ key: 's' });
    tickUntil(() => session.debugFoot().z <= 8.3);
    assert.equal(session.debugScene().sceneId, 'scene-family-home', 'the return crosses to the house before the door');
    tickUntil(() => session.debugFoot().z <= 6.3);
    listeners.get('keyup')({ key: 's' });
    assert.equal(session.debugScene().sceneId, 'scene-family-home');
    assert.ok(Math.abs(session.debugFoot().x) < 0.15, 'the player stayed on the center route');
    assert.deepEqual(actions, ['leave'], 'returning did not repeat the leave event');
  } finally {
    session.destroy();
    dom.window.addEventListener = add;
    dom.window.removeEventListener = remove;
  }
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
