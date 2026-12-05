/**
 * Wave 20 — GLB texture embedding limits and layered terrain materials.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { buildObjectGLB, formatExportReport } from '../src/assets/io.js';
import {
  GLB_TEXTURE_LIMITS,
  formatEmbeddedTextureReport,
  glbTextureReport,
} from '../src/assets/glb-texture-limits.js';
import { createTerrain, setTerrainLayers, setTerrainLayerTextures, terrainStats } from '../src/create/terrain.js';
import { describeMaterial, makeMaterial } from '../src/create/materials.js';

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

const PNG_2X2 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGM4UaHxH4QZYAwAVeQJnSX+ek8AAAAASUVORK5CYII=';

/** Minimal PNG header with real dimensions; enough for the metadata reader. */
function pngHeader(width, height) {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  bytes[24] = 8;
  bytes[25] = 6;
  return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
}

function texturedGroup(url) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  material.userData.textures = { map: url };
  ['Scan A', 'Scan B'].forEach((name) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
    mesh.name = name;
    group.add(mesh);
  });
  return group;
}

beforeEach(() => {
  setupStudio();
});

test('GLB texture report counts shared images once and applies profile caps', () => {
  const group = texturedGroup(pngHeader(2048, 1024));
  const desktop = glbTextureReport(group);
  assert.equal(desktop.count, 1);
  assert.equal(desktop.textures[0].width, 2048);
  assert.equal(desktop.resized, 0);
  assert.equal(desktop.ok, true);
  assert.deepEqual(desktop.textures[0].objects.sort(), ['Scan A', 'Scan B']);
  assert.equal(desktop.limits.maxTextureSize, GLB_TEXTURE_LIMITS.desktop.maxTextureSize);

  const mobile = glbTextureReport(group, { profile: 'mobile' });
  assert.equal(mobile.resized, 1);
  assert.match(mobile.warnings[0], /exceed 1024px and will be downscaled/);
  assert.equal(mobile.ok, true);

  const tight = glbTextureReport(group, { limits: { totalEncodedBytes: 4 } });
  assert.equal(tight.ok, false);
  assert.match(tight.warnings[0], /GLB budget is 0.00 MB/);
});

test('embedded texture formatting reports size and downscaling', () => {
  const empty = glbTextureReport(new THREE.Group());
  assert.equal(formatEmbeddedTextureReport(empty), 'No embedded textures.');
  const report = glbTextureReport(texturedGroup(PNG_2X2), { profile: 'mobile' });
  assert.match(formatEmbeddedTextureReport(report), /^Textures: 1 embedded · 1 KiB/);
  const resized = glbTextureReport(texturedGroup(pngHeader(4096, 4096)), { profile: 'mobile' });
  assert.match(formatEmbeddedTextureReport(resized), /1 downscaled/);
});

test('buildObjectGLB refuses an export over the texture budget', async () => {
  const group = texturedGroup(PNG_2X2);
  const blocked = await buildObjectGLB({ objects: group, textureLimits: { totalEncodedBytes: 4 } });
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, /GLB budget/);
  assert.equal(blocked.textureReport.ok, false);
  assert.ok(blocked.validation);

  const plain = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  plain.name = 'Plain';
  const allowed = await buildObjectGLB({ objects: plain, profile: 'mobile' });
  assert.equal(allowed.ok, true, allowed.message);
  assert.equal(allowed.textureReport.count, 0);
  assert.equal(allowed.extensions.count, 0);
  assert.doesNotMatch(formatExportReport(allowed), /GLB fallback/);
});

test('terrain geometry carries UVs and layered maps install a blend shader', () => {
  const terrain = createTerrain({ name: 'Layered Hill', size: 12, segments: 8, preset: 'hills', seed: 4 });
  const uv = terrain.geometry.getAttribute('uv');
  assert.ok(uv, 'terrain needs UVs for image layers');
  assert.equal(uv.count, terrain.geometry.attributes.position.count);

  const result = setTerrainLayerTextures(terrain, { maps: { mid: PNG_2X2 }, tiling: { mid: 2 } });
  assert.equal(result.count, 1);
  assert.equal(terrain.material.userData.terrainTextures.mid, PNG_2X2);
  assert.equal(terrain.material.userData.terrainTiling.mid, 2);
  assert.equal(terrainStats(terrain).textures, 1);

  const shader = {
    vertexShader: '#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>',
    uniforms: {},
  };
  terrain.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /vTerrainHeight = position\.y;/);
  assert.match(shader.vertexShader, /vTerrainSlope = 1\.0 - abs\(objectNormal\.y\);/);
  assert.match(shader.fragmentShader, /uniform sampler2D uTerrainMidMap;/);
  assert.match(shader.fragmentShader, /terrainMidColor \* terrainMid/);
  assert.equal(shader.uniforms.uTerrainMidTiling.value, 2);
  assert.equal(shader.uniforms.uTerrainMinY.value, terrain.material.userData.terrainRange.minY);
  assert.equal(shader.uniforms.uTerrainHighStart.value, 0.62);

  setTerrainLayers(terrain, { highStart: 0.5 });
  assert.equal(shader.uniforms.uTerrainHighStart.value, 0.5, 'layer sliders update the live shader');
});

test('terrain layer maps survive material serialization and can be cleared', () => {
  const terrain = createTerrain({ name: 'Persisted Layers', size: 10, segments: 8, preset: 'flats', seed: 2 });
  setTerrainLayerTextures(terrain, { maps: { low: PNG_2X2, rock: PNG_2X2 } });
  const desc = describeMaterial(terrain.material);
  assert.equal(desc.kind, 'standard');
  assert.equal(desc.terrain.textures.low, PNG_2X2);
  assert.equal(desc.terrain.textures.rock, PNG_2X2);
  assert.ok(Number.isFinite(desc.terrain.range.span));

  const restored = makeMaterial(desc);
  assert.equal(restored.userData.terrainTextures.low, PNG_2X2);
  assert.equal(restored.userData.terrainTiling.mid, 1.6);
  assert.equal(typeof restored.customProgramCacheKey, 'function');
  assert.equal(restored.customProgramCacheKey(), 'tgg-terrain-layers-v1');

  setTerrainLayerTextures(terrain, { maps: { low: null, rock: null } });
  assert.deepEqual(terrain.material.userData.terrainTextures, {});
  assert.equal(terrain.material.customProgramCacheKey(), '');
  assert.equal(terrain.material.map, null);
});
