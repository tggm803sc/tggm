import { describe, it, expect } from 'vitest';
import { InMemoryProvider } from './provider.js';
import { SandboxError } from './errors.js';
import { STATE_VERSION, type Environment, type SandboxState, type Snapshot } from './types.js';

function env(id: string): Environment {
  const now = new Date();
  return { id, name: id, type: 'development', status: 'active', createdAt: now, updatedAt: now };
}

function state(environmentId: string, files: Record<string, string>): SandboxState {
  return { version: STATE_VERSION, environmentId, files, metadata: {} };
}

function snap(id: string, environmentId: string): Snapshot {
  return {
    id,
    name: id,
    createdAt: new Date(),
    environmentId,
    size: 0,
    checksum: 'x',
    fileCount: 0,
    excluded: [],
    stateVersion: STATE_VERSION,
  };
}

describe('InMemoryProvider', () => {
  it('creates and reads environments', async () => {
    const p = new InMemoryProvider();
    await p.createEnvironment(env('env-1'));
    expect(await p.getEnvironment('env-1')).toBeDefined();
    expect(await p.getEnvironment('missing')).toBeUndefined();
    expect(await p.listEnvironments()).toHaveLength(1);
  });

  it('rejects duplicate environments', async () => {
    const p = new InMemoryProvider();
    await p.createEnvironment(env('env-1'));
    await expect(p.createEnvironment(env('env-1'))).rejects.toBeInstanceOf(SandboxError);
  });

  it('updates only existing environments', async () => {
    const p = new InMemoryProvider();
    await expect(p.updateEnvironment(env('nope'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('reads and writes state', async () => {
    const p = new InMemoryProvider();
    expect(await p.readState('env-1')).toBeUndefined();
    await p.writeState(state('env-1', { a: '1' }));
    expect((await p.readState('env-1'))?.files).toEqual({ a: '1' });
  });

  it('saves and retrieves snapshots with their state', async () => {
    const p = new InMemoryProvider();
    const s = snap('snap-1', 'env-1');
    await p.saveSnapshot(s, state('env-1', { a: '1' }));
    expect(await p.getSnapshot('snap-1')).toBeDefined();
    expect((await p.getSnapshotState('snap-1'))?.files).toEqual({ a: '1' });
    expect(await p.listSnapshots('env-1')).toHaveLength(1);
    expect(await p.listSnapshots('other')).toHaveLength(0);
  });

  it('rejects duplicate snapshot ids', async () => {
    const p = new InMemoryProvider();
    const s = snap('snap-1', 'env-1');
    await p.saveSnapshot(s, state('env-1', {}));
    await expect(p.saveSnapshot(s, state('env-1', {}))).rejects.toMatchObject({
      code: 'ALREADY_EXISTS',
    });
  });

  it('deletes environments and their state', async () => {
    const p = new InMemoryProvider();
    await p.createEnvironment(env('env-1'));
    await p.writeState(state('env-1', { a: '1' }));
    await p.deleteEnvironment('env-1');
    expect(await p.getEnvironment('env-1')).toBeUndefined();
    expect(await p.readState('env-1')).toBeUndefined();
  });

  it('rejects deleting non-existent environment', async () => {
    const p = new InMemoryProvider();
    await expect(p.deleteEnvironment('missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('deletes snapshots', async () => {
    const p = new InMemoryProvider();
    const s = snap('snap-1', 'env-1');
    await p.saveSnapshot(s, state('env-1', { a: '1' }));
    await p.deleteSnapshot('snap-1');
    expect(await p.getSnapshot('snap-1')).toBeUndefined();
    expect(await p.getSnapshotState('snap-1')).toBeUndefined();
  });

  it('rejects deleting non-existent snapshot', async () => {
    const p = new InMemoryProvider();
    await expect(p.deleteSnapshot('missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('deletes state', async () => {
    const p = new InMemoryProvider();
    await p.writeState(state('env-1', { a: '1' }));
    await p.deleteState('env-1');
    expect(await p.readState('env-1')).toBeUndefined();
  });

  it('rejects deleting non-existent state', async () => {
    const p = new InMemoryProvider();
    await expect(p.deleteState('missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});