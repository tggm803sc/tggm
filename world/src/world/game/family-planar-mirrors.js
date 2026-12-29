/** One bounded genuine planar reflection pass for the existing family mirrors.
 * Projection/oblique near-plane technique follows Three.js Reflector (MIT);
 * no new visible geometry, no duplicate character, no recursive onBeforeRender.
 */
import * as THREE from 'three';

const MIRRORS=Object.freeze([
 {name:'sister-bedroom-mirror-glass',room:'sister-bedroom',normal:[-1,0,0],right:[0,0,1],front:.008,width:.55,height:.89},
 {name:'family-hall-mirror-glass',room:'hall',normal:[1,0,0],right:[0,0,1],front:.01,width:.595,height:.795},
 {name:'family-bathroom-mirror-glass',room:'bathroom',normal:[0,0,1],right:[1,0,0],front:.01,width:.895,height:.795},
 {name:'family-ensuite-mirror-glass',room:'parents-ensuite',normal:[0,0,1],right:[1,0,0],front:.0175,width:.735,height:.705},
]);
export const FAMILY_MIRROR_SPECS=MIRRORS.map(spec=>Object.freeze({...spec,normal:Object.freeze(spec.normal),right:Object.freeze(spec.right)}));
Object.freeze(FAMILY_MIRROR_SPECS);

export function familyMirrorBudget(settings={},frameMs=0){
 const mobile=!!settings.mobile||settings.detail==='low';
 const slow=Number.isFinite(frameMs)&&frameMs>75;
 return {size:mobile?128:256,intervalMs:slow?1000:mobile?450:180,
   near:mobile?3.2:4.0,far:mobile?5.0:6.0,
   readyFrames:8,maxBaseFrameMs:mobile?50:40,maxSubmissionMs:mobile?30:25};
}

/** The ensuite anchor intentionally lives in its existing steel batch. */
export function findFamilyMirrors(root){
 return FAMILY_MIRROR_SPECS.flatMap(spec=>{
  const anchor=root?.getObjectByName(spec.name);
  const mesh=anchor?.isMesh?anchor:anchor?.userData?.mergedInto?root.getObjectByName(anchor.userData.mergedInto):null;
  if(!mesh?.isMesh||!mesh.material?.isMeshStandardMaterial)return [];
  return [{spec,anchor,mesh}];
 });
}

function surfacePose(record){
 const {spec,anchor}=record;
 const rotation=anchor.getWorldQuaternion(new THREE.Quaternion());
 const normal=new THREE.Vector3(...spec.normal).applyQuaternion(rotation).normalize();
 const right=new THREE.Vector3(...spec.right).applyQuaternion(rotation).normalize();
 const up=new THREE.Vector3(0,1,0).applyQuaternion(rotation).normalize();
 return {center:anchor.getWorldPosition(new THREE.Vector3()).addScaledVector(normal,spec.front),
   normal,right,up,width:spec.width,height:spec.height};
}

export function nearestFamilyMirror(records,camera,context,budget){
 if(!context?.enabled||!camera?.isPerspectiveCamera||!context.player||!records.some(r=>r.spec.room===context.roomId))return null;
 camera.updateMatrixWorld(true);
 const eye=camera.getWorldPosition(new THREE.Vector3());
 const player=new THREE.Vector3(context.player.x,context.player.y??0,context.player.z);
 const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 let selected=null,best=Infinity;
 for(const record of records){
  if(record.spec.room!==context.roomId||!record.mesh.visible)continue;
  const pose=surfacePose(record);
  // Player reach is horizontal; the mirror itself must face and be present in
  // the real render camera, not simply be the nearest prop behind a wall.
  const gap=Math.hypot(player.x-pose.center.x,player.z-pose.center.z);
  if(gap>budget.near||eye.distanceTo(pose.center)>budget.near+1.2)continue;
  if(new THREE.Vector3().subVectors(eye,pose.center).dot(pose.normal)<.075)continue;
  if(!frustum.intersectsSphere(new THREE.Sphere(pose.center,Math.hypot(pose.width,pose.height)*.5)))continue;
  if(gap<best){best=gap;selected={record,pose};}
 }
 return selected;
}

/** Reflect the actual camera, preserve its fov/view offset and clip all
 * geometry behind the front mirror plane. Cap the far plane for local room
 * reflections rather than drawing the full connected Chester district. */
