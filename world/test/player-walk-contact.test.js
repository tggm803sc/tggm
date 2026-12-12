import test from 'node:test';
import assert from 'node:assert/strict';
import { Bone, Group } from 'three';
import { AUTHORED_WALK_SPEED, calibratedWalkRate, contactAtPhase, createPlayerWalkContact, stepWalkFacing } from '../src/world/game/player-walk-contact.js';

function fixture() {
  const root = new Group(), model = new Group();
  root.add(model);
  for (const [side, x] of [['Left', 0.13], ['Right', -0.13]]) {
    const upper = new Bone(), lower = new Bone(), foot = new Bone(), toe = new Bone();
    [upper.name, lower.name, foot.name, toe.name] = [side+'UpLeg', side+'Leg', side+'Foot', side+'ToeBase'];
    upper.position.set(x, 0.85, 0);
    lower.position.set(0, -0.39, 0.12);
    foot.position.set(0, -0.40, -0.04);
    toe.position.set(0, -0.028, 0.12);
    model.add(upper); upper.add(lower); lower.add(foot); foot.add(toe);
  }
  return {root,model};
}

test('the authored contact windows alternate across the loop seam and ease at their edges', () => {
  assert.equal(contactAtPhase(0.97).side, 1);
  assert.equal(contactAtPhase(0.04).side, 1);
  assert.equal(contactAtPhase(0.53).side, 0);
  assert.equal(contactAtPhase(0.79), null);
  assert.ok(contactAtPhase(0.30).weight < contactAtPhase(0.53).weight);
  assert.equal(calibratedWalkRate(AUTHORED_WALK_SPEED,1),1);
  assert.equal(calibratedWalkRate(0.10,1),0);
  assert.equal(calibratedWalkRate(5,-1),-1.4);
});

test('bounded stance fixes local drag without changing player position, and releases on a turn', () => {
  const {root,model}=fixture();
  const plant=createPlayerWalkContact(root,model);
  const sample={phase:0.52,speed:1.45,direction:1,grounded:true,floorY:0};
  plant.face(0,1/60);
  plant.apply(sample);
  root.position.z += 0.08;
  plant.apply(sample);
  const {before,after}=plant.state();
  assert.ok(before>0.06);
  assert.ok(after<0.012, JSON.stringify({before,after}));
  assert.deepEqual(root.position.toArray(), [0,0,0.08]);
  for(let i=0;i<8;i++) root.rotation.y=plant.face(Math.PI/2,1/60);
  plant.apply(sample);
  assert.equal(plant.state(),null);
  plant.apply({...sample,phase:0.92,direction:-1});
  assert.equal(plant.state(),null);
  plant.apply({...sample,phase:0.92,grounded:false});
  assert.equal(plant.state(),null);
});

test('body turn advances through the shorter arc and caps visual turn twist', () => {
  const next=stepWalkFacing(3.10,-3.10,1/60);
  assert.ok(next.heading>3.10 && next.heading<3.20);
  const fast=stepWalkFacing(0,Math.PI/2,0.1);
  assert.ok(fast.heading<Math.PI/2);
  assert.ok(Math.abs(fast.twist)<=0.105);
});
