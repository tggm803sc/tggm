import test from 'node:test';
import assert from 'node:assert/strict';
import { createAvatarOrbit } from '../src/world/ui/avatar-viewport.js';

test('framing progressively closes in while keeping a tall avatar inside a narrow viewport',()=>{
  const orbit=createAvatarOrbit();
  const full=orbit.view(1.8,1.4);
  assert.ok(orbit.view(1.8,.35).distance > full.distance);
  orbit.frame('upper');
  const upper=orbit.view(1.8,1.4);
  orbit.frame('face');
  const face=orbit.view(1.8,1.4);
  assert.ok(face.target>upper.target && upper.target>full.target);
  assert.ok(face.distance<upper.distance && upper.distance<full.distance);
  assert.equal(orbit.frame('invalid'),false);
  assert.equal(orbit.view().id,'face');
});

test('orbit can reach the back and wrap continuously; pitch and zoom remain bounded',()=>{
  const orbit=createAvatarOrbit();
  orbit.move(Math.PI,3,-10);
  assert.equal(orbit.view().yaw,Math.PI);
  assert.equal(orbit.view().zoom,.72);
  assert.equal(orbit.view().pitch,.62);
  orbit.move(Math.PI,0,0);
  assert.equal(orbit.view().yaw,0);
  assert.equal(orbit.move(NaN,0,0),false);
  orbit.move(.1,0,15);
  assert.equal(orbit.view().zoom,1.62);
  orbit.frame('upper');
  assert.equal(orbit.view().zoom,1);
  assert.equal(orbit.view().yaw,.1);
});
