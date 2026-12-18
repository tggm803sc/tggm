/**
 * The World Atlas.
 *
 * Every US state, Washington DC, the five inhabited territories and a set of
 * international destinations, drawn schematically on a normalised map. Two
 * places are playable in this build — the Chester, SC family home and the
 * Charlotte, NC apartment — and every other row says `planned` in the UI. The
 * atlas never pretends a state is built because it has a pin.
 */
import { readSlice, writeSlice } from './life-save.js';
import { readEntry } from '../entry.js';

const state = (name, abbr, region, x, y, capital) => ({ id: abbr, name, abbr, region, x, y, capital, kind: 'state', status: 'planned' });

export const STATES = Object.freeze([
  state('Washington', 'WA', 'West', 1.0, 6.6, 'Olympia'),
  state('Oregon', 'OR', 'West', 0.8, 5.6, 'Salem'),
  state('California', 'CA', 'West', 0.7, 3.4, 'Sacramento'),
  state('Nevada', 'NV', 'West', 1.5, 4.8, 'Carson City'),
  state('Idaho', 'ID', 'West', 1.8, 6.0, 'Boise'),
  state('Utah', 'UT', 'West', 2.0, 4.9, 'Salt Lake City'),
  state('Arizona', 'AZ', 'West', 2.2, 3.2, 'Phoenix'),
  state('Montana', 'MT', 'West', 2.6, 6.5, 'Helena'),
  state('Wyoming', 'WY', 'West', 2.7, 5.5, 'Cheyenne'),
  state('Colorado', 'CO', 'West', 3.0, 4.6, 'Denver'),
  state('New Mexico', 'NM', 'West', 3.0, 3.4, 'Santa Fe'),
  state('North Dakota', 'ND', 'Midwest', 3.3, 6.5, 'Bismarck'),
  state('South Dakota', 'SD', 'Midwest', 3.4, 5.8, 'Pierre'),
  state('Nebraska', 'NE', 'Midwest', 3.6, 5.1, 'Lincoln'),
  state('Kansas', 'KS', 'Midwest', 3.8, 4.5, 'Topeka'),
  state('Oklahoma', 'OK', 'South', 3.8, 3.8, 'Oklahoma City'),
  state('Texas', 'TX', 'South', 3.7, 2.4, 'Austin'),
  state('Minnesota', 'MN', 'Midwest', 4.3, 6.2, 'Saint Paul'),
  state('Iowa', 'IA', 'Midwest', 4.3, 5.2, 'Des Moines'),
  state('Missouri', 'MO', 'Midwest', 4.5, 4.5, 'Jefferson City'),
  state('Arkansas', 'AR', 'South', 4.6, 3.6, 'Little Rock'),
  state('Louisiana', 'LA', 'South', 4.8, 2.5, 'Baton Rouge'),
  state('Wisconsin', 'WI', 'Midwest', 4.8, 6.0, 'Madison'),
  state('Illinois', 'IL', 'Midwest', 5.0, 5.2, 'Springfield'),
  state('Mississippi', 'MS', 'South', 5.3, 2.9, 'Jackson'),
  state('Alabama', 'AL', 'South', 5.6, 2.9, 'Montgomery'),
  state('Michigan', 'MI', 'Midwest', 5.5, 6.1, 'Lansing'),
  state('Indiana', 'IN', 'Midwest', 5.3, 5.2, 'Indianapolis'),
  state('Ohio', 'OH', 'Midwest', 5.8, 5.4, 'Columbus'),
  state('Kentucky', 'KY', 'South', 5.8, 4.4, 'Frankfort'),
  state('Tennessee', 'TN', 'South', 5.7, 3.8, 'Nashville'),
  state('Georgia', 'GA', 'South', 6.2, 2.6, 'Atlanta'),
  state('Florida', 'FL', 'South', 6.6, 1.0, 'Tallahassee'),
  state('South Carolina', 'SC', 'South', 6.3, 3.4, 'Columbia'),
  state('North Carolina', 'NC', 'South', 6.5, 4.2, 'Raleigh'),
  state('Virginia', 'VA', 'South', 6.4, 4.9, 'Richmond'),
  state('West Virginia', 'WV', 'South', 6.0, 4.9, 'Charleston'),
  state('Maryland', 'MD', 'Northeast', 6.6, 5.1, 'Annapolis'),
  state('Delaware', 'DE', 'Northeast', 6.9, 5.2, 'Dover'),
  state('Pennsylvania', 'PA', 'Northeast', 6.4, 5.6, 'Harrisburg'),
  state('New Jersey', 'NJ', 'Northeast', 6.9, 5.6, 'Trenton'),
  state('New York', 'NY', 'Northeast', 6.6, 6.3, 'Albany'),
  state('Connecticut', 'CT', 'Northeast', 7.1, 6.0, 'Hartford'),
  state('Rhode Island', 'RI', 'Northeast', 7.3, 6.0, 'Providence'),
  state('Massachusetts', 'MA', 'Northeast', 7.1, 6.3, 'Boston'),
  state('Vermont', 'VT', 'Northeast', 6.8, 6.7, 'Montpelier'),
  state('New Hampshire', 'NH', 'Northeast', 7.0, 6.7, 'Concord'),
  state('Maine', 'ME', 'Northeast', 7.3, 7.0, 'Augusta'),
  state('Alaska', 'AK', 'West', 0.2, 7.0, 'Juneau'),
  state('Hawaii', 'HI', 'West', 1.2, 1.2, 'Honolulu'),
]);

