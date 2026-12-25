import test from 'node:test';
import assert from 'node:assert/strict';
import {FAMILY_BUILD_UNIT,emptyRoom} from '../src/world/life/furniture-room.js';
import {reviewArchitecture,reviewArchitectureRadar,perimeterPlan} from '../src/world/life/tgg-architecture-review.js';
const unit=FAMILY_BUILD_UNIT,zoneId='living',options={unit,colliders:[]};
const review=(after,before=[])=>reviewArchitecture({unit,zoneId,after,before});
test('open/closed door toggles traversal without changing enclosure or structural quote',()=>{
 const plan=perimeterPlan(unit,zoneId),closed=plan.map(e=>e.kind==='door'?{...e,open:false}:e);
 const a=review(plan),b=review(closed,plan);
 assert.equal(a.report.rooms.length,1);assert.equal(a.report.traversalLinks.length,1);
 assert.equal(b.report.rooms.length,1);assert.equal(b.report.traversalLinks.length,0);assert.equal(b.report.quote.total,0);
 assert.equal(review([...plan,{...plan.find(e=>e.kind==='door'),open:false}]).ok,false);
});
test('window keeps enclosure and never creates walk traversal even when open',()=>{
 const plan=perimeterPlan(unit,zoneId).map(e=>e.kind==='door'?{...e,kind:'window',open:true}:e);
 const open=review(plan),closed=review(plan.map(e=>e.kind==='window'?{...e,open:false}:e),plan);
 assert.equal(open.report.rooms.length,1);assert.equal(open.report.traversalLinks.length,0);
 assert.equal(closed.report.traversalLinks.length,0);assert.equal(closed.report.quote.total,0);
 assert.equal(review([...plan,{...plan[0],open:true}]).ok,false);
});
test('radar heat uses enclosed pocket cells and existing placed-item ratings only',()=>{
 const after=perimeterPlan(unit,zoneId);
 const raw={...emptyRoom(unit),items:[{id:'seat-a',catalogId:'studio-stool',x:-7,z:5,rotation:0}]};
 const original=structuredClone(raw),r=reviewArchitectureRadar({unit,zoneId,after,room:raw,options});
 assert.equal(r.ok,true,r.reason);assert.equal(r.report.heat.length,1);
 assert.deepEqual(r.report.heat[0].items,['seat-a']);assert.ok(r.report.heat[0].score>0);
 assert.ok(r.report.cells.every(row=>row.every(id=>id===r.report.heat[0].id)));
 assert.deepEqual(raw,original);
 assert.equal(reviewArchitectureRadar({unit,zoneId,after,room:raw,options:{unit,colliders:[{minX:-8,maxX:-6,minZ:4,maxZ:6}]}}).ok,false);
 const outside=reviewArchitectureRadar({unit,zoneId,after:[],room:raw,options});
 assert.equal(outside.report.heat.length,0);
});
