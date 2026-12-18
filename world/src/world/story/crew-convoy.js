import { DARK_DAYS_DRIVE_ROUTES } from './dark-days-drive.js';
import { RICHBURG_NORTH_SERVICE_LANE } from '../game/corridor-service-layout.js';

export const CREW_CONVOY_SCENE = 'scene-corridor';

const i77 = DARK_DAYS_DRIVE_ROUTES['i77-north'].gates;
const under = DARK_DAYS_DRIVE_ROUTES.undertow.gates;
const [firstService, secondService, , , exitBend, returnBend, returnLane, highway] = RICHBURG_NORTH_SERVICE_LANE;
const gate = (point, label, speaker, line, showcase = false) =>
  Object.freeze({ x: point.x, z: point.z, halfWidth: point.halfWidth ?? 3, label, speaker, line, showcase });
const route = (id, title, seconds, gates) => Object.freeze({ id, title, seconds, gates: Object.freeze(gates) });
export const CREW_CONVOY_ROUTES = Object.freeze({
  'i77-north': route('i77-north', 'Signal Run · I-77 North', 106, [
    gate(i77[0], 'Rally marker', 'Tariq', 'Crew’s rolling. Pick up the light gates.'),
    gate(i77[1], 'First relay', 'Dante', 'I have the lighting cue. Keep rolling.'),
    gate(i77[2], 'Nitrous showcase', 'Ray', 'Trail the purple pace car, then boost past it before the violet lights.', true),
    gate(i77[3], 'Crew regroup', 'Tariq', 'Nice. One more run of lights.'),
    gate(i77[4], 'Finish lights', 'Dante', 'Cue the credits. We got the take.'),
  ]),
  undertow: route('undertow', 'Echo Run · The Undertow', 115, [
    gate(under[0], 'Rally marker', 'Tariq', 'The crew’s ready. Follow the next light.'),
    gate(firstService, 'Service-course entrance', 'Dante', 'The first light is on the left.'),
    gate(secondService, 'Service-course bend', 'Ray', 'The amber lights lead to the tunnel.'),
    gate(under[3], 'Undertow entry', 'Tariq', 'Lights on. Keep it smooth under the roof.'),
    gate(under[4], 'Amber lights', 'Dante', 'The tunnel makes this engine sound wild.'),
    gate(under[5], 'Undertow exit', 'Ray', 'Watch for violet after the next bend.'),
    gate(exitBend, 'Open-air bend', 'Tariq', 'Settle in. Next marker is the highlight.'),
    gate(returnBend, 'Nitrous showcase', 'Ray', 'Trail the purple pace car, then boost past it before the violet lights.', true),
    gate(returnLane, 'Return bend', 'Dante', 'One last marker to the finish.'),
    gate(highway, 'Finish lights', 'Dante', 'Echo Run wrapped. Good driving, Jordan.'),
  ]),
});

const getRoute = (id) => typeof id === 'string' && Object.hasOwn(CREW_CONVOY_ROUTES, id)
  ? CREW_CONVOY_ROUTES[id] : null;
const active = (run) => run?.status === 'approach' || run?.status === 'running';
const MAX_SAMPLE_METERS = 24;
const MAX_STEP = .25;
const MISSED_WINDOW = 16;
const SHOWCASE_LEAD_METERS = 26;
const TRAIL_SECONDS = .3;
const PACE_SPEED = 8;
const finitePoint = (frame) => Number.isFinite(frame.position?.x) && Number.isFinite(frame.position?.z);
const fail = (run, reason) => ({ ...run, status: 'failed', reason });

export function beginCrewConvoy(routeId) {
  if (!getRoute(routeId)) return null;
  return { routeId, status: 'approach', next: 0, elapsed: 0, previous: null, intercept: null, showcase: false, event: null };
}

export function crewConvoyCue(run) {
  const spec = getRoute(run?.routeId);
  const point = spec?.gates[run?.next];
  if (!point || !active(run)) return null;
  return { ...point, routeId: spec.id, route: spec.title, sceneId: CREW_CONVOY_SCENE,
    checkpoint: run.next + 1, total: spec.gates.length, remaining: Math.max(0, spec.seconds - run.elapsed),
    pass: !point.showcase ? null : run.intercept?.passed ? 'locked' :
      (run.intercept?.trailSeconds ?? 0) >= TRAIL_SECONDS ? 'boost' : 'trail' };
}

/** Sample the same authored lane for gameplay and the rendered pace cars. */
export function crewConvoyCourseAt(gates, z) {
  let n = 1;
  while (n < gates.length - 1 && gates[n].z < z) n++;
  const a = gates[n - 1];
  const b = gates[n];
  const slope = (b.x - a.x) / (b.z - a.z);
  return { x: a.x + slope * Math.max(0, Math.min(z - a.z, b.z - a.z)), heading: Math.atan(slope) };
}

/** Fictional stunt-course objective only: move into the marked trail window,
 * then physically cross the independently moving pace car before the gate. */
