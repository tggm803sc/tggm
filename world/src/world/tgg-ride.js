/**
 * TGG RIDE — the transportation app in the player's phone.
 *
 * Driver mode: go online, read the dispatch board, accept a request, arrive at
 * the pick-up, carry the passenger, get paid, get rated. Passenger mode: the
 * player books the same licensed stops as a customer and pays the meter.
 *
 * The app owns only `world.tggRide`. Money and career XP go through
 * `completeRide` in `transportation.js`, so one fare is paid exactly once no
 * matter which surface completed it.
 */
import { AIRPORT_HUSTLE_STOPS, stopById } from './transport-data.js';
import { completeRide, cancelRide, readTransport, quoteFare } from './transportation.js';
import { CHESTER_DRIVER_FARE, regionalDriverRoute } from './regional-driver-fares.js';
import { generateRequests, passengerRequest, routePlan } from './transport-ai.js';

export const RIDE_BOARD_LIMIT = 3;

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const round1 = (value) => Math.round((Number(value) || 0) * 10) / 10;

function rideDefaults() {
  return {
    online: false,
    mode: 'driver',
    day: null,
    hour: null,
    board: [],
    localPaidDay: null,
    active: null,
    lastRide: null,
    history: [],
    passenger: null,
    paid: 0,
    onlineSince: null,
  };
}

export function readRide(save) {
  const raw = save?.world?.tggRide || {};
  return {
    ...rideDefaults(),
    ...raw,
    board: Array.isArray(raw.board) ? raw.board : [],
    history: Array.isArray(raw.history) ? raw.history : [],
    active: raw.active && typeof raw.active === 'object' ? raw.active : null,
    paid: Math.max(0, Number(raw.paid) || 0),
  };
}

function withRide(save, ride, at = Date.now()) {
  return { ...save, world: { ...(save.world || {}), tggRide: ride }, modified: at };
}

function boardFor(save,day,hour,sceneId) {
  const route=CHESTER_DRIVER_FARE;
  if(sceneId===route.sceneId){
    if(readRide(save).localPaidDay===day)return [];
    const quote=quoteFare({fromId:route.from.id,toId:route.to.id,hour});
    return [{...quote,id:route.id+'-'+day,regionalRouteId:route.id,day,hour,
      matched:true,passengerId:'chester-park-regular',passengerLabel:'Chester Park regular',
      line:'The Counter, please. Let the bus clear its stop first.'}];
  }
  if(sceneId&&sceneId!=='scene-district')return [];
  return generateRequests({save,day,hour,count:RIDE_BOARD_LIMIT,salt:'board-'+day+'-'+Math.floor(hour)});
}

/** Driver online/offline. Going online fills the board immediately. */
export function setOnline(save, online, { day = 1, hour = 12, sceneId = null, at = Date.now() } = {}) {
  const ride = readRide(save);
  if (!online) {
    return {
      ok: true,
      save: withRide(save, { ...ride, online: false, board: [], onlineSince: null }, at),
      line: 'You are offline. Requests will not come in.',
    };
  }
  const board=boardFor(save,day,hour,sceneId);
  return {
    ok: true,
    save: withRide(
      save,
      { ...ride, online: true, day, hour, board, onlineSince: at, mode: 'driver' },
      at,
    ),
    board,
    line: `${board.length} request${board.length === 1 ? '' : 's'} waiting · ${ride.paid ? `$${Math.round(ride.paid)} earned so far` : 'first fare of the day'}`,
  };
}

/** Refresh the board for the current city hour, keeping any accepted ride. */
export function refreshBoard(save, { day = 1, hour = 12, sceneId = null, at = Date.now() } = {}) {
  const ride = readRide(save);
  if (!ride.online) return { ok: false, reason: 'Go online first.' };
  const board=boardFor(save,day,hour,sceneId);
  return { ok: true, save: withRide(save, { ...ride, day, hour, board }, at), board };
}

