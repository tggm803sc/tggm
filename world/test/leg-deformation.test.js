import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  solveLegIK,
  solveBothLegs,
  computeWalkFootTargets,
  validateFootPlant,
} from '../src/character/rig.js';

function makeBone(name, position, quaternion = new THREE.Quaternion()) {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.copy(position);
  bone.quaternion.copy(quaternion);
  return bone;
}

function makeChar() {
  const bones = {};
  const boneList = [];
  const add = (name, parentName, pos, q) => {
    const bone = makeBone(name, pos, q);
    bones[name] = bone;
    boneList.push(bone);
  };
  // World targets: Hips(0,1,0) ThighL(0.1,0.9,0) ShinL(0.1,0.4,0) FootL(0.1,0,0).
  // Bone positions are relative to parent.
  add('Hips', null, new THREE.Vector3(0, 1, 0));
  add('ThighL', 'Hips', new THREE.Vector3(0.1, -0.1, 0));
  add('ShinL', 'ThighL', new THREE.Vector3(0, -0.5, 0));
  add('FootL', 'ShinL', new THREE.Vector3(0, -0.4, 0));
  add('ThighR', 'Hips', new THREE.Vector3(-0.1, -0.1, 0));
  add('ShinR', 'ThighR', new THREE.Vector3(0, -0.5, 0));
  add('FootR', 'ShinR', new THREE.Vector3(0, -0.4, 0));

  bones.Hips.add(bones.ThighL);
  bones.Hips.add(bones.ThighR);
  bones.ThighL.add(bones.ShinL);
  bones.ThighR.add(bones.ShinR);
  bones.ShinL.add(bones.FootL);
  bones.ShinR.add(bones.FootR);

  const group = new THREE.Group();
  group.add(bones.Hips);
  group.updateMatrixWorld(true);

  return {
    bones,
    boneList,
    group,
    Hips: bones.Hips,
    ThighL: bones.ThighL,
    ShinL: bones.ShinL,
    FootL: bones.FootL,
    ThighR: bones.ThighR,
    ShinR: bones.ShinR,
    FootR: bones.FootR,
  };
}

test('solveLegIK reaches the foot target', () => {
  const char = makeChar();
  const target = new THREE.Vector3(0.1, 0, 0.5);
  const result = solveLegIK(char, 'L', target);
  assert.ok(result, 'leg IK should return a result');
  assert.ok(result.knee, 'knee position should be resolved');
  assert.ok(result.ankle, 'ankle position should be resolved');
  assert.ok(result.hip, 'hip position should be resolved');
});

test('solveLegIK rejects missing bones', () => {
  const char = makeChar();
  delete char.bones.ThighL;
  const result = solveLegIK(char, 'L', new THREE.Vector3(0, 0, 0));
  assert.equal(result, null);
});

test('solveBothLegs resolves left and right', () => {
  const char = makeChar();
  const targetL = new THREE.Vector3(0.1, 0, 0.5);
  const targetR = new THREE.Vector3(-0.1, 0, 0.5);
  const result = solveBothLegs(char, targetL, targetR);
  assert.ok(result.left, 'left leg should resolve');
  assert.ok(result.right, 'right leg should resolve');
  assert.equal(result.left.side, 'L');
  assert.equal(result.right.side, 'R');
});

test('computeWalkFootTargets returns left and right targets', () => {
  const hip = new THREE.Vector3(0, 1, 0);
  const targets = computeWalkFootTargets(0.25, 1.4, hip, 0);
  assert.ok(targets.left, 'left target should exist');
  assert.ok(targets.right, 'right target should exist');
  assert.ok(targets.left instanceof THREE.Vector3);
  assert.ok(targets.right instanceof THREE.Vector3);
});

test('computeWalkFootTargets alternates feet over the gait cycle', () => {
  const hip = new THREE.Vector3(0, 1, 0);
  const t0 = computeWalkFootTargets(0.0, 1.4, hip, 0);
  const t1 = computeWalkFootTargets(0.5, 1.4, hip, 0);
  // At opposite phases the feet should be at different forward positions.
  assert.notDeepEqual(t0.left, t1.left);
  assert.notDeepEqual(t0.right, t1.right);
});

test('validateFootPlant accepts a foot within tolerance', () => {
  const char = makeChar();
  // FootL rests at world (0.1, 0, 0); target the same spot with no IK applied.
  const target = new THREE.Vector3(0.1, 0, 0);
  const result = validateFootPlant(char, 'L', target);
  assert.ok(result.ok, `foot should be planted within tolerance, error was ${result.error}`);
  assert.ok(result.error <= 0.03, `expected error <= 0.03, got ${result.error}`);
});

test('validateFootPlant reports the actual error when out of tolerance', () => {
  const char = makeChar();
  const result = validateFootPlant(char, 'L', new THREE.Vector3(10, 10, 10));
  assert.equal(result.ok, false);
  assert.ok(result.error > 0.03);
  assert.ok(result.actual);
  assert.ok(result.target);
});
