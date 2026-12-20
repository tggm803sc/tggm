import { emptyRoom, validateRoom, buildZones, catalogFurniture, FAMILY_BUILD_UNIT } from '../../world/src/world/life/furniture-room.js';
import { createHash } from 'node:crypto';
export const CATALOG = Object.freeze({
 'two-seat-sofa':'Sofa', 'flat-screen-tv':'TV', 'woven-area-rug':'Rug', 'warm-floor-lamp':'Lamp',
 'lounge-chair':'Chair', 'side-table':'Table', 'studio-stool':'Stool', 'framed-floor-art':'Art'
});
const ids=Object.keys(CATALOG);
const patterns=[/\b(sofa|couch|sectional)\b/i,/\b(tv|television)\b/i,/\b(rug|carpet)\b/i,/\b(lamp|lighting|light)\b/i,/\b(chair|armchair)\b/i,/\b(table)\b/i,/\b(stool)\b/i,/\b(art|picture)\b/i];
function reject(msg){throw new Error(msg);}
export function validateSelection(raw){
 if(!Array.isArray(raw)||raw.length<1||raw.length>8||raw.some(x=>typeof x!=='string'||!Object.hasOwn(CATALOG,x))||new Set(raw).size!==raw.length)reject('Invalid or unsupported catalog selection');
 return raw;
}
export function deterministic(prompt,detail=''){
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>240)reject('Use a 1–240 character house description');
 if(/\b(no|not|without|avoid|except|exclude|remove|delete)\b/i.test(prompt))reject('Use positive furnishing requests only');
 if(typeof detail!=='string'||detail.length>16000)reject('Invalid mobile detail');
 if(detail.trim()){
  let draft;try{draft=JSON.parse(detail);}catch{reject('Expected a mobile house plan array');}
  if(!Array.isArray(draft)||draft.length<1||draft.length>8)reject('House plan supports 1–8 distinct supported objects');
  const types=draft.map(o=>{if(!o||typeof o.type!=='string')reject('Invalid mobile object');const id=ids.find(k=>CATALOG[k]===o.type);if(!id)reject('Unsupported house object: '+o.type.slice(0,25));return id;});
  // Mobile grid is a conceptual plan, not game coordinates. Placement is revalidated by World.
  return validateSelection(types);
 }
 const requested=ids.filter((_,i)=>patterns[i].test(prompt));
 if(requested.length)return validateSelection(requested);
 if(/\b(living room|lounge|cozy|cosy|chester|family house)\b/i.test(prompt))return ['two-seat-sofa','warm-floor-lamp','side-table'];
 return null;
}
export async function select(prompt,detail,model=''){
 const known=deterministic(prompt,detail);
 if(known)return {ids:known,method:'rule-based'};
 if(!model||!/^[a-zA-Z0-9_.:-]{1,100}$/.test(model))reject('No supported furnishing request; name a sofa, TV, rug or lamp');
 const req={model,stream:false,format:'json',options:{temperature:0,num_predict:160},prompt:'Select 1–8 distinct furniture catalog IDs for a Chester living room draft. Only these IDs are permitted: '+ids.join(', ')+'. Return JSON object {"ids":[...]}. Do not generate code or other actions. User request: '+JSON.stringify(prompt)};
 let r;try{r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(req),redirect:'error',signal:AbortSignal.timeout(45000)});}catch{reject('Local Ollama unavailable; use a specific furniture request');}
 if(!r.ok)reject('Local Ollama request failed');
 const o=await r.json();if(typeof o.response!=='string'||o.response.length>4000)reject('Invalid Ollama response');
 return {ids:validateSelection(JSON.parse(o.response).ids),method:'ollama-catalog-selection'};
}
export function buildBlueprint(selection){
 validateSelection(selection);
 const zone=buildZones(FAMILY_BUILD_UNIT).find(x=>x.id==='living');
 if(!zone)reject('Chester living room zone unavailable');
 let room=emptyRoom(FAMILY_BUILD_UNIT);
 for(const [index,catalogId] of selection.entries()){
  if(!catalogFurniture(catalogId))reject('Catalog changed: '+catalogId);
  let found=null;
  // Candidate placement is bounded and deterministic; validator owns geometry and access checks.
  outer:for(let z=Math.floor(zone.maxZ*4)/4;z>=zone.minZ;z-=.25)
   for(let x=Math.ceil(zone.minX*4)/4;x<=zone.maxX;x+=.25)
    for(const rotation of [0,90,180,270]){
     const result=validateRoom({...room,items:[...room.items,{id:'star-mobile-'+(index+1),catalogId,x,z,rotation}]},{unit:FAMILY_BUILD_UNIT});
     if(result.ok){found=result.room;break outer;}
    }
  if(!found)reject('No valid placement for '+catalogId+'; request fewer items');
  room=found;
 }
 const final=validateRoom(room,{unit:FAMILY_BUILD_UNIT});if(!final.ok)reject('Final World validation failed');
 const blueprint=final.room,sha256=createHash('sha256').update(JSON.stringify(blueprint)).digest('hex');
 return {blueprint,sha256,items:blueprint.items.length,estimatedGameCash:blueprint.items.reduce((n,i)=>n+catalogFurniture(i.catalogId).price,0)};
}
