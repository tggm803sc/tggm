import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { blockedByCapsule, moveCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat, beginFurnitureSeat, advanceFurnitureSeat, requestFurnitureStand } from '../src/world/game/furniture-seating.js';

test('both built-in 2B sofa cushions have safe and distinct approaches',()=>{
 const {colliders,furnitureSeats}=buildApartments({settings:{dynamicLights:0,detail:'low'}});
 const seats=furnitureSeats.filter(s=>s.id.startsWith('2b-sofa-'));
 assert.deepEqual(seats.map(s=>s.id),['2b-sofa-left','2b-sofa-right']);
 assert.equal(blockedByCapsule(colliders,8.6,3.5,0)?.tag,'coffee-table');
 for(const seat of seats){
  const origin={x:seat.approachX,y:0,z:seat.approachZ,heading:0};
  const walking=moveCapsule({x:origin.x,y:0,z:2.60},0,origin.z-2.60,colliders);
  assert.ok(!walking.blocked && Math.hypot(walking.x-origin.x,walking.z-origin.z)<0.01);
  assert.equal(blockedByCapsule(colliders,seat.x,seat.z,0)?.tag,'sofa');
  assert.equal(availableFurnitureSeat(seats,origin,colliders),seat);
  const seated=advanceFurnitureSeat(beginFurnitureSeat(seat,origin),1);
  assert.equal(seated.phase,'seated');
  assert.deepEqual(seated.origin,origin);
  assert.equal(advanceFurnitureSeat(requestFurnitureStand(seated),1),null);
 }
});
