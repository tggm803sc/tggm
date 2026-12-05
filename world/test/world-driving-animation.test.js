import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { createDrivingAnimator } from '../src/world/game/driving-animation.js';

function authoredFigure() {
  const model = new THREE.Group();
  const names = [
    'UpperArm.L', 'UpperArm.R', 'LowerArm.L', 'LowerArm.R',
    'Foot.L', 'Foot.R', 'Head', 'Neck', 'Chest', 'Hips',
  ];
  names.forEach((name) => {
    const bone = new THREE.Bone();
    bone.name = name;
    model.add(bone);
  });
  return { model, role: 'sit' };
}

test('authored driving layer turns the wheel arms and responds to pedals', () => {
  const figure = authoredFigure();
  const animator = createDrivingAnimator({ figure });
  assert.equal(animator.kind, 'authored');
  const upperLeft = figure.model.getObjectByName('UpperArm.L');
  const upperRight = figure.model.getObjectByName('UpperArm.R');
  const footLeft = figure.model.getObjectByName('Foot.L');
  const footRight = figure.model.getObjectByName('Foot.R');
  const rest = upperLeft.quaternion.clone();

  animator.update({ steer: 0.8, throttle: 1, brake: 1, speed: 6, time: 2 });
  assert.notEqual(upperLeft.quaternion.x, rest.x, 'the left arm moves toward the wheel');
  assert.notEqual(upperLeft.quaternion.y, rest.y, 'the left arm has a grip angle');
  assert.notEqual(upperRight.quaternion.x, rest.x, 'the right arm moves too');
  assert.notEqual(footLeft.quaternion.x, 0, 'the left foot works the brake');
  assert.notEqual(footRight.quaternion.x, 0, 'the right foot works the accelerator');
  assert.equal(animator.last.steer, 0.8);
  assert.equal(animator.last.throttle, 1);
  assert.equal(animator.last.brake, 1);
  assert.equal(animator.last.speed, 6);
  assert.equal(animator.last.state, 'manual', 'without a state machine the layer reports manual, not a fake state');
  assert.ok(Number.isFinite(animator.last.look));

  animator.reset();
  assert.equal(upperLeft.quaternion.x, rest.x, 'reset restores the seated pose');
});

test('procedural fallback receives a driving layer on its shoulder and knee handles', () => {
  const rig = {
    arms: [new THREE.Object3D(), new THREE.Object3D()],
    elbows: [new THREE.Object3D(), new THREE.Object3D()],
    legs: [new THREE.Object3D(), new THREE.Object3D()],
    knees: [new THREE.Object3D(), new THREE.Object3D()],
    headGroup: new THREE.Object3D(),
  };
  rig.legs.forEach((leg) => { leg.rotation.x = -Math.PI / 2; });
  rig.knees.forEach((knee) => { knee.rotation.x = Math.PI / 2; });
  const mesh = new THREE.Group();
  mesh.userData.rig = rig;
  const animator = createDrivingAnimator({ mesh });
  assert.equal(animator.kind, 'procedural');

  animator.update({ steer: -0.5, throttle: 0.8, brake: 0.2, speed: 3, time: 1 });
  assert.notEqual(rig.arms[0].rotation.x, 0, 'fallback arms reach forward');
  assert.notEqual(rig.elbows[1].rotation.x, 0, 'fallback elbow bends');
  assert.notEqual(rig.knees[1].rotation.x, Math.PI / 2, 'fallback accelerator knee moves');
  assert.equal(animator.last.steer, -0.5);
  animator.reset();
  assert.equal(rig.arms[0].rotation.x, 0);
  assert.equal(rig.legs[0].rotation.x, -Math.PI / 2);
});

test('the authored hands solve onto wheel grip points instead of stopping short', () => {
  const model = new THREE.Group();
  ['L', 'R'].forEach((side, index) => {
    const upper = new THREE.Bone();
    upper.name = `UpperArm.${side}`;
    upper.position.set(index === 0 ? -0.2 : 0.2, 1.55, 0);
    const lower = new THREE.Bone();
    lower.name = `LowerArm.${side}`;
    lower.position.set(0, -0.3, 0);
    const hand = new THREE.Bone();
    hand.name = `Hand.${side}`;
    hand.position.set(0, -0.3, 0);
    upper.add(lower);
    lower.add(hand);
    model.add(upper);
  });
  const figure = { model, role: 'sit' };
  const animator = createDrivingAnimator({ figure });
  const left = new THREE.Vector3(-0.23, 1.3, 0.32);
  const right = new THREE.Vector3(0.23, 1.3, 0.32);

  animator.update({ steer: 0.4, throttle: 0.6, time: 1, handTargets: [left, right], grip: 1 });
  assert.ok(animator.last.handGap < 0.02, `both hands close on the rim (gap ${animator.last.handGap})`);
  const leftHand = model.getObjectByName('Hand.L');
  const rightHand = model.getObjectByName('Hand.R');
  assert.ok(leftHand.getWorldPosition(new THREE.Vector3()).distanceTo(left) < 0.02, 'the left hand meets its grip');
  assert.ok(rightHand.getWorldPosition(new THREE.Vector3()).distanceTo(right) < 0.02, 'the right hand meets its grip');

  // A partial entry blend reaches toward the rim but does not snap onto it.
  animator.update({ steer: 0, time: 1, handTargets: [left, right], grip: 0.25, entry: 1 });
  assert.ok(animator.last.handGap > 0.02, 'a half-entry grip is not reported as full contact');
});

test('the authored contact profile uses the middle-finger joint, not the wrist', () => {
  const model = new THREE.Group();
  ['L', 'R'].forEach((side, index) => {
    const upper = new THREE.Bone();
    upper.name = `UpperArm.${side}`;
    upper.position.set(index === 0 ? -0.2 : 0.2, 1.55, 0);
    const lower = new THREE.Bone();
    lower.name = `LowerArm.${side}`;
    lower.position.set(0, -0.3, 0);
    const hand = new THREE.Bone();
    hand.name = `Hand.${side}`;
    hand.position.set(0, -0.3, 0);
    const contact = new THREE.Bone();
    contact.name = `HandMiddle2.${side}`;
    contact.position.set(0, -0.08, 0);
    hand.add(contact);
    lower.add(hand);
    upper.add(lower);
    model.add(upper);
  });
  const animator = createDrivingAnimator({ figure: { model, role: 'sit' } });
  const left = new THREE.Vector3(-0.23, 1.3, 0.32);
  const right = new THREE.Vector3(0.23, 1.3, 0.32);
  animator.update({ steer: 0, time: 1, handTargets: [left, right] });

  const leftContact = model.getObjectByName('HandMiddle2.L');
  const leftWrist = model.getObjectByName('Hand.L');
  assert.ok(leftContact.getWorldPosition(new THREE.Vector3()).distanceTo(left) < 0.02, 'the knuckle meets the rim');
  assert.ok(leftWrist.getWorldPosition(new THREE.Vector3()).distanceTo(left) > 0.04, 'the wrist stays behind the contact point');
});

test('an empty or unseated figure does not pretend to animate', () => {
  assert.equal(createDrivingAnimator({}), null);
  assert.equal(createDrivingAnimator({ figure: { model: new THREE.Group(), role: 'idle' } }), null);
});
