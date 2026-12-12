/** Offline, rule-based room designer. No model calls or executable imports.
 * It proposes additions to the current draft, never removes owned items.
 * The canonical room validator and purchase transaction remain authoritative.
 */
import { BUILD_ZONE, FURNITURE_CATALOG, MAX_ROOM_ITEMS, changeRoom, validateRoom } from './furniture-room.js';

const STYLES=[
 {label:'Recording workspace',match:/\b(studio|recording|beat[- ]?making|producer|music)\b/i,items:['studio-stool','side-table']},
 {label:'Relaxation lounge',match:/\b(lounge|relax|living room|cozy|cosy)\b/i,items:['lounge-chair','side-table']},
 {label:'Minimal room',match:/\b(minimal|minimalist|simple|compact)\b/i,items:['studio-stool']},
];
const EXPLICIT=[
 ['two-seat-sofa',/\b(sofa|couch)\b/i],
 ['lounge-chair',/\b(chair|armchair)\b/i],
 ['studio-stool',/\bstool\b/i],
 ['side-table',/\b(table|side table)\b/i],
];
const get=id=>FURNITURE_CATALOG.find(c=>c.id===id);
const fail=reason=>({ok:false,reason});
const BEAM_LIMIT=12;

export function parseRoomRequest(prompt){
 if(typeof prompt!=='string'||prompt.length>240||!prompt.trim())return fail('Describe a room in 1–240 characters.');
 // This deliberately supports a small vocabulary, not arbitrary semantic
 // instructions. Reject negative constraints instead of pretending to honor them.
 if(/\b(no|not|without|exclude|avoid|never|except)\b/i.test(prompt))return fail('Use positive furniture requests; exclusions are not supported yet.');
 const budgets=[...prompt.matchAll(/\$\s*([\d,]+)(?:\.\d{1,2})?(?![\d.])/g)];
 if(budgets.length>1)return fail('Specify one dollar budget.');
 const budget=budgets.length?Number(budgets[0][1].replace(/,/g,'')):null;
 if(budget!==null&&(!Number.isSafeInteger(budget)||budget<0))return fail('Invalid budget.');
 if(!budgets.length&&/\b(budget|under|below|maximum|max)\b/i.test(prompt))return fail('Use a dollar amount, such as under $200.');
 const explicit=EXPLICIT.filter(([,re])=>re.test(prompt)).map(([id])=>id);
 const style=STYLES.find(s=>s.match.test(prompt));
 if(!explicit.length&&!style)return fail('Try recording workspace, relaxation lounge, minimal room, or name a chair, stool, sofa or table.');
 return {ok:true,label:style?.label||'Custom furniture',items:explicit.length?explicit:style.items,budget};
}

function candidates(id,catalogId){
 const list=[];
 for(let x=BUILD_ZONE.minX;x<=BUILD_ZONE.maxX;x+=0.25){
  for(let z=BUILD_ZONE.maxZ;z>=BUILD_ZONE.minZ;z-=0.25){
   for(const rotation of [180,90,270,0])list.push({id,catalogId,x,z,rotation});
  }
 }
 return list;
}
function uniqueId(used,index){
 let id='design-'+index;
 while(used.has(id))id+='-new';
 return id;
}
export function designRoom(prompt,{room,colliders=[],cash}={}){
 const request=parseRoomRequest(prompt);
 if(!request.ok)return request;
 const current=validateRoom(room,{colliders});
 if(!current.ok)return fail('Resolve the existing draft first: '+current.reason);
 if(!Number.isFinite(cash)||cash<0)return fail('No available furniture budget.');
 const limit=Math.min(Math.floor(cash),request.budget??Infinity);
 const missing=request.items.filter(id=>!current.room.items.some(i=>i.catalogId===id));
 if(!missing.length)return {ok:true,room:current.room,added:[],cost:0,label:request.label,budget:limit};
 const cost=missing.reduce((sum,id)=>sum+get(id).price,0);
 if(cost>limit)return fail('Requested additions cost $'+cost+'; budget is $'+limit+'. Try a smaller request.');
 if(current.room.items.length+missing.length>MAX_ROOM_ITEMS)return fail('Furniture limit reached.');
 const used=new Set(current.room.items.map(i=>i.id));
 let beam=[current.room],added=[];
 for(let n=0;n<missing.length;n++){
  const id=uniqueId(used,n+1);used.add(id);added.push(id);
  const choices=candidates(id,missing[n]),next=[];
  outer:for(const layout of beam){
   for(const item of choices){
    const checked=validateRoom({...layout,items:[...layout.items,item]},{colliders});
    if(checked.ok){next.push(checked.room);if(next.length>=BEAM_LIMIT)break outer;}
   }
  }
  if(!next.length)return fail('No clear placement found in this furnishing area. Move existing objects or request fewer pieces.');
  beam=next;
 }
 return {ok:true,room:beam[0],added,cost,label:request.label,budget:limit};
}

// The first purchase uses the same placement search and cash ledger as
// custom furniture, not a free spawn or a second save format.
const starter = (id, label, detail, prompt) => Object.freeze({ id, label, detail, prompt });
export const FIRST_FURNISHINGS = Object.freeze([
 starter('seat', 'Studio stool', 'One usable seat', 'minimal room'),
 starter('recording', 'Recording corner', 'Studio stool + side table', 'recording workspace'),
 starter('lounge', 'Lounge corner', 'Lounge chair + side table', 'relaxation lounge'),
]);

export function previewFirstFurnishing(save, room, colliders, id) {
 const choice=FIRST_FURNISHINGS.find(entry=>entry.id===id);
 if(!choice)return fail('Choose a starter furnishing.');
 const quote=changeRoom(save,room,{colliders});
 if(!quote.ok)return fail(quote.reason);
 const preview=designRoom(choice.prompt,{room:quote.room,colliders,cash:save.profile.cash-quote.cost});
 if(!preview.ok)return preview;
 const total=changeRoom(save,preview.room,{colliders});
 if(!total.ok)return fail(total.reason);
 return {...preview,choice,netCost:total.cost};
}
