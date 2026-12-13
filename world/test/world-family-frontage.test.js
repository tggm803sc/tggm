import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyFrontage, FRONTAGE_SEGMENTS } from '../src/world/game/family-frontage.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';

test('frontage is one bounded colored draw entirely outside the interior', () => {
  const m=buildFamilyFrontage();
  const p=m.geometry.getAttribute('position');
  const c=m.geometry.getAttribute('color');
  const tris=m.geometry.getIndex().count/3;
  m.geometry.computeBoundingBox();
  assert.equal(c.count,p.count);
  assert.ok(m.material.vertexColors && m.geometry.groups.length===0);
  assert.ok(m.geometry.boundingBox.min.z>7.10,'cladding never reaches the interior rooms');
  assert.ok(tris>800 && tris<3900,'low-complexity exterior geometry');
  for(let i=0;i<p.count;i++){
    // The facade itself must never fill the actual doorway.
    if (p.getZ(i)<7.42 && p.getY(i)>.18 && p.getY(i)<2.08)
      assert.ok(Math.abs(p.getX(i))>=.84);
  }
  assert.deepEqual(FRONTAGE_SEGMENTS.map(s=>s.window.x),[-2.72,5]);
});

test('built family home keeps the 185-mesh mobile budget and normal exit',()=>{
  const {root,batching,doorExit,grounds,homeAnchors}=buildFamilyHome({settings:{mobile:true,dynamicLights:0}});
  assert.ok(root.getObjectByName('family-frontage-batched')?.isMesh);
  assert.ok(batching.after<=185,`mobile static scene grew to ${batching.after}`);
  assert.equal(doorExit.to,'scene-neighborhood');
  assert.equal(grounds.find(g=>g.tag==='porch').top,.12);
  assert.ok(homeAnchors.some(a=>a.id==='breakfast'));
});
