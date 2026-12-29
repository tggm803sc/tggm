/** Author-owned shell updates only. The current scene, materials, actor/door
 * controls, original furniture and external root identities remain live.
 * The paused editor must validate all furniture/actors and refresh its
 * collision/surface/weather indices around this reversible transaction. */
import {livingStructurePlan,validateLivingStructureChange,livingPresetForMinX,readLivingStructure} from '../life/family-living-structure.js';
import {buildFamilyStreetGroundGeometry} from './chester.js';
import {originalBuildSurfaceMaterial} from './tgg-room-surfaces.js';
import {buildFamilyHome} from './family-home.js';
import {blockedByCapsule,moveCapsule} from './foot-physics.js';
import {availableFurnitureSeat} from './furniture-seating.js';
import {validateRoom,FAMILY_BUILD_UNIT,footprint,furnitureIsSolid} from '../life/furniture-room.js';

function owned(root){
 const entries=new Map();
 root.traverse(mesh=>{
  if(!mesh.isMesh||mesh.userData.familyLivingOwner==='wing-street-ground')return;
  const pos=mesh.geometry.getAttribute('position');
  const ranges=mesh.userData.familyLivingRanges??(mesh.userData.familyLivingOwner?
   [{id:mesh.userData.familyLivingOwner,start:0,count:pos.count,whole:true}]:[]);
  for(const r of ranges){
   if(entries.has(r.id)||r.start<0||r.count<1||r.start+r.count>pos.count)throw Error('Invalid living structural owner '+r.id);
   entries.set(r.id,{mesh,...r});
  }
 });
 return entries;
}
function geometryPatch(root,targetRoot,scene){
 const old=owned(root),next=owned(targetRoot),changes=[];
 if(old.size!==next.size||!old.size)throw Error('Living shell ownership mismatch');
 for(const [id,dst] of old){
  const src=next.get(id);
  if(!src||src.count!==dst.count||!!src.whole!==!!dst.whole)throw Error('Living shell topology mismatch '+id);
  if(dst.whole){
   // Only known unbatched shell pieces; preserve the material (and any
   // selected swatch). AO map is the scene-owned room contact bake.
   if(!['wing-floor','wing-subfloor','wing-ceiling'].includes(id)||dst.mesh.parent!==root||src.mesh.parent!==targetRoot)
    throw Error('Unsupported unbatched structural owner '+id);
   const m=dst.mesh,s=src.mesh,prior=m.geometry,after=s.geometry.clone();
   const beforeP=m.position.clone(),afterP=s.position.clone();
   const material=originalBuildSurfaceMaterial(scene,m);
   const oldAo=material.aoMap,afterAo=id==='wing-floor'?s.material.aoMap?.clone():oldAo;
   if(id==='wing-floor'&&!afterAo)throw Error('Missing contact floor map');
   changes.push({apply(){m.geometry=after;m.position.copy(afterP);if(id==='wing-floor'){material.aoMap=afterAo;afterAo.needsUpdate=true;}},
    undo(){m.geometry=prior;m.position.copy(beforeP);if(id==='wing-floor')material.aoMap=oldAo;},
    finish(applied){(applied?prior:after).dispose();if(id==='wing-floor')(applied?oldAo:afterAo)?.dispose();}});
  }else{
   const g=dst.mesh.geometry,sg=src.mesh.geometry;
   for(const attr of ['position','normal','uv']){
    const a=g.getAttribute(attr),b=sg.getAttribute(attr);
    if(!a||!b||a.itemSize!==b.itemSize)throw Error('Invalid structural attribute '+id);
    const start=dst.start*a.itemSize,count=dst.count*a.itemSize,source=src.start*b.itemSize;
    const before=a.array.slice(start,start+count),after=b.array.slice(source,source+count);
    changes.push({apply(){a.array.set(after,start);a.needsUpdate=true;},undo(){a.array.set(before,start);a.needsUpdate=true;}});
   }
  }
 }
 const bounds=()=>{for(const mesh of new Set([...old.values()].map(row=>row.mesh))){mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();mesh.updateMatrixWorld(true);}};
 return {changes,bounds,ownerCount:old.size};
}
function metadataPatch(scene,template){
 const home=scene.home??scene,changes=[],seen=new Set();
 const record=(row,source,keys)=>{
  if(!row||!source)throw Error('Living shell metadata missing');
  if(seen.has(row))return;seen.add(row);
  const prior=Object.fromEntries(keys.map(k=>[k,row[k]])),next=Object.fromEntries(keys.map(k=>[k,source[k]]));
  if(keys.some(k=>!Number.isFinite(next[k])))throw Error('Invalid living shell metadata');
  changes.push({apply(){Object.assign(row,next);},undo(){Object.assign(row,prior);}});
 };
 for(const target of new Set([home,scene])){
  for(const source of template.colliders.filter(c=>c.familyLivingOwner)){
   const rows=target.colliders?.filter(c=>c.familyLivingOwner===source.familyLivingOwner);
   if(rows?.length!==1)throw Error('Living structural collider mismatch');
   record(rows[0],source,['minX','maxX']);
  }
  for(const tag of ['living','continuous-living-wing-floor'])record(target.grounds?.find(r=>r.tag===tag),template.grounds.find(r=>r.tag===tag),['minX','maxX']);
  record(target.rooms?.find(r=>r.id==='living'),template.rooms.find(r=>r.id==='living'),['minX','maxX']);
  record(target.weatherExclusions?.find(r=>r.tag==='family-living-wing'||r.id==='family-living-wing'),
   template.weatherExclusions.find(r=>r.tag==='family-living-wing'||r.id==='family-living-wing'),['minX','maxX']);
  record(target.map?.buildings?.find(r=>r.label==='Living room addition'),template.map.buildings.find(r=>r.label==='Living room addition'),['x','w']);
 }
 record(home.bounds,template.bounds,['minX']);
 if(scene.homeBounds)record(scene.homeBounds,template.bounds,['minX']);
 const plan=template.livingStructure,previous=home.livingStructure;
 changes.push({apply(){home.livingStructure=scene.livingStructure=plan;},undo(){home.livingStructure=scene.livingStructure=previous;}});
 return changes;
}
/** Prepare without mutating anything. `template` is a detached buildFamilyHome
 * of the target preset with identical graphics settings and no threshold view.
 * `guard` gives house-local player/family/portable footprints; callers also
 * validate existing authored fixture/seat designs against target colliders. */
