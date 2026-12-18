import { completeMovingDay } from '../src/world/entry.js';
import { familyToChester } from '../src/world/life/chester-property-layout.js';
import { chesterToFamily } from '../src/world/life/chester-property-layout.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { buildFamilyHome, canReachFamilyBreakfast } from '../src/world/game/family-home.js';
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

test('the front door keeps the same scene through a full porch walk, in either saved frame',()=>{
  for(const street of [false,true]){
    const actions=[],sceneId=street?'scene-neighborhood':'scene-family-home';
    const {session,hud,prompts}=createHeadlessSession({dom,save:save(),callbacks:{onHomeAction(action){actions.push(action);}}});
    try{
      session.start('family-home');
      if(street)session.enterScene(sceneId);
      const streetZ=z=>street?familyToChester({z}).z:z;
      session.debugTeleport(0,streetZ(5.85),0);
      session.debugTick(1/60);
      assert.match(prompts.at(-1),/open the front door/i);
      const walk=(direction,goal)=>{
        hud.touchState.y=-direction;
        for(let i=0;i<600;i++){
          const old=session.debugPose().player;
          session.debugTick(1/60);
          const {scene,player}=session.debugPose();
          assert.equal(scene,sceneId);
          assert.ok(Math.hypot(player.x-old.x,player.y-old.y,player.z-old.z)<.23,'no threshold teleport');
          if(direction*(player.z-goal)>=0){hud.touchState.y=0;return;}
        }
        assert.fail('The front-door route is blocked');
      };
      walk(1,streetZ(24.4));
      assert.equal(session.worldPosition().sceneId,sceneId);
      walk(-1,streetZ(5.65));
      assert.ok(Math.abs(session.debugPose().player.x)<.2);
      assert.deepEqual(actions,['porch-walk-checkpoint']);
    }finally{session.destroy();}
  }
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
    for (let i = 0; i < 65; i++) session.debugTick(1 / 60);
    assert.match(session.debugSeating().player?.seat ?? '', /^home-dining-/,
      'standing breakfast blends into a real dining chair');
    assert.ok(session.debugSeating().meal?.active, 'a seated food presentation is visible');
    for (let i = 0; i < 300; i++) session.debugTick(1 / 60);
    assert.equal(session.debugSeating().meal?.cleared, true);
    assert.deepEqual(actions, ['breakfast'], 'animation never re-awards the meal');
  } finally {
    session.destroy();
  }
});

test('touch settling beside a reachable east chair keeps pending opening breakfast actionable once', async () => {
  let career = ['wake', 'dress', 'pack', 'gear', 'phone', 'family']
    .reduce((current, action) => completeMovingDay(current, action).save, save());
  const actions = [];
  const { session, hud, prompts } = createHeadlessSession({ dom, save: career, callbacks: {
    onHomeAction(action) {
      actions.push(action);
      career = completeMovingDay(career, action).save;
      session.syncSave(career);
    },
  } });
  const step = count => { for (let i = 0; i < count; i++) session.debugTick(1 / 60); };
  try {
    session.start('family-home');
    while (session.playerIdentity.status === 'loading') await new Promise(resolve => setImmediate(resolve));

    session.debugTeleport(5.3, 2.98, Math.PI / 2);
    step(1);
    assert.match(prompts.at(-1), /sit on the dining chair/i, 'the existing west chair action still owns its spot');

    // Start from the recorded pre-release sample, then actually move east a
    // little farther using the same live touch input and capsule solver.
    session.debugTeleport(6.89, 3.03, Math.PI / 2);
    hud.touchState.active = true;
    hud.touchState.x = -0.29;
    hud.touchState.y = -0.88;
    for (let i = 0; i < 45 && session.debugFoot().x < 7.43; i++) step(1);
    hud.touchState.x = hud.touchState.y = 0;
    hud.touchState.active = false;
    step(15);
    const start = session.debugFoot();
    assert.ok(start.x > 7.4 && start.x < 7.8 && start.grounded, JSON.stringify(start));
    assert.equal(canReachFamilyBreakfast(start.x, start.z), false, 'do not extend general tabletop reach: ' + JSON.stringify(start));
    assert.match(prompts.at(-1), /eat something from the kitchen table/i);

    hud.touchState.interact = true;
    step(1);
    hud.touchState.interact = false;
    step(70);
    assert.match(session.debugSeating().player?.seat ?? '', /^home-dining-[12]$/, 'real east dining chair reached');
    assert.ok(session.debugSeating().meal?.active);
    assert.equal(career.world.entry.movingDay.done.filter(action => action === 'breakfast').length, 1);
    step(300);
    assert.equal(session.debugSeating().meal?.cleared, true);

    hud.touchState.y = -1;
    step(1);
    hud.touchState.y = 0;
    step(60);
    assert.equal(session.debugSeating().player, null);
    session.debugTeleport(start.x, start.z, Math.PI / 2);
    step(2);
    assert.match(prompts.at(-1), /walk to the dining chair/i, 'ordinary east chair behavior is restored after breakfast');
    hud.touchState.interact = true;
    step(1);
    hud.touchState.interact = false;
    step(120);
    assert.deepEqual(actions, ['breakfast'], 'later chair use never reissues the opening breakfast action');
  } finally {
    session.destroy();
  }
});

test('breakfast reach stays by the table and out of Denise’s west approach', () => {
  assert.equal(canReachFamilyBreakfast(4.4, 3.6), false);
  assert.equal(canReachFamilyBreakfast(5.3, 2.98), false);
  assert.equal(canReachFamilyBreakfast(5.3, 3.27), true);
  assert.equal(canReachFamilyBreakfast(7.2, 3), true);
  assert.equal(canReachFamilyBreakfast(7.2, 3.1), true);
  assert.equal(canReachFamilyBreakfast(8.151, 4.7), false);
});
