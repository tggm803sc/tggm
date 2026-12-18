/** Second Spin's private practice desk: original synthetic arrangement data only. */
import { readSlice, writeSlice } from './life-save.js';
export const CHESTER_PRACTICE_LANES = Object.freeze(['kick','bass','chord','melody']);
export const CHESTER_PRACTICE_STEPS = 8;
export const CHESTER_PRACTICE_MIXES = Object.freeze([
  Object.freeze({id:'balanced',label:'Room balance',gain:Object.freeze({kick:.57,bass:.63,chord:.66,melody:.61})}),
  Object.freeze({id:'bass-forward',label:'Bass forward',gain:Object.freeze({kick:.68,bass:.85,chord:.36,melody:.45})}),
  Object.freeze({id:'warm-keys',label:'Warm keys',gain:Object.freeze({kick:.43,bass:.41,chord:.90,melody:.78})}),
]);
export const CHESTER_PRACTICE_BADGE = 'First Local Practice';
const MAX_TAKES=24;
const defaults=()=>({v:1,takes:[],first:null});
const mixes=new Set(CHESTER_PRACTICE_MIXES.map(mix=>mix.id));
function validPattern(value) {
  if(!value||typeof value!=='object')return null;
  const p={};
  for(const lane of CHESTER_PRACTICE_LANES){
    const a=value[lane];
    if(!Array.isArray(a)||a.length!==CHESTER_PRACTICE_STEPS||a.some(step=>typeof step!=='boolean'))return null;
    p[lane]=Array.from(a);
    if(p[lane].some(step=>step!==true&&step!==false))return null;
  }
  return p;
}
function readTake(row){
  const pattern=validPattern(row?.pattern);
  if(!pattern||!mixes.has(row.mixId)||!Number.isInteger(row.bpm)||row.bpm<78||row.bpm>112||
      typeof row.title!=='string'||!Number.isFinite(row.at))return null;
  const signature=practiceSignature(pattern,row.bpm,row.mixId);
  if(signature!==row.id)return null;
  return {id:signature,title:row.title.slice(0,40),bpm:row.bpm,mixId:row.mixId,pattern,at:row.at};
}
function practiceSignature(pattern,bpm,mix){
  return 'second-spin-'+bpm+'-'+mix+'-'+CHESTER_PRACTICE_LANES.map(lane=>pattern[lane].map(Number).join('')).join('-');
}
export function readChesterRehearsal(save){
  const raw=readSlice(save,'chesterRehearsal',defaults);
  const takes=Array.isArray(raw.takes)?raw.takes.slice(-MAX_TAKES).map(readTake).filter(Boolean):[];
  return {v:1,takes,last:takes.at(-1)??null,first:Number.isFinite(raw.first)?raw.first:(takes[0]?.at??null)};
}
export function keepChesterRehearsal(save,payload,{at=Date.now()}={}){
  if(!save?.profile||!Number.isFinite(at))return {ok:false,save,reason:'Start or Continue a career first.'};
  if(payload?.auditioned!==true)return {ok:false,save,reason:'Play through one full loop before keeping a practice take.'};
  const pattern=validPattern(payload?.pattern),bpm=payload?.bpm,mixId=payload?.mixId;
  if(!pattern||!mixes.has(mixId)||!Number.isInteger(bpm)||bpm<78||bpm>112)
    return {ok:false,save,reason:'That practice setup is incomplete.'};
  if(CHESTER_PRACTICE_LANES.filter(lane=>pattern[lane].some(Boolean)).length<2)
    return {ok:false,save,reason:'Use at least two tracks before keeping a practice take.'};
  const id=practiceSignature(pattern,bpm,mixId);
  const current=readChesterRehearsal(save);
  const same=current.takes.find(row=>row.id===id);
  if(same)return {ok:true,already:true,save,take:same,line:'That arrangement is already in your local practice book.'};
  const title=String(payload.title||'Second Spin — Practice').trim().slice(0,40)||'Second Spin — Practice';
  const take={id,title,mixId,bpm,pattern,at};
  const earned=current.first==null;
  const next=writeSlice(save,'chesterRehearsal',{v:1,first:current.first??at,
    takes:[...current.takes,take].slice(-MAX_TAKES)},'chester-private-rehearsal',at);
  return {ok:true,earned,take,save:next,line:earned?'Practice saved · First Local Practice plaque earned.':'Practice take saved locally.'};
}
