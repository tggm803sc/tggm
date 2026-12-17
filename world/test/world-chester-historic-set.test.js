import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildChesterHistoricSet } from '../src/world/game/chester-historic-set.js';

const inside=(x,z,b)=>x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ;

test('Chester historic set has independent façade anchors and a modest draw budget', () => {
  assert.equal(buildChesterHistoricSet().group.children.length,0);
  const result=buildChesterHistoricSet({courthouse:{x:-22,z:9},row:{x:4,z:12,y:.2}});
  const court=result.group.getObjectByName('chester-county-courthouse');
  const row=result.group.getObjectByName('chester-historic-storefronts');
  assert.ok(court && row);
  assert.ok(new THREE.Box3().setFromObject(court).max.y>12);
  assert.ok(new THREE.Box3().setFromObject(row).max.y>9);
  assert.equal(result.colliders.length,8);
  const names=result.colliders.map(x=>x.tag);
  for(const id of ['main-street-hardware','hill-barber','piedmont-diner','rail-side-records']) assert.ok(names.includes(id));
  let meshes=0, triangles=0;
  result.group.traverse(child=>{
    if(!child.isMesh)return;
    meshes++;
    triangles+=child.geometry.attributes.position.count/3;
    assert.ok(child.geometry.attributes.color.count>=12);
  });
  assert.ok(meshes<=12,meshes);
  assert.ok(triangles<13500,triangles);
});

test('quarter-turn placement transforms collision boxes and keeps through-walk/pull-in lane clear', () => {
  const pristine=buildChesterHistoricSet({row:{x:0,z:0}});
  const spun=buildChesterHistoricSet({row:{x:12,z:5,heading:Math.PI/2}});
  const a=pristine.colliders.find(c=>c.tag==='hill-barber');
  const b=spun.colliders.find(c=>c.tag==='hill-barber');
  assert.ok(Math.abs(b.minX-(12+a.minZ))<1e-7);
  assert.ok(Math.abs(b.maxZ-(5-a.minX))<1e-7);
  assert.ok(spun.landmarks[0].approach.x>14 && spun.landmarks[0].approach.z===5);
  for(let x=-14;x<=14;x+=.25) {
    assert.ok(!pristine.colliders.some(c=>inside(x,1.3,c)), 'clear sidewalk '+x);
    assert.ok(!pristine.colliders.some(c=>inside(x,5.6,c)), 'clear parking '+x);
  }
  assert.equal(buildChesterHistoricSet({row:{x:Infinity,z:0}}).landmarks.length,0);
});
