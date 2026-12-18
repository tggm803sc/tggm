import { EXOTIC_SHOWROOM } from '../exotic-dealership.js';
/**
 * Midtown Meridian — the first open city district.
 *
 * Pure layout data: roads, blocks, landmarks, traffic loops and pedestrian
 * routes. The Three.js layer reads this description; the navigation, map and
 * collision tests read the same numbers, so geometry and gameplay cannot drift
 * apart.
 *
 * Axes: +z is south. The airport and Studio Row sit at the south edge; the
 * avenue runs north into Crown Heights.
 */

import { UPTOWN_VENUES, uptownDoor } from '../uptown-club-catalog.js';

export const DISTRICT_ID = 'midtown';
export const DISTRICT_NAME = 'Midtown Meridian';
export const DISTRICT_BOUNDS = { minX: -150, maxX: 150, minZ: -152, maxZ: 206 };

/** Road carriageways. Intersections are simply overlapping rectangles. */
export const DISTRICT_ROADS = [
  { id: 'meridian-ave', name: 'Meridian Ave', x: 0, z: 27, w: 24, d: 358, axis: 'z' },
  { id: 'studio-row', name: 'Studio Row', x: 0, z: -96, w: 280, d: 16, axis: 'x' },
  { id: '8th-st', name: '8th Street', x: 0, z: -18, w: 280, d: 16, axis: 'x' },
  { id: '9th-st', name: '9th Street', x: 0, z: 64, w: 280, d: 16, axis: 'x' },
  { id: '10th-st', name: '10th Street', x: 0, z: 146, w: 280, d: 16, axis: 'x' },
  { id: 'west-end', name: 'West End', x: -92, z: 27, w: 16, d: 358, axis: 'z' },
  { id: 'east-end', name: 'East End', x: 92, z: 27, w: 16, d: 358, axis: 'z' },
];

export const SIDEWALK_WIDTH = 4.5;

/**
 * How far a pavement line runs from the kerb, in metres. A venue's own frontage
 * line sits the same distance from its facade, so one number keeps the kerbside
 * pavement and the frontages from drifting apart.
 */
export const FRONTAGE_LANE = 2.2;

/**
 * Kerbside pavement for every road: both sides, `FRONTAGE_LANE` out from the
 * carriageway, running the road's full length as open lines.
 *
 * The authored beat loops cover shop frontages, not the network, so without these
 * an avenue beat and a cross-street beat are separate islands that happen to be
 * 20 m apart. They cross each other at every junction, which is what joins them.
 */
export const PAVEMENT_LINKS = DISTRICT_ROADS.flatMap((road) => {
  const lane = FRONTAGE_LANE;
  if (road.axis === 'z') {
    const offset = road.w / 2 + lane;
    const reach = road.d / 2;
    const west = road.x - offset;
    const east = road.x + offset;
    return [
      { id: `${road.id}:west-pavement`, closed: false, points: [{ x: west, z: road.z - reach }, { x: west, z: road.z + reach }] },
      { id: `${road.id}:east-pavement`, closed: false, points: [{ x: east, z: road.z + reach }, { x: east, z: road.z - reach }] },
    ];
  }
  const offset = road.d / 2 + lane;
  const reach = road.w / 2;
  const north = road.z - offset;
  const south = road.z + offset;
  return [
    { id: `${road.id}:north-pavement`, closed: false, points: [{ x: road.x - reach, z: north }, { x: road.x + reach, z: north }] },
    { id: `${road.id}:south-pavement`, closed: false, points: [{ x: road.x - reach, z: south }, { x: road.x + reach, z: south }] },
  ];
});

/**
 * Building footprints. `style` selects the silhouette and material treatment in
 * the mesh layer; `storefront` adds an illuminated retail band at street level.
 */
export const DISTRICT_BUILDINGS = [
  {
    id: 'studio-808',
    name: 'Studio 808',
    x: -124,
    z: -132,
    w: 34,
    d: 24,
    height: 13,
    style: 'brick',
    storefront: true,
    landmarkId: 'studio-808',
  },
  { id: 'neon-room', name: 'The Neon Room', x: 40, z: -61, w: 34, d: 46, height: 15, style: 'venue', storefront: true, landmarkId: 'neon-room' },
  { id: 'the-current', name: '91.7 The Current', x: -40, z: -61, w: 34, d: 46, height: 27, style: 'radio', storefront: true, landmarkId: 'the-current' },
  { id: 'west-depot', name: 'West Depot', x: -124, z: -61, w: 36, d: 46, height: 11, style: 'warehouse', storefront: true, landmarkId: 'west-depot' },
  { id: 'east-lofts', name: 'East Lofts', x: 124, z: -61, w: 36, d: 46, height: 21, style: 'brick', storefront: true, landmarkId: 'east-lofts', sceneId: 'scene-east-lofts' },
  { id: 'the-vault', name: 'The Vault', x: -40, z: 23, w: 34, d: 46, height: 23, style: 'bank', storefront: true, landmarkId: 'the-vault' },
  { id: 'vega-casting', name: 'Vega Casting', x: 40, z: 23, w: 34, d: 46, height: 18, style: 'deco', storefront: true, landmarkId: 'vega-casting' },
  { id: 'west-shops', name: 'West End Shops', x: -124, z: 23, w: 36, d: 46, height: 16, style: 'brick', storefront: true, landmarkId: 'meridian-diner' },
  { id:EXOTIC_SHOWROOM.id, name:EXOTIC_SHOWROOM.name, x:70, z:7, w:18, d:14, height:9,
    style:'glass', storefront:true, landmarkId:EXOTIC_SHOWROOM.id, districtId:'midtown' },
  { id: 'east-tower', name: 'East End Tower', x: 124, z: 23, w: 36, d: 46, height: 31, style: 'glass', storefront: true, landmarkId: 'east-tower', sceneId: 'scene-east-tower' },
  { id: 'crown-heights', name: 'Crown Heights', x: -40, z: 105, w: 34, d: 46, height: 44, style: 'glass', storefront: true, landmarkId: 'voss-office' },
  { id: 'harborline', name: 'Harborline', x: 40, z: 105, w: 34, d: 46, height: 29, style: 'glass', storefront: true, landmarkId: 'harborline', sceneId: 'scene-harborline' },
  { id: 'nadine-salon', name: 'Nadine’s Salon', x: -72, z: 105, w: 24, d: 46, height: 12, style: 'brick', storefront: true, landmarkId: 'nadine-salon' },
  { id: 'west-annex', name: 'West Annex', x: -124, z: 105, w: 36, d: 46, height: 14, style: 'warehouse', storefront: true, landmarkId: 'west-annex', sceneId: 'scene-west-annex' },
  { id: 'north-lofts', name: 'North Lofts', x: 124, z: 105, w: 36, d: 46, height: 35, style: 'deco', storefront: true, landmarkId: 'crown-records' },
  { id: 'meridian-festival', name: 'Meridian Festival', x: -48, z: 180, w: 60, d: 36, height: 11, style: 'venue', storefront: true, landmarkId: 'meridian-festival' },
  { id: 'south-lot', name: 'Park & Ride', x: 40, z: -132, w: 34, d: 20, height: 0, style: 'lot', storefront: false },
  { id: 'meridian-hall', name: 'Meridian Community Hall', x: -96, z: 105, w: 20, d: 46, height: 10, style: 'brick', storefront: true, landmarkId: 'meridian-hall' },
  { id: 'meridian-block', name: 'The Block', x: -112, z: 180, w: 40, d: 36, height: 9, style: 'brick', storefront: true, landmarkId: 'meridian-block' },
  { id: 'salt-flats', name: 'Route 9 Gate', x: -80, z: -134, w: 40, d: 24, height: 7, style: 'warehouse', storefront: true, landmarkId: 'salt-flats' },
  { id: 'pier-12', name: 'Pier 12', x: 88, z: 180, w: 40, d: 24, height: 6, style: 'warehouse', storefront: true, landmarkId: 'pier-12' },
  {
    id: 'the-crown',
    name: 'THE CROWN',
    x: 46,
    z: 180,
    w: 44,
    d: 40,
    height: 68,
    style: 'venue',
    storefront: true,
    landmarkId: 'the-crown',
    custom: 'crown',
  },
  ...UPTOWN_VENUES.map(({id,name,x,z,w,d,height})=>({id,name,x,z,w,d,height,
    style:'venue',storefront:true,landmarkId:id,roofPlant:false})),
];

