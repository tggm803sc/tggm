import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { CHESTER_MAIN_LIBRARY as site } from '../src/world/game/chester-main-library.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';

const town=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
const own=town.colliders.filter(b=>b.tag?.startsWith(site.id+'-'));
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
test('Center Street library has furnishings, a map label, and no overlap with existing colliders',()=>{
  for(const kind of ['bookcase','reading-table','window-glass']) {
    assert.equal(own.filter(b=>b.tag===site.id+'-'+kind).length,2);
  }
  for(const a of own) assert.ok(!town.colliders.some(b=>!own.includes(b)&&overlap(a,b)),a.tag);
  assert.ok(town.map.buildings.some(b=>b.label===site.label));
  assert.ok(town.map.roads.some(b=>b.label==='Center Street'));
});
test('the visitor pathway reaches the public board on foot from Center Street',()=>{
  const world={surfaces:buildSurfaceIndex(town.grounds),colliders:town.colliders,bounds:town.bounds};
  let p={...site.approach,y:.08,grounded:true,vy:0};
  for(let i=0;i<325;i++)p=stepFoot(p,{dirX:0,dirZ:-1,speed:2.4},world,1/60);
  assert.ok(Math.hypot(p.x-site.visitor.x,p.z-site.visitor.z)<.15,JSON.stringify(p));
  assert.ok(!p.blocked&&Math.abs(p.y-.14)<.01);
  assert.equal(town.eastChesterPlaces.find(x=>x.id===site.id).action,'Read the Main Library welcome board');
});
