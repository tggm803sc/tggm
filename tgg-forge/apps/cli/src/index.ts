#!/usr/bin/env node
/**
 * TGG FORGE CLI
 */

import { createInMemoryManager, createPersistentManager } from '@tgg/sandbox-manager';
import { homedir } from 'node:os';
import path from 'node:path';
import { submitJob, executeJobs, loadTrustedProcessRunner } from '@tgg/fastlane';
import { FileReleaseStore, ReleaseGuardService } from '@tgg/release-guard';
import { createTask, claimNextSafeTask, registerAgent, FileTaskClaimStore } from '@tgg/orchestrator';

const rawArgs = process.argv.slice(2);
const memoryMode = rawArgs.includes('--memory');
const trustedConfigIndex = rawArgs.indexOf('--trusted-config');
if (trustedConfigIndex >= 0 && (!rawArgs[trustedConfigIndex + 1] || rawArgs[trustedConfigIndex + 1].startsWith('--'))) {
  throw new Error('--trusted-config requires a file path');
}
const trustedConfigPath = trustedConfigIndex >= 0 ? rawArgs[trustedConfigIndex + 1] : undefined;
const args = rawArgs.filter((arg, index) => arg !== '--memory' && !(trustedConfigIndex >= 0 && (index === trustedConfigIndex || index === trustedConfigIndex + 1)));
const command = args[0];
const forgeHome = process.env.TGG_FORGE_HOME ?? path.join(homedir(), '.tgg-forge');
const manager = memoryMode
  ? createInMemoryManager()
  : createPersistentManager(forgeHome);
const releaseGuard = new ReleaseGuardService(
  new FileReleaseStore(path.join(forgeHome, 'releases')),
);

function printHelp() {
  console.log(`
TGG FORGE CLI v0.1.0

Usage:
  tgg-forge <command> [options] [--memory]

Storage:
  Default: durable local disk at ~/.tgg-forge (or TGG_FORGE_HOME)
  --memory: use temporary in-memory sandbox storage for this process
  --trusted-config <file>: load a reviewed, owner-only Fastlane command allowlist

Commands:
  env create <name> [files-json]
  snapshot create <env-id> <name>
  snapshot restore <env-id> <snap-id>
  snapshot drift <env-id> [snap-id]
  job run <name1> <name2> ...   (requires --trusted-config; otherwise execution is refused)
  release new <project> <version> <creator>
  release approve <release-id> <approver> [reviewer|releaser|admin]
  release list [project]
  task next <repo> <capability> [task-id]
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
        if (names.length === 0) throw new Error('at least one job name is required');
        const jobs = await Promise.all(names.map((name) => submitJob(name)));
        if (!trustedConfigPath) {
          throw new Error('Fastlane runner is not configured; pass --trusted-config with a reviewed owner-only allowlist');
        }
        const runner = await loadTrustedProcessRunner(trustedConfigPath);
        const results = await executeJobs(jobs, 4, runner);
        const failed = results.filter((job) => job.status === 'failed');
        if (failed.length > 0) throw new Error(`${failed.length} Fastlane job(s) failed: ${failed.map((job) => `${job.name}: ${job.error ?? 'unknown error'}`).join('; ')}`);
        console.log(`Fastlane completed ${results.length} job(s)`);
      } else printHelp();
      break;
    }
    case 'release': {
      if (args[1] === 'new') {
        if (!args[2] || !args[3] || !args[4]) {
          throw new Error('usage: release new <project> <version> <creator>');
        }
        const release = await releaseGuard.create(args[2], args[3], args[4]);
        await releaseGuard.requestApproval(release.id, args[4]);
        console.log(`Release created and persisted: ${release.id} (${release.status})`);
      } else if (args[1] === 'approve') {
        if (!args[2] || !args[3]) {
          throw new Error('usage: release approve <release-id> <approver> [reviewer|releaser|admin]');
        }
        const role = (args[4] ?? 'reviewer') as 'reviewer' | 'releaser' | 'admin';
        if (!['reviewer', 'releaser', 'admin'].includes(role)) {
          throw new Error('role must be reviewer, releaser, or admin');
        }
        const release = await releaseGuard.approve(args[2], args[3], role, 'approved');
        console.log(`Release approval recorded: ${release.id} (${release.status})`);
      } else if (args[1] === 'list') {
        const releases = await releaseGuard.list(args[2]);
        for (const release of releases) {
          console.log(`${release.id}  ${release.project}@${release.version}  ${release.status}`);
        }
        if (releases.length === 0) console.log('No releases found');
      } else printHelp();
      break;
    }
    case 'task': {
      if (args[1] === 'next') {
        const agent = registerAgent({ id: 'kilo', role: 'engineering', capabilities: [args[3]], status: 'online' });
        const task = createTask('next-task', args[2], [args[3]]);
        if (args[4]) task.id = args[4];
        const next = await claimNextSafeTask(
          [task],
          [agent],
          new FileTaskClaimStore(path.join(forgeHome, 'task-claims')),
        );
        console.log(next ? `Claimed task: ${next.id} -> ${next.assignedTo}` : 'No safe task available (or task already claimed)');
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

main().catch((error: unknown) => {
  console.error('Error:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
