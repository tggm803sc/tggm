/** Final Chester public gameplay footway gaps. Reuse the two Hudson zebras
 * and the original Main/Saluda crossing; add no road, curb, grade, collision,
 * parking, venue or mission changes. This is authored game alignment, not
 * a surveyed real-world sidewalk. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planChesterDowntown } from '../geo/chester-downtown.js';
import { planChesterDowntownFinish } from './chester-downtown-finish.js';
import { planChesterHudsonSaluda } from './chester-hudson-saluda.js';
import { churchEastContour } from './chester-church-east-walk.js';

export const CHESTER_COURTHOUSE_WALK_WIDTH=1.5;
const R=CHESTER_COURTHOUSE_WALK_WIDTH/2, Y=.012, EPS=1e-7;
const point=(x,z)=>({x,z}),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const offset=(p,d,k)=>point(p.x+d.x*k,p.z+d.z*k);
const close=(p,x,z)=>dist(p,point(x,z))<.015;
export function planChesterCourthouseWalk({
 roads=planChesterDowntown(),hudson=planChesterHudsonSaluda(roads),
 sites=planChesterDowntownFinish({roads}), 
}={}){
 const main=sites.find(s=>s.key==='main-saluda')?.crossings.find(c=>c.road.label==='Main Street');
 if(!main||main.road.width!==8||!close(main.center,-162.715164,-192.911594)||
  !close(main.landings[0],-159.449730,-189.559081)||
  !close(main.landings[1],-165.980598,-196.264106))throw Error('Original Main/Saluda crossing changed');
 const edgeEast=offset(main.center,main.n,-main.road.width/2);
 const edgeWest=offset(main.center,main.n,main.road.width/2);
 // Existing curb landings remain. Extend only the gap to the 1.50m
 // outside walkway, with original brick/ramps above the flush ribbon.
 const east=offset(main.landings[0],main.n,-.55);
 const west=offset(main.landings[1],main.n,.55);
 const end=point(-199.5,-175.9),turn=point(-189.25,-176.5);
 const clip=point(-132.75,-212.13),road=hudson.apron.road;
 const clipAlong=(clip.x-road.from.x)*hudson.apron.d.x+(clip.z-road.from.z)*hudson.apron.d.z;
 const clipSide=5.5;
 const clipApproach=offset(offset(road.from,hudson.apron.d,clipAlong),hudson.apron.n,clipSide);
 if(!close(hudson.apron.post,-135.460429,-210.758048)||
   !close(hudson.hudson.outer,-143.467014,-180.531756)||dist(clip,clipApproach)>=1.35)throw Error('Original Hudson/Saluda approach changed');
 const clipPath=[hudson.apron.post,clipApproach];
 const eastPath=[hudson.hudson.outer,east,edgeEast];
 const westPath=[edgeWest,west,turn,end];
 // Walk back along the existing Saluda public-side strip and both existing
 // Hudson zebras, then use the old Main crossing. No new markings.
 const reverseHudson=hudson.route.slice(1).reverse();
 const route=[clipApproach,...reverseHudson,east,main.landings[0],main.center,main.landings[1],west,turn,end];
 return {hudson,main,clip,clipAlong,clipSide,clipApproach,edgeEast,edgeWest,east,west,turn,end,paths:[clipPath,eastPath,westPath],route};
}
const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const area=p=>p.reduce((sum,v,i)=>{const q=p[(i+1)%p.length];return sum+v.x*q.z-v.z*q.x;},0)/2;
const bounds=p=>({minX:Math.min(...p.map(v=>v.x)),maxX:Math.max(...p.map(v=>v.x)),minZ:Math.min(...p.map(v=>v.z)),maxZ:Math.max(...p.map(v=>v.z))});
const overlap=(a,b)=>a.minX<b.maxX-EPS&&a.maxX>b.minX+EPS&&a.minZ<b.maxZ-EPS&&a.maxZ>b.minZ+EPS;
function halfPlane(poly,a,b,keepInside){
 const out=[];
 const side=p=>cross(a,b,p);
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],u=side(p),v=side(q);
  const pin=keepInside?u>=0:u<=0,qin=keepInside?v>=0:v<=0;
  if(pin)out.push(p);
  if(pin!==qin){const t=u/(u-v);out.push(point(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t));}
 }
 return out;
}
/** Remove covered area only. Existing concrete triangles remain byte-for-byte.
 * Partition each source triangle by each convex obstacle's half planes. */
