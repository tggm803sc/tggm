import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runCommand } from '../studio-cloud/studio-shell.mjs';

const cli = fileURLToPath(new URL('../studio-cloud/studio-shell.mjs', import.meta.url));
const tags = { models: [{ name: 'qwen2.5-coder:3b' }] };
const ok = body => ({ ok: true, json: async () => body });
const harness = (handler, tunnel = false) => {
  const logs = [], errors = [], requests = [];
  return { logs, errors, requests, exec: args => runCommand(args, {
    tunnel, out: line => logs.push(line), err: line => errors.push(line),
    fetcher: (url, options) => { requests.push([url, options]); return handler(url, options); }
  }) };
};

test('TGG Studio Shell exposes command-line help and a version', () => {
  const help = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /status\|models\|infer/);
  const version = spawnSync(process.execPath, [cli, 'version'], { encoding: 'utf8' });
  assert.equal(version.status, 0);
  assert.match(version.stdout, /TGG Studio Shell 0\.1\.0/);
});

test('Studio status distinguishes healthy Ollama from an unavailable worker', async () => {
  const a = harness(url => ok(url.endsWith('/api/tags') ? tags : { service:'tgg-studio-cloud', status:'ok', workerConnected:false }));
  assert.equal(await a.exec(['status']), 1);
  assert.match(a.logs[0], /1 installed/);
  assert.match(a.errors[0], /no worker is connected/);
});

test('Studio status accepts the real health response shape', async () => {
  const a = harness(url => ok(url.endsWith('/api/tags') ? tags : { service:'tgg-studio-cloud', status:'ok', workerConnected:true }));
  assert.equal(await a.exec(['status']), 0);
  assert.match(a.logs[1], /worker connected/);
});

test('Android only uses the SSH tunnel loopback and reports network errors', async () => {
  const a = harness(() => { throw new Error('fetch failed', { cause: { code:'ECONNREFUSED' } }); }, true);
  assert.equal(await a.exec(['status']), 1);
  assert.deepEqual(a.requests.map(([url]) => url), ['http://127.0.0.1:11435/api/tags']);
  assert.match(a.errors[0], /ECONNREFUSED/);
});

test('Inference sends one non-streaming request only after catalog verification', async () => {
  const a = harness((url, opts) => {
    assert.equal(opts.redirect, 'error');
    if (url.endsWith('/api/tags')) return ok(tags);
    assert.deepEqual(JSON.parse(opts.body), { model:'qwen2.5-coder:3b', prompt:'Say OK', stream:false });
    return ok({ done:true, response:'OK' });
  }, true);
  assert.equal(await a.exec(['infer', 'qwen2.5-coder:3b', 'Say', 'OK']), 0);
  assert.deepEqual(a.logs, ['OK']);
  assert.equal(a.requests[1][0], 'http://127.0.0.1:11435/api/generate');
});

test('Unknown commands, cloud tags, and uninstalled models do not invoke generation', async () => {
  const a = harness(() => ok(tags));
  assert.equal(await a.exec(['powershell', '-Command', 'exit']), 1);
  assert.equal(await a.exec(['infer', 'my-model:cloud', 'hello']), 1);
  assert.equal(a.requests.length, 0);
  assert.equal(await a.exec(['infer', 'not-installed', 'hello']), 1);
  assert.equal(a.requests.length, 1);
  assert.match(a.errors.at(-1), /nothing was downloaded/);
});

test('An incomplete or empty inference response fails instead of reporting success', async () => {
  const a = harness(url => ok(url.endsWith('/api/tags') ? tags : { done:true, response:' ' }));
  assert.equal(await a.exec(['infer', 'qwen2.5-coder:3b', 'Say OK']), 1);
  assert.deepEqual(a.logs, []);
});
