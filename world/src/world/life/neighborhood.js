/**
 * Chester, South Carolina — the residential block around the family home.
 *
 * Data for the playable neighbourhood scene: the streets, the sidewalks, the
 * neighbouring houses, the three shops on Main, the park, the bus stop, the
 * parking lot and the people you pass. The 3D builder reads this file, so a
 * street name in the UI and a street in the world cannot drift apart.
 *
 * Coordinates are metres in the scene: +x east, +z south. Main Street runs east
 * and west at z = 12; the family home sits on the north side.
 */

import { CHESTER_HOUSE_SETBACK, FAMILY_FALLBACK_CAR, familyToChester } from './chester-property-layout.js';

import { SC9_EXIT_X } from './chester-sc9-route.js';

export const NEIGHBORHOOD = Object.freeze({
  id: 'chester-downtown',
  name: 'Downtown Chester',
  city: 'Chester',
  state: 'South Carolina',
  blurb: 'Six houses, three shops, one park, and the road out of town.',
  scaleNote: '340 m along Main Street · 99 m between residential junctions',
});

// World metres, not a scene-object scale: keep the established lanes, turn
// footprints and door thresholds at normal physical size. The family plot
// itself remains in the original frame shared by its interior and garage.
export const CHESTER_BLOCK = Object.freeze({
  west: -170, east: 170, mainZ: 12, north: -64, south: 94,
  westJunction: -99, eastJunction: 99,
});
const B = CHESTER_BLOCK;

export const STREETS = Object.freeze([
  { id: 'main', name: 'Main Street', from: { x: B.west, z: B.mainZ }, to: { x: B.east, z: B.mainZ }, width: 9, kind: 'street', lanes: 2, speed: 25 },
  // East 7th branches south at Main; a north leg would cross the Stackhouse lot.
  { id: 'seventh', name: 'East 7th Street', from: { x: 0, z: 12 }, to: { x: 0, z: 70 }, width: 7, kind: 'street', lanes: 2, speed: 20 },
  { id: 'pine', name: 'Pine Avenue', from: { x: B.westJunction, z: B.mainZ }, to: { x: B.westJunction, z: B.south }, width: 6, kind: 'street', lanes: 1, speed: 15 },
  { id: 'school', name: 'School Road', from: { x: B.eastJunction, z: B.mainZ }, to: { x: B.eastJunction, z: B.south }, width: 6, kind: 'street', lanes: 1, speed: 15 },
]);

export const SIDEWALKS = Object.freeze([
  { id: 'main-north', along: 'main', z: 5.58, width: 2.4 },
  { id: 'main-south', along: 'main', z: 18.42, width: 2.4 },
  { id: 'seventh-west', along: 'seventh', x: -5.16, width: 2.4 },
  { id: 'seventh-east', along: 'seventh', x: 5.16, width: 2.4 },
]);

const ORIGINAL_HOUSES = [
  { id: 'stackhouse', label: 'Stackhouse family home', x: 0, z: 0, w: 18, d: 14, porch: true, color: '#7c6a58', driveway: { x: -5.6, z: 9.6 }, player: true },
  { id: 'rowan', label: 'The Rowan house', x: -49, z: -21, w: 13, d: 11, color: '#6d7f6a', driveway: { x: -54, z: 7.5 }, family: 'Rowan', kids: 2 },
  { id: 'pierre', label: 'The Pierre house', x: 48, z: -20, w: 14, d: 11, color: '#8a7a63', driveway: { x: 53.5, z: 7.5 }, family: 'Pierre', kids: 1 },
  { id: 'okafor', label: 'The Okafor house', x: -62, z: 46, w: 12, d: 10, color: '#8c6f5a', driveway: { x: -67, z: 16.5 }, family: 'Okafor', kids: 0 },
  { id: 'doyle', label: 'The Doyle house', x: 80, z: 46, w: 12, d: 10, color: '#6f6a7f', driveway: { x: 84.5, z: 16.5 }, family: 'Doyle', kids: 3 },
  { id: 'marsh', label: 'The Marsh house', x: -134, z: -19, w: 11, d: 9, color: '#7c6b52', driveway: { x: -138.5, z: 7.5 }, family: 'Marsh', kids: 1 },
  { id: 'bell', label: 'The Bell house', x: 135, z: -20, w: 11, d: 9, color: '#6b7c7c', driveway: { x: 139.5, z: 7.5 }, family: 'Bell', kids: 0 },
];
export const HOUSES = Object.freeze(ORIGINAL_HOUSES.map(row => Object.freeze({
  ...row, z:row.z + (row.z>B.mainZ ? 1 : -1)*CHESTER_HOUSE_SETBACK,
  driveway:row.player ? familyToChester(FAMILY_FALLBACK_CAR) : row.driveway,
})));

