import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {studioMaterial} from './studio-material-kit.js';
import {buildStudioRearLoveseatParts} from './studio-808-seating.js';
/** This uses the exact existing authored rear couch dimensions and original
 * local PBR maps. Mobile geometry and 128px maps are the portable baseline.
 * Four finish batches, no lights, external assets or scene-owned contact plane. */
export function createPortableStudioRearLoveseat(){
 const root=new THREE.Group();root.name='studio-808-catalog-rear-loveseat';
 const leather=studioMaterial('leather',{mobile:true,repeat:[1,1]});leather.color.set('#adada8');
 const cushion=studioMaterial('leather',{mobile:true,repeat:[2,2]});
 const piping=new THREE.MeshStandardMaterial({color:'#8f6841',roughness:.65});
 const feet=new THREE.MeshStandardMaterial({color:'#493125',roughness:.62});
 const buckets=new Map();
 buildStudioRearLoveseatParts((name,pos,size,material,bevel)=>{
   const [w,d,h]=size;
   const g=new RoundedBoxGeometry(w,h,d,1,Math.min(bevel,w/2,h/2,d/2));
   g.translate(pos[0],pos[2],-pos[1]);
   if(!buckets.has(material))buckets.set(material,[]);
   buckets.get(material).push(g);
 },{leather,cushion,piping,feet});
 for(const [material,parts] of buckets){
  const geometry=mergeGeometries(parts);parts.forEach(part=>part.dispose());
  const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;
  mesh.name='studio-808-catalog-finish-'+root.children.length;root.add(mesh);
 }
 return root;
}
