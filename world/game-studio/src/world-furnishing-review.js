/** Disposable host for the existing original World scene and Build/Buy
 * editor. No storage, career loading, engine duplication or external API. */
import * as THREE from 'three';
import '../../src/world/ui/game-shell-2027.css';
import {createCareerSave} from '../../src/world/save.js';
import {buildFamilyHome} from '../../src/world/game/family-home.js';
import {makeFurnitureVisual,createApartmentFurnitureGhost} from '../../src/world/game/apartment-furniture.js';
import {finishBuildRoom} from '../../src/world/game/tgg-room-surfaces.js';
import {FAMILY_BUILD_UNIT,buildZone,buildZones,changeRoom} from '../../src/world/life/furniture-room.js';
import {openFurnitureBuild} from '../../src/world/ui/furniture-build.js';
import {mountPromptToWorldDesk} from './prompt-to-world-desk.js';

const unit=FAMILY_BUILD_UNIT;
export async function openDisposableFurnishingReview(onClosed=()=>{}){
 if(document.querySelector('dialog.w-build-buy-dock[open]'))throw new Error('Close the current editor first.');
 let save=createCareerSave({profile:{id:'studio-disposable-review',name:'Studio Review',careerId:'producer',cash:4000}}).save;
 const renderer=new THREE.WebGLRenderer({antialias:true});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
 renderer.setClearColor('#151b29');
 renderer.domElement.className='tgg-studio-review-canvas';
 renderer.domElement.setAttribute('aria-label','Original Family House 3D furnishing preview');
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,150);
 let frame=0,disposed=false,dialog,home,draftGroup,promptGroup,ghost,banner,ghostKey='',draftKey='',currentDraft=null,promptActive=false;
 const zone=buildZone(unit),view={x:-5.5,z:5.1,angle:Math.PI/4,zoom:1,mode:'overhead'};
 const sizes={w:0,h:0};
 function render(){
  frame=0;if(disposed||!dialog)return;
  const canvas=renderer.domElement,rect=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
  if(w!==sizes.w||h!==sizes.h){sizes.w=w;sizes.h=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  const distance=8*view.zoom,y=(view.mode==='free'?5.4:8.5)*view.zoom;
  camera.position.set(view.x+Math.sin(view.angle)*distance,y,view.z+Math.cos(view.angle)*distance);
  camera.lookAt(view.x,.5,view.z);camera.updateMatrixWorld(true);
  renderer.render(scene,camera);
  canvas.dataset.drawCalls=String(renderer.info.render.calls);
  canvas.dataset.promptRendered=promptActive&&promptGroup.children.length&&renderer.info.render.calls>0?'true':'false';
 }
 function schedule(){if(!disposed&&!frame)frame=requestAnimationFrame(render);}
 function disposeNode(root){
  const geos=new Set(),mats=new Set();
  root?.traverse(n=>{if(n.isMesh){if(n.geometry)geos.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])if(m)mats.add(m);}});
  for(const g of geos)g.dispose();for(const m of mats)m.dispose();
 }
 let observer;
 function close(){
  if(disposed)return;disposed=true;
  if(frame)cancelAnimationFrame(frame);observer?.disconnect();
  removeEventListener('resize',schedule);
  disposeNode(scene);renderer.dispose();renderer.forceContextLoss();
  renderer.domElement.remove();onClosed();
 }
 try{
  home=buildFamilyHome({settings:{dynamicLights:0,quality:'low'},includeThresholdView:false});
  home.root.traverse(n=>{if(/^(family-build-ceiling|stackhouse-residential-roof|apartment-ceiling-unit-2b)$/.test(n.name))n.visible=false;});
  scene.add(home.root,new THREE.HemisphereLight(0xe9f4ff,0x817058,2.2));
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(4,12,7);scene.add(sun);
  draftGroup=new THREE.Group();draftGroup.name='studio-disposable-draft';home.root.add(draftGroup);
  promptGroup=new THREE.Group();promptGroup.name='studio-unapplied-prompt-preview';home.root.add(promptGroup);
  function syncDraft(layout){
   const key=JSON.stringify(layout);if(key===draftKey)return;draftKey=key;currentDraft=layout;
   for(const n of [...draftGroup.children]){n.removeFromParent();disposeNode(n);}
   for(const item of layout.items){const model=makeFurnitureVisual(item,unit);if(model)draftGroup.add(model);}
   renderer.domElement.dataset.draftItems=String(layout.items.length);
   if(!promptActive)finishBuildRoom(home,layout.finishes);schedule();
  }
  function syncGhost(preview){
   const key=JSON.stringify(preview?.item??null)+String(preview?.valid);
   if(key===ghostKey)return;ghostKey=key;
   if(ghost){ghost.removeFromParent();disposeNode(ghost);ghost=null;}
   if(preview?.item){ghost=createApartmentFurnitureGhost(preview.item,preview.valid,unit);if(ghost){ghost.visible=!promptActive;home.root.add(ghost);}}
   schedule();
  }
  function showPromptPreview(layout,zoneId){
   if(disposed)return;
   for(const n of [...promptGroup.children]){n.removeFromParent();disposeNode(n);}
   promptActive=!!layout;draftGroup.visible=!promptActive;if(ghost)ghost.visible=!promptActive;
   if(layout){
    for(const item of layout.items){const model=makeFurnitureVisual(item,unit);if(model)promptGroup.add(model);}
    const pocket=buildZones(unit).find(z=>z.id===zoneId);
    if(pocket)changeCamera({x:(pocket.minX+pocket.maxX)/2,z:(pocket.minZ+pocket.maxZ)/2});
   }
   renderer.domElement.dataset.promptPreviewItems=String(layout?.items.length??0);
   renderer.domElement.dataset.promptPreview=promptActive?'unapplied':'none';
   finishBuildRoom(home,(layout||currentDraft)?.finishes);
   if(banner)banner.textContent=promptActive?'GAME STUDIO · UNAPPLIED PROMPT PREVIEW · explicit Apply to editor draft required':'GAME STUDIO · DISPOSABLE 3D REVIEW · no career or project changes';
   schedule();
  }
  function changeCamera(action){
   if(action==='overhead'||action==='free')view.mode=action;
   else if(action==='reset')Object.assign(view,{x:-5.5,z:5.1,angle:Math.PI/4,zoom:1,mode:'overhead'});
   else if(action==='left')view.x=Math.max(zone.minX,view.x-.45);
   else if(action==='right')view.x=Math.min(zone.maxX,view.x+.45);
   else if(action==='up')view.z=Math.max(zone.minZ,view.z-.45);
   else if(action==='down')view.z=Math.min(zone.maxZ,view.z+.45);
   else if(action==='orbit')view.angle+=Math.PI/6;
   else if(action==='in')view.zoom=Math.max(.62,view.zoom-.12);
   else if(action==='out')view.zoom=Math.min(1.25,view.zoom+.12);
   else if(typeof action==='object'&&action){view.x=action.x;view.z=action.z;}
   schedule();
  }
  const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  function projectBuildFloor(x,y){
   const rect=renderer.domElement.getBoundingClientRect();if(!rect.width||!rect.height)return null;
   ndc.set((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2);
   camera.updateMatrixWorld(true);ray.setFromCamera(ndc,camera);
   const {origin,direction}=ray.ray;if(direction.y>=-.002)return null;
   const t=-origin.y/direction.y;return {x:origin.x+t*direction.x,z:origin.z+t*direction.z};
  }
  openFurnitureBuild({save,unit,colliders:home.colliders,projectBuildFloor,onLayout:syncDraft,onPreview:syncGhost,onCamera:changeCamera,
   mountDisposablePromptReview:mountPromptToWorldDesk,onDisposablePromptPreview:showPromptPreview,
   onApply:layout=>{
    const result=changeRoom(save,layout,{unit,colliders:home.colliders});
    if(result.ok)save=result.save;return result; // memory only; discarded on close
   },onClose:close});
  dialog=document.querySelector('dialog.w-build-buy-dock[open]');
  if(!dialog)throw Error('World editor did not open.');
  dialog.classList.add('tgg-studio-disposable-review');
  dialog.setAttribute('aria-label','Disposable Family House Build and Buy review');
  const surface=dialog.querySelector('.w-build-preview-surface');
  surface.append(renderer.domElement);
  banner=document.createElement('p');banner.className='tgg-studio-review-banner';
  banner.textContent='GAME STUDIO · DISPOSABLE 3D REVIEW · no career or project changes';
  renderer.domElement.dataset.promptPreview='none';renderer.domElement.dataset.promptPreviewItems='0';
  surface.append(banner);
  const returnBtn=dialog.querySelector('.w-build-mode-return');returnBtn.textContent='Return to Game Studio (B)';
  const apply=dialog.querySelector('[aria-label="Apply layout"]');apply.setAttribute('aria-label','Apply disposable review');apply.title='Use disposable funds in memory only; close discards this review.';
  const warning=dialog.querySelector('.w-build-checkout [role="alert"]');
  if(warning){
   observer=new MutationObserver(()=>{const msg='Draft has changes. Apply to the disposable review or discard; both return to Game Studio without changing your career.';
    if(!warning.hidden&&warning.textContent!==msg)warning.textContent=msg;});
   observer.observe(warning,{attributes:true,childList:true,subtree:true});
  }
  addEventListener('resize',schedule);schedule();
 }catch(error){if(dialog?.open)dialog.close();else close();throw error;}
}
