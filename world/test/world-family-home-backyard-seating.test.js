import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_YARD_SEATS } from '../src/world/game/family-home.js';
import { blockedByCapsule, buildSurfaceIndex, groundAt, moveCapsule } from '../src/world/game/foot-physics.js';
import { availableFurnitureSeat, beginFurnitureSeat, advanceFurnitureSeat, requestFurnitureStand, furnitureSeatPose } from '../src/world/game/furniture-seating.js';

test('backyard picnic seats are reachable from the patio aisle and return standing control', () => {
  const home = buildFamilyHome({settings:{dynamicLights:0}});
  const terrain = buildSurfaceIndex(home.grounds);
  for (const seat of HOME_YARD_SEATS) {
    assert.ok(home.furnitureSeats.includes(seat));
    const floor = groundAt(terrain,seat.approachX,seat.approachZ,{feetY:0});
    assert.ok(floor, seat.id);
    const player = { x:seat.approachX, y:floor.top, z:seat.approachZ, heading:seat.heading+Math.PI };
    const approach = moveCapsule({...player,x:0.95},seat.approachX-0.95,0,home.colliders);
    assert.ok(!approach.blocked && Math.abs(approach.x-player.x)<1e-6, 'clear approach lane');
    assert.equal(availableFurnitureSeat(home.furnitureSeats,player,home.colliders),seat,'normal sit prompt');
    assert.ok(blockedByCapsule(home.colliders.filter(c => c.tag===seat.colliderTag),seat.x,seat.z,player.y),'the seat remains solid');
    const sitting = advanceFurnitureSeat(beginFurnitureSeat(seat,player),0.7);
    assert.equal(sitting.phase,'seated');
    const pose = furnitureSeatPose(sitting,0.9);
    assert.deepEqual([pose.x,pose.z,pose.pelvisY],[seat.x,seat.z,seat.y+0.08]);
    assert.ok(Math.sign(-9.85-seat.z)*Math.cos(pose.heading)>0.99,'faces the table');
    const stand = requestFurnitureStand(sitting);
    assert.deepEqual(stand.origin,player,'stand returns to the original clear patrol position');
    assert.equal(advanceFurnitureSeat(stand,0.7),null);
  }
  for (const z of [-10.215,-9.485]) {
    assert.ok(moveCapsule({x:0.95,y:0.12,z},2,0,home.colliders).blocked,'cannot wedge between a bench and table');
  }
  assert.ok(home.batching.after<=185,'no extra geometry needed for usable seats');
});
