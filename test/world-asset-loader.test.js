/**
 * TGG World — the runtime side of the handoff.
 *
 * These tests load a chain the way the game does: from a ledger entry, through
 * a scene reference, with every level checked against its digest before it is
 * parsed. They also pin the chain mapping, because loading the wrong chain is
 * exactly the failure that looks like success.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { writeGLB } from '../src/graphics/pipeline.js';
import { sha256Hex } from '../src/graphics/handoff.js';
import {
  assetVersionDir,
  chainForQuality,
  disposeLoaded,
  loadAssetChain,
  readWorldAssetLedger,
} from '../src/world/game/asset-loader.js';
import { mountStagingAsset, placementFromPlayer } from '../src/world/game/asset-staging.js';

const BASE_URI = 'https://world.test/';
const ASSET_ID = 'tgg.loader.test';
const VERSION = '1.0.0';

function panel({ size = 2, segments = 8, name = 'panel' } = {}) {
  const group = new THREE.Group();
  group.name = 'Loader panel';
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size, segments, segments),
    new THREE.MeshStandardMaterial({ name: 'concrete', color: '#8b8578' }),
  );
  mesh.name = name;
  group.add(mesh);
  return group;
}

/** Route table: JSON documents and byte payloads keyed by absolute URL. */
function fakeFetch(routes) {
  return async (url) => {
    const route = routes.get(url);
    if (!route) {
      return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    }
    if (route.json !== undefined) return { ok: true, status: 200, json: async () => route.json };
    return {
      ok: true,
      status: 200,
      arrayBuffer: async () => route.bytes.buffer.slice(route.bytes.byteOffset, route.bytes.byteOffset + route.bytes.byteLength),
    };
  };
}

function ledgerDocument(entry = {}, previous = null) {
  return {
    format: 'tgg.world.asset-ledger.v1',
    assets: {
      [ASSET_ID]: {
        current: {
          version: VERSION,
          profile: 'pc',
          availableProfiles: ['pc', 'android'],
          root: 'lod/pc/lod0.glb',
          levels: 2,
          ...entry,
        },
        previous,
      },
    },
  };
}

/** The same asset delivered twice, so `previous` names a real older version. */
async function deliveryWithPrevious() {
  const base = await delivery();
  const previousVersion = '0.9.0';
  const previousDir = assetVersionDir(ASSET_ID, previousVersion);
  const previousBytes = new Uint8Array(await writeGLB(panel({ segments: 4, name: 'panel-old' })));
  const previousPath = 'lod/pc/lod0.glb';
  const previousSha = await sha256Hex(previousBytes);
  const previousReference = {
    ...base.reference,
    version: previousVersion,
    scene: { root: previousPath, sha256: previousSha, triangles: 0, meshes: 1, drawCalls: 1 },
    levels: [{ index: 0, distance: 0, path: previousPath, bytes: previousBytes.length, sha256: previousSha, triangles: 0, meshes: 1 }],
  };
  const previousEntry = { version: previousVersion, profile: 'pc', availableProfiles: ['pc', 'android'], root: previousPath, levels: 1, packageSha256: 'c'.repeat(64), recordedAt: '2026-11-28T00:00:00.000Z' };
  base.routes.set(`${BASE_URI}${previousDir}/scene-ref.pc.json`, { json: previousReference });
  base.routes.set(`${BASE_URI}${previousDir}/${previousPath}`, { bytes: previousBytes });
  base.routes.set(`${BASE_URI}assets/world/asset-ledger.json`, { json: ledgerDocument({}, previousEntry) });
  return { ...base, previousBytes, previousVersion };
}

