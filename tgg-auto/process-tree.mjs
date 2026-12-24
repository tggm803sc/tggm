/**
 * TGG Auto Suite 2027 - owned process-tree manager.
 * Tracks every child process the runner spawns with an ownership token. On
 * Windows the tree is terminated with taskkill /PID <pid> /T /F, which kills
 * the owned child and all of its descendants (taskkill refuses to run unless
 * the entry is still owned and live). On POSIX the child starts in its own
 * process group and the group is killed. A finished entry is removed from the
 * table, so a reused PID is never terminated.
 */
import {execFile} from 'node:child_process';
import crypto from 'node:crypto';

const owned = new Map();
const HISTORY_TTL_MS = 5 * 60 * 1000;
const released = new Map();

export function processAlive(pid) {
  const value = Number(pid);
  if (!Number.isInteger(value) || value <= 0) return false;
  try {
    process.kill(value, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

export function registerOwnedProcess(child, {taskId = null, fence = null} = {}) {
  if (!child || !Number.isInteger(child.pid)) throw new Error('invalid_child_process');
  const token = 'proc-' + crypto.randomBytes(8).toString('hex');
  const entry = {
    pid: child.pid,
    token,
    taskId,
    fence,
    child,
    startedAt: new Date().toISOString(),
    exited: false,
    exitCode: null,
    exitSignal: null,
  };
  owned.set(child.pid, entry);
  const markExited = (code, signal) => {
    entry.exited = true;
    entry.exitCode = code ?? null;
    entry.exitSignal = signal ?? null;
    if (owned.get(child.pid) === entry) owned.delete(child.pid);
    released.set(child.pid, {token, releasedAt: Date.now(), taskId});
    for (const [pid, record] of released) {
      if (Date.now() - record.releasedAt > HISTORY_TTL_MS) released.delete(pid);
    }
  };
  child.once('exit', markExited);
  child.once('error', () => markExited(null, null));
  return entry;
}

export function releaseOwnedProcess(entry) {
  if (!entry) return;
  entry.exited = true;
  if (owned.get(entry.pid) === entry) owned.delete(entry.pid);
}

export function ownedProcessFor(pid) {
  const entry = owned.get(Number(pid));
  if (!entry) return null;
  if (entry.exited || entry.child.exitCode !== null || entry.child.signalCode !== null) return null;
  return entry;
}

export function ownedProcesses() {
  return [...owned.values()].map((entry) => ({pid: entry.pid, token: entry.token, taskId: entry.taskId, fence: entry.fence, startedAt: entry.startedAt}));
}

function defaultTaskkill(args) {
  return new Promise((resolve) => {
    execFile('taskkill.exe', args, {windowsHide: true, timeout: 15000}, (error, stdout, stderr) => {
      resolve({ok: !error, code: error?.code ?? 0, stdout: String(stdout || ''), stderr: String(stderr || '')});
    });
  });
}

export async function terminateOwnedTree(entry, {platform = process.platform, runTaskkill = defaultTaskkill, probe = processAlive, killImpl = process.kill} = {}) {
  if (!entry || !entry.token) return {terminated: false, reason: 'not_owned'};
  if (entry.exited || entry.child.exitCode !== null || entry.child.signalCode !== null) return {terminated: false, reason: 'already_exited', pid: entry.pid};
  if (owned.get(entry.pid) !== entry) return {terminated: false, reason: 'not_owned', pid: entry.pid};
  if (!probe(entry.pid)) return {terminated: false, reason: 'process_not_alive', pid: entry.pid};
  let method = 'posix_process_group';
  if (platform === 'win32') {
    method = 'windows_taskkill_tree';
    const result = await runTaskkill(['/PID', String(entry.pid), '/T', '/F']);
    if (!result.ok) {
      try { entry.child.kill('SIGKILL'); } catch {}
      return {terminated: true, method: 'child_kill_fallback', pid: entry.pid, detail: result.stderr || result.stdout || null};
    }
    return {terminated: true, method, pid: entry.pid};
  }
  try { killImpl(-entry.pid, 'SIGKILL'); } catch {}
  try { entry.child.kill('SIGKILL'); } catch {}
  return {terminated: true, method, pid: entry.pid};
}

/**
 * Terminate a PID only when the caller still holds the matching ownership
 * token for the live entry. After a process exits its entry is removed, so a
 * PID that was reused by the operating system is refused.
 */
export async function terminatePidIfOwned(pid, token, options = {}) {
  const entry = owned.get(Number(pid));
  if (!entry) {
    const past = released.get(Number(pid));
    return {terminated: false, reason: past ? 'process_already_exited' : 'process_not_owned', pid: Number(pid)};
  }
  if (!token || entry.token !== token) return {terminated: false, reason: 'stale_process_token', pid: Number(pid)};
  if (entry.exited || entry.child.exitCode !== null) return {terminated: false, reason: 'process_already_exited', pid: Number(pid)};
  return terminateOwnedTree(entry, options);
}

export async function terminateAllOwnedProcesses(options = {}) {
  const results = [];
  for (const entry of [...owned.values()]) {
    results.push(await terminateOwnedTree(entry, options));
  }
  return results;
}

export function resetOwnedProcessTableForTests() {
  owned.clear();
  released.clear();
}
