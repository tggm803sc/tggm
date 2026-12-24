/**
 * TGG Auto Suite 2027 - TGG CONNECT integration and TGG service connectors.
 * TGG CONNECT remains the task ledger and relay. This module only reads it
 * with a bearer token and probes existing TGG service health endpoints.
 */
export function connectConfig(env = process.env) {
  return {
    url: String(env.TGG_CONNECT_URL || 'http://127.0.0.1:10050').replace(/\/+$/, ''),
    token: String(env.TGG_CONNECT_TOKEN || '').trim(),
    sourceUrl: String(env.TGG_SOURCE_URL || 'http://127.0.0.1:10030').replace(/\/+$/, ''),
    projectsUrl: String(env.TGG_PROJECTS_URL || 'http://127.0.0.1:10020').replace(/\/+$/, ''),
    higgsfieldUrl: String(env.TGG_HIGGSFIELD_URL || 'http://127.0.0.1:10040').replace(/\/+$/, ''),
    flowUrl: String(env.TGG_FLOW_URL || 'http://127.0.0.1:10060').replace(/\/+$/, ''),
    coordinationUrl: String(env.TGG_COORDINATION_URL || 'http://127.0.0.1:10070').replace(/\/+$/, ''),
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
    const adapterResponse = await fetchImpl(cfg.url + '/v1/adapters', {headers, signal: AbortSignal.timeout(timeoutMs)});
    const adapterData = await readJson(adapterResponse);
    if (!adapterResponse.ok || adapterData.ok !== true) {
      return {ok: false, configured: true, url: cfg.url, error: String(adapterData.error || 'connect_http_' + adapterResponse.status)};
    }
    let tasks = [];
    try {
      const taskResponse = await fetchImpl(cfg.url + '/v1/tasks?limit=50', {headers, signal: AbortSignal.timeout(timeoutMs)});
      const taskData = await readJson(taskResponse);
      if (taskResponse.ok && taskData.ok === true && Array.isArray(taskData.tasks)) tasks = taskData.tasks;
    } catch {}
    const adapters = (Array.isArray(adapterData.adapters) ? adapterData.adapters : []).map((adapter) => ({
      adapter_id: adapter.adapter_id,
      name: adapter.name || adapter.adapter_id,
      status: adapter.status || 'external',
      connected: adapter.connected === true,
    }));
    return {
      ok: true,
      configured: true,
      url: cfg.url,
      adapterCount: adapters.length,
      adapters,
      activeAdapterIds: adapters.filter((a) => a.status === 'active').map((a) => a.adapter_id),
      taskSummary: {
        listed: tasks.length,
        queued: tasks.filter((t) => t.status === 'queued').length,
        blocked: tasks.filter((t) => t.status === 'blocked').length,
        running: tasks.filter((t) => t.status === 'running').length,
        completed: tasks.filter((t) => t.status === 'completed').length,
        failed: tasks.filter((t) => t.status === 'failed').length,
      },
      recentTaskIds: tasks.slice(0, 10).map((t) => t.task_id),
    };
  } catch (error) {
    return {ok: false, configured: true, url: cfg.url, error: String(error?.message || error).slice(0, 200)};
  }
}

export async function probeConnectors({env = process.env, fetchImpl = fetch, timeoutMs = 700} = {}) {
  const cfg = connectConfig(env);
  const services = [
    {id: 'tgg-source', url: cfg.sourceUrl + '/health'},
    {id: 'tgg-projects', url: cfg.projectsUrl + '/health'},
    {id: 'tgg-higgsfield', url: cfg.higgsfieldUrl + '/health'},
    {id: 'tgg-connect', url: cfg.url + '/health'},
    {id: 'tgg-flow', url: cfg.flowUrl + '/health'},
    {id: 'tgg-coordination', url: cfg.coordinationUrl + '/health'},
  ];
  return Promise.all(services.map(async (service) => {
    try {
      const response = await fetchImpl(service.url, {signal: AbortSignal.timeout(timeoutMs)});
      const data = await readJson(response);
      return {id: service.id, url: service.url, online: response.ok && data.ok === true, status: response.ok ? (data.ok === true ? 'online' : 'unexpected') : 'http_' + response.status};
    } catch {
      return {id: service.id, url: service.url, online: false, status: 'offline'};
    }
  }));
}
