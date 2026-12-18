/**
 * Rooftop infrastructure.
 *
 * The district used to place two or three anonymous boxes on every roof from
 * inside `buildingMesh`, at every quality profile, with no vents, no ductwork and
 * no service access. This module turns roof plant into one budgeted layer:
 * a deterministic plan per building (HVAC condensers, vent stacks, duct runs,
 * stair bulkheads, water tanks, masts and service pipes), built from the real
 * building footprints, and a builder that adds the plan as static props for the
 * district's existing per-material batch.
 *
 * Planning is renderer-free so a test can prove containment, spacing and the
 * per-profile budget without a GPU.
 */
import * as THREE from 'three';
import { box, material } from './meshes.js';
import { hash01 } from './pedestrian-population.js';

/** The roof deck sits on top of the parapet cap in `buildingMesh`. */
export const ROOF_DECK = 0.45;
/** Keep plant clear of the parapet so nothing hangs over the street. */
export const ROOF_MARGIN = 2.6;
/** One placement cell: large enough for a bulkhead or a water tank. */
const CELL_X = 4.2;
const CELL_Z = 3.8;

/**
 * Per-profile budgets. `buildings` is the share of the district that gets plant,
 * ranked by height and landmark status, so the skyline reads from the street
 * even on the smallest budget.
 */
export const ROOFTOP_BUDGETS = {
  ultra: { buildings: 1, units: 4, vents: 3, ducts: 2, tank: true, access: true, mast: true, pipes: 2 },
  pc: { buildings: 1, units: 3, vents: 2, ducts: 1, tank: true, access: true, mast: true, pipes: 2 },
  medium: { buildings: 0.7, units: 2, vents: 2, ducts: 1, tank: true, access: true, mast: false, pipes: 1 },
  low: { buildings: 0.5, units: 2, vents: 1, ducts: 0, tank: false, access: true, mast: false, pipes: 0 },
  mobile: { buildings: 0.35, units: 1, vents: 1, ducts: 0, tank: false, access: false, mast: false, pipes: 0 },
};

/** Any quality name the engine uses resolves to one of the five budgets. */
export function rooftopBudget(profile = 'pc') {
  const name = String(profile || '').toLowerCase();
  if (name.includes('ultra')) return { key: 'ultra', ...ROOFTOP_BUDGETS.ultra };
  if (name.includes('mobile') || name.includes('android')) return { key: 'mobile', ...ROOFTOP_BUDGETS.mobile };
  if (name.includes('low')) return { key: 'low', ...ROOFTOP_BUDGETS.low };
  if (name.includes('medium')) return { key: 'medium', ...ROOFTOP_BUDGETS.medium };
  return { key: 'pc', ...ROOFTOP_BUDGETS.pc };
}

function isRoof(building) {
  return building && building.roofPlant !== false && building.style !== 'lot' && !building.custom && building.height > 0;
}

/**
 * A deterministic permutation of the roof's placement cells. Plant is assigned
 * to distinct cells, so two units can never intersect however the seed falls.
 */
