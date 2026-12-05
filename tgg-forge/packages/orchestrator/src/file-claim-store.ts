/**
 * Durable local task-claim adapter for TGG Orchestrator.
 *
 * Exclusive file creation provides an atomic single-host claim primitive.
 * It is not a distributed lock and must not be used on untrusted or
 * network-shared filesystems.
 */
import { createHash } from 'node:crypto';
import { mkdir, open, lstat, readFile, link, unlink } from 'node:fs/promises';
import path from 'node:path';
import type { AgentId, TaskClaimStore } from './index.js';

interface ClaimRecord {
  version: 1;
  taskId: string;
  agentId: AgentId;
  createdAt: string;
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

export class FileTaskClaimStore implements TaskClaimStore {
  readonly root: string;

  constructor(rootDirectory: string) {
    if (!rootDirectory.trim()) throw new Error('task claim storage directory is required');
    this.root = path.resolve(rootDirectory);
  }

  private file(taskId: string): string {
    const key = createHash('sha256').update(taskId, 'utf8').digest('hex');
    return path.join(this.root, key + '.json');
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) {
      throw new Error('task claim storage root must be a real directory');
    }
    if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
      throw new Error('task claim storage permissions expose records to group/other users');
    }
  }

  async claim(taskId: string, agentId: AgentId): Promise<boolean> {
    if (!taskId.trim() || !String(agentId).trim()) throw new Error('task and agent identifiers are required');
    await this.ensureRoot();
    const file = this.file(taskId);
    const temp = path.join(this.root, `.claim-${createHash('sha256').update(taskId + String(agentId) + process.pid + Date.now()).digest('hex')}.tmp`);
    const record: ClaimRecord = {
      version: 1,
      taskId,
      agentId,
      createdAt: new Date().toISOString(),
    };

    // Write and fsync a complete temporary record first. A hard link publishes
    // it atomically without replacing an existing claim, so contenders never
    // observe a partially written JSON file.
    const handle = await open(temp, 'wx', 0o600);
    try {
      await handle.writeFile(JSON.stringify(record) + '\n', 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }

    try {
      await link(temp, file);
      await syncDirectory(this.root);
      return true;
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'EEXIST') throw error;
      const info = await lstat(file);
      if (!info.isFile() || info.isSymbolicLink()) {
        throw new Error('existing task claim must be a regular file');
      }
      if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
        throw new Error('existing task claim permissions expose data to group/other users');
      }
      const existing = JSON.parse(await readFile(file, 'utf8')) as Partial<ClaimRecord>;
      if (existing.version !== 1 || existing.taskId !== taskId ||
          typeof existing.agentId !== 'string' || typeof existing.createdAt !== 'string' ||
          Number.isNaN(Date.parse(existing.createdAt))) {
        throw new Error('existing task claim is corrupt or does not match its key');
      }
      return false;
    } finally {
      await unlink(temp).catch((cleanupError: unknown) => {
        if (!missing(cleanupError)) throw cleanupError;
      });
    }
  }
}
