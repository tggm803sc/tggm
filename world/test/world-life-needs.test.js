import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_NEEDS, normalizeNeeds, needEffects, readNeeds, needMood, advanceNeeds } from '../src/world/life/needs.js';
import { readActivities, doActivity, citySummary } from '../src/world/life/city-activities.js';

const save=()=>({profile:{cash:100,xp:7},progress:{missionsCompleted:['example']},world:{life:{apartment:{keys:true},activities:{stats:{energy:42,mood:65,inspiration:52,social:47},history:[],count:0}},garage:{activeVehicleId:'sedan'}}});

test('old saves retain existing stats and receive additive needs defaults',()=>{
 const s=save();
 assert.equal(readNeeds(s).energy,42);
 assert.equal(readNeeds(s).comfort,DEFAULT_NEEDS.comfort);
 assert.equal(readNeeds(s).stress,DEFAULT_NEEDS.stress);
 assert.deepEqual(readActivities(s).stats,readNeeds(s));
 assert.equal(normalizeNeeds({energy:NaN,hunger:-10,stress:150}).energy,62);
 assert.equal(normalizeNeeds({hunger:-10}).hunger,0);
 assert.equal(normalizeNeeds({stress:150}).stress,100);
});
test('actual seated minutes restore comfort and energy while lowering stress',()=>{
 const s=save(), before=readNeeds(s);
 const resting=advanceNeeds(s,{activeMinutes:30,seatedMinutes:30},1);
 const walking=advanceNeeds(s,{activeMinutes:30,seatedMinutes:0},1);
 const n=readNeeds(resting),w=readNeeds(walking);
 assert.ok(n.energy>before.energy&&n.comfort>before.comfort&&n.stress<before.stress);
 assert.ok(w.energy<before.energy&&w.comfort<before.comfort&&w.stress>before.stress);
 assert.equal(n.hunger,w.hunger);
 assert.deepEqual(resting.profile,s.profile);
 assert.deepEqual(resting.progress,s.progress);
 assert.deepEqual(resting.world.garage,s.world.garage);
 assert.deepEqual(resting.world.life.apartment,s.world.life.apartment);
 assert.deepEqual(readNeeds(JSON.parse(JSON.stringify(resting))),n);
 assert.equal(readNeeds(s).energy,42);
});
test('paused zero-time and malformed accounting never modify needs',()=>{
 const s=save();
 for(const input of [{activeMinutes:0},{activeMinutes:-1},{activeMinutes:Infinity},{activeMinutes:1,seatedMinutes:2},{activeMinutes:1,seatedMinutes:-1}]){
  assert.equal(advanceNeeds(s,input),s);
 }
 assert.equal(needEffects({energy:99},{energy:50}).energy,100);
 assert.equal(needEffects({stress:2},{stress:-10}).stress,0);
 assert.equal(needMood({...DEFAULT_NEEDS,hunger:5}),'Hungry');
});
test('real city meal action restores fullness without bypassing cash or hours',()=>{
 const s=advanceNeeds(save(),{activeMinutes:60,seatedMinutes:0});
 const before=readNeeds(s);
 const meal=doActivity(s,'diner-breakfast',{hour:8,day:1,at:1});
 assert.ok(meal.ok);
 assert.ok(readNeeds(meal.save).hunger>before.hunger);
 assert.equal(meal.save.profile.cash,89);
 assert.equal(doActivity(s,'diner-breakfast',{hour:23,day:1}).ok,false);
 assert.equal(citySummary(meal.save).moodlet,needMood(readNeeds(meal.save)));
});