/** Each lot keeps its house-sized footprint and gains a driveway that
 * actually meets the paved road. Porch/drive profiles are authored in metres. */
export function chesterResidentialLot(row) {
  const facesNorth = row.z > B.mainZ;
  const front = row.z + (facesNorth ? -1 : 1) * row.d / 2;
  const roadEdge = B.mainZ + (facesNorth ? 1 : -1) * STREETS[0].width / 2;
  const driveEnd = front + (facesNorth ? -3.05 : 3.05);
  return {
    facesNorth, front, roadEdge,
    drive: { x:row.driveway.x, z:(roadEdge+driveEnd)/2, minZ:Math.min(roadEdge,driveEnd),
      maxZ:Math.max(roadEdge,driveEnd), width:4.6, length:Math.abs(roadEdge-driveEnd) },
    lot: { minX:row.x-row.w*.5-6.5, maxX:row.x+row.w*.5+6.5,
      minZ:facesNorth ? roadEdge + 2.55 : row.z-row.d*.5-13,
      maxZ:facesNorth ? row.z+row.d*.5+13 : roadEdge-2.55 },
  };
}

/**
 * The three shops on Main, plus the garage and the church. Each has a door
 * anchor, and each is open at the hours a person would expect.
 */
export const STORES = Object.freeze([
  { id: 'chester-counter', label: 'The Chester Counter', kind: 'diner', x: -18, z: 22, w: 12, d: 9, open: [6, 14], color: '#9a5f45', door: { x: -16.5, z: 17.2 } },
  { id: 'chester-market', label: 'Chester Market', kind: 'grocery', x: 18, z: 22, w: 14, d: 9, open: [7, 21], color: '#4f6b52', door: { x: 18, z: 18.61 } },
  { id: 'eastside-hardware', label: 'Eastside Hardware', kind: 'hardware', x: -42, z: 22, w: 11, d: 8, open: [7, 19], color: '#6b5f4a', door: { x: -42, z: 17.6 } },
  { id: 'second-spin', label: 'Second Spin Records', kind: 'records', x: 34, z: 23, w: 10, d: 8, open: [11, 20], color: '#5a4a6b', door: { x: 37.8, z: 18.4 } },
  { id: 'main-street-garage', label: 'Main Street Garage', kind: 'fuel', x: -56, z: 22, w: 12, d: 8, open: [6, 22], color: '#4a4f55', door: { x: -56, z: 17.6 }, fuel: true },
]);

export const PARK = Object.freeze({
  id: 'chester-park',
  label: 'Chester Park',
  x: 54,
  z: 30,
  w: 22,
  d: 16,
  features: ['basketball court', 'playground', 'benches', 'field'],
});

export const BUS_STOP = Object.freeze({ id: 'main-and-seventh', label: 'Main & 7th bus stop', x: 7, z: 17.5, routes: ['Chester loop', '77X Charlotte express'] });

export const PARKING = Object.freeze([
  { id: 'market-lot', label: 'Market parking', x: 22, z: 12 + 12, rows: 2, spaces: 8 },
  { id: 'park-lot', label: 'Park parking', x: 54, z: 42, rows: 1, spaces: 6 },
]);

export const NEIGHBOURS = Object.freeze([
  { id: 'rowan-parent', name: 'Ms. Rowan', castId: 'nia-bellamy', x: -48.4, z: 4.3, heading: 1.6, role: 'Neighbour, two doors down', lines: { idle: 'Your mother said you were leaving today. Chester gets smaller every year.', near: 'Drive safe. Everybody drives too fast on Main.' } },
  { id: 'doyle-kid', name: 'Theo Doyle', castId: 'zara-kade', x: 79.4, z: 21, heading: -1.2, role: 'Neighbour’s kid, basketball, opinions', lines: { idle: 'You going to Charlotte? My cousin says the buses there run all night.', near: 'Bring back a record.' } },
  { id: 'marsh-man', name: 'Mr. Marsh', castId: 'harlan-voss', x: -133.2, z: 4.0, heading: 0.6, role: 'Neighbour, porch, newspaper', lines: { idle: 'Car sounds alright. Sounds like it needs oil.', near: 'Take the interstate, not the back road. Trust me.' } },
]);

