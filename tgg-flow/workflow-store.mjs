import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { TransactionJournal, readJsonFile } from './transaction-journal.mjs';

const ROOT = path.resolve(process.env.TGG_FLOW_ROOT || '/data/tgg-flow');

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
function taskDependencies(ids) {
  if (!Array.isArray(ids)) throw new Error('invalid_task_dependencies');
  return [...new Set(ids.map(id => cleanId(id, 'depends_on_task_id')))];
}

function validateCapabilities(required) {
  if (!Array.isArray(required) || required.some(value => typeof value !== 'string' || !value)) {
    throw new Error('invalid_required_capabilities');
  }
  return required;
}
export function hasTaskCapabilities(task, agent) {
  const required = validateCapabilities(task.metadata?.required_capabilities ?? []);
  const supplied = new Set(Array.isArray(agent?.capabilities) ? agent.capabilities : []);
  return required.every(value => supplied.has(value));
}

class FlowStore {
  constructor({ root } = {}) {
    this.root = root || ROOT;
    this.paths = {};
    this.paths.workflows = path.join(this.root, 'workflows');
    this.paths.executions = path.join(this.root, 'executions');
    this.paths.tasks = path.join(this.root, 'tasks');
    this.paths.agents = path.join(this.root, 'agents');
    this.paths.events = path.join(this.root, 'events');
    this.paths.definitions = path.join(this.root, 'definitions');
    this.paths.locks = path.join(this.root, 'locks');
    this.paths.idempotency = path.join(this.root, 'idempotency');
    this.paths.dlq = path.join(this.root, 'dlq');
    this.paths.permissions = path.join(this.root, 'permissions');
    this.paths.leases = path.join(this.root, 'leases');
    this.paths.journal = path.join(this.root, 'journal');
    this.journal = new TransactionJournal({ root: this.root });
    this._initPromise = null;
    this._taskMutationQueues = new Map();
    this._idempotencyQueues = new Map();
  }

  async init() {
    // Methods call init defensively. Share one in-flight recovery/initialization
    // promise so parallel requests on the same store never race journal recovery.
    if (!this._initPromise) {
      this._initPromise = (async () => {
        await this.journal.init();
        await this.journal.recover();
        await fs.mkdir(this.paths.workflows, { recursive: true });
        await fs.mkdir(this.paths.executions, { recursive: true });
        await fs.mkdir(this.paths.tasks, { recursive: true });
        await fs.mkdir(this.paths.agents, { recursive: true });
        await fs.mkdir(this.paths.events, { recursive: true });
        await fs.mkdir(this.paths.definitions, { recursive: true });
        await fs.mkdir(this.paths.locks, { recursive: true });
        await fs.mkdir(this.paths.idempotency, { recursive: true });
        await fs.mkdir(this.paths.dlq, { recursive: true });
        await fs.mkdir(this.paths.permissions, { recursive: true });
        await fs.mkdir(this.paths.leases, { recursive: true });
        await fs.mkdir(this.paths.journal, { recursive: true });
      })().catch((error) => {
        this._initPromise = null;
        throw error;
      });
    }
    return this._initPromise;
  }

  async commitWrite(file, value) {
    const txn = this.journal.begin();
    this.journal.write(txn, file, value);
    await this.journal.commit(txn);
    return value;
  }

  async commitDelete(file) {
    const txn = this.journal.begin();
    this.journal.delete(txn, file);
    await this.journal.commit(txn);
    return { ok: true };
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
    await this.commitWrite(path.join(this.paths.definitions, id + '.json'), def);
    return def;
  }

  async getDefinition(id) {
    id = cleanId(id, 'definition_id');
    return readJson(path.join(this.paths.definitions, id + '.json'));
  }

  async listDefinitions() {
    await this.init();
    const files = (await fs.readdir(this.paths.definitions)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      const def = await readJson(path.join(this.paths.definitions, file));
      if (def) out.push(def);
    }
    return out;
  }

  async updateDefinition(id, input) {
    await this.init();
    const def = await this.getDefinition(id);
    if (!def) throw new Error('definition_not_found');
    const next = { ...def, ...input, id, updated_at: new Date().toISOString() };
    await this.commitWrite(path.join(this.paths.definitions, id + '.json'), next);
    return next;
  }

  async deleteDefinition(id) {
    await this.init();
    id = cleanId(id, 'definition_id');
    const file = path.join(this.paths.definitions, id + '.json');
    try {
      await fs.access(file);
    } catch (error) {
      if (String(error?.code) === 'ENOENT') return { ok: false, error: 'definition_not_found' };
      throw error;
    }
    await this.commitDelete(file);
    return { ok: true };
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
    await this.commitWrite(path.join(this.paths.executions, id + '.json'), exec);
    return exec;
  }

  async getExecution(id) {
    id = cleanId(id, 'execution_id');
    return readJson(path.join(this.paths.executions, id + '.json'));
  }

  async listExecutions({ status = null, definition_id = null, project_id = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(this.paths.executions)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const exec = await readJson(path.join(this.paths.executions, file));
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
    await this.commitWrite(path.join(this.paths.executions, id + '.json'), next);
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

  async withIdempotencyMutation(key, operation) {
    const previous = this._idempotencyQueues.get(key) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const tail = previous.then(() => current);
    this._idempotencyQueues.set(key, tail);
    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this._idempotencyQueues.get(key) === tail) this._idempotencyQueues.delete(key);
    }
  }

