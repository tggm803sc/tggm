/**
 * TGG World — every texture slot the level declares has to resolve.
 *
 * The delivered block embeds three PNGs in its GLB (base colour, metallic
 * roughness, normal), and until now a corrupt one mounted with an empty slot:
 * `GLTFLoader.loadTexture` catches the failed image and resolves `null`, so the
 * parse succeeds and the material simply has no `normalMap`. This test uses the
 * delivered block's own bytes — the identical file `public/assets/world` serves —
 * copies it, corrupts one embedded PNG *inside the binary chunk* with the JSON
 * chunk untouched, re-signs the scene reference, and drives the real loader over
 * HTTP. The refusal has to be the texture, not a checksum or a parse error.
 *
 * Node has no `<img>`, so the test installs the element a browser would provide:
 * it follows `src` with `fetch` and reports `load`/`error` after checking the PNG
 * container. No loader, ledger, parse or error is faked.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { disposeLoaded, loadAssetChain } from '../src/world/game/asset-loader.js';
import { sha256Hex } from '../src/graphics/handoff.js';

const ASSET_ID = 'tgg.textured-block';
const VERSION = '1.0.1';
const DELIVERED_GLB = new URL(`../public/assets/world/${ASSET_ID}/${VERSION}/lod/pc/lod0.glb`, import.meta.url);
const DELIVERED_REF = new URL(`../public/assets/world/${ASSET_ID}/${VERSION}/scene-ref.pc.json`, import.meta.url);

// A clean checkout does not include the generated delivery package. Use the
// checked-in authored GLB through the same real loader/ledger/HTTP path. If the
// optimized delivery is available, exercise its actual bytes instead.
const SOURCE_GLB = new URL('../public/assets/studio/textured-block-source.glb', import.meta.url);
const DELIVERED_PRESENT = existsSync(DELIVERED_GLB) && existsSync(DELIVERED_REF);
let sourceReference;

/** The slots the delivered block declares, and the three properties each fills. */
const DECLARED = {
  map: 'pbrMetallicRoughness.baseColorTexture',
  normalMap: 'normalTexture',
  metalnessMap: 'pbrMetallicRoughness.metallicRoughnessTexture',
  roughnessMap: 'pbrMetallicRoughness.metallicRoughnessTexture',
  aoMap: 'occlusionTexture',
};

let workspace;
let server;
let baseUri;
let pristine;
let levelPath;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Decode a PNG the way a browser's image element does: signature, IHDR, the
 * concatenated IDAT stream, then a full inflate whose size has to match the
 * header. Trailing padding after IEND is legal, so chunk walking stops at IEND
 * rather than at the end of the buffer.
 */
const PNG_CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function decodePng(bytes) {
  if (bytes.length < 41 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  let offset = 8;
  let header = null;
  const idat = [];
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString('latin1');
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  const channels = PNG_CHANNELS[header?.colorType];
  if (!header || !channels || !idat.length) return null;
  try {
    const raw = inflateSync(Buffer.concat(idat));
    const rowBytes = Math.ceil((header.width * channels * header.bitDepth) / 8) + 1;
    if (header.interlace === 0 && raw.length !== rowBytes * header.height) return null;
    return { width: header.width, height: header.height };
  } catch {
    return null;
  }
}

class ShimImage extends EventTarget {
  set src(value) {
    this._src = value;
    fetch(value)
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        const size = decodePng(Buffer.from(await response.arrayBuffer()));
        if (!size) throw new Error('decode');
        this.width = size.width;
        this.height = size.height;
        this.dispatchEvent(new Event('load'));
      })
      .catch(() => this.dispatchEvent(new Event('error')));
  }

  get src() {
    return this._src;
  }
}

/** Split a GLB into its JSON document and where the binary chunk starts. */
function glbParts(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(0, true), 0x46546c67, 'not a GLB');
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  return { json, binStart: 20 + jsonLength + 8 };
}

/** Rewrite the scene reference so it signs whatever bytes are in the delivery. */
async function signReference(bytes) {
  const delivered = sourceReference;
  const reference = {
    ...delivered,
    levels: [
      {
        ...delivered.levels[0],
        index: 0,
        distance: 0,
        path: levelPath,
        bytes: bytes.length,
        sha256: await sha256Hex(new Uint8Array(bytes)),
      },
    ],
    scene: { ...delivered.scene, root: levelPath, sha256: await sha256Hex(new Uint8Array(bytes)) },
  };
  const dir = join(workspace, 'assets/world', ASSET_ID, VERSION);
  await writeFile(join(dir, 'scene-ref.pc.json'), JSON.stringify(reference));
  return reference;
}

