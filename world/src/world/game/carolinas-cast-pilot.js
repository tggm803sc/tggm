import { readSlice, writeSlice } from '../life/life-save.js';
import { KEON_VAULT } from './keon-skyline-hook.js';
import { CAST_1086_ENCOUNTER_ACTORS, castAtVenue, castEncounterView, getAuthoredCastNpc, normalizeCastProgress, stepCastEncounter } from './carolinas-authored-cast.js';
import { blockedByCapsule, groundAt } from './foot-physics.js';
import { LORD_G_RUN,LORD_G_CHECKPOINTS,lordGProofScene } from './lord-g-midnight-run.js';

// Only these commissioned coordinates are wired. A later registry is not a
// source of free-form placements: its anchors need to pass the same checks.
const pilot = [
  {id:'coach-darnell',sceneId:'scene-neighborhood',venueId:'chester-high-campus',anchorId:'sideline-fence',
    position:{x:789.3,z:121.5,heading:Math.PI}, groundTag:'chester-high-playing-surface',
    markers:[{x:788,z:124,label:'Near sideline marker'},{x:788,z:133,label:'Far sideline marker'}],
    note:'Field warm-up plan: start at the near sideline marker and follow the paint north to the far marker.'},
  {id:'keon',sceneId:'scene-chester-second-spin',venueId:'second-spin',anchorId:'listening-wall',
    position:{x:2.1,z:3.58,heading:-Math.PI/2},groundTag:'chester-walk-in-floor',
    note:'Rehearsal cue marker: the first raised square in the Kick lane is your pickup point.'},
  {id:KEON_VAULT.actor,sceneId:KEON_VAULT.scene,venueId:KEON_VAULT.venue,anchorId:KEON_VAULT.anchor,
    position:KEON_VAULT.position,groundTag:KEON_VAULT.floor,markers:[KEON_VAULT.mark,KEON_VAULT.mark],
    note:'Skyline stage cue card: play Melody step 6 as the pickup into the hook.'},
  {id:'uncle-ray',sceneId:'scene-family-home',venueId:'chester-family-home',anchorId:'entry-porch-side',
    position:{x:2.05,z:8.18,heading:-Math.PI/2},groundTag:'porch',
    markers:[null,{x:0,z:8.44,label:'Porch rehearsal mark'},null],
    note:'Family Ties cue card: leave two counts clear and enter on three.'},
  {id:'trey-v',sceneId:'scene-venue-studio-808',venueId:'studio-808',anchorId:'control-room-wall',
    position:{x:-5.65,z:-2.65,heading:Math.PI/2},groundTag:'studio-808-floor',
    note:'Two-Take Late Night cue card: Take B clears step five before the hook enters on six.'},
  {id:'bowser',sceneId:'scene-neighborhood',venueId:'chester-motors-yard',anchorId:'trunk-test-side',
    position:{x:-165.5,z:-122.1,heading:Math.PI/2},groundTag:'chester-us321-motors-yard-apron',
    note:'32 Hz Trunk Test cue card: test B reads 32 Hz; test A reads 48 Hz.'},
  {id:'pachino',sceneId:'scene-chester-second-spin',venueId:'second-spin',anchorId:'master-print-aisle',
    position:{x:1.7,z:.35,heading:Math.PI},groundTag:'chester-walk-in-floor',
    note:'Star Carolina private cue card: Reference B trims bass to 55%; the tempo, pattern and other instruments stay the same.'},
  {id:'lord-g',sceneId:LORD_G_RUN.startScene,venueId:LORD_G_RUN.venue,anchorId:'dispatch-apron',
    position:LORD_G_RUN.dispatch,groundTag:LORD_G_RUN.bayTag,
    note:'Midnight Run receipt: reference checked in at the South End curb, off the rail tracks.'},
  {id:'tasha-barber',sceneId:'scene-neighborhood',venueId:'chester-barbershop',anchorId:'storefront-sidewalk',
    position:{x:806.2,z:23.5,heading:-1.107},groundTag:'chester-barbershop-frontage',
    note:'Mirror Check · Compare two posted styles without requiring a purchase.'},
  {id:'nyce-the-rapper',sceneId:'scene-chester-second-spin',venueId:'second-spin',anchorId:'practice-bench',
    position:{x:4.55,z:3.1,heading:-Math.PI/2},groundTag:'chester-walk-in-floor',
    note:'Pickup guide · Step 8 precedes the next downbeat at Step 1.'},
].map(row=>Object.freeze({...row,position:Object.freeze(row.position),markers:Object.freeze((row.markers||[]).map(Object.freeze))}));
export const CAROLINAS_CAST_PILOT=Object.freeze(pilot);
const byId=new Map(pilot.map(row=>[row.id,row]));

