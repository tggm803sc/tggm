/** TGG Prompt-to-World: bounded deterministic scene task compiler.
 * Only original catalog definitions, actual furnishing pockets and canonical
 * validation. No model/network, arbitrary code, save writes or generated art.
 */
import {FAMILY_BUILD_UNIT,PRO_ROOM_FORMAT,MAX_ROOM_ITEMS,buildZones,catalogFurniture,furnitureSwatches,availableInBuildUnit,footprint,validateRoom,WALL_FINISHES,FLOOR_FINISHES} from '../../src/world/life/furniture-room.js';
import {parseRoomRequest} from '../../src/world/life/room-designer.js';

const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
const fail=reason=>({ok:false,reason});
const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000;
const MAX_ADDITIONS=4,BEAM=6,MAX_ATTEMPTS=18000;
const itemAliases=Object.freeze({
 'chair':'lounge-chair','chairs':'lounge-chair','lounge chair':'lounge-chair','armchair':'lounge-chair','stool':'studio-stool','stools':'studio-stool','studio stool':'studio-stool',
 'side table':'side-table','side tables':'side-table','table':'side-table','sofa':'two-seat-sofa','couch':'two-seat-sofa','compact sofa':'two-seat-sofa',
 'fridge':'tgg-compact-fridge','compact fridge':'tgg-compact-fridge','tv':'flat-screen-tv','flat screen tv':'flat-screen-tv',
 'rug':'woven-area-rug','area rug':'woven-area-rug','lamp':'warm-floor-lamp','lamps':'warm-floor-lamp','floor lamp':'warm-floor-lamp','warm floor lamp':'warm-floor-lamp',
 'monitor stand':'studio-monitor-stand','studio monitor':'studio-monitor-stand','floor art':'framed-floor-art','framed art':'framed-floor-art'
});
const zoneAliases=Object.freeze({'living room':'living','living entry':'living-entry','bedroom desk':'bedroom-desk','bedroom door':'bedroom-door','kitchen nook':'kitchen-nook','kitchen wall':'kitchen-wall'});
const knownPreset=new Set(['recording workspace','recording corner','relaxation lounge','lounge corner','minimal room']);
const sourcePaths=Object.freeze({
 catalog:'world/src/world/life/furniture-room.js',
 existingPresets:'world/src/world/life/room-designer.js',
 renderer:'world/src/world/game/apartment-furniture.js',
 collision:'world/src/world/life/furniture-room.js#validateRoom',
 scene:'world/src/world/game/family-home.js',
 finishes:'world/src/world/game/tgg-room-surfaces.js'
});
export const PROMPT_EXAMPLE='living room with side table and floor lamp; floor oak; wall sage; budget $400';
const findZone=id=>buildZones(FAMILY_BUILD_UNIT).find(z=>z.id===id);
function parseFinish(text,list){
 const k=norm(text),found=list.find(f=>f.id===k||norm(f.label)===k);
 return found?.id??null;
}
export function parseWorldPrompt(prompt){
 if(typeof prompt!=='string'||prompt.length>240||!prompt.trim()||/[\n\r\x00-\x1f]/.test(prompt))return fail('Use one prompt, 1–240 characters.');
 const clean=norm(prompt);
 if(/\b(no|not|without|avoid|except|delete|remove|clear|replace|destroy|never)\b/.test(clean))return fail('Only additive positive furnishing requests supported.');
 const parts=clean.split(';').map(p=>p.trim());
 if(parts.some(p=>!p)||parts.length>5)return fail('Use a room request and optional floor, wall, swatch, budget clauses.');
 const match=parts[0].match(/^(?:build )?(.+?)\s*(?: with |:\s*)(.+)$/);
 if(!match)return fail('Name a real Family House furnishing pocket followed by with or a colon and catalog items.');
 const zoneName=norm(match[1]),zoneId=zoneAliases[zoneName]||zoneName;
 if(!findZone(zoneId))return fail('Unknown furnishing pocket. Choose living room, living entry, bedroom desk, bedroom door, kitchen nook or kitchen wall.');
 let requested=[];
 const preset=norm(match[2]);
 if(knownPreset.has(preset)){
  const label=preset==='recording corner'?'recording workspace':preset==='lounge corner'?'relaxation lounge':preset;
  const parsed=parseRoomRequest(label);if(!parsed.ok)return parsed;
  requested=[...parsed.items];
 }else{
  const tokens=match[2].split(/\s*,\s*|\s+and\s+/);
  for(const raw of tokens){
   const token=norm(raw),m=token.match(/^(\d+) (.+)$/),count=m?Number(m[1]):1,name=m?norm(m[2]):token;
   const id=itemAliases[name]||name;
   if(!integerCount(count)||requested.length+count>MAX_ADDITIONS)return fail('Request 1–4 additional catalog pieces.');
   const def=catalogFurniture(id);
   if(!def||!availableInBuildUnit(def,FAMILY_BUILD_UNIT))return fail('Unavailable catalog item: '+name+'. Use a listed alias or an exact existing catalog ID.');
   for(let i=0;i<count;i++)requested.push(id);
  }
 }
 if(!requested.length||requested.length>MAX_ADDITIONS)return fail('Request 1–4 additional catalog pieces.');
 const options={},seen=new Set();
 for(const part of parts.slice(1)){
  const m=part.match(/^(floor|wall|swatch|budget) (.+)$/);
  if(!m)return fail('Unsupported clause: '+part+'. Only floor, wall, swatch and budget are supported.');
  const [,key,value]=m;if(seen.has(key))return fail('Duplicate '+key+' clause.');seen.add(key);
  if(key==='budget'){
   if(!/^\$?(?:\d{1,8}|\d{1,3}(?:,\d{3}){1,2})$/.test(value))return fail('Use a whole-dollar budget such as budget $400.');
   const budget=Number(value.replace(/[$,]/g,''));if(!money(budget))return fail('Invalid budget.');options.budget=budget;
  }else if(key==='swatch'){
   if(!requested.every(id=>furnitureSwatches(id).some(s=>s.id===value)))return fail('Swatch '+value+' is not available on every requested catalog item.');
   options.swatch=value;
  }else{
   const finish=findFinish(key,value);if(finish===null)return fail('Unknown '+key+' finish: '+value+'.');
   options[key]=finish;
  }
 }
 return {ok:true,request:{zoneId,items:requested,...options}};
}
function integerCount(n){return Number.isSafeInteger(n)&&n>=1&&n<=MAX_ADDITIONS;}
function findFinish(key,text){return parseFinish(text,key==='wall'?WALL_FINISHES:FLOOR_FINISHES);}
const inside=(item,z)=>{const b=footprint(item);return !!b&&b.minX>=z.minX&&b.maxX<=z.maxX&&b.minZ>=z.minZ&&b.maxZ<=z.maxZ;};
const record=i=>({id:i.id,catalogId:i.catalogId,x:i.x,z:i.z,rotation:i.rotation,swatch:i.swatch||'original'});
function layoutKey(room){return JSON.stringify({format:room.format,unit:room.unit,items:room.items.map(record),finishes:{wall:room.finishes?.wall||'original',floor:room.finishes?.floor||'original'}});}
function eligible(room,colliders){
 if(!Array.isArray(colliders)||!colliders.length)return fail('Actual authored scene collision data is required.');
 const checked=validateRoom(room,{unit:FAMILY_BUILD_UNIT,colliders});
 return checked.ok?checked:fail('Resolve the existing furnishing draft first: '+checked.reason);
}
function candidatePositions(zone,id,catalogId,swatch){
 const positions=[],cx=(zone.minX+zone.maxX)/2,cz=(zone.minZ+zone.maxZ)/2;
 for(let x=Math.ceil(zone.minX*4);x<=Math.floor(zone.maxX*4);x++)for(let z=Math.ceil(zone.minZ*4);z<=Math.floor(zone.maxZ*4);z++)positions.push([x/4,z/4]);
 positions.sort((a,b)=>((a[0]-cx)**2+(a[1]-cz)**2)-((b[0]-cx)**2+(b[1]-cz)**2)||a[0]-b[0]||a[1]-b[1]);
 return positions.flatMap(([x,z])=>[0,90,180,270].map(rotation=>({id,catalogId,x,z,rotation,...(swatch&&swatch!=='original'?{swatch}:{})}))).filter(item=>inside(item,zone));
}
/** Compile an additive structured plan and proposed layout, entirely detached.
 * Caller supplies disposable available budget computed using actual checkout.
 */
