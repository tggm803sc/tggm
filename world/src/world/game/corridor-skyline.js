import * as THREE from 'three';

/** Readable Uptown-inspired horizon shapes, not a surveyed real city model.
 * Opaque, fog-aware and no extra shadow maps; only one instanced draw. */
export function addCharlotteCorridorSkyline(root,{mobile=false}={}){
  const rows=[
    [-118,33,18,14,0x788697],[-91,57,16,16,0x75879d],[-67,46,22,19,0x80909f],
    [-44,72,17,19,0x6e829b],[-21,93,19,18,0x7588a4],[-20,9,11,10,0x8c9ba9],
    [5,48,20,18,0x788ba3],[30,66,19,18,0x788b9b],[54,80,22,18,0x73879e],
    [55,10,12,11,0x8495ab],[82,51,18,15,0x7b8c9c],[106,36,18,17,0x8496a4],
    [130,28,23,21,0x8191a0],
  ];
  const visible=mobile?rows.filter((_,i)=>[0,2,3,4,6,8,10,12].includes(i)):rows;
  const skyline=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
    new THREE.MeshStandardMaterial({roughness:.87,metalness:.04,emissive:'#151f2c',emissiveIntensity:.48}),visible.length);
  const dummy=new THREE.Object3D();const color=new THREE.Color();
  visible.forEach(([x,h,w,d,tint],i)=>{
    const crown=h<=10;
    dummy.position.set(x,crown?(x<0?95:82)+h/2:h/2+1,1047+(Math.abs(x)%4)*5);
    dummy.scale.set(w,h,d);dummy.rotation.y=x*.002;dummy.updateMatrix();
    skyline.setMatrixAt(i,dummy.matrix);skyline.setColorAt(i,color.set(tint));
  });
  skyline.name='charlotte-uptown-corridor-horizon';skyline.computeBoundingSphere();
  skyline.visible=false;root.add(skyline);
  return { update(focus){skyline.visible=Number.isFinite(focus?.z)&&focus.z>(mobile?570:460);},
    count:visible.length,root:skyline };
}
