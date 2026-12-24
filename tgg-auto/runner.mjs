/**
 * TGG Auto Suite 2027 - allowlisted task runner.
 * No shell. Programs come from a fixed allowlist. Git/gh/PowerShell write
 * operations are denied. Children never receive suite or repository secrets.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawn} from 'node:child_process';
import {appendReceipt, prepareEvidenceFile} from './vault.mjs';
import {appendEvent, finishTask} from './store.mjs';

const ALLOWED_BASENAMES = new Set(['node', 'node.exe', 'git', 'git.exe', 'gh', 'gh.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe']);
const GIT_READ_ONLY_SUBCOMMANDS = new Set(['status', 'rev-parse', 'log', 'diff', 'show', 'ls-files', 'describe', 'merge-base']);
const GIT_BRANCH_READ_FLAGS = new Set(['--show-current', '--list', '-a', '-r', '--contains', '--merged', '--no-merged']);
const GH_READ_SUBCOMMANDS = new Set(['view', 'list', 'status', 'checks', 'diff']);
const GH_WRITE_WORDS = /\b(merge|create|delete|edit|close|reopen|comment|review|approve|push|upload|rename|transfer|dispatch|rerun|cancel|enable|disable)\b/i;
const DENY_ARGS = [
  {re: /(^|\s)--force(-with-lease)?(\s|$)/i, reason: 'force_flag_forbidden'},
  {re: /(^|\s)--hard(\s|$)/i, reason: 'hard_flag_forbidden'},
  {re: /\b(rm\s+-rf|shutdown|restart-computer|stop-computer|invoke-expression)\b/i, reason: 'destructive_command_forbidden'},
];
const SECRET_ENV = /(TOKEN|SECRET|PASSWORD|PRIVATE_KEY|API_KEY|CREDENTIAL)/i;

export function repoRootFrom(repoRoot) {
  return path.resolve(repoRoot || process.env.TGG_AUTO_REPO_ROOT || path.resolve(process.cwd()));
}

function inside(root, target) {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function resolveProgram(program) {
  const raw = String(program || '').trim();
  if (!raw) throw new Error('command_not_allowed');
  const base = path.basename(raw).toLowerCase();
  if (!ALLOWED_BASENAMES.has(base)) throw new Error('command_not_allowed:' + base);
  const hasSeparator = raw.includes('/') || raw.includes('\\');
  if (hasSeparator) {
    const resolved = path.resolve(raw);
    if (base.startsWith('node') && resolved.toLowerCase() === path.resolve(process.execPath).toLowerCase()) return process.execPath;
    throw new Error('command_not_allowed:absolute_path');
  }
  if (base === 'node' || base === 'node.exe') return process.execPath;
  return raw;
}

export function assertCommandAllowed(command = {}, {repoRoot} = {}) {
  const root = repoRootFrom(repoRoot);
  if (!command || typeof command !== 'object') throw new Error('command_not_allowed');
  const program = resolveProgram(command.program);
  const args = Array.isArray(command.args) ? command.args.map((x) => String(x)) : [];
  if (args.length > 40 || args.some((x) => x.length > 600)) throw new Error('command_args_too_long');
  const cwdRaw = typeof command.cwd === 'string' && command.cwd.trim() ? command.cwd.trim() : '.';
  const cwd = path.resolve(root, cwdRaw);
  if (!inside(root, cwd)) throw new Error('cwd_outside_repo');
  const joined = args.join(' ');
  for (const rule of DENY_ARGS) {
    if (rule.re.test(joined)) throw new Error('command_denied:' + rule.reason);
  }
  const base = path.basename(program).toLowerCase();
  if (base === 'git' || base === 'git.exe') {
    const sub = args.find((x) => !x.startsWith('-'));
    if (!sub || !GIT_READ_ONLY_SUBCOMMANDS.has(sub)) {
      if (sub === 'branch') {
        if (args.some((x) => ['-D', '-d', '-m', '-M', '--delete', '--move', '--copy', '-C'].includes(x))) throw new Error('command_denied:git_branch_write');
      } else {
        throw new Error('command_denied:git_mutation_forbidden');
      }
    }
    if (sub === 'branch' && !args.some((x) => GIT_BRANCH_READ_FLAGS.has(x))) throw new Error('command_denied:git_branch_write');
  }
  if (base === 'gh' || base === 'gh.exe') {
    const [group, action] = args.filter((x) => !x.startsWith('-'));
    if (!group) throw new Error('command_denied:gh_action_required');
    if (group === 'api') {
      if (args.some((x) => ['-X', '--method', '-f', '--field', '-F', '--raw-field', '--input'].includes(x))) throw new Error('command_denied:gh_api_write_forbidden');
      if (GH_WRITE_WORDS.test(joined)) throw new Error('command_denied:gh_write_forbidden');
    } else if (group === 'repo' || group === 'run' || group === 'pr' || group === 'search' || group === 'auth' || group === 'status' || group === 'version') {
      if (action && !GH_READ_SUBCOMMANDS.has(action)) throw new Error('command_denied:gh_command_forbidden');
      if (group === 'run' && action === 'list') { /* read-only */ }
      if (GH_WRITE_WORDS.test(joined)) throw new Error('command_denied:gh_write_forbidden');
    } else {
      throw new Error('command_denied:gh_command_forbidden');
    }
  }
  if (base.startsWith('powershell') || base === 'pwsh' || base === 'pwsh.exe') {
    if (args.some((x) => ['-Command', '-EncodedCommand', '-c', '-File'].includes(x) === false && /^-/.test(x) && !['-NoProfile', '-ExecutionPolicy', '-NonInteractive', '-File'].includes(x))) {
      throw new Error('command_denied:powershell_argument');
    }
    const fileIndex = args.findIndex((x) => x.toLowerCase() === '-file');
    if (fileIndex < 0) throw new Error('command_denied:powershell_file_only');
    const script = args[fileIndex + 1];
    if (!script || !/\.ps1$/i.test(script)) throw new Error('command_denied:powershell_file_only');
    const scriptPath = path.resolve(cwd, script);
    if (!inside(root, scriptPath)) throw new Error('command_denied:powershell_script_outside_repo');
    if (args.some((x) => /^-command$|^-encodedcommand$|^-c$/i.test(x))) throw new Error('command_denied:powershell_command_forbidden');
  }
  return {program, args, cwd};
}

