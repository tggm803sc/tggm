/**
 * Chester → Charlotte, as a playable corridor.
 *
 * The real drive is about 74 miles up I-77. This build compresses the corridor
 * to a walkable/playable 26 "corridor miles" so the trip is a thing you do, not
 * a loading bar. Every distance the UI prints says corridor miles, and the
 * scale note travels with the trip — the geography is labelled, not pretended.
 *
 * Three ways to make the trip: drive your own car (fuel matters), take the bus
 * and the light rail (no car, cash fare), or fast travel once you have arrived
 * once. A drive can stop for fuel or push on; the fuel stop is a real choice.
 */
import { readSlice, writeSlice, setLifeStage } from './life-save.js';
import { readEntry } from '../entry.js';
import { activeVehicle } from '../entry.js';
import { readApartment } from './apartments.js';

export const CORRIDOR = Object.freeze({
  id: 'chester-charlotte',
  from: { id: 'chester', city: 'Chester', state: 'South Carolina', label: 'Chester, SC' },
  to: { id: 'charlotte', city: 'Charlotte', state: 'North Carolina', label: 'Charlotte, NC' },
  realMiles: 74,
  corridorMiles: 26,
  scaleNote: 'Compressed playable corridor · 26 corridor miles for 74 real miles (about 1:2.8)',
  highway: 'I-77 North',
});

/**
 * The route, in order. `kind` decides what the travel view draws and what
 * happens when the leg is reached. `miles` are corridor miles.
 */
export const ROUTE = Object.freeze([
  { id: 'leave-chester', label: 'Leave the driveway', kind: 'street', miles: 2, mph: 25, detail: 'East 7th to SC-9. One turn, one light.', exit: 'SC-9 East' },
  { id: 'sc9', label: 'SC-9 toward the interstate', kind: 'street', miles: 4, mph: 45, detail: 'Two-lane, one tractor, a church, a gas station.', exit: 'I-77 North' },
  { id: 'i77-south', label: 'I-77 · Rock Hill', kind: 'highway', miles: 7, mph: 65, detail: 'Three lanes, trucks, the exit for the outlet mall.', exit: 'Exit 82 · Rock Hill' },
  { id: 'fuel-stop', label: 'Rock Hill Fuel & Go', kind: 'fuel', miles: 1, mph: 20, detail: 'Pumps, coffee, a bathroom, and a decision.', exit: 'Fuel' },
  { id: 'border', label: 'State line', kind: 'transition', miles: 4, mph: 65, detail: 'South Carolina becomes North Carolina. The sign is small.', exit: 'Welcome to North Carolina' },
  { id: 'i277', label: 'I-277 · Brookshire', kind: 'highway', miles: 5, mph: 55, detail: 'The skyline arrives over the barrier.', exit: 'Exit 2B · Uptown' },
  { id: 'uptown', label: 'Uptown Charlotte', kind: 'street', miles: 2, mph: 25, detail: 'Seventh Street. Buses, scooters, one-way signs.', exit: 'East 7th Street' },
  { id: 'arrival', label: '721 East Apartments', kind: 'arrival', miles: 1, mph: 15, detail: 'Brick, four floors, a courtyard gate that sticks.', exit: 'Arrived' },
]);

export const TRAVEL_MODES = Object.freeze([
  {
    id: 'drive',
    label: 'Drive your car',
    blurb: 'Your own vehicle. Fuel matters, and you can stop at Rock Hill.',
    cost: 0,
    needsCar: true,
    minutesPerMile: 1.6,
  },
  {
    id: 'transit',
    label: 'Bus and light rail',
    blurb: 'Chester bus to Rock Hill, transfer to the 77X express. No car, no fuel.',
    cost: 18,
    needsCar: false,
    minutesPerMile: 2.6,
  },
  {
    id: 'fast',
    label: 'Fast travel',
    blurb: 'Unlocked after your first arrival. Skips the corridor, keeps the day.',
    cost: 0,
    needsCar: false,
    minutesPerMile: 0.1,
    unlockKey: 'arrivedCharlotte',
  },
]);