export const DISTRICT = Object.freeze({
  id: 'DC',
  name: 'Washington, District of Columbia',
  abbr: 'DC',
  region: 'Northeast',
  x: 6.72,
  y: 4.86,
  capital: 'Washington',
  kind: 'district',
  status: 'planned',
});

export const TERRITORIES = Object.freeze([
  { id: 'PR', name: 'Puerto Rico', abbr: 'PR', region: 'Territory', x: 8.2, y: 2.2, capital: 'San Juan', kind: 'territory', status: 'planned' },
  { id: 'VI', name: 'U.S. Virgin Islands', abbr: 'VI', region: 'Territory', x: 8.5, y: 2.0, capital: 'Charlotte Amalie', kind: 'territory', status: 'planned' },
  { id: 'GU', name: 'Guam', abbr: 'GU', region: 'Territory', x: 9.4, y: 2.6, capital: 'Hagåtña', kind: 'territory', status: 'planned' },
  { id: 'AS', name: 'American Samoa', abbr: 'AS', region: 'Territory', x: 0.4, y: 1.4, capital: 'Pago Pago', kind: 'territory', status: 'planned' },
  { id: 'MP', name: 'Northern Mariana Islands', abbr: 'MP', region: 'Territory', x: 9.6, y: 2.9, capital: 'Saipan', kind: 'territory', status: 'planned' },
]);

/**
 * Expandable international destinations. `corridorFrom` names the airport the
 * route leaves from once air travel is built; nothing here is playable today.
 */
export const INTERNATIONAL = Object.freeze([
  { id: 'london', name: 'London', country: 'United Kingdom', region: 'Europe', x: 8.6, y: 8.2, corridorFrom: 'CLT', status: 'planned' },
  { id: 'paris', name: 'Paris', country: 'France', region: 'Europe', x: 8.8, y: 7.9, corridorFrom: 'CLT', status: 'planned' },
  { id: 'berlin', name: 'Berlin', country: 'Germany', region: 'Europe', x: 9.1, y: 8.3, corridorFrom: 'CLT', status: 'planned' },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', region: 'Africa', x: 8.5, y: 5.4, corridorFrom: 'CLT', status: 'planned' },
  { id: 'accra', name: 'Accra', country: 'Ghana', region: 'Africa', x: 8.2, y: 5.4, corridorFrom: 'CLT', status: 'planned' },
  { id: 'nairobi', name: 'Nairobi', country: 'Kenya', region: 'Africa', x: 9.4, y: 4.9, corridorFrom: 'CLT', status: 'planned' },
  { id: 'sao-paulo', name: 'São Paulo', country: 'Brazil', region: 'South America', x: 7.6, y: 2.4, corridorFrom: 'CLT', status: 'planned' },
  { id: 'kingston', name: 'Kingston', country: 'Jamaica', region: 'Caribbean', x: 7.7, y: 3.6, corridorFrom: 'CLT', status: 'planned' },
  { id: 'mexico-city', name: 'Mexico City', country: 'Mexico', region: 'North America', x: 3.9, y: 3.2, corridorFrom: 'CLT', status: 'planned' },
  { id: 'toronto', name: 'Toronto', country: 'Canada', region: 'North America', x: 6.4, y: 6.6, corridorFrom: 'CLT', status: 'planned' },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', region: 'Asia', x: 10.6, y: 6.2, corridorFrom: 'CLT', status: 'planned' },
  { id: 'seoul', name: 'Seoul', country: 'South Korea', region: 'Asia', x: 10.2, y: 6.3, corridorFrom: 'CLT', status: 'planned' },
  { id: 'sydney', name: 'Sydney', country: 'Australia', region: 'Oceania', x: 11.2, y: 1.6, corridorFrom: 'CLT', status: 'planned' },
]);

/** The two places this build actually has geometry for. */
export const PLAYABLE = Object.freeze([
  {
    id: 'chester',
    name: 'Chester',
    stateId: 'SC',
    region: 'South',
    kind: 'hometown',
    x: 6.3,
    y: 3.4,
    status: 'playable',
    scenes: ['scene-family-home', 'scene-neighborhood'],
    blurb: 'Family home, Moving Day, the neighbourhood, the driveway.',
  },
  {
    id: 'charlotte',
    name: 'Charlotte',
    stateId: 'NC',
    region: 'South',
    kind: 'destination',
    x: 6.5,
    y: 4.2,
    status: 'playable',
    scenes: ['scene-apartments'],
    blurb: '721 East Apartments, the leasing office, unit 2B and the studio corner.',
  },
]);

export const LOCATIONS = Object.freeze([...STATES, DISTRICT, ...TERRITORIES, ...INTERNATIONAL]);

