import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadPlayerIdentity, PLAYER_IDENTITY_MOBILE } from './player-identity.js';
import { applyStarterWardrobe } from './player-wardrobe.js';

// One generic CC0 visitor, not Jordan's saved avatar.
export const COURTHOUSE_VISITOR_RANGE=8;
export const COURTHOUSE_VISITOR_MAX_TRIANGLES=45000;
export const COURTHOUSE_VISITOR_MAX_MESHES=8;
export const COURTHOUSE_VISITOR_OUTFIT=Object.freeze({top:'#b58a65',bottom:'#46515a',shoes:'#403a35'});
export const loadCourthouseVisitor=()=>loadPlayerIdentity({mobile:true});

export function createCourthouseVisitor(resource) {
  if(resource?.entry?.file!==PLAYER_IDENTITY_MOBILE.file || !resource.roleClip?.('walk') || !resource.roleClip?.('idle'))throw new Error('mobile visitor rig and clips required');
  const model=cloneSkinned(resource.scene);
  model.name='courthouse-visitor-licensed-mobile';
  model.scale.setScalar(resource.scale||1);
  let triangles=0,meshes=0; const skeletons=new Set();
  model.traverse(node=>{
    if(!node.isMesh)return;
    meshes++;
    triangles+=(node.geometry.index?.count??node.geometry.attributes.position.count)/3;
    node.castShadow=false;
    if(node.isSkinnedMesh)skeletons.add(node.skeleton);
  });
  if(!skeletons.size||triangles>COURTHOUSE_VISITOR_MAX_TRIANGLES||meshes>COURTHOUSE_VISITOR_MAX_MESHES){
    skeletons.forEach(s=>s.dispose());throw new Error('visitor render budget exceeded');
  }
  const materials=applyStarterWardrobe(model,COURTHOUSE_VISITOR_OUTFIT);
  const mixer=new THREE.AnimationMixer(model);
  const actions={walk:mixer.clipAction(resource.roleClip('walk')),idle:mixer.clipAction(resource.roleClip('idle'))};
  let role='idle',disposed=false;
  actions.idle.play();
  const setRole=next=>{
    if(next===role)return;
    actions[next].reset().play();actions[role].crossFadeTo(actions[next],.18,false);role=next;
  };
  return {model,triangles,meshes,
    update(delta,pose,height){model.position.set(pose.x,height,pose.z);model.rotation.y=pose.heading;
      setRole(pose.moving?'walk':'idle');mixer.update(delta);},
    snapshot:()=>({role,clip:actions[role].getClip().name,clipTime:actions[role].time,triangles,meshes}),
    dispose(){if(disposed)return;disposed=true;model.removeFromParent();mixer.stopAllAction();mixer.uncacheRoot(model);
      skeletons.forEach(s=>s.dispose());materials.forEach(m=>m.dispose());}
  };
}