/**
 * Independent businesses trading from the ground floors. This is the street's
 * identity: each storefront gets its own fascia, awning colour and blade sign
 * instead of one anonymous lit band. Pure data so missions and the map can use
 * the same names later.
 */
/**
 * Forecourt paths for venues that stand back from the kerb.
 *
 * Studio 808's frontage is 11.6 m behind the Studio Row pavement — past the 6 m
 * reach of a door connector — so its door needs a path down the forecourt rather
 * than a wider snap radius that would claim pavements it cannot reach.
 */
export const FORECOURT_LINKS = ['studio-808',...UPTOWN_VENUES.map(club=>club.id)].map((id) => {
  const building = DISTRICT_BUILDINGS.find((entry) => entry.id === id);
  const road = DISTRICT_ROADS.find((entry) => entry.id === 'studio-row');
  // The kerb on the building's side of the road, not simply the far one: Studio
  // 808 is south of Studio Row, and a link to the north kerb would cross both
  // carriageways at grade instead of running down the forecourt.
  const side = building.z < road.z ? -1 : 1;
  const kerb = road.z + side * (road.d / 2 + FRONTAGE_LANE);
  const frontage = building.z + building.d / 2 + FRONTAGE_LANE;
  return {
    id: `${id}:forecourt`,
    closed: false,
    points: [{ x: building.x, z: kerb }, { x: building.x, z: frontage }],
  };
});

export const RETAIL_UNITS = {
  'neon-room': [
    { name: 'NIGHT OWL NOODLES', tagline: 'OPEN TILL 4 · COUNTER', color: '#f0c94a', awning: '#4a2a20' },
    { name: 'NEON ROOM TICKETS', tagline: 'DOORS AT TEN', color: '#ff8fb4', awning: '#2a1520' },
  ],
  'the-current': [
    { name: 'CURRENT COFFEE', tagline: 'ROASTED ON 8TH', color: '#7cf6c9', awning: '#163a36' },
    { name: '91.7 RECORDS', tagline: 'LATE ROTATION', color: '#9fe8d8', awning: '#1c2c34' },
  ],
  'west-depot': [
    { name: 'DEPOT HARDWARE', tagline: 'LOAD-IN · CABLE · TAPE', color: '#8fb6c9', awning: '#26323a' },
    { name: 'ROOM ONE REHEARSAL', tagline: 'HOURLY · BACK LINE', color: '#c9a24a', awning: '#3a2a1c' },
  ],
  'east-lofts': [
    { name: 'EAST END LIQUOR', tagline: 'COLD BEER · ICE', color: '#f0a35e', awning: '#3a2418' },
    { name: 'LOFTS LAUNDRY', tagline: 'WASH · FOLD · 24H', color: '#8fb6ff', awning: '#222c3a' },
  ],
  'the-vault': [
    { name: 'THE VAULT', tagline: 'MEMBERS · AFTER HOURS', color: '#c9a2ff', awning: '#241a30' },
    { name: 'ROME’S DOOR', tagline: 'LIST AT THE KERB', color: '#d9b8ff', awning: '#1c1626' },
  ],
  'vega-casting': [
    { name: 'VEGA CASTING', tagline: 'OPEN CALL · 9AM', color: '#f0a35e', awning: '#33241a' },
    { name: 'MERIDIAN PRINT', tagline: 'HEADSHOTS · POSTERS', color: '#f6e0c2', awning: '#2e2a22' },
  ],
  'west-shops': [
    { name: 'MERIDIAN DINER', tagline: 'COUNTER · PIE · ALL NIGHT', color: '#f0c94a', awning: '#3a2818' },
    { name: 'CASS’S TO-GO', tagline: 'COFFEE AT THE PASS', color: '#b8563f', awning: '#33201c' },
  ],
  'east-tower': [
    { name: 'EAST END BANK', tagline: 'ATM · NIGHT DEPOSIT', color: '#8fb6ff', awning: '#202a38' },
    { name: 'TOWER FLORIST', tagline: 'LATE BLOOMS', color: '#f0a35e', awning: '#2c2418' },
  ],
  'west-annex': [
    { name: 'ANNEX LOADING', tagline: 'PALLETS · DOCK · GEAR', color: '#3a3f44', awning: '#1e2228' },
    { name: 'MEZZANINE OFFICE', tagline: 'WORKBENCH · BLUEPRINTS', color: '#8fb6ff', awning: '#222c3a' },
  ],
  'crown-heights': [
    { name: 'CROWN HEIGHTS', tagline: 'OFFICES · ELEVENTH FLOOR', color: '#8fb6ff', awning: '#1e2836' },
    { name: 'VOSS & CO.', tagline: 'BY APPOINTMENT', color: '#d9c9a8', awning: '#2c2820' },
  ],
  harborline: [
    { name: 'HARBORLINE', tagline: 'PIER ROOMS · VENUE GROUP', color: '#d9a24a', awning: '#332818' },
    { name: 'PIER 12 COFFEE', tagline: 'WATER SIDE', color: '#8fb6c9', awning: '#22303a' },
  ],
  'nadine-salon': [
    { name: 'NADINE’S SALON', tagline: 'ONE CHAIR · WALK IN', color: '#e8c76a', awning: '#332a1a' },
  ],
  'north-lofts': [
    { name: 'CROWN RECORDS', tagline: 'LISTENING ROOM', color: '#9fe8d8', awning: '#1c3330' },
    { name: 'CRATE DIGGERS', tagline: 'BUY · SELL · TRADE', color: '#c9a24a', awning: '#2e2618' },
  ],
  'meridian-festival': [
    { name: 'MERIDIAN FESTIVAL', tagline: 'GATES AT NINE', color: '#ff8f5e', awning: '#3a2418' },
    { name: 'YARD BAR', tagline: 'TWO STAGES · ONE LINE', color: '#f0c94a', awning: '#332818' },
  ],
  'meridian-hall': [
    { name: 'COMMUNITY HALL', tagline: 'HEARINGS · REZONING', color: '#e8c76a', awning: '#2e2a1e' },
  ],
  'meridian-block': [
    { name: 'THE BLOCK', tagline: 'OLD MERIDIAN', color: '#c9a2ff', awning: '#2a2230' },
  ],
  'salt-flats': [
    { name: 'ROUTE 9 GATE', tagline: 'SALT · STRAIGHT · ONE MILE', color: '#d8d3c4', awning: '#2e3034' },
  ],
  'pier-12': [
    { name: 'PIER 12', tagline: 'END OF THE PIER', color: '#8fb6ff', awning: '#222c3a' },
  ],
  'studio-808': [
    { name: 'STUDIO 808', tagline: 'CONTROL ROOM · NOT FOR SALE', color: '#f0a35e', awning: '#332416' },
    { name: '808 PRINT SHOP', tagline: 'SLEEVES · FLYERS', color: '#d8d3c4', awning: '#2a2c30' },
  ],
};

