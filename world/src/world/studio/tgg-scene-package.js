/** Detached review package for validated TGG room blueprints.
 * No live save, actor creation, native import, arbitrary asset class paths, or
 * per-tile surface persistence. Existing GLB exporter remains authoritative.
 */
import {validateRoom, buildZone, buildZones, catalogFurniture, furnitureBaseHeight, furnitureFinish} from '../life/furniture-room.js';

export const SCENE_PACKAGE_FORMAT = 'tgg.scene.package.v1';
const finite = Number.isFinite;
const exact = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const cm=m=>Object.is(m*100,-0)?0:m*100;
const plainSort=v=>Array.isArray(v)?v.map(plainSort):v&&typeof v==='object'?
 Object.fromEntries(Object.keys(v).sort(cmp).map(key=>[key,plainSort(v[key])])):v;
export const canonicalSceneJson=v=>JSON.stringify(plainSort(v));

/** Explicit basis: browser metres (x,y-up,z) -> QA UE centimetres (x,z,y).
 * Browser positive rotation moves local +Z toward +X. In this basis UE yaw
 * must be negative to preserve that direction, not copied blindly.
 * Native glTF importer axis parity is a separate runtime gate.
 */
export function browserToUnreal(x,y,z,rotation=0) {
 if(![x,y,z,rotation].every(finite)||rotation<0||rotation>=360)throw new Error('Invalid authored transform.');
 const yaw=rotation===0?0:-rotation;
 return {location_cm:[cm(x),cm(z),cm(y)],rotation_deg:[0,yaw,0],scale:[1,1,1]};
}

/** Plan-only wall line evidence. Canonicalize shared reverse faces and overlap;
 * do not claim these are real walls. The current v2 blueprint has no walls.
 * Bounds are the existing furnishing unit, not a reconstructed building.
 */
export function canonicalReviewSegments(edges, bounds) {
 if(!Array.isArray(edges)||edges.length>256)throw new Error('Invalid review-edge list.');
 const lines=new Map();
 const pointOk=p=>Array.isArray(p)&&p.length===2&&p.every(finite)&&
   p[0]>=bounds.minX&&p[0]<=bounds.maxX&&p[1]>=bounds.minZ&&p[1]<=bounds.maxZ;
 for(const e of edges){
  if(!exact(e,['a','b'])||!pointOk(e.a)||!pointOk(e.b))throw new Error('Invalid review edge or outside furnishing bounds.');
  const [x,z]=e.a,[X,Z]=e.b;
  if((x===X)===(z===Z))throw new Error('Review edges must be nonzero axis-aligned lines.');
  const axis=x===X?'z':'x',fixed=x===X?x:z,start=Math.min(axis==='x'?x:z,axis==='x'?X:Z),end=Math.max(axis==='x'?x:z,axis==='x'?X:Z);
  const key=axis+':'+fixed;
  if(!lines.has(key))lines.set(key,{axis,fixed,ranges:[]});
  lines.get(key).ranges.push([start,end]);
 }
 const result=[];
 for(const {axis,fixed,ranges} of lines.values()){
  ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const union=[];
  for(const range of ranges){const prev=union.at(-1);if(prev&&range[0]<=prev[1])prev[1]=Math.max(prev[1],range[1]);else union.push([...range]);}
  for(const [start,end] of union){
   const a=axis==='x'?[start,fixed]:[fixed,start],b=axis==='x'?[end,fixed]:[fixed,end];
   result.push({a_cm:[cm(a[0]),cm(a[1]),0],b_cm:[cm(b[0]),cm(b[1]),0],kind:'review_edge_not_physical_wall'});
  }
 }
 return result.sort((a,b)=>cmp(canonicalSceneJson(a),canonicalSceneJson(b)));
}

/** Only the disposable budget provided by the caller is referenced. Cost is
 * a fresh catalog purchase estimate, not career cash, ownership or checkout.
 * Pass only a detached blueprint; never serialize a save/profile object.
 */
