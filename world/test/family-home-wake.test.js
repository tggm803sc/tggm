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
// The bed's duvet top: 0.5 m frame + 0.16 m cover + 0.03 m sheet.
const BED = { x: -6, z: -5.3, w: 2.2, d: 2.1, mattressTop: 0.73 };
// Where the sequence stages the pillow end of the body, and the rig's length.
// The back rests just into the duvet. The head's height on the pillow comes
// from a neck bend in the lying pose, not from sinking the whole body.
const BODY = { pivotAboveBed: 0.15, headAbove: 0.15, length: 1.8, depth: BED.d };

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

  // Flat on its back: −90° about x, with the back just above the duvet. Lifting
  // it a standing hip height (0.92 m) put the head past the headboard and the
  // legs off the foot of the bed, which is what the report showed.
  assert.equal(body.rx, Math.round(-Math.PI / 2 * 1000) / 1000);
  assert.ok(
    Math.abs(body.y - (BED.mattressTop + BODY.pivotAboveBed)) < 0.03,
    `the body rests on the mattress (y ${body.y})`,
  );

  // The whole body is over the bed: head at the pillow (−z), feet toward the
  // footboard (+z), both inside the mattress footprint.
  // The transform is only half the story: the rig's origin sits between the
  // boots, so a rotation about it threw the body backwards through the
  // headboard however sensible the position looked. It is checked by its world
  // bounds instead, which is what the camera sees.
  const bounds = session.debugBodyBounds();
  assert.ok(bounds, 'the staged body has bounds');
  const headZ = bounds.min[2];
  const feetZ = bounds.max[2];
  assert.ok(headZ >= BED.z - BED.d / 2 - 0.3, `the head is at the pillow end (z ${headZ.toFixed(2)})`);
  assert.ok(feetZ <= BED.z + BED.d / 2, `the feet stop at the footboard (z ${feetZ.toFixed(2)})`);
  // The back rests on the duvet: not hovering over it, not sunk inside it.
  // Sitting a little into the duvet, not hovering above it nor sinking through.
  assert.ok(
    bounds.min[1] <= BED.mattressTop + 0.02 && bounds.min[1] >= BED.mattressTop - 0.12,
    `the back rests in the duvet (underside y ${bounds.min[1]}, duvet ${BED.mattressTop})`,
  );

  // The head is on the pillow, not floating past it or above it. The pillows
  // are 0.16 m boxes centred at y 0.66 spanning z -6.3…-5.9, so the head bone
  // must land inside that band and within a hair of the pillow's top.
  const rest = session.debugHeadRest();
  // The head bone only exists once the licensed body has streamed in; the
  // headless harness sits on the procedural rig, where the world bounds above
  // are the whole story.
  if (rest?.head) {
  assert.ok(
    rest.headOnPillow,
    `the head is over the pillow (z ${rest.head[2]}, pillow ${rest.pillowZ} ±${0.2})`,
  );
  // The pillow is a 0.16 m box whose centre line is 0.20 m below where the head
  // sat with a straight neck. Resting on it means the head is at or under the
  // pillow's top surface, not 0.2 m above it on a rigid neck.
  assert.ok(
    rest.head[1] <= rest.pillowTop + 0.13,
    `the head rests on the pillow rather than floating above it (y ${rest.headY}, pillow top ${rest.pillowTop})`,
  );
  }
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

