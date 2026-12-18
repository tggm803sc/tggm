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
  { id: 'aqua-metallic', label: 'Aqua Metallic', hex: '#2288a8' },
  { id: 'violet-pearl', label: 'Violet Pearl', hex: '#4a3582' },
  { id: 'sunset-copper', label: 'Sunset Copper', hex: '#aa5433' },
];

export const RIM_FINISHES = Object.freeze([
  { id: 'factory', label: 'Factory alloy', hex: null },
  { id: 'bright', label: 'Polished silver', hex: '#c7d4df' },
  { id: 'graphite', label: 'Graphite', hex: '#414653' },
  { id: 'bronze', label: 'Forged bronze', hex: '#a77849' },
]);
export const NEON_FINISHES = Object.freeze([
  { id: 'off', label: 'Off', hex: null },
  { id: 'cyan', label: 'I-77 Cyan', hex: '#39dfff' },
  { id: 'violet', label: 'Studio 808 Violet', hex: '#a45aff' },
  { id: 'amber', label: 'Chester Gold', hex: '#ffc04e' },
]);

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

/** Fixed, cosmetic-only options on an actually owned vehicle. */
export function styleGarageVehicle(save, vehicleId, kind, choice, at = Date.now()) {
  const entries = kind === 'rim' ? RIM_FINISHES : kind === 'neon' ? NEON_FINISHES : null;
  const entry = entries?.find(item => item.id === choice);
  const owned = save?.world?.garage?.vehicles;
  if (!entry || !Array.isArray(owned) || !owned.some(v => v?.id === vehicleId)) return null;
  const next = withVehicle(save, vehicleId, vehicle => ({
    ...vehicle, style: { ...vehicle.style, [kind]: entry.id },
  }), { at });
  return next ? { save: next, style: entry } : null;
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
