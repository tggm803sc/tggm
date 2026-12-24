/**
 * TGG Auto Suite 2027 - task store on transactional SQLite.
 *
 * Security and recovery model:
 *  - Tasks store a registered task definition id and bounded parameters, never
 *    an arbitrary command line.
 *  - Claims are atomic (BEGIN IMMEDIATE), so concurrent workers cannot claim
 *    the same task twice.
 *  - Leases are renewable with renewLease() and carry a monotonic fencing
 *    token. finishTask() verifies worker, lease id and fencing token.
 *  - Stale leases are recovered after expiry; the old owner is fenced out.
 *  - Legacy JSON task files are migrated once into SQLite in a single
 *    transaction. On any error the transaction rolls back and the JSON files
 *    stay untouched.
 *  - Only <dataRoot>/auto-suite.sqlite is opened. Recovery Engine databases
 *    are never touched.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {planNext} from '../tgg-autopilot/v1/policy.mjs';
import {openAutoDb, withTransaction, metaGet, metaSet, databaseInfo, autoDbPath} from './db.mjs';
import {resolveTaskDefinition} from './registry.mjs';

export const TASK_SCHEMA = 'tgg.auto.task.v1';
export const SCHEDULER_SCHEMA = 'tgg.auto.scheduler.v1';
export const TASK_STATES = Object.freeze(['queued', 'running', 'done', 'failed', 'blocked', 'cancelled']);
const ID_RE = /^[a-z0-9][a-z0-9._-]{1,79}$/;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(HERE, '..');
const LEGACY_FLAG = 'legacy_json_migrated';

export function resolveDataRoot(dataRoot) {
  return path.resolve(dataRoot || process.env.TGG_AUTO_DATA || path.join(os.homedir(), '.tgg', 'auto'));
}

export function pathsFor(dataRoot) {
  const root = resolveDataRoot(dataRoot);
  return {
    root,
    tasks: path.join(root, 'tasks'),
    runs: path.join(root, 'runs'),
    vault: path.join(root, 'vault'),
    receipts: path.join(root, 'vault', 'receipts'),
    scheduler: path.join(root, 'scheduler.json'),
    events: path.join(root, 'events.jsonl'),
    latestVault: path.join(root, 'vault', 'latest.json'),
    terminal: path.join(root, 'terminal-history.jsonl'),
    db: autoDbPath(root),
  };
}

async function syncDir(dir) {
  let handle;
  try {
    handle = await fs.open(dir, 'r');
    await handle.sync();
  } catch (error) {
    if (!['EINVAL', 'ENOTSUP', 'EISDIR', 'EPERM'].includes(String(error?.code || ''))) throw error;
  } finally {
    await handle?.close().catch(() => {});
  }
}

const TRANSIENT_WINDOWS_LOCK = new Set(['EPERM', 'EBUSY', 'EACCES', 'EEXIST']);

/**
 * Rename tmp -> file with bounded retries. Windows can hold a transient lock
 * on the destination (indexer, antivirus, another reader) and return EPERM or
 * EBUSY. We retry with a short backoff and never delete the destination file.
 */
export async function renameWithRetry(tmp, file, {attempts = 12, baseDelayMs = 15, renameImpl = fs.rename, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))} = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await renameImpl(tmp, file);
      return {ok: true, attempts: attempt + 1};
    } catch (error) {
      lastError = error;
      if (!TRANSIENT_WINDOWS_LOCK.has(String(error?.code || ''))) break;
      if (attempt < attempts - 1) await sleep(Math.min(baseDelayMs * (attempt + 1), 200));
    }
  }
  throw lastError;
}

export async function durableWrite(file, value, {attempts = 12, baseDelayMs = 15, renameImpl} = {}) {
  const dir = path.dirname(file);
  await fs.mkdir(dir, {recursive: true});
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex');
  const handle = await fs.open(tmp, 'w', 0o600);
  try {
    await handle.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await renameWithRetry(tmp, file, {attempts, baseDelayMs, renameImpl});
  } catch (error) {
    await fs.rm(tmp, {force: true}).catch(() => {});
    throw error;
  }
  await syncDir(dir);
}

