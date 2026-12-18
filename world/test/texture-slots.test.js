/**
 * W2-02…W2-05 — material asset versions, texture slot validation, texture size
 * guard and texture memory report.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  TEXTURE_LIMITS,
  textureDataUrlInfo,
  textureMemoryReport,
  validateTextureDataUrl,
  validateTextureSlots,
} from '../src/create/materials.js';
import { createMaterialAsset, validateMaterialAsset } from '../src/create/material-assets.js';

/** Minimal PNG header: real IHDR dimensions, no pixel data. */
function pngDataUrl(width, height) {
  const bytes = Buffer.alloc(29);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

test('texture data URLs report encoded size and PNG dimensions', () => {
  const info = textureDataUrlInfo(pngDataUrl(512, 256));
  assert.equal(info.ok, true);
  assert.equal(info.mime, 'image/png');
  assert.equal(info.width, 512);
  assert.equal(info.height, 256);
  assert.ok(info.bytes >= 29);
  assert.equal(textureDataUrlInfo('https://example.com/map.png').ok, false);
  assert.equal(textureDataUrlInfo('data:image/png;base64,').ok, false);
});

test('texture slot validation names unknown slots and bad values', () => {
  const check = validateTextureSlots({
    map: pngDataUrl(512, 512),
    bumpMap: pngDataUrl(64, 64),
    normalMap: 'not-an-image',
  });
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /Unknown texture slot “bumpMap”/);
  assert.match(check.errors.join(' '), /Texture “normalMap” must be an image data URL/);
  assert.equal(check.slots.length, 1);
  assert.equal(check.slots[0].slot, 'map');
});

test('texture size guard rejects oversized images and warns on large ones', () => {
  const tooBig = validateTextureSlots({ map: pngDataUrl(5000, 32) });
  assert.equal(tooBig.ok, false);
  assert.match(tooBig.errors[0], new RegExp(`limit is ${TEXTURE_LIMITS.maxDimension}px`));

  const large = validateTextureSlots({ map: pngDataUrl(3000, 3000) });
  assert.equal(large.ok, true);
  assert.match(large.warnings[0], /comfort size/);

  const budget = validateTextureDataUrl(pngDataUrl(64, 64), 'map', { ...TEXTURE_LIMITS, maxEncodedBytes: 16 });
  assert.equal(budget.ok, false);
  assert.match(budget.errors[0], /the limit is/);
});

test('texture memory report totals encoded and estimated bytes', () => {
  const map = pngDataUrl(1024, 512);
  const normal = pngDataUrl(256, 256);
  const report = textureMemoryReport({ map, normalMap: normal, roughnessMap: 'ignored' });
  assert.equal(report.count, 2);
  assert.equal(report.unknownDimensions, 0);
  assert.equal(report.slots[0].estimatedBytes, Math.ceil(1024 * 512 * 4 * (4 / 3)));
  const infoMap = textureDataUrlInfo(map);
  const infoNormal = textureDataUrlInfo(normal);
  assert.equal(report.totalEncodedBytes, infoMap.bytes + infoNormal.bytes);
  assert.equal(report.totalEstimatedBytes, report.slots[0].estimatedBytes + report.slots[1].estimatedBytes);
});

test('material assets carry a version and enforce the texture guard', () => {
  const built = createMaterialAsset({
    name: 'Versioned Steel',
    material: new THREE.MeshStandardMaterial({ color: '#123456', roughness: 0.4, metalness: 0.6 }),
  });
  assert.equal(built.ok, true, built.message);
  assert.equal(built.payload.version, 1);
  assert.equal(validateMaterialAsset(built.payload).ok, true);

  const future = validateMaterialAsset({ ...built.payload, version: 2 });
  assert.equal(future.ok, false);
  assert.match(future.errors[0], /supports version 1/);

  const unsigned = validateMaterialAsset({ ...built.payload, version: 0 });
  assert.equal(unsigned.ok, false);
  assert.match(unsigned.errors[0], /Unsupported material asset version/);

  const oversized = validateMaterialAsset({
    ...built.payload,
    material: { ...built.payload.material, textures: { map: pngDataUrl(9000, 9000) } },
  });
  assert.equal(oversized.ok, false);
  assert.match(oversized.errors[0], /limit is 4096px/);
});
