import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as store from '../store.mjs';
import {assertCommandAllowed, runTask} from '../runner.mjs';
import {verifyVault} from '../vault.mjs';

async function tempRoot() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-runner-'));
}

test('command allowlist permits node and blocks shell, arbitrary exes and write commands', () => {
  const repoRoot = process.cwd();
  const allowed = assertCommandAllowed({program: 'node', args: ['-e', "console.log('ok')"], cwd: '.'}, {repoRoot});
  assert.equal(allowed.program, process.execPath);
  assert.equal(allowed.args[0], '-e');
  const allowedGit = assertCommandAllowed({program: 'git', args: ['status', '--short'], cwd: '.'}, {repoRoot});
  assert.equal(allowedGit.args[0], 'status');
  assert.throws(() => assertCommandAllowed({program: 'bash', args: ['-c', 'echo hi']}, {repoRoot}), /command_not_allowed/);
  assert.throws(() => assertCommandAllowed({program: 'cmd.exe', args: ['/c', 'dir']}, {repoRoot}), /command_not_allowed/);
  assert.throws(() => assertCommandAllowed({program: process.platform === 'win32' ? 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe' : '/bin/sh', args: []}, {repoRoot}), /command_not_allowed/);
  assert.throws(() => assertCommandAllowed({program: 'git', args: ['push', 'origin', 'main']}, {repoRoot}), /command_denied:git_mutation_forbidden/);
  assert.throws(() => assertCommandAllowed({program: 'git', args: ['branch', '-D', 'main']}, {repoRoot}), /command_denied:git_branch_write/);
  assert.throws(() => assertCommandAllowed({program: 'gh', args: ['pr', 'merge', '12']}, {repoRoot}), /command_denied/);
  assert.throws(() => assertCommandAllowed({program: 'gh', args: ['api', '-X', 'POST', 'repos/a/b/merges']}, {repoRoot}), /command_denied/);
  assert.throws(() => assertCommandAllowed({program: 'powershell', args: ['-Command', 'Get-ChildItem']}, {repoRoot}), /command_denied/);
  assert.throws(() => assertCommandAllowed({program: 'powershell', args: ['-NoProfile', '-File', '../outside.ps1']}, {repoRoot}), /command_denied/);
  assert.throws(() => assertCommandAllowed({program: 'powershell', args: ['-ExecutionPolicy', 'Bypass', '-File', 'tgg-auto/TGG-Auto.ps1']}, {repoRoot}), /command_denied/);
  assert.throws(() => assertCommandAllowed({program: 'powershell', args: ['-NoProfile', '-EP', 'Unrestricted', '-File', 'tgg-auto/TGG-Auto.ps1']}, {repoRoot}), /command_denied/);
  const allowedPs = assertCommandAllowed({program: 'powershell', args: ['-NoProfile', '-NonInteractive', '-File', 'tgg-auto/TGG-Auto.ps1']}, {repoRoot});
  assert.equal(allowedPs.args[3], 'tgg-auto/TGG-Auto.ps1');
  assert.throws(() => assertCommandAllowed({program: 'node', args: ['--force', 'x']}, {repoRoot}), /command_denied:force_flag_forbidden/);
  assert.throws(() => assertCommandAllowed({program: 'node', args: ['-e', '1'], cwd: '../outside'}, {repoRoot}), /cwd_outside_repo/);
});

test('runTask records run output, receipt, task state and redacts secret environment', async () => {
  const dataRoot = await tempRoot();
  await assert.rejects(() => store.createTask({id: 'runner-raw', title: 'Raw', command: {program: 'node', args: ['-e', '1'], cwd: '.'}}, {dataRoot}), /arbitrary_command_forbidden/);
  await store.createTask({id: 'runner-ok', title: 'Runner OK', definitionId: 'echo', params: {text: 'hello-runner'}, maxAttempts: 1}, {dataRoot, repoRoot: process.cwd()});
  const claimed = await store.claimNext({dataRoot, worker: 'test'});
  const result = await runTask(claimed, {dataRoot, repoRoot: process.cwd(), worker: 'test', env: {...process.env, TGG_AUTO_TOKEN: 'topsecret-token-value', GITHUB_TOKEN: 'ghp_secret_value'}});
  assert.equal(result.ok, true);
  assert.equal(result.run.exitCode, 0);
  assert.match(result.run.stdout, /hello-runner/);
  assert.equal(result.task.state, 'done');
  assert.equal(result.receipt.seq, 1);
  assert.equal(result.receipt.status, 'passed');
  assert.equal(result.receipt.taskId, 'runner-ok');
  assert.ok(result.receipt.evidence.length >= 3);
  const files = await fs.readdir(path.join(dataRoot, 'runs'));
  let leaked = false;
  for (const file of files) {
    const text = await fs.readFile(path.join(dataRoot, 'runs', file), 'utf8');
    if (text.includes('topsecret-token-value') || text.includes('ghp_secret_value')) leaked = true;
  }
  assert.equal(leaked, false);
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, true);
});

test('a failed task is recorded as failed and blocks its dependent', async () => {
  const dataRoot = await tempRoot();
  await store.createTask({id: 'runner-fail', title: 'Runner fail', definitionId: 'exit-code', params: {code: '3'}, maxAttempts: 1}, {dataRoot, repoRoot: process.cwd()});
  await store.createTask({id: 'runner-child', title: 'Child', definitionId: 'echo', params: {text: 'child'}, dependsOn: ['runner-fail']}, {dataRoot, repoRoot: process.cwd()});
  const claimed = await store.claimNext({dataRoot, worker: 'test'});
  const result = await runTask(claimed, {dataRoot, repoRoot: process.cwd(), worker: 'test'});
  assert.equal(result.ok, false);
  assert.equal(result.run.exitCode, 3);
  assert.equal(result.task.state, 'failed');
  assert.equal(result.receipt.status, 'failed');
  assert.equal(result.receipt.exitCode, 3);
  assert.equal((await store.getTask('runner-child', {dataRoot})).state, 'blocked');
  const vault = await verifyVault({dataRoot});
  assert.equal(vault.ok, true);
});