function stepIntercept(previous, from, to, spec, point, dt, boosting) {
  if (!point.showcase || to.z < point.z - SHOWCASE_LEAD_METERS || !from) return null;
  const targetZ = Math.min(point.z - 1.5,
    (previous?.z ?? to.z + 9) + PACE_SPEED * dt);
  const targetX = crewConvoyCourseAt(spec.gates, targetZ).x;
  const deltaZ = targetZ - to.z;
  const inWindow = Math.abs(targetX - to.x) <= 4.5;
  const trailing = inWindow && deltaZ >= 2 && deltaZ <= 15 && to.z > from.z;
  const trailSeconds = Math.min(TRAIL_SECONDS,
    (previous?.trailSeconds ?? 0) + (trailing ? dt : 0));
  const passed = previous?.passed === true || Boolean(previous && previous.z > from.z && deltaZ <= 0 && to.z > from.z &&
    to.z <= point.z + 1.0 && inWindow && trailSeconds >= TRAIL_SECONDS && boosting);
  return { z: targetZ, trailSeconds, passed };
}

/** Consume ordinary vehicle samples. Progress is ordered, northbound, and
 * spatial; the crew run never writes player position, traffic, camera or mode. */
export function stepCrewConvoy(run, frame = {}) {
  const spec = getRoute(run?.routeId);
  if (!spec || !active(run)) return run;
  const started = run.status === 'running';
  if (frame.sceneId !== CREW_CONVOY_SCENE || frame.mode !== 'vehicle') {
    if (started) return fail({ ...run, event: null }, 'left-course');
    return run.previous ? { ...run, previous: null, event: null } : run;
  }
  const dt = Number.isFinite(frame.dt) && frame.dt > 0 ? Math.min(MAX_STEP, frame.dt) : 0;
  if (!dt) return run.event ? { ...run, event: null } : run;
  if (!finitePoint(frame))
    return started ? fail({ ...run, event: null }, 'position-gap') : { ...run, previous: null, event: null };
  const { x, z } = frame.position;
  const to = { x, z };
  const from = run.previous;
  if (from && Math.hypot(x - from.x, z - from.z) > MAX_SAMPLE_METERS)
    return started ? fail({ ...run, event: null }, 'position-gap') : { ...run, previous: to, event: null };
  const boosting = frame.boost === true && Number.isFinite(frame.speed) && frame.speed >= 8;
  const next = { ...run, previous: to, elapsed: run.elapsed + (started ? dt : 0), event: null };
  if (next.elapsed >= spec.seconds) return fail(next, 'timeout');
  const point = spec.gates[run.next];
  if (!from || !point) return next;
  next.intercept = stepIntercept(run.intercept, from, to, spec, point, dt, boosting);
  if (from.z < point.z && z >= point.z) {
    const crossX = from.x + (x - from.x) * (point.z - from.z) / (z - from.z);
    if (Math.abs(crossX - point.x) <= point.halfWidth) {
      next.next++;
      next.status = next.next === spec.gates.length ? 'complete' : 'running';
      const highlight = point.showcase && next.intercept?.passed === true;
      next.intercept = null;
      next.showcase ||= highlight;
      next.event = Object.freeze({ type: highlight ? 'highlight' : 'checkpoint',
        speaker: point.speaker, line: highlight ? 'Neon pass! That clip’s going in the reel.' : point.line });
      return next;
    }
  }
  if (from.z <= point.z + MISSED_WINDOW && z > point.z + MISSED_WINDOW)
    return fail(next, 'missed-marker');
  return next;
}

const isTime = (route, value) => Number.isSafeInteger(value) && value > 0 && value <= route.seconds * 1000;

export function readCrewConvoy(save) {
  const best = save?.world?.crewConvoy?.best;
  return { best: Object.fromEntries(Object.values(CREW_CONVOY_ROUTES).flatMap((spec) => {
    const stored = best && Object.hasOwn(best, spec.id) ? best[spec.id] : null;
    return isTime(spec, stored?.timeMs) ? [[spec.id, {
      timeMs: stored.timeMs, highlight: stored.highlight === true,
    }]] : [];
  })) };
}

/** Local game result only. Preserve career and wallet, and bound save size to a
 * personal best per route. Duplicate calls on the same result are idempotent. */
export function recordCrewConvoy(save, run) {
  const spec = getRoute(run?.routeId);
  const timeMs = Math.round(run?.elapsed * 1000);
  if (!spec || run.status !== 'complete' || run.next !== spec.gates.length ||
      !isTime(spec, timeMs) || !save?.profile?.id || !save.world)
    return { ok: false, save };
  const state = readCrewConvoy(save);
  const prior = state.best[spec.id];
  const improved = !prior || timeMs < prior.timeMs;
  const highlight = prior?.highlight === true || run.showcase === true;
  if (!improved && prior.highlight === highlight) return { ok: true, improved, save };
  const best = { ...state.best, [spec.id]: { timeMs: improved ? timeMs : prior.timeMs, highlight } };
  return { ok: true, improved, save: { ...save, world: { ...save.world, crewConvoy: { best } } } };
}
