/**
 * Durable single-host task-definition store.
 *
 * This persists task definitions atomically but deliberately does not claim
 * distributed queue semantics. Atomic cross-host claiming remains a separate
 * database-backed adapter requirement.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, lstat } from 'node:fs/promises';
import path from 'node:path';
import type { Task } from './index.js';

interface QueueEnvelope {
  version: 1;
  checksum: string;
  tasks: Array<Omit<Task, 'createdAt'> & { createdAt: string }>;
}

function digest(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
function serialize(tasks: Task[]): QueueEnvelope {
  const payload = tasks.map((task) => ({ ...task, createdAt: task.createdAt.toISOString() }));
  const canonical = JSON.stringify(payload);
  return { version: 1, checksum: digest(canonical), tasks: payload };
}

export class FileTaskQueueStore {
  readonly root: string;
  private readonly file: string;

  constructor(rootDirectory: string) {
    if (!rootDirectory.trim()) throw new Error('task queue storage directory is required');
    this.root = path.resolve(rootDirectory);
    this.file = path.join(this.root, 'tasks.json');
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('task queue root must be a real directory');
    if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) throw new Error('task queue permissions expose records to group/other users');
  }

  async list(): Promise<Task[]> {
    await this.ensureRoot();
    let raw: string;
    try {
      const info = await lstat(this.file);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('task queue file must be a regular file');
      raw = await readFile(this.file, 'utf8');
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return [];
      throw error;
    }
    const envelope = JSON.parse(raw) as QueueEnvelope;
    const canonical = JSON.stringify(envelope.tasks);
    if (envelope.version !== 1 || typeof envelope.checksum !== 'string' || digest(canonical) !== envelope.checksum || !Array.isArray(envelope.tasks)) {
      throw new Error('task queue integrity check failed');
    }
    return envelope.tasks.map((task) => {
      const createdAt = new Date(task.createdAt);
      if (!task.id || !task.title || !task.repository || Number.isNaN(createdAt.getTime()) ||
          !Array.isArray(task.requiredCapabilities) || !Array.isArray(task.dependsOn) ||
          !['open', 'assigned', 'in-progress', 'done', 'blocked'].includes(task.status)) {
        throw new Error('task queue contains an invalid task record');
      }
      return { ...task, createdAt };
    });
  }

  async replace(tasks: Task[]): Promise<void> {
    await this.ensureRoot();
    const ids = new Set<string>();
    for (const task of tasks) {
      if (!task.id || ids.has(task.id)) throw new Error('task queue requires unique, non-empty task IDs');
      ids.add(task.id);
    }
    const envelope = serialize(tasks);
    const temp = path.join(this.root, `.tasks.${randomUUID()}.tmp`);
    try {
      const handle = await open(temp, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(envelope) + '\n', 'utf8'); await handle.sync(); }
      finally { await handle.close(); }
      await rename(temp, this.file);
      const directory = await open(this.root, 'r');
      try { await directory.sync(); } finally { await directory.close(); }
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }
}
