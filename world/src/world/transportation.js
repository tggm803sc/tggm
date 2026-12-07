/**
 * TGG CITY RUSH — the transportation career engine.
 *
 * Pure save math for one driver's career: fares, distance, ratings, XP, ranks
 * and the one place a completed fare is paid. It writes `world.transport` and
 * the existing `profile` economy (cash, reputation, XP) so a fare is real money
 * in the same wallet as a studio session or a venue shift.
 *
 * Nothing here touches the 3D world, the DOM or the network, which is why the
 * whole career can be tested in node.
 */
import {
  METRES_PER_UNIT,
  ROAD_FACTOR,
  TRANSPORT_RANKS,
  TRANSPORT_UNLOCKS,
  HOURLY_DEMAND,
  VEHICLE_CLASSES,
  passengerById,
  vehicleClassById,
  stopById,
} from './transport-data.js';

export const TRANSPORT_HISTORY_LIMIT = 40;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

/** A fresh career block. `stars` is a running total so an old save can migrate. */
export function transportDefaults() {
  return {
    trackId: 'taxi',
    xp: 0,
    rides: 0,
    cancelled: 0,
    earnings: 0,
    starTotal: 0,
    rating: 5,
    history: [],
    lastRideDay: null,
    nextRequestAt: 0,
  };
}

