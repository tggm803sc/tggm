/**
 * Wave 21 — terrain distance LOD, terrain-map export fallbacks and descriptor
 * de-duplication.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupStudio } from '../test-support/studio-harness.js';
import { serializeObjectForLibrary } from '../src/core/project.js';
import { buildObjectGLB, formatExportReport } from '../src/assets/io.js';
import { buildFallbackReport } from '../src/assets/glb-report.js';
import {
  TERRAIN_LOD_RATIOS,
  createTerrain,
  ensureTerrainFullDetail,
  sculptTerrain,
  setTerrainLayerTextures,
  setTerrainLodLevel,
  terrainHeightAt,
  terrainLodReport,
  terrainStats,
  updateTerrainLod,
} from '../src/create/terrain.js';
import { describeMaterial } from '../src/create/materials.js';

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

function makeTerrain() {
  return createTerrain({ name: 'LOD Hill', size: 12, segments: 32, preset: 'hills', seed: 6 });
}

beforeEach(() => {
  setupStudio();
});

test('terrain LOD reports a high/medium/low chain with triangle savings', () => {
  const terrain = makeTerrain();
  const full = terrainLodReport(terrain, { distance: 0 });
  assert.equal(full.level, 'High');
  assert.equal(full.triangles, 32 * 32 * 2);
  assert.equal(full.savings, 0);
  assert.deepEqual(full.chain.map((entry) => entry.segments), [32, 16, 8]);
  assert.deepEqual(TERRAIN_LOD_RATIOS, [1, 0.5, 0.25]);

  const mid = setTerrainLodLevel(terrain, 1);
  assert.equal(mid.level, 'Medium');
  assert.equal(mid.segments, 16);
  assert.equal(mid.triangles, 16 * 16 * 2);
  assert.equal(mid.savings, 0.75);
  assert.equal(terrain.geometry.attributes.position.count, 17 * 17);
  assert.equal(terrainStats(terrain).lodLevel, 1);
  assert.ok(terrain.geometry.getAttribute('uv'), 'LOD geometry keeps UVs');
  assert.ok(terrain.geometry.getAttribute('color'), 'LOD geometry keeps layer colours');

  ensureTerrainFullDetail(terrain);
  assert.equal(terrain.geometry.attributes.position.count, 33 * 33);
  assert.equal(terrainStats(terrain).triangles, 32 * 32 * 2);
});

test('auto LOD follows camera distance and returns to full detail up close', () => {
  const terrain = makeTerrain();
  const mid = updateTerrainLod(terrain, { distance: 30 });
  assert.equal(mid.auto, true);
  assert.equal(mid.level, 'Medium');
  assert.equal(terrain.geometry.attributes.position.count, 17 * 17);

  const low = updateTerrainLod(terrain, { distance: 60 });
  assert.equal(low.level, 'Low');
  assert.equal(low.segments, 8);
  assert.equal(terrain.geometry.attributes.position.count, 9 * 9);

  const near = updateTerrainLod(terrain, { distance: 0 });
  assert.equal(near.level, 'High');
  assert.equal(terrain.geometry.attributes.position.count, 33 * 33);
});

test('editing a distance-LOD terrain restores full detail and drops the chain', () => {
  const terrain = makeTerrain();
  updateTerrainLod(terrain, { distance: 60 });
  assert.equal(terrain.geometry.attributes.position.count, 9 * 9);

  const before = terrainHeightAt(terrain, 0, 0);
  const result = sculptTerrain(terrain, { x: 0, z: 0, radius: 3, strength: 0.8, mode: 'raise' });
  assert.ok(result.changed > 0);
  assert.equal(terrain.geometry.attributes.position.count, 33 * 33, 'sculpt runs on authoritative geometry');
  assert.ok(terrainHeightAt(terrain, 0, 0) > before);
  assert.equal(terrain.userData.terrainLod, undefined, 'the stale chain is discarded');
});

test('saving while a reduced LOD is displayed stores the full-resolution mesh', () => {
  const terrain = makeTerrain();
  updateTerrainLod(terrain, { distance: 60 });
  assert.equal(terrain.geometry.attributes.position.count, 9 * 9);

  const payload = serializeObjectForLibrary(terrain);
  const positionBytes = Buffer.from(payload.geometry.data.pos, 'base64').length;
  assert.equal(positionBytes, 33 * 33 * 3 * 4);
  assert.equal(terrain.geometry.attributes.position.count, 9 * 9, 'serialization does not change the display level');
});

test('GLB export uses full-resolution terrain and restores the display LOD', async () => {
  const terrain = makeTerrain();
  updateTerrainLod(terrain, { distance: 60 });
  const built = await buildObjectGLB({ objects: terrain });
  assert.equal(built.ok, true, built.message);
  assert.equal(built.validation.stats.vertices, 33 * 33);
  assert.equal(terrain.geometry.attributes.position.count, 9 * 9, 'the reduced display geometry is restored');
});

test('layered terrain maps are reported as a GLB fallback', () => {
  const report = buildFallbackReport({
    terrainLayers: [{ object: 'LOD Hill', exported: 'low', dropped: ['mid', 'rock'], count: 3 }],
  });
  assert.equal(report.total, 1);
  assert.equal(report.fallbacks[0].type, 'terrain-layers');
  assert.match(report.fallbacks[0].detail, /2 layered terrain maps \(mid, rock\) not exported/);
  assert.match(report.fallbacks[0].detail, /keeps the low map as base colour/);
  assert.match(report.warnings[0], /not exported/);
});

test('terrain GLB export warns about dropped layer maps instead of staying silent', async () => {
  const terrain = makeTerrain();
  setTerrainLayerTextures(terrain, { maps: { low: PNG_2X2, mid: PNG_2X2 } });
  const built = await buildObjectGLB({ objects: terrain });
  assert.equal(built.ok, true, built.message);
  assert.equal(built.materialReport.terrainLayers.length, 1);
  assert.deepEqual(built.materialReport.terrainLayers[0].dropped, ['low', 'mid']);
  assert.equal(built.fallbackReport.total, 1);
  assert.match(built.fallbackReport.summary, /layered terrain map/);
  assert.match(formatExportReport(built), /not exported/);
});

test('terrain layer maps are written to the material descriptor once', () => {
  const terrain = makeTerrain();
  setTerrainLayerTextures(terrain, { maps: { low: PNG_2X2, mid: PNG_2X2 } });
  const descriptor = describeMaterial(terrain.material);
  assert.equal(descriptor.textures, undefined, 'the carrier map is not duplicated in standard texture slots');
  assert.deepEqual(Object.keys(descriptor.terrain.textures).sort(), ['low', 'mid']);
  assert.equal(JSON.stringify(descriptor).split(PNG_2X2).length - 1, 2, 'each layer URL appears once');
});
