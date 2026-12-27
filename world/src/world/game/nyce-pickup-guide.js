// Existing fictional Nyce encounter #1086. Reuse only the sequencer's
// existing generic reference pattern; no new song, track or recording.
import {defaultPattern,STEPS} from './sequencer.js';
export const NYCE_PICKUP=Object.freeze({
  actor:'nyce-the-rapper',id:'tgg-cast-1086:nyce-the-rapper',
  checkpoints:Object.freeze(['cue-practice-deck','place-pickup-marker']),
  marker:STEPS-1,
});
export function validNycePickupProof(step,payload){
  if(!Number.isInteger(step)||step<0||step>1||payload?.auditioned!==true||payload.bpm!==92)return false;
  const reference=defaultPattern(),actual=payload.pattern;
  if(!actual||!Object.entries(reference).every(([track,steps])=>
    Array.isArray(actual[track])&&actual[track].length===steps.length&&actual[track].every((v,i)=>v===steps[i])))return false;
  return step===0?payload.pickupMarker===undefined:payload.pickupMarker===NYCE_PICKUP.marker;
}