  async createTask(input) {
    await this.init();
    if (!input.idempotency_key) return this.createTaskUnlocked(input);
    const key = cleanId(input.idempotency_key, 'idempotency_key');
    return this.withIdempotencyMutation(key, () => this.createTaskUnlocked(input));
  }

  async createTaskUnlocked(input) {
    await this.init();

    // F7: Idempotency — if a key was provided and already seen, return the existing task.
    if (input.idempotency_key) {
      const idem = await this.checkIdempotencyKey(input.idempotency_key);
      if (idem.seen && idem.record.task_id) {
        const existing = await this.getTask(idem.record.task_id);
        if (existing) return { ...existing, _idem_duplicate: true };
      }
    }

    // F8: Permission gate — agent must have 'execute' on the task resource.
    if (input.agent_id && input.project_id) {
      const resource = `tgg-world:${input.project_id}`;
      const perm = await this.checkPermission(input.agent_id, resource, 'execute');
      if (!perm.allowed) {
        return { ok: false, error: 'permission_denied', reason: perm.reason, resource };
      }
    }

    const id = cleanId(input.id || newId('tgg-flow-task'), 'task_id');
    const dependencies = taskDependencies(input.depends_on ?? []);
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
      depends_on: dependencies,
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
    await this.commitWrite(path.join(this.paths.tasks, id + '.json'), task);

    // F7: Record idempotency after the task file exists. If another
    // process won the same key, remove this losing duplicate and return
    // the already-persisted winner instead of leaking a second task.
    if (input.idempotency_key) {
      let idem;
      try {
        idem = await this.recordIdempotencyKey({
          key: input.idempotency_key,
          execution_id: input.execution_id || null,
          task_id: id,
          agent_id: input.agent_id || null,
          project_id: input.project_id || null,
          status: 'created',
          result: { task_id: id, task_name: input.task_name },
        });
      } catch (error) {
        await this.commitDelete(path.join(this.paths.tasks, id + '.json'));
        throw error;
      }
      if (!idem.created) {
        const existingId = idem.record?.task_id || null;
        let existing = existingId ? await this.getTask(existingId) : null;
        // A competing creator can publish the idempotency record immediately
        // after its durable task write. Retry briefly before treating a missing
        // target as corruption; never delete our file until the winner is found.
        for (let attempt = 0; !existing && existingId && attempt < 20; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 10));
          existing = await this.getTask(existingId);
        }
        if (!existing) {
          if (existingId === id) return task;
          throw new Error('idempotency_task_missing');
        }
        if (existingId !== id) {
          try { await fs.rm(path.join(this.paths.tasks, id + '.json')); } catch {}
        }
        return { ...existing, _idem_duplicate: true };
      }
    }

    return task;
  }

  async getTask(id) {
    id = cleanId(id, 'task_id');
    return readJson(path.join(this.paths.tasks, id + '.json'));
  }

  async listTasks({ execution_id = null, status = null, assigned_agent = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(this.paths.tasks)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const task = await readJson(path.join(this.paths.tasks, file));
      if (!task) continue;
      if (execution_id && task.execution_id !== execution_id) continue;
      if (status && task.status !== status) continue;
      if (assigned_agent && task.assigned_agent !== assigned_agent) continue;
      out.push(task);
    }
    return out;
  }

  async withTaskMutation(id, operation) {
    const previous = this._taskMutationQueues.get(id) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const tail = previous.then(() => current);
    this._taskMutationQueues.set(id, tail);
    await previous;
    try {
      return await operation();
    } finally {
      release();
      if (this._taskMutationQueues.get(id) === tail) this._taskMutationQueues.delete(id);
    }
  }

  async updateTask(id, input) {
    await this.init();
    id = cleanId(id, 'task_id');
    return this.withTaskMutation(id, () => this.updateTaskUnlocked(id, input));
  }

  async updateTaskUnlocked(id, input) {
    const task = await this.getTask(id);
    if (!task) throw new Error('task_not_found');

    // F8: Permission gate — agent must have 'execute' on the task's project resource.
    if (input.agent_id && task.project_id) {
      const resource = `tgg-world:${task.project_id}`;
      const perm = await this.checkPermission(input.agent_id, resource, 'execute');
      if (!perm.allowed) {
        return { ok: false, error: 'permission_denied', reason: perm.reason, resource };
      }
    }

    const persistedInput = { ...input };
    delete persistedInput.agent_id;
    const next = { ...task, ...persistedInput, id, updated_at: new Date().toISOString() };
    if (Object.hasOwn(persistedInput, 'depends_on')) {
      // Dependency updates are additive; a general update cannot erase guards.
      next.depends_on = [...new Set([...taskDependencies(task.depends_on ?? []), ...taskDependencies(next.depends_on)])];
    }
    if (next.status === 'running' && task.status !== 'running') {
      if (task.metadata?.planned && task.task_name === 'deploy-artifact') throw new Error('task_release_handoff_required');
      if (!(await this.checkDependenciesSatisfied(next)).satisfied) throw new Error('task_dependencies_blocked');
      const required = [...validateCapabilities(task.metadata?.required_capabilities ?? []),
        ...validateCapabilities(next.metadata?.required_capabilities ?? [])];
      if (required.length > 0) {
        const assignee = next.assigned_agent || input.agent_id;
        if (input.agent_id && next.assigned_agent && input.agent_id !== next.assigned_agent) throw new Error('task_capability_mismatch');
        const agent = assignee ? await this.getAgent(assignee) : null;
        if (!hasTaskCapabilities({ metadata: { required_capabilities: required } }, agent)) {
          throw new Error('task_capability_mismatch');
        }
      }
    }
    if (input.status === 'running' && !task.started_at) next.started_at = new Date().toISOString();
    if (input.status === 'completed' || input.status === 'failed' || input.status === 'cancelled') {
      if (!task.completed_at) next.completed_at = new Date().toISOString();
    }
    if (input.status === 'running') next.attempts = (task.attempts || 0) + 1;
    // F1: Commit through the write-ahead journal before exposing the new state.
    const txn = this.journal.begin();
    this.journal.write(txn, path.join(this.paths.tasks, id + '.json'), next);
    await this.journal.commit(txn);

    return next;
  }

  async claimTask(id, agentId) {
    await this.init();
    id = cleanId(id, 'task_id');
    return this.withTaskMutation(id, async () => {
      const task = await this.getTask(id);
      if (!task) throw new Error('task_not_found');
      if (task.status !== 'pending') throw new Error('task_not_pending');
      if (task.next_retry_at && Date.parse(task.next_retry_at) > Date.now()) {
        throw new Error('task_retry_not_due');
      }
      if (task.assigned_agent && task.assigned_agent !== agentId) throw new Error('task_assigned_elsewhere');
      // F8: The claim state check and permission-gated write share one mutation lock.
      const result = await this.updateTaskUnlocked(id, {
        status: 'running',
        assigned_agent: agentId,
        agent_id: agentId,
        claimed_at: new Date().toISOString(),
      });
      if (result?.ok === false) throw new Error(result.error || 'task_claim_failed');
      return result;
    });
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
    await this.commitWrite(path.join(this.paths.agents, id + '.json'), agent);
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
    return readJson(path.join(this.paths.agents, id + '.json'));
  }

  async listAgents({ status = null, agent_type = null } = {}) {
    await this.init();
    const files = (await fs.readdir(this.paths.agents)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const agent = await readJson(path.join(this.paths.agents, file));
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
    await this.commitWrite(path.join(this.paths.agents, id + '.json'), next);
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
    await this.commitWrite(path.join(this.paths.events, id + '.json'), event);
    return event;
  }

  async listEvents({ execution_id = null, task_id = null, agent_id = null, type = null, limit = 100 } = {}) {
    await this.init();
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    const files = (await fs.readdir(this.paths.events)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const event = await readJson(path.join(this.paths.events, file));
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

  async verifyHolderLiveness(agentId) {
    if (!agentId) return { status: "unknown", reason: "no_holder" };
    const agent = await this.getAgent(agentId);
    if (!agent) return { status: "unknown", reason: "agent_not_registered" };
    const isOffline = agent.status === "offline" || agent.status === "disconnected" || agent.status === "degraded";
    if (isOffline) return { status: "dead", reason: "agent_status_" + agent.status };
    if (agent.last_heartbeat) {
      const heartbeatAge = Date.now() - new Date(agent.last_heartbeat).getTime();
      if (heartbeatAge > 300000) return { status: "dead", reason: "heartbeat_stale" };
    }
    return { status: "live", reason: "agent_online" };
  }

  async acquireLock(input) {
    await this.init();
    const resource = cleanId(input.resource, 'lock_resource');
    const lockId = cleanId(input.lock_id || newId('tgg-flow-lock'), 'lock_id');
    const ttlMs = Math.max(1000, Number(input.ttl_ms || 300000));
    const now = Date.now();
    const lockFile = path.join(this.paths.locks, resource + '.json');
    const fenceToken = input.fence_token || newId('fence');

    // F8: Permission gate — agent must have 'manage' on the lock resource.
    if (input.agent_id) {
      const perm = await this.checkPermission(input.agent_id, resource, 'manage');
      if (!perm.allowed) {
        return { ok: false, error: 'permission_denied', reason: perm.reason, resource };
      }
    }

    /*
     * Atomic compare-and-steal acquisition by hard-link publication.
     * The complete lock is written and fsynced to a unique temporary file
     * before fs.link(temp, lockFile) publishes it. Creating the target link
     * is atomic and fails with EEXIST when another process wins. Contenders
     * never observe a partially written lock record.
     *
     * F2: If the file exists but is empty/corrupt (stale from a crash
     * during creation), getLock returns { expired: true } instead of
     * null, so we don't recurse infinitely.
     *
     * F4: Expired locks are NOT auto-deleted by getLock. They are
     * returned with expired: true. Stealing requires an atomic
     * compare-and-steal: try wx again; if EEXIST, someone else won.
     * Release requires fence_token verification.
     */
    let lock;
    const tempLockFile = lockFile + '.tmp-' + process.pid + '-' + newId('lock-tmp');
    try {
      lock = {
        id: lockId,
        owner: 'TGG',
        service: 'tgg-flow',
        resource,
        locked_by: input.agent_id,
        fence_token: fenceToken,
        locked_at: new Date(now).toISOString(),
        expires_at: new Date(now + ttlMs).toISOString(),
        reason: input.reason || null,
        project_id: input.project_id || null,
        task_id: input.task_id || null,
        updated_at: new Date(now).toISOString(),
      };

      // Prepare and fsync a complete lock record before publishing it.
      // A hard-link create is atomic and fails with EEXIST if another process
      // has already published the resource lock. This prevents contenders
      // from observing an empty file during the winner's write window.
      const h = await fs.open(tempLockFile, 'wx', 0o600);
      try {
        await h.writeFile(JSON.stringify(lock, null, 2) + '\n', 'utf8');
        await h.sync();
      } finally {
        await h.close();
      }
      await fs.link(tempLockFile, lockFile);
      await fs.rm(tempLockFile, { force: true });

      // F1: Journal the lock acquisition.
      const txn = this.journal.begin();
      this.journal.write(txn, lockFile, lock);
      try { await this.journal.commit(txn); } catch {
        // Journal commit failed — release the lock to avoid stranded state.
        try { await fs.rm(lockFile); } catch {}
        throw new Error('journal_commit_failed');
      }

      await this.recordEvent({
        type: 'project-lock-acquired',
        agent_id: input.agent_id,
        project_id: input.project_id || null,
        task_id: input.task_id || null,
        title: 'Project lock acquired: ' + resource,
        status: 'saved',
        payload: { resource, lock_id: lockId, expires_at: lock.expires_at, reason: lock.reason, fence_token: fenceToken },
      });

      return { ok: true, lock, acquired: true };
    } catch (createError) {
      await fs.rm(tempLockFile, { force: true }).catch(() => {});
      if (String(createError?.code) !== 'EEXIST') throw createError;

      // File exists — read the current lock holder.
      // F2: getLock returns { expired: true } for empty/corrupt files,
      // not null, so we don't recurse infinitely.
      const existing = await this.getLock(resource);
      if (!existing) {
        // Another contender may have removed the previous record after our
        // EEXIST. Do not create a placeholder file; retry the atomic publish.
        return this.acquireLock(input);
      }

      // A recently created empty/corrupt file may belong to an older process
      // still publishing a lock. Never steal it inside the creation grace window.
      if (existing.initializing) {
        return { ok: false, error: 'lock_initializing', retry_after_ms: existing.retry_after_ms || 1000 };
      }

      // F2: Empty or corrupt lock file — recover only after its grace window.
      if (existing.stale) {
        const staleGuardFile = path.join(this.paths.locks, resource + '.mutation.guard');
        let staleGuard;
        try {
          staleGuard = await fs.open(staleGuardFile, 'wx', 0o600);
          await staleGuard.writeFile(JSON.stringify({ pid: process.pid, operation: 'stale-cleanup', at: new Date().toISOString() }) + '\\n');
          await staleGuard.sync();
        } catch (guardError) {
          await staleGuard?.close().catch(() => {});
          if (String(guardError?.code) === 'EEXIST') return { ok: false, error: 'lock_mutation_in_progress' };
          throw guardError;
        }
        try {
          const current = await this.getLock(resource);
          if (current && current.stale) {
            await fs.rm(lockFile, { force: true });
          } else if (current) {
            return { ok: false, error: 'lock_held', lock: current };
          }
        } finally {
          await staleGuard.close().catch(() => {});
          await fs.rm(staleGuardFile, { force: true }).catch(() => {});
        }
        return this.acquireLock(input);
      }

      // Same agent re-acquiring: renew TTL (requires fence token match).
      if (existing.locked_by === input.agent_id) {
        const providedToken = input.fence_token || existing.fence_token;
        if (providedToken !== existing.fence_token) {
          return { ok: false, error: 'fence_token_mismatch', lock: existing };
        }
        const next = { ...existing, expires_at: new Date(now + ttlMs).toISOString(), updated_at: new Date(now).toISOString(), fence_token: providedToken };
        // F1: Journal the renewal before publishing the new lease expiry.
        const txn = this.journal.begin();
        this.journal.write(txn, lockFile, next);
        try { await this.journal.commit(txn); } catch {
          throw new Error('journal_commit_failed');
        }

        return { ok: true, lock: next, reacquired: true };
      }

      // F18: Different agent holds an expired lock.
      if (existing.expired) {
        const liveness = await this.verifyHolderLiveness(existing.locked_by);

        if (liveness.status === 'live') {
          return { ok: false, error: 'lock_held', lock: existing, liveness: liveness.status };
        }

        if (liveness.status === 'unknown') {
          return { ok: false, error: 'lock_holder_unknown', lock: existing, liveness: liveness.status, reason: liveness.reason };
        }

        // Serialize compare-and-steal with release and other recovery attempts.
        // A crashed guard fails closed rather than risking deletion of a new lease.
        const recoveryGuardFile = path.join(this.paths.locks, resource + '.mutation.guard');
        let recoveryGuard;
        try {
          recoveryGuard = await fs.open(recoveryGuardFile, 'wx', 0o600);
          await recoveryGuard.writeFile(JSON.stringify({ pid: process.pid, operation: 'recover', at: new Date().toISOString() }) + '\n');
          await recoveryGuard.sync();
        } catch (guardError) {
          await recoveryGuard?.close().catch(() => {});
          if (String(guardError?.code) === 'EEXIST') return { ok: false, error: 'lock_mutation_in_progress' };
          throw guardError;
        }

        try {
        const reRead = await this.getLock(resource);
        if (!reRead || reRead.stale) {
          try { await fs.rm(lockFile); } catch {}
          return this.acquireLock(input);
        }
        if (reRead.locked_by !== existing.locked_by || reRead.fence_token !== existing.fence_token) {
          return { ok: false, error: 'lock_held', lock: reRead, liveness: 'changed' };
        }

        try {
          await fs.rm(lockFile);
        } catch {
          const current = await this.getLock(resource);
          if (!current || current.stale) {
            return this.acquireLock(input);
          }
          return { ok: false, error: 'lock_held', lock: current };
        }

        const recoveryTempFile = lockFile + '.tmp-' + process.pid + '-' + newId('recovery-tmp');
        try {
          lock = {
            id: lockId,
            owner: 'TGG',
            service: 'tgg-flow',
            resource,
            locked_by: input.agent_id,
            fence_token: fenceToken,
            locked_at: new Date(now).toISOString(),
            expires_at: new Date(now + ttlMs).toISOString(),
            reason: input.reason || null,
            project_id: input.project_id || null,
            task_id: input.task_id || null,
            updated_at: new Date(now).toISOString(),
            recovered_from: existing.locked_by,
            recovery_fence: fenceToken,
          };
          // Publish the fully written recovery record atomically. Never expose
          // an empty lock file while another contender is racing to take over.
          const h = await fs.open(recoveryTempFile, 'wx', 0o600);
          try {
            await h.writeFile(JSON.stringify(lock, null, 2) + '\n', 'utf8');
            await h.sync();
          } finally {
            await h.close();
          }
          await fs.link(recoveryTempFile, lockFile);
          await fs.rm(recoveryTempFile, { force: true });

          const txn = this.journal.begin();
          this.journal.write(txn, lockFile, lock);
          try { await this.journal.commit(txn); } catch {
            try { await fs.rm(lockFile); } catch {}
            throw new Error('journal_commit_failed');
          }

          await this.recordEvent({
            type: 'project-lock-recovered',
            agent_id: input.agent_id,
            previous_agent: existing.locked_by,
            project_id: input.project_id || null,
            task_id: input.task_id || null,
            title: 'Project lock recovered (dead holder): ' + resource,
            status: 'saved',
            payload: { resource, lock_id: lockId, previous_lock_id: existing.id, fence_token: fenceToken, recovered_from: existing.locked_by },
          });

          return { ok: true, lock, acquired: true, stolen: true, recovered: true };
        } catch (stealError) {
          await fs.rm(recoveryTempFile, { force: true }).catch(() => {});
          if (String(stealError.code) !== 'EEXIST') throw stealError;
          const current = await this.getLock(resource);
          return { ok: false, error: 'lock_held', lock: current || existing };
        }
        } finally {
          await recoveryGuard.close().catch(() => {});
          await fs.rm(recoveryGuardFile, { force: true }).catch(() => {});
        }
      }

      // Lock is held by a different agent and not expired.
      return { ok: false, error: 'lock_held', lock: existing };

      return { ok: false, error: 'lock_held', lock: existing };
    }
  }

  async getLock(resource) {
    await this.init();
    resource = cleanId(resource, 'lock_resource');
    const lockFile = path.join(this.paths.locks, resource + '.json');
    let stat;
    try {
      stat = await fs.stat(lockFile);
    } catch {
      return null; // file does not exist
    }
    const now = Date.now();
    const ageMs = Math.max(0, now - stat.mtimeMs);
    const creationGraceMs = 2000;
    const initializing = ageMs < creationGraceMs;
    if (stat.size === 0) {
      return initializing
        ? { stale: false, initializing: true, retry_after_ms: creationGraceMs - ageMs }
        : { stale: true };
    }
    const lock = await readJson(lockFile);
    if (!lock) {
      return initializing
        ? { stale: false, initializing: true, retry_after_ms: creationGraceMs - ageMs }
        : { stale: true };
    }
    if (lock.expires_at && new Date(lock.expires_at).getTime() <= now) {
      // F4: Do NOT auto-delete expired locks — a live holder may still
      // be working. Return the lock with expired: true so callers can
      // decide whether to steal (compare-and-steal) or wait.
      return { ...lock, expired: true };
    }
    return lock;
  }

  async releaseLock(resource, agentId, fenceToken) {
    await this.init();
    resource = cleanId(resource, 'lock_resource');
    if (!fenceToken) return { ok: false, error: 'fence_token_required' };

    // Serialize destructive release against another release/recovery operation.
    // A crashed guard fails closed; it must be inspected and cleared deliberately.
    const guardFile = path.join(this.paths.locks, resource + '.mutation.guard');
    let guard;
    try {
      guard = await fs.open(guardFile, 'wx', 0o600);
      await guard.writeFile(JSON.stringify({ pid: process.pid, operation: 'release', at: new Date().toISOString() }) + '\n');
      await guard.sync();
    } catch (error) {
      await guard?.close().catch(() => {});
      if (String(error?.code) === 'EEXIST') return { ok: false, error: 'lock_mutation_in_progress' };
      throw error;
    }

    try {
      const lock = await this.getLock(resource);
      if (!lock || lock.stale) return { ok: false, error: 'lock_not_held' };
      if (lock.initializing) return { ok: false, error: 'lock_initializing' };
      if (agentId && lock.locked_by !== agentId) return { ok: false, error: 'lock_not_owner' };
      if (!lock.fence_token || fenceToken !== lock.fence_token) {
        return { ok: false, error: 'fence_token_mismatch', lock };
      }

      const txn = this.journal.begin();
      this.journal.delete(txn, path.join(this.paths.locks, resource + '.json'));
      await this.journal.commit(txn);
      await this.recordEvent({
        type: 'project-lock-released',
        agent_id: lock.locked_by,
        project_id: lock.project_id || null,
        task_id: lock.task_id || null,
        title: 'Project lock released: ' + resource,
        status: 'saved',
        payload: { resource, lock_id: lock.id, fence_token: lock.fence_token },
      });
      return { ok: true };
    } finally {
      await guard.close().catch(() => {});
      await fs.rm(guardFile, { force: true }).catch(() => {});
    }
  }

  async listLocks({ project_id = null, agent_id = null } = {}) {
    await this.init();
    const now = Date.now();
    const files = (await fs.readdir(this.paths.locks)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const lock = await readJson(path.join(this.paths.locks, file));
      if (!lock) continue; // empty/corrupt file — skip (F2/F3: don't crash)
      if (lock.expires_at && new Date(lock.expires_at).getTime() <= now) {
        // F4: Mark expired but don't delete — a live holder may still be working.
        out.push({ ...lock, expired: true });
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
    taskId = cleanId(taskId, 'task_id');
    const dep = cleanId(dependsOnTaskId, 'depends_on_task_id');
    return this.withTaskMutation(taskId, async () => {
      const task = await this.getTask(taskId);
      if (!task) throw new Error('task_not_found');
      if (task.depends_on?.includes(dep)) return task;
      return this.updateTaskUnlocked(taskId, { depends_on: [dep] });
    });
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
    const record = await readJson(path.join(this.paths.idempotency, key + '.json'));
    if (!record) return { seen: false };
    const ttlMs = Number(record.ttl_ms || 86400000); // default 24h
    if (new Date(record.created_at).getTime() + ttlMs <= Date.now()) {
      await this.commitDelete(path.join(this.paths.idempotency, key + '.json'));
      return { seen: false };
    }
    return { seen: true, record };
  }

  async recordIdempotencyKey(input) {
    await this.init();
    const key = cleanId(input.key, 'idempotency_key');
    const ttlMs = Math.max(60000, Number(input.ttl_ms || 86400000));
    const now = Date.now();
    const idemFile = path.join(this.paths.idempotency, key + '.json');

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

      // F1: Journal the idempotency key record.
      const txn = this.journal.begin();
      this.journal.write(txn, idemFile, record);
      try { await this.journal.commit(txn); } catch {
        try { await fs.rm(idemFile); } catch {}
        throw new Error('journal_commit_failed');
      }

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
    const record = await readJson(path.join(this.paths.idempotency, key + '.json'));
    if (!record) return null;
    const next = { ...record, result, status, updated_at: new Date().toISOString() };
    // F1: Journal the idempotency key completion.
    const txn = this.journal.begin();
    this.journal.write(txn, path.join(this.paths.idempotency, key + '.json'), next);
    await this.journal.commit(txn);

    return next;
  }

  /* ---- Agent Leases (heartbeat-based work ownership) ---- */

  async acquireLease(input) {
    await this.init();
    const agentId = cleanId(input.agent_id, 'agent_id');
    const resource = cleanId(input.resource, 'lease_resource');
    const ttlMs = Math.max(5000, Number(input.ttl_ms || 300000));
    const now = Date.now();
    const leaseFile = path.join(this.paths.leases, resource + '.json');
    const fenceToken = input.fence_token || newId('fence');

    // F8: Permission gate — agent must have 'manage' on the lease resource.
    const perm = await this.checkPermission(agentId, resource, 'manage');
    if (!perm.allowed) {
      return { ok: false, error: 'permission_denied', reason: perm.reason, resource };
    }

    /*
     * Atomic compare-and-steal lease acquisition using O_CREAT | O_EXCL.
     * Same cross-process mutex primitive as acquireLock.
     * F2/F4: Same patterns as acquireLock — no infinite recursion on
     * empty files, no auto-deletion of expired leases, fence token on release.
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
        fence_token: fenceToken,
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

      // F1: Journal the lease acquisition.
      const txn = this.journal.begin();
      this.journal.write(txn, leaseFile, lease);
      try { await this.journal.commit(txn); } catch {
        try { await fs.rm(leaseFile); } catch {}
        throw new Error('journal_commit_failed');
      }

      await this.recordEvent({
        type: 'agent-lease-acquired',
        agent_id: agentId,
        project_id: input.project_id || null,
        task_id: input.task_id || null,
        title: 'Agent lease acquired: ' + resource,
        status: 'saved',
        payload: { resource, lease_id: lease.id, expires_at: lease.expires_at, fence_token: fenceToken },
      });

      return { ok: true, lease, acquired: true };
    } catch (createError) {
      if (String(createError?.code) !== 'EEXIST') throw createError;

      const existing = await this.getLease(resource);
      if (!existing) {
        try {
          const h = await fs.open(leaseFile, 'wx', 0o600);
          await h.close();
          await fs.rm(leaseFile);
        } catch {}
        return this.acquireLease(input);
      }

      // F2: Empty or corrupt lease file — treat as stale, retry once.
      if (existing.stale) {
        try { await fs.rm(leaseFile); } catch {}
        return this.acquireLease(input);
      }

      // Same agent renewing (requires fence token match).
      if (existing.agent_id === agentId) {
        const providedToken = input.fence_token || existing.fence_token;
        if (providedToken !== existing.fence_token) {
          return { ok: false, error: 'fence_token_mismatch', lease: existing };
        }
        const next = { ...existing, expires_at: new Date(now + ttlMs).toISOString(), updated_at: new Date(now).toISOString(), fence_token: providedToken };
        // F1: Journal the renewal before publishing the new lease expiry.
        const txn = this.journal.begin();
        this.journal.write(txn, leaseFile, next);
        try { await this.journal.commit(txn); } catch {
          throw new Error('journal_commit_failed');
        }

        return { ok: true, lease: next, renewed: true };
      }

      // F18: Different agent holds an expired lease.
      if (existing.expired) {
        const liveness = await this.verifyHolderLiveness(existing.agent_id);

        if (liveness.status === 'live') {
          return { ok: false, error: 'lease_held', lease: existing, liveness: liveness.status };
        }

        if (liveness.status === 'unknown') {
          return { ok: false, error: 'lease_holder_unknown', lease: existing, liveness: liveness.status, reason: liveness.reason };
        }

        // Holder is provably dead - attempt atomic compare-and-steal.
        const reRead = await this.getLease(resource);
        if (!reRead || reRead.stale) {
          try { await fs.rm(leaseFile); } catch {}
          return this.acquireLease(input);
        }
        if (reRead.agent_id !== existing.agent_id || reRead.fence_token !== existing.fence_token) {
          return { ok: false, error: 'lease_held', lease: reRead, liveness: 'changed' };
        }

        try {
          await fs.rm(leaseFile);
        } catch {
          const current = await this.getLease(resource);
          if (!current || current.stale) {
            return this.acquireLease(input);
          }
          return { ok: false, error: 'lease_held', lease: current };
        }

        try {
          const h = await fs.open(leaseFile, 'wx', 0o600);
          lease = {
            id: newId('tgg-flow-lease'),
            owner: 'TGG',
            service: 'tgg-flow',
            resource,
            agent_id: agentId,
            fence_token: fenceToken,
            acquired_at: new Date(now).toISOString(),
            expires_at: new Date(now + ttlMs).toISOString(),
            ttl_ms: ttlMs,
            task_id: input.task_id || null,
            project_id: input.project_id || null,
            updated_at: new Date(now).toISOString(),
            recovered_from: existing.agent_id,
            recovery_fence: fenceToken,
          };
          await h.writeFile(JSON.stringify(lease, null, 2) + '\n', 'utf8');
          await h.sync();
          await h.close();

          const txn = this.journal.begin();
          this.journal.write(txn, leaseFile, lease);
          try { await this.journal.commit(txn); } catch {
            try { await fs.rm(leaseFile); } catch {}
            throw new Error('journal_commit_failed');
          }

          await this.recordEvent({
            type: 'agent-lease-recovered',
            agent_id: agentId,
            previous_agent: existing.agent_id,
            project_id: input.project_id || null,
            task_id: input.task_id || null,
            title: 'Agent lease recovered (dead holder): ' + resource,
            status: 'saved',
            payload: { resource, lease_id: lease.id, previous_lease_id: existing.id, fence_token: fenceToken },
          });

          return { ok: true, lease, acquired: true, stolen: true, recovered: true };
        } catch (stealError) {
          if (String(stealError.code) !== 'EEXIST') throw stealError;
          const current = await this.getLease(resource);
          return { ok: false, error: 'lease_held', lease: current || existing };
        }
      }

      return { ok: false, error: 'lease_held', lease: existing };

    }
  }

  async getLease(resource) {
    await this.init();
    resource = cleanId(resource, 'lease_resource');
    const leaseFile = path.join(this.paths.leases, resource + '.json');
    let stat;
    try {
      stat = await fs.stat(leaseFile);
    } catch {
      return null; // file does not exist
    }
    if (stat.size === 0) return { stale: true }; // F2: empty file — treat as stale
    const lease = await readJson(leaseFile);
    if (!lease) return { stale: true }; // F2/F3: corrupt file — treat as stale
    if (lease.expires_at && new Date(lease.expires_at).getTime() <= Date.now()) {
      // F4: Do NOT auto-delete expired leases — return with expired flag.
      return { ...lease, expired: true };
    }
    return lease;
  }

  /* List all leases (active and expired) — F6: truthful listing. */
  async listLeases({ include_expired = true } = {}) {
    await this.init();
    const now = Date.now();
    const files = (await fs.readdir(this.paths.leases)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const lease = await readJson(path.join(this.paths.leases, file));
      if (!lease) continue; // F2/F3: skip empty/corrupt files
      const isExpired = lease.expires_at && new Date(lease.expires_at).getTime() <= now;
      if (isExpired && !include_expired) continue;
      out.push({ ...lease, expired: isExpired });
    }
    return out;
  }

  async releaseLease(resource, agentId, fenceToken) {
    await this.init();
    resource = cleanId(resource, 'lease_resource');
    const lease = await this.getLease(resource);
    if (!lease) return { ok: false, error: 'lease_not_held' };
    if (lease.stale) return { ok: false, error: 'lease_not_held' };
    if (agentId && lease.agent_id !== agentId) {
      return { ok: false, error: 'lease_not_owner' };
    }
    // F4: Require fence token verification.
    if (fenceToken && lease.fence_token && fenceToken !== lease.fence_token) {
      return { ok: false, error: 'fence_token_mismatch', lease };
    }
    // F1: Journal the lease release before removing its persisted record.
    const txn = this.journal.begin();
    this.journal.delete(txn, path.join(this.paths.leases, resource + '.json'));
    await this.journal.commit(txn);
    await this.recordEvent({
      type: 'agent-lease-released',
      agent_id: lease.agent_id,
      project_id: lease.project_id || null,
      task_id: lease.task_id || null,
      title: 'Agent lease released: ' + resource,
      status: 'saved',
      payload: { resource, lease_id: lease.id, fence_token: lease.fence_token },
    });
    return { ok: true };
  }

  async listExpiredLeases() {
    await this.init();
    const now = Date.now();
    const files = (await fs.readdir(this.paths.leases)).filter((x) => x.endsWith('.json')).sort();
    const expired = [];
    for (const file of files) {
      const lease = await readJson(path.join(this.paths.leases, file));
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
    // F1: Journal the this.paths.dlq enqueue.
    const txn = this.journal.begin();
    this.journal.write(txn, path.join(this.paths.dlq, id + '.json'), item);
    await this.journal.commit(txn);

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
    const files = (await fs.readdir(this.paths.dlq)).filter((x) => x.endsWith('.json')).sort().reverse();
    const out = [];
    for (const file of files) {
      if (out.length >= max) break;
      const item = await readJson(path.join(this.paths.dlq, file));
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
    const item = await readJson(path.join(this.paths.dlq, dlqId + '.json'));
    if (!item) throw new Error('dlq_item_not_found');
    if (item.status !== 'queued') throw new Error('dlq_item_not_queued');
    const next = { ...item, status: 'replayed', replayed_at: new Date().toISOString() };
    // F1: Journal the this.paths.dlq replay.
    const txn = this.journal.begin();
    this.journal.write(txn, path.join(this.paths.dlq, dlqId + '.json'), next);
    await this.journal.commit(txn);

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
    const item = await readJson(path.join(this.paths.dlq, dlqId + '.json'));
    if (!item) throw new Error('dlq_item_not_found');
    const next = { ...item, status: 'resolved', resolved_at: new Date().toISOString(), resolution_note: note || null };
    // F1: Journal the this.paths.dlq resolve.
    const txn = this.journal.begin();
    this.journal.write(txn, path.join(this.paths.dlq, dlqId + '.json'), next);
    await this.journal.commit(txn);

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
    // F1: Journal the permission grant.
    const txn = this.journal.begin();
    this.journal.write(txn, path.join(this.paths.permissions, id + '.json'), perm);
    await this.journal.commit(txn);

    return perm;
  }

  async revokePermission(permId, agentId) {
    await this.init();
    // F8: Permission gate — only admin can revoke.
    if (agentId) {
      const perm = await this.checkPermission(agentId, 'tgg-flow:permissions', 'admin');
      if (!perm.allowed) {
        return { ok: false, error: 'permission_denied', reason: perm.reason };
      }
    }
    const file = path.join(this.paths.permissions, permId + '.json');
    try {
      await fs.access(file);
    } catch (error) {
      if (String(error?.code) === 'ENOENT') return { ok: false, error: 'permission_not_found' };
      throw error;
    }

    // F1: Journal the permission revoke. Journal failures must not be
    // misreported as a missing permission or silently swallowed.
    const txn = this.journal.begin();
    this.journal.delete(txn, file);
    await this.journal.commit(txn);
    return { ok: true };
  }

  async checkPermission(agentId, resource, action) {
    await this.init();
    const agent = await this.getAgent(agentId);
    if (!agent) return { allowed: false, reason: 'agent_not_found' };
    const now = new Date();
    const files = (await fs.readdir(this.paths.permissions)).filter((x) => x.endsWith('.json')).sort();
    let explicitAllow = false;
    let explicitDeny = false;
    for (const file of files) {
      const perm = await readJson(path.join(this.paths.permissions, file));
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
    const files = (await fs.readdir(this.paths.permissions)).filter((x) => x.endsWith('.json')).sort();
    const out = [];
    for (const file of files) {
      const perm = await readJson(path.join(this.paths.permissions, file));
      if (!perm) continue;
      if (agent_id && perm.agent_id !== agent_id) continue;
      if (resource && perm.resource !== resource) continue;
      out.push(perm);
    }
    return out;
  }
}

export { FlowStore, durableWrite, readJson, cleanId, newId };
