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
import { PAINTS, activeVehicleId, garageVehicles } from './garage.js';
import { readApartment } from './life/apartments.js';

/** How many vehicles the player can keep. */
export const GARAGE_CAP = 6;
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
  if (vehicles.length >= GARAGE_CAP) {
    return { ok: false, reason: `Your garage holds ${GARAGE_CAP} vehicles. Sell one first.` };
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

/**
 * Buy one class. Null when the purchase is refused; `canPurchase` says why.
 *
 * `at` stays the third positional argument, so the existing call sites and PR
 * #286's action handler keep working unchanged. `options.paint` is the colour
 * picked at the plinth: it is written into the same garage record the rest of
 * the game already reads, never into a second ownership ledger.
 */
export function purchaseVehicle(save, vehicleId, at = Date.now(), options = {}) {
  const check = canPurchase(save, vehicleId);
  if (!check.ok) return null;
  const config = vehicleConfig(vehicleId);
  const defaults = config.garageDefaults || {};
  const paint = normalizePaint(options?.paint);
  const vehicle = {
    id: config.id,
    name: defaults.name || config.name,
    plate: defaults.plate || 'TGG NEW',
    condition: Number(defaults.condition) || 100,
    fuel: Number(defaults.fuel) || 90,
    ...(paint ? { paint: paint.hex, paintId: paint.id } : {}),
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
/* ------------------------------------------------------- showroom floor --- */

/**
 * The physical showroom, as data.
 *
 * The scene renderer builds plinths, signage and triggers from this; nothing
 * here needs three.js, so the layout is testable headless and the same numbers
 * drive the renderer, the approach trigger and the test-drive start point.
 * `scene-district` is the walkable Meridian map the dealership sits on.
 */
export const SHOWROOM = Object.freeze({
  id: 'tgg-dealership',
  sceneId: 'scene-district',
  label: 'TGG Motor Group',
  position: { x: 34, z: -18 },
  approachRadius: 3.2,
  plinthRadius: 2.6,
  plinthRing: 9.5,
  testDriveRadius: 26,
  signHeight: 7.4,
});

function slotPose(index, count) {
  const angle = (index / Math.max(1, count)) * Math.PI * 2;
  return {
    x: Number((SHOWROOM.position.x + Math.cos(angle) * SHOWROOM.plinthRing).toFixed(2)),
    z: Number((SHOWROOM.position.z + Math.sin(angle) * SHOWROOM.plinthRing).toFixed(2)),
    heading: Number((angle + Math.PI / 2).toFixed(3)),
  };
}

/**
 * Every class on the floor, with its plinth pose, price and ownership mark.
 *
 * One slot per class, in `dealershipStock` order, so the plinth a player walks
 * up to is always the model they are looking at.
 */
export function showroomFloor(save) {
  const stock = dealershipStock(save);
  const count = stock.length;
  return {
    ...SHOWROOM,
    entry: { ...SHOWROOM.position, radius: SHOWROOM.approachRadius },
    slots: stock.map((entry, index) => ({
      ...entry,
      slot: index,
      plinth: { ...slotPose(index, count), radius: SHOWROOM.plinthRadius },
      inspectRadius: 1.9,
      testDriveStart: { x: SHOWROOM.position.x, z: SHOWROOM.position.z + 6, heading: 0 },
    })),
  };
}

/** The slot the player is standing at, or null. Nearest plinth wins. */
export function approachSlot(floor, player) {
  if (!floor || !Number.isFinite(player?.x) || !Number.isFinite(player?.z)) return null;
  let best = null;
  for (const slot of floor.slots) {
    const distance = Math.hypot(player.x - slot.plinth.x, player.z - slot.plinth.z);
    if (distance > slot.plinth.radius + floor.approachRadius) continue;
    if (!best || distance < best.distance) best = { slot, distance: Number(distance.toFixed(2)) };
  }
  return best;
}

/* --------------------------------------------------------------- paint --- */

/** Resolve a paint id or hex into the pair the garage record stores. */
export function normalizePaint(paint) {
  if (!paint) return null;
  if (typeof paint === 'string') {
    const named = PAINTS.find((entry) => entry.id === paint);
    if (named) return { id: named.id, hex: named.hex };
    const hex = paint.trim();
    return /^#[0-9a-f]{6}$/i.test(hex) ? { id: 'custom', hex: hex.toLowerCase() } : null;
  }
  if (typeof paint === 'object') {
    if (paint.id) {
      const resolved = normalizePaint(paint.id);
      if (resolved) return resolved;
    }
    if (paint.hex) return normalizePaint(paint.hex);
  }
  return null;
}

/** The paint choices the showroom offers at the plinth. */
export function paintOptions() {
  return PAINTS.map((entry) => ({ ...entry }));
}

/**
 * Repaint an owned vehicle in place. Only the paint fields change: plate,
 * condition, fuel and every other record field are carried through untouched.
 */
export function recolorVehicle(save, vehicleId, paint) {
  const resolved = normalizePaint(paint);
  if (!resolved) return null;
  const vehicles = garageVehicles(save);
  const index = vehicles.findIndex((vehicle) => vehicle.id === vehicleId);
  if (index < 0) return null;
  const next = vehicles.map((vehicle, i) => (
    i === index ? { ...vehicle, paint: resolved.hex, paintId: resolved.id } : vehicle
  ));
  return {
    save: withGarage(save, next, save?.world?.garage?.activeVehicleId || next[0]?.id || null, 0, Date.now()),
    paint: resolved,
    vehicle: next[index],
  };
}

/* ----------------------------------------------------------- test drive --- */

/**
 * Plan a test drive.
 *
 * A test drive must never take over the save's active vehicle: the plan is a
 * transient object the runtime holds in memory and the save is returned
 * untouched. The plan carries the vehicle the player arrived in, so the end of
 * the drive always puts them back in their own car.
 */
export function testDrivePlan(save, vehicleId, { at = Date.now(), returnTo = null } = {}) {
  if (!isVehicleType(vehicleId)) return { ok: false, reason: 'That model is not in the showroom.' };
  const vehicles = garageVehicles(save);
  const own = activeVehicleId(save);
  if (vehicleId === own) return { ok: false, reason: 'That is already your car.' };
  const active = vehicles.find((vehicle) => vehicle.id === own) || vehicles[0] || null;
  return {
    ok: true,
    vehicleId,
    name: vehicleConfig(vehicleId).name,
    price: vehiclePrice(vehicleId),
    previousVehicleId: active?.id || null,
    returnTo: returnTo || { x: SHOWROOM.position.x, z: SHOWROOM.position.z + 6, heading: 0 },
    startedAt: at,
    // Explicitly not written to the save: the ownership record is the single
    // ledger, and a test drive is not an ownership change.
    persisted: false,
  };
}

/**
 * Close a test drive: hand back the save (unchanged) and the vehicle the player
 * must be sitting in again. If the return vehicle was sold mid-drive, the first
 * owned vehicle is used instead and `restored` says so.
 */
export function endTestDrive(save, plan) {
  if (!plan?.ok) return { ok: false, reason: 'No test drive in progress.' };
  const vehicles = garageVehicles(save);
  const own = plan.previousVehicleId;
  const restored = vehicles.some((vehicle) => vehicle.id === own);
  const active = restored ? own : vehicles[0]?.id || null;
  return {
    ok: true,
    save,
    activeVehicleId: active,
    restored,
    vehicle: vehicles.find((vehicle) => vehicle.id === active) || null,
  };
}

/* ---------------------------------------------------------------- slots --- */

/**
 * The garage bays, with their persisted assignment.
 *
 * The assignment lives on the one garage record (`world.garage.slots`) as a
 * sparse list of vehicle ids. It is derived from the owned list when absent, so
 * an old save opens with its cars already parked.
 */
export function garageSlots(save) {
  const vehicles = garageVehicles(save);
  const owned = new Set(vehicles.map((vehicle) => vehicle.id));
  const saved = Array.isArray(save?.world?.garage?.slots) ? save.world.garage.slots : [];
  const slots = new Array(GARAGE_CAP).fill(null);
  const placed = new Set();
  for (let index = 0; index < GARAGE_CAP; index += 1) {
    const id = saved[index];
    if (id && owned.has(id) && !placed.has(id)) {
      slots[index] = id;
      placed.add(id);
    }
  }
  for (const vehicle of vehicles) {
    if (placed.has(vehicle.id)) continue;
    const free = slots.indexOf(null);
    if (free < 0) break;
    slots[free] = vehicle.id;
    placed.add(vehicle.id);
  }
  return slots.map((id, slot) => ({
    slot,
    vehicleId: id,
    vehicle: id ? vehicles.find((vehicle) => vehicle.id === id) || null : null,
    empty: !id,
  }));
}

/** Park an owned vehicle in a bay. A move into an occupied bay swaps the two. */
export function assignGarageSlot(save, vehicleId, slot) {
  const vehicles = garageVehicles(save);
  if (!vehicles.some((vehicle) => vehicle.id === vehicleId)) return null;
  if (!Number.isInteger(slot) || slot < 0 || slot >= GARAGE_CAP) return null;
  const current = garageSlots(save).map((entry) => entry.vehicleId);
  const from = current.indexOf(vehicleId);
  if (from === slot) return { save, slots: garageSlots(save), moved: false };
  const displaced = current[slot] || null;
  const next = [...current];
  next[slot] = vehicleId;
  if (from >= 0) next[from] = displaced;
  const nextSave = {
    ...save,
    world: {
      ...(save.world || {}),
      garage: { ...(save.world?.garage || {}), slots: next },
    },
  };
  return {
    save: nextSave,
    slots: garageSlots(nextSave),
    moved: true,
    swappedWith: displaced,
  };
}

/* ------------------------------------------------------------ retrieval --- */

/**
 * Where the player can pick a garage vehicle up.
 *
 * Both points are derived from save data that already exists: the family home
 * is the career's start scene, and the apartment only exists once its lease is
 * signed (the same record the apartment office writes). No second location
 * table is introduced.
 */
export function retrievalPoints(save) {
  const vehicles = garageVehicles(save);
  const active = vehicles.find((vehicle) => vehicle.id === activeVehicleId(save)) || vehicles[0] || null;
  const apartment = readApartment(save);
  return [
    {
      id: 'home',
      label: 'Family home driveway · Chester',
      sceneId: 'scene-family-home',
      spawn: { x: 0, z: -7, heading: 0 },
      available: true,
      vehicle: active,
    },
    {
      id: 'apartment',
      label: `721 East Apartments${apartment.unitId ? ` · unit ${String(apartment.unitId).toUpperCase()}` : ''}`,
      sceneId: 'scene-apartments',
      spawn: { x: 0, z: 24, heading: Math.PI },
      available: Boolean(apartment.lease),
      vehicle: apartment.lease ? active : null,
    },
  ];
}

/** The retrieval point for a scene, or null when the vehicle is not stored there. */
export function retrievalPointFor(save, sceneId) {
  return retrievalPoints(save).find((point) => point.sceneId === sceneId && point.available) || null;
}
