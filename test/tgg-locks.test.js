/**
 * Durable cross-process locking.
 *
 * The deployment engine used to serialise only inside one process. A CLI
 * cleanup could therefore delete a snapshot while the running server was
 * rolling back to it, and a backup could copy a deployment that retention was
 * moving. These tests exercise the on-disk lock directly, two engine instances
 * sharing one data directory, and a real CLI cleanup racing a separate process
 * that holds the lock.
 */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os, { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createFullBackup } from '../server/lib/backup.mjs';
import { DeploymentEngine } from '../server/lib/deploy.mjs';
import { DurableLocks, LOCK_BUSY } from '../server/lib/lock.mjs';
import { LocalStorage } from '../server/lib/storage.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CLI = join(ROOT, 'server', 'cli.mjs');

const tempDirs = [];
async function tempDir(prefix = 'tgg-lock-') {
  const dir = await fs.mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function makeBuild(tag, body = '<h1>build</h1>') {
  const dir = await tempDir(`tgg-lock-build-${tag}-`);
  await fs.writeFile(join(dir, 'index.html'), body);
  return dir;
}

async function makeApp(dataDir, appId = 'lock-app') {
  const storage = await new LocalStorage({ dataDir }).init();
  await storage.saveIndex();
  const engine = await new DeploymentEngine({ dataDir }).init();
  await engine.createApp({ id: appId, name: appId });
  for (const version of ['v1', 'v2', 'v3']) {
    await engine.deploy({ appId, directory: await makeBuild(version), version });
  }
  return engine;
}

after(async () => {
  for (const dir of tempDirs) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
});

test('a lock is exclusive and reports who holds it', async () => {
  const dataDir = await tempDir();
  const first = new DurableLocks({ dataDir });
  const second = new DurableLocks({ dataDir });
  const lock = await first.acquire({ operation: 'deploy living-city' });

  const status = await first.status();
  assert.equal(status.locks.length, 1);
  assert.equal(status.locks[0].operation, 'deploy living-city');
  assert.equal(status.locks[0].pid, process.pid);
  assert.equal(status.locks[0].live, true);

  await assert.rejects(
    second.acquire({ operation: 'retention living-city apply', waitMs: 80 }),
    (error) => {
      assert.equal(error.code, LOCK_BUSY);
      assert.equal(error.details.holder.operation, 'deploy living-city');
      assert.equal(error.details.holder.pid, process.pid);
      assert.match(error.message, /busy/i);
      return true;
    },
  );

  assert.equal(await first.release(lock), true);
  assert.equal((await first.status()).locks.length, 0);
  const relocked = await second.acquire({ operation: 'retention living-city apply' });
  await second.release(relocked);
});

test('an expired timestamp does not steal a lock whose owner is alive', async () => {
  const dataDir = await tempDir();
  const lockDir = join(dataDir, '.locks', 'global');
  await fs.mkdir(lockDir, { recursive: true });
  await fs.writeFile(join(lockDir, 'meta.json'), JSON.stringify({
    token: 'live-but-expired',
    resource: 'global',
    operation: 'backup',
    owner: 'still-running',
    pid: process.pid,
    host: os.hostname(),
    acquiredAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
  }));

  await assert.rejects(
    new DurableLocks({ dataDir }).acquire({ operation: 'deploy lock-app', waitMs: 80 }),
    (error) => error.code === LOCK_BUSY,
  );
  assert.equal(await fs.stat(lockDir).then(() => true, () => false), true, 'the lock was not removed');
});

test('a lock owned by a dead process is recovered', async () => {
  const dataDir = await tempDir();
  const lockDir = join(dataDir, '.locks', 'global');
  await fs.mkdir(lockDir, { recursive: true });
  await fs.writeFile(join(lockDir, 'meta.json'), JSON.stringify({
    token: 'dead-owner',
    resource: 'global',
    operation: 'backup',
    owner: 'crashed',
    pid: 99999999,
    host: os.hostname(),
    acquiredAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  }));

  const lock = await new DurableLocks({ dataDir }).acquire({ operation: 'deploy lock-app', waitMs: 500 });
  assert.equal((await fs.readFile(join(lockDir, 'meta.json'), 'utf8')).includes('dead-owner'), false);
  await new DurableLocks({ dataDir }).release(lock);
  await fs.rm(lockDir, { recursive: true, force: true });
});

test('metadata that never appeared is honoured briefly and then recovered', async () => {
  const dataDir = await tempDir();
  const lockDir = join(dataDir, '.locks', 'global');
  await fs.mkdir(lockDir, { recursive: true });
  const locks = new DurableLocks({ dataDir });

  await assert.rejects(locks.acquire({ operation: 'deploy lock-app', waitMs: 60 }), (error) => error.code === LOCK_BUSY);

  const old = new Date(Date.now() - 5 * 60 * 1000);
  await fs.utimes(lockDir, old, old);
  const lock = await new DurableLocks({ dataDir }).acquire({ operation: 'deploy lock-app', waitMs: 500 });
  await new DurableLocks({ dataDir }).release(lock);
});

test('a lock from another host is never stolen automatically', async () => {
  const dataDir = await tempDir();
  const lockDir = join(dataDir, '.locks', 'global');
  await fs.mkdir(lockDir, { recursive: true });
  await fs.writeFile(join(lockDir, 'meta.json'), JSON.stringify({
    token: 'other-host',
    resource: 'global',
    operation: 'backup',
    owner: 'worker-2',
    pid: 1,
    host: 'another-host',
    acquiredAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() - 23 * 60 * 60 * 1000).toISOString(),
  }));

  await assert.rejects(
    new DurableLocks({ dataDir }).acquire({ operation: 'deploy lock-app', waitMs: 80 }),
    (error) => error.code === LOCK_BUSY && error.details.holder.host === 'another-host',
  );
});

