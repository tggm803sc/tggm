import * as THREE from 'three';
import { box, material } from './meshes.js';
import { FURNITURE_CATALOG, footprint, furnitureSlots, readRoom, ownsBuildZone, validateRoom } from '../life/furniture-room.js';

/** Mount only owned, validated catalog furniture. The scene owns the mesh
 * lifetime and the walking solver reads the same generated footprints. */
export function refreshApartmentFurniture(scene,save,dispose){
 if(!scene?.root)return;
 const old=scene.playerFurniture;
 const base=scene.colliders.filter(b=>!b.tag?.startsWith('bought:'));
 const room=ownsBuildZone(save)?readRoom(save):{items:[]};
 const checked=validateRoom({format:'tgg.room-blueprint.v1',unit:'2b',items:room.items},{colliders:base});
 const items=checked.ok?checked.room.items:[];
 const key=JSON.stringify(items);
 if(old?.key===key)return;
 if(old){scene.root.remove(old.group);dispose?.(old.group);}
 const group=new THREE.Group();group.name='player-furniture-2b';
 for(const item of items){
  const c=FURNITURE_CATALOG.find(x=>x.id===item.catalogId);
  const node=new THREE.Group();node.name='bought:'+item.id;
  node.position.set(item.x,0,item.z);node.rotation.y=item.rotation*Math.PI/180;
  const fabric=material(c.color,{roughness:0.86});
  const legs=material('#34363a',{roughness:0.65});
  const top=c.seatY||c.h;
  node.add(box(c.w,0.15,c.d,fabric,[0,top-0.075,0]));
  for(const x of [-c.w*0.38,c.w*0.38])for(const z of [-c.d*0.38,c.d*0.38])
   node.add(box(0.065,top-0.15,0.065,legs,[x,(top-0.15)/2,z]));
  if(c.seatY&&c.h>top+0.1)node.add(box(c.w,c.h-top,0.15,fabric,[0,(c.h+top)/2,-c.d/2+0.075]));
  group.add(node);
 }
 scene.root.add(group);
 scene.colliders.splice(0,scene.colliders.length,...base,...items.map(footprint));
 const fixed=(scene.furnitureSeats||[]).filter(s=>!s.id.startsWith('bought:'));
 scene.furnitureSeats=[...fixed,...furnitureSlots({items})];
 scene.playerFurniture={key,group};
}
