import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome } from '../src/world/game/family-home.js';

for (const id of ['mobile-low','performance']) test(`${id} batches fixed cabinet and counter surfaces but preserves their names and colliders`, () => {
  const mobile = buildFamilyHome({settings:{id,detail:'low',dynamicLights:0}});
  const baseline = buildFamilyHome({settings:{detail:'low',dynamicLights:0}});
  const names = {'kitchen-cabinet':5,'kitchen-countertop':4};
  const parts = (scene,name) => {
    const matching=[];
    scene.root.traverse(node=>{if(node.name===name)matching.push(node);});
    return matching;
  };
  for(const [name,count] of Object.entries(names)) {
    const old=parts(baseline,name);
    const next=parts(mobile,name);
    assert.equal(old.length,count);
    assert.equal(next.length,count);
    assert.ok(old.every(n=>n.isMesh&&n.castShadow));
    assert.ok(next.every(n=>n.userData.tggMerged&&n.userData.mergedBounds));
    assert.equal(new Set(next.map(n=>n.userData.mergedInto)).size,1);
    const key = node=>[node.position.x,node.position.y,node.position.z].map(n=>n.toFixed(4)).join(':');
    assert.deepEqual(next.map(key).sort(),old.map(key).sort());
  }
  assert.deepEqual(mobile.colliders,baseline.colliders);
  assert.ok(mobile.root.getObjectByName('family-television-screen').isMesh);
});
