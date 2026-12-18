/** Wave 62 — W1-37/W1-50, W3-15/16/17/19. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { assetReferencesFor, assetUsageReport, forgetAssetUsage, recordAssetUsage } from '../src/assets/usage.js';
import { auditSummary, runCoreAudit } from '../src/core/milestone-audit.js';
import { applyRetargetProfile, boneNameMap, renameRigBone } from '../src/character/retarget.js';
import { IK_CHAINS, setPoleTarget, solveIKChain } from '../src/character/ik-controls.js';
import { createCharacter } from '../src/character/humanoid.js';
import { retryMocapStart, retryableMocapError } from '../src/anim/mocap-retry.js';

test('W1-37 asset usage references dedupe, report and forget', () => {
  const asset = { id: 'asset-1', name: 'Hero', kind: 'character' };
  let refs = recordAssetUsage([], asset, { type: 'object', id: 'char-1', name: 'Nova' });
  refs = recordAssetUsage(refs, asset, { type: 'object', id: 'char-1' });
  refs = recordAssetUsage(refs, asset, { type: 'clip', id: 'clip-1', name: 'Wave' });
  assert.equal(refs.length, 2);
  assert.equal(assetReferencesFor(refs, 'asset-1').length, 2);
  const report = assetUsageReport(refs, [asset, { id: 'asset-2', name: 'Unused', kind: 'object' }]);
  assert.equal(report[0].count, 2);
  assert.equal(report[1].count, 0);
  assert.equal(forgetAssetUsage(refs, { assetId: 'asset-1', type: 'clip' }).length, 1);
});

test('W1-50 core audit reports pass, blocked and invalid probes', () => {
  const pass = runCoreAudit(Object.fromEntries(
    ['project-format', 'project-roundtrip', 'asset-exchange', 'timeline-persistence', 'material-recovery', 'rig-recovery', 'film-recovery', 'budget-guard']
      .map((id) => [id, () => ({ ok: true })]),
  ));
  assert.equal(pass.ok, true);
  assert.equal(pass.status, 'ready');
  assert.match(auditSummary(pass), /8\/8/);
  const blocked = runCoreAudit({ 'project-format': () => ({ ok: false, detail: 'bad version' }) });
  assert.equal(blocked.status, 'blocked');
  assert.match(auditSummary(blocked), /bad version/);
});

function fakeRig() {
  const bone = new THREE.Bone();
  bone.name = 'mixamorig:LeftArm';
  const char = {
    id: 'char-1',
    bones: { 'mixamorig:LeftArm': bone },
    rest: { 'mixamorig:LeftArm': new THREE.Quaternion() },
    restPositions: { 'mixamorig:LeftArm': new THREE.Vector3(0, 1, 0) },
  };
  const clip = { id: 'clip-1', tracks: [{ targetId: 'char-1', bone: 'mixamorig:LeftArm', path: 'quaternion', keys: [] }] };
  return { char, clip };
}

test('W3-16 renaming a bone carries the rest maps and clip tracks', () => {
  const { char, clip } = fakeRig();
  const result = renameRigBone(char, 'mixamorig:LeftArm', 'UpperArmL', { clips: [clip] });
  assert.equal(result.ok, true);
  assert.equal(char.bones.UpperArmL.name, 'UpperArmL');
  assert.equal(char.bones['mixamorig:LeftArm'], undefined);
  assert.ok(char.rest.UpperArmL);
  assert.equal(clip.tracks[0].bone, 'UpperArmL');
  assert.equal(renameRigBone(char, 'UpperArmL', 'UpperArmL').ok, true);
});

test('W3-17 retarget profiles map source names and apply them', () => {
  const mapped = boneNameMap(['mixamorig:LeftArm', 'Unknown'], 'mixamo');
  assert.equal(mapped.map['mixamorig:LeftArm'], 'UpperArmL');
  assert.equal(mapped.map.Unknown, 'Unknown');
  const { char, clip } = fakeRig();
  const result = applyRetargetProfile(char, 'mixamo', { clips: [clip] });
  assert.equal(result.ok, true);
  assert.equal(char.bones.UpperArmL.name, 'UpperArmL');
  assert.equal(clip.tracks[0].bone, 'UpperArmL');
});

test('W3-15 IK pole hints solve a real chain', () => {
  const char = createCharacter({ name: 'IK Tester' });
  assert.ok(char.bones[IK_CHAINS.legL.upper]);
  const pole = setPoleTarget(char, 'legL', [0, 0.5, 1]);
  assert.deepEqual(pole.pole, [0, 0.5, 1]);
  const before = char.bones[IK_CHAINS.legL.lower].quaternion.clone();
  const result = solveIKChain(char, 'legL', [0.1, 0.55, 0.15]);
  assert.equal(result.ok, true);
  assert.notDeepEqual(char.bones[IK_CHAINS.legL.lower].quaternion.toArray(), before.toArray());
});

test('W3-19 mocap retry retries transient failures only', async () => {
  assert.equal(retryableMocapError('The camera is busy or could not be read.'), true);
  assert.equal(retryableMocapError('Camera permission was denied.'), false);
  let calls = 0;
  const transient = await retryMocapStart(async () => {
    calls += 1;
    if (calls < 2) throw new Error('Pose AI could not load (network fetch failed).');
    return { session: 'ready' };
  }, { wait: async () => {} });
  assert.equal(transient.ok, true);
  assert.equal(transient.attempts, 2);
  let permanentCalls = 0;
  const permanent = await retryMocapStart(async () => {
    permanentCalls += 1;
    throw new Error('Camera permission was denied.');
  }, { wait: async () => {} });
  assert.equal(permanent.ok, false);
  assert.equal(permanentCalls, 1);
});