/**
 * Discoverable places. Each one is a real entrance in the geometry and a
 * candidate for a future mission or business.
 */
export const DISTRICT_LANDMARKS = [
  {id:EXOTIC_SHOWROOM.id,name:EXOTIC_SHOWROOM.name,kind:'showroom',
    opportunity:'Sonata GT · exclusive wraps, neon and camber',x:70,z:7,
    entrance:{x:EXOTIC_SHOWROOM.x,z:EXOTIC_SHOWROOM.z},marker:'#bd91ff'},
  {
    id: 'neon-room',
    name: 'The Neon Room',
    kind: 'venue',
    opportunity: 'Live venue · 400 cap · Zara Kade books the room',
    x: 40,
    z: -61,
    entrance: { x: 40, z: -32 },
    marker: '#ff5f8f',
  },
  {
    id: 'east-lofts',
    name: 'East Lofts',
    kind: 'flats',
    opportunity: 'Brick lofts · residential units · mezzanine bedrooms',
    x: 124,
    z: -61,
    entrance: { x: 124, z: -32 },
    marker: '#9a5a42',
  },
  {
    id: 'the-current',
    name: '91.7 The Current',
    kind: 'radio',
    opportunity: 'Radio station · late-night rotation · pitch slot',
    x: -40,
    z: -61,
    entrance: { x: -40, z: -32 },
    marker: '#7cf6c9',
  },
  {
    id: 'east-tower',
    name: 'East End Tower',
    kind: 'office',
    opportunity: 'Glass high-rise · bank lobby · florist · offices',
    x: 124,
    z: 23,
    entrance: { x: 102, z: 23 },
    marker: '#283440',
  },
  {
    id: 'vega-casting',
    name: 'Vega Casting',
    kind: 'casting',
    opportunity: 'Casting office · commercial and film calls',
    x: 40,
    z: 23,
    entrance: { x: 40, z: -8 },
    marker: '#f0a35e',
  },
  {
    id: 'the-vault',
    name: 'The Vault',
    kind: 'club',
    opportunity: 'Members club · Rome Castellanos holds the door',
    x: -40,
    z: 23,
    entrance: { x: -40, z: -8 },
    marker: '#c9a2ff',
  },
  {
    id: 'meridian-diner',
    name: 'Meridian Diner',
    kind: 'diner',
    opportunity: 'All-night diner · lunch rush · paid counter shifts',
    x: -124,
    z: 23,
    entrance: { x: -124, z: 52 },
    marker: '#f0c94a',
  },
  {
    id: 'harborline',
    name: 'Harborline',
    kind: 'pier',
    opportunity: 'Venue group · pier rooms · sponsorship and split sheets',
    x: 40,
    z: 105,
    entrance: { x: 40, z: 134 },
    marker: '#d9a24a',
  },
  {
    id: 'west-depot',
    name: 'West Depot',
    kind: 'warehouse',
    opportunity: 'Rehearsal rooms · gear storage · load-in crews',
    x: -124,
    z: -61,
    entrance: { x: -124, z: -30 },
    marker: '#8fb6c9',
  },
  {
    id: 'crown-records',
    name: 'Crown Records',
    kind: 'shop',
    opportunity: 'Record shop · listening room · crate diggers',
    x: 124,
    z: 105,
    entrance: { x: 124, z: 134 },
    marker: '#9fe8d8',
  },
  {
    id: 'voss-office',
    name: 'Voss’s Office',
    kind: 'office',
    opportunity: 'Crown Heights · eleventh floor · the offer',
    x: -40,
    z: 105,
    entrance: { x: -40, z: 136 },
    marker: '#8fb6ff',
  },
  {
    id: 'meridian-festival',
    name: 'Meridian Festival',
    kind: 'venue',
    opportunity: 'Old Meridian yard · two stages · gates at nine',
    x: -48,
    z: 180,
    entrance: { x: -48, z: 158 },
    marker: '#ff8f5e',
  },
  {
    id: 'nadine-salon',
    name: 'Nadine’s Salon',
    kind: 'shop',
    opportunity: 'Old Meridian · one chair down · the letter',
    x: -72,
    z: 105,
    entrance: { x: -72, z: 136 },
    marker: '#e8c76a',
  },
  {
    id: 'west-annex',
    name: 'West Annex',
    kind: 'warehouse',
    opportunity: 'Industrial warehouse · loading docks · mezzanine office',
    x: -124,
    z: 105,
    entrance: { x: -124, z: 78 },
    marker: '#3a3f44',
  },
  {
    id: 'studio-808',
    name: 'Studio 808',
    kind: 'venue',
    opportunity: 'Studio Row · control room · the room is not for sale',
    x: -124,
    z: -132,
    entrance: { x: -124, z: -115 },
    marker: '#f0a35e',
  },
  {
    id: 'meridian-hall',
    name: 'Meridian Community Hall',
    kind: 'venue',
    opportunity: 'Old Meridian · rezoning hearing · three minutes at the mic',
    x: -96,
    z: 105,
    entrance: { x: -96, z: 133 },
    marker: '#e8c76a',
  },
  {
    id: 'meridian-block',
    name: 'The Block',
    kind: 'venue',
    opportunity: 'Old Meridian · hoarding, kerb and the poster from Act 1',
    x: -112,
    z: 180,
    entrance: { x: -112, z: 158 },
    marker: '#c9a2ff',
  },
  {
    id: 'salt-flats',
    name: 'The Salt Flats',
    kind: 'venue',
    opportunity: 'Route 9 · the pit and the straight · one mile of salt',
    x: -80,
    z: -134,
    entrance: { x: -80, z: -116 },
    marker: '#d8d3c4',
  },
  {
    id: 'pier-12',
    name: 'Pier 12',
    kind: 'venue',
    opportunity: 'Harborline · the end of the pier · seven o’clock and one lamp',
    x: 88,
    z: 180,
    entrance: { x: 88, z: 164 },
    marker: '#8fb6ff',
  },
  {
    id: 'the-crown',
    name: 'THE CROWN',
    kind: 'venue',
    opportunity: 'Midtown · the main room · 1,800 cap · the crown of Meridian',
    x: 46,
    z: 180,
    entrance: { x: 20, z: 180 },
    marker: '#ff3f7f',
  },
  ...UPTOWN_VENUES.map(club=>({id:club.id,name:club.name,kind:'venue',
    opportunity:club.id==='uptown-arena'?'Uptown Charlotte · arena shows and Rooftop VIP Lounge':`Uptown Charlotte · late-night sets · ${club.promoter} books the room`,
    x:club.x,z:club.z,entrance:uptownDoor(club),marker:club.color})),
];

