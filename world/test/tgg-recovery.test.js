/**
 * Crash-recovery journals for deploy, rollback, retention and backup.
 *
 * Each test writes the journal a killed operation would leave behind, then runs
 * the recovery path a fresh process uses and checks the on-disk result. The
 * point is that an interrupted operation is either finished or discarded, never
 * left half applied and never silently repeated.
 */
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

import { createFullBackup, listBackups, recoverBackups, verifyBackup } from '../server/lib/backup.mjs';
import { DeploymentEngine } from '../server/lib/deploy.mjs';
import { DurableLocks } from '../server/lib/lock.mjs';
import { LocalStorage } from '../server/lib/storage.mjs';

const tempDirs = [];
async function tempDir(prefix = 'tgg-recovery-') {
  const dir = await fs.mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function makeBuild(tag, body = '<h1>build</h1>') {
  const dir = await tempDir(`tgg-recovery-build-${tag}-`);
  await fs.writeFile(join(dir, 'index.html'), body);
  return dir;
}

async function makeApp(dataDir, appId = 'recovery-app') {
  const storage = await new LocalStorage({ dataDir }).init();
  await storage.saveIndex();
  const engine = await new DeploymentEngine({ dataDir }).init();
  await engine.createApp({ id: appId, name: appId });
  for (const version of ['v1', 'v2']) {
    await engine.deploy({ appId, directory: await makeBuild(version), version });
  }
  return engine;
}

after(async () => {
  for (const dir of tempDirs) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
});

test('an interrupted deploy is registered on the next recovery', async () => {
  const dataDir = await tempDir();
  const engine = await makeApp(dataDir);
  const deployments = join(dataDir, 'apps', 'recovery-app', 'deployments');
  const target = join(deployments, 'v3');
  await fs.mkdir(target, { recursive: true });
  await fs.writeFile(join(target, 'index.html'), '<h1>crashed deploy</h1>');
  const journalFile = join(dataDir, 'apps', 'recovery-app', 'deploy.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1,
    operation: 'deploy',
    appId: 'recovery-app',
    deployment: 'v3',
    entry: 'index.html',
    files: 1,
    bytes: 24,
    staging: join(dataDir, 'apps', 'recovery-app', 'staging', 'gone'),
    target,
    previous: 'v2',
    status: 'staged',
    createdAt: new Date().toISOString(),
  }));

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.deepEqual(report.deploy.map((entry) => entry.action), ['completed']);
  assert.equal(report.deploy[0].deployment, 'v3');
  assert.equal(fresh.getApp('recovery-app').current, 'v3');
  const v3 = fresh.deployments('recovery-app').find((entry) => entry.version === 'v3');
  assert.equal(v3.recovered, true);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);

  // Recovery is idempotent: a second pass finds nothing.
  const again = await fresh.recover();
  assert.deepEqual(again.deploy, []);
});

test('a deploy journal whose snapshot never activated is discarded with its staging copy', async () => {
  const dataDir = await tempDir();
  const engine = await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  const staging = join(appRoot, 'staging', 'v9-abcd');
  await fs.mkdir(staging, { recursive: true });
  await fs.writeFile(join(staging, 'index.html'), 'half copied');
  const journalFile = join(appRoot, 'deploy.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1,
    operation: 'deploy',
    appId: 'recovery-app',
    deployment: 'v9',
    entry: 'index.html',
    staging,
    target: join(appRoot, 'deployments', 'v9'),
    status: 'staged',
    createdAt: new Date().toISOString(),
  }));

  const report = await new DeploymentEngine({ dataDir }).init().then((fresh) => fresh.recover());
  assert.equal(report.deploy[0].action, 'discarded');
  assert.equal(await fs.stat(staging).then(() => true, () => false), false);
  assert.deepEqual(engine.deployments('recovery-app').map((entry) => entry.version), ['v2', 'v1']);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
});

