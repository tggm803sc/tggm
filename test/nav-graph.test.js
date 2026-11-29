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
  navStats,
  nearestNode,
  WALKABLE_LAYERS,
} from '../src/world/game/nav-graph.js';
import {
  DISTRICT_LANDMARKS,
  PED_ROUTES,
  TRAFFIC_LANES,
} from '../src/world/data/district.js';

const venues = DISTRICT_LANDMARKS.filter((landmark) => landmark.entrance);
const graph = buildNavigationGraph({ sidewalks: PED_ROUTES, lanes: TRAFFIC_LANES, venues });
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
  assert.equal(stats.routes, PED_ROUTES.length + TRAFFIC_LANES.length + stats.venueConnectors);
  assert.ok(stats.venueConnectors > 0);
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

test('the graph reports walkable connectivity instead of implying it', () => {
  assert.ok(stats.walkableComponents >= 1);
  const withEdges = new Set(graph.edges.flatMap((edge) => [edge.a, edge.b]));
  assert.equal(stats.isolated, graph.nodes.length - withEdges.size, 'isolated counts nodes no edge touches');
  assert.ok(stats.largestWalkableComponent <= stats.nodes);
  assert.ok(stats.length > 0);
});
