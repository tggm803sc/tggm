import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILY_BED_EXIT, proceduralBedExitPose, proceduralBedRig } from '../src/world/game/bed-exit-rig.js';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';

const near = (actual, expected, epsilon = 1e-8) => assert.ok(Math.abs(actual-expected)<epsilon, `${actual} != ${expected}`);
const start = {x:-6,y:0.91,z:-4.39};
const samples = [0.75,0.90,1.05].map(length => ({length,thigh:length*0.5,shin:length*0.46}));

test('measured bed exit starts at the fitted lying root and finishes at gameplay spawn', () => {
  for (const rig of samples) {
    const first = proceduralBedExitPose(0,rig,start);
    near(first.x,start.x); near(first.y,start.y); near(first.z,start.z);
    near(first.pitch,-Math.PI/2); near(first.hip,0); near(first.knee,0);
    const last = proceduralBedExitPose(1,rig,start);
    near(last.x,-5.6); near(last.z,-3); near(last.y,0);
    near(last.pitch,0); near(last.hip,0); near(last.knee,0);
    near(last.heading,Math.PI/2);
    assert.deepEqual(proceduralBedExitPose(0.1,rig,start,true),last);
  }
});

test('pelvis remains over the mattress through the sit-up and the knee really folds', () => {
  for (const rig of samples) {
    for (let i=0;i<=400;i++) {
      const t=FAMILY_BED_EXIT.seatEnd*i/400;
      const p=proceduralBedExitPose(t,rig,start);
      assert.ok(p.hipZ<=FAMILY_BED_EXIT.footEdge, `pelvis passed mattress at ${t}`);
      assert.ok(Object.values(p).every(Number.isFinite));
      if(p.knee>0.001) assert.ok(p.hipZ+rig.thigh>FAMILY_BED_EXIT.footEdge+0.06);
    }
    const seated=proceduralBedExitPose(FAMILY_BED_EXIT.seatEnd,rig,start);
    near(seated.pitch,0); near(seated.hip,-Math.PI/2); near(seated.knee,Math.PI/2);
    assert.ok(seated.hipY>=FAMILY_BED_EXIT.mattressTop+0.10);
  }
});

test('rise clears the bed, retains analytic floor support and only then turns', () => {
  for(const rig of samples) {
    for(let i=0;i<=400;i++) {
      const t=FAMILY_BED_EXIT.seatEnd+(1-FAMILY_BED_EXIT.seatEnd)*i/400;
      const p=proceduralBedExitPose(t,rig,start);
      assert.ok(p.soleY>=-1e-9);
      if(t>FAMILY_BED_EXIT.riseStart) assert.ok(p.hipZ>=FAMILY_BED_EXIT.clearZ-1e-9);
      if(t<FAMILY_BED_EXIT.upright) near(p.heading,0);
      if(t>=FAMILY_BED_EXIT.upright) {near(p.pitch,0);near(p.hip,0);near(p.knee,0);}
    }
  }
});

test('real procedural avatar exposes bendable hip and knee pivots, not a rigid mannequin', () => {
  const avatar=buildStudioCharacter({});
  const rig=proceduralBedRig(avatar);
  assert.ok(rig,'actual fallback must expose its articulated rig');
  assert.ok(rig.hips.every((joint,index)=>joint.children.includes(rig.knees[index])));
  const pose=proceduralBedExitPose(FAMILY_BED_EXIT.seatEnd,rig,start);
  avatar.position.set(pose.x,pose.y,pose.z);
  avatar.rotation.set(pose.pitch,pose.heading,0,'YXZ');
  rig.hips.forEach(joint=>{joint.rotation.x=pose.hip;});
  rig.knees.forEach(joint=>{joint.rotation.x=pose.knee;});
  avatar.updateMatrixWorld(true);
  for(let i=0;i<2;i++){
    const hip=rig.hips[i].matrixWorld.elements;
    const knee=rig.knees[i].matrixWorld.elements;
    near(hip[13],pose.hipY,1e-5);
    near(hip[14],pose.hipZ,1e-5);
    near(knee[13],hip[13],1e-5);
    near(knee[14]-hip[14],rig.thigh,1e-5);
    assert.ok(knee[14]>FAMILY_BED_EXIT.footEdge);
  }
  assert.equal(proceduralBedRig({}),null);
});
