import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { HOME_FURNITURE_SEATS, availableFurnitureSeat, beginFurnitureSeat, requestFurnitureStand, advanceFurnitureSeat, furnitureSeatPose, SEAT_DURATION } from '../src/world/game/furniture-seating.js';

test('family-home sofa anchors match actual cushions and provide clear standing approaches', () => {
  const scene=buildFamilyHome({settings:{dynamicLights:0}});
  const sofaSeats = scene.furnitureSeats.filter(seat => seat.colliderTag === 'sofa');
  assert.deepEqual(sofaSeats, HOME_FURNITURE_SEATS);
  scene.root.updateMatrixWorld(true);
  const cushions=[];
  scene.root.traverse(node=>{if(node.name==='sofa-seat') cushions.push(node);});
  for(const seat of sofaSeats){
    assert.ok(cushions.some(node=>Math.abs(node.position.x-seat.x)<1e-6 && Math.abs(node.position.z-seat.z)<1e-6));
    const player={x:seat.approachX,z:seat.approachZ,y:0};
    assert.equal(blockedByCapsule(scene.colliders,player.x,player.z,0),null,seat.id);
    assert.equal(availableFurnitureSeat(scene.furnitureSeats,player,scene.colliders)?.id,seat.id);
    assert.ok(blockedByCapsule(scene.colliders,seat.x,seat.z,0),'sofa remains solid');
    const blocked=[...scene.colliders,{minX:player.x-0.1,maxX:player.x+0.1,minZ:player.z-0.1,maxZ:player.z+0.1,tag:'new-obstacle'}];
    assert.equal(availableFurnitureSeat(scene.furnitureSeats,player,blocked),null);
  }
  assert.equal(availableFurnitureSeat(scene.furnitureSeats,{x:0,z:0},scene.colliders),null);
});

test('sit and stand cycle is continuous, repeatable and does not mutate walking position',()=>{
  const seat=HOME_FURNITURE_SEATS[0];
  const player={x:seat.approachX,y:0,z:seat.approachZ,heading:Math.PI};
  const original={...player};
  let state=beginFurnitureSeat(seat,player);
  let previous=furnitureSeatPose(state,0.9);
  for(let i=0;i<20;i++){
    state=advanceFurnitureSeat(state,SEAT_DURATION/20);
    const pose=furnitureSeatPose(state,0.9);
    assert.ok(pose.weight>=previous.weight);
    assert.ok(Math.hypot(pose.x-previous.x,pose.z-previous.z)<0.1);
    previous=pose;
  }
  state=advanceFurnitureSeat(state,0.01);
  assert.equal(state.phase,'seated');
  const seated=furnitureSeatPose(state,0.9);
  assert.equal(seated.x,seat.x);
  assert.equal(seated.z,seat.z);
  assert.equal(seated.pelvisY,seat.y+0.08);
  assert.equal(seated.hip,-Math.PI/2);
  assert.equal(seated.knee,Math.PI/2);
  state=requestFurnitureStand(state);
  for(let i=0;i<21 && state;i++) state=advanceFurnitureSeat(state,SEAT_DURATION/20);
  assert.equal(state,null);
  assert.deepEqual(player,original);
  assert.equal(beginFurnitureSeat(seat,player).amount,0);
});

test('stand can interrupt sitting and reduced motion immediately settles either direction',()=>{
  const seat=HOME_FURNITURE_SEATS[0], player={x:seat.approachX,z:seat.approachZ};
  let state=advanceFurnitureSeat(beginFurnitureSeat(seat,player),0.2);
  const amount=state.amount;
  state=requestFurnitureStand(state);
  assert.equal(state.amount,amount);
  assert.equal(advanceFurnitureSeat(state,1),null);
  state=advanceFurnitureSeat(beginFurnitureSeat(seat,player),0,true);
  assert.equal(state.phase,'seated');
  assert.equal(advanceFurnitureSeat(requestFurnitureStand(state),0,true),null);
  assert.equal(advanceFurnitureSeat(null,1),null);
});
