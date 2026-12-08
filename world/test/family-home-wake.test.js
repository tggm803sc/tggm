/**
 * TGG World — the body in the bed at 6:12 AM.
 *
 * The opening cinematic stages the player lying in the family home's bed. The
 * body's origin sits between the boots, so the old staging rotated a standing
 * figure −90° about x and left its hips on the wall with its legs through the
 * headboard, then cut straight to standing when the player got up.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import { installDom } from './fixtures/headless-dom.js';
import { createHeadlessSession } from './fixtures/world-session.js';
import { createCareerSave } from '../src/world/save.js';
import { createPlayerProfile, defaultAvatarConfig } from '../src/world/avatar-config.js';

const dom = installDom();
after(() => dom.restore());

// The family home publishes its bed as a solid: centre, size and the mattress.
const BED = { x: -6, z: -5.3, w: 2.2, d: 2.1, mattressTop: 0.66 };

function homeSession() {
  const profile = createPlayerProfile({
    avatar: defaultAvatarConfig({ name: 'Wake QA' }),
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

test('the sleeping body lies on the mattress with its head at the pillow', () => {
  const { session } = homeSession();
  // Exactly what the awakening sequence stages for its first three shots.
  const body = session.debugStagePlayer({ x: -6, z: -5.2, heading: 0, pose: 'lie' });
  assert.ok(body, 'the player body exists in the bedroom');
  assert.equal(body.pose, 'lie');

  // Flat on its back: −90° about x, and the hips — not the boots — on the bed.
  assert.equal(body.rx, Math.round(-Math.PI / 2 * 1000) / 1000);
  assert.ok(
    Math.abs(body.y - (BED.mattressTop + 0.92)) < 0.02,
    `the body is lifted to hip height over the mattress (y ${body.y})`,
  );

  // The whole body is over the bed, not hanging off a side: head toward −z
  // (the pillow), feet toward +z, both inside the mattress footprint.
  const hipsHeight = 0.92;
  const headZ = body.z - hipsHeight;
  const feetZ = body.z + hipsHeight;
  assert.ok(headZ >= BED.z - BED.d / 2, `the head is over the bed (z ${headZ.toFixed(2)})`);
  assert.ok(feetZ <= BED.z + BED.d / 2 + 0.3, `the feet are at the foot of the bed (z ${feetZ.toFixed(2)})`);
  assert.ok(Math.abs(body.x - BED.x) < 0.4, 'the body is centred along the bed');
  assert.equal(body.visible, true);
  session.destroy();
});

test('a staged body is not walked, and getting up is a real move', () => {
  const { session } = homeSession();
  session.debugStagePlayer({ x: -6, z: -5.2, heading: 0, pose: 'lie' });
  // Seated, but frozen while the cinematic owns the body: the walk update must
  // not stand it up on the pillow side.
  for (let frame = 0; frame < 30; frame += 1) session.debugTick(1 / 60);
  const lying = session.debugBody();
  assert.equal(lying.pose, 'lie');
  assert.ok(lying.rx < -1.4, 'still flat on its back after ticking frames');

  // Waking: the sequence stages standing at the doorway.
  const standing = session.debugStagePlayer({ x: -5.6, z: -3.0, heading: Math.PI / 2, pose: 'stand' });
  assert.equal(standing.pose, 'stand');
  // The wake starts from the bed, not from the doorway: the first frame is
  // still low and still rotated.
  assert.ok(standing.y > 0.4, `the body rises from the mattress (y ${standing.y})`);
  assert.ok(standing.rx < -0.6, `the body is still unfolding from lying (rx ${standing.rx})`);

  // Within one second it is upright and on its feet.
  for (let frame = 0; frame < 90; frame += 1) session.debugTick(1 / 60);
  const upright = session.debugBody();
  assert.ok(Math.abs(upright.x - -5.6) < 0.05 && Math.abs(upright.z - -3.0) < 0.05, 'the body reaches the doorway');
  assert.ok(Math.abs(upright.rx) < 0.01, 'and is standing upright');
  session.destroy();
});
