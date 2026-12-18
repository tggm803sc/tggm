/**
 * Render budget policy: the ladder order, its timing rules, LOD selection and
 * the shape of the report the acceptance run quotes.
 *
 * These are the parts of adaptive quality that must not be guessed at runtime.
 * If the order is wrong the player loses resolution before a shadow they never
 * noticed; if the hysteresis is wrong a scene sitting on the budget line
 * flickers between two looks; if LOD is not monotonic, objects pop *back* into
 * more detail as they move away.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HYSTERESIS,
  LADDER_STEPS,
  buildRenderReport,
  createRenderLadder,
  lodDistancesFor,
  lodLevelFor,
  percentile,
  softwareRendererFrom,
  summariseMergeCandidates,
} from '../src/world/game/render-budget.js';

const BUDGET_60 = 1000 / 60;

function ladder(overrides = {}) {
  return createRenderLadder({ targetFps: 60, warmupMs: 2000, sustainMs: 1000, recoverMs: 4000, startedAt: 0, ...overrides });
}

test('the ladder spends its levers in the documented order', () => {
  const policy = ladder();
  const slow = BUDGET_60 * 3;
  const spent = [];
  let now = 2000;
  // One sustained window per rung, plus one extra second each time the ladder
  // needs to start a fresh over-budget window.
  for (let i = 0; i < LADDER_STEPS.length * 3; i += 1) {
    now += 600;
    const decision = policy.observe({ frameMs: slow, now });
    if (decision.changed) spent.push(decision.lever);
    if (spent.length === LADDER_STEPS.length) break;
  }
  assert.deepEqual(spent, ['shadows', 'ao', 'resolution', 'drawDistance', 'post']);
  assert.equal(policy.step, LADDER_STEPS.length);
});

test('nothing is spent during the warm-up, however bad the frames are', () => {
  const policy = ladder({ warmupMs: 2000 });
  let decision = policy.observe({ frameMs: 400, now: 0 });
  assert.equal(decision.changed, false);
  assert.equal(decision.reason, 'warmup');
  decision = policy.observe({ frameMs: 400, now: 1500 });
  assert.equal(decision.changed, false);
  assert.equal(policy.step, 0, 'shader compilation is not a performance problem');
  // The first window after warm-up starts the clock but still does not act.
  decision = policy.observe({ frameMs: 400, now: 2100 });
  assert.equal(decision.changed, false);
  assert.equal(policy.step, 0);
});

test('one slow window is not enough: the overrun must be sustained', () => {
  const policy = ladder({ sustainMs: 1000 });
  policy.observe({ frameMs: 50, now: 2000 });
  const early = policy.observe({ frameMs: 50, now: 2600 });
  assert.equal(early.changed, false, '600 ms of overrun is below the 1000 ms bar');
  const late = policy.observe({ frameMs: 50, now: 3000 });
  assert.equal(late.changed, true);
  assert.equal(late.lever, 'shadows');
});

test('a frame inside the hysteresis band changes nothing, however long it lasts', () => {
  const policy = ladder();
  // Spend one rung so recovery is meaningful.
  policy.observe({ frameMs: 60, now: 2000 });
  policy.observe({ frameMs: 60, now: 3100 });
  assert.equal(policy.step, 1);
  // Between budget*HYSTERESIS (14.17 ms) and budget (16.67 ms): not slow enough
  // to step up, not fast enough to earn a step back.
  let now = 3200;
  for (let i = 0; i < 40; i += 1) {
    now += 500;
    const decision = policy.observe({ frameMs: BUDGET_60 * 0.95, now });
    assert.equal(decision.changed, false, `no change at ${now} ms`);
  }
  assert.equal(policy.step, 1, 'the ladder cannot oscillate on noise around the budget');
});

test('recovery needs the full window under the hysteresis line, then holds', () => {
  const policy = ladder({ recoverMs: 4000 });
  policy.observe({ frameMs: 60, now: 2000 });
  policy.observe({ frameMs: 60, now: 3100 });
  assert.equal(policy.step, 1);
  const fast = BUDGET_60 * HYSTERESIS * 0.8;
  // 3 s is not enough.
  policy.observe({ frameMs: fast, now: 3600 });
  const almost = policy.observe({ frameMs: fast, now: 6600 });
  assert.equal(almost.changed, false);
  assert.equal(almost.reason, 'under budget, recovering');
  const recovered = policy.observe({ frameMs: fast, now: 7600 });
  assert.equal(recovered.changed, true, 'after 4 s under the line one rung comes back');
  assert.equal(recovered.lever, null);
  // And it cannot immediately spend it again.
  const rebound = policy.observe({ frameMs: 60, now: 7900 });
  assert.equal(rebound.changed, false);
});

test('the ladder never goes below zero or above the last rung', () => {
  const policy = ladder({ recoverMs: 100, sustainMs: 100 });
  let now = 2000;
  for (let i = 0; i < 20; i += 1) {
    now += 200;
    policy.observe({ frameMs: 400, now });
  }
  assert.equal(policy.step, LADDER_STEPS.length);
  for (let i = 0; i < 20; i += 1) {
    now += 200;
    policy.observe({ frameMs: 1, now });
  }
  assert.equal(policy.step, 0);
});

test('reset gives a new profile a clean slate and a new warm-up', () => {
  const policy = ladder();
  policy.observe({ frameMs: 60, now: 2000 });
  policy.observe({ frameMs: 60, now: 3100 });
  assert.equal(policy.step, 1);
  policy.reset({ now: 10000, nextProfile: 'mobile-low', nextTargetFps: 30 });
  assert.equal(policy.step, 0);
  assert.equal(policy.targetFps, 30);
  const warm = policy.observe({ frameMs: 200, now: 10500 });
  assert.equal(warm.changed, false);
  assert.equal(warm.reason, 'warmup');
});

test('LOD thresholds scale with draw distance and selection is monotonic', () => {
  assert.deepEqual(lodDistancesFor(220), [0, 22, 55, 110]);
  assert.deepEqual(lodDistancesFor(90), [0, 9, 22.5, 45]);
  const distances = lodDistancesFor(220);
  let previous = 0;
  for (let distance = 0; distance < 400; distance += 0.5) {
    const level = lodLevelFor(distance, { distances });
    assert.ok(level >= previous, `distance ${distance} must not select a lower level than the one before it`);
    previous = level;
    assert.ok(level >= 0 && level < distances.length);
  }
  assert.equal(lodLevelFor(0, { distances }), 0);
  assert.equal(lodLevelFor(21.9, { distances }), 0);
  assert.equal(lodLevelFor(22, { distances }), 1);
  assert.equal(lodLevelFor(110, { distances }), 3);
  assert.equal(lodLevelFor(9999, { distances }), 3);
  assert.equal(lodLevelFor(-5, { distances }), 0, 'negative distances clamp to the nearest level');
});

test('LOD fractions are the same shape whatever the draw distance', () => {
  for (const drawDistance of [90, 125, 220, 300]) {
    const distances = lodDistancesFor(drawDistance);
    assert.equal(distances.length, 4);
    assert.equal(distances[0], 0);
    assert.ok(distances[1] < distances[2] && distances[2] < distances[3]);
    const ratio = distances[3] / drawDistance;
    assert.ok(ratio > 0.49 && ratio < 0.51, `the last LOD covers half of ${drawDistance} m`);
  }
});

function mesh(material, triangles = 12, extra = {}) {
  return {
    isMesh: true,
    material,
    children: [],
    userData: {},
    geometry: { getAttribute: () => ({ count: triangles * 3 }) },
    ...extra,
  };
}

test('merge candidates group static meshes by material and skip what cannot merge', () => {
  const brick = { uuid: 'mat-brick', name: 'brick' };
  const road = { uuid: 'mat-road', name: 'road' };
  const nodes = [
    mesh(brick, 40),
    mesh(brick, 2),
    mesh(brick, 3),
    mesh(road, 100),
    mesh(road, 5),
    mesh(road, 5),
    mesh(road, 5),
    mesh(brick, 1, { isInstancedMesh: true }),
    mesh(brick, 1, { isSkinnedMesh: true }),
    mesh(brick, 1, { children: [{}] }),
    mesh(brick, 1, { userData: { dynamic: true } }),
  ];
  const scene = { traverse: (fn) => nodes.forEach(fn) };
  const summary = summariseMergeCandidates(scene);
  assert.equal(summary.instanced, 1);
  assert.equal(summary.skinned, 1);
  assert.equal(summary.meshes, 7, 'static stand-alone meshes only');
  assert.equal(summary.groups.length, 2);
  assert.equal(summary.groups[0].name, 'road');
  assert.equal(summary.groups[0].triangles, 115, 'geometry without an index counts positions / 3');
  assert.equal(summary.mergeable, 7);
  assert.deepEqual(summariseMergeCandidates(null), { groups: [], mergeable: 0, meshes: 0, instanced: 0, skinned: 0 });
});

test('percentiles ignore an empty window and round to a tenth of a millisecond', () => {
  assert.equal(percentile([], 50), 0);
  assert.equal(percentile([10, 20, 30, 40], 50), 20);
  assert.equal(percentile([10, 20, 30, 40], 95), 40);
  assert.equal(percentile([16.666, 33.333], 50), 16.7);
});

test('a report reports measurements, not the profile label', () => {
  const policy = ladder();
  policy.observe({ frameMs: 60, now: 2000 });
  policy.observe({ frameMs: 60, now: 3100 });
  const report = buildRenderReport({
    graphics: {
      profile: 'pc-high',
      label: 'PC · High',
      shadows: false,
      ambientOcclusion: false,
      stats: { drawCalls: 1423, triangles: 667489, programs: 41, fps: 55, frameMs: 18.2 },
      memory: { textures: 49, geometries: 812 },
    },
    ladder: policy,
    frameSamples: [14, 16, 18, 22, 40],
    mergeCandidates: { groups: [{ key: 'a', name: 'brick', count: 12, triangles: 400 }], mergeable: 12, meshes: 300, instanced: 18, skinned: 4 },
    adaptiveScale: 0.8,
    software: true,
  });
  assert.equal(report.draws, 1423);
  assert.equal(report.triangles, 667489);
  assert.equal(report.textures, 49);
  assert.equal(report.programs, 41);
  assert.equal(report.step, 1);
  assert.equal(report.lever, 'shadows');
  assert.equal(report.frameMsP50, 18);
  assert.equal(report.frameMsP95, 40);
  assert.equal(report.adaptiveScale, 0.8);
  assert.equal(report.software, true, 'a software rasteriser is reported as such');
  assert.equal(report.mergeableMeshes, 12);
  assert.equal(report.mergeCandidates.length, 1);
  for (const key of ['profile', 'draws', 'triangles', 'textures', 'programs', 'step', 'stepReason', 'frameMsP50', 'frameMsP95', 'changes', 'shadows']) {
    assert.ok(key in report, `report carries ${key}`);
  }
});

test('software renderers are recognised from the device string', () => {
  assert.equal(softwareRendererFrom({ renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))' }), true);
  assert.equal(softwareRendererFrom({ renderer: 'llvmpipe (LLVM 15.0.7, 256 bits)' }), true);
  assert.equal(softwareRendererFrom({ renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11' }), false);
  assert.equal(softwareRendererFrom({}), null);
});

test('switching to 30 FPS recomputes the ladder frame budget', () => {
  const policy = ladder();
  policy.reset({ now: 10000, nextProfile: 'mobile-low', nextTargetFps: 30 });
  assert.ok(Math.abs(policy.budgetMs - 1000 / 30) < 1e-8);
  for (let now = 12000; now <= 18000; now += 500) {
    assert.equal(policy.observe({ frameMs: 33.3, now }).changed, false);
  }
  assert.equal(policy.step, 0);
  policy.reset({ now: 19000, nextProfile: 'pc-high', nextTargetFps: 60 });
  assert.ok(Math.abs(policy.budgetMs - BUDGET_60) < 1e-8);
  policy.observe({ frameMs: 33.3, now: 21000 });
  assert.equal(policy.observe({ frameMs: 33.3, now: 22000 }).changed, true);
});

test('invalid timing samples cannot spend or restore a quality rung', () => {
  const policy = ladder();
  policy.observe({ frameMs: 60, now: 2000 });
  assert.equal(policy.observe({ frameMs: NaN, now: 2500 }).reason, 'invalid sample');
  assert.equal(policy.observe({ frameMs: 60, now: 3100 }).changed, false);
  assert.equal(policy.observe({ frameMs: 60, now: 4100 }).changed, true);
  for (const now of [5000, 10000, 20000]) {
    assert.equal(policy.observe({ frameMs: 0, now }).changed, false);
  }
  assert.equal(policy.step, 1);
});

test('a capped mobile renderer can recover quality at its 30 FPS ceiling', () => {
  const policy = ladder();
  policy.reset({ nextProfile: 'mobile-low', nextTargetFps: 27, nextCapped: true });
  policy.observe({ frameMs: 50, now: 2000 });
  policy.observe({ frameMs: 50, now: 3100 });
  assert.equal(policy.step, 1);
  policy.observe({ frameMs: 34, now: 3600 });
  assert.equal(policy.observe({ frameMs: 34, now: 7600 }).direction, 'down');
  assert.equal(policy.step, 0);
});
