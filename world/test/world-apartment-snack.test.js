import test from 'node:test';
import assert from 'node:assert/strict';
import {availableApartmentSnack,eatApartmentSnack} from '../src/world/life/apartment-snack.js';
import {readNeeds} from '../src/world/life/needs.js';
const item={id:'fridge',catalogId:'tgg-compact-fridge',x:13.25,z:6.25,rotation:0};
const start={profile:{cash:1200},world:{life:{apartment:{lease:{unitId:'2b'},keys:true,furnitureRoom:{format:'tgg.room-blueprint.v1',unit:'2b',items:[item]}},activities:{stats:{hunger:45,energy:50},count:4}}}};
const front={x:13.25,z:7.02},back={x:13.25,z:5.95};
const at={id:'bought:fridge:snack',player:front,day:1,hour:12.2};
test('front approach eats one free snack, preserving the rest of the career and preventing a repeated same-hour snack after reload',()=>{
 assert.equal(availableApartmentSnack(start,front).id,at.id);
 const result=eatApartmentSnack(start,at,999);
 assert.equal(result.ok,true);assert.equal(result.gain,25);
 assert.equal(readNeeds(result.save).hunger,70);assert.equal(readNeeds(start).hunger,45);
 assert.equal(readNeeds(result.save).energy,50);assert.equal(result.save.profile.cash,1200);
 assert.deepEqual(result.save.world.life.apartment,start.world.life.apartment);
 assert.equal(result.save.world.life.activities.count,4);
 const restored=JSON.parse(JSON.stringify(result.save));
 assert.equal(eatApartmentSnack(restored,at).save,restored);
 assert.equal(eatApartmentSnack(restored,{...at,hour:13}).ok,true);
});
test('wrong side, blocked approach, wrong item and missing key never write a snack',()=>{
 const wall={minX:13,maxX:13.5,minZ:6.8,maxZ:7.35,tag:'wall'};
 for(const opts of [{...at,player:back},{...at,colliders:[wall]},{...at,id:'wrong'}]){
  const r=eatApartmentSnack(start,opts);assert.equal(r.ok,false);assert.equal(r.save,start);
 }
 const noKey=structuredClone(start);noKey.world.life.apartment.keys=false;
 assert.equal(eatApartmentSnack(noKey,at).save,noKey);
});