export function reflectedFamilyView(camera,pose,virtualCamera,textureMatrix,farRange){
 camera.updateMatrixWorld(true);
 const eye=camera.getWorldPosition(new THREE.Vector3());
 const rotation=camera.getWorldQuaternion(new THREE.Quaternion());
 const normal=pose.normal,point=pose.center;
 const distance=new THREE.Vector3().subVectors(eye,point).dot(normal);
 if(distance<=.075)return false;
 const direction=camera.getWorldDirection(new THREE.Vector3()).reflect(normal);
 virtualCamera.copy(camera,false);
 virtualCamera.position.copy(eye).addScaledVector(normal,-2*distance);
 virtualCamera.up.set(0,1,0).applyQuaternion(rotation).reflect(normal);
 virtualCamera.lookAt(virtualCamera.position.clone().add(direction));
 virtualCamera.far=Math.min(camera.far,distance+farRange);
 if(virtualCamera.far<=virtualCamera.near+.1)return false;
 virtualCamera.updateProjectionMatrix();
 virtualCamera.updateMatrixWorld(true);
 textureMatrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
  .multiply(virtualCamera.projectionMatrix).multiply(virtualCamera.matrixWorldInverse);
 // Clip just in front of the mirror surface. This preserves every other
 // object in shared steel batches and avoids sampling the mirror itself.
 const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,point.clone().addScaledVector(normal,.002))
  .applyMatrix4(virtualCamera.matrixWorldInverse);
 const clip=new THREE.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
 const p=virtualCamera.projectionMatrix.elements;
 const q=new THREE.Vector4((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
 const denominator=clip.dot(q);
 if(Math.abs(denominator)<1e-6)return false;
 clip.multiplyScalar(2/denominator);
 p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1-.001;p[14]=clip.w;
 virtualCamera.projectionMatrixInverse.copy(virtualCamera.projectionMatrix).invert();
 return true;
}

/** Preserve the model's existing material and original frame/edge shading.
 * Only fragments within the exact front plate receive the projected image. */
export function installFamilyMirrorShader(shader,uniforms){
 if(!shader.vertexShader.includes('#include <common>')||!shader.fragmentShader.includes('#include <common>')||
    !shader.vertexShader.includes('#include <project_vertex>')||!shader.fragmentShader.includes('#include <opaque_fragment>'))
  return false;
 Object.assign(shader.uniforms,uniforms);
 shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
 uniform mat4 familyMirrorMatrix;
 varying vec3 familyMirrorWorld;
 varying vec4 familyMirrorProjected;`)
 .replace('#include <project_vertex>',`#include <project_vertex>
 familyMirrorWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
 familyMirrorProjected=familyMirrorMatrix*vec4(familyMirrorWorld,1.0);`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 uniform sampler2D familyMirrorImage;
 uniform vec3 familyMirrorCenter;
 uniform vec3 familyMirrorNormal;
 uniform vec3 familyMirrorRight;
 uniform vec3 familyMirrorUp;
 uniform vec2 familyMirrorHalf;
 varying vec3 familyMirrorWorld;
 varying vec4 familyMirrorProjected;`)
 .replace('#include <opaque_fragment>',`
 vec3 mirrorDelta=familyMirrorWorld-familyMirrorCenter;
 vec2 mirrorUV=familyMirrorProjected.xy/max(familyMirrorProjected.w,0.0001);
 bool mirrorFront=abs(dot(mirrorDelta,familyMirrorNormal))<0.0022;
 bool mirrorBounds=abs(dot(mirrorDelta,familyMirrorRight))<familyMirrorHalf.x &&
                   abs(dot(mirrorDelta,familyMirrorUp))<familyMirrorHalf.y;
 bool mirrorProjection=familyMirrorProjected.w>0.0001 && mirrorUV.x>=0.0 && mirrorUV.x<=1.0 &&
                       mirrorUV.y>=0.0 && mirrorUV.y<=1.0;
 if(mirrorFront && mirrorBounds && mirrorProjection){
   outgoingLight=texture2D(familyMirrorImage,mirrorUV).rgb*0.96+vec3(0.012);
   diffuseColor.a=1.0;
 }
 #include <opaque_fragment>`);
 return true;
}

