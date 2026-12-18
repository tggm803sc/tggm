/**
 * The manifest is what TGG and FreeBuff hosts read. These checks keep its
 * format versions and stable module exports honest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/core/state.js';
import {
  ASSET_LIBRARY_FORMAT,
  ASSET_LIBRARY_VERSION,
  BRIDGE_EVENT,
  GLB_FORMAT,
  GLB_VERSION,
  INTEGRATION_ID,
  PROJECT_FORMAT,
  PROJECT_VERSION,
} from '../src/core/contracts.js';
import { assetPackError } from '../src/assets/library.js';
import { projectFormatError } from '../src/core/project.js';
import { INTEGRATION_MANIFEST, integrationSummary } from '../src/integrations/manifest.js';
import { BRIDGE_EVENT as exportedBridgeEvent } from '../src/integrations/tgg.js';
import { MATERIAL_ASSET_FORMAT, MATERIAL_ASSET_VERSION } from '../src/create/material-assets.js';
import { SHADER_GRAPH_FORMAT, SHADER_GRAPH_VERSION } from '../src/vfx/shader-graph.js';
import { EFFECT_ASSET_FORMAT, EFFECT_ASSET_VERSION, LIGHT_RIG_FORMAT } from '../src/vfx/effect-assets.js';

test('integration manifest matches the shared document contracts', () => {
  assert.equal(INTEGRATION_MANIFEST.id, INTEGRATION_ID);
  assert.equal(INTEGRATION_MANIFEST.version, app.version);
  assert.deepEqual(INTEGRATION_MANIFEST.formats.project, {
    id: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    mediaType: 'application/json',
  });
  assert.deepEqual(INTEGRATION_MANIFEST.formats.assetLibrary, {
    id: ASSET_LIBRARY_FORMAT,
    version: ASSET_LIBRARY_VERSION,
    mediaType: 'application/json',
  });
  assert.deepEqual(INTEGRATION_MANIFEST.formats.glb, {
    id: GLB_FORMAT,
    version: GLB_VERSION,
    mediaType: 'model/gltf-binary',
  });
  assert.equal(INTEGRATION_MANIFEST.formats.shaderGraph.id, SHADER_GRAPH_FORMAT);
  assert.equal(INTEGRATION_MANIFEST.formats.shaderGraph.version, SHADER_GRAPH_VERSION);
  assert.equal(INTEGRATION_MANIFEST.formats.material.id, MATERIAL_ASSET_FORMAT);
  assert.equal(INTEGRATION_MANIFEST.formats.material.version, MATERIAL_ASSET_VERSION);
  assert.equal(INTEGRATION_MANIFEST.formats.effect.id, EFFECT_ASSET_FORMAT);
  assert.equal(INTEGRATION_MANIFEST.formats.effect.version, EFFECT_ASSET_VERSION);
  assert.equal(INTEGRATION_MANIFEST.formats.lightRig.id, LIGHT_RIG_FORMAT);
  assert.equal(INTEGRATION_MANIFEST.bridge.event, BRIDGE_EVENT);
  assert.equal(exportedBridgeEvent, BRIDGE_EVENT);
});

test('manifest service ids are unique and summarised', () => {
  const ids = INTEGRATION_MANIFEST.services.map((service) => service.id);
  assert.equal(new Set(ids).size, ids.length);
  const summary = integrationSummary();
  assert.deepEqual(summary.services, ids);
  assert.deepEqual(summary.formats, Object.keys(INTEGRATION_MANIFEST.formats));
  assert.equal(summary.bridgeEvent, BRIDGE_EVENT);
});

test('every service export named by the manifest exists', async () => {
  const base = new URL('../src/integrations/', import.meta.url);
  for (const service of INTEGRATION_MANIFEST.services) {
    const module = await import(new URL(service.module, base).href);
    for (const name of service.exports) {
      assert.equal(typeof module[name], 'function', `${service.id} is missing ${name}`);
    }
  }
});

test('project and asset documents reject future versions explicitly', () => {
  assert.equal(projectFormatError({ format: PROJECT_FORMAT, version: PROJECT_VERSION }), null);
  assert.equal(projectFormatError({ format: PROJECT_FORMAT }), null, 'legacy documents without a version load');
  assert.match(
    projectFormatError({ format: PROJECT_FORMAT, version: PROJECT_VERSION + 1 }),
    /supports version/,
  );
  assert.match(projectFormatError({ format: 'another-project' }), /not a TGG Creative Universe project/);
  assert.match(projectFormatError({ format: PROJECT_FORMAT, version: 0 }), /Unsupported project format version/);

  assert.equal(assetPackError({ format: ASSET_LIBRARY_FORMAT, version: ASSET_LIBRARY_VERSION, assets: [] }), null);
  assert.equal(assetPackError({ format: ASSET_LIBRARY_FORMAT, assets: [] }), null, 'legacy packs without a version load');
  assert.match(assetPackError({ format: ASSET_LIBRARY_FORMAT, version: 2, assets: [] }), /supports version/);
  assert.match(assetPackError({ format: ASSET_LIBRARY_FORMAT, version: 1 }), /assets array/);
  assert.match(assetPackError({}), /not a TGG asset library/);
});
