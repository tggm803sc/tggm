/**
 * TGG CITY RUSH — the local transportation intelligence.
 *
 * Dispatch, demand, routing and the rival companies, all deterministic: the
 * same save at the same city hour always offers the same board. That is a
 * deliberate choice — no API key, no network, and a player cannot reroll a bad
 * fare by closing and reopening the app.
 *
 * `generateRequests` is the dispatcher, `rivalStandings` is the competition,
 * and `demandReport` is what the "hot zone" line in the app reads.
 */
import {
  HOURLY_DEMAND,
  KIND_DEMAND,
  PASSENGER_ARCHETYPES,
  RIVALS,
  TRANSPORT_STOPS,
  stopById,
} from './transport-data.js';
import { distanceBetween, estimateMinutes, quoteFare, readTransport, surgeFor } from './transportation.js';

/** FNV-1a over the parts, so a seed is stable across platforms. */
export function seedFrom(...parts) {
  const text = parts.map((part) => String(part)).join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A small, fast, seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Index of the hour, wrapped into 0-23. */
function hourIndex(hour) {
  return Math.floor(((Number(hour) || 0) % 24 + 24) % 24);
}

/** How busy a stop is at this hour. Used for hot zones and pickup waits. */
export function stopDemand(stopId, hour) {
  const stop = stopById(stopId);
  if (!stop) return 1;
  const kind = KIND_DEMAND[stop.kind] ?? 1;
  return Math.round(hourDemand(hour) * kind * 100) / 100;
}

export function hourDemand(hour) {
  return HOURLY_DEMAND[hourIndex(hour)] ?? 1;
}

/**
 * A traffic-aware route between two stops.
 *
 * There is no road graph in the phone layer, so the estimate is the map
 * distance widened by the hour's congestion plus a fixed detour. It is honest
 * about being an estimate: the field is `estimate`, and `traffic` is the
 * multiplier that was applied, not a claim of live traffic.
 */
export function routePlan({ fromId, toId, hour = 12, classId = 'city-taxi' } = {}) {
  const from = stopById(fromId);
  const to = stopById(toId);
  if (!from || !to) return null;
  const congestion = hourIndex(hour) >= 7 && hourIndex(hour) <= 9
    ? 1.45
    : hourIndex(hour) >= 16 && hourIndex(hour) <= 19
      ? 1.6
      : hourIndex(hour) >= 23 || hourIndex(hour) <= 4
        ? 0.85
        : 1;
  const metres = distanceBetween(from.id, to.id);
  const base = estimateMinutes(metres, classId);
  const minutes = Math.round(base * congestion * 10) / 10;
  return {
    fromId: from.id,
    toId: to.id,
    fromName: from.name,
    toName: to.name,
    waypoints: [from.id, to.id],
    metres,
    minutes,
    traffic: congestion,
    label:
      congestion >= 1.6
        ? 'Heavy · take the long way round'
        : congestion >= 1.4
          ? 'Building · expect a slow block'
          : congestion < 1
            ? 'Clear · the city is asleep'
            : 'Normal',
  };
}

/**
 * Generate the board of open requests.
 *
 * Deterministic on (save, day, hour, count, salt). A request is a real quote
 * between two licensed stops with a named passenger, a patience window and the
 * class the passenger would prefer — accepting a request whose preferred class
 * matches the car pays a satisfaction bonus.
 */
export function generateRequests({
  save = null,
  day = 1,
  hour = 12,
  count = 3,
  classId = null,
  salt = 'board',
} = {}) {
  const transport = readTransport(save);
  const car = classId || (transport.trackId === 'chauffeur' ? 'executive-sedan' : 'city-taxi');
  const seed = seedFrom('tgg-ride', day, hour, salt, car);
  const random = mulberry32(seed);
  const stops = TRANSPORT_STOPS;
  const requests = [];
  const used = new Set();
  for (let i = 0; i < Math.max(1, Math.min(6, count)); i += 1) {
    const fromIndex = Math.floor(random() * stops.length);
    const toIndex = Math.floor(random() * stops.length);
    const from = stops[fromIndex];
    const to = stops[toIndex];
    if (!from || !to || from.id === to.id) {
      // One retry with a deliberate offset keeps the count honest without an
      // unbounded loop that could hang a frame.
      const fallback = stops[(fromIndex + 5) % stops.length];
      if (!from || !fallback || from.id === fallback.id) continue;
      if (!pushRequest(from, fallback, i)) continue;
    } else if (!pushRequest(from, to, i)) {
      continue;
    }
  }

  function pushRequest(from, to, index) {
    const key = `${from.id}>${to.id}`;
    if (used.has(key)) return false;
    used.add(key);
    const archetype = PASSENGER_ARCHETYPES[Math.floor(random() * PASSENGER_ARCHETYPES.length)];
    const quote = quoteFare({ fromId: from.id, toId: to.id, classId: car, hour });
    if (!quote.ok) return false;
    const preferred = archetype.prefers;
    const match = preferred === car || (preferred === 'taxi' && car === 'city-taxi');
    requests.push({
      id: `req-${day}-${Math.floor(hour)}-${from.id}-${to.id}-${index}`,
      fromId: from.id,
      toId: to.id,
      fromName: quote.fromName,
      toName: quote.toName,
      classId: car,
      preferredClass: preferred,
      matched: match,
      passengerId: archetype.id,
      passengerLabel: archetype.label,
      line: archetype.line,
      story: archetype.story,
      metres: quote.metres,
      minutes: quote.minutes,
      surge: quote.surge,
      fare: quote.fare,
      /** Seconds of real time the passenger will wait before walking off. */
      patience: Math.round(90 * archetype.patience),
      demand: stopDemand(from.id, hour),
      day,
      hour: Math.floor(hour),
      createdAt: day * 24 + Math.floor(hour),
    });
    return true;
  }

  return requests;
}

/** The stop with the highest demand right now — the app's hot zone line. */
export function hotZone(hour) {
  let best = null;
  TRANSPORT_STOPS.forEach((stop) => {
    const demand = stopDemand(stop.id, hour);
    if (!best || demand > best.demand) best = { ...stop, demand };
  });
  return best;
}

/**
 * Rival companies, simulated locally.
 *
 * Their reputation drifts with the day and their own seed, and their ride count
 * grows with it. Beating them is a function of the player's own rating and
 * completed rides, not a timer.
 */
export function rivalStandings({ save = null, day = 1, hour = 12 } = {}) {
  const transport = readTransport(save);
  const playerRating = transport.rating || 5;
  const playerRides = transport.rides || 0;
  return RIVALS.map((rival, index) => {
    const random = mulberry32(seedFrom('rival', rival.id, day));
    const drift = (random() - 0.5) * 0.12;
    const reputation = Math.round(Math.max(1, Math.min(5, rival.rating + drift)) * 100) / 100;
    const rides = 40 + (day - 1) * (12 + index * 3) + Math.floor(random() * 9);
    // A player beats a rival on rating first, volume second.
    const playerScore = playerRating * 100 + Math.min(400, playerRides * 4);
    const rivalScore = reputation * 100 + Math.min(400, rides);
    return {
      id: rival.id,
      name: rival.name,
      blurb: rival.blurb,
      reputation,
      rides,
      ahead: rivalScore > playerScore,
      gap: Math.round((rivalScore - playerScore) * 10) / 10,
    };
  }).sort((a, b) => b.reputation - a.reputation);
}

/** Everything the TGG RIDE board needs, in one deterministic read. */
export function dispatchBoard({ save = null, day = 1, hour = 12, count = 3, classId = null } = {}) {
  const transport = readTransport(save);
  const requests = generateRequests({ save, day, hour, count, classId, salt: 'board' });
  return {
    day,
    hour,
    demand: hourDemand(hour),
    surge: surgeFor(hour),
    hot: hotZone(hour),
    requests,
    rivals: rivalStandings({ save, day, hour }),
    expected: requests.length ? Math.round(requests.reduce((sum, r) => sum + r.fare, 0) / requests.length) : 0,
    rating: transport.rating,
    rides: transport.rides,
  };
}

/** The passenger's own request, when the player rides instead of driving. */
export function passengerRequest({ fromId, toId, classId = 'city-taxi', hour = 12, day = 1 } = {}) {
  const quote = quoteFare({ fromId, toId, classId, hour });
  if (!quote.ok) return quote;
  const random = mulberry32(seedFrom('passenger', day, Math.floor(hour), fromId, toId, classId));
  const route = routePlan({ fromId, toId, hour, classId });
  return {
    ...quote,
    eta: 3 + Math.floor(random() * 9),
    traffic: route.traffic,
    trafficLabel: route.label,
    // What the rival companies would charge for the same trip, so booking with
    // the player's own company is a visible choice rather than the only option.
    rivals: RIVALS.map((rival) => ({
      id: rival.id,
      name: rival.name,
      rating: rival.rating,
      fare: Math.max(quote.fare - 2 + Math.round(random() * 7), 4),
      eta: 2 + Math.floor(random() * 11),
    })),
  };
}
