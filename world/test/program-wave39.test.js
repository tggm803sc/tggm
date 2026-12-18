/**
 * Wave 39 — W4-39 import integrity checks.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyIntegrity, withIntegrity } from '../src/integrations/integrity.js';
import { importProjectJSON } from '../src/core/project.js';
import { importLibraryPack } from '../src/assets/library.js';

test('a document without a manifest still verifies as legacy', async () => {
  const result = await verifyIntegrity({ format: 'tgg-project', version: 1 });
  assert.deepEqual(result, { ok: true, status: 'absent', message: 'No integrity manifest.' });
  assert.equal((await verifyIntegrity(null)).ok, true);
});

test('a stamped document verifies, and key order does not matter', async () => {
  const stamped = await withIntegrity({ format: 'tgg-project', version: 1, objects: [] });
  const verified = await verifyIntegrity(stamped);
  assert.equal(verified.ok, true);
  assert.equal(verified.status, 'verified');
  assert.equal(verified.hash, stamped.integrity.hash);

  const reordered = { integrity: stamped.integrity, objects: [], version: 1, format: 'tgg-project' };
  assert.equal((await verifyIntegrity(reordered)).status, 'verified');
});

test('any changed value fails with a stable code', async () => {
  const stamped = await withIntegrity({ format: 'tgg-project', version: 1, name: 'Nova' });
  const tampered = { ...stamped, name: 'Nova Prime' };
  const result = await verifyIntegrity(tampered);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'integrity.mismatch');
  assert.equal(result.status, 'mismatch');

  const byteEdited = { ...stamped, integrity: { ...stamped.integrity, bytes: stamped.integrity.bytes + 1 } };
  assert.equal((await verifyIntegrity(byteEdited)).code, 'integrity.mismatch');
  const hashEdited = { ...stamped, integrity: { ...stamped.integrity, hash: '0'.repeat(64) } };
  assert.equal((await verifyIntegrity(hashEdited)).code, 'integrity.mismatch');
});

test('an unsupported manifest is refused instead of guessed', async () => {
  const document = { format: 'tgg-project', version: 1, integrity: { algorithm: 'md5', version: 1, bytes: 1, hash: 'x' } };
  const result = await verifyIntegrity(document);
  assert.equal(result.ok, false);
  assert.equal(result.code, 'integrity.unsupported');

  const newer = { ...document, integrity: { algorithm: 'sha256', version: 9, bytes: 1, hash: 'x' } };
  assert.equal((await verifyIntegrity(newer)).code, 'integrity.unsupported');
});

test('a tampered project file is refused before it reaches the scene', async () => {
  const project = {
    format: 'tgg-creative-universe',
    version: 1,
    name: 'Tampered',
    integrity: { algorithm: 'sha256', version: 1, bytes: 1, hash: '0'.repeat(64) },
  };
  const result = await importProjectJSON(JSON.stringify(project));
  assert.equal(result.ok, false);
  assert.equal(result.code, 'integrity.mismatch');

  // The same document with a correct manifest would reach applyWorld, which needs
  // a live scene; only the refusal path is exercised here.
  assert.match(result.message, /does not match its integrity manifest/);
});

test('a tampered library pack is refused before any asset is saved', async () => {
  const pack = {
    format: 'tgg-asset-library',
    version: 1,
    assets: [],
    integrity: { algorithm: 'sha256', version: 1, bytes: 1, hash: 'f'.repeat(64) },
  };
  const rejected = await importLibraryPack(pack);
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, 'integrity.mismatch');
  assert.equal(rejected.imported, 0);

  const legacy = await importLibraryPack({ format: 'tgg-asset-library', version: 1, assets: [] });
  assert.equal(legacy.code, undefined, 'packs written before W4-38 still reach the asset loop');
  assert.equal(legacy.imported, 0);
  assert.match(legacy.message, /No assets imported/);
});