export const FUEL = Object.freeze({
  pricePerGallon: 3.39,
  gallonsToFill: 11.2,
  stopMinutes: 9,
  reservePercent: 18,
});

export function defaultTravel() {
  return {
    visits: ['chester'],
    totalTrips: 0,
    lastArrival: null,
    arrivedCharlotte: false,
    lastMode: null,
    fuelStops: 0,
    history: [],
  };
}

export function readTravel(save) {
  return readSlice(save, 'travel', defaultTravel);
}

export function writeTravel(save, patch, action = null) {
  return writeSlice(save, 'travel', { ...readTravel(save), ...patch }, action);
}

/** What the player can actually pick right now, with reasons for the rest. */
export function travelOptions(save) {
  const cash = Math.round(Number(save?.profile?.cash) || 0);
  const ride = activeVehicle(save);
  const garage = Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
  const owned = garage.find((vehicle) => vehicle.id === ride.id) || null;
  const fuel = Math.round(Number(owned?.fuel ?? 92));
  const travel = readTravel(save);
  return TRAVEL_MODES.map((mode) => {
    if (mode.id === 'drive' && !owned) return { ...mode, enabled: false, reason: 'No car in the garage.' };
    if (mode.id === 'drive' && fuel < FUEL.reservePercent) {
      return { ...mode, enabled: false, reason: `The ${ride.name} is at ${fuel}% fuel. Refuel first.` };
    }
    if (mode.id === 'transit' && cash < mode.cost) {
      return { ...mode, enabled: false, reason: `The fare is $${mode.cost}. You have $${cash}.` };
    }
    if (mode.id === 'fast' && !travel.arrivedCharlotte) {
      return { ...mode, enabled: false, reason: 'Fast travel unlocks after your first arrival in Charlotte.' };
    }
    return {
      ...mode,
      enabled: true,
      reason: '',
      fuel,
      vehicle: ride.name,
      corridorMiles: CORRIDOR.corridorMiles,
      estimateMinutes: Math.round(CORRIDOR.corridorMiles * mode.minutesPerMile),
    };
  });
}

/**
 * Start a trip. This does not change the save yet — the trip is transient, and
 * only an arrival writes a visit. A failed start changes nothing.
 */
export function createTrip(save, { mode = 'drive', at = Date.now() } = {}) {
  const option = travelOptions(save).find((row) => row.id === mode);
  if (!option) return { ok: false, reason: 'Unknown way to travel.' };
  if (!option.enabled) return { ok: false, reason: option.reason };
  const travel = readTravel(save);
  const ride = activeVehicle(save);
  return {
    ok: true,
    trip: {
      id: `trip-${at.toString(36)}`,
      mode,
      corridor: CORRIDOR.id,
      startedAt: at,
      legIndex: 0,
      milesDone: 0,
      minutes: 0,
      corridorMiles: CORRIDOR.corridorMiles,
      route: ROUTE.map((row) => ({ ...row })),
      fuelStops: 0,
      fuelPercent: option.fuel ?? null,
      vehicle: ride.name,
      events: [{ type: 'start', text: `${CORRIDOR.from.label} → ${CORRIDOR.to.label} · ${mode === 'drive' ? ride.name : option.label}` }],
      scaleNote: CORRIDOR.scaleNote,
      firstTime: !travel.arrivedCharlotte,
    },
  };
}

export function tripStatus(trip) {
  if (!trip) return null;
  const leg = trip.route[trip.legIndex] || null;
  return {
    ...trip,
    leg,
    complete: !leg || (leg.kind === 'arrival' && trip.legIndex >= trip.route.length - 1 && trip.milesDone >= CORRIDOR.corridorMiles),
    progress: Math.min(1, trip.milesDone / CORRIDOR.corridorMiles),
    milesLeft: Math.max(0, CORRIDOR.corridorMiles - trip.milesDone),
  };
}

