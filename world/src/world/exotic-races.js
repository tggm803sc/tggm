/**
 * Stakes for two barricaded, fictional courses. This module only accepts the
 * game's saved currency and eligible owned spare cars. There is no external
 * payment, matchmaking, conversion, or settlement service.
 */
import { protectRivalCareer } from './act2-rival-race.js';
import { GARAGE_CAP } from './dealership.js';
import { DEFAULT_VEHICLE_ID, activeVehicleId } from './garage.js';
import { isVehicleType } from './game/vehicle-config.js';
import { validateSave } from './save.js';

const course = (fields) => Object.freeze({
  scene: 'scene-corridor', laneX: 25, maxSeconds: 48, nitrousSeconds: 2.5,
  ...fields,
  start: Object.freeze({ x: 25, radius: 5, z: fields.start }),
  gates: Object.freeze(fields.gates),
});

export const EXOTIC_RIVAL_COURSES = Object.freeze({
  north: course({
    id: 'exotic-i77-north-closed', title: 'I-77 North · Closed Circuit',
    start: 120, gates: [139, 169, 204], heading: 0, minZ: 105, maxZ: 219, halfWidth: 5.2,
  }),
  harbor: course({
    id: 'exotic-harbor-row-closed', scene: 'scene-district', title: 'Harbor Row · Closed Circuit',
    start: 192, gates: [175, 150, 124, 100], heading: Math.PI, minZ: 86, maxZ: 207, halfWidth: 4.5,
  }),
});

const team = (row) => Object.freeze(row);
const TEAMS = Object.freeze({
  north: Object.freeze([
    team({ id: 'static-order', name: 'Static Order · Relay Zero', seconds: 7.30,
      vehicle: 'sports-coupe', carName: 'Static Order · Neon Vortex', paint: '#775dd5', cashStake: 150, cashPrize: 300 }),
    team({ id: 'vault-syndicate', name: 'Vault Syndicate · Lockstep', seconds: 6.65,
      vehicle: 'electric-sedan', carName: 'Vault Syndicate · Gold Current', paint: '#be9447', cashStake: 260, cashPrize: 540 }),
  ]),
  harbor: Object.freeze([
    team({ id: 'salt-kings', name: 'Salt Kings · Breakwater', seconds: 7.65,
      vehicle: 'muscle-car', carName: 'Salt Kings · Harbor Rumble', paint: '#226d70', cashStake: 180, cashPrize: 375 }),
    team({ id: 'vault-syndicate', name: 'Vault Syndicate · Dock Cipher', seconds: 6.90,
      vehicle: 'performance-sedan', carName: 'Vault Syndicate · Dockline GT', paint: '#693e70', cashStake: 300, cashPrize: 625 }),
  ]),
});

const boundedId = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,71}$/i.test(value);
const stateOf = (save) => save?.world?.exoticRivals || {};
const resultsOf = (save) => Array.isArray(stateOf(save).results) ? stateOf(save).results.slice(-96) : [];
const garageOf = (save) => Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
const cashOf = (save) => Number.isFinite(save?.profile?.cash) ? save.profile.cash : 0;
const careerDay = (save) => Number.isSafeInteger(save?.world?.day) && save.world.day > 0 ? save.world.day : 1;
const revOf = (save) => Math.max(0, Number(save?.revision) || 0);
const offerKey = (courseId, rivalId) => courseId + ':' + rivalId;
const venueTeams = (courseId) => Object.hasOwn(TEAMS, courseId) ? TEAMS[courseId] : [];
const active = new WeakMap();

function ownedCar(car) {
  return car && isVehicleType(car.id) && car.owned !== false && !car.loaned && !car.borrowed
    && !car.temporary && !car.rental && !car.missionLoan && !car.missionVehicle;
}

