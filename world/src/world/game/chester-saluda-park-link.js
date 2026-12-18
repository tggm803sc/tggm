/** Compressed game approach: extends the Pine connector toward an authored
 * State Park trailhead without moving any residential or SC-9 lane. */
import * as THREE from 'three';
import { box, material, readableSignMaterial } from './meshes.js';
import { projectChesterUV } from './chester-residential-materials.js';

export const CHESTER_PARK_GATE=Object.freeze({
  id:'chester-state-park',x:-119.6,z:87.4,y:.079,heading:Math.PI/2,radius:1.7,
});
export const CHESTER_PARK_ACCESS=Object.freeze({
  from:Object.freeze({x:-99,z:83.4}),to:Object.freeze({x:-121.4,z:83.4}),
  width:6.5,label:'Woods Ferry Road · State Park approach (game connector)',
});
export const CHESTER_PARK_CLEARING=Object.freeze({minX:-132,maxX:-96,minZ:75,maxZ:91.5});

export function buildChesterSaludaParkLink(roadMat){
  const root=new THREE.Group();root.name='chester-saluda-park-link';
  const grounds=[],colliders=[];
  const metal=material('#3f4d40',{roughness:.78,metalness:.2});
  const curb=material('#b4aa92',{roughness:.98});
  const line=material('#ddd4b1',{roughness:1});
  const yellow=material('#c9a249',{roughness:1});
  const surface=(x,z,w,d,top,tag,finish)=>{
    const slab=box(w,.045,d,finish,[x,top-.0225,z]);
    slab.name=tag;slab.receiveShadow=true;root.add(slab);
    if(finish===roadMat)projectChesterUV(slab.geometry,4.1);
    grounds.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,top,y:top,tag});
    return slab;
  };
  surface(-111.51,83.4,20.05,6.5,.065,'chester-woods-ferry-asphalt',roadMat);
  // Expanded signed turnaround keeps the end off the verge. The player parks
  // on pavement and walks into the trail scene; the car stays at the trailhead.
  surface(-122.2,83.4,10.2,6.50,.069,'chester-park-turnaround',roadMat);
  surface(-120.5,87.55,20.1,1.82,.079,'chester-park-sidewalk',curb);
  surface(-107.15,87.22,7.15,1.45,.079,'chester-park-sidewalk-link',curb);
  for(const z of [83.29,83.51]){
    root.add(box(15.8,.009,.055,yellow,[-110.7,.070,z]));
  }
  for(const x of [-126.35,-123.85,-121.35,-118.85]){
    root.add(box(.075,.010,2.95,line,[x,.074,81.75]));
  }
  function sign(id,copy,x,y,z,yaw,width,height){
    const content=readableSignMaterial(copy,{width:600,height:220,bg:'#214639'});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),content);
    mesh.name=id;mesh.userData.tggSignText=copy;
    mesh.position.set(x,y,z);mesh.rotation.y=yaw;root.add(mesh);
    const backing=box(width+.045,height+.04,.085,metal,[x-Math.sin(yaw)*.055,y,z-Math.cos(yaw)*.055]);
    backing.rotation.y=yaw;root.add(backing);
    const pole=box(.13,y-.25,.13,metal,[x-Math.sin(yaw)*.085,(y-.25)*.5,z-Math.cos(yaw)*.085]);
    root.add(pole);
    colliders.push({minX:pole.position.x-.075,maxX:pole.position.x+.075,minZ:pole.position.z-.075,maxZ:pole.position.z+.075,
      minY:0,maxY:y+.1,tag:id+'-post'});
  }
  sign('chester-woods-ferry-wayfinding','STATE PARK ←\nWOODS FERRY ROAD',-103.25,2.26,79.15,.10,2.68,.90);
  sign('chester-state-park-entrance','CHESTER STATE PARK\nLAKE TRAILHEAD',-123.4,2.15,89.05,Math.PI,3.64,1.09);
  return {root,grounds,colliders,roads:[CHESTER_PARK_ACCESS],gate:CHESTER_PARK_GATE,
    buildings:[],zones:[{x:CHESTER_PARK_GATE.x,z:CHESTER_PARK_GATE.z,r:4,label:'Chester State Park trailhead'}]};
}
