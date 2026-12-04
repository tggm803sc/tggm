/**
 * Durable single-host task-definition store.
 *
 * Definitions are checksummed and atomically replaced. Mutations use an
 * exclusive owner-token lock so concurrent read/modify/write updates cannot
 * silently overwrite one another. This is a local single-host adapter, not a
 * distributed queue or network-filesystem lock.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, lstat, unlink } from 'node:fs/promises';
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
function isMissing(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT';
}

async function syncDirectory(directory: string): Promise<void> {
  // Windows does not expose directory fsync through Node; file data is still
  // fsynced before atomic rename, while POSIX also flushes directory metadata.
  if (process.platform === 'win32') return;
  const handle = await open(directory, 'r');
  try { await handle.sync(); } finally { await handle.close(); }
}

export class FileTaskQueueStore {
  readonly root: string;
  private readonly file: string;
  private readonly lockFile: string;

  constructor(rootDirectory: string) {
    if (!rootDirectory.trim()) throw new Error('task queue storage directory is required');
    this.root = path.resolve(rootDirectory);
    this.file = path.join(this.root, 'tasks.json');
    this.lockFile = path.join(this.root, '.tasks.lock');
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('task queue root must be a real directory');
    if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) throw new Error('task queue permissions expose records to group/other users');
  }

  private validate(tasks: Task[]): void {
    const ids = new Set<string>();
    for (const task of tasks) {
      if (!task.id || ids.has(task.id)) throw new Error('task queue requires unique, non-empty task IDs');
      ids.add(task.id);
    }
  }

  private async readUnlocked(): Promise<Task[]> {
    let raw: string;
    try {
      const info = await lstat(this.file);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('task queue file must be a regular file');
      if (process.platform !== 'win32' && (info.mode & 0o077) !== 0) throw new Error('task queue file permissions expose records to group/other users');
      raw = await readFile(this.file, 'utf8');
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
    let envelope: QueueEnvelope;
    try { envelope = JSON.parse(raw) as QueueEnvelope; }
    catch { throw new Error('task queue record is corrupt JSON'); }
    if (!envelope || envelope.version !== 1 || !Array.isArray(envelope.tasks) ||
        typeof envelope.checksum !== 'string' || digest(JSON.stringify(envelope.tasks)) !== envelope.checksum) {
      throw new Error('task queue integrity check failed');
    }
    const tasks = envelope.tasks.map((task) => {
      const createdAt = new Date(task.createdAt);
      if (!task.id || !task.title || !task.repository || Number.isNaN(createdAt.getTime()) ||
          !Array.isArray(task.requiredCapabilities) || !Array.isArray(task.dependsOn) ||
          !['open', 'assigned', 'in-progress', 'done', 'blocked'].includes(task.status)) {
        throw new Error('task queue contains an invalid task record');
      }
      return { ...task, createdAt };
    });
    this.validate(tasks);
    return tasks;
  }

  private async writeUnlocked(tasks: Task[]): Promise<void> {
    this.validate(tasks);
    const envelope = serialize(tasks);
    const temp = path.join(this.root, `.tasks.${randomUUID()}.tmp`);
    try {
      const handle = await open(temp, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify(envelope) + '\n', 'utf8'); await handle.sync(); }
      finally { await handle.close(); }
      await rename(temp, this.file);
      await syncDirectory(this.root);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  private async withWriterLock<T>(operation: () => Promise<T>): Promise<T> {
    await this.ensureRoot();
    const ownerToken = randomUUID();
    let handle: Awaited<ReturnType<typeof open>> | undefined;
    const startedAt = Date.now();
    while (!handle) {
      try {
        handle = await open(this.lockFile, 'wx', 0o600);
      } catch (error) {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST')) throw error;
        if (Date.now() - startedAt >= 5_000) {
          throw new Error('timed out waiting for task queue writer lock; stale locks require operator review');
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
        if (!isMissing(error)) {
          // Preserve uncertain lock state; deleting another writer's lock is worse.
        }
      }
    }
  }

  async list(): Promise<Task[]> {
    await this.ensureRoot();
    return this.readUnlocked();
  }

  async replace(tasks: Task[]): Promise<void> {
    await this.withWriterLock(async () => this.writeUnlocked(tasks));
  }

  /** Atomic single-host read/modify/write operation. Callback failures do not publish changes. */
  async update(mutator: (tasks: Task[]) => Task[] | Promise<Task[]>): Promise<Task[]> {
    return this.withWriterLock(async () => {
      const current = await this.readUnlocked();
      const next = await mutator(current);
      this.validate(next);
      await this.writeUnlocked(next);
      return next;
    });
  }
}
