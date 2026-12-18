import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { buildChesterCivicLandmarks, CHESTER_BURR_ROCK, markChesterCourthouse } from '../src/world/game/chester-civic-landmarks.js';

const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
function laneGap(road,x,z){
  const {from:a,to:b,width}=road,dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)-width*.5;
}

test('compressed Chester civic landmarks reserve their own pockets, not the connected roads',()=>{
  const town=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const civic=buildChesterCivicLandmarks();
  for(const box of civic.colliders){
    assert.ok(!town.colliders.some(existing=>existing.tag!==box.tag&&overlap(box,existing)),box.tag+' overlaps another site');
    for(let x=box.minX;x<=box.maxX;x+=.3)for(let z=box.minZ;z<=box.maxZ;z+=.3){
      assert.ok(town.map.roads.every(road=>laneGap(road,x,z)>.25),box.tag+' drifts into a travel lane');
    }
  }
  const {approachX:x,approachZ:z,radius:r}=CHESTER_BURR_ROCK;
  assert.ok(town.map.roads.every(road=>laneGap(road,x,z)>r));
  const footprint={minX:x-.42,maxX:x+.42,minZ:z-.42,maxZ:z+.42};
  assert.ok(![...town.colliders,...civic.colliders].some(box=>overlap(footprint,box)));
});

test('real civic silhouettes and readable markers stay within a small render batch budget',()=>{
  const town=buildNeighbourhood({settings:{mobile:true,detail:'low'}});
  const civic=buildChesterCivicLandmarks();
  const opera=civic.root.getObjectByName('chester-city-hall-opera-house');
  const bounds=new Box3().setFromObject(opera);
  assert.ok(bounds.max.y>15&&bounds.max.y<17);
  assert.ok(opera.getObjectByName('chester-opera-brick').material.map);
  assert.equal(opera.getObjectByName('chester-opera-house-date').userData.inscription,'1891');
  assert.equal(civic.root.getObjectByName('chester-aaron-burr-rock-plaque').userData.inscription,'AARON BURR ROCK\nMONUMENT SQUARE');
  markChesterCourthouse(town.root);
  markChesterCourthouse(town.root);
  const house=town.root.getObjectByName('chester-county-courthouse');
  assert.equal(house.children.filter(node=>node.name==='chester-courthouse-1852-plaque').length,1);
  let draws=0;
  civic.root.traverse(node=>{if(node.isMesh)draws++;});
  assert.ok(draws<=13,draws);
});