/** Accept one request from the board. Refused while another ride is live. */
export function acceptRequest(save, requestId, { at = Date.now(), day = null, hour = null, sceneId = null } = {}) {
  const ride = readRide(save);
  if (!ride.online) return { ok: false, reason: 'Go online before accepting a ride.' };
  if (ride.active) return { ok: false, reason: 'Finish or cancel the current ride first.' };
  const request = ride.board.find((entry) => entry.id === requestId);
  if (!request) return { ok: false, reason: 'That request is no longer on the board.' };
  const regional=regionalDriverRoute(request.fromId,request.toId);
  if ((sceneId||regional) && sceneId!==driverFareScene(request))
    return {ok:false,reason:'Refresh requests on the street in the fare’s district.'};
  if(regional && (request.day!==(day??ride.day)||ride.localPaidDay===request.day))
    return {ok:false,reason:'This Chester request has expired. Refresh the board.'};
  const active = {
    request,
    phase: 'pickup',
    acceptedAt: at,
    elapsed: 0,
    collisions: 0,
    satisfaction: null,
    route: regional ? {fromId:request.fromId,toId:request.toId,metres:regional.metres,
      minutes:request.minutes,waypoints:[request.fromId,request.toId]} :
      routePlan({ fromId: request.fromId, toId: request.toId, hour: request.hour, classId: request.classId }),
  };
  const board = ride.board.filter((entry) => entry.id !== requestId);
  return {
    ok: true,
    save: withRide(
      save,
      { ...ride, active, board, day: day ?? ride.day, hour: hour ?? ride.hour, mode: 'driver' },
      at,
    ),
    active,
    line: `${request.passengerLabel} · ${request.fromName} → ${request.toName} · $${request.fare}`,
  };
}

/** Local arcade pilot. Use the same passenger actor, routing, rating and payout as a city fare. */
export function startAirportHustle(save, { ready = false, at = Date.now(), day = 1, hour = 12 } = {}) {
  if (!ready) return { ok: false, reason: 'Drive to Meridian International in free roam to start Airport Hustle.' };
  const ride = readRide(save);
  if (ride.active) return { ok: false, reason: 'Finish or cancel the current ride first.' };
  const request = {
    ...quoteFare({ fromId:'airport-vip-curb', toId:'airport-vip-drop', classId:'city-taxi', hour, surge:1.2 }),
    id:`airport-hustle-${day}-${at}`, day, hour, airportHustle:true, matched:true,
    passengerId:'festival-promoter', passengerLabel:'VIP · festival promoter',
    line:'Straight to ground transport. A smooth ride gets a better tip.',
    story:'meridian-festival',
  };
  if (!request.ok) return request;
  const active = {
    request, phase:'pickup', acceptedAt:at, elapsed:0, collisions:0, satisfaction:null,
    route:routePlan({ fromId:request.fromId, toId:request.toId, hour, classId:request.classId }),
  };
  return { ok:true, active, save:withRide(save,{ ...ride, active, mode:'driver' },at),
    line:'Airport Hustle started · collect the VIP at Meridian arrivals.' };
}

/**
 * The vehicle reached the pick-up point. The passenger is aboard and the meter
 * for the destination starts.
 */
export function arrivePickup(save, { at = Date.now() } = {}) {
  const ride = readRide(save);
  if (!ride.active) return { ok: false, reason: 'No ride to pick up.' };
  if (ride.active.phase !== 'pickup') return { ok: false, reason: 'The passenger is already aboard.' };
  const active = { ...ride.active, phase: 'dropoff', pickedUpAt: at };
  return {
    ok: true,
    save: withRide(save, { ...ride, active }, at),
    active,
    line: `${active.request.passengerLabel} is aboard. ${active.request.toName} · ${active.request.minutes} min.`,
  };
}

/**
 * Satisfaction from how the trip actually went.
 *
 * Latness, impacts and a mismatched vehicle class each cost points; the floor
 * is 40 so a bad run is still a completed fare rather than a zero.
 */
export function satisfactionFor({ elapsedSeconds = 0, estimateSeconds = 0, collisions = 0, matched = true } = {}) {
  const target = Math.max(1, Number(estimateSeconds) || 1);
  const late = Math.max(0, (Number(elapsedSeconds) || 0) - target) / target;
  const impacts = Math.max(0, Math.floor(Number(collisions) || 0));
  const score = 100 - Math.min(40, late * 55) - impacts * 12 + (matched ? 5 : -8);
  return Math.round(clamp(score, 40, 100));
}