/**
 * Neon blade signs along the avenue. Pure placement data so the city layer can
 * build them and the tests can keep them inside the district and off the road.
 */
export const NEON_SIGNS = [
  { id: 'sign-studio-row', x: 56.5, z: -112, rotation: -Math.PI / 2, title: 'STUDIO ROW', subtitle: 'RECORDING · MASTERING', color: '#f0a35e', width: 6.2, height: 2.4 },
  { id: 'sign-current', x: -56.5, z: -84, rotation: Math.PI / 2, title: '91.7', subtitle: 'THE CURRENT', color: '#7cf6c9', width: 4.6, height: 2.2 },
  { id: 'sign-vault', x: -56.5, z: 2, rotation: Math.PI / 2, title: 'THE VAULT', subtitle: 'MEMBERS · AFTER HOURS', color: '#c9a2ff', width: 5.4, height: 2.2 },
  { id: 'sign-vega', x: 56.5, z: 0, rotation: -Math.PI / 2, title: 'VEGA', subtitle: 'CASTING · OPEN CALL', color: '#f6e0c2', width: 4.6, height: 2.2 },
  { id: 'sign-diner', x: -106.5, z: 48, rotation: Math.PI / 2, title: 'DINER', subtitle: 'OPEN LATE · COUNTER', color: '#f0c94a', width: 4.2, height: 1.9 },
  { id: 'sign-records', x: 106.5, z: 130, rotation: -Math.PI / 2, title: 'CROWN', subtitle: 'RECORDS · LISTENING ROOM', color: '#9fe8d8', width: 4.6, height: 2.0 },
  { id: 'sign-harborline', x: 56.5, z: 138, rotation: -Math.PI / 2, title: 'HARBORLINE', subtitle: 'PIER ROOMS · VENUE GROUP', color: '#d9a24a', width: 5.0, height: 2.1 },
  { id: 'sign-depot', x: -106.5, z: -26, rotation: Math.PI / 2, title: 'DEPOT', subtitle: 'REHEARSAL · LOAD-IN', color: '#8fb6c9', width: 4.4, height: 1.9 },
];

/** Curbside parking bays for static cars (collidable, unlike traffic). */
export const PARKED_CARS = [
  { x: 10.4, z: -74, heading: 0, color: '#2f3d4e' },
  { x: 10.4, z: -58, heading: 0, color: '#6b2f32' },
  { x: -10.4, z: -70, heading: Math.PI, color: '#3c4a3c' },
  { x: -10.4, z: -46, heading: Math.PI, color: '#4a4550' },
  { x: 10.4, z: 16, heading: 0, color: '#37424f' },
  { x: 10.4, z: 34, heading: 0, color: '#5a4a33' },
  { x: -10.4, z: 84, heading: Math.PI, color: '#2b3440' },
  { x: 24, z: -25, heading: Math.PI / 2, color: '#40323c' },
];

/**
 * Closed traffic loops. Each loop is travelled clockwise by one or more cars;
 * the final point closes back to the first.
 */
export const TRAFFIC_LANES = [
  { id: 'meridian-outer', speed: 12, cars: 3, points: [{ x: 7, z: -146 }, { x: 7, z: 200 }, { x: -7, z: 200 }, { x: -7, z: -146 }] },
  { id: 'meridian-inner', speed: 9.5, cars: 2, points: [{ x: 3.4, z: -146 }, { x: 3.4, z: 200 }, { x: -3.4, z: 200 }, { x: -3.4, z: -146 }] },
  { id: 'studio-row-loop', speed: 8.5, cars: 3, points: [{ x: -142, z: -100 }, { x: 142, z: -100 }, { x: 142, z: -92 }, { x: -142, z: -92 }] },
  { id: '8th-loop', speed: 8, cars: 2, points: [{ x: -142, z: -22 }, { x: 142, z: -22 }, { x: 142, z: -14 }, { x: -142, z: -14 }] },
  { id: '9th-loop', speed: 8, cars: 2, points: [{ x: 142, z: 68 }, { x: -142, z: 68 }, { x: -142, z: 60 }, { x: 142, z: 60 }] },
];

/**
 * Sidewalk loops walked by pedestrians. Each route carries a daily schedule
 * (which behaviour runs at which hour and where people loiter) plus barks for
 * proximity conversations, so the crowd has a reason to be where it is.
 */