function subtract(poly,triangle){
 if(!overlap(bounds(poly),bounds(triangle)))return [poly];
 const cut=area(triangle)>0?triangle:[...triangle].reverse(),pieces=[];
 // Bounding boxes alone can intersect at a distant rotated corner. Avoid
 // fragmenting the new polygon unless the actual top surfaces overlap.
 let intersection=poly;
 for(let i=0;i<3&&intersection.length>=3;i++)intersection=halfPlane(intersection,cut[i],cut[(i+1)%3],true);
 if(intersection.length<3||Math.abs(area(intersection))<=EPS)return [poly];
 let remaining=poly;
 for(let i=0;i<3&&remaining.length>=3;i++){
  const a=cut[i],b=cut[(i+1)%3],outside=halfPlane(remaining,a,b,false);
  if(outside.length>=3&&Math.abs(area(outside))>EPS)pieces.push(outside);
  remaining=halfPlane(remaining,a,b,true);
 }
 return pieces;
}
function pathTriangles(path){
 const contour=churchEastContour(path);
 return THREE.ShapeUtils.triangulateShape(contour.map(p=>new THREE.Vector2(p.x,p.z)),[]).map(ids=>ids.map(i=>contour[i]));
}
function existingTopTriangles(geometry,{sameLevel=false}={}){
 if(!geometry)return [];
 const p=geometry.getAttribute('position'),idx=geometry.getIndex(),n=idx?idx.count:p.count,triangles=[];
 for(let i=0;i<n;i+=3){
  const ids=[i,i+1,i+2].map(k=>idx?idx.getX(k):k),ys=ids.map(k=>p.getY(k));
  if(Math.max(...ys)-Math.min(...ys)>EPS)continue;
  if(sameLevel?Math.abs(ys[0]-Y)>EPS:ys[0]<=Y+EPS)continue;
  const tri=ids.map(k=>point(p.getX(k),p.getZ(k)));
  if(Math.abs(area(tri))>EPS)triangles.push(tri);
 }
 return triangles;
}
export function buildChesterCourthouseWalkGeometry(plan=planChesterCourthouseWalk(),covers=[]){
 const old=covers.flatMap(({geometry,sameLevel})=>existingTopTriangles(geometry,{sameLevel}));
 const positions=[],uv=[];
 let triangles=plan.paths.flatMap(pathTriangles);
 for(const cut of old)triangles=triangles.flatMap(poly=>subtract(poly,cut));
 for(const poly of triangles)for(let i=1;i<poly.length-1;i++){
  const a=poly[0],b=poly[i],c=poly[i+1];if(Math.abs(cross(a,b,c))<=EPS)continue;
  for(const p of cross(a,b,c)<0?[a,b,c]:[a,c,b]){positions.push(p.x,Y,p.z);uv.push(p.x/2.4,p.z/2.4);}
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();
 return g;
}
/** Only prolong the existing same-material concrete batch. Preserve all
 * existing painted crossing and brick/curb geometry, draw meshes, and grounds. */
export function mountChesterCourthouseWalk({churchEastRoot,downtownRoot,plan}){
 const target=churchEastRoot.getObjectByName('chester-church-east-pavement');
 if(!target)throw Error('Original Chester footway batch missing');
 const covers=[{geometry:target.geometry,sameLevel:true}];
 for(const id of ['chester-downtown-crosswalk-landings','chester-downtown-brick-sidewalks']){
  const mesh=downtownRoot.getObjectByName(id);if(!mesh)throw Error('Original crossing paving missing: '+id);
  covers.push({geometry:mesh.geometry});
 }
 const extra=buildChesterCourthouseWalkGeometry(plan,covers);
 if(extra.getAttribute('position').count===0)throw Error('No uncovered pedestrian gaps');
 const original=target.geometry.index?target.geometry.toNonIndexed():target.geometry.clone(),merged=mergeGeometries([original,extra]);
 if(!merged)throw Error('Chester courthouse same-material batch incompatible');
 target.geometry.dispose();target.geometry=merged;merged.computeBoundingBox();merged.computeBoundingSphere();original.dispose();extra.dispose();
}
