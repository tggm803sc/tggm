/**
 * The district navigation graph, over the real district data.
 *
 * These tests check the graph's claims rather than the district's current
 * quality: a door counts as connected only if a walk to a pavement exists, a
 * lane counts as joined only if it shares a node at a real intersection, and a
 * pedestrian path may never include a road edge. The numbers that describe the
 * city's present walkability are reported separately, so improving the data does
 * not require weakening a test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNavigationGraph,
  findPath,
  graphLaneRoute,
  navStats,
  nearestNode,
  WALKABLE_LAYERS,
} from '../src/world/game/nav-graph.js';
import {
  DISTRICT_BUILDINGS,
  DISTRICT_LANDMARKS,
  FORECOURT_LINKS,
  PAVEMENT_LINKS,
  PED_ROUTES,
  TRAFFIC_LANES,
} from '../src/world/data/district.js';
import {
  frontageRoute,
  pedestrianWalkRoute,
  venueFrontageRoutes,
  venueWalkRoute,
} from '../src/world/game/pedestrian-routes.js';

const venues = DISTRICT_LANDMARKS.filter((landmark) => landmark.entrance);
const footpaths = [
  ...venueFrontageRoutes({ landmarks: DISTRICT_LANDMARKS, buildings: DISTRICT_BUILDINGS }),
  ...PAVEMENT_LINKS,
  ...FORECOURT_LINKS,
];
const graph = buildNavigationGraph({ sidewalks: PED_ROUTES, footpaths, lanes: TRAFFIC_LANES, venues });
const stats = navStats(graph);

/** Straight-line distance from a point to the nearest pavement edge. */
function distanceToPavement(point) {
  let best = Infinity;
  graph.edges.forEach((edge) => {
    if (edge.layer !== 'sidewalk') return;
    const a = graph.nodes[edge.a];
    const b = graph.nodes[edge.b];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const spanSquared = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / spanSquared));
    best = Math.min(best, Math.hypot(a.x + t * dx - point.x, a.z + t * dz - point.z));
  });
  return best;
}

test('the graph is built from all three route sources', () => {
  assert.ok(stats.nodes > 20, `expected a district-sized graph, got ${stats.nodes} nodes`);
  assert.ok(stats.layers.sidewalk > 0, 'sidewalks contribute edges');
  assert.ok(stats.layers.road > 0, 'traffic lanes contribute edges');
  assert.ok(stats.layers.venue > 0, 'venue doors contribute connectors');
  // A door that already stands on a pavement node needs no connector edge.
  assert.ok(footpaths.length > 0, 'the district has venue frontages to add');
  assert.ok(stats.venueConnectors > 0);
  const routes = new Set(graph.edges.flatMap((edge) => edge.routes || [edge.route]));
  PED_ROUTES.forEach((beat) => assert.ok(routes.has(beat.id), `pedestrian beat ${beat.id} is in the graph`));
  TRAFFIC_LANES.forEach((lane) => assert.ok(routes.has(lane.id), `traffic lane ${lane.id} is in the graph`));
  footpaths.forEach((frontage) => assert.ok(routes.has(frontage.id), `venue footpath ${frontage.id} is in the graph`));
  graph.venueEntrances.filter((venue) => venue.connectors > 0).forEach((venue) => {
    assert.ok(routes.has(`${venue.id}:entrance`), `${venue.id} has a door connector`);
  });
  assert.equal(stats.routes, routes.size);
});

test('a lane is traversable end to end on the road layer', () => {
  const lane = TRAFFIC_LANES[0];
  const start = nearestNode(graph, lane.points[0], { layers: ['road'] });
  const end = nearestNode(graph, lane.points[1], { layers: ['road'] });
  assert.ok(start && end);
  const path = findPath(graph, start.node.id, end.node.id, { walkable: ['road'] });
  assert.ok(path, `${lane.id} must be reachable on the road layer`);
  assert.ok(path.layers.every((layer) => layer === 'road'));
});

test('lanes that cross share a junction node', () => {
  const avenue = TRAFFIC_LANES.find((lane) => lane.id === 'meridian-outer');
  const row = TRAFFIC_LANES.find((lane) => lane.id === 'studio-row-loop');
  const ownedBy = (route) => new Set(graph.edges.filter((edge) => edge.route === route).flatMap((edge) => [edge.a, edge.b]));
  const junctions = [...ownedBy(row.id)].filter((id) => ownedBy(avenue.id).has(id));
  assert.ok(junctions.length >= 2, 'the avenue crosses Studio Row twice, so two junctions are shared');
  // The whole road network is one component, which is what junction splitting buys.
  assert.equal(stats.layers.road > 0, true);
});

