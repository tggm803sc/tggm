import test from 'node:test';
import assert from 'node:assert/strict';
import { buyRestaurantMeal, MERIDIAN_DINER_SPECIAL, restaurantMealStatus } from '../src/world/life/restaurant-meals.js';
import { readActivities, writeActivities } from '../src/world/life/city-activities.js';
import { buildInterior } from '../src/world/game/interiors.js';
import { venueById } from '../src/world/venues.js';
import { availableFurnitureSeat, nearestFurnitureApproach } from '../src/world/game/furniture-seating.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { installDom } from './fixtures/headless-dom.js';

installDom();
const ID=MERIDIAN_DINER_SPECIAL.id;
const day={venueId:'meridian-diner',day:2,hour:12,at:96};
const base=writeActivities({profile:{cash:55,xp:30,reputation:2},world:{life:{family:{mealDay:2}},entry:{stage:'first-apartment'}}},{stats:{hunger:20}});

test('Meridian plate charges the customer exactly once and does not pay for work or use family meal rewards',()=>{
 const one=buyRestaurantMeal(base,ID,day);
 assert.equal(one.ok,true);
 assert.equal(one.receipt.paid,12);
 assert.equal(one.save.profile.cash,43);
 assert.equal(one.save.profile.xp,30);
 assert.equal(one.save.profile.reputation,2);
 assert.equal(readActivities(one.save).stats.hunger,54);
 assert.deepEqual(one.save.world.life.family,base.world.life.family);
 assert.deepEqual(one.save.world.entry,base.world.entry);
 assert.equal(buyRestaurantMeal(one.save,ID,day).save,one.save);
 assert.equal(buyRestaurantMeal(one.save,ID,{...day,day:1}).save,one.save);
 assert.equal(buyRestaurantMeal(one.save,ID,{...day,day:3}).save.profile.cash,31);
});

test('wrong venue, closed hours or insufficient cash cannot create a receipt or debit',()=>{
 for(const options of [{venueId:'chester-counter'}, {hour:6.9},{hour:22},{day:NaN}]){
   assert.equal(buyRestaurantMeal(base,ID,{...day,...options}).save,base);
   assert.equal(restaurantMealStatus(base,ID,{...day,...options}).ok,false);
 }
 const short={...base,profile:{cash:11}};
 assert.equal(buyRestaurantMeal(short,ID,day).save,short);
 assert.equal(buyRestaurantMeal(short,ID,day).ok,false);
});

test('Meridian authors a real reachable dining chair, serving point, and accessible standing order',()=>{
 const venue=venueById('meridian-diner'), room=buildInterior(venue,{settings:{mobile:true},detail:false});
 const {diningSpot:spot,colliders,root}=room;
 assert.ok(root.getObjectByName(spot.tableTag)?.isMesh);
 assert.ok(root.getObjectByName(spot.seat.id)?.isMesh);
 assert.equal(blockedByCapsule(colliders,spot.order.x,spot.order.z,0),null);
 assert.equal(availableFurnitureSeat([spot.seat],{x:spot.seat.approachX,z:spot.seat.approachZ,y:0},colliders)?.id,spot.seat.id);
 assert.equal(nearestFurnitureApproach([spot.seat],{x:spot.order.x,z:spot.order.z,y:0},colliders,{radius:1.55})?.id,spot.seat.id);
 const box=colliders.find(item=>item.tag===spot.tableTag);
 assert.ok(spot.serving.x>box.minX&&spot.serving.x<box.maxX&&spot.serving.z>box.minZ&&spot.serving.z<box.maxZ);
 assert.equal(venue.shift.prompt,'prep the breakfast shift');
 assert.equal(venue.activity.id,'serve');
});
