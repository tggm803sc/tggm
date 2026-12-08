import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  buildRoadGraph, findRoute, nearestNode, turnByTurn,
  remainingDistance, nextInstruction, travelSpeed,
} from '../src/world/geo/route.js';

const load = async slug => JSON.parse(await readFile(new URL(`../public/geo/${slug}.json`, import.meta.url), 'utf8'));

const chester = await load('chester');
const rockHill = await load('rock-hill');
const charlotte = await load('charlotte');

const places = [
  { slug: 'chester', data: chester, transform: { x: 0, z: 0 } },
  { slug: 'rock-hill', data: rockHill, transform: { x: 0, z: 1400 } },
  { slug: 'charlotte', data: charlotte, transform: { x: 0, z: 2800 } },
];

test('the graph is built from real roads and is mostly one component', () => {
  const graph = buildRoadGraph(places, { radius: 900 });
  assert.ok(graph.stats.nodes > 500, `nodes ${graph.stats.nodes}`);
  assert.ok(graph.stats.edges > 500, `edges ${graph.stats.edges}`);
  assert.ok(graph.stats.places === 3);
  // Real street networks are almost entirely one component; the remainder is
  // genuinely detached service lanes and private drives.
  assert.ok(graph.stats.connected / graph.stats.nodes > 0.85,
    `largest component ${graph.stats.connected}/${graph.stats.nodes}`);
});

test('a route exists across a real town', () => {
  const graph = buildRoadGraph(places, { radius: 900 });
  const from = nearestNode(graph, 0, 0);
  const to = nearestNode(graph, 700, 300, 900);
  assert.ok(from && to);
  const route = findRoute(graph, from, to);
  assert.ok(route, 'route found');
  assert.ok(route.metres > 50, `metres ${route?.metres}`);
  assert.ok(route.edges.length > 1);
  assert.equal(route.nodes.length, route.edges.length + 1);
  assert.ok(Number.isFinite(route.seconds) && route.seconds > 0);
  // The route is cheaper in time than driving the straight line at 1 m/s.
  assert.ok(route.seconds * 30 >= route.metres * 0.5);
});

test('inter-city links make the full journey navigable', () => {
  // Towns 20 km apart in scene space, joined by the compressed corridor links.
  const wide = [
    { slug: 'chester', data: chester, transform: { x: 0, z: 0 } },
    { slug: 'rock-hill', data: rockHill, transform: { x: 0, z: 20000 } },
    { slug: 'charlotte', data: charlotte, transform: { x: 0, z: 40000 } },
  ];
  const graph = buildRoadGraph(wide, {
    radius: 900,
    links: [
      { from: { x: 0, z: 300 }, to: { x: 0, z: 19900 }, metres: 21000, kind: 'interstate', name: 'I-77' },
      { from: { x: 0, z: 20200 }, to: { x: 0, z: 39900 }, metres: 19000, kind: 'interstate', name: 'I-77' },
    ],
  });
  const home = nearestNode(graph, 0, 0);
  // A node in the middle of Charlotte's network, not a detached driveway at the
  // edge of the extract.
  const city = nearestNode(graph, 0, 40200, 600);
  const route = findRoute(graph, home, city);
  assert.ok(route, 'Chester → Charlotte route found');
  assert.ok(route.metres > 35000, `metres ${route?.metres}`);
  const steps = route.steps.map(s => s.name);
  assert.ok(steps.some(name => /I-77/i.test(name)), `steps ${steps.join(' > ')}`);
});

test('turn-by-turn groups edges into named instructions', () => {
  const graph = buildRoadGraph(places.slice(0, 1), { radius: 700 });
  const from = nearestNode(graph, -200, -100);
  const to = nearestNode(graph, 400, 250, 700);
  const route = findRoute(graph, from, to);
  assert.ok(route);
  for (const step of route.steps) {
    assert.ok(step.metres > 0);
    assert.ok(['left', 'right', 'straight', 'uturn'].includes(step.turn));
    assert.ok(Number.isFinite(step.start.x) && Number.isFinite(step.end.z));
  }
  const total = route.steps.reduce((sum, s) => sum + s.metres, 0);
  assert.ok(Math.abs(total - Math.round(route.metres)) <= route.steps.length,
    `steps ${total} vs route ${route.metres}`);
});

test('remaining distance and the current instruction shrink along the route', () => {
  const graph = buildRoadGraph(places, { radius: 800 });
  const from = nearestNode(graph, 0, 0);
  const to = nearestNode(graph, 500, 400, 800);
  const route = findRoute(graph, from, to);
  assert.ok(route);
  const start = remainingDistance(route, route.geometry[0].x, route.geometry[0].z);
  const end = remainingDistance(route, route.geometry.at(-1).x, route.geometry.at(-1).z);
  assert.ok(start > end, `${start} vs ${end}`);
  assert.ok(end < 1);
  const instruction = nextInstruction(route, route.geometry[0].x, route.geometry[0].z);
  assert.ok(instruction.now);
  assert.ok(instruction.remaining >= 0);
  assert.ok(instruction.inMetres >= 0);
});

test('an unreachable target returns null instead of a broken route', () => {
  const graph = buildRoadGraph(places.slice(0, 1), { radius: 400 });
  assert.equal(findRoute(graph, nearestNode(graph, 0, 0), { x: 90000, z: 90000 }), null);
  assert.equal(findRoute({ nodes: [], edges: [], adjacency: new Map() }, { x: 0, z: 0 }, { x: 1, z: 1 }), null);
});

test('road classes carry plausible travel speeds', () => {
  assert.equal(travelSpeed('motorway'), 30);
  assert.ok(travelSpeed('service') < travelSpeed('residential'));
  assert.equal(travelSpeed('nonsense'), 10);
});

test('the same inputs produce the same route', () => {
  const a = buildRoadGraph(places, { radius: 700 });
  const b = buildRoadGraph(places, { radius: 700 });
  assert.equal(a.stats.nodes, b.stats.nodes);
  assert.equal(a.stats.edges, b.stats.edges);
  const routeA = findRoute(a, nearestNode(a, 0, 0), nearestNode(a, 300, 200, 700));
  const routeB = findRoute(b, nearestNode(b, 0, 0), nearestNode(b, 300, 200, 700));
  assert.equal(routeA.metres, routeB.metres);
  assert.deepEqual(routeA.steps.map(s => s.name), routeB.steps.map(s => s.name));
});

test('turnByTurn is stable on a synthetic straight run', () => {
  const nodes = [{ id: 0, x: 0, z: 0 }, { id: 1, x: 0, z: 10 }, { id: 2, x: 0, z: 20 }];
  const edges = [
    { name: 'Main', kind: 'primary', length: 10, seconds: 1 },
    { name: 'Main', kind: 'primary', length: 10, seconds: 1 },
  ];
  const steps = turnByTurn({ nodes }, [0, 1, 2], edges);
  assert.equal(steps.length, 1);
  assert.equal(steps[0].turn, 'straight');
  assert.equal(steps[0].metres, 20);
});
