/**
 * TGG Auto Suite 2027 - persistent task scheduler and Auto Next dispatcher.
 */
import * as store from './store.mjs';
import {DEFAULT_TASKS} from './plan.mjs';
import {runTask} from './runner.mjs';
import {terminateAllOwnedProcesses} from './process-tree.mjs';

export async function seedDefaultPlan({dataRoot, repoRoot} = {}) {
  const created = [];
  const existing = [];
  for (const task of DEFAULT_TASKS) {
    const found = await store.getTask(task.id, {dataRoot}).catch(() => null);
    if (found) {
      existing.push(task.id);
      continue;
    }
    await store.createTask({...task, createdBy: 'tgg-auto-seed'}, {dataRoot, repoRoot});
    created.push(task.id);
  }
  const tasks = await store.listTasks({dataRoot});
  store.validateGraph(tasks);
  return {created, existing};
}

export async function schedulerTick({dataRoot, now = Date.now()} = {}) {
  const recovered = await store.recoverStaleLeases({dataRoot, now});
  await store.refreshDerivedStates({dataRoot});
  const state = await store.getSchedulerState({dataRoot});
  const tasks = await store.listTasks({dataRoot});
  const ready = await store.nextReadyTasks({dataRoot, now});
  return {
    ok: true,
    paused: Boolean(state.paused),
    counts: store.countTasks(tasks),
    ready: ready.map((task) => ({id: task.id, priority: task.priority, dependsOn: task.dependsOn})),
    recovered: recovered.map((task) => task.id),
  };
}

export async function runNext({dataRoot, repoRoot, worker = 'tgg-auto-worker', now = Date.now(), leaseMs} = {}) {
  const state = await store.getSchedulerState({dataRoot});
  if (state.paused) return {ok: false, reason: 'scheduler_paused'};
  const effectiveLease = Number(leaseMs) || Number(process.env.TGG_AUTO_LEASE_MS) || 10 * 60 * 1000;
  const task = await store.claimNext({dataRoot, worker, now, leaseMs: effectiveLease});
  if (!task) return {ok: false, reason: 'no_ready_tasks'};
  return runTask(task, {dataRoot, repoRoot, worker, leaseMs: effectiveLease});
}

/**
 * Emergency stop: pause the scheduler, cancel queued and running tasks in one
 * transaction (which fences every running worker), then terminate every owned
 * process tree in this process.
 */
export async function emergencyStop({dataRoot, actor = 'operator', reason = 'emergency_stop'} = {}) {
  const stop = await store.emergencyStop({dataRoot, actor, reason});
  const terminated = await terminateAllOwnedProcesses().catch(() => []);
  return {...stop, terminated};
}

export async function runAuto({dataRoot, repoRoot, maxTasks = 5, stopOnFailure = true, worker = 'tgg-auto-worker', leaseMs} = {}) {
  const cap = Math.max(1, Math.min(25, Number(maxTasks) || 5));
  const ran = [];
  let stopReason = 'max_tasks_reached';
  for (let index = 0; index < cap; index += 1) {
    const result = await runNext({dataRoot, repoRoot, worker, leaseMs});
    if (!result.ok && result.reason) {
      stopReason = result.reason;
      break;
    }
    ran.push({
      taskId: result.task.id,
      ok: result.ok,
      exitCode: result.run.exitCode,
      runId: result.run.runId,
      receiptId: result.receipt.id,
    });
    if (!result.ok && stopOnFailure) {
      stopReason = 'task_failed';
      break;
    }
    if (index === cap - 1) stopReason = 'max_tasks_reached';
  }
  return {ok: ran.length > 0 && ran.every((row) => row.ok), ran, stopReason};
}

export async function retryTask(id, {dataRoot} = {}) {
  return store.retryTask(id, {dataRoot});
}

export async function cancelTask(id, {dataRoot} = {}) {
  return store.cancelTask(id, {dataRoot});
}

export async function createTask(input, {dataRoot, repoRoot} = {}) {
  return store.createTask(input, {dataRoot, repoRoot});
}

export async function listTasks(options = {}) {
  return store.listTasks(options);
}

export async function getTask(id, {dataRoot} = {}) {
  return store.getTask(id, {dataRoot});
}

export async function setSchedulerState(patch, {dataRoot} = {}) {
  return store.setSchedulerState(patch, {dataRoot});
}

export async function getSchedulerState({dataRoot} = {}) {
  return store.getSchedulerState({dataRoot});
}
