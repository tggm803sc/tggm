import assert from 'node:assert/strict';
import test from 'node:test';
import { eatFamilyMeal, FAMILY_MOTHER, readFamilyVisits, talkToFamily } from '../src/world/life/family-visits.js';
import { readNeeds } from '../src/world/life/needs.js';

const day = 12;
const family = [FAMILY_MOTHER, 'ray-stackhouse', 'nia-stackhouse'];
const save = (stage='first-apartment') => ({
  profile:{cash:68}, world:{entry:{stage, movingDay:{done:['leave']}},life:{
    apartment:{keys:true}, activities:{stats:{social:40,mood:51,stress:23,hunger:40}},
  }},
});
const talk=(slot,id,options={})=>talkToFamily(slot,id,{day,hour:14,at:100,...options});

test('return conversations respond to earned keys and credit each relative once per day',()=>{
 const before=save();
 const first=talk(before,FAMILY_MOTHER);
 assert.match(first.line,/keys/);
 assert.equal(readNeeds(first.save).social,43);
 assert.equal(readNeeds(before).social,40);
 const repeat=talk(JSON.parse(JSON.stringify(first.save)),FAMILY_MOTHER);
 assert.equal(repeat.already,true);
 assert.equal(readNeeds(repeat.save).social,43);
 before.world.life.apartment.keys=false;
 assert.doesNotMatch(talk(before,FAMILY_MOTHER).line,/keys/);
 const next=talk(repeat.save,FAMILY_MOTHER,{day:day+1});
 assert.equal(readNeeds(next.save).social,46);
});

test('a full return visit pays its needs benefit once, survives reload, and supports either ritual order',()=>{
 for(const order of [[...family,'meal'],['meal',...family]]){
   const before=save();
   let slot=before;
   let result;
   for(const action of order){
     result=action==='meal'?eatFamilyMeal(slot,{day,at:140}):talk(slot,action);
     slot=JSON.parse(JSON.stringify(result.save));
   }
   assert.equal(result.visitCompleted,true);
   assert.match(result.line,/Good to be home/);
   assert.deepEqual(readFamilyVisits(slot).checkIn,{day,count:1});
   assert.equal(readNeeds(slot).social,49);
   assert.equal(readNeeds(slot).mood,56);
   assert.equal(readNeeds(slot).stress,19);
   assert.equal(readNeeds(slot).hunger,64);
   assert.deepEqual(slot.profile,before.profile);
   assert.deepEqual(slot.world.entry,before.world.entry);
   assert.equal(eatFamilyMeal(slot,{day}).save,slot);
   assert.equal(talk(slot,FAMILY_MOTHER).save,slot);
 }
});

test('Moving Day still serves breakfast and dialogue but does not count as a return visit',()=>{
 let slot=eatFamilyMeal(save('family-home'),{day}).save;
 for(const id of family) slot=talk(slot,id,{opening:true}).save;
 assert.equal(readFamilyVisits(slot).checkIn,null);
 assert.equal(readNeeds(slot).hunger,64);
 assert.equal(readNeeds(slot).social,40);
});
