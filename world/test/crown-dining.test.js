import { equal, ok } from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { buildCrownDiningSpot } from '../src/world/game/crown-dining.js';
import { availableFurnitureSeat } from '../src/world/game/furniture-seating.js';

test('the Royal Box has a solid chair and a clear approach beside its existing table',()=>{
  const root=new Group();
  const colliders=[{minX:-18.2,maxX:-15,minZ:.8,maxZ:4,tag:'vip-table'}];
  const spot=buildCrownDiningSpot(root,colliders);
  equal(spot.venueId,'the-crown');
  equal(spot.offerIds[0],'crown-royal-box-supper');
  equal(root.getObjectByName(spot.seat.id).position.x,spot.seat.x);
  ok(colliders.some(shape=>shape.tag===spot.seat.colliderTag));
  equal(availableFurnitureSeat([spot.seat],{x:spot.order.x,z:spot.order.z},colliders)?.id,spot.seat.id);
  ok(spot.serving.x <= colliders[0].maxX && spot.serving.x >= colliders[0].minX);
  ok(Math.hypot(spot.serving.x-spot.seat.x,spot.serving.z-spot.seat.z)<=.95);
});
