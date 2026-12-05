import { describe, it, expect } from 'vitest';
import { SandboxManager, diffFiles } from './manager.js';
import { InMemoryProvider } from './provider.js';
import { SandboxError } from './errors.js';
import { checksumFiles, snapshotIntegrityChecksum, snapshotPayloadSize } from './checksum.js';
import { STATE_VERSION, type SandboxState } from './types.js';

function makeManager(): SandboxManager {
  return new SandboxManager(new InMemoryProvider());
}

function getProvider(m: SandboxManager): InMemoryProvider {
  return (m as unknown as { provider: InMemoryProvider }).provider;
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
      // Integrity checksum binds identity, version, metadata and content.
      expect(s.checksum).toBe(
        snapshotIntegrityChecksum({
          id: s.id,
          environmentId: e.id,
          stateVersion: STATE_VERSION,
          metadata: {},
          files: { 'a.ts': 'a', 'b.ts': 'b' },
        })
      );
      // Size is the UTF-8 byte length of the canonical snapshot payload
      // (version, id, environment, metadata, files), not just file contents.
      const expectedSize = snapshotPayloadSize({
        id: s.id,
        environmentId: e.id,
        stateVersion: STATE_VERSION,
        metadata: {},
        files: { 'a.ts': 'a', 'b.ts': 'b' },
      });
      expect(s.size).toBe(expectedSize);
      expect(s.excluded).toEqual(['.env']);
      expect(s.stateVersion).toBe(STATE_VERSION);
    });

    it('binds snapshot identity into the checksum (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'a', files: { x: '1' } });
      const s1 = await m.createSnapshot(e.id, 's1');
      const s2 = await m.createSnapshot(e.id, 's2');
      // Same content, different identity -> different integrity checksums.
      expect(s1.checksum).not.toBe(s2.checksum);
      expect(s1.checksum).toBe(
        snapshotIntegrityChecksum({
          id: s1.id,
          environmentId: e.id,
          stateVersion: STATE_VERSION,
          metadata: {},
          files: { x: '1' },
        })
      );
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

    it('detects metadata tampering via bound integrity checksum (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      const st = await provider.getSnapshotState(s.id);
      st!.metadata = { injected: true };
      await (provider as unknown as { snapshots: Map<string, unknown> }).snapshots.set(s.id, {
        snapshot: s,
        state: st,
      });
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'CHECKSUM_MISMATCH',
      });
    });

    it('detects snapshot identity tampering via bound integrity checksum (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      const tampered = { ...s, id: 'snap-forged' };
      await (provider as unknown as { snapshots: Map<string, unknown> }).snapshots.set(s.id, {
        snapshot: tampered,
        state: await provider.getSnapshotState(s.id),
      });
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'CHECKSUM_MISMATCH',
      });
    });

    it('detects state-version tampering via bound integrity checksum (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      const tampered = { ...s, stateVersion: 2 };
      await (provider as unknown as { snapshots: Map<string, unknown> }).snapshots.set(s.id, {
        snapshot: tampered,
        state: await provider.getSnapshotState(s.id),
      });
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'CHECKSUM_MISMATCH',
      });
    });

    it('rejects snapshot state with mismatched environmentId (fix 1)', async () => {
      const m = makeManager();
      const e1 = await m.createEnvironment({ name: 'a', files: { 'a.ts': 'a' } });
      const e2 = await m.createEnvironment({ name: 'b', files: { 'b.ts': 'b' } });
      const s = await m.createSnapshot(e1.id, 's1');
      const provider = getProvider(m);
      // Tamper only the stored state's environmentId, leaving snapshot record/checksum intact
      const st = await provider.getSnapshotState(s.id);
      st!.environmentId = e2.id;
      await (provider as unknown as { snapshots: Map<string, unknown> }).snapshots.set(s.id, {
        snapshot: s,
        state: st,
      });
      await expect(m.restoreSnapshot(e1.id, s.id)).rejects.toMatchObject({
        code: 'CHECKSUM_MISMATCH',
      });
    });

    it('fails closed when live state has mismatched environmentId (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      // Tamper the live state's environmentId
      const cur = await provider.readState(e.id);
      cur!.environmentId = 'other-env';
      await provider.writeState(cur!);
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'STATE_OWNERSHIP_MISMATCH',
      });
    });

    it('fails closed when live state has unsupported version (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      // Tamper the live state's version
      const cur = await provider.readState(e.id);
      cur!.version = 999;
      await provider.writeState(cur!);
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'VERSION_MISMATCH',
      });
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

    it('excludes secret files from cloned state by default (fix 1)', async () => {
      const m = makeManager();
      const src = await m.createEnvironment({
        name: 'src',
        files: { 'a.ts': 'a', '.env': 'SECRET=1', 'cert.pem': 'KEY' },
      });
      const clone = await m.cloneEnvironment(src.id, 'clone');
      const provider = getProvider(m);
      const st = await provider.readState(clone.id);
      // Cloned state must not contain any secret files.
      expect(st!.files).toEqual({ 'a.ts': 'a' });
      expect(clone.checksum).toBe(checksumFiles({ 'a.ts': 'a' }));
      // The source keeps its secrets untouched.
      const srcState = await provider.readState(src.id);
      expect(srcState!.files['.env']).toBe('SECRET=1');
      expect(srcState!.files['cert.pem']).toBe('KEY');
    });

    it('copies secret files when includeSecrets is true', async () => {
      const m = makeManager();
      const src = await m.createEnvironment({ name: 'src', files: { 'a.ts': 'a', '.env': 'X=1' } });
      const clone = await m.cloneEnvironment(src.id, 'clone', { includeSecrets: true });
      const st = await getProvider(m).readState(clone.id);
      expect(st!.files['.env']).toBe('X=1');
      expect(st!.files['a.ts']).toBe('a');
    });

    it('rolls back the new environment when clone state persistence fails', async () => {
      class FailingSecondWriteProvider extends InMemoryProvider {
        private writes = 0;
        override async writeState(state: SandboxState): Promise<void> {
          this.writes += 1;
          if (this.writes === 2) throw new Error('simulated disk full');
          await super.writeState(state);
        }
      }
      const provider = new FailingSecondWriteProvider();
      const manager = new SandboxManager(provider);
      const source = await manager.createEnvironment({ name: 'source', files: { 'a.ts': 'a' } });
      await expect(manager.cloneEnvironment(source.id, 'clone')).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
      });
      expect((await provider.listEnvironments()).map((environment) => environment.id)).toEqual([source.id]);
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

    it('fails closed when live state is missing, even with an empty baseline (fix 3)', async () => {
      const m = makeManager();
      // Empty baseline: snapshot of an environment with zero files.
      const e = await m.createEnvironment({ name: 'dev' });
      const s = await m.createSnapshot(e.id, 'empty');
      // Remove the live state entirely.
      await (getProvider(m) as unknown as { states: Map<string, unknown> }).states.delete(e.id);
      // Must fail closed rather than reporting "no drift" against an empty baseline.
      await expect(m.detectDrift(e.id, s.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    it('reports no drift for an empty baseline vs present empty live state', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev' });
      const s = await m.createSnapshot(e.id, 'empty');
      const d = await m.detectDrift(e.id, s.id);
      expect(d.hasDrift).toBe(false);
      expect(d.changes).toEqual([]);
    });

    it('fails closed when snapshot state has mismatched environmentId (fix 1)', async () => {
      const m = makeManager();
      const e1 = await m.createEnvironment({ name: 'a', files: { 'a.ts': 'a' } });
      const e2 = await m.createEnvironment({ name: 'b', files: { 'b.ts': 'b' } });
      const s = await m.createSnapshot(e1.id, 's1');
      const provider = getProvider(m);
      // Tamper only the stored state's environmentId
      const st = await provider.getSnapshotState(s.id);
      st!.environmentId = e2.id;
      await (provider as unknown as { snapshots: Map<string, unknown> }).snapshots.set(s.id, {
        snapshot: s,
        state: st,
      });
      await expect(m.detectDrift(e1.id, s.id)).rejects.toMatchObject({
        code: 'CHECKSUM_MISMATCH',
      });
    });

    it('fails closed when live state has mismatched environmentId (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      // Tamper the live state's environmentId
      const cur = await provider.readState(e.id);
      cur!.environmentId = 'other-env';
      await provider.writeState(cur!);
      await expect(m.detectDrift(e.id, s.id)).rejects.toMatchObject({
        code: 'STATE_OWNERSHIP_MISMATCH',
      });
    });

    it('fails closed when live state has unsupported version (fix 4)', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const s = await m.createSnapshot(e.id, 's1');
      const provider = getProvider(m);
      // Tamper the live state's version
      const cur = await provider.readState(e.id);
      cur!.version = 999;
      await provider.writeState(cur!);
      await expect(m.detectDrift(e.id, s.id)).rejects.toMatchObject({
        code: 'VERSION_MISMATCH',
      });
    });

    it('rejects snapshot from another environment (cross-environment drift not allowed)', async () => {
      const m = makeManager();
      const e1 = await m.createEnvironment({ name: 'a', files: { 'a.ts': 'a' } });
      const e2 = await m.createEnvironment({ name: 'b', files: { 'b.ts': 'b' } });
      const s = await m.createSnapshot(e1.id, 's1');
      await expect(m.detectDrift(e2.id, s.id)).rejects.toMatchObject({
        code: 'INVALID_ARGUMENT',
      });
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

  describe('partial failure handling (fault injection)', () => {
    it('createEnvironment rolls back on writeState failure', async () => {
      const provider = new InMemoryProvider();
      const m = new SandboxManager(provider);
      // Make writeState fail
      provider.writeState = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated writeState failure');
      };
      const result = m.createEnvironment({ name: 'dev' });
      await expect(result).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
      });
      // Environment should be rolled back - get the generated ID from the rejected promise
      try {
        await result;
      } catch (e) {
        // The environment ID is generated, not the name. We can't easily get it here,
        // but we can verify no environments exist.
        const envs = await provider.listEnvironments();
        expect(envs).toHaveLength(0);
      }
    });

    it('createEnvironment throws PARTIAL_FAILURE if rollback also fails', async () => {
      const provider = new InMemoryProvider();
      const m = new SandboxManager(provider);
      provider.writeState = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated writeState failure');
      };
      provider.deleteEnvironment = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated deleteEnvironment failure');
      };
      await expect(m.createEnvironment({ name: 'dev' })).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
        detail: expect.objectContaining({ rollbackError: expect.any(Error) }),
      });
    });

    it('createSnapshot rolls back on updateEnvironment failure', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const provider = getProvider(m);
      // Make updateEnvironment fail
      provider.updateEnvironment = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated updateEnvironment failure');
      };
      const result = m.createSnapshot(e.id, 'snap');
      await expect(result).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
      });
      // Snapshot should be rolled back - verify no snapshots exist for this environment
      const snaps = await provider.listSnapshots(e.id);
      expect(snaps).toHaveLength(0);
    });

    it('createSnapshot throws PARTIAL_FAILURE if rollback also fails', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'a' } });
      const provider = getProvider(m);
      provider.updateEnvironment = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated updateEnvironment failure');
      };
      provider.deleteSnapshot = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated deleteSnapshot failure');
      };
      await expect(m.createSnapshot(e.id, 'snap')).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
        detail: expect.objectContaining({ rollbackError: expect.any(Error) }),
      });
    });

    it('restoreSnapshot rolls back on updateEnvironment failure', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'original' } });
      const s = await m.createSnapshot(e.id, 'snap');
      // Mutate live state
      const provider = getProvider(m);
      const cur = await provider.readState(e.id);
      cur!.files['a.ts'] = 'mutated';
      await provider.writeState(cur!);
      // Make updateEnvironment fail
      provider.updateEnvironment = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated updateEnvironment failure');
      };
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
      });
      // State should be rolled back to mutated (pre-restore) state
      const after = await provider.readState(e.id);
      expect(after!.files['a.ts']).toBe('mutated');
    });

    it('restoreSnapshot throws PARTIAL_FAILURE if rollback also fails', async () => {
      const m = makeManager();
      const e = await m.createEnvironment({ name: 'dev', files: { 'a.ts': 'original' } });
      const s = await m.createSnapshot(e.id, 'snap');
      const provider = getProvider(m);
      // Mutate live state
      const cur = await provider.readState(e.id);
      cur!.files['a.ts'] = 'mutated';
      await provider.writeState(cur!);
      // Make updateEnvironment fail
      provider.updateEnvironment = async () => {
        throw new SandboxError('PROVIDER_ERROR', 'simulated updateEnvironment failure');
      };
      // Make writeState fail ONLY during rollback (after the first successful writeState)
      let writeStateCallCount = 0;
      const originalWriteState = provider.writeState.bind(provider);
      provider.writeState = async (state: any) => {
        writeStateCallCount++;
        if (writeStateCallCount === 2) {
          // Second call is the rollback - make it fail
          throw new SandboxError('PROVIDER_ERROR', 'simulated writeState failure during rollback');
        }
        return originalWriteState(state);
      };
      await expect(m.restoreSnapshot(e.id, s.id)).rejects.toMatchObject({
        code: 'PARTIAL_FAILURE',
        detail: expect.objectContaining({ rollbackError: expect.any(Error) }),
      });
    });
  });
});