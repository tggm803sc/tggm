import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {connectConfig, connectStatus, connectorStatus, resolveConnectToken} from '../connect.mjs';

function response(body, status = 200) {
  return {ok: status >= 200 && status < 300, status, json: async () => body};
}

test('connectConfig reads TGG_CONNECT settings from the environment', () => {
  const cfg = connectConfig({TGG_CONNECT_URL: 'http://127.0.0.1:10050/', TGG_CONNECT_TOKEN: 'abc'});
  assert.equal(cfg.url, 'http://127.0.0.1:10050');
  assert.equal(cfg.token, 'abc');
});

test('connect token resolves from env or the existing platform token file', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'tgg-auto-connect-token-'));
  try {
    assert.equal(resolveConnectToken({TGG_PLATFORM_DATA: dir}), '');
    await fs.writeFile(path.join(dir, 'connect-token'), 'file-token\n', 'utf8');
    assert.equal(resolveConnectToken({TGG_PLATFORM_DATA: dir}), 'file-token');
    assert.equal(resolveConnectToken({TGG_PLATFORM_DATA: dir, TGG_CONNECT_TOKEN: 'env-token'}), 'env-token');
  } finally {
    await fs.rm(dir, {recursive: true, force: true});
  }
});

test('missing CONNECT token fails closed without a network call', async () => {
  let called = false;
  const dir = path.join(os.tmpdir(), 'tgg-auto-no-platform-token-' + process.pid);
  const result = await connectStatus({env: {TGG_PLATFORM_DATA: dir}, fetchImpl: async () => { called = true; return response({}); }});
  assert.equal(result.ok, false);
  assert.equal(result.configured, false);
  assert.equal(result.error, 'TGG_CONNECT_TOKEN_not_configured');
  assert.equal(called, false);
});

test('CONNECT status reads adapters, Star AI adapter and task ledger with the bearer token', async () => {
  const seen = [];
  const env = {TGG_CONNECT_URL: 'http://127.0.0.1:10050', TGG_CONNECT_TOKEN: 'connect-token'};
  const fetchImpl = async (url, options) => {
    seen.push({url, auth: options.headers.authorization});
    if (url.endsWith('/v1/adapters')) {
      return response({ok: true, adapters: [
        {adapter_id: 'tgg-source', status: 'active', connected: true},
        {adapter_id: 'tgg-projects', status: 'offline', connected: false},
        {adapter_id: 'kilo', status: 'external', connected: false},
        {adapter_id: 'star-mobile', status: 'registered', connected: false},
      ]});
    }
    if (url.includes('/v1/tasks')) {
      return response({ok: true, tasks: [
        {task_id: 't1', status: 'queued', target_adapter: 'star-mobile'},
        {task_id: 't2', status: 'blocked', target_adapter: 'star-mobile'},
        {task_id: 't3', status: 'succeeded'},
      ]});
    }
    throw new Error('unexpected url ' + url);
  };
  const result = await connectStatus({env, fetchImpl});
  assert.equal(result.ok, true);
  assert.equal(result.source, 'tgg-connect');
  assert.equal(result.adapterCount, 4);
  assert.deepEqual(result.activeAdapterIds, ['tgg-source']);
  assert.equal(result.starAi.adapterPresent, true);
  assert.equal(result.starAi.adapterStatus, 'registered');
  assert.equal(result.starAi.taskCount, 2);
  assert.equal(result.taskSummary.listed, 3);
  assert.equal(result.taskSummary.queued, 1);
  assert.equal(result.taskSummary.blocked, 1);
  assert.equal(result.taskSummary.completed, 1);
  assert.ok(seen.every((row) => row.auth === 'Bearer connect-token'));
});

test('connector status is derived from TGG CONNECT adapters instead of duplicate health probes', async () => {
  const env = {TGG_CONNECT_URL: 'http://connect', TGG_CONNECT_TOKEN: 't'};
  const fetchImpl = async (url) => {
    if (url.endsWith('/v1/adapters')) {
      return response({ok: true, adapters: [
        {adapter_id: 'tgg-source', status: 'active', connected: true},
        {adapter_id: 'star-mobile', status: 'registered', connected: false},
      ]});
    }
    if (url.includes('/v1/tasks')) return response({ok: true, tasks: []});
    throw new Error('unexpected url ' + url);
  };
  const result = await connectorStatus({env, fetchImpl});
  assert.equal(result.ok, true);
  assert.equal(result.source, 'tgg-connect');
  assert.equal(result.connectors.length, 2);
  assert.equal(result.connectors.find((row) => row.id === 'tgg-source').online, true);
  assert.equal(result.connectors.find((row) => row.id === 'star-mobile').online, false);
});

test('CONNECT errors fail closed and connector status reports an honest error', async () => {
  const bad = await connectStatus({env: {TGG_CONNECT_TOKEN: 'x'}, fetchImpl: async () => response({ok: false, error: 'connect_auth_required'}, 401)});
  assert.equal(bad.ok, false);
  assert.match(bad.error, /connect_auth_required/);
  const rows = await connectorStatus({env: {TGG_CONNECT_TOKEN: 'x'}, fetchImpl: async () => response({ok: false, error: 'connect_auth_required'}, 401)});
  assert.equal(rows.ok, false);
  assert.deepEqual(rows.connectors, []);
});


test('unavailable CONNECT task ledger is not reported as an empty successful queue', async () => {
  const env = {TGG_CONNECT_TOKEN: 'fixture-token'};
  for (const mode of ['http', 'schema', 'transport']) {
    const fetchImpl = async (url, opts) => {
      assert.equal(opts.redirect, 'error');
      if (url.endsWith('/v1/adapters')) return response({ok:true, adapters:[]});
      if (mode === 'transport') throw new Error('fixture_network_unavailable');
      return mode === 'http' ? response({ok:false},503) : response({ok:true,tasks:null});
    };
    const result = await connectStatus({env, fetchImpl});
    assert.equal(result.ok, false);
    assert.equal(result.taskSummary, undefined);
    assert.equal((await connectorStatus({env, fetchImpl})).ok, false);
  }
});

test('an invalid CONNECT adapter registry cannot become an empty success', async () => {
  const result = await connectStatus({env:{TGG_CONNECT_TOKEN:'fixture-token'},fetchImpl:async()=>response({ok:true,adapters:null})});
  assert.equal(result.ok,false);
  assert.equal(result.error,'connect_adapter_registry_invalid');
});
