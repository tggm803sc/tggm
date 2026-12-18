/**
 * The world map frame.
 *
 * Scenes are local: Chester's Main Street, the 721 East courtyard and the I-77
 * corridor each have their own origin. Navigation needs one frame, so this
 * module places all six real datasets in a single compressed world — Chester in
 * the south, Rock Hill and Fort Mill along the corridor, Charlotte and 721 East
 * in the north — and joins them with the links that carry the corridor
 * distance the game compresses.
 *
 * Distances here are gameplay kilometres. The towns themselves are real metres;
 * the gaps between them are not to scale, and no part of this claims otherwise.
 */
import { loadGeoPlace, GEO_PLACES } from './dataset.js';
import { buildRoadGraph, findRoute, nearestNode, remainingDistance, nextInstruction } from './route.js';

/** Where each place sits in the world frame (metres, +z north). */
export const PLACE_ANCHORS = Object.freeze({
  chester: { x: 0, z: 0, slug: 'chester', label: 'Chester, SC' },
  i77: { x: 0, z: 11000, slug: 'i77', label: 'I-77 corridor' },
  'rock-hill': { x: 0, z: 23000, slug: 'rock-hill', label: 'Rock Hill, SC' },
  'fort-mill': { x: 0, z: 43000, slug: 'fort-mill', label: 'Fort Mill, SC' },
  charlotte: { x: 0, z: 63000, slug: 'charlotte', label: 'Charlotte, NC' },
  '721-east': { x: 0, z: 64800, slug: '721-east', label: '721 East Apartments' },
});

/**
 * The routes a player can actually drive, with the distance each compressed
 * gap stands for in the game. `metres` is what the HUD will show.
 */
export const WORLD_LINKS = Object.freeze([
  { from: { x: 0, z: 900 }, to: { x: 0, z: 10200 }, metres: 9500, kind: 'interstate', name: 'I-77 North' },
  { from: { x: 0, z: 11800 }, to: { x: 0, z: 22100 }, metres: 9800, kind: 'interstate', name: 'I-77 North' },
  { from: { x: 0, z: 23900 }, to: { x: 0, z: 42100 }, metres: 17300, kind: 'interstate', name: 'I-77 North' },
  { from: { x: 0, z: 43900 }, to: { x: 0, z: 62100 }, metres: 17200, kind: 'interstate', name: 'I-77 North' },
  { from: { x: 0, z: 63900 }, to: { x: 0, z: 64700 }, metres: 900, kind: 'primary', name: 'East 7th Street' },
]);

/** Landmarks used as navigation destinations, in their own dataset metres. */
export const DESTINATIONS = Object.freeze([
  { id: 'family-home', label: 'Family home · Chester', place: 'chester', x: 0, z: 0 },
  { id: 'downtown-chester', label: 'Downtown Chester', place: 'chester', x: 120, z: -80 },
  { id: 'i77-exit-82', label: 'I-77 Exit 82 · Rock Hill', place: 'rock-hill', x: 0, z: 0 },
  { id: 'rock-hill', label: 'Rock Hill', place: 'rock-hill', x: 0, z: 0 },
  { id: 'fort-mill', label: 'Fort Mill', place: 'fort-mill', x: 0, z: 0 },
  { id: 'charlotte', label: 'Charlotte', place: 'charlotte', x: 0, z: 0 },
  { id: '721-east', label: '721 East Apartments', place: '721-east', x: 0, z: 0 },
]);

function toWorld(place, x, z) {
  const anchor = PLACE_ANCHORS[place];
  if (!anchor) throw new Error(`Unknown place ${place}`);
  return { x: anchor.x + x, z: anchor.z + z };
}

/** Build the whole-world graph from the committed datasets. */
export async function buildWorldGraph({ base = '', datasets = null, radius = 1400 } = {}) {
  const slugs = Object.keys(PLACE_ANCHORS);
  const loaded = datasets || Object.fromEntries(await Promise.all(
    slugs.map(async slug => [slug, await loadGeoPlace(slug, { base })]),
  ));
  const places = slugs.map(slug => ({
    slug,
    data: loaded[slug],
    transform: { x: PLACE_ANCHORS[slug].x, z: PLACE_ANCHORS[slug].z },
  }));
  const graph = buildRoadGraph(places, { radius, links: WORLD_LINKS });
  graph.places = slugs;
  graph.datasets = loaded;
  return graph;
}

/** Resolve a destination id into a world-frame point. */
export function destinationPoint(id) {
  const destination = DESTINATIONS.find(d => d.id === id);
  if (!destination) throw new Error(`Unknown destination ${id}`);
  return { ...toWorld(destination.place, destination.x, destination.z), label: destination.label, id: destination.id };
}

/**
 * Plan a journey between two destinations (or raw world points).
 * Returns the route plus the labels a HUD needs.
 */
export function planJourney(graph, from, to) {
  const start = typeof from === 'string' ? destinationPoint(from) : from;
  const end = typeof to === 'string' ? destinationPoint(to) : to;
  const route = findRoute(graph, start, end);
  if (!route) return null;
  return {
    ...route,
    from: start.label || 'Start',
    to: end.label || 'Destination',
    kilometres: Math.round(route.metres / 100) / 10,
    minutes: Math.round(route.seconds / 60),
    steps: route.steps.map((step, index) => ({
      index,
      turn: step.turn,
      name: step.name,
      metres: step.metres,
      // Kept because turn-by-turn guidance measures distance to the end of the
      // instruction the driver is currently following.
      start: step.start,
      end: step.end,
    })),
  };
}

export function routeProgress(route, x, z) {
  if (!route) return null;
  const instruction = nextInstruction(route, x, z);
  return {
    remainingMetres: Math.round(remainingDistance(route, x, z)),
    instruction,
  };
}

/** Nearest road in the world frame, for spawn and respawn points. */
export function nearestRoadPoint(graph, x, z, maxDistance = 300) {
  const node = nearestNode(graph, x, z, maxDistance);
  return node ? { x: node.x, z: node.z } : null;
}

export const PLACES = GEO_PLACES;
