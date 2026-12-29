import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyFrontage, FRONTAGE_SEGMENTS } from '../src/world/game/family-frontage.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { FAMILY_SISTER_ROOM } from '../src/world/life/chester-property-layout.js';

test('frontage and sister annex remain one bounded colored draw, neither entering the interior', () => {
  const m=buildFamilyFrontage();
  const p=m.geometry.getAttribute('position');
  const c=m.geometry.getAttribute('color');
  const tris=m.geometry.getIndex().count/3;
  m.geometry.computeBoundingBox();
  assert.equal(c.count,p.count);
  assert.ok(m.material.vertexColors && m.geometry.groups.length===0);
  assert.ok(tris>800 && tris<3900,'existing low-complexity exterior geometry budget');
  // The original test predated rear-annex siding being folded into this
  // same draw. Check both actual authored exterior regions, not a whole
  // mesh bound that necessarily extends to the new rear bedroom.
  const annex=FAMILY_SISTER_ROOM;
  let front=0,rear=0;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    if(z>7.10){
      front++;
      assert.ok(z<9.90,'frontage stays within porch depth');
      if(z<7.42&&y>.18&&y<2.08)assert.ok(Math.abs(x)>=.84,'front door remains visually clear');
    }else{
      rear++;
      assert.ok(x>=annex.minX-.24&&x<=annex.maxX+.24&&z>=annex.minZ-.30&&z<=annex.maxZ+.001,
        'rear relief must be inside the authored annex exterior envelope, not across the house');
      assert.ok(!(x>annex.minX+.001&&x<annex.maxX-.001&&z>annex.minZ+.001&&z<annex.maxZ-.001),
        'no siding vertex inside sister bedroom walkable interior');
    }
  }
  assert.ok(front>0&&rear>0,'both authored exterior components are actually present');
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
