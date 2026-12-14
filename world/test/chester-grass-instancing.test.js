import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createGrassClump } from '../src/world/game/vegetation.js';
import { batchChesterGrassBlades } from '../src/world/game/chester-grass-instancing.js';

function fixture(){
  const root=new THREE.Group();
  root.position.set(3,0,-7); // verify parent transforms are preserved
  for(let i=0;i<18;i++){
    root.add(createGrassClump({x:i*1.6-14,z:Math.sin(i)*3,radius:i%2?.7:.8}));
  }
  root.updateMatrixWorld(true);
  return root;
}
function blades(root){
  const list=[];
  root.traverse(n=>{if(n.isMesh&&!n.isInstancedMesh)list.push(n);});
  return list;
}
function worldVertex(mesh,index){
  const attr=mesh.geometry.getAttribute('position');
  return new THREE.Vector3().fromBufferAttribute(attr,index).applyMatrix4(mesh.matrixWorld);
}

test('Chester replaces exactly 18 x 12 unchanged grass blades with one instance draw',()=>{
  const root=fixture();
  const originals=blades(root);
  assert.equal(originals.length,216);
  const sharedMaterial=originals[0].material;
  assert.ok(originals.every(b=>b.material===sharedMaterial));
  const samples=originals.map(b=>[0,4,11,19].map(j=>worldVertex(b,j)));
  const oldVertices=originals.reduce((n,b)=>n+b.geometry.index.count/3,0);
  assert.equal(oldVertices,3456);
  const beforeGroups=root.children.filter(g=>g.name==='grass-clump');
  const result=batchChesterGrassBlades(root);
  if(!result.applied){
    const blade=originals[0];
    console.error('CHESTER_GRASS_DIAGNOSTIC',JSON.stringify({
      result,geometryType:blade.geometry?.type,isCylinderGeometry:blade.geometry?.isCylinderGeometry,
      parameters:blade.geometry?.parameters,materialType:blade.material?.type,
      transparent:blade.material?.transparent,castShadow:blade.castShadow,
      receiveShadow:blade.receiveShadow,renderOrder:blade.renderOrder,
      visible:blade.visible,childCount:blade.children.length,groupChildren:root.children[0]?.children?.length,
    }));
  }
  assert.deepEqual(result,{applied:true,clumps:18,blades:216,drawCallsAvoided:215,instancedDraws:1});
  const batch=root.getObjectByName('chester-instanced-grass-blades');
  assert.ok(batch?.isInstancedMesh);
  assert.equal(batch.count,216);
  assert.equal(batch.material,sharedMaterial);
  assert.equal(batch.castShadow,true);
  assert.equal(batch.receiveShadow,true);
  assert.equal(batch.geometry.index.count/3*batch.count,oldVertices,'triangle count unchanged');
  assert.equal(batch.userData.chesterGrassBatch.sourceTriangles,3456);
  assert.ok(beforeGroups.every(g=>g.children.length===0),'original groups retained without meshes');
  assert.equal(blades(root).length,0);

  root.updateMatrixWorld(true);
  const instance=new THREE.Matrix4();
  const positions=batch.geometry.getAttribute('position');
  originals.forEach((_,i)=>{
    batch.getMatrixAt(i,instance);
    for(let j=0;j<4;j++){
      const v=new THREE.Vector3().fromBufferAttribute(positions,[0,4,11,19][j]);
      v.applyMatrix4(instance).applyMatrix4(root.matrixWorld);
      const distance=v.distanceTo(samples[i][j]);
      assert.ok(distance<1e-5,'instance '+i+' vertex '+j+' moved '+distance);
    }
  });
  assert.equal(batchChesterGrassBlades(root).applied,false,'do not double batch');
});

test('Chester refuses changed source shape without changing any mesh',()=>{
  const root=fixture();
  const list=blades(root);
  list[0].material=new THREE.MeshStandardMaterial({color:0xffffff});
  const result=batchChesterGrassBlades(root);
  assert.equal(result.applied,false);
  assert.equal(result.reason,'material-mismatch');
  assert.equal(blades(root).length,216,'unbatched source mesh stays visible');
  assert.equal(root.getObjectByName('chester-instanced-grass-blades'),undefined);
});

test('Chester grass batching never touches other scenery or dynamic actors',()=>{
  const root=fixture();
  const traffic=new THREE.Mesh(new THREE.BoxGeometry(2,1,4),new THREE.MeshStandardMaterial());
  traffic.userData.dynamic=true;
  root.add(traffic);
  root.updateMatrixWorld(true);
  const first=traffic.matrixWorld.clone();
  const result=batchChesterGrassBlades(root);
  assert.equal(result.applied,true);
  assert.equal(root.children.includes(traffic),true);
  root.updateMatrixWorld(true);
  assert.ok(traffic.matrixWorld.equals(first));
});
