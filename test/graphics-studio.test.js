/**
 * TGG Graphics Studio — inspection, optimization and the real GLB pipeline.
 *
 * The pipeline tests write an actual GLB, optimize it, write it again, validate
 * the bytes and re-import them. No mocked binary payloads.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { formatBytes, inspectObject } from '../src/graphics/inspect.js';
import { applyTextureBudget, mergeByMaterial, optimizeAsset, simplifyGeometry } from '../src/graphics/optimize.js';
import { encodePNG, readPNGSize } from '../scripts/lib/png.mjs';
import {
  LIGHTING_PRESETS,
  MATERIAL_PRESETS,
  PROFILE_BUDGETS,
  applyLightingPreset,
  applyMaterialPreset,
  applyMaterialPresetToRoot,
  applyMaterialPresets,
  budgetReport,
} from '../src/graphics/presets.js';
import { processGLB, processReport, readGLB, writeGLB } from '../src/graphics/pipeline.js';

// GLTFExporter's binary path uses FileReader; Node has Blob but not this API.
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

function signScene({ tiles = 4, segments = 3, materials = 2 } = {}) {
  const group = new THREE.Group();
  group.name = 'Studio Sign';
  const shell = new THREE.MeshStandardMaterial({ name: 'shell', color: '#20262e', metalness: 0.3, roughness: 0.5 });
  const tube = new THREE.MeshStandardMaterial({
    name: 'tube',
    color: '#101418',
    metalness: 0.2,
    roughness: 0.3,
    emissive: '#37e6ff',
    emissiveIntensity: 1.8,
  });
  const palette = [shell, tube];
  for (let index = 0; index < tiles; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.12, segments, segments, segments),
      palette[index % materials],
    );
    mesh.name = `tile-${index}`;
    mesh.position.set((index % 4) * 0.7, Math.floor(index / 4) * 0.7, 0);
    group.add(mesh);
  }
  return group;
}

test('inspection measures meshes, triangles, materials, textures and bounds', () => {
  const group = new THREE.Group();
  group.name = 'Two Boxes';
  const red = new THREE.MeshStandardMaterial({ name: 'red', color: '#ff0000', metalness: 0.4, roughness: 0.2 });
  const blue = new THREE.MeshStandardMaterial({ name: 'blue', color: '#0000ff', transparent: true, opacity: 0.5 });
  const data = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 2, 2);
  data.image.width = 256;
  data.image.height = 128;
  blue.map = data;
  const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), red);
  const second = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 1), blue);
  second.position.x = 1.5;
  group.add(first, second);

  const stats = inspectObject(group, { bytes: 2048, animations: [{ name: 'Spin', duration: 2.5, tracks: [1, 2] }] });

  assert.equal(stats.meshes, 2);
  assert.equal(stats.drawCalls, 2);
  assert.equal(stats.triangles, 24);
  assert.equal(stats.materials.length, 2);
  assert.equal(stats.textures.count, 1);
  assert.equal(stats.textures.maxSize, 256);
  assert.equal(stats.animations[0].name, 'Spin');
  assert.equal(stats.bytes, 2048);
  assert.ok(Math.abs(stats.bounds.size[0] - 3) < 0.001, `bbox width ${stats.bounds.size[0]}`);
  assert.equal(formatBytes(2048), '2.0 kB');
});

test('merging batches static meshes per material without touching the source', () => {
  const group = signScene({ tiles: 8 });
  const before = inspectObject(group);
  const result = mergeByMaterial(group, { name: 'Batched' });

  assert.equal(result.sources, 8);
  assert.equal(result.merged, 2, 'one batch per material');
  const after = inspectObject(result.root);
  assert.equal(after.meshes, 2);
  assert.equal(after.drawCalls, 2);
  assert.ok(Math.abs(after.triangles - before.triangles) < 1, 'merging does not lose triangles');
  assert.equal(group.children.length, 8, 'source group is untouched');
});

test('skinned meshes are kept out of the merge', () => {
  const group = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ name: 'skin' });
  const skinned = new THREE.SkinnedMesh(geometry, material);
  const staticMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  group.add(skinned, staticMesh);

  const result = mergeByMaterial(group);
  assert.equal(result.sources, 1);
  assert.equal(result.skipped, 1);
  assert.equal(result.merged, 1);
});

test('grid simplification collapses coplanar subdivision and keeps the silhouette', () => {
  const plane = new THREE.PlaneGeometry(2, 2, 40, 40);
  const before = plane.index.count / 3;
  const simplified = simplifyGeometry(plane, { cell: 0.1 });
  const after = simplified.index.count / 3;

  assert.ok(after < before * 0.6, `${after} should be well under ${before}`);
  simplified.computeBoundingBox();
  const size = new THREE.Vector3();
  simplified.boundingBox.getSize(size);
  assert.ok(Math.abs(size.x - 2) < 0.25, `width ${size.x}`);
  assert.ok(Math.abs(size.y - 2) < 0.25, `height ${size.y}`);
  assert.equal(simplified.getAttribute('normal').count, simplified.getAttribute('position').count);
});

test('optimizeAsset reports merge and simplify actions with real numbers', () => {
  const group = signScene({ tiles: 12, segments: 4 });
  const before = inspectObject(group);
  const result = optimizeAsset(group, { profile: 'pc', name: 'Sign' });
  const after = inspectObject(result.root);

  assert.ok(result.actions.length >= 2, JSON.stringify(result.actions));
  assert.equal(result.actions[0].id, 'merge-by-material');
  assert.ok(after.drawCalls < before.drawCalls);
  assert.ok(after.triangles <= before.triangles);
  assert.equal(result.profile, 'pc');
  assert.equal(result.before.meshes, 12);
});

test('the mobile profile simplifies harder than the PC profile', () => {
  const pc = optimizeAsset(signScene({ tiles: 12, segments: 4 }), { profile: 'pc' });
  const mobile = optimizeAsset(signScene({ tiles: 12, segments: 4 }), { profile: 'mobile' });
  const pcTriangles = inspectObject(pc.root).triangles;
  const mobileTriangles = inspectObject(mobile.root).triangles;
  assert.ok(mobileTriangles <= pcTriangles, `mobile ${mobileTriangles} vs pc ${pcTriangles}`);
  assert.ok(PROFILE_BUDGETS.mobile.triangles < PROFILE_BUDGETS.pc.triangles);
});

test('a real GLB is optimized, written, validated and re-imported', async () => {
  const source = signScene({ tiles: 16, segments: 4 });
  const sourceBuffer = await writeGLB(source);

  const parsed = await readGLB(sourceBuffer, { name: 'Sign' });
  assert.equal(inspectObject(parsed.scene).meshes, 16, 'the GLB keeps all sixteen tiles');

  const result = await processGLB(sourceBuffer, { name: 'Studio Sign', profile: 'pc' });

  assert.equal(result.ok, true, result.error || result.validation?.errors?.join(' '));
  assert.equal(result.validation.ok, true, result.validation.errors.join(' '));
  assert.equal(result.before.meshes, 16);
  assert.ok(result.after.drawCalls < result.before.drawCalls, `${result.after.drawCalls} vs ${result.before.drawCalls}`);
  assert.ok(result.after.triangles <= result.before.triangles);
  assert.ok(result.diff.triangles.percent >= 0);
  assert.ok(result.after.bytes > 0);
  assert.ok(result.actions.some((action) => action.id === 'merge-by-material'));
  assert.equal(new DataView(result.buffer).getUint32(0, true), 0x46546c67, 'optimized output is a GLB');

  // The re-imported scene is what the studio previews after optimization.
  const reimported = inspectObject(result.optimizedScene);
  assert.equal(reimported.meshes, result.after.meshes);
  assert.equal(reimported.triangles, result.after.triangles);

  const lines = processReport(result);
  assert.match(lines.join('\n'), /draw calls 16 → 2/);
  assert.match(lines.join('\n'), /GLB validation: passed/);
});

test('an unoptimized pass still validates and reports the unchanged numbers', async () => {
  const buffer = await writeGLB(signScene({ tiles: 4 }));
  const result = await processGLB(buffer, { name: 'Raw', profile: 'mobile', optimize: false });
  assert.equal(result.ok, true);
  assert.equal(result.actions.length, 0);
  assert.equal(result.diff.triangles.before, result.diff.triangles.after);
});

test('a corrupt buffer fails with a message instead of throwing', async () => {
  const result = await processGLB(new Uint8Array([1, 2, 3, 4]).buffer, { name: 'Broken' });
  assert.equal(result.ok, false);
  assert.ok(result.error);
});

test('TGG material presets rewrite the PBR surface they claim to', () => {
  const material = new THREE.MeshStandardMaterial({ name: 'shell' });
  const change = applyMaterialPreset(material, 'tgg-neon-sign');

  assert.equal(change.id, 'tgg-neon-sign');
  assert.equal(material.color.getHexString(), '0d1016');
  assert.equal(material.roughness, 0.32);
  assert.equal(material.metalness, 0.35);
  assert.equal(material.emissive.getHexString(), '37e6ff');
  assert.equal(material.emissiveIntensity, 2.4);
  assert.ok(MATERIAL_PRESETS.length >= 6);

  const group = signScene({ tiles: 4 });
  const applied = applyMaterialPresetToRoot(group, 'tgg-brushed-aluminium');
  assert.equal(applied.materials, 2, 'two distinct materials, applied once each');
  assert.equal(applyMaterialPreset(material, 'missing-preset'), null);
});

test('lighting presets add lights, set the background and dispose cleanly', () => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#000000');
  const before = scene.children.length;

  const lighting = applyLightingPreset(scene, 'tgg-neon-forecourt');
  assert.ok(lighting);
  assert.equal(scene.children.length, before + 1);
  assert.equal(lighting.group.children.length, LIGHTING_PRESETS.find((preset) => preset.id === 'tgg-neon-forecourt').lights.length);
  assert.equal(scene.background.getHexString(), '08060c');
  assert.ok(scene.fog?.isFogExp2);

  lighting.dispose();
  assert.equal(scene.children.length, before);
  assert.equal(scene.fog, null);
  assert.equal(scene.background.getHexString(), '000000');
});

test('presets can be applied by material name in one pass', () => {
  const group = signScene({ tiles: 4 });
  const applied = applyMaterialPresets(group, {
    shell: 'tgg-painted-steel',
    tube: 'tgg-neon-sign',
  });
  assert.equal(applied.length, 2);
  const materials = new Map();
  group.traverse((object) => {
    if (object.isMesh) materials.set(object.material.name, object.material);
  });
  assert.equal(materials.get('shell').roughness, 0.68);
  assert.equal(materials.get('tube').emissive.getHexString(), '37e6ff');
  assert.deepEqual(applyMaterialPresets(group, {}), []);
});

test('the pipeline records the material presets it applied', async () => {
  const buffer = await writeGLB(signScene({ tiles: 6 }));
  const result = await processGLB(buffer, {
    name: 'Preset Pass',
    profile: 'pc',
    materialPresets: { shell: 'tgg-painted-steel', tube: 'tgg-neon-sign' },
  });
  assert.equal(result.ok, true);
  const action = result.actions.find((entry) => entry.id === 'material-presets');
  assert.ok(action, JSON.stringify(result.actions));
  assert.match(action.detail, /shell → TGG Painted Steel/);
  assert.equal(result.after.materials.length, 2);
});

test('the shipped showcase GLBs match their report', async () => {
  const dir = new URL('../public/assets/studio/', import.meta.url);
  const report = JSON.parse(await readFile(new URL('studio-monolith-report.json', dir), 'utf8'));
  const sourceBuffer = await readFile(new URL('studio-monolith-source.glb', dir));
  const pcBuffer = await readFile(new URL('studio-monolith-pc.glb', dir));
  const asArrayBuffer = (buffer) => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

  const source = inspectObject((await readGLB(asArrayBuffer(sourceBuffer), { name: 'Source' })).scene);
  const pc = inspectObject((await readGLB(asArrayBuffer(pcBuffer), { name: 'PC' })).scene);

  assert.equal(source.drawCalls, report.source.stats.drawCalls);
  assert.equal(pc.drawCalls, report.profiles.pc.after.drawCalls);
  assert.equal(pc.triangles, report.profiles.pc.after.triangles);
  assert.ok(pc.drawCalls <= 3, `optimized draws ${pc.drawCalls}`);
  assert.ok(pc.triangles < source.triangles);
  assert.equal(report.profiles.pc.actions.some((action) => action.id === 'material-presets'), true);
  assert.equal(report.profiles.mobile.budgets.ok, true);
});

function parseGLB(buffer) {
  assert.equal(buffer.readUInt32LE(0), 0x46546c67, 'GLB magic');
  assert.equal(buffer.readUInt32LE(4), 2, 'GLB version');
  const jsonLength = buffer.readUInt32LE(12);
  assert.equal(buffer.readUInt32LE(16), 0x4e4f534a, 'JSON chunk');
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binHeader = 20 + jsonLength;
  const binLength = buffer.readUInt32LE(binHeader);
  const bin = buffer.subarray(binHeader + 8, binHeader + 8 + binLength);
  return { json, bin };
}

test('the authored textured GLB carries real PNG maps, UVs and material slots', async () => {
  const dir = new URL('../public/assets/studio/', import.meta.url);
  const report = JSON.parse(await readFile(new URL('textured-block-report.json', dir), 'utf8'));
  const buffer = await readFile(new URL('textured-block-source.glb', dir));
  const { json, bin } = parseGLB(buffer);

  assert.equal(json.asset.version, '2.0');
  assert.equal(json.images.length, 3, 'base colour, normal and ORM');
  assert.equal(json.materials.length, 1);
  const material = json.materials[0];
  assert.equal(material.pbrMetallicRoughness.baseColorTexture.index, 0);
  assert.equal(material.normalTexture.index, 1);
  assert.equal(material.pbrMetallicRoughness.metallicRoughnessTexture.index, 2);
  assert.equal(material.occlusionTexture.index, 2, 'ORM shares one image');

  const primitive = json.meshes[0].primitives[0];
  const uvAccessor = json.accessors[primitive.attributes.TEXCOORD_0];
  const positionAccessor = json.accessors[primitive.attributes.POSITION];
  assert.equal(uvAccessor.type, 'VEC2');
  assert.equal(uvAccessor.count, positionAccessor.count, 'every vertex has a UV');
  assert.equal(json.accessors[primitive.indices].count, report.mesh.triangles * 3);

  const images = json.images.map((image) => {
    const view = json.bufferViews[image.bufferView];
    return readPNGSize(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength));
  });
  assert.deepEqual(images, [
    { width: 1024, height: 1024 },
    { width: 512, height: 512 },
    { width: 512, height: 512 },
  ]);
  assert.equal(report.maps[0].bytes > 1000, true, 'base colour is a real encoded PNG');
  assert.equal(buffer.length, report.bytes);
});

test('encodePNG rejects a mismatched pixel buffer and reports dimensions back', () => {
  assert.throws(() => encodePNG({ width: 2, height: 2, pixels: new Uint8Array(4) }), /expected 16 bytes/);
  const png = encodePNG({ width: 3, height: 2, pixels: new Uint8Array(3 * 2 * 4).fill(128) });
  assert.deepEqual(readPNGSize(png), { width: 3, height: 2 });
  assert.equal(readPNGSize(Buffer.from('not a png')), null);
});

test('texture budgeting is a browser step and reports nothing in Node', () => {
  const texture = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 2, 2);
  texture.image = { width: 1024, height: 1024 };
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({ name: 'concrete', map: texture });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);

  assert.deepEqual(applyTextureBudget(mesh, 512), [], 'no canvas in Node, so nothing is claimed');
});

test('budgetReport flags the rows over budget per profile', () => {
  const stats = { triangles: 60000, drawCalls: 22, textures: { maxSize: 1024 }, bytes: 900000 };
  const pc = budgetReport(stats, 'pc');
  const mobile = budgetReport(stats, 'mobile');

  assert.equal(pc.ok, true, JSON.stringify(pc.rows));
  assert.equal(mobile.ok, false);
  const over = mobile.rows.filter((row) => !row.ok).map((row) => row.id);
  assert.deepEqual(over, ['triangles', 'drawCalls', 'texture']);
});
