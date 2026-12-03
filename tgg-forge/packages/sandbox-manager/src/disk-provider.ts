/**
 * Durable local filesystem adapter for TGG Sandbox Manager.
 *
 * Storage format v1 uses one checksummed JSON envelope per environment,
 * live-state record, and snapshot. Writes use same-directory temporary files,
 * fsync, and atomic rename. A process-shared exclusive lock serializes
 * mutations across CLI invocations. Corrupt records and unsupported formats
 * fail closed; they are never silently replaced.
 */
import { createHash, randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import {
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  lstat,
  unlink,
} from 'node:fs/promises';
import path from 'node:path';
import { SandboxError } from './errors.js';
import type { SandboxProvider } from './provider.js';
import { filterSecrets } from './secrets.js';
import type { Environment, SandboxState, Snapshot } from './types.js';

const FORMAT_VERSION = 1;
const LOCK_TIMEOUT_MS = 10_000;
const JOURNAL_VERSION = 1;
const MANAGED_DIRS = ['environments', 'states', 'snapshots'] as const;
interface JournalEntry { path: string; content: string; }
interface TransactionJournal { version: number; entries: JournalEntry[]; }
interface JournalEnvelope { version: number; checksum: string; payload: TransactionJournal; }

interface Envelope<T> {
  formatVersion: number;
  kind: 'environment' | 'state' | 'snapshot';
  checksum: string;
  payload: T;
}
interface SnapshotPayload {
  snapshot: Omit<Snapshot, 'createdAt'> & { createdAt: string };
  state: SandboxState;
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value), 'utf8').digest('hex');
}
function safeId(id: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id) || id === '.' || id === '..') {
    throw new SandboxError('INVALID_ARGUMENT', 'unsafe storage identifier');
  }
  return id;
}
function assertPrivateMode(mode: number, label: string): void {
  if (process.platform !== 'win32' && (mode & 0o077) !== 0) {
    throw new SandboxError('PROVIDER_ERROR', `${label} permissions expose storage to group/other users`);
  }
}
function missing(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT';
}
function asProviderError(operation: string, error: unknown): SandboxError {
  if (error instanceof SandboxError) return error;
  return new SandboxError('PROVIDER_ERROR', `${operation} failed`, {
    cause: error instanceof Error ? error.message : String(error),
  });
}

/** Persistent provider. The storage directory must be private to its owner. */
export interface DiskProviderOptions {
  /** Persist secret-pattern files only when explicitly enabled. Defaults false. */
  includeSecrets?: boolean;
}

export class DiskProvider implements SandboxProvider {
  readonly root: string;
  private readonly lockPath: string;
  private readonly includeSecrets: boolean;
  private readonly journalPath: string;
  private readonly transactionContext = new AsyncLocalStorage<boolean>();

  constructor(rootDirectory: string, options: DiskProviderOptions = {}) {
    if (!rootDirectory || !rootDirectory.trim()) {
      throw new SandboxError('INVALID_ARGUMENT', 'storage directory is required');
    }
    this.root = path.resolve(rootDirectory);
    this.lockPath = path.join(this.root, '.tgg-forge.lock');
    this.journalPath = path.join(this.root, '.tgg-forge.transaction.json');
    this.includeSecrets = options.includeSecrets ?? false;
  }

