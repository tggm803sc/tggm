/**
 * TGG CITY RUSH / TGG RIDE — the transportation catalogue.
 *
 * One place for the numbers the career, the arcade mode, the phone app and the
 * business all read: licensed stops, vehicle classes, career ranks, demand by
 * hour, passenger archetypes and the rival companies.
 *
 * Everything here is original TGG content. The stops are the venues that
 * already exist in Meridian, so a fare is a trip between two places a player
 * can actually walk into, not a pair of invented map pins.
 */
import { VENUES } from './venues.js';

/** The district is a compressed Meridian: one world unit reads as six metres. */
export const METRES_PER_UNIT = 6;
/** Roads are not straight lines, so a pick-up uses a detour factor. */
export const ROAD_FACTOR = 1.18;
/** How close the vehicle has to be before the fare counts as arrived. */
export const PICKUP_RADIUS = 7;
export const DROPOFF_RADIUS = 7;

/**
 * What kind of stop a venue is. Demand, passenger lines and the airport queue
 * all key off this, so a club at 02:00 and an office at 09:00 behave
 * differently without a per-venue table.
 */
const STOP_KINDS = {
  'neon-room': 'nightlife',
  'the-current': 'media',
  'vega-casting': 'studio',
  'the-vault': 'business',
  'meridian-diner': 'hospitality',
  harborline: 'waterfront',
  'west-depot': 'station',
  'crown-records': 'studio',
  'voss-office': 'executive',
  'meridian-festival': 'festival',
  'nadine-salon': 'hospitality',
  'studio-808': 'studio',
  'meridian-hall': 'civic',
  'meridian-block': 'street',
  'pier-12': 'waterfront',
  'the-crown': 'venue',
  'salt-flats': 'industrial',
};

/** Every place a fare can start or end. */
export const TRANSPORT_STOPS = VENUES.map((venue) => ({
  id: venue.id,
  name: venue.name,
  kind: STOP_KINDS[venue.id] || 'city',
  x: venue.entrance.x,
  z: venue.entrance.z,
}));

export function stopById(id) {
  return TRANSPORT_STOPS.find((stop) => stop.id === id) || null;
}

export function stopName(id) {
  return stopById(id)?.name || 'Meridian';
}

/**
 * The licensed fleet. `powertrain` drives running costs (charging is cheaper
 * than fuelling), `seats` gates how many passengers a tour or airport run can
 * carry, and `class` is what VIP contracts ask for.
 */
export const VEHICLE_CLASSES = [
  {
    id: 'city-taxi',
    name: 'Meridian City Taxi',
    klass: 'taxi',
    seats: 4,
    price: 0,
    upkeep: 18,
    powertrain: 'fuel',
    unlockLevel: 1,
    base: 3.2,
    perKm: 1.9,
    perMin: 0.55,
    minimum: 6,
    speed: 8.5,
    blurb: 'The yellow the city knows. Metered, medallioned, and yours from day one.',
  },
  {
    id: 'executive-sedan',
    name: 'Executive Sedan',
    klass: 'executive',
    seats: 4,
    price: 42000,
    upkeep: 42,
    powertrain: 'fuel',
    unlockLevel: 15,
    base: 7.0,
    perKm: 3.1,
    perMin: 0.9,
    minimum: 22,
    speed: 10.2,
    blurb: 'Quiet cabin, rear climate, a boot that fits a garment bag. Label work.',
  },
  {
    id: 'vip-suv',
    name: 'VIP SUV',
    klass: 'vip',
    seats: 6,
    price: 68000,
    upkeep: 58,
    powertrain: 'fuel',
    unlockLevel: 20,
    base: 9.5,
    perKm: 3.8,
    perMin: 1.1,
    minimum: 38,
    speed: 9.8,
    blurb: 'Six seats and a blacked-out rear. The entourage goes in one car.',
  },
  {
    id: 'limousine',
    name: 'Meridian Limousine',
    klass: 'luxury',
    seats: 8,
    price: 125000,
    upkeep: 96,
    powertrain: 'fuel',
    unlockLevel: 20,
    base: 14,
    perKm: 5.2,
    perMin: 1.6,
    minimum: 90,
    speed: 8.0,
    blurb: 'Red carpet, festival gate, premiere. Priced by the hour, not the metre.',
  },
  {
    id: 'tour-van',
    name: 'Tour Passenger Van',
    klass: 'van',
    seats: 9,
    price: 54000,
    upkeep: 50,
    powertrain: 'fuel',
    unlockLevel: 20,
    base: 8.0,
    perKm: 2.7,
    perMin: 0.8,
    minimum: 40,
    speed: 7.8,
    blurb: 'Crew, cases, cable trunks. The unglamorous half of a tour that pays.',
  },
  {
    id: 'ev-taxi',
    name: 'TGG Electric Taxi',
    klass: 'electric',
    seats: 4,
    price: 36000,
    upkeep: 12,
    powertrain: 'charge',
    unlockLevel: 75,
    base: 3.6,
    perKm: 1.7,
    perMin: 0.5,
    minimum: 7,
    speed: 9.4,
    blurb: 'Silent at 03:00, cheap to run, and the only cab the Green Line books.',
  },
  {
    id: 'autocab',
    name: 'TGG AutoCab',
    klass: 'autonomous',
    seats: 4,
    price: 96000,
    upkeep: 20,
    powertrain: 'charge',
    unlockLevel: 75,
    base: 5.0,
    perKm: 1.4,
    perMin: 0.3,
    minimum: 9,
    speed: 9.0,
    blurb: 'No driver to pay and no small talk to survive. A fleet you dispatch, not drive.',
  },
];

