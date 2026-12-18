import test from 'node:test';
import assert from 'node:assert/strict';
import {localProjection,importGeoWorld} from '../src/world/game/geo-world.js';
test('local origin and east/north orientation',()=>{const p=localProjection(-81,35);assert.deepEqual(p([-81,35]).map(x=>x||0),[0,0]);assert.ok(p([-80.999,35])[0]>80);assert.ok(p([-81,35.001])[1]<-100);});
test('import requires provenance and preserves road properties',()=>{const c={type:'FeatureCollection',features:[{properties:{highway:'motorway',lanes:'4'},geometry:{type:'LineString',coordinates:[[-81,35],[-80.999,35]]}}]};assert.throws(()=>importGeoWorld(c,{origin:[-81,35]}));const r=importGeoWorld(c,{origin:[-81,35],source:'synthetic test',license:'CC0',version:'1'});assert.equal(r.roads[0].lanes,4);assert.equal(r.rejected.length,0);});
test('invalid coordinates rejected',()=>{assert.throws(()=>localProjection(0,0)([NaN,0]));});
