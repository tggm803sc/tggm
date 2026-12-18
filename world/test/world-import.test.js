/**
 * TGG World — scripts/world-import.mjs.
 *
 * These tests build a real package in-process, write it to disk, and run the CLI
 * as a child process, so what is pinned is the behaviour a loader or a shell
 * actually gets: the scene-reference shape and every exit code.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import '../scripts/lib/dom-shims.mjs';
import { buildLODChain } from '../src/graphics/lod.js';
import { exportLODChain, writeGLB } from '../src/graphics/pipeline.js';
import { buildPackage, serialisePackage, sha256Hex } from '../src/graphics/handoff.js';

const CLI = fileURLToPath(new URL('../scripts/world-import.mjs', import.meta.url));

function scene({ panels = 2, segments = 16 } = {}) {
  const group = new THREE.Group();
  group.name = 'World Import Panel';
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
  return exportLODChain(buildLODChain(scene({ panels: 1, segments: 12 }), { profile, name: 'World Import Panel' }));
}

/** A complete, valid delivery, serialised exactly as the studio writes it. */
async function makePackage({ assetId = 'tgg.world-import.test', version = '1.0.0', createdAt = '2026-11-28T12:00:00.000Z', pcOnly = false } = {}) {
  const source = await writeGLB(scene());
  const optimized = await writeGLB(scene({ panels: 1, segments: 8 }));
  const chains = { pc: await chainFor('pc') };
  if (!pcOnly) chains.mobile = await chainFor('mobile');
  const pkg = await buildPackage({
    assetId,
    version,
    name: 'World Import Panel',
    createdAt,
    targetProfile: 'pc',
    source: { buffer: source },
    optimized: { buffer: optimized },
    chains,
  });
  assert.equal(pkg.ok, true, JSON.stringify(pkg.errors));
  return serialisePackage(pkg);
}

function run(args) {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

let dir;
let packagePath;
let packageText;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'tgg-world-import-'));
  packageText = await makePackage();
  packagePath = join(dir, 'tgg.world-import.test-1.0.0.tggworld.json');
  await writeFile(packagePath, packageText);
});

after(async () => {
  await rm(dir, { recursive: true, force: true });
});

test('a verified package prints the scene reference a loader expects', async () => {
  const { code, stdout, stderr } = run([packagePath, '--json']);
  assert.equal(code, 0, stderr);
  assert.equal(stderr, '');
  const reference = JSON.parse(stdout);
  const manifest = JSON.parse(packageText).manifest;

  assert.deepEqual(Object.keys(reference).sort(), [
    'assetId',
    'availableProfiles',
    'format',
    'key',
    'levels',
    'materials',
    'name',
    'profile',
    'provenance',
    'scene',
    'source',
    'textures',
    'version',
  ]);
  assert.equal(reference.format, 'tgg.world.scene-ref.v1');
  assert.equal(reference.key, 'tgg.world-import.test@1.0.0');
  assert.equal(reference.assetId, manifest.assetId);
  assert.equal(reference.version, '1.0.0');
  assert.equal(reference.profile, 'pc');
  assert.deepEqual(reference.availableProfiles, ['pc', 'android']);

  assert.equal(reference.scene.root, 'lod/pc/lod0.glb');
  assert.equal(reference.scene.sha256, manifest.lod.pc[0].sha256);
  assert.equal(reference.scene.triangles, manifest.lod.pc[0].triangles);
  assert.ok(reference.scene.meshes > 0);

  assert.equal(reference.levels.length, 4);
  assert.deepEqual(reference.levels.map((level) => level.distance), [0, 14, 32, 70]);
  reference.levels.forEach((level, index) => {
    assert.equal(level.path, manifest.lod.pc[index].path);
    assert.equal(level.sha256, manifest.lod.pc[index].sha256);
    assert.equal(level.bytes, manifest.lod.pc[index].bytes);
    assert.equal(level.triangles, manifest.lod.pc[index].triangles);
  });

  assert.equal(reference.provenance.packageSha256, await sha256Hex(new TextEncoder().encode(packageText)));
  assert.equal(reference.provenance.manifestSha256, await sha256Hex(new TextEncoder().encode(JSON.stringify(manifest))));
  assert.equal(reference.provenance.packageBytes, Buffer.byteLength(packageText));
  assert.equal(reference.provenance.files, manifest.totals.files);
  assert.equal(reference.provenance.bytes, manifest.totals.bytes);
  assert.equal(reference.provenance.checks, 10);
  assert.deepEqual(reference.materials, manifest.materials);
  assert.equal(reference.source.sha256, manifest.source.sha256);
});

test('the mobile profile selects the android chain', async () => {
  const { code, stdout, stderr } = run([packagePath, '--profile', 'mobile', '--json']);
  assert.equal(code, 0, stderr);
  const reference = JSON.parse(stdout);
  assert.equal(reference.profile, 'android');
  assert.equal(reference.scene.root, 'lod/android/lod0.glb');
  assert.equal(reference.levels.length, 3);
  assert.deepEqual(reference.levels.map((level) => level.distance), [0, 9, 22]);
});