/**
 * The road out of town.
 *
 * Main Street does not stop at the last house: it becomes SC-9 and meets the
 * I-77 on-ramp. Both the 3D block and the session read this one record, so the
 * painted road, the sign, the crossing point and the prompt cannot drift apart.
 * `triggerX` is where the block ends and the corridor scene takes over; it sits
 * inside `bounds.maxX` so a car or a walker can actually reach it.
 */
export const TOWN_EXIT = Object.freeze({
  road: 'SC-9',
  from: { x: B.east, z: B.mainZ },
  to: { x: B.east + 24, z: B.mainZ },
  width: 9,
  // Must equal SCENE_GATES['scene-neighborhood'].outbound.at: the gate is the
  // crossing point, and the painted road beyond it is the continuation the
  // corridor scene actually plays.
  triggerX: SC9_EXIT_X,
  signX: B.east + 4,
  // West of the outbound gate, so coming home does not immediately re-cross it
  // and bounce the car back onto the interstate.
  returnSpawn: { x: SC9_EXIT_X - 2, z: B.mainZ + 2.45, heading: -Math.PI / 2 },
});

export const TRAFFIC = Object.freeze([
  { id: 'main-east', street: 'main', direction: 1, speed: 22, vehicles: 3, color: '#8a4a4a' },
  { id: 'main-west', street: 'main', direction: -1, speed: 20, vehicles: 2, color: '#4a6a8a' },
  { id: 'seventh-north', street: 'seventh', direction: -1, speed: 16, vehicles: 1, color: '#6a6a6a' },
]);

export const LOCAL_ACTIVITIES = Object.freeze([
  { id: 'neighbour-chat', label: 'Talk to a neighbour', where: 'Sidewalk', minutes: 10, effect: 'social' },
  { id: 'diner-breakfast', label: 'Breakfast at the Counter', where: 'The Chester Counter', minutes: 40, effect: 'energy' },
  { id: 'park-pickup', label: 'Pick-up basketball', where: 'Chester Park', minutes: 60, effect: 'mood' },
  { id: 'record-store', label: 'Dig at Second Spin', where: 'Second Spin Records', minutes: 55, effect: 'inspiration' },
  { id: 'grocery-run', label: 'Grocery run', where: 'Chester Market', minutes: 50, effect: 'energy' },
  { id: 'bus-to-charlotte', label: 'Take the 77X to Charlotte', where: 'Main & 7th', minutes: 150, effect: 'travel' },
  { id: 'drive-to-charlotte', label: 'Drive to Charlotte', where: 'Your driveway', minutes: 110, effect: 'travel' },
]);

/** Anchors the world turns into press-E prompts. */
const recordStoreDoor=STORES.find(row=>row.id==='second-spin').door;
export const NEIGHBORHOOD_ANCHORS = Object.freeze([
  { id: 'home-door', label: 'Enter Family House', prompt: 'Enter Family House', ...familyToChester({x:0,z:7.4}), radius: 1.7 },
  { id: 'drive', label: 'Get in the car', prompt: 'Get in your car and plan the drive', ...familyToChester(FAMILY_FALLBACK_CAR), radius: 2.6, priority: 0 },
  { id: 'bus-stop', label: 'Wait for the bus', prompt: 'Check the Charlotte bus', x: 7, z: 17.5, radius: 2.0 },
  { id: 'diner', label: 'The Chester Counter', prompt: 'Go to the diner', x: -16.5, z: 17.4, radius: 1.9 },
  { id: 'market', label: 'Chester Market', prompt: 'Go to the market', x: 18, z: 18.61, radius: 1.9 },
  { id: 'hardware', label: 'Eastside Hardware', prompt: 'Check the Eastside Hardware service board', x: -42, z: 17.8, radius: 1.9 },
  { id: 'records', label: 'Second Spin Records', prompt: 'Dig through the records', x: recordStoreDoor.x, z: 18.6, radius: 1.9 },
  { id: 'park', label: 'Chester Park', prompt: 'Check Chester Park activities', x: 54, z: 22.4, radius: 2.2 },
  { id: 'fuel', label: 'Main Street Garage', prompt: 'Outdoor fuel bay · west on Main', x: -56, z: 17.8, radius: 2.0 },
]);

export function neighbourhoodSummary() {
  return {
    ...NEIGHBORHOOD,
    streets: STREETS.map((row) => ({ ...row })),
    houses: HOUSES.length,
    stores: STORES.length,
    neighbours: NEIGHBOURS.length,
    activities: LOCAL_ACTIVITIES.length,
    anchors: NEIGHBORHOOD_ANCHORS.length,
    park: { ...PARK },
    busStop: { ...BUS_STOP },
  };
}
