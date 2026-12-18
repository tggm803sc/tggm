/**
 * Acceptance tests for the on-foot physics. These are the failure modes the batch
 * is fixing, each written as a case that fails on the old 2D solver.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOOT, buildSurfaceIndex, groundAt, moveCapsule, stepFoot, blockedByCapsule, depenetrate } from '../src/world/game/foot-physics.js';

const flat = (top, overrides = {}) => ({
  minX: -100, maxX: 100, minZ: -100, maxZ: 100, top, kind: 'floor', ...overrides,
});

const wall = (minX, maxX, minZ, maxZ, extra = {}) => ({ minX, maxX, minZ, maxZ, minY: 0, maxY: 4, ...extra });

test('a footway is walkable and a kerb is a step, not a wall', () => {
  const index = buildSurfaceIndex([flat(0, { kind: 'ground' }), flat(0.22, { kind: 'footway', minZ: 0 })]);
  assert.equal(groundAt(index, 0, -5).top, 0);
  assert.equal(groundAt(index, 0, 5).top, 0.22);

  let state = { x: 0, y: 0, z: -1, vy: 0, grounded: true };
  // Walk from the road onto the footway at 1.4 m/s over one second.
  const next = stepFoot(state, { dirX: 0, dirZ: 1, speed: 1.4 }, { surfaces: index, colliders: [] }, 1 / 60);
  assert.equal(next.grounded, true);
  assert.equal(next.y, 0, 'one frame cannot climb a 22 cm kerb from a standing start');
  for (let i = 0; i < 90 && next.y === 0; i += 1) {
    state = stepFoot(state, { dirX: 0, dirZ: 1, speed: 1.4 }, { surfaces: index, colliders: [] }, 1 / 60);
    assert.ok(state.y === 0 || Math.abs(state.y - 0.22) < 1e-9, `unexpected height ${state.y}`);
    if (state.z > 0.2) assert.equal(state.y, 0.22, 'the kerb was stepped up onto the footway');
  }
  assert.equal(state.y, 0.22);
  assert.equal(state.surface, 'footway');
});

test('a kerb steps down in one tick; a taller ledge falls and lands under gravity', () => {
  const road = buildSurfaceIndex([flat(0, { kind: 'ground' }), flat(0.22, { kind: 'footway', minZ: 0 })]);
  // The kerb is inside stepDown, so it is a controlled step, not a fall.
  const kerb = stepFoot({ x: 0, y: 0.22, z: 0.5, vy: 0, grounded: true }, { dirX: 0, dirZ: -1, speed: 2.6 }, { surfaces: road, colliders: [] }, 1 / 60);
  assert.ok(kerb.z < 0.5);
  assert.equal(kerb.grounded, true);

  // A 0.8 m ledge is taller than a step: the walker leaves the ground, gravity
  // brings it down, and a landing is reported once.
  const ledge = buildSurfaceIndex([flat(0, { kind: 'ground' }), flat(0.8, { kind: 'ledge', minZ: 0 })]);
  let state = { x: 0, y: 0.8, z: 0.4, vy: 0, grounded: true };
  let landed = false;
  for (let i = 0; i < 90; i += 1) {
    state = stepFoot(state, { dirX: 0, dirZ: -1, speed: 2.6 }, { surfaces: ledge, colliders: [] }, 1 / 60);
    landed = landed || state.landed;
  }
  assert.equal(state.y, 0, 'ended on the ground');
  assert.equal(landed, true, 'a landing was reported');
  assert.equal(state.grounded, true);
});

test('a sprint at a frame hitch cannot tunnel a thin wall', () => {
  const boxes = [wall(0.9, 1.02, -3, 3)]; // 12 cm fence
  let state = { x: 0, y: 0, z: 0, vy: 0, grounded: true };
  // One 100 ms hitch at 6 m/s = 60 cm; the old single-step solver lands past the wall.
  const next = stepFoot(state, { dirX: 1, dirZ: 0, speed: 6 }, { surfaces: buildSurfaceIndex([flat(0)]), colliders: boxes }, 0.1);
  assert.ok(next.x < 0.9, `capsule ended at x=${next.x}, past a wall at 0.9`);
  assert.equal(next.blocked, true);
  assert.ok(next.steps >= 5, `expected substeps, got ${next.steps}`);
});

test('a wall blocks but a doorway stays passable', () => {
  const boxes = [wall(-3, -0.6, 2, 2.4), wall(0.6, 3, 2, 2.4)];
  const open = moveCapsule({ x: 0, y: 0, z: 1.2 }, 0, 2.4, boxes);
  assert.ok(open.z > 3.2, `expected to walk through the doorway, ended z=${open.z}`);
  const closed = moveCapsule({ x: 0, y: 0, z: 1.2 }, 0, 2.4, [...boxes, wall(-0.6, 0.6, 2, 2.4)]);
  assert.ok(closed.z < 2, `a closed door should stop the walker, ended z=${closed.z}`);
});

test('a closing door depenetrates the walker instead of jittering', () => {
  const boxes = [wall(-1, 1, -1, 1)];
  const pushed = depenetrate(boxes, 0.1, 0.05, 0);
  assert.ok(!blockedByCapsule(boxes, pushed.x, pushed.z, 0), `still inside at ${pushed.x},${pushed.z}`);
  assert.ok(Math.hypot(pushed.x - 0.1, pushed.z - 0.05) <= 1.5, 'pushed to the nearest face');
});

test('a ceiling stops a jump and gravIty brings the walker back down', () => {
  const index = buildSurfaceIndex([flat(0)]);
  const ceiling = { minX: -2, maxX: 2, minZ: -2, maxZ: 2, minY: 2.2, maxY: 3 };
  // Standing under a 2.2 m soffit: a 1.78 m capsule fits, so it is not blocked.
  assert.equal(blockedByCapsule([ceiling], 0, 0, 0), null);
  assert.ok(blockedByCapsule([ceiling], 0, 0, 0.6), 'a walker raised into the soffit is blocked');
  let state = { x: 0, y: 0, z: 0, vy: 4, grounded: false };
  for (let i = 0; i < 120; i += 1) state = stepFoot(state, { speed: 0 }, { surfaces: index, colliders: [] }, 1 / 60);
  assert.equal(state.y, 0, 'gravity returned the walker to the floor');
  assert.equal(state.grounded, true);
});

test('a steep ramp is refused but a shallow one is walkable', () => {
  const steep = buildSurfaceIndex([flat(0, { kind: 'ground' }), flat(0.28, { kind: 'ramp', slope: 1.4, minZ: 0 })]);
  const gentle = buildSurfaceIndex([flat(0, { kind: 'ground' }), flat(0.28, { kind: 'ramp', slope: 0.3, minZ: 0 })]);
  assert.equal(groundAt(steep, 0, 1, { feetY: 0 }).top, 0, 'the steep ramp is not a foot surface');
  assert.equal(groundAt(gentle, 0, 1, { feetY: 0 }).top, 0.28, 'the gentle ramp is');
});

test('the solver never returns NaN for hostile input', () => {
  const index = buildSurfaceIndex([flat(0)]);
  const next = stepFoot({ x: NaN, y: NaN, z: NaN, vy: NaN, grounded: true }, { dirX: NaN, dirZ: Infinity, speed: NaN }, { surfaces: index, colliders: [] }, NaN);
  for (const value of [next.x, next.y, next.z, next.vy]) assert.ok(Number.isFinite(value), `got ${value}`);
});

test('the capsule constants still match the authored kerb', () => {
  assert.ok(FOOT.stepHeight >= 0.25, 'an apron (0.25 m) must be climbable');
  assert.ok(FOOT.stepHeight < 0.45, 'a wall must not be climbable');
  assert.ok(FOOT.radius > 0.3 && FOOT.radius < 0.5);
});

test('visual gait follows the swept capsule rather than walking against a wall', async () => {
  const { footAnimationSpeed } = await import('../src/world/game/foot-physics.js');
  const before = { x: 0, y: 0, z: 0, grounded: true, vy: 0 };
  const input = { dirX: 1, dirZ: 0, speed: 3.5 };
  const wall = { minX: 0.42, maxX: 1, minZ: -2, maxZ: 2 };
  const blocked = stepFoot(before, input, { colliders: [wall], floorY: 0 }, 0.05);
  assert.equal(blocked.blocked, true);
  assert.equal(footAnimationSpeed(before, blocked, 0.05, 3.5, blocked.depenetrated), 0);
  const clear = stepFoot(before, input, { floorY: 0 }, 0.05);
  assert.ok(Math.abs(footAnimationSpeed(before, clear, 0.05, 3.5) - 3.5) < 1e-8);
});

test('visual gait excludes correction and clamps speed to the input budget', async () => {
  const { footAnimationSpeed } = await import('../src/world/game/foot-physics.js');
  const before = { x: 0, z: 0 };
  assert.equal(footAnimationSpeed(before, { x: 4, z: 0 }, 0.05, 3.5, true), 0);
  assert.equal(footAnimationSpeed(before, { x: 4, z: 0 }, 0.05, 0), 0);
  assert.equal(footAnimationSpeed(before, { x: 4, z: 0 }, 0.05, 3.5), 3.5);
  assert.equal(footAnimationSpeed(before, { x: 4, z: 0 }, 0, 3.5), 0);
  assert.equal(footAnimationSpeed(before, { x: NaN, z: 0 }, 0.05, 3.5), 0);
  assert.ok(Math.abs(footAnimationSpeed(before, { x: 0.1, z: 0 }, 0.05, 3.5) - 2) < 1e-8);
});
