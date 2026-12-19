import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { CHESTER_FIRE_RESCUE as site } from '../src/world/game/chester-fire-rescue.js';
import { buildSurfaceIndex, stepFoot } from '../src/world/game/foot-physics.js';

const town=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
const own=town.colliders.filter(b=>b.tag?.startsWith('chester-fire-rescue-'));
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
test('Station One parks a fire engine and ladder truck without blocking existing buildings',()=>{
  for(const id of ['engine-body','ladder-body']) assert.ok(own.some(b=>b.tag==='chester-fire-rescue-'+id));
  for(const a of own) assert.ok(!town.colliders.some(b=>!own.includes(b)&&overlap(a,b)),a.tag);
  assert.ok(town.map.buildings.some(b=>b.label===site.label));
  assert.ok(town.map.roads.some(b=>b.label===site.road.label));
});
test('the public board is accessible from Columbia Street without stepping into a fire bay',()=>{
  const world={surfaces:buildSurfaceIndex(town.grounds),colliders:town.colliders,bounds:town.bounds};
  let p={...site.approach,y:.098,grounded:true,vy:0};
  for(let i=0;i<310;i++)p=stepFoot(p,{dirX:-1,dirZ:0,speed:2.4},world,1/60);
  assert.ok(Math.hypot(p.x-site.visitor.x,p.z-site.visitor.z)<.15,JSON.stringify(p));
  assert.ok(!p.blocked&&Math.abs(p.y-.136)<.01);
  assert.equal(town.eastChesterPlaces.find(x=>x.id===site.id).action,'Read the Station One visitor board');
});