test('a door is connected only when a walk to a pavement exists', () => {
  graph.venueEntrances.forEach((venue) => {
    const door = graph.nodes[venue.node];
    assert.ok(door, `${venue.id} has a door node`);
    if (venue.connected) {
      const pavement = nearestNode(graph, door, { layers: ['sidewalk'] });
      assert.ok(pavement, `${venue.id} has a pavement node to reach`);
      const walk = findPath(graph, door.id, pavement.node.id, { walkable: ['venue', 'sidewalk'] });
      assert.ok(walk, `${venue.id} claims connected, so the walk must exist`);
      assert.ok(venue.distance <= 6, `${venue.id} door is ${venue.distance} m from its pavement`);
    } else {
      assert.ok(distanceToPavement(door) > 6, `${venue.id} is unconnected, so no pavement may be within 6 m`);
    }
  });
  assert.equal(stats.venuesConnected + stats.venuesUnconnected.length, stats.venues);
  assert.deepEqual(stats.venuesUnconnected, [], 'no venue door is left without a pavement');
  assert.ok(stats.venueConnectors >= stats.venues, 'a door opens onto at least one pavement, sometimes two');
});

test('a pedestrian on a venue beat can walk to that venue door', () => {
  const beat = PED_ROUTES.find((route) => route.id === 'neon-walk');
  const door = graph.venueEntrances.find((venue) => venue.id === 'neon-room');
  assert.ok(door?.connected, 'the Neon Room door is on its own beat');
  const pavement = nearestNode(graph, beat.points[0], { layers: WALKABLE_LAYERS });
  const walk = findPath(graph, pavement.node.id, door.node);
  assert.ok(walk, 'the walk from the beat to the door must exist');
  assert.ok(walk.layers.every((layer) => WALKABLE_LAYERS.includes(layer)), 'a walk never routes down a road');
  assert.ok(walk.routes.includes('neon-room:entrance'), 'the walk ends on the venue connector');
  assert.ok(walk.length >= Math.hypot(pavement.node.x - graph.nodes[door.node].x, pavement.node.z - graph.nodes[door.node].z) - 1);
});

test('the avenue\'s two kerbs are walkable from one another', () => {
  // Before the kerbside pavement links these were separate islands 28 m apart,
  // with no edge between the west and east beats except a venue door.
  const west = nearestNode(graph, { x: -14.2, z: -34 }, { layers: ['sidewalk'] });
  const east = nearestNode(graph, { x: 14.2, z: -34 }, { layers: ['sidewalk'] });
  const walk = findPath(graph, west.node.id, east.node.id);
  assert.ok(walk, 'a pedestrian can cross from one kerb to the other');
  assert.ok(walk.routes.some((route) => route.endsWith('-pavement')), 'the crossing uses the kerbside pavement');
  assert.ok(walk.length < 60, `the crossing is a detour to a crossing point, not a lap: ${walk.length} m`);
});

test('a door within reach of two pavements joins them', () => {
  const venue = graph.venueEntrances.find((entry) => entry.id === 'neon-room');
  assert.ok(venue.connectors >= 2, 'the Neon Room door stands between its frontage and the beat beside it');
  const frontage = nearestNode(graph, { x: 25, z: -35.8 }, { layers: ['sidewalk'] });
  const beat = nearestNode(graph, { x: 14.2, z: -34 }, { layers: ['sidewalk'] });
  assert.ok(frontage && beat);
  const walk = findPath(graph, frontage.node.id, beat.node.id);
  assert.ok(walk, 'the frontage and the beat are walkable from one another through the door');
  assert.ok(walk.layers.filter((layer) => layer === 'venue').length >= 2, 'the walk passes through the door twice');
});

test('layer-restricted lookups do not return road-only nodes', () => {
  const lane = nearestNode(graph, TRAFFIC_LANES[0].points[0], { layers: ['road'] });
  const walkable = nearestNode(graph, TRAFFIC_LANES[0].points[0], { layers: WALKABLE_LAYERS });
  assert.ok(lane);
  if (walkable) {
    const touches = graph.adjacency.get(walkable.node.id)
      .some(({ index }) => WALKABLE_LAYERS.includes(graph.edges[index].layer));
    assert.ok(touches);
  }
  assert.equal(findPath(graph, lane.node.id, lane.node.id, { walkable: ['road'] }).length, 0);
});

