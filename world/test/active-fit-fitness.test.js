import test from 'node:test';
import assert from 'node:assert/strict';
import {applyActiveFit,readActiveFit,withActiveFitOutfit} from '../src/world/life/active-fit-fitness.js';
const save={world:{},profile:{avatar:{drip:{top:'808-bomber',chain:'gold-rope'}}}};
const receipt={elapsed:120,phaseHits:[10,12,14,9]};
test('training credit is written once per city day, with no off-device fields',()=>{
  assert.equal(applyActiveFit(save,'workout',{...receipt,phaseHits:[3,4,4,4]},{day:2}).ok,false);
  const earning=applyActiveFit(save,'workout',receipt,{day:2});
  assert.equal(earning.ok,true);
  assert.deepEqual(Object.keys(earning.save.world.activeFitFitness),['workouts','lastDay','equipped']);
  const benefits=readActiveFit(JSON.parse(JSON.stringify(earning.save)));
  assert.ok(benefits.sprint>1&&benefits.stamina>1&&benefits.vertical>1&&benefits.hustle>1&&benefits.breath>1);
  assert.equal(applyActiveFit(earning.save,'workout',receipt,{day:2}).ok,false);
  assert.equal(applyActiveFit(earning.save,'workout',receipt,{day:1}).ok,false);
});
test('finishers earn a separate outfit; equipment preserves the base wardrobe',()=>{
  assert.equal(applyActiveFit(save,'equip',{id:'active-finish'}).ok,false);
  const earned={...save,world:{activeFitRaces:{records:{'chester-5k':{finishes:1}}}}};
  const fit=applyActiveFit(earned,'equip',{id:'active-finish'}).save;
  assert.equal(withActiveFitOutfit(save.profile.avatar,fit).drip.top,'tgg-active-finisher');
  assert.equal(withActiveFitOutfit(save.profile.avatar,fit).drip.chain,'gold-rope');
  const normal=applyActiveFit(fit,'equip',{id:'none'}).save;
  assert.equal(withActiveFitOutfit(save.profile.avatar,normal),save.profile.avatar);
});
