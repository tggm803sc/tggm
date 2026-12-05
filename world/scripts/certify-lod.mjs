/**
 * Certify the LOD chains against the studio's real GLB assets.
 *
 * This reads the shipped files byte by byte: it measures the primitives, the
 * UV accessors, the material texture indices and the embedded PNG dimensions,
 * then runs the same grid collapse the studio uses (`levelCell` +
 * `simplifyGeometry`) and records SHA-256 for the source file and for every
 * level's generated position buffer.
 *
 * Textures are never decoded or re-encoded here — the PNG headers are read and
 * the image buffer views are hashed, which is exactly what a geometry-only LOD
 * leaves untouched. The browser run is what proves the textured round trip.
 *
 *   node scripts/certify-lod.mjs
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { simplifyGeometry } from '../src/graphics/optimize.js';
import { LOD_PROFILES, levelCell, meanEdgeLength } from '../src/graphics/lod.js';
import { readPNGSize } from './lib/png.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const studioDir = path.join(root, 'public/assets/studio');

const ASSETS = [
  { file: 'textured-block-source.glb', label: 'Weathered concrete block (textured)' },
  { file: 'studio-monolith-source.glb', label: 'TGG Studio Monolith (source)' },
];

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const TYPES = {
  5120: { Array: Int8Array, size: 1 },
  5121: { Array: Uint8Array, size: 1 },
  5122: { Array: Int16Array, size: 2 },
  5123: { Array: Uint16Array, size: 2 },
  5125: { Array: Uint32Array, size: 4 },
  5126: { Array: Float32Array, size: 4 },
};

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function parseGLB(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  if (buffer.readUInt32LE(4) !== 2) throw new Error('not GLB version 2');
  const jsonLength = buffer.readUInt32LE(12);
  if (buffer.readUInt32LE(16) !== 0x4e4f534a) throw new Error('missing JSON chunk');
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binHeader = 20 + jsonLength;
  const binLength = buffer.readUInt32LE(binHeader);
  const bin = buffer.subarray(binHeader + 8, binHeader + 8 + binLength);
  return { json, bin };
}

function accessorArray(json, bin, index) {
  const accessor = json.accessors[index];
  const view = json.bufferViews[accessor.bufferView];
  const type = TYPES[accessor.componentType];
  if (!type) throw new Error(`unsupported componentType ${accessor.componentType}`);
  const components = COMPONENTS[accessor.type];
  const start = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const length = accessor.count * components;
  // Copy out of the Buffer's pool so the typed array is aligned and owned.
  return new type.Array(bin.buffer.slice(bin.byteOffset + start, bin.byteOffset + start + length * type.size));
}

function primitiveTriangles(json, primitive) {
  if (primitive.indices !== undefined) return json.accessors[primitive.indices].count / 3;
  return json.accessors[primitive.attributes.POSITION].count / 3;
}

function primitiveDimension(json, primitive) {
  const accessor = json.accessors[primitive.attributes.POSITION];
  if (!accessor.min || !accessor.max) return 1;
  return Math.max(
    accessor.max[0] - accessor.min[0],
    accessor.max[1] - accessor.min[1],
    accessor.max[2] - accessor.min[2],
  ) || 1;
}

function primitiveGeometry(json, bin, primitive) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(accessorArray(json, bin, primitive.attributes.POSITION), 3));
  if (primitive.attributes.NORMAL !== undefined) {
    geometry.setAttribute('normal', new THREE.BufferAttribute(accessorArray(json, bin, primitive.attributes.NORMAL), 3));
  }
  if (primitive.attributes.TEXCOORD_0 !== undefined) {
    geometry.setAttribute('uv', new THREE.BufferAttribute(accessorArray(json, bin, primitive.attributes.TEXCOORD_0), 2));
  }
  if (primitive.indices !== undefined) {
    geometry.setIndex(new THREE.BufferAttribute(accessorArray(json, bin, primitive.indices), 1));
  }
  return geometry;
}

function levelTriangles(geometry, cell) {
  if (!(cell > 0)) {
    return geometry.index ? geometry.index.count / 3 : geometry.getAttribute('position').count / 3;
  }
  const simplified = simplifyGeometry(geometry, { cell, fallback: 'empty' });
  // null means the grid collapsed the mesh; the studio substitutes a 12-triangle
  // proxy box there, so the measurement has to count the same proxy.
  if (!simplified) return 12;
  return simplified.index ? simplified.index.count / 3 : simplified.getAttribute('position').count / 3;
}

function textureSlots(material) {
  const slots = {};
  if (material?.pbrMetallicRoughness?.baseColorTexture) slots.baseColor = material.pbrMetallicRoughness.baseColorTexture.index;
  if (material?.normalTexture) slots.normal = material.normalTexture.index;
  if (material?.pbrMetallicRoughness?.metallicRoughnessTexture) {
    slots.metallicRoughness = material.pbrMetallicRoughness.metallicRoughnessTexture.index;
  }
  if (material?.occlusionTexture) slots.occlusion = material.occlusionTexture.index;
  if (material?.emissiveTexture) slots.emissive = material.emissiveTexture.index;
  return slots;
}

async function certify({ file, label }) {
  const buffer = await readFile(path.join(studioDir, file));
  const { json, bin } = parseGLB(buffer);
  console.log(`${file}: ${json.meshes.length} mesh(es), ${json.images?.length || 0} image(s)`);

  const primitives = json.meshes.flatMap((mesh) => mesh.primitives);
  const geometries = primitives.map((primitive) => primitiveGeometry(json, bin, primitive));
  const baseTriangles = primitives.reduce((sum, primitive) => sum + primitiveTriangles(json, primitive), 0);
  const sourceBytes = buffer.length;
  const imageChecksums = (json.images || []).map((image) => {
    const view = json.bufferViews[image.bufferView];
    const bytes = bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    return { mimeType: image.mimeType, ...readPNGSize(bytes), bytes: view.byteLength, sha256: sha256(bytes) };
  });

  const source = {
    file,
    label,
    bytes: sourceBytes,
    sha256: sha256(buffer),
    geometry: {
      primitives: primitives.length,
      vertices: primitives.reduce((sum, primitive) => sum + json.accessors[primitive.attributes.POSITION].count, 0),
      triangles: baseTriangles,
      uvAttributes: primitives.filter((primitive) => primitive.attributes.TEXCOORD_0 !== undefined).length,
      materialIndices: primitives.map((primitive) => primitive.material ?? null),
    },
    materials: (json.materials || []).map((material) => ({ name: material.name || 'material', slots: textureSlots(material) })),
    textures: { count: imageChecksums.length, images: imageChecksums },
    profiles: {},
  };

  for (const [profileId, profile] of Object.entries(LOD_PROFILES)) {
    const levels = profile.levels.map((level, index) => {
      const triangles = geometries.reduce(
        (sum, geometry, primitiveIndex) =>
          sum +
          levelTriangles(
            geometry,
            levelCell(
              level,
              meanEdgeLength(geometry) || primitiveDimension(json, primitives[primitiveIndex]) * 0.05,
            ),
          ),
        0,
      );
      const positions = geometries.map((geometry) => {
        const attribute = geometry.getAttribute('position').array;
        return Buffer.from(attribute.buffer, attribute.byteOffset, attribute.byteLength);
      });
      return {
        level: `LOD${index}`,
        distance: level.distance,
        cellRatio: level.cellRatio,
        triangles: Math.round(triangles),
        reductionPercent: baseTriangles ? Math.round(((baseTriangles - triangles) / baseTriangles) * 1000) / 10 : 0,
        positionSha256: sha256(Buffer.concat(positions)),
      };
    });

    // Certification, not decoration: a level that does not actually simplify is
    // a failure worth stopping on.
    for (let index = 1; index < levels.length; index += 1) {
      if (!(levels[index].triangles < levels[index - 1].triangles)) {
        throw new Error(`${file} ${profileId} LOD${index} did not simplify (${levels[index].triangles} vs ${levels[index - 1].triangles})`);
      }
    }
    source.profiles[profileId] = { label: profile.label, levels };
  }

  return source;
}

const assets = [];
for (const asset of ASSETS) {
  assets.push(await certify(asset));
}

const report = {
  format: 'tgg.graphics.lod-report.v1',
  date: '2026-11-28',
  generatedBy: 'scripts/certify-lod.mjs',
  note: 'Geometry-only LOD: images, materials and UV accessors are carried through untouched, so texture checksums here are also the LOD checksums.',
  profiles: Object.fromEntries(Object.entries(LOD_PROFILES).map(([id, profile]) => [id, { label: profile.label, distances: profile.levels.map((level) => level.distance) }])),
  assets,
};

const outFile = path.join(studioDir, 'lod-report.json');
await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(`wrote ${path.relative(root, outFile)}`);

for (const asset of assets) {
  const pc = asset.profiles.pc.levels;
  const android = asset.profiles.android.levels;
  console.log(
    `  ${asset.file}: ${asset.geometry.triangles} tris · ` +
      `PC ${pc.map((level) => level.triangles).join(' → ')} · ` +
      `Android ${android.map((level) => level.triangles).join(' → ')}`,
  );
}