export const PED_ROUTES = [
  {
    id: 'neon-walk',
    label: 'Neon Room door queue',
    count: 2,
    speed: 1.25,
    points: [{ x: 14.2, z: -86 }, { x: 14.2, z: -34 }, { x: 63, z: -34 }, { x: 63, z: -86 }],
    place: { x: 34, z: -34.5 },
    schedule: [
      { from: 8, to: 18, state: 'walk', label: 'Afternoon sidewalk loop' },
      { from: 18, to: 2, state: 'work', label: 'Working the door at The Neon Room', at: { x: 34, z: -34.5 } },
      { from: 2, to: 8, state: 'idle', label: 'Waiting on the last bus', at: { x: 26, z: -86 } },
    ],
    barks: [
      'Doors at ten. Zara already has the list out.',
      'That van has been idling on the Row all night.',
      'Heard the midnight slot is going to somebody new.',
    ],
  },
  {
    id: 'current-walk',
    label: 'Current night shift',
    count: 2,
    speed: 1.15,
    points: [{ x: -63, z: -86 }, { x: -63, z: -34 }, { x: -14.2, z: -34 }, { x: -14.2, z: -86 }],
    place: { x: -34, z: -34.5 },
    schedule: [
      { from: 9, to: 19, state: 'walk', label: 'Coffee run between shifts' },
      { from: 19, to: 4, state: 'work', label: 'Running the desk at 91.7 The Current', at: { x: -34, z: -34.5 } },
      { from: 4, to: 9, state: 'idle', label: 'Smoking outside the station', at: { x: -26, z: -86 } },
    ],
    barks: [
      'Skye is on air at two. She will play anything with a bridge.',
      'The Current pays late, but everybody hears it.',
      'You are the one with the van, right? Ask for Skye.',
    ],
  },
  {
    id: 'meridian-walk',
    label: 'Meridian sidewalk',
    count: 1,
    speed: 1.35,
    points: [{ x: 14.6, z: 2 }, { x: 14.6, z: 56 }, { x: 13.8, z: 56 }, { x: 13.8, z: 2 }],
    place: { x: 16.5, z: 28 },
    schedule: [
      { from: 7, to: 19, state: 'walk', label: 'Walking the avenue' },
      { from: 19, to: 1, state: 'work', label: 'Selling mixtapes outside Vega Casting', at: { x: 16.5, z: 28 } },
      { from: 1, to: 7, state: 'idle', label: 'Waiting for the first train', at: { x: 16.5, z: 8 } },
    ],
    barks: [
      'Vega is casting a driver for a commercial. They want a real license.',
      'Two for five. It is mostly local. It is mostly true.',
      'The Vault does not let you in unless Rome likes your shoes.',
    ],
  },
  {
    id: 'vault-walk',
    label: 'Vault doorman loop',
    count: 1,
    speed: 1.2,
    points: [{ x: -63, z: -6 }, { x: -63, z: 50 }, { x: -14.2, z: 50 }, { x: -14.2, z: -6 }],
    place: { x: -34, z: -6.5 },
    schedule: [
      { from: 6, to: 20, state: 'walk', label: 'Circling the block' },
      { from: 20, to: 4, state: 'work', label: 'Holding the door at The Vault', at: { x: -34, z: -6.5 } },
      { from: 4, to: 6, state: 'idle', label: 'Waiting for a car', at: { x: -34, z: -6.5 } },
    ],
    barks: [
      'Members only. Unless you are somebody.',
      'Rome runs the list. I just read it.',
      'Tipped better than the band, most nights.',
    ],
  },
  {
    id: 'studio-row-loadin',
    label: 'Studio Row load-in',
    count: 2,
    speed: 1.1,
    points: [{ x: -18, z: -87 }, { x: 18, z: -87 }, { x: 18, z: -85 }, { x: -18, z: -85 }],
    // On the south kerb east of the avenue: the old (-4, -86) was inside the
    // avenue's northbound lane, so the crew stood in live traffic all night and
    // the avenue queued behind them.
    place: { x: 16, z: -85.8 },
    schedule: [
      { from: 7, to: 20, state: 'walk', label: 'Load-in runs on Studio Row' },
      { from: 20, to: 3, state: 'work', label: 'Working load-in at The Neon Room', at: { x: 16, z: -85.8 } },
      { from: 3, to: 7, state: 'idle', label: 'Waiting for the truck', at: { x: 16, z: -85.8 } },
    ],
    barks: [
      'Watch the cables. That desk cost more than the building.',
      'Crate 808 came through here about an hour ago.',
      'Load-out is at two. Do not be the act that leaves early.',
    ],
  },
  {
    id: 'diner-walk',
    label: 'Meridian Diner counter queue',
    count: 1,
    speed: 1.2,
    points: [{ x: -133, z: 49 }, { x: -115, z: 49 }, { x: -115, z: 53 }, { x: -133, z: 53 }],
    place: { x: -124, z: 51 },
    schedule: [
      { from: 7, to: 14, state: 'work', label: 'Running the counter at Meridian Diner', at: { x: -124, z: 51 } },
      { from: 14, to: 19, state: 'walk', label: 'Between lunch and dinner service' },
      { from: 19, to: 23, state: 'work', label: 'Working the late counter', at: { x: -124, z: 51 } },
      { from: 23, to: 7, state: 'idle', label: 'Waiting on the first delivery', at: { x: -130, z: 55 } },
    ],
    barks: [
      'Counter is three deep. Cass is already shouting at the toast.',
      'The diner pays daily. The club pays in stories.',
      'You want the corner booth? You have to earn the corner booth.',
    ],
  },
  {
    id: 'crown-walk',
    label: 'Crown Records crate diggers',
    count: 1,
    speed: 1.15,
    points: [{ x: 115, z: 131 }, { x: 133, z: 131 }, { x: 133, z: 136 }, { x: 115, z: 136 }],
    place: { x: 124, z: 133 },
    schedule: [
      { from: 10, to: 21, state: 'work', label: 'Digging crates at Crown Records', at: { x: 124, z: 133 } },
      { from: 21, to: 2, state: 'walk', label: 'Walking off a good find' },
      { from: 2, to: 10, state: 'idle', label: 'Waiting for the shop to open', at: { x: 130, z: 137 } },
    ],
    barks: [
      'Otis keeps the good pressings behind the counter. Ask nicely.',
      'Listening room is free until somebody brings a guitar.',
      'Crown pays in cash and in records. Take the cash.',
    ],
  },
  {
    id: 'eighth-stroll',
    label: '8th Street strollers',
    count: 1,
    speed: 1.3,
    points: [{ x: 16, z: -8 }, { x: 70, z: -8 }, { x: 70, z: -6 }, { x: 16, z: -6 }],
    place: { x: 34, z: -7 },
    schedule: [
      { from: 8, to: 21, state: 'walk', label: 'Strolling 8th Street' },
      { from: 21, to: 2, state: 'idle', label: 'Waiting outside Vega Casting', at: { x: 34, z: -7 } },
      { from: 2, to: 8, state: 'idle', label: 'Sitting on the casting steps', at: { x: 34, z: -7 } },
    ],
    barks: [
      'They are casting background for a video. Background pays.',
      'Vega kept everybody waiting four hours. Standard.',
      'You look like you could carry a light stand.',
    ],
  },
  {
    id: 'depot-walk',
    label: 'Depot load-in crew',
    count: 2,
    speed: 1.1,
    points: [{ x: -62, z: -90 }, { x: -62, z: -34 }, { x: -14.2, z: -34 }, { x: -14.2, z: -90 }],
    place: { x: -62, z: -34.5 },
    schedule: [
      { from: 8, to: 20, state: 'work', label: 'Loading rehearsal gear at West Depot', at: { x: -62, z: -34.5 } },
      { from: 20, to: 2, state: 'walk', label: 'Hauling the last cases' },
      { from: 2, to: 8, state: 'idle', label: 'Waiting on the freight lift', at: { x: -62, z: -34.5 } },
    ],
    barks: [
      'Room one is a drum kit and a promise. Room two is a drum kit and a fight.',
      'The crew loads out at two. Keep the ramp clear.',
      'Dee will find you a room if you can carry a case.',
    ],
  },
  {
    id: 'harborline-walk',
    label: 'Harborline office walkers',
    count: 1,
    speed: 1.2,
    points: [{ x: 14.2, z: 132 }, { x: 14.2, z: 204 }, { x: 21, z: 204 }, { x: 21, z: 132 }],
    place: { x: 16, z: 132 },
    schedule: [
      { from: 9, to: 19, state: 'work', label: 'Working the Harborline desk', at: { x: 16, z: 132 } },
      { from: 19, to: 1, state: 'walk', label: 'Walking the pier at dusk' },
      { from: 1, to: 9, state: 'idle', label: 'Waiting on the first water taxi', at: { x: 16, z: 132 } },
    ],
    barks: [
      'Harborline owns three rooms and the water between them.',
      'Ade will read the whole contract before he signs anything. Do the same.',
      'The pier show pays in exposure and a bar tab.',
    ],
  },
];