/** Complete the live ride and pay it. */
export function completeActiveRide(
  save,
  { elapsedSeconds = 0, collisions = 0, at = Date.now(), day = null, arcade = null } = {},
) {
  const ride = readRide(save);
  if (!ride.active) return { ok: false, reason: 'No ride in progress.' };
  const { request } = ride.active;
  const regional=regionalDriverRoute(request.fromId,request.toId);
  if (regional && (ride.active.phase!=='dropoff'||ride.localPaidDay===request.day))
    return {ok:false,reason:'Pick up the Chester rider before completing the fare.'};
  if (request.airportHustle && ride.active.phase !== 'dropoff') {
    return { ok:false, reason:'Pick up the VIP before finishing the fare.' };
  }
  if (request.airportHustle && Number.isFinite(ride.active.pickedUpAt)) {
    elapsedSeconds = Math.max(elapsedSeconds, Math.max(0, (at - ride.active.pickedUpAt) / 1000));
  }
  const estimateSeconds = Math.max(30, (Number(request.minutes) || 1) * 60);
  const satisfaction = satisfactionFor({
    elapsedSeconds,
    estimateSeconds,
    collisions,
    matched: !!request.matched,
  });
  const paid = completeRide(save, {
    fromId: request.fromId,
    toId: request.toId,
    classId: request.classId,
    metres: request.metres,
    minutes: request.minutes,
    satisfaction,
    archetypeId: request.passengerId,
    mode: arcade ? 'rush' : 'ride',
    day: day ?? request.day,
    at,
    arcade,
    // Held to the number the passenger accepted.
    surge: request.surge,
  });
  if (!paid.ok) return paid;
  const rideRow = {
    ...paid.row,
    passenger: request.passengerLabel,
    story: request.story,
    ...(request.airportHustle ? { airportHustle:true } : {}),
    ...(regional ? {regionalRouteId:regional.id} : {}),
  };
  const history = [rideRow, ...ride.history].slice(0, 40);
  const next = {
    ...ride,
    active: null,
    lastRide: { ...rideRow, satisfaction },
    history,
    paid: Math.round(ride.paid + paid.total),
    ...(regional ? {localPaidDay:request.day} : {}),
    board: ride.board.filter((entry) => entry.id !== request.id),
  };
  return {
    ...paid,
    save: withRide(paid.save, next, at),
    satisfaction,
    passenger: request.passengerLabel,
    story: request.story,
    line: `${paid.line} · ${satisfaction}% satisfaction · ${paid.stars}★`,
  };
}

/** Cancel the live ride without pay. */
export function cancelActive(save, { reason = 'Cancelled', at = Date.now(), day = null } = {}) {
  const ride = readRide(save);
  if (!ride.active) return { ok: false, reason: 'No ride to cancel.' };
  const cancelled = cancelRide(save, { reason, at, day });
  if (!cancelled.ok) return cancelled;
  const next = { ...ride, active: null };
  return {
    ok: true,
    save: withRide(cancelled.save, next, at),
    line: 'Ride cancelled. The passenger will remember that.',
  };
}

/** The fare quote the player sees before booking a ride as a passenger. */
function quoteAsPassenger(save, { fromId, toId, classId = 'city-taxi', hour = 12, day = 1 } = {}) {
  if (!stopById(fromId) || !stopById(toId) || Object.hasOwn(AIRPORT_HUSTLE_STOPS, fromId) || Object.hasOwn(AIRPORT_HUSTLE_STOPS, toId)) return { ok: false, reason: 'That address is not on the passenger map.' };
  return passengerRequest({ fromId, toId, classId, hour, day });
}

/**
 * Book a ride as a passenger: the player pays, and a car is assigned an ETA.
 * This is the other half of the app — transportation you can use, not only
 * drive.
 */
