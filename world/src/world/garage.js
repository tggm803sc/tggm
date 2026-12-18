/**
 * TGG World — garage service.
 *
 * Owned vehicles carry condition and fuel in the save. Driving burns fuel, a
 * traffic fine dents condition, and the phone's Garage section pays to put
 * either back. Pure save math: the phone renders quotes, `main.js` persists.
 */

export const PAINTS = [
  { id: 'bone', label: 'Bone', hex: '#e6e2d6' },
  { id: 'midnight', label: 'Midnight', hex: '#1f2a3a' },
  { id: 'marigold', label: 'Marigold', hex: '#d58a2a' },
  { id: 'teal', label: 'Teal', hex: '#2f6f6a' },
  { id: 'oxblood', label: 'Oxblood', hex: '#6e2a2e' },
];

export const GARAGE_RIMS = Object.freeze([
  Object.freeze({ id:'graphite', label:'Graphite Alloy', color:'#343943', cost:145 }),
  Object.freeze({ id:'bronze', label:'Carolina Bronze', color:'#a97e52', cost:195 }),
  Object.freeze({ id:'bright-machined', label:'Machined Silver', color:'#c7d0d9', cost:165 }),
]);
export const garageRim = id => GARAGE_RIMS.find(rim => rim.id === id) || null;

export const GARAGE_MAX = 100;
export const REPAIR_COST_PER_POINT = 6;
export const FUEL_COST_PER_POINT = 4;
// 0.015% per metre gives a ~6.7 km range on a full 100-point tank: enough for
// several city jobs, short enough that refuelling stays part of the loop.
export const FUEL_PER_METER = 0.015;

export const TOURING_TUNE = Object.freeze({ id: 'touring-ecu', label: 'Touring ECU', cost: 120, fuelMultiplier: 0.8 });

export function isTouringTuned(vehicle) {
  return vehicle?.tuning?.ecu === TOURING_TUNE.id;
}

const clamp = (value) => Math.max(0, Math.min(GARAGE_MAX, Math.round(value * 10) / 10));

/**
 * The player's personal car.
 *
 * The cargo van used to be the fallback everywhere, which is how every new
 * player ended up driving a freight vehicle they never chose. The fallback is a
 * family sedan now; the van is a fleet vehicle you buy or a mission lends you.
 */
export const DEFAULT_VEHICLE_ID = 'family-sedan';

export function garageVehicles(save) {
  const vehicles = save?.world?.garage?.vehicles;
  if (Array.isArray(vehicles) && vehicles.length) return vehicles;
  return [
    {
      id: DEFAULT_VEHICLE_ID,
      name: 'Meridian Horizon',
      plate: 'TGG 14',
      condition: GARAGE_MAX,
      fuel: 92,
    },
  ];
}

export function activeVehicleId(save) {
  return save?.world?.garage?.activeVehicleId || garageVehicles(save)[0]?.id || DEFAULT_VEHICLE_ID;
}

export function repairQuote(vehicle) {
  return Math.ceil(Math.max(0, GARAGE_MAX - (Number(vehicle?.condition) || 0)) * REPAIR_COST_PER_POINT);
}

export function refuelQuote(vehicle) {
  return Math.ceil(Math.max(0, GARAGE_MAX - (Number(vehicle?.fuel) || 0)) * FUEL_COST_PER_POINT);
}

function withVehicle(save, vehicleId, update, { cost = 0, at = Date.now() } = {}) {
  const garage = save.world?.garage || {};
  const vehicles = garageVehicles(save);
  const index = vehicles.findIndex((vehicle) => vehicle.id === vehicleId);
  if (index < 0) return null;
  const next = vehicles.map((vehicle, i) => (i === index ? update(vehicle) : vehicle));
  return {
    ...save,
    profile: { ...save.profile, cash: Math.max(0, (save.profile?.cash || 0) - cost) },
    world: {
      ...(save.world || {}),
      garage: {
        ...garage,
        activeVehicleId: garage.activeVehicleId || vehicles[0]?.id || vehicleId,
        vehicles: next,
      },
    },
    modified: at,
  };
}

