/** Authored pedestrian link in the existing Chester gameplay seam, not
 * surveyed infrastructure. The road, lot geometry and crossings remain fixed.
 * Only the flat right-of-way east of the 8m connector gets a 1.50m footway. */
import * as THREE from 'three';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { HOUSES,chesterResidentialLot,SIDEWALKS } from '../life/neighborhood.js';

export const CHESTER_OUTER_WALK = Object.freeze({
 minX:-155.65,maxX:-154.15,centerX:-154.90,startZ:5.58,endZ:-54,
 roadEdgeX:-156,clearanceMaxX:-153,gadsdenNearZ:-41.5,gadsdenFarZ:-48.5,
 mainTop:.12,walkTop:.101,crossingTop:.074,
});
const W=CHESTER_OUTER_WALK;
const part=(a,b,top,tag)=>Object.freeze({minX:W.minX,maxX:W.maxX,minZ:Math.min(a,b),
 maxZ:Math.max(a,b),top,y:top,kind:'sidewalk',tag});
/** Walk physics uses discrete flat supports. Three 20cm steps match the
 * rendered approach exactly; the greatest height change is 9mm, not a curb. */
function transition(a,b,from,to,tag){
 return Array.from({length:3},(_,i)=>part(a+(b-a)*i/3,a+(b-a)*(i+1)/3,
  from+(to-from)*(i+.5)/3,tag+'-'+i));
}
export function planChesterOuterWalk(){
 const rows=[
  ...transition(W.startZ,W.startZ-.60,W.mainTop,W.walkTop,'outer-walk-main-join'),
  part(W.startZ-.60,W.gadsdenNearZ+.60,W.walkTop,'outer-walk-north-side'),
  ...transition(W.gadsdenNearZ+.60,W.gadsdenNearZ,W.walkTop,W.crossingTop,'outer-walk-crossing-near'),
  ...transition(W.gadsdenFarZ,W.gadsdenFarZ-.60,W.crossingTop,W.walkTop,'outer-walk-crossing-far'),
  part(W.gadsdenFarZ-.60,W.endZ,W.walkTop,'outer-walk-downtown-approach'),
 ];
 // Existing generated zebra is centered at x=-155; its original longitudinal
 // paint spans [-155.42,-154.58]. Extend only its two outside edges to match
 // the approach width. No road surface/stop bar/traffic logic changes.
 const extensions=[[-155.65,-155.42],[-154.58,-154.15]].flatMap(([minX,maxX])=>
  [-2,-1,0,1,2].map(i=>({minX,maxX,minZ:-45+i*1.16-.19,maxZ:-45+i*1.16+.19})));
 return {grounds:rows,extensions};
}
/** The two existing concrete private approaches already render at .0635m
 * (chester-residential-block.js). The actual outer walk exposed missing
 * foot-surfaces at Rowan/Marsh; register only the public walkway overlap,
 * without painting, resizing or changing any private driveway or garage. */
export function planChesterOuterDrivewayCrossings(){
 const walk=SIDEWALKS.find(s=>s.id==='main-north');
 return HOUSES.filter(row=>['rowan','marsh'].includes(row.id)).map(row=>{
  const {drive}=chesterResidentialLot(row),top=.031+.065/2;
  return {minX:drive.x-drive.width/2,maxX:drive.x+drive.width/2,
   minZ:walk.z-walk.width/2,maxZ:walk.z+walk.width/2,
   y:top,top,kind:'driveway',tag:'outer-walk-existing-driveway-'+row.id};
 });
}
export function buildChesterOuterWalk(){
 const {grounds,extensions}=planChesterOuterWalk(),root=new THREE.Group();
 root.name='chester-outer-local-set-footway';
 const mat=new THREE.MeshStandardMaterial({map:chesterFinish('concrete'),color:0xd0c5b2,roughness:.94});
 const paint=new THREE.MeshBasicMaterial({color:0xeee9d9,toneMapped:false});
 for(const s of grounds){
  const geom=new THREE.BoxGeometry(s.maxX-s.minX,.065,s.maxZ-s.minZ);
  projectChesterUV(geom,2.4);
  const mesh=new THREE.Mesh(geom,mat);
  mesh.name=s.tag;mesh.position.set((s.minX+s.maxX)/2,s.top-.0325,(s.minZ+s.maxZ)/2);
  mesh.receiveShadow=true;root.add(mesh);
 }
 for(const s of extensions){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(s.maxX-s.minX,s.maxZ-s.minZ),paint);
  mesh.name='chester-outer-existing-zebra-extension';
  mesh.rotation.x=-Math.PI/2;mesh.position.set((s.minX+s.maxX)/2,.088,(s.minZ+s.maxZ)/2);root.add(mesh);
 }
 return {root,grounds:[...grounds,...planChesterOuterDrivewayCrossings()]};
}
