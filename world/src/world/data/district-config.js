/**
 * Reusable district configuration.
 *
 * A district is a composition, not a copied block. One builder — `planDistrict` —
 * turns a preset into the building mix, storefronts, street furniture and
 * lighting character that the Three.js layer builds. Midtown's preset reproduces
 * the authored district exactly; another district is a different preset over the
 * same authored bank.
 *
 * Pure: no Three.js and no DOM, so a second district can be planned and tested
 * in Node before any geometry exists.
 */
import {
  DISTRICT_BUILDINGS,
  DISTRICT_LANDMARKS,
  DISTRICT_NPCS,
  PARKED_CARS,
  RETAIL_UNITS,
  STREET_TREES,
  STREETLIGHTS,
  SIDEWALK_STALLS,
  buildDistrictMap,
  districtColliders,
} from './district.js';

/** Kerbside furniture sites. The plan samples these by the config's factors. */
export const BENCH_SITES = Object.freeze([
  { x: -16, z: -52, rotation: Math.PI / 2 },
  { x: 16, z: -46, rotation: -Math.PI / 2 },
  { x: -16, z: 18, rotation: Math.PI / 2 },
  { x: 16, z: 30, rotation: -Math.PI / 2 },
  { x: -16, z: 100, rotation: Math.PI / 2 },
  { x: 16, z: 118, rotation: -Math.PI / 2 },
]);

export const PLANTER_SITES = Object.freeze([
  { x: -16, z: -70 },
  { x: 16, z: -64 },
  { x: -16, z: 44 },
  { x: 16, z: 52 },
  { x: -16, z: 120 },
  { x: 16, z: 130 },
]);

export const HYDRANT_SITES = Object.freeze([
  { x: 15.5, z: -38 },
  { x: -15.5, z: 78 },
]);

export const BIN_SITES = Object.freeze([
  { x: -15.8, z: -60 },
  { x: 15.8, z: 8 },
  { x: -15.8, z: 92 },
]);

/**
 * Midtown as authored. Every factor is 1 and no mix is set, so planning it
 * returns `DISTRICT_BUILDINGS` unchanged — the preset is the proof that a
 * configurable district did not quietly become a different one.
 */
export const MIDTOWN_DISTRICT = Object.freeze({
  id: 'midtown',
  name: 'Midtown Meridian',
  /** null keeps the authored building bank; an object is style → count. */
  buildingMix: null,
  /** Share of non-landmark storefronts that stay lit (1 keeps them all). */
  storefrontDensity: 1,
  /** Landmarks always keep their street-level shop: a venue needs its door. */
  keepLandmarkStorefronts: true,
  heightScale: 1,
  /** Authored dressing that only makes sense with the Midtown footprints. */
  features: Object.freeze({ studioRow: true, streetLife: true, events: true, signage: true }),
  furniture: Object.freeze({
    stalls: 1,
    trees: 1,
    benches: 1,
    planters: 1,
    hydrants: 1,
    bins: 1,
    arcades: true,
    parklets: true,
  }),
  lighting: Object.freeze({
    character: 'warm',
    /** Practical lights the district may spend, before the profile's own cap. */
    practicals: 6,
    /** Keep one streetlight in every N. */
    streetlightEvery: 1,
    /** Festoon spans across the avenue. */
    festoons: 7,
    /** null keeps each wall style's authored pool colour. */
    poolTint: null,
  }),
});

/**
 * A second district built from the same authored bank: glass and warehousing,
 * half the storefronts lit, a sparse kerb and a cool lighting character. No
 * geometry is copied — only the preset changes.
 */
export const HARBORLINE_DISTRICT = Object.freeze({
  id: 'harborline',
  name: 'Harborline Docks',
  buildingMix: Object.freeze({ glass: 3, warehouse: 3, deco: 2, bank: 1 }),
  storefrontDensity: 0.5,
  keepLandmarkStorefronts: true,
  heightScale: 1.4,
  features: Object.freeze({ studioRow: false, streetLife: false, events: false, signage: false }),
  furniture: Object.freeze({
    stalls: 0.4,
    trees: 0.3,
    benches: 0.5,
    planters: 0.25,
    hydrants: 0,
    bins: 0.5,
    arcades: false,
    parklets: false,
  }),
  lighting: Object.freeze({
    character: 'cool',
    practicals: 3,
    streetlightEvery: 2,
    festoons: 2,
    poolTint: '#a8d8ff',
  }),
});

export const DISTRICT_PRESETS = Object.freeze({
  midtown: MIDTOWN_DISTRICT,
  harborline: HARBORLINE_DISTRICT,
});

