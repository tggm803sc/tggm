import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApprovedBuilderPackage } from '../src/world/builder/world-package.js';

function makeGlb() {
  const json = new TextEncoder().encode(JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ count: 3, type: 'VEC3', componentType: 5126 }], buffers: [{ byteLength: 0 }],
  }));
  const padded = new Uint8Array(Math.ceil(json.length / 4) * 4);
  padded.fill(0x20); padded.set(json);
  const out = new Uint8Array(20 + padded.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true); view.setUint32(12, padded.length, true);
  view.setUint32(16, 0x4e4f534a, true); out.set(padded, 20);
  return out;
}

test('requires explicit Builder approval', async () => {
  const result = await buildApprovedBuilderPackage({ asset: { id: 'asset-1' }, buffer: makeGlb() });
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].id, 'approval_required');
});

test('creates a validated package with both supported delivery chains', async () => {
  const result = await buildApprovedBuilderPackage({
    asset: { id: 'asset-prop-1', name: 'Test prop', version: 2, approvedForWorld: true, provenance: { license: 'TGG-owned' } },
    buffer: makeGlb(),
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.assetId, 'tgg-builder-asset-prop-1');
  // Content-addressed revision: <library version>.<12 hex of the GLB digest>.
  assert.equal(result.version.split(".").slice(0, 2).join("."), "2.0");
  assert.match(result.version.split(".")[2], /^[a-f0-9]{12}$/);
  assert.equal(result.manifest.lod.pc.length, 1);
  assert.equal(result.manifest.lod.android.length, 1);
  assert.equal(result.validation.ok, true);
  assert.match(result.text, /tgg\.asset\.handoff\.v1/);
});

test('an asset with no id is refused instead of becoming "tgg-builder-"', async () => {
  const result = await buildApprovedBuilderPackage({
    asset: { id: '   ', approvedForWorld: true, provenance: { license: 'TGG-owned' } },
    buffer: makeGlb(),
  });
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].id, 'asset_id_required');
});

test('rejects malformed GLB bytes', async () => {
  const result = await buildApprovedBuilderPackage({
    asset: { id: 'asset-prop-1', approvedForWorld: true }, buffer: new Uint8Array([1, 2, 3]),
  });
  assert.equal(result.ok, false);
});