/**
 * Kerb arcades, one per building frontage on the avenue. Keeping the runs in
 * data means the geometry and the solid posts/back wall cannot drift apart.
 */
export const ARCADE_INNER_X = 19.1;
export const ARCADE_BACK_X = 22.6;
export const ARCADE_BAY_TARGET = 3.8;
export const ARCADE_RUNS = [
  { side: -1, startZ: -84, endZ: -38, seed: 0 },
  { side: 1, startZ: -84, endZ: -38, seed: 3 },
  { side: -1, startZ: 0, endZ: 46, seed: 5 },
  { side: 1, startZ: 0, endZ: 46, seed: 2 },
  { side: -1, startZ: 82, endZ: 128, seed: 7 },
  { side: 1, startZ: 82, endZ: 128, seed: 4 },
];

/**
 * Night-market pitches and street trees along the avenue. These are what make
 * the 46 m gap between the building lines feel like a street rather than a
 * boulevard: lit counters, awnings and planting at the kerb, in the camera's
 * view from the gateway.
 */
export const SIDEWALK_STALLS = [
  { x: -18.5, z: -82, facing: Math.PI / 2, name: 'NIGHT OWL NOODLES', sub: 'OPEN TILL 4', color: '#f0c94a' },
  { x: 18.5, z: -78, facing: -Math.PI / 2, name: 'MERIDIAN DELI', sub: 'SANDWICHES · COFFEE', color: '#b8563f' },
  { x: -18.5, z: -66, facing: Math.PI / 2, name: 'VINYL & COFFEE', sub: 'CRATE DIGGERS WELCOME', color: '#7cf6c9' },
  { x: 18.5, z: -58, facing: -Math.PI / 2, name: 'HOT DOGS', sub: 'STEAMED · GRILLED', color: '#f0a35e' },
  { x: -18.5, z: -40, facing: Math.PI / 2, name: 'FLOWERS', sub: 'LATE BLOOMS', color: '#ff8fb4' },
  { x: 18.5, z: -30, facing: -Math.PI / 2, name: 'TACOS', sub: 'THREE FOR SEVEN', color: '#9fe8d8' },
  { x: -18.5, z: 6, facing: Math.PI / 2, name: 'FRESH JUICE', sub: 'PRESSED TO ORDER', color: '#8fb6ff' },
  { x: 18.5, z: 20, facing: -Math.PI / 2, name: 'PAPERS', sub: 'CITY · MUSIC · SPORT', color: '#c9a2ff' },
  { x: -18.5, z: 76, facing: Math.PI / 2, name: 'CROWN COFFEE', sub: 'ROASTED ON 8TH', color: '#d9a24a' },
  { x: 18.5, z: 74, facing: -Math.PI / 2, name: 'PIER FISH', sub: 'COUNTER · TAKEAWAY', color: '#8fb6c9' },
];

export const STREET_TREES = [
  { x: -16.4, z: -78 }, { x: 16.4, z: -78 }, { x: -16.4, z: -68 }, { x: 16.4, z: -62 },
  { x: -16.4, z: -48 }, { x: 16.4, z: -42 }, { x: -16.4, z: -30 }, { x: 16.4, z: -32 },
  { x: -16.4, z: -4 }, { x: 16.4, z: 4 }, { x: -16.4, z: 24 }, { x: 16.4, z: 32 },
  { x: -16.4, z: 48 }, { x: 16.4, z: 52 }, { x: -16.4, z: 76 }, { x: 16.4, z: 80 },
  { x: -16.4, z: 96 }, { x: 16.4, z: 104 }, { x: -16.4, z: 120 }, { x: 16.4, z: 128 },
  { x: -16.4, z: 158 }, { x: 16.4, z: 162 },
];

/** Streetlight positions, alternating sides of the avenue and cross streets. */
export const STREETLIGHTS = [
  // The first lamps sit on Studio Row so the opening frame is lit.
  { x: -110, z: -90, face: 0 },
  { x: -82, z: -90, face: 0 },
  { x: -54, z: -90, face: 0 },
  { x: -26, z: -90, face: 0 },
  { x: 2, z: -90, face: 0 },
  { x: 30, z: -90, face: 0 },
  { x: 14.5, z: -110, face: -Math.PI / 2 },
  { x: -14.5, z: -84, face: Math.PI / 2 },
  { x: 14.5, z: -58, face: -Math.PI / 2 },
  { x: -14.5, z: -32, face: Math.PI / 2 },
  { x: 14.5, z: 4, face: -Math.PI / 2 },
  { x: -14.5, z: 34, face: Math.PI / 2 },
  { x: 14.5, z: 76, face: -Math.PI / 2 },
  { x: -14.5, z: 108, face: Math.PI / 2 },
  { x: 14.5, z: 152, face: -Math.PI / 2 },
  { x: -14.5, z: 184, face: Math.PI / 2 },
  { x: -70, z: 58, face: 0 },
  { x: 70, z: 58, face: 0 },
];