export function vehicleClassById(id) {
  return VEHICLE_CLASSES.find((entry) => entry.id === id) || VEHICLE_CLASSES[0];
}

/** The six transportation careers the one transportation ladder covers. */
export const TRANSPORT_TRACKS = [
  { id: 'taxi', label: 'City Taxi', unlockLevel: 1, blurb: 'Street hails, metered fares, the medallion.' },
  { id: 'rideshare', label: 'TGG RIDE', unlockLevel: 5, blurb: 'App requests, ratings and surge.' },
  { id: 'airport', label: 'Airport Transfers', unlockLevel: 5, blurb: 'Arrivals, departures and the long queue.' },
  { id: 'chauffeur', label: 'VIP Chauffeur', unlockLevel: 15, blurb: 'Executive cars, artist riders, red carpets.' },
  { id: 'tour', label: 'Tour Transportation', unlockLevel: 20, blurb: 'Moving a whole crew between cities of the tour.' },
  { id: 'owner', label: 'Transportation Business', unlockLevel: 40, blurb: 'Garages, drivers, payroll and contracts.' },
];

/**
 * Ten ranks, matching the career board in the brief. `unlocks` is what the rank
 * actually opens in code — the UI reads the same list, so a rank cannot claim
 * something the systems do not gate.
 */
export const TRANSPORT_RANKS = [
  { level: 1, name: 'Rookie Driver', xp: 0, unlocks: ['taxi'] },
  { level: 5, name: 'City Professional', xp: 900, unlocks: ['rideshare', 'airport'] },
  { level: 10, name: 'Rush Specialist', xp: 2600, unlocks: ['city-rush'] },
  { level: 15, name: 'Executive Driver', xp: 5200, unlocks: ['luxury'] },
  { level: 20, name: 'Celebrity Chauffeur', xp: 9000, unlocks: ['vip'] },
  { level: 30, name: 'Fleet Manager', xp: 17000, unlocks: ['drivers'] },
  { level: 40, name: 'Business Owner', xp: 28000, unlocks: ['garages'] },
  { level: 50, name: 'Transportation Mogul', xp: 44000, unlocks: ['corporate'] },
  { level: 75, name: 'Mobility Pioneer', xp: 72000, unlocks: ['electric', 'autonomous'] },
  { level: 100, name: 'Transportation Legend', xp: 120000, unlocks: ['premium'] },
];

export const TRANSPORT_UNLOCKS = [
  { id: 'taxi', label: 'City taxi fares', level: 1 },
  { id: 'rideshare', label: 'TGG RIDE driver mode', level: 5 },
  { id: 'airport', label: 'Airport pickups', level: 5 },
  { id: 'city-rush', label: 'TGG CITY RUSH challenges', level: 10 },
  { id: 'luxury', label: 'Luxury and executive cars', level: 15 },
  { id: 'vip', label: 'VIP and entertainment contracts', level: 20 },
  { id: 'drivers', label: 'Recruit AI drivers', level: 30 },
  { id: 'garages', label: 'Dispatch offices and garages', level: 40 },
  { id: 'corporate', label: 'Corporate transportation contracts', level: 50 },
  { id: 'electric', label: 'Electric taxis', level: 75 },
  { id: 'autonomous', label: 'Autonomous AutoCabs', level: 75 },
  { id: 'premium', label: 'Premium contracts and rewards', level: 100 },
];

/** Demand multiplier by hour. Late night and the rush hours pay best. */
export const HOURLY_DEMAND = [
  1.35, 1.5, 1.55, 1.45, 1.15, 0.85, 0.7, 0.8, 1.0, 1.05, 0.95, 0.9,
  0.95, 1.0, 1.05, 1.15, 1.3, 1.55, 1.7, 1.65, 1.5, 1.55, 1.7, 1.5,
];

/** Per-stop demand shape, keyed by stop kind. */
export const KIND_DEMAND = {
  nightlife: 1.25,
  festival: 1.3,
  venue: 1.2,
  business: 1.1,
  executive: 1.15,
  studio: 1.05,
  media: 1.0,
  hospitality: 1.0,
  waterfront: 0.95,
  station: 1.15,
  civic: 0.85,
  street: 1.0,
  industrial: 0.9,
  city: 1.0,
};

