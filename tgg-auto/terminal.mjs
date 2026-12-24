/**
 * TGG Auto Suite 2027 - shared status builder and mobile terminal commands.
 * Terminal commands are a fixed allowlist. No arbitrary shell exists.
 */
import * as store from './store.mjs';
import {schedulerTick, runNext, runAuto, seedDefaultPlan, setSchedulerState, getSchedulerState, emergencyStop} from './scheduler.mjs';
import {listReceipts, verifyVault} from './vault.mjs';
import {buildCapabilityRegister} from './capabilities.mjs';
import {connectStatus} from './connect.mjs';
import {githubStatus, DEFAULT_REPO} from './github.mjs';

export const TERMINAL_COMMANDS = Object.freeze([
  'help', 'status', 'tasks', 'next', 'auto', 'tick', 'evidence', 'verify',
  'capabilities', 'connectors', 'connect', 'github', 'pause', 'resume', 'seed', 'stop',
]);

export async function buildStatus({dataRoot, repoRoot, branch, env = process.env, includeItems = true} = {}) {
  const tick = await schedulerTick({dataRoot});
  const tasks = await store.listTasks({dataRoot});
  const scheduler = await getSchedulerState({dataRoot});
  const vault = await verifyVault({dataRoot});
  const capabilities = await buildCapabilityRegister({repoRoot});
  const connect = await connectStatus({env});
  const connectors = connect.ok ? connect.adapters.map((adapter) => ({id: adapter.adapter_id, status: adapter.status, online: adapter.status === 'active' || adapter.connected, connected: adapter.connected})) : [];
  return {
    ok: true,
    service: 'tgg-auto',
    owner: 'TGG',
    branch,
    scheduler: {paused: scheduler.paused === true, maxTasksPerCycle: scheduler.maxTasksPerCycle || 5},
    tasks: {
      counts: tick.counts,
      nextReady: tick.ready.map((row) => row.id),
      recovered: tick.recovered,
      items: includeItems ? tasks.map((task) => ({
        id: task.id,
        title: task.title,
        state: task.state,
        priority: task.priority,
        attempts: task.attempts,
        maxAttempts: task.maxAttempts,
        dependsOn: task.dependsOn,
        blockedReason: task.blockedReason || null,
        result: task.result ? {ok: task.result.ok === true, exitCode: task.result.exitCode, receiptId: task.result.receiptId || null, durationMs: task.result.durationMs ?? null} : null,
      })) : undefined,
    },
    evidence: {ok: vault.ok, count: vault.count, head: vault.head, issues: vault.issues},
    capabilities: {
      serviceSources: capabilities.serviceCapabilities.sourceCount,
      uniqueServiceCapabilities: capabilities.serviceCapabilities.uniqueCount,
      suiteCapabilities: capabilities.suite.capabilities.length,
      frameworkMaterialized: capabilities.framework?.materializedCount ?? null,
      frameworkTarget: capabilities.framework?.targetModuleCount ?? null,
      measured: capabilities.measured,
      note: capabilities.note,
    },
    connectors,
    writesAllowed: false,
  };
}

