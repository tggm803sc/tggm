/** Review-only planar clearance of the ACTUAL rendered harbor instanced parts.
 * This conservative AABB contract is not a runtime physics system or unlock.
 */
import * as THREE from 'three';
import {HARBOR} from './charleston-layout.js';
const traversable=new Set(['land','tidal-harbor','arrival-street','parking-zone','pedestrian-promenade','timber-pier','lane-marking','parking-stripe','pier-plank','harbor-ripple']);
const shellIds=new Set(HARBOR.blocked.slice(0,3).map(b=>b.id));
const solid=new Set(['seawall-cap','shore-rail-post','shore-rail','pier-railing-post','pier-handrail','entrance-frame','entrance','entrance-handle','awning','pavilion-post','event-roof','event-sign-panel','lamp-pole','lamp-head','bench-seat','bench-back','bench-leg','tree-trunk','tree-branch','tree-planting-bed','street-tree-canopy']);
function classification(name){
 if(traversable.has(name))return 'surface';
 if(solid.has(name)||shellIds.has(name)||/^(front|rear|side)-window-(frame|glass|mullion|transom)$/.test(name)||[...shellIds].some(id=>name===id+'-roof'||name===id+'-cornice'))return 'solid';
 return 'unknown';
}
export function measureHarborColliders(root,{height=1.85}={}){
 if(!root?.isGroup||root.userData.reviewOnly!==true||root.userData.unlock!==false||!Number.isFinite(height)||height<=0)return {passed:false,reason:'invalid-review-root',obstacles:[]};
 root.updateMatrixWorld(true);
 if(!root.matrixWorld.equals(new THREE.Matrix4()))return {passed:false,reason:'nonlocal-review-root',obstacles:[]};
 const obstacles=[],unknown=[],seen=new Map(),m=new THREE.Matrix4(),world=new THREE.Matrix4();
 for(const batch of root.children){
  if(!batch.isInstancedMesh||batch.userData.semanticNames?.length!==batch.count){unknown.push(batch.name);continue}
  batch.geometry.computeBoundingBox();
  for(let i=0;i<batch.count;i++){
   const name=batch.userData.semanticNames[i],type=classification(name);seen.set(name,(seen.get(name)||0)+1);
   if(type==='unknown'){unknown.push(name);continue}
   if(type==='surface')continue;
   batch.getMatrixAt(i,m);world.multiplyMatrices(batch.matrixWorld,m);
   const box=batch.geometry.boundingBox.clone().applyMatrix4(world);
   if(![...box.min,...box.max].every(Number.isFinite)){unknown.push(name);continue}
   if(box.max.y<=.02||box.min.y>=height)continue; // overhead / below-ground
   obstacles.push({name,instance:i,minX:box.min.x,maxX:box.max.x,minZ:box.min.z,maxZ:box.max.z,minY:box.min.y,maxY:box.max.y});
  }
 }
 const required=['land','tidal-harbor','arrival-street','parking-zone','pedestrian-promenade','timber-pier',...shellIds,'shore-rail','pier-handrail','bench-seat','tree-trunk','pavilion-post'];
 const missing=required.filter(name=>!seen.has(name));
 return {passed:unknown.length===0&&missing.length===0,reason:unknown.length?'unclassified-rendered-part':missing.length?'missing-required-rendered-part':null,obstacles,unknown,missing};
}
function segmentHitsBox(a,b,box,radius){
 let lo=0,hi=1;
 for(const [key,min,max] of [['x',box.minX-radius,box.maxX+radius],['z',box.minZ-radius,box.maxZ+radius]]){
  const d=b[key]-a[key];
  if(Math.abs(d)<1e-12){if(a[key]<min||a[key]>max)return false;continue}
  const u=(min-a[key])/d,v=(max-a[key])/d;
  lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
  if(lo>hi)return false;
 }
 return lo<=hi;
}
// Analytic segment tests avoid stepping across thin rail bars. Expanded
// rectangles intentionally err on the safe side around corners.
export function reviewHarborRoute(root,route=HARBOR.footRoute,{radius=.45,height=1.85}={}){
 const fail=(reason,detail={})=>({passed:false,reason,...detail});
 if(!Array.isArray(route)||route.length<2||route.length>100||!Number.isFinite(radius)||radius<=0||radius>2||!route.every(p=>[p?.x,p?.z].every(Number.isFinite)))return fail('invalid-route');
 const measured=measureHarborColliders(root,{height});if(!measured.passed)return fail(measured.reason,{unknown:measured.unknown,missing:measured.missing});
 let distance=0;
 const bounds=HARBOR.bounds,p=HARBOR.pier;
 const inside=p=>p.x>=bounds.minX+radius&&p.x<=bounds.maxX-radius&&p.z>=bounds.minZ+radius&&p.z<=bounds.maxZ-radius;
 for(let i=1;i<route.length;i++){
  const a=route[i-1],b=route[i];distance+=Math.hypot(b.x-a.x,b.z-a.z);
  if(!inside(a)||!inside(b))return fail('outside-clearance',{segment:i});
  // From one body radius before the shoreline onward, the entire swept
  // body must fit inside the pier width and stop before its far edge.
  const cutoff=HARBOR.shoreZ-radius;
  if(Math.max(a.z,b.z)>=cutoff){
   const crossing=a.z===b.z?0:(cutoff-a.z)/(b.z-a.z);
   const points=[a,b].filter(v=>v.z>=cutoff);
   if(crossing>0&&crossing<1)points.push({x:a.x+(b.x-a.x)*crossing,z:cutoff});
   if(points.some(v=>Math.abs(v.x-p.x)>p.width/2-radius||v.z>p.z+p.depth/2-radius))return fail('water-clearance',{segment:i});
  }
  const hit=measured.obstacles.find(box=>segmentHitsBox(a,b,box,radius));if(hit)return fail('rendered-obstacle',{segment:i,obstacle:hit.name});
 }
 return {passed:true,scope:'review-only conservative swept planar bounds; no player physics',segments:route.length-1,distance:Number(distance.toFixed(3)),radius,height,obstacleCount:measured.obstacles.length,locked:root.userData.unlock===false};
}
export function reviewHarborRoundTrip(root,opts={}){
 const outbound=reviewHarborRoute(root,HARBOR.footRoute,opts),back=reviewHarborRoute(root,[...HARBOR.footRoute].reverse(),opts);
 return {passed:outbound.passed&&back.passed,outbound,back,locked:root?.userData?.unlock===false};
}
