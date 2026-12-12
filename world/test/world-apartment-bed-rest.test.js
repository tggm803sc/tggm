import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApartments } from '../src/world/game/apartment-scene.js';
import { apartmentBedRest, availableFurnitureSeat, beginFurnitureSeat, advanceFurnitureSeat, requestFurnitureStand, furnitureSeatPose } from '../src/world/game/furniture-seating.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';

const saved=(apartment)=>({profile:{cash:980,xp:7},world:{life:{apartment}}});
test('legacy 2B saves require lease, keys and a set-up bed; no migration or charge',()=>{
 const lease={unitId:'2b'};
 for(const a of [{},{keys:true,movedIn:['bed']},{lease,movedIn:['bed']},{lease,keys:true,movedIn:[]},{lease:{unitId:'2a'},keys:true,movedIn:['bed']}])assert.equal(apartmentBedRest(saved(a)),null);
 const before=saved({lease,keys:true,movedIn:['bed'],furnitureRoom:{items:[{id:'one'}]}});
 const original=JSON.stringify(before);
 assert.equal(apartmentBedRest(before)?.kind,'sleep');
 assert.equal(JSON.stringify(before),original);
});

test('the bed stays physically solid, and the stand-up origin remains a clear aisle',()=>{
 const scene=buildApartments({settings:{dynamicLights:0,detail:'low'}});
 const bed=apartmentBedRest(saved({lease:{unitId:'2b'},keys:true,movedIn:['bed']}));
 const approach={x:bed.approachX,y:0,z:bed.approachZ,heading:0.6};
 assert.equal(blockedByCapsule(scene.colliders,approach.x,approach.z,0),null);
 assert.equal(blockedByCapsule(scene.colliders,bed.x,bed.z,0)?.tag,'bed');
 assert.equal(availableFurnitureSeat([bed],approach,scene.colliders),bed);
 assert.equal(availableFurnitureSeat([bed],approach,[...scene.colliders,{minX:13.75,maxX:14.05,minZ:4.18,maxZ:4.49}]),null);
 const reduced=advanceFurnitureSeat(beginFurnitureSeat(bed,approach),0,true);
 assert.deepEqual(reduced.origin,approach);
 assert.equal(furnitureSeatPose(reduced,.92).weight,1);
 assert.equal(advanceFurnitureSeat(requestFurnitureStand(reduced),0,true),null);
});