function availableSpares(save, vehicles) {
  if (new Set(vehicles.filter(ownedCar).map(({ id }) => id)).size < 2) return [];
  // Protect the common starter and any model used by an alternate opening
  // profile, the currently retrieved vehicle, and special/loan/mission cars.
  const protectedIds = new Set([
    DEFAULT_VEHICLE_ID, 'cargo-van', 'motorcycle', activeVehicleId(save),
    save.world?.entry?.vehicleId, save.world?.position?.vehicle?.id, save.world?.garage?.loan?.vehicleId,
  ]);
  const unique = new Set();
  return vehicles.filter((car) => ownedCar(car) && !protectedIds.has(car.id) && !unique.has(car.id)
    && unique.add(car.id) && !car.starter && !car.protected
    && Number.isFinite(car.condition) && car.condition > 0 && Number.isFinite(car.fuel) && car.fuel > 0)
    .map((car) => ({
      id: car.id, name: typeof car.name === 'string' ? car.name.slice(0, 80) : car.id,
      paint: typeof car.paint === 'string' && /^#[a-f\d]{6}$/i.test(car.paint) ? car.paint : undefined,
      tuned: typeof car.tuning?.ecu === 'string',
    }));
}

export function exoticRaceOffers(save, courseId) {
  if (typeof courseId !== 'string' || !save || !validateSave(save).ok) return [];
  const vehicles = garageOf(save);
  const candidates = availableSpares(save, vehicles);
  const day = careerDay(save);
  const state = stateOf(save);
  return venueTeams(courseId).map((rival) => {
    const key = offerKey(courseId, rival.id);
    const cleared = Array.isArray(state.clearedCars) && state.clearedCars.includes(key);
    const wonAt = state.paidCashDay?.[key];
    const allowed = !save.session && save?.world?.entry?.starterGaragePending !== true;
    return {
      ...rival, courseId,
      carStakes: !allowed || cleared || vehicles.length >= GARAGE_CAP || vehicles.some((car) => car?.id === rival.vehicle)
        ? [] : candidates.filter((car) => car.id !== rival.vehicle),
      cashStakes: !allowed || (Number.isSafeInteger(wonAt) && wonAt >= day) || cashOf(save) < rival.cashStake
        ? [] : [{ id: 'cash', name: `$${rival.cashStake} in-game cash`, amount: rival.cashStake }],
    };
  });
}

function matchingStake(offer, kind, stakeId) {
  return offer?.[kind === 'car' ? 'carStakes' : 'cashStakes'].find((stake) => stake.id === stakeId);
}

export function beginExoticRace(save, { courseId, rivalId, kind, stakeId, confirmed } = {},
  { storage, id, at = Date.now() } = {}) {
  if (!validateSave(save).ok || !save.profile?.id || save.session)
    return { ok: false, reason: 'Finish the current career mission before staging a race.' };
  if (confirmed !== true || !['car', 'cash'].includes(kind) || !boundedId(id) || !Number.isFinite(at))
    return { ok: false, reason: 'Confirm the exact in-game stake before staging.' };
  const rival = exoticRaceOffers(save, courseId).find((item) => item.id === rivalId);
  const stake = matchingStake(rival, kind, stakeId);
  if (!stake || resultsOf(save).some((item) => item?.id === id))
    return { ok: false, reason: 'That entry has been used or the exact stake is not available.' };
  if (!protectRivalCareer(save, storage, id, at).ok)
    return { ok: false, reason: 'Career backup could not be verified. No stake was transferred.' };
  const ticket = Object.freeze({
    id, courseId, rivalId, kind, stakeId, stakeName: stake.name, amount: stake.amount,
    slot: save.slot, profileId: save.profile.id, revision: revOf(save), day: careerDay(save),
    paint: stake.paint, tuned: stake.tuned,
  });
  active.set(ticket, { settled: false });
  return { ok: true, ticket };
}

function validRace(course, race) {
  if (!course || race?.route !== course.id || race.rollingStarted !== true ||
    !['finished', 'timed-out', 'aborted'].includes(race.phase) || !Number.isFinite(race.seconds) ||
    race.seconds < 0 || race.seconds > course.maxSeconds || !Number.isInteger(race.gate) ||
    race.gate < 0 || race.gate > course.gates.length) return false;
  if (race.phase === 'timed-out') return race.seconds === course.maxSeconds && race.gate < course.gates.length;
  if (race.phase === 'aborted') return race.gate < course.gates.length;
  if (race.gate !== course.gates.length || !Number.isFinite(race.previous?.x) ||
    !Number.isFinite(race.previous?.z) || race.seconds >= course.maxSeconds) return false;
  const finish = course.gates.at(-1);
  const direction = course.gates[0] > course.start.z ? 1 : -1;
  // Ignore impossible times/receipts and require the same side of the line
  // as the swept simulation. 55 m/s also covers every staged boost spec.
  const minTime = (Math.abs(finish - course.start.z) - course.start.radius) / 55;
  return race.seconds >= minTime && direction * (race.previous.z - finish) >= 0
    && Math.abs(race.previous.z - finish) <= 16 && Math.abs(race.previous.x - course.laneX) <= (course.halfWidth + .75);
}

