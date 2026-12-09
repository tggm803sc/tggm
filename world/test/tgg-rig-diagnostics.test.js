import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  validateAnimationSequence,
  detectCompetingTransforms,
  validateBoneHierarchy,
  validateLegGeometry,
  validateLegDeformationSequence,
} from '../src/world/game/tgg-rig-diagnostics.js';

const ALL_BONES = [
  'Hips', 'Spine', 'Chest', 'Neck', 'Head',
  'ShoulderL', 'UpperArmL', 'ForearmL', 'HandL',
  'ShoulderR', 'UpperArmR', 'ForearmR', 'HandR',
  'ThighL', 'ShinL', 'FootL',
  'ThighR', 'ShinR', 'FootR',
];

const PARENT_MAP = {
  Hips: null,
  Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck',
  ShoulderL: 'Chest', UpperArmL: 'ShoulderL', ForearmL: 'UpperArmL', HandL: 'ForearmL',
  ShoulderR: 'Chest', UpperArmR: 'ShoulderR', ForearmR: 'UpperArmR', HandR: 'ForearmR',
  ThighL: 'Hips', ShinL: 'ThighL', FootL: 'ShinL',
  ThighR: 'Hips', ShinR: 'ThighR', FootR: 'ShinR',
};

function makeMockBone(name) {
  return {
    name,
    parent: null,
    children: [],
    isBone: true,
    getWorldPosition: (target = new THREE.Vector3()) => target,
  };
}

function buildCompleteRig() {
  const bones = {};
  const boneList = [];
  ALL_BONES.forEach((name) => {
    const bone = makeMockBone(name);
    bones[name] = bone;
    boneList.push(bone);
  });
  ALL_BONES.forEach((name) => {
    const parentName = PARENT_MAP[name];
    if (parentName) {
      bones[name].parent = bones[parentName];
      bones[parentName].children.push(bones[name]);
    }
  });
  return { bones, boneList };
}

test('validateAnimationSequence accepts a valid sequence', () => {
  const result = validateAnimationSequence([
    { position: { x: 0, z: 0 }, rotation: { x: 0, y: 0 } },
    { position: { x: 1, z: 0 }, rotation: { x: 0, y: 0 } },
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.issues.length, 0);
});

test('validateAnimationSequence rejects empty and invalid input', () => {
  assert.equal(validateAnimationSequence([]).ok, false);
  assert.equal(validateAnimationSequence(null).ok, false);
  assert.equal(validateAnimationSequence([{ position: { x: 0, z: 0 } }, { position: { x: 6, z: 0 } }]).ok, false);
  assert.equal(validateAnimationSequence([{ rotation: { x: 10, y: 0 } }]).ok, false);
});

test('detectCompetingTransforms finds duplicate targets', () => {
  const writers = [
    { target: 'BoneA' },
    { target: 'BoneB' },
    { target: 'BoneA' },
  ];
  assert.deepEqual(detectCompetingTransforms(writers), ['BoneA']);
  assert.deepEqual(detectCompetingTransforms([{ target: 'X' }, { target: 'Y' }]), []);
  assert.deepEqual(detectCompetingTransforms(null), []);
  assert.deepEqual(detectCompetingTransforms([]), []);
});

test('validateBoneHierarchy accepts a complete rig', () => {
  const char = buildCompleteRig();
  const result = validateBoneHierarchy(char);
  assert.equal(result.ok, true, result.issues.join(' '));
});

test('validateBoneHierarchy reports missing bones and orphans', () => {
  const { bones, boneList } = buildCompleteRig();
  delete bones.Spine;
  boneList.splice(boneList.findIndex((b) => b.name === 'Spine'), 1);
  bones.ThighL.parent = { name: 'MissingBone', isBone: true };
  const char = { bones, boneList };
  const result = validateBoneHierarchy(char);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.includes('missing bone')));
  assert.ok(result.issues.some((i) => i.includes('missing parent')));
});

test('validateBoneHierarchy detects circular parent chains', () => {
  const char = buildCompleteRig();
  char.bones.Hips.parent = char.bones.ShinL;
  char.bones.ShinL.children.push(char.bones.Hips);
  const result = validateBoneHierarchy(char);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.includes('circular')));
});

test('validateLegGeometry accepts symmetric legs', () => {
  const bones = {};
  const makeBone = (name, p) => ({
    name,
    getWorldPosition: (target = new THREE.Vector3()) => target.set(p.x, p.y, p.z),
  });
  bones.ThighL = makeBone('ThighL', { x: 0.1, y: 0.6, z: 0 });
  bones.ShinL = makeBone('ShinL', { x: 0.1, y: 0.1, z: 0 });
  bones.FootL = makeBone('FootL', { x: 0.1, y: 0, z: 0 });
  bones.ThighR = makeBone('ThighR', { x: -0.1, y: 0.6, z: 0 });
  bones.ShinR = makeBone('ShinR', { x: -0.1, y: 0.1, z: 0 });
  bones.FootR = makeBone('FootR', { x: -0.1, y: 0, z: 0 });
  const char = { bones };
  const result = validateLegGeometry(char);
  assert.equal(result.ok, true, result.issues.join(' '));
});

test('validateLegGeometry rejects degenerate and asymmetric legs', () => {
  const bones = {};
  const makeBone = (name, p) => ({
    name,
    getWorldPosition: (target = new THREE.Vector3()) => target.set(p.x, p.y, p.z),
  });
  // Thigh and shin at the same point: zero-length segments.
  bones.ThighL = makeBone('ThighL', { x: 0, y: 1, z: 0 });
  bones.ShinL = makeBone('ShinL', { x: 0, y: 1, z: 0 });
  bones.FootL = makeBone('FootL', { x: 0, y: 1, z: 0 });
  bones.ThighR = makeBone('ThighR', { x: 0.1, y: 0.6, z: 0 });
  bones.ShinR = makeBone('ShinR', { x: 0.1, y: 0.1, z: 0 });
  bones.FootR = makeBone('FootR', { x: 0.1, y: 0, z: 0 });
  const char = { bones };
  const result = validateLegGeometry(char);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.includes('length')));
});

test('validateLegDeformationSequence accepts stable frames', () => {
  const frames = [
    { hipsPos: { y: 1.0 }, footL: { y: 0 }, footR: { y: 0 }, kneeL: { y: 0.5 }, kneeR: { y: 0.5 } },
    { hipsPos: { y: 1.01 }, footL: { y: 0 }, footR: { y: 0 }, kneeL: { y: 0.5 }, kneeR: { y: 0.5 } },
    { hipsPos: { y: 0.99 }, footL: { y: 0 }, footR: { y: 0 }, kneeL: { y: 0.5 }, kneeR: { y: 0.5 } },
  ];
  assert.equal(validateLegDeformationSequence(frames).ok, true);
  assert.equal(validateLegDeformationSequence([]).ok, false);
});

test('validateLegDeformationSequence flags hip bounce and foot slip', () => {
  const frames = [
    { hipsPos: { y: 1.0 }, footL: { y: 0 }, footR: { y: 0 } },
    { hipsPos: { y: 1.3 }, footL: { y: 0 }, footR: { y: 0 } },
    { hipsPos: { y: 1.3 }, footL: { y: -0.05 }, footR: { y: 0 } },
  ];
  const result = validateLegDeformationSequence(frames);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.includes('hip height')));
  assert.ok(result.issues.some((i) => i.includes('foot slipping')));
});