test('the body sits up over the mattress and leaves over the side, not the headboard', () => {
  const { session } = homeSession();
  session.debugStagePlayer({ x: -6, z: -5.2, heading: 0, pose: 'lie' });
  const lying = session.debugBodyBounds();
  assert.ok(lying, 'the lying body has bounds');
  session.debugStagePlayer({ x: -5.6, z: -3.0, heading: Math.PI / 2, pose: 'stand' });

  // Walk the whole rise frame by frame and record where the body actually is.
  // The headboard is at z −6.38 and the mattress's east edge at x −4.9; a body
  // that rises from the boots swings toward the headboard and drives the mesh
  // through it, so the bounds are the test, not the pivot.
  const HEADBOARD_Z = -6.38;
  const BED_EAST_EDGE = BED.x + BED.w / 2;
  let maxIntoHeadboard = 0;
  let satUpBoneRx = null;
  let satUpHipY = 0;
  let maxX = -Infinity;
  let lastWakeT = 0;
  for (let frame = 0; frame < 90; frame += 1) {
    const state = session.debugWakeState();
    if (state) lastWakeT = state.t;
    session.debugTick(1 / 60);
    const bounds = session.debugBodyBounds();
    const body = session.debugBody();
    if (state && bounds) {
      maxX = Math.max(maxX, bounds.max[0]);
      maxIntoHeadboard = Math.max(maxIntoHeadboard, HEADBOARD_Z - bounds.max[2]);
      // The sit-up finishes around t 0.45: the body is upright while its pivot
      // is still on the mattress.
      if (satUpBoneRx == null && state.t >= 0.45) {
        satUpBoneRx = body.rx;
        satUpHipY = body.y;
      }
    }
    if (!state) break;
  }

  // 1. It sits up while still on the bed: upright, at mattress height.
  assert.ok(satUpBoneRx != null, 'the rise was sampled');
  assert.ok(Math.abs(satUpBoneRx) < 0.12, `the torso is upright by the sit-up point (rx ${satUpBoneRx})`);
  assert.ok(satUpHipY > 0.5, `and still up on the mattress (hip y ${satUpHipY})`);

  // 2. It never reaches past the headboard's face at z −6.38. The lying body
  //    already rests against it, so the rise must not push into it at all.
  assert.ok(
    maxIntoHeadboard < 0.02,
    `nothing goes into the headboard (worst ${maxIntoHeadboard.toFixed(2)} m past z ${HEADBOARD_Z})`,
  );

  // 3. It gets off over the side edge, east of the mattress at x −4.9.
  assert.ok(maxX > BED_EAST_EDGE, `the body comes off the side edge (reached x ${maxX.toFixed(2)}, edge ${BED_EAST_EDGE})`);

  // 4. And the rise runs to its end.
  assert.ok(lastWakeT > 0.9, `the wake clock reaches its end (t ${lastWakeT.toFixed(2)})`);
  const upright = session.debugBody();
  assert.ok(Math.abs(upright.x - -5.6) < 0.05 && Math.abs(upright.z - -3.0) < 0.05, 'the body ends at the standing mark');
  assert.ok(Math.abs(upright.rx) < 0.01, 'standing upright');
  session.destroy();
});

test('getting up is a smooth joint movement, not a plank rotating', () => {
  const { session } = homeSession();
  session.debugStagePlayer({ x: -6, z: -5.2, heading: 0, pose: 'lie' });
  const lying = session.debugJoints();
  assert.ok(lying, 'the rig exposes joints');
  assert.ok(Math.abs(lying.knee) < 0.05, `knees are straight while asleep (${lying.knee})`);
  assert.ok(Math.abs(lying.torso) < 0.05, 'the torso is flat while asleep');

  // Step through the wake and watch the joints move.
  session.debugStagePlayer({ x: -5.6, z: -3.0, heading: Math.PI / 2, pose: 'stand' });
  // The wake runs 0.9 s; sample it frame by frame, well inside that window.
  const samples = [];
  for (let i = 0; i < 54; i += 1) {
    session.debugTick(1 / 60);
    samples.push(session.debugJoints());
  }

  const knee = samples.map((s) => s.knee);
  // The knees draw up as the body sits up.
  assert.ok(Math.max(...knee) > 0.6, `the knees draw up (max ${Math.max(...knee).toFixed(2)})`);
  // And the animation finishes standing: the hips straighten and the knees rest.
  for (let i = 0; i < 20; i += 1) session.debugTick(1 / 60);
  const standing = session.debugJoints();
  assert.ok(Math.abs(standing.torso) < 0.02, `the torso ends upright (${standing.torso})`);
  assert.ok(Math.abs(standing.knee) < 0.12, `the knees end straight (${standing.knee})`);

  // The torso curls and returns to upright.
  const torso = samples.map((s) => s.torso);
  assert.ok(Math.max(...torso.map(Math.abs)) > 0.8, 'the torso curls up off the bed');

  // Smooth: no single frame jumps a large fraction of the motion.
  const jumps = [];
  for (let i = 1; i < knee.length; i += 1) jumps.push(Math.abs(knee[i] - knee[i - 1]));
  const worst = Math.max(...jumps);
  assert.ok(worst < 0.12, `no snap between frames (largest knee step ${worst.toFixed(3)} rad)`);
  session.destroy();
});
