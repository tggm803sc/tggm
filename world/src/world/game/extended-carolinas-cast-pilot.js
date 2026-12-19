import { levelForXp } from '../avatar-config.js';
import { readSlice, writeSlice } from '../life/life-save.js';
import { readStreetball } from '../streetball.js';
import { CAST_CLIPS } from './character-catalog.js';
import { pilotCastProgress } from './carolinas-cast-pilot.js';
import { extendedCastById } from './extended-carolinas-cast.js';

const plans = [
  {id:'vickie-vinyl',sceneId:'scene-chester-second-spin',venueId:'records',anchorId:'chester-records',
    position:{x:-1.83,z:.10,heading:Math.PI/2},groundTag:'chester-walk-in-floor',reach:1.15,
    start:'Browse all three crates at the listening aisle and read their three notes. No purchase needed.',
    note:'Second Spin crate notes saved: Saluda Soul, Cochran After Hours and Carolina Night Shift.'},
  {id:'jalen-buckets',sceneId:'scene-neighborhood',venueId:'chester',anchorId:'chester-court',
    position:{x:55.05,z:20.65,heading:-Math.PI/2},groundTag:'streetball-path',reach:1.15,
    start:'Finish a new Chester 3v3 pickup game with an assist. A win or cash entry is not required.',
    note:'Chester assist recorded. Keep looking for the extra pass.'},
].map(row=>Object.freeze({...row,position:Object.freeze(row.position),markers:Object.freeze([])}));
export const EXTENDED_CAST_PILOTS=Object.freeze(plans);
export const EXTENDED_CAST_PILOT_REGISTRY=Object.freeze(plans.map(({id})=>{
  const npc=extendedCastById(id);
  return Object.freeze({...npc,idle:Object.freeze({role:npc.idle,clip:CAST_CLIPS[npc.idle]})});
}));
const byId=new Map(plans.map(row=>[row.id,row]));
export const extendedPilotPlan=id=>byId.get(id)||null;

const SLICE='carolinasCast1087';
const CRATES=Object.freeze(['saluda','heat','carolina']);
const pilotId=id=>byId.has(id);
export function extendedPilotProgress(save) {
  const raw=readSlice(save,SLICE);
  const completed=Object.fromEntries(plans.filter(({id})=>raw?.completed?.[id]===true).map(({id})=>[id,true]));
  const active=pilotId(raw?.active?.id)&&!completed[raw.active.id]?{id:raw.active.id}:null;
  const crates=active?.id==='vickie-vinyl'&&Array.isArray(raw.active.crates)?CRATES.filter(id=>raw.active.crates.includes(id)):[];
  return {active:active?{...active,crates}:null,completed};
}

export function extendedPilotView(save,id) {
  const plan=extendedPilotPlan(id),npc=extendedCastById(id);
  if(!plan||!npc)return null;
  const state=extendedPilotProgress(save);
  const completed=state.completed[id]===true;
  const step=id==='vickie-vinyl'?(state.active?.crates?.length||0):null;
  return {speaker:npc.name,greeting:completed?plan.note:npc.dialogue.greeting,completed,
    choices:[{id:'offer',label:id==='vickie-vinyl'?'Browse the three crates':'Take the assist challenge'}],
    objective:id==='vickie-vinyl'?plan.start+' '+step+'/3 reviewed.':plan.start};
}

const count=n=>Number.isFinite(n)?Math.max(0,n):0;
function complete(save,id,at) {
  const state=extendedPilotProgress(save);
  const npc=extendedCastById(id);
  const reward=npc.encounter.reward;
  const xp=Math.max(count(save.progress?.xp),count(save.profile?.xp))+reward.xp;
  const paid={...save,profile:{...save.profile,xp,reputation:count(save.profile?.reputation)+reward.reputation},
    progress:{...save.progress,xp,level:levelForXp(xp).level}};
  return {ok:true,completed:true,reward,
    save:writeSlice(paid,SLICE,{active:null,completed:{...state.completed,[id]:true}},'extended-cast:'+id+':complete',at)};
}

export function applyExtendedPilotEvent(save,id,event,{sceneId,venueId}={},at=Date.now()) {
  const plan=extendedPilotPlan(id);
  if(!save?.profile||!plan||plan.sceneId!==sceneId||plan.venueId!==venueId)return {ok:false,reason:'wrong-venue'};
  const state=extendedPilotProgress(save);
  const write=next=>({ok:true,save:writeSlice(save,SLICE,next,'extended-cast:'+id+':'+event.type,at)});
  if(event?.type==='offer'){
    if(state.active||state.completed[id]||pilotCastProgress(save).active)return {ok:false,reason:'unavailable'};
    return write({...state,active:{id,crates:[]}});
  }
  if(state.active?.id!==id)return {ok:false,reason:'not-active'};
  if(event?.type==='cancel')return write({...state,active:null});
  if(id==='vickie-vinyl'&&event?.type==='record-crate'){
    if(!CRATES.includes(event.crate)||state.active.crates.includes(event.crate))return {ok:false,reason:'crate-not-new'};
    const crates=[...state.active.crates,event.crate];
    return crates.length===CRATES.length?complete(save,id,at):write({...state,active:{id,crates}});
  }
  return {ok:false,reason:'unknown-action'};
}

// Called inside the authoritative match-settlement transaction, before its
// one save write. The same match must already have been accepted by the game,
// and a prior result or lifetime assist count is not new gameplay evidence.
export function completeExtendedCourtReceipt(before,settled,game,context={},at=Date.now()) {
  const id='jalen-buckets';
  if(!settled?.profile||context.sceneId!=='scene-neighborhood'||context.free!==true||
     extendedPilotProgress(before).active?.id!==id||game?.mode!=='3v3'||
     game.courtId!=='chester'||game.phase!=='finished'||typeof game.id!=='string'||
     readStreetball(before).settled.includes(game.id)||!readStreetball(settled).settled.includes(game.id)||
     !Number.isInteger(game.result?.stats?.assists)||game.result.stats.assists<1||
     !Number.isInteger(game.result?.stats?.passes)||game.result.stats.passes<1)return null;
  return complete(settled,id,at);
}
