import test from 'node:test';
import assert from 'node:assert/strict';
import { CHESTER_OUTER_WALK as W,planChesterOuterWalk } from '../src/world/game/chester-outer-walk-link.js';
import { buildSurfaceIndex,groundAt } from '../src/world/game/foot-physics.js';

test('outer footway stays in the original flat right-of-way, 1.50m wide',()=>{
 const {grounds}=planChesterOuterWalk();
 assert.equal(grounds.length,11);
 assert.ok(Math.abs(W.maxX-W.minX-1.5)<1e-8);
 for(const row of grounds){
  assert.ok(row.minX>=W.roadEdgeX+.34&&row.maxX<W.clearanceMaxX);
  assert.equal(row.minX,W.minX);assert.equal(row.maxX,W.maxX);
  assert.ok(row.maxZ<=W.gadsdenFarZ||row.minZ>=W.gadsdenNearZ,'never cover Gadsden vehicle lane');
  assert.ok(row.minZ>=W.endZ&&row.maxZ<=W.startZ);
 }
});
test('match flat supports across both paved spans and leave existing road support at zebra',()=>{
 const {grounds}=planChesterOuterWalk();
 const existingRoad={minX:-160,maxX:-65,minZ:-48.5,maxZ:-41.5,top:.074,kind:'road'};
 const index=buildSurfaceIndex([...grounds,existingRoad]);
 let prev=.12;
 for(let z=5.58;z>=-54;z-=.02){
  const hit=groundAt(index,W.centerX,z);
  assert.ok(hit,'continuous ground at '+z);
  assert.ok(Math.abs(hit.top-prev)<=.0101,'low grade transition at '+z);
  assert.equal(hit.surface.kind,z<-41.5&&z>-48.5?'road':'sidewalk');
  prev=hit.top;
 }
 assert.equal(groundAt(index,W.centerX,-54.01),null,'stop before downtown junction');
});
test('zebra extension stays on the existing stripes and exactly matches approach width',()=>{
 const {extensions}=planChesterOuterWalk();assert.equal(extensions.length,10);
 for(const e of extensions){
  assert.ok(e.minX>=W.minX&&e.maxX<=W.maxX);
  assert.ok(e.maxX<=-155.42||e.minX>=-154.58);
  assert.ok(e.minZ>W.gadsdenFarZ&&e.maxZ<W.gadsdenNearZ);
  assert.ok(Math.abs(e.maxZ-e.minZ-.38)<1e-8);
 }
});
