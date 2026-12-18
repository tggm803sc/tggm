/**
 * TGG Graphics Studio → TGG World handoff.
 *
 * These tests build real packages from real GLB bytes: two exported LOD chains,
 * the immutable source and the optimized export. Every failure the delivery
 * contract cares about is provoked deliberately — a flipped byte, a missing
 * texture, a corrupt manifest, a reused version, a wrong digest, an unsupported
 * profile — and the package has to land in `rejected` with a reason.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { buildLODChain } from '../src/graphics/lod.js';
import { exportLODChain, writeGLB } from '../src/graphics/pipeline.js';
import { encodePNG } from '../scripts/lib/png.mjs';
import { buildTexturedGLB } from '../scripts/lib/glb.mjs';
import {
  HANDOFF_FORMAT,
  HandoffHistory,
  assetKey,
  buildPackage,
  compareVersions,
  importPackage,
  pngSize,
  readGLBSummary,
  serialisePackage,
  sha256Hex,
  transitionState,
  validatePackage,
} from '../src/graphics/handoff.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      });
    }
  };
}

function scene({ panels = 2, segments = 16 } = {}) {
  const group = new THREE.Group();
  group.name = 'Handoff Panel';
  const material = new THREE.MeshStandardMaterial({ name: 'concrete', color: '#8b8578', roughness: 0.8 });
  for (let index = 0; index < panels; index += 1) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, segments, segments), material);
    mesh.name = `panel-${index}`;
    mesh.position.x = index * 2.2;
    group.add(mesh);
  }
  return group;
}

/** A genuinely textured single-mesh GLB with one embedded PNG. */
function texturedGLB() {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4);
  const png = encodePNG({ width: 4, height: 4, pixels: new Uint8Array(4 * 4 * 4).fill(180) });
  const positions = geometry.getAttribute('position').array;
  const normals = geometry.getAttribute('normal').array;
  const uvs = geometry.getAttribute('uv').array;
  const indices = geometry.index.array;
  return buildTexturedGLB({
    name: 'Handoff textured cube',
    positions,
    normals,
    uvs,
    indices: indices instanceof Uint32Array ? indices : new Uint16Array(indices),
    images: [png],
    textures: [{ source: 0 }],
    material: {
      name: 'handoff concrete',
      pbrMetallicRoughness: { baseColorTexture: { index: 0, texCoord: 0 }, metallicFactor: 0.1, roughnessFactor: 0.7 },
      normalTexture: { index: 0, texCoord: 0 },
    },
  });
}

async function buildTestPackage({ assetId = 'tgg.handoff.test', version = '1.0.0', targetProfile = 'pc', history = null, source = null, chainsOnly = null } = {}) {
  const sourceBuffer = source || (await writeGLB(scene()));
  const optimizedBuffer = await writeGLB(scene({ panels: 1, segments: 8 }));
  const chains = chainsOnly || {
    pc: await exportLODChain(buildLODChain(scene({ panels: 1, segments: 12 }), { profile: 'pc', name: 'Handoff' })),
    android: await exportLODChain(buildLODChain(scene({ panels: 1, segments: 12 }), { profile: 'android', name: 'Handoff' })),
  };
  const pkg = await buildPackage({
    assetId,
    version,
    name: 'Handoff panel',
    createdAt: '2026-11-28T12:00:00.000Z',
    targetProfile,
    source: { buffer: sourceBuffer },
    optimized: { buffer: optimizedBuffer },
    chains,
    history,
  });
  return { pkg, sourceBuffer, optimizedBuffer };
}

const bufferOf = (file) => (file.buffer instanceof Uint8Array ? file.buffer : new Uint8Array(file.buffer));

