import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Vector3 } from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';

const profile = { mobile:true, detail:'low', dynamicLights:0, shadows:false };
const baseline = buildFamilyHome({ settings:{...profile, id:'pc-high'} });
const mobile = buildFamilyHome({ settings:{...profile, id:'mobile-low'} });
const performance = buildFamilyHome({ settings:{...profile, id:'performance'} });
const selected = ['sofa-back-cushion','sofa-arm','kitchen-cabinet','kitchen-countertop'];
const parts = (scene, name) => {
  const out = [];
  scene.root.traverse(node => { if (node.name === name) out.push(node); });
  return out.sort((a,b)=> a.position.x-b.position.x || a.position.z-b.position.z);
};

test('Chester Mobile Performance combines only fixed furniture panels', () => {
  assert.ok(mobile.batching.merged > baseline.batching.merged);
  assert.ok(mobile.batching.after <= baseline.batching.after-8, JSON.stringify({
    baseline:baseline.batching.after, mobile:mobile.batching.after,
  }));
  assert.equal(performance.batching.after, mobile.batching.after);
  baseline.root.updateMatrixWorld(true);
  mobile.root.updateMatrixWorld(true);
  for (const name of selected) {
    const source = parts(baseline,name), baked = parts(mobile,name);
    assert.equal(source.length,baked.length,name);
    assert.ok(source.length>1,name);
    for(let i=0;i<source.length;i++){
      assert.equal(source[i].isMesh,true,name);
      const data=baked[i].userData;
      assert.equal(data.tggMerged,true,name);
      assert.ok(new Box3().setFromObject(source[i],true).min.distanceTo(new Vector3(data.mergedBounds.minX,data.mergedBounds.minY,data.mergedBounds.minZ))<0.0002,name);
      assert.ok(new Box3().setFromObject(source[i],true).max.distanceTo(new Vector3(data.mergedBounds.maxX,data.mergedBounds.maxY,data.mergedBounds.maxZ))<0.0002,name);
      const batch=mobile.root.getObjectByName(data.mergedInto);
      assert.equal(batch.material.color.getHex(),source[i].material.color.getHex(),name);
      assert.equal(batch.material.map,source[i].material.map,name);
      assert.equal(batch.material.roughness,source[i].material.roughness,name);
    }
  }
});
test('Chester walk, seating, doors and TV keep their original owners', () => {
  assert.deepEqual(mobile.colliders,baseline.colliders);
  assert.deepEqual(mobile.bounds,baseline.bounds);
  assert.deepEqual(mobile.spawn,baseline.spawn);
  assert.deepEqual(mobile.furnitureSeats,baseline.furnitureSeats);
  assert.ok(mobile.doors.length>0);
  assert.equal(mobile.doors.length,baseline.doors.length);
  for(const name of ['sofa-seat','family-television-screen']){
    const mes=parts(mobile,name);
    assert.ok(mes.length>0,name);
    assert.ok(mes.every(node=>node.isMesh&&!node.userData.tggMerged),name);
  }
  const windowName='family-south-living-window';
  const window = scene => scene.root.getObjectByName(windowName);
  assert.ok(window(mobile)?.children.length>0);
  assert.equal(window(mobile).children.length,window(baseline).children.length);
  assert.ok(!window(mobile).userData.tggMerged);
});
