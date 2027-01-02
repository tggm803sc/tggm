/** Adapter for the existing Living City foot solver; read-only fixture only.
 * Does not register a scene, alter session, touch saves, or expose an unlock.
 */
import * as THREE from 'three';
import {buildSurfaceIndex, FOOT} from '../game/foot-physics.js';
import {HARBOR} from './charleston-layout.js';
import {measureHarborColliders} from './charleston-route-review.js';

const walkingSurfaces=new Set(['land','arrival-street','parking-zone','pedestrian-promenade','timber-pier','pier-plank']);
const requiredSurfaces=['land','arrival-street','parking-zone','pedestrian-promenade','timber-pier','pier-plank'];
const rect=(tag,minX,maxX,minZ,maxZ)=>({tag,minX,maxX,minZ,maxZ,minY:-100,maxY:100});

/** Exact visual dimensions drive grounds/colliders in the fixture. Water and
 * map bounds need explicit barriers because stepFoot has a fallback floor. */
export function prepareHarborFootWorld(root){
 const measured=measureHarborColliders(root,{height:FOOT.height+.4});
 if(!measured.passed)return {passed:false,reason:measured.reason};
 const surfaces=[],matrix=new THREE.Matrix4(),worldMatrix=new THREE.Matrix4();
 for(const batch of root.children){
  batch.geometry.computeBoundingBox();
  for(let i=0;i<batch.count;i++){
   const kind=batch.userData.semanticNames[i];if(!walkingSurfaces.has(kind))continue;
   batch.getMatrixAt(i,matrix);worldMatrix.multiplyMatrices(batch.matrixWorld,matrix);
   const b=batch.geometry.boundingBox.clone().applyMatrix4(worldMatrix);
   if(![...b.min,...b.max].every(Number.isFinite))return {passed:false,reason:'invalid-surface-bounds'};
   surfaces.push({kind,minX:b.min.x,maxX:b.max.x,minZ:b.min.z,maxZ:b.max.z,top:b.max.y,slope:0});
  }
 }
 if(requiredSurfaces.some(kind=>!surfaces.some(s=>s.kind===kind)))return {passed:false,reason:'missing-walking-surface'};
 const p=HARBOR.pier,b=HARBOR.bounds,shore=HARBOR.shoreZ,west=p.x-p.width/2,east=p.x+p.width/2,end=p.z+p.depth/2;
 const perimeter=[
  rect('harbor-water-west',b.minX-2,west,shore,b.maxZ+2),
  rect('harbor-water-east',east,b.maxX+2,shore,b.maxZ+2),
  rect('harbor-water-beyond-pier',west,east,end,b.maxZ+2),
  rect('harbor-boundary-west',b.minX-2,b.minX,b.minZ-2,b.maxZ+2),
  rect('harbor-boundary-east',b.maxX,b.maxX+2,b.minZ-2,b.maxZ+2),
  rect('harbor-boundary-north',b.minX-2,b.maxX+2,b.minZ-2,b.minZ),
 ];
 const boxes=measured.obstacles.map(({name,minX,maxX,minZ,maxZ,minY,maxY})=>({tag:'harbor-'+name,minX,maxX,minZ,maxZ,minY,maxY}));
 const colliders=[...boxes,...perimeter];
 return {passed:true,scope:'review-only existing foot solver data; no live registration',locked:root.userData.unlock===false,
  grounds:surfaces,colliders,world:{surfaces:buildSurfaceIndex(surfaces),colliders,floorY:0,radius:FOOT.radius,height:FOOT.height}};
}
