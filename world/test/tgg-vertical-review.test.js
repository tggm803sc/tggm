import test from 'node:test';
import assert from 'node:assert/strict';
import {FAMILY_BUILD_UNIT} from '../src/world/life/furniture-room.js';
import {perimeterPlan} from '../src/world/life/tgg-architecture-review.js';
import {LEVELS,reviewVerticalPlan} from '../src/world/life/tgg-vertical-review.js';
const unit=FAMILY_BUILD_UNIT,zoneId='living';
const floors=LEVELS.map(l=>({id:l.id,edges:perimeterPlan(unit,zoneId)}));
const at=(floor,x=1,z=1)=>({floor,x,z});
const lift={id:'lift',kind:'elevator',from:at('ground'),to:at('rooftop')};
const route={from:at('ground'),to:at('rooftop')};
const check=(other={})=>reviewVerticalPlan({unit,zoneId,floors,portals:[lift],route,...other});
test('conceptual levels exact 3.2m, aligned elevator proposal yields connected route and exact review quote',()=>{
 const result=check();assert.equal(result.ok,true,result.reason);
 assert.deepEqual(result.report.levels.map(l=>l.height),[0,3.2,6.4,9.6]);
 assert.equal(result.report.portals[0].riseMetres,9.6);assert.equal(result.report.quote.portalEstimate,11400);
 assert.equal(result.report.quote.liveCashEffect,0);assert.equal(result.report.route.ok,true);assert.equal(result.report.route.links.length,1);
});
test('missing, misaligned, outside, intermediate obstructed and duplicate endpoints rejected',()=>{
 assert.equal(check({floors:floors.filter(f=>f.id!=='mezzanine')}).ok,false);
 assert.equal(check({portals:[{...lift,to:at('rooftop',2,1)}]}).ok,false);
 assert.equal(check({portals:[{...lift,to:at('missing')}]}).ok,false);
 assert.equal(check({blocked:[at('mezzanine',2,2)]}).ok,false);
 assert.equal(check({portals:[lift,{...lift,id:'duplicate'}]}).ok,false);
 assert.equal(check({floors:[...floors,floors[0]]}).ok,false);
 assert.equal(check({portals:[{...lift,kind:'stairs'}]}).ok,false);
});
test('adjacent stair review chain with distinct landing footprints; rejected when overlapping',()=>{
 const stairs=[{id:'one',kind:'stairs',from:at('ground',0,0),to:at('mezzanine',0,0)},
  {id:'two',kind:'stairs',from:at('mezzanine',5,0),to:at('penthouse',5,0)},
  {id:'three',kind:'stairs',from:at('penthouse',10,0),to:at('rooftop',10,0)}];
 const r=check({portals:stairs,route:{from:at('ground',0,0),to:at('rooftop',10,0)}});
 assert.equal(r.ok,true,r.reason);assert.equal(r.report.route.ok,true);assert.equal(r.report.route.links.length,3);assert.equal(r.report.quote.portalEstimate,3600);
 assert.equal(check({portals:[stairs[0],{...stairs[1],from:at('mezzanine',0,0),to:at('penthouse',0,0)}]}).ok,false);
});
test('disconnected and marked blocked route endpoints return explicit route failure, not a walking claim',()=>{
 const no=check({portals:[]});assert.equal(no.ok,true);assert.equal(no.report.route.ok,false);
 const blocked=check({portals:[],blocked:[at('ground')],route});
 assert.equal(blocked.ok,true);assert.match(blocked.report.route.reason,/blocked/);
 assert.equal(check({portals:[lift],floors:floors.map(f=>f.id==='mezzanine'?{...f,edges:[]}:f)}).ok,false);
});