/** Intersections that get signals and marked crossings. */
export const INTERSECTIONS = [
  { id: 'studio-meridian', x: 0, z: -96, name: 'Studio Row / Meridian' },
  { id: 'eighth-meridian', x: 0, z: -18, name: '8th / Meridian' },
  { id: 'ninth-meridian', x: 0, z: 64, name: '9th / Meridian' },
  { id: 'tenth-meridian', x: 0, z: 146, name: '10th / Meridian' },
  { id: 'studio-west-end', x: -92, z: -96, name: 'Studio Row / West End' },
  { id: 'eighth-east-end', x: 92, z: -18, name: '8th / East End' },
];

export function collidersFromBuildings(buildings = DISTRICT_BUILDINGS) {
  return buildings
    .filter((building) => building.style !== 'lot')
    .map((building) => {
      // Shopfront bays project 0.5 m past the facade on both long faces, so the
      // solid volume grows with them; otherwise the player and van walk through
      // the piers and glass.
      const shopfront = building.storefront ? 0.55 : 0;
      return {
        minX: building.x - building.w / 2 - 0.3,
        maxX: building.x + building.w / 2 + 0.3,
        minZ: building.z - building.d / 2 - 0.3 - shopfront,
        maxZ: building.z + building.d / 2 + 0.3 + shopfront,
        tag: building.id,
      };
    });
}

/**
 * Solid footprints for the street dressing. Posts and the back wall make the
 * arcade real to walk under; stalls and planters stop the player cutting
 * through counters and trunks. The pedestrian routes are laid out to leave a
 * clear lane on the kerb side.
 */
export function collidersFromStreetFurniture({
  arcadeRuns = ARCADE_RUNS,
  stalls = SIDEWALK_STALLS,
  trees = STREET_TREES,
  arcades = true,
} = {}) {
  const boxes = [];
  (arcades ? arcadeRuns : []).forEach((run) => {
    const length = run.endZ - run.startZ;
    const bays = Math.max(1, Math.floor(length / ARCADE_BAY_TARGET));
    const bayLength = length / bays;
    const inner = run.side * ARCADE_INNER_X;
    for (let i = 0; i <= bays; i += 1) {
      const z = run.startZ + i * bayLength;
      boxes.push({ minX: inner - 0.18, maxX: inner + 0.18, minZ: z - 0.18, maxZ: z + 0.18, top: 3.4, tag: 'arcade-post' });
    }
    const backA = run.side * ARCADE_BACK_X - 0.22;
    const backB = run.side * ARCADE_BACK_X + 0.22;
    boxes.push({
      minX: Math.min(backA, backB),
      maxX: Math.max(backA, backB),
      minZ: run.startZ,
      maxZ: run.endZ,
      top: 3.6,
      tag: 'arcade-wall',
    });
  });
  stalls.forEach((stall, index) => {
    boxes.push({ minX: stall.x - 1.0, maxX: stall.x + 1.0, minZ: stall.z - 1.75, maxZ: stall.z + 1.75, top: 2.6, tag: `stall-${index}` });
  });
  trees.forEach((tree, index) => {
    boxes.push({ minX: tree.x - 0.9, maxX: tree.x + 0.9, minZ: tree.z - 0.9, maxZ: tree.z + 0.9, top: 3.2, tag: `tree-${index}` });
  });
  return boxes;
}

export function collidersFromCars(cars = PARKED_CARS) {
  return cars.map((car, index) => {
    const along = Math.abs(Math.sin(car.heading)) > 0.5;
    const w = along ? 4.4 : 2.1;
    const d = along ? 2.1 : 4.4;
    return { minX: car.x - w / 2, maxX: car.x + w / 2, minZ: car.z - d / 2, maxZ: car.z + d / 2, top: 1.65, tag: `parked-car-${index}` };
  });
}

export function districtColliders({
  buildings = DISTRICT_BUILDINGS,
  cars = PARKED_CARS,
  arcadeRuns = ARCADE_RUNS,
  stalls = SIDEWALK_STALLS,
  trees = STREET_TREES,
  arcades = true,
  lotWall = buildings.some((building) => building.style === 'lot'),
} = {}) {
  return [
    ...collidersFromBuildings(buildings),
    ...collidersFromCars(cars),
    ...collidersFromStreetFurniture({ arcadeRuns, stalls, trees, arcades }),
    // Low walls around the park-and-ride so the van cannot cut the corner.
    ...(lotWall ? [{ minX: 22, maxX: 58, minZ: -143, maxZ: -141.5, top: 1.4, tag: 'lot-wall' }] : []),
  ];
}

export function pointInCollider(point, colliders) {
  return (colliders || []).some(
    (box) => point.x >= box.minX && point.x <= box.maxX && point.z >= box.minZ && point.z <= box.maxZ,
  );
}

export function loopLength(points) {
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

/**
 * Position and heading at a distance along a closed polyline. Used by traffic
 * and pedestrians, and by the lane regression tests.
 */
export function sampleLoop(points, distance) {
  if (!points?.length) return null;
  const total = loopLength(points);
  if (total === 0) return { x: points[0].x, z: points[0].z, heading: 0, distance: 0, length: 0 };
  let remaining = ((distance % total) + total) % total;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const segment = Math.hypot(b.x - a.x, b.z - a.z);
    if (remaining <= segment || i === points.length - 1) {
      const t = segment === 0 ? 0 : remaining / segment;
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        heading: Math.atan2(b.x - a.x, b.z - a.z),
        distance: remaining,
        length: total,
        segment: i,
      };
    }
    remaining -= segment;
  }
  return { x: points[0].x, z: points[0].z, heading: 0, distance: 0, length: total, segment: 0 };
}

export function nearestLandmark(point, landmarks = DISTRICT_LANDMARKS) {
  let best = null;
  let bestDistance = Infinity;
  landmarks.forEach((landmark) => {
    const d = Math.hypot(point.x - landmark.entrance.x, point.z - landmark.entrance.z);
    if (d < bestDistance) {
      best = landmark;
      bestDistance = d;
    }
  });
  return best ? { landmark: best, distance: bestDistance } : null;
}

/**
 * Map payload for the HUD minimap and the phone, over the buildings, landmarks
 * and name the caller actually built. The authored Midtown call is unchanged.
 */
export function buildDistrictMap({
  buildings = DISTRICT_BUILDINGS,
  landmarks = DISTRICT_LANDMARKS,
  name = DISTRICT_NAME,
  zones = null,
} = {}) {
  return {
    roads: DISTRICT_ROADS.map((road) => ({ x: road.x, z: road.z, w: road.w, d: road.d, label: road.name })),
    buildings: buildings.filter((b) => b.style !== 'lot').map((b) => ({
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      label: b.landmarkId ? b.name : '',
    })),
    markers: landmarks.map((landmark) => ({
      x: landmark.entrance.x,
      z: landmark.entrance.z,
      label: landmark.name,
      kind: landmark.kind,
      color: landmark.marker,
    })),
    // Authored zones only survive where their landmark was built; a district
    // built from another preset does not carry Midtown's shop zones.
    zones: zones || [
      { x: 40, z: -32, r: 6, label: 'Neon Room' },
      { x: -40, z: -32, r: 6, label: 'The Current' },
    ].filter((zone) => landmarks.some((landmark) => landmark.name.includes(zone.label))),
    district: name,
  };
}

