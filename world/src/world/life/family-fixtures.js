/** Authored fixture sockets, per-career design. V1 mirror-only saves retain
 * their exact shape; V2 adds two physically vetted table layouts. */
import { readSlice, writeSlice } from './life-save.js';
import { blockedByCapsule } from '../game/foot-physics.js';
export const FAMILY_FIXTURE_KEY='familyFixtures';
export const MIRROR_HEIGHTS=Object.freeze({lower:1.45,original:1.60,higher:1.75});
export const FAMILY_COFFEE_OWNER='family-coffee-table';
export const FAMILY_COFFEE_TABLE=Object.freeze({x:-8.15,z:6.40,width:1.20,depth:.60});
export const COFFEE_LAYOUTS=Object.freeze({
 west:Object.freeze({x:FAMILY_COFFEE_TABLE.x,z:FAMILY_COFFEE_TABLE.z}),
 south:Object.freeze({x:-7.55,z:6.68}),
});
export const DEFAULT_FAMILY_FIXTURES=Object.freeze({version:1,mirror:'original'});
export function validateFamilyFixtures(value){
 const valid=value&&typeof value==='object'&&!Array.isArray(value);
 const fields=value?.version===2?['version','mirror','coffeeTable']:['version','mirror'];
 if(!valid||Object.keys(value).length!==fields.length||!fields.every(k=>Object.hasOwn(value,k))||
    ![1,2].includes(value.version)||typeof value.mirror!=='string'||!Object.hasOwn(MIRROR_HEIGHTS,value.mirror)||
    (value.version===2&&(typeof value.coffeeTable!=='string'||!Object.hasOwn(COFFEE_LAYOUTS,value.coffeeTable))))
  return {ok:false,reason:'Choose an authored mirror height and clear coffee-table layout.'};
 return {ok:true,plan:value.version===1?{version:1,mirror:value.mirror}:
  {version:2,mirror:value.mirror,coffeeTable:value.coffeeTable}};
}
export function readFamilyFixtures(save){
 const raw=readSlice(save,FAMILY_FIXTURE_KEY,()=>({}));
 const valid=validateFamilyFixtures(raw);
 return valid.ok?valid.plan:{...DEFAULT_FAMILY_FIXTURES};
}
export function changeFamilyFixtures(save,plan){
 const valid=validateFamilyFixtures(plan);
 if(!save||!valid.ok)return {...valid,ok:false,save};
 return {...valid,save:writeSlice(save,FAMILY_FIXTURE_KEY,valid.plan,'family-fixture-design')};
}
export function findFamilyMirror(root){
 const frame=root?.getObjectByName('sister-bedroom-mirror-frame');
 const glass=root?.getObjectByName('sister-bedroom-mirror-glass');
 return frame?.isGroup&&glass?.isMesh?{frame,glass}:null;
}

