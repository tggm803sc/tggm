import * as THREE from 'three';
import { SC9_ENTRY_X, SC9_EXIT_X, SC9_WIDTH, sc9LanePoints } from '../life/chester-sc9-route.js';

// Gameplay-authored coordinates, not a surveyed traffic plan. Open both sides
// conservatively at each signed turnout; the verge remains open at true seams.
export const SC9_DRESSING_GAPS=Object.freeze([202,475,612,743,1018,1092].map(x=>
  Object.freeze([SC9_ENTRY_X+x-28,SC9_ENTRY_X+x+28])));
const point=(x,z)=>({x,z});
function atX(a,b,x){
 const t=(x-a.x)/(b.x-a.x);
 return point(x,a.z+t*(b.z-a.z));
}
function runs(min,max,gaps) {
 const result=[];
 let cursor=min;
 for(const [low,high] of gaps){
  if(high<=cursor)continue;
  if(low>cursor&&low<max)result.push([cursor,low]);
  if(low>=max)break;
  cursor=Math.min(max,high);
 }
 if(cursor<max)result.push([cursor,max]);
 return result;
}
function polylineRuns(points,intervals){
 return intervals.flatMap(([start,end])=>points.slice(1).flatMap((b,i)=>{
  const a=points[i],x0=Math.max(a.x,start),x1=Math.min(b.x,end);
  return x1>x0?[[atX(a,b,x0),atX(a,b,x1)]]:[];
 }));
}
const sample=(a,b,spacing)=> {
 const length=Math.hypot(b.x-a.x,b.z-a.z);
 return Array.from({length:Math.max(0,Math.ceil(length/spacing)-1)},(_,i)=>{
  const t=(i+1)*spacing/length;
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z)};
 });
};
const prop=(x,y,z,w,h,d,yaw=0)=>({x,y,z,w,h,d,yaw});
function span(a,b,y,w,h){
 return prop((a.x+b.x)/2,y,(a.z+b.z)/2,w,h,Math.hypot(b.x-a.x,b.z-a.z),Math.atan2(b.x-a.x,b.z-a.z));
}
function groupFor(name,rows,mobile,axis){
 const root=new THREE.Group();root.name=name;
 const geometry=new THREE.BoxGeometry(1,1,1);
 const objects={
  steel:new THREE.MeshStandardMaterial({color:'#acb2b7',roughness:.51,metalness:.62}),
  dark:new THREE.MeshStandardMaterial({color:'#717b83',roughness:.65,metalness:.46}),
  silver:new THREE.MeshStandardMaterial({color:'#a4a098',roughness:.87}),
  lens:new THREE.MeshStandardMaterial({color:'#ebe3cc',emissive:'#d2b87e',emissiveIntensity:.43,roughness:.44}),
 };
 const chunkSize=mobile?280:180;
 const matrix=new THREE.Object3D();
 let count=0;
 for(const [name,parts] of Object.entries(rows)){
  const packs=new Map();
  for(const part of parts){
   const i=Math.floor(part[axis]/chunkSize);
   if(!packs.has(i))packs.set(i,[]);
   packs.get(i).push(part);
  }
  for(const [i,parts] of packs){
   const mesh=new THREE.InstancedMesh(geometry,objects[name],parts.length);
   mesh.name=root.name+'-'+name+'-'+i;
   parts.forEach((p,n)=>{
    matrix.position.set(p.x,p.y,p.z);matrix.scale.set(p.w,p.h,p.d);
    matrix.rotation.y=p.yaw;matrix.updateMatrix();mesh.setMatrixAt(n,matrix.matrix);
   });
   mesh.computeBoundingSphere();root.add(mesh);count+=parts.length;
  }
 }
 root.userData.roadDressing={instances:count,batches:root.children.length,mobile:Boolean(mobile)};
 return root;
}
export function planLancasterRoadDressing({mobile=false,shoulderOpenings=[],northWalkEndX}={}){
 // Preserve the road-specific breakouts returned by the Chester scene.
 const gaps=[...SC9_DRESSING_GAPS,...shoulderOpenings].sort(([a],[b])=>a-b);
 const range=runs(SC9_ENTRY_X+16,SC9_EXIT_X-35,gaps);
 const steel=[],dark=[],lens=[];
 for(const side of [-1,1]){
  // Chester's walking route is centered 1.45m outside this edge and
  // reaches west Cochran. Offset that rail beyond the 2.02m walk;
  // return to its normal position only inside the apron opening.
  const lines=side<0&&Number.isFinite(northWalkEndX)
   ? [
      ...polylineRuns(sc9LanePoints(-SC9_WIDTH/2-3),range.map(([a,b])=>[a,Math.min(b,northWalkEndX)]).filter(([a,b])=>b>a)),
      ...polylineRuns(sc9LanePoints(-SC9_WIDTH/2-1.45),range.map(([a,b])=>[Math.max(a,northWalkEndX),b]).filter(([a,b])=>b>a)),
     ]
   : polylineRuns(sc9LanePoints(side*(SC9_WIDTH/2+1.45)),range);
  for(const [a,b] of lines){
   // Two flanges of a W-profile, with the lighter folds sharing one batch.
   steel.push(span(a,b,.63,.16,.24),span(a,b,.785,.10,.07));
   for(const {x,z,yaw} of sample(a,b,mobile?24:12))dark.push(prop(x,.39,z,.13,.72,.13,yaw));
  }
  for(const [a,b] of polylineRuns(sc9LanePoints(side*(SC9_WIDTH/2-.34)),range))
   for(const {x,z,yaw} of sample(a,b,mobile?36:20))lens.push(prop(x,.088,z,.13,.022,.21,yaw));
 }
 return {steel,dark,lens};
}
export function buildLancasterRoadDressing({mobile=false,shoulderOpenings=[],northWalkEndX}={}){
 return groupFor('sc9-shoulder-and-stud-dressing',planLancasterRoadDressing({mobile,shoulderOpenings,northWalkEndX}),mobile,'x');
}