export async function createScenePackage(rawRoom,opts={}) {
 if(!exact(opts,['reviewBudget','reviewEdges'])||!Number.isSafeInteger(opts.reviewBudget)||opts.reviewBudget<0||opts.reviewBudget>100000000)
  throw new Error('An explicit disposable review budget and edge list are required.');
 const checked=validateRoom(rawRoom);
 if(!checked.ok)throw new Error(checked.reason);
 const room=checked.room,bounds=buildZone(room.unit);
 const catalogTotal=room.items.reduce((sum,item)=>{
  const price=catalogFurniture(item.catalogId)?.price;
  if(!Number.isSafeInteger(price)||price<0||price>1000000)throw new Error('Invalid catalog price.');
  return sum+price;
 },0);
 if(catalogTotal>opts.reviewBudget)throw new Error('Review budget is insufficient.');
 // Strip source record IDs entirely. Stable output IDs follow sorted authored
 // content; duplicate identical rows are equivalent, not distinct private IDs.
 const portable=room.items.map(({catalogId,x,z,rotation,swatch='original'})=>({catalogId,x,z,rotation,swatch})).sort((a,b)=>cmp(canonicalSceneJson(a),canonicalSceneJson(b)));
 const actors=portable.map((item,index)=>{
  const def=catalogFurniture(item.catalogId),finish=furnitureFinish(def,item.swatch);
  if(!def||!finish)throw new Error('Unmapped catalog asset or finish.');
  if(![def.w,def.d,def.h].every(v=>finite(v)&&v>0))throw new Error('Invalid authored item dimensions.');
  return {
   actor_id:'furnishing-'+String(index+1).padStart(3,'0'),item_id:def.id,swatch_id:item.swatch,
   source_mapping:{kind:'tgg_authored_procedural',renderer:'makeFurnitureVisual',catalog_id:def.id,source_module:'world/src/world/game/apartment-furniture.js'},
   native_asset_path:null,native_status:'HOLD_NO_VERIFIED_NATIVE_ITEM_BINDING',
   transform:browserToUnreal(item.x,furnitureBaseHeight(room.unit,item.z),item.z,item.rotation),
   dimensions_cm:[cm(def.w),cm(def.d),cm(def.h)]
  };
 });
 const wall_segments=canonicalReviewSegments(opts.reviewEdges,bounds);
 const pkg={
  schema:SCENE_PACKAGE_FORMAT,review_only:true,lot_unit:room.unit,blueprint_format:room.format,
  coordinate_basis:'browser_X_Yup_Z_metres_to_UE_X_Zup_Y_centimetres_yaw_negative',
  budget:{kind:'disposable_fresh_purchase_estimate',starting:opts.reviewBudget,catalog_total:catalogTotal,remaining:opts.reviewBudget-catalogTotal},
  bounds_cm:{min:[cm(bounds.minX),cm(bounds.minZ),0],max:[cm(bounds.maxX),cm(bounds.maxZ),0]},
  furnishing_zones:buildZones(room.unit).map(z=>({id:z.id,min_cm:[cm(z.minX),cm(z.minZ),0],max_cm:[cm(z.maxX),cm(z.maxZ),0]})),
  whole_unit_finishes:{wall:room.finishes?.wall||'original',floor:room.finishes?.floor||'original'},
  floor_tiles:[],wall_segments,actors,
  holds:['NO_PHYSICAL_WALL_OR_FLOOR_TILE_DATA','NATIVE_ASSET_BINDINGS_UNVERIFIED','NATIVE_COORDINATE_AND_GAMEPLAY_PARITY_UNVERIFIED']
 };
 const document=canonicalSceneJson(pkg);
 const bytes=new TextEncoder().encode(document),digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 const sha256=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 return {document,receipt:{schema:'tgg.scene.package.receipt.v1',sha256,bytes:bytes.length,review_only:true}};
}