test('a journal that points outside its app is discarded, not followed', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  const journalFile = join(appRoot, 'deploy.json');
  const outside = join(dataDir, 'outside');
  await fs.mkdir(outside, { recursive: true });
  await fs.writeFile(join(outside, 'index.html'), 'not a deployment');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1,
    operation: 'deploy',
    appId: 'recovery-app',
    deployment: '..',
    entry: 'index.html',
    staging: outside,
    target: outside,
    status: 'staged',
    createdAt: new Date().toISOString(),
  }));

  const report = await new DeploymentEngine({ dataDir }).init().then((fresh) => fresh.recover());
  assert.equal(report.deploy[0].action, 'discarded');
  assert.equal(await fs.stat(join(outside, 'index.html')).then(() => true, () => false), true);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
});

test('an interrupted rollback is completed on the next recovery', async () => {
  const dataDir = await tempDir();
  const engine = await makeApp(dataDir);
  assert.equal(engine.getApp('recovery-app').current, 'v2');
  const journalFile = join(dataDir, 'apps', 'recovery-app', 'rollback.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1,
    operation: 'rollback',
    appId: 'recovery-app',
    deployment: 'v1',
    previous: 'v2',
    status: 'pending',
    createdAt: new Date().toISOString(),
  }));

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.equal(report.rollback[0].action, 'completed');
  assert.equal(fresh.getApp('recovery-app').current, 'v1');
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
});

test('a rollback whose deployment disappeared is discarded without moving current', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const journalFile = join(dataDir, 'apps', 'recovery-app', 'rollback.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1,
    operation: 'rollback',
    appId: 'recovery-app',
    deployment: 'v9',
    previous: 'v2',
    status: 'pending',
    createdAt: new Date().toISOString(),
  }));

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.equal(report.rollback[0].action, 'discarded');
  assert.equal(fresh.getApp('recovery-app').current, 'v2');
});

test('an interrupted retention cleanup restores a snapshot the registry still owns', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  const directory = join(appRoot, 'deployments', 'v1');
  const trash = join(appRoot, 'trash', 'v1-interrupted');
  await fs.mkdir(join(appRoot, 'trash'), { recursive: true });
  await fs.rename(directory, trash);
  const journalFile = join(appRoot, 'retention.json');
  await fs.writeFile(journalFile, JSON.stringify({
    version: 1,
    appId: 'recovery-app',
    createdAt: new Date().toISOString(),
    status: 'staged',
    retain: 1,
    current: 'v2',
    remove: [{ version: 'v1', directory, trash, bytes: 18 }],
  }));

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.deepEqual(report.retention.map((entry) => entry.action), ['restored']);
  assert.equal(await fs.stat(join(directory, 'index.html')).then(() => true, () => false), true);
  assert.equal(await fs.stat(trash).then(() => true, () => false), false);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
  assert.ok(fresh.deployments('recovery-app').some((entry) => entry.version === 'v1'));
});

test('a committed retention cleanup finishes deleting its quarantine on the next recovery', async () => {
  const dataDir = await tempDir();
  const engine = await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  const app = engine.getApp('recovery-app');
  app.deployments = app.deployments.filter((entry) => entry.version !== 'v1');
  await engine.save();
  const directory = join(appRoot, 'deployments', 'v1');
  const trash = join(appRoot, 'trash', 'v1-interrupted');
  await fs.mkdir(join(appRoot, 'trash'), { recursive: true });
  await fs.rename(directory, trash);
  const journalFile = join(appRoot, 'retention.json');
  await fs.writeFile(journalFile, JSON.stringify({
    version: 1,
    appId: 'recovery-app',
    createdAt: new Date().toISOString(),
    status: 'staged',
    retain: 1,
    current: 'v2',
    remove: [{ version: 'v1', directory, trash, bytes: 18 }],
  }));

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.deepEqual(report.retention.map((entry) => entry.action), ['completed']);
  assert.equal(await fs.stat(trash).then(() => true, () => false), false);
  assert.equal(await fs.stat(directory).then(() => true, () => false), false);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
});

