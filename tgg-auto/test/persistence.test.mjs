import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import * as store from '../store.mjs';
import {openAutoDb, closeAutoDb, assertIsolatedAutoDbPath, snapshotAutoDb, restoreAutoDbSnapshot, autoDbPath} from '../db.mjs';
import {durableWrite, renameWithRetry} from '../store.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');

async function tempRoot(prefix = 'tgg-auto-persist-') {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function legacyTask(id) {
  return {
    schema: 'tgg.auto.task.v1',
    id,
    title: 'Legacy ' + id,
    state: 'queued',
    priority: 5,
    attempts: 0,
    dependsOn: [],
    command: {program: 'node', args: ['-e', '1'], cwd: '.'},
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('legacy JSON task files migrate once into SQLite and the JSON files stay untouched', async () => {
  const dataRoot = await tempRoot();
  await fs.mkdir(path.join(dataRoot, 'tasks'), {recursive: true});
  const legacyFile = path.join(dataRoot, 'tasks', 'legacy-a.json');
  const legacyText = JSON.stringify(legacyTask('legacy-a'), null, 2) + '\n';
  await fs.writeFile(legacyFile, legacyText, 'utf8');
  const schedulerFile = path.join(dataRoot, 'scheduler.json');
  await fs.writeFile(schedulerFile, JSON.stringify({paused: true, maxTasksPerCycle: 7}, null, 2) + '\n', 'utf8');
  const first = await store.migrateFromJson({dataRoot});
  assert.equal(first.ok, true);
  assert.equal(first.alreadyMigrated, false);
  assert.equal(first.imported, 1);
  assert.equal(first.tasks, 1);
  const migrated = await store.getTask('legacy-a', {dataRoot});
  assert.equal(migrated.state, 'queued');
  assert.equal(migrated.id, 'legacy-a');
  const scheduler = await store.getSchedulerState({dataRoot});
  assert.equal(scheduler.paused, true);
  assert.equal(scheduler.maxTasksPerCycle, 7);
  const second = await store.migrateFromJson({dataRoot});
  assert.equal(second.alreadyMigrated, true);
  assert.equal(second.imported, 0);
  assert.equal(await fs.readFile(legacyFile, 'utf8'), legacyText);
  assert.equal(JSON.parse(await fs.readFile(schedulerFile, 'utf8')).paused, true);
  const names = await fs.readdir(dataRoot);
  assert.deepEqual(names.filter((name) => name.endsWith('.sqlite')), ['auto-suite.sqlite']);
  const status = store.databaseStatus({dataRoot});
  assert.equal(status.legacyImported, true);
  assert.equal(status.tasks, 1);
  assert.equal(status.schemaVersion, 1);
  assert.equal(status.path, autoDbPath(dataRoot));
});

test('a failed legacy migration leaves the database unchanged and un-migrated', async () => {
  const dataRoot = await tempRoot();
  await fs.mkdir(path.join(dataRoot, 'tasks'), {recursive: true});
  const goodFile = path.join(dataRoot, 'tasks', 'good.json');
  const badFile = path.join(dataRoot, 'tasks', 'bad.json');
  const goodText = JSON.stringify(legacyTask('good'), null, 2) + '\n';
  const badText = '{ this is not json';
  await fs.writeFile(goodFile, goodText, 'utf8');
  await fs.writeFile(badFile, badText, 'utf8');
  await assert.rejects(() => store.migrateFromJson({dataRoot}), /legacy_migration_failed:bad\.json/);
  const status = store.databaseStatus({dataRoot});
  assert.equal(status.tasks, 0, 'failed migration must not import a partial set of tasks');
  assert.equal(status.legacyImported, false);
  assert.equal(await fs.readFile(goodFile, 'utf8'), goodText);
  assert.equal(await fs.readFile(badFile, 'utf8'), badText);
  await fs.writeFile(badFile, JSON.stringify(legacyTask('bad'), null, 2) + '\n', 'utf8');
  const retry = await store.migrateFromJson({dataRoot});
  assert.equal(retry.ok, true);
  assert.equal(retry.imported, 2);
  assert.equal((await store.getTask('good', {dataRoot})).state, 'queued');
  assert.equal((await store.getTask('bad', {dataRoot})).state, 'queued');
});

test('database snapshot and rollback restore the earlier task state', async () => {
  const dataRoot = await tempRoot();
  const backupDir = await tempRoot('tgg-auto-persist-snap-');
  await store.createTask({id: 'snap-a', title: 'A', definitionId: 'echo', params: {text: 'a'}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
  await store.createTask({id: 'snap-b', title: 'B', definitionId: 'echo', params: {text: 'b'}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
  const snap = snapshotAutoDb(dataRoot, path.join(backupDir, 'auto-suite-snapshot.sqlite'));
  assert.equal(snap.bytes > 0, true);
  assert.equal(snap.sha256.length, 64);
  await store.createTask({id: 'snap-c', title: 'C', definitionId: 'echo', params: {text: 'c'}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
  assert.equal((await store.listTasks({dataRoot})).length, 3);
  const restored = restoreAutoDbSnapshot(dataRoot, snap.path);
  assert.equal(restored.ok, true);
  assert.equal(restored.info.tasks, 2);
  const tasks = await store.listTasks({dataRoot});
  assert.deepEqual(tasks.map((task) => task.id).sort(), ['snap-a', 'snap-b']);
  await store.createTask({id: 'snap-d', title: 'D', definitionId: 'echo', params: {text: 'd'}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
  assert.equal((await store.listTasks({dataRoot})).length, 3);
  await fs.rm(backupDir, {recursive: true, force: true}).catch(() => {});
});

test('the Recovery Engine database is refused and never modified by Auto Suite operations', async () => {
  const base = await tempRoot('tgg-auto-persist-iso-');
  const dataRoot = path.join(base, 'auto');
  const recoveryPath = path.join(base, 'recovery-engine.sqlite');
  const recoveryBytes = Buffer.from('RECOVERY-ENGINE-DATABASE-DO-NOT-TOUCH\n');
  await fs.writeFile(recoveryPath, recoveryBytes);
  const before = sha256(await fs.readFile(recoveryPath));
  assert.throws(() => assertIsolatedAutoDbPath(recoveryPath), /recovery_engine_db_forbidden/);
  assert.throws(() => assertIsolatedAutoDbPath(path.join(base, 'tgg-recovery.db')), /recovery_engine_db_forbidden/);
  assert.throws(() => assertIsolatedAutoDbPath(path.join(base, 'other.sqlite'), {env: {TGG_RECOVERY_ENGINE_DB: path.join(base, 'other.sqlite')}}), /recovery_engine_db_forbidden/);
  assert.throws(() => openAutoDb(dataRoot, {dbPath: recoveryPath}), /recovery_engine_db_forbidden/);
  assert.equal(autoDbPath(dataRoot).toLowerCase().endsWith('auto-suite.sqlite'), true);
  await store.createTask({id: 'iso-task', title: 'Iso', definitionId: 'echo', params: {text: 'iso'}, maxAttempts: 1}, {dataRoot, repoRoot: ROOT});
  const claimed = await store.claimNext({dataRoot, worker: 'test', leaseMs: 30000});
  await store.finishTask('iso-task', {state: 'done', result: {ok: true, exitCode: 0}}, {dataRoot, worker: 'test', leaseId: claimed.lease.leaseId, fence: claimed.fence});
  snapshotAutoDb(dataRoot, path.join(base, 'auto-snapshot.sqlite'));
  closeAutoDb(dataRoot);
  const after = sha256(await fs.readFile(recoveryPath));
  assert.equal(after, before, 'the Recovery Engine database must be byte-identical');
  const names = await fs.readdir(base);
  assert.equal(names.includes('recovery-engine.sqlite'), true);
});

test('renameWithRetry retries transient Windows locks without deleting the destination', async () => {
  const dir = await tempRoot('tgg-auto-lock-');
  const dest = path.join(dir, 'task.json');
  const tmp = path.join(dir, 'task.json.tmp');
  await fs.writeFile(dest, 'old', 'utf8');
  await fs.writeFile(tmp, 'new', 'utf8');
  let calls = 0;
  const flakyRename = async (from, to) => {
    calls += 1;
    if (calls <= 2) {
      const error = new Error('EPERM: operation not permitted, rename');
      error.code = 'EPERM';
      throw error;
    }
    await fs.rename(from, to);
  };
  const result = await renameWithRetry(tmp, dest, {renameImpl: flakyRename, baseDelayMs: 1});
  assert.equal(result.ok, true);
  assert.equal(result.attempts, 3);
  assert.equal(calls, 3);
  assert.equal(await fs.readFile(dest, 'utf8'), 'new');
  let hardCalls = 0;
  const hardFail = async () => {
    hardCalls += 1;
    const error = new Error('ENOENT: no such file or directory');
    error.code = 'ENOENT';
    throw error;
  };
  await assert.rejects(() => renameWithRetry('a.tmp', 'b.json', {renameImpl: hardFail, baseDelayMs: 1, attempts: 8}), /ENOENT/);
  assert.equal(hardCalls, 1, 'non-transient errors are not retried');
  let busyCalls = 0;
  const busyFail = async () => {
    busyCalls += 1;
    const error = new Error('EBUSY: resource busy or locked');
    error.code = 'EBUSY';
    throw error;
  };
  await assert.rejects(() => renameWithRetry('a.tmp', dest, {renameImpl: busyFail, baseDelayMs: 1, attempts: 4}), /EBUSY/);
  assert.equal(busyCalls, 4, 'retries are bounded');
  assert.equal(await fs.readFile(dest, 'utf8'), 'new', 'failed rename must not delete the destination');
  await fs.rm(dir, {recursive: true, force: true}).catch(() => {});
});

test('durableWrite keeps atomic replace under concurrent writes and leaves no temp files', async () => {
  const dir = await tempRoot('tgg-auto-durable-');
  const file = path.join(dir, 'state.json');
  await durableWrite(file, {n: 0});
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).n, 0);
  const results = await Promise.allSettled(Array.from({length: 6}, (_, i) => durableWrite(file, {n: i + 1})));
  assert.equal(results.every((row) => row.status === 'fulfilled'), true, 'all bounded concurrent writes must succeed');
  const parsed = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.ok(parsed.n >= 1 && parsed.n <= 6);
  const leftovers = (await fs.readdir(dir)).filter((name) => name.includes('.tmp-'));
  assert.deepEqual(leftovers, []);
  const dest = path.join(dir, 'guarded.json');
  await fs.writeFile(dest, '{"keep":true}', 'utf8');
  const alwaysLocked = async () => {
    const error = new Error('EPERM: locked');
    error.code = 'EPERM';
    throw error;
  };
  await assert.rejects(() => durableWrite(dest, {n: 99}, {renameImpl: alwaysLocked, attempts: 3, baseDelayMs: 1}), /EPERM/);
  assert.equal(await fs.readFile(dest, 'utf8'), '{"keep":true}', 'destination must be preserved when the rename fails');
  const afterFailure = (await fs.readdir(dir)).filter((name) => name.includes('.tmp-'));
  assert.deepEqual(afterFailure, []);
  await fs.rm(dir, {recursive: true, force: true}).catch(() => {});
});
