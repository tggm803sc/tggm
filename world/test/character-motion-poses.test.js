/**
 * Character motion poses: the gait phase must accumulate (a speed change mid
 * stride cannot teleport the legs), running must lean and pump, and the
 * sit/drive poses must fold hips, knees AND arms by the same weight so a
 * seated figure never hangs its arms through the cushion.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import '../scripts/lib/dom-shims.mjs';

import { defaultAvatarConfig } from '../src/world/avatar-config.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { animateAvatar } from '../src/world/game/meshes.js';

const avatar = defaultAvatarConfig({ name: 'Motion Test' });
const build = () => buildStudioCharacter(avatar, { seed: 7 });

test('gait phase is continuous across a speed change (no swing teleport)', () => {
  const character = build();
  const rig = character.userData.rig;
  animateAvatar(character, { speed: 2, time: 0.0, delta: 0.016 });
  animateAvatar(character, { speed: 2, time: 0.016, delta: 0.016 });
  const before = rig.legs[0].rotation.x;
  // Double the speed for one step: the swing may grow, it must not jump phase.
  animateAvatar(character, { speed: 5, time: 0.032, delta: 0.016 });
  const after = rig.legs[0].rotation.x;
  assert.ok(Math.abs(after - before) < 0.35, `swing jumped ${before} -> ${after}`);
  assert.ok(rig._gaitPhase > 0, 'phase accumulates on the rig');
});

test('running leans the figure forward and pumps bent elbows', () => {
  const walk = build();
  animateAvatar(walk, { speed: 1.6, time: 0.4, delta: 0.05 });
  const run = build();
  animateAvatar(run, { speed: 6.5, time: 0.4, delta: 0.05 });
  const runRig = run.userData.rig;
  const walkRig = walk.userData.rig;
  assert.ok(runRig.root.rotation.x > walkRig.root.rotation.x + 0.05,
    `run lean ${runRig.root.rotation.x} should exceed walk ${walkRig.root.rotation.x}`);
  assert.ok(runRig.elbows[0].rotation.x > walkRig.elbows[0].rotation.x + 0.4,
    `run elbows ${runRig.elbows[0].rotation.x} should pump past walk ${walkRig.elbows[0].rotation.x}`);
});

test('sit pose folds hips, knees and arms by the same weight', () => {
  const character = build();
  const rig = character.userData.rig;
  animateAvatar(character, { speed: 0, time: 0.2, delta: 0.05, pose: 'sit', poseWeight: 0.5 });
  assert.ok(Math.abs(rig.legs[0].rotation.x + Math.PI / 4) < 0.05,
    `half-sit hip should be mid-fold, got ${rig.legs[0].rotation.x}`);
  assert.ok(rig.arms[0].rotation.x < -0.15, `arms settle toward thighs, got ${rig.arms[0].rotation.x}`);
  animateAvatar(character, { speed: 0, time: 0.25, delta: 0.05, pose: 'sit', poseWeight: 1 });
  assert.ok(Math.abs(rig.legs[0].rotation.x - (-Math.PI / 2)) < 0.02, 'full sit hip is horizontal');
  assert.ok(Math.abs(rig.knees[0].rotation.x - Math.PI / 2) < 0.02, 'full sit knee folds back');
  assert.ok(rig.root.rotation.x < 0.05, 'sit clears the run lean');
});

test('drive pose raises the hands toward a wheel and releases cleanly', () => {
  const character = build();
  const rig = character.userData.rig;
  animateAvatar(character, { speed: 0, time: 0.2, delta: 0.05, pose: 'drive', poseWeight: 1 });
  assert.ok(rig.arms[0].rotation.x < -0.8, `driver arms forward, got ${rig.arms[0].rotation.x}`);
  assert.ok(rig.elbows[0].rotation.x > 0.6, `driver elbows bent, got ${rig.elbows[0].rotation.x}`);
  // Standing up again (no pose) returns legs toward the walk cycle.
  animateAvatar(character, { speed: 0, time: 0.3, delta: 0.05 });
  assert.ok(Math.abs(rig.legs[0].rotation.x) < 1e-6, 'legs rest after standing');
});
