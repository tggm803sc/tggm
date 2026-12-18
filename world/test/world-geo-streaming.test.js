import test from 'node:test';
import assert from 'node:assert/strict';
import {planGeoTiles,GEO_QUALITY} from '../src/world/game/geo-streaming.js';
test('mobile budget prioritizes player tile',()=>{const p=planGeoTiles({x:0,z:0,...GEO_QUALITY.mobile});assert.equal(p.desired.length,9);assert.equal(p.desired[0].id,'0:0');});
test('crossing boundary retains six of nine tiles',()=>{const a=planGeoTiles({x:255,z:0,...GEO_QUALITY.mobile});const b=planGeoTiles({x:256,z:0,...GEO_QUALITY.mobile,resident:a.desired.map(t=>t.id)});assert.equal(b.retain.length,6);assert.equal(b.load.length,3);assert.equal(b.unload.length,3);});
test('negative coordinates and invalid budgets',()=>{assert.equal(planGeoTiles({x:-1,z:-1,maxTiles:1}).center,'-1:-1');assert.throws(()=>planGeoTiles({x:0,z:0,tileSize:0}),RangeError);});
