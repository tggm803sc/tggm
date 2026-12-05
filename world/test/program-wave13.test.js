/**
 * Wave 13 — texture atlas export and the physical PBR extensions.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  makeMaterial,
  describeMaterial,
  physicalMaterialFrom,
  updateMaterialFromDesc,
} from '../src/create/materials.js';
import { validateMaterialDescriptor } from '../src/create/material-assets.js';
import {
  TEXTURE_ATLAS_FORMAT,
  TEXTURE_ATLAS_VERSION,
  collectMaterialTextures,
  planTextureAtlas,
  textureAtlasManifest,
} from '../src/create/texture-atlas.js';

/** A PNG header is enough for the dimension reader; no pixels are needed. */
function pngHeader(width, height) {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return `data:image/png;base64,${bytes.toString('base64')}`;
}

function materialWithTextures(textures) {
  const material = makeMaterial({ name: 'Textured', textures });
  return material;
}

function overlaps(a, b) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

test('atlas planner shelves maps deterministically without overlap', () => {
  const maps = [
    { id: 'a', source: pngHeader(512, 512), slots: ['map'], width: 512, height: 512 },
    { id: 'b', source: pngHeader(256, 128), slots: ['normalMap'], width: 256, height: 128 },
    { id: 'c', source: pngHeader(256, 128), slots: ['roughnessMap'], width: 256, height: 128 },
    { id: 'd', source: pngHeader(64, 64), slots: ['aoMap'], width: 64, height: 64 },
  ];
  const plan = planTextureAtlas(maps, { maxSize: 1024, padding: 2 });
  assert.equal(plan.ok, true, plan.errors?.join(' '));
  assert.equal(plan.maps, 4);
  assert.equal(plan.width & (plan.width - 1), 0, 'atlas width is a power of two');
  assert.equal(plan.height & (plan.height - 1), 0, 'atlas height is a power of two');
  assert.ok(plan.width <= 1024 && plan.height <= 1024);
  assert.ok(plan.fill > 0 && plan.fill <= 1);

  for (const placement of plan.placements) {
    const { x, y, width, height } = placement.rect;
    assert.ok(x >= 2 && y >= 2, 'padding is kept on the top and left edges');
    assert.ok(x + width <= plan.width - 2);
    assert.ok(y + height <= plan.height - 2);
    assert.ok(placement.uv.u0 >= 0 && placement.uv.u0 < placement.uv.u1 && placement.uv.u1 <= 1);
    assert.ok(placement.uv.v0 >= 0 && placement.uv.v0 < placement.uv.v1 && placement.uv.v1 <= 1);
  }
  for (let i = 0; i < plan.placements.length; i += 1) {
    for (let j = i + 1; j < plan.placements.length; j += 1) {
      assert.equal(overlaps(plan.placements[i].rect, plan.placements[j].rect), false, 'regions never overlap');
    }
  }

  const again = planTextureAtlas([...maps].reverse(), { maxSize: 1024, padding: 2 });
  assert.deepEqual(
    again.placements.map((p) => [p.id, p.rect]),
    plan.placements.map((p) => [p.id, p.rect]),
    'input order does not change the packed result',
  );
});

test('atlas planner refuses empty sets and maps wider than the limit', () => {
  const empty = planTextureAtlas([]);
  assert.equal(empty.ok, false);
  assert.match(empty.errors[0], /No texture maps/);

  const tooWide = planTextureAtlas([{ id: 'huge', width: 2048, height: 16, slots: ['map'] }], { maxSize: 1024 });
  assert.equal(tooWide.ok, false);
  assert.match(tooWide.errors[0], /2048px wide/);
});

test('texture collection dedupes shared maps and reports unreadable ones', () => {
  const shared = pngHeader(128, 128);
  const colour = materialWithTextures({ map: shared, aoMap: shared });
  const normal = materialWithTextures({ normalMap: pngHeader(64, 32) });
  const broken = materialWithTextures({ roughnessMap: 'data:image/png;base64,AAAA' });
  const collected = collectMaterialTextures([colour, normal, broken]);

  assert.equal(collected.maps.length, 2);
  const packedShared = collected.maps.find((map) => map.source === shared);
  assert.deepEqual(packedShared.slots, ['map', 'aoMap'], 'one image serves both slots');
  assert.equal(collected.skipped.length, 1);
  assert.match(collected.skipped[0].reason, /dimensions/i);
});