// A single logical group spans unchanged material batches. Capturing original
// ranges rather than rebuilding or translating the whole batch preserves the
// exact UVs, PBR materials, neighboring furniture and existing draw budget.
const coffeeOwners=new WeakMap();
function captureCoffee(root){
 if(coffeeOwners.has(root))return coffeeOwners.get(root);
 const ranges=[],nodes=[];
 let drawableParts=0;
 root.traverse(node=>{
  const position=node.geometry?.getAttribute?.('position');
  for(const range of node.userData.fixtureRanges||[]){
   if(range.owner!==FAMILY_COFFEE_OWNER)continue;
   if(!position||!Number.isInteger(range.start)||!Number.isInteger(range.count)||
     range.count<1||range.start<0||range.start+range.count>position.count){drawableParts=-1000;continue;}
   ranges.push({geometry:node.geometry,position,start:range.start,count:range.count,
     original:position.array.slice(range.start*3,(range.start+range.count)*3)});
   drawableParts++;
  }
  if(node.userData.fixtureOwner!==FAMILY_COFFEE_OWNER)return;
  nodes.push({node,original:node.position.clone(),bounds:node.userData.mergedBounds?{...node.userData.mergedBounds}:null});
  if(node.isMesh)drawableParts++;
 });
 // Exact authored pieces: top, four legs, three Atlas parts, four mug parts.
 if(drawableParts!==12||!nodes.some(n=>n.node.name==='coffee-table-top')||
    !nodes.some(n=>n.node.name==='family-furnish-family-living-mug'))return null;
 const owner={ranges,nodes,layout:'west'};
 coffeeOwners.set(root,owner);
 return owner;
}
function intersects(a,b){
 return a.maxX>b.minX+1e-5&&a.minX<b.maxX-1e-5&&a.maxZ>b.minZ+1e-5&&a.minZ<b.maxZ-1e-5;
}
function uniqueRows(arrays,predicate){
 return [...new Set(arrays.flatMap(list=>(list||[]).filter(predicate)))];
}
function prepareCoffee(root,scene,layout,player){
 const home=scene.home||scene,offset=Number(scene.familyPlotOffsetZ)||0;
 if(home.root!==root)return null;
 const owner=captureCoffee(root),point=COFFEE_LAYOUTS[layout];
 const colliders=uniqueRows([scene.colliders,home.colliders],row=>row.tag==='coffee-table');
 const atlas=uniqueRows([scene.homeAnchors,home.homeAnchors],row=>row.id==='atlas');
 const read=uniqueRows([scene.seatedFixtures,home.seatedFixtures],row=>row.id===FAMILY_COFFEE_OWNER);
 const map=uniqueRows([scene.map?.zones,home.map?.zones],row=>row.label==='Atlas of Echoes');
 const mug=home.furnishingDetails?.rows.find(row=>row.id==='family-living-mug');
 if(!owner||!point||!colliders.length||!atlas.length||!read.length||!map.length||!mug)return null;
 if([...colliders,...atlas,...read,...map,mug.bounds].some(row=>Object.isFrozen(row)))return null;
 const box={minX:point.x-FAMILY_COFFEE_TABLE.width/2,maxX:point.x+FAMILY_COFFEE_TABLE.width/2,
   minZ:point.z+offset-FAMILY_COFFEE_TABLE.depth/2,maxZ:point.z+offset+FAMILY_COFFEE_TABLE.depth/2};
 if(owner.layout!==layout){
  if((scene.colliders||[]).some(row=>row.tag!=='coffee-table'&&intersects(row,box)))return null;
  if(player&&blockedByCapsule([box],player.x,player.z,player.y??.03))return null;
 }
 owner.mugBounds??={...mug.bounds};
 return {owner,layout,point,offset,colliders,atlas,read,map,mug,box};
}
function moveCoffee(prepared){
 const {owner,layout,point,offset,colliders,atlas,read,map,mug,box}=prepared;
 if(owner.layout===layout)return;
 const dx=point.x-FAMILY_COFFEE_TABLE.x,dz=point.z-FAMILY_COFFEE_TABLE.z;
 const changed=new Set();
 for(const range of owner.ranges){
  const {position,start,count,original,geometry}=range;
  for(let i=0;i<count;i++)position.setXYZ(start+i,original[i*3]+dx,original[i*3+1],original[i*3+2]+dz);
  position.needsUpdate=true;changed.add(geometry);
 }
 for(const geometry of changed){geometry.computeBoundingBox();geometry.computeBoundingSphere();}
 for(const {node,original,bounds} of owner.nodes){
  node.position.copy(original);node.position.x+=dx;node.position.z+=dz;
  if(bounds)Object.assign(node.userData.mergedBounds,{minX:bounds.minX+dx,maxX:bounds.maxX+dx,minZ:bounds.minZ+dz,maxZ:bounds.maxZ+dz});
 }
 for(const row of colliders)Object.assign(row,box);
 for(const row of [...atlas,...read,...map]){row.x=point.x;row.z=point.z+offset;}
 for(const key of ['minX','maxX'])mug.bounds[key]=owner.mugBounds[key]+dx;
 for(const key of ['minZ','maxZ'])mug.bounds[key]=owner.mugBounds[key]+dz;
 owner.layout=layout;
}
export function applyFamilyFixtures(root,plan,scene=null,{player=null}={}){
 const valid=validateFamilyFixtures(plan),parts=findFamilyMirror(root);
 if(!valid.ok||!parts)return {ok:false,reason:'Authored fixture is unavailable.'};
 const coffee=scene?prepareCoffee(root,scene,valid.plan.coffeeTable||'west',player):null;
 if((scene||valid.plan.version===2)&&!coffee)return {ok:false,reason:'Table position is unavailable or blocked by a person/furniture.'};
 const y=MIRROR_HEIGHTS[valid.plan.mirror];
 // Validation above precedes any scene mutation: both fixtures apply together.
 if(coffee)moveCoffee(coffee);
 parts.frame.position.y=y;parts.glass.position.y=y;root.updateMatrixWorld(true);
 return {ok:true,plan:valid.plan};
}
export function readFamilyCoffeeLayout(root){return coffeeOwners.get(root)?.layout||'west';}

/** Restore the committed authored fixture before closing the editor. The
 * browser close event is queued, so restoration cannot rely on it alone. */
export function closeFamilyFixturePreview(editor,close){
 if(editor)editor.restore();
 close();
}