export function settleExoticRace(save, ticket, race, at = Date.now()) {
  const fail = (reason) => ({ ok: false, reason, save });
  const authorization = ticket && active.get(ticket);
  if (!authorization || !Number.isFinite(at) || !validateSave(save).ok || !save.profile?.id ||
    save.slot !== ticket.slot || save.profile.id !== ticket.profileId || save.session)
    return fail('This round was not staged in the current career.');
  const previous = resultsOf(save);
  const prior = previous.find((item) => item?.id === ticket.id && item.courseId === ticket.courseId && item.rivalId === ticket.rivalId);
  if (prior) return { ok: true, already: true, outcome: prior.outcome, save };
  if (authorization.settled || revOf(save) !== ticket.revision || careerDay(save) !== ticket.day)
    return fail('Your career changed during the race; no stake was transferred.');
  const rival = exoticRaceOffers(save, ticket.courseId).find((item) => item.id === ticket.rivalId);
  const stake = matchingStake(rival, ticket.kind, ticket.stakeId);
  if (!stake || stake.amount !== ticket.amount)
    return fail('The exact stake or prize changed; no transfer was made.');
  if (!validRace(EXOTIC_RIVAL_COURSES[ticket.courseId], race))
    return fail('The round did not produce a valid rolling-start result.');

  const elapsed = Math.round(race.seconds * 1000);
  const target = Math.round(rival.seconds * 1000);
  const outcome = race.phase === 'finished' && elapsed < target ? 'won' :
    race.phase === 'finished' && elapsed === target ? 'tied' : 'lost';
  const world = { ...save.world };
  let profile = save.profile;
  const ledger = stateOf(save);
  const keys = Object.keys(TEAMS).flatMap((id) => TEAMS[id].map((row) => offerKey(id, row.id)));
  const clearedCars = Array.isArray(ledger.clearedCars) ? [...new Set(ledger.clearedCars.filter((key) => keys.includes(key)))] : [];
  const paidCashDay = Object.fromEntries(keys.filter((key) => Number.isSafeInteger(ledger.paidCashDay?.[key]) && ledger.paidCashDay[key] > 0)
    .map((key) => [key, ledger.paidCashDay[key]]));
  const key = offerKey(ticket.courseId, rival.id);
  let cashDelta = 0;
  if (ticket.kind === 'car' && outcome !== 'tied') {
    const vehicles = garageOf(save);
    const remaining = outcome === 'lost' ? vehicles.filter((row) => row.id !== ticket.stakeId)
      : [...vehicles, { id: rival.vehicle, name: rival.carName, plate: 'TGG EXO', paint: rival.paint,
        condition: 100, fuel: 92, midnightPrize: true }];
    if (!remaining.length || remaining.length > GARAGE_CAP ||
      !remaining.some((row) => row.id === activeVehicleId(save)) ||
      new Set(remaining.map((row) => row.id)).size !== remaining.length)
      return fail('The garage changed; no car was transferred.');
    if (outcome === 'won') clearedCars.push(key);
    world.garage = { ...save.world.garage, vehicles: remaining };
  }
  if (ticket.kind === 'cash' && outcome !== 'tied') {
    cashDelta = outcome === 'won' ? rival.cashPrize : -rival.cashStake;
    const cash = cashOf(save) + cashDelta;
    if (!Number.isFinite(cash) || cash < 0) return fail('The cash available changed; no transfer was made.');
    profile = { ...profile, cash };
    if (outcome === 'won') paidCashDay[key] = ticket.day;
  }
  const result = {
    id: ticket.id, courseId: ticket.courseId, rivalId: rival.id, kind: ticket.kind, stakeId: ticket.stakeId,
    outcome, cashDelta, elapsed, day: ticket.day, at,
  };
  world.exoticRivals = { clearedCars, paidCashDay, results: [...previous, result].slice(-96) };
  authorization.settled = true;
  return { ok: true, outcome, cashDelta, result, save: { ...save, profile, world, modified: at } };
}
