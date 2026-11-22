import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBundle, validateAssetFiles, decodeBase64 } from '../src/asset-store.js';

const enc = new TextEncoder();
const glb = (version = 2) => {
  const bytes = new Uint8Array(12);
  bytes.set(enc.encode('glTF'), 0);
  new DataView(bytes.buffer).setUint32(4, version, true);
  return { name: 'Box.glb', type: 'model/gltf-binary', bytes };
};

test('valid glTF 2.0 with an external resource is accepted only when the resource is selected', () => {
  const gltf = {
    asset: { version: '2.0' },
    meshes: [{}],
    buffers: [{ uri: 'Box0.bin' }],
  };
  const root = { name: 'Box.gltf', type: 'model/gltf+json', bytes: enc.encode(JSON.stringify(gltf)) };
  const missing = validateAssetFiles([root]);
  assert.equal(missing.ok, false);
  assert.match(missing.error, /Box0\.bin/);
  const complete = validateAssetFiles([root, { name: 'Box0.bin', bytes: new Uint8Array([1, 2]) }]);
  assert.equal(complete.ok, true);
  assert.equal(complete.kind, 'gltf');
});

test('GLB header and glTF 2.0 version are validated', () => {
  assert.equal(validateAssetFiles([glb()]).ok, true);
  const old = validateAssetFiles([glb(1)]);
  assert.equal(old.ok, false);
  assert.match(old.error, /version/i);
});

test('unsupported model formats fail explicitly', () => {
  const result = validateAssetFiles([{ name: 'model.fbx', bytes: new Uint8Array([1]) }]);
  assert.equal(result.ok, false);
  assert.match(result.error, /\.glb or \.gltf/);
});

test('a bundle preserves real bytes for the placed-asset runtime', () => {
  const bundle = makeBundle({ name: 'Edited box', main: 'scene.glb', files: [{ name: 'scene.glb', bytes: new Uint8Array([1, 2, 3]) }] });
  assert.equal(bundle.version, 1);
  assert.equal(bundle.files[0].name, 'scene.glb');
  assert.deepEqual([...decodeBase64(bundle.files[0].base64)], [1, 2, 3]);
});
