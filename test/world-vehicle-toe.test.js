import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import { installDom } from './fixtures/headless-dom.js';
import { createDrivingAnimator } from '../src/world/game/driving-animation.js';

const dom = installDom();
after(() => dom.restore());

function bone(name, x, y, z, parent) {
  const node = new THREE.Bone();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

/**
 * A minimal authored-style leg chain. The names match the licensed rigs, so the
 * animator finds them the same way it finds Casual Man's joints. Hips sit at
 * y=1; the chain reaches 0.9 m forward/down to a pedal at (x, 0.25, 0.42).
 */
function legRig() {
  const root = new THREE.Group();
  const hips = bone('Hips', 0, 1, 0, root);
  const chains = [];
  [-0.2, 0.2].forEach((x, index) => {
    const side = index === 0 ? 'L' : 'R';
    const upper = bone(`UpperLeg.${side}`, x, 0, 0, hips);
    const lower = bone(`LowerLeg.${side}`, 0, -0.45, 0, upper);
    const foot = bone(`Foot.${side}`, 0, -0.45, 0, lower);
    const toe = bone(`Toe.${side}`, 0, 0, 0.14, foot);
    chains.push({ upper, lower, foot, toe });
  });
  return { root, chains };
}

test('the foot solver puts the toe on the pedal, not the ankle', () => {
  const { root, chains } = legRig();
  const animator = createDrivingAnimator({ figure: { model: root, role: 'sit' } });
  assert.equal(animator.kind, 'authored');
  assert.ok(animator.bones.toe?.every(Boolean), 'both toe joints were found');

  const targets = [
    new THREE.Vector3(-0.2, 0.25, 0.42),
    new THREE.Vector3(0.2, 0.25, 0.42),
  ];
  animator.update({ entry: 1, footTargets: targets, brake: 0, throttle: 0 });
  root.updateMatrixWorld(true);

  const toePoint = (node) => node.getWorldPosition(new THREE.Vector3());
  chains.forEach((chain, index) => {
    const gap = toePoint(chain.toe).distanceTo(targets[index]);
    assert.ok(gap < 0.01, `${index === 0 ? 'left' : 'right'} toe is on the pedal (gap ${gap.toFixed(4)} m)`);
    assert.ok(
      toePoint(chain.foot).z < targets[index].z - 0.05,
      'the ankle stays behind the pedal instead of being pushed through it',
    );
    assert.deepEqual(chain.upper.scale.toArray(), [1, 1, 1], 'the solve rotates bones, never scales them');
    assert.deepEqual(chain.lower.scale.toArray(), [1, 1, 1]);
  });
  assert.ok(animator.last.toeGap < 0.01, `the animator reports the measured toe gap (${animator.last.toeGap} m)`);
});

test('the solve reaches a pedal near full leg extension', () => {
  const { root, chains } = legRig();
  const animator = createDrivingAnimator({ figure: { model: root, role: 'sit' } });
  // 0.90 m from a 0.92 m toe reach: inside the leg's range, but far enough
  // that a fixed-pass CCD sweep stalled ~15 mm short of the target.
  const target = new THREE.Vector3(0.2, 1, 0)
    .addScaledVector(new THREE.Vector3(0, -0.5, Math.sqrt(0.75)), 0.9);
  animator.update({ entry: 1, footTargets: [null, target], brake: 0, throttle: 0 });
  root.updateMatrixWorld(true);
  const toe = chains[1].toe.getWorldPosition(new THREE.Vector3());
  const gap = toe.distanceTo(target);
  assert.ok(gap < 0.01, `the right toe reaches the near-extension pedal (gap ${gap.toFixed(4)} m)`);
  assert.ok(animator.last.toeGapRight < 0.01, `the animator reports the measured gap (${animator.last.toeGapRight} m)`);
});

test('a blended entry pose does not report a false toe contact', () => {
  const { root } = legRig();
  const animator = createDrivingAnimator({ figure: { model: root, role: 'sit' } });
  const targets = [
    new THREE.Vector3(-0.2, 0.25, 0.42),
    new THREE.Vector3(0.2, 0.25, 0.42),
  ];
  animator.update({ entry: 0.4, footTargets: targets });
  assert.equal(animator.last.toeGap, null, 'mid-slide contact is not claimed');
});
