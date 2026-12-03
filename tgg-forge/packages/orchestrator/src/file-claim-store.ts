/**
 * Durable local task-claim adapter for TGG Orchestrator.
 *
 * Exclusive file creation provides an atomic single-host claim primitive.
 * It is not a distributed lock and must not be used on untrusted or
 * network-shared filesystems.
 */
import { createHash } from 'node:crypto';
import { mkdir, open, lstat, readFile } from 'node:fs/promises';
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
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    try {
      handle = await open(file, 'wx', 0o600);
    } catch (error) {
      if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'EEXIST') throw error;
      const info = await lstat(file);
      if (!info.isFile() || info.isSymbolicLink()) {
        throw new Error('existing task claim must be a regular file');
      }
      if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) {
        throw new Error('existing task claim permissions expose data to group/other users');
      }
      const record = JSON.parse(await readFile(file, 'utf8')) as Partial<ClaimRecord>;
      if (record.version !== 1 || record.taskId !== taskId ||
          typeof record.agentId !== 'string' || typeof record.createdAt !== 'string' ||
          Number.isNaN(Date.parse(record.createdAt))) {
        throw new Error('existing task claim is corrupt or does not match its key');
      }
      return false;
    }

    try {
      const record: ClaimRecord = {
        version: 1,
        taskId,
        agentId,
        createdAt: new Date().toISOString(),
      };
      await handle.writeFile(JSON.stringify(record) + '\\n', 'utf8');
      await handle.sync();
      return true;
    } catch (error) {
      const createdInfo = await handle.stat().catch(() => undefined);
      await handle.close().catch(() => undefined);
      handle = undefined;
      if (createdInfo) {
        const current = await lstat(file).catch((statError: unknown) => {
          if (missing(statError)) return undefined;
          throw statError;
        });
        if (current && current.isFile() && !current.isSymbolicLink() &&
            current.dev === createdInfo.dev && current.ino === createdInfo.ino) {
          const { unlink } = await import('node:fs/promises');
          await unlink(file);
        }
      }
      throw error;
    } finally {
      await handle?.close();
    }
  }
}
