/** Optional street-driving assists. Deliberate drift/boost never change the
 * stock route, race loaner, reverse, parking brake or normal steering curves.
 * Inputs and output are numbers; no renderer, economy or inventory owns this. */
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const finite=(n,fallback=0)=>Number.isFinite(n)?n:fallback;
const make=(minDriftSpeed, slipLimit, yawGain, boostSeconds, boostAcceleration, extraTopSpeed)=>Object.freeze({
 minDriftSpeed,slipLimit,yawGain,boostSeconds,boostAcceleration,extraTopSpeed,
});
const BALANCED=make(7.8,.26,.28,2.30,5.5,4.3);
const profiles=Object.freeze({
 'cargo-van':make(9,.17,.18,1.80,4.3,3.5),
 'performance-sedan':make(7.2,.31,.32,2.50,7.0,5.1),
 'compact-sedan':make(7.2,.25,.27,2.25,5.0,3.9),
 'family-sedan':BALANCED,
 'sports-coupe':make(7.5,.34,.35,2.50,7.5,5.4),
 'muscle-car':make(8.1,.35,.34,2.55,7.8,5.3),
 'luxury-sedan':make(8.3,.23,.24,2.35,5.9,4.7),
 suv:make(8.7,.19,.20,2.00,4.9,3.8),
 pickup:make(8.8,.20,.20,1.95,4.8,3.7),
 'electric-sedan':make(8.0,.25,.26,2.35,6.4,4.9),
 motorcycle:make(9.4,.13,.14,1.95,5.1,4.0),
});
export const streetVehicleProfile=id=>Object.hasOwn(profiles,id)?profiles[id]:BALANCED;

export function canStreetDrift(state,{throttle=0,steer=0}={},profile=BALANCED){
 const already=(state?.street?.drift||0)>.25;
 return finite(state?.speed)>=(profile.minDriftSpeed-(already?1.35:0))&&
  finite(throttle)>(already?.08:.22)&&Math.abs(finite(steer))>=(already?.14:.24);
}

export const createStreetDriveState=(profile=BALANCED)=>({
 slip:0,drift:0,charge:profile.boostSeconds,cooldown:0,boosting:false,overboost:false,
});

/** Largest travel in one render tick, including possible boost acceleration.
 * Gives the stock collider sweep enough probes on the fastest class too. */
export function streetTravelUpperBound(state,spec,delta,profile=BALANCED){
 const dt=clamp(finite(delta),0,.10);
 return (Math.abs(finite(state?.speed))+(finite(spec?.acceleration)+profile.boostAcceleration)*dt)*dt;
}

export function advanceStreetHandling(state,input,dt,profile=BALANCED){
 const prior=state.street||createStreetDriveState(profile);
 const {throttle,brake,steer,street}=input;
 const grip=clamp(finite(street.traction,1),.55,1);
 const driftActive=street.drift===true&&brake<.20&&canStreetDrift(state,input,profile);
 const prevDrift=clamp(finite(prior.drift),0,1);
 const drift=driftActive?prevDrift+(1-prevDrift)*(1-Math.exp(-9.5*dt)):prevDrift*Math.exp(-6.6*dt);
 const held=Math.abs(steer);
 const desiredSlip=driftActive?
  -Math.sign(steer)*profile.slipLimit*drift*clamp(held/.72,.40,1)*(.80+.20*grip):0;
 const slipLimit=profile.slipLimit;
 let slip=clamp(finite(prior.slip)+(desiredSlip-finite(prior.slip))*
   (1-Math.exp(-(driftActive?7:9.5)*dt)),-slipLimit,slipLimit);
 if(state.speed<1.25||Math.abs(slip)<.0005)slip=0;
 let charge=clamp(finite(prior.charge,profile.boostSeconds),0,profile.boostSeconds);
 let cooldown=Math.max(0,finite(prior.cooldown)-dt);
 const boostSeconds=street.boost===true&&!driftActive&&drift<.20&&brake<.08&&
  throttle>.25&&state.speed>=3.5 ? Math.min(charge,dt) : 0;
 if(boostSeconds>0){
  charge=Math.max(0,charge-boostSeconds);
  cooldown=1.55;
 }else if(!street.boost&&cooldown===0&&Math.abs(state.speed)<3.5){
  // A fully exhausted bottle takes time to cool and refill. Holding boost at
  // full throttle cannot regenerate boost or restart it once emptied.
  charge=Math.min(profile.boostSeconds,charge+dt*.30);
 }
 return {
  state:{slip,drift:drift<.001?0:drift,charge,cooldown,boosting:boostSeconds>0},
  deltaV:profile.boostAcceleration*boostSeconds,
  boostedCap:boostSeconds>0?profile.extraTopSpeed:0,
  brakeDrag:driftActive?(1.32+.68*held)*drift:0,
  yawMultiplier:1+profile.yawGain*drift,
  steerMultiplier:1+.17*drift,
 };
}
