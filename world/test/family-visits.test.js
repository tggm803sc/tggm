import assert from 'node:assert/strict';
import test from 'node:test';
import { canSayMovingDayFarewell, eatFamilyMeal, FAMILY_MOTHER, readFamilyVisits, talkToFamily } from '../src/world/life/family-visits.js';
import { readNeeds } from '../src/world/life/needs.js';
const oldSave=()=>({ cash:30, world:{entry:{stage:'chester',movingDay:{done:['leave']}},life:{apartment:{keys:true},activities:{stats:{hunger:30},history:['old']}}} });

test('three family members remember the same day across save/load and have time-specific return dialogue',()=>{
 const opening=talkToFamily(oldSave(),FAMILY_MOTHER,{day:3,hour:8,opening:true,at:5});
 assert.match(opening.line,/Charlotte/);
 assert.equal(opening.speaker,'Mom');
 const dinner=talkToFamily(opening.save,'ray-stackhouse',{day:3,hour:20,at:6});
 assert.match(dinner.line,/game is on/);
 const sister=talkToFamily(dinner.save,'nia-stackhouse',{day:3,hour:15,at:7});
 assert.match(sister.line,/playlist/);
 const reloaded=JSON.parse(JSON.stringify(sister.save));
 assert.deepEqual(readFamilyVisits(reloaded).conversations,{[FAMILY_MOTHER]:3,'ray-stackhouse':3,'nia-stackhouse':3});
 const repeat=talkToFamily(reloaded,'ray-stackhouse',{day:3,hour:20});
 assert.ok(repeat.already);
 assert.equal(repeat.save,reloaded);
 assert.match(talkToFamily(reloaded,'ray-stackhouse',{day:4,hour:7}).line,/coffee/);
 assert.equal(talkToFamily(reloaded,'__proto__'),null);
});

test('one family meal per day restores existing hunger and preserves Moving Day, the apartment and other life data',()=>{
 const before=oldSave();
 const meal=eatFamilyMeal(before,{day:0,at:5});
 assert.equal(readNeeds(meal.save).hunger,54);
 assert.equal(readNeeds(before).hunger,30);
 assert.equal(meal.save.cash,before.cash);
 assert.equal(meal.save.world.entry,before.world.entry);
 assert.equal(meal.save.world.life.apartment,before.world.life.apartment);
 assert.deepEqual(meal.save.world.life.activities.history,['old']);
 const reloaded=JSON.parse(JSON.stringify(meal.save));
 const repeat=eatFamilyMeal(reloaded,{day:0});
 assert.ok(repeat.already);
 assert.equal(repeat.save,reloaded);
 assert.equal(readNeeds(eatFamilyMeal(reloaded,{day:1}).save).hunger,78);
});

test('first departure offers Mom’s farewell only after packing and preserves the original record', () => {
 const save = oldSave();
 save.world.entry={ mode:'new-life', stage:'family-home', movingDay:{done:['pack']} };
 const options={day:3,hour:8,opening:true,at:5};
 assert.equal(canSayMovingDayFarewell(save),false);
 const greeting=talkToFamily(save,FAMILY_MOTHER,options);
 assert.doesNotMatch(greeting.line,/music gear packed/);
 const ready={...greeting.save,world:{...greeting.save.world,entry:{...save.world.entry,movingDay:{done:['pack','gear']}}}};
 assert.equal(canSayMovingDayFarewell(ready),true);
 const farewell=talkToFamily(ready,FAMILY_MOTHER,options);
 assert.match(farewell.line,/music gear packed.*Call me when you get to Charlotte/);
 assert.equal(farewell.speaker,'Mom');
 assert.equal(farewell.already,true);
 assert.equal(farewell.save,ready,'an early same-day greeting does not suppress the farewell or duplicate its record');
 const firstFarewell=talkToFamily({...ready,world:{...ready.world,life:save.world.life}},FAMILY_MOTHER,options);
 assert.equal(firstFarewell.line,farewell.line);
 assert.deepEqual(readFamilyVisits(firstFarewell.save).conversations,{[FAMILY_MOTHER]:3});
 assert.equal(firstFarewell.save.world.entry,ready.world.entry);
 assert.doesNotMatch(talkToFamily(ready,'ray-stackhouse',options).line,/music gear packed/);
 for(const entry of [{...ready.world.entry,stage:'chester'}, {...ready.world.entry,movingDay:{done:['pack','gear','leave']}},
   {...ready.world.entry,mode:'campaign'}]){
   const other={...ready,world:{...ready.world,entry}};
   assert.equal(canSayMovingDayFarewell(other),false);
   assert.doesNotMatch(talkToFamily(other,FAMILY_MOTHER,options).line,/music gear packed/);
 }
});
