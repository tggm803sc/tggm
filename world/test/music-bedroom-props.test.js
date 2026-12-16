import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { buildMusicBedroomProps } from '../src/world/game/music-bedroom-props.js';
import { buildFamilyHome } from '../src/world/game/family-home.js';

const close = (actual,target) => assert.ok(Math.abs(actual-target)<1e-6, `${actual} != ${target}`);
const groupBounds = (mesh, group, start = group.start, count = group.count) => {
  const index=mesh.geometry.getIndex(), position=mesh.geometry.getAttribute('position');
  const result=new Box3();
  for(let i=start;i<start+count;i++) {
    result.expandByPoint(new Vector3().fromBufferAttribute(position,index.getX(i)).add(mesh.position));
  }
  return result;
};

test('both decor objects keep original materials, world positions and all four complete pad cubes', () => {
  const props=buildMusicBedroomProps();
  assert.equal(props.children.length,2);
  assert.ok(props.children.every(m=>m.isMesh && !m.castShadow && !m.receiveShadow && !m.isLight));
  const beat=props.getObjectByName('bedroom-beat-pad-body');
  const notebook=props.getObjectByName('bedroom-track-notebook');
  const [body,pads]=beat.geometry.groups;
  assert.deepEqual(beat.geometry.groups.map(g=>[g.materialIndex,g.count]),[[0,36],[1,144]]);
  assert.deepEqual(notebook.geometry.groups.map(g=>[g.materialIndex,g.count]),[[0,36],[1,6]]);
  assert.equal(beat.material[0].metalness,0.26);
  assert.equal(beat.material[1].emissive.getHexString(),'ff9e39');
  assert.equal(beat.material[1].emissiveIntensity,0.36);
  assert.equal(notebook.material[1].roughness,0.92);
  assert.ok(groupBounds(beat,body).getSize(new Vector3()).x>.29);
  const centers=[[-3.365,-6.015],[-3.365,-5.925],[-3.235,-6.015],[-3.235,-5.925]];
  for(let i=0;i<4;i++){
    const box=groupBounds(beat,pads,pads.start+i*36,36);
    const center=box.getCenter(new Vector3()),size=box.getSize(new Vector3());
    close(center.x,centers[i][0]); close(center.z,centers[i][1]); close(center.y,.861);
    close(size.x,.09); close(size.y,.014); close(size.z,.055);
  }
  const page=groupBounds(notebook,notebook.geometry.groups[1]);
  const center=page.getCenter(new Vector3()),size=page.getSize(new Vector3());
  close(center.x,-4.57); close(center.z,-5.73); close(center.y,.8275);
  close(size.x,.226); close(size.z,.155);
  const bounds=new Box3().setFromObject(props);
  assert.ok(bounds.min.x>=-4.8 && bounds.max.x<=-3);
  assert.ok(bounds.min.z>=-6.25 && bounds.max.z<=-5.55);
  assert.ok(bounds.min.y>=.8099 && bounds.max.y<=.90);
});

test('the complete house remains strictly under 185 Mobile Low room meshes', () => {
  const home=buildFamilyHome({settings:{id:'mobile-low',mobile:true,dynamicLights:0}});
  assert.ok(home.batching.after<185,`Mobile Low room has ${home.batching.after} meshes; fewer than 185 required`);
  assert.equal(home.root.getObjectByName('digital-mindset-bedroom-desk-props').children.length,2);
});
