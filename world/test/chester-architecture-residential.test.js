import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { CHESTER_COURT, streetballCourtPerimeter } from '../src/world/game/streetball-venues.js';
import { buildChesterResidentialArchitecture, buildChesterParkForestArchitecture } from '../src/world/game/chester-architecture-residential.js';

const settings = {mobile:true,detail:'low'};
const inside = (rect,x,z)=>rect.minX<=x&&x<=rect.maxX&&rect.minZ<=z&&z<=rect.maxZ;
const overlaps = (a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;

// Real authored Chester coordinates and collision boxes, not synthetic lot spacing.
test('Southern houses fill Main and Saluda while keeping the active block open',()=>{
  const town=buildNeighbourhood({settings,includeStackhouse:true});
  const existing=town.colliders.filter(r=>!r.tag?.startsWith('chester-residential-')&&r.tag!=='chester-park-fence');
  const added=buildChesterResidentialArchitecture({roads:town.map.roads,keepClear:existing,settings});
  const houses=added.colliders.filter(c=>c.tag==='chester-residential-house');
  assert.ok(houses.length>=8);
  assert.equal(houses.length,added.buildings.length);
  assert.ok(added.lots.some(l=>l.label==='Saluda Street'&&l.z < -195));
  assert.ok(added.lots.some(l=>l.label==='Main Street'&&l.z>-40));
  assert.ok(added.lots.some(l=>l.label==='Pine Avenue'));
  assert.ok(added.lots.every(l=>l.driveway>=8&&Math.abs(l.x)>18));
  assert.ok(houses.every(a=>!existing.some(b=>overlaps(a,b))));
  assert.ok(added.root.children.filter(o=>o.isInstancedMesh).length<=10);
  assert.ok(added.root.getObjectByName('chester-architecture-roof').count>houses.length*2);
  for(const collider of houses)assert.ok(!inside(collider,0,12));
});

test('chain-link panels surround the active court without closing the walking entrance',()=>{
  const added=buildChesterResidentialArchitecture({settings});
  const colliders=added.colliders.filter(c=>c.tag==='chester-park-fence');
  const court=streetballCourtPerimeter(CHESTER_COURT.id,0);
  assert.ok(added.root.getObjectByName('chester-park-chain-link')?.isLineSegments);
  assert.equal(colliders.length,5);
  assert.ok(colliders.every(c=>!overlaps(c,court)));
  for(let z=18;z<30;z+=.25){
    for(const dx of [-1.2,0,1.2])assert.ok(!colliders.some(r=>inside(r,CHESTER_COURT.x+dx,z)));
  }
});

test('lakeside forest keeps the water, trail, dock and reservations free on Mobile Low',()=>{
  const trail=[{x:-111,z:-135},{x:-111,z:-20},{x:-90,z:9},{x:0,z:12},{x:106,z:12},{x:111,z:-143}];
  const reserved={minX:97,maxX:116,minZ:-94,maxZ:-74};
  const low=buildChesterParkForestArchitecture({trail,keepClear:[reserved],settings});
  const high=buildChesterParkForestArchitecture({trail,keepClear:[reserved]});
  assert.ok(low.trees.length>=25&&low.trees.length<=64);
  assert.ok(high.trees.length>low.trees.length);
  assert.ok(low.trees.every(row=>!inside(reserved,row.x,row.z)));
  assert.ok(low.trees.every(row=>!inside({minX:-89,maxX:88,minZ:-133,maxZ:-24},row.x,row.z)));
  assert.ok(low.trees.every(row=>!inside({minX:-5,maxX:5,minZ:-52,maxZ:12},row.x,row.z)));
  assert.ok(low.trees.every(row=>!inside({minX:-116.4,maxX:-105.6,minZ:-135,maxZ:-20},row.x,row.z)));
  assert.ok(low.trees.every(row=>!inside({minX:105.6,maxX:116.4,minZ:-130,maxZ:-28},row.x,row.z)));
  assert.equal(low.trees.length,low.colliders.length);
  assert.equal(low.root.children.filter(o=>o.isInstancedMesh).length,2);
  assert.deepEqual(low.grounds,[]);
});
