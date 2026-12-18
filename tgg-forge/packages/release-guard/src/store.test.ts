import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileReleaseStore } from './store.js';
import { ReleaseGuardService } from './service.js';

const roots: string[] = [];
async function root() {
  const value = await mkdtemp(path.join(os.tmpdir(), 'tgg-release-store-'));
  roots.push(value);
  return value;
}
afterEach(async () => Promise.all(roots.splice(0).map((value) => rm(value, { recursive: true, force: true }))));

describe('FileReleaseStore atomic transitions', () => {
  it('serializes concurrent lifecycle transitions and prevents lost approvals', async () => {
    const service = new ReleaseGuardService(new FileReleaseStore(await root()));
    const release = await service.create('tgg-world', '1.0.0', 'creator');
    await service.requestApproval(release.id, 'creator');

    const outcomes = await Promise.allSettled([
      service.approve(release.id, 'reviewer-a', 'reviewer', 'approved'),
      service.approve(release.id, 'reviewer-b', 'reviewer', 'approved'),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === 'rejected')).toHaveLength(1);
    const persisted = (await service.list())[0];
    expect(persisted?.status).toBe('approved');
    expect(persisted?.approvals).toHaveLength(1);
  });

  it('keeps the original release when a transition is rejected', async () => {
    const service = new ReleaseGuardService(new FileReleaseStore(await root()));
    const release = await service.create('tgg-world', '1.0.0', 'creator');
    await expect(service.approve(release.id, 'reviewer', 'reviewer', 'approved')).rejects.toThrow(/pending approval/);
    const persisted = (await service.list())[0];
    expect(persisted?.status).toBe('draft');
    expect(persisted?.approvals).toHaveLength(0);
  });
});
