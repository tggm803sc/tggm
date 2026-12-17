/** Player-facing Uptown Exotics transactions. Every mutation is a single save. */
import { dealershipStock, purchaseVehicle } from './dealership.js';
import { garageVehicles } from './garage.js';
import { isVehicleType, vehicleConfig } from './game/vehicle-config.js';
import { MIDNIGHT_RIVALS } from './act2-rival-race.js';

export const EXOTIC_DEALER_ID = 'uptown-exotics';
export const WRAP_FINISHES = Object.freeze([
  Object.freeze({ id: 'metallic', label: 'Metallic', price: 720 }),
  Object.freeze({ id: 'matte', label: 'Matte', price: 560 }),
]);
export const DRIFT_TUNES = Object.freeze([
  Object.freeze({ id: 'street', label: 'Factory street', price: 0, yaw: 1, steering: 1 }),
  Object.freeze({ id: 'sweep', label: 'Sweep · predictable rotation', price: 480, yaw: 1.24, steering: 1.12 }),
  Object.freeze({ id: 'tandem', label: 'Tandem · sharper rotation', price: 860, yaw: 1.42, steering: 1.23 }),
]);
const wrapFinish = id => WRAP_FINISHES.find(finish => finish.id === id);
const driftTune = id => DRIFT_TUNES.find(tune => tune.id === id);
const validColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
const carRecord = (save, id) => save?.world?.garage?.vehicles?.find?.(vehicle => vehicle?.id === id);
const isStudioVehicle = vehicle => Boolean(vehicle?.id && isVehicleType(vehicle.id)
  && (vehicleConfig(vehicle.id).dealership === EXOTIC_DEALER_ID || vehicle.midnightPrize === true));

/**
 * Show real titles from the ownership records and the existing verified
 * Midnight Ladder wager receipts. A lost or sold car never becomes a new
 * claim; the ledger is read-only and carries no second settlement path.
 */
export function exoticTitleVault(save) {
  const vehicles = garageVehicles(save);
  const held = vehicles.filter(isStudioVehicle).map(vehicle => ({
    id: vehicle.id,
    title: vehicle.name || vehicleConfig(vehicle.id).name,
    plate: vehicle.plate || 'Pending plate',
    source: vehicle.midnightPrize === true ? 'Midnight Ladder pink slip' : 'Uptown Exotics purchase',
  }));
  const records = save?.world?.midnightRivals?.results;
  const raw = Array.isArray(records) ? records.slice(-96) : [];
  const recent = raw.filter(ticket => ticket?.kind === 'car' && ['won', 'lost', 'tied'].includes(ticket.outcome))
    .flatMap(ticket => {
      const rival = MIDNIGHT_RIVALS.find(item => item.id === ticket.rivalId);
      if (!rival || !isVehicleType(ticket.stakeId)) return [];
      return [{
        id: String(ticket.id),
        outcome: ticket.outcome,
        title: ticket.outcome === 'won' ? rival.carName : vehicleConfig(ticket.stakeId).name,
        rival: rival.name,
        at: Number.isFinite(ticket.at) ? ticket.at : null,
      }];
    }).reverse();
  return { held, recent };
}

export function exoticDealerView(save) {
  return {
    cash: Math.max(0, Number(save?.profile?.cash) || 0),
    stock: dealershipStock(save, { dealership: EXOTIC_DEALER_ID }).map(row => ({
      ...row, speedKmh: Math.round(vehicleConfig(row.id).tuning.maxSpeed * 3.6),
    })),
    cars: garageVehicles(save).filter(isStudioVehicle).map(vehicle => ({
      id: vehicle.id,
      name: vehicle.name || vehicleConfig(vehicle.id).name,
      paint: validColor(vehicle.paint) ? vehicle.paint : vehicleConfig(vehicle.id).paint,
      finish: wrapFinish(vehicle.wrap?.finish)?.id || null,
      drift: driftTune(vehicle.tuning?.drift)?.id || 'street',
      driftUnlocked: Array.isArray(vehicle.tuning?.driftUnlocked) ? vehicle.tuning.driftUnlocked.filter(id => id === 'sweep' || id === 'tandem') : [],
    })),
    titles: exoticTitleVault(save),
  };
}