export function locationById(id) {
  return LOCATIONS.find((row) => row.id === id) || PLAYABLE.find((row) => row.id === id) || null;
}

export function defaultAtlas() {
  return {
    hometown: 'SC',
    destination: 'NC',
    discovered: ['SC', 'NC'],
    selected: 'SC',
    visited: [],
    updatedAt: null,
  };
}

export function readAtlas(save) {
  return readSlice(save, 'atlas', defaultAtlas);
}

export function writeAtlas(save, patch, action = null) {
  return writeSlice(save, 'atlas', { ...readAtlas(save), ...patch }, action);
}

function isPlayableLocation(id) {
  if (id === 'SC' || id === 'NC') return true;
  return PLAYABLE.some((row) => row.id === id);
}

/**
 * Choose a hometown.
 *
 * Any state can be chosen — the player's origin is theirs — but the result says
 * plainly whether there is a built family home there. Choosing a planned state
 * never destroys the Chester life; it records an origin the world will build.
 */
export function setHometown(save, id, at = Date.now()) {
  const location = locationById(id);
  if (!location) return { ok: false, reason: 'That is not a place in the atlas.', save };
  const playable = isPlayableLocation(id);
  const atlas = readAtlas(save);
  const entry = readEntry(save);
  let next = writeAtlas(
    save,
    { hometown: id, selected: id, discovered: [...new Set([...atlas.discovered, id])] },
    'hometown',
    at,
  );
  next = {
    ...next,
    world: {
      ...next.world,
      entry: {
        ...entry,
        origin: {
          ...entry.origin,
          state: location.name,
          hometown: location.name.split(' ')[0],
          county: playable ? entry.origin.county : `${location.name} County`,
          neighborhood: playable ? entry.origin.neighborhood : 'Unbuilt origin',
        },
      },
    },
    modified: at,
  };
  return {
    ok: true,
    save: next,
    playable,
    location,
    line: playable
      ? `Hometown · ${location.name} · family home built`
      : `Hometown · ${location.name} · recorded, region planned (Chester remains playable)`,
  };
}

export function setDestination(save, id, at = Date.now()) {
  const location = locationById(id);
  if (!location) return { ok: false, reason: 'That is not a place in the atlas.', save };
  const playable = isPlayableLocation(id);
  const atlas = readAtlas(save);
  const entry = readEntry(save);
  let next = writeAtlas(
    save,
    { destination: id, selected: id, discovered: [...new Set([...atlas.discovered, id])] },
    'destination',
    at,
  );
  next = {
    ...next,
    world: {
      ...next.world,
      entry: {
        ...entry,
        origin: { ...entry.origin, destination: location.name.split(' ')[0], destinationState: location.name.includes('North Carolina') ? 'North Carolina' : location.region },
      },
    },
    modified: at,
  };
  return {
    ok: true,
    save: next,
    playable,
    location,
    line: playable
      ? `Destination · ${location.name} · apartment built`
      : `Destination · ${location.name} · on the atlas, travel planned`,
  };
}

export function discover(save, id, at = Date.now()) {
  const location = locationById(id);
  if (!location) return { ok: false, save, reason: 'Unknown place.' };
  const atlas = readAtlas(save);
  if (atlas.discovered.includes(id)) return { ok: true, save, already: true, location };
  return {
    ok: true,
    save: writeAtlas(save, { discovered: [...atlas.discovered, id] }, 'discover', at),
    location,
    line: `Discovered · ${location.name}`,
  };
}

/** A route label between two atlas rows. Only the corridor is walkable today. */
export function routeBetween(fromId, toId) {
  const from = locationById(fromId);
  const to = locationById(toId);
  if (!from || !to) return null;
  const corridorRoute = new Set(['SC', 'NC', 'chester', 'charlotte']);
  if (corridorRoute.has(fromId) && corridorRoute.has(toId)) {
    return {
      ok: true,
      playable: true,
      label: 'Chester → Charlotte · I-77 North',
      detail: '74 real miles, compressed to 26 corridor miles',
      modes: ['drive', 'transit', 'fast'],
    };
  }
  const miles = Math.round(Math.hypot((from.x || 0) - (to.x || 0), (from.y || 0) - (to.y || 0)) * 420);
  return {
    ok: true,
    playable: false,
    label: `${from.name} → ${to.name}`,
    detail: `About ${miles.toLocaleString('en-US')} km on the atlas · route planned`,
    modes: [],
  };
}

export function atlasSummary(save) {
  const atlas = readAtlas(save);
  return {
    ...atlas,
    states: STATES.length,
    territories: TERRITORIES.length,
    international: INTERNATIONAL.length,
    dc: 1,
    totalPlaces: LOCATIONS.length,
    playablePlaces: PLAYABLE.length,
    discoveredCount: atlas.discovered.length,
    rows: LOCATIONS.map((row) => ({
      ...row,
      status: isPlayableLocation(row.id) ? 'playable' : row.status,
      discovered: atlas.discovered.includes(row.id),
    })),
    playable: PLAYABLE.map((row) => ({ ...row })),
    hometown: locationById(atlas.hometown),
    destination: locationById(atlas.destination),
  };
}