test('a human run names the profile it actually used', async () => {
  const { code, stdout } = run([packagePath, '--profile', 'android']);
  assert.equal(code, 0);
  assert.match(stdout, /profile android \(manifest target pc\)/);
  assert.match(stdout, /Printed only: no scene, renderer, save or asset was touched\./);
});

test('a tampered file is rejected and prints no reference', async () => {
  const parsed = JSON.parse(packageText);
  const lod = parsed.files.find((file) => file.role === 'lod');
  const at = Math.floor(lod.base64.length / 2);
  lod.base64 = `${lod.base64.slice(0, at)}${lod.base64[at] === 'A' ? 'B' : 'A'}${lod.base64.slice(at + 1)}`;
  const tampered = join(dir, 'tampered.tggworld.json');
  await writeFile(tampered, JSON.stringify(parsed));

  const { code, stdout, stderr } = run([tampered, '--json']);
  assert.equal(code, 1);
  assert.equal(stdout, '');
  assert.match(stderr, /was rejected/);
  assert.match(stderr, /checksum_mismatch: lod\/pc\/lod0\.glb hashes to/);
  assert.match(stderr, /file_digests/);

  // A package that cannot be verified is never unpacked.
  const directory = join(dir, 'never-unpacked');
  const unpacked = run([tampered, '--unpack', directory]);
  assert.equal(unpacked.code, 1);
  assert.equal(existsSync(directory), false);
});

test('a delivery that does not carry the requested chain is refused', async () => {
  const pcOnly = join(dir, 'tgg.world-import.test-1.0.0-pc-only.tggworld.json');
  await writeFile(pcOnly, await makePackage({ assetId: 'tgg.pc-only', pcOnly: true }));

  // The contract requires both chains, so the package is rejected as invalid
  // rather than being served with a silent fallback.
  const android = run([pcOnly, '--profile', 'android']);
  assert.equal(android.code, 1);
  assert.equal(android.stdout, '');
  assert.match(android.stderr, /lod_chains: Missing LOD chain\(s\): android\./);
});

test('an unknown profile, an unreadable path and no arguments are usage errors', () => {
  const unknown = run([packagePath, '--profile', 'ps5']);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /unknown profile ps5; use pc or android/);

  // A flag without its value is a mistake, not a silent fallback to the manifest.
  const valueless = run([packagePath, '--profile']);
  assert.equal(valueless.code, 2);
  assert.match(valueless.stderr, /--profile needs a value/);

  const missing = run([join(dir, 'nope.tggworld.json')]);
  assert.equal(missing.code, 2);
  assert.match(missing.stderr, /cannot read nope\.tggworld\.json: ENOENT/);

  const none = run([]);
  assert.equal(none.code, 2);
  assert.match(none.stderr, /a package path is required/);
});

test('a JSON file that is not a package is rejected, not crashed', async () => {
  const notPackage = join(dir, 'not-a-package.json');
  await writeFile(notPackage, '{"hello":true}');
  const { code, stderr } = run([notPackage]);
  assert.equal(code, 1);
  assert.match(stderr, /package_manifest: The package has no manifest\./);
});

test('--unpack publishes the verified files and one scene reference per chain', async () => {
  const directory = join(dir, 'unpacked');
  const { code, stdout, stderr } = run([packagePath, '--unpack', directory, '--json']);
  assert.equal(code, 0, stderr);
  const result = JSON.parse(stdout);
  const manifest = JSON.parse(packageText).manifest;
  assert.equal(result.unpack.files, manifest.files.length);
  assert.equal(result.unpack.dir, join(directory, manifest.assetId, manifest.version));

  // Every manifest file is on disk with the bytes and digest it declares.
  for (const entry of manifest.files) {
    const bytes = await readFile(join(directory, manifest.assetId, manifest.version, entry.path));
    assert.equal(bytes.length, entry.bytes, entry.path);
    assert.equal(await sha256Hex(new Uint8Array(bytes)), entry.sha256, entry.path);
  }

  for (const profile of ['pc', 'android']) {
    const reference = JSON.parse(
      await readFile(join(directory, manifest.assetId, manifest.version, `scene-ref.${profile}.json`), 'utf8'),
    );
    assert.equal(reference.format, 'tgg.world.scene-ref.v1');
    assert.equal(reference.profile, profile);
    assert.equal(reference.assetId, manifest.assetId);
    // The loader reads `levels[].index`; the manifest calls it `level`.
    assert.deepEqual(
      reference.levels.map((level) => level.index),
      manifest.lod[profile].map((level) => level.level),
    );
    assert.deepEqual(
      reference.levels.map((level) => level.sha256),
      manifest.lod[profile].map((level) => level.sha256),
    );
  }

  // The served ledger is the registry a loader reads, and it is the one written.
  const ledger = JSON.parse(await readFile(join(directory, 'asset-ledger.json'), 'utf8'));
  assert.equal(ledger.format, 'tgg.world.asset-ledger.v1');
  assert.equal(ledger.assets[manifest.assetId].current.version, manifest.version);
  assert.equal(ledger.assets[manifest.assetId].current.packageSha256, result.provenance.packageSha256);
});