  private async ensureLayout(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const rootStat = await lstat(this.root);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
      throw new SandboxError('PROVIDER_ERROR', 'storage root must be a real directory, not a symlink');
    }
    assertPrivateMode(rootStat.mode, 'storage root');
    for (const name of ['environments', 'states', 'snapshots']) {
      const dir = path.join(this.root, name);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const info = await lstat(dir);
      if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new SandboxError('PROVIDER_ERROR', `storage path ${name} must be a real directory`);
      }
      assertPrivateMode(info.mode, `storage path ${name}`);
    }
    const manifestPath = path.join(this.root, 'format.json');
    try {
      const manifestInfo = await lstat(manifestPath);
      if (manifestInfo.isSymbolicLink() || !manifestInfo.isFile()) {
        throw new SandboxError('PROVIDER_ERROR', 'storage format manifest must be a regular file');
      }
      assertPrivateMode(manifestInfo.mode, 'storage format manifest');
      const raw = await readFile(manifestPath, 'utf8');
      const manifest = JSON.parse(raw) as { formatVersion?: unknown };
      if (manifest.formatVersion !== FORMAT_VERSION) {
        throw new SandboxError('VERSION_MISMATCH', 'unsupported TGG FORGE disk format version', {
          found: manifest.formatVersion,
          supported: FORMAT_VERSION,
        });
      }
    } catch (error) {
      if (!missing(error)) throw error;
      const handle = await open(manifestPath, 'wx', 0o600).catch(async (e: unknown) => {
        if (!e || typeof e !== 'object' || !('code' in e) || e.code !== 'EEXIST') throw e;
        return undefined;
      });
      if (handle) {
        try {
          await handle.writeFile(JSON.stringify({ formatVersion: FORMAT_VERSION }) + '\n', 'utf8');
          await handle.sync();
        } finally {
          await handle.close();
        }
      }
    }
    const recovered = await this.recoverTransactionJournal();
    const abandonedJournalTemps = (await readdir(this.root)).filter((entry) => /^\\.tgg-forge\\.transaction\\.[0-9a-f-]{36}\\.tmp$/i.test(entry));
    await Promise.all(abandonedJournalTemps.map((entry) => rm(path.join(this.root, entry), { force: true })));
    for (const name of MANAGED_DIRS) {
      const dir = path.join(this.root, name);
      const abandonedTemps = (await readdir(dir)).filter((entry) => /^\..+\.[0-9a-f-]{36}\.tmp$/i.test(entry));
      if (abandonedTemps.length > 0) {
        if (recovered) {
          await Promise.all(abandonedTemps.map((entry) => rm(path.join(dir, entry), { force: true })));
        } else {
          throw new SandboxError(
            'PROVIDER_ERROR',
            `interrupted storage writes detected in ${name}; inspect and remove only confirmed orphan temp files: ${abandonedTemps.join(', ')}`,
            { directory: name, files: abandonedTemps },
          );
        }
      }
    }
  }

  private async withLock<T>(operation: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) return operation();
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const rootInfo = await lstat(this.root);
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
      throw new SandboxError('PROVIDER_ERROR', 'storage root must be a real directory, not a symlink');
    }
    assertPrivateMode(rootInfo.mode, 'storage root');
    const started = Date.now();
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    const ownerToken = randomUUID();
    while (!handle) {
      try {
        handle = await open(this.lockPath, 'wx', 0o600);
        await handle.writeFile(JSON.stringify({ pid: process.pid, ownerToken, createdAt: Date.now() }));
        await handle.sync();
      } catch (error) {
        if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'EEXIST') {
          // open('wx') may have succeeded before writeFile/sync failed. Close
          // that descriptor and remove only the exact inode we created, so a
          // failed acquisition cannot strand a permanent lock or unlink a
          // replacement owner's lock.
          if (handle) {
            const createdHandle = handle;
            handle = undefined;
            const createdInfo = await createdHandle.stat().catch(() => undefined);
            await createdHandle.close().catch(() => undefined);
            if (createdInfo) {
              const currentInfo = await lstat(this.lockPath).catch((statError: unknown) => {
                if (missing(statError)) return undefined;
                throw statError;
              });
              if (
                currentInfo &&
                currentInfo.isFile() &&
                !currentInfo.isSymbolicLink() &&
                currentInfo.dev === createdInfo.dev &&
                currentInfo.ino === createdInfo.ino
              ) {
                await unlink(this.lockPath).catch((cleanupError: unknown) => {
                  if (!missing(cleanupError)) throw cleanupError;
                });
              }
            }
          }
          throw asProviderError('acquire storage lock', error);
        }
        try {
          const info = await lstat(this.lockPath);
          if (info.isSymbolicLink() || !info.isFile()) {
            throw new SandboxError('PROVIDER_ERROR', 'storage lock must be a regular file');
          }
          assertPrivateMode(info.mode, 'storage lock');
          const lock = JSON.parse(await readFile(this.lockPath, 'utf8')) as { pid?: unknown; ownerToken?: unknown };
          if (typeof lock.pid !== 'number' || !Number.isSafeInteger(lock.pid) || lock.pid <= 0 || typeof lock.ownerToken !== 'string') {
            throw new SandboxError('PROVIDER_ERROR', 'storage lock metadata is invalid; refusing automatic reclamation');
          }
          try {
            process.kill(lock.pid as number, 0);
          } catch (livenessError) {
            if (livenessError && typeof livenessError === 'object' && 'code' in livenessError && livenessError.code === 'ESRCH') {
              throw new SandboxError(
                'PROVIDER_ERROR',
                'stale TGG FORGE lock detected; automatic reclamation is disabled to prevent lock-owner races. Verify no operation is active, then remove the lock manually.',
              );
            }
            if (!(livenessError && typeof livenessError === 'object' && 'code' in livenessError && livenessError.code === 'EPERM')) {
              throw livenessError;
            }
          }
        } catch (statError) {
          if (missing(statError)) continue;
          if (statError instanceof SandboxError) throw statError;
          throw asProviderError('inspect storage lock', statError);
        }
        if (Date.now() - started >= LOCK_TIMEOUT_MS) {
          throw new SandboxError('PROVIDER_ERROR', 'timed out waiting for TGG FORGE storage lock');
        }
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
    }
    try {
      await this.ensureLayout();
      return await operation();
    } catch (error) {
      throw asProviderError('disk provider operation', error);
    } finally {
      await handle.close().catch(() => undefined);
      // Only the process that created this lock may remove it. Never unlink a
      // replacement lock belonging to another process.
      try {
        const current = JSON.parse(await readFile(this.lockPath, 'utf8')) as { ownerToken?: unknown };
        if (current.ownerToken === ownerToken) await unlink(this.lockPath);
      } catch (cleanupError) {
        if (!missing(cleanupError)) {
          // Cleanup is best-effort; a leftover lock is safer than deleting
          // another owner's lock after an unexpected filesystem race.
        }
      }
    }
  }

  private async captureBeforeImage(): Promise<TransactionJournal> {
    const entries: JournalEntry[] = [];
    for (const name of MANAGED_DIRS) {
      const dir = path.join(this.root, name);
      for (const entry of (await readdir(dir)).filter((item) => item.endsWith('.json')).sort()) {
        const file = path.join(dir, entry);
        const info = await lstat(file);
        if (info.isSymbolicLink() || !info.isFile()) {
          throw new SandboxError('PROVIDER_ERROR', 'transaction cannot include a non-regular storage record');
        }
        assertPrivateMode(info.mode, 'storage record');
        entries.push({ path: `${name}/${entry}`, content: (await readFile(file)).toString('base64') });
      }
    }
    return { version: JOURNAL_VERSION, entries };
  }

  private async writeTransactionJournal(payload: TransactionJournal): Promise<void> {
    const envelope: JournalEnvelope = { version: JOURNAL_VERSION, checksum: digest(payload), payload };
    const temp = path.join(this.root, `.tgg-forge.transaction.${randomUUID()}.tmp`);
    const handle = await open(temp, 'wx', 0o600);
    try {
      await handle.writeFile(JSON.stringify(envelope) + '\n', 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await rename(temp, this.journalPath);
      const rootHandle = await open(this.root, 'r');
      try { await rootHandle.sync(); } finally { await rootHandle.close(); }
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  private async recoverTransactionJournal(): Promise<boolean> {
    let raw: string;
    try {
      const info = await lstat(this.journalPath);
      if (info.isSymbolicLink() || !info.isFile()) throw new SandboxError('PROVIDER_ERROR', 'transaction journal must be a regular file');
      assertPrivateMode(info.mode, 'transaction journal');
      raw = await readFile(this.journalPath, 'utf8');
    }
    catch (error) { if (missing(error)) return false; throw error; }
    let envelope: JournalEnvelope;
    try { envelope = JSON.parse(raw) as JournalEnvelope; }
    catch { throw new SandboxError('PROVIDER_ERROR', 'transaction journal is corrupt JSON; storage is locked for manual recovery'); }
    const payload = envelope?.payload;
    if (!envelope || envelope.version !== JOURNAL_VERSION || !payload || payload.version !== JOURNAL_VERSION ||
        !Array.isArray(payload.entries) || envelope.checksum !== digest(payload)) {
      throw new SandboxError('PROVIDER_ERROR', 'transaction journal integrity check failed; storage is locked for manual recovery');
    }
    const before = new Map<string, string>();
    for (const entry of payload.entries) {
      if (!entry || typeof entry.path !== 'string' ||
          !/^(environments|states|snapshots)\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.json$/.test(entry.path) ||
          typeof entry.content !== 'string' || before.has(entry.path)) {
        throw new SandboxError('PROVIDER_ERROR', 'transaction journal contains an unsafe or duplicate path; storage is locked for manual recovery');
      }
      const bytes = Buffer.from(entry.content, 'base64');
      if (bytes.toString('base64') !== entry.content) {
        throw new SandboxError('PROVIDER_ERROR', 'transaction journal contains invalid before-image data; storage is locked for manual recovery');
      }
      before.set(entry.path, entry.content);
    }
    // Recovery is idempotent: the journal remains until every before-image is
    // restored and directory metadata is flushed. A second crash repeats it.
    for (const name of MANAGED_DIRS) {
      const dir = path.join(this.root, name);
      for (const fileName of (await readdir(dir)).filter((item) => item.endsWith('.json'))) {
        if (!before.has(`${name}/${fileName}`)) await unlink(path.join(dir, fileName));
      }
    }
    for (const [relative, encoded] of before) {
      const destination = path.join(this.root, relative);
      const dir = path.dirname(destination);
      const temp = path.join(dir, `.recover.${randomUUID()}.tmp`);
      const handle = await open(temp, 'wx', 0o600);
      try { await handle.writeFile(Buffer.from(encoded, 'base64')); await handle.sync(); }
      finally { await handle.close(); }
      await rename(temp, destination);
    }
    for (const name of MANAGED_DIRS) {
      const dirHandle = await open(path.join(this.root, name), 'r');
      try { await dirHandle.sync(); } finally { await dirHandle.close(); }
    }
    await unlink(this.journalPath);
    const rootHandle = await open(this.root, 'r');
    try { await rootHandle.sync(); } finally { await rootHandle.close(); }
    return true;
  }

  /** Execute a group of provider mutations as one recoverable local transaction. */
  async transaction<T>(operation: () => Promise<T>): Promise<T> {
    if (this.transactionContext.getStore()) return operation();
    return this.withLock(async () => {
      const before = await this.captureBeforeImage();
      await this.writeTransactionJournal(before);
      return this.transactionContext.run(true, async () => {
        try {
          const result = await operation();
          await unlink(this.journalPath);
          const rootHandle = await open(this.root, 'r');
          try { await rootHandle.sync(); } finally { await rootHandle.close(); }
          return result;
        } catch (error) {
          await this.recoverTransactionJournal();
          throw error;
        }
      });
    });
  }

  private file(kind: 'environments' | 'states' | 'snapshots', id: string): string {
    return path.join(this.root, kind, `${safeId(id)}.json`);
  }

  private async readRecord<T>(
    kind: 'environments' | 'states' | 'snapshots',
    id: string,
    expectedKind: Envelope<T>['kind'],
  ): Promise<T | undefined> {
    const file = this.file(kind, id);
    let raw: string;
    try {
      const info = await lstat(file);
      if (info.isSymbolicLink() || !info.isFile()) {
        throw new SandboxError('PROVIDER_ERROR', 'refusing to read a non-regular storage record');
      }
      assertPrivateMode(info.mode, 'storage record');
      raw = await readFile(file, 'utf8');
    } catch (error) {
      if (missing(error)) return undefined;
      throw error;
    }
    let envelope: Envelope<T>;
    try {
      envelope = JSON.parse(raw) as Envelope<T>;
    } catch {
      throw new SandboxError('CHECKSUM_MISMATCH', `corrupt ${expectedKind} record: ${safeId(id)}`);
    }
    if (
      envelope.formatVersion !== FORMAT_VERSION ||
      envelope.kind !== expectedKind ||
      !envelope.payload ||
      typeof envelope.checksum !== 'string' ||
      digest(envelope.payload) !== envelope.checksum
    ) {
      throw new SandboxError('CHECKSUM_MISMATCH', `integrity check failed for ${expectedKind}: ${safeId(id)}`);
    }
    return envelope.payload;
  }

  private async writeRecord<T>(
    kind: 'environments' | 'states' | 'snapshots',
    id: string,
    recordKind: Envelope<T>['kind'],
    payload: T,
    exclusive = false,
  ): Promise<void> {
    const destination = this.file(kind, id);
    const dir = path.dirname(destination);
    const existing = await lstat(destination).catch((error: unknown) => {
      if (missing(error)) return undefined;
      throw error;
    });
    if (existing?.isSymbolicLink() || existing && !existing.isFile()) {
      throw new SandboxError('PROVIDER_ERROR', 'refusing to replace a non-regular storage record');
    }
    if (existing) assertPrivateMode(existing.mode, 'storage record');
    if (exclusive && existing) {
      throw new SandboxError('ALREADY_EXISTS', `${recordKind} already exists: ${safeId(id)}`);
    }
    const envelope: Envelope<T> = {
      formatVersion: FORMAT_VERSION,
      kind: recordKind,
      checksum: digest(payload),
      payload,
    };
    const temp = path.join(dir, `.${safeId(id)}.${randomUUID()}.tmp`);
    try {
      const handle = await open(temp, 'wx', 0o600);
      try {
        await handle.writeFile(JSON.stringify(envelope) + '\n', 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
      if (exclusive) {
        // The provider-wide lock makes the preceding existence check exclusive
        // across cooperating TGG FORGE processes.
        if (await lstat(destination).then(() => true).catch((e: unknown) => {
          if (missing(e)) return false;
          throw e;
        })) throw new SandboxError('ALREADY_EXISTS', `${recordKind} already exists: ${safeId(id)}`);
      }
      await rename(temp, destination);
      const dirHandle = await open(dir, 'r');
      try { await dirHandle.sync(); } finally { await dirHandle.close(); }
    } catch (error) {
      // Also remove a partial temp file if writeFile or fsync fails before the
      // rename phase begins. Leaving it behind wastes space after interruptions.
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  private async listRecords<T>(
    kind: 'environments' | 'states' | 'snapshots',
    recordKind: Envelope<T>['kind'],
  ): Promise<T[]> {
    const names = (await readdir(path.join(this.root, kind))).filter((name) => name.endsWith('.json')).sort();
    const values: T[] = [];
    for (const name of names) {
      const id = name.slice(0, -5);
      const value = await this.readRecord<T>(kind, id, recordKind);
      if (value !== undefined) values.push(value);
    }
    return values;
  }

  async createEnvironment(env: Environment): Promise<void> {
    await this.withLock(async () => this.writeRecord('environments', env.id, 'environment', env, true));
  }
  async getEnvironment(id: string): Promise<Environment | undefined> {
    return this.withLock(async () => {
      const value = await this.readRecord<Environment>('environments', id, 'environment');
      return value ? { ...value, createdAt: new Date(value.createdAt), updatedAt: new Date(value.updatedAt) } : undefined;
    });
  }
  async updateEnvironment(env: Environment): Promise<void> {
    await this.withLock(async () => {
      if (!await this.readRecord('environments', env.id, 'environment')) {
        throw new SandboxError('NOT_FOUND', `environment not found: ${safeId(env.id)}`);
      }
      await this.writeRecord('environments', env.id, 'environment', env);
    });
  }
  async deleteEnvironment(id: string): Promise<void> {
    await this.withLock(async () => {
      const file = this.file('environments', id);
      if (!await this.readRecord('environments', id, 'environment')) {
        throw new SandboxError('NOT_FOUND', `environment not found: ${safeId(id)}`);
      }
      await unlink(file);
      await unlink(this.file('states', id)).catch((error: unknown) => { if (!missing(error)) throw error; });
    });
  }
  async listEnvironments(): Promise<Environment[]> {
    return this.withLock(async () => (await this.listRecords<Environment>('environments', 'environment'))
      .map((e) => ({ ...e, createdAt: new Date(e.createdAt), updatedAt: new Date(e.updatedAt) })));
  }

  async readState(environmentId: string): Promise<SandboxState | undefined> {
    return this.withLock(async () => {
      const state = await this.readRecord<SandboxState>('states', environmentId, 'state');
      if (!state || this.includeSecrets) return state;
      return { ...state, files: filterSecrets(state.files).included };
    });
  }
  async writeState(state: SandboxState): Promise<void> {
    await this.withLock(async () => {
      // Do not silently overwrite a damaged existing record; callers must
      // explicitly recover or remove it after inspecting the corruption.
      await this.readRecord('states', state.environmentId, 'state');
      const persistedState = this.includeSecrets
        ? state
        : { ...state, files: filterSecrets(state.files).included };
      await this.writeRecord('states', state.environmentId, 'state', persistedState);
    });
  }
  async deleteState(environmentId: string): Promise<void> {
    await this.withLock(async () => {
      const file = this.file('states', environmentId);
      if (!await this.readRecord('states', environmentId, 'state')) {
        throw new SandboxError('NOT_FOUND', `state not found: ${safeId(environmentId)}`);
      }
      await unlink(file);
    });
  }

  async saveSnapshot(snapshot: Snapshot, state: SandboxState): Promise<void> {
    await this.withLock(async () => {
      if (!this.includeSecrets && filterSecrets(state.files).excluded.length > 0) {
        throw new SandboxError('INVALID_ARGUMENT', 'snapshot contains secret files; enable includeSecrets explicitly to persist them');
      }
      const payload: SnapshotPayload = {
        snapshot: { ...snapshot, createdAt: snapshot.createdAt.toISOString() },
        state,
      };
      await this.writeRecord('snapshots', snapshot.id, 'snapshot', payload, true);
    });
  }
  async getSnapshot(id: string): Promise<Snapshot | undefined> {
    return this.withLock(async () => {
      const value = await this.readRecord<SnapshotPayload>('snapshots', id, 'snapshot');
      return value ? { ...value.snapshot, createdAt: new Date(value.snapshot.createdAt) } : undefined;
    });
  }
  async getSnapshotState(id: string): Promise<SandboxState | undefined> {
    return this.withLock(async () => {
      const state = (await this.readRecord<SnapshotPayload>('snapshots', id, 'snapshot'))?.state;
      if (state && !this.includeSecrets && filterSecrets(state.files).excluded.length > 0) {
        throw new SandboxError('PROVIDER_ERROR', 'snapshot contains secret files; reopen the provider with includeSecrets enabled');
      }
      return state;
    });
  }
  async deleteSnapshot(id: string): Promise<void> {
    await this.withLock(async () => {
      const file = this.file('snapshots', id);
      if (!await this.readRecord('snapshots', id, 'snapshot')) {
        throw new SandboxError('NOT_FOUND', `snapshot not found: ${safeId(id)}`);
      }
      await unlink(file);
    });
  }
  async listSnapshots(environmentId?: string): Promise<Snapshot[]> {
    return this.withLock(async () => {
      const records = await this.listRecords<SnapshotPayload>('snapshots', 'snapshot');
      return records
        .filter((r) => !environmentId || r.snapshot.environmentId === environmentId)
        .map((r) => ({ ...r.snapshot, createdAt: new Date(r.snapshot.createdAt) }))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    });
  }
}
