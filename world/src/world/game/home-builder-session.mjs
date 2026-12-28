import {createBlueprint,validateBlueprint,encodeBlueprint,decodeBlueprint,setSimulatedDevice} from './home-builder-blueprint.mjs';
import {createPlacementEditor} from './home-builder-placement.mjs';
import {editRoom} from './home-builder-architecture.mjs';
import {setFinish,setRoomLight} from './home-builder-interior.mjs';
import {suggestFurniture} from './home-builder-architect.mjs';
import {exportUnrealRooms} from './home-builder-unreal-export.mjs';
export function createHomeBuilderSession(propertyId,rooms,lot,catalog){
 let draft=validateBlueprint(createBlueprint(propertyId,rooms));
 const definitions=new Map(catalog.map(d=>[d.id,{...d}]));
 const copy=d=>JSON.parse(JSON.stringify(d));
 const past=[],future=[];
 function commit(next){validateBlueprint(next);past.push(copy(draft));if(past.length>100)past.shift();draft=copy(next);future.length=0;}
 function editor(){const e=createPlacementEditor(draft.rooms);for(const item of draft.furniture){if(!e.put(item).ok)throw new Error('Invalid placement');}return e;}
 return {
 snapshot:()=>copy(draft),
 place(raw){const def=definitions.get(raw?.catalogId);if(!def)return {ok:false,reason:'unknown-catalog-item'};const e=editor();const result=e.put({...raw,w:def.w,d:def.d});if(result.ok)commit({...draft,furniture:e.snapshot()});return result;},
 remove(id){const e=editor();if(!e.remove(id))return false;commit({...draft,furniture:e.snapshot()});return true;},
 room(raw){const result=editRoom(draft.rooms,raw,lot);if(!result.ok)return result;try{commit({...draft,rooms:result.rooms});return {ok:true};}catch{return {ok:false,reason:'invalid-existing-content'};}},
 finish(...args){commit(setFinish(draft,...args));},
 light(...args){commit(setRoomLight(draft,...args));},
 device(...args){commit(setSimulatedDevice(draft,...args));},
 suggest(limit){return suggestFurniture(draft.rooms,[...definitions.values()],draft.furniture,limit);},
 export:()=>encodeBlueprint(draft),
 unreal:()=>exportUnrealRooms(draft),
 import(text){const next=decodeBlueprint(text);if(next.propertyId!==propertyId)throw new Error('Wrong property');for(const r of next.rooms){if(r.minX<lot.minX||r.maxX>lot.maxX||r.minZ<lot.minZ||r.maxZ>lot.maxZ)throw new Error('Outside lot');}for(const f of next.furniture){const d=definitions.get(f.catalogId);if(!d||d.w!==f.w||d.d!==f.d)throw new Error('Invalid catalog dimensions');}commit(next);},
 undo(){if(!past.length)return false;future.push(copy(draft));draft=past.pop();return true;},
 redo(){if(!future.length)return false;past.push(copy(draft));draft=future.pop();return true;}
 };
}
