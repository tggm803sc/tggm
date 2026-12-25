/**
 * Assemble a real place into one scene-space fabric.
 *
 * A scene asks for `chester`, `rock-hill`, `charlotte`, `721-east` or `i77`, and
 * gets back the terrain, streets, buildings, water and (optionally) the
 * residential and interstate detail layers, all already placed in the scene's
 * own coordinates and merged for a small draw-call count.
 *
 * Loading is asynchronous because the data is real: callers get a promise and
 * add the group when it resolves. `attachRealPlace` does that for a scene root
 * and returns a handle that can be disposed with the scene.
 */
import * as THREE from 'three';
import { loadGeoPlace, placeAt, terrainDatum, validateGeoDataset, buildingBounds } from './dataset.js';
import { buildTerrain } from './terrain.js';
import { buildStreets } from './streets.js';
import { buildFootprints } from './buildings.js';
import { buildFootprintStream } from './footprint-stream.js';
import { buildWater } from './water.js';
import { buildResidential } from './residential.js';
import { buildInterstate } from './interstate.js';
import { buildCensusRailBackdrop, loadCensusRailBackdrop } from './chester-census-rail-backdrop.js';

const DEFAULT_QUALITY_BY_PROFILE = {
  'pc-high': 'high',
  'mobile-balanced': 'balanced',
  'mobile-low': 'low',
  balanced: 'balanced',
  high: 'high',
  low: 'low',
};

/**
 * @param slug    one of GEO_PLACES
 * @param options.transform   {x,z,scale,rotation} placement in scene metres
 * @param options.quality     'high' | 'balanced' | 'low'
 * @param options.radius      fabric radius in dataset metres
 * @param options.layers      {terrain, streets, buildings, water, residential, interstate}
 * @param options.heightAt    an existing height sampler to blend with (optional)
 * @param options.base        base path for the JSON (default '')
 */