export const pilotCastProgress=save=>normalizeCastProgress(readSlice(save,'carolinasCast1086'));
export const pilotCastView=(save,id)=>castEncounterView(id,pilotCastProgress(save));

export function pilotCastPlacements({sceneId,colliders,surfaces,focus,registry=CAST_1086_ENCOUNTER_ACTORS,plans=pilot}={}) {
  return plans.filter(row=>row.sceneId===sceneId).flatMap(row=>
    castAtVenue({sceneId,venueId:row.venueId,focus,registry,
      resolveAnchor:(id,npc)=>{
        if(id!==row.anchorId||npc.id!==row.id)return null;
        const {x,z,heading}=row.position;
        const ground=groundAt(surfaces,x,z,{feetY:0});
        if((ground?.surface.tag??ground?.surface.kind)!==row.groundTag||blockedByCapsule(colliders,x,z,ground.top,{radius:.63,height:1.85}))return null;
        return {x,y:ground.top,z,heading,walkable:true};
      },
    }));
}

export function pilotCastCheckpointAt(save,id,{x,z,grounded,moving}={}) {
  if(!grounded||!moving||!Number.isFinite(x)||!Number.isFinite(z))return null;
  const row=byId.get(id), npc=getAuthoredCastNpc(id);
  const active=pilotCastProgress(save).active;
  if(!row||active?.id!==npc?.encounter.id||(id===KEON_VAULT.actor&&active.step!==0))return null;
  const point=row.markers[active.step];
  return point&&Math.hypot(x-point.x,z-point.z)<.8?npc.encounter.checkpoints[active.step]:null;
}

export function pilotKickIndex(take) {
  const steps=take?.pattern?.kick;
  return Array.isArray(steps)&&steps.length===8&&steps.every(step=>typeof step==='boolean')
    ?steps.indexOf(true):-1;
}

// Transaction proposal only. The session validates physical/user event input;
// main commits the returned save atomically with the normal career writer.
export function applyPilotCastEvent(save,id,event,context,at=Date.now()) {
  const npc=getAuthoredCastNpc(id);
  if(!byId.has(id)||!save?.profile)return {ok:false,reason:'unknown-actor'};
  const prior=pilotCastProgress(save);
  let verifiedContext=context;
  if(id==='lord-g'&&event?.type==='checkpoint'){
    const step=prior.active?.id===LORD_G_RUN.id?prior.active.step:-1;
    if(step<0||event.checkpoint!==LORD_G_CHECKPOINTS[step]||context?.sceneId!==lordGProofScene(step)||
        context?.venueId!==LORD_G_RUN.venue)return {ok:false,reason:'invalid-route-proof'};
    // The ordinary cast writer owns the receipt. Only the requested route
    // may move its in-order checkpoint outside the dispatch scene.
    verifiedContext={sceneId:LORD_G_RUN.startScene,venueId:LORD_G_RUN.venue};
  }
  let result=stepCastEncounter(prior,{...event,id:npc.encounter.id},verifiedContext);
  if(!result.ok)return result;
  // Completion grants the saved, reopening-friendly guide exactly once.
  if(result.completed) {
    const grant=stepCastEncounter(result.state,{type:'redeem',id:npc.encounter.id},verifiedContext);
    if(!grant.ok)return grant;
    result={...result,state:grant.state,reward:grant.reward};
  }
  return {...result,save:writeSlice(save,'carolinasCast1086',result.state,'carolinas-cast:'+id+':'+event.type,at)};
}
