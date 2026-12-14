import test from 'node:test';
import assert from 'node:assert/strict';
import { moveCapsule, blockedByCapsule } from '../src/world/game/foot-physics.js';
import { stackhousePorchFootFixtures,resolveLegacyPorchFootPose } from '../src/world/game/stackhouse-porch-foot.js';
const boxes=stackhousePorchFootFixtures();
test('authored supports stop a real capsule head-on from both approaches',()=>{
  for(const x of [-2.6,2.6]){
    const inside=moveCapsule({x,y:.12,z:8.2},0,2.3,boxes);
    const outside=moveCapsule({x,y:0,z:10.2},0,-2.3,boxes);
    assert.ok(inside.blockedZ && inside.z<=8.625);
    assert.ok(outside.blockedZ && outside.z>=9.775);
  }
});
test('the center stair, door path and existing outer-side gaps are unchanged',()=>{
  for(const x of [-3.4,0,3.4]){
    const path=moveCapsule({x,y:.12,z:7.8},0,3.3,boxes);
    assert.equal(path.blocked,false);
    assert.ok(path.z>11);
  }
});
test('a historical overlap resumes on the nearest safe side without mutating the checkpoint',()=>{
  const point=Object.freeze({x:2.6,z:9.2,y:.12,heading:.37});
  const safe=resolveLegacyPorchFootPose(point,boxes,boxes,()=>.12);
  assert.ok(safe && !blockedByCapsule(boxes,safe.x,safe.z,safe.y));
  assert.equal(safe.heading,.37);
  assert.ok(Math.hypot(safe.x-point.x,safe.z-point.z)<.62);
  assert.equal(point.z,9.2);
  assert.equal(resolveLegacyPorchFootPose({...point,x:0},boxes,boxes,()=>.12),null);
  assert.equal(resolveLegacyPorchFootPose(point,boxes,boxes,()=>null),null);
});
