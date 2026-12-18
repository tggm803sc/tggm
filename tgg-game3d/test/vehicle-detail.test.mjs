// Tests for the night-vehicle detail: the contact shadow that grounds a car on
// the road, and the brake/reverse lamp state machine.
//
// The lamps are the part that can be silently wrong: a tail light that never
// brightens still looks like a tail light in a still frame. These tests drive the
// controller by `dt` only, so what they assert is exactly what a frame asserts.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  addContactShadow,
  addLampBloom,
  addRearSignals,
  contactShadowTexture,
  lampGlowTexture,
} from '../src/vehicle-detail.js';

test('the radial textures are generated once and reused', () => {
  const shadow = contactShadowTexture();
  const glow = lampGlowTexture();
  assert.ok(shadow instanceof THREE.DataTexture);
  assert.ok(glow instanceof THREE.DataTexture);
  assert.equal(shadow.image.width, 64);
  assert.equal(contactShadowTexture(), shadow);
  assert.equal(lampGlowTexture(), glow);
  assert.notEqual(shadow, glow);
  // A radial alpha map has to be opaque in the middle and clear at the rim.
  const data = glow.image.data;
  assert.ok(data[3] > 200);
});

test('a contact shadow is a flat transparent decal under the body', () => {
  const group = new THREE.Group();
  const shadow = addContactShadow(group, { width: 3, length: 6 });
  assert.equal(group.children.length, 1);
  assert.equal(shadow.userData.contactShadow, true);
  assert.equal(shadow.material.transparent, true);
  assert.equal(shadow.material.depthWrite, false);
  assert.ok(shadow.material.alphaMap instanceof THREE.DataTexture);
  shadow.geometry.computeBoundingBox();
  const box = shadow.geometry.boundingBox;
  // Lay flat in XZ: no height, and the length runs along Z.
  assert.ok(Math.abs(box.max.y - box.min.y) < 0.001);
  assert.ok(box.max.z - box.min.z > box.max.x - box.min.x);
  assert.ok(shadow.position.y > 0 && shadow.position.y < 0.1);
});

test('lamp blooms are additive and do not write depth', () => {
  const group = new THREE.Group();
  const bloom = addLampBloom(group, { x: 0.6, y: 0.7, z: 2.2, facing: 1 });
  assert.equal(bloom.userData.lampBloom, true);
  assert.equal(bloom.material.blending, THREE.AdditiveBlending);
  assert.equal(bloom.material.depthWrite, false);
  assert.equal(bloom.position.z, 2.2);
});

test('braking floods the rear lamps and releasing eases them back down', () => {
  const group = new THREE.Group();
  const signals = addRearSignals(group, { y: 0.8, z: -2.2 });
  assert.equal(signals.brakeLamps.length, 2);
  assert.equal(signals.reverseLamps.length, 2);

  // Drive it at a frame cadence, which is what the fade is tuned for.
  const frame = 1 / 60;
  const idle = signals.brakeMaterial.emissiveIntensity;
  for (let i = 0; i < 6; i += 1) signals.update(frame, { braking: true });
  assert.ok(signals.brakeMaterial.emissiveIntensity > idle);
  assert.ok(signals.spill.material.opacity > 0);
  assert.equal(signals.state.braking, true);

  const lit = signals.brakeMaterial.emissiveIntensity;
  signals.update(frame, { braking: false });
  assert.ok(signals.brakeMaterial.emissiveIntensity < lit);
  assert.ok(signals.state.brake > 0, 'the fade is smoothed, not a hard cut');
  // A long release settles back to the idle brightness.
  for (let i = 0; i < 120; i += 1) signals.update(frame, { braking: false });
  assert.ok(Math.abs(signals.brakeMaterial.emissiveIntensity - idle) < 0.01);
  assert.ok(signals.spill.material.opacity < 0.01);
});

test('reversing lights the white lamps, not the red ones', () => {
  const signals = addRearSignals(new THREE.Group());
  const reverseIdle = signals.reverseMaterial.emissiveIntensity;
  const brakeIdle = signals.brakeMaterial.emissiveIntensity;

  for (let i = 0; i < 6; i += 1) signals.update(1 / 60, { reversing: true });
  assert.ok(signals.reverseMaterial.emissiveIntensity > reverseIdle);
  assert.ok(signals.reversePool.material.opacity > 0);
  assert.ok(Math.abs(signals.brakeMaterial.emissiveIntensity - brakeIdle) < 0.001);
  assert.equal(signals.state.reversing, true);

  for (let i = 0; i < 120; i += 1) signals.update(1 / 60, { reversing: false });
  assert.ok(Math.abs(signals.reverseMaterial.emissiveIntensity - reverseIdle) < 0.01);
});

test('the same steps produce the same lamp state, so frames are deterministic', () => {
  const run = () => {
    const signals = addRearSignals(new THREE.Group());
    for (const step of [
      { braking: true }, { braking: true }, { braking: false }, { reversing: true },
      { braking: true, reversing: true }, { braking: false, reversing: false },
    ]) {
      signals.update(0.1, step);
    }
    return [signals.brakeMaterial.emissiveIntensity, signals.reverseMaterial.emissiveIntensity,
      signals.spill.material.opacity].map((value) => value.toFixed(6));
  };
  assert.deepEqual(run(), run());
  // Nonsense dt must not produce NaN or a jump: it is clamped, not trusted.
  const signals = addRearSignals(new THREE.Group());
  signals.update(Number.NaN, { braking: true });
  assert.ok(Number.isFinite(signals.brakeMaterial.emissiveIntensity));
  signals.update(-1, { braking: true });
  assert.ok(Number.isFinite(signals.brakeMaterial.emissiveIntensity));
});
