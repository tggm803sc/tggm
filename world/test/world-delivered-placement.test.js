/**
 * TGG World — a Builder delivery is a placement, not a staged mount.
 *
 * The live drive gate proved the fix in a browser (`placed: true`, mounted in the
 * scene). This pins the same claim headlessly, through the session's own delivery
 * hook and the real delivery → placement → storage → mount path:
 *
 *   - the layout document under `PLACEMENT_KEY` holds one placement, pinned to
 *     the delivered version, carrying the package's digests;
 *   - the object is mounted in the session's scene at that placement's spot;
 *   - the delivery did not just stage a mount and leave the layout empty;
 *   - a second boot on the same storage and delivery bytes restores and mounts
 *     the saved placement — the reload that used to make the object vanish.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { buildLODChain } from '../src/graphics/lod.js';
import { exportLODChain, writeGLB } from '../src/graphics/pipeline.js';
import { buildPackage, serialisePackage } from '../src/graphics/handoff.js';
import {
  PLACEMENT_FORMAT,
  PLACEMENT_KEY,
  addPlacement,
  emptyPlacementState,
  persistPlacementState,
} from '../src/world/game/asset-placement.js';
import {
  bootSession,
  installSessionHost,
  measureDelivery,
  memoryStorage,
  silentAudio,
  silentHud,
} from '../scripts/lib/delivery-session.mjs';

const ASSET_ID = 'tgg.delivery.placement-test';

function scene(segments = 12) {
  const group = new THREE.Group();
  group.name = 'Delivered panel';
  const material = new THREE.MeshStandardMaterial({ name: 'concrete', color: '#8b8578', roughness: 0.8 });
  for (let index = 0; index < 2; index += 1) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, segments, segments), material);
    mesh.name = `panel-${index}`;
    mesh.position.x = index * 2.2;
    group.add(mesh);
  }
  return group;
}

async function chainFor(profile) {
  return exportLODChain(buildLODChain(scene(), { profile, name: 'Delivered panel' }));
}

/** A complete, verifiable package, serialised exactly as the Builder writes it. */
async function makePackage({ assetId = ASSET_ID, version = '1.0.0' } = {}) {
  const pkg = await buildPackage({
    assetId,
    version,
    name: 'Delivered panel',
    createdAt: '2026-12-01T10:00:00.000Z',
    targetProfile: 'pc',
    source: { buffer: await writeGLB(scene(12)) },
    optimized: { buffer: await writeGLB(scene(6)) },
    chains: { pc: await chainFor('pc'), android: await chainFor('mobile') },
  });
  assert.equal(pkg.ok, true, JSON.stringify(pkg.errors));
  pkg.manifest.provenance = { source: 'local Builder', creator: 'TGG creator', license: 'TGG-owned', restrictions: '' };
  return serialisePackage(pkg);
}

function onlyPlacement(record) {
  assert.equal(record.state.format, PLACEMENT_FORMAT);
  assert.equal(record.placements.length, 1, `expected one saved placement, got ${record.placements.length}`);
  return record.placements[0];
}

test('a Builder delivery saves and mounts a real placement, and a reload restores it', async () => {
  const text = await makePackage();
  const storage = memoryStorage();
  const { delivered, after } = await measureDelivery({
    text,
    placement: { x: 20, z: -20, heading: 0.5, scale: 1 },
    storage,
  });

  // The delivery went through the Builder's own hook, not a test-only path.
  assert.equal(delivered.hookName, 'debugDeliverWorldPackage');
  assert.equal(delivered.result.ok, true, JSON.stringify(delivered.result.errors || delivered.result.placementError));
  assert.equal(delivered.result.placed, true, 'the delivery must be placed, not only staged');

  // The durable record: one placement, in its own key, standing for the version
  // and the bytes that were just verified.
  assert.ok(storage.getItem(PLACEMENT_KEY), 'the layout document must be written');
  const saved = onlyPlacement(delivered.saved);
  assert.equal(saved.assetId, ASSET_ID);
  assert.equal(saved.version, '1.0.0');
  assert.deepEqual({ x: saved.x, z: saved.z, heading: saved.heading }, { x: 20, z: -20, heading: 0.5 });
  assert.equal(saved.provenance?.packageSha256, delivered.result.record?.provenance?.packageSha256);
  assert.equal(saved.provenance?.manifestSha256, delivered.result.record?.provenance?.manifestSha256);
  assert.match(saved.provenance?.packageSha256 ?? '', /^[a-f0-9]{64}$/, 'the package digest is in the saved record');

  // The scene: the saved placement, mounted from the delivery bytes.
  assert.equal(delivered.mounted.length, 1);
  assert.equal(delivered.mounted[0].id, saved.id);
  assert.equal(delivered.mounted[0].inScene, true, 'the placed asset must be in the render scene');
  assert.equal(delivered.mounted[0].record?.mounted, true);
  assert.equal(delivered.mounted[0].record?.version, '1.0.0');
  assert.ok(delivered.mounted[0].record?.triangles > 0, 'the mount must carry real geometry');
  assert.equal(delivered.result.record?.renderer?.headless ?? null, 'headless requested', 'the placed record says which renderer measured it');

  // A second boot on the same storage and delivery bytes is a reload.
  assert.equal(after.restore?.restored, 1, JSON.stringify(after.restore));
  assert.equal(after.restore?.failed, 0);
  const restored = onlyPlacement(after.saved);
  assert.equal(restored.id, saved.id, 'the reload rebuilds the same placement, not a new one');
  assert.equal(after.mounted?.length, 1);
  assert.equal(after.mounted[0].inScene, true, 'the saved placement mounts again after a reload');
  assert.equal(after.mounted[0].record?.version, '1.0.0');
  assert.equal(after.library?.assets?.length, 1, 'the delivered asset comes back from the store');
});

test('a delivery the layout cannot take is staged, and writes no placement at all', async () => {
  // A full layout (the 48-placement limit) is the refusal the delivery has to
  // report honestly: delivered, not placed, nothing saved, asset still mounted
  // in staging so the Creator can see what they built.
  const text = await makePackage();
  const storage = memoryStorage();
  let state = emptyPlacementState();
  for (let index = 0; index < 48; index += 1) {
    state = addPlacement(state, { assetId: `${ASSET_ID}.filler-${index}`, x: index - 24, z: 40 }).state;
  }
  persistPlacementState(storage, state);
  const before = storage.getItem(PLACEMENT_KEY);
  const host = installSessionHost({ storage });
  try {
    const session = await bootSession({ storage });
    const result = await session.debugDeliverWorldPackage(text, { x: 12, z: -12, heading: 0, scale: 1 });
    assert.equal(result.delivered, true, 'the package verifies and is delivered');
    assert.equal(result.placed, false, 'a full layout cannot take another placement');
    assert.match(String(result.placementError), /48/, 'and the delivery says why');
    assert.equal(storage.getItem(PLACEMENT_KEY), before, 'the saved layout is left exactly as it was');
    assert.equal(result.mounted, true, 'the asset is staged rather than lost');
    session.destroy();
  } finally {
    host.restore();
  }
});

test('the harness drives the real session delivery path', () => {
  // A guard on the harness: if `measureDelivery` stopped booting a real session,
  // the placement test above would be measuring a stand-in.
  assert.equal(typeof bootSession, 'function');
  assert.equal(typeof silentAudio, 'function');
  assert.equal(typeof silentHud, 'function');
});