export function bookPassengerRide(
  save,
  { fromId, toId, classId = 'city-taxi', hour = 12, day = 1, at = Date.now() } = {},
) {
  const quote = quoteAsPassenger(save, { fromId, toId, classId, hour, day });
  if (!quote.ok) return quote;
  const cash = Number(save.profile?.cash) || 0;
  if (cash < quote.fare) {
    return { ok: false, reason: `A ${quote.className} to ${quote.toName} costs $${quote.fare}. You have $${Math.round(cash)}.` };
  }
  const ride = readRide(save);
  const trip = {
    id: `book-${at}-${quote.fromId}-${quote.toId}`,
    kind: 'passenger',
    mode: 'passenger',
    fromId: quote.fromId,
    toId: quote.toId,
    fromName: quote.fromName,
    toName: quote.toName,
    classId: quote.classId,
    className: quote.className,
    metres: quote.metres,
    minutes: quote.minutes,
    fare: quote.fare,
    tip: 0,
    total: quote.fare,
    satisfaction: null,
    stars: null,
    rating: null,
    eta: quote.eta,
    day,
    at,
  };
  const next = {
    ...ride,
    mode: 'passenger',
    passenger: trip,
    history: [trip, ...ride.history].slice(0, 40),
  };
  const out = withRide(
    {
      ...save,
      profile: { ...save.profile, cash: Math.round(cash - quote.fare) },
    },
    next,
    at,
  );
  return {
    ok: true,
    save: out,
    trip,
    fare: quote.fare,
    eta: quote.eta,
    line: `${quote.className} to ${quote.toName} · $${quote.fare} · arriving in ${quote.eta} min`,
  };
}

/** Settle only after the live passenger stepped out, never on dispatch. */
export function settleCabinFare(save, receipt, at = Date.now()) {
  const ride = readRide(save);
  if (!receipt?.id || receipt.phase !== 'dropped-off' ||
      !Number.isSafeInteger(receipt.fare) || receipt.fare <= 0 || receipt.fare > 1000) {
    return { ok:false, reason:'The passenger trip is not complete.' };
  }
  if (ride.history.some(row => row.id === receipt.id) || ride.passenger?.id === receipt.id)
    return { ok:true, save, charged:false };
  const cash = Number(save.profile?.cash) || 0;
  if (cash < receipt.fare) return { ok:false, reason:'Not enough cash to settle the ride.' };
  const trip = { ...receipt, kind:'passenger', mode:'passenger', total:receipt.fare, tip:0, at };
  return { ok:true, charged:true, trip, save:withRide(
    { ...save, profile:{ ...save.profile, cash:Math.round((cash-receipt.fare)*100)/100 } },
    { ...ride, passenger:trip, history:[trip,...ride.history].slice(0,40) }, at) };
}

/**
 * Fare coordinates are local to their authored street. A point on the map
 * with the same numeric coordinates in another district is not the curb.
 */
export function driverFareScene(request) {
  if (!request) return null;
  return regionalDriverRoute(request.fromId,request.toId)?.sceneId ??
    (request.airportHustle ? 'scene-airport' : 'scene-district');
}

/** A driver's own view: what is on the board and what the trip pays. */
export function driverView(save, { day = 1, hour = 12 } = {}) {
  const ride = readRide(save);
  const transport = readTransport(save);
  return {
    online: ride.online,
    mode: ride.mode,
    board: ride.board,
    active: ride.active,
    paid: ride.paid,
    rating: transport.rating,
    rides: transport.rides,
    history: ride.history,
    lastRide: ride.lastRide,
    passenger: ride.passenger,
    day,
    hour,
  };
}

/** Earnings and ride counts for the day, split by driver and passenger. */
export function rideSummary(save) {
  const ride = readRide(save);
  const transport = readTransport(save);
  const earned = ride.history.filter((entry) => entry.kind === 'driver').reduce((sum, entry) => sum + (entry.total || 0), 0);
  const spent = ride.history.filter((entry) => entry.kind === 'passenger').reduce((sum, entry) => sum + (entry.total || 0), 0);
  return {
    online: ride.online,
    mode: ride.mode,
    board: ride.board.length,
    active: ride.active,
    paid: round1(ride.paid),
    earned: Math.round(earned),
    spent: Math.round(spent),
    history: ride.history,
    lastRide: ride.lastRide,
    rating: transport.rating,
    rides: transport.rides,
    cancelled: transport.cancelled,
    hasPassengerTrip: !!ride.passenger,
  };
}
