/**
 * Author a genuinely textured static prop for texture certification.
 *
 * The output is a real GLB: an indexed, UV-mapped mesh plus three embedded PNG
 * maps (base colour, tangent-space normal, occlusion/roughness/metalness) that
 * reference those UVs. The studio's texture budget is then exercised against
 * real image data rather than against synthetic numbers.
 *
 *   node scripts/build-textured-prop.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { encodePNG, readPNGSize } from './lib/png.mjs';
import { buildTexturedGLB } from './lib/glb.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public/assets/studio');

const BASE_SIZE = 1024;
const NORMAL_SIZE = 512;
const ORM_SIZE = 512;

/* ------------------------------------------------------------------ noise */

function hash(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) {
  return t * t * (3 - 2 * t);
}

function valueNoise(x, y, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = smooth(xf);
  const v = smooth(yf);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm(x, y, seed, octaves = 4) {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let octave = 0; octave < octaves; octave += 1) {
    sum += amplitude * valueNoise(x * frequency, y * frequency, seed + octave * 17);
    frequency *= 2;
    amplitude *= 0.5;
  }
  return sum;
}

/* --------------------------------------------------------------- textures */

function authorBaseColor(size) {
  const pixels = new Uint8Array(size * size * 4);
  // Weathering: broad stains, aggregate speckle and a few hairline cracks.
  const cracks = [];
  for (let index = 0; index < 14; index += 1) {
    let x = hash(index, 11, 7) * size;
    let y = hash(index, 23, 7) * size;
    let angle = hash(index, 37, 7) * Math.PI * 2;
    const points = [];
    for (let step = 0; step < 60; step += 1) {
      points.push([x, y]);
      angle += (hash(index * 61 + step, 3, 13) - 0.5) * 0.9;
      x += Math.cos(angle) * 3;
      y += Math.sin(angle) * 3;
    }
    cracks.push({ points, width: 1 + (index % 3) });
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const broad = fbm(u * 6, v * 6, 3, 4);
      const grain = fbm(u * 90, v * 90, 29, 3);
      const speckle = hash(x, y, 91);
      let tone = 0.52 + (broad - 0.5) * 0.22 + (grain - 0.5) * 0.1;
      if (speckle > 0.985) tone += 0.16;
      if (speckle < 0.012) tone -= 0.18;
      // Concrete stays neutral with a faint warm cast in the shadows.
      const warmth = (1 - tone) * 0.015;
      const offset = (y * size + x) * 4;
      pixels[offset] = clamp255((tone + warmth) * 255);
      pixels[offset + 1] = clamp255((tone + warmth * 0.6) * 255);
      pixels[offset + 2] = clamp255(tone * 255);
      pixels[offset + 3] = 255;
    }
  }

  for (const crack of cracks) {
    for (const [cx, cy] of crack.points) {
      for (let dx = -crack.width; dx <= crack.width; dx += 1) {
        for (let dy = -crack.width; dy <= crack.width; dy += 1) {
          const x = Math.round(cx + dx);
          const y = Math.round(cy + dy);
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const distance = Math.hypot(dx, dy);
          if (distance > crack.width) continue;
          const offset = (y * size + x) * 4;
          const darkness = 0.55 * (1 - distance / (crack.width + 1));
          pixels[offset] = clamp255(pixels[offset] * (1 - darkness));
          pixels[offset + 1] = clamp255(pixels[offset + 1] * (1 - darkness));
          pixels[offset + 2] = clamp255(pixels[offset + 2] * (1 - darkness));
        }
      }
    }
  }

  return { width: size, height: size, pixels };
}

function heightAt(x, y, size) {
  const u = x / size;
  const v = y / size;
  return fbm(u * 7, v * 7, 5, 4) * 0.7 + fbm(u * 55, v * 55, 41, 3) * 0.3;
}

function authorNormal(size) {
  const pixels = new Uint8Array(size * size * 4);
  const strength = size * 0.045;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const xl = heightAt((x - 1 + size) % size, y, size);
      const xr = heightAt((x + 1) % size, y, size);
      const yd = heightAt(x, (y - 1 + size) % size, size);
      const yu = heightAt(x, (y + 1) % size, size);
      const nx = (xl - xr) * strength;
      const ny = (yd - yu) * strength;
      const length = Math.hypot(nx, ny, 1) || 1;
      const offset = (y * size + x) * 4;
      pixels[offset] = clamp255(((nx / length) * 0.5 + 0.5) * 255);
      pixels[offset + 1] = clamp255(((ny / length) * 0.5 + 0.5) * 255);
      pixels[offset + 2] = clamp255(((1 / length) * 0.5 + 0.5) * 255);
      pixels[offset + 3] = 255;
    }
  }
  return { width: size, height: size, pixels };
}

