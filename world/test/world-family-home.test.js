import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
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
