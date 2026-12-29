/** Authored fixture sockets, per-career design. V1 mirror-only and V2 table saves retain their exact shape; V3 adds a
 * physically vetted sectional-wall preset. */
import { readSlice, writeSlice } from './life-save.js';
import { blockedByCapsule,moveCapsule } from '../game/foot-physics.js';
import { availableFurnitureSeat } from '../game/furniture-seating.js';
import { LIVING_STRUCTURE_PRESETS } from './family-living-structure.js';
export const FAMILY_FIXTURE_KEY='familyFixtures';
export const MIRROR_HEIGHTS=Object.freeze({lower:1.45,original:1.60,higher:1.75});
export const FAMILY_COFFEE_OWNER='family-coffee-table';
export const FAMILY_COFFEE_TABLE=Object.freeze({x:-8.15,z:6.40,width:1.20,depth:.60});
export const COFFEE_LAYOUTS=Object.freeze({
 west:Object.freeze({x:FAMILY_COFFEE_TABLE.x,z:FAMILY_COFFEE_TABLE.z}),
 south:Object.freeze({x:-7.55,z:6.68}),
});
export const FAMILY_SECTIONAL_OWNER='family-sectional';
export const SECTIONAL_LAYOUTS=Object.freeze({original:Object.freeze({dz:0,x:-6.4,z:4.6}),wall:Object.freeze({dz:-.43,x:-6.4,z:4.17})});
const SECTIONAL_TAGS=new Set(['sofa','sofa-chaise-back','sofa-chaise']);
const sectionalCollider=row=>SECTIONAL_TAGS.has(row.tag);
const sectionalSeat=row=>['home-sofa-left','home-sofa-right'].includes(row.id);
// A future authored wider floor plan chooses its safe legacy default here,
// without rewriting the user's v1/v2 mirror/table records. Standalone default
// remains original. Only trusted scene metadata can opt into wall placement.
export function legacySectionalLayout(scene){return (scene?.legacySectionalLayout??scene?.home?.legacySectionalLayout)==='wall'?'wall':'original';}
export const DEFAULT_FAMILY_FIXTURES=Object.freeze({version:1,mirror:'original'});
export function validateFamilyFixtures(value){
 const valid=value&&typeof value==='object'&&!Array.isArray(value);
 const fields=value?.version===4?['version','mirror','coffeeTable','sectional','livingPreset']:value?.version===3?['version','mirror','coffeeTable','sectional']:value?.version===2?['version','mirror','coffeeTable']:['version','mirror'];
 if(!valid||Object.keys(value).length!==fields.length||!fields.every(k=>Object.hasOwn(value,k))||
    ![1,2,3,4].includes(value.version)||typeof value.mirror!=='string'||!Object.hasOwn(MIRROR_HEIGHTS,value.mirror)||
    (value.version>=2&&(typeof value.coffeeTable!=='string'||!Object.hasOwn(COFFEE_LAYOUTS,value.coffeeTable)))||
    (value.version>=3&&(typeof value.sectional!=='string'||!Object.hasOwn(SECTIONAL_LAYOUTS,value.sectional)))||
    (value.version===4&&!LIVING_STRUCTURE_PRESETS.some(p=>p.id===value.livingPreset)))
  return {ok:false,reason:'Choose an authored mirror height, clear coffee-table layout and sectional position.'};
 return {ok:true,plan:value.version===1?{version:1,mirror:value.mirror}:
  value.version===2?{version:2,mirror:value.mirror,coffeeTable:value.coffeeTable}:
  value.version===3?{version:3,mirror:value.mirror,coffeeTable:value.coffeeTable,sectional:value.sectional}:
  {version:4,mirror:value.mirror,coffeeTable:value.coffeeTable,sectional:value.sectional,livingPreset:value.livingPreset}};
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
const coffeeOwners=new WeakMap(),sectionalOwners=new WeakMap();
function captureOwned(root,cache,fixtureOwner,expectedParts,requiredNames,layout){
 if(cache.has(root))return cache.get(root);
 const ranges=[],nodes=[];
 let drawableParts=0;
 root.traverse(node=>{
  const position=node.geometry?.getAttribute?.('position');
  for(const range of node.userData.fixtureRanges||[]){
   if(range.owner!==fixtureOwner)continue;
   if(!position||!Number.isInteger(range.start)||!Number.isInteger(range.count)||range.count<1||range.start<0||range.start+range.count>position.count){drawableParts=-1000;continue;}
   ranges.push({geometry:node.geometry,position,start:range.start,count:range.count,
     original:position.array.slice(range.start*3,(range.start+range.count)*3)});
   drawableParts++;
  }
  if(node.userData.fixtureOwner!==fixtureOwner)return;
  nodes.push({node,original:node.position.clone(),bounds:node.userData.mergedBounds?{...node.userData.mergedBounds}:null});
  if(node.isMesh)drawableParts++;
 });
 if(drawableParts!==expectedParts||requiredNames.some(name=>!nodes.some(n=>n.node.name===name)))return null;
 const owner={ranges,nodes,layout};cache.set(root,owner);return owner;
}
// Table top, four legs, three Atlas parts and four mug parts.
const captureCoffee=root=>captureOwned(root,coffeeOwners,FAMILY_COFFEE_OWNER,12,['coffee-table-top','family-furnish-family-living-mug'],'west');
// Whole 21-piece sectional: base, seats/backs, arms/6 legs, chaise and pillows.
const captureSectional=root=>captureOwned(root,sectionalOwners,FAMILY_SECTIONAL_OWNER,21,['sofa-base','sofa-seat','sofa-chaise-base','sofa-chaise-cushion','sofa-accent-pillow'],'original');
function intersects(a,b){
 return a.maxX>b.minX+1e-5&&a.minX<b.maxX-1e-5&&a.maxZ>b.minZ+1e-5&&a.minZ<b.maxZ-1e-5;
}
function uniqueRows(arrays,predicate){
 return [...new Set(arrays.flatMap(list=>(list||[]).filter(predicate)))];
}
function prepareCoffee(root,scene,layout,player,additionalColliders=[]){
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
  if([...(scene.colliders||[]),...additionalColliders].some(row=>row.tag!=='coffee-table'&&intersects(row,box)))return null;
  if(player&&blockedByCapsule([box],player.x,player.z,player.y??.03))return null;
 }
 owner.mugBounds??={...mug.bounds};
 return {owner,layout,point,offset,colliders,atlas,read,map,mug,box};
}
function translateOwned(owner,dx,dz){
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
}
function moveCoffee(prepared){
 const {owner,layout,point,offset,colliders,atlas,read,map,mug,box}=prepared;
 if(owner.layout===layout)return;
 const dx=point.x-FAMILY_COFFEE_TABLE.x,dz=point.z-FAMILY_COFFEE_TABLE.z;
 translateOwned(owner,dx,dz);
 for(const row of colliders)Object.assign(row,box);
 for(const row of [...atlas,...read,...map]){row.x=point.x;row.z=point.z+offset;}
 for(const key of ['minX','maxX'])mug.bounds[key]=owner.mugBounds[key]+dx;
 for(const key of ['minZ','maxZ'])mug.bounds[key]=owner.mugBounds[key]+dz;
 owner.layout=layout;
}
/** Test an authored ordinary two-way walking route in actual world colliders.
 * Optional required route is an integration hook for a wider house wing; its
 * points are local to the home and are checked against actual room metadata. */
