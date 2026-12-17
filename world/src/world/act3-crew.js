/** Solo career crew: offline roster, tour-coach rides, and one-shot studio support. */
export const ACT3_CREW = Object.freeze([
  Object.freeze({ id: 'producer', title: 'Producer', name: 'Ari Keys', skill: 'Adds 12 points to crew-reviewed studio quality.' }),
  Object.freeze({ id: 'hype', title: 'Hype Man', name: 'Mic Monty', skill: 'Makes the illuminated cypher cue and timing window more forgiving.' }),
  Object.freeze({ id: 'security', title: 'Security', name: 'Reese Gate', skill: 'Ignores the first off-beat tap each cypher round.' }),
]);
const curb = (sceneId, x, z, heading) => Object.freeze({ version: 1, sceneId, mode: 'foot',
  player: Object.freeze({ x, y: 0, z, heading }), vehicle: null, seatId: null });
export const ACT3_CREW_CURBS = Object.freeze({
  charlotte: curb('scene-district', -124, -115, Math.PI),
  clt: curb('scene-clt-tour', 0, 12, Math.PI),
});
export const ACT3_BUS_ROUTES = Object.freeze({
  'uptown-clt': Object.freeze({ label: 'Charlotte to CLT', from: 'charlotte', to: 'clt', stops: Object.freeze(['Studio 808 forecourt', 'Airport connector', 'CLT departures']) }),
  'clt-808': Object.freeze({ label: 'CLT to Studio 808', from: 'clt', to: 'charlotte', stops: Object.freeze(['CLT arrivals', 'Charlotte studio corridor', 'Studio 808']) }),
});
const ids = ACT3_CREW.map(member => member.id);
const MAX_SESSIONS = 16;
const validSessionId = value => typeof value === 'string' && /^[a-z0-9_-]{1,64}$/i.test(value);
const parkedCar = v => v && typeof v.id === 'string' && /^[a-z0-9-]{1,64}$/.test(v.id) &&
  [v.x, v.z, v.heading].every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e5)
  ? { id: v.id, x: v.x, z: v.z, heading: v.heading } : null;

export function readAct3Crew(save) {
  const raw = save?.world?.act3Crew;
  const incoming = raw?.version === 1 ? raw : {};
  const roster = ids.filter(id => Array.isArray(incoming.roster) && incoming.roster.includes(id));
  const route = Object.hasOwn(ACT3_BUS_ROUTES, incoming.ride?.route) ? incoming.ride.route : null;
  const stopCount = route ? ACT3_BUS_ROUTES[route].stops.length : 0;
  const stop = Number.isInteger(incoming.ride?.stop) && incoming.ride.stop >= 0 && incoming.ride.stop < stopCount
    ? incoming.ride.stop : 0;
  const riders = ids.filter(id => roster.includes(id) && Array.isArray(incoming.ride?.riders) && incoming.ride.riders.includes(id));
  const ride = route && riders.length ? { route, stop, riders } : null;
  const studioRows = Array.isArray(incoming.studio?.completed) ? incoming.studio.completed : [];
  const completed = [...new Set(studioRows.filter(validSessionId))].slice(0, MAX_SESSIONS);
  const lastQuality = Number.isInteger(incoming.studio?.lastQuality) && incoming.studio.lastQuality >= 0 && incoming.studio.lastQuality <= 100
    ? incoming.studio.lastQuality : null;
  return { version: 1, roster, ride, charlotteVehicle: parkedCar(incoming.charlotteVehicle), studio: {
    ready: incoming.studio?.ready === true && roster.includes('producer'),
    completed, lastQuality,
  } };
}

function write(save, state, at) {
  return { ...save, modified: at, world: { ...(save.world || {}), act3Crew: state } };
}
const success = (save, state, message, at) => ({ ok: true, save: write(save, state, at), message });
const fail = (save, reason) => ({ ok: false, save, reason });

function boardRoute(save, ctx, route) {
  const origin = route && ACT3_CREW_CURBS[route.from];
  const p = ctx?.player;
  const tourStage = save?.world?.tour?.stage;
  return !ctx?.busy && ctx?.mode === 'foot' && origin?.sceneId === ctx?.scene && (!tourStage || tourStage === 'complete') &&
    Math.hypot(Number(p?.x) - origin.player.x, Number(p?.z) - origin.player.z) <= 6;
}