/**
 * Original passengers. `line` is what they say when they get in, `story` is the
 * entertainment-industry thread they are carrying — Dept 8 reads the same rows,
 * so a passenger who mentions the Vault is a person the story can follow up on.
 */
export const PASSENGER_ARCHETYPES = [
  {
    id: 'night-shift',
    label: 'Night-shift nurse',
    line: 'Whatever the meter says. I have been awake since six.',
    tips: 0.18,
    patience: 1.25,
    prefers: 'taxi',
    story: null,
  },
  {
    id: 'session-player',
    label: 'Session player',
    line: 'Careful with the back seat, that case is older than both of us.',
    tips: 0.15,
    patience: 1.1,
    prefers: 'taxi',
    story: 'studio-808',
  },
  {
    id: 'label-exec',
    label: 'Label executive',
    line: 'The Crown, back entrance. Do not stop for anybody.',
    tips: 0.2,
    patience: 0.8,
    prefers: 'executive',
    story: 'the-crown',
  },
  {
    id: 'tour-manager',
    label: 'Tour manager',
    line: 'Nine of us, eleven cases, one gate. Make it work.',
    tips: 0.17,
    patience: 0.9,
    prefers: 'van',
    story: 'meridian-festival',
  },
  {
    id: 'arrival-artist',
    label: 'Arriving artist',
    line: 'Is the hotel far? I have not slept since the last city.',
    tips: 0.22,
    patience: 1.0,
    prefers: 'executive',
    story: 'harborline',
  },
  {
    id: 'student-dj',
    label: 'Student DJ',
    line: 'I have got a set at midnight and a laptop that skips.',
    tips: 0.1,
    patience: 1.15,
    prefers: 'taxi',
    story: 'neon-room',
  },
  {
    id: 'vault-member',
    label: 'Vault member',
    line: 'Do not ask what is in the bag. Just take the long way.',
    tips: 0.25,
    patience: 0.85,
    prefers: 'luxury',
    story: 'the-vault',
  },
  {
    id: 'festival-promoter',
    label: 'Festival promoter',
    line: 'I have got four artists on four corners. Start with the loud one.',
    tips: 0.2,
    patience: 0.75,
    prefers: 'vip',
    story: 'meridian-festival',
  },
];

export function passengerById(id) {
  return PASSENGER_ARCHETYPES.find((entry) => entry.id === id) || PASSENGER_ARCHETYPES[0];
}

/** The three rival companies. They are simulated locally, never on a network. */
export const RIVALS = [
  { id: 'metro-cars', name: 'Meridian Metro Cars', blurb: 'Radio dispatch, forty cars, no app.', rating: 4.4 },
  { id: 'crown-chauffeur', name: 'Crown Chauffeur Group', blurb: 'The label account, the hotel lobby, the black SUV.', rating: 4.8 },
  { id: 'northside-rides', name: 'Northside Rides', blurb: 'Cheap, cheerful, and always twelve minutes away.', rating: 4.1 },
];

export function rivalById(id) {
  return RIVALS.find((entry) => entry.id === id) || RIVALS[0];
}

/** Corporate and entertainment contracts. `requiresClass` gates the payout. */
export const TRANSPORT_CONTRACTS = [
  {
    id: 'vault-account',
    title: 'The Vault · member transfers',
    client: 'The Vault',
    pay: 2400,
    vehicles: 2,
    minReputation: 0,
    requiresClass: 'executive',
    blurb: 'Two cars on call, members only, no names on the log.',
  },
  {
    id: 'studio-run',
    title: 'Studio 808 · session transfers',
    client: 'Studio 808',
    pay: 1800,
    vehicles: 1,
    minReputation: 5,
    requiresClass: 'taxi',
    blurb: 'Get the players to the room before the hour is billed.',
  },
  {
    id: 'crown-night',
    title: 'THE CROWN · show nights',
    client: 'THE CROWN',
    pay: 4200,
    vehicles: 3,
    minReputation: 18,
    requiresClass: 'vip',
    blurb: 'Three cars, one door, two hundred guests who cannot queue.',
  },
  {
    id: 'festival-weekend',
    title: 'Meridian Festival · site transport',
    client: 'Meridian Festival',
    pay: 7600,
    vehicles: 4,
    minReputation: 30,
    requiresClass: 'van',
    blurb: 'Crew shuttles from the gate to the stage for three days.',
  },
  {
    id: 'tour-season',
    title: 'Tour season · artist transport',
    client: 'Touring artist',
    pay: 12500,
    vehicles: 3,
    minReputation: 48,
    requiresClass: 'luxury',
    blurb: 'A whole tour of transfers, one invoice, no missed call times.',
  },
];

export function contractById(id) {
  return TRANSPORT_CONTRACTS.find((entry) => entry.id === id) || null;
}
