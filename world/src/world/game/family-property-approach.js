/**
 * The Stackhouse property is a fixed landmark, not a streamed prop.
 * Draw the same garage cladding, apron and boundary on both sides of the
 * scene handoff. The continuous concrete is authored here exactly once.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { GARAGE_DRIVE } from './home-garage.js';
import { GARAGE_OVERHEAD, buildOverheadPanels } from './garage-overhead.mjs';

const EAVE = 2.91;
const SHELL = { left: 9.15, right: 14.65, back: -2.6, front: 5.6 };
// Keep the apron top above the lawn, .001 m below the overlapping road
// extension. The same slab runs beneath the door and back into the bay.
export const FAMILY_GARAGE_CONCRETE = Object.freeze({minX:9.05,maxX:14.67,minZ:-2.62,maxZ:9.61,top:.064});
export const garageConcreteGround = (shift=0) => {
  const {minX,maxX,minZ,maxZ,top}=FAMILY_GARAGE_CONCRETE;
  return { minX,maxX,minZ:GARAGE_OVERHEAD.sillZ+shift,maxZ:maxZ+shift,top,y:top,tag:'garage-apron' };
};
const garage=FAMILY_GARAGE_CONCRETE;
export const FAMILY_PROPERTY_PAVING = Object.freeze([
  ['family-porch-landing',6,.12,2.4,0,.06,8.2],
  ['family-porch-step',6,.12,.5,0,-.02,9.6],
  ['chester-family-driveway',5.4,.06,6,-5.6,.038,9.6],
  ['family-garage-apron',garage.maxX-garage.minX,.08,garage.maxZ-garage.minZ,(garage.minX+garage.maxX)/2,garage.top-.04,(garage.minZ+garage.maxZ)/2],
]);

export function familyGarageDoor() {
  const overhead = buildOverheadPanels();
  const {maxX,minX,sillZ}=GARAGE_OVERHEAD;
  return {
    id:'chester-garage-overhead',kind:'overhead',group:overhead.mesh,
    hingeX:(maxX+minX)/2,hingeZ:sillZ,width:maxX-minX,
    open:0,autoRadius:6.5,lift:null,setLift:overhead.setLift,
  };
}

export function buildFamilyPropertyApproach() {
  const root=new THREE.Group();
  root.name='family-property-approach';
  const materials = {
    cladding: new THREE.MeshStandardMaterial({map:chesterFinish('clapboard'),color:'#c0b095',roughness:.87}),
    shingle: new THREE.MeshStandardMaterial({map:chesterFinish('shingles'),color:'#e3dbcd',roughness:.95}),
    garageConcrete:new THREE.MeshStandardMaterial({map:chesterFinish('concrete'),color:'#b2ac9e',roughness:.95}),
    paving: new THREE.MeshStandardMaterial({map:chesterFinish('concrete'),color:'#a59e91',roughness:.95}),
    wood: new THREE.MeshStandardMaterial({map:chesterFinish('wornPaint'),color:'#70604e',roughness:.93}),
  };
  function part(w,h,d,x,y,z,material,tile) {
    const m=box(w,h,d,materials[material],[x,y,z]);
    if(tile) projectChesterUV(m.geometry,...tile);
    m.castShadow=false; // same exposure budget as the house facade
    root.add(m);
    return m;
  }
  for(const [name,w,h,d,x,y,z] of FAMILY_PROPERTY_PAVING) {
    if(name==='family-garage-apron'){
      // The parking floor stays at its established zero ground height. A
      // shallow bevel through the doorway joins the deck above the lawn.
      const levels=[[garage.minZ,.002],[GARAGE_OVERHEAD.sillZ-.15,.002],
        [GARAGE_OVERHEAD.sillZ+.15,garage.top],[garage.maxZ,garage.top]];
      const portions=levels.slice(1).map(([end,high],i)=>{
        const [begin,low]=levels[i],mid=(end+begin)*.5,len=end-begin;
        const g=new THREE.BoxGeometry(w,h,len);
        const a=g.attributes.position;
        for(let n=0;n<a.count;n++){
          const f=(a.getZ(n)+len*.5)/len;
          a.setY(n,a.getY(n)-h*.5+THREE.MathUtils.lerp(low,high,f));
        }
        g.computeVertexNormals();
        projectChesterUV(g,2.4);
        return g.translate(x,0,mid);
      });
      const m=new THREE.Mesh(mergeGeometries(portions),materials.garageConcrete);
      m.name=name;m.receiveShadow=true;root.add(m);
      portions.forEach(g=>g.dispose());
      continue;
    }
    const m=part(w,h,d,x,y,z,'paving',[2.4]);
    m.name=name;
  }

  // Front board-and-batten and trim frame the real opening; do not fill it
  // with the old solid placeholder. Terrain can be seen past an opened door.
  const {left,right,back,front}=SHELL;
  const {minX,maxX,height}=GARAGE_OVERHEAD;
  const width=right-left;
  const x=(left+right)/2;
  const z=(back+front)/2;
  const siding=[2,1.35];
  // Keep garage clapboard on the garage side of the shared interior wall.
  // The old -0.15 return put a face exactly at kitchen interior x=9.0.
  for(const [a,b] of [[left,minX],[maxX,right+.15]]){
    part(b-a,EAVE,.085,(a+b)/2,EAVE/2,front+.163,'cladding',siding);
  }
  part(maxX-minX,EAVE-height,.085,(minX+maxX)/2,(height+EAVE)/2,front+.163,'cladding',siding);
  part(.087,EAVE,front-back+.3,right+.165,EAVE/2,z,'cladding',siding);
  // The same return on the north side used to protrude into the house.
  part(width+.185,EAVE,.087,x+.0925,EAVE/2,back-.165,'cladding',siding);
  for(const xx of [minX-.075,maxX+.075]) part(.15,height,.105,xx,height/2,front+.216,'wood',[.6,1.25]);
  part(maxX-minX+.30,.115,.105,(minX+maxX)/2,height+.058,front+.216,'wood',[.6,1.25]);
  const run=width*.5+.42;
  const rise=1.25;
  for(const side of [-1,1]) {
    const roof=part(Math.hypot(run,rise),.14,front-back+.83,x+side*run*.5,EAVE+rise*.5,z,'shingle',[1.28,1.24,'y']);
    roof.rotation.z=-side*Math.atan2(rise,run);
    part(.15,.19,front-back+.82,x+side*run,EAVE-.035,z,'wood',[.60,1.25]);
    const shape=new THREE.Shape();
    shape.moveTo(-run+.15,0);shape.lineTo(run-.15,0);shape.lineTo(0,rise-.08);shape.closePath();
    const geometry=new THREE.ShapeGeometry(shape);
    projectChesterUV(geometry,2,1.35,'z');
    const gable = new THREE.Mesh(geometry,materials.cladding);
    gable.position.set(x,EAVE,side>0?front+.18:back-.18);
    gable.rotation.y = side>0?0:Math.PI;
    root.add(gable);
  }

  const { minX:gateLeft, maxX:gateRight, z:gate }=GARAGE_DRIVE.gate;
  const fencePieces=[[9.06,8.31,.12,2.58],[14.59,7.6,.12,4],
    [(9.06+gateLeft)/2,gate,gateLeft-9.06,.12],
    [(gateRight+14.59)/2,gate,14.59-gateRight,.12]];
  const colliders=[];
  for(const [px,pz,w,d] of fencePieces){
    part(w,.78,d,px,.39,pz,'wood',[.65,1.25]);
    colliders.push({minX:px-w/2,maxX:px+w/2,minZ:pz-d/2,maxZ:pz+d/2,maxY:.78,tag:'garage-apron-fence'});
  }
  for(const gx of [gateLeft,gateRight]) part(.16,1.05,.16,gx,.52,gate,'wood',[.65,1.25]);

  // Keep named road surfaces independently inspectable; merge unnamed
  // details to four draw calls so distance visibility doesn't cost CPU.
  root.updateMatrixWorld(true);
  for(const [name,material] of Object.entries(materials)){
    const meshes=root.children.filter(node=>node.material===material&&!node.name);
    if(!meshes.length) continue;
    const geometry=meshes.map(m=>{
      const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
      return g.applyMatrix4(m.matrix);
    });
    const merged=new THREE.Mesh(mergeGeometries(geometry),material);
    merged.name='family-garage-exterior-'+name;
    merged.receiveShadow=true;
    root.add(merged);
    geometry.forEach(g=>g.dispose());
    meshes.forEach(m=>{m.removeFromParent();m.geometry.dispose();});
  }
  return {root,colliders};
}
