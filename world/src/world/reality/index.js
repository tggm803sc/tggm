/**
 * TGG Reality Engine.
 *
 * One entry point that dresses an already-built district with the layer the
 * existing builder does not carry: architectural surrounds, planting, rain on
 * the ground, and a wetness response on the road.
 *
 * Design rules, all of which the tests pin:
 *   - it is additive: nothing in `city.js` is replaced, only extended;
 *   - it never adds a collider, a spawn point or a gameplay coordinate;
 *   - it is profile-driven, so the same call gives a phone a smaller scene;
 *   - it costs a fixed number of draw calls (nine facade, four planting, one
 *     weather) regardless of how many windows or blades of grass it placed.
 *
 * The builder runs it *after* the district's static merge, because merging an
 * `InstancedMesh` is meaningless and would fold the instances away.
 */
import { resolveRealityProfile } from './profiles.js';
import {
  metalTrim,
  stoneTrim,
  doorTimber,
  bark,
  leaf,
  planterLeaf,
  planterBox,
  applyWetness,
} from './surfaces.js';
import { buildFacadeDetail } from './architecture.js';
import { buildVegetation } from './vegetation.js';
import { createSplashField } from './weather.js';

export { REALITY_PROFILES, resolveRealityProfile } from './profiles.js';
export { applyWetness, wetAsphalt } from './surfaces.js';
export { pbrMaterial } from './pbr-materials.js';
export { planFacadeDetail, planDistrictFacades, facadeGrid } from './architecture.js';
export { planVegetation } from './vegetation.js';
export { createSplashField, RIPPLE_RATE } from './weather.js';
export { streamGeoWorld, GEO_PROFILE } from './geo-tiles.js';

/** The surface set the detail builders draw from. Assembled once per district. */
function districtSurfaces() {
  return {
    metalTrim,
    stoneTrim,
    doorTimber,
    bark,
    leaf,
    planterLeaf,
    planterBox,
  };
}

/**
 * Dress a built district.
 *
 * @param {{
 *   root: import('three').Object3D,
 *   buildings: object[],
 *   roads: object[],
 *   carriageways: object[],
 *   quality?: string,
 *   settings?: object,
 *   hour?: number,
 *   weather?: {wetness?: number},
 *   footwayY?: number,
 *   roadY?: number,
 *   seed?: number,
 * }} input
 */
export function applyReality({
  root,
  buildings = [],
  roads = [],
  carriageways = [],
  quality = 'pc-high',
  settings = {},
  hour = 22,
  weather = null,
  footwayY = 0.22,
  roadY = 0.04,
  seed = 808,
} = {}) {
  if (!root) throw new TypeError('applyReality needs a district root');
  const profile = resolveRealityProfile(quality);
  const surfaces = districtSurfaces();

  const architecture = buildFacadeDetail({ buildings, profile, surfaces, seed });
  const vegetation = buildVegetation({ buildings, profile, surfaces, footwayY, seed });
  const splashes = createSplashField({ carriageways, roadY, profile, seed });

  root.add(architecture.group);
  root.add(vegetation.group);
  root.add(splashes.group);

  const roadMaterials = roads.filter(Boolean);
  let wetness = Math.max(0, Math.min(1, Number(weather?.wetness) || 0));

  /**
   * Rain reaches the street: the carriageway takes the full response, the
   * footway a damp half, and the ripples follow the same number.
   */
  function setWetness(next) {
    wetness = Math.max(0, Math.min(1, Number(next) || 0));
    // Reflections only: the session's `applyRoadWetness` already owns the
    // road's colour, roughness and metalness from the same forecast.
    if (roadMaterials[1]) applyWetness([roadMaterials[1]], wetness, { surface: false });
    if (roadMaterials[0]) applyWetness([roadMaterials[0]], wetness * 0.6, { surface: false });
    splashes.setWetness(wetness);
    return {
      wetness,
      roadRoughness: roadMaterials[1]?.roughness ?? null,
      roadMetalness: roadMaterials[1]?.metalness ?? null,
      ripples: splashes.active,
    };
  }

  setWetness(wetness);
  let lastTime = null;

  /**
   * Per-frame tick. `delta` is derived from the session clock so the call site
   * keeps its existing signature (`animate(time, { hour })`).
   */
  function update(time, { hour: nextHour = hour, wetness: nextWetness = wetness } = {}) {
    const now = Number.isFinite(time) ? time : 0;
    const delta = lastTime === null ? 0 : Math.max(0, Math.min(0.05, now - lastTime));
    lastTime = now;
    if (Math.abs(nextWetness - wetness) > 0.005) setWetness(nextWetness);
    splashes.update({ delta });
    return { hour: nextHour, wetness, ripples: splashes.active };
  }

  const stats = {
    profile: profile.id,
    ...architecture.stats,
    vegetation: vegetation.stats,
    ripples: splashes.active,
    drawCalls:
      architecture.stats.meshes + vegetation.stats.meshes + splashes.group.children.length,
    triangles:
      architecture.stats.triangles +
      vegetation.stats.triangles +
      (splashes.mesh.geometry.getIndex()?.count || 0) / 3,
  };

  function dispose() {
    [architecture.group, vegetation.group, splashes.group].forEach((group) => {
      group.children.slice().forEach((child) => {
        child.geometry?.dispose?.();
      });
      group.removeFromParent?.();
    });
    splashes.dispose();
  }

  return {
    profile,
    group: architecture.group,
    architecture,
    vegetation,
    splashes,
    setWetness,
    update,
    dispose,
    stats,
    get wetness() {
      return wetness;
    },
  };
}
