/**
 * TGG Sandbox Manager — core orchestration.
 *
 * Real implementations of snapshot, restore, clone and drift detection on top
 * of a {@link SandboxProvider}. Every method validates its inputs, enforces the
 * state-contract version, verifies checksums on restore, and throws typed
 * {@link SandboxError}s on failure.
 */

import { checksumFiles, snapshotIntegrityChecksum, totalSize, snapshotPayloadSize } from './checksum.js';
import { SandboxError } from './errors.js';
import type { SandboxProvider } from './provider.js';
import { filterSecrets, isSecretPath } from './secrets.js';
import {
  STATE_VERSION,
  SUPPORTED_STATE_VERSIONS,
  type CloneEnvironmentOptions,
  type CreateSnapshotOptions,
  type DriftChange,
  type DriftReport,
  type Environment,
  type EnvironmentType,
  type SandboxState,
  type Snapshot,
} from './types.js';

let idCounter = 0;

/** Deterministic, collision-resistant id generator (no `Math.random`). */
function newId(prefix: string): string {
  idCounter += 1;
  const ts = Date.now().toString(36);
  const counter = idCounter.toString(36);
  return `${prefix}-${ts}-${counter}`;
}

function assertStateVersion(state: SandboxState, context: string): void {
  if (!SUPPORTED_STATE_VERSIONS.includes(state.version)) {
    throw new SandboxError(
      'VERSION_MISMATCH',
      `${context}: state version ${state.version} is not supported (supported: ${SUPPORTED_STATE_VERSIONS.join(', ')})`,
      { found: state.version, supported: SUPPORTED_STATE_VERSIONS }
    );
  }
}

export interface CreateEnvironmentInput {
  id?: string;
  name: string;
  type?: EnvironmentType;
  files?: Record<string, string>;
  metadata?: Record<string, unknown>;
}

export class SandboxManager {
  constructor(private readonly provider: SandboxProvider) {}

  private inTransaction<T>(operation: () => Promise<T>): Promise<T> {
    return this.provider.transaction ? this.provider.transaction(operation) : operation();
  }

