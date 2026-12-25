/** Original TGG architectural REVIEW plan. No wall meshes, collision
 * alterations, save-schema changes, money transfers or structural commits.
 * Grid is bounded by an existing furnishing pocket, not an authored wall map.
 */
import {catalogMetadata} from './tgg-build-buy-meta.js';
import {surfaceReviewGrid} from './tgg-surface-review.js';
import {catalogFurniture,availableInBuildUnit,buildZones,validateRoom,changeRoom,MAX_ROOM_ITEMS} from './furniture-room.js';
const kindCost=Object.freeze({wall:12,door:35,archway:24,window:28}),demolition=5;
const fail=reason=>({ok:false,reason});
const sideList=['N','E','S','W'];
export function canonicalEdge(grid,edge){
 if(!edge||!Number.isInteger(edge.x)||!Number.isInteger(edge.z)||edge.x<0||edge.x>=grid.cols||edge.z<0||edge.z>=grid.rows||!sideList.includes(edge.side)||!Object.hasOwn(kindCost,edge.kind))return null;
 const {x,z,side,kind}=edge;
 const opening=kind==='door'||kind==='window';if('open' in edge&&(!opening||typeof edge.open!=='boolean'))return null;
 const axis=side==='N'||side==='S'?'H':'V';
 const ex=x+(side==='E'?1:0),ez=z+(side==='S'?1:0);
 return {key:axis+':'+ex+':'+ez,axis,x:ex,z:ez,kind,...(opening?{open:edge.open??kind==='door'}:{})};
}
function normalize(grid,list){
 if(!Array.isArray(list)||list.length>4096)return fail('Plan exceeds edge review limit.');
 const map=new Map();
 for(const entry of list){
  const edge=canonicalEdge(grid,entry);if(!edge)return fail('Invalid or out-of-bounds wall edge.');
  if(map.has(edge.key)&&(map.get(edge.key).kind!==edge.kind||map.get(edge.key).open!==edge.open))return fail('Conflicting styles on a shared edge.');
  map.set(edge.key,edge);
 }
 return {ok:true,map};
}
const steps=[[0,-1,'N'],[1,0,'E'],[0,1,'S'],[-1,0,'W']];
export function reviewArchitecture({unit,zoneId,before=[],after=[]}={}){
 const grid=surfaceReviewGrid(unit,zoneId);if(!grid||grid.cols*grid.rows>1000)return fail('Unknown or oversized furnishing pocket.');
 const old=normalize(grid,before),next=normalize(grid,after);if(!old.ok)return old;if(!next.ok)return next;
 let additions=0,removals=0,buildCost=0;
 for(const [key,e] of next.map){if(old.map.get(key)?.kind!==e.kind){additions++;buildCost+=kindCost[e.kind];}}
 for(const [key,e] of old.map)if(next.map.get(key)?.kind!==e.kind)removals++;
 // All wall/door/archway edges separate room identity. Door and archway
 // subsequently create traversal links; missing perimeter is exterior.
 const ids=new Map(),components=[];
 const key=(x,z)=>x+','+z;
 for(let z=0;z<grid.rows;z++)for(let x=0;x<grid.cols;x++){
  if(ids.has(key(x,z)))continue;
  const id=components.length,queue=[[x,z]];let exterior=false;
  ids.set(key(x,z),id);
  for(let i=0;i<queue.length;i++){
   const [cx,cz]=queue[i];
   for(const [dx,dz,side] of steps){
    const edge=canonicalEdge(grid,{x:cx,z:cz,side,kind:'wall'});
    if(next.map.has(edge.key))continue;
    const nx=cx+dx,nz=cz+dz;
    if(nx<0||nz<0||nx>=grid.cols||nz>=grid.rows){exterior=true;continue;}
    if(!ids.has(key(nx,nz))){ids.set(key(nx,nz),id);queue.push([nx,nz]);}
   }
  }
  components.push({id,tiles:queue.length,exterior});
 }
 const links=[];
 const label=(x,z)=>{const id=ids.get(key(x,z));return id===undefined||components[id].exterior?'outside':'room-'+id;};
 for(const e of next.map.values())if(e.kind==='archway'||e.kind==='door'&&e.open){
  const a=e.axis==='H'?label(e.x,e.z-1):label(e.x-1,e.z),b=label(e.x,e.z);
  if(a!==b)links.push({edge:e.key,kind:e.kind,from:a,to:b});
 }
 return {ok:true,report:{previewOnly:true,grid,uniqueEdges:next.map.size,edges:[...next.map.values()].sort((a,b)=>a.key.localeCompare(b.key,'en-US')),rooms:components.filter(c=>!c.exterior).map(c=>({id:'room-'+c.id,tiles:c.tiles})),
  cells:Array.from({length:grid.rows},(_,z)=>Array.from({length:grid.cols},(_,x)=>label(x,z))),
  traversalLinks:links.sort((a,b)=>a.edge.localeCompare(b.edge,'en-US')),quote:{additions,removals,buildCost,demolitionCost:removals*demolition,total:buildCost+removals*demolition,liveCashEffect:0},
  note:'Structural sketch and hypothetical prices only. Blueprint v2 does not support structural edits.'}};
}
export function perimeterPlan(unit,zoneId){
 const grid=surfaceReviewGrid(unit,zoneId);if(!grid)return [];
 const edges=[];
 for(let x=0;x<grid.cols;x++){edges.push({x,z:0,side:'N',kind:'wall'});edges.push({x,z:grid.rows-1,side:'S',kind:'wall'});}
 for(let z=0;z<grid.rows;z++){edges.push({x:0,z,side:'W',kind:z===Math.floor(grid.rows/2)?'door':'wall'});edges.push({x:grid.cols-1,z,side:'E',kind:'wall'});}
 return edges;
}
export const ARCHITECTURE_PRESETS=Object.freeze([
 Object.freeze({id:'studio',label:'TGG Studio',ids:Object.freeze(['studio-stool','tgg-build-booth','tgg-night-acoustic-tiles'])}),
 Object.freeze({id:'retail',label:'TGG Retail Showcase',ids:Object.freeze(['tgg-build-shelves','tgg-night-sneaker-vitrine','tgg-build-plaque'])}),
 Object.freeze({id:'luxury',label:'TGG Penthouse',ids:Object.freeze(['tgg-pro-tgg-night-wrap-sectional-uptown-luxury-heritage','tgg-pro-tgg-night-canopy-bed-uptown-luxury-heritage','tgg-night-wide-tv'])}),
]);
export function reviewFurnishingPreset(save,raw,{options,id,budget}={}){
 const preset=ARCHITECTURE_PRESETS.find(p=>p.id===id);
 if(!preset||!options?.unit||!Number.isSafeInteger(budget)||budget<0)return fail('Choose a preset and a nonnegative whole-dollar budget.');
 const current=changeRoom(save,raw,options);if(!current.ok)return fail(current.reason);
 const missing=preset.ids.filter(id=>!current.room.items.some(i=>i.catalogId===id));
 if(missing.some(id=>!availableInBuildUnit(catalogFurniture(id),options.unit)))return fail('A preset model is unavailable in this furnishing area.');
 if(missing.length+current.room.items.length>MAX_ROOM_ITEMS)return fail('Preset exceeds the existing furnishing item limit.');
 const cost=missing.reduce((sum,id)=>sum+catalogFurniture(id).price,0);
 if(cost>budget||cost>save.profile.cash-current.cost)return fail('Preset additions exceed the available budget.');
 let room=current.room,attempts=0;const used=new Set(room.items.map(i=>i.id)),added=[];
 for(const catalogId of missing){
  let serial=0,id;do{id='preset-'+preset.id+'-'+(++serial);}while(used.has(id));used.add(id);
  let found=null;
  outer:for(const zone of buildZones(options.unit)){
   const positions=[];
   for(let x=Math.ceil(zone.minX*4);x<=Math.floor(zone.maxX*4);x++)for(let z=Math.ceil(zone.minZ*4);z<=Math.floor(zone.maxZ*4);z++)positions.push({x:x/4,z:z/4});
   const cx=(zone.minX+zone.maxX)/2,cz=(zone.minZ+zone.maxZ)/2;
   positions.sort((a,b)=>((a.x-cx)**2+(a.z-cz)**2)-((b.x-cx)**2+(b.z-cz)**2));
   for(const p of positions)for(const rotation of [0,90,180,270]){
    if(++attempts>18000)return fail('Preset search budget reached; no partial layout was staged.');
    const checked=validateRoom({...room,items:[...room.items,{id,catalogId,...p,rotation}]},options);
    if(checked.ok){found=checked.room;break outer;}
   }
  }
  if(!found)return fail('No collision-safe arrangement for '+catalogFurniture(catalogId).label+'; nothing staged.');
  room=found;added.push(id);
 }
 const actual=changeRoom(save,room,options);if(!actual.ok)return fail(actual.reason);
 return {ok:true,room:actual.room,added,quote:{additionalCost:actual.cost-current.cost,layoutCost:actual.cost,afterApply:save.profile.cash-actual.cost},note:'Validated existing furniture additions only. No deletion; Apply remains required.'};
}