test('re-delivering an older version is refused, because rollback belongs to the runtime', async () => {
  const ledgerPath = join(dir, 'downgrade', 'asset-ledger.json');
  const assetId = 'tgg.downgrade.test';
  const newer = join(dir, 'down-1.0.1.tggworld.json');
  const older = join(dir, 'down-1.0.0.tggworld.json');
  await writeFile(newer, await makePackage({ assetId, version: '1.0.1' }));
  await writeFile(older, await makePackage({ assetId, version: '1.0.0' }));

  assert.equal(run([newer, '--ledger', ledgerPath]).code, 0);
  const before = await readFile(ledgerPath, 'utf8');

  // A downgrade would rewrite what World already has; the runtime mounts
  // `previous` instead, which keeps both versions.
  const back = run([older, '--ledger', ledgerPath]);
  assert.equal(back.code, 1);
  assert.match(back.stderr, /has 1\.0\.1 recorded; 1\.0\.0 is older/);
  assert.match(back.stderr, /Roll back in the runtime/);
  assert.equal(await readFile(ledgerPath, 'utf8'), before);
});

test('the ledger records the delivery, keeps the previous version for rollback and refuses a rewrite', async () => {
  const ledgerPath = join(dir, 'ledger', 'asset-ledger.json');
  const assetId = 'tgg.ledger.test';
  const first = join(dir, 'ledger-1.0.0.tggworld.json');
  const second = join(dir, 'ledger-1.0.1.tggworld.json');
  const firstText = await makePackage({ assetId, version: '1.0.0', createdAt: '2026-11-28T12:00:00.000Z' });
  const secondText = await makePackage({ assetId, version: '1.0.1', createdAt: '2026-11-28T13:00:00.000Z' });
  await writeFile(first, firstText);
  await writeFile(second, secondText);

  const recorded = run([first, '--ledger', ledgerPath, '--json']);
  assert.equal(recorded.code, 0, recorded.stderr);
  const firstResult = JSON.parse(recorded.stdout);
  assert.equal(firstResult.ledger.changed, true);
  assert.equal(firstResult.ledger.current.version, '1.0.0');
  assert.equal(firstResult.ledger.previous, null);
  assert.equal(firstResult.ledger.current.packageSha256, firstResult.provenance.packageSha256);

  let ledger = JSON.parse(await readFile(ledgerPath, 'utf8'));
  assert.equal(ledger.format, 'tgg.world.asset-ledger.v1');
  assert.equal(ledger.assets[assetId].current.version, '1.0.0');
  assert.equal(ledger.assets[assetId].previous, null);
  assert.equal(ledger.assets[assetId].current.levels, 4);

  const promoted = run([second, '--ledger', ledgerPath, '--json']);
  assert.equal(promoted.code, 0, promoted.stderr);
  const promotedResult = JSON.parse(promoted.stdout);
  assert.equal(promotedResult.ledger.changed, true);
  assert.equal(promotedResult.ledger.current.version, '1.0.1');
  assert.equal(promotedResult.ledger.previous.version, '1.0.0');

  ledger = JSON.parse(await readFile(ledgerPath, 'utf8'));
  assert.equal(ledger.assets[assetId].current.version, '1.0.1');
  assert.equal(ledger.assets[assetId].previous.version, '1.0.0');
  assert.equal(ledger.assets[assetId].previous.packageSha256, await sha256Hex(new TextEncoder().encode(firstText)));

  // Recording the identical delivery again changes nothing on disk.
  const before = await readFile(ledgerPath, 'utf8');
  const again = run([second, '--ledger', ledgerPath, '--json']);
  assert.equal(again.code, 0, again.stderr);
  assert.equal(JSON.parse(again.stdout).ledger.changed, false);
  assert.equal(await readFile(ledgerPath, 'utf8'), before);

  // Same id and version with different bytes is refused and leaves the ledger alone.
  const rewritten = JSON.parse(secondText);
  rewritten.manifest.name = 'World Import Panel (renamed)';
  const rewrittenPath = join(dir, 'ledger-rewritten.tggworld.json');
  await writeFile(rewrittenPath, JSON.stringify(rewritten));
  const conflict = run([rewrittenPath, '--ledger', ledgerPath]);
  assert.equal(conflict.code, 1);
  assert.match(conflict.stderr, /ledger conflict .*already recorded with package/);
  assert.equal(await readFile(ledgerPath, 'utf8'), before);

  // A plain verify records nothing, and does not even mention a ledger.
  const plain = run([second, '--json']);
  assert.equal(plain.code, 0, plain.stderr);
  assert.equal('ledger' in JSON.parse(plain.stdout), false);
  assert.equal(await readFile(ledgerPath, 'utf8'), before);
});
