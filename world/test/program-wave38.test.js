/**
 * Wave 38 — W4-38 export checksum manifest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INTEGRITY_ALGORITHM,
  INTEGRITY_VERSION,
  canonicalJSON,
  integrityManifest,
  sha256Hex,
  withIntegrity,
} from '../src/integrations/integrity.js';

test('canonical JSON sorts keys without changing meaning', () => {
  assert.equal(canonicalJSON({ b: 1, a: 2 }), '{"a":2,"b":1}');
  assert.equal(canonicalJSON({ a: { d: 4, c: 3 }, b: [2, 1] }), '{"a":{"c":3,"d":4},"b":[2,1]}');
  assert.equal(canonicalJSON([undefined, 1]), '[null,1]', 'arrays follow JSON null rules');
  assert.equal(canonicalJSON({ a: undefined, b: true }), '{"b":true}');
  assert.equal(canonicalJSON('a"b'), '"a\\"b"');
  assert.equal(canonicalJSON(null), 'null');
});

test('SHA-256 matches the known vector', async () => {
  assert.equal(
    await sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
});

test('the manifest describes the canonical document and its byte count', async () => {
  const manifest = await integrityManifest({ b: 1, a: 'two' });
  assert.equal(manifest.algorithm, INTEGRITY_ALGORITHM);
  assert.equal(manifest.version, INTEGRITY_VERSION);
  assert.equal(manifest.bytes, '{"a":"two","b":1}'.length);
  assert.match(manifest.hash, /^[0-9a-f]{64}$/);
  assert.equal(manifest.hash, await sha256Hex('{"a":"two","b":1}'));
});

test('key order does not change the hash, a value change does', async () => {
  const first = await integrityManifest({ name: 'Nova', objects: [{ id: 'a' }], version: 1 });
  const second = await integrityManifest({ version: 1, objects: [{ id: 'a' }], name: 'Nova' });
  assert.equal(first.hash, second.hash);

  const changed = await integrityManifest({ name: 'Nova!', objects: [{ id: 'a' }], version: 1 });
  assert.notEqual(first.hash, changed.hash);
});

test('attaching a manifest does not mutate the document and ignores an old stamp', async () => {
  const document = { format: 'tgg-project', version: 1, assets: [] };
  const stamped = await withIntegrity(document);
  assert.deepEqual(document, { format: 'tgg-project', version: 1, assets: [] });
  assert.deepEqual(stamped.integrity.algorithm, INTEGRITY_ALGORITHM);
  assert.equal(stamped.integrity.hash, (await integrityManifest(document)).hash);

  const reStamped = await withIntegrity({ ...stamped, integrity: { ...stamped.integrity, hash: 'old' } });
  assert.equal(reStamped.integrity.hash, stamped.integrity.hash, 'the manifest does not hash itself');
});

test('the digest can be injected for hosts and tests', async () => {
  const seen = [];
  const manifest = await integrityManifest({ a: 1 }, {
    digest: async (text) => { seen.push(text); return 'f'.repeat(64); },
  });
  assert.deepEqual(seen, ['{"a":1}']);
  assert.equal(manifest.hash, 'f'.repeat(64));
});
