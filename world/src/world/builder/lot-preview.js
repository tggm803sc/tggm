/** Original procedural construction preview. Uses compiled bounds directly
 * so there is no separate doorway collider to drift out of alignment. Caller
 * owns group disposal, origin transform and draft/commit lifecycle.
 */
import * as THREE from 'three';
import { FINISHES, compileLot } from './lot-construction.js';

export function createLotPreview(raw){
 const compiled=compileLot(raw);
 if(!compiled.ok)return compiled;
 const group=new THREE.Group();group.name='tgg-lot-draft';
 const materials=new Map();
 const getMaterial=(id,glass=false)=>{
  const key=glass?'glazing':id;
  if(!materials.has(key)){
   const f=FINISHES.find(f=>f.id===id);
   materials.set(key,new THREE.MeshStandardMaterial(glass?{color:0x9dc7d8,transparent:true,opacity:.34,roughness:.18,depthWrite:false}:{color:f.color,roughness:f.roughness}));
  }
  return materials.get(key);
 };
 // One instanced mesh per finish and glass class, keeping draw calls bounded
 // even when every tile of the maximum lot is used.
 const buckets=new Map();
 for(const b of [...compiled.floors,...compiled.solids]){
  const key=b.glass?'glazing':b.finish;
  if(!buckets.has(key))buckets.set(key,[]);
  buckets.get(key).push(b);
 }
 const matrix=new THREE.Matrix4(),pos=new THREE.Vector3(),scale=new THREE.Vector3(),rotation=new THREE.Quaternion();
 for(const [key,boxes] of buckets){
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),getMaterial(boxes[0].finish,key==='glazing'),boxes.length);
  mesh.name='lot-finish:'+key;
  for(let i=0;i<boxes.length;i++){
   const b=boxes[i];
   pos.set((b.minX+b.maxX)/2,(b.minY+b.maxY)/2,(b.minZ+b.maxZ)/2);
   scale.set(b.maxX-b.minX,b.maxY-b.minY,b.maxZ-b.minZ);
   mesh.setMatrixAt(i,matrix.compose(pos,rotation,scale));
  }
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
  group.add(mesh);
 }
 return {...compiled,group,dispose(){
  group.removeFromParent();
  group.traverse(node=>{if(node.isMesh)node.geometry.dispose();});
  for(const material of materials.values())material.dispose();
  group.clear();
 }};
}
