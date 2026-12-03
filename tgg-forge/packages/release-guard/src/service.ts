/**
 * Async Release Guard facade that persists every lifecycle transition.
 * Actor strings are audit labels; authenticated identity is provided by the
 * separate authenticated service adapter.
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

  private async transition(id: string, mutate: (release: Release) => Release | Promise<Release>): Promise<Release> {
    if (this.store.update) return this.store.update(id, mutate);
    const release = await this.requireRelease(id);
    const updated = await mutate(release);
    await this.store.save(updated);
    return updated;
  }

  async create(project: string, version: string, creator: string): Promise<Release> {
    const release = createRelease(project, version, creator);
    await this.store.save(release);
    return release;
  }

  requestApproval(id: string, actor: string): Promise<Release> {
    return this.transition(id, (release) => requestApproval(release, actor));
  }

  approve(
    id: string,
    approver: string,
    role: Approval['role'],
    decision: Approval['decision'],
    note?: string,
  ): Promise<Release> {
    return this.transition(id, (release) => approve(release, approver, role, decision, note));
  }

  markDeployed(id: string, actor: string): Promise<Release> {
    return this.transition(id, (release) => markDeployed(release, actor));
  }

  rollback(
    id: string,
    targetReleaseId: string,
    actor: string,
    adapter: RollbackAdapter,
  ): Promise<Release> {
    return this.transition(id, (release) => rollbackWithVerification(release, targetReleaseId, actor, adapter));
  }

  list(project?: string): Promise<Release[]> {
    return this.store.list(project);
  }
}
