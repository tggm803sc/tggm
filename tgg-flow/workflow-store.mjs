import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(process.env.TGG_FLOW_ROOT || '/data/tgg-flow');
const WORKFLOWS = path.join(ROOT, 'workflows');
const EXECUTIONS = path.join(ROOT, 'executions');
const TASKS = path.join(ROOT, 'tasks');
const AGENTS = path.join(ROOT, 'agents');
const EVENTS = path.join(ROOT, 'events');
const DEFINITIONS = path.join(ROOT, 'definitions');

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
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(s)) throw new Error('invalid_' + label);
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
  }

  async init() {
    await fs.mkdir(WORKFLOWS, { recursive: true });
    await fs.mkdir(EXECUTIONS, { recursive: true });
    await fs.mkdir(TASKS, { recursive: true });
    await fs.mkdir(AGENTS, { recursive: true });
    await fs.mkdir(EVENTS, { recursive: true });
    await fs.mkdir(DEFINITIONS, { recursive: true });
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

  async listExecutions({ status = null, definition_id = null, limit = 100 } = {}) {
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
}

export { FlowStore, durableWrite, readJson, cleanId, newId };
