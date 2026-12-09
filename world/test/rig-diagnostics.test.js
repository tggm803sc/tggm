import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { invalidTransforms, limbStretch, competingOwners, diagnoseRig, isRigHealthy } from '../src/world/game/rig-diagnostics.js';

test('invalidTransforms flags NaN positions', () => {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.position.set(NaN, 0, 0);
  root.add(bone);
  const issues = invalidTransforms(root);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, 'position');
});

test('invalidTransforms accepts a clean rig', () => {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.position.set(0, 1, 0);
  root.add(bone);
  assert.equal(invalidTransforms(root).length, 0);
});

test('limbStretch flags stretched limbs', () => {
  const bone = new THREE.Bone();
  bone.position.set(0, 2, 0);
  const issues = limbStretch([bone], [1], 0.15);
  assert.equal(issues.length, 1);
});

test('limbStretch accepts in-tolerance limbs', () => {
  const bone = new THREE.Bone();
  bone.position.set(0, 1.05, 0);
  const issues = limbStretch([bone], [1], 0.15);
  assert.equal(issues.length, 0);
});

test('competingOwners flags duplicate bone writers', () => {
  const issues = competingOwners([{ bone: 'thigh.L', owner: 'walk' }, { bone: 'thigh.L', owner: 'sit' }]);
  assert.equal(issues.length, 1);
});

test('competingOwners accepts single owners', () => {
  const issues = competingOwners([{ bone: 'thigh.L', owner: 'walk' }, { bone: 'thigh.R', owner: 'walk' }]);
  assert.equal(issues.length, 0);
});

test('diagnoseRig and isRigHealthy agree', () => {
  const root = new THREE.Group();
  const bone = new THREE.Bone();
  bone.position.set(0, 1, 0);
  root.add(bone);
  const report = diagnoseRig({ root, bones: [bone], restLengths: [1], owners: [] });
  assert.equal(isRigHealthy(report), true);
});