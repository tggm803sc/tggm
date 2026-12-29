/** Independent synthetic career seeds, not imported owner saves or browser
 * teleport. The exact purchased plan comes from the actual #1435 native
 * Save/Continue receipt; it is reproduced through the real career helpers. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareerSave,writeSave,loadSave,SAVE_KEY } from '../src/world/save.js';
import { withWorldPosition,readWorldPosition } from '../src/world/world-position.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { applyFamilyFixtures,changeFamilyFixtures,readFamilyFixtures } from '../src/world/life/family-fixtures.js';
import { changeRoom,readRoom,FAMILY_BUILD_UNIT,footprint,furnitureIsSolid } from '../src/world/life/furniture-room.js';
import { blockedByCapsule,moveCapsule } from '../src/world/game/foot-physics.js';

export const QA_PLAN=JSON.parse(readFileSync(new URL('../test/fixtures/furnished-family-walkthrough-1435.json',import.meta.url),'utf8'));
export const SEGMENT_STARTS=Object.freeze({
 upper:Object.freeze({x:-4.8,z:-3.03,y:.03,heading:Math.PI/2}),
 lower:Object.freeze({x:0,z:-6.36,y:.03,heading:0}),
});
export const UPPER=Object.freeze({
 sister:[[-1.5,-3,'bedroom door',.45],[-2,-5.7,'sister hall',.30],[-2,-8.50,'sister bedroom',.35]],
 parents:[[-2,-7.75,'sister exit approach',.20],[-2,-5.7,'sister room exit',.28],[1.65,-5.4,'parents hall approach',.27],[4.60,-5.4,'parents bedroom',.26]],
 ensuite:[[5.05,-6.55,'ensuite approach',.23],[5.05,-8.38,'parents ensuite',.23]],
 patio:[[5.05,-6.55,'ensuite return',.23],[4.6,-5.4,'parents room return',.26],[1.65,-5.4,'parents hall exit',.27],[0,-6,'rear door interior',.35],[0,-8.2,'rear door through to patio',.35]],
 shed:[[0,-10.9,'patio west of table',.3],[0,-12.13,'wide rear passage east',.22],[-7.6,-12.13,'rear passage west',.22],[-7.6,-8.63,'shed west approach',.22],[-7.12,-8.63,'shed exterior door',.22]],
 return:[[-7.6,-8.63,'shed return',.22],[-7.6,-12.13,'west rear return',.22],[0,-12.13,'east rear return',.22],[0,-10.9,'patio return',.3],[0,-8.2,'step return',.35],[0,-6,'rear door return',.35]],
});
export const LOWER=Object.freeze({
 bathroom:[[-1.5,-1,'hall return',.36],[-1.6,1.91,'bath approach',.25],[-4.44,1.91,'bathroom through door',.22]],
 living:[[-1.6,1.91,'bathroom exit',.26],[-1.6,2.8,'living opening',.40],[-1.6,4.2,'living room',.45]],
 wing:[[-3.9,4.4,'north living aisle',.23],[-3.9,5.6,'lamp bypass',.16],[-4.86,5.64,'east sofa aisle',.16],[-7.14,5.64,'west sofa aisle',.20],[-9.8,5.64,'former medium-wing center',.22],[-11,5.64,'wide furnished west wing',.22]],
 kitchen:[[-7.14,5.64,'west return through chaise/coffee aisle',.22],[-4.86,5.64,'east sofa return',.20],[-3.9,5.6,'lamp bypass return',.18],[-3.9,4.4,'north living aisle return',.23],[-1.6,4.2,'living entry return',.23],[-1.6,2.8,'hall return',.40],[0.3,1.58,'kitchen door approach',.35],[3.7,1.58,'kitchen physical door',.28]],
 washer:[[6.6,1.20,'utility doorway approach',.25],[6.6,-1.94,'utility entrance',.24],[4.2,-2.05,'washer approach',.21]],
 dryer:[[5.1,-2.05,'dryer approach',.21]],
 fridge:[[6.6,-1.94,'utility return approach',.24],[6.6,1.20,'utility exit',.25],[7.62,1.25,'stocked fridge safe handle',.18]],
 garage:[[7.62,3,'straight kitchen east aisle',.22],[7.75,3,'kitchen east aisle',.28],[8.35,3.25,'garage approach',.29],[10.05,3.25,'garage side door',.42],[10.52,2.91,'garage parked car',.42]],
});
export const segmentWaypoints=segment=>Object.values(segment==='upper'?UPPER:LOWER).flat();
export function makeFurnishedWalkthroughSeed(segment){
 assert.ok(Object.hasOwn(SEGMENT_STARTS,segment),'Explicit independent upper or lower segment required.');
 let {save}=createCareerSave({profile:{id:'furnished-walk-'+segment+'-qa',name:'Jordan QA',cash:QA_PLAN.startingCash,careerId:'producer'}});
 assert.equal(save.profile.cash,QA_PLAN.startingCash);
 const entry=structuredClone(save.world.entry);
 save.world.hour=10;save.world.timeOfDay='day';
 const fixture=changeFamilyFixtures(save,QA_PLAN.fixtures);
 assert.ok(fixture.ok,fixture.reason);
 const home=buildFamilyHome({settings:{mobile:true,dynamicLights:0},includeThresholdView:false,livingPreset:QA_PLAN.fixtures.livingPreset});
 const applied=applyFamilyFixtures(home.root,fixture.plan,home);assert.ok(applied.ok,applied.reason);
 const bought=changeRoom(fixture.save,QA_PLAN.room,{unit:FAMILY_BUILD_UNIT,colliders:home.colliders,livingMinX:home.rooms.find(r=>r.id==='living').minX});
 assert.ok(bought.ok,bought.reason);assert.equal(bought.cost,QA_PLAN.quotedCost);assert.equal(bought.save.profile.cash,QA_PLAN.expectedCash);
 assert.deepEqual(readFamilyFixtures(bought.save),QA_PLAN.fixtures);assert.deepEqual(readRoom(bought.save,FAMILY_BUILD_UNIT),QA_PLAN.room);
 const colliders=[...home.colliders,...QA_PLAN.room.items.filter(furnitureIsSolid).map(footprint)],start=SEGMENT_STARTS[segment];
 assert.equal(blockedByCapsule(colliders,start.x,start.z,start.y),null,'Initial synthetic checkpoint is obstructed.');
 const routeReceipt=[];let from={...start};
 // Static capsule preflight (doors, NPCs, camera and ACT still require actual
 // browser acceptance). Never silently alter a blocked waypoint.
 for(const [x,z,label,radius] of segmentWaypoints(segment)){
  const moved=moveCapsule(from,x-from.x,z-from.z,colliders);
  const blocker=blockedByCapsule(colliders,x,z,.03);
  routeReceipt.push({label,from:{x:from.x,z:from.z},target:{x,z},radius,blocked:moved.blocked,error:Math.hypot(moved.x-x,moved.z-z),targetBlocker:blocker?.tag??null});
  from={x,z,y:.03};
 }
 const located=withWorldPosition(bought.save,{version:1,sceneId:'scene-family-home',mode:'foot',player:start,vehicle:null,seatId:null});
 assert.deepEqual(located.world.entry,entry);
 const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
 const written=writeSave(located,storage);assert.ok(written.ok,written.message);
 const loaded=loadSave(located.slot,storage);assert.ok(loaded.ok);
 assert.deepEqual(readWorldPosition(loaded.save).player,start);
 assert.deepEqual(readRoom(loaded.save,FAMILY_BUILD_UNIT),QA_PLAN.room);
 assert.deepEqual(readFamilyFixtures(loaded.save),QA_PLAN.fixtures);
 assert.equal(loaded.save.profile.cash,QA_PLAN.expectedCash);assert.deepEqual(loaded.save.world.entry,entry);
 return {serialized:mem.get(SAVE_KEY),entry,profile:loaded.save.profile,routeReceipt,start};
}
