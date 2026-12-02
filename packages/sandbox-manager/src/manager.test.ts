import { describe, it, expect } from 'vitest';
import { SandboxManager, diffFiles } from './manager.js';
import { InMemoryProvider } from './provider.js';
import { SandboxError } from './errors.js';
import { checksumFiles } from './checksum.js';
import { STATE_VERSION, type SandboxState } from './types.js';

function makeManager(): SandboxManager {
  return new SandboxManager(new InMemoryProvider());
}

describe('SandboxManager', () => {
  describe('createEnvironment', () => {
    it('creates an active environment with a checksum', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      expect(e.id).toMatch(/^env-/);
      expect(e.status).toBe('active');
      expect(e.checksum).toBe(checksumFiles({ 'a.ts': 'a' }));
    });

    it('requires a name', async () => {
      const m = makeManager();
      await expect(m.createEnvironment({ name: '  ' })).rejects.toMatchObject({
        code: 'INVALID_ARGUMENT',
      });
    });

    it('keeps secrets in live state but excludes them from the checksum', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { '.env': 'X=1', 'a.ts': 'a' } });
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const state = await provider.readState(e.id);
      // Live sandbox retains the secret ...
      expect(Object.keys(state!.files).sort()).toEqual(['.env', 'a.ts']);
      // ... but the checksum covers only non-secret content.
      expect(e.checksum).toBe(checksumFiles({ 'a.ts': 'a' }));
    });
  });

  describe('createSnapshot', () => {
    it('captures a checksummed, secret-free snapshot', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({
        name: 'dev',
        files: { 'a.ts': 'a', 'b.ts': 'b', '.env': 'SECRET=1' },
      });
      const s = await m.createSnapshot(e.id, 'snap-1');
      expect(s.id).toMatch(/^snap-/);
      expect(s.environmentId).toBe(e.id);
      expect(s.fileCount).toBe(2);
      expect(s.checksum).toBe(checksumFiles({ 'a.ts': 'a', 'b.ts': 'b' }));
      expect(s.size).toBe(2);
      expect(s.excluded).toEqual(['.env']);
      expect(s.stateVersion).toBe(STATE_VERSION);
    });

    it('produces identical checksums for identical content', async () => {
      const m = makeManager();
      const e1 = await m.createEnvironment({ name: 'a', files: { 'x': '1' } });
      const e2 = await m.createEnvironment({ name: 'b', files: { 'x': '1' } });
      const s1 = await m.createSnapshot(e1.id, 's1');
      const s2 = await m.createSnapshot(e2.id, 's2');
      expect(s1.checksum).toBe(s2.checksum);
    });

    it('can include secrets when explicitly requested', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { '.env': 'X=1' } });
      const s = await m.createSnapshot(e.id, 'with-secrets', { includeSecrets: true });
      expect(s.fileCount).toBe(1);
      expect(s.excluded).toEqual([]);
    });

    it('requires a name', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev' });
      await expect(m.createSnapshot(e.id, '')).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    });

    it('fails when the environment does not exist', async () => {
      const m = makeManager();
      await expect(m.createSnapshot('missing', 's')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('rejects an unsupported state version', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev' });
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const bad: SandboxState = { version: 999, environmentId: e.id, files: {}, metadata: {} };
      await provider.writeState(bad);
      await expect(m.createSnapshot(e.id, 's')).rejects.toMatchObject({
        code: 'VERSION_MISMATCH',
      });
    });
  });

  describe('restoreSnapshot', () => {
    it('restores file state from a snapshot', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      // Mutate live state.
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const cur = await provider.readState(e.id);
      cur!.files['a.ts'] = 'CHANGED';
      await provider.writeState(cur!);
      const restored = await m.restoreSnapshot(e.id, s.id);
      expect(restored.snapshotId).toBe(s.id);
      const state = await provider.readState(e.id);
      expect(state!.files).toEqual({ 'a.ts': 'a' });
    });

    it('preserves secret files across restore', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a', '.env': 'OLD' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const cur = await provider.readState(e.id);
      cur!.files['.env'] = 'NEW';
      await provider.writeState(cur!);
      await m.restoreSnapshot(e.id, s.id);
      const after = await provider.readState(e.id);
      expect(after!.files['.env']).toBe('NEW');
      expect(after!.files['a.ts']).toBe('a');
    });

    it('fails closed on a tampered snapshot', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const st = await provider.getSnapshotState(s.id);
      st!.files['a.ts'] = 'TAMPERED';
      // Simulate on-disk tampering by overwriting the stored snapshot state.
      await (provider as unknown as { snapshots: Map<string, unknown> }).snapshots.set(s.id, {
        snapshot: s,
        state: st,
      });
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'CHECKSUM_MISMATCH',
      });
    });

    it('rejects a snapshot from a different environment', async () => {
      const m = makeManager();
      const e1 = await m.createEnvironment({ name: 'a' });
      const e2 = await m.createEnvironment({ name: 'b' });
      const s = await m.createSnapshot(e1.id, 's1');
      await expect(m.restoreSnapshot(e2.id, s.id)).rejects.toMatchObject({
        code: 'INVALID_ARGUMENT',
      });
    });

    it('fails when the snapshot does not exist', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev' });
      await expect(m.restoreSnapshot(e.id, 'nope')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('cloneEnvironment', () => {
    it('clones state into a new independent environment', async () => {
      const m = makeManager();
      const src = await m.createEnvironment({ name: 'src', files: { 'a.ts': 'a' } });
      const clone = await m.cloneEnvironment(src.id, 'clone');
      expect(clone.id).not.toBe(src.id);
      expect(clone.name).toBe('clone');
      expect(clone.checksum).toBe(checksumFiles({ 'a.ts': 'a' }));
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const st = await provider.readState(clone.id);
      expect(st!.files).toEqual({ 'a.ts': 'a' });
      // Independence: mutating the clone must not affect the source.
      st!.files['a.ts'] = 'changed';
      await provider.writeState(st!);
      expect((await provider.readState(src.id))!.files).toEqual({ 'a.ts': 'a' });
    });

    it('requires a name', async () => {
      const m = makeManager();
      const src = await m.createEnvironment({ name: 'src' });
      await expect(m.cloneEnvironment(src.id, '')).rejects.toMatchObject({
        code: 'INVALID_ARGUMENT',
      });
    });

    it('fails when the source does not exist', async () => {
      const m = makeManager();
      await expect(m.cloneEnvironment('missing', 'c')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('detectDrift', () => {
    it('reports no drift when nothing changed', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      await m.createSnapshot(e.id, 's1');
      const d = await m.detectDrift(e.id);
      expect(d.hasDrift).toBe(false);
      expect(d.changes).toEqual([]);
      expect(d.currentChecksum).toBe(d.snapshotChecksum);
    });

    it('detects added, modified and removed files', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a', 'b.ts': 'b' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const cur = await provider.readState(e.id);
      cur!.files['a.ts'] = 'MOD'; // modified
      delete cur!.files['b.ts']; // removed
      cur!.files['c.ts'] = 'c'; // added
      await provider.writeState(cur!);
      const d = await m.detectDrift(e.id, s.id);
      expect(d.hasDrift).toBe(true);
      expect(d.changes).toEqual([
        { path: 'a.ts', type: 'modified' },
        { path: 'b.ts', type: 'removed' },
        { path: 'c.ts', type: 'added' },
      ]);
    });

    it('uses the latest snapshot when none is given', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': '1' } });
      const s1 = await m.createSnapshot(e.id, 's1');
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const cur = await provider.readState(e.id);
      cur!.files['a.ts'] = '2';
      await provider.writeState(cur!);
      await m.createSnapshot(e.id, 's2');
      const d = await m.detectDrift(e.id);
      expect(d.snapshotId).not.toBe(s1.id);
      expect(d.hasDrift).toBe(false);
    });

    it('ignores secret files in the comparison', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a', '.env': 'OLD' } });
      await m.createSnapshot(e.id, 's1');
      const provider = (m as unknown as { provider: InMemoryProvider }).provider;
      const cur = await provider.readState(e.id);
      cur!.files['.env'] = 'CHANGED';
      await provider.writeState(cur!);
      const d = await m.detectDrift(e.id);
      expect(d.hasDrift).toBe(false);
    });

    it('fails when there are no snapshots', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev' });
      await expect(m.detectDrift(e.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('listSnapshots', () => {
    it('returns snapshots for an environment', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev' });
      await m.createSnapshot(e.id, 's1');
      await m.createSnapshot(e.id, 's2');
      const snaps = await m.listSnapshots(e.id);
      expect(snaps).toHaveLength(2);
    });
  });

  describe('diffFiles', () => {
    it('computes added/modified/removed deterministically', () => {
      const base = { a: '1', b: '2' };
      const head = { b: '3', c: '4' };
      expect(diffFiles(base, head)).toEqual([
        { path: 'a', type: 'removed' },
        { path: 'b', type: 'modified' },
        { path: 'c', type: 'added' },
      ]);
    });
  });

  describe('error type', () => {
    it('exposes a stable code and is instanceof SandboxError', async () => {
      const m = makeManager();
      try {
        await m.createSnapshot('missing', 's');
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(SandboxError);
        expect((e as SandboxError).code).toBe('NOT_FOUND');
      }
    });
  });
});