/** Pay to bring one vehicle back to full condition. Null when it needs nothing or cash is short. */
export function applyRepair(save, vehicleId, at = Date.now()) {
  const vehicle = garageVehicles(save).find((entry) => entry.id === vehicleId);
  const cost = repairQuote(vehicle);
  if (!vehicle || !cost || (save.profile?.cash || 0) < cost) return null;
  const next = withVehicle(save, vehicleId, (entry) => ({ ...entry, condition: GARAGE_MAX }), { cost, at });
  return next ? { save: next, cost, line: `${vehicle.name} repaired · -$${cost}` } : null;
}

/** Pay to fill the tank. Null when it is already full or cash is short. */
export function applyRefuel(save, vehicleId, at = Date.now()) {
  const vehicle = garageVehicles(save).find((entry) => entry.id === vehicleId);
  const cost = refuelQuote(vehicle);
  if (!vehicle || !cost || (save.profile?.cash || 0) < cost) return null;
  const next = withVehicle(save, vehicleId, (entry) => ({ ...entry, fuel: GARAGE_MAX }), { cost, at });
  return next ? { save: next, cost, line: `${vehicle.name} refuelled · -$${cost}` } : null;
}

/** Paint a vehicle from the fixed catalogue. Painting is free and never changes cash. */
export function paintVehicle(save, vehicleId, paintId, at = Date.now()) {
  const paint = PAINTS.find((entry) => entry.id === paintId);
  const vehicle = garageVehicles(save).find((entry) => entry.id === vehicleId);
  if (!paint || !vehicle) return null;
  const next = withVehicle(save, vehicleId, (entry) => ({ ...entry, paint: paint.hex }), { at });
  return next ? { save: next, paint } : null;
}

/** Buy and install cosmetic alloy colors; re-equipping an owned finish is free. */
export function installGarageRim(save, vehicleId, rimId, at = Date.now()) {
  const rim = garageRim(rimId);
  const vehicle = save?.world?.garage?.vehicles?.find?.(entry => entry?.id === vehicleId);
  if (!rim || !vehicle) return { ok:false, save, reason:'Only owned vehicles can use a catalog rim finish.' };
  const owned = (Array.isArray(vehicle.ownedRims) ? vehicle.ownedRims : []).filter(id => garageRim(id));
  if (vehicle.rim === rim.id) return { ok:true, save, cost:0, unchanged:true, line:rim.label+' already installed.' };
  const cost = owned.includes(rim.id) ? 0 : rim.cost;
  if (!Number.isFinite(save.profile?.cash) || save.profile.cash < cost) {
    return { ok:false,save,reason:rim.label+' costs $'+cost+' in game cash.' };
  }
  const next=withVehicle(save,vehicleId,entry=>({...entry,rim:rim.id,ownedRims:[...new Set([...owned,rim.id])]}),{cost,at});
  return {ok:true,save:next,cost,rim,line:vehicle.name+' · '+rim.label+(cost?' · -$'+cost:' equipped')};
}

/** Install a fixed-price tune once, only on a vehicle actually owned by this save. */
export function installGarageTune(save, vehicleId, tuneId, at = Date.now()) {
  if (tuneId !== TOURING_TUNE.id) return { ok: false, reason: 'This tune is not in the garage catalogue.' };
  const owned = save?.world?.garage?.vehicles;
  const vehicle = Array.isArray(owned) ? owned.find((entry) => entry?.id === vehicleId) : null;
  if (!vehicle) return { ok: false, reason: 'Only an owned vehicle can be tuned.' };
  if (isTouringTuned(vehicle)) return { ok: false, reason: 'Touring ECU is already installed.' };
  if (!Number.isFinite(save.profile?.cash) || save.profile.cash < TOURING_TUNE.cost) {
    return { ok: false, reason: `Touring ECU costs $${TOURING_TUNE.cost}.` };
  }
  const next = withVehicle(save, vehicleId, (entry) => ({
    ...entry, tuning: { ...entry.tuning, ecu: TOURING_TUNE.id },
  }), { cost: TOURING_TUNE.cost, at });
  return { ok: true, save: next, cost: TOURING_TUNE.cost,
    line: `${vehicle.name} · Touring ECU installed · -$${TOURING_TUNE.cost}` };
}

