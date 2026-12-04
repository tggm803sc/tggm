import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { chmod, mkdtemp, readFile, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DiskProvider } from './disk-provider.js';
import { SandboxError } from './errors.js';
import { SandboxManager } from './manager.js';
import { STATE_VERSION, type Environment, type SandboxState, type Snapshot } from './types.js';

const roots: string[] = [];
async function tempRoot(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-forge-disk-'));
  roots.push(root);
  return root;
}
function env(id: string): Environment {
  const now = new Date();
  return { id, name: id, type: 'development', status: 'active', createdAt: now, updatedAt: now };
}
function state(environmentId: string, files: Record<string, string>): SandboxState {
  return { version: STATE_VERSION, environmentId, files, metadata: { suite: 'disk-test' } };
}
function snapshot(id: string, environmentId: string): Snapshot {
  return {
    id, name: id, createdAt: new Date(), environmentId, size: 0, checksum: 'test',
    fileCount: 0, excluded: [], stateVersion: STATE_VERSION,
  };
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('DiskProvider', () => {
  it('recovers environments, live state, and snapshots after provider restart', async () => {
    const root = await tempRoot();
    const first = new DiskProvider(root);
    await first.createEnvironment(env('env-1'));
    await first.writeState(state('env-1', { 'src/main.ts': 'export {}' }));
    await first.saveSnapshot(snapshot('snap-1', 'env-1'), state('env-1', { 'src/main.ts': 'export {}' }));

    const restarted = new DiskProvider(root);
    expect((await restarted.getEnvironment('env-1'))?.createdAt).toBeInstanceOf(Date);
    expect((await restarted.readState('env-1'))?.files['src/main.ts']).toBe('export {}');
    expect((await restarted.getSnapshot('snap-1'))?.createdAt).toBeInstanceOf(Date);
    expect((await restarted.getSnapshotState('snap-1'))?.metadata.suite).toBe('disk-test');
    expect(await restarted.listSnapshots('env-1')).toHaveLength(1);
  });

  it('detects a modified record instead of returning corrupted state', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.writeState(state('env-1', { a: 'original' }));
    await writeFile(path.join(root, 'states', 'env-1.json'), '{"formatVersion":1,"kind":"state","checksum":"bad","payload":{}}');
    await expect(provider.readState('env-1')).rejects.toMatchObject({ code: 'CHECKSUM_MISMATCH' });
  });

  it('fails closed on an unsupported storage format version', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.listEnvironments();
    await writeFile(path.join(root, 'format.json'), JSON.stringify({ formatVersion: 999 }));
    await expect(provider.listEnvironments()).rejects.toMatchObject({ code: 'VERSION_MISMATCH' });
  });

  it('rejects traversal and unsafe record identifiers', async () => {
    const provider = new DiskProvider(await tempRoot());
    await expect(provider.readState('../outside')).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    await expect(provider.getSnapshot('a/b')).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
  });

  it('rejects storage roots with group or other permissions on POSIX', async () => {
    if (process.platform === 'win32') return;
    const root = await tempRoot();
    await chmod(root, 0o755);
    await expect(new DiskProvider(root).listEnvironments()).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
  });

  it('rejects a symlinked managed storage directory', async () => {
    const root = await tempRoot();
    const outside = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.listEnvironments();
    await rm(path.join(root, 'states'), { recursive: true, force: true });
    await symlink(outside, path.join(root, 'states'), 'dir');
    await expect(provider.writeState(state('env-1', { a: 'x' }))).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
  });

  it('serializes concurrent writes from separate provider instances', async () => {
    const root = await tempRoot();
    await Promise.all(Array.from({ length: 20 }, (_, i) =>
      new DiskProvider(root).writeState(state('env-1', { value: String(i) }))
    ));
    const provider = new DiskProvider(root);
    const stored = await provider.readState('env-1');
    expect(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19'])
      .toContain(stored?.files.value);
  });

  it('excludes secret files from persistent live state by default', async () => {
    const root = await tempRoot();
    const manager = new SandboxManager(new DiskProvider(root));
    const created = await manager.createEnvironment({
      id: 'env-secret',
      name: 'secret test',
      files: { '.env': 'TOKEN=do-not-copy', 'src/app.ts': 'safe' },
    });
    const snap = await manager.createSnapshot(created.id, 'baseline');
    const restarted = new DiskProvider(root);
    expect((await restarted.readState(created.id))?.files['.env']).toBeUndefined();
    expect((await restarted.getSnapshotState(snap.id))?.files['.env']).toBeUndefined();
  });

  it('rejects symlinked record files', async () => {
    const root = await tempRoot();
    const outside = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.writeState(state('env-1', { safe: 'value' }));
    const outsideFile = path.join(outside, 'outside.json');
    await writeFile(outsideFile, 'sensitive external data');
    await rm(path.join(root, 'states', 'env-1.json'));
    await symlink(outsideFile, path.join(root, 'states', 'env-1.json'), 'file');
    await expect(provider.readState('env-1')).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
  });

  it('fails closed on a dead-owner lock instead of reclaiming it by age', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.listEnvironments();
    const lock = path.join(root, '.tgg-forge.lock');
    await writeFile(lock, JSON.stringify({ pid: 2147483647, ownerToken: 'abandoned-owner', createdAt: 1 }));
    await chmod(lock, 0o600);
    const stale = new Date(Date.now() - 120_000);
    await utimes(lock, stale, stale);
    await expect(provider.listEnvironments()).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
    expect(JSON.parse(await readFile(lock, 'utf8')).ownerToken).toBe('abandoned-owner');
  });

  it('does not expose previously opted-in secrets through a default provider', async () => {
    const root = await tempRoot();
    const optedIn = new DiskProvider(root, { includeSecrets: true });
    const secretState = state('env-opted-in', { '.env': 'TOKEN=private', 'src/app.ts': 'safe' });
    await optedIn.writeState(secretState);
    await optedIn.saveSnapshot(snapshot('snap-secret', 'env-opted-in'), secretState);

    const defaultProvider = new DiskProvider(root);
    expect((await defaultProvider.readState('env-opted-in'))?.files['.env']).toBeUndefined();
    await expect(defaultProvider.getSnapshotState('snap-secret')).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
    await expect(defaultProvider.saveSnapshot(snapshot('snap-rejected', 'env-opted-in'), secretState))
      .rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
  });

  it('supports explicit secret persistence opt-in', async () => {
    const provider = new DiskProvider(await tempRoot(), { includeSecrets: true });
    await provider.writeState(state('env-opt-in', { '.env': 'TOKEN=explicit-opt-in' }));
    expect((await provider.readState('env-opt-in'))?.files['.env']).toBe('TOKEN=explicit-opt-in');
  });

  it('rolls back every record when a multi-record transaction fails', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    await expect(provider.transaction(async () => {
      await provider.createEnvironment(env('env-atomic'));
      await provider.writeState(state('env-atomic', { value: 'partial' }));
      throw new Error('simulated process failure');
    })).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
    expect(await provider.getEnvironment('env-atomic')).toBeUndefined();
    expect(await provider.readState('env-atomic')).toBeUndefined();
    expect(await readFile(path.join(root, '.tgg-forge.transaction.json')).catch(() => '')).toBe('');
  });

  it('replays a durable before-image journal after a simulated process crash', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.writeState(state('env-replay', { value: 'before' }));
    const beforeImage = await readFile(path.join(root, 'states', 'env-replay.json'));
    const payload = {
      version: 1,
      entries: [{ path: 'states/env-replay.json', content: beforeImage.toString('base64') }],
    };
    const checksum = createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');
    await writeFile(path.join(root, '.tgg-forge.transaction.json'), JSON.stringify({ version: 1, checksum, payload }));
    await chmod(path.join(root, '.tgg-forge.transaction.json'), 0o600);
    const changed = { version: STATE_VERSION, environmentId: 'env-replay', files: { value: 'after' }, metadata: { suite: 'disk-test' } };
    const recordPayload = changed;
    const recordChecksum = createHash('sha256').update(JSON.stringify(recordPayload), 'utf8').digest('hex');
    await writeFile(path.join(root, 'states', 'env-replay.json'), JSON.stringify({
      formatVersion: 1, kind: 'state', checksum: recordChecksum, payload: recordPayload,
    }));
    const restarted = new DiskProvider(root);
    expect((await restarted.readState('env-replay'))?.files.value).toBe('before');
    expect((await restarted.readState('env-replay'))?.files.value).toBe('before');
  });

  it('runs manager create, snapshot, restore, and clone flows through journaled transactions', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    const manager = new SandboxManager(provider);
    const created = await manager.createEnvironment({
      id: 'env-manager-transaction',
      name: 'manager transaction',
      files: { 'src/app.ts': 'before' },
    });
    const saved = await manager.createSnapshot(created.id, 'baseline');
    await provider.writeState(state(created.id, { 'src/app.ts': 'after' }));
    await manager.restoreSnapshot(created.id, saved.id);
    expect((await provider.readState(created.id))?.files['src/app.ts']).toBe('before');
    const clone = await manager.cloneEnvironment(created.id, 'transaction clone');
    expect((await provider.readState(clone.id))?.files['src/app.ts']).toBe('before');
    expect(await readFile(path.join(root, '.tgg-forge.transaction.json')).catch(() => '')).toBe('');
  });

  it('fails closed when a transaction journal is corrupt', async () => {
    const root = await tempRoot();
    await new DiskProvider(root).listEnvironments();
    await writeFile(path.join(root, '.tgg-forge.transaction.json'), '{"version":1,"checksum":"bad","payload":{}}');
    await chmod(path.join(root, '.tgg-forge.transaction.json'), 0o600);
    await expect(new DiskProvider(root).listEnvironments()).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
  });

  it('fails closed on abandoned temporary files left by an interrupted write', async () => {
    const root = await tempRoot();
    const provider = new DiskProvider(root);
    await provider.createEnvironment(env('env-1'));
    await writeFile(path.join(root, 'environments', '.env-1.123e4567-e89b-12d3-a456-426614174000.tmp'), 'partial');
    await expect(provider.listEnvironments()).rejects.toMatchObject({ code: 'PROVIDER_ERROR' });
  });

  it('rejects duplicate environment and snapshot identifiers', async () => {
    const provider = new DiskProvider(await tempRoot());
    await provider.createEnvironment(env('env-1'));
    await expect(provider.createEnvironment(env('env-1'))).rejects.toMatchObject({ code: 'ALREADY_EXISTS' });
    await provider.saveSnapshot(snapshot('snap-1', 'env-1'), state('env-1', {}));
    await expect(provider.saveSnapshot(snapshot('snap-1', 'env-1'), state('env-1', {})))
      .rejects.toMatchObject({ code: 'ALREADY_EXISTS' });
  });
});