function clearLivingRoute(scene,boxes,points){
 const home=scene.home||scene,offset=Number(scene.familyPlotOffsetZ)||0;
 const rooms=(scene.rooms||home.rooms||[]).filter(r=>r.id==='living'||r.id==='hall'||r.id==='living-wing');
 if(!Array.isArray(points)||points.length<2||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)))return false;
 const world=points.map(([x,z])=>({x,z:z+offset,y:.03}));
 for(let i=0;i<world.length;i++){
  const a=world[i];if(blockedByCapsule(boxes,a.x,a.z,a.y))return false;
  if(i===0)continue;
  const b=world[i-1],steps=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.1));
  for(let j=0;j<=steps;j++){
   const t=j/steps,x=b.x+(a.x-b.x)*t,z=b.z+(a.z-b.z)*t;
   if(!rooms.some(room=>x>=room.minX&&x<=room.maxX&&z>=room.minZ&&z<=room.maxZ))return false;
  }
  for(const [from,to] of [[a,b],[b,a]]){
   const moved=moveCapsule(from,to.x-from.x,to.z-from.z,boxes);
   if(moved.blocked||Math.hypot(moved.x-to.x,moved.z-to.z)>.015)return false;
  }
 }
 return true;
}
function prepareSectional(root,scene,layout,coffee,{player=null,additionalColliders=[],occupiedSeatIds=[],npcPositions=[]}={}){
 const home=scene.home||scene,offset=Number(scene.familyPlotOffsetZ)||0;
 if(home.root!==root)return {ok:false,reason:'Sectional room is unavailable.'};
 const owner=captureSectional(root),preset=SECTIONAL_LAYOUTS[layout];
 const colliders=uniqueRows([scene.colliders,home.colliders],sectionalCollider),seats=uniqueRows([scene.furnitureSeats,home.furnitureSeats],sectionalSeat);
 if(!owner||!preset||new Set(colliders.map(c=>c.tag)).size!==3||new Set(seats.map(s=>s.id)).size!==2||[...colliders,...seats].some(Object.isFrozen))return {ok:false,reason:'Sectional authored parts are unavailable.'};
 owner.colliderBase??=new Map(colliders.map(c=>[c.tag,{...c}]));
 owner.seatBase??=new Map(seats.map(s=>[s.id,{...s}]));
 const nextBoxes=colliders.map(row=>({...owner.colliderBase.get(row.tag),minZ:owner.colliderBase.get(row.tag).minZ+preset.dz,maxZ:owner.colliderBase.get(row.tag).maxZ+preset.dz}));
 const nextSeats=seats.map(row=>{const base=owner.seatBase.get(row.id);return {...base,z:base.z+preset.dz,approachZ:base.approachZ+preset.dz,
   ...(base.approaches?{approaches:base.approaches.map(a=>({...a,z:a.z+preset.dz}))}:{})};});
 const other=[...(scene.colliders||[]),...additionalColliders].filter(row=>!sectionalCollider(row)&&row.tag!=='coffee-table');
 if(coffee)other.push({...coffee.colliders[0],...coffee.box});
 const proposed=[...other,...nextBoxes];
 const changing=owner.layout!==layout;
 if(changing){
  if(seats.some(s=>occupiedSeatIds.includes(s.id)))return {ok:false,reason:'Wait for everyone to leave the sectional before moving it.'};
  if(nextBoxes.some(box=>other.some(row=>intersects(row,box))))return {ok:false,reason:'Sectional position overlaps furniture or a wall.'};
  for(const p of [player,...npcPositions].filter(Boolean))if(blockedByCapsule(nextBoxes,p.x,p.z,p.y??.03))return {ok:false,reason:'Move people clear of the sectional before moving it.'};
  // Both seats still have their real standing and sitting paths. They are
  // validated against the proposed table and placed objects, not stale boxes.
  if(nextSeats.some(seat=>availableFurnitureSeat([seat],{x:seat.approachX,y:.03,z:seat.approachZ},proposed)?.id!==seat.id))return {ok:false,reason:'Sectional would block a seat approach.'};
  const z=5.6+preset.dz;
  const path=[[-1.6,2.35],[-1.6,4.2],[-3.9,4.4],[-3.9,z],[-4.86,z],[-7.14,z]];
  if(!clearLivingRoute(scene,proposed,path))return {ok:false,reason:'Sectional would block the hall or sofa walkway.'};
 }
 // Wider authored structure can require a genuine wing connection for ALL
 // combinations, including legacy plans and coffee-only changes. No bypass.
 const required=scene.familyLivingRequiredRoute??home.familyLivingRequiredRoute;
 if(required&&!clearLivingRoute(scene,proposed,required))return {ok:false,reason:'This furniture combination blocks the living-room wing.'};
 return {ok:true,owner,layout,preset,colliders,nextBoxes,seats,nextSeats,proposed};
}
function moveSectional(prepared){
 const {owner,layout,preset,colliders,nextBoxes,seats,nextSeats}=prepared;
 if(owner.layout===layout)return;
 translateOwned(owner,0,preset.dz);
 colliders.forEach((row,i)=>Object.assign(row,nextBoxes[i]));
 seats.forEach((row,i)=>Object.assign(row,nextSeats[i]));
 owner.layout=layout;
}
function prepareFamilyFixtures(root,plan,scene,options){
 const {player=null,additionalColliders=[]}=options;
 const valid=validateFamilyFixtures(plan),parts=findFamilyMirror(root);
 if(!valid.ok||!parts)return {ok:false,reason:'Authored fixture is unavailable.'};
 const coffee=scene?prepareCoffee(root,scene,valid.plan.coffeeTable||'west',player,additionalColliders):null;
 if((scene||valid.plan.version>=2)&&!coffee)return {ok:false,reason:'Table position is unavailable or blocked by a person/furniture.'};
 const sectional=scene?prepareSectional(root,scene,valid.plan.sectional||legacySectionalLayout(scene),coffee,options):null;
 if(scene&&!sectional?.ok)return sectional||{ok:false,reason:'Sectional room is unavailable.'};
 return {ok:true,plan:valid.plan,parts,coffee,sectional};
}
/** Authored structure editor can check the proposed furniture collision set
 * before committing structural changes. This only reads/captures source
 * ranges; it never moves buffers, seat rows, colliders or the mirror. */
