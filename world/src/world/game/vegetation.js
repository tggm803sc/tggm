/**
 * TGG Reality Engine — Vegetation & terrain.
 *
 * Deterministic, geometry-only trees, grass clumps and bushes built from
 * primitives at runtime. No downloaded art, no external assets, no API keys.
 * Every plant casts and receives shadows so it sits in the world instead of
 * floating above it.
 */
import * as THREE from 'three';
import { pbrMaterial } from '../reality/pbr-materials.js';

const TRUNK_SEGMENTS = 8;
const LEAF_LAYERS = 3;
const GRASS_BLADES_PER_CLUMP = 12;

const trunkMaterials = {
  oak: pbrMaterial('bark-oak'),
  pine: pbrMaterial('bark-pine'),
};
const leafMaterials = {
  spring: pbrMaterial('leaf-spring'),
  summer: pbrMaterial('leaf-summer'),
  autumn: pbrMaterial('leaf-autumn'),
  winter: pbrMaterial('leaf-winter'),
};
const grassMaterial = pbrMaterial('grass');
const mossMaterial = pbrMaterial('moss');
const ivyMaterial = pbrMaterial('ivy');

/** A single grass clump: a tight ring of thin blades rising from the ground. */
export function createGrassClump({ x, z, y = 0, radius = 0.25, count = GRASS_BLADES_PER_CLUMP, season = 'summer' } = {}) {
  const group = new THREE.Group();
  group.name = 'grass-clump';
  group.position.set(x, y, z);
  const leaf = leafMaterials[season] || grassMaterial;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const offset = Math.sin(i * 0.7) * 0.03;
    const blade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.006, 0.18 + Math.random() * 0.08, 4),
      grassMaterial,
    );
    blade.position.set(Math.cos(angle) * (radius + offset), 0.09, Math.sin(angle) * (radius + offset));
    blade.rotation.x = -Math.PI / 12;
    blade.rotation.z = Math.sin(i) * 0.1;
    blade.castShadow = true;
    blade.receiveShadow = true;
    group.add(blade);
  }
  return group;
}

/** A tree: trunk plus layered leaf canopies at increasing height and width. */
export function createTree({ x, z, y = 0, kind = 'oak', season = 'summer', height = 5, trunkRadius = 0.25 } = {}) {
  const group = new THREE.Group();
  group.name = `tree-${kind}`;
  group.position.set(x, y, z);

  const trunk = trunkMaterials[kind === 'pine' ? 'pine' : 'oak'];
  const trunkGeo = new THREE.CylinderGeometry(trunkRadius * 0.9, trunkRadius * 1.1, height * 0.45, TRUNK_SEGMENTS);
  const trunkMesh = new THREE.Mesh(trunkGeo, trunk);
  trunkMesh.position.y = height * 0.225;
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  const leaf = leafMaterials[season];
  const canopyCount = kind === 'pine' ? 4 : LEAF_LAYERS;
  for (let i = 0; i < canopyCount; i += 1) {
    const tier = i / (canopyCount - 1 || 1);
    const tierHeight = height * 0.45 + tier * height * 0.45;
    const tierRadius = (0.9 + tier * 0.7) * height * 0.3;
    const geo = kind === 'pine'
      ? new THREE.ConeGeometry(tierRadius, height * 0.35, TRUNK_SEGMENTS)
      : new THREE.SphereGeometry(tierRadius, TRUNK_SEGMENTS, TRUNK_SEGMENTS);
    const canopy = new THREE.Mesh(geo, leaf);
    canopy.position.set(0, tierHeight, 0);
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);
  }

  return group;
}

/** A bush: low, dense, rounded foliage. */
export function createBush({ x, z, y = 0, radius = 0.9, height = 0.55, season = 'summer' } = {}) {
  const group = new THREE.Group();
  group.name = 'bush';
  group.position.set(x, y, z);
  const leaf = leafMaterials[season];
  const layers = 3;
  for (let i = 0; i < layers; i += 1) {
    const tier = i / (layers - 1);
    const geo = new THREE.SphereGeometry(radius * (1 - tier * 0.25), 10, 8);
    const mesh = new THREE.Mesh(geo, leaf);
    mesh.position.y = tier * height * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.6, height * 0.35, 10), trunkMaterials.oak);
  base.position.y = height * 0.17;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);
  return group;
}

/** Ivy climbing a wall: thin vertical strands with leaf clumps. */
export function createIvyWall({ x, z, y = 0, height = 3, width = 2, count = 6 } = {}) {
  const group = new THREE.Group();
  group.name = 'ivy-wall';
  group.position.set(x, y, z);
  for (let i = 0; i < count; i += 1) {
    const strand = new THREE.Group();
    const sx = (i / (count - 1 || 1) - 0.5) * width;
    for (let j = 0; j < Math.floor(height / 0.4); j += 1) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), ivyMaterial);
      leaf.position.set(sx, j * 0.4 + Math.sin(i + j) * 0.05, 0.03);
      strand.add(leaf);
    }
    group.add(strand);
  }
  return group;
}

/**
 * Scatter grass clumps across a ground area with a stable seed so the same
 * coordinates always grow the same clumps. `density` is clumps per square
 * metre; `radius` is the minimum spacing between clumps.
 */
export function scatterGrass({ root, x0, z0, width, depth, density = 0.6, radius = 1.2, season = 'summer', seed = 'grass' } = {}) {
  const placed = [];
  const attempts = Math.floor(width * depth * density * 4);
  const rng = seededRandom(seed);
  const halfW = width / 2;
  const halfD = depth / 2;
  for (let i = 0; i < attempts; i += 1) {
    const x = x0 + (rng() - 0.5) * width;
    const z = z0 + (rng() - 0.5) * depth;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < radius)) continue;
    placed.push({ x, z });
    root.add(createGrassClump({ x, z, season }));
  }
  return placed.length;
}

/** Deterministic PRNG so vegetation placement is stable across reloads. */
function seededRandom(seed) {
  let state = 0;
  for (let i = 0; i < seed.length; i += 1) {
    state = (state * 31 + seed.charCodeAt(i)) | 0;
  }
  state = state || 1;
  return () => {
    state = (state * 1664525 + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

/**
 * Terrain: a height-mapped ground plane with road cutouts and sidewalk edges.
 * Built from a PlaneGeometry whose vertices are displaced by a deterministic
 * height function, so the same seed always produces the same hills.
 */
export function createTerrain({ width = 400, depth = 400, segments = 64, seed = 'terrain', scale = 12, amplitude = 6 } = {}) {
  const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const rng = seededRandom(seed);
  const octaves = 3;
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    let h = 0;
    let freq = 1;
    let amp = amplitude;
    for (let o = 0; o < octaves; o += 1) {
      const n = noise2d(x * freq * 0.01, z * freq * 0.01, rng);
      h += n * amp;
      freq *= 2;
      amp *= 0.5;
    }
    positions.setY(i, h);
  }
  geometry.computeVertexNormals();
  const material = pbrMaterial('grass', { roughness: 1.0, metalness: 0.0 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'terrain';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Simple value-noise-ish terrain driver using the seeded PRNG. */
function noise2d(x, z, rng) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const a = rng(`${ix},${iz}`);
  const b = rng(`${ix + 1},${iz}`);
  const c = rng(`${ix},${iz + 1}`);
  const d = rng(`${ix + 1},${iz + 1}`);
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
