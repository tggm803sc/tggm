import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {startMissionControl} from '../mission-control.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');

function isolatedEnv() {
  return {
    ...process.env,
    TGG_CONNECT_URL: 'http://127.0.0.1:9',
    TGG_PLATFORM_DATA: path.join(os.tmpdir(), 'tgg-auto-test-no-platform-token'),
    TGG_CONNECT_TOKEN: '',
  };
}

async function boot(token) {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-mc-'));
  const instance = await startMissionControl({dataRoot, token, port: 0, repoRoot: ROOT, env: isolatedEnv(), branch: 'freebuff/tgg-auto-suite-2027'});
  return {instance, dataRoot};
}

async function json(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  return {status: response.status, body};
}

test('mission control serves health, manifest, dashboard and terminal with strict CSP', async () => {
  const {instance, dataRoot} = await boot('test-token-0123456789abcdef0123456789');
  try {
    const health = await json(instance.url + '/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
    assert.equal(health.body.service, 'tgg-auto');
    assert.equal(health.body.terminal_enabled, true);
    assert.equal(health.body.write_mode, 'token_bearer');
    const manifest = await json(instance.url + '/.well-known/tgg-auto.json');
    assert.equal(manifest.body.service, 'tgg-auto');
    assert.ok(manifest.body.capabilities.includes('mission-control'));
    assert.ok(manifest.body.capabilities.includes('mobile-terminal'));
    const page = await fetch(instance.url + '/');
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
    assert.match(html, /TGG MISSION CONTROL/);
    assert.match(html, /run-next/);
    assert.ok(!html.includes('test-token-0123456789abcdef0123456789'));
    const terminal = await fetch(instance.url + '/terminal');
    const terminalHtml = await terminal.text();
    assert.match(terminalHtml, /Mobile terminal/);
    assert.match(terminalHtml, /terminal-run/);
    const js = await fetch(instance.url + '/app.js');
    assert.match(await js.text(), /Run next task|refresh/);
    const status = await json(instance.url + '/v1/status');
    assert.equal(status.body.ok, true);
    assert.equal(status.body.branch, 'freebuff/tgg-auto-suite-2027');
    assert.equal(status.body.connectors.length, 0);
    assert.ok(status.body.capabilities.measured.capabilityEntries > 0);
    assert.equal(Object.hasOwn(status.body.capabilities, 'architectureReference'), false);
  } finally {
    await instance.close().catch(() => {});
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
});

test('mutating endpoints require the bearer token; no token configured returns 503', async () => {
  const {instance, dataRoot} = await boot('test-token-0123456789abcdef0123456789');
  try {
    const noAuth = await json(instance.url + '/v1/next', {method: 'POST', headers: {'content-type': 'application/json'}, body: '{}'});
    assert.equal(noAuth.status, 401);
    assert.equal(noAuth.body.error, 'token_required');
    const wrong = await json(instance.url + '/v1/next', {method: 'POST', headers: {authorization: 'Bearer wrong', 'content-type': 'application/json'}, body: '{}'});
    assert.equal(wrong.status, 403);
    assert.equal(wrong.body.error, 'token_invalid');
    const createNoAuth = await json(instance.url + '/v1/tasks', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: 'x', title: 'X', command: {program: 'node', args: ['-e', '1']}})});
    assert.equal(createNoAuth.status, 401);
  } finally {
    await instance.close().catch(() => {});
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
  const {instance: openInstance, dataRoot: openRoot} = await boot('');
  try {
    const health = await json(openInstance.url + '/health');
    assert.equal(health.body.terminal_enabled, false);
    assert.equal(health.body.write_mode, 'read_only_token_not_set');
    const denied = await json(openInstance.url + '/v1/next', {method: 'POST', headers: {authorization: 'Bearer anything', 'content-type': 'application/json'}, body: '{}'});
    assert.equal(denied.status, 503);
    assert.equal(denied.body.error, 'tgg_auto_token_not_configured');
  } finally {
    await openInstance.close().catch(() => {});
    await fs.rm(openRoot, {recursive: true, force: true}).catch(() => {});
  }
});

