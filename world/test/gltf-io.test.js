/**
 * Real GLB round-trip coverage: export Three.js geometry through the production
 * builder, write and read an actual .glb file, validate it, then import it with
 * the production GLB loader. No mocked binary payloads.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { setupStudio } from '../test-support/studio-harness.js';
import { buildObjectGLB, formatExportReport, parseGLTFAsset } from '../src/assets/io.js';
import { applyShaderAsset, createShaderGraphAsset, starterGraph } from '../src/vfx/shader-graph.js';
import {
  formatValidation,
  validateGLBBuffer,
  validateGLTF,
  validateObject3D,
} from '../src/assets/validate.js';

// GLTFExporter's binary path uses FileReader; Node 26 has Blob but not this API.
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

let studio;

beforeEach(() => {
  studio = setupStudio();
});

function roundTripMesh() {
  const group = new THREE.Group();
  group.name = 'Round Trip Set';
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.8, 0.5),
    new THREE.MeshStandardMaterial({
      color: '#e6b34a',
      roughness: 0.36,
      metalness: 0.72,
      emissive: '#120800',
      emissiveIntensity: 0.4,
    }),
  );
  mesh.name = 'Round Trip Box';
  mesh.position.set(0.25, 0.4, -0.2);
  group.add(mesh);
  return { group, mesh };
}

test('a real GLB is written, validated, read and re-imported with its material', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'tgg-phase2-'));
  const filename = path.join(tmp, 'round-trip.glb');
  try {
    const { group } = roundTripMesh();
    const built = await buildObjectGLB({ objects: group });
    assert.equal(built.ok, true, built.message);
    assert.ok(built.data instanceof ArrayBuffer);
    assert.equal(new DataView(built.data).getUint32(0, true), 0x46546c67);
    assert.equal(built.validation.ok, true, built.validation.errors.join(' '));
    assert.equal(built.validation.stats.version, '2.0');
    assert.equal(built.validation.stats.meshes, 1);

    await writeFile(filename, Buffer.from(built.data));
    const disk = await readFile(filename);
    const diskBuffer = disk.buffer.slice(disk.byteOffset, disk.byteOffset + disk.byteLength);
    assert.equal((await stat(filename)).size, built.data.byteLength);

    const diskValidation = validateGLBBuffer(diskBuffer);
    assert.equal(diskValidation.ok, true, diskValidation.errors.join(' '));
    assert.match(formatValidation(diskValidation), /1 mesh · 24 verts/);

    const imported = await parseGLTFAsset(diskBuffer, { name: 'round-trip.glb', attach: false });
    assert.equal(imported.ok, true, imported.message);
    assert.equal(imported.meshes, 1);
    assert.equal(imported.objectValidation.ok, true);

    let importedMesh = null;
    imported.root.traverse((node) => {
      if (node.isMesh) importedMesh = node;
    });
    assert.ok(importedMesh);
    assert.equal(importedMesh.geometry.attributes.position.count, 24);
    assert.ok(importedMesh.material.isMeshStandardMaterial);
    assert.equal(importedMesh.material.metalness, 0.72);
    assert.ok(Math.abs(importedMesh.material.roughness - 0.36) < 1e-6);
    assert.equal(importedMesh.material.emissiveIntensity, 0.4);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('shader-graph materials export as PBR fallbacks with a warning and re-import', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'tgg-wp2-'));
  const filename = path.join(tmp, 'shader-fallback.glb');
  try {
    const group = new THREE.Group();
    group.name = 'Shader Export Set';
    const shaderMeshes = [
      { name: 'Neon Export Prop', color: '#ff0044', shape: new THREE.BoxGeometry(0.8, 0.8, 0.8) },
      { name: 'Cyan Export Prop', color: '#00ccff', shape: new THREE.SphereGeometry(0.5, 12, 8) },
    ].map(({ name, color, shape }) => {
      const graph = starterGraph(`${name} Graph`);
      graph.nodes.find((node) => node.type === 'color').params.color = color;
      const mesh = new THREE.Mesh(shape, new THREE.MeshStandardMaterial());
      mesh.name = name;
      const applied = applyShaderAsset(mesh, createShaderGraphAsset(graph).payload);
      assert.equal(applied.ok, true, applied.message);
      assert.equal(mesh.material.isShaderMaterial, true);
      group.add(mesh);
      return mesh;
    });
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    plain.name = 'Plain Export Prop';
    plain.rotation.x = -Math.PI / 2;
    group.add(plain);
    const liveMaterials = shaderMeshes.map((mesh) => mesh.material);

    const built = await buildObjectGLB({ objects: group });
    assert.equal(built.ok, true, built.message);
    assert.equal(built.warnings.length, 2);
    assert.match(built.warnings[0], /Neon Export Prop/);
    assert.match(built.warnings[0], /Neon Export Prop Graph/);
    assert.match(built.warnings[0], /PBR fallback/);
    assert.match(built.warnings[0], /#ff0044/);
    assert.match(built.warnings[1], /#00ccff/);
    assert.equal(built.materialReport.shaderFallbacks.length, 2);
    assert.deepEqual(
      built.materialReport.shaderFallbacks.map((entry) => entry.object),
      ['Neon Export Prop', 'Cyan Export Prop'],
    );
    assert.match(formatExportReport(built), /PBR fallback/);
    assert.equal(built.validation.stats.meshes, 3, 'shader meshes are exported, not hidden');
    shaderMeshes.forEach((mesh, index) => {
      assert.equal(mesh.material, liveMaterials[index], 'the live shader material is restored');
      assert.equal(mesh.material.isShaderMaterial, true);
    });

    await writeFile(filename, Buffer.from(built.data));
    const disk = await readFile(filename);
    const diskBuffer = disk.buffer.slice(disk.byteOffset, disk.byteOffset + disk.byteLength);
    assert.equal(validateGLBBuffer(diskBuffer).ok, true);
    const imported = await parseGLTFAsset(diskBuffer, { name: 'shader-fallback.glb', attach: false });
    assert.equal(imported.ok, true, imported.message);
    assert.equal(imported.meshes, 3);

    const importedMeshes = [];
    imported.root.traverse((node) => {
      if (node.isMesh) importedMeshes.push(node);
    });
    assert.equal(importedMeshes.length, 3);
    const importedByColor = new Map(importedMeshes.map((mesh) => [mesh.material.color.getHexString(), mesh]));
    ['ff0044', '00ccff'].forEach((color) => {
      const mesh = importedByColor.get(color);
      assert.ok(mesh, `fallback ${color} re-imported`);
      assert.equal(mesh.material.isMeshStandardMaterial, true);
      assert.equal(mesh.material.roughness, 0.5);
      assert.equal(mesh.material.metalness, 0.1);
    });
    assert.ok(importedByColor.get('ffffff'), 'the untouched PBR material also re-imports');
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('skipped custom shader meshes and points are reported instead of silently omitted', async () => {
  const group = new THREE.Group();
  group.name = 'Skip Report Set';
  const plain = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
  plain.name = 'Plain Skip Test';
  group.add(plain);
  const customShader = new THREE.ShaderMaterial({
    name: 'Legacy Shader',
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  });
  const shaderMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), customShader);
  shaderMesh.name = 'Legacy Shader Mesh';
  group.add(shaderMesh);
  const pointGeometry = new THREE.BufferGeometry();
  pointGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  const points = new THREE.Points(pointGeometry, new THREE.PointsMaterial({ size: 0.1 }));
  points.name = 'Skipped Points';
  group.add(points);

  const built = await buildObjectGLB({ objects: group });
  assert.equal(built.ok, true, built.message);
  assert.equal(built.materialReport.shaderFallbacks.length, 0);
  assert.equal(built.materialReport.skipped.shaderMeshes.length, 1);
  assert.equal(built.materialReport.skipped.points.length, 1);
  assert.equal(built.materialReport.skipped.shaderMeshes[0].object, 'Legacy Shader Mesh');
  assert.equal(built.materialReport.skipped.points[0].object, 'Skipped Points');
  assert.equal(built.warnings.length, 2);
  assert.match(built.warnings[0], /Legacy Shader Mesh/);
  assert.match(built.warnings[0], /custom shader “Legacy Shader”/);
  assert.match(built.warnings[0], /skipped from GLB export/);
  assert.match(built.warnings[1], /Skipped Points/);
  assert.match(built.warnings[1], /point geometry is not exported/);
  assert.equal(built.validation.stats.meshes, 1, 'only the plain mesh is exported');

  assert.equal(shaderMesh.material, customShader, 'the custom shader material is restored');
  assert.equal(shaderMesh.visible, true);
  assert.equal(points.visible, true);
});

test('a failed GLB export restores swapped materials and hidden objects', async () => {
  const group = new THREE.Group();
  const graph = starterGraph('Failure Restore Graph');
  graph.nodes.find((node) => node.type === 'color').params.color = '#22ccff';
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial());
  mesh.name = 'Failure Graph Mesh';
  const applied = applyShaderAsset(mesh, createShaderGraphAsset(graph).payload);
  assert.equal(applied.ok, true, applied.message);
  group.add(mesh);
  const pointGeometry = new THREE.BufferGeometry();
  pointGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
  const points = new THREE.Points(pointGeometry, new THREE.PointsMaterial());
  points.name = 'Failure Points';
  group.add(points);
  const liveMaterial = mesh.material;

  let duringExport = null;
  const originalParse = GLTFExporter.prototype.parse;
  GLTFExporter.prototype.parse = function () {
    duringExport = { material: mesh.material.type, pointsVisible: points.visible };
    throw new Error('forced exporter failure');
  };
  let built;
  try {
    built = await buildObjectGLB({ objects: group });
  } finally {
    GLTFExporter.prototype.parse = originalParse;
  }

  assert.equal(built.ok, false);
  assert.match(built.message, /forced exporter failure/);
  assert.equal(duringExport.material, 'MeshStandardMaterial', 'fallback was active during export');
  assert.equal(duringExport.pointsVisible, false, 'points were excluded during export');
  assert.equal(mesh.material, liveMaterial, 'the live shader material is restored');
  assert.equal(mesh.material.isShaderMaterial, true);
  assert.equal(points.visible, true, 'skipped points are visible again');
  assert.equal(built.materialReport.shaderFallbacks.length, 1);
  assert.equal(built.materialReport.skipped.points.length, 1);
});

test('corrupt GLB headers are rejected before the loader sees them', async () => {
  const { group } = roundTripMesh();
  const built = await buildObjectGLB({ objects: group });
  assert.equal(built.ok, true);

  const corruptMagic = built.data.slice(0);
  new DataView(corruptMagic).setUint32(0, 0xdeadbeef, true);
  const badMagic = validateGLBBuffer(corruptMagic);
  assert.equal(badMagic.ok, false);
  assert.match(badMagic.errors.join(' '), /magic/i);

  const corruptLength = built.data.slice(0);
  new DataView(corruptLength).setUint32(8, built.data.byteLength + 16, true);
  const badLength = validateGLBBuffer(corruptLength);
  assert.equal(badLength.ok, false);
  assert.match(badLength.errors.join(' '), /length mismatch/i);

  const imported = await parseGLTFAsset(corruptMagic, { attach: false });
  assert.equal(imported.ok, false);
  assert.match(imported.message, /magic/i);
});

test('external .gltf resources are identified and rejected for single-file import', async () => {
  const doc = {
    asset: { version: '2.0', generator: 'TGG test' },
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ count: 3, type: 'VEC3', componentType: 5126 }],
    buffers: [{ uri: 'external-mesh.bin', byteLength: 36 }],
  };
  const text = JSON.stringify(doc);
  const validation = validateGLTF(text);
  assert.equal(validation.ok, true);
  assert.deepEqual(validation.external, ['external-mesh.bin']);
  assert.match(validation.warnings.join(' '), /External resources/);

  const imported = await parseGLTFAsset(text, { name: 'external.gltf', attach: false });
  assert.equal(imported.ok, false);
  assert.match(imported.message, /External glTF resources/);
});

test('object validation reports empty and materially incomplete selections', () => {
  const empty = new THREE.Group();
  const emptyResult = validateObject3D(empty);
  assert.equal(emptyResult.ok, false);
  assert.match(emptyResult.errors[0], /no mesh or point geometry/i);

  const noMaterial = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  noMaterial.material = null;
  const missingMaterial = validateObject3D(noMaterial);
  assert.equal(missingMaterial.ok, true);
  assert.match(missingMaterial.warnings.join(' '), /no material/i);

  const noPosition = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  const missingPosition = validateObject3D(noPosition);
  assert.equal(missingPosition.ok, false);
  assert.match(missingPosition.errors.join(' '), /position/i);
});
