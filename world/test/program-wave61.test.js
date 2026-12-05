/** Wave 56 — download failure reporting and versioned storage migration. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downloadBlob, downloadDataUrl } from '../src/scan/capture.js';
import { migrateStorageJSON } from '../src/core/storage-migrations.js';
import { deleteAllAssets } from '../src/assets/library.js';

function withFailingDocument(run) {
  const originalDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ click() { throw new Error('download blocked'); }, remove() {} }),
    body: { appendChild() {} },
  };
  try {
    return run();
  } finally {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
}

test('W1-27 download helpers report a browser download failure', () => {
  const errors = [];
  const blob = withFailingDocument(() => downloadBlob(new Blob(['x']), 'x.txt', { onError: (message) => errors.push(message) }));
  assert.equal(blob.ok, false);
  assert.equal(blob.message, 'download blocked');
  assert.deepEqual(errors, ['download blocked']);

  const data = withFailingDocument(() => downloadDataUrl('data:text/plain,x', 'x.txt'));
  assert.equal(data.ok, false);
  assert.equal(data.message, 'download blocked');
});

function memoryStore(value) {
  return {
    value,
    writes: 0,
    readJSON(_key, fallback = null) {
      return this.value ?? fallback;
    },
    writeJSON(_key, next) {
      this.value = next;
      this.writes += 1;
      return true;
    },
  };
}

function deleteHarness(confirmBackup) {
  const calls = { downloads: 0, cleared: 0 };
  return {
    calls,
    options: {
      exportPack: async () => ({ ok: true, count: 2, pack: { format: 'tgg-asset-library', assets: [{}, {}] } }),
      download: () => {
        calls.downloads += 1;
        return { ok: true };
      },
      clear: async () => {
        calls.cleared += 1;
      },
      confirmBackup,
    },
  };
}

test('W1-34 an unconfirmed library backup leaves every asset intact', async () => {
  const declined = deleteHarness(() => false);
  const result = await deleteAllAssets(declined.options);
  assert.equal(result.ok, false);
  assert.equal(result.cancelled, true);
  assert.equal(result.code, 'backup.cancelled');
  assert.equal(declined.calls.downloads, 1);
  assert.equal(declined.calls.cleared, 0);

  const missing = deleteHarness(undefined);
  const unconfirmed = await deleteAllAssets(missing.options);
  assert.equal(unconfirmed.ok, false);
  assert.equal(unconfirmed.code, 'backup.unconfirmed');
  assert.equal(missing.calls.cleared, 0);

  const broken = deleteHarness(() => {
    throw new Error('prompt closed');
  });
  const failed = await deleteAllAssets(broken.options);
  assert.equal(failed.ok, false);
  assert.equal(failed.code, 'backup.error');
  assert.match(failed.message, /prompt closed/);
  assert.equal(broken.calls.cleared, 0);
});

test('W1-34 a confirmed backup permits the bulk delete', async () => {
  const confirmed = deleteHarness(() => true);
  const result = await deleteAllAssets(confirmed.options);
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(confirmed.calls.downloads, 1);
  assert.equal(confirmed.calls.cleared, 1);
});

test('W1-43 an unversioned record is stamped at the current schema', () => {
  const store = memoryStore({ historyLimit: 24 });
  assert.deepEqual(migrateStorageJSON(store, 'settings', { version: 1 }), { historyLimit: 24, schemaVersion: 1 });
  assert.equal(store.writes, 1);
});

test('W1-43 stored records run only the missing schema migrations', () => {
  const store = memoryStore({ schemaVersion: 1, renderProfile: 'auto', legacy: true });
  const migrated = migrateStorageJSON(store, 'settings', {
    version: 3,
    migrations: {
      1: (value) => ({ ...value, first: true }),
      2: (value) => ({ ...value, second: true }),
    },
  });
  assert.deepEqual(migrated, {
    schemaVersion: 3,
    renderProfile: 'auto',
    legacy: true,
    first: true,
    second: true,
  });
  assert.equal(store.writes, 1);
  assert.equal(migrateStorageJSON(store, 'settings', { version: 3 }).schemaVersion, 3);
  assert.equal(store.writes, 1);
});

test('W1-43 migration leaves invalid and already-current values alone', () => {
  const broken = memoryStore('not-an-object');
  assert.equal(migrateStorageJSON(broken, 'settings', { version: 2 }), 'not-an-object');
  assert.equal(broken.writes, 0);
  const current = memoryStore({ schemaVersion: 4, value: 1 });
  assert.deepEqual(migrateStorageJSON(current, 'settings', { version: 2 }), { schemaVersion: 4, value: 1 });
  assert.equal(current.writes, 0);
});
