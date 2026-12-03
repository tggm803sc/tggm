/**
 * Durable local Release Guard repository.
 *
 * Each release is a checksummed JSON envelope written atomically. This is a
 * local persistence adapter, not an authenticated identity or multi-host DB.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, readdir, rename, rm, lstat, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { Release } from './index.js';

interface StoredEnvelope {
  version: 1;
  checksum: string;
  payload: unknown;
}

export interface ReleaseStore {
  save(release: Release): Promise<void>;
  get(id: string): Promise<Release | null>;
  list(project?: string): Promise<Release[]>;
  /** Optional atomic local read/modify/write transition. */
  update?(id: string, mutate: (release: Release) => Release | Promise<Release>): Promise<Release>;
}

function missing(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT';
}

async function syncDirectory(directory: string): Promise<void> {
  // Windows does not expose directory fsync through Node; file data is still
  // fsynced before atomic rename, while POSIX also flushes directory metadata.
  if (process.platform === 'win32') return;
  const handle = await open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

function safeId(id: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(id) || id === '.' || id === '..') {
    throw new Error('unsafe release identifier');
  }
  return id;
}

function checksum(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function hydrate(payload: unknown, expectedId: string): Release {
  if (!payload || typeof payload !== 'object') throw new Error('release payload is invalid');
  const value = payload as Record<string, unknown>;
  if (value.id !== expectedId || typeof value.version !== 'string' || typeof value.project !== 'string') {
    throw new Error('release payload identity or required fields are invalid');
  }
  if (!Array.isArray(value.approvals) || !Array.isArray(value.audit)) {
    throw new Error('release payload approval/audit arrays are invalid');
  }
  const release = value as unknown as Release;
  release.createdAt = new Date(value.createdAt as string);
  if (Number.isNaN(release.createdAt.getTime())) throw new Error('release createdAt is invalid');
  release.approvals = release.approvals.map((approval) => ({
    ...approval,
    at: new Date(approval.at),
  }));
  release.audit = release.audit.map((entry) => ({
    ...entry,
    at: new Date(entry.at),
  }));
  if (release.approvals.some((approval) => Number.isNaN(approval.at.getTime())) ||
      release.audit.some((entry) => Number.isNaN(entry.at.getTime()))) {
    throw new Error('release audit/approval timestamp is invalid');
  }
  return release;
}

export class FileReleaseStore implements ReleaseStore {
  readonly root: string;
  private readonly lockFile: string;

  constructor(rootDirectory: string) {
    if (!rootDirectory.trim()) throw new Error('release storage directory is required');
    this.root = path.resolve(rootDirectory);
    this.lockFile = path.join(this.root, '.release-store.lock');
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('release storage root must be a real directory');
    if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
      throw new Error('release storage root permissions expose records to group/other users');
    }
  }

  private async withLock<T>(operation: () => Promise<T>): Promise<T> {
    await this.ensureRoot();
    const ownerToken = randomUUID();
    const startedAt = Date.now();
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    while (!handle) {
      try {
        handle = await open(this.lockFile, 'wx', 0o600);
      } catch (error) {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST')) throw error;
        if (Date.now() - startedAt >= 5_000) {
          throw new Error('timed out waiting for Release Guard store lock; stale locks require operator review');
        }
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
    try {
      await handle.writeFile(JSON.stringify({ version: 1, ownerToken, pid: process.pid, createdAt: new Date().toISOString() }) + '\n', 'utf8');
      await handle.sync();
      return await operation();
    } finally {
      await handle.close().catch(() => undefined);
      try {
        const lock = JSON.parse(await readFile(this.lockFile, 'utf8')) as { ownerToken?: unknown };
        if (lock.ownerToken === ownerToken) await unlink(this.lockFile);
      } catch (error) {
        if (!missing(error)) {
          // Keep uncertain lock state rather than risk deleting another writer's lock.
        }
      }
    }
  }

  async update(id: string, mutate: (release: Release) => Release | Promise<Release>): Promise<Release> {
    return this.withLock(async () => {
      const current = await this.get(id);
      if (!current) throw new Error(`release not found: ${id}`);
      const next = await mutate(current);
      if (next.id !== id) throw new Error('release transition cannot change the release identifier');
      await this.save(next);
      return next;
    });
  }

  private file(id: string): string {
    return path.join(this.root, `${safeId(id)}.json`);
  }

  async save(release: Release): Promise<void> {
    await this.ensureRoot();
    const file = this.file(release.id);
    const existing = await lstat(file).catch((error: unknown) => {
      if (missing(error)) return undefined;
      throw error;
    });
    if (existing && (!existing.isFile() || existing.isSymbolicLink())) {
      throw new Error('refusing to replace a non-regular release record');
    }
    const payload = JSON.parse(JSON.stringify(release)) as unknown;
    const payloadJson = JSON.stringify(payload);
    const envelope: StoredEnvelope = { version: 1, checksum: checksum(payloadJson), payload };
    const temp = path.join(this.root, `.${randomUUID()}.tmp`);
    try {
      const handle = await open(temp, 'wx', 0o600);
      try {
        await handle.writeFile(JSON.stringify(envelope) + '\n', 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temp, file);
      await syncDirectory(this.root);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async get(id: string): Promise<Release | null> {
    await this.ensureRoot();
    const file = this.file(id);
    let raw: string;
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('release record must be a regular file');
      if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
        throw new Error('release record permissions expose data to group/other users');
      }
      raw = await readFile(file, 'utf8');
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
    let envelope: StoredEnvelope;
    try {
      envelope = JSON.parse(raw) as StoredEnvelope;
    } catch {
      throw new Error('release record is corrupt JSON');
    }
    const payloadJson = JSON.stringify(envelope.payload);
    if (envelope.version !== 1 || typeof envelope.checksum !== 'string' ||
        checksum(payloadJson) !== envelope.checksum) {
      throw new Error('release record checksum mismatch');
    }
    return hydrate(envelope.payload, id);
  }

  async list(project?: string): Promise<Release[]> {
    await this.ensureRoot();
    const names = (await readdir(this.root)).filter((name) => name.endsWith('.json')).sort();
    const releases: Release[] = [];
    for (const name of names) {
      const release = await this.get(name.slice(0, -5));
      if (release && (!project || release.project === project)) releases.push(release);
    }
    return releases.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}