export function prepareFamilyLivingStructurePatch(scene,template,guard={}){
 if(!template?.livingStructure?.id)throw Error('Missing detached authored living preset');
 const plan=livingStructurePlan(template.livingStructure.id);
 const checked=validateLivingStructureChange(plan.id,guard);
 if(!checked.ok)return checked;
 const home=scene.home??scene;
 if(!home.root||!home.livingStructure||!template.root)throw Error('Living shell missing');
 const {changes,bounds,ownerCount}=geometryPatch(home.root,template.root,scene);
 changes.push(...metadataPatch(scene,template));
 // Connected Chester street ground remains one mesh/material/draw.
 const ground=(scene.street?.root??home.root).getObjectByName('chester-continuous-ground');
 if(ground){
  if(ground.userData.familyLivingOwner!=='wing-street-ground')throw Error('Living street ground ownership mismatch');
  const before=ground.geometry,after=buildFamilyStreetGroundGeometry(plan.wing);
  changes.push({apply(){ground.geometry=after;},undo(){ground.geometry=before;},finish(applied){(applied?before:after).dispose();}});
 }else if(scene.connectedChester)throw Error('Living street ground missing');
 let applied=false,closed=false;
 const swap=mode=>{
  if(closed)throw Error('Living patch already closed');
  if(applied===mode)return;
  const order=mode?changes:[...changes].reverse();
  const done=[];
  try{for(const c of order){c[mode?'apply':'undo']();done.push(c);}bounds();applied=mode;}
  catch(error){for(const c of done.reverse())c[mode?'undo':'apply']();bounds();throw error;}
 };
 return {ok:true,plan,ownerCount,apply(){swap(true);},undo(){swap(false);},
  finish(){if(closed)return;closed=true;for(const c of changes)c.finish?.(applied);}};
}

/** Detached template is never mounted or rendered. Never dispose its texture
 * maps: procedural/shared cache entries can also belong to the existing live
 * house. Drop the detached root after copying its owned geometry/AO; all
 * unreferenced CPU textures then become ordinary GC candidates. Dispose only
 * detached geometry/material resources not also referenced in the live scene. */
