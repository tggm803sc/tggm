import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { FlowStore } from './workflow-store.mjs';
import { decompose, createProjectFromObjective, getProjectStatus } from './project-planner.mjs';
import { TggEcosystemCoordinator } from './adapters.mjs';

const ecosystem = new TggEcosystemCoordinator();

const DEFAULT_PORT = 10060;
const DEFAULT_HOST = '0.0.0.0';

const store = new FlowStore();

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
        return send(res, 404, { ok: false, error: String(e.message || e) });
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
        return send(res, 400, { ok: false, error: String(e.message || e) });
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
      const result = await store.releaseLock(input.resource, input.agent_id || null);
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
      const result = await store.releaseLease(input.resource, input.agent_id || null);
      return send(res, result.ok ? 200 : 409, result);
    }

    if (req.method === 'GET' && url.pathname === '/v1/flow/leases') {
      const leases = await store.listExpiredLeases(); // placeholder - list all is not yet exposed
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
          dlq_pending: (dlq || []).filter((i) => i.status === 'pending').length,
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
