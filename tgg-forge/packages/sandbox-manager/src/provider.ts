/**
 * TGG Sandbox Manager — storage provider contract + in-memory implementation.
 *
 * The manager depends only on {@link SandboxProvider}. The in-memory provider
 * is the only adapter shipped in this build; it is fully functional and
 * deterministic but non-persistent (process memory only). No cloud or
 * production adapter is claimed.
 */

import { SandboxError } from './errors.js';
import type { Environment, SandboxState, Snapshot } from './types.js';

/** Storage contract the manager is written against. */
export interface SandboxProvider {
  /** Optional multi-record transaction support for durable providers. */
  transaction?<T>(operation: () => Promise<T>): Promise<T>;
  createEnvironment(env: Environment): Promise<void>;
  getEnvironment(id: string): Promise<Environment | undefined>;
  updateEnvironment(env: Environment): Promise<void>;
  deleteEnvironment(id: string): Promise<void>;
  listEnvironments(): Promise<Environment[]>;

  readState(environmentId: string): Promise<SandboxState | undefined>;
  writeState(state: SandboxState): Promise<void>;
  deleteState(environmentId: string): Promise<void>;

  saveSnapshot(snapshot: Snapshot, state: SandboxState): Promise<void>;
  getSnapshot(id: string): Promise<Snapshot | undefined>;
  getSnapshotState(id: string): Promise<SandboxState | undefined>;
  deleteSnapshot(id: string): Promise<void>;
  listSnapshots(environmentId?: string): Promise<Snapshot[]>;
}

interface SnapshotRecord {
  snapshot: Snapshot;
  state: SandboxState;
}

/**
 * In-memory provider. State lives in `Map`s for the lifetime of the process.
 * This is real, working storage — just not durable across restarts.
 */
export class InMemoryProvider implements SandboxProvider {
  private readonly environments = new Map<string, Environment>();
  private readonly states = new Map<string, SandboxState>();
  private readonly snapshots = new Map<string, SnapshotRecord>();

  async createEnvironment(env: Environment): Promise<void> {
    if (this.environments.has(env.id)) {
      throw new SandboxError('ALREADY_EXISTS', `environment already exists: ${env.id}`);
    }
    this.environments.set(env.id, env);
  }

  async getEnvironment(id: string): Promise<Environment | undefined> {
    return this.environments.get(id);
  }

  async updateEnvironment(env: Environment): Promise<void> {
    if (!this.environments.has(env.id)) {
      throw new SandboxError('NOT_FOUND', `environment not found: ${env.id}`);
    }
    this.environments.set(env.id, env);
  }

  async deleteEnvironment(id: string): Promise<void> {
    if (!this.environments.has(id)) {
      throw new SandboxError('NOT_FOUND', `environment not found: ${id}`);
    }
    this.environments.delete(id);
    this.states.delete(id);
  }

  async listEnvironments(): Promise<Environment[]> {
    return [...this.environments.values()];
  }

  async readState(environmentId: string): Promise<SandboxState | undefined> {
    return this.states.get(environmentId);
  }

  async writeState(state: SandboxState): Promise<void> {
    this.states.set(state.environmentId, state);
  }

  async deleteState(environmentId: string): Promise<void> {
    if (!this.states.has(environmentId)) {
      throw new SandboxError('NOT_FOUND', `state not found: ${environmentId}`);
    }
    this.states.delete(environmentId);
  }

  async saveSnapshot(snapshot: Snapshot, state: SandboxState): Promise<void> {
    if (this.snapshots.has(snapshot.id)) {
      throw new SandboxError('ALREADY_EXISTS', `snapshot already exists: ${snapshot.id}`);
    }
    this.snapshots.set(snapshot.id, { snapshot, state });
  }

  async getSnapshot(id: string): Promise<Snapshot | undefined> {
    return this.snapshots.get(id)?.snapshot;
  }

  async getSnapshotState(id: string): Promise<SandboxState | undefined> {
    return this.snapshots.get(id)?.state;
  }

  async deleteSnapshot(id: string): Promise<void> {
    if (!this.snapshots.has(id)) {
      throw new SandboxError('NOT_FOUND', `snapshot not found: ${id}`);
    }
    this.snapshots.delete(id);
  }

  async listSnapshots(environmentId?: string): Promise<Snapshot[]> {
    const all = [...this.snapshots.values()].map((r) => r.snapshot);
    const filtered = environmentId
      ? all.filter((s) => s.environmentId === environmentId)
      : all;
    return filtered.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}