export function sanitizedEnv(env = process.env, extra = {}) {
  const out = {};
  for (const [key, value] of Object.entries(env)) {
    if (SECRET_ENV.test(key)) continue;
    out[key] = value;
  }
  return {...out, ...extra, TGG_AUTO_CHILD: '1', GIT_TERMINAL_PROMPT: '0'};
}

function captureLimited(chunks, max = 262144) {
  let value = '';
  return {
    push(text) {
      value += text;
      if (value.length > max) value = value.slice(-max);
    },
    get() {
      return value;
    },
    drain() {
      chunks.push(value);
    },
  };
}

export async function runTask(task, {dataRoot, repoRoot, worker = 'tgg-auto-worker', env = process.env, spawnImpl = spawn} = {}) {
  if (!task || !task.id) throw new Error('task_required');
  const root = repoRootFrom(repoRoot);
  const command = assertCommandAllowed(task.command, {repoRoot: root});
  const runId = 'run-' + task.id + '-' + Date.now() + '-' + crypto.randomBytes(4).toString('hex');
  const startedAt = new Date().toISOString();
  const timeoutMs = Math.max(1000, Math.min(600000, Number(task.timeoutMs) || 120000));
  const childEnv = sanitizedEnv(env, {TGG_AUTO_DATA: path.resolve(dataRoot), TGG_REPO_ROOT: root});
  const result = await new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let spawnError = null;
    const stdoutChunks = [];
    const stderrChunks = [];
    let child;
    try {
      child = spawnImpl(command.program, command.args, {
        cwd: command.cwd,
        env: childEnv,
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      return resolve({exitCode: null, stdout: '', stderr: String(error?.message || error), timedOut: false, spawnError: String(error?.message || error)});
    }
    const out = captureLimited(stdoutChunks);
    const err = captureLimited(stderrChunks);
    child.stdout?.on('data', (chunk) => out.push(chunk.toString('utf8')));
    child.stderr?.on('data', (chunk) => err.push(chunk.toString('utf8')));
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill(); } catch {}
    }, timeoutMs);
    const finish = (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      out.drain();
      err.drain();
      resolve({exitCode, stdout: stdoutChunks.join(''), stderr: stderrChunks.join(''), timedOut, spawnError});
    };
    child.on('error', (error) => {
      spawnError = String(error?.message || error);
      finish(null);
    });
    child.on('close', (code, signal) => {
      finish(typeof code === 'number' ? code : (signal ? 1 : code));
    });
  });
  const finishedAt = new Date().toISOString();
  const durationMs = Math.max(0, Date.parse(finishedAt) - Date.parse(startedAt));
  const ok = result.exitCode === 0 && !result.timedOut && !result.spawnError;
  const run = {
    schema: 'tgg.auto.run.v1',
    owner: 'TGG',
    service: 'tgg-auto',
    runId,
    taskId: task.id,
    worker,
    command: {program: task.command.program, args: command.args, cwd: path.relative(root, command.cwd) || '.'},
    startedAt,
    finishedAt,
    durationMs,
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    spawnError: result.spawnError,
    ok,
    stdout: result.stdout.slice(-120000),
    stderr: result.stderr.slice(-120000),
  };
  const runFile = await prepareEvidenceFile(dataRoot, 'runs/' + runId + '.json', JSON.stringify(run, null, 2) + '\n', 'run-record');
  const stdoutFile = await prepareEvidenceFile(dataRoot, 'runs/' + runId + '.stdout.txt', result.stdout, 'stdout');
  const stderrFile = await prepareEvidenceFile(dataRoot, 'runs/' + runId + '.stderr.txt', result.stderr, 'stderr');
  const receipt = await appendReceipt({
    kind: 'task-run',
    status: ok ? 'passed' : 'failed',
    exitCode: result.exitCode === null ? 1 : result.exitCode,
    taskId: task.id,
    runId,
    summary: ok ? 'Task ' + task.id + ' finished with exit code 0.' : 'Task ' + task.id + ' failed: ' + (result.spawnError || (result.timedOut ? 'timed out after ' + timeoutMs + ' ms' : 'exit code ' + result.exitCode + '.')),
    command: {program: task.command.program, args: command.args, cwd: path.relative(root, command.cwd) || '.'},
    startedAt,
    finishedAt,
    durationMs,
    evidence: [runFile, stdoutFile, stderrFile],
  }, {dataRoot});
  const updatedTask = await finishTask(task.id, {
    state: ok ? 'done' : 'failed',
    result: {runId, receiptId: receipt.id, ok, exitCode: result.exitCode, timedOut: result.timedOut, durationMs, startedAt, finishedAt, spawnError: result.spawnError || null},
  }, {dataRoot});
  await appendEvent({dataRoot, type: 'task_run_recorded', taskId: task.id, detail: {runId, receiptId: receipt.id, ok}});
  return {ok, task: updatedTask, run, receipt};
}
