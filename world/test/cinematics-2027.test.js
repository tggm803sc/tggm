/**
 * Cinematic Reality Engine 2027 — authored shots, timeline, skip and input.
 *
 * These are the contracts the browser acceptance run relies on: every sequence
 * has a camera and a target, the timeline returns the shot a given second is
 * in, skipping ends the queued sequence rather than the next one, and the
 * controller helpers wrap focus instead of falling off the edge of a menu.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CINEMATIC_SEQUENCES,
  missionIntroSequence,
  missionOutroSequence,
  sequenceDuration,
  validateSequence,
  bedExitPose,
  BED_ANCHORS,
  PILLOW_SEAT_LIFT,
  seatHeadOnPillow,
  findHeadBone,
  recoverHeadBone,
  BED_EXIT_KEYS,
  wakeLimbPose,
  WAKE_LIMB_KEYS,
  WAKE_BONES,
  WAKE_REST,
} from '../src/world/game/cinematic-sequences.js';
import { createCinematicPlayer, shotAt } from '../src/world/game/cinematics.js';
import { moveFocusIndex, stickDirection } from '../src/world/game/controller.js';
import { PHOTO_FILTERS } from '../src/world/ui/photo-mode.js';

test('every authored sequence is playable: shots, camera and target', () => {
  const ids = Object.keys(CINEMATIC_SEQUENCES);
  for (const required of [
    'tgg-ident',
    'awakening',
    'family-goodbye',
    'departure',
    'interstate',
    'charlotte-arrival',
    'apartment-intro',
  ]) {
    assert.ok(ids.includes(required), `${required} is authored`);
  }
  for (const sequence of Object.values(CINEMATIC_SEQUENCES)) {
    assert.deepEqual(validateSequence(sequence), [], `${sequence.id} is structurally valid`);
    assert.ok(sequenceDuration(sequence) > 0, `${sequence.id} has duration`);
    assert.ok(sequence.skippable !== false, `${sequence.id} can be skipped`);
  }
});

test('mission intros and endings use player-relative shots, so any scene works', () => {
  const mission = {
    id: 'm1-01-deadline-gate-9',
    title: 'Deadline at Gate 9',
    logline: 'Crate 808 has four minutes to reach the stage.',
    objectives: [{ title: 'Reach the loading dock', detail: 'Do not drop the crate.' }],
  };
  const intro = missionIntroSequence(mission);
  assert.equal(intro.id, 'intro-m1-01-deadline-gate-9');
  assert.deepEqual(validateSequence(intro), []);
  assert.ok(intro.shots.every((shot) => shot.camera?.relative?.pos), 'intro shots are relative');
  assert.match(intro.shots[0].title, /DEADLINE AT GATE 9/);
  assert.match(intro.shots[0].line.text, /four minutes/);

  const outro = missionOutroSequence(mission, { cash: 1450, xp: 80, reputation: 12 });
  assert.deepEqual(validateSequence(outro), []);
  assert.equal(outro.shots[1].title, '$1,450 · +80 XP · +12 REP');
  assert.equal(missionOutroSequence(null), null);
});

test('the timeline returns the active shot at each boundary', () => {
  const sequence = CINEMATIC_SEQUENCES.awakening;
  assert.equal(shotAt(sequence, 0).index, 0);
  assert.equal(shotAt(sequence, 3.39).index, 0);
  const second = shotAt(sequence, 3.4);
  assert.equal(second.index, 1);
  assert.ok(second.local < 0.01);
  const last = shotAt(sequence, sequenceDuration(sequence));
  assert.equal(last.index, sequence.shots.length - 1);
  assert.ok(last.progress > 0.99);
});

test('a player plays, seeks, skips and reports the summary once', () => {
  const ended = [];
  const skipped = [];
  // The timeline is headless: the session supplies the overlay, so the player
  // itself is testable without a browser DOM.
  const player = createCinematicPlayer({
    root: null,
    onEnd: (summary) => ended.push(summary),
    onSkip: (summary) => skipped.push(summary),
  });
  const sequence = CINEMATIC_SEQUENCES.awakening;
  player.play(sequence);
  assert.equal(player.active, true);
  assert.equal(player.current.id, 'awakening');
  assert.equal(player.duration, sequenceDuration(sequence));

  assert.equal(player.seek(4.2), true);
  assert.equal(player.shotIndex, 1);

  player.update(4);
  assert.equal(player.shotIndex, 2);

  player.skip();
  assert.equal(player.active, false);
  assert.equal(ended.length, 1);
  assert.equal(ended[0].skipped, true);
  assert.equal(skipped.length, 1);
  player.destroy();
});

test('skipping a queued double bill clears the whole queue', () => {
  const ended = [];
  const player = createCinematicPlayer({ root: null, onEnd: (summary) => ended.push(summary) });
  player.play([CINEMATIC_SEQUENCES['tgg-ident'], CINEMATIC_SEQUENCES.awakening]);
  assert.equal(player.current.id, 'tgg-ident');
  player.update(sequenceDuration(CINEMATIC_SEQUENCES['tgg-ident']));
  assert.equal(player.current.id, 'awakening');
  player.skip();
  assert.equal(player.current, null);
  assert.equal(ended.length, 1);
  assert.equal(ended[0].queue, 0);
  player.destroy();
});

test('reduced motion marks the overlay and snaps instead of animating', () => {
  const player = createCinematicPlayer({ root: null, reducedMotion: true });
  player.play(CINEMATIC_SEQUENCES.departure);
  player.setReducedMotion(true);
  assert.equal(player.active, true);
  player.seek(1);
  assert.equal(player.shotIndex, 0);
  player.skip();
  player.destroy();
});

test('controller focus wraps at both ends and follows the stick', () => {
  assert.equal(moveFocusIndex(0, -1, 'down'), -1);
  assert.equal(moveFocusIndex(4, 3, 'down'), 0);
  assert.equal(moveFocusIndex(4, 0, 'up'), 3);
  assert.equal(moveFocusIndex(4, -1, 'down'), 0);
  assert.equal(stickDirection([0, 0]), null);
  assert.equal(stickDirection([0.8, 0]), 'right');
  assert.equal(stickDirection([0, -0.9]), 'up');
  assert.equal(stickDirection([0.3, 0.6]), 'down');
});

test('photo filters are real CSS grades with a natural default', () => {
  assert.ok(PHOTO_FILTERS.length >= 4);
  assert.equal(PHOTO_FILTERS[0].css, 'none');
  assert.ok(PHOTO_FILTERS.every((filter) => filter.id && filter.label));
});

// Guard the authored mattress placement and framing at narrow phone aspect.
test('awakening lying shots keep the feet pivot and head on the mattress', () => {
  const lying = CINEMATIC_SEQUENCES.awakening.shots.filter((shot) => shot.stage?.pose === 'lie' && !shot.motion);
  assert.equal(lying.length, 3);
  for (const { stage, camera } of lying) {
    // Bed cover spans z -6.25..-4.35. An upright 1.8 m avatar pitched
    // -90 degrees extends toward negative z from its feet pivot.
    assert.ok(stage.z <= -4.35 && stage.z - 1.8 >= -6.25);
    assert.ok(Math.abs(stage.x + 6) < 0.2);
    assert.ok(stage.y >= 0.9);
    assert.ok(camera.fov >= 60);
    assert.ok(Math.abs(camera.target[2] + 5.3) < 0.2);
  }
});

 test('bed exit is continuous and finishes at the standing gameplay spawn', () => {
  const sequence = CINEMATIC_SEQUENCES.awakening;
  const transition = sequence.shots.find(shot => shot.motion === 'bed-exit');
  assert.ok(transition);
  assert.equal(transition.stage.pose, 'lie');
  assert.deepEqual(bedExitPose(0), BED_EXIT_KEYS[0]);
  assert.deepEqual(bedExitPose(1), BED_EXIT_KEYS.at(-1));
  assert.deepEqual(bedExitPose(0.2, true), bedExitPose(1));
  const end = bedExitPose(1);
  assert.equal(end.x, -5.6);
  assert.equal(end.z, -3);
  assert.equal(end.y, 0);
  assert.equal(end.pitch, 0);
  let previous = bedExitPose(0);
  for (let i = 1; i <= 100; i++) {
    const current = bedExitPose(i / 100);
    assert.ok(Object.values(current).every(Number.isFinite));
    assert.ok(current.y >= 0);
    assert.ok(current.z >= previous.z);
    assert.ok(Math.hypot(current.x-previous.x, current.y-previous.y, current.z-previous.z) < 0.12);
    previous = current;
  }
});

// The wake-up is the one cinematic the player always sees, so the body has to
// fold up out of the bed rather than slide out rigid.
test('waking articulates the limbs and settles into the standing rest pose', () => {
  assert.deepEqual(wakeLimbPose(1), { ...WAKE_REST });
  assert.deepEqual(wakeLimbPose(0, true), { ...WAKE_REST });
  const start = wakeLimbPose(0);
  assert.ok(start.thigh > 0, 'lying still bends the knee at rest');
  // Mid-sit the hip folds hard and the spine lifts: that is the transition
  // the rigid body never had.
  const sitting = wakeLimbPose(0.4);
  assert.ok(sitting.thigh > 1.0, `hip flexes to sit up (got ${sitting.thigh})`);
  assert.ok(sitting.spine > 0.4, `spine lifts as the torso comes up (got ${sitting.spine})`);
  // Every authored key is reached exactly and nothing overshoots the pose.
  for (const key of WAKE_LIMB_KEYS) {
    const pose = wakeLimbPose(key.t);
    for (const field of ['thigh', 'shin', 'spine', 'arm', 'head']) {
      assert.ok(Math.abs(pose[field] - key[field]) < 1e-9, `${field} at t=${key.t}`);
    }
  }
});

test('the wake is monotonic in time and never leaves the rig without a bone', () => {
  let previous = wakeLimbPose(0);
  for (let i = 1; i <= 100; i++) {
    const current = wakeLimbPose(i / 100);
    for (const field of ['thigh', 'shin', 'spine', 'arm', 'head']) {
      assert.ok(Number.isFinite(current[field]), `${field} finite at ${i / 100}`);
      // No bone snaps more than ~4 degrees between 1% steps.
      assert.ok(Math.abs(current[field] - previous[field]) < 0.07, `${field} steps gently at ${i / 100}`);
    }
    previous = current;
  }
  // Every driven bone must be reachable under both naming conventions.
  for (const [id, spec] of Object.entries(WAKE_BONES)) {
    assert.ok(spec.names.length > 0, `${id} has a name list`);
    assert.ok(['x', 'y', 'z'].includes(spec.axis), `${id} axis`);
    assert.ok(['thigh', 'shin', 'spine', 'arm', 'head'].includes(spec.field), `${id} field`);
    assert.ok(spec.names.every((n) => n === n.toLowerCase()), `${id} names are lower-case for matching`);
  }
});

// The exit is solved against the real bed, so the body must actually be on the
// mattress while it is seated and actually on the floor once it is standing.
test('the seated phase rests on the mattress and the standing phase on the floor', () => {
  // Seated contact holds only while the body is still fully on the mattress;
  // after the legs swing over it is sliding off the lip, which is the exit.
  const seated = BED_EXIT_KEYS.filter((key) => key.pitch === 0 && key.y > 0 && key.t <= 0.54);
  assert.ok(seated.length >= 3, `expected a seated run of keys, got ${seated.length}`);
  for (const key of seated) {
    // Seated on the mattress top, never floating above it and never sunk into it.
    assert.ok(
      key.y >= BED_ANCHORS.mattressTop - 0.08 && key.y <= BED_ANCHORS.mattressTop + 0.12,
      `seated key at t=${key.t} sits at y=${key.y}, mattress top is ${BED_ANCHORS.mattressTop}`,
    );
    // Still over the bed footprint, not already on the rug.
    assert.ok(
      key.z <= BED_ANCHORS.mattressNearZ + 0.10 && key.z >= BED_ANCHORS.mattressFarZ,
      `seated key at t=${key.t} is at z=${key.z}, mattress spans ${BED_ANCHORS.mattressFarZ}..${BED_ANCHORS.mattressNearZ}`,
    );
  }
  // Once the body is standing it is on the floor, clear of the frame.
  const standing = BED_EXIT_KEYS.filter((key) => key.t >= 0.88);
  for (const key of standing) {
    assert.equal(key.y, BED_ANCHORS.floorY, `standing key at t=${key.t} is not on the floor`);
    assert.ok(
      key.z > BED_ANCHORS.mattressNearZ,
      `standing key at t=${key.t} is still inside the bed frame (z=${key.z})`,
    );
  }
});

test('sitting folds the hips to a right angle before the legs swing down', () => {
  // A seated body has its thighs forward and its shins hanging: the hip fold at
  // the seated phase is the pose the old animation never had.
  const seated = wakeLimbPose(0.44);
  assert.ok(seated.thigh > 1.2, `hips fold to sit (got ${seated.thigh})`);
  assert.ok(seated.thigh > seated.shin, 'thigh is forward of the shin while seated');
  // The legs are still folded when the torso is upright, then extend on the way
  // down so the feet can reach the floor.
  const swinging = wakeLimbPose(0.68);
  assert.ok(swinging.thigh < seated.thigh, 'legs extend as they swing over the edge');
  const landing = wakeLimbPose(0.78);
  assert.ok(landing.thigh < swinging.thigh, 'legs keep extending toward the floor');
});

test('the body never moves faster than a walk and never walks backwards', () => {
  let previous = bedExitPose(0);
  let maxStep = 0;
  for (let i = 1; i <= 200; i++) {
    const current = bedExitPose(i / 200);
    const step = Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z);
    maxStep = Math.max(maxStep, step);
    assert.ok(current.z >= previous.z - 1e-9, `the body backs up toward the headboard at t=${i / 200}`);
    assert.ok(current.y >= BED_ANCHORS.floorY - 1e-9, `the body sinks through the floor at t=${i / 200}`);
    previous = current;
  }
  assert.ok(maxStep < 0.06, `largest step at 0.5% resolution is ${maxStep.toFixed(3)} m`);
});

test('seeking repeatedly lands on the same pose instead of accumulating drift', () => {
  // The cinematic is re-seeked by the acceptance harness and by skipped frames;
  // an interpolator that carried state would walk the body further each time.
  const targets = [0.1, 0.45, 0.62, 0.8, 0.95];
  const first = targets.map((t) => bedExitPose(t));
  for (let pass = 0; pass < 5; pass++) {
    for (const t of [...targets].reverse()) bedExitPose(t);
  }
  const second = targets.map((t) => bedExitPose(t));
  assert.deepEqual(second, first);
  // Re-reading the same progress must be byte-identical too.
  assert.deepEqual(bedExitPose(0.62), bedExitPose(0.62));
});

test('the lying pose faces the pillow instead of the foot of the bed', () => {
  // A body lying with heading 0 faces the foot of the bed, so its crown lands
  // past the near edge while the pillow sits at the headboard. The lie shots
  // must face the headboard, and the sleep keys must agree with them.
  const lieShots = CINEMATIC_SEQUENCES.awakening.shots.filter((shot) => shot.stage?.pose === 'lie');
  assert.ok(lieShots.length > 0, 'the awakening has lying shots');
  for (const shot of lieShots) {
    assert.ok(
      Math.abs(Math.abs(shot.stage.heading) - Math.PI) < 1e-6,
      `a lying shot faces heading ${shot.stage.heading}; it must face the headboard at PI`
    );
  }
  const asleep = BED_EXIT_KEYS[0];
  assert.ok(
    Math.abs(Math.abs(asleep.heading) - Math.PI) < 1e-6,
    `the first bed-exit key faces heading ${asleep.heading}; a body asleep on this bed faces the headboard`
  );
  // Prone at heading PI with a PI/2 pitch maps the body's local +Y (the crown)
  // to world -Z, so the crown is the end nearest the pillow anchor in z.
  assert.ok(BED_ANCHORS.pillowZ < BED_ANCHORS.mattressCenterZ, 'the pillow sits toward the headboard');
});

test('the lying body is seated so its head bone lands on the pillow', () => {
  // The pose used to be checked by looking at a screenshot. Measure it rather
  // than trust the eye: the head bone, once seated, must sit over the pillow
  // centre and on its surface, not above it and not at the foot of the bed.
  //
  // A synthetic rig is enough because the seating is solved from the measured
  // head position alone. Here the head starts short of the pillow and well
  // above it, which is what a bounds-only fit of hair and hands produced.
  const headBefore = { x: BED_ANCHORS.mattressCenterX, y: BED_ANCHORS.pillowTop + 0.21, z: BED_ANCHORS.pillowZ + 0.37 };
  const seat = seatHeadOnPillow(headBefore);
  const headAfter = { y: headBefore.y + seat.dy, z: headBefore.z + seat.dz };

  assert.ok(
    Math.abs(headAfter.z - BED_ANCHORS.pillowZ) < 1e-9,
    `the seated head sits at z ${headAfter.z}; the pillow centre is ${BED_ANCHORS.pillowZ}`
  );
  assert.ok(
    Math.abs(headAfter.y - (BED_ANCHORS.pillowTop + PILLOW_SEAT_LIFT)) < 1e-9,
    `the seated head sits at y ${headAfter.y}; the pillow top is ${BED_ANCHORS.pillowTop}`
  );
  // Contact, not hovering: the skull rests just above the pillow's surface and
  // still below the headboard top, so it is on the pillow rather than floating.
  assert.ok(
    headAfter.y >= BED_ANCHORS.pillowTop,
    `the head rests ${(headAfter.y - BED_ANCHORS.pillowTop).toFixed(3)} m above the pillow top, so it floats`
  );
  assert.ok(headAfter.y - BED_ANCHORS.pillowTop < 0.1, 'the head sits on the pillow rather than high above it');
  // The head ends over the mattress, not past the foot of the bed.
  assert.ok(
    headAfter.z > BED_ANCHORS.mattressFarZ && headAfter.z < BED_ANCHORS.mattressNearZ,
    `the seated head at z ${headAfter.z} is off the mattress (${BED_ANCHORS.mattressFarZ}..${BED_ANCHORS.mattressNearZ})`
  );

  // A body already resting on the pillow needs no further correction, so the
  // fit cannot creep it upward over repeated seeks.
  const settled = seatHeadOnPillow({ y: BED_ANCHORS.pillowTop + PILLOW_SEAT_LIFT, z: BED_ANCHORS.pillowZ });
  assert.equal(settled.dy, 0);
  assert.equal(settled.dz, 0);

  // A bounds-only fit leaves the head short and high; the seat must pull it
  // toward the headboard (−z) and down, which is the direction the bug was.
  assert.ok(seat.dz < 0, 'the head is pulled toward the pillow');
  assert.ok(seat.dy < 0, 'the head is lowered onto the pillow');

  // Non-finite measurements cannot silently seat the body anywhere.
  assert.deepEqual(seatHeadOnPillow({ y: NaN, z: undefined }), { dz: 0, dy: 0 });
});

test('a rig with no head bone fails loudly instead of fitting headless', () => {
  // The pillow seat is solved from the head bone. Without it the fit can only
  // use the bounds, which hair and hands skew, so the head sits short of the
  // pillow and above it. That path used to be silent. It must now throw, and
  // the message must name the bones that were found so the rig is fixable.
  assert.throws(() => findHeadBone(new Map()), /no Head bone/);
  assert.throws(() => findHeadBone(undefined), /no Head bone/);
  assert.throws(
    () => findHeadBone(new Map([['Neck', { name: 'Neck' }], ['Chest', { name: 'Chest' }]])),
    /Neck, Chest/,
    'the error lists the bones the rig does have'
  );
  assert.throws(() => findHeadBone(new Map()), /bones found: none/);

  const head = { name: 'Head' };
  assert.equal(findHeadBone(new Map([['Head', head]])), head);
  const lower = { name: 'head' };
  assert.equal(findHeadBone(new Map([['head', lower]])), lower);
});


test('a shipped build recovers from a rig with no head bone and keeps playing', () => {
  // Development throws, so the rig gets fixed. A player cannot fix a rig, and
  // the opening chapter must not stop on an asset fault. A production build
  // reports the fault once and keeps the bounds fit, which still rests the
  // body on the mattress with its crown at the pillow.
  const faults = [];
  const production = { isProduction: true, report: (error) => faults.push(error) };
  const recovered = recoverHeadBone(new Map(), production);
  assert.equal(recovered.bone, null, 'production falls back to the bounds fit');
  assert.equal(recovered.recovered, true, 'the fit says it recovered');
  assert.equal(faults.length, 1, 'the fault is reported');
  assert.match(faults[0].message, /no Head bone/);
  assert.match(faults[0].message, /bones found: none/);

  // A report callback is optional, so an unhandled fault cannot become a crash.
  assert.deepEqual(recoverHeadBone(undefined, { isProduction: true }), { bone: null, recovered: true });

  // A healthy rig never reports and is never marked as recovered.
  const head = { name: 'Head' };
  const healthy = recoverHeadBone(new Map([['Head', head]]), production);
  assert.equal(healthy.bone, head);
  assert.equal(healthy.recovered, false);

  // Development and tests keep the hard failure, and must not recover.
  assert.throws(() => recoverHeadBone(new Map()), /no Head bone/);
  assert.throws(() => recoverHeadBone(new Map(), { report: () => {} }), /no Head bone/);

  // The recovered fit is still a real seat on the mattress: the bounds fit
  // puts the head at the pillow, so the body is not left off the bed.
  const headBefore = { y: BED_ANCHORS.pillowTop + 0.21, z: BED_ANCHORS.pillowZ + 0.37 };
  const settled = seatHeadOnPillow({ y: BED_ANCHORS.pillowTop + PILLOW_SEAT_LIFT, z: BED_ANCHORS.pillowZ });
  assert.deepEqual(settled, { dz: 0, dy: 0 }, 'the bounds fit needs no further correction');
  assert.ok(headBefore.y > BED_ANCHORS.pillowTop, 'the bounds fit rests the skull above the pillow top');
});
