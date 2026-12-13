/**
 * Chester, South Carolina — the residential block around the family home.
 *
 * Data for the playable neighbourhood scene: the streets, the sidewalks, the
 * neighbouring houses, the three shops on Main, the park, the bus stop, the
 * parking lot and the people you pass. The 3D builder reads this file, so a
 * street name in the UI and a street in the world cannot drift apart.
 *
 * Coordinates are metres in the scene: +x east, +z south. Main Street runs east
 * and west at z = 12; the family home sits on the north side at z = 0.
 */

export const NEIGHBORHOOD = Object.freeze({
  id: 'chester-downtown',
  name: 'Downtown Chester',
  city: 'Chester',
  state: 'South Carolina',
  blurb: 'Six houses, three shops, one park, and the road out of town.',
  scaleNote: 'Compressed residential block · about 220 m of Main Street',
});

export const STREETS = Object.freeze([
  { id: 'main', name: 'Main Street', from: { x: -62, z: 12 }, to: { x: 62, z: 12 }, width: 9, kind: 'street', lanes: 2, speed: 25 },
  // East 7th branches south at Main; a north leg would cross the Stackhouse lot.
  { id: 'seventh', name: 'East 7th Street', from: { x: 0, z: 12 }, to: { x: 0, z: 34 }, width: 7, kind: 'street', lanes: 2, speed: 20 },
  { id: 'pine', name: 'Pine Avenue', from: { x: -36, z: 12 }, to: { x: -36, z: 42 }, width: 6, kind: 'street', lanes: 1, speed: 15 },
  { id: 'school', name: 'School Road', from: { x: 36, z: 12 }, to: { x: 36, z: 42 }, width: 6, kind: 'street', lanes: 1, speed: 15 },
]);

export const SIDEWALKS = Object.freeze([
  { id: 'main-north', along: 'main', z: 6.3, width: 2.4 },
  { id: 'main-south', along: 'main', z: 17.7, width: 2.4 },
  { id: 'seventh-west', along: 'seventh', x: -4.7, width: 2.4 },
  { id: 'seventh-east', along: 'seventh', x: 4.7, width: 2.4 },
]);

export const HOUSES = Object.freeze([
  { id: 'stackhouse', label: 'Stackhouse family home', x: 0, z: 0, w: 18, d: 14, porch: true, color: '#7c6a58', driveway: { x: -5.6, z: 9.6 }, player: true },
  { id: 'rowan', label: 'The Rowan house', x: -28, z: -2, w: 13, d: 11, color: '#6d7f6a', driveway: { x: -33, z: 7 }, family: 'Rowan', kids: 2 },
  { id: 'pierre', label: 'The Pierre house', x: 27, z: -2, w: 14, d: 11, color: '#8a7a63', driveway: { x: 32, z: 7 }, family: 'Pierre', kids: 1 },
  { id: 'okafor', label: 'The Okafor house', x: -28, z: 24, w: 12, d: 10, color: '#8c6f5a', driveway: { x: -33, z: 18 }, family: 'Okafor', kids: 0 },
  { id: 'doyle', label: 'The Doyle house', x: 27, z: 24, w: 12, d: 10, color: '#6f6a7f', driveway: { x: 32, z: 18 }, family: 'Doyle', kids: 3 },
  { id: 'marsh', label: 'The Marsh house', x: -52, z: 2, w: 11, d: 9, color: '#7c6b52', driveway: { x: -57, z: 7 }, family: 'Marsh', kids: 1 },
  { id: 'bell', label: 'The Bell house', x: 52, z: 2, w: 11, d: 9, color: '#6b7c7c', driveway: { x: 57, z: 7 }, family: 'Bell', kids: 0 },
]);

/**
 * The three shops on Main, plus the garage and the church. Each has a door
 * anchor, and each is open at the hours a person would expect.
 */
