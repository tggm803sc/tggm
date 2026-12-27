import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPECTED, receipt, snapshot, validMeal } from '../tools/phone-breakfast-proof/breakfast-proof-core.mjs';
const before = { career:'fixture', cash:1100, day:1, meal:null, objective:false, scene:'scene-family-home' };
const after = { ...before, meal:1, objective:true };
const valid = { before, after, resumed:after, touch:true, reloaded:true, hashes:EXPECTED.files };
test('records a matching fresh meal and Continue without exporting career or cash', () => {
  const p = receipt(valid);
  assert.equal(p.build,EXPECTED.commit);
  assert.doesNotMatch(JSON.stringify(p),/fixture|1100/);
  assert.match(p.verification,/not-hardware-attestation/);
});
test('rejects wrong build hashes, no touch, skipped reload, or stale save', () => {
  for(const bad of [{hashes:{}},{touch:false},{reloaded:false},{resumed:before}])
    assert.equal(receipt({...valid,...bad}),null);
});
test('rejects same-day repeat and paid breakfast', () => {
  assert.equal(validMeal(after,after),false);
  assert.equal(validMeal(before,{...after,cash:1050}),false);
});
test('reads only the minimum live state and fails closed without save', () => {
  assert.equal(snapshot({}),null);
  assert.deepEqual(snapshot({save:{profile:{id:'fixture',cash:1100},world:{day:1,entry:{movingDay:{done:['breakfast']}},life:{family:{mealDay:1}}}}, session:{debugPose:()=>({scene:'scene-family-home'})}}),after);
});
