/**
 * TGG Living City — district connections.
 *
 * Connected districts: Chester ↔ Midtown ↔ East Lofts ↔ The Crown district,
 * each with travel routes, transit times, and border crossings. A player or NPC
 * can travel between districts by walking, driving or transit. The connection
 * graph is pure data; the session owns movement and the nav-graph owns pathfinding.
 */
export const DISTRICTS = Object.freeze({
  chester: {
    id: 'chester',
    label: 'Chester',
    x: 0, z: 0,
    kind: 'residential',
    population: 8000,
    venues: ['family-home', 'park', 'bus-stop', 'main-street-shops'],
    connections: ['midtown', 'east-lofts'],
  },
  midtown: {
    id: 'midtown',
    label: 'Midtown',
    x: 124, z: -61,
    kind: 'commercial',
    population: 24000,
    venues: ['crown-venue', 'studios', 'restaurants', 'businesses', 'shops'],
    connections: ['chester', 'east-lofts', 'harborline'],
  },
  'east-lofts': {
    id: 'east-lofts',
    label: 'East Lofts',
    x: 124, z: -61,
    kind: 'mixed',
    population: 12000,
    venues: ['apartments', 'lofts', 'cafes', 'galleries'],
    connections: ['chester', 'midtown'],
  },
  'harborline': {
    id: 'harborline',
    label: 'Harborline',
    x: 300, z: -200,
    kind: 'industrial',
    population: 3000,
    venues: ['docks', 'warehouses', 'ferry-terminal'],
    connections: ['midtown'],
  },
});

/** Travel route between two districts: distance, transit time, mode. */
export const DISTRICT_ROUTES = Object.freeze([
  { from: 'chester', to: 'midtown', distance: 4.2, walkMinutes: 52, driveMinutes: 12, transitMinutes: 18, mode: 'road' },
  { from: 'midtown', to: 'chester', distance: 4.2, walkMinutes: 52, driveMinutes: 12, transitMinutes: 18, mode: 'road' },
  { from: 'chester', to: 'east-lofts', distance: 2.8, walkMinutes: 35, driveMinutes: 8, transitMinutes: 14, mode: 'road' },
  { from: 'east-lofts', to: 'chester', distance: 2.8, walkMinutes: 35, driveMinutes: 8, transitMinutes: 14, mode: 'road' },
  { from: 'midtown', to: 'east-lofts', distance: 1.4, walkMinutes: 18, driveMinutes: 5, transitMinutes: 7, mode: 'road' },
  { from: 'east-lofts', to: 'midtown', distance: 1.4, walkMinutes: 18, driveMinutes: 5, transitMinutes: 7, mode: 'road' },
  { from: 'midtown', to: 'harborline', distance: 8.6, walkMinutes: null, driveMinutes: 22, transitMinutes: 35, mode: 'road' },
  { from: 'harborline', to: 'midtown', distance: 8.6, walkMinutes: null, driveMinutes: 22, transitMinutes: 35, mode: 'road' },
]);

/** Find a route between two districts. */
export function findRoute(from, to) {
  return DISTRICT_ROUTES.find((r) => r.from === from && r.to === to) || null;
}

/** All districts connected to a given district. */
export function connectedDistricts(districtId) {
  const district = DISTRICTS[districtId];
  return district ? district.connections.map((id) => DISTRICTS[id]).filter(Boolean) : [];
}

/** All district ids. */
export function districtIds() {
  return Object.keys(DISTRICTS);
}

/** Travel cost between districts for a given mode. */
export function travelCost(from, to, mode = 'drive') {
  const route = findRoute(from, to);
  if (!route) return null;
  const key = mode === 'walk' ? 'walkMinutes' : mode === 'transit' ? 'transitMinutes' : 'driveMinutes';
  return { distance: route.distance, minutes: route[key], mode };
}