test('a retention journal that escapes its app is reported and blocks another cleanup', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  const outside = join(dataDir, 'outside');
  await fs.mkdir(outside, { recursive: true });
  await fs.writeFile(join(outside, 'index.html'), 'not a deployment');
  const journalFile = join(appRoot, 'retention.json');
  await fs.writeFile(journalFile, JSON.stringify({
    version: 1,
    appId: 'recovery-app',
    createdAt: new Date().toISOString(),
    status: 'staged',
    retain: 1,
    current: 'v2',
    remove: [{ version: 'v1', directory: outside, trash: join(dataDir, 'outside-trash'), bytes: 24 }],
  }));

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.equal(report.retention[0].action, 'conflict');
  assert.equal(await fs.stat(join(outside, 'index.html')).then(() => true, () => false), true);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), true);
  await assert.rejects(() => fresh.retention('recovery-app', { retain: 1, apply: true }), /manual recovery/);
});

test('a deploy killed during the copy leaves no staging copy after recovery', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const staging = join(dataDir, 'apps', 'recovery-app', 'staging');
  for (const name of ['v3-abcd', 'v4-ef01']) {
    await fs.mkdir(join(staging, name), { recursive: true });
    await fs.writeFile(join(staging, name, 'index.html'), 'half copied');
  }

  const fresh = await new DeploymentEngine({ dataDir }).init();
  const report = await fresh.recover();
  assert.deepEqual(report.staging, [{ appId: 'recovery-app', removed: 2 }]);
  assert.deepEqual(await fs.readdir(staging), []);
  assert.equal(fresh.getApp('recovery-app').current, 'v2', 'no registry change from pruning a copy');
});

test('a retention journal with no registry record is reported and left alone', async () => {
  const dataDir = await tempDir();
  const appRoot = join(dataDir, 'apps', 'unregistered-app');
  await fs.mkdir(join(appRoot, 'deployments', 'v1'), { recursive: true });
  const journalFile = join(appRoot, 'retention.json');
  await fs.writeFile(journalFile, JSON.stringify({
    version: 1, appId: 'unregistered-app', status: 'staged', remove: [],
  }));

  const report = await new DeploymentEngine({ dataDir }).init().then((fresh) => fresh.recover());
  assert.deepEqual(report.retention.map((entry) => entry.action), ['skipped']);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), true);
  assert.equal(await fs.stat(join(appRoot, 'deployments', 'v1')).then(() => true, () => false), true);
});

test('recovery is skipped while a live process holds the data lock', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const journalFile = join(dataDir, 'apps', 'recovery-app', 'rollback.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1, operation: 'rollback', appId: 'recovery-app', deployment: 'v1', status: 'pending',
  }));

  const locks = new DurableLocks({ dataDir });
  const held = await locks.acquire({ operation: 'deploy other-app' });
  try {
    const fresh = await new DeploymentEngine({ dataDir }).init();
    const report = await fresh.recover({ waitMs: 0 });
    assert.match(report.skipped, /busy/i);
    assert.equal(fresh.getApp('recovery-app').current, 'v2');
    assert.equal(await fs.stat(journalFile).then(() => true, () => false), true);
  } finally {
    await locks.release(held);
  }
  const after = await new DeploymentEngine({ dataDir }).init().then((fresh) => fresh.recover());
  assert.equal(after.rollback[0].action, 'completed');
});

test('an interrupted backup is finished and orphan partial copies are removed', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const root = join(dataDir, 'backups');
  const backup = await createFullBackup({ dataDir, retain: 10 });
  assert.equal(backup.verification.ok, true);

  const journalFile = join(root, '.journal.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1,
    id: backup.manifest.id,
    partial: join(root, '.partial-interrupted'),
    target: backup.destination,
    retain: 10,
    status: 'committed',
    createdAt: new Date().toISOString(),
  }));
  const partial = join(root, '.partial-interrupted');
  await fs.mkdir(partial, { recursive: true });
  await fs.writeFile(join(partial, 'half'), 'x');
  const orphan = join(root, '.partial-orphan');
  await fs.mkdir(orphan, { recursive: true });

  const report = await recoverBackups({ dataDir });
  assert.equal(report.completed.length, 1);
  assert.equal(report.completed[0].id, backup.manifest.id);
  assert.equal(report.removedPartials.length, 2);
  assert.equal(await fs.stat(partial).then(() => true, () => false), false);
  assert.equal(await fs.stat(orphan).then(() => true, () => false), false);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
  assert.equal((await verifyBackup(backup.destination)).ok, true);
  assert.equal((await listBackups(root)).length, 1);
});

