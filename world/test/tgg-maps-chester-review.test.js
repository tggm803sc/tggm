import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MAP_SOURCES,buildChesterMapReview,validateChesterSnapshot,validateRailSnapshot,geoToLocal,CHESTER_ORIGIN} from '../game-studio/src/tgg-maps-model.js';
import {projectChesterDowntown,planChesterDowntown} from '../src/world/geo/chester-downtown.js';
const raw=readFileSync(new URL('../public/geo/chester.json',import.meta.url));
const data=JSON.parse(raw);
const rail=JSON.parse(readFileSync(new URL('../public/geo/chester-rail-census-2026.json',import.meta.url)));
const review=()=>buildChesterMapReview(data,rail);
test('actual pinned Chester data and official clipped rail layer validate without changing input',()=>{
 assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),'069e923951a5dde40bf43b5dc3d9c3d7fcf7ee82');
 const before=JSON.stringify([data,rail]),r=review();
 assert.deepEqual(r.counts,{roads:236,buildings:123,estimatedOrUnknownHeights:123,terrainSamples:9216,railFeatures:5,
  downtownWays:24,downtownSegments:planChesterDowntown().filter(v=>v.sourceWay).length,gameSeams:1});
 assert.equal(r.collisionCommit,false);assert.equal(r.roomOrRoadCommit,false);
 assert.equal(JSON.stringify([data,rail]),before);
 assert.equal(rail.rawSha256,'616f2f59eca849a644c03b464cc36a6e9b14b5d858a74a9e6583972a56a99974');
 assert.equal(rail.features.reduce((n,f)=>n+f.points.length,0),90);
});
test('rail local projection uses matching east-positive and south-positive origin; game alignment preserves authored seam',()=>{
 assert.deepEqual(geoToLocal(CHESTER_ORIGIN),[0,-0]);
 const [x,z]=geoToLocal([CHESTER_ORIGIN[0]+.001,CHESTER_ORIGIN[1]+.001]);assert.ok(x>90&&x<94);assert.ok(z< -110&&z> -111);
 const r=review();
 assert.deepEqual(r.downtownAnchor,projectChesterDowntown([179.5,221.5]));
 assert.deepEqual(r.downtownAnchor,{x:-160,z:-60});
 assert.equal(r.alignment.filter(s=>s.kind==='authored-game-seam').length,1);
 assert.ok(r.railLines.every(f=>f.points.flat().every(Number.isFinite)));
});
test('bad provenance, feature IDs, non-finite geometry, stale source subset and rail bounds fail closed',()=>{
 for(const edit of [d=>d.provenance.license='proprietary',d=>d.origin=[0,0],d=>d.roads[0].points[0][0]=Infinity,d=>d.buildings[0].id='invalid',d=>d.terrain.grid[1]=NaN]){
  const malformed=structuredClone(data);edit(malformed);assert.throws(()=>validateChesterSnapshot(malformed));
 }
 const stale=structuredClone(data);stale.roads=stale.roads.filter(r=>r.id!=='w129916664');assert.throws(()=>buildChesterMapReview(stale,rail),/excerpt/);
 const out=structuredClone(rail);out.features[0].points[0][0]=-80;assert.throws(()=>validateRailSnapshot(out),/outside/);
});
test('source registry is explicit: ODbL, separate Census rail, original DEM attribution and future-only providers',()=>{
 assert.match(MAP_SOURCES.find(s=>s.id==='osm').license,/ODbL/);
 assert.equal(MAP_SOURCES.find(s=>s.id==='rail').license,'US Government public domain');
 assert.match(MAP_SOURCES.find(s=>s.id==='terrain').label,/USGS/);
 assert.match(MAP_SOURCES.find(s=>s.id==='3dep').status,/not imported/);
 assert.match(MAP_SOURCES.find(s=>s.id==='tiger-roads').status,/not imported/);
});
