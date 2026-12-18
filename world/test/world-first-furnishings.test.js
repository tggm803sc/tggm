import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { refreshApartmentFurniture } from '../src/world/game/apartment-furniture.js';
import { availableFurnitureSeat, furnitureSeatApproaches } from '../src/world/game/furniture-seating.js';
import { changeRoom, emptyRoom, furnitureSlots, readRoom } from '../src/world/life/furniture-room.js';
import { FIRST_FURNISHINGS, previewFirstFurnishing } from '../src/world/life/room-designer.js';

const career=(cash=1100,keys=true)=>({profile:{cash,xp:7},world:{
 entry:{stage:'first-apartment'},life:{apartment:{lease:{unitId:'2b'},keys,movedIn:['boxes']}},
}});

test('every starter is a real catalog purchase with a usable seat in 2B',()=>{
 const scene=buildApartments({settings:{dynamicLights:0}});
 const save=career();
 const colliders=[...scene.colliders];
 for(const [index,choice] of FIRST_FURNISHINGS.entries()){
  const plan=previewFirstFurnishing(save,emptyRoom(),colliders,choice.id);
  assert.ok(plan.ok,plan.reason);
  assert.equal(plan.cost,[55,120,185][index]);
  assert.equal(plan.netCost,plan.cost);
  assert.equal(save.profile.cash,1100);
  assert.deepEqual(readRoom(save),emptyRoom());
  const checkout=changeRoom(save,plan.room,{colliders});
  assert.ok(checkout.ok,checkout.reason);
  assert.equal(checkout.save.profile.cash,save.profile.cash-plan.cost);
  assert.equal(checkout.save.profile.xp,7);
  assert.deepEqual(checkout.save.world.entry,save.world.entry);
  assert.deepEqual(checkout.save.world.life.apartment.movedIn,['boxes']);
  refreshApartmentFurniture(scene,JSON.parse(JSON.stringify(checkout.save)));
  const seat=furnitureSlots(plan.room)[0];
  assert.equal(scene.playerFurniture.group.children.length,plan.added.length);
  assert.ok(Math.hypot(seat.approachX-12.5,seat.approachZ-5.2)>0.65,'seat approach must not land on Build / Buy prompt');
  assert.ok(furnitureSeatApproaches(seat).some(at=>availableFurnitureSeat([seat],at,scene.colliders,.001)?.id===seat.id));
 }
});

test('starter stages only missing pieces and repeated edits do not replace or recharge existing items',()=>{
 const initial=career(200);
 const stool=previewFirstFurnishing(initial,emptyRoom(),[],'seat');
 assert.ok(stool.ok,stool.reason);
 const checkout=changeRoom(initial,stool.room);
 const recording=previewFirstFurnishing(checkout.save,readRoom(checkout.save),[],'recording');
 assert.ok(recording.ok,recording.reason);
 assert.deepEqual(recording.room.items[0],stool.room.items[0]);
 assert.equal(recording.cost,65);
 assert.equal(recording.netCost,65);
 const repeated=previewFirstFurnishing(checkout.save,recording.room,[],'recording');
 assert.deepEqual(repeated.room,recording.room);
 assert.deepEqual(repeated.added,[]);
 assert.equal(repeated.cost,0);
 assert.equal(repeated.netCost,65);
});

test('missing keys, insufficient cash, and blocked layouts leave save and draft untouched',()=>{
 for(const [save,colliders,pattern] of [
  [career(1100,false),[],/lease.*keys/i],
  [career(54),[],/budget/i],
  [career(),[{minX:11.75,maxX:13.75,minZ:6,maxZ:7.5}],/clear placement/i],
 ]){
  const draft=emptyRoom();
  const previous=structuredClone(save);
  const plan=previewFirstFurnishing(save,draft,colliders,'seat');
  assert.equal(plan.ok,false);
  assert.match(plan.reason,pattern);
  assert.deepEqual(save,previous);
  assert.deepEqual(draft,emptyRoom());
 }
});