test('a backup that crashed mid-copy leaves no partial directory or phantom backup', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const root = join(dataDir, 'backups');
  await fs.mkdir(root, { recursive: true });
  const id = 'tgg-server-backup-2026-01-01T00-00-00-000Z-abcdef';
  const partial = join(root, `.partial-${id}`);
  await fs.mkdir(partial, { recursive: true });
  await fs.writeFile(join(partial, 'apps.json'), '{}');
  const journalFile = join(root, '.journal.json');
  await fs.writeFile(journalFile, JSON.stringify({
    schema: 1, id, partial, target: join(root, id), retain: 5, status: 'copying',
  }));

  const report = await recoverBackups({ dataDir });
  assert.equal(report.discarded.length, 1);
  assert.equal(await fs.stat(partial).then(() => true, () => false), false);
  assert.equal(await fs.stat(journalFile).then(() => true, () => false), false);
  assert.deepEqual(await listBackups(root), []);
});

test('deploy, rollback and retention journals are excluded from a backup', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  await fs.writeFile(join(appRoot, 'deploy.json'), JSON.stringify({ schema: 1, appId: 'recovery-app', deployment: 'v1' }));
  await fs.writeFile(join(appRoot, 'rollback.json'), JSON.stringify({ schema: 1, appId: 'recovery-app', deployment: 'v1' }));
  await fs.writeFile(join(appRoot, 'retention.json'), JSON.stringify({ version: 1, appId: 'recovery-app', remove: [] }));

  const backup = await createFullBackup({ dataDir, retain: 10 });
  const paths = backup.manifest.files.map((file) => file.path);
  assert.equal(paths.some((path) => path.endsWith('/deploy.json')), false);
  assert.equal(paths.some((path) => path.endsWith('/rollback.json')), false);
  assert.equal(paths.some((path) => path.endsWith('/retention.json')), false);
  assert.ok(backup.manifest.excluded.some((entry) => entry.includes('deploy.json')));
  assert.ok(backup.manifest.excluded.some((entry) => entry.includes('rollback.json')));
  assert.ok(backup.manifest.excluded.some((entry) => entry.includes('retention.json')));
  assert.equal(backup.verification.ok, true);
});

test('a mutation finishes an interrupted peer before writing', async () => {
  const dataDir = await tempDir();
  const engine = await makeApp(dataDir);
  const appRoot = join(dataDir, 'apps', 'recovery-app');
  const target = join(appRoot, 'deployments', 'v3');
  await fs.mkdir(target, { recursive: true });
  await fs.writeFile(join(target, 'index.html'), 'crashed snapshot');
  await fs.writeFile(join(appRoot, 'deploy.json'), JSON.stringify({
    schema: 1,
    operation: 'deploy',
    appId: 'recovery-app',
    deployment: 'v3',
    entry: 'index.html',
    files: 1,
    bytes: 17,
    target,
    staging: join(appRoot, 'staging', 'gone'),
    status: 'staged',
    createdAt: new Date().toISOString(),
  }));

  await engine.deploy({ appId: 'recovery-app', directory: await makeBuild('v4'), version: 'v4' });
  const versions = engine.deployments('recovery-app').map((entry) => entry.version).sort();
  assert.deepEqual(versions, ['v1', 'v2', 'v3', 'v4']);
  assert.equal(engine.getApp('recovery-app').current, 'v4');
  assert.equal(await fs.stat(join(appRoot, 'deploy.json')).then(() => true, () => false), false);
});

test('a second process cannot recover while the lock is held', async () => {
  const dataDir = await tempDir();
  await makeApp(dataDir);
  const locks = new DurableLocks({ dataDir });
  const held = await locks.acquire({ operation: 'backup' });
  try {
    const report = await recoverBackups({ dataDir, waitMs: 0 });
    assert.match(report.skipped, /busy/i);
    assert.deepEqual(report.completed, []);
  } finally {
    await locks.release(held);
  }
});