export const STORES = Object.freeze([
  { id: 'chester-counter', label: 'The Chester Counter', kind: 'diner', x: -18, z: 22, w: 12, d: 9, open: [6, 14], color: '#9a5f45', door: { x: -18, z: 17.2 } },
  { id: 'chester-market', label: 'Chester Market', kind: 'grocery', x: 18, z: 22, w: 14, d: 9, open: [7, 21], color: '#4f6b52', door: { x: 18, z: 17.2 } },
  { id: 'eastside-hardware', label: 'Eastside Hardware', kind: 'hardware', x: -42, z: 22, w: 11, d: 8, open: [7, 19], color: '#6b5f4a', door: { x: -42, z: 17.6 } },
  { id: 'second-spin', label: 'Second Spin Records', kind: 'records', x: 42, z: 23, w: 10, d: 8, open: [11, 20], color: '#5a4a6b', door: { x: 42, z: 18.4 } },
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
  { id: 'rowan-parent', name: 'Ms. Rowan', castId: 'nia-bellamy', x: -24, z: 8, heading: 1.6, role: 'Neighbour, two doors down', lines: { idle: 'Your mother said you were leaving today. Chester gets smaller every year.', near: 'Drive safe. Everybody drives too fast on Main.' } },
  { id: 'doyle-kid', name: 'Theo Doyle', castId: 'zara-kade', x: 24, z: 18, heading: -1.2, role: 'Neighbour’s kid, basketball, opinions', lines: { idle: 'You going to Charlotte? My cousin says the buses there run all night.', near: 'Bring back a record.' } },
  { id: 'marsh-man', name: 'Mr. Marsh', castId: 'harlan-voss', x: -48, z: 8, heading: 0.6, role: 'Neighbour, porch, newspaper', lines: { idle: 'Car sounds alright. Sounds like it needs oil.', near: 'Take the interstate, not the back road. Trust me.' } },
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
export const CHESTER_MAIN_WEST_LANE_Z = 14.35;

export const TOWN_EXIT = Object.freeze({
  road: 'SC-9',
  from: { x: 62, z: 12 },
  to: { x: 86, z: 12 },
  width: 9,
  // Must equal SCENE_GATES['scene-neighborhood'].outbound.at: the gate is the
  // crossing point, and the painted road beyond it is the continuation the
  // corridor scene actually plays.
  triggerX: 55,
  signX: 39,
  // The inbound threshold belongs to the corridor, not the Chester spawn.
  returnGateZ: 12,
  // West of the outbound gate and behind the departing 77X, in its lane.
  // Spawning at the centerline beside the coach can squeeze a turning car
  // toward oncoming traffic before the driver can straighten out.
  returnSpawn: { x: 52, z: CHESTER_MAIN_WEST_LANE_Z, heading: -Math.PI / 2 },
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
export const NEIGHBORHOOD_ANCHORS = Object.freeze([
  { id: 'home-door', label: 'Go back inside', prompt: 'Go back into the house', x: 0, z: 7.4, radius: 1.7 },
  { id: 'drive', label: 'Get in the car', prompt: 'Get in your car and plan the drive', x: -5.6, z: 9.6, radius: 2.6, priority: 0 },
  { id: 'bus-stop', label: 'Wait for the bus', prompt: 'Check the Charlotte bus', x: 7, z: 17.5, radius: 2.0 },
  { id: 'diner', label: 'The Chester Counter', prompt: 'Go to the diner', x: -18, z: 17.4, radius: 1.9 },
  { id: 'market', label: 'Chester Market', prompt: 'Go to the market', x: 18, z: 17.4, radius: 1.9 },
  { id: 'hardware', label: 'Eastside Hardware', prompt: 'Go to the hardware store', x: -42, z: 17.8, radius: 1.9 },
  { id: 'records', label: 'Second Spin Records', prompt: 'Dig through the records', x: 42, z: 18.6, radius: 1.9 },
  { id: 'park', label: 'Chester Park', prompt: 'Walk into the park', x: 54, z: 22.4, radius: 2.2 },
  { id: 'fuel', label: 'Main Street Garage', prompt: 'Fuel up the car', x: -56, z: 17.8, radius: 2.0 },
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
