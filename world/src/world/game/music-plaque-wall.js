import * as THREE from 'three';
import { box, material, signBoard } from './meshes.js';

const sites=Object.freeze({
  'scene-venue-studio-808':{x:-12.58,z:4,y:1.96},
  'scene-storefront-uptown-penthouse':{x:-5.72,z:.35,y:1.96},
});
export function refreshMusicPlaqueWall(scene,sceneId,plaques,dispose) {
  const at=sites[sceneId];
  if(!at||!scene?.root) return;
  const signature=JSON.stringify(plaques.map(({id,trackId,title})=>[id,trackId,title]));
  if(scene.musicPlaques?.signature===signature) return;
  const previous=scene.musicPlaques?.group;
  if(previous){previous.removeFromParent();dispose(previous);}
  const group=new THREE.Group();
  group.name='career-music-plaque-wall';
  group.position.set(at.x,at.y,at.z);
  group.rotation.y=Math.PI/2;
  plaques.forEach(({id,label,color,title},index)=>{
    const x=(index-(plaques.length-1)*.5)*1.05;
    const frame=box(.96,.63,.06,material(color,{metalness:.58,roughness:.34}),[x,0,.012]);
    frame.name='career-music-plaque-'+id;
    const face=signBoard(label.toUpperCase(),title,{width:.86,height:.53,color,background:'#201e26'});
    face.position.set(x,0,.048);
    frame.userData.plaqueTier=id;
    group.add(frame,face);
  });
  scene.root.add(group);
  scene.musicPlaques={group,signature};
}
