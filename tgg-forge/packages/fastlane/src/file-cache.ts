/**
 * Durable local Fastlane cache.
 *
 * Keys are SHA-256 hashed so user-controlled cache keys never become paths.
 * Values are JSON-only; writes use same-directory temp files, fsync and rename.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, lstat, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { CacheAdapter } from './index.js';

interface CacheEnvelope<T> {
  version: 1;
  expiresAt: number;
  value: T;
}

function missing(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT';
}

async function syncDirectory(directory: string): Promise<void> {
  // Windows does not support fsync on directory handles (EPERM). File data is
  // still fsynced before atomic rename; POSIX additionally flushes directory metadata.
  if (process.platform === 'win32') return;
  const handle = await open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

export class FileCacheAdapter implements CacheAdapter {
  readonly root: string;

  constructor(rootDirectory: string) {
    if (!rootDirectory.trim()) throw new Error('cache directory is required');
    this.root = path.resolve(rootDirectory);
  }

  private filename(key: string): string {
    const digest = createHash('sha256').update(key, 'utf8').digest('hex');
    return path.join(this.root, `${digest}.json`);
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('cache root must be a real directory');
    if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
      throw new Error('cache root permissions expose data to group/other users');
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!key) throw new Error('cache key is required');
    await this.ensureRoot();
    const file = this.filename(key);
    let raw: string;
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('cache entry must be a regular file');
      if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
        throw new Error('cache entry permissions expose data to group/other users');
      }
      raw = await readFile(file, 'utf8');
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
    let envelope: CacheEnvelope<T>;
    try {
      envelope = JSON.parse(raw) as CacheEnvelope<T>;
    } catch {
      throw new Error('cache entry is corrupt; refusing to treat it as a cache miss');
    }
    if (envelope.version !== 1 || !Number.isFinite(envelope.expiresAt) || !('value' in envelope)) {
      throw new Error('cache entry has an unsupported or invalid envelope');
    }
    if (envelope.expiresAt <= Date.now()) {
      await unlink(file).catch((error: unknown) => { if (!missing(error)) throw error; });
      return null;
    }
    return envelope.value;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    if (!key) throw new Error('cache key is required');
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1) throw new RangeError('cache TTL must be a positive integer');
    await this.ensureRoot();
    const file = this.filename(key);
    const envelope: CacheEnvelope<T> = {
      version: 1,
      expiresAt: Date.now() + ttlSeconds * 1000,
      value,
    };
    const serialized = JSON.stringify(envelope);
    if (serialized === undefined) throw new Error('cache value must be JSON-serializable');
    const temp = path.join(this.root, `.${randomUUID()}.tmp`);
    try {
      const handle = await open(temp, 'wx', 0o600);
      try {
        await handle.writeFile(serialized + '\n', 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
      const existing = await lstat(file).catch((error: unknown) => {
        if (missing(error)) return undefined;
        throw error;
      });
      if (existing && (!existing.isFile() || existing.isSymbolicLink())) {
        throw new Error('refusing to replace a non-regular cache entry');
      }
      await rename(temp, file);
      await syncDirectory(this.root);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}
