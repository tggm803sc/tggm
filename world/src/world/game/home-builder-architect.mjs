import {createPlacementEditor} from './home-builder-placement.mjs';
// Offline rule-based suggestions, not an LLM. Never applies edits automatically.
export function suggestFurniture(rooms,catalog,existing=[],limit=20){
 const editor=createPlacementEditor(rooms);
 for(const item of existing){if(!editor.put(item).ok)throw new Error('Invalid existing layout');}
 const used=new Set(existing.map(i=>i.id)), suggestions=[];
 let serial=0;
 for(const room of rooms){
  for(const def of catalog){
   if(suggestions.length>=Math.min(100,Math.max(0,limit)))return suggestions;
   if(!Array.isArray(def.roomIds)||!def.roomIds.includes(room.id)||typeof def.id!=='string'||!Number.isFinite(def.w)||!Number.isFinite(def.d)||def.w<=0||def.d<=0)continue;
   let id;do{id='architect-'+(++serial);}while(used.has(id));used.add(id);
   const xs=[.25,.5,.75],zs=[.25,.5,.75];
   let placed=false;
   for(const rotation of [0,90]){
    for(const x of xs){for(const z of zs){
     if(placed)break;
     const result=editor.put({id,catalogId:def.id,roomId:room.id,w:def.w,d:def.d,rotation,x:room.minX+(room.maxX-room.minX)*x,z:room.minZ+(room.maxZ-room.minZ)*z});
     if(result.ok){suggestions.push(result.item);placed=true;}
    }if(placed)break;}if(placed)break;
   }
  }
 }
 return suggestions;
}
