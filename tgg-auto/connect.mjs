/**
 * TGG Auto Suite 2027 - TGG CONNECT integration.
 * TGG CONNECT is the single adapter registry and task ledger. This module only
 * reads it with a bearer token. It does not duplicate CONNECT's task state or
 * probe the same services again with separate health requests.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function resolveConnectToken(env = process.env) {
  const direct = String(env.TGG_CONNECT_TOKEN || '').trim();
  if (direct) return direct;
  const platformData = env.TGG_PLATFORM_DATA || path.join(env.USERPROFILE || env.HOME || os.homedir(), '.tgg', 'platform');
  try {
    return fs.readFileSync(path.join(platformData, 'connect-token'), 'utf8').trim();
  } catch {
    return '';
  }
}

export function connectConfig(env = process.env) {
  return {
    url: String(env.TGG_CONNECT_URL || 'http://127.0.0.1:10050').replace(/\/+$/, ''),
    token: resolveConnectToken(env),
  };
}

async function readJson(response) {
  return response.json().catch(() => ({}));
}

export async function connectStatus({env = process.env, fetchImpl = fetch, timeoutMs = 3000} = {}) {
  const cfg = connectConfig(env);
  if (!cfg.token) {
    return {ok: false, configured: false, url: cfg.url, error: 'TGG_CONNECT_TOKEN_not_configured'};
  }
  try {
    const headers = {authorization: 'Bearer ' + cfg.token};
    const adapterResponse = await fetchImpl(cfg.url + '/v1/adapters', {headers, redirect: 'error', signal: AbortSignal.timeout(timeoutMs)});
    const adapterData = await readJson(adapterResponse);
    if (!adapterResponse.ok || adapterData.ok !== true) {
      return {ok: false, configured: true, url: cfg.url, error: String(adapterData.error || 'connect_http_' + adapterResponse.status)};
    }
    if (!Array.isArray(adapterData.adapters)) {
      return {ok: false, configured: true, url: cfg.url, error: 'connect_adapter_registry_invalid'};
    }
    const taskResponse = await fetchImpl(cfg.url + '/v1/tasks?limit=50', {headers, redirect: 'error', signal: AbortSignal.timeout(timeoutMs)});
    const taskData = await readJson(taskResponse);
    if (!taskResponse.ok || taskData.ok !== true || !Array.isArray(taskData.tasks)) {
      return {ok: false, configured: true, url: cfg.url, error: 'connect_task_ledger_unavailable', taskLedgerStatus: taskResponse.status};
    }
    const tasks = taskData.tasks;
    const adapters = adapterData.adapters.map((adapter) => ({
      adapter_id: adapter.adapter_id,
      name: adapter.name || adapter.adapter_id,
      status: adapter.status || 'external',
      connected: adapter.connected === true,
    }));
    const starAdapter = adapters.find((adapter) => adapter.adapter_id === 'star-mobile') || null;
    const starTasks = tasks.filter((task) => task.target_adapter === 'star-mobile' || task.adapter_id === 'star-mobile');
    return {
      ok: true,
      configured: true,
      source: 'tgg-connect',
      url: cfg.url,
      adapterCount: adapters.length,
      adapters,
      activeAdapterIds: adapters.filter((a) => a.status === 'active').map((a) => a.adapter_id),
      starAi: {
        adapterPresent: Boolean(starAdapter),
        adapterStatus: starAdapter ? starAdapter.status : 'absent',
        taskCount: starTasks.length,
        recentTaskIds: starTasks.slice(0, 10).map((task) => task.task_id),
      },
      taskSummary: {
        listed: tasks.length,
        queued: tasks.filter((t) => t.status === 'queued').length,
        blocked: tasks.filter((t) => t.status === 'blocked').length,
        running: tasks.filter((t) => t.status === 'running').length,
        completed: tasks.filter((t) => t.status === 'completed' || t.status === 'succeeded').length,
        failed: tasks.filter((t) => t.status === 'failed').length,
      },
      recentTaskIds: tasks.slice(0, 10).map((t) => t.task_id),
    };
  } catch (error) {
    return {ok: false, configured: true, url: cfg.url, error: String(error?.message || error).slice(0, 200)};
  }
}

/**
 * Connector view derived from the TGG CONNECT adapter registry.
 * No separate service health sweep exists in this suite.
 */
export async function connectorStatus({env = process.env, fetchImpl = fetch, timeoutMs = 3000} = {}) {
  const connect = await connectStatus({env, fetchImpl, timeoutMs});
  if (!connect.ok) {
    return {ok: false, configured: connect.configured, source: 'tgg-connect', error: connect.error, connectors: []};
  }
  return {
    ok: true,
    configured: true,
    source: 'tgg-connect',
    connectors: connect.adapters.map((adapter) => ({
      id: adapter.adapter_id,
      status: adapter.status,
      online: adapter.status === 'active' || adapter.connected,
      connected: adapter.connected,
    })),
  };
}