async function load() {
  const root = new THREE.Group();
  const loaded = await loadAssetChain({ assetId: ASSET_ID, qualityProfile: 'pc', baseUri });
  if (loaded.ok) root.add(loaded.lod);
  return { root, loaded };
}

/** Count what a failed load disposes, so cleanup is measured rather than assumed. */
async function disposedDuring(run) {
  const counts = { textures: 0, materials: 0, geometries: 0 };
  const originals = {
    textures: THREE.Texture.prototype.dispose,
    materials: THREE.Material.prototype.dispose,
    geometries: THREE.BufferGeometry.prototype.dispose,
  };
  THREE.Texture.prototype.dispose = function dispose(...args) {
    counts.textures += 1;
    return originals.textures.apply(this, args);
  };
  THREE.Material.prototype.dispose = function dispose(...args) {
    counts.materials += 1;
    return originals.materials.apply(this, args);
  };
  THREE.BufferGeometry.prototype.dispose = function dispose(...args) {
    counts.geometries += 1;
    return originals.geometries.apply(this, args);
  };
  try {
    return { result: await run(), counts };
  } finally {
    THREE.Texture.prototype.dispose = originals.textures;
    THREE.Material.prototype.dispose = originals.materials;
    THREE.BufferGeometry.prototype.dispose = originals.geometries;
  }
}

