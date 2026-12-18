// Driver-only Xbox features; no polling, new meshes, or input changes for keyboard/touch.
export const XBOX_NOS_CAPACITY = 3;
const clamp = (n, a, b) => Math.max(a, Math.min(b, Number.isFinite(n) ? n : a));
export const XBOX_VELVET_LOW_ID = 'vm-lowrider-velvet';

export function updateXboxRoadBoost(state, { connected, allowed, boost, gas, brake, drifting, speed, dt, nativeNitrous } = {}) {
  // A native street tuning system, once present, owns both charge and power.
  // Never stack the couch boost on top of the installed nitrous kit.
  if (nativeNitrous) return { status:null, multiplier:1, started:false };
  const charge = clamp(state?.charge ?? XBOX_NOS_CAPACITY, 0, XBOX_NOS_CAPACITY);
  const frame = clamp(dt, 0, .1);
  const forward = gas > .25 && speed >= -.12;
  const span = connected && allowed && boost && forward && brake < .04 && !drifting
    ? Math.min(frame, charge) : 0;
  const refill = connected && allowed && !boost && !drifting && frame > 0
    ? Math.min((speed < 1 ? .52 : .14) * frame, XBOX_NOS_CAPACITY - charge) : 0;
  const boosting = span > 0;
  return {
    status: { charge: clamp(charge - span + refill, 0, XBOX_NOS_CAPACITY), boosting },
    multiplier: boosting ? 1 + .43 * span / frame : 1,
    started: boosting && !state?.boosting,
  };
}

export function xboxRoadAuxAction({ pressed, allowed, vehicleId, speed, gas, inMotion, reducedMotion } = {}) {
  if (!pressed || !allowed) return null;
  if (vehicleId === XBOX_VELVET_LOW_ID && Math.abs(speed) < .4 && gas < .05 && !inMotion && !reducedMotion) {
    return 'bounce';
  }
  return 'horn';
}

// On the first traversal of a small raised lip only, not on ramps, potholes,
// spawn/stream discontinuities or each frame on top of the same pavement.
export function xboxCurbHit({ before, after, speed, distance=0, elapsed, last=-Infinity } = {}) {
  if (![before,after,speed,distance,elapsed].every(Number.isFinite) ||
      elapsed-last < .54 || Math.abs(speed) < 2.8 || distance < .035 || distance > 1.35) return false;
  const raised = after - before;
  return raised >= .055 && raised <= .24;
}

export function xboxHydraulicHeight(age) {
  if (!Number.isFinite(age) || age <= 0 || age >= 1.15) return 0;
  return .18 * Math.sin(Math.PI * age / 1.15) ** 1.3 * (.65 + .35 * Math.abs(Math.sin(12*age)));
}
