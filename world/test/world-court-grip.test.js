import assert from 'node:assert/strict';
import test from 'node:test';
import { courtCarryPose, courtHandContact } from '../src/world/game/court-grip.js';

test('ball comes from right-side dribble to a forward shooting pocket', () => {
  const dribble = courtCarryPose(0,0,0), gather=courtCarryPose(0,.8,1);
  assert.deepEqual(dribble,{height:.14,forward:.30,side:.33});
  assert.ok(gather.height>1.5&&gather.height<1.7);
  assert.ok(gather.forward>dribble.forward&&gather.side<dribble.side);
});

test('gather keeps the two contact points on the ball surface and dribble uses one hand', () => {
  const pose = side=>courtHandContact({carries:true,gather:1,ballHeight:1.6,side});
  const right=pose(1),left=pose(-1);
  for(const p of [right,left]) {
    assert.ok(p.weight>.95);
    const radius=Math.hypot(p.right,p.forward,p.up);
    assert.ok(radius>.116&&radius<.131);
  }
  assert.ok(right.up<0&&right.forward<0&&left.right<0);
  assert.equal(courtHandContact({carries:true,side:-1,ballHeight:1,gather:0}).weight,0);
  const low=courtHandContact({carries:true,side:1,ballHeight:.16,gather:0});
  assert.equal(low.weight,0,'Do not stretch toward the ball when it is near the pavement');
});

test('guide hand drops before the shooting wrist and release returns to idle', () => {
  const guide=courtHandContact({side:-1,release:.4});
  const shot=courtHandContact({side:1,release:.4});
  assert.ok(guide.weight===0&&shot.weight>.3);
  assert.equal(courtHandContact({side:1,release:.8}),null);
});
