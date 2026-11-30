import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { TransactionJournal, readJsonFile } from './transaction-journal.mjs';

const ROOT = path.resolve(process.env.TGG_FLOW_ROOT || '/data/tgg-flow');
const WORKFLOWS = path.join(ROOT, 'workflows');
const EXECUTIONS = path.join(ROOT, 'executions');
const TASKS = path.join(ROOT, 'tasks');
const AGENTS = path.join(ROOT, 'agents');
const EVENTS = path.join(ROOT, 'events');
const DEFINITIONS = path.join(ROOT, 'definitions');
const LOCKS = path.join(ROOT, 'locks');
const IDEMPOTENCY = path.join(ROOT, 'idempotency');
const DLQ = path.join(ROOT, 'dlq');
const PERMISSIONS = path.join(ROOT, 'permissions');
const LEASES = path.join(ROOT, 'leases');
const JOURNAL = path.join(ROOT, 'journal');

async function durableWrite(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  const h = await fs.open(tmp, 'w', 0o600);
  try {
    await h.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8');
    await h.sync();
  } finally {
    await h.close();
  }
  await fs.rename(tmp, file);
  let d;
  try {
    d = await fs.open(path.dirname(file), 'r');
    await d.sync();
  } catch (error) {
    if (!['EINVAL', 'ENOTSUP', 'EISDIR'].includes(String(error?.code || ''))) throw error;
  } finally {
    await d?.close().catch(() => {});
  }
}

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

function cleanId(value, label = 'id') {
  const s = String(value || '').trim();
  if (!/^[-A-Za-z0-9._:]{1,120}$/.test(s)) throw new Error('invalid_' + label);
  return s;
}

function newId(prefix) {
  return prefix + '-' + Date.now() + '-' + crypto.randomBytes(5).toString('hex');
}

/*
 * TGG FLOW Workflow Store — durable storage for workflow definitions,
 * executions, tasks, agent registry, and events.
 *
 * File-based storage in /data/tgg-flow, consistent with TGG Source,
 * TGG Projects and TGG Higgsfield storage patterns.
 */
class FlowStore {
  constructor({ root } = {}) {
    this.root = root || ROOT;
    this.journal = new TransactionJournal({ root: this.root });
  }

  async init() {
    await this.journal.init();
    await this.journal.recover();
    await fs.mkdir(WORKFLOWS, { recursive: true });
    await fs.mkdir(EXECUTIONS, { recursive: true });
    await fs.mkdir(TASKS, { recursive: true });
    await fs.mkdir(AGENTS, { recursive: true });
    await fs.mkdir(EVENTS, { recursive: true });
    await fs.mkdir(DEFINITIONS, { recursive: true });
    await fs.mkdir(LOCKS, { recursive: true });
    await fs.mkdir(IDEMPOTENCY, { recursive: true });
    await fs.mkdir(DLQ, { recursive: true });
    await fs.mkdir(PERMISSIONS, { recursive: true });
    await fs.mkdir(LEASES, { recursive: true });
    await fs.mkdir(JOURNAL, { recursive: true });
  }

  /* ---- Workflow Definitions ---- */

  async createDefinition(input) {
    await this.init();
    const id = cleanId(input.id, 'definition_id');
    const def = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      name: input.name,
      description: input.description || '',
      version: input.version || 1,
      tasks: Array.isArray(input.tasks) ? input.tasks : [],
      input_schema: input.input_schema || {},
      output_schema: input.output_schema || {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      status: input.status || 'active',
    };
    await durableWrite(path.join(DEFINITIONS, id + '.json'), def);
    return def;
  }

  async getDefinition(id) {
    id = cleanId(id, 'definition_id');
    return readJson(path.join(DEFINITIONS, id + '.json'));
  }

  async listDefinitions() {
    await this.init();
    const files = (await fs.readdir(DEFINITIONS)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      const def = await readJson(path.join(DEFINITIONS, file));
      if (def) out.push(def);
    }
    return out;
  }