/**
 * The original rails and Jersey divider remain authoritative. Decorate only
 * the live stripe runs and supplied median intervals, with no new colliders.
 */
export function planI77RoadDressing({markings=[],length=0,medianSegments=[],mobile=false}={}){
 const steel=[],silver=[],lens=[];
 for(const row of markings){
  if(!/^i77-(north|south)-edge-(white|yellow)$/.test(row.kind))continue;
  const outer=row.kind.endsWith('white');
  for(const {x,z,yaw} of sample(row.from,row.to,mobile?54:24)){
   if(z<0||z>=length)continue;
   lens.push(prop(x,.106,z,.14,.022,.23,yaw));
   if(outer){
    // Existing guard rails are at these authored shoulder coordinates. An
    // isolated cap stops short of every opening, independently of post count.
    if(row.kind.includes('north')&&z<120 || row.kind.includes('south')&&z<82)continue;
    const rail=row.kind.includes('north')?-.9:32.9;
    steel.push(prop(rail,.76,z,.17,.055,.23));
   }
  }
 }
 for(const [from,to] of medianSegments)
  for(let z=from+(mobile?29:17);z<Math.min(to,length)-1.1;z+=mobile?36:18){
   silver.push(prop(16,.94,z,.46,.06,.20));
   lens.push(prop(16,.991,z,.20,.035,.15));
  }
 return {steel,silver,lens};
}
export function buildI77RoadDressing(options={}){
 return groupFor('i77-shoulder-and-divider-dressing',planI77RoadDressing(options),options.mobile,'z');
}

/** Supplied by the bridge owner to avoid baking duplicate bridge coordinates. */
export function buildI77OverpassReflectors({bridges=[],west,east,surface,mobile=false}={}){
 const lens=[];
 if(![west,east,surface].every(Number.isFinite)||east<=west)return groupFor('i77-overpass-parapet-reflectors',{lens},mobile,'z');
 for(const z of bridges)if(Number.isFinite(z))
  for(const side of [-1,1])for(let x=west+5;x<east-3;x+=mobile?22:12)
   lens.push(prop(x,surface+.69,z+side*4.91,.19,.14,.05));
 return groupFor('i77-overpass-parapet-reflectors',{lens},mobile,'z');
}
