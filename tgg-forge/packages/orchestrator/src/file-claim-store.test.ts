import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileTaskClaimStore } from './file-claim-store.js';

const roots: string[] = [];
async function tempRoot(): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'tgg-forge-claims-'));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('FileTaskClaimStore', () => {
  it('allows exactly one winner across concurrent store instances', async () => {
    const root = await tempRoot();
    const stores = Array.from({ length: 12 }, () => new FileTaskClaimStore(root));
    const results = await Promise.all(stores.map((store, index) => store.claim('task-1', `agent-${index}`)));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('keeps claims durable across adapter instances', async () => {
    const root = await tempRoot();
    expect(await new FileTaskClaimStore(root).claim('task-restart', 'kilo')).toBe(true);
    expect(await new FileTaskClaimStore(root).claim('task-restart', 'freebuff')).toBe(false);
  });

  it('hashes task identifiers instead of using them as filesystem paths', async () => {
    const root = await tempRoot();
    const store = new FileTaskClaimStore(root);
    expect(await store.claim('../../outside/claim', 'kilo')).toBe(true);
    expect(await store.claim('../../outside/claim', 'freebuff')).toBe(false);
  });
});