function reflectiveMaterial(source,pose,target,matrix){
 const material=source.clone();
 const uniforms={
  familyMirrorImage:{value:target.texture},familyMirrorMatrix:{value:matrix},
  familyMirrorCenter:{value:pose.center},familyMirrorNormal:{value:pose.normal},
  familyMirrorRight:{value:pose.right},familyMirrorUp:{value:pose.up},
  familyMirrorHalf:{value:new THREE.Vector2(pose.width/2,pose.height/2)},
 };
 material.onBeforeCompile=(shader,renderer)=>{
  source.onBeforeCompile?.call(source,shader,renderer);
  if(!installFamilyMirrorShader(shader,uniforms))material.userData.familyMirrorUnsupported=true;
 };
 material.customProgramCacheKey=()=>source.customProgramCacheKey()+'|tgg-family-planar-v1';
 return {material,uniforms};
}
function targetFor(size){
 const target=new THREE.WebGLRenderTarget(size,size,{depthBuffer:true,stencilBuffer:false,
  samples:0,type:THREE.UnsignedByteType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});
 target.texture.colorSpace=THREE.LinearSRGBColorSpace;
 target.texture.generateMipmaps=false;
 return target;
}

/** Session-scoped owner for one texture and one reflected camera. Mounting a
 * different mirror, leaving a room, opening Build/Buy or pausing immediately
 * removes its active material. Between update ticks only the real captured
 * image is shown; there is never a second main-world render on every frame. */
