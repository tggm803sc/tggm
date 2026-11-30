#!/usr/bin/env node
import { FlowStore } from './workflow-store.mjs';

const store = new FlowStore();
const INTERVAL = Math.max(1000, Number(process.env.TGG_FLOW_WORKER_INTERVAL_MS || 3000));
const ONCE = process.argv.includes('--once');
const STUCK_TASK_MS = Math.max(30000, Number(process.env.TGG_FLOW_STUCK_TASK_MS || 300000));

/*
 * TGG FLOW Worker — background task execution and retry/recovery.
 *
 * Polls for pending tasks, dispatches them to eligible agents based on
 * capabilities, recovers stuck tasks (claimed but agent disconnected),
 * and handles retry policies with exponential backoff.
 *
 * No undocumented Kilo APIs. No external execution mechanism assumed.
 * Agents pull work through the claim API; the worker coordinates dispatch
 * and recovery.
 */

async function getEligibleAgents(task) {
  const agents = await store.listAgents({ status: 'online' });
  const ref = String(task.task_reference || '').toLowerCase();
  const caps = new Set((task.metadata && task.metadata.required_capabilities || []).map(String));

  // Match by agent_type from task_reference, or by capabilities
  return agents.filter((agent) => {
    const typeMatch = agent.agent_type && ref.includes(agent.agent_type.toLowerCase());
    const capMatch = caps.size === 0 || [...caps].every((c) => (agent.capabilities || []).includes(c));
    return typeMatch || capMatch;
  });
}

async function calculateRetryDelay(task, attempt) {
  const policy = task.retry_policy || {};
  const initial = Math.max(100, Number(policy.initial_delay_ms || 1000));
  const maxDelay = Math.max(initial, Number(policy.max_delay_ms || 60000));
  const multiplier = Math.max(1, Number(policy.multiplier || 2));
  // Exponential backoff with jitter
  const delay = Math.min(maxDelay, initial * Math.pow(multiplier, attempt - 1));
  const jitter = Math.floor(Math.random() * delay * 0.2);
  return delay + jitter;
}

async function processPendingTasks() {
  const tasks = await store.listTasks({ status: 'pending', limit: 50 });
  for (const task of tasks) {
    try {
      const eligible = await getEligibleAgents(task);
      if (eligible.length === 0) {
        // No eligible agent online yet; leave pending for next cycle
        continue;
      }
      // Pick the agent with the fewest current jobs
      eligible.sort((a, b) => (a.current_jobs || 0) - (b.current_jobs || 0));
      const chosen = eligible[0];

      await store.updateTask(task.id, {
        status: 'running',
        assigned_agent: chosen.id,
        claimed_at: new Date().toISOString(),
        attempts: (task.attempts || 0) + 1,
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
  const onlineAgentIds = new Set(
    (await store.listAgents({ status: 'online' })).map((a) => a.id)
  );

  for (const task of tasks) {
    try {
      const claimedAt = task.claimed_at || task.created_at;
      if (claimedAt >= cutoff) continue;

      const agentId = task.assigned_agent;
      const agentOnline = agentId ? onlineAgentIds.has(agentId) : false;

      if (!agentOnline) {
        // Agent is disconnected; reset task to pending for redispatch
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

async function processRetryableTasks() {
  const tasks = await store.listTasks({ status: 'failed', limit: 50 });
  const now = Date.now();

  for (const task of tasks) {
    try {
      const attempts = task.attempts || 0;
      const maxAttempts = task.max_attempts || 3;
      if (attempts >= maxAttempts) continue; // Max retries exhausted

      const nextRetryAt = task.next_retry_at || task.completed_at || task.created_at;
      if (new Date(nextRetryAt).getTime() > now) continue; // Not yet time to retry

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