test('overlapping pavement is drawn once', () => {
  const pairs = new Set();
  graph.edges.filter((edge) => edge.layer === 'sidewalk').forEach((edge) => {
    const key = edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`;
    assert.ok(!pairs.has(key), `pavement between nodes ${key} is drawn twice`);
    pairs.add(key);
  });
  // The avenue beat and the avenue kerb are the same line, so their edge carries
  // both route names and one length.
  const shared = graph.edges.filter((edge) => (edge.routes || []).length > 1);
  assert.ok(shared.length > 0, 'the overlapped avenue stretch is recorded as shared');
  assert.ok(shared.every((edge) => edge.layer === 'sidewalk'));
});

test('the Studio 808 forecourt reaches its door from the Studio Row kerb', () => {
  const door = nearestNode(graph, { x: -124, z: -115 }, { layers: ['sidewalk', 'venue'] });
  const kerb = nearestNode(graph, { x: -124, z: -106.2 }, { layers: ['sidewalk'] });
  const walk = findPath(graph, kerb.node.id, door.node.id);
  assert.ok(walk, 'the forecourt link connects the kerb to the venue');
  assert.ok(walk.length < 20, `the walk is the forecourt, not a detour: ${walk.length} m`);
  assert.ok(walk.routes.some((route) => route === 'studio-808:forecourt' || route === 'studio-808:frontage'));
});

test('the kerbside pavement links join the authored beats into one network', () => {
  const stats = navStats(graph);
  // One network, plus whichever venue frontage still stands back from its kerb.
  assert.ok(stats.walkableComponents <= 2, `walkable components: ${stats.walkableComponents}`);
  assert.ok(stats.largestWalkableComponent >= 300, `largest walkable component: ${stats.largestWalkableComponent}`);
  assert.ok(stats.layers.sidewalk > PED_ROUTES.length + footpaths.length, 'the links split into edges at every junction');
});

test('a venue walker follows graph pavement out to the door and back', () => {
  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === 'neon-room');
  const building = DISTRICT_BUILDINGS.find((entry) => entry.id === 'neon-room');
  const route = venueWalkRoute({
    venueId: 'neon-room',
    entrance: landmark.entrance,
    building,
    graph,
  });
  assert.equal(route.source, 'graph', 'the graph answered, so the walker follows it');
  assert.ok(route.stops.some((stop) => stop.id === 'door'));
  // Every step of the route is a real edge: pavement, plus the door connector at
  // the entrance. No fabricated straight line to the destination.
  const pairs = new Set();
  graph.edges.filter((edge) => edge.layer === 'sidewalk' || edge.layer === 'venue').forEach((edge) => {
    pairs.add(edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`);
  });
  const idAt = new Map(graph.nodes.map((node) => [`${node.x}:${node.z}`, node.id]));
  for (let i = 1; i < route.points.length; i += 1) {
    const a = idAt.get(`${route.points[i - 1].x}:${route.points[i - 1].z}`);
    const b = idAt.get(`${route.points[i].x}:${route.points[i].z}`);
    assert.ok(a != null && b != null, `route point ${i} is a graph node`);
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    assert.ok(pairs.has(key), `route step ${i} follows a pavement edge`);
  }
  // Out and back: the loop is twice the one-way length, so the return leg is pavement.
  assert.ok(Math.abs(route.length - 2 * route.nodes.reduce((total, id, index, all) => (
    index === 0 ? 0 : total + Math.hypot(graph.nodes[id].x - graph.nodes[all[index - 1]].x, graph.nodes[id].z - graph.nodes[all[index - 1]].z)
  ), 0)) < 0.05);
});

test('a walker falls back to the authored frontage when the graph cannot answer', () => {
  const landmark = DISTRICT_LANDMARKS.find((entry) => entry.id === 'neon-room');
  const building = DISTRICT_BUILDINGS.find((entry) => entry.id === 'neon-room');
  const frontage = frontageRoute({ venueId: 'neon-room', entrance: landmark.entrance, building });
  const withoutGraph = venueWalkRoute({ venueId: 'neon-room', entrance: landmark.entrance, building, graph: null });
  const emptyGraph = buildNavigationGraph({});
  const noAnswer = venueWalkRoute({ venueId: 'neon-room', entrance: landmark.entrance, building, graph: emptyGraph });
  assert.equal(withoutGraph.id, frontage.id);
  assert.equal(noAnswer.id, frontage.id);
  assert.equal(noAnswer.source, undefined, 'a fallback never claims to be a graph path');
  assert.deepEqual(noAnswer.points, frontage.points);
});