/** glTF ORM packing: R occlusion, G roughness, B metalness. */
function authorORM(size) {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const patch = fbm(u * 8, v * 8, 61, 3);
      const grain = fbm(u * 40, v * 40, 67, 2);
      const occlusion = 0.72 + patch * 0.28;
      const roughness = 0.68 + grain * 0.24;
      const offset = (y * size + x) * 4;
      pixels[offset] = clamp255(occlusion * 255);
      pixels[offset + 1] = clamp255(roughness * 255);
      pixels[offset + 2] = clamp255(0.02 * 255);
      pixels[offset + 3] = 255;
    }
  }
  return { width: size, height: size, pixels };
}

function clamp255(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/* --------------------------------------------------------------- geometry */

function authorBlock() {
  const geometry = new THREE.BoxGeometry(1.7, 0.95, 0.72, 24, 14, 12);
  geometry.clearGroups();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  for (let index = 0; index < position.count; index += 1) {
    point.fromBufferAttribute(position, index);
    direction.fromBufferAttribute(normal, index);
    // Chipped concrete: a few millimetres of displacement along the normal.
    const chip = (fbm(point.x * 9 + 4, point.z * 9 + point.y * 5, 101, 3) - 0.5) * 0.024;
    position.setXYZ(index, point.x + direction.x * chip, point.y + direction.y * chip, point.z + direction.z * chip);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

/* ------------------------------------------------------------------- main */

await mkdir(outDir, { recursive: true });

const base = authorBaseColor(BASE_SIZE);
const normal = authorNormal(NORMAL_SIZE);
const orm = authorORM(ORM_SIZE);
const basePNG = encodePNG(base);
const normalPNG = encodePNG(normal);
const ormPNG = encodePNG(orm);

const geometry = authorBlock();
const positions = geometry.getAttribute('position').array;
const normals = geometry.getAttribute('normal').array;
const uvs = geometry.getAttribute('uv').array;
const indexArray = geometry.index.array;
const indices = indexArray instanceof Uint32Array ? indexArray : new Uint16Array(indexArray);

const glb = buildTexturedGLB({
  name: 'Weathered concrete block',
  positions,
  normals,
  uvs,
  indices,
  images: [basePNG, normalPNG, ormPNG],
  textures: [{ source: 0 }, { source: 1 }, { source: 2 }],
  material: {
    name: 'weathered concrete',
    pbrMetallicRoughness: {
      baseColorTexture: { index: 0, texCoord: 0 },
      metallicRoughnessTexture: { index: 2, texCoord: 0 },
      metallicFactor: 1,
      roughnessFactor: 1,
    },
    normalTexture: { index: 1, texCoord: 0, scale: 1 },
    occlusionTexture: { index: 2, texCoord: 0, strength: 0.9 },
  },
});

const glbFile = 'textured-block-source.glb';
await writeFile(path.join(outDir, glbFile), glb);

const report = {
  format: 'tgg.graphics.textured-asset.v1',
  date: '2026-11-28',
  asset: 'Weathered concrete block',
  file: glbFile,
  bytes: glb.length,
  mesh: {
    vertices: positions.length / 3,
    triangles: indices.length / 3,
    hasUVs: uvs.length / 2 === positions.length / 3,
    uvRange: [Math.min(...uvs), Math.max(...uvs)].map((value) => Number(value.toFixed(3))),
    bounds: {
      min: geometry.boundingBox.min.toArray().map((value) => Number(value.toFixed(3))),
      max: geometry.boundingBox.max.toArray().map((value) => Number(value.toFixed(3))),
    },
  },
  maps: [
    { slot: 'baseColor', file: 'embedded PNG', ...readPNGSize(basePNG), bytes: basePNG.length },
    { slot: 'normal', file: 'embedded PNG', ...readPNGSize(normalPNG), bytes: normalPNG.length },
    { slot: 'orm', file: 'embedded PNG', ...readPNGSize(ormPNG), bytes: ormPNG.length },
  ],
  material: {
    name: 'weathered concrete',
    baseColorTexture: 0,
    normalTexture: 1,
    metallicRoughnessTexture: 2,
    occlusionTexture: 2,
  },
};

await writeFile(path.join(outDir, 'textured-block-report.json'), `${JSON.stringify(report, null, 2)}\n`);

console.log(
  `${glbFile}: ${(glb.length / 1024).toFixed(0)} kB · ${report.mesh.triangles} tris · ` +
    `${report.mesh.vertices} verts · maps ${report.maps.map((map) => `${map.slot} ${map.width}×${map.height}`).join(', ')}`,
);
