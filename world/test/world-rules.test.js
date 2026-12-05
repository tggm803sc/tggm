/**
 * TGG World — one set of delivery rules, two producers.
 *
 * `scripts/world-import.mjs` publishes a package to disk; the in-app bridge
 * publishes one into a session. These tests pin the CLI's actual output against
 * the shared module, so if either side grows a fee, a field or a rule the other
 * does not have, this fails instead of an asset at load time.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { buildLODChain } from '../src/graphics/lod.js';
import { exportLODChain, writeGLB } from '../src/graphics/pipeline.js';
import { buildPackage, serialisePackage, sha256Hex } from '../src/graphics/handoff.js';
import {
  LEDGER_FORMAT,
  applyToLedger,
  emptyLedger,
  ledgerEntry,
  readLedger,
  sceneReference,
} from '../src/graphics/world-rules.js';

const CLI = fileURLToPath(new URL('../scripts/world-import.mjs', import.meta.url));

function scene() {
  const group = new THREE.Group();
  group.name = 'Rules panel';
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 10, 10), new THREE.MeshStandardMaterial({ name: 'concrete' }));
  group.add(mesh);
  return group;
}

async function makePackage({ assetId = 'tgg.rules.test', version = '1.0.0' } = {}) {
  const source = await writeGLB(scene());
  const optimized = await writeGLB(scene());
  const chains = {
    pc: await exportLODChain(buildLODChain(scene(), { profile: 'pc', name: 'Rules panel' })),
    android: await exportLODChain(buildLODChain(scene(), { profile: 'mobile', name: 'Rules panel' })),
  };
  const pkg = await buildPackage({
    assetId,
    version,
    name: 'Rules panel',
    createdAt: '2026-12-02T09:00:00.000Z',
    targetProfile: 'pc',
    source: { buffer: source },
    optimized: { buffer: optimized },
    chains,
  });
  assert.equal(pkg.ok, true, JSON.stringify(pkg.errors));
  return { text: serialisePackage(pkg), manifest: pkg.manifest };
}

let dir;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'tgg-world-rules-'));
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

test('the CLI writes exactly the scene reference the shared rules describe', async () => {
  const { text, manifest } = await makePackage();
  const packagePath = join(dir, 'rules.tggworld.json');
  await writeFile(packagePath, text);

  const run = spawnSync(process.execPath, [CLI, packagePath, '--profile', 'pc', '--json'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const fromCli = JSON.parse(run.stdout);

  const manifestSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(manifest)));
  const packageSha256 = await sha256Hex(new TextEncoder().encode(text));
  const fromRules = sceneReference(manifest, {
    profile: 'pc',
    manifestSha256,
    packageSha256,
    packageBytes: Buffer.byteLength(text),
    // The CLI reports how many checks passed; the shape is compared with the
    // same number so only the count can match, not a hand-built list.
    checks: Array.from({ length: fromCli.provenance.checks }, () => ({ ok: true })),
  });

  assert.deepEqual(fromCli, fromRules);
});

test('the CLI writes the ledger entry the shared rules describe', async () => {
  const { text, manifest } = await makePackage({ assetId: 'tgg.rules.ledger' });
  const packagePath = join(dir, 'ledger.tggworld.json');
  const ledgerPath = join(dir, 'asset-ledger.json');
  await writeFile(packagePath, text);

  const run = spawnSync(process.execPath, [CLI, packagePath, '--ledger', ledgerPath, '--json'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const written = readLedger(await readFile(ledgerPath, 'utf8'));
  assert.equal(written.ok, true);
  const stored = written.ledger.assets['tgg.rules.ledger'].current;

  const reference = JSON.parse(run.stdout);
  const expected = ledgerEntry(reference, stored.recordedAt);
  // The CLI records the same fields; only `recordedAt` is generated at run time.
  assert.deepEqual(Object.keys(stored).sort(), Object.keys(expected).sort());
  assert.deepEqual(stored, expected);
});

test('the ledger rules refuse a conflicting or older version and keep the previous one', () => {
  const reference = (version, digest) => ({
    version,
    profile: 'pc',
    availableProfiles: ['pc'],
    scene: { root: 'source.glb', sha256: 'a'.repeat(64), triangles: 10 },
    levels: [{ index: 0 }],
    provenance: { packageSha256: digest, manifestSha256: 'b'.repeat(64), createdAt: '2026-12-02T09:00:00.000Z' },
    assetId: 'tgg.rules.ledger',
  });

  const first = applyToLedger(emptyLedger(), reference('1.0.0', 'c'.repeat(64)), '2026-12-02T10:00:00.000Z');
  assert.equal(first.changed, true);
  assert.equal(first.ledger.format, LEDGER_FORMAT);

  const again = applyToLedger(first.ledger, reference('1.0.0', 'c'.repeat(64)), '2026-12-02T10:05:00.000Z');
  assert.equal(again.changed, false);
  assert.equal(again.conflict, null);

  const conflict = applyToLedger(first.ledger, reference('1.0.0', 'd'.repeat(64)), '2026-12-02T10:06:00.000Z');
  assert.equal(conflict.changed, false);
  assert.match(conflict.conflict, /already recorded/);

  const second = applyToLedger(first.ledger, reference('2.0.0', 'e'.repeat(64)), '2026-12-02T11:00:00.000Z');
  assert.equal(second.changed, true);
  assert.equal(second.ledger.assets['tgg.rules.ledger'].previous.version, '1.0.0');

  const older = applyToLedger(second.ledger, reference('0.9.0', 'f'.repeat(64)), '2026-12-02T12:00:00.000Z');
  assert.equal(older.changed, false);
  assert.match(older.conflict, /is older/);
});

test('a corrupt or foreign ledger reads as empty instead of throwing', () => {
  assert.equal(readLedger('not json').ok, false);
  assert.deepEqual(readLedger('not json').ledger.assets, {});
  assert.equal(readLedger('{"format":"other"}').ok, false);
  assert.deepEqual(readLedger('{"format":"other"}').ledger.assets, {});
});
