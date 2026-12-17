import { deepEqual, equal, ok } from 'node:assert/strict';
import test from 'node:test';
import { familyMealFrame, isChesterDiningChair } from '../src/world/game/live-family-meal.js';
import { HOME_DINING_SEATS } from '../src/world/game/furniture-seating.js';

test('sit-down meal lifts three distinct bites, chews, and clears a plate',()=>{
  ok(HOME_DINING_SEATS.every(isChesterDiningChair));
  equal(isChesterDiningChair({id:'home-sofa-left'}),false);
  deepEqual([.47,1.72,2.97].map(t=>familyMealFrame(t).bite),[0,1,2]);
  for(const t of [.47,1.72,2.97]){
    ok(familyMealFrame(t).contact);
    ok(familyMealFrame(t).lift>.9);
    ok(familyMealFrame(t+.23).chew>0);
  }
  ok(familyMealFrame(3.91).clearing);
  ok(familyMealFrame(3.91).plateScale<1);
  equal(familyMealFrame(4.2).done,true);
  equal(familyMealFrame(0,true).done,true);
});