export async function runTerminalCommand(line, ctx) {
  const raw = String(line || '').trim();
  if (!raw) return {ok: false, error: 'empty_command', output: 'Type help to see the allowed commands.'};
  if (raw.length > 200) return {ok: true, output: 'Command too long.'};
  const [command, ...rest] = raw.split(/\s+/);
  const dataRoot = ctx.dataRoot;
  const repoRoot = ctx.repoRoot;
  const env = ctx.env || process.env;
  if (!TERMINAL_COMMANDS.includes(command)) {
    return {ok: true, output: 'unknown_command: ' + command + '\nAllowed: ' + TERMINAL_COMMANDS.join(' ')};
  }
  try {
    switch (command) {
      case 'help':
        return {ok: true, output: 'TGG Mission Control terminal\nAllowed commands:\n  help\n  status\n  tasks\n  next\n  auto [max]\n  tick\n  evidence\n  verify\n  capabilities\n  connectors\n  connect\n  github\n  pause\n  resume\n  seed\n  stop'};
      case 'status': {
        const s = await buildStatus({dataRoot, repoRoot, branch: ctx.branch, env, includeItems: false});
        return {ok: true, output: [
          'service=' + s.service + ' branch=' + s.branch,
          'scheduler=' + (s.scheduler.paused ? 'PAUSED' : 'RUNNING') + ' ready=' + s.tasks.nextReady.length + ' queued=' + s.tasks.counts.queued + ' running=' + s.tasks.counts.running + ' done=' + s.tasks.counts.done + ' failed=' + s.tasks.counts.failed + ' blocked=' + s.tasks.counts.blocked,
          'next_ready=' + (s.tasks.nextReady.join(',') || 'none'),
          'vault=' + (s.evidence.ok ? 'VERIFIED' : 'FAILED') + ' receipts=' + s.evidence.count + ' head=' + String(s.evidence.head || 'none'),
          'capabilities_sources=' + s.capabilities.serviceSources + ' unique=' + s.capabilities.uniqueServiceCapabilities + ' suite=' + s.capabilities.suiteCapabilities,
          'connectors=' + s.connectors.map((c) => c.id + ':' + (c.online ? 'online' : 'offline')).join(' '),
        ].join('\n')};
      }
      case 'tasks': {
        const tasks = await store.listTasks({dataRoot});
        const tick = await schedulerTick({dataRoot});
        const lines = tasks.map((t) => '[' + t.state + '] ' + t.id + ' priority=' + t.priority + ' attempts=' + t.attempts + '/' + t.maxAttempts + (t.dependsOn.length ? ' depends=' + t.dependsOn.join(',') : '') + (t.blockedReason ? ' reason=' + t.blockedReason : ''));
        return {ok: true, output: lines.join('\n') + '\nnext_ready=' + (tick.ready.map((r) => r.id).join(',') || 'none')};
      }
      case 'tick': {
        const tick = await schedulerTick({dataRoot});
        return {ok: true, output: JSON.stringify(tick, null, 2)};
      }
      case 'next': {
        const result = await runNext({dataRoot, repoRoot, worker: 'tgg-auto-terminal'});
        if (result.reason) return {ok: true, output: 'no_task: ' + result.reason};
        return {ok: result.ok, output: 'task=' + result.task.id + ' ok=' + result.ok + ' exit=' + result.run.exitCode + ' receipt=' + result.receipt.id + '\n' + String(result.run.stdout || '').trim().split('\n').slice(-6).join('\n')};
      }
      case 'auto': {
        const max = Number(rest[0]) || 3;
        const result = await runAuto({dataRoot, repoRoot, maxTasks: max, worker: 'tgg-auto-terminal'});
        return {ok: result.ok, output: JSON.stringify(result, null, 2)};
      }
      case 'evidence': {
        const rows = await listReceipts({dataRoot, limit: 10});
        if (!rows.length) return {ok: true, output: 'Evidence Vault is empty.'};
        return {ok: true, output: rows.map(({receipt}) => receipt ? ('#' + receipt.seq + ' ' + receipt.id + ' ' + receipt.kind + ' ' + receipt.status + ' exit=' + receipt.exitCode + ' task=' + (receipt.taskId || '-')) : 'unreadable receipt').join('\n')};
      }
      case 'verify': {
        const result = await verifyVault({dataRoot});
        return {ok: result.ok, output: 'vault=' + (result.ok ? 'VERIFIED' : 'FAILED') + ' receipts=' + result.count + ' head=' + String(result.head || 'none') + (result.issues.length ? '\nissues=' + JSON.stringify(result.issues) : '')};
      }
      case 'capabilities': {
        const report = await buildCapabilityRegister({repoRoot});
        return {ok: true, output: report.sources.map((s) => s.id + '=' + s.capabilityCount).join(' ') + '\nmeasured_entries=' + report.measured.capabilityEntries + ' unique_service_capabilities=' + report.measured.uniqueServiceCapabilities + '\nframework_materialized=' + report.framework?.materializedCount + '/' + report.framework?.targetModuleCount};
      }
      case 'connectors': {
        const result = await connectStatus({env});
        if (!result.ok) return {ok: false, output: 'TGG CONNECT: ' + result.error};
        return {ok: true, output: result.adapters.map((r) => r.adapter_id + ' ' + r.status).join('\n')};
      }
      case 'connect': {
        const result = await connectStatus({env});
        return {ok: result.ok, output: JSON.stringify(result, null, 2)};
      }
      case 'github': {
        const result = await githubStatus({repo: env.TGG_GITHUB_REPO || DEFAULT_REPO});
        return {ok: result.ok, output: JSON.stringify(result, null, 2)};
      }
      case 'pause': {
        const state = await setSchedulerState({paused: true}, {dataRoot});
        return {ok: true, output: 'scheduler_paused=' + state.paused};
      }
      case 'resume': {
        const state = await setSchedulerState({paused: false}, {dataRoot});
        return {ok: true, output: 'scheduler_paused=' + state.paused};
      }
      case 'seed': {
        const result = await seedDefaultPlan({dataRoot});
        return {ok: true, output: 'created=' + (result.created.join(',') || 'none') + ' existing=' + (result.existing.join(',') || 'none')};
      }
      case 'stop': {
        const result = await emergencyStop({dataRoot, actor: 'terminal', reason: 'emergency_stop'});
        return {ok: true, output: 'emergency_stop cancelled=' + result.cancelled.length + ' terminated=' + result.terminated.filter((row) => row.terminated).length + ' scheduler=paused'};
      }
      default:
        return {ok: true, output: 'unknown_command'};
    }
  } catch (error) {
    return {ok: false, error: String(error?.message || error), output: 'error: ' + String(error?.message || error)};
  }
}
