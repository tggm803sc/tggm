import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { emptyRoom, FAMILY_BUILD_UNIT, MAX_ROOM_ITEMS, footprint } from '../src/world/life/furniture-room.js';
import { familyAiFurnishPockets } from '../src/world/life/family-furnishing-pockets.js';
import { proposeFamilyFurnishing } from '../src/world/life/family-furnishing-proposal.js';
// The optional builder override is only for isolated pre-integration testing;
// ordinary CI uses the native in-tree builder.
const builder=process.env.TGG_FURNISH_TEST_BUILDER?(await import(process.env.TGG_FURNISH_TEST_BUILDER)).buildFamilyHome:buildFamilyHome;
const make=preset=>builder({settings:{mobile:true,dynamicLights:0},includeThresholdView:false,livingPreset:preset});
const run=(home,more={})=>proposeFamilyFurnishing({room:emptyRoom(FAMILY_BUILD_UNIT),rooms:home.rooms,colliders:home.colliders,doors:home.doors,seats:home.furnitureSeats,cash:4000,...more});
const table=p=>p.additions.find(i=>i.id==='ai-furnish-living');
test('actual medium and wide structures use one safe side table, same price and cap',()=>{
 const medium=make('medium'),wide=make('wide');
 for(const [h,minX,expectedX,expectedZ]of [[medium,-10.5,-2.2,6.45],[wide,-12,-10.28,4.10]]){
  assert.equal(h.rooms.find(r=>r.id==='living').minX,minX);
  const p=run(h),item=table(p);
  assert.equal(p.ok,true);assert.equal(p.additions.length,MAX_ROOM_ITEMS);assert.equal(p.quotedCost,687);
  assert.deepEqual([item.x,item.z,item.catalogId],[expectedX,expectedZ,'side-table']);
  assert.equal(p.additions.filter(i=>i.id==='ai-furnish-living').length,1);
  assert.equal(p.route.newlyBlocked.length,0);assert.ok(p.route.baselineClear>1000);
  assert.equal(familyAiFurnishPockets(minX).filter(b=>b.id==='ai-furnish-living-wide').length,minX===-12?1:0);
 }
 // Occupied portion crosses the medium shrink cut, so width guard must hold
 // until the player removes/moves this table using the native design editor.
 assert.ok(footprint(table(run(wide))).minX < -10.5);
});
test('wide location occupied or denied by native validator falls back, never adds a duplicate or overwrites a saved piece',()=>{
 const wide=make('wide');
 const occupied=run(wide,{player:{x:-10.28,z:4.1}}),denied=run(wide,{validateDraft:r=>({ok:!r.items.some(i=>i.id==='ai-furnish-living'&&i.x<-9)})});
 for(const p of [occupied,denied]){assert.equal(p.additions.length,MAX_ROOM_ITEMS);assert.equal(p.quotedCost,687);assert.deepEqual([table(p).x,table(p).z],[-2.2,6.45]);assert.equal(p.route.newlyBlocked.length,0);}
 const original=Object.freeze({id:'my-reading-table',catalogId:'side-table',x:-10.28,z:4.1,rotation:0});
 const kept=run(wide,{room:Object.freeze({...emptyRoom(FAMILY_BUILD_UNIT),items:Object.freeze([original])})});
 assert.strictEqual(kept.room.items[0],original);assert.equal(table(kept),undefined);
 assert.equal(kept.quotedCost,622);assert.equal(kept.room.items.length,MAX_ROOM_ITEMS);
});
