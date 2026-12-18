import { deepEqual, equal, ok } from 'node:assert/strict';
import test from 'node:test';
import { familyMealFrame, isChesterDiningChair, mealPresentationDelta } from '../src/world/game/live-family-meal.js';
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

test('meal presentation uses render time but bounds slow frames and suspended gaps',()=>{
 equal(mealPresentationDelta(.016,16),.016);
 equal(mealPresentationDelta(.06,190),.19);
 equal(mealPresentationDelta(.06,950),.25);
 equal(mealPresentationDelta(.06,3300),.06);
});

test('venue meal lifts a drink after the third bite and clears both props',()=>{
  const f=t=>familyMealFrame(t,false,true);
  ok(!f(3.70).drinking);
  ok(f(4.17).drinking);
  ok(f(4.17).sip>.85);
  equal(f(4.17).chew,0);
  equal(f(4.17).plateScale,1);
  ok(!f(4.84).clearing);
  ok(f(5.12).plateScale<1);
  ok(f(5.36).done);
});
