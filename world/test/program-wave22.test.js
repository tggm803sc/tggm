/**
 * Wave 22 — terrain normal-map generation (W2-48).
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { setupStudio } from '../test-support/studio-harness.js';
import { describeMaterial, makeMaterial, textureDataUrlInfo } from '../src/create/materials.js';
import {
  createTerrain,
  sculptTerrain,
  setTerrainLayerTextures,
  updateTerrainLod,
} from '../src/create/terrain.js';
import {
  TERRAIN_NORMAL_RESOLUTIONS,
  clearTerrainNormalMap,
  encodePngRgba,
  setTerrainNormalMap,
  setTerrainNormalScale,
  terrainNormalDataUrl,
  terrainNormalPixels,
  terrainNormalReport,
} from '../src/create/terrain-normal.js';
import { glbTextureReport } from '../src/assets/glb-texture-limits.js';

const PNG_2X2 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGM4UaHxH4QZYAwAVeQJnSX+ek8AAAAASUVORK5CYII=';

/** Parse the PNG we emit and inflate its scanlines so the test reads pixels. */
function readPng(dataUrl) {
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const chunks = [];
  let offset = 8;
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    assert.equal(bytes.readUInt32BE(offset + 8 + length), crc32(bytes.subarray(offset + 4, offset + 8 + length)));
    chunks.push({ type, data: bytes.subarray(offset + 8, offset + 8 + length) });
    offset += 12 + length;
  }
  const ihdr = chunks.find((chunk) => chunk.type === 'IHDR').data;
  const raw = inflateSync(Buffer.concat(chunks.filter((chunk) => chunk.type === 'IDAT').map((chunk) => chunk.data)));
  return { ihdr, raw, types: chunks.map((chunk) => chunk.type) };
}

function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return (value ^ 0xffffffff) >>> 0;
}

function rampTerrain(slopeX, slopeZ) {
  const mesh = createTerrain({ name: 'Ramp', size: 12, segments: 8, preset: 'flats', amplitude: 0.001 });
  const position = mesh.geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    position.setY(i, position.getX(i) * slopeX + position.getZ(i) * slopeZ);
  }
  position.needsUpdate = true;
  return mesh;
}

function makeTerrain() {
  return createTerrain({ name: 'Normal Hill', size: 12, segments: 24, preset: 'hills', seed: 5 });
}

beforeEach(() => {
  setupStudio();
});

test('flat ground encodes as a neutral tangent-space normal', () => {
  const flat = terrainNormalPixels(rampTerrain(0, 0), { resolution: 64 });
  assert.equal(flat.resolution, 64);
  assert.equal(flat.pixels.length, 64 * 64 * 4);
  assert.deepEqual([...flat.pixels.subarray(0, 4)], [128, 128, 255, 255]);
  assert.deepEqual([...flat.pixels.subarray(-4)], [128, 128, 255, 255]);
});

test('X and Z slopes tilt the encoded normal in the matching channel', () => {
  const alongX = terrainNormalPixels(rampTerrain(1, 0), { resolution: 16 }).pixels;
  assert.ok(alongX[0] < 100, `red carries the -X tilt (got ${alongX[0]})`);
  assert.equal(alongX[1], 128);
  assert.ok(alongX[2] > 200);

  const alongZ = terrainNormalPixels(rampTerrain(0, 1), { resolution: 16 }).pixels;
  assert.equal(alongZ[0], 128);
  assert.ok(alongZ[1] < 100, `green carries the -Z tilt (got ${alongZ[1]})`);
  assert.ok(alongZ[2] > 200);
});

test('the PNG encoder emits a real 8-bit RGBA image', () => {
  const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 128]);
  const png = encodePngRgba(rgba, 2, 2);
  const bytes = Buffer.from(png);
  assert.equal(bytes.readUInt32BE(16), 2, 'IHDR width');
  assert.equal(bytes.readUInt32BE(20), 2, 'IHDR height');
  assert.equal(bytes[24], 8, 'bit depth');
  assert.equal(bytes[25], 6, 'truecolour with alpha');
  const decoded = readPng(`data:image/png;base64,${bytes.toString('base64')}`);
  assert.deepEqual(decoded.types, ['IHDR', 'IDAT', 'IEND']);
  assert.equal(decoded.raw.length, (2 * 4 + 1) * 2, 'two filtered scanlines');
  assert.equal(decoded.raw[0], 0, 'filter type 0');
  assert.deepEqual([...decoded.raw.subarray(1, 9)], [...rgba.subarray(0, 8)]);
});

