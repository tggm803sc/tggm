// Midnight Ladder adds optional stakes to the fictional Exit 78 closed course.
// No real money, music files, borrowed cars, or required career vehicles enter it.
import { GARAGE_CAP } from './dealership.js';
import { DEFAULT_VEHICLE_ID, garageVehicles } from './garage.js';
import { isVehicleType } from './game/vehicle-config.js';
import { EXIT78_CIRCUIT } from './exit78-circuit.js';
import { EXIT78_TRIAL, exit78Route } from './exit78-race.js';
import { SAVE_KEY, validateSave } from './save.js';

export const MIDNIGHT_RIVALS = Object.freeze([
  Object.freeze({ id: 'noir', name: 'Nia “Noir” Mercer', seconds: 5.8, paint: '#8d59db',
    vehicle: 'sports-coupe', carName: 'Noir’s Violet Vortex', stem: 'noir-afterhours' }),
  Object.freeze({ id: 'relay', name: 'Dante “Relay” Price', seconds: 4.8, paint: '#eaa34d',
    vehicle: 'muscle-car', carName: 'Relay’s Gold Rumble', stem: 'relay-redline' }),
  Object.freeze({ id: 'switchback', name: 'Imani “Switchback” Vale', crew: 'Goldline Circuit Crew',
    route: EXIT78_CIRCUIT.id, seconds: 31, paint: '#c2ef5d', vehicle: 'performance-sedan',
    carName: 'Switchback’s Citron RS', stem: 'switchback-last-lap' }),
]);
const STEMS = Object.freeze({
  'jordan-midnight': 'Midnight Desk · exclusive stem rights',
  'noir-afterhours': 'Violet Afterhours · exclusive stem rights',
  'relay-redline': 'Goldline Loop · exclusive stem rights',
  'switchback-last-lap': 'Last Lap · exclusive stem rights',
});
const initialStems = ['jordan-midnight'];
const raceState = (save) => save?.world?.midnightRivals || {};
function stemsFor(save) {
  const held = raceState(save).stems;
  return Array.isArray(held) ? [...new Set(held.filter((id) => Object.hasOwn(STEMS, id)))] : [...initialStems];
}
const resultsFor = (save) => Array.isArray(raceState(save).results) ? raceState(save).results : [];