/** The choice a fuel stop puts in front of a driver. */
export function fuelStopQuote(trip) {
  const gallons = FUEL.gallonsToFill;
  return {
    cost: Math.round(gallons * FUEL.pricePerGallon),
    gallons,
    minutes: FUEL.stopMinutes,
    percent: Math.round(gallons * 9),
    line: `${gallons} gallons · $${Math.round(gallons * FUEL.pricePerGallon)} · ${FUEL.stopMinutes} minutes`,
  };
}

/**
 * Advance one leg.
 *
 * A fuel leg stops here on a drive: `needsFuelStop` comes back with the quote
 * and the two answers. Transit and fast travel roll straight through it.
 */
export function advanceLeg(trip, { stop = null } = {}) {
  const status = tripStatus(trip);
  if (!status || !status.leg) return { trip, done: true, events: [] };
  const leg = status.leg;
  if (leg.kind === 'fuel' && trip.mode === 'drive' && stop === null) {
    return {
      trip,
      needsFuelStop: true,
      quote: fuelStopQuote(trip),
      events: [{ type: 'decision', text: leg.detail }],
    };
  }
  let fuelPercent = trip.fuelPercent;
  let fuelStops = trip.fuelStops;
  let minutes = trip.minutes;
  let cashDelta = 0;
  const events = [];
  if (leg.kind === 'fuel' && trip.mode === 'drive' && stop) {
    const quote = fuelStopQuote(trip);
    fuelPercent = Math.min(100, (fuelPercent ?? 50) + quote.percent);
    fuelStops += 1;
    minutes += quote.minutes;
    cashDelta = -quote.cost;
    events.push({ type: 'fuel', text: `Filled up · ${quote.gallons} gallons · $${quote.cost}` });
  } else {
    minutes += Math.round((leg.miles / Math.max(1, leg.mph)) * 60);
  }
  const milesDone = Math.min(CORRIDOR.corridorMiles, trip.milesDone + leg.miles);
  const nextLegIndex = trip.legIndex + 1;
  const nextLeg = trip.route[nextLegIndex] || null;
  if (leg.kind === 'transition') {
    events.push({ type: 'transition', text: `${CORRIDOR.from.state} → ${CORRIDOR.to.state}. New state, same road.` });
  }
  if (leg.kind === 'arrival' || !nextLeg) {
    events.push({ type: 'arrival', text: `Arrived · ${CORRIDOR.to.label} · ${CORRIDOR.scaleNote}` });
  } else {
    events.push({ type: 'leg', text: `${leg.label} · ${leg.detail}` });
  }
  return {
    trip: {
      ...trip,
      legIndex: Math.min(trip.route.length, nextLegIndex),
      milesDone,
      minutes,
      fuelPercent,
      fuelStops,
      cashDelta: (trip.cashDelta || 0) + cashDelta,
      events: [...trip.events, ...events],
      arrived: !nextLeg || leg.kind === 'arrival',
    },
    done: !nextLeg || leg.kind === 'arrival',
    events,
  };
}

/** Run the whole trip, resolving the fuel stop with one answer. */
export function runTrip(trip, { stopAtFuel = true } = {}) {
  let current = trip;
  let guard = 0;
  while (guard < 40) {
    guard += 1;
    if (current.arrived) break;
    const status = tripStatus(current);
    if (!status.leg) break;
    const result = advanceLeg(current, {
      stop: status.leg.kind === 'fuel' && current.mode === 'drive' ? stopAtFuel : null,
    });
    current = result.trip;
    if (result.needsFuelStop) {
      // A caller that did not answer would loop; answer "no stop" next time.
      const pushed = advanceLeg(current, { stop: false });
      current = pushed.trip;
    }
    if (current.legIndex >= current.route.length) break;
  }
  return current;
}

/**
 * Arrive: write the visit, move the life stage and charge the trip's costs.
 *
 * Driving does not charge cash for fuel here — the fuel stop's cost is in
 * `cashDelta` and the vehicle's tank is brought down by the distance. Transit
 * charges its fare. Nothing else about the career is touched.
 */
