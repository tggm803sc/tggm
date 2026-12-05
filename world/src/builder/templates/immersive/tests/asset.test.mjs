import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assetEntryForBytes,
  assetIdForHash,
  bundleMainBytes,
  decodeBase64,
  makeBundle,
  sha256Hex,
  validateAssetFiles,
} from '../src/asset-store.js';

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

test('content hashes match the SHA-256 standard in every runtime', () => {
  const enc = new TextEncoder();
  assert.equal(sha256Hex(new Uint8Array()), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex(enc.encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(
    sha256Hex(enc.encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')),
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  );
  assert.equal(sha256Hex(new Uint8Array([0, 1, 2])), sha256Hex(new Uint8Array([0, 1, 2])));
});

test('identical bytes produce one stable asset id and different bytes another', () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  const first = assetEntryForBytes(bytes, { name: 'Box.glb' });
  const second = assetEntryForBytes(new Uint8Array([1, 2, 3, 4]), { name: 'Copy of Box.glb' });
  assert.equal(first.id, second.id);
  assert.equal(first.id, assetIdForHash(first.hash));
  assert.match(first.id, /^sha256-[0-9a-f]{64}$/);
  assert.equal(first.id.length <= 100, true, 'the id fits the world document limit');
  assert.equal(second.byteLength, 4);
  assert.notEqual(assetEntryForBytes(new Uint8Array([1, 2, 3, 5])).id, first.id);
  assert.equal(assetEntryForBytes(new Uint8Array([1, 2, 3, 4]), { name: 'Car', kind: 'character' }).kind, 'character');
});

test('an Asset Lab bundle hands its main GLB to the world palette', () => {
  const bundle = makeBundle({
    name: 'Edited box',
    kind: 'glb',
    main: 'placed.glb',
    files: [
      { name: 'thumbnail.png', bytes: new Uint8Array([9]) },
      { name: 'placed.glb', bytes: new Uint8Array([1, 2, 3]) },
    ],
  });
  const main = bundleMainBytes(bundle);
  assert.equal(main.name, 'placed.glb');
  assert.deepEqual([...main.bytes], [1, 2, 3]);
  assert.equal(bundleMainBytes({ version: 1, main: 'missing.glb', files: [] }), null);
  assert.equal(bundleMainBytes(null), null);
});
