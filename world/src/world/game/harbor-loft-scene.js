import * as THREE from 'three';
import { box, material, signBoard } from './meshes.js';

export const HARBOR_LOFT_SCENE = 'scene-property-harbor-row-loft';
export const HARBOR_LOFT_DOOR = Object.freeze({x:-62.8,z:617.1,y:.06,heading:0,radius:1.45});
export const HARBOR_LOFT_LABEL = 'Harbor Row Loft';

/** A small fictional Rock Hill property frontage, off the fuel traffic lane. */
export function mountHarborLoftDoor(scene) {
  if(!scene?.root || !Array.isArray(scene.colliders))return null;
  const group=new THREE.Group();
  group.name='harbor-row-loft-frontage';
  const brick=material('#593d3a',{roughness:.9});
  const trim=material('#c89960',{roughness:.76});
  const glass=material('#344c53',{roughness:.38,emissive:'#8f6446',emissiveIntensity:.16});
  const dark=material('#28303c',{roughness:.82});
  group.add(box(5.2,3.2,3.4,brick,[-62.8,1.67,620.55]));
  group.add(box(5.42,.24,3.62,dark,[-62.8,3.24,620.55]));
  group.add(box(1.06,2.04,.07,dark,[-62.8,1.09,618.79]));
  group.add(box(.048,.19,.064,trim,[-62.42,1.03,618.74]));
  for(const x of [-64.3,-61.3])group.add(box(.95,.78,.07,glass,[x,1.68,618.79]));
  const plate=signBoard(HARBOR_LOFT_LABEL,'Private residence · Rock Hill',{width:3.75,height:.68,color:'#d9a970'});
  plate.position.set(-62.8,2.63,618.66);
  plate.rotation.y=Math.PI;
  group.add(plate);
  scene.colliders.push({minX:-65.4,maxX:-60.2,minZ:618.85,maxZ:622.25,minY:0,maxY:3.31,tag:'harbor-row-loft-frontage'});
  scene.root.add(group);
  return group;
}