test('a package carries the source, the optimized export, both chains and the material metadata', async () => {
  const { pkg } = await buildTestPackage();
  assert.equal(pkg.ok, true);
  assert.equal(pkg.state, 'draft');

  const roles = pkg.files.map((file) => file.role);
  assert.equal(roles.filter((role) => role === 'source').length, 1);
  assert.equal(roles.filter((role) => role === 'optimized').length, 1);
  assert.equal(roles.filter((role) => role === 'lod').length, 4 + 3, 'four PC levels and three Android levels');

  const manifest = pkg.manifest;
  assert.equal(manifest.format, HANDOFF_FORMAT);
  assert.equal(manifest.assetId, 'tgg.handoff.test');
  assert.equal(manifest.version, '1.0.0');
  assert.equal(manifest.createdAt, '2026-11-28T12:00:00.000Z');
  assert.equal(manifest.targetProfile, 'pc');
  assert.match(manifest.source.sha256, /^[a-f0-9]{64}$/);
  assert.match(manifest.optimized.sha256, /^[a-f0-9]{64}$/);
  assert.ok(manifest.source.triangles > 0);
  assert.ok(manifest.optimized.triangles > 0);
  assert.equal(manifest.lod.pc.length, 4);
  assert.equal(manifest.lod.android.length, 3);
  assert.deepEqual(manifest.lod.pc.map((level) => level.distance), [0, 14, 32, 70]);
  assert.deepEqual(manifest.lod.android.map((level) => level.distance), [0, 9, 22]);
  assert.ok(manifest.lod.pc.every((level) => /^[a-f0-9]{64}$/.test(level.sha256)));
  assert.equal(manifest.totals.files, pkg.files.length);
  assert.equal(manifest.materials.length, 1);
});

test('every packaged file validates against its manifest digest before the package is ready', async () => {
  const { pkg } = await buildTestPackage();
  const validation = await validatePackage(pkg);

  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
  assert.equal(validation.state, 'ready');
  const ids = validation.checks.map((check) => check.id);
  for (const id of ['manifest_fields', 'manifest_format', 'profile_supported', 'file_digests', 'source_digest', 'glb_headers', 'lod_chains', 'lod_order']) {
    assert.ok(ids.includes(id), `missing check ${id}`);
  }
  assert.ok(validation.checks.every((check) => check.ok), JSON.stringify(validation.checks.filter((check) => !check.ok)));
});

test('a single flipped byte is rejected, and the mismatch names the file', async () => {
  const { pkg } = await buildTestPackage();
  const lodFile = pkg.files.find((file) => file.role === 'lod');
  const bytes = bufferOf(lodFile).slice();
  bytes[Math.floor(bytes.length / 2)] ^= 0xff;
  lodFile.buffer = bytes;

  const validation = await validatePackage(pkg);
  assert.equal(validation.ok, false);
  assert.equal(validation.state, 'rejected');
  const mismatch = validation.errors.find((error) => error.id === 'checksum_mismatch');
  assert.ok(mismatch, JSON.stringify(validation.errors));
  assert.match(mismatch.message, new RegExp(lodFile.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('materials that reference textures with none packaged are rejected', async () => {
  const { pkg } = await buildTestPackage({ source: texturedGLB(), assetId: 'tgg.handoff.textured' });
  assert.equal(pkg.manifest.textures.length, 1, 'the source carries one PNG');
  assert.equal(pkg.files.filter((file) => file.role === 'texture').length, 1);

  const ready = await validatePackage(pkg);
  assert.equal(ready.ok, true, JSON.stringify(ready.errors));

  // Drop the texture the manifest and the materials rely on.
  pkg.files = pkg.files.filter((file) => file.role !== 'texture');
  pkg.manifest.textures = [];
  pkg.manifest.files = pkg.manifest.files.filter((entry) => !entry.path.startsWith('textures/'));

  const validation = await validatePackage(pkg);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.id === 'materials_reference_textures'), JSON.stringify(validation.errors));
});

test('an invalid or incomplete manifest is rejected without touching the files', async () => {
  const { pkg } = await buildTestPackage();
  const wrongFormat = { ...pkg, manifest: { ...pkg.manifest, format: 'tgg.asset.handoff.v0' } };
  const formatCheck = await validatePackage(wrongFormat);
  assert.equal(formatCheck.ok, false);
  assert.ok(formatCheck.errors.some((error) => error.id === 'manifest_format'));

  const missingId = { ...pkg, manifest: { ...pkg.manifest, assetId: '' } };
  const fieldCheck = await validatePackage(missingId);
  assert.equal(fieldCheck.ok, false);
  assert.ok(fieldCheck.errors.some((error) => error.id === 'manifest_fields'));

  const noManifest = await validatePackage({ files: pkg.files });
  assert.equal(noManifest.ok, false);
  assert.equal(noManifest.errors[0].id, 'manifest_present');
});

test('a reused asset id and version is refused rather than overwritten', async () => {
  const { pkg } = await buildTestPackage();
  const manifestSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(pkg.manifest)));
  const history = new HandoffHistory({ records: [] });
  history.record({
    assetId: pkg.manifest.assetId,
    version: pkg.manifest.version,
    manifestSha256,
    sourceSha256: pkg.manifest.source.sha256,
    state: 'ready',
  });

  const duplicate = await buildTestPackage({ history });
  assert.equal(duplicate.pkg.ok, false);
  assert.equal(duplicate.pkg.state, 'rejected');
  assert.ok(duplicate.pkg.errors.some((error) => error.id === 'duplicate_asset_version'));

  const validation = await validatePackage(pkg, { history });
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.id === 'delivery_history'));

  assert.equal(history.nextVersion('tgg.handoff.test'), '1.0.1');
});

