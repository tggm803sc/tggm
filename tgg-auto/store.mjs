/**
 * TGG Auto Suite 2027 - durable task store and Auto Next dependency queue.
 * Uses the TGG durable JSON write pattern (temp file -> fsync -> rename).
 * Dependency selection reuses planNext from TGG AUTOPILOT V1 policy.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {planNext} from '../tgg-autopilot/v1/policy.mjs';

export const TASK_SCHEMA = 'tgg.auto.task.v1';
export const SCHEDULER_SCHEMA = 'tgg.auto.scheduler.v1';
export const TASK_STATES = Object.freeze(['queued', 'running', 'done', 'failed', 'blocked', 'cancelled']);
const ID_RE = /^[a-z0-9][a-z0-9._-]{1,79}$/;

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

export async function durableWrite(file, value) {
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
  await fs.rename(tmp, file);
  await syncDir(dir);
}

async function init(dataRoot) {
  const p = pathsFor(dataRoot);
  for (const dir of [p.root, p.tasks, p.runs, p.vault, p.receipts]) await fs.mkdir(dir, {recursive: true});
  return p;
}

export function cleanTaskId(value) {
  const id = String(value || '').trim();
  if (!ID_RE.test(id)) throw new Error('invalid_task_id');
  return id;
}

export function normalizeTaskInput(input = {}) {
  const id = cleanTaskId(input.id);
  const title = String(input.title || '').trim();
  if (!title || title.length > 200) throw new Error('invalid_task_title');
  const command = input.command && typeof input.command === 'object' ? input.command : null;
  if (!command || typeof command.program !== 'string' || !command.program.trim() || command.program.length > 120) {
    throw new Error('invalid_task_command');
  }
  const args = Array.isArray(command.args) ? command.args.map((x) => String(x)) : [];
  if (args.length > 40 || args.some((x) => x.length > 600)) throw new Error('invalid_task_args');
  const cwd = typeof command.cwd === 'string' && command.cwd.trim() ? command.cwd.trim() : '.';
  const dependsOn = Array.isArray(input.dependsOn) ? [...new Set(input.dependsOn.map((x) => cleanTaskId(x)))] : [];
  if (dependsOn.includes(id)) throw new Error('task_depends_on_itself');
  const priority = input.priority === undefined ? 50 : Number(input.priority);
  if (!Number.isInteger(priority) || priority < 0 || priority > 100) throw new Error('invalid_task_priority');
  const maxAttempts = input.maxAttempts === undefined ? 2 : Number(input.maxAttempts);
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5) throw new Error('invalid_max_attempts');
  const timeoutMs = input.timeoutMs === undefined ? 120000 : Number(input.timeoutMs);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 600000) throw new Error('invalid_timeout_ms');
  const description = String(input.description || '').slice(0, 2000);
  const source = String(input.source || 'api').slice(0, 40);
  return {id, title, description, command: {program: command.program.trim(), args, cwd}, dependsOn, priority, maxAttempts, timeoutMs, source};
}

export async function createTask(input = {}, {dataRoot} = {}) {
  await init(dataRoot);
  const normalized = normalizeTaskInput(input);
  const existing = await getTask(normalized.id, {dataRoot}).catch(() => null);
  if (existing) throw new Error('task_exists');
  for (const dep of normalized.dependsOn) {
    const found = await getTask(dep, {dataRoot}).catch(() => null);
    if (!found) throw new Error('dependency_not_found:' + dep);
  }
  const now = new Date().toISOString();
  const task = {
    schema: TASK_SCHEMA,
    owner: 'TGG',
    service: 'tgg-auto',
    ...normalized,
    state: 'queued',
    attempts: 0,
    lease: null,
    result: null,
    blockedReason: null,
    createdBy: String(input.createdBy || 'tgg-auto').slice(0, 80),
    createdAt: now,
    updatedAt: now,
  };
  await durableWrite(path.join(pathsFor(dataRoot).tasks, task.id + '.json'), task);
  await appendEvent({dataRoot, type: 'task_created', taskId: task.id, detail: {priority: task.priority, dependsOn: task.dependsOn}});
  return task;
}

export async function getTask(id, {dataRoot} = {}) {
  const taskId = cleanTaskId(id);
  try {
    return JSON.parse(await fs.readFile(path.join(pathsFor(dataRoot).tasks, taskId + '.json'), 'utf8'));
  } catch {
    throw new Error('task_not_found');
  }
}

export async function saveTask(task, {dataRoot} = {}) {
  if (!task || !ID_RE.test(String(task.id || ''))) throw new Error('invalid_task_id');
  task.updatedAt = new Date().toISOString();
  await durableWrite(path.join(pathsFor(dataRoot).tasks, task.id + '.json'), task);
  return task;
}

export async function listTasks({dataRoot, state = null, limit = 200} = {}) {
  const p = await init(dataRoot);
  const max = Math.max(1, Math.min(1000, Number(limit) || 200));
  const names = (await fs.readdir(p.tasks)).filter((name) => name.endsWith('.json')).sort();
  const out = [];
  for (const name of names) {
    try {
      const task = JSON.parse(await fs.readFile(path.join(p.tasks, name), 'utf8'));
      if (state && task.state !== state) continue;
      out.push(task);
    } catch {}
  }
  out.sort((a, b) => (b.priority || 0) - (a.priority || 0) || String(a.id).localeCompare(String(b.id)));
  return out.slice(0, max);
}

export async function appendEvent({dataRoot, type, taskId = null, detail = null}) {
  const p = pathsFor(dataRoot);
  await fs.mkdir(p.root, {recursive: true});
  const row = {at: new Date().toISOString(), type: String(type || 'event'), taskId, detail};
  await fs.appendFile(p.events, JSON.stringify(row) + '\n', 'utf8');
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
  try {
    return JSON.parse(await fs.readFile(pathsFor(dataRoot).scheduler, 'utf8'));
  } catch {
    return {schema: SCHEDULER_SCHEMA, owner: 'TGG', paused: false, maxTasksPerCycle: 5, updatedAt: null};
  }
}

export async function setSchedulerState(patch = {}, {dataRoot} = {}) {
  const current = await getSchedulerState({dataRoot});
  const next = {...current};
  if (patch.paused !== undefined) next.paused = Boolean(patch.paused);
  if (patch.maxTasksPerCycle !== undefined) {
    const n = Number(patch.maxTasksPerCycle);
    if (!Number.isInteger(n) || n < 1 || n > 25) throw new Error('invalid_max_tasks_per_cycle');
    next.maxTasksPerCycle = n;
  }
  next.updatedAt = new Date().toISOString();
  await init(dataRoot);
  await durableWrite(pathsFor(dataRoot).scheduler, next);
  return next;
}

export async function recoverStaleLeases({dataRoot, now = Date.now()} = {}) {
  const tasks = await listTasks({dataRoot});
  const recovered = [];
  for (const task of tasks) {
    if (task.state !== 'running') continue;
    const expires = Date.parse(task.lease?.expiresAt || '');
    if (Number.isFinite(expires) && expires > now) continue;
    const attempts = Number(task.attempts || 0);
    if (attempts >= Number(task.maxAttempts || 2)) {
      task.state = 'failed';
      task.lease = null;
      task.result = {ok: false, exitCode: null, reason: 'lease_expired_attempt_limit', recoveredAt: new Date(now).toISOString()};
      await appendEvent({dataRoot, type: 'lease_expired_blocked', taskId: task.id, detail: {attempts}});
    } else {
      task.state = 'queued';
      task.lease = null;
      await appendEvent({dataRoot, type: 'lease_recovered', taskId: task.id, detail: {attempts}});
    }
    await saveTask(task, {dataRoot});
    recovered.push(task);
  }
  return recovered;
}

export async function refreshDerivedStates({dataRoot} = {}) {
  const tasks = await listTasks({dataRoot});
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
      await saveTask(task, {dataRoot});
      await appendEvent({dataRoot, type: 'task_blocked', taskId: task.id, detail: {dependency: failedDep}});
      changed = true;
    }
  }
  return changed;
}

export async function nextReadyTasks({dataRoot, now = Date.now(), limit = 10} = {}) {
  await recoverStaleLeases({dataRoot, now});
  await refreshDerivedStates({dataRoot});
  const tasks = await listTasks({dataRoot});
  const ready = readyTasks(tasks);
  return ready.slice(0, Math.max(1, Math.min(100, Number(limit) || 10)));
}

export async function claimNext({dataRoot, worker = 'tgg-auto-worker', now = Date.now(), leaseMs = 10 * 60 * 1000} = {}) {
  const ready = await nextReadyTasks({dataRoot, now, limit: 1});
  if (!ready.length) return null;
  const task = ready[0];
  task.state = 'running';
  task.attempts = Number(task.attempts || 0) + 1;
  task.lease = {worker, claimedAt: new Date(now).toISOString(), expiresAt: new Date(now + leaseMs).toISOString()};
  task.blockedReason = null;
  await saveTask(task, {dataRoot});
  await appendEvent({dataRoot, type: 'task_claimed', taskId: task.id, detail: {worker, attempt: task.attempts}});
  return task;
}

export async function retryTask(id, {dataRoot} = {}) {
  const task = await getTask(id, {dataRoot});
  if (!['failed', 'blocked', 'cancelled'].includes(task.state)) throw new Error('task_not_retryable');
  if (Number(task.attempts || 0) >= Number(task.maxAttempts || 2)) task.attempts = Math.max(0, Number(task.maxAttempts || 2) - 1);
  task.state = 'queued';
  task.lease = null;
  task.blockedReason = null;
  task.result = null;
  await saveTask(task, {dataRoot});
  await appendEvent({dataRoot, type: 'task_retried', taskId: task.id});
  await refreshDerivedStates({dataRoot});
  return task;
}

export async function cancelTask(id, {dataRoot} = {}) {
  const task = await getTask(id, {dataRoot});
  if (task.state === 'done') throw new Error('task_already_done');
  task.state = 'cancelled';
  task.lease = null;
  await saveTask(task, {dataRoot});
  await appendEvent({dataRoot, type: 'task_cancelled', taskId: task.id});
  await refreshDerivedStates({dataRoot});
  return task;
}

export async function finishTask(id, {state, result}, {dataRoot} = {}) {
  if (!['done', 'failed'].includes(state)) throw new Error('invalid_task_finish_state');
  const task = await getTask(id, {dataRoot});
  task.state = state;
  task.lease = null;
  task.result = result ?? null;
  await saveTask(task, {dataRoot});
  await appendEvent({dataRoot, type: state === 'done' ? 'task_done' : 'task_failed', taskId: task.id, detail: result ?? null});
  await refreshDerivedStates({dataRoot});
  return task;
}