/** Look a preset up by id, so a caller can pass a string from data or a save. */
export function districtConfig(id = 'midtown') {
  const preset = DISTRICT_PRESETS[id];
  if (!preset) throw new RangeError(`Unknown district preset "${id}".`);
  return preset;
}

const isUnit = (value) => Number.isFinite(value) && value >= 0 && value <= 1;

/**
 * Fill in the defaults and refuse values that would silently mean something
 * else (a density of 1.5, an every-zero streetlight, a height of 0).
 */
function normalizeDistrictConfig(config = {}) {
  const source = config || {};
  if (typeof source.id !== 'string' || !source.id) {
    throw new TypeError('A district config needs a string id.');
  }
  const furniture = { ...MIDTOWN_DISTRICT.furniture, ...(source.furniture || {}) };
  const lighting = { ...MIDTOWN_DISTRICT.lighting, ...(source.lighting || {}) };
  const features = { ...MIDTOWN_DISTRICT.features, ...(source.features || {}) };
  const storefrontDensity = source.storefrontDensity ?? MIDTOWN_DISTRICT.storefrontDensity;
  if (!isUnit(storefrontDensity)) {
    throw new RangeError(`${source.id}.storefrontDensity must be between 0 and 1.`);
  }
  const heightScale = source.heightScale ?? MIDTOWN_DISTRICT.heightScale;
  if (!Number.isFinite(heightScale) || heightScale <= 0) {
    throw new RangeError(`${source.id}.heightScale must be a positive number.`);
  }
  FURNITURE_FACTORS.forEach((field) => {
    if (!isUnit(furniture[field])) {
      throw new RangeError(`${source.id}.furniture.${field} must be between 0 and 1.`);
    }
  });
  if (!Number.isInteger(lighting.streetlightEvery) || lighting.streetlightEvery < 1) {
    throw new RangeError(`${source.id}.lighting.streetlightEvery must be a whole number of at least 1.`);
  }
  if (!Number.isInteger(lighting.practicals) || lighting.practicals < 0) {
    throw new RangeError(`${source.id}.lighting.practicals must be a whole number of at least 0.`);
  }
  if (!Number.isInteger(lighting.festoons) || lighting.festoons < 0) {
    throw new RangeError(`${source.id}.lighting.festoons must be a whole number of at least 0.`);
  }
  if (!['warm', 'cool', 'neutral'].includes(lighting.character)) {
    throw new RangeError(`${source.id}.lighting.character must be warm, cool or neutral.`);
  }
  FEATURE_FLAGS.forEach((field) => {
    if (typeof features[field] !== 'boolean') {
      throw new TypeError(`${source.id}.features.${field} must be true or false.`);
    }
  });
  return {
    id: source.id,
    name: typeof source.name === 'string' && source.name ? source.name : source.id,
    buildingMix: source.buildingMix ?? null,
    storefrontDensity,
    keepLandmarkStorefronts: source.keepLandmarkStorefronts !== false,
    heightScale,
    features,
    furniture,
    lighting,
  };
}

const FURNITURE_FACTORS = ['stalls', 'trees', 'benches', 'planters', 'hydrants', 'bins'];
const FEATURE_FLAGS = ['studioRow', 'streetLife', 'events', 'signage'];

/**
 * Keep exactly `density` of a list, spread through it deterministically: the
 * same config always lights the same shops on the same block.
 */
export function sampleByDensity(items = [], density = 1) {
  if (density >= 1) return items.slice();
  if (density <= 0) return [];
  return items.filter((_, index) => Math.floor((index + 1) * density) > Math.floor(index * density));
}

/**
 * Select the footprint bank's buildings by style quota, in authored order. A
 * style with no buildings left fails loudly rather than producing a district
 * that quietly lacks its towers.
 */
export function selectBuildingMix(buildings = [], mix = null) {
  if (!mix) return buildings.slice();
  const quotas = new Map(
    Object.entries(mix).map(([style, count]) => [style, Math.max(0, Math.round(Number(count) || 0))]),
  );
  const picked = [];
  buildings.forEach((building) => {
    const remaining = quotas.get(building.style) || 0;
    if (remaining <= 0) return;
    quotas.set(building.style, remaining - 1);
    picked.push(building);
  });
  const short = [...quotas]
    .filter(([, remaining]) => remaining > 0)
    .map(([style, remaining]) => `${remaining} ${style}`);
  if (short.length) {
    throw new RangeError(`The building bank cannot fill the mix (${short.join(', ')} short).`);
  }
  return picked;
}