/** Every purchase, wrap and upgrade requires the caller's local service confirmation. */
export function applyExoticDealer(save, request = {}, { missionId = null, at = Date.now() } = {}) {
  const fail = reason => ({ ok: false, save, reason });
  const { kind, id, wrap, tune, confirmed } = request || {};
  if (!save?.profile || !Number.isFinite(save.profile.cash)) return fail('No playable career is loaded.');
  if (missionId || save.session) return fail('Finish the current mission before using the showroom or wrap studio.');
  if (confirmed !== true) return fail('Review the quoted service and confirm the exact choice.');
  if (kind === 'buy') {
    if (!isVehicleType(id) || vehicleConfig(id).dealership !== EXOTIC_DEALER_ID) return fail('This showroom does not stock that model.');
    const result = purchaseVehicle(save, id, at, { dealership: EXOTIC_DEALER_ID });
    return result ? { ok: true, ...result } : fail('Purchase unavailable. Check the price, garage capacity and ownership.');
  }
  const record = carRecord(save, id);
  if (!isStudioVehicle(record)) return fail('Bring an owned hypercar or a valid Midnight Ladder prize title.');
  let price, patch, label;
  if (kind === 'wrap') {
    const finish = wrapFinish(wrap?.finish);
    if (!finish || !validColor(wrap?.color)) return fail('Choose a real wrap finish and six-digit paint colour.');
    const color = wrap.color.toLowerCase();
    if (record.paint?.toLowerCase?.() === color && record.wrap?.finish === finish.id) return fail('That exact wrap is already installed.');
    price = finish.price;
    patch = { paint: color, wrap: { finish: finish.id } };
    label = `${finish.label} wrap applied`;
  } else if (kind === 'tune') {
    const next = driftTune(tune);
    if (!next) return fail('That tuning setup is not on the alignment rack.');
    if ((driftTune(record.tuning?.drift)?.id || 'street') === next.id) return fail('That drift setup is already selected.');
    const unlocked = Array.isArray(record.tuning?.driftUnlocked)
      ? record.tuning.driftUnlocked.filter(item => item === 'sweep' || item === 'tandem') : [];
    // A paid preset is a workshop unlock for this particular title, so moving
    // between factory and unlocked settings does not charge the player twice.
    if (record.tuning?.drift === 'sweep' || record.tuning?.drift === 'tandem') unlocked.push(record.tuning.drift);
    price = unlocked.includes(next.id) ? 0 : next.price;
    if (next.price > 0) unlocked.push(next.id);
    patch = { tuning: { ...record.tuning, drift: next.id, driftUnlocked: [...new Set(unlocked)] } };
    label = `${next.label} selected`;
  } else return fail('Unknown showroom service.');
  if (save.profile.cash < price) return fail(`The service costs $${price.toLocaleString('en-US')}.`);
  const garage = save.world.garage;
  const changed = { ...record, ...patch };
  return {
    ok: true, price, vehicle: changed,
    save: {
      ...save, profile: { ...save.profile, cash: save.profile.cash - price },
      world: { ...save.world, garage: { ...garage, vehicles: garage.vehicles.map(vehicle => vehicle === record ? changed : vehicle) } },
      modified: at,
    },
    line: `${record.name || id} · ${label}${price ? ` · -$${price.toLocaleString('en-US')}` : ''}`,
  };
}

/** Real drive tuning, bounded and confined to an owned matching title. */
export function exoticDrivingTune(base, owned) {
  if (!base || !isStudioVehicle(owned)) return base;
  const tune = driftTune(owned.tuning?.drift);
  if (!tune || tune.id === 'street') return base;
  return {
    ...base,
    maxSteer: Math.min(0.66, base.maxSteer * tune.steering),
    handbrakeYaw: Math.min(2.3, base.handbrakeYaw * tune.yaw),
  };
}
