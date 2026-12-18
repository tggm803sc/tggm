/**
 * TGG World — in-app delivery of a `.tggworld` package.
 *
 * These tests go through the real chain: build a package, verify and deliver it
 * in memory, then mount it with the same `loadAssetChain` / `mountStagingAsset`
 * code the running game uses, parsing real GLB bytes. A delivery that only
 * validates but cannot be mounted would fail here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { buildLODChain } from '../src/graphics/lod.js';
import { exportLODChain, writeGLB } from '../src/graphics/pipeline.js';
import { buildPackage, importPackage, serialisePackage } from '../src/graphics/handoff.js';
import {
  createDeliveryFetch,
  deliverPackage,
  deliveryAssets,
  emptyDelivery,
  licenseStatus,
  normaliseDelivery,
} from '../src/world/builder/world-delivery.js';
import { loadAssetChain } from '../src/world/game/asset-loader.js';
import { mountStagingAsset } from '../src/world/game/asset-staging.js';

const BASE_URI = 'https://world.test/';

function scene({ panels = 2, segments = 12 } = {}) {
  const group = new THREE.Group();
  group.name = 'Delivered panel';
  const material = new THREE.MeshStandardMaterial({ name: 'concrete', color: '#8b8578', roughness: 0.8 });
  for (let index = 0; index < panels; index += 1) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, segments, segments), material);
    mesh.name = `panel-${index}`;
    mesh.position.x = index * 2.2;
    group.add(mesh);
  }
  return group;
}

async function chainFor(profile) {
  return exportLODChain(buildLODChain(scene({ panels: 1, segments: 10 }), { profile, name: 'Delivered panel' }));
}

/** A complete delivery, serialised exactly as the Builder writes it. */
async function makePackage({
  assetId = 'tgg.delivery.test',
  version = '1.0.0',
  license = 'TGG-owned',
  provenance = true,
} = {}) {
  const source = await writeGLB(scene());
  const optimized = await writeGLB(scene({ panels: 1, segments: 8 }));
  const chains = { pc: await chainFor('pc'), android: await chainFor('mobile') };
  const pkg = await buildPackage({
    assetId,
    version,
    name: 'Delivered panel',
    createdAt: '2026-12-01T10:00:00.000Z',
    targetProfile: 'pc',
    source: { buffer: source },
    optimized: { buffer: optimized },
    chains,
  });
  assert.equal(pkg.ok, true, JSON.stringify(pkg.errors));
  if (provenance) pkg.manifest.provenance = { source: 'local Builder', creator: 'TGG creator', license, restrictions: '' };
  const text = serialisePackage(pkg);
  // The manifest must survive the round trip the consumer performs.
  const reimported = await importPackage(text);
  assert.equal(reimported.ok, true, JSON.stringify(reimported.errors));
  return text;
}

test('a verified package becomes a delivery with a ledger entry and served files', async () => {
  const text = await makePackage();
  const result = await deliverPackage(text);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.state, 'delivered');
  assert.equal(result.assetId, 'tgg.delivery.test');
  assert.equal(result.version, '1.0.0');
  assert.deepEqual(result.availableProfiles, ['pc', 'android']);

  const delivery = normaliseDelivery(result.delivery);
  const entry = delivery.ledger.assets['tgg.delivery.test'];
  assert.equal(entry.current.version, '1.0.0');
  assert.equal(entry.previous, null);
  assert.equal(entry.current.license.status, 'cleared');
  assert.equal(entry.current.license.distributable, true);

  // Both chains get a scene reference, and every manifest file is served.
  assert.ok(delivery.files['tgg.delivery.test/1.0.0/scene-ref.pc.json']);
  assert.ok(delivery.files['tgg.delivery.test/1.0.0/scene-ref.android.json']);
  assert.equal(delivery.files['tgg.delivery.test/1.0.0/source.glb'].kind, 'glb');
  assert.deepEqual(deliveryAssets(delivery).map((asset) => asset.assetId), ['tgg.delivery.test']);
});