/**
 * Apply the storefront density. Landmarks keep their shop unless the config
 * says otherwise, because a venue's storefront is its entrance.
 */
export function applyStorefrontDensity(buildings = [], density = 1, { keepLandmarkStorefronts = true } = {}) {
  let rank = 0;
  return buildings.map((building) => {
    if (building.storefront !== true) return { ...building, storefront: false };
    if (keepLandmarkStorefronts && building.landmarkId) return { ...building, storefront: true };
    const keep = density >= 1 || Math.floor((rank + 1) * density) > Math.floor(rank * density);
    rank += 1;
    return { ...building, storefront: keep };
  });
}

/**
 * Plan a district from one config. This is the same builder for every preset:
 * only the config decides mix, storefront density, furniture and lighting.
 */
export function planDistrict(config = MIDTOWN_DISTRICT, {
  buildings = DISTRICT_BUILDINGS,
  retail = RETAIL_UNITS,
  stalls = SIDEWALK_STALLS,
  trees = STREET_TREES,
  streetlights = STREETLIGHTS,
  benches = BENCH_SITES,
  planters = PLANTER_SITES,
  hydrants = HYDRANT_SITES,
  bins = BIN_SITES,
} = {}) {
  const preset = normalizeDistrictConfig(config);
  // A real marked service belongs to its authored district; it can't be
  // reused as a substitute building in a generated style mix.
  const eligible = buildings.filter(({ districtId }) => !districtId || districtId === preset.id);
  const plannedBuildings = applyStorefrontDensity(
    selectBuildingMix(eligible, preset.buildingMix),
    preset.storefrontDensity,
    { keepLandmarkStorefronts: preset.keepLandmarkStorefronts },
  ).map((building) => ({
    ...building,
    height: Math.round(building.height * preset.heightScale * 10) / 10,
  }));

  const storefronts = plannedBuildings.filter(
    (building) => building.storefront && building.style !== 'lot',
  );
  const plannedRetail = {};
  storefronts.forEach((building) => {
    plannedRetail[building.id] = retail[building.id] || [];
  });

  const furniture = {
    stalls: sampleByDensity(stalls, preset.furniture.stalls),
    trees: sampleByDensity(trees, preset.furniture.trees),
    benches: sampleByDensity(benches, preset.furniture.benches),
    planters: sampleByDensity(planters, preset.furniture.planters),
    hydrants: sampleByDensity(hydrants, preset.furniture.hydrants),
    bins: sampleByDensity(bins, preset.furniture.bins),
    arcades: preset.furniture.arcades,
    parklets: preset.furniture.parklets,
  };
  const lights = streetlights.filter(
    (_, index) => index % preset.lighting.streetlightEvery === 0,
  );

  // The world follows the plan, not the Midtown constants: only landmarks whose
  // place was built, only NPCs whose workplace was built, colliders from the
  // planned footprints and furniture, and a map over the same buildings.
  const landmarkIds = new Set(plannedBuildings.map((building) => building.landmarkId).filter(Boolean));
  const landmarks = DISTRICT_LANDMARKS.filter((landmark) => landmarkIds.has(landmark.id));
  const workplaceIds = new Set(
    plannedBuildings.flatMap((building) => [building.id, building.landmarkId]).filter(Boolean),
  );
  const npcs = DISTRICT_NPCS.filter((npc) => workplaceIds.has(npc.workplace));
  const colliders = districtColliders({
    buildings: plannedBuildings,
    cars: PARKED_CARS,
    arcades: preset.furniture.arcades,
    stalls: furniture.stalls,
    trees: furniture.trees,
  });
  const map = buildDistrictMap({ buildings: plannedBuildings, landmarks, name: preset.name });

  const mix = {};
  plannedBuildings.forEach((building) => {
    if (building.style === 'lot') return;
    mix[building.style] = (mix[building.style] || 0) + 1;
  });

  return {
    id: preset.id,
    name: preset.name,
    buildings: plannedBuildings,
    retail: plannedRetail,
    features: preset.features,
    furniture,
    lighting: { ...preset.lighting, streetlights: lights },
    landmarks,
    npcs,
    colliders,
    map,
    stats: {
      buildings: plannedBuildings.length,
      storefronts: storefronts.length,
      mix,
      stalls: furniture.stalls.length,
      trees: furniture.trees.length,
      streetlights: lights.length,
      practicals: preset.lighting.practicals,
      character: preset.lighting.character,
      landmarks: landmarks.length,
      npcs: npcs.length,
      colliders: colliders.length,
    },
  };
}