test('atlas manifest describes every map in the plan', () => {
  const maps = [
    { id: 'a', source: 'data:image/png;base64,AAAA', slots: ['map'], width: 128, height: 256 },
    { id: 'b', source: 'data:image/png;base64,BBBB', slots: ['normalMap'], width: 64, height: 64 },
  ];
  const plan = planTextureAtlas(maps, { maxSize: 512 });
  const manifest = textureAtlasManifest(plan, { name: 'Crate atlas', createdAt: '2026-01-01T00:00:00.000Z' });
  assert.equal(manifest.format, TEXTURE_ATLAS_FORMAT);
  assert.equal(manifest.version, TEXTURE_ATLAS_VERSION);
  assert.equal(manifest.name, 'Crate atlas');
  assert.equal(manifest.flipY, true);
  assert.equal(manifest.width, plan.width);
  assert.equal(manifest.maps.length, 2);
  assert.deepEqual(manifest.maps[0].slots, ['map']);
  assert.deepEqual(manifest.maps[0].rect, plan.placements[0].rect);
  assert.equal(textureAtlasManifest({ ok: false }), null);
});

test('physical descriptors build a MeshPhysicalMaterial and round-trip', () => {
  const plain = makeMaterial({ color: '#334455' });
  assert.equal(plain.type, 'MeshStandardMaterial');

  const material = makeMaterial({
    name: 'Brushed Anodised',
    color: '#8899aa',
    roughness: 0.3,
    metalness: 0.8,
    anisotropy: 0.7,
    anisotropyRotation: 0.9,
    clearcoat: 0.6,
    clearcoatRoughness: 0.15,
    transmission: 0.4,
    thickness: 0.8,
    ior: 1.33,
  });
  assert.equal(material.isMeshPhysicalMaterial, true);
  assert.equal(material.type, 'MeshPhysicalMaterial');
  assert.equal(material.clearcoat, 0.6);
  assert.equal(material.transmission, 0.4);
  assert.equal(material.ior, 1.33);

  const described = describeMaterial(material);
  assert.equal(described.clearcoat, 0.6);
  assert.equal(described.anisotropy, 0.7);
  assert.equal(described.thickness, 0.8);
  const restored = makeMaterial(described);
  assert.deepEqual(describeMaterial(restored), described);
});

test('promoting a standard material keeps its look and can be edited in place', () => {
  const source = makeMaterial({ name: 'Crate', color: '#8b6b4a', roughness: 0.58, metalness: 0.1 });
  source.userData.textures = { map: 'data:image/png;base64,AAAA' };
  const texture = new THREE.Texture();
  source.map = texture;

  const promoted = physicalMaterialFrom(source);
  assert.notEqual(promoted, source);
  assert.equal(promoted.isMeshPhysicalMaterial, true);
  assert.equal(promoted.name, 'Crate');
  assert.equal(promoted.color.getHexString(), '8b6b4a');
  assert.equal(promoted.roughness, 0.58);
  assert.equal(promoted.metalness, 0.1);
  assert.equal(promoted.map, texture, 'the existing texture is reused, not reloaded');
  assert.equal(promoted.userData.textures.map, 'data:image/png;base64,AAAA');

  assert.equal(physicalMaterialFrom(promoted), promoted, 'an already physical material is returned as-is');
  assert.equal(physicalMaterialFrom(null), null);

  updateMaterialFromDesc(promoted, { clearcoat: 0.85, transmission: 0.25, anisotropy: 0.4 });
  assert.equal(promoted.clearcoat, 0.85);
  assert.equal(promoted.transmission, 0.25);
  assert.equal(promoted.anisotropy, 0.4);

  const standard = makeMaterial({ color: '#ffffff' });
  updateMaterialFromDesc(standard, { clearcoat: 0.5 });
  assert.equal(standard.isMeshPhysicalMaterial, undefined, 'a plain standard material is untouched');
});

test('physical extensions are range-checked in material descriptors', () => {
  const base = { kind: 'standard', color: '#ffffff', roughness: 0.5, metalness: 0.1 };
  assert.equal(validateMaterialDescriptor({ ...base, clearcoat: 0.8, anisotropy: 0.2, transmission: 0.6 }).ok, true);
  for (const patch of [
    { clearcoat: 1.4 },
    { transmission: -0.1 },
    { ior: 3 },
    { thickness: 12 },
    { anisotropyRotation: 7 },
    { clearcoat: 'high' },
  ]) {
    const check = validateMaterialDescriptor({ ...base, ...patch });
    assert.equal(check.ok, false, `${JSON.stringify(patch)} must be rejected`);
    assert.match(check.errors.join(' '), /must be a number between/);
  }
});