export function compileWorldPrompt(prompt,{room,colliders,availableCash}={}){
 const parsed=parseWorldPrompt(prompt);if(!parsed.ok)return parsed;
 const current=eligible(room,colliders);if(!current.ok)return current;
 if(!money(availableCash))return fail('Disposable available budget is unavailable.');
 const request=parsed.request,limit=Math.min(availableCash,request.budget??availableCash);
 if(current.room.items.length+request.items.length>MAX_ROOM_ITEMS)return fail('Existing furnishing item limit would be exceeded.');
 const cost=request.items.reduce((n,id)=>n+catalogFurniture(id).price,0);
 if(cost>limit)return fail('Requested pieces cost $'+cost+'; available prompt budget is $'+limit+'.');
 const used=new Set(current.room.items.map(i=>i.id)),added=[],zone=findZone(request.zoneId);
 let beam=[current.room],attempts=0;
 for(let n=0;n<request.items.length;n++){
  let id='prompt-'+(n+1);while(used.has(id))id+='-new';used.add(id);
  const catalogId=request.items[n],choices=candidatePositions(zone,id,catalogId,request.swatch),next=[];
  outer:for(const layout of beam){
   for(const item of choices){
    if(++attempts>MAX_ATTEMPTS)return fail('Bounded layout search limit reached; no partial proposal staged.');
    const valid=validateRoom({...layout,format:PRO_ROOM_FORMAT,items:[...layout.items,item]},{unit:FAMILY_BUILD_UNIT,colliders});
    if(valid.ok){next.push(valid.room);if(next.length>=BEAM)break outer;}
   }
  }
  if(!next.length)return fail('No collision-clear arrangement for '+catalogFurniture(catalogId).label+' within the selected pocket; no partial proposal staged.');
  beam=next;added.push({id,catalogId});
 }
 const finishes={...beam[0].finishes};
 for(const key of ['floor','wall'])if(request[key]!==undefined)finishes[key]=request[key];
 const result=validateRoom({...beam[0],format:PRO_ROOM_FORMAT,finishes},{unit:FAMILY_BUILD_UNIT,colliders});
 if(!result.ok)return fail(result.reason);
 const plan={schema:'tgg.prompt-to-world-review.v1',scope:'disposable-family-house-review',zoneId:request.zoneId,prompt,
  baseKey:layoutKey(current.room),added,cost,budget:limit,room:result.room,
  sourcePaths:{...sourcePaths},tasks:[
   {id:'catalog',status:'checked',detail:'Existing catalog definitions and original authored procedural models only.'},
   {id:'placement',status:'checked',detail:'Canonical collision, footprint, unit and interaction approach validation on actual authored scene colliders.'},
   {id:'finishes',status:'checked',detail:'Existing whole-unit finishes only; no new surface geometry or material assets.'},
   {id:'preview',status:'pending-preview',detail:'Display in the existing disposable 3D editor; explicit Apply to editor draft required.'},
   {id:'navigation',status:'not-tested',detail:'No NPC navigation, terrain sculpt, physics or native gameplay generated by this prompt compiler.'}
  ]};
 return {ok:true,plan};
}
/** User can edit proposed placement/swatch and canonical whole-unit finishes.
 * Existing items cannot be removed/changed; new catalog IDs/instance IDs stay
 * in the compiled plan, no injected executable fields or extra objects.
 */
