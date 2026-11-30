/**
 * TGG Server durable data-directory lock.
 *
 * The deployment engine serialises requests inside one process, but a CLI
 * cleanup and a running server are two processes on the same data directory.
 * Every registry mutation (deploy, rollback, retention, protection, app
 * creation) and every backup or restore takes this one lock. It is deliberately
 * coarse: `apps.json` is a single shared file, so two writers that only locked
 * their own app could still lose each other's records.
 *
 * - `mkdir` is the atomic acquisition, so no lockfile race is possible.
 * - the lock records an owner token, operation, pid and host.
 * - a lock is stolen only when its owner is provably gone: same host and a pid
 *   that no longer exists, or metadata that never appeared after a long grace.
 *   No timestamp ever steals a live lock.
 * - stealing is compare-and-steal: the directory is renamed first and its token
 *   re-read, so a lock released and re-acquired meanwhile is put back.
 * - release verifies the token, so a stale handle cannot remove a new owner.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';

export const LOCK_BUSY = 'TGG_LOCK_BUSY';
export const LOCK_DIRECTORY = '.locks';

const LOCK_NAME = 'data';
const DEFAULT_WAIT_MS = 30_000;
const MISSING_META_GRACE_MS = 30_000;

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

const readJson = async (file) => {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
};

function busyError(holder, reason) {
  const owner = holder ? `pid ${holder.pid} on ${holder.host}` : 'another process';
  const operation = holder?.operation ? `"${holder.operation}"` : 'an operation';
  const since = holder?.acquiredAt ? ` since ${holder.acquiredAt}` : '';
  const error = new Error(
    `TGG Server is busy: ${operation} is running${since} (${owner}); retry when it finishes.`,
  );
  error.code = LOCK_BUSY;
  error.details = { reason, holder };
  return error;
}

export class DurableLocks {
  constructor({
    dataDir,
    hostname = os.hostname(),
    pid = process.pid,
    waitMs = DEFAULT_WAIT_MS,
    owner = null,
  } = {}) {
    if (!dataDir) throw new Error('DurableLocks needs a dataDir.');
    this.dataDir = dataDir;
    this.dir = join(dataDir, LOCK_DIRECTORY);
    this.path = join(this.dir, LOCK_NAME);
    this.hostname = hostname;
    this.pid = pid;
    this.waitMs = waitMs;
    this.owner = owner || `${hostname}#${pid}-${randomUUID().slice(0, 8)}`;
  }

  async _read() {
    const stat = await fs.stat(this.path).catch(() => null);
    if (!stat?.isDirectory()) return null;
    const meta = await readJson(join(this.path, 'meta.json'));
    return { meta, mtimeMs: stat.mtimeMs };
  }

  /** A lock is live unless its owner is provably gone. */
  _isLive(entry) {
    if (!entry.meta) {
      // Acquisition creates the directory, then its metadata. A crash in
      // between leaves an empty directory; only a long age proves it abandoned.
      return Date.now() - entry.mtimeMs < MISSING_META_GRACE_MS;
    }
    const meta = entry.meta;
    if (meta.host && meta.host !== this.hostname) {
      // A different host cannot be probed from here. Never steal it: report it
      // and let an operator remove the directory after verifying the host.
      return true;
    }
    const pid = Number(meta.pid);
    if (!Number.isInteger(pid) || pid <= 0 || pid === this.pid) return true;
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      if (error.code === 'ESRCH') return false;
      return true; // EPERM and anything unexpected: the owner exists.
    }
  }

  _describe(entry) {
    const meta = entry.meta || {};
    const acquiredAt = meta.acquiredAt || new Date(entry.mtimeMs).toISOString();
    const started = Date.parse(acquiredAt);
    return {
      operation: meta.operation || 'unknown operation',
      owner: meta.owner || null,
      pid: meta.pid ?? null,
      host: meta.host || null,
      acquiredAt,
      heldMs: Number.isFinite(started) ? Math.max(0, Date.now() - started) : 0,
      live: this._isLive(entry),
    };
  }

  /** Atomic compare-and-steal of a lock judged stale. */
  async _breakStale(entry) {
    const quarantine = join(this.dir, `.stale-${randomUUID().slice(0, 8)}`);
    try {
      await fs.rename(this.path, quarantine);
    } catch (error) {
      if (error.code === 'ENOENT') return true; // already gone
      throw error;
    }
    const meta = await readJson(join(quarantine, 'meta.json'));
    const changed = entry.meta ? Boolean(meta?.token) && meta.token !== entry.meta.token : Boolean(meta);
    if (changed) {
      // Someone released and re-acquired between the check and the rename.
      await fs.rename(quarantine, this.path).catch(() => {});
      return false;
    }
    await fs.rm(quarantine, { recursive: true, force: true });
    return true;
  }

  /**
   * Acquire the data lock. Waits up to `waitMs` for a live holder, then throws
   * TGG_LOCK_BUSY carrying the holder's diagnostics.
   */
  async acquire({ operation = 'operation', waitMs = this.waitMs } = {}) {
    await fs.mkdir(this.dir, { recursive: true });
    const deadline = Date.now() + Math.max(0, waitMs);
    let holder = null;
    for (;;) {
      const existing = await this._read();
      if (existing) {
        if (!this._isLive(existing)) {
          if (await this._breakStale(existing)) continue;
          holder = this._describe(existing);
        } else {
          holder = this._describe(existing);
        }
      } else {
        try {
          await fs.mkdir(this.path);
        } catch (error) {
          if (error.code === 'EEXIST') continue;
          throw error;
        }
        const acquiredAt = new Date().toISOString();
        const meta = {
          token: randomUUID(),
          operation,
          owner: this.owner,
          pid: this.pid,
          host: this.hostname,
          acquiredAt,
        };
        try {
          await fs.writeFile(join(this.path, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, { mode: 0o600 });
        } catch (error) {
          // Leave no metadata-less directory behind: that would block for the
          // whole grace period after a failed acquisition.
          await fs.rm(this.path, { recursive: true, force: true }).catch(() => {});
          throw error;
        }
        return { meta };
      }
      if (Date.now() >= deadline) throw busyError(holder, 'another operation holds the data lock');
      await sleep(25 + Math.floor(Math.random() * 25));
    }
  }

  /** Release a lock this handle owns. Returns false if it was already gone. */
  async release(lock) {
    if (!lock?.meta?.token) return false;
    const current = await this._read();
    if (!current || current.meta?.token !== lock.meta.token) return false;
    const released = join(this.dir, `.released-${randomUUID().slice(0, 8)}`);
    try {
      await fs.rename(this.path, released);
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
    await fs.rm(released, { recursive: true, force: true });
    return true;
  }

  /** Run `task` while holding the data lock. */
  async withLock({ operation, waitMs }, task) {
    const lock = await this.acquire({ operation, waitMs });
    try {
      return await task(lock);
    } finally {
      await this.release(lock).catch(() => {});
    }
  }

  /** Diagnostics for a blocked or curious caller; never mutates a live lock. */
  async status() {
    const entry = await this._read();
    return {
      directory: this.dir,
      hostname: this.hostname,
      pid: this.pid,
      owner: this.owner,
      locks: entry ? [this._describe(entry)] : [],
    };
  }
}