export function disposeDetachedLivingTemplate(template,scene){
 const live=new Set(),disposed=new Set();
 const resources=node=>[node.geometry,...(Array.isArray(node.material)?node.material:node.material?[node.material]:[])].filter(Boolean);
 scene.root.traverse(n=>resources(n).forEach(r=>live.add(r)));
 template.root.traverse(n=>resources(n).forEach(r=>{if(!live.has(r)&&!disposed.has(r)){r.dispose?.();disposed.add(r);}}));
}
function reachableWing(colliders,minX){
 // Bounded, connected capsule route from the original hall opening to the
 // new wing, not a coarse endpoint teleport. Every adjacent step uses the
 // ordinary swept foot solver and the actual candidate collision rectangles.
 const start={x:-1.6,z:4.24,y:.03},step=.10;
 if(blockedByCapsule(colliders,start.x,start.z,start.y))return false;
 const seen=new Set(['0:0']),queue=[[0,0]];
 for(let n=0;n<queue.length&&n<5000;n++){
  const [ix,iz]=queue[n],p={x:start.x+ix*step,z:start.z+iz*step,y:.03};
  if(p.x<=minX+1.05&&p.x>=minX+.65&&p.z>=4.2&&p.z<=6.4)return true;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const nx=ix+dx,nz=iz+dz,key=nx+':'+nz;
   if(seen.has(key))continue;seen.add(key);
   const x=start.x+nx*step,z=start.z+nz*step;
   if(x<minX+.42||x>2.55||z<3.99||z>6.55||blockedByCapsule(colliders,x,z,p.y))continue;
   const at=moveCapsule(p,x-p.x,z-p.z,colliders);
   if(!at.blocked&&Math.hypot(at.x-x,at.z-z)<1e-5)queue.push([nx,nz]);
  }
 }
 return false;
}
const fail=reason=>({ok:false,reason});
/** Native editor convenience: receives house-local authoritative current
 * colliders/actors/placed footprints and actual authored seat metadata, not
 * a fabricated replacement layout. Returns prepared reversible transaction;
 * caller owns pause, persistence and surface-index refresh. No game mutation
 * occurs until applyPreparedLivingWidth(prepared). */
export function prepareLivingWidth(scene,width,{settings,player,occupied=[],placedColliders=[],colliders=null,seats=null,furnitureRoom=null}={}){
 const id=typeof width==='number'?livingPresetForMinX(width):width;
 if(!id||!settings||!player||!Number.isFinite(player.x)||!Number.isFinite(player.z))return fail('Missing valid authored width, active graphics settings or Jordan position.');
 let plan;
 try{plan=livingStructurePlan(id);}catch{return fail('Invalid authored width.');}
 const placements=[...placedColliders,...(furnitureRoom?.items??[]).map(footprint)];
 const guard={player,occupied,placements};
 const checked=validateLivingStructureChange(id,guard);
 if(!checked.ok)return checked;
 if(readLivingStructure(scene).id===id)return {ok:true,plan,ownerCount:0,apply(){},undo(){},finish(){}};
 let template;
 try{
  template=buildFamilyHome({settings,includeThresholdView:false,livingPreset:id});
  const changed=new Map(template.colliders.filter(c=>c.familyLivingOwner).map(c=>[c.familyLivingOwner,c]));
  const current=colliders??template.colliders;
  const candidate=current.map(c=>c.familyLivingOwner&&changed.has(c.familyLivingOwner)?
    {...c,minX:changed.get(c.familyLivingOwner).minX,maxX:changed.get(c.familyLivingOwner).maxX}:c);
  const solidPlacements=[...placedColliders,...(furnitureRoom?.items??[]).filter(furnitureIsSolid).map(footprint)];
  for(const p of solidPlacements)if(!candidate.some(c=>c.tag===p.tag&&c.minX===p.minX&&c.minZ===p.minZ))candidate.push(p);
  if(!reachableWing(candidate,plan.wing.minX))return fail('Keep an ordinary walking route from the hall to the expanded living room.');
  const actualSeats=seats??template.furnitureSeats;
  const couchSeats=actualSeats.filter(s=>s.id==='home-sofa-left'||s.id==='home-sofa-right');
  if(couchSeats.length!==2||couchSeats.some(s=>availableFurnitureSeat([s],{x:s.approachX,z:s.approachZ,y:.03},candidate)?.id!==s.id))
   return fail('Keep both existing sectional seat approaches clear.');
  if(furnitureRoom){
   const ownedTags=new Set(furnitureRoom.items.map(i=>footprint(i).tag));
   const roomCheck=validateRoom(furnitureRoom,{unit:FAMILY_BUILD_UNIT,livingMinX:plan.wing.minX,
    colliders:candidate.filter(c=>!ownedTags.has(c.tag)),player});
   if(!roomCheck.ok)return roomCheck;
  }
  return prepareFamilyLivingStructurePatch(scene,template,guard);
 }catch(error){return fail('Could not prepare living shell: '+error.message);}
 finally{if(template)disposeDetachedLivingTemplate(template,scene);}
}
export function applyPreparedLivingWidth(prepared){
 if(!prepared?.ok)throw Error('Living width was not validated');
 prepared.apply();return prepared.plan;
}
