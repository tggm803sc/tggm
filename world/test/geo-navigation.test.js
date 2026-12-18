import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  buildWorldGraph, planJourney, destinationPoint, routeProgress,
  nearestRoadPoint, PLACE_ANCHORS, WORLD_LINKS, DESTINATIONS,
} from '../src/world/geo/navigation.js';

const load = async slug => JSON.parse(await readFile(new URL(`../public/geo/${slug}.json`, import.meta.url), 'utf8'));

const datasets = Object.fromEntries(await Promise.all(
  Object.keys(PLACE_ANCHORS).map(async slug => [slug, await load(slug)]),
));

let graph;
const world = async () => (graph ||= await buildWorldGraph({ datasets, radius: 900 }));

test('the world frame holds all six datasets', async () => {
  const g = await world();
  assert.equal(g.places.length, 6);
  for (const slug of Object.keys(PLACE_ANCHORS)) {
    assert.ok(g.datasets[slug], `${slug} loaded`);
    assert.ok(g.datasets[slug].provenance.license.match(/ODbL/i));
  }
  assert.ok(g.stats.nodes > 1000, `nodes ${g.stats.nodes}`);
});

test('a driver can route from the family house to 721 East without a menu', async () => {
  const g = await world();
  const route = planJourney(g, 'family-home', '721-east');
  assert.ok(route, 'route found');
  assert.ok(route.metres > 40000, `metres ${route.metres}`);
  assert.ok(route.kilometres > 40);
  assert.ok(route.minutes > 20, `minutes ${route.minutes}`);
  assert.ok(route.steps.length > 3);
  // The journey must use the interstate, not just local streets.
  assert.ok(route.steps.some(s => /I-77/i.test(s.name)), route.steps.map(s => s.name).join(' > '));
  // Every step carries a turn the HUD can render.
  for (const step of route.steps) {
    assert.ok(['left', 'right', 'straight', 'uturn'].includes(step.turn));
    assert.ok(step.metres > 0);
  }
});

test('each city is reachable from the family home', async () => {
  const g = await world();
  for (const id of ['rock-hill', 'fort-mill', 'charlotte', '721-east']) {
    const route = planJourney(g, 'family-home', id);
    assert.ok(route, `route to ${id}`);
    assert.ok(route.metres > 5000, `${id} ${route?.metres}`);
  }
});

test('route progress reports a shrinking distance and a next turn', async () => {
  const g = await world();
  const route = planJourney(g, 'family-home', 'charlotte');
  assert.ok(route);
  const start = routeProgress(route, route.geometry[0].x, route.geometry[0].z);
  const end = routeProgress(route, route.geometry.at(-1).x, route.geometry.at(-1).z);
  assert.ok(start.remainingMetres > end.remainingMetres);
  assert.ok(end.remainingMetres < 5);
  assert.ok(start.instruction.now);
});

test('destinations resolve into the world frame', () => {
  const home = destinationPoint('family-home');
  assert.equal(home.z, PLACE_ANCHORS.chester.z);
  const city = destinationPoint('charlotte');
  assert.equal(city.z, PLACE_ANCHORS.charlotte.z);
  assert.match(city.label, /Charlotte/);
  assert.throws(() => destinationPoint('atlantis'), /Unknown destination/);
});

test('the corridor links are ordered south to north and cover the route', () => {
  const sorted = [...WORLD_LINKS].sort((a, b) => a.from.z - b.from.z);
  assert.deepEqual(sorted, [...WORLD_LINKS]);
  const anchors = Object.values(PLACE_ANCHORS).map(a => a.z).sort((a, b) => a - b);
  assert.deepEqual(anchors, [0, 11000, 23000, 43000, 63000, 64800]);
  assert.ok(DESTINATIONS.length >= 6);
});

test('nearest road points sit on the graph', async () => {
  const g = await world();
  const point = nearestRoadPoint(g, destinationPoint('rock-hill').x, destinationPoint('rock-hill').z, 500);
  assert.ok(point);
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.z));
  assert.equal(nearestRoadPoint(g, 99999, 99999, 100), null);
});

test('the graph build is deterministic', async () => {
  const a = await buildWorldGraph({ datasets, radius: 900 });
  const b = await buildWorldGraph({ datasets, radius: 900 });
  assert.equal(a.stats.nodes, b.stats.nodes);
  assert.equal(a.stats.edges, b.stats.edges);
  const ra = planJourney(a, 'family-home', 'fort-mill');
  const rb = planJourney(b, 'family-home', 'fort-mill');
  assert.equal(Math.round(ra.metres), Math.round(rb.metres));
});