/** Burn fuel for distance driven. Returns the save only when the meter moved. */
export function burnFuel(save, vehicleId, meters, at = Date.now()) {
  if (!(meters > 0)) return null;
  const vehicle = garageVehicles(save).find((entry) => entry.id === vehicleId);
  if (!vehicle || vehicle.fuel <= 0) return null;
  const fuelRate = FUEL_PER_METER * (isTouringTuned(vehicle) ? TOURING_TUNE.fuelMultiplier : 1);
  const fuel = clamp((Number(vehicle.fuel) || 0) - meters * fuelRate);
  if (fuel === vehicle.fuel) return null;
  return withVehicle(save, vehicleId, (entry) => ({ ...entry, fuel }), { at });
}

/** Condition lost in a hard collision. Scales with the speed the impact shed. */
export function impactWear(impact) {
  return Math.min(8, Math.max(2, Math.round((Number(impact) || 0) / 2)));
}

/** Wear from a traffic hit or violation. Returns the save only when condition moved. */
export function addWear(save, vehicleId, points, at = Date.now()) {
  if (!(points > 0)) return null;
  const vehicle = garageVehicles(save).find((entry) => entry.id === vehicleId);
  if (!vehicle || vehicle.condition <= 0) return null;
  const condition = clamp((Number(vehicle.condition) || 0) - points);
  if (condition === vehicle.condition) return null;
  return withVehicle(save, vehicleId, (entry) => ({ ...entry, condition }), { at });
}

export const PALMETTO_DETAIL_PRICE = 24;
const finishValue = value => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
const roundFinish = value => Math.round(finishValue(value) * 1000) / 1000;
function ownedFinishRecord(save, id) {
  const vehicles=save?.world?.garage?.vehicles;
  return Array.isArray(vehicles)?vehicles.find(entry=>entry?.id===id):undefined;
}

/** Additive save fields: an older car without a finish record is clean. */
export function readVehicleFinish(vehicle) {
  return { dust: finishValue(vehicle?.finish?.dust), scratches: finishValue(vehicle?.finish?.scratches) };
}

export function recordVehicleFinish(save, vehicleId, { meters = 0, wetness = 0, impact = 0 } = {}, at = Date.now()) {
  // The garage fallback is presentation only. A service or mileage tick must
  // never create an owned car from a mission loaner or an empty old save.
  const owned = ownedFinishRecord(save,vehicleId);
  if (!owned) return null;
  const old = readVehicleFinish(owned);
  const road = Number.isFinite(meters) ? Math.max(0, Math.min(200, meters)) : 0;
  const hit = Number.isFinite(impact) ? Math.max(0, impact) : 0;
  const dust = roundFinish(old.dust + road * (.0015 - .0011 * finishValue(wetness)));
  const scratches = roundFinish(old.scratches + (hit >= 4 ? Math.min(.33, hit / 44) : 0));
  if (dust === old.dust && scratches === old.scratches) return null;
  return withVehicle(save, vehicleId, entry => ({ ...entry, finish:{ dust, scratches } }), { at });
}

export function detailQuote(vehicle) {
  const finish = readVehicleFinish(vehicle);
  return finish.dust > 0 || finish.scratches > 0 ? PALMETTO_DETAIL_PRICE : 0;
}

export function applyCarDetail(save, vehicleId, at = Date.now()) {
  const owned = ownedFinishRecord(save,vehicleId);
  if (!owned) return { ok:false, save, reason:'Only an owned vehicle can be washed and detailed.' };
  const cost = detailQuote(owned);
  if (!cost) return { ok:false, save, reason:'This finish is already clean.' };
  if (!Number.isFinite(save?.profile?.cash) || save.profile.cash < cost) {
    return { ok:false, save, reason:'Wash & detail costs $' + cost + ' in game cash.' };
  }
  const next = withVehicle(save, vehicleId, entry => ({ ...entry, finish:{ dust:0, scratches:0 } }), { cost, at });
  return { ok:true, save:next, cost, line:`${owned.name} washed & detailed · -$${cost}` };
}
