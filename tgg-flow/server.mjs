import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { FlowStore, cleanId } from './workflow-store.mjs';
import { decompose, createProjectFromObjective, getProjectStatus } from './project-planner.mjs';
import { TggEcosystemCoordinator } from './adapters.mjs';
import { TggCoordinationMutexClient } from './tgg-coordination-mutex.mjs';

const ecosystem = new TggEcosystemCoordinator();

const DEFAULT_PORT = 10060;
const DEFAULT_HOST = '0.0.0.0';

const FLOW_ROOT = path.resolve(process.env.TGG_FLOW_ROOT || '/data/tgg-flow');
const EVIDENCE_DIR = path.join(FLOW_ROOT, 'evidence');
const store = new FlowStore();

/*
 * FreeBuffMutexClient — trusted integration interface to FreeBuff's
 * installation-wide filesystem mutex (L1).
 *
 * FreeBuff owns L1. TGG FLOW never inspects or manipulates FreeBuff's
 * mutex internals directly. This client verifies L1 ownership through
 * a read-only interface that FreeBuff exposes:
 *   - A metadata file at <data_dir>/freebuff-mutex/meta.json with
 *     { holder, fence_token, acquired_at, expires_at, status }
 *   - Or an HTTP endpoint at <freebuff_base_url>/v1/mutex/status
 *
 * If neither source is available or verification fails, the client
 * reports L1 as unverifiable. Callers must refuse acquisition when
 * L1 cannot be verified — never fabricate `acquired_via_reconcile`.
 */
class FreeBuffMutexClient {
  constructor({ baseUrl } = {}) {
    // This URL is an integration setting, not proof that FreeBuff is connected.
    // The provider must implement and independently certify the v1 mutex API.
    this.baseUrl = baseUrl || process.env.FREEBUFF_MUTEX_URL || null;
  }

  async verify() {
    if (!this.baseUrl) return { verified: false, reason: 'freebuff_mutex_provider_not_configured' };
    try {
      const res = await fetch(this.baseUrl + '/v1/mutex/status', { signal: AbortSignal.timeout(3000) });
      if (!res.ok) return { verified: false, reason: 'freebuff_mutex_status_unavailable' };
      const meta = await res.json();
      const expiresAt = meta.expires_at ? new Date(meta.expires_at).getTime() : 0;
      if (meta.status === 'held' && meta.holder && meta.fence_token && expiresAt > Date.now()) {
        return {
          verified: true,
          holder: meta.holder,
          fence_token: meta.fence_token,
          status: 'held',
          expires_at: meta.expires_at,
          source: 'http',
        };
      }
      if (meta.status === 'free') {
        return { verified: true, holder: null, fence_token: null, status: 'free', source: 'http' };
      }
      return { verified: false, reason: 'freebuff_mutex_status_invalid' };
    } catch {
      return { verified: false, reason: 'freebuff_mutex_status_unreachable' };
    }
  }

  async acquire({ resource, reason, ttlMs, agentId } = {}) {
    if (!this.baseUrl) return { ok: false, error: 'freebuff_mutex_provider_not_configured' };
    try {
      const res = await fetch(this.baseUrl + '/v1/mutex/acquire', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ resource, reason, agent_id: agentId, ttl_ms: ttlMs }),
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok === true && typeof data.fence_token === 'string' && data.fence_token.length > 0) {
        return { ok: true, fence_token: data.fence_token, holder: data.holder || null, source: 'http' };
      }
      return { ok: false, error: 'freebuff_mutex_acquire_failed', source: 'http' };
    } catch {
      return { ok: false, error: 'freebuff_mutex_acquire_unreachable', source: 'http' };
    }
  }

  async release({ fence_token } = {}) {
    if (!fence_token) return { ok: false, error: 'fence_token_required' };
    if (!this.baseUrl) return { ok: false, error: 'freebuff_mutex_provider_not_configured' };
    try {
      const res = await fetch(this.baseUrl + '/v1/mutex/release', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ fence_token }),
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok === true) return { ok: true, source: 'http' };
      return { ok: false, error: 'freebuff_mutex_release_failed', source: 'http' };
    } catch {
      return { ok: false, error: 'freebuff_mutex_release_unreachable', source: 'http' };
    }
  }
}

const l1Mutex = process.env.TGG_COORDINATION_URL
  ? new TggCoordinationMutexClient()
  : new FreeBuffMutexClient();

async function writeEvidenceFile(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  const h = await fs.open(tmp, 'w', 0o600);
  try {
    await h.writeFile(JSON.stringify(value, null, 2) + '\n', 'utf8');
    await h.sync();
    await h.close();
    await fs.rename(tmp, file);
  } catch {
    try { await h.close(); } catch {}
    try { await fs.rm(tmp); } catch {}
    throw new Error('evidence_write_failed');
  }
}

async function fsReadFile(file) {
  return fs.readFile(file, 'utf8');
}

async function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-tgg-owner': 'TGG',
    'x-tgg-service': 'tgg-flow',
  });
  res.end(type.startsWith('application/json') ? JSON.stringify(body, null, 2) : body);
}

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return { status: 400, code: 'invalid_json', error: 'invalid_json_body' };
  }
}

const blockedTaskStart = message => ['task_dependencies_blocked', 'task_release_handoff_required'].includes(message);