  async updateDefinition(id, input) {
    await this.init();
    const def = await this.getDefinition(id);
    if (!def) throw new Error('definition_not_found');
    const next = { ...def, ...input, id, updated_at: new Date().toISOString() };
    await durableWrite(path.join(DEFINITIONS, id + '.json'), next);
    return next;
  }

  async deleteDefinition(id) {
    await this.init();
    id = cleanId(id, 'definition_id');
    const file = path.join(DEFINITIONS, id + '.json');
    try {
      await fs.rm(file);
      return { ok: true };
    } catch {
      return { ok: false, error: 'definition_not_found' };
    }
  }

  /* ---- Workflow Executions ---- */

  async createExecution(input) {
    await this.init();
    const id = cleanId(input.id || newId('tgg-flow-exec'), 'execution_id');
    const exec = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      definition_id: input.definition_id,
      definition_version: input.definition_version || 1,
      input: input.input || {},
      output: null,
      status: 'running', // running | completed | failed | cancelled | paused
      current_task: input.current_task || null,
      completed_tasks: input.completed_tasks || [],
      failed_tasks: input.failed_tasks || [],
      error: null,
      started_at: new Date().toISOString(),
      completed_at: null,
      created_by: input.created_by || null,
      project_id: input.project_id || null,
      metadata: input.metadata || {},
      checkpoint: input.checkpoint || null,
    };
    await durableWrite(path.join(EXECUTIONS, id + '.json'), exec);
    return exec;
  }

  async getExecution(id) {
    id = cleanId(id, 'execution_id');
    return readJson(path.join(EXECUTIONS, id + '.json'));
  }

  async listExecutions({ status = null, definition_id = null, project_id = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(EXECUTIONS)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const exec = await readJson(path.join(EXECUTIONS, file));
      if (!exec) continue;
      if (status && exec.status !== status) continue;
      if (definition_id && exec.definition_id !== definition_id) continue;
      if (project_id && exec.project_id !== project_id) continue;
      out.push(exec);
    }
    return out;
  }

  async updateExecution(id, input) {
    await this.init();
    const exec = await this.getExecution(id);
    if (!exec) throw new Error('execution_not_found');
    const next = { ...exec, ...input, id, updated_at: new Date().toISOString() };
    if (input.status === 'completed' || input.status === 'failed' || input.status === 'cancelled') {
      if (!exec.completed_at) next.completed_at = new Date().toISOString();
    }
    await durableWrite(path.join(EXECUTIONS, id + '.json'), next);
    return next;
  }

  async addCheckpoint(executionId, checkpoint) {
    await this.init();
    const exec = await this.getExecution(executionId);
    if (!exec) throw new Error('execution_not_found');
    const checkpoints = Array.isArray(exec.checkpoints) ? exec.checkpoints : [];
    const cp = { ...checkpoint, id: checkpoint.id || newId('tgg-flow-cp'), created_at: new Date().toISOString() };
    checkpoints.push(cp);
    return this.updateExecution(executionId, { checkpoints, checkpoint: cp });
  }

  /* ---- Tasks ---- */

  async createTask(input) {
    await this.init();
    const id = cleanId(input.id || newId('tgg-flow-task'), 'task_id');
    const task = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      execution_id: input.execution_id,
      definition_id: input.definition_id,
      task_name: input.task_name,
      task_type: input.task_type, // service | agent | human | delay | event
      task_reference: input.task_reference || null, // agent_id, service name, etc.
      input: input.input || {},
      output: null,
      status: 'pending', // pending | running | completed | failed | cancelled | skipped
      attempts: 0,
      max_attempts: input.max_attempts || 3,
      retry_policy: input.retry_policy || { initial_delay_ms: 1000, max_delay_ms: 60000, multiplier: 2 },
      next_retry_at: null,
      assigned_agent: input.assigned_agent || null,
      claimed_at: null,
      started_at: null,
      completed_at: null,
      error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      project_id: input.project_id || null,
      metadata: input.metadata || {},
    };
    await durableWrite(path.join(TASKS, id + '.json'), task);
    return task;
  }

  async getTask(id) {
    id = cleanId(id, 'task_id');
    return readJson(path.join(TASKS, id + '.json'));
  }

  async listTasks({ execution_id = null, status = null, assigned_agent = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(TASKS)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const task = await readJson(path.join(TASKS, file));
      if (!task) continue;
      if (execution_id && task.execution_id !== execution_id) continue;
      if (status && task.status !== status) continue;
      if (assigned_agent && task.assigned_agent !== assigned_agent) continue;
      out.push(task);
    }
    return out;
  }

  async updateTask(id, input) {
    await this.init();
    const task = await this.getTask(id);
    if (!task) throw new Error('task_not_found');
    const next = { ...task, ...input, id, updated_at: new Date().toISOString() };
    if (input.status === 'running' && !task.started_at) next.started_at = new Date().toISOString();
    if (input.status === 'completed' || input.status === 'failed' || input.status === 'cancelled') {
      if (!task.completed_at) next.completed_at = new Date().toISOString();
    }
    if (input.status === 'running') next.attempts = (task.attempts || 0) + 1;
    await durableWrite(path.join(TASKS, id + '.json'), next);
    return next;
  }

  async claimTask(id, agentId) {
    await this.init();
    const task = await this.getTask(id);
    if (!task) throw new Error('task_not_found');
    if (task.status !== 'pending') throw new Error('task_not_pending');
    if (task.assigned_agent && task.assigned_agent !== agentId) throw new Error('task_assigned_elsewhere');
    return this.updateTask(id, { status: 'running', assigned_agent: agentId, claimed_at: new Date().toISOString() });
  }

  /* ---- Agent Registry ---- */

  async registerAgent(input) {
    await this.init();
    const id = cleanId(input.id || newId('tgg-flow-agent'), 'agent_id');
    const agent = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      name: input.name,
      agent_type: input.agent_type, // kilo | freebuff | tgg-ai | tgg-vfx | tgg-creative | tgg-world | future-worker
      capabilities: Array.isArray(input.capabilities) ? input.capabilities : [],
      endpoint: input.endpoint || null,
      status: 'online', // online | offline | degraded | disconnected
      registered_at: new Date().toISOString(),
      last_heartbeat: new Date().toISOString(),
      current_jobs: [],
      completed_jobs: 0,
      failed_jobs: 0,
      project_id: input.project_id || null,
      metadata: input.metadata || {},
    };
    await durableWrite(path.join(AGENTS, id + '.json'), agent);
    return agent;
  }

  /* Register an agent only if one with the same name+type does not already exist.
   * Returns the existing or newly-registered agent.
   */
  async registerAgentIfMissing(input) {
    await this.init();
    const existing = await this.findAgentByNameType(input.name, input.agent_type);
    if (existing) return existing;
    return this.registerAgent(input);
  }

  async findAgentByNameType(name, agentType) {
    await this.init();
    const agents = await this.listAgents();
    for (const agent of agents) {
      if (agent.name === name && agent.agent_type === agentType) return agent;
    }
    return null;
  }

  async getAgent(id) {
    id = cleanId(id, 'agent_id');
    return readJson(path.join(AGENTS, id + '.json'));
  }

  async listAgents({ status = null, agent_type = null } = {}) {
    await this.init();
    const files = (await fs.readdir(AGENTS)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const agent = await readJson(path.join(AGENTS, file));
      if (!agent) continue;
      if (status && agent.status !== status) continue;
      if (agent_type && agent.agent_type !== agent_type) continue;
      out.push(agent);
    }
    return out;
  }

  async updateAgent(id, input) {
    await this.init();
    const agent = await this.getAgent(id);
    if (!agent) throw new Error('agent_not_found');
    const next = { ...agent, ...input, id, updated_at: new Date().toISOString() };
    await durableWrite(path.join(AGENTS, id + '.json'), next);
    return next;
  }

  async heartbeat(agentId) {
    await this.init();
    const agent = await this.getAgent(agentId);
    if (!agent) throw new Error('agent_not_found');
    return this.updateAgent(agentId, { status: 'online', last_heartbeat: new Date().toISOString() });
  }

  async markAgentDisconnected(agentId) {
    await this.init();
    const agent = await this.getAgent(agentId);
    if (!agent) return null;
    return this.updateAgent(agentId, { status: 'disconnected', last_heartbeat: new Date().toISOString() });
  }

  /* ---- Events ---- */

  async recordEvent(input) {
    await this.init();
    const id = newId('tgg-flow-event');
    const event = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      type: input.type,
      execution_id: input.execution_id || null,
      task_id: input.task_id || null,
      agent_id: input.agent_id || null,
      project_id: input.project_id || null,
      title: input.title || input.type,
      status: input.status || 'saved',
      payload: input.payload || {},
      created_at: new Date().toISOString(),
    };
    await durableWrite(path.join(EVENTS, id + '.json'), event);
    return event;
  }

  async listEvents({ execution_id = null, task_id = null, agent_id = null, type = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(EVENTS)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const event = await readJson(path.join(EVENTS, file));
      if (!event) continue;
      if (execution_id && event.execution_id !== execution_id) continue;
      if (task_id && event.task_id !== task_id) continue;
      if (agent_id && event.agent_id !== agent_id) continue;
      if (type && event.type !== type) continue;
      out.push(event);
    }
    return out;
  }

  /* ---- Project Locks (conflict prevention) ---- */

  async acquireLock(input) {
    await this.init();
    const resource = cleanId(input.resource, 'lock_resource');
    const lockId = cleanId(input.lock_id || newId('tgg-flow-lock'), 'lock_id');
    const ttlMs = Math.max(1000, Number(input.ttl_ms || 300000));
    const now = Date.now();
    const lockFile = path.join(LOCKS, resource + '.json');

    /*
     * Atomic compare-and-steal acquisition using O_CREAT | O_EXCL.
     * fs.open(path, 'wx') creates the file only if it does not already
     * exist, which is the standard cross-process mutex primitive. This
     * eliminates the TOCTOU race between read-then-write.
     */
    let lock;
    try {
      const h = await fs.open(lockFile, 'wx', 0o600);
      // We created the file atomically — we own the lock.
      lock = {
        id: lockId,
        owner: 'TGG',
        service: 'tgg-flow',
        resource,
        locked_by: input.agent_id,
        locked_at: new Date(now).toISOString(),
        expires_at: new Date(now + ttlMs).toISOString(),
        reason: input.reason || null,
        project_id: input.project_id || null,
        task_id: input.task_id || null,
        updated_at: new Date(now).toISOString(),
      };
      await h.writeFile(JSON.stringify(lock, null, 2) + '\n', 'utf8');
      await h.sync();
      await h.close();

      await this.recordEvent({
        type: 'project-lock-acquired',
        agent_id: input.agent_id,
        project_id: input.project_id || null,
        task_id: input.task_id || null,
        title: 'Project lock acquired: ' + resource,
        status: 'saved',
        payload: { resource, lock_id: lockId, expires_at: lock.expires_at, reason: lock.reason },
      });

      return { ok: true, lock, acquired: true };
    } catch (createError) {
      if (String(createError?.code) !== 'EEXIST') throw createError;

      // File exists — read the current lock holder.
      const existing = await this.getLock(resource);
      if (!existing) {
        // File existed but read failed (race with expiry cleanup); retry.
        return this.acquireLock(input);
      }

      // Same agent re-acquiring: renew TTL.
      if (existing.locked_by === input.agent_id) {
        const next = { ...existing, expires_at: new Date(now + ttlMs).toISOString(), updated_at: new Date(now).toISOString() };
        await durableWrite(lockFile, next);
        return { ok: true, lock: next, reacquired: true };
      }

      // Different agent holds the lock. Check if expired (compare-and-steal).
      if (existing.expires_at && new Date(existing.expires_at).getTime() <= now) {
        // Lock is expired — attempt compare-and-steal: remove and recreate.
        try {
          await fs.rm(lockFile);
        } catch {
          // Another process may have already removed it; retry.
          return this.acquireLock(input);
        }
        return this.acquireLock(input);
      }

      // Lock is held by a different agent and not expired.
      return { ok: false, error: 'lock_held', lock: existing };
    }
  }

  async getLock(resource) {
    await this.init();
    resource = cleanId(resource, 'lock_resource');
    const lock = await readJson(path.join(LOCKS, resource + '.json'));
    if (!lock) return null;
    const now = Date.now();
    if (lock.expires_at && new Date(lock.expires_at).getTime() <= now) {
      // Expired lock - auto-release
      try { await fs.rm(path.join(LOCKS, resource + '.json')); } catch {}
      return null;
    }
    return lock;
  }

  async releaseLock(resource, agentId) {
    await this.init();
    resource = cleanId(resource, 'lock_resource');
    const lock = await this.getLock(resource);
    if (!lock) return { ok: false, error: 'lock_not_held' };
    if (agentId && lock.locked_by !== agentId) {
      return { ok: false, error: 'lock_not_owner' };
    }
    try {
      await fs.rm(path.join(LOCKS, resource + '.json'));
    } catch {}
    await this.recordEvent({
      type: 'project-lock-released',
      agent_id: lock.locked_by,
      project_id: lock.project_id || null,
      task_id: lock.task_id || null,
      title: 'Project lock released: ' + resource,
      status: 'saved',
      payload: { resource, lock_id: lock.id },
    });
    return { ok: true };
  }

  async listLocks({ project_id = null, agent_id = null } = {}) {
    await this.init();
    const now = Date.now();
    const files = (await fs.readdir(LOCKS)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const lock = await readJson(path.join(LOCKS, file));
      if (!lock) continue;
      if (lock.expires_at && new Date(lock.expires_at).getTime() <= now) {
        try { await fs.rm(path.join(LOCKS, file)); } catch {}
        continue;
      }
      if (project_id && lock.project_id !== project_id) continue;
      if (agent_id && lock.locked_by !== agent_id) continue;
      out.push(lock);
    }
    return out;
  }

  /* ---- Task Dependencies (depends_on) ---- */

  async addTaskDependency(taskId, dependsOnTaskId) {
    await this.init();
    const task = await this.getTask(taskId);
    if (!task) throw new Error('task_not_found');
    const dep = cleanId(dependsOnTaskId, 'depends_on_task_id');
    const deps = Array.isArray(task.depends_on) ? task.depends_on : [];
    if (deps.includes(dep)) return task; // already present
    deps.push(dep);
    return this.updateTask(taskId, { depends_on: deps });
  }

  async getTaskDependencyGraph(executionId) {
    await this.init();
    const tasks = await this.listTasks({ execution_id: executionId, limit: 1000 });
    const byId = new Map();
    for (const t of tasks) byId.set(t.id, t);
    const graph = [];
    for (const t of tasks) {
      const deps = Array.isArray(t.depends_on) ? t.depends_on : [];
      const resolved = deps.map((d) => ({ task_id: d, status: byId.has(d) ? byId.get(d).status : 'not_found' }));
      graph.push({ task_id: t.id, task_name: t.task_name, status: t.status, depends_on: deps, resolved: resolved });
    }
    return graph;
  }

  async checkDependenciesSatisfied(task) {
    const deps = Array.isArray(task.depends_on) ? task.depends_on : [];
    if (deps.length === 0) return { satisfied: true, blocking: [] };
    const blocking = [];
    for (const depId of deps) {
      const dep = await this.getTask(depId);
      if (!dep) {
        blocking.push({ task_id: depId, reason: 'dependency_not_found' });
        continue;
      }
      if (dep.status !== 'completed') {
        blocking.push({ task_id: depId, status: dep.status, reason: 'dependency_not_complete' });
      }
    }
    return { satisfied: blocking.length === 0, blocking };
  }

  /* ---- Idempotency Keys (duplicate prevention) ---- */

  async checkIdempotencyKey(key) {
    await this.init();
    key = cleanId(key, 'idempotency_key');
    const record = await readJson(path.join(IDEMPOTENCY, key + '.json'));
    if (!record) return { seen: false };
    const ttlMs = Number(record.ttl_ms || 86400000); // default 24h
    if (new Date(record.created_at).getTime() + ttlMs <= Date.now()) {
      try { await fs.rm(path.join(IDEMPOTENCY, key + '.json')); } catch {}
      return { seen: false };
    }
    return { seen: true, record };
  }

  async recordIdempotencyKey(input) {
    await this.init();
    const key = cleanId(input.key, 'idempotency_key');
    const ttlMs = Math.max(60000, Number(input.ttl_ms || 86400000));
    const now = Date.now();
    const idemFile = path.join(IDEMPOTENCY, key + '.json');

    /*
     * Atomic idempotency key recording using O_CREAT | O_EXCL.
     * Only the first caller to create the file wins; subsequent callers
     * get the existing record (prevents duplicate execution).
     */
    const record = {
      key,
      owner: 'TGG',
      service: 'tgg-flow',
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + ttlMs).toISOString(),
      ttl_ms: ttlMs,
      execution_id: input.execution_id || null,
      task_id: input.task_id || null,
      agent_id: input.agent_id || null,
      project_id: input.project_id || null,
      result: input.result || null,
      status: input.status || 'pending',
    };

    try {
      const h = await fs.open(idemFile, 'wx', 0o600);
      await h.writeFile(JSON.stringify(record, null, 2) + '\n', 'utf8');
      await h.sync();
      await h.close();
      return { record, created: true };
    } catch (createError) {
      if (String(createError?.code) !== 'EEXIST') throw createError;
      // Key already exists — return the existing record (not created by us).
      const existing = await readJsonFile(idemFile);
      if (!existing) throw new Error('idempotency_key_read_failed');
      return { record: existing, created: false };
    }
  }

  async completeIdempotencyKey(key, result, status) {
    await this.init();
    key = cleanId(key, 'idempotency_key');
    const record = await readJson(path.join(IDEMPOTENCY, key + '.json'));
    if (!record) return null;
    const next = { ...record, result, status, updated_at: new Date().toISOString() };
    await durableWrite(path.join(IDEMPOTENCY, key + '.json'), next);
    return next;
  }

  /* ---- Agent Leases (heartbeat-based work ownership) ---- */

  async acquireLease(input) {
    await this.init();
    const agentId = cleanId(input.agent_id, 'agent_id');
    const resource = cleanId(input.resource, 'lease_resource');
    const ttlMs = Math.max(5000, Number(input.ttl_ms || 300000));
    const now = Date.now();
    const leaseFile = path.join(LEASES, resource + '.json');

    /*
     * Atomic compare-and-steal lease acquisition using O_CREAT | O_EXCL.
     * Same cross-process mutex primitive as acquireLock.
     */
    let lease;
    try {
      const h = await fs.open(leaseFile, 'wx', 0o600);
      lease = {
        id: newId('tgg-flow-lease'),
        owner: 'TGG',
        service: 'tgg-flow',
        resource,
        agent_id: agentId,
        acquired_at: new Date(now).toISOString(),
        expires_at: new Date(now + ttlMs).toISOString(),
        ttl_ms: ttlMs,
        task_id: input.task_id || null,
        project_id: input.project_id || null,
        updated_at: new Date(now).toISOString(),
      };
      await h.writeFile(JSON.stringify(lease, null, 2) + '\n', 'utf8');
      await h.sync();
      await h.close();

      await this.recordEvent({
        type: 'agent-lease-acquired',
        agent_id: agentId,
        project_id: input.project_id || null,
        task_id: input.task_id || null,
        title: 'Agent lease acquired: ' + resource,
        status: 'saved',
        payload: { resource, lease_id: lease.id, expires_at: lease.expires_at },
      });

      return { ok: true, lease, acquired: true };
    } catch (createError) {
      if (String(createError?.code) !== 'EEXIST') throw createError;

      const existing = await this.getLease(resource);
      if (!existing) {
        return this.acquireLease(input);
      }

      // Same agent renewing.
      if (existing.agent_id === agentId) {
        const next = { ...existing, expires_at: new Date(now + ttlMs).toISOString(), updated_at: new Date(now).toISOString() };
        await durableWrite(leaseFile, next);
        return { ok: true, lease: next, renewed: true };
      }

      // Different agent holds the lease. Check if expired (compare-and-steal).
      if (existing.expires_at && new Date(existing.expires_at).getTime() <= now) {
        try {
          await fs.rm(leaseFile);
        } catch {
          return this.acquireLease(input);
        }
        return this.acquireLease(input);
      }

      return { ok: false, error: 'lease_held', lease: existing };
    }
  }

  async getLease(resource) {
    await this.init();
    resource = cleanId(resource, 'lease_resource');
    const lease = await readJson(path.join(LEASES, resource + '.json'));
    if (!lease) return null;
    if (lease.expires_at && new Date(lease.expires_at).getTime() <= Date.now()) {
      try { await fs.rm(path.join(LEASES, resource + '.json')); } catch {}
      return null;
    }
    return lease;
  }

  async releaseLease(resource, agentId) {
    await this.init();
    resource = cleanId(resource, 'lease_resource');
    const lease = await this.getLease(resource);
    if (!lease) return { ok: false, error: 'lease_not_held' };
    if (agentId && lease.agent_id !== agentId) {
      return { ok: false, error: 'lease_not_owner' };
    }
    try { await fs.rm(path.join(LEASES, resource + '.json')); } catch {}
    await this.recordEvent({
      type: 'agent-lease-released',
      agent_id: lease.agent_id,
      project_id: lease.project_id || null,
      task_id: lease.task_id || null,
      title: 'Agent lease released: ' + resource,
      status: 'saved',
      payload: { resource, lease_id: lease.id },
    });
    return { ok: true };
  }

  async listExpiredLeases() {
    await this.init();
    const now = Date.now();
    const files = (await fs.readdir(LEASES)).filter((x) => x.endsWith('.json')).sort();
    const expired = [];
    for (const file of files) {
      const lease = await readJson(path.join(LEASES, file));
      if (!lease) continue;
      if (lease.expires_at && new Date(lease.expires_at).getTime() <= now) {
        expired.push(lease);
      }
    }
    return expired;
  }

  /* ---- Dead-Letter Queue (exhausted failure preservation) ---- */

  async enqueueDLQ(input) {
    await this.init();
    const id = cleanId(input.id || newId('tgg-flow-dlq'), 'dlq_id');
    const item = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      type: input.type, // task | execution | agent
      task_id: input.task_id || null,
      execution_id: input.execution_id || null,
      agent_id: input.agent_id || null,
      project_id: input.project_id || null,
      reason: input.reason || 'exhausted_retries',
      error: input.error || null,
      attempts: input.attempts || 0,
      max_attempts: input.max_attempts || 0,
      payload: input.payload || {},
      enqueued_at: new Date().toISOString(),
      status: 'queued', // queued | replayed | discarded | resolved
      resolved_at: null,
      resolution_note: null,
    };
    await durableWrite(path.join(DLQ, id + '.json'), item);

    await this.recordEvent({
      type: 'dead-letter-enqueued',
      task_id: item.task_id,
      execution_id: item.execution_id,
      agent_id: item.agent_id,
      project_id: item.project_id || null,
      title: 'Dead-letter queue entry: ' + item.type + ' (' + item.reason + ')',
      status: 'saved',
      payload: { dlq_id: id, reason: item.reason, error: item.error },
    });

    return item;
  }

  async listDLQ({ status = null, project_id = null, agent_id = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(DLQ)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const item = await readJson(path.join(DLQ, file));
      if (!item) continue;
      if (status && item.status !== status) continue;
      if (project_id && item.project_id !== project_id) continue;
      if (agent_id && item.agent_id !== agent_id) continue;
      out.push(item);
    }
    return out;
  }

  async replayDLQItem(dlqId) {
    await this.init();
    const item = await readJson(path.join(DLQ, dlqId + '.json'));
    if (!item) throw new Error('dlq_item_not_found');
    if (item.status !== 'queued') throw new Error('dlq_item_not_queued');
    const next = { ...item, status: 'replayed', replayed_at: new Date().toISOString() };
    await durableWrite(path.join(DLQ, dlqId + '.json'), next);
    await this.recordEvent({
      type: 'dead-letter-replayed',
      task_id: item.task_id,
      execution_id: item.execution_id,
      agent_id: item.agent_id,
      project_id: item.project_id || null,
      title: 'Dead-letter item replayed',
      status: 'saved',
      payload: { dlq_id: item.id, type: item.type, reason: item.reason },
    });
    return next;
  }

  async resolveDLQItem(dlqId, note) {
    await this.init();
    const item = await readJson(path.join(DLQ, dlqId + '.json'));
    if (!item) throw new Error('dlq_item_not_found');
    const next = { ...item, status: 'resolved', resolved_at: new Date().toISOString(), resolution_note: note || null };
    await durableWrite(path.join(DLQ, dlqId + '.json'), next);
    return next;
  }

  /* ---- Agent Permissions ---- */

  async grantPermission(input) {
    await this.init();
    const agentId = cleanId(input.agent_id, 'agent_id');
    const resource = cleanId(input.resource, 'permission_resource');
    const action = cleanId(input.action, 'permission_action');
    const id = cleanId(input.id || newId('tgg-flow-perm'), 'permission_id');
    const agent = await this.getAgent(agentId);
    if (!agent) throw new Error('agent_not_found');

    const perm = {
      id,
      owner: 'TGG',
      service: 'tgg-flow',
      agent_id: agentId,
      agent_type: agent.agent_type,
      resource,
      action, // read | write | execute | manage | admin
      effect: input.effect || 'allow', // allow | deny
      granted_at: new Date().toISOString(),
      expires_at: input.expires_at || null,
      project_id: input.project_id || null,
      condition: input.condition || null,
    };
    await durableWrite(path.join(PERMISSIONS, id + '.json'), perm);
    return perm;
  }

  async revokePermission(permId) {
    await this.init();
    const file = path.join(PERMISSIONS, permId + '.json');
    try {
      await fs.rm(file);
      return { ok: true };
    } catch {
      return { ok: false, error: 'permission_not_found' };
    }
  }

  async checkPermission(agentId, resource, action) {
    await this.init();
    const agent = await this.getAgent(agentId);
    if (!agent) return { allowed: false, reason: 'agent_not_found' };
    const now = new Date();
    const files = (await fs.readdir(PERMISSIONS)).filter((x) => x.endsWith('.json')).sort();
    let explicitAllow = false;
    let explicitDeny = false;
    for (const file of files) {
      const perm = await readJson(path.join(PERMISSIONS, file));
      if (!perm) continue;
      if (perm.agent_id !== agentId) continue;
      if (perm.resource !== resource) continue;
      if (perm.action !== action && perm.action !== 'admin') continue;
      if (perm.expires_at && new Date(perm.expires_at).getTime() <= now.getTime()) continue;
      if (perm.effect === 'allow') explicitAllow = true;
      if (perm.effect === 'deny') explicitDeny = true;
    }
    if (explicitDeny) return { allowed: false, reason: 'permission_denied' };
    if (explicitAllow) return { allowed: true, reason: 'permission_granted' };
    // Default: allow for registered agents on their own tasks/resources, deny admin
    if (action === 'admin') return { allowed: false, reason: 'admin_permission_required' };
    return { allowed: true, reason: 'default_allow' };
  }

  async listPermissions({ agent_id = null, resource = null } = {}) {
    await this.init();
    const files = (await fs.readdir(PERMISSIONS)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const perm = await readJson(path.join(PERMISSIONS, file));
      if (!perm) continue;
      if (agent_id && perm.agent_id !== agent_id) continue;
      if (resource && perm.resource !== resource) continue;
      out.push(perm);
    }
    return out;
  }
}

export { FlowStore, durableWrite, readJson, cleanId, newId };
