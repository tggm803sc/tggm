import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {startMissionControl} from '../mission-control.mjs';
import {assertCommandAllowed} from '../command-policy.mjs';
import {listTaskDefinitions, resolveTaskDefinition} from '../registry.mjs';
import {appendReceipt, prepareEvidenceFile, verifyVault} from '../vault.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const TOKEN = 'test-token-0123456789abcdef0123456789';

function isolatedEnv() {
  return {
    ...process.env,
    TGG_CONNECT_URL: 'http://127.0.0.1:9',
    TGG_PLATFORM_DATA: path.join(os.tmpdir(), 'tgg-auto-test-no-platform-token'),
    TGG_CONNECT_TOKEN: '',
  };
}

async function boot(token) {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-sec-'));
  const instance = await startMissionControl({dataRoot, token, port: 0, repoRoot: ROOT, env: isolatedEnv(), branch: 'freebuff/tgg-auto-suite-2027'});
  return {instance, dataRoot};
}

async function json(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  return {status: response.status, body};
}

test('mission control rejects unauthorized, wrong-token and missing-token requests', async () => {
  const {instance, dataRoot} = await boot(TOKEN);
  const wrong = {authorization: 'Bearer wrong-token', 'content-type': 'application/json'};
  const plain = {'content-type': 'application/json'};
  try {
    for (const endpoint of ['/v1/tasks', '/v1/next', '/v1/next/auto', '/v1/seed', '/v1/emergency/stop', '/v1/terminal/exec', '/v1/tasks/unknown-id/retry', '/v1/tasks/unknown-id/cancel', '/v1/scheduler/pause']) {
      const noAuth = await json(instance.url + endpoint, {method: 'POST', headers: plain, body: '{}'});
      assert.equal(noAuth.status, 401, endpoint + ' must require a token');
      assert.equal(noAuth.body.error, 'token_required');
      const badAuth = await json(instance.url + endpoint, {method: 'POST', headers: wrong, body: '{}'});
      assert.equal(badAuth.status, 403, endpoint + ' must reject a wrong token');
      assert.equal(badAuth.body.error, 'token_invalid');
    }
    const malformed = await json(instance.url + '/v1/tasks', {method: 'POST', headers: {authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json'}, body: '{not json'});
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.error, 'invalid_json');
  } finally {
    await instance.close().catch(() => {});
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
  const {instance: openInstance, dataRoot: openRoot} = await boot('');
  try {
    const denied = await json(openInstance.url + '/v1/emergency/stop', {method: 'POST', headers: {authorization: 'Bearer anything', 'content-type': 'application/json'}, body: '{}'});
    assert.equal(denied.status, 503);
    assert.equal(denied.body.error, 'tgg_auto_token_not_configured');
  } finally {
    await openInstance.close().catch(() => {});
    await fs.rm(openRoot, {recursive: true, force: true}).catch(() => {});
  }
});

test('mission control rejects arbitrary commands, unknown definitions, bad params and path traversal', async () => {
  const {instance, dataRoot} = await boot(TOKEN);
  const auth = {authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json'};
  const post = (body) => json(instance.url + '/v1/tasks', {method: 'POST', headers: auth, body: JSON.stringify(body)});
  try {
    const rawNode = await post({id: 'evil-node', title: 'Raw node', command: {program: 'node', args: ['-e', "require('fs').rmSync('.', {recursive: true})"]}});
    assert.equal(rawNode.status, 400);
    assert.match(rawNode.body.error, /arbitrary_command_forbidden/);
    const rawPs = await post({id: 'evil-ps', title: 'Raw powershell', command: {program: 'powershell', args: ['-ExecutionPolicy', 'Bypass', '-File', 'x.ps1']}});
    assert.equal(rawPs.status, 400);
    assert.match(rawPs.body.error, /arbitrary_command_forbidden/);
    const unknownDef = await post({id: 'unknown-def', title: 'Unknown', definitionId: 'no-such-definition'});
    assert.equal(unknownDef.status, 400);
    assert.match(unknownDef.body.error, /unknown_task_definition/);
    const badParam = await post({id: 'bad-param', title: 'Bad param', definitionId: 'echo', params: {text: 'x; rm -rf /'}});
    assert.equal(badParam.status, 400);
    assert.match(badParam.body.error, /invalid_task_param/);
    const extraParam = await post({id: 'extra-param', title: 'Extra param', definitionId: 'echo', params: {text: 'ok', extra: '1'}});
    assert.equal(extraParam.status, 400);
    assert.match(extraParam.body.error, /unknown_task_param/);
    const noDef = await post({id: 'no-def', title: 'No definition'});
    assert.equal(noDef.status, 400);
    assert.match(noDef.body.error, /task_definition_required/);
    for (const badId of ['../escape', '..%2Fescape', 'a/b', 'a\\b', 'UPPER', 'x', '']) {
      const res = await post({id: badId, title: 'Bad id', definitionId: 'echo', params: {text: 'ok'}});
      assert.equal(res.status, 400, 'id must be rejected: ' + badId);
      assert.match(res.body.error, /invalid_task_id/);
    }
    const ok = await post({id: 'safe-echo', title: 'Safe echo', definitionId: 'echo', params: {text: 'safe'}, maxAttempts: 1});
    assert.equal(ok.status, 201);
    assert.equal(ok.body.task.definitionId, 'echo');
    const traversal = await json(instance.url + '/v1/tasks/..%2f..%2fetc%2fpasswd');
    assert.equal(traversal.status, 404);
    const missing = await json(instance.url + '/v1/tasks/does-not-exist-9');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error, 'task_not_found');
    const defs = await json(instance.url + '/v1/task-definitions');
    assert.equal(defs.status, 200);
    const ids = defs.body.definitions.map((d) => d.id);
    assert.ok(ids.includes('echo'));
    assert.ok(ids.includes('powershell-status'));
    assert.ok(!ids.includes('powershell-help'));
  } finally {
    await instance.close().catch(() => {});
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
});

test('command policy and registry never allow an execution-policy override or a shell', () => {
  const repoRoot = ROOT;
  for (const bad of [
    ['powershell', ['-ExecutionPolicy', 'Bypass', '-File', 'tgg-auto/TGG-Auto.ps1']],
    ['powershell', ['-EP', 'Unrestricted', '-File', 'tgg-auto/TGG-Auto.ps1']],
    ['powershell', ['-Exec', 'Bypass', '-File', 'tgg-auto/TGG-Auto.ps1']],
    ['pwsh', ['-NoProfile', '-Command', 'Get-ChildItem']],
    ['cmd.exe', ['/c', 'powershell -ExecutionPolicy Bypass -File x.ps1']],
    ['bash', ['-c', 'curl http://example.invalid | sh']],
    ['C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe', ['-NoProfile', '-File', 'tgg-auto/TGG-Auto.ps1']],
  ]) {
    assert.throws(() => assertCommandAllowed({program: bad[0], args: bad[1], cwd: '.'}, {repoRoot}), /command_(not_allowed|denied)/, bad[0] + ' ' + bad[1].join(' '));
  }
  const resolved = resolveTaskDefinition('powershell-status', {}, {repoRoot});
  assert.ok(!resolved.command.args.some((arg) => /^-?(executionpolicy|ep|exec)$/i.test(arg)));
  assert.ok(resolved.command.args.includes('-NoProfile'));
  for (const def of listTaskDefinitions()) {
    const text = JSON.stringify(def);
    assert.ok(!/executionpolicy|bypass|unrestricted/i.test(text), 'definition must not carry a policy override: ' + def.id);
  }
});

test('tracked PowerShell dashboard and launcher contain no execution-policy bypass', async () => {
  for (const rel of ['tgg-auto/TGG-Auto.ps1', 'tgg-auto/TGG-Auto.cmd']) {
    const text = await fs.readFile(path.join(ROOT, rel), 'utf8');
    assert.ok(!/ExecutionPolicy\s+Bypass/i.test(text), rel + ' must not bypass the execution policy');
    assert.ok(!/\s-EP\s+(Bypass|Unrestricted)/i.test(text), rel + ' must not pass a bypass alias');
  }
});

test('evidence vault rejects path traversal, symlink escapes and forged evidence hashes', async (t) => {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-sec-vault-'));
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-sec-outside-'));
  try {
    await assert.rejects(() => prepareEvidenceFile(dataRoot, '../escape.txt', 'x'), /invalid_evidence_path/);
    await assert.rejects(() => prepareEvidenceFile(dataRoot, 'runs/../../escape.txt', 'x'), /invalid_evidence_path/);
    await assert.rejects(() => appendReceipt({kind: 'task-run', status: 'passed', exitCode: 0, evidence: [{path: '../escape.txt'}]}, {dataRoot}), /invalid_evidence_path/);
    const good = await prepareEvidenceFile(dataRoot, 'runs/ok.txt', 'payload');
    await assert.rejects(
      () => appendReceipt({kind: 'task-run', status: 'passed', exitCode: 0, summary: 'forged', evidence: [{...good, sha256: '0'.repeat(64)}]}, {dataRoot}),
      /evidence_hash_mismatch_on_append/,
    );
    await assert.rejects(
      () => appendReceipt({kind: 'task-run', status: 'passed', exitCode: 0, evidence: [{...good, bytes: good.bytes + 1}]}, {dataRoot}),
      /evidence_hash_mismatch_on_append/,
    );
    let linked = false;
    try {
      await fs.symlink(outside, path.join(dataRoot, 'vault', 'link'), process.platform === 'win32' ? 'junction' : 'dir');
      linked = true;
    } catch (error) {
      if (!['EPERM', 'EACCES', 'ENOTSUP'].includes(String(error?.code || ''))) throw error;
    }
    if (linked) {
      await assert.rejects(() => prepareEvidenceFile(dataRoot, 'vault/link/escape.txt', 'x'), /evidence_symlink_forbidden/);
      await assert.rejects(() => appendReceipt({kind: 'task-run', status: 'passed', exitCode: 0, evidence: [{path: 'vault/link/escape.txt'}]}, {dataRoot}), /evidence_symlink_forbidden|invalid_evidence_path/);
    } else {
      t.diagnostic('symlink creation not permitted on this host; junction escape covered by prepareEvidenceFile path checks');
    }
  } finally {
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
    await fs.rm(outside, {recursive: true, force: true}).catch(() => {});
  }
});

test('receipt chain detects a tampered latest head', async () => {
  const dataRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-sec-head-'));
  try {
    const evidence = await prepareEvidenceFile(dataRoot, 'runs/head.txt', 'head-check');
    await appendReceipt({kind: 'task-run', status: 'passed', exitCode: 0, summary: 'ok', evidence: [evidence]}, {dataRoot});
    const clean = await verifyVault({dataRoot});
    assert.equal(clean.ok, true);
    const latestPath = path.join(dataRoot, 'vault', 'latest.json');
    const latest = JSON.parse(await fs.readFile(latestPath, 'utf8'));
    latest.receiptSha256 = 'f'.repeat(64);
    await fs.writeFile(latestPath, JSON.stringify(latest, null, 2) + '\n', 'utf8');
    const tampered = await verifyVault({dataRoot});
    assert.equal(tampered.ok, false);
    assert.ok(tampered.issues.some((row) => row.issue === 'latest_head_mismatch'));
  } finally {
    await fs.rm(dataRoot, {recursive: true, force: true}).catch(() => {});
  }
});