/** Spawn on the Studio 808 curb, facing the avenue. Mission scenes use this. */
export const DISTRICT_SPAWN = { x: -44, z: -105, heading: Math.PI / 2 };
/** Free roam opens on the Route 9 approach, framing the gateway and the lit avenue beyond. */
export const DISTRICT_FREE_ROAM_SPAWN = { x: 0, z: -114, heading: 0 };
export const DISTRICT_VAN_SPAWN = { x: -38, z: -96.5, heading: Math.PI / 2 };

/** Objective anchor points used by mission 3. */
export const DISTRICT_TRIGGERS = {
  venue: { x: 40, z: -30, radius: 9 },
  booth: { x: 19.2, z: -52, radius: 2.6 },
  soundcheck: { x: 19.2, z: -52, radius: 3.2 },
};

export const DISTRICT_NPCS = [
  {
    id: 'ade-okonkwo',
    name: 'Ade',
    label: 'Ade Okonkwo',
    role: 'Venue group · Harborline',
    district: 'midtown',
    workplace: 'harborline',
    position: { x: 34, z: 134 },
    heading: -0.5,
    schedule: [
      { from: 9, to: 23, state: 'work', label: 'Holding the Harborline desk', at: { x: 34, z: 134 } },
      { from: 23, to: 9, state: 'idle', label: 'Off the pier', at: { x: 34, z: 134 } },
    ],
    barks: [
      'The pier is a room with a water problem and a very good address.',
      'Bring me a number I can defend upstairs.',
      'Control is worth more than points until somebody offers enough points.',
    ],
    lines: {
      idle: 'The office is closed. The water is still there.',
      near: 'Sit down. If you are pitching the pier, pitch it like you own it.',
    },
  },
  {
    id: 'dee-marchetti',
    name: 'Dee',
    label: 'Dee Marchetti',
    role: 'Rehearsal manager · West Depot',
    district: 'midtown',
    workplace: 'west-depot',
    position: { x: -118, z: -34 },
    heading: 0.4,
    schedule: [
      { from: 8, to: 22, state: 'work', label: 'Running the rehearsal rooms at West Depot', at: { x: -118, z: -34 } },
      { from: 22, to: 8, state: 'idle', label: 'Locking up the depot', at: { x: -118, z: -34 } },
    ],
    barks: [
      'Room two is booked until ten. Room one is booked until the lease ends.',
      'If it does not fit in the freight lift, it does not fit in the set.',
      'The crew loads out at two. Be on the ramp or be in the way.',
    ],
    lines: {
      idle: 'Depot is locked. The gear is not going anywhere.',
      near: 'Room one is clear for an hour. Do not waste it tuning.',
    },
  },
  {
    id: 'zara-kade',
    name: 'Zara',
    label: 'Zara Kade',
    role: 'Programme director · 91.7 The Current',
    district: 'midtown',
    workplace: 'neon-room',
    position: { x: 34, z: -30 },
    heading: -0.6,
    schedule: [
      { from: 18, to: 4, state: 'work', label: 'Holding the door at The Neon Room', at: { x: 34, z: -30 } },
      { from: 4, to: 18, state: 'idle', label: 'Off the floor', at: { x: 34, z: -30 } },
    ],
    barks: [
      'Midnight slot is the only slot worth having.',
      'Nine hundred cash. Do not make me regret it.',
      'Know the BPM before you open your mouth.',
    ],
    lines: {
      idle: 'If you are here to pitch, know the BPM before you open your mouth.',
      near: 'The Neon Room has a dead slot at midnight. Convince me it should not be you.',
    },
  },
  {
    id: 'cass-rowan',
    name: 'Cass',
    label: 'Cass Rowan',
    role: 'Line cook · Meridian Diner',
    district: 'midtown',
    workplace: 'meridian-diner',
    position: { x: -124, z: 50 },
    heading: 0.2,
    schedule: [
      { from: 6, to: 15, state: 'work', label: 'Running the lunch counter at Meridian Diner', at: { x: -124, z: 50 } },
      { from: 15, to: 23, state: 'work', label: 'Prepping the late service', at: { x: -124, z: 50 } },
      { from: 23, to: 6, state: 'idle', label: 'Off shift', at: { x: -124, z: 50 } },
    ],
    barks: [
      'Order up. Do not stand in the pass.',
      'You want a shift? Wash your hands and take the counter.',
      'Everybody eats. That is the whole business.',
    ],
    lines: {
      idle: 'If you are not eating, you are working. Pick one.',
      near: 'Lunch rush starts in ten. Grab an apron.',
    },
  },
  {
    id: 'otis-bram',
    name: 'Otis',
    label: 'Otis Bram',
    role: 'Owner · Crown Records',
    district: 'midtown',
    workplace: 'crown-records',
    position: { x: 124, z: 135 },
    heading: 2.4,
    schedule: [
      { from: 10, to: 21, state: 'work', label: 'Holding the counter at Crown Records', at: { x: 124, z: 135 } },
      { from: 21, to: 23, state: 'work', label: 'Filing the last crate', at: { x: 124, z: 135 } },
      { from: 23, to: 10, state: 'idle', label: 'Closed for the night', at: { x: 124, z: 135 } },
    ],
    barks: [
      'Listening room is open. No phones on the counter.',
      'The B-side is where the money hides.',
      'Crate digging is a job if you do it long enough.',
    ],
    lines: {
      idle: 'Records are not background. Sit down and listen.',
      near: 'Session starts when the needle drops. You running it?',
    },
  },
  {
    id: 'skye-adeyemi',
    name: 'Skye',
    label: 'Skye Adeyemi',
    role: 'A&R · The Current',
    district: 'midtown',
    workplace: 'the-current',
    position: { x: -34, z: -30 },
    heading: 0.8,
    schedule: [
      { from: 20, to: 3, state: 'work', label: 'On air at 91.7 The Current', at: { x: -34, z: -30 } },
      { from: 3, to: 20, state: 'idle', label: 'Off air', at: { x: -34, z: -30 } },
    ],
    barks: [
      'Send it to the station. I listen on the drive in.',
      'Radio is a habit. Be the habit.',
      'A chorus or a story. Ideally both.',
    ],
    lines: {
      idle: 'Radio is a habit. Be the habit.',
      near: 'Bring me something with a chorus and we will talk about money.',
    },
  },
];