test('a manifest digest that disagrees with the file is rejected', async () => {
  const { pkg } = await buildTestPackage();
  pkg.manifest.source.sha256 = 'f'.repeat(64);
  const entry = pkg.manifest.files.find((file) => file.path === 'source.glb');
  entry.sha256 = 'f'.repeat(64);

  const validation = await validatePackage(pkg);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.id === 'checksum_mismatch'));
});

test('an unsupported target profile is rejected', async () => {
  const { pkg } = await buildTestPackage({ targetProfile: 'console-8k' });
  const validation = await validatePackage(pkg);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.id === 'profile_supported'));

  const mobile = await buildTestPackage({ targetProfile: 'mobile' });
  assert.equal(mobile.pkg.manifest.targetProfile, 'android', 'mobile is the Android budget under another name');
  assert.equal((await validatePackage(mobile.pkg)).ok, true);
});

test('a package with only one LOD chain is rejected', async () => {
  const chains = { pc: await exportLODChain(buildLODChain(scene({ panels: 1, segments: 12 }), { profile: 'pc' })) };
  const { pkg } = await buildTestPackage({ chainsOnly: chains });
  const validation = await validatePackage(pkg);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some((error) => error.id === 'lod_chains' && /android/.test(error.message)));
});

test('the lifecycle only permits the declared moves', () => {
  assert.equal(transitionState('draft', 'validating'), 'validating');
  assert.equal(transitionState('validating', 'ready'), 'ready');
  assert.equal(transitionState('ready', 'imported'), 'imported');
  assert.throws(() => transitionState('draft', 'imported'), /draft → imported/);
  assert.throws(() => transitionState('imported', 'ready'), /imported → ready/);
  assert.throws(() => transitionState('rejected', 'ready'), /rejected → ready/);
  assert.throws(() => transitionState('ready', 'published'), /unknown handoff state/);
});

test('a delivered package re-imports, verifies and is recorded exactly once', async () => {
  const { pkg } = await buildTestPackage({ assetId: 'tgg.handoff.delivery' });
  const ready = await validatePackage(pkg);
  assert.equal(ready.ok, true, JSON.stringify(ready.errors));

  const text = serialisePackage(pkg);
  const history = new HandoffHistory({ records: [] });
  const first = await importPackage(text, { history });

  assert.equal(first.ok, true, JSON.stringify(first.errors));
  assert.equal(first.state, 'imported');
  assert.equal(first.record.assetId, 'tgg.handoff.delivery');
  assert.equal(first.record.state, 'imported');
  assert.equal(history.list().length, 1);
  assert.match(first.record.manifestSha256, /^[a-f0-9]{64}$/);

  const second = await importPackage(text, { history });
  assert.equal(second.ok, true, 're-importing the same bytes is idempotent');
  assert.equal(second.alreadyImported, true);
  assert.equal(history.list().length, 1, 'one delivery, one record');
});

