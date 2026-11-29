/**
 * TGG World — the World-side import history.
 *
 * Its whole job is to be a trustworthy record: idempotent when nothing changed,
 * a refusal when a delivered version would be replaced, and a `previous` that a
 * rollback can name. These tests run it on a memory adapter, the same way the
 * game runs it on localStorage.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_HISTORY_FORMAT,
  ASSET_HISTORY_KEY,
  ATTEMPT_LIMIT,
  createAssetHistory,
  memoryHistoryStorage,
} from '../src/world/game/asset-history.js';

const ASSET = 'tgg.studio-monolith';

function history() {
  const storage = memoryHistoryStorage();
  return { storage, history: createAssetHistory({ storage, now: () => '2026-11-29T00:00:00.000Z' }) };
}

function importVersion(record, version, { packageSha = `sha-${version}`, chain = 'pc', result = 'imported' } = {}) {
  return record.record({
    assetId: ASSET,
    version,
    packageSha256: packageSha,
    manifestSha256: `manifest-${version}`,
    profile: 'pc-high',
    chain,
    root: 'lod/pc/lod0.glb',
    levels: 4,
    result,
  });
}

test('an import is recorded once with everything a rollback needs', () => {
  const { storage, history: target } = history();
  const first = importVersion(target, '1.0.0');
  assert.equal(first.ok, true);
  assert.equal(first.changed, true);

  const stored = JSON.parse(storage.getItem(ASSET_HISTORY_KEY));
  assert.equal(stored.format, ASSET_HISTORY_FORMAT);
  const entry = stored.assets[ASSET].current;
  for (const key of ['assetId', 'version', 'packageSha256', 'manifestSha256', 'qualityProfile', 'chain', 'root', 'levels', 'result', 'at']) {
    assert.ok(key in entry, key);
  }
  assert.equal(entry.version, '1.0.0');
  assert.equal(entry.result, 'imported');
  assert.equal(stored.assets[ASSET].previous, null);
});

test('the same version, digest and chain is idempotent', () => {
  const { storage, history: target } = history();
  importVersion(target, '1.0.0');
  const before = storage.getItem(ASSET_HISTORY_KEY);
  const again = importVersion(target, '1.0.0');
  assert.equal(again.ok, true);
  assert.equal(again.changed, false);
  assert.equal(again.duplicate, true);
  assert.equal(storage.getItem(ASSET_HISTORY_KEY), before);
  assert.equal(target.forAsset(ASSET).versions.length, 1);
});

test('the same version with different bytes is refused and leaves the record alone', () => {
  const { storage, history: target } = history();
  importVersion(target, '1.0.0', { packageSha: 'sha-original' });
  const before = storage.getItem(ASSET_HISTORY_KEY);
  const conflict = importVersion(target, '1.0.0', { packageSha: 'sha-different' });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.conflict, true);
  assert.match(conflict.message, /already imported with package sha-original/);
  assert.equal(target.forAsset(ASSET).current.packageSha256, 'sha-original');
  const after = JSON.parse(storage.getItem(ASSET_HISTORY_KEY));
  assert.equal(after.assets[ASSET].versions.length, 1);
  assert.equal(after.attempts[0].reason, 'conflict');
  assert.notEqual(storage.getItem(ASSET_HISTORY_KEY), before, 'the refusal is recorded as an attempt');
});

test('a new version keeps the one it replaced as the rollback target', () => {
  const target = createAssetHistory({ storage: memoryHistoryStorage() });
  importVersion(target, '1.0.0');
  importVersion(target, '1.0.1', { packageSha: 'sha-1.0.1' });

  const asset = target.forAsset(ASSET);
  assert.equal(asset.current.version, '1.0.1');
  assert.equal(asset.previous.version, '1.0.0');
  assert.equal(asset.versions.length, 2);
  assert.equal(target.previous(ASSET).version, '1.0.0');
});

test('recording a rollback keeps both versions and names what it left', () => {
  const target = createAssetHistory({ storage: memoryHistoryStorage() });
  importVersion(target, '1.0.0', { packageSha: 'sha-1.0.0' });
  importVersion(target, '1.0.1', { packageSha: 'sha-1.0.1' });
  importVersion(target, '1.0.0', { packageSha: 'sha-1.0.0', result: 'rolled-back' });

  const asset = target.forAsset(ASSET);
  assert.equal(asset.current.version, '1.0.0');
  assert.equal(asset.current.result, 'rolled-back');
  // The version it left becomes the next rollback target, so the swap is reversible.
  assert.equal(asset.previous.version, '1.0.1');
  assert.equal(asset.versions.length, 2);
  assert.equal(target.previous(ASSET).version, '1.0.1');
});

test('a refused mount is recorded as an attempt, not as an imported version', () => {
  const target = createAssetHistory({ storage: memoryHistoryStorage() });
  target.reject({ assetId: ASSET, version: '1.0.2', chain: 'android', profile: 'mobile', reason: 'checksum_mismatch' });
  assert.equal(target.forAsset(ASSET).current, null);
  assert.equal(target.forAsset(ASSET).versions.length, 0);
  const [attempt] = target.attempts();
  assert.equal(attempt.result, 'rejected');
  assert.equal(attempt.reason, 'checksum_mismatch');
  assert.equal(attempt.chain, 'android');
});

test('the attempt trail is bounded and newest first', () => {
  const target = createAssetHistory({ storage: memoryHistoryStorage() });
  for (let index = 0; index < ATTEMPT_LIMIT + 5; index += 1) {
    target.reject({ assetId: ASSET, version: `1.0.${index}`, reason: 'failed' });
  }
  const attempts = target.attempts();
  assert.equal(attempts.length, ATTEMPT_LIMIT);
  assert.equal(attempts[0].version, `1.0.${ATTEMPT_LIMIT + 4}`);
});

test('the history lives in its own storage key, so a save cannot carry it', () => {
  const { storage, history: target } = history();
  importVersion(target, '1.0.0');
  const keys = ['tgg-world:saves:v1', ASSET_HISTORY_KEY].filter((key) => storage.getItem(key));
  assert.deepEqual(keys, [ASSET_HISTORY_KEY]);
  assert.equal(target.key, ASSET_HISTORY_KEY);
  assert.notEqual(ASSET_HISTORY_KEY, 'tgg-world:saves:v1');
});

test('an unknown or corrupt document reads as an empty history instead of throwing', () => {
  const storage = memoryHistoryStorage();
  storage.setItem(ASSET_HISTORY_KEY, '{not json');
  const broken = createAssetHistory({ storage });
  assert.deepEqual(broken.list(), []);

  storage.setItem(ASSET_HISTORY_KEY, JSON.stringify({ format: 'something.else', assets: {} }));
  assert.deepEqual(createAssetHistory({ storage }).list(), []);
});

test('clear empties the record without touching anything else in storage', () => {
  const { storage, history: target } = history();
  storage.setItem('tgg-world:saves:v1', '{"format":"tgg-world-save"}');
  importVersion(target, '1.0.0');
  target.clear();
  assert.deepEqual(target.list(), []);
  assert.equal(storage.getItem('tgg-world:saves:v1'), '{"format":"tgg-world-save"}');
});
