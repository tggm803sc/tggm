/**
 * TGG Sandbox Manager — public API.
 *
 * Real, working sandbox lifecycle: snapshots, restore, clone and drift
 * detection with deterministic SHA-256 checksums, versioned state contracts,
 * secret exclusion by default, durable local disk storage, and typed failures.
 * The disk adapter is local-only; no cloud adapter is provided or claimed.
 */

import { SandboxManager } from './manager.js';
import { InMemoryProvider } from './provider.js';
import { homedir } from 'node:os';
import path from 'node:path';
import { DiskProvider, type DiskProviderOptions } from './disk-provider.js';

export * from './types.js';
export * from './errors.js';
export * from './checksum.js';
export * from './secrets.js';
export * from './provider.js';
export * from './disk-provider.js';
export { SandboxManager, diffFiles } from './manager.js';
export type { CreateEnvironmentInput } from './manager.js';

/**
 * A process-wide default manager backed by durable local disk storage. Used by
 * the legacy free-function API below. Set TGG_FORGE_HOME to change its location.
 * Use createInMemoryManager() for tests and explicitly ephemeral work.
 */
export const defaultManager = new SandboxManager(
  process.env.TGG_FORGE_HOME
    ? new DiskProvider(process.env.TGG_FORGE_HOME)
    : new DiskProvider(path.join(homedir(), '.tgg-forge'))
);

/** Construct an isolated manager backed by durable local disk storage. */
export function createPersistentManager(directory: string, options?: DiskProviderOptions): SandboxManager {
  return new SandboxManager(new DiskProvider(directory, options));
}

/** Construct an isolated in-memory manager for tests and ephemeral tasks. */
export function createInMemoryManager(): SandboxManager {
  return new SandboxManager(new InMemoryProvider());
}

// ---------------------------------------------------------------------------
// Legacy free-function API (delegates to `defaultManager`).
// Kept so existing consumers keep working while the class API is the
// recommended entry point.
// ---------------------------------------------------------------------------

export function createEnvironment(
  input: Parameters<SandboxManager['createEnvironment']>[0]
): ReturnType<SandboxManager['createEnvironment']> {
  return defaultManager.createEnvironment(input);
}

export function createSnapshot(
  environmentId: string,
  name: string,
  options?: Parameters<SandboxManager['createSnapshot']>[2]
): ReturnType<SandboxManager['createSnapshot']> {
  return defaultManager.createSnapshot(environmentId, name, options);
}

export function restoreSnapshot(
  environmentId: string,
  snapshotId: string
): ReturnType<SandboxManager['restoreSnapshot']> {
  return defaultManager.restoreSnapshot(environmentId, snapshotId);
}

export function cloneEnvironment(
  sourceEnvironmentId: string,
  newName: string
): ReturnType<SandboxManager['cloneEnvironment']> {
  return defaultManager.cloneEnvironment(sourceEnvironmentId, newName);
}

export function detectDrift(
  environmentId: string,
  snapshotId?: string
): ReturnType<SandboxManager['detectDrift']> {
  return defaultManager.detectDrift(environmentId, snapshotId);
}