  /**
   * Create a new environment with an initial (non-secret) state.
   * If state write fails after environment creation, the environment is
   * deleted to avoid a partial mutation. If rollback also fails, a
   * PARTIAL_FAILURE error is thrown with details of both operations.
   */
  async createEnvironment(input: CreateEnvironmentInput): Promise<Environment> {
    if (!input.name || !input.name.trim()) {
      throw new SandboxError('INVALID_ARGUMENT', 'environment name is required');
    }
    const id = input.id ?? newId('env');
    const now = new Date();
    const env: Environment = {
      id,
      name: input.name,
      type: input.type ?? 'development',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    // The live sandbox state keeps every file (including secrets); secrets are
    // only stripped from snapshots, clones' portable checksums and drift.
    const files = input.files ?? {};
    const { included } = filterSecrets(files);
    const state: SandboxState = {
      version: STATE_VERSION,
      environmentId: id,
      files: { ...files },
      metadata: input.metadata ?? {},
    };
    // Checksum covers the non-secret, snapshot-able content only.
    env.checksum = checksumFiles(included);

    await this.inTransaction(async () => {
    await this.provider.createEnvironment(env);
    try {
      await this.provider.writeState(state);
    } catch (writeErr) {
      // Rollback: delete the environment to avoid partial state.
      try {
        await this.provider.deleteEnvironment(id);
      } catch (rollbackErr) {
        throw new SandboxError(
          'PARTIAL_FAILURE',
          `createEnvironment: writeState failed and rollback (deleteEnvironment) also failed`,
          { writeError: writeErr, rollbackError: rollbackErr }
        );
      }
      throw new SandboxError(
        'PARTIAL_FAILURE',
        `createEnvironment: writeState failed, environment rolled back`,
        { writeError: writeErr }
      );
    }

    });
    return env;
  }

  /**
   * Capture a checksummed snapshot of an environment's current non-secret
   * state. Secrets are excluded by default.
   * If environment update fails after snapshot save, the snapshot is
   * deleted to avoid a partial mutation. If rollback also fails, a
   * PARTIAL_FAILURE error is thrown with details of both operations.
   */
  async createSnapshot(
    environmentId: string,
    name: string,
    options: CreateSnapshotOptions = {}
  ): Promise<Snapshot> {
    if (!name || !name.trim()) {
      throw new SandboxError('INVALID_ARGUMENT', 'snapshot name is required');
    }
    const env = await this.requireEnvironment(environmentId);
    const state = await this.provider.readState(environmentId);
    if (!state) {
      throw new SandboxError('NOT_FOUND', `state not found for environment: ${environmentId}`);
    }
    assertStateVersion(state, `createSnapshot(${environmentId})`);

    const { included, excluded } = filterSecrets(state.files, options.includeSecrets ?? false);

    const snapshot: Snapshot = {
      id: newId('snap'),
      name,
      createdAt: new Date(),
      environmentId,
      size: 0, // will be set after integrity input is constructed
      // Integrity checksum binds identity, version, metadata and content.
      checksum: '',
      fileCount: Object.keys(included).length,
      excluded,
      stateVersion: state.version,
    };
    const integrityInput = {
      id: snapshot.id,
      environmentId,
      stateVersion: state.version,
      metadata: state.metadata,
      files: included,
    };
    snapshot.checksum = snapshotIntegrityChecksum(integrityInput);
    snapshot.size = snapshotPayloadSize(integrityInput);

    const snapshotState: SandboxState = {
      version: state.version,
      environmentId,
      files: included,
      metadata: { ...state.metadata },
    };

    await this.inTransaction(async () => {
    await this.provider.saveSnapshot(snapshot, snapshotState);

    env.snapshotId = snapshot.id;
    env.checksum = checksumFiles(included);
    env.updatedAt = new Date();
    try {
      await this.provider.updateEnvironment(env);
    } catch (updateErr) {
      // Rollback: delete the snapshot to avoid partial state.
      try {
        await this.provider.deleteSnapshot(snapshot.id);
      } catch (rollbackErr) {
        throw new SandboxError(
          'PARTIAL_FAILURE',
          `createSnapshot: updateEnvironment failed and rollback (deleteSnapshot) also failed`,
          { updateError: updateErr, rollbackError: rollbackErr }
        );
      }
      throw new SandboxError(
        'PARTIAL_FAILURE',
        `createSnapshot: updateEnvironment failed, snapshot rolled back`,
        { updateError: updateErr }
      );
    }


    });
    return snapshot;
  }

  /**
   * Restore an environment's state from a snapshot. The snapshot's checksum is
   * re-verified before any state is written, so a tampered snapshot fails
   * closed. Secret files in the live environment are left untouched.
   * If environment update fails after state write, the previous state is
   * restored. If rollback also fails, a PARTIAL_FAILURE error is thrown with
   * details of both operations.
   */
  async restoreSnapshot(environmentId: string, snapshotId: string): Promise<Environment> {
    const env = await this.requireEnvironment(environmentId);
    const snapshot = await this.provider.getSnapshot(snapshotId);
    if (!snapshot) {
      throw new SandboxError('NOT_FOUND', `snapshot not found: ${snapshotId}`);
    }
    if (snapshot.environmentId !== environmentId) {
      throw new SandboxError(
        'INVALID_ARGUMENT',
        `snapshot ${snapshotId} belongs to ${snapshot.environmentId}, not ${environmentId}`
      );
    }

    const snapshotState = await this.provider.getSnapshotState(snapshotId);
    if (!snapshotState) {
      throw new SandboxError('NOT_FOUND', `state for snapshot not found: ${snapshotId}`);
    }
    assertStateVersion(snapshotState, `restoreSnapshot(${snapshotId})`);

    // Bind stored state identity: the snapshot state must belong to the same
    // environment as the snapshot record. A mismatch indicates tampering or
    // corruption and fails closed with CHECKSUM_MISMATCH.
    if (snapshotState.environmentId !== snapshot.environmentId) {
      throw new SandboxError(
        'CHECKSUM_MISMATCH',
        `snapshot ${snapshotId} state environmentId does not match its record`,
        { record: snapshot.environmentId, state: snapshotState.environmentId }
      );
    }

    // Verify integrity before mutating anything. The checksum binds snapshot
    // identity, owning environment, state version, metadata and content, so any
    // tampering (including metadata/version edits) fails closed.
    if (snapshotState.version !== snapshot.stateVersion) {
      throw new SandboxError(
        'CHECKSUM_MISMATCH',
        `snapshot ${snapshotId} state version does not match its record`,
        { record: snapshot.stateVersion, state: snapshotState.version }
      );
    }
    const recomputed = snapshotIntegrityChecksum({
      id: snapshot.id,
      environmentId: snapshot.environmentId,
      stateVersion: snapshot.stateVersion,
      metadata: snapshotState.metadata,
      files: snapshotState.files,
    });
    if (recomputed !== snapshot.checksum) {
      throw new SandboxError(
        'CHECKSUM_MISMATCH',
        `snapshot ${snapshotId} failed integrity check`,
        { expected: snapshot.checksum, actual: recomputed }
      );
    }

    // Capture current state for potential rollback.
    const previousState = await this.provider.readState(environmentId);

    const current = await this.provider.readState(environmentId);
    // Validate live state ownership and version before using it.
    if (current) {
      if (current.environmentId !== environmentId) {
        throw new SandboxError(
          'STATE_OWNERSHIP_MISMATCH',
          `live state environmentId (${current.environmentId}) does not match requested environment (${environmentId})`
        );
      }
      assertStateVersion(current, `restoreSnapshot(${environmentId}) live state`);
    }
    const restoredFiles: Record<string, string> = { ...snapshotState.files };
    if (current) {
      // Preserve secret files that were never part of the snapshot.
      for (const [path, content] of Object.entries(current.files)) {
        if (isSecretPath(path)) restoredFiles[path] = content;
      }
    }

    const restoredState: SandboxState = {
      version: STATE_VERSION,
      environmentId,
      files: restoredFiles,
      metadata: { ...snapshotState.metadata },
    };
    await this.inTransaction(async () => {
    await this.provider.writeState(restoredState);

    env.snapshotId = snapshot.id;
    env.checksum = checksumFiles(snapshotState.files);
    env.updatedAt = new Date();
    try {
      await this.provider.updateEnvironment(env);
    } catch (updateErr) {
      // Rollback: restore previous state.
      try {
        if (previousState) {
          await this.provider.writeState(previousState);
        } else {
          await this.provider.deleteState(environmentId);
        }
      } catch (rollbackErr) {
        throw new SandboxError(
          'PARTIAL_FAILURE',
          `restoreSnapshot: updateEnvironment failed and rollback (writeState/deleteState) also failed`,
          { updateError: updateErr, rollbackError: rollbackErr }
        );
      }
      throw new SandboxError(
        'PARTIAL_FAILURE',
        `restoreSnapshot: updateEnvironment failed, state rolled back`,
        { updateError: updateErr }
      );
    }


    });
    return env;
  }

  /**
   * Clone an environment into a new one. Secret files are excluded from the
   * cloned state by default (pass `{ includeSecrets: true }` to copy them).
   */
  async cloneEnvironment(
    sourceEnvironmentId: string,
    newName: string,
    options: CloneEnvironmentOptions = {}
  ): Promise<Environment> {
    if (!newName || !newName.trim()) {
      throw new SandboxError('INVALID_ARGUMENT', 'clone name is required');
    }
    const source = await this.requireEnvironment(sourceEnvironmentId);
    const sourceState = await this.provider.readState(sourceEnvironmentId);
    if (!sourceState) {
      throw new SandboxError('NOT_FOUND', `state not found for environment: ${sourceEnvironmentId}`);
    }
    assertStateVersion(sourceState, `cloneEnvironment(${sourceEnvironmentId})`);

    const now = new Date();
    const { included } = filterSecrets(sourceState.files, options.includeSecrets ?? false);
    const clone: Environment = {
      id: newId('env'),
      name: newName,
      type: source.type,
      status: 'active',
      createdAt: now,
      updatedAt: now,
      checksum: checksumFiles(included),
    };

    const clonedState: SandboxState = {
      version: STATE_VERSION,
      environmentId: clone.id,
      // Only the (secret-free by default) included files are cloned.
      files: { ...included },
      metadata: { ...sourceState.metadata },
    };

    await this.inTransaction(async () => {
    await this.provider.createEnvironment(clone);
    try {
      await this.provider.writeState(clonedState);
    } catch (writeErr) {
      try {
        await this.provider.deleteEnvironment(clone.id);
      } catch (rollbackErr) {
        throw new SandboxError(
          'PARTIAL_FAILURE',
          'cloneEnvironment: writeState failed and rollback (deleteEnvironment) also failed',
          { writeError: writeErr, rollbackError: rollbackErr }
        );
      }
      throw new SandboxError(
        'PARTIAL_FAILURE',
        'cloneEnvironment: writeState failed, cloned environment rolled back',
        { writeError: writeErr }
      );
    }

    });
    return clone;
  }

  /**
   * Detect drift between an environment's current state and a snapshot.
   * When `snapshotId` is omitted the environment's most recent snapshot is
   * used. Secret files are ignored in the comparison.
   * The snapshot must belong to the requested environment; cross-environment
   * drift detection is not supported and fails with INVALID_ARGUMENT.
   */
  async detectDrift(environmentId: string, snapshotId?: string): Promise<DriftReport> {
    await this.requireEnvironment(environmentId);

    let targetId = snapshotId;
    if (!targetId) {
      const snaps = await this.provider.listSnapshots(environmentId);
      const latest = snaps[snaps.length - 1];
      if (!latest) {
        throw new SandboxError('NOT_FOUND', `no snapshots for environment: ${environmentId}`);
      }
      targetId = latest.id;
    }

    const snapshot = await this.provider.getSnapshot(targetId);
    if (!snapshot) {
      throw new SandboxError('NOT_FOUND', `snapshot not found: ${targetId}`);
    }
    // Snapshot must belong to the requested environment.
    if (snapshot.environmentId !== environmentId) {
      throw new SandboxError(
        'INVALID_ARGUMENT',
        `snapshot ${targetId} belongs to ${snapshot.environmentId}, not ${environmentId}`
      );
    }
    const snapshotState = await this.provider.getSnapshotState(targetId);
    if (!snapshotState) {
      throw new SandboxError('NOT_FOUND', `state for snapshot not found: ${targetId}`);
    }
    assertStateVersion(snapshotState, `detectDrift(${targetId})`);

    // Bind stored state identity: the snapshot state must belong to the same
    // environment as the snapshot record. A mismatch indicates tampering or
    // corruption and fails closed.
    if (snapshotState.environmentId !== snapshot.environmentId) {
      throw new SandboxError(
        'CHECKSUM_MISMATCH',
        `snapshot ${targetId} state environmentId does not match its record`,
        { record: snapshot.environmentId, state: snapshotState.environmentId }
      );
    }

    const currentState = await this.provider.readState(environmentId);
    // Fail closed: a missing live state is an error, never silently treated as
    // empty (which would mask drift, especially against an empty baseline).
    if (!currentState) {
      throw new SandboxError(
        'NOT_FOUND',
        `live state not found for environment: ${environmentId}`
      );
    }
    // Validate live state ownership and version before using it.
    if (currentState.environmentId !== environmentId) {
      throw new SandboxError(
        'STATE_OWNERSHIP_MISMATCH',
        `live state environmentId (${currentState.environmentId}) does not match requested environment (${environmentId})`
      );
    }
    assertStateVersion(currentState, `detectDrift(${environmentId}) live state`);
    // Ignore secret files when comparing for drift.
    const currentFiles = filterSecrets(currentState.files).included;
    const snapshotFiles = snapshotState.files;

    const changes = diffFiles(snapshotFiles, currentFiles);
    const currentChecksum = checksumFiles(currentFiles);

    return {
      environmentId,
      snapshotId: targetId,
      hasDrift: changes.length > 0,
      changes,
      currentChecksum,
      // Content checksum of the snapshot's files, comparable to currentChecksum.
      snapshotChecksum: checksumFiles(snapshotFiles),
    };
  }

  /** List snapshots, optionally filtered by environment. */
  async listSnapshots(environmentId?: string): Promise<Snapshot[]> {
    return this.provider.listSnapshots(environmentId);
  }

  private async requireEnvironment(id: string): Promise<Environment> {
    const env = await this.provider.getEnvironment(id);
    if (!env) {
      throw new SandboxError('NOT_FOUND', `environment not found: ${id}`);
    }
    return env;
  }
}

/** Compute per-path differences between two file maps. */
export function diffFiles(
  base: Record<string, string>,
  head: Record<string, string>
): DriftChange[] {
  const changes: DriftChange[] = [];
  const basePaths = new Set(Object.keys(base));
  const headPaths = new Set(Object.keys(head));

  for (const path of headPaths) {
    if (!basePaths.has(path)) changes.push({ path, type: 'added' });
    else if (base[path] !== head[path]) changes.push({ path, type: 'modified' });
  }
  for (const path of basePaths) {
    if (!headPaths.has(path)) changes.push({ path, type: 'removed' });
  }

  return changes.sort((a, b) => a.path.localeCompare(b.path));
}