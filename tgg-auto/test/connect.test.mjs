import test from 'node:test';
import assert from 'node:assert/strict';
import {connectConfig, connectStatus, probeConnectors} from '../connect.mjs';

function response(body, status = 200) {
  return {ok: status >= 200 && status < 300, status, json: async () => body};
}

test('connectConfig reads TGG_CONNECT settings from the environment', () => {
  const cfg = connectConfig({TGG_CONNECT_URL: 'http://127.0.0.1:10050/', TGG_CONNECT_TOKEN: 'abc', TGG_SOURCE_URL: 'http://127.0.0.1:10030/'});
  assert.equal(cfg.url, 'http://127.0.0.1:10050');
  assert.equal(cfg.token, 'abc');
  assert.equal(cfg.sourceUrl, 'http://127.0.0.1:10030');
});

test('missing CONNECT token fails closed without a network call', async () => {
  let called = false;
  const result = await connectStatus({env: {}, fetchImpl: async () => { called = true; return response({}); }});
  assert.equal(result.ok, false);
  assert.equal(result.configured, false);
  assert.equal(result.error, 'TGG_CONNECT_TOKEN_not_configured');
  assert.equal(called, false);
});

test('CONNECT status reads adapters and tasks with the bearer token', async () => {
  const seen = [];
  const env = {TGG_CONNECT_URL: 'http://127.0.0.1:10050', TGG_CONNECT_TOKEN: 'connect-token'};
  const fetchImpl = async (url, options) => {
    seen.push({url, auth: options.headers.authorization});
    if (url.endsWith('/v1/adapters')) {
      return response({ok: true, adapters: [
        {adapter_id: 'tgg-source', status: 'active', connected: true},
        {adapter_id: 'tgg-projects', status: 'offline', connected: false},
        {adapter_id: 'kilo', status: 'external', connected: false},
      ]});
    }
    if (url.includes('/v1/tasks')) {
      return response({ok: true, tasks: [
        {task_id: 't1', status: 'queued'},
        {task_id: 't2', status: 'blocked'},
        {task_id: 't3', status: 'completed'},
      ]});
    }
    throw new Error('unexpected url ' + url);
  };
  const result = await connectStatus({env, fetchImpl});
  assert.equal(result.ok, true);
  assert.equal(result.adapterCount, 3);
  assert.deepEqual(result.activeAdapterIds, ['tgg-source']);
  assert.equal(result.taskSummary.listed, 3);
  assert.equal(result.taskSummary.queued, 1);
  assert.equal(result.taskSummary.blocked, 1);
  assert.equal(result.taskSummary.completed, 1);
  assert.ok(seen.every((row) => row.auth === 'Bearer connect-token'));
});

test('CONNECT errors fail closed and connector probes report online and offline honestly', async () => {
  const bad = await connectStatus({env: {TGG_CONNECT_TOKEN: 'x'}, fetchImpl: async () => response({ok: false, error: 'connect_auth_required'}, 401)});
  assert.equal(bad.ok, false);
  assert.match(bad.error, /connect_auth_required/);
  const rows = await probeConnectors({
    env: {TGG_SOURCE_URL: 'http://source', TGG_PROJECTS_URL: 'http://projects', TGG_HIGGSFIELD_URL: 'http://higgs', TGG_CONNECT_URL: 'http://connect', TGG_FLOW_URL: 'http://flow', TGG_COORDINATION_URL: 'http://coord'},
    fetchImpl: async (url) => {
      if (url.startsWith('http://source')) return response({ok: true}, 200);
      if (url.startsWith('http://projects')) return response({ok: true}, 200);
      throw new Error('offline');
    },
  });
  assert.equal(rows.length, 6);
  assert.equal(rows.find((row) => row.id === 'tgg-source').online, true);
  assert.equal(rows.find((row) => row.id === 'tgg-projects').online, true);
  assert.equal(rows.find((row) => row.id === 'tgg-connect').online, false);
  assert.equal(rows.find((row) => row.id === 'tgg-flow').status, 'offline');
});
