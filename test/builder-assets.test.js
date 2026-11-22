import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assetStorageKey,
  bundleBytes,
  makeBundle,
  validateAssetFiles,
  decodeBase64,
} from '../src/builder/templates/immersive/src/asset-store.js';

const encoder = new TextEncoder();

function gltfDocument(extra = {}) {
  return encoder.encode(JSON.stringify({
    asset: { version: '2.0' },
    meshes: [{}],
    ...extra,
  }));
}

test('the generated asset store validates GLB/glTF imports and external resources', () => {
  const header = new Uint8Array(12);
  header.set(encoder.encode('glTF'));
  new DataView(header.buffer).setUint32(4, 2, true);
  assert.equal(validateAssetFiles([{ name: 'Box.glb', bytes: header }]).ok, true);

  const incomplete = validateAssetFiles([{ name: 'Box.gltf', bytes: gltfDocument({ buffers: [{ uri: 'Box0.bin' }] }) }]);
  assert.equal(incomplete.ok, false);
  assert.match(incomplete.error, /Box0\.bin/);

  const complete = validateAssetFiles([
    { name: 'Box.gltf', bytes: gltfDocument({ buffers: [{ uri: 'Box0.bin' }] }) },
    { name: 'Box0.bin', bytes: new Uint8Array([1, 2]) },
  ]);
  assert.equal(complete.ok, true);

  assert.equal(validateAssetFiles([{ name: 'bad.fbx', bytes: new Uint8Array([1]) }]).ok, false);
});

test('the generated asset bundle is local, versioned and byte-accurate', () => {
  const bundle = makeBundle({
    name: 'Edited scene',
    main: 'scene.glb',
    files: [{ name: 'scene.glb', type: 'model/gltf-binary', bytes: new Uint8Array([7, 8, 9]) }],
  });
  assert.equal(assetStorageKey('demo'), 'tgg-asset-world:demo');
  assert.equal(bundle.version, 1);
  assert.deepEqual([...decodeBase64(bundle.files[0].base64)], [7, 8, 9]);
  assert.deepEqual([...bundleBytes(bundle)[0].bytes], [7, 8, 9]);
});
