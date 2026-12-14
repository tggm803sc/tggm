import test from 'node:test';
import assert from 'node:assert/strict';
import { crossStackhouseWalk, STACKHOUSE_FRONT as front, stackhousePorchCameraWeight } from '../src/world/game/stackhouse-threshold.js';

test('walking through the physical front door and onto the porch keeps the region', () => {
  assert.equal(crossStackhouseWalk(front.home, {x:0.2,z:7}, {x:0.2,z:7.4}), null);
  assert.equal(crossStackhouseWalk(front.home, {x:0.2,z:9}, {x:0.3,z:7}), null);
});
test('outer walk is a directional bidirectional seam, not a spawn', () => {
  const near = Object.freeze({x:0.25,z:10.80,y:0,heading:1.15,speed:3.5});
  const far = Object.freeze({x:0.32,z:10.91,y:0,heading:1.15,speed:3.5});
  assert.equal(crossStackhouseWalk(front.home, near, far), front.street);
  assert.equal(crossStackhouseWalk(front.street, far, near), front.home);
  assert.equal(crossStackhouseWalk(front.street, near, far), null);
  assert.equal(crossStackhouseWalk(front.home, far, near), null);
});
test('cars, stationary samples and capsules outside the paved walk do not cross', () => {
  const a = {x:0,z:10.8}, b = {x:0,z:10.9};
  assert.equal(crossStackhouseWalk(front.home,a,b,'vehicle'),null);
  assert.equal(crossStackhouseWalk(front.home,a,a),null);
  assert.equal(crossStackhouseWalk(front.home,{x:1.8,z:10.8},{x:1.8,z:10.9}),null);
});

test('the porch camera blend is identical on both sides of the scene seam and fades outside the path', () => {
  for(const z of [10.56,10.85,10.98,11.26]) {
    assert.equal(stackhousePorchCameraWeight(front.home,.1,z),1);
    assert.equal(stackhousePorchCameraWeight(front.street,.1,z),1);
  }
  const blend=stackhousePorchCameraWeight(front.street,0,12.1);
  assert(blend>0 && blend<1);
  assert.equal(stackhousePorchCameraWeight(front.home,5,10.85),0);
  assert.equal(stackhousePorchCameraWeight('scene-apartments',0,10.85),0);
});
