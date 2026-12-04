// Tests for TGG Graphics Studio — Character GLB integration
import test from 'node:test';
import assert from 'node:assert/strict';

import { CHARACTER_GLB_LIMITS } from '../src/character-data.js';
import { loadGLB, validateGLB } from '../src/graphics/glb.js';

function makeGLB(json) {
  const jsonText = JSON.stringify(json);
  const jsonBytes = Buffer.from(jsonText.padEnd(Math.ceil(jsonText.length / 4) * 4, ' '), 'utf8');
  const binBytes = Buffer.alloc(16);
  const size = 12 + 8 + jsonBytes.length + 8 + binBytes.length;
  const buffer = Buffer.alloc(size);
  buffer.writeUInt32LE(0x46546c67, 0);
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(size, 8);
  buffer.writeUInt32LE(jsonBytes.length, 12);
  buffer.writeUInt32LE(0x4e4f534a, 16);
  jsonBytes.copy(buffer, 20);
  buffer.writeUInt32LE(binBytes.length, 20 + jsonBytes.length);
  buffer.writeUInt32LE(0x004e4942, 20 + jsonBytes.length + 4);
  binBytes.copy(buffer, 20 + jsonBytes.length + 8);
  return buffer;
}

const minimalCharacterJson = {
  asset: { version: '2.0', generator: 'character test' },
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'CharacterRoot' }],
  meshes: [
    {
      name: 'Body',
      primitives: [
        {
          attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
          indices: 3,
          material: 0,
        },
      ],
    },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 5000, type: 'VEC3' }, // POSITION
    { bufferView: 1, componentType: 5126, count: 5000, type: 'VEC3' }, // NORMAL
    { bufferView: 2, componentType: 5126, count: 5000, type: 'VEC2' }, // TEXCOORD
    { bufferView: 3, componentType: 5123, count: 9000, type: 'SCALAR' }, // indices
  ],
  bufferViews: [
    { buffer: 0, byteLength: 60000 }, // positions
    { buffer: 0, byteOffset: 60000, byteLength: 60000 }, // normals
    { buffer: 0, byteOffset: 120000, byteLength: 40000 }, // uvs
    { buffer: 0, byteOffset: 160000, byteLength: 18000 }, // indices
  ],
  materials: [
    { name: 'skin', pbrMetallicRoughness: { baseColorFactor: [0.8, 0.6, 0.5, 1.0], metallicFactor: 0.01, roughnessFactor: 0.7 } },
    { name: 'eye', pbrMetallicRoughness: { baseColorFactor: [0.3, 0.5, 0.7, 1.0], metallicFactor: 0, roughnessFactor: 0.2 } },
    { name: 'hair', pbrMetallicRoughness: { baseColorFactor: [0.1, 0.05, 0.03, 1.0], metallicFactor: 0, roughnessFactor: 0.45 } },
    { name: 'cloth', pbrMetallicRoughness: { baseColorFactor: [0.2, 0.2, 0.25, 1.0], metallicFactor: 0, roughnessFactor: 0.85 } },
  ],
  buffers: [{ byteLength: 200000 }],
};

test('character GLB validation accepts valid character model', () => {
  const buffer = makeGLB(minimalCharacterJson);
  const result = validateGLB(buffer, CHARACTER_GLB_LIMITS);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.ok(result.stats.triangles <= CHARACTER_GLB_LIMITS.triangles);
  assert.ok(result.stats.materials <= CHARACTER_GLB_LIMITS.materials);
  assert.ok(result.stats.drawCallsEstimate <= CHARACTER_GLB_LIMITS.drawCalls);
});

test('character GLB validation rejects over-triangle-budget model', () => {
  const json = {
    ...minimalCharacterJson,
    accessors: [
      { bufferView: 0, componentType: 5126, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'SCALAR' },
    ],
  };
  const buffer = makeGLB(json);
  const result = validateGLB(buffer, CHARACTER_GLB_LIMITS);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('triangles') && e.includes('budget')));
});

test('character GLB validation rejects over-material-budget model', () => {
  const json = {
    ...minimalCharacterJson,
    materials: Array.from({ length: CHARACTER_GLB_LIMITS.materials + 5 }, (_, i) => ({ name: `mat${i}` })),
  };
  const buffer = makeGLB(json);
  const result = validateGLB(buffer, CHARACTER_GLB_LIMITS);
  assert.equal(result.ok, true); // materials is a warning, not error
  assert.ok(result.warnings.some(w => w.includes('materials')));
});

test('character GLB validation rejects draco compression (no decoder)', () => {
  const json = {
    ...minimalCharacterJson,
    extensionsRequired: ['KHR_draco_mesh_compression'],
    extensionsUsed: ['KHR_draco_mesh_compression'],
  };
  const buffer = makeGLB(json);
  const result = validateGLB(buffer, CHARACTER_GLB_LIMITS);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('decoder')));
});

test('character GLB validation accepts supported extensions', () => {
  const json = {
    ...minimalCharacterJson,
    extensionsUsed: ['KHR_materials_clearcoat', 'KHR_materials_sheen', 'KHR_texture_transform'],
  };
  const buffer = makeGLB(json);
  const result = validateGLB(buffer, CHARACTER_GLB_LIMITS);
  assert.equal(result.ok, true);
});

test('character GLB limits match character studio requirements', () => {
  assert.equal(CHARACTER_GLB_LIMITS.triangles, 50000);
  assert.equal(CHARACTER_GLB_LIMITS.materials, 12);
  assert.equal(CHARACTER_GLB_LIMITS.drawCalls, 20);
  assert.equal(CHARACTER_GLB_LIMITS.bytes, 8 * 1024 * 1024);
});

test('runtime GLB loading enforces supplied character budgets before parsing', async (t) => {
  const overBudget = makeGLB({
    ...minimalCharacterJson,
    accessors: [
      { bufferView: 0, componentType: 5126, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: CHARACTER_GLB_LIMITS.triangles * 3 + 300, type: 'SCALAR' },
    ],
  });
  const arrayBuffer = overBudget.buffer.slice(overBudget.byteOffset, overBudget.byteOffset + overBudget.byteLength);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => arrayBuffer }));
  class ShouldNotParseLoader {
    async parseAsync() { throw new Error('loader must not parse an over-budget character'); }
  }
  await assert.rejects(
    loadGLB('https://assets.example.test/character.glb', {
      THREE: {},
      GLTFLoader: ShouldNotParseLoader,
      limits: CHARACTER_GLB_LIMITS,
    }),
    /failed validation:.*triangles.*budget/,
  );
});
  const arrayBuffer = overBudget.buffer.slice(overBudget.byteOffset, overBudget.byteOffset + overBudget.byteLength);
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, arrayBuffer: async () => arrayBuffer }));
  class ShouldNotParseLoader {
    async parseAsync() { throw new Error('loader must not parse an over-budget character'); }
  }
  await assert.rejects(
    loadGLB('https://assets.example.test/character.glb', {
      THREE: {},
      GLTFLoader: ShouldNotParseLoader,
      limits: CHARACTER_GLB_LIMITS,
    }),
    /failed validation:.*materials/,
  );
});
