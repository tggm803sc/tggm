/** Review-only lot appraisal. Existing furniture-room.js stays the authority
 * for actual affordability, purchases, refunds, ownership and collision.
 * No persistence, network, new save schema, or state mutation occurs here.
 */
import { catalogFurniture, validateRoom, changeRoom, furnitureSlots } from './furniture-room.js';
import { catalogMetadata } from './tgg-build-buy-meta.js';
export const LOT_REVIEW_FORMAT='tgg.lot-review.v1';
const LIMIT=64000;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...keys].sort().join(',');
const fail=reason=>({ok:false,reason});
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sorted(v[k])])):v;
const canonical=v=>JSON.stringify(sorted(v));
const cents=n=>Math.round(n*100)/100;
export function evaluateLotReview(save,raw,{options,condition=100,markup=0}={}){
 if(!options||typeof options.unit!=='string')return fail('Select the existing furnishing area.');
 if(!integer(condition,0,100)||!integer(markup,0,100))return fail('Condition and retail markup must be whole percentages from 0 to 100.');
 const validated=validateRoom(raw,options);
 if(!validated.ok)return fail(validated.reason);
 // changeRoom computes a candidate save; the evaluator deliberately returns only
 // its quote, never its candidate save. The editor applies through its old path.
 const actual=changeRoom(save,validated.room,options);
 if(!actual.ok)return fail(actual.reason);
 const seen=new Map(),ratings={},items=[];
 let catalogCost=0,actualResale=0,proposedResale=0,retailValue=0,weighted=0;
 for(const item of [...validated.room.items].sort((a,b)=>a.id.localeCompare(b.id,'en-US'))){
  const def=catalogFurniture(item.catalogId),meta=catalogMetadata(def);
  if(!integer(meta.price,0,1000000))return fail('Catalog item price is not a valid amount.');
  const duplicateKey=def.archetypeId||def.shape||def.id;
  const repeat=seen.get(duplicateKey)||0;seen.set(duplicateKey,repeat+1);
  // Diminishing returns grouped by underlying model, not cosmetic variant:
  // first 100%, then 50%, 25%, 12.5%, etc.; no XP or needs effects.
  const weight=2**(-repeat);
  for(const [key,rating] of Object.entries(meta.ratings))ratings[key]=(ratings[key]||0)+rating*weight;
  const floor=Math.floor(meta.price*.1);
  const theoretical=Math.max(floor,Math.floor(meta.price*.5*condition/100));
  const retail=Math.ceil(meta.price*(100+markup)/100);
  items.push({id:item.id,catalogId:item.catalogId,label:def.label,condition,catalogPrice:meta.price,
   actualResale:meta.resale,proposedResale:theoretical,hypotheticalFloor:floor,retailQuote:retail,duplicateWeight:weight});
  catalogCost+=meta.price;actualResale+=meta.resale;proposedResale+=theoretical;retailValue+=retail;weighted+=weight;
 }
 const score=Object.fromEntries(Object.entries(ratings).map(([key,n])=>[key,cents(Math.min(100,n*4))]));
 const slots=furnitureSlots(validated.room).length;
 const cash=save.profile.cash,after=cash-actual.cost;
 if(!Number.isFinite(cash)||cash<0||!Number.isFinite(after)||after<0)return fail('Current budget is invalid.');
 return {ok:true,report:{previewOnly:true,items,environment:{score,distinctModels:seen.size,weightedCount:cents(weighted),authoredSeatOrRestSlots:slots},
  valuation:{catalogCost,actualResale,proposedResale,proposedDepreciation:catalogCost-proposedResale,retailValue,markup},
  budget:{startingCash:cash,layoutCost:actual.cost,afterApply:after},policy:'Appraisal and hypothetical retail quote only. Existing game resale is fixed at 50%; no retail transaction, condition persistence, skill XP, needs or unlock change.'},
  room:validated.room};
}
export function exportLotReview(save,room,settings){
 const result=evaluateLotReview(save,room,settings);
 if(!result.ok)return result;
 const doc={format:LOT_REVIEW_FORMAT,room:result.room,review:{condition:settings.condition??100,markup:settings.markup??0},
  budget:result.report.budget};
 return {ok:true,document:canonical(doc),report:result.report};
}
export function importLotReview(save,raw,options){
 if(typeof raw!=='string'||raw.length>LIMIT)return fail('Unknown or oversized lot review.');
 let doc;try{doc=JSON.parse(raw);}catch{return fail('Invalid lot review JSON.');}
 if(!exact(doc,['format','room','review','budget'])||doc.format!==LOT_REVIEW_FORMAT||
 !exact(doc.review,['condition','markup'])||!exact(doc.budget,['startingCash','layoutCost','afterApply'])||
 ![doc.budget.startingCash,doc.budget.layoutCost,doc.budget.afterApply].every(Number.isFinite)||
 doc.budget.startingCash<0||doc.budget.afterApply<0)return fail('Invalid lot review metadata or budget.');
 const result=evaluateLotReview(save,doc.room,{options,...doc.review});
 if(!result.ok)return result;
 // Refuse stale/tampered quotes. No new entitlement or budget authority.
 if(canonical(result.report.budget)!==canonical(doc.budget))return fail('Budget has changed or the review quote is invalid; export a fresh review.');
 return {...result,review:{...doc.review}};
}
