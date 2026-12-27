/** Bounded public gameplay walkway from existing Gadsden landing to the
 * unchanged Saluda notice. The two 6.3m Hudson arms and the original
 * residential driveway are not moved, widened, or repainted. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planChesterDowntown } from '../geo/chester-downtown.js';
import { CHESTER_STREET_LINKS } from './chester-connected-streets.js';
import { planChesterChurchGadsdenCrossings } from './chester-church-gadsden-crossings.js';
import { churchEastContour } from './chester-church-east-walk.js';

export const HUDSON_SALUDA_WIDTH=1.5;
export const HUDSON_MARK_WIDTH=2.22;
export const HUDSON_CROSSING_ALONG=22;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const same=(a,x,z)=>dist(a,{x,z})<.015;
const hub={x:-157.45,z:-198.04};
const point=(x,z)=>({x,z});
function frame(a,b){
 const length=dist(a,b),d={x:(b.x-a.x)/length,z:(b.z-a.z)/length},n={x:-d.z,z:d.x};
 const at=(along,lateral)=>point(a.x+d.x*along+n.x*lateral,a.z+d.z*along+n.z*lateral);
 return {length,d,n,at};
}
function arm(id,road,other,isReturn){
 if(!road||road.width!==6.3)throw Error('Hudson original arm mismatch: '+id);
 const f=frame(hub,other),center=f.at(HUDSON_CROSSING_ALONG,0),half=road.width/2,land=half+1.10;
 const sign=isReturn?-1:1,outer=f.at(HUDSON_CROSSING_ALONG,sign*land),inner=f.at(HUDSON_CROSSING_ALONG,-sign*land);
 const outerEdge=f.at(HUDSON_CROSSING_ALONG,sign*half),innerEdge=f.at(HUDSON_CROSSING_ALONG,-sign*half);
 const stripes=[];for(let offset=-half+.30;offset<half-.35;offset+=.68){
  stripes.push({center:f.at(HUDSON_CROSSING_ALONG,offset),halfLong:HUDSON_MARK_WIDTH/2,halfLat:.19});
 }
 return {id,road,center,outer,inner,outerEdge,innerEdge,half,d:f.d,n:f.n,stripes,paintY:isReturn?.088:.072};
}
export function planChesterHudsonSaluda(roads=planChesterDowntown(),links=CHESTER_STREET_LINKS){
 const hudsonRoad=roads.find(r=>r.label==='Hudson Street'&&same(r.from,-157.45,-198.04)&&same(r.to,-119.37,-165.57));
 const returnLink=links.find(r=>r.label==='Hudson Street return');
 const end=returnLink?.points?.at(-1),from=returnLink?.points?.at(-2);
 if(!end||!from||!same(end,-157.45,-198.04)||!same(from,-96,-185))throw Error('Hudson return original arm mismatch');
 const returnRoad={label:returnLink.label,width:returnLink.width,from,to:end};
 const hudson=arm('hudson',hudsonRoad,hudsonRoad.to,false),ret=arm('hudson-return',returnRoad,from,true);
 const saluda=roads.find(r=>r.label==='Saluda Street'&&same(r.from,-157.45,-198.04)&&same(r.to,-122.26,-230.34));
 if(!saluda||saluda.width!==8)throw Error('Original Saluda approach road mismatch');
 const sf=frame(saluda.from,saluda.to);
 // Existing authored house projection: center along27.6, side17.3,
 // driveway spans along21.3..24.0, side4..12.35, yard starts side9.55.
 // Only the unchanged public-side mouth (side4.75..6.25) is traversed;
 // both new ribbons stop exactly at its two existing concrete boundaries.
 const apron={alongStart:21.3,alongEnd:24,side:5.5,width:1.5,
  pre:sf.at(20.4,5.5),start:sf.at(21.3,5.5),end:sf.at(24,5.5),post:sf.at(24.8,5.5),
  road:saluda,d:sf.d,n:sf.n};
 const notice=point(-135.66,-209.62);
 const [,,,gadsdenSouth]=planChesterChurchGadsdenCrossings(roads).route;
 const gadsdenEdge=planChesterChurchGadsdenCrossings(roads).gadsden.roadEdges[1];
 const southExtension=[hudson.outer,hudson.outerEdge];
 const island=[hudson.inner,ret.inner],mid=point((island[0].x+island[1].x)/2,(island[0].z+island[1].z)/2);
 const holdFrame=frame(...island),hold={center:mid,length:2,width:1.5,d:holdFrame.d,n:holdFrame.n};
 const paths=[[hudson.innerEdge,...island,ret.innerEdge],[ret.outerEdge,ret.outer,apron.pre,apron.start],[apron.end,apron.post]];
 const route=[gadsdenSouth,hudson.outer,hudson.inner,ret.inner,ret.outer,apron.pre,apron.start,apron.end,apron.post];
 const returnLength=dist(from,end),cutCenter=returnLength-HUDSON_CROSSING_ALONG;
 const returnCut={label:returnRoad.label,from,to:end,start:cutCenter-HUDSON_MARK_WIDTH/2,end:cutCenter+HUDSON_MARK_WIDTH/2};
 return {hudson,ret,apron,hold,notice,gadsdenSouth,gadsdenEdge,southExtension,paths,route,returnCut};
}
function geometry(positions){
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 const uv=[];for(let i=0;i<positions.length;i+=3)uv.push(positions[i]/2.4,positions[i+2]/2.4);
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
}
function tri(dst,a,b,c){
 const area=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
 for(const p of area<0?[a,b,c]:[a,c,b])dst.push(p.x,p.y,p.z);
}
export function buildChesterHudsonSaludaGeometry(plan=planChesterHudsonSaluda()){
 const pavement=[],paint=[];
 for(const path of plan.paths){
  const contour=churchEastContour(path).map(p=>({...p,y:.012}));
  for(const ids of THREE.ShapeUtils.triangulateShape(contour.map(p=>new THREE.Vector2(p.x,p.z)),[]))tri(pavement,...ids.map(i=>contour[i]));
 }
 // Local visual ramp spans the original curb lip gap (exact road edge to
 // existing sidewalk inner edge). It is not a physical height or road edit.
 for(const sign of [-1,1]){
  const ramp=(along,lateral,y)=>({x:plan.ret.center.x+plan.ret.d.x*along+plan.ret.n.x*lateral,z:plan.ret.center.z+plan.ret.d.z*along+plan.ret.n.z*lateral,y});
  const w=HUDSON_MARK_WIDTH/2,half=plan.ret.half,inner=half+.37;
  const a=ramp(-w,sign*half,.078),b=ramp(w,sign*half,.078),c=ramp(w,sign*inner,.103),d=ramp(-w,sign*inner,.103);
  tri(pavement,a,b,c);tri(pavement,a,c,d);
 }
 for(const c of [plan.hudson,plan.ret])for(const s of c.stripes){
  const p=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:s.center.x+c.d.x*a*s.halfLong+c.n.x*b*s.halfLat,z:s.center.z+c.d.z*a*s.halfLong+c.n.z*b*s.halfLat,y:c.paintY}));
  tri(paint,p[0],p[1],p[2]);tri(paint,p[0],p[2],p[3]);
 }
 return {pavement:geometry(pavement),paint:geometry(paint)};
}
/** Keep both original same-material batches; no additional draw meshes. */
export function mountChesterHudsonSaluda({churchEastRoot,downtownRoot,plan}){
 const extras=buildChesterHudsonSaludaGeometry(plan);
 for(const [target,extra] of [[churchEastRoot.getObjectByName('chester-church-east-pavement'),extras.pavement],[downtownRoot.getObjectByName('chester-downtown-zebra-crosswalks'),extras.paint]]){
  if(!target)throw Error('Missing existing pedestrian batch');
  const src=target.geometry.index?target.geometry.toNonIndexed():target.geometry.clone(),result=mergeGeometries([src,extra]);
  if(!result)throw Error('Hudson same-material batch incompatible');
  target.geometry.dispose();target.geometry=result;result.computeBoundingBox();result.computeBoundingSphere();src.dispose();extra.dispose();
 }
}