test('the delivered asset loads through the runtime loader and mounts in the scene', async () => {
  const delivery = (await deliverPackage(await makePackage())).delivery;
  const fetchImpl = createDeliveryFetch(delivery);
  const loaded = await loadAssetChain({ assetId: 'tgg.delivery.test', qualityProfile: 'pc', baseUri: BASE_URI, fetchImpl });
  assert.equal(loaded.ok, true, JSON.stringify(loaded.errors));
  assert.equal(loaded.chain, 'pc');
  assert.equal(loaded.selection, 'current');
  const indices = loaded.levels.map((level) => level.index);
  assert.deepEqual(indices, indices.map((_, index) => index));
  assert.ok(indices.length >= 2, `expected a multi-level chain, got ${indices.length}`);
  assert.ok(loaded.levels.every((level) => level.verified));

  const root = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0);
  const mounted = await mountStagingAsset({
    root,
    camera,
    qualityProfile: 'pc',
    assetId: 'tgg.delivery.test',
    baseUri: BASE_URI,
    fetchImpl,
    placement: { x: 0, z: 8, heading: 0, scale: 1 },
  });
  assert.equal(mounted.ok, true, JSON.stringify(mounted.errors));
  const record = mounted.record();
  assert.equal(record.mounted, true);
  assert.equal(record.assetId, 'tgg.delivery.test');
  assert.equal(record.version, '1.0.0');
  assert.ok(record.triangles > 0, 'the mounted mesh must draw triangles');
  assert.ok(record.meshesDrawn >= 1);
  assert.equal(record.provenance.packageSha256.length, 64);
  assert.equal(mounted.dispose(), true);
  assert.equal(root.children.length, 0);
});

test('a tampered package is rejected and nothing is delivered', async () => {
  const text = await makePackage();
  const parsed = JSON.parse(text);
  const glb = parsed.files.find((file) => file.path.endsWith('.glb'));
  const bytes = Buffer.from(glb.base64, 'base64');
  bytes[Math.floor(bytes.length / 2)] ^= 0xff;
  glb.base64 = bytes.toString('base64');
  const result = await deliverPackage(JSON.stringify(parsed));
  assert.equal(result.ok, false);
  assert.equal(result.state, 'rejected');
  assert.ok(result.errors.length > 0);
  assert.equal(normaliseDelivery(result.delivery).ledger.assets['tgg.delivery.test'], undefined);
});

test('the same bytes are idempotent, different bytes under one version are a conflict', async () => {
  const text = await makePackage();
  const first = await deliverPackage(text);
  assert.equal(first.ok, true, JSON.stringify(first.errors));

  const again = await deliverPackage(text, { delivery: first.delivery });
  assert.equal(again.ok, true, JSON.stringify(again.errors));
  assert.equal(again.state, 'unchanged');

  // Same asset id and version, a different licence string: different manifest bytes.
  const changed = await makePackage({ license: 'CC-BY-4.0' });
  const conflict = await deliverPackage(changed, { delivery: first.delivery });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.state, 'rejected');
  assert.equal(conflict.errors[0].id, 'delivery_conflict');
  // The original delivery is untouched.
  assert.equal(normaliseDelivery(first.delivery).ledger.assets['tgg.delivery.test'].current.version, '1.0.0');
});

test('a changed asset is a new version, and the previous one stays mountable', async () => {
  const v1 = await deliverPackage(await makePackage({ version: '1.0.0' }));
  const v2 = await deliverPackage(await makePackage({ version: '2.0.0' }), { delivery: v1.delivery });
  assert.equal(v2.ok, true, JSON.stringify(v2.errors));
  assert.equal(v2.state, 'delivered');

  const delivery = normaliseDelivery(v2.delivery);
  const entry = delivery.ledger.assets['tgg.delivery.test'];
  assert.equal(entry.current.version, '2.0.0');
  assert.equal(entry.previous.version, '1.0.0');

  const fetchImpl = createDeliveryFetch(delivery);
  // `mobile` is the engine quality profile that selects the android chain.
  const current = await loadAssetChain({ assetId: 'tgg.delivery.test', qualityProfile: 'mobile', baseUri: BASE_URI, fetchImpl });
  assert.equal(current.ok, true, JSON.stringify(current.errors));
  assert.equal(current.chain, 'android');

  const rolledBack = await loadAssetChain({ assetId: 'tgg.delivery.test', qualityProfile: 'pc', rollback: true, baseUri: BASE_URI, fetchImpl });
  assert.equal(rolledBack.ok, true, JSON.stringify(rolledBack.errors));
  assert.equal(rolledBack.selection, 'previous');
  assert.equal(rolledBack.reference.version, '1.0.0');

  const older = await deliverPackage(await makePackage({ version: '0.9.0' }), { delivery: v2.delivery });
  assert.equal(older.ok, false);
  assert.equal(older.errors[0].id, 'older_version');
});

test('an asset id that cannot be a delivery path is refused', async () => {
  const unsafe = await makePackage({ assetId: '../escape' });
  const result = await deliverPackage(unsafe);
  assert.equal(result.ok, false);
  assert.equal(result.state, 'rejected');
  assert.ok(['unsafe_asset_id', 'manifest_fields'].includes(result.errors[0].id), result.errors[0].id);
});