export function validateEditedPrompt(plan,edited,{room,colliders,availableCash}={}){
 if(!plan||plan.schema!=='tgg.prompt-to-world-review.v1'||plan.scope!=='disposable-family-house-review'||!findZone(plan.zoneId)||!money(plan.budget)||!Array.isArray(plan.added)||plan.added.length<1||plan.added.length>MAX_ADDITIONS)return fail('Unknown prompt plan.');
 const current=eligible(room,colliders);if(!current.ok)return current;
 if(layoutKey(current.room)!==plan.baseKey)return fail('Existing editor draft changed; compile the prompt again.');
 if(!money(availableCash))return fail('Disposable available budget is unavailable.');
 if(typeof edited==='string'&&edited.length>16000)return fail('Edited layout is too large.');
 const valid=validateRoom(edited,{unit:FAMILY_BUILD_UNIT,colliders});if(!valid.ok)return fail(valid.reason);
 if(valid.room.format!==PRO_ROOM_FORMAT)return fail('Edited layout must use the existing v2 room blueprint.');
 const old=new Map(current.room.items.map(i=>[i.id,record(i)])),adds=new Map();
 for(const a of plan.added){
  if(!exact(a,['id','catalogId'])||typeof a.id!=='string'||!catalogFurniture(a.catalogId)||old.has(a.id)||adds.has(a.id))return fail('Invalid compiled addition identity.');
  adds.set(a.id,a.catalogId);
 }
 if(valid.room.items.length!==old.size+adds.size)return fail('Edited layout must retain every existing item and every compiled addition.');
 for(const i of valid.room.items){
  if(old.has(i.id)){if(JSON.stringify(record(i))!==JSON.stringify(old.get(i.id)))return fail('Existing furnishings cannot be changed by the prompt editor.');}
  else if(adds.get(i.id)!==i.catalogId||!inside(i,findZone(plan.zoneId)))return fail('Compiled additions must retain original catalog IDs and fit within the requested pocket.');
 }
 const price=[...adds.values()].reduce((sum,id)=>sum+catalogFurniture(id).price,0);
 if(price>Math.min(plan.budget,availableCash))return fail('Edited plan exceeds the disposable prompt budget.');
 return {ok:true,room:valid.room,cost:price};
}
