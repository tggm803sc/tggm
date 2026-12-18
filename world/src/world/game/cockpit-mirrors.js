import * as THREE from 'three';

const SIDES=['rear','left','right'];
const desktop=Object.freeze({slots:SIDES,width:256,height:80,interval:1/30,far:110});
const low=Object.freeze({slots:['rear'],width:128,height:40,interval:1/4,far:46});
export function cockpitMirrorPlan(settings,adaptiveScale=1){
 return settings?.mobile||settings?.detail==='low'||adaptiveScale<.72?low:desktop;
}

export function identifyCockpitMirror(mesh,side){
 if(!SIDES.includes(side))throw new Error('Invalid cockpit mirror side');
 mesh.userData.cockpitMirror=side;
 return mesh;
}

/** Live rear rendering using dedicated per-face viewpoints, never screen
 * readback. The in-cab driver owns the only resources, not each parked car.
 * The rear-only mobile tier leaves real environment glass on the wings. */
export function createCockpitMirrors(renderer,scene){
 const camera=new THREE.PerspectiveCamera(25,1,.09,110);
 const anchor=new THREE.Vector3(),forward=new THREE.Vector3(),target=new THREE.Vector3();
 const transform=new THREE.Quaternion();
 let activeVehicle=null, plan=null, slots=[], next=0, elapsed=0;
 let rendered=0, faulted=false, inset=null, insetDraws=0;
 const size=new THREE.Vector2(),viewport=new THREE.Vector4(),scissor=new THREE.Vector4();
 const dispose=()=>{
  for(const slot of slots){
   if(slot.mesh.material===slot.material)slot.mesh.material=slot.original;
   slot.material.dispose();slot.target?.dispose();
  }
  if(inset){inset.mesh.geometry.dispose();inset.mesh.material.dispose();inset=null;}
  slots=[];activeVehicle=null;plan=null;next=0;elapsed=0;faulted=false;
 };
 function prepare(vehicle,quality){
  dispose();activeVehicle=vehicle;plan=quality;
  vehicle.traverse(mesh=>{
   const side=mesh.userData.cockpitMirror;
   if(!mesh.isMesh||!plan.slots.includes(side)||slots.some(slot=>slot.side===side))return;
   slots.push({side,mesh,original:mesh.material, target:null,
    material:new THREE.MeshBasicMaterial({color:'#e3e9eb'})});
  });
 }
 function update({vehicle,active,delta=0,settings,adaptiveScale}={}){
  if(!vehicle||!active||!renderer?.getRenderTarget||!renderer?.setRenderTarget||renderer?.getContext?.()?.isContextLost?.()){
   if(activeVehicle)dispose();
   return false;
  }
  const quality=cockpitMirrorPlan(settings,adaptiveScale);
  if(vehicle!==activeVehicle||quality!==plan)prepare(vehicle,quality);
  if(!slots.length||faulted)return false;
  elapsed+=Math.min(.12,Math.max(0,Number(delta)||0));
  if(elapsed<plan.interval)return false;
  elapsed%=plan.interval;
  const slot=slots[next++%slots.length];
  if(!slot.target){
   slot.target=new THREE.WebGLRenderTarget(plan.width,plan.height);
   slot.target.texture.name='cockpit-reflection-'+slot.side;
   slot.target.texture.generateMipmaps=false;
   // The mirrors present the real rear scene with horizontal parity flipped.
   slot.target.texture.repeat.x=-1;
   slot.target.texture.offset.x=1;
   slot.material.map=slot.target.texture;
   slot.material.needsUpdate=true;
  }
  const {side,mesh}=slot;
  mesh.getWorldPosition(anchor);
  vehicle.getWorldQuaternion(transform);
  const wing=side==='left'?-1:side==='right'?1:0;
  // Carefully aimed wide-angle wing mirrors offset to each lane; rearview
  // points down the car's center line. All use the actual current world pose.
  forward.set(wing*.27,-.09,-1).normalize().applyQuaternion(transform);
  camera.position.copy(anchor);
  camera.up.set(0,1,0);
  camera.aspect=plan.width/plan.height;camera.fov=side==='rear'?18:27;
  camera.far=plan.far;camera.updateProjectionMatrix();
  camera.lookAt(target.copy(anchor).add(forward));
  const previous={target:renderer.getRenderTarget(),face:renderer.getActiveCubeFace?.(),mip:renderer.getActiveMipmapLevel?.(),
   visible:vehicle.visible,autoClear:renderer.autoClear,shadowAuto:renderer.shadowMap?.autoUpdate,shadowNeeds:renderer.shadowMap?.needsUpdate};
  try{
   // No self-reflection recursion or shadow redraw in an auxiliary view.
   // This only hides the local vehicle for the offscreen draw.
   vehicle.visible=false;renderer.autoClear=true;
   if(renderer.shadowMap){renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false;}
   renderer.setRenderTarget(slot.target);
   renderer.render(scene,camera);
   mesh.material=slot.material;
   rendered++;
   return true;
  }catch{
   // Recover transparently with the original glass if the context/target fails.
   for(const row of slots){
    row.mesh.material=row.original;
    row.material.map=null;
    row.target?.dispose();row.target=null;
   }
   faulted=true;
   return false;
  }finally{
   vehicle.visible=previous.visible;
   renderer.autoClear=previous.autoClear;
   if(renderer.shadowMap){renderer.shadowMap.autoUpdate=previous.shadowAuto;renderer.shadowMap.needsUpdate=previous.shadowNeeds;}
   try{renderer.setRenderTarget(previous.target,previous.face,previous.mip);}catch{faulted=true;}
  }
 }
 /** The narrow Horizon eye sits ahead of its mirror housing. Present the
  * same existing rear texture in a small, text-free console-height inset;
  * this adds one quad after post, not another world render or GPU readback. */
 function drawPortraitInset(enabled){
  const rear=slots.find(slot=>slot.side==='rear'&&slot.target);
  if(!enabled||!rear||faulted||renderer.getRenderTarget()||renderer.getContext?.()?.isContextLost?.())return false;
  if(!renderer.getSize||!renderer.getViewport||!renderer.getScissor)return false;
  if(!inset){
   const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
   camera.position.z=1;
   const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({
    map:rear.target.texture,depthTest:false,depthWrite:false,
   }));
   scene.add(mesh);inset={scene,camera,mesh};
  }
  const {x:w,y:h}=renderer.getSize(size);
  const width=Math.round(Math.min(122,w*.30)),height=Math.round(width*.3125);
  if(width<32||height<10)return false;
  const x=Math.round((w-width)/2),y=Math.round(h*.175);
  const wasClear=renderer.autoClear,wasScissor=renderer.getScissorTest();
  renderer.getViewport(viewport);renderer.getScissor(scissor);
  try{
   renderer.autoClear=false;
   renderer.setScissorTest(false);
   renderer.setViewport(x,y,width,height);
   renderer.render(inset.scene,inset.camera);
   insetDraws++;return true;
  }catch{return false;}
  finally{
   renderer.autoClear=wasClear;
   renderer.setViewport(viewport);
   renderer.setScissor(scissor);
   renderer.setScissorTest(wasScissor);
  }
 }
 /** On-demand read-only test receipt. Normal driving never reads GPU pixels. */
 function debugPixels(){
  if(!renderer.readRenderTargetPixels||faulted||renderer.getContext?.()?.isContextLost?.())return [];
  return slots.filter(slot=>slot.target).map(({side,target})=>{
   const data=new Uint8Array(target.width*target.height*4);
   renderer.readRenderTargetPixels(target,0,0,target.width,target.height,data);
   let hash=2166136261,min=255,max=0;
   for(let i=0;i<data.length;i+=4){
    const luma=(data[i]+data[i+1]+data[i+2])/3;
    min=Math.min(min,luma);max=Math.max(max,luma);
    for(let c=0;c<3;c++)hash=Math.imul(hash^data[i+c],16777619);
   }
   return {side,hash:hash>>>0,contrast:Math.round(max-min)};
  });
 }
 return {update,dispose,drawPortraitInset,debugPixels,snapshot:()=>({active:!!activeVehicle,targets:slots.filter(slot=>slot.target).map(({side})=>side),rendered,faulted,insetDraws})};
}
