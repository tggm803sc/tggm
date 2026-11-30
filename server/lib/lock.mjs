/**
 * TGG Server durable cross-process locks.
 *
 * The deployment engine serialises requests inside one process, but a CLI
 * cleanup and a running server are two processes on the same data directory.
 * Without a lock on disk, an applied retention could delete a snapshot while a
 * rollback is activating it, or while a backup is copying it.
 *
 * Every registry-mutating operation (deploy, rollback, retention, protection,
 * app creation) and every backup or restore takes the same data-directory lock.
 * That is deliberately coarse: `apps.json` is one shared file, so two writers
 * that only locked their own app could still lose each other's records. The
 * lock is held for the length of one operation, not for the server's lifetime.
 *
 * Guarantees:
 * - `mkdir` is the atomic acquisition, so no lockfile race is possible.
 * - the lock records owner token, operation, pid, host and timestamps.
 * - a lock is only stolen when its owner is provably gone: same host and a pid
 *   that no longer exists, or metadata that never appeared after a long grace.
 *   An expired timestamp alone never steals a live lock.
 * - stealing is compare-and-steal: the directory is renamed first and its token
 *   re-read, so a lock released and re-acquired meanwhile is put back.
 * - release verifies the token, so an operation can never release a lock that
 *   now belongs to another process.
 * - a heartbeat refreshes the timestamps for a long backup; it never shortens
 *   the lock.
 */
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';

export const LOCK_BUSY = 'TGG_LOCK_BUSY';
export const LOCK_DIRECTORY = '.locks';
export const LOCK_RESOURCE = 'global';

const DEFAULT_WAIT_MS = 10_000;
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const DEFAULT_HEARTBEAT_MS = 2_000;
const MISSING_META_GRACE_MS = 30_000;

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));

const readJson = async (file) => {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
};

function busyError(resource, holder, reason) {
  const owner = holder ? `pid ${holder.pid} on ${holder.host}` : 'another process';
  const operation = holder?.operation ? `"${holder.operation}"` : 'an operation';
  const since = holder?.acquiredAt ? ` since ${holder.acquiredAt}` : '';
  const error = new Error(
    `TGG Server is busy: ${operation} is running${since} (${owner}); retry when it finishes.`,
  );
  error.code = LOCK_BUSY;
  error.details = { resource, reason, holder };
  return error;
}

export class DurableLocks {
  constructor({
    dataDir,
    hostname = os.hostname(),
    pid = process.pid,
    waitMs = DEFAULT_WAIT_MS,
    ttlMs = DEFAULT_TTL_MS,
    heartbeatMs = DEFAULT_HEARTBEAT_MS,
    owner = null,
    now = () => Date.now(),
  } = {}) {
    if (!dataDir) throw new Error('DurableLocks needs a dataDir.');
    this.dataDir = dataDir;
    this.dir = join(dataDir, LOCK_DIRECTORY);
    this.hostname = hostname;
    this.pid = pid;
    this.waitMs = waitMs;
    this.ttlMs = ttlMs;
    this.heartbeatMs = heartbeatMs;
    this.owner = owner || `${hostname}#${pid}-${randomUUID().slice(0, 8)}`;
    this.now = now;
    this.heartbeats = new Map();
    this.held = new Map();
  }

  path(name = LOCK_RESOURCE) {
    return join(this.dir, name);
  }

  async _read(name) {
    const dir = this.path(name);
    const stat = await fs.stat(dir).catch(() => null);
    if (!stat?.isDirectory()) return null;
    const meta = await readJson(join(dir, 'meta.json'));
    return { name, dir, meta, stat };
  }

