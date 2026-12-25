/** Contextual real Census rail centerlines. Distinct from Walnut's authored
 * playable crossing and Gadsden depot: never contributes roads, collision,
 * ground or active trains. Uses the same transform/sampler as the geo fabric.
 */
import * as THREE from 'three';
import { placeAt } from './dataset.js';

const ORIGIN=[-81.2143,34.7049], BOUNDS=[-81.2248,34.6944,-81.2038,34.7154];
const SHA='616f2f59eca849a644c03b464cc36a6e9b14b5d858a74a9e6583972a56a99974';
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const exact=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every((n,i)=>a[i]===n);
const local=([lon,lat])=>[(lon-ORIGIN[0])*111320*Math.cos(ORIGIN[1]*Math.PI/180),-(lat-ORIGIN[1])*110574];
export function validateCensusRailBackdrop(data){
 if(!data||data.schema!=='tgg.maps.rail-review.v1'||data.vintage!=='2026-01-01'||
 data.license!=='US Government public domain'||data.rawSha256!==SHA||!exact(data.bbox,BOUNDS)||
 !data.sourceUrl?.startsWith('https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/9/query?')||
 !Array.isArray(data.features)||data.features.length!==5||new Set(data.features.map(f=>f.id)).size!==5)
  throw new Error('Expected pinned Chester Census rail review snapshot.');
 const [west,south,east,north]=BOUNDS;
 if(!data.features.every(f=>/^\d+:\d+$/.test(f.id)&&f.mtfcc==='R1011'&&Array.isArray(f.points)&&f.points.length>=2&&f.points.length<=1000&&
  f.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(finite)&&p[0]>=west&&p[0]<=east&&p[1]>=south&&p[1]<=north)))
  throw new Error('Malformed or out-of-bounds rail source.');
 return data;
}
export async function loadCensusRailBackdrop({base='',fetchImpl=globalThis.fetch}={}){
 if(typeof fetchImpl!=='function')throw new Error('No rail source loader.');
 const response=await fetchImpl(base+'geo/chester-rail-census-2026.json');
 if(!response.ok)throw new Error('Rail snapshot unavailable.');
 return validateCensusRailBackdrop(await response.json());
}
const boundsFor=(a,b,pad=2)=>({minX:Math.min(a.x,b.x)-pad,maxX:Math.max(a.x,b.x)+pad,minZ:Math.min(a.z,b.z)-pad,maxZ:Math.max(a.z,b.z)+pad});
const overlaps=(a,b)=>a.minX<=b.maxX&&a.maxX>=b.minX&&a.minZ<=b.maxZ&&a.maxZ>=b.minZ;
export function railSegmentProtected(a,b,zones){
 const bounds=boundsFor(a,b);
 return zones.some(z=>{
  if(!z)return false;
  if(finite(z.r)&&z.r>=0&&finite(z.x)&&finite(z.z)){
   const x=Math.max(bounds.minX,Math.min(bounds.maxX,z.x)),y=Math.max(bounds.minZ,Math.min(bounds.maxZ,z.z));
   return Math.hypot(x-z.x,y-z.z)<=z.r;
  }
  return [z.minX,z.maxX,z.minZ,z.maxZ].every(finite)&&overlaps(bounds,z);
 });
}
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function planCensusRailBackdrop(raw,{transform={},radius=900,protectedZones=[]}={}){
 const data=validateCensusRailBackdrop(raw);
 if(!finite(radius)||radius<=0||radius>1000||!Array.isArray(protectedZones))throw new Error('Invalid bounded rail context.');
 const segments=[],used=new Set();let rejected=0,sourceLength=0,renderLength=0;
 // Each source line is split to follow the terrain sampler. Skip whole short
 // pieces touching reserved zones instead of clipping an authored road crossing.
 for(const row of data.features){
  const points=row.points.map(local);
  for(let i=1;i<points.length;i++){
   const p=points[i-1],q=points[i],length=Math.hypot(q[0]-p[0],q[1]-p[1]);sourceLength+=length;
   const count=Math.max(1,Math.ceil(length/6));
   for(let n=0;n<count;n++){
    const a=lerp(p,q,n/count),b=lerp(p,q,(n+1)/count);
    if(length<.01||[...a,...b].some(v=>Math.abs(v)>radius-3)){rejected++;continue;}
    const from=placeAt(transform,...a),to=placeAt(transform,...b);
    if(railSegmentProtected(from,to,protectedZones)){rejected++;continue;}
    if(segments.length>=1400)throw new Error('Rail segment budget exceeded.');
    segments.push({sourceId:row.id,from,to,bounds:boundsFor(from,to)});used.add(row.id);
    renderLength+=Math.hypot(to.x-from.x,to.z-from.z);
   }
  }
 }
 return {segments,sourceLength:Math.round(sourceLength),renderLength:Math.round(renderLength),rejected,
  sourceFeatureCount:data.features.length,renderedFeatures:used.size};
}
export function buildCensusRailBackdrop(data,options={}){
 const plan=planCensusRailBackdrop(data,options),height=typeof options.heightAt==='function'?options.heightAt:()=>0;
 const group=new THREE.Group();group.name='chester-census-rail-context';
 group.userData.provenance={source:'U.S. Census Bureau TIGERweb 2026 Railroads',sourceUrl:data.sourceUrl,
  rawSha256:data.rawSha256,license:data.license,role:'visual-only terrain context; not traversable or surveyed crossing'};
 const geometries=[],materials=[];
 function ribbons(name,color,offsets,width,lift){
  const pos=[],indices=[];
  for(const s of plan.segments){
   const dx=s.to.x-s.from.x,dz=s.to.z-s.from.z,length=Math.hypot(dx,dz);
   if(length<.001)continue;
   const nx=-dz/length,nz=dx/length;
   for(const offset of offsets){
    const i=pos.length/3;
    for(const [p,side] of [[s.from,-1],[s.from,1],[s.to,-1],[s.to,1]]){
     const x=p.x+nx*(offset+side*width/2),z=p.z+nz*(offset+side*width/2),y=height(x,z)+lift;
     if(!finite(y))throw new Error('Invalid rail terrain height.');
     pos.push(x,y,z);
    }
    indices.push(i,i+2,i+1,i+1,i+2,i+3);
   }
  }
  if(!indices.length)return 0;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setIndex(indices);
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mat=new THREE.MeshStandardMaterial({color,roughness:.92,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,mat);mesh.name=name;mesh.receiveShadow=true;group.add(mesh);
  geometries.push(geometry);materials.push(mat);return indices.length/3;
 }
 const anchorSegment=plan.segments[Math.floor(plan.segments.length/2)];
 const anchor=anchorSegment?{x:(anchorSegment.from.x+anchorSegment.to.x)/2,z:(anchorSegment.from.z+anchorSegment.to.z)/2}:null;
 if(anchor)anchor.y=height(anchor.x,anchor.z);
 const triangles=ribbons('chester-census-rail-ballast','#514b3d',[0],3.1,.10)+ribbons('chester-census-railheads','#a5a3a0',[-.7175,.7175],.12,.18);
 return {group,plan,colliders:[],grounds:[],roads:[],stats:{draws:group.children.length,triangles,
   attribution:'U.S. Census Bureau TIGERweb Railroads · 2026-01-01',license:'US Government public domain',sourceFeatureCount:plan.sourceFeatureCount,renderedFeatures:plan.renderedFeatures,segments:plan.segments.length,renderLength:plan.renderLength,rejected:plan.rejected,reviewAnchor:anchor,visualOnly:true},
  dispose(){for(const g of geometries)g.dispose();for(const m of materials)m.dispose();group.clear();}};
}