async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');

    /* ---- Discovery / Manifest ---- */
    if (req.method === 'GET' && url.pathname === '/health') {
      return send(res, 200, {
        ok: true,
        service: 'tgg-flow',
        owner: 'TGG',
        port: Number(process.env.TGG_FLOW_PORT || DEFAULT_PORT),
        status: 'online',
        checked_at: new Date().toISOString(),
      });
    }

    if (req.method === 'GET' && url.pathname === '/.well-known/tgg-flow.json') {
      return send(res, 200, {
        ok: true,
        owner: 'TGG',
        service: 'tgg-flow',
        name: 'TGG FLOW',
        version: 'flow-engine-v1',
        description: 'TGG Agent, Workflow & Execution Orchestration Engine',
        openapi: '/openapi.json',
        health: '/health',
        capabilities: [
          'workflow-definitions',
          'workflow-executions',
          'durable-task-storage',
          'agent-registry',
          'task-execution',
          'retry-policies',
          'failure-recovery',
          'checkpoints',
          'event-system',
          'scheduling',
          'human-approval-gates',
          'execution-history',
          'audit-logs',
          'project-locks',
          'task-dependencies',
          'idempotency-keys',
          'agent-leases',
          'dead-letter-queue',
          'agent-permissions',
          'project-planning',
          'ecosystem-adapters',
        ],
        integrates_with: ['tgg-source', 'tgg-projects', 'tgg-higgsfield', 'tgg-agent'],
        external_connection_required: 'none (uses existing TGG service APIs)',
        endpoints: {
          health: '/health',
          manifest: '/.well-known/tgg-flow.json',
          definitions: '/v1/flow/definitions',
          executions: '/v1/flow/executions',
          tasks: '/v1/flow/tasks',
          agents: '/v1/flow/agents',
          events: '/v1/flow/events',
          locks: '/v1/flow/locks',
          dependencies: '/v1/flow/tasks/:id/dependencies',
          idempotency: '/v1/flow/idempotency',
          leases: '/v1/flow/leases',
          dlq: '/v1/flow/dlq',
          permissions: '/v1/flow/permissions',
          projects: '/v1/flow/projects',
          decompose: '/v1/flow/decompose',
          adapters: {
            source: '/v1/flow/adapters/source',
            projects: '/v1/flow/adapters/projects',
            evidence: '/v1/flow/adapters/evidence',
            snapshot: '/v1/flow/adapters/snapshot',
          },
        },
      });
    }

    if (req.method === 'GET' && url.pathname === '/openapi.json') {
      try {
        const spec = JSON.parse(await fsReadFile(path.join(process.cwd(), 'tgg-flow', 'openapi.json'), 'utf8'));
        return send(res, 200, spec);
      } catch {
        return send(res, 404, { ok: false, error: 'openapi_not_found' });
      }
    }

    /* ---- Workflow Definitions ---- */
    if (req.method === 'GET' && url.pathname === '/v1/flow/definitions') {
      const defs = await store.listDefinitions();
      return send(res, 200, { ok: true, definitions: defs });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/definitions') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.id) return send(res, 400, { ok: false, error: 'definition_id_required' });
      const def = await store.createDefinition(input);
      return send(res, 201, { ok: true, definition: def });
    }

    const defItem = url.pathname.match(/^\/v1\/flow\/definitions\/([^/]+)$/);
    if (req.method === 'GET' && defItem) {
      const def = await store.getDefinition(decodeURIComponent(defItem[1]));
      if (!def) return send(res, 404, { ok: false, error: 'definition_not_found' });
      return send(res, 200, { ok: true, definition: def });
    }

    if (req.method === 'PATCH' && defItem) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      try {
        const def = await store.updateDefinition(decodeURIComponent(defItem[1]), input);
        return send(res, 200, { ok: true, definition: def });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    if (req.method === 'DELETE' && defItem) {
      const result = await store.deleteDefinition(decodeURIComponent(defItem[1]));
      return send(res, result.ok ? 200 : 404, result);
    }

    /* ---- Workflow Executions ---- */
    if (req.method === 'GET' && url.pathname === '/v1/flow/executions') {
      const status = url.searchParams.get('status') || null;
      const definition_id = url.searchParams.get('definition_id') || null;
      const limit = url.searchParams.get('limit') || '100';
      const execs = await store.listExecutions({ status, definition_id, limit });
      return send(res, 200, { ok: true, executions: execs });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/executions') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.definition_id) return send(res, 400, { ok: false, error: 'definition_id_required' });
      const exec = await store.createExecution(input);
      await store.recordEvent({
        type: 'workflow-execution-started',
        execution_id: exec.id,
        agent_id: input.created_by || null,
        project_id: input.project_id || null,
        title: 'Workflow execution started',
        status: 'saved',
        payload: { definition_id: exec.definition_id, input: exec.input },
      });
      return send(res, 201, { ok: true, execution: exec });
    }

    const execItem = url.pathname.match(/^\/v1\/flow\/executions\/([^/]+)$/);
    if (req.method === 'GET' && execItem) {
      const exec = await store.getExecution(decodeURIComponent(execItem[1]));
      if (!exec) return send(res, 404, { ok: false, error: 'execution_not_found' });
      return send(res, 200, { ok: true, execution: exec });
    }

    if (req.method === 'PATCH' && execItem) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      try {
        const exec = await store.updateExecution(decodeURIComponent(execItem[1]), input);
        return send(res, 200, { ok: true, execution: exec });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    /* ---- Tasks ---- */
    if (req.method === 'GET' && url.pathname === '/v1/flow/tasks') {
      const execution_id = url.searchParams.get('execution_id') || null;
      const status = url.searchParams.get('status') || null;
      const assigned_agent = url.searchParams.get('assigned_agent') || null;
      const limit = url.searchParams.get('limit') || '100';
      const tasks = await store.listTasks({ execution_id, status, assigned_agent, limit });
      return send(res, 200, { ok: true, tasks });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/tasks') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.execution_id) return send(res, 400, { ok: false, error: 'execution_id_required' });
      if (!input.task_name) return send(res, 400, { ok: false, error: 'task_name_required' });
      const task = await store.createTask(input);
      // F8: Permission denial from createTask.
      if (task.ok === false) return send(res, 403, task);
      await store.recordEvent({
        type: 'task-created',
        execution_id: input.execution_id,
        task_id: task.id,
        title: 'Task created: ' + input.task_name,
        status: 'saved',
        payload: { task_type: input.task_type, task_reference: input.task_reference },
      });
      return send(res, 201, { ok: true, task });
    }

    const taskItem = url.pathname.match(/^\/v1\/flow\/tasks\/([^/]+)$/);
    if (req.method === 'GET' && taskItem) {
      const task = await store.getTask(decodeURIComponent(taskItem[1]));
      if (!task) return send(res, 404, { ok: false, error: 'task_not_found' });
      return send(res, 200, { ok: true, task });
    }

    if (req.method === 'PATCH' && taskItem) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      try {
        const task = await store.updateTask(decodeURIComponent(taskItem[1]), input);
        // F8: Permission denial from updateTask.
        if (task.ok === false) return send(res, 403, task);
        await store.recordEvent({
          type: 'task-updated',
          execution_id: task.execution_id,
          task_id: task.id,
          agent_id: input.assigned_agent || null,
          title: 'Task updated: ' + task.task_name,
          status: task.status,
          payload: { status: task.status, output: task.output, error: task.error },
        });
        return send(res, 200, { ok: true, task });
      } catch (e) {
        const message = String(e.message || e);
        return send(res, blockedTaskStart(message) ? 409 : message === 'task_capability_mismatch' ? 403 : 404, { ok: false, error: message });
      }
    }

    /* ---- Claim Task (agent pulls work) ---- */
    const taskClaim = url.pathname.match(/^\/v1\/flow\/tasks\/([^/]+)\/claim$/);
    if (req.method === 'POST' && taskClaim) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'agent_id_required' });
      try {
        const task = await store.claimTask(decodeURIComponent(taskClaim[1]), input.agent_id);
        await store.recordEvent({
          type: 'task-claimed',
          execution_id: task.execution_id,
          task_id: task.id,
          agent_id: input.agent_id,
          title: 'Task claimed by agent',
          status: 'saved',
          payload: { agent_id: input.agent_id },
        });
        return send(res, 200, { ok: true, task });
      } catch (e) {
        const message = String(e.message || e);
        return send(res, blockedTaskStart(message) ? 409 : (message === 'permission_denied' || message === 'task_capability_mismatch') ? 403 : 400, { ok: false, error: message });
      }
    }

    /* ---- Agent Registry ---- */
    if (req.method === 'GET' && url.pathname === '/v1/flow/agents') {
      const status = url.searchParams.get('status') || null;
      const agent_type = url.searchParams.get('agent_type') || null;
      const agents = await store.listAgents({ status, agent_type });
      return send(res, 200, { ok: true, agents });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/agents') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.name) return send(res, 400, { ok: false, error: 'agent_name_required' });
      if (!input.agent_type) return send(res, 400, { ok: false, error: 'agent_type_required' });
      const agent = await store.registerAgent(input);
      await store.recordEvent({
        type: 'agent-registered',
        agent_id: agent.id,
        project_id: input.project_id || null,
        title: 'Agent registered: ' + input.name,
        status: 'saved',
        payload: { agent_type: input.agent_type, capabilities: input.capabilities },
      });
      return send(res, 201, { ok: true, agent });
    }

    const agentItem = url.pathname.match(/^\/v1\/flow\/agents\/([^/]+)$/);
    if (req.method === 'GET' && agentItem) {
      const agent = await store.getAgent(decodeURIComponent(agentItem[1]));
      if (!agent) return send(res, 404, { ok: false, error: 'agent_not_found' });
      return send(res, 200, { ok: true, agent });
    }

    if (req.method === 'PATCH' && agentItem) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      try {
        const agent = await store.updateAgent(decodeURIComponent(agentItem[1]), input);
        return send(res, 200, { ok: true, agent });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    /* ---- Agent Heartbeat ---- */
    const agentHeartbeat = url.pathname.match(/^\/v1\/flow\/agents\/([^/]+)\/heartbeat$/);
    if (req.method === 'POST' && agentHeartbeat) {
      try {
        const agent = await store.heartbeat(decodeURIComponent(agentHeartbeat[1]));
        return send(res, 200, { ok: true, agent });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    /* ---- Events ---- */
    if (req.method === 'GET' && url.pathname === '/v1/flow/events') {
      const execution_id = url.searchParams.get('execution_id') || null;
      const task_id = url.searchParams.get('task_id') || null;
      const agent_id = url.searchParams.get('agent_id') || null;
      const type = url.searchParams.get('type') || null;
      const limit = url.searchParams.get('limit') || '100';
      const events = await store.listEvents({ execution_id, task_id, agent_id, type, limit });
      return send(res, 200, { ok: true, events });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/events') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.type) return send(res, 400, { ok: false, error: 'event_type_required' });
      const event = await store.recordEvent(input);
      return send(res, 201, { ok: true, event });
    }

    /* ---- Checkpoints ---- */
    const execCheckpoint = url.pathname.match(/^\/v1\/flow\/executions\/([^/]+)\/checkpoints$/);
    if (req.method === 'POST' && execCheckpoint) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      try {
        const result = await store.addCheckpoint(decodeURIComponent(execCheckpoint[1]), input);
        await store.recordEvent({
          type: 'workflow-checkpoint',
          execution_id: decodeURIComponent(execCheckpoint[1]),
          title: 'Workflow checkpoint created',
          status: 'saved',
          payload: { checkpoint: result.checkpoint },
        });
        return send(res, 201, { ok: true, checkpoint: result.checkpoint });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    /* ---- Project Locks ---- */
    const lockResource = url.pathname.match(/^\/v1\/flow\/locks\/([^/]+)$/);
    if (req.method === 'POST' && url.pathname === '/v1/flow/locks/acquire') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'lock_resource_required' });
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'lock_agent_id_required' });
      const result = await store.acquireLock(input);
      return send(res, result.ok ? 200 : 409, result);
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/locks/release') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'lock_resource_required' });
      const currentLock = await store.getLock(input.resource);
      if (!currentLock) return send(res, 409, { ok: false, error: 'lock_not_held' });
      if (input.agent_id && currentLock.locked_by !== input.agent_id) {
        return send(res, 409, { ok: false, error: 'lock_not_owner' });
      }
      if (!input.fence_token) {
        return send(res, 400, { ok: false, error: 'fence_token_required' });
      }
      const result = await store.releaseLock(input.resource, input.agent_id || null, input.fence_token);
      return send(res, result.ok ? 200 : 409, result);
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/locks') {
      const project_id = url.searchParams.get('project_id') || null;
      const agent_id = url.searchParams.get('agent_id') || null;
      const locks = await store.listLocks({ project_id, agent_id });
      return send(res, 200, { ok: true, locks });
    }

    /* ---- Task Dependencies ---- */
    const taskDeps = url.pathname.match(/^\/v1\/flow\/tasks\/([^/]+)\/dependencies$/);
    if (req.method === 'POST' && taskDeps) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.depends_on) return send(res, 400, { ok: false, error: 'depends_on_required' });
      try {
        const task = await store.addTaskDependency(decodeURIComponent(taskDeps[1]), input.depends_on);
        await store.recordEvent({
          type: 'task-dependency-added',
          execution_id: task.execution_id,
          task_id: task.id,
          title: 'Task dependency added: ' + input.depends_on,
          status: 'saved',
          payload: { task_id: task.id, depends_on: input.depends_on },
        });
        return send(res, 200, { ok: true, task });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    const execDeps = url.pathname.match(/^\/v1\/flow\/executions\/([^/]+)\/dependencies$/);
    if (req.method === 'GET' && execDeps) {
      const graph = await store.getTaskDependencyGraph(decodeURIComponent(execDeps[1]));
      return send(res, 200, { ok: true, graph });
    }

    const taskDepCheck = url.pathname.match(/^\/v1\/flow\/tasks\/([^/]+)\/dependencies\/check$/);
    if (req.method === 'GET' && taskDepCheck) {
      const task = await store.getTask(decodeURIComponent(taskDepCheck[1]));
      if (!task) return send(res, 404, { ok: false, error: 'task_not_found' });
      const result = await store.checkDependenciesSatisfied(task);
      return send(res, 200, { ok: true, task_id: task.id, ...result });
    }

    /* ---- Idempotency Keys ---- */
    if (req.method === 'POST' && url.pathname === '/v1/flow/idempotency/check') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.key) return send(res, 400, { ok: false, error: 'idempotency_key_required' });
      const result = await store.checkIdempotencyKey(input.key);
      return send(res, 200, { ok: true, ...result });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/idempotency/record') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.key) return send(res, 400, { ok: false, error: 'idempotency_key_required' });
      const result = await store.recordIdempotencyKey(input);
      return send(res, result.created ? 201 : 200, { ok: true, record: result.record, created: result.created });
    }

    const idemComplete = url.pathname.match(/^\/v1\/flow\/idempotency\/([^/]+)\/complete$/);
    if (req.method === 'POST' && idemComplete) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      const record = await store.completeIdempotencyKey(decodeURIComponent(idemComplete[1]), input.result || null, input.status || 'completed');
      if (!record) return send(res, 404, { ok: false, error: 'idempotency_key_not_found' });
      return send(res, 200, { ok: true, record });
    }

    /* ---- Agent Leases ---- */
    if (req.method === 'POST' && url.pathname === '/v1/flow/leases/acquire') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'lease_agent_id_required' });
      if (!input.resource) return send(res, 400, { ok: false, error: 'lease_resource_required' });
      const result = await store.acquireLease(input);
      return send(res, result.ok ? 200 : 409, result);
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/leases/release') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'lease_resource_required' });
      const result = await store.releaseLease(input.resource, input.agent_id || null, input.fence_token || null);
      return send(res, result.ok ? 200 : 409, result);
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/leases') {
      const includeExpired = url.searchParams.get('include_expired') !== 'false';
      const leases = await store.listLeases({ include_expired: includeExpired });
      return send(res, 200, { ok: true, leases });
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/leases/expired') {
      const expired = await store.listExpiredLeases();
      return send(res, 200, { ok: true, expired });
    }

    /* ---- Dead-Letter Queue ---- */
    if (req.method === 'POST' && url.pathname === '/v1/flow/dlq') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.type) return send(res, 400, { ok: false, error: 'dlq_type_required' });
      const item = await store.enqueueDLQ(input);
      return send(res, 201, { ok: true, item });
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/dlq') {
      const status = url.searchParams.get('status') || null;
      const project_id = url.searchParams.get('project_id') || null;
      const agent_id = url.searchParams.get('agent_id') || null;
      const limit = url.searchParams.get('limit') || '100';
      const items = await store.listDLQ({ status, project_id, agent_id, limit });
      return send(res, 200, { ok: true, items });
    }

    const dlqReplay = url.pathname.match(/^\/v1\/flow\/dlq\/([^/]+)\/replay$/);
    if (req.method === 'POST' && dlqReplay) {
      try {
        const item = await store.replayDLQItem(decodeURIComponent(dlqReplay[1]));
        return send(res, 200, { ok: true, item });
      } catch (e) {
        return send(res, 400, { ok: false, error: String(e.message || e) });
      }
    }

    const dlqResolve = url.pathname.match(/^\/v1\/flow\/dlq\/([^/]+)\/resolve$/);
    if (req.method === 'POST' && dlqResolve) {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      try {
        const item = await store.resolveDLQItem(decodeURIComponent(dlqResolve[1]), input.note || null);
        return send(res, 200, { ok: true, item });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    /* ---- Agent Permissions ---- */
    if (req.method === 'POST' && url.pathname === '/v1/flow/permissions/grant') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'agent_id_required' });
      if (!input.resource) return send(res, 400, { ok: false, error: 'permission_resource_required' });
      if (!input.action) return send(res, 400, { ok: false, error: 'permission_action_required' });
      try {
        const perm = await store.grantPermission(input);
        return send(res, 201, { ok: true, permission: perm });
      } catch (e) {
        return send(res, 404, { ok: false, error: String(e.message || e) });
      }
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/permissions/revoke') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.id) return send(res, 400, { ok: false, error: 'permission_id_required' });
      const result = await store.revokePermission(input.id);
      return send(res, result.ok ? 200 : 404, result);
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/permissions/check') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'agent_id_required' });
      if (!input.resource) return send(res, 400, { ok: false, error: 'permission_resource_required' });
      if (!input.action) return send(res, 400, { ok: false, error: 'permission_action_required' });
      const result = await store.checkPermission(input.agent_id, input.resource, input.action);
      return send(res, 200, { ok: true, ...result });
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/permissions') {
      const agent_id = url.searchParams.get('agent_id') || null;
      const resource = url.searchParams.get('resource') || null;
      const perms = await store.listPermissions({ agent_id, resource });
      return send(res, 200, { ok: true, permissions: perms });
    }

    /* ---- Coordination (Phase 4.5: joint integration with FreeBuff durable mutex) ---- */
    if (req.method === 'GET' && url.pathname === '/v1/flow/coordination/status') {
      const [locks, dlq, agents, journal] = await Promise.all([
        store.listLocks(),
        store.listDLQ({ limit: 1000 }),
        store.listAgents(),
        store.journal.listArchived({ limit: 50 }).catch(() => []),
      ]);
      const now = Date.now();
      const expiredLocks = (locks || []).filter((l) => l.expires_at && new Date(l.expires_at).getTime() <= now);
      return send(res, 200, {
        ok: true,
        coordination: {
          locks_held: (locks || []).length,
          locks_expired: expiredLocks.length,
          dlq_pending: (dlq || []).filter((i) => i.status === 'queued').length,
          agents_registered: (agents || []).length,
          journal_archived: journal.length,
        },
        expired_locks: expiredLocks,
      });
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/coordination/reconcile') {
      // Reconcile TGG FLOW project locks with external lock state.
      // FreeBuff's durable mutex owns installation-wide locks; TGG FLOW owns
      // project-scoped locks. This endpoint lets both sides check for conflicts
      // without either bypassing the other.
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      const resource = input.resource;
      if (!resource) return send(res, 400, { ok: false, error: 'resource_required' });

      const tgFlowLock = await store.getLock(resource);
      return send(res, 200, {
        ok: true,
        resource,
        tgg_flow_lock: tgFlowLock || null,
        recommendation: tgFlowLock
          ? 'tgg_flow_project_lock_held_acquire_external_mutex_first'
          : 'clear_to_acquire_external_mutex_then_tgg_flow_lock',
      });
    }

    /* ---- Phase 4.5 Joint Integration Protocol ---- */

    // Acquire both locks: FreeBuff durable mutex first, then TGG FLOW project lock.
    // TGG FLOW never bypasses FreeBuff's installation-wide mutex; neither does
    // FreeBuff bypass TGG FLOW's project-scoped lock. Both are required.
    // Lock order: L1 (FreeBuff mutex) → L2 (TGG FLOW project lock).
    if (req.method === 'POST' && url.pathname === '/v1/flow/coordination/acquire-joint-lock') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'resource_required' });
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'agent_id_required' });

      const resource = cleanId(input.resource, 'lock_resource');
      const agentId = cleanId(input.agent_id, 'agent_id');
      const projectId = input.project_id ? cleanId(input.project_id, 'project_id') : null;
      const reason = input.reason || null;
      const ttlMs = Math.max(1000, Number(input.ttl_ms || 300000));
      const now = Date.now();

      // Step 0: acquire the configured external L1 provider; a status read alone is not a lock.
      const l1Acquire = await l1Mutex.acquire({ resource, reason, ttlMs, agentId });
      if (!l1Acquire.ok) {
        return send(res, 409, {
          ok: false,
          error: 'joint_lock_l1_unavailable',
          resource,
          reason: l1Acquire.error,
          protocol_step: 'external_mutex_acquire',
          recommendation: 'configure_and_certify_the_selected_l1_provider',
        });
      }
      const l1Status = await l1Mutex.verify({ resource, owner: agentId });
      if (!l1Status.verified || l1Status.status !== 'held' ||
          l1Status.holder !== agentId || l1Status.fence_token !== l1Acquire.fence_token) {
        await l1Mutex.release({ resource, owner: agentId, fence_token: l1Acquire.fence_token }).catch(() => {});
        return send(res, 409, {
          ok: false,
          error: 'joint_lock_l1_unverifiable',
          resource,
          reason: l1Status.reason || 'freebuff_mutex_acquire_not_confirmed',
          protocol_step: 'external_mutex_verify_acquired_lease',
        });
      }

      // Step 1: Reconcile — check TGG FLOW lock state before acquiring L2.
      const existingLock = await store.getLock(resource);
      if (existingLock && existingLock.locked_by !== agentId && new Date(existingLock.expires_at).getTime() > now) {
        // L2 contention must release the L1 lease acquired above.
        await l1Mutex.release({ resource, owner: agentId, fence_token: l1Acquire.fence_token }).catch(() => {});
        return send(res, 409, {
          ok: false,
          error: 'joint_lock_contended_l2',
          resource,
          held_by: existingLock.locked_by,
          expires_at: existingLock.expires_at,
          protocol_step: 'tgg_flow_project_lock_reconcile',
          recommendation: 'wait_for_tgg_flow_lock_release',
        });
      }

      // Step 2: Acquire TGG FLOW project lock (L2, compare-and-steal, atomic O_CREAT|O_EXCL).
      const lockResult = await store.acquireLock({
        resource,
        agent_id: agentId,
        lock_id: input.lock_id || 'tgg-flow-joint-' + crypto.randomBytes(4).toString('hex'),
        ttl_ms: ttlMs,
        reason,
        project_id: projectId,
        task_id: input.task_id || null,
      });

      if (!lockResult.ok) {
        // L2 failed — release the exact L1 lease acquired above.
        await l1Mutex.release({ resource, owner: agentId, fence_token: l1Acquire.fence_token }).catch(() => {});
        return send(res, 409, {
          ok: false,
          error: lockResult.error,
          resource,
          lock: lockResult.lock,
          protocol_step: 'tgg_flow_project_lock',
        });
      }

      // Record joint-lock evidence in SEPARATE evidence storage (F14: not in transaction journal).
      const evidenceId = 'joint-lock-' + resource.replace(/[^a-zA-Z0-9._-]/g, '_') + '-' + Date.now();
      const evidenceFile = path.join(EVIDENCE_DIR, evidenceId + '.json');
      const evidence = {
        id: evidenceId,
        resource,
        agent_id: agentId,
        project_id: projectId,
        lock_id: lockResult.lock.id,
        acquired_at: new Date(now).toISOString(),
        expires_at: lockResult.lock.expires_at,
        reason,
        protocol: 'joint_lock_v1',
        step: 'both_acquired',
        l1: { status: l1Status.status, holder: l1Status.holder, source: l1Status.source, fence_token: l1Acquire.fence_token },
        l2: { status: 'acquired', lock_id: lockResult.lock.id },
        lock_order: ['external_mutex', 'tgg_flow_project_lock'],
      };
      try {
        await writeEvidenceFile(evidenceFile, evidence);
      } catch {
        // Evidence write failed — release L2 to avoid stranded state.
        await store.releaseLock(resource, agentId, lockResult.lock.fence_token).catch(() => {});
        await l1Mutex.release({ resource, owner: agentId, fence_token: l1Acquire.fence_token }).catch(() => {});
        return send(res, 500, {
          ok: false,
          error: 'evidence_write_failed',
          resource,
          protocol_step: 'evidence',
        });
      }

      await store.recordEvent({
        type: 'joint_lock_acquired',
        agent_id: agentId,
        project_id: projectId || null,
        task_id: input.task_id || null,
        title: 'Joint lock acquired: ' + resource,
        status: 'saved',
        payload: {
          resource,
          lock_id: lockResult.lock.id,
          expires_at: lockResult.lock.expires_at,
          protocol: 'joint_lock_v1',
          l1_status: l1Status.status,
          l2_lock_id: lockResult.lock.id,
          evidence_id: evidenceId,
        },
      });

      return send(res, 200, {
        ok: true,
        resource,
        lock_id: lockResult.lock.id,
        acquired_at: lockResult.lock.locked_at,
        expires_at: lockResult.lock.expires_at,
        protocol: 'joint_lock_v1',
        locks: {
          external_mutex: { status: l1Status.status, holder: l1Status.holder, source: l1Status.source, fence_token: l1Acquire.fence_token },
          tgg_flow_project_lock: { status: 'acquired', lock_id: lockResult.lock.id, fence_token: lockResult.lock.fence_token },
        },
        evidence_id: evidenceId,
        protocol_step: 'complete',
      });
    }

    // Release both locks in reverse order: TGG FLOW project lock first, then the configured L1 provider.
    // Track which layer actually owns each lock; release only locks owned by the caller.
    if (req.method === 'POST' && url.pathname === '/v1/flow/coordination/release-joint-lock') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'resource_required' });
      if (!input.agent_id) return send(res, 400, { ok: false, error: 'agent_id_required' });

      const resource = cleanId(input.resource, 'lock_resource');
      const agentId = cleanId(input.agent_id, 'agent_id');

      // Preflight both owners and fencing tokens before mutating either layer.
      // A bad L1 token must not partially release L2 and strand the L1 lease.
      const lock = await store.getLock(resource);
      const l2Held = !!lock && lock.locked_by === agentId;
      const l1StatusBeforeRelease = await l1Mutex.verify({ resource, owner: agentId });
      if (!l1StatusBeforeRelease.verified) {
        return send(res, 409, {
          ok: false,
          error: 'l1_status_unverifiable',
          reason: l1StatusBeforeRelease.reason || 'freebuff_mutex_status_unavailable',
          protocol_step: 'preflight',
        });
      }
      if (l1StatusBeforeRelease.status === 'held' && l1StatusBeforeRelease.holder !== agentId) {
        return send(res, 409, {
          ok: false,
          error: 'l1_lock_not_owner',
          holder: l1StatusBeforeRelease.holder,
          protocol_step: 'preflight',
        });
      }
      if (l2Held && (!input.fence_token || input.fence_token !== lock.fence_token)) {
        return send(res, 409, { ok: false, error: 'l2_fencing_token_required_or_mismatch', protocol_step: 'preflight' });
      }
      if (l1StatusBeforeRelease.status === 'held' &&
          (!input.l1_fence_token || input.l1_fence_token !== l1StatusBeforeRelease.fence_token)) {
        return send(res, 409, { ok: false, error: 'l1_fencing_token_required_or_mismatch', protocol_step: 'preflight' });
      }
      if (l1StatusBeforeRelease.status !== 'held' && l1StatusBeforeRelease.status !== 'free') {
        return send(res, 409, { ok: false, error: 'l1_status_invalid', protocol_step: 'preflight' });
      }

      // Release TGG FLOW project lock (L2) first — reverse acquisition order.
      let l2Result = { status: 'not_held' };
      if (l2Held) {
        const releaseResult = await store.releaseLock(resource, agentId, input.fence_token || null);
        l2Result = releaseResult.ok ? { status: 'released', lock_id: lock.id } : { status: 'release_failed', error: releaseResult.error };
      } else if (lock) {
        l2Result = { status: 'not_owner', held_by: lock.locked_by };
      }

      // Never release L1 while this caller may still hold L2. Releasing
      // in reverse order is mandatory; a failed L2 release keeps L1 fenced.
      let l1Result = { status: 'blocked_by_l2_release_failure' };
      if (l2Result.status === 'released' || l2Result.status === 'not_held') {
        const l1Status = l1StatusBeforeRelease;
        l1Result = { status: l1Status.verified ? l1Status.status : 'unverifiable' };
        if (l1Status.verified && l1Status.status === 'held' && l1Status.holder === agentId) {
          if (!input.l1_fence_token || input.l1_fence_token !== l1Status.fence_token) {
            l1Result = { status: 'release_denied', error: 'l1_fencing_token_required_or_mismatch' };
          } else {
            const releaseResult = await l1Mutex.release({ resource, owner: agentId, fence_token: input.l1_fence_token });
            l1Result = releaseResult.ok ? { status: 'released', source: l1Status.source } : { status: 'release_failed', error: releaseResult.error };
          }
        }
      }

      // Record release evidence in separate evidence storage (F14).
      const evidenceId = 'joint-lock-release-' + resource.replace(/[^a-zA-Z0-9._-]/g, '_') + '-' + Date.now();
      const evidenceFile = path.join(EVIDENCE_DIR, evidenceId + '.json');
      const releaseEvidence = {
        id: evidenceId,
        resource,
        agent_id: agentId,
        released_at: new Date().toISOString(),
        lock_id: lock ? lock.id : null,
        protocol: 'joint_lock_v1',
        step: 'both_released',
        l1: l1Result,
        l2: l2Result,
        lock_order: ['tgg_flow_project_lock', 'external_mutex'],
      };
      try { await writeEvidenceFile(evidenceFile, releaseEvidence); } catch {}

      await store.recordEvent({
        type: 'joint_lock_released',
        agent_id: agentId,
        project_id: lock?.project_id || null,
        task_id: lock?.task_id || null,
        title: 'Joint lock released: ' + resource,
        status: 'saved',
        payload: { resource, lock_id: lock?.id, protocol: 'joint_lock_v1', l1: l1Result, l2: l2Result },
      });

      // Joint release is complete only when both locks are released or not held.
      const complete = l2Result.status === 'released' || l2Result.status === 'not_held';
      const l1Complete = l1Result.status === 'released' || l1Result.status === 'free' || l1Result.status === 'not_held';

      return send(res, complete && l1Complete ? 200 : 409, {
        ok: complete && l1Complete,
        resource,
        protocol: 'joint_lock_v1',
        locks: {
          tgg_flow_project_lock: l2Result,
          external_mutex: l1Result,
        },
        evidence_id: evidenceId,
        protocol_step: complete && l1Complete ? 'complete' : 'partial',
      });
    }

    // Test lock contention: two agents race for the same joint lock.
    if (req.method === 'POST' && url.pathname === '/v1/flow/coordination/test-contention') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'resource_required' });

      const resource = cleanId(input.resource, 'lock_resource');
      const agentA = input.agent_a || 'test-agent-a';
      const agentB = input.agent_b || 'test-agent-b';

      // Release only a pre-existing lock owned by one of the test agents,
      // using the exact fencing token from the current persisted record.
      const preexisting = await store.getLock(resource);
      if (preexisting && [agentA, agentB].includes(preexisting.locked_by)) {
        await store.releaseLock(resource, preexisting.locked_by, preexisting.fence_token).catch(() => {});
      }

      const start = Date.now();
      const results = await Promise.allSettled([
        store.acquireLock({ resource, agent_id: agentA, ttl_ms: 10000, reason: 'contention-test-a' }),
        store.acquireLock({ resource, agent_id: agentB, ttl_ms: 10000, reason: 'contention-test-b' }),
      ]);

      const winner = results.filter(r => r.status === 'fulfilled' && r.value.ok);
      const loser = results.filter(r => r.status === 'fulfilled' && !r.value.ok);

      // Clean up winner's lock.
      if (winner.length > 0) {
        try { await store.releaseLock(resource, winner[0].value.lock.locked_by, winner[0].value.lock.fence_token); } catch {}
      }

      const elapsedMs = Date.now() - start;
      return send(res, 200, {
        ok: true,
        resource,
        contention_test: {
          winner: winner.length > 0 ? winner[0].value.lock.locked_by : null,
          loser: loser.length > 0 ? loser[0].value.lock : null,
          exactly_one_winner: winner.length === 1,
          elapsed_ms: elapsedMs,
        },
        protocol: 'joint_lock_v1',
      });
    }

    // Test disconnection and recovery: acquire lock, mark agent offline, verify task recovery.
    if (req.method === 'POST' && url.pathname === '/v1/flow/coordination/test-recovery') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.resource) return send(res, 400, { ok: false, error: 'resource_required' });

      const resource = cleanId(input.resource, 'lock_resource');
      const agentId = input.agent_id || 'test-recovery-agent';

      // Acquire lock.
      const lockResult = await store.acquireLock({
        resource, agent_id: agentId, ttl_ms: 5000, reason: 'recovery-test',
      });
      if (!lockResult.ok) {
        return send(res, 409, { ok: false, error: 'lock_contended', resource });
      }

      // Record that agent is now "disconnected" (simulate by marking task as stuck).
      // Create a task assigned to this agent, then simulate disconnection.
      const exec = await store.createExecution({
        definition_id: 'tgg-flow-def-recovery-test',
        input: { test: 'recovery' },
        created_by: 'tgg-flow-test',
        project_id: input.project_id || null,
      });
      const task = await store.createTask({
        execution_id: exec.id,
        definition_id: exec.definition_id,
        task_name: 'recovery-test-task',
        task_type: 'agent',
        task_reference: 'kilo',
        max_attempts: 3,
        project_id: input.project_id || null,
      });

      await store.updateTask(task.id, {
        status: 'running',
        assigned_agent: agentId,
        claimed_at: new Date(Date.now() - 600000).toISOString(), // 10 minutes ago — stuck
        attempts: 1,
      });

      // Worker-style recovery: stuck task with offline agent returns to pending.
      const cutoff = new Date(Date.now() - 300000).toISOString();
      const claimedAt = task.claimed_at || task.created_at;
      let recovered = false;
      if (claimedAt < cutoff) {
        await store.updateTask(task.id, {
          status: 'pending',
          assigned_agent: null,
          claimed_at: null,
        });
        recovered = true;
      }

      // Release the lock.
      await store.releaseLock(resource, agentId, lockResult.lock.fence_token);

      return send(res, 200, {
        ok: true,
        resource,
        recovery_test: {
          lock_acquired: true,
          task_created: true,
          task_id: task.id,
          task_recovered: recovered,
          recovery_reason: 'agent_disconnected',
        },
        protocol: 'joint_lock_v1',
      });
    }

    // Test duplicate requests: same idempotency key recorded twice must not duplicate.
    if (req.method === 'POST' && url.pathname === '/v1/flow/coordination/test-duplicate') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.key) return send(res, 400, { ok: false, error: 'idempotency_key_required' });

      const key = cleanId(input.key, 'idempotency_key');

      const first = await store.recordIdempotencyKey({
        key, execution_id: 'exec-dup-test', task_id: 'task-dup-test',
        agent_id: 'test-agent', status: 'pending',
      });
      const second = await store.recordIdempotencyKey({
        key, execution_id: 'exec-dup-test', task_id: 'task-dup-test',
        agent_id: 'test-agent', status: 'pending',
      });

      return send(res, 200, {
        ok: true,
        key,
        duplicate_test: {
          first_created: first.created,
          second_created: second.created,
          duplicate_prevented: first.created === true && second.created === false,
          same_record: first.record.key === second.record.key,
        },
        protocol: 'joint_lock_v1',
      });
    }

    // Get lock/lease/journal evidence for audit.
    if (req.method === 'GET' && url.pathname === '/v1/flow/coordination/evidence') {
      const resource = url.searchParams.get('resource') || null;
      const [locks, leases, journal] = await Promise.all([
        store.listLocks({ project_id: null }),
        store.listExpiredLeases(),
        store.journal.listArchived({ limit: 100 }).catch(() => []),
      ]);

      const filteredLocks = resource ? (locks || []).filter((l) => l.resource === resource) : (locks || []);
      const filteredJournal = resource ? journal.filter((j) => {
        try { return JSON.stringify(j).includes(resource); } catch { return false; }
      }) : journal;

      return send(res, 200, {
        ok: true,
        evidence: {
          locks: filteredLocks,
          expired_leases: leases,
          journal_entries: filteredJournal,
          total_locks: filteredLocks.length,
          total_journal_entries: filteredJournal.length,
        },
        protocol: 'joint_lock_v1',
      });
    }

    /* ---- Auto-Execution: single instruction to full project lifecycle ---- */

    // Receive one instruction and execute it through real agent work.
    // States: planned → locked → dispatched → running → completed/failed.
    // Does NOT return auto_executed: true until workers have actually
    // executed and persisted results.
    if (req.method === 'POST' && url.pathname === '/v1/flow/execute') {
      try {
        const input = await body(req);
        if (input.status === 400) return send(res, 400, input);
        if (!input.instruction) return send(res, 400, { ok: false, error: 'instruction_required' });

        const instruction = String(input.instruction).trim();
        const projectId = input.project_id ? cleanId(input.project_id, 'project_id') : 'tgg-proj-' + Date.now();
        const createdBy = input.created_by || 'tgg-flow-command-center';
        const waitMs = Math.max(5000, Number(input.wait_ms || 30000)); // how long to wait for completion

        // Step 1: Register agents if not already present (Kilo + FreeBuff).
        const kiloAgent = await store.registerAgentIfMissing({
          id: 'kilo-agent-1',
          name: 'Kilo Code',
          agent_type: 'kilo',
          capabilities: ['coding', 'review', 'test', 'integration'],
          project_id: projectId,
        }).catch(() => ({ id: 'kilo-agent-1' }));
        const freebuffAgent = await store.registerAgentIfMissing({
          id: 'freebuff-agent-1',
          name: 'FreeBuff',
          agent_type: 'freebuff',
          capabilities: ['build', 'compile', 'package', 'deploy'],
          project_id: projectId,
        }).catch(() => ({ id: 'freebuff-agent-1' }));

        const kiloAgentId = kiloAgent.id || 'kilo-agent-1';
        const freebuffAgentId = freebuffAgent.id || 'freebuff-agent-1';

        // Step 2: Grant execute permissions to agents on project resources.
        const resource = `tgg-world:${projectId}`;
        await store.grantPermission({
          agent_id: kiloAgentId, resource, action: 'execute', effect: 'allow', project_id: projectId,
        }).catch(() => {});
        await store.grantPermission({
          agent_id: freebuffAgentId, resource, action: 'execute', effect: 'allow', project_id: projectId,
        }).catch(() => {});

        // Step 3: Acquire joint lock BEFORE planning (D1 fix: no execution record on refusal).
        // Register the command center as a system agent so the F8 permission
        // gate on lock acquisition is satisfied.
        await store.registerAgentIfMissing({
          id: 'tgg-flow-command-center',
          name: 'TGG FLOW Command Center',
          agent_type: 'kilo',
          capabilities: ['coordination', 'orchestration'],
          project_id: projectId,
        }).catch(() => {});
        await store.grantPermission({
          agent_id: 'tgg-flow-command-center', resource, action: 'manage', effect: 'allow', project_id: projectId,
        }).catch(() => {});
        // Auto-execution must use the same real L1 -> L2 protocol as the
        // explicit joint-lock endpoint. Never label an L2-only lease as joint.
        const jointL1Acquire = await l1Mutex.acquire({
          resource,
          reason: 'auto-execution: ' + instruction,
          ttlMs: 3600000,
          agentId: 'tgg-flow-command-center',
        });
        if (!jointL1Acquire.ok) {
          return send(res, 409, {
            ok: false,
            error: 'joint_lock_failed',
            reason: 'joint_lock_l1_unavailable',
            provider_error: jointL1Acquire.error,
            resource,
            instruction,
            project_id: projectId,
          });
        }
        const jointL1Status = await l1Mutex.verify({ resource, owner: 'tgg-flow-command-center' });
        if (!jointL1Status.verified || jointL1Status.status !== 'held' ||
            jointL1Status.holder !== 'tgg-flow-command-center' ||
            jointL1Status.fence_token !== jointL1Acquire.fence_token) {
          await l1Mutex.release({ resource, owner: 'tgg-flow-command-center', fence_token: jointL1Acquire.fence_token }).catch(() => {});
          return send(res, 409, {
            ok: false,
            error: 'joint_lock_failed',
            reason: 'joint_lock_l1_unverifiable',
            resource,
            instruction,
            project_id: projectId,
          });
        }
        const jointLock = await store.acquireLock({
          resource,
          agent_id: 'tgg-flow-command-center',
          ttl_ms: 3600000,
          reason: 'auto-execution: ' + instruction,
          project_id: projectId,
        });

        if (!jointLock.ok) {
          await l1Mutex.release({ resource, owner: 'tgg-flow-command-center', fence_token: jointL1Acquire.fence_token }).catch(() => {});
          // D1: Refusal occurs before planning and before creating an idempotency record.
          return send(res, 409, {
            ok: false,
            error: 'joint_lock_failed',
            reason: jointLock.error,
            resource,
            lock: jointLock.lock,
            instruction,
            project_id: projectId,
          });
        }

        // Idempotency is recorded only after the joint lock is acquired.
        // A refused request must leave no execution OR idempotency record, so a
        // legitimate retry after contention can proceed.
        const idemKey = 'tgg-flow:execute:' + projectId + ':' + instruction.replace(/[^a-zA-Z0-9._-]/g, '_');
        const idem = await store.recordIdempotencyKey({
          key: idemKey,
          execution_id: null,
          task_id: null,
          agent_id: createdBy,
          status: 'planning',
          result: { instruction, project_id: projectId },
        });
        if (!idem.created) {
          const releasedDuplicateL2 = await store.releaseLock(
            resource, 'tgg-flow-command-center', jointLock.lock.fence_token
          ).catch(() => ({ ok: false }));
          if (!releasedDuplicateL2.ok) {
            // Keep L1 held if L2 cannot be released; never invert the lock order.
            return send(res, 409, {
              ok: false,
              error: 'joint_lock_release_incomplete',
              reason: 'l2_release_failed',
              resource,
              project_id: projectId,
            });
          }
          await l1Mutex.release({ resource, owner: 'tgg-flow-command-center', fence_token: jointL1Acquire.fence_token }).catch(() => {});
          const existingExec = await store.listExecutions({ project_id: projectId, limit: 1 });
          return send(res, 200, {
            ok: true,
            instruction,
            project_id: projectId,
            already_executed: true,
            execution_id: existingExec.length > 0 ? existingExec[0].id : null,
            message: 'Instruction already planned for this project',
          });
        }

        // Step 4: Plan — decompose instruction into tasks with dependencies.
        // Only reached if lock acquired — no orphaned execution on refusal.
        const plan = await createProjectFromObjective({
          objective: instruction,
          project_id: projectId,
          created_by: createdBy,
          definition_id: input.definition_id || 'tgg-flow-def-auto-' + projectId,
        });

        // Step 5: Record execution start evidence in separate evidence storage.
        const evidenceId = 'auto-execute-' + projectId + '-' + Date.now();
        const evidenceFile = path.join(EVIDENCE_DIR, evidenceId + '.json');
        const executionEvidence = {
          id: evidenceId,
          instruction,
          project_id: projectId,
          execution_id: plan.execution_id,
          started_at: new Date().toISOString(),
          task_count: plan.tasks.length,
          joint_lock_acquired: jointLock.ok,
          protocol: 'auto_execute_v1',
          step: 'planned_and_locked',
          agents: { kilo: kiloAgentId, freebuff: freebuffAgentId },
        };
        try { await writeEvidenceFile(evidenceFile, executionEvidence); } catch {}

        const journalTxn = store.journal.begin();
        store.journal.write(journalTxn, path.join(FLOW_ROOT, 'journal', 'auto-execute-' + projectId + '.json'), {
          instruction,
          project_id: projectId,
          execution_id: plan.execution_id,
          started_at: new Date().toISOString(),
          task_count: plan.tasks.length,
          joint_lock_acquired: jointLock.ok,
          protocol: 'auto_execute_v1',
          step: 'planned_and_locked',
        });
        try { await store.journal.commit(journalTxn); } catch {}

        await store.recordEvent({
          type: 'auto-execution-started',
          agent_id: createdBy,
          project_id: projectId,
          execution_id: plan.execution_id,
          title: 'Auto-execution started: ' + instruction,
          status: 'saved',
          payload: {
            instruction,
            project_id: projectId,
            execution_id: plan.execution_id,
            task_count: plan.tasks.length,
            dependencies: plan.dependencies.length,
            evidence_id: evidenceId,
          },
        });

        // Step 6: Dispatch eligible tasks via worker (dependency-aware).
        const { spawn } = await import('node:child_process');
        await new Promise((resolve) => {
          const worker = spawn('node', ['tgg-flow/worker.mjs', '--once'], {
            env: { ...process.env, TGG_FLOW_WORKER_INTERVAL_MS: '1000' },
            stdio: ['ignore', 'pipe', 'pipe'],
          });
          worker.on('exit', () => resolve());
          setTimeout(() => { try { worker.kill('SIGTERM'); } catch {}; resolve(); }, 15000);
        });

        // Release joint lock after dispatch (agents hold their own leases during execution).
        if (jointLock.ok) {
          const releasedL2 = await store.releaseLock(resource, 'tgg-flow-command-center', jointLock.lock.fence_token).catch(() => ({ ok: false }));
          if (releasedL2.ok) {
            await l1Mutex.release({ resource, owner: 'tgg-flow-command-center', fence_token: jointL1Acquire.fence_token }).catch(() => {});
          }
        }

        // Step 7: Wait for tasks to complete (or timeout).
        const waitStart = Date.now();
        let finalStatus;
        while (Date.now() - waitStart < waitMs) {
          await new Promise(r => setTimeout(r, 1000));
          finalStatus = await getProjectStatus(projectId);
          const total = finalStatus.tasks.length;
          if (total > 0 && (finalStatus.task_counts.completed === total || finalStatus.task_counts.failed === total)) break;
        }
        if (!finalStatus) finalStatus = await getProjectStatus(projectId);

        // Determine honest overall state.
        const tc = { ...finalStatus.task_counts, total: finalStatus.tasks.length };
        let overall_state;
        if (tc.total === 0) overall_state = 'no_tasks';
        else if (tc.completed === tc.total) overall_state = plan.release_handoff_required ? 'release_handoff_required' : 'completed';
        else if (tc.failed === tc.total) overall_state = 'failed';
        else if (tc.running > 0 || tc.pending > 0) overall_state = 'in_progress';
        else overall_state = 'partial';

        // Only return completed if all tasks actually completed.
        const trulyCompleted = overall_state === 'completed';

        return send(res, trulyCompleted ? 201 : 202, {
          ok: trulyCompleted,
          instruction,
          project_id: projectId,
          execution_id: plan.execution_id,
          auto_executed: trulyCompleted,
          protocol: 'auto_execute_v1',
          state: overall_state,
          plan: {
            task_count: plan.tasks.length,
            dependency_count: plan.dependencies.length,
            release_handoff_required: plan.release_handoff_required,
            tasks: plan.tasks,
          },
          status: {
            overall_status: finalStatus.overall_status,
            task_counts: tc,
            agent_workload: finalStatus.agent_workload,
          },
          evidence_id: evidenceId,
          next_steps: trulyCompleted ? [] : overall_state === 'release_handoff_required'
            ? ['Use the explicit release workflow with the verified build and release authorization'] : [
            'Wait for agents to claim and execute dispatched tasks',
            'Check status via GET /v1/flow/projects/:id/status',
            'Worker recovers stuck tasks on agent disconnection',
          ],
        });
      } catch (e) {
        return send(res, 500, { ok: false, error: String(e?.message || e), stack: String(e?.stack) });
      }
    }

    /* ---- Project Planning (autonomous decomposition) ---- */
    if (req.method === 'POST' && url.pathname === '/v1/flow/projects') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.objective) return send(res, 400, { ok: false, error: 'objective_required' });
      try {
        const project = await createProjectFromObjective(input);
        return send(res, 201, { ok: true, project });
      } catch (e) {
        return send(res, 400, { ok: false, error: String(e.message || e) });
      }
    }

    const projectStatus = url.pathname.match(/^\/v1\/flow\/projects\/([^/]+)\/status$/);
    if (req.method === 'GET' && projectStatus) {
      try {
        const status = await getProjectStatus(decodeURIComponent(projectStatus[1]));
        return send(res, 200, { ok: true, ...status });
      } catch (e) {
        return send(res, 400, { ok: false, error: String(e.message || e) });
      }
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/decompose') {
      const objective = url.searchParams.get('objective') || '';
      if (!objective) return send(res, 400, { ok: false, error: 'objective_required' });
      const plan = decompose(objective, null);
      return send(res, 200, { ok: true, objective, ...plan });
    }

    /* ---- TGG Ecosystem Adapters ---- */
    if (req.method === 'POST' && url.pathname === '/v1/flow/adapters/source/check-run') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.owner) return send(res, 400, { ok: false, error: 'owner_required' });
      if (!input.repo) return send(res, 400, { ok: false, error: 'repo_required' });
      try {
        const result = await ecosystem.source.reportCheckRun(input.owner, input.repo, input);
        return send(res, result.ok ? 200 : result.status, result.data);
      } catch (e) {
        return send(res, 500, { ok: false, error: String(e.message || e) });
      }
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/adapters/projects/artifact') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.project_id) return send(res, 400, { ok: false, error: 'project_id_required' });
      try {
        const result = await ecosystem.projects.saveArtifact(input.project_id, input);
        return send(res, result.ok ? 200 : result.status, result.data);
      } catch (e) {
        return send(res, 500, { ok: false, error: String(e.message || e) });
      }
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/adapters/evidence') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.task_id) return send(res, 400, { ok: false, error: 'task_id_required' });
      try {
        const result = await ecosystem.recordTaskEvidence(input);
        return send(res, 200, { ok: true, evidence: result });
      } catch (e) {
        return send(res, 500, { ok: false, error: String(e.message || e) });
      }
    }

    if (req.method === 'POST' && url.pathname === '/v1/flow/adapters/snapshot') {
      const input = await body(req);
      if (input.status === 400) return send(res, 400, input);
      if (!input.project_id) return send(res, 400, { ok: false, error: 'project_id_required' });
      try {
        const result = await ecosystem.recordProjectSnapshot(input);
        return send(res, 200, { ok: true, snapshot: result });
      } catch (e) {
        return send(res, 500, { ok: false, error: String(e.message || e) });
      }
    }

    /* ---- Root UI ---- */
    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, page(), 'text/html; charset=utf-8');
    }

    return send(res, 404, { ok: false, error: 'not_found' });
  } catch (error) {
    return send(res, 500, { ok: false, error: String(error?.message || error) });
  }
}

