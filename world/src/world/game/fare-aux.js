import { WORLD_RADIO_STATIONS } from './world-radio-program.js';

/** A real boarded fare, not a crew NPC, debug actor, pending pickup or menu. */
export function validFareAuxContext(ctx={}){
  const {active,passenger,vehicle,vehicleType,sceneId,fareScene,mode,seat,transition,paused}=ctx;
  return Boolean(active?.request?.id && active.phase==='dropoff' &&
    passenger?.fareId===active.request.id && passenger.phase==='seated' &&
    vehicle && vehicleType==='family-sedan' && sceneId===fareScene &&
    mode==='vehicle' && seat==='driver' && !transition && !paused);
}

/** One transient grant for one fare and one physical vehicle. No save fields,
 * new tracks, playback unlock or new media access. Driver retains mute. */
export function createFareAux({radio,getContext}){
  let grant=null;
  function release(){
    if(!grant)return false;
    const previous=grant; grant=null;
    radio.endTransientStation(previous.token);
    return true;
  }
  function sync(){
    const ctx=getContext();
    const eligible=validFareAuxContext(ctx);
    if(grant&&(!eligible||ctx.active.request.id!==grant.fareId||ctx.vehicle!==grant.vehicle||
      radio.snapshot().catalogActive))release();
    return {available:eligible,owner:grant?'passenger':'driver',station:grant?radio.snapshot().id:null};
  }
  function pass(){
    const view=sync(),ctx=getContext(),current=radio.snapshot();
    if(!view.available||grant||current.catalogActive)return false;
    // Deterministic station preference for this actual fare: music stations
    // already supplied by the game, excluding the driver's current station.
    const options=WORLD_RADIO_STATIONS.filter(s=>s.records.length&&s.id!==current.id);
    if(!options.length)return false;
    const index=[...String(ctx.active.request.id)].reduce((sum,ch)=>sum+ch.codePointAt(0),0)%options.length;
    const token=radio.beginTransientStation(options[index].id);
    if(!token)return false;
    grant={token,fareId:ctx.active.request.id,vehicle:ctx.vehicle};
    return true;
  }
  return {snapshot:sync,pass,release,tick:()=>{if(grant)sync();}};
}
