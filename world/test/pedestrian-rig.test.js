/**
 * Pedestrian proxy rig certification.
 *
 * The ambient pedestrian proxy only appears when authored character assets are
 * unavailable, so a browser session on a machine with the glTF figures loaded
 * never exercises it. These tests drive the rig directly: they prove the stride
 * is real (legs swing, arms counter-swing) and that standing still collapses it
 * into an idle instead of freezing mid-stride.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAvatar, animateAvatar } from '../src/world/game/meshes.js';

function proxy(seed = 0) {
  const palettes = [
    { height: 1.78, build: 1, skin: { color: '#c99572' }, outfit: { top: '#5a2c39', bottom: '#1a1d24', shoes: '#242424', accent: '#7cf6c9' }, hairColor: { color: '#1b1512' }, hair: { shape: 'crop' }, accent: '#7cf6c9', accessory: { id: 'none' } },
    { height: 1.66, build: 0.95, skin: { color: '#8f6046' }, outfit: { top: '#2c3b4a', bottom: '#22252d', shoes: '#3a3a42', accent: '#f0a35e' }, hairColor: { color: '#4a3222' }, hair: { shape: 'bun' }, accent: '#f0a35e', accessory: { id: 'none' } },
  ];
  return makeAvatar(palettes[seed % palettes.length], { simple: true });
}

test('proxy rig exposes two hip pivots, two shoulder pivots and a head pivot', () => {
  const avatar = proxy();
  const rig = avatar.userData.rig;
  assert.ok(rig, 'rig metadata present');
  assert.equal(rig.simple, true);
  assert.equal(rig.legs.length, 2);
  assert.equal(rig.arms.length, 2);
  assert.ok(rig.headGroup, 'head group present');
  assert.ok(rig.headGroup !== rig.root, 'head is its own pivot');
});

test('walking swings the legs and counter-swings the arms', () => {
  const avatar = proxy();
  const rig = avatar.userData.rig;
  animateAvatar(avatar, { speed: 2.2, time: 0.37 });
  const left = rig.legs[0].rotation.x;
  const right = rig.legs[1].rotation.x;
  assert.ok(Math.abs(left) > 0.02, `left leg should swing, got ${left}`);
  assert.ok(Math.abs(right) > 0.02, `right leg should swing, got ${right}`);
  assert.ok(left * right < 0, 'legs must be in opposite phase');
  assert.ok(rig.arms[0].rotation.x * rig.arms[1].rotation.x < 0, 'arms counter-swing');
  assert.ok(Math.abs(rig.arms[0].rotation.x) > 0.01, 'arms actually move');
});

test('the stride advances with time, not just a single pose', () => {
  const a = proxy();
  const b = proxy();
  animateAvatar(a, { speed: 2.2, time: 0.1 });
  animateAvatar(b, { speed: 2.2, time: 0.55 });
  assert.notEqual(
    a.userData.rig.legs[0].rotation.x.toFixed(3),
    b.userData.rig.legs[0].rotation.x.toFixed(3),
  );
});

test('standing still collapses the stride into an idle sway', () => {
  const avatar = proxy(1);
  const rig = avatar.userData.rig;
  animateAvatar(avatar, { speed: 0, time: 1.3 });
  assert.ok(Math.abs(rig.legs[0].rotation.x) < 1e-6, 'legs rest when idle');
  assert.ok(Math.abs(rig.legs[1].rotation.x) < 1e-6, 'legs rest when idle');
});

test('the head looks around over time, walking or not', () => {
  const avatar = proxy(1);
  const rig = avatar.userData.rig;
  animateAvatar(avatar, { speed: 0, time: 0.2 });
  const first = rig.headGroup.rotation.y;
  animateAvatar(avatar, { speed: 0, time: 3.1 });
  assert.notEqual(first.toFixed(4), rig.headGroup.rotation.y.toFixed(4));
});

test('walk speed is clamped so fast figures do not spin', () => {
  const avatar = proxy();
  animateAvatar(avatar, { speed: 40, time: 0.8 });
  assert.ok(Math.abs(avatar.userData.rig.legs[0].rotation.x) <= 0.66, 'stride stays bounded');
});