  async _list() {
    const entries = await fs.readdir(this.dir, { withFileTypes: true }).catch((error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const locks = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const lock = await this._read(entry.name);
      if (lock) locks.push(lock);
    }
    return locks;
  }

  /** A lock is live unless its owner is provably gone. */
  _isLive(entry) {
    const meta = entry.meta;
    if (!meta) {
      // Acquisition creates the directory, then its metadata. A crash in
      // between leaves an empty directory; only a long age proves it abandoned.
      return this.now() - entry.stat.mtimeMs < MISSING_META_GRACE_MS;
    }
    if (meta.host && meta.host !== this.hostname) {
      // A different host cannot be probed from here. Never steal it: report it
      // and let an operator remove the directory after verifying the host.
      return true;
    }
    const pid = Number(meta.pid);
    if (!Number.isInteger(pid) || pid <= 0) return true;
    if (pid === this.pid) return true;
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
    const acquiredAt = meta.acquiredAt || entry.stat.mtime.toISOString();
    const started = Date.parse(acquiredAt);
    return {
      resource: meta.resource || entry.name,
      operation: meta.operation || 'unknown operation',
      owner: meta.owner || null,
      pid: meta.pid ?? null,
      host: meta.host || null,
      acquiredAt,
      heartbeatAt: meta.heartbeatAt || null,
      expiresAt: meta.expiresAt || null,
      heldMs: Number.isFinite(started) ? Math.max(0, this.now() - started) : 0,
      live: this._isLive(entry),
    };
  }

  /** Atomic compare-and-steal of a lock judged stale. */
  async _breakStale(entry) {
    const quarantine = join(this.dir, `.stale-${entry.name}-${randomUUID().slice(0, 8)}`);
    try {
      await fs.rename(entry.dir, quarantine);
    } catch (error) {
      if (error.code === 'ENOENT') return true; // already gone
      throw error;
    }
    const meta = await readJson(join(quarantine, 'meta.json'));
    const changed = entry.meta ? Boolean(meta?.token) && meta.token !== entry.meta.token : Boolean(meta);
    if (changed) {
      // Someone released and re-acquired between the check and the rename.
      await fs.rename(quarantine, entry.dir).catch(() => {});
      return false;
    }
    await fs.rm(quarantine, { recursive: true, force: true });
    return true;
  }

  _startHeartbeat(lock) {
    if (!(this.heartbeatMs > 0)) return;
    const timer = setInterval(() => {
      const at = new Date(this.now()).toISOString();
      const meta = { ...lock.meta, heartbeatAt: at, expiresAt: new Date(this.now() + this.ttlMs).toISOString() };
      lock.meta = meta;
      fs.writeFile(join(lock.dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, { mode: 0o600 }).catch(() => {});
    }, this.heartbeatMs);
    timer.unref?.();
    this.heartbeats.set(lock.meta.token, timer);
  }

  /**
   * Acquire the data-directory lock. Waits up to `waitMs` for a live holder,
   * then throws TGG_LOCK_BUSY carrying the holder's diagnostics.
   */
  async acquire({ resource = LOCK_RESOURCE, operation = 'operation', waitMs = this.waitMs, ttlMs = this.ttlMs } = {}) {
    if (resource !== LOCK_RESOURCE) {
      throw new Error(`Unsupported lock resource "${resource}"; this server has one data-directory lock.`);
    }
    await fs.mkdir(this.dir, { recursive: true });
    const deadline = this.now() + Math.max(0, waitMs);
    let blocked = null;
    for (;;) {
      const existing = await this._read(resource);
      if (existing) {
        if (!this._isLive(existing)) {
          const broken = await this._breakStale(existing);
          if (broken) continue;
        }
        blocked = this._describe(existing);
      } else {
        const dir = this.path(resource);
        try {
          await fs.mkdir(dir);
          const acquiredAt = new Date(this.now()).toISOString();
          const meta = {
            token: randomUUID(),
            resource,
            operation,
            owner: this.owner,
            pid: this.pid,
            host: this.hostname,
            acquiredAt,
            heartbeatAt: acquiredAt,
            expiresAt: new Date(this.now() + ttlMs).toISOString(),
          };
          try {
            await fs.writeFile(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, { mode: 0o600 });
          } catch (error) {
            await fs.rm(dir, { recursive: true, force: true });
            throw error;
          }
          const lock = { name: resource, dir, meta };
          this.held.set(meta.token, lock);
          this._startHeartbeat(lock);
          return lock;
        } catch (error) {
          if (error.code !== 'EEXIST') throw error;
          continue;
        }
      }
      if (this.now() >= deadline) {
        throw busyError(resource, blocked, blocked ? 'another operation holds the data lock' : 'lock is held');
      }
      await sleep(25 + Math.floor(Math.random() * 25));
    }
  }

  /** Release a lock this instance owns. Returns false if it was already gone. */
  async release(lock) {
    if (!lock) return false;
    this.held.delete(lock.meta.token);
    const timer = this.heartbeats.get(lock.meta.token);
    if (timer) {
      clearInterval(timer);
      this.heartbeats.delete(lock.meta.token);
    }
    const current = await this._read(lock.name);
    if (!current || current.meta?.token !== lock.meta.token) return false;
    const released = join(this.dir, `.released-${lock.name}-${randomUUID().slice(0, 8)}`);
    try {
      await fs.rename(lock.dir, released);
    } catch (error) {
      if (error.code === 'ENOENT') return false;
      throw error;
    }
    await fs.rm(released, { recursive: true, force: true });
    return true;
  }

  /** Run `task` while holding the data-directory lock. */
  async withLock({ resource = LOCK_RESOURCE, operation, waitMs, ttlMs }, task) {
    const lock = await this.acquire({ resource, operation, waitMs, ttlMs });
    try {
      return await task(lock);
    } finally {
      await this.release(lock).catch(() => {});
    }
  }

  /** Diagnostics for a blocked or curious caller; never mutates a live lock. */
  async status() {
    const locks = (await this._list()).map((entry) => this._describe(entry));
    return { directory: this.dir, hostname: this.hostname, pid: this.pid, owner: this.owner, locks };
  }

  /** Release everything this instance still holds (shutdown paths). */
  async releaseAll() {
    for (const lock of [...this.held.values()]) await this.release(lock).catch(() => {});
  }
}
