/**
 * Sidewalk routing for the authored cast.
 *
 * The cast used to pace a fixed 4.2 m stretch outside its own door: one person
 * walking eight metres and turning round, forever. A pavement is a route, so a
 * walker now uses its venue's real frontage — the lane between the kerb and the
 * facade of the building it belongs to — and walks it to named destinations: the
 * door, both block corners, and the door again from the other side.
 *
 * Built from the same footprint data the city geometry uses, and kept free of
 * three.js so the route maths is testable without a browser.
 */
import { FRONTAGE_LANE } from '../data/district.js';
import { routeLength } from '../npc-ai.js';
import { graphBeatRoute, graphLoopRoute } from './nav-graph.js';
import { hash01 } from './pedestrian-population.js';
import { forwardGap } from './pedestrian-behaviour.js';

/** Metres out from the facade: the walking lane, inside the 4.5 m pavement. */
export const LANE_OFFSET = FRONTAGE_LANE;
/** Keep a corner stop clear of the crossing. */
export const STOP_INSET = 2;

/** Which building edge the entrance opens onto, from the footprint alone. */
export function frontageEdge(building, entrance) {
  const halfW = building.w / 2;
  const halfD = building.d / 2;
  const gaps = {
    north: entrance.z - (building.z + halfD),
    south: building.z - halfD - entrance.z,
    east: entrance.x - (building.x + halfW),
    west: building.x - halfW - entrance.x,
  };
  return Object.keys(gaps).reduce((best, key) => (gaps[key] > gaps[best] ? key : best), 'north');
}

/** The pavement line along one frontage: two points, corner to corner. */
export function frontageLine(building, entrance, { lane = LANE_OFFSET, inset = STOP_INSET } = {}) {
  const edge = frontageEdge(building, entrance);
  const halfW = building.w / 2;
  const halfD = building.d / 2;
  if (edge === 'north' || edge === 'south') {
    const z = building.z + (edge === 'north' ? halfD + lane : -halfD - lane);
    return { edge, a: { x: building.x - halfW + inset, z }, b: { x: building.x + halfW - inset, z } };
  }
  const x = building.x + (edge === 'east' ? halfW + lane : -halfW - lane);
  return { edge, a: { x, z: building.z - halfD + inset }, b: { x, z: building.z + halfD - inset } };
}

/** Distance along the segment of a point projected onto it, clamped to the ends. */
function alongOf(a, b, point) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const span = Math.hypot(dx, dz) || 1;
  const t = ((point.x - a.x) * dx + (point.z - a.z) * dz) / (span * span);
  return Math.min(span, Math.max(0, t * span));
}

/**
 * A closed loop that walks a line out and back. The loop is what lets a person
 * turn at the corner; the two directions are different distances, so the walker
 * never has to reverse on the spot.
 */
export function lineRoute({ id, a, b }) {
  const length = routeLength([a, b]);
  return {
    id,
    points: [a, b],
    length,
    stops: [
      { id: 'beat-a', label: `${id} · start`, along: 0 },
      { id: 'beat-b', label: `${id} · far end`, along: length / 2 },
    ],
  };
}

/**
 * A frontage route: a loop along the venue's pavement, with the door and both
 * block corners as destinations. Returns null when the venue has no footprint
 * (nothing to walk along) or no door to walk to.
 */
export function frontageRoute({ venueId, entrance, building } = {}) {
  if (!building || !entrance) return null;
  const line = frontageLine(building, entrance);
  const points = [line.a, line.b];
  const length = routeLength(points);
  const outLength = length / 2;
  const door = alongOf(line.a, line.b, entrance);
  const stops = [
    { id: 'corner-a', label: `${venueId} · block corner`, along: 0 },
    { id: 'door', label: `${venueId} · door`, along: door },
    { id: 'corner-b', label: `${venueId} · far corner`, along: outLength },
  ];
  if (door > 1.5 && outLength - door > 1.5) {
    stops.push({ id: 'door-return', label: `${venueId} · door, far side`, along: length - door });
  }
  return { id: `${venueId}:frontage`, edge: line.edge, points, length, stops };
}

/**
 * The route a venue's walker actually walks.
 *
 * The navigation graph is asked first, so the figure follows real pavement — round
 * the corner, down the kerb and in at the door — instead of the straight frontage
 * line. When the graph cannot answer (no door node, or no walk) the authored
 * frontage is returned unchanged, because a walker with no route would stand
 * still in the street.
 */
export function venueWalkRoute({ venueId, entrance, building, graph = null } = {}) {
  const frontage = frontageRoute({ venueId, entrance, building });
  if (!frontage) return null;
  if (!graph) return frontage;
  return (
    graphLoopRoute(graph, { id: `${venueId}:graph`, entrance, from: frontage.points[0], to: frontage.points[1] }) ||
    frontage
  );
}

/**
 * The route a pedestrian beat actually walks.
 *
 * The navigation graph is asked first, so the crowd follows the pavement network
 * — round the corner, down the kerb — instead of the authored waypoint loop. The
 * authored loop is returned unchanged when the graph cannot answer every leg,
 * because a beat left with no route is a crowd standing still in the street.
 */
export function pedestrianWalkRoute({ route = null, graph = null } = {}) {
  if (!route?.points?.length) return null;
  const authored = {
    id: route.id,
    source: 'authored',
    points: route.points,
    length: routeLength(route.points),
  };
  if (!graph) return authored;
  return graphBeatRoute(graph, { id: route.id, points: route.points }) || authored;
}

/**
 * The frontage route for every landmark that has a footprint to stand beside.
 *
 * This is the pavement the district cast already walks, expressed as data: the
 * navigation graph needs the same lines, or a venue's frontage is invisible to it
 * and its door looks unreachable even though a walker uses it every night.
 * Returned open-ended (`closed: false`): a frontage is a line, and the walker's
 * out-and-back is its own loop, not two coincident graph edges.
 */
export function venueFrontageRoutes({ landmarks = [], buildings = [] } = {}) {
  const buildingByVenue = new Map();
  buildings.forEach((building) => {
    if (building?.landmarkId) buildingByVenue.set(building.landmarkId, building);
  });
  const routes = [];
  landmarks.forEach((landmark) => {
    if (!landmark?.entrance) return;
    const route = frontageRoute({
      venueId: landmark.id,
      entrance: landmark.entrance,
      building: buildingByVenue.get(landmark.id) || null,
    });
    if (route) routes.push({ ...route, closed: false });
  });
  return routes;
}

/**
 * The next stop ahead on the loop. Deterministic for a pedestrian seed, and
 * never the spot the person is already standing on.
 */
export function nextStop(route, along, seed = 0) {
  const eligible = route.stops.filter((stop) => forwardGap(along, stop.along, route.length) > 1.5);
  if (!eligible.length) return route.stops[0];
  const pick = Math.floor(hash01(seed + along * 0.371) * eligible.length) % eligible.length;
  return eligible[pick];
}