test('an empty asset id never becomes a delivery key', async () => {
  const text = await makePackage();
  const parsed = JSON.parse(text);
  parsed.manifest.assetId = '';
  const result = await deliverPackage(JSON.stringify(parsed));
  assert.equal(result.ok, false);
  assert.equal(result.state, 'rejected');
  assert.ok(result.errors.length > 0);
  const keys = Object.keys(normaliseDelivery(result.delivery).ledger.assets);
  assert.deepEqual(keys, []);
});

test('an unspecified licence is reported as needing verification, never as cleared', async () => {
  assert.deepEqual(licenseStatus(undefined), {
    status: 'unspecified',
    distributable: false,
    label: 'not stated',
    message: 'License unspecified — verify before distribution.',
  });
  assert.equal(licenseStatus('unspecified — verify before distribution').distributable, false);
  assert.equal(licenseStatus('CC-BY-NC-4.0').status, 'review');
  assert.equal(licenseStatus('CC-BY-NC-4.0').distributable, false);
  assert.equal(licenseStatus('CC-BY-4.0').distributable, true);

  const result = await deliverPackage(await makePackage({ license: '' }));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.license.status, 'unspecified');
  assert.equal(result.license.distributable, false);
  const entry = normaliseDelivery(result.delivery).ledger.assets['tgg.delivery.test'].current;
  assert.equal(entry.license.distributable, false);
  assert.match(entry.license.message, /verify before distribution/);
});

test('a delivery object that is missing or the wrong format normalises to empty', () => {
  assert.deepEqual(emptyDelivery().ledger.assets, {});
  assert.deepEqual(normaliseDelivery(null).ledger.assets, {});
  assert.deepEqual(normaliseDelivery({ format: 'something.else' }).files, {});
});

test('a placed asset is lifted so it stands on the ground, not inside it', async () => {
  // A box authored around its own origin has its floor at -0.5; mounting it at
  // y = 0 buries half of it. `groundAlign` measures the mounted bounds instead.
  const box = () => {
    const group = new THREE.Group();
    group.name = 'grounded crate';
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ name: 'crate' })));
    return group;
  };
  const chains = {
    pc: await exportLODChain(buildLODChain(box(), { profile: 'pc', name: 'box' })),
    android: await exportLODChain(buildLODChain(box(), { profile: 'mobile', name: 'box' })),
  };
  const pkg = await buildPackage({
    assetId: 'tgg.ground.box',
    version: '1.0.0',
    name: 'box',
    createdAt: '2026-12-04T09:00:00.000Z',
    targetProfile: 'pc',
    source: { buffer: await writeGLB(box()) },
    optimized: { buffer: await writeGLB(box()) },
    chains,
  });
  assert.equal(pkg.ok, true, JSON.stringify(pkg.errors));
  pkg.manifest.provenance = { source: 'test', creator: 'test', license: 'TGG-owned', restrictions: '' };
  const delivered = await deliverPackage(serialisePackage(pkg));
  assert.equal(delivered.ok, true, JSON.stringify(delivered.errors));
  const fetchImpl = createDeliveryFetch(delivered.delivery);

  const root = new THREE.Group();
  const mounted = await mountStagingAsset({
    root,
    qualityProfile: 'pc',
    assetId: 'tgg.ground.box',
    baseUri: BASE_URI,
    fetchImpl,
    placement: { x: 3, z: -2, heading: 0, scale: 2 },
    groundAlign: true,
  });
  assert.equal(mounted.ok, true, JSON.stringify(mounted.errors));
  const record = mounted.record();
  // Scale 2 × a half-metre floor = one metre of lift, so the base sits at y = 0.
  assert.ok(Math.abs(record.position.y - 1) < 0.01, `expected y ≈ 1, got ${record.position.y}`);
  assert.ok(Math.abs(record.bounds.min[1]) < 0.01, `expected the base at y ≈ 0, got ${record.bounds.min[1]}`);
  assert.deepEqual([record.position.x, record.position.z], [3, -2]);
  mounted.dispose();

  const unaligned = await mountStagingAsset({
    root,
    qualityProfile: 'pc',
    assetId: 'tgg.ground.box',
    baseUri: BASE_URI,
    fetchImpl,
    placement: { x: 3, z: -2, heading: 0, scale: 2 },
  });
  assert.equal(unaligned.ok, true, JSON.stringify(unaligned.errors));
  assert.ok(Math.abs(unaligned.record().bounds.min[1] + 1) < 0.01, 'without alignment the base still sits below y = 0');
  unaligned.dispose();
});
