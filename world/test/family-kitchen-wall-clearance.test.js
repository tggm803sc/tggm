import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { buildFamilyHome } from '../src/world/game/family-home.js';
import { buildFamilyPropertyApproach } from '../src/world/game/family-property-approach.js';

test('garage clapboard never returns through the kitchen interior face at x=9.0',()=>{
 const {root}=buildFamilyPropertyApproach();
 root.updateMatrixWorld(true);
 const exterior=root.getObjectByName('family-garage-exterior-cladding');
 assert.ok(exterior?.isMesh);
 const pos=exterior.geometry.attributes.position,p=new Vector3();let wallVertices=0;
 for(let i=0;i<pos.count;i++){
  p.fromBufferAttribute(pos,i).applyMatrix4(exterior.matrixWorld);
  if(p.y<2.75){wallVertices++;assert.ok(p.x>=9.14999,`clapboard at ${p.x},${p.y},${p.z}`);}
 }
 assert.ok(wallVertices>12);
});

test('kitchen curtains clear the sink, left cabinet and backsplash without new static draws',()=>{
 const {root,batching,colliders}=buildFamilyHome({settings:{dynamicLights:0,mobile:true,detail:'low'},includeThresholdView:false});
 root.updateMatrixWorld(true);
 const p=new Vector3();let found=0,right=0;
 root.traverse(mesh=>{
  if(!mesh.isMesh||mesh.material?.color?.getHexString()!=='c3ad8e')return;
  const pos=mesh.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
   p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
   if(p.x<3.9||p.x>6.2||p.z<6.6||p.z>6.9)continue;
   found++;if(p.x>5)right++;
   assert.ok(p.x<5.85,`cloth overlaps backsplash at ${p.x}`);
   assert.ok(p.y>1.035,`cloth below kitchen window sill at ${p.y}`);
  }
 });
 assert.ok(found>500&&right>200);
 assert.equal(batching.after,185);
 assert.deepEqual(colliders.find(c=>c.tag==='counter'),{minX:5.9,maxX:8.9,minZ:6.175,maxZ:6.825,tag:'counter'});
});
