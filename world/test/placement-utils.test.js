import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  snap, snapPosition, snapHeading, VALID_HEADINGS, validateDimension,
  buildDoor, setDoorOpen, validateDoors, buildHinge, buildHandle,
} from '../src/world/game/placement-utils.js';

test('snap rounds to the grid', () => {
  assert.equal(snap(1.07, 0.05), 1.05);
  assert.equal(snap(1.08, 0.05), 1.1);
  assert.equal(snap(0, 0.05), 0);
});

test('snapPosition snaps all three axes', () => {
  const p = snapPosition({ x: 1.07, y: 2.03, z: 3.08 }, 0.05);
  assert.ok(Math.abs(p.x - 1.05) < 1e-9);
  assert.ok(Math.abs(p.y - 2.05) < 1e-9);
  assert.ok(Math.abs(p.z - 3.1) < 1e-9);
});

test('snapHeading returns a cardinal angle', () => {
  assert.equal(snapHeading(0), 0);
  assert.equal(snapHeading(Math.PI / 2), Math.PI / 2);
  // 45 degrees is between 0 and 90; nearest is 0 within tolerance of the list.
  const snapped = snapHeading(Math.PI / 4);
  assert.ok(VALID_HEADINGS.includes(snapped));
});

test('validateDimension clamps to real preset', () => {
  assert.equal(validateDimension('door', 10), 0.82);
  assert.equal(validateDimension('fridge', 100), 0.7);
  assert.equal(validateDimension('sofa', 0.5), 2.1);
  assert.equal(validateDimension('unknown', 5), 5);
});

test('buildDoor creates a group with leaf, frame, hinges and handle', () => {
  const { group, leaf } = buildDoor({ id: 'test-door', width: 0.82, height: 2.1 });
  assert.ok(group instanceof THREE.Group);
  assert.equal(group.name, 'door-test-door');
  assert.ok(leaf);
  assert.ok(group.userData.door);
  const hasHinge = group.children.some((c) => c.name && c.name.includes('hinge'));
  const hasHandle = group.children.some((c) => c.name && c.name.includes('handle'));
  assert.ok(hasHinge, 'door has hinges');
  assert.ok(hasHandle, 'door has a handle');
});

test('setDoorOpen rotates the leaf and clamps open to 0..1', () => {
  const { group } = buildDoor({ id: 'd', hingeSide: 1 });
  setDoorOpen(group, 1);
  assert.equal(group.userData.open, 1);
  setDoorOpen(group, -5);
  assert.equal(group.userData.open, 0);
  setDoorOpen(group, 5);
  assert.equal(group.userData.open, 1);
});

test('validateDoors reports non-cardinal headings and bad open values', () => {
  const doors = [
    { id: 'a', heading: Math.PI / 4, open: 0.5 },
    { id: 'b', heading: 0, open: 1.5 },
    { id: 'c', width: 5 },
  ];
  const problems = validateDoors(doors);
  assert.ok(problems.length >= 3);
  assert.ok(problems.some((p) => p.includes('heading')));
  assert.ok(problems.some((p) => p.includes('open')));
  assert.ok(problems.some((p) => p.includes('width')));
});

test('buildHinge and buildHandle produce meshes', () => {
  const hinge = buildHinge({ side: 1 });
  assert.ok(hinge.plate instanceof THREE.Mesh);
  assert.ok(hinge.pin instanceof THREE.Mesh);
  const handle = buildHandle({ side: 1 });
  assert.ok(handle.rosette instanceof THREE.Mesh);
  assert.ok(handle.lever instanceof THREE.Mesh);
});