test('a stale holder cannot release the lock after another process took it', async () => {
  const dataDir = await tempDir();
  const owner = new DurableLocks({ dataDir });
  const next = new DurableLocks({ dataDir });
  const stale = await owner.acquire({ operation: 'retention lock-app apply' });
  assert.equal(await owner.release(stale), true);

  const fresh = await next.acquire({ operation: 'deploy lock-app' });
  assert.equal(await owner.release(stale), false, 'the old handle must not remove the new lock');
  const status = await next.status();
  assert.equal(status.locks.length, 1);
  assert.equal(status.locks[0].operation, 'deploy lock-app');
  await next.release(fresh);
});

test('a second engine sees a deployment made by another process and does not lose it', async () => {
  const dataDir = await tempDir();
  const engineA = await makeApp(dataDir);
  const engineB = await new DeploymentEngine({ dataDir }).init();

  await engineA.deploy({ appId: 'lock-app', directory: await makeBuild('v4'), version: 'v4' });
  await engineB.deploy({ appId: 'lock-app', directory: await makeBuild('v5'), version: 'v5' });

  await engineA.sync();
  const versions = engineA.deployments('lock-app').map((entry) => entry.version).sort();
  assert.deepEqual(versions, ['v1', 'v2', 'v3', 'v4', 'v5']);
  assert.equal(engineA.getApp('lock-app').current, 'v5');
});

