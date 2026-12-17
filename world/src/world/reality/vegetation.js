/**
 * TGG Reality Engine — vegetation.
 *
 * The district shipped exactly one kind of plant: a street tree with sixteen
 * leaf clusters, repeated on the kerb. That reads as a city with trees in pits,
 * not a city with ground cover. This module adds the layer that is missing at
 * eye height — kerbside planting, building-base shrubs and grass in the empty
 * lots — without adding a single draw call per plant.
 *
 * Three `InstancedMesh` objects carry everything: grass tufts, shrubs and park
 * trees (trunk + canopy). Counts come from the quality profile, placement is
 * deterministic, and nothing here adds a collider or touches gameplay data.
 *
 * Grass is a cross-plane with a painted blade mask and `alphaTest`, so it never
 * enters the transparent queue and never sorts against the windows.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const MAX_GRASS_TEXTURE = 256;

/** Small deterministic generator (mulberry32). */
export function vegetationRandom(seed = 1) {
  let state = (Number(seed) || 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A blade mask for grass, or null in a headless test run. */
export function grassTexture(size = MAX_GRASS_TEXTURE) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, size, size);
  const random = vegetationRandom(41);
  // Blades taper to a point and lean; a row of triangles reads as mown grass.
  for (let i = 0; i < 46; i += 1) {
    const baseX = random() * size;
    const baseY = size * (0.62 + random() * 0.36);
    const height = size * (0.25 + random() * 0.4);
    const lean = (random() - 0.5) * size * 0.12;
    const width = size * (0.012 + random() * 0.014);
    const shade = 92 + Math.floor(random() * 82);
    ctx.fillStyle = `rgb(${Math.floor(shade * 0.62)},${shade},${Math.floor(shade * 0.5)})`;
    ctx.beginPath();
    ctx.moveTo(baseX - width, baseY);
    ctx.quadraticCurveTo(baseX + lean * 0.5, baseY - height * 0.55, baseX + lean, baseY - height);
    ctx.quadraticCurveTo(baseX + lean * 0.5 + width * 0.7, baseY - height * 0.5, baseX + width, baseY);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 2;
  return texture;
}

/** Two crossed quads, 1 m wide and 0.7 m tall, origin at the base. */
function grassUnit() {
  const a = new THREE.PlaneGeometry(1, 0.7).translate(0, 0.35, 0);
  const b = a.clone().rotateY(Math.PI / 2);
  const merged = mergeGeometries([a, b], false);
  a.dispose();
  b.dispose();
  return merged;
}

/** A clump of three squashed icospheres: a shrub, not a ball. */
function shrubUnit() {
  const parts = [
    new THREE.IcosahedronGeometry(0.46, 1).scale(1, 0.72, 1),
    new THREE.IcosahedronGeometry(0.34, 1).translate(0.36, 0.06, 0.1).scale(1, 0.7, 1),
    new THREE.IcosahedronGeometry(0.3, 1).translate(-0.3, 0.02, -0.16).scale(1, 0.75, 1),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** A canopy: nine irregular clusters, the same language as the street trees. */
function canopyUnit() {
  const parts = [];
  for (let i = 0; i < 9; i += 1) {
    const angle = i * 2.399;
    const radius = i === 0 ? 0 : 0.5 + ((i * 37) % 11) / 22;
    const size = i === 0 ? 0.9 : 0.42 + ((i * 17) % 9) / 30;
    const leaf = new THREE.IcosahedronGeometry(size, 1)
      .scale(1.05, 0.82, 1.05)
      .translate(Math.cos(angle) * radius, 0.18 * Math.sin(i * 1.7), Math.sin(angle) * radius);
    parts.push(leaf);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/**
 * Plan planting for the district. Pure and deterministic: the same buildings
 * and seed always produce the same garden, which is what lets a test assert
 * that a profile never exceeds its budget.
 *
 * @param {{buildings: object[], profile: object, footwayY?: number, seed?: number}} input
 */
export function planVegetation({
  buildings = [],
  profile,
  footwayY = 0.22,
  seed = 808,
} = {}) {
  if (!profile) throw new TypeError('planVegetation needs a profile');
  const random = vegetationRandom(seed);
  const grass = [];
  const shrubs = [];
  const trees = [];
  const near = buildings.filter((building) => building && building.style && building.style !== 'lot');
  const lots = buildings.filter((building) => building && building.style === 'lot');

  // Grass: a thin verge outside every plinth, plus the open lots.
  const vergeBudget = Math.max(0, profile.grassTufts);
  near.forEach((building) => {
    if (grass.length >= vergeBudget) return;
    const perimeter = 2 * (building.w + building.d);
    const step = 2.4;
    const count = Math.min(10, Math.floor(perimeter / step));
    for (let i = 0; i < count && grass.length < vergeBudget; i += 1) {
      const t = (i + random() * 0.6) / count;
      const along = t * perimeter;
      let x;
      let z;
      if (along < building.w) {
        x = building.x - building.w / 2 + along;
        z = building.z + building.d / 2 + 0.55;
      } else if (along < building.w + building.d) {
        x = building.x + building.w / 2 + 0.55;
        z = building.z + building.d / 2 - (along - building.w);
      } else if (along < building.w * 2 + building.d) {
        x = building.x + building.w / 2 - (along - building.w - building.d);
        z = building.z - building.d / 2 - 0.55;
      } else {
        x = building.x - building.w / 2 - 0.55;
        z = building.z - building.d / 2 + (along - building.w * 2 - building.d);
      }
      grass.push({
        x: x + (random() - 0.5) * 0.3,
        y: footwayY,
        z: z + (random() - 0.5) * 0.3,
        scale: 0.5 + random() * 0.5,
        tone: 0.78 + random() * 0.32,
      });
    }
  });
  lots.forEach((lot) => {
    const count = Math.min(70, Math.floor((lot.w * lot.d) / 26));
    for (let i = 0; i < count && grass.length < vergeBudget; i += 1) {
      grass.push({
        x: lot.x + (random() - 0.5) * lot.w * 0.9,
        y: 0,
        z: lot.z + (random() - 0.5) * lot.d * 0.9,
        scale: 0.6 + random() * 0.7,
        tone: 0.7 + random() * 0.4,
      });
    }
  });

  // Shrubs: a planted base along the two long faces of the street stock.
  const shrubBudget = Math.max(0, profile.shrubs);
  near.forEach((building) => {
    const bays = Math.max(2, Math.round(building.w / 5));
    [-1, 1].forEach((sign) => {
      for (let i = 0; i < bays; i += 1) {
        if (shrubs.length >= shrubBudget) return;
        if (random() < 0.35) continue;
        const x = building.x - building.w / 2 + ((i + 0.5) * building.w) / bays;
        const z = building.z + sign * (building.d / 2 + 0.85);
        shrubs.push({
          x,
          y: footwayY,
          z,
          scale: 0.55 + random() * 0.5,
          tone: 0.8 + random() * 0.3,
        });
      }
    });
  });

  // Park trees: only in the open lots, so nothing grows through a facade.
  const treeBudget = Math.max(0, profile.parkTrees);
  lots.forEach((lot) => {
    const count = Math.min(6, Math.max(1, Math.round(Math.sqrt(lot.w * lot.d) / 9)));
    for (let i = 0; i < count && trees.length < treeBudget; i += 1) {
      trees.push({
        x: lot.x + (random() - 0.5) * lot.w * 0.72,
        y: 0,
        z: lot.z + (random() - 0.5) * lot.d * 0.72,
        scale: 0.85 + random() * 0.5,
        tone: random() * 0.6,
      });
    }
  });

  // The district has few lots; spill the remaining tree budget along the wide
  // avenue verge so the street still gets the depth a canopy provides.
  if (trees.length < treeBudget) {
    const remaining = treeBudget - trees.length;
    for (let i = 0; i < remaining; i += 1) {
      const sign = i % 2 ? 1 : -1;
      trees.push({
        x: sign * 21.5 + (random() - 0.5) * 1.2,
        y: footwayY,
        z: -120 + (i / Math.max(1, remaining)) * 260 + random() * 6,
        scale: 0.8 + random() * 0.35,
        tone: random() * 0.6,
      });
    }
  }

  return {
    grass,
    shrubs,
    trees,
    stats: {
      grass: grass.length,
      shrubs: shrubs.length,
      trees: trees.length,
    },
  };
}

function instance(name, geometry, material, items, { yOffset = 0, color = null } = {}) {
  if (!items.length) {
    geometry.dispose();
    return null;
  }
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  mesh.name = name;
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const colorValue = new THREE.Color();
  items.forEach((item, index) => {
    position.set(item.x, item.y + yOffset, item.z);
    const yaw = (item.rotation ?? 0) + (index * 2.399) % (Math.PI * 2);
    quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    scale.set(item.scale ?? 1, item.scale ?? 1, item.scale ?? 1);
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(index, matrix);
    if (color && mesh.setColorAt) {
      colorValue.set(color);
      colorValue.multiplyScalar(item.tone ?? 1);
      mesh.setColorAt(index, colorValue);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Build the planting layer. Returns a group and geometry statistics; a null
 * group means the profile asked for no planting at all.
 */
export function buildVegetation({
  buildings = [],
  profile,
  surfaces,
  footwayY = 0.22,
  seed = 808,
} = {}) {
  if (!profile || !surfaces) throw new TypeError('buildVegetation needs a profile and surfaces');
  const plan = planVegetation({ buildings, profile, footwayY, seed });
  const group = new THREE.Group();
  group.name = 'reality-vegetation';

  const grassMap = profile.grassTufts > 0 ? grassTexture(profile.grassTexture) : null;
  const grassMaterial = new THREE.MeshStandardMaterial({
    color: '#7f9a5c',
    roughness: 0.94,
    metalness: 0,
    map: grassMap || null,
    alphaTest: grassMap ? 0.42 : 0,
    side: THREE.DoubleSide,
  });
  grassMaterial.name = 'reality-grass';

  const grassMesh = instance('reality-grass-tufts', grassUnit(), grassMaterial, plan.grass, { color: '#8aa563' });
  const shrubMesh = instance('reality-shrubs', shrubUnit(), surfaces.planterLeaf(), plan.shrubs, { color: '#3f683f' });

  // Park trees: a tapered trunk and a canopy, two instanced meshes.
  const trunkGeometry = new THREE.CylinderGeometry(0.12, 0.21, 3.4, 8).translate(0, 1.7, 0);
  const trunkMesh = instance('reality-park-trunks', trunkGeometry, surfaces.bark(), plan.trees);
  const canopyMesh = instance('reality-park-canopies', canopyUnit(), surfaces.leaf(), plan.trees.map((tree) => ({
    ...tree,
    y: tree.y + 3.0 * tree.scale,
  })), { color: '#3c5c38' });

  [grassMesh, shrubMesh, trunkMesh, canopyMesh].filter(Boolean).forEach((mesh) => group.add(mesh));

  const triangles = [grassMesh, shrubMesh, trunkMesh, canopyMesh]
    .filter(Boolean)
    .reduce((sum, mesh) => {
      const index = mesh.geometry.getIndex?.();
      const position = mesh.geometry.getAttribute?.('position');
      const per = Math.round((index ? index.count : position?.count || 0) / 3);
      return sum + per * mesh.count;
    }, 0);

  return {
    group,
    stats: {
      ...plan.stats,
      meshes: group.children.length,
      triangles,
    },
  };
}