test('full Mission Control flow: create task, run next, verify vault, terminal allowlist, pause and resume', async () => {
  const token = 'test-token-0123456789abcdef0123456789';
  const {instance, dataRoot} = await boot(token);
  const auth = {authorization: 'Bearer ' + token, 'content-type': 'application/json'};
  try {
    const created = await json(instance.url + '/v1/tasks', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({id: 'mc-echo', title: 'Mission Control echo', definitionId: 'echo', params: {text: 'mc-ok'}, maxAttempts: 1, timeoutMs: 30000}),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.task.state, 'queued');
    assert.equal(created.body.task.definitionId, 'echo');
    const next = await json(instance.url + '/v1/next', {method: 'POST', headers: auth, body: '{}'});
    assert.equal(next.status, 200);
    assert.equal(next.body.ok, true);
    assert.equal(next.body.task.id, 'mc-echo');
    assert.equal(next.body.task.state, 'done');
    assert.equal(next.body.receipt.seq, 1);
    const verify = await json(instance.url + '/v1/evidence/verify');
    assert.equal(verify.body.ok, true);
    assert.equal(verify.body.count, 1);
    const evidence = await json(instance.url + '/v1/evidence');
    assert.equal(evidence.body.receipts.length, 1);
    assert.equal(evidence.body.receipts[0].taskId, 'mc-echo');
    const noReady = await json(instance.url + '/v1/next', {method: 'POST', headers: auth, body: '{}'});
    assert.equal(noReady.body.ok, false);
    assert.equal(noReady.body.reason, 'no_ready_tasks');
    const terminalDenied = await json(instance.url + '/v1/terminal/exec', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({line: 'status'})});
    assert.equal(terminalDenied.status, 401);
    const terminalStatus = await json(instance.url + '/v1/terminal/exec', {method: 'POST', headers: auth, body: JSON.stringify({line: 'status'})});
    assert.equal(terminalStatus.status, 200);
    assert.match(terminalStatus.body.output, /service=tgg-auto/);
    assert.match(terminalStatus.body.output, /vault=VERIFIED receipts=1/);
    const terminalShell = await json(instance.url + '/v1/terminal/exec', {method: 'POST', headers: auth, body: JSON.stringify({line: 'rm -rf /'})});
    assert.match(terminalShell.body.output, /unknown_command/);
    const terminalVerify = await json(instance.url + '/v1/terminal/exec', {method: 'POST', headers: auth, body: JSON.stringify({line: 'verify'})});
    assert.equal(terminalVerify.body.ok, true);
    const pause = await json(instance.url + '/v1/scheduler/pause', {method: 'POST', headers: auth, body: '{}'});
    assert.equal(pause.body.scheduler.paused, true);
    const resume = await json(instance.url + '/v1/scheduler/resume', {method: 'POST', headers: auth, body: '{}'});
    assert.equal(resume.body.scheduler.paused, false);
    const capabilities = await json(instance.url + '/v1/capabilities');
    assert.equal(capabilities.body.schema, 'tgg.auto.capability-register.v1');
    assert.equal(Object.hasOwn(capabilities.body, 'architectureReference'), false);
    assert.equal(capabilities.body.measured.uniqueServiceCapabilities, capabilities.body.serviceCapabilities.uniqueCount);
    assert.ok(capabilities.body.serviceCapabilities.uniqueCount > 0);
    assert.equal(capabilities.body.framework.targetModuleCount, 68);
    const connectStatus = await json(instance.url + '/v1/connect/status');
    assert.equal(connectStatus.body.configured, false);
    const listeners = await fs.readFile(path.join(dataRoot, 'terminal-history.jsonl'), 'utf8');
    assert.match(listeners, /"line":"status"/);
  } finally {
    await instance.close().catch(() => {});
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
});
