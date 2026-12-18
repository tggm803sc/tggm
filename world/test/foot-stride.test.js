import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footStride, INITIAL_FOOT_STRIDE, longitudinalTravel } from '../src/world/game/foot-stride.js';

test('backing up on the same rig reverses its walk loop without requiring a role swap', () => {
  const heading=Math.PI/2;
  const forward=footStride(INITIAL_FOOT_STRIDE,{speed:3.5,along:longitudinalTravel({x:0,z:0},{x:.2,z:0},heading),dt:.06});
  const reverse=footStride(forward,{speed:3.5,along:longitudinalTravel({x:.2,z:0},{x:0,z:0},heading),dt:.06});
  assert.equal(forward.role,'walk');
  assert.equal(reverse.role,'walk');
  assert.equal(forward.rate,1);
  assert.equal(reverse.rate,-1);
});

test('short stalls do not reset the stride, but stopping settles to idle promptly', () => {
  const walk=footStride(INITIAL_FOOT_STRIDE,{speed:2.4,along:-.1,dt:.05});
  const first=footStride(walk,{speed:0,along:0,dt:.06});
  const second=footStride(first,{speed:0,along:0,dt:.06});
  const last=footStride(second,{speed:0,along:0,dt:.06});
  assert.equal(first.role,'walk');
  assert.equal(second.role,'walk');
  assert.ok(second.rate<0);
  assert.equal(last.role,'idle');
  assert.equal(last.rate,1);
});

test('close to the run threshold, the active clip is stable and backwards stays at walking phase', () => {
  const jog=footStride(INITIAL_FOOT_STRIDE,{speed:5.5,along:.1,dt:.03});
  assert.equal(jog.role,'jog');
  assert.equal(footStride(jog,{speed:4.9,along:.1,dt:.03}).role,'jog');
  const reverse=footStride(jog,{speed:5.5,along:-.1,dt:.03});
  assert.equal(reverse.role,'walk');
  assert.ok(reverse.rate<0);
});
