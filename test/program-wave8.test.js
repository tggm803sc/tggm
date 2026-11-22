/**
 * Wave 8 — shader diagnostics, uniform caching and integration migrations.
 *
 * W2-20 error line mapping, W2-21 uniform/texture caching, W4-20/W4-21
 * document migration registries and the W4-24 redirect follow-up.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_LIBRARY_FORMAT,
  ASSET_LIBRARY_VERSION,
  PROJECT_FORMAT,
  PROJECT_VERSION,
} from '../src/core/contracts.js';
import {
  buildShaderMaterial,
  clearShaderTextureCache,
  compileShaderGraph,
  describeShaderError,
  shaderErrorReport,
  shaderTextureCacheInfo,
} from '../src/vfx/shader-graph.js';
import {
  documentMigrations,
  importDocument,
  registerDocumentMigration,
} from '../src/integrations/adapters.js';
import {
  fetchRemoteAsset,
  setRemoteAssetAllowlist,
} from '../src/integrations/remote.js';

const output = { id: 'out', type: 'output', params: {} };

function graphOf(nodes, edges, name = 'Wave 8') {
  return { name, nodes, edges };
}

function textureGraph(src, id = 'tex') {
  return graphOf(
    [
      { id: 'uv', type: 'uv', params: {} },
      { id, type: 'texture', params: { src } },
      output,
    ],
    [
      { from: 'uv', to: id, toSocket: 'uv' },
      { from: id, to: 'out', toSocket: 'color' },
    ],
  );
}

test('GLSL errors map back to the node that emitted the line', () => {
  const graph = graphOf(
    [
      { id: 'base', type: 'color', params: {} },
      { id: 'noise', type: 'noise', params: { scale: 4 } },
      { id: 'tint', type: 'tint', params: {} },
      output,
    ],
    [
      { from: 'base', to: 'tint', toSocket: 'color' },
      { from: 'noise', to: 'tint', toSocket: 'amount' },
      { from: 'tint', to: 'out', toSocket: 'color' },
    ],
  );
  const compiled = compileShaderGraph(graph);
  assert.equal(compiled.ok, true, compiled.errors?.join(' '));
  const lines = compiled.fragmentShader.split('\n');

  const noise = compiled.lineMap.find((entry) => entry.nodeId === 'noise');
  assert.ok(noise, 'every emitted statement has a map entry');
  assert.equal(noise.nodeType, 'noise');
  assert.equal(noise.label, 'Noise');
  assert.match(lines[noise.line - 1], /n_noise = tggNoise/);

  const outputEntry = compiled.lineMap.find((entry) => entry.nodeType === 'output');
  assert.match(lines[outputEntry.line - 1], /gl_FragColor/, 'the final write belongs to Output');

  const report = shaderErrorReport(compiled, `ERROR: 0:${noise.line}: 'badThing' : undeclared identifier`);
  assert.equal(report.length, 1);
  assert.equal(report[0].nodeId, 'noise');
  assert.equal(report[0].label, 'Noise');
  assert.match(report[0].message, /undeclared identifier/);

  const described = describeShaderError(compiled, `ERROR: 0:${noise.line}: 'badThing' : undeclared identifier`);
  assert.match(described[0], /GLSL line \d+ · Noise: 'badThing' : undeclared identifier/);

  assert.equal(shaderErrorReport(compiled, 'ERROR: 0:9999: nope')[0].nodeId, null);
  assert.equal(describeShaderError(compiled, 'no driver error here'), null);

  const material = buildShaderMaterial(graph);
  assert.ok(Array.isArray(material.userData.shaderLineMap), 'live materials keep the line map');
  assert.equal(material.userData.shaderLineMap.length, compiled.lineMap.length);
});

test('sampler uniforms are cached per texture source across material rebuilds', () => {
  clearShaderTextureCache();
  assert.deepEqual(shaderTextureCacheInfo(), []);

  const bound = textureGraph('data:image/png;base64,AAAA');
  const first = buildShaderMaterial(bound);
  const second = buildShaderMaterial(bound);
  assert.equal(first.uniforms.uTex0.value, second.uniforms.uTex0.value, 'a rebuild shares the decoded texture');
  const info = shaderTextureCacheInfo();
  assert.equal(info.length, 1, 'one entry per distinct source');
  assert.equal(info[0].uniforms, 2, 'both materials are tracked by the cache entry');
  assert.match(info[0].src, /^data:image\/png;base64,AAAA$/);

  buildShaderMaterial(textureGraph('data:image/png;base64,BBBB', 'other'));
  assert.equal(shaderTextureCacheInfo().length, 2, 'different sources get separate entries');

  const unboundA = buildShaderMaterial(textureGraph(null));
  const unboundB = buildShaderMaterial(textureGraph(null));
  assert.equal(unboundA.uniforms.uTex0.value, unboundB.uniforms.uTex0.value, 'unbound nodes share the white sampler');

  clearShaderTextureCache();
  assert.deepEqual(shaderTextureCacheInfo(), []);
  assert.ok(buildShaderMaterial(bound).uniforms.uTex0, 'building still works after a cache clear');
});

test('project and asset-library documents migrate through the registry', () => {
  setRemoteAssetAllowlist([]);
  assert.deepEqual(documentMigrations(PROJECT_FORMAT), [0]);
  assert.deepEqual(documentMigrations(ASSET_LIBRARY_FORMAT), [0]);

  const legacyProject = { format: PROJECT_FORMAT, version: 0, name: 'Legacy Cut' };
  const project = importDocument(legacyProject);
  assert.equal(project.ok, true, project.message);
  assert.equal(project.version, PROJECT_VERSION);
  assert.deepEqual(project.migrations, [0]);
  assert.deepEqual(project.document.objects, [], 'the migration fills the required arrays');
  assert.deepEqual(project.document.clips, []);

  const legacyPack = { format: ASSET_LIBRARY_FORMAT, version: 0 };
  const pack = importDocument(legacyPack);
  assert.equal(pack.ok, true, pack.message);
  assert.equal(pack.version, ASSET_LIBRARY_VERSION);
  assert.deepEqual(pack.migrations, [0]);
  assert.deepEqual(pack.document.assets, []);

  assert.throws(() => registerDocumentMigration('tgg-nope', 0, () => ({})), /Unknown document format/);
  assert.throws(() => registerDocumentMigration(PROJECT_FORMAT, -1, () => ({})), /non-negative integer/);
  assert.throws(() => registerDocumentMigration(PROJECT_FORMAT, 0, null), /needs a function/);

  // A migration that does not advance the version is refused and restorable.
  registerDocumentMigration(PROJECT_FORMAT, 0, (document) => ({ ...document, version: 0 }));
  const stuck = importDocument({ format: PROJECT_FORMAT, version: 0, name: 'Stuck' });
  assert.equal(stuck.ok, false);
  assert.match(stuck.message, /did not advance the version/);
  registerDocumentMigration(PROJECT_FORMAT, 0, (document) => ({ ...document, version: PROJECT_VERSION, objects: [], clips: [] }));

  const missing = importDocument({ format: 'tgg-effect', version: 0 });
  assert.equal(missing.ok, false);
  assert.match(missing.message, /No Visual effect asset migration from version 0/);

  const future = importDocument({ format: PROJECT_FORMAT, version: 99 });
  assert.equal(future.ok, false);
  assert.match(future.message, /studio supports version/);
});

test('remote fetches reject redirects to unapproved hosts', async () => {
  setRemoteAssetAllowlist(['assets.example.com']);
  const body = new ArrayBuffer(8);
  const okFetch = async (url) => ({ ok: true, status: 200, url, arrayBuffer: async () => body });

  const good = await fetchRemoteAsset('https://assets.example.com/nova.glb', { fetchImpl: okFetch });
  assert.equal(good.ok, true);
  assert.equal(good.buffer.byteLength, 8);
  assert.equal(good.url, 'https://assets.example.com/nova.glb');

  const redirectFetch = async () => ({
    ok: true,
    status: 200,
    url: 'https://evil.example.net/nova.glb',
    arrayBuffer: async () => body,
  });
  const redirected = await fetchRemoteAsset('https://assets.example.com/nova.glb', { fetchImpl: redirectFetch });
  assert.equal(redirected.ok, false);
  assert.match(redirected.message, /Redirected asset rejected/);
  assert.match(redirected.message, /allowlist/);

  const blocked = await fetchRemoteAsset('https://evil.example.net/nova.glb', { fetchImpl: okFetch });
  assert.equal(blocked.ok, false, 'the original URL is checked before any fetch');
  assert.match(blocked.message, /allowlist/);

  const missing = await fetchRemoteAsset('https://assets.example.com/missing.glb', {
    fetchImpl: async () => ({ ok: false, status: 404, url: 'https://assets.example.com/missing.glb' }),
  });
  assert.equal(missing.ok, false);
  assert.match(missing.message, /failed \(404\)/);

  const offline = await fetchRemoteAsset('https://assets.example.com/nova.glb', {
    fetchImpl: async () => {
      throw new Error('offline');
    },
  });
  assert.equal(offline.ok, false);
  assert.match(offline.message, /offline/);

  assert.match((await fetchRemoteAsset('https://assets.example.com/nova.glb', { fetchImpl: null })).message, /unavailable/);
  setRemoteAssetAllowlist([]);
});
