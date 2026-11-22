/**
 * TGG World — garage service.
 *
 * Owned vehicles carry condition and fuel in the save. Driving burns fuel, a
 * traffic fine dents condition, and the phone's Garage section pays to put
 * either back. Pure save math: the phone renders quotes, `main.js` persists.
 */

export const GARAGE_MAX = 100;
export const REPAIR_COST_PER_POINT = 6;
export const FUEL_COST_PER_POINT = 4;
export const FUEL_PER_METER = 0.05;

const clamp = (value) => Math.max(0, Math.min(GARAGE_MAX, Math.round(value * 10) / 10));

export function garageVehicles(save) {
  const vehicles = save?.world?.garage?.vehicles;
  if (Array.isArray(vehicles) && vehicles.length) return vehicles;
  return [{ id: 'cargo-van', name: 'Meridian Cargo Van', plate: 'TGG 808', condition: GARAGE_MAX, fuel: 82 }];
}

export function activeVehicleId(save) {
  return save?.world?.garage?.activeVehicleId || garageVehicles(save)[0]?.id || 'cargo-van';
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

/** Burn fuel for distance driven. Returns the save only when the meter moved. */
export function burnFuel(save, vehicleId, meters, at = Date.now()) {
  if (!(meters > 0)) return null;
  const vehicle = garageVehicles(save).find((entry) => entry.id === vehicleId);
  if (!vehicle || vehicle.fuel <= 0) return null;
  const fuel = clamp((Number(vehicle.fuel) || 0) - meters * FUEL_PER_METER);
  if (fuel === vehicle.fuel) return null;
  return withVehicle(save, vehicleId, (entry) => ({ ...entry, fuel }), { at });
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