export async function buildRealPlace(slug, {
  transform = {},
  quality = 'balanced',
  radius = 900,
  layers = {},
  heightAt = null,
  base = '',
  dataset = null,
  railDataset = null,
  name = 'geo-fabric',
  buildingResidency = null,
  onBuildingsAdded = null,
} = {}) {
  const data = dataset ? validateGeoDataset(dataset) : await loadGeoPlace(slug, { base });
  // Area kept clear of real footprints because authored geometry stands there.
  const clearings = layers.clearings || [];
  const featureBand = layers.featureBand;
  // A broad terrain radius can be useful without spilling decorative roads
  // and buildings into a different district of a compressed route.
  const withinBand = ({ minZ, maxZ }) => !featureBand ||
    (minZ >= featureBand.minZ && maxZ <= featureBand.maxZ);
  const intersectsRect = ({ minX, maxX, minZ, maxZ }, zone) =>
    !zone.r && minX < zone.maxX && maxX > zone.minX && minZ < zone.maxZ && maxZ > zone.minZ;
  const inClearing = (x, z) => clearings.some(zone => (
    zone.r ? Math.hypot(x - zone.x, z - zone.z) < zone.r
      : x > zone.minX && x < zone.maxX && z > zone.minZ && z < zone.maxZ
  ));
  const preset = DEFAULT_QUALITY_BY_PROFILE[quality] || quality;
  const wanted = {
    terrain: true, streets: true, buildings: true, water: true, residential: false, interstate: false,
    ...layers,
  };

  const root = new THREE.Group();
  root.name = name;
  root.userData.provenance = data.provenance;
  const parts = [];
  const disposers = [];

  let terrain = null;
  if (wanted.terrain) {
    terrain = buildTerrain(data, {
      transform, quality: preset, radius,
      flatten: layers.flatten || [],
      flattenWorld: layers.flattenWorld || [],
      cutoutsWorld: layers.terrainCutoutsWorld || [],
      exaggerate: layers.exaggerate ?? 1.6,
      y: 0,
    });
    root.add(terrain.group);
    parts.push({ name: 'terrain', stats: terrain.stats });
    disposers.push(() => terrain.dispose());
  }
  const sample = heightAt || (terrain ? terrain.heightAt : () => 0);

  if (wanted.streets) {
    const streets = buildStreets(data, {
      transform, quality: preset, radius, heightAt: sample,
      ...(featureBand || layers.clearStreetBounds ? { allowSegment: bounds => withinBand(bounds) &&
        !clearings.some(zone => intersectsRect(bounds, zone)) } : {}),
    });
    root.add(streets.group);
    parts.push({ name: 'streets', stats: streets.stats });
    disposers.push(() => streets.dispose());
  }

  if (wanted.water) {
    const water = buildWater(data, { transform, quality: preset, radius, heightAt: sample });
    if (water.group.children.length) root.add(water.group);
    parts.push({ name: 'water', stats: water.stats });
    disposers.push(() => water.dispose());
  }

  let buildingStream = null;
  if (wanted.buildings) {
    const footprintOptions = {
      transform, quality: preset, radius, heightAt: sample,
      skip: (building, centre) => {
        const p = placeAt(transform, centre.x, centre.z);
        if (inClearing(p.x, p.z)) return true;
        // A footprint can extend across an authored street even when its
        // centre lies outside the clearing. Test its full transformed bounds.
        const b = buildingBounds(building);
        const corners = [[b.minX,b.minZ],[b.minX,b.maxZ],[b.maxX,b.minZ],[b.maxX,b.maxZ]].map(([x,z]) => placeAt(transform,x,z));
        const minX = Math.min(...corners.map(q => q.x)), maxX = Math.max(...corners.map(q => q.x));
        const minZ = Math.min(...corners.map(q => q.z)), maxZ = Math.max(...corners.map(q => q.z));
        const bounds = { minX, maxX, minZ, maxZ };
        if (!withinBand(bounds) || clearings.some(zone => intersectsRect(bounds, zone))) return true;
        if (!wanted.residential) return false;
        const cx = layers.residentialCentre?.x ?? 0;
        const cz = layers.residentialCentre?.z ?? 0;
        const reach = layers.residentialRadius ?? 0;
        return reach > 0 && Math.hypot(p.x - cx, p.z - cz) < reach;
      },
    };
    const buildings = buildingResidency
      ? (buildingStream = buildFootprintStream(data, { ...footprintOptions, ...buildingResidency, onBuildingsAdded }))
      : buildFootprints(data, footprintOptions);
    root.add(buildings.group);
    if (!buildingStream) onBuildingsAdded?.(buildings.group);
    parts.push({ name: 'buildings', stats: buildings.stats });
    disposers.push(() => buildings.dispose());
    root.userData.colliders = buildings.colliders;
  }

  const colliders = [...(root.userData.colliders || [])];

  if (wanted.residential) {
    const residential = buildResidential(data, {
      transform, quality: preset, radius,
      heightAt: sample,
      centre: layers.residentialCentre || { x: 0, z: 0 },
      homes: layers.homeCount,
    });
    if (residential.group.children.length) root.add(residential.group);
    colliders.push(...residential.colliders);
    parts.push({ name: 'residential', stats: residential.stats });
    disposers.push(() => residential.dispose());
  }

  if (wanted.interstate) {
    const interstate = buildInterstate(data, {
      transform, quality: preset, radius, heightAt: sample,
    });
    if (interstate.group.children.length) root.add(interstate.group);
    colliders.push(...interstate.colliders);
    parts.push({ name: 'interstate', stats: interstate.stats });
    disposers.push(() => interstate.dispose());
  }

  // A separate public-domain context layer. Optional source failure must
  // not block the established OSM town or any authored gameplay routes.
  if(slug==='chester'&&wanted.censusRail===true&&terrain&&(railDataset||!dataset)){
    try {
      const railData=railDataset||await loadCensusRailBackdrop({base});
      const rail=buildCensusRailBackdrop(railData,{transform,radius,heightAt:sample,
        protectedZones:[...clearings,...(layers.flattenWorld||[]),...colliders]});
      root.add(rail.group);
      parts.push({name:'census-rail-context',stats:rail.stats});
      disposers.push(()=>rail.dispose());
    } catch(error) {
      parts.push({name:'census-rail-context',stats:{draws:0,triangles:0,visualOnly:true,unavailable:true}});
    }
  }

  const totals = parts.reduce((acc, part) => ({
    draws: acc.draws + (part.stats?.draws || 0),
    triangles: acc.triangles + (part.stats?.triangles || 0),
  }), { draws: 0, triangles: 0 });

  return {
    root,
    data,
    terrain,
    colliders,
    grounds: terrain ? terrain.grounds : [],
    heightAt: sample,
    datum: terrainDatum(data),
    parts,
    stats: {
      ...totals,
      parts: parts.length,
      place: data.place,
      attribution: data.provenance.attribution,
      license: data.provenance.license,
    },
    provenance: data.provenance,
    buildingResidency: buildingStream?.stats || null,
    update(position) { buildingStream?.update(position); },
    dispose() {
      for (const dispose of disposers) dispose();
      root.clear();
    },
  };
}

