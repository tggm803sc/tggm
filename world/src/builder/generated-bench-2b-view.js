import * as THREE from 'three';
import { buildApartments } from '../world/game/apartment-scene.js';
import { availableFurnitureSeat } from '../world/game/furniture-seating.js';
import { animateDoor, solidDoorPanels } from '../world/game/door-system.js';
import { disposeFurnitureModel } from './furniture-image-maker-model.js';
import { apply2BBench, make2BBench, remove2BBench } from './generated-bench-2b.js';

export function mount2BBenchLab(host,readRecipe){
 const form=host.querySelector('[data-2b-controls]'), view=host.querySelector('[data-2b-viewport]');
 const status=host.querySelector('[data-2b-status]'), output=host.querySelector('[data-2b-proof]');
 const apply=host.querySelector('[data-2b-apply]');
 const stage=buildApartments({settings:{dynamicLights:0}});
 // The real ceiling still exists. Hide it only for this disposable top-down camera.
 const ceiling=stage.root.getObjectByName('apartment-ceiling-unit-2b');
 if(ceiling)ceiling.visible=false;
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
 renderer.domElement.style.display='block';renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';
 renderer.domElement.setAttribute('aria-label','Actual Apartment 2B disposable 3D view');
 view.append(renderer.domElement);
 const world=new THREE.Scene();
 world.background=new THREE.Color('#162129');
 const light=new THREE.DirectionalLight('#fff2dd',2.9);light.position.set(12,8,4);
 world.add(new THREE.HemisphereLight('#e4f8ff','#70583f',2.0),light,stage.root);
 const camera=new THREE.PerspectiveCamera(38,1,.07,18);
 let preview=null,bench=null,indicator=null,disposed=false;
 const getPose=()=>({x:form.elements.x.valueAsNumber,z:form.elements.z.valueAsNumber,rotation:Number(form.elements.rotation.value)});
 function frame(pose=getPose()){
  if(disposed)return;
  const entrance=Number.isFinite(pose.x)&&pose.x<9;
  const x=entrance?6.2:12.72,z=entrance?-0.62:6.12;
  camera.position.set(x+2.0,3.85,z-2.9);camera.lookAt(x,.34,z);
  renderer.render(world,camera);
 }
 const observer=new ResizeObserver(()=>{
  if(disposed)return;
  const w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();frame();
 });
 observer.observe(view);
 function clearPreview(){
  if(!preview)return;
  if(preview.node){preview.node.removeFromParent();disposeFurnitureModel(preview.node);}
  if(indicator){indicator.removeFromParent();indicator.geometry.dispose();indicator.material.dispose();indicator=null;}
  preview=null;
 }
 const refresh=()=>{
  clearPreview();
  const pose=getPose();
  preview=make2BBench(readRecipe(),pose,stage);
  if(preview.node){
   const {collider:b,meters,seat}=preview;
   preview.node.traverse(mesh=>{if(mesh.isMesh){mesh.material.transparent=true;mesh.material.opacity=.62;mesh.material.depthWrite=false;}});
   stage.root.add(preview.node);
   const geo=new THREE.BoxGeometry(b.maxX-b.minX,.025,b.maxZ-b.minZ);
   const outline=new THREE.EdgesGeometry(geo);geo.dispose();
   indicator=new THREE.LineSegments(outline,new THREE.LineBasicMaterial({color:preview.ok?0x8dffad:0xff6760,depthTest:false}));
   indicator.position.set(pose.x,.025,pose.z);stage.root.add(indicator);
   output.textContent=meters.join(' × ')+' m (width × depth × height) · '+pose.rotation+'°';
   output.dataset.approach=preview.ok?JSON.stringify([seat.approachX,seat.approachZ]):'';
  }else{output.textContent='No bench preview';output.dataset.approach='';}
  apply.disabled=!preview.ok;
  status.textContent=preview.ok?'Ready: the game’s seating check confirms a usable approach. Apply inside this disposable room.':preview.reason;
  frame(pose);
 };
 form.addEventListener('input',refresh);
 host.querySelector('[data-2b-door]').onclick=()=>{
  // Use an actual closed door's center, snapped onto legal editor grid.
  const entrance=stage.doors.find(x=>x.id==='unit-2b-entrance');
  if(!entrance)return;
  animateDoor(entrance,1,false,2);
  const door=solidDoorPanels([entrance])[0];
  if(!door)return;
  form.elements.x.value=Math.round((door.minX+door.maxX)*2)/4;
  form.elements.z.value=Math.round((door.minZ+door.maxZ)*2)/4;
  refresh();
 };
 host.querySelector('[data-2b-nook]').onclick=()=>{
  form.elements.x.value=12.5;form.elements.z.value=6.75;form.elements.rotation.value=180;
  refresh();
 };
 form.addEventListener('submit',event=>{
  event.preventDefault();
  if(!preview?.ok)return;
  const committed=make2BBench(readRecipe(),getPose(),stage);
  if(!committed.ok)return;
  clearPreview();
  if(bench)remove2BBench(stage,bench);
  if(!apply2BBench(stage,committed))return;
  bench=committed;
  const proof=availableFurnitureSeat(stage.furnitureSeats,{x:bench.seat.approachX,z:bench.seat.approachZ},
   [...stage.colliders,...solidDoorPanels(stage.doors)]);
  status.textContent=proof?.id===bench.seat.id?'Applied in disposable 2B. The actual seating check recognizes the bench and its approach.':'Applied in disposable 2B.';
  output.textContent=bench.meters.join(' × ')+' m (width × depth × height) · '+getPose().rotation+'° · '+bench.node.userData.recipeCommit;
  output.dataset.applied=bench.node.userData.recipeCommit;
  apply.disabled=true;frame();
 });
 host.querySelector('[data-2b-clear]').onclick=()=>{
  clearPreview();if(bench){remove2BBench(stage,bench);bench=null;}
  output.dataset.applied='';refresh();
 };
 const dispose=()=>{
  if(disposed)return;
  disposed=true;observer.disconnect();clearPreview();
  if(bench)remove2BBench(stage,bench);
  const assets=new Set(),materials=new Set(),textures=new Set();
  world.traverse(node=>{
   if(node.geometry)assets.add(node.geometry);
   for(const material of [].concat(node.material||[])){
    for(const val of Object.values(material))if(val?.isTexture)textures.add(val);
    materials.add(material);
   }
  });
  for(const resource of [...assets,...materials,...textures])resource.dispose();
  renderer.dispose();renderer.forceContextLoss();view.replaceChildren();
 };
 window.addEventListener('pagehide',event=>{if(!event.persisted)dispose();},{once:true});
 host.hidden=false;host.querySelector('[data-2b-nook]').click();
 return {refresh};
}