/** Existing room appraisal qualities projected onto sketch-enclosed cells.
 * No world room IDs, actual thermal simulation, or collision are inferred.
 */
export function reviewArchitectureRadar({unit,zoneId,after,room,options}={}){
 if(!options||options.unit!==unit)return fail('Wrong furnishing area.');
 const result=reviewArchitecture({unit,zoneId,after});if(!result.ok)return result;
 const valid=validateRoom(room,options);if(!valid.ok)return fail(valid.reason);
 const zone=buildZones(unit).find(z=>z.id===zoneId),r=result.report;
 const buckets=new Map(r.rooms.map(row=>[row.id,{id:row.id,items:[],score:0,ratings:{},weights:new Map()}]));
 for(const item of [...valid.room.items].sort((a,b)=>a.id.localeCompare(b.id,'en-US'))){
  const x=Math.floor((item.x-zone.minX)*4),z=Math.floor((item.z-zone.minZ)*4),label=r.cells[z]?.[x],bucket=buckets.get(label);
  if(!bucket)continue;
  const def=catalogFurniture(item.catalogId),meta=catalogMetadata(def),key=def.archetypeId||def.shape||def.id;
  const n=bucket.weights.get(key)||0,weight=2**(-n);bucket.weights.set(key,n+1);bucket.items.push(item.id);
  for(const [k,v] of Object.entries(meta.ratings))bucket.ratings[k]=(bucket.ratings[k]||0)+v*weight;
 }
 const heat=[...buckets.values()].map(b=>{const ratings=Object.fromEntries(Object.entries(b.ratings).map(([k,v])=>[k,Math.min(100,Math.round(v*4))]));
  return {id:b.id,items:b.items,ratings,score:Math.round(Object.values(ratings).reduce((a,v)=>a+v,0)/6)};
 });
 return {ok:true,report:{...r,heat,previewOnly:true,scope:'Projected review grid and existing furnishing ratings only; no actual thermal or collision state.'}};
}
