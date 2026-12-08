#!/usr/bin/env node
import { FlowStore } from './workflow-store.mjs';

const store = new FlowStore();
const INTERVAL = Math.max(1000, Number(process.env.TGG_FLOW_WORKER_INTERVAL_MS || 3000));
const ONCE = process.argv.includes('--once');
const STUCK_TASK_MS = Math.max(30000, Number(process.env.TGG_FLOW_STUCK_TASK_MS || 300000));
const LEASE_EXPIRY_MS = Math.max(5000, Number(process.env.TGG_FLOW_LEASE_EXPIRY_MS || 300000));
const MAX_ATTEMPTS_DEFAULT = 3;

/*
 * TGG FLOW Worker — background task execution and retry/recovery.
 *
 * Phase 4 additions:
 * - Dependency-aware scheduling: only schedule tasks whose deps are complete.
 * - Lease expiry recovery: recover tasks whose agent lease has expired.
 * - DLQ handling: move exhausted-retries tasks to the dead-letter queue.
 * - Idempotency key check: skip dispatch if a key was already processed.
 * - Permission check: only assign tasks to agents with execute permission.
 *
 * Agents pull work through the claim API; the worker coordinates dispatch
 * and recovery. No undocumented Kilo APIs. No external execution mechanism.
 */

async function getEligibleAgents(task) {
  const agents = await store.listAgents({ status: 'online' });
  const required = task.metadata?.required_capabilities ?? [];
  if (!Array.isArray(required) || required.some((capability) => typeof capability !== 'string' || !capability)) {
    throw new Error('invalid_required_capabilities');
  }

  const eligible = [];
  const resource = task.project_id ? `tgg-world:${task.project_id}` : (task.execution_id || 'tgg-flow:global');
  for (const agent of agents) {
    if (task.assigned_agent && task.assigned_agent !== agent.id) continue;
    const capabilities = new Set(Array.isArray(agent.capabilities) ? agent.capabilities : []);
    if (!required.every((capability) => capabilities.has(capability))) continue;
    // Online status alone is not proof of life; stale heartbeats are excluded.
    const liveness = await store.verifyHolderLiveness(agent.id);
    if (liveness.status !== 'live') continue;

    // Permission must be checked against the same project resource enforced
    // by createTask/updateTask/claimTask, not the unrelated execution ID.
    const perm = await store.checkPermission(agent.id, resource, 'execute');
    if (!perm.allowed) continue;

    eligible.push(agent);
  }
  return eligible;
}

async function calculateRetryDelay(task, attempt) {
  const policy = task.retry_policy || {};
  const initial = Math.max(100, Number(policy.initial_delay_ms || 1000));
  const maxDelay = Math.max(initial, Number(policy.max_delay_ms || 60000));
  const multiplier = Math.max(1, Number(policy.multiplier || 2));
  const delay = Math.min(maxDelay, initial * Math.pow(multiplier, attempt - 1));
  const jitter = Math.floor(Math.random() * delay * 0.2);
  return delay + jitter;
}

function currentJobCount(agent) {
  const jobs = agent.current_jobs;
  if (Array.isArray(jobs)) return jobs.length;
  return Number.isSafeInteger(jobs) && jobs >= 0 ? jobs : 0;
}