export function createFamilyMirrorPass({makeTarget=targetFor,clock=()=>globalThis.performance?.now?.()??Date.now()}={}){
 let root=null,records=[],target=null,active=null,lastAt=-Infinity,failed=false;
 let frames=0,lastDraws=0,lastTriangles=0,lastEye=null,lastPlayerReveal=false,lastCpuSubmissionMs=0;
 let healthyBaseFrames=0,previousReflection=false,cadenceHeld=false,cadenceReason='awaiting-base-cadence';
 const virtualCamera=new THREE.PerspectiveCamera(),matrix=new THREE.Matrix4();
 function deactivate(){
  if(!active)return;
  if(active.record.mesh.material===active.material)active.record.mesh.material=active.source;
  active.material.dispose();active=null;
 }
 function clear(){
  deactivate();target?.dispose();target=null;root=null;records=[];failed=false;lastAt=-Infinity;
  lastEye=null;lastDraws=0;lastTriangles=0;lastPlayerReveal=false;lastCpuSubmissionMs=0;
  healthyBaseFrames=0;previousReflection=false;cadenceHeld=false;cadenceReason='awaiting-base-cadence';
 }
 function update({renderer,scene,camera,context,settings,now=0,frameMs=null}={}){
  if(context?.root&&context.root!==root){clear();root=context.root;records=findFamilyMirrors(root);}
  if(active?.material.userData.familyMirrorUnsupported){failed=true;deactivate();}
  const budget=familyMirrorBudget(settings,frameMs);
  // A rendered interval immediately after our offscreen pass includes its
  // cost. Never count that interval toward healthy *base* cadence. If it
  // stalls, hold reflections for this scene even when the rolling HUD later
  // looks healthy. Null/zero startup/resume samples are not valid evidence.
  const followedReflection=previousReflection;previousReflection=false;
  const measured=Number.isFinite(frameMs)&&frameMs>0;
  if(followedReflection&&measured&&frameMs>budget.maxBaseFrameMs){
   cadenceHeld=true;cadenceReason='reflection-frame-over-budget';
  }
  if(!context?.enabled||!root||failed||cadenceHeld||!renderer?.setRenderTarget||!renderer?.getRenderTarget||!renderer?.render||
      renderer.getContext?.()?.isContextLost?.()){healthyBaseFrames=0;deactivate();return false;}
  const selected=nearestFamilyMirror(records,camera,context,budget);
  if(!selected){healthyBaseFrames=0;cadenceReason='awaiting-base-cadence';deactivate();return false;}
  if(active&&active.record!==selected.record)deactivate();
  if(!measured||frameMs>budget.maxBaseFrameMs){
   healthyBaseFrames=0;cadenceReason=measured?'base-cadence-over-budget':'awaiting-base-cadence';
   deactivate();return false;
  }
  if(!followedReflection)healthyBaseFrames=Math.min(budget.readyFrames,healthyBaseFrames+1);
  // Do not allocate even the first texture or attempt any extra scene draw
  // until the actual current scene has sustained healthy ordinary frames.
  if(healthyBaseFrames<budget.readyFrames){cadenceReason='awaiting-base-cadence';return false;}
  cadenceReason='ready';
  // CPU submission time is not GPU time; retain the original duty-cycle
  // bound as a second guard on top of the measured base cadence.
  const interval=Math.max(budget.intervalMs,lastCpuSubmissionMs*(budget.size===128?8:5));
  if(now-lastAt<interval)return false;
  lastAt=now;
  const {record,pose}=selected;
  if(!reflectedFamilyView(camera,pose,virtualCamera,matrix,budget.far)){deactivate();return false;}
  const previous=active;
  if(previous)record.mesh.material=previous.source;
  let originalTarget,viewport,scissor,scissorTest,autoClear,xr,shadow,originalVisible;
  const character=context.playerMesh,forcePlayer=context.revealPlayer===true&&character?.visible===false;
  let touched=false;
  try{
   if(!target)target=makeTarget(budget.size);
   else if(target.width!==budget.size)target.setSize(budget.size,budget.size);
   originalTarget=renderer.getRenderTarget();
   viewport=renderer.getViewport?.(new THREE.Vector4());
   scissor=renderer.getScissor?.(new THREE.Vector4());
   scissorTest=renderer.getScissorTest?.();autoClear=renderer.autoClear;
   xr=renderer.xr?.enabled;shadow=renderer.shadowMap?.autoUpdate;
   originalVisible=character?.visible;touched=true;
   const priorCalls=renderer.info?.render?.calls??0,priorTris=renderer.info?.render?.triangles??0;
   if(forcePlayer)character.visible=true; // actual same body, visible only in this pass
   if(renderer.xr)renderer.xr.enabled=false;
   if(renderer.shadowMap)renderer.shadowMap.autoUpdate=false;
   renderer.autoClear=true;
   renderer.setRenderTarget(target);
   renderer.setViewport?.(0,0,budget.size,budget.size);
   renderer.setScissorTest?.(false);
   // No active reflective material while writing to the sole shared target.
   // No onBeforeRender hook calls another render, even if other mirrors are in view.
   const started=clock();renderer.render(scene,virtualCamera);
   lastCpuSubmissionMs=Math.max(0,clock()-started);
   lastDraws=(renderer.info?.render?.calls??priorCalls)-priorCalls;
   lastTriangles=(renderer.info?.render?.triangles??priorTris)-priorTris;
   lastEye=virtualCamera.position.toArray();lastPlayerReveal=!!forcePlayer;
   frames++;previousReflection=true;
   if(lastCpuSubmissionMs>budget.maxSubmissionMs){
    // The first costly submission is real work and remains in telemetry.
    // Fail closed to the original static glass, without repeated probes.
    cadenceHeld=true;cadenceReason='reflection-submission-over-budget';healthyBaseFrames=0;
    deactivate();target.dispose();target=null;return false;
   }
   if(previous){
    const u=previous.uniforms;
    u.familyMirrorCenter.value.copy(pose.center);u.familyMirrorNormal.value.copy(pose.normal);
    u.familyMirrorRight.value.copy(pose.right);u.familyMirrorUp.value.copy(pose.up);
    record.mesh.material=previous.material;active=previous;
   }else{
    const source=record.mesh.material,{material,uniforms}=reflectiveMaterial(source,pose,target,matrix);
    record.mesh.material=material;active={record,source,material,uniforms};
   }
   return true;
  }catch(error){
   failed=true;deactivate();return false;
  }finally{
   if(touched){
    if(character)character.visible=originalVisible;
    if(renderer.xr)renderer.xr.enabled=xr;
    if(renderer.shadowMap)renderer.shadowMap.autoUpdate=shadow;
    renderer.autoClear=autoClear;
    try{
     renderer.setRenderTarget(originalTarget);
     if(viewport)renderer.setViewport?.(viewport);
     if(scissor)renderer.setScissor?.(scissor);
     if(scissorTest!=null)renderer.setScissorTest?.(scissorTest);
    }catch{failed=true;deactivate();}
   }
  }
 }
 return {update,clear,snapshot:()=>({active:active?.record.spec.name??null,frames,buffer:target?[target.width,target.height]:null,
  lastDraws,lastTriangles,lastEye,lastPlayerReveal,lastCpuSubmissionMs,failed,mirrors:records.length,
  healthyBaseFrames,cadenceHeld,cadenceReason})};
}