/**
 * Add real geography to a live scene root. Resolves once the fabric is in the
 * scene; the returned handle disposes it with the scene.
 */
export function attachRealPlace(root, slug, { residency = null, ...options } = {}) {
  let disposed = false;
  let generation = 0;
  let loading = false;
  const handle = {
    slug,
    ready: false,
    error: null,
    place: null,
    skipped: false,
    promise: Promise.resolve(null),
    update(position) {
      if (disposed || handle.skipped || !position) return;
      handle.place?.update(position);
      if (!residency) return;
      const distance = Math.hypot(position.x - residency.x, position.z - residency.z);
      if (distance <= residency.loadWithin && !handle.place && !loading && !handle.error) mount();
      if (distance > residency.releaseBeyond && (handle.place || loading || handle.error)) release();
    },
    dispose() {
      disposed = true;
      release();
    },
  };

  function release() {
    generation += 1;
    loading = false;
    handle.error = null;
    handle.ready = false;
    if (handle.place) {
      root.remove(handle.place.root);
      handle.place.dispose();
      handle.place = null;
    }
  }

  function mount() {
    const request = ++generation;
    loading = true;
    handle.promise = buildRealPlace(slug, {
      ...options,
      // The class stays lightweight by default. A renderer can decorate just
      // the new buildings after an async load or a streaming tile arrival.
      onBuildingsAdded(node) {
        if (!disposed && request === generation) root.userData.refreshNextgenMaterials?.(node);
      },
    }).then((place) => {
      if (disposed || request !== generation) {
        place.dispose();
        return null;
      }
      loading = false;
      handle.place = place;
      handle.ready = true;
      root.add(place.root);
      if (typeof window !== 'undefined') {
        const report = window.__TGG_GEO_REPORT__ || (window.__TGG_GEO_REPORT__ = []);
        report.push({ slug, ok: true, stats: place.stats, parts: place.parts.map(p => ({ name: p.name, ...p.stats })) });
      }
      return place;
    }).catch((error) => {
      if (disposed || request !== generation) return null;
      loading = false;
      handle.error = error;
      if (typeof window !== 'undefined') {
        const report = window.__TGG_GEO_REPORT__ || (window.__TGG_GEO_REPORT__ = []);
        report.push({ slug, ok: false, error: String(error && error.message || error) });
      }
      console.error(`real geography ${slug} failed:`, error);
      return null;
    });
  }

  const disabled = typeof window !== 'undefined' && window.__TGG_GEO__ === false;
  const headless = typeof window === 'undefined' && !options.base && !options.dataset;
  if (disabled || headless) handle.skipped = true;
  else if (!residency) mount();
  return handle;
}