/** Read the career block without mutating the save. Old saves get defaults. */
export function readTransport(save) {
  const raw = save?.world?.transport || {};
  return {
    ...transportDefaults(),
    ...raw,
    xp: Math.max(0, Number(raw.xp) || 0),
    rides: Math.max(0, Math.floor(Number(raw.rides) || 0)),
    cancelled: Math.max(0, Math.floor(Number(raw.cancelled) || 0)),
    earnings: Math.max(0, Number(raw.earnings) || 0),
    starTotal: Math.max(0, Number(raw.starTotal) || 0),
    rating: clamp(Number(raw.rating) || 5, 1, 5),
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

function withTransport(save, transport, at = Date.now()) {
  return {
    ...save,
    world: { ...(save.world || {}), transport },
    modified: at,
  };
}

/** Rank for a career XP total: the floor, the ceiling and how far through. */
export function transportRank(xp) {
  const value = Math.max(0, Number(xp) || 0);
  let index = 0;
  for (let i = 0; i < TRANSPORT_RANKS.length; i += 1) {
    if (value >= TRANSPORT_RANKS[i].xp) index = i;
  }
  const rank = TRANSPORT_RANKS[index];
  const next = TRANSPORT_RANKS[index + 1] || null;
  const floor = rank.xp;
  const ceiling = next ? next.xp : rank.xp + 1;
  return {
    level: rank.level,
    name: rank.name,
    xp: value,
    floor,
    ceiling,
    toNext: next ? Math.max(0, next.xp - value) : 0,
    percent: next ? clamp(Math.round(((value - floor) / (ceiling - floor)) * 100), 0, 100) : 100,
    unlocks: [...rank.unlocks],
    nextName: next?.name || null,
  };
}

/** Every unlock id a rank level opens, including everything below it. */
export function unlocksForLevel(level) {
  const value = Math.max(1, Number(level) || 1);
  const open = new Set();
  TRANSPORT_UNLOCKS.forEach((entry) => {
    if (value >= entry.level) open.add(entry.id);
  });
  return open;
}

/** The unlocks a save's career has earned right now. */
export function careerUnlocks(save) {
  return unlocksForLevel(transportRank(readTransport(save).xp).level);
}

export function hasUnlock(save, id) {
  return careerUnlocks(save).has(id);
}

/** A vehicle class the career may buy or drive yet. */
export function classUnlocked(save, classId) {
  const spec = vehicleClassById(classId);
  const unlocks = careerUnlocks(save);
  if (spec.klass === 'taxi') return true;
  if (spec.klass === 'executive' || spec.klass === 'luxury') return unlocks.has('luxury');
  if (spec.klass === 'vip' || spec.klass === 'van') return unlocks.has('vip');
  if (spec.klass === 'electric') return unlocks.has('electric');
  if (spec.klass === 'autonomous') return unlocks.has('autonomous');
  return unlocks.has('luxury');
}

/** Straight-line map distance in metres, with the road detour factor. */
export function distanceBetween(fromId, toId) {
  const from = stopById(fromId);
  const to = stopById(toId);
  if (!from || !to) return 0;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return Math.round(Math.hypot(dx, dz) * ROAD_FACTOR * METRES_PER_UNIT);
}

/** Minutes for a class over a distance, at that class's average moving speed. */
export function estimateMinutes(metres, classId) {
  const spec = vehicleClassById(classId);
  const seconds = Math.max(0, Number(metres) || 0) / Math.max(1, spec.speed);
  return round2(seconds / 60);
}

/** The hour's demand multiplier, clamped to the array's bounds. */
export function hourDemand(hour) {
  const index = Math.floor(((Number(hour) || 0) % 24 + 24) % 24);
  return HOURLY_DEMAND[index] ?? 1;
}

/**
 * How much of the demand is being paid as surge. Deterministic per hour so two
 * players in the same city hour see the same meter, and the app cannot reroll
 * a fare by closing and reopening it.
 */
export function surgeFor(hour) {
  const index = Math.floor(((Number(hour) || 0) % 24 + 24) % 24);
  const base = hourDemand(hour);
  const wobble = ((index * 37) % 11) / 100;
  return round2(clamp(base + wobble, 0.85, 2.2));
}

/**
 * A quote for one trip. `surge` can be passed to lock a quote the app already
 * showed, so the number on the phone is the number that gets paid.
 */
export function quoteFare({ fromId, toId, classId = 'city-taxi', hour = 12, surge = null } = {}) {
  const from = stopById(fromId);
  const to = stopById(toId);
  if (!from || !to) return { ok: false, reason: 'That address is not on the map.' };
  if (from.id === to.id) return { ok: false, reason: 'You are already there.' };
  const spec = vehicleClassById(classId);
  const metres = distanceBetween(from.id, to.id);
  const minutes = estimateMinutes(metres, classId);
  const meter = spec.base + spec.perKm * (metres / 1000) + spec.perMin * minutes;
  const night = hour >= 23 || hour < 5 ? 1.15 : 1;
  const multiplier = Number.isFinite(surge) ? clamp(surge, 0.85, 2.5) : surgeFor(hour);
  const fare = Math.max(spec.minimum, Math.round(meter * multiplier * night));
  return {
    ok: true,
    fromId: from.id,
    toId: to.id,
    fromName: from.name,
    toName: to.name,
    classId: spec.id,
    className: spec.name,
    metres,
    minutes,
    surge: round2(multiplier * night),
    base: Math.round(meter),
    fare,
  };
}

/** Career XP for one paid fare. Long, well-rated trips are worth more. */
export function rideXp({ metres = 0, satisfaction = 80, tip = 0 } = {}) {
  const distance = Math.max(0, Number(metres) || 0);
  const bonus = satisfaction >= 90 ? 8 : satisfaction >= 75 ? 4 : 0;
  return Math.round(8 + distance / 220 + bonus + Math.min(10, (Number(tip) || 0) / 4));
}

/** What a satisfaction score tips, as a fraction of the fare. */
export function tipFor({ fare = 0, satisfaction = 80, archetype = null } = {}) {
  const row = typeof archetype === 'string' ? passengerById(archetype) : archetype;
  const generosity = Number(row?.tips) || 0.12;
  const mood = clamp((Number(satisfaction) || 0) - 70, 0, 30) / 30;
  return Math.round(Math.max(0, Number(fare) || 0) * generosity * mood);
}

/** A 0-5 star score from a 0-100 satisfaction score. */
export function starsFor(satisfaction) {
  const value = clamp(Number(satisfaction) || 0, 0, 100);
  return clamp(Math.round((value / 20) * 2) / 2, 1, 5);
}

export function ratingLabel(rating) {
  return `${(clamp(Number(rating) || 5, 1, 5)).toFixed(2)} ★`;
}

/**
 * Pay one completed fare.
 *
 * This is the only function that moves money for the transportation career, so
 * a fare cannot be paid twice by two call sites: the ride app, the arcade run
 * and any future in-world completion all funnel through here.
 */
export function completeRide(save, options = {}) {
  if (!save?.profile) return { ok: false, reason: 'No career loaded.' };
  const {
    fromId,
    toId,
    classId = 'city-taxi',
    metres = null,
    minutes = null,
    satisfaction = 80,
    archetypeId = null,
    mode = 'sim',
    at = Date.now(),
    day = null,
    arcade = null,
    // The surge the fare was *offered* at. Re-quoting at completion used to
    // reprice the trip at whatever hour the car arrived, so a $12 quote could
    // pay $7; a quote is a contract, not a suggestion.
    surge = null,
  } = options;
  const quote = quoteFare({ fromId, toId, classId, surge });
  if (!quote.ok) return { ok: false, reason: quote.reason };
  const transport = readTransport(save);
  const spec = vehicleClassById(classId);
  const distance = Number.isFinite(metres) ? Math.max(0, metres) : quote.metres;
  const score = clamp(Number(satisfaction) || 0, 0, 100);
  const tip = tipFor({ fare: quote.fare, satisfaction: score, archetype: archetypeId });
  const payout = quote.fare + tip;
  const stars = starsFor(score);
  const rides = transport.rides + 1;
  const starTotal = transport.starTotal + stars;
  const rating = round2(clamp(starTotal / rides, 1, 5));
  const xpGain = rideXp({ metres: distance, satisfaction: score, tip });
  const reputationGain = score >= 90 ? 2 : score >= 75 ? 1 : 0;
  const previousLevel = transportRank(transport.xp).level;
  const xp = transport.xp + xpGain;
  const level = transportRank(xp).level;
  const row = {
    id: `fare-${at}-${rides}`,
    kind: 'driver',
    mode: arcade ? 'rush' : mode,
    fromId: quote.fromId,
    toId: quote.toId,
    fromName: quote.fromName,
    toName: quote.toName,
    classId: spec.id,
    className: spec.name,
    metres: distance,
    minutes: Number.isFinite(minutes) ? round2(minutes) : quote.minutes,
    fare: quote.fare,
    tip,
    total: payout,
    satisfaction: Math.round(score),
    stars,
    xp: xpGain,
    day,
    at,
  };
  const next = {
    ...transport,
    xp,
    rides,
    earnings: round2(transport.earnings + payout),
    starTotal,
    rating,
    history: [row, ...transport.history].slice(0, TRANSPORT_HISTORY_LIMIT),
    lastRideDay: day ?? transport.lastRideDay,
  };
  const profile = {
    ...save.profile,
    cash: Math.round((Number(save.profile.cash) || 0) + payout),
    reputation: Math.round((Number(save.profile.reputation) || 0) + reputationGain),
    xp: Math.round((Number(save.profile.xp) || 0) + xpGain),
  };
  const out = withTransport({ ...save, profile }, next, at);
  return {
    ok: true,
    save: out,
    fare: quote.fare,
    tip,
    total: payout,
    xp: xpGain,
    reputation: reputationGain,
    stars,
    rating,
    level,
    leveledUp: level > previousLevel,
    rank: transportRank(xp),
    row,
    line: `${quote.fromName} → ${quote.toName} · $${payout}${tip ? ` (incl. $${tip} tip)` : ''}`,
  };
}

/** A cancelled fare: no money, a reputation-free strike on the record. */
export function cancelRide(save, { reason = 'Cancelled', at = Date.now(), day = null } = {}) {
  const transport = readTransport(save);
  const next = {
    ...transport,
    cancelled: transport.cancelled + 1,
    history: [
      {
        id: `cancel-${at}-${transport.cancelled + 1}`,
        kind: 'cancel',
        reason,
        day,
        at,
        fare: 0,
        tip: 0,
        total: 0,
      },
      ...transport.history,
    ].slice(0, TRANSPORT_HISTORY_LIMIT),
  };
  return { ok: true, save: withTransport(save, next, at), cancelled: next.cancelled };
}

/** Switch the transportation career track (taxi, rideshare, chauffeur, owner). */
export function setTrack(save, trackId, at = Date.now()) {
  const transport = readTransport(save);
  const next = { ...transport, trackId };
  return { ok: true, save: withTransport(save, next, at) };
}

/** Headline numbers for the phone and the profile card. */
export function transportSummary(save) {
  const transport = readTransport(save);
  const rank = transportRank(transport.xp);
  return {
    trackId: transport.trackId,
    rank,
    level: rank.level,
    rankName: rank.name,
    xp: transport.xp,
    rides: transport.rides,
    cancelled: transport.cancelled,
    earnings: transport.earnings,
    rating: transport.rating,
    ratingLabel: ratingLabel(transport.rating),
    stars: transport.starTotal,
    history: transport.history,
    unlocks: [...careerUnlocks(save)],
  };
}

/** One row per fleet class: owned, unlocked and priced for the showroom. */
export function showroomRows(save) {
  const fleet = save?.world?.empire?.fleet;
  const owned = new Set((Array.isArray(fleet) ? fleet : []).map((entry) => entry.classId).filter(Boolean));
  return VEHICLE_CLASSES.map((spec) => ({
    ...spec,
    owned: owned.has(spec.id),
    unlocked: classUnlocked(save, spec.id),
  }));
}
