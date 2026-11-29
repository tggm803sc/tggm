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
  for (const key of ['version', 'selection', 'chain', 'qualityProfile', 'result', 'at', 'import']) {
    assert.ok(key in entry, key);
  }
  // The delivery's facts live in `import`; `current` describes the mount.
  for (const key of ['assetId', 'version', 'packageSha256', 'manifestSha256', 'qualityProfile', 'chain', 'root', 'levels', 'result', 'at']) {
    assert.ok(key in entry.import, key);
  }
  assert.equal(entry.version, '1.0.0');
  assert.equal(entry.result, 'imported');
  assert.equal(entry.import.result, 'imported');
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
  // A record read back from the list names its own asset: two assets in one
  // history must not be told apart by insertion order.
  assert.equal(target.list()[0].assetId, ASSET);
  assert.equal(target.list()[0].versions[0].version, '1.0.0');
});

test('the same version with different bytes is refused and leaves the record alone', () => {
  const { storage, history: target } = history();
  importVersion(target, '1.0.0', { packageSha: 'sha-original' });
  const before = storage.getItem(ASSET_HISTORY_KEY);
  const conflict = importVersion(target, '1.0.0', { packageSha: 'sha-different' });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.conflict, true);
  assert.match(conflict.message, /already imported with package sha-original/);
  assert.equal(target.forAsset(ASSET).current.import.packageSha256, 'sha-original');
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

test('a mount on another chain cannot rewrite the delivery it mounts', () => {
  const target = createAssetHistory({ storage: memoryHistoryStorage() });
  importVersion(target, '1.0.1', { packageSha: 'sha-1.0.1', chain: 'pc' });
  const versionBefore = target.forAsset(ASSET).versions[0];

  // Same delivery, mounted on the other chain: the renderer's choice, not a new import.
  importVersion(target, '1.0.1', { packageSha: 'sha-1.0.1', chain: 'android' });

  const asset = target.forAsset(ASSET);
  assert.deepEqual(asset.versions[0], versionBefore, 'the import facts are untouched');
  assert.equal(asset.versions[0].chain, 'pc');
  assert.equal(asset.versions[0].result, 'imported');
  assert.equal(asset.current.chain, 'android', 'the mount reports the chain it used');
  assert.equal(asset.current.import.chain, 'pc', 'the delivery still says which chain it was cut for');
});

test('a rollback does not relabel the version it returns to', () => {
  const target = createAssetHistory({ storage: memoryHistoryStorage() });
  importVersion(target, '1.0.0', { packageSha: 'sha-1.0.0' });
  importVersion(target, '1.0.1', { packageSha: 'sha-1.0.1' });
  const facts = target.forAsset(ASSET).versions[0];

  importVersion(target, '1.0.0', { packageSha: 'sha-1.0.0', result: 'rolled-back' });

  const asset = target.forAsset(ASSET);
  assert.deepEqual(asset.versions[0], facts, '1.0.0 is still the import it always was');
  assert.equal(asset.current.result, 'rolled-back', 'the mount says how it got there');
  assert.equal(asset.current.import.result, 'imported');
  assert.equal(asset.previous.version, '1.0.1');
});

test('a slice 2 record still reads, with its facts promoted rather than dropped', () => {
  const storage = memoryHistoryStorage();
  storage.setItem(
    ASSET_HISTORY_KEY,
    JSON.stringify({
      format: ASSET_HISTORY_FORMAT,
      updatedAt: '2026-11-29T00:00:00.000Z',
      assets: {
        [ASSET]: {
          current: {
            assetId: ASSET,
            version: '1.0.0',
            packageSha256: 'sha-old',
            manifestSha256: 'manifest-old',
            qualityProfile: 'pc',
            chain: 'pc',
            root: 'lod/pc/lod0.glb',
            levels: 4,
            result: 'rolled-back',
            at: '2026-11-28T00:00:00.000Z',
          },
          previous: null,
          versions: [{ assetId: ASSET, version: '1.0.0', packageSha256: 'sha-old', result: 'rolled-back' }],
        },
      },
      attempts: [],
    }),
  );
  const asset = createAssetHistory({ storage }).forAsset(ASSET);
  assert.equal(asset.current.version, '1.0.0');
  assert.equal(asset.current.import.packageSha256, 'sha-old');
  assert.equal(asset.current.result, 'rolled-back');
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