export function act3CrewView(save, ctx = {}) {
  const state = readAct3Crew(save);
  const ride = state.ride;
  const route = ride ? ACT3_BUS_ROUTES[ride.route] : null;
  return {
    ...state,
    members: ACT3_CREW.map(member => ({ ...member, hired: state.roster.includes(member.id) })),
    routes: Object.entries(ACT3_BUS_ROUTES).map(([id, option]) => ({ id, label: option.label, stops: option.stops, canBoard: !!boardRoute(save, ctx, option) })),
    atStudio: ctx.atStudio === true,
    canBoard: Object.values(ACT3_BUS_ROUTES).some(option => boardRoute(save, ctx, option)),
    arrived: !!ride && ride.stop === route.stops.length - 1,
    stopLabel: route?.stops[ride.stop] || null,
  };
}

export function applyAct3CrewAction(save, { kind, role, route, stop } = {}, ctx = {}) {
  const { atStudio = false, at = Date.now() } = ctx;
  if (!save?.profile) return fail(save, 'Open a career first.');
  const state = readAct3Crew(save);
  if (kind === 'hire' || kind === 'release') {
    const member = ACT3_CREW.find(option => option.id === role);
    if (!member) return fail(save, 'Choose a listed crew role.');
    if (state.ride) return fail(save, 'Leave the tour coach before changing its manifest.');
    const has = state.roster.includes(role);
    if (has === (kind === 'hire')) return fail(save, has ? 'That crew member is already hired.' : 'That role is already empty.');
    state.roster = ids.filter(id => id === role ? kind === 'hire' : state.roster.includes(id));
    if (role === 'producer' && kind === 'release') state.studio.ready = false;
    return success(save, state, kind === 'hire' ? `${member.name} joined your crew.` : `${member.name} left the crew.`, at);
  }
  if (kind === 'board') {
    if (!Object.hasOwn(ACT3_BUS_ROUTES, route) || !boardRoute(save, ctx, ACT3_BUS_ROUTES[route])) {
      return fail(save, 'Board near the Studio 808 forecourt or CLT departures curb with no active itinerary.');
    }
    if (state.ride || !Object.hasOwn(ACT3_BUS_ROUTES, route) || !state.roster.length) {
      return fail(save, 'Choose a coach route and hire a crew member first.');
    }
    state.ride = { route, stop: 0, riders: [...state.roster] };
    if (ctx.position?.sceneId === ACT3_CREW_CURBS.charlotte.sceneId) {
      state.charlotteVehicle = parkedCar(ctx.position.vehicle);
    }
    return success(save, state, 'Jordan and the crew are seated in the tour coach.', at);
  }
  if (kind === 'advance') {
    const ride = state.ride;
    const stops = ride && ACT3_BUS_ROUTES[ride.route].stops;
    if (!ride || ride.route !== route || ride.stop !== stop || stop >= stops.length - 1) {
      return fail(save, 'That coach leg is not active.');
    }
    const activeRoute = ACT3_BUS_ROUTES[ride.route];
    if (!boardRoute(save, ctx, activeRoute)) return fail(save, 'Return to the boarding curb to resume your coach ride.');
    ride.stop += 1;
    return {
      ...success(save, state, `Tour coach · ${stops[ride.stop]}`, at),
      ...(ride.stop === stops.length - 1 ? { position: {
        ...ACT3_CREW_CURBS[activeRoute.to], vehicle: activeRoute.to === 'charlotte' ? state.charlotteVehicle : null,
      } } : {}),
    };
  }
  if (kind === 'leave') {
    if (!state.ride) return fail(save, 'No active coach ride.');
    state.ride = null;
    return success(save, state, 'Jordan and the crew left the coach.', at);
  }
  if (kind === 'studio') {
    if (!atStudio || !state.roster.includes('producer')) return fail(save, 'Meet your Producer at the Studio 808 desk.');
    if (state.ride) return fail(save, 'Leave the coach before starting a studio mission.');
    if (state.studio.ready) return fail(save, 'Your Producer is already ready for this session.');
    state.studio.ready = true;
    return success(save, state, 'Producer booked: save a recorded take at the Studio 808 desk to finish the mission.', at);
  }
  return fail(save, 'Unknown crew action.');
}

export function act3CrewCypherSupport(save) {
  const members = readAct3Crew(save).roster;
  return { hype: members.includes('hype'), security: members.includes('security') };
}

/** A scored session result, not a second payout. Saving the same take never reclaims a mission. */
export function scoreAct3CrewStudio(save, session, { crewAtStudio = false, at = Date.now() } = {}) {
  const state = readAct3Crew(save);
  if (!crewAtStudio || !state.studio.ready || !session?.recorded || session.durationSeconds <= 0 ||
      !validSessionId(session.id) || state.studio.completed.includes(session.id)) return null;
  const bonus = 12;
  const quality = 70 + bonus;
  state.studio = {
    ready: false, completed: [session.id, ...state.studio.completed].slice(0, MAX_SESSIONS), lastQuality: quality,
  };
  return { save: write(save, state, at), quality, bonus };
}
