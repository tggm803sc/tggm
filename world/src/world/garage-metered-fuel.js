import { GARAGE_MAX } from './garage.js';

// Station price is independently authored. The original garage button
// includes the convenience/service charge and keeps its previous quote.
export const PUMP_PRICE_CENTS_PER_GALLON = 350;
export const PUMP_TANK_GALLONS = 20;
const STEPS = GARAGE_MAX * 10; // save schema uses 0.1-point fuel resolution
const FLOW_STEPS_PER_SECOND = 110;
const cents = steps => Math.ceil(steps * PUMP_TANK_GALLONS * PUMP_PRICE_CENTS_PER_GALLON / STEPS);
const walletCost = steps => Math.ceil(cents(steps)/100);
const gallons = steps => steps * PUMP_TANK_GALLONS / STEPS;
const sessionStates = new WeakSet();
const isWhole = value => Number.isSafeInteger(value) && value >= 0;
const owned = (save,id) => save?.world?.garage?.vehicles?.find?.(car=>car?.id===id);
const sequence = save => save?.world?.garage?.meteredSequence ?? 0;
function progress(start, total) {
  const steps = Math.floor(total+1e-8);
  const next=Object.freeze({
    ...start,total,steps,gallons:gallons(steps),cost:walletCost(steps),
    status: steps>=start.maxSteps ? start.stopReason : 'active',
  });
  sessionStates.add(next);
  return next;
}

/** Start one transient nozzle session. Pausing/canceling does not write a save. */
export function beginMeteredFuel(save, vehicleId) {
  const car=owned(save,vehicleId), funds=save?.profile?.cash;
  const tank=car?.fuel, rev=sequence(save);
  if (!Number.isFinite(tank) || tank<0 || tank>GARAGE_MAX || !isWhole(rev) || rev>=Number.MAX_SAFE_INTEGER) {
    return {ok:false,reason:'Use the pump with an owned vehicle and valid tank.'};
  }
  if (!isWhole(funds)) return {ok:false,reason:'The game wallet is not available.'};
  const capacity=STEPS-Math.round(tank*10);
  if (capacity<=0) return {ok:false,reason:'Tank is already full.'};
  let maxSteps=capacity;
  while (maxSteps>0 && walletCost(maxSteps)>funds) maxSteps--;
  if (maxSteps===0) return {ok:false,reason:'Not enough game cash for fuel.'};
  return {ok:true,session:progress({vehicleId,rev,tank,maxSteps,
    stopReason:maxSteps===capacity?'full':'wallet-limit'},0)};
}

/** Advance the visible gallons / charge meter; no balance changes yet. */
export function advanceMeteredFuel(session, activeSeconds) {
  if (!sessionStates.has(session) || session.status!=='active' ||
      !Number.isFinite(activeSeconds) || activeSeconds<=0) return session;
  const next=Math.min(session.maxSteps,session.total+Math.min(activeSeconds,.1)*FLOW_STEPS_PER_SECOND);
  return progress(session,next);
}

/** Stop and pay once. Atomic wallet/tank result to write with existing save API. */
export function settleMeteredFuel(save, session, at=Date.now()) {
  const fail=reason=>({ok:false,save,reason});
  if (!sessionStates.has(session) || session.steps<=0) return fail('No fuel has been dispensed.');
  const car=owned(save,session.vehicleId), rev=sequence(save), cash=save?.profile?.cash;
  if (!car || rev!==session.rev || car.fuel!==session.tank) return fail('The tank changed or this fill was already settled.');
  if (!isWhole(cash) || cash<session.cost) return fail('Not enough game cash to settle the fill.');
  const garage=save.world.garage;
  const fuel=Math.min(GARAGE_MAX,(Math.round(car.fuel*10)+session.steps)/10);
  const vehicles=garage.vehicles.map(entry=>entry.id===session.vehicleId ? {...entry,fuel} : entry);
  return {ok:true,cost:session.cost,gallons:session.gallons,fuel,save:{...save,modified:at,
    profile:{...save.profile,cash:cash-session.cost},world:{...save.world,
      garage:{...garage,vehicles,meteredSequence:rev+1}}}};
}
