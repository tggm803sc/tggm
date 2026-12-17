import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3 } from 'three';
import { buildNeighbourhood } from '../src/world/game/chester.js';
import { chesterMarketStockLayout } from '../src/world/game/chester-market-fixtures.js';
import { blockedByCapsule } from '../src/world/game/foot-physics.js';

test('different product silhouettes fit on the open shelves in three instance batches', () => {
  const scene=buildNeighbourhood({settings:{quality:'low'}});
  const pack=scene.root.getObjectByName('chester-market-packaged-goods');
  assert.equal(pack.children.length,3);
  assert.deepEqual(pack.children.map(m=>m.geometry.type),['BoxGeometry','CylinderGeometry','CylinderGeometry']);
  assert.equal(pack.children.reduce((sum,m)=>sum+m.count,0),48);
  assert.ok(pack.children.every(m=>m.isInstancedMesh&&m.instanceColor));
  scene.root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(pack);
  assert.ok(bounds.min.x>11 && bounds.max.x<16 && bounds.min.z>20.17 && bounds.max.z<24.03);
  for(const p of chesterMarketStockLayout().flat()){
    assert.ok([0.45,0.85,1.27].some(y=>Math.abs(p.y-p.h/2-(y+0.033))<1e-5));
  }
  assert.equal(scene.root.getObjectByName('chester-market-shelf-body-0'),undefined,'the shelf body must not hide stock');
  const register=scene.homeAnchors.find(a=>a.id==='market');
  assert.equal(blockedByCapsule(scene.colliders,register.x,register.z,0),null);
  assert.ok(scene.root.getObjectByName('chester-market-ceiling-diffusers')?.isInstancedMesh);
  assert.ok(scene.root.getObjectByName('chester-market-storefront-trim')?.isInstancedMesh);
});