async function processPendingTasks() {
  const assignedThisCycle = new Map();
  const workload = (agent) => currentJobCount(agent) + (assignedThisCycle.get(agent.id) || 0);
  const tasks = await store.listTasks({ status: 'pending', limit: 50 });
  for (const task of tasks) {
    try {
      if (task.next_retry_at && Date.parse(task.next_retry_at) > Date.now()) continue;

      // Keep the dispatch receipt scoped to an attempt so retries can run.
      const attempt = (task.attempts || 0) + 1;
      const idemKey = 'tgg-flow:dispatch:' + task.id + ':' + attempt;
      const idem = await store.checkIdempotencyKey(idemKey);
      if (idem.seen) continue;

      // Dependency-aware scheduling: only schedule if all deps are complete
      const depCheck = await store.checkDependenciesSatisfied(task);
      if (!depCheck.satisfied) continue;

      const eligible = await getEligibleAgents(task);
      if (eligible.length === 0) continue;

      eligible.sort((a, b) => workload(a) - workload(b));
      const chosen = eligible[0];

      await store.claimTask(task.id, chosen.id);
      assignedThisCycle.set(chosen.id, (assignedThisCycle.get(chosen.id) || 0) + 1);

      await store.recordIdempotencyKey({
        key: idemKey,
        execution_id: task.execution_id,
        task_id: task.id,
        agent_id: chosen.id,
        status: 'dispatched',
        result: { agent_id: chosen.id, dispatched_at: new Date().toISOString() },
      });

      await store.recordEvent({
        type: 'task-dispatched',
        execution_id: task.execution_id,
        task_id: task.id,
        agent_id: chosen.id,
        title: 'Task dispatched: ' + task.task_name,
        status: 'saved',
        payload: {
          agent_id: chosen.id,
          agent_type: chosen.agent_type,
          task_type: task.task_type,
          task_reference: task.task_reference,
        },
      });

      console.log(JSON.stringify({
        ok: true,
        service: 'tgg-flow-worker',
        action: 'task-dispatched',
        task_id: task.id,
        task_name: task.task_name,
        agent_id: chosen.id,
        agent_type: chosen.agent_type,
      }));
    } catch (error) {
      console.error(JSON.stringify({
        ok: false,
        service: 'tgg-flow-worker',
        action: 'task-dispatch',
        task_id: task.id,
        error: String(error?.message || error),
      }));
    }
  }
}

async function processStuckTasks() {
  const cutoff = new Date(Date.now() - STUCK_TASK_MS).toISOString();
  const tasks = await store.listTasks({ status: 'running', limit: 100 });

  for (const task of tasks) {
    try {
      const claimedAt = task.claimed_at || task.created_at;
      if (claimedAt >= cutoff) continue;

      const agentId = task.assigned_agent;
      // F13: "online" is not proof of life. Agents can remain marked online
      // after their heartbeat stops; use the same heartbeat-aware liveness
      // check as lock/lease recovery and fail closed for unknown holders.
      const liveness = agentId
        ? await store.verifyHolderLiveness(agentId)
        : { status: 'dead', reason: 'no_assigned_agent' };

      if (liveness.status === 'dead' || (liveness.status === 'unknown' && liveness.reason === 'agent_not_registered')) {
        await store.updateTask(task.id, {
          status: 'pending',
          assigned_agent: null,
          claimed_at: null,
        });

        await store.recordEvent({
          type: 'task-recovered',
          execution_id: task.execution_id,
          task_id: task.id,
          agent_id: agentId,
          title: 'Task recovered from disconnected agent',
          status: 'saved',
          payload: { previous_agent: agentId, reason: 'agent_disconnected' },
        });

        console.log(JSON.stringify({
          ok: true,
          service: 'tgg-flow-worker',
          action: 'task-recovered',
          task_id: task.id,
          task_name: task.task_name,
          previous_agent: agentId,
        }));
      }
    } catch (error) {
      console.error(JSON.stringify({
        ok: false,
        service: 'tgg-flow-worker',
        action: 'task-recovery',
        task_id: task.id,
        error: String(error?.message || error),
      }));
    }
  }
}

async function processLeaseExpiry() {
  const expired = await store.listExpiredLeases();
  for (const lease of expired) {
    try {
      // If the lease was for a task, release it back to pending
      if (lease.task_id) {
        const task = await store.getTask(lease.task_id);
        if (task && task.status === 'running' && task.assigned_agent === lease.agent_id) {
          await store.updateTask(task.id, {
            status: 'pending',
            assigned_agent: null,
            claimed_at: null,
          });
          await store.recordEvent({
            type: 'task-lease-expired',
            execution_id: task.execution_id,
            task_id: task.id,
            agent_id: lease.agent_id,
            title: 'Task lease expired: ' + lease.resource,
            status: 'saved',
            payload: { resource: lease.resource, previous_agent: lease.agent_id },
          });
          console.log(JSON.stringify({
            ok: true,
            service: 'tgg-flow-worker',
            action: 'task-lease-expired',
            task_id: task.id,
            resource: lease.resource,
          }));
        }
      }

      // Release the expired lease
      await store.releaseLease(lease.resource, lease.agent_id);
    } catch (error) {
      console.error(JSON.stringify({
        ok: false,
        service: 'tgg-flow-worker',
        action: 'lease-expiry-recovery',
        resource: lease.resource,
        error: String(error?.message || error),
      }));
    }
  }
}

