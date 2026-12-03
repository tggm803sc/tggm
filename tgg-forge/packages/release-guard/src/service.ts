/**
 * Async Release Guard facade that persists every lifecycle transition.
 * The actor strings supplied here are audit labels, not authenticated identity.
 */
import {
  createRelease,
  requestApproval,
  approve,
  markDeployed,
  rollbackWithVerification,
  type Approval,
  type Release,
  type RollbackAdapter,
} from './index.js';
import type { ReleaseStore } from './store.js';

export class ReleaseGuardService {
  constructor(private readonly store: ReleaseStore) {}

  private async requireRelease(id: string): Promise<Release> {
    const release = await this.store.get(id);
    if (!release) throw new Error(`release not found: ${id}`);
    return release;
  }

  async create(project: string, version: string, creator: string): Promise<Release> {
    const release = createRelease(project, version, creator);
    await this.store.save(release);
    return release;
  }

  async requestApproval(id: string, actor: string): Promise<Release> {
    const release = await this.requireRelease(id);
    requestApproval(release, actor);
    await this.store.save(release);
    return release;
  }

  async approve(
    id: string,
    approver: string,
    role: Approval['role'],
    decision: Approval['decision'],
    note?: string,
  ): Promise<Release> {
    const release = await this.requireRelease(id);
    approve(release, approver, role, decision, note);
    await this.store.save(release);
    return release;
  }

  async markDeployed(id: string, actor: string): Promise<Release> {
    const release = await this.requireRelease(id);
    markDeployed(release, actor);
    await this.store.save(release);
    return release;
  }

  async rollback(
    id: string,
    targetReleaseId: string,
    actor: string,
    adapter: RollbackAdapter,
  ): Promise<Release> {
    const release = await this.requireRelease(id);
    await rollbackWithVerification(release, targetReleaseId, actor, adapter);
    await this.store.save(release);
    return release;
  }

  list(project?: string): Promise<Release[]> {
    return this.store.list(project);
  }
}
