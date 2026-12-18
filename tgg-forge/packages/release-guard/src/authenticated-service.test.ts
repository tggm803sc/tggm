import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AuthenticatedReleaseGuardService } from './authenticated-service.js';
import { ReleaseGuardService } from './service.js';
import { FileReleaseStore } from './store.js';

const roots: string[] = [];
async function root() { const value = await mkdtemp(path.join(os.tmpdir(), 'tgg-release-auth-')); roots.push(value); return value; }
afterEach(async () => Promise.all(roots.splice(0).map((value) => rm(value, { recursive: true, force: true }))));

describe('AuthenticatedReleaseGuardService', () => {
  it('derives actors and approval roles from verified principals', async () => {
    const store = new FileReleaseStore(await root());
    const base = new ReleaseGuardService(store);
    const auth = new AuthenticatedReleaseGuardService(base, {
      async authenticate(token: unknown) {
        if (token === 'release-token') return { subject: 'release-owner', roles: ['releaser'] as const };
        if (token === 'review-token') return { subject: 'independent-reviewer', roles: ['reviewer'] as const };
        throw new Error('invalid credential');
      },
    });
    const release = await auth.create('release-token', 'tgg-world', '2.0.0');
    await auth.requestApproval('release-token', release.id);
    const approved = await auth.approve('review-token', release.id, 'approved');
    expect(approved.createdBy).toBe('release-owner');
    expect(approved.approvals[0]?.approver).toBe('independent-reviewer');
    expect(approved.approvals[0]?.role).toBe('reviewer');
  });

  it('records deployment only after the adapter independently verifies it', async () => {
    const store = new FileReleaseStore(await root());
    const base = new ReleaseGuardService(store);
    const auth = new AuthenticatedReleaseGuardService(base, {
      async authenticate(token: unknown) {
        if (token === 'release-token') return { subject: 'release-owner', roles: ['releaser'] as const };
        if (token === 'review-token') return { subject: 'independent-reviewer', roles: ['reviewer'] as const };
        throw new Error('invalid credential');
      },
    });
    const release = await auth.create('release-token', 'tgg-world', '3.0.0');
    await auth.requestApproval('release-token', release.id);
    await auth.approve('review-token', release.id, 'approved');
    const deployed = await auth.deploy('release-token', release.id, async () => ({ verified: true, deploymentId: 'deploy-123' }));
    expect(deployed.status).toBe('deployed');
    expect(deployed.audit.some((entry) => entry.action === 'deployed' && entry.metadata?.deploymentId === 'deploy-123')).toBe(true);
  });

  it('marks deployment failed when the adapter does not verify the result', async () => {
    const store = new FileReleaseStore(await root());
    const base = new ReleaseGuardService(store);
    const auth = new AuthenticatedReleaseGuardService(base, {
      async authenticate() { return { subject: 'release-owner', roles: ['releaser'] as const }; },
    });
    const release = await base.create('tgg-world', '3.1.0', 'release-owner');
    await base.requestApproval(release.id, 'release-owner');
    await base.approve(release.id, 'reviewer', 'reviewer', 'approved');
    await expect(auth.deploy('release-token', release.id, async () => ({ verified: false }))).rejects.toThrow(/did not verify/);
    expect((await store.get(release.id))?.status).toBe('failed');
  });

  it('rejects invalid credentials and insufficient roles before lifecycle mutation', async () => {
    const store = new FileReleaseStore(await root());
    const base = new ReleaseGuardService(store);
    const auth = new AuthenticatedReleaseGuardService(base, {
      async authenticate(token: unknown) {
        if (token === 'reader') return { subject: 'reader-1', roles: [] as const };
        throw new Error('invalid credential');
      },
    });
    await expect(auth.create('bad-token', 'tgg-world', '1.0')).rejects.toThrow(/invalid credential/);
    await expect(auth.create('reader', 'tgg-world', '1.0')).rejects.toThrow(/required role/);
    expect(await store.list()).toHaveLength(0);
  });
});