function page() {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TGG FLOW</title><style>
body{margin:0;background:#090b10;color:#f4f7fb;font-family:system-ui,sans-serif}
.top{padding:22px 28px;border-bottom:1px solid #222b3a;background:#0e131c;display:flex;justify-content:space-between;align-items:center}
.wrap{max-width:1280px;margin:auto;padding:30px}
.card{border:1px solid #263047;background:#111824;border-radius:16px;padding:20px;margin-bottom:16px}
h1{font-size:32px;margin:0 0 8px 0}
h2{font-size:18px;margin:20px 0 12px 0;opacity:0.8}
p{opacity:0.75;max-width:800px}
code{background:#0b1018;border:1px solid #34405a;border-radius:6px;padding:2px 8px;color:#c7d5eb}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.stat{border:1px solid #263047;background:#111824;border-radius:12px;padding:14px}
.val{font-size:24px;font-weight:700;color:#9ec5ff}
.lbl{font-size:12px;opacity:0.6;margin-top:4px}
.endpoint{font-family:ui-monospace,monospace;font-size:12px;background:#0b1018;border:1px solid #34405a;border-radius:6px;padding:6px 10px;display:inline-block;margin:4px 0}
a{color:#9ec5ff;text-decoration:none}
a:hover{text-decoration:underline}
</style></head><body>
<div class="top"><div><h1>TGG FLOW</h1><p>TGG Agent, Workflow &amp; Execution Orchestration Engine</p></div><div><a href="/.well-known/tgg-flow.json">Discovery</a> <a href="/openapi.json">OpenAPI</a> <a href="/health">Health</a></div></div>
<div class="wrap">
<div class="card"><h2>Overview</h2><p>TGG FLOW is the orchestration backbone for the TGG ecosystem. It provides durable workflow execution, task orchestration, agent coordination, retry/recovery, checkpoints, and an event system.</p>
<div class="grid">
<div class="stat"><div class="val" id="defCount">-</div><div class="lbl">Workflow Definitions</div></div>
<div class="stat"><div class="val" id="execCount">-</div><div class="lbl">Executions</div></div>
<div class="stat"><div class="val" id="agentCount">-</div><div class="lbl">Registered Agents</div></div>
<div class="stat"><div class="val" id="taskCount">-</div><div class="lbl">Tasks</div></div>
</div></div>

<div class="card"><h2>Quick Start</h2><p>Register an agent, define a workflow, create an execution, and assign tasks.</p>
<div class="endpoint">POST /v1/flow/agents</div>
<div class="endpoint">POST /v1/flow/definitions</div>
<div class="endpoint">POST /v1/flow/executions</div>
<div class="endpoint">POST /v1/flow/tasks</div>
<div class="endpoint">POST /v1/flow/tasks/:id/claim</div>
</div>

<div class="card"><h2>Integrates With</h2><p>TGG Source, TGG Projects, TGG Higgsfield, TGG Agent (Kilo Code). No Kilo API assumed. No external credentials required.</p>
</div>

<script>
async function load(){
  try{
    const [defs, execs, agents, tasks] = await Promise.all([
      fetch('/v1/flow/definitions').then(r=>r.json()),
      fetch('/v1/flow/executions').then(r=>r.json()),
      fetch('/v1/flow/agents').then(r=>r.json()),
      fetch('/v1/flow/tasks').then(r=>r.json()),
    ]);
    document.getElementById('defCount').textContent = (defs.definitions||[]).length;
    document.getElementById('execCount').textContent = (execs.executions||[]).length;
    document.getElementById('agentCount').textContent = (agents.agents||[]).length;
    document.getElementById('taskCount').textContent = (tasks.tasks||[]).length;
  }catch(e){console.error(e);}
}
load();
</script>
</div></body></html>`;
}

const PORT = Number(process.env.TGG_FLOW_PORT || DEFAULT_PORT);
const HOST = process.env.TGG_FLOW_HOST || DEFAULT_HOST;

const server = http.createServer(handle);
server.listen(PORT, HOST, () => {
  console.log(JSON.stringify({ ok: true, service: 'tgg-flow', port: PORT, host: HOST }));
});

export { store, handle, server };
