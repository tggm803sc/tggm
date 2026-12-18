/**
 * Life needs belong to the existing world.life.activities slice.
 * Values are 0..100; hunger is expressed as fullness (100 = satisfied),
 * stress is the only inverse metric (100 = stressed).
 * Rest is credited for simulated minutes actually seated, not button clicks.
 */
import { creditRestMoodlet } from './moodlets.js';
import { readSlice, writeSlice } from './life-save.js';

export const DEFAULT_NEEDS=Object.freeze({energy:62,mood:58,inspiration:54,social:46,comfort:65,hunger:75,hygiene:74,stress:25});
const clamp=n=>Math.max(0,Math.min(100,n));
export function normalizeNeeds(raw){
 const result={};
 for(const [key,value] of Object.entries(DEFAULT_NEEDS)){
  result[key]=Number.isFinite(raw?.[key])?clamp(raw[key]):value;
 }
 return result;
}
export function needEffects(stats,effects){
 const next=normalizeNeeds(stats);
 for(const key of Object.keys(DEFAULT_NEEDS)){
  if(Number.isFinite(effects?.[key]))next[key]=clamp(next[key]+effects[key]);
 }
 return next;
}
export function readNeeds(save){
 return normalizeNeeds(readSlice(save,'activities',()=>({stats:DEFAULT_NEEDS})).stats);
}
export function needMood(stats){
 const n=normalizeNeeds(stats);
 if(n.hunger<20)return 'Hungry';
 if(n.energy<20)return 'Exhausted';
 if(n.hygiene<20)return 'Needs a shower';
 if(n.social<20)return 'Lonely';
 if(n.stress>75)return 'Stressed';
 if(n.comfort<20)return 'Uncomfortable';
 if(n.inspiration>=72&&n.energy>=45&&n.stress<=45)return 'Inspired';
 if(n.mood>=70&&n.energy>=50&&n.stress<=30)return 'Inspired';
 return 'Steady';
}
/** Time accounting is additive before bounds. The caller accumulates actual
 * active simulation time and flushes on the existing clock-save boundary.
 * No offline decay, wall-clock catch-up or rewards for repeated interactions.
 */
export function advanceNeeds(save,{activeMinutes=0,seatedMinutes=0,hour,day}={},at=Date.now()){
 if(!save||!Number.isFinite(activeMinutes)||!Number.isFinite(seatedMinutes)||activeMinutes<=0||seatedMinutes<0||seatedMinutes>activeMinutes)return save;
 // Cap a single sample to prevent malformed clock input from draining a save.
 const active=Math.min(activeMinutes,120);
 const seated=active*(seatedMinutes/activeMinutes);
 const walking=active-seated;
 const effects={
  energy:seated*0.12-walking*0.07,
  comfort:seated*0.28-walking*0.09,
  stress:walking*0.025-seated*0.16,
  hunger:-active*0.10,
  hygiene:-walking*0.055,
 };
 const activities=readSlice(save,'activities',()=>({stats:DEFAULT_NEEDS,history:[],last:null,count:0}));
 const next = writeSlice(save,'activities',{...activities,stats:needEffects(activities.stats,effects)},'life-needs:clock',at);
 return creditRestMoodlet(next,{seatedMinutes:seated,hour,day},at);
}

/** Freeze the modest creative lift at recording, not at royalty collection. */
export function studioInspiration(save){
 const {inspiration,energy,stress}=readNeeds(save);
 if(inspiration<72||energy<45||stress>45)return 0;
 return Math.min(6,Math.max(1,Math.round((inspiration-67)/5)));
}
