import * as THREE from 'three';
import { box, readableSignMaterial } from './meshes.js';

/** Chester-inspired trail, deliberately scaled to the existing Chester map.
 * This is not an official representation of real trail distances. */
export const CHESTER_STATE_PARK_TRAIL=Object.freeze([
  {id:'park-approach',x:-151,z:18.42,radius:2,label:'State Park approach · Main Street'},
  {id:'park-trailhead',x:-151,z:25,radius:2,label:'Chester State Park · Trailhead'},
  {id:'park-pine-bend',x:-152,z:39,radius:2,label:'State Park · Pine Bend'},
  {id:'park-lake-path',x:-154,z:54,radius:2,label:'State Park · Lake Path'},
  {id:'park-lookout',x:-154,z:70,radius:2.2,label:'State Park · Lakeside Lookout'},
].map(Object.freeze));

const matte=color=>new THREE.MeshStandardMaterial({color,roughness:.9});
const coll=(x,z,w,d,tag,maxY=1.15)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:0,maxY,tag});

export function buildChesterStateParkTrail(){
  const root=new THREE.Group();
  root.name='chester-state-park-trail';
  const trail=CHESTER_STATE_PARK_TRAIL;
  const gravel=matte('#8e8062'),timber=matte('#57422d'),sand=matte('#a38b61');
  const water=new THREE.MeshStandardMaterial({color:'#30514e',roughness:.42,metalness:0});
  // Match the visible water and its solid volume. The closed Saluda collector
  // now lies just west of the lake, with its east pavement edge at x=-166.4.
  const lake={west:-165.5,east:-158.9,z:68.7,depth:22};
  const lakeWidth=lake.east-lake.west,lakeX=(lake.west+lake.east)/2;
  root.add(box(lakeWidth,.028,lake.depth,water,[lakeX,.022,lake.z]));
  const shore=box(.82,.042,24,sand,[-158.62,.035,68.5]);
  root.add(shore);
  for(let i=1;i<trail.length;i++){
    const a=trail[i-1],b=trail[i];
    const dx=b.x-a.x,dz=b.z-a.z;
    const segment=box(2.9,.025,Math.hypot(dx,dz)+.25,gravel,[(a.x+b.x)/2,.021,(a.z+b.z)/2]);
    segment.rotation.y=Math.atan2(dx,dz);
    root.add(segment);
  }
  root.add(box(4.4,.043,4.8,timber,[-154,.04,70]));
  const sign=box(2.4,.55,.12,timber,[-153.55,1.73,25.7]);
  root.add(sign);
  for(const x of [-154.65,-152.45])root.add(box(.13,1.9,.13,timber,[x,.95,25.7]));
  const signFace=new THREE.Mesh(new THREE.PlaneGeometry(2.25,.48),readableSignMaterial(
    'CHESTER STATE PARK',{bg:'#173c2b',fg:'#f0dfb0',width:512,height:96}));
  signFace.position.set(-153.55,1.73,25.62);
  signFace.rotation.y=Math.PI;
  root.add(signFace);
  // A low shoreline rail separates the playable dry trail from visual water.
  for(let z=57.7;z<=80;z+=3)root.add(box(.14,1.04,.14,timber,[-158.37,.52,z]));
  for(const y of [.49,.92])root.add(box(.13,.1,22.8,timber,[-158.37,y,68.8]));
  const collisions=[
    coll(-158.65,68.8,.48,23.1,'state-park-shore-rail'),
    coll(lakeX,lake.z,lakeWidth,lake.depth,'state-park-water',1.65),
    coll(-153.55,25.7,2.5,.32,'state-park-sign',2.05),
  ];
  const pines=[
    [-157.8,29],[-161,38],[-160,46],[-148,45],[-146,55],[-149,62],
    [-165,52],[-146.5,71],[-151,79],[-156.3,78],[-166.5,83],[-160.3,83],
  ];
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.10,.18,1,7),timber,pines.length);
  const needles=new THREE.InstancedMesh(new THREE.ConeGeometry(1.05,2.4,8),matte('#31533a'),pines.length*3);
  const node=new THREE.Object3D();
  for(const [i,[x,z]] of pines.entries()){
    const scale=.83+(i%4)*.17;
    node.position.set(x,1.55*scale,z);
    node.scale.set(scale,3.1*scale,scale);
    node.updateMatrix();trunks.setMatrixAt(i,node.matrix);
    for(let layer=0;layer<3;layer++){
      const spread=scale*(1.30-layer*.13);
      node.position.set(x,(2.8+layer*.83)*scale,z);
      node.scale.set(spread,scale,spread);
      node.updateMatrix();needles.setMatrixAt(i*3+layer,node.matrix);
    }
    collisions.push(coll(x,z,.48,.48,'state-park-pine',3.2*scale));
  }
  root.add(trunks,needles);
  // Lookout deck and dirt path are dry. Main Street is untouched.
  const grounds=[{minX:-156.2,maxX:-151.8,minZ:67.6,maxZ:72.4,top:.06,y:.06,tag:'state-park-deck'}];
  return {root,trail,colliders:collisions,grounds};
}
