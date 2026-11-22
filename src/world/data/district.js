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
    storefront: false,
    landmarkId: null,
  },
  { id: 'neon-room', name: 'The Neon Room', x: 40, z: -61, w: 34, d: 46, height: 15, style: 'venue', storefront: true, landmarkId: 'neon-room' },
  { id: 'the-current', name: '91.7 The Current', x: -40, z: -61, w: 34, d: 46, height: 27, style: 'radio', storefront: true, landmarkId: 'the-current' },
  { id: 'west-depot', name: 'West Depot', x: -124, z: -61, w: 36, d: 46, height: 11, style: 'warehouse', storefront: false },
  { id: 'east-lofts', name: 'East Lofts', x: 124, z: -61, w: 36, d: 46, height: 21, style: 'brick', storefront: true },
  { id: 'the-vault', name: 'The Vault', x: -40, z: 23, w: 34, d: 46, height: 23, style: 'bank', storefront: true, landmarkId: 'the-vault' },
  { id: 'vega-casting', name: 'Vega Casting', x: 40, z: 23, w: 34, d: 46, height: 18, style: 'deco', storefront: true, landmarkId: 'vega-casting' },
  { id: 'west-shops', name: 'West End Shops', x: -124, z: 23, w: 36, d: 46, height: 16, style: 'brick', storefront: true },
  { id: 'east-tower', name: 'East End Tower', x: 124, z: 23, w: 36, d: 46, height: 31, style: 'glass', storefront: true },
  { id: 'crown-heights', name: 'Crown Heights', x: -40, z: 105, w: 34, d: 46, height: 44, style: 'glass', storefront: true },
  { id: 'harborline', name: 'Harborline', x: 40, z: 105, w: 34, d: 46, height: 29, style: 'glass', storefront: true },
  { id: 'west-annex', name: 'West Annex', x: -124, z: 105, w: 36, d: 46, height: 14, style: 'warehouse', storefront: false },
  { id: 'north-lofts', name: 'North Lofts', x: 124, z: 105, w: 36, d: 46, height: 35, style: 'deco', storefront: true },
  { id: 'south-lot', name: 'Park & Ride', x: 40, z: -132, w: 34, d: 20, height: 0, style: 'lot', storefront: false },
];

/**
 * Discoverable places. Each one is a real entrance in the geometry and a
 * candidate for a future mission or business.
 */
export const DISTRICT_LANDMARKS = [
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
    points: [{ x: 18, z: -86 }, { x: 18, z: -34 }, { x: 63, z: -34 }, { x: 63, z: -86 }],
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
    points: [{ x: -63, z: -86 }, { x: -63, z: -34 }, { x: -18, z: -34 }, { x: -18, z: -86 }],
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
    points: [{ x: 14.5, z: 2 }, { x: 14.5, z: 56 }, { x: 19, z: 56 }, { x: 19, z: 2 }],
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
    points: [{ x: -63, z: -6 }, { x: -63, z: 50 }, { x: -18, z: 50 }, { x: -18, z: -6 }],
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
    place: { x: -4, z: -86 },
    schedule: [
      { from: 7, to: 20, state: 'walk', label: 'Load-in runs on Studio Row' },
      { from: 20, to: 3, state: 'work', label: 'Working load-in at The Neon Room', at: { x: -4, z: -86 } },
      { from: 3, to: 7, state: 'idle', label: 'Waiting for the truck', at: { x: -4, z: -86 } },
    ],
    barks: [
      'Watch the cables. That desk cost more than the building.',
      'Crate 808 came through here about an hour ago.',
      'Load-out is at two. Do not be the act that leaves early.',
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
    .map((building) => ({
      minX: building.x - building.w / 2 - 0.3,
      maxX: building.x + building.w / 2 + 0.3,
      minZ: building.z - building.d / 2 - 0.3,
      maxZ: building.z + building.d / 2 + 0.3,
      tag: building.id,
    }));
}

export function collidersFromCars(cars = PARKED_CARS) {
  return cars.map((car, index) => {
    const along = Math.abs(Math.sin(car.heading)) > 0.5;
    const w = along ? 4.4 : 2.1;
    const d = along ? 2.1 : 4.4;
    return { minX: car.x - w / 2, maxX: car.x + w / 2, minZ: car.z - d / 2, maxZ: car.z + d / 2, tag: `parked-car-${index}` };
  });
}

export function districtColliders() {
  return [
    ...collidersFromBuildings(),
    ...collidersFromCars(),
    // Low walls around the park-and-ride so the van cannot cut the corner.
    { minX: 22, maxX: 58, minZ: -143, maxZ: -141.5, tag: 'lot-wall' },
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

/** Map payload for the HUD minimap and the phone. */
export function buildDistrictMap() {
  return {
    roads: DISTRICT_ROADS.map((road) => ({ x: road.x, z: road.z, w: road.w, d: road.d, label: road.name })),
    buildings: DISTRICT_BUILDINGS.filter((b) => b.style !== 'lot').map((b) => ({
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      label: b.landmarkId ? b.name : '',
    })),
    markers: DISTRICT_LANDMARKS.map((landmark) => ({
      x: landmark.entrance.x,
      z: landmark.entrance.z,
      label: landmark.name,
      kind: landmark.kind,
      color: landmark.marker,
    })),
    zones: [
      { x: 40, z: -32, r: 6, label: 'Neon Room' },
      { x: -40, z: -32, r: 6, label: 'The Current' },
    ],
    district: DISTRICT_NAME,
  };
}

/** Spawn on the Studio 808 curb, facing the avenue. */
export const DISTRICT_SPAWN = { x: -44, z: -105, heading: Math.PI / 2 };
export const DISTRICT_VAN_SPAWN = { x: -38, z: -96.5, heading: Math.PI / 2 };

/** Objective anchor points used by mission 3. */
export const DISTRICT_TRIGGERS = {
  venue: { x: 40, z: -30, radius: 9 },
  booth: { x: 19.2, z: -52, radius: 2.6 },
  soundcheck: { x: 19.2, z: -52, radius: 3.2 },
};

export const DISTRICT_NPCS = [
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
