#!/usr/bin/env node
/**
 * TGG Auto Suite 2027 CLI. Zero dependencies. All data stays in TGG_AUTO_DATA.
 */
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import * as store from './store.mjs';
import {seedDefaultPlan, schedulerTick, runNext, runAuto, setSchedulerState} from './scheduler.mjs';
import {listReceipts, verifyVault} from './vault.mjs';
import {buildCapabilityRegister} from './capabilities.mjs';
import {connectStatus, connectorStatus} from './connect.mjs';
import {githubStatus, branchOwnershipReport, DEFAULT_REPO} from './github.mjs';
import {buildStatus} from './terminal.mjs';
import {loadOwnership} from './ownership.mjs';
import {emergencyStop} from './scheduler.mjs';
import {listTaskDefinitions} from './registry.mjs';
import {migrateFromJson, databaseStatus} from './store.mjs';
import {snapshotAutoDb, restoreAutoDbSnapshot} from './db.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(HERE, '..');

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(token);
    }
  }
  return {flags, positional};
}

function print(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

export async function main(argv = process.argv.slice(2)) {
  const {flags, positional} = parseFlags(argv);
  const command = positional[0] || 'help';
  if (flags.data) process.env.TGG_AUTO_DATA = String(flags.data);
  const dataRoot = store.resolveDataRoot(flags.data || process.env.TGG_AUTO_DATA);
  const repoRoot = path.resolve(String(flags.root || process.env.TGG_AUTO_REPO_ROOT || DEFAULT_ROOT));
  const env = process.env;
  const registry = loadOwnership();
  const branch = String(flags.branch || env.TGG_AUTO_BRANCH || registry.writerBranch);
  const ctx = {dataRoot, repoRoot, branch, env};

  switch (command) {
    case 'help':
      print({ok: true, service: 'tgg-auto', commands: ['seed', 'status', 'tasks', 'tick', 'next', 'auto', 'verify', 'evidence', 'capabilities', 'connectors', 'connect', 'github', 'branches', 'pause', 'resume', 'stop', 'definitions', 'migrate', 'rollback', 'db', 'report', 'browser'], flags: ['--data <dir>', '--root <repo>', '--max <n>', '--backup <file>']});
      return 0;
    case 'seed': print({ok: true, ...(await seedDefaultPlan({dataRoot, repoRoot}))}); return 0;
    case 'definitions': print({ok: true, definitions: listTaskDefinitions()}); return 0;
    case 'db': print({ok: true, database: databaseStatus({dataRoot})}); return 0;
    case 'migrate': {
      const result = await migrateFromJson({dataRoot});
      print(result);
      return result.ok ? 0 : 1;
    }
    case 'rollback': {
      if (!flags.backup) {
        print({ok: false, error: 'backup_required'});
        return 2;
      }
      const result = restoreAutoDbSnapshot(dataRoot, String(flags.backup));
      print(result);
      return 0;
    }
    case 'stop': {
      const result = await emergencyStop({dataRoot, actor: 'cli', reason: 'emergency_stop'});
      print(result);
      return 0;
    }
    case 'status': print(await buildStatus(ctx)); return 0;
    case 'tasks': {
      const tasks = await store.listTasks({dataRoot});
      const tick = await schedulerTick({dataRoot});
      print({ok: true, counts: tick.counts, nextReady: tick.ready.map((r) => r.id), tasks: tasks.map((t) => ({id: t.id, state: t.state, priority: t.priority, attempts: t.attempts, maxAttempts: t.maxAttempts, dependsOn: t.dependsOn, blockedReason: t.blockedReason || null, result: t.result || null}))});
      return 0;
    }
    case 'tick': print(await schedulerTick({dataRoot})); return 0;
    case 'next': {
      const result = await runNext({dataRoot, repoRoot, worker: 'tgg-auto-cli'});
      if (result.reason) { print({ok: false, reason: result.reason}); return 0; }
      print({ok: result.ok, taskId: result.task.id, exitCode: result.run.exitCode, runId: result.run.runId, receiptId: result.receipt.id, receiptSeq: result.receipt.seq, stdoutTail: String(result.run.stdout || '').slice(-2000), stderrTail: String(result.run.stderr || '').slice(-2000)});
      return result.ok ? 0 : 1;
    }
    case 'auto': {
      const result = await runAuto({dataRoot, repoRoot, maxTasks: Number(flags.max) || 3, worker: 'tgg-auto-cli'});
      print(result);
      return result.ran.some((r) => !r.ok) ? 1 : 0;
    }
    case 'verify': {
      const result = await verifyVault({dataRoot});
      print(result);
      return result.ok ? 0 : 1;
    }
    case 'evidence': print({ok: true, receipts: (await listReceipts({dataRoot, limit: Number(flags.limit) || 100})).map(({receipt}) => receipt).filter(Boolean)}); return 0;
    case 'capabilities': print(await buildCapabilityRegister({repoRoot})); return 0;
    case 'connectors': {
      const result = await connectorStatus({env});
      print(result);
      return result.ok ? 0 : 1;
    }
    case 'connect': {
      const result = await connectStatus({env});
      print(result);
      return result.ok ? 0 : 1;
    }
    case 'github': {
      const result = await githubStatus({repo: env.TGG_GITHUB_REPO || DEFAULT_REPO});
      print(result);
      return result.ok ? 0 : 1;
    }
    case 'branches': {
      const result = await branchOwnershipReport({repo: env.TGG_GITHUB_REPO || DEFAULT_REPO});
      print(result);
      return result.ok ? 0 : 1;
    }
    case 'pause': print({ok: true, scheduler: await setSchedulerState({paused: true}, {dataRoot})}); return 0;
    case 'resume': print({ok: true, scheduler: await setSchedulerState({paused: false}, {dataRoot})}); return 0;
    case 'report': {
      const status = await buildStatus(ctx);
      const report = {
        ok: status.evidence.ok === true,
        schema: 'tgg.auto.report.v1',
        branch,
        generatedAt: new Date().toISOString(),
        scheduler: status.scheduler,
        tasks: status.tasks.counts,
        nextReady: status.tasks.nextReady,
        evidence: status.evidence,
        capabilities: status.capabilities,
        connectors: status.connectors.map((c) => ({id: c.id, online: c.online, status: c.status})),
        connectSource: 'tgg-connect',
        productionMerge: 'NOT_ALLOWED',
      };
      print(report);
      return report.ok ? 0 : 1;
    }
    case 'browser': {
      const result = spawnSync(process.execPath, [path.join(HERE, 'test', 'browser-smoke.mjs')], {cwd: repoRoot, stdio: 'inherit', env: {...process.env, TGG_AUTO_DATA: dataRoot}, windowsHide: true});
      return result.status ?? 1;
    }
    default:
      print({ok: false, error: 'unknown_command', command});
      return 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }).catch((error) => {
    print({ok: false, error: String(error?.message || error)});
    process.exitCode = 1;
  });
}
