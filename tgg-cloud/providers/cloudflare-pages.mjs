const API_BASE = 'https://api.cloudflare.com/client/v4';
const DEFAULT_TIMEOUT_MS = 5_000;

function required(value, name) {
  if (typeof value !== 'string' || value.trim() === '') throw new TypeError(`${name} is required`);
  return value.trim();
}

function safeDeployment(value) {
  if (!value || typeof value !== 'object') return null;
  return {
    id: value.id ?? null,
    shortId: value.short_id ?? null,
    url: value.url ?? null,
    environment: value.environment ?? null,
    createdOn: value.created_on ?? null,
    modifiedOn: value.modified_on ?? null,
    status: value.latest_stage?.status ?? value.status ?? null,
    stage: value.latest_stage?.name ?? null,
    branch: value.deployment_trigger?.metadata?.branch ?? null,
    commitHash: value.deployment_trigger?.metadata?.commit_hash ?? null,
    commitMessage: value.deployment_trigger?.metadata?.commit_message ?? null,
  };
}

function safeProject(value) {
  return {
    id: value?.id ?? null,
    name: value?.name ?? null,
    subdomain: value?.subdomain ?? null,
    domains: Array.isArray(value?.domains) ? value.domains : [],
    createdOn: value?.created_on ?? null,
    productionBranch: value?.production_branch ?? value?.source?.config?.production_branch ?? null,
    sourceType: value?.source?.type ?? null,
    repository: value?.source?.config?.repo_name ?? null,
    repositoryOwner: value?.source?.config?.owner ?? null,
    build: value?.build_config ? {
      command: value.build_config.build_command ?? null,
      outputDirectory: value.build_config.destination_dir ?? null,
      rootDirectory: value.build_config.root_dir ?? null,
      framework: value.build_config.framework ?? null,
    } : null,
    latestDeployment: safeDeployment(value?.latest_deployment ?? value?.canonical_deployment),
  };
}

function pagination(payload, page, perPage) {
  const info = payload.result_info;
  return info ? {
    page: info.page ?? page,
    perPage: info.per_page ?? perPage,
    totalCount: info.total_count ?? info.count ?? null,
  } : null;
}

export class CloudflarePagesAdapter {
  constructor({ accountId, apiToken, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    this.accountId = required(accountId, 'Cloudflare account ID');
    this.apiToken = required(apiToken, 'Cloudflare API token');
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is required');
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000) {
      throw new RangeError('timeoutMs must be an integer between 1 and 30000');
    }
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  capabilities() {
    return Object.freeze({
      providerId: 'cloudflare-pages', version: '0.1.0', targets: ['static-site'],
      readOnly: true, listProjects: true, listDeployments: true,
      createDeployment: false, promote: false, rollback: false,
    });
  }

  async #get(path, query = {}) {
    const url = new URL(`${API_BASE}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json', authorization: `Bearer ${this.apiToken}` },
        signal: controller.signal,
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.success !== true) {
        const message = Array.isArray(payload?.errors)
          ? payload.errors.map((item) => item?.message).filter(Boolean).join('; ') : '';
        throw new Error(`Cloudflare Pages request failed (${response.status})${message ? `: ${message}` : ''}`);
      }
      return payload;
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('Cloudflare Pages request timed out');
      if (error instanceof TypeError) throw new Error('Cloudflare Pages network request failed');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async listProjects({ page = 1, perPage = 10 } = {}) {
    if (!Number.isInteger(page) || page < 1) throw new RangeError('page must be a positive integer');
    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 10) throw new RangeError('perPage must be between 1 and 10');
    const payload = await this.#get(`/accounts/${encodeURIComponent(this.accountId)}/pages/projects`, { page, per_page: perPage });
    return {
      projects: (Array.isArray(payload.result) ? payload.result : []).map(safeProject),
      pagination: pagination(payload, page, perPage),
    };
  }

  async getProject(projectName) {
    const name = required(projectName, 'project name');
    const payload = await this.#get(`/accounts/${encodeURIComponent(this.accountId)}/pages/projects/${encodeURIComponent(name)}`);
    return safeProject(payload.result);
  }

  async listDeployments(projectName, { page = 1, perPage = 10, env } = {}) {
    const name = required(projectName, 'project name');
    if (!Number.isInteger(page) || page < 1) throw new RangeError('page must be a positive integer');
    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 10) throw new RangeError('perPage must be between 1 and 10');
    if (env !== undefined && !['preview', 'production'].includes(env)) throw new TypeError('env must be preview or production');
    const payload = await this.#get(`/accounts/${encodeURIComponent(this.accountId)}/pages/projects/${encodeURIComponent(name)}/deployments`, {
      page, per_page: perPage, env,
    });
    return {
      deployments: (Array.isArray(payload.result) ? payload.result : []).map(safeDeployment),
      pagination: pagination(payload, page, perPage),
    };
  }

  async getDeployment(projectName, deploymentId) {
    const name = required(projectName, 'project name');
    const id = required(deploymentId, 'deployment ID');
    const payload = await this.#get(`/accounts/${encodeURIComponent(this.accountId)}/pages/projects/${encodeURIComponent(name)}/deployments/${encodeURIComponent(id)}`);
    return safeDeployment(payload.result);
  }
}

export function createCloudflarePagesAdapterFromEnv(env = process.env, options = {}) {
  return new CloudflarePagesAdapter({
    accountId: env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: env.CLOUDFLARE_API_TOKEN,
    ...options,
  });
}
