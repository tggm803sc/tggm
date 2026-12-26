/** A bounded authored public footway on the existing flat Chester gameplay
 * deck, not a surveyed sidewalk. No crossings, street, parking or lot changes. */
import * as THREE from 'three';
import { chesterFinish } from './chester-residential-materials.js';
export const CHURCH_EAST_POINTS=Object.freeze([{"x":-154.9,"z":-54},{"x":-154.9,"z":-55.2},{"x":-152.25,"z":-57},{"x":-134.25,"z":-72.5},{"x":-115.25,"z":-86.75},{"x":-101,"z":-98},{"x":-96.75,"z":-103.5},{"x":-95.25,"z":-108.25},{"x":-95.5,"z":-120},{"x":-100.291,"z":-137.549}].map(Object.freeze));
export const CHURCH_EAST_WIDTH=1.5;
const R=CHURCH_EAST_WIDTH/2;
export function planChurchEastWalk(){
 const [a,b]=CHURCH_EAST_POINTS;
 const grounds=Array.from({length:6},(_,i)=>Object.freeze({minX:a.x-R,maxX:a.x+R,
  minZ:a.z+(b.z-a.z)*(i+1)/6,maxZ:a.z+(b.z-a.z)*i/6,
  top:.101*(1-(i+.5)/6),y:.101*(1-(i+.5)/6),kind:'sidewalk',tag:'chester-church-east-grade-'+i}));
 return {points:CHURCH_EAST_POINTS,grounds};
}
/** Outer turns are circular at half width; inner joins lie within the
 * adjacent segments. Flat endcaps never paint beyond the approved endpoints. */
export function churchEastContour(points=CHURCH_EAST_POINTS){
 const directions=points.slice(1).map((p,i)=>{const dx=p.x-points[i].x,dz=p.z-points[i].z,l=Math.hypot(dx,dz);return {x:dx/l,z:dz/l}});
 const side=(sign)=>{
  const rows=[];
  const normal=d=>({x:-d.z*sign,z:d.x*sign});
  function offset(p,n,r=R){rows.push({x:p.x+n.x*r,z:p.z+n.z*r});}
  offset(points[0],normal(directions[0]));
  for(let i=1;i<points.length-1;i++){
   const prev=directions[i-1],next=directions[i],n1=normal(prev),n2=normal(next),turn=prev.x*next.z-prev.z*next.x;
   if(Math.abs(turn)<1e-8){offset(points[i],n1);continue;}
   if(sign*turn<0){
    const a=Math.atan2(n1.z,n1.x),b=Math.atan2(n2.z,n2.x),angle=Math.atan2(Math.sin(b-a),Math.cos(b-a));
    const steps=Math.ceil(Math.abs(angle)/(Math.PI/12));
    for(let j=0;j<=steps;j++)offset(points[i],{x:Math.cos(a+angle*j/steps),z:Math.sin(a+angle*j/steps)});
   }else{
    const x=n1.x+n2.x,z=n1.z+n2.z,d=n1.x*x+n1.z*z;
    offset(points[i],{x:x/d,z:z/d});
   }
  }
  offset(points.at(-1),normal(directions.at(-1)));return rows;
 };
 return [...side(1),...side(-1).reverse()];
}
export function buildChesterChurchEastWalk(){
 const {points,grounds}=planChurchEastWalk(),root=new THREE.Group();
 root.name='chester-church-east-public-footway';
 const contour=churchEastContour(points),positions=[],uvs=[];
 const push=(p,y)=>{positions.push(p.x,y,p.z);uvs.push(p.x/2.4,p.z/2.4);};
 function tri(a,b,c,y){
  const cross=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
  push(a,y);if(cross<0){push(b,y);push(c,y);}else{push(c,y);push(b,y);}
 }
 for(const ids of THREE.ShapeUtils.triangulateShape(contour.map(p=>new THREE.Vector2(p.x,p.z)),[]))
  tri(...ids.map(i=>contour[i]),.012);
 // The existing deck remains the physical support for the flush ribbon. Only
 // the six 20cm grade segments need additional discrete foot supports.
 for(const g of grounds){
  const a={x:g.minX,z:g.minZ},b={x:g.maxX,z:g.minZ},c={x:g.maxX,z:g.maxZ},d={x:g.minX,z:g.maxZ};
  if(g.top>.012){tri(a,b,c,g.top);tri(a,c,d,g.top);}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
 geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const material=new THREE.MeshStandardMaterial({map:chesterFinish('concrete'),color:0xd0c5b2,roughness:.94});
 const mesh=new THREE.Mesh(geometry,material);mesh.name='chester-church-east-pavement';mesh.receiveShadow=true;root.add(mesh);
 return {root,grounds};
}