export function completeTrip(save, trip, { at = Date.now() } = {}) {
  if (!trip?.arrived) return { ok: false, reason: 'The trip is not finished yet.', save };
  const travel = readTravel(save);
  const cash = Math.round(Number(save?.profile?.cash) || 0);
  const fare = trip.mode === 'transit' ? 18 : 0;
  const fuelCost = Math.abs(Math.min(0, trip.cashDelta || 0));
  const spend = fare + fuelCost;
  if (spend > cash) return { ok: false, reason: `The trip costs $${spend}. You have $${cash}.`, save };
  const garage = Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
  const vehicles = garage.map((vehicle) => {
    if (trip.mode !== 'drive' || vehicle.id !== save?.world?.garage?.activeVehicleId) return vehicle;
    const used = Math.round((CORRIDOR.corridorMiles / 2.2) * 1.4);
    return { ...vehicle, fuel: Math.min(100, Math.max(0, Math.round((Number(vehicle.fuel) || 0) - used + (trip.fuelStops ? 80 : 0)))) };
  });
  const entry = readEntry(save);
  let next = {
    ...save,
    profile: { ...save.profile, cash: cash - spend },
    world: {
      ...save.world,
      garage: { ...(save.world.garage || {}), vehicles },
      entry: {
        ...entry,
        stage: 'first-apartment',
        origin: { ...entry.origin, destination: CORRIDOR.to.city, destinationState: CORRIDOR.to.state },
      },
    },
  };
  next = writeTravel(
    next,
    {
      ...travel,
      visits: [...new Set([...travel.visits, 'charlotte'])],
      totalTrips: travel.totalTrips + 1,
      arrivedCharlotte: true,
      lastArrival: { at, mode: trip.mode, minutes: trip.minutes, fuelStops: trip.fuelStops },
      lastMode: trip.mode,
      fuelStops: travel.fuelStops + (trip.fuelStops || 0),
      history: [...travel.history, { at, mode: trip.mode, corridorMiles: CORRIDOR.corridorMiles, minutes: trip.minutes }].slice(-12),
    },
    'arrived-charlotte',
    at,
  );
  next = setLifeStage(next, 'first-apartment', at);
  return {
    ok: true,
    save: next,
    spent: spend,
    line: `Arrived in Charlotte · ${trip.minutes} minutes · ${trip.fuelStops ? 'one fuel stop' : 'no stops'}`,
  };
}

/**
 * The return trip, so the corridor is not one-way.
 *
 * The drive home lands the player in Chester, not in the city. `entry.stage`
 * is what `continueDecision` and `adventureReturnScene` read, so 'chester'
 * resumes Moving Day at the house instead of dropping the player downtown.
 *
 * A life that already signed a lease keeps it: visiting your family is not
 * moving back in. The apartment, the keys and the studio are left untouched,
 * and the life stage is not reset to the parents' house.
 */
export function returnToChester(save, { at = Date.now() } = {}) {
  const entry = readEntry(save);
  const apartment = readApartment(save);
  const leased = Boolean(apartment.lease);
  const base = leased ? save : setLifeStage(save, 'family-home', at);
  const next = {
    ...base,
    world: { ...save.world, entry: { ...entry, stage: 'chester' } },
  };
  const travel = readTravel(save);
  return {
    ok: true,
    save: writeTravel(
      next,
      { ...travel, visits: [...new Set([...travel.visits, 'chester'])] },
      'returned-chester',
      at,
    ),
    line: leased
      ? `Back in Chester for a visit · ${apartment.lease.number} is still yours`
      : 'Back in Chester · the drive is two hours and one state line',
  };
}

export function travelSummary(save) {
  const travel = readTravel(save);
  const options = travelOptions(save);
  return {
    corridor: CORRIDOR,
    options,
    visits: [...travel.visits],
    totalTrips: travel.totalTrips,
    arrivedCharlotte: travel.arrivedCharlotte,
    lastArrival: travel.lastArrival,
    route: ROUTE.map((row) => ({ ...row })),
    mode: travel.lastMode,
  };
}