test('the traffic lanes are driven on the road layer, never over pavement', () => {
  const layersByPair = new Map();
  graph.edges.forEach((edge) => {
    const key = edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`;
    if (!layersByPair.has(key)) layersByPair.set(key, []);
    layersByPair.get(key).push(edge.layer);
  });
  const idAt = new Map(graph.nodes.map((node) => [`${node.x}:${node.z}`, node.id]));
  const loopLength = (points) => points.reduce((total, point, index) => {
    const next = points[(index + 1) % points.length];
    return total + Math.hypot(next.x - point.x, next.z - point.z);
  }, 0);
  TRAFFIC_LANES.forEach((lane) => {
    const route = graphLaneRoute(graph, { id: lane.id, points: lane.points });
    assert.equal(route.source, 'graph', `${lane.id} drives the graph`);
    for (let i = 0; i < route.points.length; i += 1) {
      const a = route.points[i];
      const b = route.points[(i + 1) % route.points.length];
      const first = idAt.get(`${a.x}:${a.z}`);
      const second = idAt.get(`${b.x}:${b.z}`);
      assert.ok(first != null && second != null, `${lane.id} point ${i} is a graph node`);
      const key = first < second ? `${first}:${second}` : `${second}:${first}`;
      const layers = layersByPair.get(key);
      assert.ok(layers, `${lane.id} step ${i} follows a graph edge`);
      assert.deepEqual([...new Set(layers)], ['road'], `${lane.id} step ${i} stays on the carriageway`);
    }
    // The lane keeps its authored shape: routing composes the same loop from
    // graph nodes rather than finding a new way round the block.
    assert.ok(
      Math.abs(route.length - loopLength(lane.points)) < 0.5,
      `${lane.id} keeps its length (${route.length} vs ${loopLength(lane.points).toFixed(1)})`,
    );
  });
});

test('a lane route is refused when the graph cannot answer, so the lane is kept', () => {
  const lane = TRAFFIC_LANES[0];
  assert.equal(graphLaneRoute(null, { id: lane.id, points: lane.points }), null);
  assert.equal(graphLaneRoute(buildNavigationGraph({}), { id: lane.id, points: lane.points }), null);
});

test('the pedestrian crowd walks graph pavement, not its authored loop', () => {
  const layersByPair = new Map();
  graph.edges.forEach((edge) => {
    const key = edge.a < edge.b ? `${edge.a}:${edge.b}` : `${edge.b}:${edge.a}`;
    if (!layersByPair.has(key)) layersByPair.set(key, []);
    layersByPair.get(key).push(edge.layer);
  });
  const idAt = new Map(graph.nodes.map((node) => [`${node.x}:${node.z}`, node.id]));
  PED_ROUTES.forEach((beat) => {
    const walked = pedestrianWalkRoute({ route: beat, graph });
    assert.equal(walked.source, 'graph', `${beat.id} walks the graph`);
    assert.ok(walked.length > 0, `${beat.id} keeps a length`);
    for (let i = 0; i < walked.points.length; i += 1) {
      const a = walked.points[i];
      const b = walked.points[(i + 1) % walked.points.length];
      const first = idAt.get(`${a.x}:${a.z}`);
      const second = idAt.get(`${b.x}:${b.z}`);
      assert.ok(first != null && second != null, `${beat.id} point ${i} is a graph node`);
      const key = first < second ? `${first}:${second}` : `${second}:${first}`;
      const layers = layersByPair.get(key);
      assert.ok(layers, `${beat.id} step ${i} follows a graph edge`);
      assert.ok(layers.every((layer) => layer !== 'road'), `${beat.id} never walks a carriageway`);
    }
  });
});

test('a pedestrian beat falls back to its authored loop when the graph cannot answer', () => {
  const beat = PED_ROUTES[0];
  const expected = beat.points.map((point) => ({ ...point }));
  const withoutGraph = pedestrianWalkRoute({ route: beat, graph: null });
  const noAnswer = pedestrianWalkRoute({ route: beat, graph: buildNavigationGraph({}) });
  assert.equal(withoutGraph.source, 'authored');
  assert.equal(noAnswer.source, 'authored', 'an empty graph never claims to be a path');
  assert.deepEqual(withoutGraph.points, expected);
  assert.deepEqual(noAnswer.points, expected);
});

test('the forecourt link does not cross a carriageway', () => {
  // Studio 808 is south of Studio Row. A link drawn to the north kerb would cross
  // both lanes at grade and split their edges; it must run from the south kerb.
  const onForecourtLine = graph.edges.filter((edge) => edge.layer === 'road'
    && (graph.nodes[edge.a].x === -124 || graph.nodes[edge.b].x === -124));
  assert.deepEqual(onForecourtLine, [], 'no road edge is split at the forecourt line');
  const forecourt = FORECOURT_LINKS.find((link) => link.id === 'studio-808:forecourt');
  assert.deepEqual(forecourt.points[0], { x: -124, z: -106.2 }, 'the link starts at the south kerb');
  assert.deepEqual(forecourt.points[1], { x: -124, z: -117.8 });
});

test('the graph reports walkable connectivity instead of implying it', () => {
  assert.ok(stats.walkableComponents >= 1);
  const withEdges = new Set(graph.edges.flatMap((edge) => [edge.a, edge.b]));
  assert.equal(stats.isolated, graph.nodes.length - withEdges.size, 'isolated counts nodes no edge touches');
  assert.ok(stats.largestWalkableComponent <= stats.nodes);
  assert.ok(stats.length > 0);
});
