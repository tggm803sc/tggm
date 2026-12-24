/**
 * TGG Auto Suite 2027 - registered task runner.
 * The runner resolves a registered definition, spawns it without a shell,
 * tracks it in the owned process table, renews its lease while it runs,
 * watches for fencing or emergency stop, and terminates the whole owned
 * process tree on timeout or loss of ownership.
 */
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {appendReceipt, prepareEvidenceFile} from './vault.mjs';
import {appendEvent, finishTask, getTask, renewLease} from './store.mjs';
import {resolveTaskDefinition} from './registry.mjs';
import {assertCommandAllowed, sanitizedEnv, repoRootFrom} from './command-policy.mjs';
import {registerOwnedProcess, releaseOwnedProcess, terminateOwnedTree} from './process-tree.mjs';

export {assertCommandAllowed, sanitizedEnv, repoRootFrom} from './command-policy.mjs';
export {resolveTaskDefinition, listTaskDefinitions} from './registry.mjs';

function captureLimited(max = 262144) {
  let value = '';
  return {
    push(text) {
      value += text;
      if (value.length > max) value = value.slice(-max);
    },
    get() {
      return value;
    },
    drain(chunks) {
      chunks.push(value);
    },
  };
}

export async function runTask(task, {
  dataRoot,
  repoRoot,
  worker,
  env = process.env,
  spawnImpl = spawn,
  leaseMs = 10 * 60 * 1000,
  monitorMs = 120,
  onSpawn = null,
} = {}) {
  if (!task || !task.id) throw new Error('task_required');
  if (!task.definitionId) throw new Error('task_definition_required');
  const root = repoRootFrom(repoRoot);
  // Always resolve the command from the registry, never from stored or caller args.
  const resolved = resolveTaskDefinition(task.definitionId, task.params || {}, {repoRoot: root});
  const command = assertCommandAllowed(resolved.command, {repoRoot: root});
  const ownerWorker = worker || task.lease?.worker || 'tgg-auto-worker';
  const leaseId = task.lease?.leaseId || null;
  const fence = Number(task.fence ?? task.lease?.fence ?? 0);
  const runId = 'run-' + task.id + '-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
  const startedAt = new Date().toISOString();
  const timeoutMs = Math.max(1000, Math.min(600000, Number(task.timeoutMs) || resolved.timeoutMs || 120000));
  const childEnv = sanitizedEnv(env, {
    ...resolved.envParams,
    TGG_AUTO_DATA: path.resolve(dataRoot),
    TGG_REPO_ROOT: root,
    TGG_TASK_ID: String(task.id),
    TGG_TASK_FENCE: String(fence),
  });

  const result = await new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let cancelled = false;
    let ownershipLost = false;
    let spawnError = null;
    let terminated = null;
    let termination = null;
    const stdoutChunks = [];
    const stderrChunks = [];
    let child;
    let entry = null;
    let monitorTimer = null;
    let renewTimer = null;
    let renewInFlight = false;

    const terminate = (reason) => {
      if (termination) return termination;
      if (!entry || child?.exitCode !== null) return Promise.resolve({terminated: false, reason: 'already_exited'});
      termination = terminateOwnedTree(entry)
        .catch((error) => ({terminated: false, reason: String(error?.message || error)}))
        .then((outcome) => {
          terminated = {reason, ...outcome};
          return outcome;
        });
      return termination;
    };

    const stopWatchers = () => {
      if (monitorTimer) clearInterval(monitorTimer);
      if (renewTimer) clearInterval(renewTimer);
      monitorTimer = null;
      renewTimer = null;
    };

    try {
      child = spawnImpl(command.program, command.args, {
        cwd: command.cwd,
        env: childEnv,
        shell: false,
        windowsHide: true,
        detached: process.platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      return resolve({exitCode: null, stdout: '', stderr: String(error?.message || error), timedOut: false, spawnError: String(error?.message || error), terminated: null, cancelled: false, ownershipLost: false});
    }
    entry = registerOwnedProcess(child, {taskId: task.id, fence});
    if (onSpawn) {
      try { onSpawn({pid: child.pid, token: entry.token, taskId: task.id, fence}); } catch {}
    }
    const out = captureLimited();
    const err = captureLimited();
    child.stdout?.on('data', (chunk) => out.push(chunk.toString('utf8')));
    child.stderr?.on('data', (chunk) => err.push(chunk.toString('utf8')));

    const timeoutTimer = setTimeout(() => {
      timedOut = true;
      terminate('timeout').catch(() => {});
    }, timeoutMs);

    if (leaseId) {
      const renewEvery = Math.max(250, Math.min(5000, Math.floor(leaseMs / 3)));
      renewTimer = setInterval(async () => {
        if (renewInFlight || settled) return;
        renewInFlight = true;
        try {
          await renewLease(task.id, {dataRoot, worker: ownerWorker, leaseId, fence, leaseMs});
        } catch (error) {
          if (!settled) {
            ownershipLost = true;
            await terminate('lease_renewal_failed:' + String(error?.message || error));
          }
        } finally {
          renewInFlight = false;
        }
      }, renewEvery);
      monitorTimer = setInterval(async () => {
        if (settled) return;
        try {
          const current = await getTask(task.id, {dataRoot});
          if (current.state !== 'running' || Number(current.fence) !== fence) {
            cancelled = current.state === 'cancelled';
            ownershipLost = true;
            await terminate(current.state === 'cancelled' ? 'emergency_stop' : 'fenced');
          }
        } catch {}
      }, Math.max(50, monitorMs));
    }

    const finish = (exitCode, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      stopWatchers();
      out.drain(stdoutChunks);
      err.drain(stderrChunks);
      releaseOwnedProcess(entry);
      const build = () => ({
        exitCode,
        stdout: stdoutChunks.join(''),
        stderr: stderrChunks.join(''),
        timedOut,
        spawnError,
        terminated,
        cancelled,
        ownershipLost,
        pid: child?.pid ?? null,
        signal: signal ?? null,
      });
      // If a tree kill is in flight, resolve only after it records its outcome.
      // The child 'close' event can arrive before taskkill finishes.
      if (termination) termination.finally(() => resolve(build()));
      else resolve(build());
    };
    child.on('error', (error) => {
      spawnError = String(error?.message || error);
      finish(null, null);
    });
    child.on('close', (code, signal) => {
      finish(typeof code === 'number' ? code : (signal ? 1 : code), signal);
    });
  });

  const finishedAt = new Date().toISOString();
  const durationMs = Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt));
  const ok = result.exitCode === 0 && !result.timedOut && !result.spawnError && !result.cancelled && !result.ownershipLost;
  const run = {
    schema: 'tgg.auto.run.v1',
    owner: 'TGG',
    service: 'tgg-auto',
    runId,
    taskId: task.id,
    worker: ownerWorker,
    definitionId: resolved.definitionId,
    params: resolved.params,
    command: {program: path.basename(command.program), args: command.args, cwd: path.relative(root, command.cwd) || '.'},
    fence,
    leaseId,
    startedAt,
    finishedAt,
    durationMs,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    cancelled: result.cancelled === true,
    ownershipLost: result.ownershipLost === true,
    terminated: result.terminated || null,
    spawnError: result.spawnError,
    ok,
    stdout: result.stdout.slice(-120000),
    stderr: result.stderr.slice(-120000),
  };
  const runFile = await prepareEvidenceFile(dataRoot, 'runs/' + runId + '.json', JSON.stringify(run, null, 2) + '\n', 'run-record');
  const stdoutFile = await prepareEvidenceFile(dataRoot, 'runs/' + runId + '.stdout.txt', result.stdout, 'stdout');
  const stderrFile = await prepareEvidenceFile(dataRoot, 'runs/' + runId + '.stderr.txt', result.stderr, 'stderr');
  const receiptExit = result.exitCode === null ? 1 : (ok ? 0 : (result.exitCode === 0 ? 1 : result.exitCode));
  const receipt = await appendReceipt({
    kind: 'task-run',
    status: ok ? 'passed' : 'failed',
    exitCode: receiptExit,
    taskId: task.id,
    runId,
    summary: ok
      ? 'Task ' + task.id + ' finished with exit code 0.'
      : 'Task ' + task.id + ' failed: ' + (result.spawnError
        || (result.cancelled ? 'emergency stop'
          : result.ownershipLost ? 'ownership lost'
            : result.timedOut ? 'timed out after ' + timeoutMs + ' ms'
              : 'exit code ' + result.exitCode + '.')),
    command: {program: path.basename(command.program), args: command.args, cwd: path.relative(root, command.cwd) || '.'},
    startedAt,
    finishedAt,
    durationMs,
    evidence: [runFile, stdoutFile, stderrFile],
  }, {dataRoot});

  const resultSummary = {
    runId,
    receiptId: receipt.id,
    ok,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    cancelled: result.cancelled === true,
    ownershipLost: result.ownershipLost === true,
    fenced: false,
    durationMs,
    startedAt,
    finishedAt,
    spawnError: result.spawnError || null,
  };
  let updatedTask;
  let fenced = false;
  if (result.cancelled || result.ownershipLost) {
    fenced = true;
    resultSummary.fenced = true;
    updatedTask = await getTask(task.id, {dataRoot});
    await appendEvent({dataRoot, type: 'task_fenced_result_discarded', taskId: task.id, detail: {worker: ownerWorker, fence, leaseId}});
  } else {
    try {
      updatedTask = await finishTask(task.id, {
        state: ok ? 'done' : 'failed',
        result: resultSummary,
      }, {dataRoot, worker: ownerWorker, leaseId, fence});
    } catch (error) {
      const message = String(error?.message || error);
      if (/fencing_token_mismatch|task_not_running|task_cancelled/.test(message)) {
        fenced = true;
        resultSummary.fenced = true;
        updatedTask = await getTask(task.id, {dataRoot});
        await appendEvent({dataRoot, type: 'task_fenced_result_discarded', taskId: task.id, detail: {worker: ownerWorker, fence, leaseId, error: message}});
      } else {
        throw error;
      }
    }
  }
  await appendEvent({dataRoot, type: 'task_run_recorded', taskId: task.id, detail: {runId, receiptId: receipt.id, ok, fenced}});
  return {ok: ok && !fenced, task: updatedTask, run, receipt, fenced};
}
