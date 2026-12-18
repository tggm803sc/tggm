import test from 'node:test';
import assert from 'node:assert/strict';
import { ownedFurnitureDiningServing } from '../src/world/game/owned-furniture-dining.js';
import { furnitureSlots, validateRoom, ROOM_FORMAT, footprint } from '../src/world/life/furniture-room.js';
import { buyChesterGrocery, eatChesterGrocery, readChesterGroceries } from '../src/world/life/chester-market.js';

const chair={id:'din-chair',catalogId:'tgg-build-dining-chair',x:12.25,z:6.75,rotation:90};
const table={id:'din-table',catalogId:'tgg-build-dining-table',x:13.25,z:6.75,rotation:90};
const room={format:ROOM_FORMAT,unit:'2b',items:[chair,table]};
const seat=furnitureSlots(room)[0], obstacles=room.items.map(footprint);

test('owner dining setting matches actual rotated surface and accepts real purchasable furniture',()=>{
 assert.equal(validateRoom(room).ok,true);
 const setting=ownedFurnitureDiningServing(seat,room,obstacles);
 assert.equal(setting?.fixtureId,table.id);
 assert.ok(setting.serving.x>table.x-.37&&setting.serving.x<table.x);
 assert.ok(Math.abs(setting.serving.y-.74775)<.000001);
 assert.equal(setting.serving.z,chair.z);
 assert.equal(ownedFurnitureDiningServing({...seat,heading:-seat.heading},room,obstacles),null);
 assert.equal(ownedFurnitureDiningServing(seat,{...room,unit:'808'},obstacles),null);
 assert.equal(ownedFurnitureDiningServing(seat,{...room,items:[chair]},obstacles),null);
 assert.equal(ownedFurnitureDiningServing(seat,{...room,items:[table]},obstacles),null);
 assert.equal(ownedFurnitureDiningServing(seat,room,[...obstacles,
   {tag:'obstruction',minX:12.70,maxX:12.85,minZ:6.62,maxZ:6.90,minY:0,maxY:.90}]),null);
});
test('sitting uses the already-purchased grocery from the standard inventory without fresh charge or duplicate',()=>{
 const before={profile:{cash:60},world:{life:{activities:{stats:{hunger:55}},family:{mealDay:12}}}};
 const bought=buyChesterGrocery(before,'market-sandwich',{hour:12,at:10});
 assert.ok(bought.ok);
 const eaten=eatChesterGrocery(bought.save,'market-sandwich',{at:12});
 assert.ok(eaten.ok);
 assert.equal(eaten.save.profile.cash,52);
 assert.equal(eaten.save.world.life.activities.stats.hunger,69);
 assert.deepEqual(eaten.save.world.life.family,before.world.life.family);
 assert.deepEqual(readChesterGroceries(eaten.save),[]);
 const retry=eatChesterGrocery(eaten.save,'market-sandwich',{at:13});
 assert.equal(retry.ok,false);assert.equal(retry.save,eaten.save);
});
