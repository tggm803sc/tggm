import * as THREE from 'three';
import {createHomeBuilderMap} from './home-builder-map.js';
import {createTggCatalogVisual} from './tgg-build-objects.js';
export function createHomeBuilderPreview(session,catalog){
 const group=new THREE.Group(),defs=new Map(catalog.map(d=>[d.id,d]));
 group.name='TGG Home Builder Preview';
 let map=null, furniture=null, selected=null;
 function clear(){map?.dispose();if(furniture){furniture.traverse(o=>{o.geometry?.dispose();for(const m of [].concat(o.material||[]))m.dispose();});furniture.removeFromParent();}}
 function refresh(){
  const draft=session.snapshot();
  clear();
  map=createHomeBuilderMap(draft.rooms.map(r=>({...r,floor:draft.surfaces.find(s=>s.roomId===r.id&&s.surface==='floor')?.color??r.floor??0x777777})));
  group.add(map.group);if(!map.select(selected))selected=null;
  furniture=new THREE.Group();group.add(furniture);
  for(const item of draft.furniture){
   const def=defs.get(item.catalogId);if(!def)continue;
   const mesh=createTggCatalogVisual(def);if(!mesh)continue;
   mesh.position.set(item.x,0,item.z);mesh.rotation.y=item.rotation*Math.PI/180;mesh.userData.placementId=item.id;furniture.add(mesh);
  }
 }
 function apply(method,...args){const result=session[method](...args);if(result!==false&&result?.ok!==false)refresh();return result;}
 refresh();
 return {group,refresh,apply,pick(raycaster){selected=map.pick(raycaster);return selected;},select(id){if(!map.select(id))return false;selected=id;return true;},dispose(){clear();group.removeFromParent();}};
}
