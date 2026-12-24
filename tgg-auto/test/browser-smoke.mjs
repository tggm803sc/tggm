#!/usr/bin/env node
/**
 * Self-contained browser smoke for TGG Auto Suite 2027.
 * Starts an isolated Mission Control on an ephemeral loopback port with a
 * temporary data directory, drives a real headless Chromium at 390x844, and
 * proves:
 *  - Mission Control renders online with task cards
 *  - operator token + "Run next task" runs a task and appends a vault receipt
 *  - the mobile terminal runs an allowlisted command and rejects unknown ones
 *  - Auto Next runs the dependent task only after its dependency is done
 *  - every receipt verifies against the Evidence Vault
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {startMissionControl} from '../mission-control.mjs';
import {createTask, getTask} from '../store.mjs';
import {verifyVault, listReceipts} from '../vault.mjs';
import {runBrowserSmoke} from '../browser-test.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');

async function main() {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-browser-'));
  const token = crypto.randomBytes(24).toString('hex');
  const isolatedEnv = {
    ...process.env,
    TGG_SOURCE_URL: 'http://127.0.0.1:9',
    TGG_PROJECTS_URL: 'http://127.0.0.1:9',
    TGG_HIGGSFIELD_URL: 'http://127.0.0.1:9',
    TGG_CONNECT_URL: 'http://127.0.0.1:9',
    TGG_FLOW_URL: 'http://127.0.0.1:9',
    TGG_COORDINATION_URL: 'http://127.0.0.1:9',
  };
  let instance;
  try {
    await createTask({
      id: 'smoke-echo',
      title: 'Smoke echo task',
      command: {program: 'node', args: ['-e', "console.log('smoke-ok')"], cwd: '.'},
      priority: 100,
      maxAttempts: 1,
      timeoutMs: 30000,
    }, {dataRoot});
    await createTask({
      id: 'smoke-dependent',
      title: 'Auto Next dependent task',
      command: {program: 'node', args: ['-e', "console.log('dependent-ok')"], cwd: '.'},
      dependsOn: ['smoke-echo'],
      priority: 90,
      maxAttempts: 1,
      timeoutMs: 30000,
    }, {dataRoot});
    instance = await startMissionControl({dataRoot, token, port: 0, repoRoot: REPO_ROOT, env: isolatedEnv, branch: 'freebuff/tgg-auto-suite-2027'});
    const browser = await runBrowserSmoke({baseUrl: instance.url, token, headless: process.env.TGG_BROWSER_HEADLESS !== '0', interact: true, env: process.env});
    const afterBrowser = {
      echo: (await getTask('smoke-echo', {dataRoot})).state,
      dependent: (await getTask('smoke-dependent', {dataRoot})).state,
      vault: await verifyVault({dataRoot}),
      receipts: (await listReceipts({dataRoot})).length,
    };
    const nextResponse = await fetch(instance.url + '/v1/next', {
      method: 'POST',
      headers: {authorization: 'Bearer ' + token, 'content-type': 'application/json'},
      body: '{}',
    });
    const nextResult = await nextResponse.json();
    const finalState = {
      echo: (await getTask('smoke-echo', {dataRoot})).state,
      dependent: (await getTask('smoke-dependent', {dataRoot})).state,
      vault: await verifyVault({dataRoot}),
      receipts: (await listReceipts({dataRoot})).length,
      verifyHttp: await (await fetch(instance.url + '/v1/evidence/verify')).json(),
    };
    const checks = [
      {name: 'browser_smoke_ok', ok: browser.ok === true},
      {name: 'echo_task_done_after_click', ok: afterBrowser.echo === 'done'},
      {name: 'dependent_blocked_until_dependency_done', ok: afterBrowser.dependent === 'queued'},
      {name: 'vault_verified_after_browser_run', ok: afterBrowser.vault.ok === true && afterBrowser.vault.count === 1},
      {name: 'auto_next_ran_dependent', ok: nextResult.ok === true && nextResult.task?.id === 'smoke-dependent'},
      {name: 'dependent_now_done', ok: finalState.dependent === 'done'},
      {name: 'vault_two_receipts_verified', ok: finalState.vault.ok === true && finalState.vault.count === 2 && finalState.verifyHttp.ok === true},
    ];
    const ok = checks.every((row) => row.ok);
    process.stdout.write(JSON.stringify({
      ok,
      schema: 'tgg.auto.browser-smoke.v1',
      branch: 'freebuff/tgg-auto-suite-2027',
      browser,
      checks,
      afterBrowser: {echo: afterBrowser.echo, dependent: afterBrowser.dependent, vault: {ok: afterBrowser.vault.ok, count: afterBrowser.vault.count, head: afterBrowser.vault.head}},
      afterAutoNext: {task: nextResult.task?.id || null, exitCode: nextResult.run?.exitCode ?? null, receiptId: nextResult.receipt?.id || null},
      finalState: {vault: {ok: finalState.vault.ok, count: finalState.vault.count, head: finalState.vault.head}},
    }, null, 2) + '\n');
    return ok ? 0 : 1;
  } finally {
    await instance?.close().catch(() => {});
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
}

main().then((code) => { process.exitCode = code; }).catch((error) => {
  process.stdout.write(JSON.stringify({ok: false, error: String(error?.message || error)}) + '\n');
  process.exitCode = 1;
});