async function ensureRoots(dataRoot) {
  const p = pathsFor(dataRoot);
  for (const dir of [p.root, p.runs, p.vault, p.receipts]) await fs.mkdir(dir, {recursive: true});
  return p;
}

async function readLegacyTasks(dataRoot) {
  const p = pathsFor(dataRoot);
  let names = [];
  try {
    names = (await fs.readdir(p.tasks)).filter((name) => name.endsWith('.json')).sort();
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return {tasks: [], scheduler: null};
  }
  const tasks = [];
  for (const name of names) {
    const raw = await fs.readFile(path.join(p.tasks, name), 'utf8');
    let task;
    try {
      task = JSON.parse(raw);
    } catch {
      throw new Error('legacy_migration_failed:' + name);
    }
    if (!task || !ID_RE.test(String(task.id || ''))) throw new Error('legacy_migration_failed:' + name);
    tasks.push(task);
  }
  let scheduler = null;
  try {
    scheduler = JSON.parse(await fs.readFile(p.scheduler, 'utf8'));
  } catch {}
  return {tasks, scheduler};
}

function insertTaskRow(db, task, {ignoreExisting = false} = {}) {
  const lease = task.lease || null;
  const stmt = db.prepare(`INSERT ${ignoreExisting ? 'OR IGNORE ' : ''}INTO tasks
    (id, state, priority, attempts, fence, lease_worker, lease_id, lease_expires_at, updated_at, data)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  return stmt.run(
    String(task.id),
    String(task.state || 'queued'),
    Number(task.priority || 0),
    Number(task.attempts || 0),
    Number(task.fence || 0),
    lease?.worker || null,
    lease?.leaseId || null,
    Number.isFinite(Date.parse(lease?.expiresAt || '')) ? Date.parse(lease.expiresAt) : null,
    String(task.updatedAt || new Date().toISOString()),
    JSON.stringify(task),
  );
}

function updateTaskRow(db, task) {
  const lease = task.lease || null;
  db.prepare(`UPDATE tasks SET
    state = ?, priority = ?, attempts = ?, fence = ?, lease_worker = ?, lease_id = ?, lease_expires_at = ?, updated_at = ?, data = ?
    WHERE id = ?`).run(
    String(task.state || 'queued'),
    Number(task.priority || 0),
    Number(task.attempts || 0),
    Number(task.fence || 0),
    lease?.worker || null,
    lease?.leaseId || null,
    Number.isFinite(Date.parse(lease?.expiresAt || '')) ? Date.parse(lease.expiresAt) : null,
    String(task.updatedAt || new Date().toISOString()),
    JSON.stringify(task),
    String(task.id),
  );
}

function readTaskRow(db, id) {
  const row = db.prepare('SELECT data FROM tasks WHERE id = ?').get(String(id));
  if (!row) return null;
  return JSON.parse(row.data);
}

function listTaskRows(db, {state = null, limit = 200} = {}) {
  const max = Math.max(1, Math.min(1000, Number(limit) || 200));
  const rows = state
    ? db.prepare('SELECT data FROM tasks WHERE state = ? ORDER BY priority DESC, id ASC LIMIT ?').all(String(state), max)
    : db.prepare('SELECT data FROM tasks ORDER BY priority DESC, id ASC LIMIT ?').all(max);
  return rows.map((row) => JSON.parse(row.data));
}

function recordEvent(db, {type, taskId = null, detail = null, at = new Date().toISOString()}) {
  db.prepare('INSERT INTO events (at, type, task_id, detail) VALUES (?, ?, ?, ?)').run(String(at), String(type || 'event'), taskId, detail === null ? null : JSON.stringify(detail));
  return {at, type: String(type || 'event'), taskId, detail};
}

/**
 * Import legacy JSON files into SQLite. Called automatically on first open of
 * a data root and available directly for migration tests. The JSON files are
 * read only and never deleted or modified. Any failure rolls back completely.
 */
export async function migrateFromJson({dataRoot} = {}) {
  await ensureRoots(dataRoot);
  const db = openAutoDb(dataRoot);
  if (metaGet(db, LEGACY_FLAG) === '1') {
    return {ok: true, alreadyMigrated: true, imported: 0, tasks: databaseInfo(db).tasks};
  }
  const legacy = await readLegacyTasks(dataRoot);
  const imported = withTransaction(db, () => {
    let count = 0;
    for (const task of legacy.tasks) {
      const result = insertTaskRow(db, task, {ignoreExisting: true});
      if (result.changes > 0) count += 1;
    }
    if (legacy.scheduler && typeof legacy.scheduler === 'object') {
      db.prepare('INSERT INTO scheduler_state (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(JSON.stringify(legacy.scheduler));
    }
    metaSet(db, LEGACY_FLAG, '1');
    return count;
  });
  if (imported > 0) recordEvent(db, {type: 'legacy_json_migrated', detail: {imported}});
  return {ok: true, alreadyMigrated: false, imported, tasks: databaseInfo(db).tasks};
}

async function readyDb(dataRoot) {
  await ensureRoots(dataRoot);
  const db = openAutoDb(dataRoot);
  if (metaGet(db, LEGACY_FLAG) !== '1') await migrateFromJson({dataRoot});
  return db;
}

export function databaseStatus({dataRoot} = {}) {
  const db = openAutoDb(dataRoot);
  return {path: pathsFor(dataRoot).db, ...databaseInfo(db), legacyImported: metaGet(db, LEGACY_FLAG) === '1'};
}

export function cleanTaskId(value) {
  const id = String(value || '').trim();
  if (!ID_RE.test(id)) throw new Error('invalid_task_id');
  return id;
}

export function normalizeTaskInput(input = {}, {repoRoot, registryPath} = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('invalid_task_input');
  if (input.command !== undefined) throw new Error('arbitrary_command_forbidden');
  const id = cleanTaskId(input.id);
  const title = String(input.title || '').trim();
  if (!title || title.length > 200) throw new Error('invalid_task_title');
  if (!input.definitionId || typeof input.definitionId !== 'string') throw new Error('task_definition_required');
  const root = repoRoot ? path.resolve(repoRoot) : (process.env.TGG_AUTO_REPO_ROOT ? path.resolve(process.env.TGG_AUTO_REPO_ROOT) : DEFAULT_REPO_ROOT);
  const resolved = resolveTaskDefinition(input.definitionId, input.params || {}, {repoRoot: root, registryPath});
  const dependsOn = Array.isArray(input.dependsOn) ? [...new Set(input.dependsOn.map((x) => cleanTaskId(x)))] : [];
  if (dependsOn.includes(id)) throw new Error('task_depends_on_itself');
  const priority = input.priority === undefined ? 50 : Number(input.priority);
  if (!Number.isInteger(priority) || priority < 0 || priority > 100) throw new Error('invalid_task_priority');
  const maxAttempts = input.maxAttempts === undefined ? 2 : Number(input.maxAttempts);
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) throw new Error('invalid_max_attempts');
  const timeoutMs = input.timeoutMs === undefined ? resolved.timeoutMs : Number(input.timeoutMs);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 600000) throw new Error('invalid_timeout_ms');
  const description = String(input.description || '').slice(0, 2000);
  const source = String(input.source || 'api').slice(0, 40);
  return {
    id,
    title,
    description,
    definitionId: resolved.definitionId,
    params: resolved.params,
    command: {program: resolved.command.program, args: resolved.command.args, cwd: '.'},
    dependsOn,
    priority,
    maxAttempts,
    timeoutMs,
    source,
  };
}

export async function createTask(input = {}, {dataRoot, repoRoot, registryPath} = {}) {
  const db = await readyDb(dataRoot);
  const normalized = normalizeTaskInput(input, {repoRoot, registryPath});
  return withTransaction(db, () => {
    if (readTaskRow(db, normalized.id)) throw new Error('task_exists');
    for (const dep of normalized.dependsOn) {
      if (!readTaskRow(db, dep)) throw new Error('dependency_not_found:' + dep);
    }
    const now = new Date().toISOString();
    const task = {
      schema: TASK_SCHEMA,
      owner: 'TGG',
      service: 'tgg-auto',
      ...normalized,
      state: 'queued',
      attempts: 0,
      fence: 0,
      lease: null,
      result: null,
      blockedReason: null,
      createdBy: String(input.createdBy || 'tgg-auto').slice(0, 80),
      createdAt: now,
      updatedAt: now,
    };
    insertTaskRow(db, task);
    recordEvent(db, {type: 'task_created', taskId: task.id, detail: {priority: task.priority, dependsOn: task.dependsOn, definitionId: task.definitionId}});
    return task;
  });
}

export async function getTask(id, {dataRoot} = {}) {
  const db = await readyDb(dataRoot);
  const taskId = cleanTaskId(id);
  const task = readTaskRow(db, taskId);
  if (!task) throw new Error('task_not_found');
  return task;
}

export async function saveTask(task, {dataRoot} = {}) {
  if (!task || !ID_RE.test(String(task.id || ''))) throw new Error('invalid_task_id');
  const db = await readyDb(dataRoot);
  task.updatedAt = new Date().toISOString();
  return withTransaction(db, () => {
    const existing = readTaskRow(db, task.id);
    if (existing) updateTaskRow(db, task);
    else insertTaskRow(db, task);
    return task;
  });
}

export async function listTasks({dataRoot, state = null, limit = 200} = {}) {
  const db = await readyDb(dataRoot);
  return listTaskRows(db, {state, limit});
}

export async function appendEvent({dataRoot, type, taskId = null, detail = null}) {
  const db = await readyDb(dataRoot);
  const p = pathsFor(dataRoot);
  const row = recordEvent(db, {type, taskId, detail});
  await fs.appendFile(p.events, JSON.stringify(row) + '\n', 'utf8').catch(() => {});
  return row;
}

export function countTasks(tasks) {
  const counts = {total: tasks.length, queued: 0, running: 0, done: 0, failed: 0, blocked: 0, cancelled: 0};
  for (const task of tasks) if (Object.hasOwn(counts, task.state)) counts[task.state] += 1;
  return counts;
}

export function validateGraph(tasks) {
  const ids = new Set();
  for (const task of tasks) {
    if (!task || typeof task.id !== 'string' || !task.id) throw new Error('invalid_task_id');
    if (ids.has(task.id)) throw new Error('duplicate_task_id:' + task.id);
    ids.add(task.id);
  }
  for (const task of tasks) {
    for (const dep of task.dependsOn || []) {
      if (!ids.has(dep)) throw new Error('dependency_not_found:' + task.id + '->' + dep);
    }
  }
  const visiting = new Set();
  const visited = new Set();
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const visit = (id) => {
    if (visited.has(id)) return;
    if (visiting.has(id)) throw new Error('dependency_cycle:' + id);
    visiting.add(id);
    for (const dep of byId.get(id).dependsOn || []) visit(dep);
    visiting.delete(id);
    visited.add(id);
  };
  for (const task of tasks) visit(task.id);
  return true;
}

/**
 * Auto Next ready queue. A task is ready when it is queued and every dependency
 * is done. Ordering (priority desc, id asc) comes from TGG AUTOPILOT V1 planNext.
 */
export function readyTasks(tasks) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  let ordered;
  if (tasks.length <= 100) {
    const mapped = tasks.map((task) => ({
      id: task.id,
      state: task.state === 'done' ? 'accepted' : task.state,
      priority: task.priority || 0,
      dependsOn: task.dependsOn || [],
    }));
    ordered = planNext(mapped).map((row) => row.id);
  } else {
    const done = new Set(tasks.filter((task) => task.state === 'done').map((task) => task.id));
    ordered = tasks
      .filter((task) => task.state === 'queued' && (task.dependsOn || []).every((id) => done.has(id)))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0) || String(a.id).localeCompare(String(b.id)))
      .map((task) => task.id);
  }
  return ordered.map((id) => byId.get(id)).filter(Boolean);
}

export async function getSchedulerState({dataRoot} = {}) {
  const db = await readyDb(dataRoot);
  const row = db.prepare('SELECT data FROM scheduler_state WHERE id = 1').get();
  if (row) return JSON.parse(row.data);
  return {schema: SCHEDULER_SCHEMA, owner: 'TGG', paused: false, maxTasksPerCycle: 5, updatedAt: null};
}

export async function setSchedulerState(patch = {}, {dataRoot} = {}) {
  const db = await readyDb(dataRoot);
  const current = await getSchedulerState({dataRoot});
  const next = {...current};
  if (patch.paused !== undefined) next.paused = Boolean(patch.paused);
  if (patch.emergencyStopAt !== undefined) next.emergencyStopAt = patch.emergencyStopAt;
  if (patch.maxTasksPerCycle !== undefined) {
    const n = Number(patch.maxTasksPerCycle);
    if (!Number.isInteger(n) || n < 1 || n > 25) throw new Error('invalid_max_tasks_per_cycle');
    next.maxTasksPerCycle = n;
  }
  next.updatedAt = new Date().toISOString();
  db.prepare('INSERT INTO scheduler_state (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(JSON.stringify(next));
  return next;
}

function recoverStaleSync(db, dataRoot, now) {
  const tasks = listTaskRows(db, {limit: 1000});
  const recovered = [];
  for (const task of tasks) {
    if (task.state !== 'running') continue;
    const expires = Date.parse(task.lease?.expiresAt || '');
    if (Number.isFinite(expires) && expires > now) continue;
    const attempts = Number(task.attempts || 0);
    task.fence = Number(task.fence || 0) + 1;
    if (attempts >= Number(task.maxAttempts || 2)) {
      task.state = 'failed';
      task.lease = null;
      task.result = {ok: false, exitCode: null, reason: 'lease_expired_attempt_limit', recoveredAt: new Date(now).toISOString()};
      recordEvent(db, {type: 'lease_expired_blocked', taskId: task.id, detail: {attempts, fence: task.fence}});
    } else {
      task.state = 'queued';
      task.lease = null;
      recordEvent(db, {type: 'lease_recovered', taskId: task.id, detail: {attempts, fence: task.fence}});
    }
    task.updatedAt = new Date(now).toISOString();
    updateTaskRow(db, task);
    recovered.push(task);
  }
  return recovered;
}

export async function recoverStaleLeases({dataRoot, now = Date.now()} = {}) {
  const db = await readyDb(dataRoot);
  return withTransaction(db, () => recoverStaleSync(db, dataRoot, now));
}

function refreshDerivedSync(db) {
  const tasks = listTaskRows(db, {limit: 1000});
  const byId = new Map(tasks.map((task) => [task.id, task]));
  let changed = false;
  for (const task of tasks) {
    if (task.state !== 'queued') continue;
    const failedDep = (task.dependsOn || []).find((dep) => {
      const state = byId.get(dep)?.state;
      return state === 'failed' || state === 'blocked' || state === 'cancelled';
    });
    if (failedDep) {
      task.state = 'blocked';
      task.blockedReason = 'dependency_' + byId.get(failedDep).state + ':' + failedDep;
      task.updatedAt = new Date().toISOString();
      updateTaskRow(db, task);
      recordEvent(db, {type: 'task_blocked', taskId: task.id, detail: {dependency: failedDep}});
      changed = true;
    }
  }
  return changed;
}

export async function refreshDerivedStates({dataRoot} = {}) {
  const db = await readyDb(dataRoot);
  return withTransaction(db, () => refreshDerivedSync(db));
}

export async function nextReadyTasks({dataRoot, now = Date.now(), limit = 10} = {}) {
  const db = await readyDb(dataRoot);
  const ready = withTransaction(db, () => {
    recoverStaleSync(db, dataRoot, now);
    refreshDerivedSync(db);
    return readyTasks(listTaskRows(db, {limit: 1000}));
  });
  return ready.slice(0, Math.max(1, Math.min(100, Number(limit) || 10)));
}

/**
 * Atomic claim. BEGIN IMMEDIATE plus the SQLite write lock makes the
 * read-select-update sequence one transaction, so two workers racing for the
 * same task can never both win. The winner receives a lease and a new fencing
 * token; every claim and every recovery increments the token.
 */
export async function claimNext({dataRoot, worker = 'tgg-auto-worker', now = Date.now(), leaseMs = 10 * 60 * 1000} = {}) {
  const db = await readyDb(dataRoot);
  return withTransaction(db, () => {
    recoverStaleSync(db, dataRoot, now);
    refreshDerivedSync(db);
    const ready = readyTasks(listTaskRows(db, {limit: 1000}));
    if (!ready.length) return null;
    const task = ready[0];
    task.state = 'running';
    task.attempts = Number(task.attempts || 0) + 1;
    task.fence = Number(task.fence || 0) + 1;
    task.lease = {
      worker,
      leaseId: 'lease-' + crypto.randomBytes(8).toString('hex'),
      fence: task.fence,
      claimedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + Math.max(1000, Number(leaseMs) || 600000)).toISOString(),
      renewedAt: new Date(now).toISOString(),
    };
    task.blockedReason = null;
    task.updatedAt = new Date(now).toISOString();
    updateTaskRow(db, task);
    recordEvent(db, {type: 'task_claimed', taskId: task.id, detail: {worker, attempt: task.attempts, fence: task.fence, leaseId: task.lease.leaseId}});
    return task;
  });
}

function verifyLease(task, {worker, leaseId, fence}) {
  if (task.state !== 'running' || !task.lease) throw new Error('task_not_running');
  const fenceOk = fence !== undefined && fence !== null && Number(fence) === Number(task.fence);
  const leaseOk = Boolean(leaseId) && task.lease.leaseId === leaseId && task.lease.worker === worker;
  if (!fenceOk || !leaseOk) throw new Error('fencing_token_mismatch');
}

/**
 * Renewable lease. Only the current owner (worker + lease id + fencing token)
 * can extend a live lease. A fenced or recovered owner is rejected.
 */
export async function renewLease(id, {dataRoot, worker, leaseId, fence, leaseMs = 10 * 60 * 1000, now = Date.now()} = {}) {
  const db = await readyDb(dataRoot);
  const taskId = cleanTaskId(id);
  return withTransaction(db, () => {
    const task = readTaskRow(db, taskId);
    if (!task) throw new Error('task_not_found');
    verifyLease(task, {worker, leaseId, fence});
    const expires = Date.parse(task.lease.expiresAt || '');
    if (Number.isFinite(expires) && expires <= now) throw new Error('lease_expired');
    task.lease.expiresAt = new Date(now + Math.max(1000, Number(leaseMs) || 600000)).toISOString();
    task.lease.renewedAt = new Date(now).toISOString();
    task.updatedAt = new Date(now).toISOString();
    updateTaskRow(db, task);
    recordEvent(db, {type: 'lease_renewed', taskId, detail: {worker, fence: task.fence, expiresAt: task.lease.expiresAt}});
    return task;
  });
}

export async function retryTask(id, {dataRoot} = {}) {
  const db = await readyDb(dataRoot);
  const taskId = cleanTaskId(id);
  return withTransaction(db, () => {
    const task = readTaskRow(db, taskId);
    if (!task) throw new Error('task_not_found');
    if (!['failed', 'blocked', 'cancelled'].includes(task.state)) throw new Error('task_not_retryable');
    if (Number(task.attempts || 0) >= Number(task.maxAttempts || 2)) task.attempts = Math.max(0, Number(task.maxAttempts || 2) - 1);
    task.state = 'queued';
    task.lease = null;
    task.fence = Number(task.fence || 0) + 1;
    task.blockedReason = null;
    task.result = null;
    task.updatedAt = new Date().toISOString();
    updateTaskRow(db, task);
    recordEvent(db, {type: 'task_retried', taskId: task.id, detail: {fence: task.fence}});
    refreshDerivedSync(db);
    return task;
  });
}

export async function cancelTask(id, {dataRoot} = {}) {
  const db = await readyDb(dataRoot);
  const taskId = cleanTaskId(id);
  return withTransaction(db, () => {
    const task = readTaskRow(db, taskId);
    if (!task) throw new Error('task_not_found');
    if (task.state === 'done') throw new Error('task_already_done');
    task.state = 'cancelled';
    task.lease = null;
    task.fence = Number(task.fence || 0) + 1;
    task.updatedAt = new Date().toISOString();
    updateTaskRow(db, task);
    recordEvent(db, {type: 'task_cancelled', taskId: task.id, detail: {fence: task.fence}});
    refreshDerivedSync(db);
    return task;
  });
}

/**
 * Finish a running task. The caller must present the ownership triple from its
 * claim (worker, leaseId, fencing token). A stale owner is rejected and cannot
 * overwrite the result of the current owner.
 */
export async function finishTask(id, {state, result}, {dataRoot, worker, leaseId, fence} = {}) {
  if (!['done', 'failed'].includes(state)) throw new Error('invalid_task_finish_state');
  const db = await readyDb(dataRoot);
  const taskId = cleanTaskId(id);
  return withTransaction(db, () => {
    const task = readTaskRow(db, taskId);
    if (!task) throw new Error('task_not_found');
    verifyLease(task, {worker, leaseId, fence});
    task.state = state;
    task.lease = null;
    task.result = result ?? null;
    task.updatedAt = new Date().toISOString();
    updateTaskRow(db, task);
    recordEvent(db, {type: state === 'done' ? 'task_done' : 'task_failed', taskId: task.id, detail: result ?? null});
    refreshDerivedSync(db);
    return task;
  });
}

/**
 * Emergency stop: pause the scheduler and cancel every queued or running task
 * in one transaction. Each cancelled running task gets a new fencing token so
 * its worker cannot write a result. Callers also terminate owned process trees.
 */
export async function emergencyStop({dataRoot, actor = 'operator', reason = 'emergency_stop', now = Date.now()} = {}) {
  const db = await readyDb(dataRoot);
  const at = new Date(now).toISOString();
  return withTransaction(db, () => {
    const current = db.prepare('SELECT data FROM scheduler_state WHERE id = 1').get();
    const scheduler = current ? JSON.parse(current.data) : {schema: SCHEDULER_SCHEMA, owner: 'TGG', paused: false, maxTasksPerCycle: 5};
    scheduler.paused = true;
    scheduler.emergencyStopAt = at;
    scheduler.emergencyStopBy = String(actor).slice(0, 80);
    scheduler.updatedAt = at;
    db.prepare('INSERT INTO scheduler_state (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data').run(JSON.stringify(scheduler));
    const tasks = listTaskRows(db, {limit: 1000});
    const cancelled = [];
    for (const task of tasks) {
      if (!['queued', 'running'].includes(task.state)) continue;
      task.prevState = task.state;
      task.state = 'cancelled';
      task.lease = null;
      task.fence = Number(task.fence || 0) + 1;
      task.result = {ok: false, exitCode: null, reason, stoppedAt: at, stoppedBy: String(actor).slice(0, 80)};
      task.updatedAt = at;
      updateTaskRow(db, task);
      recordEvent(db, {type: 'task_emergency_stopped', taskId: task.id, detail: {reason, fence: task.fence}}, at);
      cancelled.push(task.id);
    }
    recordEvent(db, {type: 'emergency_stop', detail: {actor: String(actor).slice(0, 80), reason, cancelled: cancelled.length}}, at);
    return {ok: true, at, scheduler, cancelled};
  });
}
