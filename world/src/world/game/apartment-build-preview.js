import * as THREE from 'three';
import { BUILD_ZONE, footprint } from '../life/furniture-room.js';
import { buildApartmentFurnitureMeshes } from './apartment-furniture.js';

const centerX=(BUILD_ZONE.minX+BUILD_ZONE.maxX)/2;
const centerZ=(BUILD_ZONE.minZ+BUILD_ZONE.maxZ)/2;

/** Presentation only. It never changes the scene's colliders, seats, or save. */
export function createApartmentBuildPreview(scene,dispose){
 const ceiling=scene.root.getObjectByName('apartment-ceiling-unit-2b');
 const owned=scene.playerFurniture?.group;
 const ceilingVisible=ceiling?.visible, ownedVisible=owned?.visible;
 if(ceiling)ceiling.visible=false;
 if(owned)owned.visible=false;
 const preview=new THREE.Group();preview.name='apartment-2b-build-preview';
 scene.root.add(preview);
 let draftMeshes=null,lastDraft=null,ghost=null,lastCandidate=null,closed=false;
 const zone=new THREE.BufferGeometry().setFromPoints([
  new THREE.Vector3(BUILD_ZONE.minX,.019,BUILD_ZONE.minZ),
  new THREE.Vector3(BUILD_ZONE.maxX,.019,BUILD_ZONE.minZ),
  new THREE.Vector3(BUILD_ZONE.maxX,.019,BUILD_ZONE.maxZ),
  new THREE.Vector3(BUILD_ZONE.minX,.019,BUILD_ZONE.maxZ),
 ]);
 const corners=new THREE.LineLoop(zone,new THREE.LineBasicMaterial({color:0xe8c67b}));
 preview.add(corners);
 function remove(node){ if(node){preview.remove(node);dispose(node);} }
 function render({room,candidate,valid,selected}){
  if(closed)return;
  const items=room.items.filter(item=>item.id!==selected);
  const key=JSON.stringify(items);
  if(key!==lastDraft){remove(draftMeshes);draftMeshes=buildApartmentFurnitureMeshes(items);preview.add(draftMeshes);lastDraft=key;}
  const candidateKey=candidate?JSON.stringify([candidate,valid]):null;
  if(candidateKey===lastCandidate)return;
  lastCandidate=candidateKey;
  remove(ghost);ghost=null;
  if(!candidate)return;
  const p=footprint(candidate);
  if(!p)return;
  const w=p.maxX-p.minX,d=p.maxZ-p.minZ;
  ghost=buildApartmentFurnitureMeshes([candidate]);
  ghost.name='apartment-2b-placement-model';
  const marker=new THREE.Mesh(new THREE.BoxGeometry(w+.055,.045,d+.055),new THREE.MeshBasicMaterial({
   color:valid?0x30e0a1:0xff6377,transparent:true,opacity:.82,depthWrite:false,
  }));
  marker.name='apartment-2b-placement-footprint';
  marker.position.set((p.minX+p.maxX)/2,.043,(p.minZ+p.maxZ)/2);
  ghost.add(marker);
  preview.add(ghost);
 }
 function show(camera){
  camera.position.set(centerX+3.7,8.9,centerZ+5.2);
  camera.lookAt(centerX,.25,centerZ);
 }
 function close(){
  if(closed)return;
  closed=true;scene.root.remove(preview);dispose(preview);
  if(ceiling)ceiling.visible=ceilingVisible;
  if(owned)owned.visible=ownedVisible;
 }
 return {render,show,close};
}
