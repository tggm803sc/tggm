#!/usr/bin/env node
/**
 * TGG FORGE CLI
 */

import { createInMemoryManager, createPersistentManager } from '@tgg/sandbox-manager';
import { homedir } from 'node:os';
import path from 'node:path';
import { submitJob, executeJobs } from '@tgg/fastlane';
import { createRelease, requestApproval, approve, markDeployed } from '@tgg/release-guard';
import { createTask, nextSafeTask, registerAgent } from '@tgg/orchestrator';

const rawArgs = process.argv.slice(2);
const memoryMode = rawArgs.includes('--memory');
const args = rawArgs.filter((arg) => arg !== '--memory');
const command = args[0];
const manager = memoryMode
  ? createInMemoryManager()
  : createPersistentManager(process.env.TGG_FORGE_HOME ?? path.join(homedir(), '.tgg-forge'));

function printHelp() {
  console.log(`
TGG FORGE CLI v0.1.0

Usage:
  tgg-forge <command> [options] [--memory]

Storage:
  Default: durable local disk at ~/.tgg-forge (or TGG_FORGE_HOME)
  --memory: use temporary in-memory storage for this process

Commands:
  env create <name> [files-json]
  snapshot create <env-id> <name>
  snapshot restore <env-id> <snap-id>
  snapshot drift <env-id> [snap-id]
  job run <name1> <name2> ...
  release new <project> <version> <creator>
  release approve <release-id> <approver>
  task next <repo> <capability>
  help
`);
}

async function main() {
  switch (command) {
    case 'env': {
      if (args[1] === 'create') {
        const files = args[3] ? JSON.parse(args[3]) : {};
        const e = await manager.createEnvironment({ name: args[2], files });
        console.log(`Environment created: ${e.id}`);
      } else printHelp();
      break;
    }
    case 'snapshot': {
      const sub = args[1];
      if (sub === 'create') {
        const s = await manager.createSnapshot(args[2], args[3]);
        console.log(`Snapshot created: ${s.id} (${s.fileCount} files, ${s.checksum.slice(0, 12)}…)`);
      } else if (sub === 'restore') {
        const e = await manager.restoreSnapshot(args[2], args[3]);
        console.log(`Environment restored: ${e.id}`);
      } else if (sub === 'drift') {
        const d = await manager.detectDrift(args[2], args[3]);
        console.log(`Drift: ${d.hasDrift ? 'YES' : 'no'} (${d.changes.length} change(s))`);
      } else printHelp();
      break;
    }
    case 'job': {
      if (args[1] === 'run') {
        const names = args.slice(2);
        const jobs = await Promise.all(names.map((n) => submitJob(n)));
        const r = await executeJobs(jobs);
        console.log(`Completed ${r.length} jobs`);
      } else printHelp();
      break;
    }
    case 'release': {
      if (args[1] === 'new') {
        const r = createRelease(args[2], args[3], args[4]);
        requestApproval(r, args[4]);
        console.log(`Release created: ${r.id} (${r.status})`);
      } else printHelp();
      break;
    }
    case 'task': {
      if (args[1] === 'next') {
        const agent = registerAgent({ id: 'kilo', role: 'engineering', capabilities: [args[3]], status: 'online' });
        const t = createTask('next-task', args[2], [args[3]]);
        const next = nextSafeTask([t], [agent]);
        console.log(next ? `Next task: ${next.id}` : 'No safe task');
      } else printHelp();
      break;
    }
    case 'help':
    case undefined:
      printHelp();
      break;
    default:
      console.error(`Unknown command: ${command}`);
      printHelp();
      process.exit(1);
  }
}

main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});