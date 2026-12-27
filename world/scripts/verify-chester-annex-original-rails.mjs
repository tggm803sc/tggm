import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {buildChesterArchitectureDowntown as candidate} from '../src/world/game/chester-architecture-downtown.js';
import {buildChesterArchitectureDowntown as before} from '../src/world/game/chester-architecture-downtown-baseline.qa.js';
function instanceRecord(node){
 const matrix=new THREE.Matrix4(),color=new THREE.Color(), result=[];
 for(let i=0;i<node.count;i++){
  node.getMatrixAt(i,matrix);node.getColorAt(i,color);
  result.push(JSON.stringify({matrix:matrix.toArray(),color:color.toArray()}));
 }
 return result;
}
function plain(node){
 return {name:node.name,count:node.count,geometry:node.geometry?.type,triangles:(node.geometry?.index?.count??node.geometry?.attributes?.position?.count??0)/3,
 material:{type:node.material?.type,map:node.material?.map?.name??null,color:node.material?.color?.getHexString?.(),roughness:node.material?.roughness,metalness:node.material?.metalness}};
}
for(const mobile of [false,true])test('only five selected Annex metal components added, identical authored plan and colliders: '+mobile,()=>{
 const a=before({mobile}),b=candidate({mobile});
 assert.ok(b.plan.studio);
 assert.deepEqual(a.plan,b.plan);assert.deepEqual(a.colliders,b.colliders);assert.deepEqual(a.studioDoor,b.studioDoor);
 const am=a.root.children.filter(n=>n.isInstancedMesh),bm=b.root.children.filter(n=>n.isInstancedMesh);
 assert.equal(am.length,bm.length);
 assert.deepEqual(a.root.children.map(x=>x.name),b.root.children.map(x=>x.name));
 for(let i=0;i<am.length;i++){
  const u=am[i],v=bm[i],p=plain(u),q=plain(v);
  if(!u.name.endsWith('-metal')){assert.deepEqual(p,q);assert.deepEqual(instanceRecord(u),instanceRecord(v));continue;}
  assert.equal(q.count,p.count+5);assert.equal(p.triangles,12);assert.equal(q.triangles,12);assert.deepEqual({...p,count:q.count},q);
  const originals=instanceRecord(u),all=instanceRecord(v);for(const record of originals){const index=all.indexOf(record);assert.ok(index>=0,'original metal instance missing');all.splice(index,1);}
  const row=b.plan.studio, f=row.depth/2,s=row.width/7.25,trim=row.kind==='brick'?'#cab99e':'#a28a72';
  const expected=[];
  const basis=new THREE.Object3D(),obj=new THREE.Object3D(),matrix=new THREE.Matrix4();
  basis.position.set(row.x,0,row.z);basis.rotation.y=row.yaw;basis.updateMatrix();
  for(const [w,h,d,x,y,z,color] of [
   ...[-2.34*s,0,2.34*s].map(x=>[1.22,.058,.076,x,4.47,f+.185,trim]),
   ...[-2.07*s,2.07*s].map(x=>[2.05,.052,.058,x,1.95,f+.201,'#694b3b'])]){
   obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.updateMatrix();matrix.multiplyMatrices(basis.matrix,obj.matrix);
   expected.push(JSON.stringify({matrix:Array.from(new Float32Array(matrix.elements)),color:Array.from(new Float32Array(new THREE.Color(color).toArray()))}));
  }
  assert.deepEqual(all.sort(),expected.sort());
 }
});
