import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFamilyHome, HOME_ROOMS } from '../src/world/game/family-home.js';
import { residentialAppearance, residentialCanopy, residentialContactData, RESIDENTIAL_FINISH_SIZE } from '../src/world/reality/residential-finishes.js';

test('authored room surfaces have deterministic detail and opaque texels', () => {
  const size = RESIDENTIAL_FINISH_SIZE;
  for (const [kind,variant] of [['textile','merlot'],['picture','bedroom'],['display','arrangement']]) {
    const rgba=residentialAppearance(kind,variant);
    assert.equal(rgba.length,size*size*4);
    assert.deepEqual(rgba,residentialAppearance(kind,variant));
    assert.ok(rgba.every((v,index)=>index%4!==3||v===255));
    assert.ok(new Set(rgba.filter((_,index)=>index%4===0)).size>12);
  }
  assert.notDeepEqual(residentialAppearance('textile','merlot'),residentialAppearance('textile','slate'));
  assert.notDeepEqual(residentialAppearance('display','arrangement'),residentialAppearance('display','mix'));
});

test('contact shading uses wall geometry, not an artificial line across the doorway', () => {
  const room = {minX:0,maxX:4,minZ:0,maxZ:3};
  const n=60;
  const a=residentialContactData(room,[{minX:0,maxX:1.2,minZ:0,maxZ:0.14,tag:'wall'},{minX:2.8,maxX:4,minZ:0,maxZ:0.14,tag:'wall'}],n);
  const at=(x,z)=>a[4*(Math.floor((3-z)/3*n)*n+Math.floor(x/4*n))];
  assert.ok(at(0.7,0.1)<160);
  assert.equal(at(2,0.1),255);
  assert.equal(at(0.7,2.8),255);
});

test('canopy shading and clusters share one mesh per shrub or tree', () => {
  for (const tree of [false,true]) {
    const mesh=residentialCanopy({tree,seed:4});
    assert.ok(mesh.isMesh);
    assert.equal(mesh.children.length,0);
    assert.equal(mesh.material.vertexColors,true);
    assert.equal(mesh.geometry.attributes.color.count,mesh.geometry.attributes.position.count);
    assert.ok(mesh.geometry.attributes.position.count <= 16*240);
  }
});

test('mobile home keeps room-specific contact maps and the visible new finishes', () => {
  const { root, batching }=buildFamilyHome({settings:{mobile:true,detail:'low',dynamicLights:0}});
  assert.ok(root.getObjectByName('yard-deciduous-canopy')?.isMesh);
  assert.ok(root.getObjectByName('porch-shrub-bed')?.isMesh);
  const atlases=[];
  root.traverse(m=>{ if(m.material?.name?.startsWith('residential-atlas-')) atlases.push(m.material.name); });
  assert.deepEqual(atlases.sort(),['residential-atlas-picture','residential-atlas-textile']);
  // The live desk replaces the static display atlas with two panel surfaces.
  const panels=root.getObjectByName('family-desk-monitor-panels');
  assert.ok(panels?.isMesh && panels.visible && panels.userData.dynamic);
  assert.equal(panels.geometry.groups.length,2);
  assert.deepEqual(panels.userData.screenNames,['family-desk-monitor-left','family-desk-monitor-right']);
  // The optional #408 ensuite is a separate raised slab, not a standard room floor.
  for (const room of HOME_ROOMS.filter(room => room.id !== 'parents-ensuite')) {
    const floor=root.getObjectByName('floor-'+room.id);
    assert.equal(floor.material.aoMap.channel,1);
    assert.equal(floor.geometry.attributes.uv1.count,floor.geometry.attributes.position.count);
    assert.equal(floor.material.aoMap.image.width,48);
  }
  assert.ok(batching.after <= 185);
});
