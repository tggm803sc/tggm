import { describe, it, expect } from 'vitest';
import { createSnapshot, restoreSnapshot, cloneEnvironment, detectDrift } from './index.js';

describe('Sandbox Manager', () => {
  it('creates a snapshot with valid id', async () => {
    const s = await createSnapshot('env-1', 'test-snapshot');
    expect(s.id).toMatch(/^snap-/);
    expect(s.name).toBe('test-snapshot');
    expect(s.environmentId).toBe('env-1');
    expect(s.createdAt).toBeInstanceOf(Date);
  });

  it('restores environment from snapshot', async () => {
    const e = await restoreSnapshot('env-1', 'snap-123');
    expect(e.id).toBe('env-1');
    expect(e.snapshotId).toBe('snap-123');
    expect(e.status).toBe('active');
  });

  it('clones environment with new id', async () => {
    const e = await cloneEnvironment('env-1', 'cloned-env');
    expect(e.id).toMatch(/^env-/);
    expect(e.name).toBe('cloned-env');
    expect(e.id).not.toBe('env-1');
  });

  it('returns drift status', async () => {
    const r = await detectDrift('env-1');
    expect(r).toHaveProperty('hasDrift');
    expect(Array.isArray(r.changes)).toBe(true);
  });
});