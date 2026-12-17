import { completeMovingDay } from '../src/world/entry.js';
import { familyToChester } from '../src/world/life/chester-property-layout.js';
import { chesterToFamily } from '../src/world/life/chester-property-layout.js';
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
  assert.ok(chesterToFamily(foot).z > 8 && chesterToFamily(foot).z < 11, `spawned on the porch outside the house (${foot.z})`);
  assert.ok(Math.abs(foot.x) < 1.5, 'in front of the door, not across the block');
  assert.ok(tutorials.some((line) => /still in the family garage/i.test(line)), 'the street says where the car really is');
  assert.equal(session.debugVehicle().inScene,false,'a walk outside never duplicates the starter at the curb');
  assert.deepEqual(actions, ['leave'], 'walking out is the same event as pressing E at the door');
});

test('coming back in through the front door stands in the living room', () => {
  let session;
  const actions=[];
  const fixture=createHeadlessSession({dom,save:save(),callbacks:{onHomeAction(action){
    actions.push(action);
    if(action==='home-door')session.enterScene('scene-family-home',{spawn:{x:0,z:5.6,heading:Math.PI}});
  }}});
  ({session}=fixture);
  session.start('family-home');
  session.enterScene('scene-neighborhood');
  assert.equal(session.debugScene().sceneId, 'scene-neighborhood');
  session.debugTeleport(0,familyToChester({z:8.05}).z,Math.PI);
  session.debugTick(1/60);
  assert.match(fixture.prompts.at(-1),/enter family house/i);
  fixture.hud.touchState.interact=true;
  session.debugTick(1/60);
  fixture.hud.touchState.interact=false;
  assert.deepEqual(actions,['home-door']);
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

test('the Chester breakfast action wins over the dining chair at the touch walkthrough approach', async () => {
  let career = ['wake', 'family'].reduce((current, action) => completeMovingDay(current, action).save, save());
  const actions = [];
  const { session, hud, prompts } = createHeadlessSession({ dom, save: career, callbacks: {
    onHomeAction(action) {
      actions.push(action);
      career = completeMovingDay(career, action).save;
      session.syncSave(career);
    },
  } });
  try {
    session.start('family-home');
    while (session.playerIdentity.status === 'loading') await new Promise(resolve => setImmediate(resolve));
    // Captured from the failing studio-808-touch input path.
    session.debugTeleport(6.57, 3.07, Math.PI / 2);
    session.debugTick(1 / 60);
    assert.match(prompts.at(-1), /eat something from the kitchen table/i);
    hud.touchState.interact = true;
    session.debugTick(1 / 60);
    hud.touchState.interact = false;
    for (let i = 0; i < 8; i++) session.debugTick(1 / 60);
    assert.deepEqual(actions, ['breakfast']);
    assert.ok(career.world.entry.movingDay.done.includes('breakfast'));
    assert.match(prompts.at(-1), /sit on the dining chair/i, 'the seat is still available after breakfast');
  } finally {
    session.destroy();
  }
});
