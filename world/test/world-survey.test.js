import assert from 'node:assert/strict';
import test from 'node:test';
import { auditWorldRoads, probeWorldRoads } from '../src/world/geo/world-survey.mjs';
import { ROAD_LINKS } from '../src/world/world-road-links.js';
test('the real opening route maps both directions without pretending the world is finished',()=>{
  const r=auditWorldRoads();
  assert.deepEqual(r.problems,[]);
  assert.equal(r.itinerary.length,4);
  assert.ok(r.itinerary.every(x=>x.forward&&x.reverse&&x.visualChecks.includes('physical Android')));
  assert.equal(r.evidence,'source topology only');
});
test('every real connector has an on-road trigger and rejects approaching, side and foot traffic',()=>{
  for(const g of probeWorldRoads())assert.ok(g.pass&&g.approachBlocked&&g.sideBlocked&&g.onFootBlocked,JSON.stringify(g));
});
test('missing and corrupt road data stays visible instead of inventing a connection',()=>{
  const bad={...ROAD_LINKS[0],spawn:{x:NaN,z:3,heading:0}};
  const r=auditWorldRoads({links:[bad],gates:{}});
  assert.equal(r.problems[0].reason,'invalid endpoint, gate or target spawn');
  assert.ok(r.itinerary.every(x=>x.state==='missing authored direction'));
});
