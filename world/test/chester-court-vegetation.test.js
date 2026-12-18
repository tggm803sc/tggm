import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Matrix4, Vector3 } from 'three';
import { buildChesterThresholdView, buildNeighbourhood } from '../src/world/game/chester.js';
import { buildConnectedChester } from '../src/world/game/connected-chester.js';
import { CHESTER_COURT, streetballCourtPerimeter } from '../src/world/game/streetball-venues.js';
import { NEIGHBORHOOD_ANCHORS, STORES } from '../src/world/life/neighborhood.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';
import { CHESTER_HOUSE_SETBACK } from '../src/world/life/chester-property-layout.js';

const opts={settings:{quality:'low',dynamicLights:0}};
const exclusion=streetballCourtPerimeter(CHESTER_COURT.id,3);
const plants=/^chester-(?:lot-(?:canopies|pines|groundcover)|horizon-(?:oaks|pines))$/;
const xzOverlap=(a,b)=>a.max.x>=b.minX&&a.min.x<=b.maxX&&a.max.z>=b.minZ&&a.min.z<=b.maxZ;
function expectClear(scene,dz){
  scene.root.updateMatrixWorld(true);
  const bounds={...exclusion,minZ:exclusion.minZ+dz,maxZ:exclusion.maxZ+dz};
  let count=0;
  scene.root.traverse(m=>{
    if(!plants.test(m.name))return;
    const g=m.geometry,index=g.index,p=g.getAttribute('position');
    const ib=new Box3(),instanceMatrix=new Matrix4(),v=new Vector3();
    if(m.isInstancedMesh){
      g.computeBoundingBox();
      for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,instanceMatrix);
        ib.copy(g.boundingBox).applyMatrix4(instanceMatrix).applyMatrix4(m.matrixWorld);
        assert.ok(!xzOverlap(ib,bounds),m.name+' intersects the protected apron');
        count++;
      }
      return;
    }
    for(let i=0;i<(index?.count??p.count);i+=3){
      ib.makeEmpty();
      for(let j=0;j<3;j++)ib.expandByPoint(v.fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(m.matrixWorld));
      assert.ok(!xzOverlap(ib,bounds),m.name+' enters the courtyard');
    }
    count++;
  });
  assert.ok(count>20,'test must inspect real plants, not an empty street');
}
test('court slab retains a three-meter margin free of actual plant geometry in the normal and connected street',()=>{
  assert.deepEqual(exclusion,{minX:41,maxX:67,minZ:21,maxZ:39});
  expectClear(buildNeighbourhood(opts),0);
  expectClear(buildConnectedChester({...opts,streetFrame:true}),0);
  expectClear(buildConnectedChester({...opts,streetFrame:false}),CHESTER_HOUSE_SETBACK);
  expectClear(buildChesterThresholdView(opts),CHESTER_HOUSE_SETBACK);
});

test('the neighboring record shop and its real collision footprint no longer intrude into the court apron',()=>{
  const shop=STORES.find(row=>row.id==='second-spin');
  const door=NEIGHBORHOOD_ANCHORS.find(row=>row.id==='records');
  assert.equal(door.x,shop.door.x);
  assert.ok(shop.x+shop.w/2+.30<exclusion.minX,'the eave clears the 3 m margin');
  const scene=buildNeighbourhood(opts);
  const facade=scene.colliders.find(box=>box.tag===shop.kind &&
    Math.abs(box.minX-(shop.x-shop.w/2))<1e-8 &&
    Math.abs(box.minZ-(shop.z-shop.d/2))<1e-8);
  assert.ok(facade,'the actual exterior shop footprint still has real collision');
  assert.ok(facade.maxX<exclusion.minX,'no physical shop piece enters the apron');
  assert.equal(scene.chesterShops.some(site=>site.id==='second-spin'),false,'only one Records entrance');
  const entry=scene.chesterArchitecture.recordsDoor;
  assert.equal(entry.x,door.x);
  assert.equal(blockedByCapsule(scene.colliders,entry.x,entry.z,.06),null,
    'the canonical Records doorway is a clear exterior approach');
});
