/**
 * TGG World — the dealership.
 *
 * The garage services a vehicle you already own (repair, refuel, paint). This
 * is the other half of the loop: buying a class you do not own yet, and selling
 * one back when you want the cash. Pure save maths, like `garage.js` — the
 * phone renders the stock and quotes, `main.js` persists.
 *
 * Prices are derived from the vehicle definition itself (top speed,
 * acceleration, seats, instrument range), so a class added to `vehicle-config`
 * is priced and stocked without touching this file.
 *
 * Ownership compatibility: a vehicle is identified by its class id, which is
 * exactly what the existing garage records use. An old save's vehicles keep
 * their names, plates, paint, condition and fuel; nothing here rewrites them.
 */
import { VEHICLE_IDS, vehicleConfig, isVehicleType } from './game/vehicle-config.js';
import { garageVehicles } from './garage.js';
import { levelForXp } from './avatar-config.js';
import { MOTORS_IDS } from './game/motors-archetypes.js';

/** How many vehicles the player can keep. */
export const GARAGE_CAP = 6;
/** These showroom bays do not evict legacy vehicles or rewrite their saves. */
export const MOTORS_GARAGE_CAP = MOTORS_IDS.length;
export const TOTAL_GARAGE_CAP = GARAGE_CAP + MOTORS_GARAGE_CAP;
/** Resale pays this share of the showroom price. */
export const RESALE_RATE = 0.62;

const round50 = (value) => Math.round(value / 50) * 50;

/**
 * Showroom price for a class, in dollars. Deterministic for a given config, so
 * a quote never moves between sessions.
 */
export function vehiclePrice(vehicleId) {
  if (!isVehicleType(vehicleId)) return null;
  const config = vehicleConfig(vehicleId);
  const tuning = config.tuning || {};
  const seats = Array.isArray(config.seats) ? config.seats.length : 2;
  const topKmh = Number(config.instruments?.maxSpeedKmh) || 120;
  const raw = 6000
    + (Number(tuning.maxSpeed) || 0) * 210
    + (Number(tuning.acceleration) || 0) * 190
    + seats * 420
    + topKmh * 18;
  return round50(raw);
}

/** What the dealer pays for a class. */
export function resaleValue(vehicleId) {
  const price = vehiclePrice(vehicleId);
  return price == null ? null : round50(price * RESALE_RATE);
}

function ownedIds(save) {
  return new Set(garageVehicles(save).map((vehicle) => vehicle.id));
}

/**
 * The showroom, with the classes the player already owns marked. Every class
 * in the game is on the floor; the dealership does not invent models.
 */
export function dealershipStock(save) {
  const owned = ownedIds(save);
  return VEHICLE_IDS.map((id) => {
    const config = vehicleConfig(id);
    return {
      id,
      name: config.name,
      shortName: config.shortName,
      bodyStyle: config.bodyStyle,
      seats: config.seats.length,
      paint: config.paint,
      price: vehiclePrice(id),
      resale: resaleValue(id),
      owned: owned.has(id),
      motors: config.motors || null,
      purchaseReason: !owned.has(id) ? (canPurchase(save,id).reason || '') : '',
    };
  });
}

/** Why a purchase is refused, or ok. */
export function canPurchase(save, vehicleId) {
  if (!isVehicleType(vehicleId)) return { ok: false, reason: 'That model is not in the showroom.' };
  const vehicles = garageVehicles(save);
  const price = vehiclePrice(vehicleId);
  if (vehicles.some((vehicle) => vehicle.id === vehicleId)) {
    return { ok: false, reason: 'You already own that model.' };
  }
  const config = vehicleConfig(vehicleId);
  const legacyCount = vehicles.filter(row=>!MOTORS_IDS.includes(row.id)).length;
  const motorsCount = vehicles.length-legacyCount;
  if (!config.motors && legacyCount >= GARAGE_CAP) {
    return { ok: false, reason: `Your garage holds ${GARAGE_CAP} standard vehicles. Sell one first.` };
  }
  if (config.motors && motorsCount >= MOTORS_GARAGE_CAP) {
    return { ok: false, reason: 'Your TGG Motors collection is full. Sell one first.' };
  }
  // Rank is the same crown/level ladder shown on the HUD. A profile can have
  // an old cached level, so recompute from its saved XP as well.
  const rank = Math.max(levelForXp(save?.profile?.xp ?? save?.progress?.xp ?? 0).level,Number(save?.progress?.level)||1);
  if (config.motors?.unlockRank > rank) {
    return { ok: false, reason: `Unlocks at Career Rank ${config.motors.unlockRank}.` };
  }
  const cash = Number(save?.profile?.cash) || 0;
  if (cash < price) {
    return { ok: false, reason: `You need $${(price - cash).toLocaleString('en-US')} more.` };
  }
  return { ok: true, price };
}

function withGarage(save, vehicles, activeVehicleId, cash, at) {
  return {
    ...save,
    profile: { ...save.profile, cash: Math.max(0, (Number(save.profile?.cash) || 0) + cash) },
    world: {
      ...(save.world || {}),
      garage: {
        ...(save.world?.garage || {}),
        activeVehicleId,
        vehicles,
      },
    },
    modified: at,
  };
}

/** Buy one class. Null when the purchase is refused; `canPurchase` says why. */
export function purchaseVehicle(save, vehicleId, at = Date.now()) {
  const check = canPurchase(save, vehicleId);
  if (!check.ok) return null;
  const config = vehicleConfig(vehicleId);
  const defaults = config.garageDefaults || {};
  const vehicle = {
    id: config.id,
    name: defaults.name || config.name,
    plate: defaults.plate || 'TGG NEW',
    condition: Number(defaults.condition) || 100,
    fuel: Number(defaults.fuel) || 90,
  };
  const vehicles = [...garageVehicles(save), vehicle];
  const activeVehicleId = save?.world?.garage?.activeVehicleId || vehicles[0]?.id || vehicle.id;
  return {
    save: withGarage(save, vehicles, activeVehicleId, -check.price, at),
    vehicle,
    price: check.price,
    line: `${vehicle.name} bought · -$${check.price.toLocaleString('en-US')}`,
  };
}

/** Why a sale is refused, or ok. */
export function canSell(save, vehicleId) {
  const vehicles = garageVehicles(save);
  const vehicle = vehicles.find((entry) => entry.id === vehicleId);
  if (!vehicle) return { ok: false, reason: 'You do not own that vehicle.' };
  if (vehicle.starterGrant) return { ok: false, reason: 'Keep the included Coupe 808; it cannot be resold.' };
  if (vehicles.length <= 1) return { ok: false, reason: 'Keep at least one vehicle in the garage.' };
  return { ok: true, price: resaleValue(vehicleId) || 0, vehicle };
}

/**
 * Sell one class. The active vehicle moves to the next car in the garage, so a
 * sale can never leave the player with no active vehicle.
 */
export function sellVehicle(save, vehicleId, at = Date.now()) {
  const check = canSell(save, vehicleId);
  if (!check.ok) return null;
  const remaining = garageVehicles(save).filter((vehicle) => vehicle.id !== vehicleId);
  const currentActive = save?.world?.garage?.activeVehicleId || vehicleId;
  const activeVehicleId = remaining.some((vehicle) => vehicle.id === currentActive)
    ? currentActive
    : remaining[0]?.id || null;
  return {
    save: withGarage(save, remaining, activeVehicleId, check.price, at),
    price: check.price,
    sold: check.vehicle,
    line: `${check.vehicle.name} sold · +$${check.price.toLocaleString('en-US')}`,
  };
}
