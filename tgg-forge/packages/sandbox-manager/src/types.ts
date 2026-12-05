/**
 * TGG Sandbox Manager — versioned state contracts.
 *
 * Every persisted structure carries an explicit `version` so that state
 * written by an older (or newer) build can be detected and rejected rather
 * than silently misinterpreted.
 */

/** Current state-contract version understood by this build. */
export const STATE_VERSION = 1;

/** State-contract versions this build can read. */
export const SUPPORTED_STATE_VERSIONS: readonly number[] = [STATE_VERSION];

export type EnvironmentType = 'development' | 'staging' | 'production';
export type EnvironmentStatus = 'active' | 'paused' | 'archived';

/**
 * The complete, serialisable state of a sandbox environment.
 * `files` maps a relative path to its UTF-8 text content.
 */
export interface SandboxState {
  version: number;
  environmentId: string;
  files: Record<string, string>;
  metadata: Record<string, unknown>;
}

/** A point-in-time, checksummed capture of an environment's non-secret files. */
export interface Snapshot {
  id: string;
  name: string;
  createdAt: Date;
  environmentId: string;
  /** Total byte length of all included file contents. */
  size: number;
  /**
   * Integrity checksum binding snapshot identity (`id`), owning environment,
   * state-contract version, metadata and included file content. Verified on
   * restore; any tampering yields `CHECKSUM_MISMATCH`.
   */
  checksum: string;
  /** Number of files included in the snapshot. */
  fileCount: number;
  /** Paths excluded because they matched secret patterns. */
  excluded: string[];
  /** State-contract version the snapshot was taken under. */
  stateVersion: number;
}

export interface Environment {
  id: string;
  name: string;
  type: EnvironmentType;
  status: EnvironmentStatus;
  snapshotId?: string;
  createdAt: Date;
  updatedAt: Date;
  /** Checksum of the environment's current non-secret state, if known. */
  checksum?: string;
}

export type DriftChangeType = 'added' | 'modified' | 'removed';

export interface DriftChange {
  path: string;
  type: DriftChangeType;
}

export interface DriftReport {
  environmentId: string;
  snapshotId: string;
  hasDrift: boolean;
  changes: DriftChange[];
  currentChecksum: string;
  snapshotChecksum: string;
}

/** Options accepted by {@link SandboxManager.createSnapshot}. */
export interface CreateSnapshotOptions {
  /**
   * Include files that match secret patterns. Defaults to `false` — secrets
   * are excluded by default and the excluded paths are reported on the
   * returned snapshot.
   */
  includeSecrets?: boolean;
}

/** Options accepted by {@link SandboxManager.cloneEnvironment}. */
export interface CloneEnvironmentOptions {
  /**
   * Copy files that match secret patterns into the clone. Defaults to `false`
   * — secrets are excluded from the cloned state by default.
   */
  includeSecrets?: boolean;
}