export function rivalRaceOffers(save) {
  const vehicles = garageVehicles(save);
  const active = save?.world?.garage?.activeVehicleId || vehicles[0]?.id;
  const required = new Set([DEFAULT_VEHICLE_ID, 'cargo-van', 'motorcycle', active, save?.world?.entry?.vehicleId]);
  const cars = vehicles.filter((v) => isVehicleType(v.id) && !required.has(v.id)
    && (typeof v.paint === 'string' && /^#[0-9a-f]{6}$/i.test(v.paint) || v.tuning?.ecu || v.midnightPrize))
    .map(({ id, name, paint, tuning }) => ({ id, name: name || id, paint, tuned: !!tuning?.ecu }));
  const stems = stemsFor(save).map((id) => ({ id, name: STEMS[id] }));
  const results = resultsFor(save);
  return MIDNIGHT_RIVALS.map((rival) => {
    const modeWon = (kind) => results.some((r) => r.rivalId === rival.id && r.kind === kind && r.outcome === 'won');
    return {
      ...rival,
      carStakes: modeWon('car') || vehicles.length >= GARAGE_CAP || vehicles.some(({ id }) => id === rival.vehicle) ? []
        : cars.filter(({ id }) => id !== rival.vehicle),
      stemStakes: modeWon('stem') || stems.some(({ id }) => id === rival.stem) ? []
        : stems.filter(({ id }) => id !== rival.stem),
      stemName: STEMS[rival.stem],
    };
  });
}

const backupKey = (slot) => `${SAVE_KEY}:midnight-pre-wager:${encodeURIComponent(slot)}`;
// The latest verified backup is bounded to one per career slot. Refuse wagers
// if durable storage is unavailable: never fall back to ephemeral memory.
export function protectRivalCareer(save, storage, id, at) {
  if (!validateSave(save).ok || !save.profile?.id || typeof id !== 'string' || !id
      || !Number.isFinite(at) || !storage) return { ok: false };
  try {
    const key = backupKey(save.slot);
    const raw = JSON.stringify({ format: 'tgg-world-midnight-backup', version: 1, id, at, save });
    storage.setItem(key, raw);
    if (storage.getItem(key) !== raw) return { ok: false };
    return { ok: true, raw };
  } catch {
    return { ok: false };
  }
}

export function readRivalBackup(save, storage) {
  try {
    if (!save?.slot || !save.profile?.id) return null;
    const raw = storage?.getItem(backupKey(save.slot));
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data.format === 'tgg-world-midnight-backup' && data.version === 1
      && data.save?.profile?.id === save.profile.id && data.save.slot === save.slot
      && validateSave(data.save).ok ? raw : null;
  } catch {
    return null;
  }
}

export function beginRivalRace(save, { rivalId, kind, stakeId, confirmed } = {}, { storage, id, at = Date.now() } = {}) {
  if (!validateSave(save).ok || !save.profile?.id || save.session)
    return { ok: false, reason: 'Finish the current career mission before entering a wager.' };
  if (confirmed !== true || !['car', 'stem'].includes(kind))
    return { ok: false, reason: 'Confirm the exact fictional stake before staging.' };
  const offer = rivalRaceOffers(save).find((rival) => rival.id === rivalId);
  const stake = offer?.[kind === 'car' ? 'carStakes' : 'stemStakes'].find((item) => item.id === stakeId);
  if (!stake) return { ok: false, reason: 'This stake or rival prize is no longer available.' };
  if (resultsFor(save).some((item) => item.id === id))
    return { ok: false, reason: 'This entry has already been used.' };
  const backup = protectRivalCareer(save, storage, id, at);
  if (!backup.ok) return { ok: false, reason: 'Career backup could not be verified. No stake was placed.' };
  return { ok: true, ticket: Object.freeze({
    id, rivalId, kind, stakeId, stakeName: stake.name, route: offer.route || EXIT78_TRIAL.id,
    slot: save.slot, profileId: save.profile.id, revision: Number(save.revision) || 0,
    paint: stake.paint, tuned: stake.tuned,
  }) };
}

export function settleRivalRace(save, ticket, race, at = Date.now()) {
  const fail = (reason) => ({ ok: false, reason, save });
  if (!ticket?.id || !['car', 'stem'].includes(ticket.kind) || !save?.profile?.id
      || save.slot !== ticket.slot || save.profile.id !== ticket.profileId || save.session)
    return fail('This round belongs to a different career or mission.');
  const previous = resultsFor(save);
  const found = previous.find((item) => item.id === ticket.id);
  if (found) return { ok: true, already: true, outcome: found.outcome, save };
  if ((Number(save.revision) || 0) !== ticket.revision) return fail('Your career changed during the race; no stake was transferred.');
  const rival = rivalRaceOffers(save).find((entry) => entry.id === ticket.rivalId);
  if (!rival?.[ticket.kind === 'car' ? 'carStakes' : 'stemStakes'].some(({ id }) => id === ticket.stakeId))
    return fail('This stake or prize changed; no transfer was made.');
  const event = exit78Route(rival.route || EXIT78_TRIAL.id);
  if (ticket.route !== event.id || race?.route !== event.id || race.rollingStarted !== true
      || !['finished', 'timed-out', 'aborted'].includes(race.phase) || !Number.isFinite(race.seconds)
      || race.seconds < 0 || race.seconds > event.maxSeconds
      || (race.phase === 'finished' && (race.gate !== event.gates.length || race.seconds <= 0)))
    return fail('The round did not produce a valid rolling-start result.');
  const milliseconds = Math.round(race.seconds * 1000);
  const rivalTime = Math.round(rival.seconds * 1000);
  const outcome = race.phase === 'finished' && milliseconds < rivalTime ? 'won'
    : race.phase === 'finished' && milliseconds === rivalTime ? 'tied' : 'lost';
  let world = { ...save.world };
  let stems = stemsFor(save);
  if (ticket.kind === 'car' && outcome !== 'tied') {
    const oldGarage = save.world?.garage || {};
    const vehicles = garageVehicles(save);
    const next = outcome === 'won' ? [...vehicles, {
      id: rival.vehicle, name: rival.carName, plate: 'TGG MID', paint: rival.paint,
      condition: 100, fuel: 92, midnightPrize: true,
    }] : vehicles.filter(({ id }) => id !== ticket.stakeId);
    if (next.length === 0 || next.length > GARAGE_CAP || new Set(next.map(({ id }) => id)).size !== next.length)
      return fail('Garage capacity changed; no stake was transferred.');
    world.garage = { ...oldGarage, vehicles: next };
  }
  if (ticket.kind === 'stem') {
    if (outcome === 'won') stems = [...stems, rival.stem];
    if (outcome === 'lost') stems = stems.filter((id) => id !== ticket.stakeId);
  }
  const result = { id: ticket.id, route: event.id, kind: ticket.kind, rivalId: rival.id, stakeId: ticket.stakeId, outcome, at };
  world.midnightRivals = { stems, results: [...previous, result].slice(-96) };
  return { ok: true, outcome, save: { ...save, world, modified: at }, result };
}
