import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterior } from '../src/world/game/interiors.js';
import { buildTourHub } from '../src/world/game/world-tour-scenes.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat, nearestFurnitureApproach } from '../src/world/game/furniture-seating.js';
import { venueById } from '../src/world/venues.js';
import { TOUR_SPOTS } from '../src/world/world-tour.js';
import { AFTERLINE_MENU, LONDON_SOUTHBANK_MENU, CROWN_ROYAL_BOX_SPECIAL, buyRestaurantMeal,
  restaurantMealAtScene, restaurantMealStatus } from '../src/world/life/restaurant-meals.js';
import { UPTOWN_PROMOTER_DESK, UPTOWN_VIP_DOOR, UPTOWN_VIP_LOUNGE } from '../src/world/uptown-club-catalog.js';
import { installDom } from './fixtures/headless-dom.js';

installDom();
const itinerary={version:1,hub:'london',flight:'commercial',stage:'hub-venue',
  home:{version:1,sceneId:'scene-family-home',mode:'foot',player:{x:0,y:0,z:0,heading:0}}};
const normal={profile:{cash:65,xp:25},world:{life:{family:{mealDay:2}},tour:itinerary,venues:{}}};
const london=LONDON_SOUTHBANK_MENU[0], club=AFTERLINE_MENU[0];
const londonContext={venueId:london.venueId,hub:'london',sceneName:'tour-hub',day:2,hour:12};
const clubContext={venueId:'afterline',sceneName:'venue-afterline',day:2,hour:23};

test('actual Afterline and Southbank seats keep native objective and show rings unobstructed',()=>{
 const venue=venueById('afterline');
 const clubScene=buildInterior(venue,{settings:{mobile:true},detail:false});
 const londonScene=buildTourHub('london');
 for(const [scene,points] of [[clubScene,[venue.exit,venue.activity,UPTOWN_PROMOTER_DESK,UPTOWN_VIP_DOOR,UPTOWN_VIP_LOUNGE]],
   [londonScene,[{...TOUR_SPOTS.venue,radius:2.35},{...TOUR_SPOTS.stage,radius:2.35},{...TOUR_SPOTS.hubGate,radius:2.35}]]]){
   const {diningSpot:s,colliders,root}=scene;
   assert.ok(root.getObjectByName(s.tableTag)?.isMesh);
   assert.ok(root.getObjectByName(s.seat.id)?.isMesh);
   assert.equal(blockedByCapsule(colliders,s.order.x,s.order.z,0),null);
   assert.equal(availableFurnitureSeat([s.seat],{x:s.seat.approachX,z:s.seat.approachZ,y:0},colliders)?.id,s.seat.id);
   assert.equal(nearestFurnitureApproach([s.seat],{...s.order,y:0},colliders,{radius:1.55})?.id,s.seat.id);
   for(const {x,z} of [s.order,s.seat,{x:s.seat.approachX,z:s.seat.approachZ}])for(const p of points)
     assert.ok(Math.hypot(p.x-x,p.z-z)>p.radius+.20);
 }
 assert.equal(buildTourHub('paris').diningSpot,undefined);
 assert.equal(buildTourHub('tokyo').diningSpot,undefined);
 assert.equal(buildInterior(venueById('violet-switch'),{settings:{mobile:true},detail:false}).diningSpot,undefined);
});
test('checks hub, verified check-in, loaded venue, active mission, hours and funds separately',()=>{
 assert.ok(restaurantMealAtScene(normal,londonContext));
 assert.ok(restaurantMealAtScene(normal,clubContext));
 assert.ok(restaurantMealAtScene(normal,{venueId:'the-crown',sceneName:'venue-the-crown'}));
 assert.equal(CROWN_ROYAL_BOX_SPECIAL.price,24);
 for(const ctx of [{...londonContext,hub:'paris'},{...londonContext,sceneName:'venue-afterline'},
   {...londonContext,missionId:'a-mission'},{...clubContext,sceneName:'tour-hub'}]){
   assert.equal(restaurantMealAtScene(normal,ctx),false);
 }
 for(const detail of [{hub:'paris'},{stage:'hub-curb'},{stage:'clt-arrivals',soundcheck:'evening'}]){
   const other={...normal,world:{...normal.world,tour:{...itinerary,...detail}}};
   assert.equal(restaurantMealAtScene(other,londonContext),false);
   assert.equal(buyRestaurantMeal(other,london.id,londonContext).save,other);
 }
 assert.equal(restaurantMealStatus(normal,club.id,{...clubContext,hour:4}).ok,false);
 assert.equal(restaurantMealStatus(normal,club.id,{...clubContext,hour:21.9}).ok,false);
 assert.equal(restaurantMealStatus({...normal,profile:{cash:7}},london.id,londonContext).ok,false);
});
test('paid combos settle only once per hub/venue/menu and Afterline service night',()=>{
 const one=buyRestaurantMeal(normal,club.id,clubContext);
 assert.ok(one.ok);assert.equal(one.save.profile.cash,51);
 assert.equal(buyRestaurantMeal(one.save,club.id,{...clubContext,day:3,hour:1}).save,one.save);
 const two=buyRestaurantMeal(one.save,london.id,londonContext);
 assert.ok(two.ok);assert.equal(two.save.profile.cash,38);
 const venueKey=`london:southbank-listening-hall:${london.id}`;
 assert.equal(two.save.world.life.restaurantMeals[venueKey].hub,'london');
 assert.equal(two.save.world.life.restaurantMeals[club.id].day,2);
 assert.equal(buyRestaurantMeal(two.save,london.id,londonContext).save,two.save);
 assert.equal(two.save.profile.xp,normal.profile.xp);
 assert.deepEqual(two.save.world.venues,normal.world.venues);
 assert.deepEqual(two.save.world.life.family,normal.world.life.family);
 assert.deepEqual(two.save.world.tour,normal.world.tour);
});