test('a backup cannot start while a deployment holds the data lock, and a deployment cannot start during a backup', async () => {
  const dataDir = await tempDir();
  const engine = await makeApp(dataDir);
  const destination = await tempDir('tgg-lock-backup-dest-');

  const deployLocks = new DurableLocks({ dataDir });
  const deployLock = await deployLocks.acquire({ operation: 'deploy lock-app' });
  try {
    await assert.rejects(
      createFullBackup({ dataDir, destinationRoot: destination, lockWaitMs: 100 }),
      (error) => error.code === LOCK_BUSY,
    );
  } finally {
    await deployLocks.release(deployLock);
  }

  const backupLocks = new DurableLocks({ dataDir });
  const backupLock = await backupLocks.acquire({ operation: 'backup' });
  try {
    const blockedEngine = await new DeploymentEngine({ dataDir, lockWaitMs: 100 }).init();
    await assert.rejects(
      blockedEngine.deploy({ appId: 'lock-app', directory: await makeBuild('v9'), version: 'v9' }),
      (error) => error.code === LOCK_BUSY,
    );
    await assert.rejects(
      blockedEngine.retention('lock-app', { retain: 1, apply: true }),
      (error) => error.code === LOCK_BUSY,
    );
  } finally {
    await backupLocks.release(backupLock);
  }

  const backup = await createFullBackup({ dataDir, destinationRoot: destination, lockWaitMs: 1000 });
  assert.equal(backup.verification.ok, true);
  assert.equal(engine.getApp('lock-app').current, 'v3');
});

test('a CLI cleanup is blocked by a live server process and keeps every snapshot', async () => {
  const dataDir = await tempDir('tgg-lock-cli-');
  await makeApp(dataDir, 'cli-app');

  const script = `
    import { DurableLocks } from ${JSON.stringify(`file://${join(ROOT, 'server', 'lib', 'lock.mjs')}`)};
    const locks = new DurableLocks({ dataDir: process.env.TGG_TEST_DATA });
    const lock = await locks.acquire({ operation: 'deploy cli-app' });
    process.stdout.write('held\\n');
    const stop = async () => { await locks.release(lock); process.exit(0); };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
    setInterval(() => {}, 1000);
  `;
  const holder = spawn(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    env: { ...process.env, TGG_TEST_DATA: dataDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const ready = await new Promise((resolveReady, rejectReady) => {
    let output = '';
    const timer = setTimeout(() => rejectReady(new Error('the lock holder did not start')), 5000);
    holder.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('held')) {
        clearTimeout(timer);
        resolveReady(true);
      }
    });
    holder.once('error', rejectReady);
    holder.once('exit', (code) => {
      if (!output.includes('held')) rejectReady(new Error(`lock holder exited early with ${code}`));
    });
  });
  assert.equal(ready, true);

  const blocked = spawnSync(process.execPath, [CLI, 'retention', 'cli-app', '--keep', '1', '--apply', '--data', dataDir], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, TGG_LOCK_WAIT_MS: '300' },
  });
  assert.notEqual(blocked.status, 0, 'the cleanup must not succeed while the lock is held');
  assert.match(`${blocked.stdout}${blocked.stderr}`, /busy/i);
  assert.match(`${blocked.stdout}${blocked.stderr}`, /deploy cli-app/);

  const deploymentsDir = join(dataDir, 'apps', 'cli-app', 'deployments');
  assert.deepEqual((await fs.readdir(deploymentsDir)).sort(), ['v1', 'v2', 'v3']);
  const registry = JSON.parse(await fs.readFile(join(dataDir, 'apps.json'), 'utf8'));
  assert.deepEqual(registry.apps['cli-app'].deployments.map((entry) => entry.version), ['v1', 'v2', 'v3']);

  holder.kill('SIGTERM');
  await new Promise((resolveExit) => holder.once('exit', resolveExit));

  const applied = spawnSync(process.execPath, [CLI, 'retention', 'cli-app', '--keep', '1', '--apply', '--data', dataDir], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, TGG_LOCK_WAIT_MS: '2000' },
  });
  assert.equal(applied.status, 0, applied.stderr);
  assert.match(applied.stdout, /Applied retention/);
  assert.deepEqual((await fs.readdir(deploymentsDir)).sort(), ['v3']);

  const after = JSON.parse(await fs.readFile(join(dataDir, 'apps.json'), 'utf8'));
  assert.deepEqual(after.apps['cli-app'].deployments.map((entry) => entry.version), ['v3']);
  assert.equal(after.apps['cli-app'].current, 'v3');
});