/** Everything a delivery directory holds for one chain, built from real GLBs. */
async function delivery({ chain = 'pc', levels = 2, mutate = null } = {}) {
  const bytes = [];
  for (let index = 0; index < levels; index += 1) {
    const buffer = await writeGLB(panel({ segments: 12 - index * 4, name: `panel-${index}` }));
    bytes.push(new Uint8Array(buffer));
  }
  const dir = assetVersionDir(ASSET_ID, VERSION);
  const entries = [];
  for (let index = 0; index < bytes.length; index += 1) {
    const levelBytes = bytes[index];
    const path = `lod/${chain}/lod${index}.glb`;
    entries.push({
      // Exactly the shape `scripts/world-import.mjs` publishes: `index`, no alias.
      index,
      distance: index * 10,
      path,
      bytes: levelBytes.length,
      sha256: await sha256Hex(levelBytes),
      triangles: 0,
      meshes: 1,
    });
  }
  const reference = {
    format: 'tgg.world.scene-ref.v1',
    key: `${ASSET_ID}@${VERSION}`,
    assetId: ASSET_ID,
    version: VERSION,
    name: 'Loader panel',
    profile: chain,
    availableProfiles: ['pc', 'android'],
    scene: { root: entries[0].path, sha256: entries[0].sha256, triangles: 0, meshes: 1, drawCalls: 1 },
    levels: entries,
    source: { path: 'source.glb', sha256: '0'.repeat(64), triangles: 0 },
    materials: [],
    textures: [],
    provenance: { packageSha256: 'a'.repeat(64), manifestSha256: 'b'.repeat(64), packageBytes: 1, files: 1, bytes: 1, checks: 10 },
  };
  const routes = new Map([
    [`${BASE_URI}assets/world/asset-ledger.json`, { json: ledgerDocument() }],
    [`${BASE_URI}${dir}/scene-ref.${chain}.json`, { json: reference }],
  ]);
  entries.forEach((entry, index) => {
    routes.set(`${BASE_URI}${dir}/${entry.path}`, { bytes: bytes[index] });
  });
  if (mutate) mutate({ routes, reference, bytes, dir });
  return { routes, reference, bytes, dir };
}

