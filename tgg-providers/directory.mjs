import { URL } from 'node:url';

const ID = /^[a-z][a-z0-9-]{1,62}$/;
const CAPABILITY = /^[a-z][a-z0-9.-]{1,95}$/;

function validate(descriptor) {
  if (!descriptor || typeof descriptor !== 'object' || Array.isArray(descriptor)) throw new Error('provider_descriptor_required');
  const id = String(descriptor.id || '');
  if (!ID.test(id)) throw new Error('invalid_provider_id');
  if (descriptor.owner !== 'TGG') throw new Error('provider_owner_must_be_TGG');
  let base;
  try { base = new URL(descriptor.base_url); } catch { throw new Error('invalid_provider_base_url'); }
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('invalid_provider_base_url');
  }
  const healthPath = String(descriptor.health_path || '');
  if (!healthPath.startsWith('/') || healthPath.startsWith('//') || healthPath.includes('..')) throw new Error('invalid_provider_health_path');
  if (!Array.isArray(descriptor.capabilities) || descriptor.capabilities.length === 0 ||
      descriptor.capabilities.some(value => typeof value !== 'string' || !CAPABILITY.test(value)) ||
      new Set(descriptor.capabilities).size !== descriptor.capabilities.length) {
    throw new Error('invalid_provider_capabilities');
  }
  return {
    id,
    owner: 'TGG',
    name: String(descriptor.name || id).slice(0, 100),
    version: String(descriptor.version || '1.0.0').slice(0, 40),
    base_url: base.origin,
    health_path: healthPath,
    capabilities: [...descriptor.capabilities].sort(),
    storage_mode: String(descriptor.storage_mode || 'unspecified'),
    high_availability: descriptor.high_availability === true,
    metadata: descriptor.metadata && typeof descriptor.metadata === 'object' && !Array.isArray(descriptor.metadata)
      ? structuredClone(descriptor.metadata) : {},
  };
}

/**
 * Process-local TGG provider directory.
 *
 * This is a discovery/health utility, not a consensus system or durable
 * registry. Each process has its own view. Never use it to arbitrate leases,
 * elect a leader, or infer HA. Production shared discovery needs a durable
 * control-plane store and authenticated service identity.
 */
export class ProviderDirectory {
  constructor({ fetchImpl = globalThis.fetch, timeoutMs = 2500, now = () => Date.now() } = {}) {
    if (typeof fetchImpl !== 'function') throw new Error('provider_fetch_required');
    this.fetchImpl = fetchImpl;
    this.timeoutMs = Math.max(100, Math.min(Number(timeoutMs) || 2500, 15000));
    this.now = now;
    this.providers = new Map();
  }

  register(input) {
    const descriptor = validate(input);
    const previous = this.providers.get(descriptor.id);
    const instanceId = String(input.instance_id || previous?.instance_id || descriptor.id);
    if (!/^[A-Za-z0-9._:-]{1,100}$/.test(instanceId)) throw new Error('invalid_provider_instance_id');
    const entry = {
      ...descriptor,
      instance_id: instanceId,
      registered_at: previous?.registered_at || new Date(this.now()).toISOString(),
      last_seen_at: new Date(this.now()).toISOString(),
      health: 'unknown',
      checked_at: null,
      last_error: null,
    };
    this.providers.set(descriptor.id, entry);
    return structuredClone(entry);
  }

  heartbeat(id, instanceId) {
    const entry = this.providers.get(String(id));
    if (!entry) return { ok: false, error: 'provider_not_found' };
    if (entry.instance_id !== String(instanceId)) return { ok: false, error: 'provider_instance_mismatch' };
    entry.last_seen_at = new Date(this.now()).toISOString();
    return { ok: true, last_seen_at: entry.last_seen_at };
  }

  unregister(id, instanceId) {
    const entry = this.providers.get(String(id));
    if (!entry) return { ok: true, removed: false };
    if (entry.instance_id !== String(instanceId)) return { ok: false, error: 'provider_instance_mismatch' };
    this.providers.delete(String(id));
    return { ok: true, removed: true };
  }

  list({ capability, includeUnhealthy = true } = {}) {
    return [...this.providers.values()]
      .filter(entry => !capability || entry.capabilities.includes(capability))
      .filter(entry => includeUnhealthy || entry.health === 'healthy')
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(entry => structuredClone(entry));
  }

  async check(id) {
    const entry = this.providers.get(String(id));
    if (!entry) return { ok: false, error: 'provider_not_found' };
    const checkedAt = new Date(this.now()).toISOString();
    try {
      const response = await this.fetchImpl(new URL(entry.health_path, entry.base_url), {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      entry.health = response.ok ? 'healthy' : 'unhealthy';
      entry.last_error = response.ok ? null : 'health_http_' + response.status;
    } catch (error) {
      entry.health = 'unhealthy';
      entry.last_error = error?.name === 'TimeoutError' ? 'health_timeout' : 'health_unreachable';
    }
    entry.checked_at = checkedAt;
    return { ok: entry.health === 'healthy', provider: structuredClone(entry) };
  }

  async checkAll() {
    const ids = [...this.providers.keys()];
    return Promise.all(ids.map(id => this.check(id)));
  }
}