test('a generated map round-trips through the texture inspector parser', () => {
  const terrain = makeTerrain();
  const baked = terrainNormalPixels(terrain, { resolution: 64 });
  const dataUrl = terrainNormalDataUrl(terrain, { resolution: 64 });
  const info = textureDataUrlInfo(dataUrl);
  assert.equal(info.ok, true);
  assert.equal(info.width, 64);
  assert.equal(info.height, 64);

  const decoded = readPng(dataUrl);
  assert.equal(decoded.raw.length, 64 * (1 + 64 * 4));
  assert.deepEqual([...decoded.raw.subarray(1, 1 + 64 * 4)], [...baked.pixels.subarray(0, 64 * 4)]);
  assert.equal(terrainNormalDataUrl(terrain, { resolution: 64 }), dataUrl, 'generation is deterministic');
  assert.deepEqual(TERRAIN_NORMAL_RESOLUTIONS, [64, 128, 256]);
});

test('baking attaches the map, scales live and reports staleness after an edit', () => {
  const terrain = makeTerrain();
  const before = terrainNormalReport(terrain);
  assert.equal(before.active, false);

  const result = setTerrainNormalMap(terrain, { resolution: 64, strength: 1.5 });
  assert.equal(result.ok, true, result.message);
  assert.match(result.message, /64×64/);
  const dataUrl = terrain.material.userData.textures.normalMap;
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
  assert.equal(terrain.material.normalScale.x, 1.5);
  assert.equal(terrainNormalReport(terrain).active, true);
  assert.equal(terrainNormalReport(terrain).stale, false);

  setTerrainNormalScale(terrain, 2.5);
  assert.equal(terrain.material.normalScale.y, 2.5);
  assert.equal(terrainNormalReport(terrain).strength, 2.5);

  sculptTerrain(terrain, { x: 1, z: 1, radius: 2.5, strength: 0.6, mode: 'raise' });
  assert.equal(terrainNormalReport(terrain).stale, true, 'heights changed since baking');

  const rebaked = setTerrainNormalMap(terrain, { resolution: 128, strength: 2.5 });
  assert.equal(rebaked.ok, true, rebaked.message);
  assert.equal(terrainNormalReport(terrain).resolution, 128);
  assert.equal(terrainNormalReport(terrain).stale, false);
});

test('a reduced display LOD never makes the map look stale', () => {
  const terrain = makeTerrain();
  setTerrainNormalMap(terrain, { resolution: 64, strength: 1 });
  updateTerrainLod(terrain, { distance: 60 });
  assert.ok(terrain.geometry.attributes.position.count < 25 * 25, 'the mesh is displaying a reduced level');
  assert.equal(terrainNormalReport(terrain).stale, false, 'the bake reads the authoritative base geometry');
});

test('the map and its strength persist in the material descriptor', () => {
  const terrain = makeTerrain();
  setTerrainNormalMap(terrain, { resolution: 64, strength: 1.25 });
  setTerrainLayerTextures(terrain, { maps: { low: PNG_2X2, mid: PNG_2X2 } });

  const descriptor = describeMaterial(terrain.material);
  const normalUrl = terrain.material.userData.textures.normalMap;
  assert.equal(descriptor.textures.normalMap, normalUrl);
  assert.equal(descriptor.terrain.normal.resolution, 64);
  assert.equal(descriptor.terrain.normal.strength, 1.25);
  assert.deepEqual(Object.keys(descriptor.terrain.textures).sort(), ['low', 'mid'], 'layer maps keep their own slot');

  const restored = makeMaterial(descriptor);
  assert.equal(restored.userData.terrainNormal.resolution, 64);
  assert.equal(restored.userData.terrainNormal.strength, 1.25);
  assert.equal(restored.normalScale.x, 1.25);
  assert.equal(restored.userData.textures.normalMap, normalUrl);

  const reloaded = makeMaterial(describeMaterial(terrain.material));
  assert.deepEqual(reloaded.userData.terrainNormal, terrain.material.userData.terrainNormal);
});

test('clearing removes the map, its params and resets the scale', () => {
  const terrain = makeTerrain();
  setTerrainNormalMap(terrain, { resolution: 64, strength: 2 });
  const result = clearTerrainNormalMap(terrain);
  assert.equal(result.ok, true);
  assert.equal(terrain.material.userData.terrainNormal, undefined);
  assert.equal(terrain.material.userData.textures.normalMap, undefined);
  assert.equal(terrain.material.normalScale.x, 1);
  assert.equal(terrainNormalReport(terrain).active, false);
  assert.equal(terrainNormalReport(terrain).resolution, null);
  assert.equal(clearTerrainNormalMap(terrain).ok, false);
});

test('the baked normal map is counted by the GLB texture budget', () => {
  const terrain = makeTerrain();
  setTerrainNormalMap(terrain, { resolution: 64, strength: 1 });
  const report = glbTextureReport(terrain, { profile: 'desktop' });
  const entry = report.textures.find((texture) => texture.slot === 'normalMap');
  assert.ok(entry, 'the normal map is part of the export texture set');
  assert.equal(entry.width, 64);
  assert.deepEqual(entry.objects, ['Normal Hill']);
});