test('an asset with a previous delivery can be rolled back to it, by request or by name', async () => {
  const { routes, previousBytes } = await deliveryWithPrevious();
  const rollback = await loadAssetChain({ assetId: ASSET_ID, qualityProfile: 'pc', rollback: true, baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(rollback.ok, true, JSON.stringify(rollback.errors));
  assert.equal(rollback.selection, 'previous');
  assert.equal(rollback.reference.version, '0.9.0');
  assert.equal(rollback.levels[0].bytes, previousBytes.length);
  disposeLoaded(rollback.lod);

  // A named version still needs a chain: the renderer's profile decides which one.
  const named = await loadAssetChain({ assetId: ASSET_ID, version: '0.9.0', qualityProfile: 'pc', baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(named.ok, true);
  assert.equal(named.selection, 'previous');
  disposeLoaded(named.lod);

  const current = await loadAssetChain({ assetId: ASSET_ID, qualityProfile: 'pc', baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(current.selection, 'current');
  assert.equal(current.reference.version, VERSION);
  disposeLoaded(current.lod);

  const unknown = await loadAssetChain({ assetId: ASSET_ID, version: '9.9.9', qualityProfile: 'pc', baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.errors[0].id, 'version_not_delivered');
});

test('a rollback with nothing behind the current delivery is refused by name', async () => {
  const { routes } = await delivery();
  const rolled = await loadAssetChain({ assetId: ASSET_ID, qualityProfile: 'pc', rollback: true, baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(rolled.ok, false);
  assert.equal(rolled.errors[0].id, 'no_previous_delivery');
  assert.match(rolled.errors[0].message, /records only 1\.0\.0/);
});

test('a quality profile maps to the chain the renderer can actually draw', () => {
  for (const profile of ['pc', 'pc-high', 'pc-ultra', 'tv', 'PC']) {
    assert.equal(chainForQuality(profile), 'pc', profile);
  }
  for (const profile of ['mobile', 'mobile-low', 'mobile-balanced', 'performance', 'MOBILE']) {
    assert.equal(chainForQuality(profile), 'android', profile);
  }
  // Unknown ids resolve to nothing: a refusal beats loading the wrong chain.
  for (const profile of ['toaster', '', null, undefined]) {
    assert.equal(chainForQuality(profile), null, String(profile));
  }
});

test('the asset directory is derived from the ledger identity', () => {
  assert.equal(assetVersionDir(ASSET_ID, VERSION), `assets/world/${ASSET_ID}/${VERSION}`);
  assert.equal(assetVersionDir(ASSET_ID, VERSION, 'other'), `other/${ASSET_ID}/${VERSION}`);
});

test('a ledger that is missing, foreign or unreachable reads as nothing delivered', async () => {
  const url = `${BASE_URI}assets/world/asset-ledger.json`;
  const missing = await readWorldAssetLedger({ url, fetchImpl: fakeFetch(new Map()) });
  assert.equal(missing.ok, false);
  assert.equal(missing.errors[0].id, 'ledger_unreachable');

  const foreign = await readWorldAssetLedger({
    url,
    fetchImpl: fakeFetch(new Map([[url, { json: { format: 'something.else', assets: {} } }]])),
  });
  assert.equal(foreign.ok, false);
  assert.equal(foreign.errors[0].id, 'ledger_format');

  const empty = await readWorldAssetLedger({ url, fetchImpl: fakeFetch(new Map([[url, { json: ledgerDocument() }]])) });
  assert.equal(empty.ok, true);
  assert.equal(empty.ledger.assets[ASSET_ID].current.version, VERSION);
});

test('a delivered chain is fetched, digest-checked and assembled into a LOD', async () => {
  const { routes, reference } = await delivery();
  const pc = await loadAssetChain({ assetId: ASSET_ID, chain: 'pc', baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(pc.ok, true, JSON.stringify(pc.errors));
  assert.equal(pc.chain, 'pc');
  assert.equal(pc.lod.levels.length, reference.levels.length);
  assert.deepEqual(pc.lod.levels.map((level) => level.distance), [0, 10]);
  assert.equal(pc.levels[0].verified, true);
  assert.equal(pc.levels[0].sha256, reference.levels[0].sha256);
  assert.ok(pc.levels[0].stats.triangles > 0);
  assert.equal(pc.lod.levels[0].object.name, `${ASSET_ID}@${VERSION} LOD0`);
  disposeLoaded(pc.lod);
});

test('a chain the package does not carry is refused by name, not served from the other one', async () => {
  const { routes } = await delivery();
  const loaded = await loadAssetChain({
    assetId: ASSET_ID,
    qualityProfile: 'mobile',
    baseUri: BASE_URI,
    fetchImpl: fakeFetch(routes),
  });
  assert.equal(loaded.ok, false);
  assert.equal(loaded.errors[0].id, 'chain_unavailable');
  assert.match(loaded.errors[0].message, /no android scene reference/);
});

test('an unknown quality profile is refused before anything is fetched', async () => {
  const { routes } = await delivery();
  const loaded = await loadAssetChain({
    assetId: ASSET_ID,
    qualityProfile: 'toaster',
    baseUri: BASE_URI,
    fetchImpl: fakeFetch(routes),
  });
  assert.equal(loaded.ok, false);
  assert.equal(loaded.errors[0].id, 'unsupported_profile');
});

test('an asset that is not in the ledger is refused', async () => {
  const { routes } = await delivery();
  const loaded = await loadAssetChain({
    assetId: 'tgg.not-delivered',
    qualityProfile: 'pc',
    baseUri: BASE_URI,
    fetchImpl: fakeFetch(routes),
  });
  assert.equal(loaded.ok, false);
  assert.equal(loaded.errors[0].id, 'asset_not_delivered');
});

test('one tampered level refuses the whole chain and disposes what it parsed', async () => {
  const { routes } = await delivery({
    mutate: ({ routes: table, dir: directory }) => {
      const key = `${BASE_URI}${directory}/lod/pc/lod1.glb`;
      const bytes = new Uint8Array(table.get(key).bytes.slice());
      bytes[Math.floor(bytes.length / 2)] ^= 0xff;
      table.set(key, { bytes });
    },
  });

  const loaded = await loadAssetChain({ assetId: ASSET_ID, qualityProfile: 'pc', baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(loaded.ok, false);
  assert.equal(loaded.errors[0].id, 'checksum_mismatch');
  assert.match(loaded.errors[0].message, /LOD1 hashes to/);
});

test('a level whose length changed is refused before it is parsed', async () => {
  const { routes, dir } = await delivery();
  const key = `${BASE_URI}${dir}/lod/pc/lod0.glb`;
  routes.set(key, { bytes: new Uint8Array(routes.get(key).bytes.slice(0, -8)) });
  const loaded = await loadAssetChain({ assetId: ASSET_ID, qualityProfile: 'pc', baseUri: BASE_URI, fetchImpl: fakeFetch(routes) });
  assert.equal(loaded.ok, false);
  assert.equal(loaded.errors[0].id, 'level_size');
});

test('the staging mount reports measured geometry, provenance and the active level', async () => {
  const { routes, reference } = await delivery();
  const root = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0);

  const mounted = await mountStagingAsset({
    root,
    camera,
    qualityProfile: 'pc',
    assetId: ASSET_ID,
    baseUri: BASE_URI,
    fetchImpl: fakeFetch(routes),
    placement: { x: 0, z: 20, heading: 0, scale: 1 },
  });
  assert.equal(mounted.ok, true, JSON.stringify(mounted.errors));
  assert.equal(root.children.length, 1);
  assert.equal(root.children[0].userData.stagingKey, `${ASSET_ID}@${VERSION}`);

  const record = mounted.record();
  assert.equal(record.mounted, true);
  assert.equal(record.chain, 'pc');
  assert.equal(record.qualityProfile, 'pc');
  assert.match(record.chainSelectedBy, /quality profile pc → pc/);
  // Every level stays resident in the graph; only the selected one is drawn.
  assert.equal(record.meshes, reference.levels.length);
  assert.equal(record.meshesDrawn, 1);
  assert.equal(record.drawCalls, 1);
  assert.ok(record.triangles > 0);
  assert.deepEqual(record.bounds.size.map((value) => Math.round(value)), [2, 2, 0]);
  assert.equal(record.levels.length, 2);
  assert.equal(record.provenance.packageSha256, reference.provenance.packageSha256);
  assert.equal(record.provenance.rootSha256, reference.scene.sha256);
  assert.deepEqual(record.levels.map((level) => level.index), [0, 1]);
  // One entry per finish, not one per LOD level that shares it.
  assert.equal(record.materials.length, 1, JSON.stringify(record.materials));
  assert.equal(record.selection, 'current');
  assert.deepEqual(record.uvs.channels, ['uv']);
  assert.equal(record.uvs.mappedWithoutUv, 0);
  assert.equal(record.lod.active, 1);
  assert.equal(record.lod.activePath, 'lod/pc/lod1.glb');

  // The probe moves the asset relative to the camera; the level follows.
  assert.equal(mounted.distanceProbe(0).level, 0);
  assert.equal(mounted.distanceProbe(20).level, 1);
  assert.equal(mounted.distanceProbe(0).path, 'lod/pc/lod0.glb');

  assert.equal(mounted.dispose(), true);
  assert.equal(root.children.length, 0);
  assert.equal(mounted.record().mounted, false);
  assert.equal(mounted.dispose(), false);
});

test('the mount refuses a chain it cannot trust and adds nothing to the scene', async () => {
  const { routes } = await delivery();
  const root = new THREE.Group();
  const mounted = await mountStagingAsset({
    root,
    qualityProfile: 'mobile',
    assetId: ASSET_ID,
    baseUri: BASE_URI,
    fetchImpl: fakeFetch(routes),
    placement: { x: 1, z: 2, heading: 0 },
  });
  assert.equal(mounted.ok, false);
  assert.equal(mounted.errors[0].id, 'chain_unavailable');
  assert.equal(root.children.length, 0);
});

test('the staging placement sits in front of the player, facing back at them', () => {
  const placement = placementFromPlayer({ x: 10, z: -4 }, Math.PI / 2, { distance: 6 });
  assert.equal(placement.x, 16);
  assert.equal(placement.z, -4);
  assert.equal(placement.heading, Math.PI / 2 + Math.PI);
});