before(async () => {
  pristine = await readFile(DELIVERED_PRESENT ? DELIVERED_GLB : SOURCE_GLB);
  const sourceHash = await sha256Hex(new Uint8Array(pristine));
  sourceReference = DELIVERED_PRESENT ? JSON.parse(await readFile(DELIVERED_REF, 'utf8')) : {
    format: 'tgg.world.scene-ref.v1',
    key: `${ASSET_ID}@${VERSION}`,
    assetId: ASSET_ID, version: VERSION, name: 'Authored textured block (test fixture)',
    profile: 'pc', availableProfiles: ['pc'],
    scene: { triangles: 0, meshes: 1, drawCalls: 1 },
    levels: [{ triangles: 0, meshes: 1 }],
    source: { path: 'source.glb', sha256: sourceHash, triangles: 0 },
    materials: [], textures: [],
  };
  levelPath = 'lod/pc/lod0.glb';

  workspace = await mkdtemp(join(tmpdir(), 'tgg-texture-slots-'));
  const dir = join(workspace, 'assets/world', ASSET_ID, VERSION, 'lod/pc');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'lod0.glb'), pristine);
  await writeFile(
    join(workspace, 'assets/world/asset-ledger.json'),
    JSON.stringify({
      format: 'tgg.world.asset-ledger.v1',
      assets: {
        [ASSET_ID]: {
          current: {
            version: VERSION,
            profile: 'pc',
            availableProfiles: ['pc'],
            root: levelPath,
            levels: 1,
          },
          previous: null,
        },
      },
    }),
  );
  await signReference(pristine);

  server = createServer(async (request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    try {
      const body = await readFile(join(workspace, pathname));
      response.writeHead(200, { 'content-type': pathname.endsWith('.json') ? 'application/json' : 'model/gltf-binary' });
      response.end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUri = `http://127.0.0.1:${server.address().port}/`;

  globalThis.document = { createElementNS: () => new ShimImage() };
});

after(async () => {
  if (!server) return;
  delete globalThis.document;
  await new Promise((resolve) => server.close(resolve));
  await rm(workspace, { recursive: true, force: true });
});

test('the textured block resolves every texture slot its glTF declares', async () => {
  const { loaded } = await load();
  assert.equal(loaded.ok, true, JSON.stringify(loaded.errors));

  const slots = new Set();
  loaded.lod.traverse((node) => {
    if (!node.material) return;
    for (const property of Object.keys(DECLARED)) {
      assert.equal(node.material[property]?.isTexture, true, `${property} is not a texture`);
      assert.ok(node.material[property].image?.width > 0, `${property} has no decoded image`);
      slots.add(property);
    }
  });
  assert.deepEqual([...slots].sort(), Object.keys(DECLARED).sort());
  disposeLoaded(loaded.lod);
});

test('a corrupt embedded image refuses the level as a texture failure, not a mount', async () => {
  const corrupted = Buffer.from(pristine);
  const { json, binStart } = glbParts(corrupted);

  // Follow the material's declared normal texture and image rather than fixed indices.
  const textureIndex = json.materials[0].normalTexture.index;
  const imageIndex = json.textures[textureIndex].source;
  const image = json.images[imageIndex];
  assert.ok(Number.isInteger(image.bufferView), 'the delivered block is expected to embed this image');
  assert.equal(image.uri, undefined);

  // Break the PNG signature inside the binary chunk and leave the JSON chunk be:
  // the file is still a well-formed GLB with a well-formed image record, and only
  // the image bytes are undecodable, which is exactly the case three swallows.
  const view = json.bufferViews[image.bufferView];
  const offset = binStart + (view.byteOffset || 0);
  assert.ok(corrupted.subarray(offset, offset + 8).equals(PNG_SIGNATURE), 'bufferView does not start with a PNG');
  corrupted.fill(0x00, offset, offset + 8);
  assert.equal(corrupted.length, pristine.length);
  assert.deepEqual(glbParts(corrupted).json.images, json.images);

  await writeFile(join(workspace, 'assets/world', ASSET_ID, VERSION, levelPath), corrupted);
  await signReference(corrupted);

  const { result, counts } = await disposedDuring(load);

  assert.equal(result.loaded.ok, false);
  const error = result.loaded.errors[0];
  assert.equal(error.id, 'level_texture_failed', JSON.stringify(result.loaded.errors));
  // The refusal names the slot the file declares and the image that did not decode.
  assert.match(error.message, /declares normalTexture/);
  assert.match(error.message, new RegExp(`embedded image ${imageIndex} image/png`));
  assert.match(error.message, /did not resolve into normalMap/);
  assert.deepEqual(error.texture.properties, ['normalMap']);
  assert.equal(error.texture.reason, 'decode');
  assert.equal(error.texture.mimeType, 'image/png');

  // Nothing attached, and what the parse had already built was disposed.
  assert.equal(result.root.children.length, 0);
  assert.equal(counts.materials, 1);
  assert.ok(counts.textures >= 2, `disposed ${counts.textures} textures`);
  assert.equal(counts.geometries, 1);

  // The same slot loads again once the delivered bytes are back.
  await writeFile(join(workspace, 'assets/world', ASSET_ID, VERSION, levelPath), pristine);
  await signReference(pristine);
  const recovered = await load();
  assert.equal(recovered.loaded.ok, true, JSON.stringify(recovered.loaded.errors));
  let mapped = 0;
  recovered.loaded.lod.traverse((node) => {
    if (node.material?.normalMap) mapped += 1;
  });
  assert.equal(mapped, 1);
  disposeLoaded(recovered.loaded.lod);
});

test('a declaration pointing at an image the file does not contain is malformed', async () => {
  const malformed = Buffer.from(pristine);
  const { json, binStart } = glbParts(malformed);
  // Keep every byte, keep the image embedded, but point the normal texture at a
  // source index the file does not have. Rewriting the JSON chunk means the file
  // is re-encoded, which is what a buggy exporter produces.
  json.textures[json.materials[0].normalTexture.index].source = json.images.length + 4;
  const encoded = Buffer.from(JSON.stringify(json), 'utf8');
  const padded = Buffer.concat([encoded, Buffer.alloc((4 - (encoded.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + padded.length + (malformed.length - (binStart - 8)), 8);
  header.writeUInt32LE(padded.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const rebuilt = Buffer.concat([header, padded, malformed.subarray(binStart - 8)]);

  await writeFile(join(workspace, 'assets/world', ASSET_ID, VERSION, levelPath), rebuilt);
  await signReference(rebuilt);

  const { loaded, root } = await load();
  assert.equal(loaded.ok, false);
  assert.equal(loaded.errors[0].id, 'level_malformed', JSON.stringify(loaded.errors));
  assert.match(loaded.errors[0].message, /resolves to no image/);
  assert.equal(root.children.length, 0);

  await writeFile(join(workspace, 'assets/world', ASSET_ID, VERSION, levelPath), pristine);
  await signReference(pristine);
});
