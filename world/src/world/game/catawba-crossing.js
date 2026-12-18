import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';

// Compressed game crossing north of the Rock Hill exit. SCDOT documents
// the separate I-77 north/south decks at the Catawba River in York County.
// This is original geometry, not a surveyed reproduction of the bridge.
export const CATAWBA_CHANNEL = Object.freeze({minX:-150,maxX:170,minZ:668,maxZ:690});
export const CATAWBA_WATER_Y = -3.12;
const SHELF = 4.5;

function riverQuad(positions, indices, x0, x1, z0, z1, y0, y1) {
  const k=positions.length/3;
  positions.push(x0,y0,z0,x0,y1,z1,x1,y0,z0,x1,y1,z1);
  indices.push(k,k+1,k+2,k+2,k+1,k+3);
}

export function addCatawbaCrossing(root,{ north, south, serviceRoads, colliders, low }) {
  const {minX,maxX,minZ,maxZ}=CATAWBA_CHANNEL;
  const mid=(minZ+maxZ)/2;
  const group=new THREE.Group();group.name='catawba-river-crossing';root.add(group);
  const concrete=material('#a1a093',{roughness:.91});
  const rock=material('#6c6555',{roughness:.96,flatShading:true});
  const water=material('#345661',{roughness:.31,metalness:.08});
  const surface=box(maxX-minX,.08,maxZ-minZ-5,water,[(minX+maxX)/2,CATAWBA_WATER_Y-.04,mid]);
  surface.name='catawba-water';surface.receiveShadow=!low;group.add(surface);

  const position=[],index=[];
  riverQuad(position,index,minX,maxX,minZ,minZ+SHELF,0,-3.65);
  riverQuad(position,index,minX,maxX,maxZ-SHELF,maxZ,-3.65,0);
  const bankGeometry=new THREE.BufferGeometry();
  bankGeometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  bankGeometry.setIndex(index);bankGeometry.computeVertexNormals();
  const banks=new THREE.Mesh(bankGeometry,rock);banks.name='catawba-riprap-banks';group.add(banks);

  // Quiet surface detail with one fog-aware draw, even on Mobile Low.
  const ripplePoints=[];
  for(let i=0;i<56;i++){
    const x=minX+6+((i*113)%(maxX-minX-18));
    const z=minZ+5.8+((i*41)%113)*.088;
    ripplePoints.push(x,CATAWBA_WATER_Y+.013,z,x+1.5+((i*19)%21)*.15,CATAWBA_WATER_Y+.013,z+.032);
  }
  const ripples=new THREE.BufferGeometry();
  ripples.setAttribute('position',new THREE.Float32BufferAttribute(ripplePoints,3));
  const waterGlints=new THREE.LineSegments(ripples,new THREE.LineBasicMaterial({
    color:'#8ca9a9',transparent:true,opacity:.45,depthWrite:false,
  }));
  waterGlints.name='catawba-river-ripples';group.add(waterGlints);
  const stones=new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1,0),rock,56);
  const dummy=new THREE.Object3D();
  for(let i=0;i<stones.count;i++){
    const x=minX+7+((i*29)%(maxX-minX-14));
    const fromEdge=.28+((i*29)%21)*.105;
    const z=i%2===0?minZ+fromEdge:maxZ-fromEdge;
    dummy.position.set(x,-fromEdge/SHELF*3.65+.18,z);
    dummy.rotation.set(i*.17,i*.67,i*.12);
    dummy.scale.set(.62+((i*9)%8)*.11,.46+((i*3)%7)*.08,.54+((i*11)%6)*.13);
    dummy.updateMatrix();
    stones.setMatrixAt(i,dummy.matrix);
  }
  stones.name='catawba-riprap-stones';stones.computeBoundingSphere();group.add(stones);
  
  function parapet(x,tag) {
    const barrier=box(.36,.76,maxZ-minZ,concrete,[x,.41,mid]);
    barrier.name=tag;group.add(barrier);
    colliders.push({minX:x-.18,maxX:x+.18,minZ,maxZ,maxY:.81,tag});
  }
  for(const [name,road] of [['northbound',north],['southbound',south]]) {
    const x=(road.minX+road.maxX)/2;
    const foundation=box(road.maxX-road.minX,.80,maxZ-minZ,concrete,[x,-.42,mid]);
    foundation.name='catawba-'+name+'-bridge-deck';group.add(foundation);
    for(const z of [minZ+1,maxZ-1]){
      group.add(box(road.maxX-road.minX+.6,2.78,.9,concrete,[x,-1.42,z]));
    }
    for(const dx of [-3.1,3.1]){
      group.add(box(1.18,3.82,1.24,concrete,[x+dx,-2.24,mid]));
    }
  }
  // Existing through lanes and the median geometry stay exactly where they were.
  parapet(north.minX-.42,'catawba-northbank-parapet');
  parapet(south.maxX+.40,'catawba-southbank-parapet');

  // The existing Rock Hill service road also spans the compressed channel.
  // Only its underside changes: the authored drivable top and approach remain.
  const segment=serviceRoads.find(r=>r.from.z<=minZ&&r.to.z>=maxZ);
  if(segment){
    const xAt=z=>segment.from.x+(z-segment.from.z)*(segment.to.x-segment.from.x)/(segment.to.z-segment.from.z);
    const dx=xAt(maxZ)-xAt(minZ);
    const span=box(segment.width,.52,Math.hypot(dx,maxZ-minZ),concrete,[xAt(mid),-.29,mid]);
    span.rotation.y=Math.atan2(dx,maxZ-minZ);span.name='catawba-rock-hill-service-span';group.add(span);
    group.add(box(1,3.8,1.2,concrete,[xAt(mid),-2.1,mid]));
  }
  // Repeat the same readable river name in the correct shoulder for each direction.
  const label='CATAWBA RIVER';
  const signMaterial=readableSignMaterial(label,{bg:'#234c3a'});
  for(const [x,z] of [[-2.7,minZ-13],[36,maxZ+13]]){
    const sign=box(3.8,.69,.11,signMaterial,[x,1.94,z]);
    sign.name='catawba-river-sign';sign.userData.tggSignText=label;group.add(sign);
    group.add(box(.12,1.97,.12,concrete,[x,.985,z]));
    colliders.push({minX:x-.10,maxX:x+.10,minZ:z-.10,maxZ:z+.10,maxY:2.3,tag:'catawba-sign-pole'});
  }
  return group;
}
