/**
 * Motion engine acceptance tests.
 *
 * These are the contracts the runtime will rely on: every state pair has a
 * decision, IK hits its target or reports the clamp, blend weights are a
 * partition of one, a foot lands on uneven ground, retargeting keeps direction,
 * and the mobile tier actually reduces work.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MOTION_STATES,
  STATE_LIST,
  TRANSITIONS,
  validateTransition,
  canTransition,
  createMotionMachine,
  stepMachine,
  solveTwoBoneIK,
  normalizeWeights,
  blendPoses,
  groundSampler,
  placeFoot,
  retargetPose,
  DETAIL_TIERS,
  detailTier,
  shouldUpdate,
  poseForTier,
  blendSampleCount,
} from '../src/character/motion-engine.js';

const STATES = Object.values(MOTION_STATES);

test('every state pair has a decision with a reason', () => {
  let allowed = 0;
  let rejected = 0;
  for (const from of STATES) {
    for (const to of STATES) {
      const decision = canTransition(from, to);
      assert.equal(typeof decision.allowed, 'boolean', `${from} -> ${to} has no decision`);
      assert.equal(typeof decision.reason, 'string', `${from} -> ${to} has no reason`);
      assert.ok(decision.reason.length > 0, `${from} -> ${to} has an empty reason`);
      if (decision.allowed) {
        allowed += 1;
        assert.ok(Number.isFinite(decision.blend), `${from} -> ${to} has no blend time`);
      } else {
        rejected += 1;
      }
    }
  }
  // 81 pairs; the table is deliberately sparse, so both sides must be non-empty.
  assert.equal(allowed + rejected, STATES.length * STATES.length);
  assert.ok(allowed > 10, `only ${allowed} transitions are allowed`);
  assert.ok(rejected > 10, `only ${rejected} transitions are rejected`);
});

test('the table only lists states that exist and never transitions to itself', () => {
  for (const [from, targets] of Object.entries(TRANSITIONS)) {
    assert.ok(STATES.includes(from), `${from} is a real state`);
    for (const to of Object.keys(targets)) {
      assert.ok(STATES.includes(to), `${from} -> ${to} targets a real state`);
      assert.notEqual(from, to, `${from} does not transition to itself`);
    }
  }
});

test('speed bands and blockers reject with a specific reason', () => {
  const tooFast = validateTransition('idle', 'walk', { speed: 4 });
  assert.equal(tooFast.allowed, false);
  assert.match(tooFast.reason, /speed 4 above walk band/);

  const blocked = validateTransition('idle', 'enter', { speed: 0, blockerDistance: 0.2 });
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason, /needs 0.9 m/);

  const clear = validateTransition('idle', 'enter', { speed: 0, blockerDistance: 1.4 });
  assert.equal(clear.allowed, true);
  assert.equal(clear.instant, true, 'entering a vehicle cuts, it does not blend through the door');

  const same = validateTransition('walk', 'walk');
  assert.equal(same.allowed, false);
  assert.match(same.reason, /already in walk/);
});

test('the machine follows only validated transitions', () => {
  const machine = createMotionMachine();
  const enter = stepMachine(machine, { desired: 'enter', speed: 0, blockerDistance: 2, dt: 0.016 });
  assert.equal(enter.allowed, true);
  assert.equal(machine.state, 'enter');

  const walkFromCar = stepMachine(machine, { desired: 'walk', speed: 0, blockerDistance: 2, dt: 0.016 });
  assert.equal(walkFromCar.allowed, false, 'a player inside a car cannot walk out of it');
  assert.equal(machine.state, 'enter');
  assert.ok(machine.timeInState > 0, 'time in state accumulates while a transition is refused');
});

test('two-bone IK reaches a reachable target and clamps an unreachable one', () => {
  const root = { x: 0, y: 0, z: 0 };
  const reachable = solveTwoBoneIK({
    root,
    target: { x: 0.3, y: -0.4, z: 0.2 },
    pole: { x: 0, y: 0, z: 1 },
    lengthA: 0.45,
    lengthB: 0.44,
  });
  assert.equal(reachable.reached, true);
  assert.equal(reachable.clamped, false);
  const error = Math.hypot(reachable.end.x - 0.3, reachable.end.y + 0.4, reachable.end.z - 0.2);
  assert.ok(error < 1e-6, `end misses the target by ${error}`);
  const segmentA = Math.hypot(reachable.mid.x, reachable.mid.y, reachable.mid.z);
  const segmentB = Math.hypot(reachable.end.x - reachable.mid.x, reachable.end.y - reachable.mid.y, reachable.end.z - reachable.mid.z);
  assert.ok(Math.abs(segmentA - 0.45) < 1e-6, 'upper bone keeps its length');
  assert.ok(Math.abs(segmentB - 0.44) < 1e-6, 'lower bone keeps its length');

  const far = solveTwoBoneIK({
    root,
    target: { x: 0, y: -3, z: 0 },
    pole: { x: 0, y: 0, z: 1 },
    lengthA: 0.45,
    lengthB: 0.44,
  });
  assert.equal(far.clamped, true);
  assert.equal(far.reached, false);
  assert.ok(Math.abs(far.end.y + 0.89) < 1e-6, `straightened chain reaches ${-far.end.y} m, expected 0.89`);

  const folded = solveTwoBoneIK({
    root,
    target: { x: 0, y: 0, z: 0 },
    pole: { x: 0, y: 0, z: 1 },
    lengthA: 0.45,
    lengthB: 0.44,
  });
  assert.equal(folded.clamped, true, 'a target inside the minimum reach is clamped too');
});

test('IK is deterministic for the same inputs', () => {
  const args = { root: { x: 1, y: 2, z: 3 }, target: { x: 1.2, y: 1.6, z: 3.3 }, pole: { x: 0, y: 1, z: 0 }, lengthA: 0.4, lengthB: 0.4 };
  assert.deepEqual(solveTwoBoneIK(args), solveTwoBoneIK(args));
});

test('blend weights sum to one and positions interpolate', () => {
  const a = { bones: { hips: { position: { x: 0, y: 0, z: 0 } } } };
  const b = { bones: { hips: { position: { x: 2, y: 0, z: 0 } } } };
  const blended = blendPoses([
    { name: 'walk', weight: 3, pose: a },
    { name: 'run', weight: 1, pose: b },
  ]);
  assert.ok(Math.abs(blended.bones.hips.position.x - 0.5) < 1e-9, 'a 3:1 blend lands a quarter of the way');

  const weights = normalizeWeights([
    { name: 'a', weight: 2 },
    { name: 'b', weight: 2 },
  ]);
  assert.ok(Math.abs(weights.reduce((sum, clip) => sum + clip.weight, 0) - 1) < 1e-12);

  const zeros = normalizeWeights([
    { name: 'a', weight: 0 },
    { name: 'b', weight: 0 },
  ]);
  assert.equal(zeros.reduce((sum, clip) => sum + clip.weight, 0), 1, 'zero weights fall back to the first clip');
});

test('blended rotations stay unit quaternions', () => {
  const q = (angle) => ({ x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) });
  const blended = blendPoses([
    { name: 'a', weight: 1, pose: { bones: { spine: { rotation: q(0) } } } },
    { name: 'b', weight: 1, pose: { bones: { spine: { rotation: q(Math.PI / 2) } } } },
  ]);
  const r = blended.bones.spine.rotation;
  const len = Math.hypot(r.x, r.y, r.z, r.w);
  assert.ok(Math.abs(len - 1) < 1e-9, `blended quaternion length ${len}`);
});

test('foot placement puts the sole on uneven ground', () => {
  const terrain = (x) => (x < 0.5 ? 0 : x < 1.5 ? 0.12 : 0.3);
  const sampler = groundSampler(terrain);
  assert.equal(sampler(0.2, 0), 0);
  assert.equal(sampler(1.0, 0), 0.12);
  assert.equal(sampler(3.0, 0), 0.3);

  [0.2, 1.0, 2.4].forEach((x) => {
    // The pelvis rides over the foot it is placing, as it does in a stride.
    const groundHere = terrain(x);
    const hip = { x, y: 0.92 + groundHere, z: 0 };
    const placed = placeFoot({ hip, foot: { x, y: 0, z: 0 }, ground: terrain, ankleHeight: 0.09 });
    const ground = terrain(x);
    assert.equal(placed.groundY, ground, `sampled ground at x=${x}`);
    assert.ok(Math.abs(placed.soleY - ground) < 1e-9, `sole sits on the ground at x=${x} (sole ${placed.soleY}, ground ${ground})`);
    assert.equal(placed.solution.clamped, false, `leg reaches the ground at x=${x}`);
  });

  const kerbGrid = groundSampler({ heights: [[0, 0], [0.2, 0.4]], cell: 1, originX: 0, originZ: 0 });
  assert.equal(kerbGrid(1, 1), 0.4);
  assert.equal(kerbGrid(9, 9), 0.4, 'outside the grid clamps to the edge');
});

test('retargeting preserves bone direction and applies destination lengths', () => {
  const source = {
    bones: {
      hips: { position: { x: 0, y: 0, z: 0 } },
      thigh: { position: { x: 0, y: -0.45, z: 0 } },
      shin: { position: { x: 0, y: -0.89, z: 0 } },
    },
  };
  const retargeted = retargetPose(source, {
    sourceBones: ['hips', 'thigh', 'shin'],
    targetBones: ['hips', 'thigh', 'shin'],
    targetLengths: { hips: 0, thigh: 0.55, shin: 0.5 },
    parentOf: { thigh: 'hips', shin: 'thigh' },
  });
  assert.equal(retargeted.bones.thigh.position.y, -0.55);
  assert.ok(Math.abs(retargeted.bones.shin.position.y + 1.05) < 1e-9, 'shin stacks on the retargeted thigh');

  const diagonal = {
    bones: { hips: { position: { x: 0, y: 0, z: 0 } }, thigh: { position: { x: 0.3, y: -0.4, z: 0 } } },
  };
  const scaled = retargetPose(diagonal, {
    sourceBones: ['hips', 'thigh'],
    targetBones: ['hips', 'thigh'],
    targetLengths: { thigh: 1 },
    parentOf: { thigh: 'hips' },
  });
  const dir = { x: scaled.bones.thigh.position.x, y: scaled.bones.thigh.position.y };
  const len = Math.hypot(dir.x, dir.y);
  assert.ok(Math.abs(len - 1) < 1e-9, `retargeted bone length ${len}`);
  assert.ok(Math.abs(dir.x / len - 0.6) < 1e-9, 'direction preserved');
  assert.ok(Math.abs(dir.y / len + 0.8) < 1e-9, 'direction preserved');
});

test('the mobile tier reduces work', () => {
  const bones = {};
  for (let index = 0; index < 40; index += 1) {
    bones[`joint-${index}`] = { position: { x: index, y: 0, z: 0 } };
  }
  const pose = { bones };
  const high = poseForTier(pose, detailTier('high'));
  const low = poseForTier(pose, detailTier('low'), { priority: ['joint-0', 'joint-1'] });
  assert.equal(high.dropped, 0, 'high tier keeps every joint');
  assert.ok(low.dropped > high.dropped, 'low tier drops joints');
  assert.ok(Object.keys(low.bones).length <= DETAIL_TIERS.low.jointBudget);
  assert.ok(low.bones['joint-0'] && low.bones['joint-1'], 'priority joints survive the budget');

  assert.equal(shouldUpdate(detailTier('high'), 1), true);
  assert.equal(shouldUpdate(detailTier('low'), 1), false);
  assert.equal(shouldUpdate(detailTier('low'), 3), true);
  assert.ok(blendSampleCount(detailTier('low')) < blendSampleCount(detailTier('high')));

  // Unknown tiers fall back to high rather than crashing.
  assert.equal(detailTier('ultra').jointBudget, DETAIL_TIERS.high.jointBudget);
  assert.equal(STATE_LIST.length, STATES.length);
});
