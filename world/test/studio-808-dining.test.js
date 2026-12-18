import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterior } from '../src/world/game/interiors.js';
import { canEatOwnedGroceryAtTable, ownedFurnitureDiningServing } from '../src/world/game/owned-furniture-dining.js';
import { changeRoom, furnitureSlots, footprint, PRO_ROOM_FORMAT } from '../src/world/life/furniture-room.js';
import { availableFurnitureSeat } from '../src/world/game/furniture-seating.js';
import { venueById } from '../src/world/venues.js';
import { installDom } from './fixtures/headless-dom.js';

installDom();
const layout={format:PRO_ROOM_FORMAT,unit:'808',items:[
 {id:'studio-din-chair',catalogId:'tgg-build-dining-chair',x:4.25,z:-4.25,rotation:90},
 {id:'studio-din-table',catalogId:'tgg-build-dining-table',x:5.25,z:-3.75,rotation:90},
]};
const venue=venueById('studio-808');
const career={profile:{cash:3500},world:{life:{}}};

test('Studio 808 can furnish a real dining set outside the mission, recording, shift and exit rings',()=>{
 const scene=buildInterior(venue,{settings:{mobile:true},detail:false});
 const placed=changeRoom(career,layout,{unit:'808',colliders:scene.colliders});
 assert.ok(placed.ok,placed.reason);
 const seat=furnitureSlots(placed.room)[0];
 const colliders=[...scene.colliders,...layout.items.map(footprint)];
 const approach={x:4.25,y:0,z:-3.485};
 assert.equal(availableFurnitureSeat([seat],approach,colliders)?.id,seat.id);
 const setting=ownedFurnitureDiningServing(seat,placed.room,colliders);
 assert.equal(setting?.fixtureId,'studio-din-table');
 assert.ok(Math.abs(setting.serving.y-.74775)<.000001);
 for(const ring of [venue.activity,venue.shift,venue.exit,scene.buildBuy]){
   for(const point of [approach,seat,setting.serving])
     assert.ok(Math.hypot(ring.x-point.x,ring.z-point.z)>ring.radius);
 }
});
test('owned grocery settlement rejects active missions and mismatched studios, preserving apartment lease checks',()=>{
 const ctx={sceneName:'venue-studio-808'};
 assert.equal(canEatOwnedGroceryAtTable(career,'808',ctx),true);
 assert.equal(canEatOwnedGroceryAtTable(career,'808',{...ctx,missionId:'m4-07-the-room-rate'}),false);
 assert.equal(canEatOwnedGroceryAtTable(career,'808',{sceneName:'studio'}),false);
 assert.equal(canEatOwnedGroceryAtTable(career,'2b',ctx),false);
 assert.equal(canEatOwnedGroceryAtTable(career,'2b',{sceneName:'apartments'}),false);
 assert.equal(canEatOwnedGroceryAtTable({world:{life:{apartment:{lease:{unitId:'2b'},keys:true}}}},'2b',{sceneName:'apartments'}),true);
});