test('different bytes under a delivered id and version are refused as a conflict', async () => {
  const { pkg } = await buildTestPackage({ assetId: 'tgg.handoff.conflict' });
  const text = serialisePackage(pkg);
  const history = new HandoffHistory({ records: [] });
  const first = await importPackage(text, { history });
  assert.equal(first.ok, true, JSON.stringify(first.errors));

  const altered = JSON.parse(text);
  altered.manifest.optimized.sha256 = 'e'.repeat(64);
  const conflict = await importPackage(JSON.stringify(altered), { history });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.state, 'rejected');
  // The digest no longer matches the file either, so it fails validation first.
  assert.ok(conflict.errors.length > 0);

  // A structurally identical package with a changed manifest and matching bytes is a conflict.
  const repackaged = JSON.parse(text);
  repackaged.manifest.name = 'Renamed';
  const nameConflict = await importPackage(JSON.stringify(repackaged), { history });
  assert.equal(nameConflict.ok, false);
  assert.ok(nameConflict.errors.some((error) => error.id === 'delivery_conflict'), JSON.stringify(nameConflict.errors));
});

test('a package that cannot be parsed is rejected with an error, not a crash', async () => {
  const broken = await importPackage('{ not json', { history: null });
  assert.equal(broken.ok, false);
  assert.equal(broken.state, 'rejected');
  assert.equal(broken.errors[0].id, 'package_json');

  const empty = await importPackage(JSON.stringify({ files: [] }), { history: null });
  assert.equal(empty.ok, false);
  assert.equal(empty.errors[0].id, 'package_manifest');
});

test('a textured source packages its PNG with real dimensions and a matching digest', async () => {
  const source = texturedGLB();
  const { pkg } = await buildTestPackage({ source, assetId: 'tgg.handoff.textures' });
  const texture = pkg.files.find((file) => file.role === 'texture');
  assert.ok(texture, 'a texture file is packaged');
  assert.equal(texture.width, 4);
  assert.equal(texture.height, 4);
  assert.equal(texture.bytes, pngSize(bufferOf(texture)) && bufferOf(texture).length);
  assert.match(texture.sha256, /^[a-f0-9]{64}$/);
  assert.equal(pkg.manifest.textures[0].sha256, texture.sha256);
  assert.equal(pkg.manifest.textures[0].bytes, texture.bytes);
  assert.equal(pkg.manifest.materials[0].slots.baseColor, 0);

  const validation = await validatePackage(pkg);
  assert.equal(validation.ok, true, JSON.stringify(validation.errors));
});

test('the shipped studio assets describe themselves from their bytes', async () => {
  const dir = new URL('../public/assets/studio/', import.meta.url);
  const textured = new Uint8Array(await readFile(new URL('textured-block-source.glb', dir)));
  const monolith = new Uint8Array(await readFile(new URL('studio-monolith-source.glb', dir)));

  const texturedSummary = readGLBSummary(textured);
  assert.equal(texturedSummary.ok, true, texturedSummary.error);
  assert.equal(texturedSummary.triangles, 3168);
  assert.deepEqual(
    texturedSummary.images.map((image) => [image.width, image.height]),
    [[1024, 1024], [512, 512], [512, 512]],
  );
  assert.deepEqual(texturedSummary.materials[0].slots, { baseColor: 0, metallicRoughness: 2, normal: 1, occlusion: 2 });

  const monolithSummary = readGLBSummary(monolith);
  assert.equal(monolithSummary.ok, true, monolithSummary.error);
  assert.equal(monolithSummary.triangles, 20256);
  assert.equal(monolithSummary.images.length, 0);

  assert.equal(compareVersions('1.0.1', '1.0.2'), -1);
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1);
  assert.equal(assetKey('a', '1.0.0'), 'a@1.0.0');
});
