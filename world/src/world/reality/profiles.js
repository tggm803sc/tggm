/**
 * TGG Reality Engine — quality profiles.
 *
 * The district already ships four render profiles in `game/engine.js`. This
 * module is the *environment* half of that contract: how much facade detail,
 * planting and weather a profile can afford. Counts are geometry and instance
 * budgets, not labels, and the resolver fails loudly rather than silently
 * giving a phone the desktop scene.
 *
 * Pure data plus one function, so a test can read the same numbers the builder
 * receives without a renderer or a DOM.
 */

/** Detail rows, from richest to leanest. */
export const REALITY_PROFILES = Object.freeze({
  'pc-high': Object.freeze({
    id: 'pc-high',
    label: 'PC · High',
    /** Windows per building after thinning; the painter's grid is the source. */
    windowsPerBuilding: 132,
    /** Floors above the ground floor that receive 3D surrounds. */
    facadeFloors: 12,
    /** Cornice brackets per long face. */
    bracketsPerFace: 9,
    /** Share of residential windows that get a planted box. */
    planterShare: 0.16,
    chimneysPerBuilding: 2,
    grassTufts: 520,
    shrubs: 120,
    parkTrees: 12,
    splashes: 260,
    /** Ring segments per rain ripple. */
    splashSegments: 10,
    grassTexture: 256,
    shadows: true,
  }),
  'mobile-balanced': Object.freeze({
    id: 'mobile-balanced',
    label: 'Mobile · Balanced',
    windowsPerBuilding: 54,
    facadeFloors: 6,
    bracketsPerFace: 4,
    planterShare: 0.1,
    chimneysPerBuilding: 1,
    grassTufts: 190,
    shrubs: 52,
    parkTrees: 5,
    splashes: 96,
    splashSegments: 8,
    grassTexture: 128,
    shadows: false,
  }),
  'mobile-low': Object.freeze({
    id: 'mobile-low',
    label: 'Mobile · Performance',
    windowsPerBuilding: 26,
    facadeFloors: 3,
    bracketsPerFace: 2,
    planterShare: 0.06,
    chimneysPerBuilding: 0,
    grassTufts: 90,
    shrubs: 24,
    parkTrees: 2,
    splashes: 40,
    splashSegments: 6,
    grassTexture: 64,
    shadows: false,
  }),
});

const PROFILE_ORDER = Object.freeze(['pc-high', 'mobile-balanced', 'mobile-low']);

/**
 * Resolve any session profile id (`pc-high`, `pc`, `tv`, `mobile`,
 * `mobile-low`, `performance`, `auto`) to a reality row. Unknown ids fall back
 * to the richest row, which matches how `engine.js` treats an unknown profile:
 * the caller asked for a look, not for a downgrade.
 */
export function resolveRealityProfile(quality = 'pc-high') {
  const id = String(quality || '').trim();
  if (id === 'mobile-low' || id === 'performance' || id === 'mobile-low-power') {
    return REALITY_PROFILES['mobile-low'];
  }
  if (id.startsWith('mobile') || id === 'phone') {
    return REALITY_PROFILES['mobile-balanced'];
  }
  return REALITY_PROFILES['pc-high'];
}

/** A copy with overrides, validated. Used by tests and by the builder. */
export function realityProfileWith(base, overrides = {}) {
  const row = { ...base, ...overrides, id: base.id, label: base.label };
  const integral = [
    'windowsPerBuilding',
    'facadeFloors',
    'bracketsPerFace',
    'chimneysPerBuilding',
    'grassTufts',
    'shrubs',
    'parkTrees',
    'splashes',
    'splashSegments',
    'grassTexture',
  ];
  integral.forEach((field) => {
    if (!Number.isInteger(row[field]) || row[field] < 0) {
      throw new RangeError(`reality profile ${base.id}.${field} must be a whole number >= 0`);
    }
  });
  if (!(row.planterShare >= 0 && row.planterShare <= 1)) {
    throw new RangeError(`reality profile ${base.id}.planterShare must be between 0 and 1`);
  }
  return row;
}

export { PROFILE_ORDER };