export function previewFamilyFixtureColliders(root,plan,scene,options={}){
 if(!scene)return {ok:false,reason:'Family scene required.'};
 const prepared=prepareFamilyFixtures(root,plan,scene,options);
 if(!prepared.ok)return prepared;
 return {ok:true,plan:prepared.plan,colliders:prepared.sectional.proposed.map(row=>({...row})),seats:prepared.sectional.nextSeats.map(row=>({...row}))};
}
export function applyFamilyFixtures(root,plan,scene=null,options={}){
 const prepared=prepareFamilyFixtures(root,plan,scene,options);
 if(!prepared.ok)return prepared;
 const {parts,coffee,sectional}=prepared,y=MIRROR_HEIGHTS[prepared.plan.mirror];
 // All validation precedes movement: mirror, table and sectional commit or
 // restore together; one blocked arrangement cannot mutate another fixture.
 if(coffee)moveCoffee(coffee);
 if(sectional)moveSectional(sectional);
 parts.frame.position.y=y;parts.glass.position.y=y;root.updateMatrixWorld(true);
 return {ok:true,plan:prepared.plan};
}
export function readFamilyCoffeeLayout(root){return coffeeOwners.get(root)?.layout||'west';}
export function readFamilySectionalLayout(root){return sectionalOwners.get(root)?.layout||'original';}

/** Restore the committed authored fixture before closing the editor. The
 * browser close event is queued, so restoration cannot rely on it alone. */
export function closeFamilyFixturePreview(editor,close){
 if(editor)editor.restore();
 close();
}