async function processRetryableTasks() {
  const tasks = await store.listTasks({ status: 'failed', limit: 50 });
  const now = Date.now();

  for (const task of tasks) {
    try {
      const attempts = task.attempts || 0;
      const maxAttempts = task.max_attempts || MAX_ATTEMPTS_DEFAULT;

      if (attempts >= maxAttempts) {
        // Max retries exhausted: move to dead-letter queue
        const alreadyInDLQ = await store.listDLQ({ task_id: task.id, status: 'queued' });
        if (alreadyInDLQ.length === 0) {
          await store.enqueueDLQ({
            id: 'tgg-flow-dlq-task-' + task.id,
            type: 'task',
            task_id: task.id,
            execution_id: task.execution_id,
            agent_id: task.assigned_agent || null,
            project_id: task.project_id || null,
            reason: 'exhausted_retries',
            error: task.error || null,
            attempts,
            max_attempts: maxAttempts,
            payload: { task_name: task.task_name, task_type: task.task_type },
          });

          await store.recordEvent({
            type: 'task-dead-lettered',
            execution_id: task.execution_id,
            task_id: task.id,
            agent_id: task.assigned_agent || null,
            title: 'Task dead-lettered: ' + task.task_name,
            status: 'saved',
            payload: { task_id: task.id, attempts, max_attempts, error: task.error },
          });

          console.log(JSON.stringify({
            ok: true,
            service: 'tgg-flow-worker',
            action: 'task-dead-lettered',
            task_id: task.id,
            task_name: task.task_name,
            attempts,
            max_attempts,
          }));
        }
        continue;
      }

      const nextRetryAt = task.next_retry_at || task.completed_at || task.created_at;
      if (new Date(nextRetryAt).getTime() > now) continue;

      const delay = await calculateRetryDelay(task, attempts);
      const nextRetry = new Date(now + delay).toISOString();

      await store.updateTask(task.id, {
        status: 'pending',
        assigned_agent: null,
        claimed_at: null,
        next_retry_at: nextRetry,
        error: task.error || null,
      });

      await store.recordEvent({
        type: 'task-retry-scheduled',
        execution_id: task.execution_id,
        task_id: task.id,
        agent_id: task.assigned_agent || null,
        title: 'Task retry scheduled: ' + task.task_name,
        status: 'saved',
        payload: {
          attempt: attempts + 1,
          max_attempts: maxAttempts,
          retry_delay_ms: delay,
          next_retry_at: nextRetry,
          error: task.error,
        },
      });

      console.log(JSON.stringify({
        ok: true,
        service: 'tgg-flow-worker',
        action: 'task-retry-scheduled',
        task_id: task.id,
        task_name: task.task_name,
        attempt: attempts + 1,
        max_attempts,
        retry_delay_ms: delay,
      }));
    } catch (error) {
      console.error(JSON.stringify({
        ok: false,
        service: 'tgg-flow-worker',
        action: 'task-retry',
        task_id: task.id,
        error: String(error?.message || error),
      }));
    }
  }
}

async function cycle() {
  try {
    await store.init();
    await processPendingTasks();
    await processStuckTasks();
    await processLeaseExpiry();
    await processRetryableTasks();
    console.log(JSON.stringify({
      ok: true,
      service: 'tgg-flow-worker',
      cycle_completed_at: new Date().toISOString(),
    }));
    return true;
  } catch (error) {
    console.error(JSON.stringify({
      ok: false,
      service: 'tgg-flow-worker',
      cycle_error: String(error?.message || error),
    }));
    return false;
  }
}

if (ONCE) {
  const ok = await cycle();
  process.exitCode = ok ? 0 : 1;
} else {
  (async () => {
    while (true) {
      await cycle().catch((error) => {
        console.error(JSON.stringify({
          ok: false,
          service: 'tgg-flow-worker',
          error: String(error?.message || error),
        }));
      });
      await new Promise((resolve) => setTimeout(resolve, INTERVAL));
    }
  })();
}