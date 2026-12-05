/**
 * Wave 12 — WebGL context-loss recovery and bone track mirroring.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setupStudio } from '../test-support/studio-harness.js';
import { mirrorBoneName, mirrorBoneTracks, mirrorKeyValue, seek, validateClip } from '../src/anim/timeline.js';
import { getContextRecoveryReport } from '../src/core/scene.js';
import { contextRecoveryReport, createContextRecovery, noteContextLost, noteContextRestored } from '../src/core/context-loss.js';

test('context recovery tracks losses and restorations without a renderer', () => {
  const sceneSource = readFileSync(new URL('../src/core/scene.js', import.meta.url), 'utf8');
  assert.match(sceneSource, /webglcontextlost/);
  assert.match(sceneSource, /webglcontextrestored/);
  assert.match(sceneSource, /event\.preventDefault\(\)/);
  assert.match(sceneSource, /viewport:context-lost/);
  assert.match(sceneSource, /viewport:context-restored/);
  assert.match(sceneSource, /if \(view\.contextLost\)/, 'the render loop must pause while the context is gone');
  assert.match(sceneSource, /contextRecoveryReport/, 'the recovery state must be reportable');
});

test('context loss state reports lost until it is restored', () => {
  const recovery = createContextRecovery();
  assert.deepEqual(contextRecoveryReport(recovery), {
    state: 'ready',
    losses: 0,
    restorations: 0,
    lastEventAt: null,
  });
  assert.equal(getContextRecoveryReport().state, 'ready', 'the live renderer starts with no losses');

  const first = noteContextLost(recovery, { at: 100 });
  assert.equal(first.lost, true);
  assert.equal(recovery.losses, 1);
  assert.match(first.message, /Graphics context lost/);
  assert.equal(contextRecoveryReport(recovery).state, 'lost');
  assert.equal(recovery.lastEventAt, 100);

  const second = noteContextLost(recovery, { at: 200 });
  assert.match(second.message, /2 times this session/);

  const restored = noteContextRestored(recovery, { at: 300 });
  assert.equal(restored.message, 'Graphics restored.');
  assert.equal(recovery.lost, false);
  assert.equal(contextRecoveryReport(recovery).state, 'ready');
  assert.deepEqual(
    [recovery.losses, recovery.restorations, recovery.lastEventAt],
    [2, 1, 300],
  );
});

test('bone names mirror across the rig sides and never invent a side', () => {
  assert.equal(mirrorBoneName('UpperArmL'), 'UpperArmR');
  assert.equal(mirrorBoneName('UpperArmR'), 'UpperArmL');
  assert.equal(mirrorBoneName('arm.l'), 'arm.r');
  assert.equal(mirrorBoneName('leg-r'), 'leg-l');
  assert.equal(mirrorBoneName('ThighR'), 'ThighL');
  assert.equal(mirrorBoneName('Hips'), null);
  assert.equal(mirrorBoneName('Head'), null);
  assert.equal(mirrorBoneName(''), null);
  assert.equal(mirrorBoneName(null), null);
  assert.equal(mirrorBoneName('L'), null, 'a bare side letter is not a bone');
});

test('key values mirror across the YZ plane', () => {
  assert.deepEqual(mirrorKeyValue([0.2, 0.3, 0.4, 0.8], 'quaternion'), [0.2, -0.3, -0.4, 0.8]);
  assert.deepEqual(mirrorKeyValue([1, 2, 3], 'position'), [-1, 2, 3]);
  assert.deepEqual(mirrorKeyValue([0, 0, 0, 1], 'quaternion'), [0, -0, -0, 1]);
  assert.equal(mirrorKeyValue([0, 0, 1], 'rotation'), null, 'Euler angles cannot be mirrored unambiguously');
  assert.equal(mirrorKeyValue(0.5, 'expr:smile'), null);
  assert.equal(mirrorKeyValue([0.2, 0.3], 'quaternion'), null);
  assert.equal(mirrorKeyValue([1, 2], 'position'), null);
});

test('mirroring copies left bone tracks onto the right bones', () => {
  const studio = setupStudio();
  const clip = studio.baseClip;
  const char = studio.char;
  assert.ok(char.bones.UpperArmR, 'the rig has both arms');
  clip.tracks = [
    {
      targetId: char.id,
      bone: 'UpperArmL',
      path: 'quaternion',
      keys: [
        { t: 0, v: [0, 0, 0, 1], ease: 'linear' },
        { t: 1, v: [0.2, 0.3, 0.4, 0.8], ease: 'easeOut' },
      ],
    },
    { targetId: char.id, bone: 'Hips', path: 'position', keys: [{ t: 0, v: [0.5, 1, 0] }] },
    { targetId: char.id, bone: 'TailL', path: 'quaternion', keys: [{ t: 0, v: [0, 0, 0, 1] }] },
  ];

  const result = mirrorBoneTracks(clip);
  assert.equal(result.ok, true, result.message);
  assert.deepEqual(result.bones, ['UpperArmR']);
  assert.match(result.message, /Mirrored 1 bone track/);

  const mirrored = clip.tracks.find((track) => track.bone === 'UpperArmR');
  assert.ok(mirrored);
  assert.equal(mirrored.path, 'quaternion');
  assert.deepEqual(mirrored.keys[1], { t: 1, v: [0.2, -0.3, -0.4, 0.8], ease: 'easeOut' });
  assert.equal(clip.tracks.some((track) => track.bone === 'TailR'), false, 'a missing counterpart bone is skipped');
  assert.equal(clip.tracks.filter((track) => track.bone === 'Hips').length, 1, 'centre bones have no mirror');

  seek(1);
  assert.deepEqual(char.bones.UpperArmR.quaternion.toArray(), mirrored.keys[1].v);

  const again = mirrorBoneTracks(clip);
  assert.equal(again.ok, true);
  assert.equal(clip.tracks.filter((track) => track.bone === 'UpperArmR').length, 1, 'mirroring overwrites instead of duplicating');

  const filtered = mirrorBoneTracks(clip, { bones: ['Hips'] });
  assert.equal(filtered.ok, false, 'only sided bones can be mirrored');
  assert.match(filtered.message, /No left\/right bone tracks/);

  assert.equal(validateClip(clip).ok, true, validateClip(clip).errors.join(' '));
});
