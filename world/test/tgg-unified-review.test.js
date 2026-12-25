import test from 'node:test';
import assert from 'node:assert/strict';
import {architectureSceneLines} from '../src/world/ui/tgg-unified-review.js';
import {perimeterPlan} from '../src/world/life/tgg-architecture-review.js';
import {createScenePackage} from '../src/world/studio/tgg-scene-package.js';
import {emptyRoom,FAMILY_BUILD_UNIT} from '../src/world/life/furniture-room.js';
test('architecture bridge excludes door/window/arch openings and exports only review wall lines',async()=>{
 const unit=FAMILY_BUILD_UNIT,zoneId='living',edges=perimeterPlan(unit,zoneId);
 const lines=architectureSceneLines(unit,zoneId,edges);
 assert.equal(lines.omitted,1);
 assert.equal(lines.lines.length,edges.length-1);
 const room={...emptyRoom(unit),items:[{id:'not-exported',catalogId:'side-table',x:-7,z:5,rotation:90}]};
 const pkg=JSON.parse((await createScenePackage(room,{reviewBudget:2000,reviewEdges:lines.lines})).document);
 assert.ok(pkg.wall_segments.length>0&&pkg.wall_segments.length<lines.lines.length);
 assert.ok(pkg.wall_segments.every(e=>e.kind==='review_edge_not_physical_wall'));
 for(const opening of ['window','archway']){
  const next=edges.map(e=>e.kind==='door'?{...e,kind:opening}:e);
  assert.equal(architectureSceneLines(unit,zoneId,next).omitted,1);
 }
 assert.throws(()=>architectureSceneLines(unit,zoneId,[{x:999,z:0,side:'N',kind:'wall'}]));
});