function cellOrder(columns, rows, seed) {
  const cells = Array.from({ length: columns * rows }, (_, index) => index);
  for (let i = cells.length - 1; i > 0; i -= 1) {
    const j = Math.floor(hash01(seed + i * 1.37) * (i + 1)) % (i + 1);
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells;
}

/**
 * Plan every rooftop in the district for one profile.
 *
 * The returned items carry absolute world positions and a base `y`, so the
 * builder needs no knowledge of the building it came from.
 */
export function planRooftops(buildings = [], { profile = 'pc', seed = 7 } = {}) {
  const budget = rooftopBudget(profile);
  const candidates = buildings
    .filter(isRoof)
    .slice()
    .sort((a, b) => {
      const score = (entry) => entry.height + (entry.landmarkId ? 40 : 0);
      return score(b) - score(a) || String(a.id).localeCompare(String(b.id));
    });
  const roofCount = Math.max(1, Math.ceil(candidates.length * budget.buildings));
  const roofs = candidates.slice(0, roofCount);

  const items = [];
  roofs.forEach((building, roofIndex) => {
    const margin = Math.min(ROOF_MARGIN, Math.min(building.w, building.d) / 4);
    const usableW = Math.max(1, building.w - margin * 2);
    const usableD = Math.max(1, building.d - margin * 2);
    const columns = Math.max(1, Math.floor(usableW / CELL_X));
    const rows = Math.max(1, Math.floor(usableD / CELL_Z));
    const cells = cellOrder(columns, rows, seed + roofIndex * 17.3);
    const y = building.height + ROOF_DECK;
    let next = 0;
    const place = (type, { w, d, h, rotation = 0 }) => {
      // A roof smaller than the budget gets less plant, never plant in the street.
      if (next >= cells.length) return null;
      const cell = cells[next];
      next += 1;
      const column = cell % columns;
      const row = Math.floor(cell / columns);
      // Small enough that two items in neighbouring cells cannot touch.
      const jitter = (hash01(seed + roofIndex * 5.1 + next) - 0.5) * 0.3;
      const x = building.x - usableW / 2 + CELL_X * (column + 0.5) + jitter;
      const z = building.z - usableD / 2 + CELL_Z * (row + 0.5) - jitter;
      const item = { buildingId: building.id, type, x, z, y, w, d, h, rotation };
      items.push(item);
      return item;
    };

    for (let i = 0; i < budget.units; i += 1) {
      place('condenser', { w: 2.1 + hash01(seed + roofIndex * 3 + i) * 0.6, d: 1.6, h: 0.9 });
    }
    for (let i = 0; i < budget.vents; i += 1) {
      place('vent', { w: 0.7, d: 0.7, h: 1.2 });
    }
    for (let i = 0; i < budget.ducts; i += 1) {
      const rotation = hash01(seed + roofIndex * 9 + i) > 0.5 ? 0 : Math.PI / 2;
      place('duct', { w: 0.7, d: 3.0, h: 0.7, rotation });
    }
    if (budget.access && hash01(seed + roofIndex * 11) > 0.25) {
      place('access', { w: 2.4, d: 2.0, h: 2.4 });
    }
    if (budget.tank && building.height < 32 && hash01(seed + roofIndex * 13) > 0.4) {
      place('tank', { w: 2.8, d: 2.8, h: 2.6 });
    }
    if (budget.mast && building.height > 18) {
      place('mast', { w: 0.3, d: 0.3, h: 5.4 });
    }
    for (let i = 0; i < budget.pipes; i += 1) {
      place('pipe', { w: 0.24, d: 3.4, h: 0.24 });
    }
  });

  const counts = items.reduce(
    (totals, item) => {
      totals[item.type] = (totals[item.type] || 0) + 1;
      return totals;
    },
    { buildings: roofs.length, total: 0 },
  );
  counts.total = items.length;
  // The stats carry the budget identity, not just its results: a QA read can
  // tell `pc` from `mobile` without inferring it from counts, and the caps that
  // produced the plan travel with the plan.
  counts.profile = budget.key;
  counts.budget = {
    buildings: budget.buildings,
    units: budget.units,
    vents: budget.vents,
    ducts: budget.ducts,
    tank: budget.tank,
    access: budget.access,
    mast: budget.mast,
    pipes: budget.pipes,
  };
  return { profile: budget.key, budget, buildings: roofs.map((entry) => entry.id), items, counts };
}

/** One ladder material set for the whole layer, so the merge can batch it. */
function roofMaterials() {
  return {
    housing: material('#3a4048', { metalness: 0.42, roughness: 0.62 }),
    duct: material('#8b939b', { metalness: 0.55, roughness: 0.45 }),
    tank: material('#4a4038', { metalness: 0.1, roughness: 0.9 }),
    dark: material('#22272d', { metalness: 0.5, roughness: 0.55 }),
    beacon: new THREE.MeshBasicMaterial({ color: '#ff5f4a' }),
  };
}

function addUnit(group, item, mats) {
  const { x, z, y, w, d, h, rotation } = item;
  const turn = rotation ? Math.PI / 2 : 0;
  if (item.type === 'condenser') {
    group.add(box(w, h, d, mats.housing, [x, y + h / 2, z]));
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.32, Math.min(w, d) * 0.32, 0.08, 10), mats.dark);
    fan.position.set(x, y + h + 0.04, z);
    group.add(fan);
  } else if (item.type === 'vent') {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, h, 8), mats.duct);
    stack.position.set(x, y + h / 2, z);
    group.add(stack);
    group.add(box(0.8, 0.1, 0.8, mats.dark, [x, y + h + 0.05, z]));
  } else if (item.type === 'duct') {
    const run = box(w, h, d, mats.duct, [x, y + h / 2 + 0.12, z]);
    run.rotation.y = turn;
    group.add(run);
    const boot = box(0.9, 0.9, 0.3, mats.duct, [x, y + 0.45, z]);
    boot.rotation.y = turn;
    group.add(boot);
  } else if (item.type === 'access') {
    group.add(box(w, h, d, mats.housing, [x, y + h / 2, z]));
    group.add(box(0.9, 1.9, 0.08, mats.dark, [x, y + 0.95, z + d / 2 + 0.05]));
    group.add(box(w + 0.2, 0.12, d + 0.2, mats.dark, [x, y + h + 0.06, z]));
  } else if (item.type === 'tank') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 10), mats.tank);
    tank.position.set(x, y + h / 2 + 0.9, z);
    group.add(tank);
    group.add(box(w * 0.86, 0.16, d * 0.86, mats.dark, [x, y + 0.9, z]));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      group.add(box(0.12, 0.9, 0.12, mats.dark, [x + sx * w * 0.32, y + 0.45, z + sz * d * 0.32]));
    });
  } else if (item.type === 'mast') {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, h, 6), mats.dark);
    mast.position.set(x, y + h / 2, z);
    group.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), mats.beacon);
    beacon.position.set(x, y + h + 0.1, z);
    group.add(beacon);
  } else if (item.type === 'pipe') {
    const run = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 8), mats.dark);
    run.rotation.z = Math.PI / 2;
    run.position.set(x, y + 0.32, z);
    group.add(run);
  }
}

/**
 * Build the planned roof plant as one static group. The district's existing
 * `mergeStaticProps` pass folds it into per-material batches after placement, so
 * the layer costs a handful of draw calls rather than a few hundred.
 */
export function createRooftops({ buildings = [], profile = 'pc', seed = 7 } = {}) {
  const plan = planRooftops(buildings, { profile, seed });
  const group = new THREE.Group();
  group.name = 'district-rooftops';
  const mats = roofMaterials();
  plan.items.forEach((item) => addUnit(group, item, mats));
  group.userData.rooftops = plan.counts;
  return { group, plan, stats: plan.counts, profile: plan.profile };
}
