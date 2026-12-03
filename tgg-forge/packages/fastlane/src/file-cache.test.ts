import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileCacheAdapter } from './file-cache.js';

const roots: string[] = [];
async function tempRoot(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-fastlane-cache-'));
  roots.push(root);
  return root;
}
afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('FileCacheAdapter', () => {
  it('persists JSON values across adapter instances', async () => {
    const root = await tempRoot();
    const first = new FileCacheAdapter(root);
    await first.set('build:main', { hash: 'abc123', files: ['a.ts'] }, 60);
    const restarted = new FileCacheAdapter(root);
    expect(await restarted.get('build:main')).toEqual({ hash: 'abc123', files: ['a.ts'] });
  });

  it('returns null for a missing key and expired entries', async () => {
    vi.useFakeTimers();
    const root = await tempRoot();
    const cache = new FileCacheAdapter(root);
    expect(await cache.get('missing')).toBeNull();
    await cache.set('short-lived', 'value', 1);
    expect(await cache.get('short-lived')).toBe('value');
    vi.advanceTimersByTime(1001);
    expect(await cache.get('short-lived')).toBeNull();
  });

  it('rejects invalid TTL values', async () => {
    const cache = new FileCacheAdapter(await tempRoot());
    await expect(cache.set('key', 'value', 0)).rejects.toThrow(/TTL/);
  });
});
