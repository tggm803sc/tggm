import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareerSave} from '../src/world/save.js';
import {emptyRoom,FAMILY_BUILD_UNIT,validateRoom,changeRoom,catalogFurniture} from '../src/world/life/furniture-room.js';
import {surfaceReviewGrid} from '../src/world/life/tgg-surface-review.js';
import {canonicalEdge,reviewArchitecture,perimeterPlan,ARCHITECTURE_PRESETS,reviewFurnishingPreset} from '../src/world/life/tgg-architecture-review.js';
const unit=FAMILY_BUILD_UNIT,zoneId='living',options={unit,colliders:[]};
const makeSave=(cash=40000)=>createCareerSave({profile:{id:'arch-qa',cash}}).save;
const review=(after,before=[])=>reviewArchitecture({unit,zoneId,after,before});
test('opposing sides canonicalize and charge once; conflicting/out-of-bounds refused',()=>{
 const grid=surfaceReviewGrid(unit,zoneId);
 const a={x:2,z:1,side:'E',kind:'wall'},b={x:3,z:1,side:'W',kind:'wall'};
 assert.equal(canonicalEdge(grid,a).key,canonicalEdge(grid,b).key);
 const result=review([a,b]);assert.equal(result.ok,true,result.reason);assert.equal(result.report.quote.additions,1);assert.equal(result.report.quote.buildCost,12);
 assert.equal(review([a,{...b,kind:'door'}]).ok,false);
 assert.equal(review([{...a,x:999}]).ok,false);
 const remove=review([], [a,b]);assert.equal(remove.report.quote.removals,1);assert.equal(remove.report.quote.demolitionCost,5);
 const replace=review([{...a,kind:'archway'}],[a]);assert.equal(replace.report.quote.total,29);
});
test('BFS distinguishes enclosed rooms and links doors without merging room identity',()=>{
 const grid=surfaceReviewGrid(unit,zoneId),perimeter=perimeterPlan(unit,zoneId);
 assert.equal(review([]).report.rooms.length,0);
 const one=review(perimeter);assert.equal(one.report.rooms.length,1);assert.equal(one.report.traversalLinks.length,1);
 const mid=Math.floor(grid.cols/2);const divider=Array.from({length:grid.rows},(_,z)=>({x:mid,z,side:'W',kind:z===1?'door':'wall'}));
 const two=review([...perimeter,...divider]);assert.equal(two.report.rooms.length,2);
 assert.equal(two.report.traversalLinks.length,2);assert.ok(two.report.traversalLinks.some(l=>l.from!=='outside'&&l.to!=='outside'));
 assert.equal(review(perimeter,perimeter).report.quote.total,0);
 assert.equal(review(perimeter.filter(e=>e.side!=='N')).report.rooms.length,0);
});
test('all preset catalog IDs are real; success uses canonical collision and quote without modifying save',()=>{
 const save=makeSave(),room=emptyRoom(unit),before=structuredClone(save);
 for(const preset of ARCHITECTURE_PRESETS){
  assert.ok(preset.ids.every(id=>catalogFurniture(id)));
  const r=reviewFurnishingPreset(save,room,{options,id:preset.id,budget:40000});
  assert.equal(r.ok,true,preset.id+': '+r.reason);
  assert.equal(r.added.length,preset.ids.length);
  assert.equal(validateRoom(r.room,options).ok,true);
  assert.equal(changeRoom(save,r.room,options).cost,r.quote.layoutCost);
  assert.deepEqual(save,before);
 }
});
test('preset rejects impossible budget or colliders, does not clear existing furniture',()=>{
 const save=makeSave(),room={...emptyRoom(unit),items:[{id:'existing',catalogId:'side-table',x:-7,z:5,rotation:0}]},before=structuredClone(room);
 assert.equal(reviewFurnishingPreset(save,room,{options,id:'studio',budget:1}).ok,false);
 const result=reviewFurnishingPreset(save,room,{options,id:'retail',budget:40000});assert.equal(result.ok,true,result.reason);
 assert.ok(result.room.items.some(i=>i.id==='existing'));assert.deepEqual(room,before);
 assert.equal(reviewFurnishingPreset(save,emptyRoom(unit),{options:{unit,colliders:[{minX:-10,maxX:10,minZ:-10,maxZ:10}]},id:'studio',budget:40000}).ok,false);
 assert.equal(save.profile.cash,40000);
});
